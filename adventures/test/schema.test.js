import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import {
  schema,
  validateAdventure,
  loadCatalog,
  listAdventureFiles,
  catalogDir,
  examplesDir,
  summarizeAdventure,
  normalizeNext
} from '../src/index.js';

const miniPath = join(examplesDir, 'mini-aventure.json');
const loadMini = () => JSON.parse(readFileSync(miniPath, 'utf8'));

function messages(result) {
  return result.errors.map((e) => `${e.path} ${e.message}`).join('\n');
}

// Contrat nu : schema.json seul, sans les vérifications croisées de validateAdventure().
describe('schema.json et examples/mini.json', () => {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  addFormats(ajv);
  const validate = ajv.compile(schema);
  const read = () => JSON.parse(readFileSync(join(examplesDir, 'mini.json'), 'utf8'));

  it('accepte mini.json (2 personnages, 3 scènes, 1 énigme, 2 fins)', () => {
    const adv = read();
    expect(validate(adv), JSON.stringify(validate.errors)).toBe(true);
    expect(adv.characters).toHaveLength(2);
    expect(Object.values(adv.scenes)).toHaveLength(3);
    expect(Object.values(adv.scenes).filter((s) => s.type === 'puzzle')).toHaveLength(1);
    expect(adv.endings).toHaveLength(2);
    expect(validateAdventure(adv)).toEqual({ valid: true, errors: [], warnings: [] });
  });

  it('rejette une variante de mini.json sans champ obligatoire', () => {
    const adv = read();
    delete adv.title;
    expect(validate(adv)).toBe(false);
    expect(validate.errors).toContainEqual(
      expect.objectContaining({ keyword: 'required', params: { missingProperty: 'title' } })
    );
  });
});

describe('JSON Schema des aventures', () => {
  it('valide la mini-aventure d’exemple sans erreur ni avertissement', () => {
    const result = validateAdventure(loadMini());
    expect(messages(result)).toBe('');
    expect(result.valid).toBe(true);
    expect(result.warnings).toEqual([]);
  });

  it('refuse une aventure sans scènes', () => {
    const adv = loadMini();
    delete adv.scenes;
    const result = validateAdventure(adv);
    expect(result.valid).toBe(false);
    expect(messages(result)).toContain('scenes');
  });

  it('refuse une propriété inconnue dans une scène', () => {
    const adv = loadMini();
    adv.scenes.arrivee.boutons = ['A', 'B'];
    const result = validateAdventure(adv);
    expect(result.valid).toBe(false);
    expect(messages(result)).toContain('boutons');
  });

  it('refuse un type de scène inconnu', () => {
    const adv = loadMini();
    adv.scenes.arrivee.type = 'cinematique';
    expect(validateAdventure(adv).valid).toBe(false);
  });

  it('refuse plus de 6 joueurs', () => {
    const adv = loadMini();
    adv.players.max = 7;
    expect(validateAdventure(adv).valid).toBe(false);
  });

  it('refuse une Menace hors de 0 à 100', () => {
    const adv = loadMini();
    adv.menace.initial = 150;
    expect(validateAdventure(adv).valid).toBe(false);
  });

  it('refuse un effet inconnu', () => {
    const adv = loadMini();
    adv.scenes.porte.choices[0].effects.push({ teleport: 'ailleurs' });
    expect(validateAdventure(adv).valid).toBe(false);
  });

  it('refuse une destination qui cite à la fois une scène et une fin', () => {
    const adv = loadMini();
    adv.scenes.arrivee.next = { scene: 'porte', ending: 'aube' };
    expect(validateAdventure(adv).valid).toBe(false);
  });

  it('refuse une énigme sans conséquence d’échec', () => {
    const adv = loadMini();
    delete adv.scenes.coffre.puzzle.onTimeout;
    const result = validateAdventure(adv);
    expect(result.valid).toBe(false);
    expect(messages(result)).toContain('onTimeout');
  });

  it('refuse un compteur modifié avec add et set à la fois', () => {
    const adv = loadMini();
    adv.scenes.porte.choices[2].effects = [{ counter: 'indices', add: 1, set: 2 }];
    expect(validateAdventure(adv).valid).toBe(false);
  });

  it('accepte un minuteur de vote propre à une scène (30 s)', () => {
    const adv = loadMini();
    adv.scenes.porte.timerSeconds = 30;
    expect(validateAdventure(adv).valid).toBe(true);
  });
});

