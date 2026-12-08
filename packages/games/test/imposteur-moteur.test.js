// Moteur pur de L'Imposteur (packages/games/imposteur/moteur.js) : distribution des mots,
// secret de Mr. White, ordre de parole, vote commun, révélation, devinette de Mr. White,
// victoires, points cumulés, réglages et absence de tout mot dans la vue publique.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import * as moteur from '../imposteur/moteur.js';
import imposteurModule from '../imposteur/index.js';
import { checkGameModule, resolveSettings } from '../../server/src/games.js';

const mots = JSON.parse(readFileSync(new URL('../imposteur/content/mots.json', import.meta.url), 'utf8'));

const NOMS = { p1: 'Camille', p2: 'Sacha', p3: 'Noé', p4: 'Inès', p5: 'Tom', p6: 'Lou', p7: 'Malo' };
const PAIRE = { id: 'test-01', civil: 'crème brûlée', imposteur: 'flan' };
const ALEA = () => 0;

/** Aléa déterministe (mulberry32). */
function seeded(seed = 7) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Partie pilotée à la main : horloge exacte, rôles et paire imposés pour la 1re partie. */
function partie(roles, settings = {}, random = ALEA) {
  const ids = Object.keys(roles);
  const players = ids.map((id) => ({ id, name: NOMS[id], connected: true, away: false, isHost: id === 'p1' }));
  const created = moteur.createGame({ players, settings, now: 0, random, roles, pair: PAIRE });
  if (created.error) throw new Error(created.error.message);
  const g = {
    state: created.state,
    players,
    now: 0,
    publics: [moteur.publicView(created.state)],
    record() {
      g.publics.push(moteur.publicView(g.state));
    },
    tick() {
      g.now = g.state.timerDeadline;
      const next = moteur.timeout(g.state, g.state.timer.id, g.now, random);
      if (!next) throw new Error('minuteur refusé');
      g.state = next;
      g.record();
      return next;
    },
    until(pred, max = 100) {
      for (let i = 0; i < max && !pred(g.state); i += 1) g.tick();
      if (!pred(g.state)) throw new Error(`condition jamais atteinte (phase ${g.state.phase})`);
    },
    act(fn, ...args) {
      const r = fn(g.state, ...args);
      if (r.error) throw new Error(`${r.error.code} : ${r.error.message}`);
      g.state = r.state;
      g.record();
      return r;
    },
    pretTous() {
      for (const id of ids) if (g.state.phase === 'decouverte') g.act(moteur.pret, id, g.now, random, players);
    },
    /** Tous les vivants votent contre `cible` (la cible vote contre `contre`). */
    voterContre(cible, contre) {
      if (g.state.phase === 'parole') g.act(moteur.passer, 'p1', g.now, random, players);
      for (const id of ids.filter((x) => g.state.alive[x])) {
        g.act(moteur.voter, id, { targetId: id === cible ? contre : cible }, g.now, random, players);
      }
    }
  };
  return g;
}

/** Toutes les chaînes contenues dans une valeur JSON. */
function strings(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => strings(v, out));
  return out;
}

/** Aucun mot de la paire dans la valeur (comparaison sans accents ni casse). */
function expectNoWord(value, pair = PAIRE) {
  const all = strings(value).map(moteur.normaliser);
  for (const word of [pair.civil, pair.imposteur]) {
    const w = moteur.normaliser(word);
    expect(all.filter((s) => s.includes(w)), `mot « ${word} » dans la vue publique`).toEqual([]);
  }
}

