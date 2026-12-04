import React from 'react';
import { ArrowRight, RefreshCw, Search } from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';
import { interpolate } from '../i18n/translations';
import {
  ActiveView,
  BreakEvenMetrics,
  CalculatorInputs,
  MarketCompsReport,
  PropertyProfile,
} from '../types/calculator';
import {
  evaluateSalePrice,
  formatCurrency,
  formatMonthsAsDuration,
  formatPercent,
} from '../utils/calculations';
import { AddressAutocompleteInput } from './AddressAutocompleteInput';

interface BreakEvenSidebarProps {
  inputs: CalculatorInputs;
  metrics: BreakEvenMetrics;
  simulatedPrice: number;
  propertyProfile: PropertyProfile;
  marketReport: MarketCompsReport | null;
  isLoadingMarket: boolean;
  mapsEnabled: boolean;
  onSimulatedPriceChange: (price: number) => void;
  onTargetProfitMarginChange: (percent: number) => void;
  onUpdatePropertyAddress: (address: string) => void;
  onQuickSearchMarket: () => void;
  onNavigateView: (view: ActiveView) => void;
}

const SIDEBAR_MARGIN_PRESETS = [0, 5, 10, 15, 20];

export function BreakEvenSidebar({
  inputs,
  metrics,
  simulatedPrice,
  propertyProfile,
  marketReport,
  isLoadingMarket,
  mapsEnabled,
  onSimulatedPriceChange,
  onTargetProfitMarginChange,
  onUpdatePropertyAddress,
  onQuickSearchMarket,
  onNavigateView,
}: BreakEvenSidebarProps) {
  const { locale, t } = useLocale();
  const fmt = (val: number, sign = false) => formatCurrency(val, sign, locale);
  const fmtPct = (val: number, dec = 1, sign = false) => formatPercent(val, dec, sign, locale);
  const fmtDur = (months: number) => formatMonthsAsDuration(months, locale);

  const hasProfitTarget = metrics.targetProfitMarginPercent > 0;
  const activeHeadlinePrice = hasProfitTarget ? metrics.targetSalePrice : metrics.fullBreakEvenPrice;
  const activeHeadlineDetails = hasProfitTarget
    ? metrics.targetSaleDetails
    : metrics.fullBreakEvenDetails;

  const realisticPrice =
    propertyProfile.manualRealisticPrice !== null && propertyProfile.manualRealisticPrice > 0
      ? propertyProfile.manualRealisticPrice
      : marketReport?.estimatedMedian ?? null;
  const marketGapDollar = realisticPrice !== null ? activeHeadlinePrice - realisticPrice : 0;
  const marketGapPercent =
    realisticPrice !== null && realisticPrice > 0 ? (marketGapDollar / realisticPrice) * 100 : 0;

  const handleQuickLookupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (propertyProfile.address.trim().length < 3 || isLoadingMarket) return;
    onQuickSearchMarket();
  };

  const simResult = evaluateSalePrice(simulatedPrice, {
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

  // Composition bar segments at active headline sale price
  const rawSegments = [
    {
      key: 'purchase',
      label: t.sidebar.segPurchase,
      amount: Math.max(0, metrics.purchasePrice + metrics.cmhcInsuranceAmount - metrics.rentOffsetCredit),
      color: 'bg-slate-800',
    },
    {
      key: 'interest',
      label: t.sidebar.segInterest,
      amount: metrics.totalInterestPaid,
      color: 'bg-teal-700',
    },
    {
      key: 'improvements',
      label: t.sidebar.segImprovements,
      amount: metrics.totalImprovements,
      color: 'bg-teal-500',
    },
    {
      key: 'carrying',
      label: t.sidebar.segCarrying,
      amount: metrics.activeCarryingCosts,
      color: 'bg-amber-500',
    },
    {
      key: 'closing',
      label: t.sidebar.segClosing,
      amount: metrics.buyerClosingDollar + activeHeadlineDetails.totalSellingCosts,
      color: 'bg-slate-400',
    },
    {
      key: 'tax',
      label: t.sidebar.segTax,
      amount: activeHeadlineDetails.estimatedCapitalGainsTax,
      color: 'bg-rose-500',
    },
    ...(hasProfitTarget
      ? [
          {
            key: 'profit',
            label: interpolate(t.sidebar.segProfit, {
              pct: fmtPct(metrics.targetProfitMarginPercent, 1),
            }),
            amount: metrics.targetProfitDollar,
            color: 'bg-emerald-600',
          },
        ]
      : []),
  ].filter((s) => s.amount > 0.5);

  const segmentTotal = rawSegments.reduce((sum, s) => sum + s.amount, 0) || 1;

  // Slider bounds for test sale price
  const sliderMin = Math.max(
    0,
    Math.floor((Math.min(metrics.walkAwayPrice, metrics.purchasePrice) * 0.85) / 1000) * 1000
  );
  const sliderMax = Math.max(
    sliderMin + 50000,
    Math.ceil((Math.max(activeHeadlinePrice, metrics.purchasePrice) * 1.35) / 1000) * 1000
  );

  const isProfit = simResult.netProfitLoss > 250;
  const isLoss = simResult.netProfitLoss < -250;
  const outcomeLabel = isProfit
    ? t.sidebar.netProfit
    : isLoss
    ? t.sidebar.netLoss
    : t.sidebar.breakEvenOutcome;
  const outcomeTextColor = isProfit
    ? 'text-emerald-700'
    : isLoss
    ? 'text-red-600'
    : 'text-teal-800';

  return (
    <aside className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200 lg:sticky lg:top-24">
      {/* Primary Focal Anchor */}
      <div className="p-6">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs font-medium text-slate-500">
            {hasProfitTarget
              ? interpolate(t.sidebar.targetSalePriceHeader, {
                  pct: fmtPct(metrics.targetProfitMarginPercent, 1),
                })
              : t.sidebar.minBreakEvenHeader}
          </span>
          <span className="text-xs text-slate-500 tabular-nums">
            {fmtDur(inputs.monthsOwned)} {t.sidebar.ownedSuffix}
          </span>
        </div>

        <div
          className="mt-2 text-4xl sm:text-[2.65rem] leading-none font-semibold font-mono tabular-nums text-slate-900 tracking-tight"
          data-testid="breakeven-price"
        >
          {fmt(activeHeadlinePrice)}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 tabular-nums">
          <span className="font-mono font-medium text-slate-900">
            {fmt(activeHeadlineDetails.appreciationDollar, true)} (
            {fmtPct(activeHeadlineDetails.appreciationPercent, 1, true)})
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span>{t.sidebar.abovePurchase}</span>
          {inputs.monthsOwned >= 6 && (
            <>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                {fmtPct(activeHeadlineDetails.annualizedAppreciationPercent, 1)}{' '}
                {t.sidebar.perYearNeeded}
              </span>
            </>
          )}
        </div>

        {hasProfitTarget && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs tabular-nums">
            <span className="text-emerald-700 font-medium">
              {t.sidebar.targetNetProfitLabel} {fmt(metrics.targetProfitDollar, true)}
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-slate-500">
              {t.sidebar.zeroBreakEvenLabel}{' '}
              <strong className="font-mono text-slate-800">
                {fmt(metrics.fullBreakEvenPrice)}
              </strong>
            </span>
          </div>
        )}

        {/* Quick Target Profit Margin Control */}
        <div className="mt-4 pt-4 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="sidebar-profit-margin"
              className="text-xs font-semibold text-slate-800"
            >
              {t.sidebar.targetProfitMargin}
            </label>
            <div className="flex items-center gap-1">
              {SIDEBAR_MARGIN_PRESETS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => onTargetProfitMarginChange(pct)}
                  className={`px-1.5 py-0.5 text-[11px] font-mono rounded transition-colors cursor-pointer whitespace-nowrap ${
                    inputs.targetProfitMarginPercent === pct
                      ? 'bg-teal-700 text-white font-medium'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative w-24 shrink-0">
              <input
                id="sidebar-profit-margin"
                type="number"
                inputMode="decimal"
                min={0}
                max={200}
                step={0.5}
                value={
                  Number.isFinite(inputs.targetProfitMarginPercent)
                    ? inputs.targetProfitMarginPercent
                    : 0
                }
                onChange={(e) => {
                  const parsed = parseFloat(e.target.value);
                  onTargetProfitMarginChange(
                    Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(200, parsed))
                  );
                }}
                className="w-full h-8 pl-2.5 pr-6 text-xs font-mono font-medium tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded-md focus:bg-white focus:border-teal-700 focus:outline-none"
              />
              <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                %
              </span>
            </div>
            <span className="text-xs text-slate-500 tabular-nums truncate">
              {hasProfitTarget
                ? interpolate(t.sidebar.profitOnInvested, {
                    profit: fmt(metrics.targetProfitDollar),
                    invested: fmt(metrics.totalCashInvestedFull),
                  })
                : t.sidebar.onTotalCashInvestment}
            </span>
          </div>
        </div>

        {/* Cost Composition Bar */}
        <div className="mt-5">
          <div
            className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100"
            role="img"
            aria-label={t.sidebar.compositionAria}
          >
            {rawSegments.map((seg) => (
              <div
                key={seg.key}
                className={`${seg.color} h-full transition-all duration-200`}
                style={{ width: `${(seg.amount / segmentTotal) * 100}%` }}
                title={`${seg.label}: ${fmt(seg.amount)}`}
              />
            ))}
          </div>

          <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
            {rawSegments.map((seg) => (
              <div key={seg.key} className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-xs shrink-0 ${seg.color}`}
                  />
                  <span className="text-slate-600 truncate">{seg.label}</span>
                </div>
                <span className="font-mono text-slate-900 tabular-nums shrink-0">
                  {fmt(seg.amount)}
                </span>
              </div>
            ))}
          </div>
          {metrics.rentOffsetCredit > 0 && (
            <p className="mt-2 text-xs text-teal-800 tabular-nums">
              {interpolate(t.sidebar.rentCreditIncluded, { amount: fmt(metrics.rentOffsetCredit) })}
            </p>
          )}
        </div>
      </div>

      {/* Sale Price Benchmarks */}
      <div className="p-6 space-y-3">
        <h3 className="text-xs font-semibold text-slate-900">{t.sidebar.thresholdsHeading}</h3>

        <div className="divide-y divide-slate-100 text-sm">
          {hasProfitTarget && (
            <div className="py-2 flex items-center justify-between gap-3">
              <div>
                <div className="font-medium text-emerald-800">
                  {interpolate(t.sidebar.targetPriceRow, {
                    pct: fmtPct(metrics.targetProfitMarginPercent, 1),
                  })}
                </div>
                <div className="text-xs text-slate-500">
                  {interpolate(t.sidebar.totalInvPlusProfit, {
                    profit: fmt(metrics.targetProfitDollar),
                  })}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onSimulatedPriceChange(Math.round(metrics.targetSalePrice))}
                className="font-mono font-semibold text-emerald-700 hover:underline tabular-nums cursor-pointer shrink-0"
              >
                {fmt(metrics.targetSalePrice)}
              </button>
            </div>
          )}

          <div className="py-2 flex items-center justify-between gap-3">
            <div>
              <div className="font-medium text-slate-900">{t.sidebar.fullBreakEvenRow}</div>
              <div className="text-xs text-slate-500">
                {t.sidebar.recoversEveryDollar}
                {!inputs.includeCarryingCosts && t.sidebar.carryingExcludedTag}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSimulatedPriceChange(Math.round(metrics.fullBreakEvenPrice))}
              className="font-mono font-semibold text-teal-800 hover:underline tabular-nums cursor-pointer shrink-0"
            >
              {fmt(metrics.fullBreakEvenPrice)}
            </button>
          </div>

          <div className="py-2 flex items-center justify-between gap-3">
            <div>
              <div className="font-medium text-slate-800">{t.sidebar.capitalBreakEvenRow}</div>
              <div className="text-xs text-slate-500">{t.sidebar.capitalBreakEvenSub}</div>
            </div>
            <button
              type="button"
              onClick={() => onSimulatedPriceChange(Math.round(metrics.capitalBreakEvenPrice))}
              className="font-mono font-medium text-slate-800 hover:text-teal-800 hover:underline tabular-nums cursor-pointer shrink-0"
            >
              {fmt(metrics.capitalBreakEvenPrice)}
            </button>
          </div>

          <div className="py-2 flex items-center justify-between gap-3">
            <div>
              <div className="font-medium text-slate-800">{t.sidebar.walkAwayRow}</div>
              <div className="text-xs text-slate-500">{t.sidebar.walkAwaySub}</div>
            </div>
            <button
              type="button"
              onClick={() => onSimulatedPriceChange(Math.round(metrics.walkAwayPrice))}
              className="font-mono font-medium text-slate-800 hover:text-teal-800 hover:underline tabular-nums cursor-pointer shrink-0"
            >
              {fmt(metrics.walkAwayPrice)}
            </button>
          </div>
        </div>
      </div>

      {/* Market Reality Check */}
      <div className="p-6 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-slate-900">{t.sidebar.compareHeading}</h3>
          <button
            type="button"
            onClick={() => onNavigateView('market')}
            className="text-xs font-medium text-teal-700 hover:text-teal-900 hover:underline cursor-pointer whitespace-nowrap"
          >
            {realisticPrice !== null ? t.sidebar.viewComps : t.sidebar.fullLookup}
          </button>
        </div>

        {realisticPrice !== null ? (
          <div className="space-y-2.5 text-sm">
            <div className="flex items-baseline justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs text-slate-500 truncate">
                  {marketReport ? marketReport.normalizedArea : t.sidebar.manualCmaEstimate}
                </div>
                <div className="font-mono font-semibold text-slate-900 tabular-nums text-base">
                  {fmt(realisticPrice)}
                </div>
              </div>
              <div className="text-right shrink-0">
                <div
                  className={`text-xs font-semibold ${
                    marketGapDollar <= 0
                      ? 'text-emerald-700'
                      : marketReport && activeHeadlinePrice <= marketReport.estimatedHigh
                      ? 'text-amber-700'
                      : 'text-red-600'
                  }`}
                >
                  {marketGapDollar <= 0
                    ? t.sidebar.belowMarket
                    : marketReport && activeHeadlinePrice <= marketReport.estimatedHigh
                    ? t.sidebar.upperRange
                    : t.sidebar.aboveMarket}
                </div>
                <div className="text-xs font-mono text-slate-600 tabular-nums">
                  {fmt(marketGapDollar, true)} ({fmtPct(marketGapPercent, 1, true)})
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 text-xs">
              <button
                type="button"
                onClick={() => onSimulatedPriceChange(Math.round(realisticPrice))}
                className="text-teal-700 hover:text-teal-900 font-medium hover:underline cursor-pointer"
              >
                {t.sidebar.testRealisticInSim}
              </button>
              <button
                type="button"
                onClick={() => onNavigateView('market')}
                className="text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
              >
                {t.sidebar.changeAddress}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleQuickLookupSubmit} className="space-y-2">
            <p className="text-xs text-slate-500 leading-relaxed">{t.sidebar.quickLookupHint}</p>
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <AddressAutocompleteInput
                  id="sidebar-address-input"
                  ariaLabel={t.sidebar.addressAria}
                  value={propertyProfile.address}
                  onChange={onUpdatePropertyAddress}
                  placeholder={t.sidebar.addressPlaceholderCompact}
                  mapsEnabled={mapsEnabled}
                  size="compact"
                />
              </div>
              <button
                type="submit"
                disabled={isLoadingMarket || propertyProfile.address.trim().length < 3}
                className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 disabled:opacity-50 border border-teal-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isLoadingMarket ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Search className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {t.sidebar.compareBtn}
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Interactive Test Sale Price Simulator */}
      <div className="p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="simulate-sale-price"
            className="text-xs font-semibold text-slate-900"
          >
            {t.sidebar.testSalePrice}
          </label>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => onSimulatedPriceChange(Math.round(metrics.fullBreakEvenPrice))}
              className="text-teal-700 hover:text-teal-900 hover:underline cursor-pointer whitespace-nowrap"
            >
              {t.sidebar.breakEvenShort}
            </button>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            {hasProfitTarget ? (
              <button
                type="button"
                onClick={() => onSimulatedPriceChange(Math.round(metrics.targetSalePrice))}
                className="text-emerald-700 hover:text-emerald-900 hover:underline cursor-pointer whitespace-nowrap"
              >
                {t.sidebar.targetShort}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onSimulatedPriceChange(Math.round(metrics.fullBreakEvenPrice * 1.1))}
                className="text-teal-700 hover:text-teal-900 hover:underline cursor-pointer whitespace-nowrap"
              >
                +10%
              </button>
            )}
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <button
              type="button"
              onClick={() => onSimulatedPriceChange(Math.round(activeHeadlinePrice * 1.15))}
              className="text-teal-700 hover:text-teal-900 hover:underline cursor-pointer whitespace-nowrap"
            >
              +15%
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-mono text-slate-400">
              $
            </span>
            <input
              id="simulate-sale-price"
              type="number"
              min={0}
              step={2500}
              value={Math.round(simulatedPrice)}
              onChange={(e) =>
                onSimulatedPriceChange(Math.max(0, parseFloat(e.target.value) || 0))
              }
              className="w-full h-10 pl-7 pr-3 text-base font-mono font-semibold tabular-nums text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
            />
          </div>

          <input
            type="range"
            aria-label={t.sidebar.simSliderAria}
            min={sliderMin}
            max={sliderMax}
            step={1000}
            value={Math.min(sliderMax, Math.max(sliderMin, Math.round(simulatedPrice)))}
            onChange={(e) => onSimulatedPriceChange(Number(e.target.value))}
            className="w-full"
          />
          <div className="flex justify-between text-[11px] font-mono text-slate-400 tabular-nums">
            <span>{fmt(sliderMin)}</span>
            <span>{fmt(sliderMax)}</span>
          </div>
        </div>

        {/* Live Simulation Readout */}
        <div className="pt-2 space-y-2 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-600">{t.sidebar.cashAtClosing}</span>
            <span className="font-mono font-medium text-slate-900 tabular-nums">
              {fmt(simResult.cashAtClosingAfterTax)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-600">{t.sidebar.totalCashInvested}</span>
            <span className="font-mono text-slate-700 tabular-nums">
              {fmt(metrics.totalCashInvestedFull)}
            </span>
          </div>

          {simResult.estimatedCapitalGainsTax > 0 && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-600">{t.sidebar.estCapGainsTax}</span>
              <span className="font-mono text-rose-700 tabular-nums">
                -{fmt(simResult.estimatedCapitalGainsTax)}
              </span>
            </div>
          )}

          <div className="pt-2.5 mt-2 border-t border-slate-200 flex items-baseline justify-between gap-2">
            <div>
              <span className={`font-semibold ${outcomeTextColor}`}>{outcomeLabel}</span>
              <span className="ml-2 text-xs font-mono text-slate-500 tabular-nums">
                ({fmtPct(simResult.roiPercent, 1, true)} {t.sidebar.roiLabel})
              </span>
            </div>
            <span className={`text-lg font-mono font-semibold tabular-nums ${outcomeTextColor}`}>
              {fmt(simResult.netProfitLoss, true)}
            </span>
          </div>
        </div>

        <div className="pt-2 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onNavigateView('breakdown')}
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-900 transition-colors cursor-pointer"
          >
            <span>{t.sidebar.costProofLink}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onNavigateView('amortization')}
            className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-teal-800 transition-colors cursor-pointer"
          >
            <span>{t.sidebar.amortizationLink}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  );
}
