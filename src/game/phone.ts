// SPDX-License-Identifier: GPL-3.0-or-later
// The game screen on a phone (redesign-site, decision 7; rules-help «Краткие правила на телефоне»).

import type { RematchStatus } from '../lobby/protocol';
import { RULE_SUMMARY_IDS, type RuleSummaryId } from '../rules/summary';

/** Below this width the game screen takes the phone layout (styles.css uses the same value). */
export const PHONE_QUERY = '(max-width: 759px)';

/** The number on the «Правила» button: the highlighted item's index in the short rules plus one. */
export function ruleBadge(highlight: RuleSummaryId | null | undefined): number | null {
  if (!highlight) return null;
  return RULE_SUMMARY_IDS.indexOf(highlight) + 1;
}

/**
 * What the strip next to the dice shows: the hint about a forbidden move, an error, a notice
 * (a draw or new-game offer, a skipped round), else the state of the round.
 */
export function stripShows(present: { hint: boolean; error: boolean; notice: boolean }) {
  if (present.hint) return 'hint';
  if (present.error) return 'error';
  if (present.notice) return 'notice';
  return 'status';
}

/** Buttons after the end (GS-14...GS-18): another game and the lobby, or the answer to an offer. */
export function finishedButtons(rematch: RematchStatus | null): ('rematch' | 'leave' | 'accept' | 'decline')[] {
  if (rematch === 'received') return ['accept', 'decline'];
  if (rematch === 'available' || rematch === 'opponent_left') return ['rematch', 'leave'];
  return ['leave'];
}
