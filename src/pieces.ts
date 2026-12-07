// SPDX-License-Identifier: GPL-3.0-or-later
import type { PieceName } from './api';
import type { Promotion } from './moves';

export const PROMOTION_PIECES: Record<Promotion, PieceName> = {
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
};
