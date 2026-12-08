// Télé de « Meurtre au manoir » (docs/protocol.md §18) : plan du manoir avec les pions, joueur dont
// c'est le tour, hypothèses publiques et réfutations (« Sacha a montré une carte à Jade »), puis la
// solution, révélée en fin de partie seulement : la vue publique ne la contient pas avant.
// La télé n'a aucune commande : tout se joue sur les téléphones.
import { FallbackImage } from '../../../../ui-commun/src/FallbackImage.jsx';
import { Countdown } from '../../../../ui-commun/src/Countdown.jsx';
import {
  LAYOUT,
  TITRE,
  cardImagePath,
  cardName,
  etapeText,
  historyLine,
  hypothesisText,
  namesOf,
  sceneImagePath
} from '../../../../ui-commun/src/manoir.js';
import { assetUrl } from '../../game/assets.js';

const initial = (nom) => (nom ?? '?').replace(/^(Père|La|Le|L')\s*/i, '').charAt(0).toUpperCase();

/** Pion d'un suspect ; le nom complet est lu par les lecteurs d'écran. */
export function Pawn({ pion, joueur, current = false }) {
  const label = joueur ? `${pion.nom} (${joueur})` : pion.nom;
  return (
    <span className={`mn-pawn${current ? ' is-current' : ''}`} style={{ '--c': pion.couleur }} title={label}>
      <span aria-hidden="true">{initial(pion.nom)}</span>
      <span className="mn-sr">{label}</span>
    </span>
  );
}

/** Plan vu de dessus : pièces, couloirs, pions ; destinations accessibles en surbrillance. */
export function Plan({ view }) {
  const names = namesOf(view);
  const currentPion = view.joueurs.find((j) => j.id === view.tour?.joueurId)?.pion?.id ?? null;
  const reachCases = new Set((view.tour?.etape === 'deplacement' ? view.tour.destinations?.cases ?? [] : []).map((c) => `${c.x},${c.y}`));
  const reachPieces = new Set(view.tour?.etape === 'deplacement' ? view.tour.destinations?.pieces ?? [] : []);
  const scene = view.refutation && !view.over ? view.refutation.hypothese.piece : null;
  const inCorridor = new Map();
  const inRoom = new Map();
  for (const p of view.pions) {
    if (p.position?.piece) inRoom.set(p.position.piece, [...(inRoom.get(p.position.piece) ?? []), p]);
    else if (p.position) inCorridor.set(`${p.position.x},${p.position.y}`, p);
  }
  return (
    <section
      className="mn-plan"
      aria-label="Plan du manoir"
      style={{ '--cols': LAYOUT.largeur, '--rows': LAYOUT.hauteur }}
    >
      {LAYOUT.couloirs.map((c) => {
        const k = `${c.x},${c.y}`;
        const pion = inCorridor.get(k);
        return (
          <span
            key={k}
            className={`mn-cell${c.porte ? ' is-door' : ''}${reachCases.has(k) ? ' is-reachable' : ''}`}
            style={{ gridColumn: c.x + 1, gridRow: c.y + 1 }}
          >
            {pion ? <Pawn pion={pion} joueur={names[pion.joueurId]} current={pion.id === currentPion} /> : null}
          </span>
        );
      })}
      {LAYOUT.pieces.map((p) => {
        const pions = inRoom.get(p.id) ?? [];
        return (
          <div
            key={p.id}
            className={`mn-room${reachPieces.has(p.id) ? ' is-reachable' : ''}${scene === p.id ? ' is-scene' : ''}`}
            style={{ gridColumn: `${p.x0 + 1} / ${p.x1 + 2}`, gridRow: `${p.y0 + 1} / ${p.y1 + 2}` }}
            aria-label={`${p.nom}${pions.length ? ` : ${pions.map((x) => x.nom).join(', ')}` : ''}`}
            role="group"
          >
            <span className="mn-room-art" aria-hidden="true">
              <FallbackImage src={assetUrl(cardImagePath(p.id))} alt="" placeholder={<span />} />
            </span>
            <span className="mn-room-name">{p.nom}</span>
            {pions.length ? (
              <span className="mn-room-pawns">
                {pions.map((x) => (
                  <Pawn key={x.id} pion={x} joueur={names[x.joueurId]} current={x.id === currentPion} />
                ))}
              </span>
            ) : null}
            {p.passageVers ? <span className="mn-room-passage">⇄ {cardName(p.passageVers)}</span> : null}
          </div>
        );
      })}
    </section>
  );
}

/** Hypothèse en cours et réfutation : jamais la carte montrée, seulement qui l'a montrée. */
function Refutation({ view }) {
  const r = view.refutation;
  if (!r) return null;
  const names = namesOf(view);
  let statut = '';
  if (r.statut === 'attente') statut = `${names[r.refuteurId]} doit montrer une carte à ${names[r.enqueteurId]}…`;
  if (r.statut === 'montree') statut = `${names[r.refuteurId]} a montré une carte à ${names[r.enqueteurId]}.`;
  if (r.statut === 'personne') statut = "Personne n'a pu réfuter.";
  return (
    <section className="mn-panel" aria-label="Hypothèse en cours">
      <h2>Hypothèse de {names[r.enqueteurId]}</h2>
      <p className="mn-hypothese">{hypothesisText(r.hypothese)}</p>
      <p className="mn-statut" role="status">
        {statut}
      </p>
    </section>
  );
}

function Players({ view }) {
  return (
    <section className="mn-panel" aria-label="Enquêteurs">
      <h2>Enquêteurs</h2>
      <ul className="mn-players">
        {view.joueurs.map((j) => {
          const current = j.id === view.tour?.joueurId && !view.over;
          return (
            <li key={j.id} className={`${current ? 'is-current' : ''}${j.elimine ? ' is-out' : ''}`.trim() || undefined}>
              {j.pion ? <Pawn pion={j.pion} /> : null}
              <span>{j.name}</span>
              <span className="mn-pion-name">{j.pion?.nom}</span>
              {j.elimine ? <span className="mn-sr"> (hors de l'enquête)</span> : null}
              {current ? <span className="mn-sr"> (son tour)</span> : null}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Journal({ view }) {
  const names = namesOf(view);
  const lines = [...view.historique].reverse().slice(0, 6);
  if (!lines.length) return null;
  return (
    <section className="mn-panel" aria-label="Journal de l'enquête">
      <h2>Journal</h2>
      <ol className="mn-journal">
        {lines.map((h, i) => (
          <li key={`${h.type}-${h.numero ?? i}-${i}`}>
            {h.type === 'hypothese' ? `${names[h.enqueteurId]} : ${hypothesisText(h.hypothese)}. ` : ''}
            {historyLine(h, names)}
          </li>
        ))}
      </ol>
    </section>
  );
}

/** Révélation de la solution (fin de partie seulement). */
export function Solution({ view }) {
  const names = namesOf(view);
  const s = view.solution;
  return (
    <section className="mn-ending" aria-label="Solution">
      <h2 className="mn-winner">{view.gagnantId ? `${names[view.gagnantId]} a démasqué le meurtrier !` : "Le meurtrier s'en tire."}</h2>
      {s ? (
        <>
          <p className="mn-hypothese">C'était {hypothesisText(s)}.</p>
          <ul className="mn-solution">
            {[
              ['Le coupable', s.suspect],
              ["L'arme", s.arme],
              ['La pièce', s.piece]
            ].map(([type, id]) => (
              <li key={id}>
                <span className="mn-solution-type">{type}</span>
                <FallbackImage src={assetUrl(cardImagePath(id))} alt={cardName(id)} className="mn-card-art" />
                <span className="mn-solution-name">{cardName(id)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <p className="muted">L'hôte peut revenir au menu depuis son téléphone.</p>
    </section>
  );
}

/**
 * @param {object} props
 * @param {object|null} props.view vue publique du moteur (game:state)
 * @param {object} props.room état de la salle (réglages du jeu dans room.game.settings)
 * @param {number} [props.clockOffset] heure du serveur moins heure locale
 */
export default function ManoirTv({ view, room, clockOffset = 0 }) {
  if (!view) {
    return (
      <main className="screen mn-tv">
        <p role="status">Les enquêteurs entrent dans le manoir…</p>
      </main>
    );
  }
  const settings = room?.game?.settings ?? {};
  const names = namesOf(view);
  const current = view.joueurs.find((j) => j.id === view.tour?.joueurId);
  const durationMs = (view.phase === 'refutation' ? settings.refutationSecondes ?? 45 : settings.tourSecondes ?? 120) * 1000;
  return (
    <main className={`screen mn-tv${view.over ? ' is-over' : ''}`} data-phase={view.phase}>
      <div className="mn-backdrop" aria-hidden="true">
        <FallbackImage src={assetUrl(sceneImagePath(view))} alt="" placeholder={<span className="mn-backdrop-empty" />} />
      </div>
      <header className="mn-head">
        <div>
          <p className="mn-kicker">{TITRE}</p>
          <h1 className="mn-title">
            {view.over ? (
              "L'enquête est close"
            ) : (
              <>
                {current?.pion ? <Pawn pion={current.pion} current /> : null}
                Tour {view.numeroTour} · {names[view.tour?.joueurId]} {etapeText(view.phase === 'refutation' ? 'refutation' : view.tour?.etape)}
                {view.tour?.de ? ` (dé : ${view.tour.de})` : ''}
              </>
            )}
          </h1>
        </div>
        {view.over ? null : <Countdown deadline={view.deadline} durationMs={durationMs} clockOffset={clockOffset} label="Temps du tour" />}
      </header>
      {view.over ? (
        <Solution view={view} />
      ) : (
        <div className="mn-layout">
          <Plan view={view} />
          <div className="mn-side">
            <p className="mn-annonce" aria-live="polite">
              {view.annonce ?? ''}
            </p>
            <Refutation view={view} />
            <Players view={view} />
            <Journal view={view} />
          </div>
        </div>
      )}
    </main>
  );
}
