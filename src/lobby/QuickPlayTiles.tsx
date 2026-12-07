// SPDX-License-Identifier: GPL-3.0-or-later
// Quick play tiles (matchmaking): a row per mode, a counter of the games each tile joins.

import { useTranslation } from 'react-i18next';

import { controlsOf, TIME_MODES } from '../rules/profile';
import type { Offer } from './protocol';
import { ownTile, tileCounts } from './tiles';

interface Props {
  offers: readonly Offer[];
  own: Offer | null | undefined;
  disabled: boolean;
  onPick: (control: string) => void;
}

export function QuickPlayTiles({ offers, own, disabled, onPick }: Props) {
  const { t } = useTranslation();
  const counts = tileCounts(offers);
  const mine = ownTile(own);
  return (
    <fieldset className="tiles" data-testid="quick-play" disabled={disabled}>
      <legend className="visually-hidden">{t('lobby.quickTitle')}</legend>
      {TIME_MODES.map((mode) =>
        controlsOf(mode).map((control) => {
          const count = counts.get(control) ?? 0;
          const isMine = control === mine;
          const label = isMine
            ? t('lobby.tileOwn', { control })
            : t('lobby.tileLabel', { control, mode: t(`lobby.mode.${mode}`), count });
          return (
            <button
              key={control}
              type="button"
              className={`tile${isMine ? ' mine' : ''}`}
              data-testid={`tile-${control}`}
              aria-label={label}
              aria-pressed={isMine}
              onClick={() => onPick(control)}
            >
              <span className={`tile-count${count > 0 || isMine ? ' active' : ''}`} data-testid="badge">
                {isMine ? t('lobby.you') : count}
              </span>
              <span className="tile-control">{control.replace('+', ' + ')}</span>
            </button>
          );
        }),
      )}
    </fieldset>
  );
}
