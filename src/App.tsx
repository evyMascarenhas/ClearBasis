import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { APIProvider } from '@vis.gl/react-google-maps';
import { FileUp, Link2, RotateCcw } from 'lucide-react';
import { AmortizationView } from './components/AmortizationView';
import { BreakEvenSidebar } from './components/BreakEvenSidebar';
import { CalculatorForm } from './components/CalculatorForm';
import { ConfirmReplaceModal } from './components/ConfirmReplaceModal';
import { CostBreakdownView } from './components/CostBreakdownView';
import { DocumentsView } from './components/DocumentsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, type SaveState } from './components/Header';
import { MarketCompsView } from './components/MarketCompsView';
import { ScenariosView } from './components/ScenariosView';
import { SettingsView } from './components/SettingsView';
import { YnabConnectorView } from './components/YnabConnectorView';
import {
  buildAiRequestHeaders,
  loadClientRuntimeConfig,
  resolveEffectiveGoogleMapsKey,
  saveClientRuntimeConfig,
} from './config/runtimeConfig';
import type {
  ByokAiSessionConfig,
  ClientRuntimeConfig,
} from '../shared/domain/config';
import type { DocumentExtractionTemplate } from '../shared/domain/extractionTemplate';
import {
  auth,
  deleteParsedDocumentRecord,
  deleteUserExtractionTemplate,
  deleteWorkspaceSnapshot,
  ensureUserAccount,
  incrementUserTemplateHitCount,
  listParsedDocuments,
  listSavedWorkspaces,
  listUserExtractionTemplates,
  markParsedDocumentApplied,
  saveParsedDocumentRecord,
  saveUserExtractionTemplate,
  saveWorkspaceSnapshot,
  signInWithGoogle,
  signOutUser,
  updateWorkspaceSnapshot,
} from './firebase';
import { LocaleProvider, useLocale } from './i18n/LocaleContext';
import { interpolate } from './i18n/translations';
import {
  ActiveView,
  CalculatorInputs,
  DocumentParseResult,
  ExtractedFieldItem,
  ExtractedImprovementItem,
  Locale,
  MarketCompsReport,
  ParsedDocumentRecord,
  PresetScenario,
  PropertyProfile,
  WorkspaceSnapshotRecord,
  YnabMappedFieldPreview,
  YnabMappedImprovementPreview,
} from './types/calculator';
import {
  adaptDocumentExtraction,
  adaptYnabPreview,
  applyInputsIngestionPatch,
  calculateBreakEvenMetrics,
  DEFAULT_INPUTS,
  formatCurrency,
  formatPercent,
  generateAmortizationCsv,
  generateCsvReport,
  PRESET_SCENARIOS,
  type WorkspaceIngestionPatch,
} from './utils/calculations';
import { createClientLog } from './utils/clientLogger';

const appLog = createClientLog('App');
const vaultLog = createClientLog('CloudVault');
const marketLog = createClientLog('MarketComps');

const ENV_GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';

// Bumped to v2 so users cleanly receive Canadian defaults (CAD, 25y, CRA PRE, CMHC)
const STORAGE_KEY = 'clearbasis_ca_breakeven_v2';
const PROFILE_STORAGE_KEY = 'clearbasis_ca_property_profile_v2';

const DEFAULT_PROPERTY_PROFILE: PropertyProfile = {
  address: '',
  propertyType: 'single_family',
  bedrooms: 3,
  bathrooms: 2,
  sqft: 1850,
  manualRealisticPrice: null,
};

function applyPresetLocale(preset: PresetScenario, locale: Locale): CalculatorInputs {
  const nameMap = preset.improvementNames[locale];
  return {
    ...preset.inputs,
    improvements: preset.inputs.improvements.map((imp) => ({
      ...imp,
      name: nameMap[imp.id] ?? imp.name,
    })),
  };
}

function loadInitialProfile(): PropertyProfile {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (!raw) return DEFAULT_PROPERTY_PROFILE;
    const parsed = JSON.parse(raw) as Partial<PropertyProfile>;
    return {
      ...DEFAULT_PROPERTY_PROFILE,
      ...parsed,
    };
  } catch {
    return DEFAULT_PROPERTY_PROFILE;
  }
}

function loadInitialInputs(): CalculatorInputs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_INPUTS;
    const parsed = JSON.parse(raw) as Partial<CalculatorInputs>;
    if (!parsed || typeof parsed.purchasePrice !== 'number') return DEFAULT_INPUTS;
    return {
      ...DEFAULT_INPUTS,
      ...parsed,
      improvements: Array.isArray(parsed.improvements)
        ? parsed.improvements
        : DEFAULT_INPUTS.improvements,
    };
  } catch {
    return DEFAULT_INPUTS;
  }
}

