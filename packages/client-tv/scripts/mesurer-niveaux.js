// Mesure le niveau de chaque son de assets/sounds (loudness intégrée en LUFS et crête en dBFS)
// avec ffmpeg, et affiche un tableau Markdown avec le niveau effectif (niveau mesuré + volume
// conseillé du manifeste). Usage : node packages/client-tv/scripts/mesurer-niveaux.js
// Nécessite ffmpeg dans le PATH. Aucun shell n'est utilisé.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dossier = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'assets', 'sounds');
const manifeste = JSON.parse(readFileSync(join(dossier, 'sounds.json'), 'utf8'));

function lire(texte, motif) {
  const trouves = [...texte.matchAll(motif)];
  return trouves.length ? Number(trouves[trouves.length - 1][1]) : null;
}

const f = (v) => (v === null ? 'n/a' : v.toFixed(1));
const lignes = [
  '| Repère | Type | Volume conseillé | Loudness (LUFS) | Crête (dBFS) | Niveau effectif (LUFS) |',
  '|---|---|---|---|---|---|'
];

for (const son of manifeste.sons) {
  const r = spawnSync(
    'ffmpeg',
    ['-hide_banner', '-nostats', '-i', join(dossier, son.fichier), '-af', 'ebur128=peak=true', '-f', 'null', '-'],
    { encoding: 'utf8' }
  );
  if (r.error) throw new Error(`ffmpeg est introuvable ou inutilisable : ${r.error.message}`);
  const texte = String(r.stderr ?? '');
  const lufs = lire(texte, /\n\s*I:\s+(-?[\d.]+)\s+LUFS/g);
  const crete = lire(texte, /\n\s*Peak:\s+(-?[\d.]+)\s+dBFS/g);
  const effectif = lufs === null ? null : lufs + 20 * Math.log10((son.volume ?? 100) / 100);
  lignes.push(`| ${son.id} | ${son.type} | ${son.volume} | ${f(lufs)} | ${f(crete)} | ${f(effectif)} |`);
}
console.log(lignes.join('\n'));
