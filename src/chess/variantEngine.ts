import { Chess } from 'chess.js';
import { parseFen, makeFen } from 'chessops/fen';
import { parseSquare, makeSquare, parseUci, makeUci, opposite, squareFile, squareRank } from 'chessops/util';
import { makeSan } from 'chessops/san';
import {
  Chess as OpsChess,
  Crazyhouse,
  Atomic,
  Antichess,
  KingOfTheHill,
  ThreeCheck,
  Horde,
  Position,
} from 'chessops/variant';
import type { ChessVariant, MoveRecord } from './types';

export interface BoardSquarePiece {
  square: string;
  color: 'w' | 'b';
  role: 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
  promoted?: boolean;
}

export interface VariantStatus {
  turn: 'w' | 'b';
  inCheck: boolean;
  isGameOver: boolean;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  termination: string;
  remainingChecks?: { white: number; black: number };
  pockets?: {
    white: Record<'p' | 'n' | 'b' | 'r' | 'q', number>;
    black: Record<'p' | 'n' | 'b' | 'r' | 'q', number>;
  };
}

export const VARIANT_INFO: Record<
  ChessVariant,
  { name: string; shortName: string; summary: string; rules: string }
> = {
  standard: {
    name: 'Standard Chess',
    shortName: 'Standard',
    summary: 'Classic FIDE tournament chess rules.',
    rules: 'Checkmate the opponent king. Includes castling, en passant, promotion, and 50-move/threefold draw rules.',
  },
  chess960: {
    name: 'Chess960 (Fischer Random)',
    shortName: 'Chess960',
    summary: '960 randomized starting back-rank setups.',
    rules: 'Bishops start on opposite colors, king sits between both rooks, and castling moves king/rook to standard c/d or g/f squares.',
  },
  kingofthehill: {
    name: 'King of the Hill',
    shortName: 'King of Hill',
    summary: 'Bring your King to the center four squares.',
    rules: 'Win by checkmating or moving your King legally to e4, d4, e5, or d5.',
  },
  threecheck: {
    name: 'Three-Check Chess',
    shortName: 'Three-Check',
    summary: 'Give check three times to win.',
    rules: 'Delivering 3 checks wins immediately in addition to standard checkmate.',
  },
  atomic: {
    name: 'Atomic Chess',
    shortName: 'Atomic',
    summary: 'Captures trigger 3×3 explosions.',
    rules: 'Every capture explodes the capturing piece and all non-pawn pieces on the 8 surrounding squares. Kings cannot touch or capture.',
  },
  crazyhouse: {
    name: 'Crazyhouse',
    shortName: 'Crazyhouse',
    summary: 'Captured pieces join your reserve pocket.',
    rules: 'On any turn, drop a captured piece from your pocket onto an empty square (pawns cannot be dropped on ranks 1 or 8).',
  },
  horde: {
    name: 'Horde Chess',
    shortName: 'Horde',
    summary: '36 White pawns battle a full Black army.',
    rules: 'White wins by checkmating Black. Black wins by capturing every single White pawn.',
  },
  antichess: {
    name: 'Antichess (Giveaway)',
    shortName: 'Antichess',
    summary: 'Lose all your pieces or get stalemated to win.',
    rules: 'Captures are forced when available, kings have no special immunity and can be captured, and castling is disabled.',
  },
};

