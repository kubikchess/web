// SPDX-License-Identifier: GPL-3.0-or-later
// The create screen (open-games, L-164): control, color and access of a new waiting game.

import { type ReactNode, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import { type Access, ACCESSES, type Command, type CreatorColor } from '../lobby/protocol';
import { controlsOf, modeOf, TIME_MODES } from '../rules/profile';

export const CREATE_PATH = '/create';
const DEFAULT_CONTROL = '5+5'; // as in the mockup (redesign-lobby, assumption 4)
const COLORS: readonly CreatorColor[] = ['white', 'black', 'random'];

interface Props {
  disabled: boolean;
  error: ReactNode;
  onCreate: (command: Extract<Command, { type: 'game_create' }>) => void;
}

export function CreateGamePage({ disabled, error, onCreate }: Props) {
  const { t } = useTranslation();
  const [control, setControl] = useState(DEFAULT_CONTROL);
  const [color, setColor] = useState<CreatorColor>('random');
  const [access, setAccess] = useState<Access>('all');
  const mode = modeOf(control);

  return (
    <section className="page create-page">
      <div className="create-head">
        <h1>{t('create.title')}</h1>
        <Link to="/" data-testid="back-to-lobby">
          {t('create.back')}
        </Link>
      </div>
      {error}

      <h2>{t('create.controlTitle')}</h2>
      <div className="tiles" role="group" aria-label={t('create.controlTitle')}>
        {TIME_MODES.map((m) =>
          controlsOf(m).map((c) => (
            <button
              key={c}
              type="button"
              className={`tile${c === control ? ' mine' : ''}`}
              data-testid={`create-tile-${c}`}
              aria-pressed={c === control}
              onClick={() => setControl(c)}
            >
              <span className="tile-control">{c.replace('+', ' + ')}</span>
              <span className="tile-sub">{t(`lobby.mode.${m}`)}</span>
            </button>
          )),
        )}
      </div>

      <h2>{t('create.colorTitle')}</h2>
      <div className="choice-row" role="group" aria-label={t('create.colorTitle')}>
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            className={`color-choice${c === color ? ' on' : ''}`}
            data-testid={`create-color-${c}`}
            aria-pressed={c === color}
            onClick={() => setColor(c)}
          >
            <span className={`color-dot ${c}`} aria-hidden="true" />
            {t(`create.color.${c}`)}
          </button>
        ))}
      </div>

      <h2>{t('create.accessTitle')}</h2>
      <div className="access-choices" role="radiogroup" aria-label={t('create.accessTitle')}>
        {ACCESSES.map((a) => (
          <label key={a} className={`access-choice${a === access ? ' on' : ''}`}>
            <input
              type="radio"
              name="access"
              value={a}
              data-testid={`create-access-${a}`}
              checked={a === access}
              onChange={() => setAccess(a)}
            />
            <span>
              <strong>{t(`create.access.${a}.label`)}</strong>
              <span className="note">{t(`create.access.${a}.hint`)}</span>
            </span>
          </label>
        ))}
      </div>

      <p className="summary" data-testid="create-summary">
        {[
          control,
          mode && t(`lobby.mode.${mode}`),
          t(`create.summaryColor.${color}`),
          t(`create.summaryAccess.${access}`),
        ]
          .filter(Boolean)
          .join(' · ')}
      </p>
      <button
        type="button"
        data-testid="create-game"
        disabled={disabled}
        onClick={() => onCreate({ type: 'game_create', control, color, access })}
      >
        {t('create.submit')}
      </button>
      <p className="note">{t('create.note')}</p>
    </section>
  );
}
