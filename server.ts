import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { Chess } from 'chess.js';
import { parseFen, makeFen } from 'chessops/fen';
import { parseUci, makeUci } from 'chessops/util';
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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type VariantKey =
  | 'standard'
  | 'chess960'
  | 'kingofthehill'
  | 'threecheck'
  | 'atomic'
  | 'crazyhouse'
  | 'horde'
  | 'antichess';

interface TimeControlPayload {
  label: string;
  baseSeconds: number;
  incrementSeconds: number;
  delayType: 'none' | 'fischer' | 'bronstein' | 'simple';
  delaySeconds: number;
  unlimited: boolean;
}

interface RoomPlayer {
  playerId: string;
  name: string;
  rating: number;
  avatar: string;
  connected: boolean;
  disconnectedAt: number | null;
}

interface ChatItem {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  type: 'chat' | 'emoji' | 'system';
  timestamp: number;
}

interface OnlineRoom {
  roomId: string;
  isPublic: boolean;
  variant: VariantKey;
  timeControl: TimeControlPayload;
  rated: boolean;
  status: 'waiting' | 'playing' | 'finished';
  white: RoomPlayer | null;
  black: RoomPlayer | null;
  spectatorIds: Set<string>;
  fen: string;
  initialFen: string;
  moves: string[];
  uciMoves: string[];
  whiteMs: number;
  blackMs: number;
  turn: 'w' | 'b';
  lastTickAt: number;
  turnStartMs: number;
  drawOfferBy: 'w' | 'b' | null;
  rematchVotes: Set<string>;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  termination: string;
  chat: ChatItem[];
  createdAt: number;
}

interface ConnectedClient {
  ws: WebSocket;
  playerId: string;
  name: string;
  rating: number;
  avatar: string;
  roomId: string | null;
}

interface QueueEntry {
  playerId: string;
  name: string;
  rating: number;
  avatar: string;
  timeControl: TimeControlPayload;
  variant: VariantKey;
  joinedAt: number;
}

const rooms = new Map<string, OnlineRoom>();
const clients = new Map<WebSocket, ConnectedClient>();
const matchmakingQueue: QueueEntry[] = [];

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function getChess960Fen(): string {
  const backRank = new Array<string>(8).fill('');
  const darkSquares = [0, 2, 4, 6];
  const lightSquares = [1, 3, 5, 7];
  const b1 = darkSquares[Math.floor(Math.random() * 4)];
  const b2 = lightSquares[Math.floor(Math.random() * 4)];
  backRank[b1] = 'B';
  backRank[b2] = 'B';

  const emptyAfterB = () => backRank.map((p, i) => (p === '' ? i : -1)).filter((i) => i >= 0);
  const qIdx = emptyAfterB()[Math.floor(Math.random() * 6)];
  backRank[qIdx] = 'Q';

  const n1Idx = emptyAfterB()[Math.floor(Math.random() * 5)];
  backRank[n1Idx] = 'N';
  const n2Idx = emptyAfterB()[Math.floor(Math.random() * 4)];
  backRank[n2Idx] = 'N';

  const remaining = emptyAfterB();
  backRank[remaining[0]] = 'R';
  backRank[remaining[1]] = 'K';
  backRank[remaining[2]] = 'R';

  const whiteRank = backRank.join('');
  const blackRank = whiteRank.toLowerCase();
  return `${blackRank}/pppppppp/8/8/8/8/PPPPPPPP/${whiteRank} w KQkq - 0 1`;
}

function getInitialFenForVariant(variant: VariantKey): string {
  if (variant === 'chess960') {
    return getChess960Fen();
  }
  if (variant === 'horde') {
    return makeFen(Horde.default().toSetup());
  }
  return 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
}

