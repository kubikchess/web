// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';

import type { GameFinished, GameStateMessage } from '../game/protocol';
import {
  type GameStarted,
  initialLobby,
  leaveFinishedGame,
  type LobbyState,
  type Offer,
  type ParticipantStateMessage,
  pendingLeave,
  reduceLobby,
  type RematchClosed,
  rematchStatus,
  type RematchStatus,
  visibleOffers,
} from './protocol';

const offer = (id: string, control = '3+3', extra: Partial<Offer> = {}): Offer => ({
  offer_id: id,
  creator: { kind: 'user', id: `u-${id}`, display_name: `P${id}` },
  control,
  color: 'random',
  access: 'all',
  ...extra,
  created_at: '2026-11-04T12:00:00Z',
  expires_at: '2026-11-04T12:10:00Z',
});

const state = (version: number, status: ParticipantStateMessage['status']): ParticipantStateMessage => ({
  type: 'participant_state',
  version,
  participant: { kind: 'guest', id: 'g', display_name: 'Guest-0001', role: null, email_verified: false },
  status,
  offer: null,
  game_id: status === 'in_game' ? 'game-1' : null,
});

const started: GameStarted = {
  type: 'game_started',
  game_id: 'game-1',
  version: 0,
  color: 'white',
  opponent: { kind: 'guest', id: 'g2', display_name: 'Guest-0002' },
  control: '3+3',
  clocks: { white: 180000, black: 180000 },
  fen: 'start',
};

const withList = (version: number, offers: Offer[]): LobbyState =>
  reduceLobby(initialLobby, { type: 'lobby_snapshot', version, offers });

describe('participant state', () => {
  it('keeps the newest version', () => {
    const newer = reduceLobby(initialLobby, state(3, 'offer'));
    expect(reduceLobby(newer, state(2, 'idle')).me?.status).toBe('offer');
    expect(reduceLobby(newer, state(4, 'idle')).me?.status).toBe('idle');
  });

  it('asks for the final state of a game left without a seen end', () => {
    let lobby = reduceLobby(initialLobby, started);
    lobby = reduceLobby(lobby, state(1, 'in_game'));
    expect(lobby.game?.gameId).toBe('game-1');
    expect(lobby.game?.needsSync).toBe(false);
    expect(reduceLobby(lobby, state(2, 'idle')).game?.needsSync).toBe(true);
  });

  it('keeps a finished game for its result page', () => {
    let lobby = reduceLobby(initialLobby, started);
    const result = { winner: 'white' as const, reason: 'resignation' };
    lobby = { ...lobby, game: lobby.game && { ...lobby.game, result } };
    expect(reduceLobby(lobby, state(2, 'idle')).game?.result).toEqual(result);
  });
});

