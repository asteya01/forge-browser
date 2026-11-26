renderNav('history');
async function load() {
  const rows = await forge.getHistory({ q: $('#q').value, limit: 400 });
  const out = $('#out');
  if (!rows.length) { out.innerHTML = '<div class="empty"><b>' + ($('#q').value ? 'Nothing matches' : 'Nothing here yet') + '</b>' + ($('#q').value ? 'Try a different word.' : 'Pages you visit will show up here.') + '</div>'; return; }
  let html = ''; let day = '';
  for (const r of rows) {
    const d = new Date(r.time).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
    if (d !== day) { day = d; html += `<div class="group">${esc(d)}</div>`; }
    html += `<a class="row" href="${esc(r.url)}">${favTile(r.url, r.icon)}<span class="tt"><b>${esc(r.title || r.url)}</b><small>${esc(hostOf(r.url))}</small></span><span class="when">${esc(ago(r.time))}</span><button class="x" data-u="${esc(r.url)}" aria-label="Remove from history" title="Remove">${ICONS.x}</button></a>`;
  }
  out.innerHTML = html;
  out.querySelectorAll('.x').forEach((b) => b.addEventListener('click', async (e) => { e.preventDefault(); e.stopPropagation(); await forge.deleteHistory({ urls: [b.dataset.u] }); load(); }));
}
let t; $('#q').addEventListener('input', () => { clearTimeout(t); t = setTimeout(load, 120); });
let armed = 0;
$('#clear').addEventListener('click', async (e) => {
  if (!armed) { armed = setTimeout(() => { armed = 0; e.target.textContent = 'Clear all'; }, 3500); e.target.textContent = 'Click again to confirm'; return; }
  clearTimeout(armed); armed = 0; e.target.textContent = 'Clear all';
  await forge.deleteHistory({ all: true }); load();
});
load();