function createOpsPosition(variant: VariantKey, fen: string): Position | null {
  const setupRes = parseFen(fen);
  if (setupRes.isErr) return null;
  const setup = setupRes.value;
  const rulesMap: Record<VariantKey, () => Position> = {
    standard: () => OpsChess.fromSetup(setup).unwrap(),
    chess960: () => OpsChess.fromSetup(setup).unwrap(),
    crazyhouse: () => Crazyhouse.fromSetup(setup).unwrap(),
    atomic: () => Atomic.fromSetup(setup).unwrap(),
    antichess: () => Antichess.fromSetup(setup).unwrap(),
    kingofthehill: () => KingOfTheHill.fromSetup(setup).unwrap(),
    threecheck: () => ThreeCheck.fromSetup(setup).unwrap(),
    horde: () => Horde.fromSetup(setup).unwrap(),
  };
  try {
    return rulesMap[variant]();
  } catch {
    return null;
  }
}

function applyServerMove(
  room: OnlineRoom,
  uci: string,
): { ok: boolean; san?: string; fen?: string; result?: '1-0' | '0-1' | '1/2-1/2'; termination?: string } {
  if (room.variant === 'standard') {
    try {
      const chess = new Chess(room.fen);
      const from = uci.slice(0, 2);
      const to = uci.slice(2, 4);
      const promotion = uci.length > 4 ? uci[4] : undefined;
      const move = chess.move({ from, to, promotion });
      if (!move) return { ok: false };

      let result: '1-0' | '0-1' | '1/2-1/2' | undefined;
      let termination: string | undefined;
      if (chess.isCheckmate()) {
        result = chess.turn() === 'w' ? '0-1' : '1-0';
        termination = 'Checkmate';
      } else if (chess.isStalemate()) {
        result = '1/2-1/2';
        termination = 'Stalemate';
      } else if (chess.isInsufficientMaterial()) {
        result = '1/2-1/2';
        termination = 'Insufficient material';
      } else if (chess.isThreefoldRepetition()) {
        result = '1/2-1/2';
        termination = 'Threefold repetition';
      } else if (chess.isDraw()) {
        result = '1/2-1/2';
        termination = '50-move rule draw';
      }

      return { ok: true, san: move.san, fen: chess.fen(), result, termination };
    } catch {
      return { ok: false };
    }
  }

  const pos = createOpsPosition(room.variant, room.fen);
  if (!pos) return { ok: false };
  const parsed = parseUci(uci);
  if (!parsed || !pos.isLegal(parsed)) return { ok: false };

  const san = makeSan(pos, parsed);
  pos.play(parsed);
  const nextFen = makeFen(pos.toSetup());

  let result: '1-0' | '0-1' | '1/2-1/2' | undefined;
  let termination: string | undefined;

  if (pos.isEnd()) {
    const outcome = pos.outcome();
    if (outcome?.winner === 'white') {
      result = '1-0';
      termination = pos.isVariantEnd() ? 'Variant victory' : 'Checkmate';
    } else if (outcome?.winner === 'black') {
      result = '0-1';
      termination = pos.isVariantEnd() ? 'Variant victory' : 'Checkmate';
    } else {
      result = '1/2-1/2';
      termination = pos.isStalemate() ? 'Stalemate' : 'Draw';
    }
  } else if (pos.isInsufficientMaterial()) {
    result = '1/2-1/2';
    termination = 'Insufficient material';
  }

  return { ok: true, san, fen: nextFen, result, termination };
}

function serializeRoom(room: OnlineRoom) {
  return {
    roomId: room.roomId,
    isPublic: room.isPublic,
    variant: room.variant,
    timeControl: room.timeControl,
    rated: room.rated,
    status: room.status,
    white: room.white,
    black: room.black,
    spectatorCount: room.spectatorIds.size,
    fen: room.fen,
    initialFen: room.initialFen,
    moves: room.moves,
    uciMoves: room.uciMoves,
    whiteMs: Math.max(0, Math.round(room.whiteMs)),
    blackMs: Math.max(0, Math.round(room.blackMs)),
    turn: room.turn,
    drawOfferBy: room.drawOfferBy,
    rematchCount: room.rematchVotes.size,
    result: room.result,
    termination: room.termination,
    chat: room.chat.slice(-60),
    serverTime: Date.now(),
  };
}

function sendToClient(ws: WebSocket, payload: unknown) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(room: OnlineRoom) {
  const snapshot = serializeRoom(room);
  for (const client of clients.values()) {
    if (client.roomId === room.roomId) {
      sendToClient(client.ws, { type: 'room_state', room: snapshot });
    }
  }
}

