// Moteur pur de Tournée générale (packages/games/tournee/moteur.js) : accueil bloquant, tirage
// sans répétition, prénoms, règles virus, votes par le moteur commun, mode Sans alcool.
import { describe, it, expect } from 'vitest';
import * as m from '../tournee/moteur.js';
import tournee from '../tournee/index.js';
import { CONTENT } from '../tournee/contenu.js';

function seeded(seed = 1) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const NOMS = ['Camille', 'Sacha', 'Noé', 'Inès'];
const roster = (n = 3) =>
  NOMS.slice(0, n).map((name, i) => ({ id: `p${i + 1}`, name, connected: true, away: false, isHost: i === 0 }));

function nouvelle(settings = {}, { n = 3, seed = 1, cartes } = {}) {
  const random = seeded(seed);
  const players = roster(n);
  const r = m.createGame({ players, settings, now: 0, random, ...(cartes ? { cartes } : {}) });
  if (r.error) throw new Error(r.error.message);
  return { state: r.state, players, random };
}

function ok(r) {
  if (r.error) throw new Error(`${r.error.code} : ${r.error.message}`);
  return r.state;
}

/** Carte de test minimale. */
function carte(id, type, extra = {}) {
  return {
    id,
    type,
    ambiance: 'soft',
    texte: `{joueur1} joue la carte ${id} avec {joueur2}.`,
    alcool: `{joueur1} boit une gorgée ou fait un gage (${id}).`,
    sansAlcool: `{joueur1} perd 1 point ou fait un gage (${id}).`,
    ...extra
  };
}

/**
 * Joue une partie jusqu'au bout. À chaque vote, tout le monde répond (premier choix proposé).
 * Renvoie la liste des états traversés.
 */
function jouer(start, players, random, { viaTv = false } = {}) {
  const etats = [start];
  let state = ok(m.confirmer(start, 'p1', { majeurs: true }, 0, random, players));
  etats.push(state);
  let now = 0;
  for (let i = 0; i < 500 && !state.over; i += 1) {
    now += 1000;
    if (state.phase === 'vote') {
      for (const p of players) {
        if (state.phase !== 'vote') break;
        const choix = state.carte.type === 'vote' ? players[(players.indexOf(p) + 1) % players.length].id : 'deja';
        state = ok(m.repondre(state, p.id, { choix }, now, random, players));
        etats.push(state);
      }
    } else {
      state = ok(m.suivante(state, viaTv ? null : 'p1', now, random, players, { fromTv: viaTv }));
      etats.push(state);
    }
  }
  expect(state.over).toBe(true);
  return etats;
}

const idsTirees = (etats) => [...new Set(etats.filter((s) => s.carte).map((s) => `${s.carte.numero}:${s.carte.id}`))].map((k) => k.split(':')[1]);

describe('Tournée générale : module et réglages', () => {
  it('respecte le contrat : 2 à 12 joueurs, réglages ambiances, Sans alcool, nombre de cartes', () => {
    expect(tournee).toMatchObject({ id: 'tournee', name: 'Tournée générale', minPlayers: 2, maxPlayers: 12 });
    expect(tournee.settings.map((s) => s.id)).toEqual(['soft', 'delire', 'epice', 'sansAlcool', 'cartes', 'voteSecondes']);
    expect(Object.keys(tournee.tvActions)).toEqual(['SUIVANTE']);
  });

  it('refuse 1 ou 13 joueurs et une partie sans ambiance', () => {
    const one = m.createGame({ players: roster(1), settings: {}, now: 0, random: seeded() });
    expect(one.error.code).toBe('PLAYER_COUNT_MISMATCH');
    const many = Array.from({ length: 13 }, (_, i) => ({ id: `p${i}`, name: `J${i}` }));
    expect(m.createGame({ players: many, settings: {}, now: 0, random: seeded() }).error.code).toBe('PLAYER_COUNT_MISMATCH');
    const none = m.createGame({ players: roster(3), settings: { soft: false, delire: false, epice: false }, now: 0, random: seeded() });
    expect(none.error.code).toBe('BAD_REQUEST');
  });

  it('ne garde que les ambiances choisies et le nombre de cartes demandé', () => {
    const { state } = nouvelle({ soft: false, delire: false, epice: true, cartes: 25 });
    expect(state.deck).toHaveLength(25);
    expect(state.deck.every((id) => id.startsWith('epice-'))).toBe(true);
    expect(state.phase).toBe('accueil');
    expect(state.carte).toBeNull();
  });
});

