'use strict';
// A small built-in list of well-known advertising and tracking hosts.
// It blocks only third-party requests (a page can still talk to its own servers).
// This is a starting point, not a complete list.
const HOSTS = `
doubleclick.net googlesyndication.com googleadservices.com google-analytics.com googletagmanager.com googletagservices.com
adservice.google.com pagead2.googlesyndication.com stats.g.doubleclick.net analytics.google.com
facebook.net connect.facebook.net graph.facebook.com pixel.facebook.com
ads-twitter.com analytics.twitter.com static.ads-twitter.com
adnxs.com adsrvr.org advertising.com criteo.com criteo.net taboola.com outbrain.com openx.net pubmatic.com rubiconproject.com
casalemedia.com indexww.com smartadserver.com 33across.com sharethrough.com triplelift.com yieldmo.com lijit.com sovrn.com
media.net bidswitch.net contextweb.com adform.net amazon-adsystem.com moatads.com doubleverify.com adsafeprotected.com
scorecardresearch.com quantserve.com quantcount.com chartbeat.com chartbeat.net parsely.com
hotjar.com hotjar.io fullstory.com mouseflow.com crazyegg.com luckyorange.com clarity.ms inspectlet.com
mixpanel.com segment.io segment.com amplitude.com heap.io heapanalytics.com kissmetrics.com
nr-data.net
hs-analytics.net hsadspixel.net hs-scripts.com marketo.net munchkin.marketo.net pardot.com
bat.bing.com analytics.tiktok.com
snap.licdn.com px.ads.linkedin.com ads.linkedin.com
ct.pinterest.com
branch.io adjust.com appsflyer.com kochava.com
demdex.net omtrdc.net 2o7.net everesttech.net adobedtm.com
bluekai.com krxd.net exelator.com liveramp.com rlcdn.com tapad.com agkn.com mathtag.com
mc.yandex.ru
zedo.com serving-sys.com sizmek.com flashtalking.com innovid.com
`.split(/\s+/).filter(Boolean).filter((h) => h.includes('.'));

const SET = new Set(HOSTS);

function isTrackerHost(host) {
  host = String(host || '').toLowerCase();
  while (host.includes('.')) {
    if (SET.has(host)) return true;
    host = host.slice(host.indexOf('.') + 1);
  }
  return false;
}

module.exports = { isTrackerHost, count: SET.size };
