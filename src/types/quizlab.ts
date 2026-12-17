export type ActivityType =
  | 'classic'
  | 'wally'
  | 'impostor'
  | 'sequence'
  | 'team_duel';

export type SessionVisibility = 'private' | 'shared' | 'public';

export type SessionRole = 'host' | 'editor';

export type GameMode = 'standard' | 'battle_royale';

export type RoomStatus =
  | 'lobby'
  | 'countdown'
  | 'question'
  | 'locking'
  | 'results'
  | 'reveal'
  | 'leaderboard'
  | 'podium'
  | 'finished';

export type ReactionType = 'fire' | 'clap' | 'laugh' | 'wow';

export type AvatarAnimal =
  | 'fox'
  | 'cat'
  | 'panda'
  | 'frog'
  | 'duck'
  | 'axolotl';

export type AvatarAccessory =
  | 'none'
  | 'glasses'
  | 'beanie'
  | 'crown'
  | 'mustache';

export type AvatarBackgroundId =
  | 'indigo'
  | 'violet'
  | 'coral'
  | 'sky'
  | 'amber'
  | 'mint'
  | 'lavender'
  | 'peach';

export interface AvatarConfig {
  animal: AvatarAnimal;
  background: AvatarBackgroundId;
  accessory: AvatarAccessory;
}

export interface QuestionOption {
  id: string;
  text: string;
  color?: string;
  imageUrl?: string;
}

export interface WallyTargetArea {
  xPercent: number;
  yPercent: number;
  radiusPercent: number;
  shape?: 'circle' | 'rect' | 'ellipse';
}

export interface WallyConfig {
  imageUrl: string;
  targetArea: WallyTargetArea;
  hint?: string;
}

export interface ImpostorConfig {
  items: QuestionOption[];
  impostorOptionId: string;
  categoryHint?: string;
}

export interface SequenceConfig {
  items: QuestionOption[];
  correctOrderIds: string[];
}

export interface TeamDuelConfig {
  teamCount: number;
  draftStyle: 'snake';
  bonusPoints?: number;
}

export interface Question {
  id: string;
  order: number;
  type: ActivityType;
  prompt: string;
  timeLimitSec: number;
  points: number;
  isBonus?: boolean;
  mediaUrl?: string;
  explanation?: string;
  options?: QuestionOption[];
  correctOptionIds?: string[];
  allowMultiple?: boolean;
  wallyConfig?: WallyConfig;
  impostorConfig?: ImpostorConfig;
  sequenceConfig?: SequenceConfig;
  teamDuelConfig?: TeamDuelConfig;
}

/**
 * Vista sanitizada de la pregunta que se publica para los jugadores en RTDB
 * (sin respuestas correctas ni targetArea de Wally).
 */
export interface PublicQuestionView {
  id: string;
  order: number;
  type: ActivityType;
  prompt: string;
  timeLimitSec: number;
  points: number;
  isBonus?: boolean;
  mediaUrl?: string;
  options?: QuestionOption[];
  allowMultiple?: boolean;
  wallyImageUrl?: string;
  wallyHint?: string;
  impostorItems?: QuestionOption[];
  impostorCategoryHint?: string;
  sequenceItems?: QuestionOption[];
  teamDuelConfig?: TeamDuelConfig;
}

export interface SessionDefaultSettings {
  gameMode?: GameMode;
  fullSyncMobile?: boolean;
  shuffleOptions?: boolean;
}

export interface Session {
  id: string;
  title: string;
  description?: string;
  coverImageUrl?: string;
  ownerUid: string;
  ownerEmail: string;
  ownerDisplayName?: string;
  visibility: SessionVisibility;
  /** Correos en minúsculas con acceso cuando visibility === 'shared'. */
  allowedEmails: string[];
  /** Mapa email (minúsculas) -> rol ('host' | 'editor'). */
  roles: Record<string, SessionRole>;
  questions: Question[];
  questionCount: number;
  defaultSettings?: SessionDefaultSettings;
  createdAt: number;
  updatedAt: number;
  duplicatedFromSessionId?: string;
}

