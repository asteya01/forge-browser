'use strict';
window.$ = (s, r = document) => r.querySelector(s);
window.esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
window.hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return u; } };
window.letter = (u) => (hostOf(u)[0] || '?');
window.ago = (t) => {
  const d = new Date(t); const now = new Date();
  return d.toDateString() === now.toDateString() ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString([], { month: 'short', day: 'numeric' });
};
// each site gets its own stable colour so lists are easy to scan
window.tileColor = (u) => { let h = 0; const s = hostOf(u); for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return `linear-gradient(135deg,hsl(${h} 70% 52%),hsl(${(h + 40) % 360} 70% 42%))`; };
window.favTile = (u, icon) => icon
  ? `<span class="favicon" style="background:var(--bg3)"><img src="${esc(icon)}" alt=""></span>`
  : `<span class="favicon" style="background:${tileColor(u)}">${esc(letter(u))}</span>`;
const I = (d) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
window.ICONS = {
  home: I('<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>'),
  star: I('<path d="M12 3.6l2.5 5.3 5.8.8-4.2 4.1 1 5.8-5.1-2.7-5.1 2.7 1-5.8-4.2-4.1 5.8-.8z"/>'),
  clock: I('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  cog: I('<circle cx="12" cy="12" r="3"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/>'),
  info: I('<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.1"/>'),
  search: I('<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.3-4.3"/>'),
  shield: I('<path d="M12 3l8 3v6c0 4.5-3.2 7.8-8 9-4.8-1.2-8-4.5-8-9V6z"/><path d="M9 12l2 2 4-4"/>'),
  lock: I('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  spark: I('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>'),
  x: I('<path d="M6 6l12 12M18 6L6 18"/>'),
  palette: I('<path d="M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2.2-.5-1.2.3-2.3 1.6-2.3H17a4 4 0 0 0 4-4C21 6.6 17 3 12 3z"/><circle cx="8" cy="11" r="1"/><circle cx="12" cy="7.5" r="1"/><circle cx="16" cy="11" r="1"/>'),
  trash: I('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  sliders: I('<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>'),
  copy: I('<rect x="8" y="8" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>'),
  check: I('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  plus: I('<path d="M12 5v14M5 12h14"/>'),
  arrow: I('<path d="M5 12h14M13 6l6 6-6 6"/>'),
};
window.renderNav = (active, subs) => {
  const items = [['home', 'forge://newtab', 'Home'], ['star', 'forge://bookmarks', 'Bookmarks'], ['clock', 'forge://history', 'History'], ['cog', 'forge://settings', 'Settings'], ['info', 'forge://about', 'About']];
  $('#nav').innerHTML = `<a class="brand" href="forge://newtab"><img src="forge://assets/logo.svg" alt=""><div><b>Forge Browser</b><span>Forge ahead.</span></div></a>`
    + items.map(([ic, href, label]) => `<a class="nl ${label.toLowerCase() === active ? 'on' : ''}" href="${href}">${ICONS[ic]}<span>${label}</span></a>`
      + (label.toLowerCase() === active && subs ? subs.map(([id, t]) => `<a class="nl sub" href="#${id}">${t}</a>`).join('') : '')).join('')
    + '<div class="grow"></div><small>Private by default</small>';
};

// cursor-following light: any element with class "spot" gets --mx/--my
document.addEventListener('pointermove', (e) => {
  const t = e.target.closest && e.target.closest('.spot');
  if (!t) return;
  const r = t.getBoundingClientRect();
  t.style.setProperty('--mx', (e.clientX - r.left) + 'px'); t.style.setProperty('--my', (e.clientY - r.top) + 'px');
}, { passive: true });

// live theme updates (settings changes apply to every open internal page)
window.applyTheme = (t) => {
  const r = document.documentElement;
  for (const [k, v] of Object.entries(t.vars)) r.style.setProperty(k, v);
  r.style.colorScheme = t.colorScheme; r.dataset.fx = t.fx; r.dataset.font = t.serif ? 'serif' : 'sans';
};
if (window.forge && forge.onTheme) forge.onTheme(window.applyTheme);
