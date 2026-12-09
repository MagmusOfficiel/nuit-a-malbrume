// @vitest-environment jsdom
// T-77 : images. Chemins, extensions, orphelins, poids, largeur, poids servi au téléphone, repli.
// Le serveur Render tourne sous Linux : un nom qui diffère d'une seule majuscule ne charge pas.
import { describe, it, expect, afterEach } from 'vitest';
import { createElement } from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { FallbackImage } from '../../ui-commun/src/FallbackImage.jsx';
import { sceneImage, endingImage } from '../../engine/src/sound.js';
import { allImagePaths as loupsImages, roleImagePath } from '../../ui-commun/src/loups.js';
import { allImagePaths as manoirImages } from '../../ui-commun/src/manoir.js';
import { portraitPath, itemImagePath } from '../src/game/assets.js';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const ASSETS = join(RACINE, 'assets');
const LIMITE_OCTETS = 300 * 1024;
const LARGEUR_PAYSAGE = 1280;
const LARGEUR_CARREE = 640;
const BUDGET_TELEPHONE = 3 * 1024 * 1024; // toutes les images que le téléphone peut demander, ensemble

afterEach(cleanup);

function lister(dossier) {
  const sortie = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) sortie.push(...lister(chemin));
    else if (/\.(jpe?g|png|webp|gif)$/i.test(nom)) sortie.push(chemin);
  }
  return sortie;
}

// Chemins relatifs à assets/, avec le nom exact lu sur le disque.
const surDisque = lister(join(ASSETS, 'images')).map((p) => relative(ASSETS, p).split('\\').join('/')).sort();

const aventure = JSON.parse(readFileSync(join(RACINE, 'adventures', 'catalog', 'nuit-a-malbrume.json'), 'utf8'));

// Images demandées par les contenus JSON de l'aventure et par le code des jeux.
const aventureImages = new Set();
const objets = new Set();
const portraits = new Set();
for (const [id, scene] of Object.entries(aventure.scenes)) aventureImages.add(sceneImage(aventure, id, scene).image);
for (const fin of aventure.endings) aventureImages.add(endingImage(aventure, fin).image);
for (const perso of aventure.characters) portraits.add(portraitPath(aventure.id, perso));
for (const objet of aventure.items) objets.add(itemImagePath(aventure.id, objet.image ?? objet.id));
for (const p of [...portraits, ...objets]) aventureImages.add(p);

const loups = loupsImages();
const manoir = manoirImages();
const cartes = manoir.filter((p) => !p.includes('/scenes/'));
const references = new Set([...aventureImages, ...loups, ...manoir]);

// Images volontairement non lues par le code : cartes de menu, décors de l'Imposteur et de Tournée
// générale (sections 10 et 11 de LISTE-IMAGES.md), plan du manoir (le plan est dessiné en SVG) et logo
// (le titre est du texte). Elles sont prêtes pour un futur écran ; toute NOUVELLE image non lue fait échouer le test.
const RESERVE = [
  'images/gamenight/logo.png',
  'images/imposteur/fonds/accueil.jpg',
  'images/imposteur/fonds/revelation.jpg',
  'images/imposteur/fonds/vote.jpg',
  'images/imposteur/menu.jpg',
  'images/loups/menu.jpg',
  'images/manoir/menu.jpg',
  'images/manoir/plan.jpg',
  'images/tournee/fonds/accueil.jpg',
  'images/tournee/fonds/defi.jpg',
  'images/tournee/fonds/vote.jpg',
  'images/tournee/menu.jpg'
];

describe('chemins référencés', () => {
  it('le relevé des références n’est pas vide', () => {
    expect(aventureImages.size).toBe(39 + 7 + 6 + 9);
    expect(loups.length).toBe(15);
    expect(cartes.length).toBe(21);
    expect(manoir.length).toBe(24);
  });

  it('toute image référencée existe sur le disque, avec la même casse et la bonne extension', () => {
    const exacts = new Set(surDisque);
    const minuscules = new Map(surDisque.map((p) => [p.toLowerCase(), p]));
    const manquants = [];
    for (const ref of references) {
      if (exacts.has(ref)) continue;
      const proche = minuscules.get(ref.toLowerCase());
      manquants.push(proche ? `${ref} (casse : le disque a ${proche})` : ref);
    }
    expect(manquants, `Images manquantes : ${manquants.join(', ')}`).toEqual([]);
  });

  it('deux fichiers ne diffèrent jamais seulement par la casse', () => {
    const vus = new Map();
    const doublons = [];
    for (const p of surDisque) {
      const cle = p.toLowerCase();
      if (vus.has(cle)) doublons.push(`${vus.get(cle)} / ${p}`);
      vus.set(cle, p);
    }
    expect(doublons).toEqual([]);
  });

  it('chaque extension correspond au vrai format du fichier', () => {
    const faux = [];
    for (const p of surDisque) {
      const tete = readFileSync(join(ASSETS, p)).subarray(0, 8);
      const png = tete[0] === 0x89 && tete[1] === 0x50 && tete[2] === 0x4e && tete[3] === 0x47;
      const jpg = tete[0] === 0xff && tete[1] === 0xd8 && tete[2] === 0xff;
      const ext = extname(p).toLowerCase();
      if ((ext === '.png' && !png) || (ext === '.jpg' && !jpg) || !['.png', '.jpg'].includes(ext)) faux.push(p);
    }
    expect(faux, `Extension qui ne correspond pas au contenu : ${faux.join(', ')}`).toEqual([]);
  });

  it('les images du téléphone suivent la convention du code (.jpg pour les cartes, .png pour les objets)', () => {
    for (const p of objets) expect(p).toMatch(/\/items\/[a-z0-9_]+\.png$/);
    for (const p of portraits) expect(p).toMatch(/\.jpg$/);
    expect(roleImagePath('loup')).toBe('images/loups/roles/loup.jpg');
    for (const p of cartes) expect(p).toMatch(/\.jpg$/);
  });
});

