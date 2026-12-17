import {
  get,
  off,
  onValue,
  ref,
  serverTimestamp,
  set,
  update,
} from 'firebase/database';
import { rtdb, trackEvent } from './firebase';
import type {
  AvatarConfig,
  GameMode,
  LeaderboardEntry,
  Player,
  PlayerAnswerPayload,
  PlayerReaction,
  PlayerSubmission,
  PublicQuestionView,
  Question,
  QuestionEvaluation,
  QuestionOption,
  ReactionType,
  RevealSummary,
  RoomState,
  RoomStatus,
  Session,
  TeamInfo,
  WallyPinResult,
} from '../types/quizlab';
import type { EvaluateRoundResult } from './gameEngine';

const DEMO_ROOM_PREFIX = 'quizlab_demo_room_';
const DEMO_ROOM_EVENT = 'quizlab-demo-room-update';

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      if (val !== undefined) {
        out[key] = stripUndefined(val);
      }
    }
    return out as T;
  }
  return value;
}

export function generateRoomCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

function readDemoRoom(roomCode: string): RoomState | null {
  try {
    const raw = localStorage.getItem(`${DEMO_ROOM_PREFIX}${roomCode}`);
    if (!raw) return null;
    return normalizeRoomState(JSON.parse(raw) as RoomState);
  } catch {
    return null;
  }
}

function writeDemoRoom(roomCode: string, room: RoomState): void {
  localStorage.setItem(`${DEMO_ROOM_PREFIX}${roomCode}`, JSON.stringify(room));
  window.dispatchEvent(
    new CustomEvent(DEMO_ROOM_EVENT, { detail: { roomCode } }),
  );
}

function normalizePlayers(
  rawPlayers?: Record<string, Partial<Player>>,
): Record<string, Player> {
  if (!rawPlayers) return {};
  const normalized: Record<string, Player> = {};
  for (const [uid, p] of Object.entries(rawPlayers)) {
    if (!p) continue;
    normalized[uid] = {
      uid: p.uid ?? uid,
      nickname: p.nickname ?? 'Jugador',
      avatar: p.avatar ?? {
        animal: 'axolotl',
        background: 'indigo',
        accessory: 'none',
      },
      joinedAt: typeof p.joinedAt === 'number' ? p.joinedAt : Date.now(),
      connected: p.connected ?? true,
      isSpectator: p.isSpectator ?? false,
      score: typeof p.score === 'number' ? p.score : 0,
      streak: typeof p.streak === 'number' ? p.streak : 0,
      correctCount: typeof p.correctCount === 'number' ? p.correctCount : 0,
      eliminated: p.eliminated ?? false,
      ...(p.teamId ? { teamId: p.teamId } : {}),
      ...(typeof p.totalResponseMs === 'number'
        ? { totalResponseMs: p.totalResponseMs }
        : {}),
      ...(p.status ? { status: p.status } : {}),
      ...(typeof p.previousRank === 'number'
        ? { previousRank: p.previousRank }
        : {}),
    };
  }
  return normalized;
}

function toArray<T>(value: unknown): T[] {
  if (Array.isArray(value)) return value as T[];
  if (value !== null && typeof value === 'object') {
    return Object.values(value) as T[];
  }
  return [];
}

function normalizeTeams(
  rawTeams?: Record<string, Partial<TeamInfo>> | null,
): Record<string, TeamInfo> {
  if (!rawTeams || typeof rawTeams !== 'object') return {};
  const out: Record<string, TeamInfo> = {};
  for (const [id, team] of Object.entries(rawTeams)) {
    if (!team) continue;
    out[id] = {
      id: team.id ?? id,
      name: team.name ?? 'Equipo',
      color: team.color ?? '#4F46E5',
      memberUids: toArray<string>(team.memberUids),
      score: typeof team.score === 'number' ? team.score : 0,
    };
  }
  return out;
}

function normalizeQuestion(raw: Partial<Question>): Question {
  return {
    ...(raw as Question),
    options: raw.options ? toArray<QuestionOption>(raw.options) : undefined,
    correctOptionIds: raw.correctOptionIds
      ? toArray<string>(raw.correctOptionIds)
      : undefined,
    ...(raw.impostorConfig
      ? {
          impostorConfig: {
            ...raw.impostorConfig,
            items: toArray<QuestionOption>(raw.impostorConfig.items),
          },
        }
      : {}),
    ...(raw.sequenceConfig
      ? {
          sequenceConfig: {
            items: toArray<QuestionOption>(raw.sequenceConfig.items),
            correctOrderIds: toArray<string>(raw.sequenceConfig.correctOrderIds),
          },
        }
      : {}),
  };
}