export function generateChess960Fen(positionId?: number): string {
  const id = typeof positionId === 'number' ? ((positionId % 960) + 960) % 960 : Math.floor(Math.random() * 960);
  const rank = new Array<string>(8).fill('');
  let n = id;
  const b1 = (n % 4) * 2 + 1;
  n = Math.floor(n / 4);
  const b2 = (n % 4) * 2;
  n = Math.floor(n / 4);
  rank[b1] = 'B';
  rank[b2] = 'B';

  const placeAtEmpty = (idx: number, piece: string) => {
    let count = 0;
    for (let i = 0; i < 8; i++) {
      if (rank[i] === '') {
        if (count === idx) {
          rank[i] = piece;
          return;
        }
        count++;
      }
    }
  };

  placeAtEmpty(n % 6, 'Q');
  n = Math.floor(n / 6);

  const knightPairs: [number, number][] = [
    [0, 1],
    [0, 2],
    [0, 3],
    [0, 4],
    [1, 2],
    [1, 3],
    [1, 4],
    [2, 3],
    [2, 4],
    [3, 4],
  ];
  const [k1, k2] = knightPairs[n % 10];
  const empties = rank.map((p, i) => (p === '' ? i : -1)).filter((i) => i >= 0);
  rank[empties[k1]] = 'N';
  rank[empties[k2]] = 'N';

  const rem = rank.map((p, i) => (p === '' ? i : -1)).filter((i) => i >= 0);
  rank[rem[0]] = 'R';
  rank[rem[1]] = 'K';
  rank[rem[2]] = 'R';

  const w = rank.join('');
  return `${w.toLowerCase()}/pppppppp/8/8/8/8/PPPPPPPP/${w} w KQkq - 0 1`;
}

export function getInitialFen(variant: ChessVariant, chess960Id?: number): string {
  if (variant === 'chess960') return generateChess960Fen(chess960Id);
  if (variant === 'horde') return makeFen(Horde.default().toSetup());
  if (variant === 'antichess') return makeFen(Antichess.default().toSetup());
  if (variant === 'atomic') return makeFen(Atomic.default().toSetup());
  if (variant === 'crazyhouse') return makeFen(Crazyhouse.default().toSetup());
  if (variant === 'kingofthehill') return makeFen(KingOfTheHill.default().toSetup());
  if (variant === 'threecheck') return makeFen(ThreeCheck.default().toSetup());
  return 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
}

function buildOpsPosition(variant: ChessVariant, fen: string): Position | null {
  const setupRes = parseFen(fen);
  if (setupRes.isErr) return null;
  const setup = setupRes.value;
  try {
    switch (variant) {
      case 'standard':
      case 'chess960':
        return OpsChess.fromSetup(setup).unwrap();
      case 'crazyhouse':
        return Crazyhouse.fromSetup(setup).unwrap();
      case 'atomic':
        return Atomic.fromSetup(setup).unwrap();
      case 'antichess':
        return Antichess.fromSetup(setup).unwrap();
      case 'kingofthehill':
        return KingOfTheHill.fromSetup(setup).unwrap();
      case 'threecheck':
        return ThreeCheck.fromSetup(setup).unwrap();
      case 'horde':
        return Horde.fromSetup(setup).unwrap();
    }
  } catch {
    return null;
  }
}

const ROLE_TO_CHAR: Record<string, 'p' | 'n' | 'b' | 'r' | 'q' | 'k'> = {
  pawn: 'p',
  knight: 'n',
  bishop: 'b',
  rook: 'r',
  queen: 'q',
  king: 'k',
};

export function parseBoardPieces(fen: string, variant: ChessVariant = 'standard'): BoardSquarePiece[] {
  const pos = buildOpsPosition(variant, fen);
  if (!pos) {
    // Fallback to chess.js if possible
    try {
      const c = new Chess(fen);
      const out: BoardSquarePiece[] = [];
      for (const row of c.board()) {
        for (const cell of row) {
          if (cell) {
            out.push({
              square: cell.square,
              color: cell.color,
              role: cell.type,
            });
          }
        }
      }
      return out;
    } catch {
      return [];
    }
  }

  const pieces: BoardSquarePiece[] = [];
  for (const sq of pos.board.occupied) {
    const p = pos.board.get(sq);
    if (!p) continue;
    pieces.push({
      square: makeSquare(sq),
      color: p.color === 'white' ? 'w' : 'b',
      role: ROLE_TO_CHAR[p.role] || 'p',
      promoted: pos.board.promoted.has(sq),
    });
  }
  return pieces;
}

export function getLegalMovesMap(fen: string, variant: ChessVariant = 'standard'): Map<string, string[]> {
  const map = new Map<string, string[]>();
  const pos = buildOpsPosition(variant, fen);
  if (!pos) return map;

  const ctx = pos.ctx();
  for (const [fromSq, destSet] of pos.allDests(ctx)) {
    const fromName = makeSquare(fromSq);
    const dests: string[] = [];
    for (const toSq of destSet) {
      dests.push(makeSquare(toSq));
    }
    if (dests.length > 0) {
      map.set(fromName, dests);
    }
  }
  return map;
}

