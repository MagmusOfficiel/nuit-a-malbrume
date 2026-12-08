// Point d'entrée du moteur de jeu @malbrume/engine (fonctions pures, sans I/O).
// Contrat : docs/architecture.md §2.1.

export { createRoomState, applyAction } from './engine.js';
export {
  buildSync,
  findPlayer,
  isPlayerAlive,
  roomStatePayload,
  playerStatePayload,
  voteTvView,
  votePlayerView,
  puzzlePublicView,
  puzzlePlayerView,
  inventoryPayload,
  shownItemsPayload,
  expectedVoters,
  choicesForPlayer,
  voteResultPlayerView
} from './views.js';
export { currentSound, menaceTier, AUDIO_DEFAULTS } from './sound.js';
export {
  loadAdventure,
  createCatalog,
  checkPlayable,
  getAdventure,
  listAdventures,
  summarizeAdventure,
  normalizeNext,
  voteDurationMs
} from './adventure.js';
export { evalCondition, countSurvivors, selectAutoEnding, endingMatches } from './conditions.js';
// Moteur de vote réutilisable par tous les modules de jeu (packages/games/*).
export * as vote from './vote.js';
export * from './constants.js';
export * from './phases.js';
