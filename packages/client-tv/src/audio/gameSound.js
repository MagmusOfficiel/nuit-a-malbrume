// Relie les repères sonores du serveur au moteur audio (docs/protocol.md §14 et §15).
// La télé ne déduit rien de la Menace : musique et palier viennent du serveur. Seuls les trois
// effets système sont déclenchés ici.
import { isPreGame } from '../game/reducer.js';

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
export function connectGameSound({ socket, controller, audio }) {
  const inRoom = () => !['home', 'replaced'].includes(controller.getSnapshot().screen);
  const listeners = Object.entries(HANDLERS).map(([event, handler]) => {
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
    if (wasInRoom && !now) audio.reset();
    wasInRoom = now;
  });

  return () => {
    listeners.forEach(([event, listener]) => socket.off(event, listener));
    unsubscribe();
  };
}
