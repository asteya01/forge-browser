let all = [];
function draw() {
  const s = $('#q').value.toLowerCase();
  const rows = all.filter((b) => !s || (b.title + ' ' + b.url).toLowerCase().includes(s));
  const out = $('#out');
  if (!rows.length) { out.innerHTML = '<div class="empty">' + (all.length ? 'No bookmarks match your search.' : 'No bookmarks yet. Click the star in the address bar to add one.') + '</div>'; return; }
  out.innerHTML = rows.map((b) => `<a class="row" href="${esc(b.url)}"><span class="favicon">${esc(letter(b.url))}</span><span class="tt"><b>${esc(b.title || b.url)}</b><small>${esc(b.url)}</small></span><button class="x" data-id="${esc(b.id)}" aria-label="Remove bookmark" title="Remove">✕</button></a>`).join('');
  out.querySelectorAll('.x').forEach((b) => b.addEventListener('click', async (e) => { e.preventDefault(); e.stopPropagation(); await forge.removeBookmark(b.dataset.id); all = all.filter((x) => x.id !== b.dataset.id); draw(); }));
}
$('#q').addEventListener('input', draw);
forge.getBookmarks().then((b) => { all = b; draw(); });
