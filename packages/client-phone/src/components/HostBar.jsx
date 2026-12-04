import { useState } from 'react';
import { Sheet } from './ui.jsx';
import { AudioControls } from './Audio.jsx';

// Mêmes listes que SKIPPABLE_PHASES / PAUSABLE_PHASES du moteur (docs/design.md §6.3).
export const SKIPPABLE = ['narration', 'reveal', 'death'];
export const PAUSABLE = ['narration', 'vote', 'reveal', 'puzzle', 'death'];

/** Barre de l'hôte : les boutons hors phase sont grisés, jamais cachés. */
export default function HostBar({ phase, actions, audio }) {
  const [open, setOpen] = useState(false);
  const paused = phase === 'paused';
  const canSkip = SKIPPABLE.includes(phase);
  const canPause = paused || PAUSABLE.includes(phase);
  const togglePause = () => (paused ? actions.resumeGame() : actions.pause());
  const run = (fn) => {
    setOpen(false);
    fn();
  };
  return (
    <>
      <nav className="host-bar" aria-label="Commandes de l'hôte">
        <span className="crown" aria-hidden="true">
          Hôte
        </span>
        <button type="button" className="btn" disabled={!canPause} onClick={togglePause}>
          {paused ? '▶ Reprendre' : '⏸ Pause'}
        </button>
        <button type="button" className="btn" disabled={!canSkip} onClick={actions.skip}>
          ⏭ Passer
        </button>
        <button type="button" className="btn more" aria-label="Plus de commandes (dont le son)" onClick={() => setOpen(true)}>
          ⋯
        </button>
      </nav>
      {open ? (
        <Sheet title="Commandes de l'hôte" onClose={() => setOpen(false)}>
          <button type="button" className="btn" disabled={!canPause} onClick={() => run(togglePause)}>
            {paused ? '▶ Reprendre la partie' : '⏸ Mettre en pause'}
          </button>
          <button type="button" className="btn" disabled={!canSkip} onClick={() => run(actions.skip)}>
            ⏭ Passer
          </button>
          <AudioControls audio={audio} actions={actions} />
          <button type="button" className="btn ghost" onClick={() => setOpen(false)}>
            Fermer
          </button>
        </Sheet>
      ) : null}
    </>
  );
}
