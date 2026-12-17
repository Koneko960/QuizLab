import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { db, trackEvent } from './firebase';
import type {
  ActivityType,
  Question,
  Session,
  SessionRole,
} from '../types/quizlab';

const DEMO_SESSIONS_KEY = 'quizlab_demo_sessions_v1';

export function generateId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * Elimina recursivamente campos undefined para compatibilidad estricta con Firestore.
 */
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

export function createDefaultQuestion(
  type: ActivityType = 'classic',
  order = 0,
): Question {
  const id = generateId('q');
  const base: Question = {
    id,
    order,
    type,
    prompt: '',
    timeLimitSec: 20,
    points: 1000,
    isBonus: false,
  };

  switch (type) {
    case 'classic': {
      const opt1 = generateId('opt');
      const opt2 = generateId('opt');
      const opt3 = generateId('opt');
      const opt4 = generateId('opt');
      return {
        ...base,
        prompt: '¿Cuál es la respuesta correcta?',
        options: [
          { id: opt1, text: 'Opción A', color: '#4F46E5' },
          { id: opt2, text: 'Opción B', color: '#FF4D6D' },
          { id: opt3, text: 'Opción C', color: '#0EA5E9' },
          { id: opt4, text: 'Opción D', color: '#10B981' },
        ],
        correctOptionIds: [opt1],
        allowMultiple: false,
      };
    }

    case 'wally':
      return {
        ...base,
        prompt: 'Encuentra el objetivo oculto en la imagen',
        timeLimitSec: 30,
        wallyConfig: {
          imageUrl: '',
          targetArea: {
            xPercent: 50,
            yPercent: 50,
            radiusPercent: 10,
            shape: 'circle',
          },
          hint: '',
        },
      };

    case 'impostor': {
      const i1 = generateId('imp');
      const i2 = generateId('imp');
      const i3 = generateId('imp');
      const i4 = generateId('imp');
      return {
        ...base,
        prompt: '¿Cuál de estos elementos es el impostor?',
        impostorConfig: {
          items: [
            { id: i1, text: 'Elemento 1' },
            { id: i2, text: 'Elemento 2' },
            { id: i3, text: 'Elemento 3' },
            { id: i4, text: 'Impostor' },
          ],
          impostorOptionId: i4,
          categoryHint: 'Todos pertenecen a la misma categoría excepto uno',
        },
      };
    }

    case 'sequence': {
      const s1 = generateId('seq');
      const s2 = generateId('seq');
      const s3 = generateId('seq');
      const s4 = generateId('seq');
      return {
        ...base,
        prompt: 'Ordena los pasos en la secuencia correcta',
        timeLimitSec: 30,
        sequenceConfig: {
          items: [
            { id: s1, text: 'Paso 1' },
            { id: s2, text: 'Paso 2' },
            { id: s3, text: 'Paso 3' },
            { id: s4, text: 'Paso 4' },
          ],
          correctOrderIds: [s1, s2, s3, s4],
        },
      };
    }

    case 'team_duel': {
      const d1 = generateId('duel');
      const d2 = generateId('duel');
      const d3 = generateId('duel');
      const d4 = generateId('duel');
      return {
        ...base,
        prompt: 'Duelo por equipos (Snake Draft): responde rápido para sumar al equipo',
        points: 1500,
        options: [
          { id: d1, text: 'Respuesta A' },
          { id: d2, text: 'Respuesta B' },
          { id: d3, text: 'Respuesta C' },
          { id: d4, text: 'Respuesta D' },
        ],
        correctOptionIds: [d1],
        teamDuelConfig: {
          teamCount: 2,
          draftStyle: 'snake',
          bonusPoints: 500,
        },
      };
    }
  }
}

