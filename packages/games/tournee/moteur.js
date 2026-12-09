// Moteur pur de « Tournée générale » : ni I/O, ni Date.now(), ni Math.random().
// L'horloge (`now`) et l'aléa (`random`) sont injectés ; chaque fonction renvoie un nouvel état.
//
// Jeu d'ambiance réservé aux plus de 18 ans, de 2 à 12 joueurs. Déroulement :
//   accueil (l'hôte confirme « Tous les joueurs ont plus de 18 ans » : rien ne se joue avant)
//   -> carte (défi, mini-jeu, règle virus : l'hôte ou la télé passe à la suivante)
//   -> vote (« qui est le plus susceptible de » ou « je n'ai jamais », moteur de vote commun)
//   -> resultat (répartition révélée) -> carte suivante ... -> fin.
//
// Règles :
//   - le paquet est tiré sans répétition dans une partie (cartes.json, ambiances choisies) ;
//   - les prénoms {joueur1} et {joueur2} sont tirés au hasard (deux joueurs différents) ;
//   - une règle virus tirée à la carte k reste active pendant les `duree` cartes suivantes ;
//   - en mode « Sans alcool », seules les variantes sans alcool sont envoyées, et les cartes dont
//     le texte parle de boire sont retirées du paquet : aucune mention de boire n'atteint un écran.

import { vote as voteEngine } from '@malbrume/engine';
import { CONTENT } from './contenu.js';

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 12;
export const AMBIANCES = ['soft', 'delire', 'epice'];
export const TYPES_VOTE = ['vote', 'jamais'];
export const CARTES = Object.freeze({ min: 5, max: 100, defaut: 30 });
export const VOTE_SECONDES = Object.freeze({ min: 15, max: 120, defaut: 45 });

/** Réponses d'une carte « Je n'ai jamais ». */
export const JAMAIS_CHOIX = Object.freeze([
  { id: 'deja', label: "Je l'ai déjà fait" },
  { id: 'jamais', label: 'Jamais' }
]);

/**
 * Mots qui évoquent la boisson. Une carte dont le texte en contient un est retirée du paquet
 * en mode Sans alcool (les variantes `sansAlcool` n'en contiennent aucun : contenus-tournee.test.js).
 */
export const MOTS_BOISSON = /\b(boire|bois|boit|boivent|buvez|buvons|bu|bue|gorgées?|verres?|trinqu\w*|shots?|cul[\s-]sec|bières?|vins?|ap[ée]ro\w*|cocktails?|alcoolis\w*|ivres?)\b/i;

const SECONDS = 1000;

// ---------------------------------------------------------------------------
// Outils
// ---------------------------------------------------------------------------

function fail(state, code, message) {
  return { state, error: { code, message } };
}

const AGE_REQUIS = 'Confirmez d’abord que tous les joueurs ont plus de 18 ans.';

