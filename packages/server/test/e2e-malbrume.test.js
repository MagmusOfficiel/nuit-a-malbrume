// Bout en bout de « Nuit à Malbrume » (T-68) : serveur réel, vraie aventure, une télé et des
// téléphones simulés (socket.io-client). Seuls les minuteurs du jeu sont simulés.
//
//  1. parcours en largeur sur le JSON : aucune scène sans issue, aucun choix bloquant ;
//  2. les 7 fins atteintes par le serveur réel (2, 3, 4, 5 et 6 joueurs, dont 3 et 5 en détail) ;
//  3. 7e et 8e clients : ROOM_FULL après menu:select (limite de 6 du cahier des charges) ;
//  4. le choix de Sacha et les actions personnelles ne bloquent jamais le vote collectif ;
//  5. énigmes : aucun indice ne donne la réponse à lui seul.
import { describe, it, expect, afterEach } from 'vitest';
import { codeLeak } from '../../../adventures/src/rules.js';
import { sceneBranches, reachableScenes } from '../../../adventures/src/graph.js';
import { loadServerCatalog } from '../src/catalog.js';
import { startTestServer, send, events, setupRoom, expectOk, relaxMalbrume } from './helpers.js';

const quiet = { info() {}, warn() {}, error() {} };
// Parcours du récit à 2–6 joueurs : contrainte « 6 exacts » levée en mémoire (voir e2e-nombre-joueurs).
const catalog = relaxMalbrume(loadServerCatalog({ logger: quiet }));
const ADVENTURE = catalog.get('nuit-a-malbrume');
const NAMES = ['Alix', 'Billie', 'Charlie', 'Dominique', 'Eden', 'Fanny'];
const ALL = ['camille', 'malo', 'jade', 'sacha', 'nora', 'theo'];

let t;
afterEach(async () => {
  await t?.close();
  t = undefined;
});

// ---------------------------------------------------------------------------
// 1. Parcours en largeur sur le JSON
// ---------------------------------------------------------------------------

const isTerminal = (rule) => rule.ending !== undefined || rule.autoEnding === true;

describe('Malbrume (JSON) : parcours en largeur', () => {
  const scenes = ADVENTURE.scenes;
  const reachable = [...reachableScenes(ADVENTURE)];

  it('devrait atteindre toutes les scènes du JSON quand on part de la scène de départ', () => {
    expect(scenes[ADVENTURE.start]).toBeDefined();
    const orphans = Object.keys(scenes).filter((id) => !reachable.includes(id));
    expect(orphans).toEqual([]);
  });

  it('devrait ne mener qu’à des scènes ou des fins qui existent quand on suit chaque suite', () => {
    const endings = new Set(ADVENTURE.endings.map((e) => e.id));
    for (const id of reachable) {
      for (const { rule } of sceneBranches(scenes[id])) {
        if (rule.scene !== undefined) expect(scenes[rule.scene], `${id} → ${rule.scene}`).toBeDefined();
        if (rule.ending !== undefined) expect(endings.has(rule.ending), `${id} → fin ${rule.ending}`).toBe(true);
      }
    }
  });

  it('devrait mener à une fin depuis chaque scène quand on remonte le graphe (aucune impasse)', () => {
    // Remontée à partir des scènes qui ouvrent une fin.
    const good = new Set(reachable.filter((id) => sceneBranches(scenes[id]).some(({ rule }) => isTerminal(rule))));
    for (let changed = true; changed; ) {
      changed = false;
      for (const id of reachable) {
        if (good.has(id)) continue;
        if (sceneBranches(scenes[id]).some(({ rule }) => rule.scene !== undefined && good.has(rule.scene))) {
          good.add(id);
          changed = true;
        }
      }
    }
    expect(reachable.filter((id) => !good.has(id))).toEqual([]);
  });

  it('devrait toujours proposer un choix ouvert à tous quand une scène demande un vote', () => {
    for (const id of reachable) {
      const scene = scenes[id];
      if (scene.type !== 'choice') continue;
      expect(scene.choices.length, id).toBeGreaterThan(0);
      // Sans condition ni réservation : tout joueur vivant a toujours de quoi voter, quel que soit l'état.
      const open = scene.choices.filter((c) => !c.onlyFor && !c.condition);
      expect(open.length, `${id} : aucun choix ouvert à tous`).toBeGreaterThan(0);
      for (const choice of scene.choices) {
        expect(sceneBranches({ type: 'narration', next: choice.next }).length, `${id}/${choice.id} sans suite`).toBeGreaterThan(0);
      }
    }
  });

  it('devrait garder une sortie par défaut quand une énigme échoue ou dépasse le temps', () => {
    for (const id of reachable.filter((s) => scenes[s].type === 'puzzle')) {
      const { onSuccess, onTimeout } = scenes[id].puzzle;
      expect(onSuccess.next, `${id} onSuccess`).toBeDefined();
      expect(onTimeout.next, `${id} onTimeout`).toBeDefined();
    }
  });
});

