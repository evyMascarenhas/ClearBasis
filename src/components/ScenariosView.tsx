import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';
import { interpolate } from '../i18n/translations';
import { ActiveView, BreakEvenMetrics, CalculatorInputs } from '../types/calculator';
import {
  calculateBreakEvenMetrics,
  evaluateSalePrice,
  formatCurrency,
  formatMonthsAsDuration,
  formatPercent,
} from '../utils/calculations';

interface ScenariosViewProps {
  inputs: CalculatorInputs;
  metrics: BreakEvenMetrics;
  onSelectSimulatedPrice: (price: number) => void;
  onNavigateView: (view: ActiveView) => void;
}

export function ScenariosView({
  inputs,
  metrics,
  onSelectSimulatedPrice,
  onNavigateView,
}: ScenariosViewProps) {
  const { locale, t } = useLocale();
  const fmt = (val: number, sign = false) => formatCurrency(val, sign, locale);
  const fmtPct = (val: number, dec = 1, sign = false) => formatPercent(val, dec, sign, locale);
  const fmtDur = (months: number) => formatMonthsAsDuration(months, locale);

  const [annualAppreciationRate, setAnnualAppreciationRate] = useState(4.0);

  const base = metrics.fullBreakEvenPrice;

  const pricePoints = [
    { label: t.scenarios.walkAwayMin, price: metrics.walkAwayPrice, isBenchmark: true },
    { label: t.scenarios.originalPurchase, price: metrics.purchasePrice, isBenchmark: true },
    {
      label: interpolate(t.scenarios.belowBreakEven, { pct: '-10%' }),
      price: base * 0.9,
      isBenchmark: false,
    },
    {
      label: interpolate(t.scenarios.belowBreakEven, { pct: '-5%' }),
      price: base * 0.95,
      isBenchmark: false,
    },
    { label: t.scenarios.capitalBreakEven, price: metrics.capitalBreakEvenPrice, isBenchmark: true },
    {
      label: t.scenarios.fullBreakEvenZero,
      price: base,
      isBenchmark: true,
      isPrimary: metrics.targetProfitMarginPercent === 0,
    },
    ...(metrics.targetProfitMarginPercent > 0
      ? [
          {
            label: interpolate(t.scenarios.targetSalePriceLabel, {
              pct: fmtPct(metrics.targetProfitMarginPercent, 1),
            }),
            price: metrics.targetSalePrice,
            isBenchmark: true,
            isPrimary: true,
          },
        ]
      : []),
    {
      label: interpolate(t.scenarios.aboveBreakEven, { pct: '+5%' }),
      price: base * 1.05,
      isBenchmark: false,
    },
    {
      label: interpolate(t.scenarios.aboveBreakEven, { pct: '+10%' }),
      price: base * 1.1,
      isBenchmark: false,
    },
    {
      label: interpolate(t.scenarios.aboveBreakEven, { pct: '+15%' }),
      price: base * 1.15,
      isBenchmark: false,
    },
    {
      label: interpolate(t.scenarios.aboveBreakEven, { pct: '+25%' }),
      price: base * 1.25,
      isBenchmark: false,
    },
  ]
    .filter((p) => p.price > 0)
    .sort((a, b) => a.price - b.price);

  const evalShared = {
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
  };

  // Hold vs. Sell Horizon Matrix (+0, +1, +2, +3, +5, +7 years)
  const additionalYearsList = [0, 1, 2, 3, 5, 7];
  const horizonRows = additionalYearsList.map((extraYrs) => {
    const futureMonths = inputs.monthsOwned + extraYrs * 12;
    const futureMetrics =
      extraYrs === 0
        ? metrics
        : calculateBreakEvenMetrics({
            ...inputs,
            monthsOwned: futureMonths,
            useCustomBalanceOverride: false,
          });

    const totalYears = futureMonths / 12;
    const projectedMarketValue =
      metrics.purchasePrice * Math.pow(1 + annualAppreciationRate / 100, totalYears);

    const outcomeAtProjected = evaluateSalePrice(projectedMarketValue, {
      purchasePrice: futureMetrics.purchasePrice,
      monthsOwned: futureMonths,
      listingAgentPercent: inputs.listingAgentPercent,
      buyerAgentPercent: inputs.buyerAgentPercent,
      sellerClosingPercent: inputs.sellerClosingPercent,
      fixedSellingCosts: inputs.fixedSellingCosts,
      remainingBalance: futureMetrics.remainingBalance,
      adjustedCostBase: futureMetrics.adjustedCostBase,
      isPrincipalResidenceExempt: futureMetrics.isPrincipalResidenceExempt,
      marginalTaxRate: inputs.marginalTaxRate,
      totalCashOutOfPocket: futureMetrics.totalCashInvestedFull,
      rentOffsetCredit: futureMetrics.rentOffsetCredit,
    });

    return {
      extraYrs,
      futureMonths,
      projectedMarketValue,
      breakEvenPrice: futureMetrics.fullBreakEvenPrice,
      remainingBalance: futureMetrics.remainingBalance,
      netProfitLoss: outcomeAtProjected.netProfitLoss,
      cashAtClosing: outcomeAtProjected.cashAtClosingAfterTax,
    };
  });

  return (
    <div className="space-y-8">
      <div>
        <button
          type="button"
          onClick={() => onNavigateView('calculator')}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 hover:underline mb-2 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          {t.scenarios.backToCalc}
        </button>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          {t.scenarios.title}
        </h1>
        <p className="text-sm text-slate-600 mt-1">{t.scenarios.subtitle}</p>
      </div>

      {/* Matrix 1: Sale Price Sensitivity */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{t.scenarios.matrix1Title}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{t.scenarios.matrix1Sub}</p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            {t.scenarios.totalCashInvested} {fmt(metrics.totalCashInvestedFull)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4 text-left">{t.scenarios.colScenario}</th>
                <th className="py-3 px-4 text-right">{t.scenarios.colSalePrice}</th>
                <th className="py-3 px-4 text-right">{t.scenarios.colSellingFees}</th>
                <th className="py-3 px-4 text-right">{t.scenarios.colEstTax}</th>
                <th className="py-3 px-4 text-right">{t.scenarios.colCashAtClosing}</th>
                <th className="py-3 px-4 text-right">{t.scenarios.colNetProfitLoss}</th>
                <th className="py-3 px-4 text-right">{t.scenarios.colRoi}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {pricePoints.map((pt) => {
                const res = evaluateSalePrice(pt.price, evalShared);
                const isProfit = res.netProfitLoss > 250;
                const isLoss = res.netProfitLoss < -250;
                const statusWord = isProfit
                  ? t.scenarios.statusProfit
                  : isLoss
                  ? t.scenarios.statusLoss
                  : t.scenarios.statusBreakEven;
                const statusColor = isProfit
                  ? 'text-emerald-700'
                  : isLoss
                  ? 'text-red-600'
                  : 'text-teal-800';

                return (
                  <tr
                    key={`${pt.label}-${Math.round(pt.price)}`}
                    onClick={() => {
                      onSelectSimulatedPrice(Math.round(pt.price));
                      onNavigateView('calculator');
                    }}
                    className={`h-11 transition-colors hover:bg-slate-50 cursor-pointer ${
                      pt.isPrimary ? 'bg-teal-50/60 font-medium' : ''
                    }`}
                  >
                    <td className="px-4 text-left text-slate-900 whitespace-nowrap">{pt.label}</td>
                    <td className="px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {fmt(res.salePrice)}
                    </td>
                    <td className="px-4 text-right font-mono text-slate-600 tabular-nums">
                      -{fmt(res.totalSellingCosts)}
                    </td>
                    <td className="px-4 text-right font-mono text-slate-600 tabular-nums">
                      {res.estimatedCapitalGainsTax > 0
                        ? `-${fmt(res.estimatedCapitalGainsTax)}`
                        : fmt(0)}
                    </td>
                    <td className="px-4 text-right font-mono text-slate-900 tabular-nums">
                      {fmt(res.cashAtClosingAfterTax)}
                    </td>
                    <td
                      className={`px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${statusColor}`}
                    >
                      {fmt(res.netProfitLoss, true)}{' '}
                      <span className="font-sans text-[11px] font-normal ml-1">({statusWord})</span>
                    </td>
                    <td className={`px-4 text-right font-mono tabular-nums ${statusColor}`}>
                      {fmtPct(res.roiPercent, 1, true)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Matrix 2: Hold vs. Sell Projection */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">{t.scenarios.matrix2Title}</h2>
            <p className="text-xs text-slate-500 mt-0.5">{t.scenarios.matrix2Sub}</p>
          </div>

          <div className="flex items-center gap-3 min-w-[240px]">
            <label
              htmlFor="appreciation-rate-slider"
              className="text-xs font-medium text-slate-700 whitespace-nowrap"
            >
              {t.scenarios.assumedAppreciation}
            </label>
            <input
              id="appreciation-rate-slider"
              type="range"
              min={0}
              max={10}
              step={0.5}
              value={annualAppreciationRate}
              onChange={(e) => setAnnualAppreciationRate(Number(e.target.value))}
              className="w-28"
            />
            <span className="text-xs font-mono font-semibold text-teal-800 tabular-nums w-16 text-right">
              {fmtPct(annualAppreciationRate, 1)}
              {t.scenarios.perYearShort}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4 text-left">{t.scenarios.colHorizon}</th>
                <th className="py-3 px-4 text-right">{t.scenarios.colProjectedValue}</th>
                <th className="py-3 px-4 text-right">{t.scenarios.colRequiredBreakEven}</th>
                <th className="py-3 px-4 text-right">{t.scenarios.colLoanBalance}</th>
                <th className="py-3 px-4 text-right">{t.scenarios.colCashAtClosing}</th>
                <th className="py-3 px-4 text-right">{t.scenarios.colProjectedOutcome}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {horizonRows.map((row) => {
                const isProfit = row.netProfitLoss > 250;
                const isLoss = row.netProfitLoss < -250;
                const statusWord = isProfit
                  ? t.scenarios.statusSurplus
                  : isLoss
                  ? t.scenarios.statusShortfall
                  : t.scenarios.statusBreakEven;
                const statusColor = isProfit
                  ? 'text-emerald-700'
                  : isLoss
                  ? 'text-red-600'
                  : 'text-teal-800';

                return (
                  <tr
                    key={row.extraYrs}
                    className={`h-11 hover:bg-slate-50 ${
                      row.extraYrs === 0 ? 'bg-slate-50/70 font-medium' : ''
                    }`}
                  >
                    <td className="px-4 text-left text-slate-900 whitespace-nowrap">
                      {row.extraYrs === 0
                        ? t.scenarios.sellToday
                        : interpolate(t.scenarios.holdExtra, {
                            years: row.extraYrs,
                            unit:
                              row.extraYrs === 1
                                ? t.scenarios.yearSingular
                                : t.scenarios.yearPlural,
                          })}{' '}
                      <span className="text-xs text-slate-500 font-mono">
                        ({fmtDur(row.futureMonths)} {t.scenarios.totalSuffix})
                      </span>
                    </td>
                    <td className="px-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                      {fmt(row.projectedMarketValue)}
                    </td>
                    <td className="px-4 text-right font-mono text-teal-800 tabular-nums">
                      {fmt(row.breakEvenPrice)}
                    </td>
                    <td className="px-4 text-right font-mono text-slate-600 tabular-nums">
                      {fmt(row.remainingBalance)}
                    </td>
                    <td className="px-4 text-right font-mono text-slate-900 tabular-nums">
                      {fmt(row.cashAtClosing)}
                    </td>
                    <td
                      className={`px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${statusColor}`}
                    >
                      {fmt(row.netProfitLoss, true)}{' '}
                      <span className="font-sans text-[11px] font-normal ml-1">({statusWord})</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
