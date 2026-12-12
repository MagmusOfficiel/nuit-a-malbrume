// Tests d'intégration multi-clients sur la vraie aventure « Nuit à Malbrume » :
// serveur réel, une télé et 2 à 6 téléphones simulés avec socket.io-client.
// Les minuteurs du jeu sont simulés (FakeTime) : aucune attente réelle.
//
// Les téléphones se comportent comme de vrais clients : ils votent à partir du
// `vote:open` reçu et répondent aux énigmes avec le `puzzleId` reçu.
import { describe, it, expect, afterEach } from 'vitest';
import { loadServerCatalog } from '../src/catalog.js';
import { startTestServer, send, waitFor, events, setupRoom, expectOk, relaxMalbrume } from './helpers.js';

const quiet = { info() {}, warn() {}, error() {} };
// Parcours à 2–6 joueurs : contrainte « 6 exacts » levée en mémoire (voir e2e-nombre-joueurs).
const catalog = relaxMalbrume(loadServerCatalog({ logger: quiet }));
const ADVENTURE = catalog.get('nuit-a-malbrume');

const NAMES = ['Alix', 'Billie', 'Charlie', 'Dominique', 'Eden', 'Fanny'];
const SIX = ['camille', 'malo', 'jade', 'sacha', 'nora', 'theo'];

// Les conversations du tronc commun sont sur tous les chemins (s16b_souffle suit les soins).
const TRONC = {
  s03d_retour: 'prendre_au_serieux',
  s07b_photos: 'examiner_portraits',
  s10b_theories: 'homme_du_pays',
  s13b_retour: 'fouiller_chalet',
  s14c_veille: 'promesse_revenir',
  s16b_souffle: 'ecouter_dehors'
};

// Chemin sans aucun mort jusqu'à « L'aube, tous ensemble » (6 joueurs).
const PLAN_SIX = {
  votes: {
    ...TRONC,
    s02_soiree: 'aller_cabanon',
    s03b_veillee: 'legende',
    s05_porte: 'barricader',
    s06_noir: 'serrer_les_rangs',
    s08_choix_piste: 'grenier',
    s11_dehors: 'remise',
    s14_guet: 'tours_de_garde',
    s16_blessure: 'recoudre',
    s17_plan: 'tenir',
    s22_siege: 'souvenirs',
    s22b_heures: 'eteindre',
    s23_escalier: 'retenir'
  },
  scenes: ['s07_compteur', 's10_radio', 's11b_barques']
};

// Fuite en 4x4 jusqu'à « La route de brume » (2 joueurs : Nora et Théo).
const PLAN_TWO = {
  votes: {
    ...TRONC,
    s02_soiree: 'rester_au_chaud',
    s03b_veillee: 'musique',
    s05_porte: 'se_taire',
    s06_noir: 'serrer_les_rangs',
    s08_choix_piste: 'garage',
    s11_dehors: 'lisiere',
    s14_guet: 'dormir',
    s16_blessure: 'garrot',
    s17_plan: 'voiture',
    s20_voiture: 'foncer',
    s20b_route: 'tout_raconter',
    s20d_barriere: 'defoncer'
  },
  scenes: ['s07_compteur', 's13_cles', 's11d_cache']
};

let t;
afterEach(async () => {
  await t?.close();
  t = undefined;
});

// ---------------------------------------------------------------------------
// Pilotage d'une partie
// ---------------------------------------------------------------------------

const last = (client, event) => events(client, event).at(-1);

/**
 * Vote ou énigme affiché par un client, comme le ferait un vrai téléphone : dernier
 * `<kind>:open` reçu, ou bloc de `session:sync` après une reconnexion.
 */
function current(client, kind) {
  for (let i = client.log.length - 1; i >= 0; i -= 1) {
    const { event, payload } = client.log[i];
    if (event === `${kind}:open`) return payload;
    if (event === 'session:sync' && payload[kind]) return payload[kind];
  }
  return undefined;
}

