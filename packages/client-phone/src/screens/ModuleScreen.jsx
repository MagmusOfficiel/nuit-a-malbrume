// Partie d'un module autre que l'aventure : son écran est monté dans l'emplacement commun.
import { ModuleSlot } from '../../../ui-commun/src/ModuleSlot.jsx';
import { PHONE_SCREENS } from '../modules/index.js';
import { findMe } from '../state/reducer.js';
import { Footer, Screen, TvIcon } from '../components/ui.jsx';
import { Scores } from './Menu.jsx';

/** Écran générique : module sans écran téléphone dédié, ou écran en erreur. */
function GenericModulePhone({ game, actions }) {
  const current = game.room.game;
  const me = findMe(game);
  const over = Boolean(current?.over);
  return (
    <>
      <Screen center>
        <TvIcon />
        <h1 className="ph-h1">{current?.name ?? 'Partie en cours'}</h1>
        <p className="muted">{over ? 'Partie terminée !' : 'Suivez la partie sur la télé.'}</p>
        {over ? <Scores game={game} /> : null}
      </Screen>
      {over && me?.isHost ? (
        <Footer>
          <button type="button" className="btn primary" onClick={actions.returnToMenu}>
            Revenir au menu
          </button>
        </Footer>
      ) : null}
    </>
  );
}

export default function ModuleScreen({ game, actions }) {
  const gameId = game.room.game?.id ?? null;
  const me = findMe(game);
  const view = game.gameState?.gameId === gameId ? game.gameState.view : null;
  const privateView = game.gamePrivate?.gameId === gameId ? game.gamePrivate.view : null;
  return (
    <ModuleSlot
      gameId={gameId}
      screens={PHONE_SCREENS}
      fallback={<GenericModulePhone game={game} actions={actions} />}
      screenProps={{
        view,
        privateView,
        me,
        players: game.room.players,
        isHost: Boolean(me?.isHost),
        scores: game.scores,
        over: Boolean(game.room.game?.over),
        clockOffset: game.clockOffset ?? 0,
        roomCode: game.room.code,
        act: actions.gameAction,
        returnToMenu: actions.returnToMenu
      }}
    />
  );
}
