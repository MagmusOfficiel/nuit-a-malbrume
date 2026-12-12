// Robustesse réseau et salle, commune aux 5 jeux (T-73) : serveur réel, une télé et 5 téléphones
// simulés (socket.io-client), minuteurs simulés. Chaque jeu est décrit par un « pilote » qui sait
// amener la partie à un moment de décision (vote ouvert, ou tour d'un joueur pour le manoir).
//
// Pour chaque jeu :
//  1. reconnexion avec le même jeton (rechargement court, puis veille au-delà du délai de grâce) :
//     même rôle / mot / personnage / cartes, même vote ou action en cours, même phase ;
//  2. un joueur parti définitivement ne bloque pas : vote clos sans lui ou tour passé, avant l'échéance ;
//  3. un joueur qui arrive en cours de partie est refusé (GAME_IN_PROGRESS), message français du téléphone ;
//  4. la même action envoyée deux fois, puis en rafale, ne change l'état qu'une fois ; pas de plantage ;
//  5. l'hôte revient au menu et relance le même jeu, avec la même télé (même socket, même salle).
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { ROOM } from '@malbrume/engine';
import { loadServerCatalog } from '../src/catalog.js';
import { startTestServer, setupRoom, send, waitFor, events, settle, expectOk, relaxMalbrume } from './helpers.js';
import { messageFor } from '../../client-phone/src/messages.js';
import * as tourneeMoteur from '../../games/tournee/moteur.js';

const quiet = { info() {}, warn() {}, error() {} };
// 5 téléphones : contrainte « 6 exacts » levée en mémoire (voir e2e-nombre-joueurs).
const catalog = relaxMalbrume(loadServerCatalog({ logger: quiet }));
const NOMS = ['Camille', 'Sacha', 'Noé', 'Inès', 'Tom'];
const PERSONNAGES = ['camille', 'malo', 'jade', 'sacha', 'nora'];
const BEAUCOUP = 5000;

let t;
beforeEach(async () => {
  t = await startTestServer({ catalog });
});
afterEach(async () => {
  await t.close();
});

/** Attend qu'une condition côté serveur devienne vraie (déconnexion traitée, etc.). */
async function until(predicate, ms = 2000) {
  const end = Date.now() + ms;
  while (!predicate()) {
    if (Date.now() > end) throw new Error('Condition serveur jamais atteinte');
    await new Promise((r) => setTimeout(r, 10));
  }
}

// ---------------------------------------------------------------------------
// Pilotes des 5 jeux
// ---------------------------------------------------------------------------

const gs = (g) => t.room(g.code).game.state;
const others = (g, c) => g.players.filter((p) => p !== c);

/** Pilote commun aux jeux de vote d'un module (Imposteur, Loups, Tournée). */
function moduleVote({ ballots, alive = () => true, vote, sync }) {
  return {
    voters: (g) => g.players.filter((p) => alive(g, p.playerId)),
    decision: (g, pid) => ballots(g)?.[pid] ?? null,
    act: vote,
    closed: (g) => gs(g).phase !== 'vote',
    deadline: (g) => gs(g).timerDeadline,
    syncView: sync,
    running: (g) => t.room(g.code).game?.id !== undefined && !gs(g).over,
    keepsDecisionWhenAway: true
  };
}

