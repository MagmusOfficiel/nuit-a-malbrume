import { useState } from 'react';
import { Footer, Paper, Screen } from './ui.jsx';

/** Les secrets marqués « À lire à voix haute » se partagent ; les autres restent au choix du joueur. */
export const isAloud = (text) => /^\s*à lire à voix haute/i.test(text);

/** Plein écran d'un ou plusieurs secrets (nouveaux, ou relecture de « Mes secrets »). */
export function SecretView({ secrets, fresh, onClose }) {
  return (
    <>
      <Screen className="secrets">
        <p className={`ph-kicker center-text${fresh ? ' alert' : ''}`}>
          {fresh ? 'Nouveau secret · ne montrez pas votre écran' : 'Mes secrets · ne montrez pas votre écran'}
        </p>
        <div className="stack">
          {secrets.map((s) => (
            <Paper key={s.secretId} tag="Secret" text={s.text} aloud={isAloud(s.text)} />
          ))}
        </div>
        {fresh ? <p className="muted small center-text">Ce secret reste dans « Mes secrets » jusqu’à la fin de la partie.</p> : null}
      </Screen>
      <Footer>
        <button type="button" className="btn primary" onClick={onClose}>
          {fresh ? 'J’ai compris' : 'Fermer'}
        </button>
      </Footer>
    </>
  );
}

/** Bouton « Mes secrets (N) » et sa liste, présent dès le premier secret. */
export function SecretsButton({ secrets }) {
  const [open, setOpen] = useState(false);
  if (secrets.length === 0) return null;
  return (
    <>
      <button type="button" className="btn ghost secrets-button" onClick={() => setOpen(true)}>
        📜 Mes secrets ({secrets.length})
      </button>
      {open ? (
        <div className="cover" role="dialog" aria-modal="true" aria-label="Mes secrets">
          <SecretView secrets={secrets} fresh={false} onClose={() => setOpen(false)} />
        </div>
      ) : null}
    </>
  );
}
