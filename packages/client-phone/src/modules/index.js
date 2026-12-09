// Registre des écrans téléphone des modules de jeu : { [gameId]: Composant }.
// Propriétés reçues : { view, privateView, me, players, isHost, act(type, data), scores, clockOffset }.
// `privateView` vient de game:private : il ne concerne que ce joueur (afficher les secrets dans
// une SecretCard). L'aventure n'y figure pas : elle garde ses écrans dédiés (src/screens/).
// Un module absent du registre affiche l'écran générique (ModuleScreen.jsx).
import LoupsPhone from './loups/LoupsPhone.jsx';
import { loupsSettings } from './loups/LoupsSettings.jsx';
import ManoirPhone from './manoir/ManoirPhone.jsx';
import ImposteurPhone from './imposteur/ImposteurPhone.jsx';
import TourneePhone from './tournee/TourneePhone.jsx';

export const PHONE_SCREENS = Object.freeze({
  loups: LoupsPhone,
  manoir: ManoirPhone,
  imposteur: ImposteurPhone,
  tournee: TourneePhone
});

// Compléments facultatifs du formulaire de réglages (GameSettings.jsx) : { [gameId]: { Panel, isVisible } }.
// Panel reçoit { values, playerCount } ; isVisible(def, values) masque un réglage sans objet.
export const PHONE_SETTINGS = Object.freeze({
  loups: loupsSettings
});
