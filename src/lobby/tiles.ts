// SPDX-License-Identifier: GPL-3.0-or-later
// Counters of the quick play tiles (matchmaking, L-161), derived from the list of games.

import type { Offer } from './protocol';

/** A game a tile joins: random color, open to all (L-159). */
export function joinsTile(offer: Pick<Offer, 'color' | 'access'>): boolean {
  return offer.color === 'random' && offer.access === 'all';
}

/**
 * Waiting games each tile would join, by control. The list holds only visible games without the
 * own one, so a hidden game and the own game are not counted.
 */
export function tileCounts(offers: readonly Offer[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const offer of offers) {
    if (joinsTile(offer)) counts.set(offer.control, (counts.get(offer.control) ?? 0) + 1);
  }
  return counts;
}

/** The control of the tile with the own waiting game, which shows "вы"; null if none. */
export function ownTile(own: Offer | null | undefined): string | null {
  return own && joinsTile(own) ? own.control : null;
}
