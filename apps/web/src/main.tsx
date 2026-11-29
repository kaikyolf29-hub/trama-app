import '@fontsource-variable/inter';
import '@fontsource-variable/lora';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource-variable/caveat';
import '@trama/canvas/styles.css';
import './styles.css';
import { createHashHistory } from '@tanstack/react-router';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createBackendFromEnv } from './env';

const root = document.getElementById('root');
if (!root) throw new Error('Elemento #root não encontrado no index.html');

const backend = createBackendFromEnv();

// No app de computador (Tauri), a página é um arquivo local: o endereço vai depois do `#`, para
// recarregar ou abrir uma tela funcionar sem servidor. No site, o endereço é o de sempre.
const history = '__TAURI_INTERNALS__' in window ? createHashHistory() : undefined;

createRoot(root).render(
  <StrictMode>
    <App client={backend.auth} services={backend.services} history={history} />
  </StrictMode>,
);
