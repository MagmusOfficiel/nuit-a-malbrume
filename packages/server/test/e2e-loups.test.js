// Les Loups de Malbrume : parties complètes de bout en bout par Socket.IO, avec des clients
// simulés (une télé + N téléphones) à 3, 5 et 8 joueurs.
//
// - 3 joueurs : sous le minimum du module (5), le lancement est refusé proprement.
// - 5 joueurs : victoire des villageois, puis victoire des loups (égalité au vote du jour, potions).
// - 8 joueurs : composition complète (Cupidon et Chasseur), amoureux, tir du Chasseur, victoire des amoureux.
//
// Ordre réel de la nuit (identique à la demande) : Cupidon (1re nuit seulement), Voyante, Loups,
// Sorcière. Chaque étape dure `nuitSecondes` même si le rôle est absent, mort ou inactif : l'ordre
// et la durée ne révèlent donc rien. À 5 joueurs il n'y a pas de Cupidon, mais l'étape existe quand même.
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { startTestServer, setupRoom, send, waitFor, events, settle, expectOk } from './helpers.js';

const REPARTITIONS = JSON.parse(
  readFileSync(new URL('../../games/loups/content/loups.json', import.meta.url), 'utf8')
).repartitions;

const REGLAGES = { nuitSecondes: 15, debatSecondes: 30, voteSecondes: 30 };
const NOMS = ['Camille', 'Sacha', 'Noé', 'Inès', 'Tom', 'Léa', 'Hugo', 'Zoé'];

let t;
beforeEach(async () => {
  t = await startTestServer();
});
afterEach(async () => {
  await t.close();
});

const privates = (client) => events(client, 'game:private').map((p) => p.view);

/** Lance une partie de Loups avec `n` joueurs et renvoie un petit pilote de la partie. */
async function startGame(n) {
  const { tv, code, players } = await setupRoom(t, NOMS.slice(0, n));
  expectOk(await send(players[0], 'menu:select', { gameId: 'loups', settings: REGLAGES }));
  await waitFor(tv, 'game:state', (s) => s.gameId === 'loups' && s.view.phase === 'prelude');
  const state = () => t.room(code).game.state;
  const roles = { ...state().roles };
  const c = {
    tv,
    code,
    players,
    roles,
    state,
    run: (pred) => t.time.runUntil(() => pred(state())),
    byId: (id) => players.find((p) => p.playerId === id),
    byRole: (role) => players.filter((p) => roles[p.playerId] === role).map((p) => p.playerId),
    alive: () => state().playerIds.filter((id) => state().alive[id]),
    act: async (id, type, data) => expectOk(await send(c.byId(id), 'game:action', { type, data }))
  };
  return c;
}

/** Les loups encore en vie désignent tous la même proie. */
async function wolvesVote(c, targetId) {
  for (const id of c.byRole('loup')) if (c.state().alive[id]) await c.act(id, 'LOUPS', { targetId });
}

/** Joue une nuit : étapes dans l'ordre, actions facultatives. */
async function night(c, o = {}) {
  const s = c.state();
  const n = s.phase === 'nuit' ? s.night : s.night + 1;
  const at = (step) => c.run((x) => x.phase === 'nuit' && x.night === n && x.step === step);
  if (n === 1) {
    at('cupidon');
    if (o.cupidon) await c.act(c.byRole('cupidon')[0], 'CUPIDON', { premierId: o.cupidon[0], secondId: o.cupidon[1] });
  }
  at('voyante');
  if (o.seer) await c.act(c.byRole('voyante')[0], 'VOYANTE', { targetId: o.seer });
  at('loups');
  if (o.wolves) await wolvesVote(c, o.wolves);
  at('sorciere');
  const witch = c.byRole('sorciere')[0];
  if (o.vie) await c.act(witch, 'POTION_VIE');
  if (o.mort) await c.act(witch, 'POTION_MORT', { targetId: o.mort });
  c.run((x) => x.phase === 'aube' || x.over);
}

