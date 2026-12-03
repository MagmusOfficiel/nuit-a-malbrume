// Point d'entrée du paquet @malbrume/adventures.
// Le catalogue = tous les fichiers adventures/catalog/*.json. Chaque fichier est validé
// au chargement : une aventure invalide n'est jamais proposée aux joueurs.

import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { assertValidAdventure } from './validate.js';

export { schema, schemaPath, validateAdventure, assertValidAdventure, normalizeNext } from './validate.js';

const here = dirname(fileURLToPath(import.meta.url));
export const catalogDir = join(here, '..', 'catalog');
export const examplesDir = join(here, '..', 'examples');

/** Lit et valide un fichier d'aventure. Lève une erreur si le JSON ou le contenu est invalide. */
export function loadAdventureFile(file) {
  let data;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    throw new Error(`Fichier d'aventure illisible ${file} : ${e.message}`);
  }
  assertValidAdventure(data, file);
  return data;
}

/** Liste les fichiers .json d'un dossier (triés). */
export function listAdventureFiles(dir = catalogDir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .sort()
    .map((f) => join(dir, f));
}

/**
 * Charge tout le catalogue. Renvoie une Map id -> aventure.
 * Lève une erreur en cas d'aventure invalide ou d'identifiant en double.
 */
export function loadCatalog(dir = catalogDir) {
  const catalog = new Map();
  for (const file of listAdventureFiles(dir)) {
    const adv = loadAdventureFile(file);
    if (catalog.has(adv.id)) throw new Error(`Identifiant d'aventure en double : ${adv.id}`);
    catalog.set(adv.id, adv);
  }
  return catalog;
}

/** Résumé public d'une aventure, pour l'écran de choix (ne divulgue aucune scène). */
export function summarizeAdventure(adv) {
  return {
    id: adv.id,
    title: adv.title,
    subtitle: adv.subtitle ?? null,
    summary: adv.summary,
    cover: adv.cover ?? null,
    contentWarning: adv.contentWarning ?? null,
    durationMinutes: { ...adv.durationMinutes },
    players: { ...adv.players },
    assignmentModes: adv.settings?.assignmentModes ?? ['random', 'choice'],
    characters: adv.characters.map((c) => ({
      id: c.id,
      name: c.name,
      description: c.description,
      color: c.color ?? null,
      portrait: c.portrait ?? null
    }))
  };
}
