// SPDX-License-Identifier: GPL-3.0-or-later
// Player bars and the no-capture counter of the game screen (redesign-site, decision 6).

import { CLASSIC3, type RulesProfile } from '../rules/profile';

/** The letter in the square of a player bar. */
export function initial(name: string): string {
  const letter = name.trim().charAt(0);
  return letter ? letter.toLocaleUpperCase('ru') : '?';
}

/** Seconds added per round: "5+10" is 10, "10" is 0 (clock). */
export function incrementSeconds(control: string): number {
  const [, increment] = control.split('+');
  return increment === undefined ? 0 : Number(increment);
}

/**
 * «Без взятий: N из M»: N is the fifth FEN field (ADR 0005, docs/api.md), M the draw limit of the
 * rules profile, not a number in the code.
 */
export function noCaptureCounter(fen: string, profile: RulesProfile = CLASSIC3) {
  const field = fen.trim().split(/\s+/)[4];
  return { count: field === undefined ? 0 : Number(field), limit: profile.noCaptureDrawMoves };
}
