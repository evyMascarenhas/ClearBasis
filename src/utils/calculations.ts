/**
 * Backwards-compatible barrel facade over the modular `src/domain/` layer.
 *
 * New code and tests should prefer importing directly from the cohesive domain modules:
 * - `src/domain/mortgage.ts`    — Canadian semi-annual compounding, CMHC tiers, amortization simulation
 * - `src/domain/breakEven.ts`   — Break-even solver, CRA capital gains evaluator, full metrics
 * - `src/domain/formatters.ts`  — Bilingual EN-CA / FR-CA currency, percent, and duration formatters
 * - `src/domain/csvExport.ts`   — RFC 4180 + formula-injection-safe CSV exporters
 * - `src/domain/presets.ts`     — Default inputs and preset scenarios
 * - `src/domain/ingestion.ts`   — Document extraction & YNAB sync adapters
 */
export * from '../domain/index.ts';
