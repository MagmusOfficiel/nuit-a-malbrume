// Actions personnelles (v2) de bout en bout : vrai serveur Express + Socket.IO, une télé et deux
// téléphones socket.io-client. Vérifie l'envoi ciblé, le non-blocage du vote, l'expiration,
// les deux modes d'annonce et l'absence de fuite vers la télé et les autres téléphones.
// Joueurs : p1 = Alice (a, hôte), p2 = Bruno (b, détient la lampe). Chloé (c) n'a pas de joueur.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { createCatalog, PHASES } from '@malbrume/engine';
import { validateAdventure } from '@malbrume/adventures';
import { startTestServer, setupRoom, send, waitFor, settle, events, expectOk } from './helpers.js';
import { actionsAdventure } from '../../engine/test/actions-fixture.js';

const PRIVATE_RESULT = 'Le couloir est vide.';
const TV_RESULT = 'Une main traverse la vitre.';

let t;

beforeEach(async () => {
  t = await startTestServer({ catalog: createCatalog([actionsAdventure()], { validate: validateAdventure }) });
});

afterEach(async () => {
  await t.close();
});

/** Partie lancée sur l'aventure de test, vote du salon ouvert. */
async function startedActionsRoom() {
  const r = await setupRoom(t, ['Alice', 'Bruno']);
  const [p1, p2] = r.players;
  expectOk(await send(p1, 'host:openAdventures', {}));
  expectOk(await send(p1, 'adventure:select', { adventureId: 'test-actions' }));
  expectOk(await send(p1, 'character:choose', { characterId: 'a' }));
  expectOk(await send(p2, 'character:choose', { characterId: 'b' }));
  expectOk(await send(p1, 'game:start', {}));
  const open1 = await waitFor(p1, 'vote:open');
  const open2 = await waitFor(p2, 'vote:open');
  const openTv = await waitFor(r.tv, 'vote:open');
  return { ...r, p1, p2, open1, open2, openTv, voteId: open1.voteId, room: t.room(r.code) };
}

/** Tout ce qu'un client a reçu, sérialisé (pour chercher une fuite). */
const received = (client) => JSON.stringify(client.log);

