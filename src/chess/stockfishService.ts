import type { ChessVariant, EngineLine } from './types';
import { uciLineToSan } from './variantEngine';

interface PendingSearch {
  fen: string;
  variant: ChessVariant;
  turn: 'w' | 'b';
  onInfo?: (lines: EngineLine[]) => void;
  resolve: (result: { bestMove: string; lines: EngineLine[] }) => void;
  reject: (err: Error) => void;
}

export class StockfishUCIWorker {
  private worker: Worker | null = null;
  private ready = false;
  private initPromise: Promise<void> | null = null;
  private linesMap = new Map<number, EngineLine>();
  private currentSearch: PendingSearch | null = null;
  private commandQueue: (() => Promise<void>) | null = null;

  private ensureWorker(): Promise<void> {
    if (this.initPromise) return this.initPromise;

    this.initPromise = new Promise((resolve, reject) => {
      try {
        this.worker = new Worker('/stockfish/stockfish-19-lite-single.js');
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Failed to start Stockfish WASM worker'));
        return;
      }

      const timeout = window.setTimeout(() => {
        if (!this.ready) {
          reject(new Error('Stockfish UCI initialization timed out'));
        }
      }, 15000);

      this.worker.onmessage = (event: MessageEvent) => {
        const line = typeof event.data === 'string' ? event.data : String(event.data || '');
        if (!line) return;

        if (line === 'uciok') {
          this.worker?.postMessage('isready');
          return;
        }

        if (line === 'readyok') {
          if (!this.ready) {
            this.ready = true;
            window.clearTimeout(timeout);
            resolve();
          }
          return;
        }

        this.handleUciLine(line);
      };

      this.worker.onerror = (err) => {
        console.error('Stockfish Worker Error:', err);
        if (!this.ready) {
          window.clearTimeout(timeout);
          reject(new Error('Stockfish Worker failed to load'));
        }
      };

      this.worker.postMessage('uci');
    });

    return this.initPromise;
  }

  private handleUciLine(raw: string) {
    const active = this.currentSearch;
    if (!active) return;

    if (raw.startsWith('info ') && raw.includes(' pv ')) {
      const parsed = this.parseInfoLine(raw, active.fen, active.turn, active.variant);
      if (parsed) {
        this.linesMap.set(parsed.multipv, parsed);
        const sorted = Array.from(this.linesMap.values()).sort((a, b) => a.multipv - b.multipv);
        active.onInfo?.(sorted);
      }
      return;
    }

    if (raw.startsWith('bestmove ')) {
      const match = raw.match(/^bestmove\s+(\S+)/);
      const bestMove = match ? match[1] : '';
      const sorted = Array.from(this.linesMap.values()).sort((a, b) => a.multipv - b.multipv);
      const done = this.currentSearch;
      this.currentSearch = null;
      done?.resolve({ bestMove, lines: sorted });
    }
  }

  private parseInfoLine(
    raw: string,
    fen: string,
    turn: 'w' | 'b',
    variant: ChessVariant,
  ): EngineLine | null {
    const tokens = raw.split(/\s+/);
    let multipv = 1;
    let depth = 0;
    let seldepth = 0;
    let scoreCp = 0;
    let scoreMate: number | null = null;
    let nodes = 0;
    let nps = 0;
    let timeMs = 0;
    let pvIndex = -1;

    for (let i = 1; i < tokens.length; i++) {
      const t = tokens[i];
      if (t === 'depth' && tokens[i + 1]) depth = Number(tokens[++i]) || 0;
      else if (t === 'seldepth' && tokens[i + 1]) seldepth = Number(tokens[++i]) || 0;
      else if (t === 'multipv' && tokens[i + 1]) multipv = Number(tokens[++i]) || 1;
      else if (t === 'nodes' && tokens[i + 1]) nodes = Number(tokens[++i]) || 0;
      else if (t === 'nps' && tokens[i + 1]) nps = Number(tokens[++i]) || 0;
      else if (t === 'time' && tokens[i + 1]) timeMs = Number(tokens[++i]) || 0;
      else if (t === 'score' && tokens[i + 1]) {
        const kind = tokens[++i];
        const val = Number(tokens[++i]) || 0;
        // Convert UCI side-to-move score to White-perspective score
        const sign = turn === 'w' ? 1 : -1;
        if (kind === 'cp') {
          scoreCp = val * sign;
          scoreMate = null;
        } else if (kind === 'mate') {
          scoreMate = val * sign;
          scoreCp = scoreMate > 0 ? 100000 - Math.abs(scoreMate) * 100 : -100000 + Math.abs(scoreMate) * 100;
        }
      } else if (t === 'pv') {
        pvIndex = i + 1;
        break;
      }
    }

    if (pvIndex < 0 || pvIndex >= tokens.length) return null;
    const pvUci = tokens.slice(pvIndex, pvIndex + 10);
    const pvSan = uciLineToSan(fen, pvUci, variant);

    return {
      multipv,
      depth,
      seldepth,
      scoreCp,
      scoreMate,
      nodes,
      nps,
      timeMs,
      pvUci,
      pvSan,
    };
  }

