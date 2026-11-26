'use strict';
// Builds installable Forge Browser packages from the Electron runtime (unsigned).
// Usage: node build/package.js [linux-x64] [linux-arm64] [win32-x64] [darwin-arm64] [darwin-x64]
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'dist');
const pkg = require('../package.json');
const VERSION = pkg.version;
const ELECTRON = require('electron/package.json').version;
const APP_FILES = ['package.json', 'main.js', 'lib', 'preload', 'ui', 'pages', 'assets'];
const SIZES = [16, 24, 32, 48, 64, 128, 256, 512];

const rm = (p) => fs.rmSync(p, { recursive: true, force: true });
const write = (p, s, mode) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s, mode ? { mode } : undefined); };
function copyApp(dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const f of APP_FILES) fs.cpSync(path.join(ROOT, f), path.join(dest, f), { recursive: true });
  const p = JSON.parse(fs.readFileSync(path.join(dest, 'package.json'), 'utf8'));
  delete p.devDependencies; delete p.dependencies; delete p.scripts;
  fs.writeFileSync(path.join(dest, 'package.json'), JSON.stringify(p, null, 2));
  rm(path.join(dest, 'assets/icons')); // the window only needs icon.png; the rest are for packaging
}
const unzip = (zip, dest) => { fs.mkdirSync(dest, { recursive: true }); execFileSync('unzip', ['-q', '-o', zip, '-d', dest]); };
const zipDir = (dir, zipPath) => { rm(zipPath); execFileSync('zip', ['-q', '-r', '-y', zipPath, path.basename(dir)], { cwd: path.dirname(dir) }); };
async function runtime(platform, arch) { const { downloadArtifact } = await import('@electron/get'); return downloadArtifact({ version: ELECTRON, artifactName: 'electron', platform, arch }); }

const DESKTOP = (exec) => `[Desktop Entry]
Type=Application
Version=1.0
Name=Forge Browser
GenericName=Web Browser
Comment=Forge ahead. A fast, private browser with Ask built in.
Exec=${exec} %U
Icon=forge-browser
Terminal=false
StartupNotify=true
StartupWMClass=forge-browser
Categories=Network;WebBrowser;
MimeType=text/html;application/xhtml+xml;x-scheme-handler/http;x-scheme-handler/https;
Actions=new-window;private-window;

[Desktop Action new-window]
Name=New Window
Exec=${exec} --new-window

[Desktop Action private-window]
Name=New Private Window
Exec=${exec} --private
`;

function linuxTree(arch, dir) {
  rm(dir);
  if (arch === process.arch || (arch === 'x64' && process.arch === 'x64')) fs.cpSync(path.join(ROOT, 'node_modules/electron/dist'), dir, { recursive: true });
  return dir;
}
async function linuxBase(arch, dir) {
  rm(dir);
  if (arch === 'x64' && process.arch === 'x64') fs.cpSync(path.join(ROOT, 'node_modules/electron/dist'), dir, { recursive: true });
  else unzip(await runtime('linux', arch), dir);
  fs.renameSync(path.join(dir, 'electron'), path.join(dir, 'forge-browser'));
  rm(path.join(dir, 'resources/default_app.asar'));
  copyApp(path.join(dir, 'resources/app'));
  fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(dir, 'LICENSE'));
}

async function linuxDeb(arch) {
  const debArch = arch === 'x64' ? 'amd64' : 'arm64';
  const stage = path.join(OUT, `deb-${arch}`);
  rm(stage);
  const app = path.join(stage, 'opt/forge-browser');
  await linuxBase(arch, app);
  fs.chmodSync(path.join(app, 'forge-browser'), 0o755);
  fs.chmodSync(path.join(app, 'chrome-sandbox'), 0o4755);
  write(path.join(stage, 'usr/share/applications/forge-browser.desktop'), DESKTOP('/opt/forge-browser/forge-browser'));
  for (const s of SIZES) { const d = path.join(stage, `usr/share/icons/hicolor/${s}x${s}/apps`); fs.mkdirSync(d, { recursive: true }); fs.copyFileSync(path.join(ROOT, `assets/icons/${s}.png`), path.join(d, 'forge-browser.png')); }
  fs.mkdirSync(path.join(stage, 'usr/bin'), { recursive: true });
  fs.symlinkSync('/opt/forge-browser/forge-browser', path.join(stage, 'usr/bin/forge-browser'));
  fs.mkdirSync(path.join(stage, 'usr/share/doc/forge-browser'), { recursive: true });
  fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(stage, 'usr/share/doc/forge-browser/copyright'));
  const size = Number(execFileSync('du', ['-sk', stage]).toString().split('\t')[0]);
  write(path.join(stage, 'DEBIAN/control'), `Package: forge-browser
Version: ${VERSION}
Section: web
Priority: optional
Architecture: ${debArch}
Maintainer: Forgeline <tangriasteya@gmail.com>
Installed-Size: ${size}
Depends: libgtk-3-0 | libgtk-3-0t64, libnss3, libxss1, libxtst6, libatspi2.0-0 | libatspi2.0-0t64, libgbm1, libasound2 | libasound2t64, xdg-utils
Recommends: libnotify4, libsecret-1-0
Description: Forge Browser - a fast, private web browser
 Tabs, tracker blocking, HTTPS upgrades and an Ask panel that answers
 questions about the page you are on, using Ollama on your own computer
 or your own API key. Forge ahead.
Homepage: https://github.com/asteya01
`);
  const refresh = `#!/bin/sh
set -e
chmod 4755 /opt/forge-browser/chrome-sandbox 2>/dev/null || true
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database -q /usr/share/applications || true
command -v gtk-update-icon-cache >/dev/null 2>&1 && gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor || true
exit 0
`;
  write(path.join(stage, 'DEBIAN/postinst'), refresh, 0o755);
  write(path.join(stage, 'DEBIAN/postrm'), `#!/bin/sh
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database -q /usr/share/applications || true
command -v gtk-update-icon-cache >/dev/null 2>&1 && gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor || true
exit 0
`, 0o755);
  const deb = path.join(OUT, `forge-browser_${VERSION}_${debArch}.deb`);
  execFileSync('dpkg-deb', ['--root-owner-group', '-Zxz', '--build', stage, deb], { stdio: 'pipe' });
  rm(stage);
  return deb;
}

