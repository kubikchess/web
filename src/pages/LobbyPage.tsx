// SPDX-License-Identifier: GPL-3.0-or-later
// Lobby, layout A (redesign-lobby): the list of games, quick play tiles and the computer for
// everyone; the create screen (/create) for verified players. One connection serves both.

import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';

import { authApi, type Participant } from '../authApi';
import { useAuth } from '../auth/context';
import { BotTiles } from '../lobby/BotTiles';
import { lobbyErrorText } from '../lobby/errors';
import { GameList } from '../lobby/GameList';
import { type Command, rematchStatus } from '../lobby/protocol';
import { QuickPlayTiles } from '../lobby/QuickPlayTiles';
import { sessionStillValid } from '../lobby/session';
import { useLobby } from '../lobby/useLobby';
import { WaitingStatus } from '../lobby/WaitingStatus';
import { useScreenMetrics } from '../metrics/useScreenMetrics';
import { CREATE_PATH, CreateGamePage } from './CreateGamePage';
import { GamePage } from './GamePage';

/** Under the tiles: the create screen for verified players, an invitation for the others. */
function CreateInvitation({ participant }: { participant: Participant }) {
  const { t } = useTranslation();
  if (participant.kind === 'guest') {
    return (
      <p className="note center" data-testid="create-invite">
        {t('lobby.guestCreate')} <Link to="/register">{t('lobby.guestRegister')}</Link>
      </p>
    );
  }
  if (!participant.email_verified) {
    return (
      <p className="note center" data-testid="create-invite">
        {t('lobby.unverifiedCreate')} <Link to="/resend-verification">{t('lobby.unverifiedResend')}</Link>
      </p>
    );
  }
  return (
    <Link className="button secondary center" to={CREATE_PATH} data-testid="create-link">
      {t('lobby.createLink')}
    </Link>
  );
}

export function LobbyPage({ participant }: { participant: Participant }) {
  const { t } = useTranslation();
  const { refresh } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const onSessionEnded = useCallback(() => void refresh(), [refresh]);
  const sessionAlive = useCallback(() => sessionStillValid(authApi.me, participant.id), [participant.id]);
  const { state, connected, send, leaveGame } = useLobby(participant.id, onSessionEnded, sessionAlive);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canCreate = participant.kind === 'user' && participant.email_verified;
  const creating = pathname === CREATE_PATH && !state.game;
  const me = state.me;
  const status = me?.status ?? 'idle';
  // The game is a screen of its own: ready with its first dice (or its end). The lobby is
  // ready with the participant state and the list; the create screen at once.
  const screen = state.game ? 'game' : creating ? 'create' : 'lobby';
  const ready = state.game
    ? state.game.dice !== null || state.game.result !== null
    : creating || (connected && me !== null && state.listVersion !== null);
  useScreenMetrics(screen, ready);

  const run = (command: Command, after?: () => void) => {
    setBusy(true);
    setError(null);
    send(command)
      .then(after)
      .catch((reason: unknown) => setError(lobbyErrorText(reason, t)))
      .finally(() => setBusy(false));
  };

  if (state.game) {
    return (
      <GamePage
        key={state.game.gameId} // a rematch starts with a clean page
        game={state.game}
        rematch={rematchStatus(state)}
        connected={connected}
        send={send}
        leaveGame={leaveGame}
      />
    );
  }
  if (status === 'in_game') return <p className="muted">{t('lobby.gameInProgress')}</p>;
  if (creating && !canCreate) return <Navigate to="/" replace />; // L-165
  const canAct = connected && !busy;

  const errorLine = error && (
    <p className="error" role="alert" data-testid="lobby-error">
      {error}
    </p>
  );

  if (creating) {
    return (
      <CreateGamePage
        disabled={!canAct}
        error={errorLine}
        onCreate={(command) => run(command, () => void navigate('/'))}
      />
    );
  }

  return (
    <section className="page lobby-page">
      {!connected && <p className="muted">{t('lobby.connecting')}</p>}
      {state.rematchNotice && (
        <p role="status" data-testid="rematch-notice">
          {t(`rematch.closed.${state.rematchNotice}`)}
        </p>
      )}
      {errorLine}
      <div className="lobby">
        <section className="lobby-panel lobby-list" aria-labelledby="list-title" data-testid="game-list">
          <h2 id="list-title">{t('lobby.listTitle')}</h2>
          <GameList
            offers={state.offers}
            disabled={!canAct}
            onAccept={(offerId) => run({ type: 'game_accept', offer_id: offerId })}
          />
        </section>

        <section className="lobby-panel lobby-tiles" aria-labelledby="quick-title">
          <div className="center">
            <h1 id="quick-title">{t('lobby.quickTitle')}</h1>
            <p className="note">{t('lobby.quickIntro')}</p>
          </div>
          {status === 'offer' && me?.offer && (
            <WaitingStatus offer={me.offer} onCancel={() => run({ type: 'game_cancel' })} />
          )}
          <QuickPlayTiles
            offers={state.offers}
            own={status === 'offer' ? me?.offer : null}
            disabled={!canAct}
            onPick={(control) => run({ type: 'quick_play', control })}
          />
          <CreateInvitation participant={participant} />
        </section>

        <section className="lobby-panel lobby-bot" aria-labelledby="bot-title">
          <h2 id="bot-title">{t('lobby.botTitle')}</h2>
          <BotTiles
            disabled={!canAct}
            onPick={(control, color) => run({ type: 'bot_game_create', control, color })}
          />
        </section>
      </div>
    </section>
  );
}
