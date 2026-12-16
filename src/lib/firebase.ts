import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AppThemePreset,
  BankFormRecord,
  DriveVaultRecord,
  HaloAppState,
  SocialPlatformAccount,
  XpBreakdown,
} from '../types/halo';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: Array<{
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }>;
  };
}

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);

// Keep OAuth Workspace access token strictly in-memory (never persisted to localStorage/sessionStorage)
let cachedWorkspaceAccessToken: string | null = null;

const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/drive',
  'https://www.googleapis.com/auth/drive.activity',
  'https://www.googleapis.com/auth/drive.activity.readonly',
  'https://www.googleapis.com/auth/drive.appdata',
  'https://www.googleapis.com/auth/drive.apps.readonly',
  'https://www.googleapis.com/auth/drive.file',
  'https://www.googleapis.com/auth/drive.install',
  'https://www.googleapis.com/auth/drive.meet.readonly',
  'https://www.googleapis.com/auth/drive.metadata',
  'https://www.googleapis.com/auth/drive.metadata.readonly',
  'https://www.googleapis.com/auth/drive.photos.readonly',
  'https://www.googleapis.com/auth/drive.readonly',
  'https://www.googleapis.com/auth/drive.scripts',
  'https://www.googleapis.com/auth/forms.body',
  'https://www.googleapis.com/auth/forms.body.readonly',
  'https://www.googleapis.com/auth/forms.responses.readonly',
];

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testFirestoreConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

export function subscribeToAuth(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    if (!user) {
      cachedWorkspaceAccessToken = null;
    }
    callback(user);
  });
}

export async function signInWithGoogleWorkspace(): Promise<{
  user: User;
  accessToken: string | null;
}> {
  const provider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    provider.addScope(scope);
  }
  provider.setCustomParameters({ prompt: 'consent' });

  const result = await signInWithPopup(auth, provider);
  const credential = GoogleAuthProvider.credentialFromResult(result);
  cachedWorkspaceAccessToken = credential?.accessToken ?? null;
  return { user: result.user, accessToken: cachedWorkspaceAccessToken };
}

export function getCachedWorkspaceToken(): string | null {
  return cachedWorkspaceAccessToken;
}

export async function signOutGoogleWorkspace(): Promise<void> {
  cachedWorkspaceAccessToken = null;
  await signOut(auth);
}

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64) || 'default';
}

function sanitizeHandle(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  return `@${(cleaned || 'halomember').slice(0, 32)}`;
}

/**
 * Ensures /users/{uid} exists and syncs live financial + XP snapshot to /users/{uid}/accounts/primary.
 */
