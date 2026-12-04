import { useState } from 'react';
import { CalendarRange, ChevronDown, ChevronUp, Download, ExternalLink } from 'lucide-react';
import { ActiveView, BreakEvenMetrics, CalculatorInputs, TaxFilingStatus } from '../types/calculator';
import {
  formatCurrency,
  formatMonthsAsDuration,
  formatPercent,
} from '../utils/calculations';
import { ImprovementsEditor } from './ImprovementsEditor';
import { DualModeField, NumberField, SectionPanel } from './InputPrimitives';

interface CalculatorFormProps {
  inputs: CalculatorInputs;
  metrics: BreakEvenMetrics;
  onUpdate: <K extends keyof CalculatorInputs>(key: K, value: CalculatorInputs[K]) => void;
  onPatch: (patch: Partial<CalculatorInputs>) => void;
  onNavigateView: (view: ActiveView) => void;
  onExportAmortizationCsv: () => void;
}

const TERM_OPTIONS = [15, 20, 30];
const DURATION_QUICK_MONTHS = [12, 24, 36, 60, 84, 120];
const PROFIT_MARGIN_QUICK_OPTIONS = [0, 5, 10, 15, 20, 25];

export function CalculatorForm({
  inputs,
  metrics,
  onUpdate,
  onPatch,
  onNavigateView,
  onExportAmortizationCsv,
}: CalculatorFormProps) {
  const [showInlineAmortization, setShowInlineAmortization] = useState(false);
  const [inlineScheduleScope, setInlineScheduleScope] = useState<'ownership' | 'yearly'>('ownership');
  const maxSliderMonths = Math.max(inputs.loanTermYears * 12, inputs.monthsOwned, 120);
  const ownershipMonths = metrics.monthlySchedule.slice(0, Math.max(0, inputs.monthsOwned));

  const handleDownPaymentModeChange = (newMode: 'percent' | 'dollar') => {
    if (newMode === inputs.downPaymentMode) return;
    if (newMode === 'dollar') {
      onPatch({
        downPaymentMode: 'dollar',
        downPaymentValue: Math.round(metrics.downPaymentDollar),
      });
    } else {
      onPatch({
        downPaymentMode: 'percent',
        downPaymentValue: Number(metrics.downPaymentPercent.toFixed(2)),
      });
    }
  };

  const handleBuyerClosingModeChange = (newMode: 'percent' | 'dollar') => {
    if (newMode === inputs.buyerClosingMode) return;
    if (newMode === 'dollar') {
      onPatch({
        buyerClosingMode: 'dollar',
        buyerClosingValue: Math.round(metrics.buyerClosingDollar),
      });
    } else {
      const pct =
        metrics.purchasePrice > 0
          ? (metrics.buyerClosingDollar / metrics.purchasePrice) * 100
          : 0;
      onPatch({
        buyerClosingMode: 'percent',
        buyerClosingValue: Number(pct.toFixed(2)),
      });
    }
  };

  const handlePropertyTaxModeChange = (newMode: 'percent' | 'dollar') => {
    if (newMode === inputs.propertyTaxMode) return;
    if (newMode === 'dollar') {
      onPatch({
        propertyTaxMode: 'dollar',
        propertyTaxValue: Math.round(metrics.annualPropertyTax),
      });
    } else {
      const pct =
        metrics.purchasePrice > 0
          ? (metrics.annualPropertyTax / metrics.purchasePrice) * 100
          : 0;
      onPatch({
        propertyTaxMode: 'percent',
        propertyTaxValue: Number(pct.toFixed(2)),
      });
    }
  };

  const handleMaintenanceModeChange = (newMode: 'percent' | 'dollar') => {
    if (newMode === inputs.maintenanceMode) return;
    if (newMode === 'dollar') {
      onPatch({
        maintenanceMode: 'dollar',
        maintenanceValue: Math.round(metrics.annualMaintenance / 12),
      });
    } else {
      const pct =
        metrics.purchasePrice > 0
          ? (metrics.annualMaintenance / metrics.purchasePrice) * 100
          : 0;
      onPatch({
        maintenanceMode: 'percent',
        maintenanceValue: Number(pct.toFixed(2)),
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* 01. Purchase & Financing */}
      <SectionPanel
        id="section-purchase"
        stepNumber="01"
        title="Purchase & Mortgage Terms"
        subtitle="Original purchase price, down payment, acquisition closing costs, and loan rate"
        summaryLabel="Original loan"
        summaryValue={formatCurrency(metrics.loanAmount)}
      >
        <div className="pt-4 grid grid-cols-1 sm:grid-cols-2 gap-5">
          <NumberField
            id="purchase-price"
            label="House Purchase Price"
            prefix="$"
            value={inputs.purchasePrice}
            onChange={(val) => onUpdate('purchasePrice', val)}
            step={5000}
            helperText="Original contract price paid for the home"
          />

          <DualModeField
            id="down-payment"
            label="Down Payment"
            mode={inputs.downPaymentMode}
            value={inputs.downPaymentValue}
            onModeChange={handleDownPaymentModeChange}
            onValueChange={(val) => onUpdate('downPaymentValue', val)}
            stepPercent={1}
            stepDollar={5000}
            helperText={
              inputs.downPaymentMode === 'percent'
                ? `${formatCurrency(metrics.downPaymentDollar)} cash down · ${formatCurrency(metrics.loanAmount)} loan`
                : `${formatPercent(metrics.downPaymentPercent, 1)} down · ${formatCurrency(metrics.loanAmount)} loan`
            }
          />

          <NumberField
            id="interest-rate"
            label="Mortgage Interest Rate (APR)"
            suffix="%"
            value={inputs.interestRate}
            onChange={(val) => onUpdate('interestRate', val)}
            max={25}
            step={0.125}
            helperText={
              metrics.loanAmount > 0
                ? `Monthly P&I payment: ${formatCurrency(metrics.monthlyPI)} / mo`
                : 'Cash purchase (no mortgage payment)'
            }
          />

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="loan-term" className="block text-sm font-medium text-slate-700">
                Loan Term
              </label>
              <div className="inline-flex items-center p-0.5 bg-slate-100 rounded-md">
                {TERM_OPTIONS.map((yr) => (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => onUpdate('loanTermYears', yr)}
                    className={`px-2 py-0.5 text-xs font-mono rounded transition-colors cursor-pointer whitespace-nowrap ${
                      inputs.loanTermYears === yr
                        ? 'bg-white text-slate-900 font-medium shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    {yr}y
                  </button>
                ))}
              </div>
            </div>
            <div className="relative flex items-center">
              <input
                id="loan-term"
                type="number"
                min={1}
                max={50}
                step={1}
                value={inputs.loanTermYears}
                onChange={(e) =>
                  onUpdate('loanTermYears', Math.max(1, Math.min(50, parseInt(e.target.value, 10) || 1)))
                }
                className="w-full h-10 pl-3 pr-14 rounded-lg border border-slate-200 bg-white text-sm font-mono tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
              />
              <span className="pointer-events-none absolute right-3 text-xs font-mono text-slate-400">
                years
              </span>
            </div>
            <p className="text-xs text-slate-500 tabular-nums">
              {inputs.loanTermYears * 12} total scheduled monthly payments
            </p>
          </div>

          <DualModeField
            id="buyer-closing"
            label="Buyer Closing Costs"
            mode={inputs.buyerClosingMode}
            value={inputs.buyerClosingValue}
            onModeChange={handleBuyerClosingModeChange}
            onValueChange={(val) => onUpdate('buyerClosingValue', val)}
            maxPercent={15}
            stepPercent={0.25}
            stepDollar={500}
            helperText={
              inputs.buyerClosingMode === 'percent'
                ? `${formatCurrency(metrics.buyerClosingDollar)} (title, origination, appraisal, points)`
                : `${formatPercent(
                    metrics.purchasePrice > 0
                      ? (metrics.buyerClosingDollar / metrics.purchasePrice) * 100
                      : 0,
                    2
                  )} of purchase price`
            }
          />
        </div>
      </SectionPanel>

      {/* 02. Payments Made & Loan Status */}
      <SectionPanel
        id="section-payments"
        stepNumber="02"
        title="Mortgage Payments Made"
        subtitle="Track monthly payments made so far, extra principal contributions, and remaining payoff"
        summaryLabel="Total P&I paid"
        summaryValue={formatCurrency(metrics.totalPIPaid)}
      >
        <div className="pt-4 space-y-5">
          {/* Payments Made Slider + Input */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="months-owned" className="text-sm font-medium text-slate-700">
                Monthly Payments Made (Ownership Period)
              </label>
              <div className="flex items-center gap-1.5 text-xs">
                {DURATION_QUICK_MONTHS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onUpdate('monthsOwned', m)}
                    className={`px-2 py-1 rounded-md font-mono transition-colors cursor-pointer whitespace-nowrap ${
                      inputs.monthsOwned === m
                        ? 'bg-teal-700 text-white font-medium'
                        : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {m / 12}y
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-8 space-y-1">
                <input
                  type="range"
                  aria-label="Months owned slider"
                  min={0}
                  max={Math.min(maxSliderMonths, 360)}
                  step={1}
                  value={Math.min(Math.min(maxSliderMonths, 360), inputs.monthsOwned)}
                  onChange={(e) => onUpdate('monthsOwned', Number(e.target.value))}
                  className="w-full"
                />
                <div className="flex justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                  <span>0 mo</span>
                  <span>{formatMonthsAsDuration(inputs.monthsOwned)}</span>
                  <span>{Math.round(Math.min(maxSliderMonths, 360) / 12)} yrs</span>
                </div>
              </div>

              <div className="sm:col-span-4 relative">
                <input
                  id="months-owned"
                  type="number"
                  min={0}
                  max={600}
                  step={1}
                  value={inputs.monthsOwned}
                  onChange={(e) =>
                    onUpdate('monthsOwned', Math.max(0, Math.min(600, parseInt(e.target.value, 10) || 0)))
                  }
                  className="w-full h-10 pl-3 pr-16 rounded-lg border border-slate-200 bg-white text-sm font-mono tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                  months
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <NumberField
              id="extra-monthly-principal"
              label="Extra Monthly Principal"
              prefix="$"
              suffix="/ mo"
              value={inputs.extraMonthlyPrincipal}
              onChange={(val) => onUpdate('extraMonthlyPrincipal', val)}
              step={50}
              helperText="Additional principal paid each month beyond scheduled P&I"
            />

            <NumberField
              id="lump-sum-principal"
              label="One-Time Extra Principal"
              prefix="$"
              value={inputs.lumpSumPrincipal}
              onChange={(val) => onUpdate('lumpSumPrincipal', val)}
              step={1000}
              helperText="Any lump-sum curtailment applied to your loan balance"
            />
          </div>

          {/* Optional Custom Remaining Balance Override */}
          <div className="pt-2 border-t border-slate-100">
            <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={inputs.useCustomBalanceOverride}
                onChange={(e) =>
                  onPatch({
                    useCustomBalanceOverride: e.target.checked,
                    customRemainingBalance: e.target.checked
                      ? Math.round(metrics.remainingBalance)
                      : inputs.customRemainingBalance,
                  })
                }
                className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700 cursor-pointer"
              />
              <span>Override remaining loan balance from a mortgage payoff statement</span>
            </label>

            {inputs.useCustomBalanceOverride && (
              <div className="mt-3 max-w-xs">
                <NumberField
                  id="custom-remaining-balance"
                  label="Current Payoff Balance"
                  prefix="$"
                  value={inputs.customRemainingBalance}
                  onChange={(val) => onUpdate('customRemainingBalance', val)}
                  step={1000}
                  helperText="Replaces calculated balance; principal paid adjusts automatically"
                />
              </div>
            )}
          </div>

          {/* Inline Mortgage Amortization Readout Strip */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <div className="text-xs text-slate-500">Monthly P&amp;I</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(metrics.monthlyPI)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Principal Paid</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-emerald-700 tabular-nums">
                  {formatCurrency(metrics.totalPrincipalPaid)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Accumulated Interest</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-teal-800 tabular-nums">
                  {formatCurrency(metrics.totalInterestPaid)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">Remaining Balance</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(metrics.remainingBalance)}
                </div>
              </div>
            </div>

            {/* Accumulated Interest Share & Break-Even Impact */}
            {metrics.totalPIPaid > 0 && (
              <div className="space-y-2 pt-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                  <span className="text-slate-600">
                    Interest share of payments made:{' '}
                    <strong className="font-mono text-slate-900 tabular-nums">
                      {formatPercent(metrics.interestShareOfPIPercent, 1)} interest
                    </strong>{' '}
                    <span className="text-slate-400" aria-hidden="true">
                      ·
                    </span>{' '}
                    <span className="font-mono text-emerald-700 tabular-nums">
                      {formatPercent(100 - metrics.interestShareOfPIPercent, 1)} principal
                    </span>
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    Adds{' '}
                    <strong className="font-mono text-slate-900">
                      +{formatCurrency(metrics.interestImpactOnSalePrice)}
                    </strong>{' '}
                    to break-even price
                  </span>
                </div>
                <div
                  className="h-2 w-full rounded-full overflow-hidden flex bg-slate-100"
                  role="img"
                  aria-label="Interest versus principal split of mortgage payments made"
                >
                  <div
                    className="bg-teal-700 h-full transition-all duration-200"
                    style={{ width: `${Math.min(100, metrics.interestShareOfPIPercent)}%` }}
                  />
                  <div
                    className="bg-emerald-600 h-full transition-all duration-200"
                    style={{ width: `${Math.max(0, 100 - metrics.interestShareOfPIPercent)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Inline Amortization Schedule Generator */}
            <div className="pt-2 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setShowInlineAmortization((prev) => !prev)}
                  aria-expanded={showInlineAmortization}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                >
                  <CalendarRange className="w-3.5 h-3.5" aria-hidden="true" />
                  {showInlineAmortization
                    ? 'Hide Amortization Schedule'
                    : 'Generate Amortization Schedule'}
                  {showInlineAmortization ? (
                    <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>

                <div className="flex items-center gap-4 text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigateView('amortization')}
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-teal-800 hover:underline transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>Full Chart View</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onExportAmortizationCsv}
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-teal-800 hover:underline transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                    <span>Schedule CSV</span>
                  </button>
                </div>
              </div>

              {showInlineAmortization && (
                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-600 tabular-nums">
                      Accumulated interest through month {inputs.monthsOwned}:{' '}
                      <strong className="font-mono text-teal-800">
                        {formatCurrency(metrics.totalInterestPaid)}
                      </strong>
                    </span>

                    <div
                      role="group"
                      aria-label="Inline amortization schedule scope"
                      className="inline-flex items-center p-0.5 bg-slate-100 rounded-md"
                    >
                      <button
                        type="button"
                        onClick={() => setInlineScheduleScope('ownership')}
                        className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                          inlineScheduleScope === 'ownership'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Ownership ({inputs.monthsOwned} mos)
                      </button>
                      <button
                        type="button"
                        onClick={() => setInlineScheduleScope('yearly')}
                        className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                          inlineScheduleScope === 'yearly'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Full Loan (Yearly)
                      </button>
                    </div>
                  </div>

                  <div className="max-h-72 overflow-y-auto border-y border-slate-200">
                    {inlineScheduleScope === 'ownership' ? (
                      ownershipMonths.length > 0 ? (
                        <table className="w-full text-xs">
                          <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
                            <tr>
                              <th className="py-2 px-2.5 text-left font-medium">Mo</th>
                              <th className="py-2 px-2.5 text-right font-medium">Payment</th>
                              <th className="py-2 px-2.5 text-right font-medium">Principal</th>
                              <th className="py-2 px-2.5 text-right font-medium">Interest</th>
                              <th className="py-2 px-2.5 text-right font-medium">Accum. Interest</th>
                              <th className="py-2 px-2.5 text-right font-medium">Balance</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                            {ownershipMonths.map((row) => (
                              <tr
                                key={row.month}
                                className={`h-8 hover:bg-slate-50 ${
                                  row.month === inputs.monthsOwned ? 'bg-teal-50/60 font-medium' : ''
                                }`}
                              >
                                <td className="px-2.5 text-left text-slate-700">{row.month}</td>
                                <td className="px-2.5 text-right text-slate-700">
                                  {formatCurrency(row.scheduledPayment + row.extraPrincipal)}
                                </td>
                                <td className="px-2.5 text-right text-emerald-700">
                                  {formatCurrency(row.principalPayment + row.extraPrincipal)}
                                </td>
                                <td className="px-2.5 text-right text-slate-700">
                                  {formatCurrency(row.interestPayment)}
                                </td>
                                <td className="px-2.5 text-right text-teal-800 font-medium">
                                  {formatCurrency(row.cumulativeInterest)}
                                </td>
                                <td className="px-2.5 text-right text-slate-900">
                                  {formatCurrency(row.remainingBalance)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <div className="py-6 text-center text-xs text-slate-500">
                          Set Monthly Payments Made above 0 to view month-by-month ownership amortization.
                        </div>
                      )
                    ) : (
                      <table className="w-full text-xs">
                        <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
                          <tr>
                            <th className="py-2 px-2.5 text-left font-medium">Year</th>
                            <th className="py-2 px-2.5 text-right font-medium">Principal</th>
                            <th className="py-2 px-2.5 text-right font-medium">Interest</th>
                            <th className="py-2 px-2.5 text-right font-medium">Accum. Interest</th>
                            <th className="py-2 px-2.5 text-right font-medium">End Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                          {metrics.yearlyProjection.map((row) => {
                            const isOwnedYear =
                              inputs.monthsOwned > 0 &&
                              row.year === Math.ceil(inputs.monthsOwned / 12);
                            return (
                              <tr
                                key={row.year}
                                className={`h-8 hover:bg-slate-50 ${
                                  isOwnedYear ? 'bg-teal-50/60 font-medium' : ''
                                }`}
                              >
                                <td className="px-2.5 text-left font-sans text-slate-800">
                                  Yr {row.year}
                                </td>
                                <td className="px-2.5 text-right text-emerald-700">
                                  {formatCurrency(row.principalPaid)}
                                </td>
                                <td className="px-2.5 text-right text-slate-700">
                                  {formatCurrency(row.interestPaid)}
                                </td>
                                <td className="px-2.5 text-right text-teal-800 font-medium">
                                  {formatCurrency(row.cumulativeInterest)}
                                </td>
                                <td className="px-2.5 text-right text-slate-900">
                                  {formatCurrency(row.endingBalance)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </SectionPanel>

      {/* 03. Home Improvements */}
      <SectionPanel
        id="section-improvements"
        stepNumber="03"
        title="Home Improvements & Upgrades"
        subtitle="Itemize renovations, system replacements, and permanent upgrades"
        summaryLabel="Total upgrades"
        summaryValue={formatCurrency(metrics.totalImprovements)}
      >
        <ImprovementsEditor
          items={inputs.improvements}
          onChange={(items) => onUpdate('improvements', items)}
        />
      </SectionPanel>

      {/* 04. Ongoing Ownership Costs */}
      <SectionPanel
        id="section-carrying"
        stepNumber="04"
        title="Ongoing Ownership & Carrying Costs"
        subtitle="Property taxes, homeowners insurance, HOA dues, PMI, and routine upkeep"
        summaryLabel={inputs.includeCarryingCosts ? 'Included total' : 'Excluded'}
        summaryValue={formatCurrency(metrics.totalCarryingCosts)}
      >
        <div className="pt-4 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={inputs.includeCarryingCosts}
                onChange={(e) => onUpdate('includeCarryingCosts', e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700 cursor-pointer"
              />
              <span>Include ongoing carrying costs in break-even sale price</span>
            </label>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {formatCurrency(metrics.totalCarryingCosts)} over {formatMonthsAsDuration(inputs.monthsOwned)}
            </span>
          </div>

          <div
            className={`grid grid-cols-1 sm:grid-cols-2 gap-5 transition-opacity ${
              inputs.includeCarryingCosts ? 'opacity-100' : 'opacity-50'
            }`}
          >
            <DualModeField
              id="property-tax"
              label="Annual Property Taxes"
              mode={inputs.propertyTaxMode}
              value={inputs.propertyTaxValue}
              onModeChange={handlePropertyTaxModeChange}
              onValueChange={(val) => onUpdate('propertyTaxValue', val)}
              percentLabel="% / yr"
              dollarLabel="$ / yr"
              maxPercent={6}
              stepPercent={0.05}
              stepDollar={250}
              helperText={`${formatCurrency(metrics.annualPropertyTax)}/yr · ${formatCurrency(metrics.totalPropertyTax)} paid`}
            />

            <NumberField
              id="annual-insurance"
              label="Homeowners Insurance"
              prefix="$"
              suffix="/ yr"
              value={inputs.annualInsurance}
              onChange={(val) => onUpdate('annualInsurance', val)}
              step={100}
              helperText={`${formatCurrency(metrics.totalInsurance)} paid over ownership`}
            />

            <NumberField
              id="monthly-hoa"
              label="HOA / Condo Dues"
              prefix="$"
              suffix="/ mo"
              value={inputs.monthlyHoa}
              onChange={(val) => onUpdate('monthlyHoa', val)}
              step={25}
              helperText={`${formatCurrency(metrics.totalHoa)} paid over ownership`}
            />

            <DualModeField
              id="maintenance-cost"
              label="Routine Maintenance & Repairs"
              mode={inputs.maintenanceMode}
              value={inputs.maintenanceValue}
              onModeChange={handleMaintenanceModeChange}
              onValueChange={(val) => onUpdate('maintenanceValue', val)}
              percentLabel="% / yr"
              dollarLabel="$ / mo"
              maxPercent={5}
              stepPercent={0.25}
              stepDollar={50}
              helperText={`${formatCurrency(metrics.annualMaintenance / 12)}/mo · ${formatCurrency(metrics.totalMaintenance)} paid`}
            />

            <NumberField
              id="monthly-pmi"
              label="Private Mortgage Insurance (PMI)"
              prefix="$"
              suffix="/ mo"
              value={inputs.monthlyPmi}
              onChange={(val) => onUpdate('monthlyPmi', val)}
              step={15}
              helperText={
                metrics.downPaymentPercent >= 20
                  ? 'Not typically required at 20%+ down payment'
                  : `${formatCurrency(metrics.totalPmiPaid)} paid (${metrics.pmiMonthsCharged} mos · auto-drops at 78% LTV)`
              }
            />

            <NumberField
              id="other-carrying"
              label="Other Carrying Costs"
              prefix="$"
              suffix="/ mo"
              value={inputs.monthlyOtherCarrying}
              onChange={(val) => onUpdate('monthlyOtherCarrying', val)}
              step={25}
              helperText={`Assessments, flood insurance, or extra utilities (${formatCurrency(metrics.totalOtherCarrying)})`}
            />
          </div>

          {/* Optional Rent Offset */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <label className="inline-flex items-center gap-2.5 text-sm font-medium text-slate-800 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={inputs.includeRentOffset}
                onChange={(e) => onUpdate('includeRentOffset', e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700 cursor-pointer"
              />
              <span>Credit equivalent rent avoided (compare vs. renting or rental income)</span>
            </label>

            {inputs.includeRentOffset && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <NumberField
                  id="equivalent-rent"
                  label="Monthly Equivalent Rent / Rental Income"
                  prefix="$"
                  suffix="/ mo"
                  value={inputs.monthlyEquivalentRent}
                  onChange={(val) => onUpdate('monthlyEquivalentRent', val)}
                  step={100}
                  helperText={`Reduces required break-even net by ${formatCurrency(metrics.rentOffsetCredit)}`}
                />
                <p className="text-xs text-slate-500 leading-relaxed pb-2">
                  Useful if you lived in the home instead of paying rent, or collected monthly rent
                  from tenants on an investment property.
                </p>
              </div>
            )}
          </div>
        </div>
      </SectionPanel>

      {/* 05. Selling Costs, Profit Target & Taxes */}
      <SectionPanel
        id="section-selling"
        stepNumber="05"
        title="Selling Costs, Profit Margin & Taxes"
        subtitle="Agent commissions, transfer taxes, target profit margin on investment, and capital gains"
        summaryLabel={inputs.targetProfitMarginPercent > 0 ? 'Target profit' : 'Est. selling fees'}
        summaryValue={
          inputs.targetProfitMarginPercent > 0
            ? `+${formatCurrency(metrics.targetProfitDollar)}`
            : formatCurrency(metrics.fullBreakEvenDetails.totalSellingCosts)
        }
      >
        <div className="pt-4 space-y-5">
          {/* Target Profit Margin Block */}
          <div className="pb-5 border-b border-slate-100 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="target-profit-margin"
                className="text-sm font-medium text-slate-800"
              >
                Target Profit Margin (% of Total Investment)
              </label>
              <div className="flex items-center gap-1 text-xs">
                {PROFIT_MARGIN_QUICK_OPTIONS.map((pct) => (
                  <button
                    key={pct}
                    type="button"
                    onClick={() => onUpdate('targetProfitMarginPercent', pct)}
                    className={`px-2 py-1 rounded-md font-mono transition-colors cursor-pointer whitespace-nowrap ${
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

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="relative flex items-center">
                <input
                  id="target-profit-margin"
                  type="number"
                  inputMode="decimal"
                  min={0}
                  max={200}
                  step={0.5}
                  value={Number.isFinite(inputs.targetProfitMarginPercent) ? inputs.targetProfitMarginPercent : 0}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value);
                    onUpdate(
                      'targetProfitMarginPercent',
                      Number.isNaN(parsed) ? 0 : Math.max(0, Math.min(200, parsed))
                    );
                  }}
                  className="w-full h-10 pl-3 pr-10 rounded-lg border border-slate-200 bg-white text-sm font-mono tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
                <span className="pointer-events-none absolute right-3 text-xs font-mono text-slate-400">
                  %
                </span>
              </div>

              <div className="text-xs text-slate-600 leading-relaxed tabular-nums">
                {inputs.targetProfitMarginPercent > 0 ? (
                  <>
                    Adds{' '}
                    <strong className="font-mono text-emerald-700">
                      +{formatCurrency(metrics.targetProfitDollar)}
                    </strong>{' '}
                    net profit on your {formatCurrency(metrics.totalCashInvestedFull)} investment
                    {' '}→{' '}
                    <strong className="font-mono text-slate-900">
                      {formatCurrency(metrics.targetSalePrice)}
                    </strong>{' '}
                    sale price.
                  </>
                ) : (
                  <>Set to 0% for pure break-even, or add a percentage return above total investment.</>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <NumberField
              id="listing-agent-pct"
              label="Listing Agent Commission"
              suffix="%"
              value={inputs.listingAgentPercent}
              onChange={(val) => onUpdate('listingAgentPercent', val)}
              max={10}
              step={0.25}
              helperText={`${formatCurrency(
                metrics.targetSalePrice * (inputs.listingAgentPercent / 100)
              )} at ${inputs.targetProfitMarginPercent > 0 ? 'target price' : 'break-even'}`}
            />

            <NumberField
              id="buyer-agent-pct"
              label="Buyer Agent Commission"
              suffix="%"
              value={inputs.buyerAgentPercent}
              onChange={(val) => onUpdate('buyerAgentPercent', val)}
              max={10}
              step={0.25}
              helperText={`${formatCurrency(
                metrics.targetSalePrice * (inputs.buyerAgentPercent / 100)
              )} at ${inputs.targetProfitMarginPercent > 0 ? 'target price' : 'break-even'}`}
            />

            <NumberField
              id="seller-closing-pct"
              label="Transfer Taxes, Title & Escrow"
              suffix="%"
              value={inputs.sellerClosingPercent}
              onChange={(val) => onUpdate('sellerClosingPercent', val)}
              max={10}
              step={0.25}
              helperText={`${formatCurrency(
                metrics.targetSaleDetails.sellerClosingPercentCost
              )} (${formatPercent(metrics.totalSellingPercent, 2)} total % fees)`}
            />

            <NumberField
              id="fixed-selling-costs"
              label="Fixed Selling & Prep Costs"
              prefix="$"
              value={inputs.fixedSellingCosts}
              onChange={(val) => onUpdate('fixedSellingCosts', val)}
              step={500}
              helperText="Staging, pre-listing repairs, attorney, seller concessions, moving"
            />
          </div>

          {/* Tax Filing Status */}
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div className="space-y-2">
              <div className="text-sm font-medium text-slate-700">
                Capital Gains Tax Status
              </div>
              <div
                role="group"
                aria-label="Capital gains tax status"
                className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1 bg-slate-100 rounded-lg"
              >
                {(
                  [
                    { id: 'primary_single', label: 'Primary · Single ($250k)' },
                    { id: 'primary_married', label: 'Primary · Married ($500k)' },
                    { id: 'investment', label: 'Investment (No Exclusion)' },
                  ] as { id: TaxFilingStatus; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onUpdate('taxStatus', opt.id)}
                    className={`px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap truncate ${
                      inputs.taxStatus === opt.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-start">
              <NumberField
                id="cap-gains-rate"
                label="Effective Capital Gains Tax Rate"
                suffix="%"
                value={inputs.capitalGainsTaxRate}
                onChange={(val) => onUpdate('capitalGainsTaxRate', val)}
                max={50}
                step={1}
                helperText="Combined federal + state rate on gains above exclusion"
              />

              <div className="pt-1 sm:pt-6 text-xs text-slate-600 leading-relaxed space-y-1">
                <div>
                  Adjusted IRS Cost Basis:{' '}
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {formatCurrency(metrics.adjustedTaxBasis)}
                  </span>
                </div>
                {inputs.taxStatus !== 'investment' && inputs.monthsOwned < 24 ? (
                  <p className="text-amber-700 font-medium">
                    Owned under 24 months: Section 121 exclusion does not apply yet ($0 excluded).
                  </p>
                ) : (
                  <div>
                    Active Tax Exclusion:{' '}
                    <span className="font-mono font-medium text-slate-900 tabular-nums">
                      {formatCurrency(metrics.taxExclusionAmount)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </SectionPanel>
    </div>
  );
}
