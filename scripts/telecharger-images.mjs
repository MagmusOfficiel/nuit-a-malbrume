// Télécharge les images générées sur Anifusion dans les bons dossiers du projet.
// Usage, depuis la racine du projet :  node scripts/telecharger-images.mjs
// Les liens de scripts/images-anifusion.json expirent quelques minutes après leur création.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const listFile = path.join(root, 'scripts', 'images-anifusion.json');
const { images, expiresAt } = JSON.parse(fs.readFileSync(listFile, 'utf8'));

if (expiresAt && Date.now() > Date.parse(expiresAt)) {
  console.error(`\n  Les liens ont expiré (${new Date(expiresAt).toLocaleTimeString('fr-FR')}). Demande à Claude un nouveau lot de liens.\n`);
  process.exit(1);
}

let ok = 0;
let ko = 0;
for (const { dest, url } of images) {
  const target = path.join(root, dest);
  if (!target.startsWith(root + path.sep)) { console.error(`  ✘ chemin refusé : ${dest}`); ko++; continue; }
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const buf = Buffer.from(await r.arrayBuffer());
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, buf);
    console.log(`  ✔ ${dest}  (${Math.round(buf.length / 1024)} Ko)`);
    ok++;
  } catch (e) {
    console.error(`  ✘ ${dest} : ${e.message}`);
    ko++;
  }
}
console.log(`\n  ${ok} image(s) téléchargée(s)${ko ? `, ${ko} en échec` : ''}.\n`);
process.exit(ko ? 1 : 0);
