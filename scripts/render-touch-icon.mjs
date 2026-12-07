// SPDX-License-Identifier: GPL-3.0-or-later
// Renders public/apple-touch-icon.png (180 x 180) from public/favicon.svg (redesign-site, decision 3).
// Run once after the favicon changes: node scripts/render-touch-icon.mjs; commit the PNG.
import { readFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';

const size = 180;
const svg = await readFile(new URL('../public/favicon.svg', import.meta.url), 'utf8');
const browser = await chromium.launch();
try {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  // A white background: iOS draws transparent pixels black.
  await page.setContent(
    `<style>html,body{margin:0;background:#fff}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`,
  );
  await page.screenshot({ path: new URL('../public/apple-touch-icon.png', import.meta.url).pathname });
} finally {
  await browser.close();
}
