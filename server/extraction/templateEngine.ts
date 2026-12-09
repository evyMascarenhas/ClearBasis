import {
  computeTemplateFingerprint,
  sanitizeIncomingUserTemplates,
  type DocumentExtractionTemplate,
  type TemplateFieldRule,
  type TemplateFieldValueType,
} from '../../shared/domain/extractionTemplate.ts';
import type { ExtractedFieldKey } from '../../src/types/calculator';

export interface TemplateExtractedField {
  fieldKey: ExtractedFieldKey;
  value: number | string;
  sourceFile: string;
  evidence: string;
  confidence: 'High' | 'Medium' | 'Low';
}

export const ALLOWED_EXTRACTION_FIELD_KEYS = new Set<string>([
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

const FIELD_KEY_ALIASES: Readonly<Record<string, ExtractedFieldKey>> = {
  purchaseprice: 'purchasePrice',
  saleprice: 'purchasePrice',
  downpaymentdollar: 'downPaymentDollar',
  downpayment: 'downPaymentDollar',
  buyerclosingdollar: 'buyerClosingDollar',
  buyerclosing: 'buyerClosingDollar',
  buyerclosingcosts: 'buyerClosingDollar',
  closingcosts: 'buyerClosingDollar',
  notaryfees: 'buyerClosingDollar',
  interestrate: 'interestRate',
  mortgagerate: 'interestRate',
  rate: 'interestRate',
  loantermyears: 'loanTermYears',
  loanterm: 'loanTermYears',
  amortization: 'loanTermYears',
  amortizationyears: 'loanTermYears',
  monthsowned: 'monthsOwned',
  ownershipmonths: 'monthsOwned',
  remainingbalance: 'remainingBalance',
  principalbalance: 'remainingBalance',
  mortgagebalance: 'remainingBalance',
  loanbalance: 'remainingBalance',
  annualpropertytax: 'annualPropertyTax',
  propertytax: 'annualPropertyTax',
  municipaltax: 'annualPropertyTax',
  annualtax: 'annualPropertyTax',
  annualinsurance: 'annualInsurance',
  homeinsurance: 'annualInsurance',
  propertyinsurance: 'annualInsurance',
  monthlycondofees: 'monthlyCondoFees',
  condofees: 'monthlyCondoFees',
  stratafees: 'monthlyCondoFees',
  hoafees: 'monthlyCondoFees',
  fixedsellingcosts: 'fixedSellingCosts',
  sellingcosts: 'fixedSellingCosts',
  propertyaddress: 'propertyAddress',
  civicaddress: 'propertyAddress',
  streetaddress: 'propertyAddress',
  address: 'propertyAddress',
  bedrooms: 'bedrooms',
  beds: 'bedrooms',
  bathrooms: 'bathrooms',
  baths: 'bathrooms',
  sqft: 'sqft',
  squarefeet: 'sqft',
  livingarea: 'sqft',
};

/**
 * Normalizes LLM-emitted field keys (camelCase, snake_case, spaced labels, or
 * common shorthand aliases) into a canonical `ExtractedFieldKey`, or `null`.
 */
export function normalizeExtractedFieldKey(raw: unknown): ExtractedFieldKey | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (ALLOWED_EXTRACTION_FIELD_KEYS.has(trimmed)) {
    return trimmed as ExtractedFieldKey;
  }
  const compact = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  return FIELD_KEY_ALIASES[compact] ?? null;
}

/**
 * Accent- and case-insensitive normalization for reliable bilingual (EN/FR) anchor matching.
 */
export function normalizeForMatching(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u00A0\u202F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Parses Canadian English ("1,250.50", "$650,000") and Quebec French
 * ("2 250,00 $", "4,89 %") localized numbers cleanly.
 */
export function parseLocalizedNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val !== 'string') return null;

  let cleaned = val
    .replace(/CAD/gi, '')
    .replace(/[$%]/g, '')
    .replace(/[\s\u00A0\u202F]+/g, '')
    .trim();

  const match = cleaned.match(/-?\d[\d.,]*/);
  if (!match) return null;
  cleaned = match[0];

  const hasComma = cleaned.includes(',');
  const hasDot = cleaned.includes('.');

  if (hasComma && hasDot) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      cleaned = cleaned.replace(/\./g, '').replace(',', '.');
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  } else if (hasComma && !hasDot) {
    const parts = cleaned.split(',');
    if (parts.length === 2 && parts[1].length !== 3) {
      cleaned = `${parts[0]}.${parts[1]}`;
    } else {
      cleaned = cleaned.replace(/,/g, '');
    }
  }

  const parsed = parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function clampExtractedFieldValue(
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
  const fromText =
    rawText === null || rawText === undefined || rawText === ''
      ? null
      : parseLocalizedNumber(rawText);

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

function parseDateToElapsedMonths(snippet: string, todayIso: string): number | null {
  const isoMatch = snippet.match(/\b(20\d{2}|19\d{2})[-/](0?[1-9]|1[0-2])[-/](0?[1-9]|[12]\d|3[01])\b/);
  let startMs: number | null = null;

  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    startMs = Date.UTC(Number(y), Number(m) - 1, Number(d));
  } else {
    // Support DD/MM/YYYY or Month DD, YYYY via Date.parse fallback
    const textDateMatch = snippet.match(
      /\b([A-Za-zÀ-ÿ]{3,12}\s+\d{1,2},?\s+(?:19|20)\d{2}|\d{1,2}\s+[A-Za-zÀ-ÿ]{3,12}\s+(?:19|20)\d{2})\b/
    );
    if (textDateMatch) {
      const frMonths: Record<string, string> = {
        janvier: 'January',
        fevrier: 'February',
        mars: 'March',
        avril: 'April',
        mai: 'May',
        juin: 'June',
        juillet: 'July',
        aout: 'August',
        septembre: 'September',
        octobre: 'October',
        novembre: 'November',
        decembre: 'December',
      };
      let normalized = normalizeForMatching(textDateMatch[1]);
      for (const [fr, en] of Object.entries(frMonths)) {
        normalized = normalized.replace(new RegExp(`\\b${fr}\\b`, 'g'), en);
      }
      const parsed = Date.parse(normalized);
      if (Number.isFinite(parsed)) startMs = parsed;
    }
  }

  if (startMs === null) return null;
  const [ty, tm, td] = todayIso.split('-').map(Number);
  const endMs = Date.UTC(ty, (tm || 1) - 1, td || 1);
  if (startMs > endMs) return null;

  const days = (endMs - startMs) / (1000 * 60 * 60 * 24);
  const months = Math.max(0, Math.round(days / 30.4375));
  return months <= 600 ? months : null;
}

