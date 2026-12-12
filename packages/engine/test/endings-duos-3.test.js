// Cinquième tranche des duos de endings.test.js.
import { describe } from 'vitest';
import { itDuos } from './endings-commun.js';

describe('Nuit à Malbrume : les 7 fins sont atteignables', () => {
  itDuos(12, 15);
});
