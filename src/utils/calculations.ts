import {
  AmortizationMonth,
  AmortizationYearRow,
  BreakEvenMetrics,
  CalculatorInputs,
  PresetScenario,
  SaleSimulationResult,
} from '../types/calculator';

const clampMin = (val: number, min = 0): number => (Number.isFinite(val) ? Math.max(min, val) : min);

/**
 * Standard fixed-rate monthly principal & interest payment.
 */
export function calculateMonthlyPI(loanAmount: number, annualRatePercent: number, termYears: number): number {
  const principal = clampMin(loanAmount, 0);
  const totalMonths = Math.max(1, Math.round(clampMin(termYears, 1) * 12));
  if (principal <= 0) return 0;

  const monthlyRate = clampMin(annualRatePercent, 0) / 100 / 12;
  if (monthlyRate === 0) {
    return principal / totalMonths;
  }

  const factor = Math.pow(1 + monthlyRate, totalMonths);
  return (principal * (monthlyRate * factor)) / (factor - 1);
}

/**
 * Solves exact sale price S required so that after % selling costs, fixed selling costs,
 * and potential capital gains tax, net proceeds cover `targetNetBeforeTaxAndSelling`.
 *
 * Math proof:
 * Let c = totalSellingPercent / 100, F = fixedSellingCosts, t = capGainsRate / 100.
 * Let N(S) = S * (1 - c) - F be net proceeds after selling expenses (before mortgage payoff & tax).
 * Without cap gains tax, we need N(S) = targetNet.
 * Taxable gain = max(0, N(S) - (taxBasis + exclusion)).
 * If targetNet <= taxBasis + exclusion OR t == 0:
 *   Tax = 0, so N* = targetNet.
 * Else:
 *   N* - t * (N* - (taxBasis + exclusion)) = targetNet
 *   N* * (1 - t) = targetNet - t * (taxBasis + exclusion)
 *   N* = (targetNet - t * (taxBasis + exclusion)) / (1 - t)
 * Finally:
 *   S* = (N* + F) / (1 - c)
 */
export function solveBreakEvenSalePrice(params: {
  targetNetRequired: number;
  totalSellingPercent: number;
  fixedSellingCosts: number;
  adjustedTaxBasis: number;
  taxExclusion: number;
  capitalGainsTaxRate: number;
}): number {
  const {
    targetNetRequired,
    totalSellingPercent,
    fixedSellingCosts,
    adjustedTaxBasis,
    taxExclusion,
    capitalGainsTaxRate,
  } = params;

  const c = Math.min(0.95, clampMin(totalSellingPercent, 0) / 100);
  const t = Math.min(0.9, clampMin(capitalGainsTaxRate, 0) / 100);
  const F = clampMin(fixedSellingCosts, 0);
  const netNeeded = clampMin(targetNetRequired, 0);
  const taxFreeCeiling = clampMin(adjustedTaxBasis, 0) + clampMin(taxExclusion, 0);

  let requiredNetBeforeTax = netNeeded;
  if (t > 0 && netNeeded > taxFreeCeiling) {
    requiredNetBeforeTax = (netNeeded - t * taxFreeCeiling) / (1 - t);
  }

  return clampMin((requiredNetBeforeTax + F) / (1 - c), 0);
}

/**
 * Evaluates full financial outcome for any given sale price S.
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
    adjustedTaxBasis: number;
    taxExclusion: number;
    capitalGainsTaxRate: number;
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

  const rawCapitalGain = netSaleAfterSellingCosts - params.adjustedTaxBasis;
  const taxableCapitalGain = Math.max(0, rawCapitalGain - params.taxExclusion);
  const estimatedCapitalGainsTax = taxableCapitalGain * (clampMin(params.capitalGainsTaxRate) / 100);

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
    adjustedTaxBasis: params.adjustedTaxBasis,
    taxExclusionApplied: params.taxExclusion,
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

function getTaxExclusion(taxStatus: CalculatorInputs['taxStatus'], monthsOwned: number): number {
  if (taxStatus === 'investment') return 0;
  // IRS Section 121 requires 24 months ownership & residency
  if (monthsOwned < 24) return 0;
  return taxStatus === 'primary_married' ? 500000 : 250000;
}

/**
 * Computes full mortgage amortization, carrying costs, break-even thresholds, and multi-year projections.
 */