describe("L'Imposteur : contrat du module et réglages", () => {
  it('respecte le contrat des modules, de 3 à 15 joueurs', () => {
    expect(checkGameModule(imposteurModule)).toEqual([]);
    expect(imposteurModule).toMatchObject({ id: 'imposteur', minPlayers: 3, maxPlayers: 15 });
  });

  it('réglages : imposteurs, Mr. White, thème, difficulté, durée du vote, nombre de parties', () => {
    const { settings } = resolveSettings(imposteurModule, {});
    expect(settings).toEqual({ imposteurs: 1, mrWhite: false, theme: 'tous', difficulte: 'tous', voteSecondes: 60, parties: 3 });
    const theme = imposteurModule.settings.find((s) => s.id === 'theme');
    expect(theme.options.map((o) => o.value)).toEqual(['tous', ...mots.themes]);
    expect(resolveSettings(imposteurModule, { theme: 'Inconnu' }).error).toBeTruthy();
    expect(resolveSettings(imposteurModule, { parties: 0 }).error).toBeTruthy();
    expect(resolveSettings(imposteurModule, { mrWhite: true, imposteurs: 2, difficulte: 'difficile', voteSecondes: 30, parties: 1 }).settings).toMatchObject({
      mrWhite: true,
      imposteurs: 2
    });
  });

  it('composition : au moins un infiltré, plus de civils que d’infiltrés', () => {
    expect(moteur.buildComposition({ imposteurs: 1 }, 3).composition).toEqual({ civil: 2, imposteur: 1, mrwhite: 0 });
    expect(moteur.buildComposition({ imposteurs: 2, mrWhite: true }, 7).composition).toEqual({ civil: 4, imposteur: 2, mrwhite: 1 });
    expect(moteur.buildComposition({ imposteurs: 0, mrWhite: true }, 3).composition).toEqual({ civil: 2, imposteur: 0, mrwhite: 1 });
    expect(moteur.buildComposition({ imposteurs: 0, mrWhite: false }, 5).error.code).toBe('BAD_REQUEST');
    expect(moteur.buildComposition({ imposteurs: 1, mrWhite: true }, 4).error.code).toBe('BAD_REQUEST');
    expect(moteur.buildComposition({ imposteurs: 1 }, 2).error.code).toBe('PLAYER_COUNT_MISMATCH');
    expect(moteur.buildComposition({ imposteurs: 1 }, 16).error.code).toBe('PLAYER_COUNT_MISMATCH');
  });

  it('paires : filtrées par thème et difficulté, jamais deux fois la même, repli si le filtre est vide', () => {
    const random = seeded(3);
    const used = [];
    for (let i = 0; i < 10; i += 1) {
      const p = moteur.pickPair({ theme: 'Animaux', difficulte: 'facile' }, used, random);
      expect(p.theme).toBe('Animaux');
      expect(p.difficulte).toBe('facile');
      expect(used).not.toContain(p.id);
      used.push(p.id);
      if (moteur.candidatePairs({ theme: 'Animaux', difficulte: 'facile' }, used).length === 0) break;
    }
    // Toutes les paires du filtre ont été jouées : la difficulté est relâchée, le thème gardé.
    const all = mots.paires.filter((p) => p.theme === 'Animaux' && p.difficulte === 'facile').map((p) => p.id);
    const relaxed = moteur.pickPair({ theme: 'Animaux', difficulte: 'facile' }, all, random);
    expect(relaxed.theme).toBe('Animaux');
    expect(all).not.toContain(relaxed.id);
  });

  it('le contenu vient de mots.json', () => {
    const created = moteur.createGame({
      players: ['p1', 'p2', 'p3'].map((id) => ({ id, name: NOMS[id] })),
      settings: { imposteurs: 1 },
      random: seeded(1)
    });
    const pair = created.state.pair;
    expect(mots.paires.find((p) => p.id === pair.id)).toMatchObject({ civil: pair.civil, imposteur: pair.imposteur });
  });
});

