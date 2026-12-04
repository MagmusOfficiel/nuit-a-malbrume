import { useEffect, useState } from 'react';
import ActionResults, { pendingResults } from '../components/ActionResults.jsx';

const RISKS = { faible: 'Risque faible', moyen: 'Risque moyen', eleve: 'Risque élevé' };

/**
 * Panneau des actions personnelles (docs/architecture.md §14), à côté du vote du groupe :
 * il ne le bloque jamais, et une seule action est possible par vote.
 */
export default function PersonalActions({ game, actions }) {
  const vote = game.vote;
  const [pending, setPending] = useState(null);
  useEffect(() => setPending(null), [vote.voteId]);

  const offers = vote.personalActions ?? [];
  const played = Boolean(vote.yourActionId);
  const expired = !played && game.expiredVoteId === vote.voteId;
  const open = !played && !vote.closed && offers.length > 0;
  const results = pendingResults(game).length > 0;
  if (!open && !played && !expired && !results) return null;

  const perform = async (actionId) => {
    setPending(actionId);
    await actions.performAction(vote.voteId, actionId);
    setPending(null);
  };

  return (
    <section className="personal" aria-labelledby="personal-title">
      <h2 id="personal-title">Pour vous seul, en plus du vote</h2>
      {open ? (
        <>
          <p className="muted small">Facultatif. Une seule action, sans retour en arrière.</p>
          {offers.map((a) => (
            <button type="button" key={a.id} className={`action risk-${a.risk}`} disabled={pending !== null} onClick={() => perform(a.id)}>
              <span className="action-label">{a.label}</span>
              <span className="action-risk">
                <b>{RISKS[a.risk] ?? 'Risque'}</b> · {a.riskHint}
              </span>
            </button>
          ))}
        </>
      ) : null}
      {played && !results ? <p className="muted small">✓ Action faite. Son résultat reste dans l’onglet Inventaire.</p> : null}
      {expired ? <p className="muted small">Trop tard : le vote est clos.</p> : null}
      <ActionResults game={game} actions={actions} />
    </section>
  );
}
