import { useEffect, useState } from 'react';
import { findMe } from '../state/reducer.js';
import { Footer, Screen } from '../components/ui.jsx';

/** Les images d'objets sont servies avec le client (assets/, docs/architecture.md §18). */
export const itemImageUrl = (adventureId, key) => (adventureId && key ? `/images/${adventureId}/items/${key}.png` : null);

/** Image d'un objet, remplacée par une icône si le fichier manque. */
function ItemImage({ url, alt, small = false }) {
  const [failed, setFailed] = useState(null);
  const size = small ? ' small-art' : '';
  if (!url || failed === url) {
    return (
      <div className={`item-art fallback${size}`} role={small ? undefined : 'img'} aria-label={small ? undefined : `${alt} (image indisponible)`} aria-hidden={small || undefined}>
        🎒
      </div>
    );
  }
  return <img className={`item-art${size}`} src={url} alt={small ? '' : alt} onError={() => setFailed(url)} />;
}

function ItemDetail({ item, game, actions, onBack }) {
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const paused = game.room.phase === 'paused';
  const adventureId = game.room.adventureId ?? game.adventure?.id;

  // La confirmation ne reste pas : l'objet peut être remontré.
  useEffect(() => {
    if (!sent) return undefined;
    const id = setTimeout(() => setSent(false), 4000);
    return () => clearTimeout(id);
  }, [sent]);

  const run = async (fn) => {
    setBusy(true);
    const ack = await fn(item.id);
    setBusy(false);
    return ack;
  };

  return (
    <>
      <Screen className="item-detail">
        <ItemImage url={itemImageUrl(adventureId, item.image)} alt={item.name} />
        <h1 className="ph-h2 big">{item.name}</h1>
        <p>{item.description}</p>
        {item.examined ? (
          <div className="examine-text">
            <p className="result-tag">🔍 Vu de près, par vous seul</p>
            <p className="result-text">{item.examineText ?? 'Rien de plus à remarquer.'}</p>
          </div>
        ) : null}
      </Screen>
      <Footer>
        <div role="status" aria-live="polite">
          {sent ? <p className="alive center-text small">✓ Affiché sur la télé</p> : null}
          {paused ? <p className="muted center-text small">Partie en pause : attendez la reprise.</p> : null}
        </div>
        <div className="pair">
          {item.examined ? null : (
            <button type="button" className="btn" disabled={busy || paused} onClick={() => run(actions.examine)}>
              🔍 Examiner
            </button>
          )}
          <button
            type="button"
            className="btn primary"
            disabled={busy || paused}
            onClick={async () => {
              const ack = await run(actions.showItem);
              setSent(ack.ok);
            }}
          >
            📺 Montrer à la TV
          </button>
        </div>
        <button type="button" className="btn ghost" onClick={onBack}>
          ← Tous mes objets
        </button>
      </Footer>
    </>
  );
}

/** Onglet Inventaire : mes objets, et ce que mes actions personnelles m'ont appris. */
export default function Inventory({ game, actions }) {
  const [openId, setOpenId] = useState(null);
  const unseen = game.newItemIds.length > 0 || game.inventoryNotice !== null;
  // Le bandeau « nouvel objet » est lu ici avant que les compteurs soient remis à zéro.
  const [notice, setNotice] = useState(game.inventoryNotice);
  useEffect(() => {
    if (game.inventoryNotice) setNotice(game.inventoryNotice);
    if (unseen) actions.markInventorySeen();
  }, [unseen, game.inventoryNotice, actions]);

  // Un objet perdu (donné, hérité) referme sa fiche.
  const item = game.inventory.find((i) => i.id === openId);
  if (item) return <ItemDetail key={item.id} item={item} game={game} actions={actions} onBack={() => setOpenId(null)} />;

  const adventureId = game.room.adventureId ?? game.adventure?.id;
  const alive = findMe(game)?.alive !== false;
  return (
    <Screen>
      <h1 className="ph-h2">Mon inventaire</h1>
      {notice ? <p className="hint-note">🎒 {notice}</p> : null}
      {game.inventory.length === 0 ? (
        <p className="muted">{alive ? 'Vous ne portez rien pour le moment.' : 'Vos affaires sont passées à un survivant.'}</p>
      ) : (
        <ul className="items">
          {game.inventory.map((i) => (
            <li key={i.id}>
              <button type="button" className="item-row" onClick={() => setOpenId(i.id)}>
                <ItemImage small url={itemImageUrl(adventureId, i.image)} alt={i.name} />
                <span className="item-name">{i.name}</span>
                <span className="muted small">{i.shown ? 'Montré' : i.examined ? 'Examiné' : 'Voir ›'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {game.actionResults.length > 0 ? (
        <>
          <h2 className="ph-kicker">Ce que j’ai découvert</h2>
          <ul className="discoveries">
            {game.actionResults.map((r) => (
              <li key={r.resultId}>
                <b>{r.label}</b>
                <p>{r.text}</p>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </Screen>
  );
}
