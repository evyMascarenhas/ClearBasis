import { useEffect, useMemo, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { RotateCcw } from 'lucide-react';
import { AmortizationView } from './components/AmortizationView';
import { BreakEvenSidebar } from './components/BreakEvenSidebar';
import { CalculatorForm } from './components/CalculatorForm';
import { CostBreakdownView } from './components/CostBreakdownView';
import { Header } from './components/Header';
import { MarketCompsView } from './components/MarketCompsView';
import { ScenariosView } from './components/ScenariosView';
import {
  ActiveView,
  CalculatorInputs,
  MarketCompsReport,
  PropertyProfile,
} from './types/calculator';
import {
  calculateBreakEvenMetrics,
  DEFAULT_INPUTS,
  formatCurrency,
  generateAmortizationCsv,
  generateCsvReport,
  PRESET_SCENARIOS,
} from './utils/calculations';

const GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';
const MAPS_ENABLED = GOOGLE_MAPS_API_KEY.length > 0;

const STORAGE_KEY = 'clearbasis_home_breakeven_v1';
const PROFILE_STORAGE_KEY = 'clearbasis_property_profile_v1';

const DEFAULT_PROPERTY_PROFILE: PropertyProfile = {
  address: '',
  propertyType: 'Single Family',
  bedrooms: 3,
  bathrooms: 2,
  sqft: 1950,
  manualRealisticPrice: null,
};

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

export default function App() {
  const [inputs, setInputs] = useState<CalculatorInputs>(loadInitialInputs);
  const [propertyProfile, setPropertyProfile] = useState<PropertyProfile>(loadInitialProfile);
  const [marketReport, setMarketReport] = useState<MarketCompsReport | null>(null);
  const [isLoadingMarket, setIsLoadingMarket] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [activeView, setActiveView] = useState<ActiveView>('calculator');
  const [activePresetId, setActivePresetId] = useState<string | null>('suburban');
  const [customSimulatedPrice, setCustomSimulatedPrice] = useState<number | null>(null);

  const metrics = useMemo(() => calculateBreakEvenMetrics(inputs), [inputs]);

  useEffect(() => {
    const onQuotaExceeded = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuotaExceeded);
  }, []);

  // Persist inputs locally so work isn't lost on refresh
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
    setInputs(preset.inputs);
  };

  const handleReset = () => {
    setActivePresetId('suburban');
    setCustomSimulatedPrice(null);
    setInputs(DEFAULT_INPUTS);
  };

  const handleExportCsv = () => {
    const csv = generateCsvReport(inputs, metrics);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `clearbasis-breakeven-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleExportAmortizationCsv = () => {
    const csv = generateAmortizationCsv(inputs, metrics);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `clearbasis-amortization-${new Date().toISOString().slice(0, 10)}.csv`;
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
      setMarketError('Please enter a street address, neighborhood, or ZIP code.');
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
        throw new Error(
          payload.error || 'Could not retrieve comparable market data for this address.'
        );
      }

      setMarketReport(payload as MarketCompsReport);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to complete the market comparison request. Please try again.';
      setMarketError(msg);
    } finally {
      setIsLoadingMarket(false);
    }
  };

  const handleSelectView = (view: ActiveView) => {
    setActiveView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const appContent = (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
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
                  Home Sale Break-Even Calculator
                </h1>
                <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                  Enter your purchase price, mortgage terms, payments made, capital upgrades, and
                  ownership expenses to find the exact sale price where you walk away without a loss.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Example property presets"
                  className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-200/70 rounded-lg"
                >
                  {PRESET_SCENARIOS.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => handleSelectPreset(preset.id)}
                      title={preset.summary}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        activePresetId === preset.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={handleReset}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset
                </button>
              </div>
            </div>

            {/* Key Summary Strip across full width on desktop */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 bg-white border border-slate-200 rounded-xl px-6 py-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-100">
              <div className="pt-1 sm:pt-0 sm:pr-4">
                <div className="text-xs text-slate-500">Total Cash Invested</div>
                <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(metrics.totalCashInvestedFull)}
                </div>
                <div className="text-xs text-slate-400 tabular-nums">
                  Down, closing, P&amp;I, upgrades{inputs.includeCarryingCosts ? ', carrying' : ''}
                </div>
              </div>

              <div className="pt-1 sm:pt-0 sm:px-4">
                <div className="text-xs text-slate-500">Remaining Payoff</div>
                <div className="mt-1 text-lg font-mono font-semibold text-slate-900 tabular-nums">
                  {formatCurrency(metrics.remainingBalance)}
                </div>
                <div className="text-xs text-slate-400 tabular-nums">
                  {formatCurrency(metrics.totalPrincipalPaid)} principal paid down
                </div>
              </div>

              <div className="pt-2 sm:pt-0 sm:px-4">
                <div className="text-xs text-slate-500">Accumulated Interest</div>
                <div className="mt-1 text-lg font-mono font-semibold text-teal-800 tabular-nums">
                  {formatCurrency(metrics.totalInterestPaid)}
                </div>
                <div className="text-xs text-slate-400 tabular-nums">
                  {metrics.interestShareOfPIPercent.toFixed(1)}% of mortgage payments made
                </div>
              </div>

              <div className="pt-2 sm:pt-0 sm:pl-4">
                <div className="text-xs text-slate-500">
                  {inputs.targetProfitMarginPercent > 0 ? 'Target Net Profit' : 'Selling Costs at Break-Even'}
                </div>
                <div
                  className={`mt-1 text-lg font-mono font-semibold tabular-nums ${
                    inputs.targetProfitMarginPercent > 0 ? 'text-emerald-700' : 'text-slate-900'
                  }`}
                >
                  {inputs.targetProfitMarginPercent > 0
                    ? `+${formatCurrency(metrics.targetProfitDollar)}`
                    : formatCurrency(metrics.fullBreakEvenDetails.totalSellingCosts)}
                </div>
                <div className="text-xs text-slate-400 tabular-nums">
                  {inputs.targetProfitMarginPercent > 0
                    ? `${inputs.targetProfitMarginPercent.toFixed(1)}% margin on total investment`
                    : `${metrics.totalSellingPercent.toFixed(2)}% + ${formatCurrency(inputs.fixedSellingCosts)} fixed`}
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
            ClearBasis · Estimates are for financial planning only and do not constitute tax or
            legal advice. Address autocomplete powered by Google Maps Platform (
            <a
              href="https://maps.google.com/help/terms_maps/?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-slate-700"
            >
              Terms
            </a>
            {' · '}
            <a
              href="https://policies.google.com/privacy?utm_campaign=gmp_mcp_codeassist_v1_aistudio"
              target="_blank"
              rel="noopener noreferrer"
              className="underline hover:text-slate-700"
            >
              Privacy
            </a>
            ).
          </span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => handleSelectView('breakdown')}
              className="hover:text-slate-800 transition-colors cursor-pointer"
            >
              Accounting Proof
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="hover:text-slate-800 transition-colors cursor-pointer"
            >
              Download CSV
            </button>
          </div>
        </div>
      </footer>
    </div>
  );

  if (MAPS_ENABLED) {
    return (
      <APIProvider apiKey={GOOGLE_MAPS_API_KEY} language="en" region="US">
        {appContent}
      </APIProvider>
    );
  }

  return appContent;
}
