// @vitest-environment jsdom
// Écrans de connexion : focus initial, saisie de secours et passage au réveil du serveur.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { App } from '../src/App.jsx';
import { STORAGE_KEY } from '../src/serverUrl.js';

// Stockage en mémoire : les Node récents masquent le localStorage de jsdom par le leur.
beforeEach(() => {
  const data = new Map();
  vi.stubGlobal('localStorage', {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value))
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('connexion de la télé', () => {
  it('sans adresse : saisie focusée, puis erreur ou réveil du serveur', async () => {
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    render(<App native buildUrl="" />);
    const field = screen.getByLabelText('Adresse du serveur');
    expect(document.activeElement).toBe(field);

    fireEvent.change(field, { target: { value: 'abc' } });
    fireEvent.click(screen.getByText('Valider'));
    expect(screen.getByRole('alert')).toBeTruthy();

    fireEvent.change(field, { target: { value: 'mon-jeu.onrender.com' } });
    fireEvent.click(screen.getByText('Valider'));
    expect(screen.getByText('Réveil du serveur…')).toBeTruthy();
    expect(window.localStorage.getItem(STORAGE_KEY)).toBe('https://mon-jeu.onrender.com');
    expect(document.activeElement.textContent).toBe("Changer l'adresse");
  });

  it('serveur réveillé : écran suivant, avec un bouton focusé', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ status: 'ok' }) }));
    render(<App native buildUrl="https://mon-jeu.onrender.com" />);
    expect(await screen.findByText('Serveur connecté.')).toBeTruthy();
    expect(document.activeElement.tagName).toBe('BUTTON');
  });

  it('APK : serveur réveillé, la coquille charge le client télé distant (/tv/)', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ status: 'ok' }) }));
    const opened = [];
    render(
      <App native buildUrl="https://game-night-qnj2.onrender.com" pageOrigin="https://localhost" openRemote={(url) => opened.push(url)} />
    );
    await vi.waitFor(() => expect(opened).toEqual(['https://game-night-qnj2.onrender.com/tv/']));
    expect(screen.queryByText('Serveur connecté.')).toBeNull();
  });

  it('APK : un hôte hors liste reste dans le client embarqué', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ status: 'ok' }) }));
    const opened = [];
    render(<App native buildUrl="https://jeu.example.org" pageOrigin="https://localhost" openRemote={(url) => opened.push(url)} />);
    expect(await screen.findByText('Serveur connecté.')).toBeTruthy();
    expect(opened).toEqual([]);
  });

  it('« Quitter » ouvre le calque avec le focus sur « Rester »', async () => {
    vi.stubGlobal('fetch', async () => ({ ok: true, json: async () => ({ status: 'ok' }) }));
    render(<App native buildUrl="https://mon-jeu.onrender.com" />);
    await screen.findByText('Serveur connecté.');
    fireEvent.click(screen.getByText('Quitter'));
    expect(document.activeElement.textContent).toBe('Rester');
    fireEvent.click(screen.getByText('Rester'));
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});
