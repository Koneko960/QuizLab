import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import {
  getDatabase,
  off,
  onValue,
  ref,
  type Database,
} from 'firebase/database';
import {
  getAnalytics,
  isSupported,
  logEvent,
  type Analytics,
} from 'firebase/analytics';
import type { QuizLabAnalyticsEvent } from '../types/quizlab';

const REQUIRED_ENV_KEYS = [
  'VITE_FIREBASE_API_KEY',
  'VITE_FIREBASE_AUTH_DOMAIN',
  'VITE_FIREBASE_DATABASE_URL',
  'VITE_FIREBASE_PROJECT_ID',
  'VITE_FIREBASE_STORAGE_BUCKET',
  'VITE_FIREBASE_MESSAGING_SENDER_ID',
  'VITE_FIREBASE_APP_ID',
] as const;

const ALL_ENV_KEYS = [
  ...REQUIRED_ENV_KEYS,
  'VITE_FIREBASE_MEASUREMENT_ID',
] as const;

type FirebaseEnvKey = (typeof ALL_ENV_KEYS)[number];

function isValidEnvValue(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('your-') || lower.startsWith('demo-')) {
    return false;
  }
  return true;
}

function readEnvValue(key: FirebaseEnvKey): string | undefined {
  const raw = import.meta.env[key];
  return isValidEnvValue(raw) ? raw.trim() : undefined;
}

const rawConfig = {
  apiKey: readEnvValue('VITE_FIREBASE_API_KEY'),
  authDomain: readEnvValue('VITE_FIREBASE_AUTH_DOMAIN'),
  databaseURL: readEnvValue('VITE_FIREBASE_DATABASE_URL'),
  projectId: readEnvValue('VITE_FIREBASE_PROJECT_ID'),
  storageBucket: readEnvValue('VITE_FIREBASE_STORAGE_BUCKET'),
  messagingSenderId: readEnvValue('VITE_FIREBASE_MESSAGING_SENDER_ID'),
  appId: readEnvValue('VITE_FIREBASE_APP_ID'),
  measurementId: readEnvValue('VITE_FIREBASE_MEASUREMENT_ID'),
};

export const missingEnvVars: string[] = REQUIRED_ENV_KEYS.filter(
  (key) => !readEnvValue(key),
);

export const presentEnvVarsCount = ALL_ENV_KEYS.filter((key) =>
  Boolean(readEnvValue(key)),
).length;

export const totalEnvVarsCount = ALL_ENV_KEYS.length;

export const isFirebaseConfigured = missingEnvVars.length === 0;
export const isDemoMode = !isFirebaseConfigured;

export const firebaseEnvSummary = {
  hasApiKey: Boolean(rawConfig.apiKey),
  projectId: rawConfig.projectId ?? null,
  authDomain: rawConfig.authDomain ?? null,
  hasDatabaseUrl: Boolean(rawConfig.databaseURL),
  hasMeasurementId: Boolean(rawConfig.measurementId),
  presentCount: presentEnvVarsCount,
  totalCount: totalEnvVarsCount,
};

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let rtdb: Database | null = null;
let analytics: Analytics | null = null;

if (isFirebaseConfigured) {
  try {
    const existingApps = getApps();
    app =
      existingApps.length > 0
        ? existingApps[0]
        : initializeApp({
            apiKey: rawConfig.apiKey,
            authDomain: rawConfig.authDomain,
            databaseURL: rawConfig.databaseURL,
            projectId: rawConfig.projectId,
            storageBucket: rawConfig.storageBucket,
            messagingSenderId: rawConfig.messagingSenderId,
            appId: rawConfig.appId,
            ...(rawConfig.measurementId
              ? { measurementId: rawConfig.measurementId }
              : {}),
          });

    auth = getAuth(app);
    db = getFirestore(app);
    rtdb = getDatabase(app);
  } catch (error) {
    console.warn('[QuizLab] No se pudo inicializar Firebase; activando modo demo:', error);
    app = null;
    auth = null;
    db = null;
    rtdb = null;
  }
}

export const analyticsReady: Promise<Analytics | null> = (async () => {
  if (!app || !rawConfig.measurementId || typeof window === 'undefined') {
    return null;
  }
  try {
    const supported = await isSupported();
    if (!supported) {
      return null;
    }
    analytics = getAnalytics(app);
    return analytics;
  } catch {
    return null;
  }
})();

export { app, auth, db, rtdb, analytics };

export async function trackEvent(
  eventName: QuizLabAnalyticsEvent,
  params?: Record<string, unknown>,
): Promise<void> {
  try {
    const instance = analytics ?? (await analyticsReady);
    if (!instance) return;
    logEvent(instance, eventName, params);
  } catch {
    // No-op seguro si Analytics está bloqueado o no disponible
  }
}

