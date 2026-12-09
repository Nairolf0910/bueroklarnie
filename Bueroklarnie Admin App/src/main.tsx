import React from 'react';
import ReactDOM from 'react-dom/client';
import { VaultGate } from './VaultGate';
import './browser-api';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <VaultGate />
  </React.StrictMode>,
);
