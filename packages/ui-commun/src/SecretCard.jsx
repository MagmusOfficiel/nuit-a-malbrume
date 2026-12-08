// Carte secrète : le contenu est masqué par défaut. Un appui long (doigt, souris, ou Espace / Entrée
// maintenus) le révèle ; le bouton « Cacher » le masque de nouveau. Tant qu'il est masqué, le
// contenu n'est pas dans le DOM : ni un voisin ni un lecteur d'écran ne peut le lire.
import { useEffect, useRef, useState } from 'react';

export const HOLD_MS = 600;

const REVEAL_KEYS = new Set([' ', 'Enter']);

export function SecretCard({ title = 'Secret', children, holdMs = HOLD_MS, onReveal, onHide, className = '' }) {
  const [revealed, setRevealed] = useState(false);
  const [holding, setHolding] = useState(false);
  const timer = useRef(null);

  const clear = () => {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  };

  useEffect(() => clear, []);

  const startHold = () => {
    if (revealed || timer.current !== null) return;
    setHolding(true);
    timer.current = setTimeout(() => {
      timer.current = null;
      setHolding(false);
      setRevealed(true);
      onReveal?.();
    }, holdMs);
  };

  const cancelHold = () => {
    clear();
    setHolding(false);
  };

  const hide = () => {
    setRevealed(false);
    onHide?.();
  };

  return (
    <section className={`secret-card${revealed ? ' is-revealed' : ''} ${className}`.trim()} aria-label={title}>
      <header className="secret-card-head">
        <span className="secret-card-title">{title}</span>
        {revealed ? (
          <button type="button" className="secret-card-hide" onClick={hide}>
            Cacher
          </button>
        ) : null}
      </header>
      {revealed ? (
        <div className="secret-card-body" role="region" aria-live="polite" aria-label={`${title} (visible)`}>
          {children}
        </div>
      ) : (
        <button
          type="button"
          className={`secret-card-cover${holding ? ' is-holding' : ''}`}
          style={{ '--secret-hold': `${holdMs}ms` }}
          aria-label={`${title} masqué. Maintenez appuyé pour révéler.`}
          onPointerDown={startHold}
          onPointerUp={cancelHold}
          onPointerLeave={cancelHold}
          onPointerCancel={cancelHold}
          onKeyDown={(e) => {
            if (!REVEAL_KEYS.has(e.key)) return;
            e.preventDefault();
            if (!e.repeat) startHold();
          }}
          onKeyUp={(e) => REVEAL_KEYS.has(e.key) && cancelHold()}
          onBlur={cancelHold}
          // Pas de menu contextuel ni de sélection pendant l'appui long sur mobile.
          onContextMenu={(e) => e.preventDefault()}
        >
          <span aria-hidden="true" className="secret-card-lock">
            🔒
          </span>
          <span>{holding ? 'Continuez d’appuyer…' : 'Maintenez appuyé pour révéler'}</span>
          <span aria-hidden="true" className="secret-card-progress" />
        </button>
      )}
    </section>
  );
}
