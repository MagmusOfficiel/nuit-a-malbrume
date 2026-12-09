// Relie les repères sonores du serveur au moteur audio (docs/protocol.md §14 et §15).
// La télé ne déduit rien de la Menace : musique et palier viennent du serveur. Seuls les trois
// effets système sont déclenchés ici.
import { isPreGame } from '../game/reducer.js';
import { loupsCues } from './loupsSound.js';

const loops = ({ ambience, music, menaceTier }) => ({ ambience, music, menaceTier });

/** Un gestionnaire par événement reçu : (audio, payload) => void. */
const HANDLERS = {
  'session:sync': (audio, p) => {
    if (p.audio) audio.setSettings(p.audio);
    // Reprise : on relance les boucles, sans rejouer d'effet.
    if (p.sound) audio.setScene(loops(p.sound));
    else audio.stopAll();
  },
  'room:state': (audio, p) => {
    if (isPreGame(p.phase)) audio.stopAll();
  },
  'scene:state': (audio, p) => {
    if (!p.sound) return;
    audio.setScene(loops(p.sound));
    audio.playEffect(p.sound.sfx);
  },
  'ending:show': (audio, p) => {
    if (p.sound) audio.setScene(loops(p.sound));
  },
  'sound:music': (audio, p) => audio.setScene({ music: p.music, menaceTier: p.menaceTier }),
  'audio:set': (audio, p) => audio.setSettings(p),
  'narration:line': (audio, p) => audio.playEffect(p.sfx),
  'action:announce': (audio, p) => audio.playEffect(p.sfx),
  'vote:result': (audio) => audio.playEffect('sfx_sys_revelation_vote'),
  'puzzle:closed': (audio, p) => {
    if (p.outcome === 'solved') audio.playEffect('sfx_sys_cadenas');
  },
  'death:announce': (audio, p) => {
    audio.playEffect('sfx_sys_mort');
    audio.playEffect(p.sfx);
  }
};

/**
 * @param {object} options
 * @param {import('socket.io-client').Socket} options.socket celui du contrôleur
 * @param {ReturnType<import('../game/controller.js').createTvController>} options.controller
 * @param {ReturnType<import('./audioManager.js').createAudioManager>} options.audio
 * @returns {() => void} débranchement
 */
export function connectGameSound({ socket, controller, audio, narrator = null }) {
  const inRoom = () => !['home', 'replaced'].includes(controller.getSnapshot().screen);

  // Modules de jeu (docs/protocol.md §16) : la télé déduit l'ambiance de la vue publique.
  // Seuls les Loups de Malbrume ont une ambiance (src/audio/loupsSound.js).
  let lastModuleView = null;
  const applyModuleView = (gameId, view, { resumed = false } = {}) => {
    if (gameId !== 'loups' || !view) {
      // Autre jeu (ou plus de vue) : aucune ambiance ne doit survivre au jeu précédent.
      if (lastModuleView) audio.stopAll();
      lastModuleView = null;
      return;
    }
    const cues = loupsCues(resumed ? null : lastModuleView, view);
    lastModuleView = view;
    if (cues.scene) audio.setScene(cues.scene);
    // Reprise : on relance les boucles, sans rejouer d'effet ni de phrase.
    if (resumed) return;
    cues.effects.forEach((cue) => audio.playEffect(cue));
    if (cues.speak) narrator?.speak(cues.speak);
  };

  const handlers = {
    ...HANDLERS,
    'session:sync': (a, p) => {
      HANDLERS['session:sync'](a, p);
      applyModuleView(p.game?.id ?? p.room?.game?.id, p.gameState, { resumed: true });
    },
    'room:state': (a, p) => {
      HANDLERS['room:state'](a, p);
      if (p.phase !== 'game') {
        lastModuleView = null;
        narrator?.stop();
      }
    },
    'game:state': (a, p) => applyModuleView(p.gameId, p.view)
  };

  const listeners = Object.entries(handlers).map(([event, handler]) => {
    const listener = (payload) => {
      if (inRoom()) handler(audio, payload);
    };
    socket.on(event, listener);
    return [event, listener];
  });

  // Salle quittée, fermée ou reprise ailleurs : silence.
  let wasInRoom = inRoom();
  const unsubscribe = controller.subscribe(() => {
    const now = inRoom();
    if (wasInRoom && !now) {
      audio.reset();
      narrator?.stop();
      lastModuleView = null;
    }
    wasInRoom = now;
  });

  return () => {
    listeners.forEach(([event, listener]) => socket.off(event, listener));
    unsubscribe();
  };
}
