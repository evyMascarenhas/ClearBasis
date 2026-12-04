import React from 'react';
import { ArrowLeft, ExternalLink, RefreshCw, Search } from 'lucide-react';
import {
  ActiveView,
  BreakEvenMetrics,
  CalculatorInputs,
  MarketCompsReport,
  PropertyProfile,
  PropertyType,
} from '../types/calculator';
import {
  evaluateSalePrice,
  formatCurrency,
  formatPercent,
} from '../utils/calculations';
import { AddressAutocompleteInput } from './AddressAutocompleteInput';

interface MarketCompsViewProps {
  inputs: CalculatorInputs;
  metrics: BreakEvenMetrics;
  profile: PropertyProfile;
  report: MarketCompsReport | null;
  isLoading: boolean;
  error: string | null;
  mapsEnabled: boolean;
  onUpdateProfile: (patch: Partial<PropertyProfile>) => void;
  onSearchComps: () => void;
  onLoadPriceIntoSimulator: (price: number) => void;
  onNavigateView: (view: ActiveView) => void;
}

const PROPERTY_TYPES: PropertyType[] = [
  'Single Family',
  'Condo / Townhome',
  'Multi-Family',
  'Other',
];

export function MarketCompsView({
  inputs,
  metrics,
  profile,
  report,
  isLoading,
  error,
  mapsEnabled,
  onUpdateProfile,
  onSearchComps,
  onLoadPriceIntoSimulator,
  onNavigateView,
}: MarketCompsViewProps) {
  const hasProfitTarget = metrics.targetProfitMarginPercent > 0;
  const targetPrice = hasProfitTarget ? metrics.targetSalePrice : metrics.fullBreakEvenPrice;
  const targetLabel = hasProfitTarget
    ? `Target Price (+${formatPercent(metrics.targetProfitMarginPercent, 1)})`
    : 'Break-Even Price';

  const effectiveRealisticPrice =
    profile.manualRealisticPrice !== null && profile.manualRealisticPrice > 0
      ? profile.manualRealisticPrice
      : report?.estimatedMedian ?? null;

  const isManualOverride =
    profile.manualRealisticPrice !== null && profile.manualRealisticPrice > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (profile.address.trim().length < 3 || isLoading) return;
    onSearchComps();
  };

  // Outcome if sold at the realistic market estimate
  const realisticOutcome =
    effectiveRealisticPrice !== null
      ? evaluateSalePrice(effectiveRealisticPrice, {
          purchasePrice: metrics.purchasePrice,
          monthsOwned: inputs.monthsOwned,
          listingAgentPercent: inputs.listingAgentPercent,
          buyerAgentPercent: inputs.buyerAgentPercent,
          sellerClosingPercent: inputs.sellerClosingPercent,
          fixedSellingCosts: inputs.fixedSellingCosts,
          remainingBalance: metrics.remainingBalance,
          adjustedTaxBasis: metrics.adjustedTaxBasis,
          taxExclusion: metrics.taxExclusionAmount,
          capitalGainsTaxRate: inputs.capitalGainsTaxRate,
          totalCashOutOfPocket: metrics.totalCashInvestedFull,
          rentOffsetCredit: metrics.rentOffsetCredit,
        })
      : null;

  // Comparison delta: Target vs Realistic
  const priceGapDollar =
    effectiveRealisticPrice !== null ? targetPrice - effectiveRealisticPrice : 0;
  const priceGapPercent =
    effectiveRealisticPrice !== null && effectiveRealisticPrice > 0
      ? (priceGapDollar / effectiveRealisticPrice) * 100
      : 0;

  // Market position verdict (never conveyed by color alone)
  let positionLabel = 'Aligned with Market';
  let positionColor = 'text-teal-800';
  if (effectiveRealisticPrice !== null) {
    const highBound = report && !isManualOverride ? report.estimatedHigh : effectiveRealisticPrice * 1.05;
    const lowBound = report && !isManualOverride ? report.estimatedLow : effectiveRealisticPrice * 0.95;

    if (targetPrice <= lowBound) {
      positionLabel = 'Below Market — Strong Position';
      positionColor = 'text-emerald-700';
    } else if (targetPrice <= effectiveRealisticPrice) {
      positionLabel = 'At or Below Median — Achievable';
      positionColor = 'text-emerald-700';
    } else if (targetPrice <= highBound) {
      positionLabel = 'Upper Market Range — Competitive';
      positionColor = 'text-amber-700';
    } else {
      positionLabel = 'Above Market — Stretch Target';
      positionColor = 'text-red-600';
    }
  }

  // Range track geometry (only when we have a realistic price)
  const rangeLow = report && !isManualOverride ? report.estimatedLow : (effectiveRealisticPrice ?? 0) * 0.92;
  const rangeHigh = report && !isManualOverride ? report.estimatedHigh : (effectiveRealisticPrice ?? 0) * 1.08;
  const scaleValues = [
    rangeLow,
    rangeHigh,
    effectiveRealisticPrice ?? 0,
    metrics.fullBreakEvenPrice,
    targetPrice,
  ].filter((v) => v > 0);
  const scaleMin = scaleValues.length > 0 ? Math.min(...scaleValues) * 0.94 : 0;
  const scaleMax = scaleValues.length > 0 ? Math.max(...scaleValues) * 1.06 : 1;
  const toPct = (v: number) =>
    scaleMax > scaleMin ? Math.max(0, Math.min(100, ((v - scaleMin) / (scaleMax - scaleMin)) * 100)) : 50;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => onNavigateView('calculator')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 hover:underline mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            Back to Calculator
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Market Comps &amp; Realistic Price Comparison
          </h1>
          <p className="text-sm text-slate-600 mt-1 max-w-2xl">
            Enter your property address to search recent comparable sales and active listings in the
            area, then compare realistic neighborhood pricing against your{' '}
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatCurrency(targetPrice)}
            </span>{' '}
            {targetLabel.toLowerCase()}.
          </p>
        </div>

        <div className="text-right text-xs text-slate-500 tabular-nums">
          <div>
            Break-Even (0%):{' '}
            <strong className="font-mono text-slate-900">
              {formatCurrency(metrics.fullBreakEvenPrice)}
            </strong>
          </div>
          {hasProfitTarget && (
            <div className="mt-0.5">
              Target (+{formatPercent(metrics.targetProfitMarginPercent, 1)}):{' '}
              <strong className="font-mono text-emerald-700">
                {formatCurrency(metrics.targetSalePrice)}
              </strong>
            </div>
          )}
        </div>
      </div>

      {/* Address & Specs Search Panel */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
            <div className="lg:col-span-9 space-y-1.5">
              <label
                htmlFor="property-address-input"
                className="block text-sm font-medium text-slate-800"
              >
                Property Street Address, Neighborhood, or ZIP Code
              </label>
              <AddressAutocompleteInput
                id="property-address-input"
                value={profile.address}
                onChange={(address) => onUpdateProfile({ address })}
                placeholder="Start typing an address, neighborhood, or ZIP code..."
                mapsEnabled={mapsEnabled}
                size="default"
              />
            </div>

            <div className="lg:col-span-3">
              <button
                type="submit"
                disabled={isLoading || profile.address.trim().length < 3}
                className="w-full h-11 inline-flex items-center justify-center gap-2 px-5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 disabled:bg-slate-300 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-700"
              >
                {isLoading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Searching Comps...
                  </>
                ) : (
                  <>
                    <Search className="w-4 h-4" aria-hidden="true" />
                    Search Area Comps
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Optional Property Specs for Tighter Matching */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-4 pt-2 border-t border-slate-100">
            <div className="space-y-1">
              <label htmlFor="comp-prop-type" className="block text-xs font-medium text-slate-600">
                Property Type
              </label>
              <select
                id="comp-prop-type"
                value={profile.propertyType}
                onChange={(e) =>
                  onUpdateProfile({ propertyType: e.target.value as PropertyType })
                }
                className="w-full h-9 px-2.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-teal-700 focus:outline-none"
              >
                {PROPERTY_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="comp-beds" className="block text-xs font-medium text-slate-600">
                Bedrooms
              </label>
              <input
                id="comp-beds"
                type="number"
                min={0}
                max={20}
                step={1}
                value={profile.bedrooms}
                onChange={(e) =>
                  onUpdateProfile({ bedrooms: Math.max(0, parseInt(e.target.value, 10) || 0) })
                }
                className="w-full h-9 px-2.5 text-xs font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="comp-baths" className="block text-xs font-medium text-slate-600">
                Bathrooms
              </label>
              <input
                id="comp-baths"
                type="number"
                min={0}
                max={20}
                step={0.5}
                value={profile.bathrooms}
                onChange={(e) =>
                  onUpdateProfile({ bathrooms: Math.max(0, parseFloat(e.target.value) || 0) })
                }
                className="w-full h-9 px-2.5 text-xs font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="comp-sqft" className="block text-xs font-medium text-slate-600">
                Living Area (sq ft)
              </label>
              <input
                id="comp-sqft"
                type="number"
                min={0}
                max={50000}
                step={50}
                value={profile.sqft}
                onChange={(e) =>
                  onUpdateProfile({ sqft: Math.max(0, parseInt(e.target.value, 10) || 0) })
                }
                className="w-full h-9 px-2.5 text-xs font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-teal-700 focus:outline-none"
              />
            </div>

            <div className="col-span-2 sm:col-span-4 lg:col-span-1 space-y-1">
              <div className="flex items-center justify-between gap-1">
                <label
                  htmlFor="manual-realistic-price"
                  className="block text-xs font-medium text-slate-600 truncate"
                >
                  Manual CMA Override
                </label>
                {isManualOverride && (
                  <button
                    type="button"
                    onClick={() => onUpdateProfile({ manualRealisticPrice: null })}
                    className="text-[11px] text-teal-700 hover:underline cursor-pointer shrink-0"
                  >
                    Clear
                  </button>
                )}
              </div>
              <div className="relative">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                  $
                </span>
                <input
                  id="manual-realistic-price"
                  type="number"
                  min={0}
                  step={5000}
                  placeholder="Optional"
                  value={profile.manualRealisticPrice ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value;
                    if (raw === '') {
                      onUpdateProfile({ manualRealisticPrice: null });
                    } else {
                      const val = parseFloat(raw);
                      onUpdateProfile({
                        manualRealisticPrice: Number.isNaN(val) ? null : Math.max(0, val),
                      });
                    }
                  }}
                  className="w-full h-9 pl-6 pr-2.5 text-xs font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-teal-700 focus:outline-none"
                />
              </div>
            </div>
          </div>
        </form>
      </section>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="bg-white border border-red-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <div className="text-sm font-semibold text-red-700">
              Market lookup could not be completed
            </div>
            <p className="text-xs text-slate-600">{error}</p>
          </div>
          <button
            type="button"
            onClick={onSearchComps}
            disabled={isLoading || profile.address.trim().length < 3}
            className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Try Again
          </button>
        </div>
      )}

      {/* Loading Skeleton State */}
      {isLoading && (
        <div className="space-y-6 animate-pulse" aria-live="polite" aria-busy="true">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="h-4 w-52 bg-slate-200 rounded" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
              <div className="space-y-2">
                <div className="h-3 w-28 bg-slate-100 rounded" />
                <div className="h-8 w-40 bg-slate-200 rounded" />
                <div className="h-3 w-48 bg-slate-100 rounded" />
              </div>
              <div className="space-y-2">
                <div className="h-3 w-32 bg-slate-100 rounded" />
                <div className="h-8 w-36 bg-slate-200 rounded" />
                <div className="h-3 w-44 bg-slate-100 rounded" />
              </div>
              <div className="space-y-2">
                <div className="h-3 w-36 bg-slate-100 rounded" />
                <div className="h-8 w-36 bg-slate-200 rounded" />
                <div className="h-3 w-44 bg-slate-100 rounded" />
              </div>
            </div>
            <div className="h-3 w-full bg-slate-100 rounded-full mt-4" />
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <div className="h-4 w-64 bg-slate-200 rounded" />
            </div>
            <div className="divide-y divide-slate-100 p-4 space-y-3">
              {[1, 2, 3, 4].map((row) => (
                <div key={row} className="h-9 bg-slate-100 rounded" />
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Empty State */}
      {!isLoading && effectiveRealisticPrice === null && !error && (
        <div className="bg-white border border-slate-200 rounded-xl px-6 py-12 text-center space-y-3">
          <h2 className="text-base font-semibold text-slate-900">
            Check how your target price stacks up against your neighborhood
          </h2>
          <p className="text-sm text-slate-500 max-w-xl mx-auto leading-relaxed">
            Enter a street address, neighborhood, or ZIP code above and click{' '}
            <strong className="text-slate-700 font-medium">Search Area Comps</strong>. ClearBasis
            will search recent comparable sales and active listings nearby to calculate a realistic
            market range and show your exact profit or loss at local market value.
          </p>
        </div>
      )}

      {/* Populated Comparison Results */}
      {!isLoading && effectiveRealisticPrice !== null && realisticOutcome && (
        <div className="space-y-6">
          {/* Primary Comparison Panel */}
          <section className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
            {/* 3-Column Comparison Strip */}
            <div className="p-6 grid grid-cols-1 md:grid-cols-3 gap-6 md:divide-x divide-slate-100">
              {/* Column 1: Realistic Market Value */}
              <div className="space-y-1">
                <div className="text-xs font-medium text-slate-500">
                  {isManualOverride ? 'Manual Realistic Estimate' : 'Realistic Local Market Value'}
                </div>
                <div className="text-3xl font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(effectiveRealisticPrice)}
                </div>
                <div className="text-xs text-slate-600 tabular-nums space-y-0.5">
                  {report && !isManualOverride ? (
                    <>
                      <div>
                        Range: {formatCurrency(report.estimatedLow)} –{' '}
                        {formatCurrency(report.estimatedHigh)}
                      </div>
                      <div className="text-slate-500">
                        {report.normalizedArea}
                        {report.medianPricePerSqft ? ` · $${report.medianPricePerSqft}/sq ft` : ''}
                        {` · ${report.marketCondition}`}
                      </div>
                    </>
                  ) : (
                    <div>Using your manual appraisal / CMA estimate</div>
                  )}
                </div>
              </div>

              {/* Column 2: Target vs. Realistic Gap */}
              <div className="md:pl-6 space-y-1">
                <div className="text-xs font-medium text-slate-500">
                  {targetLabel} vs. Realistic Value
                </div>
                <div
                  className={`text-3xl font-mono font-semibold tabular-nums ${positionColor}`}
                >
                  {formatCurrency(priceGapDollar, true)}
                </div>
                <div className="text-xs tabular-nums space-y-0.5">
                  <div className={`font-semibold ${positionColor}`}>{positionLabel}</div>
                  <div className="text-slate-500">
                    Your target ({formatCurrency(targetPrice)}) is{' '}
                    {Math.abs(priceGapPercent).toFixed(1)}%{' '}
                    {priceGapDollar >= 0 ? 'above' : 'below'} realistic value
                  </div>
                </div>
              </div>

              {/* Column 3: Financial Outcome at Realistic Price */}
              <div className="md:pl-6 space-y-1">
                <div className="text-xs font-medium text-slate-500">
                  Outcome If Sold at Realistic Price
                </div>
                <div
                  className={`text-3xl font-mono font-semibold tabular-nums ${
                    realisticOutcome.netProfitLoss > 250
                      ? 'text-emerald-700'
                      : realisticOutcome.netProfitLoss < -250
                      ? 'text-red-600'
                      : 'text-teal-800'
                  }`}
                >
                  {formatCurrency(realisticOutcome.netProfitLoss, true)}
                </div>
                <div className="text-xs text-slate-600 tabular-nums space-y-1">
                  <div>
                    {realisticOutcome.netProfitLoss > 250
                      ? 'Estimated Net Profit'
                      : realisticOutcome.netProfitLoss < -250
                      ? 'Estimated Net Loss'
                      : 'Exact Break-Even'}{' '}
                    ({formatPercent(realisticOutcome.roiPercent, 1, true)} ROI) ·{' '}
                    {formatCurrency(realisticOutcome.cashAtClosingAfterTax)} wired at closing
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onLoadPriceIntoSimulator(Math.round(effectiveRealisticPrice));
                      onNavigateView('calculator');
                    }}
                    className="text-teal-700 hover:text-teal-900 font-medium hover:underline cursor-pointer"
                  >
                    Load realistic price in calculator simulator →
                  </button>
                </div>
              </div>
            </div>

            {/* Visual Price Band Scale */}
            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-900">
                  Price Position vs. Neighborhood Range
                </span>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3 h-2 bg-slate-300 rounded-xs inline-block" aria-hidden="true" />
                    Market Band ({formatCurrency(rangeLow)}–{formatCurrency(rangeHigh)})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 bg-slate-800 rounded-full inline-block" aria-hidden="true" />
                    Break-Even ({formatCurrency(metrics.fullBreakEvenPrice)})
                  </span>
                  {hasProfitTarget && (
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 bg-teal-700 rounded-full inline-block" aria-hidden="true" />
                      Target ({formatCurrency(metrics.targetSalePrice)})
                    </span>
                  )}
                </div>
              </div>

              <div className="pt-5 pb-3">
                <div className="relative h-3 bg-slate-100 rounded-full">
                  {/* Shaded realistic neighborhood band */}
                  <div
                    className="absolute top-0 bottom-0 bg-slate-300/80 rounded-full"
                    style={{
                      left: `${toPct(rangeLow)}%`,
                      width: `${Math.max(2, toPct(rangeHigh) - toPct(rangeLow))}%`,
                    }}
                  />

                  {/* Realistic median vertical tick */}
                  <div
                    className="absolute -top-1.5 -bottom-1.5 w-0.5 bg-slate-600"
                    style={{ left: `${toPct(effectiveRealisticPrice)}%` }}
                    title={`Realistic Median: ${formatCurrency(effectiveRealisticPrice)}`}
                  />

                  {/* Break-even marker */}
                  <div
                    className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3.5 h-3.5 rounded-full bg-slate-900 border-2 border-white shadow-xs"
                    style={{ left: `${toPct(metrics.fullBreakEvenPrice)}%` }}
                    title={`Full Break-Even: ${formatCurrency(metrics.fullBreakEvenPrice)}`}
                  />

                  {/* Target sale price marker (when profit margin > 0) */}
                  {hasProfitTarget && (
                    <div
                      className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full bg-teal-700 border-2 border-white shadow-sm"
                      style={{ left: `${toPct(metrics.targetSalePrice)}%` }}
                      title={`Target Sale Price: ${formatCurrency(metrics.targetSalePrice)}`}
                    />
                  )}
                </div>

                <div className="mt-2 flex justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                  <span>{formatCurrency(scaleMin)}</span>
                  <span className="text-slate-600">
                    Realistic Median: {formatCurrency(effectiveRealisticPrice)}
                  </span>
                  <span>{formatCurrency(scaleMax)}</span>
                </div>
              </div>
            </div>
          </section>

          {/* Comparable Homes Table (when search report returned comps) */}
          {report && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Comparable Homes Nearby
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Click any comparable sale to test its price in the calculator simulator
                    </p>
                  </div>
                  <span className="text-xs text-slate-500">
                    {report.comparables.length} comparables · {report.confidence} confidence
                  </span>
                </div>

                {report.comparables.length > 0 ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                          <th className="py-3 px-4 text-left">Property / Area</th>
                          <th className="py-3 px-3 text-left">Status</th>
                          <th className="py-3 px-3 text-right">Specs</th>
                          <th className="py-3 px-4 text-right">Price</th>
                          <th className="py-3 px-3 text-right">$/Sq Ft</th>
                          <th className="py-3 px-4 text-right">vs. Target</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
                        {report.comparables.map((comp, idx) => {
                          const diffVsTarget = comp.price - targetPrice;
                          const specsText = [
                            comp.beds !== null ? `${comp.beds} bd` : null,
                            comp.baths !== null ? `${comp.baths} ba` : null,
                            comp.sqft !== null ? `${comp.sqft.toLocaleString('en-US')} sf` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ');

                          return (
                            <tr
                              key={`${comp.address}-${idx}`}
                              onClick={() => {
                                onLoadPriceIntoSimulator(comp.price);
                                onNavigateView('calculator');
                              }}
                              className="hover:bg-slate-50 transition-colors cursor-pointer"
                            >
                              <td className="py-3 px-4 text-left align-top">
                                <div className="font-medium text-slate-900">{comp.address}</div>
                                <div className="text-xs text-slate-500 mt-0.5">
                                  {[comp.dateLabel, comp.distanceOrArea, comp.notes]
                                    .filter(Boolean)
                                    .join(' · ')}
                                </div>
                              </td>
                              <td className="py-3 px-3 text-left align-top whitespace-nowrap text-xs font-medium text-slate-700">
                                {comp.status}
                              </td>
                              <td className="py-3 px-3 text-right align-top whitespace-nowrap font-mono text-xs text-slate-600 tabular-nums">
                                {specsText || '—'}
                              </td>
                              <td className="py-3 px-4 text-right align-top whitespace-nowrap font-mono font-semibold text-slate-900 tabular-nums">
                                {formatCurrency(comp.price)}
                              </td>
                              <td className="py-3 px-3 text-right align-top whitespace-nowrap font-mono text-xs text-slate-600 tabular-nums">
                                {comp.pricePerSqft ? `$${comp.pricePerSqft}` : '—'}
                              </td>
                              <td
                                className={`py-3 px-4 text-right align-top whitespace-nowrap font-mono text-xs font-medium tabular-nums ${
                                  diffVsTarget >= 0 ? 'text-emerald-700' : 'text-red-600'
                                }`}
                              >
                                {formatCurrency(diffVsTarget, true)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="p-6 text-sm text-slate-500">
                    Individual street-level listings were limited in search results; the realistic
                    range above is grounded in area median benchmarks.
                  </div>
                )}
              </div>

              {/* Right Column: Market Commentary & Verified Sources */}
              <div className="lg:col-span-4 space-y-6">
                <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Local Market Context
                    </h2>
                    <p className="text-xs text-slate-600 mt-2 leading-relaxed">{report.summary}</p>
                  </div>

                  <div className="pt-4 border-t border-slate-100">
                    <h3 className="text-xs font-semibold text-slate-900">
                      Pricing Takeaway
                    </h3>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      {report.pricingAdvice}
                    </p>
                  </div>
                </div>

                {report.sources.length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Grounded Market Sources
                    </h2>
                    <ul className="divide-y divide-slate-100 text-xs">
                      {report.sources.slice(0, 6).map((src) => (
                        <li key={src.uri} className="py-2">
                          <a
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-teal-800 hover:underline break-words"
                          >
                            <span className="line-clamp-1">{src.title}</span>
                            <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
