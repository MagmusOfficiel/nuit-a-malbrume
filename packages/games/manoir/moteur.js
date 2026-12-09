// Moteur pur de « Meurtre au manoir » : ni I/O, ni Date.now(), ni Math.random().
// L'horloge (`now`) et l'aléa (`random`) sont injectés ; chaque fonction renvoie un nouvel état.
//
// Déroulement d'un tour (phase `tour`, champ `tour.etape`) :
//   debut       -> LANCER (dé) ou PASSAGE (passage secret depuis une pièce), ou HYPOTHESE si le
//                  pion du joueur a été appelé dans sa pièce depuis son dernier tour
//   deplacement -> DEPLACER vers une case de couloir ou une pièce accessible
//   hypothese   -> HYPOTHESE (suspect + arme, dans la pièce courante) ou FINIR_TOUR
//   (phase `refutation` : le premier joueur, dans l'ordre de jeu, qui détient une des trois
//    cartes en choisit une (MONTRER) ; elle n'est envoyée qu'à l'enquêteur)
//   apres       -> FINIR_TOUR
// ACCUSER est permis à tout moment à tout joueur encore en lice. Juste : il gagne. Fausse : il est
// éliminé de l'enquête mais garde ses cartes et continue à réfuter. Tous éliminés : fin sans gagnant.
//
// Secrets : la solution, les mains et la carte montrée n'apparaissent jamais dans publicView ;
// privateView ne contient que ce que ce joueur a le droit de savoir.

import { vote as voteEngine } from '@malbrume/engine';
import { CONTENT } from './contenu.js';

export const MIN_PLAYERS = 3;
export const MAX_PLAYERS = 6;

const SECONDS = 1000;
const COULOIR = '.';

export const DEFAULTS = { des: 1, tourSecondes: 120, refutationSecondes: 45 };

// ---------------------------------------------------------------------------
// Contenu et plan
// ---------------------------------------------------------------------------

const SUSPECTS = CONTENT.suspects.map((s) => s.id);
const ARMES = CONTENT.armes.map((a) => a.id);
const PIECES = CONTENT.pieces.map((p) => p.id);

/** Toutes les cartes : { id, type: 'suspect'|'arme'|'piece', nom }. */
export const CARTES = new Map([
  ...CONTENT.suspects.map((s) => [s.id, { id: s.id, type: 'suspect', nom: s.nom }]),
  ...CONTENT.armes.map((a) => [a.id, { id: a.id, type: 'arme', nom: a.nom }]),
  ...CONTENT.pieces.map((p) => [p.id, { id: p.id, type: 'piece', nom: p.nom }])
]);

const PLAN = CONTENT.plan;

/** Portes par pièce : liste des cases de couloir qui y donnent accès. */
const PORTES = new Map(PIECES.map((id) => [id, []]));
for (const porte of PLAN.portes) PORTES.get(porte.piece).push({ x: porte.couloir.x, y: porte.couloir.y });

/** Passages secrets, dans les deux sens. */
const PASSAGES = new Map();
for (const p of PLAN.passagesSecrets) {
  PASSAGES.set(p.de, p.vers);
  PASSAGES.set(p.vers, p.de);
}

const DEPARTS = new Map(PLAN.departs.map((d) => [d.suspect, { x: d.x, y: d.y }]));

const VOISINS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function estCouloir(x, y) {
  return y >= 0 && y < PLAN.cases.length && x >= 0 && x < PLAN.cases[y].length && PLAN.cases[y][x] === COULOIR;
}

const cle = (x, y) => `${x},${y}`;

export function carte(id) {
  return CARTES.get(id) ?? null;
}

export function passageDepuis(pieceId) {
  return PASSAGES.get(pieceId) ?? null;
}

/**
 * Destinations atteignables par un pion avec `pas` points de déplacement (jusqu'à `pas` cases).
 * Les cases de couloir occupées par un autre pion bloquent le passage. Sortir d'une pièce par une
 * porte coûte un pas ; entrer dans une pièce coûte un pas et termine le déplacement. On ne peut pas
 * revenir dans la pièce que l'on vient de quitter.
 * @returns {{ cases: {x:number,y:number}[], pieces: string[] }}
 */
