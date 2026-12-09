import { useEffect, useState } from 'react';
import { Check, Copy, Terminal, Trash2 } from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';
import {
  clientLogger,
  formatLogEntryLine,
  setClientLogLevel,
  type LogEntry,
  type LogLevel,
} from '../utils/clientLogger';

const LEVEL_OPTIONS: LogLevel[] = ['debug', 'info', 'warn', 'error'];

/**
 * Live PII-safe Application Diagnostics & Logs viewer backed by clientLogger's
 * bounded in-memory ring buffer. Lets users adjust verbosity and copy all logs in 1 click.
 */
export function AppLogsPanel() {
  const { locale } = useLocale();
  const isFr = locale === 'fr';

  const [entries, setEntries] = useState<readonly LogEntry[]>(() => [...clientLogger.getEntries()]);
  const [minLevel, setMinLevel] = useState<LogLevel>(() => clientLogger.getMinLevel());
  const [onlyWarnings, setOnlyWarnings] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    return clientLogger.subscribe(() => {
      setEntries([...clientLogger.getEntries()]);
    });
  }, []);

  const visibleEntries = onlyWarnings
    ? entries.filter((e) => e.level === 'warn' || e.level === 'error')
    : entries;

  const formattedText = visibleEntries.map(formatLogEntryLine).join('\n');

  const handleChangeLevel = (next: LogLevel) => {
    setClientLogLevel(next);
    setMinLevel(next);
  };

  const handleCopy = () => {
    if (!formattedText) return;
    void navigator.clipboard?.writeText(formattedText).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Terminal className="w-4 h-4 text-teal-700" aria-hidden="true" />
            <h2 className="text-base font-bold text-slate-900">
              {isFr ? 'Journaux de diagnostic de l’application' : 'Application Diagnostics & Logs'}
            </h2>
            <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
              {visibleEntries.length}
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-1 leading-relaxed">
            {isFr
              ? 'Trace structurée sans données personnelles (clés, jetons, courriels et textes bruts masqués automatiquement).'
              : 'PII-safe structured trace (API keys, tokens, emails, addresses, and raw document text are automatically redacted).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600">
            <span>{isFr ? 'Niveau :' : 'Level:'}</span>
            <select
              value={minLevel}
              onChange={(e) => handleChangeLevel(e.target.value as LogLevel)}
              className="px-2 py-1 text-xs bg-white border border-slate-200 rounded-md text-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-700"
            >
              {LEVEL_OPTIONS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl.toUpperCase()}
                </option>
              ))}
            </select>
          </label>

          <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 cursor-pointer select-none px-2 py-1 bg-slate-50 border border-slate-200 rounded-md">
            <input
              type="checkbox"
              checked={onlyWarnings}
              onChange={(e) => setOnlyWarnings(e.target.checked)}
              className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
            />
            <span>{isFr ? 'Erreurs / avert.' : 'Warn & Error'}</span>
          </label>

          <button
            type="button"
            disabled={visibleEntries.length === 0}
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer disabled:opacity-40"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {copied
              ? isFr
                ? 'Copié !'
                : 'Copied!'
              : isFr
              ? 'Copier les journaux'
              : 'Copy Logs'}
          </button>

          <button
            type="button"
            disabled={entries.length === 0}
            onClick={() => clientLogger.clear()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-rose-700 bg-slate-50 hover:bg-rose-50 border border-slate-200 rounded-lg cursor-pointer disabled:opacity-40"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            {isFr ? 'Vider' : 'Clear'}
          </button>
        </div>
      </div>

      {visibleEntries.length === 0 ? (
        <p className="text-xs text-slate-500 italic py-2">
          {isFr
            ? 'Aucune entrée dans le journal pour ce filtre.'
            : 'No log entries recorded for this filter yet.'}
        </p>
      ) : (
        <pre className="p-3 bg-slate-900 text-slate-100 rounded-lg text-[11px] font-mono overflow-x-auto max-h-72 overflow-y-auto whitespace-pre-wrap leading-relaxed">
          {formattedText}
        </pre>
      )}
    </section>
  );
}
