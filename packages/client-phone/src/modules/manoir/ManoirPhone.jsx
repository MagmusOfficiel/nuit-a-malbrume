// Téléphone de « Meurtre au manoir » (docs/protocol.md §18). Tout ce qui est secret vient de la vue
// privée du moteur (game:private), propre à ce joueur :
// - sa main, la carte qu'on lui montre et la carte qu'il doit montrer : dans des SecretCard ;
// - son tour : lancer le dé (ou passage secret), choisir une pièce accessible, formuler l'hypothèse ;
// - la réfutation : choisir laquelle de ses cartes montrer ;
// - l'accusation, permise à tout moment tant qu'on est dans l'enquête ;
// - le carnet d'enquête : coché automatiquement (sa main, les cartes vues), cochable à la main,
//   enregistré dans le stockage du navigateur pour survivre à un rechargement ou une reconnexion.
import { useState } from 'react';
import { SecretCard } from '../../../../ui-commun/src/SecretCard.jsx';
import { FallbackImage } from '../../../../ui-commun/src/FallbackImage.jsx';
import { Countdown } from '../../../../ui-commun/src/Countdown.jsx';
import {
  MARK_LABELS,
  TYPE_LABELS,
  TYPE_ORDER,
  autoMarks,
  cardImagePath,
  cardName,
  cardsOfType,
  etapeText,
  handFingerprint,
  historyLine,
  hypothesisText,
  loadNotebook,
  lower,
  moveOptions,
  namesOf,
  nextMark,
  notebookKey,
  passageDepuis,
  saveNotebook,
  who
} from '../../../../ui-commun/src/manoir.js';
import { Footer, Screen, Sheet, Turn } from '../../components/ui.jsx';

/** Adresse d'une image du dossier assets/ (servi à la racine par le serveur). */
const imageUrl = (path) => (path ? `${import.meta.env?.BASE_URL ?? '/'}${path}` : null);

const TYPE_SINGULIER = { suspect: 'Suspect', arme: 'Arme', piece: 'Pièce' };

function safeStorage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Envoie une action et garde les boutons occupés jusqu'à l'accusé du serveur. */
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

// ---------------------------------------------------------------------------
// Carnet d'enquête
// ---------------------------------------------------------------------------

/**
 * Marques manuelles du carnet, enregistrées par salle et par joueur. L'empreinte de la main
 * distingue deux parties successives dans la même salle : une nouvelle donne repart d'un carnet vierge.
 */
export function useNotebook({ roomCode, playerId, main, storage }) {
  const key = notebookKey(roomCode, playerId);
  const fingerprint = handFingerprint(main);
  const [state, setState] = useState(() => ({ key, fingerprint, marks: loadNotebook(storage, key, fingerprint) }));
  let current = state;
  if (state.key !== key || state.fingerprint !== fingerprint) {
    current = { key, fingerprint, marks: loadNotebook(storage, key, fingerprint) };
    setState(current);
  }
  const toggle = (cardId) => {
    const mark = nextMark(current.marks[cardId]);
    const marks = { ...current.marks };
    if (mark) marks[cardId] = mark;
    else delete marks[cardId];
    saveNotebook(storage, key, fingerprint, marks);
    setState({ key, fingerprint, marks });
  };
  return { marks: current.marks, toggle };
}

const BOX = { '': '', x: '✗', '?': '?' };

