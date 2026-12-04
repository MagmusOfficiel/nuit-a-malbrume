/** Résultats d'actions personnelles pas encore refermés par le joueur. */
export const pendingResults = (game) => game.actionResults.filter((r) => game.resultChoices[r.resultId] !== 'done');

/**
 * Résultat privé d'une action. Rien ne part au serveur : parler ou se taire se joue à voix haute,
 * la carte rappelle seulement le choix du joueur.
 */
function ResultCard({ result, choice, onChoose }) {
  const onTv = result.announce === 'tv';
  const done = () => onChoose(result.resultId, 'done');
  return (
    <article className="result-card" aria-label={`Résultat : ${result.label}`}>
      <p className="result-tag">{onTv ? '📺 La télé l’annonce à tout le monde' : '🤫 Vous seul voyez ceci'}</p>
      <b>{result.label}</b>
      <p className="result-text">{result.text}</p>
      {onTv ? (
        <button type="button" className="btn" onClick={done}>
          J’ai compris
        </button>
      ) : choice === 'tell' ? (
        <>
          <p className="result-aloud">🔊 Racontez-le à voix haute, avec vos mots ou mot pour mot.</p>
          <button type="button" className="btn" onClick={done}>
            C’est dit
          </button>
        </>
      ) : (
        <div className="pair">
          <button type="button" className="btn" onClick={() => onChoose(result.resultId, 'tell')}>
            🗣 J’en parle
          </button>
          <button type="button" className="btn ghost" onClick={done}>
            🤐 Je le garde
          </button>
        </div>
      )}
    </article>
  );
}

export default function ActionResults({ game, actions }) {
  const pending = pendingResults(game);
  if (pending.length === 0) return null;
  return (
    <div className="results" role="status">
      {pending.map((r) => (
        <ResultCard key={r.resultId} result={r} choice={game.resultChoices[r.resultId]} onChoose={actions.chooseResult} />
      ))}
    </div>
  );
}