describe("L'Imposteur : distribution et secrets", () => {
  it('civils : mot civil ; imposteurs : mot proche ; Mr. White : aucun mot', () => {
    const g = partie({ p1: 'civil', p2: 'imposteur', p3: 'civil', p4: 'mrwhite', p5: 'civil' }, { imposteurs: 1, mrWhite: true });
    expect(moteur.privateView(g.state, 'p1').secret).toEqual({ type: 'mot', mot: 'crème brûlée' });
    expect(moteur.privateView(g.state, 'p3').secret).toEqual({ type: 'mot', mot: 'crème brûlée' });
    expect(moteur.privateView(g.state, 'p2').secret).toEqual({ type: 'mot', mot: 'flan' });
    expect(moteur.privateView(g.state, 'p4').secret).toEqual({ type: 'mrwhite' });
    expect(JSON.stringify(moteur.privateView(g.state, 'p4'))).not.toMatch(/crème|flan/);
  });

  it('distribution au hasard selon la composition', () => {
    const players = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7'].map((id) => ({ id, name: NOMS[id] }));
    const created = moteur.createGame({ players, settings: { imposteurs: 2, mrWhite: true }, random: seeded(11) });
    const counts = { civil: 0, imposteur: 0, mrwhite: 0 };
    for (const role of Object.values(created.state.roles)) counts[role] += 1;
    expect(counts).toEqual({ civil: 4, imposteur: 2, mrwhite: 1 });
  });

  it('seul Mr. White connaît son rôle : civils et imposteurs ne voient qu’un mot', () => {
    const g = partie({ p1: 'civil', p2: 'imposteur', p3: 'civil', p4: 'mrwhite', p5: 'civil' }, { imposteurs: 1, mrWhite: true });
    for (const id of ['p1', 'p2', 'p3']) {
      const json = JSON.stringify(moteur.privateView(g.state, id));
      expect(json).not.toMatch(/civil"|imposteur"|"role"/);
    }
    // La vue publique ne dit rien des rôles des joueurs en jeu.
    expect(moteur.publicView(g.state).players.every((p) => p.role === null)).toBe(true);
  });

  it('la vue publique ne contient jamais aucun mot ni thème', () => {
    const g = partie({ p1: 'civil', p2: 'imposteur', p3: 'civil' });
    g.pretTous();
    g.voterContre('p3', 'p2');
    g.until((s) => s.over);
    for (const view of g.publics) {
      expectNoWord(view);
      expect(JSON.stringify(view)).not.toContain('"theme"');
    }
  });
});

