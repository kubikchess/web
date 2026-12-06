// SPDX-License-Identifier: GPL-3.0-or-later
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import './i18n';
import { initMetrics } from './metrics';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element is missing');

initMetrics(); // browser speed values (NFR-24); none on the hot-seat page

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