/** Carnet : une ligne par carte, groupées par suspects, armes et pièces. */
export function Notebook({ pv, names, marks, onToggle }) {
  const auto = autoMarks(pv);
  return (
    <div className="mn-nb">
      <p className="mn-nb-legend">✓ coché pour vous : vos cartes et celles qu'on vous a montrées. Touchez une autre ligne : ✗ écarté, ? soupçon, puis vide.</p>
      {TYPE_ORDER.map((type) => (
        <section key={type} aria-label={TYPE_LABELS[type]}>
          <h3>{TYPE_LABELS[type]}</h3>
          <ul className="mn-nb-list">
            {cardsOfType(type).map((c) => {
              const a = auto[c.id];
              if (a) {
                const why = a.source === 'main' ? 'votre carte' : `montrée par ${a.parIds.map((id) => names[id] ?? id).join(', ')}`;
                return (
                  <li key={c.id}>
                    <span className="mn-nb-row is-auto" role="checkbox" aria-checked="true" aria-disabled="true" aria-label={`${c.nom} : ${why}`}>
                      <span className="mn-nb-box" aria-hidden="true">
                        ✓
                      </span>
                      <span>
                        <span className="mn-nb-name">{c.nom}</span>
                        <span className="mn-nb-why">{why}</span>
                      </span>
                    </span>
                  </li>
                );
              }
              const mark = marks[c.id] ?? '';
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    className={`mn-nb-row${mark === 'x' ? ' is-x' : ''}${mark === '?' ? ' is-q' : ''}`}
                    role="checkbox"
                    aria-checked={mark === 'x' ? 'true' : mark === '?' ? 'mixed' : 'false'}
                    aria-label={`${c.nom} : ${MARK_LABELS[mark]}`}
                    onClick={() => onToggle(c.id)}
                  >
                    <span className="mn-nb-box" aria-hidden="true">
                      {BOX[mark]}
                    </span>
                    <span className="mn-nb-name">{c.nom}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Cartes
// ---------------------------------------------------------------------------

export function CardLine({ card, extra = null }) {
  return (
    <>
      <FallbackImage src={imageUrl(cardImagePath(card.id))} alt={card.nom} className="mn-card-art" />
      <span className="mn-card-text">
        <span className="mn-card-type">{TYPE_SINGULIER[card.type]}</span>
        <b>{card.nom}</b>
        {extra}
      </span>
    </>
  );
}

function Hand({ pv, names }) {
  return (
    <>
      <ul className="mn-hand" aria-label="Vos cartes">
        {pv.main.map((c) => (
          <li key={c.id}>
            <CardLine card={c} />
          </li>
        ))}
      </ul>
      {pv.montrees.length ? (
        <p className="small muted">
          Vous avez montré : {pv.montrees.map((m) => `${m.carte.nom} à ${names[m.aId] ?? m.aId}`).join(' ; ')}.
        </p>
      ) : null}
    </>
  );
}

/** Liste de cartes à choisir (une seule à la fois). */
function CardPick({ legend, cards, value, onChange, disabled }) {
  return (
    <fieldset className="mn-pick-group">
      <legend>{legend}</legend>
      <ul className="mn-pick">
        {cards.map((c) => {
          const selected = value === c.id;
          return (
            <li key={c.id}>
              <button
                type="button"
                className={`choice${selected ? ' selected' : ''}`}
                aria-pressed={selected}
                disabled={disabled}
                onClick={() => onChange(c.id)}
              >
                <span className="radio" aria-hidden="true" />
                <span>{c.nom}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

// ---------------------------------------------------------------------------
// Réfutation
// ---------------------------------------------------------------------------

/** Je dois montrer une de mes cartes à l'enquêteur : le choix reste caché dans une SecretCard. */
export function Refute({ aRefuter, names, act }) {
  const [send, busy] = useAct(act);
  const [picked, setPicked] = useState(null);
  const enqueteur = names[aRefuter.enqueteurId] ?? aRefuter.enqueteurId;
  const choice = aRefuter.cartesPossibles.find((c) => c.id === picked) ?? null;
  return (
    <section className="mn-zone" aria-label="Réfuter">
      <h2 className="ph-h2">Montrez une carte à {enqueteur}</h2>
      <p>
        {enqueteur} soupçonne {hypothesisText(aRefuter.hypothese)}. Vous détenez de quoi réfuter : choisissez la carte à lui montrer, lui seul la verra.
      </p>
      <SecretCard title="Carte à montrer">
        <ul className="mn-pick" aria-label="Cartes que vous pouvez montrer">
          {aRefuter.cartesPossibles.map((c) => {
            const selected = picked === c.id;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  className={`choice${selected ? ' selected' : ''}`}
                  aria-pressed={selected}
                  disabled={busy}
                  onClick={() => setPicked(c.id)}
                >
                  <span className="radio" aria-hidden="true" />
                  <CardLine card={c} />
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" className="btn primary" disabled={busy || !choice} onClick={() => send('MONTRER', { carteId: choice.id })}>
          {choice ? `Montrer ${lower(choice.nom)} à ${enqueteur}` : 'Choisissez une carte'}
        </button>
      </SecretCard>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Mon tour
// ---------------------------------------------------------------------------

function HypothesisForm({ piece, act, called = false }) {
  const [send, busy] = useAct(act);
  const [suspectId, setSuspect] = useState(null);
  const [armeId, setArme] = useState(null);
  return (
    <section className="mn-zone" aria-label="Hypothèse">
      <h2 className="ph-h2">Votre hypothèse dans {lower(cardName(piece))}</h2>
      {called ? <p className="muted">Votre pion a été appelé ici : vous pouvez soupçonner sans lancer le dé.</p> : null}
      <CardPick legend="Qui ?" cards={cardsOfType('suspect')} value={suspectId} onChange={setSuspect} disabled={busy} />
      <CardPick legend="Avec quoi ?" cards={cardsOfType('arme')} value={armeId} onChange={setArme} disabled={busy} />
      <p>
        Où ? <b>{cardName(piece)}</b> (la pièce où vous êtes)
      </p>
      <button
        type="button"
        className="btn primary"
        disabled={busy || !suspectId || !armeId}
        onClick={() => send('HYPOTHESE', { suspectId, armeId })}
      >
        {suspectId && armeId ? `Soupçonner ${hypothesisText({ suspect: suspectId, arme: armeId, piece })}` : 'Choisissez un suspect et une arme'}
      </button>
    </section>
  );
}

function Move({ view, pv, act }) {
  const [send, busy] = useAct(act);
  const options = moveOptions(view?.tour?.destinations ?? null, pv.piece);
  return (
    <section className="mn-zone" aria-label="Déplacement">
      <p className="mn-dice" aria-label={`Dé : ${view?.tour?.de ?? '?'}`}>
        🎲 {view?.tour?.de ?? '?'}
      </p>
      {options.pieces.length ? (
        <>
          <h2 className="ph-h2">Entrer dans une pièce</h2>
          <ul className="mn-pick" aria-label="Pièces accessibles">
            {options.pieces.map((p) => (
              <li key={p.id}>
                <button type="button" className="choice" disabled={busy} onClick={() => send('DEPLACER', { pieceId: p.id })}>
                  <CardLine card={p} />
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>Aucune pièce n'est à portée ce tour-ci.</p>
      )}
      {options.approches.length ? (
        <>
          <h2 className="ph-h2">Ou s'arrêter dans le couloir</h2>
          <ul className="mn-pick" aria-label="Se rapprocher d'une pièce">
            {options.approches.map((a) => (
              <li key={a.pieceId}>
                <button type="button" className="choice" disabled={busy} onClick={() => send('DEPLACER', { x: a.x, y: a.y })}>
                  <span>
                    Se rapprocher de {lower(a.nom)}
                    <span className="mn-nb-why">encore {a.reste} pas</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

function MyTurn({ view, pv, names, act }) {
  const [send, busy] = useAct(act);
  const can = (a) => pv.actions.includes(a);
  const etape = view?.tour?.etape;
  const r = view?.refutation;
  const mine = r && r.enqueteurId === pv.me.id;
  let body = null;
  if (can('LANCER')) {
    const vers = can('PASSAGE') ? passageDepuis(pv.piece) : null;
    body = (
      <>
        <section className="mn-zone" aria-label="Lancer le dé">
          <h2 className="ph-h2">À vous de jouer</h2>
          <p>{pv.piece ? `Vous êtes dans ${lower(cardName(pv.piece))}.` : 'Vous êtes dans le couloir.'}</p>
          <button type="button" className="btn primary" disabled={busy} onClick={() => send('LANCER')}>
            🎲 Lancer le dé
          </button>
          {vers ? (
            <button type="button" className="btn" disabled={busy} onClick={() => send('PASSAGE')}>
              Passage secret vers {lower(cardName(vers))}
            </button>
          ) : null}
        </section>
        {can('HYPOTHESE') ? <HypothesisForm piece={pv.piece} act={act} called /> : null}
      </>
    );
  } else if (can('DEPLACER')) {
    body = <Move view={view} pv={pv} act={act} />;
  } else if (can('HYPOTHESE')) {
    body = <HypothesisForm piece={pv.piece} act={act} />;
  } else if (pv.phase === 'refutation' && mine) {
    body = (
      <section className="mn-zone" role="status">
        <h2 className="ph-h2">Vous soupçonnez {hypothesisText(r.hypothese)}</h2>
        <p>{names[r.refuteurId]} choisit une carte à vous montrer…</p>
      </section>
    );
  } else if (etape === 'apres') {
    body = (
      <section className="mn-zone" aria-label="Résultat">
        {pv.carteMontree ? (
          <>
            <h2 className="ph-h2">{names[pv.carteMontree.parId]} vous a montré une carte</h2>
            <SecretCard title="Carte montrée">
              <p className="mn-shown">
                <CardLine card={pv.carteMontree.carte} />
              </p>
              <p className="small muted">Elle est cochée dans votre carnet.</p>
            </SecretCard>
          </>
        ) : mine && r.statut === 'personne' ? (
          <>
            <h2 className="ph-h2">Personne n'a pu réfuter !</h2>
            <p>Personne ne détient {hypothesisText(r.hypothese)}. Si ce ne sont pas vos cartes, l'heure d'accuser est peut-être venue.</p>
          </>
        ) : (
          <p>Votre déplacement est terminé.</p>
        )}
      </section>
    );
  }
  return (
    <>
      {body}
      {can('FINIR_TOUR') ? (
        <button type="button" className="btn" disabled={busy} onClick={() => send('FINIR_TOUR')}>
          Terminer mon tour
        </button>
      ) : null}
    </>
  );
}

/** Ce que fait un autre joueur, résumé à partir de la vue publique. */
function OtherTurn({ view, pv, names }) {
  const r = view?.refutation;
  const tourId = view?.tour?.joueurId;
  return (
    <section className="mn-zone" role="status" aria-label="Tour en cours">
      <h2 className="ph-h2">
        Au tour de {names[tourId] ?? '…'} {etapeText(view?.phase === 'refutation' ? 'refutation' : view?.tour?.etape)}
      </h2>
      {r && r.statut === 'attente' ? (
        <p>
          {who(r.enqueteurId, names, pv.me.id)} soupçonne {hypothesisText(r.hypothese)}. {names[r.refuteurId]} doit montrer une carte.
        </p>
      ) : null}
      <p className="muted">Suivez le plan sur la télé.</p>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Accusation
// ---------------------------------------------------------------------------

export function AccusationForm({ act, onDone }) {
  const [send, busy] = useAct(act);
  const [suspectId, setSuspect] = useState(null);
  const [armeId, setArme] = useState(null);
  const [pieceId, setPiece] = useState(null);
  const complete = suspectId && armeId && pieceId;
  return (
    <div className="mn-nb">
      <p className="mn-warn">Attention : si vous vous trompez, vous quittez l'enquête (vous continuerez à montrer vos cartes).</p>
      <CardPick legend="Le coupable" cards={cardsOfType('suspect')} value={suspectId} onChange={setSuspect} disabled={busy} />
      <CardPick legend="L'arme" cards={cardsOfType('arme')} value={armeId} onChange={setArme} disabled={busy} />
      <CardPick legend="La pièce" cards={cardsOfType('piece')} value={pieceId} onChange={setPiece} disabled={busy} />
      <button
        type="button"
        className="btn danger"
        disabled={busy || !complete}
        onClick={async () => {
          const ack = await send('ACCUSER', { suspectId, armeId, pieceId });
          if (ack?.ok !== false) onDone();
        }}
      >
        {complete ? `J'accuse ${hypothesisText({ suspect: suspectId, arme: armeId, piece: pieceId })}` : 'Choisissez les trois cartes'}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Fin
// ---------------------------------------------------------------------------

function Ending({ pv, view, names, isHost, returnToMenu }) {
  const solution = pv.solution ?? view?.solution ?? null;
  const gagnantId = view?.gagnantId ?? null;
  return (
    <>
      <Screen className="mn-phone">
        <p className="ph-kicker">Fin de l'enquête</p>
        <h1 className="ph-h1">{gagnantId ? `${who(gagnantId, names, pv.me.id)} a démasqué le meurtrier` : "Le meurtrier s'en tire"}</h1>
        <p role="status">{gagnantId === pv.me.id ? 'Bravo, vous avez gagné !' : 'Vous avez perdu.'}</p>
        {solution ? (
          <section className="mn-zone" aria-label="Solution">
            <h2 className="ph-h2">La solution</h2>
            <ul className="mn-hand">
              {[solution.suspect, solution.arme, solution.piece].map((id) => (
                <li key={id}>
                  <CardLine card={{ id, nom: cardName(id), type: id === solution.suspect ? 'suspect' : id === solution.arme ? 'arme' : 'piece' }} />
                </li>
              ))}
            </ul>
          </section>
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

// ---------------------------------------------------------------------------
// Écran
// ---------------------------------------------------------------------------

/**
 * @param {object} props propriétés de ModuleSlot (src/screens/ModuleScreen.jsx)
 * @param {Storage|null} [props.notebookStorage] stockage du carnet (localStorage par défaut)
 */
export default function ManoirPhone({ view, privateView: pv, isHost, act, returnToMenu, clockOffset = 0, roomCode, notebookStorage }) {
  const storage = notebookStorage === undefined ? safeStorage() : notebookStorage;
  const notebook = useNotebook({ roomCode, playerId: pv?.me?.id, main: pv?.main, storage });
  const [accusing, setAccusing] = useState(false);
  if (!pv) {
    return (
      <Screen center>
        <p role="status">Distribution des cartes…</p>
      </Screen>
    );
  }
  const names = { ...namesOf(view), [pv.me.id]: pv.me.name };
  if (pv.phase === 'fin' || view?.over) {
    return <Ending pv={pv} view={view} names={names} isHost={isHost} returnToMenu={returnToMenu} />;
  }
  const lastLine = view?.historique?.length ? historyLine(view.historique[view.historique.length - 1], names) : null;
  return (
    <>
      <Screen className="mn-phone">
        <header className="mn-me">
          {pv.me.pion ? (
            <span className="mn-pawn" style={{ '--c': pv.me.pion.couleur }} aria-hidden="true">
              {pv.me.pion.nom.replace(/^(Père)\s*/, '').charAt(0)}
            </span>
          ) : null}
          <span className="mn-me-text">
            <b>{pv.me.name}</b>
            <span className="small muted">Votre pion : {pv.me.pion?.nom}</span>
          </span>
        </header>
        <Countdown deadline={pv.deadline} clockOffset={clockOffset} label={pv.phase === 'refutation' ? 'Temps pour réfuter' : 'Temps du tour'} />
        {pv.elimine ? (
          <p className="banner bad" role="status">
            Fausse accusation : vous ne jouez plus, mais vous montrez encore vos cartes.
          </p>
        ) : null}
        {view?.annonce ? (
          <p className="muted" aria-live="polite">
            {view.annonce}
          </p>
        ) : lastLine ? (
          <p className="muted">{lastLine}</p>
        ) : null}
        {pv.aRefuter ? <Turn>montrez une carte à l’enquêteur</Turn> : pv.monTour ? <Turn>c’est votre tour d’enquêter</Turn> : null}
        {pv.aRefuter ? <Refute key={`refute-${view?.refutation?.numero ?? ''}`} aRefuter={pv.aRefuter} names={names} act={act} /> : null}
        {pv.monTour ? <MyTurn view={view} pv={pv} names={names} act={act} /> : pv.aRefuter ? null : <OtherTurn view={view} pv={pv} names={names} />}
        <SecretCard title="Vos cartes">
          <Hand pv={pv} names={names} />
        </SecretCard>
        <SecretCard title="Carnet d'enquête">
          <Notebook pv={pv} names={names} marks={notebook.marks} onToggle={notebook.toggle} />
        </SecretCard>
      </Screen>
      {pv.actions.includes('ACCUSER') ? (
        <Footer>
          <button type="button" className="btn danger" onClick={() => setAccusing(true)}>
            Accuser…
          </button>
        </Footer>
      ) : null}
      {accusing ? (
        <Sheet title="Accusation" onClose={() => setAccusing(false)}>
          <AccusationForm act={act} onDone={() => setAccusing(false)} />
        </Sheet>
      ) : null}
    </>
  );
}
