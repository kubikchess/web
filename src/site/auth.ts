// SPDX-License-Identifier: GPL-3.0-or-later
// Login and registration: two tabs of one card (site-pages, L-176).

export const AUTH_TABS = { login: '/login', register: '/register' } as const;

export type AuthTab = keyof typeof AUTH_TABS;

/** The tab an address opens; the login tab for any other address. */
export function tabOf(pathname: string): AuthTab {
  return pathname === AUTH_TABS.register ? 'register' : 'login';
}
