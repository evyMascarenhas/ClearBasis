import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Link2,
  Loader2,
  MapPin,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AI_PROVIDER_CATALOG,
  AI_PROVIDER_IDS,
  generateEnvFileContent,
  isValidClientFirebaseConfig,
  type AiProviderId,
  type ByokAiSessionConfig,
  type ClientFirebaseConfig,
  type ClientRuntimeConfig,
  type ServerConfigStatus,
} from '../../shared/domain/config';
import {
  activeFirebaseConfig,
  firebaseConfigSource,
  isFirebaseConfigured,
} from '../firebase';
import { useLocale } from '../i18n/LocaleContext';
import type { ActiveView } from '../types/calculator';
import { AppLogsPanel } from './AppLogsPanel';

interface SettingsViewProps {
  runtimeConfig: ClientRuntimeConfig;
  byokAiConfig: ByokAiSessionConfig | null;
  mapsKeySource: 'override' | 'env' | 'none';
  onUpdateRuntimeConfig: (next: ClientRuntimeConfig) => void;
  onSetByokAiConfig: (next: ByokAiSessionConfig | null) => void;
  onNavigateView: (view: ActiveView) => void;
}

type TestResultState =
  | { state: 'idle' }
  | { state: 'testing' }
  | { state: 'ok'; provider: AiProviderId; model: string; latencyMs: number }
  | { state: 'error'; message: string };

const EMPTY_FIREBASE_DRAFT: ClientFirebaseConfig = {
  projectId: '',
  apiKey: '',
  authDomain: '',
  appId: '',
  firestoreDatabaseId: '',
  storageBucket: '',
  messagingSenderId: '',
};

