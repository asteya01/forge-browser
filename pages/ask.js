(() => {
  let convo = []; let busy = null; let cur = null; let seq = 0; let userOff = false;
  const log = $('#log'); const q = $('#q');
  const md = (t) => {
    let h = esc(t);
    h = h.replace(/```(?:\w+)?\n([\s\S]*?)```/g, (_m, c) => `<pre><code>${c}</code></pre>`);
    h = h.replace(/`([^`\n]+)`/g, '<code>$1</code>').replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
    return h;
  };
  function add(role, text) {
    const d = document.createElement('div'); d.className = 'msg ' + role;
    if (role === 'bot') d.innerHTML = md(text); else d.textContent = text;
    const hint = $('.hint', log); if (hint) hint.remove();
    log.appendChild(d); log.scrollTop = log.scrollHeight; return d;
  }
  function empty() {
    log.innerHTML = '<div class="hint"><b>Ask about this page</b>Summarize it, explain a term, or pull out the key points.<div class="chips"><button class="chip">Summarize this page</button><button class="chip">What are the key points?</button><button class="chip">Explain this simply</button></div></div>';
    log.querySelectorAll('.chip').forEach((c) => c.addEventListener('click', () => submit(c.textContent)));
  }
  async function refreshStatus() {
    const st = await forge.askStatus();
    const ready = !st.needsKey || st.hasKey;
    $('#setup').hidden = ready; $('#main').style.display = ready ? 'flex' : 'none';
    $('#who').textContent = st.label + (st.model ? ' · ' + st.model : '');
    $('#setupName').textContent = st.label;
    if (ready) { const p = await forge.askPage(); $('#ctxLabel').textContent = p.hasText ? 'Use this page: ' + (p.title || p.url).slice(0, 60) : 'This page has no readable text'; $('#inc').disabled = !p.hasText; $('#inc').checked = p.hasText && !userOff; }
  }
  async function submit(text) {
    text = (text || '').trim(); if (!text || busy) return;
    q.value = ''; q.style.height = '';
    add('user', text); convo.push({ role: 'user', content: text });
    const id = 'a' + (++seq) + '-' + Date.now(); busy = id;
    cur = add('bot', ''); cur.classList.add('dots'); cur._t = '';
    $('#send').textContent = 'Stop';
    forge.askSend({ id, messages: convo, includePage: !userOff });
  }
  forge.onAskEvent((ev) => {
    if (ev.id !== busy) return;
    if (ev.type === 'text') { cur.classList.remove('dots'); cur._t += ev.text; cur.innerHTML = md(cur._t); log.scrollTop = log.scrollHeight; }
    else {
      if (ev.type === 'error') { cur.remove(); add('err', ev.message); convo.pop(); }
      else if (cur._t) { convo.push({ role: 'assistant', content: cur._t }); const t = cur._t; const cp = document.createElement('button'); cp.className = 'cp'; cp.setAttribute('aria-label', 'Copy answer'); cp.title = 'Copy'; cp.innerHTML = ICONS.copy; cp.addEventListener('click', () => { navigator.clipboard.writeText(t).catch(() => {}); cp.innerHTML = ICONS.check; setTimeout(() => { cp.innerHTML = ICONS.copy; }, 1200); }); cur.appendChild(cp); }
      else { cur.remove(); }
      busy = null; cur = null; $('#send').textContent = 'Send'; q.focus();
    }
  });
  $('#inc').addEventListener('change', () => { userOff = !$('#inc').checked; });
  window.addEventListener('focus', () => { if (!busy) refreshStatus(); });
  $('#f').addEventListener('submit', (e) => { e.preventDefault(); if (busy) { forge.askCancel(busy); return; } submit(q.value); });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#f').requestSubmit(); } });
  q.addEventListener('input', () => { q.style.height = 'auto'; q.style.height = Math.min(140, q.scrollHeight) + 'px'; });
  $('#new').addEventListener('click', () => { if (busy) forge.askCancel(busy); convo = []; empty(); });
  $('#close').addEventListener('click', () => forge.askClose());
  $('#saveKey').addEventListener('click', async () => { await forge.askSetKey($('#key').value, (await forge.askStatus()).provider); $('#key').value = ''; refreshStatus(); });
  forge.onAskVisible((v) => { if (v) { refreshStatus().then(() => q.focus()); } });
  forge.onAskPrefill((p) => { refreshStatus().then(() => { q.value = p.text; q.focus(); q.dispatchEvent(new Event('input')); }); });
  empty(); refreshStatus();
})();
