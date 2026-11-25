(async () => {
  const s = await forge.getSettings();
  const eng = $('#searchEngine');
  eng.innerHTML = Object.entries(s.engines).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
  const save = async (k, v) => { const r = await forge.setSettings({ [k]: v }); return r; };
  for (const k of ['searchEngine', 'theme']) { const e = $('#' + k); e.value = s[k]; e.addEventListener('change', () => save(k, e.value)); }
  for (const k of ['homepage', 'askModel', 'askBaseUrl']) {
    const e = $('#' + k); e.value = s[k];
    e.addEventListener('change', async () => { const r = await save(k, e.value.trim()); e.value = r[k]; });
  }
  for (const k of ['blockTrackers', 'httpsUpgrade', 'blockThirdPartyCookies', 'sendGpc']) { const e = $('#' + k); e.checked = !!s[k]; e.addEventListener('change', () => save(k, e.checked)); }
  const st = await forge.askStatus();
  const showKey = (st) => { $('#keyState').textContent = st.hasKey ? (st.storage === 'keychain' ? 'A key is saved and encrypted on this computer.' : 'A key is set for this session only. Your system has no secure storage, so it is not saved to disk.') : 'Ask uses your own key. It is stored encrypted on this computer.'; };
  showKey(st);
  $('#saveKey').addEventListener('click', async () => { const r = await forge.askSetKey($('#key').value); $('#key').value = ''; showKey({ hasKey: r.hasKey, storage: r.stored === 'keychain' ? 'keychain' : 'session' }); $('#askMsg').textContent = r.hasKey ? 'Key saved.' : 'Key removed.'; });
  $('#clear').addEventListener('click', async () => {
    await forge.clearData({ history: $('#c-history').checked, cookies: $('#c-cookies').checked, cache: $('#c-cache').checked, downloads: $('#c-downloads').checked });
    $('#clearMsg').textContent = 'Cleared.';
  });
})();