/** Après l'aube : le Chasseur mort tire s'il y en a un, jusqu'au débat (ou la fin). */
async function afterDawn(c, hunterTarget) {
  c.run((x) => x.phase === 'chasseur' || x.phase === 'debat' || x.over);
  if (c.state().phase === 'chasseur') {
    await c.act(c.state().hunter.id, 'CHASSEUR', { targetId: hunterTarget });
    c.run((x) => x.phase === 'debat' || x.over);
  }
}

/** Vote du jour : tout le monde vote `targetId` (la cible vote contre un autre), jusqu'au verdict. */
async function dayVote(c, targetId) {
  c.run((x) => x.phase === 'vote');
  for (const id of c.alive()) {
    await c.act(id, 'VOTE', { targetId: id === targetId ? c.alive().find((o) => o !== id) : targetId });
  }
  c.run((x) => x.phase === 'verdict');
}

/** Après le verdict : tir éventuel du Chasseur, puis nuit suivante (ou fin). */
async function afterVerdict(c, hunterTarget) {
  c.run((x) => x.phase === 'chasseur' || x.phase === 'nuit' || x.over);
  if (c.state().phase === 'chasseur') {
    await c.act(c.state().hunter.id, 'CHASSEUR', { targetId: hunterTarget });
    c.run((x) => x.phase === 'nuit' || x.over);
  }
}

/** Étapes de nuit vues par la télé, dans l'ordre, pour une nuit donnée. */
async function stepsSeenByTv(c, n) {
  await settle();
  const out = [];
  for (const { view } of events(c.tv, 'game:state')) {
    if (view.phase === 'nuit' && view.night === n && out.at(-1) !== view.step) out.push(view.step);
  }
  return out;
}

function expectComposition(c, n) {
  const counts = {};
  for (const id of Object.keys(c.roles)) counts[c.roles[id]] = (counts[c.roles[id]] ?? 0) + 1;
  const expected = REPARTITIONS[String(n)];
  for (const [role, qty] of Object.entries(expected)) expect(counts[role] ?? 0, `${role} à ${n} joueurs`).toBe(qty);
  expect(Object.values(counts).reduce((a, b) => a + b, 0)).toBe(n);
  expect(c.state().composition).toEqual(expected);
}

/** Bilan sur tout ce qui a circulé : aucun rôle secret vers la télé, vues privées au bon téléphone. */
async function expectNoLeak(c) {
  await settle();
  expect(events(c.tv, 'game:private')).toEqual([]);
  const log = c.tv.log;
  const endIndex = log.findIndex((e) => e.event === 'game:state' && e.payload.view?.over);
  const before = endIndex === -1 ? log : log.slice(0, endIndex);
  for (const e of before) {
    expect(JSON.stringify(e.payload)).not.toMatch(/"roleId"|"ballots"|"victimId"|"victim"|"visions"|"potions"|"meute"|"amoureux"/);
  }
  for (const { view } of events(c.tv, 'game:state')) {
    if (view.over) continue;
    expect(view.roles).toBeNull();
    expect(view.lovers).toBeNull();
    for (const p of view.players) if (p.alive) expect(p.role).toBeNull();
  }
  for (const p of c.players) {
    const role = c.roles[p.playerId];
    const json = JSON.stringify(privates(p));
    for (const view of privates(p)) expect(view.me.id).toBe(p.playerId);
    if (role !== 'loup') expect(json).not.toMatch(/"ballots"|"meute"/);
    if (role !== 'sorciere') expect(json).not.toContain('"victim"');
    if (role !== 'voyante') expect(json).not.toContain('"visions"');
  }
}