async function linuxZip(arch) {
  const name = `forge-browser-${VERSION}-linux-${arch}`;
  const dir = path.join(OUT, name);
  await linuxBase(arch, dir);
  fs.mkdirSync(path.join(dir, 'icons'), { recursive: true });
  for (const s of SIZES) fs.copyFileSync(path.join(ROOT, `assets/icons/${s}.png`), path.join(dir, 'icons', `${s}.png`));
  write(path.join(dir, 'install.sh'), `#!/bin/sh
# Installs Forge Browser for the current user: app menu entry, icon, and pinning to the dock/taskbar.
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
DEST="$HOME/.local/share/forge-browser"
mkdir -p "$DEST" "$HOME/.local/share/applications" "$HOME/.local/bin"
rm -rf "$DEST"; mkdir -p "$DEST"
cp -a "$HERE/." "$DEST/"
for s in ${SIZES.join(' ')}; do
  mkdir -p "$HOME/.local/share/icons/hicolor/\${s}x\${s}/apps"
  cp "$HERE/icons/\${s}.png" "$HOME/.local/share/icons/hicolor/\${s}x\${s}/apps/forge-browser.png"
done
# Chromium's sandbox needs the setuid helper or user namespaces; the start script checks and explains.
cat > "$DEST/start" <<'EOS'
#!/bin/sh
HERE="$(dirname "$(readlink -f "$0")")"
if [ ! -u "$HERE/chrome-sandbox" ] && ! unshare -Ur true 2>/dev/null; then
  if [ "$FORGE_ALLOW_NO_SANDBOX" = "1" ]; then exec "$HERE/forge-browser" --no-sandbox "$@"; fi
  MSG="Forge Browser can't start its security sandbox here. Fix once with: sudo chown root $HERE/chrome-sandbox && sudo chmod 4755 $HERE/chrome-sandbox"
  echo "$MSG" >&2; command -v notify-send >/dev/null 2>&1 && notify-send "Forge Browser" "$MSG"; exit 1
fi
exec "$HERE/forge-browser" "$@"
EOS
chmod +x "$DEST/start"
ln -sf "$DEST/start" "$HOME/.local/bin/forge-browser"
sed "s#^Exec=\\\\(.*\\\\)forge-browser \\\\(.*\\\\)#Exec=$DEST/start \\\\2#; s#^Exec=\\\\(.*\\\\)forge-browser\\$#Exec=$DEST/start#" "$HERE/forge-browser.desktop" > "$HOME/.local/share/applications/forge-browser.desktop"
command -v update-desktop-database >/dev/null 2>&1 && update-desktop-database -q "$HOME/.local/share/applications" || true
command -v gtk-update-icon-cache >/dev/null 2>&1 && gtk-update-icon-cache -q -t -f "$HOME/.local/share/icons/hicolor" || true
echo "Installed. Open Forge Browser from your app menu, then right-click its icon in the dock and choose Pin / Add to Favorites."
`, 0o755);
  write(path.join(dir, 'forge-browser.desktop'), DESKTOP('forge-browser'));
  write(path.join(dir, 'README.txt'), `Forge Browser ${VERSION} (Linux, ${arch === 'arm64' ? 'ARM 64-bit' : 'Intel/AMD 64-bit'})

Install as an app (menu entry, icon, dock pinning):   ./install.sh
Or just run from this folder:                         ./forge-browser

On Debian, Ubuntu and Raspberry Pi OS the .deb package is simpler: sudo apt install ./forge-browser_${VERSION}_${arch === 'arm64' ? 'arm64' : 'amd64'}.deb
`);
  const zip = path.join(OUT, name + '.zip'); zipDir(dir, zip); return zip;
}

