// SPDX-License-Identifier: GPL-3.0-or-later
// Rules help: the rules page and the short rules on the game screen (rules-help, NFR-18, GS-08).
import { expect, type Page, test } from '@playwright/test';

const SECTIONS = [
  'Цель игры',
  'Раунд и кубики',
  'Ходы',
  'Взятие короля',
  'Особые ходы',
  'Конец партии',
  'Время',
  'Отличия от обычных шахмат',
];

test('L-077: the rules page opens without a session from the header', async ({ page }) => {
  await page.goto('/');
  await page.getByTestId('nav-rules').click();
  await expect(page).toHaveURL(/\/rules$/);

  const rules = page.getByTestId('rules-page');
  await expect(rules.getByRole('heading', { level: 1 })).toHaveText('Правила KubikChess');
  await expect(rules.getByRole('heading', { level: 2 })).toHaveText(SECTIONS);
  // Profile numbers are filled in (L-079 keeps them equal to the server profile).
  await expect(rules).toContainText('48 ходов подряд');
  await expect(rules).toContainText('Пуля — 1+1, 3, 3+3; блиц — 5, 5+5, 5+10; рапид — 10, 10+10, 30');
  await expect(rules).toContainText('С компьютером — 3+3, 3+10, 5+5, 5+10');
  await expect(rules).not.toContainText('{{');
  // No old product name: L-076 checks the texts (ru.json) without naming it here.
});

test('L-078: the About page links to the rules', async ({ page }) => {
  await page.goto('/about');
  await page.getByTestId('about-rules').click();
  await expect(page).toHaveURL(/\/rules$/);
  await expect(page.getByTestId('rules-page')).toBeVisible();
});

const SUMMARY_IDS = [
  'dice',
  'dice-odds',
  'maximum',
  'skip',
  'goal',
  'king-attacked',
  'king-capture',
  'pawn-king',
  'king-king',
  'castling',
  'en-passant',
  'promotion',
  'draw',
];

/** A guest starts a game against the computer and waits for the game screen. */
async function guestBotGame(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Играть как гость' }).click();
  await expect(page.getByTestId('quick-play')).toBeVisible();
  await page.getByTestId('bot-tile-3+3').click();
  await expect(page.getByTestId('opponent-name')).toHaveText('Компьютер');
}

/** No horizontal page scroll; a string: the e2e tsconfig has no DOM types. */
async function fitsWidth(page: Page): Promise<boolean> {
  return page.evaluate<boolean>('document.documentElement.scrollWidth <= document.documentElement.clientWidth');
}

test('L-080: the short rules are open left of the board on a wide screen and link to the full rules', async ({ page }) => {
  // From 1440 px the rules stand left of the board (L-178); narrower they go under it.
  await page.setViewportSize({ width: 1440, height: 1000 });
  await guestBotGame(page);
  const summary = page.getByTestId('rules-summary');
  await expect(summary).toHaveAttribute('open', '');
  const items = summary.locator('li[data-rule]');
  await expect(items).toHaveCount(SUMMARY_IDS.length);
  for (const [index, id] of SUMMARY_IDS.entries()) {
    await expect(items.nth(index)).toHaveAttribute('data-rule', id);
    await expect(items.nth(index)).toBeVisible();
  }
  await expect(summary).toContainText('48 ходов подряд без взятий');
  // A column to the left of the board; the board stays large.
  const summaryBox = await summary.boundingBox();
  const boardBox = await page.getByTestId('board').boundingBox();
  if (!summaryBox || !boardBox) throw new Error('no box');
  expect(summaryBox.x + summaryBox.width).toBeLessThanOrEqual(boardBox.x);
  expect(boardBox.width).toBeGreaterThanOrEqual(560);
  // The panel with the game record takes the width from the rules (customer, 2026-11-12).
  const panelBox = await page.locator('aside.panel').boundingBox();
  if (!panelBox) throw new Error('no box');
  expect(panelBox.width).toBeGreaterThan(summaryBox.width);

  const full = summary.getByRole('link', { name: 'Полные правила' });
  await expect(full).toHaveAttribute('href', '/rules');
  await expect(full).toHaveAttribute('target', '_blank');
  await expect(full).toHaveAttribute('rel', /noopener/);
  // The full rules open in a new tab; the game tab stays on the game.
  const [rulesTab] = await Promise.all([page.context().waitForEvent('page'), full.click()]);
  await expect(rulesTab.getByTestId('rules-page')).toBeVisible();
  await expect(page.getByTestId('opponent-name')).toBeVisible();
});

test('L-081: the short rules open over the screen on a phone and the board stays', { tag: '@phone' }, async ({ page }) => {
  await guestBotGame(page);
  // Not on the screen: the board and the dice as without the block.
  await expect(page.getByTestId('rules-summary')).toHaveCount(0);
  await expect(page.getByTestId('die').first()).toBeVisible();
  expect(await fitsWidth(page)).toBe(true);
  const before = await page.getByTestId('board').boundingBox();

  await page.getByTestId('open-rules').tap();

  const sheet = page.getByTestId('rules-sheet');
  await expect(sheet).toBeVisible();
  const items = sheet.getByTestId('rules-summary').locator('li[data-rule]');
  await expect(items).toHaveCount(SUMMARY_IDS.length);
  // Visible in the layer; the lower ones by its own scroll.
  for (const index of SUMMARY_IDS.keys()) await expect(items.nth(index)).toBeVisible();
  await expect(sheet.getByRole('link', { name: 'Полные правила' })).toHaveAttribute('target', '_blank');
  expect(await page.getByTestId('board').boundingBox()).toEqual(before);
  expect(await fitsWidth(page)).toBe(true);

  await sheet.getByRole('button', { name: 'Закрыть' }).tap();
  await expect(sheet).toBeHidden();
  expect(await page.getByTestId('board').boundingBox()).toEqual(before);
});
