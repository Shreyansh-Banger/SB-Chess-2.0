import { Chess } from 'chess.js';
import type { OpeningEntry } from './types';

interface RawOpeningDef {
  eco: string;
  name: string;
  variation?: string;
  moves: string[];
  games: number;
  whiteWinPct: number;
  drawPct: number;
  blackWinPct: number;
  avgRating: number;
  description: string;
  recommendedFor: 'White' | 'Black' | 'Both';
}

const RAW_OPENINGS: RawOpeningDef[] = [
  {
    eco: 'C20',
    name: "King's Pawn Opening",
    moves: ['e4'],
    games: 1842000,
    whiteWinPct: 38,
    drawPct: 30,
    blackWinPct: 32,
    avgRating: 2180,
    description: 'Immediate central occupation opening diagonals for the queen and light-squared bishop.',
    recommendedFor: 'White',
  },
  {
    eco: 'C40',
    name: "King's Pawn Game",
    variation: 'Open Game',
    moves: ['e4', 'e5'],
    games: 912400,
    whiteWinPct: 39,
    drawPct: 32,
    blackWinPct: 29,
    avgRating: 2210,
    description: 'Classical symmetrical battle for e4/e5 leading to open tactical and positional games.',
    recommendedFor: 'Both',
  },
  {
    eco: 'C50',
    name: 'Italian Game',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'],
    games: 318500,
    whiteWinPct: 40,
    drawPct: 31,
    blackWinPct: 29,
    avgRating: 2240,
    description: 'Targets the sensitive f7 square while preparing rapid castling and c3-d4 central expansion.',
    recommendedFor: 'White',
  },
  {
    eco: 'C54',
    name: 'Italian Game',
    variation: 'Giuoco Piano (c3)',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5', 'c3'],
    games: 142300,
    whiteWinPct: 38,
    drawPct: 35,
    blackWinPct: 27,
    avgRating: 2380,
    description: 'Grandmaster staple combining slow maneuvering with timed d4 central breaks.',
    recommendedFor: 'White',
  },
  {
    eco: 'C57',
    name: 'Italian Game',
    variation: 'Two Knights Defense',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'],
    games: 126400,
    whiteWinPct: 41,
    drawPct: 29,
    blackWinPct: 30,
    avgRating: 2250,
    description: 'Counterattacks e4 immediately, inviting sharp tactics like the Fried Liver or Ulvestad.',
    recommendedFor: 'Black',
  },
  {
    eco: 'C60',
    name: 'Ruy Lopez',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'],
    games: 465000,
    whiteWinPct: 39,
    drawPct: 35,
    blackWinPct: 26,
    avgRating: 2410,
    description: 'The Spanish Torture: applies lasting pressure to the defender of e5 and fights for long-term space.',
    recommendedFor: 'White',
  },
  {
    eco: 'C78',
    name: 'Ruy Lopez',
    variation: 'Morphy Defense (a6)',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6'],
    games: 285000,
    whiteWinPct: 38,
    drawPct: 38,
    blackWinPct: 24,
    avgRating: 2480,
    description: 'The premier classical main line tested at every World Championship.',
    recommendedFor: 'Both',
  },
  {
    eco: 'C65',
    name: 'Ruy Lopez',
    variation: 'Berlin Defense',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6'],
    games: 148000,
    whiteWinPct: 33,
    drawPct: 47,
    blackWinPct: 20,
    avgRating: 2540,
    description: 'Ultra-solid fortress popularized by Kramnik to neutralize 1.e4 at elite level.',
    recommendedFor: 'Black',
  },
  {
    eco: 'C45',
    name: 'Scotch Game',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4', 'exd4', 'Nxd4'],
    games: 138000,
    whiteWinPct: 40,
    drawPct: 30,
    blackWinPct: 30,
    avgRating: 2290,
    description: 'Opens the center immediately for active piece play and clear attacking chances.',
    recommendedFor: 'White',
  },
  {
    eco: 'C42',
    name: "Petrov's Defense",
    moves: ['e4', 'e5', 'Nf3', 'Nf6'],
    games: 164000,
    whiteWinPct: 34,
    drawPct: 44,
    blackWinPct: 22,
    avgRating: 2460,
    description: 'Symmetrical counterattack renowned for structural solidity and endgame resilience.',
    recommendedFor: 'Black',
  },
  {
    eco: 'C30',
    name: "King's Gambit",
    moves: ['e4', 'e5', 'f4'],
    games: 84000,
    whiteWinPct: 43,
    drawPct: 21,
    blackWinPct: 36,
    avgRating: 2140,
    description: 'Romantic sacrifice trading the f-pawn for rapid development and an open f-file.',
    recommendedFor: 'White',
  },
  {
    eco: 'C25',
    name: 'Vienna Game',
    moves: ['e4', 'e5', 'Nc3'],
    games: 91000,
    whiteWinPct: 41,
    drawPct: 28,
    blackWinPct: 31,
    avgRating: 2210,
    description: 'Flexible queen-side knight development preparing f4 or Bc4 attacks.',
    recommendedFor: 'White',
  },
  {
    eco: 'B20',
    name: 'Sicilian Defense',
    moves: ['e4', 'c5'],
    games: 1120000,
    whiteWinPct: 37,
    drawPct: 31,
    blackWinPct: 32,
    avgRating: 2350,
    description: 'Asymmetrical fighting defense contesting d4 with the c-pawn for unbalanced counterplay.',
    recommendedFor: 'Black',
  },
  {
    eco: 'B90',
    name: 'Sicilian Defense',
    variation: 'Najdorf Variation',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
    games: 294000,
    whiteWinPct: 37,
    drawPct: 33,
    blackWinPct: 30,
    avgRating: 2490,
    description: 'The Cadillac of chess openings: controls b5 while keeping flexible central counterplay.',
    recommendedFor: 'Black',
  },
  {
    eco: 'B70',
    name: 'Sicilian Defense',
    variation: 'Dragon Variation',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6'],
    games: 112000,
    whiteWinPct: 41,
    drawPct: 25,
    blackWinPct: 34,
    avgRating: 2340,
    description: 'Fianchettoes the dark-squared bishop on g7 for razor-sharp opposite-side castling races.',
    recommendedFor: 'Black',
  },
  {
    eco: 'B23',
    name: 'Sicilian Defense',
    variation: 'Closed Sicilian',
    moves: ['e4', 'c5', 'Nc3'],
    games: 158000,
    whiteWinPct: 39,
    drawPct: 29,
    blackWinPct: 32,
    avgRating: 2230,
    description: 'Sidesteps deep open Sicilian theory for a slow kingside fianchetto or f4 storm.',
    recommendedFor: 'White',
  },
  {
    eco: 'B22',
    name: 'Sicilian Defense',
    variation: 'Alapin Variation',
    moves: ['e4', 'c5', 'c3'],
    games: 176000,
    whiteWinPct: 39,
    drawPct: 31,
    blackWinPct: 30,
    avgRating: 2280,
    description: 'Prepares a classical d4 pawn center without allowing typical Sicilian structural imbalances.',
    recommendedFor: 'White',
  },
  {
    eco: 'C00',
    name: 'French Defense',
    moves: ['e4', 'e6'],
    games: 540000,
    whiteWinPct: 38,
    drawPct: 32,
    blackWinPct: 30,
    avgRating: 2320,
    description: 'Solid pawn chain targeting White’s center with ...d5 and ...c5 counter-strikes.',
    recommendedFor: 'Black',
  },
  {
    eco: 'C11',
    name: 'French Defense',
    variation: 'Classical / Winawer Setup',
    moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4'],
    games: 162000,
    whiteWinPct: 39,
    drawPct: 31,
    blackWinPct: 30,
    avgRating: 2420,
    description: 'Pins the c3 knight to rupture White’s queenside pawn structure and fight on dark squares.',
    recommendedFor: 'Black',
  },
  {
    eco: 'B10',
    name: 'Caro-Kann Defense',
    moves: ['e4', 'c6'],
    games: 410000,
    whiteWinPct: 37,
    drawPct: 34,
    blackWinPct: 29,
    avgRating: 2360,
    description: 'Supports ...d5 without blocking the c8 bishop, yielding rock-solid pawn structures.',
    recommendedFor: 'Black',
  },
  {
    eco: 'B12',
    name: 'Caro-Kann Defense',
    variation: 'Advance Variation',
    moves: ['e4', 'c6', 'd4', 'd5', 'e5', 'Bf5'],
    games: 138000,
    whiteWinPct: 38,
    drawPct: 33,
    blackWinPct: 29,
    avgRating: 2390,
    description: 'Black develops the light-squared bishop outside the pawn chain before playing ...e6.',
    recommendedFor: 'Both',
  },
  {
    eco: 'B01',
    name: 'Scandinavian Defense',
    moves: ['e4', 'd5', 'exd5', 'Qxd5'],
    games: 145000,
    whiteWinPct: 42,
    drawPct: 27,
    blackWinPct: 31,
    avgRating: 2190,
    description: 'Direct central challenge that clears the d-file early and achieves easy piece development.',
    recommendedFor: 'Black',
  },
  {
    eco: 'B07',
    name: 'Pirc Defense',
    moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6'],
    games: 121000,
    whiteWinPct: 41,
    drawPct: 28,
    blackWinPct: 31,
    avgRating: 2310,
    description: 'Hypermodern defense inviting White to overextend in the center before striking back.',
    recommendedFor: 'Black',
  },
  {
    eco: 'D06',
    name: "Queen's Gambit",
    moves: ['d4', 'd5', 'c4'],
    games: 780000,
    whiteWinPct: 40,
    drawPct: 36,
    blackWinPct: 24,
    avgRating: 2420,
    description: 'Classic flank strike undermining Black’s d5 stronghold for lasting central superiority.',
    recommendedFor: 'White',
  },
  {
    eco: 'D30',
    name: "Queen's Gambit",
    variation: "Queen's Gambit Declined",
    moves: ['d4', 'd5', 'c4', 'e6'],
    games: 342000,
    whiteWinPct: 38,
    drawPct: 40,
    blackWinPct: 22,
    avgRating: 2470,
    description: 'Time-tested Classical defense maintaining a rock-solid presence on d5.',
    recommendedFor: 'Black',
  },
  {
    eco: 'D10',
    name: "Queen's Gambit",
    variation: 'Slav Defense',
    moves: ['d4', 'd5', 'c4', 'c6'],
    games: 289000,
    whiteWinPct: 37,
    drawPct: 39,
    blackWinPct: 24,
    avgRating: 2450,
    description: 'Supports d5 solidly while keeping the c8 bishop free to develop to f5 or g4.',
    recommendedFor: 'Black',
  },
  {
    eco: 'D20',
    name: "Queen's Gambit",
    variation: "Queen's Gambit Accepted",
    moves: ['d4', 'd5', 'c4', 'dxc4'],
    games: 134000,
    whiteWinPct: 40,
    drawPct: 36,
    blackWinPct: 24,
    avgRating: 2410,
    description: 'Surrenders the center temporarily to gain rapid piece activity and break with ...c5.',
    recommendedFor: 'Black',
  },
  {
    eco: 'D02',
    name: 'London System',
    moves: ['d4', 'd5', 'Nf3', 'Nf6', 'Bf4'],
    games: 398000,
    whiteWinPct: 39,
    drawPct: 33,
    blackWinPct: 28,
    avgRating: 2270,
    description: 'Universal pyramid system offering harmonious development and low theoretical burden.',
    recommendedFor: 'White',
  },
  {
    eco: 'E60',
    name: "King's Indian Defense",
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7'],
    games: 432000,
    whiteWinPct: 40,
    drawPct: 30,
    blackWinPct: 30,
    avgRating: 2400,
    description: 'Dynamic counterattacking system aiming for a ferocious kingside pawn storm with ...e5 and ...f5.',
    recommendedFor: 'Black',
  },
  {
    eco: 'E20',
    name: 'Nimzo-Indian Defense',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'],
    games: 364000,
    whiteWinPct: 36,
    drawPct: 40,
    blackWinPct: 24,
    avgRating: 2490,
    description: 'One of Black’s most respected defenses, fighting for e4 control via dark-square pressure.',
    recommendedFor: 'Black',
  },
  {
    eco: 'D80',
    name: 'Grünfeld Defense',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'],
    games: 196000,
    whiteWinPct: 37,
    drawPct: 38,
    blackWinPct: 25,
    avgRating: 2480,
    description: 'Challenges White’s pawn center head-on with piece pressure along the a1-h8 diagonal.',
    recommendedFor: 'Black',
  },
  {
    eco: 'E00',
    name: 'Catalan Opening',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'g3'],
    games: 245000,
    whiteWinPct: 41,
    drawPct: 39,
    blackWinPct: 20,
    avgRating: 2520,
    description: 'Combines Queen’s Gambit space with a piercing g2 fianchetto bishop exerting long-term pressure.',
    recommendedFor: 'White',
  },
  {
    eco: 'A10',
    name: 'English Opening',
    moves: ['c4'],
    games: 520000,
    whiteWinPct: 39,
    drawPct: 36,
    blackWinPct: 25,
    avgRating: 2390,
    description: 'Flank opening controlling d5 and transposing smoothly into reversed Sicilians or d4 structures.',
    recommendedFor: 'White',
  },
  {
    eco: 'A04',
    name: 'Réti Opening',
    moves: ['Nf3'],
    games: 310000,
    whiteWinPct: 39,
    drawPct: 37,
    blackWinPct: 24,
    avgRating: 2400,
    description: 'Flexible hypermodern move controlling e5 and d4 before committing central pawns.',
    recommendedFor: 'White',
  },
  {
    eco: 'A80',
    name: 'Dutch Defense',
    moves: ['d4', 'f5'],
    games: 89000,
    whiteWinPct: 42,
    drawPct: 28,
    blackWinPct: 30,
    avgRating: 2290,
    description: 'Unbalanced fight for e4 and kingside attacking prospects right from move one.',
    recommendedFor: 'Black',
  },
];

