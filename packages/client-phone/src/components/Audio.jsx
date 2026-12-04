import { useEffect, useRef, useState } from 'react';
import { Sheet } from './ui.jsx';

// Le serveur limite la cadence des messages : un glissement du curseur n'envoie que la valeur posée.
const SEND_DELAY_MS = 250;
const STEP = 10;

/** Son de la télé (docs/protocol.md §14). Réservé à l'hôte : l'appelant s'en assure. */
export function AudioControls({ audio, actions }) {
  const [draft, setDraft] = useState(null);
  const waiting = useRef(null);
  const volume = draft ?? audio.volume;

  const flush = () => {
    const job = waiting.current;
    if (!job) return;
    waiting.current = null;
    clearTimeout(job.timer);
    // Refusé ou non, l'affichage revient au réglage connu du serveur.
    actions.setAudio({ volume: job.value }).then(() => {
      if (!waiting.current) setDraft(null);
    });
  };
  const flushRef = useRef(flush);
  flushRef.current = flush;
  // Fermer la feuille ne perd pas le dernier réglage.
  useEffect(() => () => flushRef.current(), []);

  const change = (value) => {
    const next = Math.min(100, Math.max(0, value));
    setDraft(next);
    clearTimeout(waiting.current?.timer);
    waiting.current = { value: next, timer: setTimeout(() => flushRef.current(), SEND_DELAY_MS) };
  };

  return (
    <fieldset className="audio">
      <legend>Son de la télé</legend>
      <label className="small" htmlFor="volume">
        Volume : {volume} %{audio.muted ? ' (son coupé)' : ''}
      </label>
      <div className="volume">
        <button type="button" className="btn" aria-label="Baisser le volume" disabled={volume <= 0} onClick={() => change(volume - STEP)}>
          −
        </button>
        <input id="volume" type="range" min="0" max="100" step="5" value={volume} onChange={(e) => change(Number(e.target.value))} />
        <button type="button" className="btn" aria-label="Monter le volume" disabled={volume >= 100} onClick={() => change(volume + STEP)}>
          +
        </button>
      </div>
      <button type="button" className={`btn${audio.muted ? ' primary' : ''}`} onClick={() => actions.setAudio({ muted: !audio.muted })}>
        {audio.muted ? '🔊 Remettre le son' : '🔇 Couper le son'}
      </button>
    </fieldset>
  );
}

/** Accès au son hors partie (salon, fin), là où la barre de l'hôte n'existe pas. */
export function AudioButton({ audio, actions }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="sound-button" aria-label="Son de la télé" onClick={() => setOpen(true)}>
        {audio.muted ? '🔇' : '🔊'}
      </button>
      {open ? (
        <Sheet title="Réglages de l’hôte" onClose={() => setOpen(false)}>
          <AudioControls audio={audio} actions={actions} />
          <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
            Fermer
          </button>
        </Sheet>
      ) : null}
    </>
  );
}
