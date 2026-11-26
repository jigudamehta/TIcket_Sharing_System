/**
 * @fileoverview Settings backup and restore, version checking for Railway Ticket Manager.
 *
 * Backup: Exports Settings sheet to a JSON file in Drive.
 * Restore: Reads a JSON backup and writes values back to Settings.
 * Version: Compares current vs latest release version.
 *
 * @version 1.0.0
 */

const CURRENT_APP_VERSION = '1.0.0';
const BACKUP_FILE_PREFIX  = 'RailwayManager_Settings_Backup_';

/**
 * Exports the entire Settings sheet to a JSON file in the Drive root.
 * The backup file is named: RailwayManager_Settings_Backup_YYYY-MM-DD.json
 *
 * @returns {{success: boolean, fileId: string, fileName: string}}
 */
function backupSettings() {
  try {
    const config = getAllConfig();

    // Remove sensitive data from backup (optional — PRD says plain text is OK)
    // config.PASSWORD is included as-is per PRD

    const fileName = BACKUP_FILE_PREFIX + Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd') + '.json';
    const content  = JSON.stringify({ version: CURRENT_APP_VERSION, exportedAt: new Date().toISOString(), settings: config }, null, 2);
    const blob     = Utilities.newBlob(content, 'application/json', fileName);

    // Save to Drive root
    const file = DriveApp.createFile(blob);

    logActivity('backupSettings', 'SUCCESS', fileName, 'Backup file ID: ' + file.getId());
    SpreadsheetApp.getUi().alert(
      '✅ Settings backed up!\n\nFile: ' + fileName +
      '\nDrive ID: ' + file.getId() +
      '\n\nSave this File ID to restore later.'
    );
    return { success: true, fileId: file.getId(), fileName: fileName };
  } catch (e) {
    logError('backupSettings', e);
    SpreadsheetApp.getUi().alert('❌ Backup failed: ' + e.message);
    return { success: false, fileId: '', fileName: '' };
  }
}

/**
 * Restores Settings from a JSON backup file in Drive.
 * Prompts the user for the backup file's Drive File ID.
 */
function restoreSettingsMenu() {
  try {
    const ui  = SpreadsheetApp.getUi();
    const res = ui.prompt('📥 Restore Settings',
      'Enter the Drive File ID of the backup JSON file:', ui.ButtonSet.OK_CANCEL);
    if (res.getSelectedButton() !== ui.Button.OK) return;

    const fileId = res.getResponseText().trim();
    if (!fileId) { ui.alert('No File ID entered.'); return; }

    restoreSettings(fileId);
  } catch (e) {
    logError('restoreSettingsMenu', e);
    SpreadsheetApp.getUi().alert('❌ Restore failed: ' + e.message);
  }
}

/**
 * Restores settings from a JSON backup Drive file.
 * @param {string} fileId - The Drive File ID of the JSON backup.
 * @returns {{success: boolean, restored: number}}
 */
function restoreSettings(fileId) {
  try {
    const file    = DriveApp.getFileById(fileId);
    const content = file.getBlob().getDataAsString();
    const backup  = JSON.parse(content);

    if (!backup.settings || typeof backup.settings !== 'object') {
      throw new Error('Invalid backup file format — missing "settings" object.');
    }

    let restored = 0;
    Object.entries(backup.settings).forEach(function(entry) {
      setConfig(entry[0], entry[1]);
      restored++;
    });

    logActivity('restoreSettings', 'SUCCESS', file.getName(),
      'Restored ' + restored + ' settings from backup v' + (backup.version || 'unknown'));

    SpreadsheetApp.getUi().alert(
      '✅ Settings restored!\n\n' +
      'Restored: ' + restored + ' values\n' +
      'Backup version: ' + (backup.version || 'unknown') + '\n' +
      'Exported at: ' + (backup.exportedAt || 'unknown')
    );
    return { success: true, restored: restored };
  } catch (e) {
    logError('restoreSettings', e, fileId);
    SpreadsheetApp.getUi().alert('❌ Restore failed: ' + e.message);
    return { success: false, restored: 0 };
  }
}

/**
 * Checks the current version and shows version info in a dialog.
 * In a real deployment, this could compare against a version.json in Drive.
 */
function checkVersion() {
  try {
    const currentVersion = getConfig('CURRENT_VERSION', CURRENT_APP_VERSION);
    const ui = SpreadsheetApp.getUi();

    // For now, just display version info
    // In production, fetch latest version from a hosted version.json
    ui.alert(
      '📦 Version Info\n\n' +
      'Installed version: v' + currentVersion + '\n' +
      'App constant: v' + CURRENT_APP_VERSION + '\n\n' +
      'Last updated: ' + (getConfig('LAST_UPDATED', 'Unknown')) + '\n\n' +
      (currentVersion === CURRENT_APP_VERSION ?
        '✅ You are on the current version.' :
        '⚠️ Version mismatch detected. Re-deploy recommended.')
    );
  } catch (e) {
    logError('checkVersion', e);
    SpreadsheetApp.getUi().alert('❌ Error: ' + e.message);
  }
}
