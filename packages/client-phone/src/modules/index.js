// Registre des écrans téléphone des modules de jeu : { [gameId]: Composant }.
// Propriétés reçues : { view, privateView, me, players, isHost, act(type, data), scores }.
// `privateView` vient de game:private : il ne concerne que ce joueur (afficher les secrets dans
// une SecretCard). L'aventure n'y figure pas : elle garde ses écrans dédiés (src/screens/).
// Un module absent du registre affiche l'écran générique (ModuleScreen.jsx).
export const PHONE_SCREENS = Object.freeze({});