const JEUX = [
  {
    id: 'aventure',
    nom: 'Nuit à Malbrume',
    settings: { adventureId: 'nuit-a-malbrume' },
    async start(g) {
      for (const [i, p] of g.players.entries()) expectOk(await send(p, 'character:choose', { characterId: PERSONNAGES[i] }));
      expectOk(await send(g.host, 'game:start', {}));
    },
    async open(g) {
      t.time.runUntil(() => g.room().state.phase === 'vote', BEAUCOUP);
    },
    voters: (g) => g.players,
    actor: (g) => g.players[1],
    absentee: (g) => g.players[4],
    async act(g, c) {
      const { voteId } = g.room().state.vote;
      const open = await waitFor(c, 'vote:open', (v) => v.voteId === voteId);
      const choice = open.choices.find((x) => !x.reserved);
      return send(c, 'vote:cast', { voteId, choiceId: choice.id });
    },
    decision: (g, pid) => g.room().state.vote?.ballots[pid] ?? null,
    truth: (g, pid) => ({
      secret: g.room().state.players.find((p) => p.id === pid).characterId,
      decision: g.room().state.vote?.ballots[pid] ?? null,
      phase: g.room().state.phase
    }),
    syncView: (s) => ({ secret: s.you?.characterId ?? null, decision: s.vote?.yourChoiceId ?? null, phase: s.room.phase }),
    fingerprint: (g) => {
      const s = g.room().state;
      return JSON.stringify({ phase: s.phase, stepId: s.stepId, voteId: s.vote?.voteId, ballots: s.vote?.ballots, menace: s.menace });
    },
    closed: (g) => g.room().state.phase !== 'vote',
    deadline: (g) => g.room().state.timerDeadline,
    finish(g) {
      t.time.runUntil(() => g.room().state.phase === 'ending', BEAUCOUP);
    },
    running: (g) => !['lobby', 'ending'].includes(g.room().state.phase),
    keepsDecisionWhenAway: true
  },
  {
    id: 'imposteur',
    nom: "L'Imposteur",
    settings: { parties: 1, voteSecondes: 180 },
    async start() {},
    async open(g) {
      t.time.runUntil(() => gs(g).phase === 'vote', BEAUCOUP);
    },
    actor: (g) => g.players[1],
    absentee: (g) => g.players[4],
    ...moduleVote({
      ballots: (g) => gs(g).vote?.ballots,
      vote: (g, c) => send(c, 'game:action', { type: 'VOTE', data: { targetId: others(g, c)[0].playerId } }),
      sync: (s) => ({ secret: s.gamePrivate?.secret ?? null, decision: s.gamePrivate?.vote?.myChoiceId ?? null, phase: s.gameState.phase })
    }),
    truth: (g, pid) => {
      const s = gs(g);
      const role = s.roles[pid];
      return {
        secret: role === 'mrwhite' ? { type: 'mrwhite' } : { type: 'mot', mot: role === 'imposteur' ? s.pair.imposteur : s.pair.civil },
        decision: s.vote?.ballots[pid] ?? null,
        phase: s.phase
      };
    },
    fingerprint: (g) => {
      const s = gs(g);
      return JSON.stringify({ phase: s.phase, partie: s.partie, tour: s.tour, ready: s.ready, ballots: s.vote?.ballots, alive: s.alive });
    },
    finish(g) {
      t.time.runUntil(() => gs(g).over, BEAUCOUP);
    }
  },
  {
    id: 'loups',
    nom: 'Les Loups de Malbrume',
    settings: { nuitSecondes: 15, debatSecondes: 30, voteSecondes: 180 },
    async start() {},
    async open(g) {
      t.time.runUntil(() => gs(g).phase === 'vote' || gs(g).over, BEAUCOUP);
      expect(gs(g).over).toBe(false);
    },
    actor: (g) => g.players.find((p) => p !== g.host && gs(g).alive[p.playerId]),
    absentee: (g) => [...g.players].reverse().find((p) => p !== g.host && gs(g).alive[p.playerId]),
    ...moduleVote({
      ballots: (g) => gs(g).dayVote?.ballots,
      alive: (g, pid) => gs(g).alive[pid],
      vote: (g, c) =>
        send(c, 'game:action', { type: 'VOTE', data: { targetId: others(g, c).find((o) => gs(g).alive[o.playerId]).playerId } }),
      sync: (s) => ({ secret: s.gamePrivate?.me?.roleId ?? null, decision: s.gamePrivate?.vote?.myChoiceId ?? null, phase: s.gameState.phase })
    }),
    truth: (g, pid) => ({ secret: gs(g).roles[pid], decision: gs(g).dayVote?.ballots[pid] ?? null, phase: gs(g).phase }),
    fingerprint: (g) => {
      const s = gs(g);
      return JSON.stringify({ phase: s.phase, day: s.day, night: s.night, ballots: s.dayVote?.ballots, alive: s.alive });
    },
    finish(g) {
      t.time.runUntil(() => gs(g).over, BEAUCOUP);
    }
  },
  {
    id: 'tournee',
    nom: 'Tournée générale',
    settings: { cartes: tourneeMoteur.CARTES.max, voteSecondes: tourneeMoteur.VOTE_SECONDES.max },
    async start(g) {
      expectOk(await send(g.host, 'game:action', { type: 'CONFIRMER', data: { majeurs: true } }));
    },
    async open(g) {
      for (let i = 0; i < 300 && gs(g).phase !== 'vote'; i += 1) {
        expect(gs(g).over).toBe(false);
        expectOk(await send(g.host, 'game:action', { type: 'SUIVANTE', data: { numero: gs(g).numero } }));
      }
      expect(gs(g).phase).toBe('vote');
    },
    actor: (g) => g.players[1],
    absentee: (g) => g.players[4],
    ...moduleVote({
      ballots: (g) => gs(g).vote?.ballots,
      vote: (g, c) => send(c, 'game:action', { type: 'REPONSE', data: { choix: gs(g).vote.choices[0].id } }),
      sync: (s) => ({ secret: s.gameState.carte?.id ?? null, decision: s.gamePrivate?.vote?.myChoice ?? null, phase: s.gameState.phase })
    }),
    // Pas de secret dans ce jeu : le joueur doit retrouver la même carte.
    truth: (g, pid) => ({ secret: gs(g).carte?.id ?? null, decision: gs(g).vote?.ballots[pid] ?? null, phase: gs(g).phase }),
    fingerprint: (g) => {
      const s = gs(g);
      return JSON.stringify({ phase: s.phase, numero: s.numero, ballots: s.vote?.ballots, points: s.points });
    },
    async finishAsync(g) {
      expectOk(await send(g.host, 'game:action', { type: 'ARRETER' }));
    }
  },
  {
    id: 'manoir',
    nom: 'Meurtre au manoir',
    settings: { tourSecondes: 300, refutationSecondes: 120 },
    async start() {},
    async open() {},
    // Jeu au tour par tour : la « décision en cours » est le tour du joueur (dé lancé).
    voters: () => [],
    actor: (g) => g.byId(gs(g).tour.joueurId),
    absentee: (g) => g.byId(gs(g).tour.joueurId),
    act: (g, c) => send(c, 'game:action', { type: 'LANCER' }),
    decision: (g, pid) => (gs(g).tour?.joueurId === pid ? gs(g).tour.de : null),
    truth: (g, pid) => {
      const s = gs(g);
      return {
        secret: [...s.mains[pid]].sort(),
        decision: s.tour?.joueurId === pid ? s.tour.de : null,
        phase: `${s.phase}/${s.tour?.etape}`
      };
    },
    syncView: (s) => ({
      secret: (s.gamePrivate?.main ?? []).map((c) => c.id).sort(),
      decision: s.gamePrivate?.monTour ? s.gameState.tour.de : null,
      phase: `${s.gameState.phase}/${s.gameState.tour?.etape}`
    }),
    fingerprint: (g) => {
      const s = gs(g);
      return JSON.stringify({ phase: s.phase, numeroTour: s.numeroTour, tour: s.tour, positions: s.positions });
    },
    closed: (g, ctx) => gs(g).tour.joueurId !== ctx.absentId,
    deadline: (g) => gs(g).timerDeadline,
    async finishAsync(g) {
      const { solution } = gs(g);
      // N'importe quel enquêteur encore connecté peut accuser (l'hôte est peut-être celui qui est parti).
      const accusateur = g.players.find((p) => p.socket.connected);
      expectOk(
        await send(accusateur, 'game:action', {
          type: 'ACCUSER',
          data: { suspectId: solution.suspect, armeId: solution.arme, pieceId: solution.piece }
        })
      );
    },
    running: (g) => t.room(g.code).game?.id === 'manoir' && !gs(g).over,
    keepsDecisionWhenAway: false
  }
];

