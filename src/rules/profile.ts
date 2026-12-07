// SPDX-License-Identifier: GPL-3.0-or-later
// The rules profile classic3 for the rules text (NFR-18) and the time controls of the lobby
// forms (clock). The server owns the rules (ADR 0006); a test keeps this file equal to
// RuleProfile (L-079).
import classic3 from './classic3.json';

export type TimeMode = 'bullet' | 'blitz' | 'rapid';
export const TIME_MODES: readonly TimeMode[] = ['bullet', 'blitz', 'rapid'];

export interface RulesProfile {
  diceCount: number;
  noCaptureDrawMoves: number;
  skippedRoundsDraw: number;
  /** Controls of games between people, in tile order: "5+10" is 5 minutes and 10 s a round. */
  timeControls: readonly { mode: TimeMode; control: string }[];
  /** Controls of games with the computer, all with an increment. */
  botTimeControls: readonly string[];
}

export const CLASSIC3: RulesProfile = classic3 as RulesProfile;

/** Controls of one mode, in order. */
export function controlsOf(mode: TimeMode, profile: RulesProfile = CLASSIC3): string[] {
  return profile.timeControls.filter((c) => c.mode === mode).map((c) => c.control);
}

/** Mode of a control of the list; null for one off it (a game from before the list, like 3+7). */
export function modeOf(control: string, profile: RulesProfile = CLASSIC3): TimeMode | null {
  return profile.timeControls.find((c) => c.control === control)?.mode ?? null;
}

/** Values for i18n interpolation in the rules texts. */
export function rulesTextValues(profile: RulesProfile = CLASSIC3) {
  return {
    dice: profile.diceCount,
    drawMoves: profile.noCaptureDrawMoves,
    skipRounds: profile.skippedRoundsDraw,
    // Both sides skip in a row: one count per side (game-end, OQ-060).
    skipRoundsTotal: 2 * profile.skippedRoundsDraw,
    bulletControls: controlsOf('bullet', profile).join(', '),
    blitzControls: controlsOf('blitz', profile).join(', '),
    rapidControls: controlsOf('rapid', profile).join(', '),
    botControls: profile.botTimeControls.join(', '),
  };
}
