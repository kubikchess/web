// SPDX-License-Identifier: GPL-3.0-or-later
import { createContext, useContext } from 'react';

/** True inside a phone layer: the record and the short rules show open, without their toggle. */
export const InSheet = createContext(false);

export function useInSheet(): boolean {
  return useContext(InSheet);
}
