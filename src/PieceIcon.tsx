// SPDX-License-Identifier: GPL-3.0-or-later
import { createElement } from 'react';

import type { ColorName, PieceName } from './api';

/**
 * A piece drawn with the board's own images (chessground cburnett set, chessground.cburnett.css
 * styles `.cg-wrap piece.<type>.<color>`), not with Unicode chess symbols: iOS draws the black
 * pawn ♟ as a colour emoji, larger than the other pieces.
 */
export function PieceIcon({ color, piece }: { color: ColorName; piece: PieceName }) {
  return (
    <span className="cg-wrap piece-icon" aria-hidden="true">
      {createElement('piece', { className: `${piece} ${color}` })}
    </span>
  );
}
