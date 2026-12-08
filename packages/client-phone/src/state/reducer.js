// État du téléphone : réducteur pur, alimenté par les événements du serveur (docs/protocol.md).
// Le serveur décide de tout ; ce fichier ne fait que mémoriser ce qu'il faut afficher.

const PRE_GAME = ['lobby', 'adventureSelect', 'characterAssign'];

/** Données propres à une partie, remises à zéro au retour dans le salon. */
const emptyGame = () => ({
  scene: null,
  vote: null,
  voteResult: null,
  puzzle: null,
  puzzleOutcome: null,
  wrong: null,
  death: null,
  myDeath: null,
  ending: null,
  pause: null,
  skipStepId: null,
  secrets: [],
  unread: [],
  intro: null,
  // v2 : inventaire et actions personnelles, privés à ce joueur.
  inventory: [],
  inventoryNotice: null,
  newItemIds: [],
  actionResults: [],
  // resultId -> 'tell' (je vais en parler) ou 'done' (carte refermée).
  resultChoices: {},
  expiredVoteId: null
});

/** Réglage du son de la télé : propre à la salle, conservé d'une partie à l'autre. */
const DEFAULT_AUDIO = Object.freeze({ volume: 80, muted: false });

export const initialState = Object.freeze({
  playerId: null,
  room: null,
  adventureList: null,
  adventure: null,
  characters: null,
  audio: DEFAULT_AUDIO,
  // Plateforme GameNight (docs/protocol.md §16) : menu, scores cumulés, module actif.
  games: null,
  scores: {},
  lastScores: null,
  gameState: null, // vue publique du module actif
  gamePrivate: null, // vue privée de ce joueur (jamais partagée)
  ...emptyGame()
});

export function findMe(state) {
  return state.room?.players.find((p) => p.id === state.playerId) ?? null;
}

/** Phase à représenter : en pause, la phase gelée reste connue dans room.resumePhase. */
export function isPreGame(phase) {
  return PRE_GAME.includes(phase);
}

/** Échéance locale d'un minuteur : null si rien n'est minuté. */
function withDeadline(block, remainingMs, now) {
  if (!block) return null;
  return { ...block, remainingMs, localDeadline: now + remainingMs };
}

/** Objets pas encore vus dans l'onglet Inventaire. */
function addedItems(state, items) {
  const fresh = items.filter((i) => !state.inventory.some((k) => k.id === i.id)).map((i) => i.id);
  return [...state.newItemIds.filter((id) => items.some((i) => i.id === id)), ...fresh];
}

const patchItem = (state, itemId, patch) => ({
  ...state,
  inventory: state.inventory.map((i) => (i.id === itemId ? { ...i, ...patch } : i))
});

function addSecret(state, secret) {
  if (state.secrets.some((s) => s.secretId === secret.secretId)) return state;
  return { ...state, secrets: [...state.secrets, secret], unread: [...state.unread, secret.secretId] };
}

/** Instantané complet (session:sync) : on reconstruit l'écran courant. */
function applySync(state, sync, now) {
  const sameSeat = state.playerId !== null && state.playerId === sync.you?.playerId && state.room?.code === sync.room.code;
  const secrets = sync.secrets ?? [];
  // Les secrets arrivés pendant une coupure sont présentés comme neufs.
  const missed = sameSeat ? secrets.filter((s) => !state.secrets.some((k) => k.secretId === s.secretId)).map((s) => s.secretId) : [];
  const phase = sync.room.phase;
  let skipStepId = null;
  const frozen = phase === 'paused' ? sync.room.resumePhase : phase;
  if (frozen === 'narration') skipStepId = sync.line?.stepId ?? null;
  if (frozen === 'reveal') skipStepId = sync.voteResult?.stepId ?? null;
  if (frozen === 'death') skipStepId = sync.death?.stepId ?? null;

  let voteResult = null;
  if (sync.voteResult) {
    // Temps déjà écoulé depuis le début de la révélation (pour ne pas rejouer l'attente).
    const left =
      typeof sync.deadline === 'number' && typeof sync.serverTime === 'number'
        ? Math.max(0, sync.deadline - sync.serverTime)
        : sync.voteResult.durationMs;
    voteResult = { ...sync.voteResult, receivedAt: now - Math.max(0, sync.voteResult.durationMs - left) };
  }

  // Résultats d'actions : seuls ceux arrivés pendant une coupure (ou encore ouverts) sont mis en avant.
  const actionResults = sync.actionResults ?? [];
  const resultChoices = {};
  for (const r of actionResults) {
    const known = sameSeat && state.actionResults.some((k) => k.resultId === r.resultId);
    const choice = known ? state.resultChoices[r.resultId] : sameSeat || r.voteId === sync.vote?.voteId ? undefined : 'done';
    if (choice) resultChoices[r.resultId] = choice;
  }
  const inventory = sync.inventory ?? [];

  return {
    ...initialState,
    audio: sync.audio ?? state.audio,
    inventory,
    newItemIds: sameSeat ? addedItems(state, inventory) : [],
    inventoryNotice: sameSeat ? state.inventoryNotice : null,
    actionResults,
    resultChoices,
    playerId: sync.you?.playerId ?? state.playerId,
    room: sync.room,
    // Heure du serveur moins heure locale : corrige les minuteurs des modules (échéances serveur).
    clockOffset: typeof sync.serverTime === 'number' && typeof now === 'number' ? sync.serverTime - now : state.clockOffset,
    games: sync.games ?? state.games,
    scores: sync.scores ?? sync.room?.scores ?? {},
    gameState: sync.gameState ?? null,
    gamePrivate: sync.gamePrivate ?? null,
    adventureList: sync.adventureList?.adventures ?? null,
    adventure: sync.adventure ?? null,
    characters: sync.characters ?? null,
    scene: sync.scene ?? null,
    vote: withDeadline(sync.vote, sync.vote?.remainingMs, now),
    voteResult,
    puzzle: withDeadline(sync.puzzle, sync.puzzle?.remainingMs, now),
    death: sync.death ?? null,
    // L'écran « vous êtes mort » n'est rejoué que si l'annonce est encore en cours.
    myDeath: sync.death && sync.death.playerId === sync.you?.playerId ? sync.death : null,
    ending: sync.ending ?? null,
    pause: sync.pause ?? null,
    skipStepId,
    secrets,
    unread: sameSeat ? [...state.unread.filter((id) => secrets.some((s) => s.secretId === id)), ...missed] : []
  };
}

