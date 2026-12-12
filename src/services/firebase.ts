import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';
import { getAuth, RecaptchaVerifier } from 'firebase/auth';
import {
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  setLogLevel,
} from 'firebase/firestore';
import appletFirebaseConfig from '../../firebase-applet-config.json';

/**
 * ============================================================================
 * Firebase Project Configuration (`src/services/firebase.ts`)
 * ============================================================================
 * How to connect your own Firebase project:
 *
 * Option A (Recommended for Vite / AI Studio / Android builds):
 *   Paste your keys into `firebase-applet-config.json` in the project root
 *   or set `VITE_FIREBASE_*` variables in `.env`.
 *
 * Option B (Direct manual replacement):
 *   Replace the placeholder values below (`YOUR_API_KEY`, etc.) with your keys
 *   from Firebase Console -> Project Settings -> Your Apps -> Web App:
 */
const MANUAL_FIREBASE_CONFIG = {
  apiKey: 'YOUR_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
  appId: 'YOUR_APP_ID',
};

function isConfiguredValue(value: string | undefined): value is string {
  return Boolean(value && value.trim() !== '' && !value.includes('YOUR_'));
}

// Suppress noisy internal WebChannel 10s timeout logs; explicit app errors are handled via handleFirestoreError
setLogLevel('silent');

const envConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY as string | undefined,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN as string | undefined,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID as string | undefined,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET as string | undefined,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID as string | undefined,
  appId: import.meta.env.VITE_FIREBASE_APP_ID as string | undefined,
  firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID as string | undefined,
};

const firebaseConfig = {
  apiKey: isConfiguredValue(MANUAL_FIREBASE_CONFIG.apiKey)
    ? MANUAL_FIREBASE_CONFIG.apiKey
    : isConfiguredValue(envConfig.apiKey)
    ? envConfig.apiKey
    : appletFirebaseConfig.apiKey,
  authDomain: isConfiguredValue(MANUAL_FIREBASE_CONFIG.authDomain)
    ? MANUAL_FIREBASE_CONFIG.authDomain
    : isConfiguredValue(envConfig.authDomain)
    ? envConfig.authDomain
    : appletFirebaseConfig.authDomain,
  projectId: isConfiguredValue(MANUAL_FIREBASE_CONFIG.projectId)
    ? MANUAL_FIREBASE_CONFIG.projectId
    : isConfiguredValue(envConfig.projectId)
    ? envConfig.projectId
    : appletFirebaseConfig.projectId,
  storageBucket: isConfiguredValue(MANUAL_FIREBASE_CONFIG.storageBucket)
    ? MANUAL_FIREBASE_CONFIG.storageBucket
    : isConfiguredValue(envConfig.storageBucket)
    ? envConfig.storageBucket
    : appletFirebaseConfig.storageBucket,
  messagingSenderId: isConfiguredValue(MANUAL_FIREBASE_CONFIG.messagingSenderId)
    ? MANUAL_FIREBASE_CONFIG.messagingSenderId
    : isConfiguredValue(envConfig.messagingSenderId)
    ? envConfig.messagingSenderId
    : appletFirebaseConfig.messagingSenderId,
  appId: isConfiguredValue(MANUAL_FIREBASE_CONFIG.appId)
    ? MANUAL_FIREBASE_CONFIG.appId
    : isConfiguredValue(envConfig.appId)
    ? envConfig.appId
    : appletFirebaseConfig.appId,
  measurementId: appletFirebaseConfig.measurementId || 'G-ZLL9HH4B0E',
};

const app = initializeApp(firebaseConfig);

export const analyticsPromise: Promise<Analytics | null> =
  typeof window !== 'undefined'
    ? isSupported()
        .then((supported) => (supported ? getAnalytics(app) : null))
        .catch(() => null)
    : Promise.resolve(null);

export const FIRESTORE_DATABASE_ID =
  (isConfiguredValue(envConfig.firestoreDatabaseId) ? envConfig.firestoreDatabaseId : '') ||
  (appletFirebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  'ai-studio-51b10a36-798d-489b-bc87-56734e3875a0';

function createFirestoreInstance() {
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
        experimentalAutoDetectLongPolling: true,
        ignoreUndefinedProperties: true,
      },
      FIRESTORE_DATABASE_ID
    );
  } catch {
    return initializeFirestore(
      app,
      {
        localCache: memoryLocalCache(),
        experimentalAutoDetectLongPolling: true,
        ignoreUndefinedProperties: true,
      },
      FIRESTORE_DATABASE_ID
    );
  }
}

export const db = createFirestoreInstance();
export const auth = getAuth(app);
auth.languageCode = 'ar';

let activeRecaptchaVerifier: RecaptchaVerifier | null = null;
let activeRecaptchaContainerId: string | null = null;

/**
 * Safely clears any previously rendered RecaptchaVerifier instance so SMS retries
 * never throw "reCAPTCHA has already been rendered in this element".
 */
export function clearRecaptchaVerifier(): void {
  if (activeRecaptchaVerifier) {
    try {
      activeRecaptchaVerifier.clear();
    } catch {
      // Ignore cleanup errors if DOM node already unmounted
    }
    activeRecaptchaVerifier = null;
  }
  if (activeRecaptchaContainerId && typeof document !== 'undefined') {
    const el = document.getElementById(activeRecaptchaContainerId);
    if (el) {
      el.innerHTML = '';
    }
  }
  activeRecaptchaContainerId = null;
}

/**
 * Initializes and returns a Firebase RecaptchaVerifier bound to the given DOM container ID.
 */
export function createRecaptchaVerifier(
  containerId: string,
  size: 'invisible' | 'normal' = 'invisible'
): RecaptchaVerifier {
  clearRecaptchaVerifier();
  activeRecaptchaContainerId = containerId;
  activeRecaptchaVerifier = new RecaptchaVerifier(auth, containerId, {
    size,
    callback: () => {
      // reCAPTCHA verified automatically before sending SMS OTP
    },
    'expired-callback': () => {
      clearRecaptchaVerifier();
    },
  });
  return activeRecaptchaVerifier;
}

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
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function isPermissionError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code)
      : '';
  const msg = error instanceof Error ? error.message : String(error);
  return (
    code === 'permission-denied' ||
    msg.includes('Missing or insufficient permissions') ||
    msg.includes('PERMISSION_DENIED')
  );
}

export function isOfflineOrTimeoutError(error: unknown): boolean {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: string }).code)
      : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    code === 'unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('timeout') ||
    msg.includes('failed to fetch') ||
    msg.includes('network')
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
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
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return;
  }
  try {
    await fetch(
      `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${FIRESTORE_DATABASE_ID}/documents/test/connection?key=${firebaseConfig.apiKey}`,
      { method: 'GET' }
    );
  } catch {
    // Ignore transient network errors during startup probe
  }
}

void testConnection();
