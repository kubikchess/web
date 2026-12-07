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
test('L-175: the header menu of a signed-in player on a phone, with the rules link', { tag: '@phone' }, async ({ page }) => {
  const nickname = await verifiedPlayer(page);
  await page.goto('/');
  const header = page.locator('.site-header');
  const nav = page.getByTestId('site-nav');
  // Closed: only the logo and the menu button.
  await expect(header.getByTestId('brand')).toBeVisible();
  await expect(nav).toBeHidden();
  expect(await fitsWidth(page)).toBe(true);

  await page.getByTestId('menu-button').click();
  await expect(page.getByTestId('menu-button')).toHaveAttribute('aria-expanded', 'true');
  for (const item of [
    nav.getByRole('link', { name: 'Играть' }),
    nav.getByTestId('nav-rules'),
    nav.getByRole('link', { name: 'История' }),
    nav.getByRole('link', { name: 'Об игре' }),
    nav.getByTestId('participant-name'),
    nav.getByRole('button', { name: 'Выйти' }),
  ]) {
    await expect(item).toBeVisible();
    await inWidth(page, item);
  }
  await expect(nav.getByTestId('participant-name')).toHaveText(nickname);
  expect(await fitsWidth(page)).toBe(true);

  // Escape closes the menu; a chosen item opens its page and closes the menu.
  await page.keyboard.press('Escape');
  await expect(nav).toBeHidden();
  await page.getByTestId('menu-button').click();
  await nav.getByTestId('nav-rules').click();
  await expect(page.getByTestId('rules-page')).toBeVisible();
  await expect(nav).toBeHidden();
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
  for (const id of ['clock-black', 'clock-white', 'open-record', 'resign']) await inWidth(page, page.getByTestId(id));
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

/** A guest plays white against the computer on the phone and waits for an own round with moves. */
async function ownBotRound(page: Page) {
  const seen = watch(page);
  await asGuest(page);
  await page.getByTestId('bot-color-white').click();
  await page.getByTestId('bot-tile-3+3').click();
  await expect(page.getByTestId('opponent-name')).toHaveText('Компьютер');
  await expect.poll(() => seen.color === 'white' && seen.allowed.length > 0 && seen.ownMoves === 0, {
    timeout: ROUND_TIMEOUT_MS,
  }).toBe(true);
  return seen;
}

test.describe('375 x 635 (iPhone 11 Pro in Safari with the browser bar)', () => {
  test.use({ viewport: { width: 375, height: 635 } });

  test('L-168: everything for a move fits without scrolling', { tag: '@phone' }, async ({ page }) => {
    const seen = await ownBotRound(page);
    expect(await page.evaluate<number>('window.scrollY')).toBe(0);
    const height = 635;
    const items = [
      page.getByTestId('clock-black'),
      page.getByTestId('board'),
      page.getByTestId('die').nth(0),
      page.getByTestId('die').nth(1),
      page.getByTestId('die').nth(2),
      page.getByTestId('clock-white'),
      page.getByTestId('open-record'),
      page.getByTestId('open-rules'),
      page.getByTestId('offer-draw'),
      page.getByTestId('resign'),
    ];
    for (const item of items) {
      await expect(item).toBeVisible();
      const found = await item.boundingBox();
      if (!found) throw new Error('no box');
      expect(found.y).toBeGreaterThanOrEqual(0);
      expect(found.y + found.height).toBeLessThanOrEqual(height);
      await inWidth(page, item);
    }
    await expect(page.getByTestId('offer-draw')).toHaveAccessibleName('Ничья');
    expect(await fitsWidth(page)).toBe(true);

    // The move by tap.
    await tapMove(page, seen.allowed);
    await expect.poll(() => seen.ownMoves).toBe(1);
  });
});

test('L-180: the phone game screen top to bottom, «Ничья» in the computer round, the row after the end', { tag: '@phone' }, async ({ page }) => {
  const seen = await ownBotRound(page);
  // No «Вы играете…» line and no dice heading: colour and opponent are in the bars.
  await expect(page.locator('.game-intro')).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Кубики белых' })).toBeHidden();
  const order = [
    page.getByTestId('clock-black'),
    page.getByTestId('board'),
    page.getByTestId('die').first(),
    page.getByTestId('clock-white'),
    page.getByTestId('open-record'),
  ];
  let bottom = 0;
  for (const item of order) {
    const found = await item.boundingBox();
    if (!found) throw new Error('no box');
    expect(found.y).toBeGreaterThanOrEqual(bottom - 1);
    bottom = found.y + found.height;
  }
  await expect(page.getByTestId('clock-black')).toContainText('Компьютер');
  // The dice in a row.
  const first = await page.getByTestId('die').nth(0).boundingBox();
  const second = await page.getByTestId('die').nth(1).boundingBox();
  if (!first || !second) throw new Error('no box');
  expect(second.y).toBeCloseTo(first.y, 0);
  expect(second.x).toBeGreaterThanOrEqual(first.x + first.width);
  // The row: «Журнал», «Правила», «Ничья», «Сдаться» on one line.
  const row = [page.getByTestId('open-record'), page.getByTestId('open-rules'), page.getByTestId('offer-draw'), page.getByTestId('resign')];
  const names = ['Журнал', 'Правила', 'Ничья', 'Сдаться'];
  let right = 0;
  for (const [index, item] of row.entries()) {
    await expect(item).toHaveAccessibleName(names[index]);
    const found = await item.boundingBox();
    if (!found) throw new Error('no box');
    expect(found.x).toBeGreaterThanOrEqual(right);
    right = found.x + found.width;
  }

  // The computer's round: «Ничья» is inactive. Its round may be skipped (no moves) and is
  // short, so play own rounds until its clock is seen running together with the inactive button.
  await expect(page.getByTestId('offer-draw')).toBeEnabled();
  // Own round by the own clock: after a skip the strip shows the notice instead of the state.
  const ownRunning = async () => (await page.getByTestId('clock-white').getAttribute('data-running')) === 'true';
  const computerRound = async () =>
    (await page.getByTestId('clock-black').getAttribute('data-running')) === 'true' &&
    (await page.getByTestId('offer-draw').isDisabled());
  let seenComputer = false;
  for (let round = 0; round < 5 && !seenComputer; round++) {
    while (seen.allowed.length > 0 && (await ownRunning())) {
      const before = seen.ownMoves;
      await tapMove(page, seen.allowed);
      await expect.poll(() => seen.ownMoves).toBe(before + 1);
    }
    await expect
      .poll(async () => (await computerRound()) || ((await ownRunning()) && seen.allowed.length > 0), {
        timeout: ROUND_TIMEOUT_MS,
        intervals: [50],
      })
      .toBe(true);
    seenComputer = await computerRound();
  }
  expect(seenComputer).toBe(true);

  // After the end: a new game and «В лобби» in the row.
  await page.getByTestId('resign').tap();
  await page.getByTestId('resign-confirm').tap();
  const rematch = page.getByTestId('rematch');
  const leave = page.getByTestId('leave-game');
  await expect(rematch).toBeVisible();
  await expect(leave).toHaveText('В лобби');
  const rematchBox = await rematch.boundingBox();
  const leaveBox = await leave.boundingBox();
  const recordBox = await page.getByTestId('open-record').boundingBox();
  if (!rematchBox || !leaveBox || !recordBox) throw new Error('no box');
  expect(rematchBox.y).toBeCloseTo(recordBox.y, 0);
  expect(leaveBox.y).toBeCloseTo(recordBox.y, 0);
  expect(await fitsWidth(page)).toBe(true);
});