describe("Tournée générale : confirmation de l'âge obligatoire", () => {
  it('bloque toute carte, tout vote et tout point tant que l’hôte n’a pas confirmé', () => {
    const { state, players, random } = nouvelle({ sansAlcool: true });
    for (const r of [
      m.suivante(state, 'p1', 0, random, players),
      m.suivante(state, null, 0, random, players, { fromTv: true }),
      m.repondre(state, 'p2', { choix: 'p1' }, 0, random, players),
      m.ajusterPoints(state, 'p1', { playerId: 'p2', delta: 1 }, players)
    ]) {
      expect(r.error.code).toBe('AGE_NOT_CONFIRMED');
      expect(r.state).toBe(state);
    }
    expect(m.publicView(state).carte).toBeNull();
    expect(m.publicView(state).accueil).toMatchObject({
      confirmationAge: 'Tous les joueurs ont plus de 18 ans',
      rappelModeration: "Jouez avec modération, l'eau compte aussi"
    });
  });

  it('seul l’hôte confirme, et seulement en cochant la case', () => {
    const { state, players, random } = nouvelle();
    expect(m.confirmer(state, 'p2', { majeurs: true }, 0, random, players).error.code).toBe('NOT_HOST');
    expect(m.confirmer(state, 'p1', {}, 0, random, players).error.code).toBe('BAD_REQUEST');
    expect(m.confirmer(state, 'p1', { majeurs: 'oui' }, 0, random, players).error.code).toBe('BAD_REQUEST');
    const next = ok(m.confirmer(state, 'p1', { majeurs: true }, 0, random, players));
    expect(next.confirmed).toBe(true);
    expect(next.numero).toBe(1);
    expect(next.carte).not.toBeNull();
    expect(m.confirmer(next, 'p1', { majeurs: true }, 0, random, players).error.code).toBe('WRONG_PHASE');
  });

  it('l’hôte peut arrêter dès l’accueil (un joueur mineur) : partie finie, aucune carte', () => {
    const { state, players } = nouvelle();
    expect(m.arreter(state, 'p2', players).error.code).toBe('NOT_HOST');
    const fin = ok(m.arreter(state, 'p1', players));
    expect(fin).toMatchObject({ over: true, phase: 'fin', carte: null });
  });
});

describe('Tournée générale : tirage sans répétition', () => {
  it('une partie complète avec tout le paquet (300 cartes, 100 tirées) ne répète aucune carte', () => {
    const { state, players, random } = nouvelle({ soft: true, delire: true, epice: true, cartes: 100 }, { seed: 5 });
    const etats = jouer(state, players, random);
    const ids = idsTirees(etats);
    expect(ids).toHaveLength(100);
    expect(new Set(ids).size).toBe(100);
    expect(new Set(state.deck).size).toBe(100);
  });

  it('si le paquet est plus petit que le nombre demandé, il est joué une seule fois, puis la partie finit', () => {
    const cartes = ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => carte(`soft-defi-${x}`, 'defi'));
    const { state, players, random } = nouvelle({ cartes: 30 }, { cartes });
    expect(state.deck).toHaveLength(6);
    const etats = jouer(state, players, random, { viaTv: true });
    const ids = idsTirees(etats);
    expect(ids.sort()).toEqual(cartes.map((c) => c.id).sort());
    expect(etats.at(-1)).toMatchObject({ phase: 'fin', over: true });
  });

  it('le paquet change avec l’aléa', () => {
    const a = nouvelle({ cartes: 20 }, { seed: 1 }).state.deck;
    const b = nouvelle({ cartes: 20 }, { seed: 2 }).state.deck;
    expect(a).not.toEqual(b);
  });
});

