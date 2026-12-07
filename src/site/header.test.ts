// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';

import type { Participant } from '../authApi';
import { headerItems } from './header';

const user: Participant = { kind: 'user', id: 'u1', display_name: 'Игрок_42', role: 'player', email_verified: true };
const guest: Participant = { kind: 'guest', id: 'g1', display_name: 'Гость_7', role: null, email_verified: false };

describe('site header', () => {
  it('L-173: a registered user plays, reads rules and history, sees the name and logs out', () => {
    expect(headerItems(user)).toEqual(['play', 'rules', 'history', 'about', 'name', 'logout']);
  });

  it('an unverified account is a registered user in the header', () => {
    expect(headerItems({ ...user, email_verified: false })).toEqual(headerItems(user));
  });

  it('a guest plays and may sign in, without history', () => {
    expect(headerItems(guest)).toEqual(['play', 'rules', 'about', 'name', 'login', 'logout']);
  });

  it('L-174: a visitor without a session sees the rules, the about page and the login', () => {
    expect(headerItems(null)).toEqual(['rules', 'about', 'login']);
  });

  it('the hot-seat link only in development', () => {
    expect(headerItems(null, true)).toEqual(['rules', 'about', 'hotSeat', 'login']);
    expect(headerItems(user)).not.toContain('hotSeat');
  });
});