describe("L'Imposteur : manches et votes", () => {
  it('découverte : la parole commence quand tout le monde a vu son mot', () => {
    const g = partie({ p1: 'civil', p2: 'imposteur', p3: 'civil' });
    expect(g.state.phase).toBe('decouverte');
    g.act(moteur.pret, 'p1', 0, ALEA, g.players);
    expect(moteur.publicView(g.state).players.find((p) => p.id === 'p1').ready).toBe(true);
    g.act(moteur.pret, 'p2', 0, ALEA, g.players);
    expect(g.state.phase).toBe('decouverte');
    g.act(moteur.pret, 'p3', 0, ALEA, g.players);
    expect(g.state.phase).toBe('parole');
    expect(g.state.tour).toBe(1);
  });

  it('ordre de parole tiré au hasard à chaque manche, parmi les joueurs en jeu', () => {
    const random = seeded(5);
    const g = partie({ p1: 'civil', p2: 'imposteur', p3: 'civil', p4: 'civil', p5: 'civil', p6: 'civil', p7: 'civil' }, {}, random);
    g.pretTous();
    const orders = [];
    for (let round = 0; round < 4; round += 1) {
      expect(g.state.phase).toBe('parole');
      expect([...g.state.ordre].sort()).toEqual(Object.keys(g.state.alive).filter((id) => g.state.alive[id]).sort());
      orders.push(g.state.ordre.join(','));
      expect(moteur.publicView(g.state).ordre).toEqual(g.state.ordre);
      // Un civil différent est éliminé à chaque manche.
      const cible = ['p7', 'p6', 'p5', 'p4'][round];
      g.voterContre(cible, 'p2');
      g.tick(); // révélation -> manche suivante
    }
    expect(new Set(orders).size).toBeGreaterThan(1);
  });

  it('vote commun : pastilles sans contenu, changement d’avis, clôture quand tous ont voté, rôle révélé', () => {
    const g = partie({ p1: 'civil', p2: 'imposteur', p3: 'civil', p4: 'civil' });
    g.pretTous();
    g.act(moteur.passer, 'p1', 0, ALEA, g.players);
    expect(g.state.phase).toBe('vote');
    expect(moteur.voter(g.state, 'p1', { targetId: 'p1' }, 0, ALEA, g.players).error.code).toBe('BAD_REQUEST');
    g.act(moteur.voter, 'p1', { targetId: 'p3' }, 0, ALEA, g.players);
    g.act(moteur.voter, 'p1', { targetId: 'p2' }, 0, ALEA, g.players); // changement d'avis
    const pub = moteur.publicView(g.state);
    expect(pub.vote.voted).toEqual(['p1']);
    expect(JSON.stringify(pub.vote)).not.toContain('ballots');
    expect(moteur.privateView(g.state, 'p1').vote.myChoiceId).toBe('p2');
    expect(moteur.privateView(g.state, 'p1').vote.choices.map((c) => c.id)).toEqual(['p2', 'p3', 'p4']);
    g.act(moteur.voter, 'p2', { targetId: 'p3' }, 0, ALEA, g.players);
    g.act(moteur.voter, 'p3', { targetId: 'p2' }, 0, ALEA, g.players);
    g.act(moteur.voter, 'p4', { targetId: 'p2' }, 0, ALEA, g.players);
    expect(g.state.phase).toBe('revelation');
    const reveal = moteur.publicView(g.state);
    expect(reveal.announcement).toMatchObject({ eliminatedId: 'p2', role: 'imposteur', name: 'Sacha' });
    expect(reveal.announcement.result).toMatchObject({ method: 'majority', reason: 'all_voted' });
    expect(reveal.players.find((p) => p.id === 'p2')).toMatchObject({ alive: false, role: 'imposteur' });
    expect(reveal.players.find((p) => p.id === 'p3').role).toBeNull();
  });

  it('un joueur éliminé ne vote plus ; un absent ne bloque pas le vote', () => {
    const g = partie({ p1: 'civil', p2: 'imposteur', p3: 'civil', p4: 'civil', p5: 'civil' });
    g.pretTous();
    g.voterContre('p5', 'p2');
    g.tick();
    g.act(moteur.passer, 'p1', g.now, ALEA, g.players);
    expect(moteur.voter(g.state, 'p5', { targetId: 'p2' }, 0, ALEA, g.players).error.code).toBe('NOT_ALLOWED');
    for (const id of ['p1', 'p2', 'p3']) g.act(moteur.voter, id, { targetId: id === 'p2' ? 'p1' : 'p2' }, 0, ALEA, g.players);
    expect(g.state.phase).toBe('vote');
    const players = g.players.map((p) => (p.id === 'p4' ? { ...p, connected: false, away: true } : p));
    const next = moteur.playersChanged(g.state, 0, ALEA, players);
    expect(next.phase).toBe('revelation');
    expect(next.announcement.eliminatedId).toBe('p2');
  });

  it('égalité : tirage au hasard annoncé ; personne n’a voté : tirage parmi tous', () => {
    const g = partie({ p1: 'civil', p2: 'imposteur', p3: 'civil', p4: 'civil' });
    g.pretTous();
    g.act(moteur.passer, 'p1', 0, ALEA, g.players);
    g.act(moteur.voter, 'p1', { targetId: 'p2' }, 0, ALEA, g.players);
    g.act(moteur.voter, 'p2', { targetId: 'p1' }, 0, ALEA, g.players);
    g.tick();
    expect(g.state.announcement.result.method).toBe('tie');
    expect(g.state.announcement.result.tiebreak).toMatchObject({ animation: 'coin' });

    const h = partie({ p1: 'civil', p2: 'imposteur', p3: 'civil', p4: 'civil' });
    h.pretTous();
    h.act(moteur.passer, 'p1', 0, ALEA, h.players);
    h.tick();
    expect(h.state.announcement.result.method).toBe('no_vote');
  });

  it('seul l’hôte passe une étape', () => {
    const g = partie({ p1: 'civil', p2: 'imposteur', p3: 'civil' });
    expect(moteur.passer(g.state, 'p2', 0, ALEA, g.players).error.code).toBe('NOT_HOST');
    g.act(moteur.passer, 'p1', 0, ALEA, g.players);
    expect(g.state.phase).toBe('parole');
  });
});

