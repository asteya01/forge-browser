renderNav('about');
forge.info().then((i) => {
  const rows = [['Version', i.version], ['Chromium', i.chrome], ['Electron', i.electron], ['Platform', i.platform], ['Tracker list', i.trackerHosts + ' hosts'], ['Blocked so far', (i.blockedTotal || 0).toLocaleString()], ['API key storage', i.keyStorage === 'keychain' ? 'System keychain' : 'Not available (memory only)']];
  $('#d').innerHTML = rows.map(([a, b]) => `<dt>${esc(a)}</dt><dd>${esc(b)}</dd>`).join('');
});
