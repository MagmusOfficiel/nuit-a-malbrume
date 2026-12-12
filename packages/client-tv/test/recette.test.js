// Recette de bout en bout : vrai serveur, vrai catalogue, le client télé (contrôleur, réducteur
// et écrans) et 2 à 6 clients téléphone. Seuls les minuteurs du jeu sont simulés.
// Les chemins sont ceux de docs/malbrume-fins.md.
import { afterEach, describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { io } from 'socket.io-client';
import { startTestServer, relaxMalbrume } from '../../server/test/helpers.js';
import { loadServerCatalog } from '../../server/src/catalog.js';
import PhoneApp from '../../client-phone/src/App.jsx';
import { createController } from '../../client-phone/src/state/controller.js';
import { createSessionStorage } from '../../client-phone/src/state/storage.js';
import { createTvController } from '../src/game/controller.js';
import { GameScreen } from '../src/game/GameScreen.jsx';
import { puzzleThinkingSeconds, voteThinkingSeconds } from '../../../adventures/src/duration.js';
import { LIMITS } from '../../../adventures/src/rules.js';

const catalog = relaxMalbrume(loadServerCatalog({ logger: { info() {}, warn() {}, error() {} } }));
const ADVENTURE = catalog.get('nuit-a-malbrume');
const ALL = ['camille', 'malo', 'jade', 'sacha', 'nora', 'theo'];
const NAMES = ['Alix', 'Billie', 'Charlie', 'Dominique', 'Eden', 'Fanny'];

let t;
let clients = [];

afterEach(async () => {
  clients.forEach((c) => c.destroy());
  clients = [];
  await t?.close();
  t = undefined;
});

function memory() {
  const data = new Map();
  return {
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => data.set(k, String(v)),
    removeItem: (k) => data.delete(k)
  };
}

const socketFor = () => io(t.url, { autoConnect: false, forceNew: true, transports: ['websocket'], reconnectionDelay: 20 });

async function until(predicate, label = 'condition') {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > 3000) throw new Error(`Jamais atteint : ${label}`);
    await new Promise((r) => setTimeout(r, 5));
  }
}

const strip = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

function tvClient(storage = memory()) {
  const socket = socketFor();
  const controller = createTvController({ socket, storage, serverUrl: t.url });
  controller.socket = socket;
  controller.storage = storage;
  clients.push(controller);
  return controller;
}

function phoneClient(backend = memory(), urlCode = null) {
  const socket = socketFor();
  const controller = createController({ socket, storage: createSessionStorage(backend), urlCode });
  controller.socket = socket;
  controller.backend = backend;
  clients.push(controller);
  controller.connect();
  return controller;
}

/** Salle créée par la télé, un téléphone par personnage, partie lancée. */
async function startGame(characters) {
  t = await startTestServer({ catalog, manager: { random: () => 0 } });
  t.server.io.on('connection', (socket) => socket.on('test:barrier', (ack) => ack()));

  const tv = tvClient();
  tv.createRoom();
  await until(() => tv.getSnapshot().game.room, 'salle créée');
  const { code } = tv.getSnapshot().game.room;

  const game = {
    tv,
    code,
    phones: [],
    /** Scènes traversées et objets qui ont eu un détenteur pendant la partie. */
    visited: new Set(),
    found: new Set(),
    /** Tout ce que la télé a affiché : texte -> phase. */
    screens: [],
    get state() {
      return t.room(code).state;
    },
    tvText: () =>
      strip(renderToStaticMarkup(createElement(GameScreen, { ...tv.getSnapshot(), onCloseRoom() {} }))),
    phoneText: (phone) => strip(renderToStaticMarkup(createElement(PhoneApp, { controller: phone }))),
    async flush() {
      const sockets = [tv.socket, ...game.phones.map((p) => p.socket)].filter((s) => s.connected);
      await Promise.all(sockets.map((s) => s.timeout(3000).emitWithAck('test:barrier')));
    },
    /** Rend la télé et tous les téléphones : aucun écran ne doit planter. */
    snapshot() {
      const text = game.tvText();
      if (game.state.sceneId) game.visited.add(game.state.sceneId);
      for (const [itemId, item] of Object.entries(game.state.items ?? {})) {
        if (item.holder) game.found.add(itemId);
      }
      game.screens.push({ phase: game.state.phase, text });
      for (const phone of game.phones) expect(game.phoneText(phone).length).toBeGreaterThan(0);
      return text;
    },
    /** Un minuteur à la fois, en rendant chaque écran intermédiaire. */
    async advanceTo(...phases) {
      for (let i = 0; i < 400; i += 1) {
        await game.flush();
        game.snapshot();
        if (phases.includes(game.state.phase)) return;
        const before = game.state.stepId;
        t.time.runUntil(() => game.state.stepId !== before || phases.includes(game.state.phase));
      }
      throw new Error(`Phase jamais atteinte : ${phases.join(', ')}`);
    }
  };

  for (const [i] of characters.entries()) {
    const phone = phoneClient();
    await until(() => phone.getSnapshot().connection === 'online', 'connexion');
    await phone.join(code, NAMES[i]);
    await until(() => phone.getSnapshot().game.room, 'arrivée');
    game.phones.push(phone);
  }
  await game.flush();
  expect(game.snapshot()).toContain(code);

  const [host] = game.phones;
  await host.openAdventures();
  await game.flush();
  expect(game.snapshot()).toContain(ADVENTURE.title);
  await host.selectAdventure(ADVENTURE.id);
  await game.flush();
  for (const [i, characterId] of characters.entries()) await game.phones[i].chooseCharacter(characterId);
  await game.flush();
  expect(game.snapshot()).toContain('Les personnages sans joueur restent');
  await host.start();
  await game.flush();
  return game;
}

