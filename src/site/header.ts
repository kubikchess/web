// SPDX-License-Identifier: GPL-3.0-or-later
// Items of the site header by role (site-pages: «Шапка сайта», L-173, L-174, L-175).

import type { Participant } from '../authApi';

/** A link, the participant's name or the logout button, in header order. */
export type HeaderItem = 'play' | 'rules' | 'history' | 'about' | 'hotSeat' | 'name' | 'login' | 'logout';

/**
 * Header items: a registered user plays, reads the rules and the history; a guest may also sign in;
 * a visitor without a session sees the rules, the about page and «Войти». The hot-seat link exists
 * only in development (OQ-041).
 */
export function headerItems(participant: Participant | null, dev = false): HeaderItem[] {
  const items: HeaderItem[] = [];
  if (participant) items.push('play');
  items.push('rules');
  if (participant?.kind === 'user') items.push('history');
  items.push('about');
  if (dev) items.push('hotSeat');
  if (participant) items.push('name');
  if (participant?.kind !== 'user') items.push('login');
  if (participant) items.push('logout');
  return items;
}
