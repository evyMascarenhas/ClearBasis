export type Locale = 'en' | 'fr';

export type InputMode = 'percent' | 'dollar';

export type ImprovementCategory =
  | 'kitchen_bath'
  | 'roof_exterior'
  | 'systems_mechanical'
  | 'flooring_interior'
  | 'addition_structural'
  | 'landscaping_outdoor'
  | 'other';

export interface ImprovementItem {
  id: string;
  name: string;
  category: ImprovementCategory;
  cost: number;
}

export type TaxFilingStatus = 'principal_residence' | 'investment';

export interface CalculatorInputs {
  // 1. Purchase & Financing (Canadian Mortgage Rules)
  purchasePrice: number;
  downPaymentMode: InputMode;
  downPaymentValue: number; // % if percent, $ if dollar
  includeCmhcInsurance: boolean; // Auto CMHC default insurance added to mortgage when < 20% down
  buyerClosingMode: InputMode;
  buyerClosingValue: number; // % if percent, $ if dollar (Land transfer / Welcome tax, notary/legal)
  interestRate: number; // Annual nominal % compounded semi-annually (Canadian standard)
  loanTermYears: number; // Amortization period in years (e.g. 25)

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
  propertyTaxValue: number; // Municipal + school property taxes
  annualInsurance: number;
  monthlyCondoFees: number; // Condo / strata fees
  maintenanceMode: InputMode; // % of purchase price per year OR monthly $
  maintenanceValue: number;
  monthlyOtherCarrying: number;
  includeRentOffset: boolean;
  monthlyEquivalentRent: number;

  // 5. Selling Costs & CRA Capital Gains
  listingAgentPercent: number;
  buyerAgentPercent: number;
  sellerClosingPercent: number; // Sales tax on commission (GST/HST/QST) & other % fees
  fixedSellingCosts: number; // Legal/notary, mortgage discharge/penalty, staging, moving
  taxStatus: TaxFilingStatus;
  marginalTaxRate: number; // Combined federal + provincial marginal tax rate % (50% CRA inclusion applied)
  targetProfitMarginPercent: number; // % of total cash invested (0 = break-even)
}

export interface AmortizationMonth {
  month: number;
  year: number;
  scheduledPayment: number;
  principalPayment: number;
  interestPayment: number;
  extraPrincipal: number;
  remainingBalance: number;
  cumulativePrincipal: number;
  cumulativeInterest: number;
}

export interface AmortizationYearRow {
  year: number;
  monthsInYear: number;
  totalPayment: number;
  principalPaid: number;
  interestPaid: number;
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
  adjustedCostBase: number;
  capitalGainBeforeInclusion: number;
  taxableCapitalGain: number; // 50% CRA inclusion (0 for principal residence)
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
  baseLoanAmount: number;
  cmhcRatePercent: number;
  cmhcInsuranceAmount: number;
  loanAmount: number; // baseLoanAmount + cmhcInsuranceAmount
  buyerClosingDollar: number;
  monthlyPI: number;
  totalLoanMonths: number;
  actualPaymentsMade: number;

  // Mortgage totals over ownership period
  totalPIPaid: number;
  totalPrincipalPaid: number;
  totalInterestPaid: number;
  interestShareOfPIPercent: number;
  interestImpactOnSalePrice: number;
  remainingBalance: number;

  // Improvements
  totalImprovements: number;

  // Ongoing ownership costs over ownership period
  annualPropertyTax: number;
  totalPropertyTax: number;
  totalInsurance: number;
  totalCondoFees: number;
  annualMaintenance: number;
  totalMaintenance: number;
  totalOtherCarrying: number;
  totalCarryingCosts: number;
  activeCarryingCosts: number; // 0 if includeCarryingCosts is false
  rentOffsetCredit: number; // 0 if includeRentOffset is false

  // Selling percentage rate
  totalSellingPercent: number;

  // Cash invested out of pocket (what seller already spent before closing)
  totalCashInvestedFull: number; // Down + BuyClosing + P&I Paid + Improvements + ActiveCarrying
  totalCashInvestedCapitalOnly: number; // Down + BuyClosing + P&I Paid + Improvements

  // CRA Tax parameters
  adjustedCostBase: number; // PurchasePrice + BuyerClosing + Improvements
  effectiveCapitalGainsTaxRate: number; // 0% if principal residence, else marginalTaxRate * 0.5
  isPrincipalResidenceExempt: boolean;

  // Target Profit Margin results
  targetProfitMarginPercent: number;
  targetProfitDollar: number;
  targetSalePrice: number;
  targetSaleDetails: SaleSimulationResult;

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
  label: Record<Locale, string>;
  summary: Record<Locale, string>;
  inputs: CalculatorInputs;
  improvementNames: Record<Locale, Record<string, string>>;
}

export type PropertyType = 'single_family' | 'condo_townhome' | 'multi_family' | 'other';

export interface PropertyProfile {
  address: string;
  propertyType: PropertyType;
  bedrooms: number;
  bathrooms: number;
  sqft: number;
  manualRealisticPrice: number | null;
}

export interface ComparableListing {
  address: string;
  price: number;
  status: 'Sold' | 'Active' | 'Pending' | 'Estimated';
  beds: number | null;
  baths: number | null;
  sqft: number | null;
  pricePerSqft: number | null;
  distanceOrArea: string;
  dateLabel: string;
  notes: string;
  sourceUrl?: string;
}

