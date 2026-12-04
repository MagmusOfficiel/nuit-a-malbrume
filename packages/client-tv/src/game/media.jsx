// Images de la télé. Chacune a un repli : jamais d'image cassée à l'écran.
import { useState } from 'react';
import { assetUrl, itemImagePath, portraitPath } from './assets.js';
import { characterById } from './ui.jsx';

/** Affiche l'image, ou `fallback` si elle est absente ou illisible. */
export function AssetImage({ path, className, fallback = null }) {
  const src = assetUrl(path);
  // L'échec est mémorisé par adresse : une autre image sera de nouveau tentée.
  const [failed, setFailed] = useState(null);
  if (!src || failed === src) return fallback;
  return <img className={className} src={src} alt="" onError={() => setFailed(src)} />;
}

/** Décor plein écran. Sans image, rien n'est rendu : le fond dégradé de la télé reste. */
export function Backdrop({ path }) {
  const src = assetUrl(path);
  const [failed, setFailed] = useState(null);
  if (!src || failed === src) return null;
  return (
    <div className="backdrop" aria-hidden="true">
      <img key={src} src={src} alt="" onError={() => setFailed(src)} />
      <div className="backdrop-veil" />
    </div>
  );
}

/** Portrait rond ; la pastille de couleur et l'initiale restent dessous en repli. */
export function Portrait({ game, characterId, size = 'm' }) {
  const character = characterById(game, characterId);
  if (!character) return null;
  return (
    <span className={`portrait portrait-${size}`} style={{ '--c': character.color }} role="img" aria-label={character.name}>
      <span aria-hidden="true">{character.name.charAt(0).toUpperCase()}</span>
      <AssetImage path={portraitPath(game.adventure?.id, character)} />
    </span>
  );
}

function ItemIcon() {
  return (
    <svg className="item-art item-icon" viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 6 56 18v28L32 58 8 46V18Z M8 18l24 12 24-12 M32 30v28" fill="none" stroke="currentColor" strokeWidth="3" />
    </svg>
  );
}

export function ItemImage({ game, imageKey }) {
  return <AssetImage className="item-art" path={itemImagePath(game.adventure?.id, imageKey)} fallback={<ItemIcon />} />;
}
