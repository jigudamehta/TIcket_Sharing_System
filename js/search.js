/**
 * @fileoverview Search, filter, and ticket rendering for Railway Ticket Manager PWA.
 * @version 1.0.0
 */

const Search = (() => {
  'use strict';

  let _allTickets   = [];
  let _filtered     = [];
  let _searchTimer  = null;
  const DEBOUNCE_MS = 320;

  // ── State ──────────────────────────────────────────────────────────────────

  function getFilters() {
    return {
      query:       document.getElementById('search-input')?.value.trim() || '',
      dateFrom:    document.getElementById('filter-date-from')?.value || '',
      dateTo:      document.getElementById('filter-date-to')?.value || '',
      passenger:   document.getElementById('filter-passenger')?.value.trim() || '',
      pnr:         document.getElementById('filter-pnr')?.value.trim() || '',
      train:       document.getElementById('filter-train')?.value.trim() || '',
      from:        document.getElementById('filter-from')?.value.trim() || '',
      to:          document.getElementById('filter-to')?.value.trim() || '',
      ticketClass: document.getElementById('filter-class')?.value || '',
      coach:       document.getElementById('filter-coach')?.value.trim() || ''
    };
  }

  // ── Load ───────────────────────────────────────────────────────────────────

  /**
   * Loads tickets from API and renders them.
   * @param {Object} [params] - Optional filter params (if pre-filtered server-side).
   */
  async function load(params) {
    showLoading(true);
    try {
      const result = await API.search(params || getFilters());
      _allTickets = result.tickets || [];
      _filtered   = _allTickets;
      render();
      updateCount(result.filtered, result.total);
    } catch (e) {
      showError(e.message);
    } finally {
      showLoading(false);
    }
  }

  // ── Debounced search ───────────────────────────────────────────────────────

  function onSearchInput() {
    clearTimeout(_searchTimer);
    _searchTimer = setTimeout(() => load(), DEBOUNCE_MS);
  }

  function onFilterChange() {
    clearTimeout(_searchTimer);
    _searchTimer = setTimeout(() => load(), DEBOUNCE_MS);
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  /**
   * Renders the filtered ticket list.
   */
  function render() {
    const container = document.getElementById('ticket-list');
    if (!container) return;

    if (_filtered.length === 0) {
      container.innerHTML = emptyStateHTML();
      return;
    }

    container.innerHTML = _filtered.map(ticketCardHTML).join('');

    // Attach card click handlers
    container.querySelectorAll('.ticket-card').forEach(card => {
      card.addEventListener('click', (e) => {
        if (e.target.closest('.ticket-actions')) return; // let action buttons handle
        const rowId = card.dataset.rowId;
        Share.openTicketSheet(rowId);
      });
    });

    // Attach checkbox for multi-select
    container.querySelectorAll('.ticket-checkbox').forEach(cb => {
      cb.addEventListener('change', (e) => {
        e.stopPropagation();
        const card = e.target.closest('.ticket-card');
        card.classList.toggle('selected', e.target.checked);
        Share.updateSelectionBanner();
      });
    });
  }

  /**
   * Generates the HTML for a single ticket card.
   * @param {Object} t - Ticket object.
   * @returns {string}
   */
  function ticketCardHTML(t) {
    const passengers = t.passengers ? t.passengers.split('\n') : [];
    const paxCount   = passengers.length;
    const firstPax   = passengers[0] ? passengers[0].replace(/^\d+\.\s*/, '') : '';
    const statusClass = getStatusClass(t.bookingStatus);

    return `
      <div class="ticket-card fade-in" data-row-id="${esc(t.rowId)}" data-file-id="${esc(t.fileId)}">
        <label class="ticket-checkbox-wrap" style="position:absolute;top:12px;right:12px;cursor:pointer;">
          <input type="checkbox" class="ticket-checkbox" data-row-id="${esc(t.rowId)}"
            style="width:18px;height:18px;accent-color:var(--color-primary);">
        </label>

        <div class="ticket-header" style="padding-right:28px;">
          <span class="ticket-pnr">PNR: ${esc(t.pnr || '—')}</span>
          ${t.ticketClass ? `<span class="ticket-class-badge">${esc(t.ticketClass)}</span>` : ''}
        </div>

        <div class="ticket-route">
          <div class="ticket-station">
            <span class="code">${esc(t.fromCode || t.from || '—')}</span>
            <span class="name">${esc(t.from || '')}</span>
          </div>
          <div class="ticket-route-arrow">
            <span class="train-name">${esc((t.trainNumber ? t.trainNumber + ' ' : '') + (t.trainName || ''))}</span>
            <span class="arrow">→</span>
          </div>
          <div class="ticket-station" style="text-align:right;">
            <span class="code">${esc(t.toCode || t.to || '—')}</span>
            <span class="name">${esc(t.to || '')}</span>
          </div>
        </div>

        <div class="ticket-meta">
          ${t.boardingDate ? `<span><span class="icon">📅</span>${esc(t.boardingDate)}</span>` : ''}
          ${t.boardingTime ? `<span><span class="icon">🕐</span>${esc(t.boardingTime)}</span>` : ''}
          ${t.coach        ? `<span><span class="icon">🚃</span>${esc(t.coach)}</span>` : ''}
          ${t.bookingStatus? `<span class="status-badge ${statusClass}">${esc(t.bookingStatus)}</span>` : ''}
          ${paxCount > 0   ? `<span><span class="icon">👥</span>${paxCount} pax</span>` : ''}
        </div>

        ${firstPax ? `<div class="ticket-passengers" style="font-size:12px;color:var(--color-text-3);">
          👤 ${esc(firstPax)}${paxCount > 1 ? ` +${paxCount - 1} more` : ''}
        </div>` : ''}

        <div class="ticket-actions">
          <button class="btn btn-ghost btn-sm" onclick="Share.copyMessage('${esc(t.rowId)}')" title="Copy message">
            📋 Copy
          </button>
          <button class="btn btn-whatsapp btn-sm" onclick="Share.whatsapp('${esc(t.rowId)}')" title="Share on WhatsApp">
            💬 WhatsApp
          </button>
          ${t.driveLink ? `
          <button class="btn btn-ghost btn-sm" onclick="Share.download('${esc(t.driveLink)}')" title="Download PDF">
            ⬇️ PDF
          </button>` : ''}
        </div>
      </div>`;
  }

  function emptyStateHTML() {
    return `<div class="empty-state">
      <span class="icon">🎫</span>
      <h3>No tickets found</h3>
      <p>Try adjusting your search or filters, or scan your Drive folder to import tickets.</p>
    </div>`;
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  function updateCount(filtered, total) {
    const el = document.getElementById('ticket-count');
    if (el) el.textContent = filtered + ' of ' + total + ' tickets';
  }

  function showLoading(show) {
    const el = document.getElementById('loading');
    if (el) el.classList.toggle('hidden', !show);
    const list = document.getElementById('ticket-list');
    if (list) list.classList.toggle('hidden', show);
  }

  function showError(msg) {
    App.toast('⚠️ ' + msg, 'error');
  }

  function getStatusClass(status) {
    if (!status) return '';
    const s = status.toUpperCase();
    if (s.startsWith('CNF'))  return 'status-cnf';
    if (s.startsWith('WL'))   return 'status-wl';
    if (s.startsWith('RAC'))  return 'status-rac';
    if (s.startsWith('CAN'))  return 'status-fail';
    return '';
  }

  /** Simple HTML escape to prevent XSS. */
  function esc(str) {
    return String(str || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  return { load, onSearchInput, onFilterChange, ticketCardHTML, render };
})();
