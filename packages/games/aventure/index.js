// Module de jeu « aventure » : Nuit à Malbrume et toute aventure du catalogue (données JSON).
// Il enveloppe le moteur pur @malbrume/engine sans rien lui retirer : votes, actions
// personnelles, énigmes, objets, secrets, son et image restent gérés par le moteur.
//
// Particularité (module « de base », docs/architecture.md §20) : l'état du moteur porte aussi la
// salle (joueurs, hôte, connexions). Sa phase « lobby » sert de menu de la plateforme ; les autres
// modules partagent cette liste de joueurs pendant que le moteur reste au menu.

import {
  createRoomState,
  applyAction,
  buildSync,
  listAdventures,
  isPlayerAlive,
  PHASES,
  RULES
} from '@malbrume/engine';

/** Actions joueur de l'aventure (événements dédiés, docs/protocol.md §5 à §13). */
const PLAYER_ACTIONS = [
  'OPEN_ADVENTURES',
  'BACK',
  'SELECT_ADVENTURE',
  'SET_ASSIGN_MODE',
  'CHOOSE_CHARACTER',
  'START',
  'SKIP',
  'PAUSE',
  'RESUME',
  'RESTART',
  'SOUND_SETTINGS',
  'VOTE',
  'PERSONAL_ACTION',
  'ITEM_EXAMINE',
  'ITEM_SHOW',
  'ANSWER',
  'HINT'
];

/** Points gagnés par un joueur dont le personnage survit jusqu'à la fin. */
export const SURVIVOR_POINTS = 10;

function reduce(state, action, env) {
  return applyAction(state, action, env);
}

/** Applique une suite d'actions ; tout ou rien (premier refus = état d'origine conservé). */
function reduceAll(state, actions, env) {
  let current = state;
  const messages = [];
  for (const action of actions) {
    const r = applyAction(current, action, env);
    if (r.error) return { state, messages: [], error: r.error, ack: null };
    current = r.state;
    messages.push(...r.messages);
  }
  return { state: current, messages, error: null, ack: null };
}

const aventure = {
  id: 'aventure',
  name: 'Aventure',
  description: "Une histoire à choix : la majorité décide, les énigmes se résolvent ensemble, et chaque décision peut coûter une vie.",
  minPlayers: RULES.MIN_PLAYERS,
  maxPlayers: RULES.MAX_PLAYERS,
  menuImage: 'images/nuit-a-malbrume/menu.jpg',

  /**
   * Bornes réelles d'après le catalogue : pour chaque aventure, min = max = nombre de personnages
   * (un joueur par personnage). Plusieurs aventures : plus petit min, plus grand max.
   */
  playerRange({ catalog } = {}) {
    const list = listAdventures(catalog);
    if (list.length === 0) return { min: RULES.MIN_PLAYERS, max: RULES.MAX_PLAYERS };
    return { min: Math.min(...list.map((a) => a.players.min)), max: Math.max(...list.map((a) => a.players.max)) };
  },

  /** Durée d'après le catalogue ({ min, max } en minutes), ou null. */
  durationRange({ catalog } = {}) {
    const list = listAdventures(catalog).filter((a) => a.durationMinutes);
    if (list.length === 0) return null;
    return { min: Math.min(...list.map((a) => a.durationMinutes.min)), max: Math.max(...list.map((a) => a.durationMinutes.max)) };
  },
  /** Module de base : son état porte la salle (voir l'en-tête). */
  base: true,

  /** Réglages proposés à l'hôte : tous facultatifs (sinon choisis sur les écrans de l'aventure). */
  settings({ catalog } = {}) {
    return [
      {
        id: 'adventureId',
        label: 'Aventure',
        type: 'select',
        optional: true,
        options: listAdventures(catalog).map((a) => ({ value: a.id, label: a.title }))
      },
      {
        id: 'assignMode',
        label: 'Personnages',
        type: 'select',
        optional: true,
        options: [
          { value: 'random', label: 'Au hasard' },
          { value: 'choice', label: 'Au choix' }
        ]
      }
    ];
  },

  /** État de salle vide (phase lobby = menu). */
  createRoomState({ code }) {
    return createRoomState({ code });
  },

  /**
   * Lancement depuis le menu : ouvre le choix d'aventure, puis applique les réglages fournis.
   * L'état de départ est l'état de la salle (le moteur porte la liste des joueurs).
   */
  createState({ roomState, settings = {}, hostId, now, random, catalog }) {
    const env = { catalog, random, now };
    const actions = [{ type: 'OPEN_ADVENTURES', playerId: hostId, now }];
    if (settings.adventureId) actions.push({ type: 'SELECT_ADVENTURE', playerId: hostId, adventureId: settings.adventureId, now });
    if (settings.adventureId && settings.assignMode) {
      actions.push({ type: 'SET_ASSIGN_MODE', playerId: hostId, mode: settings.assignMode, now });
    }
    return reduceAll(roomState, actions, env);
  },

  /** Retour au menu : fin de partie (RESTART) ou abandon avant le lancement (BACK). */
  returnToMenu(state, { hostId, now, random, catalog }) {
    const env = { catalog, random, now };
    if (state.phase === PHASES.ENDING) return reduceAll(state, [{ type: 'RESTART', playerId: hostId, now }], env);
    if (state.phase === PHASES.CHARACTER_ASSIGN) {
      return reduceAll(state, [{ type: 'BACK', playerId: hostId, now }, { type: 'BACK', playerId: hostId, now }], env);
    }
    if (state.phase === PHASES.ADVENTURE_SELECT) return reduceAll(state, [{ type: 'BACK', playerId: hostId, now }], env);
    return { state, messages: [], error: { code: 'WRONG_PHASE', message: "Impossible pour l'instant." }, ack: null };
  },

  /** Réducteur complet du moteur (actions joueur, système, minuteurs). */
  reduce,

  /** Actions joueur : chaque type est transmis tel quel au moteur. */
  actions: Object.fromEntries(PLAYER_ACTIONS.map((type) => [type, (state, action, ctx) => reduce(state, { ...action, type }, ctx)])),

  /** Le menu est affiché quand le moteur est au lobby. */
  isMenu(state) {
    return state.phase === PHASES.LOBBY;
  },

  /** Partie en cours (choix d'aventure compris) : de la sortie du menu jusqu'à la fin. */
  isActive(state) {
    return state.phase !== PHASES.LOBBY;
  },

  isOver(state) {
    return state.phase === PHASES.ENDING;
  },

  /** Vue publique (télé) : instantané complet du moteur. */
  publicView(state, ctx = {}) {
    return buildSync(state, { role: 'tv' }, ctx);
  },

  /** Vue privée d'un joueur : ses secrets, indices, inventaire, résultats d'actions. */
  privateView(state, playerId, ctx = {}) {
    return buildSync(state, { role: 'player', playerId }, ctx);
  },

  /** Scores : SURVIVOR_POINTS par joueur dont le personnage a survécu. */
  scores(state) {
    const out = {};
    for (const p of state.players) {
      out[p.id] = p.characterId && isPlayerAlive(state, p) ? SURVIVOR_POINTS : 0;
    }
    return out;
  }
};

export default aventure;