function broadcastLobby() {
  const publicRooms = Array.from(rooms.values())
    .filter((r) => r.isPublic && r.status !== 'finished')
    .map((r) => ({
      roomId: r.roomId,
      variant: r.variant,
      timeControl: r.timeControl,
      status: r.status,
      whiteName: r.white?.name ?? null,
      whiteRating: r.white?.rating ?? null,
      blackName: r.black?.name ?? null,
      blackRating: r.black?.rating ?? null,
      spectatorCount: r.spectatorIds.size,
    }));

  const onlinePlayers = Array.from(clients.values()).map((c) => ({
    playerId: c.playerId,
    name: c.name,
    rating: c.rating,
    avatar: c.avatar,
    inRoom: Boolean(c.roomId),
  }));

  for (const client of clients.values()) {
    sendToClient(client.ws, {
      type: 'lobby_update',
      rooms: publicRooms,
      onlinePlayers,
      queueSize: matchmakingQueue.length,
    });
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'SB Chess Server',
      activeRooms: rooms.size,
      connectedPlayers: clients.size,
    });
  });

  // Ensure .wasm files in public/stockfish get proper MIME type
  app.use('/stockfish', express.static(path.join(__dirname, 'public', 'stockfish'), {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('.wasm')) {
        res.setHeader('Content-Type', 'application/wasm');
      }
    },
  }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  // Server-authoritative chess clock ticker (250ms cadence)
  setInterval(() => {
    const now = Date.now();
    for (const room of rooms.values()) {
      if (room.status !== 'playing' || room.timeControl.unlimited) continue;
      const elapsed = now - room.lastTickAt;
      room.lastTickAt = now;
      if (elapsed <= 0) continue;

      if (room.turn === 'w') {
        room.whiteMs = Math.max(0, room.whiteMs - elapsed);
        if (room.whiteMs <= 0) {
          room.status = 'finished';
          room.result = '0-1';
          room.termination = 'White ran out of time';
          room.chat.push({
            id: `sys-${now}`,
            senderId: 'system',
            senderName: 'SB Chess Arbiter',
            text: 'Time expired. Black wins on time.',
            type: 'system',
            timestamp: now,
          });
          broadcastRoom(room);
          broadcastLobby();
        }
      } else {
        room.blackMs = Math.max(0, room.blackMs - elapsed);
        if (room.blackMs <= 0) {
          room.status = 'finished';
          room.result = '1-0';
          room.termination = 'Black ran out of time';
          room.chat.push({
            id: `sys-${now}`,
            senderId: 'system',
            senderName: 'SB Chess Arbiter',
            text: 'Time expired. White wins on time.',
            type: 'system',
            timestamp: now,
          });
          broadcastRoom(room);
          broadcastLobby();
        }
      }
    }
  }, 250);

  wss.on('connection', (ws) => {
    const tempId = `guest_${Math.random().toString(36).slice(2, 10)}`;
    const clientInfo: ConnectedClient = {
      ws,
      playerId: tempId,
      name: 'Guest Player',
      rating: 1200,
      avatar: '',
      roomId: null,
    };
    clients.set(ws, clientInfo);
    sendToClient(ws, { type: 'connected', playerId: tempId });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');
      const client = clients.get(ws);
      if (!client) return;

      if (type === 'identify') {
        client.playerId = String(msg.playerId || client.playerId).slice(0, 128);
        client.name = String(msg.name || 'Player').slice(0, 40);
        client.rating = Number(msg.rating) || 1200;
        client.avatar = String(msg.avatar || '').slice(0, 300);
        broadcastLobby();
        return;
      }

      if (type === 'get_lobby') {
        broadcastLobby();
        return;
      }

      if (type === 'create_room') {
        const variant = (msg.variant as VariantKey) || 'standard';
        const timeControl = msg.timeControl as TimeControlPayload;
        const isPublic = Boolean(msg.isPublic);
        const rated = Boolean(msg.rated);
        const preferredColor = String(msg.color || 'white');

        const roomId = generateRoomCode();
        const initialFen = getInitialFenForVariant(variant);
        const baseMs = (timeControl?.unlimited ? 0 : (timeControl?.baseSeconds || 300)) * 1000;

        const creator: RoomPlayer = {
          playerId: client.playerId,
          name: client.name,
          rating: client.rating,
          avatar: client.avatar,
          connected: true,
          disconnectedAt: null,
        };

        const assignWhite = preferredColor === 'random' ? Math.random() > 0.5 : preferredColor !== 'black';

        const room: OnlineRoom = {
          roomId,
          isPublic,
          variant,
          timeControl,
          rated,
          status: 'waiting',
          white: assignWhite ? creator : null,
          black: assignWhite ? null : creator,
          spectatorIds: new Set(),
          fen: initialFen,
          initialFen,
          moves: [],
          uciMoves: [],
          whiteMs: baseMs,
          blackMs: baseMs,
          turn: 'w',
          lastTickAt: Date.now(),
          turnStartMs: baseMs,
          drawOfferBy: null,
          rematchVotes: new Set(),
          result: '*',
          termination: '',
          chat: [
            {
              id: `sys-${Date.now()}`,
              senderId: 'system',
              senderName: 'SB Chess',
              text: `Room ${roomId} created. Share the code to invite an opponent.`,
              type: 'system',
              timestamp: Date.now(),
            },
          ],
          createdAt: Date.now(),
        };

        rooms.set(roomId, room);
        client.roomId = roomId;
        sendToClient(ws, { type: 'room_joined', room: serializeRoom(room), role: assignWhite ? 'w' : 'b' });
        broadcastLobby();
        return;
      }

      if (type === 'join_room') {
        const roomId = String(msg.roomId || '').toUpperCase().trim();
        const asSpectator = Boolean(msg.spectator);
        const room = rooms.get(roomId);
        if (!room) {
          sendToClient(ws, { type: 'error', message: `Room ${roomId} not found.` });
          return;
        }

        client.roomId = roomId;

        // Reconnect existing player
        if (room.white?.playerId === client.playerId) {
          room.white.connected = true;
          room.white.disconnectedAt = null;
          sendToClient(ws, { type: 'room_joined', room: serializeRoom(room), role: 'w' });
          broadcastRoom(room);
          return;
        }
        if (room.black?.playerId === client.playerId) {
          room.black.connected = true;
          room.black.disconnectedAt = null;
          sendToClient(ws, { type: 'room_joined', room: serializeRoom(room), role: 'b' });
          broadcastRoom(room);
          return;
        }

        if (!asSpectator && room.status === 'waiting') {
          const joiner: RoomPlayer = {
            playerId: client.playerId,
            name: client.name,
            rating: client.rating,
            avatar: client.avatar,
            connected: true,
            disconnectedAt: null,
          };
          let role: 'w' | 'b' = 'b';
          if (!room.white) {
            room.white = joiner;
            role = 'w';
          } else if (!room.black) {
            room.black = joiner;
            role = 'b';
          } else {
            room.spectatorIds.add(client.playerId);
            sendToClient(ws, { type: 'room_joined', room: serializeRoom(room), role: 'spectator' });
            broadcastRoom(room);
            return;
          }

          room.status = 'playing';
          room.lastTickAt = Date.now();
          room.turnStartMs = room.whiteMs;
          room.chat.push({
            id: `sys-${Date.now()}`,
            senderId: 'system',
            senderName: 'SB Chess',
            text: `${client.name} joined the match. Good luck!`,
            type: 'system',
            timestamp: Date.now(),
          });
          sendToClient(ws, { type: 'room_joined', room: serializeRoom(room), role });
          broadcastRoom(room);
          broadcastLobby();
          return;
        }

        room.spectatorIds.add(client.playerId);
        sendToClient(ws, { type: 'room_joined', room: serializeRoom(room), role: 'spectator' });
        broadcastRoom(room);
        return;
      }

      if (type === 'leave_room') {
        if (client.roomId) {
          const room = rooms.get(client.roomId);
          if (room) {
            room.spectatorIds.delete(client.playerId);
            if (room.white?.playerId === client.playerId) room.white.connected = false;
            if (room.black?.playerId === client.playerId) room.black.connected = false;
            broadcastRoom(room);
          }
          client.roomId = null;
          broadcastLobby();
        }
        return;
      }

      if (type === 'join_queue') {
        const timeControl = msg.timeControl as TimeControlPayload;
        const variant = (msg.variant as VariantKey) || 'standard';

        // Remove existing entry for this player
        const existingIdx = matchmakingQueue.findIndex((q) => q.playerId === client.playerId);
        if (existingIdx >= 0) matchmakingQueue.splice(existingIdx, 1);

        // Find compatible opponent in queue
        const matchIdx = matchmakingQueue.findIndex(
          (q) =>
            q.playerId !== client.playerId &&
            q.variant === variant &&
            q.timeControl.baseSeconds === timeControl.baseSeconds &&
            q.timeControl.incrementSeconds === timeControl.incrementSeconds,
        );

        if (matchIdx >= 0) {
          const opponent = matchmakingQueue.splice(matchIdx, 1)[0];
          const oppClient = Array.from(clients.values()).find((c) => c.playerId === opponent.playerId);
          if (!oppClient) {
            // Re-queue current client if opponent vanished
            matchmakingQueue.push({
              playerId: client.playerId,
              name: client.name,
              rating: client.rating,
              avatar: client.avatar,
              timeControl,
              variant,
              joinedAt: Date.now(),
            });
            sendToClient(ws, { type: 'queue_status', queued: true });
            return;
          }

          const roomId = generateRoomCode();
          const initialFen = getInitialFenForVariant(variant);
          const baseMs = (timeControl.unlimited ? 0 : timeControl.baseSeconds) * 1000;
          const clientIsWhite = Math.random() > 0.5;

          const p1: RoomPlayer = {
            playerId: client.playerId,
            name: client.name,
            rating: client.rating,
            avatar: client.avatar,
            connected: true,
            disconnectedAt: null,
          };
          const p2: RoomPlayer = {
            playerId: oppClient.playerId,
            name: oppClient.name,
            rating: oppClient.rating,
            avatar: oppClient.avatar,
            connected: true,
            disconnectedAt: null,
          };

          const room: OnlineRoom = {
            roomId,
            isPublic: true,
            variant,
            timeControl,
            rated: true,
            status: 'playing',
            white: clientIsWhite ? p1 : p2,
            black: clientIsWhite ? p2 : p1,
            spectatorIds: new Set(),
            fen: initialFen,
            initialFen,
            moves: [],
            uciMoves: [],
            whiteMs: baseMs,
            blackMs: baseMs,
            turn: 'w',
            lastTickAt: Date.now(),
            turnStartMs: baseMs,
            drawOfferBy: null,
            rematchVotes: new Set(),
            result: '*',
            termination: '',
            chat: [
              {
                id: `sys-${Date.now()}`,
                senderId: 'system',
                senderName: 'SB Chess Matchmaker',
                text: 'Match found! Have a great game.',
                type: 'system',
                timestamp: Date.now(),
              },
            ],
            createdAt: Date.now(),
          };

          rooms.set(roomId, room);
          client.roomId = roomId;
          oppClient.roomId = roomId;
          sendToClient(client.ws, {
            type: 'room_joined',
            room: serializeRoom(room),
            role: clientIsWhite ? 'w' : 'b',
          });
          sendToClient(oppClient.ws, {
            type: 'room_joined',
            room: serializeRoom(room),
            role: clientIsWhite ? 'b' : 'w',
          });
          broadcastLobby();
        } else {
          matchmakingQueue.push({
            playerId: client.playerId,
            name: client.name,
            rating: client.rating,
            avatar: client.avatar,
            timeControl,
            variant,
            joinedAt: Date.now(),
          });
          sendToClient(ws, { type: 'queue_status', queued: true });
          broadcastLobby();
        }
        return;
      }

      if (type === 'leave_queue') {
        const idx = matchmakingQueue.findIndex((q) => q.playerId === client.playerId);
        if (idx >= 0) matchmakingQueue.splice(idx, 1);
        sendToClient(ws, { type: 'queue_status', queued: false });
        broadcastLobby();
        return;
      }

      if (type === 'make_move') {
        const roomId = String(msg.roomId || client.roomId || '');
        const room = rooms.get(roomId);
        if (!room || room.status !== 'playing') return;

        const isWhite = room.white?.playerId === client.playerId;
        const isBlack = room.black?.playerId === client.playerId;
        if ((room.turn === 'w' && !isWhite) || (room.turn === 'b' && !isBlack)) return;

        const now = Date.now();
        if (!room.timeControl.unlimited) {
          const elapsed = now - room.lastTickAt;
          if (room.turn === 'w') {
            room.whiteMs = Math.max(0, room.whiteMs - elapsed);
            if (room.whiteMs <= 0) {
              room.status = 'finished';
              room.result = '0-1';
              room.termination = 'White ran out of time';
              broadcastRoom(room);
              return;
            }
          } else {
            room.blackMs = Math.max(0, room.blackMs - elapsed);
            if (room.blackMs <= 0) {
              room.status = 'finished';
              room.result = '1-0';
              room.termination = 'Black ran out of time';
              broadcastRoom(room);
              return;
            }
          }
        }

        const uci = String(msg.uci || '');
        const applied = applyServerMove(room, uci);
        if (!applied.ok || !applied.fen || !applied.san) {
          sendToClient(ws, { type: 'move_rejected', roomId, fen: room.fen });
          return;
        }

        // Apply increment / Bronstein delay after legal move
        if (!room.timeControl.unlimited) {
          const incMs = (room.timeControl.incrementSeconds || 0) * 1000;
          const delayMs = (room.timeControl.delaySeconds || 0) * 1000;
          if (room.turn === 'w') {
            if (room.timeControl.delayType === 'bronstein') {
              const spent = Math.max(0, room.turnStartMs - room.whiteMs);
              room.whiteMs += Math.min(spent, delayMs);
            } else if (incMs > 0) {
              room.whiteMs += incMs;
            }
          } else {
            if (room.timeControl.delayType === 'bronstein') {
              const spent = Math.max(0, room.turnStartMs - room.blackMs);
              room.blackMs += Math.min(spent, delayMs);
            } else if (incMs > 0) {
              room.blackMs += incMs;
            }
          }
        }

        room.fen = applied.fen;
        room.moves.push(applied.san);
        room.uciMoves.push(uci);
        room.turn = room.turn === 'w' ? 'b' : 'w';
        room.lastTickAt = now;
        room.turnStartMs = room.turn === 'w' ? room.whiteMs : room.blackMs;
        room.drawOfferBy = null;

        if (applied.result) {
          room.status = 'finished';
          room.result = applied.result;
          room.termination = applied.termination || 'Game over';
          room.chat.push({
            id: `sys-${now}`,
            senderId: 'system',
            senderName: 'SB Chess',
            text: `${room.termination} (${room.result}).`,
            type: 'system',
            timestamp: now,
          });
          broadcastLobby();
        }

        broadcastRoom(room);
        return;
      }

      if (type === 'resign') {
        const room = rooms.get(String(msg.roomId || client.roomId || ''));
        if (!room || room.status !== 'playing') return;
        const isWhite = room.white?.playerId === client.playerId;
        const isBlack = room.black?.playerId === client.playerId;
        if (!isWhite && !isBlack) return;
        room.status = 'finished';
        room.result = isWhite ? '0-1' : '1-0';
        room.termination = `${isWhite ? 'White' : 'Black'} resigned`;
        room.chat.push({
          id: `sys-${Date.now()}`,
          senderId: 'system',
          senderName: 'SB Chess',
          text: `${room.termination}.`,
          type: 'system',
          timestamp: Date.now(),
        });
        broadcastRoom(room);
        broadcastLobby();
        return;
      }

      if (type === 'offer_draw') {
        const room = rooms.get(String(msg.roomId || client.roomId || ''));
        if (!room || room.status !== 'playing') return;
        const color = room.white?.playerId === client.playerId ? 'w' : room.black?.playerId === client.playerId ? 'b' : null;
        if (!color) return;
        room.drawOfferBy = color;
        room.chat.push({
          id: `sys-${Date.now()}`,
          senderId: 'system',
          senderName: 'SB Chess',
          text: `${client.name} offered a draw.`,
          type: 'system',
          timestamp: Date.now(),
        });
        broadcastRoom(room);
        return;
      }

      if (type === 'respond_draw') {
        const room = rooms.get(String(msg.roomId || client.roomId || ''));
        if (!room || room.status !== 'playing' || !room.drawOfferBy) return;
        const color = room.white?.playerId === client.playerId ? 'w' : room.black?.playerId === client.playerId ? 'b' : null;
        if (!color || color === room.drawOfferBy) return;
        if (msg.accept) {
          room.status = 'finished';
          room.result = '1/2-1/2';
          room.termination = 'Draw by agreement';
          room.chat.push({
            id: `sys-${Date.now()}`,
            senderId: 'system',
            senderName: 'SB Chess',
            text: 'Draw agreed.',
            type: 'system',
            timestamp: Date.now(),
          });
          broadcastLobby();
        } else {
          room.drawOfferBy = null;
        }
        broadcastRoom(room);
        return;
      }

      if (type === 'request_rematch') {
        const room = rooms.get(String(msg.roomId || client.roomId || ''));
        if (!room || room.status !== 'finished') return;
        if (room.white?.playerId !== client.playerId && room.black?.playerId !== client.playerId) return;
        room.rematchVotes.add(client.playerId);
        if (room.rematchVotes.size >= 2 && room.white && room.black) {
          const prevWhite = room.white;
          room.white = room.black;
          room.black = prevWhite;
          const initialFen = getInitialFenForVariant(room.variant);
          const baseMs = (room.timeControl.unlimited ? 0 : room.timeControl.baseSeconds) * 1000;
          room.fen = initialFen;
          room.initialFen = initialFen;
          room.moves = [];
          room.uciMoves = [];
          room.whiteMs = baseMs;
          room.blackMs = baseMs;
          room.turn = 'w';
          room.lastTickAt = Date.now();
          room.turnStartMs = baseMs;
          room.drawOfferBy = null;
          room.rematchVotes.clear();
          room.result = '*';
          room.termination = '';
          room.status = 'playing';
          room.chat.push({
            id: `sys-${Date.now()}`,
            senderId: 'system',
            senderName: 'SB Chess',
            text: 'Rematch started with colors swapped!',
            type: 'system',
            timestamp: Date.now(),
          });
        }
        broadcastRoom(room);
        return;
      }

      if (type === 'send_chat') {
        const room = rooms.get(String(msg.roomId || client.roomId || ''));
        if (!room) return;
        const text = String(msg.text || '').trim().slice(0, 300);
        if (!text) return;
        const chatType = msg.emoji ? 'emoji' : 'chat';
        room.chat.push({
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: client.playerId,
          senderName: client.name,
          text,
          type: chatType,
          timestamp: Date.now(),
        });
        if (room.chat.length > 100) room.chat = room.chat.slice(-100);
        broadcastRoom(room);
      }
    });

    ws.on('close', () => {
      const client = clients.get(ws);
      if (client) {
        const qIdx = matchmakingQueue.findIndex((q) => q.playerId === client.playerId);
        if (qIdx >= 0) matchmakingQueue.splice(qIdx, 1);

        if (client.roomId) {
          const room = rooms.get(client.roomId);
          if (room) {
            room.spectatorIds.delete(client.playerId);
            if (room.white?.playerId === client.playerId) {
              room.white.connected = false;
              room.white.disconnectedAt = Date.now();
            }
            if (room.black?.playerId === client.playerId) {
              room.black.connected = false;
              room.black.disconnectedAt = Date.now();
            }
            broadcastRoom(room);
          }
        }
      }
      clients.delete(ws);
      broadcastLobby();
    });
  });

  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist'));
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.join(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`SB Chess server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SB Chess server:', err);
  process.exit(1);
});
