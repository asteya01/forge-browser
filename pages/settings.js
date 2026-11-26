(async () => {
  renderNav('settings', [['appearance', 'Themes'], ['customize', 'Customize'], ['general', 'General'], ['privacy', 'Privacy'], ['data', 'Clear data'], ['ask', 'Ask Forge']]);
  const s = await forge.getSettings();
  const eng = $('#searchEngine');
  eng.innerHTML = Object.entries(s.engines).map(([k, v]) => `<option value="${esc(k)}">${esc(v)}</option>`).join('');
  const save = async (k, v) => { const r = await forge.setSettings({ [k]: v }); return r; };
  for (const k of ['searchEngine']) { const e = $('#' + k); e.value = s[k]; e.addEventListener('change', () => save(k, e.value)); }
  for (const k of ['homepage', 'askModel', 'askBaseUrl', 'askOllamaUrl', 'askOllamaModel', 'askOpenaiModel', 'askOpenaiUrl']) {
    const e = $('#' + k); e.value = s[k] || '';
    e.addEventListener('change', async () => { const r = await save(k, e.value.trim()); e.value = r[k] || ''; if (k === 'askOllamaUrl') checkOllama(); });
  }
  // ---- themes
  const gal = await forge.themeGallery();
  const cur = { preset: s.themePreset || 'forge', accent: s.themeAccent || '', tint: s.themeTint === '' || s.themeTint == null ? '' : Number(s.themeTint), fx: s.effects || 'lite', font: s.fontStyle || 'serif' };
  const th = $('#themes');
  th.innerHTML = gal.presets.map((p) => {
    const bg = p.mode === 'auto' ? `linear-gradient(110deg,${p.bg1} 50%,${p.bg2} 50%)` : p.bg1;
    return `<button class="tcard" role="radio" data-v="${p.id}"><span class="prev" style="background:${bg};--a:${p.accent};--a2:${p.accent2};--t:${p.mode === 'light' ? '#8a929b' : p.text}"><i class="bar a"></i><i class="bar b"></i><i class="dot"></i></span><span>${esc(p.name)}<small>${p.mode === 'auto' ? 'Dark or light' : p.mode === 'dark' ? 'Dark' : 'Light'}</small></span></button>`;
  }).join('');
  const mark = (box, v) => box.querySelectorAll('[role=radio]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.v === String(v))));
  const sw = $('#swatches');
  const accentNow = () => cur.accent || (gal.presets.find((p) => p.id === cur.preset) || gal.presets[1]).accent;
  sw.innerHTML = gal.accents.map((c) => `<button class="swatch" role="radio" data-v="${c}" style="--c:${c}" aria-label="Accent ${c}"></button>`).join('')
    + '<label class="swatch custom" title="Pick any color"><input type="color" id="customAccent" aria-label="Custom accent color"></label>';
  const paint = () => { mark(th, cur.preset); mark(sw, cur.accent); mark($('#font'), cur.font); mark($('#fx'), cur.fx); $('#tint').value = cur.tint === '' ? ((gal.presets.find((p) => p.id === cur.preset) || {}).h || 0) : cur.tint; $('#customAccent').value = accentNow().length === 7 ? accentNow() : '#ff7a1a';
    $('#fxNote').textContent = cur.fx === 'full' ? 'Adds a forge glow and cursor-following sparks to the new tab. Needs a decent graphics card.' : cur.fx === 'lite' ? 'Calm and flat. Easy on your computer.' : 'No animation at all. Fastest.'; };
  const apply = (patch) => save2(patch);
  async function save2(patch) { await forge.setSettings(patch); }
  th.addEventListener('click', (e) => { const b = e.target.closest('.tcard'); if (!b) return; cur.preset = b.dataset.v; cur.accent = ''; cur.tint = ''; paint(); apply({ themePreset: cur.preset, themeAccent: '', themeTint: '' }); });
  sw.addEventListener('click', (e) => { const b = e.target.closest('button.swatch'); if (!b) return; cur.accent = b.dataset.v; paint(); apply({ themeAccent: cur.accent }); });
  $('#customAccent').addEventListener('input', (e) => { cur.accent = e.target.value; mark(sw, ''); apply({ themeAccent: cur.accent }); });
  let tt; $('#tint').addEventListener('input', (e) => { cur.tint = Number(e.target.value); clearTimeout(tt); tt = setTimeout(() => apply({ themeTint: cur.tint }), 60); });
  $('#tintReset').addEventListener('click', () => { cur.tint = ''; paint(); apply({ themeTint: '' }); });
  $('#font').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cur.font = b.dataset.v; paint(); apply({ fontStyle: cur.font }); });
  $('#fx').addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; cur.fx = b.dataset.v; paint(); apply({ effects: cur.fx }); });
  $('#resetLook').addEventListener('click', () => { Object.assign(cur, { preset: 'forge', accent: '', tint: '', fx: 'lite', font: 'serif' }); paint(); apply({ themePreset: 'forge', themeAccent: '', themeTint: '', effects: 'lite', fontStyle: 'serif' }); });
  paint();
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
