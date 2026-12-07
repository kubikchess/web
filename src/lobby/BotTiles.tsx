// SPDX-License-Identifier: GPL-3.0-or-later
// Games against the computer (bot): the color and a tile per control of its list (PAR-07).

import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { CLASSIC3 } from '../rules/profile';
import type { CreatorColor } from './protocol';

const BOT_COLORS: readonly CreatorColor[] = ['random', 'white', 'black'];

export function BotTiles({ disabled, onPick }: { disabled: boolean; onPick: (control: string, color: CreatorColor) => void }) {
  const { t } = useTranslation();
  const [color, setColor] = useState<CreatorColor>('random');
  return (
    <fieldset className="bot-games" data-testid="bot-game" disabled={disabled}>
      <legend className="visually-hidden">{t('lobby.botTitle')}</legend>
      <div className="choice-row" role="group" aria-label={t('lobby.botColorLabel')}>
        {BOT_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            className={`chip${color === c ? ' on' : ''}`}
            data-testid={`bot-color-${c}`}
            aria-pressed={color === c}
            onClick={() => setColor(c)}
          >
            {t(`lobby.botColor.${c}`)}
          </button>
        ))}
      </div>
      <div className="bot-tiles">
        {CLASSIC3.botTimeControls.map((control) => (
          <button
            key={control}
            type="button"
            className="tile bot-tile"
            data-testid={`bot-tile-${control}`}
            onClick={() => onPick(control, color)}
          >
            <span className="tile-control">{control.replace('+', ' + ')}</span>
            <span className="tile-sub">{t('lobby.botIncrement', { seconds: control.split('+')[1] ?? '' })}</span>
          </button>
        ))}
      </div>
      <p className="note">{t('lobby.botNote')}</p>
    </fieldset>
  );
}
