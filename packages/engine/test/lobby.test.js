import { describe, it, expect } from 'vitest';
import { createRoomState, applyAction, RULES } from '../src/index.js';
import { makeGame, startedGame, testAdventure, PHASES } from './helpers.js';

function joinAll(g, n) {
  for (let i = 1; i <= n; i += 1) g.ok('PLAYER_JOIN', { playerId: `p${i}`, name: `Joueur${i}` });
}

describe('salle et joueurs', () => {
  it('crée une salle en lobby, sérialisable en JSON', () => {
    const s = createRoomState({ code: 'KFTR' });
    expect(s.phase).toBe(PHASES.LOBBY);
    expect(JSON.parse(JSON.stringify(s))).toEqual(s);
  });

  it("le premier arrivé est l'hôte", () => {
    const g = makeGame();
    joinAll(g, 2);
    expect(g.player('p1').isHost).toBe(true);
    expect(g.player('p2').isHost).toBe(false);
    expect(g.events('room:state')[0].payload.players).toHaveLength(2);
  });

  it('vérifie le prénom : vide, trop long, déjà pris (casse ignorée)', () => {
    const g = makeGame();
    expect(g.act('PLAYER_JOIN', { playerId: 'p1', name: '   ' }).error.code).toBe('NAME_INVALID');
    expect(g.act('PLAYER_JOIN', { playerId: 'p1', name: 'x'.repeat(17) }).error.code).toBe('NAME_INVALID');
    g.ok('PLAYER_JOIN', { playerId: 'p1', name: 'Camille' });
    expect(g.act('PLAYER_JOIN', { playerId: 'p2', name: 'camille' }).error.code).toBe('NAME_TAKEN');
  });

  it('accepte 6 joueurs au plus', () => {
    const g = makeGame();
    joinAll(g, RULES.MAX_PLAYERS);
    expect(g.act('PLAYER_JOIN', { playerId: 'p7', name: 'Septième' }).error.code).toBe('ROOM_FULL');
  });

  it('exige 2 joueurs pour ouvrir le catalogue, et seul l’hôte peut le faire', () => {
    const g = makeGame();
    joinAll(g, 1);
    expect(g.act('OPEN_ADVENTURES', { playerId: 'p1' }).error.code).toBe('NOT_ENOUGH_PLAYERS');
    joinAll(g, 0);
    g.ok('PLAYER_JOIN', { playerId: 'p2', name: 'Deux' });
    expect(g.act('OPEN_ADVENTURES', { playerId: 'p2' }).error.code).toBe('NOT_HOST');
    g.ok('OPEN_ADVENTURES', { playerId: 'p1' });
    expect(g.state.phase).toBe(PHASES.ADVENTURE_SELECT);
    expect(g.events('adventure:list')[0].payload.adventures[0].id).toBe('test-chalet');
  });

  it("refuse une aventure inconnue ou un nombre de joueurs incompatible", () => {
    const adv = testAdventure();
    adv.players = { min: 3, max: 4 };
    const g = makeGame({ adventures: [adv] });
    joinAll(g, 2);
    g.ok('OPEN_ADVENTURES', { playerId: 'p1' });
    expect(g.act('SELECT_ADVENTURE', { playerId: 'p1', adventureId: 'zzz' }).error.code).toBe('UNKNOWN_ADVENTURE');
    expect(g.act('SELECT_ADVENTURE', { playerId: 'p1', adventureId: 'test-chalet' }).error.code).toBe('PLAYER_COUNT_MISMATCH');
  });

  it('choix des personnages : pris, inconnu, libération, retour arrière', () => {
    const g = makeGame();
    joinAll(g, 2);
    g.ok('OPEN_ADVENTURES', { playerId: 'p1' });
    g.ok('SELECT_ADVENTURE', { playerId: 'p1', adventureId: 'test-chalet' });
    expect(g.state.assignMode).toBe('choice');
    g.ok('CHOOSE_CHARACTER', { playerId: 'p1', characterId: 'a' });
    expect(g.act('CHOOSE_CHARACTER', { playerId: 'p2', characterId: 'a' }).error.code).toBe('CHARACTER_TAKEN');
    expect(g.act('CHOOSE_CHARACTER', { playerId: 'p2', characterId: 'zz' }).error.code).toBe('UNKNOWN_CHARACTER');
    g.ok('CHOOSE_CHARACTER', { playerId: 'p1', characterId: null });
    g.ok('CHOOSE_CHARACTER', { playerId: 'p2', characterId: 'a' });
    expect(g.events('character:state')[0].payload.assignments[0]).toEqual({ characterId: 'a', playerId: 'p2' });
    g.ok('BACK', { playerId: 'p1' });
    expect(g.state.phase).toBe(PHASES.ADVENTURE_SELECT);
    expect(g.player('p2').characterId).toBeNull();
  });

  it('mode hasard : choix refusés, tous les personnages tirés au lancement', () => {
    const g = makeGame();
    joinAll(g, 3);
    g.ok('OPEN_ADVENTURES', { playerId: 'p1' });
    g.ok('SELECT_ADVENTURE', { playerId: 'p1', adventureId: 'test-chalet' });
    g.ok('SET_ASSIGN_MODE', { playerId: 'p1', mode: 'random' });
    expect(g.act('CHOOSE_CHARACTER', { playerId: 'p2', characterId: 'a' }).error.code).toBe('NOT_ALLOWED');
    g.ok('START', { playerId: 'p1' });
    const ids = g.state.players.map((p) => p.characterId);
    expect(new Set(ids).size).toBe(3);
    ids.forEach((id) => expect(['a', 'b', 'c', 'd']).toContain(id));
  });

  it("donne un personnage au hasard à qui n'a pas choisi ; les autres restent à l'histoire", () => {
    const g = startedGame({ players: 2, characters: ['c', null] });
    expect(g.player('p1').characterId).toBe('c');
    expect(g.player('p2').characterId).not.toBeNull();
    expect(Object.keys(g.state.characters)).toEqual(['a', 'b', 'c', 'd']);
    expect(Object.values(g.state.characters).every((c) => c.alive)).toBe(true);
  });

  it('refuse de rejoindre une partie lancée', () => {
    const g = startedGame();
    expect(g.act('PLAYER_JOIN', { playerId: 'p9', name: 'Tard' }).error.code).toBe('GAME_IN_PROGRESS');
    expect(g.act('PLAYER_LEAVE', { playerId: 'p2' }).error.code).toBe('WRONG_PHASE');
  });

  it("transmet l'hôte au départ ou après une longue coupure", () => {
    const g = makeGame();
    joinAll(g, 3);
    g.ok('PLAYER_LEAVE', { playerId: 'p1' });
    expect(g.player('p2').isHost).toBe(true);
    g.ok('PLAYER_CONNECTION', { playerId: 'p2', connected: false });
    g.ok('HOST_TIMEOUT', { playerId: 'p2' });
    expect(g.player('p3').isHost).toBe(true);
    expect(g.player('p2').isHost).toBe(false);
    // Au retour, l'ancien hôte ne reprend pas le rôle.
    g.ok('PLAYER_CONNECTION', { playerId: 'p2', connected: true });
    expect(g.player('p3').isHost).toBe(true);
  });

  it('refuse une action inconnue sans toucher à l’état', () => {
    const s = createRoomState({ code: 'KFTR' });
    const r = applyAction(s, { type: 'HACK', now: 0 }, {});
    expect(r.error.code).toBe('BAD_REQUEST');
    expect(r.state).toBe(s);
    expect(r.messages).toEqual([]);
  });
});