// ---------------------------------------------------------------------------
// Pilotage d'une partie sur le serveur réel
// ---------------------------------------------------------------------------

const last = (client, event) => events(client, event).at(-1);

/** Vote ou énigme tel qu'un vrai téléphone l'affiche. */
function current(client, kind) {
  for (let i = client.log.length - 1; i >= 0; i -= 1) {
    const { event, payload } = client.log[i];
    if (event === `${kind}:open`) return payload;
    if (event === 'session:sync' && payload[kind]) return payload[kind];
  }
  return undefined;
}

async function openGame(characters, { start = true } = {}) {
  t = await startTestServer({ catalog, manager: { random: () => 0 } });
  t.server.io.on('connection', (socket) => socket.on('test:barrier', (ack) => ack()));
  const { tv, code, created, players: phones } = await setupRoom(t, NAMES.slice(0, characters.length));
  phones.forEach((p, i) => (p.characterId = characters[i]));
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
    async flush() {
      await Promise.all([tv, ...phones].filter((c) => c.socket.connected).map((c) => c.socket.timeout(2000).emitWithAck('test:barrier')));
    },
    async advanceTo(...phases) {
      t.time.runUntil(() => phases.includes(t.room(code).state.phase));
      await game.flush();
    },
    alive: (characterId) => game.state.characters[characterId]?.alive === true
  };
  expectOk(await send(game.host, 'menu:select', { gameId: 'aventure' }));
  expectOk(await send(game.host, 'adventure:select', { adventureId: ADVENTURE.id }));
  for (const [i, characterId] of characters.entries()) {
    expectOk(await send(phones[i], 'character:choose', { characterId }));
  }
  if (start) expectOk(await send(game.host, 'game:start', {}));
  await game.flush();
  return game;
}

/** Les conversations du tronc commun sont sur tous les chemins. */
const TRONC = {
  s03d_retour: 'prendre_au_serieux',
  s07b_photos: 'examiner_portraits',
  s10b_theories: 'homme_du_pays',
  s13b_retour: 'fouiller_chalet',
  s14c_veille: 'promesse_revenir',
  s16b_souffle: 'ecouter_dehors'
};

/** Votes de chaque joueur vivant ; les cas particuliers (clôture au minuteur) sont comptés. */
async function castVotes(game, choiceId, { except = [] } = {}) {
  const open = last(game.tv, 'vote:open');
  const voters = game.phones.filter((p) => current(p, 'vote').canVote && !except.includes(p));
  for (const phone of voters) {
    expect(current(phone, 'vote').voteId).toBe(open.voteId);
    expectOk(await send(phone, 'vote:cast', { voteId: open.voteId, choiceId }));
  }
  await game.flush();
  return { voteId: open.voteId, voters };
}

/**
 * Joue le plan jusqu'à l'écran de fin (ou jusqu'à l'ouverture de `stopAt`).
 * Renvoie les scènes jouées. Une clôture avant le minuteur est exigée dès qu'au moins un
 * joueur peut voter et que tous les votants ont voté.
 */