export function SettingsView({
  runtimeConfig,
  byokAiConfig,
  mapsKeySource,
  onUpdateRuntimeConfig,
  onSetByokAiConfig,
  onNavigateView,
}: SettingsViewProps) {
  const { locale } = useLocale();
  const isFr = locale === 'fr';

  // Server configuration status (masked — never contains plaintext secrets)
  const [serverStatus, setServerStatus] = useState<ServerConfigStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);
  const [statusError, setStatusError] = useState<string | null>(null);

  // AI Provider & Model draft
  const [selectedProvider, setSelectedProvider] = useState<AiProviderId>(
    byokAiConfig?.provider ?? runtimeConfig.preferredAiProvider ?? 'gemini'
  );
  const [selectedModel, setSelectedModel] = useState<string>(
    byokAiConfig?.model ??
      runtimeConfig.preferredAiModel ??
      AI_PROVIDER_CATALOG[byokAiConfig?.provider ?? runtimeConfig.preferredAiProvider ?? 'gemini']
        .defaultModel
  );
  const [aiKeyInput, setAiKeyInput] = useState<string>(byokAiConfig?.apiKey ?? '');
  const [showAiKey, setShowAiKey] = useState(false);
  const [aiTestState, setAiTestState] = useState<TestResultState>({ state: 'idle' });
  const [aiSavedNotice, setAiSavedNotice] = useState<string | null>(null);

  // Server persistence (self-hosted admin)
  const [adminSecret, setAdminSecret] = useState('');
  const [savingServer, setSavingServer] = useState(false);
  const [serverSaveError, setServerSaveError] = useState<string | null>(null);
  const [serverSaveOk, setServerSaveOk] = useState<string | null>(null);

  // YNAB & App URL drafts (server-side)
  const [ynabClientIdDraft, setYnabClientIdDraft] = useState('');
  const [ynabClientSecretDraft, setYnabClientSecretDraft] = useState('');
  const [showYnabSecret, setShowYnabSecret] = useState(false);
  const [appUrlDraft, setAppUrlDraft] = useState('');

  // Firebase client config draft
  const [firebaseDraft, setFirebaseDraft] = useState<ClientFirebaseConfig>(() => ({
    ...EMPTY_FIREBASE_DRAFT,
    ...(runtimeConfig.firebase ?? activeFirebaseConfig ?? {}),
  }));
  const [firebaseJsonPaste, setFirebaseJsonPaste] = useState('');
  const [firebasePasteError, setFirebasePasteError] = useState<string | null>(null);
  const [firebaseNeedsReload, setFirebaseNeedsReload] = useState(false);

  // Google Maps Places API key draft
  const [mapsKeyDraft, setMapsKeyDraft] = useState<string>(runtimeConfig.googleMapsApiKey ?? '');
  const [mapsSavedBanner, setMapsSavedBanner] = useState(false);

  // .env export state
  const [copiedEnv, setCopiedEnv] = useState(false);

  const fetchServerStatus = useCallback(async () => {
    setLoadingStatus(true);
    setStatusError(null);
    try {
      const resp = await fetch('/api/config/status');
      const data = (await resp.json().catch(() => ({}))) as ServerConfigStatus & {
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to load server configuration status');
      }
      setServerStatus(data);
      setAppUrlDraft((prev) => prev || data.app.appUrl);
      if (!byokAiConfig && !runtimeConfig.preferredAiProvider) {
        setSelectedProvider(data.ai.activeProvider);
        setSelectedModel(data.ai.activeModel);
      }
    } catch (err: unknown) {
      setStatusError(
        err instanceof Error
          ? err.message
          : isFr
          ? 'Impossible de lire la configuration serveur.'
          : 'Unable to load server configuration status.'
      );
    } finally {
      setLoadingStatus(false);
    }
  }, [byokAiConfig, runtimeConfig.preferredAiProvider, isFr]);

  useEffect(() => {
    void fetchServerStatus();
  }, [fetchServerStatus]);

  const handleSelectProvider = (provider: AiProviderId) => {
    setSelectedProvider(provider);
    const serverModel = serverStatus?.ai.providers[provider]?.model;
    setSelectedModel(serverModel || AI_PROVIDER_CATALOG[provider].defaultModel);
    if (byokAiConfig?.provider === provider) {
      setAiKeyInput(byokAiConfig.apiKey);
    } else {
      setAiKeyInput('');
    }
    setAiTestState({ state: 'idle' });
    setAiSavedNotice(null);
  };

  const handleApplyByokSession = () => {
    const trimmedKey = aiKeyInput.trim();
    const trimmedModel = selectedModel.trim() || AI_PROVIDER_CATALOG[selectedProvider].defaultModel;

    onUpdateRuntimeConfig({
      ...runtimeConfig,
      preferredAiProvider: selectedProvider,
      preferredAiModel: trimmedModel,
    });

    if (trimmedKey) {
      onSetByokAiConfig({
        provider: selectedProvider,
        apiKey: trimmedKey,
        model: trimmedModel,
      });
      setAiSavedNotice(
        isFr
          ? `Clé de session ${AI_PROVIDER_CATALOG[selectedProvider].label} activée en mémoire vive (non enregistrée sur le disque).`
          : `${AI_PROVIDER_CATALOG[selectedProvider].label} BYOK session key active in memory (never written to browser storage).`
      );
    } else {
      onSetByokAiConfig(null);
      setAiSavedNotice(
        isFr
          ? `Fournisseur par défaut réglé sur ${AI_PROVIDER_CATALOG[selectedProvider].label} (${trimmedModel}) via la clé serveur.`
          : `Default provider set to ${AI_PROVIDER_CATALOG[selectedProvider].label} (${trimmedModel}) using server credentials.`
      );
    }
  };

  const handleClearByokSession = () => {
    onSetByokAiConfig(null);
    setAiKeyInput('');
    setAiTestState({ state: 'idle' });
    setAiSavedNotice(
      isFr
        ? 'Clé de session effacée de la mémoire.'
        : 'Session API key cleared from memory.'
    );
  };

  const handleTestAiConnection = async () => {
    setAiTestState({ state: 'testing' });
    try {
      const resp = await fetch('/api/config/test-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          locale,
          provider: selectedProvider,
          model: selectedModel.trim() || undefined,
          apiKey: aiKeyInput.trim() || undefined,
        }),
      });
      const data = (await resp.json().catch(() => ({}))) as {
        ok?: boolean;
        provider?: AiProviderId;
        model?: string;
        latencyMs?: number;
        error?: string;
      };
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'Connection test failed');
      }
      setAiTestState({
        state: 'ok',
        provider: data.provider ?? selectedProvider,
        model: data.model ?? selectedModel,
        latencyMs: data.latencyMs ?? 0,
      });
    } catch (err: unknown) {
      setAiTestState({
        state: 'error',
        message: err instanceof Error ? err.message : 'Connection test failed',
      });
    }
  };

  const saveToServer = async (patch: Record<string, unknown>, successMsg: string) => {
    setSavingServer(true);
    setServerSaveError(null);
    setServerSaveOk(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (adminSecret.trim()) {
        headers['X-Config-Admin-Secret'] = adminSecret.trim();
      }
      const resp = await fetch('/api/config/server', {
        method: 'PUT',
        headers,
        body: JSON.stringify({ locale, ...patch }),
      });
      const data = (await resp.json().catch(() => ({}))) as ServerConfigStatus & {
        error?: string;
      };
      if (!resp.ok) {
        throw new Error(data.error || 'Unable to save server configuration');
      }
      setServerStatus(data);
      setServerSaveOk(successMsg);
    } catch (err: unknown) {
      setServerSaveError(err instanceof Error ? err.message : 'Failed to save server config');
    } finally {
      setSavingServer(false);
    }
  };

  const handleSaveAiToServer = async () => {
    const trimmedModel = selectedModel.trim() || AI_PROVIDER_CATALOG[selectedProvider].defaultModel;
    const patch: Record<string, unknown> = {
      aiProvider: selectedProvider,
      aiModels: { [selectedProvider]: trimmedModel },
    };
    if (aiKeyInput.trim()) {
      patch.aiApiKeys = { [selectedProvider]: aiKeyInput.trim() };
    }
    await saveToServer(
      patch,
      isFr
        ? `Configuration serveur ${AI_PROVIDER_CATALOG[selectedProvider].label} enregistrée.`
        : `${AI_PROVIDER_CATALOG[selectedProvider].label} server configuration saved.`
    );
    onUpdateRuntimeConfig({
      ...runtimeConfig,
      preferredAiProvider: selectedProvider,
      preferredAiModel: trimmedModel,
    });
  };

  const handleSaveYnabToServer = async () => {
    const patch: Record<string, unknown> = {};
    if (ynabClientIdDraft.trim()) patch.ynabClientId = ynabClientIdDraft.trim();
    if (ynabClientSecretDraft.trim()) patch.ynabClientSecret = ynabClientSecretDraft.trim();
    if (appUrlDraft.trim()) patch.appUrl = appUrlDraft.trim();

    await saveToServer(
      patch,
      isFr
        ? 'Paramètres serveur YNAB / APP_URL enregistrés.'
        : 'Server YNAB / APP_URL settings saved.'
    );
    setYnabClientIdDraft('');
    setYnabClientSecretDraft('');
  };

  const handleParseFirebaseJson = () => {
    setFirebasePasteError(null);
    const trimmed = firebaseJsonPaste.trim();
    if (!trimmed) return;
    try {
      // Allow pasting either strict JSON or JS object snippet from Firebase Console
      const firstBrace = trimmed.indexOf('{');
      const lastBrace = trimmed.lastIndexOf('}');
      const slice =
        firstBrace !== -1 && lastBrace > firstBrace
          ? trimmed.slice(firstBrace, lastBrace + 1)
          : trimmed;
      // Quote unquoted JS keys if user pasted `const firebaseConfig = { apiKey: "..." }`
      const normalizedJson = slice
        .replace(/([{,]\s*)([a-zA-Z0-9_]+)\s*:/g, '$1"$2":')
        .replace(/'/g, '"')
        .replace(/,\s*}/g, '}');
      const parsed = JSON.parse(normalizedJson) as Partial<ClientFirebaseConfig>;
      setFirebaseDraft((prev) => ({
        ...prev,
        projectId: parsed.projectId ?? prev.projectId,
        apiKey: parsed.apiKey ?? prev.apiKey,
        authDomain: parsed.authDomain ?? prev.authDomain,
        appId: parsed.appId ?? prev.appId,
        firestoreDatabaseId: parsed.firestoreDatabaseId ?? prev.firestoreDatabaseId,
        storageBucket: parsed.storageBucket ?? prev.storageBucket,
        messagingSenderId: parsed.messagingSenderId ?? prev.messagingSenderId,
      }));
      setFirebaseJsonPaste('');
    } catch {
      setFirebasePasteError(
        isFr
          ? 'Impossible de lire cet extrait JSON Firebase. Vérifiez les accolades et réessayez.'
          : 'Could not parse Firebase config snippet. Check JSON formatting and try again.'
      );
    }
  };

  const handleSaveFirebaseOverride = () => {
    if (!isValidClientFirebaseConfig(firebaseDraft)) {
      setFirebasePasteError(
        isFr
          ? 'Les champs Project ID, API Key, Auth Domain et App ID sont requis.'
          : 'Project ID, API Key, Auth Domain, and App ID are required.'
      );
      return;
    }
    setFirebasePasteError(null);
    onUpdateRuntimeConfig({
      ...runtimeConfig,
      firebase: { ...firebaseDraft },
    });
    setFirebaseNeedsReload(true);
  };

  const handleResetFirebaseOverride = () => {
    const next = { ...runtimeConfig };
    delete next.firebase;
    onUpdateRuntimeConfig(next);
    setFirebaseNeedsReload(true);
  };

  const handleSaveMapsKey = () => {
    const trimmed = mapsKeyDraft.trim();
    const next = { ...runtimeConfig };
    if (trimmed) next.googleMapsApiKey = trimmed;
    else delete next.googleMapsApiKey;
    onUpdateRuntimeConfig(next);
    setMapsSavedBanner(true);
    window.setTimeout(() => setMapsSavedBanner(false), 3000);
  };

  const buildEnvExport = () =>
    generateEnvFileContent({
      aiProvider: selectedProvider,
      aiModel: selectedModel,
      aiKeys: aiKeyInput.trim() ? { [selectedProvider]: aiKeyInput.trim() } : {},
      appUrl: appUrlDraft || serverStatus?.app.appUrl,
      ynabClientId: ynabClientIdDraft,
      ynabClientSecret: ynabClientSecretDraft,
      googleMapsApiKey: mapsKeyDraft,
      firebase: firebaseDraft,
    });

  const handleCopyEnv = async () => {
    try {
      await navigator.clipboard.writeText(buildEnvExport());
      setCopiedEnv(true);
      window.setTimeout(() => setCopiedEnv(false), 2500);
    } catch {
      // Fallback: download instead
      handleDownloadEnv();
    }
  };

  const handleDownloadEnv = () => {
    const blob = new Blob([buildEnvExport()], { type: 'text/plain;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'clearbasis.env';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const activeDescriptor = AI_PROVIDER_CATALOG[selectedProvider];
  const activeServerProviderStatus = serverStatus?.ai.providers[selectedProvider];

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Header bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-3 border-b border-slate-200">
        <div>
          <button
            type="button"
            onClick={() => onNavigateView('calculator')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            {isFr ? 'Retour au calculateur' : 'Back to Calculator'}
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {isFr ? 'Configuration & Intégrations' : 'Configuration & Integrations'}
          </h1>
          <p className="text-sm text-slate-600 mt-1 leading-relaxed">
            {isFr
              ? 'Configurez votre fournisseur IA (Gemini, ChatGPT ou Claude), Firebase, Google Maps et YNAB — en mode clé de session (BYOK) ou pour votre propre déploiement auto-hébergé.'
              : 'Configure your AI provider (Gemini, ChatGPT, or Claude), Firebase, Google Maps, and YNAB — using in-memory BYOK session keys or self-hosted server configuration.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchServerStatus()}
          disabled={loadingStatus}
          className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer self-start sm:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingStatus ? 'animate-spin' : ''}`} />
          {isFr ? 'Actualiser le statut' : 'Refresh Status'}
        </button>
      </div>

      {/* Security & Architecture Banner */}
      <div className="bg-teal-50/70 border border-teal-200 rounded-xl p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="text-xs text-teal-950 space-y-1 leading-relaxed">
          <div className="font-semibold">
            {isFr
              ? 'Modèle hybride sécurisé : Clé de session (BYOK) + Déploiement auto-hébergé'
              : 'Hybrid Security Model: BYOK Session Keys + Self-Hosted Server Config'}
          </div>
          <p className="text-teal-900/90">
            {isFr
              ? 'Les clés API privées (Gemini, OpenAI, Claude) en mode session restent strictement en mémoire JavaScript et ne sont jamais écrites dans localStorage. Les configurations publiques (Firebase web, Google Maps) peuvent être personnalisées dans le navigateur, et les secrets serveur ne sont jamais renvoyés en clair.'
              : 'Private AI API keys (Gemini, OpenAI, Claude) in BYOK session mode live strictly in JavaScript memory and are never written to localStorage. Public client configs (Firebase web, Google Maps) can be overridden per browser, and server-side secrets are never echoed back in plaintext.'}
          </p>
        </div>
      </div>

      {statusError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-900 rounded-xl px-4 py-3 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{statusError}</span>
        </div>
      )}

      {/* SECTION 1: Pluggable AI Provider */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-teal-50 text-teal-700">
              <Sparkles className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {isFr ? '1. Fournisseur IA (Comparables & Analyse de documents)' : '1. AI Provider (Market Comps & Document Parsing)'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isFr
                  ? 'Choisissez n’importe quel fournisseur compatible — Gemini, OpenAI (ChatGPT) ou Anthropic (Claude).'
                  : 'Swap freely between Google Gemini, OpenAI (ChatGPT), or Anthropic (Claude) through the pluggable AI adapter.'}
              </p>
            </div>
          </div>

          {byokAiConfig ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
              <KeyRound className="w-3.5 h-3.5" />
              {isFr
                ? `BYOK actif : ${AI_PROVIDER_CATALOG[byokAiConfig.provider].label}`
                : `BYOK Active: ${AI_PROVIDER_CATALOG[byokAiConfig.provider].label}`}
            </span>
          ) : serverStatus?.ai.providers[serverStatus.ai.activeProvider]?.configured ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
              <Server className="w-3.5 h-3.5" />
              {isFr
                ? `Serveur : ${AI_PROVIDER_CATALOG[serverStatus.ai.activeProvider].label}`
                : `Server: ${AI_PROVIDER_CATALOG[serverStatus.ai.activeProvider].label}`}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-amber-50 text-amber-800 border border-amber-200">
              <AlertCircle className="w-3.5 h-3.5" />
              {isFr ? 'Clé API requise' : 'API Key Needed'}
            </span>
          )}
        </div>

        {/* Provider Selector Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {AI_PROVIDER_IDS.map((id) => {
            const desc = AI_PROVIDER_CATALOG[id];
            const st = serverStatus?.ai.providers[id];
            const isSelected = selectedProvider === id;
            const isByok = byokAiConfig?.provider === id;

            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectProvider(id)}
                className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                  isSelected
                    ? 'border-teal-600 bg-teal-50/40 ring-1 ring-teal-600'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{desc.label}</span>
                  {isByok ? (
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                      BYOK
                    </span>
                  ) : st?.configured ? (
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {st.source === 'file'
                        ? isFr ? 'Fichier' : 'Saved'
                        : isFr ? 'Env' : 'Env'}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-400">
                      {isFr ? 'Non configuré' : 'Unset'}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500 mt-1 font-mono">{desc.envVar}</div>
                <div className="flex flex-wrap gap-1.5 mt-3">
                  {desc.capabilities.pdfMultimodal && (
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      PDF
                    </span>
                  )}
                  {desc.capabilities.imageMultimodal && (
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                      Images
                    </span>
                  )}
                  {desc.capabilities.liveWebSearch && (
                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-teal-50 text-teal-800">
                      {isFr ? 'Recherche Web' : 'Web Search'}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Model & Key Inputs */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
          <div className="space-y-1.5">
            <label htmlFor="cfg-ai-model" className="block text-xs font-medium text-slate-700">
              {isFr ? 'Modèle' : 'Model'}
            </label>
            <select
              id="cfg-ai-model-preset"
              value={
                activeDescriptor.suggestedModels.includes(selectedModel) ? selectedModel : '__custom__'
              }
              onChange={(e) => {
                if (e.target.value !== '__custom__') setSelectedModel(e.target.value);
              }}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            >
              {activeDescriptor.suggestedModels.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
              <option value="__custom__">{isFr ? 'Modèle personnalisé…' : 'Custom model…'}</option>
            </select>
            <input
              id="cfg-ai-model"
              type="text"
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              placeholder={activeDescriptor.defaultModel}
              className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="cfg-ai-key" className="block text-xs font-medium text-slate-700">
                {activeDescriptor.label} API Key
              </label>
              <a
                href={activeDescriptor.docsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 hover:underline"
              >
                {isFr ? 'Obtenir une clé' : 'Get API key'}
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="relative">
              <input
                id="cfg-ai-key"
                type={showAiKey ? 'text' : 'password'}
                value={aiKeyInput}
                onChange={(e) => setAiKeyInput(e.target.value)}
                autoComplete="off"
                placeholder={
                  activeServerProviderStatus?.maskedKey
                    ? `${isFr ? 'Clé serveur actuelle' : 'Current server key'}: ${activeServerProviderStatus.maskedKey}`
                    : activeDescriptor.keyPlaceholder
                }
                className="w-full pr-10 px-3 py-2 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
              <button
                type="button"
                onClick={() => setShowAiKey((v) => !v)}
                aria-label={showAiKey ? 'Hide key' : 'Show key'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showAiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              {isFr
                ? 'Laissez vide pour utiliser la clé serveur déjà configurée, ou saisissez votre propre clé pour cette session.'
                : 'Leave blank to use the configured server key, or enter your own key for BYOK session mode.'}
            </p>
          </div>
        </div>

        {/* AI Action Buttons */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <button
            type="button"
            onClick={handleApplyByokSession}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5" />
            {aiKeyInput.trim()
              ? isFr
                ? 'Activer pour cette session (BYOK)'
                : 'Use for This Session (BYOK)'
              : isFr
              ? 'Définir comme fournisseur préféré'
              : 'Set as Preferred Provider'}
          </button>

          <button
            type="button"
            onClick={() => void handleTestAiConnection()}
            disabled={aiTestState.state === 'testing'}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
          >
            {aiTestState.state === 'testing' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" />
            )}
            {isFr ? 'Tester la connexion' : 'Test Connection'}
          </button>

          {serverStatus?.canPersistServerConfig && (
            <button
              type="button"
              onClick={() => void handleSaveAiToServer()}
              disabled={savingServer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {isFr ? 'Enregistrer sur le serveur' : 'Save to Server'}
            </button>
          )}

          {byokAiConfig && (
            <button
              type="button"
              onClick={handleClearByokSession}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {isFr ? 'Effacer clé de session' : 'Clear Session Key'}
            </button>
          )}
        </div>

        {aiSavedNotice && (
          <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{aiSavedNotice}</span>
          </div>
        )}

        {aiTestState.state === 'ok' && (
          <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {isFr
                ? `Connexion réussie avec ${AI_PROVIDER_CATALOG[aiTestState.provider].label} (${aiTestState.model}) en ${aiTestState.latencyMs} ms.`
                : `Connected to ${AI_PROVIDER_CATALOG[aiTestState.provider].label} (${aiTestState.model}) in ${aiTestState.latencyMs} ms.`}
            </span>
          </div>
        )}

        {aiTestState.state === 'error' && (
          <div className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{aiTestState.message}</span>
          </div>
        )}
      </section>

      {/* SECTION 2: Firebase Cloud Sync & Auth */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-sky-50 text-sky-700">
              <Cloud className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {isFr ? '2. Firebase (Authentification & Coffre Cloud)' : '2. Firebase (Auth & Cloud Vault)'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isFr
                  ? 'Configuration Web publique de votre projet Firebase. Si non configuré, ClearBasis fonctionne 100 % en local.'
                  : 'Public web config for your own Firebase project. When unconfigured, ClearBasis degrades gracefully to local-only mode.'}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border ${
              isFirebaseConfigured
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            {isFirebaseConfigured
              ? isFr
                ? `Actif (${firebaseConfigSource})`
                : `Active (${firebaseConfigSource})`
              : isFr
              ? 'Désactivé (local uniquement)'
              : 'Disabled (Local Only)'}
          </span>
        </div>

        {/* Quick JSON paste */}
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2">
          <label htmlFor="cfg-fb-paste" className="block text-xs font-medium text-slate-700">
            {isFr
              ? 'Coller l’objet firebaseConfig (depuis Firebase Console)'
              : 'Quick-Fill: Paste firebaseConfig snippet from Firebase Console'}
          </label>
          <div className="flex gap-2">
            <input
              id="cfg-fb-paste"
              type="text"
              value={firebaseJsonPaste}
              onChange={(e) => setFirebaseJsonPaste(e.target.value)}
              placeholder='{ "apiKey": "AIza...", "authDomain": "...", "projectId": "...", "appId": "..." }'
              className="flex-1 px-3 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
            <button
              type="button"
              onClick={handleParseFirebaseJson}
              className="px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg cursor-pointer shrink-0"
            >
              {isFr ? 'Extraire' : 'Parse'}
            </button>
          </div>
          {firebasePasteError && (
            <p className="text-xs text-rose-700">{firebasePasteError}</p>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              ['projectId', 'Project ID *', 'my-clearbasis-project'],
              ['apiKey', 'Web API Key *', 'AIzaSy...'],
              ['authDomain', 'Auth Domain *', 'my-project.firebaseapp.com'],
              ['appId', 'App ID *', '1:123456789:web:abcdef'],
              ['firestoreDatabaseId', 'Firestore Database ID (optional)', '(default)'],
              ['storageBucket', 'Storage Bucket (optional)', 'my-project.firebasestorage.app'],
            ] as const
          ).map(([field, label, placeholder]) => (
            <div key={field} className="space-y-1">
              <label htmlFor={`cfg-fb-${field}`} className="block text-xs font-medium text-slate-700">
                {label}
              </label>
              <input
                id={`cfg-fb-${field}`}
                type="text"
                value={firebaseDraft[field] ?? ''}
                onChange={(e) =>
                  setFirebaseDraft((prev) => ({ ...prev, [field]: e.target.value }))
                }
                placeholder={placeholder}
                className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleSaveFirebaseOverride}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {isFr ? 'Enregistrer la config Firebase' : 'Save Firebase Override'}
          </button>

          {runtimeConfig.firebase && (
            <button
              type="button"
              onClick={handleResetFirebaseOverride}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-lg cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              {isFr ? 'Réinitialiser par défaut' : 'Reset to Default'}
            </button>
          )}
        </div>

        {firebaseNeedsReload && (
          <div className="bg-amber-50 border border-amber-200 text-amber-950 rounded-lg px-3 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
            <span>
              {isFr
                ? 'Configuration Firebase enregistrée. Rechargez la page pour initialiser le nouveau projet Firebase.'
                : 'Firebase override saved. Reload the page to re-initialize the Firebase SDK with the new project.'}
            </span>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-3 py-1 text-xs font-semibold text-white bg-amber-800 hover:bg-amber-900 rounded-md cursor-pointer"
            >
              {isFr ? 'Recharger maintenant' : 'Reload Now'}
            </button>
          </div>
        )}
      </section>

      {/* SECTION 3: Google Maps Places Autocomplete */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-amber-50 text-amber-700">
              <MapPin className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {isFr ? '3. Google Maps Places (Saisie semi-automatique d’adresses)' : '3. Google Maps Places (Address Autocomplete)'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isFr
                  ? 'Clé API Google Maps côté navigateur (optionnelle — la saisie manuelle d’adresse reste toujours disponible).'
                  : 'Browser Google Maps Places API key (optional — manual address entry always works without it).'}
              </p>
            </div>
          </div>

          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
            {mapsKeySource === 'override'
              ? isFr ? 'Personnalisée' : 'Browser Override'
              : mapsKeySource === 'env'
              ? isFr ? 'Variable Env' : 'From Env'
              : isFr ? 'Désactivée' : 'Disabled'}
          </span>
        </div>

        <div className="flex flex-col sm:flex-row gap-2.5">
          <input
            id="cfg-maps-key"
            type="text"
            value={mapsKeyDraft}
            onChange={(e) => setMapsKeyDraft(e.target.value)}
            placeholder="AIzaSy... (VITE_GOOGLE_MAPS_API_KEY)"
            className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
          />
          <button
            type="button"
            onClick={handleSaveMapsKey}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            {isFr ? 'Appliquer' : 'Apply'}
          </button>
        </div>

        {mapsSavedBanner && (
          <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {isFr ? 'Clé Google Maps mise à jour en direct.' : 'Google Maps API key updated live.'}
            </span>
          </div>
        )}
      </section>

      {/* SECTION 4: YNAB OAuth 2.0 & Self-Hosting .env Export */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-indigo-50 text-indigo-700">
              <Link2 className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                {isFr ? '4. YNAB OAuth 2.0 & Export .env auto-hébergé' : '4. YNAB OAuth 2.0 & Self-Hosted .env Export'}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {isFr
                  ? 'Les secrets YNAB restent exclusivement côté serveur. Enregistrez-les localement ou exportez un fichier .env complet.'
                  : 'YNAB OAuth credentials stay strictly server-side. Save locally when self-hosting, or export a complete .env template.'}
              </p>
            </div>
          </div>

          <span
            className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium border ${
              serverStatus?.ynab.configured
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            {serverStatus?.ynab.configured
              ? isFr
                ? `YNAB configuré (${serverStatus.ynab.source})`
                : `YNAB Configured (${serverStatus.ynab.source})`
              : isFr
              ? 'YNAB non configuré'
              : 'YNAB Unconfigured'}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label htmlFor="cfg-ynab-id" className="block text-xs font-medium text-slate-700">
              YNAB Client ID
            </label>
            <input
              id="cfg-ynab-id"
              type="text"
              value={ynabClientIdDraft}
              onChange={(e) => setYnabClientIdDraft(e.target.value)}
              placeholder={serverStatus?.ynab.maskedClientId || 'YNAB_CLIENT_ID'}
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          <div className="space-y-1">
            <label htmlFor="cfg-ynab-secret" className="block text-xs font-medium text-slate-700">
              YNAB Client Secret
            </label>
            <div className="relative">
              <input
                id="cfg-ynab-secret"
                type={showYnabSecret ? 'text' : 'password'}
                value={ynabClientSecretDraft}
                onChange={(e) => setYnabClientSecretDraft(e.target.value)}
                autoComplete="off"
                placeholder={
                  serverStatus?.ynab.hasClientSecret ? '•••••••• (saved)' : 'YNAB_CLIENT_SECRET'
                }
                className="w-full pr-9 px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
              <button
                type="button"
                onClick={() => setShowYnabSecret((v) => !v)}
                aria-label="Toggle YNAB secret visibility"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                {showYnabSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="space-y-1">
            <label htmlFor="cfg-app-url" className="block text-xs font-medium text-slate-700">
              APP_URL (OAuth Origin)
            </label>
            <input
              id="cfg-app-url"
              type="text"
              value={appUrlDraft}
              onChange={(e) => setAppUrlDraft(e.target.value)}
              placeholder="https://your-app.example.com"
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>
        </div>

        {serverStatus?.requiresAdminSecret && (
          <div className="space-y-1 max-w-md">
            <label htmlFor="cfg-admin-secret" className="block text-xs font-medium text-slate-700">
              {isFr ? 'Secret d’administration serveur (CONFIG_ADMIN_SECRET)' : 'Server Admin Secret (CONFIG_ADMIN_SECRET)'}
            </label>
            <input
              id="cfg-admin-secret"
              type="password"
              value={adminSecret}
              onChange={(e) => setAdminSecret(e.target.value)}
              autoComplete="off"
              placeholder="Required to save changes to server"
              className="w-full px-3 py-2 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          {serverStatus?.canPersistServerConfig && (
            <button
              type="button"
              onClick={() => void handleSaveYnabToServer()}
              disabled={savingServer}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer disabled:opacity-60"
            >
              <Save className="w-3.5 h-3.5" />
              {isFr ? 'Enregistrer YNAB sur le serveur' : 'Save YNAB to Server'}
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleCopyEnv()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg cursor-pointer"
          >
            {copiedEnv ? (
              <Check className="w-3.5 h-3.5 text-emerald-700" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            {copiedEnv
              ? isFr ? '.env copié !' : 'Copied .env!'
              : isFr ? 'Copier le modèle .env' : 'Copy .env Template'}
          </button>

          <button
            type="button"
            onClick={handleDownloadEnv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            {isFr ? 'Télécharger .env' : 'Download .env'}
          </button>
        </div>

        {serverSaveOk && (
          <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{serverSaveOk}</span>
          </div>
        )}

        {serverSaveError && (
          <div className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{serverSaveError}</span>
          </div>
        )}
      </section>

      <AppLogsPanel />
    </div>
  );
}
