// SPDX-License-Identifier: GPL-3.0-or-later
// WebSocket /ws lobby messages (docs/api.md) and the client state built from them.

import type { Participant } from '../authApi';
import {
  fromStart,
  type GameCommand,
  type GameMessage,
  type GameStateMessage,
  type OnlineGame,
  reduceGame,
} from '../game/protocol';
import { modeOf, type TimeMode } from '../rules/profile';

export type CreatorColor = 'white' | 'black' | 'random';
/** Who may accept a game (open-games): everyone, guests included, or registered players. */
export type Access = 'all' | 'registered';
export type Status = 'idle' | 'offer' | 'in_game';

export const CREATOR_COLORS: readonly CreatorColor[] = ['white', 'black', 'random'];
export const ACCESSES: readonly Access[] = ['all', 'registered'];

export interface Member {
  kind: 'user' | 'guest' | 'bot';
  id: string;
  display_name: string;
}

export interface Offer {
  offer_id: string;
  creator: Member;
  control: string; // "5+10", "10" (clock); one off the list is an offer from before it
  color: CreatorColor;
  access: Access;
  created_at: string;
  expires_at: string;
}

export type RematchStatus = 'available' | 'requested' | 'received' | 'opponent_left';

/** The finished game the participant has not left (GS-14, GS-19). */
export interface Rematch {
  game_id: string;
  status: RematchStatus;
}

export interface ParticipantStateMessage {
  type: 'participant_state';
  version: number;
  participant: Participant;
  status: Status;
  offer: Offer | null; // the own waiting game
  game_id: string | null;
  rematch?: Rematch | null; // absent from a server before the rematch (rolling deploy)
}

/** A rematch request ended without a game (GS-17). */
export interface RematchClosed {
  type: 'rematch_closed';
  game_id: string;
  reason: 'declined' | 'withdrawn' | 'expired';
  own_request: boolean;
}

export interface GameStarted {
  type: 'game_started';
  game_id: string;
  version: number;
  color: 'white' | 'black';
  opponent: Member;
  control: string;
  clocks: { white: number; black: number };
  fen: string;
}

export interface LobbySnapshot {
  type: 'lobby_snapshot';
  version: number;
  offers: Offer[];
}

export interface LobbyUpdate {
  type: 'lobby_update';
  version: number;
  added?: Offer;
  removed?: string;
}

export interface Ack {
  type: 'ack';
  request_id: string | null;
}

export interface ErrorReply {
  type: 'error';
  request_id: string | null;
  code: string;
  reason?: string;
  status?: Status;
  retry_after?: number;
  current_version?: number;
}

export type ServerMessage =
  | ParticipantStateMessage
  | GameStarted
  | LobbySnapshot
  | LobbyUpdate
  | RematchClosed
  | Ack
  | ErrorReply
  | GameMessage;

export type Command =
  | { type: 'quick_play'; control: string }
  | { type: 'game_create'; control: string; color: CreatorColor; access: Access }
  | { type: 'game_cancel' }
  | { type: 'game_accept'; offer_id: string }
  | { type: 'bot_game_create'; control: string; color: CreatorColor }
  | { type: 'rematch_request'; game_id: string }
  | { type: 'rematch_leave'; game_id: string }
  | GameCommand;

export interface LobbyState {
  me: ParticipantStateMessage | null;
  listVersion: number | null; // null until the first snapshot
  offers: Offer[]; // visible waiting games without the own one (CG-07), oldest first
  game: OnlineGame | null; // the current game, kept after its end until dismissed
  needsResync: boolean; // an update was missed: reconnect for a new snapshot
  leftGameId: string | null; // finished game left on this page; its state is not shown again
  rematchNotice: RematchClosed['reason'] | null; // why the player is back in the lobby
}

export const initialLobby: LobbyState = {
  me: null,
  listVersion: null,
  offers: [],
  game: null,
  needsResync: false,
  leftGameId: null,
  rematchNotice: null,
};

