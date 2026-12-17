import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  BarChart3,
  CheckCircle2,
  Crown,
  Flame,
  Lock,
  Minus,
  Play,
  ShieldAlert,
  Sparkles,
  Swords,
  Timer,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { AvatarSVG } from '../components/AvatarSVG';
import { FireworksCanvas } from '../components/FireworksCanvas';
import { useAuth } from '../contexts/AuthContext';
import {
  assignSnakeDraftTeams,
  buildPublicQuestionView,
  evaluateQuestionRound,
  isPlayerActive,
} from '../lib/gameEngine';
import {
  advanceRoomStatus,
  commitRoundEvaluation,
  publishQuestionStart,
  setRoomLocking,
  subscribeToRoomAsHost,
} from '../lib/roomService';
import { saveUsageLog } from '../lib/usageLogService';
import type {
  ActivityType,
  LeaderboardEntry,
  Player,
  ReactionType,
  RoomState,
} from '../types/quizlab';

const REACTION_EMOJI: Record<ReactionType, string> = {
  fire: '🔥',
  clap: '👏',
  wow: '😱',
  laugh: '😂',
};

const ACTIVITY_LABELS: Record<ActivityType, string> = {
  classic: 'Clásica',
  wally: 'Wally',
  impostor: 'Impostor',
  sequence: 'Secuencia',
  team_duel: 'Duelo de Equipos',
};

const OPTION_BG = [
  'bg-indigo-600 border-indigo-400',
  'bg-rose-500 border-rose-300',
  'bg-sky-500 border-sky-300',
  'bg-emerald-500 border-emerald-300',
  'bg-amber-400 border-amber-200 text-slate-950',
  'bg-violet-600 border-violet-400',
];

interface ActiveReactionBurst {
  type: ReactionType;
  nickname: string;
  key: number;
}

