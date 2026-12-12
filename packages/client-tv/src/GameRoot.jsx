// Point d'entrée des écrans de jeu (docs/design.md §5) : accueil, puis salle et partie.
// `serverUrl` est l'origine passée à Socket.IO ; le serveur est déjà réveillé ici.
import { useEffect, useState, useSyncExternalStore } from 'react';
import { io } from 'socket.io-client';
import { createTvController } from './game/controller.js';
import { GameScreen } from './game/GameScreen.jsx';
import { createAudioManager } from './audio/audioManager.js';
import { connectGameSound } from './audio/gameSound.js';
import { createNarrator } from './audio/loupsSound.js';
import { SoundBadge, MuteButton } from './audio/SoundBadge.jsx';

function Help({ onBack }) {
  return (
    <main className="screen">
      <h2>Comment jouer</h2>
      <p>Créez une salle, puis scannez le QR code avec vos téléphones : ils servent de manettes.</p>
      <p>L'hôte, le premier arrivé, choisit le jeu et ses réglages sur son téléphone.</p>
      <p>Les scores s'additionnent d'un jeu à l'autre tant que la salle reste ouverte.</p>
      <p>Dans l'aventure, la majorité l'emporte… et tout le monde n'en reviendra pas.</p>
      <div className="actions">
        <button type="button" className="mb-focusable primary" data-autofocus autoFocus onClick={onBack}>
          Retour
        </button>
      </div>
    </main>
  );
}

function Home({ notice, native, onCreate, onHelp, onChangeUrl, onQuit }) {
  return (
    <main className="screen">
      <h1 className="logo">GameNight</h1>
      <p>La salle de jeux entre amis : la télé affiche le jeu, chaque téléphone sert de manette. 2 à 6 joueurs.</p>
      {notice && (
        <p className="error" role="alert">
          {notice}
        </p>
      )}
      <div className="actions">
        <button type="button" className="mb-focusable primary" data-autofocus autoFocus onClick={onCreate}>
          Créer une salle
        </button>
        <button type="button" className="mb-focusable" onClick={onHelp}>
          Comment jouer
        </button>
        {native && (
          <button type="button" className="mb-focusable" onClick={onChangeUrl}>
            Changer l'adresse
          </button>
        )}
        {native && (
          <button type="button" className="mb-focusable" onClick={onQuit}>
            Quitter
          </button>
        )}
      </div>
      <p role="status" className="url">
        Serveur connecté.
      </p>
    </main>
  );
}

function Game({ controller, ...props }) {
  const snapshot = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const [help, setHelp] = useState(false);

  if (snapshot.screen === 'home') {
    if (help) return <Help onBack={() => setHelp(false)} />;
    return <Home {...props} notice={snapshot.notice} onCreate={controller.createRoom} onHelp={() => setHelp(true)} />;
  }
  if (snapshot.screen === 'replaced') {
    return (
      <main className="screen">
        <p>Cette salle est affichée sur un autre écran.</p>
        <div className="actions">
          <button type="button" className="mb-focusable primary" data-autofocus autoFocus onClick={controller.takeBack}>
            Reprendre ici
          </button>
        </div>
      </main>
    );
  }
  return (
    <>
      <GameScreen game={snapshot.game} joinUrl={snapshot.joinUrl} onCloseRoom={controller.closeRoom} onSelectGame={controller.selectGame} />
      {snapshot.connection === 'offline' && (
        <div className="toast" role="status">
          Connexion perdue · reconnexion…
        </div>
      )}
    </>
  );
}

export function GameRoot({ serverUrl, native, onChangeUrl, onQuit }) {
  const [session, setSession] = useState(null);

  useEffect(() => {
    const socket = io(serverUrl, { autoConnect: false, transports: ['websocket', 'polling'] });
    const controller = createTvController({ socket, storage: window.localStorage, serverUrl });
    // Créé dès l'accueil : le premier appui sur la télécommande débloque le son.
    const audio = createAudioManager();
    // Voix off des modules (Loups de Malbrume) : synthèse vocale du navigateur, au volume de l'hôte.
    const narrator = createNarrator({ getSettings: () => {
        const s = audio.getSnapshot();
        return { volume: s.volume, muted: s.muted || s.localMuted };
      }
    });
    const disconnectSound = connectGameSound({ socket, controller, audio, narrator });
    setSession({ controller, audio });
    controller.start();
    return () => {
      disconnectSound();
      narrator.stop();
      audio.destroy();
      controller.destroy();
    };
  }, [serverUrl]);

  if (!session) return null;
  return (
    <>
      <Game
        controller={session.controller}
        native={native}
        onChangeUrl={onChangeUrl}
        onQuit={onQuit}
      />
      <SoundBadge audio={session.audio} />
      <MuteButton audio={session.audio} />
    </>
  );
}
