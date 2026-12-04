import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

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

function toSafeNumber(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, val);
  if (typeof val === 'string') {
    const cleaned = val.replace(/[$,\s]/g, '');
    const parsed = parseFloat(cleaned);
    if (Number.isFinite(parsed)) return Math.max(0, parsed);
  }
  return fallback;
}

function toNullableNumber(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  const num = toSafeNumber(val, -1);
  return num >= 0 ? num : null;
}

function normalizeStatus(val: unknown): 'Sold' | 'Active' | 'Pending' | 'Estimated' {
  const str = String(val ?? '').toLowerCase();
  if (str.includes('sold') || str.includes('closed')) return 'Sold';
  if (str.includes('pending') || str.includes('under contract')) return 'Pending';
  if (str.includes('active') || str.includes('for sale') || str.includes('listed')) return 'Active';
  return 'Estimated';
}

function normalizeMarketCondition(
  val: unknown
): 'Seller Market' | 'Balanced Market' | 'Buyer Market' | 'Mixed' {
  const str = String(val ?? '').toLowerCase();
  if (str.includes('seller')) return 'Seller Market';
  if (str.includes('buyer')) return 'Buyer Market';
  if (str.includes('balanced')) return 'Balanced Market';
  return 'Mixed';
}

function normalizeConfidence(val: unknown): 'High' | 'Moderate' | 'Limited Data' {
  const str = String(val ?? '').toLowerCase();
  if (str.includes('high')) return 'High';
  if (str.includes('limited') || str.includes('low')) return 'Limited Data';
  return 'Moderate';
}

