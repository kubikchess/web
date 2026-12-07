// SPDX-License-Identifier: GPL-3.0-or-later
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PHONE_QUERY, stripShows } from './phone';
import { InSheet } from './sheet';
import { useMediaQuery } from './useMediaQuery';

interface GameLayoutProps {
  rules: ReactNode;
  board: ReactNode;
  /** The hint about a forbidden move; null when there is none. */
  hint: ReactNode;
  dice: ReactNode;
  /** The bar above the board on a phone: the opponent, or black in hot-seat. */
  top: ReactNode;
  status: ReactNode;
  record: ReactNode;
  /** The bar below: the player, or white in hot-seat. */
  bottom: ReactNode;
  /** Offers and a skipped round; null when there is none. */
  notice: ReactNode;
  buttons: ReactNode;
  error: ReactNode;
  /** The number of the highlighted short rule for the «Правила» button. */
  ruleBadge: number | null;
}

type Sheet = 'record' | 'rules';

/**
 * The places of the game screen, the same for an online game and hot-seat (redesign-site).
 * Wide (decision 6): the grid in styles.css puts the rules, the board, the dice and the panel by
 * window width. Phone (decision 7): the bars, the board, the dice with a strip, the buttons; the
 * record and the short rules open over the screen in a <dialog>, so the board does not move.
 */
export function GameLayout(props: GameLayoutProps) {
  const phone = useMediaQuery(PHONE_QUERY);
  return phone ? <PhoneLayout {...props} /> : <WideLayout {...props} />;
}

function WideLayout({ rules, board, hint, dice, top, status, record, bottom, notice, buttons, error }: GameLayoutProps) {
  return (
    <div className="game-layout">
      <div className="game-rules">{rules}</div>
      <div className="game-board">
        {board}
        <div aria-live="polite">{hint}</div>
      </div>
      <div className="game-dice">{dice}</div>
      <aside className="panel">
        {top}
        {status}
        {record}
        {bottom}
        <div className="game-actions">
          {notice}
          {buttons}
          {error}
        </div>
      </aside>
    </div>
  );
}

function PhoneLayout({ rules, board, hint, dice, top, status, record, bottom, notice, buttons, error, ruleBadge }: GameLayoutProps) {
  const { t } = useTranslation();
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const shows = stripShows({ hint: Boolean(hint), error: Boolean(error), notice: Boolean(notice) });
  const strip = { hint, error, notice, status }[shows];
  return (
    <div className="game-phone">
      {top}
      <div className="game-board">{board}</div>
      <div className="game-strip">
        {dice}
        <div className={`strip-text strip-${shows}`} aria-live="polite">
          {strip}
        </div>
      </div>
      {bottom}
      <div className="phone-actions">
        <button type="button" className="secondary" data-testid="open-record" onClick={() => setSheet('record')}>
          {t('game.recordButton')}
        </button>
        <button
          type="button"
          className={ruleBadge ? 'secondary rules-button flagged' : 'secondary rules-button'}
          data-testid="open-rules"
          onClick={() => setSheet('rules')}
        >
          {t('game.rulesButton')}
          {ruleBadge !== null && (
            <span className="rule-badge" data-testid="rule-badge" aria-label={t('game.ruleBadge', { number: ruleBadge })}>
              {ruleBadge}
            </span>
          )}
        </button>
        {buttons}
      </div>
      <SheetDialog open={sheet === 'record'} title={t('record.title')} onClose={() => setSheet(null)} testId="record-sheet">
        {record}
      </SheetDialog>
      <SheetDialog open={sheet === 'rules'} title={t('rules.summary.title')} onClose={() => setSheet(null)} testId="rules-sheet">
        {rules}
      </SheetDialog>
    </div>
  );
}

interface SheetDialogProps {
  open: boolean;
  title: string;
  onClose: () => void;
  testId: string;
  children: ReactNode;
}

/** A modal layer: «Закрыть», Escape and the focus on its title. */
function SheetDialog({ open, title, onClose, testId, children }: SheetDialogProps) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (open && !node.open) {
      node.showModal();
      heading.current?.focus();
    } else if (!open && node.open) {
      node.close();
    }
  }, [open]);

  return (
    // Escape fires «close» on the dialog; the state follows it.
    <dialog ref={dialog} className="sheet" data-testid={testId} aria-labelledby={`${testId}-title`} onClose={onClose}>
      <div className="sheet-head">
        <h2 id={`${testId}-title`} ref={heading} tabIndex={-1}>
          {title}
        </h2>
        <button type="button" className="secondary" onClick={onClose}>
          {t('game.closeSheet')}
        </button>
      </div>
      <div className="sheet-body">{open && <InSheet.Provider value={true}>{children}</InSheet.Provider>}</div>
    </dialog>
  );
}
