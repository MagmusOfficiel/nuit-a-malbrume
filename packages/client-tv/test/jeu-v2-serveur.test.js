// La télé face au vrai serveur et à l'aventure v2 de référence : contexte, image, annonce,
// objet montré et indice d'énigme arrivent bien dans l'état affiché.
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { io } from 'socket.io-client';
import { createCatalog } from '@malbrume/engine';
import { validateAdventure } from '@malbrume/adventures';
import { expectOk, send, startTestServer, waitFor } from '../../server/test/helpers.js';
import { createTvController } from '../src/game/controller.js';
import { GameScreen } from '../src/game/GameScreen.jsx';

const adventure = JSON.parse(readFileSync(new URL('../../../adventures/test/fixtures/v2-complet.json', import.meta.url), 'utf8'));

let t;
let tv;

afterEach(async () => {
  tv?.destroy();
  await t?.close();
});

async function until(predicate, label) {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > 3000) throw new Error(`Jamais atteint : ${label}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}

const memory = () => {
  const data = new Map();
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: (k) => data.delete(k) };
};

const game = () => tv.getSnapshot().game;
const html = () => renderToStaticMarkup(createElement(GameScreen, { ...tv.getSnapshot(), onCloseRoom() {} }));

describe('télé et serveur : aventure v2', () => {
  it('reçoit et affiche contexte, décor, annonce, objet montré et indice lié', async () => {
    t = await startTestServer({ catalog: createCatalog([adventure], { validate: validateAdventure }) });
    const socket = io(t.url, { autoConnect: false, forceNew: true, transports: ['websocket'] });
    tv = createTvController({ socket, storage: memory(), serverUrl: t.url });
    tv.createRoom();
    await until(() => game().room, 'salle');
    const { code } = game().room;

    const phones = [];
    for (const name of ['Alix', 'Billie']) {
      const phone = await t.connect();
      expectOk(await send(phone, 'player:join', { protocol: 1, code, name }));
      phones.push(phone);
    }
    const [host, other] = phones;
    expectOk(await send(host, 'host:openAdventures', {}));
    expectOk(await send(host, 'adventure:select', { adventureId: adventure.id }));
    expectOk(await send(host, 'character:choose', { characterId: 'ines' }));
    expectOk(await send(other, 'character:choose', { characterId: 'lea' }));
    expectOk(await send(host, 'game:start', {}));
    const state = () => t.room(code).state;

    await until(() => game().scene, 'scène');
    expect(game().scene.image).toBe('images/v2-complet/scenes/arrivee.jpg');
    expect(html()).toContain('src="/images/v2-complet/scenes/arrivee.jpg"');

    t.time.runUntil(() => state().phase === 'vote');
    await until(() => game().vote, 'vote');
    const context = adventure.scenes.salle.context.tv;
    expect(game().vote.context).toBe(context);
    expect(html()).toContain('Des traces de bottes');
    expect(html()).not.toContain('<button');

    const { voteId } = await waitFor(other, 'vote:open');
    expectOk(await send(other, 'action:perform', { voteId, actionId: 'regarder-fenetre' }));
    await until(() => game().announcements.length === 1, 'annonce');
    expect(html()).toContain('Un visage apparaît derrière la vitre.');

    for (const phone of phones) expectOk(await send(phone, 'vote:cast', { voteId, choiceId: 'cave' }));
    t.time.runUntil(() => state().phase === 'puzzle');
    await until(() => game().puzzle, 'énigme');
    const before = game().puzzle.tvClues.length;

    // Léa a reçu la plaque à l'arrivée : la montrer fait apparaître l'indice lié.
    expectOk(await send(other, 'item:show', { itemId: 'plaque' }));
    await until(() => game().puzzle.tvClues.length === before + 1, 'indice lié');
    expect(game().itemShows[0]).toMatchObject({ itemId: 'plaque', image: 'plaque-laiton', byCharacterId: 'lea' });
    const screen = html();
    expect(screen).toContain('Montré par Léa (Billie)');
    expect(screen).toContain('src="/images/v2-complet/items/plaque-laiton.png"');
    expect(screen).toContain('La plaque indique');
    expect(screen).toContain('aria-label="Tom"');
  }, 20_000);
});