describe('Loups de Malbrume : bout en bout à 3 joueurs', () => {
  it('devrait refuser proprement le lancement quand il y a 3 joueurs (minimum 5)', async () => {
    const { tv, code, players } = await setupRoom(t, NOMS.slice(0, 3));
    const entry = (await send(players[0], 'menu:list', {})).games.find((g) => g.id === 'loups');
    expect(entry.minPlayers).toBe(5);
    expect(await send(players[0], 'menu:select', { gameId: 'loups', settings: REGLAGES })).toMatchObject({
      ok: false,
      error: { code: 'PLAYER_COUNT_MISMATCH' }
    });
    await settle();
    expect(t.room(code).game).toBeFalsy();
    expect(events(tv, 'game:state').filter((s) => s.gameId === 'loups')).toEqual([]);
    expect(events(tv, 'game:private')).toEqual([]);
    // La salle reste utilisable : un 4e puis un 5e joueur rendent le lancement possible.
    for (const name of ['Tom', 'Léa']) {
      const c = await t.connect();
      expectOk(await send(c, 'player:join', { protocol: 1, code, name }));
    }
    expectOk(await send(players[0], 'menu:select', { gameId: 'loups', settings: REGLAGES }));
  });
});

describe('Loups de Malbrume : bout en bout à 5 joueurs', () => {
  it('devrait donner la victoire aux villageois quand le loup est éliminé au vote', async () => {
    const c = await startGame(5);
    expectComposition(c, 5);
    const [wolf] = c.byRole('loup');
    const [seer] = c.byRole('voyante');
    const [victim] = c.byRole('villageois');

    // Chaque téléphone reçoit son rôle, et seulement le sien.
    for (const p of c.players) {
      const view = await waitFor(p, 'game:private', (g) => g.view.screen === 'role');
      expect(view.view.me).toMatchObject({ id: p.playerId, roleId: c.roles[p.playerId] });
    }
    // Hors de l'étape du rôle, l'action est refusée.
    c.run((s) => s.phase === 'nuit' && s.step === 'cupidon');
    expect(await send(c.byId(seer), 'game:action', { type: 'VOYANTE', data: { targetId: wolf } })).toMatchObject({
      ok: false,
      error: { code: 'WRONG_PHASE' }
    });

    await night(c, { seer: wolf, wolves: victim });
    expect(await stepsSeenByTv(c, 1)).toEqual(['cupidon', 'voyante', 'loups', 'sorciere']);
    const vision = await waitFor(c.byId(seer), 'game:private', (g) => g.view.action?.result);
    expect(vision.view.action.result).toMatchObject({ id: wolf, role: 'loup' });
    expect(c.state().alive[victim]).toBe(false);

    await afterDawn(c);
    const dawn = await waitFor(c.tv, 'game:state', (s) => s.view.phase === 'aube');
    expect(dawn.view.announcement.deaths).toEqual([
      { id: victim, name: c.state().names[victim], role: 'villageois', cause: 'nuit' }
    ]);

    // Vote du jour : un joueur change d'avis ; la télé voit qui a voté, jamais pour qui.
    c.run((s) => s.phase === 'vote');
    const [v2] = c.byRole('villageois').filter((id) => id !== victim);
    await c.act(v2, 'VOTE', { targetId: seer });
    await c.act(v2, 'VOTE', { targetId: wolf });
    const partial = await waitFor(c.tv, 'game:state', (s) => s.view.phase === 'vote' && s.view.vote.voted.length === 1);
    expect(partial.view.vote.voted).toEqual([v2]);
    expect(JSON.stringify(partial.view.vote)).not.toContain('ballots');
    for (const id of c.alive().filter((x) => x !== v2)) await c.act(id, 'VOTE', { targetId: wolf });

    const verdict = await waitFor(c.tv, 'game:state', (s) => s.view.phase === 'verdict');
    expect(verdict.view.announcement).toMatchObject({ kind: 'verdict', eliminatedId: wolf });
    expect(verdict.view.announcement.result).toMatchObject({ method: 'majority', reason: 'all_voted' });
    expect(verdict.view.players.find((p) => p.id === wolf).role).toBe('loup');

    c.run((s) => s.over);
    const end = await waitFor(c.tv, 'game:state', (s) => s.view.over === true);
    expect(end.view.winner.camp).toBe('villageois');
    expect(end.view.roles).toEqual(c.roles);
    const scores = await waitFor(c.tv, 'scores:update', (s) => s.gameId === 'loups');
    expect(scores.gained[wolf]).toBe(0);
    expect(scores.gained[seer]).toBe(3);
    expect(scores.gained[victim]).toBe(2);
    await expectNoLeak(c);
  });

  it('devrait donner la victoire aux loups après une égalité au vote et des potions de la sorcière', async () => {
    const c = await startGame(5);
    const [wolf] = c.byRole('loup');
    const [seer] = c.byRole('voyante');
    const [witch] = c.byRole('sorciere');
    const [a, b] = c.byRole('villageois');

    // Nuit 1 : la meute attaque A, la sorcière le sauve : personne ne meurt.
    await night(c, { wolves: a, vie: true });
    expect(c.alive()).toHaveLength(5);
    expect(c.state().potions).toEqual({ vie: false, mort: true });
    await afterDawn(c);
    const calm = await waitFor(c.tv, 'game:state', (s) => s.view.phase === 'aube');
    expect(calm.view.announcement.deaths).toEqual([]);
    // La potion de vie ne sert qu'une fois.
    // (vérifié plus loin : la sorcière n'a plus que la potion de mort)

    // Jour 1 : égalité 2-2-1 entre A et B, tirage au sort entre les deux.
    c.run((s) => s.phase === 'vote');
    await c.act(seer, 'VOTE', { targetId: a });
    await c.act(witch, 'VOTE', { targetId: a });
    await c.act(wolf, 'VOTE', { targetId: b });
    await c.act(a, 'VOTE', { targetId: b });
    await c.act(b, 'VOTE', { targetId: wolf });
    const verdict = await waitFor(c.tv, 'game:state', (s) => s.view.phase === 'verdict');
    const { result, eliminatedId } = verdict.view.announcement;
    expect(result.method).toBe('tie');
    expect(result.tiebreak.among.slice().sort()).toEqual([a, b].sort());
    expect([a, b]).toContain(eliminatedId);
    expect(c.state().alive[eliminatedId]).toBe(false);
    const rescued = eliminatedId === a ? b : a;
    await afterVerdict(c);

    // Nuit 2 : la meute tue la voyante, la sorcière empoisonne le dernier villageois : loups 1 contre 1.
    await night(c, { wolves: seer, mort: rescued });
    expect(await stepsSeenByTv(c, 2)).toEqual(['voyante', 'loups', 'sorciere']); // pas de Cupidon après la 1re nuit
    expect(await send(c.byId(witch), 'game:action', { type: 'POTION_VIE' })).toMatchObject({ ok: false });
    const aube = await waitFor(c.tv, 'game:state', (s) => s.view.night === 2 && s.view.phase === 'aube');
    expect(aube.view.announcement.deaths.map((d) => d.id).sort()).toEqual([seer, rescued].sort());

    c.run((s) => s.over);
    const end = await waitFor(c.tv, 'game:state', (s) => s.view.over === true);
    expect(end.view.winner).toMatchObject({ camp: 'loups', playerIds: [wolf] });
    const scores = await waitFor(c.tv, 'scores:update', (s) => s.gameId === 'loups');
    expect(scores.gained[wolf]).toBe(3);
    expect(scores.gained[witch]).toBe(0);
    await expectNoLeak(c);
  });
});

