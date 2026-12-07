// SPDX-License-Identifier: GPL-3.0-or-later
// Numbers of the home page texts, from the rules profile rather than the code (site-pages, L-171).

import { CLASSIC3, type RulesProfile } from '../rules/profile';

/** The dice count, the number of controls between people, the first and the last of them. */
export function homeValues(profile: RulesProfile = CLASSIC3) {
  const controls = profile.timeControls.map((c) => c.control);
  return { dice: profile.diceCount, count: controls.length, first: controls[0], last: controls[controls.length - 1] };
}
