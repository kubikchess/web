// SPDX-License-Identifier: GPL-3.0-or-later
// Which words a rematch gets: by the result of the game, no rules needed (GS-14, GS-15).

import type { ColorName } from '../api';
import type { OnlineGame } from './protocol';

/** Keys of `rematch.button` and `rematch.offer` in the locale. */
export type RematchWords = 'rematch' | 'again';

type Ended = Pick<OnlineGame, 'color' | 'result'>;

/** A rematch for the one who lost; another game for the winner and after a draw. */
function wordsFor(game: Ended, color: ColorName): RematchWords {
  const winner = game.result?.winner ?? null;
  return winner !== null && winner !== color ? 'rematch' : 'again';
}

/** The own button. */
export function rematchLabel(game: Ended): RematchWords {
  return wordsFor(game, game.color);
}

/** The opponent's request. */
export function rematchOffer(game: Ended): RematchWords {
  return wordsFor(game, game.color === 'white' ? 'black' : 'white');
}
