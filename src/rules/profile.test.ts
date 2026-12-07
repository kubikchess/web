// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';

import { CLASSIC3, controlsOf, modeOf, rulesTextValues } from './profile';

describe('time controls of the profile (clock)', () => {
  it('groups the controls of people by mode in tile order', () => {
    expect(controlsOf('bullet')).toEqual(['1+1', '3', '3+3']);
    expect(controlsOf('blitz')).toEqual(['5', '5+5', '5+10']);
    expect(controlsOf('rapid')).toEqual(['10', '10+10', '30']);
  });

  it('gives the computer its own controls, all with an increment', () => {
    expect(CLASSIC3.botTimeControls).toEqual(['3+3', '3+10', '5+5', '5+10']);
  });

  it('knows the mode of a control of the list only', () => {
    expect(modeOf('3+3')).toBe('bullet');
    expect(modeOf('5')).toBe('blitz');
    expect(modeOf('30')).toBe('rapid');
    expect(modeOf('3+7')).toBeNull();
  });

  it('puts the lists into the rules text', () => {
    expect(rulesTextValues()).toMatchObject({
      bulletControls: '1+1, 3, 3+3',
      blitzControls: '5, 5+5, 5+10',
      rapidControls: '10, 10+10, 30',
      botControls: '3+3, 3+10, 5+5, 5+10',
    });
  });
});
