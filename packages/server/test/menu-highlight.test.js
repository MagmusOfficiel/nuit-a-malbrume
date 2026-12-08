// menu:highlight : l'hôte parcourt le menu sur son téléphone, la télé met en avant le jeu regardé.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { startTestServer, setupRoom, send, waitFor, expectOk } from './helpers.js';
import sondage from './fixtures/sondage.js';

let t;
beforeEach(async () => {
  t = await startTestServer({ games: [sondage] });
});
afterEach(async () => {
  await t.close();
});

describe('menu:highlight', () => {
  it('relaie le jeu regardé par l’hôte à toute la salle et le garde dans room:state', async () => {
    const { tv, code, players } = await setupRoom(t);
    const [host, other] = players;

    expectOk(await send(host, 'menu:highlight', { gameId: 'sondage' }));
    expect(await waitFor(tv, 'menu:highlight')).toEqual({ gameId: 'sondage' });
    expect(await waitFor(other, 'menu:highlight')).toEqual({ gameId: 'sondage' });
    expect(t.manager.roomState(t.room(code)).menuHighlight).toBe('sondage');

    expectOk(await send(host, 'menu:highlight', { gameId: null }));
    expect(await waitFor(tv, 'menu:highlight', (p) => p.gameId === null)).toEqual({ gameId: null });
  });

  it('refuse un autre joueur que l’hôte et un jeu inconnu', async () => {
    const { players } = await setupRoom(t);
    const [host, other] = players;
    expect(await send(other, 'menu:highlight', { gameId: 'sondage' })).toMatchObject({ ok: false, error: { code: 'NOT_HOST' } });
    expect(await send(host, 'menu:highlight', { gameId: 'inconnu' })).toMatchObject({ ok: false, error: { code: 'UNKNOWN_GAME' } });
  });

  it('efface la mise en avant au lancement d’un jeu', async () => {
    const { tv, code, players } = await setupRoom(t);
    const [host] = players;
    expectOk(await send(host, 'menu:highlight', { gameId: 'sondage' }));
    expectOk(await send(host, 'menu:select', { gameId: 'sondage' }));
    const state = await waitFor(tv, 'room:state', (s) => s.phase === 'game');
    expect(state.menuHighlight).toBeNull();
    expect(t.room(code).menuHighlight).toBeNull();
    expect(await send(host, 'menu:highlight', { gameId: 'sondage' })).toMatchObject({ ok: false, error: { code: 'WRONG_PHASE' } });
  });
});