async function play(game, plan, stopAt = null) {
  const votes = { ...TRONC, ...plan.votes };
  const played = [];
  for (let step = 0; step < 60; step += 1) {
    await game.advanceTo('vote', 'puzzle', 'ending');
    if (game.state.phase === 'ending') {
      if (stopAt) throw new Error(`Scène ${stopAt} jamais atteinte`);
      return played;
    }
    const { sceneId } = last(game.tv, 'scene:state');
    if (sceneId === stopAt) return played;
    played.push(sceneId);

    if (game.state.phase === 'vote') {
      const want = votes[sceneId];
      if (!want) throw new Error(`Aucun vote prévu pour ${sceneId}`);
      const before = t.time.now;
      const { voters } = await castVotes(game, want);
      if (voters.length > 0) {
        expect(game.state.phase, `${sceneId} : vote non clos après le dernier bulletin`).not.toBe('vote');
        expect(t.time.now).toBe(before);
        expect(last(game.tv, 'vote:closed')).toMatchObject({ reason: 'all_voted' });
      } else {
        // Décision d'un personnage que personne n'incarne : le minuteur tranche.
        await game.advanceTo('reveal', 'narration', 'puzzle', 'vote', 'ending');
      }
      continue;
    }

    // Énigme : résolue par un joueur vivant, ou laissée expirer.
    const mode = plan.puzzles[sceneId];
    if (!mode) throw new Error(`Aucun plan pour l'énigme ${sceneId}`);
    if (mode === 'timeout') {
      t.time.runUntil(() => t.room(game.code).state.phase !== 'puzzle');
      await game.flush();
      continue;
    }
    const solver = game.phones.find((p) => game.alive(p.characterId));
    const { puzzleId } = current(solver, 'puzzle');
    const answer = ADVENTURE.scenes[sceneId].puzzle.answers[0];
    expect(await send(solver, 'puzzle:answer', { puzzleId, answer })).toEqual({ ok: true, correct: true });
    await game.flush();
  }
  throw new Error('Partie non terminée');
}

// ---------------------------------------------------------------------------
// 2. Les 7 fins par le serveur réel
// ---------------------------------------------------------------------------

