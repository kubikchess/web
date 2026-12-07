// SPDX-License-Identifier: GPL-3.0-or-later
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate } from 'react-router';

import { authApi } from '../authApi';
import { useAuth } from '../auth/context';
import { useAction } from '../auth/useAction';
import { LEGAL_PAGES } from '../legalApi';

/**
 * «Играть как гость» with the notice next to it: pressing the button accepts the user agreement
 * (GST-09); nothing is recorded. On the home page and at the bottom of the login card.
 */
export function GuestEntry({ primary = false, extra, className }: { primary?: boolean; extra?: ReactNode; className?: string }) {
  const { t } = useTranslation();
  const { setParticipant } = useAuth();
  const navigate = useNavigate();
  const { busy, error, run } = useAction();

  const play = () =>
    void run(async () => {
      setParticipant(await authApi.guest());
      void navigate('/');
    });

  return (
    <div className={className ? `guest-entry ${className}` : 'guest-entry'}>
      <div className="actions">
        <button type="button" className={primary ? 'big' : 'secondary big'} onClick={play} disabled={busy}>
          {t('auth.playAsGuest')}
        </button>
        {extra}
      </div>
      <p className="legal-notice" data-testid="guest-terms-notice">
        {t('auth.guestTermsNotice')} <Link to={LEGAL_PAGES.terms}>{t('auth.guestTermsLink')}</Link>.
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