export interface Player {
  uid: string;
  nickname: string;
  avatar: AvatarConfig;
  joinedAt: number;
  connected: boolean;
  isSpectator: boolean;
  score: number;
  streak: number;
  correctCount: number;
  eliminated: boolean;
  teamId?: string;
  totalResponseMs?: number;
  status?: 'active' | 'spectator';
  previousRank?: number;
}

export type PlayerAnswerPayload =
  | string
  | string[]
  | { xPercent: number; yPercent: number };

/**
 * Los jugadores solo escriben respuesta y timestamp del servidor;
 * isCorrect y pointsEarned los calcula únicamente el Host en evaluations.
 */
export interface PlayerSubmission {
  answer: PlayerAnswerPayload;
  submittedAt: number | object;
}

export interface QuestionEvaluation {
  playerUid: string;
  questionId: string;
  isCorrect: boolean;
  pointsEarned: number;
  responseTimeMs: number;
  evaluatedAt: number;
}

export interface PlayerReaction {
  uid: string;
  type: ReactionType;
  nickname: string;
  avatar: AvatarConfig;
  createdAt: number;
}

export interface TeamInfo {
  id: string;
  name: string;
  color: string;
  memberUids: string[];
  score: number;
}

export interface LeaderboardEntry {
  uid: string;
  nickname: string;
  avatar: AvatarConfig;
  score: number;
  streak: number;
  correctCount: number;
  totalResponseMs: number;
  rank: number;
  previousRank: number;
  rankDelta: number;
  eliminated: boolean;
  teamId?: string;
}

export interface WallyPinResult {
  uid: string;
  nickname: string;
  xPercent: number;
  yPercent: number;
  isCorrect: boolean;
}

export interface TeamDuelSummary {
  teams: Array<{
    id: string;
    name: string;
    color: string;
    memberCount: number;
    roundPoints: number;
    averagePoints: number;
    totalScore: number;
  }>;
  winningTeamId: string | null;
  bonusPoints: number;
}

export interface RevealSummary {
  questionId: string;
  type: ActivityType;
  correctOptionIds?: string[];
  impostorOptionId?: string;
  correctOrderIds?: string[];
  wallyTarget?: WallyTargetArea;
  wallyPins?: WallyPinResult[];
  optionCounts?: Record<string, number>;
  teamDuelSummary?: TeamDuelSummary;
  explanation?: string;
  eliminatedThisRound: string[];
}

export interface UsageLogTopPlayer {
  uid: string;
  nickname: string;
  score: number;
  rank: number;
}

export interface RoomState {
  roomCode: string;
  sessionId: string;
  sessionTitle: string;
  hostUid: string;
  hostEmail?: string;
  status: RoomStatus;
  gameMode: GameMode;
  fullSyncMobile: boolean;
  currentQuestionIndex: number;
  questionStartedAt: number | null;
  questionEndsAt: number | null;
  createdAt: number;
  endedAt?: number | null;
  publicQuestion?: PublicQuestionView | null;
  /** Snapshot inmutable copiado al lanzar la sala para aislar ediciones futuras. */
  questionsSnapshot: Question[];
  players: Record<string, Player>;
  submissions?: Record<string, Record<string, PlayerSubmission>>;
  evaluations?: Record<string, Record<string, QuestionEvaluation>>;
  reactions?: Record<string, PlayerReaction>;
  teams?: Record<string, TeamInfo>;
  battleRoyaleInitialCount?: number;
  leaderboard?: LeaderboardEntry[];
  revealSummary?: RevealSummary | null;
}

export interface UsageLog {
  roomCode: string;
  sessionId: string;
  sessionTitle: string;
  hostUid: string;
  hostEmail: string;
  hostDisplayName?: string;
  createdBy: string;
  mode: GameMode;
  gameMode: GameMode;
  questionCount: number;
  totalPlayers: number;
  avgScore: number;
  averageScore: number;
  highestScore?: number;
  completionRate?: number;
  topPlayers?: UsageLogTopPlayer[];
  startedAt: number;
  completedAt: number;
  createdAt: number;
}

export type QuizLabAnalyticsEvent =
  | 'session_created'
  | 'room_launched'
  | 'player_joined'
  | 'room_completed';
