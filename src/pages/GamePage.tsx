// SPDX-License-Identifier: GPL-3.0-or-later
// Online game: board, dice, clocks, resignation and draw offers (docs/api.md, ADR 0010).
// The server sends the dice, allowed moves and clocks; the page only shows them (ADR 0006).

import type { Key } from 'chessground/types';
import { type ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

import type { ColorName } from '../api';
import { useAuth } from '../auth/context';
import { Board } from '../Board';
import { DicePanel } from '../DicePanel';
import { gameErrorText } from '../game/errors';
import { GameLayout } from '../game/GameLayout';
import { GameRecord } from '../game/GameRecord';
import { MoveHint } from '../game/MoveHint';
import { finishedButtons, ruleBadge } from '../game/phone';
import { PlayerBar } from '../game/PlayerBar';
import { incrementSeconds, noCaptureCounter } from '../game/players';
import {
  canAcceptDraw,
  canOfferDraw,
  clockRemaining,
  formatClock,
  isOwnRound,
  type OnlineGame,
} from '../game/protocol';
import { rematchLabel, rematchOffer } from '../game/rematch';
import { useBoardHints } from '../game/useMoveHints';
import type { Command, RematchStatus } from '../lobby/protocol';
import { boardFen, lastMoveKeys, type Promotion, promotionChoices, toDests, toUci } from '../moves';
import { opponentName } from '../names';
import { PromotionDialog } from '../PromotionDialog';
import { RulesSummary } from '../rules/RulesSummary';

const TICK_MS = 200;
const LOW_TIME_MS = 20_000;

interface PendingPromotion {
  from: Key;
  to: Key;
  choices: Promotion[];
}

/** Local time, renewed every tick while a clock runs; stopped clocks do not read it. */
function useNow(running: boolean): number {
  const [now, setNow] = useState(() => performance.now());
  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => setNow(performance.now()), TICK_MS);
    return () => window.clearInterval(timer);
  }, [running]);
  return now;
}

interface ClockBarProps {
  game: OnlineGame;
  color: ColorName;
  name: string;
  letterOf?: string;
  now: number;
  increment?: number;
}

/** A player bar with the running clock of this game. */
function ClockBar({ game, color, name, letterOf, now, increment }: ClockBarProps) {
  const left = clockRemaining(game, color, now);
  return (
    <PlayerBar
      color={color}
      name={name}
      letterOf={letterOf}
      time={formatClock(left)}
      running={game.clocks.running === color}
      low={left < LOW_TIME_MS}
      increment={increment}
    />
  );
}

function statusText(game: OnlineGame, t: ReturnType<typeof useTranslation>['t']): string {
  if (game.result) {
    const reason = t(`reason.${game.result.reason}`, { defaultValue: game.result.reason });
    if (game.result.winner === null) return t('game.draw', { reason });
    return t(game.result.winner === game.color ? 'game.won' : 'game.lost', { reason });
  }
  if (game.version === 0) return t('game.waitingRoll');
  if (isOwnRound(game)) return t('game.yourMove', { count: game.movesLeft });
  return t('game.opponentMove');
}

interface FinishedActionsProps {
  game: OnlineGame;
  rematch: RematchStatus | null;
  disabled: boolean; // for commands; leaving works without a connection too
  onRequest: () => void;
  onLeave: () => void;
}

/** After the end: another game with the same opponent, or back to the lobby (GS-14...GS-18). */
function FinishedButtons({ game, rematch, disabled, onRequest, onLeave }: FinishedActionsProps) {
  const { t } = useTranslation();
  const buttons = finishedButtons(rematch);
  return (
    <div className="actions" data-testid="game-result">
      {buttons.map((kind) => {
        switch (kind) {
          case 'accept':
            return (
              <button key={kind} type="button" data-testid="rematch-accept" disabled={disabled} onClick={onRequest}>
                {t('rematch.accept')}
              </button>
            );
          case 'decline':
            return (
              <button key={kind} type="button" className="secondary" data-testid="rematch-decline" onClick={onLeave}>
                {t('rematch.decline')}
              </button>
            );
          case 'rematch':
            return (
              <button
                key={kind}
                type="button"
                data-testid="rematch"
                disabled={disabled || rematch === 'opponent_left'}
                onClick={onRequest}
              >
                {t(`rematch.button.${rematchLabel(game)}`)}
              </button>
            );
          case 'leave':
            return (
              <button
                key={kind}
                type="button"
                className={buttons.includes('rematch') ? 'secondary' : undefined}
                onClick={onLeave}
                data-testid="leave-game"
              >
                {t('game.toLobby')}
              </button>
            );
        }
      })}
    </div>
  );
}

