import type {
  CalculatorInputs,
  ExtractedFieldItem,
  ExtractedFieldKey,
  ExtractedImprovementItem,
  ImprovementItem,
  PropertyProfile,
  YnabMappedFieldPreview,
  YnabMappedImprovementPreview,
} from '../types/calculator';
import { MAX_LOAN_TERM_YEARS, MAX_SIMULATION_MONTHS } from './mortgage.ts';

export const MAX_IMPROVEMENTS = 40;

/**
 * Dollar-cost buckets where users may legitimately combine multiple documents
 * (e.g., municipal + school tax bills, or notary + welcome tax closing bills)
 * instead of replacing the existing value.
 */
export const ADDITIVE_EXTRACTION_FIELD_KEYS: ReadonlySet<ExtractedFieldKey> = new Set([
  'annualPropertyTax',
  'buyerClosingDollar',
  'annualInsurance',
  'monthlyCondoFees',
  'fixedSellingCosts',
]);

export function isAdditiveFieldKey(key: ExtractedFieldKey): boolean {
  return ADDITIVE_EXTRACTION_FIELD_KEYS.has(key);
}

const ADDITIVE_FIELD_CAPS: Partial<Record<ExtractedFieldKey, number>> = {
  annualPropertyTax: 1_000_000,
  annualInsurance: 1_000_000,
  monthlyCondoFees: 100_000,
  buyerClosingDollar: 100_000_000,
  fixedSellingCosts: 10_000_000,
};

/**
 * Computes the final resolved numeric value for each selected field row in order,
 * respecting per-row `applyMode` ('replace' | 'add') against current calculator values.
 * Used both for applying patches and for live preview totals in the Review UI.
 */
export function resolveDocumentFieldValues(
  fields: readonly ExtractedFieldItem[],
  currentValues: Partial<Record<ExtractedFieldKey, number>> = {}
): Map<ExtractedFieldKey, number> {
  const resolved = new Map<ExtractedFieldKey, number>();

  for (const field of fields) {
    if (field.fieldKey === 'propertyAddress') continue;
    const num = Number(field.value);
    if (!Number.isFinite(num) || num < 0) continue;

    if (isAdditiveFieldKey(field.fieldKey) && field.applyMode === 'add') {
      const base = resolved.has(field.fieldKey)
        ? resolved.get(field.fieldKey)!
        : Math.max(0, Number(currentValues[field.fieldKey] ?? 0));
      const cap = ADDITIVE_FIELD_CAPS[field.fieldKey] ?? 100_000_000;
      resolved.set(field.fieldKey, Math.min(cap, Math.round(base + num)));
    } else {
      resolved.set(field.fieldKey, num);
    }
  }

  return resolved;
}

/**
 * Canonical internal patch representing external data imported into the ClearBasis
 * workspace (Adapter Pattern: decouples external ingestion schemas from UI state).
 */
export interface WorkspaceIngestionPatch {
  inputs: Partial<CalculatorInputs>;
  propertyProfile: Partial<PropertyProfile>;
  improvements?: {
    items: Array<Omit<ImprovementItem, 'id'>>;
    mode: 'append' | 'replace';
    idPrefix: string;
  };
}

/**
 * Adapter: Translates AI-extracted document fields & upgrade receipts into a canonical
 * WorkspaceIngestionPatch, supporting per-row Replace vs. Add on additive cost fields.
 */
export function adaptDocumentExtraction(
  fields: ExtractedFieldItem[],
  improvements: ExtractedImprovementItem[],
  currentValues: Partial<Record<ExtractedFieldKey, number>> = {}
): WorkspaceIngestionPatch {
  const inputPatch: Partial<CalculatorInputs> = {};
  const profilePatch: Partial<PropertyProfile> = {};

  for (const field of fields) {
    if (field.fieldKey === 'propertyAddress') {
      if (typeof field.value === 'string' && field.value.trim()) {
        profilePatch.address = field.value.trim();
      }
    }
  }

  const resolvedNumbers = resolveDocumentFieldValues(fields, currentValues);

  for (const [fieldKey, num] of resolvedNumbers.entries()) {
    switch (fieldKey) {
      case 'purchasePrice':
        inputPatch.purchasePrice = num;
        break;
      case 'downPaymentDollar':
        inputPatch.downPaymentMode = 'dollar';
        inputPatch.downPaymentValue = num;
        break;
      case 'buyerClosingDollar':
        inputPatch.buyerClosingMode = 'dollar';
        inputPatch.buyerClosingValue = num;
        break;
      case 'interestRate':
        inputPatch.interestRate = Math.min(30, num);
        break;
      case 'loanTermYears':
        inputPatch.loanTermYears = Math.max(1, Math.min(MAX_LOAN_TERM_YEARS, Math.round(num)));
        break;
      case 'monthsOwned':
        inputPatch.monthsOwned = Math.min(MAX_SIMULATION_MONTHS, Math.round(num));
        break;
      case 'remainingBalance':
        inputPatch.useCustomBalanceOverride = true;
        inputPatch.customRemainingBalance = num;
        break;
      case 'annualPropertyTax':
        inputPatch.propertyTaxMode = 'dollar';
        inputPatch.propertyTaxValue = num;
        break;
      case 'annualInsurance':
        inputPatch.annualInsurance = num;
        break;
      case 'monthlyCondoFees':
        inputPatch.monthlyCondoFees = num;
        break;
      case 'fixedSellingCosts':
        inputPatch.fixedSellingCosts = num;
        break;
      case 'bedrooms':
        profilePatch.bedrooms = num;
        break;
      case 'bathrooms':
        profilePatch.bathrooms = num;
        break;
      case 'sqft':
        profilePatch.sqft = Math.round(num);
        break;
    }
  }

  return {
    inputs: inputPatch,
    propertyProfile: profilePatch,
    improvements:
      improvements.length > 0
        ? {
            mode: 'append',
            idPrefix: 'doc_imp',
            items: improvements.map((imp) => ({
              name: imp.name.slice(0, 120),
              category: imp.category,
              cost: Math.max(0, Math.round(imp.cost)),
            })),
          }
        : undefined,
  };
}

