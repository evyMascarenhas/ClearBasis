import { useEffect, useRef, useState } from 'react';
import { type User } from 'firebase/auth';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Copy,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  LogIn,
  LogOut,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
  Zap,
} from 'lucide-react';
import { useLocale } from '../i18n/LocaleContext';
import { interpolate } from '../i18n/translations';
import type { DocumentExtractionTemplate } from '../../shared/domain/extractionTemplate';
import {
  ActiveView,
  BreakEvenMetrics,
  CalculatorInputs,
  DocumentParseResult,
  ExtractedFieldItem,
  ExtractedFieldKey,
  ExtractedImprovementItem,
  FieldApplyMode,
  ImprovementCategory,
  ParsedDocumentRecord,
  PropertyProfile,
  WorkspaceSnapshotRecord,
} from '../types/calculator';
import {
  formatCurrency,
  formatPercent,
  isAdditiveFieldKey,
  resolveDocumentFieldValues,
} from '../utils/calculations';
import { createClientLog } from '../utils/clientLogger';

const docsLog = createClientLog('Documents');

interface DocumentsViewProps {
  inputs: CalculatorInputs;
  metrics: BreakEvenMetrics;
  propertyProfile: PropertyProfile;
  user: User | null;
  authReady: boolean;
  isSigningIn: boolean;
  cloudError: string | null;
  savedWorkspaces: WorkspaceSnapshotRecord[];
  savedDocuments: ParsedDocumentRecord[];
  savedExtractionTemplates: DocumentExtractionTemplate[];
  isLoadingCloud: boolean;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveWorkspace: (title: string) => Promise<boolean>;
  onLoadWorkspace: (workspace: WorkspaceSnapshotRecord) => void;
  onDeleteWorkspace: (workspaceId: string) => Promise<void>;
  onSaveDocumentSummary: (
    result: DocumentParseResult,
    appliedFieldCount: number,
    appliedImprovementCount: number,
    status: 'pending_review' | 'applied'
  ) => Promise<ParsedDocumentRecord | null>;
  onMarkDocumentApplied: (
    docId: string,
    appliedFieldCount: number,
    appliedImprovementCount: number
  ) => Promise<void>;
  onDeleteDocumentRecord: (docId: string) => Promise<void>;
  onSaveExtractionTemplate: (
    template: DocumentExtractionTemplate
  ) => Promise<DocumentExtractionTemplate | null>;
  onIncrementTemplateHit: (templateId: string) => Promise<void>;
  onDeleteExtractionTemplate: (templateId: string) => Promise<boolean>;
  onApplyExtractedData: (
    fields: ExtractedFieldItem[],
    improvements: ExtractedImprovementItem[]
  ) => void;
  onNavigateView: (view: ActiveView) => void;
  aiRequestHeaders?: Record<string, string>;
}

const MAX_FILES = 5;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const IMPROVEMENT_CATEGORIES: ImprovementCategory[] = [
  'kitchen_bath',
  'roof_exterior',
  'systems_mechanical',
  'flooring_interior',
  'addition_structural',
  'landscaping_outdoor',
  'other',
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function getFileIcon(fileName: string) {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.csv') || lower.endsWith('.txt')) {
    return <FileSpreadsheet className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />;
  }
  if (
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.png') ||
    lower.endsWith('.webp')
  ) {
    return <ImageIcon className="w-4 h-4 text-sky-700 shrink-0" aria-hidden="true" />;
  }
  return <FileText className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />;
}

