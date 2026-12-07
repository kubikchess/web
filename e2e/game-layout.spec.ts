// SPDX-License-Identifier: GPL-3.0-or-later
// The game screen on a wide screen (game-session: «Раскладка экрана партии на широком экране»).
import { expect, type Locator, type Page, test } from '@playwright/test';

import { clickMove } from './board';

const ROUND_TIMEOUT_MS = 20_000;

/** The latest allowed moves and position seen in WebSocket frames. */
function watch(page: Page): { allowed: string[]; fen: string } {
  const seen = { allowed: [] as string[], fen: '' };
  page.on('websocket', (socket) => {
    socket.on('framereceived', (frame) => {
      const message = JSON.parse(String(frame.payload)) as Record<string, unknown>;
      if (typeof message.fen === 'string') seen.fen = message.fen;
      if (message.type === 'round_rolled' || message.type === 'move_made') {
        seen.allowed = Array.isArray(message.allowed_moves) ? (message.allowed_moves as string[]) : [];
      }
    });
  });
  return seen;
}

async function box(locator: Locator) {
  const found = await locator.boundingBox();
  if (!found) throw new Error('no box');
  return found;
}

/** A guest playing white against the computer, in an own round with moves. */
async function ownRound(page: Page) {
  const seen = watch(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Играть как гость' }).click();
  await page.getByTestId('bot-color-white').click();
  await page.getByTestId('bot-tile-3+3').click();
  await expect(page.getByTestId('opponent-name')).toHaveText('Компьютер');
  const own = page.getByTestId('game-status').filter({ hasText: 'Ваш ход' });
  await expect.poll(async () => (await own.count()) === 1 && seen.allowed.length > 0, {
    timeout: ROUND_TIMEOUT_MS,
  }).toBe(true);
  return seen;
}

test('L-178: the game screen on a wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  const seen = await ownRound(page);
  // A move without a capture: the counter follows the position, the limit is the profile's 48.
  await clickMove(page, seen.allowed);
  const counter = page.getByTestId('no-capture');
  await expect.poll(() => seen.fen.split(' ')[4]).not.toBe('0');
  await expect(counter).toHaveText(`Без взятий: ${seen.fen.split(' ')[4]} из 48`);

  // Left to right: the short rules, the board, the dice in a column, the panel.
  const rules = await box(page.getByTestId('rules-summary'));
  const board = await box(page.getByTestId('board'));
  const dice = page.getByTestId('die');
  await expect(dice).toHaveCount(3);
  const die = [await box(dice.nth(0)), await box(dice.nth(1)), await box(dice.nth(2))];
  const panel = await box(page.locator('aside.panel'));
  expect(rules.x + rules.width).toBeLessThanOrEqual(board.x);
  expect(board.x + board.width).toBeLessThanOrEqual(die[0].x);
  expect(die[0].x + die[0].width).toBeLessThanOrEqual(panel.x);
  expect(die[1].x).toBeCloseTo(die[0].x, 0);
  expect(die[1].y).toBeGreaterThanOrEqual(die[0].y + die[0].height);
  expect(die[2].y).toBeGreaterThanOrEqual(die[1].y + die[1].height);
  expect(board.width).toBeGreaterThanOrEqual(560);

  // The panel top to bottom: the opponent with the clock, the round state and the counter,
  // the record, the player with the clock and the increment, the buttons.
  const opponentBar = page.getByTestId('clock-black');
  const ownBar = page.getByTestId('clock-white');
  await expect(opponentBar).toContainText('Компьютер');
  await expect(opponentBar.locator('.clock-time')).toHaveText(/^\d+:\d\d$/);
  await expect(ownBar).toContainText('Вы');
  await expect(ownBar).toContainText('+3 с за раунд');
  await expect(ownBar.locator('.clock-time')).toHaveText(/^\d+:\d\d$/);
  const order = [
    opponentBar,
    page.getByTestId('game-status'),
    counter,
    page.getByTestId('game-record'),
    ownBar,
    page.getByTestId('offer-draw'),
  ];
  let bottom = panel.y;
  for (const item of order) {
    const found = await box(item);
    expect(found.y).toBeGreaterThanOrEqual(bottom - 1);
    bottom = found.y + found.height;
  }
  await expect(page.getByTestId('offer-draw')).toHaveAccessibleName('Предложить ничью');
  await expect(page.getByTestId('resign')).toHaveText('Сдаться');

  // At 1100 px the short rules and the dice go under the board, the dice in a row.
  await page.setViewportSize({ width: 1100, height: 1000 });
  const narrowBoard = await box(page.getByTestId('board'));
  const narrowRules = await box(page.getByTestId('rules-summary'));
  const narrowDie = [await box(dice.nth(0)), await box(dice.nth(1))];
  expect(narrowBoard.width).toBeGreaterThanOrEqual(560);
  expect(narrowDie[0].y).toBeGreaterThanOrEqual(narrowBoard.y + narrowBoard.height);
  expect(narrowDie[1].y).toBeCloseTo(narrowDie[0].y, 0);
  expect(narrowDie[1].x).toBeGreaterThanOrEqual(narrowDie[0].x + narrowDie[0].width);
  expect(narrowRules.y).toBeGreaterThanOrEqual(narrowDie[0].y + narrowDie[0].height);
  expect(await page.evaluate<boolean>('document.documentElement.scrollWidth <= document.documentElement.clientWidth')).toBe(true);
});

