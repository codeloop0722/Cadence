import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { CadenceApp } from './App';
import { injectStyles } from './styles';

injectStyles();

const container = document.getElementById('root');
if (!container) throw new Error('Cadence root element is missing.');

createRoot(container).render(
  <React.StrictMode>
    <CadenceApp apiBase={window.location.origin} />
  </React.StrictMode>,
);
