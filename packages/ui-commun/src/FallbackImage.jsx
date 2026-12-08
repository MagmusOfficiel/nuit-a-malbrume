// Image avec repli : l'image de remplacement s'affiche tant que le fichier manque (pas d'adresse,
// fichier absent ou illisible) et pendant le chargement. Jamais d'icône d'image cassée à l'écran.
import { useState } from 'react';

/** Image de remplacement par défaut : un cadre neutre et le libellé de l'image. */
export function PlaceholderArt({ label }) {
  return (
    <span className="fallback-art" role="img" aria-label={label ? `${label} (image à venir)` : 'Image à venir'}>
      <svg viewBox="0 0 64 48" aria-hidden="true" focusable="false">
        <rect x="2" y="2" width="60" height="44" rx="6" fill="none" stroke="currentColor" strokeWidth="3" />
        <circle cx="20" cy="17" r="5" fill="currentColor" />
        <path d="M6 42 24 26l10 9 8-7 16 14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
      </svg>
      {label ? <span className="fallback-art-label">{label}</span> : null}
    </span>
  );
}

/**
 * @param {object} props
 * @param {string|null} props.src adresse de l'image (null : image pas encore fournie)
 * @param {string} [props.alt] texte alternatif (vide : image décorative)
 * @param {import('react').ReactNode} [props.placeholder] repli personnalisé
 */
export function FallbackImage({ src, alt = '', placeholder, className = '' }) {
  // L'état est mémorisé par adresse : une nouvelle adresse est de nouveau tentée.
  const [status, setStatus] = useState({ src: null, value: 'loading' });
  const current = status.src === src ? status.value : 'loading';
  const fallback = placeholder ?? <PlaceholderArt label={alt} />;

  if (!src || current === 'error') {
    return <span className={`fallback-image is-missing ${className}`.trim()}>{fallback}</span>;
  }
  return (
    <span className={`fallback-image${current === 'ok' ? ' is-loaded' : ' is-loading'} ${className}`.trim()}>
      {current === 'ok' ? null : fallback}
      <img
        src={src}
        alt={alt}
        hidden={current !== 'ok'}
        onLoad={() => setStatus({ src, value: 'ok' })}
        onError={() => setStatus({ src, value: 'error' })}
      />
    </span>
  );
}
