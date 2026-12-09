import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { calculateBreakEvenMetrics } from '../../src/domain/breakEven.ts';
import {
  escapeCsvCell,
  generateAmortizationCsv,
  generateCsvReport,
} from '../../src/domain/csvExport.ts';
import { DEFAULT_INPUTS } from '../../src/domain/presets.ts';

describe('CSV export & OWASP formula injection neutralization', () => {
  describe('escapeCsvCell', () => {
    it('neutralizes leading formula triggers (=, +, -, @, tab, CR)', () => {
      assert.equal(escapeCsvCell('=SUM(A1:A10)'), "'=SUM(A1:A10)");
      assert.equal(escapeCsvCell('+1+1'), "'+1+1");
      assert.equal(escapeCsvCell('-cmd|"/C calc"!A0'), `"'${'-cmd|""/C calc""!A0'}"`);
      assert.equal(escapeCsvCell('@HYPERLINK("http://evil")'), `"'@HYPERLINK(""http://evil"")"` );
      assert.equal(escapeCsvCell('\t=1+1'), "'\t=1+1");
    });

    it('preserves plain positive and negative numeric strings untouched', () => {
      assert.equal(escapeCsvCell(12345), '12345');
      assert.equal(escapeCsvCell(-500), '-500');
      assert.equal(escapeCsvCell('-12.5%'), '-12.5%');
      assert.equal(escapeCsvCell('-123.45'), '-123.45');
      assert.equal(escapeCsvCell(Number.NaN), '0');
    });

    it('applies RFC 4180 quoting for commas, quotes, and newlines', () => {
      assert.equal(escapeCsvCell('Kitchen, "Luxury"'), '"Kitchen, ""Luxury"""');
      assert.equal(escapeCsvCell('Line 1\nLine 2'), '"Line 1\nLine 2"');
    });
  });

  describe('generateCsvReport & generateAmortizationCsv', () => {
    it('escapes untrusted improvement names in summary CSV (EN & FR)', () => {
      const inputs = {
        ...DEFAULT_INPUTS,
        improvements: [
          { id: '1', name: '=CMD|" /C calc"!A0', category: 'other' as const, cost: 1000 },
          { id: '2', name: 'Kitchen, "Custom"', category: 'kitchen_bath' as const, cost: 15000 },
        ],
      };
      const metrics = calculateBreakEvenMetrics(inputs);

      const csvEn = generateCsvReport(inputs, metrics, 'en');
      assert.ok(csvEn.includes('ClearBasis Canada — Home Sale Break-Even Summary (CAD)'));
      assert.ok(csvEn.includes(`"'=CMD|"" /C calc""!A0"`));
      assert.ok(csvEn.includes('"Kitchen, ""Custom"""'));

      const csvFr = generateCsvReport(inputs, metrics, 'fr');
      assert.ok(csvFr.includes('ClearBasis Canada — Sommaire du seuil de rentabilité immobilier (CAD)'));
      assert.ok(csvFr.includes(`"'=CMD|"" /C calc""!A0"`));
    });

    it('generates full amortization schedule rows in EN and FR', () => {
      const metrics = calculateBreakEvenMetrics(DEFAULT_INPUTS);
      const amortEn = generateAmortizationCsv(DEFAULT_INPUTS, metrics, 'en');
      const amortFr = generateAmortizationCsv(DEFAULT_INPUTS, metrics, 'fr');

      assert.ok(amortEn.includes('Month,Year,Scheduled Payment (CAD)'));
      assert.ok(amortFr.includes('Mois,Année,Paiement prévu (CAD)'));
      // 25 years = 300 monthly rows + 8 header rows = 308 lines
      assert.equal(amortEn.split('\n').length, 308);
    });
  });
});
