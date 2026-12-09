// Téléphone de « Tournée générale » (docs/protocol.md §21). Jeu réservé aux plus de 18 ans : rien
// ne se joue tant que l'hôte n'a pas confirmé l'âge. L'hôte passe les cartes, les autres votent.
// Le choix en cours vient de la vue privée (game:private) : personne d'autre ne le voit avant la clôture.
import { useState } from 'react';
import { Countdown } from '../../../../ui-commun/src/Countdown.jsx';
import { carteAVote } from '../../../../ui-commun/src/jeux.js';
import { Footer, Screen, Turn } from '../../components/ui.jsx';

function useAct(act) {
  const [busy, setBusy] = useState(false);
  const send = async (type, data = {}) => {
    if (busy) return null;
    setBusy(true);
    try {
      return await act(type, data);
    } finally {
      setBusy(false);
    }
  };
  return [send, busy];
}

function Accueil({ view, isHost, act }) {
  const [send, busy] = useAct(act);
  const [majeurs, setMajeurs] = useState(false);
  const a = view?.accueil ?? {};
  return (
    <>
      <Screen center>
        <p className="ph-kicker">Réservé aux plus de 18 ans</p>
        <h1 className="ph-h1">{a.titre ?? 'Tournée générale'}</h1>
        {a.regle ? <p className="muted">{a.regle}</p> : null}
        {a.rappelModeration ? <p className="muted small">{a.rappelModeration}</p> : null}
        {isHost ? (
          <>
            <label className="tg-check">
              <input type="checkbox" checked={majeurs} onChange={(e) => setMajeurs(e.target.checked)} />
              <span>{a.confirmationAge ?? 'Tous les joueurs ont plus de 18 ans'}</span>
            </label>
            <button type="button" className="btn primary" disabled={busy || !majeurs} onClick={() => send('CONFIRMER', { majeurs: true })}>
              {a.boutonConfirmation ?? 'Lancer la partie'}
            </button>
          </>
        ) : (
          <p role="status">En attente de l’hôte, qui doit confirmer l’âge des joueurs…</p>
        )}
      </Screen>
      {isHost ? (
        <Footer>
          <button type="button" className="btn" disabled={busy} onClick={() => send('ARRETER')}>
            Arrêter la partie
          </button>
        </Footer>
      ) : null}
    </>
  );
}

function Vote({ view, pv, act, clockOffset }) {
  const [send, busy] = useAct(act);
  const mine = pv?.vote?.myChoice ?? null;
  const jamais = view.carte?.type === 'jamais';
  return (
    <Screen className="vote">
      <Countdown deadline={view.deadline} durationMs={view.durationMs} clockOffset={clockOffset} label="Temps de vote" />
      <Turn>{jamais ? 'choisissez votre réponse' : 'choisissez un joueur'}</Turn>
      <p className="ph-kicker">Carte {view.numero}/{view.total}</p>
      <h1 className="ph-h2">{view.carte?.texte}</h1>
      <p className="muted">
        {jamais ? 'Répondez à la carte ci-dessus. Personne ne voit votre choix avant la fin.' : 'Choisissez le joueur qui correspond le mieux à la carte ci-dessus. Personne ne voit votre choix avant la fin.'}
      </p>
      <ul className="lg-targets" aria-label={jamais ? 'Réponses' : 'Joueurs'}>
        {view.vote.choices.map((c) => (
          <li key={c.id}>
            <button type="button" className={`choice${mine === c.id ? ' selected' : ''}`} aria-pressed={mine === c.id} disabled={busy} onClick={() => send('REPONSE', { choix: c.id })}>
              <span className="radio" aria-hidden="true" />
              <span>{c.label}</span>
            </button>
          </li>
        ))}
      </ul>
      <div role="status" aria-live="polite">
        {mine ? <p className="banner ok">✓ Réponse enregistrée. Vous pouvez encore changer d’avis.</p> : null}
      </div>
    </Screen>
  );
}

function Points({ view, act }) {
  const [send, busy] = useAct(act);
  return (
    <ul className="tg-points" aria-label="Points des joueurs">
      {view.players.map((p) => (
        <li key={p.id}>
          <span>
            {p.name} : <b>{p.points}</b>
          </span>
          <button type="button" className="btn" aria-label={`Retirer un point à ${p.name}`} disabled={busy} onClick={() => send('POINTS', { playerId: p.id, delta: -1 })}>
            −1
          </button>
          <button type="button" className="btn" aria-label={`Ajouter un point à ${p.name}`} disabled={busy} onClick={() => send('POINTS', { playerId: p.id, delta: 1 })}>
            +1
          </button>
        </li>
      ))}
    </ul>
  );
}

function Carte({ view, isHost, act, players = [], clockOffset = 0 }) {
  const [send, busy] = useAct(act);
  const enVote = view.phase === 'resultat' && carteAVote(view.carte);
  const hote = players.find((p) => p.isHost)?.name ?? 'l’hôte';
  return (
    <>
      <Screen center>
        {isHost ? <Turn>passez à la carte suivante quand le groupe est prêt</Turn> : <Turn who={hote}>il passe à la carte suivante</Turn>}
        <Countdown deadline={view.deadline} durationMs={view.durationMs} clockOffset={clockOffset} label="Temps restant" />
        <p className="ph-kicker">
          Carte {view.numero}/{view.total}
        </p>
        <h1 className="ph-h1">{enVote ? 'Résultat du vote' : 'Regardez la télé'}</h1>
        {view.carte ? <p className="muted">{view.carte.texte}</p> : null}
        {view.options?.sansAlcool && isHost ? <Points view={view} act={act} /> : null}
      </Screen>
      {isHost ? (
        <Footer>
          <button type="button" className="btn primary" disabled={busy} onClick={() => send('SUIVANTE', { numero: view.numero })}>
            Carte suivante
          </button>
          <button type="button" className="btn" disabled={busy} onClick={() => send('ARRETER')}>
            Arrêter la partie
          </button>
        </Footer>
      ) : null}
    </>
  );
}

function Fin({ view, isHost, returnToMenu }) {
  return (
    <>
      <Screen center>
        <p className="ph-kicker">Fin de la partie</p>
        <h1 className="ph-h1">{view.stopped ? 'Partie arrêtée' : 'Merci d’avoir joué !'}</h1>
        {view.points ? (
          <ol className="ij-scores" aria-label="Points">
            {[...view.players].sort((a, b) => b.points - a.points).map((p) => (
              <li key={p.id}>
                {p.name} : <b>{p.points}</b>
              </li>
            ))}
          </ol>
        ) : null}
      </Screen>
      {isHost ? (
        <Footer>
          <button type="button" className="btn primary" onClick={returnToMenu}>
            Revenir au menu
          </button>
        </Footer>
      ) : null}
    </>
  );
}

/**
 * @param {object} props propriétés de ModuleSlot (src/screens/ModuleScreen.jsx)
 */
export default function TourneePhone({ view, privateView: pv, isHost, act, returnToMenu, players = [], clockOffset = 0 }) {
  if (!view) {
    return (
      <Screen center>
        <p role="status">On sort les cartes…</p>
      </Screen>
    );
  }
  switch (view.phase) {
    case 'accueil':
      return <Accueil view={view} isHost={isHost} act={act} />;
    case 'vote':
      return view.vote ? <Vote view={view} pv={pv} act={act} clockOffset={clockOffset} /> : null;
    case 'fin':
      return <Fin view={view} isHost={isHost} returnToMenu={returnToMenu} />;
    default:
      return <Carte view={view} isHost={isHost} act={act} players={players} clockOffset={clockOffset} />;
  }
}
