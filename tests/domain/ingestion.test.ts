import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { classifyImprovementCategory } from '../../shared/domain/improvementClassifier.ts';
import {
  adaptDocumentExtraction,
  adaptYnabPreview,
  applyInputsIngestionPatch,
  MAX_IMPROVEMENTS,
} from '../../src/domain/ingestion.ts';
import { DEFAULT_INPUTS } from '../../src/domain/presets.ts';

describe('External data ingestion adapters & shared classifier', () => {
  describe('adaptDocumentExtraction', () => {
    it('routes mortgage/tax fields to inputs and property specs to propertyProfile', () => {
      const patch = adaptDocumentExtraction(
        [
          {
            fieldKey: 'purchasePrice',
            value: 720_000,
            sourceFile: 'sale.pdf',
            evidence: 'Prix achat',
            confidence: 'High',
          },
          {
            fieldKey: 'downPaymentDollar',
            value: 144_000,
            sourceFile: 'sale.pdf',
            evidence: 'Mise de fonds',
            confidence: 'High',
          },
          {
            fieldKey: 'remainingBalance',
            value: 540_000,
            sourceFile: 'mortgage.pdf',
            evidence: 'Balance',
            confidence: 'High',
          },
          {
            fieldKey: 'annualPropertyTax',
            value: 4_200,
            sourceFile: 'tax.pdf',
            evidence: 'Taxes',
            confidence: 'High',
          },
          {
            fieldKey: 'propertyAddress',
            value: ' 123, rue Principale, Québec, QC ',
            sourceFile: 'tax.pdf',
            evidence: 'Immeuble',
            confidence: 'High',
          },
          {
            fieldKey: 'sqft',
            value: 1920.4,
            sourceFile: 'listing.pdf',
            evidence: 'Living area',
            confidence: 'Medium',
          },
          {
            fieldKey: 'annualInsurance',
            value: -500, // negative values must be ignored
            sourceFile: 'bad.pdf',
            evidence: 'Invalid',
            confidence: 'Low',
          },
        ],
        [
          {
            id: 'e1',
            name: 'Heat Pump Installation',
            category: 'systems_mechanical',
            cost: 12_400.7,
            sourceFile: 'hvac.pdf',
            evidence: 'Total',
            confidence: 'High',
          },
        ]
      );

      assert.equal(patch.inputs.purchasePrice, 720_000);
      assert.equal(patch.inputs.downPaymentMode, 'dollar');
      assert.equal(patch.inputs.downPaymentValue, 144_000);
      assert.equal(patch.inputs.useCustomBalanceOverride, true);
      assert.equal(patch.inputs.customRemainingBalance, 540_000);
      assert.equal(patch.inputs.propertyTaxMode, 'dollar');
      assert.equal(patch.inputs.propertyTaxValue, 4_200);
      assert.equal(patch.inputs.annualInsurance, undefined);

      assert.equal(patch.propertyProfile.address, '123, rue Principale, Québec, QC');
      assert.equal(patch.propertyProfile.sqft, 1920);

      assert.equal(patch.improvements?.mode, 'append');
      assert.equal(patch.improvements?.items.length, 1);
      assert.equal(patch.improvements?.items[0].cost, 12_401);
    });
  });

  describe('adaptYnabPreview & applyInputsIngestionPatch', () => {
    it('enables includeCarryingCosts when any carrying field is present and supports replace vs append', () => {
      const baseFields = [
        {
          fieldKey: 'annualPropertyTax' as const,
          value: 3800,
          rawTotal: 3800,
          transactionCount: 4,
          activeMonths: 4,
          annualized: false,
          categoryNames: ['Taxes'],
          note: '',
        },
        {
          fieldKey: 'monthlyMaintenance' as const,
          value: 250.4,
          rawTotal: 3005,
          transactionCount: 10,
          activeMonths: 10,
          annualized: false,
          categoryNames: ['Maintenance'],
          note: '',
        },
      ];

      const baseImprovements = [
        {
          id: 'y1',
          name: 'New Deck',
          category: 'landscaping_outdoor' as const,
          cost: 8_500,
          transactionCount: 2,
          sourceCategoryName: 'Deck',
          dateLabel: '2026-05-01',
        },
      ];

      const replacePatch = adaptYnabPreview({
        fields: baseFields,
        improvements: baseImprovements,
        replaceExistingImprovements: true,
      });

      assert.equal(replacePatch.inputs.includeCarryingCosts, true);
      assert.equal(replacePatch.inputs.maintenanceMode, 'dollar');
      assert.equal(replacePatch.inputs.maintenanceValue, 250);

      const replaced = applyInputsIngestionPatch(
        { ...DEFAULT_INPUTS, includeCarryingCosts: false },
        replacePatch,
        1_700_000_000_000
      );
      assert.equal(replaced.includeCarryingCosts, true);
      assert.equal(replaced.improvements.length, 1);
      assert.equal(replaced.improvements[0].name, 'New Deck');

      const appendPatch = adaptYnabPreview({
        fields: [],
        improvements: baseImprovements,
        replaceExistingImprovements: false,
      });
      const appended = applyInputsIngestionPatch(DEFAULT_INPUTS, appendPatch, 1_700_000_000_000);
      assert.equal(appended.improvements.length, DEFAULT_INPUTS.improvements.length + 1);
    });

    it('enforces the Firestore 40-improvement maximum cap', () => {
      const many = Array.from({ length: 50 }, (_, idx) => ({
        id: `y_${idx}`,
        name: `Upgrade ${idx}`,
        category: 'other' as const,
        cost: 500,
        transactionCount: 1,
        sourceCategoryName: 'Reno',
        dateLabel: '2026-01-01',
      }));

      const patch = adaptYnabPreview({
        fields: [],
        improvements: many,
        replaceExistingImprovements: false,
      });

      const next = applyInputsIngestionPatch(DEFAULT_INPUTS, patch, 1_700_000_000_000);
      assert.equal(next.improvements.length, MAX_IMPROVEMENTS);
    });
  });

  describe('classifyImprovementCategory (shared bilingual classifier)', () => {
    it('classifies English and French renovation labels accurately across all categories', () => {
      assert.equal(classifyImprovementCategory('Kitchen Remodel'), 'kitchen_bath');
      assert.equal(classifyImprovementCategory('Comptoirs de cuisine'), 'kitchen_bath');
      assert.equal(classifyImprovementCategory('Roof Replacement'), 'roof_exterior');
      assert.equal(classifyImprovementCategory('Fenêtres et toiture'), 'roof_exterior');
      assert.equal(classifyImprovementCategory('Thermopompe centrale'), 'systems_mechanical');
      assert.equal(classifyImprovementCategory('200A Electrical Panel'), 'systems_mechanical');
      assert.equal(classifyImprovementCategory('Plancher bois franc & peinture'), 'flooring_interior');
      assert.equal(classifyImprovementCategory('Finition du sous-sol'), 'addition_structural');
      assert.equal(classifyImprovementCategory('Clôture et terrasse'), 'landscaping_outdoor');
      assert.equal(classifyImprovementCategory('Miscellaneous Home Supplies'), 'other');
    });
  });

  describe('Per-row Replace vs. Add mode for additive cost fields', () => {
    it('adds to current calculator tax when uploading a second tax bill with applyMode="add"', () => {
      const patch = adaptDocumentExtraction(
        [
          {
            fieldKey: 'annualPropertyTax',
            value: 420,
            sourceFile: 'taxes_scolaires.pdf',
            evidence: 'Total à payer: 420,00 $',
            confidence: 'High',
            applyMode: 'add',
          },
        ],
        [],
        { annualPropertyTax: 3479 }
      );

      assert.equal(patch.inputs.propertyTaxMode, 'dollar');
      assert.equal(patch.inputs.propertyTaxValue, 3899);
    });

    it('supports same-batch Replace (municipal) + Add (school) while ignoring Add on non-additive fields', () => {
      const patch = adaptDocumentExtraction(
        [
          {
            fieldKey: 'annualPropertyTax',
            value: 3479,
            sourceFile: 'taxes_municipales.pdf',
            evidence: 'Grand total des taxes: 3 479,26 $',
            confidence: 'High',
            applyMode: 'replace',
          },
          {
            fieldKey: 'annualPropertyTax',
            value: 420,
            sourceFile: 'taxes_scolaires.pdf',
            evidence: 'Total à payer: 420,00 $',
            confidence: 'High',
            applyMode: 'add',
          },
          {
            fieldKey: 'purchasePrice',
            value: 600000,
            sourceFile: 'sale.pdf',
            evidence: 'Prix: 600 000 $',
            confidence: 'High',
            applyMode: 'add', // non-additive -> must still replace
          },
        ],
        [],
        { annualPropertyTax: 7150, purchasePrice: 500000 }
      );

      assert.equal(patch.inputs.propertyTaxValue, 3899);
      assert.equal(patch.inputs.purchasePrice, 600000);
    });
  });
});

