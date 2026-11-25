const q = new URLSearchParams(location.search);
const url = q.get('url') || ''; const kind = q.get('kind') || 'net'; const desc = q.get('desc') || '';
const code = q.get('code') || '';
$('#u').textContent = url; $('#s').textContent = desc ? `${desc}${code && code !== '0' ? ' (' + code + ')' : ''}` : '';
const btn = (label, cls, fn) => { const b = document.createElement('button'); b.className = 'btn ' + cls; b.textContent = label; b.addEventListener('click', fn); $('#a').appendChild(b); return b; };
if (kind === 'https') {
  $('#h').textContent = "This site doesn't offer a secure connection";
  $('#p').textContent = 'Forge tried the secure (HTTPS) version of this address and it did not work. Continuing would send your data without encryption.';
  const http = url.replace(/^https:/i, 'http:');
  btn('Go back', 'primary', () => forge.back());
  btn('Continue without encryption', '', () => forge.allowHttp(http));
} else if (kind === 'crash') {
  $('#h').textContent = 'This page crashed';
  $('#p').textContent = 'Something went wrong while showing this page.';
  btn('Reload', 'primary', () => forge.retry(url));
} else {
  const names = { '-105': "Can't find this site", '-106': "You're offline", '-102': 'This site refused the connection', '-7': 'The site took too long to respond', '-501': 'The connection is not secure', '-200': 'The connection is not secure', '-201': "Your clock may be wrong", '-202': 'The security certificate is not trusted' };
  $('#h').textContent = names[code] || "Can't open this page";
  $('#p').textContent = (code === '-105') ? 'Check the spelling of the address, or try a search instead.' : (code === '-106' ? 'Check your internet connection and try again.' : 'Try again in a moment.');
  btn('Try again', 'primary', () => forge.retry(url));
}
