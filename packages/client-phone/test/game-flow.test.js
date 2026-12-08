// Le client téléphone (contrôleur + réducteur + écrans) face au VRAI serveur Socket.IO.
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { io } from 'socket.io-client';
import { send, startTestServer } from '../../server/test/helpers.js';
import App from '../src/App.jsx';
import { createController } from '../src/state/controller.js';
import { createSessionStorage } from '../src/state/storage.js';

let t;
let controllers;
let tv;
let code;

beforeEach(async () => {
  t = await startTestServer();
  controllers = [];
  tv = await t.connect();
  code = (await send(tv, 'tv:create', { protocol: 1 })).code;
});

afterEach(async () => {
  controllers.forEach((c) => c.destroy());
  await t.close();
});

function memoryBackend() {
  const data = new Map();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k)
  };
}

function phone({ backend = memoryBackend(), urlCode = null } = {}) {
  const socket = io(t.url, { autoConnect: false, forceNew: true, transports: ['websocket'], reconnectionDelay: 20, reconnectionDelayMax: 40 });
  const controller = createController({ socket, storage: createSessionStorage(backend), urlCode });
  controller.socket = socket;
  controller.backend = backend;
  controllers.push(controller);
  controller.connect();
  return controller;
}

async function until(predicate, label = 'condition') {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > 3000) throw new Error(`Jamais atteint : ${label}`);
    await new Promise((r) => setTimeout(r, 10));
  }
}

const view = (c) => c.getSnapshot();
const game = (c) => view(c).game;
const phase = (c) => game(c).room?.phase;
const html = (c) => renderToStaticMarkup(createElement(App, { controller: c }));
const text = (c) => html(c).replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/\s+/g, ' ');
const serverState = () => t.room(code).state;

/** Fait avancer l'horloge du serveur jusqu'à une phase et attend que les téléphones suivent. */
async function advanceTo(target, phones) {
  t.time.runUntil(() => serverState().phase === target);
  await until(() => phones.every((c) => phase(c) === target), `phase ${target}`);
}

async function join(name, options) {
  const c = phone(options);
  await until(() => view(c).connection === 'online', 'connexion');
  await c.join(code.toLowerCase(), name);
  await until(() => view(c).screen === 'room' && game(c).room, `arrivée de ${name}`);
  return c;
}

/** Deux joueurs, aventure d'exemple, partie lancée : Camille = Inès (hôte), Sacha = Tom. */
async function startGame() {
  const host = await join('Camille');
  const guest = await join('Sacha');
  await host.openAdventures();
  await until(() => game(guest).adventureList, 'liste des aventures');
  expect(text(host)).toContain('Quelle aventure ?');
  expect(text(guest)).toContain('Camille choisit l’aventure');
  await host.selectAdventure('mini-cabane');
  await until(() => game(guest).characters && game(host).characters, 'personnages');
  await host.chooseCharacter('ines');
  await guest.chooseCharacter('tom');
  await until(() => game(guest).characters.assignments.filter((a) => a.playerId).length === 2);
  expect(text(guest)).toContain('Pris par Camille');
  await host.start();
  await until(() => game(host).intro === 'ines' && game(guest).intro === 'tom', 'carte du personnage');
  expect(text(guest)).toContain('Vous êtes');
  host.dismissIntro();
  guest.dismissIntro();
  return { host, guest };
}