function createDemoSeedSessions(
  ownerUid: string,
  ownerEmail: string,
): Session[] {
  const now = Date.now();
  const q1 = createDefaultQuestion('classic', 0);
  q1.prompt = '¿Qué protocolo usa Firebase Realtime Database para sincronizar en milisegundos?';
  if (q1.options && q1.options.length >= 4) {
    q1.options[0].text = 'WebSockets persistentes';
    q1.options[1].text = 'Correos SMTP';
    q1.options[2].text = 'Archivos FTP';
    q1.options[3].text = 'Polling cada 5 minutos';
    q1.correctOptionIds = [q1.options[0].id];
  }

  const q2 = createDefaultQuestion('impostor', 1);
  q2.prompt = 'Descubre al lenguaje de programación impostor (todos son de frontend excepto uno)';
  if (q2.impostorConfig && q2.impostorConfig.items.length >= 4) {
    q2.impostorConfig.items[0].text = 'TypeScript';
    q2.impostorConfig.items[1].text = 'CSS';
    q2.impostorConfig.items[2].text = 'HTML';
    q2.impostorConfig.items[3].text = 'PostgreSQL';
    q2.impostorConfig.impostorOptionId = q2.impostorConfig.items[3].id;
    q2.impostorConfig.categoryHint = 'Tecnologías web vs base de datos';
  }

  const q3 = createDefaultQuestion('sequence', 2);
  q3.prompt = 'Ordena el flujo de una partida en QuizLab de inicio a fin';
  if (q3.sequenceConfig && q3.sequenceConfig.items.length >= 4) {
    q3.sequenceConfig.items[0].text = 'Crear sesión en Builder';
    q3.sequenceConfig.items[1].text = 'Compartir PIN y QR en Lobby';
    q3.sequenceConfig.items[2].text = 'Responder rondas en tiempo real';
    q3.sequenceConfig.items[3].text = 'Celebrar en el Podio';
  }

  const qPublic = createDefaultQuestion('classic', 0);
  qPublic.prompt = '¿Cuál es el planeta más grande del Sistema Solar?';
  if (qPublic.options && qPublic.options.length >= 4) {
    qPublic.options[0].text = 'Marte';
    qPublic.options[1].text = 'Júpiter';
    qPublic.options[2].text = 'Saturno';
    qPublic.options[3].text = 'Venus';
    qPublic.correctOptionIds = [qPublic.options[1].id];
  }

  return [
    {
      id: 'demo_session_quizlab_1',
      title: 'Cultura Tech & Dinámicas QuizLab',
      description:
        'Plantilla demostrativa con preguntas Classic, Impostor y Secuencia lista para lanzar en Lobby.',
      ownerUid,
      ownerEmail: ownerEmail.toLowerCase(),
      ownerDisplayName: 'Host Demo',
      visibility: 'private',
      allowedEmails: [],
      roles: {},
      questions: [q1, q2, q3],
      questionCount: 3,
      defaultSettings: {
        gameMode: 'standard',
        fullSyncMobile: true,
      },
      createdAt: now - 3600_000,
      updatedAt: now - 1800_000,
    },
    {
      id: 'demo_session_public_2',
      title: 'Trivia Express: Ciencia y Universo',
      description:
        'Plantilla pública de muestra que puedes duplicar en tus sesiones o lanzar directamente.',
      ownerUid: 'community_host_01',
      ownerEmail: 'comunidad@quiz.koneko.pro',
      ownerDisplayName: 'Equipo QuizLab',
      visibility: 'public',
      allowedEmails: [],
      roles: {},
      questions: [qPublic],
      questionCount: 1,
      defaultSettings: {
        gameMode: 'standard',
        fullSyncMobile: true,
      },
      createdAt: now - 7200_000,
      updatedAt: now - 5400_000,
    },
  ];
}