function normalizePublicQuestion(
  rawQ?: Partial<PublicQuestionView> | null,
): PublicQuestionView | null {
  if (!rawQ) return null;
  return {
    ...(rawQ as PublicQuestionView),
    ...(rawQ.options !== undefined
      ? { options: toArray<QuestionOption>(rawQ.options) }
      : {}),
    ...(rawQ.impostorItems !== undefined
      ? { impostorItems: toArray<QuestionOption>(rawQ.impostorItems) }
      : {}),
    ...(rawQ.sequenceItems !== undefined
      ? { sequenceItems: toArray<QuestionOption>(rawQ.sequenceItems) }
      : {}),
  };
}

function normalizeRevealSummary(
  rawRev?: Partial<RevealSummary> | null,
): RevealSummary | null {
  if (!rawRev) return null;
  return {
    ...(rawRev as RevealSummary),
    correctOptionIds: toArray<string>(rawRev.correctOptionIds),
    correctOrderIds: toArray<string>(rawRev.correctOrderIds),
    wallyPins: toArray<WallyPinResult>(rawRev.wallyPins),
    optionCounts:
      rawRev.optionCounts && typeof rawRev.optionCounts === 'object'
        ? rawRev.optionCounts
        : {},
    eliminatedThisRound: toArray<string>(rawRev.eliminatedThisRound),
    ...(rawRev.teamDuelSummary
      ? {
          teamDuelSummary: {
            ...rawRev.teamDuelSummary,
            teams: toArray(rawRev.teamDuelSummary.teams),
          },
        }
      : {}),
  };
}

function normalizeRoomState(raw: RoomState | null): RoomState | null {
  if (!raw) return null;
  const rawQuestions = toArray<Partial<Question>>(raw.questionsSnapshot);
  return {
    ...raw,
    questionsSnapshot: rawQuestions.map(normalizeQuestion),
    players: normalizePlayers(raw.players),
    teams: normalizeTeams(raw.teams),
    publicQuestion: normalizePublicQuestion(raw.publicQuestion),
    revealSummary: normalizeRevealSummary(raw.revealSummary),
    leaderboard: toArray<LeaderboardEntry>(raw.leaderboard),
    reactions:
      raw.reactions && typeof raw.reactions === 'object' ? raw.reactions : {},
  };
}

/**
 * Crea una sala activa en RTDB bajo /salas_activas/{roomCode} copiando un
 * snapshot inmutable de las preguntas de la sesión.
 */
export async function launchRoomFromSession(
  session: Session,
  host: { uid: string; email?: string | null },
  useDemo: boolean,
): Promise<string> {
  const roomCode = generateRoomCode();
  const questionsSnapshot = JSON.parse(JSON.stringify(session.questions));

  const initialRoom: RoomState = {
    roomCode,
    sessionId: session.id,
    sessionTitle: session.title,
    hostUid: host.uid,
    ...(host.email ? { hostEmail: host.email.toLowerCase() } : {}),
    status: 'lobby',
    gameMode: session.defaultSettings?.gameMode ?? 'standard',
    fullSyncMobile: session.defaultSettings?.fullSyncMobile ?? true,
    currentQuestionIndex: 0,
    questionStartedAt: null,
    questionEndsAt: null,
    createdAt: Date.now(),
    endedAt: null,
    publicQuestion: null,
    questionsSnapshot,
    players: {},
  };

  if (useDemo || !rtdb) {
    writeDemoRoom(roomCode, initialRoom);
  } else {
    const roomRef = ref(rtdb, `salas_activas/${roomCode}`);
    await set(roomRef, stripUndefined(initialRoom));
  }

  await trackEvent('room_launched', {
    roomCode,
    sessionId: session.id,
    questionCount: questionsSnapshot.length,
    gameMode: initialRoom.gameMode,
  });

  return roomCode;
}

