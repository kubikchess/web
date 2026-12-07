// SPDX-License-Identifier: GPL-3.0-or-later
// The game record on the game screen (game-session, GS-09, GS-10). Hot-seat: hot-seat.spec.ts.
import { expect, type Page, test } from '@playwright/test';

/** Bot moves come after a pause and the search: allow for several. */
const BOT_TIMEOUT_MS = 20_000;
/** Dice letters of a round: three of Кр, Ф, Л, С, К, П. */
const FACES = /^(Кр|[ФЛСКП]) (Кр|[ФЛСКП]) (Кр|[ФЛСКП])$/;

/** A guest plays black against the computer: the computer rolls first. */
async function guestBotGame(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Играть как гость' }).click();
  await expect(page.getByTestId('bot-game')).toBeEnabled();
  await page.getByTestId('bot-color-black').click();
  await page.getByTestId('bot-tile-3+3').click();
  await expect(page.getByTestId('opponent-name')).toHaveText('Компьютер');
}

async function fitsWidth(page: Page): Promise<boolean> {
  // A string: the e2e tsconfig has no DOM types.
  return page.evaluate<boolean>('document.documentElement.scrollWidth <= document.documentElement.clientWidth');
}

test('L-087, L-089: the round of the computer is in the record and stays after a reload', async ({ page }) => {
  await guestBotGame(page);
  const record = page.getByTestId('game-record');
  await expect(record).toHaveAttribute('open', '');

  const first = record.getByTestId('record-row').first();
  await expect(first.locator('td.number')).toHaveText('1.');
  await expect(first.getByTestId('record-faces-white')).toHaveText(FACES);
  // The round of black opens once the computer has finished: moves, or the dash of a skip.
  await expect(first.getByTestId('record-faces-black')).toHaveText(FACES, { timeout: BOT_TIMEOUT_MS });
  const whiteMoves = await first.getByTestId('record-moves-white').innerText();
  expect(whiteMoves).toMatch(/\S/);
  const whiteFaces = await first.getByTestId('record-faces-white').innerText();

  await page.reload();

  const again = page.getByTestId('game-record').getByTestId('record-row').first();
  await expect(again.getByTestId('record-faces-white')).toHaveText(whiteFaces);
  await expect(again.getByTestId('record-moves-white')).toHaveText(whiteMoves);
});

test('L-090: the record opens over the screen on a phone and the board stays', { tag: '@phone' }, async ({ page }) => {
  await guestBotGame(page);
  // Not on the screen: the board, the dice and the buttons as without it.
  await expect(page.getByTestId('game-record')).toHaveCount(0);
  await expect(page.getByTestId('die').first()).toBeVisible();
  expect(await fitsWidth(page)).toBe(true);
  const before = await page.getByTestId('board').boundingBox();

  await page.getByTestId('open-record').tap();

  const sheet = page.getByTestId('record-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('heading', { name: 'Журнал партии' })).toBeFocused();
  await expect(sheet.getByTestId('record-faces-white').first()).toHaveText(FACES);
  expect(await page.getByTestId('board').boundingBox()).toEqual(before);
  expect(await fitsWidth(page)).toBe(true);

  await sheet.getByRole('button', { name: 'Закрыть' }).tap();
  await expect(sheet).toBeHidden();
  await expect(page.getByTestId('game-record')).toHaveCount(0);
  expect(await page.getByTestId('board').boundingBox()).toEqual(before);

  // Escape closes it too.
  await page.getByTestId('open-record').tap();
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
});

/** A record of 12 rows, each with the longest moves of a round (L-098); stubbed hot-seat. */
function longRecordState() {
  const note = (piece: string, to: string, extra: Record<string, unknown> = {}) => ({
    piece,
    origin: '',
    capture: false,
    to,
    promotion: null,
    castling: null,
    ...extra,
  });
  const white = {
    color: 'white',
    faces: ['king', 'queen', 'rook'],
    moves: [note('king', 'e2'), note('queen', 'd1'), note('rook', 'd1', { origin: 'a' })],
    skipped: false,
  };
  const black = {
    color: 'black',
    faces: ['pawn', 'pawn', 'pawn'],
    moves: [
      note('pawn', 'd5', { origin: 'e', capture: true }),
      note('pawn', 'e4', { origin: 'f', capture: true }),
      note('pawn', 'd1', { origin: 'c', capture: true, promotion: 'queen' }),
    ],
    skipped: false,
  };
  return {
    game_id: 'stub',
    version: 1,
    fen: '4k3/8/8/8/8/8/4P3/4K3 w - - 0',
    turn: 'white',
    phase: 'roll',
    dice: null,
    allowed_moves: [],
    moves_left: 0,
    last_move: null,
    no_capture_moves: 0,
    skipped_rounds: 0,
    result: null,
    record: Array.from({ length: 12 }, () => [white, black]).flat(),
    blocked_moves: [],
    king_attackers: [],
  };
}

for (const width of [1100, 1280, 1440]) {
  test(`L-098: the moves of a round fit one line of the record at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.route('**/dev/hot-seat/games', (route) => route.fulfill({ status: 201, json: longRecordState() }));
    await page.goto('/hot-seat');
    const record = page.getByTestId('game-record');
    await expect(record.getByTestId('record-row')).toHaveCount(12);

    // A cell of one line is no taller than its line height (plus padding).
    const tooTall = await page.evaluate<number>(`
      [...document.querySelectorAll('[data-testid^="record-moves-"]')].filter((cell) => {
        const style = getComputedStyle(cell);
        const line = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.2;
        const padding = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
        return cell.getBoundingClientRect().height > line * 1.5 + padding;
      }).length
    `);
    expect(tooTall).toBe(0);
    const board = await page.getByTestId('board').boundingBox();
    if (!board) throw new Error('no box');
    expect(board.width).toBeGreaterThanOrEqual(560);
    expect(await fitsWidth(page)).toBe(true);
  });
}