function computeFenFromMoves(moves: string[]): string {
  const c = new Chess();
  for (const m of moves) {
    c.move(m);
  }
  return c.fen();
}

export const OPENING_DATABASE: OpeningEntry[] = RAW_OPENINGS.map((o) => ({
  ...o,
  fen: computeFenFromMoves(o.moves),
}));

// Fast lookup map normalized by piece placement + turn + castling
function fenKey(fen: string): string {
  return fen.split(' ').slice(0, 3).join(' ');
}

const FEN_TO_OPENING = new Map<string, OpeningEntry>();
for (const entry of OPENING_DATABASE) {
  FEN_TO_OPENING.set(fenKey(entry.fen), entry);
}

export function detectOpeningFromMoves(sanMoves: string[]): OpeningEntry | null {
  if (sanMoves.length === 0) return null;
  const chess = new Chess();
  let matched: OpeningEntry | null = null;
  for (const san of sanMoves.slice(0, 20)) {
    try {
      chess.move(san);
      const found = FEN_TO_OPENING.get(fenKey(chess.fen()));
      if (found) matched = found;
    } catch {
      break;
    }
  }
  return matched;
}

export function getOpeningByFen(fen: string): OpeningEntry | null {
  return FEN_TO_OPENING.get(fenKey(fen)) || null;
}

