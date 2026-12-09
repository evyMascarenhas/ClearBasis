import type { BreakEvenMetrics, CalculatorInputs, Locale } from '../types/calculator';

/**
 * Escapes a CSV cell per RFC 4180 and neutralizes spreadsheet formula injection
 * (cells beginning with =, +, -, @, tab, or carriage return) while leaving plain
 * numeric values (including negative numbers) untouched.
 */
export function escapeCsvCell(cell: string | number): string {
  if (typeof cell === 'number') {
    return Number.isFinite(cell) ? String(cell) : '0';
  }
  let str = String(cell);
  const isPlainNumeric = /^-?\d+(?:[.,]\d+)?%?$/.test(str.trim());
  if (!isPlainNumeric && /^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[,"\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCsvReport(
  inputs: CalculatorInputs,
  metrics: BreakEvenMetrics,
  locale: Locale = 'en'
): string {
  const isFr = locale === 'fr';
  const rows: (string | number)[][] = isFr
    ? [
        ['ClearBasis Canada — Sommaire du seuil de rentabilité immobilier (CAD)'],
        ['Généré le', new Date().toISOString().slice(0, 10)],
        [],
        ['SEUILS DE PRIX DE VENTE', 'Prix de vente (CAD)', 'Appréciation vs achat (%)'],
        ...(metrics.targetProfitMarginPercent > 0
          ? [
              [
                `Prix de vente cible (+${metrics.targetProfitMarginPercent.toFixed(1)} % profit)`,
                Math.round(metrics.targetSalePrice),
                metrics.targetSaleDetails.appreciationPercent.toFixed(2) + '%',
              ],
              ['Profit net visé (CAD)', Math.round(metrics.targetProfitDollar), ''],
            ]
          : []),
        [
          'Seuil complet (0 % profit · tous frais inclus)',
          Math.round(metrics.fullBreakEvenPrice),
          metrics.fullBreakEvenDetails.appreciationPercent.toFixed(2) + '%',
        ],
        [
          'Seuil en capital (hors frais de détention)',
          Math.round(metrics.capitalBreakEvenPrice),
          metrics.capitalBreakEvenDetails.appreciationPercent.toFixed(2) + '%',
        ],
        [
          'Minimum sans débourser (0 $ à la clôture)',
          Math.round(metrics.walkAwayPrice),
          metrics.walkAwayDetails.appreciationPercent.toFixed(2) + '%',
        ],
        [],
        ['ACHAT ET HYPOTHÈQUE CANADIENNE', 'Montant (CAD)'],
        ['Prix d’achat initial', Math.round(metrics.purchasePrice)],
        ['Mise de fonds', Math.round(metrics.downPaymentDollar)],
        ['Prime d’assurance SCHL financée', Math.round(metrics.cmhcInsuranceAmount)],
        ['Montant hypothécaire total', Math.round(metrics.loanAmount)],
        ['Taux d’intérêt (composé semestriellement)', inputs.interestRate + '%'],
        ['Période d’amortissement (ans)', inputs.loanTermYears],
        ['Mensualité C&I', Math.round(metrics.monthlyPI)],
        ['Paiements effectués (mois)', inputs.monthsOwned],
        ['Total C&I payé', Math.round(metrics.totalPIPaid)],
        ['Capital remboursé', Math.round(metrics.totalPrincipalPaid)],
        ['Intérêts hypothécaires accumulés', Math.round(metrics.totalInterestPaid)],
        ['Solde hypothécaire restant', Math.round(metrics.remainingBalance)],
        ['Frais d’acquisition et droits de mutation', Math.round(metrics.buyerClosingDollar)],
        [],
        ['AMÉLIORATIONS MAJEURES', 'Catégorie', 'Coût (CAD)'],
        ...inputs.improvements.map((i) => [i.name, i.category, Math.round(i.cost)]),
        ['Total des améliorations majeures', '', Math.round(metrics.totalImprovements)],
        [],
        ['FRAIS COURANTS DE DÉTENTION', 'Montant (CAD)', inputs.includeCarryingCosts ? 'Inclus' : 'Exclus'],
        ['Taxes municipales et scolaires', Math.round(metrics.totalPropertyTax), ''],
        ['Assurance habitation', Math.round(metrics.totalInsurance), ''],
        ['Frais de copropriété (condo)', Math.round(metrics.totalCondoFees), ''],
        ['Entretien et réparations', Math.round(metrics.totalMaintenance), ''],
        ['Autres frais de détention', Math.round(metrics.totalOtherCarrying), ''],
        ['Total frais courants de détention', Math.round(metrics.totalCarryingCosts), ''],
        ['Crédit de loyer équivalent', Math.round(metrics.rentOffsetCredit), ''],
        [],
        ['FRAIS DE VENTE ET IMPÔT (ARC) AU SEUIL', 'Montant (CAD)'],
        [
          `Commissions de courtage (${(inputs.listingAgentPercent + inputs.buyerAgentPercent).toFixed(2)} %)`,
          Math.round(metrics.fullBreakEvenDetails.agentCommissionCost),
        ],
        [
          `Taxes sur commission et frais % (${inputs.sellerClosingPercent.toFixed(2)} %)`,
          Math.round(metrics.fullBreakEvenDetails.sellerClosingPercentCost),
        ],
        ['Frais fixes de vente, notaire et pénalité', Math.round(inputs.fixedSellingCosts)],
        ['Impôt ARC estimé (gain en capital)', Math.round(metrics.fullBreakEvenDetails.estimatedCapitalGainsTax)],
        ['Total investi de votre poche', Math.round(metrics.totalCashInvestedFull)],
      ]
    : [
        ['ClearBasis Canada — Home Sale Break-Even Summary (CAD)'],
        ['Generated', new Date().toISOString().slice(0, 10)],
        [],
        ['KEY SALE PRICE THRESHOLDS', 'Sale Price (CAD)', 'Appreciation vs Purchase (%)'],
        ...(metrics.targetProfitMarginPercent > 0
          ? [
              [
                `Target Sale Price (+${metrics.targetProfitMarginPercent.toFixed(1)}% Profit Margin)`,
                Math.round(metrics.targetSalePrice),
                metrics.targetSaleDetails.appreciationPercent.toFixed(2) + '%',
              ],
              ['Target Net Profit (CAD)', Math.round(metrics.targetProfitDollar), ''],
            ]
          : []),
        [
          'Full Break-Even (0% Profit · All Included Costs)',
          Math.round(metrics.fullBreakEvenPrice),
          metrics.fullBreakEvenDetails.appreciationPercent.toFixed(2) + '%',
        ],
        [
          'Capital Break-Even (Excl. Carrying Costs)',
          Math.round(metrics.capitalBreakEvenPrice),
          metrics.capitalBreakEvenDetails.appreciationPercent.toFixed(2) + '%',
        ],
        [
          'Walk-Away Minimum ($0 Cash at Closing)',
          Math.round(metrics.walkAwayPrice),
          metrics.walkAwayDetails.appreciationPercent.toFixed(2) + '%',
        ],
        [],
        ['PURCHASE & CANADIAN MORTGAGE SUMMARY', 'Amount (CAD)'],
        ['Original Purchase Price', Math.round(metrics.purchasePrice)],
        ['Down Payment', Math.round(metrics.downPaymentDollar)],
        ['CMHC Mortgage Insurance Added', Math.round(metrics.cmhcInsuranceAmount)],
        ['Total Original Mortgage', Math.round(metrics.loanAmount)],
        ['Interest Rate (Semi-Annual Compounding)', inputs.interestRate + '%'],
        ['Amortization Period (Years)', inputs.loanTermYears],
        ['Monthly P&I Payment', Math.round(metrics.monthlyPI)],
        ['Payments Made (Months)', inputs.monthsOwned],
        ['Total P&I Paid', Math.round(metrics.totalPIPaid)],
        ['Principal Paid', Math.round(metrics.totalPrincipalPaid)],
        ['Accumulated Mortgage Interest', Math.round(metrics.totalInterestPaid)],
        ['Remaining Mortgage Balance', Math.round(metrics.remainingBalance)],
        ['Buyer Closing & Land Transfer Costs', Math.round(metrics.buyerClosingDollar)],
        [],
        ['CAPITAL IMPROVEMENTS', 'Category', 'Cost (CAD)'],
        ...inputs.improvements.map((i) => [i.name, i.category, Math.round(i.cost)]),
        ['Total Capital Improvements', '', Math.round(metrics.totalImprovements)],
        [],
        ['ONGOING OWNERSHIP COSTS', 'Amount (CAD)', inputs.includeCarryingCosts ? 'Included' : 'Excluded'],
        ['Municipal & School Property Taxes', Math.round(metrics.totalPropertyTax), ''],
        ['Homeowners Insurance Paid', Math.round(metrics.totalInsurance), ''],
        ['Condo / Strata Fees Paid', Math.round(metrics.totalCondoFees), ''],
        ['Maintenance & Repairs', Math.round(metrics.totalMaintenance), ''],
        ['Other Carrying Costs', Math.round(metrics.totalOtherCarrying), ''],
        ['Total Ongoing Ownership Costs', Math.round(metrics.totalCarryingCosts), ''],
        ['Rent Offset Credit Applied', Math.round(metrics.rentOffsetCredit), ''],
        [],
        ['SELLING COSTS & CRA TAX AT BREAK-EVEN', 'Amount (CAD)'],
        [
          `Broker Commissions (${(inputs.listingAgentPercent + inputs.buyerAgentPercent).toFixed(2)}%)`,
          Math.round(metrics.fullBreakEvenDetails.agentCommissionCost),
        ],
        [
          `Tax on Commission & % Fees (${inputs.sellerClosingPercent.toFixed(2)}%)`,
          Math.round(metrics.fullBreakEvenDetails.sellerClosingPercentCost),
        ],
        ['Fixed Selling, Legal & Penalty Costs', Math.round(inputs.fixedSellingCosts)],
        ['Estimated CRA Capital Gains Tax', Math.round(metrics.fullBreakEvenDetails.estimatedCapitalGainsTax)],
        ['Total Cash Invested Out-of-Pocket', Math.round(metrics.totalCashInvestedFull)],
      ];

  return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
}

export function generateAmortizationCsv(
  inputs: CalculatorInputs,
  metrics: BreakEvenMetrics,
  locale: Locale = 'en'
): string {
  const isFr = locale === 'fr';
  const rows: (string | number)[][] = isFr
    ? [
        ['ClearBasis Canada — Tableau d’amortissement hypothécaire (composition semestrielle)'],
        ['Montant hypothécaire initial (CAD)', Math.round(metrics.loanAmount)],
        ['Taux d’intérêt (%)', inputs.interestRate + '%'],
        ['Amortissement (ans)', inputs.loanTermYears],
        ['Mois de détention', inputs.monthsOwned],
        ['Intérêts accumulés sur la détention (CAD)', Math.round(metrics.totalInterestPaid)],
        [],
        [
          'Mois',
          'Année',
          'Paiement prévu (CAD)',
          'Capital (CAD)',
          'Remboursement anticipé (CAD)',
          'Intérêts (CAD)',
          'Capital cumulatif (CAD)',
          'Intérêts accumulés (CAD)',
          'Solde restant (CAD)',
        ],
        ...metrics.monthlySchedule.map((m) => [
          m.month,
          m.year,
          m.scheduledPayment.toFixed(2),
          m.principalPayment.toFixed(2),
          m.extraPrincipal.toFixed(2),
          m.interestPayment.toFixed(2),
          m.cumulativePrincipal.toFixed(2),
          m.cumulativeInterest.toFixed(2),
          m.remainingBalance.toFixed(2),
        ]),
      ]
    : [
        ['ClearBasis Canada — Mortgage Amortization Schedule (Semi-Annual Compounding)'],
        ['Original Mortgage Amount (CAD)', Math.round(metrics.loanAmount)],
        ['Interest Rate (%)', inputs.interestRate + '%'],
        ['Amortization (Years)', inputs.loanTermYears],
        ['Months Owned', inputs.monthsOwned],
        ['Accumulated Interest Over Ownership (CAD)', Math.round(metrics.totalInterestPaid)],
        [],
        [
          'Month',
          'Year',
          'Scheduled Payment (CAD)',
          'Principal (CAD)',
          'Prepayment (CAD)',
          'Interest (CAD)',
          'Cumulative Principal (CAD)',
          'Accumulated Interest (CAD)',
          'Remaining Balance (CAD)',
        ],
        ...metrics.monthlySchedule.map((m) => [
          m.month,
          m.year,
          m.scheduledPayment.toFixed(2),
          m.principalPayment.toFixed(2),
          m.extraPrincipal.toFixed(2),
          m.interestPayment.toFixed(2),
          m.cumulativePrincipal.toFixed(2),
          m.cumulativeInterest.toFixed(2),
          m.remainingBalance.toFixed(2),
        ]),
      ];

  return rows.map((r) => r.map(escapeCsvCell).join(',')).join('\n');
}
