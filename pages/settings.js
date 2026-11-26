(async () => {
  renderNav('settings', [['appearance', 'Appearance'], ['general', 'General'], ['privacy', 'Privacy'], ['data', 'Clear data'], ['ask', 'Ask Forge']]);
  const s = await forge.getSettings();
  const eng = $('#searchEngine');
  eng.innerHTML = Object.entries(s.engines).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
  const save = async (k, v) => { const r = await forge.setSettings({ [k]: v }); return r; };
  for (const k of ['searchEngine']) { const e = $('#' + k); e.value = s[k]; e.addEventListener('change', () => save(k, e.value)); }
  for (const k of ['homepage', 'askModel', 'askBaseUrl', 'askOllamaUrl', 'askOllamaModel', 'askOpenaiModel', 'askOpenaiUrl']) {
    const e = $('#' + k); e.value = s[k] || '';
    e.addEventListener('change', async () => { const r = await save(k, e.value.trim()); e.value = r[k] || ''; if (k === 'askOllamaUrl') checkOllama(); });
  }
  const ACC = [['ember', '#ff7a1a', 'Ember'], ['violet', '#8f7cff', 'Violet'], ['azure', '#2f9bff', 'Azure'], ['mint', '#22c997', 'Mint'], ['rose', '#ff5c93', 'Rose'], ['gold', '#f5b21a', 'Gold']];
  const sw = $('#swatches');
  sw.innerHTML = ACC.map(([k, c, n]) => `<button class="swatch" role="radio" data-v="${k}" style="--c:${c}"><i style="background:${c}"></i>${n}</button>`).join('');
  const mark = (box, v) => box.querySelectorAll('[role=radio]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === v)));
  mark(sw, s.accent || 'ember'); mark($('#themes'), s.theme);
  document.documentElement.dataset.accent = s.accent || 'ember';
  sw.addEventListener('click', async (e) => { const b = e.target.closest('.swatch'); if (!b) return; mark(sw, b.dataset.v); document.documentElement.dataset.accent = b.dataset.v; await save('accent', b.dataset.v); });
  $('#themes').addEventListener('click', async (e) => { const b = e.target.closest('.tcard'); if (!b) return; mark($('#themes'), b.dataset.v); await save('theme', b.dataset.v); });
  forge.info().then((i) => { if (i.platform === 'linux') $('#sysbarRow').hidden = false; });
  for (const k of ['systemTitleBar', 'blockTrackers', 'httpsUpgrade', 'blockThirdPartyCookies', 'sendGpc']) { const e = $('#' + k); e.checked = !!s[k]; e.addEventListener('change', () => save(k, e.checked)); }

  const prov = $('#askProvider'); prov.value = s.askProvider;
  const showProv = () => document.querySelectorAll('.prov').forEach((n) => { n.hidden = !n.dataset.p.split(' ').includes(prov.value); });
  const showKey = (st) => {
    $('#keyState').textContent = st.hasKey ? (st.storage === 'keychain' ? 'A key is saved and encrypted on this computer.' : 'A key is set for this session only. Your system has no secure storage, so it is not saved to disk.') : 'Your key stays on this computer, encrypted.';
  };
  async function checkOllama() {
    const r = await forge.askModels();
    $('#ollamaModels').innerHTML = (r.models || []).map((m) => `<option value="${esc(m)}">`).join('');
    $('#ollamaState').textContent = r.ok ? (r.models.length ? `Connected. ${r.models.length} model${r.models.length === 1 ? '' : 's'} installed: ${r.models.slice(0, 4).join(', ')}${r.models.length > 4 ? '…' : ''}` : 'Connected, but no models are installed yet. Run: ollama pull llama3.2') : r.error;
  }
  prov.addEventListener('change', async () => { await save('askProvider', prov.value); showProv(); showKey(await forge.askStatus()); if (prov.value === 'ollama') checkOllama(); });
  $('#checkOllama').addEventListener('click', checkOllama);
  showProv(); showKey(await forge.askStatus()); if (prov.value === 'ollama') checkOllama();
  $('#saveKey').addEventListener('click', async () => { const r = await forge.askSetKey($('#key').value, prov.value); $('#key').value = ''; showKey(r); $('#askMsg').textContent = r.hasKey ? 'Key saved.' : 'Key removed.'; });
  $('#clear').addEventListener('click', async () => {
    await forge.clearData({ history: $('#c-history').checked, cookies: $('#c-cookies').checked, cache: $('#c-cache').checked, downloads: $('#c-downloads').checked });
    $('#clearMsg').textContent = 'Cleared.';
  });
})();
