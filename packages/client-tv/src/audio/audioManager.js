// Moteur audio de la télé (docs/protocol.md §14 et §15) : ambiance et musique en boucle avec
// fondu enchaîné, effets ponctuels, volume et coupure. Web Audio, pour boucler entre les points
// du manifeste. Indépendant de React ; contexte audio et « fetch » injectables pour les tests.
// Rien n'est bloquant : sans Web Audio, ou si un fichier manque, il y a seulement du silence.

export const DEFAULT_SETTINGS = Object.freeze({ volume: 80, muted: false });
/** Fondus, en secondes. */
export const FADE = Object.freeze({ scene: 1.2, rise: 4, volume: 0.15 });

const SYSTEM_EFFECTS = ['sfx_sys_revelation_vote', 'sfx_sys_cadenas', 'sfx_sys_mort'];
// Musiques qui accompagnent la Menace : leur niveau monte avec le palier envoyé par le serveur.
const MENACE_MUSIC = ['mus_calme', 'mus_tension', 'mus_danger', 'mus_poursuite'];
const TIER_LEVELS = [0.7, 0.8, 0.9, 1];
const FALLBACK_VOLUME = { ambience: 45, music: 35, effect: 80 };
/** Boucles décodées gardées en mémoire (environ 10 Mo chacune). */
const MAX_LOOP_BUFFERS = 4;
/** Clé de stockage de la coupure locale. */
export const MUTE_KEY = 'gamenight.son-coupe';
const UNLOCK_EVENTS = ['keydown', 'pointerdown', 'touchend'];

const isSilence = (cue) => !cue || cue.endsWith('_aucune');

/** Part du volume conseillé à appliquer à une boucle selon le palier de Menace. */
export function tierLevel(cue, tier) {
  if (!MENACE_MUSIC.includes(cue) || typeof tier !== 'number') return 1;
  return TIER_LEVELS[Math.min(Math.max(tier, 0), TIER_LEVELS.length - 1)];
}

