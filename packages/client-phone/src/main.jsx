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
import '../../ui-commun/src/loups.css';
import '../../ui-commun/src/manoir.css';
import '../../ui-commun/src/jeux.css';
import './menu.css';

import App from './App.jsx';
import { createController } from './state/controller.js';
import { createSessionStorage, STORAGE_KEY, storageKeyFor } from './state/storage.js';

// Même origine que la page : le serveur Express sert aussi ce client.
const socket = io({ autoConnect: false, reconnectionDelayMax: 4000 });
const params = new URLSearchParams(window.location.search);
const urlCode = params.get('code');
// ?place=N : un jeton par place, pour jouer plusieurs joueurs dans les onglets d'un même navigateur.
const storageKey = storageKeyFor(params.get('place'));
const placeQuery = storageKey === STORAGE_KEY ? '' : `?place=${encodeURIComponent(params.get('place').trim().toLowerCase())}`;
const controller = createController({ socket, storage: createSessionStorage(undefined, storageKey), urlCode });

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') controller.wake();
});
window.addEventListener('pageshow', () => controller.wake());
window.addEventListener('online', () => controller.wake());

// Une fois assis, ?code= ne sert plus : le jeton enregistré fait foi au rechargement.
controller.subscribe(() => {
  // La place (?place=) est gardée : au rechargement, l'onglet reprend son propre jeton.
  if (controller.getSnapshot().screen === 'room' && window.location.search !== placeQuery) {
    window.history.replaceState(null, '', `${window.location.pathname}${placeQuery}`);
  }
});

controller.connect();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App controller={controller} />
  </StrictMode>
);
