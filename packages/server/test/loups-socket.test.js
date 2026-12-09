// Les Loups de Malbrume par Socket.IO : partie complète à 5 joueurs (télé + 5 téléphones),
// vues privées par socket individuel, écran de nuit neutre à échéance commune, aucune fuite
// de rôle vers la télé avant la fin.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { startTestServer, setupRoom, send, waitFor, events, settle, expectOk } from './helpers.js';

let t;
beforeEach(async () => {
  t = await startTestServer();
});
afterEach(async () => {
  await t.close();
});

const NOMS = ['Camille', 'Sacha', 'Noé', 'Inès', 'Tom'];
const REGLAGES = { nuitSecondes: 15, debatSecondes: 30, voteSecondes: 30 };

const privates = (client) => events(client, 'game:private').map((p) => p.view);
const lastPrivate = (client) => privates(client).at(-1);

describe('Loups de Malbrume : partie complète par Socket.IO', () => {
  it('5 joueurs : nuit, aube, débat, vote, victoire des villageois', async () => {
    const { tv, code, players } = await setupRoom(t, NOMS);
    const [host] = players;
    const state = () => t.room(code).game.state;
    const run = (pred) => t.time.runUntil(() => pred(state()));

    // Menu : le jeu figure dans la liste, de 5 à 12 joueurs.
    const entry = (await send(host, 'menu:list', {})).games.find((g) => g.id === 'loups');
    expect(entry).toMatchObject({ name: 'Les Loups de Malbrume', minPlayers: 5, maxPlayers: 12 });

    expectOk(await send(host, 'menu:select', { gameId: 'loups', settings: REGLAGES }));
    await waitFor(tv, 'game:state', (s) => s.gameId === 'loups' && s.view.phase === 'prelude');
    const roles = { ...state().roles };
    const byRole = (role) => players.filter((p) => roles[p.playerId] === role);
    const [wolf] = byRole('loup');
    const [seer] = byRole('voyante');
    const [witch] = byRole('sorciere');
    const [villager, villager2] = byRole('villageois');
    expect([wolf, seer, witch, villager, villager2].every(Boolean)).toBe(true);

    // Chaque téléphone reçoit son rôle, et seulement le sien.
    for (const p of players) {
      const view = await waitFor(p, 'game:private', (g) => g.gameId === 'loups');
      expect(view.view.me).toMatchObject({ id: p.playerId, roleId: roles[p.playerId] });
      expect(view.view.screen).toBe('role');
    }

    // Une action hors de son rôle est refusée.
    expect(await send(villager, 'game:action', { type: 'LOUPS', data: { targetId: seer.playerId } })).toMatchObject({
      ok: false,
      error: { code: 'WRONG_PHASE' }
    });

    // Nuit 1, étape voyante : la voyante découvre le loup.
    run((s) => s.phase === 'nuit' && s.step === 'voyante');
    expectOk(await send(seer, 'game:action', { type: 'VOYANTE', data: { targetId: wolf.playerId } }));
    const vision = await waitFor(seer, 'game:private', (g) => g.view.action?.result);
    expect(vision.view.action.result).toMatchObject({ id: wolf.playerId, role: 'loup' });

    // Étape des loups : le loup désigne un villageois.
    run((s) => s.phase === 'nuit' && s.step === 'loups');
    expect(await send(seer, 'game:action', { type: 'LOUPS', data: { targetId: villager.playerId } })).toMatchObject({
      ok: false,
      error: { code: 'NOT_ALLOWED' }
    });
    expectOk(await send(wolf, 'game:action', { type: 'LOUPS', data: { targetId: villager.playerId } }));
    await waitFor(wolf, 'game:private', (g) => g.view.action?.myTargetId === villager.playerId);

    // Étape de la sorcière : elle seule apprend qui a été attaqué. Elle ne fait rien.
    run((s) => s.phase === 'nuit' && s.step === 'sorciere');
    const witchView = await waitFor(witch, 'game:private', (g) => g.view.step === 'sorciere');
    expect(witchView.view.action.victim).toEqual({ id: villager.playerId, name: NOMS[players.indexOf(villager)] });

    // Aube : la victime est annoncée, son rôle révélé.
    run((s) => s.phase === 'aube');
    const dawn = await waitFor(tv, 'game:state', (s) => s.view.phase === 'aube');
    expect(dawn.view.announcement.deaths).toEqual([
      { id: villager.playerId, name: NOMS[players.indexOf(villager)], role: 'villageois', cause: 'nuit' }
    ]);

    // La victime devient spectatrice : elle voit tous les rôles mais ne vote plus.
    const spectator = await waitFor(villager, 'game:private', (g) => g.view.screen === 'spectateur');
    expect(Object.fromEntries(spectator.view.roles.map((r) => [r.id, r.roleId]))).toEqual(roles);

    // Débat minuté, puis vote d'élimination par le moteur commun.
    run((s) => s.phase === 'debat');
    await waitFor(tv, 'game:state', (s) => s.view.phase === 'debat' && s.view.deadline === state().timerDeadline);
    run((s) => s.phase === 'vote');
    const voteOpen = await waitFor(tv, 'game:state', (s) => s.view.phase === 'vote');
    expect(voteOpen.view.vote.choices.map((c) => c.id)).not.toContain(villager.playerId);
    expect(await send(villager, 'game:action', { type: 'VOTE', data: { targetId: wolf.playerId } })).toMatchObject({
      ok: false,
      error: { code: 'NOT_ALLOWED' }
    });
    expectOk(await send(seer, 'game:action', { type: 'VOTE', data: { targetId: wolf.playerId } }));
    const partial = await waitFor(tv, 'game:state', (s) => s.view.phase === 'vote' && s.view.vote.voted.length === 1);
    expect(partial.view.vote.voted).toEqual([seer.playerId]); // qui a voté, pas pour qui
    expectOk(await send(witch, 'game:action', { type: 'VOTE', data: { targetId: wolf.playerId } }));
    expectOk(await send(villager2, 'game:action', { type: 'VOTE', data: { targetId: wolf.playerId } }));
    expectOk(await send(wolf, 'game:action', { type: 'VOTE', data: { targetId: seer.playerId } }));

    // Tous les vivants ont voté : verdict immédiat et révélation du rôle de l'éliminé.
    const verdict = await waitFor(tv, 'game:state', (s) => s.view.phase === 'verdict');
    expect(verdict.view.announcement).toMatchObject({ kind: 'verdict', eliminatedId: wolf.playerId });
    expect(verdict.view.announcement.result).toMatchObject({ method: 'majority', reason: 'all_voted' });
    expect(verdict.view.players.find((p) => p.id === wolf.playerId).role).toBe('loup');

    // Fin : victoire des villageois, tous les rôles dévoilés, scores attribués.
    run((s) => s.over);
    const end = await waitFor(tv, 'game:state', (s) => s.view.over === true);
    expect(end.view.winner.camp).toBe('villageois');
    expect(end.view.roles).toEqual(roles);
    const scores = await waitFor(tv, 'scores:update', (s) => s.gameId === 'loups');
    expect(scores.gained[wolf.playerId]).toBe(0);
    expect(scores.gained[seer.playerId]).toBe(3);
    expect(scores.gained[villager.playerId]).toBe(2);
    await settle();

    // --- Bilan sur tout ce qui a circulé ---

    // La télé n'a reçu aucun rôle de joueur vivant avant la fin, ni aucune vue privée.
    expect(events(tv, 'game:private')).toEqual([]);
    for (const { view } of events(tv, 'game:state')) {
      if (view.over) continue;
      expect(view.roles).toBeNull();
      for (const p of view.players) if (p.alive) expect(p.role).toBeNull();
      expect(JSON.stringify(view)).not.toMatch(/ballots|victim|visions|potions|meute/);
    }

    // Chaque vue privée n'est arrivée qu'au téléphone de son joueur.
    for (const p of players) {
      for (const view of privates(p)) expect(view.me.id).toBe(p.playerId);
    }
    // Les votes de la meute et la victime ne sont parvenus qu'aux loups et à la sorcière.
    for (const p of [seer, villager, villager2]) expect(JSON.stringify(privates(p))).not.toMatch(/ballots|"victim"/);
    expect(JSON.stringify(privates(witch))).not.toContain('ballots');

    // Nuit : chaque étape a la même échéance sur tous les téléphones vivants, actifs ou non.
    const nightViews = players.flatMap((p) => privates(p).filter((v) => v.phase === 'nuit' && v.night === 1));
    for (const step of ['cupidon', 'voyante', 'loups', 'sorciere']) {
      const ofStep = nightViews.filter((v) => v.step === step);
      expect(new Set(ofStep.map((v) => v.me.id)).size).toBe(5);
      expect(new Set(ofStep.map((v) => v.deadline)).size).toBe(1);
    }
    // Les étapes se suivent à intervalle fixe (15 s), quelles que soient les actions.
    const deadlines = ['cupidon', 'voyante', 'loups', 'sorciere'].map((step) => nightViews.find((v) => v.step === step).deadline);
    expect(deadlines.slice(1).map((d, i) => d - deadlines[i])).toEqual([15_000, 15_000, 15_000]);
    // Un villageois n'a vu que l'écran neutre pendant la nuit.
    for (const v of privates(villager2).filter((x) => x.phase === 'nuit')) expect(v.screen).toBe('nuit');

    // Retour au menu possible, scores conservés.
    expectOk(await send(host, 'menu:return', {}));
    await waitFor(tv, 'menu:opened');
  });

  it('reprise par jeton en pleine nuit : le joueur retrouve sa vue privée complète', async () => {
    const { code, players } = await setupRoom(t, NOMS);
    const [host] = players;
    expectOk(await send(host, 'menu:select', { gameId: 'loups', settings: REGLAGES }));
    const state = () => t.room(code).game.state;
    t.time.runUntil(() => state().phase === 'nuit' && state().step === 'loups');
    const wolf = players.find((p) => state().roles[p.playerId] === 'loup');
    const fresh = await t.connect();
    expectOk(await send(fresh, 'player:resume', { protocol: 1, code, token: wolf.token }));
    const sync = await waitFor(fresh, 'session:sync');
    expect(sync.gamePrivate.me.roleId).toBe('loup');
    expect(sync.gamePrivate.action.type).toBe('loups');
    expect(sync.gameState.phase).toBe('nuit');
    expect(sync.deadline).toBe(state().timerDeadline);
    expectOk(await send(fresh, 'game:action', { type: 'LOUPS', data: { targetId: sync.gamePrivate.action.targets[0].id } }));
  });

  it('refuse le jeu en dessous de 5 joueurs', async () => {
    const { players } = await setupRoom(t, ['Camille', 'Sacha', 'Noé', 'Inès']);
    expect(await send(players[0], 'menu:select', { gameId: 'loups' })).toMatchObject({
      ok: false,
      error: { code: 'PLAYER_COUNT_MISMATCH' }
    });
  });

  it('12 joueurs : la salle les accepte, le menu filtre les jeux et la partie démarre', async () => {
    const noms = Array.from({ length: 12 }, (_, i) => `Joueur${i + 1}`);
    const { tv, code, players } = await setupRoom(t, noms);
    expect(t.room(code).state.players).toHaveLength(12);

    // Les jeux limités à 6 joueurs sont refusés au menu.
    expect(await send(players[0], 'menu:select', { gameId: 'manoir' })).toMatchObject({ ok: false, error: { code: 'PLAYER_COUNT_MISMATCH' } });
    expect(await send(players[0], 'menu:select', { gameId: 'aventure' })).toMatchObject({ ok: false, error: { code: 'PLAYER_COUNT_MISMATCH' } });

    expectOk(await send(players[0], 'menu:select', { gameId: 'loups', settings: REGLAGES }));
    await waitFor(tv, 'game:state', (s) => s.gameId === 'loups' && s.view.phase === 'prelude');
    const roles = t.room(code).game.state.roles;
    expect(Object.keys(roles)).toHaveLength(12);
    for (const p of players) {
      const view = await waitFor(p, 'game:private', (g) => g.gameId === 'loups');
      expect(view.view.me).toMatchObject({ id: p.playerId, roleId: roles[p.playerId] });
    }
  });
});
