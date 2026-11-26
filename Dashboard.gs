/**
 * @fileoverview Dashboard data provider for Railway Ticket Manager.
 *
 * Provides summary statistics and recent activity data for the PWA dashboard.
 *
 * @version 1.0.0
 */

/**
 * Returns the full dashboard payload: stats + recent tickets + recent activity.
 * Called by the API endpoint action=dashboard.
 *
 * @returns {Object} Dashboard data object.
 */
function getDashboardData() {
  try {
    const stats   = getTicketStats();
    const recent  = getRecentTickets(5);
    const todayTx = getTodaysTickets();
    const upcoming = getUpcomingTickets(7);
    const lastScan = getConfig('LAST_SCAN_TIME', 'Never');
    const sharing  = getConfig('PUBLIC_SHARING', 'OFF');
    const version  = getConfig('CURRENT_VERSION', '1.0.0');
    const folderOk = validateFolderAccess();

    return {
      stats:      stats,
      recent:     recent,
      today:      todayTx.slice(0, 10),
      upcoming:   upcoming.slice(0, 10),
      lastScan:   lastScan,
      sharing:    sharing,
      version:    version,
      folderName: folderOk.valid ? folderOk.name : 'Not configured',
      folderOk:   folderOk.valid,
      recentActivity: getRecentActivityLog(10)
    };
  } catch (e) {
    logError('getDashboardData', e);
    return { error: e.message };
  }
}

/**
 * Returns the N most recently imported tickets.
 * @param {number} [n=5] - Number of tickets to return.
 * @returns {Object[]}
 */
function getRecentTickets(n) {
  n = n || 5;
  try {
    const tickets = getTickets();
    // Sort by import date descending
    tickets.sort(function(a, b) {
      return new Date(b.importDate) - new Date(a.importDate);
    });
    return tickets.slice(0, n);
  } catch (e) {
    logError('getRecentTickets', e);
    return [];
  }
}

/**
 * Returns the last N rows from the Activity Log.
 * @param {number} [n=10]
 * @returns {Object[]}
 */
function getRecentActivityLog(n) {
  n = n || 10;
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_ACTIVITY_LOG);
    if (!sheet || sheet.getLastRow() < 2) return [];

    const lastRow = sheet.getLastRow();
    const startRow = Math.max(2, lastRow - n + 1);
    const rows    = sheet.getRange(startRow, 1, lastRow - startRow + 1, 5).getValues();

    // Return in reverse order (newest first)
    return rows.reverse().map(function(r) {
      return {
        time:     r[0] ? new Date(r[0]).toLocaleString() : '',
        fn:       r[1] || '',
        result:   r[2] || '',
        file:     r[3] || '',
        details:  r[4] || ''
      };
    });
  } catch (e) {
    logError('getRecentActivityLog', e);
    return [];
  }
}
