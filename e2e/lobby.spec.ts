// SPDX-License-Identifier: GPL-3.0-or-later
// Lobby end to end: the page, WebSocket /ws, Valkey scripts and pub/sub (redesign-lobby).
// Tests run in parallel on one lobby, and a tile joins any waiting game of its control with a
// random color open to all. Tiles here: 30 and 10+10; game.spec.ts and rematch.spec.ts use the
// others. Created games here have a chosen color, which no tile joins.
import { type Browser, expect, type Page, test } from '@playwright/test';

import { verifiedPlayer } from './users';

const PEOPLE_CONTROLS = ['1+1', '3', '3+3', '5', '5+5', '5+10', '10', '10+10', '30'];

async function guest(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto('/');
  await page.getByRole('button', { name: 'Играть как гость' }).click();
  await expect(page.getByTestId('quick-play')).toBeEnabled(); // connected to the lobby
  return page;
}

async function player(browser: Browser): Promise<{ page: Page; nickname: string }> {
  const page = await (await browser.newContext()).newPage();
  const nickname = await verifiedPlayer(page);
  await page.goto('/');
  await expect(page.getByTestId('quick-play')).toBeEnabled();
  return { page, nickname };
}

/** Controls of the tiles in `group`, in order, with the row of each (by its top). */
async function tileRows(page: Page, group: string, prefix: string): Promise<string[][]> {
  const tiles = page.locator(`${group} [data-testid^="${prefix}"]`);
  await expect(tiles).toHaveCount(PEOPLE_CONTROLS.length);
  const rows = new Map<number, string[]>();
  for (const tile of await tiles.all()) {
    const top = Math.round((await tile.boundingBox())?.y ?? -1);
    const control = (await tile.getAttribute('data-testid'))?.replace(prefix, '') ?? '';
    rows.set(top, [...(rows.get(top) ?? []), control]);
  }
  return [...rows.entries()].sort(([a], [b]) => a - b).map(([, controls]) => controls);
}

async function createGame(page: Page, control: string, color: string, access: 'all' | 'registered') {
  await page.getByTestId('create-link').click();
  await page.getByTestId(`create-tile-${control}`).click();
  await page.getByTestId(`create-color-${color}`).click();
  await page.getByTestId(`create-access-${access}`).check();
  await page.getByTestId('create-game').click();
  await expect(page.getByTestId('own-offer')).toContainText(control); // back in the lobby
}

test('L-150: the lobby and the create screen show 9 tiles, a row per mode', async ({ browser }) => {
  const { page } = await player(browser);
  const byMode = [PEOPLE_CONTROLS.slice(0, 3), PEOPLE_CONTROLS.slice(3, 6), PEOPLE_CONTROLS.slice(6)];
  expect(await tileRows(page, '[data-testid="quick-play"]', 'tile-')).toEqual(byMode);

  await page.getByTestId('create-link').click();
  await expect(page).toHaveURL(/\/create$/);
  expect(await tileRows(page, '.create-page', 'create-tile-')).toEqual(byMode);
  await expect(page.getByTestId('create-tile-5+5')).toHaveAttribute('aria-pressed', 'true'); // assumption 4
  await expect(page.getByTestId('create-summary')).toHaveText('5+5 · Блиц · цвет любой · все, включая гостей');
});

test('L-040, L-010, L-050: two guests meet on a tile and get opposite colors', { tag: '@smoke' }, async ({ browser }) => {
  const first = await guest(browser);
  const second = await guest(browser);

  await first.getByTestId('tile-30').click();
  await expect(first.getByTestId('own-offer')).toContainText('Ваша игра 30 ждёт соперника');
  await expect(first.getByTestId('tile-30').getByTestId('badge')).toHaveText('вы');
  await expect(second.getByTestId('tile-30').getByTestId('badge')).toHaveText('1');
  await second.getByTestId('tile-30').click();

  for (const page of [first, second]) {
    await expect(page.getByTestId('game-started')).toBeVisible();
    await expect(page.getByTestId('opponent-name')).toHaveText(/^Guest-\d{4}$/);
  }
  const colors = await Promise.all([first, second].map((p) => p.getByTestId('game-started').textContent()));
  expect(colors.filter((c) => c?.includes('белыми'))).toHaveLength(1); // QP-02
});