test('L-178: hot-seat shows white and black instead of the opponent and the player', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/hot-seat');
  await page.getByTestId('roll').click();
  await expect(page.getByTestId('die')).toHaveCount(3);
  await expect(page.getByTestId('clock-black')).toHaveText(/Чёрные/);
  await expect(page.getByTestId('clock-white')).toHaveText(/Белые/);
  await expect(page.getByTestId('clock-white')).toHaveAttribute('data-running', 'true');
  await expect(page.locator('aside.panel')).toContainText(/Без взятий: 0 из 48/);
  const black = await box(page.getByTestId('clock-black'));
  const record = await box(page.getByTestId('game-record'));
  const white = await box(page.getByTestId('clock-white'));
  expect(black.y).toBeLessThan(record.y);
  expect(record.y).toBeLessThan(white.y);
});

type Piece = 'pawn' | 'knight' | 'bishop' | 'rook' | 'queen' | 'king';

/** A stubbed hot-seat round of `turn` with the given dice, from the start position. */
function stubRound(turn: 'white' | 'black', faces: Piece[]) {
  const fen = `rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR ${turn === 'white' ? 'w' : 'b'} KQkq - 0`;
  return {
    game_id: 'stub',
    version: 1,
    fen,
    turn,
    phase: 'move',
    dice: { color: turn, faces, remaining: faces, skipped: false },
    allowed_moves: [],
    moves_left: 3,
    last_move: null,
    no_capture_moves: 0,
    skipped_rounds: 0,
    result: null,
    record: [{ color: turn, faces, moves: [], skipped: false }],
    blocked_moves: [],
    king_attackers: [],
  };
}

/** The computed background image; the e2e tsconfig has no DOM types. */
async function backgroundOf(locator: Locator): Promise<string> {
  return locator.evaluate((el) => {
    const view = globalThis as unknown as { getComputedStyle: (node: unknown) => { backgroundImage: string } };
    return view.getComputedStyle(el).backgroundImage;
  });
}

// iOS drew the black pawn ♟ as a colour emoji, larger than the other text glyphs: the dice show
// the board's own piece images instead, all of one size.
for (const viewport of [
  { width: 1440, height: 1000 },
  { width: 375, height: 635 },
]) {
  for (const turn of ['white', 'black'] as const) {
    for (const faces of [
      ['pawn', 'bishop', 'king'],
      ['knight', 'rook', 'queen'],
    ] as Piece[][]) {
      test(`dice show the board's piece images: ${turn} ${faces.join(', ')} at ${viewport.width} px`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.route('**/dev/hot-seat/games', (route) => route.fulfill({ status: 201, json: stubRound(turn, faces) }));
        await page.goto('/hot-seat');
        const dice = page.getByTestId('die');
        await expect(dice).toHaveCount(3);
        const sizes = new Set<string>();
        for (const [index, piece] of faces.entries()) {
          const die = dice.nth(index);
          // No text glyph: the die's text is only its label.
          await expect(die).toHaveText(await die.getAttribute('title') ?? '');
          const icon = die.locator(`piece.${piece}.${turn}`);
          await expect(icon).toBeVisible();
          const image = await backgroundOf(icon);
          const onBoard = await backgroundOf(page.locator(`cg-board piece.${piece}.${turn}`).first());
          expect(image).toMatch(/^url\("data:image\/svg\+xml/);
          expect(image).toBe(onBoard);
          const box = await icon.boundingBox();
          if (!box) throw new Error('no box');
          sizes.add(`${Math.round(box.width)}x${Math.round(box.height)}`);
        }
        expect([...sizes]).toHaveLength(1);
      });
    }
  }
}
