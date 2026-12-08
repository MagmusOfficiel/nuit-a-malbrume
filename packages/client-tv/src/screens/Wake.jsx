import { useEffect, useState } from 'react';
import { waitForServer } from '../health.js';

const BUTTONS_DELAY_S = 20;

/** TV-02 : écran « réveil du serveur ». */
export function Wake({ serverUrl, native, onReady, onChangeUrl, onQuit }) {
  const [run, setRun] = useState(0);
  const [attempt, setAttempt] = useState(1);
  const [elapsed, setElapsed] = useState(0);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    const start = Date.now();
    setFailed(false);
    setAttempt(1);
    setElapsed(0);
    const clock = setInterval(() => setElapsed(Math.floor((Date.now() - start) / 1000)), 1000);
    waitForServer(serverUrl, { signal: controller.signal, onAttempt: setAttempt }).then((result) => {
      if (result === 'aborted') return;
      clearInterval(clock);
      if (result === 'ok') onReady();
      else setFailed(true);
    });
    return () => {
      controller.abort();
      clearInterval(clock);
    };
  }, [serverUrl, run, onReady]);

  const canRetry = failed || elapsed >= BUTTONS_DELAY_S;

  return (
    <main className="screen">
      <p className="brand-mark">GameNight</p>
      <h1>{failed ? 'Le serveur ne répond pas' : 'Réveil du serveur…'}</h1>
      {failed ? (
        <p>Vérifiez la connexion Internet de la télé et l'adresse du serveur.</p>
      ) : (
        <>
          <p>L'hébergement gratuit s'endort quand personne ne joue. Le réveil prend environ 50 secondes.</p>
          <div className="dots" aria-hidden="true"><span /><span /><span /></div>
          <p role="status">Tentative {attempt} · {elapsed} s</p>
        </>
      )}
      <p className="url">{serverUrl}</p>
      <div className="actions">
        {canRetry && (
          <button type="button" className="mb-focusable primary" onClick={() => setRun((n) => n + 1)}>
            Réessayer maintenant
          </button>
        )}
        {native && (
          <button type="button" className="mb-focusable" data-autofocus onClick={onChangeUrl}>
            Changer l'adresse
          </button>
        )}
        {native && canRetry && (
          <button type="button" className="mb-focusable" onClick={onQuit}>Quitter</button>
        )}
      </div>
    </main>
  );
}
