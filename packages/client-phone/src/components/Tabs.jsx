/** Onglets Partie / Inventaire, en bas de l'écran, à portée de pouce. */
export default function Tabs({ tab, onChange, game }) {
  const count = game.inventory.length;
  const fresh = game.newItemIds.length > 0 || game.inventoryNotice !== null;
  // Ce qui attend le joueur dans l'autre onglet.
  const waiting = tab === 'inventory' && (game.room.phase === 'vote' ? 'vote en cours' : game.room.phase === 'puzzle' ? 'énigme en cours' : null);

  const arrows = (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    const next = tab === 'play' ? 'inventory' : 'play';
    onChange(next);
    e.currentTarget.querySelector(`#tab-${next}`)?.focus();
  };

  const props = (id) => ({
    type: 'button',
    role: 'tab',
    id: `tab-${id}`,
    'aria-selected': tab === id,
    'aria-controls': `pane-${id}`,
    tabIndex: tab === id ? 0 : -1,
    onClick: () => onChange(id)
  });

  return (
    <div className="tabs" role="tablist" aria-label="Écrans de la manette" onKeyDown={arrows}>
      <button {...props('play')}>
        Partie
        {waiting ? <span className="badge">{waiting}</span> : null}
      </button>
      <button {...props('inventory')}>
        🎒 Inventaire{count > 0 ? ` (${count})` : ''}
        {fresh && tab !== 'inventory' ? <span className="badge">nouveau</span> : null}
      </button>
    </div>
  );
}