export async function syncHaloAccountToFirestore(
  user: User,
  state: HaloAppState,
  breakdown: XpBreakdown,
): Promise<void> {
  const uid = user.uid;
  const userRef = doc(db, 'users', uid);
  const accountRef = doc(db, 'users', uid, 'accounts', 'primary');
  const safeHandle = sanitizeHandle(state.handle);
  const safeDisplayName = (state.displayName || user.displayName || 'Halo Member').slice(0, 80);

  try {
    const existingProfile = await getDoc(userRef);
    if (!existingProfile.exists()) {
      await setDoc(userRef, {
        uid,
        handle: safeHandle,
        displayName: safeDisplayName,
        ...(user.email ? { email: user.email.slice(0, 160) } : {}),
        xpScore: Math.max(1, Math.min(10000, Math.round(breakdown.finalXp))),
        activeThemeId: sanitizeId(state.activeThemeId || 'halo-obsidian'),
        layoutDensity: state.layoutDensity || 'balanced',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(userRef, {
        handle: safeHandle,
        displayName: safeDisplayName,
        xpScore: Math.max(1, Math.min(10000, Math.round(breakdown.finalXp))),
        activeThemeId: sanitizeId(state.activeThemeId || 'halo-obsidian'),
        layoutDensity: state.layoutDensity || 'balanced',
        updatedAt: serverTimestamp(),
      });
    }

    const existingAccount = await getDoc(accountRef);
    const ledgerPayload = {
      handle: safeHandle,
      liquidBalanceCents: Math.max(0, Math.round(state.liquidBalanceCents)),
      activeDebtCents: Math.max(0, Math.round(state.activeDebtCents)),
      yieldPoolAllocatedCents: Math.max(0, Math.round(state.yieldPoolAllocatedCents)),
      fboPayDistributionLocked: Boolean(state.fboPayDistributionLocked),
      rtpCapableBank: Boolean(state.rtpCapableBank),
      slashedBondsXp: Math.max(0, Math.min(10000, Math.round(state.slashedBondsXp))),
      xpScore: Math.max(1, Math.min(10000, Math.round(breakdown.finalXp))),
      updatedAt: serverTimestamp(),
    };

    if (!existingAccount.exists()) {
      await setDoc(accountRef, {
        ownerId: uid,
        ...ledgerPayload,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(accountRef, ledgerPayload);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
  }
}

export async function saveSocialProfileToFirestore(
  user: User,
  account: SocialPlatformAccount,
): Promise<void> {
  const uid = user.uid;
  const docId = sanitizeId(account.id);
  const ref = doc(db, 'users', uid, 'socialProfiles', docId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        platform: account.platform,
        username: account.username.slice(0, 80),
        connected: account.connected,
        followers: Math.max(0, Math.round(account.followers)),
        authenticityPct: Math.max(0, Math.min(100, Math.round(account.humanAuthenticityPct))),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        username: account.username.slice(0, 80),
        connected: account.connected,
        followers: Math.max(0, Math.round(account.followers)),
        authenticityPct: Math.max(0, Math.min(100, Math.round(account.humanAuthenticityPct))),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/socialProfiles/${docId}`);
  }
}

export async function saveDesignThemeToFirestore(
  user: User,
  theme: AppThemePreset,
): Promise<void> {
  const uid = user.uid;
  const themeId = sanitizeId(theme.id);
  const ref = doc(db, 'users', uid, 'designThemes', themeId);
  try {
    await setDoc(ref, {
      ownerId: uid,
      name: theme.name.slice(0, 80),
      accentHex: theme.accentHex,
      secondaryHex: theme.secondaryHex,
      canvasHex: theme.canvasHex,
      surfaceHex: theme.surfaceHex,
      layoutDensity: theme.layoutDensity,
      ...(theme.sourceFileName ? { sourceFileName: theme.sourceFileName.slice(0, 160) } : {}),
      ...(theme.notes ? { notes: theme.notes.slice(0, 600) } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/designThemes/${themeId}`);
  }
}

export async function loadDesignThemesFromFirestore(user: User): Promise<AppThemePreset[]> {
  const uid = user.uid;
  try {
    const q = query(collection(db, 'users', uid, 'designThemes'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name || 'Saved Theme'),
        accentHex: String(data.accentHex || '#0052FF'),
        secondaryHex: String(data.secondaryHex || '#38BDF8'),
        canvasHex: String(data.canvasHex || '#05070B'),
        surfaceHex: String(data.surfaceHex || '#0E1117'),
        layoutDensity: (data.layoutDensity as AppThemePreset['layoutDensity']) || 'balanced',
        sourceFileName: data.sourceFileName ? String(data.sourceFileName) : undefined,
        notes: data.notes ? String(data.notes) : undefined,
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/designThemes`);
  }
}

export async function saveBankFormToFirestore(user: User, form: BankFormRecord): Promise<void> {
  const uid = user.uid;
  const docId = sanitizeId(form.id);
  const ref = doc(db, 'users', uid, 'bankForms', docId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        formId: sanitizeId(form.formId),
        title: form.title.slice(0, 140),
        workflowType: form.workflowType,
        responderUri: form.responderUri.slice(0, 400),
        responseCount: Math.max(0, Math.round(form.responseCount)),
        status: 'ACTIVE',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        title: form.title.slice(0, 140),
        responseCount: Math.max(0, Math.round(form.responseCount)),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${uid}/bankForms/${docId}`);
  }
}

export async function loadBankFormsFromFirestore(user: User): Promise<BankFormRecord[]> {
  const uid = user.uid;
  try {
    const q = query(collection(db, 'users', uid, 'bankForms'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        formId: String(data.formId || d.id),
        title: String(data.title || 'Halo Bank Form'),
        workflowType: (data.workflowType as BankFormRecord['workflowType']) || 'XP_VOUCH',
        responderUri: String(data.responderUri || ''),
        responseCount: Number(data.responseCount || 0),
        status: data.status === 'ARCHIVED' ? 'ARCHIVED' : 'ACTIVE',
        createdAtIso: new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/bankForms`);
  }
}

export async function saveDriveVaultItemToFirestore(
  user: User,
  item: DriveVaultRecord,
): Promise<void> {
  const uid = user.uid;
  const docId = sanitizeId(item.id);
  const ref = doc(db, 'users', uid, 'driveVaultItems', docId);
  try {
    await setDoc(ref, {
      ownerId: uid,
      driveFileId: sanitizeId(item.driveFileId),
      name: item.name.slice(0, 200),
      mimeType: item.mimeType.slice(0, 120),
      ...(item.webViewLink ? { webViewLink: item.webViewLink.slice(0, 500) } : {}),
      category: item.category,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/driveVaultItems/${docId}`);
  }
}

export async function loadDriveVaultItemsFromFirestore(user: User): Promise<DriveVaultRecord[]> {
  const uid = user.uid;
  try {
    const q = query(collection(db, 'users', uid, 'driveVaultItems'), where('ownerId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        driveFileId: String(data.driveFileId || d.id),
        name: String(data.name || 'Drive File'),
        mimeType: String(data.mimeType || 'application/octet-stream'),
        webViewLink: data.webViewLink ? String(data.webViewLink) : undefined,
        category: (data.category as DriveVaultRecord['category']) || 'DESIGN_MOODBOARD',
        createdAtIso: new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${uid}/driveVaultItems`);
  }
}

export async function saveLegalAgreementToFirestore(
  user: User,
  agreement: {
    agreementId: string;
    category: string;
    title: string;
    jurisdictionState: string;
    documentHash: string;
    pqcSignaturePreview: string;
    summary: string;
  },
): Promise<void> {
  const uid = user.uid;
  const docId = sanitizeId(agreement.agreementId);
  const ref = doc(db, 'users', uid, 'legalAgreements', docId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) return; // Append-only immutable legal record
    await setDoc(ref, {
      ownerId: uid,
      agreementId: docId,
      category: agreement.category,
      title: agreement.title.slice(0, 160),
      jurisdictionState: agreement.jurisdictionState.toUpperCase().slice(0, 2),
      documentHash: agreement.documentHash.slice(0, 128),
      pqcSignaturePreview: agreement.pqcSignaturePreview.slice(0, 128),
      summary: agreement.summary.slice(0, 500),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${uid}/legalAgreements/${docId}`);
  }
}
