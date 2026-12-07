// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';

import { RULE_SUMMARY_IDS } from '../rules/summary';
import { finishedButtons, ruleBadge, stripShows } from './phone';

describe('the badge on the «Правила» button', () => {
  it('the number of the highlighted item: its index plus one', () => {
    expect(ruleBadge('dice')).toBe(1);
    expect(ruleBadge('maximum')).toBe(RULE_SUMMARY_IDS.indexOf('maximum') + 1);
    expect(ruleBadge('maximum')).toBe(3);
    expect(ruleBadge('draw')).toBe(13);
  });

  it('no number without a highlight', () => {
    expect(ruleBadge(null)).toBeNull();
    expect(ruleBadge(undefined)).toBeNull();
  });
});

describe('the strip next to the dice', () => {
  it('a hint first, then an error, then a notice, else the round state', () => {
    expect(stripShows({ hint: true, error: true, notice: true })).toBe('hint');
    expect(stripShows({ hint: false, error: true, notice: true })).toBe('error');
    expect(stripShows({ hint: false, error: false, notice: true })).toBe('notice');
    expect(stripShows({ hint: false, error: false, notice: false })).toBe('status');
  });
});

describe('buttons after the game', () => {
  it('a new game and «В лобби» while another game is possible', () => {
    expect(finishedButtons('available')).toEqual(['rematch', 'leave']);
    expect(finishedButtons('requested')).toEqual(['leave']);
    expect(finishedButtons('opponent_left')).toEqual(['rematch', 'leave']);
  });

  it('an offer of the opponent: accept or decline', () => {
    expect(finishedButtons('received')).toEqual(['accept', 'decline']);
  });

  it('only «В лобби» when no new game is offered', () => {
    expect(finishedButtons(null)).toEqual(['leave']);
  });
});
