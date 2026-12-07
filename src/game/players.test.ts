// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';

import { CLASSIC3, type RulesProfile } from '../rules/profile';
import { incrementSeconds, initial, noCaptureCounter } from './players';

describe('player bar', () => {
  it('the first letter of the name, upper case', () => {
    expect(initial('диceKing')).toBe('Д');
    expect(initial('Guest-1234')).toBe('G');
    expect(initial('  ')).toBe('?');
  });

  it('the increment of a control, none without a plus', () => {
    expect(incrementSeconds('5+10')).toBe(10);
    expect(incrementSeconds('1+1')).toBe(1);
    expect(incrementSeconds('10')).toBe(0);
  });
});

describe('the no-capture counter', () => {
  it('N comes from the fifth FEN field, M from RuleProfile', () => {
    const fen = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 6';
    expect(noCaptureCounter(fen)).toEqual({ count: 6, limit: 48 });
  });

  it('another profile changes the limit, not the code', () => {
    const profile: RulesProfile = { ...CLASSIC3, noCaptureDrawMoves: 30 };
    expect(noCaptureCounter('8/8/8/8/8/8/8/K6k b - - 0', profile)).toEqual({ count: 0, limit: 30 });
  });

  it('a position without the field counts zero', () => {
    expect(noCaptureCounter('8/8/8/8/8/8/8/K6k w - -')).toEqual({ count: 0, limit: 48 });
  });
});