export function calculateBreakEvenMetrics(inputs: CalculatorInputs): BreakEvenMetrics {
  const purchasePrice = clampMin(inputs.purchasePrice, 0);

  const downPaymentDollar =
    inputs.downPaymentMode === 'percent'
      ? purchasePrice * (Math.min(100, clampMin(inputs.downPaymentValue, 0)) / 100)
      : Math.min(purchasePrice, clampMin(inputs.downPaymentValue, 0));

  const downPaymentPercent = purchasePrice > 0 ? (downPaymentDollar / purchasePrice) * 100 : 0;
  const loanAmount = clampMin(purchasePrice - downPaymentDollar, 0);

  const buyerClosingDollar =
    inputs.buyerClosingMode === 'percent'
      ? purchasePrice * (clampMin(inputs.buyerClosingValue, 0) / 100)
      : clampMin(inputs.buyerClosingValue, 0);

  const loanTermYears = Math.max(1, Math.min(50, Math.round(clampMin(inputs.loanTermYears, 1))));
  const totalLoanMonths = loanTermYears * 12;
  const monthlyRate = clampMin(inputs.interestRate, 0) / 100 / 12;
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
  const monthlyHoa = clampMin(inputs.monthlyHoa, 0);
  const monthlyPmiInput = clampMin(inputs.monthlyPmi, 0);

  const annualMaintenance =
    inputs.maintenanceMode === 'percent'
      ? purchasePrice * (clampMin(inputs.maintenanceValue, 0) / 100)
      : clampMin(inputs.maintenanceValue, 0) * 12;

  const monthlyOtherCarrying = clampMin(inputs.monthlyOtherCarrying, 0);
  const monthlyNonPmiCarrying =
    annualPropertyTax / 12 +
    annualInsurance / 12 +
    monthlyHoa +
    annualMaintenance / 12 +
    monthlyOtherCarrying;

  const totalSellingPercent =
    clampMin(inputs.listingAgentPercent) +
    clampMin(inputs.buyerAgentPercent) +
    clampMin(inputs.sellerClosingPercent);

  const fixedSellingCosts = clampMin(inputs.fixedSellingCosts, 0);
  const adjustedTaxBasis = purchasePrice + buyerClosingDollar + totalImprovements;

  // Simulate full schedule up to max(monthsOwned, totalLoanMonths) capped at 600 months
  const simulationMonths = Math.min(600, Math.max(monthsOwned, Math.min(totalLoanMonths, 360)));
  const monthlySchedule: AmortizationMonth[] = [];

  let balance = loanAmount;
  let cumulativePrincipal = 0;
  let cumulativeInterest = 0;
  let cumulativePmi = 0;
  let pmiMonthsChargedAtOwned = 0;
  let actualPaymentsMade = 0;

  // Apply lump-sum principal evenly or at current period:
  // Standard model: apply lump sum immediately at end of owned period (or month 1 if owned >= 1)
  // For clean schedule accuracy, if monthsOwned === 0, lumpSum reduces balance directly.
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
    let pmiPayment = 0;

    if (balance > 0.005) {
      // PMI applies only while LTV > 78% of original purchase price
      if (monthlyPmiInput > 0 && purchasePrice > 0 && balance / purchasePrice > 0.78) {
        pmiPayment = monthlyPmiInput;
        cumulativePmi += pmiPayment;
        if (m <= monthsOwned) {
          pmiMonthsChargedAtOwned += 1;
        }
      }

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
      pmiPayment,
      remainingBalance: balance,
      cumulativePrincipal,
      cumulativeInterest,
      cumulativePmi,
    });
  }

  // Extract state at `monthsOwned`
  const ownedSnap = monthsOwned > 0 ? monthlySchedule[monthsOwned - 1] : null;
  let totalInterestPaid = ownedSnap ? ownedSnap.cumulativeInterest : 0;
  let totalPrincipalPaid = ownedSnap ? ownedSnap.cumulativePrincipal : cumulativePrincipal;
  let remainingBalance = ownedSnap ? ownedSnap.remainingBalance : balance;
  const totalPmiPaid = ownedSnap ? ownedSnap.cumulativePmi : 0;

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
  const totalHoa = monthlyHoa * monthsOwned;
  const totalMaintenance = annualMaintenance * yearsOwned;
  const totalOtherCarrying = monthlyOtherCarrying * monthsOwned;
  const totalCarryingCosts =
    totalPropertyTax + totalInsurance + totalHoa + totalMaintenance + totalOtherCarrying + totalPmiPaid;

  const activeCarryingCosts = inputs.includeCarryingCosts ? totalCarryingCosts : 0;
  const rentOffsetCredit = inputs.includeRentOffset
    ? clampMin(inputs.monthlyEquivalentRent, 0) * monthsOwned
    : 0;

  // Total Cash Invested Out-of-Pocket
  const totalCashInvestedCapitalOnly =
    downPaymentDollar + buyerClosingDollar + totalPIPaid + totalImprovements;
  const totalCashInvestedFull = totalCashInvestedCapitalOnly + activeCarryingCosts;

  const taxExclusionAmount = getTaxExclusion(inputs.taxStatus, monthsOwned);

  const targetProfitMarginPercent = clampMin(inputs.targetProfitMarginPercent, 0);
  const targetProfitDollar = totalCashInvestedFull * (targetProfitMarginPercent / 100);

  // Target net before selling costs & tax:
  // Must pay off remainingBalance AND return totalCashInvested (minus rentOffsetCredit)
  // Notice: remainingBalance + downPayment + totalPrincipalPaid == purchasePrice (when no custom override > loan)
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
    adjustedTaxBasis,
    taxExclusion: taxExclusionAmount,
    capitalGainsTaxRate: inputs.capitalGainsTaxRate,
  });

  const targetSalePrice =
    targetProfitMarginPercent > 0
      ? solveBreakEvenSalePrice({
          targetNetRequired: profitTargetNet,
          totalSellingPercent,
          fixedSellingCosts,
          adjustedTaxBasis,
          taxExclusion: taxExclusionAmount,
          capitalGainsTaxRate: inputs.capitalGainsTaxRate,
        })
      : fullBreakEvenPrice;

  const capitalBreakEvenPrice = solveBreakEvenSalePrice({
    targetNetRequired: capitalTargetNet,
    totalSellingPercent,
    fixedSellingCosts,
    adjustedTaxBasis,
    taxExclusion: taxExclusionAmount,
    capitalGainsTaxRate: inputs.capitalGainsTaxRate,
  });

  const walkAwayPrice = solveBreakEvenSalePrice({
    targetNetRequired: walkAwayTargetNet,
    totalSellingPercent,
    fixedSellingCosts,
    adjustedTaxBasis,
    taxExclusion: taxExclusionAmount,
    capitalGainsTaxRate: inputs.capitalGainsTaxRate,
  });

  const evalShared = {
    purchasePrice,
    monthsOwned,
    listingAgentPercent: inputs.listingAgentPercent,
    buyerAgentPercent: inputs.buyerAgentPercent,
    sellerClosingPercent: inputs.sellerClosingPercent,
    fixedSellingCosts,
    remainingBalance,
    adjustedTaxBasis,
    taxExclusion: taxExclusionAmount,
    capitalGainsTaxRate: inputs.capitalGainsTaxRate,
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
    const yearTaxExcl = getTaxExclusion(inputs.taxStatus, monthsAtYearEnd);

    const carryingAtYearEnd = inputs.includeCarryingCosts
      ? monthlyNonPmiCarrying * monthsAtYearEnd + last.cumulativePmi
      : 0;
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
      adjustedTaxBasis,
      taxExclusion: yearTaxExcl,
      capitalGainsTaxRate: inputs.capitalGainsTaxRate,
    });

    const capitalBreakEvenAtYearEnd = solveBreakEvenSalePrice({
      targetNetRequired: clampMin(last.remainingBalance + cashCapAtYearEnd, 0),
      totalSellingPercent,
      fixedSellingCosts,
      adjustedTaxBasis,
      taxExclusion: yearTaxExcl,
      capitalGainsTaxRate: inputs.capitalGainsTaxRate,
    });

    const walkAwayAtYearEnd = solveBreakEvenSalePrice({
      targetNetRequired: last.remainingBalance,
      totalSellingPercent,
      fixedSellingCosts,
      adjustedTaxBasis,
      taxExclusion: yearTaxExcl,
      capitalGainsTaxRate: inputs.capitalGainsTaxRate,
    });

    yearlyProjection.push({
      year: y,
      monthsInYear: slice.length,
      totalPayment: slice.reduce((s, r) => s + r.scheduledPayment + r.extraPrincipal, 0),
      principalPaid: slice.reduce((s, r) => s + r.principalPayment + r.extraPrincipal, 0),
      interestPaid: slice.reduce((s, r) => s + r.interestPayment, 0),
      pmiPaid: slice.reduce((s, r) => s + r.pmiPayment, 0),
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
    totalPmiPaid,
    pmiMonthsCharged: pmiMonthsChargedAtOwned,
    totalImprovements,
    annualPropertyTax,
    totalPropertyTax,
    totalInsurance,
    totalHoa,
    annualMaintenance,
    totalMaintenance,
    totalOtherCarrying,
    totalCarryingCosts,
    activeCarryingCosts,
    rentOffsetCredit,
    totalSellingPercent,
    totalCashInvestedFull,
    totalCashInvestedCapitalOnly,
    adjustedTaxBasis,
    taxExclusionAmount,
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
  purchasePrice: 485000,
  downPaymentMode: 'percent',
  downPaymentValue: 20,
  buyerClosingMode: 'percent',
  buyerClosingValue: 3,
  interestRate: 6.5,
  loanTermYears: 30,

  monthsOwned: 36,
  extraMonthlyPrincipal: 0,
  lumpSumPrincipal: 0,
  useCustomBalanceOverride: false,
  customRemainingBalance: 373000,

  improvements: [
    { id: 'imp-1', name: 'Kitchen Counters & Appliances', category: 'Kitchen & Bath', cost: 18500 },
    { id: 'imp-2', name: 'Hardwood Refinishing', category: 'Flooring & Interior', cost: 6800 },
    { id: 'imp-3', name: 'HVAC Heat Pump Upgrade', category: 'Systems & Mechanical', cost: 9200 },
  ],

  includeCarryingCosts: true,
  propertyTaxMode: 'percent',
  propertyTaxValue: 1.15,
  annualInsurance: 1950,
  monthlyHoa: 85,
  monthlyPmi: 0,
  maintenanceMode: 'dollar',
  maintenanceValue: 200,
  monthlyOtherCarrying: 0,
  includeRentOffset: false,
  monthlyEquivalentRent: 2600,

  listingAgentPercent: 2.5,
  buyerAgentPercent: 2.5,
  sellerClosingPercent: 1.5,
  fixedSellingCosts: 4500,
  taxStatus: 'primary_married',
  capitalGainsTaxRate: 15,
  targetProfitMarginPercent: 0,
};

export const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: 'suburban',
    label: 'Suburban Home',
    summary: '$485k purchase · 6.5% · 3 yrs',
    inputs: DEFAULT_INPUTS,
  },
  {
    id: 'starter',
    label: 'Starter Condo',
    summary: '$310k purchase · 10% down · PMI & HOA',
    inputs: {
      purchasePrice: 310000,
      downPaymentMode: 'percent',
      downPaymentValue: 10,
      buyerClosingMode: 'percent',
      buyerClosingValue: 2.8,
      interestRate: 6.75,
      loanTermYears: 30,
      monthsOwned: 24,
      extraMonthlyPrincipal: 100,
      lumpSumPrincipal: 0,
      useCustomBalanceOverride: false,
      customRemainingBalance: 270000,
      improvements: [
        { id: 'st-1', name: 'Bathroom Vanity & Tile', category: 'Kitchen & Bath', cost: 7400 },
        { id: 'st-2', name: 'In-Unit Washer/Dryer Install', category: 'Systems & Mechanical', cost: 3200 },
      ],
      includeCarryingCosts: true,
      propertyTaxMode: 'percent',
      propertyTaxValue: 1.1,
      annualInsurance: 1100,
      monthlyHoa: 380,
      monthlyPmi: 145,
      maintenanceMode: 'dollar',
      maintenanceValue: 100,
      monthlyOtherCarrying: 0,
      includeRentOffset: false,
      monthlyEquivalentRent: 2150,
      listingAgentPercent: 2.5,
      buyerAgentPercent: 2.5,
      sellerClosingPercent: 1.25,
      fixedSellingCosts: 3200,
      taxStatus: 'primary_single',
      capitalGainsTaxRate: 15,
      targetProfitMarginPercent: 0,
    },
  },
  {
    id: 'renovation',
    label: 'Fixer-Upper',
    summary: '$360k purchase · $72k remodel · 18 mos',
    inputs: {
      purchasePrice: 360000,
      downPaymentMode: 'percent',
      downPaymentValue: 20,
      buyerClosingMode: 'percent',
      buyerClosingValue: 3.0,
      interestRate: 7.0,
      loanTermYears: 30,
      monthsOwned: 18,
      extraMonthlyPrincipal: 0,
      lumpSumPrincipal: 0,
      useCustomBalanceOverride: false,
      customRemainingBalance: 282000,
      improvements: [
        { id: 'fx-1', name: 'Full Kitchen Gut & Cabinets', category: 'Kitchen & Bath', cost: 34000 },
        { id: 'fx-2', name: 'Architectural Shingle Roof', category: 'Roof & Exterior', cost: 16500 },
        { id: 'fx-3', name: 'Electrical Panel & Rewire', category: 'Systems & Mechanical', cost: 9800 },
        { id: 'fx-4', name: 'Exterior Siding & Paint', category: 'Roof & Exterior', cost: 11700 },
      ],
      includeCarryingCosts: true,
      propertyTaxMode: 'percent',
      propertyTaxValue: 1.2,
      annualInsurance: 1800,
      monthlyHoa: 0,
      monthlyPmi: 0,
      maintenanceMode: 'dollar',
      maintenanceValue: 150,
      monthlyOtherCarrying: 120,
      includeRentOffset: false,
      monthlyEquivalentRent: 2300,
      listingAgentPercent: 2.5,
      buyerAgentPercent: 2.5,
      sellerClosingPercent: 1.5,
      fixedSellingCosts: 6500,
      taxStatus: 'primary_single',
      capitalGainsTaxRate: 22,
      targetProfitMarginPercent: 15,
    },
  },
  {
    id: 'investment',
    label: 'Investment Property',
    summary: '$620k purchase · 25% down · 5 yrs · Cap Gains',
    inputs: {
      purchasePrice: 620000,
      downPaymentMode: 'percent',
      downPaymentValue: 25,
      buyerClosingMode: 'percent',
      buyerClosingValue: 3.25,
      interestRate: 6.9,
      loanTermYears: 30,
      monthsOwned: 60,
      extraMonthlyPrincipal: 250,
      lumpSumPrincipal: 10000,
      useCustomBalanceOverride: false,
      customRemainingBalance: 410000,
      improvements: [
        { id: 'inv-1', name: 'ADU Garage Conversion', category: 'Addition & Structural', cost: 48000 },
        { id: 'inv-2', name: 'Driveway & Perimeter Fence', category: 'Landscaping & Outdoor', cost: 12500 },
      ],
      includeCarryingCosts: true,
      propertyTaxMode: 'percent',
      propertyTaxValue: 1.25,
      annualInsurance: 2600,
      monthlyHoa: 0,
      monthlyPmi: 0,
      maintenanceMode: 'percent',
      maintenanceValue: 1.0,
      monthlyOtherCarrying: 0,
      includeRentOffset: true,
      monthlyEquivalentRent: 3400,
      listingAgentPercent: 2.5,
      buyerAgentPercent: 2.5,
      sellerClosingPercent: 1.75,
      fixedSellingCosts: 7500,
      taxStatus: 'investment',
      capitalGainsTaxRate: 15,
      targetProfitMarginPercent: 10,
    },
  },
];

