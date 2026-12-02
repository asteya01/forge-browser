'use strict';
// Small JSON stores kept in the user's data folder. Writes are debounced and atomic.
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

class JsonStore {
  constructor(name, defaults) {
    this.file = path.join(app.getPath('userData'), name + '.json');
    this.defaults = defaults;
    this.data = structuredClone(defaults);
    this.timer = null;
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      this.data = Array.isArray(defaults) ? (Array.isArray(raw) ? raw : this.data) : { ...this.data, ...raw };
    } catch (_) { /* first run or unreadable: use defaults */ }
  }
  save() {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 250);
  }
  flush() {
    clearTimeout(this.timer);
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data));
      fs.renameSync(tmp, this.file);
    } catch (e) { console.error('could not save', this.file, e.message); }
  }
}

const SETTINGS_DEFAULTS = {
  searchEngine: 'duckduckgo',
  homepage: 'forge://newtab',
  blockTrackers: true,
  httpsUpgrade: true,
  blockThirdPartyCookies: true,
  sendGpc: true,                 // Global Privacy Control + Do Not Track
  restoreTabs: false,
  effects: 'lite',               // full | lite | off
  fontStyle: 'serif',
  newtabBg: 'none',
  newtabBgDim: 35,
  newtabBgFile: '',
  newtabBgVersion: 0,
  shortcuts: [],
  hiddenSites: [],
  httpsUpgradedTotal: 0,
  systemTitleBar: true,          // Linux only: use the desktop's own window buttons
  askProvider: 'ollama',
  askOllamaUrl: 'http://localhost:11434',
  askOllamaModel: '',
  askBaseUrl: 'https://api.anthropic.com',
  askModel: 'claude-haiku-5-5',
  askOpenaiUrl: 'https://api.openai.com',
  askOpenaiModel: '',
  trackersBlockedTotal: 0,
  trackerDays: {},               // YYYY-MM-DD -> trackers blocked that day (last 14 days), for the new tab's weekly card
  layout: 'classic',             // classic | compact (centered address box)
  newtabCards: true,             // Favorites heading and the weekly privacy card on the new tab
};

class Stores {
  constructor() {
    this.settings = new JsonStore('settings', SETTINGS_DEFAULTS);
    this.bookmarks = new JsonStore('bookmarks', []);
    this.history = new JsonStore('history', []);
    this.secrets = new JsonStore('secrets', {});
  }
  flushAll() { for (const s of [this.settings, this.bookmarks, this.history, this.secrets]) s.flush(); }
}

module.exports = { Stores, SETTINGS_DEFAULTS };
