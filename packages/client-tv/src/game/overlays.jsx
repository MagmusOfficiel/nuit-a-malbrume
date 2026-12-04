// Éléments déclenchés par les joueurs : objet montré à la télé et annonces d'actions personnelles.
// La télé n'a aucun bouton : l'objet disparaît de lui-même.
import { characterById, playerById, useNow } from './ui.jsx';
import { ItemImage, Portrait } from './media.jsx';

/** Objet montré par un joueur ; plusieurs objets se succèdent (voir itemShows dans le réducteur). */
export function ItemSpotlight({ game }) {
  const shows = game.itemShows;
  const now = useNow(shows.length > 0);
  const current = shows.find((s) => s.until > now);
  if (!current) return null;
  const player = current.byPlayerId ? playerById(game, current.byPlayerId) : null;
  const character = current.byCharacterId ? characterById(game, current.byCharacterId) : null;
  const who = [character?.name, player && `(${player.name})`].filter(Boolean).join(' ');
  return (
    <aside className="spotlight" role="status">
      <div key={current.itemId} className="spotlight-card">
        <ItemImage game={game} imageKey={current.image} />
        <div>
          <p className="spotlight-by" style={{ '--c': character?.color ?? 'var(--mb-ember-300)' }}>
            {who ? `Montré par ${who}` : 'Objet découvert'}
          </p>
          <h2>{current.name}</h2>
          <p className="spotlight-text">{current.description}</p>
        </div>
      </div>
    </aside>
  );
}

/** Annonces d'actions personnelles en mode « tv » : les dernières du vote en cours. */
export function Announcements({ game, limit }) {
  const list = game.announcements.slice(-limit);
  if (!list.length) return null;
  return (
    <div className="announcements" aria-live="polite">
      {list.map((a) => (
        <div key={a.resultId} className="announcement">
          <Portrait game={game} characterId={a.characterId} size="s" />
          <p>
            <strong style={{ color: characterById(game, a.characterId)?.color }}>{a.name}</strong>
            {' : '}
            {a.text}
          </p>
        </div>
      ))}
    </div>
  );
}