/** Salle de 5 joueurs, jeu choisi par l'hôte et lancé. */
async function lancer(jeu) {
  const { tv, code, players } = await setupRoom(t, NOMS);
  const g = {
    tv,
    code,
    players,
    host: players[0],
    room: () => t.room(code),
    byId: (id) => players.find((p) => p.playerId === id)
  };
  expectOk(await send(g.host, 'menu:select', { gameId: jeu.id, settings: jeu.settings }));
  await jeu.start(g);
  return g;
}

async function terminer(jeu, g) {
  if (jeu.finishAsync) await jeu.finishAsync(g);
  else jeu.finish(g);
}

/** Coupe le socket d'un téléphone et attend que le serveur l'ait vu. */
async function couper(g, client) {
  client.socket.disconnect();
  await until(() => !g.room().sockets.has(client.playerId));
}

/** Nouveau socket (page rechargée) qui reprend la place avec le jeton. */
async function reprendre(g, client) {
  const fresh = await t.connect();
  const ack = await send(fresh, 'player:resume', { protocol: 1, code: g.code, token: client.token });
  expect(ack).toMatchObject({ ok: true, playerId: client.playerId });
  const sync = await waitFor(fresh, 'session:sync');
  fresh.playerId = client.playerId;
  fresh.token = client.token;
  return { fresh, sync };
}

