import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
  Unlink,
} from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';
import { interpolate } from '../i18n/translations';
import {
  ActiveView,
  BreakEvenMetrics,
  CalculatorInputs,
  ImprovementCategory,
  YnabAccountItem,
  YnabBudgetSummary,
  YnabCategoryItem,
  YnabCategoryMappingMap,
  YnabMappedFieldPreview,
  YnabMappedImprovementPreview,
  YnabPreviewFieldKey,
  YnabSyncPreviewResult,
  YnabTargetKey,
} from '../types/calculator';
import { formatCurrency, formatPercent } from '../utils/calculations';

const MAPPINGS_STORAGE_KEY = 'clearbasis_ynab_mappings_v1';

type DatePreset = 'last12m' | 'ytd' | 'last24m' | 'last5y' | 'custom';

interface StoredBudgetPreferences {
  mappings: YnabCategoryMappingMap;
  selectedMortgageAccountId: string;
  includeMortgageMonths: boolean;
  improvementMode: 'by_category' | 'by_transaction';
  minImprovementAmount: number;
}

const TARGET_OPTIONS: YnabTargetKey[] = [
  'ignore',
  'annualPropertyTax',
  'annualInsurance',
  'monthlyCondoFees',
  'monthlyMaintenance',
  'monthlyOtherCarrying',
  'mortgagePayment',
  'extraMonthlyPrincipal',
  'lumpSumPrincipal',
  'buyerClosingDollar',
  'fixedSellingCosts',
  'improvement',
];

const IMPROVEMENT_CATEGORY_OPTIONS: ImprovementCategory[] = [
  'kitchen_bath',
  'roof_exterior',
  'systems_mechanical',
  'flooring_interior',
  'addition_structural',
  'landscaping_outdoor',
  'other',
];

function computePresetDates(preset: Exclude<DatePreset, 'custom'>): { since: string; until: string } {
  const now = new Date();
  const until = now.toISOString().slice(0, 10);
  const start = new Date(now);
  if (preset === 'ytd') {
    start.setMonth(0, 1);
  } else if (preset === 'last12m') {
    start.setFullYear(start.getFullYear() - 1);
  } else if (preset === 'last24m') {
    start.setFullYear(start.getFullYear() - 2);
  } else {
    start.setFullYear(start.getFullYear() - 5);
  }
  return { since: start.toISOString().slice(0, 10), until };
}

function loadStoredPrefs(budgetId: string): StoredBudgetPreferences | null {
  try {
    const raw = window.localStorage.getItem(MAPPINGS_STORAGE_KEY);
    if (!raw) return null;
    const all = JSON.parse(raw) as Record<string, StoredBudgetPreferences>;
    return all[budgetId] ?? null;
  } catch {
    return null;
  }
}

