import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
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
  const [perspective, setPerspective] = useState<'cashflow' | 'economic'>('cashflow');
  const hasProfitTarget = metrics.targetProfitMarginPercent > 0;
  const activeSalePrice = hasProfitTarget ? metrics.targetSalePrice : metrics.fullBreakEvenPrice;
  const d = hasProfitTarget ? metrics.targetSaleDetails : metrics.fullBreakEvenDetails;

  const costShareRows = [
    {
      label: 'Original Purchase Price',
      sub: `Down payment (${formatCurrency(metrics.downPaymentDollar)}) + Principal paid (${formatCurrency(metrics.totalPrincipalPaid)}) + Payoff (${formatCurrency(metrics.remainingBalance)})`,
      amount: metrics.purchasePrice,
      color: 'bg-slate-800',
    },
    {
      label: 'Mortgage Interest Paid',
      sub: `${formatPercent(inputs.interestRate, 2)} APR across ${formatMonthsAsDuration(inputs.monthsOwned)}`,
      amount: metrics.totalInterestPaid,
      color: 'bg-teal-700',
    },
    {
      label: 'Capital Improvements',
      sub: `${inputs.improvements.length} itemized ${inputs.improvements.length === 1 ? 'upgrade' : 'upgrades'}`,
      amount: metrics.totalImprovements,
      color: 'bg-teal-500',
    },
    {
      label: 'Ongoing Ownership Costs',
      sub: inputs.includeCarryingCosts
        ? 'Property tax, insurance, HOA, PMI, maintenance & other'
        : 'Currently excluded from break-even target',
      amount: metrics.activeCarryingCosts,
      color: 'bg-amber-500',
    },
    {
      label: 'Buyer Closing Costs',
      sub: 'Original acquisition closing expenses',
      amount: metrics.buyerClosingDollar,
      color: 'bg-slate-500',
    },
    {
      label: 'Selling Commissions & Fees',
      sub: `${formatPercent(metrics.totalSellingPercent, 2)} percentage fees + ${formatCurrency(inputs.fixedSellingCosts)} fixed`,
      amount: d.totalSellingCosts,
      color: 'bg-slate-400',
    },
    ...(d.estimatedCapitalGainsTax > 0
      ? [
          {
            label: 'Estimated Capital Gains Tax',
            sub: `${formatPercent(inputs.capitalGainsTaxRate, 1)} on ${formatCurrency(d.taxableCapitalGain)} taxable gain`,
            amount: d.estimatedCapitalGainsTax,
            color: 'bg-rose-500',
          },
        ]
      : []),
    ...(hasProfitTarget
      ? [
          {
            label: `Target Profit Margin (+${formatPercent(metrics.targetProfitMarginPercent, 1)})`,
            sub: `${formatPercent(metrics.targetProfitMarginPercent, 1)} return on ${formatCurrency(metrics.totalCashInvestedFull)} total investment`,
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
            Back to Calculator
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Full Cost Breakdown &amp; Accounting Proof
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Line-by-line reconciliation proving how selling at{' '}
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatCurrency(activeSalePrice)}
            </span>{' '}
            {hasProfitTarget
              ? `recovers your full investment plus ${formatCurrency(metrics.targetProfitDollar)} (${formatPercent(metrics.targetProfitMarginPercent, 1)}) net profit.`
              : 'returns every dollar invested without double-counting principal.'}
          </p>
        </div>

        {/* Perspective Switch */}
        <div
          role="group"
          aria-label="Accounting perspective"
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
            Cash-Flow Reconciliation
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
            Economic Cost Basis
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
                <h2 className="text-base font-semibold text-slate-900">
                  01. Total Cash You Spent Out-of-Pocket
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Every dollar paid prior to closing day across {formatMonthsAsDuration(inputs.monthsOwned)}
                </p>

                <table className="w-full mt-4 text-sm">
                  <tbody className="divide-y divide-slate-100">
                    <tr className="h-10">
                      <td className="text-slate-700">Down Payment ({formatPercent(metrics.downPaymentPercent, 1)})</td>
                      <td className="text-right font-mono tabular-nums text-slate-900">
                        {formatCurrency(metrics.downPaymentDollar)}
                      </td>
                    </tr>
                    <tr className="h-10">
                      <td className="text-slate-700">Buyer Closing Costs</td>
                      <td className="text-right font-mono tabular-nums text-slate-900">
                        {formatCurrency(metrics.buyerClosingDollar)}
                      </td>
                    </tr>
                    <tr className="h-10">
                      <td className="text-slate-700">
                        Mortgage Payments Made (Principal {formatCurrency(metrics.totalPrincipalPaid)} + Interest{' '}
                        {formatCurrency(metrics.totalInterestPaid)})
                      </td>
                      <td className="text-right font-mono tabular-nums text-slate-900">
                        {formatCurrency(metrics.totalPIPaid)}
                      </td>
                    </tr>
                    <tr className="h-10">
                      <td className="text-slate-700">Capital Improvements ({inputs.improvements.length} items)</td>
                      <td className="text-right font-mono tabular-nums text-slate-900">
                        {formatCurrency(metrics.totalImprovements)}
                      </td>
                    </tr>
                    {inputs.includeCarryingCosts && (
                      <>
                        <tr className="h-10">
                          <td className="text-slate-700">Property Taxes Paid</td>
                          <td className="text-right font-mono tabular-nums text-slate-900">
                            {formatCurrency(metrics.totalPropertyTax)}
                          </td>
                        </tr>
                        <tr className="h-10">
                          <td className="text-slate-700">Homeowners Insurance Paid</td>
                          <td className="text-right font-mono tabular-nums text-slate-900">
                            {formatCurrency(metrics.totalInsurance)}
                          </td>
                        </tr>
                        {metrics.totalHoa > 0 && (
                          <tr className="h-10">
                            <td className="text-slate-700">HOA / Condo Fees Paid</td>
                            <td className="text-right font-mono tabular-nums text-slate-900">
                              {formatCurrency(metrics.totalHoa)}
                            </td>
                          </tr>
                        )}
                        {metrics.totalPmiPaid > 0 && (
                          <tr className="h-10">
                            <td className="text-slate-700">Private Mortgage Insurance (PMI)</td>
                            <td className="text-right font-mono tabular-nums text-slate-900">
                              {formatCurrency(metrics.totalPmiPaid)}
                            </td>
                          </tr>
                        )}
                        <tr className="h-10">
                          <td className="text-slate-700">Routine Maintenance &amp; Other Upkeep</td>
                          <td className="text-right font-mono tabular-nums text-slate-900">
                            {formatCurrency(metrics.totalMaintenance + metrics.totalOtherCarrying)}
                          </td>
                        </tr>
                      </>
                    )}
                    {metrics.rentOffsetCredit > 0 && (
                      <tr className="h-10">
                        <td className="text-teal-800">Less: Equivalent Rent Offset Credit</td>
                        <td className="text-right font-mono tabular-nums text-teal-800">
                          -{formatCurrency(metrics.rentOffsetCredit)}
                        </td>
                      </tr>
                    )}
                    <tr className="h-11 font-semibold bg-slate-50/80">
                      <td className="text-slate-900 pl-2">Net Cash Target to Recover</td>
                      <td className="text-right font-mono tabular-nums text-slate-900 pr-2">
                        {formatCurrency(Math.max(0, metrics.totalCashInvestedFull - metrics.rentOffsetCredit))}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Part B: Closing Table Settlement */}
              <div className="p-6">
                <h2 className="text-base font-semibold text-slate-900">
                  02. Settlement at Closing ({hasProfitTarget ? `+${formatPercent(metrics.targetProfitMarginPercent, 1)} Target Sale` : 'Break-Even Sale'})
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Deductions taken from gross sale price on closing day
                </p>

                <table className="w-full mt-4 text-sm">
                  <tbody className="divide-y divide-slate-100">
                    <tr className="h-10 font-semibold">
                      <td className="text-slate-900">
                        {hasProfitTarget ? 'Target Sale Price' : 'Gross Break-Even Sale Price'}
                      </td>
                      <td className="text-right font-mono tabular-nums text-teal-800">
                        {formatCurrency(activeSalePrice)}
                      </td>
                    </tr>
                    <tr className="h-10">
                      <td className="text-slate-700">
                        Agent Commissions ({formatPercent(inputs.listingAgentPercent + inputs.buyerAgentPercent, 2)})
                      </td>
                      <td className="text-right font-mono tabular-nums text-slate-700">
                        -{formatCurrency(d.agentCommissionCost)}
                      </td>
                    </tr>
                    <tr className="h-10">
                      <td className="text-slate-700">
                        Transfer Tax, Title &amp; Escrow ({formatPercent(inputs.sellerClosingPercent, 2)})
                      </td>
                      <td className="text-right font-mono tabular-nums text-slate-700">
                        -{formatCurrency(d.sellerClosingPercentCost)}
                      </td>
                    </tr>
                    <tr className="h-10">
                      <td className="text-slate-700">Fixed Selling &amp; Prep Costs</td>
                      <td className="text-right font-mono tabular-nums text-slate-700">
                        -{formatCurrency(d.fixedSellingCosts)}
                      </td>
                    </tr>
                    <tr className="h-10">
                      <td className="text-slate-700">Remaining Mortgage Payoff</td>
                      <td className="text-right font-mono tabular-nums text-slate-700">
                        -{formatCurrency(metrics.remainingBalance)}
                      </td>
                    </tr>
                    {d.estimatedCapitalGainsTax > 0 && (
                      <tr className="h-10">
                        <td className="text-rose-700">Estimated Capital Gains Tax</td>
                        <td className="text-right font-mono tabular-nums text-rose-700">
                          -{formatCurrency(d.estimatedCapitalGainsTax)}
                        </td>
                      </tr>
                    )}
                    <tr className="h-11 font-semibold bg-teal-50/60">
                      <td className="text-teal-900 pl-2">Cash Wired to You at Closing</td>
                      <td className="text-right font-mono tabular-nums text-teal-900 pr-2">
                        {formatCurrency(d.cashAtClosingAfterTax)}
                      </td>
                    </tr>
                    <tr className="h-11 font-semibold">
                      <td className="text-slate-900">Net Profit / Loss (Break-Even Proof)</td>
                      <td className="text-right font-mono tabular-nums text-slate-900">
                        {formatCurrency(d.netProfitLoss)}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            <div className="p-6">
              <h2 className="text-base font-semibold text-slate-900">
                Economic Cost Build-Up
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Because Down Payment + Principal Paid + Remaining Mortgage Balance always equals the
                Original Purchase Price, the break-even sale price equals the Original Home Price
                plus every sunk ownership, upgrade, financing, and transaction cost.
              </p>

              <table className="w-full mt-5 text-sm">
                <tbody className="divide-y divide-slate-100">
                  <tr className="h-10">
                    <td className="text-slate-800 font-medium">Original Purchase Price</td>
                    <td className="text-right font-mono tabular-nums text-slate-900">
                      {formatCurrency(metrics.purchasePrice)}
                    </td>
                  </tr>
                  <tr className="h-10">
                    <td className="text-slate-700">+ Buyer Acquisition Closing Costs</td>
                    <td className="text-right font-mono tabular-nums text-slate-900">
                      {formatCurrency(metrics.buyerClosingDollar)}
                    </td>
                  </tr>
                  <tr className="h-10">
                    <td className="text-slate-700">+ Sunk Mortgage Interest Paid</td>
                    <td className="text-right font-mono tabular-nums text-slate-900">
                      {formatCurrency(metrics.totalInterestPaid)}
                    </td>
                  </tr>
                  <tr className="h-10">
                    <td className="text-slate-700">+ Capital Improvements Paid</td>
                    <td className="text-right font-mono tabular-nums text-slate-900">
                      {formatCurrency(metrics.totalImprovements)}
                    </td>
                  </tr>
                  <tr className="h-10">
                    <td className="text-slate-700">
                      + Ongoing Carrying Costs ({inputs.includeCarryingCosts ? 'Included' : 'Excluded'})
                    </td>
                    <td className="text-right font-mono tabular-nums text-slate-900">
                      {formatCurrency(metrics.activeCarryingCosts)}
                    </td>
                  </tr>
                  <tr className="h-10">
                    <td className="text-slate-700">+ Selling Commissions &amp; Closing Fees</td>
                    <td className="text-right font-mono tabular-nums text-slate-900">
                      {formatCurrency(d.totalSellingCosts)}
                    </td>
                  </tr>
                  {d.estimatedCapitalGainsTax > 0 && (
                    <tr className="h-10">
                      <td className="text-rose-700">+ Capital Gains Tax Gross-Up</td>
                      <td className="text-right font-mono tabular-nums text-rose-700">
                        {formatCurrency(d.estimatedCapitalGainsTax)}
                      </td>
                    </tr>
                  )}
                  {metrics.rentOffsetCredit > 0 && (
                    <tr className="h-10">
                      <td className="text-teal-800">- Equivalent Rent Offset Credit</td>
                      <td className="text-right font-mono tabular-nums text-teal-800">
                        -{formatCurrency(metrics.rentOffsetCredit)}
                      </td>
                    </tr>
                  )}
                  {hasProfitTarget && (
                    <tr className="h-10">
                      <td className="text-emerald-700 font-medium">
                        + Target Profit Margin ({formatPercent(metrics.targetProfitMarginPercent, 1)} on investment)
                      </td>
                      <td className="text-right font-mono tabular-nums text-emerald-700 font-medium">
                        +{formatCurrency(metrics.targetProfitDollar)}
                      </td>
                    </tr>
                  )}
                  <tr className="h-12 font-semibold bg-slate-50">
                    <td className="text-slate-900 pl-2">
                      {hasProfitTarget ? 'Target Final Sale Price' : 'Minimum Break-Even Sale Price'}
                    </td>
                    <td className="text-right font-mono tabular-nums text-teal-800 text-base pr-2">
                      {formatCurrency(activeSalePrice)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Column: Visual Share + Tax Basis Worksheet */}
        <div className="lg:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-slate-900">
              Share of Break-Even Sale Price
            </h2>

            <div className="space-y-3.5">
              {costShareRows.map((row) => {
                const pct = (row.amount / totalGrossComponents) * 100;
                return (
                  <div key={row.label} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-sm">
                      <span className="font-medium text-slate-800">{row.label}</span>
                      <div className="font-mono tabular-nums text-right shrink-0">
                        <span className="font-medium text-slate-900">
                          {formatCurrency(row.amount)}
                        </span>
                        <span className="text-xs text-slate-500 ml-2">
                          {pct.toFixed(1)}%
                        </span>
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

          {/* IRS Adjusted Tax Basis Worksheet */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
            <h2 className="text-base font-semibold text-slate-900">
              IRS Capital Gains Basis Worksheet
            </h2>
            <p className="text-xs text-slate-500 leading-relaxed">
              Mortgage interest and routine maintenance do not raise your IRS tax basis—only
              original purchase price, acquisition closing costs, and capital improvements do.
            </p>

            <dl className="pt-2 divide-y divide-slate-100 text-sm">
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-600">Purchase Price + Buyer Closing</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {formatCurrency(metrics.purchasePrice + metrics.buyerClosingDollar)}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-600">Capital Improvements Added</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  +{formatCurrency(metrics.totalImprovements)}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2 font-medium">
                <dt className="text-slate-900">Adjusted Cost Basis</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {formatCurrency(metrics.adjustedTaxBasis)}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-600">Section 121 Exclusion Applied</dt>
                <dd className="font-mono tabular-nums text-emerald-700">
                  {formatCurrency(metrics.taxExclusionAmount)}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-2">
                <dt className="text-slate-600">Taxable Gain at Break-Even</dt>
                <dd className="font-mono tabular-nums text-slate-900">
                  {formatCurrency(d.taxableCapitalGain)}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
