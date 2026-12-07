// SPDX-License-Identifier: GPL-3.0-or-later
// Text of a time control: "Блиц, 5+10"; a control off the list has no mode: "3+7" (clock).
import type { TFunction } from 'i18next';

import { modeOf } from '../rules/profile';

export function controlText(t: TFunction, control: string): string {
  const mode = modeOf(control);
  return mode === null ? control : `${t(`lobby.mode.${mode}`)}, ${control}`;
}
