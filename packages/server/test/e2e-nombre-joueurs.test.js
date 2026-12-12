// Nombre de joueurs (T-87) : serveur réel, vrai catalogue (Nuit à Malbrume = 6 joueurs exacts),
// une erreur unique PLAYER_COUNT_MISMATCH avec { actuel, min, max } pour tous les jeux, et des
// métadonnées de carte (id, nom, bornes, durée, visuel) envoyées au menu.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, it, expect, afterEach } from 'vitest';
import { loadServerCatalog } from '../src/catalog.js';
import { startTestServer, setupRoom, send, expectOk } from './helpers.js';

const quiet = { info() {}, warn() {}, error() {} };
const ASSETS = fileURLToPath(new URL('../../../assets/', import.meta.url));
const noms = (n) => Array.from({ length: n }, (_, i) => `Joueur${i + 1}`);

let t;
afterEach(async () => {
  await t?.close();
  t = undefined;
});

async function salle(n) {
  t = await startTestServer({ catalog: loadServerCatalog({ logger: quiet }), manager: { random: () => 0 } });
  return setupRoom(t, noms(n));
}

/** Salle de 6 : Malbrume choisie, prête à lancer (les personnages sont attribués au hasard). */
async function malbrumeChoisie() {
  const room = await salle(6);
  const host = room.players[0];
  expectOk(await send(host, 'menu:select', { gameId: 'aventure' }));
  expectOk(await send(host, 'adventure:select', { adventureId: 'nuit-a-malbrume' }));
  return { ...room, host };
}

describe('Malbrume : 6 joueurs exactement (nombre tiré du JSON)', () => {
  it('devrait accepter game:start quand 6 joueurs sont présents', async () => {
    const { host, code } = await malbrumeChoisie();
    expectOk(await send(host, 'game:start', {}));
    expect(t.room(code).state.players).toHaveLength(6);
  });

  it('devrait refuser game:start à 5 joueurs avec { actuel: 5, min: 6, max: 6 }', async () => {
    const { host, players } = await malbrumeChoisie();
    expectOk(await send(players[5], 'player:leave', {}));
    expect(await send(host, 'game:start', {})).toMatchObject({
      ok: false,
      error: { code: 'PLAYER_COUNT_MISMATCH', details: { actuel: 5, min: 6, max: 6 } }
    });
  });

  it('devrait refuser game:start à 7 joueurs avec { actuel: 7, min: 6, max: 6 }', async () => {
    const { host, code } = await malbrumeChoisie();
    // La salle refuse un 7e joueur après le choix : on l'ajoute dans l'état pour éprouver le garde-fou.
    const state = t.room(code).state;
    state.players.push({ ...state.players[5], id: 'p-extra', isHost: false });
    expect(await send(host, 'game:start', {})).toMatchObject({
      ok: false,
      error: { code: 'PLAYER_COUNT_MISMATCH', details: { actuel: 7, min: 6, max: 6 } }
    });
  });

  it('devrait refuser menu:select à 5 puis à 7 joueurs, avec le même détail', async () => {
    const cinq = await salle(5);
    expect(await send(cinq.players[0], 'menu:select', { gameId: 'aventure' })).toMatchObject({
      ok: false,
      error: { code: 'PLAYER_COUNT_MISMATCH', details: { actuel: 5, min: 6, max: 6 } }
    });
    await t.close();
    const sept = await salle(7);
    expect(await send(sept.players[0], 'menu:select', { gameId: 'aventure' })).toMatchObject({
      ok: false,
      error: { code: 'PLAYER_COUNT_MISMATCH', details: { actuel: 7, min: 6, max: 6 } }
    });
  });

  it('devrait ne pas compter un joueur déconnecté parmi les 6', async () => {
    const { host, players } = await malbrumeChoisie();
    players[5].socket.disconnect();
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(await send(host, 'game:start', {})).toMatchObject({
      ok: false,
      error: { code: 'PLAYER_COUNT_MISMATCH', details: { actuel: 5, min: 6, max: 6 } }
    });
  });
});

const AUTRES_JEUX = [
  { gameId: 'loups', min: 5, max: 12, dedans: 5, dehors: 4, settings: { nuitSecondes: 15, debatSecondes: 30, voteSecondes: 30 } },
  { gameId: 'manoir', min: 3, max: 6, dedans: 3, dehors: 7, settings: { des: 1, tourSecondes: 60, refutationSecondes: 30 } },
  { gameId: 'imposteur', min: 3, max: 15, dedans: 3, dehors: 2, settings: { imposteurs: 1, parties: 1 } },
  { gameId: 'tournee', min: 2, max: 12, dedans: 2, dehors: 13, settings: { cartes: 5 } }
];

describe('Autres jeux : plage min–max inchangée, même erreur hors plage', () => {
  for (const { gameId, min, max, dedans, dehors, settings } of AUTRES_JEUX) {
    it(`devrait lancer ${gameId} à ${dedans} joueurs (plage ${min}–${max})`, async () => {
      const { players } = await salle(dedans);
      expectOk(await send(players[0], 'menu:select', { gameId, settings }));
    });

    it(`devrait refuser ${gameId} à ${dehors} joueurs avec { actuel: ${dehors}, min: ${min}, max: ${max} }`, async () => {
      const { players } = await salle(dehors);
      expect(await send(players[0], 'menu:select', { gameId, settings })).toMatchObject({
        ok: false,
        error: { code: 'PLAYER_COUNT_MISMATCH', details: { actuel: dehors, min, max } }
      });
    });
  }
});

describe('Métadonnées des cartes du menu', () => {
  it('devrait donner à chaque module id, nom, bornes, durée et visuel dans tv:create et menu:list', async () => {
    const { created, players } = await salle(2);
    const liste = await send(players[0], 'menu:list', {});
    for (const games of [created.games, liste.games]) {
      const parId = Object.fromEntries(games.map((g) => [g.id, g]));
      expect(Object.keys(parId).sort()).toEqual(['aventure', 'imposteur', 'loups', 'manoir', 'tournee']);
      for (const g of games) {
        expect(typeof g.name).toBe('string');
        expect(Number.isInteger(g.minPlayers)).toBe(true);
        expect(g.maxPlayers).toBeGreaterThanOrEqual(g.minPlayers);
        expect(g.duration).toMatch(/^\d+(–\d+)? min$/);
        expect(g.image).toMatch(/^images\/[a-z-]+\/menu\.jpg$/);
      }
      expect(parId.aventure).toMatchObject({ minPlayers: 6, maxPlayers: 6, duration: '45–60 min' });
      expect(parId.loups).toMatchObject({ minPlayers: 5, maxPlayers: 12 });
      expect(parId.manoir).toMatchObject({ minPlayers: 3, maxPlayers: 6 });
      expect(parId.imposteur).toMatchObject({ minPlayers: 3, maxPlayers: 15 });
      expect(parId.tournee).toMatchObject({ minPlayers: 2, maxPlayers: 12 });
      // Le visuel existe sur disque (sauf celui de l'aventure, pas encore illustré).
      for (const id of ['loups', 'manoir', 'imposteur', 'tournee']) {
        expect(existsSync(ASSETS + parId[id].image), `${id} : ${parId[id].image}`).toBe(true);
      }
    }
  });
});