async function createApp() {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.post('/api/market-comps', async (req, res) => {
    try {
      const body = req.body ?? {};
      const address = typeof body.address === 'string' ? body.address.trim() : '';
      if (address.length < 3 || address.length > 220) {
        res.status(400).json({
          error: 'Please enter a valid street address, neighborhood, or ZIP code (3–220 characters).',
        });
        return;
      }

      const propertyType =
        typeof body.propertyType === 'string' && body.propertyType.trim()
          ? body.propertyType.trim().slice(0, 60)
          : 'Single Family';
      const bedrooms = toNullableNumber(body.bedrooms);
      const bathrooms = toNullableNumber(body.bathrooms);
      const sqft = toNullableNumber(body.sqft);
      const purchasePrice = toSafeNumber(body.purchasePrice, 0);
      const targetSalePrice = toSafeNumber(body.targetSalePrice, 0);
      const fullBreakEvenPrice = toSafeNumber(body.fullBreakEvenPrice, 0);
      const targetProfitMarginPercent = toSafeNumber(body.targetProfitMarginPercent, 0);

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Market search requires a Gemini API key. Check that GEMINI_API_KEY is configured in Settings > Secrets.',
        });
        return;
      }

      const specsParts: string[] = [propertyType];
      if (bedrooms !== null && bedrooms > 0) specsParts.push(`${bedrooms} bed`);
      if (bathrooms !== null && bathrooms > 0) specsParts.push(`${bathrooms} bath`);
      if (sqft !== null && sqft > 0) specsParts.push(`${Math.round(sqft).toLocaleString('en-US')} sq ft`);

      const systemInstruction = `You are a residential real estate comparative market analyst.
Use Google Search to find real, current comparable homes recently sold or currently for sale near the user's address or neighborhood, as well as local median home prices and price-per-square-foot benchmarks.
Be strictly factual and grounded in search results:
- Never fabricate street addresses or fake MLS numbers. If exact street-level comps are unavailable, report genuine nearby neighborhood sales, active listings, or ZIP-level benchmarks found in search results and label status honestly as "Sold", "Active", "Pending", or "Estimated".
- Return ONLY a single valid JSON object (no prose outside the JSON) matching this exact schema:
{
  "normalizedArea": "Neighborhood, City, ST ZIP",
  "estimatedLow": 450000,
  "estimatedMedian": 495000,
  "estimatedHigh": 540000,
  "medianPricePerSqft": 265,
  "marketCondition": "Seller Market | Balanced Market | Buyer Market | Mixed",
  "confidence": "High | Moderate | Limited Data",
  "summary": "2-3 sentence factual summary of local pricing trends and how comparable homes are trading in this area.",
  "pricingAdvice": "2-3 sentence practical comparison of the user's break-even and target price against the realistic local market range.",
  "comparables": [
    {
      "address": "Real nearby street address or neighborhood listing found in search",
      "price": 499000,
      "status": "Sold | Active | Pending | Estimated",
      "beds": 3,
      "baths": 2,
      "sqft": 1850,
      "pricePerSqft": 270,
      "distanceOrArea": "Nearby / same neighborhood or ZIP",
      "dateLabel": "e.g. Sold Oct 2026 or Listed Nov 2026",
      "notes": "Brief factual detail (condition, lot, renovation, or benchmark source)"
    }
  ]
}
Include 4 to 6 comparables when available in search results. All price values must be plain numbers in USD.`;

      const userPrompt = `Find realistic current market value and comparable home sales/listings for:
- Address / Location: ${address}
- Property Specs: ${specsParts.join(', ')}
- Homeowner Context: Original purchase price $${Math.round(purchasePrice).toLocaleString('en-US')}; Full Break-Even Sale Price $${Math.round(fullBreakEvenPrice).toLocaleString('en-US')}; Target Sale Price $${Math.round(targetSalePrice).toLocaleString('en-US')} (${targetProfitMarginPercent.toFixed(1)}% target profit margin).

Search recent sold homes, active listings, and median home value / price-per-sqft data around "${address}" for similar ${specsParts.join(', ')} properties. Return the structured JSON comparison.`;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: userPrompt,
        config: {
          systemInstruction,
          tools: [{ googleSearch: {} }],
        },
      });

      const rawText = response.text ?? '';
      const parsed = extractJsonObject(rawText);

      if (!parsed) {
        res.status(502).json({
          error:
            'Could not structure comparable sales data for that location. Try a more specific street address, city, and state or ZIP code.',
        });
        return;
      }

      // Extract grounded search sources
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const seenUrls = new Set<string>();
      const sources: { title: string; uri: string }[] = [];
      for (const chunk of chunks) {
        const uri = sanitizeHttpUrl(chunk.web?.uri);
        if (uri && !seenUrls.has(uri)) {
          seenUrls.add(uri);
          sources.push({
            title:
              typeof chunk.web?.title === 'string' && chunk.web.title.trim()
                ? chunk.web.title.trim()
                : new URL(uri).hostname.replace(/^www\./, ''),
            uri,
          });
        }
      }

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
          error:
            'No comparable home pricing data was found for that location. Try entering a city, state, and ZIP code.',
        });
        return;
      }

      // Ensure monotonic Low <= Median <= High
      if (estimatedLow > estimatedMedian) estimatedLow = Math.round(estimatedMedian * 0.94);
      if (estimatedHigh < estimatedMedian) estimatedHigh = Math.round(estimatedMedian * 1.06);

      const medianPricePerSqft = toNullableNumber(parsed.medianPricePerSqft);

      res.json({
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
            : 'Comparable pricing compiled from local listings and recent area sales.',
        pricingAdvice:
          typeof parsed.pricingAdvice === 'string' && parsed.pricingAdvice.trim()
            ? parsed.pricingAdvice.trim()
            : 'Compare your target sale price against the median comparable price range above.',
        comparables,
        sources,
        searchedAt: new Date().toISOString(),
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unexpected server error';
      console.error('Market comps lookup failed:', message);

      if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED') || message.includes('403')) {
        res.status(403).json({
          error:
            'Unable to authenticate with the Gemini API. Please check your API key in Settings > Secrets.',
        });
        return;
      }
      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        res.status(429).json({
          error:
            'Market search rate limit reached. Please wait a moment and try again, or upgrade your API key in Settings > Secrets.',
        });
        return;
      }

      res.status(502).json({
        error: 'Unable to complete the market comps search right now. Please try again shortly.',
      });
    }
  });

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
    console.log(`ClearBasis server running on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
