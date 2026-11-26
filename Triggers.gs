/**
 * @fileoverview Time-based trigger management for Railway Ticket Manager.
 *
 * Schedule (from Settings):
 *  - TATKAL_START → TATKAL_END   : scan every SCAN_INTERVAL_MORNING minutes
 *  - After TATKAL_END            : scan every SCAN_INTERVAL_AFTERNOON minutes
 *
 * A single 5-minute trigger is installed; the handler itself decides
 * whether to actually run based on the current time and last scan time.
 *
 * @version 1.0.0
 */

/**
 * Installs all time-based triggers.
 * Safe to call multiple times — existing triggers are deleted first.
 */
function setupTriggers() {
  try {
    deleteTriggers();

    // One trigger fires every 5 minutes; the handler applies time-window logic.
    ScriptApp.newTrigger('timedScan')
      .timeBased()
      .everyMinutes(5)
      .create();

    logActivity('setupTriggers', 'SUCCESS', '', 'Installed 5-min trigger (handler applies Tatkal window logic)');
    SpreadsheetApp.getUi().alert(
      '✅ Triggers set up!\n\n' +
      '• Peak window (' + getConfig('TATKAL_START', '08:45') + '–' + getConfig('TATKAL_END', '11:30') + '): scan every ' + getConfig('SCAN_INTERVAL_MORNING', '5') + ' min\n' +
      '• Off-peak: scan every ' + getConfig('SCAN_INTERVAL_AFTERNOON', '30') + ' min'
    );
  } catch (e) {
    logError('setupTriggers', e);
    SpreadsheetApp.getUi().alert('❌ Could not set up triggers: ' + e.message);
  }
}

/**
 * Deletes all existing project triggers.
 */
function deleteTriggers() {
  try {
    const triggers = ScriptApp.getProjectTriggers();
    triggers.forEach(function(t) { ScriptApp.deleteTrigger(t); });
    logActivity('deleteTriggers', 'SUCCESS', '', 'Removed ' + triggers.length + ' trigger(s)');
  } catch (e) {
    logError('deleteTriggers', e);
  }
}

/**
 * Called every 5 minutes by the time-based trigger.
 * Applies peak / off-peak logic and calls scanDriveFolder() when appropriate.
 */
function timedScan() {
  try {
    const now = new Date();
    const totalMin = now.getHours() * 60 + now.getMinutes();

    const tatkalStart = timeToMin(getConfig('TATKAL_START', '08:45'));
    const tatkalEnd   = timeToMin(getConfig('TATKAL_END', '11:30'));
    const isPeak      = totalMin >= tatkalStart && totalMin <= tatkalEnd;

    if (isPeak) {
      // Always run during Tatkal peak window
      scanDriveFolder();
      return;
    }

    // Off-peak: only run if enough time has elapsed since last scan
    const lastScanStr = getConfig('LAST_SCAN_TIME', '');
    const interval    = parseInt(getConfig('SCAN_INTERVAL_AFTERNOON', '30'), 10);

    if (lastScanStr) {
      const lastScan = new Date(lastScanStr);
      const diffMin  = (now - lastScan) / 60000;
      if (diffMin < interval) {
        logActivity('timedScan', 'SKIPPED', '', 'Off-peak: only ' + Math.round(diffMin) + ' min since last scan (interval=' + interval + ')');
        return;
      }
    }

    scanDriveFolder();
  } catch (e) {
    logError('timedScan', e);
  }
}

/**
 * Manually triggers a scan from the menu or UI.
 */
function manualRefresh() {
  try {
    SpreadsheetApp.getActiveSpreadsheet().toast('🔄 Scanning Drive folder…', 'Manual Refresh', -1);
    const result = scanDriveFolder();
    SpreadsheetApp.getActiveSpreadsheet().toast(
      '✅ Scan complete. Added: ' + (result.added || 0) + ' | Skipped: ' + (result.skipped || 0),
      'Done', 5
    );
  } catch (e) {
    logError('manualRefresh', e);
    SpreadsheetApp.getUi().alert('❌ Manual scan failed: ' + e.message);
  }
}

/**
 * Shows trigger status in a dialog.
 */
function showTriggerStatus() {
  try {
    const triggers = ScriptApp.getProjectTriggers();
    let info = '📡 Active Triggers (' + triggers.length + '):\n\n';
    triggers.forEach(function(t) {
      info += '• ' + t.getHandlerFunction() + ' — every ' +
              (t.getTriggerSource() === ScriptApp.TriggerSource.CLOCK ? t.getEventType() : '?') + '\n';
    });
    info += '\n⏰ Last Scan: ' + (getConfig('LAST_SCAN_TIME', 'Never') || 'Never');
    SpreadsheetApp.getUi().alert(info);
  } catch (e) {
    logError('showTriggerStatus', e);
  }
}