describe('fichiers orphelins', () => {
  const orphelins = surDisque.filter((p) => !references.has(p));

  it('les seuls fichiers non lus sont ceux de la réserve déclarée', () => {
    expect(orphelins).toEqual([...RESERVE].sort());
  });

  it('la réserve ne contient que des fichiers qui existent', () => {
    for (const p of RESERVE) expect(surDisque, p).toContain(p);
  });
});

describe('LISTE-IMAGES.md : décompte', () => {
  const liste = readFileSync(join(RACINE, 'images', 'LISTE-IMAGES.md'), 'utf8');

  it('le total de 119 entrées vaut les images du disque plus 7 images GameNight hors de assets/images', () => {
    expect(liste).toMatch(/\*\*Total\*\* \| \| \*\*119\*\*/);
    // Section 9.7 : 8 entrées GameNight, dont seul logo.png vit dans assets/images/.
    const horsAssets = ['icon.png', 'icon-foreground.png', 'icon-background.png', 'banner.png', 'banner-1280x720.png', 'gamenight-192.png', 'gamenight-512.png'];
    expect(horsAssets.length).toBe(7);
    expect(surDisque.length + horsAssets.length).toBe(119);
    expect(surDisque.length).toBe(112);
  });

  it('le chiffre de 116 images annoncées n’apparaît dans aucun document du dépôt', () => {
    expect(liste).not.toMatch(/\b116\b/);
  });
});

describe('poids et largeur', () => {
  it('aucune image ne dépasse 300 Ko', () => {
    const lourdes = surDisque.filter((p) => statSync(join(ASSETS, p)).size > LIMITE_OCTETS);
    expect(lourdes, `Plus de 300 Ko : ${lourdes.join(', ')}`).toEqual([]);
  });

  it('la largeur est adaptée à l’écran : 1280 px au plus en paysage, 640 px au plus en carré', async () => {
    const trop = [];
    for (const p of surDisque) {
      const meta = await sharp(join(ASSETS, p)).metadata();
      const max = meta.width >= meta.height * 1.2 ? LARGEUR_PAYSAGE : LARGEUR_CARREE;
      if (meta.width > max) trop.push(`${p} (${meta.width} px)`);
    }
    expect(trop).toEqual([]);
  });

  it('poids servi au téléphone : toutes les images qu’il peut demander tiennent dans 3 Mo', () => {
    const telephone = new Set([...objets, ...cartes,...['loup', 'villageois', 'voyante', 'sorciere', 'chasseur', 'cupidon'].map(roleImagePath)]);
    let total = 0;
    for (const p of telephone) total += statSync(join(ASSETS, p)).size;
    const tousLesFichiers = surDisque.reduce((somme, p) => somme + statSync(join(ASSETS, p)).size, 0);
    console.log(`[poids] téléphone : ${telephone.size} images, ${(total / 1024).toFixed(0)} Ko ; dossier images complet : ${surDisque.length} fichiers, ${(tousLesFichiers / 1048576).toFixed(1)} Mo`);
    expect(telephone.size).toBe(9 + 21 + 6);
    expect(total).toBeLessThan(BUDGET_TELEPHONE);
  });
});

describe('image de repli', () => {
  it('un fichier manquant est remplacé par l’image de repli, sans image cassée', () => {
    const { container } = render(createElement(FallbackImage, { src: '/images/nuit-a-malbrume/scenes/absente.jpg', alt: 'Le salon' }));
    fireEvent.error(container.querySelector('img'));
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByRole('img', { name: 'Le salon (image à venir)' })).toBeTruthy();
  });

  it('un fichier présent s’affiche sans repli', () => {
    const existant = surDisque[0];
    const { container } = render(createElement(FallbackImage, { src: `/${existant}`, alt: 'Décor' }));
    fireEvent.load(container.querySelector('img'));
    expect(screen.getByRole('img', { name: 'Décor' }).hidden).toBe(false);
    expect(screen.queryByRole('img', { name: 'Décor (image à venir)' })).toBeNull();
  });
});
