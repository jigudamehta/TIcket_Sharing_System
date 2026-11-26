/**
 * @fileoverview Admin repair and maintenance tools for Railway Ticket Manager.
 *
 * Provides:
 * - Database repair (fix missing fields, relink Drive files)
 * - Reparse a single ticket
 * - Parser test on any file
 * - Duplicate report
 * - Bulk reparse progress
 *
 * @version 1.0.0
 */

/**
 * Repairs the Tickets database:
 * - Fills missing Drive Links from File IDs
 * - Fills missing Import Dates
 * - Removes rows with neither PNR nor File ID
 * - Checks that referenced Drive files still exist
 *
 * @returns {{repaired: number, removed: number, notFound: number}}
 */
function repairDatabase() {
  const result = { repaired: 0, removed: 0, notFound: 0 };
  try {
    SpreadsheetApp.getActiveSpreadsheet().toast('🔧 Repairing database…', 'Repair', -1);

    const ss     = SpreadsheetApp.getActiveSpreadsheet();
    const sheet  = ss.getSheetByName(SHEET_TICKETS);
    if (!sheet || sheet.getLastRow() < 2) {
      SpreadsheetApp.getUi().alert('ℹ️ No ticket data found to repair.');
      return result;
    }

    const lastRow = sheet.getLastRow();
    const data    = sheet.getRange(2, 1, lastRow - 1, TICKETS_HEADERS.length).getValues();
    const rowsToRemove = [];

    data.forEach(function(row, i) {
      const sheetRow  = i + 2;
      const pnr       = String(row[COL.PNR - 1]       || '').trim();
      const fileId    = String(row[COL.FILE_ID - 1]   || '').trim();
      const driveLink = String(row[COL.DRIVE_LINK - 1]|| '').trim();
      const importDt  = String(row[COL.IMPORT_DATE - 1]||'').trim();
      const rowId     = String(row[COL.ROW_ID - 1]    || '').trim();

      // Remove completely blank rows
      if (!pnr && !fileId) {
        rowsToRemove.push(sheetRow);
        return;
      }

      let changed = false;

      // Fill missing Drive Link from File ID
      if (fileId && !driveLink) {
        sheet.getRange(sheetRow, COL.DRIVE_LINK).setValue(getPdfShareUrl(fileId));
        changed = true;
      }

      // Fill missing Import Date
      if (!importDt) {
        sheet.getRange(sheetRow, COL.IMPORT_DATE).setValue(formatDate(new Date()));
        changed = true;
      }

      // Fill missing Row ID
      if (!rowId) {
        sheet.getRange(sheetRow, COL.ROW_ID).setValue(generateId());
        changed = true;
      }

      // Verify Drive file still exists (only for rows with File IDs)
      if (fileId) {
        try {
          DriveApp.getFileById(fileId);
        } catch (fe) {
          sheet.getRange(sheetRow, COL.CURRENT_STATUS).setValue('FILE_NOT_FOUND');
          result.notFound++;
          changed = true;
        }
      }

      if (changed) result.repaired++;
    });

    // Remove blank rows in reverse order
    for (let i = rowsToRemove.length - 1; i >= 0; i--) {
      sheet.deleteRow(rowsToRemove[i]);
      result.removed++;
    }

    logActivity('repairDatabase', 'SUCCESS', '',
      'Repaired: ' + result.repaired + ' | Removed: ' + result.removed + ' | Not found: ' + result.notFound);

    SpreadsheetApp.getActiveSpreadsheet().toast(
      '✅ Repair complete!\nRepaired: ' + result.repaired +
      ' | Removed: ' + result.removed + ' | Files not found: ' + result.notFound,
      'Done', 6
    );
  } catch (e) {
    logError('repairDatabase', e);
    SpreadsheetApp.getUi().alert('❌ Repair failed: ' + e.message);
  }
  return result;
}

