import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Crown,
  Flame,
  Gamepad2,
  Lock,
  Send,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { AvatarSVG, DEFAULT_AVATAR } from '../components/AvatarSVG';
import { useAuth } from '../contexts/AuthContext';
import {
  sendPlayerReaction,
  submitPlayerAnswer,
  subscribeToRoomAsPlayer,
  type PlayerRoomSnapshot,
} from '../lib/roomService';
import type {
  AvatarConfig,
  PlayerAnswerPayload,
  ReactionType,
} from '../types/quizlab';

interface StoredPlayerProfile {
  uid: string;
  nickname: string;
  avatar: AvatarConfig;
  isSpectator?: boolean;
}

const BUTTON_PALETTES = [
  'bg-indigo-600 hover:bg-indigo-700 border-indigo-400 text-white',
  'bg-rose-500 hover:bg-rose-600 border-rose-300 text-white',
  'bg-sky-500 hover:bg-sky-600 border-sky-300 text-white',
  'bg-emerald-500 hover:bg-emerald-600 border-emerald-300 text-white',
  'bg-amber-400 hover:bg-amber-500 border-amber-200 text-slate-950',
  'bg-violet-600 hover:bg-violet-700 border-violet-400 text-white',
];

const REACTION_BUTTONS: Array<{
  type: ReactionType;
  emoji: string;
  label: string;
  btnClass: string;
}> = [
  {
    type: 'fire',
    emoji: '🔥',
    label: '¡Fuego!',
    btnClass: 'from-rose-500 to-orange-500 shadow-rose-500/25',
  },
  {
    type: 'clap',
    emoji: '👏',
    label: '¡Aplausos!',
    btnClass: 'from-indigo-500 to-violet-600 shadow-indigo-500/25',
  },
  {
    type: 'wow',
    emoji: '😱',
    label: '¡Increíble!',
    btnClass: 'from-sky-500 to-cyan-500 shadow-sky-500/25',
  },
  {
    type: 'laugh',
    emoji: '😂',
    label: '¡Jaja!',
    btnClass: 'from-amber-400 to-amber-500 shadow-amber-500/25 text-slate-950',
  },
];

const REACTION_THROTTLE_MS = 1500;