/**
 * Matches the highest-specificity template whose literal structural anchors appear
 * in the extracted document text (ReDoS-free O(N) substring checks).
 */
export function matchBestTemplate(
  rawText: string,
  fileKind: 'pdf' | 'csv' | 'txt',
  templates: readonly DocumentExtractionTemplate[]
): DocumentExtractionTemplate | null {
  const normText = normalizeForMatching(rawText);
  let best: DocumentExtractionTemplate | null = null;
  let bestScore = -1;

  for (const tpl of templates) {
    if (!tpl.fileTypes.includes(fileKind)) continue;
    if (tpl.matchAll.length === 0 || tpl.rules.length === 0) continue;

    const allMatched = tpl.matchAll.every((phrase) =>
      normText.includes(normalizeForMatching(phrase))
    );
    if (!allMatched) continue;

    if (tpl.excludeAny?.some((phrase) => normText.includes(normalizeForMatching(phrase)))) {
      continue;
    }

    let anyCount = 0;
    if (tpl.matchAny && tpl.matchAny.length > 0) {
      for (const phrase of tpl.matchAny) {
        if (normText.includes(normalizeForMatching(phrase))) {
          anyCount++;
        }
      }
      const requiredAny = tpl.minMatchAny ?? 1;
      if (anyCount < requiredAny) continue;
    }

    // Prefer learned (user-specific) templates slightly over generic builtins on ties
    const score =
      tpl.matchAll.length * 4 + anyCount * 2 + tpl.rules.length + (tpl.source === 'learned' ? 3 : 0);

    if (score > bestScore) {
      bestScore = score;
      best = tpl;
    }
  }

  return best;
}

