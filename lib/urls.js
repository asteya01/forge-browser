'use strict';
// Turning what people type into addresses, plus a few helpers.

const ENGINES = {
  duckduckgo: { name: 'DuckDuckGo', url: 'https://duckduckgo.com/?q=%s' },
  brave: { name: 'Brave Search', url: 'https://search.brave.com/search?q=%s' },
  startpage: { name: 'Startpage', url: 'https://www.startpage.com/do/search?q=%s' },
  google: { name: 'Google', url: 'https://www.google.com/search?q=%s' },
  bing: { name: 'Bing', url: 'https://www.bing.com/search?q=%s' },
};

const IPV4 = /^(\d{1,3}\.){3}\d{1,3}(:\d+)?([/?#].*)?$/;
const HOSTLIKE = /^(localhost|[a-z0-9-]+(\.[a-z0-9-]+)+)(:\d+)?([/?#].*)?$/i;

function isPrivateHost(host) {
  host = host.toLowerCase().replace(/^\[|\]$/g, '');
  return host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host === '::1' ||
    /^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host) || /^169\.254\./.test(host);
}

// Returns { url, isSearch }
function resolveInput(text, engineKey) {
  const t = String(text || '').trim();
  const engine = ENGINES[engineKey] || ENGINES.duckduckgo;
  if (!t) return { url: 'forge://newtab', isSearch: false };
  if (/^(https?|file|forge|about|view-source):/i.test(t)) return { url: t, isSearch: false };
  if (/^\?/.test(t)) return { url: engine.url.replace('%s', encodeURIComponent(t.slice(1).trim())), isSearch: true };
  if (!/\s/.test(t) && (IPV4.test(t) || HOSTLIKE.test(t))) {
    const host = t.split(/[/?#]/)[0].replace(/:\d+$/, '');
    return { url: (isPrivateHost(host) ? 'http://' : 'https://') + t, isSearch: false };
  }
  return { url: engine.url.replace('%s', encodeURIComponent(t)), isSearch: true };
}

// A rough "site" for first-party checks (not a full public-suffix list).
const TWO_LEVEL = new Set(['co.uk', 'org.uk', 'ac.uk', 'gov.uk', 'com.au', 'net.au', 'org.au', 'co.jp', 'co.nz', 'com.br', 'com.cn', 'co.in', 'co.za', 'com.mx', 'com.tr']);
function siteOf(host) {
  host = String(host || '').toLowerCase();
  if (!host || /^[\d.:]+$/.test(host)) return host;
  const parts = host.split('.');
  if (parts.length <= 2) return host;
  const last2 = parts.slice(-2).join('.');
  return TWO_LEVEL.has(last2) ? parts.slice(-3).join('.') : last2;
}

function hostOf(url) { try { return new URL(url).hostname; } catch (_) { return ''; } }

function displayUrl(url) {
  if (!url || url === 'forge://newtab') return '';
  return url;
}

module.exports = { ENGINES, resolveInput, siteOf, hostOf, isPrivateHost, displayUrl };
