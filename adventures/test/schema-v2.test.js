// Format d'aventure v2 (T-25) : contexte, variantes, actions personnelles, objets, sons, images, durées.
// Vérifie aussi la rétrocompatibilité : toutes les aventures v1 existantes restent valides.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { schema, validateAdventure, listAdventureFiles, catalogDir, examplesDir } from '../src/index.js';

const here = dirname(fileURLToPath(import.meta.url));
const loadV2 = () => JSON.parse(readFileSync(join(here, 'fixtures', 'v2-complet.json'), 'utf8'));
const messages = (result) => result.errors.map((e) => `${e.path} ${e.message}`).join('\n');

describe('Rétrocompatibilité v1', () => {
  it('le schéma accepte les versions 1 et 2, et refuse les autres', () => {
    expect(schema.properties.schemaVersion.enum).toEqual([1, 2]);
    const adv = loadV2();
    adv.schemaVersion = 3;
    expect(validateAdventure(adv).valid).toBe(false);
  });

  it('les aventures d’exemple en v1 valident toujours', () => {
    const files = listAdventureFiles(examplesDir);
    expect(files.length).toBeGreaterThanOrEqual(2);
    for (const file of files) {
      const adv = JSON.parse(readFileSync(file, 'utf8'));
      expect(adv.schemaVersion, file).toBe(1);
      expect(messages(validateAdventure(adv)), file).toBe('');
    }
  });

  it('le catalogue (réécrit en v2 par T-30) valide sans erreur', () => {
    const files = listAdventureFiles(catalogDir);
    expect(files.length).toBeGreaterThanOrEqual(1);
    for (const file of files) {
      const adv = JSON.parse(readFileSync(file, 'utf8'));
      expect([1, 2], file).toContain(adv.schemaVersion);
      expect(messages(validateAdventure(adv)), file).toBe('');
    }
  });

  it('en v1, context et estimatedSeconds restent facultatifs', () => {
    const adv = JSON.parse(readFileSync(join(examplesDir, 'mini.json'), 'utf8'));
    expect(adv.scenes.escalier.context).toBeUndefined();
    expect(adv.durationMinutes.max).toBeLessThan(45);
    expect(validateAdventure(adv).valid).toBe(true);
  });
});

describe('Aventure v2 de référence', () => {
  it('valide sans erreur', () => {
    const result = validateAdventure(loadV2());
    expect(messages(result)).toBe('');
    expect(result.valid).toBe(true);
  });

  it('exige context sur une scène de choix', () => {
    const adv = loadV2();
    delete adv.scenes.salle.context;
    const result = validateAdventure(adv);
    expect(result.valid).toBe(false);
    expect(messages(result)).toContain('context');
  });

  it('limite le contexte téléphone à une phrase courte (100 caractères)', () => {
    const adv = loadV2();
    adv.scenes.salle.context.phone = 'x'.repeat(101);
    expect(validateAdventure(adv).valid).toBe(false);
  });

  it('exige estimatedSeconds sur chaque scène', () => {
    const adv = loadV2();
    delete adv.scenes.arrivee.estimatedSeconds;
    const result = validateAdventure(adv);
    expect(result.valid).toBe(false);
    expect(messages(result)).toContain('estimatedSeconds');
  });

  it('exige une durée annoncée de 45 à 60 minutes', () => {
    const adv = loadV2();
    adv.durationMinutes = { min: 30, max: 45 };
    expect(validateAdventure(adv).valid).toBe(false);
    adv.durationMinutes = { min: 45, max: 75 };
    expect(validateAdventure(adv).valid).toBe(false);
  });

  it('une variante est soit un libellé, soit un masquage, pas les deux', () => {
    const adv = loadV2();
    adv.scenes.salle.choices[0].variants[0].hidden = true;
    expect(validateAdventure(adv).valid).toBe(false);
    adv.scenes.salle.choices[0].variants[0] = { for: 'tom' };
    expect(validateAdventure(adv).valid).toBe(false);
  });

  it('une action personnelle exige un indice de risque et un mode d’annonce', () => {
    const adv = loadV2();
    delete adv.scenes.salle.personalActions[0].riskHint;
    expect(messages(validateAdventure(adv))).toContain('riskHint');
    const adv2 = loadV2();
    delete adv2.scenes.salle.personalActions[0].outcomes[1].announce;
    expect(messages(validateAdventure(adv2))).toContain('announce');
    const adv3 = loadV2();
    adv3.scenes.salle.personalActions[0].outcomes[1].announce = 'salle';
    expect(validateAdventure(adv3).valid).toBe(false);
  });

  it('accepte la cible @actor dans les effets', () => {
    const adv = loadV2();
    expect(adv.scenes.salle.personalActions[1].outcomes[0].effects[0]).toEqual({ wound: '@actor' });
    expect(validateAdventure(adv).valid).toBe(true);
  });

  it('un indice privé vise un personnage OU le détenteur d’un objet', () => {
    const adv = loadV2();
    adv.scenes.coffre.puzzle.privateClues[0].for = 'ines';
    expect(validateAdventure(adv).valid).toBe(false);
    delete adv.scenes.coffre.puzzle.privateClues[0].for;
    delete adv.scenes.coffre.puzzle.privateClues[0].holderOf;
    expect(validateAdventure(adv).valid).toBe(false);
  });

  it('les repères sonores forment une liste fermée', () => {
    const adv = loadV2();
    adv.scenes.arrivee.sound.sfx = 'sfx_explosion';
    expect(validateAdventure(adv).valid).toBe(false);
    const adv2 = loadV2();
    adv2.scenes.arrivee.sound.ambience = 'sfx_vent';
    expect(validateAdventure(adv2).valid).toBe(false);
    const adv3 = loadV2();
    adv3.sound.menaceMusic[0].cue = 'amb_vent';
    expect(validateAdventure(adv3).valid).toBe(false);
  });

  it('les nouveaux effets et conditions sont reconnus, les inconnus refusés', () => {
    const adv = loadV2();
    adv.scenes.arrivee.onEnter.push({ heal: 'ines' }, { takeItem: 'lampe' });
    adv.endings[1].condition = { any: [{ hasItem: 'carnet' }, { itemShown: 'plaque' }, { wounded: 'lea' }] };
    expect(messages(validateAdventure(adv))).toBe('');
    adv.scenes.arrivee.onEnter.push({ giveItem: 'lampe' });
    expect(validateAdventure(adv).valid).toBe(false);
  });

  it('une clé d’image suit le format des identifiants (pas de chemin)', () => {
    const adv = loadV2();
    adv.scenes.salle.image = 'images/salle.jpg';
    expect(validateAdventure(adv).valid).toBe(false);
  });
});
