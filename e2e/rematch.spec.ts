// SPDX-License-Identifier: GPL-3.0-or-later
// Another game with the same opponent, end to end (GS-14...GS-19). The computer: bot.spec.ts.
import { type Browser, expect, type Page, test } from '@playwright/test';

import { verifiedPlayer } from './users';

// One by one in one worker: all tests of this file share a queue without increment, which no
// other file uses. Copies made by --repeat-each run in parallel and need a queue each.
test.describe.configure({ mode: 'default' });
const QUEUE_MODES = ['blitz', 'rapid'] as const;

/** The server waits 15 s for an answer here (playwright.config.ts). */
const EXPIRY_TIMEOUT_MS = 25_000;

async function enterAsGuest(page: Page): Promise<Page> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Играть как гость' }).click();
  await expect(page.getByTestId('quick-play')).toBeEnabled();
  return page;
}

async function guest(browser: Browser): Promise<Page> {
  return enterAsGuest(await (await browser.newContext()).newPage());
}

async function player(browser: Browser): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await verifiedPlayer(page);
  await page.goto('/');
  await expect(page.getByTestId('quick-play')).toBeEnabled();
  return page;
}

async function play(a: Page, b: Page): Promise<void> {
  const mode = QUEUE_MODES[test.info().repeatEachIndex];
  if (!mode) throw new Error('no free queue for this test copy');
  for (const page of [a, b]) {
    await page.locator('#quick-mode').selectOption(mode);
    await page.locator('#quick-increment').selectOption('');
    await page.getByTestId('quick-play').click();
  }
  for (const page of [a, b]) await expect(page.getByTestId('resign')).toBeEnabled();
}

/** `loser` resigns; both see the result and may ask for another game. */
async function resign(loser: Page, winner: Page): Promise<void> {
  await loser.getByTestId('resign').click();
  await loser.getByTestId('resign-confirm').click();
  await expect(loser.getByTestId('game-status')).toHaveText('Вы проиграли: сдача');
  await expect(winner.getByTestId('game-status')).toHaveText('Вы победили: сдача');
  for (const page of [loser, winner]) await expect(page.getByTestId('rematch')).toBeEnabled();
}

async function ownColor(page: Page): Promise<'white' | 'black'> {
  const text = (await page.getByTestId('game-started').textContent()) ?? '';
  return text.includes('белыми') ? 'white' : 'black';
}

async function inLobby(page: Page): Promise<void> {
  await expect(page.getByTestId('game-started')).toHaveCount(0);
  await expect(page.getByTestId('quick-play')).toBeEnabled();
}

test('L-120: the loser may ask for a rematch, the winner for another game', async ({ browser }) => {
  const [loser, winner] = [await guest(browser), await guest(browser)];
  await play(loser, winner);
  for (const page of [loser, winner]) await expect(page.getByTestId('rematch')).toHaveCount(0);

  await resign(loser, winner);

  await expect(loser.getByTestId('rematch')).toHaveText('Реванш');
  await expect(winner.getByTestId('rematch')).toHaveText('Играть ещё');
  for (const page of [loser, winner]) await expect(page.getByTestId('leave-game')).toBeVisible();
});

test('L-121: after a draw both may ask for another game', async ({ browser }) => {
  const [a, b] = [await guest(browser), await guest(browser)];
  await play(a, b);
  const ownRound = (page: Page) => page.getByTestId('game-status').filter({ hasText: 'Ваш ход' });
  await expect.poll(async () => (await ownRound(a).count()) + (await ownRound(b).count())).toBe(1);
  const [mover, other] = (await ownRound(a).count()) === 1 ? [a, b] : [b, a];

  await mover.getByTestId('offer-draw').click();
  await other.getByTestId('accept-draw').click();

  for (const page of [a, b]) await expect(page.getByTestId('rematch')).toHaveText('Играть ещё');
  await mover.getByTestId('rematch').click();
  await expect(other.getByTestId('rematch-offer')).toContainText('Соперник предлагает сыграть ещё');
});

test('L-122, L-126: a guest and a player play again with swapped colors', async ({ browser }) => {
  const [visitor, member] = [await guest(browser), await player(browser)];
  await play(visitor, member);
  const colors = [await ownColor(visitor), await ownColor(member)];
  await resign(visitor, member);

  await visitor.getByTestId('rematch').click();
  await expect(visitor.getByTestId('rematch-waiting')).toHaveText('Ждём ответа соперника…');
  await expect(visitor.getByTestId('rematch')).toHaveCount(0);
  await expect(member.getByTestId('rematch-offer')).toContainText('Соперник предлагает реванш');
  await expect(member.getByTestId('leave-game')).toHaveCount(0); // declining is leaving
  await member.getByTestId('rematch-accept').click();

  for (const page of [visitor, member]) await expect(page.getByTestId('resign')).toBeEnabled();
  expect([await ownColor(visitor), await ownColor(member)]).toEqual([...colors].reverse());

  await resign(member, visitor); // and once more, asked by the winner
  await visitor.getByTestId('rematch').click();
  await expect(member.getByTestId('rematch-offer')).toContainText('Соперник предлагает сыграть ещё');
  await member.getByTestId('rematch-accept').click();
  for (const page of [visitor, member]) await expect(page.getByTestId('resign')).toBeEnabled();
  expect([await ownColor(visitor), await ownColor(member)]).toEqual(colors);
  await expect(visitor.getByTestId('game-error')).toHaveCount(0);
});