describe('game list', () => {
  it('takes the snapshot as is', () => {
    const lobby = withList(7, [offer('a')]);
    expect(lobby.listVersion).toBe(7);
    expect(lobby.offers.map((o) => o.offer_id)).toEqual(['a']);
  });

  it('applies the next versions and ignores old ones', () => {
    let lobby = withList(7, [offer('a')]);
    lobby = reduceLobby(lobby, { type: 'lobby_update', version: 7, added: offer('x') }); // in the snapshot
    lobby = reduceLobby(lobby, { type: 'lobby_update', version: 8, added: offer('b') });
    lobby = reduceLobby(lobby, { type: 'lobby_update', version: 9, removed: 'a' });
    lobby = reduceLobby(lobby, { type: 'lobby_update', version: 10 }); // own offer: version only
    expect(lobby.offers.map((o) => o.offer_id)).toEqual(['b']);
    expect(lobby.listVersion).toBe(10);
    expect(lobby.needsResync).toBe(false);
  });

  it('asks for a new snapshot after a gap', () => {
    const lobby = reduceLobby(withList(7, []), { type: 'lobby_update', version: 9, added: offer('b') });
    expect(lobby.needsResync).toBe(true);
    expect(lobby.offers).toEqual([]);
  });

  it('waits for the snapshot before applying updates', () => {
    const lobby = reduceLobby(initialLobby, { type: 'lobby_update', version: 1, added: offer('b') });
    expect(lobby.offers).toEqual([]);
    expect(lobby.needsResync).toBe(false);
  });

  it('filters by the mode of the control (CG-08)', () => {
    const offers = [offer('a', '3'), offer('b', '5+5'), offer('c', '10')];
    expect(visibleOffers(offers, 'all').length).toBe(3);
    expect(visibleOffers(offers, 'bullet').map((o) => o.offer_id)).toEqual(['a']);
    expect(visibleOffers(offers, 'blitz').map((o) => o.offer_id)).toEqual(['b']);
    expect(visibleOffers(offers, 'rapid').map((o) => o.offer_id)).toEqual(['c']);
  });

  it('shows an offer from before the list under "all" only', () => {
    const offers = [offer('old', '3+7')];
    expect(visibleOffers(offers, 'all').map((o) => o.offer_id)).toEqual(['old']);
    for (const mode of ['bullet', 'blitz', 'rapid'] as const) expect(visibleOffers(offers, mode)).toEqual([]);
  });

  it('L-162: finds games by a part of the nick in any case, with the mode filter', () => {
    const groza = offer('g', '5+5', { creator: { kind: 'user', id: 'u-g', display_name: 'Groza2000' } });
    const king = offer('k', '3', { creator: { kind: 'user', id: 'u-k', display_name: 'DiceKing' } });
    const rook = offer('r', '3', { creator: { kind: 'guest', id: 'g-r', display_name: 'Ладья_77' } });
    const all = [groza, king, rook];
    expect(visibleOffers(all, 'all', 'gro').map((o) => o.offer_id)).toEqual(['g']);
    expect(visibleOffers(all, 'all', '  KING ').map((o) => o.offer_id)).toEqual(['k']);
    expect(visibleOffers(all, 'all', 'ЛАДЬЯ').map((o) => o.offer_id)).toEqual(['r']);
    expect(visibleOffers(all, 'bullet', 'gro')).toEqual([]);
    expect(visibleOffers(all, 'bullet', '').map((o) => o.offer_id)).toEqual(['k', 'r']);
  });
});

describe('game start', () => {
  it('opens the game page with stopped clocks', () => {
    const game = reduceLobby(initialLobby, started, 42).game;
    expect(game?.gameId).toBe('game-1');
    expect(game?.color).toBe('white');
    expect(game?.clocks).toEqual({ white: 180000, black: 180000, running: null });
    expect(game?.clocksAt).toBe(42);
  });

  it('passes game events to the game', () => {
    let lobby = reduceLobby(initialLobby, started);
    lobby = reduceLobby(lobby, { type: 'draw_offered', game_id: 'game-1', version: 1, color: 'black' });
    expect(lobby.game?.drawOffers).toEqual(['black']);
  });
});