/** Offers and a skipped round: in the panel on a wide screen, in the strip by the dice on a phone. */
function notices(game: OnlineGame, rematch: RematchStatus | null, t: ReturnType<typeof useTranslation>['t']) {
  const items: ReactNode[] = [];
  if (game.result) {
    if (rematch === 'received')
      items.push(
        <p key="rematch-offer" className="notice" role="status" data-testid="rematch-offer">
          {t(`rematch.offer.${rematchOffer(game)}`)}
        </p>,
      );
    if (rematch === 'requested')
      items.push(
        <p key="rematch-waiting" className="notice muted" role="status" data-testid="rematch-waiting">
          {t('rematch.waiting')}
        </p>,
      );
    if (rematch === 'opponent_left')
      items.push(
        <p key="opponent-left" className="notice muted" role="status" data-testid="opponent-left">
          {t('rematch.opponentLeft')}
        </p>,
      );
    return items;
  }
  if (game.skipped)
    items.push(
      <p key="skipped" className="notice" data-testid="skipped">
        {t('game.skipped', {
          side: t(`side.${game.skipped.color}`),
          faces: game.skipped.faces.map((p) => t(`piece.${p}`).toLowerCase()).join(', '),
        })}
      </p>,
    );
  if (canAcceptDraw(game))
    items.push(
      <p key="draw-offer" className="notice" role="status" data-testid="draw-offer">
        {t('game.drawOffered')}
      </p>,
    );
  if (game.drawOffers.includes(game.color))
    items.push(
      <p key="own-draw-offer" className="notice muted" data-testid="own-draw-offer">
        {t('game.ownDrawOffer')}
      </p>,
    );
  return items;
}

interface GamePageProps {
  game: OnlineGame;
  rematch: RematchStatus | null;
  connected: boolean;
  send: (command: Command) => Promise<void>;
  leaveGame: () => void;
}

