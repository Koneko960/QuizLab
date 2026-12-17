import { useState } from 'react';
import {
  Activity,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Flame,
  Palette,
  RefreshCw,
  ShieldCheck,
  Shuffle,
  Sparkles,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import {
  AVATAR_ACCESSORIES,
  AVATAR_ANIMALS,
  AVATAR_BACKGROUNDS,
  AvatarSVG,
  DEFAULT_AVATAR,
  getRandomAvatar,
} from './components/AvatarSVG';
import {
  checkFirebaseHealth,
  firebaseEnvSummary,
  isDemoMode,
  trackEvent,
  type FirebaseHealthReport,
  type ServiceCheckStatus,
} from './lib/firebase';
import type { AvatarConfig } from './types/quizlab';

interface PaletteSwatch {
  name: string;
  role: string;
  hex: string;
  textLight: boolean;
}

const QUIZLAB_PALETTE: PaletteSwatch[] = [
  { name: 'Fondo Base', role: 'Canvas principal', hex: '#F8FAFC', textLight: false },
  { name: 'Lavanda Suave', role: 'Superficies / cards', hex: '#F5F3FF', textLight: false },
  { name: 'Índigo Primario', role: 'Acciones principales', hex: '#4F46E5', textLight: true },
  { name: 'Violeta Eléctrico', role: 'Gradientes y Host', hex: '#7C3AED', textLight: true },
  { name: 'Coral Vibrante', role: 'Alertas y Battle Royale', hex: '#FF4D6D', textLight: true },
  { name: 'Azul Cielo', role: 'Sincronización RTDB', hex: '#0EA5E9', textLight: true },
  { name: 'Amarillo Sol', role: 'Podio y racha', hex: '#FBBF24', textLight: false },
  { name: 'Verde Menta', role: 'Respuestas correctas', hex: '#10B981', textLight: true },
];

const STATUS_BADGE_MAP: Record<
  ServiceCheckStatus,
  { label: string; badgeClass: string }
> = {
  connected: {
    label: 'Conectado',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  },
  ready: {
    label: 'Inicializado',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-200',
  },
  demo: {
    label: 'Modo Demo',
    badgeClass: 'bg-amber-100 text-amber-800 border-amber-200',
  },
  unavailable: {
    label: 'No disponible',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-200',
  },
};

export default function App() {
  const [avatar, setAvatar] = useState<AvatarConfig>(DEFAULT_AVATAR);
  const [isHopping, setIsHopping] = useState(false);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [checkingFirebase, setCheckingFirebase] = useState(false);
  const [healthReport, setHealthReport] = useState<FirebaseHealthReport | null>(
    null,
  );
  const [analyticsFeedback, setAnalyticsFeedback] = useState<string | null>(
    null,
  );

  const handleCopyHex = async (hex: string) => {
    try {
      await navigator.clipboard.writeText(hex);
      setCopiedHex(hex);
      window.setTimeout(() => setCopiedHex(null), 1500);
    } catch {
      setCopiedHex(hex);
      window.setTimeout(() => setCopiedHex(null), 1500);
    }
  };

  const handleCheckFirebase = async () => {
    setCheckingFirebase(true);
    try {
      const report = await checkFirebaseHealth();
      setHealthReport(report);
    } finally {
      setCheckingFirebase(false);
    }
  };

  const handleTestAnalytics = async () => {
    await trackEvent('session_created', { phase: 'phase-1-smoke-test' });
    setAnalyticsFeedback(
      isDemoMode
        ? 'Evento simulado en Modo Demo (no-op seguro).'
        : 'Evento GA4 "session_created" enviado si el navegador lo soporta.',
    );
    window.setTimeout(() => setAnalyticsFeedback(null), 3000);
  };

  const triggerHop = () => {
    setIsHopping(false);
    window.requestAnimationFrame(() => {
      setIsHopping(true);
      window.setTimeout(() => setIsHopping(false), 700);
    });
  };

  return (
    <div className="min-h-screen px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-8">
        {/* Encabezado Hero */}
        <header className="relative overflow-hidden rounded-3xl border border-indigo-100 bg-white/90 p-6 shadow-xl shadow-indigo-500/10 backdrop-blur sm:p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="space-y-3">
              <div className="inline-flex items-center gap-2 rounded-full border border-violet-200 bg-violet-50 px-3.5 py-1 text-xs font-bold tracking-wide text-violet-700 uppercase">
                <Sparkles className="h-3.5 w-3.5 text-violet-600" />
                Fase 1 · Base, Firebase, Reglas y Avatares SVG
              </div>
              <div className="flex flex-wrap items-baseline gap-3">
                <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
                  Quiz<span className="text-indigo-600">Lab</span>
                </h1>
                <span className="rounded-xl bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-700 ring-1 ring-sky-200">
                  quiz.koneko.pro
                </span>
              </div>
              <p className="max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">
                Plataforma de trivia interactiva multi-sala en tiempo real.
                Estética <strong className="text-slate-800">Light Mode colorido</strong>{' '}
                con tipografía <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-indigo-700">Outfit</code>{' '}
                y <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-indigo-700">Plus Jakarta Sans</code>.
              </p>
            </div>

            {/* Demo de métricas tabular-nums */}
            <div className="flex flex-wrap gap-3">
              <div className="rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 px-4 py-3 text-white shadow-lg shadow-indigo-500/25">
                <div className="text-[11px] font-semibold tracking-wider text-indigo-100 uppercase">
                  PIN Demo
                </div>
                <div className="font-display tabular-nums text-shadow-crisp text-2xl font-extrabold tracking-widest">
                  482910
                </div>
              </div>
              <div className="rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 px-4 py-3 text-slate-950 shadow-lg shadow-amber-400/25">
                <div className="text-[11px] font-bold tracking-wider text-amber-950/80 uppercase">
                  Puntaje tabular-nums
                </div>
                <div className="font-display tabular-nums text-2xl font-extrabold">
                  12,850 pts
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Sección 1: Paleta de QuizLab */}
        <section className="rounded-3xl border border-slate-200/80 bg-white/90 p-6 shadow-lg shadow-slate-900/5 sm:p-8">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <Palette className="h-5 w-5" />
              </div>
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Paleta de Color Light Mode
                </h2>
                <p className="text-xs text-slate-500">
                  Haz clic en cualquier color para copiar su código hexadecimal
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-4 lg:grid-cols-8">
            {QUIZLAB_PALETTE.map((swatch) => {
              const isCopied = copiedHex === swatch.hex;
              return (
                <button
                  key={swatch.hex}
                  type="button"
                  onClick={() => handleCopyHex(swatch.hex)}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div
                    className="flex h-20 w-full items-end justify-between p-2.5"
                    style={{ backgroundColor: swatch.hex }}
                  >
                    <span
                      className={`tabular-nums text-xs font-bold ${
                        swatch.textLight
                          ? 'text-white text-shadow-crisp'
                          : 'text-slate-900'
                      }`}
                    >
                      {swatch.hex}
                    </span>
                    <span
                      className={`rounded-lg p-1 ${
                        swatch.textLight
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-900/10 text-slate-800'
                      }`}
                    >
                      {isCopied ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </span>
                  </div>
                  <div className="p-2.5">
                    <div className="text-xs font-bold text-slate-900">
                      {swatch.name}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {swatch.role}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Sección 2: Verificación de Firebase */}
          <section className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white/90 p-6 shadow-lg shadow-slate-900/5 lg:col-span-5 sm:p-8">
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
                    <Database className="h-5 w-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-xl font-bold text-slate-900">
                      Estado de Firebase
                    </h2>
                    <p className="text-xs text-slate-500">
                      Auth · Firestore · RTDB · GA4 Analytics
                    </p>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                    isDemoMode
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {isDemoMode ? (
                    <WifiOff className="h-3.5 w-3.5" />
                  ) : (
                    <Wifi className="h-3.5 w-3.5" />
                  )}
                  {isDemoMode ? 'Modo Demo' : 'Configurado'}
                </span>
              </div>

              {/* Resumen de variables de entorno */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-4 text-xs">
                <div className="flex items-center justify-between font-semibold text-slate-700">
                  <span>Variables VITE_FIREBASE_*</span>
                  <span className="tabular-nums rounded-lg bg-white px-2 py-0.5 text-indigo-700 ring-1 ring-slate-200">
                    {firebaseEnvSummary.presentCount} /{' '}
                    {firebaseEnvSummary.totalCount}
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                  <div>
                    Proyecto:{' '}
                    <strong className="text-slate-900">
                      {firebaseEnvSummary.projectId ?? 'No definido'}
                    </strong>
                  </div>
                  <div>
                    RTDB URL:{' '}
                    <strong className="text-slate-900">
                      {firebaseEnvSummary.hasDatabaseUrl ? 'Lista' : 'Faltante'}
                    </strong>
                  </div>
                  <div>
                    API Key:{' '}
                    <strong className="text-slate-900">
                      {firebaseEnvSummary.hasApiKey ? 'Presente' : 'Faltante'}
                    </strong>
                  </div>
                  <div>
                    GA4 ID:{' '}
                    <strong className="text-slate-900">
                      {firebaseEnvSummary.hasMeasurementId
                        ? 'Presente'
                        : 'Opcional'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Resultados de verificación */}
              {healthReport ? (
                <div className="space-y-2.5">
                  {(
                    [
                      ['auth', 'Firebase Auth'],
                      ['firestore', 'Cloud Firestore'],
                      ['rtdb', 'Realtime Database'],
                      ['analytics', 'Google Analytics 4'],
                    ] as const
                  ).map(([key, title]) => {
                    const item = healthReport.services[key];
                    const badge = STATUS_BADGE_MAP[item.status];
                    return (
                      <div
                        key={key}
                        className="flex items-start justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-slate-800">
                            {title}
                          </div>
                          <div className="truncate text-[11px] text-slate-500">
                            {item.detail}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badge.badgeClass}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                    );
                  })}
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                    <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
                    Última comprobación:{' '}
                    <span className="tabular-nums">
                      {new Date(healthReport.checkedAt).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/50 p-5 text-center text-xs text-slate-500">
                  Pulsa el botón para probar la inicialización de los SDKs y la
                  conectividad en tiempo real con <code className="font-semibold">.info/connected</code>.
                </div>
              )}
            </div>

            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={handleCheckFirebase}
                disabled={checkingFirebase}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-4 py-3 text-sm font-bold text-white text-shadow-crisp shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-700 active:scale-[0.99] disabled:opacity-60"
              >
                {checkingFirebase ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Activity className="h-4 w-4" />
                )}
                {checkingFirebase
                  ? 'Verificando servicios...'
                  : 'Verificar estado de Firebase'}
              </button>

              <button
                type="button"
                onClick={handleTestAnalytics}
                className="flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-100"
              >
                <Zap className="h-3.5 w-3.5 text-amber-500" />
                Probar evento GA4 (session_created)
              </button>

              {analyticsFeedback && (
                <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                  <span>{analyticsFeedback}</span>
                </div>
              )}
            </div>
          </section>

          {/* Sección 3: Estudio Interactivo de Avatares SVG */}
          <section className="rounded-3xl border border-slate-200/80 bg-white/90 p-6 shadow-lg shadow-slate-900/5 lg:col-span-7 sm:p-8">
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Selector Interactivo de Avatares SVG
                </h2>
                <p className="text-xs text-slate-500">
                  6 animales vectoriales, 8 fondos y accesorios intercambiables
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={triggerHop}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
                >
                  <Flame className="h-3.5 w-3.5" />
                  Probar brinco
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAvatar(getRandomAvatar());
                    triggerHop();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 py-2 text-xs font-bold text-white text-shadow-crisp shadow-md shadow-violet-500/20 transition hover:bg-violet-700"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  Aleatorio
                </button>
              </div>
            </div>

            <div className="grid gap-6 md:grid-cols-12">
              {/* Vista previa grande */}
              <div className="flex flex-col items-center justify-center rounded-3xl border border-violet-100 bg-gradient-to-b from-violet-50/70 to-sky-50/60 p-6 md:col-span-5">
                <div className={isHopping ? 'animate-avatar-hop' : ''}>
                  <AvatarSVG
                    config={avatar}
                    size={168}
                    className="drop-shadow-xl"
                    title="Vista previa del avatar seleccionado"
                  />
                </div>
                <div className="mt-4 text-center">
                  <div className="font-display text-lg font-extrabold text-slate-900">
                    {
                      AVATAR_ANIMALS.find((a) => a.id === avatar.animal)
                        ?.label
                    }
                  </div>
                  <div className="text-xs font-medium text-slate-500">
                    Fondo{' '}
                    {
                      AVATAR_BACKGROUNDS.find((b) => b.id === avatar.background)
                        ?.label
                    }{' '}
                    ·{' '}
                    {
                      AVATAR_ACCESSORIES.find((c) => c.id === avatar.accessory)
                        ?.label
                    }
                  </div>
                </div>
              </div>

              {/* Controles de personalización */}
              <div className="space-y-5 md:col-span-7">
                {/* Animales */}
                <div>
                  <label className="mb-2 block text-xs font-bold tracking-wide text-slate-700 uppercase">
                    Animal (6 disponibles)
                  </label>
                  <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                    {AVATAR_ANIMALS.map((animal) => {
                      const active = avatar.animal === animal.id;
                      return (
                        <button
                          key={animal.id}
                          type="button"
                          onClick={() =>
                            setAvatar((prev) => ({
                              ...prev,
                              animal: animal.id,
                            }))
                          }
                          className={`flex flex-col items-center gap-1 rounded-2xl border p-2 transition ${
                            active
                              ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/20'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                          }`}
                        >
                          <AvatarSVG
                            config={{
                              animal: animal.id,
                              background: avatar.background,
                              accessory: 'none',
                            }}
                            size={44}
                          />
                          <span className="text-[11px] font-bold text-slate-700">
                            {animal.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Fondos */}
                <div>
                  <label className="mb-2 block text-xs font-bold tracking-wide text-slate-700 uppercase">
                    Fondo
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {AVATAR_BACKGROUNDS.map((bg) => {
                      const active = avatar.background === bg.id;
                      return (
                        <button
                          key={bg.id}
                          type="button"
                          onClick={() =>
                            setAvatar((prev) => ({
                              ...prev,
                              background: bg.id,
                            }))
                          }
                          title={bg.label}
                          className={`flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                            active
                              ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span
                            className="h-3.5 w-3.5 rounded-full ring-1 ring-black/10"
                            style={{
                              background: `linear-gradient(135deg, ${bg.from}, ${bg.to})`,
                            }}
                          />
                          {bg.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Accesorios */}
                <div>
                  <label className="mb-2 block text-xs font-bold tracking-wide text-slate-700 uppercase">
                    Accesorio
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {AVATAR_ACCESSORIES.map((acc) => {
                      const active = avatar.accessory === acc.id;
                      return (
                        <button
                          key={acc.id}
                          type="button"
                          onClick={() =>
                            setAvatar((prev) => ({
                              ...prev,
                              accessory: acc.id,
                            }))
                          }
                          className={`rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                            active
                              ? 'border-indigo-600 bg-indigo-600 text-white text-shadow-crisp shadow-sm'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {acc.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
