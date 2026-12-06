// SPDX-License-Identifier: GPL-3.0-or-later
// The API of the E2E run (playwright.config.ts), for tests that call it directly.

export const API_URL = 'http://127.0.0.1:8001';
// A test-only value: the E2E API runs on the developer's machine.
export const METRICS_TOKEN = `e2e-metrics-token-${'x'.repeat(32)}`;
