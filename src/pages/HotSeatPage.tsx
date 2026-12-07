// SPDX-License-Identifier: GPL-3.0-or-later
import type { Key } from 'chessground/types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { api, type GameState } from '../api';
import { ApiError } from '../http';
import { Board } from '../Board';
import { DicePanel } from '../DicePanel';
import { GameLayout } from '../game/GameLayout';
import { GameRecord } from '../game/GameRecord';
import { PlayerBar } from '../game/PlayerBar';
import { ruleBadge } from '../game/phone';
import { noCaptureCounter } from '../game/players';
import { MoveHint } from '../game/MoveHint';
import { useBoardHints } from '../game/useMoveHints';
import { boardFen, lastMoveKeys, type Promotion, promotionChoices, toDests, toUci } from '../moves';
import { PromotionDialog } from '../PromotionDialog';
import { RulesSummary } from '../rules/RulesSummary';

// The game id lives in the URL: a reload keeps the game, and a game created through
// the API (for example from a FEN) can be opened at /?game=<id>.
const GAME_PARAM = 'game';

function rememberGame(gameId: string) {
  const url = new URL(window.location.href);
  if (url.searchParams.get(GAME_PARAM) === gameId) return;
  url.searchParams.set(GAME_PARAM, gameId);
  window.history.replaceState(null, '', url);
}

interface PendingPromotion {
  from: Key;
  to: Key;
  choices: Promotion[];
}

