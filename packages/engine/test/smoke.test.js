import { describe, it, expect } from 'vitest';
import { RULES, ROOM } from '../src/constants.js';

// Test de fumée : vérifie que Vitest tourne et que les constantes du cahier des charges sont celles attendues.
describe('smoke : constantes du moteur', () => {
  it('applique le minuteur de vote de 2 minutes par défaut', () => {
    expect(RULES.VOTE_SECONDS).toBe(120);
  });

  it('accepte de 2 à 6 joueurs et utilise un code de salle à 4 lettres', () => {
    expect(RULES.MIN_PLAYERS).toBe(2);
    expect(RULES.MAX_PLAYERS).toBe(6);
    expect(ROOM.CODE_LENGTH).toBe(4);
  });
});
