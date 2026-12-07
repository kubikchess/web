// SPDX-License-Identifier: GPL-3.0-or-later
// Browser speed values, sent in reports to POST /metrics/web (platform NFR-24, docs/api.md).
// No cookies, no ids, nothing kept between pages: a lost report is lost.

export type Screen =
  | 'lobby'
  | 'create'
  | 'game'
  | 'rules'
  | 'about'
  | 'legal'
  | 'auth'
  | 'history';
export type Kind = 'page_load' | 'screen_ready' | 'command' | 'interaction';

export interface WebValue {
  kind: Kind;
  key: string; // a screen or a command type
  ms: number;
}

/** Sends one report body; resolves with the HTTP status. */
export type PostReport = (body: string) => Promise<number>;

// The server's defaults (DICECHESS_WEB_METRICS_MAX_VALUES, _MAX_MS): a report breaking them
// would be refused whole.
export const MAX_VALUES = 50;
export const MAX_MS = 120_000;
const INTAKE_OFF = 404;

export class Reporter {
  private queue: WebValue[] = [];
  private off = false;
  private readonly post: PostReport;
  private readonly maxValues: number;

  constructor(post: PostReport, maxValues = MAX_VALUES) {
    this.post = post;
    this.maxValues = maxValues;
  }

  add(value: WebValue): void {
    if (this.off || !Number.isFinite(value.ms) || value.ms > MAX_MS) return;
    this.queue.push({ ...value, ms: Math.max(0, Math.round(value.ms)) });
    if (this.queue.length >= this.maxValues) this.flush();
  }

  /** Sends the queued values once; a failure is not retried. */
  flush(): void {
    if (this.off || this.queue.length === 0) return;
    const values = this.queue.splice(0, this.maxValues);
    this.post(JSON.stringify({ values })).then(
      (status) => {
        if (status !== INTAKE_OFF) return;
        this.off = true; // until the page is loaded again
        this.queue = [];
      },
      () => undefined,
    );
  }
}
