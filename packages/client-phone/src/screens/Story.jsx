import { useEffect } from 'react';
import { findMe } from '../state/reducer.js';
import { characterById, playerBadge } from '../characters.js';
import { formatTime, vibrate } from '../hooks.js';
import { Footer, Screen } from '../components/ui.jsx';
import { SecretsButton } from '../components/Secrets.jsx';

/** PH-11 : ma mort. */
export function DeathScreen({ game, onContinue }) {
  const death = game.myDeath;
  useEffect(() => {
    vibrate(400);
  }, [death.stepId]);
  const name = death.name ?? characterById(game.adventure, death.characterId)?.name ?? '';
  return (
    <div className="screen-red">
      <Screen center>
        <p className="ph-kicker alert">Vous êtes mort</p>
        <h1 className="struck">{name}</h1>
        {death.text ? <p className="death-text">{death.text}</p> : null}
        <p className="muted">Restez avec nous : vous suivez la suite en spectateur. Vous pouvez toujours aider à voix haute.</p>
      </Screen>
      <Footer>
        <button type="button" className="btn" onClick={onContinue}>
          Continuer en spectateur
        </button>
      </Footer>
    </div>
  );
}

const PHASE_LABELS = {
  vote: 'Vote figé',
  puzzle: 'Énigme figée',
  narration: 'Narration en attente',
  reveal: 'Résultat en attente',
  death: 'Histoire en attente'
};

/** PH-13 : pause. */
export function Pause({ game, actions }) {
  const me = findMe(game);
  const phase = game.pause?.resumePhase ?? game.room.resumePhase;
  const remaining = game.pause?.remainingMs ?? null;
  const host = game.room.players.find((p) => p.isHost);
  return (
    <>
      <Screen center>
        <h1 className="pause-title">PAUSE</h1>
        <p className="muted">
          {PHASE_LABELS[phase] ?? 'Partie figée'}
          {remaining !== null ? ` · ${formatTime(remaining)} restantes` : ''}
        </p>
        {me?.isHost ? null : <p className="muted">Partie en pause. {host?.name ?? 'L’hôte'} reprendra.</p>}
        <SecretsButton secrets={game.secrets} />
      </Screen>
      {me?.isHost ? (
        <Footer>
          <button type="button" className="btn primary" onClick={actions.resumeGame}>
            ▶ Reprendre
          </button>
        </Footer>
      ) : null}
    </>
  );
}

const TONES = {
  victoire: 'Victoire',
  amere: 'Fin amère',
  mystere: 'Mystère',
  tragique: 'Fin tragique'
};

/** PH-14 : fin de partie. */
export function Ending({ game, actions }) {
  const ending = game.ending;
  const me = findMe(game);
  const host = game.room.players.find((p) => p.isHost);
  if (!ending) {
    return (
      <Screen center>
        <p className="muted">Fin de l’histoire…</p>
      </Screen>
    );
  }
  const mine = ending.characters.find((c) => c.playerId === game.playerId);
  return (
    <>
      <Screen>
        <div className={`pill tone-${TONES[ending.tone] ? ending.tone : 'amere'}`}>{TONES[ending.tone] ?? 'Fin'}</div>
        <h1 className="ph-h1">{ending.title}</h1>
        {mine ? (
          <p className={mine.alive ? 'alive' : 'dead'}>{mine.alive ? '✓ Vous avez survécu' : '✕ Vous n’avez pas survécu'}</p>
        ) : null}
        <ul className="plist">
          {ending.characters.map((c) => {
            const character = characterById(game.adventure, c.characterId);
            const player = game.room.players.find((p) => p.id === c.playerId);
            const color = character?.color ?? (player ? playerBadge(game, player).color : undefined);
            const name = character?.name ?? c.characterId;
            return (
              <li key={c.characterId} className={`p${c.alive ? '' : ' off'}`} style={{ '--c': color }}>
                <i aria-hidden="true">{name.charAt(0)}</i>
                <span>
                  {name} · {c.playerId === game.playerId ? 'vous' : (player?.name ?? 'histoire')}
                </span>
                <span className={`st ${c.alive ? 'alive' : 'dead'}`}>{c.alive ? 'Survit' : 'Mort'}</span>
              </li>
            );
          })}
        </ul>
        <SecretsButton secrets={game.secrets} />
      </Screen>
      <Footer>
        {me?.isHost ? (
          <button type="button" className="btn primary" onClick={actions.restart}>
            Rejouer avec les mêmes joueurs
          </button>
        ) : (
          <span className="muted small center-text">{host?.name ?? 'L’hôte'} peut relancer une partie.</span>
        )}
        <button type="button" className="btn ghost" onClick={actions.leave}>
          Quitter la salle
        </button>
      </Footer>
    </>
  );
}