export const formatCurrency = (value: number, showSign = false): string => {
  const safe = Number.isFinite(value) ? value : 0;
  const absFormatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(Math.abs(Math.round(safe)));

  if (Math.round(safe) === 0) return '$0';
  if (safe < 0) return `-${absFormatted}`;
  return showSign ? `+${absFormatted}` : absFormatted;
};

export const formatCurrencyExact = (value: number): string => {
  const safe = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
};

export const formatPercent = (value: number, decimals = 1, showSign = false): string => {
  const safe = Number.isFinite(value) ? value : 0;
  const formatted = `${Math.abs(safe).toFixed(decimals)}%`;
  if (Math.abs(safe) < 0.005) return `0.${'0'.repeat(decimals)}%`;
  if (safe < 0) return `-${formatted}`;
  return showSign ? `+${formatted}` : formatted;
};

export const formatMonthsAsDuration = (months: number): string => {
  const m = Math.max(0, Math.round(months));
  const years = Math.floor(m / 12);
  const rem = m % 12;
  if (years === 0) return `${rem} ${rem === 1 ? 'month' : 'months'}`;
  if (rem === 0) return `${years} ${years === 1 ? 'year' : 'years'}`;
  return `${years}y ${rem}m`;
};

export function generateCsvReport(inputs: CalculatorInputs, metrics: BreakEvenMetrics): string {
  const rows: (string | number)[][] = [
    ['ClearBasis Home Sale Break-Even Summary'],
    ['Generated', new Date().toISOString().slice(0, 10)],
    [],
    ['KEY SALE PRICE THRESHOLDS', 'Sale Price ($)', 'Appreciation vs Purchase (%)'],
    ...(metrics.targetProfitMarginPercent > 0
      ? [
          [
            `Target Sale Price (+${metrics.targetProfitMarginPercent.toFixed(1)}% Profit Margin)`,
            Math.round(metrics.targetSalePrice),
            metrics.targetSaleDetails.appreciationPercent.toFixed(2) + '%',
          ],
          ['Target Net Profit ($)', Math.round(metrics.targetProfitDollar), ''],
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
    ['PURCHASE & MORTGAGE SUMMARY', 'Amount ($)'],
    ['Original Purchase Price', Math.round(metrics.purchasePrice)],
    ['Down Payment', Math.round(metrics.downPaymentDollar)],
    ['Original Loan Amount', Math.round(metrics.loanAmount)],
    ['Interest Rate (APR %)', inputs.interestRate + '%'],
    ['Loan Term (Years)', inputs.loanTermYears],
    ['Monthly P&I Payment', Math.round(metrics.monthlyPI)],
    ['Payments Made (Months)', inputs.monthsOwned],
    ['Total P&I Paid', Math.round(metrics.totalPIPaid)],
    ['Principal Paid', Math.round(metrics.totalPrincipalPaid)],
    ['Mortgage Interest Paid', Math.round(metrics.totalInterestPaid)],
    ['Remaining Mortgage Balance', Math.round(metrics.remainingBalance)],
    ['Buyer Closing Costs', Math.round(metrics.buyerClosingDollar)],
    [],
    ['CAPITAL IMPROVEMENTS', 'Category', 'Cost ($)'],
    ...inputs.improvements.map((i) => [i.name, i.category, Math.round(i.cost)]),
    ['Total Capital Improvements', '', Math.round(metrics.totalImprovements)],
    [],
    ['ONGOING OWNERSHIP COSTS', 'Amount ($)', inputs.includeCarryingCosts ? 'Included' : 'Excluded'],
    ['Property Taxes Paid', Math.round(metrics.totalPropertyTax), ''],
    ['Homeowners Insurance Paid', Math.round(metrics.totalInsurance), ''],
    ['HOA Fees Paid', Math.round(metrics.totalHoa), ''],
    ['PMI Paid', Math.round(metrics.totalPmiPaid), ''],
    ['Maintenance & Repairs', Math.round(metrics.totalMaintenance), ''],
    ['Other Carrying Costs', Math.round(metrics.totalOtherCarrying), ''],
    ['Total Ongoing Ownership Costs', Math.round(metrics.totalCarryingCosts), ''],
    ['Rent Offset Credit Applied', Math.round(metrics.rentOffsetCredit), ''],
    [],
    ['SELLING COSTS AT FULL BREAK-EVEN', 'Amount ($)'],
    [
      `Agent Commissions (${(inputs.listingAgentPercent + inputs.buyerAgentPercent).toFixed(2)}%)`,
      Math.round(metrics.fullBreakEvenDetails.agentCommissionCost),
    ],
    [
      `Seller Closing & Transfer (${inputs.sellerClosingPercent.toFixed(2)}%)`,
      Math.round(metrics.fullBreakEvenDetails.sellerClosingPercentCost),
    ],
    ['Fixed Selling Costs', Math.round(inputs.fixedSellingCosts)],
    ['Estimated Capital Gains Tax', Math.round(metrics.fullBreakEvenDetails.estimatedCapitalGainsTax)],
    ['Total Cash Invested Out-of-Pocket', Math.round(metrics.totalCashInvestedFull)],
  ];

  return rows
    .map((r) =>
      r
        .map((cell) => {
          const str = String(cell);
          return str.includes(',') || str.includes('"') ? `"${str.replace(/"/g, '""')}"` : str;
        })
        .join(',')
    )
    .join('\n');
}

export function generateAmortizationCsv(inputs: CalculatorInputs, metrics: BreakEvenMetrics): string {
  const rows: (string | number)[][] = [
    ['ClearBasis Mortgage Amortization Schedule'],
    ['Original Loan Amount', Math.round(metrics.loanAmount)],
    ['Interest Rate (APR %)', inputs.interestRate + '%'],
    ['Loan Term (Years)', inputs.loanTermYears],
    ['Months Owned', inputs.monthsOwned],
    ['Accumulated Interest Over Ownership', Math.round(metrics.totalInterestPaid)],
    [],
    [
      'Month',
      'Year',
      'Scheduled Payment ($)',
      'Principal ($)',
      'Extra Principal ($)',
      'Interest ($)',
      'PMI ($)',
      'Cumulative Principal ($)',
      'Accumulated Interest ($)',
      'Remaining Balance ($)',
    ],
    ...metrics.monthlySchedule.map((m) => [
      m.month,
      m.year,
      m.scheduledPayment.toFixed(2),
      m.principalPayment.toFixed(2),
      m.extraPrincipal.toFixed(2),
      m.interestPayment.toFixed(2),
      m.pmiPayment.toFixed(2),
      m.cumulativePrincipal.toFixed(2),
      m.cumulativeInterest.toFixed(2),
      m.remainingBalance.toFixed(2),
    ]),
  ];

  return rows.map((r) => r.join(',')).join('\n');
}