/** Les vivants votent `choiceId` ; pour un choix réservé, son joueur vote en premier. */
async function vote(game, choiceId) {
  const voters = game.phones.filter((p) => p.getSnapshot().game.vote?.canVote);
  const offers = (p) => p.getSnapshot().game.vote.choices.some((c) => c.id === choiceId);
  expect(voters.some(offers), `choix « ${choiceId} » proposé à personne`).toBe(true);
  const { voteId } = voters[0].getSnapshot().game.vote;
  for (const phone of [...voters].sort((a, b) => Number(offers(b)) - Number(offers(a)))) {
    if (game.state.phase !== 'vote') break;
    const choices = phone.getSnapshot().game.vote.choices;
    const ack = await phone.vote(voteId, offers(phone) ? choiceId : choices[0].id);
    expect(ack.ok).toBe(true);
  }
  await game.flush();
}

/** Joue la partie jusqu'à la fin ; compte les votes, les énigmes et la réflexion des joueurs. */
async function play(game, plan) {
  const startedAt = t.time.now;
  let votes = 0;
  let puzzles = 0;
  let thinkingSeconds = 0;
  for (let step = 0; step < 60; step += 1) {
    await game.advanceTo('vote', 'puzzle', 'ending');
    const { sceneId, phase } = game.state;
    if (phase === 'ending') return { votes, puzzles, thinkingSeconds, automaticMs: t.time.now - startedAt };
    const scene = ADVENTURE.scenes[sceneId];
    if (phase === 'vote') {
      const want = plan.votes[sceneId];
      expect(want, `vote non prévu pour ${sceneId}`).toBeDefined();
      votes += 1;
      thinkingSeconds += voteThinkingSeconds(ADVENTURE, scene);
      // La télé ne montre aucun choix pendant le vote.
      for (const choice of scene.choices) expect(game.tvText()).not.toContain(choice.label);
      await vote(game, want);
      expect(game.state.voteResult.winnerChoiceId).toBe(want);
    } else {
      puzzles += 1;
      const mode = plan.puzzles[sceneId];
      expect(mode, `énigme non prévue : ${sceneId}`).toBeDefined();
      expect(game.tvText()).toContain(scene.puzzle.title);
      for (const answer of scene.puzzle.answers) expect(game.tvText()).not.toContain(answer);
      if (mode === 'solve') {
        // Une énigme non résolue est déjà comptée par le temps du serveur (minuteur écoulé).
        thinkingSeconds += puzzleThinkingSeconds(scene);
        const solver = game.phones.at(-1);
        const ack = await solver.answer(solver.getSnapshot().game.puzzle.puzzleId, scene.puzzle.answers[0]);
        expect(ack).toMatchObject({ ok: true, correct: true });
        await game.flush();
      } else {
        const before = game.state.stepId;
        t.time.runUntil(() => game.state.stepId !== before);
      }
    }
  }
  throw new Error('Partie non terminée');
}

