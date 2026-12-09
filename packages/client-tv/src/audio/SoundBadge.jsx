// Indicateur discret quand le navigateur refuse la lecture sans geste. On demande une flèche et
// non « OK » : à la télécommande, OK activerait le bouton focusé (fermer la salle, par exemple).
import { useSyncExternalStore } from 'react';

export function SoundBadge({ audio }) {
  const { blocked } = useSyncExternalStore(audio.subscribe, audio.getSnapshot, audio.getSnapshot);
  if (!blocked) return null;
  return (
    <div className="sound-blocked" role="status">
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" />
        <path d="M16 9l6 6M22 9l-6 6" stroke="currentColor" strokeWidth="2" fill="none" />
      </svg>
      Son bloqué : appuyez sur une flèche
    </div>
  );
}

/** Bouton « Couper le son » : visible dans tous les écrans, activable à la télécommande (OK). */
export function MuteButton({ audio }) {
  const { localMuted } = useSyncExternalStore(audio.subscribe, audio.getSnapshot, audio.getSnapshot);
  return (
    <button
      type="button"
      className="mb-focusable sound-mute"
      aria-pressed={localMuted}
      onClick={() => audio.setLocalMuted(!localMuted)}
    >
      {localMuted ? '🔇 Rétablir le son' : '🔊 Couper le son'}
    </button>
  );
}
