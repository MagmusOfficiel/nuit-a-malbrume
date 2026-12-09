// Télé de « L'Imposteur » (docs/protocol.md §19). Elle met en scène la vue publique du moteur :
// aucun mot, aucun thème, aucun rôle de joueur en jeu. Seuls les rôles des éliminés (annoncés par
// le moteur) et, au bilan, tous les rôles sont affichés.
import { Countdown } from '../../../../ui-commun/src/Countdown.jsx';
import { imposteurCamp, imposteurRole, imposteurTitre, nomDe, repartition } from '../../../../ui-commun/src/jeux.js';

function Chips({ players, doneIds, label }) {
  const done = new Set(doneIds);
  return (
    <ul className="lg-chips" aria-label={label}>
      {players.map((p) => (
        <li key={p.id} className={`lg-chip${done.has(p.id) ? ' has-voted' : ''}`}>
          {p.name}
          <span className="lg-sr">{done.has(p.id) ? ' : fait' : ' : en attente'}</span>
          <span aria-hidden="true">{done.has(p.id) ? ' ✓' : ''}</span>
        </li>
      ))}
    </ul>
  );
}

function Scores({ view }) {
  const rows = [...view.players].sort((a, b) => b.points - a.points);
  return (
    <ol className="ij-scores" aria-label="Points">
      {rows.map((p) => (
        <li key={p.id}>
          <span>{p.name}</span>
          {p.role ? <span className="muted"> ({imposteurRole(p.role)})</span> : null}
          <b> {p.points} pt</b>
        </li>
      ))}
    </ol>
  );
}

function Revelation({ view }) {
  const a = view.announcement;
  if (!a) return null;
  const rows = repartition(a.result?.tally);
  return (
    <div className="lg-reveal">
      <h2 className="lg-big">
        {a.name} est éliminé : c’était {imposteurRole(a.role)}
      </h2>
      {a.guess ? <p role="status">{a.guess.correct ? 'Mr. White a trouvé le mot des civils !' : 'Mr. White n’a pas trouvé le mot.'}</p> : null}
      <ol className="lg-tally" aria-label="Répartition des votes">
        {rows.map((row) => (
          <li key={row.choiceId} className={row.choiceId === a.eliminatedId ? 'is-winner' : ''}>
            <span className="lg-tally-name">{row.label}</span>
            <span className="lg-tally-count">{row.count} voix</span>
          </li>
        ))}
      </ol>
      {a.result?.method === 'tie' ? <p className="lg-tiebreak">🪙 Égalité : le sort a tranché.</p> : null}
    </div>
  );
}

function Body({ view, clockOffset }) {
  const alive = view.players.filter((p) => p.alive);
  switch (view.phase) {
    case 'decouverte':
      return (
        <div className="lg-center">
          <p className="lg-big">Regardez votre mot en secret sur votre téléphone.</p>
          <p className="muted">
            Dans cette partie : {view.composition.civil} civils, {view.composition.imposteur} imposteur(s)
            {view.composition.mrwhite ? ', 1 Mr. White' : ''}.
          </p>
          <Chips players={view.players} doneIds={view.players.filter((p) => p.ready).map((p) => p.id)} label="Joueurs prêts" />
        </div>
      );
    case 'parole':
      return (
        <div className="lg-center">
          <p className="lg-big">Un indice chacun, dans l’ordre, sans dire votre mot.</p>
          <ol className="ij-order" aria-label="Ordre de parole">
            {view.ordre.map((id) => (
              <li key={id}>{nomDe(view.players, id)}</li>
            ))}
          </ol>
        </div>
      );
    case 'vote':
      return (
        <div className="lg-center">
          <p className="lg-big">
            {view.vote?.voted.length ?? 0} vote(s) sur {alive.length}
          </p>
          <Chips players={alive} doneIds={view.vote?.voted ?? []} label="Votes reçus" />
        </div>
      );
    case 'mrwhite':
      return (
        <div className="lg-center">
          <p className="lg-big">{view.announcement?.name} était Mr. White : il tente de deviner le mot des civils…</p>
        </div>
      );
    case 'revelation':
      return <Revelation view={view} />;
    case 'bilan':
    case 'fin':
      return (
        <div className="lg-center">
          <h2 className="lg-winner">{view.winner ? `Victoire : ${imposteurCamp(view.winner.camp)}` : 'Partie terminée'}</h2>
          <Scores view={view} />
          {view.over ? <p className="muted">L’hôte peut revenir au menu depuis son téléphone.</p> : null}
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
export default function ImposteurTv({ view, clockOffset = 0 }) {
  if (!view) {
    return (
      <main className="screen">
        <p role="status">Les mots se distribuent…</p>
      </main>
    );
  }
  const showTimer = !view.over && typeof view.deadline === 'number';
  return (
    <main className="screen ij-tv" data-phase={view.phase}>
      <header className="lg-head">
        <p className="lg-kicker">
          L’Imposteur · partie {view.partie}/{view.parties}
        </p>
        <h1 className="lg-title">{imposteurTitre(view.phase)}</h1>
        {showTimer ? <Countdown deadline={view.deadline} clockOffset={clockOffset} /> : null}
      </header>
      <section className="lg-body" aria-label={imposteurTitre(view.phase)}>
        <Body view={view} clockOffset={clockOffset} />
      </section>
    </main>
  );
}
