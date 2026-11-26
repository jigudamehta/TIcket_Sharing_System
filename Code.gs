/**
 * @fileoverview Main entry point for Railway Ticket Manager Google Apps Script Web App.
 *
 * Handles:
 *  - onOpen() — installs the custom menu in Google Sheets
 *  - doGet()  — serves the PWA frontend (index.html / login.html)
 *  - doPost() — JSON API endpoint for all data operations
 *
 * API Actions (POST body: {action, token, ...params}):
 *   Auth:        login_google | login_password | logout
 *   Data:        search | dashboard | get_message | get_batch_message
 *   Admin:       scan | toggle_sharing | reparse | delete_range
 *   System:      init | validate_settings | get_stats
 *
 * @version 1.0.0
 */

// ─── Menu ─────────────────────────────────────────────────────────────────────

/**
 * Installs the "🚂 Railway Manager" custom menu when the spreadsheet opens.
 */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('🚂 Railway Manager')
    .addItem('🔄 Scan Now (Manual Refresh)', 'manualRefresh')
    .addSeparator()
    .addSubMenu(
      SpreadsheetApp.getUi().createMenu('⚙️ Setup')
        .addItem('▶️ Initialise All Sheets',  'initAllSheets')
        .addItem('⏰ Setup Triggers',         'setupTriggers')
        .addItem('🗑️ Remove All Triggers',    'deleteTriggers')
        .addItem('📡 Trigger Status',          'showTriggerStatus')
    )
    .addSubMenu(
      SpreadsheetApp.getUi().createMenu('🌐 Sharing')
        .addItem('🔓 Enable Public Sharing',  'enablePublicSharing')
        .addItem('🔒 Disable Public Sharing', 'disablePublicSharing')
        .addItem('📊 Sharing Status',          'showSharingStatus')
    )
    .addSubMenu(
      SpreadsheetApp.getUi().createMenu('🔧 Admin')
        .addItem('🔧 Repair Database',         'repairDatabase')
        .addItem('🧪 Parser Test',             'parserTestMenu')
        .addItem('⚠️ Duplicate Report',        'duplicateReportMenu')
        .addItem('🔄 Reparse Single Ticket',   'reparseTicketMenu')
        .addItem('🔄 Bulk Reparse All',        'bulkReparseAll')
        .addItem('🗑️ Delete by Date Range',   'deleteByDateMenu')
        .addSeparator()
        .addItem('✅ Validate All Tickets',    'runBulkValidation')
        .addItem('⚙️ Validate Settings',      'validateSettingsMenu')
    )
    .addSubMenu(
      SpreadsheetApp.getUi().createMenu('💾 Backup')
        .addItem('📤 Backup Settings to Drive', 'backupSettings')
        .addItem('📥 Restore Settings',          'restoreSettingsMenu')
        .addItem('📦 Check Version',             'checkVersion')
    )
    .addSeparator()
    .addItem('🌐 Open Web App', 'openWebApp')
    .addToUi();
}

/**
 * Opens the deployed web app URL in a new browser tab.
 */
function openWebApp() {
  const url = getConfig('WEB_APP_URL', '');
  if (!url) {
    SpreadsheetApp.getUi().alert('⚠️ WEB_APP_URL is not set in Settings.\nDeploy the script as a web app first.');
    return;
  }
  const html = HtmlService.createHtmlOutput('<script>window.open("' + url + '", "_blank"); google.script.host.close();</script>');
  SpreadsheetApp.getUi().showModalDialog(html, 'Opening Web App…');
}

// ─── doGet — Serve PWA ────────────────────────────────────────────────────────

/**
 * Serves the web application frontend.
 * Routes:
 *   ?page=login → login.html
 *   (default)   → index.html
 *
 * @param {GoogleAppsScript.Events.AppsScriptHttpRequestEvent} e
 * @returns {GoogleAppsScript.HTML.HtmlOutput}
 */
function doGet(e) {
  try {
    const page = (e.parameter && e.parameter.page) || 'index';
    const template = (page === 'login') ? 'login' : 'index';

    const html = HtmlService.createTemplateFromFile(template);
    html.webAppUrl = getConfig('WEB_APP_URL', ScriptApp.getService().getUrl());

    return html.evaluate()
      .setTitle('🚂 Railway Ticket Manager')
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=1.0');
  } catch (err) {
    return HtmlService.createHtmlOutput(
      '<h2>⚠️ Error loading app</h2><pre>' + err.message + '</pre>'
    );
  }
}

