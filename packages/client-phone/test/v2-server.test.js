// Commandes v2 du téléphone face au VRAI serveur : action personnelle, inventaire, son de l'hôte.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { io } from 'socket.io-client';
import { createCatalog } from '@malbrume/engine';
import { validateAdventure } from '@malbrume/adventures';
import { send, startTestServer } from '../../server/test/helpers.js';
import { actionsAdventure } from '../../engine/test/actions-fixture.js';
import { createController } from '../src/state/controller.js';
import { createSessionStorage } from '../src/state/storage.js';

let t;
let controllers;
let code;

beforeEach(async () => {
  t = await startTestServer({ catalog: createCatalog([actionsAdventure()], { validate: validateAdventure }) });
  controllers = [];
  const tv = await t.connect();
  code = (await send(tv, 'tv:create', { protocol: 1 })).code;
});

afterEach(async () => {
  controllers.forEach((c) => c.destroy());
  await t.close();
});

async function until(predicate, label = 'condition') {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > 3000) throw new Error(`Jamais atteint : ${label}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

const game = (c) => c.getSnapshot().game;

async function join(name) {
  const data = new Map();
  const backend = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)), removeItem: (k) => data.delete(k) };
  const socket = io(t.url, { autoConnect: false, forceNew: true, transports: ['websocket'] });
  const controller = createController({ socket, storage: createSessionStorage(backend) });
  controllers.push(controller);
  controller.connect();
  await until(() => controller.getSnapshot().connection === 'online', 'connexion');
  await controller.join(code, name);
  await until(() => game(controller).room, `arrivée de ${name}`);
  return controller;
}

describe('commandes v2 face au serveur', () => {
  it('reçoit l’inventaire, agit, examine, montre et règle le son', async () => {
    const host = await join('Alice');
    const guest = await join('Bruno');
    expect(await host.openAdventures()).toMatchObject({ ok: true });
    expect(await host.selectAdventure('test-actions')).toMatchObject({ ok: true });
    expect(await host.chooseCharacter('a')).toMatchObject({ ok: true });
    expect(await guest.chooseCharacter('b')).toMatchObject({ ok: true });
    expect(await host.start()).toMatchObject({ ok: true });

    // La lampe de Bruno arrive au lancement, et à lui seul.
    await until(() => game(guest).vote, 'vote');
    await until(() => game(guest).inventory.length === 1, 'inventaire');
    expect(game(host).inventory).toEqual([]);
    expect(game(guest).vote.personalActions.map((a) => a.id)).toContain('eclairer');

    const { voteId } = game(guest).vote;
    expect(await guest.performAction(voteId, 'eclairer')).toMatchObject({ ok: true, announce: 'private' });
    await until(() => game(guest).actionResults.length === 1, 'résultat');
    expect(game(guest).actionResults[0].text).toBe('Le couloir est vide.');
    expect(game(guest).vote.yourActionId).toBe('eclairer');
    expect(game(host).actionResults).toEqual([]);

    expect(await guest.examine('lampe')).toMatchObject({ ok: true });
    expect(game(guest).inventory[0].examined).toBe(true);
    expect(await guest.showItem('lampe')).toMatchObject({ ok: true });
    expect(game(guest).inventory[0].shown).toBe(true);

    expect((await guest.setAudio({ muted: true })).error.code).toBe('NOT_HOST');
    expect(await host.setAudio({ volume: 40 })).toMatchObject({ ok: true, volume: 40 });
    await until(() => game(guest).audio.volume === 40 && game(host).audio.volume === 40, 'son');
  });
});