export function getCrazyhouseDropSquares(fen: string, role: 'p' | 'n' | 'b' | 'r' | 'q'): string[] {
  const pos = buildOpsPosition('crazyhouse', fen);
  if (!pos) return [];
  const ctx = pos.ctx();
  const dests = pos.dropDests(ctx);
  const out: string[] = [];
  for (const sq of dests) {
    const rank = squareRank(sq);
    if (role === 'p' && (rank === 0 || rank === 7)) continue;
    out.push(makeSquare(sq));
  }
  return out;
}

export function isPromotionMove(
  fen: string,
  from: string,
  to: string,
  variant: ChessVariant = 'standard',
): boolean {
  const pos = buildOpsPosition(variant, fen);
  if (!pos) return false;
  const fromSq = parseSquare(from);
  const toSq = parseSquare(to);
  if (fromSq === undefined || toSq === undefined) return false;
  const piece = pos.board.get(fromSq);
  if (!piece || piece.role !== 'pawn') return false;
  const rank = squareRank(toSq);
  return (piece.color === 'white' && rank === 7) || (piece.color === 'black' && rank === 0);
}

export function tryPlayMove(
  fen: string,
  variant: ChessVariant,
  moveInput: { from?: string; to: string; promotion?: string; dropRole?: 'p' | 'n' | 'b' | 'r' | 'q' },
): {
  ok: boolean;
  san: string;
  uci: string;
  from: string;
  to: string;
  fenAfter: string;
  captured?: string;
  promotion?: string;
  isCheck: boolean;
  isCheckmate: boolean;
} | null {
  const pos = buildOpsPosition(variant, fen);
  if (!pos) return null;

  const toSq = parseSquare(moveInput.to);
  if (toSq === undefined) return null;

  let uciStr = '';
  if (moveInput.dropRole) {
    uciStr = `${moveInput.dropRole.toUpperCase()}@${moveInput.to}`;
  } else if (moveInput.from) {
    uciStr = `${moveInput.from}${moveInput.to}${moveInput.promotion || ''}`;
  } else {
    return null;
  }

  let parsed = parseUci(uciStr);
  // Handle Chess960 castling where user drags king to standard g1/c1/g8/c8 or rook square
  if (parsed && !pos.isLegal(parsed) && moveInput.from && !moveInput.dropRole) {
    const fromSq = parseSquare(moveInput.from);
    if (fromSq !== undefined) {
      const movingPiece = pos.board.get(fromSq);
      if (movingPiece?.role === 'king' && squareRank(fromSq) === squareRank(toSq)) {
        const fileDiff = squareFile(toSq) - squareFile(fromSq);
        if (Math.abs(fileDiff) >= 2 || pos.board.get(toSq)?.role === 'rook') {
          const ctx = pos.ctx();
          const kingDests = pos.dests(fromSq, ctx);
          for (const d of kingDests) {
            const p = pos.board.get(d);
            if (p?.color === movingPiece.color && p.role === 'rook') {
              const targetIsKingside = squareFile(toSq) > squareFile(fromSq);
              const rookIsKingside = squareFile(d) > squareFile(fromSq);
              if (targetIsKingside === rookIsKingside) {
                parsed = { from: fromSq, to: d };
                break;
              }
            }
          }
        }
      }
    }
  }

  if (!parsed || !pos.isLegal(parsed)) return null;

  const targetPiece = pos.board.get(toSq);
  const san = makeSan(pos, parsed);
  const normalizedUci = makeUci(parsed);
  pos.play(parsed);
  const fenAfter = makeFen(pos.toSetup());

  return {
    ok: true,
    san,
    uci: normalizedUci,
    from: moveInput.dropRole ? '@' : moveInput.from || '',
    to: moveInput.to,
    fenAfter,
    captured: targetPiece ? ROLE_TO_CHAR[targetPiece.role] : undefined,
    promotion: moveInput.promotion,
    isCheck: pos.isCheck(),
    isCheckmate: pos.isCheckmate(),
  };
}