/**
 * Reparses a single ticket by showing a prompt for the File ID.
 * Called from the Admin menu.
 */
function reparseTicketMenu() {
  try {
    const ui  = SpreadsheetApp.getUi();
    const res = ui.prompt('🔄 Reparse Ticket',
      'Enter the Drive File ID to reparse:', ui.ButtonSet.OK_CANCEL);
    if (res.getSelectedButton() !== ui.Button.OK) return;

    const fileId = res.getResponseText().trim();
    if (!fileId) { ui.alert('No File ID entered.'); return; }

    SpreadsheetApp.getActiveSpreadsheet().toast('🔄 Reparsing…', 'Reparse', -1);
    const ticket = reparseByFileId(fileId);

    if (ticket.error) {
      ui.alert('❌ Reparse failed: ' + ticket.error);
    } else {
      ui.alert('✅ Reparse complete!\nPNR: ' + (ticket.pnr || 'N/A') +
               '\nTrain: ' + (ticket.trainNumber || 'N/A') +
               '\nPassengers: ' + (ticket.passengers ? ticket.passengers.split('\n').length : 0));
    }
  } catch (e) {
    logError('reparseTicketMenu', e);
    SpreadsheetApp.getUi().alert('❌ Error: ' + e.message);
  }
}

/**
 * Runs the parser on a file and displays results in a dialog (for testing).
 * Called from the Admin menu.
 */
function parserTestMenu() {
  try {
    const ui  = SpreadsheetApp.getUi();
    const res = ui.prompt('🧪 Parser Test',
      'Enter the Drive File ID to test:', ui.ButtonSet.OK_CANCEL);
    if (res.getSelectedButton() !== ui.Button.OK) return;

    const fileId = res.getResponseText().trim();
    if (!fileId) { ui.alert('No File ID entered.'); return; }

    const ticket = testParser(fileId);
    const summary = [
      '🧪 Parser Test Result',
      '─────────────────────',
      'PNR:        ' + (ticket.pnr           || '❌ Not found'),
      'Date:       ' + (ticket.boardingDate  || '❌ Not found'),
      'Time:       ' + (ticket.boardingTime  || '❌ Not found'),
      'From:       ' + (ticket.from          || '❌ Not found'),
      'To:         ' + (ticket.to            || '❌ Not found'),
      'Train:      ' + (ticket.trainNumber   || '❌') + ' ' + (ticket.trainName || ''),
      'Class:      ' + (ticket.ticketClass   || '❌ Not found'),
      'Status:     ' + (ticket.bookingStatus || '❌ Not found'),
      'Passengers: ' + (ticket.passengers    ? ticket.passengers.split('\n').length + ' found' : '❌ Not found'),
      'OCR Used:   ' + (ticket.ocrUsed       ? 'Yes' : 'No'),
      'Parse OK:   ' + (!ticket.parseFailed  ? '✅ Yes' : '❌ No')
    ].join('\n');

    ui.alert(summary);
  } catch (e) {
    logError('parserTestMenu', e);
    SpreadsheetApp.getUi().alert('❌ Error: ' + e.message);
  }
}

/**
 * Shows a duplicate PNR report in a dialog.
 */
function duplicateReportMenu() {
  try {
    const dups = findDuplicates();
    if (dups.length === 0) {
      SpreadsheetApp.getUi().alert('✅ No duplicate PNRs found in the sheet!');
      return;
    }
    let report = '⚠️ Duplicate PNRs Found (' + dups.length + '):\n\n';
    dups.forEach(function(d) {
      report += '• PNR ' + d.pnr + ' — ' + d.count + ' entries (rows: ' + d.rows.join(', ') + ')\n';
    });
    SpreadsheetApp.getUi().alert(report);
  } catch (e) {
    logError('duplicateReportMenu', e);
    SpreadsheetApp.getUi().alert('❌ Error: ' + e.message);
  }
}

