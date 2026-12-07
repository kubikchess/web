// SPDX-License-Identifier: GPL-3.0-or-later
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import illustration from '../assets/illustration.svg';
import { useAuth } from '../auth/context';
import { RULES_PAGE } from '../legalApi';
import { useScreenMetrics } from '../metrics/useScreenMetrics';
import { GuestEntry } from '../site/GuestEntry';
import { homeValues } from '../site/home';
import { LobbyPage } from './LobbyPage';

function Icon({ path }: { path: string }) {
  return (
    <svg aria-hidden="true" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={path} />
    </svg>
  );
}

/** The home page: the lobby with a session, the start page without one (site-pages, L-171, L-172). */
export function HomePage() {
  const { t } = useTranslation();
  const { participant, loading } = useAuth();
  useScreenMetrics(!loading && !participant ? 'auth' : null); // the lobby measures itself

  if (loading) return null;

  if (participant) {
    return <LobbyPage participant={participant} />;
  }

  const values = homeValues();
  return (
    <div className="home" data-testid="home-page">
      <section className="hero">
        <div className="hero-text">
          <h1>{t('home.title')}</h1>
          <p className="hero-intro">{t('home.intro', { dice: values.dice })}</p>
          <GuestEntry
            primary
            extra={
              <Link className="button secondary big" to="/register" data-testid="home-register">
                {t('nav.register')}
              </Link>
            }
          />
        </div>
        <img
          className="hero-illustration"
          src={illustration}
          alt={t('home.illustrationAlt')}
          width={1070}
          height={856}
          loading="lazy"
          decoding="async"
        />
      </section>
      <section className="home-cards" aria-label={t('home.cardsLabel')}>
        <div className="card home-card">
          <Icon path="M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 9v4l2.5 2.5M9 2h6M12 2v3" />
          <div>
            <h2>{t('home.quickTitle')}</h2>
            <p>{t('home.quickText', { count: values.count, first: values.first, last: values.last })}</p>
          </div>
        </div>
        <div className="card home-card">
          <Icon path="M4 11a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM12 8V4M9 13h.01M15 13h.01M9 17h6" />
          <div>
            <h2>{t('home.botTitle')}</h2>
            <p>{t('home.botText')}</p>
          </div>
        </div>
        <div className="card home-card">
          <Icon path="M8 4h8a4 4 0 0 1 4 4v8a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8a4 4 0 0 1 4-4zM9 9h.01M15 15h.01M12 12h.01" />
          <div>
            <h2>{t('home.rulesTitle')}</h2>
            <p>
              {t('home.rulesText')}{' '}
              <Link to={RULES_PAGE} data-testid="home-rules">
                {t('home.rulesLink')}
              </Link>
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
