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
  Player,
  RoomState,
  RoomStatus,
  Session,
} from '../types/quizlab';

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
    };
  }
  return normalized;
}

function normalizeRoomState(raw: RoomState | null): RoomState | null {
  if (!raw) return null;
  return {
    ...raw,
    questionsSnapshot: Array.isArray(raw.questionsSnapshot)
      ? raw.questionsSnapshot
      : [],
    players: normalizePlayers(raw.players),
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