const solved = (...ids) => Object.fromEntries(ids.map((id) => [id, 'solve']));
// Les conversations du tronc commun sont sur tous les chemins (s16b_souffle suit les soins).
const tronc = {
  s03d_retour: 'prendre_au_serieux',
  s06_noir: 'serrer_les_rangs',
  s07b_photos: 'examiner_portraits',
  s10b_theories: 'homme_du_pays',
  s13b_retour: 'fouiller_chalet',
  s14c_veille: 'promesse_revenir',
  s16b_souffle: 'ecouter_dehors'
};
const intro = { ...tronc, s02_soiree: 'aller_cabanon', s03b_veillee: 'legende' };
const chaud = { ...tronc, s02_soiree: 'rester_au_chaud', s03b_veillee: 'musique' };

// `visits` : scènes d'exploration que le chemin doit traverser.
// `items` : objets qui doivent avoir été trouvés sur ce chemin.
const ENDINGS = [
  {
    id: 'massacre',
    characters: ['jade', 'theo'],
    votes: {
      ...intro,
      s05_porte: 'barricader',
      s08_choix_piste: 'grenier',
      s11_dehors: 'remise',
      s14_guet: 'tours_de_garde',
      s16_blessure: 'garrot',
      s17_plan: 'piege',
      s27_appat: 'casseroles',
      s29_cave: 'pelle',
      s28_corps_a_corps: 'etage',
      s22_siege: 'souvenirs',
      s22b_heures: 'garder_lampe',
      s23_escalier: 'fenetre'
    },
    puzzles: solved('s07_compteur', 's10_radio', 's11b_barques', 's26_trappe'),
    visits: ['s09_grenier', 's11_dehors', 's11a_remise'],
    items: ['carnet_anselme', 'corde']
  },
  {
    id: 'dernier-temoin',
    characters: ALL,
    votes: {
      ...intro,
      s05_porte: 'ouvrir',
      s08_choix_piste: 'garage',
      s11_dehors: 'lisiere',
      s14_guet: 'tours_de_garde',
      s17_plan: 'foret',
      s18c_sentier: 'balise',
      s19_ravin: 'sentier'
    },
    puzzles: { s07_compteur: 'timeout', s13_cles: 'timeout', s11d_cache: 'timeout' },
    visits: ['s12_garage', 's11_dehors', 's11c_lisiere'],
    items: ['carte_routiere']
  },
  {
    id: 'visage-sous-le-masque',
    characters: ['camille', 'malo', 'jade'],
    votes: {
      ...intro,
      s05_porte: 'barricader',
      s08_choix_piste: 'grenier',
      s11_dehors: 'lisiere',
      s14_guet: 'tours_de_garde',
      s16_blessure: 'recoudre',
      s17_plan: 'piege',
      s27_appat: 'lumiere',
      s29_cave: 'refermer',
      s30_masque: 'parler'
    },
    puzzles: solved('s07_compteur', 's10_radio', 's11d_cache', 's26_trappe'),
    visits: ['s09_grenier', 's11_dehors', 's11c_lisiere'],
    items: ['carnet_anselme', 'pistolet_fusee']
  },
  {
    id: 'route-de-brume',
    characters: ['nora', 'theo'],
    votes: {
      ...chaud,
      s05_porte: 'se_taire',
      s08_choix_piste: 'garage',
      s11_dehors: 'lisiere',
      s14_guet: 'dormir',
      s16_blessure: 'garrot',
      s17_plan: 'voiture',
      s20_voiture: 'foncer',
      s20b_route: 'tout_raconter',
      s20d_barriere: 'defoncer'
    },
    puzzles: solved('s07_compteur', 's13_cles', 's11d_cache'),
    visits: ['s12_garage', 's11_dehors', 's11c_lisiere'],
    items: ['carte_routiere', 'pistolet_fusee']
  },
  {
    id: 'aube-ensemble',
    characters: ALL,
    votes: {
      ...intro,
      s05_porte: 'barricader',
      s08_choix_piste: 'grenier',
      s11_dehors: 'remise',
      s14_guet: 'tours_de_garde',
      s16_blessure: 'recoudre',
      s17_plan: 'tenir',
      s22_siege: 'souvenirs',
      s22b_heures: 'eteindre',
      s23_escalier: 'retenir'
    },
    puzzles: solved('s07_compteur', 's10_radio', 's11b_barques'),
    visits: ['s09_grenier', 's11_dehors', 's11a_remise'],
    items: ['carnet_anselme', 'corde']
  },
  {
    id: 'veilleur-pris',
    characters: ['jade', 'sacha', 'nora', 'theo'],
    votes: {
      ...chaud,
      s05_porte: 'ouvrir',
      s08_choix_piste: 'garage',
      s11_dehors: 'remise',
      s14_guet: 'tours_de_garde',
      s17_plan: 'piege',
      s27_appat: 'lumiere',
      s29_cave: 'refermer',
      s30_masque: 'garder'
    },
    puzzles: solved('s07_compteur', 's13_cles', 's11b_barques', 's26_trappe'),
    visits: ['s12_garage', 's11_dehors', 's11a_remise'],
    items: ['carte_routiere', 'corde']
  },
  {
    id: 'aube-grise',
    characters: ['camille', 'malo', 'jade', 'sacha', 'nora'],
    votes: {
      ...intro,
      s05_porte: 'se_taire',
      s08_choix_piste: 'grenier',
      s11_dehors: 'remise',
      s14_guet: 'tours_de_garde',
      s16_blessure: 'recoudre',
      s17_plan: 'foret',
      s18c_sentier: 'balise',
      s19_ravin: 'sentier'
    },
    puzzles: { s07_compteur: 'solve', s10_radio: 'timeout', s11b_barques: 'solve' },
    visits: ['s09_grenier', 's11_dehors', 's11a_remise'],
    items: ['carnet_anselme', 'corde']
  }
];

