import fs from 'fs';
import path from 'path';
import {
  computeTemplateFingerprint,
  type DocumentExtractionTemplate,
} from '../../shared/domain/extractionTemplate.ts';

export const BUILTIN_EXTRACTION_TEMPLATES: readonly DocumentExtractionTemplate[] = [
  {
    id: 'builtin-qc-notary-invoice-v1',
    name: 'Quebec Notary Invoice (Prêt / Achat)',
    description:
      'Extracts total notary closing fees (tax-included) and civic address from Quebec Prêt / Achat statements.',
    source: 'builtin',
    fileTypes: ['pdf', 'txt'],
    matchAll: ['notaire', 'montant total'],
    matchAny: ['pret / achat', 'honoraires pour services professionnels', 'tps', 'tvq'],
    minMatchAny: 1,
    rules: [
      {
        fieldKey: 'buyerClosingDollar',
        anchor: 'MONTANT TOTAL',
        occurrence: 'last',
        valueType: 'currency',
        maxDistanceChars: 90,
      },
      {
        fieldKey: 'propertyAddress',
        anchor: "Adresse de l'immeuble",
        valueType: 'line_text',
        maxDistanceChars: 160,
      },
      {
        fieldKey: 'monthsOwned',
        anchor: 'Date de signature',
        valueType: 'date_to_months',
        maxDistanceChars: 60,
      },
    ],
  },
  {
    id: 'builtin-qc-municipal-tax-v1',
    name: 'Quebec Municipal Property Tax Bill',
    description:
      'Extracts annual municipal property taxes, subject civic address, and new-owner imposition start date.',
    source: 'builtin',
    fileTypes: ['pdf', 'txt'],
    matchAll: ['taxes municipales'],
    matchAny: ['role d\'evaluation', 'total taxes foncieres', 'grand total des taxes', 'compte de taxes'],
    minMatchAny: 1,
    rules: [
      {
        fieldKey: 'annualPropertyTax',
        anchor: 'Total taxes foncieres annuelles',
        occurrence: 'last',
        valueType: 'currency',
        maxDistanceChars: 100,
      },
      {
        fieldKey: 'annualPropertyTax',
        anchor: 'Grand total des taxes',
        occurrence: 'last',
        valueType: 'currency',
        maxDistanceChars: 100,
      },
      {
        fieldKey: 'propertyAddress',
        anchor: "Adresse de l'immeuble",
        valueType: 'line_text',
        maxDistanceChars: 160,
      },
      {
        fieldKey: 'propertyAddress',
        anchor: "Designation de l'immeuble",
        valueType: 'line_text',
        maxDistanceChars: 160,
      },
      {
        fieldKey: 'monthsOwned',
        anchor: "Periode d'imposition",
        valueType: 'date_to_months',
        maxDistanceChars: 80,
      },
    ],
  },
  {
    id: 'builtin-qc-school-tax-v1',
    name: 'Quebec School Tax Bill (Taxes scolaires)',
    description:
      'Extracts annual school tax total and subject civic address from Quebec school board / centre de services scolaire bills.',
    source: 'builtin',
    fileTypes: ['pdf', 'txt'],
    matchAll: ['taxe scolaire'],
    matchAny: [
      'centre de services scolaire',
      'commission scolaire',
      'montant total',
      'total a payer',
      'solde a payer',
    ],
    minMatchAny: 1,
    rules: [
      {
        fieldKey: 'annualPropertyTax',
        anchor: 'Total a payer',
        occurrence: 'last',
        valueType: 'currency',
        maxDistanceChars: 100,
      },
      {
        fieldKey: 'annualPropertyTax',
        anchor: 'Montant total',
        occurrence: 'last',
        valueType: 'currency',
        maxDistanceChars: 100,
      },
      {
        fieldKey: 'propertyAddress',
        anchor: "Adresse de l'immeuble",
        valueType: 'line_text',
        maxDistanceChars: 160,
      },
    ],
  },
  {
    id: 'builtin-ca-mortgage-statement-v1',
    name: 'Canadian Mortgage Statement (EN/FR)',
    description:
      'Extracts remaining principal balance, nominal interest rate, amortization years, and address from Canadian mortgage statements.',
    source: 'builtin',
    fileTypes: ['pdf', 'txt'],
    matchAll: ['mortgage'],
    matchAny: ['principal balance', 'remaining balance', 'interest rate', 'amortization'],
    minMatchAny: 2,
    rules: [
      {
        fieldKey: 'remainingBalance',
        anchor: 'Remaining Balance',
        valueType: 'currency',
        maxDistanceChars: 90,
      },
      {
        fieldKey: 'remainingBalance',
        anchor: 'Principal Balance',
        valueType: 'currency',
        maxDistanceChars: 90,
      },
      {
        fieldKey: 'interestRate',
        anchor: 'Interest Rate',
        valueType: 'percent',
        maxDistanceChars: 50,
      },
      {
        fieldKey: 'loanTermYears',
        anchor: 'Amortization',
        valueType: 'integer',
        maxDistanceChars: 40,
      },
      {
        fieldKey: 'purchasePrice',
        anchor: 'Purchase Price',
        valueType: 'currency',
        maxDistanceChars: 90,
      },
      {
        fieldKey: 'propertyAddress',
        anchor: 'Property Address',
        valueType: 'line_text',
        maxDistanceChars: 160,
      },
    ],
  },
  {
    id: 'builtin-ca-summary-csv-v1',
    name: 'Structured Property Summary (CSV / TXT)',
    description:
      'Extracts key-value real estate fields directly from structured CSV exports or ClearBasis summary files at 0 AI tokens.',
    source: 'builtin',
    fileTypes: ['csv', 'txt'],
    matchAll: ['purchase price'],
    matchAny: ['interest rate', 'remaining balance', 'property tax', 'down payment', 'condo'],
    minMatchAny: 1,
    rules: [
      { fieldKey: 'purchasePrice', anchor: 'Purchase Price', valueType: 'currency' },
      { fieldKey: 'downPaymentDollar', anchor: 'Down Payment', valueType: 'currency' },
      { fieldKey: 'buyerClosingDollar', anchor: 'Buyer Closing', valueType: 'currency' },
      { fieldKey: 'interestRate', anchor: 'Interest Rate', valueType: 'percent' },
      { fieldKey: 'loanTermYears', anchor: 'Amortization', valueType: 'integer' },
      { fieldKey: 'monthsOwned', anchor: 'Payments Made', valueType: 'integer' },
      { fieldKey: 'remainingBalance', anchor: 'Remaining Balance', valueType: 'currency' },
      { fieldKey: 'annualPropertyTax', anchor: 'Annual Property Tax', valueType: 'currency' },
      { fieldKey: 'annualInsurance', anchor: 'Annual Insurance', valueType: 'currency' },
      { fieldKey: 'monthlyCondoFees', anchor: 'Monthly Condo Fees', valueType: 'currency' },
      { fieldKey: 'fixedSellingCosts', anchor: 'Fixed Selling', valueType: 'currency' },
      { fieldKey: 'propertyAddress', anchor: 'Property Address', valueType: 'line_text' },
    ],
  },
];

