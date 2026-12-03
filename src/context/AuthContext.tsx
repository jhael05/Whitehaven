import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  signInWithPopup,
  signOut,
  onAuthStateChanged,
  serverTimestamp,
  isBootstrappedAdminEmail,
  OperationType,
  handleFirestoreError,
  stripUndefined,
  FirebaseUser,
} from '../firebase';
import { User, AccountRecord } from '../types/cafe';

interface AuthResponse {
  success: boolean;
  error?: string;
  user?: User;
}

interface AuthContextType {
  user: User | null;
  firebaseUser: FirebaseUser | null;
  isAuthReady: boolean;
  isAuthenticated: boolean;
  isAdmin: boolean;
  adminRole: 'super_admin' | 'admin' | 'staff' | null;
  registeredAccounts: AccountRecord[];
  signInWithGoogle: () => Promise<AuthResponse>;
  loginWithCredentials: (emailOrContact: string, password: string) => AuthResponse;
  registerAccount: (
    name: string,
    emailOrContact: string,
    password: string,
    provider?: AccountRecord['provider']
  ) => AuthResponse;
  loginWithSocialAccount: (
    provider: 'google' | 'facebook' | 'instagram' | 'tiktok',
    emailOrContact: string,
    name: string
  ) => AuthResponse;
  logout: () => void;
  requestPasswordResetOtp: (emailOrContact: string) => {
    success: boolean;
    otp?: string;
    error?: string;
  };
  resetPasswordWithOtp: (
    emailOrContact: string,
    enteredOtp: string,
    expectedOtp: string,
    newPassword: string
  ) => AuthResponse;
  updateUserProfile: (updates: Partial<User>) => AuthResponse;
  changePassword: (oldPassword: string, newPassword: string) => AuthResponse;
  saveDefaultAddress: (address: User['defaultAddress']) => void;
  setUserTheme: (themeId: User['selectedTheme']) => void;
  addLoyaltyStamp: (count?: number) => void;
  setStampsCount: (count: number) => void;
  claimLoyaltyReward: () => boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const SESSION_STORAGE_KEY = 'white_haven_user_session_clean';
const ACCOUNTS_STORAGE_KEY = 'white_haven_registered_accounts_clean';

const sanitizeAvatar = (url?: string): string | undefined => {
  if (!url) return undefined;
  if (url.includes('images.unsplash.com') || url.includes('unsplash.com')) {
    return undefined;
  }
  return url;
};

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [isAdminDocPresent, setIsAdminDocPresent] = useState(false);
  const [adminRole, setAdminRole] = useState<'super_admin' | 'admin' | 'staff' | null>(null);
  const googleSignInPendingRef = useRef(false);