const PLANS = {
  'aube-ensemble': {
    characters: ALL,
    survivors: 6,
    votes: {
      s02_soiree: 'aller_cabanon', s03b_veillee: 'legende', s05_porte: 'barricader', s06_noir: 'serrer_les_rangs',
      s08_choix_piste: 'grenier', s11_dehors: 'remise', s14_guet: 'tours_de_garde', s16_blessure: 'recoudre',
      s17_plan: 'tenir', s22_siege: 'souvenirs', s22b_heures: 'eteindre', s23_escalier: 'retenir'
    },
    puzzles: { s07_compteur: 'solve', s10_radio: 'solve', s11b_barques: 'solve' }
  },
  'visage-sous-le-masque': {
    characters: ['camille', 'malo', 'jade'],
    votes: {
      s02_soiree: 'aller_cabanon', s03b_veillee: 'legende', s05_porte: 'barricader', s06_noir: 'serrer_les_rangs',
      s08_choix_piste: 'grenier', s11_dehors: 'lisiere', s14_guet: 'tours_de_garde', s16_blessure: 'recoudre',
      s17_plan: 'piege', s27_appat: 'lumiere', s29_cave: 'refermer', s30_masque: 'parler'
    },
    puzzles: { s07_compteur: 'solve', s10_radio: 'solve', s11d_cache: 'solve', s26_trappe: 'solve' }
  },
  'veilleur-pris': {
    characters: ['jade', 'sacha', 'nora', 'theo'],
    survivors: 4,
    votes: {
      s02_soiree: 'rester_au_chaud', s03b_veillee: 'musique', s05_porte: 'ouvrir', s06_noir: 'serrer_les_rangs',
      s08_choix_piste: 'garage', s11_dehors: 'remise', s14_guet: 'tours_de_garde', s17_plan: 'piege',
      s27_appat: 'lumiere', s29_cave: 'refermer', s30_masque: 'garder'
    },
    puzzles: { s07_compteur: 'solve', s13_cles: 'solve', s11b_barques: 'solve', s26_trappe: 'solve' }
  },
  'route-de-brume': {
    characters: ['nora', 'theo'],
    votes: {
      s02_soiree: 'rester_au_chaud', s03b_veillee: 'musique', s05_porte: 'se_taire', s06_noir: 'serrer_les_rangs',
      s08_choix_piste: 'garage', s11_dehors: 'lisiere', s14_guet: 'dormir', s16_blessure: 'garrot',
      s17_plan: 'voiture', s20_voiture: 'foncer', s20b_route: 'tout_raconter', s20d_barriere: 'defoncer'
    },
    puzzles: { s07_compteur: 'solve', s13_cles: 'solve', s11d_cache: 'solve' }
  },
  'aube-grise': {
    characters: ['camille', 'malo', 'jade', 'sacha', 'nora'],
    votes: {
      s02_soiree: 'aller_cabanon', s03b_veillee: 'legende', s05_porte: 'se_taire', s06_noir: 'serrer_les_rangs',
      s08_choix_piste: 'grenier', s11_dehors: 'remise', s14_guet: 'tours_de_garde', s16_blessure: 'recoudre',
      s17_plan: 'foret', s18c_sentier: 'balise', s19_ravin: 'sentier'
    },
    puzzles: { s07_compteur: 'solve', s10_radio: 'timeout', s11b_barques: 'solve' }
  },
  'dernier-temoin': {
    characters: ALL,
    survivors: 1,
    votes: {
      s02_soiree: 'aller_cabanon', s03b_veillee: 'legende', s05_porte: 'ouvrir', s06_noir: 'serrer_les_rangs',
      s08_choix_piste: 'garage', s11_dehors: 'lisiere', s14_guet: 'tours_de_garde', s17_plan: 'foret',
      s18c_sentier: 'balise', s19_ravin: 'sentier'
    },
    puzzles: { s07_compteur: 'timeout', s13_cles: 'timeout', s11d_cache: 'timeout' }
  },
  massacre: {
    characters: ['jade', 'theo'],
    playersDead: true,
    votes: {
      s02_soiree: 'aller_cabanon', s03b_veillee: 'legende', s05_porte: 'barricader', s06_noir: 'serrer_les_rangs',
      s08_choix_piste: 'grenier', s11_dehors: 'remise', s14_guet: 'tours_de_garde', s16_blessure: 'garrot',
      s17_plan: 'piege', s27_appat: 'casseroles', s29_cave: 'pelle', s28_corps_a_corps: 'etage',
      s22_siege: 'souvenirs', s22b_heures: 'garder_lampe', s23_escalier: 'fenetre'
    },
    puzzles: { s07_compteur: 'solve', s10_radio: 'solve', s11b_barques: 'solve', s26_trappe: 'solve' }
  }
};

describe('Malbrume en réseau : les 7 fins sur le serveur réel', () => {
  it('devrait couvrir exactement les fins déclarées dans l’aventure', () => {
    expect(Object.keys(PLANS).sort()).toEqual(ADVENTURE.endings.map((e) => e.id).sort());
    expect(ADVENTURE.endings).toHaveLength(7);
  });

  it.each(Object.entries(PLANS))('devrait atteindre la fin « %s » quand le plan est joué par la télé et les téléphones', async (endingId, plan) => {
    const game = await openGame(plan.characters);
    await play(game, plan);
    expect(game.state.endingId).toBe(endingId);
    for (const client of [game.tv, ...game.phones]) {
      const ending = last(client, 'ending:show');
      expect(ending.endingId, 'fin vue par un client').toBe(endingId);
      if (plan.survivors !== undefined) expect(ending.characters.filter((c) => c.alive)).toHaveLength(plan.survivors);
      if (plan.playersDead) {
        for (const id of plan.characters) expect(ending.characters.find((c) => c.characterId === id)?.alive, id).toBe(false);
      }
    }
  }, 30_000); // délai explicite : la suite tourne en parallèle et la partie à 6 téléphones dépasse 5 s sous charge
});

