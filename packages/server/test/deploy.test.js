// Configuration de déploiement (Render, offre gratuite) : render.yaml, scripts, santé,
// service des clients construits et CORS de la WebView Capacitor.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGameServer, originChecker } from '../src/server.js';
import { publicBaseUrl } from '../src/gateway.js';
import { miniCatalog } from './helpers.js';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '..', '..', '..');
const silentLogger = { info() {}, warn() {}, error() {} };

describe('render.yaml et scripts de déploiement', () => {
  const yaml = readFileSync(join(root, 'render.yaml'), 'utf8');
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));

  it('service web gratuit, build et démarrage simples, contrôle de santé sur /health', () => {
    expect(yaml).toMatch(/^\s*(- )?type: web$/m);
    expect(yaml).toMatch(/^\s*runtime: node$/m);
    expect(yaml).toMatch(/^\s*plan: free$/m);
    expect(yaml).toMatch(/^\s*buildCommand: npm run render:build$/m);
    expect(yaml).toMatch(/^\s*startCommand: npm start$/m);
    expect(yaml).toMatch(/^\s*healthCheckPath: \/health$/m);
  });

  it('aucune commande de déploiement ne contient && ni |', () => {
    for (const name of ['start', 'build', 'render:build']) {
      expect(pkg.scripts[name]).toBeTruthy();
      expect(pkg.scripts[name]).not.toMatch(/&&|\|/);
    }
    const build = yaml.match(/buildCommand: (.*)/)[1];
    const start = yaml.match(/startCommand: (.*)/)[1];
    expect(build).not.toMatch(/&&|\|/);
    expect(start).not.toMatch(/&&|\|/);
  });
});

describe('serveur tel que déployé', () => {
  let tmp;
  let phoneDist;
  let tvDist;
  let server;
  let base;

  beforeAll(async () => {
    tmp = mkdtempSync(join(tmpdir(), 'malbrume-deploy-'));
    phoneDist = join(tmp, 'phone');
    tvDist = join(tmp, 'tv');
    mkdirSync(phoneDist);
    writeFileSync(join(phoneDist, 'index.html'), '<!doctype html><title>Manette Malbrume</title>');
    server = createGameServer({
      catalog: miniCatalog(),
      publicUrl: 'https://malbrume.onrender.com',
      phoneDist,
      tvDist,
      logger: silentLogger,
      sweepIntervalMs: 60 * 60 * 1000
    });
    const port = await server.listen(0, '127.0.0.1');
    base = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await server.close();
    rmSync(tmp, { recursive: true, force: true });
  });

  it('GET /health répond 200 avec un JSON d\'état', async () => {
    const res = await fetch(`${base}/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe('ok');
    expect(typeof body.protocol).toBe('number');
    // L'écran « réveil du serveur » de l'APK lit cette réponse depuis une autre origine.
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
  });

  it('sert le client téléphone sur /', async () => {
    const res = await fetch(`${base}/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('Manette Malbrume');
  });

  it('répond 503 sur /tv/ tant que le client télé n\'est pas construit', async () => {
    const res = await fetch(`${base}/tv/`);
    expect(res.status).toBe(503);
  });

  it('sert le client télé sur /tv/ une fois construit', async () => {
    mkdirSync(tvDist);
    writeFileSync(join(tvDist, 'index.html'), '<!doctype html><title>Télé Malbrume</title>');
    const res = await fetch(`${base}/tv/`);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('Télé Malbrume');
  });

  it('CORS : la WebView Capacitor et PUBLIC_URL sont autorisées, une origine inconnue ne l\'est pas', async () => {
    const handshake = (origin) =>
      fetch(`${base}/socket.io/?EIO=4&transport=polling`, { headers: { Origin: origin } });

    const allowedCapacitor = await handshake('https://localhost');
    expect(allowedCapacitor.headers.get('access-control-allow-origin')).toBe('https://localhost');

    const allowedPublic = await handshake('https://malbrume.onrender.com');
    expect(allowedPublic.headers.get('access-control-allow-origin')).toBe('https://malbrume.onrender.com');

    const refused = await handshake('https://site-inconnu.example.org');
    expect(refused.headers.get('access-control-allow-origin')).toBeNull();
  });
});

// Adresse de production réelle (service Render « nuit-a-malbrume ») : tests purs, sans serveur.
describe('origine et QR en production (https://nuit-a-malbrume.onrender.com)', () => {
  const PROD = 'https://nuit-a-malbrume.onrender.com';
  const verdict = (check, origin) => {
    let allowed;
    check(origin, (_err, ok) => {
      allowed = ok;
    });
    return allowed;
  };

  it('CORS : l\'origine Render et la WebView Capacitor (https://localhost) sont autorisées', () => {
    const check = originChecker({ publicUrl: PROD });
    expect(verdict(check, PROD)).toBe(true);
    expect(verdict(check, 'https://localhost')).toBe(true);
    expect(verdict(check, 'https://site-inconnu.example.org')).toBe(false);
  });

  it('QR : avec RENDER_EXTERNAL_URL (PUBLIC_URL absente), joinUrl commence par https://nuit-a-malbrume.onrender.com/?code=', () => {
    const base = publicBaseUrl(PROD, {});
    expect(base).toBe(PROD);
    const joinUrl = `${base}/?code=KFTR`;
    expect(joinUrl).toBe('https://nuit-a-malbrume.onrender.com/?code=KFTR');
    expect(joinUrl).not.toMatch(/localhost|127\.0\.0\.1|192\.168\./);
  });

  it('QR : sans variable, l\'hôte transmis par Render (x-forwarded-host, https) donne la même adresse', () => {
    const handshake = {
      headers: { host: 'nuit-a-malbrume.onrender.com', 'x-forwarded-host': 'nuit-a-malbrume.onrender.com', 'x-forwarded-proto': 'https' }
    };
    expect(publicBaseUrl(null, handshake)).toBe(PROD);
  });
});
