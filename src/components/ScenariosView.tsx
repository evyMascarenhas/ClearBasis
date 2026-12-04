import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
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
  const [annualAppreciationRate, setAnnualAppreciationRate] = useState(4.0);

  const base = metrics.fullBreakEvenPrice;

  const pricePoints = [
    { label: 'Walk-Away Minimum', price: metrics.walkAwayPrice, isBenchmark: true },
    { label: 'Original Purchase Price', price: metrics.purchasePrice, isBenchmark: true },
    { label: '-10% Below Break-Even', price: base * 0.9, isBenchmark: false },
    { label: '-5% Below Break-Even', price: base * 0.95, isBenchmark: false },
    { label: 'Capital Break-Even', price: metrics.capitalBreakEvenPrice, isBenchmark: true },
    {
      label: 'Full Break-Even (0% Profit)',
      price: base,
      isBenchmark: true,
      isPrimary: metrics.targetProfitMarginPercent === 0,
    },
    ...(metrics.targetProfitMarginPercent > 0
      ? [
          {
            label: `Target Sale Price (+${formatPercent(metrics.targetProfitMarginPercent, 1)} Profit)`,
            price: metrics.targetSalePrice,
            isBenchmark: true,
            isPrimary: true,
          },
        ]
      : []),
    { label: '+5% Above Break-Even', price: base * 1.05, isBenchmark: false },
    { label: '+10% Above Break-Even', price: base * 1.1, isBenchmark: false },
    { label: '+15% Above Break-Even', price: base * 1.15, isBenchmark: false },
    { label: '+25% Above Break-Even', price: base * 1.25, isBenchmark: false },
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
    adjustedTaxBasis: metrics.adjustedTaxBasis,
    taxExclusion: metrics.taxExclusionAmount,
    capitalGainsTaxRate: inputs.capitalGainsTaxRate,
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
      adjustedTaxBasis: futureMetrics.adjustedTaxBasis,
      taxExclusion: futureMetrics.taxExclusionAmount,
      capitalGainsTaxRate: inputs.capitalGainsTaxRate,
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
          Back to Calculator
        </button>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Sale Price Sensitivity &amp; Holding Horizons
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Compare net proceeds across potential offer prices, or see whether holding longer improves
          your break-even position.
        </p>
      </div>

      {/* Matrix 1: Sale Price Sensitivity */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Offer Price Sensitivity Matrix
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any scenario row to load that sale price into the calculator simulator
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500 tabular-nums">
            Total cash invested: {formatCurrency(metrics.totalCashInvestedFull)}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4 text-left">Scenario</th>
                <th className="py-3 px-4 text-right">Sale Price</th>
                <th className="py-3 px-4 text-right">Selling Fees</th>
                <th className="py-3 px-4 text-right">Est. Tax</th>
                <th className="py-3 px-4 text-right">Cash at Closing</th>
                <th className="py-3 px-4 text-right">Net Profit / Loss</th>
                <th className="py-3 px-4 text-right">ROI</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {pricePoints.map((pt) => {
                const res = evaluateSalePrice(pt.price, evalShared);
                const isProfit = res.netProfitLoss > 250;
                const isLoss = res.netProfitLoss < -250;
                const statusWord = isProfit ? 'Profit' : isLoss ? 'Loss' : 'Break-Even';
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
                    <td className="px-4 text-left text-slate-900 whitespace-nowrap">
                      {pt.label}
                    </td>
                    <td className="px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatCurrency(res.salePrice)}
                    </td>
                    <td className="px-4 text-right font-mono text-slate-600 tabular-nums">
                      -{formatCurrency(res.totalSellingCosts)}
                    </td>
                    <td className="px-4 text-right font-mono text-slate-600 tabular-nums">
                      {res.estimatedCapitalGainsTax > 0
                        ? `-${formatCurrency(res.estimatedCapitalGainsTax)}`
                        : '$0'}
                    </td>
                    <td className="px-4 text-right font-mono text-slate-900 tabular-nums">
                      {formatCurrency(res.cashAtClosingAfterTax)}
                    </td>
                    <td className={`px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${statusColor}`}>
                      {formatCurrency(res.netProfitLoss, true)}{' '}
                      <span className="font-sans text-[11px] font-normal ml-1">({statusWord})</span>
                    </td>
                    <td className={`px-4 text-right font-mono tabular-nums ${statusColor}`}>
                      {formatPercent(res.roiPercent, 1, true)}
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
            <h2 className="text-base font-semibold text-slate-900">
              Sell Now vs. Hold Longer Projection
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Compares projected home appreciation against accumulating interest and ownership costs
            </p>
          </div>

          <div className="flex items-center gap-3 min-w-[240px]">
            <label
              htmlFor="appreciation-rate-slider"
              className="text-xs font-medium text-slate-700 whitespace-nowrap"
            >
              Assumed appreciation:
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
            <span className="text-xs font-mono font-semibold text-teal-800 tabular-nums w-12 text-right">
              {annualAppreciationRate.toFixed(1)}%/yr
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                <th className="py-3 px-4 text-left">Holding Horizon</th>
                <th className="py-3 px-4 text-right">Projected Home Value</th>
                <th className="py-3 px-4 text-right">Required Break-Even</th>
                <th className="py-3 px-4 text-right">Loan Balance</th>
                <th className="py-3 px-4 text-right">Cash at Closing</th>
                <th className="py-3 px-4 text-right">Projected Net Outcome</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs sm:text-sm">
              {horizonRows.map((row) => {
                const isProfit = row.netProfitLoss > 250;
                const isLoss = row.netProfitLoss < -250;
                const statusWord = isProfit ? 'Surplus' : isLoss ? 'Shortfall' : 'Break-Even';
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
                      {row.extraYrs === 0 ? 'Sell Today' : `Hold +${row.extraYrs} ${row.extraYrs === 1 ? 'Year' : 'Years'}`}{' '}
                      <span className="text-xs text-slate-500 font-mono">
                        ({formatMonthsAsDuration(row.futureMonths)} total)
                      </span>
                    </td>
                    <td className="px-4 text-right font-mono font-medium text-slate-900 tabular-nums">
                      {formatCurrency(row.projectedMarketValue)}
                    </td>
                    <td className="px-4 text-right font-mono text-teal-800 tabular-nums">
                      {formatCurrency(row.breakEvenPrice)}
                    </td>
                    <td className="px-4 text-right font-mono text-slate-600 tabular-nums">
                      {formatCurrency(row.remainingBalance)}
                    </td>
                    <td className="px-4 text-right font-mono text-slate-900 tabular-nums">
                      {formatCurrency(row.cashAtClosing)}
                    </td>
                    <td className={`px-4 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${statusColor}`}>
                      {formatCurrency(row.netProfitLoss, true)}{' '}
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
