(async () => {
  // the address bar owns the focus ring while it has the keyboard; the page's own box only lights up when it does
  const fsync = () => document.documentElement.classList.toggle('nofocus', !document.hasFocus());
  addEventListener('focus', fsync); addEventListener('blur', fsync); fsync();
  const s = await forge.getSettings();
  const applyBg = (st) => {
    const css = bgCss(st); const tone = bgTone(st); const r = document.documentElement;
    $('#bg').style.background = css ? css + ',var(--bg1)' : '';
    r.classList.toggle('hasbg', !!css);
    r.classList.toggle('tone-dark', tone === 'dark'); r.classList.toggle('tone-light', tone === 'light');
    $('#bg').classList.toggle('drift', !!css && !['grid', 'dots', 'image'].includes(st.newtabBg));
  };
  applyBg(s);
  forge.onTheme(async () => applyBg(await forge.getSettings()));
  $('#eng').textContent = s.engines[s.searchEngine];
  $('#f').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#q').value.trim(); if (v) forge.go(v); });

  // ---- shortcuts
  const fallback = [['https://duckduckgo.com/', 'DuckDuckGo'], ['https://en.wikipedia.org/', 'Wikipedia'], ['https://github.com/', 'GitHub'], ['https://news.ycombinator.com/', 'Hacker News']];
  const letterOf = (u) => (hostOf(u)[0] || '?');
  function paintSites(list) {
    if (!list.length) list = fallback.map(([url, label]) => ({ url, label, icon: '', pinned: false, fake: true }));
    const shown = list.slice(0, 9);
    $('#sites').innerHTML = shown.map((t, i) => `<a class="tile" href="${esc(t.url)}" data-i="${i}"><span class="ic">${t.icon ? `<img src="${esc(t.icon)}" alt="">` : `<b>${esc(letterOf(t.url))}</b>`}</span><span class="n">${esc(t.label)}</span>${t.fake ? '' : `<button class="rm" type="button" aria-label="Remove ${esc(t.label)}" title="Remove">${ICONS.x}</button>`}</a>`).join('')
      + `<button class="tile add" type="button" id="add"><span class="ic">${ICONS.plus}</span><span class="n">Add shortcut</span></button>`;
    $('#sites').querySelectorAll('img').forEach((im) => im.addEventListener('error', () => { const a = im.closest('.tile'); im.parentNode.innerHTML = `<b>${esc(letterOf(a.href))}</b>`; }));
    $('#sites').querySelectorAll('.rm').forEach((b) => b.addEventListener('click', async (e) => { e.preventDefault(); e.stopPropagation(); paintSites(await forge.removeShortcut(b.closest('.tile').href)); }));
    $('#add').addEventListener('click', () => { $('#su').value = ''; $('#st').value = ''; $('#dlg').showModal(); $('#su').focus(); });
  }
  if (s.newtabCards) {
    document.body.classList.add('cards'); $('#favh').hidden = false; $('#week').hidden = false;
    $('.wi').innerHTML = ICONS.shield;
    forge.stats().then((st) => {
      const n = st.week || 0;
      $('#wkn').textContent = n === 0 ? 'No trackers blocked yet this week' : `Forge blocked ${n.toLocaleString()} tracker${n === 1 ? '' : 's'} this week`;
      $('#wkt').textContent = s.blockTrackers ? 'Tracker blocking is on.' : 'Tracker blocking is off. Turn it on in settings.';
    });
  }
  paintSites(await forge.shortcuts());
  $('#cancel').addEventListener('click', () => $('#dlg').close());
  $('#addf').addEventListener('submit', async (e) => {
    e.preventDefault();
    const url = $('#su').value.trim(); if (!url) return;
    paintSites(await forge.addShortcut({ url, title: $('#st').value.trim() })); $('#dlg').close();
  });

  $('#gear').innerHTML = ICONS.cog; $('#customize').innerHTML = ICONS.palette + 'Customize';

  // ---- sparks. Cheap by design: drawn at a quarter of the screen's pixels with pre-rendered glow sprites (no blur filters),
  // paused whenever the page is hidden or the effects setting is off.
  const c = $('#embers'); const g = c.getContext('2d');
  const SCALE = 0.5; let W = 0; let H = 0; const parts = [];
  const size = () => { W = c.width = Math.max(1, Math.round(innerWidth * SCALE)); H = c.height = Math.max(1, Math.round(innerHeight * SCALE)); };
  size(); addEventListener('resize', size);
  const css = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  const sprite = (color) => { const k = document.createElement('canvas'); k.width = k.height = 32; const x = k.getContext('2d'); const r = x.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, '#fff'); r.addColorStop(.18, color); r.addColorStop(.5, color + '55'); r.addColorStop(1, color + '00'); x.fillStyle = r; x.fillRect(0, 0, 32, 32); return k; };
  const hex = (v) => (/^#[0-9a-f]{6}$/i.test(v) ? v : '#ff7a1a');
  let sp1 = sprite(hex(css('--accent'))); let sp2 = sprite(hex(css('--accent2')));
  const refreshSprites = () => { sp1 = sprite(hex(css('--accent'))); sp2 = sprite(hex(css('--accent2'))); };
  const count = () => (fx() === 'full' ? 60 : 0);
  const mk = (init) => ({ x: Math.random() * W, y: init ? Math.random() * H : H + 8, vy: -(Math.random() * .3 + .1), r: Math.random() * 3.5 + 2.2, d: Math.random() * 6.28, a: Math.random() * .6 + .25, hot: Math.random() < .3, life: 1, spark: false, vx: 0 });
  for (let i = 0; i < 70; i++) parts.push(mk(true));
  let mx = -999; let my = -999; let last = 0; let running = false;
  addEventListener('pointermove', (e) => {
    if (fx() !== 'full') return;
    mx = e.clientX * SCALE; my = e.clientY * SCALE; const now = performance.now();
    if (now - last < 32) return; last = now;
    for (let i = 0; i < 2; i++) parts.push({ x: mx, y: my, vx: (Math.random() - .5) * 1.6, vy: -(Math.random() * 1.3 + .4), r: Math.random() * 3 + 2, d: Math.random() * 6.28, a: .95, hot: true, life: 1, spark: true });
    if (parts.length > 170) parts.splice(70, parts.length - 170);
  }, { passive: true });
  const draw = () => {
    g.clearRect(0, 0, W, H);
    const n = count(); let seen = 0;
    g.globalCompositeOperation = document.documentElement.style.colorScheme === 'light' ? 'source-over' : 'lighter';
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      if (p.spark) { p.vy += .03; p.vx *= .985; p.life -= .02; if (p.life <= 0) { parts.splice(i, 1); continue; } }
      else {
        if (++seen > n) continue;
        p.d += .012; p.vx = Math.sin(p.d) * .28;
        const dx = p.x - mx; const dy = p.y - my; const dist = Math.hypot(dx, dy);
        if (dist < 70) { const f = (1 - dist / 70) * 1.6; p.vx += (dx / (dist || 1)) * f; p.y += (dy / (dist || 1)) * f * .5; }
        if (p.y < -10) Object.assign(p, mk(false));
      }
      p.x += p.vx; p.y += p.vy;
      const fade = p.spark ? p.life : Math.min(1, p.y / (H * .55));
      g.globalAlpha = Math.max(0, p.a * fade * (.75 + Math.sin(p.d * 5) * .25));
      const r = p.r * (p.spark ? .6 + p.life * .5 : 1);
      g.drawImage(p.hot ? sp2 : sp1, p.x - r, p.y - r, r * 2, r * 2);
    }
  };
  // 30 frames a second is plenty for drifting sparks and halves the work
  let acc = 0; let prev = 0;
  const loop = (t) => {
    if (!running) return;
    requestAnimationFrame(loop);
    acc += t - prev; prev = t;
    if (acc < 30) return; acc = 0; draw();
  };
  const start = () => { if (running || document.hidden || fx() !== 'full') return; running = true; prev = performance.now(); requestAnimationFrame(loop); };
  const stop = () => { running = false; };
  const sync = () => { refreshSprites(); if (fx() !== 'full') { stop(); g.clearRect(0, 0, W, H); } else start(); };
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : sync()));
  new MutationObserver(sync).observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-fx'] });
  sync();
})();