  // Local registered accounts for email/social legacy flows
  const [registeredAccounts, setRegisteredAccounts] = useState<AccountRecord[]>(() => {
    try {
      const saved = localStorage.getItem(ACCOUNTS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.map((acc: AccountRecord) => ({
            ...acc,
            avatarUrl: sanitizeAvatar(acc.avatarUrl),
          }));
        }
      }
    } catch {
      // fallback
    }
    return [];
  });

  useEffect(() => {
    localStorage.setItem(ACCOUNTS_STORAGE_KEY, JSON.stringify(registeredAccounts));
  }, [registeredAccounts]);

  const [user, setUser] = useState<User | null>(() => {
    try {
      const saved = localStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && parsed.id && parsed.name && parsed.emailOrContact) {
          return {
            ...parsed,
            avatarUrl: sanitizeAvatar(parsed.avatarUrl),
          };
        }
      }
    } catch {
      // fallback
    }
    return null;
  });

  useEffect(() => {
    if (user) {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(user));
    } else {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  }, [user]);

  const isBootstrappedAdmin = Boolean(
    firebaseUser?.emailVerified && isBootstrappedAdminEmail(firebaseUser?.email)
  );

  const isAdmin = Boolean(isBootstrappedAdmin || isAdminDocPresent);

  // Listen to Firebase Auth state & sync Firestore user profile + admin role
  useEffect(() => {
    let unsubProfile: (() => void) | null = null;
    let unsubPrivate: (() => void) | null = null;
    let unsubAdmin: (() => void) | null = null;
    let authEpoch = 0;
    let isDisposed = false;

    const cleanupSubListeners = () => {
      if (unsubProfile) {
        unsubProfile();
        unsubProfile = null;
      }
      if (unsubPrivate) {
        unsubPrivate();
        unsubPrivate = null;
      }
      if (unsubAdmin) {
        unsubAdmin();
        unsubAdmin = null;
      }
    };

    const unsubAuth = onAuthStateChanged(auth, async (fbUser) => {
      const currentEpoch = ++authEpoch;
      cleanupSubListeners();

      setFirebaseUser(fbUser);

      if (!fbUser) {
        setIsAdminDocPresent(false);
        setAdminRole(null);
        setIsAuthReady(true);
        return;
      }

      const isBootstrap = Boolean(
        fbUser.emailVerified && isBootstrappedAdminEmail(fbUser.email)
      );
      if (isBootstrap) {
        setAdminRole('super_admin');
      }

      // Listen to /admins/{uid}
      unsubAdmin = onSnapshot(
        doc(db, 'admins', fbUser.uid),
        (snap) => {
          if (isDisposed || currentEpoch !== authEpoch) return;
          if (snap.exists()) {
            const data = snap.data();
            setIsAdminDocPresent(true);
            setAdminRole(
              isBootstrap
                ? 'super_admin'
                : (data.role as 'super_admin' | 'admin' | 'staff') || 'admin'
            );
          } else {
            setIsAdminDocPresent(false);
            setAdminRole(isBootstrap ? 'super_admin' : null);
          }
        },
        () => {
          if (isDisposed || currentEpoch !== authEpoch) return;
          setIsAdminDocPresent(false);
          setAdminRole(isBootstrap ? 'super_admin' : null);
        }
      );

      // Ensure /users/{uid} and /users/{uid}/private/info exist if verified
      if (fbUser.emailVerified) {
        const userRef = doc(db, 'users', fbUser.uid);
        const privateRef = doc(db, 'users', fbUser.uid, 'private', 'info');
        const todayDate = new Date().toISOString().split('T')[0];

        try {
          const snap = await getDoc(userRef);
          if (isDisposed || currentEpoch !== authEpoch) return;
          if (!snap.exists()) {
            await setDoc(userRef, {
              uid: fbUser.uid,
              displayName: (
                fbUser.displayName?.trim() ||
                fbUser.email?.split('@')[0] ||
                'Guest'
              ).slice(0, 120),
              stampsCount: 1,
              provider: 'google',
              memberSince: todayDate,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }

          const privSnap = await getDoc(privateRef);
          if (isDisposed || currentEpoch !== authEpoch) return;
          if (!privSnap.exists()) {
            await setDoc(privateRef, {
              uid: fbUser.uid,
              email: (fbUser.email || 'user@whitehaven.cafe').slice(0, 200),
              updatedAt: serverTimestamp(),
            });
          }
        } catch (error) {
          console.warn('Firestore profile bootstrap warning:', error);
        }

        if (isDisposed || currentEpoch !== authEpoch) return;

        // Subscribe to live profile updates (e.g. Admin updating loyalty stamps)
        unsubProfile = onSnapshot(
          userRef,
          (snap) => {
            if (isDisposed || currentEpoch !== authEpoch) return;
            if (snap.exists()) {
              const data = snap.data();
              setUser((prev) => ({
                id: fbUser.uid,
                name: String(data.displayName || fbUser.displayName || 'Guest'),
                emailOrContact: fbUser.email || prev?.emailOrContact || '',
                phoneNumber: prev?.phoneNumber,
                provider: 'google',
                avatarUrl: sanitizeAvatar(fbUser.photoURL || prev?.avatarUrl),
                stampsCount: typeof data.stampsCount === 'number' ? data.stampsCount : 1,
                selectedTheme: data.selectedTheme || prev?.selectedTheme,
                defaultAddress: prev?.defaultAddress,
                memberSince: data.memberSince || todayDate,
              }));
            }
          },
          (error) => {
            if (isDisposed || currentEpoch !== authEpoch) return;
            handleFirestoreError(error, OperationType.GET, `users/${fbUser.uid}`);
          }
        );

        unsubPrivate = onSnapshot(
          privateRef,
          (snap) => {
            if (isDisposed || currentEpoch !== authEpoch) return;
            if (snap.exists()) {
              const priv = snap.data();
              setUser((prev) =>
                prev
                  ? {
                      ...prev,
                      phoneNumber: priv.phoneNumber || prev.phoneNumber,
                      defaultAddress: priv.defaultAddress || prev.defaultAddress,
                    }
                  : prev
              );
            }
          },
          (error) => {
            if (isDisposed || currentEpoch !== authEpoch) return;
            handleFirestoreError(error, OperationType.GET, `users/${fbUser.uid}/private/info`);
          }
        );
      }

      if (!isDisposed && currentEpoch === authEpoch) {
        setIsAuthReady(true);
      }
    });

    return () => {
      isDisposed = true;
      unsubAuth();
      cleanupSubListeners();
    };
  }, []);

  const signInWithGoogle = async (): Promise<AuthResponse> => {
    if (googleSignInPendingRef.current) {
      return {
        success: false,
        error: 'Google sign-in popup is already open. Please finish signing in there.',
      };
    }
    googleSignInPendingRef.current = true;
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const fbUser = cred.user;
      const todayDate = new Date().toISOString().split('T')[0];

      const resolvedName =
        fbUser.displayName?.trim() || fbUser.email?.split('@')[0] || 'White Haven Guest';
      const fallbackUser: User = {
        id: fbUser.uid,
        name: resolvedName,
        emailOrContact: fbUser.email || '',
        provider: 'google',
        avatarUrl: sanitizeAvatar(fbUser.photoURL || undefined),
        stampsCount: 1,
        memberSince: todayDate,
      };
      setUser((prev) =>
        prev && prev.id === fbUser.uid
          ? {
              ...prev,
              name: resolvedName,
              emailOrContact: fbUser.email || prev.emailOrContact,
              provider: 'google',
              avatarUrl: sanitizeAvatar(fbUser.photoURL || prev.avatarUrl),
            }
          : fallbackUser
      );
      return { success: true, user: fallbackUser };
    } catch (error: unknown) {
      const errObj = error as { code?: string; message?: string };
      const code = errObj?.code || '';
      console.error('Google Sign-In error:', code, errObj?.message);

      let msg = errObj?.message || 'Unable to sign in with Google.';
      if (code === 'auth/popup-closed-by-user') {
        msg = 'Google sign-in popup was closed before finishing.';
      } else if (code === 'auth/cancelled-popup-request') {
        msg = 'Previous Google sign-in request was cancelled. Please try again once.';
      } else if (code === 'auth/popup-blocked') {
        msg =
          'Browser blocked the Google sign-in popup. Please allow popups for this site and try again.';
      } else if (code === 'auth/unauthorized-domain') {
        const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
        msg = `Domain "${host}" is not yet authorized in Firebase Authentication. Add "${host}" under Firebase Console → Authentication → Settings → Authorized domains.`;
      } else if (code === 'auth/operation-not-allowed') {
        msg =
          'Google Sign-In provider is disabled in Firebase Console. Enable Google under Authentication → Sign-in method.';
      } else if (code === 'auth/network-request-failed') {
        msg = 'Network error while connecting to Google Firebase. Please check your internet connection.';
      } else if (code === 'auth/account-exists-with-different-credential') {
        msg = 'An account already exists with this email using a different sign-in method.';
      } else if (code === 'auth/internal-error') {
        msg =
          'Google sign-in encountered a temporary browser popup error. Please ensure third-party cookies/popups are allowed and retry.';
      }

      return { success: false, error: msg };
    } finally {
      googleSignInPendingRef.current = false;
    }
  };

  const normalizeIdentifier = (val: string) => {
    const trimmed = val.trim();
    if (trimmed.includes('@')) {
      return trimmed.toLowerCase();
    }
    return trimmed.replace(/[\s\-()]/g, '');
  };

  const loginWithCredentials = (emailOrContact: string, password: string): AuthResponse => {
    const normId = normalizeIdentifier(emailOrContact);
    if (!normId) {
      return { success: false, error: 'Please enter your registered email address or contact number.' };
    }
    if (!password) {
      return { success: false, error: 'Please enter your password.' };
    }

    const found = registeredAccounts.find(
      (acc) => normalizeIdentifier(acc.emailOrContact) === normId
    );

    if (!found) {
      return {
        success: false,
        error: `No account found for "${emailOrContact}". Please register your real account under SIGN UP first.`,
      };
    }

    if (found.password !== password) {
      return {
        success: false,
        error: 'Incorrect password. Please verify your password or use Forgot Password.',
      };
    }

    const activeUser: User = {
      id: found.id,
      name: found.name,
      emailOrContact: found.emailOrContact,
      phoneNumber: found.phoneNumber,
      provider: found.provider,
      avatarUrl: sanitizeAvatar(found.avatarUrl),
      stampsCount: found.stampsCount,
      selectedTheme: found.selectedTheme,
      defaultAddress: found.defaultAddress,
      memberSince: found.createdAt,
    };

    setUser(activeUser);
    return { success: true, user: activeUser };
  };

  const registerAccount = (
    name: string,
    emailOrContact: string,
    password: string,
    provider: AccountRecord['provider'] = 'email'
  ): AuthResponse => {
    const trimmedName = name.trim();
    const normId = normalizeIdentifier(emailOrContact);

    if (!trimmedName || trimmedName.length < 2) {
      return { success: false, error: 'Please enter your complete real name.' };
    }
    if (!normId) {
      return { success: false, error: 'Please enter a valid email address or contact number.' };
    }
    if (!password || password.length < 6) {
      return { success: false, error: 'Password must be at least 6 characters long.' };
    }

    const existing = registeredAccounts.find(
      (acc) => normalizeIdentifier(acc.emailOrContact) === normId
    );

    if (existing) {
      return {
        success: false,
        error: `An account with "${emailOrContact}" already exists. Please Log In instead.`,
      };
    }

    const todayDate = new Date().toISOString().split('T')[0];
    const newAccount: AccountRecord = {
      id: `acc_${Date.now()}`,
      name: trimmedName,
      emailOrContact: emailOrContact.trim(),
      password,
      provider,
      avatarUrl: undefined,
      stampsCount: 1,
      createdAt: todayDate,
    };

    setRegisteredAccounts((prev) => [newAccount, ...prev]);

    const activeUser: User = {
      id: newAccount.id,
      name: newAccount.name,
      emailOrContact: newAccount.emailOrContact,
      provider: newAccount.provider,
      avatarUrl: undefined,
      stampsCount: newAccount.stampsCount,
      memberSince: todayDate,
    };

    setUser(activeUser);
    return { success: true, user: activeUser };
  };

  const loginWithSocialAccount = (
    provider: 'google' | 'facebook' | 'instagram' | 'tiktok',
    emailOrContact: string,
    name: string
  ): AuthResponse => {
    const normId = normalizeIdentifier(emailOrContact);
    const trimmedName = name.trim();

    if (!normId) {
      return { success: false, error: `Please enter your ${provider.toUpperCase()} email or handle.` };
    }
    if (!trimmedName) {
      return { success: false, error: 'Please enter your account name.' };
    }

    const existing = registeredAccounts.find(
      (acc) => normalizeIdentifier(acc.emailOrContact) === normId
    );

    if (existing) {
      const activeUser: User = {
        id: existing.id,
        name: existing.name,
        emailOrContact: existing.emailOrContact,
        phoneNumber: existing.phoneNumber,
        provider,
        avatarUrl: sanitizeAvatar(existing.avatarUrl),
        stampsCount: existing.stampsCount,
        selectedTheme: existing.selectedTheme,
        defaultAddress: existing.defaultAddress,
        memberSince: existing.createdAt,
      };
      setUser(activeUser);
      return { success: true, user: activeUser };
    }

    const todayDate = new Date().toISOString().split('T')[0];
    const newAccount: AccountRecord = {
      id: `acc_${provider}_${Date.now()}`,
      name: trimmedName,
      emailOrContact: emailOrContact.trim(),
      password: `social_auth_${Date.now()}`,
      provider,
      avatarUrl: undefined,
      stampsCount: 1,
      createdAt: todayDate,
    };

    setRegisteredAccounts((prev) => [newAccount, ...prev]);

    const activeUser: User = {
      id: newAccount.id,
      name: newAccount.name,
      emailOrContact: newAccount.emailOrContact,
      provider: newAccount.provider,
      avatarUrl: undefined,
      stampsCount: newAccount.stampsCount,
      memberSince: todayDate,
    };

    setUser(activeUser);
    return { success: true, user: activeUser };
  };

  const requestPasswordResetOtp = (emailOrContact: string) => {
    const normId = normalizeIdentifier(emailOrContact);
    if (!normId) {
      return { success: false, error: 'Please enter your registered email address or contact number.' };
    }

    const found = registeredAccounts.find(
      (acc) => normalizeIdentifier(acc.emailOrContact) === normId
    );

    if (!found) {
      return {
        success: false,
        error: `No registered account found for "${emailOrContact}". You must be a registered member.`,
      };
    }

    const generatedOtp = Math.floor(100000 + Math.random() * 900000).toString();
    return { success: true, otp: generatedOtp };
  };

  const resetPasswordWithOtp = (
    emailOrContact: string,
    enteredOtp: string,
    expectedOtp: string,
    newPassword: string
  ): AuthResponse => {
    if (!enteredOtp || enteredOtp.trim() !== expectedOtp.trim()) {
      return { success: false, error: 'Invalid OTP code! Verification failed. Please enter the correct code.' };
    }

    if (!newPassword || newPassword.length < 6) {
      return { success: false, error: 'New password must be at least 6 characters long.' };
    }

    const normId = normalizeIdentifier(emailOrContact);
    let updatedUser: User | null = null;
    let found = false;

    setRegisteredAccounts((prev) =>
      prev.map((acc) => {
        if (normalizeIdentifier(acc.emailOrContact) === normId) {
          found = true;
          const updated = { ...acc, password: newPassword };
          updatedUser = {
            id: updated.id,
            name: updated.name,
            emailOrContact: updated.emailOrContact,
            provider: updated.provider,
            avatarUrl: updated.avatarUrl,
            stampsCount: updated.stampsCount,
          };
          return updated;
        }
        return acc;
      })
    );

    if (!found) {
      return { success: false, error: 'Account not found in database.' };
    }

    if (updatedUser) {
      setUser(updatedUser);
    }

    return { success: true, user: updatedUser || undefined };
  };

  const logout = () => {
    setUser(null);
    localStorage.removeItem(SESSION_STORAGE_KEY);
    if (auth.currentUser) {
      signOut(auth).catch((err) => console.warn('Sign out error:', err));
    }
  };

  const syncStampsToCloud = async (nextCount: number) => {
    if (!firebaseUser || !firebaseUser.emailVerified) return;
    const path = `users/${firebaseUser.uid}`;
    try {
      await updateDoc(doc(db, 'users', firebaseUser.uid), {
        stampsCount: nextCount,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      console.warn('Stamp sync skipped:', error);
    }
    void path;
  };

  const addLoyaltyStamp = (count = 1) => {
    if (!user) return;
    const newCount = Math.min(8, (user.stampsCount || 0) + count);
    setUser((prev) => (prev ? { ...prev, stampsCount: newCount } : null));
    setRegisteredAccounts((prev) =>
      prev.map((acc) => (acc.id === user.id ? { ...acc, stampsCount: newCount } : acc))
    );
    void syncStampsToCloud(newCount);
  };

  const setStampsCount = (count: number) => {
    if (!user) return;
    const clamped = Math.max(0, Math.min(8, count));
    setUser((prev) => (prev ? { ...prev, stampsCount: clamped } : null));
    setRegisteredAccounts((prev) =>
      prev.map((acc) => (acc.id === user.id ? { ...acc, stampsCount: clamped } : acc))
    );
    void syncStampsToCloud(clamped);
  };

  const updateUserProfile = (updates: Partial<User>): AuthResponse => {
    if (!user) return { success: false, error: 'You must be logged in to update your profile.' };

    const updatedUser: User = {
      ...user,
      ...updates,
      avatarUrl: updates.avatarUrl !== undefined ? sanitizeAvatar(updates.avatarUrl) : user.avatarUrl,
    };

    setUser(updatedUser);
    setRegisteredAccounts((prev) =>
      prev.map((acc) => {
        if (acc.id === user.id) {
          return {
            ...acc,
            name: updatedUser.name,
            phoneNumber: updatedUser.phoneNumber,
            avatarUrl: updatedUser.avatarUrl,
            selectedTheme: updatedUser.selectedTheme,
            defaultAddress: updatedUser.defaultAddress,
          };
        }
        return acc;
      })
    );

    if (firebaseUser && firebaseUser.emailVerified) {
      const publicUpdates = stripUndefined({
        displayName: updatedUser.name.slice(0, 120),
        selectedTheme: updatedUser.selectedTheme,
        updatedAt: serverTimestamp(),
      });
      updateDoc(doc(db, 'users', firebaseUser.uid), publicUpdates).catch((err) =>
        console.warn('Public profile sync error:', err)
      );

      if (updates.phoneNumber !== undefined || updates.defaultAddress !== undefined) {
        const privUpdates = stripUndefined({
          phoneNumber: updatedUser.phoneNumber?.slice(0, 40),
          defaultAddress: updatedUser.defaultAddress,
          updatedAt: serverTimestamp(),
        });
        updateDoc(doc(db, 'users', firebaseUser.uid, 'private', 'info'), privUpdates).catch((err) =>
          console.warn('Private info sync error:', err)
        );
      }
    }

    return { success: true, user: updatedUser };
  };

  const changePassword = (oldPassword: string, newPassword: string): AuthResponse => {
    if (!user) return { success: false, error: 'You must be logged in to change your password.' };

    const account = registeredAccounts.find((acc) => acc.id === user.id);
    if (!account) return { success: false, error: 'Account record not found.' };

    const isSocialDefault = account.password.startsWith('social_auth_');
    if (!isSocialDefault && account.password !== oldPassword) {
      return { success: false, error: 'Current password is incorrect. Please try again.' };
    }

    if (!newPassword || newPassword.length < 6) {
      return { success: false, error: 'New password must be at least 6 characters long.' };
    }

    setRegisteredAccounts((prev) =>
      prev.map((acc) => (acc.id === user.id ? { ...acc, password: newPassword } : acc))
    );

    return { success: true };
  };

  const saveDefaultAddress = (address: User['defaultAddress']) => {
    if (!user) return;
    setUser((prev) => (prev ? { ...prev, defaultAddress: address } : null));
    setRegisteredAccounts((prev) =>
      prev.map((acc) => (acc.id === user.id ? { ...acc, defaultAddress: address } : acc))
    );
    if (firebaseUser && firebaseUser.emailVerified && address) {
      updateDoc(doc(db, 'users', firebaseUser.uid, 'private', 'info'), {
        defaultAddress: stripUndefined(address),
        updatedAt: serverTimestamp(),
      }).catch((err) => console.warn('Address sync error:', err));
    }
  };

  const setUserTheme = (themeId: User['selectedTheme']) => {
    if (!user) return;
    setUser((prev) => (prev ? { ...prev, selectedTheme: themeId } : null));
    setRegisteredAccounts((prev) =>
      prev.map((acc) => (acc.id === user.id ? { ...acc, selectedTheme: themeId } : acc))
    );
    if (firebaseUser && firebaseUser.emailVerified && themeId) {
      updateDoc(doc(db, 'users', firebaseUser.uid), {
        selectedTheme: themeId,
        updatedAt: serverTimestamp(),
      }).catch((err) => console.warn('Theme sync error:', err));
    }
  };

  const claimLoyaltyReward = () => {
    if (!user || user.stampsCount < 8) return false;
    setUser((prev) => (prev ? { ...prev, stampsCount: 0 } : null));
    setRegisteredAccounts((prev) =>
      prev.map((acc) => (acc.id === user.id ? { ...acc, stampsCount: 0 } : acc))
    );
    void syncStampsToCloud(0);
    return true;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        firebaseUser,
        isAuthReady,
        isAuthenticated: !!user,
        isAdmin,
        adminRole,
        registeredAccounts,
        signInWithGoogle,
        loginWithCredentials,
        registerAccount,
        loginWithSocialAccount,
        logout,
        requestPasswordResetOtp,
        resetPasswordWithOtp,
        updateUserProfile,
        changePassword,
        saveDefaultAddress,
        setUserTheme,
        addLoyaltyStamp,
        setStampsCount,
        claimLoyaltyReward,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
};