/** `at` is the local receipt time (performance.now), for the game clocks. */
export function reduceLobby(state: LobbyState, message: ServerMessage, at = 0): LobbyState {
  switch (message.type) {
    case 'participant_state': {
      if (state.me && message.version < state.me.version) return state;
      return {
        ...state,
        me: message,
        game: rematchIsOver(state, message) ? null : gameAfterState(state.game, message),
        rematchNotice: message.status === 'idle' ? state.rematchNotice : null,
      };
    }
    case 'game_started':
      return { ...state, game: fromStart(message, at), rematchNotice: null };
    case 'rematch_closed':
      return { ...state, rematchNotice: noticeOf(message) };
    case 'game_state':
      if (isStale(state, message)) return state;
      return { ...state, game: reduceGame(state.game, message, at) };
    case 'lobby_snapshot':
      return { ...state, listVersion: message.version, offers: message.offers, needsResync: false };
    case 'lobby_update':
      return applyUpdate(state, message);
    case 'ack':
    case 'error':
      return state;
    default:
      return { ...state, game: reduceGame(state.game, message, at) };
  }
}

/** The page of a finished game closes with its rematch; before a new game it waits for the start. */
function rematchIsOver(state: LobbyState, next: ParticipantStateMessage): boolean {
  return rematchStatus(state) !== null && !next.rematch && next.status !== 'in_game';
}

/** A snapshot of a game left on this page, or of a finished one that came after a new game. */
function isStale(state: LobbyState, message: GameStateMessage): boolean {
  if (message.game_id === state.leftGameId) return true;
  const { me } = state;
  return message.result !== null && me?.status === 'in_game' && me.game_id !== message.game_id;
}

/** Nothing to explain to the one who declined or withdrew the request. */
function noticeOf({ reason, own_request }: RematchClosed): RematchClosed['reason'] | null {
  if (reason === 'declined') return own_request ? reason : null;
  if (reason === 'withdrawn') return own_request ? null : reason;
  return reason;
}

/** The rematch of the finished game on the page; null: only the way to the lobby is left. */
export function rematchStatus(state: LobbyState): RematchStatus | null {
  const rematch = state.me?.rematch;
  if (!state.game?.result || rematch?.game_id !== state.game.gameId) return null;
  return rematch.status;
}

/** Back to the lobby at once, even offline; `pendingLeave` is sent when possible. */
export function leaveFinishedGame(state: LobbyState): LobbyState {
  return { ...state, game: null, leftGameId: state.game?.gameId ?? state.leftGameId };
}

/** The game left on this page that the server still keeps open (GS-19, L-134). */
export function pendingLeave(state: LobbyState): string | null {
  return state.leftGameId !== null && state.me?.rematch?.game_id === state.leftGameId ? state.leftGameId : null;
}

/** The participant left a game whose end the page has not seen: ask for its final state. */
function gameAfterState(game: OnlineGame | null, me: ParticipantStateMessage): OnlineGame | null {
  if (!game || game.result) return game;
  if (me.status === 'in_game' && me.game_id === game.gameId) return game;
  return { ...game, needsSync: true };
}

function applyUpdate(state: LobbyState, update: LobbyUpdate): LobbyState {
  if (state.listVersion === null || update.version <= state.listVersion) return state;
  if (update.version !== state.listVersion + 1) return { ...state, needsResync: true };
  let offers = state.offers;
  if (update.added) offers = [...offers, update.added];
  if (update.removed) offers = offers.filter((o) => o.offer_id !== update.removed);
  return { ...state, offers, listVersion: update.version };
}

/**
 * CG-08: the list filter by mode, a control off the list shows under "all" only; L-162: and by
 * a part of the creator's nick, in any case.
 */
export function visibleOffers(offers: readonly Offer[], mode: TimeMode | 'all', nick = ''): Offer[] {
  const part = nick.trim().toLocaleLowerCase('ru-RU');
  return offers.filter(
    (o) =>
      (mode === 'all' || modeOf(o.control) === mode) &&
      o.creator.display_name.toLocaleLowerCase('ru-RU').includes(part),
  );
}
