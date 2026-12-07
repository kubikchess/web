// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';

import { CommandTimer } from './commands';
import { type BrowserEnv, startMetrics } from './env';
import { type PostReport, Reporter, type WebValue } from './reporter';
import { ScreenMetrics } from './screens';

interface Sent {
  values: WebValue[];
}

function recorder(status = 204) {
  const sent: Sent[] = [];
  let fail = false;
  const post: PostReport = (body) => {
    sent.push(JSON.parse(body) as Sent);
    return fail ? Promise.reject(new Error('offline')) : Promise.resolve(status);
  };
  return {
    sent,
    post,
    failNext: () => {
      fail = true;
    },
  };
}

const flushPromises = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('reporter', () => {
  it('sends the queued values in one report and only when there are values', async () => {
    const r = recorder();
    const reporter = new Reporter(r.post);
    reporter.flush();
    reporter.add({ kind: 'page_load', key: 'rules', ms: 812.4 });
    reporter.add({ kind: 'command', key: 'move', ms: 120 });
    reporter.flush();
    await flushPromises();

    expect(r.sent).toEqual([
      {
        values: [
          { kind: 'page_load', key: 'rules', ms: 812 },
          { kind: 'command', key: 'move', ms: 120 },
        ],
      },
    ]);
  });

  it('sends at once when a report is full', async () => {
    const r = recorder();
    const reporter = new Reporter(r.post, 2);
    reporter.add({ kind: 'command', key: 'move', ms: 1 });
    reporter.add({ kind: 'command', key: 'move', ms: 2 });
    await flushPromises();

    expect(r.sent).toHaveLength(1);
  });

  it('drops values the server would refuse instead of losing the whole report', () => {
    const r = recorder();
    const reporter = new Reporter(r.post);
    reporter.add({ kind: 'screen_ready', key: 'lobby', ms: 200_000 }); // a tab left in the background
    reporter.add({ kind: 'screen_ready', key: 'lobby', ms: Number.NaN });
    reporter.add({ kind: 'screen_ready', key: 'lobby', ms: -5 });
    reporter.flush();

    expect(r.sent).toEqual([{ values: [{ kind: 'screen_ready', key: 'lobby', ms: 0 }] }]);
  });

  it('L-145: a failed report is not sent again and nothing is stored in the browser', async () => {
    const touched: string[] = [];
    const storage = new Proxy(
      {},
      {
        get: (_, name) => {
          touched.push(String(name));
          return undefined;
        },
      },
    );
    const globals = globalThis as Record<string, unknown>;
    globals.localStorage = storage;
    globals.sessionStorage = storage;
    try {
      const r = recorder();
      r.failNext();
      const reporter = new Reporter(r.post);
      reporter.add({ kind: 'command', key: 'move', ms: 10 });
      reporter.flush();
      await flushPromises();
      reporter.flush();
      await flushPromises();

      expect(r.sent).toHaveLength(1);
      expect(touched).toEqual([]);
    } finally {
      delete globals.localStorage;
      delete globals.sessionStorage;
    }
  });

  it('404 turns the reports off until the page is loaded again', async () => {
    const r = recorder(404);
    const reporter = new Reporter(r.post);
    reporter.add({ kind: 'command', key: 'move', ms: 10 });
    reporter.flush();
    await flushPromises();
    reporter.add({ kind: 'command', key: 'move', ms: 10 });
    reporter.flush();
    await flushPromises();

    expect(r.sent).toHaveLength(1);
  });
});

