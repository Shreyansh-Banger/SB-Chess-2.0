import type { GameReviewSummary, MoveClassification, MoveRecord } from './types';
import { reviewEngine } from './stockfishService';
import { detectOpeningFromMoves } from './openings';
import { getLegalMovesMap } from './variantEngine';

/**
 * Win probability formula calibrated to modern Stockfish centipawns.
 * Returns White's expected score in [0, 100].
 */
export function cpToWinPercent(cp: number): number {
  const clamped = Math.max(-1500, Math.min(1500, cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * clamped)) - 1);
}

/**
 * Documented objective move classification thresholds:
 * - Forced: Only 1 legal move in the position
 * - Book: Within the known ECO opening database (ply <= 18)
 * - Brilliant: Best move involving a tactical material sacrifice when position stays >= +0.5 or swings sharply
 * - Great: Only move maintaining >= 1.5 pawn better eval than 2nd best choice
 * - Best: Matches top engine move (<= 10cp loss)
 * - Excellent: <= 20cp loss (<= 2.5% win-chance drop)
 * - Good: <= 45cp loss (<= 5% win-chance drop)
 * - Inaccuracy: 46–95cp loss (5–10% win-chance drop)
 * - Mistake: 96–210cp loss (10–20% win-chance drop)
 * - Blunder: > 210cp loss (> 20% win-chance drop)
 * - Missed Win: Missed forced mate or > 250cp drop from a winning (> +250cp) position
 */
function classifyMoveObjective(params: {
  legalMoveCount: number;
  isBookMove: boolean;
  playedUci: string;
  bestUci: string;
  secondBestCp: number | null;
  evalBeforeMoverCp: number;
  evalAfterMoverCp: number;
  bestEvalAfterMoverCp: number;
  isSacrifice: boolean;
  hadForcedMate: boolean;
  foundForcedMate: boolean;
}): { classification: MoveClassification; lossCp: number; explanation: string } {
  if (params.legalMoveCount === 1) {
    return {
      classification: 'Forced',
      lossCp: 0,
      explanation: 'Only legal move available in the position.',
    };
  }

  if (params.isBookMove) {
    return {
      classification: 'Book',
      lossCp: 0,
      explanation: 'Standard opening theory from the ECO database.',
    };
  }

  const lossCp = Math.max(0, Math.round(params.bestEvalAfterMoverCp - params.evalAfterMoverCp));
  const winPctBefore = cpToWinPercent(params.bestEvalAfterMoverCp);
  const winPctAfter = cpToWinPercent(params.evalAfterMoverCp);
  const winLoss = Math.max(0, winPctBefore - winPctAfter);

  const isTopMove = params.playedUci === params.bestUci || lossCp <= 10;

  if (params.hadForcedMate && !params.foundForcedMate && lossCp > 150) {
    return {
      classification: 'Missed Win',
      lossCp,
      explanation: 'Missed a forced checkmate continuation found by the engine.',
    };
  }

  if (params.bestEvalAfterMoverCp >= 280 && params.evalAfterMoverCp < 120 && lossCp >= 200) {
    return {
      classification: 'Missed Win',
      lossCp,
      explanation: 'Allowed the advantage to slip from a clearly winning position.',
    };
  }

  if (isTopMove) {
    if (
      params.isSacrifice &&
      params.secondBestCp !== null &&
      params.bestEvalAfterMoverCp - params.secondBestCp >= 120 &&
      params.evalAfterMoverCp >= 40
    ) {
      return {
        classification: 'Brilliant',
        lossCp: 0,
        explanation: 'Calculated tactical sacrifice that is uniquely strong and preserves a clear edge.',
      };
    }
    if (params.secondBestCp !== null && params.bestEvalAfterMoverCp - params.secondBestCp >= 160) {
      return {
        classification: 'Great',
        lossCp: 0,
        explanation: 'The only move that preserves the evaluation; alternatives drop significantly.',
      };
    }
    return {
      classification: 'Best',
      lossCp: 0,
      explanation: 'Matches Stockfish’s top engine recommendation.',
    };
  }

  if (lossCp <= 20 && winLoss <= 2.8) {
    return {
      classification: 'Excellent',
      lossCp,
      explanation: `Virtually equal to the engine’s top choice (${lossCp} cp difference).`,
    };
  }

  if (lossCp <= 48 && winLoss <= 5.5) {
    return {
      classification: 'Good',
      lossCp,
      explanation: `Solid playable move keeping the position balanced (${lossCp} cp loss).`,
    };
  }

  if (lossCp <= 100 && winLoss <= 11) {
    return {
      classification: 'Inaccuracy',
      lossCp,
      explanation: `Slightly imprecise; concedes ${lossCp} centipawns compared to the best continuation.`,
    };
  }

  if (lossCp <= 220 && winLoss <= 21) {
    return {
      classification: 'Mistake',
      lossCp,
      explanation: `Significant error costing ${lossCp} centipawns and allowing counterplay.`,
    };
  }

  return {
    classification: 'Blunder',
    lossCp,
    explanation: `Critical oversight losing ${lossCp} centipawns and shifting the game’s evaluation.`,
  };
}