export interface MarketCompsReport {
  normalizedArea: string;
  estimatedLow: number;
  estimatedMedian: number;
  estimatedHigh: number;
  medianPricePerSqft: number | null;
  marketCondition: 'Seller Market' | 'Balanced Market' | 'Buyer Market' | 'Mixed';
  confidence: 'High' | 'Moderate' | 'Limited Data';
  summary: string;
  pricingAdvice: string;
  comparables: ComparableListing[];
  sources: { title: string; uri: string }[];
  searchedAt: string;
}

export type ActiveView =
  | 'calculator'
  | 'documents'
  | 'ynab'
  | 'market'
  | 'breakdown'
  | 'amortization'
  | 'scenarios'
  | 'settings';

export type ExtractedFieldKey =
  | 'purchasePrice'
  | 'downPaymentDollar'
  | 'buyerClosingDollar'
  | 'interestRate'
  | 'loanTermYears'
  | 'monthsOwned'
  | 'remainingBalance'
  | 'annualPropertyTax'
  | 'annualInsurance'
  | 'monthlyCondoFees'
  | 'fixedSellingCosts'
  | 'propertyAddress'
  | 'bedrooms'
  | 'bathrooms'
  | 'sqft';

export type ExtractionConfidence = 'High' | 'Medium' | 'Low';
export type FieldApplyMode = 'replace' | 'add';

export interface ExtractedFieldItem {
  fieldKey: ExtractedFieldKey;
  value: number | string;
  sourceFile: string;
  evidence: string;
  confidence: ExtractionConfidence;
  applyMode?: FieldApplyMode;
}

export interface ExtractedImprovementItem {
  id: string;
  name: string;
  category: ImprovementCategory;
  cost: number;
  sourceFile: string;
  evidence: string;
  confidence: ExtractionConfidence;
}

export interface DocumentParseResult {
  summary: string;
  fileNames: string[];
  extractedFields: ExtractedFieldItem[];
  extractedImprovements: ExtractedImprovementItem[];
  warnings: string[];
  parsedAt: string;
  extractionSummary?: import('../../shared/domain/extractionTemplate').ExtractionPipelineSummary;
}

export interface ParsedDocumentRecord {
  id: string;
  ownerId: string;
  fileNames: string[];
  documentSummary: string;
  locale: Locale;
  extractedFields: ExtractedFieldItem[];
  extractedImprovements: ExtractedImprovementItem[];
  appliedFieldCount: number;
  appliedImprovementCount: number;
  status: 'pending_review' | 'applied' | 'archived';
  createdAtIso: string;
  updatedAtIso: string;
}

export interface WorkspaceSnapshotRecord {
  id: string;
  ownerId: string;
  title: string;
  address: string;
  locale: Locale;
  inputs: CalculatorInputs;
  propertyProfile: PropertyProfile;
  fullBreakEvenPrice: number;
  targetSalePrice: number;
  createdAtIso: string;
  updatedAtIso: string;
}

// --- YNAB Connector Types ---

export type YnabTargetKey =
  | 'ignore'
  | 'annualPropertyTax'
  | 'annualInsurance'
  | 'monthlyCondoFees'
  | 'monthlyMaintenance'
  | 'monthlyOtherCarrying'
  | 'mortgagePayment'
  | 'extraMonthlyPrincipal'
  | 'lumpSumPrincipal'
  | 'buyerClosingDollar'
  | 'fixedSellingCosts'
  | 'improvement';

export type YnabPreviewFieldKey =
  | 'annualPropertyTax'
  | 'annualInsurance'
  | 'monthlyCondoFees'
  | 'monthlyMaintenance'
  | 'monthlyOtherCarrying'
  | 'monthsOwned'
  | 'extraMonthlyPrincipal'
  | 'lumpSumPrincipal'
  | 'buyerClosingDollar'
  | 'fixedSellingCosts'
  | 'remainingBalance'
  | 'interestRate';

export interface YnabCategoryMappingEntry {
  target: YnabTargetKey;
  improvementCategory?: ImprovementCategory;
}

export type YnabCategoryMappingMap = Record<string, YnabCategoryMappingEntry>;

export interface YnabBudgetSummary {
  id: string;
  name: string;
  lastModifiedOn: string;
  currencyCode: string;
}

export interface YnabCategoryItem {
  id: string;
  groupId: string;
  groupName: string;
  name: string;
  hidden: boolean;
  budgeted: number;
  activity: number;
  balance: number;
}

export interface YnabAccountItem {
  id: string;
  name: string;
  type: string;
  closed: boolean;
  balance: number;
  debtInterestRate: number | null;
}

export interface YnabMappedFieldPreview {
  fieldKey: YnabPreviewFieldKey;
  value: number;
  rawTotal: number;
  transactionCount: number;
  activeMonths: number;
  annualized: boolean;
  categoryNames: string[];
  note: string;
}

export interface YnabMappedImprovementPreview {
  id: string;
  name: string;
  category: ImprovementCategory;
  cost: number;
  transactionCount: number;
  sourceCategoryName: string;
  dateLabel: string;
}

export interface YnabMortgageSummary {
  totalPaid: number;
  averageMonthly: number;
  distinctMonths: number;
  transactionCount: number;
  categoryNames: string[];
}

export interface YnabSyncPreviewResult {
  budgetId: string;
  budgetName: string;
  sinceDate: string;
  untilDate: string;
  windowMonths: number;
  totalTransactionsScanned: number;
  mappedFields: YnabMappedFieldPreview[];
  mappedImprovements: YnabMappedImprovementPreview[];
  mortgageSummary: YnabMortgageSummary | null;
  generatedAt: string;
}


