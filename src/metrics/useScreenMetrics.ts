// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect } from 'react';

import { pageMetrics } from './index';
import type { Screen } from './reporter';

/** Marks `screen` as shown, and ready after the first paint once `ready` is true. */
export function useScreenMetrics(screen: Screen | null, ready = true): void {
  useEffect(() => {
    if (screen) pageMetrics().opened(screen);
  }, [screen]);

  useEffect(() => {
    if (!screen || !ready) return;
    const frame = window.requestAnimationFrame(() => pageMetrics().ready(screen));
    return () => window.cancelAnimationFrame(frame);
  }, [screen, ready]);
}
