import type { ChessVariant, TimeControlConfig } from '../chess/types';

export interface OnlinePlayerSummary {
  playerId: string;
  name: string;
  rating: number;
  avatar: string;
  inRoom: boolean;
}

export interface OnlineRoomSummary {
  roomId: string;
  variant: ChessVariant;
  timeControl: TimeControlConfig;
  status: 'waiting' | 'playing' | 'finished';
  whiteName: string | null;
  whiteRating: number | null;
  blackName: string | null;
  blackRating: number | null;
  spectatorCount: number;
}

export interface OnlineChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  type: 'chat' | 'emoji' | 'system';
  timestamp: number;
}

export interface OnlineRoomState {
  roomId: string;
  isPublic: boolean;
  variant: ChessVariant;
  timeControl: TimeControlConfig;
  rated: boolean;
  status: 'waiting' | 'playing' | 'finished';
  white: {
    playerId: string;
    name: string;
    rating: number;
    avatar: string;
    connected: boolean;
    disconnectedAt: number | null;
  } | null;
  black: {
    playerId: string;
    name: string;
    rating: number;
    avatar: string;
    connected: boolean;
    disconnectedAt: number | null;
  } | null;
  spectatorCount: number;
  fen: string;
  initialFen: string;
  moves: string[];
  uciMoves: string[];
  whiteMs: number;
  blackMs: number;
  turn: 'w' | 'b';
  drawOfferBy: 'w' | 'b' | null;
  rematchCount: number;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  termination: string;
  chat: OnlineChatMessage[];
  serverTime: number;
}

export type ServerEvent =
  | { type: 'connected'; playerId: string }
  | { type: 'lobby_update'; rooms: OnlineRoomSummary[]; onlinePlayers: OnlinePlayerSummary[]; queueSize: number }
  | { type: 'room_joined'; room: OnlineRoomState; role: 'w' | 'b' | 'spectator' }
  | { type: 'room_state'; room: OnlineRoomState }
  | { type: 'queue_status'; queued: boolean }
  | { type: 'move_rejected'; roomId: string; fen: string }
  | { type: 'error'; message: string };

class MultiplayerSocketClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<(ev: ServerEvent) => void>();
  private connectionListeners = new Set<(connected: boolean) => void>();
  private reconnectTimer: number | null = null;
  private identity: { playerId: string; name: string; rating: number; avatar: string } | null = null;
  public isConnected = false;

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      this.isConnected = true;
      this.connectionListeners.forEach((cb) => cb(true));
      if (this.identity) {
        this.send({ type: 'identify', ...this.identity });
      }
      this.send({ type: 'get_lobby' });
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data)) as ServerEvent;
        this.listeners.forEach((cb) => cb(data));
      } catch {
        // ignore malformed packet
      }
    };

    socket.onclose = () => {
      this.isConnected = false;
      this.connectionListeners.forEach((cb) => cb(false));
      if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = window.setTimeout(() => this.connect(), 2000);
    };
  }

  identify(identity: { playerId: string; name: string; rating: number; avatar: string }) {
    this.identity = identity;
    this.send({ type: 'identify', ...identity });
  }

  send(payload: Record<string, unknown>) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    }
  }

  onEvent(cb: (ev: ServerEvent) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  onConnectionChange(cb: (connected: boolean) => void): () => void {
    this.connectionListeners.add(cb);
    cb(this.isConnected);
    return () => this.connectionListeners.delete(cb);
  }
}

export const multiplayerClient = new MultiplayerSocketClient();