export function DocumentsView({
  inputs,
  metrics,
  propertyProfile,
  user,
  authReady,
  isSigningIn,
  cloudError,
  savedWorkspaces,
  savedDocuments,
  savedExtractionTemplates,
  isLoadingCloud,
  onSignIn,
  onSignOut,
  onSaveWorkspace,
  onLoadWorkspace,
  onDeleteWorkspace,
  onSaveDocumentSummary,
  onMarkDocumentApplied,
  onDeleteDocumentRecord,
  onSaveExtractionTemplate,
  onIncrementTemplateHit,
  onDeleteExtractionTemplate,
  onApplyExtractedData,
  onNavigateView,
  aiRequestHeaders,
}: DocumentsViewProps) {
  const { locale, t } = useLocale();
  const isFr = locale === 'fr';
  const fmt = (val: number, sign = false) => formatCurrency(val, sign, locale);
  const fmtPct = (val: number, dec = 2) => formatPercent(val, dec, false, locale);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [stagedFiles, setStagedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isParsing, setIsParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [autoSaveCloud, setAutoSaveCloud] = useState(true);

  // Tiered local template extraction controls & saved patterns
  const [forceAi, setForceAi] = useState(false);
  const [learnTemplates, setLearnTemplates] = useState(true);
  const [serverTemplates, setServerTemplates] = useState<DocumentExtractionTemplate[]>([]);
  const [showTemplatesPanel, setShowTemplatesPanel] = useState(false);
  const [loadingTemplates, setLoadingTemplates] = useState(false);
  const [deletingTemplateId, setDeletingTemplateId] = useState<string | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [diagnosticLines, setDiagnosticLines] = useState<string[]>([]);
  const [showDebugLog, setShowDebugLog] = useState(false);
  const [copiedLog, setCopiedLog] = useState(false);

  // When signed in, show user's private Firestore DB learned templates + built-ins.
  // When signed out, show local server store fallback + built-ins.
  const displayedTemplates: DocumentExtractionTemplate[] = user
    ? [
        ...savedExtractionTemplates,
        ...serverTemplates.filter((tpl) => tpl.source === 'builtin'),
      ]
    : serverTemplates;

  // Active Review-and-Apply preview state
  const [parseResult, setParseResult] = useState<DocumentParseResult | null>(null);
  const [activeCloudDocId, setActiveCloudDocId] = useState<string | null>(null);
  const [selectedFieldIndices, setSelectedFieldIndices] = useState<Set<number>>(new Set());
  const [fieldApplyModes, setFieldApplyModes] = useState<Record<number, FieldApplyMode>>({});
  const [selectedImprovementIds, setSelectedImprovementIds] = useState<Set<string>>(new Set());
  const [improvementCategoryOverrides, setImprovementCategoryOverrides] = useState<
    Record<string, ImprovementCategory>
  >({});
  const [appliedFeedback, setAppliedFeedback] = useState<{
    fields: number;
    upgrades: number;
  } | null>(null);
  const [isSavingSummary, setIsSavingSummary] = useState(false);

  // Cloud workspace snapshot form
  const [workspaceTitle, setWorkspaceTitle] = useState('');
  const [isSavingWorkspace, setIsSavingWorkspace] = useState(false);
  const [workspaceSavedMsg, setWorkspaceSavedMsg] = useState(false);

  const loadTemplates = async () => {
    setLoadingTemplates(true);
    setTemplateError(null);
    try {
      const response = await fetch('/api/extraction-templates');
      if (!response.ok) return;
      const data = (await response.json()) as { templates?: DocumentExtractionTemplate[] };
      if (Array.isArray(data.templates)) {
        setServerTemplates(data.templates);
      }
    } catch {
      // Non-fatal: template list is informational
    } finally {
      setLoadingTemplates(false);
    }
  };

  useEffect(() => {
    void loadTemplates();
  }, []);

  const handleDeleteTemplate = async (id: string) => {
    setDeletingTemplateId(id);
    setTemplateError(null);
    try {
      if (user) {
        const deleted = await onDeleteExtractionTemplate(id);
        if (!deleted) {
          setTemplateError(
            isFr
              ? 'Impossible de supprimer ce modèle dans Firestore.'
              : 'Unable to delete this template from Firestore.'
          );
        }
        return;
      }

      const response = await fetch(
        `/api/extraction-templates/${encodeURIComponent(id)}?locale=${encodeURIComponent(locale)}`,
        { method: 'DELETE' }
      );
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      if (!response.ok) {
        setTemplateError(
          data.error ||
            (isFr ? 'Impossible de supprimer ce modèle.' : 'Unable to delete this template.')
        );
        return;
      }
      setServerTemplates((prev) => prev.filter((tpl) => tpl.id !== id));
    } catch {
      setTemplateError(
        isFr ? 'Erreur réseau lors de la suppression.' : 'Network error while deleting template.'
      );
    } finally {
      setDeletingTemplateId(null);
    }
  };

  useEffect(() => {
    if (!workspaceTitle && propertyProfile.address.trim()) {
      setWorkspaceTitle(propertyProfile.address.trim().slice(0, 100));
    }
  }, [propertyProfile.address, workspaceTitle]);

  const formatCurrentFieldValue = (key: ExtractedFieldKey): string => {
    switch (key) {
      case 'purchasePrice':
        return fmt(inputs.purchasePrice);
      case 'downPaymentDollar':
        return fmt(metrics.downPaymentDollar);
      case 'buyerClosingDollar':
        return fmt(metrics.buyerClosingDollar);
      case 'interestRate':
        return fmtPct(inputs.interestRate, 2);
      case 'loanTermYears':
        return `${inputs.loanTermYears} ${t.form.yearsSuffix}`;
      case 'monthsOwned':
        return `${inputs.monthsOwned} ${t.form.monthsSuffix}`;
      case 'remainingBalance':
        return fmt(metrics.remainingBalance);
      case 'annualPropertyTax':
        return fmt(metrics.annualPropertyTax);
      case 'annualInsurance':
        return fmt(inputs.annualInsurance);
      case 'monthlyCondoFees':
        return fmt(inputs.monthlyCondoFees);
      case 'fixedSellingCosts':
        return fmt(inputs.fixedSellingCosts);
      case 'propertyAddress':
        return propertyProfile.address.trim() || t.documents.notSet;
      case 'bedrooms':
        return String(propertyProfile.bedrooms);
      case 'bathrooms':
        return String(propertyProfile.bathrooms);
      case 'sqft':
        return `${Math.round(propertyProfile.sqft).toLocaleString(locale === 'fr' ? 'fr-CA' : 'en-CA')} ${t.market.sfShort}`;
    }
  };

  const formatExtractedFieldValue = (item: ExtractedFieldItem): string => {
    if (item.fieldKey === 'propertyAddress') {
      return String(item.value);
    }
    const num = Number(item.value);
    switch (item.fieldKey) {
      case 'interestRate':
        return fmtPct(num, 2);
      case 'loanTermYears':
        return `${num} ${t.form.yearsSuffix}`;
      case 'monthsOwned':
        return `${num} ${t.form.monthsSuffix}`;
      case 'bedrooms':
      case 'bathrooms':
        return String(num);
      case 'sqft':
        return `${Math.round(num).toLocaleString(locale === 'fr' ? 'fr-CA' : 'en-CA')} ${t.market.sfShort}`;
      default:
        return fmt(num);
    }
  };

  const stageIncomingFiles = (fileList: FileList | File[]) => {
    setParseError(null);
    const incoming = Array.from(fileList);
    const next = [...stagedFiles];

    for (const file of incoming) {
      if (next.length >= MAX_FILES) {
        setParseError(t.documents.maxFilesError);
        break;
      }
      if (file.size > MAX_FILE_BYTES) {
        setParseError(interpolate(t.documents.fileTooLargeError, { name: file.name }));
        continue;
      }
      const alreadyExists = next.some(
        (existing) => existing.name === file.name && existing.size === file.size
      );
      if (!alreadyExists) {
        next.push(file);
      }
    }

    setStagedFiles(next);
  };

  const handleRemoveStagedFile = (index: number) => {
    setStagedFiles((prev) => prev.filter((_, i) => i !== index));
    setParseError(null);
  };

  const hydratePreview = (result: DocumentParseResult, cloudDocId: string | null) => {
    setParseResult(result);
    setActiveCloudDocId(cloudDocId);
    setSelectedFieldIndices(new Set(result.extractedFields.map((_, idx) => idx)));

    // Default the first row of an additive field to 'replace' and subsequent rows
    // for the same field in the same batch (e.g., municipal + school tax) to 'add'.
    const seenAdditive = new Set<ExtractedFieldKey>();
    const initialModes: Record<number, FieldApplyMode> = {};
    result.extractedFields.forEach((field, idx) => {
      if (isAdditiveFieldKey(field.fieldKey)) {
        if (field.applyMode === 'add' || seenAdditive.has(field.fieldKey)) {
          initialModes[idx] = 'add';
        } else {
          initialModes[idx] = 'replace';
        }
        seenAdditive.add(field.fieldKey);
      }
    });
    setFieldApplyModes(initialModes);

    setSelectedImprovementIds(new Set(result.extractedImprovements.map((i) => i.id)));
    const catMap: Record<string, ImprovementCategory> = {};
    for (const imp of result.extractedImprovements) {
      catMap[imp.id] = imp.category;
    }
    setImprovementCategoryOverrides(catMap);
    setAppliedFeedback(null);
  };

  const handleAnalyze = async () => {
    if (stagedFiles.length === 0 || isParsing) return;
    setIsParsing(true);
    setParseError(null);
    setAppliedFeedback(null);

    try {
      const formData = new FormData();
      formData.append('locale', locale);
      formData.append('forceAi', String(forceAi));
      formData.append('learnTemplates', String(learnTemplates));
      if (user) {
        formData.append('userTemplates', JSON.stringify(savedExtractionTemplates));
      }
      for (const file of stagedFiles) {
        formData.append('files', file);
      }

      const response = await fetch('/api/parse-documents', {
        method: 'POST',
        headers: aiRequestHeaders,
        body: formData,
      });

      const payload = (await response.json().catch(() => ({}))) as Partial<DocumentParseResult> & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || t.documents.parseFailedError);
      }

      const result: DocumentParseResult = {
        summary: payload.summary ?? '',
        fileNames: Array.isArray(payload.fileNames) ? payload.fileNames : stagedFiles.map((f) => f.name),
        extractedFields: Array.isArray(payload.extractedFields) ? payload.extractedFields : [],
        extractedImprovements: Array.isArray(payload.extractedImprovements)
          ? payload.extractedImprovements
          : [],
        warnings: Array.isArray(payload.warnings) ? payload.warnings : [],
        parsedAt: payload.parsedAt ?? new Date().toISOString(),
        extractionSummary: payload.extractionSummary,
      };

      // Clear raw File references from browser state right after parsing (parse-and-discard)
      setStagedFiles([]);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }

      let savedId: string | null = null;
      if (user && autoSaveCloud) {
        const saved = await onSaveDocumentSummary(result, 0, 0, 'pending_review');
        savedId = saved?.id ?? null;
      }

      hydratePreview(result, savedId);

      const clientTrace: string[] = [
        `[Client] signedIn=${Boolean(user)} sentFirestoreTemplates=${
          user ? savedExtractionTemplates.length : 0
        } serverTemplatesCached=${serverTemplates.length} forceAi=${forceAi} learnTemplates=${learnTemplates}`,
        ...(result.extractionSummary?.diagnostics ?? []),
      ];

      // Persist newly compiled templates & hit telemetry to Firestore DB when signed in
      if (user && result.extractionSummary) {
        const compiled = result.extractionSummary.compiledTemplates ?? [];
        for (const tpl of compiled) {
          const persisted = await onSaveExtractionTemplate(tpl);
          if (persisted) {
            clientTrace.push(
              `[Firestore] saved template id=${persisted.id} name="${persisted.name}" rules=${persisted.rules.length}`
            );
          } else {
            clientTrace.push(
              `[Firestore] FAILED to save template id=${tpl.id} (check Firestore rules deployed for users/{uid}/extractionTemplates and browser console)`
            );
          }
        }

        const userTemplateIds = new Set(savedExtractionTemplates.map((t) => t.id));
        let hitBuiltin = false;
        for (const audit of result.extractionSummary.files) {
          if (audit.method === 'template' && audit.templateId) {
            if (userTemplateIds.has(audit.templateId)) {
              clientTrace.push(`[Firestore] incremented hitCount for template id=${audit.templateId}`);
              void onIncrementTemplateHit(audit.templateId);
            } else {
              hitBuiltin = true;
            }
          }
        }
        if (hitBuiltin) {
          void loadTemplates();
        }
      } else if (
        result.extractionSummary?.method === 'template' ||
        result.extractionSummary?.method === 'hybrid' ||
        (result.extractionSummary?.learnedTemplates.length ?? 0) > 0
      ) {
        void loadTemplates();
      }

      setDiagnosticLines(clientTrace);
      setCopiedLog(false);
      docsLog.info('parse.complete', {
        method: result.extractionSummary?.method ?? 'unknown',
        provider: result.extractionSummary?.provider,
        model: result.extractionSummary?.model,
        fields: result.extractedFields.length,
        improvements: result.extractedImprovements.length,
        learned: result.extractionSummary?.learnedTemplates.length ?? 0,
        trace: clientTrace,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : t.documents.parseFailedError;
      docsLog.error('parse.failed', { err });
      setParseError(msg);
    } finally {
      setIsParsing(false);
    }
  };

  const toggleField = (index: number) => {
    setSelectedFieldIndices((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  };

  const setFieldApplyMode = (index: number, mode: FieldApplyMode) => {
    setFieldApplyModes((prev) => ({ ...prev, [index]: mode }));
  };

  const toggleImprovement = (id: string) => {
    setSelectedImprovementIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const totalSelectedCount = selectedFieldIndices.size + selectedImprovementIds.size;

  const currentAdditiveValues: Partial<Record<ExtractedFieldKey, number>> = {
    annualPropertyTax: metrics.annualPropertyTax,
    buyerClosingDollar: metrics.buyerClosingDollar,
    annualInsurance: inputs.annualInsurance,
    monthlyCondoFees: inputs.monthlyCondoFees,
    fixedSellingCosts: inputs.fixedSellingCosts,
  };

  const handleApplySelected = async () => {
    if (!parseResult || totalSelectedCount === 0) return;

    const chosenFields = parseResult.extractedFields
      .map((field, idx) => ({ field, idx }))
      .filter(({ idx }) => selectedFieldIndices.has(idx))
      .map(({ field, idx }) => ({
        ...field,
        applyMode: isAdditiveFieldKey(field.fieldKey)
          ? fieldApplyModes[idx] ?? 'replace'
          : 'replace',
      }));

    const chosenImprovements = parseResult.extractedImprovements
      .filter((imp) => selectedImprovementIds.has(imp.id))
      .map((imp) => ({
        ...imp,
        category: improvementCategoryOverrides[imp.id] ?? imp.category,
      }));

    onApplyExtractedData(chosenFields, chosenImprovements);
    setAppliedFeedback({
      fields: chosenFields.length,
      upgrades: chosenImprovements.length,
    });

    if (user && activeCloudDocId) {
      await onMarkDocumentApplied(activeCloudDocId, chosenFields.length, chosenImprovements.length);
    }
  };

  const handleManualSaveSummary = async () => {
    if (!user || !parseResult || activeCloudDocId || isSavingSummary) return;
    setIsSavingSummary(true);
    try {
      const saved = await onSaveDocumentSummary(
        parseResult,
        appliedFeedback?.fields ?? 0,
        appliedFeedback?.upgrades ?? 0,
        appliedFeedback ? 'applied' : 'pending_review'
      );
      if (saved) {
        setActiveCloudDocId(saved.id);
      }
    } finally {
      setIsSavingSummary(false);
    }
  };

  const handleSaveWorkspaceSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || isSavingWorkspace) return;
    const label =
      workspaceTitle.trim() ||
      propertyProfile.address.trim() ||
      `${fmt(inputs.purchasePrice)} (${inputs.monthsOwned} ${t.form.moShort})`;
    setIsSavingWorkspace(true);
    setWorkspaceSavedMsg(false);
    try {
      const ok = await onSaveWorkspace(label);
      if (ok) {
        setWorkspaceSavedMsg(true);
        setTimeout(() => setWorkspaceSavedMsg(false), 3500);
      }
    } finally {
      setIsSavingWorkspace(false);
    }
  };

  const handleOpenSavedExtraction = (rec: ParsedDocumentRecord) => {
    const asResult: DocumentParseResult = {
      summary: rec.documentSummary,
      fileNames: rec.fileNames,
      extractedFields: rec.extractedFields,
      extractedImprovements: rec.extractedImprovements,
      warnings: [],
      parsedAt: rec.createdAtIso,
    };
    hydratePreview(asResult, rec.id);
  };

  const formatShortDate = (iso: string) => {
    try {
      return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-CA' : 'en-CA', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      }).format(new Date(iso));
    } catch {
      return iso.slice(0, 10);
    }
  };

  const confidenceBadgeStyle = (c: 'High' | 'Medium' | 'Low') => {
    if (c === 'High') return 'text-emerald-700 font-medium';
    if (c === 'Low') return 'text-amber-700 font-medium';
    return 'text-slate-600 font-medium';
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-3 border-b border-slate-200">
        <div className="max-w-3xl">
          <button
            type="button"
            onClick={() => onNavigateView('calculator')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800 hover:text-teal-900 mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            {t.documents.backToCalc}
          </button>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            {t.documents.title}
          </h1>
          <p className="text-sm text-slate-600 mt-1 leading-relaxed">{t.documents.subtitle}</p>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Upload Dropzone + Review-and-Apply Preview */}
        <div className="lg:col-span-7 space-y-6">
          {/* Upload Card */}
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            {/* Parse-and-Discard Privacy Callout */}
            <div className="flex items-start gap-3 bg-teal-50/70 border border-teal-200/80 rounded-lg px-4 py-3">
              <ShieldCheck className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" aria-hidden="true" />
              <div className="text-xs text-teal-950 leading-relaxed">
                <span className="font-semibold">{t.documents.privacyTitle}: </span>
                <span className="text-teal-900/90">{t.documents.privacyBody}</span>
              </div>
            </div>

            {/* Drag-and-Drop Zone */}
            <div
              role="button"
              tabIndex={0}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                if (e.dataTransfer.files?.length) {
                  stageIncomingFiles(e.dataTransfer.files);
                }
              }}
              className={`border-2 border-dashed rounded-xl px-6 py-8 text-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 ${
                isDragging
                  ? 'border-teal-600 bg-teal-50/60'
                  : 'border-slate-300 bg-slate-50/60 hover:border-teal-500 hover:bg-slate-50'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.webp,.csv,.txt,application/pdf,image/jpeg,image/png,image/webp,text/csv,text/plain"
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) {
                    stageIncomingFiles(e.target.files);
                  }
                  e.target.value = '';
                }}
              />
              <div className="mx-auto w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center mb-3">
                <Upload className="w-5 h-5 text-teal-700" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-slate-900">{t.documents.dropzoneTitle}</p>
              <p className="text-xs text-slate-500 mt-1">{t.documents.dropzoneHint}</p>
              <span className="inline-flex items-center gap-1.5 mt-4 px-3.5 py-1.5 text-xs font-medium text-teal-800 bg-white border border-slate-300 rounded-lg hover:border-teal-600 transition-colors">
                {t.documents.browseFiles}
              </span>
            </div>

            <div className="text-xs text-slate-500 leading-relaxed">
              <span className="font-medium text-slate-700">{t.documents.supportedTypesLabel} </span>
              {t.documents.supportedExamples}
            </div>

            {/* Staged Files List */}
            {stagedFiles.length > 0 && (
              <div className="border-t border-slate-100 pt-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                    {interpolate(t.documents.stagedHeading, { count: stagedFiles.length })}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setStagedFiles([])}
                    className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {t.documents.clearAll}
                  </button>
                </div>

                <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                  {stagedFiles.map((file, idx) => (
                    <li
                      key={`${file.name}-${file.size}-${idx}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white text-sm"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {getFileIcon(file.name)}
                        <span className="truncate font-medium text-slate-800">{file.name}</span>
                        <span className="text-xs text-slate-400 font-mono shrink-0">
                          {formatBytes(file.size)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveStagedFile(idx)}
                        aria-label={t.documents.removeFileAria}
                        className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                      >
                        <X className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>

                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={learnTemplates}
                      onChange={(e) => setLearnTemplates(e.target.checked)}
                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                    />
                    <span>
                      {isFr
                        ? 'Apprendre les modèles réutilisables (0 jeton IA sur les fichiers similaires)'
                        : 'Auto-learn reusable patterns (0 AI tokens on repeat uploads)'}
                    </span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={forceAi}
                      onChange={(e) => setForceAi(e.target.checked)}
                      className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                    />
                    <span>
                      {isFr
                        ? "Forcer l'extraction par IA (ignorer les modèles locaux enregistrés)"
                        : 'Force AI extraction (bypass saved local templates)'}
                    </span>
                  </label>

                  {user && (
                    <label className="flex items-center gap-2 text-xs text-slate-600 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={autoSaveCloud}
                        onChange={(e) => setAutoSaveCloud(e.target.checked)}
                        className="rounded border-slate-300 text-teal-700 focus:ring-teal-700"
                      />
                      <span>{t.documents.autoSaveToggle}</span>
                    </label>
                  )}
                </div>

                <div className="flex items-center justify-end pt-1">
                  <button
                    type="button"
                    disabled={isParsing}
                    onClick={handleAnalyze}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                  >
                    {isParsing ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        {t.documents.analyzingBtn}
                      </>
                    ) : (
                      <>
                        <FileText className="w-4 h-4" aria-hidden="true" />
                        {t.documents.analyzeBtn}
                      </>
                    )}
                  </button>
                </div>
              </div>
            )}

            {parseError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{parseError}</span>
              </div>
            )}
          </section>

          {/* Review-and-Apply Preview Panel */}
          {parseResult && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">{t.documents.reviewHeading}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">{t.documents.reviewSubtitle}</p>
                </div>

                <div className="flex items-center gap-2">
                  {user && activeCloudDocId && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      {t.documents.savedToCloudTag}
                    </span>
                  )}
                  {user && !activeCloudDocId && (
                    <button
                      type="button"
                      disabled={isSavingSummary}
                      onClick={handleManualSaveSummary}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
                      {isSavingSummary ? t.documents.savingBtn : t.documents.saveSummaryBtn}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setParseResult(null);
                      setActiveCloudDocId(null);
                      setAppliedFeedback(null);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    {t.documents.discardPreviewBtn}
                  </button>
                </div>
              </div>

              {/* Extracted Summary, Method Badge & File Names */}
              <div className="bg-slate-50 border border-slate-200/80 rounded-lg p-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {t.documents.summaryLabel}
                  </div>
                  {parseResult.extractionSummary && (
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        parseResult.extractionSummary.method === 'template'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : parseResult.extractionSummary.method === 'hybrid'
                          ? 'bg-teal-50 text-teal-800 border-teal-200'
                          : 'bg-slate-100 text-slate-700 border-slate-200'
                      }`}
                    >
                      {parseResult.extractionSummary.method === 'llm' ? (
                        <Sparkles className="w-3 h-3" aria-hidden="true" />
                      ) : (
                        <Zap className="w-3 h-3" aria-hidden="true" />
                      )}
                      {parseResult.extractionSummary.method === 'template'
                        ? isFr
                          ? 'Modèle local · 0 jeton IA'
                          : 'Local Template · 0 AI tokens'
                        : parseResult.extractionSummary.method === 'hybrid'
                        ? (() => {
                            const localCount = parseResult.extractionSummary.files.filter(
                              (f) => f.method === 'template'
                            ).length;
                            const totalCount = parseResult.extractionSummary.files.length;
                            return isFr
                              ? `Hybride · ${localCount}/${totalCount} par modèle`
                              : `Hybrid · ${localCount}/${totalCount} via template`;
                          })()
                        : isFr
                        ? `Extraction IA${
                            parseResult.extractionSummary.provider
                              ? ` · ${parseResult.extractionSummary.provider}`
                              : ''
                          }`
                        : `AI Extraction${
                            parseResult.extractionSummary.provider
                              ? ` · ${parseResult.extractionSummary.provider}`
                              : ''
                          }`}
                    </span>
                  )}
                </div>

                <p className="text-sm text-slate-800 leading-relaxed">{parseResult.summary}</p>

                {parseResult.fileNames.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1 text-xs text-slate-500">
                    {parseResult.fileNames.map((fn, i) => {
                      const audit = parseResult.extractionSummary?.files.find(
                        (f) => f.fileName === fn
                      );
                      return (
                        <span
                          key={`${fn}-${i}`}
                          title={
                            audit?.templateName
                              ? `${isFr ? 'Modèle' : 'Template'}: ${audit.templateName}`
                              : undefined
                          }
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-white border border-slate-200 rounded text-slate-600"
                        >
                          <span>{fn}</span>
                          {audit && (
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.25 rounded ${
                                audit.method === 'template'
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {audit.method === 'template'
                                ? isFr
                                  ? '0 jeton'
                                  : '0 tokens'
                                : 'AI'}
                            </span>
                          )}
                        </span>
                      );
                    })}
                  </div>
                )}

                {parseResult.extractionSummary &&
                  parseResult.extractionSummary.learnedTemplates.length > 0 && (
                    <div className="flex items-start gap-2 pt-2 border-t border-slate-200/70 text-xs text-emerald-800">
                      <Zap className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        {isFr
                          ? `Nouveau modèle appris et vérifié : ${parseResult.extractionSummary.learnedTemplates
                              .map((lt) => `${lt.name} (${lt.fieldCount} champs)`)
                              .join(', ')}. Les prochains fichiers de ce format consommeront 0 jeton IA.`
                          : `Learned & verified reusable pattern: ${parseResult.extractionSummary.learnedTemplates
                              .map((lt) => `${lt.name} (${lt.fieldCount} fields)`)
                              .join(', ')}. Future matching uploads will use 0 AI tokens.`}
                      </span>
                    </div>
                  )}

                {diagnosticLines.length > 0 && (
                  <div className="pt-2 border-t border-slate-200/70">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setShowDebugLog((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {showDebugLog ? (
                          <ChevronUp className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-3 h-3" aria-hidden="true" />
                        )}
                        {isFr
                          ? `Journal de diagnostic (${diagnosticLines.length})`
                          : `Extraction debug log (${diagnosticLines.length})`}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard
                            ?.writeText(diagnosticLines.join('\n'))
                            .then(() => {
                              setCopiedLog(true);
                              setTimeout(() => setCopiedLog(false), 2000);
                            });
                        }}
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded cursor-pointer"
                      >
                        {copiedLog ? (
                          <Check className="w-3 h-3 text-emerald-600" aria-hidden="true" />
                        ) : (
                          <Copy className="w-3 h-3" aria-hidden="true" />
                        )}
                        {copiedLog
                          ? isFr
                            ? 'Copié'
                            : 'Copied'
                          : isFr
                          ? 'Copier'
                          : 'Copy log'}
                      </button>
                    </div>
                    {showDebugLog && (
                      <pre className="mt-2 p-2.5 bg-slate-900 text-slate-100 rounded-md text-[11px] font-mono overflow-x-auto whitespace-pre-wrap leading-relaxed">
                        {diagnosticLines.join('\n')}
                      </pre>
                    )}
                  </div>
                )}
              </div>

              {/* Warnings */}
              {parseResult.warnings.length > 0 && (
                <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3.5 space-y-1">
                  <div className="text-xs font-semibold text-amber-900">
                    {t.documents.warningsHeading}
                  </div>
                  <ul className="list-disc list-inside text-xs text-amber-900/90 space-y-0.5">
                    {parseResult.warnings.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Extracted Fields Review Table */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    {interpolate(t.documents.fieldsHeading, {
                      count: parseResult.extractedFields.length,
                    })}
                  </h3>
                  {parseResult.extractedFields.length > 0 && (
                    <div className="flex items-center gap-3 text-xs">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedFieldIndices(
                            new Set(parseResult.extractedFields.map((_, idx) => idx))
                          )
                        }
                        className="text-teal-700 hover:text-teal-900 font-medium cursor-pointer"
                      >
                        {t.documents.selectAll}
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedFieldIndices(new Set())}
                        className="text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        {t.documents.deselectAll}
                      </button>
                    </div>
                  )}
                </div>

                {parseResult.extractedFields.length === 0 ? (
                  <p className="text-xs text-slate-500 italic py-2">{t.documents.noFieldsFound}</p>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px]">
                          <th className="py-2.5 px-3 w-8" aria-label="Select" />
                          <th className="py-2.5 px-3 font-semibold">{t.documents.colField}</th>
                          <th className="py-2.5 px-3 font-semibold">{t.documents.colCurrent}</th>
                          <th className="py-2.5 px-3 font-semibold">{t.documents.colExtracted}</th>
                          <th className="py-2.5 px-3 font-semibold">{t.documents.colConfidence}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parseResult.extractedFields.map((field, idx) => {
                          const checked = selectedFieldIndices.has(idx);
                          const additive = isAdditiveFieldKey(field.fieldKey);
                          const mode: FieldApplyMode = additive
                            ? fieldApplyModes[idx] ?? 'replace'
                            : 'replace';

                          // Live running total preview when adding this row
                          let runningTotalPreview: number | null = null;
                          if (checked && additive && mode === 'add') {
                            const selectedUpToHere = parseResult.extractedFields
                              .slice(0, idx + 1)
                              .map((f, i) => ({ f, i }))
                              .filter(({ i }) => selectedFieldIndices.has(i))
                              .map(({ f, i }) => ({
                                ...f,
                                applyMode: isAdditiveFieldKey(f.fieldKey)
                                  ? fieldApplyModes[i] ?? 'replace'
                                  : 'replace',
                              }));
                            const resolvedMap = resolveDocumentFieldValues(
                              selectedUpToHere,
                              currentAdditiveValues
                            );
                            runningTotalPreview = resolvedMap.get(field.fieldKey) ?? null;
                          }

                          return (
                            <tr
                              key={`${field.fieldKey}-${field.sourceFile}-${idx}`}
                              className={checked ? 'bg-teal-50/25' : 'bg-white opacity-70'}
                            >
                              <td className="py-3 px-3 align-top">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleField(idx)}
                                  aria-label={`${t.documents.fieldLabels[field.fieldKey]} (${field.sourceFile})`}
                                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-700 mt-0.5 cursor-pointer"
                                />
                              </td>
                              <td className="py-3 px-3 align-top">
                                <div className="font-semibold text-slate-900">
                                  {t.documents.fieldLabels[field.fieldKey]}
                                </div>
                                {field.evidence && (
                                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                    {field.sourceFile}: “{field.evidence}”
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3 align-top font-mono text-slate-500 tabular-nums whitespace-nowrap">
                                {formatCurrentFieldValue(field.fieldKey)}
                              </td>
                              <td className="py-3 px-3 align-top whitespace-nowrap">
                                <div
                                  className={`font-mono font-semibold tabular-nums ${
                                    mode === 'add' ? 'text-emerald-700' : 'text-teal-800'
                                  }`}
                                >
                                  {mode === 'add' ? '+' : ''}
                                  {formatExtractedFieldValue(field)}
                                </div>
                                {additive && (
                                  <div className="mt-1.5 inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-medium">
                                    <button
                                      type="button"
                                      onClick={() => setFieldApplyMode(idx, 'replace')}
                                      className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                                        mode === 'replace'
                                          ? 'bg-white text-slate-900 shadow-xs'
                                          : 'text-slate-500 hover:text-slate-800'
                                      }`}
                                    >
                                      {isFr ? 'Remplacer' : 'Replace'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setFieldApplyMode(idx, 'add')}
                                      className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                                        mode === 'add'
                                          ? 'bg-emerald-600 text-white shadow-xs'
                                          : 'text-slate-500 hover:text-slate-800'
                                      }`}
                                    >
                                      {isFr ? '+ Ajouter' : '+ Add'}
                                    </button>
                                  </div>
                                )}
                                {runningTotalPreview !== null && (
                                  <div className="text-[10px] font-mono text-emerald-700 mt-1 tabular-nums">
                                    → {fmt(runningTotalPreview)}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3 align-top whitespace-nowrap">
                                <span className={confidenceBadgeStyle(field.confidence)}>
                                  {t.documents.confidence[field.confidence]}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Extracted Capital Improvements Table */}
              {parseResult.extractedImprovements.length > 0 && (
                <div className="space-y-2.5 pt-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900">
                      {interpolate(t.documents.improvementsHeading, {
                        count: parseResult.extractedImprovements.length,
                      })}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">{t.documents.improvementsHint}</p>
                  </div>

                  <div className="overflow-x-auto border border-slate-200 rounded-lg">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider text-[11px]">
                          <th className="py-2.5 px-3 w-8" aria-label="Select" />
                          <th className="py-2.5 px-3 font-semibold">{t.documents.colUpgrade}</th>
                          <th className="py-2.5 px-3 font-semibold">{t.documents.colCategory}</th>
                          <th className="py-2.5 px-3 font-semibold text-right">
                            {t.documents.colCost}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {parseResult.extractedImprovements.map((imp) => {
                          const checked = selectedImprovementIds.has(imp.id);
                          const currentCat = improvementCategoryOverrides[imp.id] ?? imp.category;
                          return (
                            <tr
                              key={imp.id}
                              className={checked ? 'bg-teal-50/25' : 'bg-white opacity-70'}
                            >
                              <td className="py-3 px-3 align-top">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => toggleImprovement(imp.id)}
                                  aria-label={imp.name}
                                  className="rounded border-slate-300 text-teal-700 focus:ring-teal-700 mt-0.5 cursor-pointer"
                                />
                              </td>
                              <td className="py-3 px-3 align-top">
                                <div className="font-semibold text-slate-900">{imp.name}</div>
                                {imp.evidence && (
                                  <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                                    {imp.sourceFile}: “{imp.evidence}”
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3 align-top">
                                <select
                                  value={currentCat}
                                  onChange={(e) =>
                                    setImprovementCategoryOverrides((prev) => ({
                                      ...prev,
                                      [imp.id]: e.target.value as ImprovementCategory,
                                    }))
                                  }
                                  aria-label={t.documents.colCategory}
                                  className="text-xs bg-white border border-slate-300 rounded-md px-2 py-1 text-slate-700 focus:outline-none focus:ring-1 focus:ring-teal-700"
                                >
                                  {IMPROVEMENT_CATEGORIES.map((cat) => (
                                    <option key={cat} value={cat}>
                                      {t.categories[cat]}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="py-3 px-3 align-top text-right font-mono font-semibold text-slate-900 tabular-nums whitespace-nowrap">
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

              {/* Apply Footer & Feedback */}
              {appliedFeedback && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 bg-emerald-50 border border-emerald-200 rounded-lg">
                  <div className="flex items-start gap-2.5">
                    <CheckCircle2
                      className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="text-xs">
                      <div className="font-semibold text-emerald-950">
                        {t.documents.appliedSuccessTitle}
                      </div>
                      <div className="text-emerald-900 mt-0.5">
                        {interpolate(t.documents.appliedSuccessBody, {
                          fields: appliedFeedback.fields,
                          upgrades: appliedFeedback.upgrades,
                        })}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigateView('calculator')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors cursor-pointer"
                  >
                    {t.documents.goToCalculatorBtn}
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}

              <div className="flex items-center justify-end pt-1">
                <button
                  type="button"
                  disabled={totalSelectedCount === 0}
                  onClick={handleApplySelected}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-40 rounded-lg transition-colors cursor-pointer"
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                  {interpolate(t.documents.applySelectedBtn, { count: totalSelectedCount })}
                </button>
              </div>
            </section>
          )}

          {/* Collapsible Saved Extraction Patterns (Tier 1 Local Templates) */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <button
              type="button"
              onClick={() => setShowTemplatesPanel((prev) => !prev)}
              aria-expanded={showTemplatesPanel}
              className="w-full flex items-center justify-between gap-3 px-6 py-4 text-left hover:bg-slate-50/80 transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <Zap className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-slate-900">
                      {isFr ? 'Modèles d’extraction locaux (0 jeton)' : 'Saved Extraction Patterns (0 tokens)'}
                    </h2>
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                      {displayedTemplates.length}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                        user
                          ? 'bg-teal-50 text-teal-800 border-teal-200'
                          : 'bg-slate-50 text-slate-600 border-slate-200'
                      }`}
                    >
                      <Cloud className="w-2.5 h-2.5" aria-hidden="true" />
                      {user
                        ? isFr
                          ? 'Base Firestore'
                          : 'Firestore DB'
                        : isFr
                        ? 'Stockage local'
                        : 'Local fallback'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5 truncate">
                    {user
                      ? isFr
                        ? 'Vos modèles appris sont enregistrés dans votre base Firestore privée.'
                        : 'Your learned patterns are saved in your private Firestore database.'
                      : isFr
                      ? 'Formats intégrés et locaux. Connectez-vous pour synchroniser dans Firestore.'
                      : 'Built-in and local patterns. Sign in to persist learned patterns to Firestore DB.'}
                  </p>
                </div>
              </div>
              {showTemplatesPanel ? (
                <ChevronUp className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
              )}
            </button>

            {showTemplatesPanel && (
              <div className="border-t border-slate-100 px-6 py-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">
                    {isFr
                      ? `${displayedTemplates.filter((tpl) => tpl.source === 'learned').length} appris · ${
                          displayedTemplates.filter((tpl) => tpl.source === 'builtin').length
                        } intégrés`
                      : `${displayedTemplates.filter((tpl) => tpl.source === 'learned').length} learned · ${
                          displayedTemplates.filter((tpl) => tpl.source === 'builtin').length
                        } built-in`}
                  </span>
                  <button
                    type="button"
                    disabled={loadingTemplates}
                    onClick={() => void loadTemplates()}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-md cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3 h-3 ${loadingTemplates ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    {isFr ? 'Actualiser' : 'Refresh'}
                  </button>
                </div>

                {templateError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 p-2.5 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800"
                  >
                    <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{templateError}</span>
                  </div>
                )}

                {displayedTemplates.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">
                    {isFr
                      ? 'Aucun modèle disponible pour le moment.'
                      : 'No extraction patterns available yet.'}
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-lg overflow-hidden">
                    {displayedTemplates.map((tpl) => (
                      <li
                        key={tpl.id}
                        className="flex items-start justify-between gap-3 px-3.5 py-3 bg-white text-xs"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-slate-900 truncate">{tpl.name}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide ${
                                tpl.source === 'learned'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border border-slate-200'
                              }`}
                            >
                              {tpl.source === 'learned'
                                ? isFr
                                  ? 'Appris'
                                  : 'Learned'
                                : isFr
                                ? 'Intégré'
                                : 'Built-in'}
                            </span>
                            <span className="text-[10px] font-mono uppercase text-slate-400">
                              {tpl.fileTypes.join('/')}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 leading-snug">{tpl.description}</p>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 font-mono">
                            <span>
                              {tpl.rules.length} {isFr ? 'règles' : 'rules'}
                            </span>
                            <span>·</span>
                            <span className="text-emerald-700">
                              {tpl.hitCount ?? 0}{' '}
                              {isFr ? 'utilisations (jetons économisés)' : 'hits · tokens saved'}
                            </span>
                          </div>
                        </div>

                        {tpl.source === 'learned' && (
                          <button
                            type="button"
                            disabled={deletingTemplateId === tpl.id}
                            onClick={() => void handleDeleteTemplate(tpl.id)}
                            aria-label={isFr ? 'Supprimer ce modèle' : 'Delete learned template'}
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded cursor-pointer disabled:opacity-40 shrink-0"
                          >
                            {deletingTemplateId === tpl.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                            ) : (
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Private Cloud Storage Vault (Workspaces + Saved Extractions) */}
        <div className="lg:col-span-5 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-teal-700" aria-hidden="true" />
                  <h2 className="text-base font-bold text-slate-900">{t.documents.cloudHeading}</h2>
                </div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  {t.documents.cloudSubtitle}
                </p>
              </div>
            </div>

            {cloudError && (
              <div
                role="alert"
                className="flex items-start gap-2 p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800"
              >
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{cloudError}</span>
              </div>
            )}

            {!authReady ? (
              <div className="flex items-center gap-2 text-xs text-slate-500 py-3">
                <Loader2 className="w-4 h-4 animate-spin text-teal-700" aria-hidden="true" />
                <span>{t.documents.signingInBtn}</span>
              </div>
            ) : !user ? (
              <div className="space-y-4 pt-1">
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={onSignIn}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-slate-900 hover:bg-slate-800 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
                >
                  {isSigningIn ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <LogIn className="w-4 h-4" aria-hidden="true" />
                  )}
                  {isSigningIn ? t.documents.signingInBtn : t.documents.signInGoogleBtn}
                </button>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {t.documents.cloudSignedOutNote}
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Signed-in User Bar */}
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-slate-50 border border-slate-200/80 rounded-lg">
                  <div className="min-w-0">
                    <div className="text-[11px] text-slate-500">{t.documents.signedInAs}</div>
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {user.displayName || user.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded-md cursor-pointer shrink-0"
                  >
                    <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                    {t.documents.signOutBtn}
                  </button>
                </div>

                {/* Save Current Calculation Snapshot */}
                <form onSubmit={handleSaveWorkspaceSubmit} className="space-y-2.5">
                  <label
                    htmlFor="workspace-title-input"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    {t.documents.saveWorkspaceHeading}
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="workspace-title-input"
                      type="text"
                      value={workspaceTitle}
                      onChange={(e) => setWorkspaceTitle(e.target.value)}
                      placeholder={t.documents.workspaceTitlePlaceholder}
                      maxLength={120}
                      className="flex-1 min-w-0 px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-700/20 focus:border-teal-700"
                    />
                    <button
                      type="submit"
                      disabled={isSavingWorkspace}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                    >
                      {isSavingWorkspace ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Save className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {t.documents.saveWorkspaceBtn}
                    </button>
                  </div>
                  {workspaceSavedMsg && (
                    <p className="text-xs text-emerald-700 font-medium">
                      {t.documents.workspaceSavedToast}
                    </p>
                  )}
                </form>

                {/* Saved Workspaces List */}
                <div className="border-t border-slate-100 pt-4 space-y-2.5">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    {interpolate(t.documents.savedWorkspacesHeading, {
                      count: savedWorkspaces.length,
                    })}
                  </h3>

                  {isLoadingCloud ? (
                    <div className="py-4 flex items-center justify-center">
                      <Loader2 className="w-4 h-4 animate-spin text-teal-700" aria-hidden="true" />
                    </div>
                  ) : savedWorkspaces.length === 0 ? (
                    <p className="text-xs text-slate-500 leading-relaxed">
                      {t.documents.noWorkspacesYet}
                    </p>
                  ) : (
                    <ul className="space-y-2.5">
                      {savedWorkspaces.map((ws) => (
                        <li
                          key={ws.id}
                          className="p-3.5 bg-slate-50/70 border border-slate-200/80 rounded-lg space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-slate-900 truncate">
                                {ws.title}
                              </div>
                              <div className="text-[11px] text-slate-500 mt-0.5">
                                {formatShortDate(ws.updatedAtIso)}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => onLoadWorkspace(ws)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-teal-800 bg-white border border-slate-200 hover:border-teal-600 rounded-md cursor-pointer"
                              >
                                <FolderOpen className="w-3 h-3" aria-hidden="true" />
                                {t.documents.loadWorkspaceBtn}
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteWorkspace(ws.id)}
                                aria-label={t.documents.deleteBtnAria}
                                className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            </div>
                          </div>
                          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200/60 text-[11px]">
                            <div>
                              <span className="text-slate-500">{t.documents.breakEvenShort}: </span>
                              <span className="font-mono font-semibold text-slate-800 tabular-nums">
                                {fmt(ws.fullBreakEvenPrice)}
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-500">{t.documents.targetShort}: </span>
                              <span className="font-mono font-semibold text-teal-800 tabular-nums">
                                {fmt(ws.targetSalePrice)}
                              </span>
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </section>

          {/* Saved Document Extraction History Card (visible when signed in) */}
          {user && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3.5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                {interpolate(t.documents.savedExtractionsHeading, {
                  count: savedDocuments.length,
                })}
              </h3>

              {isLoadingCloud ? (
                <div className="py-4 flex items-center justify-center">
                  <Loader2 className="w-4 h-4 animate-spin text-teal-700" aria-hidden="true" />
                </div>
              ) : savedDocuments.length === 0 ? (
                <p className="text-xs text-slate-500 leading-relaxed">
                  {t.documents.noExtractionsYet}
                </p>
              ) : (
                <ul className="space-y-3">
                  {savedDocuments.map((rec) => {
                    const statusLabel =
                      rec.status === 'applied'
                        ? t.documents.statusApplied
                        : rec.status === 'archived'
                        ? t.documents.statusArchived
                        : t.documents.statusPending;
                    return (
                      <li
                        key={rec.id}
                        className="p-3.5 border border-slate-200 rounded-lg space-y-2 bg-white"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 truncate">
                              {rec.fileNames.join(', ')}
                            </div>
                            <div className="text-[11px] text-slate-500 mt-0.5 flex items-center gap-2">
                              <span>{formatShortDate(rec.createdAtIso)}</span>
                              <span>·</span>
                              <span
                                className={
                                  rec.status === 'applied'
                                    ? 'text-emerald-700 font-medium'
                                    : 'text-slate-600'
                                }
                              >
                                {statusLabel}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => onDeleteDocumentRecord(rec.id)}
                            aria-label={t.documents.deleteBtnAria}
                            className="p-1 text-slate-400 hover:text-rose-600 rounded cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>

                        <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                          {rec.documentSummary}
                        </p>

                        <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100">
                          <span className="text-[11px] text-slate-500 font-mono">
                            {interpolate(t.documents.fieldsShort, {
                              count: rec.extractedFields.length,
                            })}{' '}
                            ·{' '}
                            {interpolate(t.documents.upgradesShort, {
                              count: rec.extractedImprovements.length,
                            })}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleOpenSavedExtraction(rec)}
                            className="text-xs font-semibold text-teal-700 hover:text-teal-900 cursor-pointer"
                          >
                            {t.documents.reviewReapplyBtn}
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
