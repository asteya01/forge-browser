'use strict';
// Builds ready-to-run Forge Browser folders for Linux, Windows and macOS from the Electron runtime
// (no signing). Usage: node build/package.js [linux-x64] [win32-x64] [darwin-arm64] [darwin-x64]
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist');
const pkg = require('../package.json');
const VERSION = pkg.version;
const ELECTRON = require('electron/package.json').version;
const APP_FILES = ['package.json', 'main.js', 'lib', 'preload', 'ui', 'pages', 'assets'];

function rm(p) { fs.rmSync(p, { recursive: true, force: true }); }
function copyApp(dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const f of APP_FILES) fs.cpSync(path.join(ROOT, f), path.join(dest, f), { recursive: true });
  // the shipped copy needs no build-only fields
  const p = JSON.parse(fs.readFileSync(path.join(dest, 'package.json'), 'utf8'));
  delete p.devDependencies; delete p.dependencies; delete p.scripts;
  fs.writeFileSync(path.join(dest, 'package.json'), JSON.stringify(p, null, 2));
}
function unzip(zip, dest) { fs.mkdirSync(dest, { recursive: true }); execFileSync('unzip', ['-q', '-o', zip, '-d', dest]); }
function zipDir(dir, zipPath) {
  rm(zipPath);
  execFileSync('zip', ['-q', '-r', '-y', zipPath, path.basename(dir)], { cwd: path.dirname(dir) });
}
async function runtime(platform, arch) {
  const { downloadArtifact } = await import('@electron/get');
  return downloadArtifact({ version: ELECTRON, artifactName: 'electron', platform, arch });
}

async function linux(arch = 'x64') {
  const name = `forge-browser-${VERSION}-linux-${arch}`;
  const dir = path.join(OUT, name);
  rm(dir);
  if (arch === process.arch || (arch === 'x64' && process.arch === 'x64')) fs.cpSync(path.join(ROOT, 'node_modules/electron/dist'), dir, { recursive: true });
  else unzip(await runtime('linux', arch), dir);
  fs.renameSync(path.join(dir, 'electron'), path.join(dir, 'forge-browser-bin'));
  rm(path.join(dir, 'resources/default_app.asar'));
  copyApp(path.join(dir, 'resources/app'));
  fs.copyFileSync(path.join(ROOT, 'assets/icon.png'), path.join(dir, 'forge-browser.png'));
  fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(dir, 'LICENSE'));
  fs.writeFileSync(path.join(dir, 'forge-browser'), `#!/bin/sh
# Starts Forge Browser. Chromium's sandbox needs either a setuid helper or user namespaces.
HERE="$(dirname "$(readlink -f "$0")")"
if [ ! -u "$HERE/chrome-sandbox" ] && ! unshare -Ur true 2>/dev/null; then
  if [ "$FORGE_ALLOW_NO_SANDBOX" = "1" ]; then
    echo "Warning: starting without the Chromium sandbox." >&2
    exec "$HERE/forge-browser-bin" --no-sandbox "$@"
  fi
  cat >&2 <<MSG
Forge Browser can't start its security sandbox on this system.
Fix it once with:
  sudo chown root "$HERE/chrome-sandbox" && sudo chmod 4755 "$HERE/chrome-sandbox"
Or, if you accept the risk, run:  FORGE_ALLOW_NO_SANDBOX=1 "$0"
MSG
  exit 1
fi
exec "$HERE/forge-browser-bin" "$@"
`, { mode: 0o755 });
  fs.writeFileSync(path.join(dir, 'forge-browser.desktop'), `[Desktop Entry]
Type=Application
Name=Forge Browser
Comment=Forge ahead.
Exec=sh -c 'exec "$(dirname "$(readlink -f "%k")")/forge-browser" %U'
Icon=forge-browser
Terminal=false
Categories=Network;WebBrowser;
MimeType=text/html;x-scheme-handler/http;x-scheme-handler/https;
`);
  fs.writeFileSync(path.join(dir, 'README.txt'), `Forge Browser ${VERSION} (Linux, ${arch === 'arm64' ? 'ARM 64-bit' : 'Intel/AMD 64-bit'})

Run:   ./forge-browser
No install needed. Move this folder anywhere you like.

If it says the sandbox can't start, run the one-line fix it prints (needs sudo, once).
`);
  const zip = path.join(OUT, name + '.zip'); zipDir(dir, zip); return zip;
}

