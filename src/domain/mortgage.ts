import type { AmortizationMonth } from '../types/calculator';

export const MAX_LOAN_TERM_YEARS = 50;
export const MAX_SIMULATION_MONTHS = MAX_LOAN_TERM_YEARS * 12;

export const clampMin = (val: number, min = 0): number =>
  Number.isFinite(val) ? Math.max(min, val) : min;

/**
 * Canadian fixed-rate mortgages compound semi-annually by federal law (Interest Act).
 * Effective monthly rate = (1 + r / 2)^(1/6) - 1
 */
export function getCanadianMonthlyRate(annualRatePercent: number): number {
  const nominal = clampMin(annualRatePercent, 0) / 100;
  if (nominal === 0) return 0;
  return Math.pow(1 + nominal / 2, 1 / 6) - 1;
}

/**
 * Standard Canadian fixed-rate monthly principal & interest payment
 * using semi-annual compounding.
 */
export function calculateMonthlyPI(
  loanAmount: number,
  annualRatePercent: number,
  amortizationYears: number
): number {
  const principal = clampMin(loanAmount, 0);
  const totalMonths = Math.max(1, Math.round(clampMin(amortizationYears, 1) * 12));
  if (principal <= 0) return 0;

  const monthlyRate = getCanadianMonthlyRate(annualRatePercent);
  if (monthlyRate === 0) {
    return principal / totalMonths;
  }

  const factor = Math.pow(1 + monthlyRate, totalMonths);
  return (principal * (monthlyRate * factor)) / (factor - 1);
}

/**
 * CMHC Mortgage Default Insurance premium rate (Canada, up to $1.5M purchase price).
 * Returns % of base mortgage amount.
 */
export function getCmhcRatePercent(purchasePrice: number, downPaymentPercent: number): number {
  if (purchasePrice <= 0 || purchasePrice >= 1500000) return 0;
  if (downPaymentPercent >= 20) return 0;
  if (downPaymentPercent >= 15) return 2.8;
  if (downPaymentPercent >= 10) return 3.1;
  return 4.0;
}

export interface AmortizationSimulationResult {
  monthlySchedule: AmortizationMonth[];
  actualPaymentsMade: number;
  initialLumpApplied: number;
  endingBalance: number;
}

/**
 * Simulates a full monthly Canadian amortization schedule including optional
 * recurring extra principal payments and a one-time lump-sum prepayment.
 */
export function generateAmortizationSchedule(params: {
  loanAmount: number;
  monthlyRate: number;
  monthlyPI: number;
  monthsOwned: number;
  simulationMonths: number;
  extraMonthlyPrincipal: number;
  lumpSumPrincipal: number;
}): AmortizationSimulationResult {
  const {
    loanAmount,
    monthlyRate,
    monthlyPI,
    monthsOwned,
    simulationMonths,
    extraMonthlyPrincipal,
    lumpSumPrincipal,
  } = params;

  const monthlySchedule: AmortizationMonth[] = [];
  let balance = clampMin(loanAmount, 0);
  let cumulativePrincipal = 0;
  let cumulativeInterest = 0;
  let actualPaymentsMade = 0;
  let initialLumpApplied = 0;

  const lumpSumAppliedMonth = monthsOwned > 0 ? Math.min(monthsOwned, 12) : 0;

  if (lumpSumAppliedMonth === 0 && lumpSumPrincipal > 0 && balance > 0) {
    const applied = Math.min(balance, lumpSumPrincipal);
    balance -= applied;
    cumulativePrincipal += applied;
    initialLumpApplied = applied;
  }

  for (let m = 1; m <= simulationMonths; m++) {
    let interestPayment = 0;
    let scheduledPrincipal = 0;
    let extraPrincipal = 0;
    let scheduledPayment = 0;

    if (balance > 0.005) {
      interestPayment = balance * monthlyRate;
      const basePayment = Math.min(monthlyPI, balance + interestPayment);
      scheduledPayment = basePayment;
      scheduledPrincipal = Math.max(0, basePayment - interestPayment);
      balance = Math.max(0, balance - scheduledPrincipal);

      if (extraMonthlyPrincipal > 0 && balance > 0) {
        const appliedExtra = Math.min(balance, extraMonthlyPrincipal);
        extraPrincipal += appliedExtra;
        balance = Math.max(0, balance - appliedExtra);
      }

      if (m === lumpSumAppliedMonth && lumpSumPrincipal > 0 && balance > 0) {
        const appliedLump = Math.min(balance, lumpSumPrincipal);
        extraPrincipal += appliedLump;
        balance = Math.max(0, balance - appliedLump);
      }

      cumulativePrincipal += scheduledPrincipal + extraPrincipal;
      cumulativeInterest += interestPayment;

      if (m <= monthsOwned) {
        actualPaymentsMade += 1;
      }
    }

    monthlySchedule.push({
      month: m,
      year: Math.ceil(m / 12),
      scheduledPayment,
      principalPayment: scheduledPrincipal,
      interestPayment,
      extraPrincipal,
      remainingBalance: balance,
      cumulativePrincipal,
      cumulativeInterest,
    });
  }

  return {
    monthlySchedule,
    actualPaymentsMade,
    initialLumpApplied,
    endingBalance: balance,
  };
}
