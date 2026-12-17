import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Crown,
  Flame,
  Lock,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Swords,
  Timer,
  Users,
  XCircle,
} from 'lucide-react';
import { AnimatedLeaderboard } from '../components/AnimatedLeaderboard';
import { AvatarSVG } from '../components/AvatarSVG';
import { FireworksCanvas } from '../components/FireworksCanvas';
import { useAuth } from '../contexts/AuthContext';
import {
  assignSnakeDraftTeams,
  buildPublicQuestionView,
  evaluateQuestionRound,
} from '../lib/gameEngine';
import type {
  ActivityType,
  LeaderboardEntry,
  Player,
  PlayerSubmission,
  PublicQuestionView,
  Question,
  RevealSummary,
  RoomStatus,
  TeamInfo,
} from '../types/quizlab';

const WALLY_SPACE_SCENE_SVG = `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#EEF2FF"/>
        <stop offset="50%" stop-color="#E0F2FE"/>
        <stop offset="100%" stop-color="#F5F3FF"/>
      </linearGradient>
    </defs>
    <rect width="800" height="450" fill="url(#sky)"/>
    <circle cx="140" cy="110" r="52" fill="#A5B4FC" opacity="0.55"/>
    <circle cx="380" cy="290" r="78" fill="#7DD3FC" opacity="0.45"/>
    <circle cx="660" cy="340" r="64" fill="#F9A8D4" opacity="0.45"/>
    <rect x="90" y="270" width="90" height="90" rx="22" fill="#4F46E5" opacity="0.8"/>
    <polygon points="280,90 325,165 235,165" fill="#10B981" opacity="0.85"/>
    <circle cx="480" cy="115" r="36" fill="#FF4D6D" opacity="0.8"/>
    <rect x="440" y="250" width="110" height="58" rx="29" fill="#7C3AED" opacity="0.8"/>
    <circle cx="195" cy="210" r="24" fill="#38BDF8"/>
    <circle cx="620" cy="100" r="22" fill="#C4B5FD"/>
    <!-- Objetivo Wally en (68%, 38%) => (544, 171) -->
    <g transform="translate(544, 171) rotate(-25)">
      <ellipse cx="0" cy="0" rx="18" ry="34" fill="#FBBF24" stroke="#B45309" stroke-width="4"/>
      <polygon points="0,-46 -13,-22 13,-22" fill="#FF4D6D" stroke="#9F1239" stroke-width="3"/>
      <circle cx="0" cy="-4" r="8" fill="#0EA5E9" stroke="#FFFFFF" stroke-width="3"/>
      <polygon points="-16,18 -26,34 -8,28" fill="#4F46E5"/>
      <polygon points="16,18 26,34 8,28" fill="#4F46E5"/>
      <path d="M-7,34 Q0,54 7,34 Z" fill="#F97316"/>
    </g>
  </svg>`,
)}`;

const SIM_QUESTIONS: Question[] = [
  {
    id: 'sim_q1_classic',
    order: 0,
    type: 'classic',
    prompt: '¿Qué estructura garantiza en QuizLab que editar una plantilla no afecte una sala activa?',
    timeLimitSec: 15,
    points: 1000,
    isBonus: false,
    explanation: 'Al lanzar la sala se copia un snapshot inmutable en /salas_activas.',
    options: [
      { id: 'c1', text: 'Snapshot inmutable de preguntas' },
      { id: 'c2', text: 'Caché DNS del navegador' },
      { id: 'c3', text: 'Cookies temporales' },
      { id: 'c4', text: 'Compresión ZIP en disco' },
    ],
    correctOptionIds: ['c1'],
    allowMultiple: false,
  },
  {
    id: 'sim_q2_impostor',
    order: 1,
    type: 'impostor',
    prompt: 'Encuentra al elemento IMPOSTOR entre las mascotas de QuizLab',
    timeLimitSec: 15,
    points: 1000,
    isBonus: false,
    explanation: 'Ajolote, Zorro y Panda son avatares de QuizLab; Tostadora no.',
    impostorConfig: {
      categoryHint: 'Avatares vectoriales vs electrodoméstico',
      items: [
        { id: 'imp1', text: 'Ajolote rosa' },
        { id: 'imp2', text: 'Zorro naranja' },
        { id: 'imp3', text: 'Tostadora Wi-Fi' },
        { id: 'imp4', text: 'Panda clásico' },
      ],
      impostorOptionId: 'imp3',
    },
  },
  {
    id: 'sim_q3_sequence',
    order: 2,
    type: 'sequence',
    prompt: 'Ordena las fases de cada ronda en el motor en vivo',
    timeLimitSec: 20,
    points: 1200,
    isBonus: false,
    explanation: 'Flujo exacto: Countdown → Pregunta → Bloqueo → Revelación.',
    sequenceConfig: {
      items: [
        { id: 'seq1', text: 'Cuenta regresiva 3-2-1' },
        { id: 'seq2', text: 'Pregunta y temporizador' },
        { id: 'seq3', text: 'Bloqueando respuestas...' },
        { id: 'seq4', text: 'Revelación y ranking' },
      ],
      correctOrderIds: ['seq1', 'seq2', 'seq3', 'seq4'],
    },
  },
  {
    id: 'sim_q4_wally',
    order: 3,
    type: 'wally',
    prompt: '¡Ronda Bonus! Encuentra el cohete dorado escondido en el espacio',
    timeLimitSec: 20,
    points: 1500,
    isBonus: true,
    explanation: 'El cohete dorado estaba en la zona superior derecha (68%, 38%).',
    wallyConfig: {
      imageUrl: WALLY_SPACE_SCENE_SVG,
      hint: 'Mira hacia la parte superior derecha entre los planetas',
      targetArea: {
        xPercent: 68,
        yPercent: 38,
        radiusPercent: 11,
        shape: 'circle',
      },
    },
  },
  {
    id: 'sim_q5_duel',
    order: 4,
    type: 'team_duel',
    prompt: 'Duelo Final (Snake Draft): ¿Qué evento GA4 registra el cierre en el podio?',
    timeLimitSec: 15,
    points: 1500,
    isBonus: false,
    explanation: 'room_completed se dispara al llegar al podio y guardar en /usage_logs.',
    options: [
      { id: 'd1', text: 'room_completed' },
      { id: 'd2', text: 'session_deleted' },
      { id: 'd3', text: 'avatar_idle' },
      { id: 'd4', text: 'ping_timeout' },
    ],
    correctOptionIds: ['d1'],
    teamDuelConfig: {
      teamCount: 2,
      draftStyle: 'snake',
      bonusPoints: 500,
    },
  },
];

function createInitialBots(): Record<string, Player> {
  const now = Date.now();
  return {
    bot_ajolote: {
      uid: 'bot_ajolote',
      nickname: 'AjolotePro',
      avatar: { animal: 'axolotl', background: 'coral', accessory: 'crown' },
      joinedAt: now - 4000,
      connected: true,
      isSpectator: false,
      score: 0,
      streak: 0,
      correctCount: 0,
      eliminated: false,
      totalResponseMs: 0,
      status: 'active',
    },
    bot_zorro: {
      uid: 'bot_zorro',
      nickname: 'ZorroRayo',
      avatar: { animal: 'fox', background: 'indigo', accessory: 'glasses' },
      joinedAt: now - 3000,
      connected: true,
      isSpectator: false,
      score: 0,
      streak: 0,
      correctCount: 0,
      eliminated: false,
      totalResponseMs: 0,
      status: 'active',
    },
    bot_panda: {
      uid: 'bot_panda',
      nickname: 'PandaTurbo',
      avatar: { animal: 'panda', background: 'mint', accessory: 'beanie' },
      joinedAt: now - 2000,
      connected: true,
      isSpectator: false,
      score: 0,
      streak: 0,
      correctCount: 0,
      eliminated: false,
      totalResponseMs: 0,
      status: 'active',
    },
    bot_rana: {
      uid: 'bot_rana',
      nickname: 'RanaCósmica',
      avatar: { animal: 'frog', background: 'amber', accessory: 'mustache' },
      joinedAt: now - 1000,
      connected: true,
      isSpectator: false,
      score: 0,
      streak: 0,
      correctCount: 0,
      eliminated: false,
      totalResponseMs: 0,
      status: 'active',
    },
  };
}

/**
 * Respuestas guionizadas por ronda para provocar remontadas reales en el ranking.
 */
function getBotScriptForRound(
  questionIndex: number,
  startedAt: number,
): Record<string, { delayMs: number; submission: PlayerSubmission }> {
  switch (questionIndex) {
    case 0: // classic: Zorro gana rápido, Ajolote acierta medio, Panda falla, Rana acierta lento
      return {
        bot_zorro: {
          delayMs: 900,
          submission: { answer: 'c1', submittedAt: startedAt + 1400 },
        },
        bot_ajolote: {
          delayMs: 1400,
          submission: { answer: 'c1', submittedAt: startedAt + 3200 },
        },
        bot_panda: {
          delayMs: 1700,
          submission: { answer: 'c2', submittedAt: startedAt + 2500 },
        },
        bot_rana: {
          delayMs: 2100,
          submission: { answer: 'c1', submittedAt: startedAt + 6100 },
        },
      };
    case 1: // impostor: Panda y Rana aciertan rápido, Zorro falla (remonta Panda!)
      return {
        bot_panda: {
          delayMs: 850,
          submission: { answer: 'imp3', submittedAt: startedAt + 1100 },
        },
        bot_rana: {
          delayMs: 1300,
          submission: { answer: 'imp3', submittedAt: startedAt + 1900 },
        },
        bot_ajolote: {
          delayMs: 1750,
          submission: { answer: 'imp3', submittedAt: startedAt + 2800 },
        },
        bot_zorro: {
          delayMs: 2100,
          submission: { answer: 'imp1', submittedAt: startedAt + 4200 },
        },
      };
    case 2: // sequence: Ajolote perfecto, Rana 50%, Panda 50%, Zorro perfecto
      return {
        bot_ajolote: {
          delayMs: 900,
          submission: {
            answer: ['seq1', 'seq2', 'seq3', 'seq4'],
            submittedAt: startedAt + 2400,
          },
        },
        bot_zorro: {
          delayMs: 1350,
          submission: {
            answer: ['seq1', 'seq2', 'seq3', 'seq4'],
            submittedAt: startedAt + 3100,
          },
        },
        bot_rana: {
          delayMs: 1750,
          submission: {
            answer: ['seq1', 'seq3', 'seq2', 'seq4'],
            submittedAt: startedAt + 5200,
          },
        },
        bot_panda: {
          delayMs: 2150,
          submission: {
            answer: ['seq2', 'seq1', 'seq3', 'seq4'],
            submittedAt: startedAt + 6000,
          },
        },
      };
    case 3: // wally BONUS: Rana acierta al centro, Panda acierta borde, Zorro falla, Ajolote acierta
      return {
        bot_rana: {
          delayMs: 850,
          submission: {
            answer: { xPercent: 67.5, yPercent: 38.2 },
            submittedAt: startedAt + 2100,
          },
        },
        bot_ajolote: {
          delayMs: 1300,
          submission: {
            answer: { xPercent: 71.0, yPercent: 41.0 },
            submittedAt: startedAt + 3600,
          },
        },
        bot_panda: {
          delayMs: 1700,
          submission: {
            answer: { xPercent: 63.0, yPercent: 34.0 },
            submittedAt: startedAt + 4400,
          },
        },
        bot_zorro: {
          delayMs: 2100,
          submission: {
            answer: { xPercent: 26.0, yPercent: 24.0 },
            submittedAt: startedAt + 4900,
          },
        },
      };
    default: // team_duel: todos participan y el equipo con mejor promedio gana +500
      return {
        bot_ajolote: {
          delayMs: 900,
          submission: { answer: 'd1', submittedAt: startedAt + 1600 },
        },
        bot_rana: {
          delayMs: 1300,
          submission: { answer: 'd1', submittedAt: startedAt + 2200 },
        },
        bot_panda: {
          delayMs: 1700,
          submission: { answer: 'd2', submittedAt: startedAt + 3100 },
        },
        bot_zorro: {
          delayMs: 2100,
          submission: { answer: 'd1', submittedAt: startedAt + 2500 },
        },
      };
  }
}

const ACTIVITY_LABELS: Record<ActivityType, string> = {
  classic: 'Clásica',
  impostor: 'Impostor',
  sequence: 'Secuencia',
  wally: 'Wally',
  team_duel: 'Duelo de Equipos',
};

const OPTION_BG = [
  'bg-indigo-600 border-indigo-400',
  'bg-rose-500 border-rose-300',
  'bg-sky-500 border-sky-300',
  'bg-emerald-500 border-emerald-300',
];

export default function Simulator() {
  const { user } = useAuth();
  const backTarget = user && !user.isAnonymous ? '/dashboard' : '/login';

  const [autoPlay, setAutoPlay] = useState(true);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [status, setStatus] = useState<RoomStatus>('countdown');
  const [countdownNum, setCountdownNum] = useState(3);
  const [players, setPlayers] = useState<Record<string, Player>>(() =>
    createInitialBots(),
  );
  const [teams, setTeams] = useState<Record<string, TeamInfo>>({});
  const [publicQuestion, setPublicQuestion] =
    useState<PublicQuestionView | null>(null);
  const [questionStartedAt, setQuestionStartedAt] = useState<number>(Date.now());
  const [submissions, setSubmissions] = useState<
    Record<string, PlayerSubmission>
  >({});
  const [revealSummary, setRevealSummary] = useState<RevealSummary | null>(
    null,
  );
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);

  const currentQuestion = SIM_QUESTIONS[questionIndex];
  const hasNextQuestion = questionIndex + 1 < SIM_QUESTIONS.length;

  const startQuestionPhase = useCallback(
    (qIdx: number, currentPlayers: Record<string, Player>) => {
      const q = SIM_QUESTIONS[qIdx];
      const now = Date.now();
      setQuestionStartedAt(now);
      setSubmissions({});
      setRevealSummary(null);
      setPublicQuestion(buildPublicQuestionView(q));

      if (q.type === 'team_duel') {
        const draft = assignSnakeDraftTeams(
          currentPlayers,
          q.teamDuelConfig?.teamCount ?? 2,
        );
        const withTeams: Record<string, Player> = {};
        for (const [uid, p] of Object.entries(currentPlayers)) {
          withTeams[uid] = {
            ...p,
            ...(draft.playerTeamMap[uid]
              ? { teamId: draft.playerTeamMap[uid] }
              : {}),
          };
        }
        setPlayers(withTeams);
        setTeams(draft.teams);
      } else {
        setTeams({});
      }

      setStatus('question');
    },
    [],
  );

  const finalizeQuestionRound = useCallback(
    (
      qIdx: number,
      currentPlayers: Record<string, Player>,
      currentSubs: Record<string, PlayerSubmission>,
      startedAt: number,
      currentTeams: Record<string, TeamInfo>,
    ) => {
      const q = SIM_QUESTIONS[qIdx];
      const script = getBotScriptForRound(qIdx, startedAt);
      const completedSubs: Record<string, PlayerSubmission> = {
        ...currentSubs,
      };
      for (const [uid, item] of Object.entries(script)) {
        if (!completedSubs[uid]) {
          completedSubs[uid] = item.submission;
        }
      }

      const result = evaluateQuestionRound({
        question: q,
        questionIndex: qIdx,
        players: currentPlayers,
        submissions: completedSubs,
        questionStartedAt: startedAt,
        gameMode: 'standard',
        totalQuestions: SIM_QUESTIONS.length,
        teams: Object.keys(currentTeams).length > 0 ? currentTeams : undefined,
      });

      setSubmissions(completedSubs);
      setPlayers(result.updatedPlayers);
      setLeaderboard(result.leaderboard);
      setRevealSummary(result.revealSummary);
      if (result.teams) {
        setTeams(result.teams);
      }
      setStatus('reveal');
    },
    [],
  );

  const handleRestart = () => {
    setPlayers(createInitialBots());
    setTeams({});
    setSubmissions({});
    setRevealSummary(null);
    setLeaderboard([]);
    setPublicQuestion(null);
    setQuestionIndex(0);
    setCountdownNum(3);
    setStatus('countdown');
  };

  const handleNextStep = useCallback(() => {
    if (status === 'countdown') {
      startQuestionPhase(questionIndex, players);
    } else if (status === 'question') {
      setStatus('locking');
    } else if (status === 'locking') {
      finalizeQuestionRound(
        questionIndex,
        players,
        submissions,
        questionStartedAt,
        teams,
      );
    } else if (status === 'reveal') {
      setStatus('leaderboard');
    } else if (status === 'leaderboard') {
      if (hasNextQuestion) {
        setQuestionIndex((prev) => prev + 1);
        setCountdownNum(3);
        setStatus('countdown');
      } else {
        setStatus('podium');
      }
    }
  }, [
    status,
    questionIndex,
    players,
    submissions,
    questionStartedAt,
    teams,
    hasNextQuestion,
    startQuestionPhase,
    finalizeQuestionRound,
  ]);

  // Cuenta regresiva 3-2-1
  useEffect(() => {
    if (status !== 'countdown') return;
    setCountdownNum(3);
    const t1 = window.setTimeout(() => setCountdownNum(2), 700);
    const t2 = window.setTimeout(() => setCountdownNum(1), 1400);
    const t3 = autoPlay
      ? window.setTimeout(() => {
          startQuestionPhase(questionIndex, players);
        }, 2100)
      : undefined;

    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      if (t3) window.clearTimeout(t3);
    };
  }, [status, questionIndex, autoPlay, startQuestionPhase]);

  // Entregas progresivas de los 4 bots durante question
  useEffect(() => {
    if (status !== 'question') return;
    const script = getBotScriptForRound(questionIndex, questionStartedAt);
    const timers: number[] = [];

    for (const [uid, entry] of Object.entries(script)) {
      const id = window.setTimeout(() => {
        setSubmissions((prev) => ({
          ...prev,
          [uid]: entry.submission,
        }));
      }, entry.delayMs);
      timers.push(id);
    }

    if (autoPlay) {
      const lockTimer = window.setTimeout(() => {
        setStatus('locking');
      }, 2800);
      timers.push(lockTimer);
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [status, questionIndex, questionStartedAt, autoPlay]);

  // Locking -> Reveal automático
  useEffect(() => {
    if (status !== 'locking') return;
    const timer = window.setTimeout(() => {
      finalizeQuestionRound(
        questionIndex,
        players,
        submissions,
        questionStartedAt,
        teams,
      );
    }, 1300);
    return () => window.clearTimeout(timer);
  }, [
    status,
    questionIndex,
    players,
    submissions,
    questionStartedAt,
    teams,
    finalizeQuestionRound,
  ]);

  // Auto-play en reveal y leaderboard
  useEffect(() => {
    if (!autoPlay) return;
    if (status === 'reveal') {
      const t = window.setTimeout(() => setStatus('leaderboard'), 3200);
      return () => window.clearTimeout(t);
    }
    if (status === 'leaderboard') {
      const t = window.setTimeout(() => {
        if (hasNextQuestion) {
          setQuestionIndex((prev) => prev + 1);
          setCountdownNum(3);
          setStatus('countdown');
        } else {
          setStatus('podium');
        }
      }, 3200);
      return () => window.clearTimeout(t);
    }
  }, [autoPlay, status, hasNextQuestion]);

  const sortedBoard = useMemo(() => {
    if (leaderboard.length > 0) return leaderboard;
    return Object.values(players)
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
        eliminated: false,
      }));
  }, [leaderboard, players]);

  const submittedCount = Object.keys(submissions).length;

  return (
    <div className="relative flex min-h-screen flex-col">
      {status === 'podium' && <FireworksCanvas />}

      {/* Barra de controles del Simulador */}
      <header className="sticky top-0 z-20 border-b border-indigo-100 bg-white/95 px-4 py-3 shadow-xs backdrop-blur sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              to={backTarget}
              className="inline-flex h-10 w-10 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              title="Volver"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2.5 py-0.5 text-[11px] font-extrabold text-violet-800">
                  <Sparkles className="h-3 w-3" />
                  Simulación 100% en memoria
                </span>
                <span className="tabular-nums text-xs font-bold text-slate-500">
                  Dinámica {questionIndex + 1} / {SIM_QUESTIONS.length}
                </span>
              </div>
              <h1 className="font-display text-lg font-extrabold text-slate-900">
                QuizLab Sandbox · 4 Bots en vivo
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setAutoPlay((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                autoPlay
                  ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {autoPlay ? (
                <Pause className="h-3.5 w-3.5" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              {autoPlay ? 'Auto-play activo' : 'Auto-play pausado'}
            </button>

            {status !== 'podium' && (
              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-extrabold text-white shadow-sm hover:bg-indigo-700"
              >
                Siguiente paso
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={handleRestart}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reiniciar
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-6 sm:px-6">
        {/* COUNTDOWN */}
        {status === 'countdown' && (
          <div className="mx-auto flex max-w-2xl flex-col items-center space-y-6 rounded-3xl border border-violet-200 bg-gradient-to-br from-indigo-600 via-violet-600 to-sky-500 p-10 text-center text-white shadow-2xl sm:p-14">
            {currentQuestion.isBonus && (
              <span className="animate-bounce inline-flex items-center gap-2 rounded-full border-2 border-amber-200 bg-amber-400 px-5 py-2 text-sm font-black text-slate-950 shadow-lg">
                🎁 PREGUNTA BONUS
              </span>
            )}
            <span className="rounded-full bg-white/20 px-4 py-1.5 text-xs font-extrabold tracking-wider uppercase backdrop-blur">
              Dinámica {questionIndex + 1} · {ACTIVITY_LABELS[currentQuestion.type]}
            </span>
            <div className="font-display tabular-nums text-shadow-pop text-8xl font-black sm:text-9xl">
              {countdownNum}
            </div>
            <p className="font-display text-xl font-bold text-indigo-50">
              ¡Los 4 bots están listos!
            </p>
          </div>
        )}

        {/* QUESTION */}
        {status === 'question' && (
          <div className="space-y-6">
            <div
              className={`rounded-3xl border bg-white/95 p-6 shadow-lg ${
                currentQuestion.isBonus
                  ? 'border-amber-300 ring-4 ring-amber-300/25'
                  : 'border-indigo-100'
              }`}
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {currentQuestion.isBonus && (
                    <span className="animate-pulse inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-400 px-3.5 py-1 text-xs font-black text-slate-950 shadow-sm">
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

                <div className="flex items-center gap-3">
                  <span className="tabular-nums inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-1.5 text-sm font-extrabold text-slate-800">
                    <Users className="h-4 w-4 text-sky-600" />
                    {submittedCount} / 4 bots respondieron
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-xl bg-indigo-600 px-3 py-1.5 text-xs font-black text-white">
                    <Timer className="h-4 w-4" />
                    En curso
                  </span>
                </div>
              </div>

              <h2 className="font-display text-center text-2xl font-extrabold text-slate-900 sm:text-3xl">
                {currentQuestion.prompt}
              </h2>
            </div>

            {(currentQuestion.type === 'classic' ||
              currentQuestion.type === 'team_duel') && (
              <div className="space-y-4">
                {currentQuestion.type === 'team_duel' &&
                  Object.keys(teams).length > 0 && (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {Object.values(teams).map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between rounded-2xl border-2 bg-white px-4 py-3 shadow-xs"
                          style={{ borderColor: t.color }}
                        >
                          <span
                            className="inline-flex items-center gap-2 text-sm font-extrabold"
                            style={{ color: t.color }}
                          >
                            <Swords className="h-4 w-4" />
                            {t.name}
                          </span>
                          <span className="text-xs font-bold text-slate-600">
                            {(t.memberUids ?? [])
                              .map((uid) => players[uid]?.nickname)
                              .filter(Boolean)
                              .join(', ')}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                <div className="grid gap-4 sm:grid-cols-2">
                  {(currentQuestion.options ?? []).map((opt, idx) => (
                    <div
                      key={opt.id}
                      className={`flex items-center gap-4 rounded-3xl border-2 p-5 text-white shadow-lg ${
                        OPTION_BG[idx % OPTION_BG.length]
                      }`}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-black/20 font-black">
                        {String.fromCharCode(65 + idx)}
                      </span>
                      <span className="font-display text-shadow-crisp text-lg font-extrabold">
                        {opt.text}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {currentQuestion.type === 'impostor' && (
              <div className="grid gap-4 sm:grid-cols-2">
                {(currentQuestion.impostorConfig?.items ?? []).map(
                  (item, idx) => (
                    <div
                      key={item.id}
                      className={`flex items-center gap-4 rounded-3xl border-2 p-5 text-white shadow-lg ${
                        OPTION_BG[idx % OPTION_BG.length]
                      }`}
                    >
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-black/20 font-black">
                        {idx + 1}
                      </span>
                      <span className="font-display text-shadow-crisp text-lg font-extrabold">
                        {item.text}
                      </span>
                    </div>
                  ),
                )}
              </div>
            )}

            {currentQuestion.type === 'sequence' && (
              <div className="mx-auto max-w-2xl grid gap-3 sm:grid-cols-2">
                {(publicQuestion?.sequenceItems ?? []).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-center text-sm font-bold text-slate-900"
                  >
                    {item.text}
                  </div>
                ))}
              </div>
            )}

            {currentQuestion.type === 'wally' && (
              <div className="rounded-3xl border border-sky-200 bg-white/95 p-4 text-center shadow-lg">
                <p className="mb-2 text-xs font-bold text-sky-700">
                  Pista: {currentQuestion.wallyConfig?.hint}
                </p>
                <img
                  src={currentQuestion.wallyConfig?.imageUrl}
                  alt="Escena Wally Simulada"
                  className="mx-auto max-h-[380px] rounded-2xl border border-slate-200"
                />
              </div>
            )}
          </div>
        )}

        {/* LOCKING */}
        {status === 'locking' && (
          <div className="mx-auto flex max-w-lg flex-col items-center space-y-4 rounded-3xl border border-amber-200 bg-white/95 p-12 text-center shadow-2xl">
            <div className="flex h-16 w-16 animate-bounce items-center justify-center rounded-2xl bg-amber-400 text-slate-950 shadow-lg">
              <Lock className="h-8 w-8" />
            </div>
            <h2 className="font-display text-3xl font-extrabold text-slate-900">
              Bloqueando respuestas...
            </h2>
            <p className="text-sm text-slate-500">
              Evaluando los envíos de los 4 bots en memoria.
            </p>
          </div>
        )}

        {/* REVEAL */}
        {status === 'reveal' && revealSummary && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-indigo-100 bg-white/95 p-6 shadow-lg">
              <div>
                <span className="text-xs font-extrabold tracking-wider text-emerald-700 uppercase">
                  Respuesta revelada
                </span>
                <h2 className="font-display text-2xl font-extrabold text-slate-900">
                  {currentQuestion.prompt}
                </h2>
                {revealSummary.explanation && (
                  <p className="mt-1 text-sm text-slate-600">
                    {revealSummary.explanation}
                  </p>
                )}
              </div>
            </div>

            {(currentQuestion.type === 'classic' ||
              currentQuestion.type === 'team_duel') && (
              <div className="space-y-4">
                {revealSummary.teamDuelSummary && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {(revealSummary.teamDuelSummary.teams ?? []).map((t) => {
                      const isWinner =
                        t.id === revealSummary.teamDuelSummary?.winningTeamId;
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
                                +{revealSummary.teamDuelSummary?.bonusPoints} Bono
                              </span>
                            )}
                          </div>
                          <div className="font-display tabular-nums mt-2 text-2xl font-black text-slate-900">
                            {t.averagePoints} pts prom.
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  {(currentQuestion.options ?? []).map((opt) => {
                    const isCorrect =
                      revealSummary.correctOptionIds?.includes(opt.id) ?? false;
                    const votes = revealSummary.optionCounts?.[opt.id] ?? 0;
                    return (
                      <div
                        key={opt.id}
                        className={`flex items-center justify-between rounded-3xl border-2 p-5 ${
                          isCorrect
                            ? 'border-emerald-500 bg-emerald-50'
                            : 'border-slate-200 bg-white/80 opacity-65'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          {isCorrect ? (
                            <CheckCircle2 className="h-6 w-6 text-emerald-600" />
                          ) : (
                            <XCircle className="h-6 w-6 text-slate-400" />
                          )}
                          <span className="font-display text-lg font-extrabold text-slate-900">
                            {opt.text}
                          </span>
                        </div>
                        <span className="tabular-nums rounded-xl bg-slate-900 px-3 py-1 text-xs font-bold text-white">
                          {votes} votos
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {currentQuestion.type === 'impostor' && (
              <div className="grid gap-4 sm:grid-cols-2">
                {(currentQuestion.impostorConfig?.items ?? []).map((item) => {
                  const isImpostor = item.id === revealSummary.impostorOptionId;
                  const votes = revealSummary.optionCounts?.[item.id] ?? 0;
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center justify-between rounded-3xl border-2 p-5 ${
                        isImpostor
                          ? 'border-rose-500 bg-rose-50'
                          : 'border-slate-200 bg-white/80 opacity-70'
                      }`}
                    >
                      <div>
                        {isImpostor && (
                          <span className="rounded-full bg-rose-600 px-2.5 py-0.5 text-[10px] font-black text-white uppercase">
                            Impostor
                          </span>
                        )}
                        <div className="font-display mt-1 text-lg font-extrabold text-slate-900">
                          {item.text}
                        </div>
                      </div>
                      <span className="tabular-nums rounded-xl bg-slate-900 px-3 py-1 text-xs font-bold text-white">
                        {votes} votos
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {currentQuestion.type === 'sequence' && (
              <div className="mx-auto max-w-2xl space-y-2.5 rounded-3xl border border-amber-200 bg-white/95 p-6 shadow-lg">
                {(revealSummary.correctOrderIds ?? []).map((id, idx) => {
                  const step = (
                    currentQuestion.sequenceConfig?.items ?? []
                  ).find((i) => i.id === id);
                  return (
                    <div
                      key={id}
                      className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-3.5"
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

            {currentQuestion.type === 'wally' && (
              <div className="rounded-3xl border border-sky-200 bg-white/95 p-5 shadow-lg">
                <div className="relative mx-auto w-fit overflow-hidden rounded-2xl border border-slate-200">
                  <img
                    src={currentQuestion.wallyConfig?.imageUrl}
                    alt="Solución Wally"
                    className="block max-h-[380px] object-contain"
                  />
                  {revealSummary.wallyTarget && (
                    <div
                      className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-emerald-400 bg-emerald-400/20 shadow-[0_0_0_4px_rgba(255,255,255,0.85)]"
                      style={{
                        left: `${revealSummary.wallyTarget.xPercent}%`,
                        top: `${revealSummary.wallyTarget.yPercent}%`,
                        width: `${revealSummary.wallyTarget.radiusPercent * 2}%`,
                        aspectRatio: '1 / 1',
                      }}
                    />
                  )}
                  {(revealSummary.wallyPins ?? []).map((pin) => (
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
          </div>
        )}

        {/* LEADERBOARD ANIMADO */}
        {status === 'leaderboard' && (
          <div className="mx-auto w-full max-w-3xl space-y-5 rounded-3xl border border-indigo-100 bg-white/95 p-6 shadow-xl sm:p-8">
            <div className="flex items-center justify-between">
              <div>
                <span className="text-xs font-extrabold tracking-wider text-indigo-600 uppercase">
                  Ronda {questionIndex + 1} completada
                </span>
                <h2 className="font-display text-3xl font-extrabold text-slate-900">
                  Ranking animado en vivo
                </h2>
              </div>
              <Flame className="h-7 w-7 text-amber-500" />
            </div>

            <AnimatedLeaderboard
              key={`sim-lb-${questionIndex}`}
              entries={sortedBoard}
            />
          </div>
        )}

        {/* PODIUM CON FUEGOS ARTIFICIALES AL FRENTE */}
        {status === 'podium' && (
          <div className="mx-auto w-full max-w-4xl space-y-8 rounded-3xl border border-amber-200 bg-white/95 p-8 text-center shadow-2xl">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-4 py-1 text-xs font-black text-amber-900 uppercase">
                <Sparkles className="h-3.5 w-3.5" />
                Simulación completada · Sin escrituras en BD
              </span>
              <h2 className="font-display text-4xl font-black text-slate-900">
                ¡Podio Final!
              </h2>
            </div>

            <div className="grid items-end gap-4 pt-4 sm:grid-cols-3">
              <SimPodiumCol
                entry={sortedBoard[1]}
                place={2}
                heightClass="sm:h-44"
                badgeClass="bg-slate-200 text-slate-800"
              />
              <SimPodiumCol
                entry={sortedBoard[0]}
                place={1}
                heightClass="sm:h-56"
                badgeClass="bg-amber-400 text-slate-950"
              />
              <SimPodiumCol
                entry={sortedBoard[2]}
                place={3}
                heightClass="sm:h-36"
                badgeClass="bg-orange-200 text-orange-950"
              />
            </div>

            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleRestart}
                className="inline-flex items-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3 text-xs font-extrabold text-white shadow-md hover:bg-indigo-700"
              >
                <RotateCcw className="h-4 w-4" />
                Simular otra vez
              </button>
              <Link
                to={backTarget}
                className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs font-extrabold text-slate-700 hover:bg-slate-50"
              >
                Volver
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

function SimPodiumCol({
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
  if (!entry) return <div className="hidden sm:block" />;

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
          <Award className="h-3.5 w-3.5" />#{place}
        </span>
        <span className="tabular-nums mt-2 text-xs font-bold opacity-90">
          {entry.correctCount} aciertos
        </span>
      </div>
    </div>
  );
}
