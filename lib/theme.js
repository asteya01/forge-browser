'use strict';
// Theme engine: a handful of presets plus a few knobs (accent, background tint, fonts, effects).
// Everything is turned into CSS custom properties, so the toolbar, popups and every forge:// page share one look.

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360; s = clamp(s, 0, 100) / 100; l = clamp(l, 0, 100) / 100;
  const k = (n) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))).toString(16).padStart(2, '0');
  return `#${f(0)}${f(8)}${f(4)}`;
}
function hexToRgb(hex) { const m = /^#([0-9a-f]{6})$/i.exec(hex); if (!m) return null; const n = parseInt(m[1], 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
function rgbToHsl([r, g, b]) {
  r /= 255; g /= 255; b /= 255; const max = Math.max(r, g, b); const min = Math.min(r, g, b); const l = (max + min) / 2; let h = 0; let s = 0;
  if (max !== min) {
    const d = max - min; s = l > .5 ? d / (2 - max - min) : d / (max + min);
    h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60;
  }
  return [h, s * 100, l * 100];
}
const luminance = (hex) => { const c = hexToRgb(hex); if (!c) return 0; const [r, g, b] = c.map((v) => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }); return .2126 * r + .7152 * g + .0722 * b; };
const inkFor = (hex) => (luminance(hex) > .38 ? '#16100a' : '#ffffff');

// mode, background hue and saturation, accent pair. "wall" is a hint for the new tab glow strength.
const PRESETS = [
  { id: 'forge', name: 'Forge', mode: 'dark', h: 222, s: 11, accent: '#ff7a1a', accent2: '#ffb066' },
  { id: 'midnight', name: 'Midnight', mode: 'dark', h: 228, s: 42, accent: '#5b8cff', accent2: '#a3bcff' },
  { id: 'aurora', name: 'Aurora', mode: 'dark', h: 168, s: 34, accent: '#2ee6a6', accent2: '#9b8cff' },
  { id: 'neon', name: 'Neon', mode: 'dark', h: 272, s: 55, accent: '#ff2bd6', accent2: '#00e5ff' },
  { id: 'dusk', name: 'Dusk', mode: 'dark', h: 282, s: 30, accent: '#ff8a5c', accent2: '#ffd08a' },
  { id: 'ocean', name: 'Ocean', mode: 'dark', h: 200, s: 46, accent: '#19c3d6', accent2: '#8ff0ff' },
  { id: 'graphite', name: 'Graphite', mode: 'dark', h: 210, s: 4, accent: '#e8e8ea', accent2: '#ffffff' },
  { id: 'daylight', name: 'Daylight', mode: 'light', h: 38, s: 16, accent: '#e8620a', accent2: '#ff9a4a' },
  { id: 'sakura', name: 'Sakura', mode: 'light', h: 345, s: 38, accent: '#e0457b', accent2: '#ff9ab8' },
  { id: 'meadow', name: 'Meadow', mode: 'light', h: 140, s: 24, accent: '#0fa87b', accent2: '#5fdcb4' },
];
const ACCENTS = ['#ff7a1a', '#ff4d6d', '#ff2bd6', '#8f7cff', '#5b8cff', '#19c3d6', '#2ee6a6', '#a3e635', '#f5b21a'];

const byId = (id) => PRESETS.find((p) => p.id === id);