describe('Tournée générale : prénoms', () => {
  it('insère des prénoms de la partie, deux joueurs différents, sans emplacement restant', () => {
    const { state, players, random } = nouvelle({ soft: true, delire: true, epice: true, cartes: 100 }, { seed: 9, n: 4 });
    const etats = jouer(state, players, random);
    const cartes = etats.filter((s) => s.carte).map((s) => s.carte);
    const vus = new Set();
    for (const c of cartes) {
      expect(c.texte).not.toMatch(/\{joueur[12]\}/);
      expect(c.consequence).not.toMatch(/\{joueur[12]\}/);
      expect(NOMS).toContain(c.joueurs.joueur1.name);
      vus.add(c.joueurs.joueur1.id);
      if (c.joueurs.joueur2) expect(c.joueurs.joueur2.id).not.toBe(c.joueurs.joueur1.id);
    }
    // Tirés au hasard : tous les joueurs finissent par être nommés.
    expect(vus.size).toBe(4);
  });

  it('remplirPrenoms remplace toutes les occurrences', () => {
    expect(m.remplirPrenoms('{joueur1} et {joueur2}, puis {joueur1}', { joueur1: 'A', joueur2: 'B' })).toBe('A et B, puis A');
  });
});

describe('Tournée générale : règles virus', () => {
  it('une règle virus de 2 cartes reste active pendant les 2 cartes suivantes, puis disparaît', () => {
    const cartes = [
      carte('soft-virus-01', 'virus', { duree: 2, texte: 'Virus : pendant 2 cartes, {joueur1} parle en rimes.' }),
      carte('soft-defi-01', 'defi'),
      carte('soft-defi-02', 'defi'),
      carte('soft-defi-03', 'defi')
    ];
    const { state, players, random } = nouvelle({ cartes: 4 }, { cartes });
    // Paquet imposé dans l'ordre pour le test.
    let s = { ...state, deck: cartes.map((c) => c.id) };
    s = ok(m.confirmer(s, 'p1', { majeurs: true }, 0, random, players));
    expect(s.carte.type).toBe('virus');
    expect(m.publicView(s).viruses).toEqual([]); // la carte virus est affichée elle-même
    s = ok(m.suivante(s, 'p1', 0, random, players));
    expect(m.publicView(s).viruses).toHaveLength(1);
    expect(m.publicView(s).viruses[0]).toMatchObject({ carteId: 'soft-virus-01', restantes: 1 });
    expect(m.publicView(s).viruses[0].texte).toMatch(/parle en rimes/);
    s = ok(m.suivante(s, null, 0, random, players, { fromTv: true }));
    expect(m.publicView(s).viruses).toEqual([expect.objectContaining({ restantes: 0 })]);
    s = ok(m.suivante(s, 'p1', 0, random, players));
    expect(s.numero).toBe(4);
    expect(m.publicView(s).viruses).toEqual([]);
    expect(s.viruses).toEqual([]);
  });

  it('plusieurs virus se cumulent, chacun avec sa durée', () => {
    const cartes = [
      carte('soft-virus-01', 'virus', { duree: 3 }),
      carte('soft-virus-02', 'virus', { duree: 2 }),
      carte('soft-defi-01', 'defi'),
      carte('soft-defi-02', 'defi'),
      carte('soft-defi-03', 'defi')
    ];
    const { state, players, random } = nouvelle({ cartes: 5 }, { cartes });
    let s = ok(m.confirmer({ ...state, deck: cartes.map((c) => c.id) }, 'p1', { majeurs: true }, 0, random, players));
    const actifs = [];
    for (let i = 0; i < 4; i += 1) {
      s = ok(m.suivante(s, 'p1', 0, random, players));
      actifs.push(m.publicView(s).viruses.map((v) => v.carteId));
    }
    expect(actifs).toEqual([['soft-virus-01'], ['soft-virus-01', 'soft-virus-02'], ['soft-virus-01', 'soft-virus-02'], []]);
  });

  it('les virus du vrai paquet ont tous une durée annoncée', () => {
    const virus = CONTENT.cartes.filter((c) => c.type === 'virus');
    expect(virus.length).toBeGreaterThan(0);
    for (const v of virus) expect(v.texte).toContain(`pendant ${v.duree} cartes`);
  });
});