describe("L'Imposteur : Mr. White et victoires", () => {
  it('Mr. White éliminé trouve le mot des civils (accents et casse ignorés) : il gagne', () => {
    const g = partie({ p1: 'civil', p2: 'mrwhite', p3: 'civil' }, { imposteurs: 0, mrWhite: true, parties: 1 });
    g.pretTous();
    g.voterContre('p2', 'p1');
    expect(g.state.phase).toBe('mrwhite');
    expect(moteur.publicView(g.state).announcement).toMatchObject({ eliminatedId: 'p2', role: 'mrwhite', guess: null });
    expect(moteur.privateView(g.state, 'p2').canGuess).toBe(true);
    expect(moteur.privateView(g.state, 'p1').canGuess).toBe(false);
    expect(moteur.deviner(g.state, 'p1', { mot: 'crème brûlée' }, 0, ALEA).error.code).toBe('NOT_ALLOWED');
    expect(moteur.deviner(g.state, 'p2', { mot: '   ' }, 0, ALEA).error.code).toBe('BAD_REQUEST');
    expect(moteur.deviner(g.state, 'p2', { mot: 'x'.repeat(41) }, 0, ALEA).error.code).toBe('BAD_REQUEST');
    g.act(moteur.deviner, 'p2', { mot: '  CREME   Brulee ' }, 0, ALEA);
    expect(g.state.over).toBe(true);
    expect(g.state.winner).toEqual({ camp: 'mrwhite', playerIds: ['p2'] });
    expect(moteur.publicView(g.state).announcement.guess).toEqual({ correct: true, timeout: false });
    expect(moteur.scores(g.state)).toEqual({ p1: 0, p2: 4, p3: 0 });
  });

  it('Mr. White se trompe : la partie continue, sans que son mot ne soit diffusé', () => {
    const g = partie({ p1: 'civil', p2: 'mrwhite', p3: 'civil', p4: 'imposteur', p5: 'civil', p6: 'civil' }, { imposteurs: 1, mrWhite: true });
    g.pretTous();
    g.voterContre('p2', 'p1');
    g.act(moteur.deviner, 'p2', { mot: 'tiramisu' }, 0, ALEA);
    expect(g.state.phase).toBe('revelation');
    expect(JSON.stringify(moteur.publicView(g.state))).not.toContain('tiramisu');
    expect(moteur.publicView(g.state).announcement.guess).toEqual({ correct: false, timeout: false });
    g.tick();
    expect(g.state.phase).toBe('parole');
    expect(g.state.tour).toBe(2);
  });

  it('Mr. White ne répond pas à temps : il perd sa chance', () => {
    const g = partie({ p1: 'civil', p2: 'mrwhite', p3: 'civil' }, { imposteurs: 0, mrWhite: true, parties: 1 });
    g.pretTous();
    g.voterContre('p2', 'p1');
    g.tick();
    expect(g.state.phase).toBe('revelation');
    expect(g.state.announcement.guess).toEqual({ correct: false, timeout: true });
    g.tick();
    expect(g.state.winner.camp).toBe('civils');
  });

  it('victoire des civils quand tous les infiltrés sont éliminés', () => {
    const g = partie({ p1: 'civil', p2: 'imposteur', p3: 'civil', p4: 'civil' }, { parties: 1 });
    g.pretTous();
    g.voterContre('p2', 'p1');
    g.tick();
    expect(g.state.over).toBe(true);
    expect(g.state.winner).toEqual({ camp: 'civils', playerIds: ['p1', 'p3', 'p4'] });
    expect(moteur.scores(g.state)).toEqual({ p1: 2, p2: 0, p3: 2, p4: 2 });
  });

  it('victoire des imposteurs quand il ne reste plus qu’un civil', () => {
    const g = partie({ p1: 'civil', p2: 'imposteur', p3: 'civil', p4: 'civil', p5: 'mrwhite' }, { imposteurs: 1, mrWhite: true, parties: 1 }); // 3 civils
    g.pretTous();
    g.voterContre('p4', 'p2');
    g.tick();
    expect(g.state.phase).toBe('parole');
    g.voterContre('p3', 'p2');
    g.tick();
    expect(g.state.over).toBe(true);
    expect(g.state.winner).toEqual({ camp: 'imposteurs', playerIds: ['p2', 'p5'] });
    expect(moteur.scores(g.state)).toEqual({ p1: 0, p2: 3, p3: 0, p4: 0, p5: 3 });
  });

  it('fin de partie : chaque téléphone découvre les deux mots et son rôle ; la télé, seulement les rôles', () => {
    const g = partie({ p1: 'civil', p2: 'imposteur', p3: 'civil', p4: 'civil' }, { parties: 2 });
    g.pretTous();
    g.voterContre('p2', 'p1');
    g.tick();
    expect(g.state.phase).toBe('bilan');
    expect(moteur.privateView(g.state, 'p2').reveal).toEqual({ role: 'imposteur', civil: 'crème brûlée', imposteur: 'flan' });
    const pub = moteur.publicView(g.state);
    expect(pub.players.map((p) => p.role)).toEqual(['civil', 'imposteur', 'civil', 'civil']);
    expectNoWord(pub);
  });
});

