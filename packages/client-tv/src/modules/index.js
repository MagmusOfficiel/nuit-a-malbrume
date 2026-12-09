// Registre des écrans télé des modules de jeu : { [gameId]: Composant }.
// Chaque module ajoute ici son écran (propriétés reçues : { view, room, players, scores, clockOffset }).
// L'aventure n'y figure pas : elle garde ses écrans dédiés (src/game/screens/).
// Un module absent du registre affiche l'écran générique (GenericModuleTv).
import LoupsTv from './loups/LoupsTv.jsx';
import ManoirTv from './manoir/ManoirTv.jsx';
import ImposteurTv from './imposteur/ImposteurTv.jsx';
import TourneeTv from './tournee/TourneeTv.jsx';

export const TV_SCREENS = Object.freeze({
  loups: LoupsTv,
  manoir: ManoirTv,
  imposteur: ImposteurTv,
  tournee: TourneeTv
});
