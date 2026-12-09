// Écran « Comment jouer » affiché au lancement d'un jeu. Le texte vient de ui-commun/src/jeux.js.
// Il se ferme avec « OK » (bouton focalisé) ou tout seul après AUTO_CLOSE_MS ; la partie, elle,
// continue côté serveur : il ne bloque rien.
import { useEffect, useState } from 'react';
import { commentJouer } from '../../../ui-commun/src/jeux.js';

export const AUTO_CLOSE_MS = 20000;

export function HowToPlay({ gameId, onClose }) {
  const contenu = commentJouer(gameId);
  useEffect(() => {
    if (!contenu) return undefined;
    const timer = setTimeout(onClose, AUTO_CLOSE_MS);
    // La télé n'a aucun bouton de jeu : n'importe quelle touche de la télécommande ferme l'écran.
    const onKey = () => onClose();
    window.addEventListener('keydown', onKey);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [contenu, onClose]);
  if (!contenu) return null;
  return (
    <div className="howto" role="dialog" aria-modal="true" aria-labelledby="howto-title">
      <h1 id="howto-title">{contenu.titre}</h1>
      <ol className="howto-list">
        {contenu.phrases.map((phrase) => (
          <li key={phrase}>{phrase}</li>
        ))}
      </ol>
      <p className="muted">Appuyez sur une touche de la télécommande pour commencer.</p>
    </div>
  );
}

/** Retient les parties dont l'écran a déjà été vu (clé : code de salle + jeu). */
export function useHowToPlay(key) {
  const [seen, setSeen] = useState(null);
  return { visible: Boolean(key) && seen !== key, close: () => setSeen(key) };
}