function saveStoredPrefs(budgetId: string, prefs: StoredBudgetPreferences): void {
  try {
    const raw = window.localStorage.getItem(MAPPINGS_STORAGE_KEY);
    const all = raw ? (JSON.parse(raw) as Record<string, StoredBudgetPreferences>) : {};
    all[budgetId] = prefs;
    window.localStorage.setItem(MAPPINGS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore restricted storage environments
  }
}

function suggestCategoryMapping(
  cat: YnabCategoryItem
): { target: YnabTargetKey; improvementCategory?: ImprovementCategory } | null {
  const text = `${cat.groupName} ${cat.name}`.toLowerCase();

  if (/property tax|municipal tax|school tax|taxe[s]?\s*(municipale|scolaire|fonci[èe]re)/.test(text)) {
    return { target: 'annualPropertyTax' };
  }
  if (/home\s*insur|house\s*insur|property\s*insur|assurance\s*(habitation|maison|propri[ée]t[ée]|condo)/.test(text)) {
    return { target: 'annualInsurance' };
  }
  if (/condo\s*fee|strata|hoa|frais\s*de\s*condo|copropri[ée]t[ée]/.test(text)) {
    return { target: 'monthlyCondoFees' };
  }
  if (/extra\s*(mortgage|principal)|capital\s*suppl[ée]mentaire/.test(text)) {
    return { target: 'extraMonthlyPrincipal' };
  }
  if (/lump\s*sum|prepayment|remboursement\s*forfaitaire/.test(text)) {
    return { target: 'lumpSumPrincipal' };
  }
  if (/mortgage|hypoth[èe]que/.test(text)) {
    return { target: 'mortgagePayment' };
  }
  if (/closing\s*cost|notary|notaire|welcome\s*tax|taxe\s*de\s*bienvenue|mutation|land\s*transfer/.test(text)) {
    return { target: 'buyerClosingDollar' };
  }
  if (/staging|selling\s*cost|frais\s*de\s*vente/.test(text)) {
    return { target: 'fixedSellingCosts' };
  }
  if (/renovat|r[ée]novat|remodel|home\s*improv|am[ée]lioration|travaux|kitchen|cuisine|roof|toiture|deck|terrasse|basement|sous-sol/.test(text)) {
    let improvementCategory: ImprovementCategory = 'other';
    if (/kitchen|bath|cuisine|salle de bain/.test(text)) improvementCategory = 'kitchen_bath';
    else if (/roof|toit|window|fen[êe]tre|siding/.test(text)) improvementCategory = 'roof_exterior';
    else if (/hvac|heat|plumb|electr|thermopompe/.test(text)) improvementCategory = 'systems_mechanical';
    else if (/floor|paint|plancher|peinture/.test(text)) improvementCategory = 'flooring_interior';
    else if (/basement|sous-sol|addition|garage/.test(text)) improvementCategory = 'addition_structural';
    else if (/deck|patio|fence|landscap|terrasse|cl[ôo]ture/.test(text)) improvementCategory = 'landscaping_outdoor';
    return { target: 'improvement', improvementCategory };
  }
  if (/home\s*maint|house\s*maint|repairs|entretien|r[ée]paration/.test(text)) {
    return { target: 'monthlyMaintenance' };
  }
  if (/hydro|electric|water|sewer|natural\s*gas|utilit|[ée]lectricit[ée]|chauffage|d[ée]neigement|snow/.test(text)) {
    return { target: 'monthlyOtherCarrying' };
  }
  return null;
}

interface YnabConnectorViewProps {
  inputs: CalculatorInputs;
  metrics: BreakEvenMetrics;
  ynabSessionToken: string | null;
  onSetYnabSessionToken: (token: string | null) => void;
  onApplyYnabData: (params: {
    fields: YnabMappedFieldPreview[];
    improvements: YnabMappedImprovementPreview[];
    replaceExistingImprovements: boolean;
  }) => void;
  onNavigateView: (view: ActiveView) => void;
}

export function YnabConnectorView({
  inputs,
  metrics,
  ynabSessionToken,
  onSetYnabSessionToken,
  onApplyYnabData,
  onNavigateView,
}: YnabConnectorViewProps) {
  const { locale, t } = useLocale();
  const fmt = (val: number, sign = false) => formatCurrency(val, sign, locale);

  // Server OAuth config status
  const [statusLoading, setStatusLoading] = useState(true);
  const [oauthConfigured, setOauthConfigured] = useState(true);
  const [redirectUri, setRedirectUri] = useState('');
  const [copiedUri, setCopiedUri] = useState(false);

  // Connection & error states
  const [isConnecting, setIsConnecting] = useState(false);
  const [activePollToken, setActivePollToken] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Budgets, categories & accounts
  const [budgets, setBudgets] = useState<YnabBudgetSummary[]>([]);
  const [isLoadingBudgets, setIsLoadingBudgets] = useState(false);
  const [selectedBudgetId, setSelectedBudgetId] = useState<string>('');
  const [categories, setCategories] = useState<YnabCategoryItem[]>([]);
  const [accounts, setAccounts] = useState<YnabAccountItem[]>([]);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  // Mapping & sync configuration
  const [mappings, setMappings] = useState<YnabCategoryMappingMap>({});
  const [selectedMortgageAccountId, setSelectedMortgageAccountId] = useState<string>('');
  const [includeMortgageMonths, setIncludeMortgageMonths] = useState<boolean>(false);
  const [improvementMode, setImprovementMode] = useState<'by_category' | 'by_transaction'>('by_category');
  const [minImprovementAmount, setMinImprovementAmount] = useState<number>(100);

  const initialDates = useMemo(() => computePresetDates('last12m'), []);
  const [datePreset, setDatePreset] = useState<DatePreset>('last12m');
  const [sinceDate, setSinceDate] = useState<string>(initialDates.since);
  const [untilDate, setUntilDate] = useState<string>(initialDates.until);

  // Table filter controls
  const [categorySearch, setCategorySearch] = useState('');
  const [showMappedOnly, setShowMappedOnly] = useState(false);
  const [showHiddenCategories, setShowHiddenCategories] = useState(false);

  // Preview & selection state
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [preview, setPreview] = useState<YnabSyncPreviewResult | null>(null);
  const [selectedFields, setSelectedFields] = useState<Record<string, boolean>>({});
  const [selectedImprovements, setSelectedImprovements] = useState<Record<string, boolean>>({});
  const [replaceExistingImprovements, setReplaceExistingImprovements] = useState(false);
  const [appliedBanner, setAppliedBanner] = useState<{ fields: number; upgrades: number } | null>(null);

  // Check OAuth configuration & session validity on mount or token change
  useEffect(() => {
    let cancelled = false;
    setStatusLoading(true);

    (async () => {
      try {
        const headers: Record<string, string> = {};
        if (ynabSessionToken) {
          headers.Authorization = `Bearer ${ynabSessionToken}`;
        }
        const resp = await fetch('/api/ynab/status', { headers });
        const data = (await resp.json().catch(() => ({}))) as {
          configured?: boolean;
          connected?: boolean;
          redirectUri?: string;
        };
        if (cancelled) return;
        setOauthConfigured(Boolean(data.configured));
        setRedirectUri(data.redirectUri || `${window.location.origin}/auth/ynab/callback`);
        if (ynabSessionToken && !data.connected) {
          onSetYnabSessionToken(null);
        }
      } catch {
        if (!cancelled) {
          setRedirectUri(`${window.location.origin}/auth/ynab/callback`);
        }
      } finally {
        if (!cancelled) setStatusLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [ynabSessionToken, onSetYnabSessionToken]);

  // Listen for OAuth popup completion via postMessage AND BroadcastChannel (COOP-resilient)
  useEffect(() => {
    const applyAuthPayload = (payload: {
      type?: string;
      sessionToken?: string;
      error?: string;
    } | null) => {
      if (!payload || typeof payload !== 'object') return;
      if (payload.type === 'YNAB_OAUTH_SUCCESS' && typeof payload.sessionToken === 'string') {
        setIsConnecting(false);
        setActivePollToken(null);
        setErrorMsg(null);
        onSetYnabSessionToken(payload.sessionToken);
      } else if (payload.type === 'YNAB_OAUTH_ERROR') {
        setIsConnecting(false);
        setActivePollToken(null);
        setErrorMsg(payload.error || t.ynab.popupBlockedError);
      }
    };

    const handleMessage = (event: MessageEvent) => {
      const origin = event.origin;
      const isTrustedOrigin =
        origin === window.location.origin ||
        origin.endsWith('.run.app') ||
        origin.includes('localhost');
      if (!isTrustedOrigin) return;
      applyAuthPayload(
        event.data as { type?: string; sessionToken?: string; error?: string } | null
      );
    };

    window.addEventListener('message', handleMessage);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel('clearbasis_ynab_oauth');
        channel.onmessage = (evt: MessageEvent) => {
          applyAuthPayload(
            evt.data as { type?: string; sessionToken?: string; error?: string } | null
          );
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener('message', handleMessage);
      if (channel) {
        try {
          channel.close();
        } catch {
          // ignore
        }
      }
    };
  }, [onSetYnabSessionToken, t.ynab.popupBlockedError]);

  // Server-side one-time poll fallback when COOP severs window.opener & storage partitioning isolates BroadcastChannel
  useEffect(() => {
    if (!activePollToken || ynabSessionToken) return;
    let cancelled = false;
    const startedAt = Date.now();
    const MAX_POLL_MS = 3 * 60 * 1000;

    const pollOnce = async () => {
      if (cancelled) return;
      if (Date.now() - startedAt > MAX_POLL_MS) {
        setIsConnecting(false);
        setActivePollToken(null);
        return;
      }
      try {
        const resp = await fetch(
          `/api/ynab/auth/poll?token=${encodeURIComponent(activePollToken)}`
        );
        if (cancelled) return;
        const data = (await resp.json().catch(() => ({}))) as {
          status?: 'pending' | 'success' | 'error';
          sessionToken?: string;
          error?: string;
        };
        if (data.status === 'success' && typeof data.sessionToken === 'string') {
          setIsConnecting(false);
          setActivePollToken(null);
          setErrorMsg(null);
          onSetYnabSessionToken(data.sessionToken);
        } else if (data.status === 'error') {
          setIsConnecting(false);
          setActivePollToken(null);
          setErrorMsg(data.error || t.ynab.popupBlockedError);
        }
      } catch {
        // Retry on next tick
      }
    };

    const intervalId = window.setInterval(() => {
      void pollOnce();
    }, 1200);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [activePollToken, ynabSessionToken, onSetYnabSessionToken, t.ynab.popupBlockedError]);

  // Fetch budgets once connected
  const fetchBudgets = useCallback(async () => {
    if (!ynabSessionToken) return;
    setIsLoadingBudgets(true);
    setErrorMsg(null);
    try {
      const resp = await fetch(`/api/ynab/budgets?locale=${locale}`, {
        headers: { Authorization: `Bearer ${ynabSessionToken}` },
      });
      const refreshed = resp.headers.get('X-Ynab-Session-Token');
      if (refreshed) onSetYnabSessionToken(refreshed);
      const data = (await resp.json().catch(() => ({}))) as {
        budgets?: YnabBudgetSummary[];
        error?: string;
      };
      if (resp.status === 401) {
        onSetYnabSessionToken(null);
        setErrorMsg(data.error || null);
        return;
      }
      if (!resp.ok) {
        throw new Error(data.error || 'Failed to load budgets');
      }
      const list = data.budgets ?? [];
      setBudgets(list);
      if (list.length > 0 && !list.some((b) => b.id === selectedBudgetId)) {
        setSelectedBudgetId(list[0].id);
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to load YNAB budgets');
    } finally {
      setIsLoadingBudgets(false);
    }
  }, [ynabSessionToken, locale, onSetYnabSessionToken, selectedBudgetId]);

  useEffect(() => {
    if (ynabSessionToken) {
      void fetchBudgets();
    } else {
      setBudgets([]);
      setSelectedBudgetId('');
      setCategories([]);
      setAccounts([]);
      setPreview(null);
    }
  }, [ynabSessionToken, fetchBudgets]);

  // Fetch categories & accounts when budget changes
  const fetchBudgetDetails = useCallback(
    async (budgetId: string) => {
      if (!ynabSessionToken || !budgetId) return;
      setIsLoadingDetails(true);
      setErrorMsg(null);
      setPreview(null);
      setAppliedBanner(null);

      try {
        const resp = await fetch(
          `/api/ynab/budgets/${encodeURIComponent(budgetId)}/details?locale=${locale}`,
          {
            headers: { Authorization: `Bearer ${ynabSessionToken}` },
          }
        );
        const refreshed = resp.headers.get('X-Ynab-Session-Token');
        if (refreshed) onSetYnabSessionToken(refreshed);
        const data = (await resp.json().catch(() => ({}))) as {
          categories?: YnabCategoryItem[];
          accounts?: YnabAccountItem[];
          error?: string;
        };
        if (resp.status === 401) {
          onSetYnabSessionToken(null);
          setErrorMsg(data.error || null);
          return;
        }
        if (!resp.ok) {
          throw new Error(data.error || 'Failed to load budget categories');
        }

        const loadedCats = data.categories ?? [];
        const loadedAccs = data.accounts ?? [];
        setCategories(loadedCats);
        setAccounts(loadedAccs);

        // Restore stored mapping preferences for this budget, or seed smart suggestions on first visit
        const stored = loadStoredPrefs(budgetId);
        if (stored) {
          setMappings(stored.mappings || {});
          setSelectedMortgageAccountId(stored.selectedMortgageAccountId || '');
          setIncludeMortgageMonths(Boolean(stored.includeMortgageMonths));
          setImprovementMode(stored.improvementMode === 'by_transaction' ? 'by_transaction' : 'by_category');
          setMinImprovementAmount(Number(stored.minImprovementAmount) || 100);
        } else {
          const initialMap: YnabCategoryMappingMap = {};
          for (const cat of loadedCats) {
            if (cat.hidden) continue;
            const suggested = suggestCategoryMapping(cat);
            if (suggested) {
              initialMap[cat.id] = suggested;
            }
          }
          setMappings(initialMap);
          const mortgageAcc = loadedAccs.find(
            (a) => !a.closed && (a.type === 'mortgage' || /mortgage|hypoth/i.test(a.name))
          );
          setSelectedMortgageAccountId(mortgageAcc?.id ?? '');
          setIncludeMortgageMonths(false);
          setImprovementMode('by_category');
          setMinImprovementAmount(100);
        }
      } catch (err: unknown) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to load YNAB categories');
      } finally {
        setIsLoadingDetails(false);
      }
    },
    [ynabSessionToken, locale, onSetYnabSessionToken]
  );

  useEffect(() => {
    if (selectedBudgetId && ynabSessionToken) {
      void fetchBudgetDetails(selectedBudgetId);
    }
  }, [selectedBudgetId, ynabSessionToken, fetchBudgetDetails]);

  // Persist non-sensitive mapping preferences whenever updated
  useEffect(() => {
    if (!selectedBudgetId || categories.length === 0) return;
    saveStoredPrefs(selectedBudgetId, {
      mappings,
      selectedMortgageAccountId,
      includeMortgageMonths,
      improvementMode,
      minImprovementAmount,
    });
  }, [
    selectedBudgetId,
    categories.length,
    mappings,
    selectedMortgageAccountId,
    includeMortgageMonths,
    improvementMode,
    minImprovementAmount,
  ]);

  const handleConnectYnab = async () => {
    setErrorMsg(null);
    setIsConnecting(true);

    try {
      const resp = await fetch(`/api/ynab/auth/url?locale=${locale}`);
      const data = (await resp.json().catch(() => ({}))) as {
        url?: string;
        pollToken?: string;
        error?: string;
      };
      if (!resp.ok || !data.url) {
        throw new Error(data.error || t.ynab.notConfiguredBody);
      }

      if (data.pollToken) {
        setActivePollToken(data.pollToken);
      }

      const popup = window.open(data.url, 'ynab_oauth_popup', 'width=600,height=720');
      if (!popup) {
        setIsConnecting(false);
        setActivePollToken(null);
        setErrorMsg(t.ynab.popupBlockedError);
        return;
      }
    } catch (err: unknown) {
      setIsConnecting(false);
      setActivePollToken(null);
      setErrorMsg(err instanceof Error ? err.message : t.ynab.notConfiguredBody);
    }
  };

  const handleDisconnectYnab = async () => {
    if (ynabSessionToken) {
      try {
        await fetch('/api/ynab/disconnect', {
          method: 'POST',
          headers: { Authorization: `Bearer ${ynabSessionToken}` },
        });
      } catch {
        // Clear local state regardless
      }
    }
    onSetYnabSessionToken(null);
    setPreview(null);
    setAppliedBanner(null);
  };

  const handleCopyRedirectUri = async () => {
    if (!redirectUri) return;
    try {
      await navigator.clipboard.writeText(redirectUri);
      setCopiedUri(true);
      window.setTimeout(() => setCopiedUri(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleSelectDatePreset = (preset: DatePreset) => {
    setDatePreset(preset);
    if (preset !== 'custom') {
      const range = computePresetDates(preset);
      setSinceDate(range.since);
      setUntilDate(range.until);
    }
  };

  const handleUpdateMappingTarget = (categoryId: string, target: YnabTargetKey) => {
    setMappings((prev) => {
      if (target === 'ignore') {
        const next = { ...prev };
        delete next[categoryId];
        return next;
      }
      const existing = prev[categoryId];
      return {
        ...prev,
        [categoryId]: {
          target,
          improvementCategory:
            target === 'improvement' ? existing?.improvementCategory || 'other' : undefined,
        },
      };
    });
  };

  const handleUpdateImprovementCategory = (
    categoryId: string,
    improvementCategory: ImprovementCategory
  ) => {
    setMappings((prev) => ({
      ...prev,
      [categoryId]: {
        target: 'improvement',
        improvementCategory,
      },
    }));
  };

  const handleAutoSuggest = () => {
    setMappings((prev) => {
      const next = { ...prev };
      for (const cat of categories) {
        if (cat.hidden) continue;
        if (next[cat.id] && next[cat.id].target !== 'ignore') continue;
        const suggested = suggestCategoryMapping(cat);
        if (suggested) {
          next[cat.id] = suggested;
        }
      }
      return next;
    });
  };

  const handleClearMappings = () => {
    setMappings({});
    setPreview(null);
    setAppliedBanner(null);
  };

  const mappedCount = useMemo(
    () => Object.values(mappings).filter((m) => m.target !== 'ignore').length,
    [mappings]
  );

  const visibleCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    return categories.filter((cat) => {
      if (!showHiddenCategories && cat.hidden) return false;
      const isMapped = Boolean(mappings[cat.id] && mappings[cat.id].target !== 'ignore');
      if (showMappedOnly && !isMapped) return false;
      if (q) {
        return (
          cat.name.toLowerCase().includes(q) || cat.groupName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [categories, showHiddenCategories, showMappedOnly, mappings, categorySearch]);

  const sortedAccounts = useMemo(() => {
    const score = (a: YnabAccountItem) => {
      if (a.type === 'mortgage') return 0;
      if (a.type === 'otherDebt' || a.type === 'personalLoan' || a.type === 'lineOfCredit') return 1;
      if (/mortgage|hypoth|loan|pr[êe]t/i.test(a.name)) return 2;
      return 3;
    };
    return [...accounts]
      .filter((a) => !a.closed)
      .sort((a, b) => score(a) - score(b) || a.name.localeCompare(b.name));
  }, [accounts]);

  const handleGeneratePreview = async () => {
    if (!ynabSessionToken || !selectedBudgetId) return;
    setIsPreviewing(true);
    setErrorMsg(null);
    setAppliedBanner(null);

    const budgetObj = budgets.find((b) => b.id === selectedBudgetId);

    try {
      const resp = await fetch(
        `/api/ynab/budgets/${encodeURIComponent(selectedBudgetId)}/preview`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${ynabSessionToken}`,
          },
          body: JSON.stringify({
            locale,
            budgetName: budgetObj?.name || 'YNAB Budget',
            sinceDate,
            untilDate,
            mappings,
            selectedMortgageAccountId: selectedMortgageAccountId || null,
            improvementMode,
            minImprovementAmount,
            includeMortgageMonths,
          }),
        }
      );

      const refreshed = resp.headers.get('X-Ynab-Session-Token');
      if (refreshed) onSetYnabSessionToken(refreshed);

      const data = (await resp.json().catch(() => ({}))) as Partial<YnabSyncPreviewResult> & {
        error?: string;
      };

      if (resp.status === 401) {
        onSetYnabSessionToken(null);
        setErrorMsg(data.error || null);
        return;
      }

      if (!resp.ok) {
        throw new Error(data.error || 'Preview failed');
      }

      const result = data as YnabSyncPreviewResult;
      setPreview(result);

      const nextFields: Record<string, boolean> = {};
      for (const f of result.mappedFields) {
        nextFields[f.fieldKey] = true;
      }
      setSelectedFields(nextFields);

      const nextImps: Record<string, boolean> = {};
      for (const imp of result.mappedImprovements) {
        nextImps[imp.id] = true;
      }
      setSelectedImprovements(nextImps);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to calculate preview from YNAB');
    } finally {
      setIsPreviewing(false);
    }
  };

  const formatCurrentFieldValue = (fieldKey: YnabPreviewFieldKey): string => {
    switch (fieldKey) {
      case 'annualPropertyTax':
        return fmt(metrics.annualPropertyTax);
      case 'annualInsurance':
        return fmt(inputs.annualInsurance);
      case 'monthlyCondoFees':
        return `${fmt(inputs.monthlyCondoFees)} ${t.form.perMonth}`;
      case 'monthlyMaintenance':
        return `${fmt(metrics.annualMaintenance / 12)} ${t.form.perMonth}`;
      case 'monthlyOtherCarrying':
        return `${fmt(inputs.monthlyOtherCarrying)} ${t.form.perMonth}`;
      case 'monthsOwned':
        return `${inputs.monthsOwned} ${t.form.moShort}`;
      case 'extraMonthlyPrincipal':
        return `${fmt(inputs.extraMonthlyPrincipal)} ${t.form.perMonth}`;
      case 'lumpSumPrincipal':
        return fmt(inputs.lumpSumPrincipal);
      case 'buyerClosingDollar':
        return fmt(metrics.buyerClosingDollar);
      case 'fixedSellingCosts':
        return fmt(inputs.fixedSellingCosts);
      case 'remainingBalance':
        return fmt(metrics.remainingBalance);
      case 'interestRate':
        return formatPercent(inputs.interestRate, 2, false, locale);
    }
  };

  const formatYnabFieldValue = (item: YnabMappedFieldPreview): string => {
    switch (item.fieldKey) {
      case 'interestRate':
        return formatPercent(item.value, 2, false, locale);
      case 'monthsOwned':
        return `${item.value} ${t.form.moShort}`;
      case 'monthlyCondoFees':
      case 'monthlyMaintenance':
      case 'monthlyOtherCarrying':
      case 'extraMonthlyPrincipal':
        return `${fmt(item.value)} ${t.form.perMonth}`;
      default:
        return fmt(item.value);
    }
  };

  const selectedFieldItems = useMemo(
    () => (preview?.mappedFields ?? []).filter((f) => selectedFields[f.fieldKey]),
    [preview, selectedFields]
  );

  const selectedImprovementItems = useMemo(
    () => (preview?.mappedImprovements ?? []).filter((imp) => selectedImprovements[imp.id]),
    [preview, selectedImprovements]
  );

  const totalSelectedCount = selectedFieldItems.length + selectedImprovementItems.length;

  const handleToggleAllPreview = (checked: boolean) => {
    if (!preview) return;
    const fMap: Record<string, boolean> = {};
    for (const f of preview.mappedFields) fMap[f.fieldKey] = checked;
    const iMap: Record<string, boolean> = {};
    for (const imp of preview.mappedImprovements) iMap[imp.id] = checked;
    setSelectedFields(fMap);
    setSelectedImprovements(iMap);
  };

  const handleApplySelected = () => {
    if (totalSelectedCount === 0) return;
    onApplyYnabData({
      fields: selectedFieldItems,
      improvements: selectedImprovementItems,
      replaceExistingImprovements,
    });
    setAppliedBanner({
      fields: selectedFieldItems.length,
      upgrades: selectedImprovementItems.length,
    });
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="max-w-3xl">
          <button
            type="button"
            onClick={() => onNavigateView('calculator')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 hover:text-teal-950 mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            {t.ynab.backToCalc}
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {t.ynab.title}
          </h1>
          <p className="text-sm text-slate-600 mt-1 leading-relaxed">{t.ynab.subtitle}</p>
        </div>

        {ynabSessionToken && (
          <div className="flex items-center gap-3 shrink-0">
            <span className="text-xs font-medium text-emerald-800">{t.ynab.connectedStatus}</span>
            <button
              type="button"
              onClick={() => void handleDisconnectYnab()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 hover:text-rose-700 bg-white border border-slate-200 hover:border-rose-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
              {t.ynab.disconnectBtn}
            </button>
          </div>
        )}
      </div>

      {/* Inline Error Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3 text-sm text-rose-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-700" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Disconnected State: Connect Card + Setup Instructions */}
      {!ynabSessionToken && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{t.ynab.connectTitle}</h2>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">{t.ynab.connectBody}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void handleConnectYnab()}
                disabled={isConnecting || statusLoading || !oauthConfigured}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                {isConnecting ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Link2 className="w-4 h-4" aria-hidden="true" />
                )}
                {isConnecting ? t.ynab.connectingBtn : t.ynab.connectBtn}
              </button>

              {isConnecting && (
                <button
                  type="button"
                  onClick={() => {
                    setIsConnecting(false);
                    setActivePollToken(null);
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 underline cursor-pointer"
                >
                  {t.app.confirmCancel}
                </button>
              )}

              {!statusLoading && !oauthConfigured && (
                <span className="text-xs font-medium text-amber-800">
                  {t.ynab.notConfiguredTitle}
                </span>
              )}
            </div>

            <p className="text-xs text-slate-500 pt-3 border-t border-slate-100 leading-relaxed">
              {t.ynab.readOnlyNote}
            </p>
          </section>

          <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">{t.ynab.setupStepsTitle}</h3>
              <a
                href="https://app.ynab.com/settings/developer"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-teal-800 hover:text-teal-950 underline whitespace-nowrap"
              >
                YNAB Developer
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            </div>

            <ol className="space-y-2 text-xs text-slate-600 list-decimal pl-4 leading-relaxed">
              <li>{t.ynab.setupStep1}</li>
              <li>{t.ynab.setupStep2}</li>
              <li>{t.ynab.setupStep3}</li>
            </ol>

            {redirectUri && (
              <div className="pt-3 border-t border-slate-100 space-y-1.5">
                <label className="block text-xs font-medium text-slate-700">
                  {t.ynab.redirectUriLabel}
                </label>
                <div className="flex items-center gap-2">
                  <code className="flex-1 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-2 text-slate-800 overflow-x-auto whitespace-nowrap">
                    {redirectUri}
                  </code>
                  <button
                    type="button"
                    onClick={() => void handleCopyRedirectUri()}
                    className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {copiedUri ? (
                      <Check className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {copiedUri ? t.ynab.copiedUriBtn : t.ynab.copyUriBtn}
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Connected Workspace */}
      {ynabSessionToken && (
        <div className="space-y-6">
          {/* Step 1: Budget, Date Window & Optional Mortgage Account */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-end">
              {/* Budget Selector */}
              <div className="md:col-span-5">
                <label
                  htmlFor="ynab-budget-select"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  {t.ynab.budgetLabel}
                </label>
                <div className="flex items-center gap-2">
                  <select
                    id="ynab-budget-select"
                    value={selectedBudgetId}
                    onChange={(e) => setSelectedBudgetId(e.target.value)}
                    disabled={isLoadingBudgets || budgets.length === 0}
                    className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
                  >
                    {budgets.length === 0 && (
                      <option value="">
                        {isLoadingBudgets ? t.ynab.loadingBudgets : t.ynab.noBudgetsFound}
                      </option>
                    )}
                    {budgets.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.currencyCode})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void fetchBudgets()}
                    disabled={isLoadingBudgets}
                    title={t.ynab.refreshBtn}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 hover:text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${isLoadingBudgets ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    {t.ynab.refreshBtn}
                  </button>
                </div>
              </div>

              {/* Date Range Segmented Presets */}
              <div className="md:col-span-7">
                <div className="text-xs font-semibold text-slate-700 mb-1.5">
                  {t.ynab.dateRangeLabel}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        ['last12m', t.ynab.rangeLast12m],
                        ['ytd', t.ynab.rangeYtd],
                        ['last24m', t.ynab.rangeLast24m],
                        ['last5y', t.ynab.rangeAllTime],
                        ['custom', t.ynab.rangeCustom],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => handleSelectDatePreset(id)}
                        className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                          datePreset === id
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-2 text-xs text-slate-600">
                    <label className="inline-flex items-center gap-1.5">
                      <span>{t.ynab.sinceLabel}</span>
                      <input
                        type="date"
                        value={sinceDate}
                        onChange={(e) => {
                          setDatePreset('custom');
                          setSinceDate(e.target.value);
                        }}
                        className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </label>
                    <label className="inline-flex items-center gap-1.5">
                      <span>{t.ynab.untilLabel}</span>
                      <input
                        type="date"
                        value={untilDate}
                        onChange={(e) => {
                          setDatePreset('custom');
                          setUntilDate(e.target.value);
                        }}
                        className="rounded-lg border border-slate-200 px-2 py-1.5 text-xs font-mono tabular-nums text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Optional Mortgage Tracking Account & Months Owned Toggle */}
            <div className="pt-4 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
              <div className="lg:col-span-6">
                <label
                  htmlFor="ynab-mortgage-account"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {t.ynab.mortgageAccountLabel}
                </label>
                <select
                  id="ynab-mortgage-account"
                  value={selectedMortgageAccountId}
                  onChange={(e) => setSelectedMortgageAccountId(e.target.value)}
                  disabled={isLoadingDetails}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  <option value="">{t.ynab.mortgageAccountNone}</option>
                  {sortedAccounts.map((acc) => (
                    <option key={acc.id} value={acc.id}>
                      {acc.name} — {fmt(Math.abs(acc.balance))}
                      {acc.debtInterestRate !== null
                        ? ` (${formatPercent(acc.debtInterestRate, 2, false, locale)})`
                        : ''}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-slate-500 mt-1">{t.ynab.mortgageAccountHint}</p>
              </div>

              <div className="lg:col-span-6">
                <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeMortgageMonths}
                    onChange={(e) => setIncludeMortgageMonths(e.target.checked)}
                    className="mt-0.5 rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                  />
                  <span className="leading-relaxed">{t.ynab.includeMortgageMonthsLabel}</span>
                </label>
              </div>
            </div>
          </section>

          {/* Step 2: Category Mapping Matrix */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-6 border-b border-slate-200 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">{t.ynab.mappingHeading}</h2>
                <p className="text-xs text-slate-600 mt-1">{t.ynab.mappingSubtitle}</p>
                <div className="text-xs text-slate-500 mt-1.5 font-mono tabular-nums">
                  {interpolate(t.ynab.mappedCountSummary, {
                    count: mappedCount,
                    total: categories.filter((c) => !c.hidden || showHiddenCategories).length,
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleAutoSuggest}
                  disabled={categories.length === 0}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  {t.ynab.autoSuggestBtn}
                </button>
                <button
                  type="button"
                  onClick={handleClearMappings}
                  disabled={mappedCount === 0}
                  className="px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 hover:border-slate-300 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  {t.ynab.clearMappingsBtn}
                </button>
              </div>
            </div>

            {/* Filter Toolbar */}
            <div className="px-6 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={categorySearch}
                  onChange={(e) => setCategorySearch(e.target.value)}
                  placeholder={t.ynab.searchCategoriesPlaceholder}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>

              <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showMappedOnly}
                    onChange={(e) => setShowMappedOnly(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                  />
                  <span>{t.ynab.showMappedOnly}</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showHiddenCategories}
                    onChange={(e) => setShowHiddenCategories(e.target.checked)}
                    className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                  />
                  <span>{t.ynab.showHiddenCategories}</span>
                </label>
              </div>
            </div>

            {/* Category Table */}
            {isLoadingDetails ? (
              <div className="p-8 space-y-3">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="h-9 bg-slate-100 rounded-md animate-pulse" />
                ))}
              </div>
            ) : visibleCategories.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                {t.ynab.noCategoriesMatch}
              </div>
            ) : (
              <div className="max-h-[420px] overflow-y-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 z-10 bg-white border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <tr>
                      <th className="py-2.5 pl-6 pr-3">{t.ynab.colCategoryGroup}</th>
                      <th className="py-2.5 px-3">{t.ynab.colYnabCategory}</th>
                      <th className="py-2.5 px-3 text-right">{t.ynab.colCurrentActivity}</th>
                      <th className="py-2.5 px-3">{t.ynab.colMapsTo}</th>
                      <th className="py-2.5 pl-3 pr-6">{t.ynab.colUpgradeType}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {visibleCategories.map((cat) => {
                      const entry = mappings[cat.id];
                      const currentTarget: YnabTargetKey = entry?.target ?? 'ignore';
                      const isMapped = currentTarget !== 'ignore';
                      return (
                        <tr
                          key={cat.id}
                          className={
                            isMapped
                              ? 'bg-teal-50/40 hover:bg-teal-50/70 transition-colors'
                              : 'hover:bg-slate-50 transition-colors'
                          }
                        >
                          <td className="py-2.5 pl-6 pr-3 text-slate-500 whitespace-nowrap">
                            {cat.groupName}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-slate-900">
                            {cat.name}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                            {fmt(cat.activity)}
                          </td>
                          <td className="py-2.5 px-3">
                            <select
                              aria-label={`${cat.name} — ${t.ynab.colMapsTo}`}
                              value={currentTarget}
                              onChange={(e) =>
                                handleUpdateMappingTarget(cat.id, e.target.value as YnabTargetKey)
                              }
                              className={`w-full min-w-[220px] rounded-lg border px-2.5 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-teal-700 ${
                                isMapped
                                  ? 'border-teal-300 bg-white text-slate-900 font-medium'
                                  : 'border-slate-200 bg-white text-slate-600'
                              }`}
                            >
                              {TARGET_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {t.ynab.targets[opt]}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 pl-3 pr-6">
                            {currentTarget === 'improvement' ? (
                              <select
                                aria-label={`${cat.name} — ${t.ynab.colUpgradeType}`}
                                value={entry?.improvementCategory || 'other'}
                                onChange={(e) =>
                                  handleUpdateImprovementCategory(
                                    cat.id,
                                    e.target.value as ImprovementCategory
                                  )
                                }
                                className="w-full min-w-[160px] rounded-lg border border-teal-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700"
                              >
                                {IMPROVEMENT_CATEGORY_OPTIONS.map((impOpt) => (
                                  <option key={impOpt} value={impOpt}>
                                    {t.categories[impOpt]}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* Footer Action Bar: Renovation Mode + Calculate Preview */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-medium text-slate-700">{t.ynab.improvementModeLabel}</span>
                <div className="inline-flex items-center p-0.5 bg-slate-200/70 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setImprovementMode('by_category')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      improvementMode === 'by_category'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.ynab.modeByCategory}
                  </button>
                  <button
                    type="button"
                    onClick={() => setImprovementMode('by_transaction')}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                      improvementMode === 'by_transaction'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.ynab.modeByTransaction}
                  </button>
                </div>

                {improvementMode === 'by_transaction' && (
                  <label className="inline-flex items-center gap-1.5 text-slate-600">
                    <span>{t.ynab.minAmountLabel}</span>
                    <input
                      type="number"
                      min={0}
                      max={100000}
                      step={50}
                      value={minImprovementAmount}
                      onChange={(e) => setMinImprovementAmount(Math.max(0, Number(e.target.value) || 0))}
                      className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-mono tabular-nums text-slate-900"
                    />
                  </label>
                )}
              </div>

              <button
                type="button"
                onClick={() => void handleGeneratePreview()}
                disabled={
                  isPreviewing ||
                  isLoadingDetails ||
                  (mappedCount === 0 && !selectedMortgageAccountId)
                }
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
              >
                {isPreviewing ? (
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                ) : (
                  <RefreshCw className="w-4 h-4" aria-hidden="true" />
                )}
                {isPreviewing ? t.ynab.previewingBtn : t.ynab.previewBtn}
              </button>
            </div>
          </section>

          {/* Step 3: Live Sync Preview & Apply */}
          {preview && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-4 border-b border-slate-200">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">{t.ynab.previewHeading}</h2>
                  <p className="text-xs text-slate-600 mt-1">{t.ynab.previewSubtitle}</p>
                  <div className="flex flex-wrap items-center gap-2 mt-2 text-xs text-slate-500 font-mono tabular-nums">
                    <span>{preview.budgetName}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {preview.sinceDate} → {preview.untilDate}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {interpolate(t.ynab.windowMonthsLabel, { months: preview.windowMonths })}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {interpolate(t.ynab.transactionsScanned, {
                        count: preview.totalTransactionsScanned,
                      })}
                    </span>
                  </div>
                </div>

                {(preview.mappedFields.length > 0 || preview.mappedImprovements.length > 0) && (
                  <div className="flex items-center gap-3 text-xs shrink-0">
                    <button
                      type="button"
                      onClick={() => handleToggleAllPreview(true)}
                      className="text-teal-800 hover:underline font-medium cursor-pointer"
                    >
                      {t.ynab.selectAll}
                    </button>
                    <span className="text-slate-300" aria-hidden="true">
                      /
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleAllPreview(false)}
                      className="text-slate-600 hover:underline font-medium cursor-pointer"
                    >
                      {t.ynab.deselectAll}
                    </button>
                  </div>
                )}
              </div>

              {/* Applied Confirmation Banner */}
              {appliedBanner && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3">
                  <div className="flex items-start gap-2.5 text-sm text-emerald-900">
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <div className="font-semibold">{t.ynab.appliedTitle}</div>
                      <div className="text-xs text-emerald-800 mt-0.5">
                        {interpolate(t.ynab.appliedBody, {
                          fields: appliedBanner.fields,
                          upgrades: appliedBanner.upgrades,
                        })}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateView('calculator')}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.ynab.goToCalculatorBtn}
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              {/* Mortgage Payments Summary Strip */}
              {preview.mortgageSummary && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800">
                      {t.ynab.mortgageSummaryTitle}
                    </span>
                    <span className="text-slate-500">
                      {preview.mortgageSummary.categoryNames.join(', ')}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 divide-y sm:divide-y-0 sm:divide-x divide-slate-200">
                    <div className="pt-1 sm:pt-0">
                      <div className="text-xs text-slate-500">{t.ynab.mortgageTotalPaid}</div>
                      <div className="text-base font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                        {fmt(preview.mortgageSummary.totalPaid)}
                      </div>
                    </div>
                    <div className="pt-2 sm:pt-0 sm:pl-4">
                      <div className="text-xs text-slate-500">{t.ynab.mortgageAvgMonthly}</div>
                      <div className="text-base font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                        {fmt(preview.mortgageSummary.averageMonthly)} {t.form.perMonth}
                      </div>
                    </div>
                    <div className="pt-2 sm:pt-0 sm:pl-4">
                      <div className="text-xs text-slate-500">{t.ynab.mortgageDistinctMonths}</div>
                      <div className="text-base font-mono font-semibold text-slate-900 tabular-nums mt-0.5">
                        {preview.mortgageSummary.distinctMonths} {t.form.moShort}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Empty preview notice */}
              {preview.mappedFields.length === 0 && preview.mappedImprovements.length === 0 ? (
                <p className="text-sm text-slate-500 py-4">{t.ynab.noPreviewMatches}</p>
              ) : (
                <div className="space-y-6">
                  {/* Mapped Scalar Expense & Mortgage Fields */}
                  {preview.mappedFields.length > 0 && (
                    <div className="space-y-2.5">
                      <h3 className="text-sm font-semibold text-slate-900">
                        {interpolate(t.ynab.fieldsPreviewHeading, {
                          count: preview.mappedFields.length,
                        })}
                      </h3>
                      <div className="overflow-x-auto border border-slate-200 rounded-lg">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                            <tr>
                              <th className="py-2.5 pl-3 pr-2 w-8" />
                              <th className="py-2.5 px-3">{t.ynab.colField}</th>
                              <th className="py-2.5 px-3 text-right">{t.ynab.colCurrentValue}</th>
                              <th className="py-2.5 px-3 text-right">{t.ynab.colYnabValue}</th>
                              <th className="py-2.5 pl-3 pr-4">{t.ynab.colDetails}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {preview.mappedFields.map((item) => {
                              const checked = Boolean(selectedFields[item.fieldKey]);
                              return (
                                <tr
                                  key={item.fieldKey}
                                  className="hover:bg-slate-50 transition-colors"
                                >
                                  <td className="py-2.5 pl-3 pr-2">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) =>
                                        setSelectedFields((prev) => ({
                                          ...prev,
                                          [item.fieldKey]: e.target.checked,
                                        }))
                                      }
                                      aria-label={t.ynab.previewFieldLabels[item.fieldKey]}
                                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                    />
                                  </td>
                                  <td className="py-2.5 px-3 font-medium text-slate-900">
                                    <div>{t.ynab.previewFieldLabels[item.fieldKey]}</div>
                                    <div className="text-[11px] text-slate-500 font-normal mt-0.5">
                                      {item.categoryNames.join(', ')}
                                    </div>
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500 whitespace-nowrap">
                                    {formatCurrentFieldValue(item.fieldKey)}
                                  </td>
                                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-teal-800 whitespace-nowrap">
                                    {formatYnabFieldValue(item)}
                                  </td>
                                  <td className="py-2.5 pl-3 pr-4 text-slate-600">
                                    <span>{item.note}</span>
                                    {item.annualized && (
                                      <span className="ml-1.5 text-amber-800 font-medium">
                                        · {t.ynab.annualizedTag}
                                      </span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Mapped Improvements */}
                  {preview.mappedImprovements.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">
                            {interpolate(t.ynab.improvementsPreviewHeading, {
                              count: preview.mappedImprovements.length,
                            })}
                          </h3>
                          <p className="text-xs text-slate-500">
                            {t.ynab.improvementsModeReplaceNote}
                          </p>
                        </div>

                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={replaceExistingImprovements}
                            onChange={(e) => setReplaceExistingImprovements(e.target.checked)}
                            className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                          />
                          <span>{t.ynab.replaceExistingImprovements}</span>
                        </label>
                      </div>

                      <div className="overflow-x-auto border border-slate-200 rounded-lg">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-semibold">
                            <tr>
                              <th className="py-2.5 pl-3 pr-2 w-8" />
                              <th className="py-2.5 px-3">{t.ynab.colUpgrade}</th>
                              <th className="py-2.5 px-3">{t.ynab.colUpgradeType}</th>
                              <th className="py-2.5 px-3">{t.ynab.colSourceCat}</th>
                              <th className="py-2.5 pl-3 pr-4 text-right">{t.ynab.colCost}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {preview.mappedImprovements.map((imp) => {
                              const checked = Boolean(selectedImprovements[imp.id]);
                              return (
                                <tr key={imp.id} className="hover:bg-slate-50 transition-colors">
                                  <td className="py-2.5 pl-3 pr-2">
                                    <input
                                      type="checkbox"
                                      checked={checked}
                                      onChange={(e) =>
                                        setSelectedImprovements((prev) => ({
                                          ...prev,
                                          [imp.id]: e.target.checked,
                                        }))
                                      }
                                      aria-label={imp.name}
                                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                                    />
                                  </td>
                                  <td className="py-2.5 px-3 font-medium text-slate-900">
                                    {imp.name}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-600">
                                    {t.categories[imp.category]}
                                  </td>
                                  <td className="py-2.5 px-3 text-slate-500 font-mono tabular-nums">
                                    {imp.sourceCategoryName} · {imp.dateLabel}
                                  </td>
                                  <td className="py-2.5 pl-3 pr-4 text-right font-mono tabular-nums font-semibold text-teal-800 whitespace-nowrap">
                                    {fmt(imp.cost)}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}

                  {/* Apply Button */}
                  <div className="flex items-center justify-end pt-2">
                    <button
                      type="button"
                      onClick={handleApplySelected}
                      disabled={totalSelectedCount === 0}
                      className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Check className="w-4 h-4" aria-hidden="true" />
                      {interpolate(t.ynab.applySelectedBtn, { count: totalSelectedCount })}
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