/** Salle Malbrume avec une télé et un téléphone par personnage ; le premier est l'hôte. */
async function openGame(characters, { start = true } = {}) {
  // random = 0 : tirages reproductibles (mêmes chemins que les tests du moteur).
  t = await startTestServer({ catalog, manager: { random: () => 0 } });
  // Barrière de test : le serveur accuse réception après tout ce qu'il a déjà émis à ce socket.
  t.server.io.on('connection', (socket) => socket.on('test:barrier', (ack) => ack()));

  const { tv, code, created, players: phones } = await setupRoom(t, NAMES.slice(0, characters.length));
  const game = {
    tv,
    code,
    created,
    phones,
    host: phones[0],
    phoneOf: (characterId) => phones[characters.indexOf(characterId)],
    get state() {
      return t.room(code).state;
    },
    /** Attend que tous les clients connectés aient reçu les messages en vol. */
    async flush() {
      await Promise.all(
        [tv, ...phones].filter((c) => c.socket.connected).map((c) => c.socket.timeout(2000).emitWithAck('test:barrier'))
      );
    },
    /** Fait avancer les minuteurs jusqu'à l'une des phases demandées. */
    async advanceTo(...phases) {
      t.time.runUntil(() => phases.includes(t.room(code).state.phase));
      await game.flush();
    },
    /** Avance jusqu'au vote de la scène voulue en suivant le plan. */
    async reach(sceneId, plan = PLAN_SIX) {
      await playUntil(game, plan, sceneId);
    },
    /** Coupe un téléphone et attend que le serveur l'ait constaté. */
    async disconnect(phone) {
      phone.socket.disconnect();
      await waitFor(tv, 'room:state', (s) => s.players.some((p) => p.id === phone.playerId && !p.connected));
    },
    /** Rouvre la page d'un téléphone : nouveau socket, reprise par le jeton. */
    async resume(phone) {
      const back = await t.connect();
      back.playerId = phone.playerId;
      back.token = phone.token;
      expectOk(await send(back, 'player:resume', { protocol: 1, code, token: phone.token }));
      phones[phones.indexOf(phone)] = back;
      if (game.host === phone) game.host = back;
      await game.flush();
      return back;
    }
  };

  expectOk(await send(game.host, 'host:openAdventures', {}));
  expectOk(await send(game.host, 'adventure:select', { adventureId: ADVENTURE.id }));
  for (const [i, characterId] of characters.entries()) {
    expectOk(await send(phones[i], 'character:choose', { characterId }));
  }
  if (start) expectOk(await send(game.host, 'game:start', {}));
  await game.flush();
  return game;
}

/** Les téléphones qui peuvent voter choisissent `choiceId`, l'un après l'autre. */
async function everyoneVotes(game, choiceId) {
  const { voteId } = last(game.tv, 'vote:open');
  const voters = game.phones.filter((p) => current(p, 'vote').canVote);
  expect(voters.length).toBeGreaterThan(0);
  for (const phone of voters) {
    expect(current(phone, 'vote').voteId).toBe(voteId);
    expect(current(phone, 'vote').choices.map((c) => c.id)).toContain(choiceId);
    expect(game.state.phase).toBe('vote'); // pas de clôture avant le dernier votant
    expectOk(await send(phone, 'vote:cast', { voteId, choiceId }));
  }
  await game.flush();
}

async function solvePuzzle(game, phone = game.phones.at(-1)) {
  const { sceneId } = last(game.tv, 'scene:state');
  const { puzzleId } = current(phone, 'puzzle');
  const answer = ADVENTURE.scenes[sceneId].puzzle.answers[0];
  expect(await send(phone, 'puzzle:answer', { puzzleId, answer })).toEqual({ ok: true, correct: true });
  await game.flush();
}

/**
 * Joue le plan jusqu'à la fin, ou jusqu'à l'ouverture du vote / de l'énigme de `stopAt`.
 * Renvoie la liste des scènes à vote ou à énigme résolues.
 */