function applyRoomState(state, room) {
  const previous = state.room?.phase;
  let next = { ...state, room };
  if (isPreGame(room.phase)) {
    // Remise à zéro seulement en sortant d'une partie : au lancement, l'inventaire arrive
    // avant le dernier room:state encore en « characterAssign ».
    if (previous && !isPreGame(previous)) next = { ...next, ...emptyGame() };
    if (room.phase !== 'characterAssign') next = { ...next, characters: null, adventure: null };
  }
  // La partie vient d'être lancée : carte « Vous êtes … ».
  if (previous === 'characterAssign' && !isPreGame(room.phase)) {
    const me = room.players.find((p) => p.id === state.playerId);
    if (me?.characterId) next = { ...next, intro: me.characterId };
  }
  if (room.phase !== 'paused') next = { ...next, pause: null };
  if (room.scores) next = { ...next, scores: room.scores };
  if (room.phase !== 'game') next = { ...next, gameState: null, gamePrivate: null };
  return next;
}

function patchMe(state, patch) {
  if (!state.room) return state;
  const players = state.room.players.map((p) => {
    if (p.id === patch.playerId) {
      return { ...p, name: patch.name, characterId: patch.characterId, alive: patch.alive, isHost: patch.isHost };
    }
    return patch.isHost ? { ...p, isHost: false } : p;
  });
  return { ...state, room: { ...state.room, players } };
}

const sameVote = (state, p) => state.vote && state.vote.voteId === p.voteId;
const samePuzzle = (state, p) => state.puzzle && state.puzzle.puzzleId === p.puzzleId;
const patchPuzzle = (state, p, patch) => (samePuzzle(state, p) ? { ...state, puzzle: { ...state.puzzle, ...patch } } : state);

