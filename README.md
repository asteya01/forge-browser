# Forge Browser

A small, private desktop browser from Forgeline. **Forge ahead.**

Built on Chromium through Electron. Runs on Windows, macOS and Linux.

## What it does

- Tabs you can drag, a smart address bar (bookmarks, history, search), find in page, zoom, downloads, private windows
- **Tracker blocking** for ads and analytics loaded from other sites, with a live counter per page
- **HTTPS upgrade**: links to `http://` sites open the secure version first. If a site has no secure version, you decide whether to continue
- Blocks third-party cookies, sends Global Privacy Control, asks before a site can use your camera, microphone or location
- **Ask Forge**: a side panel (`Ctrl+Shift+A`) that answers questions about the page you are on. It uses Ollama on your own computer by default (no key, nothing leaves your machine), or your own Anthropic or OpenAI-compatible API key. Page text is only sent when the box is ticked, and keys are stored encrypted by your operating system

Nothing is sent anywhere unless you use Ask. There is no account, sync or telemetry.

## Run it

```
npm install
npm start
```

## Build downloads

```
npm run package            # Linux, Windows, macOS (Intel and Apple silicon) zips into dist/
node build/package.js linux-x64
```

Builds are unsigned. Each zip includes a README.txt with the one-time steps for Windows SmartScreen, macOS Gatekeeper and the Linux sandbox.

## Keyboard shortcuts

| Action | Keys |
| --- | --- |
| New tab / close tab / reopen closed tab | `Ctrl+T` / `Ctrl+W` / `Ctrl+Shift+T` |
| Address bar | `Ctrl+L` |
| Bookmark page | `Ctrl+D` |
| Find in page | `Ctrl+F` |
| History / downloads / settings | `Ctrl+H` / `Ctrl+J` / `Ctrl+,` |
| New window / private window | `Ctrl+N` / `Ctrl+Shift+N` |
| Ask Forge | `Ctrl+Shift+A` |
| Next / previous tab | `Ctrl+Tab` / `Ctrl+Shift+Tab` |
| Zoom in / out / reset | `Ctrl+=` / `Ctrl+-` / `Ctrl+0` |
| Clear browsing data | `Ctrl+Shift+Delete` |

On macOS use `Cmd` in place of `Ctrl`.

## Tests

The tests run the real app under a virtual screen and drive it over the Chrome DevTools protocol. They need Python with Playwright, `xdotool`, `xvfb` and ImageMagick.

```
test/start.sh            # starts a virtual display and the browser
python3 test/server.py & # local test pages and a fake tracker
python3 test/e2e.py      # tabs, navigation, blocking, HTTPS fallback, bookmarks, history, downloads, settings
python3 test/e2e2.py     # menu, find, private window, shortcuts
python3 test/typing_e2e.py # address bar typing with real key presses
python3 test/mock_anthropic.py &   # then restart with FORGE_ASK_API_KEY=sk-ant-test123 and askBaseUrl set, and run test/ask_e2e.py
```

## Known limits (0.1.2)

- No extensions, sync, password manager or session restore yet
- Builds are not code-signed
- Windows and macOS builds are assembled from the official Electron runtime and have not been run on those systems by the author; Linux is tested

## License

MIT. See `LICENSE`.

## Themes and effects

Settings > Themes has ten presets (Forge, Midnight, Aurora, Neon, Dusk, Ocean, Graphite, Daylight, Sakura, Meadow) and a
"Match system" option. Under "Make it yours" you can pick any accent color, shift the background tint, choose a serif or sans
headline font and set motion to Full, Light or Off. Themes are defined in `lib/theme.js` and reach the toolbar, menus and every
`forge://` page as CSS custom properties.

## Linux: running from a folder

The first time Forge runs on Linux it writes a menu entry and icons under `~/.local/share`, so the dock shows the Forge icon and
the app can be pinned. The `.deb` does the same system-wide.

## Design

Forge uses one calm design system across the toolbar, menus and every `forge://` page: Chrome-style tabs that join the toolbar, a pill address bar, hairline borders, a single accent color, Geist for the interface and Fraunces only for page titles and the wordmark. Themes re-color all of it live. Run `bash test/run_all.sh` to execute every end-to-end suite, and `python3 test/shoot.py /tmp/shots` to capture screenshots of each screen.

## Layout options (0.5.0)

Settings > Make it yours > Toolbar layout switches between Classic (full-width address box) and Compact (flat toolbar, address box centered). The new tab can show a Favorites heading and a weekly card with the number of trackers Forge blocked in the last seven days (kept as per-day counts for 14 days in the profile; Clear data > counter resets it).
