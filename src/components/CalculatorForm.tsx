import { useState } from 'react';
import { CalendarRange, ChevronDown, ChevronUp, Download, ExternalLink } from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';
import { interpolate } from '../i18n/translations';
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

const TERM_OPTIONS = [15, 20, 25, 30];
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
  const { locale, t } = useLocale();
  const [showInlineAmortization, setShowInlineAmortization] = useState(false);
  const [inlineScheduleScope, setInlineScheduleScope] = useState<'ownership' | 'yearly'>('ownership');
  const maxSliderMonths = Math.max(inputs.loanTermYears * 12, inputs.monthsOwned, 120);
  const ownershipMonths = metrics.monthlySchedule.slice(0, Math.max(0, inputs.monthsOwned));

  const fmt = (val: number, sign = false) => formatCurrency(val, sign, locale);
  const fmtPct = (val: number, dec = 1, sign = false) => formatPercent(val, dec, sign, locale);
  const fmtDur = (months: number) => formatMonthsAsDuration(months, locale);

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

  const effectiveGainRate = inputs.marginalTaxRate * 0.5;

  return (
    <div className="space-y-5">
      {/* 01. Purchase & Canadian Mortgage Terms */}
      <SectionPanel
        id="section-purchase"
        stepNumber="01"
        title={t.form.sec1Title}
        subtitle={t.form.sec1Subtitle}
        summaryLabel={t.form.sec1Summary}
        summaryValue={fmt(metrics.loanAmount)}
      >
        <div className="pt-4 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <NumberField
              id="purchase-price"
              label={t.form.purchasePrice}
              prefix="$"
              value={inputs.purchasePrice}
              onChange={(val) => onUpdate('purchasePrice', val)}
              step={5000}
              helperText={t.form.purchasePriceHelper}
            />

            <DualModeField
              id="down-payment"
              label={t.form.downPayment}
              mode={inputs.downPaymentMode}
              value={inputs.downPaymentValue}
              onModeChange={handleDownPaymentModeChange}
              onValueChange={(val) => onUpdate('downPaymentValue', val)}
              stepPercent={1}
              stepDollar={5000}
              helperText={
                inputs.downPaymentMode === 'percent'
                  ? `${fmt(metrics.downPaymentDollar)} ${interpolate(t.form.downCashLoan, {
                      loan: fmt(metrics.loanAmount),
                    })}`
                  : `${fmtPct(metrics.downPaymentPercent, 1)} ${interpolate(t.form.downPctLoan, {
                      loan: fmt(metrics.loanAmount),
                    })}`
              }
            />

            <NumberField
              id="interest-rate"
              label={t.form.interestRate}
              suffix="%"
              value={inputs.interestRate}
              onChange={(val) => onUpdate('interestRate', val)}
              max={25}
              step={0.05}
              helperText={
                metrics.loanAmount > 0
                  ? interpolate(t.form.monthlyPIHelper, { amount: fmt(metrics.monthlyPI) })
                  : t.form.cashPurchaseHelper
              }
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="loan-term" className="block text-sm font-medium text-slate-700">
                  {t.form.amortizationPeriod}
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
                      {yr}
                      {t.form.yearShort}
                    </button>
                  ))}
                </div>
              </div>
              <div className="relative flex items-center">
                <input
                  id="loan-term"
                  type="number"
                  min={1}
                  max={40}
                  step={1}
                  value={inputs.loanTermYears}
                  onChange={(e) =>
                    onUpdate(
                      'loanTermYears',
                      Math.max(1, Math.min(40, parseInt(e.target.value, 10) || 1))
                    )
                  }
                  className="w-full h-10 pl-3 pr-14 rounded-lg border border-slate-200 bg-white text-sm font-mono tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
                <span className="pointer-events-none absolute right-3 text-xs font-mono text-slate-400">
                  {t.form.yearsSuffix}
                </span>
              </div>
              <p className="text-xs text-slate-500 tabular-nums">
                {interpolate(t.form.totalScheduledPayments, { count: inputs.loanTermYears * 12 })}
              </p>
            </div>

            <DualModeField
              id="buyer-closing"
              label={t.form.buyerClosingCosts}
              mode={inputs.buyerClosingMode}
              value={inputs.buyerClosingValue}
              onModeChange={handleBuyerClosingModeChange}
              onValueChange={(val) => onUpdate('buyerClosingValue', val)}
              maxPercent={15}
              stepPercent={0.25}
              stepDollar={500}
              helperText={
                inputs.buyerClosingMode === 'percent'
                  ? interpolate(t.form.buyerClosingHelperPct, {
                      amount: fmt(metrics.buyerClosingDollar),
                    })
                  : interpolate(t.form.buyerClosingHelperDollar, {
                      pct: fmtPct(
                        metrics.purchasePrice > 0
                          ? (metrics.buyerClosingDollar / metrics.purchasePrice) * 100
                          : 0,
                        2
                      ),
                    })
              }
            />

            {/* Canadian CMHC Mortgage Default Insurance */}
            <div className="space-y-1.5 pt-1 sm:pt-6">
              <label className="inline-flex items-start gap-2.5 text-xs font-medium text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={inputs.includeCmhcInsurance}
                  onChange={(e) => onUpdate('includeCmhcInsurance', e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 text-teal-700 focus:ring-teal-700 cursor-pointer shrink-0"
                />
                <span>{t.form.cmhcToggleLabel}</span>
              </label>
              <p className="text-xs text-slate-500 pl-6 tabular-nums">
                {metrics.downPaymentPercent >= 20
                  ? t.form.cmhcNotRequired
                  : metrics.purchasePrice >= 1500000
                  ? t.form.cmhcOverCap
                  : inputs.includeCmhcInsurance && metrics.cmhcInsuranceAmount > 0
                  ? interpolate(t.form.cmhcAppliedNote, {
                      amount: fmt(metrics.cmhcInsuranceAmount),
                      rate: metrics.cmhcRatePercent.toFixed(2),
                    })
                  : t.form.cmhcNotRequired}
              </p>
            </div>
          </div>
        </div>
      </SectionPanel>

      {/* 02. Payments Made & Loan Status */}
      <SectionPanel
        id="section-payments"
        stepNumber="02"
        title={t.form.sec2Title}
        subtitle={t.form.sec2Subtitle}
        summaryLabel={t.form.sec2Summary}
        summaryValue={fmt(metrics.totalPIPaid)}
      >
        <div className="pt-4 space-y-5">
          {/* Payments Made Slider + Input */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="months-owned" className="text-sm font-medium text-slate-700">
                {t.form.paymentsMadeLabel}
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
                    {m / 12}
                    {t.form.yearShort}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              <div className="sm:col-span-8 space-y-1">
                <input
                  type="range"
                  aria-label={t.form.monthsSliderAria}
                  min={0}
                  max={Math.min(maxSliderMonths, 360)}
                  step={1}
                  value={Math.min(Math.min(maxSliderMonths, 360), inputs.monthsOwned)}
                  onChange={(e) => onUpdate('monthsOwned', Number(e.target.value))}
                  className="w-full"
                />
                <div className="flex justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                  <span>0 {t.form.moShort}</span>
                  <span>{fmtDur(inputs.monthsOwned)}</span>
                  <span>
                    {Math.round(Math.min(maxSliderMonths, 360) / 12)} {t.form.yrsShort}
                  </span>
                </div>
              </div>

              <div className="sm:col-span-4 relative">
                <input
                  id="months-owned"
                  type="number"
                  min={0}
                  max={480}
                  step={1}
                  value={inputs.monthsOwned}
                  onChange={(e) =>
                    onUpdate(
                      'monthsOwned',
                      Math.max(0, Math.min(480, parseInt(e.target.value, 10) || 0))
                    )
                  }
                  className="w-full h-10 pl-3 pr-16 rounded-lg border border-slate-200 bg-white text-sm font-mono tabular-nums text-slate-900 focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400">
                  {t.form.monthsSuffix}
                </span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <NumberField
              id="extra-monthly-principal"
              label={t.form.extraMonthlyPrincipal}
              prefix="$"
              suffix={t.form.perMonth}
              value={inputs.extraMonthlyPrincipal}
              onChange={(val) => onUpdate('extraMonthlyPrincipal', val)}
              step={50}
              helperText={t.form.extraMonthlyHelper}
            />

            <NumberField
              id="lump-sum-principal"
              label={t.form.lumpSumPrincipal}
              prefix="$"
              value={inputs.lumpSumPrincipal}
              onChange={(val) => onUpdate('lumpSumPrincipal', val)}
              step={1000}
              helperText={t.form.lumpSumHelper}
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
              <span>{t.form.overrideBalanceLabel}</span>
            </label>

            {inputs.useCustomBalanceOverride && (
              <div className="mt-3 max-w-xs">
                <NumberField
                  id="custom-remaining-balance"
                  label={t.form.currentPayoffBalance}
                  prefix="$"
                  value={inputs.customRemainingBalance}
                  onChange={(val) => onUpdate('customRemainingBalance', val)}
                  step={1000}
                  helperText={t.form.currentPayoffHelper}
                />
              </div>
            )}
          </div>

          {/* Inline Mortgage Amortization Readout Strip */}
          <div className="pt-4 border-t border-slate-200 space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div>
                <div className="text-xs text-slate-500">{t.form.monthlyPI}</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 tabular-nums">
                  {fmt(metrics.monthlyPI)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{t.form.principalPaid}</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-emerald-700 tabular-nums">
                  {fmt(metrics.totalPrincipalPaid)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{t.form.accumulatedInterest}</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-teal-800 tabular-nums">
                  {fmt(metrics.totalInterestPaid)}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500">{t.form.remainingBalance}</div>
                <div className="mt-0.5 text-sm font-mono font-semibold text-slate-900 tabular-nums">
                  {fmt(metrics.remainingBalance)}
                </div>
              </div>
            </div>

            {/* Accumulated Interest Share & Break-Even Impact */}
            {metrics.totalPIPaid > 0 && (
              <div className="space-y-2 pt-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                  <span className="text-slate-600">
                    {t.form.interestShareLabel}{' '}
                    <strong className="font-mono text-slate-900 tabular-nums">
                      {fmtPct(metrics.interestShareOfPIPercent, 1)} {t.form.interestWord}
                    </strong>{' '}
                    <span className="text-slate-400" aria-hidden="true">
                      ·
                    </span>{' '}
                    <span className="font-mono text-emerald-700 tabular-nums">
                      {fmtPct(100 - metrics.interestShareOfPIPercent, 1)} {t.form.principalWord}
                    </span>
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    {t.form.addsToBreakEvenPre}{' '}
                    <strong className="font-mono text-slate-900">
                      +{fmt(metrics.interestImpactOnSalePrice)}
                    </strong>{' '}
                    {t.form.addsToBreakEvenPost}
                  </span>
                </div>
                <div
                  className="h-2 w-full rounded-full overflow-hidden flex bg-slate-100"
                  role="img"
                  aria-label={t.form.interestSplitAria}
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
                  {showInlineAmortization ? t.form.hideSchedule : t.form.generateSchedule}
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
                    <span>{t.form.fullChartView}</span>
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    onClick={onExportAmortizationCsv}
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-teal-800 hover:underline transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Download className="w-3 h-3" aria-hidden="true" />
                    <span>{t.form.scheduleCsv}</span>
                  </button>
                </div>
              </div>

              {showInlineAmortization && (
                <div className="mt-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-slate-600 tabular-nums">
                      {interpolate(t.form.accumInterestThrough, { months: inputs.monthsOwned })}{' '}
                      <strong className="font-mono text-teal-800">
                        {fmt(metrics.totalInterestPaid)}
                      </strong>
                    </span>

                    <div
                      role="group"
                      aria-label={t.form.scheduleScopeAria}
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
                        {interpolate(t.form.ownershipScope, { months: inputs.monthsOwned })}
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
                        {t.form.fullLoanYearly}
                      </button>
                    </div>
                  </div>

                  <div className="max-h-72 overflow-y-auto border-y border-slate-200">
                    {inlineScheduleScope === 'ownership' ? (
                      ownershipMonths.length > 0 ? (
                        <table className="w-full text-xs">
                          <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
                            <tr>
                              <th className="py-2 px-2.5 text-left font-medium">{t.form.colMo}</th>
                              <th className="py-2 px-2.5 text-right font-medium">{t.form.colPayment}</th>
                              <th className="py-2 px-2.5 text-right font-medium">{t.form.colPrincipal}</th>
                              <th className="py-2 px-2.5 text-right font-medium">{t.form.colInterest}</th>
                              <th className="py-2 px-2.5 text-right font-medium">{t.form.colAccumInterest}</th>
                              <th className="py-2 px-2.5 text-right font-medium">{t.form.colBalance}</th>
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
                                  {fmt(row.scheduledPayment + row.extraPrincipal)}
                                </td>
                                <td className="px-2.5 text-right text-emerald-700">
                                  {fmt(row.principalPayment + row.extraPrincipal)}
                                </td>
                                <td className="px-2.5 text-right text-slate-700">
                                  {fmt(row.interestPayment)}
                                </td>
                                <td className="px-2.5 text-right text-teal-800 font-medium">
                                  {fmt(row.cumulativeInterest)}
                                </td>
                                <td className="px-2.5 text-right text-slate-900">
                                  {fmt(row.remainingBalance)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      ) : (
                        <div className="py-6 text-center text-xs text-slate-500">
                          {t.form.emptyOwnershipMsg}
                        </div>
                      )
                    ) : (
                      <table className="w-full text-xs">
                        <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-500">
                          <tr>
                            <th className="py-2 px-2.5 text-left font-medium">{t.form.colYear}</th>
                            <th className="py-2 px-2.5 text-right font-medium">{t.form.colPrincipal}</th>
                            <th className="py-2 px-2.5 text-right font-medium">{t.form.colInterest}</th>
                            <th className="py-2 px-2.5 text-right font-medium">{t.form.colAccumInterest}</th>
                            <th className="py-2 px-2.5 text-right font-medium">{t.form.colEndBalance}</th>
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
                                  {t.form.yrPrefix} {row.year}
                                </td>
                                <td className="px-2.5 text-right text-emerald-700">
                                  {fmt(row.principalPaid)}
                                </td>
                                <td className="px-2.5 text-right text-slate-700">
                                  {fmt(row.interestPaid)}
                                </td>
                                <td className="px-2.5 text-right text-teal-800 font-medium">
                                  {fmt(row.cumulativeInterest)}
                                </td>
                                <td className="px-2.5 text-right text-slate-900">
                                  {fmt(row.endingBalance)}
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
        title={t.form.sec3Title}
        subtitle={t.form.sec3Subtitle}
        summaryLabel={t.form.sec3Summary}
        summaryValue={fmt(metrics.totalImprovements)}
      >
        <ImprovementsEditor
          items={inputs.improvements}
          onChange={(items) => onUpdate('improvements', items)}
        />
      </SectionPanel>

      {/* 04. Ongoing Ownership Costs (Canadian: No US PMI, Condo/Strata Fees) */}
      <SectionPanel
        id="section-carrying"
        stepNumber="04"
        title={t.form.sec4Title}
        subtitle={t.form.sec4Subtitle}
        summaryLabel={
          inputs.includeCarryingCosts ? t.form.sec4SummaryIncluded : t.form.sec4SummaryExcluded
        }
        summaryValue={fmt(metrics.totalCarryingCosts)}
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
              <span>{t.form.includeCarryingLabel}</span>
            </label>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {interpolate(t.form.overDuration, {
                amount: fmt(metrics.totalCarryingCosts),
                duration: fmtDur(inputs.monthsOwned),
              })}
            </span>
          </div>

          <div
            className={`grid grid-cols-1 sm:grid-cols-2 gap-5 transition-opacity ${
              inputs.includeCarryingCosts ? 'opacity-100' : 'opacity-50'
            }`}
          >
            <DualModeField
              id="property-tax"
              label={t.form.propertyTaxLabel}
              mode={inputs.propertyTaxMode}
              value={inputs.propertyTaxValue}
              onModeChange={handlePropertyTaxModeChange}
              onValueChange={(val) => onUpdate('propertyTaxValue', val)}
              percentLabel={`% ${t.form.perYear}`}
              dollarLabel={`$ ${t.form.perYear}`}
              maxPercent={6}
              stepPercent={0.05}
              stepDollar={250}
              helperText={interpolate(t.form.propertyTaxHelper, {
                annual: fmt(metrics.annualPropertyTax),
                paid: fmt(metrics.totalPropertyTax),
              })}
            />

            <NumberField
              id="annual-insurance"
              label={t.form.insuranceLabel}
              prefix="$"
              suffix={t.form.perYear}
              value={inputs.annualInsurance}
              onChange={(val) => onUpdate('annualInsurance', val)}
              step={100}
              helperText={interpolate(t.form.paidOverOwnership, {
                amount: fmt(metrics.totalInsurance),
              })}
            />

            <NumberField
              id="monthly-condo"
              label={t.form.condoFeesLabel}
              prefix="$"
              suffix={t.form.perMonth}
              value={inputs.monthlyCondoFees}
              onChange={(val) => onUpdate('monthlyCondoFees', val)}
              step={25}
              helperText={interpolate(t.form.paidOverOwnership, {
                amount: fmt(metrics.totalCondoFees),
              })}
            />

            <DualModeField
              id="maintenance-cost"
              label={t.form.maintenanceLabel}
              mode={inputs.maintenanceMode}
              value={inputs.maintenanceValue}
              onModeChange={handleMaintenanceModeChange}
              onValueChange={(val) => onUpdate('maintenanceValue', val)}
              percentLabel={`% ${t.form.perYear}`}
              dollarLabel={`$ ${t.form.perMonth}`}
              maxPercent={5}
              stepPercent={0.25}
              stepDollar={50}
              helperText={interpolate(t.form.maintenanceHelper, {
                monthly: fmt(metrics.annualMaintenance / 12),
                paid: fmt(metrics.totalMaintenance),
              })}
            />

            <div className="sm:col-span-2">
              <NumberField
                id="other-carrying"
                label={t.form.otherCarryingLabel}
                prefix="$"
                suffix={t.form.perMonth}
                value={inputs.monthlyOtherCarrying}
                onChange={(val) => onUpdate('monthlyOtherCarrying', val)}
                step={25}
                helperText={interpolate(t.form.otherCarryingHelper, {
                  amount: fmt(metrics.totalOtherCarrying),
                })}
              />
            </div>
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
              <span>{t.form.rentOffsetLabel}</span>
            </label>

            {inputs.includeRentOffset && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                <NumberField
                  id="equivalent-rent"
                  label={t.form.rentOffsetFieldLabel}
                  prefix="$"
                  suffix={t.form.perMonth}
                  value={inputs.monthlyEquivalentRent}
                  onChange={(val) => onUpdate('monthlyEquivalentRent', val)}
                  step={100}
                  helperText={interpolate(t.form.rentOffsetHelper, {
                    amount: fmt(metrics.rentOffsetCredit),
                  })}
                />
                <p className="text-xs text-slate-500 leading-relaxed pb-2">
                  {t.form.rentOffsetNote}
                </p>
              </div>
            )}
          </div>
        </div>
      </SectionPanel>

      {/* 05. Selling Costs, Profit Target & CRA Taxes */}
      <SectionPanel
        id="section-selling"
        stepNumber="05"
        title={t.form.sec5Title}
        subtitle={t.form.sec5Subtitle}
        summaryLabel={
          inputs.targetProfitMarginPercent > 0 ? t.form.sec5SummaryProfit : t.form.sec5SummaryFees
        }
        summaryValue={
          inputs.targetProfitMarginPercent > 0
            ? `+${fmt(metrics.targetProfitDollar)}`
            : fmt(metrics.fullBreakEvenDetails.totalSellingCosts)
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
                {t.form.targetProfitMarginLabel}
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
                  value={
                    Number.isFinite(inputs.targetProfitMarginPercent)
                      ? inputs.targetProfitMarginPercent
                      : 0
                  }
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
                    {t.form.targetProfitAddsPre}{' '}
                    <strong className="font-mono text-emerald-700">
                      +{fmt(metrics.targetProfitDollar)}
                    </strong>{' '}
                    {interpolate(t.form.targetProfitAddsMid, {
                      invested: fmt(metrics.totalCashInvestedFull),
                    })}{' '}
                    <strong className="font-mono text-slate-900">
                      {fmt(metrics.targetSalePrice)}
                    </strong>
                    {t.form.targetProfitAddsPost ? ` ${t.form.targetProfitAddsPost}` : '.'}
                  </>
                ) : (
                  <>{t.form.targetProfitZeroHint}</>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <NumberField
              id="listing-agent-pct"
              label={t.form.listingAgentLabel}
              suffix="%"
              value={inputs.listingAgentPercent}
              onChange={(val) => onUpdate('listingAgentPercent', val)}
              max={10}
              step={0.25}
              helperText={`${fmt(
                metrics.targetSalePrice * (inputs.listingAgentPercent / 100)
              )} ${inputs.targetProfitMarginPercent > 0 ? t.form.atTargetPrice : t.form.atBreakEven}`}
            />

            <NumberField
              id="buyer-agent-pct"
              label={t.form.buyerAgentLabel}
              suffix="%"
              value={inputs.buyerAgentPercent}
              onChange={(val) => onUpdate('buyerAgentPercent', val)}
              max={10}
              step={0.25}
              helperText={`${fmt(
                metrics.targetSalePrice * (inputs.buyerAgentPercent / 100)
              )} ${inputs.targetProfitMarginPercent > 0 ? t.form.atTargetPrice : t.form.atBreakEven}`}
            />

            <NumberField
              id="seller-closing-pct"
              label={t.form.sellerClosingPctLabel}
              suffix="%"
              value={inputs.sellerClosingPercent}
              onChange={(val) => onUpdate('sellerClosingPercent', val)}
              max={10}
              step={0.05}
              helperText={`${fmt(metrics.targetSaleDetails.sellerClosingPercentCost)} ${interpolate(
                t.form.totalPctFees,
                { pct: fmtPct(metrics.totalSellingPercent, 2) }
              )}`}
            />

            <NumberField
              id="fixed-selling-costs"
              label={t.form.fixedSellingLabel}
              prefix="$"
              value={inputs.fixedSellingCosts}
              onChange={(val) => onUpdate('fixedSellingCosts', val)}
              step={500}
              helperText={t.form.fixedSellingHelper}
            />
          </div>

          {/* CRA Tax Classification */}
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div className="space-y-2">
              <div className="text-sm font-medium text-slate-700">{t.form.taxStatusLabel}</div>
              <div
                role="group"
                aria-label={t.form.taxStatusAria}
                className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg"
              >
                {(
                  [
                    { id: 'principal_residence', label: t.form.taxPrincipalResidence },
                    { id: 'investment', label: t.form.taxInvestmentProperty },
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
                id="marginal-tax-rate"
                label={t.form.marginalTaxRateLabel}
                suffix="%"
                value={inputs.marginalTaxRate}
                onChange={(val) => onUpdate('marginalTaxRate', val)}
                max={60}
                step={1}
                disabled={inputs.taxStatus === 'principal_residence'}
                helperText={interpolate(t.form.marginalTaxRateHelper, {
                  effective: fmtPct(effectiveGainRate, 1),
                })}
              />

              <div className="pt-1 sm:pt-6 text-xs text-slate-600 leading-relaxed space-y-1.5">
                <div>
                  {t.form.craAcbLabel}{' '}
                  <span className="font-mono font-medium text-slate-900 tabular-nums">
                    {fmt(metrics.adjustedCostBase)}
                  </span>
                </div>
                {inputs.taxStatus === 'principal_residence' ? (
                  <>
                    <p className="text-emerald-700 font-medium">{t.form.craExemptActive}</p>
                    {inputs.monthsOwned > 0 && inputs.monthsOwned < 12 && (
                      <p className="text-amber-700 font-medium">{t.form.craFlippingWarning}</p>
                    )}
                  </>
                ) : (
                  <p className="text-slate-600">
                    {interpolate(t.form.craInclusionSummary, {
                      effective: fmtPct(effectiveGainRate, 1),
                    })}
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </SectionPanel>
    </div>
  );
}
