import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  calculateBreakEvenMetrics,
  evaluateSaleAtPrice,
  solveBreakEvenSalePrice,
} from '../../src/domain/breakEven.ts';
import { DEFAULT_INPUTS, PRESET_SCENARIOS } from '../../src/domain/presets.ts';
import type { CalculatorInputs } from '../../src/types/calculator';

/** Deterministic linear congruential PRNG for reproducible property-based testing. */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

describe('Break-even solver & CRA capital gains engine', () => {
  it('satisfies exact algebraic invariants across all preset scenarios', () => {
    for (const preset of PRESET_SCENARIOS) {
      const m = calculateBreakEvenMetrics(preset.inputs);

      assert.ok(
        Math.abs(m.fullBreakEvenDetails.netProfitLoss) < 0.01,
        `${preset.id}: full break-even netProfitLoss should be ~$0, got ${m.fullBreakEvenDetails.netProfitLoss}`
      );
      assert.ok(
        Math.abs(m.capitalBreakEvenDetails.netProfitLoss) < 0.01,
        `${preset.id}: capital break-even netProfitLoss should be ~$0, got ${m.capitalBreakEvenDetails.netProfitLoss}`
      );
      assert.ok(
        Math.abs(m.walkAwayDetails.cashAtClosingAfterTax) < 0.01,
        `${preset.id}: walk-away cashAtClosingAfterTax should be ~$0, got ${m.walkAwayDetails.cashAtClosingAfterTax}`
      );
      assert.ok(
        Math.abs(m.targetSaleDetails.netProfitLoss - m.targetProfitDollar) < 0.01,
        `${preset.id}: target sale profit should match targetProfitDollar`
      );
    }
  });

  it('holds algebraic invariants across 200 randomized property-based Canadian scenarios', () => {
    const rand = createSeededRng(20261209);
    const between = (min: number, max: number) => min + rand() * (max - min);

    for (let i = 0; i < 200; i++) {
      const purchasePrice = Math.round(between(150_000, 2_200_000));
      const downPaymentPercent = between(5, 50);
      const isInvestment = rand() > 0.5;
      const includeRentOffset = rand() > 0.7;

      const inputs: CalculatorInputs = {
        ...DEFAULT_INPUTS,
        purchasePrice,
        downPaymentMode: 'percent',
        downPaymentValue: downPaymentPercent,
        includeCmhcInsurance: rand() > 0.3,
        buyerClosingMode: rand() > 0.5 ? 'percent' : 'dollar',
        buyerClosingValue: rand() > 0.5 ? between(1, 3.5) : Math.round(between(2000, 25000)),
        interestRate: between(0, 9.5),
        loanTermYears: Math.round(between(10, 50)),
        monthsOwned: Math.round(between(0, 240)),
        extraMonthlyPrincipal: rand() > 0.6 ? Math.round(between(0, 800)) : 0,
        lumpSumPrincipal: rand() > 0.7 ? Math.round(between(0, 40_000)) : 0,
        useCustomBalanceOverride: false,
        improvements:
          rand() > 0.4
            ? [
                {
                  id: 'r1',
                  name: 'Upgrade',
                  category: 'kitchen_bath',
                  cost: Math.round(between(5000, 80_000)),
                },
              ]
            : [],
        includeCarryingCosts: rand() > 0.2,
        annualInsurance: Math.round(between(600, 4000)),
        monthlyCondoFees: rand() > 0.6 ? Math.round(between(200, 900)) : 0,
        includeRentOffset,
        monthlyEquivalentRent: includeRentOffset ? Math.round(between(1000, 3000)) : 0,
        listingAgentPercent: between(1.5, 3.0),
        buyerAgentPercent: between(1.5, 3.0),
        sellerClosingPercent: between(0.2, 1.0),
        fixedSellingCosts: Math.round(between(1500, 12_000)),
        taxStatus: isInvestment ? 'investment' : 'principal_residence',
        marginalTaxRate: between(25, 53.5),
        targetProfitMarginPercent: rand() > 0.4 ? between(0, 35) : 0,
      };

      const m = calculateBreakEvenMetrics(inputs);

      // Invariant 1: Target sale price achieves exact targetProfitDollar when fullTargetNet > 0
      if (m.remainingBalance + m.totalCashInvestedFull - m.rentOffsetCredit > 0) {
        assert.ok(
          Math.abs(m.fullBreakEvenDetails.netProfitLoss) < 0.05,
          `Trial ${i}: fullBreakEven netProfitLoss=${m.fullBreakEvenDetails.netProfitLoss}`
        );
        assert.ok(
          Math.abs(m.targetSaleDetails.netProfitLoss - m.targetProfitDollar) < 0.05,
          `Trial ${i}: targetSale netProfitLoss=${m.targetSaleDetails.netProfitLoss} vs ${m.targetProfitDollar}`
        );
      }

      // Invariant 2: Walk-away always yields ~$0 cash at closing after tax
      assert.ok(
        Math.abs(m.walkAwayDetails.cashAtClosingAfterTax) < 0.05,
        `Trial ${i}: walkAway cashAtClosingAfterTax=${m.walkAwayDetails.cashAtClosingAfterTax}`
      );

      // Invariant 3: Monotonic ordering when rent offset is disabled
      assert.ok(m.targetSalePrice + 0.01 >= m.fullBreakEvenPrice);
      if (!includeRentOffset) {
        assert.ok(m.fullBreakEvenPrice + 0.01 >= m.capitalBreakEvenPrice);
        assert.ok(m.capitalBreakEvenPrice + 0.01 >= m.walkAwayPrice);
      }
    }
  });

  it('applies CRA 50% capital gains inclusion for investment properties and 0% for principal residence', () => {
    const base: CalculatorInputs = {
      ...DEFAULT_INPUTS,
      purchasePrice: 500_000,
      buyerClosingMode: 'dollar',
      buyerClosingValue: 10_000,
      improvements: [{ id: '1', name: 'Roof', category: 'roof_exterior', cost: 20_000 }],
      marginalTaxRate: 40,
      listingAgentPercent: 2,
      buyerAgentPercent: 2,
      sellerClosingPercent: 0,
      fixedSellingCosts: 0,
    };

    const preMetrics = calculateBreakEvenMetrics({ ...base, taxStatus: 'principal_residence' });
    const invMetrics = calculateBreakEvenMetrics({ ...base, taxStatus: 'investment' });

    assert.equal(preMetrics.adjustedCostBase, 530_000);
    assert.equal(invMetrics.adjustedCostBase, 530_000);

    // Sale at $700k: 4% commission = $28k -> net sale $672k -> capital gain = $142k
    const preSim = evaluateSaleAtPrice(700_000, { ...base, taxStatus: 'principal_residence' }, preMetrics);
    const invSim = evaluateSaleAtPrice(700_000, { ...base, taxStatus: 'investment' }, invMetrics);

    assert.equal(preSim.taxableCapitalGain, 0);
    assert.equal(preSim.estimatedCapitalGainsTax, 0);

    assert.equal(invSim.capitalGainBeforeInclusion, 142_000);
    assert.equal(invSim.taxableCapitalGain, 71_000); // 50% CRA inclusion
    assert.equal(invSim.estimatedCapitalGainsTax, 28_400); // 40% marginal rate on taxable gain
  });

  it('handles custom remaining balance override and safely clamps extreme monthsOwned', () => {
    const overridden = calculateBreakEvenMetrics({
      ...DEFAULT_INPUTS,
      useCustomBalanceOverride: true,
      customRemainingBalance: 350_000,
    });
    assert.equal(overridden.remainingBalance, 350_000);
    assert.equal(overridden.totalPrincipalPaid, overridden.loanAmount - 350_000);

    const extreme = calculateBreakEvenMetrics({
      ...DEFAULT_INPUTS,
      loanTermYears: 25,
      monthsOwned: 999,
    });
    assert.ok(extreme.totalInterestPaid > 100_000);
    assert.ok(extreme.remainingBalance < 1);
  });

  it('solves closed-form sale price accurately with no capital gains below ACB', () => {
    const price = solveBreakEvenSalePrice({
      targetNetRequired: 400_000,
      totalSellingPercent: 4,
      fixedSellingCosts: 4_000,
      adjustedCostBase: 500_000,
      effectiveCapitalGainsTaxRate: 25,
    });
    // Below ACB so tax = 0: S = (400_000 + 4_000) / 0.96
    assert.ok(Math.abs(price - 404_000 / 0.96) < 0.01);
  });
});