export function destinations(positions, suspectId, pas) {
  const depart = positions[suspectId];
  const occupees = new Set();
  for (const [id, pos] of Object.entries(positions)) {
    if (id !== suspectId && pos && pos.piece === undefined) occupees.add(cle(pos.x, pos.y));
  }
  const dist = new Map();
  const file = [];
  const poser = (x, y, d) => {
    const k = cle(x, y);
    if (d > pas || occupees.has(k) || dist.has(k) || !estCouloir(x, y)) return;
    dist.set(k, d);
    file.push({ x, y, d });
  };
  if (depart.piece !== undefined) {
    for (const c of PORTES.get(depart.piece) ?? []) poser(c.x, c.y, 1);
  } else {
    dist.set(cle(depart.x, depart.y), 0);
    file.push({ x: depart.x, y: depart.y, d: 0 });
  }
  while (file.length) {
    const { x, y, d } = file.shift();
    for (const [dx, dy] of VOISINS) poser(x + dx, y + dy, d + 1);
  }
  const cases = [];
  for (const [k, d] of dist) {
    if (d === 0) continue;
    const [x, y] = k.split(',').map(Number);
    cases.push({ x, y });
  }
  cases.sort((a, b) => a.y - b.y || a.x - b.x);
  const pieces = PIECES.filter(
    (id) => id !== depart.piece && (PORTES.get(id) ?? []).some((c) => dist.has(cle(c.x, c.y)) && dist.get(cle(c.x, c.y)) <= pas - 1)
  );
  return { cases, pieces };
}

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------

function fail(state, code, message) {
  return { state, error: { code, message } };
}

