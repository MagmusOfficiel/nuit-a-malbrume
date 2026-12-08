// Contenu de Tournée générale : packages/games/tournee/content/cartes.json (T-48).
// Vérifie le schéma, le nombre de cartes, la répartition par type et par ambiance,
// l'absence de doublons, la variante sans alcool et l'absence de toute obligation de boire.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';

const lire = (relatif) => JSON.parse(readFileSync(new URL(relatif, import.meta.url), 'utf8'));

const contenu = lire('../tournee/content/cartes.json');
const schema = lire('../tournee/content/cartes.schema.json');
const { cartes } = contenu;

const TYPES = ['defi', 'vote', 'jamais', 'minijeu', 'virus'];
const AMBIANCES = ['soft', 'delire', 'epice'];
const SOUS_TYPES = ['categories', 'rimes', 'chiffres'];
const EMPLACEMENTS = ['{joueur1}', '{joueur2}'];

/** Formules qui obligeraient à boire (ou à trop boire) : interdites partout. */
const FORMULES_OBLIGATOIRES = [
  /cul[\s-]sec/i,
  /\boblig/i,
  /\b(doit|dois|doivent|devez|devra|devront)\s+(tous\s+)?boire/i,
  /\bboi(s|t|vent)\s+(tout|toute|tous|le verre|son verre|ton verre|leur verre)/i,
  /\b(finir|finis|finit|finissez|vider|vide|videz)\s+(son|ton|votre|leur|le|les)\s+verres?/i,
  /\bshots?\b/i,
  /\bverre\s+entier/i,
  /\b(deux|trois|quatre|cinq|[2-9])\s+gorgées/i,
  /\bpas le choix\b/i,
  /\binterdit de refuser\b/i
];

/** Mots qui n'ont rien à faire dans une carte, même Épicé (explicite, humiliant ou dangereux). */
const MOTS_INTERDITS = [
  /sex/i,
  /\bnue?s?\b/i,
  /déshabill/i,
  /\bstrip/i,
  /lécher/i,
  /\bseins?\b/i,
  /\bfesses?\b/i,
  /caress/i,
  /\bivre\b/i,
  /\b(soûl|saoul)/i,
  /couteau/i,
  /briquet/i,
  /\bconduire\b/i,
  /humili/i
];

