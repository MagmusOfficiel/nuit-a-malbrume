// Valide les aventures : node adventures/scripts/validate.js [fichier.json ...]
// Sans argument : valide tout adventures/catalog/ et adventures/examples/.
import { readFileSync } from 'node:fs';
import { validateAdventure, listAdventureFiles, catalogDir, examplesDir } from '../src/index.js';

const files = process.argv.slice(2);
const targets = files.length > 0 ? files : [...listAdventureFiles(catalogDir), ...listAdventureFiles(examplesDir)];

let failed = 0;
for (const file of targets) {
  let data;
  try {
    data = JSON.parse(readFileSync(file, 'utf8'));
  } catch (e) {
    console.error(`✗ ${file} : JSON illisible (${e.message})`);
    failed += 1;
    continue;
  }
  const { valid, errors, warnings } = validateAdventure(data);
  console.log(`${valid ? '✓' : '✗'} ${file}`);
  for (const e of errors) console.log(`    erreur  ${e.path} : ${e.message}`);
  for (const w of warnings) console.log(`    attention ${w.path} : ${w.message}`);
  if (!valid) failed += 1;
}

if (targets.length === 0) console.log('Aucune aventure à valider.');
process.exitCode = failed > 0 ? 1 : 0;
