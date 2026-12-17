import {
  collection,
  doc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, trackEvent } from './firebase';
import type { UsageLog } from '../types/quizlab';

const DEMO_USAGE_LOGS_KEY = 'quizlab_demo_usage_logs_v1';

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

function createDemoSeedUsageLogs(hostUid: string, hostEmail: string): UsageLog[] {
  const now = Date.now();
  return [
    {
      roomCode: '842190',
      sessionId: 'demo_session_quizlab_1',
      sessionTitle: 'Cultura Tech & Dinámicas QuizLab',
      hostUid,
      hostEmail,
      hostDisplayName: 'Host Demo',
      createdBy: hostEmail,
      mode: 'battle_royale',
      gameMode: 'battle_royale',
      questionCount: 3,
      totalPlayers: 12,
      avgScore: 2340,
      averageScore: 2340,
      highestScore: 3450,
      topPlayers: [
        { uid: 'p1', nickname: 'AjolotePro', score: 3450, rank: 1 },
        { uid: 'p2', nickname: 'ZorroRayo', score: 3120, rank: 2 },
        { uid: 'p3', nickname: 'PandaTurbo', score: 2890, rank: 3 },
      ],
      startedAt: now - 86_400_000,
      completedAt: now - 85_800_000,
      createdAt: now - 85_800_000,
    },
    {
      roomCode: '519304',
      sessionId: 'demo_session_public_2',
      sessionTitle: 'Trivia Express: Ciencia y Universo',
      hostUid,
      hostEmail,
      hostDisplayName: 'Host Demo',
      createdBy: hostEmail,
      mode: 'standard',
      gameMode: 'standard',
      questionCount: 5,
      totalPlayers: 18,
      avgScore: 4120,
      averageScore: 4120,
      highestScore: 5400,
      topPlayers: [
        { uid: 'p4', nickname: 'RanaCosmica', score: 5400, rank: 1 },
        { uid: 'p5', nickname: 'GatoLila', score: 4980, rank: 2 },
        { uid: 'p6', nickname: 'PatoSolar', score: 4610, rank: 3 },
      ],
      startedAt: now - 172_800_000,
      completedAt: now - 172_100_000,
      createdAt: now - 172_100_000,
    },
  ];
}

function readDemoUsageLogs(hostUid = 'demo-host-01'): UsageLog[] {
  try {
    const raw = localStorage.getItem(DEMO_USAGE_LOGS_KEY);
    if (!raw) {
      const seeded = createDemoSeedUsageLogs(hostUid, 'host@quizlab.demo');
      localStorage.setItem(DEMO_USAGE_LOGS_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as UsageLog[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function saveUsageLog(
  log: UsageLog,
  useDemo: boolean,
): Promise<void> {
  if (useDemo || !db) {
    const current = readDemoUsageLogs(log.hostUid);
    const filtered = current.filter((item) => item.roomCode !== log.roomCode);
    localStorage.setItem(
      DEMO_USAGE_LOGS_KEY,
      JSON.stringify([log, ...filtered]),
    );
  } else {
    await setDoc(doc(db, 'usage_logs', log.roomCode), stripUndefined(log));
  }

  await trackEvent('room_completed', {
    roomCode: log.roomCode,
    gameMode: log.mode,
    totalPlayers: log.totalPlayers,
    avgScore: log.avgScore,
    questionCount: log.questionCount,
  });
}

export async function fetchUsageLogs(
  hostUid: string,
  useDemo: boolean,
): Promise<UsageLog[]> {
  if (useDemo || !db) {
    const items = readDemoUsageLogs(hostUid).filter(
      (item) => item.hostUid === hostUid,
    );
    return items.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
  }

  const q = query(
    collection(db, 'usage_logs'),
    where('hostUid', '==', hostUid),
  );
  const snapshot = await getDocs(q);
  const items = snapshot.docs.map((d) => {
    const raw = d.data() as Partial<UsageLog>;
    const mode = raw.mode ?? raw.gameMode ?? 'standard';
    const avg = raw.avgScore ?? raw.averageScore ?? 0;
    return {
      ...(raw as UsageLog),
      roomCode: raw.roomCode ?? d.id,
      mode,
      gameMode: mode,
      avgScore: avg,
      averageScore: avg,
      createdBy:
        raw.createdBy ?? raw.hostDisplayName ?? raw.hostEmail ?? 'Host',
    };
  });

  return items.sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportUsageLogsToCSV(logs: UsageLog[]): void {
  const headers = [
    'Fecha',
    'PIN',
    'Sesión',
    'Creador',
    'Preguntas',
    'Modo',
    'Participantes',
    'Puntaje Promedio',
    'Puntaje Máximo',
  ];

  const rows = logs.map((log) => {
    const dateStr = new Date(log.completedAt || log.createdAt).toLocaleString(
      'es-MX',
    );
    const modeLabel =
      (log.mode ?? log.gameMode) === 'battle_royale'
        ? 'Battle Royale'
        : 'Estándar';
    return [
      dateStr,
      log.roomCode,
      log.sessionTitle,
      log.createdBy || log.hostDisplayName || log.hostEmail,
      log.questionCount,
      modeLabel,
      log.totalPlayers,
      log.avgScore ?? log.averageScore ?? 0,
      log.highestScore ?? 0,
    ]
      .map(escapeCsvCell)
      .join(',');
  });

  const csvContent = `\uFEFF${[headers.join(','), ...rows].join('\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateSlug = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `quizlab-reportes-${dateSlug}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
