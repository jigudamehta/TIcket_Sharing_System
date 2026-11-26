/**
 * @fileoverview Main app bootstrap and navigation for Railway Ticket Manager PWA.
 * Manages tab switching, toast notifications, bottom sheet, and admin actions.
 * @version 1.0.0
 */

const App = (() => {
  'use strict';

  let _currentTab = 'tickets';

  // ── Init ───────────────────────────────────────────────────────────────────

  /**
   * Bootstraps the app. Called on DOMContentLoaded.
   * @param {string} webAppUrl - The Apps Script deployed URL.
   */
  async function init(webAppUrl) {
    API.init(webAppUrl);
    Auth.requireLogin();

    // Set user display
    const userEl = document.getElementById('user-email');
    if (userEl) userEl.textContent = Auth.getEmail();

    // Initial data load
    await loadTab('tickets');

    // Bind events
    bindNav();
    bindSearch();
    bindFilters();
    bindAdminActions();
    bindSheets();
  }

  // ── Navigation ─────────────────────────────────────────────────────────────

  function bindNav() {
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.addEventListener('click', () => loadTab(btn.dataset.tab));
    });
  }

  /**
   * Switches the active tab/view.
   * @param {string} tab - 'tickets' | 'search' | 'dashboard' | 'admin'
   */
  async function loadTab(tab) {
    _currentTab = tab;

    // Update nav active state
    document.querySelectorAll('.nav-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    // Show/hide sections
    document.querySelectorAll('.tab-section').forEach(section => {
      section.classList.toggle('hidden', section.dataset.tab !== tab);
    });

    // Load data for the tab
    switch (tab) {
      case 'tickets':
        await Search.load({});
        break;
      case 'search':
        // search UI is ready; user triggers it
        break;
      case 'dashboard':
        await loadDashboard();
        break;
      case 'admin':
        // admin UI is static
        break;
    }
  }

  // ── Search Binding ─────────────────────────────────────────────────────────

  function bindSearch() {
    const input = document.getElementById('search-input');
    if (input) {
      input.addEventListener('input', Search.onSearchInput);
    }
    const clearBtn = document.getElementById('search-clear');
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        if (input) input.value = '';
        Search.load({});
      });
    }
    const filterToggle = document.getElementById('filter-toggle');
    if (filterToggle) {
      filterToggle.addEventListener('click', () => {
        document.getElementById('filter-panel')?.classList.toggle('open');
      });
    }
    const filterApply = document.getElementById('filter-apply');
    if (filterApply) filterApply.addEventListener('click', () => Search.load());
    const filterClear = document.getElementById('filter-clear');
    if (filterClear) {
      filterClear.addEventListener('click', () => {
        ['filter-date-from','filter-date-to','filter-passenger','filter-pnr',
         'filter-train','filter-from','filter-to','filter-class','filter-coach']
          .forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
        Search.load();
      });
    }
  }

  function bindFilters() {
    ['filter-class', 'filter-coach'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.addEventListener('change', Search.onFilterChange);
    });
  }

  // ── Dashboard ──────────────────────────────────────────────────────────────

  async function loadDashboard() {
    const container = document.getElementById('dashboard-content');
    if (!container) return;
    container.innerHTML = '<div class="loading-spinner"><div class="spinner"></div></div>';

    try {
      const data = await API.dashboard();
      renderDashboard(data);
    } catch (e) {
      container.innerHTML = '<p style="color:var(--color-danger);padding:16px;">❌ ' + e.message + '</p>';
    }
  }

  function renderDashboard(data) {
    const s = data.stats || {};
    const html = `
      <div class="stats-grid">
        <div class="stat-card"><div class="stat-icon">🎫</div><div class="stat-value">${s.total||0}</div><div class="stat-label">Total</div></div>
        <div class="stat-card"><div class="stat-icon">📅</div><div class="stat-value">${s.today||0}</div><div class="stat-label">Today</div></div>
        <div class="stat-card"><div class="stat-icon">🔜</div><div class="stat-value">${s.upcoming||0}</div><div class="stat-label">Upcoming</div></div>
        <div class="stat-card"><div class="stat-icon">📁</div><div class="stat-value">${s.past||0}</div><div class="stat-label">Past</div></div>
      </div>

      <div class="status-row">
        <span class="status-dot ${data.folderOk ? 'green' : 'red'}"></span>
        <span class="status-label">Drive Folder</span>
        <span class="status-value">${data.folderName || 'Not set'}</span>
      </div>
      <div class="status-row">
        <span class="status-dot ${data.sharing === 'ON' ? 'green' : 'orange'}"></span>
        <span class="status-label">Public Sharing</span>
        <span class="status-value">${data.sharing === 'ON' ? '🌐 Public' : '🔒 Private'}</span>
      </div>
      <div class="status-row">
        <span class="status-dot green"></span>
        <span class="status-label">Last Scan</span>
        <span class="status-value">${data.lastScan ? new Date(data.lastScan).toLocaleString() : 'Never'}</span>
      </div>

      <div class="section-header mt-4">
        <span class="section-title">📋 Recent Activity</span>
      </div>
      <div class="activity-feed">
        ${(data.recentActivity || []).slice(0,5).map(a => `
          <div class="activity-item">
            <span class="activity-icon">${activityIcon(a.result)}</span>
            <div class="activity-body">
              <div class="activity-fn">${esc(a.fn)}</div>
              <div class="activity-detail">${esc(a.details || a.file || '')}</div>
            </div>
            <span class="activity-time">${esc(a.time)}</span>
          </div>`).join('')}
        ${(data.recentActivity||[]).length === 0 ? '<p class="text-muted text-sm" style="padding:16px;">No activity yet.</p>' : ''}
      </div>`;

    const container = document.getElementById('dashboard-content');
    if (container) container.innerHTML = html;
  }

  function activityIcon(result) {
    if (!result) return '📝';
    if (result.includes('SUCCESS') || result.includes('COMPLETE')) return '✅';
    if (result.includes('ERROR') || result.includes('FAIL'))  return '❌';
    if (result.includes('SKIP'))   return '⏭️';
    if (result.includes('START'))  return '▶️';
    return '📝';
  }

  // ── Admin Actions ──────────────────────────────────────────────────────────

  function bindAdminActions() {
    bindAction('btn-scan',      scanNow);
    bindAction('btn-sharing',   toggleSharing);
    bindAction('btn-repair',    repairDb);
    bindAction('btn-validate',  validateAll);
    bindAction('btn-backup',    doBackup);
    bindAction('btn-duplicates',showDuplicates);
    bindAction('btn-logout',    Auth.logout);
  }

  function bindAction(id, fn) {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
  }

  async function scanNow() {
    const btn = document.getElementById('btn-scan');
    if (btn) { btn.disabled = true; btn.textContent = '🔄 Scanning…'; }
    toast('⏳ Scanning Drive folder…', 'info');
    try {
      const r = await API.scan();
      toast(`✅ Done! Added: ${r.added} | Skipped: ${r.skipped} | Failed: ${r.failed}`, 'success');
      if (_currentTab === 'tickets') Search.load();
    } catch (e) {
      toast('❌ Scan failed: ' + e.message, 'error');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '🔄 Scan Now'; }
    }
  }

  async function toggleSharing() {
    toast('⏳ Toggling sharing…', 'info');
    try {
      const r = await API.toggleSharing();
      toast(`${r.action === 'PUBLIC' ? '🌐 Sharing enabled' : '🔒 Sharing disabled'} — ${r.changed} files updated`, 'success');
    } catch (e) {
      toast('❌ ' + e.message, 'error');
    }
  }

  async function repairDb() {
    toast('⏳ Repairing database…', 'info');
    try {
      const r = await API.repair();
      toast(`✅ Repaired: ${r.repaired} rows | Removed: ${r.removed}`, 'success');
    } catch (e) {
      toast('❌ ' + e.message, 'error');
    }
  }

  async function validateAll() {
    toast('⏳ Validating…', 'info');
    try {
      const r = await API.validateSettings();
      if (r.valid) toast('✅ Settings valid!', 'success');
      else toast('⚠️ Settings errors found — check console', 'error');
    } catch (e) {
      toast('❌ ' + e.message, 'error');
    }
  }

  async function doBackup() {
    toast('⏳ Backing up settings…', 'info');
    try {
      const r = await API.backup();
      toast('✅ Backup saved to Drive: ' + (r.fileName || ''), 'success');
    } catch (e) {
      toast('❌ ' + e.message, 'error');
    }
  }

  async function showDuplicates() {
    toast('🔍 Checking for duplicates…', 'info');
    try {
      const dups = await API.findDuplicates();
      if (dups.length === 0) toast('✅ No duplicates found!', 'success');
      else toast(`⚠️ Found ${dups.length} duplicate PNR(s)`, 'error');
    } catch (e) {
      toast('❌ ' + e.message, 'error');
    }
  }

  // ── Bottom Sheets ──────────────────────────────────────────────────────────

  function bindSheets() {
    document.querySelectorAll('.sheet-overlay').forEach(overlay => {
      overlay.addEventListener('click', closeAllSheets);
    });
    document.querySelectorAll('.sheet-close').forEach(btn => {
      btn.addEventListener('click', closeAllSheets);
    });
  }

  function openSheet(id) {
    document.querySelectorAll('.sheet-overlay, .bottom-sheet').forEach(el => {
      el.classList.remove('open');
    });
    const sheet = document.getElementById(id);
    const overlay = document.querySelector('.sheet-overlay');
    if (sheet)   sheet.classList.add('open');
    if (overlay) overlay.classList.add('open');
  }

  function closeAllSheets() {
    document.querySelectorAll('.sheet-overlay, .bottom-sheet').forEach(el => {
      el.classList.remove('open');
    });
  }

  // ── Toast ──────────────────────────────────────────────────────────────────

  /**
   * Shows a toast notification.
   * @param {string} msg
   * @param {'success'|'error'|'info'} [type='info']
   * @param {number} [duration=3000]
   */
  function toast(msg, type, duration) {
    type = type || 'info';
    duration = duration || 3000;
    const container = document.getElementById('toast-container');
    if (!container) { console.log('[Toast]', msg); return; }

    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    container.appendChild(el);

    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(8px)';
      el.style.transition = 'all 0.3s';
      setTimeout(() => el.remove(), 300);
    }, duration);
  }

  // ── Helpers ────────────────────────────────────────────────────────────────

  function esc(str) {
    return String(str||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }

  return { init, toast, openSheet, closeAllSheets, loadTab };
})();