/** Forme comparable d'un texte : minuscules, sans accents, ponctuation ni prénoms. */
function normaliser(texte) {
  return texte
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\{joueur[12]\}/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Liste des cartes dont le texte normalisé existe déjà. */
function doublons(liste) {
  const vues = new Map();
  const trouves = [];
  for (const carte of liste) {
    const cle = normaliser(carte.texte);
    if (vues.has(cle)) trouves.push(`${vues.get(cle)} = ${carte.id}`);
    else vues.set(cle, carte.id);
  }
  return trouves;
}

/** Toutes les formules interdites trouvées dans les champs d'une carte. */
function formulesObligatoires(carte) {
  const trouvees = [];
  for (const champ of ['texte', 'alcool', 'sansAlcool']) {
    for (const motif of FORMULES_OBLIGATOIRES) {
      if (motif.test(carte[champ])) trouvees.push(`${carte.id} (${champ}) : ${motif}`);
    }
  }
  return trouvees;
}

const texteComplet = (carte) => `${carte.texte} ${carte.alcool} ${carte.sansAlcool}`;

describe('Tournée générale : cartes.json', () => {
  it('respecte son JSON Schema', () => {
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    const valider = ajv.compile(schema);
    const ok = valider(contenu);
    expect(valider.errors ?? []).toEqual([]);
    expect(ok).toBe(true);
  });

  it('contient au moins 300 cartes', () => {
    expect(cartes.length).toBeGreaterThanOrEqual(300);
  });

  it('déclare les 5 types et les 3 ambiances, tous utilisés', () => {
    expect(contenu.types.map((t) => t.id).sort()).toEqual([...TYPES].sort());
    expect(contenu.ambiances.map((a) => a.id).sort()).toEqual([...AMBIANCES].sort());
    expect(new Set(cartes.map((c) => c.type))).toEqual(new Set(TYPES));
    expect(new Set(cartes.map((c) => c.ambiance))).toEqual(new Set(AMBIANCES));
  });

  it('chaque type est présent dans chaque ambiance (au moins 15 cartes par case)', () => {
    for (const ambiance of AMBIANCES) {
      for (const type of TYPES) {
        const nombre = cartes.filter((c) => c.ambiance === ambiance && c.type === type).length;
        expect(nombre, `${ambiance} / ${type}`).toBeGreaterThanOrEqual(15);
      }
    }
  });

  it('la répartition reste équilibrée : au moins 50 cartes par type et 90 par ambiance', () => {
    for (const type of TYPES) {
      expect(cartes.filter((c) => c.type === type).length, type).toBeGreaterThanOrEqual(50);
    }
    for (const ambiance of AMBIANCES) {
      expect(cartes.filter((c) => c.ambiance === ambiance).length, ambiance).toBeGreaterThanOrEqual(90);
    }
  });

  it('les trois sortes de mini-jeux (catégories, rimes, chiffres) existent dans chaque ambiance', () => {
    for (const ambiance of AMBIANCES) {
      for (const sousType of SOUS_TYPES) {
        const nombre = cartes.filter((c) => c.ambiance === ambiance && c.sousType === sousType).length;
        expect(nombre, `${ambiance} / ${sousType}`).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('l\'identifiant de chaque carte reprend son ambiance et son type', () => {
    for (const carte of cartes) {
      expect(carte.id.startsWith(`${carte.ambiance}-${carte.type}-`), carte.id).toBe(true);
    }
  });

  it('les identifiants sont uniques', () => {
    const ids = cartes.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('aucune carte n\'est en double (texte comparé sans accents, ponctuation ni prénoms)', () => {
    expect(doublons(cartes)).toEqual([]);
  });

  it('le contrôle des doublons repère un texte identique à la ponctuation ou aux accents près', () => {
    const essai = [
      { id: 'a', texte: '{joueur1} lit : « Je n\'ai jamais raté un train. »' },
      { id: 'b', texte: '{joueur2} lit : Je n\'ai jamais rate un train !' }
    ];
    expect(doublons(essai)).toHaveLength(1);
  });

  it('chaque carte a une variante « Sans alcool » non vide, avec un gage ou des points, sans alcool', () => {
    for (const carte of cartes) {
      expect(typeof carte.sansAlcool, carte.id).toBe('string');
      expect(carte.sansAlcool.trim(), carte.id).not.toBe('');
      expect(/gage|point/i.test(carte.sansAlcool), `${carte.id} : ni gage ni points`).toBe(true);
      expect(/\bboi|gorgée|verre|alcool/i.test(carte.sansAlcool), `${carte.id} : parle de boire`).toBe(false);
    }
  });

  it('chaque conséquence avec alcool laisse le choix : une gorgée OU un gage', () => {
    for (const carte of cartes) {
      expect(/gorgée/i.test(carte.alcool), `${carte.id} : pas de gorgée`).toBe(true);
      expect(/\bou\b/i.test(carte.alcool), `${carte.id} : pas d'alternative`).toBe(true);
      expect(/gage/i.test(carte.alcool), `${carte.id} : pas de gage`).toBe(true);
    }
  });

  it('aucune formule n\'oblige à boire', () => {
    const trouvees = cartes.flatMap(formulesObligatoires);
    expect(trouvees).toEqual([]);
  });

  it('le contrôle des formules repère bien une obligation de boire', () => {
    const piege = { id: 'piege', texte: 'Cul sec !', alcool: 'Tu dois boire ton verre.', sansAlcool: 'Fais un gage.' };
    expect(formulesObligatoires(piege).length).toBeGreaterThanOrEqual(2);
  });

  it('aucune carte, même Épicé, n\'est explicite, humiliante ou dangereuse', () => {
    const trouvees = [];
    for (const carte of cartes) {
      for (const motif of MOTS_INTERDITS) {
        if (motif.test(texteComplet(carte))) trouvees.push(`${carte.id} : ${motif}`);
      }
    }
    expect(trouvees).toEqual([]);
  });

  it('chaque carte nomme au moins un joueur, et seulement avec {joueur1} et {joueur2}', () => {
    for (const carte of cartes) {
      const complet = texteComplet(carte);
      const emplacements = complet.match(/\{[^}]*\}/g) ?? [];
      for (const emplacement of emplacements) {
        expect(EMPLACEMENTS, `${carte.id} : ${emplacement}`).toContain(emplacement);
      }
      expect(complet.includes('{joueur1}'), `${carte.id} : pas de {joueur1}`).toBe(true);
    }
  });

  it('une carte qui cite {joueur2} présente {joueur2} dès son texte', () => {
    for (const carte of cartes) {
      if (`${carte.alcool} ${carte.sansAlcool}`.includes('{joueur2}')) {
        expect(carte.texte.includes('{joueur2}'), carte.id).toBe(true);
      }
    }
  });

  it('une règle virus annonce dans son texte la durée prévue, en nombre de cartes', () => {
    for (const carte of cartes.filter((c) => c.type === 'virus')) {
      expect(carte.texte.includes(`pendant ${carte.duree} cartes`), carte.id).toBe(true);
    }
  });

  it('les textes d\'accueil demandent la majorité et rappellent la modération', () => {
    expect(contenu.accueil.confirmationAge).toBe('Tous les joueurs ont plus de 18 ans');
    expect(contenu.accueil.rappelModeration).toBe('Jouez avec modération, l\'eau compte aussi');
    expect(contenu.accueil.boutonConfirmation.trim()).not.toBe('');
    expect(contenu.accueil.explicationSansAlcool.trim()).not.toBe('');
  });
});