describe('Références croisées', () => {
  it('détecte une scène inexistante', () => {
    const adv = loadMini();
    adv.scenes.arrivee.next = 'grenier';
    const result = validateAdventure(adv);
    expect(result.valid).toBe(false);
    expect(messages(result)).toContain('grenier');
  });

  it('détecte une scène de départ inexistante', () => {
    const adv = loadMini();
    adv.start = 'nulle-part';
    expect(validateAdventure(adv).valid).toBe(false);
  });

  it('détecte une fin inexistante', () => {
    const adv = loadMini();
    adv.scenes.fuite.choices[1].next[0].ending = 'fin-inconnue';
    expect(messages(validateAdventure(adv))).toContain('fin-inconnue');
  });

  it('détecte un personnage inconnu (choix réservé, indice privé, secret, mort)', () => {
    const adv = loadMini();
    adv.scenes.porte.choices[2].onlyFor = 'zoe';
    adv.scenes.coffre.puzzle.privateClues[0].for = 'max';
    adv.scenes.arrivee.onEnter[0].secret.to = 'eve';
    adv.scenes.coffre.puzzle.onTimeout.effects[0].kill = 'bob';
    const text = messages(validateAdventure(adv));
    for (const id of ['zoe', 'max', 'eve', 'bob']) expect(text).toContain(id);
  });

  it('accepte les cibles dynamiques (@random, @decider…)', () => {
    const adv = loadMini();
    adv.scenes.coffre.puzzle.onTimeout.effects[0].kill = '@randomPlayed';
    expect(validateAdventure(adv).valid).toBe(true);
  });

  it('détecte un drapeau ou un compteur non déclaré', () => {
    const adv = loadMini();
    adv.scenes.porte.choices[0].effects.push({ setFlag: 'lampe_allumee' });
    adv.endings[1].condition = { counter: 'cles', gte: 2 };
    const text = messages(validateAdventure(adv));
    expect(text).toContain('lampe_allumee');
    expect(text).toContain('cles');
  });

  it('détecte des identifiants en double', () => {
    const adv = loadMini();
    adv.scenes.porte.choices[1].id = 'barricader';
    adv.endings[2].id = 'aube';
    const text = messages(validateAdventure(adv));
    expect(text).toContain('choix en double');
    expect(text).toContain('fin en double');
  });

  it('exige au moins autant de personnages que de joueurs max', () => {
    const adv = loadMini();
    adv.players.max = 4;
    expect(messages(validateAdventure(adv))).toContain('personnages');
  });

  it('refuse un code d’énigme non numérique', () => {
    const adv = loadMini();
    adv.scenes.coffre.puzzle.answers = ['19A7'];
    expect(validateAdventure(adv).valid).toBe(false);
  });

  it('signale une scène inatteignable (avertissement)', () => {
    const adv = loadMini();
    adv.scenes.cave = { type: 'narration', lines: [{ text: 'Il fait noir.' }], next: 'coffre' };
    const result = validateAdventure(adv);
    expect(result.valid).toBe(true);
    expect(result.warnings.map((w) => w.path)).toContain('/scenes/cave');
  });
});

describe('Catalogue', () => {
  it('toutes les aventures du catalogue sont valides', () => {
    for (const file of listAdventureFiles(catalogDir)) {
      const result = validateAdventure(JSON.parse(readFileSync(file, 'utf8')));
      expect(messages(result), file).toBe('');
    }
    expect(() => loadCatalog()).not.toThrow();
  });

  it('charge un dossier d’aventures et indexe par id', () => {
    const catalog = loadCatalog(examplesDir);
    expect(catalog.get('mini-cabane').title).toBe('La Cabane du garde');
  });

  it('le résumé public ne divulgue pas les scènes', () => {
    const summary = summarizeAdventure(loadMini());
    expect(summary).not.toHaveProperty('scenes');
    expect(summary).not.toHaveProperty('endings');
    expect(summary.characters).toHaveLength(3);
    expect(summary.durationMinutes).toEqual({ min: 5, max: 10 });
  });

  it('normalise le champ next', () => {
    expect(normalizeNext('porte')).toEqual([{ scene: 'porte' }]);
    expect(normalizeNext({ autoEnding: true })).toEqual([{ autoEnding: true }]);
    expect(normalizeNext([{ ending: 'a' }])).toEqual([{ ending: 'a' }]);
  });
});
