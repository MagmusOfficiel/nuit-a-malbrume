// Page /download : comment installer l'appli télé GameNight et quelle adresse utiliser.
// HTML statique, sans script ni ressource externe.

export const APP_NAME = 'GameNight';
export const DEFAULT_PUBLIC_URL = 'https://game-night-qnj2.onrender.com';
export const APK_ARTIFACT = 'GameNight';

const escapeHtml = (text) =>
  String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Construit la page. `baseUrl` : adresse publique du serveur (sans / final). */
export function downloadPage(baseUrl = DEFAULT_PUBLIC_URL) {
  const url = escapeHtml(String(baseUrl || DEFAULT_PUBLIC_URL).replace(/\/+$/, ''));
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${APP_NAME} · installer l'appli télé</title>
<style>
  body { margin: 0; padding: 24px; font-family: system-ui, sans-serif; background: #07090c; color: #e8ecef; line-height: 1.5; }
  main { max-width: 640px; margin: 0 auto; }
  h1 { color: #f2a33a; }
  code, .url { font-family: ui-monospace, monospace; background: #151a20; padding: 2px 6px; border-radius: 4px; }
  a { color: #f2a33a; }
  li { margin-bottom: 8px; }
</style>
</head>
<body>
<main>
  <h1>${APP_NAME}</h1>
  <p>La salle de jeux entre amis : la télé affiche le jeu, chaque téléphone sert de manette. Première aventure : « Nuit à Malbrume ». Tout est gratuit.</p>

  <h2>Les téléphones</h2>
  <p>Rien à installer. Ouvrir <a class="url" href="${url}/">${url}</a> dans le navigateur, ou scanner le QR code affiché sur la télé.</p>

  <h2>La télé (Android TV, Google TV, Fire TV)</h2>
  <ol>
    <li>Récupérer le fichier APK : sur GitHub, onglet <strong>Actions</strong>, workflow « APK Android TV », dernière exécution réussie, artefact <code>${APK_ARTIFACT}</code>. Le fichier téléchargé est un <code>.zip</code> qui contient <code>GameNight-debug.apk</code> (ou <code>GameNight-release.apk</code>).</li>
    <li>Installer l'APK sur la télé (sources inconnues autorisées, par exemple avec l'appli « Downloader » ou une clé USB).</li>
    <li>Ouvrir <strong>${APP_NAME}</strong>. Si l'appli demande une adresse, taper <span class="url">${url}</span>.</li>
  </ol>
  <p>L'appli charge le jeu depuis le serveur : les nouveaux jeux apparaissent sans réinstaller l'appli.</p>

  <h2>Sans appli</h2>
  <p>Une télé ou un ordinateur avec un navigateur peut ouvrir <a class="url" href="${url}/tv/">${url}/tv/</a>.</p>

  <h2>Premier lancement</h2>
  <p>L'hébergement gratuit s'endort quand personne ne joue. Le réveil prend environ 50 secondes : la télé affiche « Réveil du serveur… » pendant l'attente.</p>
</main>
</body>
</html>
`;
}
