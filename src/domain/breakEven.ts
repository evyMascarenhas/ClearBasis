import type {
  AmortizationYearRow,
  BreakEvenMetrics,
  CalculatorInputs,
  SaleSimulationResult,
} from '../types/calculator';
import {
  calculateMonthlyPI,
  clampMin,
  generateAmortizationSchedule,
  getCanadianMonthlyRate,
  getCmhcRatePercent,
  MAX_LOAN_TERM_YEARS,
  MAX_SIMULATION_MONTHS,
} from './mortgage.ts';

/**
 * Solves exact sale price S required so that after % selling costs, fixed selling costs,
 * and potential CRA capital gains tax, net proceeds cover `targetNetRequired`.
 *
 * Math proof:
 * Let c = totalSellingPercent / 100, F = fixedSellingCosts, t = effectiveCapGainsRate / 100.
 * (For CRA non-principal residence, t = marginalTaxRate / 100 * 0.50; for principal residence, t = 0.)
 * Let N(S) = S * (1 - c) - F be net proceeds after selling expenses (before mortgage payoff & tax).
 * If targetNetRequired <= adjustedCostBase OR t == 0:
 *   Tax = 0, so N* = targetNetRequired.
 * Else:
 *   N* - t * (N* - adjustedCostBase) = targetNetRequired
 *   N* = (targetNetRequired - t * adjustedCostBase) / (1 - t)
 * Finally:
 *   S* = (N* + F) / (1 - c)
 */
export function solveBreakEvenSalePrice(params: {
  targetNetRequired: number;
  totalSellingPercent: number;
  fixedSellingCosts: number;
  adjustedCostBase: number;
  effectiveCapitalGainsTaxRate: number;
}): number {
  const {
    targetNetRequired,
    totalSellingPercent,
    fixedSellingCosts,
    adjustedCostBase,
    effectiveCapitalGainsTaxRate,
  } = params;

  const c = Math.min(0.95, clampMin(totalSellingPercent, 0) / 100);
  const t = Math.min(0.9, clampMin(effectiveCapitalGainsTaxRate, 0) / 100);
  const F = clampMin(fixedSellingCosts, 0);
  const netNeeded = clampMin(targetNetRequired, 0);
  const taxFreeCeiling = clampMin(adjustedCostBase, 0);

  let requiredNetBeforeTax = netNeeded;
  if (t > 0 && netNeeded > taxFreeCeiling) {
    requiredNetBeforeTax = (netNeeded - t * taxFreeCeiling) / (1 - t);
  }

  return clampMin((requiredNetBeforeTax + F) / (1 - c), 0);
}

/**
 * Evaluates full financial outcome for any given sale price S under Canadian CRA rules.
 */
