export interface PvLine {
  multipv: number;
  depth: number;
  scoreCp: number | null;
  mateIn: number | null;
  pv: string[];
  firstMove: string;
}

export interface SearchResult {
  bestMove: string;
  lines: PvLine[];
}

export class StockfishClient {
  private worker: Worker;
  private readyPromise: Promise<void>;
  private pendingLineResolvers: ((line: string) => void)[] = [];
  private disposed = false;

  constructor() {
    this.worker = new Worker('/engine/stockfish.js');
    this.worker.onmessage = (event: MessageEvent) => {
      const text = typeof event.data === 'string' ? event.data : String(event.data ?? '');
      const lines = text.split(/\r?\n/);
      for (const raw of lines) {
        const line = raw.trim();
        if (!line) continue;
        for (const listener of [...this.pendingLineResolvers]) {
          listener(line);
        }
      }
    };

    this.readyPromise = this.initEngine();
  }

  private send(cmd: string): void {
    if (this.disposed) return;
    this.worker.postMessage(cmd);
  }

  private waitFor(predicate: (line: string) => boolean, timeoutMs = 15000): Promise<string> {
    return new Promise((resolve, reject) => {
      let timer: number | undefined;
      const listener = (line: string) => {
        if (predicate(line)) {
          cleanup();
          resolve(line);
        }
      };
      const cleanup = () => {
        if (timer !== undefined) window.clearTimeout(timer);
        this.pendingLineResolvers = this.pendingLineResolvers.filter((fn) => fn !== listener);
      };
      this.pendingLineResolvers.push(listener);
      timer = window.setTimeout(() => {
        cleanup();
        reject(new Error('Stockfish response timeout'));
      }, timeoutMs);
    });
  }

  private async initEngine(): Promise<void> {
    this.send('uci');
    await this.waitFor((line) => line === 'uciok', 45000);
    this.send('setoption name Hash value 32');
    this.send('isready');
    await this.waitFor((line) => line === 'readyok', 20000);
  }

  async ensureReady(): Promise<void> {
    await this.readyPromise;
  }

  async newGame(): Promise<void> {
    await this.ensureReady();
    this.send('ucinewgame');
    this.send('isready');
    await this.waitFor((line) => line === 'readyok', 10000);
  }

  async setOptions(options: {
    limitStrength?: boolean;
    uciElo?: number;
    multiPv?: number;
  }): Promise<void> {
    await this.ensureReady();
    if (options.limitStrength !== undefined) {
      this.send(`setoption name UCI_LimitStrength value ${options.limitStrength ? 'true' : 'false'}`);
    }
    if (options.uciElo !== undefined) {
      const clamped = Math.max(1320, Math.min(3190, Math.round(options.uciElo)));
      this.send(`setoption name UCI_Elo value ${clamped}`);
    }
    if (options.multiPv !== undefined) {
      this.send(`setoption name MultiPV value ${Math.max(1, Math.min(20, options.multiPv))}`);
    }
    this.send('isready');
    await this.waitFor((line) => line === 'readyok', 10000);
  }

  async searchPosition(
    fen: string,
    params: { depth?: number; movetimeMs?: number }
  ): Promise<SearchResult> {
    await this.ensureReady();

    const pvMap = new Map<number, PvLine>();
    const infoListener = (line: string) => {
      if (!line.startsWith('info ')) return;
      if (!line.includes(' pv ')) return;

      const depthMatch = line.match(/\bdepth (\d+)/);
      const multipvMatch = line.match(/\bmultipv (\d+)/);
      const cpMatch = line.match(/\bscore cp (-?\d+)/);
      const mateMatch = line.match(/\bscore mate (-?\d+)/);
      const pvMatch = line.match(/\bpv (.+)$/);
      if (!pvMatch) return;

      const pvMoves = pvMatch[1].trim().split(/\s+/).filter(Boolean);
      if (pvMoves.length === 0) return;

      const multipv = multipvMatch ? Number(multipvMatch[1]) : 1;
      const depth = depthMatch ? Number(depthMatch[1]) : 1;
      const scoreCp = cpMatch ? Number(cpMatch[1]) : null;
      const mateIn = mateMatch ? Number(mateMatch[1]) : null;

      const existing = pvMap.get(multipv);
      if (!existing || depth >= existing.depth) {
        pvMap.set(multipv, {
          multipv,
          depth,
          scoreCp,
          mateIn,
          pv: pvMoves,
          firstMove: pvMoves[0],
        });
      }
    };

    this.pendingLineResolvers.push(infoListener);
    try {
      this.send(`position fen ${fen}`);
      const parts = ['go'];
      if (params.depth) parts.push(`depth ${params.depth}`);
      if (params.movetimeMs) parts.push(`movetime ${params.movetimeMs}`);
      if (!params.depth && !params.movetimeMs) parts.push('depth 8');
      this.send(parts.join(' '));

      const bestLine = await this.waitFor((line) => line.startsWith('bestmove '), 20000);
      const bestMove = bestLine.split(/\s+/)[1] ?? '';
      const lines = [...pvMap.values()].sort((a, b) => a.multipv - b.multipv);
      return { bestMove, lines };
    } finally {
      this.pendingLineResolvers = this.pendingLineResolvers.filter((fn) => fn !== infoListener);
    }
  }

  terminate(): void {
    this.disposed = true;
    this.pendingLineResolvers = [];
    this.worker.terminate();
  }
}
