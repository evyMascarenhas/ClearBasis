import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { Type } from '@google/genai';
import {
  formatAiProviderError,
  resolveAiProviderForRequest,
} from './server/ai/providerFactory';
import type { AiDocumentPart } from './server/ai/types';
import { ServerConfigStore } from './server/config/configStore';
import { registerConfigRoutes } from './server/configRoutes';
import { extractLocalTextFromUpload } from './server/extraction/localTextExtractor';
import {
  executeTemplate,
  matchBestTemplate,
  normalizeExtractedFieldKey,
  sanitizeUserTemplatesForExecution,
  synthesizeAndVerifyTemplateWithDiagnostics,
} from './server/extraction/templateEngine';
import {
  BUILTIN_EXTRACTION_TEMPLATES,
  ExtractionTemplateStore,
} from './server/extraction/templateStore';
import { createRequestLoggerMiddleware } from './server/middleware/requestLogger';
import {
  createRateLimiter,
  enforceSameOrigin,
  securityHeadersMiddleware,
} from './server/middleware/security';
import { createServerLog } from './server/observability/serverLogger';
import { registerTemplateRoutes } from './server/templateRoutes';
import { registerYnabRoutes } from './server/ynabRoutes';
import type {
  DocumentExtractionTemplate,
  ExtractionPipelineSummary,
  FileExtractionAudit,
  LearnedTemplateSummary,
} from './shared/domain/extractionTemplate';
import { ALLOWED_IMPROVEMENT_CATEGORIES } from './shared/domain/improvementClassifier';
import type { ExtractedFieldKey } from './src/types/calculator';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function sanitizeHttpUrl(url: unknown): string | undefined {
  if (typeof url !== 'string') return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    return null;
  }

  const slice = candidate.slice(firstBrace, lastBrace + 1);
  try {
    return JSON.parse(slice) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function parseLocalizedNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val !== 'string') return null;

  // Strip currency symbols, CAD/CA, percent, and all whitespace (including NBSP / narrow NBSP)
  let cleaned = val
    .replace(/CAD/gi, '')
    .replace(/[$%]/g, '')
    .replace(/[\s\u00A0\u202F]+/g, '')
    .trim();

  // Extract the first number-like token if surrounded by text
  const match = cleaned.match(/-?\d[\d.,]*/);
  if (!match) return null;
  cleaned = match[0];

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    // Whichever separator appears last is the decimal separator
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma && !hasDot) {
    // French/Quebec decimal comma (e.g., "2250,00", "2829,89", "4,89", "0,7284")
    const parts = cleaned.split(',');
    if (parts.length === 2 && parts[1].length !== 3) {
      cleaned = `${parts[0]}.${parts[1]}`;
    } else {
      // English thousands separator (e.g., "313,000" or "1,250,000")
      cleaned = cleaned.replace(/,/g, '');
    }
  }

  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function toSafeNumber(val: unknown, fallback = 0): number {
  const parsed = parseLocalizedNumber(val);
  return parsed !== null ? Math.max(0, parsed) : fallback;
}

function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const parsed = parseLocalizedNumber(val);
  return parsed !== null && parsed >= 0 ? parsed : null;
}

function normalizeStatus(val: unknown): 'Sold' | 'Active' | 'Pending' | 'Estimated' {
  const str = String(val ?? '').toLowerCase();
  if (str.includes('sold') || str.includes('closed') || str.includes('vendu')) return 'Sold';
  if (str.includes('pending') || str.includes('under contract') || str.includes('en cours')) return 'Pending';
  if (str.includes('active') || str.includes('for sale') || str.includes('listed') || str.includes('à vendre')) {
    return 'Active';
  }
  return 'Estimated';
}

function normalizeMarketCondition(
  val: unknown
): 'Seller Market' | 'Balanced Market' | 'Buyer Market' | 'Mixed' {
  const str = String(val ?? '').toLowerCase();
  if (str.includes('seller') || str.includes('vendeur')) return 'Seller Market';
  if (str.includes('buyer') || str.includes('acheteur')) return 'Buyer Market';
  if (str.includes('balanced') || str.includes('équilibré') || str.includes('equilibre')) return 'Balanced Market';
  return 'Mixed';
}

function normalizeConfidence(val: unknown): 'High' | 'Moderate' | 'Limited Data' {
  const str = String(val ?? '').toLowerCase();
  if (str.includes('high') || str.includes('élev') || str.includes('elev')) return 'High';
  if (str.includes('limited') || str.includes('low') || str.includes('limit')) return 'Limited Data';
  return 'Moderate';
}

const PROPERTY_TYPE_LABELS: Record<string, string> = {
  single_family: 'Detached / Semi-Detached Home',
  condo_townhome: 'Condo / Townhouse',
  multi_family: 'Duplex / Multiplex',
  other: 'Residential Property',
};

const MARKET_COMPS_CACHE_TTL_MS = 15 * 60 * 1000;
const MARKET_COMPS_CACHE_MAX = 50;
const marketCompsCache = new Map<string, { expiresAt: number; payload: Record<string, unknown> }>();

function getCachedMarketComps(key: string): Record<string, unknown> | null {
  const entry = marketCompsCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    marketCompsCache.delete(key);
    return null;
  }
  return entry.payload;
}

function setCachedMarketComps(key: string, payload: Record<string, unknown>): void {
  if (marketCompsCache.size >= MARKET_COMPS_CACHE_MAX) {
    const oldestKey = marketCompsCache.keys().next().value;
    if (oldestKey !== undefined) {
      marketCompsCache.delete(oldestKey);
    }
  }
  marketCompsCache.set(key, {
    expiresAt: Date.now() + MARKET_COMPS_CACHE_TTL_MS,
    payload,
  });
}