describe('actions personnelles par Socket.IO', () => {
  it("(a) une action réservée n'arrive qu'au socket du joueur de ce personnage", async () => {
    const { tv, p1, p2, open1, open2, openTv } = await startedActionsRoom();
    expect(open1.personalActions.map((a) => a.id)).toEqual(['fouiller', 'fenetre']);
    expect(open2.personalActions.map((a) => a.id)).toEqual(['fouiller', 'affronter', 'eclairer']);
    expect(open1.personalActions[1]).toEqual({
      id: 'fenetre',
      label: 'Je regarde par la fenêtre',
      risk: 'eleve',
      riskHint: 'Quelqu’un regarde peut-être aussi.'
    });
    // Chaque téléphone ne reçoit qu'un seul vote:open, le sien.
    expect(events(p1, 'vote:open')).toHaveLength(1);
    expect(events(p2, 'vote:open')).toHaveLength(1);
    // La télé ne connaît ni la liste ni le nombre des actions.
    expect(openTv.personalActions).toBeUndefined();
    await settle();
    for (const word of ['fenetre', 'fenêtre', 'affronter', 'eclairer', 'riskHint']) expect(received(tv)).not.toContain(word);
    expect(received(p2)).not.toContain('fenetre');
    expect(received(p1)).not.toContain('affronter');
    // Le personnage sans joueur (Chloé) : son action n'est envoyée à personne.
    for (const c of [tv, p1, p2]) expect(received(c)).not.toContain('sortir');
    // Un joueur ne peut pas jouer l'action réservée à un autre.
    const refused = await send(p1, 'action:perform', { voteId: open1.voteId, actionId: 'affronter' });
    expect(refused).toMatchObject({ ok: false, error: { code: 'NOT_ALLOWED' } });
  });

  it('(b) le vote se clôt dès que tous les vivants ont voté, avec des actions encore en attente', async () => {
    const { tv, p1, p2, voteId, room } = await startedActionsRoom();
    // Aucune action jouée : p1 et p2 ont chacun des offres en attente.
    expectOk(await send(p1, 'vote:cast', { voteId, choiceId: 'rester' }));
    expect(room.state.phase).toBe(PHASES.VOTE);
    expectOk(await send(p2, 'vote:cast', { voteId, choiceId: 'rester' }));
    const closed = await waitFor(tv, 'vote:closed');
    expect(closed).toEqual({ voteId, reason: 'all_voted' });
    expect(room.state.phase).toBe(PHASES.REVEAL);
    // La clôture n'a pas attendu le minuteur de 60 s : le temps simulé n'a pas bougé.
    expect(room.state.vote.actions).toEqual({});
  });

  it("(c) une action non jouée expire proprement : le joueur est prévenu, rien ne reste en suspens", async () => {
    const { tv, p1, p2, voteId, room } = await startedActionsRoom();
    // p1 agit, p2 non.
    expectOk(await send(p1, 'action:perform', { voteId, actionId: 'fenetre' }));
    expectOk(await send(p1, 'vote:cast', { voteId, choiceId: 'fuir' }));
    expectOk(await send(p2, 'vote:cast', { voteId, choiceId: 'fuir' }));

    const expired = await waitFor(p2, 'action:expired');
    expect(expired).toEqual({ voteId, actionIds: ['fouiller', 'affronter', 'eclairer'] });
    await settle();
    expect(events(p1, 'action:expired')).toEqual([]);
    expect(events(tv, 'action:expired')).toEqual([]);

    // Trop tard : l'action est refusée.
    const late = await send(p2, 'action:perform', { voteId, actionId: 'eclairer' });
    expect(late).toMatchObject({ ok: false, error: { code: 'STALE' } });

    // Changement de scène : plus de vote, plus de mort différée, plus d'offre.
    t.time.runUntil(() => room.state.phase === PHASES.NARRATION);
    await waitFor(tv, 'narration:line', (l) => l.text === 'La nuit continue.');
    expect(room.state.sceneId).toBe('suite');
    expect(room.state.vote).toBeNull();
    expect(room.state.characters.a.alive).toBe(true);
    expect(room.state.characters.b.alive).toBe(true);
    const sync = t.manager.sync(room, { role: 'player', playerId: p2.playerId });
    expect(sync.vote).toBeNull();
    expect(sync.actionResults).toEqual([]);
    const again = await send(p2, 'action:perform', { voteId, actionId: 'eclairer' });
    expect(again).toMatchObject({ ok: false, error: { code: 'STALE' } });
  });

  it('(d) avec announce: tv, la télé reçoit le résultat', async () => {
    const { tv, p1, p2, voteId, room } = await startedActionsRoom();
    const ack = await send(p1, 'action:perform', { voteId, actionId: 'fenetre' });
    expect(ack).toMatchObject({ ok: true, announce: 'tv' });

    const announce = await waitFor(tv, 'action:announce');
    expect(announce).toMatchObject({ voteId, characterId: 'a', name: 'Alice', text: TV_RESULT });
    const result = await waitFor(p1, 'action:result');
    expect(result).toMatchObject({ voteId, actionId: 'fenetre', text: TV_RESULT, announce: 'tv' });
    // La blessure est publique : room:state la porte pour tous.
    const state = await waitFor(tv, 'room:state', (s) => s.players.some((p) => p.wounded));
    expect(state.players.find((p) => p.id === p1.playerId).wounded).toBe(true);
    expect(room.state.characters.a.wounded).toBe(true);
    await settle();
    // L'annonce va à la télé, pas aux autres téléphones ; le résultat privé reste à l'acteur.
    expect(events(p2, 'action:announce')).toEqual([]);
    expect(events(p2, 'action:result')).toEqual([]);
    expect(events(tv, 'action:result')).toEqual([]);
    // Le vote reste ouvert.
    expect(room.state.phase).toBe(PHASES.VOTE);
    // La télé qui se reconnecte retrouve l'annonce.
    const tvSync = t.manager.sync(room, { role: 'tv' });
    expect(tvSync.actionAnnouncements.map((a) => a.text)).toEqual([TV_RESULT]);
  });

  it("(e) sans announce: tv, le résultat n'arrive qu'au salon privé du joueur", async () => {
    const { tv, p1, p2, voteId, room } = await startedActionsRoom();
    const ack = await send(p2, 'action:perform', { voteId, actionId: 'eclairer' });
    expect(ack).toMatchObject({ ok: true, announce: 'private' });

    const result = await waitFor(p2, 'action:result');
    expect(result).toMatchObject({ voteId, actionId: 'eclairer', text: PRIVATE_RESULT, announce: 'private' });
    await settle();
    // Ni la télé ni l'autre téléphone ne reçoivent l'action ou son résultat.
    for (const other of [tv, p1]) {
      expect(events(other, 'action:result')).toEqual([]);
      expect(events(other, 'action:announce')).toEqual([]);
      expect(received(other)).not.toContain(PRIVATE_RESULT);
      expect(received(other)).not.toContain('eclairer');
    }
    // Le résultat survit à une reconnexion du joueur (session:sync), jamais côté télé.
    const phone = await t.connect();
    expectOk(await send(phone, 'player:resume', { protocol: 1, code: room.code, token: p2.token }));
    const sync = await waitFor(phone, 'session:sync');
    expect(sync.actionResults.map((r) => r.text)).toEqual([PRIVATE_RESULT]);
    expect(sync.vote.yourActionId).toBe('eclairer');
    expect(JSON.stringify(t.manager.sync(room, { role: 'tv' }))).not.toContain(PRIVATE_RESULT);
    // Une deuxième action pendant le même vote est refusée.
    const twice = await send(phone, 'action:perform', { voteId, actionId: 'fouiller' });
    expect(twice).toMatchObject({ ok: false, error: { code: 'ALREADY_DONE' } });
  });

  it('valide la charge utile de action:perform', async () => {
    const { p1, voteId } = await startedActionsRoom();
    expect(await send(p1, 'action:perform', { voteId })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(await send(p1, 'action:perform', { voteId, actionId: 'x'.repeat(65) })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(await send(p1, 'action:perform', 'fenetre')).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
  });

  it("la télé ne peut pas jouer d'action personnelle", async () => {
    const { tv, voteId } = await startedActionsRoom();
    expect(await send(tv, 'action:perform', { voteId, actionId: 'fouiller' })).toMatchObject({ ok: false, error: { code: 'NOT_ALLOWED' } });
  });
});