export function subscribeToRoomAsHost(
  roomCode: string,
  useDemo: boolean,
  onUpdate: (room: RoomState | null) => void,
): () => void {
  if (useDemo || !rtdb) {
    onUpdate(readDemoRoom(roomCode));

    const handleStorage = (event: StorageEvent) => {
      if (event.key === `${DEMO_ROOM_PREFIX}${roomCode}`) {
        onUpdate(readDemoRoom(roomCode));
      }
    };
    const handleCustom = (event: Event) => {
      const detail = (event as CustomEvent<{ roomCode?: string }>).detail;
      if (!detail?.roomCode || detail.roomCode === roomCode) {
        onUpdate(readDemoRoom(roomCode));
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(DEMO_ROOM_EVENT, handleCustom);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(DEMO_ROOM_EVENT, handleCustom);
    };
  }

  const roomRef = ref(rtdb, `salas_activas/${roomCode}`);
  const handler = (snapshot: { val: () => RoomState | null }) => {
    onUpdate(normalizeRoomState(snapshot.val()));
  };
  onValue(roomRef, handler);
  return () => off(roomRef, 'value', handler);
}

export async function updateRoomLobbyConfig(
  roomCode: string,
  patch: { gameMode?: GameMode; fullSyncMobile?: boolean },
  useDemo: boolean,
): Promise<void> {
  if (useDemo || !rtdb) {
    const current = readDemoRoom(roomCode);
    if (!current) return;
    writeDemoRoom(roomCode, { ...current, ...patch });
    return;
  }

  await update(ref(rtdb, `salas_activas/${roomCode}`), stripUndefined(patch));
}

export async function startRoomGame(
  roomCode: string,
  useDemo: boolean,
): Promise<void> {
  if (useDemo || !rtdb) {
    const current = readDemoRoom(roomCode);
    if (!current) return;
    writeDemoRoom(roomCode, {
      ...current,
      status: 'countdown',
      currentQuestionIndex: 0,
    });
    return;
  }

  await update(ref(rtdb, `salas_activas/${roomCode}`), {
    status: 'countdown',
    currentQuestionIndex: 0,
  });
}

export interface RoomJoinCheck {
  exists: boolean;
  status?: RoomStatus;
  sessionTitle?: string;
  gameMode?: GameMode;
}

/**
 * Consulta únicamente los nodos públicos legibles por jugadores anónimos
 * (nunca intenta leer la raíz de la sala donde vive questionsSnapshot).
 */
export async function checkRoomForJoin(
  roomCode: string,
  useDemo: boolean,
): Promise<RoomJoinCheck> {
  if (useDemo || !rtdb) {
    const demoRoom = readDemoRoom(roomCode);
    if (!demoRoom) return { exists: false };
    return {
      exists: true,
      status: demoRoom.status,
      sessionTitle: demoRoom.sessionTitle,
      gameMode: demoRoom.gameMode,
    };
  }

  const [statusSnap, titleSnap, modeSnap] = await Promise.all([
    get(ref(rtdb, `salas_activas/${roomCode}/status`)),
    get(ref(rtdb, `salas_activas/${roomCode}/sessionTitle`)),
    get(ref(rtdb, `salas_activas/${roomCode}/gameMode`)),
  ]);

  if (!statusSnap.exists()) {
    return { exists: false };
  }

  return {
    exists: true,
    status: statusSnap.val() as RoomStatus,
    sessionTitle: titleSnap.exists() ? String(titleSnap.val()) : 'Sala QuizLab',
    gameMode: modeSnap.exists() ? (modeSnap.val() as GameMode) : 'standard',
  };
}

/**
 * Registra al jugador escribiendo únicamente los campos permitidos por database.rules.json.
 * Nunca escribe score, streak, correctCount, eliminated ni teamId.
 */
export async function joinRoomAsPlayer(
  params: {
    roomCode: string;
    uid: string;
    nickname: string;
    avatar: AvatarConfig;
    isSpectator?: boolean;
  },
  useDemo: boolean,
): Promise<void> {
  const cleanNickname = params.nickname.trim().slice(0, 24) || 'Jugador';
  const isSpectator = Boolean(params.isSpectator);

  if (useDemo || !rtdb) {
    const current = readDemoRoom(params.roomCode);
    if (!current) {
      throw new Error('La sala no existe o fue cerrada.');
    }
    const existing = current.players[params.uid];
    const nextPlayer: Player = {
      uid: params.uid,
      nickname: cleanNickname,
      avatar: params.avatar,
      joinedAt: existing?.joinedAt ?? Date.now(),
      connected: true,
      isSpectator,
      score: existing?.score ?? 0,
      streak: existing?.streak ?? 0,
      correctCount: existing?.correctCount ?? 0,
      eliminated: existing?.eliminated ?? false,
    };
    writeDemoRoom(params.roomCode, {
      ...current,
      players: {
        ...current.players,
        [params.uid]: nextPlayer,
      },
    });
  } else {
    const playerRef = ref(
      rtdb,
      `salas_activas/${params.roomCode}/players/${params.uid}`,
    );
    const existingJoinedSnap = await get(
      ref(
        rtdb,
        `salas_activas/${params.roomCode}/players/${params.uid}/joinedAt`,
      ),
    );

    const payload: Record<string, unknown> = {
      uid: params.uid,
      nickname: cleanNickname,
      avatar: params.avatar,
      connected: true,
      isSpectator,
    };

    if (!existingJoinedSnap.exists()) {
      payload.joinedAt = serverTimestamp();
    }

    await update(playerRef, payload);
  }

  await trackEvent('player_joined', {
    roomCode: params.roomCode,
    animal: params.avatar.animal,
    isSpectator,
  });
}

export interface RoomPublicInfo {
  status: RoomStatus;
  sessionTitle: string;
  gameMode: GameMode;
  fullSyncMobile: boolean;
  playersCount: number;
}

export function subscribeToRoomPublicInfo(
  roomCode: string,
  useDemo: boolean,
  onUpdate: (info: RoomPublicInfo | null) => void,
): () => void {
  if (useDemo || !rtdb) {
    const emit = () => {
      const room = readDemoRoom(roomCode);
      if (!room) {
        onUpdate(null);
        return;
      }
      onUpdate({
        status: room.status,
        sessionTitle: room.sessionTitle,
        gameMode: room.gameMode,
        fullSyncMobile: room.fullSyncMobile,
        playersCount: Object.keys(room.players).length,
      });
    };
    emit();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === `${DEMO_ROOM_PREFIX}${roomCode}`) emit();
    };
    const handleCustom = (event: Event) => {
      const detail = (event as CustomEvent<{ roomCode?: string }>).detail;
      if (!detail?.roomCode || detail.roomCode === roomCode) emit();
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener(DEMO_ROOM_EVENT, handleCustom);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(DEMO_ROOM_EVENT, handleCustom);
    };
  }

  let status: RoomStatus | null = null;
  let sessionTitle = 'Sala QuizLab';
  let gameMode: GameMode = 'standard';
  let fullSyncMobile = true;
  let playersCount = 0;

  const emitIfReady = () => {
    if (!status) {
      onUpdate(null);
      return;
    }
    onUpdate({
      status,
      sessionTitle,
      gameMode,
      fullSyncMobile,
      playersCount,
    });
  };

  const statusRef = ref(rtdb, `salas_activas/${roomCode}/status`);
  const titleRef = ref(rtdb, `salas_activas/${roomCode}/sessionTitle`);
  const modeRef = ref(rtdb, `salas_activas/${roomCode}/gameMode`);
  const syncRef = ref(rtdb, `salas_activas/${roomCode}/fullSyncMobile`);
  const playersRef = ref(rtdb, `salas_activas/${roomCode}/players`);

  const onStatus = (snap: { exists: () => boolean; val: () => RoomStatus }) => {
    status = snap.exists() ? snap.val() : null;
    emitIfReady();
  };
  const onTitle = (snap: { exists: () => boolean; val: () => string }) => {
    if (snap.exists()) sessionTitle = snap.val();
    emitIfReady();
  };
  const onMode = (snap: { exists: () => boolean; val: () => GameMode }) => {
    if (snap.exists()) gameMode = snap.val();
    emitIfReady();
  };
  const onSync = (snap: { exists: () => boolean; val: () => boolean }) => {
    if (snap.exists()) fullSyncMobile = Boolean(snap.val());
    emitIfReady();
  };
  const onPlayers = (snap: { val: () => Record<string, unknown> | null }) => {
    const val = snap.val();
    playersCount = val ? Object.keys(val).length : 0;
    emitIfReady();
  };

  onValue(statusRef, onStatus);
  onValue(titleRef, onTitle);
  onValue(modeRef, onMode);
  onValue(syncRef, onSync);
  onValue(playersRef, onPlayers);

  return () => {
    off(statusRef, 'value', onStatus);
    off(titleRef, 'value', onTitle);
    off(modeRef, 'value', onMode);
    off(syncRef, 'value', onSync);
    off(playersRef, 'value', onPlayers);
  };
}

