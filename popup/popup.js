(function () {
  'use strict';

  const { getData, formatDate, applyTheme } = globalThis.TextDropStorage;

  const searchInput = document.getElementById('searchInput');
  const categoryChips = document.getElementById('categoryChips');
  const replyList = document.getElementById('replyList');
  const openOptionsBtn = document.getElementById('openOptionsBtn');
  const snackbarEl = document.getElementById('snackbar');

  let replies = [];
  let settings = {};
  let selectedCategory = 'All';
  let snackbarTimer = null;

  function showSnackbar(message) {
    snackbarEl.textContent = message;
    snackbarEl.classList.add('is-visible');
    clearTimeout(snackbarTimer);
    snackbarTimer = setTimeout(() => {
      snackbarEl.classList.remove('is-visible');
    }, 2200);
  }

  function resolveForClipboard(rawText) {
    const dateStr = formatDate(settings.dateFormat);
    return String(rawText || '')
      .replace(/\{\{date\}\}/g, dateStr)
      .replace(/\{\{cursor\}\}/g, '');
  }

  function renderChips() {
    const categories = ['All', ...new Set(replies.map((r) => r.category).filter(Boolean))];
    if (!categories.includes(selectedCategory)) selectedCategory = 'All';

    categoryChips.innerHTML = '';
    categories.forEach((cat) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (cat === selectedCategory ? ' is-selected' : '');
      btn.textContent = cat;
      btn.addEventListener('click', () => {
        selectedCategory = cat;
        renderChips();
        renderList();
      });
      categoryChips.appendChild(btn);
    });
  }

  function renderList() {
    const q = searchInput.value.trim().toLowerCase().replace(/^\/+/, '');
    const filtered = replies.filter((r) => {
      const catOk = selectedCategory === 'All' || r.category === selectedCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.trigger.includes(q) ||
        r.body.toLowerCase().includes(q)
      );
    });

    replyList.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = 'No replies match your filter.';
      replyList.appendChild(empty);
      return;
    }

    filtered.forEach((reply) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'reply-card';

      const top = document.createElement('div');
      top.className = 'reply-top';

      const title = document.createElement('span');
      title.className = 'reply-title';
      title.textContent = reply.title;

      const badges = document.createElement('div');
      badges.className = 'reply-badges';

      if (reply.pinned) {
        const pin = document.createElement('span');
        pin.className = 'pin-dot';
        pin.title = 'Pinned for Alt+1..9';
        pin.textContent = '★';
        badges.appendChild(pin);
      }

      const pill = document.createElement('span');
      pill.className = 'trigger-pill';
      pill.textContent = '/' + reply.trigger;
      badges.appendChild(pill);

      top.append(title, badges);

      const preview = document.createElement('div');
      preview.className = 'reply-preview';
      preview.textContent = reply.body.replace(/\s+/g, ' ').trim();

      card.append(top, preview);
      card.addEventListener('click', () => handleReplyClick(reply));
      replyList.appendChild(card);
    });
  }

  async function handleReplyClick(reply) {
    let inserted = false;

    if (settings.popupQuickPasteEnabled) {
      try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (tab && tab.id) {
          const res = await chrome.tabs.sendMessage(tab.id, {
            type: 'TEXTDROP_INSERT_TEXT',
            text: reply.body
          });
          inserted = Boolean(res && res.inserted);
        }
      } catch {
        inserted = false;
      }
    }

    if (inserted) {
      window.close();
      return;
    }

    try {
      await navigator.clipboard.writeText(resolveForClipboard(reply.body));
      showSnackbar(
        settings.popupQuickPasteEnabled
          ? 'Copied to clipboard \u2014 press Ctrl+V to paste'
          : `Copied "${reply.title}" to clipboard`
      );
    } catch {
      showSnackbar('Could not paste or copy reply');
    }
  }

  openOptionsBtn.addEventListener('click', () => {
    chrome.runtime.openOptionsPage();
  });

  searchInput.addEventListener('input', renderList);

  async function init() {
    const data = await getData();
    replies = data.replies;
    settings = data.settings;
    applyTheme(settings.theme);
    renderChips();
    renderList();
  }

  init();
})();