  public stop() {
    if (this.worker && this.currentSearch) {
      this.worker.postMessage('stop');
    }
  }

  public async analyzePosition(options: {
    fen: string;
    variant?: ChessVariant;
    multiPv?: number;
    depth?: number;
    moveTimeMs?: number;
    infinite?: boolean;
    hashMb?: number;
    skillLevel?: number;
    limitElo?: number;
    onInfo?: (lines: EngineLine[]) => void;
  }): Promise<{ bestMove: string; lines: EngineLine[] }> {
    await this.ensureWorker();
    if (!this.worker) throw new Error('Stockfish worker unavailable');

    if (this.currentSearch) {
      this.stop();
      // Give UCI a tiny beat to emit bestmove for previous search
      await new Promise((r) => setTimeout(r, 35));
      if (this.currentSearch) {
        const prev = this.currentSearch;
        this.currentSearch = null;
        prev.resolve({ bestMove: '', lines: [] });
      }
    }

    const variant = options.variant || 'standard';
    const fenParts = options.fen.split(' ');
    const turn: 'w' | 'b' = fenParts[1] === 'b' ? 'b' : 'w';

    this.linesMap.clear();
    const multiPv = Math.max(1, Math.min(5, options.multiPv || 1));
    const hashMb = Math.max(16, Math.min(256, options.hashMb || 32));

    this.worker.postMessage(`setoption name Hash value ${hashMb}`);
    this.worker.postMessage(`setoption name MultiPV value ${multiPv}`);
    this.worker.postMessage(`setoption name UCI_Chess960 value ${variant === 'chess960' ? 'true' : 'false'}`);

    if (typeof options.skillLevel === 'number') {
      this.worker.postMessage(`setoption name Skill Level value ${Math.max(0, Math.min(20, Math.round(options.skillLevel)))}`);
    } else {
      this.worker.postMessage(`setoption name Skill Level value 20`);
    }

    if (typeof options.limitElo === 'number' && options.limitElo < 2850) {
      const clampedElo = Math.max(1320, Math.min(3190, Math.round(options.limitElo)));
      this.worker.postMessage(`setoption name UCI_LimitStrength value true`);
      this.worker.postMessage(`setoption name UCI_Elo value ${clampedElo}`);
    } else {
      this.worker.postMessage(`setoption name UCI_LimitStrength value false`);
    }

    this.worker.postMessage(`position fen ${options.fen}`);

    return new Promise((resolve, reject) => {
      this.currentSearch = {
        fen: options.fen,
        variant,
        turn,
        onInfo: options.onInfo,
        resolve,
        reject,
      };

      if (options.infinite) {
        this.worker?.postMessage('go infinite');
      } else if (options.moveTimeMs && options.moveTimeMs > 0) {
        if (options.depth && options.depth > 0) {
          this.worker?.postMessage(`go depth ${options.depth} movetime ${options.moveTimeMs}`);
        } else {
          this.worker?.postMessage(`go movetime ${options.moveTimeMs}`);
        }
      } else {
        this.worker?.postMessage(`go depth ${options.depth || 14}`);
      }
    });
  }

  public newGame() {
    this.stop();
    this.worker?.postMessage('ucinewgame');
  }

  public terminate() {
    this.stop();
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    this.initPromise = null;
  }
}

export const analysisEngine = new StockfishUCIWorker();
export const opponentEngine = new StockfishUCIWorker();
export const reviewEngine = new StockfishUCIWorker();
