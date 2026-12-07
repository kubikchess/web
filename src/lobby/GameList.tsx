// SPDX-License-Identifier: GPL-3.0-or-later
// The list of waiting games (open-games): search by nick, filter by mode, a row per game.

import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { modeOf, TIME_MODES, type TimeMode } from '../rules/profile';
import { type Offer, visibleOffers } from './protocol';

interface Props {
  offers: readonly Offer[];
  disabled: boolean;
  onAccept: (offerId: string) => void;
}

function OfferRow({ offer, disabled, onAccept }: { offer: Offer; disabled: boolean; onAccept: () => void }) {
  const { t } = useTranslation();
  const mode = modeOf(offer.control);
  const details = [offer.control, mode && t(`lobby.mode.${mode}`), t(`lobby.access.${offer.access}`)].filter(Boolean);
  return (
    <li className="offer" data-testid="offer-row">
      <span
        className={`color-dot ${offer.color}`}
        role="img"
        aria-label={t('lobby.creatorPlays', { color: t(`lobby.creatorColor.${offer.color}`) })}
      />
      <span className="offer-text">
        <span className="offer-nick">{offer.creator.display_name}</span>
        <span className="offer-details">{details.join(' · ')}</span>
      </span>
      <button type="button" className="secondary" disabled={disabled} onClick={onAccept}>
        {t('lobby.accept')}
      </button>
    </li>
  );
}

export function GameList({ offers, disabled, onAccept }: Props) {
  const { t } = useTranslation();
  const [nick, setNick] = useState('');
  const [mode, setMode] = useState<TimeMode | 'all'>('all');
  const shown = visibleOffers(offers, mode, nick);
  return (
    <>
      <label className="field">
        {t('lobby.nickLabel')}
        <input
          type="search"
          value={nick}
          placeholder={t('lobby.nickPlaceholder')}
          data-testid="nick-search"
          onChange={(e) => setNick(e.target.value)}
        />
      </label>
      <div className="choice-row" role="group" aria-label={t('lobby.filterLabel')}>
        {(['all', ...TIME_MODES] as const).map((m) => (
          <button
            key={m}
            type="button"
            className={`chip${mode === m ? ' on' : ''}`}
            data-testid={`filter-${m}`}
            aria-pressed={mode === m}
            onClick={() => setMode(m)}
          >
            {m === 'all' ? t('lobby.filterAll') : t(`lobby.mode.${m}`)}
          </button>
        ))}
      </div>
      {shown.length === 0 ? (
        <p className="muted" data-testid="no-offers">
          {t('lobby.noOffers')}
        </p>
      ) : (
        <ul className="offers">
          {shown.map((o) => (
            <OfferRow key={o.offer_id} offer={o} disabled={disabled} onAccept={() => onAccept(o.offer_id)} />
          ))}
        </ul>
      )}
    </>
  );
}