function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = voteEngine.randomIndex(random, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function schedule(state, phase, durationMs, now) {
  const seq = state.seq + 1;
  return { ...state, phase, seq, timer: { id: `${phase}-${seq}`, durationMs }, timerDeadline: now + durationMs };
}

const nom = (state, id) => state.names[id] ?? id;
const minuscule = (texte) => texte.charAt(0).toLowerCase() + texte.slice(1);

function enLice(state, id) {
  return !state.elimines[id];
}

/** Joueurs à interroger pour une réfutation : les autres, dans l'ordre de jeu, après l'enquêteur. */
export function ordreRefutation(state, enqueteurId) {
  const i = state.ordre.indexOf(enqueteurId);
  const out = [];
  for (let k = 1; k < state.ordre.length; k += 1) out.push(state.ordre[(i + k) % state.ordre.length]);
  return out;
}

/** Cartes de la main d'un joueur qui réfutent une hypothèse. */
export function cartesQuiRefutent(state, joueurId, hypothese) {
  const voulues = new Set([hypothese.suspect, hypothese.arme, hypothese.piece]);
  return (state.mains[joueurId] ?? []).filter((c) => voulues.has(c));
}

// ---------------------------------------------------------------------------
// Création
// ---------------------------------------------------------------------------

/**
 * @param {object} p
 * @param {{id: string, name: string}[]} p.players  joueurs, dans l'ordre de jeu
 * @param {object} [p.settings]  { des, tourSecondes, refutationSecondes }
 * @param {number} [p.now]
 * @param {() => number} p.random
 * @param {{suspect:string, arme:string, piece:string}} [p.solution] solution imposée (tests)
 * @param {Record<string,string[]>} [p.mains] mains imposées (tests) : toutes les cartes hors solution
 * @param {Record<string,string>} [p.pions] pions imposés (tests) : joueur -> suspect
 * @param {string} [p.premierId] premier joueur imposé (tests)
 */
export function createGame({ players, settings = {}, now = 0, random, solution: forcedSolution, mains: forcedMains, pions: forcedPions, premierId }) {
  const ids = players.map((p) => p.id);
  if (ids.length < MIN_PLAYERS || ids.length > MAX_PLAYERS) {
    return { error: { code: 'PLAYER_COUNT_MISMATCH', message: `Meurtre au manoir se joue de ${MIN_PLAYERS} à ${MAX_PLAYERS} joueurs.` } };
  }
  const reglages = { ...DEFAULTS, ...settings };

  let solution;
  if (forcedSolution) {
    if (!SUSPECTS.includes(forcedSolution.suspect) || !ARMES.includes(forcedSolution.arme) || !PIECES.includes(forcedSolution.piece)) {
      return { error: { code: 'BAD_REQUEST', message: 'Solution imposée incohérente.' } };
    }
    solution = { suspect: forcedSolution.suspect, arme: forcedSolution.arme, piece: forcedSolution.piece };
  } else {
    solution = {
      suspect: voteEngine.pickRandom(random, SUSPECTS),
      arme: voteEngine.pickRandom(random, ARMES),
      piece: voteEngine.pickRandom(random, PIECES)
    };
  }
  const secretes = new Set([solution.suspect, solution.arme, solution.piece]);
  const reste = [...CARTES.keys()].filter((id) => !secretes.has(id));

  let mains;
  if (forcedMains) {
    const donnees = ids.flatMap((id) => forcedMains[id] ?? []);
    if (donnees.length !== reste.length || [...donnees].sort().join('|') !== [...reste].sort().join('|')) {
      return { error: { code: 'BAD_REQUEST', message: 'Mains imposées incohérentes.' } };
    }
    mains = Object.fromEntries(ids.map((id) => [id, [...(forcedMains[id] ?? [])]]));
  } else {
    // Distribution une à une, dans l'ordre de jeu : les mains diffèrent au plus d'une carte.
    mains = Object.fromEntries(ids.map((id) => [id, []]));
    shuffle(reste, random).forEach((c, i) => mains[ids[i % ids.length]].push(c));
  }

  let pions;
  if (forcedPions) {
    const choisis = ids.map((id) => forcedPions[id]);
    if (choisis.some((s) => !SUSPECTS.includes(s)) || new Set(choisis).size !== choisis.length) {
      return { error: { code: 'BAD_REQUEST', message: 'Pions imposés incohérents.' } };
    }
    pions = Object.fromEntries(ids.map((id, i) => [id, choisis[i]]));
  } else {
    const tires = shuffle(SUSPECTS, random);
    pions = Object.fromEntries(ids.map((id, i) => [id, tires[i]]));
  }

  const premier = premierId && ids.includes(premierId) ? premierId : ids[voteEngine.randomIndex(random, ids.length)];
  const positions = Object.fromEntries(SUSPECTS.map((s) => [s, { ...DEPARTS.get(s) }]));

  const state = {
    playerIds: ids,
    names: Object.fromEntries(players.map((p) => [p.id, p.name])),
    ordre: ids,
    pions,
    solution,
    mains,
    positions,
    reglages: {
      des: reglages.des,
      tourMs: reglages.tourSecondes * SECONDS,
      refutationMs: reglages.refutationSecondes * SECONDS
    },
    numeroTour: 0,
    tour: null,
    appeles: {},
    refutation: null,
    hypotheses: 0,
    historique: [],
    notes: Object.fromEntries(ids.map((id) => [id, []])),
    montrees: Object.fromEntries(ids.map((id) => [id, []])),
    elimines: {},
    partis: {},
    annonce: null,
    gagnantId: null,
    over: false,
    phase: null,
    seq: 0,
    timer: null,
    timerDeadline: null
  };
  return { state: commencerTour(state, premier, now) };
}

// ---------------------------------------------------------------------------
// Tours
// ---------------------------------------------------------------------------

function commencerTour(state, joueurId, now) {
  const next = {
    ...state,
    numeroTour: state.numeroTour + 1,
    tour: { joueurId, etape: 'debut', de: null, destinations: null },
    refutation: null
  };
  return schedule(next, 'tour', state.reglages.tourMs, now);
}

/** Prochain joueur en lice (et présent), après `joueurId` dans l'ordre de jeu ; null s'il n'y en a pas. */
export function joueurSuivant(state, joueurId) {
  const i = state.ordre.indexOf(joueurId);
  for (let k = 1; k <= state.ordre.length; k += 1) {
    const id = state.ordre[(i + k) % state.ordre.length];
    if (enLice(state, id) && !state.partis[id]) return id;
  }
  return null;
}

function terminer(state, gagnantId, annonce) {
  return { ...state, phase: 'fin', over: true, gagnantId, annonce, timer: null, timerDeadline: null };
}

function tourSuivant(state, now) {
  const suivant = joueurSuivant(state, state.tour.joueurId);
  if (!suivant) {
    if (state.playerIds.every((id) => state.elimines[id])) {
      return terminer(state, null, "Tous les enquêteurs se sont trompés. Le meurtrier s'en tire.");
    }
    // Plus personne de présent : on reste sur le même joueur (il reviendra peut-être).
    return commencerTour(state, state.tour.joueurId, now);
  }
  return commencerTour(state, suivant, now);
}

/** Vérifie que c'est le tour de ce joueur, à l'une des étapes permises. */
function verifierTour(state, joueurId, etapes) {
  if (state.over) return fail(state, 'WRONG_PHASE', 'La partie est terminée.');
  if (state.phase !== 'tour' || !state.tour) return fail(state, 'WRONG_PHASE', "Ce n'est pas le moment.");
  if (state.tour.joueurId !== joueurId) return fail(state, 'NOT_ALLOWED', "Ce n'est pas votre tour.");
  if (!etapes.includes(state.tour.etape)) return fail(state, 'WRONG_PHASE', "Ce n'est pas le moment.");
  return null;
}

function pieceDe(state, joueurId) {
  return state.positions[state.pions[joueurId]]?.piece ?? null;
}

/** Le joueur peut-il formuler une hypothèse maintenant ? */
export function peutHypothese(state, joueurId) {
  if (state.over || state.phase !== 'tour' || state.tour?.joueurId !== joueurId) return false;
  if (!pieceDe(state, joueurId)) return false;
  return state.tour.etape === 'hypothese' || (state.tour.etape === 'debut' && Boolean(state.appeles[joueurId]));
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export function lancer(state, joueurId, random) {
  const refus = verifierTour(state, joueurId, ['debut']);
  if (refus) return refus;
  let de = 0;
  for (let i = 0; i < state.reglages.des; i += 1) de += voteEngine.randomIndex(random, 6) + 1;
  const dest = destinations(state.positions, state.pions[joueurId], de);
  return {
    state: {
      ...state,
      appeles: { ...state.appeles, [joueurId]: false },
      tour: { ...state.tour, etape: 'deplacement', de, destinations: dest },
      annonce: `${nom(state, joueurId)} lance le dé : ${de}.`
    }
  };
}

function entrerDansPiece(state, joueurId, pieceId) {
  const suspect = state.pions[joueurId];
  return {
    ...state,
    positions: { ...state.positions, [suspect]: { piece: pieceId } },
    appeles: { ...state.appeles, [joueurId]: false },
    tour: { ...state.tour, etape: 'hypothese', destinations: null },
    annonce: `${nom(state, joueurId)} entre dans ${minuscule(carte(pieceId).nom)}.`
  };
}

export function passage(state, joueurId) {
  const refus = verifierTour(state, joueurId, ['debut']);
  if (refus) return refus;
  const ici = pieceDe(state, joueurId);
  const vers = ici ? passageDepuis(ici) : null;
  if (!vers) return fail(state, 'NOT_ALLOWED', "Aucun passage secret ici.");
  return { state: entrerDansPiece(state, joueurId, vers) };
}

export function deplacer(state, joueurId, data = {}) {
  const refus = verifierTour(state, joueurId, ['deplacement']);
  if (refus) return refus;
  const dest = state.tour.destinations ?? { cases: [], pieces: [] };
  if (typeof data.pieceId === 'string') {
    if (!dest.pieces.includes(data.pieceId)) return fail(state, 'BAD_REQUEST', 'Cette pièce est hors de portée.');
    return { state: entrerDansPiece(state, joueurId, data.pieceId) };
  }
  if (!Number.isInteger(data.x) || !Number.isInteger(data.y)) return fail(state, 'BAD_REQUEST', 'Destination invalide.');
  if (!dest.cases.some((c) => c.x === data.x && c.y === data.y)) return fail(state, 'BAD_REQUEST', 'Cette case est hors de portée.');
  const suspect = state.pions[joueurId];
  return {
    state: {
      ...state,
      positions: { ...state.positions, [suspect]: { x: data.x, y: data.y } },
      tour: { ...state.tour, etape: 'apres', destinations: null },
      annonce: null
    }
  };
}

/** Cherche, dans l'ordre de jeu après l'enquêteur, le premier joueur capable de réfuter. */
function chercherRefuteur(state, enqueteurId, hypothese, now) {
  for (const id of ordreRefutation(state, enqueteurId)) {
    const cartes = cartesQuiRefutent(state, id, hypothese);
    if (cartes.length) {
      const refutation = { numero: state.hypotheses, enqueteurId, hypothese, refuteurId: id, statut: 'attente', carte: null };
      const next = { ...state, refutation, annonce: `${nom(state, id)} doit montrer une carte à ${nom(state, enqueteurId)}.` };
      if (state.partis[id]) return montrerCarte(next, id, cartes[0], now);
      return schedule(next, 'refutation', state.reglages.refutationMs, now);
    }
  }
  const refutation = { numero: state.hypotheses, enqueteurId, hypothese, refuteurId: null, statut: 'personne', carte: null };
  const annonce = "Personne n'a pu réfuter.";
  return {
    ...state,
    refutation,
    historique: [...state.historique, { type: 'hypothese', numero: state.hypotheses, enqueteurId, hypothese, refuteurId: null }],
    tour: { ...state.tour, etape: 'apres' },
    annonce
  };
}

export function hypothese(state, joueurId, data = {}, now = 0) {
  if (state.over) return fail(state, 'WRONG_PHASE', 'La partie est terminée.');
  if (state.phase !== 'tour' || state.tour?.joueurId !== joueurId) return fail(state, 'NOT_ALLOWED', "Ce n'est pas votre tour.");
  if (!peutHypothese(state, joueurId)) return fail(state, 'WRONG_PHASE', "Il faut entrer dans une pièce pour formuler une hypothèse.");
  if (!SUSPECTS.includes(data.suspectId)) return fail(state, 'BAD_REQUEST', 'Suspect inconnu.');
  if (!ARMES.includes(data.armeId)) return fail(state, 'BAD_REQUEST', 'Arme inconnue.');
  const piece = pieceDe(state, joueurId);
  const hyp = { suspect: data.suspectId, arme: data.armeId, piece };
  // Le pion du suspect nommé est amené dans la pièce ; son joueur pourra y formuler une hypothèse.
  const appeleId = state.playerIds.find((id) => state.pions[id] === data.suspectId) ?? null;
  const appeles = { ...state.appeles, [joueurId]: false };
  if (appeleId && appeleId !== joueurId && state.positions[data.suspectId]?.piece !== piece) appeles[appeleId] = true;
  const base = {
    ...state,
    hypotheses: state.hypotheses + 1,
    positions: { ...state.positions, [data.suspectId]: { piece } },
    appeles,
    tour: { ...state.tour, etape: 'refutation', destinations: null }
  };
  return { state: chercherRefuteur(base, joueurId, hyp, now) };
}

function montrerCarte(state, refuteurId, carteId, now) {
  const r = state.refutation;
  const refutation = { ...r, statut: 'montree', carte: carteId };
  const notes = { ...state.notes, [r.enqueteurId]: [...state.notes[r.enqueteurId], { numero: r.numero, parId: refuteurId, carte: carteId }] };
  const montrees = { ...state.montrees, [refuteurId]: [...state.montrees[refuteurId], { numero: r.numero, aId: r.enqueteurId, carte: carteId }] };
  const next = {
    ...state,
    refutation,
    notes,
    montrees,
    historique: [...state.historique, { type: 'hypothese', numero: r.numero, enqueteurId: r.enqueteurId, hypothese: r.hypothese, refuteurId }],
    tour: { ...state.tour, etape: 'apres' },
    annonce: `${nom(state, refuteurId)} a montré une carte à ${nom(state, r.enqueteurId)}.`
  };
  return schedule(next, 'tour', state.reglages.tourMs, now);
}

export function montrer(state, joueurId, data = {}, now = 0) {
  if (state.over || state.phase !== 'refutation' || !state.refutation) return fail(state, 'WRONG_PHASE', "Ce n'est pas le moment.");
  if (state.refutation.refuteurId !== joueurId) return fail(state, 'NOT_ALLOWED', "Ce n'est pas à vous de montrer une carte.");
  const possibles = cartesQuiRefutent(state, joueurId, state.refutation.hypothese);
  if (typeof data.carteId !== 'string' || !possibles.includes(data.carteId)) {
    return fail(state, 'BAD_REQUEST', "Montrez une de vos cartes citées dans l'hypothèse.");
  }
  return { state: montrerCarte(state, joueurId, data.carteId, now) };
}

export function finirTour(state, joueurId, now = 0) {
  const refus = verifierTour(state, joueurId, ['debut', 'deplacement', 'hypothese', 'apres']);
  if (refus) return refus;
  return { state: tourSuivant({ ...state, annonce: null }, now) };
}

export function accuser(state, joueurId, data = {}, now = 0) {
  if (state.over) return fail(state, 'WRONG_PHASE', 'La partie est terminée.');
  if (!state.playerIds.includes(joueurId)) return fail(state, 'NOT_ALLOWED', 'Joueur inconnu.');
  if (state.elimines[joueurId]) return fail(state, 'NOT_ALLOWED', "Vous êtes éliminé de l'enquête : vous ne pouvez plus accuser.");
  const { suspectId, armeId, pieceId } = data;
  if (!SUSPECTS.includes(suspectId) || !ARMES.includes(armeId) || !PIECES.includes(pieceId)) {
    return fail(state, 'BAD_REQUEST', 'Accusation incomplète : un suspect, une arme et une pièce.');
  }
  const accusation = { suspect: suspectId, arme: armeId, piece: pieceId };
  const juste = suspectId === state.solution.suspect && armeId === state.solution.arme && pieceId === state.solution.piece;
  const historique = [...state.historique, { type: 'accusation', joueurId, accusation, juste }];
  if (juste) {
    return { state: terminer({ ...state, historique }, joueurId, `${nom(state, joueurId)} a démasqué le meurtrier !`) };
  }
  const elimines = { ...state.elimines, [joueurId]: true };
  let next = { ...state, historique, elimines, annonce: `Fausse accusation : ${nom(state, joueurId)} quitte l'enquête, mais continuera à réfuter.` };
  if (state.playerIds.every((id) => elimines[id])) {
    return { state: terminer(next, null, "Tous les enquêteurs se sont trompés. Le meurtrier s'en tire.") };
  }
  if (state.tour?.joueurId === joueurId) {
    // Son tour s'arrête, réfutation en cours comprise.
    const annonce = next.annonce;
    next = tourSuivant({ ...next, refutation: null }, now);
    next = { ...next, annonce };
  }
  return { state: next };
}

// ---------------------------------------------------------------------------
// Minuteurs et présence
// ---------------------------------------------------------------------------

/** Minuteur échu : renvoie le nouvel état, ou null si le minuteur est périmé. */
export function timeout(state, timerId, now, random) {
  if (state.over || !state.timer || state.timer.id !== timerId) return null;
  if (state.phase === 'refutation' && state.refutation) {
    // Le réfuteur n'a pas choisi : une de ses cartes est tirée au hasard.
    const possibles = cartesQuiRefutent(state, state.refutation.refuteurId, state.refutation.hypothese);
    return montrerCarte(state, state.refutation.refuteurId, voteEngine.pickRandom(random, possibles), now);
  }
  if (state.phase === 'tour') return tourSuivant({ ...state, annonce: `Temps écoulé pour ${nom(state, state.tour.joueurId)}.` }, now);
  return null;
}

/**
 * Joueur parti, ou coupé depuis plus que le délai de grâce (`away`) : son tour passe, et s'il doit
 * réfuter, une carte est montrée pour lui. S'il revient, il reprend sa place au tour suivant.
 */
export function playersChanged(state, now, random, players) {
  if (state.over || !Array.isArray(players)) return null;
  const presents = new Set(players.filter((p) => p.connected !== false || !p.away).map((p) => p.id));
  const partis = Object.fromEntries(state.playerIds.filter((id) => !presents.has(id)).map((id) => [id, true]));
  const avant = JSON.stringify(state.partis);
  if (JSON.stringify(partis) === avant) return null;
  let next = { ...state, partis };
  if (next.phase === 'refutation' && next.refutation && partis[next.refutation.refuteurId]) {
    const possibles = cartesQuiRefutent(next, next.refutation.refuteurId, next.refutation.hypothese);
    next = montrerCarte(next, next.refutation.refuteurId, voteEngine.pickRandom(random, possibles), now);
  }
  if (next.phase === 'tour' && next.tour && partis[next.tour.joueurId]) next = tourSuivant(next, now);
  return next;
}

// ---------------------------------------------------------------------------
// Vues
// ---------------------------------------------------------------------------

function suspectInfo(id) {
  const s = CONTENT.suspects.find((x) => x.id === id);
  return s ? { id: s.id, nom: s.nom, couleur: s.couleur.hex } : null;
}

const cartesDe = (ids) => ids.map((id) => ({ ...carte(id) }));

/** Vue de la télé et de toute la salle : ni solution (avant la fin), ni main, ni carte montrée. */
export function publicView(state) {
  const r = state.refutation;
  return {
    phase: state.phase,
    deadline: state.timerDeadline,
    numeroTour: state.numeroTour,
    annonce: state.annonce,
    joueurs: state.ordre.map((id) => ({
      id,
      name: state.names[id],
      pion: suspectInfo(state.pions[id]),
      elimine: Boolean(state.elimines[id]),
      nbCartes: state.mains[id].length
    })),
    pions: SUSPECTS.map((s) => ({
      ...suspectInfo(s),
      joueurId: state.playerIds.find((id) => state.pions[id] === s) ?? null,
      position: { ...state.positions[s] }
    })),
    tour: state.tour
      ? {
          joueurId: state.tour.joueurId,
          etape: state.tour.etape,
          de: state.tour.de,
          destinations: state.tour.destinations
            ? { cases: state.tour.destinations.cases.map((c) => ({ ...c })), pieces: [...state.tour.destinations.pieces] }
            : null
        }
      : null,
    refutation: r ? { numero: r.numero, enqueteurId: r.enqueteurId, hypothese: { ...r.hypothese }, refuteurId: r.refuteurId, statut: r.statut } : null,
    historique: state.historique.map((h) => ({ ...h })),
    gagnantId: state.gagnantId,
    solution: state.over ? { ...state.solution } : null,
    over: state.over
  };
}

/** Actions permises à ce joueur maintenant. */
function actionsPermises(state, joueurId) {
  if (state.over) return [];
  const out = [];
  if (state.phase === 'refutation' && state.refutation?.refuteurId === joueurId) out.push('MONTRER');
  if (state.phase === 'tour' && state.tour?.joueurId === joueurId) {
    const etape = state.tour.etape;
    if (etape === 'debut') {
      out.push('LANCER');
      const ici = pieceDe(state, joueurId);
      if (ici && passageDepuis(ici)) out.push('PASSAGE');
    }
    if (etape === 'deplacement') out.push('DEPLACER');
    if (peutHypothese(state, joueurId)) out.push('HYPOTHESE');
    out.push('FINIR_TOUR');
  }
  if (!state.elimines[joueurId]) out.push('ACCUSER');
  return out;
}

/** Vue privée d'un joueur, envoyée à son seul socket. */
export function privateView(state, joueurId) {
  if (!state.playerIds.includes(joueurId)) return null;
  const r = state.refutation;
  const view = {
    me: { id: joueurId, name: state.names[joueurId], pion: suspectInfo(state.pions[joueurId]) },
    phase: state.phase,
    deadline: state.timerDeadline,
    main: cartesDe(state.mains[joueurId]),
    elimine: Boolean(state.elimines[joueurId]),
    monTour: state.tour?.joueurId === joueurId && !state.over,
    actions: actionsPermises(state, joueurId),
    piece: pieceDe(state, joueurId),
    // Cartes que l'on m'a montrées, et cartes que j'ai montrées.
    notes: state.notes[joueurId].map((n) => ({ numero: n.numero, parId: n.parId, carte: { ...carte(n.carte) } })),
    montrees: state.montrees[joueurId].map((m) => ({ numero: m.numero, aId: m.aId, carte: { ...carte(m.carte) } })),
    aRefuter: null,
    carteMontree: null
  };
  if (r && r.statut === 'attente' && r.refuteurId === joueurId) {
    view.aRefuter = {
      enqueteurId: r.enqueteurId,
      hypothese: { ...r.hypothese },
      cartesPossibles: cartesDe(cartesQuiRefutent(state, joueurId, r.hypothese))
    };
  }
  if (r && r.statut === 'montree' && r.enqueteurId === joueurId) {
    view.carteMontree = { numero: r.numero, parId: r.refuteurId, carte: { ...carte(r.carte) } };
  }
  if (state.over) view.solution = { ...state.solution };
  return view;
}

// ---------------------------------------------------------------------------
// Scores
// ---------------------------------------------------------------------------

/** Barème : 3 points pour l'enquêteur qui démasque le meurtrier. */
export function scores(state) {
  const out = Object.fromEntries(state.playerIds.map((id) => [id, 0]));
  if (state.gagnantId) out[state.gagnantId] = 3;
  return out;
}