test('L-161, L-025: the tile counter follows waiting, cancelling and leaving', async ({ browser }) => {
  const waiting = await guest(browser);
  const watcher = await guest(browser);
  const badge = watcher.getByTestId('tile-10+10').getByTestId('badge');
  await expect(badge).toHaveText('0');

  await waiting.getByTestId('tile-10+10').click();
  await expect(badge).toHaveText('1');
  await waiting.getByTestId('cancel-offer').click();
  await expect(badge).toHaveText('0');
  await expect(waiting.getByTestId('own-offer')).toHaveCount(0);

  await waiting.getByTestId('tile-10+10').click();
  await expect(badge).toHaveText('1');
  await waiting.context().close(); // the creator is away: the game is hidden (L-026a)
  await expect(badge).toHaveText('0');
});

test('L-164, L-020, L-022, L-162, L-167: a created game is listed, found, hidden from guests and accepted', async ({ browser }) => {
  const alice = await player(browser);
  const bob = await player(browser);
  const visitor = await guest(browser);

  await createGame(alice.page, '10+10', 'white', 'registered');
  await expect(alice.page.getByTestId('own-offer')).toContainText('вы белыми');

  const row = bob.page.getByTestId('offer-row').filter({ hasText: alice.nickname });
  await expect(row).toContainText('10+10 · Рапид · только зарегистрированные');
  await expect(row.getByRole('img')).toHaveAccessibleName('Создатель играет: белые');
  await bob.page.getByTestId('filter-bullet').click(); // CG-08: another mode
  await expect(row).toHaveCount(0);
  await bob.page.getByTestId('filter-rapid').click();
  await bob.page.getByTestId('nick-search').fill(alice.nickname.slice(0, 6).toUpperCase()); // L-162
  await expect(bob.page.getByTestId('offer-row')).toHaveCount(1);

  await expect(visitor.getByTestId('offer-row').filter({ hasText: alice.nickname })).toHaveCount(0); // L-167

  await row.getByRole('button', { name: 'Играть' }).click();
  await expect(bob.page.getByTestId('game-started')).toContainText('чёрными');
  await expect(bob.page.getByTestId('opponent-name')).toHaveText(alice.nickname);
  await expect(alice.page.getByTestId('game-started')).toContainText('белыми');
  await expect(alice.page.getByTestId('opponent-name')).toHaveText(bob.nickname);
});

test('L-166: a guest accepts a game open to all', async ({ browser }) => {
  const alice = await player(browser);
  const visitor = await guest(browser);
  await createGame(alice.page, '5+10', 'black', 'all');

  const row = visitor.getByTestId('offer-row').filter({ hasText: alice.nickname });
  await expect(row).toContainText('5+10 · Блиц · все');
  await row.getByRole('button', { name: 'Играть' }).click();

  await expect(visitor.getByTestId('game-started')).toContainText('белыми');
  await expect(alice.page.getByTestId('game-started')).toContainText('чёрными');
});

test('L-165: a guest is invited to register, and the create screen opens the lobby', async ({ browser }) => {
  const page = await guest(browser);
  await expect(page.getByTestId('create-link')).toHaveCount(0);
  await expect(page.getByTestId('create-invite')).toContainText('зарегистрированные игроки');
  await expect(page.getByTestId('game-list')).toBeVisible(); // L-166: the list is open to guests

  await page.goto('/create');

  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByTestId('quick-play')).toBeEnabled();
});

test('SEC-02: a command over the message limit shows an error and unlocks the buttons', async ({ browser }) => {
  // A player: the limit is per player, while all guests share one by IP.
  const { page } = await player(browser);
  // A second connection of the same player uses up the limit. A string: no DOM types here.
  await page.evaluate(`new Promise((resolve, reject) => {
    const ws = new WebSocket('ws://' + location.host + '/ws');
    let replies = 0;
    ws.onerror = () => reject(new Error('no connection'));
    ws.onopen = () => { for (let i = 0; i < 20; i += 1) ws.send('{"type": "game_cancel"}'); };
    ws.onmessage = (event) => {
      const type = JSON.parse(event.data).type;
      if (type === 'ack' || type === 'error') replies += 1;
      if (replies === 20) { ws.close(); resolve(null); }
    };
  })`);

  await page.getByTestId('bot-tile-3+3').click(); // not a tile: nobody else is met

  await expect(page.getByTestId('lobby-error')).toContainText('Слишком много действий');
  await expect(page.getByTestId('bot-game')).toBeEnabled();
});
