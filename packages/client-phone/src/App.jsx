import { useEffect, useSyncExternalStore } from 'react';
import { findMe, isPreGame } from './state/reducer.js';
import { useWakeLock, vibrate } from './hooks.js';
import { Dots, Footer, Screen, TvIcon } from './components/ui.jsx';
import TopBar from './components/TopBar.jsx';
import HostBar from './components/HostBar.jsx';
import { SecretView } from './components/Secrets.jsx';
import Join from './screens/Join.jsx';
import { AdventurePicker, Waiting } from './screens/Lobby.jsx';
import { CharacterIntro, CharacterSelect } from './screens/Characters.jsx';
import { Reveal, Vote, WatchTv } from './screens/Vote.jsx';
import { Puzzle, PuzzleOutcome } from './screens/Puzzle.jsx';
import { DeathScreen, Ending, Pause } from './screens/Story.jsx';

/** Écran correspondant à la phase de la salle (docs/design.md §6.2). */
function PhaseScreen({ game, actions }) {
  const me = findMe(game);
  switch (game.room.phase) {
    case 'lobby':
      return <Waiting game={game} actions={actions} />;
    case 'adventureSelect':
      return me?.isHost ? <AdventurePicker game={game} actions={actions} /> : <Waiting game={game} actions={actions} />;
    case 'characterAssign':
      return <CharacterSelect game={game} actions={actions} />;
    case 'vote':
      return <Vote game={game} actions={actions} />;
    case 'reveal':
      return <Reveal game={game} />;
    case 'puzzle':
      return <Puzzle game={game} actions={actions} />;
    case 'paused':
      return <Pause game={game} actions={actions} />;
    case 'ending':
      return <Ending game={game} actions={actions} />;
    default:
      return <WatchTv game={game} />;
  }
}

/** Écran de la partie, avec les calques prioritaires (mort, secret, carte du personnage). */
function RoomContent({ game, actions }) {
  const unread = game.secrets.filter((s) => game.unread.includes(s.secretId));
  if (game.myDeath) return <DeathScreen game={game} onContinue={actions.dismissDeath} />;
  if (game.intro) return <CharacterIntro game={game} onClose={actions.dismissIntro} />;
  if (unread.length > 0) return <SecretView secrets={unread} fresh onClose={actions.markSecretsRead} />;
  return <PhaseScreen game={game} actions={actions} />;
}

function Message({ title, text, action, onAction }) {
  return (
    <>
      <Screen center>
        <TvIcon />
        <h1 className="ph-h1">{title}</h1>
        {text ? <p className="muted">{text}</p> : null}
      </Screen>
      {action ? (
        <Footer>
          <button type="button" className="btn primary" onClick={onAction}>
            {action}
          </button>
        </Footer>
      ) : null}
    </>
  );
}

export default function App({ controller }) {
  const view = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const { game, screen, connection } = view;
  const phase = game.room?.phase ?? null;
  const me = findMe(game);
  const inRoom = screen === 'room' && game.room !== null;
  const inGame = inRoom && !isPreGame(phase) && phase !== 'ending';
  const offline = connection === 'offline' && (screen === 'room' || screen === 'resuming');
  const hostBar = Boolean(inRoom && me?.isHost && !isPreGame(phase) && phase !== 'ending');
  const newSecrets = game.unread.length;

  useWakeLock(inGame);
  useEffect(() => {
    if (newSecrets > 0) vibrate(200);
  }, [newSecrets]);

  let content;
  if (screen === 'replaced') {
    content = (
      <Message
        title="Place ouverte ailleurs"
        text="Cette place est ouverte sur un autre onglet ou appareil."
        action="Reprendre ici"
        onAction={controller.takeBack}
      />
    );
  } else if (screen === 'closed') {
    content = <Message title="La salle est fermée." action="Rejoindre une autre salle" onAction={controller.joinAnother} />;
  } else if (screen === 'join') {
    content = (
      <Join
        initialCode={view.initialCode}
        error={view.joinError}
        joining={view.joining}
        online={connection === 'online'}
        onJoin={controller.join}
      />
    );
  } else if (!inRoom) {
    content = <Message title="On vous remet à votre place…" text="S’il dormait, le serveur peut mettre une minute à se réveiller." />;
  } else {
    content = <RoomContent game={game} actions={controller} />;
  }

  return (
    <main className={`ph${inGame && me && !me.alive && !game.myDeath ? ' spectator' : ''}${hostBar ? ' with-host' : ''}`}>
      {inRoom ? <TopBar game={game} inGame={inGame} /> : null}
      <div aria-live="polite">
        {offline ? (
          <div className="banner warn">
            <Dots /> Connexion perdue · on vous remet à votre place…
          </div>
        ) : null}
        {view.justBack && !offline ? <div className="banner ok">De retour !</div> : null}
        {view.becameHost ? <div className="banner warn">♛ Vous êtes maintenant l’hôte</div> : null}
        {view.toast ? <div className="banner bad">{view.toast}</div> : null}
      </div>
      {/* inert n'est pas géré partout : le contrôleur refuse de toute façon les actions hors ligne. */}
      <div className={`ph-stage${offline && inRoom ? ' blocked' : ''}`}>
        {content}
        {inRoom && game.puzzleOutcome && phase !== 'puzzle' ? (
          <PuzzleOutcome game={game} onClose={controller.dismissOutcome} />
        ) : null}
      </div>
      {hostBar ? <HostBar phase={phase} actions={controller} /> : null}
    </main>
  );
}