describe('Malbrume en réseau : parties complètes à 3 et 5 joueurs', () => {
  it('devrait mener 3 téléphones à l’écran de fin quand tous votent à chaque décision', async () => {
    const plan = PLANS['visage-sous-le-masque'];
    const game = await openGame(plan.characters);
    expect(last(game.tv, 'room:state').players).toHaveLength(3);
    const played = await play(game, plan);
    expect(played).toContain('s30_masque');
    expect(game.state.phase).toBe('ending');
    // Les 3 personnages non joués restent présents : la fin les compte.
    expect(last(game.tv, 'ending:show').characters).toHaveLength(6);
    // Le salon se rouvre avec les mêmes joueurs.
    expectOk(await send(game.host, 'game:restart', {}));
    await game.flush();
    expect(last(game.tv, 'room:state').players).toHaveLength(3);
  });

  it('devrait mener 5 téléphones à l’écran de fin quand le groupe fuit à pied', async () => {
    const plan = PLANS['aube-grise'];
    const game = await openGame(plan.characters);
    expect(last(game.tv, 'room:state').players).toHaveLength(5);
    const played = await play(game, plan);
    expect(played).toContain('s19_ravin');
    expect(game.state.phase).toBe('ending');
    for (const phone of game.phones) expect(last(phone, 'ending:show').endingId).toBe('aube-grise');
  });

  it('devrait clore un vote à 5 sans attendre le minuteur quand le 5e bulletin arrive', async () => {
    const game = await openGame(PLANS['aube-grise'].characters);
    await game.advanceTo('vote');
    const before = t.time.now;
    await castVotes(game, 'rester_au_chaud');
    expect(t.time.now).toBe(before);
    expect(last(game.tv, 'vote:closed').reason).toBe('all_voted');
  });
});

// ---------------------------------------------------------------------------
// 3. Salle pleine : 7e et 8e clients
// ---------------------------------------------------------------------------

describe('Malbrume en réseau : salle pleine (7 et 8 clients)', () => {
  it('devrait refuser proprement le 7e et le 8e joueur quand l’aventure est choisie avec 6 joueurs', async () => {
    const game = await openGame(ALL, { start: false });
    for (const name of ['Gaby', 'Hugo']) {
      const extra = await t.connect();
      const ack = await send(extra, 'player:join', { protocol: 1, code: game.code, name });
      expect(ack.ok).toBe(false);
      expect(ack.error.code).toBe('ROOM_FULL');
      expect(typeof ack.error.message).toBe('string');
      await extra.socket.timeout(2000).emitWithAck('test:barrier');
      expect(extra.log, 'le refusé ne reçoit rien de la partie').toEqual([]);
      expect(extra.socket.connected).toBe(true);
    }
    expect(game.state.players).toHaveLength(6);
    // La partie des 6 se lance et se joue normalement.
    expectOk(await send(game.host, 'game:start', {}));
    await game.flush();
    await game.advanceTo('vote');
    const { voteId } = last(game.tv, 'vote:open');
    expect(voteId).toBeDefined();
    expect(last(game.tv, 'room:state').players).toHaveLength(6);
  });

  it('devrait garder la place du 7e client quand une place se libère puis qu’il réessaie', async () => {
    const game = await openGame(ALL, { start: false });
    const extra = await t.connect();
    expect((await send(extra, 'player:join', { protocol: 1, code: game.code, name: 'Gaby' })).error.code).toBe('ROOM_FULL');
    expectOk(await send(game.phones[5], 'player:leave', {}));
    const ack = await send(extra, 'player:join', { protocol: 1, code: game.code, name: 'Gaby' });
    expectOk(ack);
    expect(game.state.players).toHaveLength(6);
  });
});

// ---------------------------------------------------------------------------
// 4. Le choix de Sacha et les actions personnelles
// ---------------------------------------------------------------------------

