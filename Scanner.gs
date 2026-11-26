/**
 * @fileoverview Drive folder scanner for Railway Ticket Manager.
 *
 * Scans the configured Google Drive folder for new PDF files,
 * processes each through the parser, and writes results to the Sheet.
 * Prevents duplicate processing by tracking processed File IDs.
 *
 * @version 1.0.0
 */

/**
 * Main scan entry point. Called by triggers and manual refresh.
 * Scans the configured Drive folder, parses new PDFs, and appends to sheet.
 *
 * @returns {{added: number, skipped: number, failed: number, total: number}}
 */
function scanDriveFolder() {
  const result = { added: 0, skipped: 0, failed: 0, total: 0 };

  try {
    // Validate folder configuration
    const folderCheck = validateFolderAccess();
    if (!folderCheck.valid) {
      logError('scanDriveFolder', new Error(folderCheck.error));
      return result;
    }

    logActivity('scanDriveFolder', 'START', folderCheck.name, 'Beginning folder scan');

    // Get all PDFs in folder
    const pdfs = getPdfsInFolder();
    result.total = pdfs.length;

    if (pdfs.length === 0) {
      logActivity('scanDriveFolder', 'EMPTY', folderCheck.name, 'No PDFs found in folder');
      setConfig('LAST_SCAN_TIME', new Date().toISOString());
      return result;
    }

    // Get already-processed File IDs (for deduplication)
    const existingIds = getExistingFileIds();
    const existingPnrs = getExistingPnrs();
    const maxFiles = parseInt(getConfig('MAX_FILES_PER_SCAN', '50'), 10);
    let processed = 0;

    for (let i = 0; i < pdfs.length; i++) {
      if (processed >= maxFiles) {
        logActivity('scanDriveFolder', 'LIMIT_REACHED', '', 'Max ' + maxFiles + ' files per scan reached');
        break;
      }

      const file     = pdfs[i];
      const fileId   = file.getId();
      const fileName = file.getName();

      try {
        // Deduplication by File ID
        if (existingIds.has(fileId)) {
          logActivity('scanDriveFolder', 'SKIP_FILEID', fileName, 'File ID already in sheet');
          result.skipped++;
          continue;
        }

        // Parse the ticket
        SpreadsheetApp.getActiveSpreadsheet().toast(
          '📄 Processing: ' + fileName, 'Scanning…', 3
        );

        const ticket = parseTicketFile(file);

        // Check for PNR duplicate
        if (ticket.pnr && existingPnrs.has(ticket.pnr)) {
          const dupRow = existingPnrs.get(ticket.pnr);
          const action = handleDuplicate(ticket, dupRow);

          if (action === 'SKIP') {
            logActivity('scanDriveFolder', 'SKIP_PNR', fileName, 'Duplicate PNR: ' + ticket.pnr);
            result.skipped++;
            continue;
          } else if (action === 'REPLACE') {
            updateTicketRow(dupRow, ticket);
            logActivity('scanDriveFolder', 'REPLACE', fileName, 'Replaced row ' + dupRow + ' (PNR: ' + ticket.pnr + ')');
            existingIds.add(fileId);
            result.added++;
            processed++;
            continue;
          }
          // KEEP_BOTH: falls through to appendTicketRow below
        }

        // Append new row
        const newRow = appendTicketRow(ticket);
        if (newRow > 0) {
          existingIds.add(fileId);
          if (ticket.pnr) existingPnrs.set(ticket.pnr, newRow);
          result.added++;
          processed++;
        } else {
          result.failed++;
        }

      } catch (fileErr) {
        logError('scanDriveFolder', fileErr, fileName);
        result.failed++;
      }
    }

    // Record last scan time
    setConfig('LAST_SCAN_TIME', new Date().toISOString());
    setConfig('LAST_UPDATED', formatDate(new Date()));

    logActivity('scanDriveFolder', 'COMPLETE', folderCheck.name,
      'Added: ' + result.added + ' | Skipped: ' + result.skipped + ' | Failed: ' + result.failed);

    return result;

  } catch (e) {
    logError('scanDriveFolder', e);
    return result;
  }
}

/**
 * Handles a detected PNR duplicate.
 * In a fully automated (trigger) context, auto-skips.
 * When called from manual refresh in the Sheet UI, shows a dialog.
 *
 * @param {Object} ticket - The incoming (new) ticket.
 * @param {number} existingRow - The sheet row of the existing duplicate.
 * @returns {string} 'SKIP' | 'REPLACE' | 'KEEP_BOTH' | 'CANCEL'
 */
function handleDuplicate(ticket, existingRow) {
  try {
    // Check if we have UI access (not a background trigger)
    const ui = SpreadsheetApp.getUi();
    const response = ui.alert(
      '⚠️ Duplicate PNR Detected',
      'PNR ' + ticket.pnr + ' already exists in the sheet (Row ' + existingRow + ').\n\n' +
      'File: ' + ticket.fileName + '\n\n' +
      'What would you like to do?\n\n' +
      '• YES = Replace existing entry\n' +
      '• NO = Keep both entries\n' +
      '• CANCEL = Skip this file',
      ui.ButtonSet.YES_NO_CANCEL
    );

    if (response === ui.Button.YES)    return 'REPLACE';
    if (response === ui.Button.NO)     return 'KEEP_BOTH';
    return 'CANCEL';
  } catch (e) {
    // No UI (triggered background run) — auto-skip duplicates
    return 'SKIP';
  }
}

/**
 * Rescans and reparses a specific file by its File ID.
 * Used by the Admin "Reparse Ticket" feature.
 *
 * @param {string} fileId - The Drive File ID to reparse.
 * @returns {Object} The freshly parsed ticket data.
 */
function reparseByFileId(fileId) {
  try {
    const file   = DriveApp.getFileById(fileId);
    const ticket = parseTicketFile(file);

    // Find existing row and update it
    const existing = getTicketByFileId(fileId);
    if (existing) {
      ticket.rowId = existing.rowId; // preserve the row ID
      updateTicketRow(existing.sheetRow, ticket);
      logActivity('reparseByFileId', 'SUCCESS', file.getName(), 'Updated row ' + existing.sheetRow);
    } else {
      appendTicketRow(ticket);
      logActivity('reparseByFileId', 'ADDED', file.getName(), 'New row appended');
    }

    return ticket;
  } catch (e) {
    logError('reparseByFileId', e, fileId);
    return { error: e.message };
  }
}

/**
 * Returns progress info for a bulk scan operation (for the UI progress bar).
 * @param {number} done - Files processed so far.
 * @param {number} total - Total files to process.
 * @returns {{percent: number, done: number, total: number}}
 */
function scanProgress(done, total) {
  return {
    percent: total > 0 ? Math.round((done / total) * 100) : 0,
    done:    done,
    total:   total
  };
}
