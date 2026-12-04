// Chargement et validation d'une aventure, côté moteur.
// Le moteur ne dépend d'aucun autre paquet (voir docs/architecture.md §2) : la validation
// complète contre adventures/schema.json est INJECTÉE (option `validate`, en pratique
// validateAdventure() de @malbrume/adventures). En complément, le moteur vérifie toujours
// les invariants dont il a besoin pour jouer sans planter (checkPlayable).

import { RULES } from './constants.js';

/** Normalise le champ « next » en liste de règles { when?, scene? | ending? | autoEnding? }. */
export function normalizeNext(next) {
  if (next === undefined || next === null) return [];
  if (typeof next === 'string') return [{ scene: next }];
  if (Array.isArray(next)) return next;
  return [next];
}

function isObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/**
 * Vérifications minimales nécessaires au moteur. Renvoie la liste des erreurs
 * ({ path, message }) ; vide si l'aventure est jouable.
 */
export function checkPlayable(adv) {
  const errors = [];
  const err = (path, message) => errors.push({ path, message });
  if (!isObject(adv)) {
    err('/', 'une aventure doit être un objet JSON');
    return errors;
  }
  if (typeof adv.id !== 'string' || adv.id.length === 0) err('/id', 'identifiant manquant');
  if (!Array.isArray(adv.characters) || adv.characters.length < 2) err('/characters', 'au moins 2 personnages');
  if (!isObject(adv.players)) err('/players', 'bornes de joueurs manquantes');
  if (!isObject(adv.scenes)) {
    err('/scenes', 'scènes manquantes');
    return errors;
  }
  if (!Array.isArray(adv.endings) || adv.endings.length === 0) err('/endings', 'au moins une fin');
  if (!adv.scenes[adv.start]) err('/start', `scène de départ inconnue « ${adv.start} »`);

  const sceneIds = new Set(Object.keys(adv.scenes));
  const endingIds = new Set((adv.endings || []).map((e) => e.id));
  const checkNext = (path, next) => {
    const rules = normalizeNext(next);
    if (rules.length === 0) err(path, 'suite manquante');
    rules.forEach((r) => {
      if (r.scene !== undefined && !sceneIds.has(r.scene)) err(path, `scène inconnue « ${r.scene} »`);
      if (r.ending !== undefined && !endingIds.has(r.ending)) err(path, `fin inconnue « ${r.ending} »`);
    });
  };
  for (const [id, scene] of Object.entries(adv.scenes)) {
    const base = `/scenes/${id}`;
    if (scene.type === 'narration') checkNext(`${base}/next`, scene.next);
    else if (scene.type === 'choice') {
      if (!Array.isArray(scene.choices) || scene.choices.length === 0) err(`${base}/choices`, 'aucun choix');
      else scene.choices.forEach((c, i) => checkNext(`${base}/choices/${i}/next`, c.next));
    } else if (scene.type === 'puzzle') {
      const pz = scene.puzzle;
      if (!isObject(pz) || !Array.isArray(pz.answers) || pz.answers.length === 0) {
        err(`${base}/puzzle`, 'énigme sans réponse');
      } else {
        checkNext(`${base}/puzzle/onSuccess/next`, pz.onSuccess?.next);
        checkNext(`${base}/puzzle/onTimeout/next`, pz.onTimeout?.next);
      }
    } else err(`${base}/type`, `type de scène inconnu « ${scene.type} »`);
  }
  return errors;
}

/**
 * Charge une aventure (texte JSON ou objet déjà parsé), la valide et renvoie une copie.
 * @param {string|object} input
 * @param {{ validate?: (adv: object) => { valid: boolean, errors: {path:string,message:string}[] } }} [options]
 *   validate : validateur complet (JSON Schema + références croisées), ex. validateAdventure().
 * @throws {Error} si le JSON est illisible ou l'aventure invalide.
 */
export function loadAdventure(input, options = {}) {
  let adv;
  if (typeof input === 'string') {
    try {
      adv = JSON.parse(input);
    } catch (e) {
      throw new Error(`Aventure illisible : ${e.message}`);
    }
  } else {
    adv = structuredClone(input);
  }
  const label = isObject(adv) && adv.id ? adv.id : 'aventure';
  const format = (errors) => errors.map((e) => `  - ${e.path} : ${e.message}`).join('\n');
  if (typeof options.validate === 'function') {
    const result = options.validate(adv);
    if (!result || !result.valid) {
      throw new Error(`Aventure « ${label} » invalide :\n${format(result?.errors || [])}`);
    }
  }
  const errors = checkPlayable(adv);
  if (errors.length > 0) throw new Error(`Aventure « ${label} » injouable :\n${format(errors)}`);
  return adv;
}

/** Construit un catalogue (Map id -> aventure) à partir d'une liste d'aventures. */
export function createCatalog(adventures, options = {}) {
  const catalog = new Map();
  for (const input of adventures) {
    const adv = loadAdventure(input, options);
    if (catalog.has(adv.id)) throw new Error(`Identifiant d'aventure en double : ${adv.id}`);
    catalog.set(adv.id, adv);
  }
  return catalog;
}

/** Lit une aventure dans un catalogue (Map ou objet simple). */
export function getAdventure(catalog, id) {
  if (!catalog || id === null || id === undefined) return null;
  if (catalog instanceof Map) return catalog.get(id) ?? null;
  return Object.prototype.hasOwnProperty.call(catalog, id) ? catalog[id] : null;
}

/** Liste les aventures d'un catalogue (Map ou objet simple). */
export function listAdventures(catalog) {
  if (!catalog) return [];
  if (catalog instanceof Map) return [...catalog.values()];
  return Object.values(catalog);
}

/** Résumé public d'une aventure (même forme que summarizeAdventure de @malbrume/adventures). */
export function summarizeAdventure(adv) {
  return {
    id: adv.id,
    title: adv.title,
    subtitle: adv.subtitle ?? null,
    summary: adv.summary ?? null,
    cover: adv.cover ?? null,
    contentWarning: adv.contentWarning ?? null,
    durationMinutes: adv.durationMinutes ? { ...adv.durationMinutes } : null,
    players: { ...adv.players },
    assignmentModes: assignmentModes(adv),
    // Repères de la jauge (TV) : seulement les valeurs, jamais les effets des paliers.
    menaceThresholds: (adv.menace?.thresholds || []).map((t) => t.at).filter((at) => typeof at === 'number'),
    characters: adv.characters.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description ?? null,
      color: c.color ?? null,
      portrait: c.portrait ?? null
    }))
  };
}

export function assignmentModes(adv) {
  return adv.settings?.assignmentModes ?? ['random', 'choice'];
}

/** Durée d'un vote en ms : timerSeconds de la scène, sinon settings.voteSeconds, sinon 120 s. */
export function voteDurationMs(adv, scene) {
  const seconds = scene?.timerSeconds ?? adv.settings?.voteSeconds ?? RULES.VOTE_SECONDS;
  return seconds * 1000;
}
