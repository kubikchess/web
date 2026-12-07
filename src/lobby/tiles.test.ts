// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';

import type { Offer } from './protocol';
import { ownTile, tileCounts } from './tiles';

const offer = (id: string, control: string, extra: Partial<Offer> = {}): Offer => ({
  offer_id: id,
  creator: { kind: 'user', id: `u-${id}`, display_name: id },
  control,
  color: 'random',
  access: 'all',
  created_at: '2026-12-07T12:00:00Z',
  expires_at: '2026-12-07T12:10:00Z',
  ...extra,
});

describe('tile counters', () => {
  it('L-161: counts the games a tile joins, by control', () => {
    const a = offer('A', '3');
    const b = offer('B', '3', { color: 'white' });
    const c = offer('C', '3');
    const restricted = offer('R', '3', { access: 'registered' });
    const other = offer('D', '5+5');
    expect(tileCounts([a, b, c, restricted, other])).toEqual(
      new Map([
        ['3', 2],
        ['5+5', 1],
      ]),
    );
    // A disconnected: the server removes the hidden game from the list.
    expect(tileCounts([b, c, restricted, other]).get('3')).toBe(1);
    expect(tileCounts([]).get('3')).toBeUndefined();
  });

  it('L-161: the own waiting game marks its tile', () => {
    expect(ownTile(offer('C', '3'))).toBe('3');
    expect(ownTile(offer('C', '3', { color: 'black' }))).toBeNull(); // not a tile game (L-157)
    expect(ownTile(offer('C', '3', { access: 'registered' }))).toBeNull();
    expect(ownTile(null)).toBeNull();
  });
});
