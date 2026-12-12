// Registre des modules de jeu (docs/architecture.md §20,docs/protocol.md §16).
// Chaque dossier de packages/games/ contient un index.js dont l'export par défaut respecte le
// contrat ci-dessous. Le serveur vérifie le contrat au chargement : un module invalide est refusé.
//
// Contrat d'un module (tout est pur : ni I/O, ni Date.now(), ni Math.random()) :
//   id            identifiant unique, [a-z0-9-], 1 à 32 caractères
//   name          nom affiché dans le menu
//   description   (facultatif) phrase de présentation
//   minPlayers, maxPlayers   bornes du nombre de joueurs (entiers, 1 ≤ min ≤ max)
//   settings      réglages de l'hôte : tableau, ou fonction ({ catalog }) => tableau
//                 { id, label, type: 'integer'|'select'|'boolean', min?, max?, options?, default?, optional? }
//   createState({ players, settings, hostId, now, random, catalog }) => { state, messages?, error? }
//   actions       { [type]: (state, action, ctx) => { state, messages?, error?, ack? } }
//                 action = { type, playerId, data, now } ; ctx = { players, settings, now, random, catalog }
//   tvActions?    { [type]: (state, action, ctx) => … } actions permises à la télé (tv:action) ;
//                 action.playerId vaut null. Jamais d'information secrète : la télé est publique.
//   onTimeout?(state, timerId, ctx)       minuteur échu (state.timer = { id, durationMs }, state.timerDeadline)
//   onPlayersChanged?(state, ctx)         connexion, absence, départ, changement d'hôte
//   publicView(state, ctx)                vue de la télé et de toute la salle (jamais de secret)
//   privateView(state, playerId, ctx)     vue d'un seul joueur, envoyée à son seul socket (ou null)
//   isOver(state)                         la partie est terminée
//   scores(state, ctx) => { [playerId]: points }  points gagnés pendant la partie
// Messages : { to: 'room' | 'tv' | { playerId }, event, payload }.
//
// Le module « aventure » est le module de base : son état porte aussi la salle (voir son en-tête).

import { readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import aventure from '../../games/aventure/index.js';

const here = dirname(fileURLToPath(import.meta.url));
export const GAMES_DIR = resolve(here, '..', '..', 'games');

export const BASE_GAME_ID = 'aventure';
const ID_RE = /^[a-z0-9-]{1,32}$/;
const SETTING_TYPES = new Set(['integer', 'select', 'boolean']);

/** Vérifie le contrat d'un module ; renvoie la liste des problèmes (vide si conforme). */
export function checkGameModule(mod) {
  const problems = [];
  if (!mod || typeof mod !== 'object') return ['le module doit exporter un objet par défaut'];
  if (typeof mod.id !== 'string' || !ID_RE.test(mod.id)) problems.push('id invalide ([a-z0-9-], 1 à 32 caractères)');
  if (typeof mod.name !== 'string' || mod.name.trim().length === 0) problems.push('name manquant');
  if (!Number.isInteger(mod.minPlayers) || mod.minPlayers < 1) problems.push('minPlayers invalide');
  if (!Number.isInteger(mod.maxPlayers) || mod.maxPlayers < mod.minPlayers) problems.push('maxPlayers invalide');
  if (!Array.isArray(mod.settings) && typeof mod.settings !== 'function') problems.push('settings doit être un tableau ou une fonction');
  if (!mod.actions || typeof mod.actions !== 'object') problems.push('actions manquant');
  else {
    for (const [type, fn] of Object.entries(mod.actions)) {
      if (typeof fn !== 'function') problems.push(`action ${type} : fonction attendue`);
    }
  }
  if (mod.tvActions !== undefined) {
    if (!mod.tvActions || typeof mod.tvActions !== 'object') problems.push('tvActions doit être un objet');
    else {
      for (const [type, fn] of Object.entries(mod.tvActions)) {
        if (typeof fn !== 'function') problems.push(`action télé ${type} : fonction attendue`);
      }
    }
  }
  for (const fn of ['createState', 'publicView', 'privateView', 'isOver', 'scores']) {
    if (typeof mod[fn] !== 'function') problems.push(`${fn} doit être une fonction`);
  }
  for (const fn of ['onTimeout', 'onPlayersChanged']) {
    if (mod[fn] !== undefined && typeof mod[fn] !== 'function') problems.push(`${fn} doit être une fonction`);
  }
  if (mod.base) {
    for (const fn of ['createRoomState', 'reduce', 'returnToMenu', 'isMenu', 'isActive']) {
      if (typeof mod[fn] !== 'function') problems.push(`module de base : ${fn} doit être une fonction`);
    }
  }
  return problems;
}

/**
 * Construit le registre (Map id -> module). Le module de base « aventure » est toujours présent.
 * Lève une erreur pour un module invalide ou un identifiant en double.
 */
export function createRegistry(modules = []) {
  const registry = new Map();
  for (const mod of [aventure, ...modules]) {
    // Le module de base chargé deux fois (import statique + dossier packages/games) n'est gardé qu'une fois.
    if (mod?.base && mod.id === BASE_GAME_ID && registry.has(BASE_GAME_ID)) continue;
    const problems = checkGameModule(mod);
    if (problems.length) throw new Error(`Module de jeu « ${mod?.id ?? '?'} » invalide : ${problems.join(' ; ')}`);
    if (registry.has(mod.id)) {
      if (registry.get(mod.id) === mod) continue;
      throw new Error(`Module de jeu en double : ${mod.id}`);
    }
    if (mod.base && mod.id !== BASE_GAME_ID) throw new Error(`Seul le module « ${BASE_GAME_ID} » peut être le module de base.`);
    registry.set(mod.id, mod);
  }
  return registry;
}

/** Charge les modules de packages/games/* (un dossier = un module, fichier index.js). */
export async function loadGameModules(dir = GAMES_DIR) {
  if (!existsSync(dir)) return [];
  const modules = [];
  const names = readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  for (const name of names) {
    const file = join(dir, name, 'index.js');
    if (!existsSync(file)) continue;
    const imported = await import(pathToFileURL(file).href);
    modules.push(imported.default);
  }
  return modules;
}

/** Registre par défaut : tous les modules de packages/games/ (chargé une fois au démarrage). */
export const defaultGameModules = await loadGameModules();

// ---------------------------------------------------------------------------
// Réglages de l'hôte
// ---------------------------------------------------------------------------

/** Définition des réglages d'un module (tableau), pour un catalogue donné. */
export function settingsDefinition(mod, env = {}) {
  const defs = typeof mod.settings === 'function' ? mod.settings(env) : mod.settings;
  return Array.isArray(defs) ? defs : [];
}

/**
 * Valide les réglages envoyés par l'hôte : clés connues seulement, types et bornes vérifiés,
 * valeurs par défaut appliquées. Renvoie { settings } ou { error }.
 */
export function resolveSettings(mod, raw, env = {}) {
  const defs = settingsDefinition(mod, env);
  const input = raw ?? {};
  if (typeof input !== 'object' || Array.isArray(input)) return { error: 'Réglages invalides.' };
  const known = new Set(defs.map((d) => d.id));
  for (const key of Object.keys(input)) {
    if (!known.has(key)) return { error: `Réglage inconnu : ${String(key).slice(0, 32)}.` };
  }
  const settings = {};
  for (const def of defs) {
    if (!SETTING_TYPES.has(def.type)) return { error: `Réglage ${def.id} mal défini.` };
    const value = input[def.id];
    if (value === undefined || value === null) {
      if (def.default !== undefined) settings[def.id] = def.default;
      else if (!def.optional) return { error: `Réglage manquant : ${def.label ?? def.id}.` };
      continue;
    }
    if (def.type === 'integer') {
      if (!Number.isInteger(value)) return { error: `${def.label ?? def.id} : nombre entier attendu.` };
      if ((def.min !== undefined && value < def.min) || (def.max !== undefined && value > def.max)) {
        return { error: `${def.label ?? def.id} : valeur hors bornes.` };
      }
    } else if (def.type === 'boolean') {
      if (typeof value !== 'boolean') return { error: `${def.label ?? def.id} : oui ou non attendu.` };
    } else if (!(def.options || []).some((o) => o.value === value)) {
      return { error: `${def.label ?? def.id} : valeur non proposée.` };
    }
    settings[def.id] = value;
  }
  return { settings };
}

/**
 * Bornes réelles du nombre de joueurs d'un module. Le module de base les tire du catalogue
 * (aventure : un joueur par personnage, min = max) ; les autres gardent leurs bornes fixes.
 */
export function playerRange(mod, env = {}) {
  if (typeof mod.playerRange === 'function') {
    const range = mod.playerRange(env);
    if (range && Number.isInteger(range.min) && Number.isInteger(range.max)) return { min: range.min, max: range.max };
  }
  return { min: mod.minPlayers, max: mod.maxPlayers };
}

/** Durée affichable d'un module : « 30–45 min », « 20 min », ou null si inconnue. */
export function durationLabel(mod, env = {}) {
  const d = typeof mod.durationRange === 'function' ? mod.durationRange(env) : mod.durationMinutes;
  if (!d || !Number.isFinite(d.min) || !Number.isFinite(d.max)) return null;
  return d.min === d.max ? `${d.min} min` : `${d.min}–${d.max} min`;
}

/** Entrée du menu (sans fonction) : ce que voient la télé et les téléphones. */
export function menuEntry(mod, env = {}) {
  const range = playerRange(mod, env);
  return {
    id: mod.id,
    name: mod.name,
    description: mod.description ?? null,
    minPlayers: range.min,
    maxPlayers: range.max,
    duration: durationLabel(mod, env),
    image: mod.menuImage ?? null,
    settings: settingsDefinition(mod, env).map((d) => ({
      id: d.id,
      label: d.label ?? d.id,
      type: d.type,
      min: d.min ?? null,
      max: d.max ?? null,
      options: d.options ? d.options.map((o) => ({ value: o.value, label: o.label ?? String(o.value) })) : null,
      default: d.default ?? null,
      optional: Boolean(d.optional)
    }))
  };
}
