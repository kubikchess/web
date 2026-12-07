// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';

import { CLASSIC3, type RulesProfile } from '../rules/profile';
import { AUTH_TABS, tabOf } from './auth';
import { homeValues } from './home';

describe('home page numbers come from the rules profile', () => {
  it('L-171: dice, the number of controls, the first bullet and the last rapid control', () => {
    expect(homeValues(CLASSIC3)).toEqual({ dice: 3, count: 9, first: '1+1', last: '30' });
  });

  it('another profile changes the texts, not the code', () => {
    const profile: RulesProfile = {
      ...CLASSIC3,
      diceCount: 2,
      timeControls: [
        { mode: 'bullet', control: '2+1' },
        { mode: 'rapid', control: '15+10' },
      ],
    };
    expect(homeValues(profile)).toEqual({ dice: 2, count: 2, first: '2+1', last: '15+10' });
  });
});

describe('login and registration tabs', () => {
  it('L-176: the address picks the tab, the tab has its address', () => {
    expect(tabOf('/login')).toBe('login');
    expect(tabOf('/register')).toBe('register');
    expect(AUTH_TABS).toEqual({ login: '/login', register: '/register' });
  });

  it('any other address shows the login tab', () => {
    expect(tabOf('/somewhere')).toBe('login');
  });
});