/** Mélange de Fisher-Yates avec l'aléa injecté. */
export function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = voteEngine.randomIndex(random, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function isHost(players, playerId) {
  return Array.isArray(players) && players.some((p) => p.id === playerId && p.isHost);
}

/** Remplace {joueur1} et {joueur2} par les prénoms tirés. */
export function remplirPrenoms(texte, noms) {
  return String(texte)
    .replace(/\{joueur1\}/g, noms.joueur1 ?? '')
    .replace(/\{joueur2\}/g, noms.joueur2 ?? '');
}

/** Ambiances retenues par les réglages (booléens soft, delire, epice). */
export function ambiancesChoisies(settings = {}) {
  return AMBIANCES.filter((a) => (settings[a] === undefined ? a !== 'epice' : Boolean(settings[a])));
}

/**
 * Cartes jouables : ambiances choisies, et en mode Sans alcool, aucune carte dont le texte
 * parle de boire.
 */
export function cartesJouables({ ambiances, sansAlcool }, cartes = CONTENT.cartes) {
  return cartes.filter((c) => ambiances.includes(c.ambiance) && !(sansAlcool && MOTS_BOISSON.test(c.texte)));
}

function nomType(type) {
  return CONTENT.types.find((t) => t.id === type)?.nom ?? type;
}

function nomAmbiance(id) {
  return CONTENT.ambiances.find((a) => a.id === id)?.nom ?? id;
}

/** Échéance d'un minuteur : l'identifiant est unique pour toute la partie. */
function schedule(state, phase, durationMs, now) {
  const seq = state.seq + 1;
  return { ...state, phase, seq, timer: { id: `${phase}-${seq}`, durationMs }, timerDeadline: now + durationMs };
}

function sansMinuteur(state, phase) {
  return { ...state, phase, timer: null, timerDeadline: null };
}

// ---------------------------------------------------------------------------
// Création
// ---------------------------------------------------------------------------

/**
 * @param {object} p
 * @param {{id: string, name: string}[]} p.players
 * @param {object} p.settings réglages validés (voir index.js)
 * @param {number} p.now
 * @param {() => number} p.random
 * @param {object[]} [p.cartes] cartes à utiliser (tests) ; par défaut cartes.json
 */
export function createGame({ players, settings = {}, now = 0, random, cartes = CONTENT.cartes }) {
  const ids = players.map((p) => p.id);
  if (ids.length < MIN_PLAYERS || ids.length > MAX_PLAYERS) {
    return { error: { code: 'PLAYER_COUNT_MISMATCH', message: `Tournée générale se joue de ${MIN_PLAYERS} à ${MAX_PLAYERS} joueurs.` } };
  }
  const ambiances = ambiancesChoisies(settings);
  if (ambiances.length === 0) return { error: { code: 'BAD_REQUEST', message: 'Choisissez au moins une ambiance.' } };
  const sansAlcool = Boolean(settings.sansAlcool);
  const pool = cartesJouables({ ambiances, sansAlcool }, cartes);
  if (pool.length === 0) return { error: { code: 'BAD_REQUEST', message: 'Aucune carte pour ces réglages.' } };
  const nbCartes = Math.min(settings.cartes ?? CARTES.defaut, pool.length);
  const deck = shuffle(pool, random)
    .slice(0, nbCartes)
    .map((c) => c.id);
  const state = {
    playerIds: ids,
    names: Object.fromEntries(players.map((p) => [p.id, p.name])),
    cartes: Object.fromEntries(pool.filter((c) => deck.includes(c.id)).map((c) => [c.id, c])),
    options: {
      ambiances,
      sansAlcool,
      nbCartes,
      voteMs: (settings.voteSecondes ?? VOTE_SECONDES.defaut) * SECONDS
    },
    confirmed: false,
    deck,
    numero: 0,
    carte: null,
    viruses: [],
    vote: null,
    resultat: null,
    points: Object.fromEntries(ids.map((id) => [id, 0])),
    seq: 0,
    phase: 'accueil',
    over: false,
    timer: null,
    timerDeadline: null
  };
  return { state };
}

// ---------------------------------------------------------------------------
// Tirage des cartes
// ---------------------------------------------------------------------------

/** Tire les prénoms : joueur1 au hasard (pas le même que la carte précédente si possible), joueur2 différent. */
function tirerJoueurs(state, random, players) {
  // Un joueur parti (coupé et déclaré absent) n'est pas désigné par une carte, tant qu'il reste du monde.
  let candidats = state.playerIds;
  if (Array.isArray(players)) {
    const presents = new Set(players.filter((p) => p.connected || !p.away).map((p) => p.id));
    const restants = state.playerIds.filter((id) => presents.has(id));
    if (restants.length >= 1) candidats = restants;
  }
  const previous = state.carte?.joueurs?.joueur1?.id ?? null;
  const pool1 = candidats.length > 1 ? candidats.filter((id) => id !== previous) : candidats;
  const j1 = voteEngine.pickRandom(random, pool1);
  const others = candidats.filter((id) => id !== j1);
  const j2 = others.length ? voteEngine.pickRandom(random, others) : j1;
  return {
    joueur1: { id: j1, name: state.names[j1] },
    joueur2: { id: j2, name: state.names[j2] }
  };
}

/** Instance d'une carte tirée : prénoms insérés, conséquence selon le mode. */
function instancier(state, carte, numero, random, players) {
  const joueurs = tirerJoueurs(state, random, players);
  const usesJ2 = [carte.texte, carte.alcool, carte.sansAlcool].some((t) => t.includes('{joueur2}'));
  const noms = { joueur1: joueurs.joueur1.name, joueur2: joueurs.joueur2.name };
  return {
    numero,
    id: carte.id,
    type: carte.type,
    typeNom: nomType(carte.type),
    ambiance: carte.ambiance,
    ambianceNom: nomAmbiance(carte.ambiance),
    sousType: carte.sousType ?? null,
    duree: carte.duree ?? null,
    texte: remplirPrenoms(carte.texte, noms),
    consequence: remplirPrenoms(state.options.sansAlcool ? carte.sansAlcool : carte.alcool, noms),
    joueurs: usesJ2 ? joueurs : { joueur1: joueurs.joueur1 }
  };
}

/** Règles virus actives pendant la carte `numero` (hors carte virus en cours d'affichage). */
export function virusActifs(state, numero = state.numero) {
  return state.viruses.filter((v) => v.debut < numero && numero <= v.fin);
}

/** Votants attendus : joueurs connectés, ou pas encore déclarés absents. */
export function expectedVoters(state, players) {
  if (!state.vote) return [];
  if (!Array.isArray(players)) return state.vote.voterIds;
  const present = new Set(players.filter((p) => p.connected || !p.away).map((p) => p.id));
  return state.vote.voterIds.filter((id) => present.has(id));
}

/** Tire la carte suivante ; après la dernière, la partie se termine. */
function tirer(state, now, random, players) {
  const numero = state.numero + 1;
  if (numero > state.deck.length) {
    return { ...sansMinuteur(state, 'fin'), carte: null, vote: null, resultat: null, viruses: [], over: true };
  }
  const source = state.cartes[state.deck[numero - 1]];
  const carte = instancier(state, source, numero, random, players);
  let viruses = state.viruses.filter((v) => v.fin >= numero);
  if (carte.type === 'virus') {
    viruses = [...viruses, { carteId: carte.id, texte: carte.texte, consequence: carte.consequence, debut: numero, fin: numero + carte.duree }];
  }
  const next = { ...state, numero, carte, viruses, vote: null, resultat: null };
  if (!TYPES_VOTE.includes(carte.type)) return sansMinuteur(next, 'carte');
  const choices =
    carte.type === 'vote' ? state.playerIds.map((id) => ({ id, label: state.names[id] })) : JAMAIS_CHOIX.map((c) => ({ ...c }));
  const vote = voteEngine.openVote({
    voteId: `vote-${numero}`,
    choices,
    voterIds: state.playerIds,
    durationMs: state.options.voteMs,
    now
  });
  return schedule({ ...next, vote }, 'vote', state.options.voteMs, now);
}

/** Clôture du vote : répartition révélée. */
function closeVote(state, now, random, reason) {
  const closed = voteEngine.closeVote(state.vote, { random, reason });
  const { result } = closed;
  let resultat;
  if (state.carte.type === 'vote') {
    const designeId = result.winnerChoiceId;
    resultat = {
      kind: 'vote',
      designeId,
      designeName: state.names[designeId],
      method: result.method,
      tiebreak: result.tiebreak,
      // La répartition (combien de voix pour qui) est révélée, pas qui a voté pour qui.
      tally: result.tally.map((t) => ({ choiceId: t.choiceId, label: t.label, count: t.count }))
    };
  } else {
    const ballots = closed.ballots;
    resultat = {
      kind: 'jamais',
      dejaIds: state.playerIds.filter((id) => ballots[id] === 'deja'),
      jamaisIds: state.playerIds.filter((id) => ballots[id] === 'jamais'),
      sansReponseIds: state.playerIds.filter((id) => ballots[id] === undefined)
    };
  }
  return { ...sansMinuteur({ ...state, vote: closed }, 'resultat'), resultat, reason };
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

/** L'hôte confirme que tous les joueurs ont plus de 18 ans : la première carte est tirée. */
export function confirmer(state, playerId, data = {}, now = 0, random, players) {
  if (state.over || state.phase !== 'accueil') return fail(state, 'WRONG_PHASE', "Ce n'est pas le moment.");
  if (!isHost(players, playerId)) return fail(state, 'NOT_HOST', "Seul l'hôte peut confirmer l'âge des joueurs.");
  if (data?.majeurs !== true) return fail(state, 'BAD_REQUEST', 'Cochez « Tous les joueurs ont plus de 18 ans ».');
  return { state: tirer({ ...state, confirmed: true }, now, random, players) };
}

/**
 * Carte suivante : l'hôte (téléphone) ou la télé (`fromTv`). Pendant un vote, il faut attendre
 * la clôture (tout le monde a répondu, ou minuteur).
 */
export function suivante(state, playerId, now = 0, random, players, { fromTv = false, numero } = {}) {
  if (state.over) return fail(state, 'WRONG_PHASE', 'La partie est terminée.');
  if (!state.confirmed) return fail(state, 'AGE_NOT_CONFIRMED', AGE_REQUIS);
  if (!fromTv && !isHost(players, playerId)) return fail(state, 'NOT_HOST', "Seul l'hôte passe à la carte suivante.");
  // Double appui ou requête renvoyée : la carte affichée a déjà été passée, on n'en saute pas une autre.
  if (Number.isInteger(numero) && numero !== state.numero) return fail(state, 'STALE', 'Cette carte est déjà passée.');
  if (state.phase === 'vote') return fail(state, 'WRONG_PHASE', 'Attendez la fin du vote.');
  if (state.phase !== 'carte' && state.phase !== 'resultat') return fail(state, 'WRONG_PHASE', "Ce n'est pas le moment.");
  return { state: tirer(state, now, random, players) };
}

/** Réponse d'un joueur à un vote : un prénom, ou « déjà fait » / « jamais ». Modifiable tant que le vote est ouvert. */
export function repondre(state, playerId, data = {}, now = 0, random, players) {
  if (!state.confirmed) return fail(state, 'AGE_NOT_CONFIRMED', AGE_REQUIS);
  if (state.over || state.phase !== 'vote' || !state.vote) return fail(state, 'WRONG_PHASE', 'Le vote est terminé.');
  const choix = data?.choix;
  if (typeof choix !== 'string') return fail(state, 'BAD_REQUEST', 'Choisissez une réponse.');
  const { vote, error } = voteEngine.castVote(state.vote, playerId, choix);
  if (error) return fail(state, error.code, error.message);
  const next = { ...state, vote };
  if (voteEngine.isComplete(vote, expectedVoters(next, players))) return { state: closeVote(next, now, random, 'all_voted') };
  return { state: next };
}

/** Mode Sans alcool : l'hôte ajoute ou retire 1 point à un joueur (conséquences « perd / gagne 1 point »). */
export function ajusterPoints(state, playerId, data = {}, players) {
  if (!state.confirmed) return fail(state, 'AGE_NOT_CONFIRMED', AGE_REQUIS);
  if (state.over) return fail(state, 'WRONG_PHASE', 'La partie est terminée.');
  if (!state.options.sansAlcool) return fail(state, 'NOT_ALLOWED', 'Les points ne se comptent qu’en mode Sans alcool.');
  if (!isHost(players, playerId)) return fail(state, 'NOT_HOST', "Seul l'hôte compte les points.");
  const target = data?.playerId;
  const delta = data?.delta;
  if (typeof target !== 'string' || !state.playerIds.includes(target)) return fail(state, 'BAD_REQUEST', 'Joueur inconnu.');
  if (delta !== 1 && delta !== -1) return fail(state, 'BAD_REQUEST', 'Ajoutez ou retirez 1 point.');
  return { state: { ...state, points: { ...state.points, [target]: state.points[target] + delta } } };
}

/** L'hôte arrête la partie (permis aussi à l'accueil, si un joueur n'a pas 18 ans). */
export function arreter(state, playerId, players) {
  if (state.over) return fail(state, 'WRONG_PHASE', 'La partie est terminée.');
  if (!isHost(players, playerId)) return fail(state, 'NOT_HOST', "Seul l'hôte peut arrêter la partie.");
  return { state: { ...sansMinuteur(state, 'fin'), vote: null, viruses: [], over: true, stopped: true } };
}

// ---------------------------------------------------------------------------
// Minuteurs et présence
// ---------------------------------------------------------------------------

/** Minuteur échu : renvoie le nouvel état, ou null si le minuteur est périmé. */
export function timeout(state, timerId, now, random) {
  if (state.over || !state.timer || state.timer.id !== timerId) return null;
  if (state.phase === 'vote') return closeVote(state, now, random, 'timeout');
  return null;
}

/** Un joueur coupé ou absent ne bloque pas le vote. */
export function playersChanged(state, now, random, players) {
  if (state.over || state.phase !== 'vote' || !state.vote || state.vote.closed) return null;
  if (voteEngine.isComplete(state.vote, expectedVoters(state, players))) return closeVote(state, now, random, 'all_voted');
  return null;
}

// ---------------------------------------------------------------------------
// Vues
// ---------------------------------------------------------------------------

function accueilView(state) {
  const a = CONTENT.accueil;
  return {
    titre: a.titre,
    confirmationAge: a.confirmationAge,
    boutonConfirmation: a.boutonConfirmation,
    rappelModeration: a.rappelModeration,
    // Mode Sans alcool : rien sur la gorgée ; sinon, la règle du gage (personne n'est obligé de boire).
    regle: state.options.sansAlcool ? a.explicationSansAlcool : a.regleDuGage ?? a.explicationSansAlcool
  };
}

/** Vue de la télé et de toute la salle. */
export function publicView(state) {
  return {
    phase: state.phase,
    confirmed: state.confirmed,
    accueil: accueilView(state),
    options: {
      ambiances: state.options.ambiances.map((id) => ({ id, nom: nomAmbiance(id) })),
      sansAlcool: state.options.sansAlcool,
      nbCartes: state.options.nbCartes
    },
    numero: state.numero,
    total: state.deck.length,
    deadline: state.timerDeadline,
    durationMs: state.timer?.durationMs ?? null,
    carte: state.carte ? { ...state.carte, joueurs: { ...state.carte.joueurs } } : null,
    viruses: state.over
      ? []
      : virusActifs(state).map((v) => ({ carteId: v.carteId, texte: v.texte, consequence: v.consequence, restantes: v.fin - state.numero })),
    vote:
      state.phase === 'vote' && state.vote
        ? {
            voteId: state.vote.voteId,
            choices: state.vote.choices.map((c) => ({ ...c })),
            voted: voteEngine.votedIds(state.vote),
            deadline: state.vote.deadline
          }
        : null,
    resultat: state.resultat ? JSON.parse(JSON.stringify(state.resultat)) : null,
    players: state.playerIds.map((id) => ({ id, name: state.names[id], points: state.points[id] ?? 0 })),
    points: state.options.sansAlcool ? { ...state.points } : null,
    stopped: Boolean(state.stopped),
    over: state.over
  };
}

/** Vue d'un joueur : sa réponse en cours (personne d'autre ne la voit avant la clôture). */
export function privateView(state, playerId) {
  if (!state.playerIds.includes(playerId)) return null;
  return {
    me: { id: playerId, name: state.names[playerId] },
    phase: state.phase,
    numero: state.numero,
    vote:
      state.phase === 'vote' && state.vote
        ? { voteId: state.vote.voteId, myChoice: state.vote.ballots[playerId] ?? null }
        : null
  };
}

/** Points de la partie : comptés en mode Sans alcool seulement (sinon 0). */
export function scores(state) {
  return { ...state.points };
}
