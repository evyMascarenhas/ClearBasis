import {
  ExtractedFieldKey,
  ExtractionConfidence,
  ImprovementCategory,
  Locale,
  PropertyType,
  YnabPreviewFieldKey,
  YnabTargetKey,
} from '../types/calculator';

export interface TranslationStrings {
  meta: {
    pageTitle: string;
  };
  nav: {
    calculator: string;
    documents: string;
    ynab: string;
    market: string;
    breakdown: string;
    amortization: string;
    scenarios: string;
    exportCsv: string;
    signIn: string;
    signingIn: string;
    signOut: string;
    accountMenuAria: string;
    savedCalculations: string;
    noSavedYet: string;
    openCloudVault: string;
    save: string;
    saving: string;
    saved: string;
    saveTitleSignedIn: string;
    saveTitleSignedOut: string;
    primaryNavAria: string;
    mobileNavAria: string;
    switchLanguageAria: string;
  };
  quotaBanner: {
    prefix: string;
    linkLabel: string;
    suffix: string;
  };
  footer: {
    disclaimer: string;
    poweredByMaps: string;
    terms: string;
    privacy: string;
    accountingProof: string;
    downloadCsv: string;
  };
  app: {
    title: string;
    subtitle: string;
    presetsAria: string;
    reset: string;
    totalCashInvested: string;
    cashInvestedBreakdownWithCarrying: string;
    cashInvestedBreakdownNoCarrying: string;
    remainingPayoff: string;
    principalPaidDown: string;
    accumulatedInterest: string;
    ofMortgagePayments: string;
    targetNetProfit: string;
    sellingCostsAtBreakEven: string;
    marginOnTotalInvestment: string;
    fixedShort: string;
    addressValidationError: string;
    marketGenericError: string;
    marketRequestFailed: string;
    confirmPresetTitle: string;
    confirmPresetBody: string;
    confirmPresetWarning: string;
    confirmResetTitle: string;
    confirmResetBody: string;
    confirmCancel: string;
    confirmReplaceBtn: string;
    confirmResetBtn: string;
    autoSaveCloudActive: string;
    autoSaveLocalNote: string;
  };
  categories: Record<ImprovementCategory, string>;
  propertyTypes: Record<PropertyType, string>;
  marketStatus: Record<'Sold' | 'Active' | 'Pending' | 'Estimated', string>;
  marketConditions: Record<'Seller Market' | 'Balanced Market' | 'Buyer Market' | 'Mixed', string>;
  confidenceLevels: Record<'High' | 'Moderate' | 'Limited Data', string>;
  form: {
    collapseSection: string;
    expandSection: string;
    unitAria: string;
    // Section 01
    sec1Title: string;
    sec1Subtitle: string;
    sec1Summary: string;
    purchasePrice: string;
    purchasePriceHelper: string;
    downPayment: string;
    downCashLoan: string;
    downPctLoan: string;
    cmhcToggleLabel: string;
    cmhcAppliedNote: string;
    cmhcNotRequired: string;
    cmhcOverCap: string;
    interestRate: string;
    monthlyPIHelper: string;
    cashPurchaseHelper: string;
    amortizationPeriod: string;
    yearsSuffix: string;
    yearShort: string;
    totalScheduledPayments: string;
    buyerClosingCosts: string;
    buyerClosingHelperPct: string;
    buyerClosingHelperDollar: string;
    // Section 02
    sec2Title: string;
    sec2Subtitle: string;
    sec2Summary: string;
    paymentsMadeLabel: string;
    monthsSliderAria: string;
    monthsSuffix: string;
    moShort: string;
    yrsShort: string;
    extraMonthlyPrincipal: string;
    extraMonthlyHelper: string;
    perMonth: string;
    perYear: string;
    lumpSumPrincipal: string;
    lumpSumHelper: string;
    overrideBalanceLabel: string;
    currentPayoffBalance: string;
    currentPayoffHelper: string;
    monthlyPI: string;
    principalPaid: string;
    accumulatedInterest: string;
    remainingBalance: string;
    interestShareLabel: string;
    interestWord: string;
    principalWord: string;
    addsToBreakEvenPre: string;
    addsToBreakEvenPost: string;
    interestSplitAria: string;
    hideSchedule: string;
    generateSchedule: string;
    fullChartView: string;
    scheduleCsv: string;
    accumInterestThrough: string;
    scheduleScopeAria: string;
    ownershipScope: string;
    fullLoanYearly: string;
    colMo: string;
    colYear: string;
    colPayment: string;
    colPrincipal: string;
    colInterest: string;
    colAccumInterest: string;
    colBalance: string;
    colEndBalance: string;
    yrPrefix: string;
    emptyOwnershipMsg: string;
    // Section 03
    sec3Title: string;
    sec3Subtitle: string;
    sec3Summary: string;
    // Section 04
    sec4Title: string;
    sec4Subtitle: string;
    sec4SummaryIncluded: string;
    sec4SummaryExcluded: string;
    includeCarryingLabel: string;
    overDuration: string;
    propertyTaxLabel: string;
    propertyTaxHelper: string;
    insuranceLabel: string;
    paidOverOwnership: string;
    condoFeesLabel: string;
    maintenanceLabel: string;
    maintenanceHelper: string;
    otherCarryingLabel: string;
    otherCarryingHelper: string;
    rentOffsetLabel: string;
    rentOffsetFieldLabel: string;
    rentOffsetHelper: string;
    rentOffsetNote: string;
    // Section 05
    sec5Title: string;
    sec5Subtitle: string;
    sec5SummaryProfit: string;
    sec5SummaryFees: string;
    targetProfitMarginLabel: string;
    targetProfitAddsPre: string;
    targetProfitAddsMid: string;
    targetProfitAddsPost: string;
    targetProfitZeroHint: string;
    listingAgentLabel: string;
    buyerAgentLabel: string;
    atTargetPrice: string;
    atBreakEven: string;
    sellerClosingPctLabel: string;
    totalPctFees: string;
    fixedSellingLabel: string;
    fixedSellingHelper: string;
    taxStatusLabel: string;
    taxStatusAria: string;
    taxPrincipalResidence: string;
    taxInvestmentProperty: string;
    marginalTaxRateLabel: string;
    marginalTaxRateHelper: string;
    craAcbLabel: string;
    craExemptActive: string;
    craFlippingWarning: string;
    craInclusionSummary: string;
  };
  improvements: {
    intro: string;
    colDescription: string;
    colCategory: string;
    colCost: string;
    nameAria: string;
    namePlaceholder: string;
    categoryAria: string;
    costAria: string;
    removeAria: string;
    totalLabel: string;
    itemSingular: string;
    itemPlural: string;
    emptyTitle: string;
    emptyHint: string;
    addLabel: string;
    addPlaceholder: string;
    addCategoryLabel: string;
    addCostLabel: string;
    addButton: string;
    quickAddLabel: string;
    quickTemplates: {
      roof: string;
      bath: string;
      windows: string;
      deck: string;
      heatPump: string;
    };
  };
  sidebar: {
    targetSalePriceHeader: string;
    minBreakEvenHeader: string;
    ownedSuffix: string;
    abovePurchase: string;
    perYearNeeded: string;
    targetNetProfitLabel: string;
    zeroBreakEvenLabel: string;
    targetProfitMargin: string;
    profitOnInvested: string;
    onTotalCashInvestment: string;
    compositionAria: string;
    segPurchase: string;
    segInterest: string;
    segImprovements: string;
    segCarrying: string;
    segClosing: string;
    segTax: string;
    segProfit: string;
    rentCreditIncluded: string;
    thresholdsHeading: string;
    targetPriceRow: string;
    totalInvPlusProfit: string;
    fullBreakEvenRow: string;
    recoversEveryDollar: string;
    carryingExcludedTag: string;
    capitalBreakEvenRow: string;
    capitalBreakEvenSub: string;
    walkAwayRow: string;
    walkAwaySub: string;
    compareHeading: string;
    viewComps: string;
    fullLookup: string;
    manualCmaEstimate: string;
    belowMarket: string;
    upperRange: string;
    aboveMarket: string;
    testRealisticInSim: string;
    changeAddress: string;
    quickLookupHint: string;
    addressAria: string;
    addressPlaceholderCompact: string;
    compareBtn: string;
    testSalePrice: string;
    breakEvenShort: string;
    targetShort: string;
    simSliderAria: string;
    cashAtClosing: string;
    totalCashInvested: string;
    estCapGainsTax: string;
    netProfit: string;
    netLoss: string;
    breakEvenOutcome: string;
    roiLabel: string;
    costProofLink: string;
    amortizationLink: string;
  };
  autocomplete: {
    unavailable: string;
    retry: string;
    poweredByGoogle: string;
  };
  market: {
    backToCalc: string;
    title: string;
    subtitlePre: string;
    targetLabelProfit: string;
    targetLabelBreakEven: string;
    breakEvenShort: string;
    targetShort: string;
    addressLabel: string;
    addressPlaceholder: string;
    searching: string;
    searchBtn: string;
    propertyType: string;
    bedrooms: string;
    bathrooms: string;
    livingArea: string;
    manualOverride: string;
    clear: string;
    optional: string;
    errorTitle: string;
    tryAgain: string;
    emptyTitle: string;
    emptyBodyPre: string;
    emptyBodyPost: string;
    manualEstimateTitle: string;
    realisticValueTitle: string;
    rangeLabel: string;
    perSqftUnit: string;
    usingManualCma: string;
    vsRealisticValue: string;
    posBelowMarket: string;
    posAchievable: string;
    posUpperRange: string;
    posAboveMarket: string;
    posAligned: string;
    targetCompareText: string;
    aboveWord: string;
    belowWord: string;
    outcomeHeading: string;
    estNetProfit: string;
    estNetLoss: string;
    exactBreakEven: string;
    atClosing: string;
    loadInSimulator: string;
    priceBandHeading: string;
    marketBand: string;
    breakEvenLegend: string;
    targetLegend: string;
    realisticMedian: string;
    compsHeading: string;
    compsSub: string;
    compsCountConfidence: string;
    colProperty: string;
    colStatus: string;
    colSpecs: string;
    colPrice: string;
    colPricePerSqft: string;
    colVsTarget: string;
    bdShort: string;
    baShort: string;
    sfShort: string;
    noStreetListings: string;
    localContextHeading: string;
    pricingTakeawayHeading: string;
    sourcesHeading: string;
  };
  breakdown: {
    backToCalc: string;
    title: string;
    subtitleProfit: string;
    subtitleBreakEven: string;
    perspectiveAria: string;
    cashflowTab: string;
    economicTab: string;
    part1Title: string;
    part1Sub: string;
    downPaymentRow: string;
    buyerClosingRow: string;
    mortgagePaymentsRow: string;
    improvementsRow: string;
    propertyTaxesRow: string;
    insuranceRow: string;
    condoFeesRow: string;
    maintenanceRow: string;
    lessRentOffset: string;
    netCashTarget: string;
    part2TitleTarget: string;
    part2TitleBreakEven: string;
    part2Sub: string;
    targetSalePriceRow: string;
    grossBreakEvenRow: string;
    agentCommissionsRow: string;
    sellerClosingRow: string;
    fixedSellingRow: string;
    mortgagePayoffRow: string;
    estCapGainsTaxRow: string;
    cashAtClosingRow: string;
    netProofRow: string;
    econTitle: string;
    econSub: string;
    origPurchaseRow: string;
    cmhcFinancedRow: string;
    plusBuyerClosing: string;
    plusSunkInterest: string;
    plusImprovements: string;
    plusCarrying: string;
    includedWord: string;
    excludedWord: string;
    plusSellingFees: string;
    plusTaxGrossUp: string;
    minusRentOffset: string;
    plusTargetProfit: string;
    finalTargetPrice: string;
    minBreakEvenPrice: string;
    shareHeading: string;
    shareOriginalPurchase: string;
    sharePurchaseSub: string;
    shareInterest: string;
    shareInterestSub: string;
    shareImprovements: string;
    shareUpgradesSingular: string;
    shareUpgradesPlural: string;
    shareCarrying: string;
    shareCarryingSubInc: string;
    shareCarryingSubExc: string;
    shareBuyerClosing: string;
    shareBuyerClosingSub: string;
    shareSelling: string;
    shareSellingSub: string;
    shareTax: string;
    shareTaxSub: string;
    shareProfit: string;
    shareProfitSub: string;
    craHeading: string;
    craIntro: string;
    craPurchaseClosing: string;
    craImprovementsAdded: string;
    craAcbTotal: string;
    craStatusRow: string;
    craExemptStatus: string;
    craInclusionStatus: string;
    craTaxableGainRow: string;
  };
  amortization: {
    backToCalc: string;
    title: string;
    subtitle: string;
    downloadCsv: string;
    accumInterestPaid: string;
    ofPIPaid: string;
    cumPrincipalPaid: string;
    ofLoanAmount: string;
    remainingBalance: string;
    afterPayments: string;
    interestImpact: string;
    interestImpactSub: string;
    chartTitle: string;
    chartSub: string;
    legendFull: string;
    legendCapital: string;
    legendBalance: string;
    yearLabel: string;
    loanBalanceLabel: string;
    cumInterestLabel: string;
    chartIdleHint: string;
    chartAria: string;
    tableTitle: string;
    filterYearAria: string;
    granularityAria: string;
    tabOwnership: string;
    tabYearly: string;
    tabMonthly: string;
    colYear: string;
    colPrincipalPaid: string;
    colInterestPaid: string;
    colAccumInterest: string;
    colEndingBalance: string;
    colFullBreakEven: string;
    currentTag: string;
    colMonth: string;
    colScheduledPI: string;
    colPrincipal: string;
    colExtraPrincipal: string;
    colInterest: string;
    monthLabel: string;
    selectedTag: string;
    emptyOwnership: string;
  };
  scenarios: {
    backToCalc: string;
    title: string;
    subtitle: string;
    matrix1Title: string;
    matrix1Sub: string;
    totalCashInvested: string;
    colScenario: string;
    colSalePrice: string;
    colSellingFees: string;
    colEstTax: string;
    colCashAtClosing: string;
    colNetProfitLoss: string;
    colRoi: string;
    walkAwayMin: string;
    originalPurchase: string;
    belowBreakEven: string;
    aboveBreakEven: string;
    capitalBreakEven: string;
    fullBreakEvenZero: string;
    targetSalePriceLabel: string;
    statusProfit: string;
    statusLoss: string;
    statusBreakEven: string;
    matrix2Title: string;
    matrix2Sub: string;
    assumedAppreciation: string;
    perYearShort: string;
    colHorizon: string;
    colProjectedValue: string;
    colRequiredBreakEven: string;
    colLoanBalance: string;
    colProjectedOutcome: string;
    statusSurplus: string;
    statusShortfall: string;
    sellToday: string;
    holdExtra: string;
    yearSingular: string;
    yearPlural: string;
    totalSuffix: string;
  };
  documents: {
    backToCalc: string;
    title: string;
    subtitle: string;
    privacyTitle: string;
    privacyBody: string;
    dropzoneTitle: string;
    dropzoneHint: string;
    browseFiles: string;
    supportedTypesLabel: string;
    supportedExamples: string;
    stagedHeading: string;
    clearAll: string;
    removeFileAria: string;
    analyzeBtn: string;
    analyzingBtn: string;
    maxFilesError: string;
    fileTooLargeError: string;
    parseFailedError: string;
    autoSaveToggle: string;
    reviewHeading: string;
    reviewSubtitle: string;
    summaryLabel: string;
    warningsHeading: string;
    fieldsHeading: string;
    selectAll: string;
    deselectAll: string;
    colField: string;
    colCurrent: string;
    colExtracted: string;
    colSource: string;
    colConfidence: string;
    notSet: string;
    noFieldsFound: string;
    improvementsHeading: string;
    improvementsHint: string;
    colUpgrade: string;
    colCategory: string;
    colCost: string;
    applySelectedBtn: string;
    appliedSuccessTitle: string;
    appliedSuccessBody: string;
    goToCalculatorBtn: string;
    saveSummaryBtn: string;
    savingBtn: string;
    savedToCloudTag: string;
    discardPreviewBtn: string;
    confidence: Record<ExtractionConfidence, string>;
    fieldLabels: Record<ExtractedFieldKey, string>;
    cloudHeading: string;
    cloudSubtitle: string;
    signInGoogleBtn: string;
    signingInBtn: string;
    signedInAs: string;
    signOutBtn: string;
    cloudSignedOutNote: string;
    saveWorkspaceHeading: string;
    workspaceTitlePlaceholder: string;
    saveWorkspaceBtn: string;
    workspaceSavedToast: string;
    savedWorkspacesHeading: string;
    noWorkspacesYet: string;
    loadWorkspaceBtn: string;
    deleteBtnAria: string;
    breakEvenShort: string;
    targetShort: string;
    savedExtractionsHeading: string;
    noExtractionsYet: string;
    reviewReapplyBtn: string;
    statusApplied: string;
    statusPending: string;
    statusArchived: string;
    fieldsShort: string;
    upgradesShort: string;
    cloudErrorFallback: string;
  };
  ynab: {
    backToCalc: string;
    title: string;
    subtitle: string;
    readOnlyNote: string;
    connectTitle: string;
    connectBody: string;
    connectBtn: string;
    connectingBtn: string;
    disconnectBtn: string;
    connectedStatus: string;
    popupBlockedError: string;
    notConfiguredTitle: string;
    notConfiguredBody: string;
    redirectUriLabel: string;
    copyUriBtn: string;
    copiedUriBtn: string;
    setupStepsTitle: string;
    setupStep1: string;
    setupStep2: string;
    setupStep3: string;
    budgetLabel: string;
    refreshBtn: string;
    loadingBudgets: string;
    noBudgetsFound: string;
    dateRangeLabel: string;
    rangeLast12m: string;
    rangeYtd: string;
    rangeLast24m: string;
    rangeAllTime: string;
    rangeCustom: string;
    sinceLabel: string;
    untilLabel: string;
    mortgageAccountLabel: string;
    mortgageAccountNone: string;
    mortgageAccountHint: string;
    includeMortgageMonthsLabel: string;
    mappingHeading: string;
    mappingSubtitle: string;
    searchCategoriesPlaceholder: string;
    showMappedOnly: string;
    showHiddenCategories: string;
    autoSuggestBtn: string;
    clearMappingsBtn: string;
    mappedCountSummary: string;
    colCategoryGroup: string;
    colYnabCategory: string;
    colCurrentActivity: string;
    colMapsTo: string;
    colUpgradeType: string;
    noCategoriesMatch: string;
    improvementModeLabel: string;
    modeByCategory: string;
    modeByTransaction: string;
    minAmountLabel: string;
    previewBtn: string;
    previewingBtn: string;
    previewHeading: string;
    previewSubtitle: string;
    transactionsScanned: string;
    windowMonthsLabel: string;
    mortgageSummaryTitle: string;
    mortgageTotalPaid: string;
    mortgageAvgMonthly: string;
    mortgageDistinctMonths: string;
    fieldsPreviewHeading: string;
    improvementsPreviewHeading: string;
    improvementsModeReplaceNote: string;
    replaceExistingImprovements: string;
    colField: string;
    colCurrentValue: string;
    colYnabValue: string;
    colDetails: string;
    colUpgrade: string;
    colSourceCat: string;
    colCost: string;
    annualizedTag: string;
    noPreviewMatches: string;
    selectAll: string;
    deselectAll: string;
    applySelectedBtn: string;
    appliedTitle: string;
    appliedBody: string;
    goToCalculatorBtn: string;
    targets: Record<YnabTargetKey, string>;
    previewFieldLabels: Record<YnabPreviewFieldKey, string>;
  };
}