// ============================================================================
// Fase 3: Control del Host durante partida, Respuestas, Reacciones y Play
// ============================================================================

export async function publishQuestionStart(
  roomCode: string,
  params: {
    questionIndex: number;
    publicQuestion: PublicQuestionView;
    startedAt: number;
    endsAt: number;
    teams?: Record<string, TeamInfo>;
    playerTeamMap?: Record<string, string>;
    battleRoyaleInitialCount?: number;
  },
  useDemo: boolean,
): Promise<void> {
  if (useDemo || !rtdb) {
    const current = readDemoRoom(roomCode);
    if (!current) return;
    const nextPlayers = { ...current.players };
    if (params.playerTeamMap) {
      for (const [uid, teamId] of Object.entries(params.playerTeamMap)) {
        if (nextPlayers[uid]) {
          nextPlayers[uid] = { ...nextPlayers[uid], teamId };
        }
      }
    }
    writeDemoRoom(roomCode, {
      ...current,
      status: 'question',
      currentQuestionIndex: params.questionIndex,
      publicQuestion: params.publicQuestion,
      questionStartedAt: params.startedAt,
      questionEndsAt: params.endsAt,
      revealSummary: null,
      players: nextPlayers,
      ...(params.teams ? { teams: params.teams } : {}),
      ...(typeof params.battleRoyaleInitialCount === 'number'
        ? { battleRoyaleInitialCount: params.battleRoyaleInitialCount }
        : {}),
    });
    return;
  }

  const patch: Record<string, unknown> = {
    status: 'question',
    currentQuestionIndex: params.questionIndex,
    publicQuestion: stripUndefined(params.publicQuestion),
    questionStartedAt: params.startedAt,
    questionEndsAt: params.endsAt,
    revealSummary: null,
  };

  if (params.teams) {
    patch.teams = stripUndefined(params.teams);
  }
  if (params.playerTeamMap) {
    for (const [uid, teamId] of Object.entries(params.playerTeamMap)) {
      patch[`players/${uid}/teamId`] = teamId;
    }
  }
  if (typeof params.battleRoyaleInitialCount === 'number') {
    patch.battleRoyaleInitialCount = params.battleRoyaleInitialCount;
  }

  await update(ref(rtdb, `salas_activas/${roomCode}`), patch);
}

