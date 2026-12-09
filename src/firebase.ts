import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  type Auth,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Firestore,
} from 'firebase/firestore';
import defaultFirebaseConfig from '../firebase-applet-config.json';
import type { ClientFirebaseConfig } from '../shared/domain/config';
import {
  computeTemplateFingerprint,
  sanitizeIncomingUserTemplates,
  type DocumentExtractionTemplate,
} from '../shared/domain/extractionTemplate';
import {
  loadClientRuntimeConfig,
  resolveEffectiveFirebaseConfig,
  type FirebaseConfigSource,
} from './config/runtimeConfig';
import { createClientLog } from './utils/clientLogger';
import {
  CalculatorInputs,
  DocumentParseResult,
  ExtractedFieldItem,
  ExtractedImprovementItem,
  Locale,
  ParsedDocumentRecord,
  PropertyProfile,
  WorkspaceSnapshotRecord,
} from './types/calculator';

const firebaseLog = createClientLog('Firebase');

const envFirebaseConfig: Partial<ClientFirebaseConfig> = {
  apiKey: (import.meta.env.VITE_FIREBASE_API_KEY as string | undefined)?.trim(),
  authDomain: (import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined)?.trim(),
  projectId: (import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined)?.trim(),
  appId: (import.meta.env.VITE_FIREBASE_APP_ID as string | undefined)?.trim(),
  firestoreDatabaseId: (import.meta.env.VITE_FIREBASE_FIRESTORE_DATABASE_ID as string | undefined)?.trim(),
  storageBucket: (import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined)?.trim(),
  messagingSenderId: (import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined)?.trim(),
};

const resolvedFirebase = resolveEffectiveFirebaseConfig(
  loadClientRuntimeConfig(),
  envFirebaseConfig,
  defaultFirebaseConfig
);

export const firebaseConfigSource: FirebaseConfigSource = resolvedFirebase.source;
export const activeFirebaseConfig: ClientFirebaseConfig | null = resolvedFirebase.config;

let app: FirebaseApp | null = null;
let firestoreInstance: Firestore | null = null;
let authInstance: Auth | null = null;

if (resolvedFirebase.config) {
  try {
    app = initializeApp({
      apiKey: resolvedFirebase.config.apiKey,
      authDomain: resolvedFirebase.config.authDomain,
      projectId: resolvedFirebase.config.projectId,
      appId: resolvedFirebase.config.appId,
      storageBucket: resolvedFirebase.config.storageBucket || undefined,
      messagingSenderId: resolvedFirebase.config.messagingSenderId || undefined,
    });
    firestoreInstance = resolvedFirebase.config.firestoreDatabaseId
      ? getFirestore(app, resolvedFirebase.config.firestoreDatabaseId)
      : getFirestore(app);
    authInstance = getAuth(app);
    firebaseLog.info('init.ok', {
      source: resolvedFirebase.source,
      projectId: resolvedFirebase.config.projectId,
      databaseId: resolvedFirebase.config.firestoreDatabaseId || '(default)',
    });
  } catch (err) {
    firebaseLog.error('init.failed', { source: resolvedFirebase.source, err });
    app = null;
    firestoreInstance = null;
    authInstance = null;
  }
} else {
  firebaseLog.info('init.unconfigured', { source: resolvedFirebase.source });
}

export const db: Firestore | null = firestoreInstance;
export const auth: Auth | null = authInstance;
export const isFirebaseConfigured = Boolean(firestoreInstance && authInstance);

function requireFirestore(): Firestore {
  if (!firestoreInstance) {
    throw new Error('Firebase Cloud Sync is not configured. Open Configuration to add your Firebase web credentials.');
  }
  return firestoreInstance;
}