// ---------------------------------------------------------------------------
// Les 5 critères, pour chaque jeu
// ---------------------------------------------------------------------------

describe.each(JEUX)('Robustesse : $nom', (jeu) => {
  it('reconnexion après un rechargement : même rôle, même vote ou action en cours, même phase', async () => {
    const g = await lancer(jeu);
    await jeu.open(g);
    const actor = jeu.actor(g);
    const pid = actor.playerId;
    const ack = await jeu.act(g, actor);
    expect(ack.ok).toBe(true);
    const before = jeu.truth(g, pid);
    expect(before.decision).not.toBeNull();

    await couper(g, actor);
    t.time.advance(5_000); // rechargement : bien moins que le délai de grâce
    const { sync } = await reprendre(g, actor);
    const after = jeu.truth(g, pid);
    expect(after).toEqual(before);
    expect(jeu.syncView(sync)).toEqual(before);
    expect(g.room().state.players.find((p) => p.id === pid)).toMatchObject({ connected: true, away: false });
    // L'ancien socket ne reçoit plus rien ; la télé n'a jamais reçu de vue privée.
    expect(events(g.tv, 'game:private')).toEqual([]);
  });

  it('reconnexion après une veille plus longue que le délai de grâce : la place, le secret et la phase sont conservés', async () => {
    const g = await lancer(jeu);
    await jeu.open(g);
    const actor = jeu.actor(g);
    const pid = actor.playerId;
    expect((await jeu.act(g, actor)).ok).toBe(true);
    const before = jeu.truth(g, pid);

    await couper(g, actor);
    t.time.advance(ROOM.DISCONNECT_GRACE_MS + 5_000);
    expect(g.room().state.players.find((p) => p.id === pid).away).toBe(true);
    const { sync } = await reprendre(g, actor);
    const view = jeu.syncView(sync);
    expect(view.secret).toEqual(before.secret);
    expect(g.room().state.players.find((p) => p.id === pid)).toMatchObject({ connected: true, away: false });
    if (jeu.keepsDecisionWhenAway) {
      // Le vote reste ouvert (les autres n'ont pas voté) : son bulletin et la phase sont intacts.
      expect(view).toEqual(before);
      expect(jeu.truth(g, pid)).toEqual(before);
    } else {
      // Manoir : son tour a été passé pendant son absence, il retrouve ses cartes et la phase en cours.
      expect(view).toEqual(jeu.truth(g, pid));
    }
  });

  it('un joueur parti définitivement ne bloque pas : vote clos ou tour passé sans lui, avant l’échéance', async () => {
    const g = await lancer(jeu);
    await jeu.open(g);
    const absent = jeu.absentee(g);
    for (const p of jeu.voters(g)) if (p !== absent) expect((await jeu.act(g, p)).ok).toBe(true);
    const deadline = jeu.deadline(g);
    const ctx = { absentId: absent.playerId };
    expect(jeu.closed(g, ctx)).toBe(false);

    await couper(g, absent);
    t.time.runUntil(() => jeu.closed(g, ctx));
    // Clos (ou tour passé) au bout du délai de grâce, bien avant le minuteur de l'étape.
    expect(t.time.now).toBeLessThan(deadline);
    expect(g.room().state.players.find((p) => p.id === absent.playerId)).toMatchObject({ connected: false, away: true });
    // La partie continue jusqu'au bout sans lui.
    await terminer(jeu, g);
    expect(t.manager.currentGame(g.room()).over).toBe(true);
  });

  it('un joueur qui arrive en cours de partie est refusé avec un code clair et un message en français', async () => {
    const g = await lancer(jeu);
    await jeu.open(g);
    const count = g.room().state.players.length;
    const late = await t.connect();
    const ack = await send(late, 'player:join', { protocol: 1, code: g.code, name: 'Retard' });
    expect(ack).toMatchObject({ ok: false, error: { code: 'GAME_IN_PROGRESS' } });
    expect(messageFor(ack.error.code)).toBe('La partie a déjà commencé. Attendez la prochaine !');
    expect(g.room().state.players).toHaveLength(count);
    expect(late.socket.connected).toBe(true);
    // La partie n'a pas bougé et les joueurs en place jouent toujours.
    expect(jeu.running(g)).toBe(true);
  });

  it('la même action envoyée deux fois puis en rafale ne change l’état qu’une fois, sans planter le serveur', async () => {
    const g = await lancer(jeu);
    await jeu.open(g);
    const actor = jeu.actor(g);
    expect((await jeu.act(g, actor)).ok).toBe(true);
    const once = jeu.fingerprint(g);
    const decision = jeu.decision(g, actor.playerId);
    await settle();
    const tvStates = events(g.tv, 'game:state').length;

    // Deuxième envoi identique (double appui, requête renvoyée après une coupure).
    const again = await jeu.act(g, actor);
    expect(typeof again.ok).toBe('boolean');
    expect(jeu.fingerprint(g)).toBe(once);

    // Rafale de 12 envois simultanés.
    const burst = await Promise.all(Array.from({ length: 12 }, () => jeu.act(g, actor)));
    for (const a of burst) expect(typeof a.ok).toBe('boolean');
    expect(jeu.fingerprint(g)).toBe(once);
    expect(jeu.decision(g, actor.playerId)).toEqual(decision);
    await settle();
    // Rien de nouveau n'est parti vers la télé pour des actions sans effet.
    expect(events(g.tv, 'game:state').length).toBe(tvStates);

    // Rafale au-delà de la limite de débit : refus RATE_LIMITED, le serveur répond toujours.
    const flood = await Promise.all(Array.from({ length: 60 }, () => jeu.act(g, actor)));
    expect(flood.some((a) => a.ok === false && a.error.code === 'RATE_LIMITED')).toBe(true);
    expect(jeu.fingerprint(g)).toBe(once);
    const health = await fetch(`${t.url}/health`);
    expect(health.status).toBe(200);
    expect((await send(g.host, 'menu:list', {})).ok).toBe(true);
  });

  it('l’hôte revient au menu puis relance le même jeu, sans redémarrer la télé', async () => {
    const g = await lancer(jeu);
    const tvSocketId = g.tv.socket.id;
    await jeu.open(g);
    await terminer(jeu, g);
    expect(t.manager.currentGame(g.room()).over).toBe(true);
    await settle();
    const scores = { ...g.room().scores };

    // Un autre joueur ne peut pas ramener la salle au menu ; l'hôte, si.
    expect(await send(g.players[1], 'menu:return', {})).toMatchObject({ ok: false, error: { code: 'NOT_HOST' } });
    expectOk(await send(g.host, 'menu:return', {}));
    await waitFor(g.tv, 'menu:opened');
    await waitFor(g.tv, 'room:state', (s) => s.menu === true);
    expect(g.room().scores).toEqual(scores);

    // Relance du même jeu avec les mêmes joueurs : la même télé suit, sans nouvelle salle.
    expectOk(await send(g.host, 'menu:select', { gameId: jeu.id, settings: jeu.settings }));
    await jeu.start(g);
    expect(jeu.running(g)).toBe(true);
    await jeu.open(g);
    expect((await jeu.act(g, jeu.actor(g))).ok).toBe(true);
    await settle();
    expect(events(g.tv, 'game:selected').filter((s) => s.gameId === jeu.id)).toHaveLength(2);
    expect(g.tv.socket.connected).toBe(true);
    expect(g.tv.socket.id).toBe(tvSocketId);
    expect(g.room().tvSocketId).toBe(tvSocketId);
    expect(t.manager.rooms.size).toBe(1);
  });
});

