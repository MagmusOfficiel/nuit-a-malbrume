// Validateur générique : schéma, références de scènes et absence d'impasses.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateAdventure, listAdventureFiles, catalogDir, examplesDir } from '../src/index.js';

const loadMini = () => JSON.parse(readFileSync(join(examplesDir, 'mini-aventure.json'), 'utf8'));
const impasses = (list) => list.filter((e) => e.message.startsWith('impasse')).map((e) => e.path).sort();

describe('validateur générique appliqué au catalogue', () => {
  it.each(listAdventureFiles(catalogDir))('devrait n’avoir ni erreur ni avertissement quand on valide %s', (file) => {
    const result = validateAdventure(JSON.parse(readFileSync(file, 'utf8')));
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });
});

describe('détection des impasses', () => {
  it('devrait refuser une scène qui boucle sur elle-même quand aucune autre sortie n’existe', () => {
    const adv = loadMini();
    adv.scenes.piege = { type: 'narration', lines: [{ text: 'Encore.' }], next: 'piege' };
    adv.scenes.porte.choices[0].next = 'piege';
    const result = validateAdventure(adv);
    expect(result.valid).toBe(false);
    expect(impasses(result.errors)).toEqual(['/scenes/piege']);
  });

  it('devrait refuser toutes les scènes d’un cycle fermé quand il ne mène à aucune fin', () => {
    const adv = loadMini();
    adv.scenes.salle_a = { type: 'narration', lines: [{ text: 'A' }], next: 'salle_b' };
    adv.scenes.salle_b = { type: 'choice', prompt: '?', choices: [{ id: 'retour', label: 'Retour', next: 'salle_a' }] };
    adv.scenes.porte.choices[0].next = 'salle_a';
    expect(impasses(validateAdventure(adv).errors)).toEqual(['/scenes/salle_a', '/scenes/salle_b']);
  });

  it('devrait ignorer une règle placée après le cas par défaut quand elle seule mènerait à une fin', () => {
    const adv = loadMini();
    adv.scenes.piege = { type: 'narration', lines: [{ text: 'Encore.' }], next: [{ scene: 'piege' }, { ending: 'aube' }] };
    adv.scenes.porte.choices[0].next = 'piege';
    expect(impasses(validateAdventure(adv).errors)).toEqual(['/scenes/piege']);
  });

  it('devrait accepter une boucle quand une règle conditionnelle permet d’en sortir', () => {
    const adv = loadMini();
    adv.scenes.guet = {
      type: 'narration',
      lines: [{ text: 'On attend.' }],
      next: [{ when: { menace: { gte: 50 } }, ending: 'aube' }, { scene: 'guet' }]
    };
    adv.scenes.porte.choices[0].next = 'guet';
    expect(impasses(validateAdventure(adv).errors)).toEqual([]);
  });

  it('devrait avertir sans refuser quand la seule sortie est un choix réservé', () => {
    const adv = loadMini();
    adv.scenes.cellier = {
      type: 'choice',
      prompt: '?',
      choices: [
        { id: 'rester', label: 'Rester', next: 'cellier' },
        { id: 'forcer', label: 'Forcer la serrure', onlyFor: 'tom', next: 'coffre' }
      ]
    };
    adv.scenes.porte.choices[0].next = 'cellier';
    const result = validateAdventure(adv);
    expect(result.valid).toBe(true);
    expect(impasses(result.warnings)).toEqual(['/scenes/cellier']);
  });

  it('devrait signaler la référence manquante quand une suite cite une scène supprimée', () => {
    const adv = loadMini();
    delete adv.scenes.coffre;
    const result = validateAdventure(adv);
    expect(result.valid).toBe(false);
    expect(result.errors.some((e) => e.message.includes('coffre'))).toBe(true);
  });
});
