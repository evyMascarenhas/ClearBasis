import { ArrowRight } from 'lucide-react';
import { ActiveView, BreakEvenMetrics, CalculatorInputs } from '../types/calculator';
import {
  evaluateSalePrice,
  formatCurrency,
  formatMonthsAsDuration,
  formatPercent,
} from '../utils/calculations';

interface BreakEvenSidebarProps {
  inputs: CalculatorInputs;
  metrics: BreakEvenMetrics;
  simulatedPrice: number;
  onSimulatedPriceChange: (price: number) => void;
  onNavigateView: (view: ActiveView) => void;
}

export function BreakEvenSidebar({
  inputs,
  metrics,
  simulatedPrice,
  onSimulatedPriceChange,
  onNavigateView,
}: BreakEvenSidebarProps) {
  const { fullBreakEvenPrice, fullBreakEvenDetails } = metrics;

  const simResult = evaluateSalePrice(simulatedPrice, {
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
  });

  // Composition bar segments at full break-even
  const rawSegments = [
    {
      key: 'purchase',
      label: 'Original Home Value',
      amount: Math.max(0, metrics.purchasePrice - metrics.rentOffsetCredit),
      color: 'bg-slate-800',
    },
    {
      key: 'interest',
      label: 'Mortgage Interest',
      amount: metrics.totalInterestPaid,
      color: 'bg-teal-700',
    },
    {
      key: 'improvements',
      label: 'Improvements',
      amount: metrics.totalImprovements,
      color: 'bg-teal-500',
    },
    {
      key: 'carrying',
      label: 'Ownership Costs',
      amount: metrics.activeCarryingCosts,
      color: 'bg-amber-500',
    },
    {
      key: 'closing',
      label: 'Buy & Sell Fees',
      amount: metrics.buyerClosingDollar + fullBreakEvenDetails.totalSellingCosts,
      color: 'bg-slate-400',
    },
    {
      key: 'tax',
      label: 'Est. Cap Gains Tax',
      amount: fullBreakEvenDetails.estimatedCapitalGainsTax,
      color: 'bg-rose-500',
    },
  ].filter((s) => s.amount > 0.5);

  const segmentTotal = rawSegments.reduce((sum, s) => sum + s.amount, 0) || 1;

  // Slider bounds for test sale price
  const sliderMin = Math.max(
    0,
    Math.floor(Math.min(metrics.walkAwayPrice, metrics.purchasePrice) * 0.85 / 1000) * 1000
  );
  const sliderMax = Math.max(
    sliderMin + 50000,
    Math.ceil(Math.max(fullBreakEvenPrice, metrics.purchasePrice) * 1.35 / 1000) * 1000
  );

  const isProfit = simResult.netProfitLoss > 250;
  const isLoss = simResult.netProfitLoss < -250;
  const outcomeLabel = isProfit ? 'Net Profit' : isLoss ? 'Net Loss' : 'Break-Even';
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
            Minimum Break-Even Sale Price
          </span>
          <span className="text-xs text-slate-500 tabular-nums">
            {formatMonthsAsDuration(inputs.monthsOwned)} owned
          </span>
        </div>

        <div
          className="mt-2 text-4xl sm:text-[2.65rem] leading-none font-semibold font-mono tabular-nums text-slate-900 tracking-tight"
          data-testid="breakeven-price"
        >
          {formatCurrency(fullBreakEvenPrice)}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-600 tabular-nums">
          <span className="font-mono font-medium text-slate-900">
            {formatCurrency(fullBreakEvenDetails.appreciationDollar, true)} (
            {formatPercent(fullBreakEvenDetails.appreciationPercent, 1, true)})
          </span>
          <span aria-hidden="true" className="text-slate-300">
            ·
          </span>
          <span>above purchase</span>
          {inputs.monthsOwned >= 6 && (
            <>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span>
                {formatPercent(fullBreakEvenDetails.annualizedAppreciationPercent, 1)} / yr needed
              </span>
            </>
          )}
        </div>

        {/* Cost Composition Bar */}
        <div className="mt-5">
          <div
            className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100"
            role="img"
            aria-label="Break-even sale price composition bar"
          >
            {rawSegments.map((seg) => (
              <div
                key={seg.key}
                className={`${seg.color} h-full transition-all duration-200`}
                style={{ width: `${(seg.amount / segmentTotal) * 100}%` }}
                title={`${seg.label}: ${formatCurrency(seg.amount)}`}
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
                  {formatCurrency(seg.amount)}
                </span>
              </div>
            ))}
          </div>
          {metrics.rentOffsetCredit > 0 && (
            <p className="mt-2 text-xs text-teal-800 tabular-nums">
              Includes -{formatCurrency(metrics.rentOffsetCredit)} equivalent rent credit.
            </p>
          )}
        </div>
      </div>

      {/* Three Benchmark Thresholds */}
      <div className="p-6 space-y-3">
        <h3 className="text-xs font-semibold text-slate-900">
          Three Break-Even Thresholds
        </h3>

        <div className="divide-y divide-slate-100 text-sm">
          <div className="py-2 flex items-center justify-between gap-3">
            <div>
              <div className="font-medium text-slate-900">Full Break-Even</div>
              <div className="text-xs text-slate-500">
                Recovers every dollar spent
                {!inputs.includeCarryingCosts && ' (carrying excluded)'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSimulatedPriceChange(Math.round(fullBreakEvenPrice))}
              className="font-mono font-semibold text-teal-800 hover:underline tabular-nums cursor-pointer shrink-0"
            >
              {formatCurrency(fullBreakEvenPrice)}
            </button>
          </div>

          <div className="py-2 flex items-center justify-between gap-3">
            <div>
              <div className="font-medium text-slate-800">Capital Break-Even</div>
              <div className="text-xs text-slate-500">
                Purchase, interest, upgrades &amp; fees only
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSimulatedPriceChange(Math.round(metrics.capitalBreakEvenPrice))}
              className="font-mono font-medium text-slate-800 hover:text-teal-800 hover:underline tabular-nums cursor-pointer shrink-0"
            >
              {formatCurrency(metrics.capitalBreakEvenPrice)}
            </button>
          </div>

          <div className="py-2 flex items-center justify-between gap-3">
            <div>
              <div className="font-medium text-slate-800">Walk-Away Minimum</div>
              <div className="text-xs text-slate-500">
                Pays off mortgage &amp; selling fees ($0 due)
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSimulatedPriceChange(Math.round(metrics.walkAwayPrice))}
              className="font-mono font-medium text-slate-800 hover:text-teal-800 hover:underline tabular-nums cursor-pointer shrink-0"
            >
              {formatCurrency(metrics.walkAwayPrice)}
            </button>
          </div>
        </div>
      </div>

      {/* Interactive Test Sale Price Simulator */}
      <div className="p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="simulate-sale-price"
            className="text-xs font-semibold text-slate-900"
          >
            Test a Sale Price
          </label>
          <div className="flex items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => onSimulatedPriceChange(Math.round(fullBreakEvenPrice))}
              className="text-teal-700 hover:text-teal-900 hover:underline cursor-pointer whitespace-nowrap"
            >
              Break-Even
            </button>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <button
              type="button"
              onClick={() => onSimulatedPriceChange(Math.round(fullBreakEvenPrice * 1.1))}
              className="text-teal-700 hover:text-teal-900 hover:underline cursor-pointer whitespace-nowrap"
            >
              +10%
            </button>
            <span className="text-slate-300" aria-hidden="true">
              /
            </span>
            <button
              type="button"
              onClick={() => onSimulatedPriceChange(Math.round(fullBreakEvenPrice * 1.2))}
              className="text-teal-700 hover:text-teal-900 hover:underline cursor-pointer whitespace-nowrap"
            >
              +20%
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
            aria-label="Simulated sale price slider"
            min={sliderMin}
            max={sliderMax}
            step={1000}
            value={Math.min(sliderMax, Math.max(sliderMin, Math.round(simulatedPrice)))}
            onChange={(e) => onSimulatedPriceChange(Number(e.target.value))}
            className="w-full"
          />
          <div className="flex justify-between text-[11px] font-mono text-slate-400 tabular-nums">
            <span>{formatCurrency(sliderMin)}</span>
            <span>{formatCurrency(sliderMax)}</span>
          </div>
        </div>

        {/* Live Simulation Readout */}
        <div className="pt-2 space-y-2 text-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-600">Cash wired at closing</span>
            <span className="font-mono font-medium text-slate-900 tabular-nums">
              {formatCurrency(simResult.cashAtClosingAfterTax)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-600">Total cash invested</span>
            <span className="font-mono text-slate-700 tabular-nums">
              {formatCurrency(metrics.totalCashInvestedFull)}
            </span>
          </div>

          {simResult.estimatedCapitalGainsTax > 0 && (
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-600">Est. capital gains tax</span>
              <span className="font-mono text-rose-700 tabular-nums">
                -{formatCurrency(simResult.estimatedCapitalGainsTax)}
              </span>
            </div>
          )}

          <div className="pt-2.5 mt-2 border-t border-slate-200 flex items-baseline justify-between gap-2">
            <div>
              <span className={`font-semibold ${outcomeTextColor}`}>{outcomeLabel}</span>
              <span className="ml-2 text-xs font-mono text-slate-500 tabular-nums">
                ({formatPercent(simResult.roiPercent, 1, true)} ROI)
              </span>
            </div>
            <span className={`text-lg font-mono font-semibold tabular-nums ${outcomeTextColor}`}>
              {formatCurrency(simResult.netProfitLoss, true)}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigateView('breakdown')}
          className="w-full pt-2 flex items-center justify-between text-xs font-medium text-teal-800 hover:text-teal-900 transition-colors cursor-pointer"
        >
          <span>Inspect full line-by-line cost reconciliation</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}
