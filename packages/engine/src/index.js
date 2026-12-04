// Point d'entrée du moteur de jeu @malbrume/engine (fonctions pures, sans I/O).
// Contrat : docs/architecture.md §2.1.

export { createRoomState, applyAction } from './engine.js';
export {
  buildSync,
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
export * from './constants.js';
export * from './phases.js';