function ClearBasisApp() {
  const { locale, t } = useLocale();
  const [inputs, setInputs] = useState<CalculatorInputs>(loadInitialInputs);
  const [propertyProfile, setPropertyProfile] = useState<PropertyProfile>(loadInitialProfile);
  const [marketReport, setMarketReport] = useState<MarketCompsReport | null>(null);
  const [isLoadingMarket, setIsLoadingMarket] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>('calculator');
  const [activePresetId, setActivePresetId] = useState<string | null>('suburban');
  const [customSimulatedPrice, setCustomSimulatedPrice] = useState<number | null>(null);

  // Firebase Auth & Cloud Vault state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [isLoadingCloud, setIsLoadingCloud] = useState(false);
  const [savedWorkspaces, setSavedWorkspaces] = useState<WorkspaceSnapshotRecord[]>([]);
  const [savedDocuments, setSavedDocuments] = useState<ParsedDocumentRecord[]>([]);
  const [savedExtractionTemplates, setSavedExtractionTemplates] = useState<
    DocumentExtractionTemplate[]
  >([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [activeWorkspaceTitle, setActiveWorkspaceTitle] = useState<string>('');
  const [saveState, setSaveState] = useState<SaveState>('idle');

  // Confirmation dialog before pre-fill presets or reset overwrite current values
  const [pendingReplaceAction, setPendingReplaceAction] = useState<
    { type: 'preset'; presetId: string } | { type: 'reset' } | null
  >(null);

  // Opaque YNAB session token kept strictly in JS memory (never written to browser storage)
  const [ynabSessionToken, setYnabSessionToken] = useState<string | null>(null);

  // Runtime client configuration (public overrides in localStorage) + BYOK AI key strictly in JS memory
  const [runtimeConfig, setRuntimeConfig] = useState<ClientRuntimeConfig>(loadClientRuntimeConfig);
  const [byokAiConfig, setByokAiConfig] = useState<ByokAiSessionConfig | null>(null);

  const handleUpdateRuntimeConfig = useCallback((next: ClientRuntimeConfig) => {
    setRuntimeConfig(next);
    saveClientRuntimeConfig(next);
  }, []);

  const effectiveMaps = useMemo(
    () => resolveEffectiveGoogleMapsKey(runtimeConfig, ENV_GOOGLE_MAPS_API_KEY),
    [runtimeConfig]
  );
  const mapsEnabled = effectiveMaps.apiKey.length > 0;

  const aiRequestHeaders = useMemo(
    () => buildAiRequestHeaders(byokAiConfig, runtimeConfig),
    [byokAiConfig, runtimeConfig]
  );

  const hasUserEditedRef = useRef(false);
  const lastSavedSignatureRef = useRef<string>('');
  const latestSignatureRef = useRef<string>('');
  const pendingSaveAfterSignInRef = useRef(false);
  const pendingResaveRef = useRef(false);
  const autoSaveTimerRef = useRef<number | null>(null);
  const isSavingRef = useRef(false);
  const [resaveTick, setResaveTick] = useState(0);

  const localeRef = useRef(locale);
  localeRef.current = locale;
  const cloudErrorFallbackRef = useRef(t.documents.cloudErrorFallback);
  cloudErrorFallbackRef.current = t.documents.cloudErrorFallback;
  const savedWorkspacesRef = useRef(savedWorkspaces);
  savedWorkspacesRef.current = savedWorkspaces;
  const savedExtractionTemplatesRef = useRef(savedExtractionTemplates);
  savedExtractionTemplatesRef.current = savedExtractionTemplates;

  const metrics = useMemo(() => calculateBreakEvenMetrics(inputs), [inputs]);
  const fmt = (val: number, sign = false) => formatCurrency(val, sign, locale);
  const fmtPct = (val: number, dec = 1, sign = false) => formatPercent(val, dec, sign, locale);

  const currentStateSignature = useMemo(
    () => JSON.stringify({ inputs, propertyProfile }),
    [inputs, propertyProfile]
  );
  latestSignatureRef.current = currentStateSignature;

  // Firebase auth subscription (degrades cleanly to local-only mode if Firebase is unconfigured)
  useEffect(() => {
    if (!auth) {
      vaultLog.info('auth.local_only');
      setUser(null);
      setAuthReady(true);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      vaultLog.info('auth.state_changed', {
        signedIn: Boolean(firebaseUser),
        emailVerified: Boolean(firebaseUser?.emailVerified),
      });
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Load user's saved workspaces & parsed document summaries strictly on auth change
  // (decoupled from `locale` so switching EN <-> FR never re-fetches or overwrites the active workspace)
  const userUid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady) return;
    if (!userUid) {
      setSavedWorkspaces([]);
      setSavedDocuments([]);
      setSavedExtractionTemplates([]);
      setActiveWorkspaceId(null);
      setActiveWorkspaceTitle('');
      setSaveState('idle');
      setCloudError(null);
      return;
    }

    let cancelled = false;
    setIsLoadingCloud(true);
    setCloudError(null);

    (async () => {
      const started = Date.now();
      try {
        await ensureUserAccount(userUid, localeRef.current);
        const [workspaces, documents, extractionTemplates] = await Promise.all([
          listSavedWorkspaces(userUid),
          listParsedDocuments(userUid),
          listUserExtractionTemplates(userUid).catch((err) => {
            vaultLog.warn('templates.load_failed', { err });
            return [] as DocumentExtractionTemplate[];
          }),
        ]);
        if (cancelled) return;
        vaultLog.info('vault.loaded', {
          workspaces: workspaces.length,
          documents: documents.length,
          extractionTemplates: extractionTemplates.length,
          durationMs: Date.now() - started,
        });
        setSavedWorkspaces(workspaces);
        setSavedDocuments(documents);
        setSavedExtractionTemplates(extractionTemplates);

        // If user hasn't edited locally yet and didn't click Save while signed out,
        // restore their most recently saved cloud calculation automatically.
        if (
          !hasUserEditedRef.current &&
          !pendingSaveAfterSignInRef.current &&
          workspaces.length > 0
        ) {
          const latest = workspaces[0];
          const restoredInputs: CalculatorInputs = {
            ...DEFAULT_INPUTS,
            ...latest.inputs,
            improvements: Array.isArray(latest.inputs?.improvements)
              ? latest.inputs.improvements
              : [],
          };
          const restoredProfile: PropertyProfile = {
            ...DEFAULT_PROPERTY_PROFILE,
            ...latest.propertyProfile,
          };
          setActivePresetId(null);
          setCustomSimulatedPrice(null);
          setInputs(restoredInputs);
          setPropertyProfile(restoredProfile);
          setActiveWorkspaceId(latest.id);
          setActiveWorkspaceTitle(latest.title);
          lastSavedSignatureRef.current = JSON.stringify({
            inputs: restoredInputs,
            propertyProfile: restoredProfile,
          });
          setSaveState('saved');
        }
      } catch (err: unknown) {
        console.error('Failed to load cloud vault:', err);
        if (!cancelled) {
          setCloudError(cloudErrorFallbackRef.current);
        }
      } finally {
        if (!cancelled) setIsLoadingCloud(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, userUid]);

  // Keep user's preferred locale synced to Firestore without reloading the cloud vault
  useEffect(() => {
    if (!authReady || !userUid || isLoadingCloud) return;
    void ensureUserAccount(userUid, locale).catch((err) => {
      console.error('Failed to sync locale preference:', err);
    });
  }, [authReady, userUid, isLoadingCloud, locale]);

  const persistCurrentWorkspace = useCallback(async () => {
    if (!user) return;
    if (isSavingRef.current) {
      // An edit arrived while a Firestore write is in-flight; queue a follow-up save
      pendingResaveRef.current = true;
      return;
    }

    isSavingRef.current = true;
    pendingResaveRef.current = false;
    setSaveState('saving');
    setCloudError(null);

    const signatureAtSave = currentStateSignature;
    const derivedTitle =
      activeWorkspaceTitle.trim() ||
      propertyProfile.address.trim().slice(0, 100) ||
      `${formatCurrency(inputs.purchasePrice, false, locale)} (${inputs.monthsOwned} ${t.form.moShort})`;

    let saveSucceeded = false;
    try {
      if (activeWorkspaceId) {
        const existingCreatedAtIso = savedWorkspacesRef.current.find(
          (w) => w.id === activeWorkspaceId
        )?.createdAtIso;
        const updated = await updateWorkspaceSnapshot({
          uid: user.uid,
          workspaceId: activeWorkspaceId,
          title: derivedTitle,
          locale,
          inputs,
          propertyProfile,
          fullBreakEvenPrice: metrics.fullBreakEvenPrice,
          targetSalePrice: metrics.targetSalePrice,
          existingCreatedAtIso,
        });
        setSavedWorkspaces((prev) => [
          updated,
          ...prev.filter((w) => w.id !== updated.id),
        ]);
        setActiveWorkspaceTitle(updated.title);
      } else {
        const created = await saveWorkspaceSnapshot({
          uid: user.uid,
          title: derivedTitle,
          locale,
          inputs,
          propertyProfile,
          fullBreakEvenPrice: metrics.fullBreakEvenPrice,
          targetSalePrice: metrics.targetSalePrice,
        });
        setActiveWorkspaceId(created.id);
        setActiveWorkspaceTitle(created.title);
        setSavedWorkspaces((prev) => [created, ...prev]);
      }

      saveSucceeded = true;
      lastSavedSignatureRef.current = signatureAtSave;
      if (latestSignatureRef.current === signatureAtSave) {
        setSaveState('saved');
      } else {
        // Newer edits occurred while this save was in-flight; trigger a fresh follow-up save
        setSaveState('dirty');
        pendingResaveRef.current = true;
      }
    } catch {
      setCloudError(t.documents.cloudErrorFallback);
      setSaveState('dirty');
    } finally {
      isSavingRef.current = false;
      const shouldResave =
        pendingResaveRef.current ||
        (saveSucceeded && latestSignatureRef.current !== lastSavedSignatureRef.current);
      if (shouldResave) {
        pendingResaveRef.current = false;
        setResaveTick((tick) => tick + 1);
      }
    }
  }, [
    user,
    currentStateSignature,
    activeWorkspaceId,
    activeWorkspaceTitle,
    propertyProfile,
    inputs,
    locale,
    metrics.fullBreakEvenPrice,
    metrics.targetSalePrice,
    t.form.moShort,
    t.documents.cloudErrorFallback,
  ]);

  // Flush immediate save if user clicked Save while signed out and just completed sign-in
  useEffect(() => {
    if (!authReady || !user || isLoadingCloud) return;
    if (pendingSaveAfterSignInRef.current) {
      pendingSaveAfterSignInRef.current = false;
      hasUserEditedRef.current = true;
      void persistCurrentWorkspace();
    }
  }, [authReady, user, isLoadingCloud, persistCurrentWorkspace]);

  // Continuous debounced cloud auto-save whenever edits are made while signed in
  useEffect(() => {
    if (!authReady || !user || isLoadingCloud) return;
    if (!hasUserEditedRef.current) return;
    if (currentStateSignature === lastSavedSignatureRef.current) return;

    setSaveState('dirty');
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
    }

    autoSaveTimerRef.current = window.setTimeout(() => {
      autoSaveTimerRef.current = null;
      void persistCurrentWorkspace();
    }, 1200);

    return () => {
      if (autoSaveTimerRef.current !== null) {
        window.clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = null;
      }
    };
  }, [authReady, user, isLoadingCloud, currentStateSignature, resaveTick, persistCurrentWorkspace]);

  // Sync preset default improvement labels when user switches EN <-> FR while on an unmodified preset
  useEffect(() => {
    if (!activePresetId) return;
    const preset = PRESET_SCENARIOS.find((p) => p.id === activePresetId);
    if (!preset) return;
    const nameMap = preset.improvementNames[locale];
    setInputs((prev) => ({
      ...prev,
      improvements: prev.improvements.map((imp) =>
        nameMap[imp.id] ? { ...imp, name: nameMap[imp.id] } : imp
      ),
    }));
  }, [locale, activePresetId]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(inputs));
    } catch {
      // Ignore storage quota errors in restricted iframe environments
    }
  }, [inputs]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(propertyProfile));
    } catch {
      // Ignore storage quota errors
    }
  }, [propertyProfile]);

  const effectiveSimulatedPrice =
    customSimulatedPrice !== null ? customSimulatedPrice : Math.round(metrics.targetSalePrice);

  const handleUpdateField = <K extends keyof CalculatorInputs>(
    key: K,
    value: CalculatorInputs[K]
  ) => {
    hasUserEditedRef.current = true;
    setActivePresetId(null);
    setCustomSimulatedPrice(null);
    setInputs((prev) => ({ ...prev, [key]: value }));
  };

  const handlePatchFields = (patch: Partial<CalculatorInputs>) => {
    hasUserEditedRef.current = true;
    setActivePresetId(null);
    setCustomSimulatedPrice(null);
    setInputs((prev) => ({ ...prev, ...patch }));
  };

  const handleRequestSelectPreset = (presetId: string) => {
    setPendingReplaceAction({ type: 'preset', presetId });
  };

  const handleRequestReset = () => {
    setPendingReplaceAction({ type: 'reset' });
  };

  const handleConfirmReplaceAction = () => {
    if (!pendingReplaceAction) return;
    hasUserEditedRef.current = true;
    setCustomSimulatedPrice(null);

    if (pendingReplaceAction.type === 'preset') {
      const preset = PRESET_SCENARIOS.find((p) => p.id === pendingReplaceAction.presetId);
      if (preset) {
        setActivePresetId(preset.id);
        setInputs(applyPresetLocale(preset, locale));
      }
    } else {
      const defaultPreset = PRESET_SCENARIOS[0];
      setActivePresetId(defaultPreset.id);
      setInputs(applyPresetLocale(defaultPreset, locale));
    }

    setPendingReplaceAction(null);
  };

  const handleExportCsv = () => {
    const csv = generateCsvReport(inputs, metrics, locale);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `clearbasis-canada-breakeven-${locale}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportAmortizationCsv = () => {
    const csv = generateAmortizationCsv(inputs, metrics, locale);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `clearbasis-canada-amortization-${locale}-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleUpdatePropertyProfile = (patch: Partial<PropertyProfile>) => {
    hasUserEditedRef.current = true;
    setPropertyProfile((prev) => ({ ...prev, ...patch }));
  };

  const handleSearchMarketComps = async (navigateToMarket = false) => {
    const trimmedAddress = propertyProfile.address.trim();
    if (trimmedAddress.length < 3) {
      setMarketError(t.app.addressValidationError);
      return;
    }

    if (navigateToMarket) {
      setActiveView('market');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    setIsLoadingMarket(true);
    setMarketError(null);
    const started = Date.now();
    marketLog.info('search.start', {
      locale,
      propertyType: propertyProfile.propertyType,
      bedrooms: propertyProfile.bedrooms,
      bathrooms: propertyProfile.bathrooms,
    });

    try {
      const response = await fetch('/api/market-comps', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...aiRequestHeaders,
        },
        body: JSON.stringify({
          locale,
          address: trimmedAddress,
          propertyType: propertyProfile.propertyType,
          bedrooms: propertyProfile.bedrooms,
          bathrooms: propertyProfile.bathrooms,
          sqft: propertyProfile.sqft,
          purchasePrice: metrics.purchasePrice,
          fullBreakEvenPrice: metrics.fullBreakEvenPrice,
          targetSalePrice: metrics.targetSalePrice,
          targetProfitMarginPercent: metrics.targetProfitMarginPercent,
        }),
      });

      const requestId = response.headers.get('x-request-id') ?? undefined;
      const payload = (await response.json().catch(() => ({}))) as Partial<MarketCompsReport> & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || t.app.marketGenericError);
      }

      marketLog.info('search.complete', {
        requestId,
        status: response.status,
        comparablesCount: payload.comparables?.length ?? 0,
        sourcesCount: payload.sources?.length ?? 0,
        durationMs: Date.now() - started,
      });
      setMarketReport(payload as MarketCompsReport);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t.app.marketRequestFailed;
      marketLog.error('search.failed', { durationMs: Date.now() - started, err });
      setMarketError(msg);
    } finally {
      setIsLoadingMarket(false);
    }
  };

  const handleSelectView = (view: ActiveView) => {
    appLog.debug('navigation.select_view', { view });
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignIn = async (saveImmediatelyAfter = false) => {
    if (saveImmediatelyAfter) {
      pendingSaveAfterSignInRef.current = true;
    }
    setIsSigningIn(true);
    setCloudError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      pendingSaveAfterSignInRef.current = false;
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setCloudError(t.documents.cloudErrorFallback);
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    setCloudError(null);
    try {
      await signOutUser();
    } catch {
      setCloudError(t.documents.cloudErrorFallback);
    }
  };

  const handleSaveNow = async () => {
    if (!user) {
      await handleSignIn(true);
      return;
    }
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    hasUserEditedRef.current = true;
    await persistCurrentWorkspace();
  };

  const handleSaveWorkspace = async (title: string): Promise<boolean> => {
    if (!user) return false;
    setCloudError(null);
    setSaveState('saving');
    try {
      const saved = await saveWorkspaceSnapshot({
        uid: user.uid,
        title,
        locale,
        inputs,
        propertyProfile,
        fullBreakEvenPrice: metrics.fullBreakEvenPrice,
        targetSalePrice: metrics.targetSalePrice,
      });
      setSavedWorkspaces((prev) => [saved, ...prev]);
      setActiveWorkspaceId(saved.id);
      setActiveWorkspaceTitle(saved.title);
      lastSavedSignatureRef.current = currentStateSignature;
      setSaveState('saved');
      return true;
    } catch {
      setCloudError(t.documents.cloudErrorFallback);
      setSaveState('dirty');
      return false;
    }
  };

  const handleLoadWorkspace = (workspace: WorkspaceSnapshotRecord) => {
    if (autoSaveTimerRef.current !== null) {
      window.clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    const restoredInputs: CalculatorInputs = {
      ...DEFAULT_INPUTS,
      ...workspace.inputs,
      improvements: Array.isArray(workspace.inputs?.improvements)
        ? workspace.inputs.improvements
        : [],
    };
    const restoredProfile: PropertyProfile = {
      ...DEFAULT_PROPERTY_PROFILE,
      ...workspace.propertyProfile,
    };
    setActivePresetId(null);
    setCustomSimulatedPrice(null);
    setInputs(restoredInputs);
    setPropertyProfile(restoredProfile);
    setActiveWorkspaceId(workspace.id);
    setActiveWorkspaceTitle(workspace.title);
    lastSavedSignatureRef.current = JSON.stringify({
      inputs: restoredInputs,
      propertyProfile: restoredProfile,
    });
    hasUserEditedRef.current = false;
    setSaveState('saved');
    handleSelectView('calculator');
  };

  const handleDeleteWorkspace = async (workspaceId: string) => {
    if (!user) return;
    setCloudError(null);
    try {
      await deleteWorkspaceSnapshot(user.uid, workspaceId);
      setSavedWorkspaces((prev) => prev.filter((w) => w.id !== workspaceId));
      if (activeWorkspaceId === workspaceId) {
        setActiveWorkspaceId(null);
        setActiveWorkspaceTitle('');
        setSaveState('idle');
      }
    } catch {
      setCloudError(t.documents.cloudErrorFallback);
    }
  };

  const handleSaveDocumentSummary = async (
    result: DocumentParseResult,
    appliedFieldCount: number,
    appliedImprovementCount: number,
    status: 'pending_review' | 'applied'
  ): Promise<ParsedDocumentRecord | null> => {
    if (!user) return null;
    setCloudError(null);
    try {
      const saved = await saveParsedDocumentRecord({
        uid: user.uid,
        locale,
        result,
        appliedFieldCount,
        appliedImprovementCount,
        status,
      });
      setSavedDocuments((prev) => [saved, ...prev]);
      return saved;
    } catch {
      setCloudError(t.documents.cloudErrorFallback);
      return null;
    }
  };

  const handleMarkDocumentApplied = async (
    docId: string,
    appliedFieldCount: number,
    appliedImprovementCount: number
  ) => {
    if (!user) return;
    setCloudError(null);
    try {
      await markParsedDocumentApplied({
        uid: user.uid,
        docId,
        appliedFieldCount,
        appliedImprovementCount,
      });
      setSavedDocuments((prev) =>
        prev.map((d) =>
          d.id === docId
            ? {
                ...d,
                status: 'applied',
                appliedFieldCount,
                appliedImprovementCount,
                updatedAtIso: new Date().toISOString(),
              }
            : d
        )
      );
    } catch {
      setCloudError(t.documents.cloudErrorFallback);
    }
  };

  const handleDeleteDocumentRecord = async (docId: string) => {
    if (!user) return;
    setCloudError(null);
    try {
      await deleteParsedDocumentRecord(user.uid, docId);
      setSavedDocuments((prev) => prev.filter((d) => d.id !== docId));
    } catch {
      setCloudError(t.documents.cloudErrorFallback);
    }
  };

  const handleSaveExtractionTemplate = async (
    template: DocumentExtractionTemplate
  ): Promise<DocumentExtractionTemplate | null> => {
    if (!user) return null;
    try {
      const saved = await saveUserExtractionTemplate({
        uid: user.uid,
        locale,
        template,
        existingTemplates: savedExtractionTemplatesRef.current,
      });
      setSavedExtractionTemplates((prev) => {
        const next = [saved, ...prev.filter((t) => t.id !== saved.id)];
        savedExtractionTemplatesRef.current = next;
        return next;
      });
      return saved;
    } catch {
      setCloudError(t.documents.cloudErrorFallback);
      return null;
    }
  };

  const handleIncrementTemplateHit = async (templateId: string) => {
    if (!user) return;
    setSavedExtractionTemplates((prev) => {
      const next = prev.map((tpl) =>
        tpl.id === templateId ? { ...tpl, hitCount: (tpl.hitCount ?? 0) + 1 } : tpl
      );
      savedExtractionTemplatesRef.current = next;
      return next;
    });
    await incrementUserTemplateHitCount(user.uid, templateId);
  };

  const handleDeleteExtractionTemplate = async (templateId: string): Promise<boolean> => {
    if (!user) return false;
    setCloudError(null);
    try {
      await deleteUserExtractionTemplate(user.uid, templateId);
      setSavedExtractionTemplates((prev) => {
        const next = prev.filter((tpl) => tpl.id !== templateId);
        savedExtractionTemplatesRef.current = next;
        return next;
      });
      return true;
    } catch {
      setCloudError(t.documents.cloudErrorFallback);
      return false;
    }
  };

  const applyIngestionPatch = (patch: WorkspaceIngestionPatch) => {
    const hasInputChanges =
      Object.keys(patch.inputs).length > 0 ||
      Boolean(patch.improvements && patch.improvements.items.length > 0);
    const hasProfileChanges = Object.keys(patch.propertyProfile).length > 0;

    if (hasInputChanges) {
      hasUserEditedRef.current = true;
      setActivePresetId(null);
      setCustomSimulatedPrice(null);
      setInputs((prev) => applyInputsIngestionPatch(prev, patch));
    }

    if (hasProfileChanges) {
      hasUserEditedRef.current = true;
      setPropertyProfile((prev) => ({ ...prev, ...patch.propertyProfile }));
    }
  };

  const handleApplyExtractedData = (
    fields: ExtractedFieldItem[],
    improvements: ExtractedImprovementItem[]
  ) => {
    applyIngestionPatch(
      adaptDocumentExtraction(fields, improvements, {
        annualPropertyTax: metrics.annualPropertyTax,
        buyerClosingDollar: metrics.buyerClosingDollar,
        annualInsurance: inputs.annualInsurance,
        monthlyCondoFees: inputs.monthlyCondoFees,
        fixedSellingCosts: inputs.fixedSellingCosts,
      })
    );
  };

  const handleApplyYnabData = (params: {
    fields: YnabMappedFieldPreview[];
    improvements: YnabMappedImprovementPreview[];
    replaceExistingImprovements: boolean;
  }) => {
    applyIngestionPatch(adaptYnabPreview(params));
  };

  const appContent = (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            {t.quotaBanner.prefix}{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              {t.quotaBanner.linkLabel}
            </a>{' '}
            {t.quotaBanner.suffix}
          </span>
        </div>
      )}

      <Header
        activeView={activeView}
        user={user}
        authReady={authReady}
        isSigningIn={isSigningIn}
        saveState={saveState}
        activeWorkspaceId={activeWorkspaceId}
        savedWorkspaces={savedWorkspaces}
        hasByokAiKey={Boolean(byokAiConfig?.apiKey)}
        onSelectView={handleSelectView}
        onExportCsv={handleExportCsv}
        onSignIn={() => handleSignIn(false)}
        onSignOut={handleSignOut}
        onSaveNow={handleSaveNow}
        onLoadWorkspace={handleLoadWorkspace}
      />

      <main className="flex-1 w-full max-w-[1380px] mx-auto px-4 sm:px-6 py-8">
        {activeView === 'calculator' && (
          <div className="space-y-6">
            {/* Workspace Intro & Preset Toolbar */}
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-2 border-b border-slate-200">
              <div className="max-w-2xl">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                  {t.app.title}
                </h1>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">{t.app.subtitle}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label={t.app.presetsAria}
                  className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
                >
                  {PRESET_SCENARIOS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleRequestSelectPreset(preset.id)}
                      title={preset.summary[locale]}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        activePresetId === preset.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {preset.label[locale]}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => handleSelectView('documents')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.nav.documents}
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectView('ynab')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-800 bg-white hover:bg-slate-50 border border-slate-200 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Link2 className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                  {t.nav.ynab}
                </button>

                <button
                  type="button"
                  onClick={handleRequestReset}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.app.reset}
                </button>
              </div>
            </div>

            {/* Key Summary Strip across full width on desktop */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 bg-white border border-slate-200 rounded-xl px-6 py-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
              <div className="pt-1 sm:pt-0 sm:pr-4">
                <div className="text-xs text-slate-500">{t.app.totalCashInvested}</div>
                <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
                  {fmt(metrics.totalCashInvestedFull)}
                </div>
                <div className="text-xs text-slate-400 tabular-nums">
                  {inputs.includeCarryingCosts
                    ? t.app.cashInvestedBreakdownWithCarrying
                    : t.app.cashInvestedBreakdownNoCarrying}
                </div>
              </div>

              <div className="pt-1 sm:pt-0 sm:px-4">
                <div className="text-xs text-slate-500">{t.app.remainingPayoff}</div>
                <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
                  {fmt(metrics.remainingBalance)}
                </div>
                <div className="text-xs text-slate-400 tabular-nums">
                  {fmt(metrics.totalPrincipalPaid)} {t.app.principalPaidDown}
                </div>
              </div>

              <div className="pt-2 sm:pt-0 sm:px-4">
                <div className="text-xs text-slate-500">{t.app.accumulatedInterest}</div>
                <div className="mt-1 text-lg font-mono font-semibold text-teal-800 tabular-nums">
                  {fmt(metrics.totalInterestPaid)}
                </div>
                <div className="text-xs text-slate-400 tabular-nums">
                  {fmtPct(metrics.interestShareOfPIPercent, 1)} {t.app.ofMortgagePayments}
                </div>
              </div>

              <div className="pt-2 sm:pt-0 sm:pl-4">
                <div className="text-xs text-slate-500">
                  {inputs.targetProfitMarginPercent > 0
                    ? t.app.targetNetProfit
                    : t.app.sellingCostsAtBreakEven}
                </div>
                <div
                  className={`mt-1 text-lg font-mono font-semibold tabular-nums ${
                    inputs.targetProfitMarginPercent > 0 ? 'text-emerald-700' : 'text-slate-900'
                  }`}
                >
                  {inputs.targetProfitMarginPercent > 0
                    ? `+${fmt(metrics.targetProfitDollar)}`
                    : fmt(metrics.fullBreakEvenDetails.totalSellingCosts)}
                </div>
                <div className="text-xs text-slate-400 tabular-nums">
                  {inputs.targetProfitMarginPercent > 0
                    ? `${fmtPct(inputs.targetProfitMarginPercent, 1)} ${t.app.marginOnTotalInvestment}`
                    : `${fmtPct(metrics.totalSellingPercent, 2)} + ${fmt(inputs.fixedSellingCosts)} ${t.app.fixedShort}`}
                </div>
              </div>
            </div>

            {/* 2-Column Main Calculator Workspace */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-7">
                <CalculatorForm
                  inputs={inputs}
                  metrics={metrics}
                  onUpdate={handleUpdateField}
                  onPatch={handlePatchFields}
                  onNavigateView={handleSelectView}
                  onExportAmortizationCsv={handleExportAmortizationCsv}
                />
              </div>

              <div className="lg:col-span-5">
                <BreakEvenSidebar
                  inputs={inputs}
                  metrics={metrics}
                  simulatedPrice={effectiveSimulatedPrice}
                  propertyProfile={propertyProfile}
                  marketReport={marketReport}
                  isLoadingMarket={isLoadingMarket}
                  mapsEnabled={mapsEnabled}
                  onSimulatedPriceChange={(price) => setCustomSimulatedPrice(price)}
                  onTargetProfitMarginChange={(pct) =>
                    handleUpdateField('targetProfitMarginPercent', pct)
                  }
                  onUpdatePropertyAddress={(address) =>
                    handleUpdatePropertyProfile({ address })
                  }
                  onQuickSearchMarket={() => handleSearchMarketComps(true)}
                  onNavigateView={handleSelectView}
                />
              </div>
            </div>
          </div>
        )}

        {activeView === 'documents' && (
          <DocumentsView
            inputs={inputs}
            metrics={metrics}
            propertyProfile={propertyProfile}
            user={user}
            authReady={authReady}
            isSigningIn={isSigningIn}
            cloudError={cloudError}
            savedWorkspaces={savedWorkspaces}
            savedDocuments={savedDocuments}
            savedExtractionTemplates={savedExtractionTemplates}
            isLoadingCloud={isLoadingCloud}
            onSignIn={() => handleSignIn(false)}
            onSignOut={handleSignOut}
            onSaveWorkspace={handleSaveWorkspace}
            onLoadWorkspace={handleLoadWorkspace}
            onDeleteWorkspace={handleDeleteWorkspace}
            onSaveDocumentSummary={handleSaveDocumentSummary}
            onMarkDocumentApplied={handleMarkDocumentApplied}
            onDeleteDocumentRecord={handleDeleteDocumentRecord}
            onSaveExtractionTemplate={handleSaveExtractionTemplate}
            onIncrementTemplateHit={handleIncrementTemplateHit}
            onDeleteExtractionTemplate={handleDeleteExtractionTemplate}
            onApplyExtractedData={handleApplyExtractedData}
            onNavigateView={handleSelectView}
            aiRequestHeaders={aiRequestHeaders}
          />
        )}

        {activeView === 'ynab' && (
          <YnabConnectorView
            inputs={inputs}
            metrics={metrics}
            ynabSessionToken={ynabSessionToken}
            onSetYnabSessionToken={setYnabSessionToken}
            onApplyYnabData={handleApplyYnabData}
            onNavigateView={handleSelectView}
          />
        )}

        {activeView === 'market' && (
          <MarketCompsView
            inputs={inputs}
            metrics={metrics}
            profile={propertyProfile}
            report={marketReport}
            isLoading={isLoadingMarket}
            error={marketError}
            mapsEnabled={mapsEnabled}
            onUpdateProfile={handleUpdatePropertyProfile}
            onSearchComps={() => handleSearchMarketComps(false)}
            onLoadPriceIntoSimulator={(price) => setCustomSimulatedPrice(price)}
            onNavigateView={handleSelectView}
          />
        )}

        {activeView === 'breakdown' && (
          <CostBreakdownView
            inputs={inputs}
            metrics={metrics}
            onNavigateView={handleSelectView}
          />
        )}

        {activeView === 'amortization' && (
          <AmortizationView
            inputs={inputs}
            metrics={metrics}
            onNavigateView={handleSelectView}
            onExportAmortizationCsv={handleExportAmortizationCsv}
          />
        )}

        {activeView === 'scenarios' && (
          <ScenariosView
            inputs={inputs}
            metrics={metrics}
            onSelectSimulatedPrice={(price) => setCustomSimulatedPrice(price)}
            onNavigateView={handleSelectView}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            runtimeConfig={runtimeConfig}
            byokAiConfig={byokAiConfig}
            mapsKeySource={effectiveMaps.source}
            onUpdateRuntimeConfig={handleUpdateRuntimeConfig}
            onSetByokAiConfig={setByokAiConfig}
            onNavigateView={handleSelectView}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1380px] mx-auto px-4 sm:px-6 py-5 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>
            {t.footer.disclaimer} {t.footer.poweredByMaps} (
            <a
              href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-slate-700"
            >
              {t.footer.terms}
            </a>
            {' · '}
            <a
              href="https://policies.google.com/privacy?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-slate-700"
            >
              {t.footer.privacy}
            </a>
            ).
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => handleSelectView('settings')}
              className="hover:text-slate-800 transition-colors cursor-pointer"
            >
              {locale === 'fr' ? 'Configuration' : 'Configuration'}
            </button>
            <button
              type="button"
              onClick={() => handleSelectView('breakdown')}
              className="hover:text-slate-800 transition-colors cursor-pointer"
            >
              {t.footer.accountingProof}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="hover:text-slate-800 transition-colors cursor-pointer"
            >
              {t.footer.downloadCsv}
            </button>
          </div>
        </div>
      </footer>

      <ConfirmReplaceModal
        open={pendingReplaceAction !== null}
        title={
          pendingReplaceAction?.type === 'reset'
            ? t.app.confirmResetTitle
            : t.app.confirmPresetTitle
        }
        description={
          pendingReplaceAction?.type === 'preset'
            ? interpolate(t.app.confirmPresetBody, {
                preset:
                  PRESET_SCENARIOS.find((p) => p.id === pendingReplaceAction.presetId)?.label[
                    locale
                  ] ?? '',
              })
            : t.app.confirmResetBody
        }
        warningDetail={t.app.confirmPresetWarning}
        cancelLabel={t.app.confirmCancel}
        confirmLabel={
          pendingReplaceAction?.type === 'reset'
            ? t.app.confirmResetBtn
            : t.app.confirmReplaceBtn
        }
        onCancel={() => setPendingReplaceAction(null)}
        onConfirm={handleConfirmReplaceAction}
      />
    </div>
  );

  if (mapsEnabled) {
    return (
      <APIProvider
        key={effectiveMaps.apiKey}
        apiKey={effectiveMaps.apiKey}
        language="en"
        region="CA"
      >
        {appContent}
      </APIProvider>
    );
  }

  return appContent;
}

export default function App() {
  return (
    <ErrorBoundary>
      <LocaleProvider>
        <ClearBasisApp />
      </LocaleProvider>
    </ErrorBoundary>
  );
}
