// Coque du client télé : adresse du serveur, réveil et navigation à la télécommande.
import { describe, it, expect } from 'vitest';
import {
  canOpenRemote,
  isEmbeddedShell,
  isRemotePage,
  normalizeServerUrl,
  remoteTvUrl,
  resolveServerUrl
} from '../src/serverUrl.js';
import { checkHealth, waitForServer } from '../src/health.js';
import { findNext } from '../src/dpad.js';

const okResponse = { ok: true, json: async () => ({ status: 'ok' }) };

describe('adresse du serveur', () => {
  it('ajoute https et ignore le chemin', () => {
    expect(normalizeServerUrl(' mon-jeu.onrender.com/tv/ ')).toBe('https://mon-jeu.onrender.com');
  });

  it('refuse les saisies inutilisables et le http dans l\'application', () => {
    for (const input of ['', 'abc', 'deux mots.fr', 'ftp://jeu.fr', 'https://a:b@jeu.fr', null]) {
      expect(normalizeServerUrl(input)).toBeNull();
    }
    expect(normalizeServerUrl('http://jeu.fr', { requireHttps: true })).toBeNull();
    expect(normalizeServerUrl('http://localhost:3000')).toBe('http://localhost:3000');
  });

  it('APK : la saisie mémorisée passe avant la variable de build, sinon écran de saisie', () => {
    const base = { native: true, pageOrigin: 'https://localhost' };
    expect(resolveServerUrl({ ...base, stored: 'b.example.org', buildUrl: 'a.example.org' })).toBe('https://b.example.org');
    expect(resolveServerUrl({ ...base, stored: null, buildUrl: 'a.example.org' })).toBe('https://a.example.org');
    expect(resolveServerUrl({ ...base, stored: null, buildUrl: '' })).toBeNull();
  });

  it('APK sur la page distante : le serveur est l\'origine de la page', () => {
    expect(resolveServerUrl({ native: true, stored: 'autre.example.org', buildUrl: '', pageOrigin: 'https://game-night-qnj2.onrender.com' }))
      .toBe('https://game-night-qnj2.onrender.com');
    expect(isRemotePage('https://localhost')).toBe(false);
    expect(isRemotePage('http://localhost:3000')).toBe(false);
    expect(isEmbeddedShell('https://localhost')).toBe(true);
    expect(isEmbeddedShell('https://game-night-qnj2.onrender.com')).toBe(false);
  });

  it('hôtes chargeables par la WebView et adresse du client télé distant', () => {
    expect(canOpenRemote('https://game-night-qnj2.onrender.com')).toBe(true);
    expect(canOpenRemote('https://autre-jeu.onrender.com')).toBe(true);
    expect(canOpenRemote('https://onrender.com.example.org')).toBe(false);
    expect(canOpenRemote('https://jeu.example.org')).toBe(false);
    expect(remoteTvUrl('https://game-night-qnj2.onrender.com')).toBe('https://game-night-qnj2.onrender.com/tv/');
  });

  it('navigateur : l\'origine de la page par défaut', () => {
    expect(resolveServerUrl({ native: false, stored: null, buildUrl: undefined, pageOrigin: 'http://localhost:3000' }))
      .toBe('http://localhost:3000');
  });
});

describe('réveil du serveur', () => {
  it('interroge /health et exige status ok', async () => {
    const urls = [];
    const fetchFn = async (url) => {
      urls.push(url);
      return okResponse;
    };
    expect(await checkHealth('https://jeu.example.org', { fetchFn })).toBe(true);
    expect(urls).toEqual(['https://jeu.example.org/health']);
    const waking = async () => ({ ok: true, json: async () => { throw new Error('page HTML'); } });
    expect(await checkHealth('https://jeu.example.org', { fetchFn: waking })).toBe(false);
  });

  it('abandonne une tentative trop longue', async () => {
    const hanging = (url, { signal }) =>
      new Promise((_, reject) => signal.addEventListener('abort', () => reject(new Error('abandon'))));
    expect(await checkHealth('https://jeu.example.org', { fetchFn: hanging, timeoutMs: 5 })).toBe(false);
  });

  it('réessaie jusqu\'à la réponse', async () => {
    let calls = 0;
    const attempts = [];
    const fetchFn = async () => {
      calls += 1;
      if (calls < 3) throw new Error('endormi');
      return okResponse;
    };
    const result = await waitForServer('https://jeu.example.org', { fetchFn, retryMs: 1, onAttempt: (n) => attempts.push(n) });
    expect(result).toBe('ok');
    expect(attempts).toEqual([1, 2, 3]);
  });

  it('abandonne après le délai global, ou à la demande', async () => {
    let time = 0;
    const fetchFn = async () => {
      time += 40000;
      throw new Error('endormi');
    };
    expect(await waitForServer('https://jeu.example.org', { fetchFn, retryMs: 1, now: () => time })).toBe('timeout');
    const controller = new AbortController();
    controller.abort();
    expect(await waitForServer('https://jeu.example.org', { fetchFn, signal: controller.signal })).toBe('aborted');
  });
});

describe('D-pad', () => {
  const rect = (left, top) => ({ left, top, width: 100, height: 50 });

  it('choisit l\'élément le plus proche dans la direction, ou aucun', () => {
    const from = rect(0, 0);
    const others = [rect(300, 0), rect(150, 0), rect(0, 200)];
    expect(findNext(from, others, 'right')).toBe(1);
    expect(findNext(from, others, 'down')).toBe(2);
    expect(findNext(from, others, 'left')).toBe(-1);
    expect(findNext(from, others, 'up')).toBe(-1);
  });
});
