// Règle 7 en format v2 : les fins restent atteignables avec le vrai moteur (voir explore.js).
// La preuve pour les 7 fins du catalogue est dans endings.test.js.
import { describe, it, expect } from 'vitest';
import { loadAdventureFile, validateAdventure } from '../../../adventures/src/index.js';
import { fileURLToPath } from 'node:url';
import { explore } from './explore.js';

const fixture = fileURLToPath(new URL('../../../adventures/test/fixtures/v2-complet.json', import.meta.url));
const players = ['ines', 'tom'];

describe('fins d’une aventure v2', () => {
  it('devrait atteindre toutes les fins quand l’aventure est valide', async () => {
    const adv = loadAdventureFile(fixture);
    const result = await explore(adv, players);
    expect(result.missing).toEqual([]);
    expect([...result.violations]).toEqual([]);
  });

  it('devrait signaler la fin quand elle devient impossible, à la validation comme en jeu', async () => {
    const adv = loadAdventureFile(fixture);
    adv.endings[0].survivors = { gte: 4 };
    expect(validateAdventure(adv).errors.map((e) => e.rule)).toEqual(['fins']);
    expect((await explore(adv, players)).missing).toEqual(['radio']);
  });
});
