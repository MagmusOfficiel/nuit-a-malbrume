// Contenu de Meurtre au manoir : packages/games/manoir/content/manoir.json (T-47).
// Vérifie le schéma, les nombres d'éléments, l'unicité, les champs obligatoires,
// la cohérence du plan (portes, départs, passages secrets) et sa connexité.

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';

const lire = (relatif) => JSON.parse(readFileSync(new URL(relatif, import.meta.url), 'utf8'));

const manoir = lire('../manoir/content/manoir.json');
const schema = lire('../manoir/content/manoir.schema.json');
const { plan } = manoir;

const MUR = '#';
const COULOIR = '.';
const VOISINS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

const caseEn = (p, x, y) => (y >= 0 && y < p.cases.length ? p.cases[y][x] : undefined);
const adjacentes = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;

/**
 * Parcours en largeur du plateau. Nœuds : chaque case de couloir (« x,y ») et chaque pièce
 * (« piece:id »). Arêtes : couloirs voisins, portes, et passages secrets si demandé.
 * Renvoie l'ensemble des nœuds atteints depuis `depart`.
 */
function atteignables(p, pieces, depart, { passages = true } = {}) {
  const idParCode = new Map(pieces.map((piece) => [piece.code, piece.id]));
  const aretes = new Map();
  const lier = (a, b) => {
    if (!aretes.has(a)) aretes.set(a, new Set());
    if (!aretes.has(b)) aretes.set(b, new Set());
    aretes.get(a).add(b);
    aretes.get(b).add(a);
  };
  for (let y = 0; y < p.cases.length; y += 1) {
    for (let x = 0; x < p.cases[y].length; x += 1) {
      if (caseEn(p, x, y) !== COULOIR) continue;
      lier(`${x},${y}`, `${x},${y}`);
      for (const [dx, dy] of VOISINS) {
        if (caseEn(p, x + dx, y + dy) === COULOIR) lier(`${x},${y}`, `${x + dx},${y + dy}`);
      }
    }
  }
  for (const piece of pieces) lier(`piece:${piece.id}`, `piece:${piece.id}`);
  for (const porte of p.portes) {
    const code = caseEn(p, porte.case.x, porte.case.y);
    if (idParCode.get(code) === porte.piece && caseEn(p, porte.couloir.x, porte.couloir.y) === COULOIR) {
      lier(`piece:${porte.piece}`, `${porte.couloir.x},${porte.couloir.y}`);
    }
  }
  if (passages) {
    for (const passage of p.passagesSecrets) lier(`piece:${passage.de}`, `piece:${passage.vers}`);
  }
  const vus = new Set([depart]);
  const file = [depart];
  while (file.length > 0) {
    const courant = file.shift();
    for (const suivant of aretes.get(courant) ?? []) {
      if (!vus.has(suivant)) {
        vus.add(suivant);
        file.push(suivant);
      }
    }
  }
  return { vus, tous: [...aretes.keys()] };
}

const uniques = (valeurs) => new Set(valeurs).size === valeurs.length;

