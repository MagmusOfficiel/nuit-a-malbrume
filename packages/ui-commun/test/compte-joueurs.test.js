// Fonction partagée compteJoueurs (ui-commun/src/jeux.js) : libellé, peutLancer, message.
import { describe, it, expect } from 'vitest';
import { compteJoueurs } from '../src/jeux.js';

describe('compteJoueurs : nombre exact (aventure)', () => {
  it('devrait dire « Il manque 2 joueurs » quand il en manque plusieurs', () => {
    expect(compteJoueurs({ actuel: 4, min: 6, max: 6 })).toEqual({
      libelle: '4/6 joueurs',
      peutLancer: false,
      message: 'Il manque 2 joueurs',
      manque: 2,
      enTrop: 0
    });
  });

  it('devrait dire « Il manque 1 joueur » au singulier quand il en manque un seul', () => {
    const r = compteJoueurs({ actuel: 5, min: 6, max: 6 });
    expect(r.message).toBe('Il manque 1 joueur');
    expect(r.peutLancer).toBe(false);
  });

  it('devrait autoriser le lancement sans message quand le nombre est exact', () => {
    expect(compteJoueurs({ actuel: 6, min: 6, max: 6 })).toEqual({
      libelle: '6/6 joueurs',
      peutLancer: true,
      message: null,
      manque: 0,
      enTrop: 0
    });
  });

  it('devrait dire « 1 joueur en trop » au singulier', () => {
    const r = compteJoueurs({ actuel: 7, min: 6, max: 6 });
    expect(r.message).toBe('1 joueur en trop');
    expect(r.peutLancer).toBe(false);
    expect(r.enTrop).toBe(1);
  });

  it('devrait dire « 2 joueurs en trop » au pluriel', () => {
    expect(compteJoueurs({ actuel: 8, min: 6, max: 6 }).message).toBe('2 joueurs en trop');
  });

  it('devrait afficher 0/6 joueurs quand personne n’est là', () => {
    const r = compteJoueurs({ actuel: 0, min: 6, max: 6 });
    expect(r.libelle).toBe('0/6 joueurs');
    expect(r.message).toBe('Il manque 6 joueurs');
  });
});

describe('compteJoueurs : plage (autres jeux)', () => {
  it('devrait afficher « 3–8 joueurs » et autoriser le lancement dans la plage', () => {
    for (const actuel of [3, 5, 8]) {
      const r = compteJoueurs({ actuel, min: 3, max: 8 });
      expect(r.libelle).toBe('3–8 joueurs');
      expect(r.peutLancer).toBe(true);
      expect(r.message).toBeNull();
    }
  });

  it('devrait compter ce qui manque sous le minimum', () => {
    expect(compteJoueurs({ actuel: 1, min: 3, max: 8 }).message).toBe('Il manque 2 joueurs');
    expect(compteJoueurs({ actuel: 2, min: 3, max: 8 }).message).toBe('Il manque 1 joueur');
  });

  it('devrait compter ce qui dépasse le maximum', () => {
    expect(compteJoueurs({ actuel: 9, min: 3, max: 8 }).message).toBe('1 joueur en trop');
    expect(compteJoueurs({ actuel: 10, min: 3, max: 8 })).toMatchObject({ message: '2 joueurs en trop', peutLancer: false });
  });
});
