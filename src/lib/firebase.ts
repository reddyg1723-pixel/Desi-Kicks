import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithPhoneNumber,
  RecaptchaVerifier,
  signOut,
  onAuthStateChanged,
  type Auth,
  type ConfirmationResult,
  type User,
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getStorage, type FirebaseStorage } from 'firebase/storage';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey &&
  firebaseConfig.projectId &&
  firebaseConfig.apiKey !== 'YOUR_API_KEY'
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let storage: FirebaseStorage | null = null;
let analytics: Analytics | null = null;

if (isFirebaseConfigured) {
  try {
    app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();
    auth = getAuth(app);
    db = getFirestore(app);
    storage = getStorage(app);

    // Initialize Google Analytics if supported in the browser environment
    if (typeof window !== 'undefined' && firebaseConfig.measurementId) {
      isSupported().then((supported) => {
        if (supported && app) {
          analytics = getAnalytics(app);
        }
      });
    }
  } catch (error) {
    console.warn('[Firebase] Initialization error:', error);
  }
} else {
  console.info('[Firebase] Running in mock mode. Add VITE_FIREBASE_* in your .env file to connect to GCP/Firebase.');
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

/**
 * Sign in using Google OAuth popup
 */
export async function signInWithGoogle(): Promise<User | null> {
  if (!auth) {
    throw new Error('Firebase Auth is not initialized. Please check your .env configuration.');
  }
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

/**
 * Phone sign-in, step 1: send a one-time SMS code.
 * Firebase requires a reCAPTCHA check against SMS abuse; the invisible widget only shows a
 * challenge when Firebase considers the request suspicious. `containerId` must be an element
 * that stays mounted while the code is being sent.
 */
let recaptchaVerifier: RecaptchaVerifier | null = null;

export function resetPhoneRecaptcha() {
  recaptchaVerifier?.clear();
  recaptchaVerifier = null;
}

export async function sendPhoneSignInCode(
  phoneE164: string,
  containerId: string
): Promise<ConfirmationResult> {
  if (!auth) {
    throw new Error('Firebase Auth is not initialized. Please check your .env configuration.');
  }
  auth.useDeviceLanguage();
  if (!recaptchaVerifier) {
    recaptchaVerifier = new RecaptchaVerifier(auth, containerId, { size: 'invisible' });
  }
  try {
    return await signInWithPhoneNumber(auth, phoneE164, recaptchaVerifier);
  } catch (error) {
    // A used/failed verifier can't be reused — start fresh on the next attempt.
    resetPhoneRecaptcha();
    throw error;
  }
}

/**
 * Sign out of Firebase session
 */
export async function logOut(): Promise<void> {
  if (!auth) return;
  await signOut(auth);
}

export { app, auth, db, storage, analytics, onAuthStateChanged, type User, type ConfirmationResult };
