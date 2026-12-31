import { getApps, initializeApp, FirebaseApp } from 'firebase/app';
import {
  Auth,
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  inMemoryPersistence,
  setPersistence,
} from 'firebase/auth';
import { doc, Firestore, getDocFromServer, getFirestore } from 'firebase/firestore';
import appletConfig from '../../../firebase-applet-config.json';

export const BOOTSTRAP_ADMIN_EMAIL = 'sammyayodele19@gmail.com';

const resolvedConfig = {
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim() || appletConfig.projectId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim() || appletConfig.appId,
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim() || appletConfig.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim() || appletConfig.authDomain,
  firestoreDatabaseId:
    import.meta.env.VITE_FIREBASE_DATABASE_ID?.trim() || appletConfig.firestoreDatabaseId,
  storageBucket:
    import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim() || appletConfig.storageBucket,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim() || appletConfig.messagingSenderId,
};

export const firebaseConfigInfo = {
  projectId: resolvedConfig.projectId,
  authDomain: resolvedConfig.authDomain,
  databaseId: resolvedConfig.firestoreDatabaseId || '(default)',
};

/**
 * Returns true when Firebase Auth is configured on the same hostname as the app
 * (e.g. via Vercel `/__/auth/*` proxy with VITE_FIREBASE_AUTH_DOMAIN=lofi-quest-frlp.vercel.app).
 * Same-origin authDomain allows `signInWithRedirect` to work reliably under iOS Safari ITP.
 */
export function isSameOriginAuthDomain(): boolean {
  if (typeof window === 'undefined') return false;
  return resolvedConfig.authDomain.toLowerCase() === window.location.hostname.toLowerCase();
}

/**
 * Detects iPhone/iPad WebKit browsers or installed Home Screen standalone web apps
 * where popup windows may be blocked or restricted.
 */
export function isIosSafariOrStandalone(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const nav = navigator as Navigator & { standalone?: boolean };
  const isStandalone =
    Boolean(nav.standalone) || window.matchMedia?.('(display-mode: standalone)')?.matches === true;
  return isIos || isStandalone;
}

const app: FirebaseApp = getApps().length > 0 ? getApps()[0] : initializeApp(resolvedConfig);

export const db: Firestore =
  resolvedConfig.firestoreDatabaseId && resolvedConfig.firestoreDatabaseId !== '(default)'
    ? getFirestore(app, resolvedConfig.firestoreDatabaseId)
    : getFirestore(app);

export const auth: Auth = getAuth(app);

// Safari private browsing and restricted iframes can throw on IndexedDB persistence.
// Gracefully degrade to localStorage, then in-memory persistence so startup never crashes.
if (typeof window !== 'undefined') {
  void setPersistence(auth, indexedDBLocalPersistence)
    .catch(() => setPersistence(auth, browserLocalPersistence))
    .catch(() => setPersistence(auth, inMemoryPersistence))
    .catch(() => {
      // Non-fatal: Firebase Auth will keep its default memory session.
    });
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let connectionTested = false;

export async function testConnection(): Promise<void> {
  if (connectionTested) return;
  connectionTested = true;
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
    // Permission denied confirms Firestore is reachable and enforcing rules.
  }
}