async function win32() {
  const name = `forge-browser-${VERSION}-windows-x64`;
  const dir = path.join(OUT, name);
  rm(dir); unzip(await runtime('win32', 'x64'), dir);
  const exe = path.join(dir, 'Forge Browser.exe');
  fs.renameSync(path.join(dir, 'electron.exe'), exe);
  rm(path.join(dir, 'resources/default_app.asar'));
  copyApp(path.join(dir, 'resources/app'));
  // give the exe its own icon and name (taskbar, shortcuts, Task Manager)
  const ResEdit = require('resedit');
  const nt = ResEdit.NtExecutable.from(fs.readFileSync(exe));
  const res = ResEdit.NtExecutableResource.from(nt);
  const ico = ResEdit.Data.IconFile.from(fs.readFileSync(path.join(ROOT, 'assets/forge.ico')));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
  const gid = groups.length ? groups[0].id : 1; const glang = groups.length ? groups[0].lang : 1033;
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, gid, glang, ico.icons.map((i) => i.data));
  const vi = ResEdit.Resource.VersionInfo.fromEntries(res.entries)[0];
  if (vi) {
    const lang = { lang: vi.lang, codepage: 1200 };
    vi.setStringValues(lang, { ProductName: 'Forge Browser', FileDescription: 'Forge Browser', CompanyName: 'Forgeline', LegalCopyright: 'MIT License', OriginalFilename: 'Forge Browser.exe', InternalName: 'Forge Browser', ProductVersion: VERSION, FileVersion: VERSION });
    vi.outputToResourceEntries(res.entries);
  }
  res.outputResource(nt);
  fs.writeFileSync(exe, Buffer.from(nt.generate()));
  fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(dir, 'LICENSE.txt'));
  write(path.join(dir, 'README.txt'), `Forge Browser ${VERSION} (Windows, 64-bit)\r\n\r\nRun "Forge Browser.exe". No install needed; move this folder anywhere you like.\r\nTo pin it: open it, right-click its taskbar icon, choose "Pin to taskbar".\r\nWindows SmartScreen may warn because this build is not code-signed. Choose "More info", then "Run anyway".\r\n`);
  const zip = path.join(OUT, name + '.zip'); zipDir(dir, zip); return zip;
}

async function darwin(arch) {
  const name = `forge-browser-${VERSION}-mac-${arch}`;
  const dir = path.join(OUT, name);
  rm(dir); unzip(await runtime('darwin', arch), dir);
  const app = path.join(dir, 'Forge Browser.app');
  fs.renameSync(path.join(dir, 'Electron.app'), app);
  const exeDir = path.join(app, 'Contents/MacOS');
  fs.renameSync(path.join(exeDir, 'Electron'), path.join(exeDir, 'Forge Browser'));
  const plist = path.join(app, 'Contents/Info.plist');
  let x = fs.readFileSync(plist, 'utf8');
  const set = (key, val) => { x = x.replace(new RegExp(`(<key>${key}</key>\\s*<string>)[^<]*(</string>)`), `$1${val}$2`); };
  set('CFBundleExecutable', 'Forge Browser'); set('CFBundleName', 'Forge Browser'); set('CFBundleDisplayName', 'Forge Browser');
  set('CFBundleIdentifier', 'com.forgeline.browser'); set('CFBundleShortVersionString', VERSION); set('CFBundleVersion', VERSION);
  set('CFBundleIconFile', 'forge.icns');
  fs.writeFileSync(plist, x);
  const res = path.join(app, 'Contents/Resources');
  rm(path.join(res, 'default_app.asar')); rm(path.join(res, 'electron.icns'));
  copyApp(path.join(res, 'app'));
  fs.copyFileSync(path.join(ROOT, 'assets/forge.icns'), path.join(res, 'forge.icns'));
  fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(dir, 'LICENSE'));
  write(path.join(dir, 'README.txt'), `Forge Browser ${VERSION} (macOS, ${arch === 'arm64' ? 'Apple silicon' : 'Intel'})\n\nDrag "Forge Browser.app" to Applications, open it, then right-click its Dock icon > Options > Keep in Dock.\nThis build is not signed or notarized, so macOS will block the first launch.\nRight-click the app, choose Open, then Open again.\nIf macOS says the app is damaged (common on Apple silicon for unsigned apps), run these two commands in Terminal once:\n  xattr -dr com.apple.quarantine "/Applications/Forge Browser.app"\n  codesign --force --deep -s - "/Applications/Forge Browser.app"\n`);
  const zip = path.join(OUT, name + '.zip'); zipDir(dir, zip); return zip;
}

(async () => {
  const want = process.argv.slice(2);
  const all = {
    'linux-x64': async () => [await linuxDeb('x64'), await linuxZip('x64')],
    'linux-arm64': async () => [await linuxDeb('arm64'), await linuxZip('arm64')],
    'win32-x64': win32, 'darwin-arm64': () => darwin('arm64'), 'darwin-x64': () => darwin('x64'),
  };
  fs.mkdirSync(OUT, { recursive: true });
  for (const k of (want.length ? want : Object.keys(all))) {
    if (!all[k]) throw new Error('unknown target ' + k);
    console.log('building', k);
    for (const z of [].concat(await all[k]())) console.log('  ->', z, (fs.statSync(z).size / 1048576).toFixed(0) + ' MB');
  }
})().catch((e) => { console.error(e); process.exit(1); });
