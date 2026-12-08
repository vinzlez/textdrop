importScripts('../shared/defaults.js', '../shared/storage.js');

chrome.runtime.onInstalled.addListener(() => {
  TextDropStorage.ensureInitialized().catch((err) => {
    console.error('TextDrop init failed:', err);
  });
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'open-quick-search') return;

  try {
    const { settings } = await TextDropStorage.getData();
    if (!settings.quickSearchEnabled) return;

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id) return;

    await chrome.tabs.sendMessage(
      tab.id,
      { type: 'TEXTDROP_OPEN_PALETTE' },
      { frameId: 0 }
    );
  } catch {
    // Ignore restricted pages (e.g., chrome://) where content scripts cannot run
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || !message.type) return false;

  if (message.type === 'TEXTDROP_RELAY_INSERT') {
    const tabId = sender.tab && sender.tab.id;
    if (!tabId) {
      sendResponse({ inserted: false });
      return false;
    }
    chrome.tabs
      .sendMessage(tabId, { type: 'TEXTDROP_INSERT_TEXT', text: message.text })
      .then((res) => sendResponse(res || { inserted: false }))
      .catch(() => sendResponse({ inserted: false }));
    return true;
  }

  return false;
});