describe('Tournée générale : votes par le moteur commun', () => {
  const plan = (type) => [carte(`soft-${type}-01`, type), carte('soft-defi-01', 'defi')];

  function auVote(type, n = 3) {
    const cartes = plan(type);
    const { state, players, random } = nouvelle({ cartes: 2, voteSecondes: 30 }, { cartes, n });
    const s = ok(m.confirmer({ ...state, deck: cartes.map((c) => c.id) }, 'p1', { majeurs: true }, 1000, random, players));
    return { s, players, random };
  }

  it('« le plus susceptible de » : échéance absolue, changement d’avis, clôture dès que tous ont voté', () => {
    const { s: s0, players, random } = auVote('vote');
    expect(s0.phase).toBe('vote');
    expect(m.publicView(s0).vote).toMatchObject({ voted: [], deadline: 31000 });
    expect(m.publicView(s0).deadline).toBe(31000);
    let s = ok(m.repondre(s0, 'p1', { choix: 'p3' }, 2000, random, players));
    s = ok(m.repondre(s, 'p1', { choix: 'p2' }, 2000, random, players));
    expect(m.privateView(s, 'p1').vote.myChoice).toBe('p2');
    expect(m.privateView(s, 'p2').vote.myChoice).toBeNull();
    expect(m.publicView(s).vote.voted).toEqual(['p1']);
    // La vue publique ne dit pas pour qui l'on a voté avant la clôture.
    expect(JSON.stringify(m.publicView(s))).not.toContain('ballots');
    s = ok(m.repondre(s, 'p2', { choix: 'p2' }, 2000, random, players));
    s = ok(m.repondre(s, 'p3', { choix: 'p1' }, 2000, random, players));
    expect(s.phase).toBe('resultat');
    expect(s.resultat).toMatchObject({ kind: 'vote', designeId: 'p2', designeName: 'Sacha', method: 'majority' });
    expect(s.resultat.tally.find((t) => t.choiceId === 'p2').count).toBe(2);
    expect(s.timer).toBeNull();
    expect(m.repondre(s, 'p1', { choix: 'p1' }, 2000, random, players).error.code).toBe('WRONG_PHASE');
  });

  it('égalité : tirage au hasard annoncé (pièce) ; personne n’a voté : tirage au hasard', () => {
    const { s: s0, players, random } = auVote('vote', 2);
    let s = ok(m.repondre(s0, 'p1', { choix: 'p2' }, 2000, random, players));
    s = ok(m.repondre(s, 'p2', { choix: 'p1' }, 2000, random, players));
    expect(s.resultat.method).toBe('tie');
    expect(s.resultat.tiebreak).toMatchObject({ animation: 'coin' });
    expect(['p1', 'p2']).toContain(s.resultat.designeId);

    const { s: v, random: r2 } = auVote('vote', 3);
    const fini = m.timeout(v, v.timer.id, 31000, r2);
    expect(fini.resultat).toMatchObject({ kind: 'vote', method: 'no_vote' });
    expect(fini.reason).toBe('timeout');
    expect(m.timeout(fini, v.timer.id, 31000, r2)).toBeNull();
  });

  it('« je n’ai jamais » : la répartition révèle qui l’a déjà fait', () => {
    const { s: s0, players, random } = auVote('jamais');
    expect(m.publicView(s0).vote.choices.map((c) => c.id)).toEqual(['deja', 'jamais']);
    let s = ok(m.repondre(s0, 'p1', { choix: 'deja' }, 2000, random, players));
    expect(m.repondre(s, 'p2', { choix: 'peut-etre' }, 2000, random, players).error.code).toBe('NOT_ALLOWED');
    s = ok(m.repondre(s, 'p2', { choix: 'jamais' }, 2000, random, players));
    s = m.timeout(s, s.timer.id, 31000, random);
    expect(s.resultat).toEqual({ kind: 'jamais', dejaIds: ['p1'], jamaisIds: ['p2'], sansReponseIds: ['p3'] });
  });

  it('pendant un vote, ni l’hôte ni la télé ne passent la carte ; un joueur absent ne bloque pas', () => {
    const { s: s0, players, random } = auVote('vote');
    expect(m.suivante(s0, 'p1', 2000, random, players).error.code).toBe('WRONG_PHASE');
    expect(m.suivante(s0, null, 2000, random, players, { fromTv: true }).error.code).toBe('WRONG_PHASE');
    let s = ok(m.repondre(s0, 'p1', { choix: 'p2' }, 2000, random, players));
    s = ok(m.repondre(s, 'p2', { choix: 'p2' }, 2000, random, players));
    expect(s.phase).toBe('vote');
    const away = players.map((p) => (p.id === 'p3' ? { ...p, connected: false, away: true } : p));
    const closed = m.playersChanged(s, 3000, random, away);
    expect(closed.phase).toBe('resultat');
    expect(closed.resultat.designeId).toBe('p2');
  });

  it('un non-hôte ne passe pas la carte', () => {
    const cartes = [carte('soft-defi-01', 'defi'), carte('soft-defi-02', 'defi')];
    const { state, players, random } = nouvelle({ cartes: 2 }, { cartes });
    const s = ok(m.confirmer(state, 'p1', { majeurs: true }, 0, random, players));
    expect(m.suivante(s, 'p2', 0, random, players).error.code).toBe('NOT_HOST');
  });
});

