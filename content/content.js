(function () {
  'use strict';

  const { getData, isHostAllowed, getOrderedHotkeys, applyTheme } = globalThis.TextDropStorage;
  const { isTextInput, isEditable, resolvePlaceholders, insertText } = globalThis.TextDropInjector;

  let replies = [];
  let settings = {};
  let shadowRoot = null;
  let hostEl = null;

  // Slash menu state
  let slashState = {
    open: false,
    target: null,
    query: '',
    slashLen: 0,
    matches: [],
    activeIndex: 0
  };

  // Palette modal state
  let paletteState = {
    open: false,
    target: null,
    savedRange: null,
    matches: [],
    activeIndex: 0
  };

  // Last known editable element in this frame
  let lastEditable = null;
  let lastRange = null;
  let toastTimer = null;

  async function loadState() {
    const data = await getData();
    replies = data.replies;
    settings = data.settings;
    if (hostEl) {
      applyTheme(settings.theme, hostEl);
    }
  }

  function ensureShadowRoot() {
    if (shadowRoot) return shadowRoot;
    hostEl = document.createElement('div');
    hostEl.id = 'textdrop-shadow-host';
    hostEl.style.cssText =
      'all: initial; position: fixed; inset: 0; z-index: 2147483647; pointer-events: none;';
    applyTheme(settings.theme, hostEl);
    shadowRoot = hostEl.attachShadow({ mode: 'open' });

    const tokensLink = document.createElement('link');
    tokensLink.rel = 'stylesheet';
    tokensLink.href = chrome.runtime.getURL('shared/m3-tokens.css');

    const contentLink = document.createElement('link');
    contentLink.rel = 'stylesheet';
    contentLink.href = chrome.runtime.getURL('content/content.css');

    const container = document.createElement('div');
    container.id = 'td-root';

    const toastContainer = document.createElement('div');
    toastContainer.id = 'td-toast-root';

    shadowRoot.append(tokensLink, contentLink, container, toastContainer);
    (document.documentElement || document.body).appendChild(hostEl);
    return shadowRoot;
  }

  function getRootContainer() {
    return ensureShadowRoot().getElementById('td-root');
  }

  function clearUI() {
    if (!shadowRoot) return;
    const container = shadowRoot.getElementById('td-root');
    if (container) container.innerHTML = '';
  }

  async function copyToClipboard(text) {
    const value = String(text ?? '');
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(value);
        return true;
      }
    } catch {
      // Fallback to textarea + execCommand('copy')
    }

    try {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position: fixed; top: -9999px; left: -9999px; opacity: 0;';
      (document.body || document.documentElement).appendChild(ta);
      ta.focus();
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  function showToast(message) {
    const root = ensureShadowRoot().getElementById('td-toast-root');
    if (!root) return;
    root.innerHTML = '';

    const toast = document.createElement('div');
    toast.className = 'td-toast';
    toast.textContent = message;
    root.appendChild(toast);

    requestAnimationFrame(() => {
      toast.classList.add('is-visible');
    });

    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('is-visible');
      setTimeout(() => {
        if (toast.parentNode === root) toast.remove();
      }, 160);
    }, 2400);
  }

  function saveSelectionIfEditable(el) {
    if (!isEditable(el)) return;
    lastEditable = el;
    if (!isTextInput(el)) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        lastRange = sel.getRangeAt(0).cloneRange();
      }
    } else {
      lastRange = null;
    }
  }

  function getTextBeforeCursor(el) {
    if (isTextInput(el)) {
      const pos = typeof el.selectionStart === 'number' ? el.selectionStart : 0;
      return (el.value || '').slice(0, pos);
    }
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return '';
    const range = sel.getRangeAt(0);
    const node = range.startContainer;
    if (node && node.nodeType === Node.TEXT_NODE) {
      return (node.textContent || '').slice(0, range.startOffset);
    }
    return '';
  }

  function getCursorAnchorRect(el) {
    if (!isTextInput(el)) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        const rect = sel.getRangeAt(0).getBoundingClientRect();
        if (rect && (rect.width || rect.height || rect.top || rect.left)) {
          return rect;
        }
      }
    }
    return el.getBoundingClientRect();
  }

  function closeSlashMenu() {
    if (!slashState.open) return;
    slashState.open = false;
    slashState.matches = [];
    if (!paletteState.open) clearUI();
  }

  function renderSlashMenu() {
    const container = getRootContainer();
    container.innerHTML = '';

    if (!slashState.open || slashState.matches.length === 0) return;

    const menu = document.createElement('div');
    menu.className = 'td-slash-menu';

    slashState.matches.forEach((reply, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'td-slash-item' + (idx === slashState.activeIndex ? ' is-active' : '');

      const top = document.createElement('div');
      top.className = 'td-slash-item-top';

      const title = document.createElement('span');
      title.className = 'td-slash-title';
      title.textContent = reply.title;

      const trigger = document.createElement('span');
      trigger.className = 'td-slash-trigger';
      trigger.textContent = '/' + reply.trigger;

      top.append(title, trigger);

      const preview = document.createElement('div');
      preview.className = 'td-slash-preview';
      preview.textContent = reply.body.replace(/\s+/g, ' ').trim();

      btn.append(top, preview);
      btn.addEventListener('mousedown', (e) => {
        e.preventDefault();
        applySlashSelection(reply);
      });

      menu.appendChild(btn);
    });

    const rect = getCursorAnchorRect(slashState.target);
    const menuWidth = 320;
    const estHeight = Math.min(280, slashState.matches.length * 52 + 16);
    let left = Math.min(rect.left, window.innerWidth - menuWidth - 12);
    left = Math.max(12, left);
    let top = rect.bottom + 6;
    if (top + estHeight > window.innerHeight - 12) {
      top = Math.max(12, rect.top - estHeight - 6);
    }

    menu.style.left = `${left}px`;
    menu.style.top = `${top}px`;
    container.appendChild(menu);

    const activeEl = menu.querySelector('.is-active');
    if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
  }

  function applySlashSelection(reply) {
    const target = slashState.target;
    const slashLen = slashState.slashLen;
    closeSlashMenu();
    if (target) {
      insertText(target, reply.body, { slashLen, dateFormat: settings.dateFormat });
    }
  }

  function handleInputForSlash(e) {
    if (!settings.slashCommandsEnabled || !isHostAllowed(location.hostname, settings)) {
      closeSlashMenu();
      return;
    }

    const target = e.target;
    if (!isEditable(target)) {
      closeSlashMenu();
      return;
    }

    saveSelectionIfEditable(target);
    const before = getTextBeforeCursor(target);
    const match = before.match(/(?:^|\s)(\/([a-z0-9_-]*))$/i);

    if (!match) {
      closeSlashMenu();
      return;
    }

    const fullSlash = match[1];
    const query = match[2].toLowerCase();
    const matches = replies.filter(
      (r) =>
        r.trigger.startsWith(query) ||
        r.title.toLowerCase().includes(query)
    );

    if (matches.length === 0) {
      closeSlashMenu();
      return;
    }

    slashState = {
      open: true,
      target,
      query,
      slashLen: fullSlash.length,
      matches,
      activeIndex: 0
    };
    renderSlashMenu();
  }

  function closePalette() {
    if (!paletteState.open) return;
    paletteState.open = false;
    clearUI();
  }

  function openPalette() {
    if (!settings.quickSearchEnabled || !isHostAllowed(location.hostname, settings)) return;

    closeSlashMenu();
    const active = document.activeElement;
    const target = isEditable(active) ? active : lastEditable;
    let savedRange = null;
    if (target && !isTextInput(target)) {
      const sel = window.getSelection();
      if (sel && sel.rangeCount > 0) {
        savedRange = sel.getRangeAt(0).cloneRange();
      } else if (lastRange) {
        savedRange = lastRange;
      }
    }

    paletteState = {
      open: true,
      target,
      savedRange,
      matches: replies.slice(),
      activeIndex: 0
    };

    const container = getRootContainer();
    container.innerHTML = '';

    const backdrop = document.createElement('div');
    backdrop.className = 'td-backdrop';
    backdrop.addEventListener('mousedown', (e) => {
      if (e.target === backdrop) closePalette();
    });

    const modal = document.createElement('div');
    modal.className = 'td-palette';

    const header = document.createElement('div');
    header.className = 'td-palette-header';

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'td-palette-input';
    input.placeholder = 'Search replies by title, /trigger, or text...';

    const list = document.createElement('div');
    list.className = 'td-palette-list';

    const footer = document.createElement('div');
    footer.className = 'td-palette-footer';
    footer.innerHTML = '<span>↑↓ Navigate • Enter Insert</span><span>Esc Close</span>';

    function renderPaletteList() {
      list.innerHTML = '';
      if (paletteState.matches.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'td-palette-empty';
        empty.textContent = 'No matching replies found.';
        list.appendChild(empty);
        return;
      }

      paletteState.matches.forEach((reply, idx) => {
        const row = document.createElement('div');
        row.setAttribute('role', 'button');
        row.tabIndex = -1;
        row.className =
          'td-slash-item td-palette-item' +
          (idx === paletteState.activeIndex ? ' is-active' : '');

        const main = document.createElement('div');
        main.className = 'td-palette-item-main';

        const top = document.createElement('div');
        top.className = 'td-slash-item-top';

        const title = document.createElement('span');
        title.className = 'td-slash-title';
        title.textContent = reply.title;

        const trigger = document.createElement('span');
        trigger.className = 'td-slash-trigger';
        trigger.textContent = '/' + reply.trigger;

        top.append(title, trigger);

        const preview = document.createElement('div');
        preview.className = 'td-slash-preview';
        preview.textContent = reply.body.replace(/\s+/g, ' ').trim();

        main.append(top, preview);

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'td-copy-btn';
        copyBtn.title = 'Copy to clipboard';
        copyBtn.setAttribute('aria-label', 'Copy to clipboard');
        copyBtn.innerHTML =
          '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">' +
          '<path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/>' +
          '</svg>';

        copyBtn.addEventListener('mousedown', (e) => {
          e.preventDefault();
          e.stopPropagation();
        });
        copyBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          closePalette();
          const { text } = resolvePlaceholders(reply.body, settings.dateFormat);
          copyToClipboard(text).then((ok) => {
            if (ok) showToast('Copied to clipboard');
          });
        });

        row.append(main, copyBtn);
        row.addEventListener('mousedown', (e) => {
          e.preventDefault();
          applyPaletteSelection(reply);
        });
        list.appendChild(row);
      });

      const activeItem = list.querySelector('.is-active');
      if (activeItem) activeItem.scrollIntoView({ block: 'nearest' });
    }

    input.addEventListener('input', () => {
      const q = input.value.trim().toLowerCase().replace(/^\/+/, '');
      paletteState.matches = !q
        ? replies.slice()
        : replies.filter(
            (r) =>
              r.title.toLowerCase().includes(q) ||
              r.trigger.includes(q) ||
              r.category.toLowerCase().includes(q) ||
              r.body.toLowerCase().includes(q)
          );
      paletteState.activeIndex = 0;
      renderPaletteList();
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closePalette();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (paletteState.matches.length > 0) {
          paletteState.activeIndex = (paletteState.activeIndex + 1) % paletteState.matches.length;
          renderPaletteList();
        }
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (paletteState.matches.length > 0) {
          paletteState.activeIndex =
            (paletteState.activeIndex - 1 + paletteState.matches.length) %
            paletteState.matches.length;
          renderPaletteList();
        }
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = paletteState.matches[paletteState.activeIndex];
        if (chosen) applyPaletteSelection(chosen);
      }
    });

    header.appendChild(input);
    modal.append(header, list, footer);
    backdrop.appendChild(modal);
    container.appendChild(backdrop);

    renderPaletteList();
    setTimeout(() => input.focus(), 0);
  }

  function applyPaletteSelection(reply) {
    const { target, savedRange } = paletteState;
    closePalette();

    if (target && isEditable(target)) {
      insertText(target, reply.body, { savedRange, dateFormat: settings.dateFormat });
      return;
    }

    // Fallback for iframe-focused editors when palette is rendered in top frame
    chrome.runtime
      .sendMessage({ type: 'TEXTDROP_RELAY_INSERT', text: reply.body })
      .catch(() => {});
  }

  function handleKeydown(e) {
    if (slashState.open) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        e.stopPropagation();
        slashState.activeIndex = (slashState.activeIndex + 1) % slashState.matches.length;
        renderSlashMenu();
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        e.stopPropagation();
        slashState.activeIndex =
          (slashState.activeIndex - 1 + slashState.matches.length) % slashState.matches.length;
        renderSlashMenu();
        return;
      }
      if (e.key === 'Enter' || e.key === 'Tab') {
        e.preventDefault();
        e.stopPropagation();
        const chosen = slashState.matches[slashState.activeIndex];
        if (chosen) applySlashSelection(chosen);
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeSlashMenu();
        return;
      }
    }

    // Alt+1 .. Alt+9 direct hotkeys
    if (
      settings.numberHotkeysEnabled &&
      isHostAllowed(location.hostname, settings) &&
      e.altKey &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.shiftKey
    ) {
      const digitMatch = e.code && e.code.match(/^Digit([1-9])$/);
      const num = digitMatch ? Number(digitMatch[1]) : Number(e.key);
      if (num >= 1 && num <= 9) {
        const active = document.activeElement;
        if (isEditable(active)) {
          const hotkeys = getOrderedHotkeys(replies);
          const reply = hotkeys[num - 1];
          if (reply) {
            e.preventDefault();
            e.stopPropagation();
            insertText(active, reply.body, { dateFormat: settings.dateFormat });
          }
        }
      }
    }
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (!message || !message.type) return false;

    if (message.type === 'TEXTDROP_OPEN_PALETTE') {
      openPalette();
      sendResponse({ ok: true });
      return false;
    }

    if (message.type === 'TEXTDROP_INSERT_TEXT') {
      if (!isHostAllowed(location.hostname, settings)) {
        sendResponse({ inserted: false });
        return false;
      }
      const active = document.activeElement;
      const inIframe = active && active.tagName === 'IFRAME';
      const target = isEditable(active)
        ? active
        : !inIframe && lastEditable && lastEditable.isConnected && isEditable(lastEditable)
          ? lastEditable
          : null;
      if (target) {
        const ok = insertText(target, message.text, {
          savedRange: !isTextInput(target) ? lastRange : null,
          dateFormat: settings.dateFormat
        });
        sendResponse({ inserted: ok });
      } else if (window === window.top && !inIframe) {
        sendResponse({ inserted: false });
      }
      return false;
    }

    return false;
  });

  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (changes.replies || changes.settings) {
      loadState();
    }
  });

  document.addEventListener('focusin', (e) => {
    saveSelectionIfEditable(e.target);
  }, true);

  document.addEventListener('input', handleInputForSlash, true);
  document.addEventListener('keydown', handleKeydown, true);
  document.addEventListener('mousedown', (e) => {
    if (slashState.open && e.target !== hostEl) {
      closeSlashMenu();
    }
  }, true);

  loadState();
})();