export const TRANSLATIONS: Record<Locale, TranslationStrings> = {
  en: {
    meta: {
      pageTitle: 'ClearBasis — Canadian Home Sale Break-Even Calculator',
    },
    nav: {
      calculator: 'Calculator',
      documents: 'Documents',
      ynab: 'YNAB',
      market: 'Market Comps',
      breakdown: 'Cost Breakdown',
      amortization: 'Amortization',
      scenarios: 'Price Scenarios',
      exportCsv: 'Export CSV',
      signIn: 'Sign In',
      signingIn: 'Signing in...',
      signOut: 'Sign Out',
      accountMenuAria: 'Account menu',
      savedCalculations: 'Saved Calculations',
      noSavedYet: 'Edits save automatically once you start working.',
      openCloudVault: 'Manage Cloud Vault',
      save: 'Save',
      saving: 'Saving...',
      saved: 'Saved',
      saveTitleSignedIn: 'Save changes to your cloud account now (auto-saves continuously)',
      saveTitleSignedOut: 'Sign in with Google to save your calculations to the cloud',
      primaryNavAria: 'Primary navigation',
      mobileNavAria: 'Mobile navigation',
      switchLanguageAria: 'Switch language',
    },
    quotaBanner: {
      prefix: 'Google Maps Platform quota reached. If you are the app owner, visit',
      linkLabel: 'maps developer site',
      suffix: 'for instructions to update your account.',
    },
    footer: {
      disclaimer:
        'ClearBasis Canada · Estimates are for financial planning only and do not constitute CRA tax or legal advice.',
      poweredByMaps: 'Address autocomplete powered by Google Maps Platform',
      terms: 'Terms',
      privacy: 'Privacy',
      accountingProof: 'Accounting Proof',
      downloadCsv: 'Download CSV',
    },
    app: {
      title: 'Canadian Home Sale Break-Even Calculator',
      subtitle:
        'Enter your purchase price, Canadian mortgage terms, payments made, capital upgrades, and ownership expenses to calculate the exact sale price where you break even or hit your target profit.',
      presetsAria: 'Example Canadian property presets',
      reset: 'Reset',
      totalCashInvested: 'Total Cash Invested',
      cashInvestedBreakdownWithCarrying: 'Down, closing, P&I, upgrades, carrying',
      cashInvestedBreakdownNoCarrying: 'Down, closing, P&I, upgrades',
      remainingPayoff: 'Remaining Payoff',
      principalPaidDown: 'principal paid down',
      accumulatedInterest: 'Accumulated Interest',
      ofMortgagePayments: 'of mortgage payments made',
      targetNetProfit: 'Target Net Profit',
      sellingCostsAtBreakEven: 'Selling Costs at Break-Even',
      marginOnTotalInvestment: 'margin on total investment',
      fixedShort: 'fixed',
      addressValidationError: 'Please enter a street address, neighbourhood, or postal code.',
      marketGenericError: 'Could not retrieve comparable market data for this address.',
      marketRequestFailed: 'Unable to complete the market comparison request. Please try again.',
      confirmPresetTitle: 'Replace all current values?',
      confirmPresetBody:
        'Loading the "{preset}" pre-fill example will overwrite every value currently entered in the calculator.',
      confirmPresetWarning:
        'Your current purchase price, mortgage terms, payments made, capital improvements, carrying costs, and selling assumptions will all be replaced.',
      confirmResetTitle: 'Reset all calculator values?',
      confirmResetBody:
        'Resetting will replace every value currently entered in the calculator with the default Canadian example.',
      confirmCancel: 'Cancel',
      confirmReplaceBtn: 'Replace All Values',
      confirmResetBtn: 'Reset All Values',
      autoSaveCloudActive: 'Auto-saving edits to your account',
      autoSaveLocalNote: 'Saved in this browser · Sign in to sync across devices',
    },
    categories: {
      kitchen_bath: 'Kitchen & Bath',
      roof_exterior: 'Roof & Exterior',
      systems_mechanical: 'Systems & Mechanical',
      flooring_interior: 'Flooring & Interior',
      addition_structural: 'Addition & Structural',
      landscaping_outdoor: 'Landscaping & Outdoor',
      other: 'Other',
    },
    propertyTypes: {
      single_family: 'Detached / Semi-Detached',
      condo_townhome: 'Condo / Townhouse',
      multi_family: 'Duplex / Multiplex',
      other: 'Other',
    },
    marketStatus: {
      Sold: 'Sold',
      Active: 'Active',
      Pending: 'Pending',
      Estimated: 'Estimated',
    },
    marketConditions: {
      'Seller Market': "Seller's Market",
      'Balanced Market': 'Balanced Market',
      'Buyer Market': "Buyer's Market",
      Mixed: 'Mixed',
    },
    confidenceLevels: {
      High: 'High',
      Moderate: 'Moderate',
      'Limited Data': 'Limited Data',
    },
    form: {
      collapseSection: 'Collapse',
      expandSection: 'Expand',
      unitAria: 'unit',
      sec1Title: 'Purchase & Canadian Mortgage Terms',
      sec1Subtitle:
        'Purchase price, down payment, CMHC insurance, land transfer & legal costs, and semi-annual rate',
      sec1Summary: 'Original mortgage',
      purchasePrice: 'Home Purchase Price',
      purchasePriceHelper: 'Original purchase price paid for the property (CAD)',
      downPayment: 'Down Payment',
      downCashLoan: 'cash down · {loan} mortgage',
      downPctLoan: 'down · {loan} mortgage',
      cmhcToggleLabel: 'Add CMHC mortgage default insurance to loan (< 20% down)',
      cmhcAppliedNote: 'Adds {amount} ({rate}%) CMHC premium to your mortgage principal',
      cmhcNotRequired: 'No CMHC mortgage insurance required at 20%+ down payment',
      cmhcOverCap: 'CMHC default insurance is not available on purchases of $1.5M or more',
      interestRate: 'Mortgage Interest Rate',
      monthlyPIHelper: 'Monthly P&I (semi-annual compounding): {amount} / mo',
      cashPurchaseHelper: 'Cash purchase (no mortgage payment)',
      amortizationPeriod: 'Amortization Period',
      yearsSuffix: 'years',
      yearShort: 'y',
      totalScheduledPayments: '{count} total scheduled monthly payments',
      buyerClosingCosts: 'Buyer Closing & Transfer Costs',
      buyerClosingHelperPct: '{amount} (land transfer / welcome tax, legal / notary, inspection)',
      buyerClosingHelperDollar: '{pct} of purchase price',
      sec2Title: 'Mortgage Payments Made',
      sec2Subtitle:
        'Track monthly payments made so far, prepayments, accumulated interest, and remaining balance',
      sec2Summary: 'Total P&I paid',
      paymentsMadeLabel: 'Monthly Payments Made (Ownership Period)',
      monthsSliderAria: 'Months owned slider',
      monthsSuffix: 'months',
      moShort: 'mo',
      yrsShort: 'yrs',
      extraMonthlyPrincipal: 'Extra Monthly Prepayment',
      extraMonthlyHelper: 'Additional principal paid each month beyond scheduled P&I',
      perMonth: '/ mo',
      perYear: '/ yr',
      lumpSumPrincipal: 'One-Time Lump-Sum Prepayment',
      lumpSumHelper: 'Any lump-sum payment applied directly to mortgage principal',
      overrideBalanceLabel: 'Override remaining balance from your mortgage statement',
      currentPayoffBalance: 'Current Mortgage Balance',
      currentPayoffHelper: 'Replaces calculated balance; principal paid adjusts automatically',
      monthlyPI: 'Monthly P&I',
      principalPaid: 'Principal Paid',
      accumulatedInterest: 'Accumulated Interest',
      remainingBalance: 'Remaining Balance',
      interestShareLabel: 'Interest share of payments made:',
      interestWord: 'interest',
      principalWord: 'principal',
      addsToBreakEvenPre: 'Adds',
      addsToBreakEvenPost: 'to break-even price',
      interestSplitAria: 'Interest versus principal split of mortgage payments made',
      hideSchedule: 'Hide Amortization Schedule',
      generateSchedule: 'Generate Amortization Schedule',
      fullChartView: 'Full Chart View',
      scheduleCsv: 'Schedule CSV',
      accumInterestThrough: 'Accumulated interest through month {months}:',
      scheduleScopeAria: 'Inline amortization schedule scope',
      ownershipScope: 'Ownership ({months} mos)',
      fullLoanYearly: 'Full Amortization (Yearly)',
      colMo: 'Mo',
      colYear: 'Year',
      colPayment: 'Payment',
      colPrincipal: 'Principal',
      colInterest: 'Interest',
      colAccumInterest: 'Accum. Interest',
      colBalance: 'Balance',
      colEndBalance: 'End Balance',
      yrPrefix: 'Yr',
      emptyOwnershipMsg:
        'Set Monthly Payments Made above 0 to view month-by-month ownership amortization.',
      sec3Title: 'Capital Improvements & Renovations',
      sec3Subtitle: 'Itemize permanent renovations and upgrades that increase your CRA Adjusted Cost Base',
      sec3Summary: 'Total upgrades',
      sec4Title: 'Ongoing Ownership & Carrying Costs',
      sec4Subtitle: 'Municipal & school taxes, home insurance, condo/strata fees, and routine upkeep',
      sec4SummaryIncluded: 'Included total',
      sec4SummaryExcluded: 'Excluded',
      includeCarryingLabel: 'Include ongoing carrying costs in break-even sale price',
      overDuration: '{amount} over {duration}',
      propertyTaxLabel: 'Annual Property & School Taxes',
      propertyTaxHelper: '{annual}/yr · {paid} paid',
      insuranceLabel: 'Homeowners Insurance',
      paidOverOwnership: '{amount} paid over ownership',
      condoFeesLabel: 'Condo / Strata Fees',
      maintenanceLabel: 'Routine Maintenance & Repairs',
      maintenanceHelper: '{monthly}/mo · {paid} paid',
      otherCarryingLabel: 'Other Carrying Costs',
      otherCarryingHelper: 'Special assessments, snow removal, or extra utilities ({amount})',
      rentOffsetLabel: 'Credit equivalent rent avoided (compare vs. renting or rental income)',
      rentOffsetFieldLabel: 'Monthly Equivalent Rent / Rental Income',
      rentOffsetHelper: 'Reduces required break-even net by {amount}',
      rentOffsetNote:
        'Useful if you lived in the home instead of paying rent, or collected monthly rent from tenants on an investment property.',
      sec5Title: 'Selling Costs, Profit Margin & CRA Taxes',
      sec5Subtitle:
        'Brokerage commissions, GST/HST/QST, discharge penalties, profit margin, and CRA capital gains',
      sec5SummaryProfit: 'Target profit',
      sec5SummaryFees: 'Est. selling fees',
      targetProfitMarginLabel: 'Target Profit Margin (% of Total Investment)',
      targetProfitAddsPre: 'Adds',
      targetProfitAddsMid: 'net profit on your {invested} investment →',
      targetProfitAddsPost: 'sale price.',
      targetProfitZeroHint:
        'Set to 0% for pure break-even, or add a percentage return above total investment.',
      listingAgentLabel: 'Listing Broker Commission',
      buyerAgentLabel: 'Cooperating Broker Commission',
      atTargetPrice: 'at target price',
      atBreakEven: 'at break-even',
      sellerClosingPctLabel: 'Tax on Commission (GST/HST/QST) & % Fees',
      totalPctFees: '({pct} total % fees)',
      fixedSellingLabel: 'Fixed Selling, Legal & Penalty Costs',
      fixedSellingHelper: 'Notary / lawyer, mortgage discharge or prepayment penalty, staging, moving',
      taxStatusLabel: 'CRA Tax Classification',
      taxStatusAria: 'CRA tax classification',
      taxPrincipalResidence: 'Principal Residence (100% Exempt)',
      taxInvestmentProperty: 'Secondary / Investment (50% Inclusion)',
      marginalTaxRateLabel: 'Combined Marginal Tax Rate',
      marginalTaxRateHelper: 'Federal + provincial rate (CRA 50% inclusion = {effective} effective on gains)',
      craAcbLabel: 'CRA Adjusted Cost Base (ACB):',
      craExemptActive: 'Principal Residence Exemption: 100% of capital gains exempt ($0 tax).',
      craFlippingWarning:
        'Owned under 12 months: verify CRA residential property flipping rules (gains may be taxed as business income).',
      craInclusionSummary: '50% capital gains inclusion · {effective} effective tax rate on gain above ACB.',
    },
    improvements: {
      intro:
        'Permanent capital improvements add lasting value and raise your CRA Adjusted Cost Base (ACB), reducing potential capital gains tax on non-principal residences.',
      colDescription: 'Improvement description',
      colCategory: 'Category',
      colCost: 'Cost',
      nameAria: 'Improvement name',
      namePlaceholder: 'Project name',
      categoryAria: 'Improvement category',
      costAria: 'Improvement cost',
      removeAria: 'Remove',
      totalLabel: 'Total capital improvements',
      itemSingular: 'item',
      itemPlural: 'items',
      emptyTitle: 'No capital improvements recorded yet.',
      emptyHint: 'Add renovations, roof replacements, or major upgrades below to include them in your cost base.',
      addLabel: 'Add improvement',
      addPlaceholder: 'e.g., Finished Basement',
      addCategoryLabel: 'Category',
      addCostLabel: 'Cost',
      addButton: 'Add Item',
      quickAddLabel: 'Quick add:',
      quickTemplates: {
        roof: 'Roof Replacement',
        bath: 'Bathroom Remodel',
        windows: 'Triple-Pane Windows',
        deck: 'Deck or Patio',
        heatPump: 'Cold-Climate Heat Pump',
      },
    },
    sidebar: {
      targetSalePriceHeader: 'Target Sale Price (+{pct} Profit)',
      minBreakEvenHeader: 'Minimum Break-Even Sale Price',
      ownedSuffix: 'owned',
      abovePurchase: 'above purchase',
      perYearNeeded: '/ yr needed',
      targetNetProfitLabel: 'Target Net Profit:',
      zeroBreakEvenLabel: '0% Break-Even:',
      targetProfitMargin: 'Target Profit Margin',
      profitOnInvested: '+{profit} profit on {invested} invested',
      onTotalCashInvestment: 'On total cash investment',
      compositionAria: 'Target sale price composition bar',
      segPurchase: 'Original Home Value',
      segInterest: 'Accumulated Interest',
      segImprovements: 'Improvements',
      segCarrying: 'Ownership Costs',
      segClosing: 'Buy & Sell Fees',
      segTax: 'Est. CRA Cap Gains Tax',
      segProfit: 'Target Profit (+{pct})',
      rentCreditIncluded: 'Includes -{amount} equivalent rent credit.',
      thresholdsHeading: 'Sale Price Thresholds',
      targetPriceRow: 'Target Price (+{pct} Profit)',
      totalInvPlusProfit: 'Total investment + {profit} net profit',
      fullBreakEvenRow: 'Full Break-Even (0%)',
      recoversEveryDollar: 'Recovers every dollar spent',
      carryingExcludedTag: ' (carrying excluded)',
      capitalBreakEvenRow: 'Capital Break-Even',
      capitalBreakEvenSub: 'Purchase, interest, upgrades & fees only',
      walkAwayRow: 'Walk-Away Minimum',
      walkAwaySub: 'Pays off mortgage & selling fees ($0 due)',
      compareHeading: 'Compare vs. Realistic Market Price',
      viewComps: 'View Comps',
      fullLookup: 'Full Lookup',
      manualCmaEstimate: 'Manual CMA Estimate',
      belowMarket: 'Below Market',
      upperRange: 'Upper Range',
      aboveMarket: 'Above Market',
      testRealisticInSim: 'Test realistic price in simulator',
      changeAddress: 'Change address',
      quickLookupHint:
        'Enter your Canadian address to look up recent comparable sales nearby and see if your target price is realistic.',
      addressAria: 'Property address for market comparison',
      addressPlaceholderCompact: 'Address, City, Prov or Postal Code',
      compareBtn: 'Compare',
      testSalePrice: 'Test a Sale Price',
      breakEvenShort: 'Break-Even',
      targetShort: 'Target',
      simSliderAria: 'Simulated sale price slider',
      cashAtClosing: 'Cash received at closing',
      totalCashInvested: 'Total cash invested',
      estCapGainsTax: 'Est. CRA capital gains tax',
      netProfit: 'Net Profit',
      netLoss: 'Net Loss',
      breakEvenOutcome: 'Break-Even',
      roiLabel: 'ROI',
      costProofLink: 'Cost proof',
      amortizationLink: 'Amortization schedule',
    },
    autocomplete: {
      unavailable: 'Address suggestions unavailable.',
      retry: 'Retry',
      poweredByGoogle: 'Powered by Google',
    },
    market: {
      backToCalc: 'Back to Calculator',
      title: 'Canadian Market Comps & Realistic Price Comparison',
      subtitlePre:
        'Enter your Canadian property address to search recent comparable sales and active listings nearby, then compare realistic neighbourhood pricing against your',
      targetLabelProfit: 'Target Price (+{pct})',
      targetLabelBreakEven: 'Break-Even Price',
      breakEvenShort: 'Break-Even (0%):',
      targetShort: 'Target (+{pct}):',
      addressLabel: 'Property Street Address, Neighbourhood, or Postal Code (Canada)',
      addressPlaceholder: 'Start typing a Canadian address, city, or postal code...',
      searching: 'Searching Comps...',
      searchBtn: 'Search Area Comps',
      propertyType: 'Property Type',
      bedrooms: 'Bedrooms',
      bathrooms: 'Bathrooms',
      livingArea: 'Living Area (sq ft)',
      manualOverride: 'Manual CMA Override',
      clear: 'Clear',
      optional: 'Optional',
      errorTitle: 'Market lookup could not be completed',
      tryAgain: 'Try Again',
      emptyTitle: 'Check how your target price stacks up against your neighbourhood',
      emptyBodyPre: 'Enter a Canadian street address, neighbourhood, or postal code above and click',
      emptyBodyPost:
        'ClearBasis will search recent comparable sales and active listings nearby to estimate a realistic CAD market range and show your exact profit or loss at local market value.',
      manualEstimateTitle: 'Manual Realistic Estimate',
      realisticValueTitle: 'Realistic Local Market Value',
      rangeLabel: 'Range:',
      perSqftUnit: '/sq ft',
      usingManualCma: 'Using your manual appraisal / CMA estimate',
      vsRealisticValue: '{target} vs. Realistic Value',
      posBelowMarket: 'Below Market — Strong Position',
      posAchievable: 'At or Below Median — Achievable',
      posUpperRange: 'Upper Market Range — Competitive',
      posAboveMarket: 'Above Market — Stretch Target',
      posAligned: 'Aligned with Market',
      targetCompareText: 'Your target ({target}) is {pct}% {dir} realistic value',
      aboveWord: 'above',
      belowWord: 'below',
      outcomeHeading: 'Outcome If Sold at Realistic Price',
      estNetProfit: 'Estimated Net Profit',
      estNetLoss: 'Estimated Net Loss',
      exactBreakEven: 'Exact Break-Even',
      atClosing: 'at closing',
      loadInSimulator: 'Load realistic price in calculator simulator →',
      priceBandHeading: 'Price Position vs. Neighbourhood Range',
      marketBand: 'Market Band',
      breakEvenLegend: 'Break-Even',
      targetLegend: 'Target',
      realisticMedian: 'Realistic Median:',
      compsHeading: 'Comparable Homes Nearby',
      compsSub: 'Click any comparable sale to test its price in the calculator simulator',
      compsCountConfidence: '{count} comparables · {confidence} confidence',
      colProperty: 'Property / Area',
      colStatus: 'Status',
      colSpecs: 'Specs',
      colPrice: 'Price (CAD)',
      colPricePerSqft: '$/Sq Ft',
      colVsTarget: 'vs. Target',
      bdShort: 'bd',
      baShort: 'ba',
      sfShort: 'sq ft',
      noStreetListings:
        'Individual street-level listings were limited in search results; the realistic range above is grounded in area median benchmarks.',
      localContextHeading: 'Local Market Context',
      pricingTakeawayHeading: 'Pricing Takeaway',
      sourcesHeading: 'Grounded Market Sources',
    },
    breakdown: {
      backToCalc: 'Back to Calculator',
      title: 'Full Cost Breakdown & Accounting Proof',
      subtitleProfit:
        'Line-by-line reconciliation proving how selling at {price} recovers your full investment plus {profit} ({pct}) net profit.',
      subtitleBreakEven:
        'Line-by-line reconciliation proving how selling at {price} returns every dollar invested without double-counting principal.',
      perspectiveAria: 'Accounting perspective',
      cashflowTab: 'Cash-Flow Reconciliation',
      economicTab: 'Economic Cost Basis',
      part1Title: '01. Total Cash You Spent Out-of-Pocket',
      part1Sub: 'Every dollar paid prior to closing day across {duration}',
      downPaymentRow: 'Down Payment ({pct})',
      buyerClosingRow: 'Buyer Closing & Land Transfer Costs',
      mortgagePaymentsRow: 'Mortgage Payments Made (Principal {principal} + Interest {interest})',
      improvementsRow: 'Capital Improvements ({count})',
      propertyTaxesRow: 'Municipal & School Property Taxes Paid',
      insuranceRow: 'Homeowners Insurance Paid',
      condoFeesRow: 'Condo / Strata Fees Paid',
      maintenanceRow: 'Routine Maintenance & Other Upkeep',
      lessRentOffset: 'Less: Equivalent Rent Offset Credit',
      netCashTarget: 'Net Cash Target to Recover',
      part2TitleTarget: '02. Settlement at Closing (+{pct} Target Sale)',
      part2TitleBreakEven: '02. Settlement at Closing (Break-Even Sale)',
      part2Sub: 'Deductions taken from gross sale price on closing day',
      targetSalePriceRow: 'Target Sale Price',
      grossBreakEvenRow: 'Gross Break-Even Sale Price',
      agentCommissionsRow: 'Broker Commissions ({pct})',
      sellerClosingRow: 'Tax on Commission & % Selling Fees ({pct})',
      fixedSellingRow: 'Fixed Selling, Legal & Penalty Costs',
      mortgagePayoffRow: 'Remaining Mortgage Payoff',
      estCapGainsTaxRow: 'Estimated CRA Capital Gains Tax',
      cashAtClosingRow: 'Net Cash Received at Closing',
      netProofRow: 'Net Profit / Loss (Break-Even Proof)',
      econTitle: 'Economic Cost Build-Up',
      econSub:
        'Because Down Payment + Principal Paid + Remaining Mortgage Balance equals the Original Purchase Price (plus any financed CMHC premium), your break-even sale price equals your home cost plus every sunk financing, upgrade, ownership, and transaction cost.',
      origPurchaseRow: 'Original Purchase Price',
      cmhcFinancedRow: '+ CMHC Default Insurance (Financed)',
      plusBuyerClosing: '+ Buyer Acquisition & Land Transfer Costs',
      plusSunkInterest: '+ Sunk Mortgage Interest Paid',
      plusImprovements: '+ Capital Improvements Paid',
      plusCarrying: '+ Ongoing Carrying Costs ({state})',
      includedWord: 'Included',
      excludedWord: 'Excluded',
      plusSellingFees: '+ Selling Commissions, Tax & Closing Fees',
      plusTaxGrossUp: '+ CRA Capital Gains Tax Gross-Up',
      minusRentOffset: '- Equivalent Rent Offset Credit',
      plusTargetProfit: '+ Target Profit Margin ({pct} on investment)',
      finalTargetPrice: 'Target Final Sale Price',
      minBreakEvenPrice: 'Minimum Break-Even Sale Price',
      shareHeading: 'Share of Target / Break-Even Sale Price',
      shareOriginalPurchase: 'Original Home & CMHC Value',
      sharePurchaseSub: 'Down payment ({down}) + Principal paid ({prin}) + Payoff ({payoff})',
      shareInterest: 'Mortgage Interest Paid',
      shareInterestSub: '{rate} semi-annual across {duration}',
      shareImprovements: 'Capital Improvements',
      shareUpgradesSingular: 'itemized upgrade',
      shareUpgradesPlural: 'itemized upgrades',
      shareCarrying: 'Ongoing Ownership Costs',
      shareCarryingSubInc: 'Property tax, insurance, condo fees, maintenance & other',
      shareCarryingSubExc: 'Currently excluded from break-even target',
      shareBuyerClosing: 'Buyer Closing & Transfer Costs',
      shareBuyerClosingSub: 'Land transfer / welcome tax, legal & acquisition fees',
      shareSelling: 'Selling Commissions & Fees',
      shareSellingSub: '{pct} percentage fees + {fixed} fixed',
      shareTax: 'Estimated CRA Capital Gains Tax',
      shareTaxSub: '{rate} marginal rate on 50% taxable gain ({gain})',
      shareProfit: 'Target Profit Margin (+{pct})',
      shareProfitSub: '{pct} return on {invested} total investment',
      craHeading: 'CRA Adjusted Cost Base (ACB) Worksheet',
      craIntro:
        'Mortgage interest and routine maintenance do not increase your CRA Adjusted Cost Base—only original purchase price, acquisition closing costs (including land transfer tax and legal fees), and permanent capital improvements do.',
      craPurchaseClosing: 'Purchase Price + Acquisition Closing',
      craImprovementsAdded: 'Capital Improvements Added',
      craAcbTotal: 'Adjusted Cost Base (ACB)',
      craStatusRow: 'CRA Tax Treatment',
      craExemptStatus: 'Principal Residence (100% Exempt)',
      craInclusionStatus: '50% Capital Gains Inclusion',
      craTaxableGainRow: 'Taxable Capital Gain (50% of Gain)',
    },
    amortization: {
      backToCalc: 'Back to Calculator',
      title: 'Canadian Mortgage Amortization & Break-Even Trajectory',
      subtitle:
        'Calculated with Canadian semi-annual compounding to track mortgage payoff, accumulated interest, and break-even sale price over time.',
      downloadCsv: 'Download Schedule CSV',
      accumInterestPaid: 'Accumulated Interest Paid',
      ofPIPaid: '{pct} of {total} P&I paid',
      cumPrincipalPaid: 'Cumulative Principal Paid',
      ofLoanAmount: '{pct} of {loan} mortgage',
      remainingBalance: 'Remaining Mortgage Balance',
      afterPayments: 'After {duration} ({count} payments)',
      interestImpact: 'Interest Impact on Break-Even',
      interestImpactSub: 'Sale price lift needed to recover interest',
      chartTitle: 'Break-Even Price vs. Remaining Mortgage Balance (Years 1–{years})',
      chartSub: 'Hover over any year to inspect exact break-even thresholds and mortgage balance',
      legendFull: 'Full Break-Even',
      legendCapital: 'Capital Break-Even',
      legendBalance: 'Remaining Balance',
      yearLabel: 'Year {year}',
      loanBalanceLabel: 'Mortgage Balance:',
      cumInterestLabel: 'Cumulative Interest:',
      chartIdleHint:
        'Original purchase price: {price} · Dashed vertical line marks your selected ownership duration ({duration}).',
      chartAria: 'Line chart of break-even sale price and remaining mortgage balance over time',
      tableTitle: 'Amortization & Payoff Schedule',
      filterYearAria: 'Filter schedule by year',
      granularityAria: 'Schedule view granularity',
      tabOwnership: 'Ownership ({months} mos)',
      tabYearly: 'Yearly Summary',
      tabMonthly: 'Monthly by Year',
      colYear: 'Year',
      colPrincipalPaid: 'Principal Paid',
      colInterestPaid: 'Interest Paid',
      colAccumInterest: 'Accum. Interest',
      colEndingBalance: 'Ending Balance',
      colFullBreakEven: 'Full Break-Even',
      currentTag: '(Current)',
      colMonth: 'Month',
      colScheduledPI: 'Scheduled P&I',
      colPrincipal: 'Principal',
      colExtraPrincipal: 'Prepayment',
      colInterest: 'Interest',
      monthLabel: 'Month {month}',
      selectedTag: '(Selected)',
      emptyOwnership:
        'Set Monthly Payments Made above 0 in the calculator to generate your ownership amortization schedule.',
    },
    scenarios: {
      backToCalc: 'Back to Calculator',
      title: 'Sale Price Sensitivity & Holding Horizons',
      subtitle:
        'Compare net proceeds across potential offer prices, or see whether holding longer improves your break-even position.',
      matrix1Title: 'Offer Price Sensitivity Matrix',
      matrix1Sub: 'Click any scenario row to load that sale price into the calculator simulator',
      totalCashInvested: 'Total cash invested:',
      colScenario: 'Scenario',
      colSalePrice: 'Sale Price',
      colSellingFees: 'Selling Fees',
      colEstTax: 'Est. CRA Tax',
      colCashAtClosing: 'Cash at Closing',
      colNetProfitLoss: 'Net Profit / Loss',
      colRoi: 'ROI',
      walkAwayMin: 'Walk-Away Minimum',
      originalPurchase: 'Original Purchase Price',
      belowBreakEven: '{pct} Below Break-Even',
      aboveBreakEven: '{pct} Above Break-Even',
      capitalBreakEven: 'Capital Break-Even',
      fullBreakEvenZero: 'Full Break-Even (0% Profit)',
      targetSalePriceLabel: 'Target Sale Price (+{pct} Profit)',
      statusProfit: 'Profit',
      statusLoss: 'Loss',
      statusBreakEven: 'Break-Even',
      matrix2Title: 'Sell Now vs. Hold Longer Projection',
      matrix2Sub: 'Compares projected home appreciation against accumulating interest and ownership costs',
      assumedAppreciation: 'Assumed appreciation:',
      perYearShort: '/yr',
      colHorizon: 'Holding Horizon',
      colProjectedValue: 'Projected Home Value',
      colRequiredBreakEven: 'Required Break-Even',
      colLoanBalance: 'Mortgage Balance',
      colProjectedOutcome: 'Projected Net Outcome',
      statusSurplus: 'Surplus',
      statusShortfall: 'Shortfall',
      sellToday: 'Sell Today',
      holdExtra: 'Hold +{years} {unit}',
      yearSingular: 'Year',
      yearPlural: 'Years',
      totalSuffix: 'total',
    },
    documents: {
      backToCalc: 'Back to Calculator',
      title: 'Document Auto-Fill & Cloud Vault',
      subtitle:
        'Upload Canadian mortgage statements, purchase contracts, property tax bills, or renovation receipts to extract figures automatically. Review every detected value before applying it to your calculator.',
      privacyTitle: 'Parse-and-discard privacy',
      privacyBody:
        'Raw PDFs, images, and statements are parsed in server memory and discarded immediately. Only the structured extraction summary is saved to your private cloud account if you choose to sync.',
      dropzoneTitle: 'Drop financial documents here or click to browse',
      dropzoneHint: 'PDF, JPG, PNG, WebP, CSV, or TXT · Up to 5 files (10 MB max each)',
      browseFiles: 'Choose Files',
      supportedTypesLabel: 'Works best with:',
      supportedExamples:
        'Mortgage statements · Agreements of Purchase & Sale · Notary statements of adjustments · Municipal tax bills · Condo fee notices · Contractor receipts',
      stagedHeading: 'Ready to analyze ({count}/5)',
      clearAll: 'Clear all',
      removeFileAria: 'Remove file',
      analyzeBtn: 'Analyze & Extract Values',
      analyzingBtn: 'Analyzing documents...',
      maxFilesError: 'You can stage up to 5 files per batch.',
      fileTooLargeError: '"{name}" exceeds the 10 MB per-file limit.',
      parseFailedError: 'Unable to parse these documents. Please check the file format and try again.',
      autoSaveToggle: 'Automatically save structured extraction summary to my cloud account',
      reviewHeading: 'Review & Apply Extracted Data',
      reviewSubtitle:
        'Check only the values you want to apply. Unchecked items will not touch your calculator.',
      summaryLabel: 'Extraction Summary',
      warningsHeading: 'Notes & Items Skipped',
      fieldsHeading: 'Calculator & Property Fields ({count})',
      selectAll: 'Select all',
      deselectAll: 'Deselect all',
      colField: 'Field',
      colCurrent: 'Current',
      colExtracted: 'Extracted',
      colSource: 'Source & Evidence',
      colConfidence: 'Confidence',
      notSet: 'Not set',
      noFieldsFound: 'No core mortgage or property fields were detected in this batch.',
      improvementsHeading: 'Capital Improvements & Receipts ({count})',
      improvementsHint: 'Checked renovations are appended to your existing improvements list.',
      colUpgrade: 'Renovation / Upgrade',
      colCategory: 'Category',
      colCost: 'Cost (CAD)',
      applySelectedBtn: 'Apply Selected to Calculator ({count})',
      appliedSuccessTitle: 'Applied to your calculator',
      appliedSuccessBody:
        'Updated {fields} field(s) and added {upgrades} capital improvement(s).',
      goToCalculatorBtn: 'View Updated Calculator',
      saveSummaryBtn: 'Save Summary to Cloud',
      savingBtn: 'Saving...',
      savedToCloudTag: 'Saved in cloud',
      discardPreviewBtn: 'Clear Preview',
      confidence: {
        High: 'High',
        Medium: 'Medium',
        Low: 'Low',
      },
      fieldLabels: {
        purchasePrice: 'Home Purchase Price',
        downPaymentDollar: 'Down Payment ($)',
        buyerClosingDollar: 'Buyer Closing & Transfer Costs ($)',
        interestRate: 'Mortgage Interest Rate (%)',
        loanTermYears: 'Amortization Period (Years)',
        monthsOwned: 'Months Owned',
        remainingBalance: 'Current Mortgage Balance',
        annualPropertyTax: 'Annual Property & School Taxes',
        annualInsurance: 'Annual Home Insurance',
        monthlyCondoFees: 'Monthly Condo / Strata Fees',
        fixedSellingCosts: 'Fixed Selling / Penalty Costs',
        propertyAddress: 'Property Address',
        bedrooms: 'Bedrooms',
        bathrooms: 'Bathrooms',
        sqft: 'Living Area (sq ft)',
      },
      cloudHeading: 'Private Cloud Storage',
      cloudSubtitle:
        'Sign in with Google to save calculator snapshots and structured document extraction summaries across devices.',
      signInGoogleBtn: 'Sign in with Google',
      signingInBtn: 'Signing in...',
      signedInAs: 'Signed in as',
      signOutBtn: 'Sign out',
      cloudSignedOutNote:
        'You can parse and apply documents without signing in. Sign in only when you want cloud persistence.',
      saveWorkspaceHeading: 'Save Current Calculation',
      workspaceTitlePlaceholder: 'e.g., 245 Maple Ave — Toronto',
      saveWorkspaceBtn: 'Save Snapshot',
      workspaceSavedToast: 'Saved to your cloud vault.',
      savedWorkspacesHeading: 'Saved Calculations ({count})',
      noWorkspacesYet: 'No saved calculations yet. Save your current inputs above to access them anywhere.',
      loadWorkspaceBtn: 'Load',
      deleteBtnAria: 'Delete record',
      breakEvenShort: 'Break-Even',
      targetShort: 'Target',
      savedExtractionsHeading: 'Saved Document Extractions ({count})',
      noExtractionsYet: 'Parsed document summaries saved to your account will appear here.',
      reviewReapplyBtn: 'Review / Re-apply',
      statusApplied: 'Applied',
      statusPending: 'Pending review',
      statusArchived: 'Archived',
      fieldsShort: '{count} fields',
      upgradesShort: '{count} upgrades',
      cloudErrorFallback: 'Cloud sync encountered an error. Please try again.',
    },
    ynab: {
      backToCalc: 'Back to Calculator',
      title: 'YNAB Expense Connector',
      subtitle:
        'Connect your YNAB budget in read-only mode, map your housing categories to ClearBasis fields, and pre-fill real taxes, mortgage payments, carrying costs, and renovations.',
      readOnlyNote:
        'Read-only OAuth access — ClearBasis never modifies your YNAB budget and keeps OAuth tokens on the server only for your active session.',
      connectTitle: 'Connect your YNAB account',
      connectBody:
        'Authorize read-only access to fetch your YNAB budgets, categories, loan balances, and housing transactions.',
      connectBtn: 'Connect YNAB',
      connectingBtn: 'Waiting for YNAB...',
      disconnectBtn: 'Disconnect',
      connectedStatus: 'Connected to YNAB (read-only)',
      popupBlockedError:
        'Your browser blocked the YNAB sign-in popup. Please allow popups for this site and try again.',
      notConfiguredTitle: 'YNAB OAuth app credentials required',
      notConfiguredBody:
        'Before connecting, register a YNAB OAuth application and add YNAB_CLIENT_ID and YNAB_CLIENT_SECRET in Settings > Secrets.',
      redirectUriLabel: 'OAuth Redirect URI',
      copyUriBtn: 'Copy URI',
      copiedUriBtn: 'Copied',
      setupStepsTitle: 'Quick setup',
      setupStep1: 'Open YNAB Developer Settings (app.ynab.com/settings/developer) and create a new OAuth Application.',
      setupStep2: 'Paste the Redirect URI below into your YNAB OAuth Application settings.',
      setupStep3: 'Add YNAB_CLIENT_ID and YNAB_CLIENT_SECRET in Settings > Secrets, then click Connect YNAB.',
      budgetLabel: 'YNAB Budget',
      refreshBtn: 'Refresh',
      loadingBudgets: 'Loading your YNAB budgets...',
      noBudgetsFound: 'No budgets were returned by your YNAB account.',
      dateRangeLabel: 'Transaction Date Range',
      rangeLast12m: 'Last 12 Months',
      rangeYtd: 'Year to Date',
      rangeLast24m: 'Last 24 Months',
      rangeAllTime: 'Last 5 Years',
      rangeCustom: 'Custom',
      sinceLabel: 'From',
      untilLabel: 'To',
      mortgageAccountLabel: 'Optional YNAB Mortgage / Loan Account',
      mortgageAccountNone: 'None (keep manual payoff balance)',
      mortgageAccountHint:
        'Select a tracking loan account to sync your current remaining mortgage payoff balance and recorded interest rate.',
      includeMortgageMonthsLabel:
        'Also estimate Months Owned from distinct months with mapped mortgage payments',
      mappingHeading: 'Map YNAB Categories to ClearBasis',
      mappingSubtitle:
        'Choose which calculator expense each YNAB category represents. Your category mappings are saved automatically for this budget.',
      searchCategoriesPlaceholder: 'Filter categories or groups...',
      showMappedOnly: 'Mapped only',
      showHiddenCategories: 'Show hidden',
      autoSuggestBtn: 'Auto-Suggest Mappings',
      clearMappingsBtn: 'Clear Mappings',
      mappedCountSummary: '{count} mapped of {total} categories',
      colCategoryGroup: 'Category Group',
      colYnabCategory: 'YNAB Category',
      colCurrentActivity: 'Month Activity',
      colMapsTo: 'Maps To ClearBasis Field',
      colUpgradeType: 'Upgrade Type',
      noCategoriesMatch: 'No categories match the current filter.',
      improvementModeLabel: 'Renovation Import Mode',
      modeByCategory: 'Group by YNAB Category',
      modeByTransaction: 'Individual Transactions',
      minAmountLabel: 'Min tx ($)',
      previewBtn: 'Calculate Preview from YNAB',
      previewingBtn: 'Syncing transactions...',
      previewHeading: 'Review & Apply YNAB Figures',
      previewSubtitle:
        'Verify every calculated amount before pre-filling your ClearBasis break-even model.',
      transactionsScanned: '{count} transactions scanned',
      windowMonthsLabel: '{months}-month window',
      mortgageSummaryTitle: 'Mapped Mortgage Payments Summary',
      mortgageTotalPaid: 'Total Mortgage Cash Paid',
      mortgageAvgMonthly: 'Average Monthly Payment',
      mortgageDistinctMonths: 'Distinct Payment Months',
      fieldsPreviewHeading: 'Expense & Mortgage Fields ({count})',
      improvementsPreviewHeading: 'Home Improvements from YNAB ({count})',
      improvementsModeReplaceNote: 'Checked items are added to your improvements list.',
      replaceExistingImprovements: 'Replace existing improvements instead of appending',
      colField: 'Calculator Field',
      colCurrentValue: 'Current',
      colYnabValue: 'From YNAB',
      colDetails: 'Calculation Basis',
      colUpgrade: 'Improvement',
      colSourceCat: 'YNAB Category / Date',
      colCost: 'Cost (CAD)',
      annualizedTag: 'Annualized',
      noPreviewMatches:
        'No outflow transactions were found for your mapped categories in the selected date range.',
      selectAll: 'Select all',
      deselectAll: 'Deselect all',
      applySelectedBtn: 'Pre-Fill Calculator ({count})',
      appliedTitle: 'YNAB data applied to calculator',
      appliedBody: 'Updated {fields} field(s) and imported {upgrades} improvement item(s).',
      goToCalculatorBtn: 'View Updated Calculator',
      targets: {
        ignore: 'Do not import',
        annualPropertyTax: 'Annual Property Taxes ($/yr)',
        annualInsurance: 'Annual Home Insurance ($/yr)',
        monthlyCondoFees: 'Monthly Condo / Strata Fees ($/mo)',
        monthlyMaintenance: 'Monthly Maintenance & Repairs ($/mo)',
        monthlyOtherCarrying: 'Other Monthly Carrying / Utilities ($/mo)',
        mortgagePayment: 'Mortgage Payments (tracking & months)',
        extraMonthlyPrincipal: 'Extra Monthly Principal ($/mo)',
        lumpSumPrincipal: 'Lump-Sum Mortgage Prepayment ($)',
        buyerClosingDollar: 'Buyer Closing / Notary / Welcome Tax ($)',
        fixedSellingCosts: 'Fixed Selling / Staging / Legal Costs ($)',
        improvement: 'Home Improvement / Renovation ($)',
      },
      previewFieldLabels: {
        annualPropertyTax: 'Annual Property & School Taxes',
        annualInsurance: 'Annual Home Insurance',
        monthlyCondoFees: 'Monthly Condo / Strata Fees',
        monthlyMaintenance: 'Monthly Maintenance & Repairs',
        monthlyOtherCarrying: 'Other Monthly Carrying Costs',
        monthsOwned: 'Months Owned (from Mortgage Payments)',
        extraMonthlyPrincipal: 'Extra Monthly Principal',
        lumpSumPrincipal: 'Lump-Sum Principal Prepayment',
        buyerClosingDollar: 'Buyer Closing & Transfer Costs',
        fixedSellingCosts: 'Fixed Selling Costs',
        remainingBalance: 'Remaining Mortgage Balance',
        interestRate: 'Mortgage Interest Rate (%)',
      },
    },
  },

  fr: {
    meta: {
      pageTitle: 'ClearBasis — Calculateur de seuil de rentabilité immobilier (Canada)',
    },
    nav: {
      calculator: 'Calculateur',
      documents: 'Documents',
      ynab: 'YNAB',
      market: 'Comparables',
      breakdown: 'Détail des coûts',
      amortization: 'Amortissement',
      scenarios: 'Scénarios',
      exportCsv: 'Exporter CSV',
      signIn: 'Connexion',
      signingIn: 'Connexion...',
      signOut: 'Déconnexion',
      accountMenuAria: 'Menu du compte',
      savedCalculations: 'Calculs enregistrés',
      noSavedYet: 'Vos modifications sont enregistrées automatiquement.',
      openCloudVault: 'Gérer le coffre infonuagique',
      save: 'Enregistrer',
      saving: 'Enregistrement...',
      saved: 'Enregistré',
      saveTitleSignedIn: 'Enregistrer maintenant dans votre compte (sauvegarde automatique active)',
      saveTitleSignedOut: 'Connectez-vous avec Google pour enregistrer dans le nuage',
      primaryNavAria: 'Navigation principale',
      mobileNavAria: 'Navigation mobile',
      switchLanguageAria: 'Changer de langue',
    },
    quotaBanner: {
      prefix: 'Quota Google Maps Platform atteint. Si vous êtes propriétaire de l’application, consultez le',
      linkLabel: 'site développeur Maps',
      suffix: 'pour mettre à jour votre compte.',
    },
    footer: {
      disclaimer:
        'ClearBasis Canada · Les estimations servent uniquement à la planification financière et ne constituent pas un avis fiscal (ARC) ou juridique.',
      poweredByMaps: 'Saisie semi-automatique d’adresse fournie par Google Maps Platform',
      terms: 'Conditions',
      privacy: 'Confidentialité',
      accountingProof: 'Preuve comptable',
      downloadCsv: 'Télécharger CSV',
    },
    app: {
      title: 'Calculateur de seuil de rentabilité immobilier',
      subtitle:
        'Entrez votre prix d’achat, les conditions de votre hypothèque canadienne, vos paiements effectués, vos rénovations et vos frais de détention pour déterminer le prix de vente minimal sans perte ou avec profit cible.',
      presetsAria: 'Exemples de propriétés canadiennes',
      reset: 'Réinitialiser',
      totalCashInvested: 'Total investi de votre poche',
      cashInvestedBreakdownWithCarrying: 'Mise de fonds, clôture, P&I, travaux, détention',
      cashInvestedBreakdownNoCarrying: 'Mise de fonds, clôture, P&I, travaux',
      remainingPayoff: 'Solde hypothécaire',
      principalPaidDown: 'de capital remboursé',
      accumulatedInterest: 'Intérêts accumulés',
      ofMortgagePayments: 'des paiements hypothécaires versés',
      targetNetProfit: 'Profit net visé',
      sellingCostsAtBreakEven: 'Frais de vente au seuil',
      marginOnTotalInvestment: 'de marge sur l’investissement total',
      fixedShort: 'fixes',
      addressValidationError: 'Veuillez saisir une adresse civique, un quartier ou un code postal.',
      marketGenericError: 'Impossible de récupérer les données comparables pour cette adresse.',
      marketRequestFailed: 'Impossible de compléter la recherche de comparables. Veuillez réessayer.',
      confirmPresetTitle: 'Remplacer toutes les valeurs actuelles ?',
      confirmPresetBody:
        'L’application de l’exemple prérempli « {preset} » remplacera chaque valeur actuellement saisie dans le calculateur.',
      confirmPresetWarning:
        'Votre prix d’achat, votre hypothèque, vos paiements effectués, vos rénovations, vos frais de détention et vos frais de vente actuels seront tous remplacés.',
      confirmResetTitle: 'Réinitialiser toutes les valeurs ?',
      confirmResetBody:
        'La réinitialisation remplacera toutes les valeurs actuellement saisies par l’exemple canadien par défaut.',
      confirmCancel: 'Annuler',
      confirmReplaceBtn: 'Tout remplacer',
      confirmResetBtn: 'Tout réinitialiser',
      autoSaveCloudActive: 'Sauvegarde automatique dans votre compte',
      autoSaveLocalNote: 'Enregistré dans ce navigateur · Connectez-vous pour synchroniser',
    },
    categories: {
      kitchen_bath: 'Cuisine et salle de bain',
      roof_exterior: 'Toiture et extérieur',
      systems_mechanical: 'Mécanique et chauffage',
      flooring_interior: 'Planchers et intérieur',
      addition_structural: 'Agrandissement et structure',
      landscaping_outdoor: 'Aménagement extérieur',
      other: 'Autre',
    },
    propertyTypes: {
      single_family: 'Unifamiliale / Jumelée',
      condo_townhome: 'Condo / Maison de ville',
      multi_family: 'Duplex / Multiplex',
      other: 'Autre',
    },
    marketStatus: {
      Sold: 'Vendu',
      Active: 'À vendre',
      Pending: 'En cours',
      Estimated: 'Estimé',
    },
    marketConditions: {
      'Seller Market': 'Marché de vendeurs',
      'Balanced Market': 'Marché équilibré',
      'Buyer Market': 'Marché d’acheteurs',
      Mixed: 'Mixte',
    },
    confidenceLevels: {
      High: 'Élevée',
      Moderate: 'Modérée',
      'Limited Data': 'Données limitées',
    },
    form: {
      collapseSection: 'Réduire',
      expandSection: 'Développer',
      unitAria: 'unité',
      sec1Title: 'Achat et hypothèque canadienne',
      sec1Subtitle:
        'Prix d’achat, mise de fonds, assurance SCHL, droits de mutation, notaire et taux composé semestriellement',
      sec1Summary: 'Hypothèque initiale',
      purchasePrice: 'Prix d’achat de la propriété',
      purchasePriceHelper: 'Prix d’achat initial payé pour la propriété (CAD)',
      downPayment: 'Mise de fonds',
      downCashLoan: 'comptant · prêt de {loan}',
      downPctLoan: 'de mise de fonds · prêt de {loan}',
      cmhcToggleLabel: 'Ajouter l’assurance prêt hypothécaire SCHL au prêt (< 20 %)',
      cmhcAppliedNote: 'Ajoute une prime SCHL de {amount} ({rate} %) au capital hypothécaire',
      cmhcNotRequired: 'Aucune assurance SCHL requise avec 20 % ou plus de mise de fonds',
      cmhcOverCap: 'L’assurance SCHL ne s’applique pas aux achats de 1,5 M$ et plus',
      interestRate: 'Taux d’intérêt hypothécaire',
      monthlyPIHelper: 'Mensualité C&I (composition semestrielle) : {amount} / mois',
      cashPurchaseHelper: 'Achat comptant (aucun paiement hypothécaire)',
      amortizationPeriod: 'Période d’amortissement',
      yearsSuffix: 'ans',
      yearShort: 'a',
      totalScheduledPayments: '{count} paiements mensuels prévus au total',
      buyerClosingCosts: 'Frais d’acquisition et clôture',
      buyerClosingHelperPct: '{amount} (droits de mutation / taxe de bienvenue, notaire, inspection)',
      buyerClosingHelperDollar: '{pct} du prix d’achat',
      sec2Title: 'Paiements hypothécaires effectués',
      sec2Subtitle:
        'Suivez les paiements versés, les remboursements anticipés, les intérêts accumulés et le solde restant',
      sec2Summary: 'Total C&I payé',
      paymentsMadeLabel: 'Mensualités versées (durée de détention)',
      monthsSliderAria: 'Curseur de mois de détention',
      monthsSuffix: 'mois',
      moShort: 'mois',
      yrsShort: 'ans',
      extraMonthlyPrincipal: 'Capital supplémentaire mensuel',
      extraMonthlyHelper: 'Montant additionnel versé chaque mois directement sur le capital',
      perMonth: '/ mois',
      perYear: '/ an',
      lumpSumPrincipal: 'Remboursement forfaitaire unique',
      lumpSumHelper: 'Versement forfaitaire appliqué directement au solde hypothécaire',
      overrideBalanceLabel: 'Remplacer le solde restant selon votre relevé hypothécaire',
      currentPayoffBalance: 'Solde hypothécaire actuel',
      currentPayoffHelper: 'Remplace le solde calculé; le capital remboursé s’ajuste automatiquement',
      monthlyPI: 'Mensualité C&I',
      principalPaid: 'Capital payé',
      accumulatedInterest: 'Intérêts accumulés',
      remainingBalance: 'Solde restant',
      interestShareLabel: 'Part d’intérêts sur les paiements versés :',
      interestWord: 'intérêts',
      principalWord: 'capital',
      addsToBreakEvenPre: 'Ajoute',
      addsToBreakEvenPost: 'au seuil de rentabilité',
      interestSplitAria: 'Répartition intérêts vs capital des paiements hypothécaires',
      hideSchedule: 'Masquer le tableau d’amortissement',
      generateSchedule: 'Générer le tableau d’amortissement',
      fullChartView: 'Vue graphique complète',
      scheduleCsv: 'Calendrier CSV',
      accumInterestThrough: 'Intérêts accumulés jusqu’au mois {months} :',
      scheduleScopeAria: 'Portée du tableau d’amortissement',
      ownershipScope: 'Détention ({months} mois)',
      fullLoanYearly: 'Amortissement complet (annuel)',
      colMo: 'Mois',
      colYear: 'Année',
      colPayment: 'Paiement',
      colPrincipal: 'Capital',
      colInterest: 'Intérêts',
      colAccumInterest: 'Intérêts cum.',
      colBalance: 'Solde',
      colEndBalance: 'Solde fin',
      yrPrefix: 'An',
      emptyOwnershipMsg:
        'Indiquez plus de 0 mensualité versée pour afficher l’amortissement mois par mois.',
      sec3Title: 'Améliorations majeures et rénovations',
      sec3Subtitle:
        'Détaillez les rénovations permanentes qui augmentent votre prix de base rajusté (PBR)',
      sec3Summary: 'Total des travaux',
      sec4Title: 'Frais courants de détention',
      sec4Subtitle: 'Taxes municipales et scolaires, assurance habitation, frais de condo et entretien',
      sec4SummaryIncluded: 'Total inclus',
      sec4SummaryExcluded: 'Exclus',
      includeCarryingLabel: 'Inclure les frais de détention dans le seuil de rentabilité',
      overDuration: '{amount} sur {duration}',
      propertyTaxLabel: 'Taxes municipales et scolaires annuelles',
      propertyTaxHelper: '{annual}/an · {paid} payé',
      insuranceLabel: 'Assurance habitation',
      paidOverOwnership: '{amount} payé durant la détention',
      condoFeesLabel: 'Frais de copropriété (condo)',
      maintenanceLabel: 'Entretien courant et réparations',
      maintenanceHelper: '{monthly}/mois · {paid} payé',
      otherCarryingLabel: 'Autres frais de détention',
      otherCarryingHelper: 'Cotisations spéciales, déneigement ou services ({amount})',
      rentOffsetLabel: 'Déduire le loyer équivalent évité (comparaison vs location ou revenus locatifs)',
      rentOffsetFieldLabel: 'Loyer mensuel équivalent / Revenu locatif',
      rentOffsetHelper: 'Réduit le montant net à récupérer de {amount}',
      rentOffsetNote:
        'Utile si vous avez habité la propriété au lieu de payer un loyer, ou perçu des loyers d’un immeuble locatif.',
      sec5Title: 'Frais de vente, profit cible et impôt (ARC)',
      sec5Subtitle:
        'Rétribution de courtage, TPS/TVH/TVQ, pénalité hypothécaire, marge visée et gain en capital',
      sec5SummaryProfit: 'Profit visé',
      sec5SummaryFees: 'Frais de vente est.',
      targetProfitMarginLabel: 'Marge de profit cible (% de l’investissement total)',
      targetProfitAddsPre: 'Ajoute',
      targetProfitAddsMid: 'de profit net sur vos {invested} investis → prix de vente de',
      targetProfitAddsPost: '',
      targetProfitZeroHint:
        'Laissez à 0 % pour le seuil de rentabilité pur, ou ajoutez un rendement cible.',
      listingAgentLabel: 'Commission courtier inscripteur',
      buyerAgentLabel: 'Commission courtier collaborateur',
      atTargetPrice: 'au prix cible',
      atBreakEven: 'au seuil',
      sellerClosingPctLabel: 'Taxes sur commission (TPS/TVH/TVQ) et frais %',
      totalPctFees: '({pct} de frais totaux en %)',
      fixedSellingLabel: 'Frais fixes de vente, notaire et pénalité',
      fixedSellingHelper: 'Notaire / avocat, quittance ou pénalité hypothécaire, mise en valeur, déménagement',
      taxStatusLabel: 'Traitement fiscal (ARC)',
      taxStatusAria: 'Traitement fiscal ARC',
      taxPrincipalResidence: 'Résidence principale (exonérée à 100 %)',
      taxInvestmentProperty: 'Secondaire / Locatif (inclusion à 50 %)',
      marginalTaxRateLabel: 'Taux marginal combiné (fédéral + provincial)',
      marginalTaxRateHelper: 'Inclusion ARC de 50 % = taux effectif de {effective} sur le gain en capital',
      craAcbLabel: 'Prix de base rajusté (PBR — ARC) :',
      craExemptActive: 'Exemption pour résidence principale : 100 % du gain en capital exonéré (0 $ d’impôt).',
      craFlippingWarning:
        'Détention de moins de 12 mois : vérifiez la règle anti-revente précipitée de l’ARC (imposition possible comme revenu d’entreprise).',
      craInclusionSummary: 'Inclusion de 50 % du gain en capital · taux effectif de {effective} au-delà du PBR.',
    },
    improvements: {
      intro:
        'Les améliorations permanentes augmentent la valeur et haussent votre prix de base rajusté (PBR) auprès de l’ARC, réduisant l’impôt éventuel sur le gain en capital.',
      colDescription: 'Description des travaux',
      colCategory: 'Catégorie',
      colCost: 'Coût',
      nameAria: 'Nom de la rénovation',
      namePlaceholder: 'Nom du projet',
      categoryAria: 'Catégorie de rénovation',
      costAria: 'Coût de la rénovation',
      removeAria: 'Supprimer',
      totalLabel: 'Total des améliorations majeures',
      itemSingular: 'élément',
      itemPlural: 'éléments',
      emptyTitle: 'Aucune amélioration majeure enregistrée.',
      emptyHint:
        'Ajoutez vos rénovations, remplacements de toiture ou travaux majeurs ci-dessous pour les inclure au PBR.',
      addLabel: 'Ajouter une rénovation',
      addPlaceholder: 'ex. : Sous-sol aménagé',
      addCategoryLabel: 'Catégorie',
      addCostLabel: 'Coût',
      addButton: 'Ajouter',
      quickAddLabel: 'Ajout rapide :',
      quickTemplates: {
        roof: 'Réfection de toiture',
        bath: 'Rénovation salle de bain',
        windows: 'Fenêtres écoénergétiques',
        deck: 'Terrasse / Patio',
        heatPump: 'Thermopompe grand froid',
      },
    },
    sidebar: {
      targetSalePriceHeader: 'Prix de vente cible (+{pct} de profit)',
      minBreakEvenHeader: 'Prix de vente minimal (seuil)',
      ownedSuffix: 'de détention',
      abovePurchase: 'au-dessus de l’achat',
      perYearNeeded: '/ an requis',
      targetNetProfitLabel: 'Profit net visé :',
      zeroBreakEvenLabel: 'Seuil à 0 % :',
      targetProfitMargin: 'Marge de profit cible',
      profitOnInvested: '+{profit} de profit sur {invested} investis',
      onTotalCashInvestment: 'Sur l’investissement comptant total',
      compositionAria: 'Répartition du prix de vente cible',
      segPurchase: 'Valeur initiale du bien',
      segInterest: 'Intérêts accumulés',
      segImprovements: 'Rénovations',
      segCarrying: 'Frais de détention',
      segClosing: 'Frais achat et vente',
      segTax: 'Impôt gain en capital est.',
      segProfit: 'Profit visé (+{pct})',
      rentCreditIncluded: 'Inclut un crédit de loyer équivalent de -{amount}.',
      thresholdsHeading: 'Seuils de prix de vente',
      targetPriceRow: 'Prix cible (+{pct} profit)',
      totalInvPlusProfit: 'Investissement total + {profit} de profit net',
      fullBreakEvenRow: 'Seuil complet (0 %)',
      recoversEveryDollar: 'Récupère chaque dollar dépensé',
      carryingExcludedTag: ' (détention exclue)',
      capitalBreakEvenRow: 'Seuil en capital',
      capitalBreakEvenSub: 'Achat, intérêts, travaux et frais seulement',
      walkAwayRow: 'Minimum sans débourser',
      walkAwaySub: 'Solde hypothèque et frais de vente (0 $ à payer)',
      compareHeading: 'Comparer au prix réaliste du marché',
      viewComps: 'Voir comparables',
      fullLookup: 'Recherche complète',
      manualCmaEstimate: 'Estimation manuelle',
      belowMarket: 'Sous le marché',
      upperRange: 'Haut de fourchette',
      aboveMarket: 'Au-dessus du marché',
      testRealisticInSim: 'Tester le prix réaliste au simulateur',
      changeAddress: 'Changer d’adresse',
      quickLookupHint:
        'Saisissez votre adresse canadienne pour trouver des ventes comparables récentes et vérifier si votre prix cible est réaliste.',
      addressAria: 'Adresse de la propriété pour comparaison au marché',
      addressPlaceholderCompact: 'Adresse, ville, prov. ou code postal',
      compareBtn: 'Comparer',
      testSalePrice: 'Simuler un prix de vente',
      breakEvenShort: 'Seuil',
      targetShort: 'Cible',
      simSliderAria: 'Curseur de prix de vente simulé',
      cashAtClosing: 'Produit net reçu à la clôture',
      totalCashInvested: 'Total investi de votre poche',
      estCapGainsTax: 'Impôt ARC estimé (gain en capital)',
      netProfit: 'Profit net',
      netLoss: 'Perte nette',
      breakEvenOutcome: 'Seuil exact',
      roiLabel: 'RCI',
      costProofLink: 'Preuve comptable',
      amortizationLink: 'Tableau d’amortissement',
    },
    autocomplete: {
      unavailable: 'Suggestions d’adresse indisponibles.',
      retry: 'Réessayer',
      poweredByGoogle: 'Fourni par Google',
    },
    market: {
      backToCalc: 'Retour au calculateur',
      title: 'Comparables canadiens et prix réaliste du marché',
      subtitlePre:
        'Saisissez l’adresse de votre propriété au Canada pour rechercher des ventes comparables récentes et propriétés à vendre dans le secteur, puis comparez la valeur réaliste à votre',
      targetLabelProfit: 'Prix cible (+{pct})',
      targetLabelBreakEven: 'Prix de seuil',
      breakEvenShort: 'Seuil (0 %) :',
      targetShort: 'Cible (+{pct}) :',
      addressLabel: 'Adresse civique, quartier ou code postal (Canada)',
      addressPlaceholder: 'Tapez une adresse canadienne, une ville ou un code postal...',
      searching: 'Recherche en cours...',
      searchBtn: 'Chercher des comparables',
      propertyType: 'Type de propriété',
      bedrooms: 'Chambres',
      bathrooms: 'Salles de bain',
      livingArea: 'Superficie (pi²)',
      manualOverride: 'Estimation manuelle',
      clear: 'Effacer',
      optional: 'Optionnel',
      errorTitle: 'La recherche de comparables a échoué',
      tryAgain: 'Réessayer',
      emptyTitle: 'Vérifiez comment votre prix cible se compare à votre quartier',
      emptyBodyPre: 'Entrez une adresse canadienne, un quartier ou un code postal ci-dessus puis cliquez sur',
      emptyBodyPost:
        'ClearBasis recherchera les ventes comparables récentes et inscriptions actives du secteur pour estimer une fourchette réaliste en CAD et calculer votre profit ou perte net au prix du marché.',
      manualEstimateTitle: 'Estimation manuelle réaliste',
      realisticValueTitle: 'Valeur réaliste du marché local',
      rangeLabel: 'Fourchette :',
      perSqftUnit: '/pi²',
      usingManualCma: 'Selon votre évaluation / analyse comparative manuelle',
      vsRealisticValue: '{target} vs valeur réaliste',
      posBelowMarket: 'Sous le marché — Position solide',
      posAchievable: 'À la médiane ou sous — Réaliste',
      posUpperRange: 'Haut de fourchette — Ambitieux',
      posAboveMarket: 'Au-dessus du marché — Difficile',
      posAligned: 'Aligné sur le marché',
      targetCompareText: 'Votre cible ({target}) est {pct} % {dir} de la valeur réaliste',
      aboveWord: 'au-dessus',
      belowWord: 'en dessous',
      outcomeHeading: 'Résultat si vendu au prix réaliste',
      estNetProfit: 'Profit net estimé',
      estNetLoss: 'Perte nette estimée',
      exactBreakEven: 'Seuil exact',
      atClosing: 'à la clôture',
      loadInSimulator: 'Charger le prix réaliste dans le simulateur →',
      priceBandHeading: 'Position du prix vs fourchette du quartier',
      marketBand: 'Fourchette marché',
      breakEvenLegend: 'Seuil',
      targetLegend: 'Cible',
      realisticMedian: 'Médiane réaliste :',
      compsHeading: 'Propriétés comparables à proximité',
      compsSub: 'Cliquez sur une comparable pour tester son prix dans le simulateur',
      compsCountConfidence: '{count} comparables · confiance {confidence}',
      colProperty: 'Propriété / Secteur',
      colStatus: 'Statut',
      colSpecs: 'Caractéristiques',
      colPrice: 'Prix (CAD)',
      colPricePerSqft: '$/pi²',
      colVsTarget: 'vs cible',
      bdShort: 'ch.',
      baShort: 'sdb',
      sfShort: 'pi²',
      noStreetListings:
        'Peu d’inscriptions individuelles détaillées sont ressorties; la fourchette ci-dessus repose sur les prix médians du secteur.',
      localContextHeading: 'Contexte du marché local',
      pricingTakeawayHeading: 'Analyse du prix cible',
      sourcesHeading: 'Sources du marché vérifiées',
    },
    breakdown: {
      backToCalc: 'Retour au calculateur',
      title: 'Détail complet des coûts et preuve comptable',
      subtitleProfit:
        'Rapprochement ligne par ligne démontrant qu’une vente à {price} récupère votre investissement complet plus {profit} ({pct}) de profit net.',
      subtitleBreakEven:
        'Rapprochement ligne par ligne démontrant qu’une vente à {price} récupère chaque dollar investi sans double comptage du capital.',
      perspectiveAria: 'Perspective comptable',
      cashflowTab: 'Rapprochement de trésorerie',
      economicTab: 'Coût économique cumulé',
      part1Title: '01. Total déboursé de votre poche',
      part1Sub: 'Chaque dollar payé avant le jour de la vente sur {duration}',
      downPaymentRow: 'Mise de fonds ({pct})',
      buyerClosingRow: 'Frais d’acquisition et droits de mutation',
      mortgagePaymentsRow: 'Paiements hypothécaires versés (Capital {principal} + Intérêts {interest})',
      improvementsRow: 'Améliorations majeures ({count})',
      propertyTaxesRow: 'Taxes municipales et scolaires payées',
      insuranceRow: 'Assurance habitation payée',
      condoFeesRow: 'Frais de copropriété (condo) payés',
      maintenanceRow: 'Entretien courant et autres frais',
      lessRentOffset: 'Moins : Crédit de loyer équivalent',
      netCashTarget: 'Montant net à récupérer',
      part2TitleTarget: '02. Règlement à la clôture (Vente cible +{pct})',
      part2TitleBreakEven: '02. Règlement à la clôture (Vente au seuil)',
      part2Sub: 'Déductions prélevées sur le prix de vente brut chez le notaire / avocat',
      targetSalePriceRow: 'Prix de vente cible',
      grossBreakEvenRow: 'Prix de vente brut au seuil',
      agentCommissionsRow: 'Commissions de courtage ({pct})',
      sellerClosingRow: 'Taxes sur commission et frais % ({pct})',
      fixedSellingRow: 'Frais fixes de vente, notaire et pénalité',
      mortgagePayoffRow: 'Remboursement du solde hypothécaire',
      estCapGainsTaxRow: 'Impôt ARC estimé sur gain en capital',
      cashAtClosingRow: 'Produit net reçu à la clôture',
      netProofRow: 'Profit / Perte net (Preuve)',
      econTitle: 'Décomposition économique du prix',
      econSub:
        'Puisque Mise de fonds + Capital remboursé + Solde hypothécaire égale toujours le prix d’achat initial (plus la prime SCHL financée s’il y a lieu), le seuil de rentabilité correspond au prix d’achat augmenté de tous les coûts irrécupérables.',
      origPurchaseRow: 'Prix d’achat initial',
      cmhcFinancedRow: '+ Assurance prêt SCHL (financée)',
      plusBuyerClosing: '+ Frais d’acquisition et droits de mutation',
      plusSunkInterest: '+ Intérêts hypothécaires payés',
      plusImprovements: '+ Améliorations majeures payées',
      plusCarrying: '+ Frais courants de détention ({state})',
      includedWord: 'Inclus',
      excludedWord: 'Exclus',
      plusSellingFees: '+ Commissions, taxes sur commission et frais de vente',
      plusTaxGrossUp: '+ Majoration pour impôt sur gain en capital (ARC)',
      minusRentOffset: '- Crédit de loyer équivalent',
      plusTargetProfit: '+ Marge de profit cible ({pct} sur investissement)',
      finalTargetPrice: 'Prix de vente final cible',
      minBreakEvenPrice: 'Prix de vente minimal (seuil)',
      shareHeading: 'Part du prix de vente cible / seuil',
      shareOriginalPurchase: 'Valeur initiale et SCHL',
      sharePurchaseSub: 'Mise de fonds ({down}) + Capital payé ({prin}) + Solde ({payoff})',
      shareInterest: 'Intérêts hypothécaires payés',
      shareInterestSub: '{rate} semestriel sur {duration}',
      shareImprovements: 'Améliorations majeures',
      shareUpgradesSingular: 'travail détaillé',
      shareUpgradesPlural: 'travaux détaillés',
      shareCarrying: 'Frais courants de détention',
      shareCarryingSubInc: 'Taxes foncières, assurance, condo, entretien et autres',
      shareCarryingSubExc: 'Présentement exclus du seuil de rentabilité',
      shareBuyerClosing: 'Frais d’acquisition et clôture',
      shareBuyerClosingSub: 'Droits de mutation (bienvenue), notaire et inspection',
      shareSelling: 'Commissions et frais de vente',
      shareSellingSub: '{pct} de frais en % + {fixed} fixes',
      shareTax: 'Impôt ARC estimé (gain en capital)',
      shareTaxSub: 'Taux marginal {rate} sur 50 % du gain imposable ({gain})',
      shareProfit: 'Marge de profit cible (+{pct})',
      shareProfitSub: 'Rendement de {pct} sur {invested} investis',
      craHeading: 'Feuille de calcul du PBR (ARC)',
      craIntro:
        'Les intérêts hypothécaires et l’entretien courant n’augmentent pas votre prix de base rajusté (PBR) auprès de l’ARC — seuls le prix d’achat, les frais d’acquisition (droits de mutation, notaire) et les améliorations permanentes s’y ajoutent.',
      craPurchaseClosing: 'Prix d’achat + frais d’acquisition',
      craImprovementsAdded: 'Améliorations majeures ajoutées',
      craAcbTotal: 'Prix de base rajusté (PBR)',
      craStatusRow: 'Traitement fiscal ARC',
      craExemptStatus: 'Résidence principale (exonérée à 100 %)',
      craInclusionStatus: 'Inclusion de 50 % du gain en capital',
      craTaxableGainRow: 'Gain en capital imposable (50 %)',
    },
    amortization: {
      backToCalc: 'Retour au calculateur',
      title: 'Amortissement hypothécaire canadien et évolution du seuil',
      subtitle:
        'Calculé selon la composition semestrielle canadienne pour suivre le solde, les intérêts accumulés et le prix de seuil au fil du temps.',
      downloadCsv: 'Télécharger le calendrier CSV',
      accumInterestPaid: 'Intérêts accumulés payés',
      ofPIPaid: '{pct} des {total} de C&I payés',
      cumPrincipalPaid: 'Capital cumulatif remboursé',
      ofLoanAmount: '{pct} du prêt de {loan}',
      remainingBalance: 'Solde hypothécaire restant',
      afterPayments: 'Après {duration} ({count} paiements)',
      interestImpact: 'Impact des intérêts sur le seuil',
      interestImpactSub: 'Hausse de prix requise pour couvrir les intérêts',
      chartTitle: 'Seuil de rentabilité vs solde hypothécaire (Années 1 à {years})',
      chartSub: 'Survolez une année pour consulter les seuils exacts et le solde hypothécaire',
      legendFull: 'Seuil complet',
      legendCapital: 'Seuil en capital',
      legendBalance: 'Solde restant',
      yearLabel: 'Année {year}',
      loanBalanceLabel: 'Solde hypothécaire :',
      cumInterestLabel: 'Intérêts cumulatifs :',
      chartIdleHint:
        'Prix d’achat initial : {price} · La ligne pointillée verticale indique votre durée de détention ({duration}).',
      chartAria: 'Graphique du prix de seuil de rentabilité et du solde hypothécaire dans le temps',
      tableTitle: 'Tableau d’amortissement et de remboursement',
      filterYearAria: 'Filtrer le tableau par année',
      granularityAria: 'Granularité du tableau',
      tabOwnership: 'Détention ({months} mois)',
      tabYearly: 'Sommaire annuel',
      tabMonthly: 'Mensuel par année',
      colYear: 'Année',
      colPrincipalPaid: 'Capital payé',
      colInterestPaid: 'Intérêts payés',
      colAccumInterest: 'Intérêts cum.',
      colEndingBalance: 'Solde fin',
      colFullBreakEven: 'Seuil complet',
      currentTag: '(Actuel)',
      colMonth: 'Mois',
      colScheduledPI: 'Paiement C&I',
      colPrincipal: 'Capital',
      colExtraPrincipal: 'Anticipé',
      colInterest: 'Intérêts',
      monthLabel: 'Mois {month}',
      selectedTag: '(Sélectionné)',
      emptyOwnership:
        'Indiquez plus de 0 mensualité versée dans le calculateur pour générer le tableau d’amortissement.',
    },
    scenarios: {
      backToCalc: 'Retour au calculateur',
      title: 'Sensibilité du prix de vente et horizons de détention',
      subtitle:
        'Comparez votre produit net selon différents prix d’offre, ou voyez si conserver la propriété plus longtemps améliore votre rentabilité.',
      matrix1Title: 'Matrice de sensibilité aux offres',
      matrix1Sub: 'Cliquez sur une ligne pour tester ce prix de vente dans le simulateur',
      totalCashInvested: 'Total investi de votre poche :',
      colScenario: 'Scénario',
      colSalePrice: 'Prix de vente',
      colSellingFees: 'Frais de vente',
      colEstTax: 'Impôt ARC est.',
      colCashAtClosing: 'Produit à la clôture',
      colNetProfitLoss: 'Profit / Perte net',
      colRoi: 'RCI',
      walkAwayMin: 'Minimum sans débourser',
      originalPurchase: 'Prix d’achat initial',
      belowBreakEven: '{pct} sous le seuil',
      aboveBreakEven: '{pct} au-dessus du seuil',
      capitalBreakEven: 'Seuil en capital',
      fullBreakEvenZero: 'Seuil complet (0 % profit)',
      targetSalePriceLabel: 'Prix cible (+{pct} profit)',
      statusProfit: 'Profit',
      statusLoss: 'Perte',
      statusBreakEven: 'Seuil',
      matrix2Title: 'Vendre maintenant vs conserver plus longtemps',
      matrix2Sub: 'Compare l’appréciation projetée de la propriété aux intérêts et frais de détention accumulés',
      assumedAppreciation: 'Appréciation annuelle estimée :',
      perYearShort: '/an',
      colHorizon: 'Horizon de détention',
      colProjectedValue: 'Valeur projetée',
      colRequiredBreakEven: 'Seuil requis',
      colLoanBalance: 'Solde hypothécaire',
      colProjectedOutcome: 'Résultat net projeté',
      statusSurplus: 'Surplus',
      statusShortfall: 'Déficit',
      sellToday: 'Vendre aujourd’hui',
      holdExtra: 'Conserver +{years} {unit}',
      yearSingular: 'an',
      yearPlural: 'ans',
      totalSuffix: 'au total',
    },
    documents: {
      backToCalc: 'Retour au calculateur',
      title: 'Extraction de documents et coffre infonuagique',
      subtitle:
        'Téléversez vos relevés hypothécaires, promesses d’achat, comptes de taxes municipales ou factures de rénovation pour extraire vos chiffres automatiquement et les réviser avant de les appliquer.',
      privacyTitle: 'Confidentialité : analyser et détruire',
      privacyBody:
        'Les PDF, images et relevés originaux sont analysés en mémoire serveur puis immédiatement supprimés. Seul le résumé structuré est enregistré dans votre compte infonuagique privé si vous choisissez de synchroniser.',
      dropzoneTitle: 'Déposez vos documents financiers ici ou cliquez pour parcourir',
      dropzoneHint: 'PDF, JPG, PNG, WebP, CSV ou TXT · Jusqu’à 5 fichiers (max 10 Mo chacun)',
      browseFiles: 'Choisir des fichiers',
      supportedTypesLabel: 'Idéal pour :',
      supportedExamples:
        'Relevés hypothécaires · Promesses d’achat · États des ajustements (notaire) · Comptes de taxes municipales/scolaires · Frais de copropriété · Factures de rénovation',
      stagedHeading: 'Prêts à analyser ({count}/5)',
      clearAll: 'Tout effacer',
      removeFileAria: 'Retirer le fichier',
      analyzeBtn: 'Analyser et extraire les données',
      analyzingBtn: 'Analyse en cours...',
      maxFilesError: 'Vous pouvez sélectionner jusqu’à 5 fichiers par lot.',
      fileTooLargeError: '« {name} » dépasse la limite de 10 Mo par fichier.',
      parseFailedError: 'Impossible d’analyser ces documents. Vérifiez le format et réessayez.',
      autoSaveToggle: 'Enregistrer automatiquement le résumé structuré dans mon compte infonuagique',
      reviewHeading: 'Réviser et appliquer les données extraites',
      reviewSubtitle:
        'Cochez uniquement les valeurs à transférer. Les éléments décochés ne modifieront pas votre calculateur.',
      summaryLabel: 'Résumé de l’extraction',
      warningsHeading: 'Remarques et éléments ignorés',
      fieldsHeading: 'Champs du calculateur et de la propriété ({count})',
      selectAll: 'Tout sélectionner',
      deselectAll: 'Tout désélectionner',
      colField: 'Champ',
      colCurrent: 'Actuel',
      colExtracted: 'Extrait',
      colSource: 'Source et preuve',
      colConfidence: 'Fiabilité',
      notSet: 'Non défini',
      noFieldsFound: 'Aucun champ hypothécaire ou immobilier principal n’a été détecté dans ce lot.',
      improvementsHeading: 'Rénovations et reçus ({count})',
      improvementsHint: 'Les rénovations cochées sont ajoutées à votre liste existante sans l’écraser.',
      colUpgrade: 'Travaux / Amélioration',
      colCategory: 'Catégorie',
      colCost: 'Coût (CAD)',
      applySelectedBtn: 'Appliquer la sélection au calculateur ({count})',
      appliedSuccessTitle: 'Appliqué au calculateur',
      appliedSuccessBody:
        '{fields} champ(s) mis à jour et {upgrades} rénovation(s) ajoutée(s).',
      goToCalculatorBtn: 'Voir le calculateur mis à jour',
      saveSummaryBtn: 'Sauvegarder le résumé',
      savingBtn: 'Enregistrement...',
      savedToCloudTag: 'Enregistré dans le nuage',
      discardPreviewBtn: 'Effacer l’aperçu',
      confidence: {
        High: 'Élevée',
        Medium: 'Moyenne',
        Low: 'Faible',
      },
      fieldLabels: {
        purchasePrice: 'Prix d’achat',
        downPaymentDollar: 'Mise de fonds ($)',
        buyerClosingDollar: 'Frais d’acquisition et mutation ($)',
        interestRate: 'Taux d’intérêt hypothécaire (%)',
        loanTermYears: 'Période d’amortissement (ans)',
        monthsOwned: 'Mois de détention',
        remainingBalance: 'Solde hypothécaire actuel',
        annualPropertyTax: 'Taxes municipales et scolaires annuelles',
        annualInsurance: 'Assurance habitation annuelle',
        monthlyCondoFees: 'Frais de condo / copropriété mensuels',
        fixedSellingCosts: 'Frais fixes de vente / pénalité',
        propertyAddress: 'Adresse de la propriété',
        bedrooms: 'Chambres',
        bathrooms: 'Salles de bain',
        sqft: 'Superficie habitable (pi²)',
      },
      cloudHeading: 'Stockage infonuagique privé',
      cloudSubtitle:
        'Connectez-vous avec Google pour enregistrer vos calculs et vos résumés d’extraction sur tous vos appareils.',
      signInGoogleBtn: 'Se connecter avec Google',
      signingInBtn: 'Connexion...',
      signedInAs: 'Connecté en tant que',
      signOutBtn: 'Déconnexion',
      cloudSignedOutNote:
        'Vous pouvez analyser et appliquer des documents sans compte. Connectez-vous uniquement pour la sauvegarde infonuagique.',
      saveWorkspaceHeading: 'Enregistrer le calcul actuel',
      workspaceTitlePlaceholder: 'ex. 420 rue Saint-Denis — Montréal',
      saveWorkspaceBtn: 'Sauvegarder',
      workspaceSavedToast: 'Enregistré dans votre coffre infonuagique.',
      savedWorkspacesHeading: 'Calculs enregistrés ({count})',
      noWorkspacesYet:
        'Aucun calcul enregistré. Sauvegardez vos données actuelles ci-dessus pour y accéder partout.',
      loadWorkspaceBtn: 'Charger',
      deleteBtnAria: 'Supprimer',
      breakEvenShort: 'Seuil',
      targetShort: 'Cible',
      savedExtractionsHeading: 'Historique des extractions ({count})',
      noExtractionsYet: 'Les résumés de documents sauvegardés apparaîtront ici.',
      reviewReapplyBtn: 'Réviser / Réappliquer',
      statusApplied: 'Appliqué',
      statusPending: 'À réviser',
      statusArchived: 'Archivé',
      fieldsShort: '{count} champs',
      upgradesShort: '{count} travaux',
      cloudErrorFallback: 'Erreur de synchronisation infonuagique. Veuillez réessayer.',
    },
    ynab: {
      backToCalc: 'Retour au calculateur',
      title: 'Connecteur YNAB',
      subtitle:
        'Connectez votre budget YNAB en lecture seule, associez vos catégories résidentielles aux champs ClearBasis et préremplissez vos taxes, paiements hypothécaires, frais courants et rénovations.',
      readOnlyNote:
        'Accès OAuth en lecture seule — ClearBasis ne modifie jamais votre budget YNAB et conserve les jetons uniquement côté serveur pendant votre session active.',
      connectTitle: 'Connecter votre compte YNAB',
      connectBody:
        'Autorisez l’accès en lecture seule pour importer vos budgets, catégories, soldes de prêt et dépenses résidentielles.',
      connectBtn: 'Connecter YNAB',
      connectingBtn: 'En attente de YNAB...',
      disconnectBtn: 'Déconnecter',
      connectedStatus: 'Connecté à YNAB (lecture seule)',
      popupBlockedError:
        'Votre navigateur a bloqué la fenêtre de connexion YNAB. Veuillez autoriser les fenêtres contextuelles pour ce site et réessayer.',
      notConfiguredTitle: 'Identifiants OAuth YNAB requis',
      notConfiguredBody:
        'Avant de vous connecter, créez une application OAuth YNAB et ajoutez YNAB_CLIENT_ID et YNAB_CLIENT_SECRET dans Paramètres > Secrets.',
      redirectUriLabel: 'URL de redirection OAuth',
      copyUriBtn: 'Copier l’URL',
      copiedUriBtn: 'Copiée',
      setupStepsTitle: 'Configuration rapide',
      setupStep1: 'Ouvrez les paramètres développeur YNAB (app.ynab.com/settings/developer) et créez une application OAuth.',
      setupStep2: 'Collez l’URL de redirection ci-dessous dans les paramètres de votre application OAuth YNAB.',
      setupStep3: 'Ajoutez YNAB_CLIENT_ID et YNAB_CLIENT_SECRET dans Paramètres > Secrets, puis cliquez sur Connecter YNAB.',
      budgetLabel: 'Budget YNAB',
      refreshBtn: 'Actualiser',
      loadingBudgets: 'Chargement de vos budgets YNAB...',
      noBudgetsFound: 'Aucun budget trouvé dans votre compte YNAB.',
      dateRangeLabel: 'Période des transactions',
      rangeLast12m: '12 derniers mois',
      rangeYtd: 'Depuis le début de l’année',
      rangeLast24m: '24 derniers mois',
      rangeAllTime: '5 dernières années',
      rangeCustom: 'Personnalisée',
      sinceLabel: 'Du',
      untilLabel: 'Au',
      mortgageAccountLabel: 'Compte hypothécaire / prêt YNAB (optionnel)',
      mortgageAccountNone: 'Aucun (conserver le solde manuel)',
      mortgageAccountHint:
        'Sélectionnez un compte de prêt suivi dans YNAB pour importer le solde hypothécaire restant et le taux d’intérêt enregistré.',
      includeMortgageMonthsLabel:
        'Estimer aussi les mois de détention à partir des mois distincts avec paiements hypothécaires',
      mappingHeading: 'Associer vos catégories YNAB à ClearBasis',
      mappingSubtitle:
        'Indiquez à quelle dépense correspond chaque catégorie YNAB. Vos associations sont mémorisées automatiquement pour ce budget.',
      searchCategoriesPlaceholder: 'Filtrer les catégories ou groupes...',
      showMappedOnly: 'Associées seulement',
      showHiddenCategories: 'Afficher masquées',
      autoSuggestBtn: 'Suggérer automatiquement',
      clearMappingsBtn: 'Tout effacer',
      mappedCountSummary: '{count} associée(s) sur {total} catégories',
      colCategoryGroup: 'Groupe de catégories',
      colYnabCategory: 'Catégorie YNAB',
      colCurrentActivity: 'Activité du mois',
      colMapsTo: 'Champ ClearBasis',
      colUpgradeType: 'Type de travaux',
      noCategoriesMatch: 'Aucune catégorie ne correspond au filtre actuel.',
      improvementModeLabel: 'Mode d’importation des rénovations',
      modeByCategory: 'Grouper par catégorie YNAB',
      modeByTransaction: 'Transactions individuelles',
      minAmountLabel: 'Min. ($)',
      previewBtn: 'Calculer l’aperçu depuis YNAB',
      previewingBtn: 'Synchronisation des transactions...',
      previewHeading: 'Réviser et appliquer les montants YNAB',
      previewSubtitle:
        'Vérifiez chaque montant calculé avant de préremplir votre modèle de seuil de rentabilité ClearBasis.',
      transactionsScanned: '{count} transactions analysées',
      windowMonthsLabel: 'Période de {months} mois',
      mortgageSummaryTitle: 'Sommaire des paiements hypothécaires associés',
      mortgageTotalPaid: 'Total payé en hypothèque',
      mortgageAvgMonthly: 'Paiement mensuel moyen',
      mortgageDistinctMonths: 'Mois de paiement distincts',
      fieldsPreviewHeading: 'Dépenses et hypothèque ({count})',
      improvementsPreviewHeading: 'Rénovations importées de YNAB ({count})',
      improvementsModeReplaceNote: 'Les éléments cochés sont ajoutés à votre liste de travaux.',
      replaceExistingImprovements: 'Remplacer la liste actuelle de travaux au lieu d’ajouter',
      colField: 'Champ du calculateur',
      colCurrentValue: 'Actuel',
      colYnabValue: 'Depuis YNAB',
      colDetails: 'Base de calcul',
      colUpgrade: 'Rénovation',
      colSourceCat: 'Catégorie YNAB / Date',
      colCost: 'Coût (CAD)',
      annualizedTag: 'Annualisé',
      noPreviewMatches:
        'Aucune dépense n’a été trouvée pour vos catégories associées sur cette période.',
      selectAll: 'Tout sélectionner',
      deselectAll: 'Tout désélectionner',
      applySelectedBtn: 'Préremplir le calculateur ({count})',
      appliedTitle: 'Données YNAB appliquées au calculateur',
      appliedBody: '{fields} champ(s) mis à jour et {upgrades} rénovation(s) importée(s).',
      goToCalculatorBtn: 'Voir le calculateur mis à jour',
      targets: {
        ignore: 'Ne pas importer',
        annualPropertyTax: 'Taxes foncières annuelles ($/an)',
        annualInsurance: 'Assurance habitation annuelle ($/an)',
        monthlyCondoFees: 'Frais de condo / copropriété ($/mois)',
        monthlyMaintenance: 'Entretien et réparations ($/mois)',
        monthlyOtherCarrying: 'Autres frais courants / services ($/mois)',
        mortgagePayment: 'Paiements hypothécaires (suivi et mois)',
        extraMonthlyPrincipal: 'Capital supplémentaire mensuel ($/mois)',
        lumpSumPrincipal: 'Remboursement forfaitaire de capital ($)',
        buyerClosingDollar: 'Frais d’acquisition / notaire / bienvenue ($)',
        fixedSellingCosts: 'Frais fixes de vente / mise en valeur ($)',
        improvement: 'Rénovation / amélioration majeure ($)',
      },
      previewFieldLabels: {
        annualPropertyTax: 'Taxes municipales et scolaires annuelles',
        annualInsurance: 'Assurance habitation annuelle',
        monthlyCondoFees: 'Frais de condo mensuels',
        monthlyMaintenance: 'Entretien et réparations mensuels',
        monthlyOtherCarrying: 'Autres frais courants mensuels',
        monthsOwned: 'Mois de détention (paiements hypothécaires)',
        extraMonthlyPrincipal: 'Capital supplémentaire mensuel',
        lumpSumPrincipal: 'Remboursement forfaitaire de capital',
        buyerClosingDollar: 'Frais d’acquisition et de mutation',
        fixedSellingCosts: 'Frais fixes de vente',
        remainingBalance: 'Solde hypothécaire restant',
        interestRate: 'Taux d’intérêt hypothécaire (%)',
      },
    },
  },
};

export function interpolate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) =>
    vars[key] !== undefined ? String(vars[key]) : `{${key}}`
  );
}
