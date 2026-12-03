// Harnais de test du moteur : horloge et aléa contrôlés, journal des messages.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createRoomState, applyAction, buildSync, createCatalog, PHASES } from '../src/index.js';
import { validateAdventure } from '../../../adventures/src/validate.js';

const here = dirname(fileURLToPath(import.meta.url));

export function readMini() {
  return JSON.parse(readFileSync(join(here, '..', '..', '..', 'adventures', 'examples', 'mini-aventure.json'), 'utf8'));
}

/** Aventure de test couvrant toutes les règles (validée contre le schéma par les tests). */
export function testAdventure() {
  return {
    schemaVersion: 1,
    id: 'test-chalet',
    title: 'Chalet de test',
    summary: 'Aventure de test du moteur.',
    durationMinutes: { min: 1, max: 5 },
    players: { min: 2, max: 4 },
    menace: {
      initial: 0,
      wrongAnswer: 10,
      hintCost: 20,
      thresholds: [{ at: 50, lines: [{ text: 'Palier 50 franchi.' }], effects: [{ setFlag: 'proche' }] }]
    },
    characters: [
      { id: 'a', name: 'Alice', description: 'A' },
      { id: 'b', name: 'Bruno', description: 'B' },
      { id: 'c', name: 'Chloé', description: 'C' },
      { id: 'd', name: 'Dan', description: 'D' }
    ],
    flags: { f1: {}, proche: {}, porte: {} },
    counters: { n: { default: 0 } },
    start: 'intro',
    scenes: {
      intro: {
        type: 'narration',
        title: 'Intro',
        lines: [{ text: 'Ligne 1' }, { text: 'Ligne cachée', condition: { flag: 'f1' } }, { text: 'Ligne 2', speaker: 'a' }],
        onEnter: [{ secret: { to: 'c', text: 'Secret pour C', fallback: 'tv' } }],
        next: 'vote1'
      },
      vote1: {
        type: 'choice',
        prompt: 'Que faire ?',
        choices: [
          { id: 'x', label: 'X', effects: [{ setFlag: 'f1' }], next: 'vote_solo' },
          {
            id: 'y',
            label: 'Y',
            effects: [{ menace: 60 }],
            next: [{ when: { menace: { gte: 50 } }, scene: 'enigme' }, { scene: 'vote_solo' }]
          },
          { id: 'z', label: 'Z réservé à A', onlyFor: 'a', effects: [{ counter: 'n', add: 1 }], next: 'vote_solo' },
          { id: 'w', label: 'W conditionnel', condition: { flag: 'f1' }, next: 'vote_solo' }
        ]
      },
      vote_solo: {
        type: 'choice',
        prompt: 'Bruno décide',
        timerSeconds: 30,
        decidedBy: 'b',
        soloFallback: 'random',
        choices: [
          { id: 's1', label: 'Se sacrifier', effects: [{ kill: '@decider', text: 'Bruno tombe.' }], next: 'enigme' },
          { id: 's2', label: 'Fuir', next: 'enigme' }
        ]
      },
      enigme: {
        type: 'puzzle',
        lines: [{ text: 'Un cadenas.' }],
        puzzle: {
          title: 'Cadenas',
          prompt: 'Code ?',
          answerType: 'code',
          answerLength: 4,
          answers: ['1987'],
          tvClues: [{ text: 'Indice télé' }],
          privateClues: [
            { for: 'a', text: 'Privé A : 19..' },
            { for: 'd', text: 'Privé D : ..87', fallback: 'tv' }
          ],
          timeLimitSeconds: 60,
          hint: { text: "Assemblez l'année.", afterErrors: 3 },
          onSuccess: { lines: [{ text: 'Ouvert.' }], effects: [{ setFlag: 'porte' }], next: { autoEnding: true } },
          onTimeout: { effects: [{ kill: '@all', text: 'Le tueur entre.' }], next: { autoEnding: true } }
        }
      }
    },
    endings: [
      { id: 'massacre', title: 'Massacre', lines: [{ text: 'Personne.' }], survivors: { lte: 0 } },
      { id: 'victoire', title: 'Victoire', lines: [{ text: 'Bravo.' }], condition: { flag: 'porte' }, survivors: { gte: 2 } },
      { id: 'defaut', title: 'Défaut', lines: [{ text: 'Fin.' }] }
    ]
  };
}

