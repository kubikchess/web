// SPDX-License-Identifier: GPL-3.0-or-later
// Page load, screen readiness and the longest interaction delay of a screen (NFR-24).

import type { Reporter, Screen } from './reporter';

export interface PageLoad {
  /** Calls `done` with the full load time of this page, once it is known. */
  onLoad: (done: (ms: number) => void) => void;
}

export class ScreenMetrics {
  private current: Screen | null = null;
  private openedAt = 0;
  private readyDone = false;
  private longest = 0;
  private started = false;
  private readonly reporter: Reporter;
  private readonly now: () => number;
  private readonly pageLoad: PageLoad;

  constructor(reporter: Reporter, now: () => number, pageLoad: PageLoad) {
    this.reporter = reporter;
    this.now = now;
    this.pageLoad = pageLoad;
  }

  /** A screen is shown. The first one of the page counts from the navigation start. */
  opened(screen: Screen): void {
    if (screen === this.current) return;
    this.sendInteraction();
    const first = !this.started;
    this.started = true;
    this.current = screen;
    this.openedAt = first ? 0 : this.now();
    this.readyDone = false;
    if (first) this.pageLoad.onLoad((ms) => this.reporter.add({ kind: 'page_load', key: screen, ms }));
  }

  /** The shown screen has its content; counted once per showing. */
  ready(screen: Screen): void {
    if (screen !== this.current || this.readyDone) return;
    this.readyDone = true;
    this.reporter.add({ kind: 'screen_ready', key: screen, ms: this.now() - this.openedAt });
  }

  interaction(ms: number): void {
    if (this.current) this.longest = Math.max(this.longest, ms);
  }

  /** The page is hidden: the longest delay of this showing goes out now. */
  hidden(): void {
    this.sendInteraction();
  }

  private sendInteraction(): void {
    if (this.current && this.longest > 0) {
      this.reporter.add({ kind: 'interaction', key: this.current, ms: this.longest });
    }
    this.longest = 0;
  }
}