async function playUntil(game, plan, stopAt = null) {
  const played = [];
  for (let step = 0; step < 40; step += 1) {
    await game.advanceTo('vote', 'puzzle', 'ending');
    if (game.state.phase === 'ending') {
      if (stopAt) throw new Error(`Scène ${stopAt} jamais atteinte`);
      return played;
    }
    const { sceneId } = last(game.tv, 'scene:state');
    if (sceneId === stopAt) return played;
    played.push(sceneId);
    if (game.state.phase === 'vote') {
      const want = plan.votes[sceneId];
      if (!want) throw new Error(`Aucun vote prévu pour ${sceneId}`);
      const before = t.time.now;
      await everyoneVotes(game, want);
      expect(t.time.now).toBe(before); // clôture immédiate, sans attendre le minuteur
      expect(last(game.tv, 'vote:closed').reason).toBe('all_voted');
      expect(last(game.tv, 'vote:result')).toMatchObject({ winnerChoiceId: want, method: 'majority' });
    } else {
      expect(plan.scenes).toContain(sceneId);
      await solvePuzzle(game);
    }
  }
  throw new Error('Partie non terminée');
}

// ---------------------------------------------------------------------------
// Audit des fuites
// ---------------------------------------------------------------------------

/** Texte tel qu'il apparaît dans un journal sérialisé en JSON. */
const inJson = (text) => JSON.stringify(text).slice(1, -1);
const dump = (client) => JSON.stringify(client.log);

/** Textes privés (secrets et indices) reçus par un téléphone. */
function privateTexts(phone) {
  return [
    ...events(phone, 'secret:reveal').map((s) => s.text),
    ...events(phone, 'puzzle:private').flatMap((p) => p.privateClues.map((c) => c.text))
  ];
}

const sceneSecret = (sceneId, to) => ADVENTURE.scenes[sceneId].onEnter.find((e) => e.secret?.to === to).secret.text;
const clue = (sceneId, characterId) => ADVENTURE.scenes[sceneId].puzzle.privateClues.find((c) => c.for === characterId).text;
/** Indice lié à un objet : il va au joueur qui détient cet objet. */
const heldClue = (sceneId, itemId) => ADVENTURE.scenes[sceneId].puzzle.privateClues.find((c) => c.holderOf === itemId).text;