export default function Play() {
  const { roomCode = '' } = useParams<{ roomCode: string }>();
  const { user, isDemoSession } = useAuth();

  const [storedProfile] = useState<StoredPlayerProfile>(() => {
    try {
      const raw = sessionStorage.getItem(`quizlab_player_profile_${roomCode}`);
      if (raw) return JSON.parse(raw) as StoredPlayerProfile;
    } catch {
      // Ignorar errores de sessionStorage
    }
    return {
      uid: '',
      nickname: 'Jugador',
      avatar: DEFAULT_AVATAR,
    };
  });

  const playerUid = user?.uid || storedProfile.uid;
  const [snapshot, setSnapshot] = useState<PlayerRoomSnapshot | null>(null);
  const [loading, setLoading] = useState(true);

  // Estados de respuesta local por pregunta
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [wallyPin, setWallyPin] = useState<{
    xPercent: number;
    yPercent: number;
  } | null>(null);
  const [sequenceOrder, setSequenceOrder] = useState<string[]>([]);
  const [tapSelectedSeqId, setTapSelectedSeqId] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [remainingMs, setRemainingMs] = useState(0);

  // Throttle de reacciones (1.5s)
  const [reactionCooldownUntil, setReactionCooldownUntil] = useState(0);
  const [lastReactionSent, setLastReactionSent] = useState<string | null>(null);
  const lastReactionAtRef = useRef(0);

  const wallyImgRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!roomCode) return;
    setLoading(true);
    const useDemo = isDemoSession || playerUid.startsWith('demo-');
    const unsub = subscribeToRoomAsPlayer(
      roomCode,
      playerUid,
      useDemo,
      (nextSnap) => {
        setSnapshot(nextSnap);
        setLoading(false);
      },
    );
    return unsub;
  }, [roomCode, playerUid, isDemoSession]);

  // Reiniciar controles locales al cambiar de pregunta
  const pubQuestion = snapshot?.publicQuestion ?? null;
  useEffect(() => {
    setSelectedIds([]);
    setWallyPin(null);
    setTapSelectedSeqId(null);
    setSubmitError(null);
    if (
      pubQuestion?.type === 'sequence' &&
      Array.isArray(pubQuestion.sequenceItems)
    ) {
      setSequenceOrder(pubQuestion.sequenceItems.map((item) => item.id));
    } else {
      setSequenceOrder([]);
    }
  }, [pubQuestion?.id, snapshot?.currentQuestionIndex]);

  // Reloj local sincronizado con questionEndsAt
  useEffect(() => {
    if (!snapshot || snapshot.status !== 'question' || !snapshot.questionEndsAt) {
      setRemainingMs(0);
      return;
    }
    const endsAt = snapshot.questionEndsAt;
    const update = () => {
      setRemainingMs(Math.max(0, endsAt - Date.now()));
    };
    update();
    const timer = window.setInterval(update, 150);
    return () => window.clearInterval(timer);
  }, [snapshot?.status, snapshot?.questionEndsAt]);

  // Timer visual para reactivar botones de reacción tras 1.5s
  useEffect(() => {
    if (reactionCooldownUntil <= Date.now()) return;
    const delay = reactionCooldownUntil - Date.now();
    const timer = window.setTimeout(() => {
      setReactionCooldownUntil(0);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [reactionCooldownUntil]);

  const activePlayer = snapshot?.player;
  const nickname = activePlayer?.nickname ?? storedProfile.nickname;
  const avatar = activePlayer?.avatar ?? storedProfile.avatar;
  const useDemo = isDemoSession || playerUid.startsWith('demo-');

  const isSpectator = Boolean(
    activePlayer?.eliminated ||
      activePlayer?.isSpectator ||
      activePlayer?.status === 'spectator' ||
      (!activePlayer && storedProfile.isSpectator),
  );

  const myLeaderboardEntry = useMemo(() => {
    if (!Array.isArray(snapshot?.leaderboard)) return null;
    return (
      snapshot.leaderboard.find((entry) => entry.uid === playerUid) ?? null
    );
  }, [snapshot?.leaderboard, playerUid]);

  const myTeam = useMemo(() => {
    const teamId = activePlayer?.teamId;
    if (!teamId || !snapshot?.teams) return null;
    return snapshot.teams[teamId] ?? null;
  }, [activePlayer?.teamId, snapshot?.teams]);

  const handleSubmit = async (answer: PlayerAnswerPayload) => {
    if (!snapshot || !playerUid || submitting || snapshot.mySubmission) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      await submitPlayerAnswer(
        {
          roomCode,
          questionIndex: snapshot.currentQuestionIndex,
          playerUid,
          answer,
        },
        useDemo,
      );
    } catch (error) {
      setSubmitError(
        error instanceof Error
          ? error.message
          : 'No se pudo enviar tu respuesta.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleWallyTap = (e: MouseEvent<HTMLDivElement>) => {
    if (snapshot?.mySubmission || !wallyImgRef.current) return;
    const rect = wallyImgRef.current.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const xPercent = Math.min(
      100,
      Math.max(0, Math.round(((e.clientX - rect.left) / rect.width) * 1000) / 10),
    );
    const yPercent = Math.min(
      100,
      Math.max(0, Math.round(((e.clientY - rect.top) / rect.height) * 1000) / 10),
    );
    setWallyPin({ xPercent, yPercent });
  };

  const moveSequenceItem = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= sequenceOrder.length) return;
    setSequenceOrder((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleSequenceTap = (id: string) => {
    if (!tapSelectedSeqId) {
      setTapSelectedSeqId(id);
      return;
    }
    if (tapSelectedSeqId === id) {
      setTapSelectedSeqId(null);
      return;
    }
    setSequenceOrder((prev) => {
      const idxA = prev.indexOf(tapSelectedSeqId);
      const idxB = prev.indexOf(id);
      if (idxA === -1 || idxB === -1) return prev;
      const next = [...prev];
      [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
      return next;
    });
    setTapSelectedSeqId(null);
  };

  const handleSendReaction = async (type: ReactionType) => {
    if (!playerUid) return;
    const now = Date.now();
    if (now - lastReactionAtRef.current < REACTION_THROTTLE_MS) {
      return;
    }
    lastReactionAtRef.current = now;
    setReactionCooldownUntil(now + REACTION_THROTTLE_MS);
    setLastReactionSent(type);

    try {
      await sendPlayerReaction(
        {
          roomCode,
          uid: playerUid,
          type,
          nickname,
          avatar,
        },
        useDemo,
      );
    } catch {
      // Ignorar si RTDB aplica throttle por diferencia mínima de reloj
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="rounded-3xl border border-indigo-100 bg-white px-8 py-6 text-sm font-bold text-slate-700 shadow-lg">
          Conectando con la sala {roomCode}...
        </div>
      </div>
    );
  }

  if (!snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md space-y-4 rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-lg">
          <XCircle className="mx-auto h-10 w-10 text-rose-500" />
          <h1 className="font-display text-xl font-extrabold text-slate-900">
            Sala {roomCode} no disponible
          </h1>
          <p className="text-xs text-slate-500">
            La sala pudo haber terminado o el PIN no es válido.
          </p>
          <Link
            to="/join"
            className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white"
          >
            Ingresar otro PIN
          </Link>
        </div>
      </div>
    );
  }

  const remainingSec = Math.ceil(remainingMs / 1000);
  const inSpectatorCheeringView =
    isSpectator &&
    snapshot.status !== 'lobby' &&
    snapshot.status !== 'podium' &&
    snapshot.status !== 'finished';
  const reactionDisabled = reactionCooldownUntil > Date.now();

  return (
    <div className="min-h-screen px-4 py-5 sm:px-6">
      <div className="mx-auto max-w-xl space-y-5">
        {/* Cabecera móvil del jugador */}
        <header className="flex items-center justify-between gap-3 rounded-3xl border border-indigo-100 bg-white/95 px-4 py-3 shadow-md shadow-indigo-500/5">
          <div className="flex min-w-0 items-center gap-2.5">
            <AvatarSVG config={avatar} size={42} />
            <div className="min-w-0">
              <div className="truncate text-sm font-extrabold text-slate-900">
                {nickname}
              </div>
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                <span className="tabular-nums">PIN {roomCode}</span>
                {myTeam && (
                  <span
                    className="rounded-full px-2 py-0.5 text-[10px] font-extrabold text-white"
                    style={{ backgroundColor: myTeam.color }}
                  >
                    {myTeam.name}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[10px] font-bold text-slate-400 uppercase">
              Puntaje
            </div>
            <div className="font-display tabular-nums text-lg font-black text-indigo-700">
              {(activePlayer?.score ?? 0).toLocaleString()} pts
            </div>
          </div>
        </header>

        {/* MODO ESPECTADOR (Battle Royale eliminado / espectador en curso) */}
        {inSpectatorCheeringView ? (
          <section className="space-y-6 rounded-3xl border border-violet-200 bg-white/95 p-6 text-center shadow-xl">
            <div className="mx-auto flex flex-col items-center">
              <span className="rounded-full bg-violet-100 px-3.5 py-1 text-xs font-extrabold text-violet-800 uppercase">
                Grada de Espectadores
              </span>
              <div className="mt-3">
                <AvatarSVG config={avatar} size={96} className="drop-shadow" />
              </div>
              <h1 className="font-display mt-3 text-2xl font-extrabold text-slate-900">
                ¡Anima a los sobrevivientes!
              </h1>
              <p className="mt-1 text-xs text-slate-500">
                Tus reacciones hacen brincar tu avatar en la pantalla del
                proyector (enfriamiento de 1.5s).
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              {REACTION_BUTTONS.map((btn) => (
                <button
                  key={btn.type}
                  type="button"
                  disabled={reactionDisabled}
                  onClick={() => void handleSendReaction(btn.type)}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-3xl bg-gradient-to-br p-5 font-extrabold text-white text-shadow-crisp shadow-lg transition active:scale-95 disabled:opacity-50 ${btn.btnClass}`}
                >
                  <span className="text-4xl">{btn.emoji}</span>
                  <span className="text-xs">{btn.label}</span>
                </button>
              ))}
            </div>

            <div className="text-xs font-semibold text-slate-500">
              {reactionDisabled
                ? 'Recargando reacción (1.5s)...'
                : lastReactionSent
                  ? '¡Reacción enviada al proyector!'
                  : 'Toca un botón para reaccionar en vivo'}
            </div>
          </section>
        ) : (
          <>
            {/* LOBBY / COUNTDOWN */}
            {(snapshot.status === 'lobby' || snapshot.status === 'countdown') && (
              <section className="space-y-5 rounded-3xl border border-indigo-100 bg-white/95 p-8 text-center shadow-xl">
                <div className="mx-auto flex justify-center">
                  <div className="animate-avatar-hop">
                    <AvatarSVG
                      config={avatar}
                      size={112}
                      className="drop-shadow-lg"
                    />
                  </div>
                </div>
                <div>
                  {snapshot.status === 'countdown' && pubQuestion?.isBonus && (
                    <div className="mb-3">
                      <span className="animate-bounce inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-400 px-4 py-1.5 text-xs font-black text-slate-950 shadow-md">
                        🎁 PREGUNTA BONUS
                      </span>
                    </div>
                  )}
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                    <Gamepad2 className="h-3.5 w-3.5" />
                    {snapshot.status === 'countdown'
                      ? '¡La partida está comenzando!'
                      : '¡Conectado en el Lobby!'}
                  </span>
                  <h1 className="font-display mt-3 text-2xl font-extrabold text-slate-900">
                    {snapshot.sessionTitle}
                  </h1>
                  <p className="mt-1 text-xs text-slate-500">
                    {snapshot.status === 'countdown'
                      ? 'Prepárate: la pregunta aparecerá en segundos.'
                      : 'Mira tu avatar en la pantalla del Host mientras entran los demás.'}
                  </p>
                </div>
                <div className="inline-flex items-center gap-2 rounded-2xl bg-slate-100 px-4 py-2 text-xs font-bold text-slate-700">
                  <Clock className="h-4 w-4 text-indigo-600" />
                  Modo{' '}
                  {snapshot.gameMode === 'battle_royale'
                    ? 'Battle Royale'
                    : 'Estándar'}
                </div>
              </section>
            )}

            {/* QUESTION */}
            {snapshot.status === 'question' && pubQuestion && (
              <section
                className={`space-y-4 rounded-3xl border bg-white/95 p-5 shadow-xl ${
                  pubQuestion.isBonus
                    ? 'border-amber-300 ring-4 ring-amber-300/25'
                    : 'border-indigo-100'
                }`}
              >
                {pubQuestion.isBonus && (
                  <div className="flex justify-center">
                    <span className="animate-pulse inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-400 px-4 py-1 text-xs font-black tracking-wide text-slate-950 shadow-sm">
                      🎁 PREGUNTA BONUS
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <span className="tabular-nums rounded-xl bg-indigo-50 px-3 py-1 text-xs font-extrabold text-indigo-700">
                    Pregunta {snapshot.currentQuestionIndex + 1}
                  </span>
                  <span
                    className={`tabular-nums inline-flex items-center gap-1.5 rounded-xl px-3 py-1 text-sm font-black ${
                      remainingSec <= 5
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-900 text-white'
                    }`}
                  >
                    <Timer className="h-4 w-4" />
                    {remainingSec}s
                  </span>
                </div>

                {snapshot.fullSyncMobile ? (
                  <h2 className="font-display text-lg font-extrabold text-slate-900 sm:text-xl">
                    {pubQuestion.prompt}
                  </h2>
                ) : (
                  <div className="rounded-2xl bg-sky-50 px-4 py-3 text-xs font-bold text-sky-800">
                    Mira la pregunta en la pantalla del proyector y selecciona tu
                    respuesta aquí abajo.
                  </div>
                )}

                {snapshot.mySubmission ? (
                  <div className="space-y-2 rounded-3xl border border-emerald-200 bg-emerald-50 p-8 text-center">
                    <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
                    <div className="font-display text-xl font-extrabold text-emerald-950">
                      ¡Respuesta enviada!
                    </div>
                    <p className="text-xs text-emerald-800">
                      Esperando a que los demás respondan o termine el reloj...
                    </p>
                  </div>
                ) : (
                  <>
                    {/* CLASSIC / TEAM DUEL */}
                    {(pubQuestion.type === 'classic' ||
                      pubQuestion.type === 'team_duel') && (
                      <div className="space-y-3">
                        {pubQuestion.type === 'team_duel' && myTeam && (
                          <div
                            className="flex items-center justify-center gap-2 rounded-2xl p-2.5 text-xs font-extrabold text-white"
                            style={{ backgroundColor: myTeam.color }}
                          >
                            <Swords className="h-4 w-4" />
                            Representas a {myTeam.name}
                          </div>
                        )}

                        <div className="grid gap-3">
                          {(pubQuestion.options ?? []).map((opt, idx) => {
                            const selected = selectedIds.includes(opt.id);
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                disabled={submitting}
                                onClick={() => {
                                  if (pubQuestion.allowMultiple) {
                                    setSelectedIds((prev) =>
                                      prev.includes(opt.id)
                                        ? prev.filter((id) => id !== opt.id)
                                        : [...prev, opt.id],
                                    );
                                  } else {
                                    void handleSubmit(opt.id);
                                  }
                                }}
                                className={`flex items-center gap-3 rounded-2xl border-2 p-4 text-left font-extrabold text-shadow-crisp shadow-md transition active:scale-[0.98] ${
                                  BUTTON_PALETTES[idx % BUTTON_PALETTES.length]
                                } ${selected ? 'ring-4 ring-slate-900/30' : ''}`}
                              >
                                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black/20 text-sm font-black">
                                  {String.fromCharCode(65 + idx)}
                                </span>
                                <span className="flex-1 text-base">
                                  {snapshot.fullSyncMobile
                                    ? opt.text
                                    : `Opción ${String.fromCharCode(65 + idx)}`}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {pubQuestion.allowMultiple && (
                          <button
                            type="button"
                            disabled={selectedIds.length === 0 || submitting}
                            onClick={() => void handleSubmit(selectedIds)}
                            className="flex w-full items-center justify-center gap-2 rounded-2xl bg-slate-900 py-3.5 text-sm font-extrabold text-white shadow-lg disabled:opacity-50"
                          >
                            <Send className="h-4 w-4" />
                            Enviar selección ({selectedIds.length})
                          </button>
                        )}
                      </div>
                    )}

                    {/* IMPOSTOR */}
                    {pubQuestion.type === 'impostor' && (
                      <div className="space-y-3">
                        {snapshot.fullSyncMobile &&
                          pubQuestion.impostorCategoryHint && (
                            <p className="text-xs font-bold text-rose-700">
                              Pista: {pubQuestion.impostorCategoryHint}
                            </p>
                          )}
                        <div className="grid gap-3">
                          {(pubQuestion.impostorItems ?? []).map((item, idx) => (
                            <button
                              key={item.id}
                              type="button"
                              disabled={submitting}
                              onClick={() => void handleSubmit(item.id)}
                              className={`flex items-center gap-3 rounded-2xl border-2 p-4 text-left font-extrabold text-shadow-crisp shadow-md transition active:scale-[0.98] ${
                                BUTTON_PALETTES[idx % BUTTON_PALETTES.length]
                              }`}
                            >
                              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-black/20 text-sm font-black">
                                {idx + 1}
                              </span>
                              <span className="flex-1 text-base">
                                {snapshot.fullSyncMobile
                                  ? item.text
                                  : `Opción ${idx + 1}`}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* WALLY */}
                    {pubQuestion.type === 'wally' && (
                      <div className="space-y-3">
                        {pubQuestion.wallyHint && (
                          <p className="text-xs font-bold text-sky-700">
                            Pista: {pubQuestion.wallyHint}
                          </p>
                        )}
                        <div
                          ref={wallyImgRef}
                          onClick={handleWallyTap}
                          className="relative cursor-crosshair overflow-hidden rounded-2xl border-2 border-sky-200 bg-slate-100"
                        >
                          {pubQuestion.wallyImageUrl ? (
                            <img
                              src={pubQuestion.wallyImageUrl}
                              alt="Toca el objetivo"
                              className="block max-h-[360px] w-full select-none object-contain"
                              draggable={false}
                            />
                          ) : (
                            <div className="p-8 text-center text-xs text-slate-500">
                              Sin imagen configurada.
                            </div>
                          )}

                          {wallyPin && (
                            <div
                              className="pointer-events-none absolute h-6 w-6 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white bg-rose-600 shadow-lg"
                              style={{
                                left: `${wallyPin.xPercent}%`,
                                top: `${wallyPin.yPercent}%`,
                              }}
                            />
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={!wallyPin || submitting}
                          onClick={() => {
                            if (wallyPin) void handleSubmit(wallyPin);
                          }}
                          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-sky-600 py-3.5 text-sm font-extrabold text-white text-shadow-crisp shadow-lg disabled:opacity-50"
                        >
                          <Send className="h-4 w-4" />
                          {wallyPin
                            ? 'Confirmar ubicación'
                            : 'Toca la imagen para marcar tu pin'}
                        </button>
                      </div>
                    )}

                    {/* SEQUENCE */}
                    {pubQuestion.type === 'sequence' && (
                      <div className="space-y-3">
                        <p className="text-xs font-semibold text-slate-500">
                          Toca dos elementos para intercambiarlos o usa las
                          flechas para ordenar del 1 al {sequenceOrder.length}.
                        </p>
                        <div className="space-y-2">
                          {(sequenceOrder ?? []).map((id, idx) => {
                            const item = (
                              pubQuestion.sequenceItems ?? []
                            ).find((entry) => entry.id === id);
                            const isTapPicked = tapSelectedSeqId === id;
                            return (
                              <div
                                key={id}
                                onClick={() => handleSequenceTap(id)}
                                className={`flex cursor-pointer items-center justify-between gap-2 rounded-2xl border-2 p-3 transition ${
                                  isTapPicked
                                    ? 'border-indigo-600 bg-indigo-50 ring-2 ring-indigo-500/20'
                                    : 'border-slate-200 bg-white'
                                }`}
                              >
                                <div className="flex items-center gap-3">
                                  <span className="tabular-nums flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-400 text-xs font-black text-slate-950">
                                    {idx + 1}
                                  </span>
                                  <span className="text-sm font-bold text-slate-900">
                                    {item?.text ?? id}
                                  </span>
                                </div>

                                <div
                                  className="flex items-center gap-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => moveSequenceItem(idx, -1)}
                                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                                  >
                                    <ArrowUp className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === sequenceOrder.length - 1}
                                    onClick={() => moveSequenceItem(idx, 1)}
                                    className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                                  >
                                    <ArrowDown className="h-4 w-4" />
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          disabled={sequenceOrder.length === 0 || submitting}
                          onClick={() => void handleSubmit(sequenceOrder)}
                          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-amber-400 py-3.5 text-sm font-black text-slate-950 shadow-lg disabled:opacity-50"
                        >
                          <Send className="h-4 w-4" />
                          Enviar orden
                        </button>
                      </div>
                    )}
                  </>
                )}

                {submitError && (
                  <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700">
                    {submitError}
                  </div>
                )}
              </section>
            )}

            {/* LOCKING */}
            {snapshot.status === 'locking' && (
              <section className="space-y-3 rounded-3xl border border-amber-200 bg-white/95 p-10 text-center shadow-xl">
                <Lock className="mx-auto h-12 w-12 animate-bounce text-amber-500" />
                <h2 className="font-display text-2xl font-extrabold text-slate-900">
                  Bloqueando respuestas...
                </h2>
                <p className="text-xs text-slate-500">
                  Un momento, estamos calculando los puntos de esta ronda.
                </p>
              </section>
            )}

            {/* REVEAL / RESULTS */}
            {(snapshot.status === 'reveal' || snapshot.status === 'results') && (
              <section className="space-y-4 rounded-3xl border border-indigo-100 bg-white/95 p-7 text-center shadow-xl">
                {snapshot.myEvaluation?.isCorrect ? (
                  <>
                    <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-500" />
                    <h2 className="font-display text-3xl font-black text-emerald-700">
                      ¡Correcto!
                    </h2>
                    <div className="font-display tabular-nums inline-block rounded-2xl bg-emerald-100 px-5 py-2 text-xl font-black text-emerald-900">
                      +{snapshot.myEvaluation.pointsEarned} pts
                    </div>
                  </>
                ) : (
                  <>
                    <XCircle className="mx-auto h-14 w-14 text-rose-500" />
                    <h2 className="font-display text-3xl font-black text-rose-700">
                      {snapshot.myEvaluation
                        ? snapshot.myEvaluation.pointsEarned > 0
                          ? '¡Puntos parciales!'
                          : '¡Casi!'
                        : 'Sin respuesta a tiempo'}
                    </h2>
                    <div className="font-display tabular-nums inline-block rounded-2xl bg-slate-100 px-5 py-2 text-lg font-extrabold text-slate-800">
                      +{snapshot.myEvaluation?.pointsEarned ?? 0} pts
                    </div>
                  </>
                )}

                {activePlayer && activePlayer.streak >= 2 && (
                  <div className="flex items-center justify-center gap-1.5 text-xs font-extrabold text-orange-600">
                    <Flame className="h-4 w-4" />
                    Racha de {activePlayer.streak} aciertos seguidos
                  </div>
                )}

                {isSpectator && (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-bold text-rose-800">
                    Fuiste eliminado en este corte Battle Royale — en la
                    siguiente ronda pasarás a la Grada de Espectadores.
                  </div>
                )}
              </section>
            )}

            {/* LEADERBOARD / PODIUM / FINISHED */}
            {(snapshot.status === 'leaderboard' ||
              snapshot.status === 'podium' ||
              snapshot.status === 'finished') && (
              <section className="space-y-5 rounded-3xl border border-indigo-100 bg-white/95 p-8 text-center shadow-xl">
                {snapshot.status === 'podium' || snapshot.status === 'finished' ? (
                  <Crown className="mx-auto h-12 w-12 text-amber-400" />
                ) : (
                  <Trophy className="mx-auto h-12 w-12 text-indigo-600" />
                )}

                <div>
                  <span className="text-xs font-extrabold tracking-wider text-indigo-600 uppercase">
                    {snapshot.status === 'leaderboard'
                      ? 'Posición actual'
                      : 'Resultado final'}
                  </span>
                  <h2 className="font-display tabular-nums mt-1 text-4xl font-black text-slate-900">
                    {myLeaderboardEntry ? `#${myLeaderboardEntry.rank}` : 'Top'}
                  </h2>
                  <p className="tabular-nums mt-1 text-sm font-bold text-slate-600">
                    {(activePlayer?.score ?? 0).toLocaleString()} puntos ·{' '}
                    {activePlayer?.correctCount ?? 0} aciertos
                  </p>
                </div>

                <div className="flex items-center justify-center gap-2 text-xs font-semibold text-slate-500">
                  <Users className="h-4 w-4 text-sky-600" />
                  Mira el proyector para{' '}
                  {snapshot.status === 'leaderboard'
                    ? 'la siguiente pregunta'
                    : 'el podio completo'}
                </div>

                {(snapshot.status === 'podium' ||
                  snapshot.status === 'finished') && (
                  <Link
                    to="/join"
                    className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-xs font-extrabold text-white shadow-md hover:bg-indigo-700"
                  >
                    <Sparkles className="h-4 w-4" />
                    Unirme a otra partida
                  </Link>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
