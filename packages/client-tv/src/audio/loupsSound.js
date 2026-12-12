// Ambiance des « Loups de Malbrume » : traduit chaque vue publique (game:state) en repères pour
// le moteur audio existant (audioManager : setScene, playEffect) et en texte pour la voix off.
// Fonction pure : (vue précédente, vue nouvelle) -> { scene, effects, speak }.
// Les repères sont ceux de assets/sounds/sounds.json (aucun son nouveau à fournir).

const FIN_MUSIC = {
  villageois: 'mus_fin_victoire',
  amoureux: 'mus_fin_amere',
  loups: 'mus_fin_tragique',
  personne: 'mus_fin_tragique'
};

/** Boucles (ambiance et musique) de chaque phase. */
export function loupsLoops(view) {
  if (!view) return null;
  if (view.over) return { ambience: 'amb_vent', music: FIN_MUSIC[view.winner?.camp] ?? 'mus_fin_mystere' };
  switch (view.phase) {
    case 'prelude':
      return { ambience: 'amb_vent', music: 'mus_calme' };
    case 'nuit':
      return { ambience: 'amb_nuit_campagne', music: 'mus_tension' };
    case 'aube':
    case 'debat':
      return { ambience: 'amb_vent', music: 'mus_calme' };
    case 'vote':
    case 'verdict':
      return { ambience: 'amb_vent', music: 'mus_tension' };
    case 'chasseur':
    case 'tir':
      return { ambience: 'amb_vent', music: 'mus_danger' };
    default:
      return null;
  }
}

const sameStep = (a, b) => Boolean(a && b) && a.phase === b.phase && a.step === b.step && a.deadline === b.deadline;

/**
 * @param {object|null} previous vue publique précédente (null : première vue reçue)
 * @param {object} view nouvelle vue publique
 * @returns {{ scene: object|null, effects: string[], speak: string|null }}
 */
export function loupsCues(previous, view) {
  if (!view) return { scene: null, effects: [], speak: null };
  const scene = loupsLoops(view);
  // Même étape (ex. : un vote de plus) : rien de neuf à dire ni à jouer.
  if (sameStep(previous, view) && previous.over === view.over) return { scene, effects: [], speak: null };

  const effects = [];
  const deaths = view.announcement?.deaths ?? [];
  if (view.phase === 'nuit' && view.step === 'loups') effects.push('sfx_loup');
  if (view.phase === 'nuit' && previous?.phase !== 'nuit') effects.push('sfx_branche_casse');
  if (view.phase === 'aube' && deaths.length) effects.push('sfx_sys_mort');
  if (view.phase === 'vote') effects.push('sfx_coeur');
  if (view.phase === 'verdict') effects.push('sfx_sys_revelation_vote', 'sfx_sys_mort');
  if (view.phase === 'tir') effects.push('sfx_chute', 'sfx_sys_mort');
  const speak = view.narration && view.narration !== previous?.narration ? view.narration : null;
  return { scene, effects, speak };
}

/**
 * Voix off par la synthèse vocale du navigateur (gratuite, sans service externe). Sans synthèse
 * vocale (certaines WebView Android TV), elle se tait : le texte reste affiché à l'écran.
 * Elle suit le volume et la coupure du son réglés par l'hôte.
 */
export function createNarrator({
  synth = globalThis.speechSynthesis,
  Utterance = globalThis.SpeechSynthesisUtterance,
  getSettings = () => ({ volume: 80, muted: false })
} = {}) {
  const available = Boolean(synth && Utterance);
  return {
    available,
    speak(text) {
      if (!available || !text) return false;
      const { volume, muted } = getSettings() ?? {};
      if (muted || volume === 0) return false;
      try {
        synth.cancel(); // la nouvelle phase coupe la phrase précédente
        const u = new Utterance(text);
        u.lang = 'fr-FR';
        u.rate = 0.95;
        u.pitch = 0.9;
        u.volume = Math.min(1, Math.max(0, (volume ?? 80) / 100));
        synth.speak(u);
        return true;
      } catch {
        return false;
      }
    },
    stop() {
      if (!available) return;
      try {
        synth.cancel();
      } catch {
        // rien à faire
      }
    }
  };
}
