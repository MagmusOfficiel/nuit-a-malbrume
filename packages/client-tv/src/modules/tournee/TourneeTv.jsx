// Télé de « Tournée générale » (docs/protocol.md §21). Elle affiche la carte, les règles virus
// actives, la progression des votes et la répartition à la clôture. Réservé aux plus de 18 ans :
// l'accueil rappelle la règle tant que l'hôte n'a pas confirmé l'âge sur son téléphone.
import { Countdown } from '../../../../ui-commun/src/Countdown.jsx';
import { repartition } from '../../../../ui-commun/src/jeux.js';

function Viruses({ viruses }) {
  if (!viruses?.length) return null;
  return (
    <ul className="tg-viruses" aria-label="Règles virus actives">
      {viruses.map((v) => (
        <li key={v.carteId}>
          🦠 {v.texte} <span className="muted">({v.restantes} carte{v.restantes > 1 ? 's' : ''} encore)</span>
        </li>
      ))}
    </ul>
  );
}

function Resultat({ view }) {
  const r = view.resultat;
  if (!r) return null;
  const nom = (id) => view.players.find((p) => p.id === id)?.name ?? '';
  if (r.kind === 'vote') {
    return (
      <div className="lg-reveal">
        <h2 className="lg-big">{r.designeName} est désigné(e) !</h2>
        <ol className="lg-tally" aria-label="Répartition des votes">
          {repartition(r.tally).map((row) => (
            <li key={row.choiceId} className={row.choiceId === r.designeId ? 'is-winner' : ''}>
              <span className="lg-tally-name">{row.label}</span>
              <span className="lg-tally-count">{row.count} voix</span>
            </li>
          ))}
        </ol>
        {r.method === 'tie' ? <p className="lg-tiebreak">🪙 Égalité : le sort a tranché.</p> : null}
        {view.carte?.consequence ? <p className="lg-big">{view.carte.consequence}</p> : null}
      </div>
    );
  }
  return (
    <div className="lg-reveal">
      <p>Déjà fait : {r.dejaIds.map(nom).join(', ') || 'personne'}</p>
      <p>Jamais : {r.jamaisIds.map(nom).join(', ') || 'personne'}</p>
      {r.sansReponseIds.length ? <p className="muted">Sans réponse : {r.sansReponseIds.map(nom).join(', ')}</p> : null}
      {view.carte?.consequence ? <p className="lg-big">{view.carte.consequence}</p> : null}
    </div>
  );
}

function Body({ view, clockOffset }) {
  switch (view.phase) {
    case 'accueil':
      return (
        <div className="lg-center">
          <p className="lg-big">{view.accueil.confirmationAge}</p>
          {view.accueil.regle ? <p>{view.accueil.regle}</p> : null}
          {view.accueil.rappelModeration ? <p className="muted">{view.accueil.rappelModeration}</p> : null}
          <p className="muted">L’hôte confirme sur son téléphone pour lancer la partie.</p>
        </div>
      );
    case 'carte':
      return (
        <div className="lg-center">
          <p className="ph-kicker">
            {view.carte.typeNom} · {view.carte.ambianceNom}
          </p>
          <p className="lg-big tg-card-text">{view.carte.texte}</p>
          {view.carte.consequence ? <p className="tg-consequence">{view.carte.consequence}</p> : null}
        </div>
      );
    case 'vote': {
      const voted = new Set(view.vote?.voted ?? []);
      return (
        <div className="lg-center">
          <p className="lg-big tg-card-text">{view.carte.texte}</p>
          <p>
            {voted.size} réponse(s) sur {view.players.length}
          </p>
          <ul className="lg-chips" aria-label="Réponses reçues">
            {view.players.map((p) => (
              <li key={p.id} className={`lg-chip${voted.has(p.id) ? ' has-voted' : ''}`}>
                {p.name}
                <span className="lg-sr">{voted.has(p.id) ? ' : a répondu' : ' : en attente'}</span>
                <span aria-hidden="true">{voted.has(p.id) ? ' ✓' : ''}</span>
              </li>
            ))}
          </ul>
          <Countdown deadline={view.deadline} durationMs={view.durationMs} clockOffset={clockOffset} label="Temps de vote" />
        </div>
      );
    }
    case 'resultat':
      return (
        <div className="lg-center">
          <p className="lg-big tg-card-text">{view.carte.texte}</p>
          <Resultat view={view} />
        </div>
      );
    case 'fin':
      return (
        <div className="lg-center">
          <h2 className="lg-winner">{view.stopped ? 'Partie arrêtée' : 'Fin de la partie'}</h2>
          {view.points ? (
            <ol className="ij-scores" aria-label="Points">
              {[...view.players].sort((a, b) => b.points - a.points).map((p) => (
                <li key={p.id}>
                  {p.name} : <b>{p.points} pt</b>
                </li>
              ))}
            </ol>
          ) : null}
          <p className="muted">L’hôte peut revenir au menu depuis son téléphone.</p>
        </div>
      );
    default:
      return null;
  }
}

/**
 * @param {object} props
 * @param {object|null} props.view vue publique du moteur (game:state)
 * @param {number} [props.clockOffset] heure du serveur moins heure locale
 */
export default function TourneeTv({ view, clockOffset = 0 }) {
  if (!view) {
    return (
      <main className="screen">
        <p role="status">On sort les cartes…</p>
      </main>
    );
  }
  return (
    <main className="screen tg-tv" data-phase={view.phase}>
      <header className="lg-head">
        <p className="lg-kicker">
          Tournée générale{view.numero > 0 && view.phase !== 'fin' ? ` · carte ${view.numero}/${view.total}` : ''}
        </p>
      </header>
      <section className="lg-body" aria-label="Carte en cours">
        <Body view={view} clockOffset={clockOffset} />
      </section>
      <Viruses viruses={view.viruses} />
    </main>
  );
}