async function win32() {
  const name = `forge-browser-${VERSION}-windows-x64`;
  const dir = path.join(OUT, name);
  rm(dir); unzip(await runtime('win32', 'x64'), dir);
  fs.renameSync(path.join(dir, 'electron.exe'), path.join(dir, 'Forge Browser.exe'));
  rm(path.join(dir, 'resources/default_app.asar'));
  copyApp(path.join(dir, 'resources/app'));
  fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(dir, 'LICENSE.txt'));
  fs.writeFileSync(path.join(dir, 'README.txt'), `Forge Browser ${VERSION} (Windows, 64-bit)\r\n\r\nRun "Forge Browser.exe". No install needed; move this folder anywhere you like.\r\nWindows SmartScreen may warn because this build is not code-signed. Choose "More info", then "Run anyway".\r\n`);
  const zip = path.join(OUT, name + '.zip'); zipDir(dir, zip); return zip;
}

async function darwin(arch) {
  const name = `forge-browser-${VERSION}-mac-${arch}`;
  const dir = path.join(OUT, name);
  rm(dir); unzip(await runtime('darwin', arch), dir);
  const oldApp = path.join(dir, 'Electron.app'); const app = path.join(dir, 'Forge Browser.app');
  fs.renameSync(oldApp, app);
  const exeDir = path.join(app, 'Contents/MacOS');
  fs.renameSync(path.join(exeDir, 'Electron'), path.join(exeDir, 'Forge Browser'));
  const plist = path.join(app, 'Contents/Info.plist');
  let x = fs.readFileSync(plist, 'utf8');
  const set = (key, val) => { x = x.replace(new RegExp(`(<key>${key}</key>\\s*<string>)[^<]*(</string>)`), `$1${val}$2`); };
  set('CFBundleExecutable', 'Forge Browser'); set('CFBundleName', 'Forge Browser'); set('CFBundleDisplayName', 'Forge Browser');
  set('CFBundleIdentifier', 'com.forgeline.browser'); set('CFBundleShortVersionString', VERSION); set('CFBundleVersion', VERSION);
  set('CFBundleIconFile', 'forge.icns');
  fs.writeFileSync(plist, x);
  rm(path.join(app, 'Contents/Resources/default_app.asar'));
  copyApp(path.join(app, 'Contents/Resources/app'));
  const icns = path.join(ROOT, 'assets/forge.icns');
  if (fs.existsSync(icns)) fs.copyFileSync(icns, path.join(app, 'Contents/Resources/forge.icns'));
  fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(dir, 'LICENSE'));
  fs.writeFileSync(path.join(dir, 'README.txt'), `Forge Browser ${VERSION} (macOS, ${arch === 'arm64' ? 'Apple silicon' : 'Intel'})\n\nDrag "Forge Browser.app" to Applications.\nThis build is not signed or notarized, so macOS will block the first launch.\nRight-click the app, choose Open, then Open again.\nIf macOS says the app is damaged (common on Apple silicon for unsigned apps), run these two commands in Terminal once:\n  xattr -dr com.apple.quarantine "/Applications/Forge Browser.app"\n  codesign --force --deep -s - "/Applications/Forge Browser.app"\n`);
  const zip = path.join(OUT, name + '.zip'); zipDir(dir, zip); return zip;
}

(async () => {
  const want = process.argv.slice(2);
  const all = { 'linux-x64': () => linux('x64'), 'linux-arm64': () => linux('arm64'), 'win32-x64': win32, 'darwin-arm64': () => darwin('arm64'), 'darwin-x64': () => darwin('x64') };
  fs.mkdirSync(OUT, { recursive: true });
  for (const k of (want.length ? want : Object.keys(all))) {
    if (!all[k]) throw new Error('unknown target ' + k);
    console.log('building', k); const z = await all[k](); console.log('  ->', z, (fs.statSync(z).size / 1048576).toFixed(0) + ' MB');
  }
})().catch((e) => { console.error(e); process.exit(1); });