export function HotSeatPage() {
  const { t } = useTranslation();
  const [game, setGame] = useState<GameState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true); // until the first state arrives
  const [promotion, setPromotion] = useState<PendingPromotion | null>(null);
  const [resync, setResync] = useState(0); // puts the server position back on the board
  const started = useRef(false);

  const run = useCallback(
    async (command: () => Promise<GameState>, gameId?: string) => {
      setBusy(true);
      setError(null);
      try {
        const state = await command();
        setGame(state);
        rememberGame(state.game_id);
      } catch (caught) {
        setResync((n) => n + 1); // a rejected move goes back
        if (caught instanceof ApiError && caught.code === 'version_conflict' && gameId) {
          setError(t('error.stale'));
          setGame(await api.get(gameId).catch(() => null));
        } else if (caught instanceof ApiError && caught.code === 'illegal_move') {
          setError(t('error.illegal'));
        } else {
          setError(t('error.generic'));
        }
      } finally {
        setBusy(false);
      }
    },
    [t],
  );

  const newGame = useCallback(() => {
    setPromotion(null);
    void run(api.create);
  }, [run]);

  useEffect(() => {
    if (started.current) return; // StrictMode runs effects twice in development
    started.current = true;
    const saved = new URLSearchParams(window.location.search).get(GAME_PARAM);
    // A saved game is gone after a server restart: start a new one then.
    const first = saved ? api.get(saved).catch(() => api.create()) : api.create();
    first
      .then((state) => {
        setGame(state);
        rememberGame(state.game_id);
      })
      .catch(() => setError(t('error.generic')))
      .finally(() => setBusy(false));
  }, [t]);

  const dests = useMemo(() => toDests(game?.allowed_moves ?? []), [game?.allowed_moves]);
  const lastMove = useMemo(() => lastMoveKeys(game?.last_move ?? null), [game?.last_move]);
  // In hot-seat the side to move is the one at the board.
  const hints = useBoardHints({
    roundKey: `${game?.turn ?? ''}-${game?.record.length ?? 0}`,
    ownRound: game?.phase === 'move',
    color: game?.turn ?? 'white',
    dice: game?.phase === 'move' ? (game.dice ?? null) : null,
    movesLeft: game?.moves_left ?? 0,
    hasMoves: (game?.allowed_moves.length ?? 0) > 0,
    blocked: game?.blocked_moves ?? [],
    kingAttackers: game?.king_attackers ?? [],
  });
  const { tryForbidden, clear: clearHint } = hints;

  const sendMove = useCallback(
    (from: Key, to: Key, piece?: Promotion) => {
      if (!game) return;
      void run(() => api.move(game.game_id, game.version, toUci(from, to, piece)), game.game_id);
    },
    [game, run],
  );

  const onMove = useCallback(
    (from: Key, to: Key) => {
      if (!game) return;
      if (tryForbidden(from, to)) {
        setResync((n) => n + 1); // a forbidden move goes back with a hint (GS-12)
        return;
      }
      clearHint();
      const choices = promotionChoices(game.allowed_moves, from, to);
      if (choices.length > 0) setPromotion({ from, to, choices });
      else sendMove(from, to);
    },
    [game, sendMove, tryForbidden, clearHint],
  );

  const roll = () => {
    if (game) void run(() => api.roll(game.game_id, game.version), game.game_id);
  };

  const interactive = game?.phase === 'move' && !busy && !promotion;

  return (
    <section className="page game">
      <h1>{t('title')}</h1>
      <GameLayout
        rules={<RulesSummary highlight={hints.hint?.rule} />}
        board={
          <div className="board-area">
            {game && (
              <Board
                fen={boardFen(game.fen)}
                turn={game.turn}
                dests={dests}
                lastMove={lastMove}
                interactive={interactive}
                onMove={onMove}
                resync={resync}
                blocked={hints.blocked}
                onSelect={interactive ? hints.onSelect : undefined}
                arrows={hints.arrows}
              />
            )}
            {game && promotion && (
              <PromotionDialog
                color={game.turn}
                choices={promotion.choices}
                onChoose={(piece) => {
                  setPromotion(null);
                  sendMove(promotion.from, promotion.to, piece);
                }}
                onCancel={() => {
                  setPromotion(null);
                  setResync((n) => n + 1); // put the pawn back from the server position
                }}
              />
            )}
          </div>
        }
        hint={hints.hint && <MoveHint hint={hints.hint} />}
        dice={<DicePanel dice={game?.dice ?? null} />}
        top={<PlayerBar color="black" name={t('side.black')} running={game?.turn === 'black' && !game.result} />}
        status={game && <Status game={game} />}
        record={<GameRecord record={game?.record ?? []} />}
        bottom={<PlayerBar color="white" name={t('side.white')} running={game?.turn === 'white' && !game.result} />}
        notice={
          game?.dice?.skipped ? (
            <p className="notice" data-testid="skipped">
              {t('status.skipped', { side: t(`side.${game.dice.color}`) })}
            </p>
          ) : null
        }
        buttons={
          <div className="actions">
            <button type="button" onClick={roll} disabled={busy || game?.phase !== 'roll'} data-testid="roll">
              {t('action.roll')}
            </button>
            <button type="button" className="secondary" onClick={newGame} disabled={busy}>
              {t('action.newGame')}
            </button>
          </div>
        }
        error={
          error && (
            <p className="error" role="alert">
              {error}
            </p>
          )
        }
        ruleBadge={ruleBadge(hints.hint?.rule)}
      />
    </section>
  );
}

function Status({ game }: { game: GameState }) {
  const { t } = useTranslation();
  const side = t(`side.${game.turn}`);
  let headline: string;
  if (game.result) {
    const reason = t(`reason.${game.result.reason}`, { defaultValue: game.result.reason });
    headline = game.result.winner
      ? t('status.won', { side: t(`side.${game.result.winner}`), reason })
      : t('status.draw', { reason });
  } else if (game.phase === 'move') {
    headline = t('status.move', { side, count: game.moves_left });
  } else {
    headline = t('status.roll', { side });
  }
  return (
    <section className="status" aria-live="polite">
      <p className="headline" data-testid="status">
        {headline}
      </p>
      <p className="counters">
        {t('game.noCapture', noCaptureCounter(game.fen))}
        {game.skipped_rounds > 0 && ` · ${t('status.skippedRounds', { count: game.skipped_rounds })}`}
      </p>
    </section>
  );
}
