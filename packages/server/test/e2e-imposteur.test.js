// L'Imposteur de bout en bout par Socket.IO : parties complètes avec 3, 5 et 8 clients simulés
// (une télé + N téléphones). Mots privés, tours de parole, vote (clos quand tout le monde a voté,
// égalité), révélation, écran de fin dans les deux issues, pas de paire répétée dans la salle.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { startTestServer, setupRoom, send, waitFor, events, settle, expectOk } from './helpers.js';
import { channels } from '../src/rooms.js';
import { normaliser } from '../../games/imposteur/moteur.js';

let t;
let sent;
beforeEach(async () => {
  t = await startTestServer();
  sent = [];
  const original = t.manager.send;
  t.manager.send = (channel, event, payload) => {
    sent.push({ channel, event, payload });
    original(channel, event, payload);
  };
});
afterEach(async () => {
  await t.close();
});

const NOMS = ['Camille', 'Sacha', 'Noé', 'Inès', 'Tom', 'Lola', 'Hugo', 'Zoé'];

/** Toutes les chaînes d'une valeur JSON, normalisées. */
function strings(value, out = []) {
  if (typeof value === 'string') out.push(normaliser(value));
  else if (Array.isArray(value)) value.forEach((v) => strings(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => strings(v, out));
  return out;
}

/** Chaînes contenant l'un des mots comme mot entier (évite les faux positifs sur des sous-chaînes). */
function leaks(value, words) {
  const all = strings(value);
  const out = [];
  for (const w of words) {
    const n = normaliser(w).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(^| )${n}( |$)`);
    for (const s of all) if (re.test(s)) out.push(`${w} : ${s}`);
  }
  return out;
}

const privatesOf = (client) => events(client, 'game:private').map((p) => p.view);

function ids(players) {
  return players.map((p) => p.playerId);
}

/**
 * Joue un jeu complet dans une salle déjà créée. `issues` donne, pour chaque partie, le camp
 * vainqueur voulu : 'civils' (on élimine les imposteurs) ou 'imposteurs' (on élimine des civils).
 */
async function jouerJeu(room, { imposteurs = 1, issues = ['civils', 'imposteurs'] } = {}) {
  const { tv, code, players } = room;
  const [host] = players;
  const state = () => t.room(code).game.state;
  const byId = Object.fromEntries(players.map((p) => [p.playerId, p]));
  const pairs = [];
  const words = new Set();

  expectOk(await send(host, 'menu:select', { gameId: 'imposteur', settings: { imposteurs, voteSecondes: 30, parties: issues.length } }));

  for (let i = 0; i < issues.length; i += 1) {
    const partie = i + 1;
    const issue = issues[i];
    await waitFor(tv, 'game:state', (s) => s.gameId === 'imposteur' && s.view.phase === 'decouverte' && s.view.partie === partie);
    const { roles, pair } = state();
    pairs.push(pair.id);
    words.add(pair.civil);
    words.add(pair.imposteur);
    expect(pair.civil).not.toBe(pair.imposteur);

    const imps = players.filter((p) => roles[p.playerId] === 'imposteur');
    const civils = players.filter((p) => roles[p.playerId] === 'civil');
    expect(imps).toHaveLength(imposteurs);
    expect(civils).toHaveLength(players.length - imposteurs);

    // Chaque joueur reçoit le bon mot par son événement privé ; seul l'imposteur a le mot différent.
    for (const p of players) {
      const g = await waitFor(p, 'game:private', (x) => x.gameId === 'imposteur' && x.view.partie === partie);
      const attendu = roles[p.playerId] === 'imposteur' ? pair.imposteur : pair.civil;
      expect(g.view.me.id).toBe(p.playerId);
      expect(g.view.secret).toEqual({ type: 'mot', mot: attendu });
      expect(JSON.stringify(g.view)).not.toContain('"role"');
    }
    const pendant = (p) => privatesOf(p).filter((v) => v.partie === partie && !v.reveal);
    for (const p of imps) expect(leaks(pendant(p), [pair.civil])).toEqual([]);
    for (const p of civils) expect(leaks(pendant(p), [pair.imposteur])).toEqual([]);
    expect(new Set(civils.map((p) => pendant(p).at(-1).secret.mot)).size).toBe(1);

    // « J'ai vu » : la parole ne commence qu'avec le dernier joueur.
    for (const [k, p] of players.entries()) {
      expect(state().phase).toBe('decouverte');
      expectOk(await send(p, 'game:action', { type: 'PRET' }));
      if (k < players.length - 1) expect(state().phase).toBe('decouverte');
    }

    let tour = 0;
    for (;;) {
      tour += 1;
      const vivants = ids(players).filter((id) => state().alive[id]);
      expect(state().phase).toBe('parole');

      // Tour de parole : tous les joueurs vivants, une seule fois, aucun éliminé.
      const parole = await waitFor(tv, 'game:state', (s) => s.view.phase === 'parole' && s.view.partie === partie && s.view.tour === tour);
      expect(parole.view.ordre).toHaveLength(vivants.length);
      expect(new Set(parole.view.ordre).size).toBe(vivants.length);
      expect([...parole.view.ordre].sort()).toEqual([...vivants].sort());
      expect(parole.view.ordre).toEqual(state().ordre);

      // Passage au vote : par l'hôte, ou par le minuteur une fois sur deux.
      if (tour % 2 === 1) expectOk(await send(host, 'game:action', { type: 'PASSER', data: { phase: 'parole' } }));
      else t.time.runUntil(() => state().phase === 'vote');
      const ouvert = await waitFor(tv, 'game:state', (s) => s.view.phase === 'vote' && s.view.partie === partie && s.view.tour === tour);
      expect(ouvert.view.vote.voted).toEqual([]);
      expect(ouvert.view.vote.choices.map((c) => c.id).sort()).toEqual([...vivants].sort());

      // Cible : un imposteur encore en jeu, ou un civil selon l'issue voulue.
      const cible =
        issue === 'civils'
          ? vivants.find((id) => roles[id] === 'imposteur')
          : vivants.find((id) => roles[id] === 'civil');
      const autre = (id) => vivants.find((v) => v !== id && v !== cible) ?? vivants.find((v) => v !== id);

      // Le vote ne se clôt qu'avec le dernier votant, sans attendre le minuteur.
      for (const [k, id] of vivants.entries()) {
        expect(state().phase).toBe('vote');
        const dernier = k === vivants.length - 1;
        expectOk(await send(byId[id], 'game:action', { type: 'VOTE', data: { targetId: id === cible ? autre(id) : cible } }));
        if (!dernier) {
          expect(state().phase).toBe('vote');
          const partiel = await waitFor(tv, 'game:state', (s) => s.view.phase === 'vote' && s.view.tour === tour && s.view.partie === partie && s.view.vote.voted.length === k + 1);
          expect([...partiel.view.vote.voted].sort()).toEqual(vivants.slice(0, k + 1).sort()); // qui a voté, pas pour qui
          expect(JSON.stringify(partiel.view)).not.toContain('ballots');
        }
      }
      expect(state().phase).toBe('revelation');
      const reveal = await waitFor(tv, 'game:state', (s) => s.view.phase === 'revelation' && s.view.partie === partie && s.view.tour === tour);
      expect(reveal.view.announcement).toMatchObject({ eliminatedId: cible, role: roles[cible] });
      expect(reveal.view.announcement.result).toMatchObject({ method: 'majority', reason: 'all_voted' });
      expect(reveal.view.players.find((p) => p.id === cible)).toMatchObject({ alive: false, role: roles[cible] });
      for (const id of vivants.filter((v) => v !== cible)) expect(reveal.view.players.find((p) => p.id === id).role).toBeNull();

      // Un éliminé ne vote plus à la manche suivante.
      expectOk(await send(host, 'game:action', { type: 'PASSER', data: { phase: 'revelation' } }));
      if (state().winner) break;
    }

    const fin = await waitFor(tv, 'game:state', (s) => s.view.winner && s.view.partie === partie);
    expect(fin.view.winner.camp).toBe(issue);
    const gagnants = issue === 'civils' ? civils : imps;
    expect([...fin.view.winner.playerIds].sort()).toEqual(ids(gagnants).sort());
    expect(fin.view.phase).toBe(partie < issues.length ? 'bilan' : 'fin');
    // Tous les rôles sont dévoilés, et chaque téléphone découvre les deux mots sur son seul écran.
    for (const p of players) expect(fin.view.players.find((x) => x.id === p.playerId).role).toBe(roles[p.playerId]);
    for (const p of players) {
      const bilan = await waitFor(p, 'game:private', (x) => x.view.reveal && x.view.partie === partie);
      expect(bilan.view.reveal).toEqual({ role: roles[p.playerId], civil: pair.civil, imposteur: pair.imposteur });
    }
    if (partie < issues.length) expectOk(await send(host, 'game:action', { type: 'PASSER', data: { phase: 'bilan' } }));
  }

  const final = await waitFor(tv, 'game:state', (s) => s.view.over === true);
  expect(final.view.phase).toBe('fin');
  expect(final.view.history).toHaveLength(issues.length);
  return { pairs, words, final };
}

/** Rien de ce qui part vers la télé ou la salle ne contient un mot ; les vues privées vont à un seul joueur. */
async function verifierSecret(room, words) {
  const { tv, code } = room;
  await settle();
  const liste = [...words];
  expect(events(tv, 'game:private')).toEqual([]);
  expect(leaks(tv.log, liste)).toEqual([]);
  const publics = new Set([channels.room(code), channels.tv(code)]);
  const diffuses = sent.filter((m) => publics.has(m.channel));
  expect(diffuses.length).toBeGreaterThan(0);
  expect(leaks(diffuses, liste)).toEqual([]);
  for (const m of sent.filter((x) => x.event === 'game:private')) expect(m.channel).toBe(channels.player(code, m.payload.view.me.id));
}

describe("L'Imposteur : bout en bout à 3, 5 et 8 clients", () => {
  it.each([
    [3, 1],
    [5, 1],
    [8, 2]
  ])('%i clients (%i imposteur(s)) : parties gagnées par chaque camp, mots privés, fin atteinte', async (n, imposteurs) => {
    const room = await setupRoom(t, NOMS.slice(0, n));
    const { words, pairs } = await jouerJeu(room, { imposteurs, issues: ['civils', 'imposteurs'] });

    // Scores : 2 points par civil gagnant la première partie, 3 par imposteur la seconde.
    const scores = await waitFor(room.tv, 'scores:update', (s) => s.gameId === 'imposteur');
    expect(Object.values(scores.gained).reduce((a, b) => a + b, 0)).toBe((n - imposteurs) * 2 + imposteurs * 3);
    expect(new Set(pairs).size).toBe(2); // pas de paire répétée d'une partie à l'autre
    await verifierSecret(room, words);
  });

  it.each([3, 5, 8])('%i clients : les imposteurs gagnent aussi la première partie, puis les civils la seconde', async (n) => {
    const room = await setupRoom(t, NOMS.slice(0, n));
    const { words, final } = await jouerJeu(room, { imposteurs: 1, issues: ['imposteurs', 'civils'] });
    expect(final.view.history.map((h) => h.winner.camp)).toEqual(['imposteurs', 'civils']);
    await verifierSecret(room, words);
  });

  it.each([5, 8])('%i clients : égalité au vote, tirage au sort entre les ex æquo, puis la partie continue', async (n) => {
    const room = await setupRoom(t, NOMS.slice(0, n));
    const { tv, code, players } = room;
    const [host] = players;
    const state = () => t.room(code).game.state;
    expectOk(await send(host, 'menu:select', { gameId: 'imposteur', settings: { imposteurs: 1, parties: 1 } }));
    t.time.runUntil(() => state().phase === 'vote');

    // p0 et p1 se votent l'un l'autre ; les autres se partagent entre eux : p0 et p1 sont à égalité (2 voix).
    const [a, b, c, d, ...reste] = players;
    const bulletins = [
      [a, b],
      [b, a],
      [c, a],
      [d, b],
      // n = 5 : le dernier votant donne sa voix à c (a et b : 2 voix chacun, c : 1).
      // n = 8 : les quatre derniers se répartissent entre a et b (4 voix chacun).
      ...(n === 8 ? [[reste[0], a], [reste[1], b], [reste[2], a], [reste[3], b]] : [[reste[0], c]])
    ];
    for (const [k, [votant, cible]] of bulletins.entries()) {
      expect(state().phase).toBe('vote');
      expectOk(await send(votant, 'game:action', { type: 'VOTE', data: { targetId: cible.playerId } }));
      if (k < bulletins.length - 1) expect(state().phase).toBe('vote');
    }
    const reveal = await waitFor(tv, 'game:state', (s) => s.view.phase === 'revelation' || s.view.phase === 'mrwhite');
    const { result } = reveal.view.announcement;
    expect(result.method).toBe('tie');
    expect(result.reason).toBe('all_voted');
    expect(result.tiebreak).toMatchObject({ animation: expect.any(String) });
    expect(result.tiebreak.among.length).toBeGreaterThanOrEqual(2);
    expect([...result.tiebreak.among].sort()).toEqual([a.playerId, b.playerId].sort());
    expect(result.tiebreak.among).toContain(result.winnerChoiceId);
    expect(reveal.view.announcement.eliminatedId).toBe(result.winnerChoiceId);

    // Un seul éliminé ; si c'est l'imposteur la partie est gagnée, sinon une nouvelle manche s'ouvre.
    expect(reveal.view.players.filter((p) => !p.alive)).toHaveLength(1);
    expectOk(await send(host, 'game:action', { type: 'PASSER', data: { phase: 'revelation' } }));
    if (reveal.view.announcement.role === 'imposteur') {
      const fin = await waitFor(tv, 'game:state', (s) => s.view.over === true);
      expect(fin.view.winner.camp).toBe('civils');
    } else {
      const suite = await waitFor(tv, 'game:state', (s) => s.view.phase === 'parole' && s.view.tour === 2);
      expect(suite.view.ordre).toHaveLength(n - 1);
      expect(suite.view.ordre).not.toContain(result.winnerChoiceId);
    }
  });

  it('un vote peut être modifié tant que tout le monde n’a pas voté ; on ne vote ni contre soi ni après sa mort', async () => {
    const room = await setupRoom(t, NOMS.slice(0, 5));
    const { code, players } = room;
    const state = () => t.room(code).game.state;
    expectOk(await send(players[0], 'menu:select', { gameId: 'imposteur', settings: { imposteurs: 1, parties: 1 } }));
    t.time.runUntil(() => state().phase === 'vote');

    expect(await send(players[0], 'game:action', { type: 'VOTE', data: { targetId: players[0].playerId } })).toMatchObject({
      ok: false,
      error: { code: 'BAD_REQUEST' }
    });
    expectOk(await send(players[0], 'game:action', { type: 'VOTE', data: { targetId: players[1].playerId } }));
    expectOk(await send(players[0], 'game:action', { type: 'VOTE', data: { targetId: players[2].playerId } }));
    expect(state().vote.ballots[players[0].playerId]).toBe(players[2].playerId);
    expect(state().phase).toBe('vote');

    // Les autres votent tous contre p2 (qui vote contre p3) : p2 est éliminé.
    for (const p of players.slice(1)) {
      const cible = p === players[2] ? players[3] : players[2];
      expectOk(await send(p, 'game:action', { type: 'VOTE', data: { targetId: cible.playerId } }));
    }
    expect(['revelation', 'mrwhite']).toContain(state().phase);
    expect(state().alive[players[2].playerId]).toBe(false);
    // Le vote est clos : plus aucun bulletin.
    expect(await send(players[1], 'game:action', { type: 'VOTE', data: { targetId: players[3].playerId } })).toMatchObject({
      ok: false,
      error: { code: 'WRONG_PHASE' }
    });
  });

  it('personne ne vote : le minuteur clôt le vote par un tirage au sort et la partie continue', async () => {
    const room = await setupRoom(t, NOMS.slice(0, 5));
    const { tv, code, players } = room;
    const state = () => t.room(code).game.state;
    expectOk(await send(players[0], 'menu:select', { gameId: 'imposteur', settings: { imposteurs: 1, parties: 1 } }));
    t.time.runUntil(() => state().phase === 'vote');
    t.time.runUntil(() => state().phase !== 'vote');
    const reveal = await waitFor(tv, 'game:state', (s) => s.view.phase === 'revelation');
    expect(reveal.view.announcement.result).toMatchObject({ method: 'no_vote', reason: 'timeout' });
    expect(reveal.view.players.filter((p) => !p.alive)).toHaveLength(1);
  });

  it('la même salle ne retire pas la dernière paire jouée quand l’hôte relance L’Imposteur depuis le menu', async () => {
    const room = await setupRoom(t, NOMS.slice(0, 3));
    const [host] = room.players;

    // Plusieurs jeux d'affilée dans la même salle : aucune paire déjà jouée ne revient tant qu'il en reste.
    const vues = [];
    // (Deux jeux seulement : la passerelle limite chaque socket à 40 requêtes par 2 s.)
    for (let jeu = 1; jeu <= 2; jeu += 1) {
      room.tv.log.length = 0;
      for (const p of room.players) p.log.length = 0;
      const { pairs } = await jouerJeu(room, { imposteurs: 1, issues: ['civils', 'civils'] });
      vues.push(...pairs);
      expectOk(await send(host, 'menu:return', {}));
      await waitFor(room.tv, 'menu:opened');
      expect(t.room(room.code).game).toBeNull();
      // La salle retient toutes les paires jouées jusqu'ici.
      expect(t.room(room.code).gameMemory.imposteur.usedPairIds).toEqual(vues);
    }
    expect(vues).toHaveLength(4);
    expect(new Set(vues).size).toBe(4);
  });
});
