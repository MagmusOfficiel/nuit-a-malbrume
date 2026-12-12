// @vitest-environment jsdom
// T-99 : refus du serveur PLAYER_COUNT_MISMATCH au clic sur « Lancer », alors que le compte local
// paraît valide (hôte, 5 joueurs dans la plage 3–8 de L'Imposteur). Le texte du serveur doit s'afficher
// sur l'écran de réglages, sans crash, et le bouton Lancer doit rester présent.
import { describe, it, expect, afterEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import GameSettings from '../src/screens/GameSettings.jsx';
import { messageFor } from '../src/messages.js';

afterEach(cleanup);

// L'Imposteur : plage 3 à 8 joueurs. Avec 5 joueurs, le compte local est valide.
const IMPOSTEUR_PLAGE = { id: 'imposteur', name: "L'Imposteur", description: null, minPlayers: 3, maxPlayers: 8, settings: [] };
const MESSAGE_SERVEUR = "« L'Imposteur » se joue à 3 à 8 joueurs.";
const lancer = () => screen.getByRole('button', { name: `Lancer « ${IMPOSTEUR_PLAGE.name} »` });

describe('refus serveur PLAYER_COUNT_MISMATCH malgré un compte local valide', () => {
  it('affiche le message du serveur, rend l’écran sans crash et garde le bouton Lancer', async () => {
    const onLaunch = vi.fn(async () => ({
      ok: false,
      error: { code: 'PLAYER_COUNT_MISMATCH', message: MESSAGE_SERVEUR }
    }));
    render(<GameSettings entry={IMPOSTEUR_PLAGE} playerCount={5} onLaunch={onLaunch} onBack={() => {}} />);

    // Le compte local est valide : pas de message local, Lancer actif.
    expect(screen.queryByText(/Il manque|en trop/)).toBeNull();
    expect(lancer().disabled).toBe(false);

    fireEvent.click(lancer());
    expect(onLaunch).toHaveBeenCalledTimes(1);

    // Le texte renvoyé par le serveur s'affiche sur l'écran.
    expect(await screen.findByText(MESSAGE_SERVEUR)).toBeTruthy();

    // L'écran reste rendu : titre, libellé du nombre et bouton Lancer toujours présents.
    expect(screen.getByRole('heading', { name: IMPOSTEUR_PLAGE.name })).toBeTruthy();
    expect(screen.getByText('👥 3–8 joueurs')).toBeTruthy();
    await waitFor(() => expect(lancer().disabled).toBe(false));
    expect(lancer()).toBeTruthy();
  });

  it('sans message du serveur, affiche le message local messageFor(PLAYER_COUNT_MISMATCH)', async () => {
    const onLaunch = vi.fn(async () => ({ ok: false, error: { code: 'PLAYER_COUNT_MISMATCH' } }));
    render(<GameSettings entry={IMPOSTEUR_PLAGE} playerCount={5} onLaunch={onLaunch} onBack={() => {}} />);

    fireEvent.click(lancer());

    const texteLocal = messageFor('PLAYER_COUNT_MISMATCH');
    expect(texteLocal).toBe("Ce jeu n'est pas prévu pour ce nombre de joueurs.");
    expect(await screen.findByText(texteLocal)).toBeTruthy();
    expect(lancer()).toBeTruthy();
  });
});
