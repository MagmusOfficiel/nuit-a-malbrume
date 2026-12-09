// T-77 : optimise les images de assets/images avec sharp (gratuit, dépendance de développement).
// Usage : node scripts/optimiser-images.js        (réécrit les fichiers trop gros ou mal encodés)
// Règles : aucune image au-dessus de 300 Ko ; décors paysage 1280 px de large au plus (écran de télé),
// images carrées 640 px au plus (cartes, portraits : affichées en petit sur le téléphone).
// Un fichier .png est un vrai PNG, un fichier .jpg est un vrai JPEG (le nom ne change jamais).
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const RACINE = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'images');
const LIMITE = 300 * 1024;
const LARGEUR_PAYSAGE = 1280;
const LARGEUR_CARREE = 640;

function fichiers(dossier) {
  const sortie = [];
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) sortie.push(...fichiers(chemin));
    else if (['.jpg', '.png'].includes(extname(nom).toLowerCase())) sortie.push(chemin);
  }
  return sortie;
}

async function encoder(chemin, tampon, largeurMax) {
  const ext = extname(chemin).toLowerCase();
  const base = sharp(tampon).rotate().resize({ width: largeurMax, withoutEnlargement: true });
  if (ext === '.png') {
    // PNG réel : palette 256 couleurs, nettement plus léger qu'un PNG complet pour une illustration.
    return base.png({ compressionLevel: 9, palette: true, quality: 80, effort: 10 }).toBuffer();
  }
  let sortie = null;
  for (const qualite of [78, 70, 62, 54, 46]) {
    sortie = await base.clone().jpeg({ quality: qualite, mozjpeg: true }).toBuffer();
    if (sortie.length <= LIMITE * 0.9) break;
  }
  return sortie;
}

let avant = 0;
let apres = 0;
for (const chemin of fichiers(RACINE)) {
  const tampon = readFileSync(chemin);
  const meta = await sharp(tampon).metadata();
  const attendu = extname(chemin).toLowerCase() === '.png' ? 'png' : 'jpeg';
  const largeurMax = meta.width >= meta.height * 1.2 ? LARGEUR_PAYSAGE : LARGEUR_CARREE;
  const ok = meta.format === attendu && tampon.length <= LIMITE && meta.width <= largeurMax;
  avant += tampon.length;
  if (ok) {
    apres += tampon.length;
    continue;
  }
  const nouveau = await encoder(chemin, tampon, largeurMax);
  writeFileSync(chemin, nouveau);
  apres += nouveau.length;
  console.log(`${chemin.slice(RACINE.length + 1)} : ${Math.round(tampon.length / 1024)} Ko -> ${Math.round(nouveau.length / 1024)} Ko`);
}
console.log(`Total : ${(avant / 1048576).toFixed(1)} Mo -> ${(apres / 1048576).toFixed(1)} Mo`);
