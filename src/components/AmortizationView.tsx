import { useState } from 'react';
import { ArrowLeft, Download } from 'lucide-react';
import { ActiveView, BreakEvenMetrics, CalculatorInputs } from '../types/calculator';
import { formatCurrency, formatMonthsAsDuration, formatPercent } from '../utils/calculations';

interface AmortizationViewProps {
  inputs: CalculatorInputs;
  metrics: BreakEvenMetrics;
  onNavigateView: (view: ActiveView) => void;
  onExportAmortizationCsv: () => void;
}

export function AmortizationView({
  inputs,
  metrics,
  onNavigateView,
  onExportAmortizationCsv,
}: AmortizationViewProps) {
  const [granularity, setGranularity] = useState<'ownership' | 'yearly' | 'monthly'>('ownership');
  const [selectedYearFilter, setSelectedYearFilter] = useState<number>(
    Math.max(1, Math.ceil(Math.max(1, inputs.monthsOwned) / 12))
  );
  const [hoveredYearIndex, setHoveredYearIndex] = useState<number | null>(null);
  const ownershipMonths = metrics.monthlySchedule.slice(0, Math.max(0, inputs.monthsOwned));
  const principalPaydownPercent =
    metrics.loanAmount > 0 ? (metrics.totalPrincipalPaid / metrics.loanAmount) * 100 : 0;

  // Limit chart to first 15 years or up to owned years + 3 (clean readable horizon)
  const currentYear = Math.max(1, Math.ceil(inputs.monthsOwned / 12));
  const chartMaxYears = Math.min(
    metrics.yearlyProjection.length,
    Math.max(10, Math.min(30, currentYear + 5))
  );
  const chartRows = metrics.yearlyProjection.slice(0, chartMaxYears);

  // SVG Chart geometry
  const svgW = 860;
  const svgH = 300;
  const padL = 78;
  const padR = 24;
  const padT = 20;
  const padB = 38;
  const innerW = svgW - padL - padR;
  const innerH = svgH - padT - padB;

  const maxY = Math.max(
    metrics.purchasePrice * 1.15,
    ...chartRows.map((r) => Math.max(r.breakEvenAtYearEnd, r.capitalBreakEvenAtYearEnd, r.endingBalance)),
    100000
  );

  const xScale = (idx: number) =>
    chartRows.length <= 1 ? padL : padL + (idx / (chartRows.length - 1)) * innerW;
  const yScale = (val: number) => padT + innerH - (val / maxY) * innerH;

  const buildPath = (getter: (r: (typeof chartRows)[number]) => number) =>
    chartRows
      .map((r, i) => `${i === 0 ? 'M' : 'L'} ${xScale(i).toFixed(1)} ${yScale(getter(r)).toFixed(1)}`)
      .join(' ');

  const fullPath = buildPath((r) => r.breakEvenAtYearEnd);
  const capitalPath = buildPath((r) => r.capitalBreakEvenAtYearEnd);
  const balancePath = buildPath((r) => r.endingBalance);

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => maxY * t);
  const ownedMarkerIdx = Math.min(
    chartRows.length - 1,
    Math.max(0, inputs.monthsOwned / 12 - 1)
  );
  const ownedMarkerX =
    chartRows.length <= 1
      ? padL
      : padL + (ownedMarkerIdx / (chartRows.length - 1)) * innerW;

  const activeHover =
    hoveredYearIndex !== null && chartRows[hoveredYearIndex]
      ? chartRows[hoveredYearIndex]
      : null;

  const filteredMonths = metrics.monthlySchedule.filter(
    (m) => m.year === selectedYearFilter
  );

  return (
    <div className="space-y-8">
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
            Amortization &amp; Break-Even Trajectory
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Watch how mortgage payoff, cumulative interest, and required break-even sale price shift
            over time.
          </p>
        </div>

        <button
          type="button"
          onClick={onExportAmortizationCsv}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Download Schedule CSV
        </button>
      </div>

      {/* Accumulated Interest & Ownership Amortization Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 bg-white border border-slate-200 rounded-xl px-6 py-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
        <div className="pt-1 sm:pt-0 sm:pr-4">
          <div className="text-xs text-slate-500">Accumulated Interest Paid</div>
          <div className="mt-1 text-lg font-mono font-semibold text-teal-800 tabular-nums">
            {formatCurrency(metrics.totalInterestPaid)}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {formatPercent(metrics.interestShareOfPIPercent, 1)} of {formatCurrency(metrics.totalPIPaid)} P&amp;I paid
          </div>
        </div>

        <div className="pt-1 sm:pt-0 sm:px-4">
          <div className="text-xs text-slate-500">Cumulative Principal Paid</div>
          <div className="mt-1 text-lg font-mono font-semibold text-emerald-700 tabular-nums">
            {formatCurrency(metrics.totalPrincipalPaid)}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {formatPercent(principalPaydownPercent, 1)} of {formatCurrency(metrics.loanAmount)} loan
          </div>
        </div>

        <div className="pt-2 sm:pt-0 sm:px-4">
          <div className="text-xs text-slate-500">Remaining Loan Balance</div>
          <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
            {formatCurrency(metrics.remainingBalance)}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            After {formatMonthsAsDuration(inputs.monthsOwned)} ({inputs.monthsOwned} payments)
          </div>
        </div>

        <div className="pt-2 sm:pt-0 sm:pl-4">
          <div className="text-xs text-slate-500">Interest Impact on Break-Even</div>
          <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
            +{formatCurrency(metrics.interestImpactOnSalePrice)}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            Sale price lift needed to recover interest
          </div>
        </div>
      </div>

      {/* Interactive SVG Trajectory Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Break-Even Price vs. Remaining Loan Balance (Years 1–{chartRows.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Hover over any year to inspect exact break-even thresholds and loan balance
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-teal-700 inline-block" aria-hidden="true" />
              <span>Full Break-Even</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-amber-500 inline-block" aria-hidden="true" />
              <span>Capital Break-Even</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-slate-500 inline-block" aria-hidden="true" />
              <span>Remaining Balance</span>
            </div>
          </div>
        </div>

        {/* Hover Readout Strip (fixed height so zero layout shift) */}
        <div className="min-h-8 flex flex-wrap items-center gap-x-6 gap-y-1 text-xs border-y border-slate-100 py-2 tabular-nums">
          {activeHover ? (
            <>
              <span className="font-semibold text-slate-900">Year {activeHover.year}</span>
              <span className="text-slate-600">
                Full Break-Even:{' '}
                <strong className="font-mono text-teal-800">
                  {formatCurrency(activeHover.breakEvenAtYearEnd)}
                </strong>
              </span>
              <span className="text-slate-600">
                Capital Break-Even:{' '}
                <strong className="font-mono text-amber-700">
                  {formatCurrency(activeHover.capitalBreakEvenAtYearEnd)}
                </strong>
              </span>
              <span className="text-slate-600">
                Loan Balance:{' '}
                <strong className="font-mono text-slate-900">
                  {formatCurrency(activeHover.endingBalance)}
                </strong>
              </span>
              <span className="text-slate-600">
                Cumulative Interest:{' '}
                <strong className="font-mono text-slate-700">
                  {formatCurrency(activeHover.cumulativeInterest)}
                </strong>
              </span>
            </>
          ) : (
            <span className="text-slate-500">
              Original purchase price: <strong className="font-mono text-slate-800">{formatCurrency(metrics.purchasePrice)}</strong> · Dashed vertical line marks your selected ownership duration ({formatMonthsAsDuration(inputs.monthsOwned)}).
            </span>
          )}
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full min-w-[600px] h-auto select-none"
            role="img"
            aria-label="Line chart of break-even sale price and remaining mortgage balance over time"
            onMouseLeave={() => setHoveredYearIndex(null)}
          >
            {/* Horizontal grid lines & Y axis */}
            {yTicks.map((val, idx) => {
              const y = yScale(val);
              return (
                <g key={idx}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={svgW - padR}
                    y2={y}
                    stroke="#e2e8f0"
                    strokeWidth={1}
                  />
                  <text
                    x={padL - 10}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-400 text-[11px] font-mono"
                  >
                    ${Math.round(val / 1000)}k
                  </text>
                </g>
              );
            })}

            {/* Purchase price baseline */}
            <line
              x1={padL}
              y1={yScale(metrics.purchasePrice)}
              x2={svgW - padR}
              y2={yScale(metrics.purchasePrice)}
              stroke="#cbd5e1"
              strokeWidth={1}
              strokeDasharray="4 4"
            />

            {/* Current ownership duration vertical line */}
            {inputs.monthsOwned > 0 && (
              <line
                x1={ownedMarkerX}
                y1={padT}
                x2={ownedMarkerX}
                y2={svgH - padB}
                stroke="#0f766e"
                strokeWidth={1}
                strokeDasharray="3 3"
                opacity={0.7}
              />
            )}

            {/* Curves */}
            <path d={balancePath} fill="none" stroke="#64748b" strokeWidth={2} />
            <path d={capitalPath} fill="none" stroke="#d97706" strokeWidth={2} />
            <path d={fullPath} fill="none" stroke="#0f766e" strokeWidth={2.5} />

            {/* Interactive hover hit zones and points */}
            {chartRows.map((row, idx) => {
              const cx = xScale(idx);
              const isHovered = hoveredYearIndex === idx;
              const colW = chartRows.length > 1 ? innerW / (chartRows.length - 1) : innerW;
              return (
                <g key={row.year}>
                  {isHovered && (
                    <>
                      <line
                        x1={cx}
                        y1={padT}
                        x2={cx}
                        y2={svgH - padB}
                        stroke="#94a3b8"
                        strokeWidth={1}
                      />
                      <circle cx={cx} cy={yScale(row.breakEvenAtYearEnd)} r={4.5} fill="#0f766e" stroke="#fff" strokeWidth={2} />
                      <circle cx={cx} cy={yScale(row.capitalBreakEvenAtYearEnd)} r={4} fill="#d97706" stroke="#fff" strokeWidth={1.5} />
                      <circle cx={cx} cy={yScale(row.endingBalance)} r={4} fill="#64748b" stroke="#fff" strokeWidth={1.5} />
                    </>
                  )}

                  {/* X-axis tick label */}
                  {(chartRows.length <= 15 || idx % 2 === 0 || idx === chartRows.length - 1) && (
                    <text
                      x={cx}
                      y={svgH - 12}
                      textAnchor="middle"
                      className="fill-slate-500 text-[11px] font-mono"
                    >
                      Yr {row.year}
                    </text>
                  )}

                  <rect
                    x={cx - colW / 2}
                    y={padT}
                    width={colW}
                    height={innerH}
                    fill="transparent"
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredYearIndex(idx)}
                  />
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Amortization Schedule Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <h2 className="text-base font-semibold text-slate-900">
              Amortization &amp; Payoff Schedule
            </h2>
            {granularity === 'monthly' && (
              <select
                aria-label="Filter schedule by year"
                value={selectedYearFilter}
                onChange={(e) => setSelectedYearFilter(Number(e.target.value))}
                className="h-8 px-2.5 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-md focus:border-teal-700 focus:outline-none"
              >
                {metrics.yearlyProjection.map((yr) => (
                  <option key={yr.year} value={yr.year}>
                    Year {yr.year}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div
            role="group"
            aria-label="Schedule view granularity"
            className="inline-flex items-center p-1 bg-slate-100 rounded-lg"
          >
            <button
              type="button"
              onClick={() => setGranularity('ownership')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                granularity === 'ownership'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Ownership ({inputs.monthsOwned} mos)
            </button>
            <button
              type="button"
              onClick={() => setGranularity('yearly')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                granularity === 'yearly'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Yearly Summary
            </button>
            <button
              type="button"
              onClick={() => setGranularity('monthly')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                granularity === 'monthly'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Monthly by Year
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {granularity === 'yearly' ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 text-left">Year</th>
                  <th className="py-3 px-4 text-right">Principal Paid</th>
                  <th className="py-3 px-4 text-right">Interest Paid</th>
                  <th className="py-3 px-4 text-right">Accum. Interest</th>
                  <th className="py-3 px-4 text-right">Ending Balance</th>
                  <th className="py-3 px-4 text-right">Full Break-Even</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-xs sm:text-sm">
                {metrics.yearlyProjection.map((row) => {
                  const isCurrentYr = row.year === currentYear && inputs.monthsOwned > 0;
                  return (
                    <tr
                      key={row.year}
                      className={`h-10 transition-colors hover:bg-slate-50 ${
                        isCurrentYr ? 'bg-teal-50/50 font-medium' : ''
                      }`}
                    >
                      <td className="px-4 text-left font-sans text-slate-900">
                        Year {row.year}
                        {isCurrentYr && (
                          <span className="ml-2 text-xs text-teal-800 font-medium">
                            (Current)
                          </span>
                        )}
                      </td>
                      <td className="px-4 text-right text-emerald-700">
                        {formatCurrency(row.principalPaid)}
                      </td>
                      <td className="px-4 text-right text-slate-700">
                        {formatCurrency(row.interestPaid)}
                      </td>
                      <td className="px-4 text-right text-teal-800 font-medium">
                        {formatCurrency(row.cumulativeInterest)}
                      </td>
                      <td className="px-4 text-right text-slate-900">
                        {formatCurrency(row.endingBalance)}
                      </td>
                      <td className="px-4 text-right font-semibold text-teal-800">
                        {formatCurrency(row.breakEvenAtYearEnd)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 text-left">Month</th>
                  <th className="py-3 px-4 text-right">Scheduled P&amp;I</th>
                  <th className="py-3 px-4 text-right">Principal</th>
                  <th className="py-3 px-4 text-right">Extra Principal</th>
                  <th className="py-3 px-4 text-right">Interest</th>
                  <th className="py-3 px-4 text-right">Accum. Interest</th>
                  <th className="py-3 px-4 text-right">Ending Balance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums text-xs sm:text-sm">
                {(granularity === 'ownership' ? ownershipMonths : filteredMonths).map((row) => {
                  const isCurrentMo = row.month === inputs.monthsOwned;
                  return (
                    <tr
                      key={row.month}
                      className={`h-10 transition-colors hover:bg-slate-50 ${
                        isCurrentMo ? 'bg-teal-50/50 font-medium' : ''
                      }`}
                    >
                      <td className="px-4 text-left font-sans text-slate-900">
                        Month {row.month}
                        {isCurrentMo && (
                          <span className="ml-2 text-xs text-teal-800 font-medium">
                            (Selected)
                          </span>
                        )}
                      </td>
                      <td className="px-4 text-right text-slate-800">
                        {formatCurrency(row.scheduledPayment)}
                      </td>
                      <td className="px-4 text-right text-emerald-700">
                        {formatCurrency(row.principalPayment)}
                      </td>
                      <td className="px-4 text-right text-teal-700">
                        {row.extraPrincipal > 0 ? formatCurrency(row.extraPrincipal) : '—'}
                      </td>
                      <td className="px-4 text-right text-slate-700">
                        {formatCurrency(row.interestPayment)}
                      </td>
                      <td className="px-4 text-right text-teal-800 font-medium">
                        {formatCurrency(row.cumulativeInterest)}
                      </td>
                      <td className="px-4 text-right font-medium text-slate-900">
                        {formatCurrency(row.remainingBalance)}
                      </td>
                    </tr>
                  );
                })}
                {granularity === 'ownership' && ownershipMonths.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center font-sans text-sm text-slate-500">
                      Set Monthly Payments Made above 0 in the calculator to generate your ownership amortization schedule.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
