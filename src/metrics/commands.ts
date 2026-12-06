// SPDX-License-Identifier: GPL-3.0-or-later
// Time from a /ws command to its reply, as the player sees it (NFR-24).

import type { Reporter } from './reporter';

export interface CommandTiming {
  sent: (requestId: string, type: string) => void;
  answered: (requestId: string) => void;
  /** The connection is lost: commands without a reply are not counted. */
  dropped: () => void;
}

export const NO_COMMAND_TIMING: CommandTiming = {
  sent: () => undefined,
  answered: () => undefined,
  dropped: () => undefined,
};

export class CommandTimer implements CommandTiming {
  private readonly waiting = new Map<string, { type: string; at: number }>();
  private readonly reporter: Reporter;
  private readonly now: () => number;

  constructor(reporter: Reporter, now: () => number) {
    this.reporter = reporter;
    this.now = now;
  }

  sent(requestId: string, type: string): void {
    this.waiting.set(requestId, { type, at: this.now() });
  }

  answered(requestId: string): void {
    const command = this.waiting.get(requestId);
    if (!command) return;
    this.waiting.delete(requestId);
    this.reporter.add({ kind: 'command', key: command.type, ms: this.now() - command.at });
  }

  dropped(): void {
    this.waiting.clear();
  }
}
