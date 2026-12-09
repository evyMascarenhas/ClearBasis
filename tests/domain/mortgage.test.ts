import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateMonthlyPI,
  generateAmortizationSchedule,
  getCanadianMonthlyRate,
  getCmhcRatePercent,
} from '../../src/domain/mortgage.ts';

describe('Canadian mortgage domain math', () => {
  describe('getCanadianMonthlyRate (semi-annual compounding)', () => {
    it('returns 0 for zero or negative nominal rates', () => {
      assert.equal(getCanadianMonthlyRate(0), 0);
      assert.equal(getCanadianMonthlyRate(-3.5), 0);
      assert.equal(getCanadianMonthlyRate(Number.NaN), 0);
    });

    it('computes (1 + r/2)^(1/6) - 1 rather than simple r/12', () => {
      const rate = getCanadianMonthlyRate(6.0);
      const expected = Math.pow(1.03, 1 / 6) - 1;
      assert.ok(Math.abs(rate - expected) < 1e-12);
      // Canadian effective monthly rate at 6% (~0.49386%) is strictly lower than US monthly r/12 (0.5%)
      assert.ok(rate < 0.06 / 12);
    });
  });

  describe('calculateMonthlyPI', () => {
    it('returns 0 when loan amount is 0 or negative', () => {
      assert.equal(calculateMonthlyPI(0, 5.0, 25), 0);
      assert.equal(calculateMonthlyPI(-100_000, 5.0, 25), 0);
    });

    it('falls back to straight-line division at 0% interest', () => {
      assert.equal(calculateMonthlyPI(300_000, 0, 25), 1000);
    });

    it('matches standard Canadian 25-year fixed monthly payment', () => {
      // $500,000 at 5% nominal semi-annual over 25 years = $2,908.02/mo
      const payment = calculateMonthlyPI(500_000, 5.0, 25);
      assert.ok(Math.abs(payment - 2908.02) < 0.05, `Expected ~2908.02, got ${payment}`);
    });
  });

  describe('getCmhcRatePercent', () => {
    it('applies exact CMHC tiers below 20% down under $1.5M', () => {
      assert.equal(getCmhcRatePercent(500_000, 5), 4.0);
      assert.equal(getCmhcRatePercent(500_000, 9.99), 4.0);
      assert.equal(getCmhcRatePercent(500_000, 10), 3.1);
      assert.equal(getCmhcRatePercent(500_000, 14.99), 3.1);
      assert.equal(getCmhcRatePercent(500_000, 15), 2.8);
      assert.equal(getCmhcRatePercent(500_000, 19.99), 2.8);
      assert.equal(getCmhcRatePercent(500_000, 20), 0);
    });

    it('returns 0% at or above the $1,500,000 CMHC price cap or for zero purchase price', () => {
      assert.equal(getCmhcRatePercent(1_500_000, 10), 0);
      assert.equal(getCmhcRatePercent(2_000_000, 15), 0);
      assert.equal(getCmhcRatePercent(0, 5), 0);
    });
  });

  describe('generateAmortizationSchedule', () => {
    it('fully amortizes 25-, 35-, 40-, and 50-year loans to ~$0 ending balance', () => {
      for (const years of [25, 35, 40, 50]) {
        const loanAmount = 600_000;
        const monthlyRate = getCanadianMonthlyRate(4.85);
        const monthlyPI = calculateMonthlyPI(loanAmount, 4.85, years);
        const result = generateAmortizationSchedule({
          loanAmount,
          monthlyRate,
          monthlyPI,
          monthsOwned: 12,
          simulationMonths: years * 12,
          extraMonthlyPrincipal: 0,
          lumpSumPrincipal: 0,
        });

        assert.equal(result.monthlySchedule.length, years * 12);
        assert.equal(result.actualPaymentsMade, 12);
        assert.ok(result.endingBalance < 1, `Expected ~$0 after ${years}y, got ${result.endingBalance}`);
      }
    });

    it('accelerates payoff with extra monthly principal and lump-sum prepayments', () => {
      const loanAmount = 500_000;
      const monthlyRate = getCanadianMonthlyRate(5.0);
      const monthlyPI = calculateMonthlyPI(loanAmount, 5.0, 25);

      const base = generateAmortizationSchedule({
        loanAmount,
        monthlyRate,
        monthlyPI,
        monthsOwned: 60,
        simulationMonths: 300,
        extraMonthlyPrincipal: 0,
        lumpSumPrincipal: 0,
      });

      const accelerated = generateAmortizationSchedule({
        loanAmount,
        monthlyRate,
        monthlyPI,
        monthsOwned: 60,
        simulationMonths: 300,
        extraMonthlyPrincipal: 300,
        lumpSumPrincipal: 20_000,
      });

      assert.ok(
        accelerated.monthlySchedule[59].remainingBalance <
          base.monthlySchedule[59].remainingBalance - 38_000
      );
      assert.ok(
        accelerated.monthlySchedule[59].cumulativeInterest <
          base.monthlySchedule[59].cumulativeInterest
      );
    });

    it('applies lump-sum prepayment immediately when monthsOwned is 0', () => {
      const loanAmount = 400_000;
      const monthlyRate = getCanadianMonthlyRate(5.0);
      const monthlyPI = calculateMonthlyPI(loanAmount, 5.0, 25);

      const res = generateAmortizationSchedule({
        loanAmount,
        monthlyRate,
        monthlyPI,
        monthsOwned: 0,
        simulationMonths: 300,
        extraMonthlyPrincipal: 0,
        lumpSumPrincipal: 50_000,
      });

      assert.equal(res.initialLumpApplied, 50_000);
      assert.ok(res.monthlySchedule[0].remainingBalance < 350_000);
    });
  });
});
