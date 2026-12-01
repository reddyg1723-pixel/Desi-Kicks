/* eslint-disable react-refresh/only-export-components */
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import {
  auth,
  isFirebaseConfigured,
  signInWithGoogle as firebaseSignInWithGoogle,
  sendPhoneSignInCode,
  logOut as firebaseLogOut,
  onAuthStateChanged,
  type ConfirmationResult,
  type User,
} from '../lib/firebase';

interface AuthContextType {
  currentUser: User | null;
  loading: boolean;
  isFirebaseConfigured: boolean;
  signInWithGoogle: () => Promise<void>;
  /** Sends an SMS code to a 10-digit Indian mobile number. `recaptchaContainerId` must stay mounted. */
  sendPhoneCode: (mobile10: string, recaptchaContainerId: string) => Promise<void>;
  /** Confirms the 6-digit SMS code and signs the user in. */
  verifyPhoneCode: (code: string) => Promise<void>;
  logOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(() => Boolean(auth));

  useEffect(() => {
    if (!auth) {
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setCurrentUser(user);
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const handleSignInWithGoogle = async () => {
    try {
      await firebaseSignInWithGoogle();
    } catch (error) {
      console.error('Google Sign-In failed:', error);
      throw error;
    }
  };

  const phoneConfirmation = useRef<ConfirmationResult | null>(null);

  const sendPhoneCode = async (mobile10: string, recaptchaContainerId: string) => {
    phoneConfirmation.current = await sendPhoneSignInCode(`+91${mobile10}`, recaptchaContainerId);
  };

  const verifyPhoneCode = async (code: string) => {
    if (!phoneConfirmation.current) {
      throw Object.assign(new Error('No code was requested.'), { code: 'auth/missing-verification-id' });
    }
    await phoneConfirmation.current.confirm(code);
    phoneConfirmation.current = null;
  };

  const handleLogOut = async () => {
    try {
      await firebaseLogOut();
    } catch (error) {
      console.error('Sign out failed:', error);
      throw error;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        loading,
        isFirebaseConfigured,
        signInWithGoogle: handleSignInWithGoogle,
        sendPhoneCode,
        verifyPhoneCode,
        logOut: handleLogOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