export function getVariantStatus(fen: string, variant: ChessVariant = 'standard'): VariantStatus {
  const pos = buildOpsPosition(variant, fen);
  if (!pos) {
    return {
      turn: 'w',
      inCheck: false,
      isGameOver: false,
      result: '*',
      termination: '',
    };
  }

  const turn = pos.turn === 'white' ? 'w' : 'b';
  const inCheck = pos.isCheck();
  let isGameOver = false;
  let result: '1-0' | '0-1' | '1/2-1/2' | '*' = '*';
  let termination = '';

  if (pos.isEnd()) {
    isGameOver = true;
    const outcome = pos.outcome();
    if (outcome?.winner === 'white') {
      result = '1-0';
      termination = pos.isCheckmate() ? 'Checkmate' : 'Variant victory';
    } else if (outcome?.winner === 'black') {
      result = '0-1';
      termination = pos.isCheckmate() ? 'Checkmate' : 'Variant victory';
    } else {
      result = '1/2-1/2';
      termination = pos.isStalemate() ? 'Stalemate' : 'Draw';
    }
  } else if (pos.isInsufficientMaterial()) {
    isGameOver = true;
    result = '1/2-1/2';
    termination = 'Insufficient material';
  }

  const pockets = pos.pockets
    ? {
        white: {
          p: pos.pockets.white.pawn,
          n: pos.pockets.white.knight,
          b: pos.pockets.white.bishop,
          r: pos.pockets.white.rook,
          q: pos.pockets.white.queen,
        },
        black: {
          p: pos.pockets.black.pawn,
          n: pos.pockets.black.knight,
          b: pos.pockets.black.bishop,
          r: pos.pockets.black.rook,
          q: pos.pockets.black.queen,
        },
      }
    : undefined;

  const remainingChecks = pos.remainingChecks
    ? {
        white: pos.remainingChecks.white,
        black: pos.remainingChecks.black,
      }
    : undefined;

  return {
    turn,
    inCheck,
    isGameOver,
    result,
    termination,
    pockets,
    remainingChecks,
  };
}

export function uciLineToSan(fen: string, uciMoves: string[], variant: ChessVariant = 'standard'): string[] {
  const pos = buildOpsPosition(variant, fen);
  if (!pos) return uciMoves;
  const sanMoves: string[] = [];
  for (const uci of uciMoves) {
    const move = parseUci(uci);
    if (!move || !pos.isLegal(move)) break;
    sanMoves.push(makeSan(pos, move));
    pos.play(move);
  }
  return sanMoves;
}

export function exportPgn(params: {
  moves: MoveRecord[];
  initialFen?: string;
  white?: string;
  black?: string;
  result?: string;
  event?: string;
  variant?: ChessVariant;
}): string {
  const headers = [
    `[Event "${params.event || 'SB Chess Match'}"]`,
    `[Site "SB Chess"]`,
    `[Date "${new Date().toISOString().slice(0, 10).replace(/-/g, '.')}"]`,
    `[White "${params.white || 'White'}"]`,
    `[Black "${params.black || 'Black'}"]`,
    `[Result "${params.result || '*'}"]`,
  ];
  if (params.variant && params.variant !== 'standard') {
    headers.push(`[Variant "${VARIANT_INFO[params.variant].name}"]`);
  }
  if (params.initialFen && params.initialFen !== getInitialFen('standard')) {
    headers.push(`[SetUp "1"]`);
    headers.push(`[FEN "${params.initialFen}"]`);
  }

  const bodyTokens: string[] = [];
  for (let i = 0; i < params.moves.length; i++) {
    const m = params.moves[i];
    if (m.color === 'w' || i === 0) {
      bodyTokens.push(m.color === 'w' ? `${m.moveNumber}.` : `${m.moveNumber}...`);
    }
    bodyTokens.push(m.san + (m.nag || ''));
    if (m.comment) {
      bodyTokens.push(`{${m.comment.replace(/[{}]/g, '')}}`);
    }
  }
  bodyTokens.push(params.result || '*');

  return `${headers.join('\n')}\n\n${bodyTokens.join(' ')}`;
}