const DEFAULT_TEMPLATES_FILE = path.resolve(process.cwd(), '.clearbasis.templates.json');
const MAX_LEARNED_TEMPLATES = 100;

/**
 * Repository for built-in and self-learned extraction templates.
 * Tracks hit counts so users can see how many LLM calls each template has saved.
 */
export class ExtractionTemplateStore {
  private readonly filePath: string;
  private learnedTemplates: DocumentExtractionTemplate[];
  private builtinHitCounts: Record<string, number> = {};

  constructor(filePath = DEFAULT_TEMPLATES_FILE) {
    this.filePath = filePath;
    this.learnedTemplates = this.loadFromDisk();
  }

  private loadFromDisk(): DocumentExtractionTemplate[] {
    try {
      if (!fs.existsSync(this.filePath)) return [];
      const raw = JSON.parse(fs.readFileSync(this.filePath, 'utf8')) as {
        learned?: DocumentExtractionTemplate[];
        builtinHits?: Record<string, number>;
      };
      if (raw.builtinHits && typeof raw.builtinHits === 'object') {
        this.builtinHitCounts = raw.builtinHits;
      }
      if (!Array.isArray(raw.learned)) return [];
      return raw.learned.slice(0, MAX_LEARNED_TEMPLATES);
    } catch {
      return [];
    }
  }

  private saveToDisk(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(
        this.filePath,
        JSON.stringify(
          {
            learned: this.learnedTemplates.slice(0, MAX_LEARNED_TEMPLATES),
            builtinHits: this.builtinHitCounts,
          },
          null,
          2
        ),
        { encoding: 'utf8', mode: 0o600 }
      );
    } catch {
      // Non-fatal in read-only container filesystems
    }
  }

  public listAll(): DocumentExtractionTemplate[] {
    const builtins = BUILTIN_EXTRACTION_TEMPLATES.map((tpl) => ({
      ...tpl,
      hitCount: this.builtinHitCounts[tpl.id] ?? 0,
    }));
    return [...this.learnedTemplates, ...builtins];
  }

  public saveLearnedTemplate(template: DocumentExtractionTemplate): DocumentExtractionTemplate {
    const fingerprint = template.fingerprint || computeTemplateFingerprint(template.matchAll);
    const existingIdx = this.learnedTemplates.findIndex(
      (t) => (t.fingerprint || computeTemplateFingerprint(t.matchAll)) === fingerprint
    );

    if (existingIdx !== -1) {
      const prev = this.learnedTemplates[existingIdx];
      const merged: DocumentExtractionTemplate = {
        ...template,
        fingerprint,
        id: prev.id,
        hitCount: prev.hitCount ?? 0,
      };
      this.learnedTemplates[existingIdx] = merged;
      this.saveToDisk();
      return merged;
    }

    const toStore: DocumentExtractionTemplate = { ...template, fingerprint };
    if (this.learnedTemplates.length >= MAX_LEARNED_TEMPLATES) {
      this.learnedTemplates.pop();
    }
    this.learnedTemplates.unshift(toStore);
    this.saveToDisk();
    return toStore;
  }

  public recordHit(templateId: string): void {
    const learned = this.learnedTemplates.find((t) => t.id === templateId);
    if (learned) {
      learned.hitCount = (learned.hitCount ?? 0) + 1;
      this.saveToDisk();
      return;
    }
    if (BUILTIN_EXTRACTION_TEMPLATES.some((t) => t.id === templateId)) {
      this.builtinHitCounts[templateId] = (this.builtinHitCounts[templateId] ?? 0) + 1;
      this.saveToDisk();
    }
  }

  public deleteLearnedTemplate(templateId: string): boolean {
    const before = this.learnedTemplates.length;
    this.learnedTemplates = this.learnedTemplates.filter((t) => t.id !== templateId);
    if (this.learnedTemplates.length !== before) {
      this.saveToDisk();
      return true;
    }
    return false;
  }
}
