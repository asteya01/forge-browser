renderNav('bookmarks');
let all = []; let icons = {};
function draw() {
  const s = $('#q').value.toLowerCase();
  const rows = all.filter((b) => !s || (b.title + ' ' + b.url).toLowerCase().includes(s));
  const out = $('#out');
  if (!rows.length) { out.innerHTML = '<div class="card"><div class="empty"><b>' + (all.length ? 'Nothing matches' : 'No bookmarks yet') + '</b>' + (all.length ? 'Try a different word.' : 'Click the star in the address bar to save a page.') + '</div></div>'; return; }
  out.innerHTML = '<div class="grid">' + rows.map((b) => `<a class="bm spot" href="${esc(b.url)}">${favTile(b.url, icons[(() => { try { return new URL(b.url).origin; } catch (_) { return ''; } })()])}<span class="tt"><b>${esc(b.title || b.url)}</b><small>${esc(hostOf(b.url))}</small></span><button class="x" data-id="${esc(b.id)}" aria-label="Remove bookmark" title="Remove">${ICONS.x}</button></a>`).join('') + '</div>';
  out.querySelectorAll('.x').forEach((b) => b.addEventListener('click', async (e) => { e.preventDefault(); e.stopPropagation(); await forge.removeBookmark(b.dataset.id); all = all.filter((x) => x.id !== b.dataset.id); draw(); }));
}
$('#q').addEventListener('input', draw);
Promise.all([forge.getBookmarks(), forge.getHistory({ limit: 1000 })]).then(([b, h]) => {
  all = b; for (const r of h) { if (r.icon) { try { icons[new URL(r.url).origin] = icons[new URL(r.url).origin] || r.icon; } catch (_) {} } } draw();
});
