import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './mocks.css';
import '../src/renderer/i18n';
import { bootMode } from '../src/renderer/appearance';
import { MockApp } from './MockApp';

bootMode();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MockApp />
  </StrictMode>,
);