export function evaluateSalePrice(
  salePriceInput: number,
  params: {
    purchasePrice: number;
    monthsOwned: number;
    listingAgentPercent: number;
    buyerAgentPercent: number;
    sellerClosingPercent: number;
    fixedSellingCosts: number;
    remainingBalance: number;
    adjustedCostBase: number;
    isPrincipalResidenceExempt: boolean;
    marginalTaxRate: number;
    totalCashOutOfPocket: number;
    rentOffsetCredit: number;
  }
): SaleSimulationResult {
  const salePrice = clampMin(salePriceInput, 0);
  const agentRate =
    (clampMin(params.listingAgentPercent) + clampMin(params.buyerAgentPercent)) / 100;
  const closingRate = clampMin(params.sellerClosingPercent) / 100;

  const agentCommissionCost = salePrice * agentRate;
  const sellerClosingPercentCost = salePrice * closingRate;
  const fixedSellingCosts = clampMin(params.fixedSellingCosts);
  const totalSellingCosts = agentCommissionCost + sellerClosingPercentCost + fixedSellingCosts;

  const netSaleAfterSellingCosts = salePrice - totalSellingCosts;
  const netProceedsBeforeTax = netSaleAfterSellingCosts - params.remainingBalance;

  const capitalGainBeforeInclusion = Math.max(
    0,
    netSaleAfterSellingCosts - params.adjustedCostBase
  );
  const taxableCapitalGain = params.isPrincipalResidenceExempt
    ? 0
    : capitalGainBeforeInclusion * 0.5;
  const estimatedCapitalGainsTax =
    taxableCapitalGain * (clampMin(params.marginalTaxRate, 0) / 100);

  const cashAtClosingAfterTax = netProceedsBeforeTax - estimatedCapitalGainsTax;

  // Net Profit = Cash received at closing after tax - All Cash Spent Out-of-Pocket + Optional Rent Offset
  const netProfitLoss =
    cashAtClosingAfterTax - params.totalCashOutOfPocket + params.rentOffsetCredit;

  const roiPercent =
    params.totalCashOutOfPocket > 0 ? (netProfitLoss / params.totalCashOutOfPocket) * 100 : 0;

  const appreciationDollar = salePrice - params.purchasePrice;
  const appreciationPercent =
    params.purchasePrice > 0 ? (appreciationDollar / params.purchasePrice) * 100 : 0;

  const yearsOwned = params.monthsOwned / 12;
  let annualizedAppreciationPercent = 0;
  if (yearsOwned > 0 && params.purchasePrice > 0 && salePrice > 0) {
    annualizedAppreciationPercent =
      (Math.pow(salePrice / params.purchasePrice, 1 / yearsOwned) - 1) * 100;
  }

  return {
    salePrice,
    agentCommissionCost,
    sellerClosingPercentCost,
    fixedSellingCosts,
    totalSellingCosts,
    mortgagePayoff: params.remainingBalance,
    netProceedsBeforeTax,
    adjustedCostBase: params.adjustedCostBase,
    capitalGainBeforeInclusion,
    taxableCapitalGain,
    estimatedCapitalGainsTax,
    cashAtClosingAfterTax,
    totalCashOutOfPocket: params.totalCashOutOfPocket,
    rentOffsetCredit: params.rentOffsetCredit,
    netProfitLoss,
    roiPercent,
    appreciationDollar,
    appreciationPercent,
    annualizedAppreciationPercent,
  };
}

/**
 * Convenience facade removing repeated 12-property boilerplate across UI views
 * when simulating arbitrary sale prices against computed BreakEvenMetrics.
 */
export function evaluateSaleAtPrice(
  salePrice: number,
  inputs: CalculatorInputs,
  metrics: BreakEvenMetrics
): SaleSimulationResult {
  return evaluateSalePrice(salePrice, {
    purchasePrice: metrics.purchasePrice,
    monthsOwned: inputs.monthsOwned,
    listingAgentPercent: inputs.listingAgentPercent,
    buyerAgentPercent: inputs.buyerAgentPercent,
    sellerClosingPercent: inputs.sellerClosingPercent,
    fixedSellingCosts: inputs.fixedSellingCosts,
    remainingBalance: metrics.remainingBalance,
    adjustedCostBase: metrics.adjustedCostBase,
    isPrincipalResidenceExempt: metrics.isPrincipalResidenceExempt,
    marginalTaxRate: inputs.marginalTaxRate,
    totalCashOutOfPocket: metrics.totalCashInvestedFull,
    rentOffsetCredit: metrics.rentOffsetCredit,
  });
}

/**
 * Computes full Canadian mortgage amortization (semi-annual compounding + CMHC),
 * carrying costs, CRA capital gains, break-even thresholds, and multi-year projections.
 */