// Resolve the settings into one concrete palette.
function resolve(settings, systemDark) {
  let id = settings.themePreset || 'forge';
  if (id === 'auto') id = systemDark ? 'forge' : 'daylight';
  const p = byId(id) || PRESETS[0];
  const tint = settings.themeTint === '' || settings.themeTint == null ? null : Number(settings.themeTint);
  const h = tint == null || Number.isNaN(tint) ? p.h : tint;
  const accent = /^#[0-9a-f]{6}$/i.test(settings.themeAccent || '') ? settings.themeAccent.toLowerCase() : p.accent;
  let accent2 = p.accent2;
  if (accent !== p.accent) { const [ah, as, al] = rgbToHsl(hexToRgb(accent)); accent2 = hslToHex(ah + 14, as, Math.min(82, al + 20)); }
  const dark = p.mode === 'dark';
  const s = p.s;
  const v = dark ? {
    '--bg0': hslToHex(h, s * .8, 5.2), '--bg1': hslToHex(h, s * .75, 8.4), '--bg2': hslToHex(h, s * .7, 11.4), '--bg3': hslToHex(h, s * .66, 14.8), '--bg4': hslToHex(h, s * .6, 20.5),
    '--text': hslToHex(h, 12, 94), '--muted': hslToHex(h, 8, 68), '--faint': hslToHex(h, 6, 48),
    '--line': 'rgba(255,255,255,.07)', '--line2': 'rgba(255,255,255,.13)', '--glass': 'rgba(255,255,255,.04)', '--glass2': 'rgba(255,255,255,.075)',
    '--shadow': '0 1px 2px rgba(0,0,0,.4),0 12px 32px rgba(0,0,0,.45)', '--danger': '#ff6b5e', '--ok': '#58d69a',
    '--raise': hslToHex(h, s * .6, 22), '--pill': hslToHex(h, s * .62, 15.5), '--pill-ink': hslToHex(h, 12, 94), '--pill-muted': hslToHex(h, 8, 64),
  } : {
    '--bg0': hslToHex(h, s * .8, 87), '--bg1': hslToHex(h, s * .8, 94), '--bg2': '#ffffff', '--bg3': hslToHex(h, s * .7, 91), '--bg4': hslToHex(h, s * .6, 84),
    '--text': hslToHex(h, 18, 10), '--muted': hslToHex(h, 10, 38), '--faint': hslToHex(h, 8, 56),
    '--line': 'rgba(0,0,0,.09)', '--line2': 'rgba(0,0,0,.17)', '--glass': 'rgba(255,255,255,.7)', '--glass2': 'rgba(255,255,255,.92)',
    '--shadow': '0 1px 2px rgba(40,30,20,.12),0 12px 32px rgba(40,30,20,.16)', '--danger': '#c8382c', '--ok': '#23814f',
    '--raise': '#ffffff', '--pill': '#ffffff', '--pill-ink': '#16181c', '--pill-muted': '#6b727b',
  };
  const ink = inkFor(accent);
  Object.assign(v, {
    '--accent': accent, '--accent2': accent2, '--accent-ink': ink,
    '--accent-soft': `color-mix(in srgb,${accent} ${dark ? 15 : 13}%,transparent)`,
    '--accent-glow': `color-mix(in srgb,${accent} ${dark ? 40 : 30}%,transparent)`,
    '--accent-grad': `linear-gradient(135deg,${accent2},${accent})`,
  });
  const fx = ['full', 'lite', 'off'].includes(settings.effects) ? settings.effects : 'lite';
  return { id: p.id, mode: p.mode, vars: v, fx, serif: settings.fontStyle !== 'sans', colorScheme: dark ? 'dark' : 'light' };
}

// What the settings page needs to draw the gallery.
function gallery() {
  const out = PRESETS.map((p) => { const r = resolve({ themePreset: p.id }, true); return { id: p.id, name: p.name, mode: p.mode, h: p.h, accent: p.accent, accent2: p.accent2, bg0: r.vars['--bg0'], bg1: r.vars['--bg1'], bg2: r.vars['--bg2'], bg3: r.vars['--bg3'], text: r.vars['--text'] }; });
  out.unshift({ id: 'auto', name: 'Match system', mode: 'auto', h: 218, accent: '#ff7a1a', accent2: '#ffb066', bg0: '#0c0d10', bg1: '#131418', bg2: '#f3f1ed', bg3: '#232429', text: '#f0f0f2' });
  return { presets: out, accents: ACCENTS };
}

module.exports = { PRESETS, ACCENTS, resolve, gallery, hslToHex };