/** Un gestionnaire par événement reçu du serveur : (state, payload, now) => state. */
const SERVER_EVENTS = {
  'session:sync': applySync,
  'room:state': applyRoomState,
  'player:state': (s, p) => patchMe(s, p),
  'menu:opened': (s, p) => ({ ...s, games: p.games }),
  'menu:highlight': (s, p) => (s.room ? { ...s, room: { ...s.room, menuHighlight: p.gameId } } : s),
  'scores:update': (s, p) => ({ ...s, scores: p.totals, lastScores: p }),
  'game:state': (s, p) => ({ ...s, gameState: p }),
  'game:private': (s, p) => ({ ...s, gamePrivate: p }),
  'adventure:list': (s, p) => ({ ...s, adventureList: p.adventures }),
  'adventure:selected': (s, p) => ({ ...s, adventure: p.adventure }),
  'character:state': (s, p) => ({ ...s, characters: p }),
  'scene:state': (s, p) => ({ ...s, scene: p, vote: null, voteResult: null, puzzle: null, wrong: null, death: null }),
  'narration:line': (s, p) => ({ ...s, skipStepId: p.stepId }),
  'secret:reveal': (s, p) => addSecret(s, { secretId: p.secretId, text: p.text }),
  'menace:update': (s, p) => (s.room ? { ...s, room: { ...s.room, menace: p.menace }, lastMenaceDelta: p.delta } : s),
  'vote:open': (s, p, now) => ({
    ...s,
    voteResult: null,
    puzzleOutcome: null,
    expiredVoteId: null,
    vote: withDeadline(
      { yourChoiceId: null, choices: [], canVote: false, closed: false, context: null, personalActions: [], yourActionId: null, ...p },
      p.remainingMs,
      now
    )
  }),
  'action:result': (s, p) =>
    s.actionResults.some((r) => r.resultId === p.resultId)
      ? s
      : {
          ...s,
          actionResults: [...s.actionResults, p],
          vote: s.vote && s.vote.voteId === p.voteId ? { ...s.vote, yourActionId: p.actionId } : s.vote
        },
  'action:expired': (s, p) => ({
    ...s,
    expiredVoteId: p.voteId,
    vote: sameVote(s, p) ? { ...s.vote, personalActions: [] } : s.vote
  }),
  'inventory:update': (s, p) => ({
    ...s,
    inventory: p.items,
    newItemIds: addedItems(s, p.items),
    inventoryNotice: p.message ?? s.inventoryNotice
  }),
  'audio:set': (s, p) => ({ ...s, audio: { volume: p.volume, muted: p.muted } }),
  'vote:progress': (s, p) =>
    sameVote(s, p) ? { ...s, vote: { ...s.vote, voters: p.voters, votedPlayerIds: p.votedPlayerIds } } : s,
  'vote:closed': (s, p) => (sameVote(s, p) ? { ...s, vote: { ...s.vote, closed: true, canVote: false } } : s),
  'vote:result': (s, p, now) => ({ ...s, voteResult: { ...p, receivedAt: now }, skipStepId: p.stepId }),
  'puzzle:open': (s, p, now) => ({
    ...s,
    wrong: null,
    puzzleOutcome: null,
    puzzle: withDeadline({ privateClues: [], ...p }, p.remainingMs, now)
  }),
  'puzzle:private': (s, p) => patchPuzzle(s, p, { privateClues: p.privateClues }),
  'puzzle:wrong': (s, p, now) =>
    samePuzzle(s, p) ? { ...s, puzzle: { ...s.puzzle, errors: p.errors }, wrong: { ...p, at: now, delta: null } } : s,
  'puzzle:hintAvailable': (s, p) => patchPuzzle(s, p, { hintAvailable: true, hintCost: p.menaceCost }),
  'puzzle:hint': (s, p) => patchPuzzle(s, p, { hintAvailable: false, hint: p.text }),
  'puzzle:closed': (s, p, now) =>
    samePuzzle(s, p) ? { ...s, puzzle: null, wrong: null, puzzleOutcome: { ...p, at: now } } : s,
  'death:announce': (s, p) => ({
    ...s,
    death: p,
    myDeath: p.playerId !== null && p.playerId === s.playerId ? p : s.myDeath,
    skipStepId: p.stepId
  }),
  'ending:show': (s, p) => ({ ...s, ending: p, myDeath: null, unread: [], intro: null, inventoryNotice: null }),
  'game:paused': (s, p) => ({ ...s, pause: p }),
  'game:resumed': (s, p, now) => {
    const next = { ...s, pause: null };
    if (p.phase === 'vote' && s.vote) next.vote = withDeadline(s.vote, p.remainingMs, now);
    if (p.phase === 'puzzle' && s.puzzle) next.puzzle = withDeadline(s.puzzle, p.remainingMs, now);
    if (p.phase === 'reveal' && s.voteResult) next.voteResult = { ...s.voteResult, receivedAt: now };
    return next;
  }
};

export const SERVER_EVENT_NAMES = Object.freeze(Object.keys(SERVER_EVENTS));

export function reducer(state, action) {
  switch (action.type) {
    case 'server': {
      const handler = SERVER_EVENTS[action.event];
      if (!handler) return state;
      const next = handler(state, action.payload, action.now);
      // Le delta de Menace d'une mauvaise réponse arrive juste après puzzle:wrong.
      if (action.event === 'menace:update' && action.payload.reason === 'wrong_answer' && next.wrong) {
        return { ...next, wrong: { ...next.wrong, delta: action.payload.delta } };
      }
      return next;
    }
    case 'joined':
      return { ...state, playerId: action.playerId };
    case 'voted':
      // Accusé « ok » de vote:cast : le choix est enregistré.
      return state.vote && state.vote.voteId === action.voteId
        ? { ...state, vote: { ...state.vote, yourChoiceId: action.choiceId } }
        : state;
    case 'acted':
      return state.vote && state.vote.voteId === action.voteId
        ? { ...state, vote: { ...state.vote, yourActionId: action.actionId } }
        : state;
    case 'resultChoice':
      return { ...state, resultChoices: { ...state.resultChoices, [action.resultId]: action.choice } };
    case 'examined':
      return patchItem(state, action.itemId, { examined: true, examineText: action.examineText });
    case 'shown':
      return patchItem(state, action.itemId, { shown: true });
    case 'inventorySeen':
      return state.newItemIds.length === 0 && state.inventoryNotice === null
        ? state
        : { ...state, newItemIds: [], inventoryNotice: null };
    case 'secretsRead':
      return { ...state, unread: [] };
    case 'dismissDeath':
      return { ...state, myDeath: null };
    case 'dismissIntro':
      return { ...state, intro: null };
    case 'dismissOutcome':
      return { ...state, puzzleOutcome: null };
    case 'reset':
      return initialState;
    default:
      return state;
  }
}
