// Point d'entrée des écrans de jeu (TV-01 puis TV-03 à TV-16 de docs/design.md).
// Ils ne sont pas encore dans le dépôt : ce composant l'indique clairement au joueur.
// `serverUrl` est l'origine à passer à Socket.IO ; le serveur est déjà réveillé ici.

export function GameRoot({ serverUrl, native, onChangeUrl, onQuit }) {
  return (
    <main className="screen">
      <h1>Nuit à Malbrume</h1>
      <p role="status">Serveur connecté.</p>
      <p>Les écrans de jeu de la télé ne sont pas encore inclus dans cette version.</p>
      <p className="url">{serverUrl}</p>
      {native && (
        <div className="actions">
          <button type="button" className="mb-focusable primary" data-autofocus onClick={onChangeUrl}>
            Changer l'adresse
          </button>
          <button type="button" className="mb-focusable" onClick={onQuit}>Quitter</button>
        </div>
      )}
    </main>
  );
}
