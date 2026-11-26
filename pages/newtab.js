(async () => {
  const s = await forge.getSettings();
  const eng = s.engines[s.searchEngine];
  $('#q').placeholder = 'Search or enter address';
  $('#eng').textContent = eng;
  $('#f').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#q').value.trim(); if (v) forge.go(v); });

  const tick = () => {
    const d = new Date();
    $('#clock').textContent = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }).replace(/\s?[AP]M$/i, '');
    const h = d.getHours();
    $('#hello').innerHTML = `Good ${h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}. <i>Forge ahead.</i>`;
  };
  tick(); setInterval(tick, 10000);

  const sites = await forge.topSites();
  const fallback = [['https://duckduckgo.com/', 'DuckDuckGo'], ['https://en.wikipedia.org/', 'Wikipedia'], ['https://github.com/', 'GitHub'], ['https://news.ycombinator.com/', 'Hacker News']];
  const list = sites.length ? sites.slice(0, 8) : fallback.map(([url, title]) => ({ url, title, icon: '' }));
  $('#sites').innerHTML = list.map((t) => `<a class="site spot" href="${esc(t.url)}">${favTile(t.url, t.icon)}<span class="n">${esc(t.title)}</span></a>`).join('');
  $('#sites').querySelectorAll('img').forEach((im) => im.addEventListener('error', () => { const u = im.closest('a').href; im.parentNode.outerHTML = favTile(u, ''); }));

  const st = await forge.stats();
  const items = [[st.blocked, 'trackers blocked'], [st.upgraded, 'upgraded to HTTPS'], [st.history, 'pages visited']];
  $('#stats').innerHTML = items.map(([, l]) => `<div class="stat spot"><b>0</b><span>${l}</span></div>`).join('');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const els = [...document.querySelectorAll('.stat b')];
  const t0 = performance.now();
  const step = (t) => {
    const p = reduce ? 1 : Math.min(1, (t - t0) / 900); const e = 1 - Math.pow(1 - p, 3);
    els.forEach((el, i) => { el.textContent = Math.round((items[i][0] || 0) * e).toLocaleString(); });
    if (p < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
  $('#l1').innerHTML = ICONS.star + 'Bookmarks'; $('#l2').innerHTML = ICONS.clock + 'History'; $('#l3').innerHTML = ICONS.cog + 'Settings';

  // tilt the site tiles toward the cursor
  if (!reduce) $('#sites').addEventListener('pointermove', (e) => {
    const t = e.target.closest('.site'); if (!t) return;
    const r = t.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5; const y = (e.clientY - r.top) / r.height - .5;
    t.style.transform = `rotateX(${(-y * 14).toFixed(1)}deg) rotateY(${(x * 14).toFixed(1)}deg) translateY(-4px)`;
  });
  $('#sites').addEventListener('pointerout', (e) => { const t = e.target.closest('.site'); if (t) t.style.transform = ''; });

  // sparks: they rise from the forge, drift, and scatter around the cursor; moving the mouse strikes new ones
  const c = $('#embers'); const g = c.getContext('2d'); const dpr = devicePixelRatio || 1; let W, H; const parts = [];
  const size = () => { W = c.width = innerWidth * dpr; H = c.height = innerHeight * dpr; };
  size(); addEventListener('resize', size);
  const dark = () => matchMedia('(prefers-color-scheme: dark)').matches;
  const col = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  let c1 = col('--accent'); let c2 = col('--accent2');
  let mx = -999; let my = -999; let lastMove = 0;
  const amb = (init) => ({ x: Math.random() * W, y: init ? Math.random() * H : H + 10, vx: 0, vy: -(Math.random() * .5 + .15) * dpr, r: (Math.random() * 1.9 + .5) * dpr, d: Math.random() * 6.28, a: Math.random() * .6 + .2, life: 1, hot: Math.random() < .3 });
  for (let i = 0; i < 110; i++) parts.push(amb(true));
  addEventListener('pointermove', (e) => {
    mx = e.clientX * dpr; my = e.clientY * dpr; const now = performance.now();
    if (reduce || now - lastMove < 28) return; lastMove = now;
    for (let i = 0; i < 2; i++) parts.push({ x: mx, y: my, vx: (Math.random() - .5) * 2.4 * dpr, vy: -(Math.random() * 2 + .6) * dpr, r: (Math.random() * 1.6 + .6) * dpr, d: Math.random() * 6.28, a: 1, life: 1, hot: true, spark: true });
    if (parts.length > 260) parts.splice(70, parts.length - 260);
  }, { passive: true });
  const frame = () => {
    g.clearRect(0, 0, W, H);
    g.globalCompositeOperation = dark() ? 'lighter' : 'source-over';
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      if (p.spark) { p.vy += .035 * dpr; p.vx *= .985; p.life -= .016; if (p.life <= 0) { parts.splice(i, 1); continue; } }
      else {
        p.d += .012; p.vx = Math.sin(p.d) * .35 * dpr;
        const dx = p.x - mx; const dy = p.y - my; const dist = Math.hypot(dx, dy);
        if (dist < 140 * dpr) { const f = (1 - dist / (140 * dpr)) * 2.2 * dpr; p.vx += (dx / (dist || 1)) * f; p.y += (dy / (dist || 1)) * f * .6; }
        if (p.y < -10) Object.assign(p, amb(false));
      }
      p.x += p.vx; p.y += p.vy;
      const fade = p.spark ? p.life : Math.min(1, p.y / (H * .55));
      g.globalAlpha = Math.max(0, p.a * fade * (.75 + Math.sin(p.d * 5) * .25));
      g.fillStyle = p.hot ? c2 : c1; g.shadowColor = c1; g.shadowBlur = 14 * dpr;
      g.beginPath(); g.arc(p.x, p.y, p.r * (p.spark ? .6 + p.life * .6 : 1), 0, 7); g.fill();
    }
    if (!document.hidden) requestAnimationFrame(frame);
  };
  if (reduce) { for (const p of parts) { g.globalAlpha = p.a * .5; g.fillStyle = c1; g.beginPath(); g.arc(p.x, p.y, p.r, 0, 7); g.fill(); } }
  else { frame(); document.addEventListener('visibilitychange', () => { c1 = col('--accent'); c2 = col('--accent2'); if (!document.hidden) frame(); }); }
})();
