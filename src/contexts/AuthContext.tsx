import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  GoogleAuthProvider,
  OAuthProvider,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, isDemoMode } from '../lib/firebase';

const DEMO_USER_STORAGE_KEY = 'quizlab_demo_user_v1';

export interface QuizLabUser {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  isAnonymous: boolean;
  providerId: string;
}

interface AuthContextValue {
  user: QuizLabUser | null;
  loading: boolean;
  isDemoSession: boolean;
  signInWithGoogle: () => Promise<QuizLabUser>;
  signInWithEmail: (email: string, password: string) => Promise<QuizLabUser>;
  registerWithEmail: (
    email: string,
    password: string,
    displayName?: string,
  ) => Promise<QuizLabUser>;
  signInWithCorporateSSO: () => Promise<QuizLabUser>;
  signInAsPlayerAnonymously: () => Promise<QuizLabUser>;
  enterDemoAsHost: () => QuizLabUser;
  signOutUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function mapFirebaseUser(fbUser: FirebaseUser): QuizLabUser {
  return {
    uid: fbUser.uid,
    email: fbUser.email,
    displayName: fbUser.displayName,
    photoURL: fbUser.photoURL,
    isAnonymous: fbUser.isAnonymous,
    providerId: fbUser.providerData[0]?.providerId ?? (fbUser.isAnonymous ? 'anonymous' : 'firebase'),
  };
}

export function formatAuthError(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof (error as { code: unknown }).code === 'string'
  ) {
    const code = (error as { code: string }).code;
    switch (code) {
      case 'auth/popup-closed-by-user':
        return 'Cerraste la ventana de inicio de sesión antes de completar el acceso.';
      case 'auth/popup-blocked':
        return 'El navegador bloqueó la ventana emergente. Permite popups para continuar.';
      case 'auth/invalid-credential':
      case 'auth/wrong-password':
      case 'auth/user-not-found':
        return 'Correo o contraseña incorrectos.';
      case 'auth/email-already-in-use':
        return 'Ese correo ya está registrado. Intenta iniciar sesión.';
      case 'auth/weak-password':
        return 'La contraseña debe tener al menos 6 caracteres.';
      case 'auth/invalid-email':
        return 'Ingresa un correo electrónico válido.';
      case 'auth/operation-not-allowed':
      case 'auth/configuration-not-found':
        return 'Este proveedor de acceso (SSO / Auth) aún no está habilitado en Firebase Console.';
      case 'auth/network-request-failed':
        return 'Sin conexión de red con Firebase Auth.';
      default:
        return `Error de autenticación (${code}).`;
    }
  }
  if (error instanceof Error) {
    return error.message;
  }
  return 'No se pudo completar la autenticación.';
}

function readStoredDemoUser(): QuizLabUser | null {
  try {
    const raw = sessionStorage.getItem(DEMO_USER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as QuizLabUser;
  } catch {
    return null;
  }
}

function writeStoredDemoUser(user: QuizLabUser | null): void {
  try {
    if (!user) {
      sessionStorage.removeItem(DEMO_USER_STORAGE_KEY);
    } else {
      sessionStorage.setItem(DEMO_USER_STORAGE_KEY, JSON.stringify(user));
    }
  } catch {
    // Ignorar errores de sessionStorage
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<QuizLabUser | null>(() =>
    readStoredDemoUser(),
  );
  const [loading, setLoading] = useState<boolean>(() => Boolean(auth && !isDemoMode));

  useEffect(() => {
    if (!auth || isDemoMode) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      if (fbUser) {
        writeStoredDemoUser(null);
        setUser(mapFirebaseUser(fbUser));
      } else {
        const storedDemo = readStoredDemoUser();
        setUser(storedDemo);
      }
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  const enterDemoAsHost = (): QuizLabUser => {
    const demoHost: QuizLabUser = {
      uid: 'demo-host-01',
      email: 'host@quizlab.demo',
      displayName: 'Host Demo',
      photoURL: null,
      isAnonymous: false,
      providerId: 'demo',
    };
    writeStoredDemoUser(demoHost);
    setUser(demoHost);
    return demoHost;
  };

  const signInWithGoogle = async (): Promise<QuizLabUser> => {
    if (!auth || isDemoMode) {
      throw new Error('Firebase Auth no está configurado. Usa el acceso de Modo Demo.');
    }
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    const mapped = mapFirebaseUser(cred.user);
    setUser(mapped);
    return mapped;
  };

  const signInWithEmail = async (
    email: string,
    password: string,
  ): Promise<QuizLabUser> => {
    if (!auth || isDemoMode) {
      throw new Error('Firebase Auth no está configurado. Usa el acceso de Modo Demo.');
    }
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    const mapped = mapFirebaseUser(cred.user);
    setUser(mapped);
    return mapped;
  };

  const registerWithEmail = async (
    email: string,
    password: string,
    displayName?: string,
  ): Promise<QuizLabUser> => {
    if (!auth || isDemoMode) {
      throw new Error('Firebase Auth no está configurado. Usa el acceso de Modo Demo.');
    }
    const cred = await createUserWithEmailAndPassword(
      auth,
      email.trim(),
      password,
    );
    if (displayName?.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim() });
    }
    const mapped = mapFirebaseUser(cred.user);
    setUser(mapped);
    return mapped;
  };

  const signInWithCorporateSSO = async (): Promise<QuizLabUser> => {
    if (!auth || isDemoMode) {
      throw new Error(
        'El inicio por SSO corporativo requiere Firebase configurado. En local puedes usar Modo Demo.',
      );
    }
    const providerId =
      import.meta.env.VITE_FIREBASE_SSO_PROVIDER_ID?.trim() || 'oidc.corporate';
    const provider = new OAuthProvider(providerId);
    const cred = await signInWithPopup(auth, provider);
    const mapped = mapFirebaseUser(cred.user);
    setUser(mapped);
    return mapped;
  };

  const signInAsPlayerAnonymously = async (): Promise<QuizLabUser> => {
    if (!auth || isDemoMode) {
      if (user) return user;
      const demoPlayer: QuizLabUser = {
        uid: `demo-player-${Math.random().toString(36).slice(2, 10)}`,
        email: null,
        displayName: 'Jugador Demo',
        photoURL: null,
        isAnonymous: true,
        providerId: 'demo-anonymous',
      };
      writeStoredDemoUser(demoPlayer);
      setUser(demoPlayer);
      return demoPlayer;
    }

    if (auth.currentUser) {
      return mapFirebaseUser(auth.currentUser);
    }
    const cred = await signInAnonymously(auth);
    const mapped = mapFirebaseUser(cred.user);
    setUser(mapped);
    return mapped;
  };

  const signOutUser = async (): Promise<void> => {
    writeStoredDemoUser(null);
    if (auth && !isDemoMode && auth.currentUser) {
      await signOut(auth);
    }
    setUser(null);
  };

  const isDemoSession = useMemo(
    () => isDemoMode || Boolean(user?.uid.startsWith('demo-')),
    [user],
  );

  const value: AuthContextValue = {
    user,
    loading,
    isDemoSession,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    signInWithCorporateSSO,
    signInAsPlayerAnonymously,
    enterDemoAsHost,
    signOutUser,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe utilizarse dentro de <AuthProvider>.');
  }
  return ctx;
}
