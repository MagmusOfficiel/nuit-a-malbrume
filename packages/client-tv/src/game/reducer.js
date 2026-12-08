// État de la télé : réducteur pur, alimenté par les événements du serveur (docs/protocol.md).
// La télé n'a aucune commande de jeu : elle met en scène ce que le serveur a décidé.
// Elle ne mémorise ni choix de vote avant la clôture, ni secret, ni indice privé.

const PRE_GAME = ['lobby', 'adventureSelect', 'characterAssign'];

export const isPreGame = (phase) => PRE_GAME.includes(phase);

/** Données propres à une partie, remises à zéro au retour dans le salon. */
const emptyGame = () => ({
  scene: null,
  line: null,
  vote: null,
  voteResult: null,
  puzzle: null,
  puzzleOutcome: null,
  wrongAnswers: [],
  death: null,
  ending: null,
  pause: null,
  publicSecret: null,
  menaceDelta: null,
  announcements: [], // actions personnelles annoncées à la télé, pour le vote en cours
  items: {}, // objets montrés, par identifiant
  itemShows: [] // file d'affichage des objets montrés : { ...item:shown, until }
});

/** Durée d'affichage d'un objet montré. */
export const ITEM_SHOW_MS = 8000;

const knownItem = ({ itemId, name, description, image }) => ({ itemId, name, description, image });

export const initialState = Object.freeze({
  room: null,
  adventureList: null,
  adventure: null,
  characters: null,
  // Plateforme GameNight (docs/protocol.md §16) : menu, scores cumulés, module actif.
  games: null,
  scores: {},
  lastScores: null, // dernier scores:update (points gagnés à la partie précédente)
  gameState: null, // vue publique du module actif (autre que l'aventure)
  ...emptyGame()
});

/** Phase à représenter : en pause, la phase gelée reste à l'écran sous le calque. */
export function shownPhase(state) {
  if (!state.room) return null;
  return state.room.phase === 'paused' ? state.room.resumePhase : state.room.phase;
}

function withDeadline(block, remainingMs, now) {
  if (!block) return null;
  return { ...block, remainingMs, localDeadline: now + remainingMs };
}

/** Instantané complet (session:sync) : on reconstruit l'écran courant. */
function applySync(state, sync, now) {
  let voteResult = null;
  if (sync.voteResult) {
    const left =
      typeof sync.deadline === 'number' && typeof sync.serverTime === 'number'
        ? Math.max(0, sync.deadline - sync.serverTime)
        : sync.voteResult.durationMs;
    voteResult = { ...sync.voteResult, receivedAt: now - Math.max(0, sync.voteResult.durationMs - left) };
  }
  return {
    ...initialState,
    room: sync.room,
    // Heure du serveur moins heure locale : corrige les minuteurs des modules (échéances serveur).
    clockOffset: typeof sync.serverTime === 'number' && typeof now === 'number' ? sync.serverTime - now : state.clockOffset,
    games: sync.games ?? state.games,
    scores: sync.scores ?? sync.room?.scores ?? {},
    gameState: sync.gameState ?? null,
    adventureList: sync.adventureList?.adventures ?? null,
    adventure: sync.adventure ?? null,
    characters: sync.characters ?? null,
    scene: sync.scene ?? null,
    line: sync.line ?? null,
    vote: withDeadline(sync.vote, sync.vote?.remainingMs, now),
    voteResult,
    puzzle: withDeadline(sync.puzzle, sync.puzzle?.remainingMs, now),
    death: sync.death ?? null,
    ending: sync.ending ?? null,
    pause: sync.pause ?? null,
    // Pas de « .at() » : absent des anciennes WebView visées par le build.
    publicSecret: sync.publicSecrets?.[sync.publicSecrets.length - 1] ?? null,
    announcements: sync.actionAnnouncements ?? [],
    items: Object.fromEntries((sync.shownItems ?? []).map((i) => [i.itemId, knownItem(i)]))
  };
}

/** Un objet déjà à l'écran ou en attente n'est pas ajouté une seconde fois. */
function applyItemShown(s, p, now) {
  const items = { ...s.items, [p.itemId]: knownItem(p) };
  const pending = s.itemShows.filter((e) => e.until > now);
  if (pending.some((e) => e.itemId === p.itemId)) return { ...s, items, itemShows: pending };
  const start = pending.length ? pending[pending.length - 1].until : now;
  return { ...s, items, itemShows: [...pending, { ...p, until: start + ITEM_SHOW_MS }] };
}

function applyPuzzleClue(s, p) {
  if (!samePuzzle(s, p)) return s;
  const known = s.puzzle.tvClues.some((c) => c.text === p.clue.text && c.item === p.clue.item);
  return known ? s : { ...s, puzzle: { ...s.puzzle, tvClues: [...s.puzzle.tvClues, p.clue] } };
}