/** Aléa scripté : renvoie les valeurs dans l'ordre, puis `fallback`. */
export function scriptedRandom(values = [], fallback = 0) {
  const queue = [...values];
  const fn = () => (queue.length ? queue.shift() : fallback);
  fn.push = (...v) => queue.push(...v);
  return fn;
}

/**
 * Crée une partie pilotable.
 * @param {{ adventures?: object[], random?: () => number }} [opts]
 */
export function makeGame(opts = {}) {
  const adventures = opts.adventures ?? [testAdventure()];
  const catalog = createCatalog(adventures, { validate: validateAdventure });
  const random = opts.random ?? scriptedRandom();
  const g = {
    state: createRoomState({ code: 'KFTR' }),
    now: 1_000_000,
    catalog,
    random,
    log: [],
    last: null,
    env() {
      return { catalog, random: g.random, now: g.now };
    },
    act(type, data = {}) {
      const r = applyAction(g.state, { type, now: g.now, ...data }, g.env());
      if (!r.error) g.state = r.state;
      g.log.push(...r.messages);
      g.last = r;
      return r;
    },
    ok(type, data = {}) {
      const r = g.act(type, data);
      if (r.error) throw new Error(`${type} refusé : ${r.error.code} ${r.error.message}`);
      return r;
    },
    tick(ms) {
      g.now += ms;
    },
    /** Fait expirer le minuteur courant. */
    timeout() {
      if (!g.state.timer) throw new Error(`Pas de minuteur en phase ${g.state.phase}`);
      g.now += g.state.timer.durationMs;
      return g.ok('TIMEOUT', { timerId: g.state.timer.id });
    },
    /** Fait expirer les minuteurs jusqu'à atteindre la phase voulue. */
    until(phase, max = 50) {
      for (let i = 0; i < max && g.state.phase !== phase; i += 1) g.timeout();
      if (g.state.phase !== phase) throw new Error(`Phase ${phase} non atteinte (bloqué en ${g.state.phase})`);
      return g;
    },
    events(name, r = g.last) {
      return r.messages.filter((m) => m.event === name);
    },
    sync(viewer) {
      return buildSync(g.state, viewer, g.env());
    },
    player(id) {
      return g.state.players.find((p) => p.id === id);
    },
    playerOf(characterId) {
      return g.state.players.find((p) => p.characterId === characterId)?.id;
    }
  };
  return g;
}

/**
 * Prépare une partie lancée : n joueurs p1..pn, personnages choisis dans l'ordre (a, b, c…).
 * @param {{ players?: number, characters?: (string|null)[], adventureId?: string } & object} [opts]
 */
export function startedGame(opts = {}) {
  const g = makeGame(opts);
  const n = opts.players ?? 2;
  const chars = opts.characters ?? ['a', 'b', 'c', 'd', 'e', 'f'].slice(0, n);
  for (let i = 1; i <= n; i += 1) g.ok('PLAYER_JOIN', { playerId: `p${i}`, name: `Joueur${i}` });
  g.ok('OPEN_ADVENTURES', { playerId: 'p1' });
  g.ok('SELECT_ADVENTURE', { playerId: 'p1', adventureId: opts.adventureId ?? 'test-chalet' });
  chars.forEach((c, i) => {
    if (c) g.ok('CHOOSE_CHARACTER', { playerId: `p${i + 1}`, characterId: c });
  });
  g.ok('START', { playerId: 'p1' });
  return g;
}

export { PHASES };
