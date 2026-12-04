// Choisit l'écran de la télé d'après la phase, avec HUD, pause et découverte publique.
import { Hud, Paper, playerById } from './ui.jsx';
import { isPreGame, shownPhase } from './reducer.js';
import { Adventures, Characters, Lobby } from './screens/PreGame.jsx';
import { Reveal, Vote } from './screens/Decision.jsx';
import { Death, Ending, Narration, Puzzle } from './screens/Story.jsx';

function Phase({ game, phase, paused, joinUrl, onCloseRoom }) {
  if (phase === 'lobby') return <Lobby game={game} joinUrl={joinUrl} onCloseRoom={onCloseRoom} />;
  if (phase === 'adventureSelect') return <Adventures game={game} />;
  if (phase === 'characterAssign') return <Characters game={game} />;
  if (phase === 'vote' && game.vote) return <Vote game={game} paused={paused} />;
  if (phase === 'reveal' && game.voteResult) return <Reveal game={game} paused={paused} />;
  if (phase === 'puzzle' && game.puzzle) return <Puzzle game={game} paused={paused} />;
  if (phase === 'death' && game.death) return <Death game={game} />;
  if (phase === 'ending' && game.ending) return <Ending game={game} />;
  return <Narration game={game} />;
}

export function GameScreen({ game, joinUrl, onCloseRoom }) {
  const phase = shownPhase(game);
  if (!phase) return <main className="screen"><p role="status">Ouverture de la salle…</p></main>;
  const paused = game.room.phase === 'paused';
  const inGame = !isPreGame(phase) && phase !== 'ending';
  const by = paused ? playerById(game, game.pause?.byPlayerId) : null;

  return (
    <div className={`game${inGame && game.room.menace >= 70 ? ' menace-high' : ''}`}>
      {inGame && <Hud game={game} />}
      <Phase game={game} phase={phase} paused={paused} joinUrl={joinUrl} onCloseRoom={onCloseRoom} />
      {inGame && game.publicSecret && (
        <aside className="discovery">
          <Paper title="Découverte : " text={game.publicSecret.text} />
        </aside>
      )}
      {paused && (
        <div className="pause" role="status">
          <h1>PAUSE</h1>
          <p>{by ? `Mise en pause par ${by.name}.` : ''}</p>
          <p className="muted">Seul l'hôte peut reprendre.</p>
        </div>
      )}
    </div>
  );
}
