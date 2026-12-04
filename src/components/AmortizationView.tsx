import { useState } from 'react';
import { ArrowLeft, Download } from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';
import { interpolate } from '../i18n/translations';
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
  const { locale, t } = useLocale();
  const fmt = (val: number, sign = false) => formatCurrency(val, sign, locale);
  const fmtPct = (val: number, dec = 1, sign = false) => formatPercent(val, dec, sign, locale);
  const fmtDur = (months: number) => formatMonthsAsDuration(months, locale);

  const [granularity, setGranularity] = useState<'ownership' | 'yearly' | 'monthly'>('ownership');
  const [selectedYearFilter, setSelectedYearFilter] = useState<number>(
    Math.max(1, Math.ceil(Math.max(1, inputs.monthsOwned) / 12))
  );
  const [hoveredYearIndex, setHoveredYearIndex] = useState<number | null>(null);
  const ownershipMonths = metrics.monthlySchedule.slice(0, Math.max(0, inputs.monthsOwned));
  const principalPaydownPercent =
    metrics.loanAmount > 0 ? (metrics.totalPrincipalPaid / metrics.loanAmount) * 100 : 0;

  const currentYear = Math.max(1, Math.ceil(inputs.monthsOwned / 12));
  const chartMaxYears = Math.min(
    metrics.yearlyProjection.length,
    Math.max(10, Math.min(30, currentYear + 5))
  );
  const chartRows = metrics.yearlyProjection.slice(0, chartMaxYears);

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
    ...chartRows.map((r) =>
      Math.max(r.breakEvenAtYearEnd, r.capitalBreakEvenAtYearEnd, r.endingBalance)
    ),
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

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((tVal) => maxY * tVal);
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

  const filteredMonths = metrics.monthlySchedule.filter((m) => m.year === selectedYearFilter);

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
            {t.amortization.backToCalc}
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {t.amortization.title}
          </h1>
          <p className="text-sm text-slate-600 mt-1">{t.amortization.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={onExportAmortizationCsv}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          {t.amortization.downloadCsv}
        </button>
      </div>

      {/* Accumulated Interest & Ownership Amortization Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 bg-white border border-slate-200 rounded-xl px-6 py-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
        <div className="pt-1 sm:pt-0 sm:pr-4">
          <div className="text-xs text-slate-500">{t.amortization.accumInterestPaid}</div>
          <div className="mt-1 text-lg font-mono font-semibold text-teal-800 tabular-nums">
            {fmt(metrics.totalInterestPaid)}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {interpolate(t.amortization.ofPIPaid, {
              pct: fmtPct(metrics.interestShareOfPIPercent, 1),
              total: fmt(metrics.totalPIPaid),
            })}
          </div>
        </div>

        <div className="pt-1 sm:pt-0 sm:px-4">
          <div className="text-xs text-slate-500">{t.amortization.cumPrincipalPaid}</div>
          <div className="mt-1 text-lg font-mono font-semibold text-emerald-700 tabular-nums">
            {fmt(metrics.totalPrincipalPaid)}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {interpolate(t.amortization.ofLoanAmount, {
              pct: fmtPct(principalPaydownPercent, 1),
              loan: fmt(metrics.loanAmount),
            })}
          </div>
        </div>

        <div className="pt-2 sm:pt-0 sm:px-4">
          <div className="text-xs text-slate-500">{t.amortization.remainingBalance}</div>
          <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
            {fmt(metrics.remainingBalance)}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {interpolate(t.amortization.afterPayments, {
              duration: fmtDur(inputs.monthsOwned),
              count: inputs.monthsOwned,
            })}
          </div>
        </div>

        <div className="pt-2 sm:pt-0 sm:pl-4">
          <div className="text-xs text-slate-500">{t.amortization.interestImpact}</div>
          <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
            +{fmt(metrics.interestImpactOnSalePrice)}
          </div>
          <div className="text-xs text-slate-500 tabular-nums">
            {t.amortization.interestImpactSub}
          </div>
        </div>
      </div>

      {/* Interactive SVG Trajectory Chart */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {interpolate(t.amortization.chartTitle, { years: chartRows.length })}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">{t.amortization.chartSub}</p>
          </div>

          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-teal-700 inline-block" aria-hidden="true" />
              <span>{t.amortization.legendFull}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-amber-500 inline-block" aria-hidden="true" />
              <span>{t.amortization.legendCapital}</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-slate-500 inline-block" aria-hidden="true" />
              <span>{t.amortization.legendBalance}</span>
            </div>
          </div>
        </div>

        {/* Hover Readout Strip */}
        <div className="min-h-8 flex flex-wrap items-center gap-x-6 gap-y-1 text-xs border-y border-slate-100 py-2 tabular-nums">
          {activeHover ? (
            <>
              <span className="font-semibold text-slate-900">
                {interpolate(t.amortization.yearLabel, { year: activeHover.year })}
              </span>
              <span className="text-slate-600">
                {t.amortization.legendFull}:{' '}
                <strong className="font-mono text-teal-800">
                  {fmt(activeHover.breakEvenAtYearEnd)}
                </strong>
              </span>
              <span className="text-slate-600">
                {t.amortization.legendCapital}:{' '}
                <strong className="font-mono text-amber-700">
                  {fmt(activeHover.capitalBreakEvenAtYearEnd)}
                </strong>
              </span>
              <span className="text-slate-600">
                {t.amortization.loanBalanceLabel}{' '}
                <strong className="font-mono text-slate-900">
                  {fmt(activeHover.endingBalance)}
                </strong>
              </span>
              <span className="text-slate-600">
                {t.amortization.cumInterestLabel}{' '}
                <strong className="font-mono text-slate-700">
                  {fmt(activeHover.cumulativeInterest)}
                </strong>
              </span>
            </>
          ) : (
            <span className="text-slate-500">
              {interpolate(t.amortization.chartIdleHint, {
                price: fmt(metrics.purchasePrice),
                duration: fmtDur(inputs.monthsOwned),
              })}
            </span>
          )}
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="w-full min-w-[600px] h-auto select-none"
            role="img"
            aria-label={t.amortization.chartAria}
            onMouseLeave={() => setHoveredYearIndex(null)}
          >
            {yTicks.map((val, idx) => {
              const y = yScale(val);
              const kLabel =
                locale === 'fr' ? `${Math.round(val / 1000)} k$` : `$${Math.round(val / 1000)}k`;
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
                    {kLabel}
                  </text>
                </g>
              );
            })}

            <line
              x1={padL}
              y1={yScale(metrics.purchasePrice)}
              x2={svgW - padR}
              y2={yScale(metrics.purchasePrice)}
              stroke="#cbd5e1"
              strokeWidth={1}
              strokeDasharray="4 4"
            />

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

            <path d={balancePath} fill="none" stroke="#64748b" strokeWidth={2} />
            <path d={capitalPath} fill="none" stroke="#d97706" strokeWidth={2} />
            <path d={fullPath} fill="none" stroke="#0f766e" strokeWidth={2.5} />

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
                      <circle
                        cx={cx}
                        cy={yScale(row.breakEvenAtYearEnd)}
                        r={4.5}
                        fill="#0f766e"
                        stroke="#fff"
                        strokeWidth={2}
                      />
                      <circle
                        cx={cx}
                        cy={yScale(row.capitalBreakEvenAtYearEnd)}
                        r={4}
                        fill="#d97706"
                        stroke="#fff"
                        strokeWidth={1.5}
                      />
                      <circle
                        cx={cx}
                        cy={yScale(row.endingBalance)}
                        r={4}
                        fill="#64748b"
                        stroke="#fff"
                        strokeWidth={1.5}
                      />
                    </>
                  )}

                  {(chartRows.length <= 15 || idx % 2 === 0 || idx === chartRows.length - 1) && (
                    <text
                      x={cx}
                      y={svgH - 12}
                      textAnchor="middle"
                      className="fill-slate-500 text-[11px] font-mono"
                    >
                      {t.form.yrPrefix} {row.year}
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
            <h2 className="text-base font-semibold text-slate-900">{t.amortization.tableTitle}</h2>
            {granularity === 'monthly' && (
              <select
                aria-label={t.amortization.filterYearAria}
                value={selectedYearFilter}
                onChange={(e) => setSelectedYearFilter(Number(e.target.value))}
                className="h-8 px-2.5 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-md focus:border-teal-700 focus:outline-none"
              >
                {metrics.yearlyProjection.map((yr) => (
                  <option key={yr.year} value={yr.year}>
                    {interpolate(t.amortization.yearLabel, { year: yr.year })}
                  </option>
                ))}
              </select>
            )}
          </div>

          <div
            role="group"
            aria-label={t.amortization.granularityAria}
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
              {interpolate(t.amortization.tabOwnership, { months: inputs.monthsOwned })}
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
              {t.amortization.tabYearly}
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
              {t.amortization.tabMonthly}
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          {granularity === 'yearly' ? (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-medium text-slate-500">
                  <th className="py-3 px-4 text-left">{t.amortization.colYear}</th>
                  <th className="py-3 px-4 text-right">{t.amortization.colPrincipalPaid}</th>
                  <th className="py-3 px-4 text-right">{t.amortization.colInterestPaid}</th>
                  <th className="py-3 px-4 text-right">{t.amortization.colAccumInterest}</th>
                  <th className="py-3 px-4 text-right">{t.amortization.colEndingBalance}</th>
                  <th className="py-3 px-4 text-right">{t.amortization.colFullBreakEven}</th>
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
                        {interpolate(t.amortization.yearLabel, { year: row.year })}
                        {isCurrentYr && (
                          <span className="ml-2 text-xs text-teal-800 font-medium">
                            {t.amortization.currentTag}
                          </span>
                        )}
                      </td>
                      <td className="px-4 text-right text-emerald-700">
                        {fmt(row.principalPaid)}
                      </td>
                      <td className="px-4 text-right text-slate-700">{fmt(row.interestPaid)}</td>
                      <td className="px-4 text-right text-teal-800 font-medium">
                        {fmt(row.cumulativeInterest)}
                      </td>
                      <td className="px-4 text-right text-slate-900">{fmt(row.endingBalance)}</td>
                      <td className="px-4 text-right font-semibold text-teal-800">
                        {fmt(row.breakEvenAtYearEnd)}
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
                  <th className="py-3 px-4 text-left">{t.amortization.colMonth}</th>
                  <th className="py-3 px-4 text-right">{t.amortization.colScheduledPI}</th>
                  <th className="py-3 px-4 text-right">{t.amortization.colPrincipal}</th>
                  <th className="py-3 px-4 text-right">{t.amortization.colExtraPrincipal}</th>
                  <th className="py-3 px-4 text-right">{t.amortization.colInterest}</th>
                  <th className="py-3 px-4 text-right">{t.amortization.colAccumInterest}</th>
                  <th className="py-3 px-4 text-right">{t.amortization.colEndingBalance}</th>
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
                        {interpolate(t.amortization.monthLabel, { month: row.month })}
                        {isCurrentMo && (
                          <span className="ml-2 text-xs text-teal-800 font-medium">
                            {t.amortization.selectedTag}
                          </span>
                        )}
                      </td>
                      <td className="px-4 text-right text-slate-800">
                        {fmt(row.scheduledPayment)}
                      </td>
                      <td className="px-4 text-right text-emerald-700">
                        {fmt(row.principalPayment)}
                      </td>
                      <td className="px-4 text-right text-teal-700">
                        {row.extraPrincipal > 0 ? fmt(row.extraPrincipal) : '—'}
                      </td>
                      <td className="px-4 text-right text-slate-700">
                        {fmt(row.interestPayment)}
                      </td>
                      <td className="px-4 text-right text-teal-800 font-medium">
                        {fmt(row.cumulativeInterest)}
                      </td>
                      <td className="px-4 text-right font-medium text-slate-900">
                        {fmt(row.remainingBalance)}
                      </td>
                    </tr>
                  );
                })}
                {granularity === 'ownership' && ownershipMonths.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-8 text-center font-sans text-sm text-slate-500">
                      {t.amortization.emptyOwnership}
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
