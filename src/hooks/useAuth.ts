import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { auth, isFirebaseConfigured, requireAuth } from '../lib/firebase';
import { fetchOwnerProfile, formatFirebaseErrorMessage } from '../services/firestoreService';
import type { OwnerProfile } from '../types';

export interface AuthState {
  loading: boolean;
  user: User | null;
  owner: OwnerProfile | null;
  unauthorized: boolean;
  authError: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  recheckAuthorization: () => Promise<void>;
}

export function useAuth(): AuthState {
  const [loading, setLoading] = useState<boolean>(isFirebaseConfigured);
  const [user, setUser] = useState<User | null>(null);
  const [owner, setOwner] = useState<OwnerProfile | null>(null);
  const [unauthorized, setUnauthorized] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const verifyOwner = useCallback(async (firebaseUser: User | null) => {
    if (!firebaseUser) {
      setUser(null);
      setOwner(null);
      setUnauthorized(false);
      setAuthError(null);
      setLoading(false);
      return;
    }

    setUser(firebaseUser);
    setAuthError(null);
    try {
      const profile = await fetchOwnerProfile(firebaseUser.uid);
      if (profile) {
        setOwner(profile);
        setUnauthorized(false);
      } else {
        setOwner(null);
        setUnauthorized(true);
      }
    } catch (err) {
      setOwner(null);
      setUnauthorized(false);
      setAuthError(formatFirebaseErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth) {
      setLoading(false);
      return;
    }
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setLoading(true);
      void verifyOwner(firebaseUser);
    });
    return unsub;
  }, [verifyOwner]);

  const signIn = useCallback(async (email: string, password: string) => {
    const firebaseAuth = requireAuth();
    setAuthError(null);
    await signInWithEmailAndPassword(firebaseAuth, email.trim(), password);
  }, []);

  const signOut = useCallback(async () => {
    if (!auth) return;
    await firebaseSignOut(auth);
  }, []);

  const recheckAuthorization = useCallback(async () => {
    setLoading(true);
    await verifyOwner(user);
  }, [user, verifyOwner]);

  return {
    loading,
    user,
    owner,
    unauthorized,
    authError,
    signIn,
    signOut,
    recheckAuthorization,
  };
}
