import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  BarChart3,
  Copy,
  Edit3,
  Gamepad2,
  Globe,
  Layers,
  Lock,
  LogOut,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  createDraftSession,
  deleteSession,
  duplicateSession,
  fetchOwnedSessions,
  fetchPublicSessions,
  fetchSharedSessions,
} from '../lib/sessionService';
import { launchRoomFromSession } from '../lib/roomService';
import type { ActivityType, Session, SessionVisibility } from '../types/quizlab';

type DashboardTab = 'mine' | 'shared' | 'public';

const ACTIVITY_LABELS: Record<ActivityType, string> = {
  classic: 'Clásica',
  wally: 'Wally',
  impostor: 'Impostor',
  sequence: 'Secuencia',
  team_duel: 'Duelo',
};

const VISIBILITY_META: Record<
  SessionVisibility,
  { label: string; badgeClass: string; icon: typeof Lock }
> = {
  private: {
    label: 'Privada',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: Lock,
  },
  shared: {
    label: 'Compartida',
    badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
    icon: Users,
  },
  public: {
    label: 'Pública',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    icon: Globe,
  },
};

export default function Dashboard() {
  const { user, isDemoSession, signOutUser } = useAuth();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<DashboardTab>('mine');
  const [mine, setMine] = useState<Session[]>([]);
  const [shared, setShared] = useState<Session[]>([]);
  const [publicList, setPublicList] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [busyActionId, setBusyActionId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const userEmailLower = (user?.email ?? '').trim().toLowerCase();

  const loadAllTabs = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const [ownedResult, sharedResult, publicResult] =
        await Promise.allSettled([
          fetchOwnedSessions(
            user.uid,
            isDemoSession,
            user.email ?? 'host@quizlab.demo',
          ),
          userEmailLower
            ? fetchSharedSessions(userEmailLower, isDemoSession)
            : Promise.resolve([]),
          fetchPublicSessions(isDemoSession),
        ]);

      const queryFailures: string[] = [];

      if (ownedResult.status === 'fulfilled') {
        setMine(ownedResult.value);
      } else {
        setMine([]);
        const detail =
          ownedResult.reason instanceof Error
            ? ownedResult.reason.message
            : String(ownedResult.reason);
        console.error(
          '[QuizLab Dashboard] Falló la consulta fetchOwnedSessions (Mis sesiones):',
          ownedResult.reason,
        );
        queryFailures.push(`Mis sesiones (${detail})`);
      }

      if (sharedResult.status === 'fulfilled') {
        setShared(sharedResult.value);
      } else {
        setShared([]);
        const detail =
          sharedResult.reason instanceof Error
            ? sharedResult.reason.message
            : String(sharedResult.reason);
        console.error(
          '[QuizLab Dashboard] Falló la consulta fetchSharedSessions (Compartidas conmigo):',
          sharedResult.reason,
        );
        queryFailures.push(`Compartidas conmigo (${detail})`);
      }

      if (publicResult.status === 'fulfilled') {
        setPublicList(publicResult.value);
      } else {
        setPublicList([]);
        const detail =
          publicResult.reason instanceof Error
            ? publicResult.reason.message
            : String(publicResult.reason);
        console.error(
          '[QuizLab Dashboard] Falló la consulta fetchPublicSessions (Públicas):',
          publicResult.reason,
        );
        queryFailures.push(`Públicas (${detail})`);
      }

      if (queryFailures.length > 0) {
        setErrorMsg(`No se pudo cargar: ${queryFailures.join(' · ')}`);
      }
    } finally {
      setLoading(false);
    }
  }, [user, userEmailLower, isDemoSession]);

  useEffect(() => {
    void loadAllTabs();
  }, [loadAllTabs]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 3200);
  };

  const handleCreateNewSession = async () => {
    if (!user) return;
    setBusyActionId('new');
    setErrorMsg(null);
    try {
      const draft = await createDraftSession(user, isDemoSession);
      navigate(`/builder/${draft.id}`);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'No se pudo crear la nueva sesión.',
      );
    } finally {
      setBusyActionId(null);
    }
  };

  const handleLaunchRoom = async (session: Session) => {
    if (!user || session.questions.length === 0) return;
    setBusyActionId(`launch_${session.id}`);
    setErrorMsg(null);
    try {
      const roomCode = await launchRoomFromSession(
        session,
        { uid: user.uid, email: user.email },
        isDemoSession,
      );
      navigate(`/lobby/${roomCode}`);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'No se pudo lanzar la sala en RTDB.',
      );
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDuplicate = async (session: Session) => {
    if (!user) return;
    setBusyActionId(`dup_${session.id}`);
    setErrorMsg(null);
    try {
      const cloned = await duplicateSession(session, user, isDemoSession);
      setMine((prev) => [cloned, ...prev]);
      showToast(`"${cloned.title}" copiada en Mis sesiones.`);
      setActiveTab('mine');
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'No se pudo duplicar la sesión.',
      );
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDelete = async (sessionId: string) => {
    setBusyActionId(`del_${sessionId}`);
    setErrorMsg(null);
    try {
      await deleteSession(sessionId, isDemoSession);
      setMine((prev) => prev.filter((s) => s.id !== sessionId));
      setConfirmDeleteId(null);
      showToast('Sesión eliminada.');
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'No se pudo eliminar la sesión.',
      );
    } finally {
      setBusyActionId(null);
    }
  };

  const activeList = useMemo(() => {
    const base =
      activeTab === 'mine' ? mine : activeTab === 'shared' ? shared : publicList;
    const term = searchTerm.trim().toLowerCase();
    if (!term) return base;
    return base.filter(
      (s) =>
        s.title.toLowerCase().includes(term) ||
        (s.description ?? '').toLowerCase().includes(term),
    );
  }, [activeTab, mine, shared, publicList, searchTerm]);

  const canEditSession = (session: Session) => {
    if (!user) return false;
    if (session.ownerUid === user.uid) return true;
    return Boolean(userEmailLower && session.roles?.[userEmailLower] === 'editor');
  };

  return (
    <div className="min-h-screen px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Barra superior */}
        <nav className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-indigo-100 bg-white/90 px-5 py-3.5 shadow-md shadow-indigo-500/5 backdrop-blur">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/20">
              <Sparkles className="h-5 w-5 text-amber-300" />
            </div>
            <div>
              <span className="font-display text-xl font-extrabold text-slate-900">
                Quiz<span className="text-indigo-600">Lab</span>
              </span>
              <span className="ml-2 hidden rounded-lg bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600 sm:inline-block">
                Panel de Host
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link
              to="/simulate"
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-extrabold text-amber-900 transition hover:bg-amber-100"
            >
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
              Probar simulación (5 dinámicas)
            </Link>
            <Link
              to="/join"
              className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-700 transition hover:bg-sky-100"
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              Unirme con PIN
            </Link>
            <Link
              to="/reports"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            >
              <BarChart3 className="h-3.5 w-3.5 text-violet-600" />
              Reportes
            </Link>

            <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-3 py-1.5">
              <div className="text-right">
                <div className="text-xs font-bold text-slate-800">
                  {user?.displayName || user?.email || 'Host'}
                </div>
                <div className="text-[10px] font-semibold text-slate-500">
                  {isDemoSession ? 'Modo Demo Local' : user?.email}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void signOutUser()}
                title="Cerrar sesión"
                className="rounded-xl p-1.5 text-slate-500 transition hover:bg-rose-50 hover:text-rose-600"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </nav>

        {/* Encabezado principal + CTA Nueva sesión */}
        <header className="flex flex-col gap-4 rounded-3xl border border-indigo-100 bg-white/95 p-6 shadow-lg shadow-indigo-500/5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900 sm:text-3xl">
              Tus plantillas de trivia
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Diseña actividades interactivas, comparte con colaboradores o lanza
              una sala en tiempo real con PIN y código QR.
            </p>
          </div>
          <button
            type="button"
            disabled={busyActionId === 'new'}
            onClick={() => void handleCreateNewSession()}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white text-shadow-crisp shadow-lg shadow-indigo-500/25 transition hover:bg-indigo-700 disabled:opacity-60"
          >
            <Plus className="h-4 w-4" />
            {busyActionId === 'new' ? 'Creando...' : '+ Nueva sesión'}
          </button>
        </header>

        {/* Pestañas y búsqueda */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-slate-200 bg-white/90 p-1.5 shadow-sm">
            {(
              [
                { id: 'mine', label: 'Mis sesiones', count: mine.length },
                {
                  id: 'shared',
                  label: 'Compartidas conmigo',
                  count: shared.length,
                },
                { id: 'public', label: 'Públicas', count: publicList.length },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-indigo-600 text-white text-shadow-crisp shadow-sm'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`tabular-nums rounded-full px-2 py-0.5 text-[11px] ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Buscar sesión..."
              className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pr-4 pl-10 text-xs font-medium text-slate-800 shadow-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/15"
            />
          </div>
        </div>

        {toastMsg && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-emerald-800">
            {toastMsg}
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
            {errorMsg}
          </div>
        )}

        {/* Listado de sesiones */}
        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <div
                key={n}
                className="h-56 animate-pulse rounded-3xl border border-slate-200 bg-white/70 p-6"
              />
            ))}
          </div>
        ) : activeList.length === 0 ? (
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white/80 p-12 text-center">
            <Layers className="mx-auto h-10 w-10 text-indigo-400" />
            <h3 className="font-display mt-3 text-lg font-bold text-slate-800">
              No hay sesiones en esta vista
            </h3>
            <p className="mx-auto mt-1 max-w-md text-xs text-slate-500">
              {activeTab === 'mine'
                ? 'Crea tu primera sesión con el botón "+ Nueva sesión" o duplica una plantilla pública.'
                : activeTab === 'shared'
                  ? 'Aquí aparecerán las trivias que otros Hosts compartan con tu correo.'
                  : 'Todavía no hay plantillas marcadas como públicas.'}
            </p>
          </div>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {activeList.map((session) => {
              const vis = VISIBILITY_META[session.visibility];
              const VisIcon = vis.icon;
              const isOwner = session.ownerUid === user?.uid;
              const editable = canEditSession(session);
              const sharedRole = userEmailLower
                ? session.roles?.[userEmailLower]
                : undefined;
              const activityTypes = Array.from(
                new Set(session.questions.map((q) => q.type)),
              );

              return (
                <article
                  key={session.id}
                  className="flex flex-col justify-between rounded-3xl border border-slate-200/90 bg-white/95 p-5 shadow-md shadow-slate-900/5 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-indigo-500/10"
                >
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${vis.badgeClass}`}
                      >
                        <VisIcon className="h-3 w-3" />
                        {vis.label}
                      </span>

                      <div className="flex items-center gap-1.5">
                        {!isOwner && sharedRole && (
                          <span className="rounded-full bg-violet-50 px-2.5 py-0.5 text-[11px] font-bold text-violet-700 ring-1 ring-violet-200">
                            Rol: {sharedRole === 'editor' ? 'Editor' : 'Host'}
                          </span>
                        )}
                        <span className="tabular-nums rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                          {session.questions.length} preg.
                        </span>
                      </div>
                    </div>

                    <div>
                      <h3 className="font-display line-clamp-2 text-lg font-extrabold text-slate-900">
                        {session.title}
                      </h3>
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                        {session.description ||
                          `Creada por ${session.ownerDisplayName || session.ownerEmail}`}
                      </p>
                    </div>

                    {activityTypes.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {activityTypes.map((type) => (
                          <span
                            key={type}
                            className="rounded-lg bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600"
                          >
                            {ACTIVITY_LABELS[type]}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="mt-5 space-y-2.5 border-t border-slate-100 pt-4">
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>Actualizada</span>
                      <span className="tabular-nums">
                        {new Date(session.updatedAt).toLocaleDateString('es-MX', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={
                          session.questions.length === 0 ||
                          busyActionId === `launch_${session.id}`
                        }
                        onClick={() => void handleLaunchRoom(session)}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white text-shadow-crisp shadow-sm transition hover:bg-indigo-700 disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5" />
                        {busyActionId === `launch_${session.id}`
                          ? 'Abriendo...'
                          : 'Lanzar sala'}
                      </button>

                      {editable && (
                        <Link
                          to={`/builder/${session.id}`}
                          className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-indigo-600" />
                          Editar
                        </Link>
                      )}

                      <button
                        type="button"
                        disabled={busyActionId === `dup_${session.id}`}
                        onClick={() => void handleDuplicate(session)}
                        title="Duplicar en mis sesiones"
                        className="inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-violet-50 hover:text-violet-700"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Duplicar
                      </button>

                      {isOwner && (
                        <button
                          type="button"
                          onClick={() => {
                            if (confirmDeleteId === session.id) {
                              void handleDelete(session.id);
                            } else {
                              setConfirmDeleteId(session.id);
                            }
                          }}
                          title="Eliminar sesión"
                          className={`inline-flex items-center justify-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-bold transition ${
                            confirmDeleteId === session.id
                              ? 'border-rose-500 bg-rose-600 text-white'
                              : 'border-slate-200 bg-white text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600'
                          }`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          {confirmDeleteId === session.id ? '¿Confirmar?' : ''}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
