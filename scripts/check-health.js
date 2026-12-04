// Vérifie un serveur démarré en local (`npm start`) : affiche le code, les en-têtes utiles
// et le corps de /health, / et /tv/. Sort en 1 si /health ou / ne répond pas 200.
// Usage : node scripts/check-health.js [port]   (défaut : PORT, sinon 3000)
// N'interroge que la machine locale.

const port = Number.parseInt(process.argv[2] ?? process.env.PORT ?? '', 10) || 3000;
const base = `http://127.0.0.1:${port}`;
const MAX_BODY = 600;

let failed = false;

for (const { path, required } of [
  { path: '/health', required: true },
  { path: '/', required: true },
  { path: '/tv/', required: false }
]) {
  console.info(`\n=== GET ${base}${path}`);
  try {
    const res = await fetch(`${base}${path}`, { signal: AbortSignal.timeout(10_000) });
    console.info(`HTTP ${res.status} ${res.statusText}`);
    for (const name of ['content-type', 'content-length', 'access-control-allow-origin']) {
      const value = res.headers.get(name);
      if (value !== null) console.info(`${name}: ${value}`);
    }
    const body = await res.text();
    console.info('');
    console.info(body.length > MAX_BODY ? `${body.slice(0, MAX_BODY)} [corps tronqué]` : body);
    if (required && res.status !== 200) failed = true;
  } catch (error) {
    console.error(`Aucune réponse : ${error.cause?.code ?? error.message}`);
    if (required) failed = true;
  }
}

process.exitCode = failed ? 1 : 0;
