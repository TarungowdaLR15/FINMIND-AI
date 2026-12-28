import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleAuthProvider = new GoogleAuthProvider();

export const signInWithGoogle = () => signInWithPopup(auth, googleAuthProvider);
export const logOut = () => signOut(auth);

// Deduplicate concurrent identical GET requests and enforce a bounded timeout to prevent hanging/looping calls
const inFlightGets = new Map<string, Promise<Response>>();
const DEFAULT_TIMEOUT_MS = 25_000;

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const method = (init.method || 'GET').toUpperCase();
  const isGet = method === 'GET' && !init.signal;

  if (isGet) {
    const existing = inFlightGets.get(input);
    if (existing) {
      return existing.then((res) => res.clone());
    }
  }

  const run = async (): Promise<Response> => {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) {
      throw new Error('Please sign in to continue.');
    }
    const token = await user.getIdToken();
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    if (typeof init.body === 'string' && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), DEFAULT_TIMEOUT_MS);
    const onExternalAbort = () => controller.abort();
    if (init.signal) {
      if (init.signal.aborted) {
        clearTimeout(timeoutId);
        controller.abort();
      } else {
        init.signal.addEventListener('abort', onExternalAbort, { once: true });
      }
    }

    try {
      return await fetch(input, { ...init, headers, signal: controller.signal });
    } finally {
      clearTimeout(timeoutId);
      if (init.signal) {
        init.signal.removeEventListener('abort', onExternalAbort);
      }
    }
  };

  if (!isGet) {
    return run();
  }

  const promise = run().finally(() => {
    inFlightGets.delete(input);
  });
  inFlightGets.set(input, promise);
  return promise.then((res) => res.clone());
}