// ---------------------------------------------------------------------------
// Doubles appuis sur les boutons « passer » (corrections T-73)
// ---------------------------------------------------------------------------

describe('Robustesse : doubles appuis sur « carte suivante » et « passer l’étape »', () => {
  it('Tournée générale : « carte suivante » envoyé deux fois ne saute qu’une carte (téléphone et télécommande)', async () => {
    const jeu = JEUX.find((j) => j.id === 'tournee');
    const g = await lancer(jeu);
    // Une carte à vote se termine par son minuteur avant de pouvoir passer à la suivante.
    const avance = async () => {
      if (gs(g).phase === 'vote') t.time.runUntil(() => gs(g).phase !== 'vote');
    };
    await avance();
    const numero = gs(g).numero;
    const [a, b] = await Promise.all([
      send(g.host, 'game:action', { type: 'SUIVANTE', data: { numero } }),
      send(g.host, 'game:action', { type: 'SUIVANTE', data: { numero } })
    ]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect([a, b].find((x) => !x.ok).error.code).toBe('STALE');
    expect(gs(g).numero).toBe(numero + 1);

    await avance();
    const n2 = gs(g).numero;
    const [c, d] = await Promise.all([
      send(g.tv, 'tv:action', { type: 'SUIVANTE', data: { numero: n2 } }),
      send(g.tv, 'tv:action', { type: 'SUIVANTE', data: { numero: n2 } })
    ]);
    expect([c.ok, d.ok].sort()).toEqual([false, true]);
    expect(gs(g).numero).toBe(n2 + 1);
    // Sans numéro (anciens clients), la commande fonctionne comme avant.
    await avance();
    expectOk(await send(g.host, 'game:action', { type: 'SUIVANTE' }));
    expect(gs(g).numero).toBe(n2 + 2);
  });

  it('L’Imposteur : « passer l’étape » envoyé deux fois ne saute qu’une étape', async () => {
    const jeu = JEUX.find((j) => j.id === 'imposteur');
    const g = await lancer(jeu);
    expect(gs(g).phase).toBe('decouverte');
    const [a, b] = await Promise.all([
      send(g.host, 'game:action', { type: 'PASSER', data: { phase: 'decouverte' } }),
      send(g.host, 'game:action', { type: 'PASSER', data: { phase: 'decouverte' } })
    ]);
    expect([a.ok, b.ok].sort()).toEqual([false, true]);
    expect([a, b].find((x) => !x.ok).error.code).toBe('STALE');
    expect(gs(g).phase).toBe('parole');
    // La parole n'a pas été sautée : le vote ne s'ouvre qu'au second appui volontaire.
    expectOk(await send(g.host, 'game:action', { type: 'PASSER', data: { phase: 'parole' } }));
    expect(gs(g).phase).toBe('vote');
  });
});
