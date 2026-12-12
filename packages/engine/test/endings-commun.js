// Partagé par les fichiers endings*.test.js (voir explore.js pour la simulation).
// La preuve est répartie sur plusieurs fichiers pour que Vitest les exécute en parallèle :
// réunie dans un seul, elle durait à elle seule près de 120 s.
import { it, expect } from 'vitest';
import { listAdventureFiles, loadAdventureFile, catalogDir } from '../../../adventures/src/index.js';
import { explore, combinations } from './explore.js';

// Le JSON impose 6 joueurs exacts pour Malbrume ; la preuve des fins se fait ici par duos et par
// groupes : on lève donc la contrainte de nombre sur une copie en mémoire.
export const catalog = listAdventureFiles(catalogDir)
  .map(loadAdventureFile)
  .map((a) => (a.id === 'nuit-a-malbrume' ? { ...a, players: { min: 2, max: 6 } } : a));
export const malbrume = catalog.find((a) => a.id === 'nuit-a-malbrume');
export const ids = (adv) => adv.characters.map((c) => c.id);

// Liste figée ici : retirer ou renommer une fin dans le JSON doit aussi faire échouer le test.
export const SEPT_FINS = [
  'aube-ensemble',
  'aube-grise',
  'dernier-temoin',
  'massacre',
  'route-de-brume',
  'veilleur-pris',
  'visage-sous-le-masque'
];

export const TIMEOUT = 120_000;

/** Tous les duos de personnages de Nuit à Malbrume. */
export const DUOS = combinations(ids(malbrume), 2);

export async function expectAllEndings(adventure, characters, wanted) {
  const result = await explore(adventure, characters, { wanted });
  const why = result.complete
    ? 'tout l’espace de jeu a été parcouru'
    : `recherche interrompue après ${result.states} états (augmenter maxStates si le scénario a grossi)`;
  expect(result.missing, `${adventure.id} avec ${characters.join(', ')} : fins inatteignables (${why})`).toEqual([]);
  expect([...result.violations]).toEqual([]);
}

/**
 * Déclare un test par duo, pour une tranche de DUOS.
 * L'attribution des personnages peut être aléatoire : chaque duo doit pouvoir tout voir.
 */
export function itDuos(start, end) {
  it.each(DUOS.slice(start, end).map((pair) => [pair.join(' + '), pair]))(
    'devrait atteindre les 7 fins quand 2 joueurs incarnent %s',
    (_, pair) => expectAllEndings(malbrume, pair, SEPT_FINS),
    TIMEOUT
  );
}
