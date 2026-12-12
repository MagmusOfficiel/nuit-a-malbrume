// Choisit l'écran de la télé d'après la phase, avec HUD, pause et découverte publique.
import { Hud, Paper, playerById } from './ui.jsx';
import { isPreGame, shownPhase } from './reducer.js';
import { Adventures, Characters, Lobby } from './screens/PreGame.jsx';
import { Reveal, Vote } from './screens/Decision.jsx';
import { Death, Ending, Narration, Puzzle } from './screens/Story.jsx';
import { Backdrop } from './media.jsx';
import { ItemSpotlight } from './overlays.jsx';
import { HowToPlay, useHowToPlay } from './HowToPlay.jsx';
import { MenuLobby, ModuleScreen } from './screens/Menu.jsx';

function Phase({ game, phase, paused, joinUrl, onCloseRoom, onSelectGame }) {
  if (phase === 'lobby') {
    // Menu GameNight dès que le serveur a envoyé la liste des jeux (docs/protocol.md §16).
    if (game.games) return <MenuLobby game={game} joinUrl={joinUrl} onCloseRoom={onCloseRoom} onSelectGame={onSelectGame} />;
    return <Lobby game={game} joinUrl={joinUrl} onCloseRoom={onCloseRoom} />;
  }
  if (phase === 'game') return <ModuleScreen game={game} />;
  if (phase === 'adventureSelect') return <Adventures game={game} />;
  if (phase === 'characterAssign') return <Characters game={game} />;
  if (phase === 'vote' && game.vote) return <Vote game={game} paused={paused} />;
  if (phase === 'reveal' && game.voteResult) return <Reveal game={game} paused={paused} />;
  if (phase === 'puzzle' && game.puzzle) return <Puzzle game={game} paused={paused} />;
  if (phase === 'death' && game.death) return <Death game={game} />;
  if (phase === 'ending' && game.ending) return <Ending game={game} />;
  return <Narration game={game} />;
}

export function GameScreen({ game, joinUrl, onCloseRoom, onSelectGame }) {
  const phase = shownPhase(game);
  const howToId = game.room?.game?.id ?? 'aventure';
  const howTo = useHowToPlay(phase && !isPreGame(phase) && game.room?.code ? `${game.room.code}:${howToId}` : null);
  if (!phase) return <main className="screen"><p role="status">Ouverture de la salle…</p></main>;
  const paused = game.room.phase === 'paused';
  // Un module autre que l'aventure n'a ni HUD de Menace, ni décor, ni objets montrés.
  const inGame = !isPreGame(phase) && phase !== 'ending' && phase !== 'game';
  const by = paused ? playerById(game, game.pause?.byPlayerId) : null;

  const image = phase === 'ending' ? game.ending?.image : inGame ? game.scene?.image : null;

  return (
    <div className={`game${inGame && game.room.menace >= 70 ? ' menace-high' : ''}`}>
      {/* Doit rester avant l'écran : game.css s'appuie sur « .backdrop ~ ». */}
      <Backdrop path={image} />
      {inGame && <Hud game={game} />}
      <Phase game={game} phase={phase} paused={paused} joinUrl={joinUrl} onCloseRoom={onCloseRoom} onSelectGame={onSelectGame} />
      {inGame && game.publicSecret && (
        <aside className="discovery">
          <Paper title="Découverte : " text={game.publicSecret.text} />
        </aside>
      )}
      {inGame && <ItemSpotlight game={game} />}
      {howTo.visible && !paused && <HowToPlay gameId={howToId} onClose={howTo.close} />}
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
