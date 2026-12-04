import { Download } from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';
import { ActiveView } from '../types/calculator';

interface HeaderProps {
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  onExportCsv: () => void;
}

export function Header({ activeView, onSelectView, onExportCsv }: HeaderProps) {
  const { locale, setLocale, t } = useLocale();

  const navItems: { id: ActiveView; label: string }[] = [
    { id: 'calculator', label: t.nav.calculator },
    { id: 'documents', label: t.nav.documents },
    { id: 'market', label: t.nav.market },
    { id: 'breakdown', label: t.nav.breakdown },
    { id: 'amortization', label: t.nav.amortization },
    { id: 'scenarios', label: t.nav.scenarios },
  ];

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Single-element brand wordmark */}
        <button
          type="button"
          onClick={() => onSelectView('calculator')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 rounded-sm cursor-pointer"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          ClearBasis
        </button>

        {/* Zone 2: Primary navigation */}
        <nav
          aria-label={t.nav.primaryNavAria}
          className="hidden md:flex items-center gap-6 lg:gap-7 text-sm font-medium"
        >
          {navItems.map((item) => {
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                className={`relative py-5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:text-teal-800 ${
                  isActive
                    ? 'text-slate-900 font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-teal-700"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Language Switcher (EN / FR) + Primary Export Action */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            role="group"
            aria-label={t.nav.switchLanguageAria}
            className="inline-flex items-center p-0.5 bg-slate-100 border border-slate-200 rounded-lg"
          >
            <button
              type="button"
              onClick={() => setLocale('en')}
              aria-pressed={locale === 'en'}
              className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                locale === 'en'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLocale('fr')}
              aria-pressed={locale === 'fr'}
              className={`px-2 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                locale === 'fr'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              FR
            </button>
          </div>

          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-700"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{t.nav.exportCsv}</span>
            <span className="sm:hidden">CSV</span>
          </button>
        </div>
      </div>

      {/* Mobile navigation strip */}
      <nav
        aria-label={t.nav.mobileNavAria}
        className="flex md:hidden items-center gap-5 px-4 border-t border-slate-100 overflow-x-auto"
      >
        {navItems.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`relative py-2.5 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer ${
                isActive ? 'text-teal-800 font-semibold' : 'text-slate-600'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-0.5 bg-teal-700"
                />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
