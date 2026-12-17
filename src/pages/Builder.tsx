import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type MouseEvent,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  CheckCircle2,
  Copy,
  Crosshair,
  Eye,
  Gift,
  Globe,
  Image as ImageIcon,
  ListOrdered,
  Lock,
  Play,
  Plus,
  Save,
  ShieldAlert,
  Sparkles,
  Swords,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import {
  createDefaultQuestion,
  duplicateSession,
  fetchSessionById,
  generateId,
  saveSession,
} from '../lib/sessionService';
import { launchRoomFromSession } from '../lib/roomService';
import type {
  ActivityType,
  Question,
  QuestionOption,
  Session,
  SessionRole,
  SessionVisibility,
} from '../types/quizlab';

const ACTIVITY_META: Record<
  ActivityType,
  { label: string; shortDesc: string; chipClass: string }
> = {
  classic: {
    label: 'Clásica',
    shortDesc: 'Opción múltiple rápida',
    chipClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
  wally: {
    label: 'Wally',
    shortDesc: 'Clic en imagen WebP',
    chipClass: 'bg-sky-50 text-sky-700 border-sky-200',
  },
  impostor: {
    label: 'Impostor',
    shortDesc: 'Encuentra al intruso',
    chipClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  sequence: {
    label: 'Secuencia',
    shortDesc: 'Ordena los pasos',
    chipClass: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  team_duel: {
    label: 'Duelo de Equipos',
    shortDesc: 'Snake Draft cooperativo',
    chipClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
};

const OPTION_PALETTES = [
  { bg: 'bg-indigo-600', ring: 'border-indigo-300', hex: '#4F46E5' },
  { bg: 'bg-rose-500', ring: 'border-rose-300', hex: '#FF4D6D' },
  { bg: 'bg-sky-500', ring: 'border-sky-300', hex: '#0EA5E9' },
  { bg: 'bg-emerald-500', ring: 'border-emerald-300', hex: '#10B981' },
  { bg: 'bg-amber-400', ring: 'border-amber-300', hex: '#FBBF24' },
  { bg: 'bg-violet-600', ring: 'border-violet-300', hex: '#7C3AED' },
];

const TIME_LIMIT_OPTIONS = [10, 15, 20, 30, 45, 60, 90];
const POINTS_OPTIONS = [500, 1000, 1500, 2000];

async function convertFileToOptimizedWebP(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Formato de imagen inválido.'));
    image.src = dataUrl;
  });

  const maxDimension = 1200;
  const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, width, height);
  return canvas.toDataURL('image/webp', 0.78);
}

export default function Builder() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const { user, isDemoSession } = useAuth();
  const navigate = useNavigate();

  const [session, setSession] = useState<Session | null>(null);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [launching, setLaunching] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<string | null>(null);

  const [visibilityModalOpen, setVisibilityModalOpen] = useState(false);
  const [newShareEmail, setNewShareEmail] = useState('');
  const [newShareRole, setNewShareRole] = useState<SessionRole>('editor');
  const [wallyUploadMsg, setWallyUploadMsg] = useState<string | null>(null);

  const wallyContainerRef = useRef<HTMLDivElement | null>(null);
  const questionCardRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const pendingScrollIdRef = useRef<string | null>(null);

  useEffect(() => {
    const targetId = pendingScrollIdRef.current;
    if (!targetId) return;
    const el = questionCardRefs.current[targetId];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      pendingScrollIdRef.current = null;
    }
  }, [session?.questions.length]);

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    setLoading(true);
    setLoadError(null);

    fetchSessionById(sessionId, isDemoSession)
      .then((found) => {
        if (!active) return;
        if (!found) {
          setLoadError('No se encontró la sesión solicitada.');
          setSession(null);
        } else {
          const questions =
            found.questions.length > 0
              ? found.questions
              : [createDefaultQuestion('classic', 0)];
          setSession({ ...found, questions });
          setSelectedIndex(0);
          setDirty(false);
        }
      })
      .catch((error) => {
        if (!active) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : 'No tienes permiso o no se pudo cargar la sesión.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [sessionId, isDemoSession]);

  const userEmailLower = (user?.email ?? '').trim().toLowerCase();
  const isOwner = Boolean(session && user && session.ownerUid === user.uid);
  const isEditor = Boolean(
    session &&
      userEmailLower &&
      session.visibility === 'shared' &&
      session.roles?.[userEmailLower] === 'editor',
  );
  const canEdit = isOwner || isEditor;

  const currentQuestion: Question | null =
    session && session.questions[selectedIndex]
      ? session.questions[selectedIndex]
      : null;

  const updateSessionState = (updater: (prev: Session) => Session) => {
    if (!canEdit) return;
    setSession((prev) => (prev ? updater(prev) : prev));
    setDirty(true);
    setSaveFeedback(null);
  };

  const updateCurrentQuestion = (updater: (q: Question) => Question) => {
    updateSessionState((prev) => {
      const nextQuestions = prev.questions.map((q, idx) =>
        idx === selectedIndex ? updater(q) : q,
      );
      return { ...prev, questions: nextQuestions };
    });
  };

  const handleSave = async (): Promise<Session | null> => {
    if (!session || !canEdit) return session;
    setSaving(true);
    setLoadError(null);
    try {
      const saved = await saveSession(session, isDemoSession);
      setSession(saved);
      setDirty(false);
      setSaveFeedback('Guardado correctamente');
      window.setTimeout(() => setSaveFeedback(null), 2600);
      return saved;
    } catch (error) {
      setLoadError(
        error instanceof Error
          ? error.message
          : 'Error al guardar la sesión en Firestore.',
      );
      return null;
    } finally {
      setSaving(false);
    }
  };

  const handleLaunchRoom = async () => {
    if (!session || !user) return;
    setLaunching(true);
    try {
      let latest = session;
      if (dirty && canEdit) {
        const saved = await handleSave();
        if (!saved) return;
        latest = saved;
      }
      const roomCode = await launchRoomFromSession(
        latest,
        { uid: user.uid, email: user.email },
        isDemoSession,
      );
      navigate(`/lobby/${roomCode}`);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : 'No se pudo lanzar la sala.',
      );
    } finally {
      setLaunching(false);
    }
  };

  const handleDuplicateToMine = async () => {
    if (!session || !user) return;
    setSaving(true);
    try {
      const cloned = await duplicateSession(session, user, isDemoSession);
      navigate(`/builder/${cloned.id}`);
    } catch (error) {
      setLoadError(
        error instanceof Error ? error.message : 'No se pudo duplicar.',
      );
    } finally {
      setSaving(false);
    }
  };

  // Gestión de lista de preguntas (Columna izquierda)
  const handleAddQuestion = () => {
    if (!session) return;
    const nextQ = createDefaultQuestion('classic', session.questions.length);
    pendingScrollIdRef.current = nextQ.id;
    updateSessionState((prev) => ({
      ...prev,
      questions: [...prev.questions, nextQ],
    }));
    setSelectedIndex(session.questions.length);
  };

  const handleDuplicateQuestion = (idx: number) => {
    if (!session) return;
    const source = session.questions[idx];
    const cloned: Question = {
      ...JSON.parse(JSON.stringify(source)),
      id: generateId('q'),
    };
    pendingScrollIdRef.current = cloned.id;
    updateSessionState((prev) => {
      const next = [...prev.questions];
      next.splice(idx + 1, 0, cloned);
      return { ...prev, questions: next };
    });
    setSelectedIndex(idx + 1);
  };

  const handleMoveQuestion = (idx: number, direction: -1 | 1) => {
    if (!session) return;
    const target = idx + direction;
    if (target < 0 || target >= session.questions.length) return;
    updateSessionState((prev) => {
      const next = [...prev.questions];
      const [moved] = next.splice(idx, 1);
      next.splice(target, 0, moved);
      return { ...prev, questions: next };
    });
    setSelectedIndex(target);
  };

  const handleDeleteQuestion = (idx: number) => {
    if (!session || session.questions.length <= 1) return;
    updateSessionState((prev) => ({
      ...prev,
      questions: prev.questions.filter((_, i) => i !== idx),
    }));
    setSelectedIndex((prevIdx) =>
      prevIdx >= session.questions.length - 1
        ? Math.max(0, session.questions.length - 2)
        : prevIdx > idx
          ? prevIdx - 1
          : prevIdx,
    );
  };

  // Cambio de tipo de actividad conservando prompt, tiempo y puntos
  const handleChangeActivityType = (newType: ActivityType) => {
    if (!currentQuestion || currentQuestion.type === newType) return;
    const template = createDefaultQuestion(newType, currentQuestion.order);
    updateCurrentQuestion((q) => ({
      ...template,
      id: q.id,
      order: q.order,
      prompt: q.prompt || template.prompt,
      timeLimitSec: q.timeLimitSec,
      points: q.points,
      isBonus: Boolean(q.isBonus),
      explanation: q.explanation,
      options:
        newType === 'classic' || newType === 'team_duel'
          ? q.options && q.options.length >= 2
            ? q.options
            : template.options
          : undefined,
      correctOptionIds:
        newType === 'classic' || newType === 'team_duel'
          ? q.correctOptionIds && q.correctOptionIds.length > 0
            ? q.correctOptionIds
            : template.correctOptionIds
          : undefined,
      wallyConfig:
        newType === 'wally'
          ? q.wallyConfig ?? template.wallyConfig
          : q.wallyConfig,
      impostorConfig:
        newType === 'impostor'
          ? q.impostorConfig ?? template.impostorConfig
          : q.impostorConfig,
      sequenceConfig:
        newType === 'sequence'
          ? q.sequenceConfig ?? template.sequenceConfig
          : q.sequenceConfig,
      teamDuelConfig:
        newType === 'team_duel'
          ? q.teamDuelConfig ?? template.teamDuelConfig
          : q.teamDuelConfig,
    }));
  };

  // Wally: click en imagen para posicionar círculo objetivo
  const handleWallyImageClick = (e: MouseEvent<HTMLDivElement>) => {
    if (!canEdit || !wallyContainerRef.current) return;
    const rect = wallyContainerRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const xPercent = Math.min(
      100,
      Math.max(0, Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10),
    );
    const yPercent = Math.min(
      100,
      Math.max(0, Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10),
    );

    updateCurrentQuestion((q) => {
      const prevWally = q.wallyConfig ?? {
        imageUrl: '',
        targetArea: { xPercent: 50, yPercent: 50, radiusPercent: 10, shape: 'circle' },
      };
      return {
        ...q,
        wallyConfig: {
          ...prevWally,
          targetArea: {
            ...prevWally.targetArea,
            xPercent,
            yPercent,
            shape: 'circle',
          },
        },
      };
    });
  };

  const handleWallyFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setWallyUploadMsg(null);
    try {
      const webpDataUrl = await convertFileToOptimizedWebP(file);
      updateCurrentQuestion((q) => {
        const prevWally = q.wallyConfig ?? {
          imageUrl: '',
          targetArea: { xPercent: 50, yPercent: 50, radiusPercent: 10, shape: 'circle' },
        };
        return {
          ...q,
          wallyConfig: {
            ...prevWally,
            imageUrl: webpDataUrl,
          },
        };
      });
      setWallyUploadMsg('Imagen optimizada a formato WebP.');
    } catch (error) {
      setWallyUploadMsg(
        error instanceof Error ? error.message : 'No se pudo procesar la imagen.',
      );
    } finally {
      e.target.value = '';
    }
  };

  // Compartir por email
  const handleAddSharedEmail = () => {
    if (!isOwner || !session) return;
    const clean = newShareEmail.trim().toLowerCase();
    if (!clean || !clean.includes('@')) return;
    if (clean === session.ownerEmail.toLowerCase()) return;

    updateSessionState((prev) => {
      const nextEmails = prev.allowedEmails.includes(clean)
        ? prev.allowedEmails
        : [...prev.allowedEmails, clean];
      return {
        ...prev,
        visibility: 'shared',
        allowedEmails: nextEmails,
        roles: {
          ...prev.roles,
          [clean]: newShareRole,
        },
      };
    });
    setNewShareEmail('');
  };

  const handleRemoveSharedEmail = (email: string) => {
    if (!isOwner) return;
    updateSessionState((prev) => {
      const nextRoles = { ...prev.roles };
      delete nextRoles[email];
      return {
        ...prev,
        allowedEmails: prev.allowedEmails.filter((item) => item !== email),
        roles: nextRoles,
      };
    });
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="rounded-3xl border border-indigo-100 bg-white px-8 py-6 text-sm font-bold text-slate-700 shadow-lg">
          Cargando Host Builder...
        </div>
      </div>
    );
  }

  if (!session || !currentQuestion) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md space-y-4 rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-lg">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
          <h2 className="font-display text-xl font-bold text-slate-900">
            No pudimos abrir la sesión
          </h2>
          <p className="text-xs text-slate-600">
            {loadError || 'La plantilla no existe o no tienes acceso.'}
          </p>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver al Dashboard
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      {/* Barra superior */}
      <header className="sticky top-0 z-20 border-b border-indigo-100 bg-white/95 px-4 py-3 shadow-sm backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <Link
              to="/dashboard"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 transition hover:bg-slate-50"
              title="Volver al Dashboard"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0 flex-1">
              <input
                type="text"
                disabled={!canEdit}
                value={session.title}
                onChange={(e) =>
                  updateSessionState((prev) => ({
                    ...prev,
                    title: e.target.value,
                  }))
                }
                placeholder="Título de tu sesión"
                className="font-display w-full max-w-md truncate rounded-xl border border-transparent bg-transparent px-2 py-1 text-lg font-extrabold text-slate-900 outline-none hover:border-slate-200 focus:border-indigo-400 focus:bg-slate-50 disabled:opacity-80"
              />
              <div className="flex items-center gap-2 px-2 text-[11px] text-slate-500">
                <span className="tabular-nums font-semibold">
                  {session.questions.length} preguntas
                </span>
                <span>·</span>
                <span>
                  {dirty
                    ? 'Cambios sin guardar'
                    : saveFeedback ?? 'Sincronizado'}
                </span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!canEdit && (
              <button
                type="button"
                onClick={() => void handleDuplicateToMine()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-amber-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-sm hover:bg-amber-300"
              >
                <Copy className="h-3.5 w-3.5" />
                Solo lectura · Duplicar para editar
              </button>
            )}

            <button
              type="button"
              onClick={() => setVisibilityModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
            >
              {session.visibility === 'private' ? (
                <Lock className="h-3.5 w-3.5 text-slate-500" />
              ) : session.visibility === 'shared' ? (
                <Users className="h-3.5 w-3.5 text-sky-600" />
              ) : (
                <Globe className="h-3.5 w-3.5 text-emerald-600" />
              )}
              Compartir / Visibilidad
            </button>

            {canEdit && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100 disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                {saving ? 'Guardando...' : 'Guardar'}
              </button>
            )}

            <button
              type="button"
              disabled={launching || session.questions.length === 0}
              onClick={() => void handleLaunchRoom()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white text-shadow-crisp shadow-md shadow-indigo-500/20 transition hover:bg-indigo-700 disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5" />
              {launching ? 'Lanzando...' : 'Lanzar sala'}
            </button>
          </div>
        </div>

        {loadError && (
          <div className="mx-auto mt-2 max-w-[1440px] rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
            {loadError}
          </div>
        )}
      </header>

      {/* Layout en 3 columnas */}
      <main className="mx-auto grid w-full max-w-[1440px] flex-1 gap-5 p-4 sm:p-6 lg:grid-cols-12 lg:items-start">
        {/* Columna Izquierda: Lista de preguntas */}
        <aside className="flex flex-col overflow-hidden rounded-3xl border border-slate-200/90 bg-white/95 p-4 shadow-md shadow-slate-900/5 lg:col-span-3 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6.5rem)]">
          <div className="mb-3 flex shrink-0 items-center justify-between">
            <h2 className="font-display text-sm font-extrabold text-slate-900 uppercase">
              Preguntas
            </h2>
            <span className="tabular-nums rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
              {session.questions.length}
            </span>
          </div>

          <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1">
            {session.questions.map((q, idx) => {
              const active = idx === selectedIndex;
              const meta = ACTIVITY_META[q.type];
              const isBonus = Boolean(q.isBonus);
              return (
                <div
                  key={q.id}
                  ref={(el) => {
                    questionCardRefs.current[q.id] = el;
                  }}
                  onClick={() => setSelectedIndex(idx)}
                  className={`cursor-pointer rounded-2xl border p-3 transition ${
                    active
                      ? isBonus
                        ? 'border-amber-400 bg-amber-50/60 ring-2 ring-indigo-500/20'
                        : 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/15'
                      : isBonus
                        ? 'border-amber-300 bg-amber-50/35 hover:border-amber-400'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="tabular-nums inline-flex h-6 w-6 items-center justify-center rounded-lg bg-slate-900 text-[11px] font-extrabold text-white">
                      {idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      {isBonus && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-slate-950 shadow-2xs">
                          <Gift className="h-2.5 w-2.5" />
                          BONUS
                        </span>
                      )}
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${meta.chipClass}`}
                      >
                        {meta.label}
                      </span>
                    </div>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs font-semibold text-slate-800">
                    {q.prompt || 'Pregunta sin enunciado'}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[10px] font-bold text-slate-400">
                    <span className="tabular-nums">{q.timeLimitSec}s · {q.points} pts</span>
                    {canEdit && (
                      <div
                        className="flex items-center gap-1"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => handleMoveQuestion(idx, -1)}
                          className="rounded p-1 hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-30"
                          title="Subir"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === session.questions.length - 1}
                          onClick={() => handleMoveQuestion(idx, 1)}
                          className="rounded p-1 hover:bg-slate-200/70 hover:text-slate-800 disabled:opacity-30"
                          title="Bajar"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDuplicateQuestion(idx)}
                          className="rounded p-1 hover:bg-indigo-100 hover:text-indigo-700"
                          title="Duplicar"
                        >
                          <Copy className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={session.questions.length <= 1}
                          onClick={() => handleDeleteQuestion(idx)}
                          className="rounded p-1 hover:bg-rose-100 hover:text-rose-700 disabled:opacity-30"
                          title="Eliminar"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {canEdit && (
            <div className="mt-3 shrink-0 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={handleAddQuestion}
                className="flex w-full items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-indigo-300 bg-indigo-50/50 py-2.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50"
              >
                <Plus className="h-4 w-4" />
                + Agregar pregunta
              </button>
            </div>
          )}
        </aside>

        {/* Columna Central: Editor visual */}
        <section className="space-y-5 rounded-3xl border border-slate-200/90 bg-white/95 p-5 shadow-md shadow-slate-900/5 lg:col-span-6 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6.5rem)] lg:overflow-y-auto sm:p-6">
          {/* Enunciado principal */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold tracking-wider text-indigo-600 uppercase">
                Pregunta #{selectedIndex + 1} ·{' '}
                {ACTIVITY_META[currentQuestion.type].label}
              </span>
            </div>
            <textarea
              rows={2}
              disabled={!canEdit}
              value={currentQuestion.prompt}
              onChange={(e) =>
                updateCurrentQuestion((q) => ({ ...q, prompt: e.target.value }))
              }
              placeholder="Escribe aquí la pregunta para la pantalla del proyector..."
              className="font-display w-full resize-none rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-lg font-bold text-slate-900 outline-none transition focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/15 disabled:opacity-80"
            />
            <input
              type="text"
              disabled={!canEdit}
              value={currentQuestion.explanation ?? ''}
              onChange={(e) =>
                updateCurrentQuestion((q) => ({
                  ...q,
                  explanation: e.target.value,
                }))
              }
              placeholder="Explicación opcional (se mostrará al revelar los resultados)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs text-slate-700 outline-none focus:border-indigo-400 focus:bg-white"
            />
          </div>

          {/* Editor según ActivityType */}
          {(currentQuestion.type === 'classic' ||
            currentQuestion.type === 'team_duel') && (
            <ClassicAndDuelEditor
              question={currentQuestion}
              canEdit={canEdit}
              onUpdate={updateCurrentQuestion}
            />
          )}

          {currentQuestion.type === 'wally' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-3.5 text-xs text-sky-900">
                <div className="flex items-start gap-2">
                  <ImageIcon className="mt-0.5 h-4 w-4 shrink-0 text-sky-600" />
                  <div>
                    <strong>Modo Wally (Imagen interactiva):</strong> Usa
                    imágenes en formato optimizado <strong>WebP</strong> para
                    que carguen al instante en los móviles. Haz clic directo
                    sobre la imagen para colocar el círculo objetivo.
                  </div>
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="url"
                  disabled={!canEdit}
                  value={currentQuestion.wallyConfig?.imageUrl ?? ''}
                  onChange={(e) =>
                    updateCurrentQuestion((q) => ({
                      ...q,
                      wallyConfig: {
                        imageUrl: e.target.value,
                        targetArea: q.wallyConfig?.targetArea ?? {
                          xPercent: 50,
                          yPercent: 50,
                          radiusPercent: 10,
                          shape: 'circle',
                        },
                        hint: q.wallyConfig?.hint ?? '',
                      },
                    }))
                  }
                  placeholder="Pega URL de imagen (.webp recomendado)"
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-800 outline-none focus:border-sky-500 focus:bg-white"
                />

                {canEdit && (
                  <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-sky-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-sky-700">
                    <Upload className="h-3.5 w-3.5" />
                    Subir y convertir a WebP
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => void handleWallyFileUpload(e)}
                    />
                  </label>
                )}
              </div>

              {wallyUploadMsg && (
                <p className="text-[11px] font-semibold text-emerald-700">
                  {wallyUploadMsg}
                </p>
              )}

              {/* Canvas / Imagen interactiva para hacer clic */}
              <div
                ref={wallyContainerRef}
                onClick={handleWallyImageClick}
                className={`relative overflow-hidden rounded-2xl border-2 border-dashed border-slate-300 bg-slate-100 ${
                  currentQuestion.wallyConfig?.imageUrl
                    ? 'cursor-crosshair'
                    : 'flex h-64 items-center justify-center'
                }`}
              >
                {currentQuestion.wallyConfig?.imageUrl ? (
                  <>
                    <img
                      src={currentQuestion.wallyConfig.imageUrl}
                      alt="Escena Wally"
                      className="block max-h-[380px] w-full select-none object-contain"
                      draggable={false}
                    />
                    {(() => {
                      const area = currentQuestion.wallyConfig.targetArea;
                      return (
                        <div
                          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-rose-500 bg-rose-500/25 shadow-[0_0_0_4px_rgba(255,255,255,0.8)]"
                          style={{
                            left: `${area.xPercent}%`,
                            top: `${area.yPercent}%`,
                            width: `${area.radiusPercent * 2}%`,
                            aspectRatio: '1 / 1',
                          }}
                        >
                          <Crosshair className="absolute top-1/2 left-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 text-white drop-shadow" />
                        </div>
                      );
                    })()}
                  </>
                ) : (
                  <div className="p-6 text-center text-xs text-slate-500">
                    <ImageIcon className="mx-auto mb-2 h-8 w-8 text-slate-400" />
                    Pega una URL WebP o sube una imagen para marcar el objetivo
                    con un clic.
                  </div>
                )}
              </div>

              {/* Controles de radio y coordenadas */}
              <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 flex items-center justify-between text-xs font-bold text-slate-700">
                    <span>Radio objetivo</span>
                    <span className="tabular-nums text-sky-700">
                      {currentQuestion.wallyConfig?.targetArea.radiusPercent ?? 10}%
                    </span>
                  </label>
                  <input
                    type="range"
                    min={3}
                    max={30}
                    step={1}
                    disabled={!canEdit}
                    value={
                      currentQuestion.wallyConfig?.targetArea.radiusPercent ?? 10
                    }
                    onChange={(e) => {
                      const radiusPercent = Number(e.target.value);
                      updateCurrentQuestion((q) => ({
                        ...q,
                        wallyConfig: {
                          imageUrl: q.wallyConfig?.imageUrl ?? '',
                          hint: q.wallyConfig?.hint ?? '',
                          targetArea: {
                            xPercent: q.wallyConfig?.targetArea.xPercent ?? 50,
                            yPercent: q.wallyConfig?.targetArea.yPercent ?? 50,
                            radiusPercent,
                            shape: 'circle',
                          },
                        },
                      }));
                    }}
                    className="w-full accent-sky-600"
                  />
                </div>

                <div className="flex flex-col justify-center text-xs text-slate-600">
                  <div className="font-bold text-slate-800">
                    Coordenadas del círculo
                  </div>
                  <div className="tabular-nums mt-0.5 font-mono text-[11px]">
                    xPercent:{' '}
                    {currentQuestion.wallyConfig?.targetArea.xPercent ?? 50}% ·
                    yPercent:{' '}
                    {currentQuestion.wallyConfig?.targetArea.yPercent ?? 50}%
                  </div>
                </div>
              </div>

              <input
                type="text"
                disabled={!canEdit}
                value={currentQuestion.wallyConfig?.hint ?? ''}
                onChange={(e) =>
                  updateCurrentQuestion((q) => ({
                    ...q,
                    wallyConfig: {
                      imageUrl: q.wallyConfig?.imageUrl ?? '',
                      targetArea: q.wallyConfig?.targetArea ?? {
                        xPercent: 50,
                        yPercent: 50,
                        radiusPercent: 10,
                        shape: 'circle',
                      },
                      hint: e.target.value,
                    },
                  }))
                }
                placeholder="Pista opcional (ej. Busca cerca de la esquina superior derecha)"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-800 outline-none focus:border-sky-500 focus:bg-white"
              />
            </div>
          )}

          {currentQuestion.type === 'impostor' && (
            <ImpostorEditor
              question={currentQuestion}
              canEdit={canEdit}
              onUpdate={updateCurrentQuestion}
            />
          )}

          {currentQuestion.type === 'sequence' && (
            <SequenceEditor
              question={currentQuestion}
              canEdit={canEdit}
              onUpdate={updateCurrentQuestion}
            />
          )}
        </section>

        {/* Columna Derecha: Propiedades y Visibilidad */}
        <aside className="space-y-5 rounded-3xl border border-slate-200/90 bg-white/95 p-5 shadow-md shadow-slate-900/5 lg:col-span-3 lg:sticky lg:top-20 lg:max-h-[calc(100vh-6.5rem)] lg:overflow-y-auto">
          <div>
            <h2 className="font-display text-sm font-extrabold text-slate-900 uppercase">
              Tipo de dinámica
            </h2>
            <div className="mt-3 space-y-2">
              {(Object.keys(ACTIVITY_META) as ActivityType[]).map((type) => {
                const meta = ACTIVITY_META[type];
                const active = currentQuestion.type === type;
                return (
                  <button
                    key={type}
                    type="button"
                    disabled={!canEdit}
                    onClick={() => handleChangeActivityType(type)}
                    className={`flex w-full items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition ${
                      active
                        ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/15'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-extrabold text-slate-900">
                        {meta.label}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {meta.shortDesc}
                      </div>
                    </div>
                    {active && <Check className="h-4 w-4 text-indigo-600" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-4 border-t border-slate-100 pt-4">
            <div>
              <label className="mb-2 block text-xs font-bold text-slate-700 uppercase">
                Tiempo límite
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {TIME_LIMIT_OPTIONS.map((sec) => {
                  const active = currentQuestion.timeLimitSec === sec;
                  return (
                    <button
                      key={sec}
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        updateCurrentQuestion((q) => ({
                          ...q,
                          timeLimitSec: sec,
                        }))
                      }
                      className={`tabular-nums rounded-xl border py-1.5 text-xs font-bold transition ${
                        active
                          ? 'border-indigo-600 bg-indigo-600 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {sec}s
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-2 block text-xs font-bold text-slate-700 uppercase">
                Puntaje base
              </label>
              <div className="grid grid-cols-2 gap-2">
                {POINTS_OPTIONS.map((pts) => {
                  const active = currentQuestion.points === pts;
                  return (
                    <button
                      key={pts}
                      type="button"
                      disabled={!canEdit}
                      onClick={() =>
                        updateCurrentQuestion((q) => ({ ...q, points: pts }))
                      }
                      className={`tabular-nums rounded-xl border py-2 text-xs font-bold transition ${
                        active
                          ? 'border-amber-400 bg-amber-400 text-slate-950'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {pts} pts
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Toggle Pregunta Bonus / Regalo */}
            <div
              className={`rounded-2xl border p-3.5 transition ${
                currentQuestion.isBonus
                  ? 'border-amber-300 bg-amber-50/80'
                  : 'border-slate-200 bg-slate-50/60'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      currentQuestion.isBonus
                        ? 'bg-amber-400 text-slate-950 shadow-xs'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    <Gift className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold text-slate-900">
                      Pregunta Bonus / Regalo
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Muestra insignia especial en proyector y móviles
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(currentQuestion.isBonus)}
                  disabled={!canEdit}
                  onClick={() =>
                    updateCurrentQuestion((q) => ({
                      ...q,
                      isBonus: !q.isBonus,
                    }))
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition disabled:opacity-50 ${
                    currentQuestion.isBonus ? 'bg-amber-400' : 'bg-slate-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
                      currentQuestion.isBonus
                        ? 'translate-x-6'
                        : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-3 border-t border-slate-100 pt-4">
            <div className="text-xs font-bold text-slate-700 uppercase">
              Visibilidad de la sesión
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 text-xs">
              <div className="font-bold text-slate-900">
                {session.visibility === 'private'
                  ? 'Privada (solo tú)'
                  : session.visibility === 'shared'
                    ? `Compartida (${session.allowedEmails.length} correos)`
                    : 'Pública (visible para Hosts)'}
              </div>
              <p className="mt-1 text-[11px] text-slate-500">
                Controla quién puede ver, editar o lanzar esta plantilla.
              </p>
              <button
                type="button"
                onClick={() => setVisibilityModalOpen(true)}
                className="mt-3 w-full rounded-xl border border-indigo-200 bg-white py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50"
              >
                Configurar permisos
              </button>
            </div>
          </div>
        </aside>
      </main>

      {/* Modal de Visibilidad y Compartir */}
      {visibilityModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-indigo-100 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-display text-lg font-extrabold text-slate-900">
                  Visibilidad y permisos
                </h3>
                <p className="text-xs text-slate-500">
                  {isOwner
                    ? 'Elige quién puede acceder a esta sesión en Firestore.'
                    : 'Solo el propietario puede modificar la visibilidad.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVisibilityModalOpen(false)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      id: 'private',
                      label: 'Privada',
                      desc: 'Solo dueño',
                      icon: Lock,
                    },
                    {
                      id: 'shared',
                      label: 'Compartida',
                      desc: 'Por correo',
                      icon: Users,
                    },
                    {
                      id: 'public',
                      label: 'Pública',
                      desc: 'Todo QuizLab',
                      icon: Globe,
                    },
                  ] as const
                ).map((item) => {
                  const Icon = item.icon;
                  const active = session.visibility === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={!isOwner}
                      onClick={() =>
                        updateSessionState((prev) => ({
                          ...prev,
                          visibility: item.id as SessionVisibility,
                        }))
                      }
                      className={`rounded-2xl border p-3 text-left transition ${
                        active
                          ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-500/15'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      } disabled:opacity-60`}
                    >
                      <Icon className="h-4 w-4 text-indigo-600" />
                      <div className="mt-1.5 text-xs font-extrabold text-slate-900">
                        {item.label}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {item.desc}
                      </div>
                    </button>
                  );
                })}
              </div>

              {session.visibility === 'shared' && (
                <div className="space-y-3 rounded-2xl border border-sky-100 bg-sky-50/50 p-4">
                  <div className="text-xs font-bold text-slate-800">
                    Colaboradores autorizados
                  </div>

                  {isOwner && (
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="email"
                        value={newShareEmail}
                        onChange={(e) => setNewShareEmail(e.target.value)}
                        placeholder="colega@empresa.com"
                        className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 outline-none focus:border-indigo-500"
                      />
                      <select
                        value={newShareRole}
                        onChange={(e) =>
                          setNewShareRole(e.target.value as SessionRole)
                        }
                        className="rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700"
                      >
                        <option value="editor">Rol: Editor</option>
                        <option value="host">Rol: Host</option>
                      </select>
                      <button
                        type="button"
                        onClick={handleAddSharedEmail}
                        className="inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Agregar
                      </button>
                    </div>
                  )}

                  {session.allowedEmails.length === 0 ? (
                    <p className="text-[11px] text-slate-500">
                      Aún no agregas correos. Agrega uno con rol{' '}
                      <strong>Host</strong> (solo ver/lanzar) o{' '}
                      <strong>Editor</strong> (editar preguntas).
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {session.allowedEmails.map((email) => (
                        <li
                          key={email}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                        >
                          <span className="truncate font-semibold text-slate-800">
                            {email}
                          </span>
                          <div className="flex items-center gap-2">
                            <select
                              disabled={!isOwner}
                              value={session.roles[email] ?? 'editor'}
                              onChange={(e) =>
                                updateSessionState((prev) => ({
                                  ...prev,
                                  roles: {
                                    ...prev.roles,
                                    [email]: e.target.value as SessionRole,
                                  },
                                }))
                              }
                              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-bold text-slate-700"
                            >
                              <option value="editor">Editor</option>
                              <option value="host">Host</option>
                            </select>
                            {isOwner && (
                              <button
                                type="button"
                                onClick={() => handleRemoveSharedEmail(email)}
                                className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setVisibilityModalOpen(false)}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ClassicAndDuelEditor({
  question,
  canEdit,
  onUpdate,
}: {
  question: Question;
  canEdit: boolean;
  onUpdate: (updater: (q: Question) => Question) => void;
}) {
  const options = question.options ?? [];
  const correctIds = question.correctOptionIds ?? [];
  const allowMultiple = Boolean(question.allowMultiple);

  const toggleCorrect = (optId: string) => {
    if (!canEdit) return;
    onUpdate((q) => {
      const current = q.correctOptionIds ?? [];
      if (q.allowMultiple) {
        const next = current.includes(optId)
          ? current.filter((id) => id !== optId)
          : [...current, optId];
        return {
          ...q,
          correctOptionIds: next.length > 0 ? next : [optId],
        };
      }
      return { ...q, correctOptionIds: [optId] };
    });
  };

  const handleAddOption = () => {
    if (!canEdit || options.length >= 6) return;
    const newOpt: QuestionOption = {
      id: generateId('opt'),
      text: `Opción ${String.fromCharCode(65 + options.length)}`,
      color: OPTION_PALETTES[options.length % OPTION_PALETTES.length].hex,
    };
    onUpdate((q) => ({
      ...q,
      options: [...(q.options ?? []), newOpt],
    }));
  };

  const handleRemoveOption = (optId: string) => {
    if (!canEdit || options.length <= 2) return;
    onUpdate((q) => {
      const nextOpts = (q.options ?? []).filter((o) => o.id !== optId);
      const nextCorrect = (q.correctOptionIds ?? []).filter(
        (id) => id !== optId,
      );
      return {
        ...q,
        options: nextOpts,
        correctOptionIds:
          nextCorrect.length > 0 ? nextCorrect : [nextOpts[0].id],
      };
    });
  };

  return (
    <div className="space-y-4">
      {question.type === 'team_duel' && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Swords className="h-4 w-4 text-emerald-700" />
              <span className="text-xs font-extrabold text-emerald-900">
                Duelo por Equipos · Snake Draft automático
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <label className="font-bold text-emerald-900">Equipos:</label>
              <select
                disabled={!canEdit}
                value={question.teamDuelConfig?.teamCount ?? 2}
                onChange={(e) =>
                  onUpdate((q) => ({
                    ...q,
                    teamDuelConfig: {
                      teamCount: Number(e.target.value),
                      draftStyle: 'snake',
                      bonusPoints: q.teamDuelConfig?.bonusPoints ?? 500,
                    },
                  }))
                }
                className="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-xs font-bold text-slate-800"
              >
                <option value={2}>2 equipos</option>
                <option value={3}>3 equipos</option>
                <option value={4}>4 equipos</option>
              </select>
            </div>
          </div>
          <p className="mt-1.5 text-[11px] text-emerald-800">
            Al iniciar el duelo, los jugadores se repartirán en orden serpiente
            según el ranking actual para equilibrar los equipos.
          </p>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-bold text-slate-600">
          Opciones de respuesta (marca la correcta)
        </span>
        {question.type === 'classic' && (
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-700">
            <input
              type="checkbox"
              disabled={!canEdit}
              checked={allowMultiple}
              onChange={(e) =>
                onUpdate((q) => ({
                  ...q,
                  allowMultiple: e.target.checked,
                  correctOptionIds: e.target.checked
                    ? q.correctOptionIds
                    : q.correctOptionIds?.slice(0, 1),
                }))
              }
              className="h-4 w-4 rounded accent-indigo-600"
            />
            Permitir múltiples correctas
          </label>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {options.map((opt, idx) => {
          const palette = OPTION_PALETTES[idx % OPTION_PALETTES.length];
          const isCorrect = correctIds.includes(opt.id);
          return (
            <div
              key={opt.id}
              className={`flex items-center gap-2.5 rounded-2xl border-2 p-3 transition ${
                isCorrect
                  ? 'border-emerald-500 bg-emerald-50/50 shadow-sm'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <button
                type="button"
                disabled={!canEdit}
                onClick={() => toggleCorrect(opt.id)}
                title="Marcar como correcta"
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white transition ${
                  isCorrect ? 'bg-emerald-500' : palette.bg
                }`}
              >
                {isCorrect ? (
                  <CheckCircle2 className="h-5 w-5" />
                ) : (
                  <span className="text-xs font-extrabold">
                    {String.fromCharCode(65 + idx)}
                  </span>
                )}
              </button>

              <input
                type="text"
                disabled={!canEdit}
                value={opt.text}
                onChange={(e) =>
                  onUpdate((q) => ({
                    ...q,
                    options: (q.options ?? []).map((item) =>
                      item.id === opt.id
                        ? { ...item, text: e.target.value }
                        : item,
                    ),
                  }))
                }
                className="min-w-0 flex-1 bg-transparent text-sm font-bold text-slate-800 outline-none"
              />

              {canEdit && options.length > 2 && (
                <button
                  type="button"
                  onClick={() => handleRemoveOption(opt.id)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {canEdit && options.length < 6 && (
        <button
          type="button"
          onClick={handleAddOption}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
        >
          <Plus className="h-3.5 w-3.5" />
          Añadir opción ({options.length}/6)
        </button>
      )}
    </div>
  );
}

function ImpostorEditor({
  question,
  canEdit,
  onUpdate,
}: {
  question: Question;
  canEdit: boolean;
  onUpdate: (updater: (q: Question) => Question) => void;
}) {
  const config = question.impostorConfig ?? {
    items: [],
    impostorOptionId: '',
    categoryHint: '',
  };

  const handleAddItem = () => {
    if (!canEdit || config.items.length >= 6) return;
    const newItem: QuestionOption = {
      id: generateId('imp'),
      text: `Elemento ${config.items.length + 1}`,
    };
    onUpdate((q) => ({
      ...q,
      impostorConfig: {
        ...config,
        items: [...config.items, newItem],
      },
    }));
  };

  const handleRemoveItem = (id: string) => {
    if (!canEdit || config.items.length <= 3) return;
    const nextItems = config.items.filter((i) => i.id !== id);
    onUpdate((q) => ({
      ...q,
      impostorConfig: {
        ...config,
        items: nextItems,
        impostorOptionId:
          config.impostorOptionId === id
            ? nextItems[0].id
            : config.impostorOptionId,
      },
    }));
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-3.5 text-xs text-rose-900">
        <div className="flex items-center gap-2 font-bold">
          <Eye className="h-4 w-4 text-rose-600" />
          Modo Impostor: selecciona exactamente 1 elemento que NO encaja.
        </div>
      </div>

      <input
        type="text"
        disabled={!canEdit}
        value={config.categoryHint ?? ''}
        onChange={(e) =>
          onUpdate((q) => ({
            ...q,
            impostorConfig: {
              ...config,
              categoryHint: e.target.value,
            },
          }))
        }
        placeholder="Pista de categoría (ej. Lenguajes de backend vs frontend)"
        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-800 outline-none focus:border-rose-400 focus:bg-white"
      />

      <div className="grid gap-3 sm:grid-cols-2">
        {config.items.map((item) => {
          const isImpostor = config.impostorOptionId === item.id;
          return (
            <div
              key={item.id}
              className={`flex items-center gap-2.5 rounded-2xl border-2 p-3 transition ${
                isImpostor
                  ? 'border-rose-500 bg-rose-50/70'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <button
                type="button"
                disabled={!canEdit}
                onClick={() =>
                  onUpdate((q) => ({
                    ...q,
                    impostorConfig: {
                      ...config,
                      impostorOptionId: item.id,
                    },
                  }))
                }
                className={`shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold transition ${
                  isImpostor
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-rose-100 hover:text-rose-700'
                }`}
              >
                {isImpostor ? 'IMPOSTOR' : 'Normal'}
              </button>

              <input
                type="text"
                disabled={!canEdit}
                value={item.text}
                onChange={(e) =>
                  onUpdate((q) => ({
                    ...q,
                    impostorConfig: {
                      ...config,
                      items: config.items.map((entry) =>
                        entry.id === item.id
                          ? { ...entry, text: e.target.value }
                          : entry,
                      ),
                    },
                  }))
                }
                className="min-w-0 flex-1 bg-transparent text-sm font-bold text-slate-800 outline-none"
              />

              {canEdit && config.items.length > 3 && (
                <button
                  type="button"
                  onClick={() => handleRemoveItem(item.id)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {canEdit && config.items.length < 6 && (
        <button
          type="button"
          onClick={handleAddItem}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
        >
          <Plus className="h-3.5 w-3.5" />
          Añadir elemento ({config.items.length}/6)
        </button>
      )}
    </div>
  );
}

function SequenceEditor({
  question,
  canEdit,
  onUpdate,
}: {
  question: Question;
  canEdit: boolean;
  onUpdate: (updater: (q: Question) => Question) => void;
}) {
  const config = question.sequenceConfig ?? {
    items: [],
    correctOrderIds: [],
  };

  const orderedItems = config.correctOrderIds
    .map((id) => config.items.find((item) => item.id === id))
    .filter((item): item is QuestionOption => Boolean(item));

  const moveStep = (index: number, dir: -1 | 1) => {
    if (!canEdit) return;
    const target = index + dir;
    if (target < 0 || target >= orderedItems.length) return;
    const nextOrder = [...orderedItems];
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(target, 0, moved);
    onUpdate((q) => ({
      ...q,
      sequenceConfig: {
        items: nextOrder,
        correctOrderIds: nextOrder.map((i) => i.id),
      },
    }));
  };

  const handleAddStep = () => {
    if (!canEdit || orderedItems.length >= 6) return;
    const newStep: QuestionOption = {
      id: generateId('seq'),
      text: `Paso ${orderedItems.length + 1}`,
    };
    const nextItems = [...orderedItems, newStep];
    onUpdate((q) => ({
      ...q,
      sequenceConfig: {
        items: nextItems,
        correctOrderIds: nextItems.map((i) => i.id),
      },
    }));
  };

  const handleRemoveStep = (id: string) => {
    if (!canEdit || orderedItems.length <= 3) return;
    const nextItems = orderedItems.filter((i) => i.id !== id);
    onUpdate((q) => ({
      ...q,
      sequenceConfig: {
        items: nextItems,
        correctOrderIds: nextItems.map((i) => i.id),
      },
    }));
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs text-amber-900">
        <div className="flex items-center gap-2 font-bold">
          <ListOrdered className="h-4 w-4 text-amber-700" />
          Modo Secuencia: define el orden correcto de arriba hacia abajo (al
          jugar se mezclarán automáticamente).
        </div>
      </div>

      <div className="space-y-2.5">
        {orderedItems.map((step, idx) => (
          <div
            key={step.id}
            className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs"
          >
            <span className="tabular-nums flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-xs font-extrabold text-slate-950">
              {idx + 1}
            </span>

            <input
              type="text"
              disabled={!canEdit}
              value={step.text}
              onChange={(e) => {
                const nextItems = orderedItems.map((entry) =>
                  entry.id === step.id
                    ? { ...entry, text: e.target.value }
                    : entry,
                );
                onUpdate((q) => ({
                  ...q,
                  sequenceConfig: {
                    items: nextItems,
                    correctOrderIds: nextItems.map((i) => i.id),
                  },
                }));
              }}
              className="min-w-0 flex-1 bg-transparent text-sm font-bold text-slate-800 outline-none"
            />

            {canEdit && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveStep(idx, -1)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === orderedItems.length - 1}
                  onClick={() => moveStep(idx, 1)}
                  className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                {orderedItems.length > 3 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveStep(step.id)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      {canEdit && orderedItems.length < 6 && (
        <button
          type="button"
          onClick={handleAddStep}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
        >
          <Sparkles className="h-3.5 w-3.5 text-amber-500" />
          Añadir paso ({orderedItems.length}/6)
        </button>
      )}
    </div>
  );
}
