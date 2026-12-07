// SPDX-License-Identifier: GPL-3.0-or-later
import { useTranslation } from 'react-i18next';

import type { ColorName } from '../api';
import { initial } from './players';

interface PlayerBarProps {
  color: ColorName;
  name: string;
  /** The letter source when `name` carries a prefix such as «Вы ·». */
  letterOf?: string;
  /** No clock in hot-seat. */
  time?: string;
  running: boolean;
  low?: boolean;
  /** Seconds added per round, shown on the own bar only; 0 shows nothing. */
  increment?: number;
}

/** A player: the letter square, the name and colour, the clock (decision 6). */
export function PlayerBar({ color, name, letterOf, time, running, low = false, increment = 0 }: PlayerBarProps) {
  const { t } = useTranslation();
  const classes = ['player-bar', running ? 'running' : '', low ? 'low' : ''].join(' ').trim();
  const side = t(`side.${color}`).toLowerCase();
  return (
    <div className={classes} data-testid={`clock-${color}`} data-running={running}>
      <span className="player-letter" aria-hidden="true">
        {initial(letterOf ?? name)}
      </span>
      <span className="player-info">
        <span className="player-name">{name}</span>
        {name.toLowerCase() !== side && (
          <span className="player-meta">
            {increment > 0 ? `${side} · ${t('game.increment', { seconds: increment })}` : side}
          </span>
        )}
      </span>
      {time !== undefined && <span className="clock-time">{time}</span>}
    </div>
  );
}
