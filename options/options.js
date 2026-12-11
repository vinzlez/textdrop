(function () {
  'use strict';

  const { DATE_FORMATS } = globalThis.TextDropDefaults;
  const {
    normalizeTrigger,
    getData,
    saveReplies,
    saveSettings,
    formatDate,
    getOrderedHotkeys,
    validateBackup,
    importBackup,
    applyTheme
  } = globalThis.TextDropStorage;

  const librarySearch = document.getElementById('librarySearch');
  const libraryList = document.getElementById('libraryList');
  const newReplyBtn = document.getElementById('newReplyBtn');

  const toggleSlash = document.getElementById('toggleSlash');
  const toggleQuickSearch = document.getElementById('toggleQuickSearch');
  const toggleNumberHotkeys = document.getElementById('toggleNumberHotkeys');
  const togglePopupPaste = document.getElementById('togglePopupPaste');
  const dateFormatSelect = document.getElementById('dateFormatSelect');
  const themeButtons = document.querySelectorAll('#themeControl .segmented-btn');
  const siteFilterRadios = document.querySelectorAll('input[name="siteFilterMode"]');
  const domainsSection = document.getElementById('domainsSection');
  const domainInput = document.getElementById('domainInput');
  const addDomainBtn = document.getElementById('addDomainBtn');
  const domainList = document.getElementById('domainList');

  const exportBtn = document.getElementById('exportBtn');
  const importFileInput = document.getElementById('importFileInput');

  const replyDialog = document.getElementById('replyDialog');
  const replyForm = document.getElementById('replyForm');
  const dialogTitle = document.getElementById('dialogTitle');
  const fieldTitle = document.getElementById('fieldTitle');
  const fieldTrigger = document.getElementById('fieldTrigger');
  const fieldCategory = document.getElementById('fieldCategory');
  const fieldBody = document.getElementById('fieldBody');
  const fieldPinned = document.getElementById('fieldPinned');
  const formError = document.getElementById('formError');
  const cancelDialogBtn = document.getElementById('cancelDialogBtn');

  const importDialog = document.getElementById('importDialog');
  const importSummary = document.getElementById('importSummary');
  const importCancelBtn = document.getElementById('importCancelBtn');
  const importMergeBtn = document.getElementById('importMergeBtn');
  const importOverwriteBtn = document.getElementById('importOverwriteBtn');

  const snackbarEl = document.getElementById('snackbar');

  let replies = [];
  let settings = {};
  let editingId = null;
  let pendingBackup = null;
  let snackbarTimer = null;

  function showSnackbar(msg) {
    snackbarEl.textContent = msg;
    snackbarEl.classList.add('is-visible');
    clearTimeout(snackbarTimer);
    snackbarTimer = setTimeout(() => snackbarEl.classList.remove('is-visible'), 2500);
  }

  function renderSettings() {
    applyTheme(settings.theme);
    themeButtons.forEach((btn) => {
      const selected = btn.dataset.themeValue === settings.theme;
      btn.classList.toggle('is-selected', selected);
      btn.setAttribute('aria-checked', String(selected));
    });

    toggleSlash.checked = settings.slashCommandsEnabled;
    toggleQuickSearch.checked = settings.quickSearchEnabled;
    toggleNumberHotkeys.checked = settings.numberHotkeysEnabled;
    togglePopupPaste.checked = settings.popupQuickPasteEnabled;

    const now = new Date();
    dateFormatSelect.innerHTML = '';
    DATE_FORMATS.forEach((fmt) => {
      const opt = document.createElement('option');
      opt.value = fmt;
      opt.textContent = `${fmt} (${formatDate(fmt, now)})`;
      dateFormatSelect.appendChild(opt);
    });
    dateFormatSelect.value = settings.dateFormat;

    siteFilterRadios.forEach((r) => {
      r.checked = r.value === settings.siteFilterMode;
    });
    domainsSection.hidden = settings.siteFilterMode !== 'allowed';

    domainList.innerHTML = '';
    settings.allowedDomains.forEach((domain) => {
      const chip = document.createElement('span');
      chip.className = 'domain-chip';
      chip.textContent = domain + ' ';

      const rm = document.createElement('button');
      rm.type = 'button';
      rm.textContent = '×';
      rm.title = `Remove ${domain}`;
      rm.addEventListener('click', async () => {
        settings.allowedDomains = settings.allowedDomains.filter((d) => d !== domain);
        settings = await saveSettings(settings);
        renderSettings();
        showSnackbar('Domain removed');
      });

      chip.appendChild(rm);
      domainList.appendChild(chip);
    });
  }

  function renderLibrary() {
    const q = librarySearch.value.trim().toLowerCase().replace(/^\/+/, '');
    const hotkeyMap = new Map();
    getOrderedHotkeys(replies).forEach((r, idx) => hotkeyMap.set(r.id, idx + 1));

    const filtered = replies.filter((r) => {
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.trigger.includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.body.toLowerCase().includes(q)
      );
    });

    libraryList.innerHTML = '';
    if (filtered.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'muted';
      empty.textContent = 'No replies found.';
      libraryList.appendChild(empty);
      return;
    }

    filtered.forEach((reply) => {
      const fullIdx = replies.findIndex((r) => r.id === reply.id);
      const item = document.createElement('div');
      item.className = 'reply-item';

      const top = document.createElement('div');
      top.className = 'reply-item-top';

      const meta = document.createElement('div');
      meta.className = 'reply-item-meta';

      const title = document.createElement('span');
      title.className = 'reply-item-title';
      title.textContent = reply.title;

      const trig = document.createElement('span');
      trig.className = 'badge badge-trigger';
      trig.textContent = '/' + reply.trigger;

      const cat = document.createElement('span');
      cat.className = 'badge badge-cat';
      cat.textContent = reply.category;

      meta.append(title, trig, cat);

      const hk = hotkeyMap.get(reply.id);
      if (hk) {
        const hkBadge = document.createElement('span');
        hkBadge.className = 'badge badge-hotkey';
        hkBadge.textContent = `Alt+${hk}`;
        meta.appendChild(hkBadge);
      }

      const actions = document.createElement('div');
      actions.className = 'reply-item-actions';

      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.className = 'btn-icon';
      pinBtn.title = reply.pinned ? 'Unpin' : 'Pin for Alt+1..9';
      pinBtn.textContent = reply.pinned ? '★' : '☆';
      pinBtn.addEventListener('click', () => togglePin(reply.id));

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'btn-icon';
      upBtn.title = 'Move up';
      upBtn.textContent = '↑';
      upBtn.disabled = fullIdx <= 0;
      upBtn.addEventListener('click', () => moveReply(fullIdx, -1));

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'btn-icon';
      downBtn.title = 'Move down';
      downBtn.textContent = '↓';
      downBtn.disabled = fullIdx >= replies.length - 1;
      downBtn.addEventListener('click', () => moveReply(fullIdx, 1));

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn-icon';
      editBtn.title = 'Edit';
      editBtn.textContent = '✎';
      editBtn.addEventListener('click', () => openReplyDialog(reply));

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-icon danger';
      delBtn.title = 'Delete';
      delBtn.textContent = '🗑';
      delBtn.addEventListener('click', () => deleteReply(reply.id));

      actions.append(pinBtn, upBtn, downBtn, editBtn, delBtn);
      top.append(meta, actions);

      const body = document.createElement('p');
      body.className = 'reply-item-body';
      body.textContent = reply.body;

      item.append(top, body);
      libraryList.appendChild(item);
    });
  }

  async function togglePin(id) {
    replies = replies.map((r) => (r.id === id ? { ...r, pinned: !r.pinned } : r));
    replies = await saveReplies(replies);
    renderLibrary();
  }

  async function moveReply(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= replies.length) return;
    const copy = replies.slice();
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    replies = await saveReplies(copy);
    renderLibrary();
  }

  async function deleteReply(id) {
    replies = replies.filter((r) => r.id !== id);
    replies = await saveReplies(replies);
    renderLibrary();
    showSnackbar('Reply deleted');
  }

  function openReplyDialog(reply = null) {
    editingId = reply ? reply.id : null;
    dialogTitle.textContent = reply ? 'Edit Reply' : 'New Reply';
    fieldTitle.value = reply ? reply.title : '';
    fieldTrigger.value = reply ? reply.trigger : '';
    fieldCategory.value = reply ? reply.category : 'General';
    fieldBody.value = reply ? reply.body : '';
    fieldPinned.checked = reply ? reply.pinned : false;
    formError.hidden = true;
    replyDialog.showModal();
    fieldTitle.focus();
  }

  replyForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const title = fieldTitle.value.trim();
    const trigger = normalizeTrigger(fieldTrigger.value);
    const category = fieldCategory.value.trim() || 'General';
    const body = fieldBody.value;
    const pinned = fieldPinned.checked;

    if (!title || !trigger || !body) {
      formError.textContent = 'Title, slash trigger, and body are required.';
      formError.hidden = false;
      return;
    }

    const duplicate = replies.find((r) => r.trigger === trigger && r.id !== editingId);
    if (duplicate) {
      formError.textContent = `Slash trigger "/${trigger}" is already used by "${duplicate.title}".`;
      formError.hidden = false;
      return;
    }

    if (editingId) {
      replies = replies.map((r) =>
        r.id === editingId ? { ...r, title, trigger, category, body, pinned } : r
      );
    } else {
      replies = [
        ...replies,
        {
          id: `reply-${Date.now()}`,
          title,
          trigger,
          category,
          body,
          pinned
        }
      ];
    }

    replies = await saveReplies(replies);
    replyDialog.close();
    renderLibrary();
    showSnackbar(editingId ? 'Reply updated' : 'Reply created');
  });

  cancelDialogBtn.addEventListener('click', () => replyDialog.close());
  newReplyBtn.addEventListener('click', () => openReplyDialog());
  librarySearch.addEventListener('input', renderLibrary);

  async function updateToggle(key, value) {
    settings = await saveSettings({ ...settings, [key]: value });
    showSnackbar('Settings saved');
  }

  toggleSlash.addEventListener('change', () => updateToggle('slashCommandsEnabled', toggleSlash.checked));
  toggleQuickSearch.addEventListener('change', () => updateToggle('quickSearchEnabled', toggleQuickSearch.checked));
  toggleNumberHotkeys.addEventListener('change', () => updateToggle('numberHotkeysEnabled', toggleNumberHotkeys.checked));
  togglePopupPaste.addEventListener('change', () => updateToggle('popupQuickPasteEnabled', togglePopupPaste.checked));
  dateFormatSelect.addEventListener('change', () => updateToggle('dateFormat', dateFormatSelect.value));

  themeButtons.forEach((btn) => {
    btn.addEventListener('click', async () => {
      const nextTheme = btn.dataset.themeValue;
      if (!nextTheme || nextTheme === settings.theme) return;
      settings = await saveSettings({ ...settings, theme: nextTheme });
      renderSettings();
      showSnackbar('Theme updated');
    });
  });

  siteFilterRadios.forEach((radio) => {
    radio.addEventListener('change', async () => {
      if (!radio.checked) return;
      settings = await saveSettings({ ...settings, siteFilterMode: radio.value });
      renderSettings();
      showSnackbar('Site filter updated');
    });
  });

  async function addDomain() {
    const clean = domainInput.value
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .split('/')[0];
    if (!clean) return;
    if (!settings.allowedDomains.includes(clean)) {
      settings = await saveSettings({
        ...settings,
        allowedDomains: [...settings.allowedDomains, clean]
      });
      renderSettings();
      showSnackbar(`Added ${clean}`);
    }
    domainInput.value = '';
  }

  addDomainBtn.addEventListener('click', addDomain);
  domainInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addDomain();
    }
  });

  exportBtn.addEventListener('click', async () => {
    const data = await getData();
    const payload = {
      version: 1,
      exportedAt: new Date().toISOString(),
      replies: data.replies,
      settings: data.settings
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const datePart = new Date().toISOString().slice(0, 10);
    const a = document.createElement('a');
    a.href = url;
    a.download = `textdrop-backup-${datePart}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showSnackbar('Backup exported');
  });

  importFileInput.addEventListener('change', async () => {
    const file = importFileInput.files && importFileInput.files[0];
    importFileInput.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const validated = validateBackup(parsed);
      pendingBackup = parsed;
      importSummary.textContent = `Found ${validated.replies.length} replies in "${file.name}". Choose Merge to add new replies and update matching triggers, or Overwrite All to replace your current library and settings.`;
      importDialog.showModal();
    } catch (err) {
      showSnackbar(err.message || 'Invalid JSON backup file');
    }
  });

  importCancelBtn.addEventListener('click', () => {
    pendingBackup = null;
    importDialog.close();
  });

  async function applyImport(mode) {
    if (!pendingBackup) return;
    try {
      const next = await importBackup(pendingBackup, mode);
      replies = next.replies;
      settings = next.settings;
      pendingBackup = null;
      importDialog.close();
      renderSettings();
      renderLibrary();
      showSnackbar(mode === 'overwrite' ? 'Backup restored (overwritten)' : 'Backup merged');
    } catch (err) {
      showSnackbar(err.message || 'Import failed');
    }
  }

  importMergeBtn.addEventListener('click', () => applyImport('merge'));
  importOverwriteBtn.addEventListener('click', () => applyImport('overwrite'));

  async function init() {
    const data = await getData();
    replies = data.replies;
    settings = data.settings;
    renderSettings();
    renderLibrary();
  }

  init();
})();