function applyRoomState(state, room) {
  let next = { ...state, room };
  if (isPreGame(room.phase)) {
    next = { ...next, ...emptyGame() };
    if (room.phase !== 'characterAssign') next = { ...next, characters: null, adventure: null };
  }
  if (room.phase !== 'paused') next = { ...next, pause: null };
  if (room.scores) next = { ...next, scores: room.scores };
  if (room.phase !== 'game') next = { ...next, gameState: null };
  return next;
}

const sameVote = (s, p) => s.vote && s.vote.voteId === p.voteId;
const samePuzzle = (s, p) => s.puzzle && s.puzzle.puzzleId === p.puzzleId;
const patchPuzzle = (s, p, patch) => (samePuzzle(s, p) ? { ...s, puzzle: { ...s.puzzle, ...patch } } : s);

/** Un gestionnaire par événement reçu du serveur : (state, payload, now) => state. */
const SERVER_EVENTS = {
  'session:sync': applySync,
  'room:state': applyRoomState,
  'menu:opened': (s, p) => ({ ...s, games: p.games }),
  'menu:highlight': (s, p) => (s.room ? { ...s, room: { ...s.room, menuHighlight: p.gameId } } : s),
  'scores:update': (s, p) => ({ ...s, scores: p.totals, lastScores: p }),
  'game:state': (s, p) => ({ ...s, gameState: p }),
  'adventure:list': (s, p) => ({ ...s, adventureList: p.adventures }),
  'adventure:selected': (s, p) => ({ ...s, adventure: p.adventure }),
  'character:state': (s, p) => ({ ...s, characters: p }),
  'scene:state': (s, p) => ({
    ...s,
    scene: p,
    line: null,
    vote: null,
    voteResult: null,
    puzzle: null,
    puzzleOutcome: null,
    wrongAnswers: [],
    death: null,
    publicSecret: null,
    announcements: []
  }),
  // Une ligne après une révélation, une énigme ou une mort remplace l'écran précédent.
  'narration:line': (s, p) => ({ ...s, line: p }),
  'secret:public': (s, p) => ({ ...s, publicSecret: { secretId: p.secretId, text: p.text } }),
  'menace:update': (s, p) => (s.room ? { ...s, room: { ...s.room, menace: p.menace }, menaceDelta: p.delta } : s),
  'vote:open': (s, p, now) => ({
    ...s,
    line: null,
    voteResult: null,
    vote: withDeadline(p, p.remainingMs, now),
    announcements: s.announcements.filter((a) => a.voteId === p.voteId)
  }),
  'action:announce': (s, p) =>
    s.announcements.some((a) => a.resultId === p.resultId) ? s : { ...s, announcements: [...s.announcements, p] },
  'item:shown': applyItemShown,
  'puzzle:clue': applyPuzzleClue,
  'vote:progress': (s, p) =>
    sameVote(s, p) ? { ...s, vote: { ...s.vote, voters: p.voters, votedPlayerIds: p.votedPlayerIds } } : s,
  'vote:closed': (s, p) => (sameVote(s, p) ? { ...s, vote: { ...s.vote, closed: true } } : s),
  'vote:result': (s, p, now) => ({ ...s, voteResult: { ...p, receivedAt: now } }),
  'puzzle:open': (s, p, now) => ({
    ...s,
    line: null,
    wrongAnswers: [],
    puzzleOutcome: null,
    puzzle: withDeadline(p, p.remainingMs, now)
  }),
  'puzzle:wrong': (s, p) =>
    samePuzzle(s, p)
      ? { ...s, puzzle: { ...s.puzzle, errors: p.errors }, wrongAnswers: [...s.wrongAnswers, p] }
      : s,
  'puzzle:hintAvailable': (s, p) => patchPuzzle(s, p, { hintAvailable: true, hintCost: p.menaceCost }),
  'puzzle:hint': (s, p) => patchPuzzle(s, p, { hintAvailable: false, hint: p.text }),
  'puzzle:closed': (s, p) => (samePuzzle(s, p) ? { ...s, puzzle: null, puzzleOutcome: p } : s),
  'death:announce': (s, p) => ({ ...s, death: p }),
  'ending:show': (s, p) => ({ ...s, ending: p, itemShows: [] }),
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
  if (action.type === 'reset') return initialState;
  // Liste des jeux reçue dans l'accusé de tv:create (avant tout session:sync).
  if (action.type === 'games') return { ...state, games: action.games };
  const handler = action.type === 'server' ? SERVER_EVENTS[action.event] : null;
  return handler ? handler(state, action.payload, action.now) : state;
}
