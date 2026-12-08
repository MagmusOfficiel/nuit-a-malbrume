// Tournée générale par Socket.IO : partie complète avec une télé et 3 téléphones, confirmation
// de l'âge obligatoire, carte suivante depuis l'hôte ou depuis la télé (tv:action), votes,
// règles virus, mode Sans alcool sans aucune mention de boire sur le réseau.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { startTestServer, setupRoom, send, waitFor, events, settle, expectOk } from './helpers.js';
import { channels } from '../src/rooms.js';
import { MOTS_BOISSON } from '../../games/tournee/moteur.js';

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

const NOMS = ['Camille', 'Sacha', 'Noé'];

function chaines(value, out = []) {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) value.forEach((v) => chaines(v, out));
  else if (value && typeof value === 'object') Object.values(value).forEach((v) => chaines(v, out));
  return out;
}

/** Dernière vue publique reçue par un client. */
const lastView = (client) => events(client, 'game:state').filter((p) => p.gameId === 'tournee').at(-1)?.view;

/** Joue toute la partie : votes par les téléphones, cartes passées tantôt par l'hôte, tantôt par la télé. */
async function jouerJusquALaFin({ tv, players, code }) {
  const [host] = players;
  const state = () => t.room(code).game.state;
  const vues = [];
  let parTv = 0;
  for (let i = 0; i < 200 && !state().over; i += 1) {
    const s = state();
    if (s.phase === 'vote') {
      for (const [k, p] of players.entries()) {
        if (state().phase !== 'vote') break;
        const choix = s.carte.type === 'vote' ? players[(k + 1) % players.length].playerId : k === 0 ? 'deja' : 'jamais';
        expectOk(await send(p, 'game:action', { type: 'REPONSE', data: { choix } }));
      }
      expect(state().phase).toBe('resultat');
      const v = await waitFor(tv, 'game:state', (x) => x.view.phase === 'resultat' && x.view.numero === s.numero);
      expect(v.view.resultat).not.toBeNull();
      vues.push(v.view);
    } else {
      const numero = s.numero;
      if (i % 2 === 0) {
        expectOk(await send(tv, 'tv:action', { type: 'SUIVANTE' }));
        parTv += 1;
      } else {
        expectOk(await send(host, 'game:action', { type: 'SUIVANTE' }));
      }
      const v = await waitFor(tv, 'game:state', (x) => x.view.numero === numero + 1 || x.view.over);
      vues.push(v.view);
    }
  }
  return { vues, parTv };
}