export type ServiceCheckStatus = 'ready' | 'connected' | 'demo' | 'unavailable';

export interface ServiceHealthItem {
  status: ServiceCheckStatus;
  detail: string;
}

export interface FirebaseHealthReport {
  checkedAt: number;
  mode: 'configured' | 'demo';
  presentEnvCount: number;
  totalEnvCount: number;
  missingEnvVars: string[];
  projectId: string | null;
  authDomain: string | null;
  services: {
    auth: ServiceHealthItem;
    firestore: ServiceHealthItem;
    rtdb: ServiceHealthItem;
    analytics: ServiceHealthItem;
  };
}

function checkRtdbConnection(database: Database, timeoutMs = 2500): Promise<ServiceHealthItem> {
  return new Promise((resolve) => {
    let settled = false;
    const connectedRef = ref(database, '.info/connected');

    const cleanup = () => {
      try {
        off(connectedRef, 'value', onValueHandler);
      } catch {
        // Ignorar errores de limpieza
      }
    };

    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve({
        status: 'ready',
        detail: 'SDK RTDB inicializado (esperando handshake de red)',
      });
    }, timeoutMs);

    const onValueHandler = (snapshot: { val: () => unknown }) => {
      const isConnected = snapshot.val() === true;
      if (!isConnected || settled) return;
      settled = true;
      window.clearTimeout(timer);
      cleanup();
      resolve({
        status: 'connected',
        detail: 'Conectado en tiempo real (.info/connected = true)',
      });
    };

    try {
      onValue(connectedRef, onValueHandler, (error) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        cleanup();
        resolve({
          status: 'unavailable',
          detail: `Error RTDB: ${error.message}`,
        });
      });
    } catch (error) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve({
        status: 'unavailable',
        detail:
          error instanceof Error ? error.message : 'No se pudo consultar RTDB',
      });
    }
  });
}

export async function checkFirebaseHealth(): Promise<FirebaseHealthReport> {
  const checkedAt = Date.now();

  if (isDemoMode || !app) {
    return {
      checkedAt,
      mode: 'demo',
      presentEnvCount: presentEnvVarsCount,
      totalEnvCount: totalEnvVarsCount,
      missingEnvVars,
      projectId: rawConfig.projectId ?? null,
      authDomain: rawConfig.authDomain ?? null,
      services: {
        auth: {
          status: 'demo',
          detail: 'Modo fallback/demo activo (sin credenciales completas)',
        },
        firestore: {
          status: 'demo',
          detail: 'Modo fallback/demo activo (sin lectura remota)',
        },
        rtdb: {
          status: 'demo',
          detail: 'Modo fallback/demo activo (sin conexión RTDB)',
        },
        analytics: {
          status: 'demo',
          detail: 'Eventos GA4 en no-op seguro',
        },
      },
    };
  }

  const [rtdbResult, analyticsInstance] = await Promise.all([
    rtdb
      ? checkRtdbConnection(rtdb)
      : Promise.resolve<ServiceHealthItem>({
          status: 'unavailable',
          detail: 'Instancia RTDB no inicializada',
        }),
    analyticsReady,
  ]);

  const analyticsStatus: ServiceHealthItem = !rawConfig.measurementId
    ? {
        status: 'unavailable',
        detail: 'VITE_FIREBASE_MEASUREMENT_ID no definido (opcional)',
      }
    : analyticsInstance
      ? {
          status: 'ready',
          detail: 'GA4 soportado y listo en este navegador',
        }
      : {
          status: 'unavailable',
          detail: 'Analytics no soportado o bloqueado en este entorno',
        };

  return {
    checkedAt,
    mode: 'configured',
    presentEnvCount: presentEnvVarsCount,
    totalEnvCount: totalEnvVarsCount,
    missingEnvVars,
    projectId: rawConfig.projectId ?? null,
    authDomain: rawConfig.authDomain ?? null,
    services: {
      auth: auth
        ? {
            status: 'ready',
            detail: auth.currentUser
              ? `SDK listo (sesión activa: ${auth.currentUser.isAnonymous ? 'anónima' : 'autenticada'})`
              : 'SDK Auth listo (Google, SSO, Email y Anónimo)',
          }
        : { status: 'unavailable', detail: 'Auth no inicializado' },
      firestore: db
        ? {
            status: 'ready',
            detail: `Firestore inicializado (${rawConfig.projectId})`,
          }
        : { status: 'unavailable', detail: 'Firestore no inicializado' },
      rtdb: rtdbResult,
      analytics: analyticsStatus,
    },
  };
}
