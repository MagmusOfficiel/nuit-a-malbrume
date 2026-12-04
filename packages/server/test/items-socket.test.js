// Objets (v2) de bout en bout : vrai serveur Express + Socket.IO, une télé et deux téléphones
// socket.io-client. Inventaire privé, reconnexion par jeton, examen, « montrer à la télé »,
// héritage à la mort et énigme à indices combinés (docs/architecture.md §15 et §16).
// Joueurs : p1 = Alice (a, hôte, détient le carnet), p2 = Bruno (b).
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createCatalog, PHASES } from '@malbrume/engine';
import { validateAdventure } from '@malbrume/adventures';
import { startTestServer, setupRoom, send, waitFor, settle, events, expectOk } from './helpers.js';
import {
  itemsAdventure,
  CARNET_EXAMINE,
  CLE_EXAMINE,
  CLE_DESCRIPTION,
  CLE_TV_CLUE,
  CARNET_PRIVATE_CLUE,
  CLE_PRIVATE_CLUE,
  ANSWER
} from '../../engine/test/items-fixture.js';

let t;

beforeEach(async () => {
  t = await startTestServer({ catalog: createCatalog([itemsAdventure()], { validate: validateAdventure }) });
});

afterEach(async () => {
  await t.close();
});

/** Partie lancée sur l'aventure de test des objets, vote de la cuisine ouvert. */
async function startedItemsRoom() {
  const r = await setupRoom(t, ['Alice', 'Bruno']);
  const [p1, p2] = r.players;
  expectOk(await send(p1, 'host:openAdventures', {}));
  expectOk(await send(p1, 'adventure:select', { adventureId: 'test-objets' }));
  expectOk(await send(p1, 'character:choose', { characterId: 'a' }));
  expectOk(await send(p2, 'character:choose', { characterId: 'b' }));
  expectOk(await send(p1, 'game:start', {}));
  const open = await waitFor(p1, 'vote:open');
  return { ...r, p1, p2, voteId: open.voteId, room: t.room(r.code) };
}

/** Les deux joueurs votent le même choix, puis le temps simulé avance jusqu'à l'énigme. */
async function goToPuzzle(g, choiceId) {
  expectOk(await send(g.p1, 'vote:cast', { voteId: g.voteId, choiceId }));
  expectOk(await send(g.p2, 'vote:cast', { voteId: g.voteId, choiceId }));
  t.time.runUntil(() => g.room.state.phase === PHASES.PUZZLE);
  return waitFor(g.tv, 'puzzle:open');
}

const received = (client) => JSON.stringify(client.log);