export function GamePage({ game, rematch, connected, send, leaveGame }: GamePageProps) {
  const { t } = useTranslation();
  const { participant } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [promotion, setPromotion] = useState<PendingPromotion | null>(null);
  const [confirmResign, setConfirmResign] = useState(false);
  const [resync, setResync] = useState(0); // puts the server position back on the board
  const now = useNow(game.clocks.running !== null && game.result === null);
  const opponent: ColorName = game.color === 'white' ? 'black' : 'white';

  const run = useCallback(
    (command: Command) => {
      setBusy(true);
      setError(null);
      send(command)
        .catch((reason: unknown) => {
          setError(gameErrorText(reason, t));
          setResync((n) => n + 1); // a rejected move goes back
        })
        .finally(() => setBusy(false));
    },
    [send, t],
  );

  // A game opens at the top: the lobby may have been scrolled down to its tile (L-168).
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [game.gameId]);

  const own = isOwnRound(game);
  const dests = useMemo(() => toDests(own ? game.allowedMoves : []), [own, game.allowedMoves]);
  const lastMove = useMemo(() => lastMoveKeys(game.lastMove), [game.lastMove]);
  const hints = useBoardHints({
    roundKey: `${game.turn}-${game.record.length}`,
    ownRound: own,
    color: game.color,
    dice: game.dice,
    movesLeft: game.movesLeft,
    hasMoves: game.allowedMoves.length > 0,
    blocked: game.blockedMoves,
    kingAttackers: game.kingAttackers,
  });
  const { tryForbidden, clear: clearHint } = hints;

  const sendMove = useCallback(
    (from: Key, to: Key, piece?: Promotion) =>
      run({ type: 'move', game_id: game.gameId, version: game.version, move: toUci(from, to, piece) }),
    [game.gameId, game.version, run],
  );

  const onMove = useCallback(
    (from: Key, to: Key) => {
      if (tryForbidden(from, to)) {
        setResync((n) => n + 1); // a forbidden move goes back with a hint (GS-12)
        return;
      }
      clearHint();
      const choices = promotionChoices(game.allowedMoves, from, to);
      if (choices.length > 0) setPromotion({ from, to, choices });
      else sendMove(from, to);
    },
    [game.allowedMoves, sendMove, tryForbidden, clearHint],
  );

  const interactive = own && connected && !busy && !promotion;
  const finished = game.result !== null;

  const opponentLabel = opponentName(game.opponent, t);
  const ownName = participant?.display_name;
  const noticeItems = notices(game, rematch, t);

  const board = (
    <div className="board-area">
      <Board
        fen={boardFen(game.fen)}
        turn={game.turn}
        dests={dests}
        lastMove={lastMove}
        interactive={interactive}
        onMove={onMove}
        orientation={game.color}
        resync={resync}
        blocked={hints.blocked}
        onSelect={interactive ? hints.onSelect : undefined}
        arrows={hints.arrows}
      />
      {promotion && (
        <PromotionDialog
          color={game.color}
          choices={promotion.choices}
          onChoose={(piece) => {
            setPromotion(null);
            sendMove(promotion.from, promotion.to, piece);
          }}
          onCancel={() => {
            setPromotion(null);
            setResync((n) => n + 1); // put the pawn back
          }}
        />
      )}
    </div>
  );

  const status = (
    <section className="status" aria-live="polite">
      <p className="headline" data-testid="game-status">
        {statusText(game, t)}
      </p>
      {!connected && <p className="muted">{t('lobby.connecting')}</p>}
      <p className="counters" data-testid="no-capture">
        {t('game.noCapture', noCaptureCounter(game.fen))}
      </p>
    </section>
  );

  const buttons = finished ? (
    <FinishedButtons
      game={game}
      rematch={rematch}
      disabled={busy || !connected}
      onRequest={() => run({ type: 'rematch_request', game_id: game.gameId })}
      onLeave={leaveGame}
    />
  ) : (
    <div className="actions">
      {canAcceptDraw(game) ? (
        <button
          type="button"
          data-testid="accept-draw"
          disabled={busy || !connected}
          onClick={() => run({ type: 'draw_accept', game_id: game.gameId })}
        >
          {t('game.acceptDraw')}
        </button>
      ) : (
        <button
          type="button"
          className="secondary"
          data-testid="offer-draw"
          disabled={busy || !connected || !canOfferDraw(game)}
          onClick={() => run({ type: 'draw_offer', game_id: game.gameId, version: game.version })}
        >
          <span className="label-long">{t('game.offerDraw')}</span>
          <span className="label-short">{t('game.offerDrawShort')}</span>
        </button>
      )}
      {confirmResign ? (
        <>
          <button
            type="button"
            data-testid="resign-confirm"
            disabled={busy || !connected}
            onClick={() => {
              setConfirmResign(false);
              run({ type: 'resign', game_id: game.gameId });
            }}
          >
            {t('game.resignConfirm')}
          </button>
          <button type="button" className="secondary" onClick={() => setConfirmResign(false)}>
            {t('lobby.cancel')}
          </button>
        </>
      ) : (
        <button type="button" data-testid="resign" disabled={busy || !connected} onClick={() => setConfirmResign(true)}>
          {t('game.resign')}
        </button>
      )}
    </div>
  );

  return (
    <section className="page game" data-testid="game-started">
      <p className="game-intro">
        {t('lobby.gameColor', { color: t(`side.${game.color}Instr`) })}{' '}
        <strong data-testid="opponent-name">{opponentLabel}</strong>
      </p>
      <GameLayout
        rules={<RulesSummary highlight={hints.hint?.rule} />}
        board={board}
        hint={hints.hint && <MoveHint hint={hints.hint} />}
        dice={<DicePanel dice={game.dice} />}
        top={<ClockBar game={game} color={opponent} name={opponentLabel} now={now} />}
        status={status}
        record={<GameRecord record={game.record} />}
        bottom={
          <ClockBar
            game={game}
            color={game.color}
            name={ownName ? t('game.youNamed', { name: ownName }) : t('game.you')}
            letterOf={ownName ?? t('game.you')}
            now={now}
            increment={incrementSeconds(game.control)}
          />
        }
        notice={noticeItems.length > 0 ? noticeItems : null}
        buttons={buttons}
        error={
          error && (
            <p className="error" role="alert" data-testid="game-error">
              {error}
            </p>
          )
        }
        ruleBadge={ruleBadge(hints.hint?.rule)}
      />
    </section>
  );
}
