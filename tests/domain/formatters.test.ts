import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  formatCurrency,
  formatMonthsAsDuration,
  formatPercent,
} from '../../src/domain/formatters.ts';

describe('Bilingual EN-CA / FR-CA formatters', () => {
  describe('formatCurrency', () => {
    it('formats zero, positive, signed, negative, and non-finite numbers cleanly', () => {
      assert.equal(formatCurrency(0, false, 'en'), '$0');
      assert.equal(formatCurrency(0, false, 'fr'), '0 $');
      assert.equal(formatCurrency(Number.NaN, false, 'en'), '$0');
      assert.equal(formatCurrency(Number.POSITIVE_INFINITY, false, 'fr'), '0 $');

      assert.equal(formatCurrency(650_000, false, 'en'), '$650,000');
      assert.equal(formatCurrency(650_000, true, 'en'), '+$650,000');
      assert.equal(formatCurrency(-12_500, false, 'en'), '-$12,500');

      const frVal = formatCurrency(650_000, false, 'fr');
      assert.ok(frVal.includes('650') && frVal.endsWith('$'));
    });
  });

  describe('formatPercent', () => {
    it('suppresses sign noise near zero and respects locale decimals', () => {
      assert.equal(formatPercent(0.001, 1, true, 'en'), '0.0%');
      assert.equal(formatPercent(-0.002, 1, true, 'en'), '0.0%');
      assert.equal(formatPercent(4.95, 2, false, 'en'), '4.95%');
      assert.equal(formatPercent(4.95, 2, true, 'en'), '+4.95%');
      assert.equal(formatPercent(-2.5, 1, false, 'en'), '-2.5%');
      assert.equal(formatPercent(4.95, 2, false, 'fr'), '4,95 %');
    });
  });

  describe('formatMonthsAsDuration', () => {
    it('handles singular, plural, and compound durations in EN and FR', () => {
      assert.equal(formatMonthsAsDuration(1, 'en'), '1 month');
      assert.equal(formatMonthsAsDuration(6, 'en'), '6 months');
      assert.equal(formatMonthsAsDuration(12, 'en'), '1 year');
      assert.equal(formatMonthsAsDuration(36, 'en'), '3 years');
      assert.equal(formatMonthsAsDuration(18, 'en'), '1y 6m');

      assert.equal(formatMonthsAsDuration(6, 'fr'), '6 mois');
      assert.equal(formatMonthsAsDuration(12, 'fr'), '1 an');
      assert.equal(formatMonthsAsDuration(36, 'fr'), '3 ans');
      assert.equal(formatMonthsAsDuration(18, 'fr'), '1 a 6 m');
    });
  });
});
