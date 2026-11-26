'use strict';
// New tab backgrounds. "tone" says whether the text on top should be light or dark; null follows the theme.
window.BACKGROUNDS = [
  { id: 'none', name: 'Plain', tone: null, css: '' },
  { id: 'glow', name: 'Accent glow', tone: null, css: 'radial-gradient(80% 60% at 50% 115%,color-mix(in srgb,var(--accent) 55%,transparent),transparent 70%),radial-gradient(60% 50% at 88% -10%,color-mix(in srgb,var(--accent2) 26%,transparent),transparent 70%)' },
  { id: 'sunset', name: 'Sunset', tone: 'dark', css: 'linear-gradient(180deg,#1d1240 0%,#5b2a86 36%,#e0527e 72%,#ffb26b 100%)' },
  { id: 'aurora', name: 'Aurora', tone: 'dark', css: 'radial-gradient(60% 50% at 20% 20%,#16c79a88,transparent 70%),radial-gradient(50% 60% at 80% 30%,#7b5cff88,transparent 70%),radial-gradient(70% 60% at 50% 100%,#0e7c8a88,transparent 70%),linear-gradient(#07131a,#07131a)' },
  { id: 'nebula', name: 'Nebula', tone: 'dark', css: 'radial-gradient(50% 50% at 25% 30%,#ff4fd866,transparent 70%),radial-gradient(55% 55% at 78% 25%,#4f7bff77,transparent 70%),radial-gradient(60% 60% at 55% 85%,#9b4dff66,transparent 70%),linear-gradient(#0b0818,#0b0818)' },
  { id: 'ocean', name: 'Ocean', tone: 'dark', css: 'linear-gradient(160deg,#021b3a,#0b4f7c 55%,#1db5c9)' },
  { id: 'forest', name: 'Forest', tone: 'dark', css: 'linear-gradient(170deg,#06150f,#0f3b2a 60%,#2f7a4f)' },
  { id: 'lava', name: 'Lava', tone: 'dark', css: 'radial-gradient(70% 50% at 50% 118%,#ff5a1f,transparent 70%),radial-gradient(50% 40% at 12% 100%,#c2181866,transparent 70%),linear-gradient(#140807,#140807)' },
  { id: 'city', name: 'Night city', tone: 'dark', css: 'linear-gradient(200deg,#0a0f2c,#1a1f5e 50%,#46307d)' },
  { id: 'dawn', name: 'Dawn', tone: 'light', css: 'linear-gradient(160deg,#ffe3d6,#ffc9dc 50%,#d8c7ff)' },
  { id: 'sky', name: 'Sky', tone: 'light', css: 'linear-gradient(180deg,#a9d8ff,#d9eeff 65%,#ffffff)' },
  { id: 'mint', name: 'Mint', tone: 'light', css: 'linear-gradient(160deg,#e2f6ec,#c9eedd 55%,#a3e0c8)' },
  { id: 'grid', name: 'Grid', tone: null, css: 'linear-gradient(var(--line) 1px,transparent 1px) 0 0/44px 44px,linear-gradient(90deg,var(--line) 1px,transparent 1px) 0 0/44px 44px,radial-gradient(70% 60% at 50% 0,var(--accent-soft),transparent 75%)' },
  { id: 'dots', name: 'Dots', tone: null, css: 'radial-gradient(var(--line2) 1.3px,transparent 1.6px) 0 0/24px 24px' },
];
// the CSS for one choice, given the settings
window.bgCss = (s) => {
  if (s.newtabBg === 'image' && s.newtabBgFile) {
    const d = (s.newtabBgDim ?? 35) / 100;
    return `linear-gradient(rgba(0,0,0,${d}),rgba(0,0,0,${d})),url("forge://userbg/?v=${s.newtabBgVersion || 0}") center/cover no-repeat`;
  }
  const b = BACKGROUNDS.find((x) => x.id === s.newtabBg);
  return b ? b.css : '';
};
window.bgTone = (s) => (s.newtabBg === 'image' && s.newtabBgFile ? 'dark' : ((BACKGROUNDS.find((x) => x.id === s.newtabBg) || {}).tone || null));
