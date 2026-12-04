// Navigation à la télécommande : les flèches déplacent le focus vers l'élément le plus proche
// dans la direction voulue. OK / Entrée active nativement le bouton focusé.

const DIRECTIONS = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right'
};

const SELECTOR = 'button:not([disabled]), input:not([disabled]), [data-focusable]';

const center = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

/** Indice du rectangle le plus proche de `from` dans la direction, ou -1. */
export function findNext(from, rects, direction) {
  const origin = center(from);
  const horizontal = direction === 'left' || direction === 'right';
  const sign = direction === 'right' || direction === 'down' ? 1 : -1;
  let best = -1;
  let bestScore = Infinity;
  rects.forEach((rect, i) => {
    const c = center(rect);
    const ahead = (horizontal ? c.x - origin.x : c.y - origin.y) * sign;
    if (ahead <= 1) return;
    const aside = Math.abs(horizontal ? c.y - origin.y : c.x - origin.x);
    const score = ahead + aside * 2;
    if (score < bestScore) {
      best = i;
      bestScore = score;
    }
  });
  return best;
}

/** Gestionnaire keydown. Le focus reste dans le calque [data-focus-scope] s'il y en a un. */
export function handleDpadKey(event, doc = document) {
  const direction = DIRECTIONS[event.key];
  if (!direction) return;
  const scope = doc.querySelector('[data-focus-scope]') ?? doc.body;
  const items = Array.from(scope.querySelectorAll(SELECTOR));
  if (!items.length) return;
  const active = doc.activeElement;
  // Dans un champ de saisie, gauche et droite déplacent le curseur.
  if (active?.tagName === 'INPUT' && (direction === 'left' || direction === 'right')) return;
  event.preventDefault();
  if (!items.includes(active)) {
    items[0].focus();
    return;
  }
  const others = items.filter((el) => el !== active);
  const next = findNext(active.getBoundingClientRect(), others.map((el) => el.getBoundingClientRect()), direction);
  if (next >= 0) others[next].focus();
}
