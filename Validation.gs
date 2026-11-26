/**
 * @fileoverview Data validation for Railway Ticket Manager.
 *
 * Validates individual ticket fields, the Settings sheet configuration,
 * and provides a bulk validation runner for the entire Tickets sheet.
 *
 * @version 1.0.0
 */

/** @const {string[]} Fields required to be non-empty for a valid ticket */
const REQUIRED_TICKET_FIELDS = ['pnr', 'boardingDate', 'from', 'to', 'trainNumber', 'fileId'];

/**
 * Validates a ticket data object.
 * @param {Object} ticket - The ticket object to validate.
 * @returns {{valid: boolean, errors: string[]}}
 */
function validateTicketData(ticket) {
  const errors = [];

  // Required field checks
  REQUIRED_TICKET_FIELDS.forEach(function(field) {
    if (!ticket[field] || String(ticket[field]).trim() === '') {
      errors.push('Missing required field: ' + field);
    }
  });

  // PNR format
  if (ticket.pnr && !isValidPnr(ticket.pnr)) {
    errors.push('PNR must be exactly 10 digits: "' + ticket.pnr + '"');
  }

  // Date format
  if (ticket.boardingDate && !parseTicketDate(ticket.boardingDate)) {
    errors.push('Invalid boarding date format: "' + ticket.boardingDate + '"');
  }

  // Class code
  const validClasses = ['SL', '3A', '2A', '1A', 'CC', 'EC', '2S', 'FC', '3E', 'GN'];
  if (ticket.ticketClass && !validClasses.includes(ticket.ticketClass.toUpperCase())) {
    errors.push('Unknown class code: "' + ticket.ticketClass + '"');
  }

  return { valid: errors.length === 0, errors: errors };
}

/**
 * Validates the Settings sheet configuration.
 * @returns {{valid: boolean, warnings: string[], errors: string[]}}
 */
function validateSettings() {
  const errors   = [];
  const warnings = [];

  // Critical settings
  const folderId = getConfig('DRIVE_FOLDER_ID', '');
  if (!folderId) {
    errors.push('DRIVE_FOLDER_ID is not set.');
  } else {
    const folderCheck = validateFolderAccess();
    if (!folderCheck.valid) {
      errors.push('Cannot access Drive folder: ' + folderCheck.error);
    }
  }

  const username = getConfig('USERNAME', '');
  const password = getConfig('PASSWORD', '');
  if (!username) warnings.push('USERNAME is not set in Settings.');
  if (!password) warnings.push('PASSWORD is not set in Settings.');

  // Timing settings
  const tatkalStart = getConfig('TATKAL_START', '');
  const tatkalEnd   = getConfig('TATKAL_END', '');
  if (!tatkalStart) warnings.push('TATKAL_START is not set (default: 08:45).');
  if (!tatkalEnd)   warnings.push('TATKAL_END is not set (default: 11:30).');

  return {
    valid:    errors.length === 0,
    errors:   errors,
    warnings: warnings
  };
}

/**
 * Runs validation across all rows in the Tickets sheet and shows a summary.
 * Called from the Admin menu.
 */
function runBulkValidation() {
  try {
    SpreadsheetApp.getActiveSpreadsheet().toast('🔍 Validating all tickets…', 'Validation', -1);

    const tickets  = getTickets();
    let   valid    = 0;
    let   invalid  = 0;
    const problems = [];

    tickets.forEach(function(t) {
      const r = validateTicketData(t);
      if (r.valid) {
        valid++;
      } else {
        invalid++;
        problems.push('Row ' + t.sheetRow + ' (PNR: ' + (t.pnr || 'N/A') + '): ' + r.errors.join('; '));
      }
    });

    let report = '📋 Validation Report\n\n';
    report += '✅ Valid:   ' + valid + '\n';
    report += '❌ Invalid: ' + invalid + '\n\n';

    if (problems.length > 0) {
      report += 'Issues:\n' + problems.slice(0, 15).join('\n');
      if (problems.length > 15) report += '\n…and ' + (problems.length - 15) + ' more.';
    }

    logActivity('runBulkValidation', 'COMPLETE', '',
      'Valid: ' + valid + ' | Invalid: ' + invalid);

    SpreadsheetApp.getUi().alert(report);
  } catch (e) {
    logError('runBulkValidation', e);
    SpreadsheetApp.getUi().alert('❌ Validation failed: ' + e.message);
  }
}

/**
 * Validates settings and shows results in a dialog.
 * Called from the Admin menu.
 */
function validateSettingsMenu() {
  try {
    const result = validateSettings();
    let msg = '⚙️ Settings Validation\n\n';

    if (result.errors.length > 0) {
      msg += '❌ ERRORS:\n' + result.errors.map(function(e) { return '• ' + e; }).join('\n') + '\n\n';
    }
    if (result.warnings.length > 0) {
      msg += '⚠️ WARNINGS:\n' + result.warnings.map(function(w) { return '• ' + w; }).join('\n') + '\n\n';
    }
    if (result.valid && result.warnings.length === 0) {
      msg += '✅ All settings look good!';
    } else if (result.valid) {
      msg += '✅ No critical errors (but review warnings above).';
    }

    SpreadsheetApp.getUi().alert(msg);
  } catch (e) {
    logError('validateSettingsMenu', e);
    SpreadsheetApp.getUi().alert('❌ Error: ' + e.message);
  }
}
