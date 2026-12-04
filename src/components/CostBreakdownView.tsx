import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';
import { interpolate } from '../i18n/translations';
import { ActiveView, BreakEvenMetrics, CalculatorInputs } from '../types/calculator';
import { formatCurrency, formatMonthsAsDuration, formatPercent } from '../utils/calculations';

interface CostBreakdownViewProps {
  inputs: CalculatorInputs;
  metrics: BreakEvenMetrics;
  onNavigateView: (view: ActiveView) => void;
}

export function CostBreakdownView({
  inputs,
  metrics,
  onNavigateView,
}: CostBreakdownViewProps) {
  const { locale, t } = useLocale();
  const [perspective, setPerspective] = useState<'cashflow' | 'economic'>('cashflow');

  const fmt = (val: number, sign = false) => formatCurrency(val, sign, locale);
  const fmtPct = (val: number, dec = 1, sign = false) => formatPercent(val, dec, sign, locale);
  const fmtDur = (months: number) => formatMonthsAsDuration(months, locale);

  const hasProfitTarget = metrics.targetProfitMarginPercent > 0;
  const activeSalePrice = hasProfitTarget ? metrics.targetSalePrice : metrics.fullBreakEvenPrice;
  const d = hasProfitTarget ? metrics.targetSaleDetails : metrics.fullBreakEvenDetails;

  const costShareRows = [
    {
      label: t.breakdown.shareOriginalPurchase,
      sub: interpolate(t.breakdown.sharePurchaseSub, {
        down: fmt(metrics.downPaymentDollar),
        prin: fmt(metrics.totalPrincipalPaid),
        payoff: fmt(metrics.remainingBalance),
      }),
      amount: metrics.purchasePrice + metrics.cmhcInsuranceAmount,
      color: 'bg-slate-800',
    },
    {
      label: t.breakdown.shareInterest,
      sub: interpolate(t.breakdown.shareInterestSub, {
        rate: fmtPct(inputs.interestRate, 2),
        duration: fmtDur(inputs.monthsOwned),
      }),
      amount: metrics.totalInterestPaid,
      color: 'bg-teal-700',
    },
    {
      label: t.breakdown.shareImprovements,
      sub: `${inputs.improvements.length} ${
        inputs.improvements.length === 1
          ? t.breakdown.shareUpgradesSingular
          : t.breakdown.shareUpgradesPlural
      }`,
      amount: metrics.totalImprovements,
      color: 'bg-teal-500',
    },
    {
      label: t.breakdown.shareCarrying,
      sub: inputs.includeCarryingCosts
        ? t.breakdown.shareCarryingSubInc
        : t.breakdown.shareCarryingSubExc,
      amount: metrics.activeCarryingCosts,
      color: 'bg-amber-500',
    },
    {
      label: t.breakdown.shareBuyerClosing,
      sub: t.breakdown.shareBuyerClosingSub,
      amount: metrics.buyerClosingDollar,
      color: 'bg-slate-500',
    },
    {
      label: t.breakdown.shareSelling,
      sub: interpolate(t.breakdown.shareSellingSub, {
        pct: fmtPct(metrics.totalSellingPercent, 2),
        fixed: fmt(inputs.fixedSellingCosts),
      }),
      amount: d.totalSellingCosts,
      color: 'bg-slate-400',
    },
    ...(d.estimatedCapitalGainsTax > 0
      ? [
          {
            label: t.breakdown.shareTax,
            sub: interpolate(t.breakdown.shareTaxSub, {
              rate: fmtPct(inputs.marginalTaxRate, 1),
              gain: fmt(d.taxableCapitalGain),
            }),
            amount: d.estimatedCapitalGainsTax,
            color: 'bg-rose-500',
          },
        ]
      : []),
    ...(hasProfitTarget
      ? [
          {
            label: interpolate(t.breakdown.shareProfit, {
              pct: fmtPct(metrics.targetProfitMarginPercent, 1),
            }),
            sub: interpolate(t.breakdown.shareProfitSub, {
              pct: fmtPct(metrics.targetProfitMarginPercent, 1),
              invested: fmt(metrics.totalCashInvestedFull),
            }),
            amount: metrics.targetProfitDollar,
            color: 'bg-emerald-600',
          },
        ]
      : []),
  ];

  const totalGrossComponents = costShareRows.reduce((s, r) => s + r.amount, 0) || 1;

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <button
            type="button"
            onClick={() => onNavigateView('calculator')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 hover:underline mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            {t.breakdown.backToCalc}
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {t.breakdown.title}
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {hasProfitTarget
              ? interpolate(t.breakdown.subtitleProfit, {
                  price: fmt(activeSalePrice),
                  profit: fmt(metrics.targetProfitDollar),
                  pct: fmtPct(metrics.targetProfitMarginPercent, 1),
                })
              : interpolate(t.breakdown.subtitleBreakEven, {
                  price: fmt(activeSalePrice),
                })}
          </p>
        </div>

        {/* Perspective Switch */}
        <div
          role="group"
          aria-label={t.breakdown.perspectiveAria}
          className="inline-flex items-center p-1 bg-slate-200/70 rounded-lg"
        >
          <button
            type="button"
            onClick={() => setPerspective('cashflow')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              perspective === 'cashflow'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.breakdown.cashflowTab}
          </button>
          <button
            type="button"
            onClick={() => setPerspective('economic')}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              perspective === 'economic'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.breakdown.economicTab}
          </button>
        </div>
      </div>

      {/* Main Reconciliation Ledger */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          {perspective === 'cashflow' ? (
            <div className="divide-y divide-slate-200">
              {/* Part A: Cash Out of Pocket */}
              <div className="p-6">
                <h2 className="text-base font-semibold text-slate-900">{t.breakdown.part1Title}</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {interpolate(t.breakdown.part1Sub, { duration: fmtDur(inputs.monthsOwned) })}
                </p>

                <table className="w-full mt-4 text-sm">
                  <tbody className="divide-y divide-slate-100">
                    <tr className="h-10">
                      <td className="text-slate-700">
                        {interpolate(t.breakdown.downPaymentRow, {
                          pct: fmtPct(metrics.downPaymentPercent, 1),
                        })}
                      </td>
                      <td className="text-right font-mono tabular-nums text-slate-900">
                        {fmt(metrics.downPaymentDollar)}
                      </td>
                    </tr>
                    <tr className="h-10">
                      <td className="text-slate-700">{t.breakdown.buyerClosingRow}</td>
                      <td className="text-right font-mono tabular-nums text-slate-900">
                        {fmt(metrics.buyerClosingDollar)}
                      </td>
                    </tr>
                    <tr className="h-10">
                      <td className="text-slate-700">
                        {interpolate(t.breakdown.mortgagePaymentsRow, {
                          principal: fmt(metrics.totalPrincipalPaid),
                          interest: fmt(metrics.totalInterestPaid),
                        })}
                      </td>
                      <td className="text-right font-mono tabular-nums text-slate-900">
                        {fmt(metrics.totalPIPaid)}
                      </td>
                    </tr>
                    <tr className="h-10">
                      <td className="text-slate-700">
                        {interpolate(t.breakdown.improvementsRow, {
                          count: inputs.improvements.length,
                        })}
                      </td>
                      <td className="text-right font-mono tabular-nums text-slate-900">
                        {fmt(metrics.totalImprovements)}
                      </td>
                    </tr>
                    {inputs.includeCarryingCosts && (
                      <>
                        <tr className="h-10">
                          <td className="text-slate-700">{t.breakdown.propertyTaxesRow}</td>
                          <td className="text-right font-mono tabular-nums text-slate-900">
                            {fmt(metrics.totalPropertyTax)}
                          </td>
                        </tr>
                        <tr className="h-10">
                          <td className="text-slate-700">{t.breakdown.insuranceRow}</td>
                          <td className="text-right font-mono tabular-nums text-slate-900">
                            {fmt(metrics.totalInsurance)}
                          </td>
                        </tr>
                        {metrics.totalCondoFees > 0 && (
                          <tr className="h-10">
                            <td className="text-slate-700">{t.breakdown.condoFeesRow}</td>
                            <td className="text-right font-mono tabular-nums text-slate-900">
                              {fmt(metrics.totalCondoFees)}
                            </td>
                          </tr>
                        )}
                        <tr className="h-10">
                          <td className="text-slate-700">{t.breakdown.maintenanceRow}</td>
                          <td className="text-right font-mono tabular-nums text-slate-900">
                            {fmt(metrics.totalMaintenance + metrics.totalOtherCarrying)}
                          </td>
                        </tr>
                      </>
                    )}
                    {metrics.rentOffsetCredit > 0 && (
                      <tr className="h-10">
                        <td className="text-teal-800">{t.breakdown.lessRentOffset}</td>
                        <td className="text-right font-mono tabular-nums text-teal-800">
                          -{fmt(metrics.rentOffsetCredit)}
                        </td>
                      </tr>
                    )}
                    <tr className="h-11 font-semibold bg-slate-50/80">
                      <td className="text-slate-900 pl-2">{t.breakdown.netCashTarget}</td>
                      <td className="text-right font-mono tabular-nums text-slate-900 pr-2">
                        {fmt(Math.max(0, metrics.totalCashInvestedFull - metrics.rentOffsetCredit))}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Part B: Closing Table Settlement */}
              <div className="p-6">
                <h2 className="text-base font-semibold text-slate-900">
                  {hasProfitTarget
                    ? interpolate(t.breakdown.part2TitleTarget, {
                        pct: fmtPct(metrics.targetProfitMarginPercent, 1),
                      })
                    : t.breakdown.part2TitleBreakEven}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">{t.breakdown.part2Sub}</p>

                <table className="w-full mt-4 text-sm">
                  <tbody className="divide-y divide-slate-100">
                    <tr className="h-10 font-semibold">
                      <td className="text-slate-900">
                        {hasProfitTarget
                          ? t.breakdown.targetSalePriceRow
                          : t.breakdown.grossBreakEvenRow}
                      </td>
                      <td className="text-right font-mono tabular-nums text-teal-800">
                        {fmt(activeSalePrice)}
                      </td>
                    </tr>
                    <tr className="h-10">
                      <td className="text-slate-700">
                        {interpolate(t.breakdown.agentCommissionsRow, {
                          pct: fmtPct(inputs.listingAgentPercent + inputs.buyerAgentPercent, 2),
                        })}
                      </td>
                      <td className="text-right font-mono tabular-nums text-slate-700">
                        -{fmt(d.agentCommissionCost)}
                      </td>
                    </tr>
                    <tr className="h-10">
                      <td className="text-slate-700">
                        {interpolate(t.breakdown.sellerClosingRow, {
                          pct: fmtPct(inputs.sellerClosingPercent, 2),
                        })}
                      </td>
                      <td className="text-right font-mono tabular-nums text-slate-700">
                        -{fmt(d.sellerClosingPercentCost)}
                      </td>
                    </tr>
                    <tr className="h-10">
                      <td className="text-slate-700">{t.breakdown.fixedSellingRow}</td>
                      <td className="text-right font-mono tabular-nums text-slate-700">
                        -{fmt(d.fixedSellingCosts)}
                      </td>
                    </tr>
                    <tr className="h-10">
                      <td className="text-slate-700">{t.breakdown.mortgagePayoffRow}</td>
                      <td className="text-right font-mono tabular-nums text-slate-700">
                        -{fmt(metrics.remainingBalance)}
                      </td>
                    </tr>
                    {d.estimatedCapitalGainsTax > 0 && (
                      <tr className="h-10">
                        <td className="text-rose-700">{t.breakdown.estCapGainsTaxRow}</td>
                        <td className="text-right font-mono tabular-nums text-rose-700">
                          -{fmt(d.estimatedCapitalGainsTax)}
                        </td>
                      </tr>
                    )}
                    <tr className="h-11 font-semibold bg-teal-50/60">
                      <td className="text-teal-900 pl-2">{t.breakdown.cashAtClosingRow}</td>
                      <td className="text-right font-mono tabular-nums text-teal-900 pr-2">
                        {fmt(d.cashAtClosingAfterTax)}
                      </td>
                    </tr>
                    <tr className="h-11 font-semibold">
                      <td className="text-slate-900">{t.breakdown.netProofRow}</td>
                      <td className="text-right font-mono tabular-nums text-slate-900">
                        {fmt(d.netProfitLoss)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="p-6">
              <h2 className="text-base font-semibold text-slate-900">{t.breakdown.econTitle}</h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">{t.breakdown.econSub}</p>

              <table className="w-full mt-5 text-sm">
                <tbody className="divide-y divide-slate-100">
                  <tr className="h-10">
                    <td className="text-slate-800 font-medium">{t.breakdown.origPurchaseRow}</td>
                    <td className="text-right font-mono tabular-nums text-slate-900">
                      {fmt(metrics.purchasePrice)}
                    </td>
                  </tr>
                  {metrics.cmhcInsuranceAmount > 0 && (
                    <tr className="h-10">
                      <td className="text-slate-700">{t.breakdown.cmhcFinancedRow}</td>
                      <td className="text-right font-mono tabular-nums text-slate-900">
                        {fmt(metrics.cmhcInsuranceAmount)}
                      </td>
                    </tr>
                  )}
                  <tr className="h-10">
                    <td className="text-slate-700">{t.breakdown.plusBuyerClosing}</td>
                    <td className="text-right font-mono tabular-nums text-slate-900">
                      {fmt(metrics.buyerClosingDollar)}
                    </td>
                  </tr>
                  <tr className="h-10">
                    <td className="text-slate-700">{t.breakdown.plusSunkInterest}</td>
                    <td className="text-right font-mono tabular-nums text-slate-900">
                      {fmt(metrics.totalInterestPaid)}
                    </td>
                  </tr>
                  <tr className="h-10">
                    <td className="text-slate-700">{t.breakdown.plusImprovements}</td>
                    <td className="text-right font-mono tabular-nums text-slate-900">
                      {fmt(metrics.totalImprovements)}
                    </td>
                  </tr>
                  <tr className="h-10">
                    <td className="text-slate-700">
                      {interpolate(t.breakdown.plusCarrying, {
                        state: inputs.includeCarryingCosts
                          ? t.breakdown.includedWord
                          : t.breakdown.excludedWord,
                      })}
                    </td>
                    <td className="text-right font-mono tabular-nums text-slate-900">
                      {fmt(metrics.activeCarryingCosts)}
                    </td>
                  </tr>
                  <tr className="h-10">
                    <td className="text-slate-700">{t.breakdown.plusSellingFees}</td>
                    <td className="text-right font-mono tabular-nums text-slate-900">
                      {fmt(d.totalSellingCosts)}
                    </td>
                  </tr>
                  {d.estimatedCapitalGainsTax > 0 && (
                    <tr className="h-10">
                      <td className="text-rose-700">{t.breakdown.plusTaxGrossUp}</td>
                      <td className="text-right font-mono tabular-nums text-rose-700">
                        {fmt(d.estimatedCapitalGainsTax)}
                      </td>
                    </tr>
                  )}
                  {metrics.rentOffsetCredit > 0 && (
                    <tr className="h-10">
                      <td className="text-teal-800">{t.breakdown.minusRentOffset}</td>
                      <td className="text-right font-mono tabular-nums text-teal-800">
                        -{fmt(metrics.rentOffsetCredit)}
                      </td>
                    </tr>
                  )}
                  {hasProfitTarget && (
                    <tr className="h-10">
                      <td className="text-emerald-700 font-medium">
                        {interpolate(t.breakdown.plusTargetProfit, {
                          pct: fmtPct(metrics.targetProfitMarginPercent, 1),
                        })}
                      </td>
                      <td className="text-right font-mono tabular-nums text-emerald-700 font-medium">
                        +{fmt(metrics.targetProfitDollar)}
                      </td>
                    </tr>
                  )}
                  <tr className="h-12 font-semibold bg-slate-50">
                    <td className="text-slate-900 pl-2">
                      {hasProfitTarget ? t.breakdown.finalTargetPrice : t.breakdown.minBreakEvenPrice}
                    </td>
                    <td className="text-right font-mono tabular-nums text-teal-800 text-base pr-2">
                      {fmt(activeSalePrice)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Column: Visual Share + CRA ACB Worksheet */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">{t.breakdown.shareHeading}</h2>

            <div className="space-y-3.5">
              {costShareRows.map((row) => {
                const pct = (row.amount / totalGrossComponents) * 100;
                return (
                  <div key={row.label} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium text-slate-800">{row.label}</span>
                      <div className="font-mono tabular-nums text-right shrink-0">
                        <span className="font-medium text-slate-900">{fmt(row.amount)}</span>
                        <span className="text-xs text-slate-500 ml-2">{fmtPct(pct, 1)}</span>
                      </div>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className={`h-full ${row.color} rounded-full`}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </div>
                    <p className="text-xs text-slate-500">{row.sub}</p>
                  </div>
                );
              })}
            </div>
          </div>

          {/* CRA Adjusted Cost Base (ACB) Worksheet */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">{t.breakdown.craHeading}</h2>
            <p className="text-xs text-slate-500 leading-relaxed">{t.breakdown.craIntro}</p>

            <dl className="pt-2 divide-y divide-slate-100 text-sm">
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-600">{t.breakdown.craPurchaseClosing}</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {fmt(metrics.purchasePrice + metrics.buyerClosingDollar)}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-600">{t.breakdown.craImprovementsAdded}</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  +{fmt(metrics.totalImprovements)}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2 font-medium">
                <dt className="text-slate-900">{t.breakdown.craAcbTotal}</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {fmt(metrics.adjustedCostBase)}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-600">{t.breakdown.craStatusRow}</dt>
                <dd
                  className={`font-medium text-xs sm:text-sm text-right ${
                    metrics.isPrincipalResidenceExempt ? 'text-emerald-700' : 'text-slate-800'
                  }`}
                >
                  {metrics.isPrincipalResidenceExempt
                    ? t.breakdown.craExemptStatus
                    : t.breakdown.craInclusionStatus}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-600">{t.breakdown.craTaxableGainRow}</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {fmt(d.taxableCapitalGain)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