const PLAN_TO_NOIR = {
  votes: { s02_soiree: 'aller_cabanon', s03b_veillee: 'legende', s05_porte: 'barricader' },
  puzzles: {}
};
const PLAN_TO_PISTE = {
  votes: { ...PLAN_TO_NOIR.votes, s06_noir: 'serrer_les_rangs' },
  puzzles: { s07_compteur: 'solve' }
};

describe('Malbrume en réseau : le choix de Sacha ne bloque pas la partie', () => {
  const choice = (sceneId, id) => ADVENTURE.scenes[sceneId].choices.find((c) => c.id === id);

  it('devrait clore le vote dès le dernier bulletin quand tout le monde choisit « exiger que Sacha dise ce qu’il sait »', async () => {
    const game = await openGame(ALL);
    await play(game, PLAN_TO_NOIR, 's06_noir');
    const before = t.time.now;
    const sacha = game.phoneOf('sacha');
    // Le libellé de Sacha est sa variante ; les autres voient le libellé commun.
    const own = current(sacha, 'vote').choices.find((c) => c.id === 'interroger_sacha');
    expect(own.label).toBe(choice('s06_noir', 'interroger_sacha').variants[0].label);
    for (const phone of game.phones.filter((p) => p !== sacha)) {
      expect(current(phone, 'vote').choices.find((c) => c.id === 'interroger_sacha').label).toBe(
        choice('s06_noir', 'interroger_sacha').label
      );
    }
    await castVotes(game, 'interroger_sacha');
    expect(t.time.now).toBe(before);
    expect(last(game.tv, 'vote:closed').reason).toBe('all_voted');
    expect(last(game.tv, 'vote:result')).toMatchObject({ winnerChoiceId: 'interroger_sacha', method: 'majority' });
    await game.advanceTo('puzzle');
    expect(last(game.tv, 'scene:state').sceneId).toBe('s07_compteur');
  });

  it('devrait clore au minuteur et continuer quand Sacha ne vote pas', async () => {
    const game = await openGame(ALL);
    await play(game, PLAN_TO_NOIR, 's06_noir');
    const sacha = game.phoneOf('sacha');
    await castVotes(game, 'interroger_sacha', { except: [sacha] });
    expect(game.state.phase).toBe('vote');
    t.time.advance(120_000);
    await game.flush();
    expect(last(game.tv, 'vote:closed').reason).toBe('timeout');
    expect(last(game.tv, 'vote:result').winnerChoiceId).toBe('interroger_sacha');
    await game.advanceTo('puzzle');
    expect(last(game.tv, 'scene:state').sceneId).toBe('s07_compteur');
  });

  it('devrait proposer le choix et clore quand Sacha n’est pas joué (5 téléphones)', async () => {
    const game = await openGame(ALL.filter((c) => c !== 'sacha'));
    await play(game, PLAN_TO_NOIR, 's06_noir');
    for (const phone of game.phones) {
      expect(current(phone, 'vote').choices.map((c) => c.id)).toContain('interroger_sacha');
    }
    await castVotes(game, 'interroger_sacha');
    expect(last(game.tv, 'vote:closed').reason).toBe('all_voted');
    await game.advanceTo('puzzle');
    expect(last(game.tv, 'scene:state').sceneId).toBe('s07_compteur');
  });

  it('devrait toujours aboutir à une suite quand le vote se partage entre les trois choix de la scène', async () => {
    const game = await openGame(ALL);
    await play(game, PLAN_TO_NOIR, 's06_noir');
    const { voteId } = last(game.tv, 'vote:open');
    const ids = ['serrer_les_rangs', 'interroger_sacha', 'chercher_lumiere'];
    for (const [i, phone] of game.phones.entries()) {
      expectOk(await send(phone, 'vote:cast', { voteId, choiceId: ids[i % 3] }));
    }
    await game.flush();
    expect(last(game.tv, 'vote:closed').reason).toBe('all_voted');
    expect(last(game.tv, 'vote:result').method).toBe('tie');
    await game.advanceTo('puzzle');
    expect(last(game.tv, 'scene:state').sceneId).toBe('s07_compteur');
  });
});

