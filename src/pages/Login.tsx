import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  Gamepad2,
  KeyRound,
  LogIn,
  Mail,
  ShieldCheck,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { formatAuthError, useAuth } from '../contexts/AuthContext';
import { isDemoMode } from '../lib/firebase';

export default function Login() {
  const {
    user,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    signInWithCorporateSSO,
    enterDemoAsHost,
  } = useAuth();

  const navigate = useNavigate();
  const location = useLocation();
  const fromPath =
    (location.state as { from?: { pathname?: string } } | null)?.from
      ?.pathname || '/dashboard';

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [pin, setPin] = useState('');

  useEffect(() => {
    if (user && !user.isAnonymous) {
      navigate(fromPath, { replace: true });
    }
  }, [user, fromPath, navigate]);

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await signInWithGoogle();
      navigate(fromPath, { replace: true });
    } catch (error) {
      setErrorMsg(formatAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  const handleCorporateSSO = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await signInWithCorporateSSO();
      navigate(fromPath, { replace: true });
    } catch (error) {
      setErrorMsg(formatAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  const handleEmailSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      if (authMode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await registerWithEmail(email, password, displayName);
      }
      navigate(fromPath, { replace: true });
    } catch (error) {
      setErrorMsg(formatAuthError(error));
    } finally {
      setBusy(false);
    }
  };

  const handleDemoHost = () => {
    enterDemoAsHost();
    navigate(fromPath, { replace: true });
  };

  const handleQuickJoin = (e: FormEvent) => {
    e.preventDefault();
    const cleaned = pin.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length > 0) {
      navigate(`/join?pin=${cleaned}`);
    } else {
      navigate('/join');
    }
  };

  return (
    <div className="min-h-screen px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Encabezado marca */}
        <header className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
              <Sparkles className="h-6 w-6 text-amber-300" />
            </div>
            <div>
              <h1 className="font-display text-3xl font-extrabold tracking-tight text-slate-900">
                Quiz<span className="text-indigo-600">Lab</span>
              </h1>
              <p className="text-xs font-semibold text-slate-500">
                quiz.koneko.pro · Trivia interactiva multi-sala
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/simulate"
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-1.5 text-xs font-extrabold text-amber-900 shadow-sm transition hover:bg-amber-100"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
              Probar simulación (5 dinámicas)
            </Link>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-white/90 px-3.5 py-1.5 text-xs font-bold text-indigo-700 shadow-sm">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
              {isDemoMode ? 'Entorno Demo disponible' : 'Firebase Auth activo'}
            </span>
          </div>
        </header>

        <div className="grid gap-8 lg:grid-cols-12">
          {/* Tarjeta Host */}
          <section className="rounded-3xl border border-indigo-100 bg-white/95 p-6 shadow-xl shadow-indigo-500/10 lg:col-span-7 sm:p-8">
            <div className="mb-6 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-violet-50 px-3 py-1 text-[11px] font-bold tracking-wide text-violet-700 uppercase">
                Panel de Host
              </span>
              <h2 className="font-display text-2xl font-extrabold text-slate-900">
                Crea y lanza trivias en vivo
              </h2>
              <p className="text-sm text-slate-500">
                Inicia sesión para diseñar sesiones en el Builder, compartir con tu
                equipo y abrir salas en tiempo real.
              </p>
            </div>

            {isDemoMode && (
              <div className="mb-6 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="text-xs font-extrabold text-amber-900 uppercase">
                      Modo Demo / Fallback local
                    </div>
                    <p className="text-xs text-amber-800">
                      Faltan variables de entorno de Firebase o estás probando en
                      local. Entra directo con datos persistentes en tu navegador.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDemoHost}
                    className="shrink-0 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-extrabold text-slate-950 shadow-sm transition hover:bg-amber-300"
                  >
                    Entrar en Modo Demo
                  </button>
                </div>
              </div>
            )}

            {/* Botones sociales / SSO */}
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={busy}
                onClick={handleGoogleLogin}
                className="flex items-center justify-center gap-2.5 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-sm font-bold text-slate-800 shadow-sm transition hover:border-indigo-300 hover:bg-indigo-50/40 disabled:opacity-60"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-black text-white">
                  G
                </span>
                Continuar con Google
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleCorporateSSO}
                className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm font-bold text-slate-800 shadow-sm transition hover:border-violet-300 hover:bg-violet-50/50 disabled:opacity-60"
              >
                <Building2 className="h-4 w-4 text-violet-600" />
                SSO Corporativo
              </button>
            </div>

            <div className="my-6 flex items-center gap-3">
              <div className="h-px flex-1 bg-slate-200" />
              <span className="text-[11px] font-bold tracking-wider text-slate-400 uppercase">
                o con Email y contraseña
              </span>
              <div className="h-px flex-1 bg-slate-200" />
            </div>

            {/* Pestañas Login / Registro */}
            <div className="mb-4 inline-flex rounded-xl bg-slate-100 p-1">
              <button
                type="button"
                onClick={() => {
                  setAuthMode('login');
                  setErrorMsg(null);
                }}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  authMode === 'login'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Iniciar sesión
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('register');
                  setErrorMsg(null);
                }}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold transition ${
                  authMode === 'register'
                    ? 'bg-white text-indigo-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Crear cuenta
              </button>
            </div>

            <form onSubmit={handleEmailSubmit} className="space-y-4">
              {authMode === 'register' && (
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Nombre visible
                  </label>
                  <input
                    type="text"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ej. Profe Sofía"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 px-4 py-2.5 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/15"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Correo electrónico
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="tu@correo.com"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 pr-4 pl-10 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/15"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-bold text-slate-700">
                  Contraseña
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full rounded-2xl border border-slate-200 bg-slate-50/60 py-2.5 pr-4 pl-10 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/15"
                  />
                </div>
              </div>

              {errorMsg && (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                  {errorMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white text-shadow-crisp shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-700 disabled:opacity-60"
              >
                {authMode === 'login' ? (
                  <LogIn className="h-4 w-4" />
                ) : (
                  <UserPlus className="h-4 w-4" />
                )}
                {authMode === 'login'
                  ? 'Ingresar como Host'
                  : 'Registrar cuenta de Host'}
              </button>
            </form>
          </section>

          {/* Tarjeta Acceso Rápido Jugador */}
          <aside className="flex flex-col justify-between rounded-3xl border border-sky-200 bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-500 p-6 text-white shadow-xl shadow-violet-500/25 lg:col-span-5 sm:p-8">
            <div className="space-y-4">
              <div className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15 backdrop-blur">
                <Gamepad2 className="h-6 w-6 text-amber-300" />
              </div>
              <h2 className="font-display text-shadow-pop text-2xl font-extrabold">
                ¿Vas a jugar?
              </h2>
              <p className="text-sm leading-relaxed text-indigo-50">
                No necesitas crear cuenta. Ingresa el PIN de 6 dígitos que ves
                en la pantalla del Host o escanea el código QR de la sala.
              </p>

              <form onSubmit={handleQuickJoin} className="space-y-3 pt-2">
                <label className="block text-xs font-bold tracking-wider text-indigo-100 uppercase">
                  Unirme con PIN
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={pin}
                  onChange={(e) =>
                    setPin(e.target.value.replace(/\D/g, '').slice(0, 6))
                  }
                  placeholder="000000"
                  className="font-display tabular-nums w-full rounded-2xl border border-white/30 bg-white/95 px-4 py-3.5 text-center text-2xl font-extrabold tracking-[0.3em] text-slate-900 placeholder:text-slate-300 focus:ring-4 focus:ring-amber-300/60 focus:outline-none"
                />
                <button
                  type="submit"
                  className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 px-5 py-3.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/30 transition hover:bg-amber-300"
                >
                  Unirme con PIN
                  <ArrowRight className="h-4 w-4" />
                </button>
              </form>
            </div>

            <div className="mt-8 rounded-2xl bg-white/15 p-4 text-xs text-indigo-50 backdrop-blur">
              Incluye selector de avatar vectorial (zorro, gato, panda, rana,
              pato o ajolote) con fondos y accesorios personalizados.
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