/**
 * Runs a bulk reparse on ALL tickets in the sheet.
 * Shows progress via toast notifications.
 */
function bulkReparseAll() {
  try {
    const ui = SpreadsheetApp.getUi();
    const confirm = ui.alert('⚠️ Bulk Reparse',
      'This will reparse ALL tickets from Drive files.\nThis may take several minutes.\n\nContinue?',
      ui.ButtonSet.YES_NO);
    if (confirm !== ui.Button.YES) return;

    const tickets = getTickets();
    let done = 0, success = 0, failed = 0;

    tickets.forEach(function(t) {
      if (!t.fileId) { done++; return; }
      try {
        reparseByFileId(t.fileId);
        success++;
      } catch (e) {
        failed++;
        logError('bulkReparseAll', e, t.fileName);
      }
      done++;
      if (done % 5 === 0) {
        const pct = Math.round((done / tickets.length) * 100);
        SpreadsheetApp.getActiveSpreadsheet().toast(
          '🔄 Reparsing: ' + done + '/' + tickets.length + ' (' + pct + '%)',
          'Bulk Reparse', 3
        );
      }
    });

    SpreadsheetApp.getActiveSpreadsheet().toast(
      '✅ Bulk reparse done!\nSuccess: ' + success + ' | Failed: ' + failed,
      'Complete', 6
    );
    logActivity('bulkReparseAll', 'SUCCESS', '', 'Success: ' + success + ' | Failed: ' + failed);
  } catch (e) {
    logError('bulkReparseAll', e);
    SpreadsheetApp.getUi().alert('❌ Bulk reparse failed: ' + e.message);
  }
}

/**
 * Shows the delete-by-date-range dialog.
 * Called from the Admin menu.
 */
function deleteByDateMenu() {
  try {
    const ui = SpreadsheetApp.getUi();

    const fromRes = ui.prompt('🗑️ Delete Tickets by Date Range',
      'Enter START date (DD-MM-YYYY):', ui.ButtonSet.OK_CANCEL);
    if (fromRes.getSelectedButton() !== ui.Button.OK) return;

    const toRes = ui.prompt('🗑️ Delete Tickets by Date Range',
      'Enter END date (DD-MM-YYYY):', ui.ButtonSet.OK_CANCEL);
    if (toRes.getSelectedButton() !== ui.Button.OK) return;

    const fromStr = fromRes.getResponseText().trim();
    const toStr   = toRes.getResponseText().trim();
    const fromD   = parseTicketDate(fromStr);
    const toD     = parseTicketDate(toStr);

    if (!fromD || !toD) {
      ui.alert('❌ Invalid date format. Please use DD-MM-YYYY.');
      return;
    }

    const filesChoice = ui.alert('🗑️ Delete PDF Files?',
      'Also move the PDF files to Drive trash?\n\n• YES = delete sheet rows AND move PDFs to trash\n• NO = delete sheet rows only',
      ui.ButtonSet.YES_NO);
    const deleteFiles = (filesChoice === ui.Button.YES);

    const confirm = ui.alert('⚠️ Confirm Delete',
      'Delete tickets from ' + fromStr + ' to ' + toStr +
      (deleteFiles ? '\nAND move PDFs to trash.' : '\nSheet rows only.') +
      '\n\nThis cannot be undone!',
      ui.ButtonSet.OK_CANCEL);
    if (confirm !== ui.Button.OK) return;

    fromD.setHours(0, 0, 0, 0);
    toD.setHours(23, 59, 59, 999);

    const result = deleteTicketsByDateRange(fromD, toD, deleteFiles);
    ui.alert('✅ Done!\nDeleted rows: ' + result.deleted +
             (deleteFiles ? '\nFiles trashed: ' + result.filesMoved : ''));
  } catch (e) {
    logError('deleteByDateMenu', e);
    SpreadsheetApp.getUi().alert('❌ Error: ' + e.message);
  }
}