describe('Tournée générale : mode Sans alcool', () => {
  /** Toutes les chaînes d'une valeur JSON. */
  function chaines(value, out = []) {
    if (typeof value === 'string') out.push(value);
    else if (Array.isArray(value)) value.forEach((v) => chaines(v, out));
    else if (value && typeof value === 'object') Object.values(value).forEach((v) => chaines(v, out));
    return out;
  }

  it('aucune mention de boire sur aucun écran, sur plusieurs parties avec tout le paquet', () => {
    for (const seed of [1, 2, 3]) {
      const { state, players, random } = nouvelle({ soft: true, delire: true, epice: true, sansAlcool: true, cartes: 100 }, { seed });
      const etats = jouer(state, players, random);
      const textes = etats.flatMap((s) => [
        ...chaines(m.publicView(s)),
        ...players.flatMap((p) => chaines(m.privateView(s, p.id)))
      ]);
      const fautifs = textes.filter((t) => m.MOTS_BOISSON.test(t) || /gorg[ée]e|\bboi/i.test(t));
      expect(fautifs).toEqual([]);
    }
  });

  it('retire du paquet les cartes dont le texte parle de boire, et prend les variantes sans alcool', () => {
    const pool = m.cartesJouables({ ambiances: m.AMBIANCES, sansAlcool: true });
    expect(pool.some((c) => c.id === 'soft-virus-19')).toBe(false);
    expect(pool.length).toBeGreaterThanOrEqual(290);
    const { state, players, random } = nouvelle({ sansAlcool: true });
    const s = ok(m.confirmer(state, 'p1', { majeurs: true }, 0, random, players));
    const source = CONTENT.cartes.find((c) => c.id === s.carte.id);
    expect(s.carte.consequence).toBe(m.remplirPrenoms(source.sansAlcool, { joueur1: s.carte.joueurs.joueur1.name, joueur2: s.carte.joueurs.joueur2?.name }));
  });

  it('avec alcool, la conséquence laisse toujours le choix d’un gage', () => {
    const { state, players, random } = nouvelle({ soft: true, delire: true, epice: true, cartes: 60 }, { seed: 4 });
    const etats = jouer(state, players, random);
    for (const s of etats.filter((x) => x.carte)) expect(s.carte.consequence).toMatch(/gage/);
  });

  it('les points ne se comptent qu’en mode Sans alcool, par l’hôte, et deviennent les scores', () => {
    const avec = nouvelle({ sansAlcool: false });
    const a = ok(m.confirmer(avec.state, 'p1', { majeurs: true }, 0, avec.random, avec.players));
    expect(m.ajusterPoints(a, 'p1', { playerId: 'p2', delta: 1 }, avec.players).error.code).toBe('NOT_ALLOWED');

    const sans = nouvelle({ sansAlcool: true });
    let s = ok(m.confirmer(sans.state, 'p1', { majeurs: true }, 0, sans.random, sans.players));
    expect(m.ajusterPoints(s, 'p2', { playerId: 'p2', delta: 1 }, sans.players).error.code).toBe('NOT_HOST');
    expect(m.ajusterPoints(s, 'p1', { playerId: 'p2', delta: 5 }, sans.players).error.code).toBe('BAD_REQUEST');
    s = ok(m.ajusterPoints(s, 'p1', { playerId: 'p2', delta: 1 }, sans.players));
    s = ok(m.ajusterPoints(s, 'p1', { playerId: 'p2', delta: 1 }, sans.players));
    s = ok(m.ajusterPoints(s, 'p1', { playerId: 'p3', delta: -1 }, sans.players));
    expect(m.publicView(s).points).toEqual({ p1: 0, p2: 2, p3: -1 });
    expect(m.scores(s)).toEqual({ p1: 0, p2: 2, p3: -1 });
  });
});
