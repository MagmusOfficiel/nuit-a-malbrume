// Empaquetage : manifeste Android TV, bannière, configuration Capacitor et workflow.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pkgDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const root = resolve(pkgDir, '..', '..');
const main = join(pkgDir, 'android', 'app', 'src', 'main');
const read = (...parts) => readFileSync(join(...parts), 'utf8');

describe('projet Android TV', () => {
  const manifest = read(main, 'AndroidManifest.xml');

  it('déclare leanback et tactile facultatifs, les deux lanceurs, la bannière et le paysage', () => {
    expect(manifest).toMatch(/android\.software\.leanback" android:required="false"/);
    expect(manifest).toMatch(/android\.hardware\.touchscreen" android:required="false"/);
    expect(manifest).toContain('android.intent.category.LEANBACK_LAUNCHER');
    expect(manifest).toContain('android.intent.category.LAUNCHER');
    expect(manifest).toContain('android:banner="@drawable/banner"');
    expect(manifest).toContain('android:screenOrientation="sensorLandscape"');
  });

  it('fournit une bannière PNG de 320 × 180', () => {
    const png = readFileSync(join(main, 'res', 'drawable-xhdpi', 'banner.png'));
    expect(png.subarray(1, 4).toString('ascii')).toBe('PNG');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([320, 180]);
  });

  it('embarque le build local (aucune URL distante dans Capacitor)', () => {
    const config = JSON.parse(read(pkgDir, 'capacitor.config.json'));
    expect(config.webDir).toBe('dist');
    expect(config.server.url).toBeUndefined();
  });

  it('s\'appelle GameNight et peut charger le client télé de game-night-qnj2.onrender.com', async () => {
    const config = JSON.parse(read(pkgDir, 'capacitor.config.json'));
    expect(config.appName).toBe('GameNight');
    const strings = read(main, 'res', 'values', 'strings.xml');
    expect(strings).toContain('<string name="app_name">GameNight</string>');
    expect(strings).toContain('<string name="title_activity_main">GameNight</string>');
    const { REMOTE_HOSTS } = await import('../src/serverUrl.js');
    expect(config.server.allowNavigation).toEqual(REMOTE_HOSTS);
    expect(REMOTE_HOSTS).toContain('game-night-qnj2.onrender.com');
  });

  it('produit un APK nommé GameNight', () => {
    expect(read(pkgDir, 'android', 'app', 'build.gradle')).toMatch(/archivesName = 'GameNight'/);
  });

  it('n\'utilise aucun service Google payant ni Chromecast', () => {
    const gradle = read(pkgDir, 'android', 'app', 'build.gradle');
    expect(gradle).not.toMatch(/play-services|firebase|cast-framework/i);
  });
});

describe('workflow android-tv.yml', () => {
  const yaml = read(root, '.github', 'workflows', 'android-tv.yml');

  it('Node 20, JDK 17, tests, build, cap sync, APK debug ou release, artefact', () => {
    expect(yaml).toMatch(/node-version: 20\b/);
    expect(yaml).toMatch(/java-version: 17\b/);
    for (const step of ['npm ci', 'npm test', 'cap sync android', 'assembleDebug', 'assembleRelease', 'actions/upload-artifact@v4']) {
      expect(yaml).toContain(step);
    }
  });

  it('artefact GameNight et adresse par défaut https://game-night-qnj2.onrender.com', () => {
    expect(yaml).toMatch(/^\s*name: GameNight$/m);
    expect(yaml).toContain("vars.SERVER_URL || 'https://game-night-qnj2.onrender.com'");
    expect(yaml).not.toMatch(/www\.game-night/);
  });

  it('garde gradlew en LF et le rend exécutable avant Gradle', () => {
    const attributes = read(root, '.gitattributes');
    expect(attributes).toMatch(/^gradlew text eol=lf\r?$/m);
    expect(attributes).toMatch(/^\*\.sh text eol=lf\r?$/m);
    expect(read(pkgDir, 'android', 'gradlew')).not.toContain('\r');
    const chmod = yaml.indexOf('chmod +x packages/client-tv/android/gradlew');
    expect(chmod).toBeGreaterThan(-1);
    expect(chmod).toBeLessThan(yaml.indexOf('./gradlew '));
  });

  it('aucune commande n\'enchaîne avec && ni |', () => {
    const commands = [...yaml.matchAll(/^\s*run: (.*)$/gm)].map((m) => m[1]);
    expect(commands.length).toBeGreaterThan(4);
    for (const command of commands) expect(command).not.toMatch(/&&|\|/);
  });
});