describe('recette : les 7 fins avec la télé et les téléphones', () => {
  it('les plans couvrent les 7 fins et toutes les scènes d’exploration', () => {
    expect(ENDINGS.map((p) => p.id).sort()).toEqual(ADVENTURE.endings.map((e) => e.id).sort());
    const visits = new Set(ENDINGS.flatMap((p) => p.visits));
    for (const id of ['s12_garage', 's09_grenier', 's11_dehors', 's11a_remise', 's11c_lisiere']) {
      expect(visits, id).toContain(id);
    }
  });

  it.each(ENDINGS)(
    'atteint la fin « $id »',
    async (plan) => {
      const game = await startGame(plan.characters);
      const stats = await play(game, plan);
      const ending = ADVENTURE.endings.find((e) => e.id === plan.id);
      expect(game.state.endingId).toBe(plan.id);
      for (const sceneId of plan.visits) expect(game.visited, sceneId).toContain(sceneId);
      for (const itemId of plan.items) expect(game.found, itemId).toContain(itemId);
      const tvText = game.snapshot();
      expect(tvText).toContain(ending.title);
      expect(tvText).toContain('peut relancer');

      // Anti-triche : aucun secret ni indice privé n'est jamais affiché sur la télé.
      const everything = game.screens.map((s) => s.text).join('\n');
      for (const phone of game.phones) {
        for (const secret of phone.getSnapshot().game.secrets) expect(everything).not.toContain(secret.text);
      }

      // Durée : temps minuté par le serveur (mesuré) + réflexion des joueurs (hypothèse),
      // à comparer à la somme des estimatedSeconds des mêmes scènes (mesure du validateur).
      const simulated = stats.automaticMs / 60_000 + stats.thinkingSeconds / 60;
      const declared = [...game.visited].reduce((sum, id) => sum + ADVENTURE.scenes[id].estimatedSeconds, 0) / 60;
      console.info(
        `[durée] ${plan.id} : ${stats.votes} votes, ${stats.puzzles} énigmes, ` +
          `automatique ${(stats.automaticMs / 60_000).toFixed(1)} min, ` +
          `simulée ${simulated.toFixed(1)} min, estimatedSeconds ${declared.toFixed(1)} min`
      );
      expect(simulated, 'durée simulée trop courte').toBeGreaterThanOrEqual(LIMITS.GAME_MIN_SECONDS / 60);
      expect(simulated, 'durée simulée trop longue').toBeLessThanOrEqual(LIMITS.GAME_MAX_SECONDS / 60);
      expect(Math.abs(simulated - declared), 'les deux mesures divergent').toBeLessThanOrEqual(2);

      // Plateforme GameNight (T-45, écran TV de T-46 : src/game/screens/Menu.jsx, MenuLobby) :
      // relancer ramène la salle au menu des jeux, avec les mêmes joueurs. Les trois chaînes
      // ci-dessous n'existent que dans MenuLobby ; l'écran de fin doit avoir disparu et
      // l'ancien salon « Rejoignez la partie » (PreGame.jsx) ne doit plus s'afficher.
      await game.phones[0].restart();
      await game.flush();
      const menu = game.snapshot();
      expect(menu).toContain('Les jeux');
      expect(menu).toContain('Scores de la salle');
      expect(menu).toContain('OK pour lancer');
      // La télé indique quoi faire (remplace « … choisit le jeu sur son téléphone », retiré par T-88) :
      // indication de télécommande DpadHint de Menu.jsx (ligne 228).
      expect(menu).toContain('Flèches : choisir un jeu · OK : lancer');
      expect(menu).not.toContain(ending.title);
      expect(menu).not.toContain('Rejoignez la partie');
    },
    60_000 // parties v2 plus longues : chaque écran intermédiaire est rendu
  );
});

