import { calculateBattleRoyaleCurve } from './battleRoyale';
import type {
  GameMode,
  LeaderboardEntry,
  Player,
  PlayerSubmission,
  PublicQuestionView,
  Question,
  QuestionEvaluation,
  QuestionOption,
  RevealSummary,
  TeamDuelSummary,
  TeamInfo,
  WallyPinResult,
} from '../types/quizlab';

const TEAM_PALETTES = [
  { id: 'team_indigo', name: 'Equipo Índigo', color: '#4F46E5' },
  { id: 'team_coral', name: 'Equipo Coral', color: '#FF4D6D' },
  { id: 'team_sky', name: 'Equipo Cielo', color: '#0EA5E9' },
  { id: 'team_mint', name: 'Equipo Menta', color: '#10B981' },
];

function shuffleOptions(items: QuestionOption[] | undefined): QuestionOption[] {
  const copy = Array.isArray(items) ? [...items] : [];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function isPlayerActive(player: Player): boolean {
  return (
    !player.eliminated &&
    !player.isSpectator &&
    player.status !== 'spectator'
  );
}

/**
 * Construye la vista pública de la pregunta sin respuestas correctas ni targetArea.
 */
export function buildPublicQuestionView(question: Question): PublicQuestionView {
  const base: PublicQuestionView = {
    id: question.id,
    order: question.order,
    type: question.type,
    prompt: question.prompt,
    timeLimitSec: question.timeLimitSec,
    points: question.points,
    isBonus: Boolean(question.isBonus),
    ...(question.mediaUrl ? { mediaUrl: question.mediaUrl } : {}),
  };

  switch (question.type) {
    case 'classic':
      return {
        ...base,
        options: question.options ?? [],
        allowMultiple: Boolean(question.allowMultiple),
      };
    case 'wally':
      return {
        ...base,
        wallyImageUrl: question.wallyConfig?.imageUrl ?? '',
        ...(question.wallyConfig?.hint
          ? { wallyHint: question.wallyConfig.hint }
          : {}),
      };
    case 'impostor':
      return {
        ...base,
        impostorItems: question.impostorConfig?.items ?? [],
        ...(question.impostorConfig?.categoryHint
          ? { impostorCategoryHint: question.impostorConfig.categoryHint }
          : {}),
      };
    case 'sequence':
      return {
        ...base,
        sequenceItems: shuffleOptions(question.sequenceConfig?.items ?? []),
      };
    case 'team_duel':
      return {
        ...base,
        options: question.options ?? [],
        ...(question.teamDuelConfig
          ? { teamDuelConfig: question.teamDuelConfig }
          : {}),
      };
  }
}

/**
 * Algoritmo Snake Draft: ordena jugadores activos por puntaje actual y los
 * distribuye en zigzag (0->k-1, k-1->0) para balancear equipos.
 */
export function assignSnakeDraftTeams(
  players: Record<string, Player>,
  teamCount = 2,
): { teams: Record<string, TeamInfo>; playerTeamMap: Record<string, string> } {
  const count = Math.max(2, Math.min(4, teamCount));
  const activePlayers = Object.values(players ?? {})
    .filter(isPlayerActive)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const timeDiff = (a.totalResponseMs ?? 0) - (b.totalResponseMs ?? 0);
      if (timeDiff !== 0) return timeDiff;
      return a.joinedAt - b.joinedAt;
    });

  const teams: Record<string, TeamInfo> = {};
  const orderedTeamIds: string[] = [];

  for (let i = 0; i < count; i++) {
    const template = TEAM_PALETTES[i % TEAM_PALETTES.length];
    teams[template.id] = {
      id: template.id,
      name: template.name,
      color: template.color,
      memberUids: [],
      score: 0,
    };
    orderedTeamIds.push(template.id);
  }

  const playerTeamMap: Record<string, string> = {};
  activePlayers.forEach((player, index) => {
    const cycle = Math.floor(index / count);
    const offset = index % count;
    const teamIdx = cycle % 2 === 0 ? offset : count - 1 - offset;
    const teamId = orderedTeamIds[teamIdx];
    teams[teamId].memberUids.push(player.uid);
    teams[teamId].score += player.score;
    playerTeamMap[player.uid] = teamId;
  });

  return { teams, playerTeamMap };
}

