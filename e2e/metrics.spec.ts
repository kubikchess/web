// SPDX-License-Identifier: GPL-3.0-or-later
// Browser speed values reach the server metrics (NFR-24, SEC-16).
import { expect, test } from '@playwright/test';

import { API_URL, METRICS_TOKEN } from './servers';

function count(text: string, sample: string): number {
  const line = text.split('\n').find((l) => l.startsWith(`${sample} `));
  return line ? Number(line.split(' ')[1]) : 0;
}

test('L-145, L-146: lobby and game values are sent without cookies and reach the metrics', async ({ browser, request }) => {
  const page = await (await browser.newContext()).newPage();
  const readMetrics = async () =>
    (await request.get(`${API_URL}/internal/metrics/api`, { headers: { Authorization: `Bearer ${METRICS_TOKEN}` } })).text();
  const before = await readMetrics();
  const sample = {
    lobby: 'dicechess_web_screen_ready_seconds_count{screen="lobby"}',
    game: 'dicechess_web_screen_ready_seconds_count{screen="game"}',
    command: 'dicechess_web_command_seconds_count{command="bot_game_create"}',
  };

  await page.goto('/');
  await page.getByRole('button', { name: 'Играть как гость' }).click();
  await expect(page.getByTestId('bot-game')).toBeEnabled();
  await page.locator('#bot-color').selectOption('white'); // the first dice are ours: the game is ready
  await page.getByTestId('bot-game').click();
  await expect(page.getByTestId('opponent-name')).toHaveText('Компьютер');
  await expect(page.getByTestId('game-status')).toContainText('Ваш ход');

  const sent = page.waitForRequest((r) => r.url().endsWith('/metrics/web') && r.method() === 'POST');
  // Leaving the page sends the queued values; a real navigation would hide the request from the test.
  await page.evaluate("window.dispatchEvent(new PageTransitionEvent('pagehide'))"); // e2e has no DOM types
  const report = await sent;

  const headers = await report.allHeaders();
  expect(headers.cookie).toBeUndefined();
  expect((await report.response())?.status()).toBe(204);
  const kinds = (JSON.parse(report.postData() ?? '{}') as { values: { kind: string; key: string }[] }).values.map(
    (v) => `${v.kind}:${v.key}`,
  );
  expect(kinds).toEqual(expect.arrayContaining(['screen_ready:lobby', 'screen_ready:game', 'command:bot_game_create']));
  await expect
    .poll(async () => {
      const after = await readMetrics();
      // Other tests may add values at the same time: at least ours.
      return Object.values(sample).every((name) => count(after, name) - count(before, name) >= 1);
    }, { timeout: 15_000 })
    .toBe(true);
});
