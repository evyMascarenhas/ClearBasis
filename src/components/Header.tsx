import { useEffect, useRef, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  Check,
  ChevronDown,
  Cloud,
  Download,
  FolderOpen,
  Loader2,
  LogIn,
  LogOut,
  Save,
  Settings,
} from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';
import { ActiveView, WorkspaceSnapshotRecord } from '../types/calculator';
import { formatCurrency } from '../utils/calculations';

export type SaveState = 'idle' | 'saving' | 'saved' | 'dirty';

interface HeaderProps {
  activeView: ActiveView;
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  saveState: SaveState;
  activeWorkspaceId: string | null;
  savedWorkspaces: WorkspaceSnapshotRecord[];
  hasByokAiKey?: boolean;
  onSelectView: (view: ActiveView) => void;
  onExportCsv: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveNow: () => Promise<void>;
  onLoadWorkspace: (workspace: WorkspaceSnapshotRecord) => void;
}

export function Header({
  activeView,
  user,
  authReady,
  isSigningIn,
  saveState,
  activeWorkspaceId,
  savedWorkspaces,
  hasByokAiKey = false,
  onSelectView,
  onExportCsv,
  onSignIn,
  onSignOut,
  onSaveNow,
  onLoadWorkspace,
}: HeaderProps) {
  const { locale, setLocale, t } = useLocale();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const navItems: { id: ActiveView; label: string }[] = [
    { id: 'calculator', label: t.nav.calculator },
    { id: 'documents', label: t.nav.documents },
    { id: 'ynab', label: t.nav.ynab },
    { id: 'market', label: t.nav.market },
    { id: 'breakdown', label: t.nav.breakdown },
    { id: 'amortization', label: t.nav.amortization },
    { id: 'scenarios', label: t.nav.scenarios },
  ];

  const userInitial = (user?.displayName || user?.email || 'U').trim().charAt(0).toUpperCase();
  const userShortName = user?.displayName
    ? user.displayName.split(' ')[0]
    : user?.email?.split('@')[0] || '';

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-[1380px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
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
          className="hidden lg:flex items-center gap-5 xl:gap-6 text-sm font-medium"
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

        {/* Zone 3: Language Switcher + Save + Export CSV + Login / Account */}
        <div className="flex items-center gap-2 shrink-0">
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

          {/* Explicit Save Button (flushes auto-save when signed in, prompts sign-in when signed out) */}
          <button
            type="button"
            onClick={() => {
              if (user) {
                void onSaveNow();
              } else {
                void onSignIn();
              }
            }}
            disabled={saveState === 'saving' || isSigningIn}
            title={user ? t.nav.saveTitleSignedIn : t.nav.saveTitleSignedOut}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
              user && saveState === 'saved'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300 hover:text-slate-900'
            }`}
          >
            {saveState === 'saving' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-700" aria-hidden="true" />
            ) : user && saveState === 'saved' ? (
              <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
            ) : (
              <Save className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {saveState === 'saving'
                ? t.nav.saving
                : user && saveState === 'saved'
                ? t.nav.saved
                : t.nav.save}
            </span>
          </button>

          {/* Configuration / Settings */}
          <button
            type="button"
            onClick={() => onSelectView('settings')}
            aria-label={locale === 'fr' ? 'Configuration et clés API' : 'Configuration & API Keys'}
            title={locale === 'fr' ? 'Configuration et clés API' : 'Configuration & API Keys'}
            className={`relative inline-flex items-center justify-center p-2 rounded-lg border transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
              activeView === 'settings'
                ? 'bg-teal-50 border-teal-300 text-teal-800'
                : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300 hover:text-slate-900'
            }`}
          >
            <Settings className="w-4 h-4" aria-hidden="true" />
            {hasByokAiKey && (
              <span
                aria-hidden="true"
                className="absolute top-1 right-1 w-2 h-2 rounded-full bg-emerald-500 ring-2 ring-white"
              />
            )}
          </button>

          {/* Export CSV */}
          <button
            type="button"
            onClick={onExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-teal-700"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">{t.nav.exportCsv}</span>
            <span className="xl:hidden">CSV</span>
          </button>

          {/* Login / Account Control */}
          {authReady && !user && (
            <button
              type="button"
              onClick={() => void onSignIn()}
              disabled={isSigningIn}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-slate-900"
            >
              {isSigningIn ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{isSigningIn ? t.nav.signingIn : t.nav.signIn}</span>
            </button>
          )}

          {authReady && user && (
            <div ref={menuRef} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                aria-label={t.nav.accountMenuAria}
                className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200/80 border border-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
              >
                <span className="w-6 h-6 rounded-md bg-teal-700 text-white text-[11px] font-bold flex items-center justify-center shrink-0">
                  {userInitial}
                </span>
                <span className="hidden sm:inline max-w-[96px] truncate">{userShortName}</span>
                <ChevronDown className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-72 bg-white border border-slate-200 rounded-xl shadow-lg overflow-hidden z-40"
                >
                  <div className="px-4 py-3 bg-slate-50 border-b border-slate-100">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {user.displayName || userShortName}
                    </div>
                    {user.email && (
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">{user.email}</div>
                    )}
                  </div>

                  {/* Quick Saved Workspaces Switcher */}
                  <div className="p-2 border-b border-slate-100">
                    <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {t.nav.savedCalculations}
                    </div>
                    {savedWorkspaces.length === 0 ? (
                      <div className="px-2 py-2 text-xs text-slate-500 leading-snug">
                        {t.nav.noSavedYet}
                      </div>
                    ) : (
                      <ul className="max-h-48 overflow-y-auto space-y-0.5">
                        {savedWorkspaces.slice(0, 6).map((ws) => {
                          const isCurrent = ws.id === activeWorkspaceId;
                          return (
                            <li key={ws.id}>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  onLoadWorkspace(ws);
                                  setMenuOpen(false);
                                }}
                                className={`w-full text-left px-2.5 py-2 rounded-lg text-xs transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                                  isCurrent
                                    ? 'bg-teal-50 text-teal-900 font-semibold'
                                    : 'text-slate-700 hover:bg-slate-50'
                                }`}
                              >
                                <span className="inline-flex items-center gap-1.5 min-w-0">
                                  <FolderOpen
                                    className="w-3.5 h-3.5 text-teal-700 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span className="truncate">{ws.title}</span>
                                </span>
                                <span className="font-mono text-[11px] text-slate-500 tabular-nums shrink-0">
                                  {formatCurrency(ws.fullBreakEvenPrice, false, locale)}
                                </span>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  <div className="p-1.5 space-y-0.5">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        onSelectView('documents');
                        setMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <Cloud className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                      {t.nav.openCloudVault}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        void onSignOut();
                      }}
                      className="w-full flex items-center gap-2 px-2.5 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      {t.nav.signOut}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Mobile / tablet navigation strip */}
      <nav
        aria-label={t.nav.mobileNavAria}
        className="flex lg:hidden items-center gap-5 px-4 border-t border-slate-100 overflow-x-auto"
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
