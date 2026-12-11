(function (global) {
  'use strict';

  const DATE_FORMATS = ['MM/DD/YYYY', 'DD.MM.YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD'];
  const THEME_MODES = ['system', 'light', 'dark'];

  const DEFAULT_SETTINGS = {
    slashCommandsEnabled: true,
    quickSearchEnabled: true,
    numberHotkeysEnabled: true,
    popupQuickPasteEnabled: true,
    dateFormat: 'MM/DD/YYYY',
    theme: 'system',
    siteFilterMode: 'all', // 'all' | 'allowed'
    allowedDomains: []
  };

  const DEFAULT_REPLIES = [
    {
      id: 'starter-thanks',
      title: 'Thanks & Follow-up',
      trigger: 'thanks',
      category: 'General',
      body: 'Thanks for reaching out! I have received your message and will follow up with an update shortly.\n\n{{cursor}}',
      pinned: true
    },
    {
      id: 'starter-intro',
      title: 'Quick Intro',
      trigger: 'intro',
      category: 'General',
      body: 'Hi {{cursor}},\n\nHope you are doing well! Reaching out on {{date}} regarding ',
      pinned: true
    },
    {
      id: 'starter-vpn',
      title: 'VPN Troubleshooting',
      trigger: 'vpn',
      category: 'Support',
      body: 'Please try disconnecting from the VPN, clearing your DNS cache, and reconnecting. Let me know if the issue persists after these steps.',
      pinned: true
    },
    {
      id: 'starter-meet',
      title: 'Schedule a Call',
      trigger: 'meet',
      category: 'General',
      body: 'Are you available for a quick 15-minute call later this week? Feel free to share a couple of times that work best for you.',
      pinned: false
    },
    {
      id: 'starter-closing',
      title: 'Warm Closing',
      trigger: 'closing',
      category: 'Closing',
      body: 'Best regards,\n{{cursor}}',
      pinned: true
    }
  ];

  global.TextDropDefaults = {
    DATE_FORMATS,
    THEME_MODES,
    DEFAULT_SETTINGS,
    DEFAULT_REPLIES
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