export async function setRoomLocking(
  roomCode: string,
  useDemo: boolean,
): Promise<void> {
  if (useDemo || !rtdb) {
    const current = readDemoRoom(roomCode);
    if (!current) return;
    writeDemoRoom(roomCode, { ...current, status: 'locking' });
    return;
  }
  await update(ref(rtdb, `salas_activas/${roomCode}`), { status: 'locking' });
}

export async function commitRoundEvaluation(
  roomCode: string,
  questionIndex: number,
  result: EvaluateRoundResult,
  useDemo: boolean,
): Promise<void> {
  if (useDemo || !rtdb) {
    const current = readDemoRoom(roomCode);
    if (!current) return;
    const prevEvaluations = current.evaluations ?? {};
    writeDemoRoom(roomCode, {
      ...current,
      status: 'reveal',
      players: result.updatedPlayers,
      leaderboard: result.leaderboard,
      revealSummary: result.revealSummary,
      ...(result.teams ? { teams: result.teams } : {}),
      evaluations: {
        ...prevEvaluations,
        [String(questionIndex)]: result.evaluations,
      },
    });
    return;
  }

  const patch: Record<string, unknown> = {
    status: 'reveal',
    [`evaluations/${questionIndex}`]: stripUndefined(result.evaluations),
    leaderboard: stripUndefined(result.leaderboard),
    revealSummary: stripUndefined(result.revealSummary),
  };

  if (result.teams) {
    patch.teams = stripUndefined(result.teams);
  }

  for (const [uid, p] of Object.entries(result.updatedPlayers)) {
    patch[`players/${uid}/score`] = p.score;
    patch[`players/${uid}/streak`] = p.streak;
    patch[`players/${uid}/correctCount`] = p.correctCount;
    patch[`players/${uid}/totalResponseMs`] = p.totalResponseMs ?? 0;
    patch[`players/${uid}/eliminated`] = p.eliminated;
    patch[`players/${uid}/isSpectator`] = p.isSpectator;
    patch[`players/${uid}/status`] = p.status ?? (p.eliminated ? 'spectator' : 'active');
    if (typeof p.previousRank === 'number') {
      patch[`players/${uid}/previousRank`] = p.previousRank;
    }
    if (p.teamId) {
      patch[`players/${uid}/teamId`] = p.teamId;
    }
  }

  await update(ref(rtdb, `salas_activas/${roomCode}`), patch);
}

