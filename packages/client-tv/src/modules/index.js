// Registre des écrans télé des modules de jeu : { [gameId]: Composant }.
// Chaque module ajoute ici son écran (propriétés reçues : { view, room, players, scores }).
// L'aventure n'y figure pas : elle garde ses écrans dédiés (src/game/screens/).
// Un module absent du registre affiche l'écran générique (GenericModuleTv).
export const TV_SCREENS = Object.freeze({});
