// Chargement du catalogue d'aventures depuis adventures/catalog (ou un autre dossier).
// Chaque fichier est validé (JSON Schema + références croisées, puis checkPlayable du moteur).
// Une aventure invalide n'est jamais proposée : elle est ignorée et signalée dans les journaux,
// pour qu'un fichier cassé n'empêche pas les autres aventures d'être jouées.

import { catalogDir, listAdventureFiles, loadAdventureFile, validateAdventure } from '@malbrume/adventures';
import { loadAdventure } from '@malbrume/engine';

/**
 * @param {{ dir?: string, logger?: Pick<Console, 'info'|'warn'|'error'> }} [options]
 * @returns {Map<string, object>} id -> aventure
 */
export function loadServerCatalog({ dir = catalogDir, logger = console } = {}) {
  const catalog = new Map();
  for (const file of listAdventureFiles(dir)) {
    try {
      const adv = loadAdventure(loadAdventureFile(file), { validate: validateAdventure });
      if (catalog.has(adv.id)) throw new Error(`identifiant en double « ${adv.id} »`);
      catalog.set(adv.id, adv);
    } catch (e) {
      logger.error(`[catalogue] Aventure ignorée (${file}) : ${e.message}`);
    }
  }
  if (catalog.size === 0) logger.warn(`[catalogue] Aucune aventure jouable dans ${dir}.`);
  else logger.info(`[catalogue] ${catalog.size} aventure(s) : ${[...catalog.keys()].join(', ')}`);
  return catalog;
}