describe("L'Imposteur : partie complète à 3 joueurs et points cumulés", () => {
  it('trois parties : nouvelles paires, nouveaux rôles, points additionnés', () => {
    const random = seeded(21);
    const players = ['p1', 'p2', 'p3'].map((id) => ({ id, name: NOMS[id], connected: true, away: false, isHost: id === 'p1' }));
    const created = moteur.createGame({ players, settings: { imposteurs: 1, parties: 3, voteSecondes: 30 }, now: 0, random });
    let state = created.state;
    let now = 0;
    const pairs = [];
    const publics = [];
    const apply = (r) => {
      if (r.error) throw new Error(r.error.message);
      state = r.state;
      publics.push({ view: moteur.publicView(state), pair: state.pair });
    };
    for (let p = 1; p <= 3; p += 1) {
      expect(state.partie).toBe(p);
      expect(state.phase).toBe('decouverte');
      pairs.push(state.pair.id);
      for (const pl of players) apply(moteur.pret(state, pl.id, now, random, players));
      expect(state.phase).toBe('parole');
      apply(moteur.passer(state, 'p1', now, random, players));
      // Les civils votent contre l'imposteur, l'imposteur contre un civil.
      const imp = players.find((pl) => state.roles[pl.id] === 'imposteur').id;
      const civil = players.find((pl) => state.roles[pl.id] === 'civil').id;
      for (const pl of players) apply(moteur.voter(state, pl.id, { targetId: pl.id === imp ? civil : imp }, now, random, players));
      expect(state.phase).toBe('revelation');
      expect(moteur.publicView(state).announcement.role).toBe('imposteur');
      now = state.timerDeadline;
      state = moteur.timeout(state, state.timer.id, now, random);
      publics.push({ view: moteur.publicView(state), pair: state.pair });
      expect(state.winner.camp).toBe('civils');
      if (p < 3) {
        expect(state.phase).toBe('bilan');
        now = state.timerDeadline;
        state = moteur.timeout(state, state.timer.id, now, random);
      }
    }
    expect(state.over).toBe(true);
    expect(state.phase).toBe('fin');
    expect(new Set(pairs).size).toBe(3);
    expect(state.history).toHaveLength(3);
    const total = Object.values(moteur.scores(state)).reduce((a, b) => a + b, 0);
    expect(total).toBe(3 * 2 * moteur.POINTS.civil);
    expect(moteur.publicView(state).points).toEqual(moteur.scores(state));
    for (const { view, pair } of publics) expectNoWord(view, pair);
    // Un minuteur périmé ou une partie finie ne fait plus rien.
    expect(moteur.timeout(state, 'vote-1', now, random)).toBeNull();
    expect(moteur.pret(state, 'p1', now, random, players).error.code).toBe('WRONG_PHASE');
  });
});
