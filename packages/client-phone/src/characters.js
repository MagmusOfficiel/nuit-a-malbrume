// Noms et couleurs des personnages : tout vient du résumé de l'aventure.

const fallbackColor = (index) => `var(--mb-char-${(Math.max(0, index) % 6) + 1})`;

export function characterById(adventure, characterId) {
  const index = adventure?.characters.findIndex((c) => c.id === characterId) ?? -1;
  if (index < 0) return null;
  const c = adventure.characters[index];
  return { ...c, color: c.color ?? fallbackColor(index) };
}

/** Pastille d'un joueur : couleur du personnage, sinon couleur d'ordre d'arrivée. */
export function playerBadge(game, player) {
  const character = characterById(game.adventure, player.characterId);
  const index = game.room?.players.findIndex((p) => p.id === player.id) ?? 0;
  return {
    color: character?.color ?? fallbackColor(index),
    initial: (character?.name ?? player.name).charAt(0).toUpperCase(),
    label: character?.name ?? player.name,
    character
  };
}