describe('Meurtre au manoir : manoir.json', () => {
  it('respecte son JSON Schema', () => {
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    const valider = ajv.compile(schema);
    const ok = valider(manoir);
    expect(valider.errors ?? []).toEqual([]);
    expect(ok).toBe(true);
  });

  it('se situe au manoir Vasseur, à Malbrume', () => {
    expect(manoir.lieu).toMatch(/Vasseur/);
    expect(manoir.lieu).toMatch(/Malbrume/);
  });

  it('contient 6 suspects, 6 armes et 9 pièces', () => {
    expect(manoir.suspects).toHaveLength(6);
    expect(manoir.armes).toHaveLength(6);
    expect(manoir.pieces).toHaveLength(9);
  });

  it('chaque élément a ses champs obligatoires remplis', () => {
    for (const s of manoir.suspects) {
      for (const champ of ['id', 'nom', 'presentation']) expect(s[champ]?.trim(), `${s.id} ${champ}`).toBeTruthy();
      expect(s.couleur?.nom?.trim(), `${s.id} couleur.nom`).toBeTruthy();
      expect(s.couleur?.hex, `${s.id} couleur.hex`).toMatch(/^#[0-9A-Fa-f]{6}$/);
    }
    for (const a of manoir.armes) {
      for (const champ of ['id', 'nom', 'presentation']) expect(a[champ]?.trim(), `${a.id} ${champ}`).toBeTruthy();
    }
    for (const p of manoir.pieces) {
      for (const champ of ['id', 'nom', 'code', 'presentation']) expect(p[champ]?.trim(), `${p.id} ${champ}`).toBeTruthy();
    }
  });

  it('aucun doublon : identifiants, noms, couleurs de pion et codes de pièce', () => {
    const tous = [...manoir.suspects, ...manoir.armes, ...manoir.pieces];
    expect(uniques(tous.map((e) => e.id))).toBe(true);
    expect(uniques(tous.map((e) => e.nom.toLowerCase()))).toBe(true);
    expect(uniques(manoir.suspects.map((s) => s.couleur.hex.toLowerCase()))).toBe(true);
    expect(uniques(manoir.suspects.map((s) => s.couleur.nom.toLowerCase()))).toBe(true);
    expect(uniques(manoir.pieces.map((p) => p.code))).toBe(true);
    if (manoir.victime) {
      expect(manoir.suspects.map((s) => s.id)).not.toContain(manoir.victime.id);
    }
  });

  describe('plan', () => {
    const codes = new Map(manoir.pieces.map((p) => [p.code, p.id]));

    it('la grille a les dimensions annoncées et ne contient que des symboles connus', () => {
      expect(plan.cases).toHaveLength(plan.hauteur);
      for (const ligne of plan.cases) {
        expect(ligne).toHaveLength(plan.largeur);
        for (const c of ligne) expect(c === MUR || c === COULOIR || codes.has(c), `symbole ${c}`).toBe(true);
      }
    });

    it('chaque pièce occupe un bloc de cases d\'un seul tenant', () => {
      for (const piece of manoir.pieces) {
        const cases = [];
        plan.cases.forEach((ligne, y) => [...ligne].forEach((c, x) => {
          if (c === piece.code) cases.push(`${x},${y}`);
        }));
        expect(cases.length, piece.id).toBeGreaterThan(0);
        const ensemble = new Set(cases);
        const vus = new Set([cases[0]]);
        const file = [cases[0]];
        while (file.length > 0) {
          const [x, y] = file.shift().split(',').map(Number);
          for (const [dx, dy] of VOISINS) {
            const cle = `${x + dx},${y + dy}`;
            if (ensemble.has(cle) && !vus.has(cle)) {
              vus.add(cle);
              file.push(cle);
            }
          }
        }
        expect(vus.size, piece.id).toBe(cases.length);
      }
    });

    it('chaque porte relie une case de sa pièce à une case de couloir voisine', () => {
      for (const porte of plan.portes) {
        const libelle = `${porte.piece} (${porte.case.x},${porte.case.y})`;
        expect(codes.get(caseEn(plan, porte.case.x, porte.case.y)), libelle).toBe(porte.piece);
        expect(caseEn(plan, porte.couloir.x, porte.couloir.y), libelle).toBe(COULOIR);
        expect(adjacentes(porte.case, porte.couloir), libelle).toBe(true);
      }
      const cles = plan.portes.map((p) => `${p.case.x},${p.case.y}>${p.couloir.x},${p.couloir.y}`);
      expect(uniques(cles)).toBe(true);
    });

    it('chaque pièce a au moins une porte', () => {
      for (const piece of manoir.pieces) {
        expect(plan.portes.some((p) => p.piece === piece.id), piece.id).toBe(true);
      }
    });

    it('les passages secrets relient deux pièces existantes et distinctes, sans doublon', () => {
      const ids = new Set(manoir.pieces.map((p) => p.id));
      for (const passage of plan.passagesSecrets) {
        expect(ids.has(passage.de), passage.de).toBe(true);
        expect(ids.has(passage.vers), passage.vers).toBe(true);
        expect(passage.de).not.toBe(passage.vers);
      }
      expect(uniques(plan.passagesSecrets.map((p) => [p.de, p.vers].sort().join('|')))).toBe(true);
    });

    it('chaque suspect a une case de départ distincte, sur un couloir', () => {
      const ids = manoir.suspects.map((s) => s.id).sort();
      expect(plan.departs.map((d) => d.suspect).sort()).toEqual(ids);
      for (const d of plan.departs) expect(caseEn(plan, d.x, d.y), d.suspect).toBe(COULOIR);
      expect(uniques(plan.departs.map((d) => `${d.x},${d.y}`))).toBe(true);
    });

    it('le plan est connexe : tout couloir et toute pièce sont atteignables depuis chaque départ', () => {
      for (const d of plan.departs) {
        const { vus, tous } = atteignables(plan, manoir.pieces, `${d.x},${d.y}`);
        const manquants = tous.filter((n) => !vus.has(n));
        expect(manquants, d.suspect).toEqual([]);
      }
    });

    it('le plan reste connexe sans les passages secrets (ils ne sont que des raccourcis)', () => {
      const d = plan.departs[0];
      const { vus, tous } = atteignables(plan, manoir.pieces, `${d.x},${d.y}`, { passages: false });
      expect(tous.filter((n) => !vus.has(n))).toEqual([]);
    });

    it('le contrôle de connexité repère une pièce coupée du reste', () => {
      const sansPorteCave = { ...plan, portes: plan.portes.filter((p) => p.piece !== 'cave') };
      const d = plan.departs[0];
      const { vus } = atteignables(sansPorteCave, manoir.pieces, `${d.x},${d.y}`, { passages: false });
      expect(vus.has('piece:cave')).toBe(false);
    });
  });
});
