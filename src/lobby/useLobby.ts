// SPDX-License-Identifier: GPL-3.0-or-later
// The lobby WebSocket: state from server messages, commands answered by ack or error.

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';

import { pageMetrics } from '../metrics';

import {
  type Command,
  type ErrorReply,
  initialLobby,
  leaveFinishedGame,
  type LobbyState,
  pendingLeave,
  reduceLobby,
  type ServerMessage,
} from './protocol';

export const CLOSE_SESSION_ENDED = 4401;
const RECONNECT_MIN_MS = 1000;
const RECONNECT_MAX_MS = 10000;
const LEAVE_RETRY_MS = 5000; // a refused rematch_leave (rate limit) is sent again

export class LobbyError extends Error {
  readonly code: string;
  readonly reason: string | undefined;
  readonly status: string | undefined;
  readonly retryAfter: number | undefined;

  constructor(reply: Pick<ErrorReply, 'code' | 'reason' | 'status' | 'retry_after'>) {
    super(`Lobby error ${reply.code}`);
    this.code = reply.code;
    this.reason = reply.reason;
    this.status = reply.status;
    this.retryAfter = reply.retry_after;
  }
}

interface Pending {
  resolve: () => void;
  reject: (error: LobbyError) => void;
}

type Action =
  | { type: 'message'; message: ServerMessage; at: number }
  | { type: 'reset' }
  | { type: 'game_gone' }
  | { type: 'game_left' };

function reducer(state: LobbyState, action: Action): LobbyState {
  switch (action.type) {
    case 'reset': // a new connection sends a fresh snapshot; the own state is kept by version
      return {
        ...initialLobby,
        me: state.me,
        game: state.game,
        leftGameId: state.leftGameId,
        rematchNotice: state.rematchNotice,
      };
    case 'game_gone': // dropped on the server
      return { ...state, game: null };
    case 'game_left':
      return leaveFinishedGame(state);
    case 'message':
      return reduceLobby(state, action.message, action.at);
  }
}

function socketUrl(): string {
  const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws';
  return `${scheme}://${window.location.host}/ws`;
}

export interface Lobby {
  state: LobbyState;
  connected: boolean;
  /** Resolves on ack, rejects with LobbyError on an error reply or a lost connection. */
  send: (command: Command) => Promise<void>;
  /** Back to the lobby from a finished game; also declines or withdraws a rematch request. */
  leaveGame: () => void;
}

/**
 * Keeps one connection while `participantId` is set; reconnects after drops.
 * `onSessionEnded` runs when the server closes with 4401 (logged out or blocked), or when a
 * connection failed to open and `sessionAlive` says the session is gone: the server refuses /ws
 * without a session at the handshake, which the browser reports as a plain drop.
 */
export function useLobby(
  participantId: string | null,
  onSessionEnded: () => void,
  sessionAlive: () => Promise<boolean>,
): Lobby {
  const [state, dispatch] = useReducer(reducer, initialLobby);
  const [connected, setConnected] = useState(false);
  const socket = useRef<WebSocket | null>(null);
  const pending = useRef(new Map<string, Pending>());
  const nextId = useRef(0);
  const [commandTiming] = useState(() => pageMetrics().commandTiming()); // NFR-24
  const sessionEnded = useRef(onSessionEnded);
  const checkSession = useRef(sessionAlive);

  useEffect(() => {
    sessionEnded.current = onSessionEnded;
    checkSession.current = sessionAlive;
  }, [onSessionEnded, sessionAlive]);

  useEffect(() => {
    if (!participantId) return;
    let stopped = false;
    let delay = RECONNECT_MIN_MS;
    let timer: number | undefined;

    const failPending = () => {
      commandTiming.dropped();
      for (const request of pending.current.values()) {
        request.reject(new LobbyError({ code: 'disconnected' }));
      }
      pending.current.clear();
    };

    const reconnect = () => {
      timer = window.setTimeout(open, delay);
      delay = Math.min(delay * 2, RECONNECT_MAX_MS);
    };

    const open = () => {
      const ws = new WebSocket(socketUrl());
      socket.current = ws;
      let opened = false;
      ws.onopen = () => {
        opened = true;
        delay = RECONNECT_MIN_MS;
        dispatch({ type: 'reset' });
        setConnected(true);
      };
      ws.onmessage = (event: MessageEvent<string>) => {
        const message = JSON.parse(event.data) as ServerMessage;
        if (message.type === 'ack' || message.type === 'error') {
          const id = message.request_id;
          const request = id ? pending.current.get(id) : undefined;
          if (id && request) {
            commandTiming.answered(id);
            pending.current.delete(id);
            if (message.type === 'ack') request.resolve();
            else request.reject(new LobbyError(message));
          }
          return;
        }
        dispatch({ type: 'message', message, at: performance.now() });
      };
      ws.onclose = (event) => {
        if (socket.current !== ws) return; // a replaced socket must not touch the live one
        socket.current = null;
        setConnected(false);
        failPending();
        if (stopped) return;
        if (event.code === CLOSE_SESSION_ENDED) {
          sessionEnded.current();
          return;
        }
        if (opened) {
          reconnect();
          return;
        }
        // Never opened: maybe refused for a lost session. Ask before trying again.
        void checkSession.current().then((alive) => {
          if (stopped) return;
          if (alive) reconnect();
          else sessionEnded.current();
        });
      };
    };

    open();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      const ws = socket.current;
      socket.current = null;
      if (ws) {
        // Detach first: in StrictMode the next effect opens a new socket before this one closes.
        ws.onopen = null;
        ws.onmessage = null;
        ws.onclose = null;
        ws.close();
      }
      setConnected(false);
      failPending();
    };
  }, [participantId, commandTiming]);

  // A missed list update: reconnect for a new snapshot (docs/api.md, lobby_update).
  useEffect(() => {
    if (state.needsResync) socket.current?.close();
  }, [state.needsResync]);

  const send = useCallback((command: Command) => {
    const ws = socket.current;
    if (!ws || ws.readyState !== WebSocket.OPEN) {
      return Promise.reject(new LobbyError({ code: 'disconnected' }));
    }
    nextId.current += 1;
    const request_id = String(nextId.current);
    return new Promise<void>((resolve, reject) => {
      pending.current.set(request_id, { resolve, reject });
      commandTiming.sent(request_id, command.type);
      ws.send(JSON.stringify({ ...command, request_id }));
    });
  }, [commandTiming]);

  // A missed game version, or a game left without a seen end: ask for its state.
  const syncGame = state.game?.needsSync ? state.game.gameId : null;
  useEffect(() => {
    if (!syncGame || !connected) return;
    send({ type: 'game_sync', game_id: syncGame }).catch((error: unknown) => {
      if (error instanceof LobbyError && error.code === 'game_not_found') dispatch({ type: 'game_gone' });
    });
  }, [syncGame, connected, send]);

  // Tell the server about a left game: now, after a reconnection or once its state comes.
  // Repeating the command is safe; it stops when the server has no such rematch any more.
  const leaving = pendingLeave(state);
  useEffect(() => {
    if (!leaving || !connected) return;
    const leave = () => {
      send({ type: 'rematch_leave', game_id: leaving }).catch(() => undefined);
    };
    leave();
    const timer = window.setInterval(leave, LEAVE_RETRY_MS);
    return () => window.clearInterval(timer);
  }, [leaving, connected, send]);

  const leaveGame = useCallback(() => dispatch({ type: 'game_left' }), []);

  return { state, connected, send, leaveGame };
}
