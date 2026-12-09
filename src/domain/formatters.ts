import type { Locale } from '../types/calculator';

export const formatCurrency = (value: number, showSign = false, locale: Locale = 'en'): string => {
  const safe = Number.isFinite(value) ? value : 0;
  const rounded = Math.round(safe);
  const intlLocale = locale === 'fr' ? 'fr-CA' : 'en-CA';

  const absFormatted = new Intl.NumberFormat(intlLocale, {
    style: 'currency',
    currency: 'CAD',
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 0,
  }).format(Math.abs(rounded));

  if (rounded === 0) return locale === 'fr' ? '0 $' : '$0';
  if (rounded < 0) return `-${absFormatted}`;
  return showSign ? `+${absFormatted}` : absFormatted;
};

export const formatPercent = (
  value: number,
  decimals = 1,
  showSign = false,
  locale: Locale = 'en'
): string => {
  const safe = Number.isFinite(value) ? value : 0;
  const intlLocale = locale === 'fr' ? 'fr-CA' : 'en-CA';
  const numStr = new Intl.NumberFormat(intlLocale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(safe));
  const suffix = locale === 'fr' ? ' %' : '%';

  if (Math.abs(safe) < 0.005) {
    const zeroStr = new Intl.NumberFormat(intlLocale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(0);
    return `${zeroStr}${suffix}`;
  }
  if (safe < 0) return `-${numStr}${suffix}`;
  return showSign ? `+${numStr}${suffix}` : `${numStr}${suffix}`;
};

export const formatMonthsAsDuration = (months: number, locale: Locale = 'en'): string => {
  const m = Math.max(0, Math.round(months));
  const years = Math.floor(m / 12);
  const rem = m % 12;

  if (locale === 'fr') {
    if (years === 0) return `${rem} mois`;
    if (rem === 0) return `${years} ${years === 1 ? 'an' : 'ans'}`;
    return `${years} a ${rem} m`;
  }

  if (years === 0) return `${rem} ${rem === 1 ? 'month' : 'months'}`;
  if (rem === 0) return `${years} ${years === 1 ? 'year' : 'years'}`;
  return `${years}y ${rem}m`;
};