function readDemoSessions(
  seedOwnerUid = 'demo-host-01',
  seedOwnerEmail = 'host@quizlab.demo',
): Session[] {
  try {
    const raw = localStorage.getItem(DEMO_SESSIONS_KEY);
    if (!raw) {
      const seeded = createDemoSeedSessions(seedOwnerUid, seedOwnerEmail);
      localStorage.setItem(DEMO_SESSIONS_KEY, JSON.stringify(seeded));
      return seeded;
    }
    const parsed = JSON.parse(raw) as Session[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeDemoSessions(sessions: Session[]): void {
  localStorage.setItem(DEMO_SESSIONS_KEY, JSON.stringify(sessions));
}

function sortSessionsByUpdatedDesc(sessions: Session[]): Session[] {
  return [...sessions].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

function normalizeSession(id: string, raw: Partial<Session>): Session {
  const questions = Array.isArray(raw.questions) ? raw.questions : [];
  const allowedEmails = Array.isArray(raw.allowedEmails)
    ? raw.allowedEmails
    : [];
  const roles =
    raw.roles && typeof raw.roles === 'object' && !Array.isArray(raw.roles)
      ? raw.roles
      : {};

  return {
    ...(raw as Session),
    id,
    title: raw.title || 'Sesión sin título',
    visibility: raw.visibility ?? 'private',
    allowedEmails,
    roles,
    questions,
    questionCount:
      typeof raw.questionCount === 'number'
        ? raw.questionCount
        : questions.length,
    createdAt: typeof raw.createdAt === 'number' ? raw.createdAt : Date.now(),
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
  };
}

export async function fetchOwnedSessions(
  ownerUid: string,
  useDemo: boolean,
  ownerEmail = 'host@quizlab.demo',
): Promise<Session[]> {
  if (useDemo || !db) {
    const all = readDemoSessions(ownerUid, ownerEmail);
    return sortSessionsByUpdatedDesc(
      all
        .filter((s) => s.ownerUid === ownerUid)
        .map((s) => normalizeSession(s.id, s)),
    );
  }

  const q = query(
    collection(db, 'sessions'),
    where('ownerUid', '==', ownerUid),
  );
  const snapshot = await getDocs(q);
  const items = snapshot.docs.map((d) =>
    normalizeSession(d.id, d.data() as Partial<Session>),
  );
  return sortSessionsByUpdatedDesc(items);
}

export async function fetchSharedSessions(
  email: string,
  useDemo: boolean,
): Promise<Session[]> {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return [];

  if (useDemo || !db) {
    const all = readDemoSessions();
    return sortSessionsByUpdatedDesc(
      all
        .filter(
          (s) =>
            s.visibility === 'shared' &&
            Array.isArray(s.allowedEmails) &&
            s.allowedEmails.includes(normalized),
        )
        .map((s) => normalizeSession(s.id, s)),
    );
  }

  const q = query(
    collection(db, 'sessions'),
    where('allowedEmails', 'array-contains', normalized),
  );
  const snapshot = await getDocs(q);
  const items = snapshot.docs
    .map((d) => normalizeSession(d.id, d.data() as Partial<Session>))
    .filter((s) => s.visibility === 'shared');
  return sortSessionsByUpdatedDesc(items);
}

export async function fetchPublicSessions(useDemo: boolean): Promise<Session[]> {
  if (useDemo || !db) {
    const all = readDemoSessions();
    return sortSessionsByUpdatedDesc(
      all
        .filter((s) => s.visibility === 'public')
        .map((s) => normalizeSession(s.id, s)),
    );
  }

  const q = query(
    collection(db, 'sessions'),
    where('visibility', '==', 'public'),
  );
  const snapshot = await getDocs(q);
  const items = snapshot.docs.map((d) =>
    normalizeSession(d.id, d.data() as Partial<Session>),
  );
  return sortSessionsByUpdatedDesc(items);
}

export async function fetchSessionById(
  sessionId: string,
  useDemo: boolean,
): Promise<Session | null> {
  if (useDemo || !db) {
    const all = readDemoSessions();
    const found = all.find((s) => s.id === sessionId);
    return found ? normalizeSession(found.id, found) : null;
  }

  const docRef = doc(db, 'sessions', sessionId);
  const snap = await getDoc(docRef);
  if (!snap.exists()) return null;
  return normalizeSession(snap.id, snap.data() as Partial<Session>);
}

export async function createDraftSession(
  user: { uid: string; email: string | null; displayName?: string | null },
  useDemo: boolean,
): Promise<Session> {
  const now = Date.now();
  const id = generateId('sess');
  const firstQuestion = createDefaultQuestion('classic', 0);
  const session: Session = {
    id,
    title: 'Nueva sesión de QuizLab',
    description: '',
    ownerUid: user.uid,
    ownerEmail: (user.email ?? 'host@quizlab.local').toLowerCase(),
    ownerDisplayName: user.displayName ?? undefined,
    visibility: 'private',
    allowedEmails: [],
    roles: {},
    questions: [firstQuestion],
    questionCount: 1,
    defaultSettings: {
      gameMode: 'standard',
      fullSyncMobile: true,
    },
    createdAt: now,
    updatedAt: now,
  };

  if (useDemo || !db) {
    const all = readDemoSessions(user.uid, session.ownerEmail);
    writeDemoSessions([session, ...all]);
  } else {
    await setDoc(doc(db, 'sessions', id), stripUndefined(session));
  }

  await trackEvent('session_created', {
    sessionId: id,
    questionCount: 1,
    visibility: 'private',
    isDraft: true,
  });

  return session;
}

export async function saveSession(
  session: Session,
  useDemo: boolean,
): Promise<Session> {
  const now = Date.now();
  const normalizedQuestions = session.questions.map((q, idx) => ({
    ...q,
    order: idx,
  }));

  const normalizedAllowed: string[] = [];
  const normalizedRoles: Record<string, SessionRole> = {};

  if (session.visibility === 'shared') {
    for (const rawEmail of session.allowedEmails ?? []) {
      const email = rawEmail.trim().toLowerCase();
      if (!email || normalizedAllowed.includes(email)) continue;
      normalizedAllowed.push(email);
      normalizedRoles[email] = session.roles?.[email] ?? 'editor';
    }
  }

  const updated: Session = {
    ...session,
    title: session.title.trim() || 'Sesión sin título',
    allowedEmails: normalizedAllowed,
    roles: normalizedRoles,
    questions: normalizedQuestions,
    questionCount: normalizedQuestions.length,
    updatedAt: now,
  };

  if (useDemo || !db) {
    const all = readDemoSessions(updated.ownerUid, updated.ownerEmail);
    const exists = all.some((item) => item.id === updated.id);
    const next = exists
      ? all.map((item) => (item.id === updated.id ? updated : item))
      : [updated, ...all];
    writeDemoSessions(next);
  } else {
    await setDoc(doc(db, 'sessions', updated.id), stripUndefined(updated));
  }

  await trackEvent('session_created', {
    sessionId: updated.id,
    questionCount: updated.questionCount,
    visibility: updated.visibility,
  });

  return updated;
}

export async function duplicateSession(
  source: Session,
  user: { uid: string; email: string | null; displayName?: string | null },
  useDemo: boolean,
): Promise<Session> {
  const now = Date.now();
  const id = generateId('sess');
  const clonedQuestions: Question[] = source.questions.map((q, idx) => ({
    ...JSON.parse(JSON.stringify(q)),
    id: generateId('q'),
    order: idx,
  }));

  const cloned: Session = {
    ...source,
    id,
    title: `${source.title} (Copia)`,
    ownerUid: user.uid,
    ownerEmail: (user.email ?? 'host@quizlab.local').toLowerCase(),
    ownerDisplayName: user.displayName ?? undefined,
    visibility: 'private',
    allowedEmails: [],
    roles: {},
    questions: clonedQuestions,
    questionCount: clonedQuestions.length,
    createdAt: now,
    updatedAt: now,
    duplicatedFromSessionId: source.id,
  };

  if (useDemo || !db) {
    const all = readDemoSessions(user.uid, cloned.ownerEmail);
    writeDemoSessions([cloned, ...all]);
  } else {
    await setDoc(doc(db, 'sessions', id), stripUndefined(cloned));
  }

  await trackEvent('session_created', {
    sessionId: id,
    questionCount: cloned.questionCount,
    duplicatedFrom: source.id,
  });

  return cloned;
}

export async function deleteSession(
  sessionId: string,
  useDemo: boolean,
): Promise<void> {
  if (useDemo || !db) {
    const all = readDemoSessions();
    writeDemoSessions(all.filter((s) => s.id !== sessionId));
    return;
  }

  await deleteDoc(doc(db, 'sessions', sessionId));
}
