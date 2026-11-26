/**
 * @fileoverview Public sharing toggle UI wrappers for Railway Ticket Manager.
 *
 * Exposes menu-friendly functions that call Drive.gs sharing methods
 * and report results back via Spreadsheet UI.
 *
 * @version 1.0.0
 */

/**
 * Enables public sharing (Anyone with link → Viewer) for all PDFs in the folder.
 * Called from the menu: Railway Manager → Sharing → Enable Public Sharing.
 */
function enablePublicSharing() {
  try {
    SpreadsheetApp.getActiveSpreadsheet().toast('⏳ Enabling public sharing…', 'Sharing', -1);
    const r = setFolderPublic();
    SpreadsheetApp.getActiveSpreadsheet().toast(
      '✅ Public sharing enabled.\nFiles updated: ' + r.changed + ' | Errors: ' + r.errors,
      'Done', 5
    );
  } catch (e) {
    logError('enablePublicSharing', e);
    SpreadsheetApp.getUi().alert('❌ Error enabling sharing: ' + e.message);
  }
}

/**
 * Disables public sharing (restricts all PDFs to owner only).
 * Called from the menu: Railway Manager → Sharing → Disable Public Sharing.
 */
function disablePublicSharing() {
  try {
    SpreadsheetApp.getActiveSpreadsheet().toast('⏳ Disabling public sharing…', 'Sharing', -1);
    const r = setFolderPrivate();
    SpreadsheetApp.getActiveSpreadsheet().toast(
      '🔒 Sharing disabled.\nFiles restricted: ' + r.changed + ' | Errors: ' + r.errors,
      'Done', 5
    );
  } catch (e) {
    logError('disablePublicSharing', e);
    SpreadsheetApp.getUi().alert('❌ Error disabling sharing: ' + e.message);
  }
}

/**
 * Shows the current sharing status in a dialog.
 */
function showSharingStatus() {
  const status = getConfig('PUBLIC_SHARING', 'OFF');
  const icon   = status === 'ON' ? '🌐 PUBLIC' : '🔒 PRIVATE';
  const fv     = validateFolderAccess();
  SpreadsheetApp.getUi().alert(
    '📡 Sharing Status\n\n' +
    'Folder: ' + (fv.valid ? fv.name : '⚠️ Not configured') + '\n' +
    'Status: ' + icon + '\n\n' +
    (status === 'ON' ? 'All PDFs are accessible to anyone with the link.' :
                       'All PDFs are restricted to the folder owner only.')
  );
}