/**
 * Adapter: Translates YNAB live sync preview fields & improvements into a canonical
 * WorkspaceIngestionPatch.
 */
export function adaptYnabPreview(params: {
  fields: YnabMappedFieldPreview[];
  improvements: YnabMappedImprovementPreview[];
  replaceExistingImprovements: boolean;
}): WorkspaceIngestionPatch {
  const inputPatch: Partial<CalculatorInputs> = {};
  let touchedCarrying = false;

  for (const item of params.fields) {
    const val = Number(item.value);
    if (!Number.isFinite(val) || val < 0) continue;

    switch (item.fieldKey) {
      case 'annualPropertyTax':
        inputPatch.propertyTaxMode = 'dollar';
        inputPatch.propertyTaxValue = Math.round(val);
        touchedCarrying = true;
        break;
      case 'annualInsurance':
        inputPatch.annualInsurance = Math.round(val);
        touchedCarrying = true;
        break;
      case 'monthlyCondoFees':
        inputPatch.monthlyCondoFees = Math.round(val);
        touchedCarrying = true;
        break;
      case 'monthlyMaintenance':
        inputPatch.maintenanceMode = 'dollar';
        inputPatch.maintenanceValue = Math.round(val);
        touchedCarrying = true;
        break;
      case 'monthlyOtherCarrying':
        inputPatch.monthlyOtherCarrying = Math.round(val);
        touchedCarrying = true;
        break;
      case 'monthsOwned':
        inputPatch.monthsOwned = Math.max(0, Math.min(MAX_SIMULATION_MONTHS, Math.round(val)));
        break;
      case 'extraMonthlyPrincipal':
        inputPatch.extraMonthlyPrincipal = Math.round(val);
        break;
      case 'lumpSumPrincipal':
        inputPatch.lumpSumPrincipal = Math.round(val);
        break;
      case 'buyerClosingDollar':
        inputPatch.buyerClosingMode = 'dollar';
        inputPatch.buyerClosingValue = Math.round(val);
        break;
      case 'fixedSellingCosts':
        inputPatch.fixedSellingCosts = Math.round(val);
        break;
      case 'remainingBalance':
        inputPatch.useCustomBalanceOverride = true;
        inputPatch.customRemainingBalance = Math.round(val);
        break;
      case 'interestRate':
        inputPatch.interestRate = Math.min(30, Math.max(0, val));
        break;
    }
  }

  if (touchedCarrying) {
    inputPatch.includeCarryingCosts = true;
  }

  return {
    inputs: inputPatch,
    propertyProfile: {},
    improvements:
      params.improvements.length > 0
        ? {
            mode: params.replaceExistingImprovements ? 'replace' : 'append',
            idPrefix: 'ynab_imp',
            items: params.improvements.map((imp) => ({
              name: imp.name.slice(0, 120),
              category: imp.category,
              cost: Math.max(0, Math.round(imp.cost)),
            })),
          }
        : undefined,
  };
}

/**
 * Pure reducer helper applying a WorkspaceIngestionPatch immutably to CalculatorInputs
 * while enforcing the Firestore 40-improvement cap.
 */
export function applyInputsIngestionPatch(
  prev: CalculatorInputs,
  patch: WorkspaceIngestionPatch,
  nowMs = Date.now()
): CalculatorInputs {
  const impSpec = patch.improvements;
  const nextImprovements: ImprovementItem[] =
    impSpec && impSpec.items.length > 0
      ? (impSpec.mode === 'replace'
          ? impSpec.items.map((item, idx) => ({
              id: `${impSpec.idPrefix}_${nowMs.toString(36)}_${idx}`,
              ...item,
            }))
          : [
              ...prev.improvements,
              ...impSpec.items.map((item, idx) => ({
                id: `${impSpec.idPrefix}_${nowMs.toString(36)}_${idx}`,
                ...item,
              })),
            ]
        ).slice(0, MAX_IMPROVEMENTS)
      : prev.improvements;

  return {
    ...prev,
    ...patch.inputs,
    improvements: nextImprovements,
  };
}
