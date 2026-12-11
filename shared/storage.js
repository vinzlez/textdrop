(function (global) {
  'use strict';

  const { DATE_FORMATS, THEME_MODES, DEFAULT_SETTINGS, DEFAULT_REPLIES } = global.TextDropDefaults;

  function clone(val) {
    return JSON.parse(JSON.stringify(val));
  }

  function normalizeTrigger(raw) {
    return String(raw || '')
      .trim()
      .replace(/^\/+/, '')
      .toLowerCase()
      .replace(/\s+/g, '-');
  }

  function sanitizeReply(item, index) {
    const trigger = normalizeTrigger(item.trigger);
    return {
      id: typeof item.id === 'string' && item.id.trim() ? item.id.trim() : `reply-${Date.now()}-${index}`,
      title: String(item.title || '').trim(),
      trigger,
      category: String(item.category || 'General').trim() || 'General',
      body: String(item.body || ''),
      pinned: Boolean(item.pinned)
    };
  }

  function mergeSettings(raw) {
    const s = raw && typeof raw === 'object' ? raw : {};
    return {
      slashCommandsEnabled:
        typeof s.slashCommandsEnabled === 'boolean'
          ? s.slashCommandsEnabled
          : DEFAULT_SETTINGS.slashCommandsEnabled,
      quickSearchEnabled:
        typeof s.quickSearchEnabled === 'boolean'
          ? s.quickSearchEnabled
          : DEFAULT_SETTINGS.quickSearchEnabled,
      numberHotkeysEnabled:
        typeof s.numberHotkeysEnabled === 'boolean'
          ? s.numberHotkeysEnabled
          : DEFAULT_SETTINGS.numberHotkeysEnabled,
      popupQuickPasteEnabled:
        typeof s.popupQuickPasteEnabled === 'boolean'
          ? s.popupQuickPasteEnabled
          : DEFAULT_SETTINGS.popupQuickPasteEnabled,
      dateFormat: DATE_FORMATS.includes(s.dateFormat)
        ? s.dateFormat
        : DEFAULT_SETTINGS.dateFormat,
      theme: THEME_MODES.includes(s.theme)
        ? s.theme
        : DEFAULT_SETTINGS.theme,
      siteFilterMode: s.siteFilterMode === 'allowed' ? 'allowed' : 'all',
      allowedDomains: Array.isArray(s.allowedDomains)
        ? s.allowedDomains
            .map((d) => String(d || '').trim().toLowerCase().replace(/^https?:\/\//, '').split('/')[0])
            .filter(Boolean)
        : []
    };
  }

  async function ensureInitialized() {
    const stored = await chrome.storage.local.get(['replies', 'settings']);
    const updates = {};
    if (!Array.isArray(stored.replies)) {
      updates.replies = clone(DEFAULT_REPLIES);
    }
    if (!stored.settings || typeof stored.settings !== 'object') {
      updates.settings = clone(DEFAULT_SETTINGS);
    }
    if (Object.keys(updates).length > 0) {
      await chrome.storage.local.set(updates);
    }
  }

  async function getData() {
    const stored = await chrome.storage.local.get(['replies', 'settings']);
    const replies = Array.isArray(stored.replies)
      ? stored.replies.map(sanitizeReply)
      : clone(DEFAULT_REPLIES);
    const settings = mergeSettings(stored.settings);
    return { replies, settings };
  }

  async function saveReplies(replies) {
    const clean = (Array.isArray(replies) ? replies : []).map(sanitizeReply);
    await chrome.storage.local.set({ replies: clean });
    return clean;
  }

  async function saveSettings(settings) {
    const clean = mergeSettings(settings);
    await chrome.storage.local.set({ settings: clean });
    return clean;
  }

  function formatDate(format, date = new Date()) {
    const dd = String(date.getDate()).padStart(2, '0');
    const mm = String(date.getMonth() + 1).padStart(2, '0');
    const yyyy = String(date.getFullYear());
    switch (format) {
      case 'DD.MM.YYYY':
        return `${dd}.${mm}.${yyyy}`;
      case 'DD/MM/YYYY':
        return `${dd}/${mm}/${yyyy}`;
      case 'YYYY-MM-DD':
        return `${yyyy}-${mm}-${dd}`;
      case 'MM/DD/YYYY':
      default:
        return `${mm}/${dd}/${yyyy}`;
    }
  }

  function isHostAllowed(hostname, settings) {
    if (!settings || settings.siteFilterMode !== 'allowed') return true;
    const host = String(hostname || '').toLowerCase();
    if (!host) return false;
    return settings.allowedDomains.some((domain) => host === domain || host.endsWith('.' + domain));
  }

  function getOrderedHotkeys(replies) {
    const pinned = [];
    const rest = [];
    for (const r of replies) {
      if (r.pinned) pinned.push(r);
      else rest.push(r);
    }
    return pinned.concat(rest).slice(0, 9);
  }

  function validateBackup(parsed) {
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.replies)) {
      throw new Error('Invalid backup format: missing "replies" array.');
    }

    const seenTriggers = new Set();
    const validReplies = [];

    for (let i = 0; i < parsed.replies.length; i++) {
      const raw = parsed.replies[i];
      if (!raw || typeof raw !== 'object') {
        throw new Error(`Invalid reply entry at index ${i}.`);
      }
      const clean = sanitizeReply(raw, i);
      if (!clean.title) {
        throw new Error(`Reply at index ${i} is missing a title.`);
      }
      if (!clean.trigger) {
        throw new Error(`Reply "${clean.title}" is missing a slash trigger.`);
      }
      if (seenTriggers.has(clean.trigger)) {
        throw new Error(`Duplicate slash trigger "/${clean.trigger}" in backup.`);
      }
      seenTriggers.add(clean.trigger);
      validReplies.push(clean);
    }

    const validSettings = parsed.settings ? mergeSettings(parsed.settings) : null;
    return { replies: validReplies, settings: validSettings };
  }

  async function importBackup(parsed, mode) {
    const validated = validateBackup(parsed);

    if (mode === 'overwrite') {
      const nextSettings = validated.settings || clone(DEFAULT_SETTINGS);
      await chrome.storage.local.set({
        replies: validated.replies,
        settings: nextSettings
      });
      return { replies: validated.replies, settings: nextSettings };
    }

    // Merge mode: update matching triggers, append new ones
    const current = await getData();
    const byTrigger = new Map();
    const merged = current.replies.map((r, idx) => {
      byTrigger.set(r.trigger, idx);
      return r;
    });

    for (const incoming of validated.replies) {
      if (byTrigger.has(incoming.trigger)) {
        const idx = byTrigger.get(incoming.trigger);
        merged[idx] = { ...incoming, id: merged[idx].id };
      } else {
        byTrigger.set(incoming.trigger, merged.length);
        merged.push(incoming);
      }
    }

    const nextSettings = validated.settings ? mergeSettings({ ...current.settings, ...validated.settings }) : current.settings;
    await chrome.storage.local.set({
      replies: merged,
      settings: nextSettings
    });
    return { replies: merged, settings: nextSettings };
  }

  function applyTheme(theme, targetEl) {
    const el = targetEl || (typeof document !== 'undefined' ? document.documentElement : null);
    if (!el) return;
    if (theme === 'light' || theme === 'dark') {
      el.setAttribute('data-theme', theme);
    } else {
      el.removeAttribute('data-theme');
    }
  }

  global.TextDropStorage = {
    normalizeTrigger,
    ensureInitialized,
    getData,
    saveReplies,
    saveSettings,
    formatDate,
    isHostAllowed,
    getOrderedHotkeys,
    validateBackup,
    importBackup,
    applyTheme
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
