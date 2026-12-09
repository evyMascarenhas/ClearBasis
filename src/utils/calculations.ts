import {
  AmortizationMonth,
  AmortizationYearRow,
  BreakEvenMetrics,
  CalculatorInputs,
  Locale,
  PresetScenario,
  SaleSimulationResult,
} from '../types/calculator';

const clampMin = (val: number, min = 0): number => (Number.isFinite(val) ? Math.max(min, val) : min);

/**
 * Canadian fixed-rate mortgages compound semi-annually by federal law (Interest Act).
 * Effective monthly rate = (1 + r / 2)^(1/6) - 1
 */
export function getCanadianMonthlyRate(annualRatePercent: number): number {
  const nominal = clampMin(annualRatePercent, 0) / 100;
  if (nominal === 0) return 0;
  return Math.pow(1 + nominal / 2, 1 / 6) - 1;
}

/**
 * Standard Canadian fixed-rate monthly principal & interest payment
 * using semi-annual compounding.
 */
export function calculateMonthlyPI(
  loanAmount: number,
  annualRatePercent: number,
  amortizationYears: number
): number {
  const principal = clampMin(loanAmount, 0);
  const totalMonths = Math.max(1, Math.round(clampMin(amortizationYears, 1) * 12));
  if (principal <= 0) return 0;

  const monthlyRate = getCanadianMonthlyRate(annualRatePercent);
  if (monthlyRate === 0) {
    return principal / totalMonths;
  }

  const factor = Math.pow(1 + monthlyRate, totalMonths);
  return (principal * (monthlyRate * factor)) / (factor - 1);
}

/**
 * CMHC Mortgage Default Insurance premium rate (Canada, up to $1.5M purchase price).
 * Returns % of base mortgage amount.
 */
