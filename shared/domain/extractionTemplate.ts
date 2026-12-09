import type { ExtractedFieldKey } from '../../src/types/calculator';

export type TemplateFieldValueType =
  | 'currency'
  | 'percent'
  | 'integer'
  | 'decimal'
  | 'date_to_months'
  | 'line_text';

/**
 * Safe, declarative Anchor DSL rule (no arbitrary regexes -> immune to ReDoS).
 * Locates a literal case/accent-insensitive anchor phrase in extracted text and
 * parses the structured value immediately following it.
 */
export interface TemplateFieldRule {
  fieldKey: ExtractedFieldKey;
  /** Literal structural heading/label preceding the value (e.g. "MONTANT TOTAL") */
  anchor: string;
  /** Which occurrence of `anchor` to match when it appears multiple times */
  occurrence?: 'first' | 'last';
  /** Expected data type of the extracted value */
  valueType: TemplateFieldValueType;
  /** Maximum characters after `anchor` to search for the value (default 120, max 300) */
  maxDistanceChars?: number;
  /** Optional line offset from the anchor line (0 = same line, 1..4 = following non-empty lines) */
  lineOffset?: 0 | 1 | 2 | 3 | 4;
}

export interface DocumentExtractionTemplate {
  id: string;
  name: string;
  description: string;
  source: 'builtin' | 'learned';
  fileTypes: Array<'pdf' | 'csv' | 'txt'>;
  /** All of these literal normalized phrases must exist in the document text */
  matchAll: string[];
  /** Optional secondary phrases; at least `minMatchAny` must match when provided */
  matchAny?: string[];
  minMatchAny?: number;
  /** Disambiguation: template is rejected if any of these phrases appear */
  excludeAny?: string[];
  rules: TemplateFieldRule[];
  /** Deterministic deduplication key derived from normalized sorted `matchAll` anchors */
  fingerprint?: string;
  createdAtIso?: string;
  hitCount?: number;
}

export type ExtractionMethod = 'template' | 'llm' | 'hybrid';

export interface FileExtractionAudit {
  fileName: string;
  method: 'template' | 'llm';
  templateId?: string;
  templateName?: string;
  extractedCount: number;
  tokensSaved: boolean;
}

export interface LearnedTemplateSummary {
  id: string;
  name: string;
  fieldCount: number;
}

export interface ExtractionPipelineSummary {
  method: ExtractionMethod;
  provider?: string;
  model?: string;
  files: FileExtractionAudit[];
  learnedTemplates: LearnedTemplateSummary[];
  /** Full self-verified learned templates returned so signed-in clients can persist them to Firestore DB */
  compiledTemplates?: DocumentExtractionTemplate[];
  /** Where learned templates were loaded from during this parse run */
  templateStorage?: 'firestore' | 'local';
  /** PII-safe structural trace log explaining Tier 0 / Tier 1 / Tier 2 / compiler decisions */
  diagnostics?: string[];
}