describe('Tournée générale : partie complète par Socket.IO', () => {
  it('télé + 3 téléphones : accueil bloquant, cartes, votes, virus, fin, scores, retour au menu', async () => {
    const r = await setupRoom(t, NOMS);
    const { tv, code, players } = r;
    const [host, other] = players;
    const state = () => t.room(code).game.state;

    const entry = (await send(host, 'menu:list', {})).games.find((g) => g.id === 'tournee');
    expect(entry).toMatchObject({ name: 'Tournée générale', minPlayers: 2, maxPlayers: 12 });
    expect(entry.settings.map((s) => s.id)).toEqual(['soft', 'delire', 'epice', 'sansAlcool', 'cartes', 'voteSecondes']);

    // Réglages validés par le serveur.
    expect((await send(other, 'menu:select', { gameId: 'tournee' })).error.code).toBe('NOT_HOST');
    expect((await send(host, 'menu:select', { gameId: 'tournee', settings: { cartes: 1000 } })).error.code).toBe('BAD_REQUEST');
    expect((await send(host, 'menu:select', { gameId: 'tournee', settings: { soft: false, delire: false, epice: false } })).ok).toBe(false);
    expectOk(await send(host, 'menu:select', { gameId: 'tournee', settings: { soft: true, delire: true, epice: true, cartes: 12, voteSecondes: 20 } }));

    // Accueil : la télé affiche la confirmation et le rappel ; rien ne se joue avant la confirmation.
    const accueil = await waitFor(tv, 'game:state', (p) => p.gameId === 'tournee' && p.view.phase === 'accueil');
    expect(accueil.view.accueil.confirmationAge).toBe('Tous les joueurs ont plus de 18 ans');
    expect(accueil.view.accueil.rappelModeration).toBe("Jouez avec modération, l'eau compte aussi");
    expect(accueil.view.carte).toBeNull();
    expect((await send(tv, 'tv:action', { type: 'SUIVANTE' })).error.code).toBe('AGE_NOT_CONFIRMED');
    expect((await send(host, 'game:action', { type: 'SUIVANTE' })).error.code).toBe('AGE_NOT_CONFIRMED');
    expect((await send(other, 'game:action', { type: 'REPONSE', data: { choix: 'p1' } })).error.code).toBe('AGE_NOT_CONFIRMED');
    expect((await send(other, 'game:action', { type: 'CONFIRMER', data: { majeurs: true } })).error.code).toBe('NOT_HOST');
    expect((await send(host, 'game:action', { type: 'CONFIRMER', data: {} })).error.code).toBe('BAD_REQUEST');
    expect(state().phase).toBe('accueil');

    // Un téléphone n'utilise pas tv:action ; la télé n'a que les actions déclarées.
    expect((await send(other, 'tv:action', { type: 'SUIVANTE' })).error.code).toBe('NOT_ALLOWED');
    expect((await send(tv, 'tv:action', { type: 'ARRETER' })).error.code).toBe('BAD_REQUEST');

    expectOk(await send(host, 'game:action', { type: 'CONFIRMER', data: { majeurs: true } }));
    const premiere = await waitFor(tv, 'game:state', (p) => p.view.numero === 1);
    expect(premiere.view.carte.texte).not.toMatch(/\{joueur/);
    expect(premiere.view.total).toBe(12);

    // Les votes : échéance absolue envoyée, réponse privée renvoyée au seul votant.
    const { vues, parTv } = await jouerJusquALaFin(r);
    expect(parTv).toBeGreaterThan(0);

    const fin = await waitFor(tv, 'game:state', (p) => p.view.over);
    expect(fin.view.phase).toBe('fin');
    const scores = await waitFor(tv, 'scores:update', (p) => p.gameId === 'tournee');
    expect(Object.keys(scores.gained).sort()).toEqual(['p1', 'p2', 'p3']);

    // 12 cartes, aucune répétée.
    const ids = [...new Map(events(tv, 'game:state').filter((p) => p.view.carte).map((p) => [p.view.carte.numero, p.view.carte.id])).values()];
    expect(ids).toHaveLength(12);
    expect(new Set(ids).size).toBe(12);
    expect(vues.length).toBeGreaterThan(0);

    // Les réponses en cours ne partent qu'au socket de leur joueur (game:private ciblé).
    for (const e of sent.filter((x) => x.event === 'game:private')) {
      expect(e.channel).toBe(channels.player(code, e.payload.view.me.id));
    }

    // Retour au menu.
    expectOk(await send(host, 'menu:return', {}));
    await waitFor(tv, 'room:state', (p) => p.phase === 'lobby' && p.menu === true);
  });

  it('mode Sans alcool : aucune émission du serveur ne parle de boire ; points de l’hôte comptés', async () => {
    const r = await setupRoom(t, NOMS);
    const { tv, code, players } = r;
    const [host] = players;
    expectOk(await send(host, 'menu:select', { gameId: 'tournee', settings: { soft: true, delire: true, epice: true, sansAlcool: true, cartes: 20 } }));
    expectOk(await send(host, 'game:action', { type: 'CONFIRMER', data: { majeurs: true } }));
    expectOk(await send(host, 'game:action', { type: 'POINTS', data: { playerId: 'p2', delta: 1 } }));
    expect((await send(players[1], 'game:action', { type: 'POINTS', data: { playerId: 'p2', delta: 1 } })).error.code).toBe('NOT_HOST');
    await jouerJusquALaFin(r);
    const scores = await waitFor(tv, 'scores:update', (p) => p.gameId === 'tournee');
    expect(scores.gained.p2).toBe(1);

    const textes = sent.filter((e) => e.event === 'game:state' || e.event === 'game:private').flatMap((e) => chaines(e.payload));
    expect(textes.filter((x) => MOTS_BOISSON.test(x) || /gorg[ée]e|\bboi/i.test(x))).toEqual([]);
    expect(t.room(code).game.state.over).toBe(true);
  });

  it('vote clos au minuteur, côté serveur, et reprise d’un téléphone avec l’état complet', async () => {
    const r = await setupRoom(t, NOMS);
    const { tv, code, players } = r;
    const [host] = players;
    expectOk(await send(host, 'menu:select', { gameId: 'tournee', settings: { cartes: 100, voteSecondes: 20 } }));
    expectOk(await send(host, 'game:action', { type: 'CONFIRMER', data: { majeurs: true } }));
    const state = () => t.room(code).game.state;
    // Avance jusqu'à une carte de vote.
    for (let i = 0; i < 100 && state().phase !== 'vote'; i += 1) expectOk(await send(tv, 'tv:action', { type: 'SUIVANTE' }));
    expect(state().phase).toBe('vote');
    const numero = state().numero;
    const view = await waitFor(tv, 'game:state', (p) => p.view.phase === 'vote' && p.view.numero === numero);
    expect(view.view.deadline).toBe(t.time.now + 20000);

    // Reprise : un nouveau socket avec le jeton reçoit tout l'état du jeu.
    const back = await t.connect();
    expectOk(await send(back, 'player:resume', { protocol: 1, code, token: players[1].token }));
    const sync = await waitFor(back, 'session:sync');
    expect(sync.gameState.phase).toBe('vote');
    expect(sync.gamePrivate.vote).toMatchObject({ myChoice: null });

    t.time.advance(20000);
    await settle();
    expect(state().phase).toBe('resultat');
    expect(state().reason).toBe('timeout');
    await waitFor(tv, 'game:state', (p) => p.view.phase === 'resultat' && p.view.numero === numero);
    expect(lastView(tv).resultat).not.toBeNull();
  });
});