describe('client téléphone face au serveur', () => {
  it('refuse un code inconnu et un prénom déjà pris sous le bon champ', async () => {
    await join('Camille');
    const c = phone();
    await until(() => view(c).connection === 'online');
    await c.join('ZZZZ', 'Léa');
    expect(view(c).joinError).toMatchObject({ field: 'code' });
    await c.join(code, 'camille');
    expect(view(c).joinError).toEqual({ field: 'name', text: 'Ce prénom est déjà pris dans la salle.' });
    expect(view(c).screen).toBe('join');
  });

  it('joue une partie complète : vote, pause, énigme, indice, fin, relance', async () => {
    const { host, guest } = await startGame();
    const both = [host, guest];

    // Narration, avec un secret remis à l'un des deux joueurs.
    await until(() => both.some((c) => game(c).secrets.length === 1), 'secret');
    const secretHolder = both.find((c) => game(c).secrets.length === 1);
    expect(text(secretHolder)).toContain('une silhouette entre les arbres');
    secretHolder.markSecretsRead();
    await until(() => both.every((c) => phase(c) === 'narration'));
    expect(text(guest)).toContain('Regardez la télé');
    expect(html(host)).toContain('Commandes de l&#x27;hôte');
    expect(html(guest)).not.toContain('Commandes de l&#x27;hôte');

    // L'hôte passe la narration avec le bon stepId.
    expect((await host.skip()).ok).toBe(true);
    await advanceTo('vote', both);

    // Choix réservé visible du seul personnage concerné.
    await until(() => both.every((c) => game(c).vote));
    expect(text(host)).toContain('Inès soigne la cheville de Tom');
    expect(text(host)).toContain('Seulement pour vous');
    expect(text(guest)).not.toContain('Inès soigne la cheville de Tom');

    // Vote modifiable tant qu'il n'est pas clos.
    const voteId = game(guest).vote.voteId;
    await guest.vote(voteId, 'sortir');
    await guest.vote(voteId, 'barricader');
    expect(game(guest).vote.yourChoiceId).toBe('barricader');
    expect(text(guest)).toContain('Vote enregistré');
    await until(() => game(host).vote.votedPlayerIds.length === 1);
    expect(text(host)).toContain('1 vote sur 2');

    // Pause puis reprise : le minuteur repart avec le temps restant.
    await host.pause();
    await until(() => both.every((c) => phase(c) === 'paused'));
    expect(text(guest)).toContain('Camille reprendra');
    expect(game(guest).pause.remainingMs).toBeGreaterThan(0);
    await host.resumeGame();
    await until(() => both.every((c) => phase(c) === 'vote'));
    expect(game(guest).vote.yourChoiceId).toBe('barricader');

    await host.vote(voteId, 'barricader');
    await until(() => both.every((c) => phase(c) === 'reveal' && game(c).voteResult));
    expect(text(guest)).toContain('Regardez la télé…');

    await advanceTo('puzzle', both);
    await until(() => both.every((c) => game(c).puzzle) && game(host).puzzle.privateClues.length === 1);
    expect(text(host)).toContain('Au dos de la photo');
    expect(text(guest)).not.toContain('Au dos de la photo');

    // Trois erreurs, puis achat de l'indice.
    const puzzleId = game(guest).puzzle.puzzleId;
    for (let i = 0; i < 3; i += 1) {
      const ack = await guest.answer(puzzleId, `000${i}`);
      expect(ack).toMatchObject({ ok: true, correct: false });
      t.time.advance(2100);
    }
    await until(() => both.every((c) => game(c).puzzle.hintAvailable), 'indice disponible');
    expect(game(host).wrong).toMatchObject({ answer: '0002', delta: 10 });
    expect(text(host)).toContain('Acheter l’indice (+15 Menace)');
    const before = game(host).room.menace;
    await host.requestHint(puzzleId);
    await until(() => game(guest).puzzle.hint, 'indice affiché');
    await until(() => game(guest).room.menace === before + 15);

    const ack = await host.answer(puzzleId, '1987');
    expect(ack).toMatchObject({ ok: true, correct: true });
    await until(() => both.every((c) => game(c).puzzleOutcome?.outcome === 'solved'));
    expect(text(guest)).toContain('Bien joué');

    await advanceTo('ending', both);
    await until(() => both.every((c) => game(c).ending));
    expect(text(host)).toContain('Rejouer avec les mêmes joueurs');
    expect(text(guest)).toContain('Camille peut relancer');

    await host.restart();
    await until(() => both.every((c) => phase(c) === 'lobby'));
    expect(game(host).secrets).toEqual([]);
    expect(game(host).ending).toBeNull();
    // Salle persistante GameNight (T-46) : la relance ramène au menu des jeux, scores conservés ;
    // l'hôte choisit le jeu, l'invité attend.
    expect(text(host)).toContain('À quoi on joue ?');
    expect(text(host)).toContain('Scores de la salle');
    expect(text(guest)).toContain('Camille choisit le jeu…');
  });

  it('retrouve sa place après une coupure réseau puis après un rechargement', async () => {
    const { host, guest } = await startGame();
    await advanceTo('vote', [host, guest]);
    await until(() => game(guest).vote);
    await guest.vote(game(guest).vote.voteId, 'sortir');

    // Coupure du transport : Socket.IO se reconnecte, le contrôleur renvoie le jeton.
    const states = [];
    guest.subscribe(() => states.push(view(guest).connection));
    guest.socket.io.engine.close();
    await until(() => view(guest).connection === 'online' && view(guest).justBack, 'retour');
    expect(states).toContain('offline');
    await until(() => serverState().players[1].connected);
    expect(game(guest).vote.yourChoiceId).toBe('sortir');

    // Rechargement de la page : même stockage, nouveau socket. L'ancien onglet s'arrête.
    const reloaded = phone({ backend: guest.backend, urlCode: code });
    await until(() => view(reloaded).screen === 'room' && game(reloaded).vote, 'reprise');
    expect(game(reloaded).playerId).toBe(game(guest).playerId);
    expect(game(reloaded).vote.yourChoiceId).toBe('sortir');
    expect(game(reloaded).vote.localDeadline).toBeGreaterThan(Date.now());
    await until(() => view(guest).screen === 'replaced', 'ancien onglet');
    expect(text(guest)).toContain('ouverte sur un autre onglet');
  });

  it('oublie un jeton périmé et ignore celui d’une autre salle (QR)', async () => {
    const stale = memoryBackend();
    stale.setItem('malbrume.session', JSON.stringify({ code, token: '00000000-0000-4000-8000-000000000000' }));
    const c = phone({ backend: stale });
    await until(() => view(c).screen === 'join', 'retour au formulaire');
    expect(view(c).joinError.text).toContain('place a expiré');
    expect(stale.getItem('malbrume.session')).toBeNull();

    const other = memoryBackend();
    other.setItem('malbrume.session', JSON.stringify({ code: 'ZZZZ', token: '00000000-0000-4000-8000-000000000000' }));
    const d = phone({ backend: other, urlCode: code.toLowerCase() });
    expect(view(d).screen).toBe('join');
    expect(view(d).initialCode).toBe(code);
    expect(text(d)).toContain('Entrer dans la salle');
  });

  it('annonce sa mort au joueur concerné et le passe en spectateur', async () => {
    const { host, guest } = await startGame();
    const both = [host, guest];
    await advanceTo('vote', both);
    await until(() => both.every((c) => game(c).vote));
    const { voteId } = game(host).vote;
    await host.vote(voteId, 'barricader');
    await guest.vote(voteId, 'barricader');
    await advanceTo('puzzle', both);
    // Temps écoulé : un personnage au hasard meurt.
    await advanceTo('death', both);
    await until(() => both.some((c) => game(c).myDeath), 'mort annoncée');
    const dead = both.find((c) => game(c).myDeath);
    dead.markSecretsRead();
    expect(text(dead)).toContain('Vous êtes mort');
    expect(text(dead)).toContain('Une ombre surgit de la fenêtre.');
    dead.dismissDeath();
    expect(text(dead)).toContain('Spectateur');
  });

  it('prévient quand la salle est fermée et efface le jeton', async () => {
    const c = await join('Camille');
    t.server.manager.closeRoom(code, 'expired');
    await until(() => view(c).screen === 'closed', 'salle fermée');
    expect(c.backend.getItem('malbrume.session')).toBeNull();
    expect(text(c)).toContain('La salle est fermée.');
  });
});
