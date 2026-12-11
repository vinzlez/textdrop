(function (global) {
  'use strict';

  const NON_TEXT_INPUT_TYPES = new Set([
    'button',
    'checkbox',
    'color',
    'date',
    'datetime-local',
    'file',
    'hidden',
    'image',
    'month',
    'number',
    'radio',
    'range',
    'reset',
    'submit',
    'time',
    'week'
  ]);

  function isTextInput(el) {
    if (!el || el.nodeType !== Node.ELEMENT_NODE) return false;
    if (el.tagName === 'TEXTAREA') return !el.readOnly && !el.disabled;
    if (el.tagName === 'INPUT') {
      const type = (el.type || 'text').toLowerCase();
      return !NON_TEXT_INPUT_TYPES.has(type) && !el.readOnly && !el.disabled;
    }
    return false;
  }

  function isEditable(el) {
    return isTextInput(el) || Boolean(el && el.isContentEditable);
  }

  function resolvePlaceholders(rawText, dateFormat) {
    const dateStr = global.TextDropStorage
      ? global.TextDropStorage.formatDate(dateFormat)
      : new Date().toLocaleDateString();
    let text = String(rawText || '').replace(/\{\{date\}\}/g, dateStr);
    const cursorToken = '{{cursor}}';
    const firstIdx = text.indexOf(cursorToken);
    let cursorOffset = null;
    if (firstIdx !== -1) {
      cursorOffset = firstIdx;
      text = text.split(cursorToken).join('');
    }
    return { text, cursorOffset };
  }

  function setNativeValue(el, value) {
    const proto =
      el.tagName === 'TEXTAREA'
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && typeof descriptor.set === 'function') {
      descriptor.set.call(el, value);
    } else {
      el.value = value;
    }
  }

  function insertIntoInput(el, rawText, slashLen = 0, dateFormat = undefined) {
    const { text, cursorOffset } = resolvePlaceholders(rawText, dateFormat);
    el.focus();

    const beforeValue = el.value || '';
    const selEnd = typeof el.selectionEnd === 'number' ? el.selectionEnd : beforeValue.length;
    const selStart = typeof el.selectionStart === 'number' ? el.selectionStart : selEnd;
    const replaceStart = Math.max(0, selStart - slashLen);

    const nextValue = beforeValue.slice(0, replaceStart) + text + beforeValue.slice(selEnd);
    setNativeValue(el, nextValue);
    el.dispatchEvent(new Event('input', { bubbles: true }));

    if (nextValue !== beforeValue && (el.value || '') === beforeValue) {
      return false;
    }

    const nextCursor =
      cursorOffset !== null ? replaceStart + cursorOffset : replaceStart + text.length;
    if (typeof el.setSelectionRange === 'function') {
      el.setSelectionRange(nextCursor, nextCursor);
    }
    return true;
  }

  function insertIntoContentEditable(el, rawText, savedRange = null, slashLen = 0, dateFormat = undefined) {
    const { text, cursorOffset } = resolvePlaceholders(rawText, dateFormat);
    el.focus();

    const sel = window.getSelection();
    if (!sel) return false;

    if (savedRange) {
      sel.removeAllRanges();
      sel.addRange(savedRange);
    } else if (sel.rangeCount === 0) {
      const range = document.createRange();
      range.selectNodeContents(el);
      range.collapse(false);
      sel.addRange(range);
    }

    if (slashLen > 0 && typeof sel.modify === 'function') {
      sel.collapseToEnd();
      for (let i = 0; i < slashLen; i++) {
        sel.modify('extend', 'backward', 'character');
      }
    }

    const beforeText = el.textContent || '';
    const execOk = document.execCommand('insertText', false, text);
    const afterText = el.textContent || '';

    if (
      (!execOk && afterText === beforeText) ||
      (slashLen === 0 && text.length > 0 && afterText === beforeText)
    ) {
      return false;
    }

    if (cursorOffset !== null && cursorOffset < text.length && typeof sel.modify === 'function') {
      const stepsBack = text.length - cursorOffset;
      for (let i = 0; i < stepsBack; i++) {
        sel.modify('move', 'backward', 'character');
      }
    }

    return true;
  }

  function insertText(targetEl, rawText, options = {}) {
    const { slashLen = 0, savedRange = null, dateFormat } = options;
    if (!isEditable(targetEl)) return false;

    if (isTextInput(targetEl)) {
      return insertIntoInput(targetEl, rawText, slashLen, dateFormat);
    }
    return insertIntoContentEditable(targetEl, rawText, savedRange, slashLen, dateFormat);
  }

  global.TextDropInjector = {
    isTextInput,
    isEditable,
    resolvePlaceholders,
    insertText
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
