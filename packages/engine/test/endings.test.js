// Preuve automatique d'atteignabilité des fins (voir explore.js) : aucun chemin n'est écrit
// à la main. Les parties scriptées lisibles restent dans malbrume.test.js.
// Les duos sont répartis entre ce fichier et endings-duos-2 à 5 (3 duos chacun) ; les autres
// vérifications sont dans endings-detection.test.js.
import { describe, it, expect } from 'vitest';
import { DUOS, SEPT_FINS, TIMEOUT, expectAllEndings, ids, itDuos, malbrume } from './endings-commun.js';

describe('Nuit à Malbrume : les 7 fins sont atteignables', () => {
  it('devrait déclarer exactement les 7 fins prévues quand on lit l’aventure', () => {
    expect(malbrume.endings.map((e) => e.id).sort()).toEqual(SEPT_FINS);
  });

  // Garde-fou : un personnage de plus créerait des duos qu'aucun fichier ne testerait.
  it('devrait répartir les 15 duos entre les cinq fichiers de 3 duos', () => {
    expect(DUOS).toHaveLength(15);
  });

  itDuos(0, 3);

  it(
    'devrait atteindre les 7 fins quand 6 joueurs incarnent les 6 personnages',
    () => expectAllEndings(malbrume, ids(malbrume), SEPT_FINS),
    TIMEOUT
  );
});