function extractValueFromSlice(
  slice: string,
  rule: TemplateFieldRule,
  todayIso: string
): number | string | null {
  if (rule.valueType === 'line_text') {
    const cleaned = slice
      .split(/\r?\n/)[0]
      .replace(/^["'\s:,;\t–—-]+/, '')
      .replace(/["']+$/, '')
      .trim()
      .slice(0, 220);
    return clampExtractedFieldValue(rule.fieldKey, null, cleaned);
  }

  if (rule.valueType === 'date_to_months') {
    const months = parseDateToElapsedMonths(slice, todayIso);
    return months !== null ? clampExtractedFieldValue(rule.fieldKey, months, null) : null;
  }

  // Collapse PDF kerning spaces around decimal separators (e.g. "2 250 , 00 $" -> "2 250,00 $")
  const normalizedNumSlice = slice.replace(/(\d)\s*([.,])\s*(\d{2}\b)/g, '$1$2$3');

  // Extract first localized number token (supporting Quebec space thousands like "3 479,26 $")
  const numTokenMatch = normalizedNumSlice.match(
    /(?:CA?\$|\$)?\s*(\d{1,3}(?:[\s\u00A0\u202F]\d{3})+(?:[.,]\d{1,4})?|\d[\d.,]*)\s*(?:\$|CAD|%)?/
  );
  if (!numTokenMatch) return null;
  const parsed = parseLocalizedNumber(numTokenMatch[1]);
  if (parsed === null) return null;

  return clampExtractedFieldValue(rule.fieldKey, parsed, numTokenMatch[1]);
}

/**
 * Safe Interpreter for the Declarative Anchor DSL.
 * Executes in strictly linear time with zero dynamic RegExp compilation.
 */
export function executeTemplate(
  rawText: string,
  fileName: string,
  template: DocumentExtractionTemplate,
  todayIso = new Date().toISOString().slice(0, 10)
): TemplateExtractedField[] {
  const lines = rawText.split(/\r?\n/);
  const collapsedLines = lines.map((line) =>
    line.replace(/[\u00A0\u202F]/g, ' ').replace(/\s+/g, ' ').trim()
  );
  const normLines = collapsedLines.map((line) => normalizeForMatching(line));
  const results = new Map<ExtractedFieldKey, TemplateExtractedField>();

  for (const rule of template.rules) {
    if (!ALLOWED_EXTRACTION_FIELD_KEYS.has(rule.fieldKey)) continue;
    const normAnchor = normalizeForMatching(rule.anchor);
    if (!normAnchor) continue;

    const matchingLineIndices: number[] = [];
    for (let idx = 0; idx < normLines.length; idx++) {
      if (normLines[idx].includes(normAnchor)) {
        matchingLineIndices.push(idx);
      }
    }
    if (matchingLineIndices.length === 0) continue;

    const chosenIdx =
      rule.occurrence === 'last'
        ? matchingLineIndices[matchingLineIndices.length - 1]
        : matchingLineIndices[0];

    const maxDist = Math.min(300, Math.max(20, rule.maxDistanceChars ?? 120));
    const offset = rule.lineOffset ?? 0;

    let extracted: number | string | null = null;
    let matchedSlice = '';
    let matchedLineOffset = offset;

    if (offset === 0) {
      // Align anchor offset on the whitespace-collapsed original line so leading indentation never shifts indices
      const collapsedLine = collapsedLines[chosenIdx];
      const normLine = normLines[chosenIdx];
      const anchorPos = normLine.indexOf(normAnchor);
      const afterAnchor = collapsedLine
        .slice(Math.min(collapsedLine.length, anchorPos + normAnchor.length))
        .slice(0, maxDist);

      if (afterAnchor.replace(/^["'\s:,;\t–—-]+/, '').trim()) {
        extracted = extractValueFromSlice(afterAnchor, rule, todayIso);
        if (extracted !== null) {
          matchedSlice = afterAnchor;
          matchedLineOffset = 0;
        }
      }

      // If same-line text after anchor had no extractable value (e.g. "MONTANT TOTAL À PAYER"
      // followed by the dollar amount on the next 1-3 lines in a PDF column), inspect following non-empty lines
      if (extracted === null) {
        let nonEmptySeen = 0;
        for (let lookIdx = chosenIdx + 1; lookIdx < collapsedLines.length && nonEmptySeen < 3; lookIdx++) {
          const lineText = collapsedLines[lookIdx];
          if (!lineText) continue;
          nonEmptySeen++;
          const candidateVal = extractValueFromSlice(lineText.slice(0, maxDist), rule, todayIso);
          if (candidateVal !== null) {
            extracted = candidateVal;
            matchedSlice = lineText.slice(0, maxDist);
            matchedLineOffset = nonEmptySeen;
            break;
          }
        }
      }
    } else {
      let nonEmptySeen = 0;
      let targetIdx = -1;
      for (let lookIdx = chosenIdx + 1; lookIdx < collapsedLines.length; lookIdx++) {
        if (!collapsedLines[lookIdx]) continue;
        nonEmptySeen++;
        if (nonEmptySeen === offset) {
          targetIdx = lookIdx;
          break;
        }
      }
      if (targetIdx !== -1) {
        matchedSlice = collapsedLines[targetIdx].slice(0, maxDist);
        extracted = extractValueFromSlice(matchedSlice, rule, todayIso);
      }
    }

    if (extracted === null) continue;

    const snippet = `${collapsedLines[chosenIdx]}${
      matchedLineOffset > 0 && matchedSlice ? ` -> ${matchedSlice.trim()}` : ''
    }`.slice(0, 190);

    results.set(rule.fieldKey, {
      fieldKey: rule.fieldKey,
      value: extracted,
      sourceFile: fileName,
      evidence: `[Template: ${template.name}] ${snippet}`.slice(0, 240),
      confidence: 'High',
    });
  }

  return Array.from(results.values());
}

// --- PII Guard & Self-Verifying Template Compiler ---

const CANADIAN_POSTAL_REGEX = /\b[a-z]\d[a-z]\s*\d[a-z]\d\b/i;
const LONG_DIGITS_REGEX = /\d{5,}/;
const CURRENCY_VALUE_REGEX = /(\$|cad)\s*\d|\d+[.,]\d{2}/i;
const STREET_NUMBER_REGEX = /^\d{1,5}\s*,?\s*(rue|avenue|ave|boul|blvd|street|st|road|rd|ch|chemin)\b/i;

/**
 * Ensures an anchor phrase is a generic structural heading and contains NO PII
 * (no postal codes, account/roll numbers, street numbers, or dollar figures).
 */
export function isSafeStructuralAnchor(phrase: string): boolean {
  const trimmed = phrase.trim();
  if (trimmed.length < 4 || trimmed.length > 80) return false;
  if (CANADIAN_POSTAL_REGEX.test(trimmed)) return false;
  if (LONG_DIGITS_REGEX.test(trimmed)) return false;
  if (CURRENCY_VALUE_REGEX.test(trimmed)) return false;
  if (STREET_NUMBER_REGEX.test(trimmed)) return false;
  // Must contain at least 3 letters so punctuation/number-only strings are rejected
  const letterCount = (trimmed.match(/[a-zA-Z\u00C0-\u024F]/g) ?? []).length;
  return letterCount >= 3;
}

function defaultValueTypeForField(fieldKey: ExtractedFieldKey): TemplateFieldValueType {
  if (fieldKey === 'propertyAddress') return 'line_text';
  if (fieldKey === 'interestRate') return 'percent';
  if (fieldKey === 'loanTermYears' || fieldKey === 'monthsOwned' || fieldKey === 'sqft') {
    return 'integer';
  }
  if (fieldKey === 'bedrooms' || fieldKey === 'bathrooms') return 'decimal';
  return 'currency';
}

function valuesMatchGroundTruth(
  extracted: number | string,
  expected: number | string
): boolean {
  if (typeof extracted === 'number' && typeof expected === 'number') {
    if (expected === 0) return extracted === 0;
    return Math.abs(extracted - expected) / Math.abs(expected) <= 0.005;
  }
  if (typeof extracted === 'string' && typeof expected === 'string') {
    const a = normalizeForMatching(extracted);
    const b = normalizeForMatching(expected);
    return a === b || a.includes(b) || b.includes(a);
  }
  return false;
}

export type TemplateSynthesisOutcome =
  | 'compiled'
  | 'no_fields'
  | 'too_few_lines'
  | 'no_anchors_matched'
  | 'too_few_headers'
  | 'failed_self_verify';

export interface TemplateSynthesisResult {
  template: DocumentExtractionTemplate | null;
  outcome: TemplateSynthesisOutcome;
  candidateRuleCount: number;
  verifiedRuleCount: number;
  matchAllCount: number;
  unmatchedFieldKeys: string[];
  /** PII-safe check showing whether each LLM value appeared in Tier 0 text and at which line index */
  valuePresence: string[];
}

function findValueLineIndex(
  lines: readonly string[],
  fieldKey: ExtractedFieldKey,
  expected: number | string,
  todayIso: string
): number {
  const valueType = defaultValueTypeForField(fieldKey);
  const dummyRule: TemplateFieldRule = {
    fieldKey,
    anchor: '_',
    valueType,
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (typeof expected === 'number') {
      const normalized = line.replace(/(\d)\s*([.,])\s*(\d{2}\b)/g, '$1$2$3');
      const matches = normalized.matchAll(
        /(?:CA?\$|\$)?\s*(\d{1,3}(?:[\s\u00A0\u202F]\d{3})+(?:[.,]\d{1,4})?|\d[\d.,]*)/g
      );
      for (const m of matches) {
        const parsed = parseLocalizedNumber(m[1]);
        if (parsed !== null) {
          const clamped = clampExtractedFieldValue(fieldKey, parsed, m[1]);
          if (clamped !== null && valuesMatchGroundTruth(clamped, expected)) {
            return i;
          }
        }
      }
    } else {
      const extracted = extractValueFromSlice(line, dummyRule, todayIso);
      if (extracted !== null && valuesMatchGroundTruth(extracted, expected)) {
        return i;
      }
    }
  }
  return -1;
}

/**
 * Self-Verifying Template Compiler with structured, PII-safe diagnostics (zero extra LLM tokens):
 * Given a document's locally extracted text and the LLM's extracted ground-truth fields:
 *   1. Locates the structural heading anchor preceding each extracted value across 3 common PDF layouts:
 *      (a) delimited same-line (`Label: Value`, `Label, Value`, `Label\tValue`, `Label  Value`)
 *      (b) space-separated same-line (`Grand total des taxes 3 479,26 $`)
 *      (c) multi-line PDF table layout (label on line `i`, value on line `i + 1..4`)
 *   2. Rejects any anchor containing PII (addresses, postal codes, account numbers).
 *   3. Picks 2-3 generic top-of-document headings as `matchAll` fingerprints.
 *   4. Immediately runs `executeTemplate()` on the exact same text to self-verify
 *      that every compiled rule reproduces the LLM's output with 100% precision.
 */
export function synthesizeAndVerifyTemplateWithDiagnostics(params: {
  rawText: string;
  fileName: string;
  fileKind: 'pdf' | 'csv' | 'txt';
  llmFields: Array<{ fieldKey: ExtractedFieldKey; value: number | string }>;
  todayIso?: string;
}): TemplateSynthesisResult {
  const { rawText, fileName, fileKind, llmFields, todayIso = new Date().toISOString().slice(0, 10) } = params;
  if (llmFields.length === 0) {
    return {
      template: null,
      outcome: 'no_fields',
      candidateRuleCount: 0,
      verifiedRuleCount: 0,
      matchAllCount: 0,
      unmatchedFieldKeys: [],
      valuePresence: [],
    };
  }

  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) {
    return {
      template: null,
      outcome: 'too_few_lines',
      candidateRuleCount: 0,
      verifiedRuleCount: 0,
      matchAllCount: 0,
      unmatchedFieldKeys: llmFields.map((f) => f.fieldKey),
      valuePresence: [],
    };
  }

  const normLines = lines.map((l) => normalizeForMatching(l));
  const candidateRules: TemplateFieldRule[] = [];
  const unmatchedFieldKeys: string[] = [];
  const valuePresence: string[] = [];

  const pickOccurrence = (anchor: string, matchedLineIdx: number): 'first' | 'last' => {
    const normAnchor = normalizeForMatching(anchor);
    const firstIdx = normLines.findIndex((l) => l.includes(normAnchor));
    return firstIdx !== -1 && firstIdx < matchedLineIdx ? 'last' : 'first';
  };

  for (const field of llmFields) {
    if (!ALLOWED_EXTRACTION_FIELD_KEYS.has(field.fieldKey)) continue;
    // Skip monthsOwned synthesis since LLM computes elapsed months from an acquisition date
    if (field.fieldKey === 'monthsOwned') continue;

    const valueLineIdx = findValueLineIndex(lines, field.fieldKey, field.value, todayIso);
    valuePresence.push(
      valueLineIdx >= 0 ? `${field.fieldKey}:yes@L${valueLineIdx + 1}` : `${field.fieldKey}:no`
    );

    const valueType = defaultValueTypeForField(field.fieldKey);
    let matchedRule: TemplateFieldRule | null = null;

    // Pass 1: Same-line delimited (`Label: Value`, `Label, Value`, `Label\tValue`, `Label  Value`)
    for (let idx = 0; idx < lines.length; idx++) {
      const line = lines[idx];
      const sepMatch = line.match(/^([^:,\t]{4,70}?)(?:\s*[:,\t]\s*|\s{2,})(.+)$/);
      if (!sepMatch) continue;

      const rawLabel = sepMatch[1].trim();
      const rawRest = sepMatch[2].trim();
      if (!isSafeStructuralAnchor(rawLabel)) continue;

      const testRule: TemplateFieldRule = {
        fieldKey: field.fieldKey,
        anchor: rawLabel,
        valueType,
        occurrence: pickOccurrence(rawLabel, idx),
        maxDistanceChars: 140,
        lineOffset: 0,
      };

      const testExtracted = extractValueFromSlice(rawRest, testRule, todayIso);
      if (testExtracted !== null && valuesMatchGroundTruth(testExtracted, field.value)) {
        matchedRule = testRule;
        break;
      }
    }

    // Pass 2: Same-line space-separated numeric/currency PDF row (e.g. "Grand total des taxes 3 479,26 $")
    if (!matchedRule && valueType !== 'line_text') {
      for (let idx = 0; idx < lines.length; idx++) {
        const line = lines[idx];
        const spaceNumMatch = line.match(
          /^([A-Za-zÀ-ÿ][^0-9$%]{3,68}?)\s+((?:CA?\$|\$)?\s*\d[\d\s\u00A0\u202F.,]*(?:\s*(?:\$|CAD|%))?.*)$/
        );
        if (!spaceNumMatch) continue;

        const rawLabel = spaceNumMatch[1].replace(/[:–—-]+$/, '').trim();
        const rawRest = spaceNumMatch[2].trim();
        if (!isSafeStructuralAnchor(rawLabel)) continue;

        const testRule: TemplateFieldRule = {
          fieldKey: field.fieldKey,
          anchor: rawLabel,
          valueType,
          occurrence: pickOccurrence(rawLabel, idx),
          maxDistanceChars: 140,
          lineOffset: 0,
        };

        const testExtracted = extractValueFromSlice(rawRest, testRule, todayIso);
        if (testExtracted !== null && valuesMatchGroundTruth(testExtracted, field.value)) {
          matchedRule = testRule;
          break;
        }
      }
    }

    // Pass 3: Multi-line PDF table layout (safe structural heading on line i, value on line i + 1..4)
    if (!matchedRule) {
      outer: for (const offset of [1, 2, 3, 4] as const) {
        for (let idx = 0; idx + offset < lines.length; idx++) {
          const rawLabel = lines[idx].replace(/[:–—-]+$/, '').trim();
          const targetLine = lines[idx + offset];
          if (!isSafeStructuralAnchor(rawLabel)) continue;

          const testRule: TemplateFieldRule = {
            fieldKey: field.fieldKey,
            anchor: rawLabel,
            valueType,
            occurrence: pickOccurrence(rawLabel, idx),
            maxDistanceChars: 160,
            lineOffset: offset,
          };

          const testExtracted = extractValueFromSlice(targetLine, testRule, todayIso);
          if (testExtracted !== null && valuesMatchGroundTruth(testExtracted, field.value)) {
            matchedRule = testRule;
            break outer;
          }
        }
      }
    }

    if (matchedRule) {
      candidateRules.push(matchedRule);
    } else {
      unmatchedFieldKeys.push(field.fieldKey);
    }
  }

  if (candidateRules.length === 0) {
    return {
      template: null,
      outcome: 'no_anchors_matched',
      candidateRuleCount: 0,
      verifiedRuleCount: 0,
      matchAllCount: 0,
      unmatchedFieldKeys,
      valuePresence,
    };
  }

  // Choose 2-3 safe structural fingerprint phrases from header lines + rule anchors
  const matchAllSet = new Set<string>();
  for (const line of lines.slice(0, 16)) {
    const cleanHeader = line.replace(/[:|,].*$/, '').trim();
    if (isSafeStructuralAnchor(cleanHeader)) {
      matchAllSet.add(cleanHeader);
      if (matchAllSet.size >= 2) break;
    }
  }
  for (const rule of candidateRules) {
    if (matchAllSet.size >= 3) break;
    matchAllSet.add(rule.anchor);
  }

  const matchAll = Array.from(matchAllSet);
  if (matchAll.length < 2) {
    return {
      template: null,
      outcome: 'too_few_headers',
      candidateRuleCount: candidateRules.length,
      verifiedRuleCount: 0,
      matchAllCount: matchAll.length,
      unmatchedFieldKeys,
      valuePresence,
    };
  }

  const baseName = fileName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  const safeTitle = isSafeStructuralAnchor(baseName)
    ? `Learned: ${baseName.slice(0, 48)}`
    : `Learned ${fileKind.toUpperCase()} Pattern (${matchAll[0].slice(0, 36)})`;

  const candidate: DocumentExtractionTemplate = {
    id: `learned_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    name: safeTitle,
    description: `Auto-compiled from ${candidateRules.length} verified field anchor(s).`,
    source: 'learned',
    fileTypes: [fileKind],
    matchAll,
    rules: candidateRules,
    fingerprint: computeTemplateFingerprint(matchAll),
    createdAtIso: new Date().toISOString(),
    hitCount: 0,
  };

  // --- SELF-VERIFICATION GATE ---
  // Execute the compiled template end-to-end against rawText and verify every rule matches ground truth.
  const verificationRun = executeTemplate(rawText, fileName, candidate, todayIso);
  const expectedByKey = new Map(llmFields.map((f) => [f.fieldKey, f.value]));

  const verifiedRules: TemplateFieldRule[] = [];
  for (const rule of candidate.rules) {
    const produced = verificationRun.find((r) => r.fieldKey === rule.fieldKey);
    const expected = expectedByKey.get(rule.fieldKey);
    if (produced && expected !== undefined && valuesMatchGroundTruth(produced.value, expected)) {
      verifiedRules.push(rule);
    }
  }

  if (verifiedRules.length === 0) {
    return {
      template: null,
      outcome: 'failed_self_verify',
      candidateRuleCount: candidateRules.length,
      verifiedRuleCount: 0,
      matchAllCount: matchAll.length,
      unmatchedFieldKeys,
      valuePresence,
    };
  }

  return {
    template: {
      ...candidate,
      description: `Auto-compiled from ${verifiedRules.length} verified field anchor(s).`,
      rules: verifiedRules,
    },
    outcome: 'compiled',
    candidateRuleCount: candidateRules.length,
    verifiedRuleCount: verifiedRules.length,
    matchAllCount: matchAll.length,
    unmatchedFieldKeys,
    valuePresence,
  };
}

export function synthesizeAndVerifyTemplate(params: {
  rawText: string;
  fileName: string;
  fileKind: 'pdf' | 'csv' | 'txt';
  llmFields: Array<{ fieldKey: ExtractedFieldKey; value: number | string }>;
  todayIso?: string;
}): DocumentExtractionTemplate | null {
  return synthesizeAndVerifyTemplateWithDiagnostics(params).template;
}

/**
 * Validates and filters client-supplied Firestore templates before executing them
 * on the stateless Express BFF (enforces schema bounds + PII-safe anchors).
 */
export function sanitizeUserTemplatesForExecution(raw: unknown): DocumentExtractionTemplate[] {
  const sanitized = sanitizeIncomingUserTemplates(raw, 50);
  const safe: DocumentExtractionTemplate[] = [];

  for (const tpl of sanitized) {
    const safeMatchAll = tpl.matchAll.filter(isSafeStructuralAnchor);
    const safeRules = tpl.rules.filter((r) => isSafeStructuralAnchor(r.anchor));
    if (safeMatchAll.length === 0 || safeRules.length === 0) continue;
    safe.push({
      ...tpl,
      matchAll: safeMatchAll,
      rules: safeRules,
      fingerprint: computeTemplateFingerprint(safeMatchAll),
    });
  }

  return safe;
}