export function importPgnOrFen(input: string): {
  ok: boolean;
  error?: string;
  initialFen: string;
  moves: MoveRecord[];
  headers: Record<string, string>;
} {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: 'Empty input', initialFen: getInitialFen('standard'), moves: [], headers: {} };
  }

  // Try FEN first
  if (trimmed.split(/\s+/).length >= 4 && !trimmed.includes('[')) {
    const fenRes = parseFen(trimmed);
    if (fenRes.isOk) {
      return {
        ok: true,
        initialFen: trimmed,
        moves: [],
        headers: {},
      };
    }
  }

  try {
    const chess = new Chess();
    chess.loadPgn(trimmed);
    const headers = chess.getHeaders();
    const startFen = headers.FEN || getInitialFen('standard');
    const replay = new Chess(startFen);
    const verboseHistory = chess.history({ verbose: true });
    const moves: MoveRecord[] = [];

    for (let i = 0; i < verboseHistory.length; i++) {
      const mv = verboseHistory[i];
      const fenBefore = replay.fen();
      const played = replay.move(mv.san);
      const fenAfter = replay.fen();
      moves.push({
        ply: i + 1,
        moveNumber: Math.floor(i / 2) + 1,
        color: played.color,
        san: played.san,
        uci: `${played.from}${played.to}${played.promotion || ''}`,
        from: played.from,
        to: played.to,
        fenBefore,
        fenAfter,
        captured: played.captured,
        promotion: played.promotion,
        isCheck: replay.isCheck(),
        isCheckmate: replay.isCheckmate(),
      });
    }

    return { ok: true, initialFen: startFen, moves, headers };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid PGN or FEN format',
      initialFen: getInitialFen('standard'),
      moves: [],
      headers: {},
    };
  }
}

export function computeMaterialBalance(fen: string): {
  whiteScore: number;
  blackScore: number;
  diff: number;
  capturedByWhite: ('p' | 'n' | 'b' | 'r' | 'q')[];
  capturedByBlack: ('p' | 'n' | 'b' | 'r' | 'q')[];
} {
  const pieces = parseBoardPieces(fen);
  const values: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const startCounts: Record<'p' | 'n' | 'b' | 'r' | 'q', number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const whiteCounts: Record<'p' | 'n' | 'b' | 'r' | 'q', number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  const blackCounts: Record<'p' | 'n' | 'b' | 'r' | 'q', number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };

  let whiteScore = 0;
  let blackScore = 0;

  for (const p of pieces) {
    if (p.role === 'k') continue;
    if (p.color === 'w') {
      whiteScore += values[p.role];
      whiteCounts[p.role]++;
    } else {
      blackScore += values[p.role];
      blackCounts[p.role]++;
    }
  }

  const capturedByWhite: ('p' | 'n' | 'b' | 'r' | 'q')[] = [];
  const capturedByBlack: ('p' | 'n' | 'b' | 'r' | 'q')[] = [];
  (['q', 'r', 'b', 'n', 'p'] as const).forEach((role) => {
    const missingBlack = Math.max(0, startCounts[role] - blackCounts[role]);
    const missingWhite = Math.max(0, startCounts[role] - whiteCounts[role]);
    for (let i = 0; i < missingBlack; i++) capturedByWhite.push(role);
    for (let i = 0; i < missingWhite; i++) capturedByBlack.push(role);
  });

  return {
    whiteScore,
    blackScore,
    diff: whiteScore - blackScore,
    capturedByWhite,
    capturedByBlack,
  };
}

export function getKingSquare(fen: string, color: 'w' | 'b', variant: ChessVariant = 'standard'): string | null {
  const pieces = parseBoardPieces(fen, variant);
  const king = pieces.find((p) => p.color === color && p.role === 'k');
  return king ? king.square : null;
}

export function getOppositeColor(color: 'w' | 'b'): 'w' | 'b' {
  return opposite(color === 'w' ? 'white' : 'black') === 'white' ? 'w' : 'b';
}