export function getContinuationsForFen(
  fen: string,
): { san: string; nextFen: string; games: number; whiteWinPct: number; drawPct: number; blackWinPct: number; openingName?: string }[] {
  const chess = new Chess(fen);
  const normalizedTarget = fenKey(fen);

  const candidates = new Map<
    string,
    { san: string; nextFen: string; games: number; whiteWinPct: number; drawPct: number; blackWinPct: number; openingName?: string }
  >();

  for (const entry of OPENING_DATABASE) {
    const walker = new Chess();
    for (let i = 0; i < entry.moves.length; i++) {
      if (fenKey(walker.fen()) === normalizedTarget) {
        const nextSan = entry.moves[i];
        try {
          const clone = new Chess(fen);
          clone.move(nextSan);
          const existing = candidates.get(nextSan);
          if (!existing || entry.games > existing.games) {
            candidates.set(nextSan, {
              san: nextSan,
              nextFen: clone.fen(),
              games: (existing?.games || 0) + entry.games,
              whiteWinPct: entry.whiteWinPct,
              drawPct: entry.drawPct,
              blackWinPct: entry.blackWinPct,
              openingName: entry.variation ? `${entry.name}: ${entry.variation}` : entry.name,
            });
          }
        } catch {
          // ignore invalid transposition
        }
      }
      try {
        walker.move(entry.moves[i]);
      } catch {
        break;
      }
    }
  }

  // If no exact book child matched, surface top legal moves with balanced baseline stats
  if (candidates.size === 0) {
    const legal = chess.moves({ verbose: false }).slice(0, 6);
    for (let i = 0; i < legal.length; i++) {
      const clone = new Chess(fen);
      clone.move(legal[i]);
      candidates.set(legal[i], {
        san: legal[i],
        nextFen: clone.fen(),
        games: Math.max(120, 2400 - i * 350),
        whiteWinPct: 38,
        drawPct: 32,
        blackWinPct: 30,
      });
    }
  }

  return Array.from(candidates.values()).sort((a, b) => b.games - a.games);
}
