import { useCallback, useEffect, useState } from 'react';
import { App as NativeApp } from '@capacitor/app';
import { handleDpadKey } from './dpad.js';
import {
  canOpenRemote,
  isEmbeddedShell,
  isRemotePage,
  readStoredUrl,
  remoteTvUrl,
  resolveServerUrl,
  storeUrl
} from './serverUrl.js';
import { GameRoot } from './GameRoot.jsx';
import { ServerSetup } from './screens/ServerSetup.jsx';
import { Wake } from './screens/Wake.jsx';

const CANVAS_W = 1920;
const CANVAS_H = 1080;

const computeScale = () => Math.min(window.innerWidth / CANVAS_W, window.innerHeight / CANVAS_H);

/** Met le canevas 1920 × 1080 à l'échelle de la fenêtre (souvent 960 × 540 en CSS sur une télé). */
function useCanvasScale() {
  const [scale, setScale] = useState(computeScale);
  useEffect(() => {
    const onResize = () => setScale(computeScale());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return scale;
}

const openPage = (url) => window.location.replace(url);

export function App({
  native,
  buildUrl = import.meta.env.VITE_SERVER_URL,
  pageOrigin = window.location.origin,
  openRemote = openPage
}) {
  const [serverUrl, setServerUrl] = useState(() =>
    resolveServerUrl({
      native,
      stored: readStoredUrl(window.localStorage),
      buildUrl,
      pageOrigin
    })
  );
  const [view, setView] = useState(serverUrl ? 'wake' : 'setup');
  const [quitOpen, setQuitOpen] = useState(false);
  const scale = useCanvasScale();

  // Dans l'APK, la coquille embarquée ne sert qu'à saisir l'adresse et à attendre le réveil :
  // ensuite, elle charge le client télé du serveur, toujours à jour (nouveaux jeux sans réinstaller).
  const ready = useCallback(() => {
    if (native && isEmbeddedShell(pageOrigin) && canOpenRemote(serverUrl)) {
      openRemote(remoteTvUrl(serverUrl));
      return;
    }
    setView('game');
  }, [native, pageOrigin, serverUrl, openRemote]);

  useEffect(() => {
    const onKey = (event) => handleDpadKey(event);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Il y a toujours un élément focusé quand l'écran contient des commandes.
  useEffect(() => {
    const scope = document.querySelector('[data-focus-scope]') ?? document.body;
    const active = document.activeElement;
    if (quitOpen || active === document.body || !scope.contains(active)) {
      scope.querySelector('[data-autofocus]')?.focus();
    }
  }, [view, quitOpen]);

  // Touche Retour de la télécommande.
  useEffect(() => {
    if (!native) return undefined;
    const listener = NativeApp.addListener('backButton', () => {
      if (quitOpen) setQuitOpen(false);
      else if (view === 'setup' && serverUrl) setView('wake');
      else setQuitOpen(true);
    });
    return () => {
      Promise.resolve(listener).then((handle) => handle.remove());
    };
  }, [native, quitOpen, view, serverUrl]);

  const common = {
    serverUrl,
    native,
    onChangeUrl: () => setView('setup'),
    onQuit: () => setQuitOpen(true)
  };

  return (
    <div className="stage" style={{ transform: `translate(-50%, -50%) scale(${scale})` }}>
      {view === 'setup' && (
        <ServerSetup
          initialUrl={serverUrl}
          native={native}
          onSubmit={(url) => {
            // Page distante : on charge directement le client télé du nouveau serveur.
            if (native && isRemotePage(pageOrigin) && canOpenRemote(url)) {
              openRemote(remoteTvUrl(url));
              return;
            }
            storeUrl(window.localStorage, url);
            setServerUrl(url);
            setView('wake');
          }}
          onCancel={() => (serverUrl ? setView('wake') : setQuitOpen(true))}
        />
      )}
      {view === 'wake' && <Wake {...common} onReady={ready} />}
      {view === 'game' && <GameRoot {...common} />}
      {quitOpen && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Quitter" data-focus-scope="">
          <h2>Quitter l'application ?</h2>
          <div className="actions">
            <button type="button" className="mb-focusable primary" data-autofocus onClick={() => setQuitOpen(false)}>
              Rester
            </button>
            <button type="button" className="mb-focusable" onClick={() => NativeApp.exitApp()}>Quitter</button>
          </div>
        </div>
      )}
    </div>
  );
}