export function getCmhcRatePercent(purchasePrice: number, downPaymentPercent: number): number {
  if (purchasePrice <= 0 || purchasePrice >= 1500000) return 0;
  if (downPaymentPercent >= 20) return 0;
  if (downPaymentPercent >= 15) return 2.8;
  if (downPaymentPercent >= 10) return 3.1;
  return 4.0;
}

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
  const agentRate = (clampMin(params.listingAgentPercent) + clampMin(params.buyerAgentPercent)) / 100;
  const closingRate = clampMin(params.sellerClosingPercent) / 100;

  const agentCommissionCost = salePrice * agentRate;
  const sellerClosingPercentCost = salePrice * closingRate;
  const fixedSellingCosts = clampMin(params.fixedSellingCosts);
  const totalSellingCosts = agentCommissionCost + sellerClosingPercentCost + fixedSellingCosts;

  const netSaleAfterSellingCosts = salePrice - totalSellingCosts;
  const netProceedsBeforeTax = netSaleAfterSellingCosts - params.remainingBalance;

  const capitalGainBeforeInclusion = Math.max(0, netSaleAfterSellingCosts - params.adjustedCostBase);
  const taxableCapitalGain = params.isPrincipalResidenceExempt
    ? 0
    : capitalGainBeforeInclusion * 0.5;
  const estimatedCapitalGainsTax =
    taxableCapitalGain * (clampMin(params.marginalTaxRate, 0) / 100);

  const cashAtClosingAfterTax = netProceedsBeforeTax - estimatedCapitalGainsTax;

  // Net Profit = Cash received at closing after tax - All Cash Spent Out-of-Pocket + Optional Rent Offset
  const netProfitLoss = cashAtClosingAfterTax - params.totalCashOutOfPocket + params.rentOffsetCredit;

  const roiPercent =
    params.totalCashOutOfPocket > 0 ? (netProfitLoss / params.totalCashOutOfPocket) * 100 : 0;

  const appreciationDollar = salePrice - params.purchasePrice;
  const appreciationPercent =
    params.purchasePrice > 0 ? (appreciationDollar / params.purchasePrice) * 100 : 0;

  const yearsOwned = params.monthsOwned / 12;
  let annualizedAppreciationPercent = 0;
  if (yearsOwned > 0 && params.purchasePrice > 0 && salePrice > 0) {
    annualizedAppreciationPercent = (Math.pow(salePrice / params.purchasePrice, 1 / yearsOwned) - 1) * 100;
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

  const loanTermYears = Math.max(1, Math.min(40, Math.round(clampMin(inputs.loanTermYears, 1))));
  const totalLoanMonths = loanTermYears * 12;
  const monthlyRate = getCanadianMonthlyRate(inputs.interestRate);
  const monthlyPI = calculateMonthlyPI(loanAmount, inputs.interestRate, loanTermYears);

  const monthsOwned = Math.max(0, Math.round(clampMin(inputs.monthsOwned, 0)));
  const extraMonthlyPrincipal = clampMin(inputs.extraMonthlyPrincipal, 0);
  const lumpSumPrincipal = clampMin(inputs.lumpSumPrincipal, 0);

  const totalImprovements = inputs.improvements.reduce((sum, item) => sum + clampMin(item.cost, 0), 0);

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

  // Simulate full schedule up to max(monthsOwned, totalLoanMonths) capped at 480 months
  const simulationMonths = Math.min(480, Math.max(monthsOwned, Math.min(totalLoanMonths, 360)));
  const monthlySchedule: AmortizationMonth[] = [];

  let balance = loanAmount;
  let cumulativePrincipal = 0;
  let cumulativeInterest = 0;
  let actualPaymentsMade = 0;

  const lumpSumAppliedMonth = monthsOwned > 0 ? Math.min(monthsOwned, 12) : 0;

  if (lumpSumAppliedMonth === 0 && lumpSumPrincipal > 0 && balance > 0) {
    const applied = Math.min(balance, lumpSumPrincipal);
    balance -= applied;
    cumulativePrincipal += applied;
  }

  for (let m = 1; m <= simulationMonths; m++) {
    let interestPayment = 0;
    let scheduledPrincipal = 0;
    let extraPrincipal = 0;
    let scheduledPayment = 0;

    if (balance > 0.005) {
      interestPayment = balance * monthlyRate;
      const basePayment = Math.min(monthlyPI, balance + interestPayment);
      scheduledPayment = basePayment;
      scheduledPrincipal = Math.max(0, basePayment - interestPayment);
      balance = Math.max(0, balance - scheduledPrincipal);

      if (extraMonthlyPrincipal > 0 && balance > 0) {
        const appliedExtra = Math.min(balance, extraMonthlyPrincipal);
        extraPrincipal += appliedExtra;
        balance = Math.max(0, balance - appliedExtra);
      }

      if (m === lumpSumAppliedMonth && lumpSumPrincipal > 0 && balance > 0) {
        const appliedLump = Math.min(balance, lumpSumPrincipal);
        extraPrincipal += appliedLump;
        balance = Math.max(0, balance - appliedLump);
      }

      cumulativePrincipal += scheduledPrincipal + extraPrincipal;
      cumulativeInterest += interestPayment;

      if (m <= monthsOwned) {
        actualPaymentsMade += 1;
      }
    }

    monthlySchedule.push({
      month: m,
      year: Math.ceil(m / 12),
      scheduledPayment,
      principalPayment: scheduledPrincipal,
      interestPayment,
      extraPrincipal,
      remainingBalance: balance,
      cumulativePrincipal,
      cumulativeInterest,
    });
  }

  // Extract state at `monthsOwned`
  const ownedSnap = monthsOwned > 0 ? monthlySchedule[monthsOwned - 1] : null;
  const totalInterestPaid = ownedSnap ? ownedSnap.cumulativeInterest : 0;
  let totalPrincipalPaid = ownedSnap ? ownedSnap.cumulativePrincipal : cumulativePrincipal;
  let remainingBalance = ownedSnap ? ownedSnap.remainingBalance : balance;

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
      targetNetRequired: clampMin(last.remainingBalance + cashFullAtYearEnd - rentOffsetAtYearEnd, 0),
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

export const DEFAULT_INPUTS: CalculatorInputs = {
  purchasePrice: 650000,
  downPaymentMode: 'percent',
  downPaymentValue: 20,
  includeCmhcInsurance: true,
  buyerClosingMode: 'percent',
  buyerClosingValue: 2.0, // Land transfer / Welcome tax + legal/notary + inspection
  interestRate: 4.95,
  loanTermYears: 25,

  monthsOwned: 36,
  extraMonthlyPrincipal: 0,
  lumpSumPrincipal: 0,
  useCustomBalanceOverride: false,
  customRemainingBalance: 482000,

  improvements: [
    { id: 'imp-1', name: 'Kitchen Counters & Appliances', category: 'kitchen_bath', cost: 22000 },
    { id: 'imp-2', name: 'Hardwood Refinishing', category: 'flooring_interior', cost: 7500 },
    { id: 'imp-3', name: 'Cold-Climate Heat Pump', category: 'systems_mechanical', cost: 11500 },
  ],

  includeCarryingCosts: true,
  propertyTaxMode: 'percent',
  propertyTaxValue: 0.9,
  annualInsurance: 1850,
  monthlyCondoFees: 0,
  maintenanceMode: 'dollar',
  maintenanceValue: 225,
  monthlyOtherCarrying: 0,
  includeRentOffset: false,
  monthlyEquivalentRent: 2800,

  listingAgentPercent: 2.0,
  buyerAgentPercent: 2.0,
  sellerClosingPercent: 0.55, // GST/HST/QST on brokerage commission
  fixedSellingCosts: 4200, // Legal/notary, mortgage discharge, staging
  taxStatus: 'principal_residence',
  marginalTaxRate: 43,
  targetProfitMarginPercent: 0,
};

export const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: 'suburban',
    label: { en: 'Suburban Home', fr: 'Maison de banlieue' },
    summary: {
      en: '$650k · 20% down · 4.95% · 25y · 3 yrs',
      fr: '650 k$ · 20 % · 4,95 % · 25 ans · 3 ans',
    },
    inputs: DEFAULT_INPUTS,
    improvementNames: {
      en: {
        'imp-1': 'Kitchen Counters & Appliances',
        'imp-2': 'Hardwood Refinishing',
        'imp-3': 'Cold-Climate Heat Pump',
      },
      fr: {
        'imp-1': 'Comptoirs de cuisine et électros',
        'imp-2': 'Sablage de planchers bois franc',
        'imp-3': 'Thermopompe grand froid',
      },
    },
  },
  {
    id: 'condo',
    label: { en: 'Urban Condo', fr: 'Condo urbain' },
    summary: {
      en: '$480k · 10% down (+CMHC) · Condo fees',
      fr: '480 k$ · 10 % (+SCHL) · Frais de condo',
    },
    inputs: {
      purchasePrice: 480000,
      downPaymentMode: 'percent',
      downPaymentValue: 10,
      includeCmhcInsurance: true,
      buyerClosingMode: 'percent',
      buyerClosingValue: 1.8,
      interestRate: 5.15,
      loanTermYears: 25,
      monthsOwned: 24,
      extraMonthlyPrincipal: 100,
      lumpSumPrincipal: 0,
      useCustomBalanceOverride: false,
      customRemainingBalance: 424000,
      improvements: [
        { id: 'st-1', name: 'Bathroom Vanity & Tile', category: 'kitchen_bath', cost: 8500 },
        { id: 'st-2', name: 'Built-In Closet Organizers', category: 'flooring_interior', cost: 3400 },
      ],
      includeCarryingCosts: true,
      propertyTaxMode: 'percent',
      propertyTaxValue: 0.85,
      annualInsurance: 950,
      monthlyCondoFees: 460,
      maintenanceMode: 'dollar',
      maintenanceValue: 75,
      monthlyOtherCarrying: 0,
      includeRentOffset: false,
      monthlyEquivalentRent: 2350,
      listingAgentPercent: 2.0,
      buyerAgentPercent: 2.0,
      sellerClosingPercent: 0.55,
      fixedSellingCosts: 3500,
      taxStatus: 'principal_residence',
      marginalTaxRate: 43,
      targetProfitMarginPercent: 0,
    },
    improvementNames: {
      en: {
        'st-1': 'Bathroom Vanity & Tile',
        'st-2': 'Built-In Closet Organizers',
      },
      fr: {
        'st-1': 'Vanité et céramique salle de bain',
        'st-2': 'Rangements de garde-robe sur mesure',
      },
    },
  },
  {
    id: 'renovation',
    label: { en: 'Renovated Home', fr: 'Maison rénovée' },
    summary: {
      en: '$540k · $75k upgrades · 5.25% · 18 mos',
      fr: '540 k$ · 75 k$ travaux · 5,25 % · 18 mois',
    },
    inputs: {
      purchasePrice: 540000,
      downPaymentMode: 'percent',
      downPaymentValue: 20,
      includeCmhcInsurance: true,
      buyerClosingMode: 'percent',
      buyerClosingValue: 2.0,
      interestRate: 5.25,
      loanTermYears: 25,
      monthsOwned: 18,
      extraMonthlyPrincipal: 0,
      lumpSumPrincipal: 0,
      useCustomBalanceOverride: false,
      customRemainingBalance: 420000,
      improvements: [
        { id: 'fx-1', name: 'Full Kitchen Remodel', category: 'kitchen_bath', cost: 36000 },
        { id: 'fx-2', name: 'Roof Replacement', category: 'roof_exterior', cost: 16500 },
        { id: 'fx-3', name: '200A Electrical Panel & Rewire', category: 'systems_mechanical', cost: 10500 },
        { id: 'fx-4', name: 'Triple-Pane Windows', category: 'roof_exterior', cost: 12000 },
      ],
      includeCarryingCosts: true,
      propertyTaxMode: 'percent',
      propertyTaxValue: 0.95,
      annualInsurance: 1950,
      monthlyCondoFees: 0,
      maintenanceMode: 'dollar',
      maintenanceValue: 175,
      monthlyOtherCarrying: 120,
      includeRentOffset: false,
      monthlyEquivalentRent: 2600,
      listingAgentPercent: 2.0,
      buyerAgentPercent: 2.0,
      sellerClosingPercent: 0.55,
      fixedSellingCosts: 5500,
      taxStatus: 'principal_residence',
      marginalTaxRate: 43,
      targetProfitMarginPercent: 15,
    },
    improvementNames: {
      en: {
        'fx-1': 'Full Kitchen Remodel',
        'fx-2': 'Roof Replacement',
        'fx-3': '200A Electrical Panel & Rewire',
        'fx-4': 'Triple-Pane Windows',
      },
      fr: {
        'fx-1': 'Rénovation complète de la cuisine',
        'fx-2': 'Réfection de la toiture',
        'fx-3': 'Panneau électrique 200 A et câblage',
        'fx-4': 'Fenêtres à triple vitrage',
      },
    },
  },
  {
    id: 'investment',
    label: { en: 'Rental Property', fr: 'Immeuble locatif' },
    summary: {
      en: '$780k · 25% down · 5 yrs · CRA Cap Gains',
      fr: '780 k$ · 25 % · 5 ans · Gain en capital',
    },
    inputs: {
      purchasePrice: 780000,
      downPaymentMode: 'percent',
      downPaymentValue: 25,
      includeCmhcInsurance: false,
      buyerClosingMode: 'percent',
      buyerClosingValue: 2.25,
      interestRate: 5.4,
      loanTermYears: 25,
      monthsOwned: 60,
      extraMonthlyPrincipal: 250,
      lumpSumPrincipal: 10000,
      useCustomBalanceOverride: false,
      customRemainingBalance: 495000,
      improvements: [
        { id: 'inv-1', name: 'Legal Basement Secondary Suite', category: 'addition_structural', cost: 52000 },
        { id: 'inv-2', name: 'Paved Driveway & Fencing', category: 'landscaping_outdoor', cost: 14000 },
      ],
      includeCarryingCosts: true,
      propertyTaxMode: 'percent',
      propertyTaxValue: 1.0,
      annualInsurance: 2600,
      monthlyCondoFees: 0,
      maintenanceMode: 'percent',
      maintenanceValue: 1.0,
      monthlyOtherCarrying: 0,
      includeRentOffset: true,
      monthlyEquivalentRent: 3400,
      listingAgentPercent: 2.0,
      buyerAgentPercent: 2.0,
      sellerClosingPercent: 0.55,
      fixedSellingCosts: 6500,
      taxStatus: 'investment',
      marginalTaxRate: 46,
      targetProfitMarginPercent: 10,
    },
    improvementNames: {
      en: {
        'inv-1': 'Legal Basement Secondary Suite',
        'inv-2': 'Paved Driveway & Fencing',
      },
      fr: {
        'inv-1': 'Logement accessoire au sous-sol',
        'inv-2': 'Entrée asphaltée et clôture',
      },
    },
  },
];

