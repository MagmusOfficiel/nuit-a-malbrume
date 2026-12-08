// Contenu de L'Imposteur : packages/games/imposteur/content/mots.json (T-47).
// Vérifie le schéma, le nombre de paires, les champs obligatoires et l'absence de doublons,
// y compris une paire inversée (civil et imposteur échangés).

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';

const lire = (relatif) => JSON.parse(readFileSync(new URL(relatif, import.meta.url), 'utf8'));

const mots = lire('../imposteur/content/mots.json');
const schema = lire('../imposteur/content/mots.schema.json');

const DIFFICULTES = ['facile', 'moyen', 'difficile'];

/** Forme comparable d'un mot : minuscules, sans accents ni espaces superflus. */
function normaliser(mot) {
  return mot
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/œ/g, 'oe')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Clé d'une paire indépendante de l'ordre : « a|b » et « b|a » donnent la même clé. */
function clePaire(paire) {
  return [normaliser(paire.civil), normaliser(paire.imposteur)].sort().join('|');
}

/** Liste des paires en doublon (même clé, dans un sens ou dans l'autre). */
function doublons(paires) {
  const vues = new Map();
  const trouves = [];
  for (const paire of paires) {
    const cle = clePaire(paire);
    if (vues.has(cle)) trouves.push(`${vues.get(cle)} = ${paire.id} (${cle})`);
    else vues.set(cle, paire.id);
  }
  return trouves;
}

describe('L\'Imposteur : mots.json', () => {
  it('respecte son JSON Schema', () => {
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    const valider = ajv.compile(schema);
    const ok = valider(mots);
    expect(valider.errors ?? []).toEqual([]);
    expect(ok).toBe(true);
  });

  it('contient au moins 200 paires', () => {
    expect(mots.paires.length).toBeGreaterThanOrEqual(200);
  });

  it('chaque paire a ses champs obligatoires remplis', () => {
    for (const paire of mots.paires) {
      for (const champ of ['id', 'theme', 'civil', 'imposteur', 'difficulte']) {
        expect(typeof paire[champ], `${paire.id} : ${champ}`).toBe('string');
        expect(paire[champ].trim(), `${paire.id} : ${champ}`).not.toBe('');
        expect(paire[champ], `${paire.id} : espaces superflus dans ${champ}`).toBe(paire[champ].trim());
      }
      expect(DIFFICULTES).toContain(paire.difficulte);
    }
  });

  it('chaque thème est déclaré dans « themes » et chaque thème déclaré est utilisé', () => {
    const declares = new Set(mots.themes);
    const utilises = new Set(mots.paires.map((p) => p.theme));
    for (const theme of utilises) expect(declares.has(theme), theme).toBe(true);
    for (const theme of declares) expect(utilises.has(theme), theme).toBe(true);
  });

  it('les trois difficultés sont représentées, avec au moins 30 paires chacune', () => {
    for (const niveau of DIFFICULTES) {
      const nombre = mots.paires.filter((p) => p.difficulte === niveau).length;
      expect(nombre, niveau).toBeGreaterThanOrEqual(30);
    }
  });

  it('les identifiants sont uniques', () => {
    const ids = mots.paires.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('le mot civil et le mot imposteur diffèrent dans chaque paire', () => {
    for (const paire of mots.paires) {
      expect(normaliser(paire.civil), paire.id).not.toBe(normaliser(paire.imposteur));
    }
  });

  it('aucune paire n\'est en double, même inversée', () => {
    expect(doublons(mots.paires)).toEqual([]);
  });

  it('le contrôle des doublons repère bien une paire inversée ou mal accentuée', () => {
    const essai = [
      { id: 'a', civil: 'plage', imposteur: 'piscine' },
      { id: 'b', civil: 'Piscine', imposteur: 'plage' },
      { id: 'c', civil: 'cafe', imposteur: 'thé' },
      { id: 'd', civil: 'café', imposteur: 'the' }
    ];
    expect(doublons(essai)).toHaveLength(2);
  });
});