const VALID_FILE_TYPES = new Set<'pdf' | 'csv' | 'txt'>(['pdf', 'csv', 'txt']);
const VALID_VALUE_TYPES = new Set<TemplateFieldValueType>([
  'currency',
  'percent',
  'integer',
  'decimal',
  'date_to_months',
  'line_text',
]);
const VALID_FIELD_KEYS = new Set<string>([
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
const SAFE_TEMPLATE_ID_RE = /^[a-zA-Z0-9_-]{3,80}$/;

function normalizeFingerprintPart(phrase: string): string {
  return phrase
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Computes a deterministic deduplication key for a template from its `matchAll` anchors.
 */
export function computeTemplateFingerprint(matchAll: readonly string[]): string {
  return Array.from(
    new Set(matchAll.map(normalizeFingerprintPart).filter((p) => p.length > 0))
  )
    .sort()
    .join('|')
    .slice(0, 240);
}

/**
 * Strictly validates and bounds untrusted template arrays (e.g., uploaded from client
 * Firestore vault to the stateless BFF) before execution.
 */
export function sanitizeIncomingUserTemplates(
  raw: unknown,
  maxTemplates = 50
): DocumentExtractionTemplate[] {
  if (!Array.isArray(raw)) return [];

  const clean: DocumentExtractionTemplate[] = [];
  for (const item of raw.slice(0, maxTemplates)) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;

    const id = typeof rec.id === 'string' && SAFE_TEMPLATE_ID_RE.test(rec.id) ? rec.id : '';
    const name = typeof rec.name === 'string' ? rec.name.trim().slice(0, 120) : '';
    const description =
      typeof rec.description === 'string' ? rec.description.trim().slice(0, 300) : '';

    if (!id || !name) continue;

    const fileTypes = Array.isArray(rec.fileTypes)
      ? Array.from(
          new Set(
            rec.fileTypes.filter(
              (ft): ft is 'pdf' | 'csv' | 'txt' =>
                typeof ft === 'string' && VALID_FILE_TYPES.has(ft as 'pdf' | 'csv' | 'txt')
            )
          )
        )
      : [];
    if (fileTypes.length === 0) continue;

    const matchAll = Array.isArray(rec.matchAll)
      ? rec.matchAll
          .filter((p): p is string => typeof p === 'string')
          .map((p) => p.trim().slice(0, 80))
          .filter((p) => p.length >= 3)
          .slice(0, 10)
      : [];
    if (matchAll.length === 0) continue;

    const matchAny = Array.isArray(rec.matchAny)
      ? rec.matchAny
          .filter((p): p is string => typeof p === 'string')
          .map((p) => p.trim().slice(0, 80))
          .filter((p) => p.length >= 3)
          .slice(0, 10)
      : undefined;

    const excludeAny = Array.isArray(rec.excludeAny)
      ? rec.excludeAny
          .filter((p): p is string => typeof p === 'string')
          .map((p) => p.trim().slice(0, 80))
          .filter((p) => p.length >= 3)
          .slice(0, 10)
      : undefined;

    const minMatchAny =
      typeof rec.minMatchAny === 'number' && Number.isFinite(rec.minMatchAny)
        ? Math.max(0, Math.min(10, Math.round(rec.minMatchAny)))
        : undefined;

    const rules: TemplateFieldRule[] = [];
    if (Array.isArray(rec.rules)) {
      for (const rawRule of rec.rules.slice(0, 20)) {
        if (!rawRule || typeof rawRule !== 'object') continue;
        const r = rawRule as Record<string, unknown>;
        if (typeof r.fieldKey !== 'string' || !VALID_FIELD_KEYS.has(r.fieldKey)) continue;
        if (typeof r.anchor !== 'string') continue;
        const anchor = r.anchor.trim().slice(0, 80);
        if (anchor.length < 3) continue;
        if (
          typeof r.valueType !== 'string' ||
          !VALID_VALUE_TYPES.has(r.valueType as TemplateFieldValueType)
        ) {
          continue;
        }
        const occurrence = r.occurrence === 'last' ? 'last' : 'first';
        const maxDistanceChars =
          typeof r.maxDistanceChars === 'number' && Number.isFinite(r.maxDistanceChars)
            ? Math.max(20, Math.min(300, Math.round(r.maxDistanceChars)))
            : 120;
        const rawOffset =
          typeof r.lineOffset === 'number' && Number.isInteger(r.lineOffset)
            ? Math.max(0, Math.min(4, r.lineOffset))
            : 0;
        const lineOffset = rawOffset as 0 | 1 | 2 | 3 | 4;

        rules.push({
          fieldKey: r.fieldKey as ExtractedFieldKey,
          anchor,
          occurrence,
          valueType: r.valueType as TemplateFieldValueType,
          maxDistanceChars,
          lineOffset,
        });
      }
    }

    if (rules.length === 0) continue;

    clean.push({
      id,
      name,
      description,
      source: 'learned',
      fileTypes,
      matchAll,
      ...(matchAny && matchAny.length > 0 ? { matchAny } : {}),
      ...(minMatchAny !== undefined ? { minMatchAny } : {}),
      ...(excludeAny && excludeAny.length > 0 ? { excludeAny } : {}),
      rules,
      fingerprint: computeTemplateFingerprint(matchAll),
      createdAtIso: typeof rec.createdAtIso === 'string' ? rec.createdAtIso.slice(0, 40) : undefined,
      hitCount:
        typeof rec.hitCount === 'number' && Number.isFinite(rec.hitCount) && rec.hitCount >= 0
          ? Math.min(1_000_000, Math.round(rec.hitCount))
          : 0,
    });
  }

  return clean;
}