async function createApp() {
  const app = express();
  const bootLog = createServerLog('Server');
  const marketLog = createServerLog('MarketComps');
  const extractionLog = createServerLog('Extraction');
  const configStore = new ServerConfigStore({ port: PORT });
  const templateStore = new ExtractionTemplateStore();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(securityHeadersMiddleware(isProd));
  app.use(createRequestLoggerMiddleware());
  app.use('/api', enforceSameOrigin(PORT, isProd));
  app.use(express.json({ limit: '100kb' }));

  // --- Runtime Configuration, Connection Testing & Extraction Template Routes ---
  registerConfigRoutes(app, configStore);
  registerTemplateRoutes(app, templateStore, configStore);

  const marketCompsLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 15,
    messageEn: 'Too many market lookup requests. Please wait a few minutes and try again.',
    messageFr: 'Trop de requêtes de recherche de marché. Veuillez patienter quelques minutes.',
  });

  const parseDocumentsLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: 10,
    messageEn: 'Too many document parsing requests. Please wait a few minutes and try again.',
    messageFr: 'Trop de requêtes d’analyse de documents. Veuillez patienter quelques minutes.',
  });

  app.post('/api/market-comps', marketCompsLimiter, async (req, res) => {
    const body = req.body ?? {};
    const locale: 'en' | 'fr' = body.locale === 'fr' ? 'fr' : 'en';
    const isFr = locale === 'fr';
    const startedAt = Date.now();

    try {
      const address = typeof body.address === 'string' ? body.address.trim() : '';
      if (address.length < 3 || address.length > 220) {
        res.status(400).json({
          error: isFr
            ? 'Veuillez saisir une adresse canadienne, un quartier ou un code postal valide (3 à 220 caractères).'
            : 'Please enter a valid Canadian street address, neighbourhood, or postal code (3–220 characters).',
        });
        return;
      }

      const rawType = typeof body.propertyType === 'string' ? body.propertyType.trim() : '';
      const propertyType = PROPERTY_TYPE_LABELS[rawType] || rawType.slice(0, 60) || 'Detached / Semi-Detached Home';
      const bedrooms = toNullableNumber(body.bedrooms);
      const bathrooms = toNullableNumber(body.bathrooms);
      const sqft = toNullableNumber(body.sqft);
      const purchasePrice = toSafeNumber(body.purchasePrice, 0);
      const targetSalePrice = toSafeNumber(body.targetSalePrice, 0);
      const fullBreakEvenPrice = toSafeNumber(body.fullBreakEvenPrice, 0);
      const targetProfitMarginPercent = toSafeNumber(body.targetProfitMarginPercent, 0);

      // Resolve pluggable AI provider (BYOK headers > server config > env) before caching
      const aiProvider = resolveAiProviderForRequest(req, configStore);

      const cacheKey = [
        aiProvider.id,
        aiProvider.model,
        locale,
        address.toLowerCase().replace(/\s+/g, ' '),
        propertyType,
        bedrooms ?? '',
        bathrooms ?? '',
        sqft ?? '',
      ].join('|');

      const cached = getCachedMarketComps(cacheKey);
      if (cached) {
        marketLog.info('search.cache_hit', {
          provider: aiProvider.id,
          model: aiProvider.model,
          locale,
        });
        res.json(cached);
        return;
      }

      const specsParts: string[] = [propertyType];
      if (bedrooms !== null && bedrooms > 0) specsParts.push(`${bedrooms} bed`);
      if (bathrooms !== null && bathrooms > 0) specsParts.push(`${bathrooms} bath`);
      if (sqft !== null && sqft > 0) specsParts.push(`${Math.round(sqft).toLocaleString('en-CA')} sq ft`);

      const outputLanguageDirective = isFr
        ? 'Write the narrative fields ("normalizedArea", "summary", "pricingAdvice", "distanceOrArea", "dateLabel", and "notes") in natural Canadian French (français canadien). Keep the enum fields ("status", "marketCondition", "confidence") strictly in the exact English enum tokens specified in the schema.'
        : 'Write the narrative fields ("normalizedArea", "summary", "pricingAdvice", "distanceOrArea", "dateLabel", and "notes") in Canadian English.';

      const systemInstruction = `You are a Canadian residential real estate comparative market analyst.
Use web search to find real, current comparable homes recently sold or currently listed for sale in Canada near the user's address, neighbourhood, or postal code (consulting Canadian sources such as Realtor.ca, Centris, HouseSigma, Zolo, Redfin Canada, REW, and local Canadian real estate boards like TRREB, QPAREB/APCIQ, REBGV, CREB, OREB).
Be strictly factual and grounded in search results:
- Never fabricate street addresses or fake MLS / Centris numbers. If exact street-level comps are unavailable, report genuine nearby neighbourhood sales, active listings, or postal-code / city benchmarks found in search results and label status honestly as "Sold", "Active", "Pending", or "Estimated".
- ${outputLanguageDirective}
- Return ONLY a single valid JSON object (no prose outside the JSON) matching this exact schema:
{
  "normalizedArea": "Neighbourhood, City, QC/ON/BC/AB PostalCode",
  "estimatedLow": 590000,
  "estimatedMedian": 650000,
  "estimatedHigh": 715000,
  "medianPricePerSqft": 385,
  "marketCondition": "Seller Market | Balanced Market | Buyer Market | Mixed",
  "confidence": "High | Moderate | Limited Data",
  "summary": "2-3 sentence factual summary of local Canadian pricing trends and how comparable homes are trading in this area.",
  "pricingAdvice": "2-3 sentence practical comparison of the homeowner's break-even and target price (in CAD) against the realistic local market range.",
  "comparables": [
    {
      "address": "Real nearby Canadian street address or neighbourhood listing found in search",
      "price": 659000,
      "status": "Sold | Active | Pending | Estimated",
      "beds": 3,
      "baths": 2,
      "sqft": 1750,
      "pricePerSqft": 377,
      "distanceOrArea": "Nearby / same neighbourhood or FSA postal area",
      "dateLabel": "e.g. Sold Oct 2026 or Listed Nov 2026 (localized)",
      "notes": "Brief factual detail (condition, lot, renovation, or benchmark source)"
    }
  ]
}
Include 4 to 6 comparables when available in search results. All price values must be plain numbers in CAD (Canadian dollars).`;

      const userPrompt = `Find realistic current Canadian market value (in CAD) and comparable home sales/listings for:
- Canadian Address / Location: ${address}
- Property Specs: ${specsParts.join(', ')}
- Homeowner Context (CAD): Original purchase price $${Math.round(purchasePrice).toLocaleString('en-CA')} CAD; Full Break-Even Sale Price $${Math.round(fullBreakEvenPrice).toLocaleString('en-CA')} CAD; Target Sale Price $${Math.round(targetSalePrice).toLocaleString('en-CA')} CAD (${targetProfitMarginPercent.toFixed(1)}% target profit margin).

Search recent sold homes, active listings, and median home value / price-per-sqft data around "${address}" in Canada for similar ${specsParts.join(', ')} properties. Return the structured JSON comparison.`;

      const aiResult = await aiProvider.searchMarketComps({
        systemInstruction,
        userPrompt,
      });

      const parsed = extractJsonObject(aiResult.rawText);

      if (!parsed) {
        res.status(502).json({
          error: isFr
            ? 'Impossible de structurer les ventes comparables pour ce secteur. Essayez une adresse, une ville et une province ou un code postal plus précis.'
            : 'Could not structure comparable sales data for that location. Try a more specific Canadian street address, city, province, or postal code.',
        });
        return;
      }

      const sources = aiResult.sources;

      const rawComps = Array.isArray(parsed.comparables) ? parsed.comparables : [];
      const comparables = rawComps
        .map((item) => {
          const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
          const price = toSafeNumber(rec.price, 0);
          const compSqft = toNullableNumber(rec.sqft);
          const rawPpsf = toNullableNumber(rec.pricePerSqft);
          const computedPpsf =
            rawPpsf !== null && rawPpsf > 0
              ? Math.round(rawPpsf)
              : compSqft && compSqft > 0 && price > 0
              ? Math.round(price / compSqft)
              : null;

          return {
            address:
              typeof rec.address === 'string' && rec.address.trim()
                ? rec.address.trim()
                : isFr
                ? 'Propriété comparable à proximité'
                : 'Nearby Comparable',
            price: Math.round(price),
            status: normalizeStatus(rec.status),
            beds: toNullableNumber(rec.beds),
            baths: toNullableNumber(rec.baths),
            sqft: compSqft ? Math.round(compSqft) : null,
            pricePerSqft: computedPpsf,
            distanceOrArea:
              typeof rec.distanceOrArea === 'string' ? rec.distanceOrArea.trim() : '',
            dateLabel: typeof rec.dateLabel === 'string' ? rec.dateLabel.trim() : '',
            notes: typeof rec.notes === 'string' ? rec.notes.trim() : '',
            sourceUrl: sanitizeHttpUrl(rec.sourceUrl),
          };
        })
        .filter((c) => c.price > 0)
        .slice(0, 8);

      // Compute safe low/median/high fallbacks from comps if model omitted one
      const compPrices = comparables.map((c) => c.price).sort((a, b) => a - b);
      const compMedian =
        compPrices.length > 0 ? compPrices[Math.floor(compPrices.length / 2)] : 0;

      let estimatedMedian = Math.round(toSafeNumber(parsed.estimatedMedian, compMedian));
      let estimatedLow = Math.round(
        toSafeNumber(parsed.estimatedLow, compPrices[0] || Math.round(estimatedMedian * 0.92))
      );
      let estimatedHigh = Math.round(
        toSafeNumber(
          parsed.estimatedHigh,
          compPrices[compPrices.length - 1] || Math.round(estimatedMedian * 1.08)
        )
      );

      if (estimatedMedian <= 0) {
        res.status(404).json({
          error: isFr
            ? 'Aucune donnée comparable trouvée pour cet emplacement. Essayez d’inclure la ville, la province et le code postal.'
            : 'No comparable home pricing data was found for that location. Try entering a city, province, and postal code.',
        });
        return;
      }

      // Ensure monotonic Low <= Median <= High
      if (estimatedLow > estimatedMedian) estimatedLow = Math.round(estimatedMedian * 0.94);
      if (estimatedHigh < estimatedMedian) estimatedHigh = Math.round(estimatedMedian * 1.06);

      const medianPricePerSqft = toNullableNumber(parsed.medianPricePerSqft);

      const responsePayload = {
        normalizedArea:
          typeof parsed.normalizedArea === 'string' && parsed.normalizedArea.trim()
            ? parsed.normalizedArea.trim()
            : address,
        estimatedLow,
        estimatedMedian,
        estimatedHigh,
        medianPricePerSqft: medianPricePerSqft ? Math.round(medianPricePerSqft) : null,
        marketCondition: normalizeMarketCondition(parsed.marketCondition),
        confidence: normalizeConfidence(parsed.confidence),
        summary:
          typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim()
            : isFr
            ? 'Prix comparables compilés à partir des inscriptions locales et des ventes récentes du secteur.'
            : 'Comparable pricing compiled from local listings and recent area sales.',
        pricingAdvice:
          typeof parsed.pricingAdvice === 'string' && parsed.pricingAdvice.trim()
            ? parsed.pricingAdvice.trim()
            : isFr
            ? 'Comparez votre prix de vente cible à la fourchette médiane comparable ci-dessus.'
            : 'Compare your target sale price against the median comparable price range above.',
        comparables,
        sources,
        searchedAt: new Date().toISOString(),
      };
      setCachedMarketComps(cacheKey, responsePayload);
      marketLog.info('search.complete', {
        provider: aiResult.provider,
        model: aiResult.model,
        usedWebSearch: aiResult.usedWebSearch,
        comparablesCount: comparables.length,
        sourcesCount: sources.length,
        durationMs: Date.now() - startedAt,
      });
      res.json(responsePayload);
    } catch (err: unknown) {
      const { status, error } = formatAiProviderError(err, isFr, 'market');
      marketLog.error('search.failed', {
        status,
        durationMs: Date.now() - startedAt,
        err,
      });
      res.status(status).json({ error });
    }
  });

  // --- Parse-and-Discard Document Extraction (Memory-Only Multer + Gemini Multimodal) ---
  const MAX_FILES = 5;
  const MAX_FILE_BYTES = 10 * 1024 * 1024; // 10 MB per file
  const MAX_TOTAL_BYTES = 25 * 1024 * 1024; // 25 MB total batch
  const MAX_TEXT_CHARS = 120_000;

  const memoryUpload = multer({
    storage: multer.memoryStorage(),
    limits: {
      fileSize: MAX_FILE_BYTES,
      files: MAX_FILES,
    },
  });

  const ALLOWED_FIELD_KEYS = new Set([
    'purchasePrice',
    'downPaymentDollar',
    'buyerClosingDollar',
    'interestRate',
    'loanTermYears',
    'monthsOwned',
    'remainingBalance',
    'annualPropertyTax',
    'annualInsurance',
    'monthlyCondoFees',
    'fixedSellingCosts',
    'propertyAddress',
    'bedrooms',
    'bathrooms',
    'sqft',
  ]);

  function sanitizeFilename(raw: string): string {
    const base = path.basename(raw || 'document');
    return base.replace(/[^\w.\-\s()]/g, '_').trim().slice(0, 160) || 'document';
  }

  function detectVerifiedUploadType(
    file: Express.Multer.File
  ): { kind: 'binary'; mimeType: string } | { kind: 'text'; mimeType: string } | null {
    const buf = file.buffer;
    if (!buf || buf.length === 0) return null;

    const ext = path.extname(file.originalname || '').toLowerCase();
    const declared = (file.mimetype || '').toLowerCase();

    // PDF magic bytes: %PDF-
    if (buf.length >= 5 && buf.subarray(0, 5).toString('ascii') === '%PDF-') {
      return { kind: 'binary', mimeType: 'application/pdf' };
    }
    // JPEG magic bytes: FF D8 FF
    if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      return { kind: 'binary', mimeType: 'image/jpeg' };
    }
    // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
    if (
      buf.length >= 8 &&
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    ) {
      return { kind: 'binary', mimeType: 'image/png' };
    }
    // WebP magic bytes: RIFF....WEBP
    if (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      return { kind: 'binary', mimeType: 'image/webp' };
    }

    // CSV / TXT plain text (verify no NUL bytes)
    const isTextCandidate =
      declared === 'text/csv' ||
      declared === 'text/plain' ||
      declared === 'application/csv' ||
      (declared === 'application/vnd.ms-excel' && ext === '.csv') ||
      ext === '.csv' ||
      ext === '.txt';

    if (isTextCandidate && !buf.includes(0x00)) {
      return { kind: 'text', mimeType: ext === '.csv' ? 'text/csv' : 'text/plain' };
    }

    return null;
  }

  function normalizeExtractionConfidence(val: unknown): 'High' | 'Medium' | 'Low' {
    const s = String(val ?? '').toLowerCase();
    if (s.includes('high') || s.includes('élev')) return 'High';
    if (s.includes('low') || s.includes('faib')) return 'Low';
    return 'Medium';
  }

  function clampExtractedFieldValue(
    fieldKey: string,
    rawNumeric: unknown,
    rawText: unknown
  ): number | string | null {
    if (fieldKey === 'propertyAddress') {
      const str = typeof rawText === 'string' ? rawText.trim().slice(0, 220) : '';
      return str.length >= 3 ? str : null;
    }

    const fromNum =
      typeof rawNumeric === 'number' && Number.isFinite(rawNumeric) && rawNumeric >= 0
        ? rawNumeric
        : null;
    const fromText = toNullableNumber(rawText);
    // Prefer non-zero numericValue; fall back to parsed rawValue/textValue if numericValue was omitted or 0 while text has a positive number
    const num =
      fromNum !== null && (fromNum > 0 || fromText === null || fromText === 0)
        ? fromNum
        : fromText;

    if (num === null || num < 0) return null;

    switch (fieldKey) {
      case 'purchasePrice':
        return num > 0 && num <= 100_000_000 ? Math.round(num) : null;
      case 'downPaymentDollar':
      case 'buyerClosingDollar':
      case 'remainingBalance':
      case 'fixedSellingCosts':
        return num <= 100_000_000 ? Math.round(num) : null;
      case 'interestRate':
        return num >= 0 && num <= 30 ? Math.round(num * 1000) / 1000 : null;
      case 'loanTermYears':
        return num >= 1 && num <= 50 ? Math.round(num) : null;
      case 'monthsOwned':
        return num >= 0 && num <= 600 ? Math.round(num) : null;
      case 'annualPropertyTax':
      case 'annualInsurance':
        return num <= 1_000_000 ? Math.round(num) : null;
      case 'monthlyCondoFees':
        return num <= 100_000 ? Math.round(num) : null;
      case 'bedrooms':
      case 'bathrooms':
        return num >= 0 && num <= 50 ? Math.round(num * 2) / 2 : null;
      case 'sqft':
        return num >= 100 && num <= 100_000 ? Math.round(num) : null;
      default:
        return null;
    }
  }

  app.post('/api/parse-documents', parseDocumentsLimiter, (req, res) => {
    memoryUpload.array('files', MAX_FILES)(req, res, async (uploadErr: unknown) => {
      const locale: 'en' | 'fr' = req.body?.locale === 'fr' ? 'fr' : 'en';
      const isFr = locale === 'fr';

      if (uploadErr) {
        if (uploadErr instanceof multer.MulterError) {
          if (uploadErr.code === 'LIMIT_FILE_SIZE') {
            res.status(413).json({
              error: isFr
                ? 'Un fichier dépasse la limite de 10 Mo. Veuillez téléverser des documents plus légers.'
                : 'A file exceeds the 10 MB size limit. Please upload smaller documents.',
            });
            return;
          }
          if (uploadErr.code === 'LIMIT_FILE_COUNT') {
            res.status(400).json({
              error: isFr
                ? 'Vous pouvez analyser jusqu’à 5 fichiers par lot.'
                : 'You can analyze up to 5 files per batch.',
            });
            return;
          }
        }
        res.status(400).json({
          error: isFr
            ? 'Impossible de lire les fichiers téléversés. Vérifiez leur format et réessayez.'
            : 'Unable to read the uploaded files. Please check their format and try again.',
        });
        return;
      }

      const files = (req.files as Express.Multer.File[] | undefined) ?? [];

      try {
        if (files.length === 0) {
          res.status(400).json({
            error: isFr
              ? 'Veuillez joindre au moins un document (PDF, image JPG/PNG/WebP, CSV ou TXT).'
              : 'Please attach at least one document (PDF, JPG/PNG/WebP image, CSV, or TXT).',
          });
          return;
        }

        const totalBytes = files.reduce((sum, f) => sum + (f.buffer?.length ?? 0), 0);
        if (totalBytes > MAX_TOTAL_BYTES) {
          res.status(413).json({
            error: isFr
              ? 'La taille totale des fichiers dépasse 25 Mo. Veuillez les envoyer en lots plus petits.'
              : 'Combined file size exceeds 25 MB. Please upload in smaller batches.',
          });
          return;
        }

        const forceAi = req.body?.forceAi === 'true';
        const learnTemplates = req.body?.learnTemplates !== 'false';
        const todayIso = new Date().toISOString().slice(0, 10);

        const confidenceRank: Record<'High' | 'Medium' | 'Low', number> = {
          High: 3,
          Medium: 2,
          Low: 1,
        };

        const dedupedFields = new Map<
          string,
          {
            fieldKey: string;
            value: number | string;
            sourceFile: string;
            evidence: string;
            confidence: 'High' | 'Medium' | 'Low';
          }
        >();

        const ADDITIVE_FIELDS_PER_FILE = new Set([
          'annualPropertyTax',
          'buyerClosingDollar',
          'annualInsurance',
          'monthlyCondoFees',
          'fixedSellingCosts',
        ]);

        const mergeExtractedField = (candidate: {
          fieldKey: string;
          value: number | string;
          sourceFile: string;
          evidence: string;
          confidence: 'High' | 'Medium' | 'Low';
        }) => {
          // Keep one row per sourceFile for additive cost buckets so the Review UI
          // lets the user explicitly choose Replace vs. Add (or uncheck duplicate bills).
          const dedupeKey = ADDITIVE_FIELDS_PER_FILE.has(candidate.fieldKey)
            ? `${candidate.fieldKey}::${candidate.sourceFile.toLowerCase()}`
            : candidate.fieldKey;
          const existingField = dedupedFields.get(dedupeKey);
          if (
            !existingField ||
            confidenceRank[candidate.confidence] > confidenceRank[existingField.confidence]
          ) {
            dedupedFields.set(dedupeKey, candidate);
          }
        };

        const sanitizedFileNames: string[] = [];
        const docParts: AiDocumentPart[] = [];
        const fileAudits: FileExtractionAudit[] = [];
        const diagnostics: string[] = [];
        const llmTextCandidates: Array<{
          fileName: string;
          fileKind: 'pdf' | 'csv' | 'txt';
          rawText: string;
        }> = [];

        // When signed in, the client sends its private Firestore-backed learned templates so
        // the Express BFF stays stateless & strictly multi-tenant isolated. Signed-out sessions
        // fall back to the local ExtractionTemplateStore (.clearbasis.templates.json).
        const hasClientDbTemplates = typeof req.body?.userTemplates === 'string';
        let clientDbTemplates: DocumentExtractionTemplate[] = [];
        if (hasClientDbTemplates) {
          try {
            const parsedUserTemplates: unknown = JSON.parse(String(req.body.userTemplates));
            clientDbTemplates = sanitizeUserTemplatesForExecution(parsedUserTemplates);
          } catch {
            clientDbTemplates = [];
          }
        }
        const templateStorage: 'firestore' | 'local' = hasClientDbTemplates ? 'firestore' : 'local';
        const activeTemplates = forceAi
          ? []
          : hasClientDbTemplates
          ? [...clientDbTemplates, ...BUILTIN_EXTRACTION_TEMPLATES]
          : templateStore.listAll();

        diagnostics.push(
          `[Init] files=${files.length} storage=${templateStorage} forceAi=${forceAi} learnTemplates=${learnTemplates} activeTemplates=${activeTemplates.length} (learned=${activeTemplates.filter((t) => t.source === 'learned').length}, builtin=${activeTemplates.filter((t) => t.source === 'builtin').length})`
        );

        for (const file of files) {
          const cleanName = sanitizeFilename(file.originalname);
          const verified = detectVerifiedUploadType(file);
          if (!verified) {
            res.status(400).json({
              error: isFr
                ? `Type de fichier non pris en charge ou invalide : « ${cleanName} ». Formats acceptés : PDF, JPG, PNG, WebP, CSV, TXT.`
                : `Unsupported or invalid file signature: "${cleanName}". Accepted formats: PDF, JPG, PNG, WebP, CSV, TXT.`,
            });
            return;
          }

          sanitizedFileNames.push(cleanName);

          // --- Tier 0 & Tier 1: Local text extraction + Deterministic Template Runner (0 AI tokens) ---
          const localExtract = extractLocalTextFromUpload(file.buffer, verified.mimeType);
          const stats = localExtract.stats;
          diagnostics.push(
            `[Tier0:${cleanName}] kind=${localExtract.fileKind} mime=${verified.mimeType} bytes=${file.buffer.length} selectableText=${Boolean(localExtract.text)}${
              localExtract.reason ? ` reason=${localExtract.reason}` : ''
            }${
              stats
                ? ` streams=${stats.streamCount} textStreams=${stats.textStreamCount}${
                    stats.cmapEntries !== undefined ? ` cmap=${stats.cmapEntries}` : ''
                  } chars=${stats.rawChars} lines=${stats.lineCount} printable=${stats.printableRatio}`
                : ''
            }`
          );

          if (!forceAi && localExtract.text && localExtract.fileKind !== 'image') {
            const matchedTemplate = matchBestTemplate(
              localExtract.text,
              localExtract.fileKind,
              activeTemplates
            );
            if (matchedTemplate) {
              const templateFields = executeTemplate(
                localExtract.text,
                cleanName,
                matchedTemplate,
                todayIso
              );
              diagnostics.push(
                `[Tier1:${cleanName}] matched=${matchedTemplate.id} (${matchedTemplate.source}) rules=${matchedTemplate.rules.length} extracted=${templateFields.length} keys=[${templateFields.map((f) => f.fieldKey).join(',')}]`
              );
              if (templateFields.length > 0) {
                if (!hasClientDbTemplates || matchedTemplate.source === 'builtin') {
                  templateStore.recordHit(matchedTemplate.id);
                }
                for (const tf of templateFields) {
                  mergeExtractedField(tf);
                }
                fileAudits.push({
                  fileName: cleanName,
                  method: 'template',
                  templateId: matchedTemplate.id,
                  templateName: matchedTemplate.name,
                  extractedCount: templateFields.length,
                  tokensSaved: true,
                });
                continue; // Skips Tier 2 LLM completely for this file!
              }
            } else {
              diagnostics.push(
                `[Tier1:${cleanName}] matched=none (escalating to Tier 2 AI)`
              );
            }
          } else {
            diagnostics.push(
              `[Tier1:${cleanName}] skipped (${forceAi ? 'forceAi=true' : localExtract.reason || 'no_text'})`
            );
          }

          // Track selectable text for post-LLM self-verifying template synthesis
          if (localExtract.text && localExtract.fileKind !== 'image') {
            llmTextCandidates.push({
              fileName: cleanName,
              fileKind: localExtract.fileKind,
              rawText: localExtract.text,
            });
          }

          if (verified.kind === 'binary') {
            docParts.push({
              kind: 'binary',
              fileName: cleanName,
              mimeType: verified.mimeType,
              base64Data: file.buffer.toString('base64'),
            });
          } else {
            const decodedText = file.buffer.toString('utf8').slice(0, MAX_TEXT_CHARS);
            docParts.push({
              kind: 'text',
              fileName: cleanName,
              mimeType: verified.mimeType,
              text: decodedText,
            });
          }
        }

        // Fast-path: Every uploaded file matched a deterministic local template — 0 AI tokens spent!
        if (docParts.length === 0) {
          const templateNames = Array.from(
            new Set(fileAudits.map((a) => a.templateName).filter(Boolean))
          ).join(', ');
          const summary = isFr
            ? `Extraction locale instantanée (0 jeton IA) via modèle enregistré (${templateNames}). Documents supprimés de la mémoire.`
            : `Instant local extraction (0 AI tokens used) via saved template (${templateNames}). Raw files discarded from memory.`;

          extractionLog.info('parse.template_fast_path', {
            files: sanitizedFileNames.length,
            extractedFields: dedupedFields.size,
            storage: templateStorage,
            trace: diagnostics,
          });

          const extractionSummary: ExtractionPipelineSummary = {
            method: 'template',
            files: fileAudits,
            learnedTemplates: [],
            templateStorage,
            diagnostics,
          };

          res.json({
            summary,
            fileNames: sanitizedFileNames,
            extractedFields: Array.from(dedupedFields.values()).slice(0, 25),
            extractedImprovements: [],
            warnings: [],
            parsedAt: new Date().toISOString(),
            extractionSummary,
          });
          return;
        }

        // --- Tier 2: Multimodal LLM fallback for unmatched files / scans / forceAi ---
        const aiProvider = resolveAiProviderForRequest(req, configStore);
        const languageNote = isFr
          ? 'Write "summary", "warnings", "evidence", and improvement "name" fields in natural Canadian French (français canadien). Keep enum values ("fieldKey", "category", "confidence") strictly in English.'
          : 'Write "summary", "warnings", "evidence", and improvement "name" fields in Canadian English.';

        const promptText = `You are a bilingual Canadian & Quebec residential real estate financial document extractor.
Today's date is ${todayIso}.
Carefully inspect EVERY page of EVERY uploaded document in English or French. Supported Canadian & Quebec documents include:
- Mortgage statements / Relevés hypothécaires / Actes de prêt
- Agreements of Purchase and Sale / Promesses d'achat / Actes de vente
- Notary & lawyer closing invoices or statements of adjustments / Factures d'honoraires de notaire (Prêt / Achat), États des ajustements, Déboursés
- Land transfer tax / Welcome tax bills / Droits de mutation immobilière (Taxe de bienvenue)
- Municipal & school property tax reports and bills / Relevés de taxes, Factures de taxes municipales (annuelles ou complémentaires / Avis de modification du rôle d'évaluation), Taxes scolaires
- Condo / strata fee notices / Frais de copropriété
- Home insurance policies / Polices d'assurance habitation
- Contractor renovation invoices & receipts / Factures de rénovation

Extraction rules — extract ALL fields clearly supported by evidence in ANY uploaded file (do NOT require a mortgage statement to extract tax, notary, address, or ownership-date fields):
1. propertyAddress: Extract the subject property's civic address ('Adresse de l'immeuble', 'Désignation de l'immeuble', 'Property Address'). Combine street, city, province, and postal code across files when available (e.g., "123, rue Principale, Québec, QC G1A 1A1"). NEVER use the notary office address, city hall address, or a previous owner's separate mailing address.
2. buyerClosingDollar: Extract documented buyer acquisition/closing costs in CAD — including Quebec notary/legal invoices for purchase & mortgage ('Honoraires pour services professionnels rendus – Prêt / Achat', using the tax-included 'MONTANT TOTAL' with TPS/TVQ or GST/HST), land transfer / welcome tax ('Droits de mutation'), title insurance, and inspection invoices. When multiple uploaded files contain distinct closing bills, emit ONE separate extractedFields entry per sourceFile so the user can review and choose Replace vs. Add per bill.
3. annualPropertyTax: Extract annual municipal or school property taxes in CAD ('Total taxes foncières annuelles', 'Grand total des taxes', 'Taxes scolaires', or full-year supplementary tax bills from an assessment revision / 'Avis de modification du rôle d'évaluation'). When multiple uploaded files contain distinct tax bills (e.g., municipal tax bill + school tax bill, or base bill + full-year supplementary bill), emit ONE separate extractedFields entry per sourceFile with its exact sourceFile and label in 'evidence' so the user can choose Replace vs. Add per row. Skip prorated partial-year duplicate bills and note them in 'warnings'.
4. monthsOwned: If an explicit purchase/closing date, notary signing date for 'Prêt / Achat', or new-owner tax start date (e.g., 'Période d'imposition : du 2025-02-14') is shown, compute whole months elapsed from that acquisition date to ${todayIso} and cite the exact date in 'evidence'.
5. purchasePrice: Extract ONLY from an actual purchase/sale price ('Prix d'achat', 'Prix de vente', 'Purchase Price'). NEVER confuse municipal assessed value ('Valeur inscrite au rôle d'évaluation', 'Valeur imposable', 'Valeur uniformisée') with purchasePrice.
6. Mortgage fields: downPaymentDollar, interestRate (nominal annual % like 4.89), loanTermYears (amortization years like 25), remainingBalance.
7. Ongoing costs: annualInsurance (annual total CAD), monthlyCondoFees (monthly CAD), fixedSellingCosts.
8. Property specs: bedrooms, bathrooms, sqft (note: lot area 'Superficie du terrain' in m² is NOT living area sqft).
9. extractedImprovements: Contractor renovation invoices or upgrade receipts only (never routine tax bills or notary fees).

CRITICAL FORMATTING RULES:
- For EVERY item in extractedFields, ALWAYS populate BOTH "rawValue" (as a clean string: e.g. "2250" or "3479.26" for numbers using dot decimals and no currency symbols, or the full address string for propertyAddress) AND "numericValue" (for numeric fields, using a plain JSON number).
- Never invent or guess figures not supported by the uploaded documents.
- ${languageNote}

Return ONLY structured JSON matching the response schema.`;

        const geminiResponseSchema = {
            type: Type.OBJECT,
            properties: {
              summary: {
                type: Type.STRING,
                description:
                  '2-3 sentence summary of which documents were analyzed and the key financial facts found.',
              },
              extractedFields: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    fieldKey: {
                      type: Type.STRING,
                      enum: [
                        'purchasePrice',
                        'downPaymentDollar',
                        'buyerClosingDollar',
                        'interestRate',
                        'loanTermYears',
                        'monthsOwned',
                        'remainingBalance',
                        'annualPropertyTax',
                        'annualInsurance',
                        'monthlyCondoFees',
                        'fixedSellingCosts',
                        'propertyAddress',
                        'bedrooms',
                        'bathrooms',
                        'sqft',
                      ],
                    },
                    rawValue: {
                      type: Type.STRING,
                      description:
                        'Required extracted value as a string: plain dot-decimal number for numeric fields (e.g. "2250", "3479.26", "22") or full street address for propertyAddress.',
                    },
                    numericValue: {
                      type: Type.NUMBER,
                      description: 'Numeric value for numeric fields (omit for propertyAddress).',
                    },
                    sourceFile: {
                      type: Type.STRING,
                      description: 'Filename where this value was found.',
                    },
                    evidence: {
                      type: Type.STRING,
                      description: 'Short verbatim quote or line-item calculation proving this value.',
                    },
                    confidence: {
                      type: Type.STRING,
                      enum: ['High', 'Medium', 'Low'],
                    },
                  },
                  required: ['fieldKey', 'rawValue', 'sourceFile', 'evidence', 'confidence'],
                },
              },
              extractedImprovements: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: {
                      type: Type.STRING,
                      description: 'Concise renovation or capital upgrade name.',
                    },
                    category: {
                      type: Type.STRING,
                      enum: [
                        'kitchen_bath',
                        'roof_exterior',
                        'systems_mechanical',
                        'flooring_interior',
                        'addition_structural',
                        'landscaping_outdoor',
                        'other',
                      ],
                    },
                    cost: {
                      type: Type.NUMBER,
                      description: 'Total invoice or receipt amount in CAD.',
                    },
                    sourceFile: {
                      type: Type.STRING,
                    },
                    evidence: {
                      type: Type.STRING,
                    },
                    confidence: {
                      type: Type.STRING,
                      enum: ['High', 'Medium', 'Low'],
                    },
                  },
                  required: ['name', 'category', 'cost', 'sourceFile', 'evidence', 'confidence'],
                },
              },
              warnings: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description:
                  'Optional notes about ambiguous lines, unreadable scans, or items skipped.',
              },
            },
            required: ['summary', 'extractedFields', 'extractedImprovements', 'warnings'],
        };

        const aiResult = await aiProvider.extractDocuments({
          promptText,
          parts: docParts,
          geminiResponseSchema,
        });

        const parsed = extractJsonObject(aiResult.rawText);

        if (!parsed) {
          res.status(502).json({
            error: isFr
              ? 'Impossible de structurer les données extraites de ces documents. Essayez une image ou un PDF plus net.'
              : 'Could not structure extracted data from these documents. Try a clearer scan or PDF.',
          });
          return;
        }

        const rawFieldsContainer = parsed.extractedFields ?? parsed.fields ?? parsed.extracted_fields;
        const rawFields: unknown[] = Array.isArray(rawFieldsContainer)
          ? rawFieldsContainer
          : rawFieldsContainer && typeof rawFieldsContainer === 'object'
          ? Object.entries(rawFieldsContainer as Record<string, unknown>).map(([k, v]) =>
              v && typeof v === 'object' ? { fieldKey: k, ...(v as Record<string, unknown>) } : { fieldKey: k, value: v }
            )
          : [];
        const llmFieldsByFile = new Map<
          string,
          Array<{ fieldKey: ExtractedFieldKey; value: number | string }>
        >();

        for (const item of rawFields) {
          if (!item || typeof item !== 'object') continue;
          const rec = item as Record<string, unknown>;
          const fieldKey = normalizeExtractedFieldKey(
            rec.fieldKey ?? rec.field_key ?? rec.key ?? rec.field ?? rec.name
          );
          if (!fieldKey || !ALLOWED_FIELD_KEYS.has(fieldKey)) continue;

          const textCandidate =
            typeof rec.rawValue === 'string'
              ? rec.rawValue
              : typeof rec.raw_value === 'string'
              ? rec.raw_value
              : typeof rec.textValue === 'string'
              ? rec.textValue
              : typeof rec.value === 'string'
              ? rec.value
              : undefined;
          const numCandidate =
            typeof rec.numericValue === 'number'
              ? rec.numericValue
              : typeof rec.numeric_value === 'number'
              ? rec.numeric_value
              : typeof rec.value === 'number'
              ? rec.value
              : undefined;

          const value = clampExtractedFieldValue(fieldKey, numCandidate, textCandidate);
          if (value === null) continue;

          const confidence = normalizeExtractionConfidence(rec.confidence);
          const sourceFile = sanitizeFilename(
            typeof rec.sourceFile === 'string' && rec.sourceFile.trim()
              ? rec.sourceFile
              : typeof rec.source_file === 'string' && rec.source_file.trim()
              ? rec.source_file
              : docParts[0]?.fileName ?? sanitizedFileNames[0]
          );
          const candidate = {
            fieldKey,
            value,
            sourceFile,
            evidence:
              typeof rec.evidence === 'string' ? rec.evidence.trim().slice(0, 240) : '',
            confidence,
          };

          mergeExtractedField(candidate);

          const perFile = llmFieldsByFile.get(sourceFile) ?? [];
          perFile.push({ fieldKey, value });
          llmFieldsByFile.set(sourceFile, perFile);
        }

        // Record LLM audit entries & run Self-Verifying Template Compiler for digital documents
        const learnedTemplates: LearnedTemplateSummary[] = [];
        for (const part of docParts) {
          const perFileFields = llmFieldsByFile.get(part.fileName) ?? [];
          fileAudits.push({
            fileName: part.fileName,
            method: 'llm',
            extractedCount: perFileFields.length,
            tokensSaved: false,
          });
        }

        diagnostics.push(
          `[Tier2] provider=${aiResult.provider} model=${aiResult.model} sentFiles=${docParts.length} rawFields=${rawFields.length} acceptedFields=${Array.from(llmFieldsByFile.values()).flat().length} keys=[${Array.from(new Set(Array.from(llmFieldsByFile.values()).flat().map((f) => f.fieldKey))).join(',')}]`
        );

        const compiledTemplates: DocumentExtractionTemplate[] = [];

        if (!learnTemplates) {
          diagnostics.push('[Compiler] skipped (learnTemplates=false)');
        } else if (llmTextCandidates.length === 0) {
          diagnostics.push(
            '[Compiler] skipped (no selectable local text from Tier 0 — scanned/CID/encrypted PDF or image)'
          );
        } else {
          for (const candidateDoc of llmTextCandidates) {
            const perFileFields =
              llmFieldsByFile.get(candidateDoc.fileName) ??
              (docParts.length === 1
                ? Array.from(llmFieldsByFile.values()).flat()
                : []);
            if (perFileFields.length === 0) {
              diagnostics.push(
                `[Compiler:${candidateDoc.fileName}] skipped (0 LLM fields attributed to file)`
              );
              continue;
            }

            const synthesis = synthesizeAndVerifyTemplateWithDiagnostics({
              rawText: candidateDoc.rawText,
              fileName: candidateDoc.fileName,
              fileKind: candidateDoc.fileKind,
              llmFields: perFileFields,
              todayIso,
            });
            diagnostics.push(
              `[Compiler:${candidateDoc.fileName}] outcome=${synthesis.outcome} candidates=${synthesis.candidateRuleCount} verified=${synthesis.verifiedRuleCount} matchAll=${synthesis.matchAllCount}${
                synthesis.valuePresence.length > 0
                  ? ` inRawText=[${synthesis.valuePresence.join(',')}]`
                  : ''
              }${
                synthesis.unmatchedFieldKeys.length > 0
                  ? ` unmatchedKeys=[${synthesis.unmatchedFieldKeys.join(',')}]`
                  : ''
              }`
            );

            const compiled = synthesis.template;
            if (compiled) {
              if (hasClientDbTemplates) {
                // Signed-in DB mode: hand verified template back to client for owner-only Firestore persistence
                compiledTemplates.push(compiled);
                learnedTemplates.push({
                  id: compiled.id,
                  name: compiled.name,
                  fieldCount: compiled.rules.length,
                });
                diagnostics.push(
                  `[Compiler:${candidateDoc.fileName}] handedBackForFirestore id=${compiled.id} rules=${compiled.rules.length}`
                );
              } else {
                // Signed-out fallback: persist to local server JSON store
                const saved = templateStore.saveLearnedTemplate(compiled);
                compiledTemplates.push(saved);
                learnedTemplates.push({
                  id: saved.id,
                  name: saved.name,
                  fieldCount: saved.rules.length,
                });
                diagnostics.push(
                  `[Compiler:${candidateDoc.fileName}] savedLocal id=${saved.id} rules=${saved.rules.length}`
                );
              }
            }
          }
        }

        const rawImprovements = Array.isArray(parsed.extractedImprovements)
          ? parsed.extractedImprovements
          : [];
        const extractedImprovements = rawImprovements
          .map((item, idx) => {
            if (!item || typeof item !== 'object') return null;
            const rec = item as Record<string, unknown>;
            const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 120) : '';
            const cost = toSafeNumber(rec.cost, 0);
            if (!name || cost <= 0 || cost > 50_000_000) return null;

            const rawCat = typeof rec.category === 'string' ? rec.category : 'other';
            const category = ALLOWED_IMPROVEMENT_CATEGORIES.has(rawCat) ? rawCat : 'other';

            return {
              id: `ext_imp_${Date.now().toString(36)}_${idx}`,
              name,
              category,
              cost: Math.round(cost),
              sourceFile: sanitizeFilename(
                typeof rec.sourceFile === 'string' && rec.sourceFile.trim()
                  ? rec.sourceFile
                  : sanitizedFileNames[0]
              ),
              evidence:
                typeof rec.evidence === 'string' ? rec.evidence.trim().slice(0, 240) : '',
              confidence: normalizeExtractionConfidence(rec.confidence),
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null)
          .slice(0, 30);

        const warnings = (Array.isArray(parsed.warnings) ? parsed.warnings : [])
          .map((w) => (typeof w === 'string' ? w.trim().slice(0, 240) : ''))
          .filter((w) => w.length > 0)
          .slice(0, 8);

        const summary =
          typeof parsed.summary === 'string' && parsed.summary.trim()
            ? parsed.summary.trim().slice(0, 1200)
            : isFr
            ? 'Documents analysés en mémoire et supprimés immédiatement après extraction.'
            : 'Documents analyzed in memory and discarded immediately after extraction.';

        const usedAnyTemplate = fileAudits.some((a) => a.method === 'template');
        extractionLog.info('parse.complete', {
          method: usedAnyTemplate ? 'hybrid' : 'llm',
          provider: aiResult.provider,
          model: aiResult.model,
          files: sanitizedFileNames.length,
          extractedFields: dedupedFields.size,
          extractedImprovements: extractedImprovements.length,
          learnedTemplates: learnedTemplates.length,
          storage: templateStorage,
          trace: diagnostics,
        });

        const extractionSummary: ExtractionPipelineSummary = {
          method: usedAnyTemplate ? 'hybrid' : 'llm',
          provider: aiResult.provider,
          model: aiResult.model,
          files: fileAudits,
          learnedTemplates,
          ...(compiledTemplates.length > 0 ? { compiledTemplates } : {}),
          templateStorage,
          diagnostics,
        };

        res.json({
          summary,
          fileNames: sanitizedFileNames,
          extractedFields: Array.from(dedupedFields.values()).slice(0, 25),
          extractedImprovements,
          warnings,
          parsedAt: new Date().toISOString(),
          extractionSummary,
        });
      } catch (err: unknown) {
        const { status, error } = formatAiProviderError(err, isFr, 'documents');
        extractionLog.error('parse.failed', { status, err });
        res.status(status).json({ error });
      } finally {
        // Explicit parse-and-discard: release buffer references immediately
        for (const f of files) {
          f.buffer = Buffer.alloc(0);
        }
      }
    });
  });

  // --- YNAB OAuth 2.0 & Read-Only Budget/Category Sync Proxy ---
  registerYnabRoutes(app, PORT, configStore);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const publicStatus = configStore.getPublicStatus();
    bootLog.info('server.listening', {
      port: PORT,
      nodeEnv: process.env.NODE_ENV || 'development',
      activeAiProvider: publicStatus.activeAiProvider,
      templatesLoaded: templateStore.listAll().length,
      ynabConfigured: publicStatus.ynab.configured,
    });
  });
}

createApp().catch((err) => {
  createServerLog('Server').error('server.boot_failed', { err });
  process.exit(1);
});
