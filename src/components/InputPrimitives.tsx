import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';
import { InputMode } from '../types/calculator';

interface SectionPanelProps {
  id?: string;
  stepNumber: string;
  title: string;
  subtitle?: string;
  summaryValue?: string;
  summaryLabel?: string;
  defaultOpen?: boolean;
  children: React.ReactNode;
}

export function SectionPanel({
  id,
  stepNumber,
  title,
  subtitle,
  summaryValue,
  summaryLabel,
  defaultOpen = true,
  children,
}: SectionPanelProps) {
  const { t } = useLocale();
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <section
      id={id}
      className="bg-white border border-slate-200 rounded-xl transition-colors"
    >
      <div className="px-6 py-5 flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className="flex items-start gap-3 text-left flex-1 min-w-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded-md"
        >
          <span className="text-xs font-mono font-medium text-slate-400 pt-1 shrink-0 tabular-nums">
            {stepNumber}
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-slate-900 leading-snug">
              {title}
            </h2>
            {subtitle && (
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
        </button>

        <div className="flex items-center gap-4 shrink-0">
          {summaryValue && (
            <div className="text-right hidden sm:block">
              {summaryLabel && (
                <div className="text-xs text-slate-500 leading-tight">
                  {summaryLabel}
                </div>
              )}
              <div className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                {summaryValue}
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => setIsOpen((prev) => !prev)}
            aria-label={`${isOpen ? t.form.collapseSection : t.form.expandSection} ${title}`}
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
          >
            {isOpen ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="px-6 pb-6 pt-1 border-t border-slate-100">
          {children}
        </div>
      )}
    </section>
  );
}

interface NumberFieldProps {
  id: string;
  label: string;
  value: number;
  onChange: (val: number) => void;
  prefix?: string;
  suffix?: string;
  min?: number;
  max?: number;
  step?: number;
  helperText?: string;
  disabled?: boolean;
}

export function NumberField({
  id,
  label,
  value,
  onChange,
  prefix,
  suffix,
  min = 0,
  max,
  step = 1,
  helperText,
  disabled = false,
}: NumberFieldProps) {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === '') {
      onChange(0);
      return;
    }
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed)) {
      const clampedMin = Math.max(min, parsed);
      const finalVal = max !== undefined ? Math.min(max, clampedMin) : clampedMin;
      onChange(finalVal);
    }
  };

  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      <div className="relative flex items-center">
        {prefix && (
          <span className="pointer-events-none absolute left-3 text-sm font-mono text-slate-400">
            {prefix}
          </span>
        )}
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          disabled={disabled}
          value={Number.isFinite(value) ? value : 0}
          onChange={handleChange}
          className={`w-full h-10 rounded-lg border border-slate-200 bg-white text-sm font-mono tabular-nums text-slate-900 transition-colors focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 disabled:bg-slate-50 disabled:text-slate-400 ${
            prefix ? 'pl-7' : 'pl-3'
          } ${suffix ? 'pr-16' : 'pr-3'}`}
        />
        {suffix && (
          <span className="pointer-events-none absolute right-3 text-xs font-mono text-slate-400">
            {suffix}
          </span>
        )}
      </div>
      {helperText && (
        <p className="text-xs text-slate-500 tabular-nums">{helperText}</p>
      )}
    </div>
  );
}

interface DualModeFieldProps {
  id: string;
  label: string;
  mode: InputMode;
  value: number;
  onModeChange: (mode: InputMode) => void;
  onValueChange: (val: number) => void;
  percentLabel?: string;
  dollarLabel?: string;
  helperText?: string;
  maxPercent?: number;
  stepPercent?: number;
  stepDollar?: number;
}

export function DualModeField({
  id,
  label,
  mode,
  value,
  onModeChange,
  onValueChange,
  percentLabel = '%',
  dollarLabel = '$',
  helperText,
  maxPercent = 100,
  stepPercent = 0.25,
  stepDollar = 1000,
}: DualModeFieldProps) {
  const { t } = useLocale();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    if (raw === '') {
      onValueChange(0);
      return;
    }
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(0, mode === 'percent' ? Math.min(maxPercent, parsed) : parsed);
      onValueChange(clamped);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-medium text-slate-700 truncate">
          {label}
        </label>
        <div
          role="group"
          aria-label={`${label} ${t.form.unitAria}`}
          className="inline-flex items-center p-0.5 bg-slate-100 rounded-md shrink-0"
        >
          <button
            type="button"
            onClick={() => onModeChange('percent')}
            className={`px-2 py-0.5 text-xs font-mono rounded transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'percent'
                ? 'bg-white text-slate-900 font-medium shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {percentLabel}
          </button>
          <button
            type="button"
            onClick={() => onModeChange('dollar')}
            className={`px-2 py-0.5 text-xs font-mono rounded transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'dollar'
                ? 'bg-white text-slate-900 font-medium shadow-xs'
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            {dollarLabel}
          </button>
        </div>
      </div>

      <div className="relative flex items-center">
        {mode === 'dollar' && (
          <span className="pointer-events-none absolute left-3 text-sm font-mono text-slate-400">
            $
          </span>
        )}
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={0}
          max={mode === 'percent' ? maxPercent : undefined}
          step={mode === 'percent' ? stepPercent : stepDollar}
          value={Number.isFinite(value) ? value : 0}
          onChange={handleChange}
          className={`w-full h-10 rounded-lg border border-slate-200 bg-white text-sm font-mono tabular-nums text-slate-900 transition-colors focus:border-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-700/15 ${
            mode === 'dollar' ? 'pl-7 pr-3' : 'pl-3 pr-9'
          }`}
        />
        {mode === 'percent' && (
          <span className="pointer-events-none absolute right-3 text-xs font-mono text-slate-400">
            %
          </span>
        )}
      </div>
      {helperText && (
        <p className="text-xs text-slate-500 tabular-nums">{helperText}</p>
      )}
    </div>
  );
}