test('L-127: declining returns both to the lobby', async ({ browser }) => {
  const [loser, winner] = [await guest(browser), await guest(browser)];
  await play(loser, winner);
  await resign(loser, winner);
  await loser.getByTestId('rematch').click();

  await winner.getByTestId('rematch-decline').click();

  await inLobby(winner);
  await inLobby(loser);
  await expect(loser.getByTestId('rematch-notice')).toHaveText('Соперник отклонил предложение сыграть ещё');
  await expect(winner.getByTestId('rematch-notice')).toHaveCount(0);
});

test('L-128: the requester leaves, both are in the lobby', async ({ browser }) => {
  const [loser, winner] = [await guest(browser), await guest(browser)];
  await play(loser, winner);
  await resign(loser, winner);
  await winner.getByTestId('rematch').click();
  await expect(loser.getByTestId('rematch-offer')).toBeVisible();

  await winner.getByTestId('leave-game').click();

  await inLobby(winner);
  await inLobby(loser);
  await expect(loser.getByTestId('rematch-notice')).toHaveText('Соперник отменил предложение сыграть ещё');
  await expect(winner.getByTestId('rematch-notice')).toHaveCount(0);
});

test('L-129: no answer returns both to the lobby', async ({ browser }) => {
  test.setTimeout(60_000);
  const [loser, winner] = [await guest(browser), await guest(browser)];
  await play(loser, winner);
  await resign(loser, winner);

  await loser.getByTestId('rematch').click();
  await expect(winner.getByTestId('rematch-offer')).toBeVisible();

  for (const page of [loser, winner]) {
    await expect(page.getByTestId('rematch-notice')).toHaveText(
      'Время ответа на предложение сыграть ещё истекло',
      { timeout: EXPIRY_TIMEOUT_MS },
    );
    await inLobby(page);
  }
});

test('L-130: the opponent left without a request', async ({ browser }) => {
  const [loser, winner] = [await guest(browser), await guest(browser)];
  await play(loser, winner);
  await resign(loser, winner);

  await winner.getByTestId('leave-game').click();

  await inLobby(winner);
  await expect(loser.getByTestId('opponent-left')).toHaveText('Соперник вышел');
  await expect(loser.getByTestId('rematch')).toBeDisabled();
  await expect(loser.getByTestId('board')).toBeVisible();
  await loser.getByTestId('leave-game').click();
  await inLobby(loser);
});

test('L-132: leaving in one tab closes the game in the others', async ({ browser }) => {
  const [loser, winner] = [await guest(browser), await guest(browser)];
  await play(loser, winner);
  const secondTab = await loser.context().newPage();
  await secondTab.goto('/');
  await expect(secondTab.getByTestId('resign')).toBeEnabled();
  await resign(loser, winner);
  await expect(secondTab.getByTestId('rematch')).toHaveText('Реванш');

  await secondTab.getByTestId('leave-game').click();

  await inLobby(secondTab);
  await inLobby(loser);
});

test('L-133: a request survives a reload and a visit to another page', async ({ browser }) => {
  const [loser, winner] = [await guest(browser), await guest(browser)];
  await play(loser, winner);
  await resign(loser, winner);

  await winner.getByTestId('nav-rules').click();
  await expect(winner.getByTestId('rules-page')).toBeVisible();
  await loser.getByTestId('rematch').click(); // asked while the opponent reads the rules
  await winner.goBack();
  await expect(winner.getByTestId('rematch-offer')).toBeVisible();
  await winner.reload();

  await expect(winner.getByTestId('game-status')).toHaveText('Вы победили: сдача');
  await expect(winner.getByTestId('game-record')).toBeVisible();
  await winner.getByTestId('rematch-accept').click();
  for (const page of [loser, winner]) await expect(page.getByTestId('resign')).toBeEnabled();
});

test('L-134: leaving without a connection', async ({ browser }) => {
  const winner = await (await browser.newContext()).newPage();
  let online = true;
  let drop = () => Promise.resolve();
  let restore = () => {};
  const restored = new Promise<void>((resolve) => {
    restore = () => {
      online = true;
      resolve();
    };
  });
  // Dropped connections stay unopened until `restore`.
  await winner.routeWebSocket(/\/ws$/, async (socket) => {
    if (!online) await restored;
    const server = socket.connectToServer();
    drop = async () => {
      online = false;
      await server.close();
      await socket.close({ code: 4000 });
    };
  });
  await enterAsGuest(winner);
  const loser = await guest(browser);
  await play(loser, winner);
  await resign(loser, winner);

  await drop();
  await expect(winner.getByTestId('rematch')).toBeDisabled();
  await winner.getByTestId('leave-game').click();
  await expect(winner.getByTestId('game-started')).toHaveCount(0);
  await expect(loser.getByTestId('rematch')).toBeEnabled(); // the server does not know yet
  restore();

  await expect(loser.getByTestId('opponent-left')).toHaveText('Соперник вышел');
  await inLobby(winner);
});
