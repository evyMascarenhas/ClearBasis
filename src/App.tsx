import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { APIProvider } from '@vis.gl/react-google-maps';
import { FileUp, RotateCcw } from 'lucide-react';
import { AmortizationView } from './components/AmortizationView';
import { BreakEvenSidebar } from './components/BreakEvenSidebar';
import { CalculatorForm } from './components/CalculatorForm';
import { CostBreakdownView } from './components/CostBreakdownView';
import { DocumentsView } from './components/DocumentsView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { MarketCompsView } from './components/MarketCompsView';
import { ScenariosView } from './components/ScenariosView';
import {
  auth,
  deleteParsedDocumentRecord,
  deleteWorkspaceSnapshot,
  ensureUserAccount,
  listParsedDocuments,
  listSavedWorkspaces,
  markParsedDocumentApplied,
  saveParsedDocumentRecord,
  saveWorkspaceSnapshot,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import { LocaleProvider, useLocale } from './i18n/LocaleContext';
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
} from './types/calculator';
import {
  calculateBreakEvenMetrics,
  DEFAULT_INPUTS,
  formatCurrency,
  formatPercent,
  generateAmortizationCsv,
  generateCsvReport,
  PRESET_SCENARIOS,
} from './utils/calculations';

const GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';
const MAPS_ENABLED = GOOGLE_MAPS_API_KEY.length > 0;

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

  const metrics = useMemo(() => calculateBreakEvenMetrics(inputs), [inputs]);
  const fmt = (val: number, sign = false) => formatCurrency(val, sign, locale);
  const fmtPct = (val: number, dec = 1, sign = false) => formatPercent(val, dec, sign, locale);

  // Firebase auth subscription
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  // Load user's saved workspaces & parsed document summaries when authenticated
  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      setSavedWorkspaces([]);
      setSavedDocuments([]);
      setCloudError(null);
      return;
    }

    let cancelled = false;
    setIsLoadingCloud(true);
    setCloudError(null);

    (async () => {
      try {
        await ensureUserAccount(user.uid, locale);
        const [workspaces, documents] = await Promise.all([
          listSavedWorkspaces(user.uid),
          listParsedDocuments(user.uid),
        ]);
        if (!cancelled) {
          setSavedWorkspaces(workspaces);
          setSavedDocuments(documents);
        }
      } catch (err: unknown) {
        console.error('Failed to load cloud vault:', err);
        if (!cancelled) {
          setCloudError(t.documents.cloudErrorFallback);
        }
      } finally {
        if (!cancelled) setIsLoadingCloud(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, locale, t.documents.cloudErrorFallback]);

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
    setActivePresetId(null);
    setCustomSimulatedPrice(null);
    setInputs((prev) => ({ ...prev, [key]: value }));
  };

  const handlePatchFields = (patch: Partial<CalculatorInputs>) => {
    setActivePresetId(null);
    setCustomSimulatedPrice(null);
    setInputs((prev) => ({ ...prev, ...patch }));
  };

  const handleSelectPreset = (presetId: string) => {
    const preset = PRESET_SCENARIOS.find((p) => p.id === presetId);
    if (!preset) return;
    setActivePresetId(preset.id);
    setCustomSimulatedPrice(null);
    setInputs(applyPresetLocale(preset, locale));
  };

  const handleReset = () => {
    const defaultPreset = PRESET_SCENARIOS[0];
    setActivePresetId(defaultPreset.id);
    setCustomSimulatedPrice(null);
    setInputs(applyPresetLocale(defaultPreset, locale));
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

    try {
      const response = await fetch('/api/market-comps', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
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

      const payload = (await response.json().catch(() => ({}))) as Partial<MarketCompsReport> & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || t.app.marketGenericError);
      }

      setMarketReport(payload as MarketCompsReport);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t.app.marketRequestFailed;
      setMarketError(msg);
    } finally {
      setIsLoadingMarket(false);
    }
  };

  const handleSelectView = (view: ActiveView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSignIn = async () => {
    setIsSigningIn(true);
    setCloudError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        setCloudError(t.documents.cloudErrorFallback);
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    setCloudError(null);
    try {
      await signOutUser();
    } catch {
      setCloudError(t.documents.cloudErrorFallback);
    }
  };

  const handleSaveWorkspace = async (title: string): Promise<boolean> => {
    if (!user) return false;
    setCloudError(null);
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
      return true;
    } catch {
      setCloudError(t.documents.cloudErrorFallback);
      return false;
    }
  };

  const handleLoadWorkspace = (workspace: WorkspaceSnapshotRecord) => {
    setActivePresetId(null);
    setCustomSimulatedPrice(null);
    setInputs({
      ...DEFAULT_INPUTS,
      ...workspace.inputs,
      improvements: Array.isArray(workspace.inputs?.improvements)
        ? workspace.inputs.improvements
        : [],
    });
    setPropertyProfile({
      ...DEFAULT_PROPERTY_PROFILE,
      ...workspace.propertyProfile,
    });
    handleSelectView('calculator');
  };

  const handleDeleteWorkspace = async (workspaceId: string) => {
    if (!user) return;
    setCloudError(null);
    try {
      await deleteWorkspaceSnapshot(user.uid, workspaceId);
      setSavedWorkspaces((prev) => prev.filter((w) => w.id !== workspaceId));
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

  const handleApplyExtractedData = (
    fields: ExtractedFieldItem[],
    improvements: ExtractedImprovementItem[]
  ) => {
    const inputPatch: Partial<CalculatorInputs> = {};
    const profilePatch: Partial<PropertyProfile> = {};

    for (const field of fields) {
      if (field.fieldKey === 'propertyAddress') {
        if (typeof field.value === 'string' && field.value.trim()) {
          profilePatch.address = field.value.trim();
        }
        continue;
      }

      const num = Number(field.value);
      if (!Number.isFinite(num) || num < 0) continue;

      switch (field.fieldKey) {
        case 'purchasePrice':
          inputPatch.purchasePrice = num;
          break;
        case 'downPaymentDollar':
          inputPatch.downPaymentMode = 'dollar';
          inputPatch.downPaymentValue = num;
          break;
        case 'buyerClosingDollar':
          inputPatch.buyerClosingMode = 'dollar';
          inputPatch.buyerClosingValue = num;
          break;
        case 'interestRate':
          inputPatch.interestRate = num;
          break;
        case 'loanTermYears':
          inputPatch.loanTermYears = Math.max(1, Math.round(num));
          break;
        case 'monthsOwned':
          inputPatch.monthsOwned = Math.round(num);
          break;
        case 'remainingBalance':
          inputPatch.useCustomBalanceOverride = true;
          inputPatch.customRemainingBalance = num;
          break;
        case 'annualPropertyTax':
          inputPatch.propertyTaxMode = 'dollar';
          inputPatch.propertyTaxValue = num;
          break;
        case 'annualInsurance':
          inputPatch.annualInsurance = num;
          break;
        case 'monthlyCondoFees':
          inputPatch.monthlyCondoFees = num;
          break;
        case 'fixedSellingCosts':
          inputPatch.fixedSellingCosts = num;
          break;
        case 'bedrooms':
          profilePatch.bedrooms = num;
          break;
        case 'bathrooms':
          profilePatch.bathrooms = num;
          break;
        case 'sqft':
          profilePatch.sqft = Math.round(num);
          break;
      }
    }

    if (Object.keys(inputPatch).length > 0 || improvements.length > 0) {
      setActivePresetId(null);
      setCustomSimulatedPrice(null);
      setInputs((prev) => {
        const appendedImprovements =
          improvements.length > 0
            ? [
                ...prev.improvements,
                ...improvements.map((imp, idx) => ({
                  id: `doc_imp_${Date.now().toString(36)}_${idx}`,
                  name: imp.name,
                  category: imp.category,
                  cost: imp.cost,
                })),
              ].slice(0, 40)
            : prev.improvements;

        return {
          ...prev,
          ...inputPatch,
          improvements: appendedImprovements,
        };
      });
    }

    if (Object.keys(profilePatch).length > 0) {
      setPropertyProfile((prev) => ({ ...prev, ...profilePatch }));
    }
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
        onSelectView={handleSelectView}
        onExportCsv={handleExportCsv}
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
                      onClick={() => handleSelectPreset(preset.id)}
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
                  onClick={handleReset}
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
                  mapsEnabled={MAPS_ENABLED}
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
            isLoadingCloud={isLoadingCloud}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onSaveWorkspace={handleSaveWorkspace}
            onLoadWorkspace={handleLoadWorkspace}
            onDeleteWorkspace={handleDeleteWorkspace}
            onSaveDocumentSummary={handleSaveDocumentSummary}
            onMarkDocumentApplied={handleMarkDocumentApplied}
            onDeleteDocumentRecord={handleDeleteDocumentRecord}
            onApplyExtractedData={handleApplyExtractedData}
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
            mapsEnabled={MAPS_ENABLED}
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
    </div>
  );

  if (MAPS_ENABLED) {
    return (
      <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="en" region="CA">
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
