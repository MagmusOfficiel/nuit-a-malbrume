// Emplacement où chaque module de jeu monte son écran (télé ou téléphone).
// Chaque client tient un registre { [gameId]: Composant } (src/modules/index.js). Un module sans
// écran, ou dont l'écran plante, affiche le repli : la salle reste utilisable (retour au menu).
import { Component } from 'react';

/** Garde-fou : une erreur dans l'écran d'un module ne fait pas tomber toute l'application. */
class ModuleBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error) {
    console.error(`[module ${this.props.gameId}] écran en erreur :`, error);
  }

  componentDidUpdate(previous) {
    if (previous.gameId !== this.props.gameId && this.state.failed) this.setState({ failed: false });
  }

  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * @param {object} props
 * @param {string|null} props.gameId module actif
 * @param {Record<string, import('react').ComponentType<any>>} props.screens registre des écrans
 * @param {import('react').ReactNode} props.fallback écran générique
 * @param {object} [props.screenProps] propriétés passées à l'écran du module (vue, actions…)
 */
export function ModuleSlot({ gameId, screens, fallback, screenProps = {} }) {
  const Screen = gameId && Object.prototype.hasOwnProperty.call(screens, gameId) ? screens[gameId] : null;
  return (
    <div className="module-slot" data-game-id={gameId ?? ''}>
      {Screen ? (
        <ModuleBoundary gameId={gameId} fallback={fallback}>
          <Screen {...screenProps} />
        </ModuleBoundary>
      ) : (
        fallback
      )}
    </div>
  );
}
