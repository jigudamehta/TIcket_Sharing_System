/**
 * @fileoverview Share/Copy/Download actions for Railway Ticket Manager PWA.
 * Handles WhatsApp sharing, clipboard copy, PDF download, and multi-select mode.
 * @version 1.0.0
 */

const Share = (() => {
  'use strict';

  /** @type {Set<string>} Currently selected Row IDs */
  const _selected = new Set();

  // ── Single Ticket Actions ─────────────────────────────────────────────────

  /**
   * Copies the WhatsApp message for a single ticket to the clipboard.
   * @param {string} rowId
   */
  async function copyMessage(rowId) {
    try {
      App.toast('⏳ Generating message…', 'info');
      const footer = localStorage.getItem('rtm_footer') || 'ticket booked by Jigar - 9898393487';
      const data = await API.getMessage(rowId, footer);
      await navigator.clipboard.writeText(data.message);
      App.toast('✅ Message copied to clipboard!', 'success');
    } catch (e) {
      // Fallback: show in textarea for manual copy
      const footer = localStorage.getItem('rtm_footer') || 'ticket booked by Jigar - 9898393487';
      const data = await API.getMessage(rowId, footer).catch(() => null);
      if (data) showMessageSheet(data.message);
      else App.toast('❌ ' + e.message, 'error');
    }
  }

  /**
   * Opens WhatsApp with the pre-filled message for a single ticket.
   * @param {string} rowId
   */
  async function whatsapp(rowId) {
    try {
      App.toast('⏳ Generating message…', 'info');
      const footer = localStorage.getItem('rtm_footer') || 'ticket booked by Jigar - 9898393487';
      const data = await API.getMessage(rowId, footer);
      const url  = 'https://wa.me/?text=' + encodeURIComponent(data.message);
      window.open(url, '_blank');
    } catch (e) {
      App.toast('❌ ' + e.message, 'error');
    }
  }

  /**
   * Opens a PDF for download/viewing.
   * @param {string} driveLink
   */
  function download(driveLink) {
    window.open(driveLink, '_blank');
  }

  /**
   * Opens the ticket detail bottom sheet.
   * @param {string} rowId
   */
  async function openTicketSheet(rowId) {
    App.openSheet('ticket-detail-sheet');
    document.getElementById('sheet-ticket-body').innerHTML = '<div class="loading-spinner"><div class="spinner"></div></div>';

    try {
      const data = await API.getMessage(rowId);
      renderTicketDetail(rowId, data.message);
    } catch (e) {
      document.getElementById('sheet-ticket-body').innerHTML =
        '<p style="color:var(--color-danger);padding:16px;">❌ ' + e.message + '</p>';
    }
  }

  /**
   * Renders the ticket detail sheet content.
   * @param {string} rowId
   * @param {string} message
   */
  function renderTicketDetail(rowId, message) {
    const body = document.getElementById('sheet-ticket-body');
    body.innerHTML = `
      <div class="message-preview">${escHtml(message)}</div>
      <div class="flex gap-2 mt-4">
        <button class="btn btn-ghost flex-1" onclick="Share.copyMessageText(${JSON.stringify(message)})">
          📋 Copy
        </button>
        <button class="btn btn-whatsapp flex-1" onclick="Share.whatsappText(${JSON.stringify(message)})">
          💬 WhatsApp
        </button>
      </div>`;
  }

  /**
   * Copies a raw message text.
   * @param {string} message
   */
  async function copyMessageText(message) {
    try {
      await navigator.clipboard.writeText(message);
      App.toast('✅ Copied!', 'success');
    } catch (e) {
      showMessageSheet(message);
    }
  }

  /**
   * Opens WhatsApp with a raw message text.
   * @param {string} message
   */
  function whatsappText(message) {
    window.open('https://wa.me/?text=' + encodeURIComponent(message), '_blank');
  }

  /**
   * Shows a fallback textarea for manual copy.
   * @param {string} message
   */
  function showMessageSheet(message) {
    const sheet = document.getElementById('message-fallback-sheet');
    const area  = document.getElementById('message-fallback-text');
    if (sheet && area) {
      area.value = message;
      App.openSheet('message-fallback-sheet');
      area.select();
    }
  }

  // ── Multi-select ──────────────────────────────────────────────────────────

  /**
   * Toggles selection of a ticket card.
   * @param {string} rowId
   * @param {boolean} selected
   */
  function toggleSelect(rowId, selected) {
    if (selected) _selected.add(rowId);
    else          _selected.delete(rowId);
    updateSelectionBanner();
  }

  /**
   * Updates the multi-select banner visibility and count.
   */
  function updateSelectionBanner() {
    const banner = document.getElementById('select-banner');
    const count  = document.getElementById('select-count');
    if (!banner) return;

    // Sync _selected with checked checkboxes
    _selected.clear();
    document.querySelectorAll('.ticket-checkbox:checked').forEach(cb => {
      _selected.add(cb.dataset.rowId);
    });

    if (_selected.size > 0) {
      banner.classList.add('visible');
      if (count) count.textContent = _selected.size + ' selected';
    } else {
      banner.classList.remove('visible');
    }
  }

  /** Clears all selections. */
  function clearSelection() {
    _selected.clear();
    document.querySelectorAll('.ticket-checkbox:checked').forEach(cb => { cb.checked = false; });
    document.querySelectorAll('.ticket-card.selected').forEach(card => card.classList.remove('selected'));
    updateSelectionBanner();
  }

  /**
   * Copies a combined batch message for all selected tickets.
   */
  async function copyBatchMessage() {
    if (_selected.size === 0) return App.toast('No tickets selected', 'info');
    try {
      App.toast('⏳ Generating messages for ' + _selected.size + ' tickets…', 'info');
      const footer = localStorage.getItem('rtm_footer') || 'ticket booked by Jigar - 9898393487';
      const data = await API.getBatchMessage(Array.from(_selected), footer);
      await navigator.clipboard.writeText(data.message);
      App.toast('✅ ' + _selected.size + ' messages copied!', 'success');
      clearSelection();
    } catch (e) {
      App.toast('❌ ' + e.message, 'error');
    }
  }

  /**
   * Opens WhatsApp with combined batch message for all selected tickets.
   */
  async function whatsappBatch() {
    if (_selected.size === 0) return App.toast('No tickets selected', 'info');
    try {
      App.toast('⏳ Generating batch message…', 'info');
      const footer = localStorage.getItem('rtm_footer') || 'ticket booked by Jigar - 9898393487';
      const data = await API.getBatchMessage(Array.from(_selected), footer);
      window.open('https://wa.me/?text=' + encodeURIComponent(data.message), '_blank');
    } catch (e) {
      App.toast('❌ ' + e.message, 'error');
    }
  }

  // ── Helper ────────────────────────────────────────────────────────────────

  function escHtml(str) {
    return String(str || '')
      .replace(/&/g,'&amp;').replace(/</g,'&lt;')
      .replace(/>/g,'&gt;').replace(/"/g,'&quot;')
      .replace(/\n/g,'<br>');
  }

  return {
    copyMessage, whatsapp, download, openTicketSheet,
    copyMessageText, whatsappText, showMessageSheet,
    toggleSelect, updateSelectionBanner, clearSelection,
    copyBatchMessage, whatsappBatch
  };
})();