describe('screens', () => {
  function screens(loadEnd: number | null = 900) {
    const r = recorder();
    const reporter = new Reporter(r.post);
    let now = 0;
    const pageLoad = { onLoad: (done: (ms: number) => void) => loadEnd !== null && done(loadEnd) };
    const metrics = new ScreenMetrics(reporter, () => now, pageLoad);
    return {
      metrics,
      at: (ms: number) => {
        now = ms;
      },
      values: () => {
        reporter.flush();
        return r.sent.flatMap((s) => s.values);
      },
    };
  }

  it('L-141: the page load counts for the first screen, readiness for every screen', () => {
    const s = screens();
    s.at(150);
    s.metrics.opened('rules');
    s.at(300);
    s.metrics.ready('rules');
    s.at(5000);
    s.metrics.opened('lobby'); // a link inside the site: no page load
    s.at(5400);
    s.metrics.ready('lobby');

    expect(s.values()).toEqual([
      { kind: 'page_load', key: 'rules', ms: 900 },
      { kind: 'screen_ready', key: 'rules', ms: 300 }, // from the navigation start
      { kind: 'screen_ready', key: 'lobby', ms: 400 },
    ]);
  });

  it('L-141: the create screen of the lobby is a screen of its own', () => {
    const s = screens(null);
    s.metrics.opened('lobby');
    s.at(200);
    s.metrics.ready('lobby');
    s.at(1000);
    s.metrics.opened('create'); // the same page and connection, another screen
    s.at(1030);
    s.metrics.ready('create');

    expect(s.values()).toEqual([
      { kind: 'screen_ready', key: 'lobby', ms: 200 },
      { kind: 'screen_ready', key: 'create', ms: 30 },
    ]);
  });

  it('readiness counts once per showing; opening the same screen again changes nothing', () => {
    const s = screens(null);
    s.metrics.opened('lobby');
    s.at(100);
    s.metrics.opened('lobby'); // StrictMode runs effects twice
    s.at(250);
    s.metrics.ready('lobby');
    s.metrics.ready('lobby');
    s.metrics.ready('game'); // not the shown screen

    expect(s.values()).toEqual([{ kind: 'screen_ready', key: 'lobby', ms: 250 }]);
  });

  it('the longest interaction delay of a showing is sent when the screen changes or hides', () => {
    const s = screens(null);
    s.metrics.opened('lobby');
    s.metrics.interaction(40);
    s.metrics.interaction(120);
    s.metrics.interaction(60);
    s.metrics.opened('game');
    s.metrics.interaction(30);
    s.metrics.hidden();
    s.metrics.hidden();

    expect(s.values().filter((v) => v.kind === 'interaction')).toEqual([
      { kind: 'interaction', key: 'lobby', ms: 120 },
      { kind: 'interaction', key: 'game', ms: 30 },
    ]);
  });
});

describe('commands', () => {
  it('L-143: the reply time of a command counts; a command lost with the connection does not', () => {
    const r = recorder();
    const reporter = new Reporter(r.post);
    let now = 100;
    const timer = new CommandTimer(reporter, () => now);
    timer.sent('1', 'move');
    now = 220;
    timer.answered('1');
    timer.answered('1'); // a repeated reply
    timer.sent('2', 'move');
    timer.dropped(); // the connection is lost
    now = 400;
    timer.answered('2');
    reporter.flush();

    expect(r.sent.flatMap((s) => s.values)).toEqual([{ kind: 'command', key: 'move', ms: 120 }]);
  });
});

describe('start in the browser', () => {
  function env(pathname: string, events = true) {
    const listeners = new Map<string, () => void>();
    const timers: (() => void)[] = [];
    const observed: ((ms: number) => void)[] = [];
    const posts: { url: string; init: RequestInit }[] = [];
    const browser: BrowserEnv = {
      pathname: () => pathname,
      now: () => 1000,
      on: (event, listener) => listeners.set(event, listener),
      hidden: () => true,
      every: (_, task) => {
        timers.push(task);
      },
      fetch: (url, init) => {
        posts.push({ url, init });
        return Promise.resolve({ status: 204 });
      },
      observeInteractions: events
        ? (listener) => {
            observed.push(listener);
            return true;
          }
        : () => false,
      onPageLoad: (done) => done(500),
    };
    return { browser, listeners, timers, observed, posts };
  }

  it('sends with keepalive and without cookies, on the timer and when the page hides', async () => {
    const e = env('/');
    const metrics = startMetrics(e.browser);
    metrics.opened('lobby');
    e.timers[0]?.();
    metrics.ready('lobby');
    e.listeners.get('visibilitychange')?.();
    await flushPromises();

    expect(e.posts).toHaveLength(2);
    expect(e.posts[0]?.url).toBe('/metrics/web');
    expect(e.posts[0]?.init).toMatchObject({ method: 'POST', keepalive: true, credentials: 'omit' });
  });

  it('L-142: nothing is measured or sent on the hot-seat page', async () => {
    const e = env('/hot-seat');
    const metrics = startMetrics(e.browser);
    metrics.opened('game');
    metrics.ready('game');
    e.observed.forEach((listener) => listener(300));
    e.timers.forEach((task) => task());
    e.listeners.forEach((listener) => listener());
    await flushPromises();

    expect(e.posts).toEqual([]);
    expect(e.timers).toEqual([]);
  });

  it('L-144: without the interaction measurement the other values are still sent', async () => {
    const e = env('/', false);
    const metrics = startMetrics(e.browser);
    metrics.opened('lobby');
    metrics.ready('lobby');
    e.listeners.get('visibilitychange')?.();
    await flushPromises();

    const values = e.posts.flatMap((p) => (JSON.parse(p.init.body as string) as Sent).values);
    expect(values.map((v) => v.kind)).toEqual(['page_load', 'screen_ready']);
  });
});