/**
 * Helper used by HtmlService templates to include other HTML files.
 * Usage in .html: <?!= include('css/main'); ?>
 *
 * @param {string} filename - The filename (without .html extension).
 * @returns {string} The file's HTML content.
 */
function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

// ─── doPost — JSON API ────────────────────────────────────────────────────────

/**
 * JSON API endpoint. All PWA data operations go through here.
 * Expects POST body: JSON { action, token, ...params }
 *
 * @param {GoogleAppsScript.Events.AppsScriptHttpRequestEvent} e
 * @returns {GoogleAppsScript.Content.TextOutput} JSON response
 */
function doPost(e) {
  try {
    const body   = JSON.parse(e.postData.contents);
    const action = body.action || '';
    const token  = body.token  || '';

    // ── Public endpoints (no auth required) ─────────────────────────────────
    if (action === 'login_google') {
      return jsonResponse(true, googleLogin());
    }
    if (action === 'login_password') {
      return jsonResponse(true, passwordLogin(body.username, body.password));
    }
    if (action === 'logout') {
      return jsonResponse(true, logout(token));
    }

    // ── All other endpoints require authentication ───────────────────────────
    if (!isAuthenticated(token)) {
      return jsonResponse(false, null, 'Unauthorised: please log in.');
    }

    switch (action) {

      // ── Data ───────────────────────────────────────────────────────────────
      case 'search':
        return jsonResponse(true, searchTickets(body.params || {}));

      case 'dashboard':
        return jsonResponse(true, getDashboardData());

      case 'get_message':
        return jsonResponse(true, { message: generateMessageByRowId(body.rowId, body.footer) });

      case 'get_batch_message':
        return jsonResponse(true, { message: generateBatchMessageByRowIds(body.rowIds || [], body.footer) });

      case 'get_stats':
        return jsonResponse(true, getTicketStats());

      case 'get_distinct':
        return jsonResponse(true, getDistinctValues(body.field));

      // ── Contacts & Settings ────────────────────────────────────────────────
      case 'get_contacts':
        return jsonResponse(true, { contacts: getContacts() });

      case 'save_contact':
        return jsonResponse(true, saveContact(body.contact));

      case 'delete_contact':
        return jsonResponse(true, { deleted: deleteContact(body.id) });

      case 'get_settings':
        return jsonResponse(true, {
          bookedByFooter: getConfig('BOOKED_BY_FOOTER', 'ticket booked by Jigar - 9898393487')
        });

      case 'save_settings':
        if (body.bookedByFooter !== undefined) {
          setConfig('BOOKED_BY_FOOTER', String(body.bookedByFooter).trim());
        }
        return jsonResponse(true, { success: true });

      case 'delete_old_tickets':
        return jsonResponse(true, deleteOldTickets(body.days, body.deleteFiles || false));

      // ── Actions ────────────────────────────────────────────────────────────
      case 'scan': {
        const scanResult = scanDriveFolder();
        return jsonResponse(true, scanResult, 'Scan complete');
      }

      case 'toggle_sharing': {
        const shareResult = toggleSharing();
        return jsonResponse(true, shareResult);
      }

      case 'reparse':
        if (!body.fileId) return jsonResponse(false, null, 'fileId is required');
        return jsonResponse(true, reparseByFileId(body.fileId));

      case 'delete_range': {
        const fromD = parseTicketDate(body.dateFrom);
        const toD   = parseTicketDate(body.dateTo);
        if (!fromD || !toD) return jsonResponse(false, null, 'Invalid date range');
        fromD.setHours(0, 0, 0, 0);
        toD.setHours(23, 59, 59, 999);
        return jsonResponse(true, deleteTicketsByDateRange(fromD, toD, body.deleteFiles || false));
      }

      // ── System ─────────────────────────────────────────────────────────────
      case 'init':
        initAllSheets();
        return jsonResponse(true, { message: 'Sheets initialised' });

      case 'validate_settings':
        return jsonResponse(true, validateSettings());

      case 'repair':
        return jsonResponse(true, repairDatabase());

      case 'find_duplicates':
        return jsonResponse(true, findDuplicates());

      case 'backup':
        return jsonResponse(true, backupSettings());

      case 'check_version':
        return jsonResponse(true, { version: getConfig('CURRENT_VERSION', '1.0.0') });

      default:
        return jsonResponse(false, null, 'Unknown action: ' + action);
    }

  } catch (err) {
    logError('doPost', err);
    return jsonResponse(false, null, 'Server error: ' + err.message);
  }
}