describe('Malbrume en réseau : les choix personnels ne bloquent jamais le vote collectif', () => {
  it('devrait clore le vote sans attendre quand personne ne joue d’action personnelle', async () => {
    const game = await openGame(ALL);
    await play(game, PLAN_TO_PISTE, 's08_choix_piste');
    const before = t.time.now;
    await castVotes(game, 'grenier');
    expect(t.time.now).toBe(before);
    expect(last(game.tv, 'vote:closed').reason).toBe('all_voted');
  });

  it('devrait ne proposer l’action de Sacha qu’à son téléphone quand le vote s’ouvre', async () => {
    const game = await openGame(ALL);
    await play(game, PLAN_TO_PISTE, 's08_choix_piste');
    for (const phone of game.phones) {
      const ids = current(phone, 'vote').personalActions.map((a) => a.id);
      expect(ids.includes('reveler_secret'), phone.characterId).toBe(phone.characterId === 'sacha');
      expect(ids).toContain('ecouter_porte');
    }
  });

  it('devrait garder le vote ouvert puis le clore au dernier bulletin quand Sacha joue son action avant de voter', async () => {
    const game = await openGame(ALL);
    await play(game, PLAN_TO_PISTE, 's08_choix_piste');
    const before = t.time.now;
    const { voteId } = last(game.tv, 'vote:open');
    const sacha = game.phoneOf('sacha');
    await castVotes(game, 'grenier', { except: [sacha] });
    expect(game.state.phase).toBe('vote');
    expectOk(await send(sacha, 'action:perform', { voteId, actionId: 'reveler_secret' }));
    await game.flush();
    expect(game.state.phase, 'l’action personnelle ne clôt pas le vote').toBe('vote');
    expect(events(game.tv, 'vote:closed').filter((c) => c.voteId === voteId)).toHaveLength(0);
    expectOk(await send(sacha, 'vote:cast', { voteId, choiceId: 'grenier' }));
    await game.flush();
    expect(t.time.now).toBe(before);
    expect(last(game.tv, 'vote:closed')).toEqual({ voteId, reason: 'all_voted' });
    expect(game.state.flags.sacha_avoue).toBe(true);
  });

  it('devrait clore le vote sans attendre l’action quand Sacha vote seulement après les autres sans jouer', async () => {
    const game = await openGame(ALL);
    await play(game, PLAN_TO_PISTE, 's08_choix_piste');
    const before = t.time.now;
    const { voteId } = last(game.tv, 'vote:open');
    await castVotes(game, 'garage');
    expect(t.time.now).toBe(before);
    expect(last(game.tv, 'vote:closed').voteId).toBe(voteId);
    // Trop tard : l’action n’est plus acceptée et ne change rien à la partie.
    const late = await send(game.phoneOf('sacha'), 'action:perform', { voteId, actionId: 'reveler_secret' });
    expect(late.ok).toBe(false);
    expect(game.state.flags.sacha_avoue).toBeFalsy();
  });

  it('devrait laisser tous les joueurs voter quand chacun joue une action personnelle avant son bulletin', async () => {
    const game = await openGame(ALL);
    await play(game, PLAN_TO_PISTE, 's08_choix_piste');
    const before = t.time.now;
    const { voteId } = last(game.tv, 'vote:open');
    for (const phone of game.phones) {
      const action = current(phone, 'vote').personalActions[0];
      expectOk(await send(phone, 'action:perform', { voteId, actionId: action.id }));
      expect(game.state.phase, `${phone.characterId} a clos le vote avec une action`).toBe('vote');
    }
    await castVotes(game, 'grenier');
    expect(t.time.now).toBe(before);
    expect(last(game.tv, 'vote:closed').reason).toBe('all_voted');
  });

  it('devrait ne pas bloquer le vote quand l’action personnelle est jouée après le vote du joueur', async () => {
    const game = await openGame(ALL);
    await play(game, PLAN_TO_PISTE, 's08_choix_piste');
    const { voteId } = last(game.tv, 'vote:open');
    const [first, ...others] = game.phones;
    expectOk(await send(first, 'vote:cast', { voteId, choiceId: 'grenier' }));
    expectOk(await send(first, 'action:perform', { voteId, actionId: 'ecouter_porte' }));
    for (const phone of others) expectOk(await send(phone, 'vote:cast', { voteId, choiceId: 'grenier' }));
    await game.flush();
    expect(last(game.tv, 'vote:closed').reason).toBe('all_voted');
  });
});