export default function Host() {
  const { roomCode = '' } = useParams<{ roomCode: string }>();
  const { user, isDemoSession } = useAuth();

  const [room, setRoom] = useState<RoomState | null>(null);
  const [loading, setLoading] = useState(true);
  const [countdownNum, setCountdownNum] = useState(3);
  const [remainingMs, setRemainingMs] = useState(0);
  const [actionError, setActionError] = useState<string | null>(null);

  // Grada de espectadores: registro de reacciones activas por UID
  const [burstsByUid, setBurstsByUid] = useState<
    Record<string, ActiveReactionBurst>
  >({});
  const seenReactionTsRef = useRef<Record<string, number>>({});

  const roomRef = useRef<RoomState | null>(null);
  roomRef.current = room;

  const lockingRoundRef = useRef<number | null>(null);
  const launchedRoundRef = useRef<number | null>(null);
  const savedUsageLogRef = useRef(false);

  useEffect(() => {
    if (!roomCode) return;
    setLoading(true);
    const unsub = subscribeToRoomAsHost(roomCode, isDemoSession, (nextRoom) => {
      setRoom(nextRoom);
      setLoading(false);
    });
    return unsub;
  }, [roomCode, isDemoSession]);

  // Detectar reacciones entrantes para animar la grada de espectadores
  useEffect(() => {
    if (!room?.reactions) return;
    const now = Date.now();
    for (const [uid, reaction] of Object.entries(room.reactions)) {
      if (!reaction || typeof reaction.createdAt !== 'number') continue;
      const lastSeen = seenReactionTsRef.current[uid] ?? 0;
      if (reaction.createdAt > lastSeen && now - reaction.createdAt < 10_000) {
        seenReactionTsRef.current[uid] = reaction.createdAt;
        const burstKey = reaction.createdAt;
        setBurstsByUid((prev) => ({
          ...prev,
          [uid]: {
            type: reaction.type,
            nickname: reaction.nickname,
            key: burstKey,
          },
        }));
        window.setTimeout(() => {
          setBurstsByUid((prev) => {
            if (prev[uid]?.key !== burstKey) return prev;
            const next = { ...prev };
            delete next[uid];
            return next;
          });
        }, 1500);
      }
    }
  }, [room?.reactions]);

  const questionsList = Array.isArray(room?.questionsSnapshot)
    ? room.questionsSnapshot
    : [];

  const currentQuestion =
    room && questionsList[room.currentQuestionIndex]
      ? questionsList[room.currentQuestionIndex]
      : null;

  const activePlayers = useMemo(() => {
    if (!room) return [] as Player[];
    return Object.values(room.players ?? {}).filter(isPlayerActive);
  }, [room]);

  const spectators = useMemo(() => {
    if (!room) return [] as Player[];
    return Object.values(room.players ?? {}).filter((p) => !isPlayerActive(p));
  }, [room]);

  const currentSubmissions = useMemo(() => {
    if (!room) return {};
    return room.submissions?.[String(room.currentQuestionIndex)] ?? {};
  }, [room]);

  const submittedCount = useMemo(() => {
    if (!room) return 0;
    return activePlayers.filter((p) => Boolean(currentSubmissions[p.uid]))
      .length;
  }, [activePlayers, currentSubmissions, room]);

  // Cierre de pregunta -> locking (1.8s) -> evaluación -> reveal
  const handleCloseQuestionAndEvaluate = useCallback(async () => {
    const latest = roomRef.current;
    if (!latest || !roomCode) return;
    const qIdx = latest.currentQuestionIndex;
    const question = latest.questionsSnapshot[qIdx];
    if (!question) return;
    if (lockingRoundRef.current === qIdx) return;
    lockingRoundRef.current = qIdx;

    setActionError(null);
    try {
      await setRoomLocking(roomCode, isDemoSession);
      await new Promise((resolve) => window.setTimeout(resolve, 1800));

      const freshRoom = roomRef.current ?? latest;
      const freshQuestions = Array.isArray(freshRoom.questionsSnapshot)
        ? freshRoom.questionsSnapshot
        : [];
      const roundSubs = freshRoom.submissions?.[String(qIdx)] ?? {};
      const result = evaluateQuestionRound({
        question,
        questionIndex: qIdx,
        players: freshRoom.players ?? {},
        submissions: roundSubs,
        questionStartedAt: freshRoom.questionStartedAt ?? Date.now(),
        gameMode: freshRoom.gameMode,
        totalQuestions: freshQuestions.length,
        battleRoyaleInitialCount: freshRoom.battleRoyaleInitialCount,
        teams: freshRoom.teams,
      });

      await commitRoundEvaluation(roomCode, qIdx, result, isDemoSession);
    } catch (error) {
      lockingRoundRef.current = null;
      setActionError(
        error instanceof Error
          ? error.message
          : 'Error al evaluar la ronda.',
      );
    }
  }, [roomCode, isDemoSession]);

  // Efecto de cuenta regresiva 3-2-1 -> publishQuestionStart
  useEffect(() => {
    if (!room || room.status !== 'countdown') return;
    const qIdx = room.currentQuestionIndex;
    const question = room.questionsSnapshot[qIdx];
    if (!question) return;

    lockingRoundRef.current = null;
    setCountdownNum(3);

    const t1 = window.setTimeout(() => setCountdownNum(2), 900);
    const t2 = window.setTimeout(() => setCountdownNum(1), 1800);
    const t3 = window.setTimeout(() => {
      if (launchedRoundRef.current === qIdx) return;
      launchedRoundRef.current = qIdx;

      const latest = roomRef.current ?? room;
      const now = Date.now();
      const endsAt = now + question.timeLimitSec * 1000;
      const publicQuestion = buildPublicQuestionView(question);

      let teamAssignment:
        | { teams: RoomState['teams']; playerTeamMap: Record<string, string> }
        | undefined;

      if (question.type === 'team_duel') {
        teamAssignment = assignSnakeDraftTeams(
          latest.players ?? {},
          question.teamDuelConfig?.teamCount ?? 2,
        );
      }

      const initialBrCount =
        latest.gameMode === 'battle_royale' &&
        typeof latest.battleRoyaleInitialCount !== 'number'
          ? Object.values(latest.players ?? {}).filter(isPlayerActive).length
          : undefined;

      void publishQuestionStart(
        roomCode,
        {
          questionIndex: qIdx,
          publicQuestion,
          startedAt: now,
          endsAt,
          ...(teamAssignment?.teams ? { teams: teamAssignment.teams } : {}),
          ...(teamAssignment?.playerTeamMap
            ? { playerTeamMap: teamAssignment.playerTeamMap }
            : {}),
          ...(typeof initialBrCount === 'number'
            ? { battleRoyaleInitialCount: initialBrCount }
            : {}),
        },
        isDemoSession,
      );
    }, 2700);

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [room?.status, room?.currentQuestionIndex, roomCode, isDemoSession]);

  // Reiniciar guarda de ronda lanzada al salir de countdown
  useEffect(() => {
    if (room?.status !== 'countdown') {
      launchedRoundRef.current = null;
    }
  }, [room?.status]);

  // Temporizador de pregunta + autocierre cuando llega a 0 o todos responden
  useEffect(() => {
    if (!room || room.status !== 'question' || !room.questionEndsAt) return;
    const endsAt = room.questionEndsAt;

    const updateTimer = () => {
      const left = Math.max(0, endsAt - Date.now());
      setRemainingMs(left);
      if (left <= 0) {
        void handleCloseQuestionAndEvaluate();
      }
    };

    updateTimer();
    const interval = window.setInterval(updateTimer, 100);
    return () => window.clearInterval(interval);
  }, [
    room?.status,
    room?.questionEndsAt,
    room?.currentQuestionIndex,
    handleCloseQuestionAndEvaluate,
  ]);

  useEffect(() => {
    if (!room || room.status !== 'question') return;
    if (activePlayers.length > 0 && submittedCount >= activePlayers.length) {
      void handleCloseQuestionAndEvaluate();
    }
  }, [
    room?.status,
    activePlayers.length,
    submittedCount,
    handleCloseQuestionAndEvaluate,
  ]);

  // Guardar automáticamente /usage_logs/{roomCode} al llegar a podium/finished
  useEffect(() => {
    if (!room || !user) return;
    if (room.status !== 'podium' && room.status !== 'finished') return;
    if (savedUsageLogRef.current) return;
    savedUsageLogRef.current = true;

    const allPlayers = Object.values(room.players ?? {});
    const totalPlayers = allPlayers.length;
    const totalScore = allPlayers.reduce((sum, p) => sum + p.score, 0);
    const avgScore = totalPlayers > 0 ? Math.round(totalScore / totalPlayers) : 0;
    const highestScore = allPlayers.reduce(
      (max, p) => Math.max(max, p.score),
      0,
    );

    const safeBoard = Array.isArray(room.leaderboard) ? room.leaderboard : [];
    const sortedBoard: LeaderboardEntry[] =
      safeBoard.length > 0
        ? safeBoard
        : allPlayers
            .sort((a, b) => b.score - a.score)
            .map((p, idx) => ({
              uid: p.uid,
              nickname: p.nickname,
              avatar: p.avatar,
              score: p.score,
              streak: p.streak,
              correctCount: p.correctCount,
              totalResponseMs: p.totalResponseMs ?? 0,
              rank: idx + 1,
              previousRank: idx + 1,
              rankDelta: 0,
              eliminated: p.eliminated,
            }));

    const topPlayers = sortedBoard.slice(0, 3).map((entry) => ({
      uid: entry.uid,
      nickname: entry.nickname,
      score: entry.score,
      rank: entry.rank,
    }));

    const completedAt = room.endedAt ?? Date.now();
    const creator =
      user.displayName || room.hostEmail || user.email || 'Host QuizLab';

    void saveUsageLog(
      {
        roomCode: room.roomCode,
        sessionId: room.sessionId,
        sessionTitle: room.sessionTitle,
        hostUid: room.hostUid,
        hostEmail: (room.hostEmail ?? user.email ?? 'host@quizlab.local').toLowerCase(),
        hostDisplayName: user.displayName ?? undefined,
        createdBy: creator,
        mode: room.gameMode,
        gameMode: room.gameMode,
        questionCount: Array.isArray(room.questionsSnapshot)
          ? room.questionsSnapshot.length
          : 0,
        totalPlayers,
        avgScore,
        averageScore: avgScore,
        highestScore,
        topPlayers,
        startedAt: room.createdAt,
        completedAt,
        createdAt: completedAt,
      },
      isDemoSession,
    ).catch((error) => {
      console.warn('[QuizLab] No se pudo guardar usage_log:', error);
    });
  }, [room, user, isDemoSession]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="rounded-3xl border border-indigo-100 bg-white px-8 py-6 text-sm font-bold text-slate-700 shadow-lg">
          Conectando proyector de la sala {roomCode}...
        </div>
      </div>
    );
  }

  if (!room) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="max-w-md space-y-4 rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-lg">
          <ShieldAlert className="mx-auto h-10 w-10 text-rose-500" />
          <h2 className="font-display text-xl font-bold text-slate-900">
            Sala {roomCode} no disponible
          </h2>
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

  const totalQuestions = questionsList.length;
  const hasNextQuestion = room.currentQuestionIndex + 1 < totalQuestions;
  const remainingSec = Math.ceil(remainingMs / 1000);
  const totalSec = currentQuestion?.timeLimitSec ?? 20;
  const timeProgressPct =
    totalSec > 0 ? Math.min(100, Math.max(0, (remainingMs / (totalSec * 1000)) * 100)) : 0;

  const safeRoomLeaderboard = Array.isArray(room.leaderboard)
    ? room.leaderboard
    : [];
  const sortedLeaderboard: LeaderboardEntry[] =
    safeRoomLeaderboard.length > 0
      ? safeRoomLeaderboard
      : Object.values(room.players ?? {})
          .sort((a, b) => b.score - a.score)
          .map((p, idx) => ({
            uid: p.uid,
            nickname: p.nickname,
            avatar: p.avatar,
            score: p.score,
            streak: p.streak,
            correctCount: p.correctCount,
            totalResponseMs: p.totalResponseMs ?? 0,
            rank: idx + 1,
            previousRank: idx + 1,
            rankDelta: 0,
            eliminated: p.eliminated,
            teamId: p.teamId,
          }));

  const showSpectatorBench =
    room.status !== 'lobby' &&
    (room.gameMode === 'battle_royale' || spectators.length > 0);

  return (
    <div className="relative flex min-h-screen flex-col pb-28">
      {(room.status === 'podium' || room.status === 'finished') && (
        <FireworksCanvas />
      )}

      {/* Barra superior proyector */}
      <header className="relative z-10 border-b border-indigo-100 bg-white/90 px-4 py-3 backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="font-display text-xl font-extrabold text-slate-900">
              Quiz<span className="text-indigo-600">Lab</span>
            </span>
            <span className="tabular-nums rounded-xl bg-indigo-50 px-3 py-1 text-xs font-extrabold text-indigo-700 ring-1 ring-indigo-200">
              PIN {room.roomCode}
            </span>
            <span className="hidden text-sm font-bold text-slate-700 sm:inline">
              {room.sessionTitle}
            </span>
          </div>

          <div className="flex items-center gap-2.5 text-xs font-bold">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 ${
                room.gameMode === 'battle_royale'
                  ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-200'
                  : 'bg-sky-50 text-sky-700 ring-1 ring-sky-200'
              }`}
            >
              {room.gameMode === 'battle_royale' ? (
                <Flame className="h-3.5 w-3.5" />
              ) : (
                <Trophy className="h-3.5 w-3.5" />
              )}
              {room.gameMode === 'battle_royale' ? 'Battle Royale' : 'Estándar'}
            </span>

            <span className="tabular-nums rounded-full bg-slate-100 px-3 py-1 text-slate-700">
              Pregunta {Math.min(room.currentQuestionIndex + 1, totalQuestions)} /{' '}
              {totalQuestions}
            </span>

            <Link
              to="/dashboard"
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-slate-600 hover:bg-slate-50"
            >
              Salir
            </Link>
          </div>
        </div>
      </header>

      {actionError && (
        <div className="relative z-10 mx-auto mt-4 w-full max-w-5xl px-4">
          <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-bold text-rose-700">
            {actionError}
          </div>
        </div>
      )}

      {/* Contenido principal según estado */}
      <main className="relative z-10 mx-auto flex w-full max-w-7xl flex-1 flex-col justify-center px-4 py-6 sm:px-6">
        {/* LOBBY */}
        {room.status === 'lobby' && (
          <div className="mx-auto max-w-xl space-y-5 rounded-3xl border border-indigo-100 bg-white/95 p-8 text-center shadow-xl">
            <h1 className="font-display text-2xl font-extrabold text-slate-900">
              La sala sigue en Lobby
            </h1>
            <p className="text-sm text-slate-500">
              Hay{' '}
              <strong className="tabular-nums text-indigo-700">
                {activePlayers.length}
              </strong>{' '}
              jugadores listos. Puedes volver al Lobby para mostrar el QR o
              iniciar directamente.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Link
                to={`/lobby/${room.roomCode}`}
                className="rounded-2xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Ir al Lobby / QR
              </Link>
              <button
                type="button"
                onClick={() =>
                  void advanceRoomStatus(
                    room.roomCode,
                    'countdown',
                    { currentQuestionIndex: 0 },
                    isDemoSession,
                  )
                }
                className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-md hover:bg-indigo-700"
              >
                <Play className="h-4 w-4" />
                Iniciar ahora
              </button>
            </div>
          </div>
        )}

        {/* COUNTDOWN (3-2-1) */}
        {room.status === 'countdown' && currentQuestion && (
          <div className="mx-auto flex max-w-2xl flex-col items-center space-y-6 rounded-3xl border border-violet-200 bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-500 p-10 text-center text-white shadow-2xl sm:p-14">
            {currentQuestion.isBonus && (
              <span className="animate-bounce inline-flex items-center gap-2 rounded-full border-2 border-amber-200 bg-amber-400 px-5 py-2 text-sm font-black tracking-wide text-slate-950 shadow-lg">
                🎁 PREGUNTA BONUS
              </span>
            )}
            <span className="rounded-full bg-white/20 px-4 py-1.5 text-xs font-extrabold tracking-wider uppercase backdrop-blur">
              Siguiente actividad · {ACTIVITY_LABELS[currentQuestion.type]}
            </span>
            <div className="font-display tabular-nums text-shadow-pop text-8xl font-black tracking-tight sm:text-9xl">
              {countdownNum}
            </div>
            <p className="font-display text-xl font-bold text-indigo-50 sm:text-2xl">
              ¡Prepárense para responder!
            </p>
          </div>
        )}

        {/* QUESTION */}
        {room.status === 'question' && currentQuestion && (
          <div className="space-y-6">
            {/* Barra de tiempo urgente y contadores */}
            <div
              className={`rounded-3xl border bg-white/95 p-5 shadow-lg ${
                currentQuestion.isBonus
                  ? 'border-amber-300 ring-4 ring-amber-300/25'
                  : 'border-indigo-100'
              }`}
            >
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {currentQuestion.isBonus && (
                    <span className="animate-pulse inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-400 px-3.5 py-1 text-xs font-black tracking-wide text-slate-950 shadow-sm">
                      🎁 PREGUNTA BONUS
                    </span>
                  )}
                  <span className="rounded-xl bg-violet-100 px-3 py-1 text-xs font-extrabold text-violet-800">
                    {ACTIVITY_LABELS[currentQuestion.type]}
                  </span>
                  <span className="tabular-nums rounded-xl bg-amber-100 px-3 py-1 text-xs font-extrabold text-amber-900">
                    {currentQuestion.points} pts
                  </span>
                </div>

                <div className="flex items-center gap-4">
                  <div className="tabular-nums inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-1.5 text-sm font-extrabold text-slate-800">
                    <Users className="h-4 w-4 text-sky-600" />
                    {submittedCount} / {activePlayers.length} respuestas
                  </div>

                  <div
                    className={`tabular-nums inline-flex items-center gap-1.5 rounded-xl px-4 py-1.5 text-lg font-black ${
                      remainingSec <= 5
                        ? 'animate-pulse bg-rose-600 text-white'
                        : remainingSec <= 10
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-indigo-600 text-white'
                    }`}
                  >
                    <Timer className="h-5 w-5" />
                    {remainingSec}s
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCloseQuestionAndEvaluate()}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Cerrar ahora
                  </button>
                </div>
              </div>

              <div className="h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full transition-all duration-100 ${
                    remainingSec <= 5
                      ? 'bg-rose-500'
                      : remainingSec <= 10
                        ? 'bg-amber-400'
                        : 'bg-gradient-to-r from-indigo-600 to-sky-500'
                  }`}
                  style={{ width: `${timeProgressPct}%` }}
                />
              </div>

              <h1 className="font-display mt-5 text-center text-2xl font-extrabold text-slate-900 sm:text-4xl">
                {currentQuestion.prompt}
              </h1>
            </div>

            {/* Visualización según actividad */}
            {(currentQuestion.type === 'classic' ||
              currentQuestion.type === 'team_duel') && (
              <div className="space-y-4">
                {currentQuestion.type === 'team_duel' && room.teams && (
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {Object.values(room.teams).map((team) => (
                      <div
                        key={team.id}
                        className="flex items-center justify-between rounded-2xl border bg-white/95 px-4 py-3 shadow-sm"
                        style={{ borderColor: team.color }}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="h-3.5 w-3.5 rounded-full"
                            style={{ backgroundColor: team.color }}
                          />
                          <span className="text-xs font-extrabold text-slate-900">
                            {team.name}
                          </span>
                        </div>
                        <span className="tabular-nums text-xs font-bold text-slate-600">
                          {(team.memberUids ?? []).length} jug.
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  {(currentQuestion.options ?? []).map((opt, idx) => (
                    <div
                      key={opt.id}
                      className={`flex items-center gap-4 rounded-3xl border-2 p-6 text-white shadow-lg ${
                        OPTION_BG[idx % OPTION_BG.length]
                      }`}
                    >
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-black/20 text-lg font-black">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="font-display text-shadow-crisp text-xl font-extrabold sm:text-2xl">
                        {opt.text}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {currentQuestion.type === 'impostor' && (
              <div className="space-y-4">
                {currentQuestion.impostorConfig?.categoryHint && (
                  <div className="text-center text-sm font-bold text-rose-700">
                    Pista: {currentQuestion.impostorConfig.categoryHint}
                  </div>
                )}
                <div className="grid gap-4 sm:grid-cols-2">
                  {(currentQuestion.impostorConfig?.items ?? []).map(
                    (item, idx) => (
                      <div
                        key={item.id}
                        className={`flex items-center gap-4 rounded-3xl border-2 p-6 text-white shadow-lg ${
                          OPTION_BG[idx % OPTION_BG.length]
                        }`}
                      >
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-black/20 text-base font-black">
                          {idx + 1}
                        </span>
                        <span className="font-display text-shadow-crisp text-xl font-extrabold">
                          {item.text}
                        </span>
                      </div>
                    ),
                  )}
                </div>
              </div>
            )}

            {currentQuestion.type === 'wally' && (
              <div className="rounded-3xl border border-sky-200 bg-white/95 p-4 text-center shadow-lg">
                {currentQuestion.wallyConfig?.hint && (
                  <p className="mb-3 text-sm font-bold text-sky-700">
                    Pista: {currentQuestion.wallyConfig.hint}
                  </p>
                )}
                {currentQuestion.wallyConfig?.imageUrl ? (
                  <img
                    src={currentQuestion.wallyConfig.imageUrl}
                    alt="Escena Wally"
                    className="mx-auto max-h-[460px] rounded-2xl object-contain"
                  />
                ) : (
                  <div className="py-16 text-sm text-slate-400">
                    Sin imagen configurada para Wally.
                  </div>
                )}
              </div>
            )}

            {currentQuestion.type === 'sequence' && (
              <div className="mx-auto max-w-3xl space-y-3 rounded-3xl border border-amber-200 bg-white/95 p-6 shadow-lg">
                <div className="text-center text-xs font-extrabold tracking-wider text-amber-800 uppercase">
                  Elementos a ordenar (desordenados en móviles)
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {(Array.isArray(room.publicQuestion?.sequenceItems)
                    ? room.publicQuestion.sequenceItems
                    : currentQuestion.sequenceConfig?.items ?? []
                  ).map((item) => (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-center text-base font-bold text-slate-900"
                    >
                      {item.text}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* LOCKING */}
        {room.status === 'locking' && (
          <div className="mx-auto flex max-w-lg flex-col items-center space-y-4 rounded-3xl border border-amber-200 bg-white/95 p-12 text-center shadow-2xl">
            <div className="flex h-16 w-16 animate-bounce items-center justify-center rounded-2xl bg-amber-400 text-slate-950 shadow-lg">
              <Lock className="h-8 w-8" />
            </div>
            <h2 className="font-display text-3xl font-extrabold text-slate-900">
              Bloqueando respuestas...
            </h2>
            <p className="text-sm text-slate-500">
              Calculando puntajes por rapidez y precisión en el servidor del Host.
            </p>
          </div>
        )}

        {/* REVEAL / RESULTS */}
        {(room.status === 'reveal' || room.status === 'results') &&
          currentQuestion &&
          room.revealSummary && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-indigo-100 bg-white/95 p-6 shadow-lg">
                <div>
                  <span className="text-xs font-extrabold tracking-wider text-emerald-700 uppercase">
                    Respuesta revelada
                  </span>
                  <h2 className="font-display text-2xl font-extrabold text-slate-900">
                    {currentQuestion.prompt}
                  </h2>
                  {room.revealSummary.explanation && (
                    <p className="mt-1 text-sm text-slate-600">
                      {room.revealSummary.explanation}
                    </p>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    void advanceRoomStatus(
                      room.roomCode,
                      'leaderboard',
                      {},
                      isDemoSession,
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-extrabold text-white shadow-md hover:bg-indigo-700"
                >
                  Ver Ranking
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>

              {/* Aviso de eliminados Battle Royale */}
              {(room.revealSummary.eliminatedThisRound ?? []).length > 0 && (
                <div className="rounded-3xl border border-rose-200 bg-rose-50 p-5 shadow-sm">
                  <div className="flex items-center gap-2 text-sm font-extrabold text-rose-800">
                    <AlertTriangle className="h-5 w-5 text-rose-600" />
                    Corte Battle Royale: pasan a la grada de espectadores
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(room.revealSummary.eliminatedThisRound ?? []).map((uid) => {
                      const p = room.players?.[uid];
                      if (!p) return null;
                      return (
                        <div
                          key={uid}
                          className="inline-flex items-center gap-2 rounded-full border border-rose-200 bg-white px-3 py-1 text-xs font-bold text-rose-900"
                        >
                          <AvatarSVG config={p.avatar} size={24} />
                          {p.nickname}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Reveal Classic / Team Duel */}
              {(currentQuestion.type === 'classic' ||
                currentQuestion.type === 'team_duel') && (
                <div className="space-y-5">
                  {currentQuestion.type === 'team_duel' &&
                    room.revealSummary.teamDuelSummary && (
                      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        {(room.revealSummary.teamDuelSummary.teams ?? []).map((t) => {
                          const isWinner =
                            t.id ===
                            room.revealSummary?.teamDuelSummary?.winningTeamId;
                          return (
                            <div
                              key={t.id}
                              className={`rounded-3xl border-2 bg-white p-5 shadow-md ${
                                isWinner
                                  ? 'border-amber-400 ring-4 ring-amber-300/30'
                                  : 'border-slate-200'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span
                                  className="inline-flex items-center gap-2 text-sm font-extrabold"
                                  style={{ color: t.color }}
                                >
                                  <Swords className="h-4 w-4" />
                                  {t.name}
                                </span>
                                {isWinner && (
                                  <span className="rounded-full bg-amber-400 px-2.5 py-0.5 text-[10px] font-black text-slate-950">
                                    +{room.revealSummary?.teamDuelSummary?.bonusPoints} Bono
                                  </span>
                                )}
                              </div>
                              <div className="font-display tabular-nums mt-3 text-2xl font-black text-slate-900">
                                {t.averagePoints} pts prom.
                              </div>
                              <div className="tabular-nums mt-1 text-xs text-slate-500">
                                Ronda: {t.roundPoints} pts · Total equipo:{' '}
                                {t.totalScore}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}

                  <div className="grid gap-4 sm:grid-cols-2">
                    {(currentQuestion.options ?? []).map((opt, idx) => {
                      const isCorrect =
                        room.revealSummary?.correctOptionIds?.includes(opt.id) ??
                        false;
                      const votes =
                        room.revealSummary?.optionCounts?.[opt.id] ?? 0;
                      return (
                        <div
                          key={opt.id}
                          className={`flex items-center justify-between rounded-3xl border-2 p-5 transition ${
                            isCorrect
                              ? 'border-emerald-500 bg-emerald-50 shadow-md'
                              : 'border-slate-200 bg-white/80 opacity-65'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            {isCorrect ? (
                              <CheckCircle2 className="h-7 w-7 shrink-0 text-emerald-600" />
                            ) : (
                              <XCircle className="h-7 w-7 shrink-0 text-slate-400" />
                            )}
                            <div>
                              <div className="text-[11px] font-bold text-slate-500 uppercase">
                                Opción {String.fromCharCode(65 + idx)}
                              </div>
                              <div className="font-display text-lg font-extrabold text-slate-900">
                                {opt.text}
                              </div>
                            </div>
                          </div>
                          <span className="tabular-nums rounded-2xl bg-slate-900 px-3 py-1.5 text-xs font-extrabold text-white">
                            {votes} votos
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Reveal Impostor */}
              {currentQuestion.type === 'impostor' && (
                <div className="grid gap-4 sm:grid-cols-2">
                  {(currentQuestion.impostorConfig?.items ?? []).map((item) => {
                    const isImpostor =
                      item.id === room.revealSummary?.impostorOptionId;
                    const votes =
                      room.revealSummary?.optionCounts?.[item.id] ?? 0;
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between rounded-3xl border-2 p-5 ${
                          isImpostor
                            ? 'border-rose-500 bg-rose-50 shadow-md'
                            : 'border-slate-200 bg-white/80 opacity-70'
                        }`}
                      >
                        <div>
                          {isImpostor && (
                            <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-black text-white uppercase">
                              Era el impostor
                            </span>
                          )}
                          <div className="font-display mt-1 text-lg font-extrabold text-slate-900">
                            {item.text}
                          </div>
                        </div>
                        <span className="tabular-nums rounded-2xl bg-slate-900 px-3 py-1.5 text-xs font-extrabold text-white">
                          {votes} votos
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Reveal Wally con pines de jugadores */}
              {currentQuestion.type === 'wally' && (
                <div className="rounded-3xl border border-sky-200 bg-white/95 p-5 shadow-lg">
                  <div className="relative mx-auto w-fit overflow-hidden rounded-2xl border border-slate-200">
                    <img
                      src={currentQuestion.wallyConfig?.imageUrl}
                      alt="Solución Wally"
                      className="block max-h-[440px] object-contain"
                    />
                    {room.revealSummary.wallyTarget && (
                      <div
                        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-emerald-400 bg-emerald-400/20 shadow-[0_0_0_4px_rgba(255,255,255,0.85)]"
                        style={{
                          left: `${room.revealSummary.wallyTarget.xPercent}%`,
                          top: `${room.revealSummary.wallyTarget.yPercent}%`,
                          width: `${room.revealSummary.wallyTarget.radiusPercent * 2}%`,
                          aspectRatio: '1 / 1',
                        }}
                      />
                    )}
                    {(room.revealSummary.wallyPins ?? []).map((pin) => (
                      <div
                        key={pin.uid}
                        className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
                        style={{
                          left: `${pin.xPercent}%`,
                          top: `${pin.yPercent}%`,
                        }}
                      >
                        <div
                          className={`h-4 w-4 rounded-full border-2 border-white shadow ${
                            pin.isCorrect ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        />
                        <span className="mt-0.5 block rounded bg-slate-900/85 px-1.5 py-0.5 text-[10px] font-bold text-white whitespace-nowrap">
                          {pin.nickname}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Reveal Sequence */}
              {currentQuestion.type === 'sequence' && (
                <div className="mx-auto max-w-2xl space-y-2.5 rounded-3xl border border-amber-200 bg-white/95 p-6 shadow-lg">
                  <div className="text-xs font-extrabold text-amber-800 uppercase">
                    Secuencia correcta
                  </div>
                  {(room.revealSummary.correctOrderIds ?? []).map((id, idx) => {
                    const step = (
                      currentQuestion.sequenceConfig?.items ?? []
                    ).find((i) => i.id === id);
                    return (
                      <div
                        key={id}
                        className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/60 p-3.5"
                      >
                        <span className="tabular-nums flex h-8 w-8 items-center justify-center rounded-xl bg-amber-400 text-xs font-black text-slate-950">
                          {idx + 1}
                        </span>
                        <span className="font-display text-base font-bold text-slate-900">
                          {step?.text}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

        {/* LEADERBOARD */}
        {room.status === 'leaderboard' && (
          <div className="mx-auto w-full max-w-3xl space-y-6 rounded-3xl border border-indigo-100 bg-white/95 p-6 shadow-xl sm:p-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <span className="text-xs font-extrabold tracking-wider text-indigo-600 uppercase">
                  Tabla de posiciones
                </span>
                <h2 className="font-display text-3xl font-extrabold text-slate-900">
                  Ranking en vivo
                </h2>
              </div>

              {hasNextQuestion ? (
                <button
                  type="button"
                  onClick={() =>
                    void advanceRoomStatus(
                      room.roomCode,
                      'countdown',
                      {
                        currentQuestionIndex: room.currentQuestionIndex + 1,
                        publicQuestion: null,
                        revealSummary: null,
                      },
                      isDemoSession,
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-sm font-extrabold text-white shadow-lg shadow-indigo-500/25 hover:bg-indigo-700"
                >
                  Siguiente pregunta
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() =>
                    void advanceRoomStatus(
                      room.roomCode,
                      'podium',
                      {
                        endedAt: Date.now(),
                        publicQuestion: null,
                      },
                      isDemoSession,
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-400 to-amber-500 px-6 py-3 text-sm font-black text-slate-950 shadow-lg hover:brightness-105"
                >
                  <Crown className="h-4 w-4" />
                  Ver Podio Final
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              {sortedLeaderboard.slice(0, 10).map((entry) => (
                <div
                  key={entry.uid}
                  className={`flex items-center justify-between gap-4 rounded-2xl border p-3.5 transition-all duration-300 ${
                    entry.eliminated
                      ? 'border-slate-200 bg-slate-50 opacity-65'
                      : entry.rank === 1
                        ? 'border-amber-300 bg-amber-50/70 shadow-sm'
                        : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-sm font-black text-white">
                      #{entry.rank}
                    </span>
                    <AvatarSVG config={entry.avatar} size={42} />
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-display text-base font-extrabold text-slate-900">
                          {entry.nickname}
                        </span>
                        {entry.streak >= 2 && (
                          <span className="tabular-nums inline-flex items-center gap-0.5 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-extrabold text-orange-700">
                            <Flame className="h-3 w-3" />
                            {entry.streak}
                          </span>
                        )}
                        {entry.eliminated && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                            Espectador
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <span className="tabular-nums">
                          {entry.correctCount} aciertos
                        </span>
                        {entry.rankDelta > 0 ? (
                          <span className="inline-flex items-center font-bold text-emerald-600">
                            <ArrowUp className="h-3 w-3" />+{entry.rankDelta}
                          </span>
                        ) : entry.rankDelta < 0 ? (
                          <span className="inline-flex items-center font-bold text-rose-600">
                            <ArrowDown className="h-3 w-3" />
                            {entry.rankDelta}
                          </span>
                        ) : (
                          <span className="inline-flex items-center text-slate-400">
                            <Minus className="h-3 w-3" />
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="font-display tabular-nums text-xl font-black text-indigo-700">
                    {entry.score.toLocaleString()} pts
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* PODIUM / FINISHED */}
        {(room.status === 'podium' || room.status === 'finished') && (
          <div className="mx-auto w-full max-w-4xl space-y-8 rounded-3xl border border-amber-200 bg-white/90 p-8 text-center shadow-2xl backdrop-blur">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-4 py-1 text-xs font-black text-amber-900 uppercase">
                <Sparkles className="h-3.5 w-3.5" />
                Partida completada · Guardado en /usage_logs
              </span>
              <h1 className="font-display text-4xl font-black text-slate-900">
                ¡Podio de Campeones!
              </h1>
            </div>

            {sortedLeaderboard.length === 0 ? (
              <p className="text-sm text-slate-500">
                No hubo participantes registrados en esta partida.
              </p>
            ) : (
              <div className="grid items-end gap-4 pt-4 sm:grid-cols-3">
                {/* 2do lugar */}
                <PodiumColumn
                  entry={sortedLeaderboard[1]}
                  place={2}
                  heightClass="sm:h-44"
                  badgeClass="bg-slate-200 text-slate-800"
                />
                {/* 1er lugar */}
                <PodiumColumn
                  entry={sortedLeaderboard[0]}
                  place={1}
                  heightClass="sm:h-56"
                  badgeClass="bg-amber-400 text-slate-950"
                />
                {/* 3er lugar */}
                <PodiumColumn
                  entry={sortedLeaderboard[2]}
                  place={3}
                  heightClass="sm:h-36"
                  badgeClass="bg-orange-200 text-orange-950"
                />
              </div>
            )}

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <Link
                to="/reports"
                className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-xs font-extrabold text-white shadow-md hover:bg-indigo-700"
              >
                <BarChart3 className="h-4 w-4" />
                Ver Reportes (/usage_logs)
              </Link>
              <Link
                to="/dashboard"
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
              >
                Volver al Dashboard
              </Link>
            </div>
          </div>
        )}
      </main>

      {/* Grada inferior de espectadores (Battle Royale o espectadores conectados) */}
      {showSpectatorBench && (
        <footer className="fixed right-0 bottom-0 left-0 z-20 border-t border-violet-200 bg-white/90 px-4 py-2.5 shadow-[0_-8px_30px_rgba(15,23,42,0.08)] backdrop-blur">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-4">
            <div className="shrink-0">
              <div className="text-[11px] font-extrabold tracking-wider text-violet-700 uppercase">
                Grada de Espectadores
              </div>
              <div className="tabular-nums text-[11px] font-semibold text-slate-500">
                {spectators.length} en grada
              </div>
            </div>

            {spectators.length === 0 ? (
              <div className="text-xs font-medium text-slate-400">
                Aún no hay eliminados en Battle Royale — aquí animarán con
                reacciones en vivo.
              </div>
            ) : (
              <div className="flex flex-1 items-center gap-4 overflow-x-auto py-1">
                {spectators.map((spec) => {
                  const burst = burstsByUid[spec.uid];
                  return (
                    <div
                      key={spec.uid}
                      className="relative flex shrink-0 flex-col items-center"
                    >
                      {burst && (
                        <>
                          <span
                            key={`emoji-${burst.key}`}
                            className="animate-float-emoji pointer-events-none absolute -top-2 left-1/2 z-30 text-2xl"
                          >
                            {REACTION_EMOJI[burst.type]}
                          </span>
                          <span className="pointer-events-none mb-0.5 rounded-full bg-slate-900/5 px-2 py-0.5 text-[10px] font-semibold text-slate-500/75">
                            {burst.nickname}
                          </span>
                        </>
                      )}
                      <div className={burst ? 'animate-avatar-hop' : ''}>
                        <AvatarSVG
                          config={spec.avatar}
                          size={44}
                          title={spec.nickname}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </footer>
      )}
    </div>
  );
}

function PodiumColumn({
  entry,
  place,
  heightClass,
  badgeClass,
}: {
  entry: LeaderboardEntry | undefined;
  place: 1 | 2 | 3;
  heightClass: string;
  badgeClass: string;
}) {
  if (!entry) {
    return <div className="hidden sm:block" />;
  }

  return (
    <div className="flex flex-col items-center">
      <div className="relative mb-3 flex flex-col items-center">
        {place === 1 && (
          <Crown className="mb-1 h-8 w-8 animate-bounce text-amber-400 drop-shadow" />
        )}
        <AvatarSVG
          config={entry.avatar}
          size={place === 1 ? 104 : 84}
          className="drop-shadow-lg"
        />
        <div className="font-display mt-2 text-lg font-extrabold text-slate-900">
          {entry.nickname}
        </div>
        <div className="tabular-nums text-sm font-black text-indigo-700">
          {entry.score.toLocaleString()} pts
        </div>
      </div>

      <div
        className={`flex w-full flex-col items-center justify-center rounded-t-3xl p-4 shadow-md ${heightClass} ${
          place === 1
            ? 'bg-gradient-to-b from-indigo-600 to-violet-700 text-white'
            : place === 2
              ? 'bg-gradient-to-b from-sky-500 to-indigo-500 text-white'
              : 'bg-gradient-to-b from-emerald-500 to-teal-600 text-white'
        }`}
      >
        <span
          className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-black ${badgeClass}`}
        >
          <Award className="h-3.5 w-3.5" />
          #{place}
        </span>
        <span className="tabular-nums mt-2 text-xs font-bold opacity-90">
          {entry.correctCount} aciertos
        </span>
      </div>
    </div>
  );
}
