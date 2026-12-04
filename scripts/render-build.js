// Étape de construction pour Render (buildCommand : « npm run render:build »).
// Render exécute une seule commande : ce script enchaîne l'installation (devDependencies
// incluses, car Vite est une devDependency du client téléphone) puis la construction des clients.
// Aucune dépendance externe : seulement Node.js 20+.

import { spawnSync } from 'node:child_process';

const npmCli = process.env.npm_execpath;

/** Lance npm avec les arguments donnés ; arrête le script si la commande échoue. */
function runNpm(args) {
  const command = npmCli ? process.execPath : 'npm';
  const commandArgs = npmCli ? [npmCli, ...args] : args;
  console.info(`[render-build] npm ${args.join(' ')}`);
  const result = spawnSync(command, commandArgs, {
    stdio: 'inherit',
    shell: !npmCli && process.platform === 'win32'
  });
  if (result.error) {
    console.error(`[render-build] Échec de lancement : ${result.error.message}`);
    process.exit(1);
  }
  if (result.status !== 0) {
    console.error(`[render-build] Échec : npm ${args.join(' ')} (code ${result.status})`);
    process.exit(result.status ?? 1);
  }
}

runNpm(['install', '--include=dev']);
runNpm(['run', 'build']);
console.info('[render-build] Construction terminée.');
