// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';

import type { ColorName } from '../api';
import { rematchLabel, rematchOffer } from './rematch';

const ended = (color: ColorName, winner: ColorName | null) => ({
  color,
  result: { winner, reason: 'resignation' },
});

describe('rematch texts', () => {
  it('L-120: a rematch for the loser, another game for the winner', () => {
    expect(rematchLabel(ended('white', 'black'))).toBe('rematch');
    expect(rematchLabel(ended('black', 'white'))).toBe('rematch');
    expect(rematchLabel(ended('white', 'white'))).toBe('again');
    expect(rematchLabel(ended('black', 'black'))).toBe('again');
  });

  it('L-121: another game for both after a draw', () => {
    for (const color of ['white', 'black'] as const) {
      expect(rematchLabel(ended(color, null))).toBe('again');
      expect(rematchOffer(ended(color, null))).toBe('again');
    }
  });

  it('names the offer by the result of the opponent who sent it', () => {
    expect(rematchOffer(ended('white', 'white'))).toBe('rematch'); // the opponent lost
    expect(rematchOffer(ended('white', 'black'))).toBe('again');
  });
});
