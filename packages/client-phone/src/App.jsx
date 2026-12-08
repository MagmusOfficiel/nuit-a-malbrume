import { useEffect, useState, useSyncExternalStore } from 'react';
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
import Inventory from './screens/Inventory.jsx';
import Tabs from './components/Tabs.jsx';
import ActionResults, { pendingResults } from './components/ActionResults.jsx';
import { AudioButton } from './components/Audio.jsx';
import { MenuScreen } from './screens/Menu.jsx';
import ModuleScreen from './screens/ModuleScreen.jsx';

/** Écran correspondant à la phase de la salle (docs/design.md §6.2). */
function PhaseScreen({ game, actions }) {
  const me = findMe(game);
  switch (game.room.phase) {
    case 'lobby':
      // Menu GameNight dès que le serveur a envoyé la liste des jeux (docs/protocol.md §16).
      return game.games ? <MenuScreen game={game} actions={actions} /> : <Waiting game={game} actions={actions} />;
    case 'game':
      return <ModuleScreen game={game} actions={actions} />;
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

/**
 * Partie et inventaire. L'écran de la partie reste monté quand l'inventaire est ouvert,
 * pour ne pas perdre une réponse en cours de saisie.
 */
function GamePanes({ game, actions, tab }) {
  // Pendant le vote, les résultats sont dans le panneau des actions ; ailleurs, au-dessus de l'écran.
  const showResults = game.room.phase !== 'vote' && pendingResults(game).length > 0;
  return (
    <>
      <div className="ph-pane" role="tabpanel" id="pane-play" aria-labelledby="tab-play" hidden={tab !== 'play'}>
        {showResults ? (
          <div className="results-dock">
            <ActionResults game={game} actions={actions} />
          </div>
        ) : null}
        <PhaseScreen game={game} actions={actions} />
      </div>
      <div className="ph-pane" role="tabpanel" id="pane-inventory" aria-labelledby="tab-inventory" hidden={tab !== 'inventory'}>
        {tab === 'inventory' ? <Inventory game={game} actions={actions} /> : null}
      </div>
    </>
  );
}

/** Écran de la partie, avec les calques prioritaires (mort, secret, carte du personnage). */
function RoomContent({ game, actions, tab }) {
  const unread = game.secrets.filter((s) => game.unread.includes(s.secretId));
  if (game.myDeath) return <DeathScreen game={game} onContinue={actions.dismissDeath} />;
  if (game.intro) return <CharacterIntro game={game} onClose={actions.dismissIntro} />;
  if (unread.length > 0) return <SecretView secrets={unread} fresh onClose={actions.markSecretsRead} />;
  if (tab === null) return <PhaseScreen game={game} actions={actions} />;
  return <GamePanes game={game} actions={actions} tab={tab} />;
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
  // Un module autre que l'aventure (phase « game ») n'a ni onglets, ni barre d'hôte de l'aventure.
  const moduleGame = inRoom && phase === 'game';
  const inGame = inRoom && !isPreGame(phase) && phase !== 'ending' && !moduleGame;
  const offline = connection === 'offline' && (screen === 'room' || screen === 'resuming');
  const hostBar = Boolean(inGame && me?.isHost);
  const newSecrets = game.unread.length;
  const [tab, setTab] = useState('play');
  // Le salon et la fin n'ont pas d'onglets : la partie suivante repart sur « Partie ».
  useEffect(() => {
    if (!inGame) setTab('play');
  }, [inGame]);
  // Un calque prioritaire (mort, secret, personnage) cache aussi les onglets.
  const layered = Boolean(game.myDeath || game.intro || newSecrets > 0);

  useWakeLock(inGame || moduleGame);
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
    content = <RoomContent game={game} actions={controller} tab={inGame ? tab : null} />;
  }

  return (
    <main
      className={`ph${inGame && me && !me.alive && !game.myDeath ? ' spectator' : ''}${hostBar ? ' with-host' : ''}${inGame ? ' with-tabs' : ''}`}
    >
      {inRoom ? (
        <TopBar game={game} inGame={inGame}>
          {me?.isHost && !hostBar ? <AudioButton audio={game.audio} actions={controller} /> : null}
        </TopBar>
      ) : null}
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
      {inGame && !layered ? <Tabs tab={tab} onChange={setTab} game={game} /> : null}
      {hostBar ? <HostBar phase={phase} actions={controller} audio={game.audio} /> : null}
    </main>
  );
}