describe('recette : règles et incidents', () => {
  it('égalité (pièce), personne ne vote, passage de narration et pause', async () => {
    const game = await startGame(['nora', 'theo']);
    const [host, guest] = game.phones;

    expect(game.state.phase).toBe('narration');
    const firstScene = game.state.sceneId;
    const firstStep = game.state.stepId;
    expect((await host.skip()).ok).toBe(true);
    await game.flush();
    expect(game.state.stepId).toBeGreaterThan(firstStep);
    expect(firstScene).toBeDefined();

    await game.advanceTo('vote');
    const { voteId } = host.getSnapshot().game.vote;
    const [a, b] = host.getSnapshot().game.vote.choices;
    await host.vote(voteId, a.id);
    await game.flush();
    expect(game.tvText()).toContain('1 vote sur 2');
    expect(game.tvText()).not.toContain(a.label);

    await host.pause();
    await game.flush();
    expect(game.tvText()).toContain('PAUSE');
    expect(game.tvText()).toContain('Mise en pause par Alix');
    t.time.advance(10 * 60_000);
    expect(game.state.phase).toBe('paused');
    await host.resumeGame();
    await game.flush();
    expect(game.tvText()).not.toContain('PAUSE');

    await guest.vote(voteId, b.id);
    await game.flush();
    expect(game.state.voteResult.method).toBe('tie');
    expect(game.tvText()).toContain('Égalité');
    expect(game.tvText()).toContain(a.label);

    await game.advanceTo('narration', 'puzzle');
    await game.advanceTo('vote');
    t.time.advance(game.state.vote.durationMs);
    await game.flush();
    expect(game.state.voteResult.method).toBe('no_vote');
    expect(game.tvText()).toContain("Personne n'a voté");
  }, 30_000);

  it('la télé et un téléphone reprennent leur place après un redémarrage', async () => {
    const game = await startGame(['nora', 'theo']);
    await game.advanceTo('vote');
    const prompt = game.state.vote.prompt;

    // La télé redémarre : même stockage, nouveau contrôleur.
    const storage = game.tv.storage;
    game.tv.destroy();
    const tv = tvClient(storage);
    tv.start();
    await until(() => tv.getSnapshot().game.vote, 'reprise de la télé');
    expect(tv.getSnapshot().screen).toBe('room');
    expect(tv.getSnapshot().joinUrl).toContain(game.code);
    expect(strip(renderToStaticMarkup(createElement(GameScreen, tv.getSnapshot())))).toContain(prompt);

    // Un téléphone recharge sa page.
    const old = game.phones[1];
    const { voteId, choices } = old.getSnapshot().game.vote;
    await old.vote(voteId, choices[0].id);
    old.destroy();
    const back = phoneClient(old.backend, game.code);
    await until(() => back.getSnapshot().game.vote, 'reprise du téléphone');
    expect(back.getSnapshot().game.vote.yourChoiceId).toBe(choices[0].id);
    await until(() => tv.getSnapshot().game.room.players[1].connected, 'pastille revenue');
  }, 30_000);

  it('oublie une salle disparue au lieu de rester bloquée', async () => {
    t = await startTestServer({ catalog });
    const storage = memory();
    storage.setItem('malbrume.tv.room', JSON.stringify({ code: 'ZZZZ', tvToken: 'perime', serverUrl: t.url }));
    const tv = tvClient(storage);
    tv.start();
    await until(() => tv.getSnapshot().screen === 'home', "retour à l'accueil");
    expect(tv.getSnapshot().notice).toContain("n'existe plus");
    expect(storage.getItem('malbrume.tv.room')).toBeNull();
  });
});