describe('Loups de Malbrume : bout en bout à 8 joueurs', () => {
  it('devrait respecter la répartition, l’ordre de la nuit et les refus hors étape', async () => {
    const c = await startGame(8);
    expectComposition(c, 8);
    expect(c.byRole('cupidon')).toHaveLength(1);
    expect(c.byRole('chasseur')).toHaveLength(1);

    const [wolf] = c.byRole('loup');
    const [seer] = c.byRole('voyante');
    const [cupid] = c.byRole('cupidon');
    const [hunter] = c.byRole('chasseur');
    const [vA] = c.byRole('villageois');

    c.run((s) => s.phase === 'nuit' && s.step === 'cupidon');
    const cupView = await waitFor(c.byId(cupid), 'game:private', (g) => g.view.step === 'cupidon');
    expect(cupView.view.action.type).toBe('cupidon');
    // Les autres n'ont que l'écran neutre, même échéance.
    for (const id of [seer, wolf, vA]) {
      const v = await waitFor(c.byId(id), 'game:private', (g) => g.view.step === 'cupidon');
      expect(v.view.screen).toBe('nuit');
      expect(v.view.deadline).toBe(cupView.view.deadline);
    }
    for (const [id, type] of [
      [seer, 'VOYANTE'],
      [wolf, 'LOUPS']
    ]) {
      expect(await send(c.byId(id), 'game:action', { type, data: { targetId: vA } })).toMatchObject({
        ok: false,
        error: { code: 'WRONG_PHASE' }
      });
    }
    // Cupidon ne peut pas lier deux fois le même habitant, ni un inconnu.
    expect(await send(c.byId(cupid), 'game:action', { type: 'CUPIDON', data: { premierId: vA, secondId: vA } })).toMatchObject({
      ok: false,
      error: { code: 'BAD_REQUEST' }
    });
    await c.act(cupid, 'CUPIDON', { premierId: wolf, secondId: vA });
    expect(c.state().lovers).toEqual([wolf, vA]);

    await night(c, { wolves: hunter });
    expect(await stepsSeenByTv(c, 1)).toEqual(['cupidon', 'voyante', 'loups', 'sorciere']);
    await afterDawn(c, cupid);
    await settle();
    const tvStates = events(c.tv, 'game:state');
    expect(tvStates.some((s) => s.view.phase === 'chasseur' && s.view.hunterId === hunter)).toBe(true);
    await expectNoLeak(c);
  });

  it('devrait faire tirer le Chasseur à sa mort de nuit, puis donner la victoire aux amoureux', async () => {
    const c = await startGame(8);
    const [w1, w2] = c.byRole('loup');
    const [v1, v2] = c.byRole('villageois');
    const [seer] = c.byRole('voyante');
    const [witch] = c.byRole('sorciere');
    const [hunter] = c.byRole('chasseur');
    const [cupid] = c.byRole('cupidon');

    // Nuit 1 : Cupidon lie un loup et un villageois ; la voyante sonde ; la meute tue le Chasseur.
    await night(c, { cupidon: [w1, v1], seer: w1, wolves: hunter });
    const loversW1 = await waitFor(c.byId(w1), 'game:private', (g) => g.view.amoureux);
    expect(loversW1.view.amoureux).toEqual({ id: v1, name: c.state().names[v1] });
    const loversV1 = await waitFor(c.byId(v1), 'game:private', (g) => g.view.amoureux);
    expect(loversV1.view.amoureux).toEqual({ id: w1, name: c.state().names[w1] });
    for (const id of [w2, v2, seer, witch, hunter, cupid]) {
      expect(JSON.stringify(privates(c.byId(id)))).not.toContain('"amoureux"');
    }

    // Le Chasseur mort tire : l'aube annonce sa mort, puis le tir est annoncé.
    c.run((s) => s.phase === 'chasseur');
    const hunterScreen = await waitFor(c.byId(hunter), 'game:private', (g) => g.view.action?.type === 'chasseur');
    expect(hunterScreen.view.screen).toBe('action');
    expect(hunterScreen.view.action.targets.map((x) => x.id)).not.toContain(hunter);
    expect(await send(c.byId(seer), 'game:action', { type: 'CHASSEUR', data: { targetId: v2 } })).toMatchObject({
      ok: false,
      error: { code: 'NOT_ALLOWED' }
    });
    await c.act(hunter, 'CHASSEUR', { targetId: v2 });
    const shot = await waitFor(c.tv, 'game:state', (s) => s.view.phase === 'tir');
    expect(shot.view.announcement).toMatchObject({ kind: 'tir', hunterId: hunter });
    expect(shot.view.announcement.deaths).toEqual([{ id: v2, name: c.state().names[v2], role: 'villageois', cause: 'chasseur' }]);
    c.run((s) => s.phase === 'debat');
    expect(c.alive().sort()).toEqual([w1, w2, v1, seer, witch, cupid].sort());

    // Jour 1 : le village élimine le second loup.
    await dayVote(c, w2);
    await afterVerdict(c);
    // Nuit 2 / jour 2 : la voyante, puis la sorcière tombent.
    await night(c, { wolves: seer });
    await afterDawn(c);
    await dayVote(c, witch);
    await afterVerdict(c);
    expect(c.alive().sort()).toEqual([w1, v1, cupid].sort());

    // Nuit 3 : le loup tue Cupidon, il ne reste que les deux amoureux.
    await night(c, { wolves: cupid });
    c.run((s) => s.over);
    const end = await waitFor(c.tv, 'game:state', (s) => s.view.over === true);
    expect(end.view.winner.camp).toBe('amoureux');
    expect([...end.view.winner.playerIds].sort()).toEqual([w1, v1].sort());
    expect(end.view.lovers).toEqual([w1, v1]);
    expect(end.view.roles).toEqual(c.roles);
    const scores = await waitFor(c.tv, 'scores:update', (s) => s.gameId === 'loups');
    expect(scores.gained[w1]).toBe(3);
    expect(scores.gained[v1]).toBe(3);
    expect(scores.gained[cupid]).toBe(0);
    expect(await stepsSeenByTv(c, 3)).toEqual(['voyante', 'loups', 'sorciere']);
    await expectNoLeak(c);
  });

  it('devrait tuer les deux amoureux ensemble, puis laisser tirer le Chasseur éliminé au vote', async () => {
    const c = await startGame(8);
    const [w1, w2] = c.byRole('loup');
    const [v1, v2] = c.byRole('villageois');
    const [hunter] = c.byRole('chasseur');
    const [seer] = c.byRole('voyante');
    const [witch] = c.byRole('sorciere');
    const [cupid] = c.byRole('cupidon');

    // Les amoureux sont deux villageois ; la meute tue le premier, le second meurt de chagrin.
    await night(c, { cupidon: [v1, v2], wolves: v1 });
    expect(c.alive()).not.toContain(v1);
    expect(c.alive()).not.toContain(v2);
    const aube = await waitFor(c.tv, 'game:state', (s) => s.view.phase === 'aube');
    expect(aube.view.announcement.deaths).toEqual([
      { id: v1, name: c.state().names[v1], role: 'villageois', cause: 'nuit' },
      { id: v2, name: c.state().names[v2], role: 'villageois', cause: 'chagrin' }
    ]);
    expect(aube.view.narration).toContain(c.state().names[v1]);

    // Jour 1 : le village élimine par erreur le Chasseur, qui tire sur un loup.
    await afterDawn(c);
    await dayVote(c, hunter);
    c.run((s) => s.phase === 'chasseur');
    expect(c.state().hunter.id).toBe(hunter);
    const publicHunter = await waitFor(c.tv, 'game:state', (s) => s.view.phase === 'chasseur');
    expect(publicHunter.view.hunterId).toBe(hunter);
    await c.act(hunter, 'CHASSEUR', { targetId: w1 });
    c.run((s) => s.phase === 'nuit');
    expect(c.alive().sort()).toEqual([w2, seer, witch, cupid].sort());
    expect(c.state().deaths.find((d) => d.id === w1)).toMatchObject({ cause: 'chasseur', role: 'loup' });
    expect(c.state().over).toBe(false);
    await expectNoLeak(c);
  });
});