// ---------------------------------------------------------------------------
// 5. Énigmes : il faut combiner les indices
// ---------------------------------------------------------------------------

const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Vrai si un texte cite les éléments d'une combinaison « A-B-C » dans l'ordre de la réponse. */
function listsInAnswerOrder(text, answer) {
  const parts = fold(answer).split('-');
  const body = fold(text);
  let from = 0;
  for (const part of parts) {
    const at = body.indexOf(part, from);
    if (at === -1) return false;
    from = at + part.length;
  }
  return true;
}

describe('Malbrume (JSON) : les indices d’énigme ne donnent pas la réponse', () => {
  const puzzles = Object.entries(ADVENTURE.scenes)
    .filter(([, scene]) => scene.puzzle)
    .map(([sceneId, scene]) => ({ sceneId, ...scene.puzzle }));

  it('devrait compter 6 énigmes quand on lit le JSON', () => {
    expect(puzzles.map((p) => p.sceneId).sort()).toEqual(
      ['s07_compteur', 's10_radio', 's11b_barques', 's11d_cache', 's13_cles', 's26_trappe']
    );
  });

  it.each(puzzles.map((p) => [p.sceneId, p]))('devrait exiger au moins 2 indices combinés quand on résout %s', (sceneId, puzzle) => {
    const answer = puzzle.answers[0];
    const clues = [...puzzle.tvClues, ...puzzle.privateClues].map((c) => c.text);
    expect(clues.length, 'indices disponibles').toBeGreaterThanOrEqual(3);
    expect(puzzle.reasoning.length, 'étapes de raisonnement').toBeGreaterThanOrEqual(2);
    expect(puzzle.privateClues.length, 'indices privés').toBeGreaterThanOrEqual(2);
    for (const text of [puzzle.prompt, ...clues]) {
      expect(fold(text).replace(/[\s.-]/g, ''), `réponse recopiée : ${text}`).not.toContain(fold(answer).replace(/[\s.-]/g, ''));
      if (puzzle.answerType === 'code') expect(codeLeak(text, answer), `fragment direct : ${text}`).toBeNull();
      if (puzzle.answerType === 'word') expect(fold(text), `mot donné : ${text}`).not.toMatch(new RegExp(`\\b${fold(answer)}\\b`));
      if (puzzle.answerType === 'combination') expect(listsInAnswerOrder(text, answer), `ordre donné : ${text}`).toBe(false);
    }
  });

  it('devrait répartir les indices sur au moins 2 détenteurs quand l’énigme est un code', () => {
    for (const puzzle of puzzles.filter((p) => p.answerType === 'code')) {
      const holders = new Set(puzzle.privateClues.map((c) => c.for ?? c.holderOf));
      expect(holders.size, puzzle.title).toBeGreaterThanOrEqual(2);
    }
  });

  it('devrait ne pas livrer l’énigme des leviers quand la télé affiche ses indices au départ', async () => {
    const game = await openGame(['camille', 'malo', 'jade']);
    await play(game, PLANS['visage-sous-le-masque'], 's26_trappe');
    const shown = JSON.stringify(game.tv.log.filter((e) => e.event.startsWith('puzzle')));
    expect(shown).not.toContain('ROUGE-VERT-NOIR');
    expect(shown.toLowerCase()).not.toMatch(/rouge[^"]*vert[^"]*noir/);
  });
});