export function calculateBreakEvenMetrics(inputs: CalculatorInputs): BreakEvenMetrics {
  const purchasePrice = clampMin(inputs.purchasePrice, 0);

  const downPaymentDollar =
    inputs.downPaymentMode === 'percent'
      ? purchasePrice * (Math.min(100, clampMin(inputs.downPaymentValue, 0)) / 100)
      : Math.min(purchasePrice, clampMin(inputs.downPaymentValue, 0));

  const downPaymentPercent = purchasePrice > 0 ? (downPaymentDollar / purchasePrice) * 100 : 0;
  const baseLoanAmount = clampMin(purchasePrice - downPaymentDollar, 0);

  const cmhcRatePercent = inputs.includeCmhcInsurance
    ? getCmhcRatePercent(purchasePrice, downPaymentPercent)
    : 0;
  const cmhcInsuranceAmount = baseLoanAmount * (cmhcRatePercent / 100);
  const loanAmount = baseLoanAmount + cmhcInsuranceAmount;

  const buyerClosingDollar =
    inputs.buyerClosingMode === 'percent'
      ? purchasePrice * (clampMin(inputs.buyerClosingValue, 0) / 100)
      : clampMin(inputs.buyerClosingValue, 0);

  const loanTermYears = Math.max(
    1,
    Math.min(MAX_LOAN_TERM_YEARS, Math.round(clampMin(inputs.loanTermYears, 1)))
  );
  const totalLoanMonths = loanTermYears * 12;
  const monthlyRate = getCanadianMonthlyRate(inputs.interestRate);
  const monthlyPI = calculateMonthlyPI(loanAmount, inputs.interestRate, loanTermYears);

  const monthsOwned = Math.max(
    0,
    Math.min(MAX_SIMULATION_MONTHS, Math.round(clampMin(inputs.monthsOwned, 0)))
  );
  const extraMonthlyPrincipal = clampMin(inputs.extraMonthlyPrincipal, 0);
  const lumpSumPrincipal = clampMin(inputs.lumpSumPrincipal, 0);

  const totalImprovements = inputs.improvements.reduce(
    (sum, item) => sum + clampMin(item.cost, 0),
    0
  );

  // Ongoing cost rates
  const annualPropertyTax =
    inputs.propertyTaxMode === 'percent'
      ? purchasePrice * (clampMin(inputs.propertyTaxValue, 0) / 100)
      : clampMin(inputs.propertyTaxValue, 0);

  const annualInsurance = clampMin(inputs.annualInsurance, 0);
  const monthlyCondoFees = clampMin(inputs.monthlyCondoFees, 0);

  const annualMaintenance =
    inputs.maintenanceMode === 'percent'
      ? purchasePrice * (clampMin(inputs.maintenanceValue, 0) / 100)
      : clampMin(inputs.maintenanceValue, 0) * 12;

  const monthlyOtherCarrying = clampMin(inputs.monthlyOtherCarrying, 0);
  const monthlyCarrying =
    annualPropertyTax / 12 +
    annualInsurance / 12 +
    monthlyCondoFees +
    annualMaintenance / 12 +
    monthlyOtherCarrying;

  const totalSellingPercent =
    clampMin(inputs.listingAgentPercent) +
    clampMin(inputs.buyerAgentPercent) +
    clampMin(inputs.sellerClosingPercent);

  const fixedSellingCosts = clampMin(inputs.fixedSellingCosts, 0);
  const adjustedCostBase = purchasePrice + buyerClosingDollar + totalImprovements;

  const isPrincipalResidenceExempt = inputs.taxStatus === 'principal_residence';
  const effectiveCapitalGainsTaxRate = isPrincipalResidenceExempt
    ? 0
    : clampMin(inputs.marginalTaxRate, 0) * 0.5;

  // Simulate full schedule up to max(monthsOwned, totalLoanMonths) capped at 600 months (50 years)
  const simulationMonths = Math.min(
    MAX_SIMULATION_MONTHS,
    Math.max(monthsOwned, totalLoanMonths)
  );
  const { monthlySchedule, actualPaymentsMade, initialLumpApplied, endingBalance } =
    generateAmortizationSchedule({
      loanAmount,
      monthlyRate,
      monthlyPI,
      monthsOwned,
      simulationMonths,
      extraMonthlyPrincipal,
      lumpSumPrincipal,
    });

  // Extract state at `monthsOwned`
  const ownedSnap =
    monthsOwned > 0 && monthlySchedule.length > 0
      ? monthlySchedule[Math.min(monthsOwned, monthlySchedule.length) - 1]
      : null;
  const totalInterestPaid = ownedSnap ? ownedSnap.cumulativeInterest : 0;
  let totalPrincipalPaid = ownedSnap ? ownedSnap.cumulativePrincipal : initialLumpApplied;
  let remainingBalance = ownedSnap
    ? ownedSnap.remainingBalance
    : monthsOwned === 0
    ? clampMin(loanAmount - initialLumpApplied, 0)
    : endingBalance;

  if (inputs.useCustomBalanceOverride) {
    remainingBalance = clampMin(inputs.customRemainingBalance, 0);
    totalPrincipalPaid = clampMin(loanAmount - remainingBalance, 0);
  }

  const totalPIPaid = totalPrincipalPaid + totalInterestPaid;
  const interestShareOfPIPercent = totalPIPaid > 0 ? (totalInterestPaid / totalPIPaid) * 100 : 0;
  const sellingNetFactor = Math.max(0.05, 1 - totalSellingPercent / 100);
  const interestImpactOnSalePrice = totalInterestPaid / sellingNetFactor;

  // Ownership carrying costs up to monthsOwned
  const yearsOwned = monthsOwned / 12;
  const totalPropertyTax = annualPropertyTax * yearsOwned;
  const totalInsurance = annualInsurance * yearsOwned;
  const totalCondoFees = monthlyCondoFees * monthsOwned;
  const totalMaintenance = annualMaintenance * yearsOwned;
  const totalOtherCarrying = monthlyOtherCarrying * monthsOwned;
  const totalCarryingCosts =
    totalPropertyTax + totalInsurance + totalCondoFees + totalMaintenance + totalOtherCarrying;

  const activeCarryingCosts = inputs.includeCarryingCosts ? totalCarryingCosts : 0;
  const rentOffsetCredit = inputs.includeRentOffset
    ? clampMin(inputs.monthlyEquivalentRent, 0) * monthsOwned
    : 0;

  // Total Cash Invested Out-of-Pocket
  const totalCashInvestedCapitalOnly =
    downPaymentDollar + buyerClosingDollar + totalPIPaid + totalImprovements;
  const totalCashInvestedFull = totalCashInvestedCapitalOnly + activeCarryingCosts;

  const targetProfitMarginPercent = clampMin(inputs.targetProfitMarginPercent, 0);
  const targetProfitDollar = totalCashInvestedFull * (targetProfitMarginPercent / 100);

  const fullTargetNet = clampMin(remainingBalance + totalCashInvestedFull - rentOffsetCredit, 0);
  const profitTargetNet = clampMin(
    remainingBalance + totalCashInvestedFull + targetProfitDollar - rentOffsetCredit,
    0
  );
  const capitalTargetNet = clampMin(remainingBalance + totalCashInvestedCapitalOnly, 0);
  const walkAwayTargetNet = clampMin(remainingBalance, 0);

  const fullBreakEvenPrice = solveBreakEvenSalePrice({
    targetNetRequired: fullTargetNet,
    totalSellingPercent,
    fixedSellingCosts,
    adjustedCostBase,
    effectiveCapitalGainsTaxRate,
  });

  const targetSalePrice =
    targetProfitMarginPercent > 0
      ? solveBreakEvenSalePrice({
          targetNetRequired: profitTargetNet,
          totalSellingPercent,
          fixedSellingCosts,
          adjustedCostBase,
          effectiveCapitalGainsTaxRate,
        })
      : fullBreakEvenPrice;

  const capitalBreakEvenPrice = solveBreakEvenSalePrice({
    targetNetRequired: capitalTargetNet,
    totalSellingPercent,
    fixedSellingCosts,
    adjustedCostBase,
    effectiveCapitalGainsTaxRate,
  });

  const walkAwayPrice = solveBreakEvenSalePrice({
    targetNetRequired: walkAwayTargetNet,
    totalSellingPercent,
    fixedSellingCosts,
    adjustedCostBase,
    effectiveCapitalGainsTaxRate,
  });

  const evalShared = {
    purchasePrice,
    monthsOwned,
    listingAgentPercent: inputs.listingAgentPercent,
    buyerAgentPercent: inputs.buyerAgentPercent,
    sellerClosingPercent: inputs.sellerClosingPercent,
    fixedSellingCosts,
    remainingBalance,
    adjustedCostBase,
    isPrincipalResidenceExempt,
    marginalTaxRate: inputs.marginalTaxRate,
  };

  const fullBreakEvenDetails = evaluateSalePrice(fullBreakEvenPrice, {
    ...evalShared,
    totalCashOutOfPocket: totalCashInvestedFull,
    rentOffsetCredit,
  });

  const targetSaleDetails =
    targetProfitMarginPercent > 0
      ? evaluateSalePrice(targetSalePrice, {
          ...evalShared,
          totalCashOutOfPocket: totalCashInvestedFull,
          rentOffsetCredit,
        })
      : fullBreakEvenDetails;

  const capitalBreakEvenDetails = evaluateSalePrice(capitalBreakEvenPrice, {
    ...evalShared,
    totalCashOutOfPocket: totalCashInvestedCapitalOnly,
    rentOffsetCredit: 0,
  });

  const walkAwayDetails = evaluateSalePrice(walkAwayPrice, {
    ...evalShared,
    totalCashOutOfPocket: totalCashInvestedFull,
    rentOffsetCredit,
  });

  // Build Yearly Projection Table
  const yearlyProjection: AmortizationYearRow[] = [];
  const totalYears = Math.ceil(monthlySchedule.length / 12);

  for (let y = 1; y <= totalYears; y++) {
    const startIdx = (y - 1) * 12;
    const slice = monthlySchedule.slice(startIdx, startIdx + 12);
    if (slice.length === 0) continue;

    const last = slice[slice.length - 1];
    const monthsAtYearEnd = last.month;

    const carryingAtYearEnd = inputs.includeCarryingCosts ? monthlyCarrying * monthsAtYearEnd : 0;
    const rentOffsetAtYearEnd = inputs.includeRentOffset
      ? clampMin(inputs.monthlyEquivalentRent, 0) * monthsAtYearEnd
      : 0;

    const cashCapAtYearEnd =
      downPaymentDollar +
      buyerClosingDollar +
      last.cumulativePrincipal +
      last.cumulativeInterest +
      totalImprovements;
    const cashFullAtYearEnd = cashCapAtYearEnd + carryingAtYearEnd;

    const breakEvenAtYearEnd = solveBreakEvenSalePrice({
      targetNetRequired: clampMin(
        last.remainingBalance + cashFullAtYearEnd - rentOffsetAtYearEnd,
        0
      ),
      totalSellingPercent,
      fixedSellingCosts,
      adjustedCostBase,
      effectiveCapitalGainsTaxRate,
    });

    const capitalBreakEvenAtYearEnd = solveBreakEvenSalePrice({
      targetNetRequired: clampMin(last.remainingBalance + cashCapAtYearEnd, 0),
      totalSellingPercent,
      fixedSellingCosts,
      adjustedCostBase,
      effectiveCapitalGainsTaxRate,
    });

    const walkAwayAtYearEnd = solveBreakEvenSalePrice({
      targetNetRequired: last.remainingBalance,
      totalSellingPercent,
      fixedSellingCosts,
      adjustedCostBase,
      effectiveCapitalGainsTaxRate,
    });

    yearlyProjection.push({
      year: y,
      monthsInYear: slice.length,
      totalPayment: slice.reduce((s, r) => s + r.scheduledPayment + r.extraPrincipal, 0),
      principalPaid: slice.reduce((s, r) => s + r.principalPayment + r.extraPrincipal, 0),
      interestPaid: slice.reduce((s, r) => s + r.interestPayment, 0),
      endingBalance: last.remainingBalance,
      cumulativePrincipal: last.cumulativePrincipal,
      cumulativeInterest: last.cumulativeInterest,
      breakEvenAtYearEnd,
      capitalBreakEvenAtYearEnd,
      walkAwayAtYearEnd,
    });
  }

  return {
    purchasePrice,
    downPaymentDollar,
    downPaymentPercent,
    baseLoanAmount,
    cmhcRatePercent,
    cmhcInsuranceAmount,
    loanAmount,
    buyerClosingDollar,
    monthlyPI,
    totalLoanMonths,
    actualPaymentsMade,
    totalPIPaid,
    totalPrincipalPaid,
    totalInterestPaid,
    interestShareOfPIPercent,
    interestImpactOnSalePrice,
    remainingBalance,
    totalImprovements,
    annualPropertyTax,
    totalPropertyTax,
    totalInsurance,
    totalCondoFees,
    annualMaintenance,
    totalMaintenance,
    totalOtherCarrying,
    totalCarryingCosts,
    activeCarryingCosts,
    rentOffsetCredit,
    totalSellingPercent,
    totalCashInvestedFull,
    totalCashInvestedCapitalOnly,
    adjustedCostBase,
    effectiveCapitalGainsTaxRate,
    isPrincipalResidenceExempt,
    targetProfitMarginPercent,
    targetProfitDollar,
    targetSalePrice,
    targetSaleDetails,
    fullBreakEvenPrice,
    fullBreakEvenDetails,
    capitalBreakEvenPrice,
    capitalBreakEvenDetails,
    walkAwayPrice,
    walkAwayDetails,
    monthlySchedule,
    yearlyProjection,
  };
}