export async function advanceRoomStatus(
  roomCode: string,
  status: RoomStatus,
  extraPatch: Partial<
    Pick<
      RoomState,
      'currentQuestionIndex' | 'endedAt' | 'publicQuestion' | 'revealSummary'
    >
  >,
  useDemo: boolean,
): Promise<void> {
  if (useDemo || !rtdb) {
    const current = readDemoRoom(roomCode);
    if (!current) return;
    writeDemoRoom(roomCode, {
      ...current,
      status,
      ...extraPatch,
    });
    return;
  }

  await update(
    ref(rtdb, `salas_activas/${roomCode}`),
    stripUndefined({ status, ...extraPatch }),
  );
}

/**
 * Envía la respuesta del jugador escribiendo exclusivamente { answer, submittedAt }.
 */
export async function submitPlayerAnswer(
  params: {
    roomCode: string;
    questionIndex: number;
    playerUid: string;
    answer: PlayerAnswerPayload;
  },
  useDemo: boolean,
): Promise<void> {
  if (useDemo || !rtdb) {
    const current = readDemoRoom(params.roomCode);
    if (!current) throw new Error('La sala no existe.');
    if (current.status !== 'question') {
      throw new Error('El tiempo para responder ya se cerró.');
    }
    const qKey = String(params.questionIndex);
    const prevSubs = current.submissions ?? {};
    const qSubs = prevSubs[qKey] ?? {};
    if (qSubs[params.playerUid]) return;

    writeDemoRoom(params.roomCode, {
      ...current,
      submissions: {
        ...prevSubs,
        [qKey]: {
          ...qSubs,
          [params.playerUid]: {
            answer: params.answer,
            submittedAt: Date.now(),
          },
        },
      },
    });
    return;
  }

  const subRef = ref(
    rtdb,
    `salas_activas/${params.roomCode}/submissions/${params.questionIndex}/${params.playerUid}`,
  );
  await set(subRef, {
    answer: stripUndefined(params.answer),
    submittedAt: serverTimestamp(),
  });
}

export async function sendPlayerReaction(
  params: {
    roomCode: string;
    uid: string;
    type: ReactionType;
    nickname: string;
    avatar: AvatarConfig;
  },
  useDemo: boolean,
): Promise<void> {
  if (useDemo || !rtdb) {
    const current = readDemoRoom(params.roomCode);
    if (!current) return;
    const prevReactions = current.reactions ?? {};
    const nextReaction: PlayerReaction = {
      uid: params.uid,
      type: params.type,
      nickname: params.nickname,
      avatar: params.avatar,
      createdAt: Date.now(),
    };
    writeDemoRoom(params.roomCode, {
      ...current,
      reactions: {
        ...prevReactions,
        [params.uid]: nextReaction,
      },
    });
    return;
  }

  const reactionRef = ref(
    rtdb,
    `salas_activas/${params.roomCode}/reactions/${params.uid}`,
  );
  await set(reactionRef, {
    uid: params.uid,
    type: params.type,
    nickname: params.nickname.slice(0, 24),
    avatar: params.avatar,
    createdAt: serverTimestamp(),
  });
}

export interface PlayerRoomSnapshot {
  roomCode: string;
  sessionTitle: string;
  status: RoomStatus;
  gameMode: GameMode;
  fullSyncMobile: boolean;
  currentQuestionIndex: number;
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  publicQuestion: PublicQuestionView | null;
  revealSummary: RevealSummary | null;
  teams: Record<string, TeamInfo>;
  leaderboard: LeaderboardEntry[];
  player: Player | null;
  mySubmission: PlayerSubmission | null;
  myEvaluation: QuestionEvaluation | null;
}