export const formatCurrency = (value: number, showSign = false, locale: Locale = 'en'): string => {
  const safe = Number.isFinite(value) ? value : 0;
  const rounded = Math.round(safe);
  const intlLocale = locale === 'fr' ? 'fr-CA' : 'en-CA';

  const absFormatted = new Intl.NumberFormat(intlLocale, {
    style: 'currency',
    currency: 'CAD',
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 0,
  }).format(Math.abs(rounded));

  if (rounded === 0) return locale === 'fr' ? '0 $' : '$0';
  if (rounded < 0) return `-${absFormatted}`;
  return showSign ? `+${absFormatted}` : absFormatted;
};

export const formatPercent = (
  value: number,
  decimals = 1,
  showSign = false,
  locale: Locale = 'en'
): string => {
  const safe = Number.isFinite(value) ? value : 0;
  const intlLocale = locale === 'fr' ? 'fr-CA' : 'en-CA';
  const numStr = new Intl.NumberFormat(intlLocale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(safe));
  const suffix = locale === 'fr' ? ' %' : '%';

  if (Math.abs(safe) < 0.005) {
    const zeroStr = new Intl.NumberFormat(intlLocale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(0);
    return `${zeroStr}${suffix}`;
  }
  if (safe < 0) return `-${numStr}${suffix}`;
  return showSign ? `+${numStr}${suffix}` : `${numStr}${suffix}`;
};

export const formatMonthsAsDuration = (months: number, locale: Locale = 'en'): string => {
  const m = Math.max(0, Math.round(months));
  const years = Math.floor(m / 12);
  const rem = m % 12;

  if (locale === 'fr') {
    if (years === 0) return `${rem} mois`;
    if (rem === 0) return `${years} ${years === 1 ? 'an' : 'ans'}`;
    return `${years} a ${rem} m`;
  }

  if (years === 0) return `${rem} ${rem === 1 ? 'month' : 'months'}`;
  if (rem === 0) return `${years} ${years === 1 ? 'year' : 'years'}`;
  return `${years}y ${rem}m`;
};

export function generateCsvReport(
  inputs: CalculatorInputs,
  metrics: BreakEvenMetrics,
  locale: Locale = 'en'
): string {
  const isFr = locale === 'fr';
  const rows: (string | number)[][] = isFr
    ? [
        ['ClearBasis Canada — Sommaire du seuil de rentabilité immobilier (CAD)'],
        ['Généré le', new Date().toISOString().slice(0, 10)],
        [],
        ['SEUILS DE PRIX DE VENTE', 'Prix de vente (CAD)', 'Appréciation vs achat (%)'],
        ...(metrics.targetProfitMarginPercent > 0
          ? [
              [
                `Prix de vente cible (+${metrics.targetProfitMarginPercent.toFixed(1)} % profit)`,
                Math.round(metrics.targetSalePrice),
                metrics.targetSaleDetails.appreciationPercent.toFixed(2) + '%',
              ],
              ['Profit net visé (CAD)', Math.round(metrics.targetProfitDollar), ''],
            ]
          : []),
        [
          'Seuil complet (0 % profit · tous frais inclus)',
          Math.round(metrics.fullBreakEvenPrice),
          metrics.fullBreakEvenDetails.appreciationPercent.toFixed(2) + '%',
        ],
        [
          'Seuil en capital (hors frais de détention)',
          Math.round(metrics.capitalBreakEvenPrice),
          metrics.capitalBreakEvenDetails.appreciationPercent.toFixed(2) + '%',
        ],
        [
          'Minimum sans débourser (0 $ à la clôture)',
          Math.round(metrics.walkAwayPrice),
          metrics.walkAwayDetails.appreciationPercent.toFixed(2) + '%',
        ],
        [],
        ['ACHAT ET HYPOTHÈQUE CANADIENNE', 'Montant (CAD)'],
        ['Prix d’achat initial', Math.round(metrics.purchasePrice)],
        ['Mise de fonds', Math.round(metrics.downPaymentDollar)],
        ['Prime d’assurance SCHL financée', Math.round(metrics.cmhcInsuranceAmount)],
        ['Montant hypothécaire total', Math.round(metrics.loanAmount)],
        ['Taux d’intérêt (composé semestriellement)', inputs.interestRate + '%'],
        ['Période d’amortissement (ans)', inputs.loanTermYears],
        ['Mensualité C&I', Math.round(metrics.monthlyPI)],
        ['Paiements effectués (mois)', inputs.monthsOwned],
        ['Total C&I payé', Math.round(metrics.totalPIPaid)],
        ['Capital remboursé', Math.round(metrics.totalPrincipalPaid)],
        ['Intérêts hypothécaires accumulés', Math.round(metrics.totalInterestPaid)],
        ['Solde hypothécaire restant', Math.round(metrics.remainingBalance)],
        ['Frais d’acquisition et droits de mutation', Math.round(metrics.buyerClosingDollar)],
        [],
        ['AMÉLIORATIONS MAJEURES', 'Catégorie', 'Coût (CAD)'],
        ...inputs.improvements.map((i) => [i.name, i.category, Math.round(i.cost)]),
        ['Total des améliorations majeures', '', Math.round(metrics.totalImprovements)],
        [],
        ['FRAIS COURANTS DE DÉTENTION', 'Montant (CAD)', inputs.includeCarryingCosts ? 'Inclus' : 'Exclus'],
        ['Taxes municipales et scolaires', Math.round(metrics.totalPropertyTax), ''],
        ['Assurance habitation', Math.round(metrics.totalInsurance), ''],
        ['Frais de copropriété (condo)', Math.round(metrics.totalCondoFees), ''],
        ['Entretien et réparations', Math.round(metrics.totalMaintenance), ''],
        ['Autres frais de détention', Math.round(metrics.totalOtherCarrying), ''],
        ['Total frais courants de détention', Math.round(metrics.totalCarryingCosts), ''],
        ['Crédit de loyer équivalent', Math.round(metrics.rentOffsetCredit), ''],
        [],
        ['FRAIS DE VENTE ET IMPÔT (ARC) AU SEUIL', 'Montant (CAD)'],
        [
          `Commissions de courtage (${(inputs.listingAgentPercent + inputs.buyerAgentPercent).toFixed(2)} %)`,
          Math.round(metrics.fullBreakEvenDetails.agentCommissionCost),
        ],
        [
          `Taxes sur commission et frais % (${inputs.sellerClosingPercent.toFixed(2)} %)`,
          Math.round(metrics.fullBreakEvenDetails.sellerClosingPercentCost),
        ],
        ['Frais fixes de vente, notaire et pénalité', Math.round(inputs.fixedSellingCosts)],
        ['Impôt ARC estimé (gain en capital)', Math.round(metrics.fullBreakEvenDetails.estimatedCapitalGainsTax)],
        ['Total investi de votre poche', Math.round(metrics.totalCashInvestedFull)],
      ]
    : [
        ['ClearBasis Canada — Home Sale Break-Even Summary (CAD)'],
        ['Generated', new Date().toISOString().slice(0, 10)],
        [],
        ['KEY SALE PRICE THRESHOLDS', 'Sale Price (CAD)', 'Appreciation vs Purchase (%)'],
        ...(metrics.targetProfitMarginPercent > 0
          ? [
              [
                `Target Sale Price (+${metrics.targetProfitMarginPercent.toFixed(1)}% Profit Margin)`,
                Math.round(metrics.targetSalePrice),
                metrics.targetSaleDetails.appreciationPercent.toFixed(2) + '%',
              ],
              ['Target Net Profit (CAD)', Math.round(metrics.targetProfitDollar), ''],
            ]
          : []),
        [
          'Full Break-Even (0% Profit · All Included Costs)',
          Math.round(metrics.fullBreakEvenPrice),
          metrics.fullBreakEvenDetails.appreciationPercent.toFixed(2) + '%',
        ],
        [
          'Capital Break-Even (Excl. Carrying Costs)',
          Math.round(metrics.capitalBreakEvenPrice),
          metrics.capitalBreakEvenDetails.appreciationPercent.toFixed(2) + '%',
        ],
        [
          'Walk-Away Minimum ($0 Cash at Closing)',
          Math.round(metrics.walkAwayPrice),
          metrics.walkAwayDetails.appreciationPercent.toFixed(2) + '%',
        ],
        [],
        ['PURCHASE & CANADIAN MORTGAGE SUMMARY', 'Amount (CAD)'],
        ['Original Purchase Price', Math.round(metrics.purchasePrice)],
        ['Down Payment', Math.round(metrics.downPaymentDollar)],
        ['CMHC Mortgage Insurance Added', Math.round(metrics.cmhcInsuranceAmount)],
        ['Total Original Mortgage', Math.round(metrics.loanAmount)],
        ['Interest Rate (Semi-Annual Compounding)', inputs.interestRate + '%'],
        ['Amortization Period (Years)', inputs.loanTermYears],
        ['Monthly P&I Payment', Math.round(metrics.monthlyPI)],
        ['Payments Made (Months)', inputs.monthsOwned],
        ['Total P&I Paid', Math.round(metrics.totalPIPaid)],
        ['Principal Paid', Math.round(metrics.totalPrincipalPaid)],
        ['Accumulated Mortgage Interest', Math.round(metrics.totalInterestPaid)],
        ['Remaining Mortgage Balance', Math.round(metrics.remainingBalance)],
        ['Buyer Closing & Land Transfer Costs', Math.round(metrics.buyerClosingDollar)],
        [],
        ['CAPITAL IMPROVEMENTS', 'Category', 'Cost (CAD)'],
        ...inputs.improvements.map((i) => [i.name, i.category, Math.round(i.cost)]),
        ['Total Capital Improvements', '', Math.round(metrics.totalImprovements)],
        [],
        ['ONGOING OWNERSHIP COSTS', 'Amount (CAD)', inputs.includeCarryingCosts ? 'Included' : 'Excluded'],
        ['Municipal & School Property Taxes', Math.round(metrics.totalPropertyTax), ''],
        ['Homeowners Insurance Paid', Math.round(metrics.totalInsurance), ''],
        ['Condo / Strata Fees Paid', Math.round(metrics.totalCondoFees), ''],
        ['Maintenance & Repairs', Math.round(metrics.totalMaintenance), ''],
        ['Other Carrying Costs', Math.round(metrics.totalOtherCarrying), ''],
        ['Total Ongoing Ownership Costs', Math.round(metrics.totalCarryingCosts), ''],
        ['Rent Offset Credit Applied', Math.round(metrics.rentOffsetCredit), ''],
        [],
        ['SELLING COSTS & CRA TAX AT BREAK-EVEN', 'Amount (CAD)'],
        [
          `Broker Commissions (${(inputs.listingAgentPercent + inputs.buyerAgentPercent).toFixed(2)}%)`,
          Math.round(metrics.fullBreakEvenDetails.agentCommissionCost),
        ],
        [
          `Tax on Commission & % Fees (${inputs.sellerClosingPercent.toFixed(2)}%)`,
          Math.round(metrics.fullBreakEvenDetails.sellerClosingPercentCost),
        ],
        ['Fixed Selling, Legal & Penalty Costs', Math.round(inputs.fixedSellingCosts)],
        ['Estimated CRA Capital Gains Tax', Math.round(metrics.fullBreakEvenDetails.estimatedCapitalGainsTax)],
        ['Total Cash Invested Out-of-Pocket', Math.round(metrics.totalCashInvestedFull)],
      ];

  return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
}

/**
 * Escapes a CSV cell per RFC 4180 and neutralizes spreadsheet formula injection
 * (cells beginning with =, +, -, @, tab, or carriage return) while leaving plain
 * numeric values (including negative numbers) untouched.
 */
function escapeCsvCell(cell: string | number): string {
  if (typeof cell === 'number') {
    return Number.isFinite(cell) ? String(cell) : '0';
  }
  let str = String(cell);
  const isPlainNumeric = /^-?\d+(?:[.,]\d+)?%?$/.test(str.trim());
  if (!isPlainNumeric && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[,"\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateAmortizationCsv(
  inputs: CalculatorInputs,
  metrics: BreakEvenMetrics,
  locale: Locale = 'en'
): string {
  const isFr = locale === 'fr';
  const rows: (string | number)[][] = isFr
    ? [
        ['ClearBasis Canada — Tableau d’amortissement hypothécaire (composition semestrielle)'],
        ['Montant hypothécaire initial (CAD)', Math.round(metrics.loanAmount)],
        ['Taux d’intérêt (%)', inputs.interestRate + '%'],
        ['Amortissement (ans)', inputs.loanTermYears],
        ['Mois de détention', inputs.monthsOwned],
        ['Intérêts accumulés sur la détention (CAD)', Math.round(metrics.totalInterestPaid)],
        [],
        [
          'Mois',
          'Année',
          'Paiement prévu (CAD)',
          'Capital (CAD)',
          'Remboursement anticipé (CAD)',
          'Intérêts (CAD)',
          'Capital cumulatif (CAD)',
          'Intérêts accumulés (CAD)',
          'Solde restant (CAD)',
        ],
        ...metrics.monthlySchedule.map((m) => [
          m.month,
          m.year,
          m.scheduledPayment.toFixed(2),
          m.principalPayment.toFixed(2),
          m.extraPrincipal.toFixed(2),
          m.interestPayment.toFixed(2),
          m.cumulativePrincipal.toFixed(2),
          m.cumulativeInterest.toFixed(2),
          m.remainingBalance.toFixed(2),
        ]),
      ]
    : [
        ['ClearBasis Canada — Mortgage Amortization Schedule (Semi-Annual Compounding)'],
        ['Original Mortgage Amount (CAD)', Math.round(metrics.loanAmount)],
        ['Interest Rate (%)', inputs.interestRate + '%'],
        ['Amortization (Years)', inputs.loanTermYears],
        ['Months Owned', inputs.monthsOwned],
        ['Accumulated Interest Over Ownership (CAD)', Math.round(metrics.totalInterestPaid)],
        [],
        [
          'Month',
          'Year',
          'Scheduled Payment (CAD)',
          'Principal (CAD)',
          'Prepayment (CAD)',
          'Interest (CAD)',
          'Cumulative Principal (CAD)',
          'Accumulated Interest (CAD)',
          'Remaining Balance (CAD)',
        ],
        ...metrics.monthlySchedule.map((m) => [
          m.month,
          m.year,
          m.scheduledPayment.toFixed(2),
          m.principalPayment.toFixed(2),
          m.extraPrincipal.toFixed(2),
          m.interestPayment.toFixed(2),
          m.cumulativePrincipal.toFixed(2),
          m.cumulativeInterest.toFixed(2),
          m.remainingBalance.toFixed(2),
        ]),
      ];

  return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
}
