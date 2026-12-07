// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';

import { authApi } from './authApi';
import { useAuth } from './auth/context';
import { ABOUT_PAGE, LEGAL_PAGES, RULES_PAGE } from './legalApi';
import logo from './assets/kubikchess-logo.svg';
import { headerItems, type HeaderItem } from './site/header';

/** The site header: the logo, the items by role; a menu button on a phone (site-pages, NFR-25). */
function SiteHeader() {
  const { t } = useTranslation();
  const { participant, loading, refresh } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  // The menu stays open only on the page where it was opened: a chosen item closes it (L-175).
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === location.pathname;
  const setOpen = (value: boolean) => setOpenAt(value ? location.pathname : null);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const logout = async () => {
    setOpen(false);
    await authApi.logout().catch(() => undefined);
    await refresh();
    void navigate('/');
  };

  const item = (key: HeaderItem) => {
    switch (key) {
      case 'play':
        return (
          <Link key={key} to="/" data-testid="nav-play">
            {t('nav.play')}
          </Link>
        );
      case 'rules':
        return (
          <Link key={key} to={RULES_PAGE} data-testid="nav-rules">
            {t('nav.rules')}
          </Link>
        );
      case 'history':
        return (
          <Link key={key} to="/history" data-testid="nav-history">
            {t('nav.history')}
          </Link>
        );
      case 'about':
        return (
          <Link key={key} to={ABOUT_PAGE} data-testid="nav-about">
            {t('nav.about')}
          </Link>
        );
      case 'hotSeat':
        return (
          <Link key={key} to="/hot-seat">
            {t('nav.hotSeat')}
          </Link>
        );
      case 'name':
        return (
          <span key={key} className="participant" data-testid="participant-name">
            {participant?.display_name}
          </span>
        );
      case 'login':
        return (
          <Link key={key} to="/login" className="button secondary nav-login" data-testid="nav-login">
            {t('nav.login')}
          </Link>
        );
      case 'logout':
        return (
          <button key={key} type="button" className="secondary" onClick={() => void logout()}>
            {t('nav.logout')}
          </button>
        );
    }
  };

  return (
    <header className="site-header">
      <Link to="/" className="brand" data-testid="brand">
        <img src={logo} alt="KubikChess" className="brand-logo" width="96" height="48" />
      </Link>
      {!loading && (
        <>
          <button
            type="button"
            className="secondary menu-button"
            aria-expanded={open}
            aria-controls="site-nav"
            onClick={() => setOpen(!open)}
            data-testid="menu-button"
          >
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
            <span className="visually-hidden">{t('nav.menu')}</span>
          </button>
          <nav id="site-nav" className={open ? 'account open' : 'account'} data-testid="site-nav">
            {headerItems(participant, import.meta.env.DEV).map(item)}
          </nav>
        </>
      )}
    </header>
  );
}

export function Layout() {
  const { t } = useTranslation();
  const { participant } = useAuth();

  return (
    <>
      <SiteHeader />
      {participant?.kind === 'user' && !participant.email_verified && (
        <p className="banner" role="status" data-testid="verify-banner">
          {t('auth.verifyBanner')} <Link to="/resend-verification">{t('auth.resendLink')}</Link>
        </p>
      )}
      <main>
        <Outlet />
      </main>
      <footer className="site-footer" data-testid="site-footer">
        <span>© KubikChess</span>
        <Link to={LEGAL_PAGES.terms}>{t('legal.footerTerms')}</Link>
        <Link to={LEGAL_PAGES.personal_data}>{t('legal.footerConsent')}</Link>
        <Link to={LEGAL_PAGES.privacy_policy}>{t('legal.footerPrivacy')}</Link>
        <Link to={ABOUT_PAGE} data-testid="footer-about">
          {t('legal.footerAbout')}
        </Link>
      </footer>
    </>
  );
}
