export const BATTLE_ROYALE_MIN_PLAYERS = 5;

export interface BattleRoyaleRoundCut {
  roundNumber: number;
  startingPlayers: number;
  eliminatedCount: number;
  survivingPlayers: number;
  isFinale: boolean;
}

export interface BattleRoyaleCurve {
  valid: boolean;
  minPlayers: number;
  playerCount: number;
  questionCount: number;
  rounds: BattleRoyaleRoundCut[];
}

/**
 * Calcula la curva automática de cortes por ronda para el modo Battle Royale.
 * Garantiza un mínimo de 5 jugadores y converge a 1 ganador en la última ronda.
 */
export function calculateBattleRoyaleCurve(
  playerCount: number,
  questionCount: number,
): BattleRoyaleCurve {
  if (playerCount < BATTLE_ROYALE_MIN_PLAYERS || questionCount < 1) {
    return {
      valid: false,
      minPlayers: BATTLE_ROYALE_MIN_PLAYERS,
      playerCount,
      questionCount,
      rounds: [],
    };
  }

  const rounds: BattleRoyaleRoundCut[] = [];
  let current = playerCount;

  if (questionCount === 1) {
    rounds.push({
      roundNumber: 1,
      startingPlayers: playerCount,
      eliminatedCount: playerCount - 1,
      survivingPlayers: 1,
      isFinale: true,
    });
    return {
      valid: true,
      minPlayers: BATTLE_ROYALE_MIN_PLAYERS,
      playerCount,
      questionCount,
      rounds,
    };
  }

  if (questionCount >= playerCount) {
    // Rondas iniciales de calentamiento (0 eliminados) y luego 1 eliminación por ronda hasta quedar 1
    const warmupRounds = questionCount - (playerCount - 1);
    for (let round = 1; round <= questionCount; round++) {
      const isFinale = round === questionCount;
      const eliminated = round <= warmupRounds ? 0 : 1;
      const nextSurviving = isFinale ? 1 : Math.max(1, current - eliminated);
      rounds.push({
        roundNumber: round,
        startingPlayers: current,
        eliminatedCount: current - nextSurviving,
        survivingPlayers: nextSurviving,
        isFinale,
      });
      current = nextSurviving;
    }
    return {
      valid: true,
      minPlayers: BATTLE_ROYALE_MIN_PLAYERS,
      playerCount,
      questionCount,
      rounds,
    };
  }

  // Cuando hay más jugadores que preguntas: decaimiento geométrico suave hasta 1 ganador
  for (let round = 1; round <= questionCount; round++) {
    const isFinale = round === questionCount;
    const remainingRounds = questionCount - round;

    let targetSurviving: number;
    if (isFinale) {
      targetSurviving = 1;
    } else {
      const geometric = Math.round(
        playerCount * Math.pow(1 / playerCount, round / questionCount),
      );
      const minAllowed = remainingRounds + 1;
      const maxAllowed = current - 1;
      targetSurviving = Math.max(minAllowed, Math.min(maxAllowed, geometric));
    }

    const eliminatedCount = Math.max(0, current - targetSurviving);
    rounds.push({
      roundNumber: round,
      startingPlayers: current,
      eliminatedCount,
      survivingPlayers: targetSurviving,
      isFinale,
    });
    current = targetSurviving;
  }

  return {
    valid: true,
    minPlayers: BATTLE_ROYALE_MIN_PLAYERS,
    playerCount,
    questionCount,
    rounds,
  };
}
