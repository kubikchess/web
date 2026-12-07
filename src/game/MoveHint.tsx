// SPDX-License-Identifier: GPL-3.0-or-later
import { useTranslation } from 'react-i18next';

import { type Hint, hintText } from './hints';

/**
 * The hint about a forbidden move (GS-12, GS-13): under the board on a wide screen, in the strip
 * by the dice on a phone, where a long text is cut and the full one is in `title`. The live region
 * is the layout's.
 */
export function MoveHint({ hint }: { hint: Hint }) {
  const { t } = useTranslation();
  const text = hintText(hint, t);
  return (
    <p className="move-hint" data-testid="move-hint" data-rule={hint.rule} title={text}>
      {text}
    </p>
  );
}
