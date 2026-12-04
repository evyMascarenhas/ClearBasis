export type InputMode = 'percent' | 'dollar';

export type ImprovementCategory =
  | 'Kitchen & Bath'
  | 'Roof & Exterior'
  | 'Systems & Mechanical'
  | 'Flooring & Interior'
  | 'Addition & Structural'
  | 'Landscaping & Outdoor'
  | 'Other';

export interface ImprovementItem {
  id: string;
  name: string;
  category: ImprovementCategory;
  cost: number;
}

export type TaxFilingStatus = 'primary_single' | 'primary_married' | 'investment';

export interface CalculatorInputs {
  // 1. Purchase & Financing
  purchasePrice: number;
  downPaymentMode: InputMode;
  downPaymentValue: number; // % if percent, $ if dollar
  buyerClosingMode: InputMode;
  buyerClosingValue: number; // % if percent, $ if dollar
  interestRate: number; // Annual % (e.g. 6.5)
  loanTermYears: number; // e.g. 30

  // 2. Payments Made & Loan Status
  monthsOwned: number; // Total monthly payments made
  extraMonthlyPrincipal: number;
  lumpSumPrincipal: number;
  useCustomBalanceOverride: boolean;
  customRemainingBalance: number;

  // 3. Home Improvements
  improvements: ImprovementItem[];

  // 4. Ongoing Ownership / Carrying Costs
  includeCarryingCosts: boolean;
  propertyTaxMode: InputMode; // % of purchase price per year OR annual $
  propertyTaxValue: number;
  annualInsurance: number;
  monthlyHoa: number;
  monthlyPmi: number;
  maintenanceMode: InputMode; // % of purchase price per year OR monthly $
  maintenanceValue: number;
  monthlyOtherCarrying: number;
  includeRentOffset: boolean;
  monthlyEquivalentRent: number;

  // 5. Selling Costs & Taxes
  listingAgentPercent: number;
  buyerAgentPercent: number;
  sellerClosingPercent: number; // Transfer tax, title insurance, recording
  fixedSellingCosts: number; // Staging, pre-sale repairs, attorney, moving, concessions
  taxStatus: TaxFilingStatus;
  capitalGainsTaxRate: number; // % (e.g. 15 or 20)
}

export interface AmortizationMonth {
  month: number;
  year: number;
  scheduledPayment: number;
  principalPayment: number;
  interestPayment: number;
  extraPrincipal: number;
  pmiPayment: number;
  remainingBalance: number;
  cumulativePrincipal: number;
  cumulativeInterest: number;
  cumulativePmi: number;
}

export interface AmortizationYearRow {
  year: number;
  monthsInYear: number;
  totalPayment: number;
  principalPaid: number;
  interestPaid: number;
  pmiPaid: number;
  endingBalance: number;
  cumulativePrincipal: number;
  cumulativeInterest: number;
  breakEvenAtYearEnd: number;
  capitalBreakEvenAtYearEnd: number;
  walkAwayAtYearEnd: number;
}

export interface SaleSimulationResult {
  salePrice: number;
  agentCommissionCost: number;
  sellerClosingPercentCost: number;
  fixedSellingCosts: number;
  totalSellingCosts: number;
  mortgagePayoff: number;
  netProceedsBeforeTax: number;
  adjustedTaxBasis: number;
  taxExclusionApplied: number;
  taxableCapitalGain: number;
  estimatedCapitalGainsTax: number;
  cashAtClosingAfterTax: number;
  totalCashOutOfPocket: number;
  rentOffsetCredit: number;
  netProfitLoss: number;
  roiPercent: number;
  appreciationDollar: number;
  appreciationPercent: number;
  annualizedAppreciationPercent: number;
}

export interface BreakEvenMetrics {
  // Purchase & loan fundamentals
  purchasePrice: number;
  downPaymentDollar: number;
  downPaymentPercent: number;
  loanAmount: number;
  buyerClosingDollar: number;
  monthlyPI: number;
  totalLoanMonths: number;
  actualPaymentsMade: number;

  // Mortgage totals over ownership period
  totalPIPaid: number;
  totalPrincipalPaid: number;
  totalInterestPaid: number;
  remainingBalance: number;
  totalPmiPaid: number;
  pmiMonthsCharged: number;

  // Improvements
  totalImprovements: number;

  // Ongoing ownership costs over ownership period
  annualPropertyTax: number;
  totalPropertyTax: number;
  totalInsurance: number;
  totalHoa: number;
  annualMaintenance: number;
  totalMaintenance: number;
  totalOtherCarrying: number;
  totalCarryingCosts: number; // Includes PMI + tax + insurance + HOA + maintenance + other
  activeCarryingCosts: number; // 0 if includeCarryingCosts is false
  rentOffsetCredit: number; // 0 if includeRentOffset is false

  // Selling percentage rate
  totalSellingPercent: number;

  // Cash invested out of pocket (what seller already spent before closing)
  totalCashInvestedFull: number; // Down + BuyClosing + P&I Paid + Improvements + ActiveCarrying
  totalCashInvestedCapitalOnly: number; // Down + BuyClosing + P&I Paid + Improvements

  // Tax parameters
  adjustedTaxBasis: number; // PurchasePrice + BuyerClosing + Improvements
  taxExclusionAmount: number; // $250k / $500k if primary >= 24 mos, else 0

  // Key Break-Even Thresholds
  fullBreakEvenPrice: number;
  fullBreakEvenDetails: SaleSimulationResult;
  capitalBreakEvenPrice: number;
  capitalBreakEvenDetails: SaleSimulationResult;
  walkAwayPrice: number;
  walkAwayDetails: SaleSimulationResult;

  // Schedule
  monthlySchedule: AmortizationMonth[];
  yearlyProjection: AmortizationYearRow[];
}

export interface PresetScenario {
  id: string;
  label: string;
  summary: string;
  inputs: CalculatorInputs;
}

export type ActiveView = 'calculator' | 'breakdown' | 'amortization' | 'scenarios';