describe('rematch (GS-14...GS-19)', () => {
  const finished: GameFinished = {
    type: 'game_finished',
    game_id: 'game-1',
    version: 1,
    result: { winner: 'white', reason: 'resignation' },
    clocks: { white: 1, black: 1, running: null },
  };

  const snapshot = (gameId: string, result: GameStateMessage['result']): GameStateMessage => ({
    type: 'game_state',
    game_id: gameId,
    version: 9,
    color: 'white',
    white: { kind: 'guest', id: 'g', display_name: 'Guest-0001' },
    black: { kind: 'guest', id: 'g2', display_name: 'Guest-0002' },
    control: '3+3',
    fen: 'start',
    turn: 'white',
    dice: null,
    allowed_moves: [],
    moves_left: 0,
    last_move: null,
    draw_offers: [],
    clocks: { white: 1, black: 1, running: null },
    result,
    record: [],
  });

  const at = (version: number, status: RematchStatus | null, gameId = 'game-1'): ParticipantStateMessage => ({
    ...state(version, 'idle'),
    rematch: status ? { game_id: gameId, status } : null,
  });

  const closed = (reason: RematchClosed['reason'], own_request: boolean): RematchClosed => ({
    type: 'rematch_closed',
    game_id: 'game-1',
    reason,
    own_request,
  });

  /** The page of the finished game, `status` as the server sent it. */
  const onResultPage = (status: RematchStatus = 'available'): LobbyState => {
    let lobby = reduceLobby(initialLobby, state(1, 'in_game'));
    lobby = reduceLobby(lobby, started);
    lobby = reduceLobby(lobby, finished);
    return reduceLobby(lobby, at(2, status));
  };

  it('gives the status of the game on the page only', () => {
    expect(rematchStatus(onResultPage('received'))).toBe('received');
    expect(rematchStatus(reduceLobby(onResultPage(), at(3, 'available', 'game-0')))).toBeNull();
    expect(rematchStatus(initialLobby)).toBeNull();
  });

  it('closes the page when the rematch is over (L-127...L-129, L-132)', () => {
    expect(reduceLobby(onResultPage('requested'), at(3, null)).game).toBeNull();
  });

  it('keeps the page when the result came before the state, or from a server without rematches', () => {
    let lobby = reduceLobby(initialLobby, started);
    lobby = reduceLobby(lobby, finished);
    for (const message of [at(2, null), state(2, 'idle')]) {
      const next = reduceLobby(lobby, message);
      expect(next.game?.result).toEqual(finished.result);
      expect(rematchStatus(next)).toBeNull();
    }
  });

  it('keeps the old page until the new game starts', () => {
    const lobby = reduceLobby(onResultPage('requested'), {
      ...state(3, 'in_game'),
      game_id: 'game-2',
      rematch: null,
    });
    expect(lobby.game?.gameId).toBe('game-1');
    expect(reduceLobby(lobby, { ...started, game_id: 'game-2' }).game?.gameId).toBe('game-2');
  });

  it('L-133: shows the finished game after a reload', () => {
    let lobby = reduceLobby(initialLobby, at(5, 'received'));
    lobby = reduceLobby(lobby, snapshot('game-1', finished.result));
    expect(lobby.game?.result).toEqual(finished.result);
    expect(rematchStatus(lobby)).toBe('received');
  });

  it('never replaces a running game with a finished one', () => {
    let lobby = reduceLobby(initialLobby, { ...state(6, 'in_game'), game_id: 'game-2', rematch: null });
    lobby = reduceLobby(lobby, { ...started, game_id: 'game-2' });
    lobby = reduceLobby(lobby, snapshot('game-1', finished.result));
    expect(lobby.game?.gameId).toBe('game-2');
  });

  it('shows the latest finished game instead of one whose end was missed', () => {
    let lobby = reduceLobby(initialLobby, state(1, 'in_game'));
    lobby = reduceLobby(lobby, started);
    lobby = reduceLobby(lobby, at(8, 'available', 'game-2'));
    lobby = reduceLobby(lobby, snapshot('game-2', finished.result));
    expect(lobby.game?.gameId).toBe('game-2');
    expect(rematchStatus(lobby)).toBe('available');
  });

  it('L-134: a game left offline stays left and the server is told later', () => {
    let lobby = leaveFinishedGame(onResultPage());
    expect(lobby.game).toBeNull();
    expect(pendingLeave(lobby)).toBe('game-1');

    // Connected again: the server still has the participant at the finished game.
    lobby = reduceLobby(lobby, at(2, 'available'));
    lobby = reduceLobby(lobby, snapshot('game-1', finished.result));
    expect(lobby.game).toBeNull();
    expect(pendingLeave(lobby)).toBe('game-1');

    lobby = reduceLobby(lobby, at(3, null));
    expect(pendingLeave(lobby)).toBeNull();
  });

  it('tells the server even if the game was left before its state came', () => {
    let lobby = reduceLobby(initialLobby, started);
    lobby = leaveFinishedGame(reduceLobby(lobby, finished));
    expect(pendingLeave(lobby)).toBeNull();
    expect(pendingLeave(reduceLobby(lobby, at(2, 'available')))).toBe('game-1');
  });

  it('explains why the player is back in the lobby, unless it was their own choice', () => {
    const notice = (message: RematchClosed) => reduceLobby(onResultPage(), message).rematchNotice;
    expect(notice(closed('declined', true))).toBe('declined');
    expect(notice(closed('declined', false))).toBeNull();
    expect(notice(closed('withdrawn', false))).toBe('withdrawn');
    expect(notice(closed('withdrawn', true))).toBeNull();
    expect(notice(closed('expired', true))).toBe('expired');
    expect(notice(closed('expired', false))).toBe('expired');
  });

  it('keeps the explanation in the lobby until the next activity or game', () => {
    let lobby = reduceLobby(onResultPage('requested'), closed('expired', true));
    lobby = reduceLobby(lobby, at(3, null));
    expect(lobby.game).toBeNull();
    expect(lobby.rematchNotice).toBe('expired');
    expect(reduceLobby(lobby, state(4, 'offer')).rematchNotice).toBeNull();
    expect(reduceLobby(lobby, { ...started, game_id: 'game-2' }).rematchNotice).toBeNull();
  });
});