export function createAudioManager({
  AudioContextClass = globalThis.AudioContext ?? globalThis.webkitAudioContext,
  fetch: fetchFile = (url) => globalThis.fetch(url),
  baseUrl = `${import.meta.env.BASE_URL}sounds/`,
  target = globalThis.window,
  doc = globalThis.document,
  storage = globalThis.localStorage
} = {}) {
  let context = null;
  let master = null;
  try {
    if (AudioContextClass) {
      context = new AudioContextClass();
      master = context.createGain();
      master.connect(context.destination);
    }
  } catch {
    context = null;
  }

  const listeners = new Set();
  const buffers = new Map(); // repère -> Promise<AudioBuffer|null>
  const effects = new Set();
  const channels = {
    ambience: { cue: null, voice: null, token: 0 },
    music: { cue: null, voice: null, token: 0 }
  };
  let settings = { ...DEFAULT_SETTINGS };
  let manifest = null;
  let generation = 0; // change à chaque arrêt complet : les chargements en cours sont abandonnés
  let tier = null;
  let destroyed = false;
  // Coupure locale (bouton « Couper le son » de la télé) : conservée dans le stockage, et jamais
  // écrasée par les réglages de l'hôte ni par le retour au menu.
  let localMuted = false;
  try {
    localMuted = storage?.getItem(MUTE_KEY) === '1';
  } catch {
    localMuted = false;
  }
  let snapshot = { ...settings, localMuted, blocked: false };

  const masterLevel = () => (settings.muted || localMuted ? 0 : settings.volume / 100);

  function refresh() {
    const blocked = Boolean(context) && context.state !== 'running' && !doc?.hidden && masterLevel() > 0;
    if (
      blocked === snapshot.blocked &&
      settings.volume === snapshot.volume &&
      settings.muted === snapshot.muted &&
      localMuted === snapshot.localMuted
    ) {
      return;
    }
    snapshot = { ...settings, localMuted, blocked };
    listeners.forEach((l) => l());
  }

  function ramp(param, value, seconds) {
    const now = context.currentTime;
    param.cancelScheduledValues(now);
    param.setValueAtTime(param.value, now);
    param.linearRampToValueAtTime(value, now + seconds);
  }

  // ---------- Chargement ----------

  function loadManifest() {
    manifest ??= Promise.resolve()
      .then(() => fetchFile(`${baseUrl}sounds.json`))
      .then((response) => (response.ok ? response.json() : null))
      .then((json) => Object.fromEntries((json?.sons ?? []).map((s) => [s.id, s])))
      .catch(() => {
        manifest = null; // nouvel essai au prochain son
        return {};
      });
    return manifest;
  }

  function decode(data) {
    return new Promise((resolve, reject) => {
      // Forme à rappels pour les anciennes WebView ; la promesse éventuelle est neutralisée.
      context.decodeAudioData(data, resolve, reject)?.catch?.(() => {});
    });
  }

  function loadBuffer(cue, file) {
    let pending = buffers.get(cue);
    if (pending) buffers.delete(cue); // réinséré : l'ordre sert à oublier les plus anciennes boucles
    else {
      pending = Promise.resolve()
        .then(() => fetchFile(`${baseUrl}${file}`))
        .then(async (response) => {
          if (!response.ok) return null;
          const data = await response.arrayBuffer();
          return decode(data).catch(() => null);
        })
        .catch(() => {
          buffers.delete(cue); // coupure réseau : on réessaiera
          return null;
        });
    }
    buffers.set(cue, pending);
    const loops = [...buffers.keys()].filter((key) => !key.startsWith('sfx_'));
    loops.slice(0, Math.max(0, loops.length - MAX_LOOP_BUFFERS)).forEach((key) => buffers.delete(key));
    return pending;
  }

  /** @returns {Promise<{ buffer: AudioBuffer, meta: object }|null>} */
  async function load(cue) {
    if (!/^[a-z0-9_]+$/.test(cue)) return null;
    const meta = (await loadManifest())[cue] ?? {};
    const buffer = await loadBuffer(cue, meta.fichier ?? `${cue}.mp3`);
    return buffer ? { buffer, meta } : null;
  }

  function createVoice(buffer, level) {
    const source = context.createBufferSource();
    const gain = context.createGain();
    source.buffer = buffer;
    gain.gain.value = level;
    source.connect(gain);
    gain.connect(master);
    return { source, gain };
  }

  // ---------- Boucles ----------

  function release(voice, seconds) {
    if (!voice) return;
    ramp(voice.gain.gain, 0, seconds);
    voice.source.onended = () => voice.gain.disconnect();
    voice.source.stop(context.currentTime + seconds);
  }

  async function setLoop(name, cue, fade) {
    const channel = channels[name];
    const wanted = isSilence(cue) ? null : cue;
    const level = (voice) => voice.base * tierLevel(voice.cue, tier);

    if (channel.cue === wanted) {
      // Même boucle : elle continue, seul son niveau peut suivre le palier.
      const { voice } = channel;
      if (voice && voice.cue === wanted && voice.level !== level(voice)) {
        voice.level = level(voice);
        ramp(voice.gain.gain, voice.level, FADE.rise);
      }
      return;
    }
    channel.cue = wanted;
    const token = ++channel.token;
    // Retour à la boucle encore audible avant que la suivante soit chargée.
    if (wanted && channel.voice?.cue === wanted) return;

    const sound = wanted ? await load(wanted) : null;
    if (destroyed || token !== channel.token) return;
    release(channel.voice, fade);
    channel.voice = null;
    if (!sound) {
      channel.cue = null; // fichier absent : silence, nouvel essai à la prochaine demande
      return;
    }

    const { buffer, meta } = sound;
    if (meta.type === 'effet') {
      channel.cue = null; // un effet ne se joue jamais comme ambiance ou musique
      return;
    }
    const voice = createVoice(buffer, 0);
    voice.cue = wanted;
    voice.base = (meta.volume ?? FALLBACK_VOLUME[name]) / 100;
    voice.level = level(voice);
    // Seules les ambiances bouclent : une musique ou un jingle se joue une fois, puis se tait.
    const loops = meta.boucle !== false && meta.type !== 'musique';
    voice.source.loop = loops;
    const start = loops ? (meta.debutBoucle ?? 0) : 0;
    if (loops && meta.finBoucle > start) {
      voice.source.loopStart = start;
      voice.source.loopEnd = meta.finBoucle;
    }
    voice.source.start(0, start);
    ramp(voice.gain.gain, voice.level, fade);
    channel.voice = voice;
  }

  /** Boucles et palier demandés par le serveur. Un champ absent laisse la boucle en place. */
  function setScene({ ambience, music, menaceTier } = {}) {
    if (!context || destroyed) return Promise.resolve();
    const rising = typeof menaceTier === 'number' && typeof tier === 'number' && menaceTier > tier;
    if (typeof menaceTier === 'number') tier = menaceTier;
    const jobs = [];
    if (ambience !== undefined) jobs.push(setLoop('ambience', ambience, FADE.scene));
    if (music !== undefined) jobs.push(setLoop('music', music, rising ? FADE.rise : FADE.scene));
    return Promise.all(jobs).catch(() => {});
  }

  // ---------- Effets ----------

  async function playEffect(cue) {
    // Son bloqué : l'effet est perdu plutôt que rejoué en retard au déblocage.
    if (!context || destroyed || isSilence(cue) || context.state !== 'running') return;
    const asked = generation;
    try {
      const sound = await load(cue);
      if (!sound || destroyed || asked !== generation) return;
      const voice = createVoice(sound.buffer, (sound.meta.volume ?? FALLBACK_VOLUME.effect) / 100);
      effects.add(voice);
      voice.source.onended = () => {
        effects.delete(voice);
        voice.gain.disconnect();
      };
      voice.source.start(0);
    } catch {
      // Un effet manqué n'interrompt jamais la partie.
    }
  }

  // ---------- Réglages et cycle de vie ----------

  function setSettings({ volume, muted } = {}) {
    if (typeof volume === 'number' && Number.isFinite(volume)) {
      settings.volume = Math.min(100, Math.max(0, volume));
    }
    if (typeof muted === 'boolean') settings.muted = muted;
    if (context && !destroyed) ramp(master.gain, masterLevel(), FADE.volume);
    refresh();
  }

  function setLocalMuted(value) {
    localMuted = Boolean(value);
    try {
      storage?.setItem(MUTE_KEY, localMuted ? '1' : '0');
    } catch {
      // stockage indisponible : la coupure vaut pour la session
    }
    if (context && !destroyed) ramp(master.gain, masterLevel(), FADE.volume);
    refresh();
  }

  function stopAll() {
    generation += 1;
    tier = null;
    if (!context || destroyed) return;
    for (const channel of Object.values(channels)) {
      channel.token += 1;
      channel.cue = null;
      release(channel.voice, FADE.scene);
      channel.voice = null;
    }
    effects.forEach((voice) => voice.source.stop());
    effects.clear();
  }

  function unlock() {
    if (!context || destroyed || doc?.hidden || context.state === 'running') return;
    try {
      context.resume()?.then(refresh, () => {});
    } catch {
      // L'indicateur « son bloqué » reste affiché.
    }
  }

  // Appli passée à l'arrière-plan (touche Accueil de la télécommande) : on se tait.
  function onVisibility() {
    if (doc.hidden) context.suspend?.()?.catch?.(() => {});
    else unlock();
    refresh();
  }

  if (context) {
    master.gain.value = masterLevel();
    context.onstatechange = refresh;
    UNLOCK_EVENTS.forEach((type) => target?.addEventListener(type, unlock, true));
    doc?.addEventListener('visibilitychange', onVisibility);
    unlock(); // WebView Android (Capacitor) : la lecture sans geste est autorisée.
    refresh();
    loadManifest().then(() => destroyed || SYSTEM_EFFECTS.forEach((cue) => load(cue).catch(() => {})));
  }

  return {
    setScene,
    playEffect,
    setSettings,
    setLocalMuted,
    stopAll,
    unlock,
    /** Nouvelle salle : silence et réglage par défaut. */
    reset() {
      stopAll();
      setSettings(DEFAULT_SETTINGS);
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    getSnapshot: () => snapshot,
    destroy() {
      if (destroyed) return;
      stopAll();
      destroyed = true;
      if (!context) return;
      context.onstatechange = null;
      UNLOCK_EVENTS.forEach((type) => target?.removeEventListener(type, unlock, true));
      doc?.removeEventListener('visibilitychange', onVisibility);
      context.close?.()?.catch?.(() => {});
    }
  };
}