/**
 * Suscripción del jugador leyendo solo los nodos con permiso público de lectura
 * en database.rules.json (protegiendo questionsSnapshot).
 */
export function subscribeToRoomAsPlayer(
  roomCode: string,
  playerUid: string,
  useDemo: boolean,
  onUpdate: (snapshot: PlayerRoomSnapshot | null) => void,
): () => void {
  if (useDemo || !rtdb) {
    const emit = () => {
      const room = readDemoRoom(roomCode);
      if (!room) {
        onUpdate(null);
        return;
      }
      const qKey = String(room.currentQuestionIndex);
      onUpdate({
        roomCode: room.roomCode,
        sessionTitle: room.sessionTitle,
        status: room.status,
        gameMode: room.gameMode,
        fullSyncMobile: room.fullSyncMobile,
        currentQuestionIndex: room.currentQuestionIndex,
        questionStartedAt: room.questionStartedAt,
        questionEndsAt: room.questionEndsAt,
        publicQuestion: room.publicQuestion ?? null,
        revealSummary: room.revealSummary ?? null,
        teams: room.teams ?? {},
        leaderboard: room.leaderboard ?? [],
        player: room.players[playerUid] ?? null,
        mySubmission: room.submissions?.[qKey]?.[playerUid] ?? null,
        myEvaluation: room.evaluations?.[qKey]?.[playerUid] ?? null,
      });
    };
    emit();

    const handleStorage = (event: StorageEvent) => {
      if (event.key === `${DEMO_ROOM_PREFIX}${roomCode}`) emit();
    };
    const handleCustom = (event: Event) => {
      const detail = (event as CustomEvent<{ roomCode?: string }>).detail;
      if (!detail?.roomCode || detail.roomCode === roomCode) emit();
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener(DEMO_ROOM_EVENT, handleCustom);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(DEMO_ROOM_EVENT, handleCustom);
    };
  }

  const state: PlayerRoomSnapshot = {
    roomCode,
    sessionTitle: 'Sala QuizLab',
    status: 'lobby',
    gameMode: 'standard',
    fullSyncMobile: true,
    currentQuestionIndex: 0,
    questionStartedAt: null,
    questionEndsAt: null,
    publicQuestion: null,
    revealSummary: null,
    teams: {},
    leaderboard: [],
    player: null,
    mySubmission: null,
    myEvaluation: null,
  };

  let roomExists = false;
  let unsubQuestionScoped: (() => void) | null = null;
  let subscribedQuestionIdx: number | null = null;

  const emit = () => {
    if (!roomExists) {
      onUpdate(null);
      return;
    }
    onUpdate({ ...state });
  };

  const attachQuestionListeners = (qIndex: number) => {
    if (!rtdb || subscribedQuestionIdx === qIndex) return;
    if (unsubQuestionScoped) {
      unsubQuestionScoped();
      unsubQuestionScoped = null;
    }
    subscribedQuestionIdx = qIndex;
    state.mySubmission = null;
    state.myEvaluation = null;

    if (!playerUid) return;

    const subRef = ref(
      rtdb,
      `salas_activas/${roomCode}/submissions/${qIndex}/${playerUid}`,
    );
    const evalRef = ref(
      rtdb,
      `salas_activas/${roomCode}/evaluations/${qIndex}/${playerUid}`,
    );

    const onSub = (snap: { exists: () => boolean; val: () => PlayerSubmission }) => {
      state.mySubmission = snap.exists() ? snap.val() : null;
      emit();
    };
    const onEval = (snap: { exists: () => boolean; val: () => QuestionEvaluation }) => {
      state.myEvaluation = snap.exists() ? snap.val() : null;
      emit();
    };

    onValue(subRef, onSub);
    onValue(evalRef, onEval);

    unsubQuestionScoped = () => {
      off(subRef, 'value', onSub);
      off(evalRef, 'value', onEval);
    };
  };

  const statusRef = ref(rtdb, `salas_activas/${roomCode}/status`);
  const titleRef = ref(rtdb, `salas_activas/${roomCode}/sessionTitle`);
  const modeRef = ref(rtdb, `salas_activas/${roomCode}/gameMode`);
  const syncRef = ref(rtdb, `salas_activas/${roomCode}/fullSyncMobile`);
  const qIdxRef = ref(rtdb, `salas_activas/${roomCode}/currentQuestionIndex`);
  const qStartRef = ref(rtdb, `salas_activas/${roomCode}/questionStartedAt`);
  const qEndRef = ref(rtdb, `salas_activas/${roomCode}/questionEndsAt`);
  const pubQRef = ref(rtdb, `salas_activas/${roomCode}/publicQuestion`);
  const revRef = ref(rtdb, `salas_activas/${roomCode}/revealSummary`);
  const teamsRef = ref(rtdb, `salas_activas/${roomCode}/teams`);
  const boardRef = ref(rtdb, `salas_activas/${roomCode}/leaderboard`);
  const playerRef = playerUid
    ? ref(rtdb, `salas_activas/${roomCode}/players/${playerUid}`)
    : null;

  const onStatus = (s: { exists: () => boolean; val: () => RoomStatus }) => {
    roomExists = s.exists();
    if (s.exists()) state.status = s.val();
    emit();
  };
  const onTitle = (s: { exists: () => boolean; val: () => string }) => {
    if (s.exists()) state.sessionTitle = s.val();
    emit();
  };
  const onMode = (s: { exists: () => boolean; val: () => GameMode }) => {
    if (s.exists()) state.gameMode = s.val();
    emit();
  };
  const onSync = (s: { exists: () => boolean; val: () => boolean }) => {
    if (s.exists()) state.fullSyncMobile = Boolean(s.val());
    emit();
  };
  const onQIdx = (s: { exists: () => boolean; val: () => number }) => {
    const idx = s.exists() ? Number(s.val()) : 0;
    state.currentQuestionIndex = idx;
    attachQuestionListeners(idx);
    emit();
  };
  const onQStart = (s: { exists: () => boolean; val: () => number | null }) => {
    state.questionStartedAt = s.exists() ? s.val() : null;
    emit();
  };
  const onQEnd = (s: { exists: () => boolean; val: () => number | null }) => {
    state.questionEndsAt = s.exists() ? s.val() : null;
    emit();
  };
  const onPubQ = (s: { exists: () => boolean; val: () => PublicQuestionView | null }) => {
    state.publicQuestion = s.exists() ? normalizePublicQuestion(s.val()) : null;
    emit();
  };
  const onRev = (s: { exists: () => boolean; val: () => RevealSummary | null }) => {
    state.revealSummary = s.exists() ? normalizeRevealSummary(s.val()) : null;
    emit();
  };
  const onTeams = (s: { exists: () => boolean; val: () => Record<string, TeamInfo> }) => {
    state.teams = s.exists() ? normalizeTeams(s.val()) : {};
    emit();
  };
  const onBoard = (s: { exists: () => boolean; val: () => LeaderboardEntry[] }) => {
    state.leaderboard = s.exists() ? toArray<LeaderboardEntry>(s.val()) : [];
    emit();
  };
  const onPlayer = (s: { exists: () => boolean; val: () => Partial<Player> }) => {
    if (s.exists()) {
      const normalized = normalizePlayers({ [playerUid]: s.val() });
      state.player = normalized[playerUid] ?? null;
    } else {
      state.player = null;
    }
    emit();
  };

  onValue(statusRef, onStatus);
  onValue(titleRef, onTitle);
  onValue(modeRef, onMode);
  onValue(syncRef, onSync);
  onValue(qIdxRef, onQIdx);
  onValue(qStartRef, onQStart);
  onValue(qEndRef, onQEnd);
  onValue(pubQRef, onPubQ);
  onValue(revRef, onRev);
  onValue(teamsRef, onTeams);
  onValue(boardRef, onBoard);
  if (playerRef) onValue(playerRef, onPlayer);
  attachQuestionListeners(0);

  return () => {
    off(statusRef, 'value', onStatus);
    off(titleRef, 'value', onTitle);
    off(modeRef, 'value', onMode);
    off(syncRef, 'value', onSync);
    off(qIdxRef, 'value', onQIdx);
    off(qStartRef, 'value', onQStart);
    off(qEndRef, 'value', onQEnd);
    off(pubQRef, 'value', onPubQ);
    off(revRef, 'value', onRev);
    off(teamsRef, 'value', onTeams);
    off(boardRef, 'value', onBoard);
    if (playerRef) off(playerRef, 'value', onPlayer);
    if (unsubQuestionScoped) unsubQuestionScoped();
  };
}