describe('objets par Socket.IO', () => {
  it("l'inventaire n'arrive qu'au détenteur ; un objet trouvé par un choix va à celui qui l'a trouvé", async () => {
    const g = await startedItemsRoom();
    const first = await waitFor(g.p1, 'inventory:update');
    expect(first.items.map((i) => i.id)).toEqual(['carnet']);
    await settle();
    expect(events(g.p2, 'inventory:update')).toEqual([]);
    expect(events(g.tv, 'inventory:update')).toEqual([]);
    expect(received(g.tv)).not.toContain('Carnet du gardien');
    expect(received(g.p2)).not.toContain('Carnet du gardien');

    await goToPuzzle(g, 'fouiller');
    const inv = await waitFor(g.p2, 'inventory:update');
    expect(inv.message).toBe('Tu ramasses une petite clé.');
    expect(inv.items).toEqual([
      { id: 'cle', name: 'Petite clé', description: CLE_DESCRIPTION, image: 'cle-cadenas', examined: false, examineText: null, shown: false }
    ]);
    await settle();
    expect(events(g.p1, 'inventory:update')).toHaveLength(1);
    for (const c of [g.tv, g.p1]) expect(received(c)).not.toContain(CLE_DESCRIPTION);
  });

  it("examiner renvoie description, image et texte au joueur seul ; l'inventaire est restauré à la reconnexion", async () => {
    const g = await startedItemsRoom();
    const ack = await send(g.p1, 'item:examine', { itemId: 'carnet' });
    expect(ack).toEqual({
      ok: true,
      itemId: 'carnet',
      name: 'Carnet du gardien',
      description: 'Un carnet relié de cuir.',
      image: 'carnet',
      examineText: CARNET_EXAMINE
    });
    await settle();
    expect(received(g.tv)).not.toContain(CARNET_EXAMINE);
    expect(received(g.p2)).not.toContain(CARNET_EXAMINE);

    // Refus : objet d'un autre, charge utile invalide.
    expect(await send(g.p2, 'item:examine', { itemId: 'carnet' })).toMatchObject({ ok: false, error: { code: 'NOT_ALLOWED' } });
    expect(await send(g.p2, 'item:examine', { itemId: 42 })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(await send(g.tv, 'item:examine', { itemId: 'carnet' })).toMatchObject({ ok: false, error: { code: 'NOT_ALLOWED' } });

    // Rechargement de la page : nouveau socket, même jeton.
    g.p1.socket.disconnect();
    const back = await t.connect();
    const resumed = await send(back, 'player:resume', { protocol: 1, code: g.code, token: g.p1.token });
    expect(resumed).toMatchObject({ ok: true, playerId: g.p1.playerId });
    const sync = await waitFor(back, 'session:sync');
    expect(sync.inventory).toEqual([
      {
        id: 'carnet',
        name: 'Carnet du gardien',
        description: 'Un carnet relié de cuir.',
        image: 'carnet',
        examined: true,
        examineText: CARNET_EXAMINE,
        shown: false
      }
    ]);
    // L'autre joueur, reconnecté lui aussi, n'a toujours rien.
    g.p2.socket.disconnect();
    const back2 = await t.connect();
    expectOk(await send(back2, 'player:resume', { protocol: 1, code: g.code, token: g.p2.token }));
    expect((await waitFor(back2, 'session:sync')).inventory).toEqual([]);
  });

  it("montrer affiche l'objet sur la télé pour tout le groupe, sans le texte d'examen", async () => {
    const g = await startedItemsRoom();
    expectOk(await send(g.p1, 'item:examine', { itemId: 'carnet' }));
    const ack = await send(g.p1, 'item:show', { itemId: 'carnet' });
    expect(ack).toEqual({ ok: true, itemId: 'carnet' });
    const expected = {
      itemId: 'carnet',
      name: 'Carnet du gardien',
      description: 'Un carnet relié de cuir.',
      image: 'carnet',
      byPlayerId: g.p1.playerId,
      byCharacterId: 'a'
    };
    expect(await waitFor(g.tv, 'item:shown', (p) => p.itemId === 'carnet')).toEqual(expected);
    expect(await waitFor(g.p2, 'item:shown', (p) => p.itemId === 'carnet')).toEqual(expected);
    const mine = await waitFor(g.p1, 'inventory:update', (p) => p.items.some((i) => i.shown));
    expect(mine.items[0]).toMatchObject({ id: 'carnet', shown: true });
    await settle();
    expect(received(g.tv)).not.toContain(CARNET_EXAMINE);
    expect(received(g.p2)).not.toContain(CARNET_EXAMINE);

    // La télé qui se reconnecte retrouve les objets montrés.
    g.tv.socket.disconnect();
    const tv2 = await t.connect();
    expectOk(await send(tv2, 'tv:resume', { protocol: 1, code: g.code, tvToken: g.created.tvToken }));
    const sync = await waitFor(tv2, 'session:sync');
    expect(sync.shownItems.map((i) => i.itemId)).toEqual(['carnet', 'photo']);
    expect(sync.inventory).toBeNull();
    expect(JSON.stringify(sync)).not.toContain(CARNET_EXAMINE);

    // On ne montre pas l'objet d'un autre.
    expect(await send(g.p2, 'item:show', { itemId: 'carnet' })).toMatchObject({ ok: false, error: { code: 'NOT_ALLOWED' } });
  });

  it("à la mort du détenteur, ses objets passent au survivant joué, prévenu en privé", async () => {
    const g = await startedItemsRoom();
    await goToPuzzle(g, 'sacrifier');
    expect(g.room.state.characters.a.alive).toBe(false);
    const inherited = await waitFor(g.p2, 'inventory:update', (p) => p.items.some((i) => i.id === 'carnet'));
    expect(inherited.message).toBe("Tu récupères « Carnet du gardien », qu'avait Alice.");
    const lost = await waitFor(g.p1, 'inventory:update', (p) => p.items.length === 0);
    expect(lost.items).toEqual([]);
    // L'indice privé du carnet part au nouveau détenteur.
    const priv = await waitFor(g.p2, 'puzzle:private');
    expect(priv.privateClues).toEqual([{ text: CARNET_PRIVATE_CLUE, image: null }]);
    await settle();
    expect(events(g.p1, 'puzzle:private')).toEqual([]);
    expect(events(g.tv, 'puzzle:private')).toEqual([]);
    expect(await send(g.p1, 'item:show', { itemId: 'carnet' })).toMatchObject({ ok: false, error: { code: 'NOT_ALLOWED' } });
  });

  it("énigme : l'objet montré révèle son indice, la Menace monte à chaque erreur, l'indice payant après 3 erreurs, la première bonne réponse valide", async () => {
    const g = await startedItemsRoom();
    const open = await goToPuzzle(g, 'fouiller');
    const puzzleId = open.puzzleId;
    expect(open.tvClues.map((c) => c.text)).not.toContain(CLE_TV_CLUE);
    expect(open.tvClues.find((c) => c.about === 'a')).toMatchObject({ text: 'Alice a connu le gardien.' });
    // Indices privés combinés : chacun reçoit le sien, la télé aucun.
    expect((await waitFor(g.p1, 'puzzle:private')).privateClues).toEqual([{ text: CARNET_PRIVATE_CLUE, image: null }]);
    expect((await waitFor(g.p2, 'puzzle:private')).privateClues).toEqual([{ text: CLE_PRIVATE_CLUE, image: null }]);
    await settle();
    expect(events(g.tv, 'puzzle:private')).toEqual([]);
    expect(received(g.tv)).not.toContain(CLE_PRIVATE_CLUE);
    expect(received(g.p1)).not.toContain(CLE_PRIVATE_CLUE);
    expect(received(g.p2)).not.toContain(CARNET_PRIVATE_CLUE);
    expect(received(g.tv)).not.toContain(CLE_EXAMINE);

    // Bruno montre la clé : l'indice lié apparaît sur la télé.
    expectOk(await send(g.p2, 'item:show', { itemId: 'cle' }));
    const clue = await waitFor(g.tv, 'puzzle:clue');
    expect(clue).toEqual({ puzzleId, clue: { text: CLE_TV_CLUE, image: null, item: 'cle', about: null } });
    expect(t.manager.sync(g.room, { role: 'tv' }).puzzle.tvClues.map((c) => c.text)).toContain(CLE_TV_CLUE);

    // Trois erreurs, depuis deux téléphones différents.
    const menace0 = g.room.state.menace;
    const wrongs = [g.p1, g.p2, g.p1];
    for (let i = 0; i < wrongs.length; i += 1) {
      if (i === 2) t.time.advance(2000); // délai entre deux réponses d'un même joueur
      expect(await send(wrongs[i], 'puzzle:answer', { puzzleId, answer: '7891' })).toEqual({ ok: true, correct: false });
      const wrong = await waitFor(g.tv, 'puzzle:wrong', (p) => p.errors === i + 1);
      expect(wrong.playerId).toBe(wrongs[i].playerId);
      await waitFor(g.tv, 'menace:update', (p) => p.menace === menace0 + 10 * (i + 1) && p.reason === 'wrong_answer');
    }
    expect(await waitFor(g.tv, 'puzzle:hintAvailable')).toEqual({ puzzleId, menaceCost: 20 });
    expectOk(await send(g.p2, 'puzzle:requestHint', { puzzleId }));
    expect(await waitFor(g.tv, 'puzzle:hint')).toMatchObject({ text: 'Retournez le nombre de la clé.', requestedBy: g.p2.playerId });
    await waitFor(g.tv, 'menace:update', (p) => p.reason === 'hint' && p.menace === menace0 + 50);

    // La bonne réponse, tapée sur le téléphone de Bruno, valide l'énigme pour tous.
    t.time.advance(2000);
    expect(await send(g.p2, 'puzzle:answer', { puzzleId, answer: ANSWER })).toEqual({ ok: true, correct: true });
    expect(await waitFor(g.tv, 'puzzle:closed')).toEqual({ puzzleId, outcome: 'solved', solverPlayerId: g.p2.playerId });
    expect(await waitFor(g.p1, 'puzzle:closed')).toMatchObject({ outcome: 'solved' });
    const late = await send(g.p1, 'puzzle:answer', { puzzleId, answer: ANSWER });
    expect(late).toMatchObject({ ok: false });
    // La réponse n'a jamais été envoyée par le serveur avant d'être trouvée.
    const beforeSolve = g.tv.log.slice(0, g.tv.log.findIndex((e) => e.event === 'puzzle:closed'));
    expect(JSON.stringify(beforeSolve)).not.toContain(ANSWER);
  });
});