function requireAuth(): Auth {
  if (!authInstance) {
    throw new Error('Firebase Auth is not configured. Open Configuration to add your Firebase web credentials.');
  }
  return authInstance;
}

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerIds?: (string | null)[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: authInstance?.currentUser?.uid,
      emailVerified: authInstance?.currentUser?.emailVerified,
      isAnonymous: authInstance?.currentUser?.isAnonymous,
      tenantId: authInstance?.currentUser?.tenantId,
      providerIds:
        authInstance?.currentUser?.providerData?.map((provider) => provider.providerId) || [],
    },
    operationType,
    path,
  };
  firebaseLog.error('firestore.error', {
    operationType,
    path,
    message: errInfo.error,
    signedIn: Boolean(authInstance?.currentUser),
    emailVerified: Boolean(authInstance?.currentUser?.emailVerified),
  });
  throw new Error(JSON.stringify(errInfo));
}

// Validate live connection to Firestore on startup (only when configured)
async function testConnection() {
  if (!firestoreInstance) return;
  try {
    await getDocFromServer(doc(firestoreInstance, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(requireAuth(), googleProvider);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  if (!authInstance) return;
  await firebaseSignOut(authInstance);
}

function generateSafeDocId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function clampNum(val: unknown, min: number, max: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, num));
}

function sanitizeInputsForFirestore(inputs: CalculatorInputs): CalculatorInputs {
  const safeImprovements = Array.isArray(inputs.improvements) ? inputs.improvements : [];
  return {
    purchasePrice: clampNum(inputs.purchasePrice, 0, 100000000),
    downPaymentMode: inputs.downPaymentMode === 'dollar' ? 'dollar' : 'percent',
    downPaymentValue: clampNum(inputs.downPaymentValue, 0, 100000000),
    includeCmhcInsurance: Boolean(inputs.includeCmhcInsurance),
    buyerClosingMode: inputs.buyerClosingMode === 'dollar' ? 'dollar' : 'percent',
    buyerClosingValue: clampNum(inputs.buyerClosingValue, 0, 100000000),
    interestRate: clampNum(inputs.interestRate, 0, 30),
    loanTermYears: clampNum(inputs.loanTermYears, 1, 50),
    monthsOwned: clampNum(inputs.monthsOwned, 0, 600),
    extraMonthlyPrincipal: clampNum(inputs.extraMonthlyPrincipal, 0, 1000000),
    lumpSumPrincipal: clampNum(inputs.lumpSumPrincipal, 0, 100000000),
    useCustomBalanceOverride: Boolean(inputs.useCustomBalanceOverride),
    customRemainingBalance: clampNum(inputs.customRemainingBalance, 0, 100000000),
    improvements: safeImprovements.slice(0, 40).map((imp) => ({
      id: String(imp.id || generateSafeDocId('imp')).slice(0, 64),
      name: String(imp.name || '').slice(0, 120),
      category: imp.category || 'other',
      cost: clampNum(imp.cost, 0, 50000000),
    })),
    includeCarryingCosts: Boolean(inputs.includeCarryingCosts),
    propertyTaxMode: inputs.propertyTaxMode === 'dollar' ? 'dollar' : 'percent',
    propertyTaxValue: clampNum(inputs.propertyTaxValue, 0, 1000000),
    annualInsurance: clampNum(inputs.annualInsurance, 0, 1000000),
    monthlyCondoFees: clampNum(inputs.monthlyCondoFees, 0, 100000),
    maintenanceMode: inputs.maintenanceMode === 'dollar' ? 'dollar' : 'percent',
    maintenanceValue: clampNum(inputs.maintenanceValue, 0, 1000000),
    monthlyOtherCarrying: clampNum(inputs.monthlyOtherCarrying, 0, 100000),
    includeRentOffset: Boolean(inputs.includeRentOffset),
    monthlyEquivalentRent: clampNum(inputs.monthlyEquivalentRent, 0, 100000),
    listingAgentPercent: clampNum(inputs.listingAgentPercent, 0, 20),
    buyerAgentPercent: clampNum(inputs.buyerAgentPercent, 0, 20),
    sellerClosingPercent: clampNum(inputs.sellerClosingPercent, 0, 20),
    fixedSellingCosts: clampNum(inputs.fixedSellingCosts, 0, 10000000),
    taxStatus: inputs.taxStatus === 'investment' ? 'investment' : 'principal_residence',
    marginalTaxRate: clampNum(inputs.marginalTaxRate, 0, 65),
    targetProfitMarginPercent: clampNum(inputs.targetProfitMarginPercent, 0, 500),
  };
}

function sanitizeProfileForFirestore(profile: PropertyProfile): PropertyProfile {
  const validTypes: PropertyProfile['propertyType'][] = [
    'single_family',
    'condo_townhome',
    'multi_family',
    'other',
  ];
  return {
    address: String(profile.address || '').slice(0, 220),
    propertyType: validTypes.includes(profile.propertyType)
      ? profile.propertyType
      : 'single_family',
    bedrooms: clampNum(Number(profile.bedrooms) || 0, 0, 50),
    bathrooms: clampNum(Number(profile.bathrooms) || 0, 0, 50),
    sqft: clampNum(Number(profile.sqft) || 0, 0, 100000),
    manualRealisticPrice:
      profile.manualRealisticPrice === null || profile.manualRealisticPrice === undefined
        ? null
        : clampNum(Number(profile.manualRealisticPrice) || 0, 0, 100000000),
  };
}

export async function ensureUserAccount(uid: string, locale: Locale): Promise<void> {
  const path = `users/${uid}`;
  const ref = doc(requireFirestore(), 'users', uid);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        locale,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else if (snap.data()?.locale !== locale) {
      await updateDoc(ref, {
        locale,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function listSavedWorkspaces(uid: string): Promise<WorkspaceSnapshotRecord[]> {
  const path = `users/${uid}/workspaces`;
  try {
    const q = query(
      collection(requireFirestore(), 'users', uid, 'workspaces'),
      where('ownerId', '==', uid),
      limit(25)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(data.ownerId ?? uid),
          title: String(data.title ?? ''),
          address: String(data.address ?? ''),
          locale: (data.locale === 'fr' ? 'fr' : 'en') as Locale,
          inputs: data.inputs as CalculatorInputs,
          propertyProfile: data.propertyProfile as PropertyProfile,
          fullBreakEvenPrice: Number(data.fullBreakEvenPrice ?? 0),
          targetSalePrice: Number(data.targetSalePrice ?? 0),
          createdAtIso: timestampToIso(data.createdAt),
          updatedAtIso: timestampToIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveWorkspaceSnapshot(params: {
  uid: string;
  title: string;
  locale: Locale;
  inputs: CalculatorInputs;
  propertyProfile: PropertyProfile;
  fullBreakEvenPrice: number;
  targetSalePrice: number;
}): Promise<WorkspaceSnapshotRecord> {
  const { uid, locale, inputs, propertyProfile, fullBreakEvenPrice, targetSalePrice } = params;
  await ensureUserAccount(uid, locale);

  const id = generateSafeDocId('ws');
  const path = `users/${uid}/workspaces/${id}`;
  const cleanTitle = params.title.trim().slice(0, 120) || 'Saved Property';
  const cleanInputs = sanitizeInputsForFirestore(inputs);
  const cleanProfile = sanitizeProfileForFirestore(propertyProfile);
  const cleanFull = clampNum(Math.round(fullBreakEvenPrice), 0, 200000000);
  const cleanTarget = clampNum(Math.round(targetSalePrice), 0, 500000000);

  try {
    await setDoc(doc(requireFirestore(), 'users', uid, 'workspaces', id), {
      ownerId: uid,
      title: cleanTitle,
      address: cleanProfile.address,
      locale,
      inputs: cleanInputs,
      propertyProfile: cleanProfile,
      fullBreakEvenPrice: cleanFull,
      targetSalePrice: cleanTarget,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const nowIso = new Date().toISOString();
    return {
      id,
      ownerId: uid,
      title: cleanTitle,
      address: cleanProfile.address,
      locale,
      inputs: cleanInputs,
      propertyProfile: cleanProfile,
      fullBreakEvenPrice: cleanFull,
      targetSalePrice: cleanTarget,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateWorkspaceSnapshot(params: {
  uid: string;
  workspaceId: string;
  title: string;
  locale: Locale;
  inputs: CalculatorInputs;
  propertyProfile: PropertyProfile;
  fullBreakEvenPrice: number;
  targetSalePrice: number;
  existingCreatedAtIso?: string;
}): Promise<WorkspaceSnapshotRecord> {
  const {
    uid,
    workspaceId,
    locale,
    inputs,
    propertyProfile,
    fullBreakEvenPrice,
    targetSalePrice,
    existingCreatedAtIso,
  } = params;
  const path = `users/${uid}/workspaces/${workspaceId}`;
  const cleanTitle = params.title.trim().slice(0, 120) || 'Saved Property';
  const cleanInputs = sanitizeInputsForFirestore(inputs);
  const cleanProfile = sanitizeProfileForFirestore(propertyProfile);
  const cleanFull = clampNum(Math.round(fullBreakEvenPrice), 0, 200000000);
  const cleanTarget = clampNum(Math.round(targetSalePrice), 0, 500000000);

  try {
    await updateDoc(doc(requireFirestore(), 'users', uid, 'workspaces', workspaceId), {
      title: cleanTitle,
      address: cleanProfile.address,
      locale,
      inputs: cleanInputs,
      propertyProfile: cleanProfile,
      fullBreakEvenPrice: cleanFull,
      targetSalePrice: cleanTarget,
      updatedAt: serverTimestamp(),
    });
    const nowIso = new Date().toISOString();
    return {
      id: workspaceId,
      ownerId: uid,
      title: cleanTitle,
      address: cleanProfile.address,
      locale,
      inputs: cleanInputs,
      propertyProfile: cleanProfile,
      fullBreakEvenPrice: cleanFull,
      targetSalePrice: cleanTarget,
      createdAtIso: existingCreatedAtIso || nowIso,
      updatedAtIso: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteWorkspaceSnapshot(uid: string, workspaceId: string): Promise<void> {
  const path = `users/${uid}/workspaces/${workspaceId}`;
  try {
    await deleteDoc(doc(requireFirestore(), 'users', uid, 'workspaces', workspaceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listParsedDocuments(uid: string): Promise<ParsedDocumentRecord[]> {
  const path = `users/${uid}/documents`;
  try {
    const q = query(
      collection(requireFirestore(), 'users', uid, 'documents'),
      where('ownerId', '==', uid),
      limit(30)
    );
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => {
        const data = docSnap.data();
        return {
          id: docSnap.id,
          ownerId: String(data.ownerId ?? uid),
          fileNames: Array.isArray(data.fileNames) ? data.fileNames.map(String) : [],
          documentSummary: String(data.documentSummary ?? ''),
          locale: (data.locale === 'fr' ? 'fr' : 'en') as Locale,
          extractedFields: Array.isArray(data.extractedFields)
            ? (data.extractedFields as ExtractedFieldItem[])
            : [],
          extractedImprovements: Array.isArray(data.extractedImprovements)
            ? (data.extractedImprovements as ExtractedImprovementItem[])
            : [],
          appliedFieldCount: Number(data.appliedFieldCount ?? 0),
          appliedImprovementCount: Number(data.appliedImprovementCount ?? 0),
          status: (
            data.status === 'applied' || data.status === 'archived'
              ? data.status
              : 'pending_review'
          ) as ParsedDocumentRecord['status'],
          createdAtIso: timestampToIso(data.createdAt),
          updatedAtIso: timestampToIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveParsedDocumentRecord(params: {
  uid: string;
  locale: Locale;
  result: DocumentParseResult;
  appliedFieldCount: number;
  appliedImprovementCount: number;
  status: 'pending_review' | 'applied';
}): Promise<ParsedDocumentRecord> {
  const { uid, locale, result, appliedFieldCount, appliedImprovementCount, status } = params;
  await ensureUserAccount(uid, locale);

  const id = generateSafeDocId('doc');
  const path = `users/${uid}/documents/${id}`;
  const cleanFileNames = result.fileNames
    .map((f) => String(f || 'document').trim().slice(0, 180))
    .filter((f) => f.length > 0)
    .slice(0, 5);
  if (cleanFileNames.length === 0) cleanFileNames.push('uploaded-document');

  const cleanSummary =
    result.summary.trim().slice(0, 1200) ||
    (locale === 'fr' ? 'Résumé d’extraction de documents' : 'Document extraction summary');

  const cleanFields = result.extractedFields.slice(0, 25).map((f) => ({
    fieldKey: f.fieldKey,
    value: typeof f.value === 'number' ? f.value : String(f.value).slice(0, 220),
    sourceFile: String(f.sourceFile || '').slice(0, 180),
    evidence: String(f.evidence || '').slice(0, 240),
    confidence: f.confidence,
  }));

  const cleanImprovements = result.extractedImprovements.slice(0, 30).map((imp) => ({
    id: String(imp.id || generateSafeDocId('imp')).slice(0, 64),
    name: String(imp.name || '').slice(0, 120),
    category: imp.category,
    cost: clampNum(Number(imp.cost) || 0, 0, 50000000),
    sourceFile: String(imp.sourceFile || '').slice(0, 180),
    evidence: String(imp.evidence || '').slice(0, 240),
    confidence: imp.confidence,
  }));

  const safeFieldCount = clampNum(Math.round(appliedFieldCount), 0, 25);
  const safeImpCount = clampNum(Math.round(appliedImprovementCount), 0, 30);

  try {
    await setDoc(doc(requireFirestore(), 'users', uid, 'documents', id), {
      ownerId: uid,
      fileNames: cleanFileNames,
      documentSummary: cleanSummary,
      locale,
      extractedFields: cleanFields,
      extractedImprovements: cleanImprovements,
      appliedFieldCount: safeFieldCount,
      appliedImprovementCount: safeImpCount,
      status,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const nowIso = new Date().toISOString();
    return {
      id,
      ownerId: uid,
      fileNames: cleanFileNames,
      documentSummary: cleanSummary,
      locale,
      extractedFields: cleanFields,
      extractedImprovements: cleanImprovements,
      appliedFieldCount: safeFieldCount,
      appliedImprovementCount: safeImpCount,
      status,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function markParsedDocumentApplied(params: {
  uid: string;
  docId: string;
  appliedFieldCount: number;
  appliedImprovementCount: number;
}): Promise<void> {
  const { uid, docId, appliedFieldCount, appliedImprovementCount } = params;
  const path = `users/${uid}/documents/${docId}`;
  try {
    await updateDoc(doc(requireFirestore(), 'users', uid, 'documents', docId), {
      status: 'applied',
      appliedFieldCount: clampNum(Math.round(appliedFieldCount), 0, 25),
      appliedImprovementCount: clampNum(Math.round(appliedImprovementCount), 0, 30),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteParsedDocumentRecord(uid: string, docId: string): Promise<void> {
  const path = `users/${uid}/documents/${docId}`;
  try {
    await deleteDoc(doc(requireFirestore(), 'users', uid, 'documents', docId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Learned Document Extraction Templates (Firestore DB Vault) ---

export async function listUserExtractionTemplates(
  uid: string
): Promise<DocumentExtractionTemplate[]> {
  const path = `users/${uid}/extractionTemplates`;
  try {
    const q = query(
      collection(requireFirestore(), 'users', uid, 'extractionTemplates'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snapshot = await getDocs(q);
    const rawItems = snapshot.docs.map((docSnap) => {
      const data = docSnap.data();
      return {
        id: docSnap.id,
        name: data.name,
        description: data.description,
        source: 'learned',
        fileTypes: data.fileTypes,
        matchAll: data.matchAll,
        matchAny: data.matchAny,
        minMatchAny: data.minMatchAny,
        excludeAny: data.excludeAny,
        rules: data.rules,
        fingerprint: data.fingerprint,
        hitCount: data.hitCount,
        createdAtIso: timestampToIso(data.createdAt),
      };
    });
    return sanitizeIncomingUserTemplates(rawItems, 50).sort((a, b) =>
      (b.createdAtIso ?? '').localeCompare(a.createdAtIso ?? '')
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserExtractionTemplate(params: {
  uid: string;
  locale: Locale;
  template: DocumentExtractionTemplate;
  existingTemplates?: DocumentExtractionTemplate[];
}): Promise<DocumentExtractionTemplate> {
  const { uid, locale, template, existingTemplates = [] } = params;
  await ensureUserAccount(uid, locale);

  const sanitizedList = sanitizeIncomingUserTemplates(
    [
      {
        ...template,
        id: template.id || generateSafeDocId('tpl'),
        source: 'learned',
      },
    ],
    1
  );
  if (sanitizedList.length === 0) {
    throw new Error('Invalid extraction template structure.');
  }

  const clean = sanitizedList[0];
  const fingerprint = clean.fingerprint || computeTemplateFingerprint(clean.matchAll);

  // Deduplicate by normalized structural fingerprint so re-learning updates in place
  const existing = existingTemplates.find(
    (t) => (t.fingerprint || computeTemplateFingerprint(t.matchAll)) === fingerprint
  );

  const cleanRules = clean.rules.map((r) => ({
    fieldKey: r.fieldKey,
    anchor: r.anchor,
    occurrence: r.occurrence ?? 'first',
    valueType: r.valueType,
    maxDistanceChars: r.maxDistanceChars ?? 120,
    lineOffset: r.lineOffset ?? 0,
  }));

  const commonPayload = {
    name: clean.name,
    description: clean.description,
    fileTypes: clean.fileTypes,
    matchAll: clean.matchAll,
    matchAny: clean.matchAny ?? [],
    minMatchAny: clean.minMatchAny ?? 0,
    excludeAny: clean.excludeAny ?? [],
    rules: cleanRules,
    fingerprint,
    updatedAt: serverTimestamp(),
  };

  if (existing) {
    const path = `users/${uid}/extractionTemplates/${existing.id}`;
    try {
      await updateDoc(doc(requireFirestore(), 'users', uid, 'extractionTemplates', existing.id), commonPayload);
      return {
        ...clean,
        id: existing.id,
        fingerprint,
        hitCount: existing.hitCount ?? 0,
        createdAtIso: existing.createdAtIso ?? new Date().toISOString(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  }

  const id = generateSafeDocId('tpl');
  const path = `users/${uid}/extractionTemplates/${id}`;
  try {
    await setDoc(doc(requireFirestore(), 'users', uid, 'extractionTemplates', id), {
      ownerId: uid,
      source: 'learned',
      hitCount: 0,
      createdAt: serverTimestamp(),
      ...commonPayload,
    });
    return {
      ...clean,
      id,
      fingerprint,
      hitCount: 0,
      createdAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function incrementUserTemplateHitCount(
  uid: string,
  templateId: string
): Promise<void> {
  const path = `users/${uid}/extractionTemplates/${templateId}`;
  try {
    await updateDoc(doc(requireFirestore(), 'users', uid, 'extractionTemplates', templateId), {
      hitCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    // Non-fatal: hit telemetry should never block document extraction
    console.warn(`Failed to increment template hitCount at ${path}:`, error);
  }
}

export async function deleteUserExtractionTemplate(
  uid: string,
  templateId: string
): Promise<void> {
  const path = `users/${uid}/extractionTemplates/${templateId}`;
  try {
    await deleteDoc(doc(requireFirestore(), 'users', uid, 'extractionTemplates', templateId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

