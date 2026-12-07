// SPDX-License-Identifier: GPL-3.0-or-later
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import illustration from '../assets/illustration.svg';
import { useAuth } from '../auth/context';
import { AUTH_TABS, type AuthTab } from './auth';
import { GuestEntry } from './GuestEntry';

const TABS: readonly AuthTab[] = ['login', 'register'];

/**
 * Login and registration as two tabs of one card; a tab changes the address without growing the
 * history (site-pages, L-176). The guest entry is at the bottom (L-177), the illustration beside.
 */
export function AuthCard({ tab, children }: { tab: AuthTab; children: ReactNode }) {
  const { t } = useTranslation();
  const { participant } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="auth-layout">
      <section className="card auth-card">
        <div className="tabs" role="tablist" aria-label={t('auth.tabsLabel')}>
          {TABS.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`tab-${key}`}
              aria-selected={key === tab}
              aria-controls="auth-panel"
              data-testid={`tab-${key}`}
              onClick={() => {
                if (key !== tab) void navigate(AUTH_TABS[key], { replace: true });
              }}
            >
              {t(key === 'login' ? 'auth.tabLogin' : 'auth.tabRegister')}
            </button>
          ))}
        </div>
        <div className="auth-body" role="tabpanel" id="auth-panel" aria-labelledby={`tab-${tab}`}>
          {children}
        </div>
        {!participant && <GuestEntry className="auth-guest" />}
      </section>
      <img
        className="auth-illustration"
        src={illustration}
        alt={t('home.illustrationAlt')}
        width={1070}
        height={856}
        loading="lazy"
        decoding="async"
      />
    </div>
  );
}