export interface EvaluateRoundParams {
  question: Question;
  questionIndex: number;
  players: Record<string, Player>;
  submissions: Record<string, PlayerSubmission> | undefined;
  questionStartedAt: number;
  gameMode: GameMode;
  totalQuestions: number;
  battleRoyaleInitialCount?: number;
  teams?: Record<string, TeamInfo>;
}

export interface EvaluateRoundResult {
  evaluations: Record<string, QuestionEvaluation>;
  updatedPlayers: Record<string, Player>;
  leaderboard: LeaderboardEntry[];
  teams?: Record<string, TeamInfo>;
  revealSummary: RevealSummary;
  eliminatedThisRound: string[];
}

function getPreviousRankMap(players: Record<string, Player>): Record<string, number> {
  const sorted = Object.values(players ?? {}).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const timeDiff = (a.totalResponseMs ?? 0) - (b.totalResponseMs ?? 0);
    if (timeDiff !== 0) return timeDiff;
    return a.joinedAt - b.joinedAt;
  });

  const map: Record<string, number> = {};
  sorted.forEach((p, idx) => {
    map[p.uid] = p.previousRank ?? idx + 1;
  });
  return map;
}

export function evaluateQuestionRound(
  params: EvaluateRoundParams,
): EvaluateRoundResult {
  const {
    question,
    questionIndex,
    players,
    submissions = {},
    questionStartedAt,
    gameMode,
    totalQuestions,
    battleRoyaleInitialCount,
    teams,
  } = params;

  const now = Date.now();
  const timeLimitMs = Math.max(1000, question.timeLimitSec * 1000);
  const previousRanks = getPreviousRankMap(players ?? {});

  const evaluations: Record<string, QuestionEvaluation> = {};
  const updatedPlayers: Record<string, Player> = {};
  const optionCounts: Record<string, number> = {};
  const wallyPins: WallyPinResult[] = [];
  const roundPointsByPlayer: Record<string, number> = {};

  for (const [uid, player] of Object.entries(players ?? {})) {
    if (!isPlayerActive(player)) {
      updatedPlayers[uid] = { ...player };
      continue;
    }

    const submission = submissions[uid];
    const submittedAtNum =
      submission && typeof submission.submittedAt === 'number'
        ? submission.submittedAt
        : now;
    const responseTimeMs = submission
      ? Math.min(timeLimitMs, Math.max(0, submittedAtNum - questionStartedAt))
      : timeLimitMs;

    const speedFactor = Math.max(0, 1 - responseTimeMs / timeLimitMs);

    let isCorrect = false;
    let pointsEarned = 0;

    if (submission) {
      if (question.type === 'classic' || question.type === 'team_duel') {
        const correctIds = question.correctOptionIds ?? [];
        const answerIds = Array.isArray(submission.answer)
          ? submission.answer
          : typeof submission.answer === 'string'
            ? [submission.answer]
            : [];

        for (const ansId of answerIds) {
          optionCounts[ansId] = (optionCounts[ansId] ?? 0) + 1;
        }

        if (question.allowMultiple && question.type === 'classic') {
          const uniqueAns = new Set(answerIds);
          const uniqueCorrect = new Set(correctIds);
          isCorrect =
            uniqueAns.size === uniqueCorrect.size &&
            [...uniqueCorrect].every((id) => uniqueAns.has(id));
        } else {
          isCorrect =
            answerIds.length > 0 && correctIds.includes(answerIds[0]);
        }

        if (isCorrect) {
          const nextStreak = player.streak + 1;
          const streakBonus = Math.min(nextStreak * 50, 250);
          pointsEarned =
            Math.round(question.points * (0.6 + 0.4 * speedFactor)) +
            streakBonus;
        }
      } else if (question.type === 'impostor') {
        const answerId =
          typeof submission.answer === 'string' ? submission.answer : '';
        if (answerId) {
          optionCounts[answerId] = (optionCounts[answerId] ?? 0) + 1;
        }
        const impostorId = question.impostorConfig?.impostorOptionId ?? '';
        isCorrect = Boolean(answerId && answerId === impostorId);
        if (isCorrect) {
          const nextStreak = player.streak + 1;
          const streakBonus = Math.min(nextStreak * 50, 250);
          pointsEarned =
            Math.round(question.points * (0.6 + 0.4 * speedFactor)) +
            streakBonus;
        }
      } else if (question.type === 'wally') {
        const target = question.wallyConfig?.targetArea;
        const ans = submission.answer;
        if (
          target &&
          typeof ans === 'object' &&
          !Array.isArray(ans) &&
          typeof ans.xPercent === 'number' &&
          typeof ans.yPercent === 'number'
        ) {
          const dist = Math.hypot(
            ans.xPercent - target.xPercent,
            ans.yPercent - target.yPercent,
          );
          isCorrect = dist <= target.radiusPercent;
          wallyPins.push({
            uid,
            nickname: player.nickname,
            xPercent: ans.xPercent,
            yPercent: ans.yPercent,
            isCorrect,
          });
          if (isCorrect) {
            const accuracyFactor = Math.max(
              0.3,
              1 - dist / Math.max(1, target.radiusPercent),
            );
            const nextStreak = player.streak + 1;
            const streakBonus = Math.min(nextStreak * 50, 200);
            pointsEarned =
              Math.round(
                question.points *
                  (0.5 + 0.25 * accuracyFactor + 0.25 * speedFactor),
              ) + streakBonus;
          }
        }
      } else if (question.type === 'sequence') {
        const correctOrder = question.sequenceConfig?.correctOrderIds ?? [];
        const answerOrder = Array.isArray(submission.answer)
          ? submission.answer
          : [];
        const total = Math.max(1, correctOrder.length);
        let matches = 0;
        for (let i = 0; i < correctOrder.length; i++) {
          if (answerOrder[i] === correctOrder[i]) {
            matches += 1;
          }
        }
        isCorrect = matches === correctOrder.length && correctOrder.length > 0;
        if (matches > 0) {
          const proportion = matches / total;
          const streakBonus = isCorrect
            ? Math.min((player.streak + 1) * 50, 200)
            : 0;
          pointsEarned =
            Math.round(
              question.points * proportion * (0.7 + 0.3 * speedFactor),
            ) + streakBonus;
        }
      }
    }

    roundPointsByPlayer[uid] = pointsEarned;

    evaluations[uid] = {
      playerUid: uid,
      questionId: question.id,
      isCorrect,
      pointsEarned,
      responseTimeMs,
      evaluatedAt: now,
    };

    updatedPlayers[uid] = {
      ...player,
      score: player.score + pointsEarned,
      streak: isCorrect ? player.streak + 1 : 0,
      correctCount: player.correctCount + (isCorrect ? 1 : 0),
      totalResponseMs: (player.totalResponseMs ?? 0) + responseTimeMs,
      previousRank: previousRanks[uid] ?? 1,
      status: 'active',
    };
  }

  // Bono y comparativa para Duelo de Equipos
  let updatedTeams: Record<string, TeamInfo> | undefined = teams
    ? JSON.parse(JSON.stringify(teams))
    : undefined;
  let teamDuelSummary: TeamDuelSummary | undefined;

  if (question.type === 'team_duel' && updatedTeams) {
    const bonusPoints = question.teamDuelConfig?.bonusPoints ?? 500;
    const teamMetrics = Object.values(updatedTeams).map((team) => {
      const members = Array.isArray(team.memberUids) ? team.memberUids : [];
      const activeMembers = members.filter(
        (memberUid) =>
          updatedPlayers[memberUid] && isPlayerActive(updatedPlayers[memberUid]),
      );
      const roundPoints = activeMembers.reduce(
        (acc, memberUid) => acc + (roundPointsByPlayer[memberUid] ?? 0),
        0,
      );
      const averagePoints =
        activeMembers.length > 0
          ? Math.round(roundPoints / activeMembers.length)
          : 0;

      return {
        team,
        activeMembers,
        roundPoints,
        averagePoints,
      };
    });

    const sortedTeams = [...teamMetrics].sort((a, b) => {
      if (b.averagePoints !== a.averagePoints) {
        return b.averagePoints - a.averagePoints;
      }
      return b.roundPoints - a.roundPoints;
    });

    const winner =
      sortedTeams.length > 0 && sortedTeams[0].roundPoints > 0
        ? sortedTeams[0]
        : null;

    if (winner) {
      for (const memberUid of winner.activeMembers) {
        if (updatedPlayers[memberUid]) {
          updatedPlayers[memberUid].score += bonusPoints;
        }
        if (evaluations[memberUid]) {
          evaluations[memberUid].pointsEarned += bonusPoints;
        }
      }
    }

    for (const metric of teamMetrics) {
      const members = Array.isArray(metric.team.memberUids)
        ? metric.team.memberUids
        : [];
      const totalScore = members.reduce(
        (acc, memberUid) => acc + (updatedPlayers[memberUid]?.score ?? 0),
        0,
      );
      updatedTeams[metric.team.id] = {
        ...metric.team,
        score: totalScore,
      };
    }

    teamDuelSummary = {
      teams: teamMetrics.map((m) => ({
        id: m.team.id,
        name: m.team.name,
        color: m.team.color,
        memberCount: m.activeMembers.length,
        roundPoints: m.roundPoints,
        averagePoints: m.averagePoints,
        totalScore: updatedTeams?.[m.team.id]?.score ?? 0,
      })),
      winningTeamId: winner ? winner.team.id : null,
      bonusPoints,
    };
  }

  // Cortes del Battle Royale
  const eliminatedThisRound: string[] = [];
  if (gameMode === 'battle_royale') {
    const initialCount =
      battleRoyaleInitialCount ??
      Object.values(players).filter(
        (p) => !p.isSpectator || p.eliminated,
      ).length;

    const curve = calculateBattleRoyaleCurve(initialCount, totalQuestions);
    const roundCut = curve.rounds[questionIndex];

    if (roundCut && roundCut.eliminatedCount > 0) {
      const activePool = Object.values(updatedPlayers)
        .filter(isPlayerActive)
        .sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          const timeDiff = (a.totalResponseMs ?? 0) - (b.totalResponseMs ?? 0);
          if (timeDiff !== 0) return timeDiff;
          if (b.correctCount !== a.correctCount) {
            return b.correctCount - a.correctCount;
          }
          return a.joinedAt - b.joinedAt;
        });

      const survivorsCount = Math.min(
        activePool.length,
        roundCut.survivingPlayers,
      );
      const cutPlayers = activePool.slice(survivorsCount);

      for (const eliminatedPlayer of cutPlayers) {
        eliminatedThisRound.push(eliminatedPlayer.uid);
        updatedPlayers[eliminatedPlayer.uid] = {
          ...updatedPlayers[eliminatedPlayer.uid],
          eliminated: true,
          isSpectator: true,
          status: 'spectator',
        };
      }
    }
  }

  // Ranking ordenado
  const sortedForBoard = Object.values(updatedPlayers).sort((a, b) => {
    if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
    if (b.score !== a.score) return b.score - a.score;
    const timeDiff = (a.totalResponseMs ?? 0) - (b.totalResponseMs ?? 0);
    if (timeDiff !== 0) return timeDiff;
    return a.joinedAt - b.joinedAt;
  });

  const leaderboard: LeaderboardEntry[] = sortedForBoard.map((p, idx) => {
    const rank = idx + 1;
    const prev = previousRanks[p.uid] ?? rank;
    return {
      uid: p.uid,
      nickname: p.nickname,
      avatar: p.avatar,
      score: p.score,
      streak: p.streak,
      correctCount: p.correctCount,
      totalResponseMs: p.totalResponseMs ?? 0,
      rank,
      previousRank: prev,
      rankDelta: prev - rank,
      eliminated: p.eliminated,
      ...(p.teamId ? { teamId: p.teamId } : {}),
    };
  });

  const revealSummary: RevealSummary = {
    questionId: question.id,
    type: question.type,
    ...(question.correctOptionIds
      ? { correctOptionIds: question.correctOptionIds }
      : {}),
    ...(question.impostorConfig?.impostorOptionId
      ? { impostorOptionId: question.impostorConfig.impostorOptionId }
      : {}),
    ...(question.sequenceConfig?.correctOrderIds
      ? { correctOrderIds: question.sequenceConfig.correctOrderIds }
      : {}),
    ...(question.wallyConfig?.targetArea
      ? { wallyTarget: question.wallyConfig.targetArea }
      : {}),
    ...(wallyPins.length > 0 ? { wallyPins } : {}),
    ...(Object.keys(optionCounts).length > 0 ? { optionCounts } : {}),
    ...(teamDuelSummary ? { teamDuelSummary } : {}),
    ...(question.explanation ? { explanation: question.explanation } : {}),
    eliminatedThisRound,
  };

  return {
    evaluations,
    updatedPlayers,
    leaderboard,
    ...(updatedTeams ? { teams: updatedTeams } : {}),
    revealSummary,
    eliminatedThisRound,
  };
}
