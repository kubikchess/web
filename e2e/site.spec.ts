// SPDX-License-Identifier: GPL-3.0-or-later
// Site pages and navigation (site-pages): the header, the logo and the tab icon on a wide screen.
// The phone menu is in phone.spec.ts (@phone).
import { expect, test } from '@playwright/test';

import { verifiedPlayer } from './users';

test.use({ viewport: { width: 1280, height: 900 } });

test('L-169: the header logo and the tab icon', async ({ page, request }) => {
  await page.goto('/rules');
  const logo = page.getByTestId('brand').getByRole('img', { name: 'KubikChess' });
  await expect(logo).toBeVisible();
  // The image itself loaded, not only its alt text.
  expect(await logo.evaluate((img) => (img as unknown as { naturalWidth: number }).naturalWidth)).toBeGreaterThan(0);
  const icon = page.locator('link[rel="icon"]');
  await expect(icon).toHaveAttribute('href', '/favicon.svg');
  const answer = await request.get('/favicon.svg');
  expect(answer.ok()).toBe(true);
  expect(answer.headers()['content-type']).toContain('svg');
  expect((await request.get('/apple-touch-icon.png')).ok()).toBe(true);
});

test('L-173: the header of a signed-in player on a wide screen', async ({ page }) => {
  const nickname = await verifiedPlayer(page);
  await page.goto('/rules');
  const nav = page.getByTestId('site-nav');
  for (const name of ['Играть', 'Правила', 'История', 'Об игре']) {
    await expect(nav.getByRole('link', { name, exact: true })).toBeVisible();
  }
  await expect(nav.getByTestId('participant-name')).toHaveText(nickname);
  await expect(nav.getByRole('button', { name: 'Выйти' })).toBeVisible();
  await expect(page.getByTestId('menu-button')).toBeHidden();
  // The logo leads to the lobby.
  await page.getByTestId('brand').click();
  await expect(page).toHaveURL('/');
  await expect(page.getByTestId('quick-play')).toBeVisible();
});

test('L-174: the header of a visitor without a session', async ({ page }) => {
  await page.goto('/');
  const nav = page.getByTestId('site-nav');
  await expect(nav.getByRole('link', { name: 'Войти' })).toBeVisible();
  // The E2E server runs in development mode: its hot-seat link (OQ-041) is not part of the site.
  const links = (await nav.getByRole('link').allTextContents()).filter((text) => !text.startsWith('Hot-seat'));
  expect(links).toEqual(['Правила', 'Об игре', 'Войти']);
  await expect(nav.getByTestId('participant-name')).toHaveCount(0);
  await nav.getByRole('link', { name: 'Войти' }).click();
  await expect(page).toHaveURL('/login');
});

test('L-171: the home page without a session', async ({ page }) => {
  await page.goto('/');
  const home = page.getByTestId('home-page');
  await expect(home.getByRole('heading', { level: 1 })).toHaveText('Шахматы, где всё решают кубики');
  await expect(home.getByRole('img', { name: 'Фигуры и кубики на доске' })).toBeVisible();
  await expect(home.getByRole('heading', { level: 2 })).toHaveText([
    'Быстрая игра',
    'Игра с компьютером',
    'Правила за пять минут',
  ]);
  // Numbers from the rules profile: 3 dice, 9 controls from 1+1 to 30.
  await expect(home).toContainText('3 кубика выбирают фигуры');
  await expect(home).toContainText('9 контролей времени — от пули 1+1 до рапида 30.');
  await expect(page.getByTestId('guest-terms-notice')).toContainText('пользовательское соглашение');
  await expect(home.getByTestId('home-rules')).toHaveAttribute('href', '/rules');

  await home.getByTestId('home-register').click();
  await expect(page).toHaveURL('/register');
  await expect(page.getByTestId('tab-register')).toHaveAttribute('aria-selected', 'true');

  await page.goto('/');
  await page.getByRole('button', { name: 'Играть как гость' }).click();
  await expect(page.getByTestId('quick-play')).toBeVisible();
  await expect(page.getByTestId('participant-name')).toHaveText(/^Guest-\d{4}$/);
});

test('L-172: with a session the home page is the lobby', async ({ page }) => {
  await verifiedPlayer(page);
  await page.goto('/');
  await expect(page.getByTestId('quick-play')).toBeVisible();
  await expect(page.getByTestId('home-page')).toHaveCount(0);
});

test('L-176: login and registration tabs change the address', async ({ page }) => {
  await page.goto('/rules');
  await page.goto('/login');
  const login = page.getByTestId('tab-login');
  const register = page.getByTestId('tab-register');
  await expect(login).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('link', { name: 'Забыли пароль?' })).toBeVisible();

  await register.click();
  await expect(page).toHaveURL('/register');
  await expect(register).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByLabel('E-mail')).toBeVisible();
  await expect(page.getByLabel('Ник')).toBeVisible();
  await expect(page.getByLabel('Пароль')).toBeVisible();
  await expect(page.getByTestId('consent-terms')).toBeVisible();
  await expect(page.getByTestId('consent-personal_data')).toBeVisible();

  await login.click();
  await expect(page).toHaveURL('/login');
  await expect(page.getByRole('link', { name: 'Забыли пароль?' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Не пришло письмо с подтверждением?' })).toBeVisible();
  // Switching tabs does not pile up in the history: «back» leaves the card.
  await page.goBack();
  await expect(page).toHaveURL('/rules');
});

test('L-177: playing as a guest from the login card', async ({ page }) => {
  await page.goto('/login');
  const notice = page.getByTestId('guest-terms-notice');
  await expect(notice).toContainText('Нажимая «Играть как гость», вы принимаете пользовательское соглашение');
  await expect(notice.getByRole('link', { name: 'пользовательское соглашение' })).toHaveAttribute('href', '/terms');
  await page.getByRole('button', { name: 'Играть как гость' }).click();
  await expect(page).toHaveURL('/');
  await expect(page.getByTestId('quick-play')).toBeVisible();
});
