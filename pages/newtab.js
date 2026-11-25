(async () => {
  const s = await forge.getSettings();
  $('#q').placeholder = 'Search ' + s.engines[s.searchEngine] + ' or enter address';
  $('#f').addEventListener('submit', (e) => { e.preventDefault(); const v = $('#q').value.trim(); if (v) forge.go(v); });
  const sites = await forge.topSites();
  $('#sites').innerHTML = sites.slice(0, 8).map((t) => `<a class="site" href="${esc(t.url)}"><span class="favicon">${esc(letter(t.url))}</span><span>${esc(t.title)}</span></a>`).join('');
  const n = s.trackersBlockedTotal || 0;
  $('#note').innerHTML = n ? `Forge has blocked <b>${n.toLocaleString()}</b> tracker${n === 1 ? '' : 's'} for you so far.` : 'Trackers are blocked and sites are upgraded to HTTPS automatically.';
})();
