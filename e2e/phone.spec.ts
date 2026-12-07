// SPDX-License-Identifier: GPL-3.0-or-later
// Lobby and game on a phone (NFR-15): run in the iphone and android projects only (@phone).
// The game is against the computer: not a tile, so the two phone projects do not meet.
import { expect, type Page, test } from '@playwright/test';

import { tapMove } from './board';
import { verifiedPlayer } from './users';

const ROUND_TIMEOUT_MS = 20_000;

/** Own moves seen in WebSocket frames: the allowed moves of the latest round message. */
function watch(page: Page): { color: string | null; allowed: string[]; ownMoves: number } {
  const seen = { color: null as string | null, allowed: [] as string[], ownMoves: 0 };
  page.on('websocket', (socket) => {
    socket.on('framereceived', (frame) => {
      const message = JSON.parse(String(frame.payload)) as Record<string, unknown>;
      if (message.type === 'game_started') seen.color = String(message.color);
      if (message.type === 'round_rolled' || message.type === 'move_made') {
        seen.allowed = Array.isArray(message.allowed_moves) ? (message.allowed_moves as string[]) : [];
        if (message.type === 'move_made' && message.color === seen.color) seen.ownMoves += 1;
      }
    });
  });
  return seen;
}

async function asGuest(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Играть как гость' }).click();
  await expect(page.getByTestId('quick-play')).toBeVisible();
}

/** No horizontal page scroll. */
async function fitsWidth(page: Page): Promise<boolean> {
  // A string: the e2e tsconfig has no DOM types.
  return page.evaluate<boolean>('document.documentElement.scrollWidth <= document.documentElement.clientWidth');
}

/** The element lies within the screen width. */
async function inWidth(page: Page, selector: ReturnType<Page['locator']>): Promise<void> {
  const box = await selector.boundingBox();
  const width = page.viewportSize()?.width;
  if (!box || !width) throw new Error('no box or viewport');
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(width + 1); // subpixel rounding
}

test('L-051: the lobby fits a phone screen', { tag: '@phone' }, async ({ page }) => {
  // The home page with the guest notice (GST-09) fits too.
  await page.goto('/');
  await inWidth(page, page.getByTestId('guest-terms-notice'));
  await inWidth(page, page.getByTestId('footer-about'));
  expect(await fitsWidth(page)).toBe(true);

  // The About page with the source link (NFR-17) fits as well.
  await page.getByTestId('footer-about').click();
  await inWidth(page, page.getByTestId('about-source'));
  expect(await fitsWidth(page)).toBe(true);
  await page.goto('/');

  await asGuest(page);

  // One column (redesign-lobby, decision 8): quick play, the computer, the list.
  const ids = ['quick-play', 'bot-game', 'game-list'];
  // Boxes are relative to the viewport: measure all of them at one scroll position.
  const tops = await Promise.all(ids.map(async (id) => (await page.getByTestId(id).boundingBox())?.y ?? Number.NaN));
  for (const id of ids) {
    await page.getByTestId(id).scrollIntoViewIfNeeded();
    await expect(page.getByTestId(id)).toBeVisible();
    await inWidth(page, page.getByTestId(id));
  }
  expect(tops[0]).toBeLessThan(tops[1] ?? Number.NaN);
  expect(tops[1]).toBeLessThan(tops[2] ?? Number.NaN);
  for (const tile of await page.locator('[data-testid^="tile-"]').all()) await inWidth(page, tile);
  expect(await fitsWidth(page)).toBe(true);
});

// rules-help, scenario «Шапка на телефоне»: the longest header — a signed-in player (NFR-15).
test('the header of a signed-in player with the rules link fits a phone', { tag: '@phone' }, async ({ page }) => {
  await verifiedPlayer(page);
  await page.goto('/');
  const header = page.locator('.site-header');
  for (const item of [
    header.getByTestId('nav-rules'),
    header.getByRole('link', { name: 'История' }),
    header.getByTestId('participant-name'),
    header.getByRole('button', { name: 'Выйти' }),
  ]) {
    await expect(item).toBeVisible();
    await inWidth(page, item);
  }
  expect(await fitsWidth(page)).toBe(true);

  // The rules page itself fits too.
  await header.getByTestId('nav-rules').click();
  await expect(page.getByTestId('rules-page')).toBeVisible();
  expect(await fitsWidth(page)).toBe(true);
});

test('L-052: a game on a phone fits the screen and takes a move by tap', { tag: '@phone' }, async ({ page }) => {
  const seen = watch(page);
  await asGuest(page);
  await page.getByTestId('bot-color-white').click();
  await page.getByTestId('bot-tile-3+3').click();
  await expect(page.getByTestId('opponent-name')).toHaveText('Компьютер');

  // A round can be skipped when no rolled piece can move: wait for one with moves.
  const ownRound = page.getByTestId('game-status').filter({ hasText: 'Ваш ход' });
  await expect.poll(async () => (await ownRound.count()) === 1 && seen.allowed.length > 0, {
    timeout: ROUND_TIMEOUT_MS,
  }).toBe(true);

  await inWidth(page, page.getByTestId('board'));
  await expect(page.getByTestId('die').first()).toBeVisible();
  await inWidth(page, page.locator('aside.panel'));
  expect(await fitsWidth(page)).toBe(true);

  await tapMove(page, seen.allowed);
  await expect.poll(() => seen.ownMoves).toBe(1);
  await expect(page.getByTestId('game-error')).toHaveCount(0);

  // The buttons after the game fit too (GS-14).
  await page.getByTestId('resign').click();
  await page.getByTestId('resign-confirm').click();
  for (const id of ['rematch', 'leave-game']) {
    await expect(page.getByTestId(id)).toBeVisible();
    await inWidth(page, page.getByTestId(id));
  }
  expect(await fitsWidth(page)).toBe(true);
});