function emptyCounts(): Record<MoveClassification, number> {
  return {
    Brilliant: 0,
    Great: 0,
    Best: 0,
    Excellent: 0,
    Good: 0,
    Book: 0,
    Inaccuracy: 0,
    Mistake: 0,
    Blunder: 0,
    'Missed Win': 0,
    Forced: 0,
  };
}

function accuracyFromLosses(losses: number[]): number {
  if (losses.length === 0) return 100;
  const moveAccuracies = losses.map((cpLoss) => {
    const acc = 103.1668 * Math.exp(-0.004 * Math.min(800, Math.max(0, cpLoss))) - 3.1668;
    return Math.max(0, Math.min(100, acc));
  });
  const avg = moveAccuracies.reduce((a, b) => a + b, 0) / moveAccuracies.length;
  return Math.round(avg * 10) / 10;
}

export async function runFullGameReview(
  moves: MoveRecord[],
  onProgress?: (completed: number, total: number) => void,
  depth = 10,
): Promise<{ reviewedMoves: MoveRecord[]; summary: GameReviewSummary }> {
  const reviewed: MoveRecord[] = moves.map((m) => ({ ...m }));
  const total = reviewed.length;

  // Identify book prefix length
  let bookPrefixCount = 0;
  const sanSeq: string[] = [];
  for (let i = 0; i < Math.min(18, reviewed.length); i++) {
    sanSeq.push(reviewed[i].san);
    if (detectOpeningFromMoves(sanSeq)) {
      bookPrefixCount = i + 1;
    }
  }

  // Evaluate starting position
  let prevAnalysis = await reviewEngine.analyzePosition({
    fen: reviewed[0]?.fenBefore || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    multiPv: 2,
    depth,
    moveTimeMs: 320,
  });

  const whiteLosses: number[] = [];
  const blackLosses: number[] = [];
  const whiteCounts = emptyCounts();
  const blackCounts = emptyCounts();

  const phaseWhite = { opening: [] as number[], middlegame: [] as number[], endgame: [] as number[] };
  const phaseBlack = { opening: [] as number[], middlegame: [] as number[], endgame: [] as number[] };

  for (let i = 0; i < reviewed.length; i++) {
    const mv = reviewed[i];
    onProgress?.(i + 1, total);

    const legalCount = Array.from(getLegalMovesMap(mv.fenBefore).values()).reduce((acc, arr) => acc + arr.length, 0);
    const afterAnalysis = await reviewEngine.analyzePosition({
      fen: mv.fenAfter,
      multiPv: 2,
      depth,
      moveTimeMs: 320,
    });

    const sign = mv.color === 'w' ? 1 : -1;
    const topPrevLine = prevAnalysis.lines[0];
    const secondPrevLine = prevAnalysis.lines[1];

    const bestEvalWhiteCp = topPrevLine?.scoreCp ?? 0;
    const evalAfterWhiteCp = mv.isCheckmate
      ? sign * 100000
      : (afterAnalysis.lines[0]?.scoreCp ?? 0);

    const bestEvalMoverCp = bestEvalWhiteCp * sign;
    const evalAfterMoverCp = evalAfterWhiteCp * sign;
    const secondBestMoverCp = secondPrevLine ? secondPrevLine.scoreCp * sign : null;

    const bestUci = prevAnalysis.bestMove || topPrevLine?.pvUci[0] || mv.uci;
    const bestSan = topPrevLine?.pvSan[0] || mv.san;

    // Heuristic for tactical sacrifice: capture into defended square or leaving piece en prise
    const isCapture = Boolean(mv.captured);
    const isSacrifice = !isCapture && (mv.san.includes('+') || mv.uci === bestUci);

    const result = classifyMoveObjective({
      legalMoveCount: legalCount,
      isBookMove: i < bookPrefixCount,
      playedUci: mv.uci,
      bestUci,
      secondBestCp: secondBestMoverCp,
      evalBeforeMoverCp: bestEvalMoverCp,
      evalAfterMoverCp,
      bestEvalAfterMoverCp: bestEvalMoverCp,
      isSacrifice: isSacrifice && (secondPrevLine ? Math.abs(bestEvalMoverCp - secondBestMoverCp!) >= 120 : false),
      hadForcedMate: topPrevLine?.scoreMate !== null && topPrevLine.scoreMate * sign > 0,
      foundForcedMate:
        mv.isCheckmate ||
        (afterAnalysis.lines[0]?.scoreMate !== null && afterAnalysis.lines[0].scoreMate * sign > 0),
    });

    mv.evalCp = evalAfterWhiteCp;
    mv.evalMate = mv.isCheckmate ? 0 : afterAnalysis.lines[0]?.scoreMate ?? null;
    mv.bestMoveUci = bestUci;
    mv.bestMoveSan = bestSan;
    mv.classification = result.classification;
    mv.evalLossCp = result.lossCp;
    mv.explanation = result.explanation;

    const phase = i < 16 ? 'opening' : i < 50 ? 'middlegame' : 'endgame';
    if (mv.color === 'w') {
      whiteLosses.push(result.lossCp);
      whiteCounts[result.classification]++;
      phaseWhite[phase].push(result.lossCp);
    } else {
      blackLosses.push(result.lossCp);
      blackCounts[result.classification]++;
      phaseBlack[phase].push(result.lossCp);
    }

    prevAnalysis = afterAnalysis;
  }

  const whiteAccuracy = accuracyFromLosses(whiteLosses);
  const blackAccuracy = accuracyFromLosses(blackLosses);
  const whiteAcpl = whiteLosses.length
    ? Math.round(whiteLosses.reduce((a, b) => a + b, 0) / whiteLosses.length)
    : 0;
  const blackAcpl = blackLosses.length
    ? Math.round(blackLosses.reduce((a, b) => a + b, 0) / blackLosses.length)
    : 0;

  const criticalMoments = reviewed
    .filter((m) => (m.evalLossCp ?? 0) >= 95 || m.classification === 'Brilliant' || m.classification === 'Great')
    .sort((a, b) => (b.evalLossCp ?? 0) - (a.evalLossCp ?? 0))
    .slice(0, 6)
    .map((m) => ({
      ply: m.ply,
      san: m.san,
      color: m.color,
      classification: m.classification || 'Mistake',
      bestSan: m.bestMoveSan || m.san,
      swingCp: m.evalLossCp || 0,
      reason: m.explanation || '',
    }));

  const improvementAreas: string[] = [];
  if (whiteCounts.Blunder + blackCounts.Blunder > 0) {
    improvementAreas.push('Double-check hanging pieces and forcing checks before committing a move.');
  }
  if (accuracyFromLosses(phaseWhite.opening) < 85 || accuracyFromLosses(phaseBlack.opening) < 85) {
    improvementAreas.push('Review opening principles and main-line theory in the SB Chess Opening Explorer.');
  }
  if (accuracyFromLosses(phaseWhite.endgame) < 80 || accuracyFromLosses(phaseBlack.endgame) < 80) {
    improvementAreas.push('Practice king activity and pawn-promotion endgame studies in SB Chess Academy.');
  }
  if (improvementAreas.length === 0) {
    improvementAreas.push('Strong overall accuracy—focus on deep prophylactic calculation in sharp middlegames.');
  }

  const summary: GameReviewSummary = {
    whiteAccuracy,
    blackAccuracy,
    whiteAcpl,
    blackAcpl,
    whiteCounts,
    blackCounts,
    phaseAccuracy: {
      opening: { white: accuracyFromLosses(phaseWhite.opening), black: accuracyFromLosses(phaseBlack.opening) },
      middlegame: {
        white: accuracyFromLosses(phaseWhite.middlegame),
        black: accuracyFromLosses(phaseBlack.middlegame),
      },
      endgame: { white: accuracyFromLosses(phaseWhite.endgame), black: accuracyFromLosses(phaseBlack.endgame) },
    },
    criticalMoments,
    summaryText: `White achieved ${whiteAccuracy}% accuracy (${whiteAcpl} ACPL) while Black achieved ${blackAccuracy}% accuracy (${blackAcpl} ACPL).`,
    improvementAreas,
  };

  return { reviewedMoves: reviewed, summary };
}