/** Aucune donnée interne de l'aventure ni jeton d'autrui ne doit sortir du serveur. */
function auditClients(game) {
  const clients = [game.tv, ...game.phones];
  for (const client of clients) {
    const text = dump(client);
    for (const key of ['answers', 'onSuccess', 'onTimeout', 'onEnter', 'effects', 'condition', 'onlyFor', 'scenes', 'tvToken']) {
      expect(text, `clé interne « ${key} » reçue`).not.toContain(`"${key}":`);
    }
    expect(text).not.toContain('ROUGE-VERT-NOIR'); // réponse d'une énigme jamais jouée ici
    expect(text).not.toContain(game.created.tvToken);
    for (const phone of game.phones) expect(text).not.toContain(phone.token);
  }
  // Les indices payants n'ont pas été achetés : leur texte ne circule nulle part.
  for (const scene of Object.values(ADVENTURE.scenes)) {
    if (!scene.puzzle?.hint) continue;
    for (const client of clients) expect(dump(client)).not.toContain(inJson(scene.puzzle.hint.text));
  }
  // La télé ne reçoit jamais de choix de vote ni de contenu privé.
  for (const open of events(game.tv, 'vote:open')) expect(open).not.toHaveProperty('choices');
  expect(events(game.tv, 'secret:reveal')).toHaveLength(0);
  expect(events(game.tv, 'puzzle:private')).toHaveLength(0);
  // Un texte privé n'apparaît que chez son destinataire.
  for (const owner of game.phones) {
    for (const secret of privateTexts(owner)) {
      for (const other of clients.filter((c) => c !== owner)) {
        expect(dump(other), `fuite de « ${secret.slice(0, 40)}… »`).not.toContain(inJson(secret));
      }
    }
  }
  // Un choix réservé n'est proposé qu'au téléphone de son personnage.
  for (const scene of Object.values(ADVENTURE.scenes)) {
    for (const choice of (scene.choices || []).filter((c) => c.onlyFor)) {
      for (const client of clients.filter((c) => c !== game.phoneOf(choice.onlyFor))) {
        expect(dump(client), `choix réservé « ${choice.id} » visible`).not.toContain(inJson(choice.label));
      }
    }
    // Une action personnelle réservée n'est proposée qu'au téléphone de son personnage.
    for (const action of (scene.personalActions || []).filter((a) => a.for)) {
      for (const client of clients.filter((c) => c !== game.phoneOf(action.for))) {
        expect(dump(client), `action réservée « ${action.id} » visible`).not.toContain(inJson(action.label));
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('Malbrume en réseau : salle et rôle d’hôte (6 téléphones)', () => {
  it('devrait refuser un 7e joueur quand la salle en compte déjà 6', async () => {
    const game = await openGame(SIX, { start: false });
    const seventh = await t.connect();
    const ack = await send(seventh, 'player:join', { protocol: 1, code: game.code, name: 'Gaby' });
    expect(ack.error.code).toBe('ROOM_FULL');
    expectOk(await send(game.host, 'game:start', {}));
    await game.flush();
    await seventh.socket.timeout(2000).emitWithAck('test:barrier');
    expect(game.state.players).toHaveLength(6);
    // Le refusé n'est abonné à aucun salon : il ne reçoit rien de la partie.
    expect(seventh.log).toEqual([]);
  });

  it('devrait désigner le premier arrivé comme seul hôte quand la salle se remplit', async () => {
    const game = await openGame(SIX, { start: false });
    expect(last(game.tv, 'room:state').players.map((p) => p.isHost)).toEqual([true, false, false, false, false, false]);
    const guest = game.phones[5];
    for (const [event, payload] of [
      ['host:back', {}],
      ['character:mode', { mode: 'random' }],
      ['game:start', {}],
      ['game:pause', {}]
    ]) {
      expect((await send(guest, event, payload)).error.code, event).toBe('NOT_HOST');
    }
    expectOk(await send(game.host, 'game:start', {}));
    await game.flush();
    for (const event of ['game:skip', 'game:pause', 'game:resume', 'game:restart']) {
      expect((await send(guest, event, {})).error.code, event).toBe('NOT_HOST');
    }
    // La télé affiche : elle ne pilote pas la partie.
    expect((await send(game.tv, 'game:pause', {})).error.code).toBe('NOT_ALLOWED');
  });

  it('devrait transmettre le rôle d’hôte quand l’hôte reste coupé 60 s en pleine partie', async () => {
    const game = await openGame(SIX);
    await game.advanceTo('vote');
    const oldHost = game.host;
    await game.disconnect(oldHost);
    t.time.advance(60_000);
    await game.flush();
    const [, second] = game.phones;
    expect(last(second, 'player:state')).toMatchObject({ playerId: 'p2', isHost: true });
    expectOk(await send(second, 'game:pause', {}));
    const back = await game.resume(oldHost);
    expect(last(back, 'session:sync').you.isHost).toBe(false);
    expect((await send(back, 'game:resume', {})).error.code).toBe('NOT_HOST');
    expectOk(await send(second, 'game:resume', {}));
  });
});

describe('Malbrume en réseau : votes (6 téléphones)', () => {
  it('devrait clore le vote avant le minuteur quand le 6e joueur vote, avec les choix modifiés', async () => {
    const game = await openGame(SIX);
    await game.advanceTo('vote');
    const { voteId, deadline } = last(game.tv, 'vote:open');
    expect(deadline).toBe(t.time.now + 120_000);
    const [first, ...others] = game.phones;
    const lastVoter = others.pop();

    expectOk(await send(first, 'vote:cast', { voteId, choiceId: 'aller_cabanon' }));
    for (const phone of others) expectOk(await send(phone, 'vote:cast', { voteId, choiceId: 'rester_au_chaud' }));
    // Changement de vote : seul le dernier choix compte, sans doublon dans les votants.
    expectOk(await send(first, 'vote:cast', { voteId, choiceId: 'rester_au_chaud' }));
    expectOk(await send(others[0], 'vote:cast', { voteId, choiceId: 'aller_cabanon' }));
    await game.flush();
    expect(game.state.phase).toBe('vote');
    expect(events(game.tv, 'vote:closed')).toHaveLength(0);
    // Avant la clôture : on sait qui a voté, jamais pour quoi.
    for (const client of [game.tv, ...game.phones]) {
      for (const progress of events(client, 'vote:progress')) {
        expect(Object.keys(progress).sort()).toEqual(['voteId', 'votedPlayerIds', 'voters']);
      }
      expect(events(client, 'vote:result')).toHaveLength(0);
    }
    expect([...last(game.tv, 'vote:progress').votedPlayerIds].sort()).toEqual(['p1', 'p2', 'p3', 'p4', 'p5']);

    expectOk(await send(lastVoter, 'vote:cast', { voteId, choiceId: 'rester_au_chaud' }));
    await game.flush();
    expect(t.time.now).toBeLessThan(deadline);
    expect(last(game.tv, 'vote:closed')).toEqual({ voteId, reason: 'all_voted' });
    const result = last(game.tv, 'vote:result');
    expect(result).toMatchObject({ winnerChoiceId: 'rester_au_chaud', method: 'majority' });
    expect(Object.fromEntries(result.tally.map((r) => [r.choiceId, r.count]))).toEqual({ aller_cabanon: 1, rester_au_chaud: 5 });
    expect((await send(first, 'vote:cast', { voteId, choiceId: 'aller_cabanon' })).error.code).toBe('WRONG_PHASE');
  });

  it('devrait tirer au sort avec une pièce quand les 6 votes sont à égalité', async () => {
    const game = await openGame(SIX);
    await game.advanceTo('vote');
    const { voteId } = last(game.tv, 'vote:open');
    for (const [i, phone] of game.phones.entries()) {
      expectOk(await send(phone, 'vote:cast', { voteId, choiceId: i < 3 ? 'aller_cabanon' : 'rester_au_chaud' }));
    }
    await game.flush();
    const result = last(game.tv, 'vote:result');
    expect(result.method).toBe('tie');
    expect(result.tiebreak).toEqual({ animation: 'coin', among: ['aller_cabanon', 'rester_au_chaud'] });
    expect(result.tiebreak.among).toContain(result.winnerChoiceId);
  });

  it('devrait clore au bout de 2 minutes exactement quand personne ne vote', async () => {
    const game = await openGame(SIX);
    await game.advanceTo('vote');
    t.time.advance(119_999);
    expect(game.state.phase).toBe('vote');
    t.time.advance(1);
    await game.flush();
    expect(last(game.tv, 'vote:closed').reason).toBe('timeout');
    expect(last(game.tv, 'vote:result').method).toBe('no_vote');
  });

  it('devrait ne plus attendre un joueur quand il reste coupé plus de 15 s', async () => {
    const game = await openGame(SIX);
    await game.advanceTo('vote');
    const { voteId } = last(game.tv, 'vote:open');
    const gone = game.phones[5];
    await game.disconnect(gone);
    for (const phone of game.phones.slice(0, 5)) {
      expectOk(await send(phone, 'vote:cast', { voteId, choiceId: 'aller_cabanon' }));
    }
    t.time.advance(14_999);
    expect(game.state.phase).toBe('vote');
    t.time.advance(1);
    await waitFor(game.tv, 'vote:closed', (p) => p.voteId === voteId && p.reason === 'all_voted');
  });
});

describe('Malbrume en réseau : reconnexion en cours de partie', () => {
  it('devrait rendre sa place et son vote au joueur quand il recharge sa page pendant un vote', async () => {
    const game = await openGame(SIX);
    await game.advanceTo('vote');
    const { voteId, deadline } = last(game.tv, 'vote:open');
    const theo = game.phoneOf('theo');
    expectOk(await send(theo, 'vote:cast', { voteId, choiceId: 'aller_cabanon' }));
    const secrets = privateTexts(theo);
    expect(secrets).toEqual([sceneSecret('s01_arrivee', 'theo')]);

    await game.disconnect(theo);
    t.time.advance(10_000);
    const back = await game.resume(theo);
    const sync = last(back, 'session:sync');
    expect(sync.you).toMatchObject({ playerId: 'p6', characterId: 'theo', alive: true });
    expect(sync.vote).toMatchObject({ voteId, yourChoiceId: 'aller_cabanon', canVote: true, remainingMs: 110_000 });
    expect(sync.deadline).toBe(deadline);
    expect(sync.secrets.map((s) => s.text)).toEqual(secrets);

    // Son bulletin d'avant la coupure compte : les 5 autres votes suffisent à clore.
    for (const phone of game.phones.filter((p) => p !== back)) {
      expect(game.state.phase).toBe('vote');
      expectOk(await send(phone, 'vote:cast', { voteId, choiceId: 'aller_cabanon' }));
    }
    await game.flush();
    const result = last(back, 'vote:result');
    expect(result.winnerChoiceId).toBe('aller_cabanon');
    expect(result.tally.find((r) => r.choiceId === 'aller_cabanon').count).toBe(6);
  });

  it('devrait ne rendre que ses propres indices au joueur quand il revient pendant une énigme', async () => {
    const game = await openGame(SIX);
    await game.reach('s07_compteur');
    const jade = game.phoneOf('jade');
    await game.disconnect(jade);
    const back = await game.resume(jade);
    const sync = last(back, 'session:sync');
    expect(sync.puzzle.privateClues.map((c) => c.text)).toEqual([clue('s07_compteur', 'jade')]);
    // Jade n'a reçu aucun secret avant cette énigme.
    expect(sync.secrets).toEqual([]);
    for (const other of ['malo', 'camille']) expect(dump(back)).not.toContain(inJson(clue('s07_compteur', other)));
    for (const to of ['sacha', 'theo', 'nora']) {
      const sceneId = to === 'nora' ? 's05_porte' : 's01_arrivee';
      expect(dump(back)).not.toContain(inJson(sceneSecret(sceneId, to)));
    }
    await solvePuzzle(game, back);
    expect(last(game.tv, 'puzzle:closed')).toMatchObject({ outcome: 'solved', solverPlayerId: 'p3' });
  });

  it('devrait ne plus rien envoyer à l’ancien onglet quand la place est reprise ailleurs', async () => {
    const game = await openGame(SIX);
    await game.advanceTo('vote');
    const oldTab = game.phoneOf('nora');
    await game.resume(oldTab);
    await waitFor(oldTab, 'session:replaced');
    const received = oldTab.log.length;
    await game.reach('s07_compteur'); // passe par le secret de Nora (s05_porte)
    await oldTab.socket.timeout(2000).emitWithAck('test:barrier');
    expect(privateTexts(game.phoneOf('nora'))).toContain(sceneSecret('s05_porte', 'nora'));
    expect(oldTab.log).toHaveLength(received);
  });

  it('devrait rendre l’écran courant à la télé quand elle se reconnecte en pleine partie', async () => {
    const game = await openGame(SIX);
    await game.reach('s07_compteur');
    game.tv.socket.disconnect();
    const tv2 = await t.connect();
    expectOk(await send(tv2, 'tv:resume', { protocol: 1, code: game.code, tvToken: game.created.tvToken }));
    const sync = await waitFor(tv2, 'session:sync');
    expect(sync.puzzle.puzzleId).toBeDefined();
    expect(sync.puzzle).not.toHaveProperty('privateClues');
    expect(sync.secrets).toBeNull();
    for (const phone of game.phones) {
      for (const secret of privateTexts(phone)) expect(dump(tv2)).not.toContain(inJson(secret));
    }
  });
});

describe('Malbrume en réseau : pause', () => {
  it('devrait geler le vote et reprendre avec le temps restant quand l’hôte met en pause', async () => {
    const game = await openGame(SIX);
    await game.advanceTo('vote');
    const { voteId } = last(game.tv, 'vote:open');
    t.time.advance(45_000);
    expectOk(await send(game.host, 'game:pause', {}));
    await game.flush();
    for (const client of [game.tv, ...game.phones]) {
      expect(last(client, 'game:paused')).toMatchObject({ resumePhase: 'vote', remainingMs: 75_000, byPlayerId: 'p1' });
    }
    t.time.advance(10 * 60_000);
    expect(game.state.phase).toBe('paused');
    expect((await send(game.phones[1], 'vote:cast', { voteId, choiceId: 'aller_cabanon' })).error.code).toBe('WRONG_PHASE');

    // Un rechargement pendant la pause retrouve le vote gelé.
    const back = await game.resume(game.phones[1]);
    expect(last(back, 'session:sync').pause).toMatchObject({ resumePhase: 'vote', remainingMs: 75_000 });
    expect(last(back, 'session:sync').deadline).toBeNull();

    expectOk(await send(game.host, 'game:resume', {}));
    await game.flush();
    expect(last(back, 'game:resumed')).toMatchObject({ phase: 'vote', remainingMs: 75_000, deadline: t.time.now + 75_000 });
    t.time.advance(74_999);
    expect(game.state.phase).toBe('vote');
    t.time.advance(1);
    expect(game.state.phase).toBe('reveal');
  });

  it('devrait figer la narration puis rejouer la ligne interrompue quand la partie reprend', async () => {
    const game = await openGame(SIX);
    const line = last(game.tv, 'narration:line');
    expectOk(await send(game.host, 'game:pause', {}));
    t.time.advance(10 * 60_000);
    await game.flush();
    expect(events(game.tv, 'narration:line')).toHaveLength(1);
    expectOk(await send(game.host, 'game:resume', {}));
    await game.flush();
    const replayed = last(game.tv, 'narration:line');
    expect(replayed.text).toBe(line.text);
    expect(replayed.deadline).toBe(t.time.now + line.durationMs);
  });

  it('devrait refuser les réponses et geler le temps quand une énigme est en pause', async () => {
    const game = await openGame(SIX);
    await game.reach('s07_compteur');
    const { puzzleId } = last(game.tv, 'puzzle:open');
    t.time.advance(30_000);
    expectOk(await send(game.host, 'game:pause', {}));
    t.time.advance(10 * 60_000);
    const ack = await send(game.phones[1], 'puzzle:answer', { puzzleId, answer: '2004' });
    expect(ack.error.code).toBe('WRONG_PHASE');
    expectOk(await send(game.host, 'game:resume', {}));
    await game.flush();
    expect(last(game.tv, 'game:resumed')).toMatchObject({ phase: 'puzzle', remainingMs: 150_000 });
    await solvePuzzle(game, game.phones[1]);
  });
});

// Une partie complète en réseau prend 1 à 3 s seule, mais dépasse les 5 s par défaut
// quand toute la suite (72 fichiers) tourne en parallèle sur la même machine.
const FULL_GAME_TIMEOUT = 30_000;

describe('Malbrume en réseau : parties complètes', () => {
  it('devrait mener 6 téléphones à « L’aube, tous ensemble » quand le groupe survit', async () => {
    const game = await openGame(SIX);
    const played = await playUntil(game, PLAN_SIX);
    expect(played).toEqual([
      's02_soiree',
      's03d_retour',
      's03b_veillee',
      's05_porte',
      's06_noir',
      's07_compteur',
      's07b_photos',
      's08_choix_piste',
      's10_radio',
      's10b_theories',
      's11_dehors',
      's11b_barques',
      's13b_retour',
      's14_guet',
      's14c_veille',
      's16_blessure',
      's16b_souffle',
      's17_plan',
      's22_siege',
      's22b_heures',
      's23_escalier'
    ]);
    for (const client of [game.tv, ...game.phones]) {
      const ending = last(client, 'ending:show');
      expect(ending.endingId).toBe('aube-ensemble');
      expect(ending.characters.filter((c) => c.alive)).toHaveLength(6);
    }

    // Chaque secret ou indice est arrivé au téléphone de son personnage, et à lui seul.
    const expected = {
      camille: [clue('s07_compteur', 'camille'), heldClue('s10_radio', 'carnet_anselme'), clue('s11b_barques', 'camille')],
      malo: [clue('s07_compteur', 'malo')],
      jade: [clue('s07_compteur', 'jade')],
      sacha: [sceneSecret('s01_arrivee', 'sacha')],
      nora: [sceneSecret('s05_porte', 'nora'), clue('s10_radio', 'nora'), clue('s11b_barques', 'nora')],
      theo: [sceneSecret('s01_arrivee', 'theo'), clue('s10_radio', 'theo'), clue('s11b_barques', 'theo')]
    };
    for (const [characterId, texts] of Object.entries(expected)) {
      expect(privateTexts(game.phoneOf(characterId)).sort(), characterId).toEqual([...texts].sort());
    }
    // Décision solitaire (s16) : seul le téléphone de Camille avait la main.
    for (const characterId of SIX) {
      const solo = events(game.phoneOf(characterId), 'vote:open').find((v) => v.solo);
      expect(solo.canVote, characterId).toBe(characterId === 'camille');
    }
    auditClients(game);

    // Retour au salon avec les mêmes joueurs.
    expectOk(await send(game.host, 'game:restart', {}));
    await game.flush();
    expect(last(game.tv, 'room:state')).toMatchObject({ phase: 'lobby', adventureId: null });
    expect(last(game.tv, 'room:state').players).toHaveLength(6);
  }, FULL_GAME_TIMEOUT);

  it('devrait mener 2 téléphones à « La route de brume » quand ils fuient en 4x4', async () => {
    const game = await openGame(['nora', 'theo']);
    const played = await playUntil(game, PLAN_TWO);
    expect(played).toEqual([
      's02_soiree',
      's03d_retour',
      's03b_veillee',
      's05_porte',
      's06_noir',
      's07_compteur',
      's07b_photos',
      's08_choix_piste',
      's13_cles',
      's10b_theories',
      's11_dehors',
      's11d_cache',
      's13b_retour',
      's14_guet',
      's14c_veille',
      's16_blessure',
      's16b_souffle',
      's17_plan',
      's20_voiture',
      's20b_route',
      's20d_barriere'
    ]);
    for (const client of [game.tv, ...game.phones]) {
      expect(last(client, 'ending:show').endingId).toBe('route-de-brume');
    }
    // Une mort a bien été annoncée à tous (personnage non joué, tué pendant le sommeil).
    expect(last(game.tv, 'death:announce').playerId).toBeNull();

    // Personnages non joués : repli sur un seul joueur au hasard, ou secret perdu (« none »).
    const [nora, theo] = game.phones;
    expect(privateTexts(theo).sort()).toEqual(
      [sceneSecret('s01_arrivee', 'theo'), clue('s11d_cache', 'theo')].sort()
    );
    expect(privateTexts(nora).sort()).toEqual(
      [
        sceneSecret('s05_porte', 'nora'),
        clue('s07_compteur', 'malo'),
        clue('s07_compteur', 'jade'),
        clue('s13_cles', 'sacha'),
        heldClue('s13_cles', 'carte_routiere'),
        clue('s11d_cache', 'nora'),
        heldClue('s11d_cache', 'photo_anselme')
      ].sort()
    );
    for (const client of [game.tv, ...game.phones]) {
      expect(dump(client)).not.toContain(inJson(sceneSecret('s01_arrivee', 'sacha')));
    }
    // Repli « tv » (Camille non jouée) : l'indice devient public, aucun téléphone ne le reçoit en privé.
    expect(dump(game.tv)).toContain(inJson(clue('s07_compteur', 'camille')));
    for (const phone of game.phones) expect(privateTexts(phone)).not.toContain(clue('s07_compteur', 'camille'));
    auditClients(game);
  }, FULL_GAME_TIMEOUT);
});
