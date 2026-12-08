import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { io } from 'socket.io-client';

import '@fontsource/cinzel/500.css';
import '@fontsource/cinzel/700.css';
import '@fontsource/cormorant-garamond/500.css';
import '@fontsource/cormorant-garamond/600.css';
import '@fontsource/cormorant-garamond/500-italic.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/inter/700.css';
import '@fontsource/special-elite/400.css';
import '@fontsource/jetbrains-mono/500.css';
import '@fontsource/jetbrains-mono/700.css';
import '../../../docs/design/tokens.css';
import './styles.css';
import '../../ui-commun/src/commun.css';
import './menu.css';

import App from './App.jsx';
import { createController } from './state/controller.js';
import { createSessionStorage } from './state/storage.js';

// Même origine que la page : le serveur Express sert aussi ce client.
const socket = io({ autoConnect: false, reconnectionDelayMax: 4000 });
const urlCode = new URLSearchParams(window.location.search).get('code');
const controller = createController({ socket, storage: createSessionStorage(), urlCode });

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') controller.wake();
});
window.addEventListener('pageshow', () => controller.wake());
window.addEventListener('online', () => controller.wake());

// Une fois assis, ?code= ne sert plus : le jeton enregistré fait foi au rechargement.
controller.subscribe(() => {
  if (controller.getSnapshot().screen === 'room' && window.location.search) {
    window.history.replaceState(null, '', window.location.pathname);
  }
});

controller.connect();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App controller={controller} />
  </StrictMode>
);
