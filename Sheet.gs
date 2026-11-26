/**
 * @fileoverview Google Sheets data layer for Railway Ticket Manager.
 * Handles reading, writing, updating, and deleting ticket rows.
 * All sheet operations go through this module.
 * @version 1.0.0
 */

// ─── Read ─────────────────────────────────────────────────────────────────────

/**
 * Returns all ticket rows as an array of plain objects.
 * @returns {Object[]} Array of ticket objects.
 */
function getTickets() {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_TICKETS);
    if (!sheet) return [];

    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return []; // Only header row

    const data = sheet.getRange(2, 1, lastRow - 1, TICKETS_HEADERS.length).getDisplayValues();
    return data.map(function(row, idx) {
      return rowToObject(row, idx + 2);
    }).filter(function(t) { return t.pnr || t.fileName; }); // skip blank rows
  } catch (e) {
    logError('getTickets', e);
    return [];
  }
}

/**
 * Returns a single ticket object by its File ID.
 * @param {string} fileId - Google Drive file ID.
 * @returns {Object|null}
 */
function getTicketByFileId(fileId) {
  try {
    const tickets = getTickets();
    return tickets.find(function(t) { return t.fileId === fileId; }) || null;
  } catch (e) {
    logError('getTicketByFileId', e, fileId);
    return null;
  }
}

/**
 * Returns a single ticket object by its Row ID (generated unique ID).
 * @param {string} rowId
 * @returns {Object|null}
 */
function getTicketByRowId(rowId) {
  try {
    const tickets = getTickets();
    return tickets.find(function(t) { return t.rowId === rowId; }) || null;
  } catch (e) {
    logError('getTicketByRowId', e);
    return null;
  }
}

/**
 * Returns all File IDs currently in the Tickets sheet (for deduplication).
 * @returns {Set<string>}
 */
function getExistingFileIds() {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_TICKETS);
    if (!sheet || sheet.getLastRow() < 2) return new Set();

    const data = sheet.getRange(2, COL.FILE_ID, sheet.getLastRow() - 1, 1).getValues();
    return new Set(data.map(function(r) { return String(r[0]).trim(); }).filter(Boolean));
  } catch (e) {
    logError('getExistingFileIds', e);
    return new Set();
  }
}

/**
 * Returns all PNRs currently in the Tickets sheet (for duplicate detection).
 * @returns {Map<string, number>} Map of PNR → sheet row number.
 */
function getExistingPnrs() {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_TICKETS);
    if (!sheet || sheet.getLastRow() < 2) return new Map();

    const data = sheet.getRange(2, COL.PNR, sheet.getLastRow() - 1, 1).getValues();
    const map  = new Map();
    data.forEach(function(r, i) {
      const pnr = String(r[0]).trim();
      if (pnr) map.set(pnr, i + 2); // +2 = 1-indexed + header
    });
    return map;
  } catch (e) {
    logError('getExistingPnrs', e);
    return new Map();
  }
}

// ─── Write ────────────────────────────────────────────────────────────────────

/**
 * Appends a new ticket row to the Tickets sheet.
 * @param {Object} ticket - Parsed ticket data object.
 * @returns {number} The sheet row number of the new row.
 */
function appendTicketRow(ticket) {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    let sheet   = ss.getSheetByName(SHEET_TICKETS);
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_TICKETS);
      sheet.appendRow(TICKETS_HEADERS);
      sheet.getRange(1, 1, 1, TICKETS_HEADERS.length)
           .setFontWeight('bold')
           .setBackground('#0D47A1')
           .setFontColor('#ffffff');
      sheet.setFrozenRows(1);
    }

    const rowId = ticket.rowId || generateId();
    const row = [
      false,                          // Checkbox
      ticket.pnr            || '',
      ticket.boardingDate   || '',
      ticket.boardingTime   || '',
      ticket.from           || '',
      ticket.fromCode       || '',
      ticket.to             || '',
      ticket.toCode         || '',
      ticket.trainNumber    || '',
      ticket.trainName      || '',
      ticket.ticketClass    || '',
      ticket.bookingStatus  || '',
      ticket.currentStatus  || '',
      ticket.passengers     || '',
      ticket.coach          || '',
      ticket.seat           || '',
      ticket.berth          || '',
      ticket.fileName       || '',
      ticket.fileId         || '',
      ticket.driveLink      || '',
      ticket.importDate     || formatDate(new Date()),
      rowId
    ];

    sheet.appendRow(row);
    const newRow = sheet.getLastRow();

    // Style: alternate row shading
    const bg = (newRow % 2 === 0) ? '#E3F2FD' : '#FFFFFF';
    sheet.getRange(newRow, 1, 1, TICKETS_HEADERS.length).setBackground(bg);

    // Checkbox in col 1
    sheet.getRange(newRow, 1).insertCheckboxes();

    logActivity('appendTicketRow', 'SUCCESS', ticket.fileName, 'PNR: ' + ticket.pnr + ' | Row: ' + newRow);
    return newRow;
  } catch (e) {
    logError('appendTicketRow', e, ticket.fileName || '');
    return -1;
  }
}

// ─── Update ───────────────────────────────────────────────────────────────────

/**
 * Updates an existing ticket row in-place by sheet row number.
 * @param {number} sheetRow - 1-indexed sheet row number.
 * @param {Object} ticket - New ticket data.
 */
function updateTicketRow(sheetRow, ticket) {
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_TICKETS);
    if (!sheet) return;

    const rowId = ticket.rowId || (sheet.getRange(sheetRow, COL.ROW_ID).getValue()) || generateId();

    const row = [
      sheet.getRange(sheetRow, COL.CHECKBOX).getValue(), // keep checkbox state
      ticket.pnr            || '',
      ticket.boardingDate   || '',
      ticket.boardingTime   || '',
      ticket.from           || '',
      ticket.fromCode       || '',
      ticket.to             || '',
      ticket.toCode         || '',
      ticket.trainNumber    || '',
      ticket.trainName      || '',
      ticket.ticketClass    || '',
      ticket.bookingStatus  || '',
      ticket.currentStatus  || '',
      ticket.passengers     || '',
      ticket.coach          || '',
      ticket.seat           || '',
      ticket.berth          || '',
      ticket.fileName       || '',
      ticket.fileId         || '',
      ticket.driveLink      || '',
      ticket.importDate     || formatDate(new Date()),
      rowId
    ];

    sheet.getRange(sheetRow, 1, 1, row.length).setValues([row]);
    logActivity('updateTicketRow', 'SUCCESS', ticket.fileName, 'Row ' + sheetRow + ' updated, PNR: ' + ticket.pnr);
  } catch (e) {
    logError('updateTicketRow', e, ticket.fileName || '');
  }
}

// ─── Delete ───────────────────────────────────────────────────────────────────

/**
 * Deletes ticket rows whose boarding date falls within [startDate, endDate].
 * @param {Date} startDate - Start of range (inclusive).
 * @param {Date} endDate - End of range (inclusive).
 * @param {boolean} [deleteFiles=false] - If true, also moves PDFs to Drive trash.
 * @returns {{deleted: number, filesMoved: number}}
 */
function deleteTicketsByDateRange(startDate, endDate, deleteFiles) {
  deleteFiles = deleteFiles || false;
  const result = { deleted: 0, filesMoved: 0 };
  try {
    const ss    = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_TICKETS);
    if (!sheet || sheet.getLastRow() < 2) return result;

    const lastRow = sheet.getLastRow();
    const data = sheet.getRange(2, 1, lastRow - 1, TICKETS_HEADERS.length).getDisplayValues();

    // Collect rows to delete (in reverse order so indices don't shift)
    const rowsToDelete = [];
    const fileIdsToTrash = [];

    data.forEach(function(row, i) {
      const dateStr = String(row[COL.BOARDING_DATE - 1] || '');
      const ticketDate = parseTicketDate(dateStr);
      if (!ticketDate) return;
      ticketDate.setHours(0, 0, 0, 0);
      if (ticketDate >= startDate && ticketDate <= endDate) {
        rowsToDelete.push(i + 2); // +2 for header + 0-index
        if (deleteFiles && row[COL.FILE_ID - 1]) {
          fileIdsToTrash.push(String(row[COL.FILE_ID - 1]));
        }
      }
    });

    // Delete sheet rows in reverse order
    for (let i = rowsToDelete.length - 1; i >= 0; i--) {
      sheet.deleteRow(rowsToDelete[i]);
      result.deleted++;
    }

    // Move files to trash
    fileIdsToTrash.forEach(function(fid) {
      try {
        DriveApp.getFileById(fid).setTrashed(true);
        result.filesMoved++;
      } catch (fe) {
        logError('deleteTicketsByDateRange', fe, fid);
      }
    });

    logActivity('deleteTicketsByDateRange', 'SUCCESS', '',
      'Deleted ' + result.deleted + ' rows' + (deleteFiles ? ', trashed ' + result.filesMoved + ' files' : ''));
  } catch (e) {
    logError('deleteTicketsByDateRange', e);
  }
  return result;
}

// ─── Stats ────────────────────────────────────────────────────────────────────

/**
 * Returns quick summary statistics for the dashboard.
 * @returns {{total: number, today: number, upcoming: number, past: number}}
 */
function getTicketStats() {
  try {
    const tickets = getTickets();
    const now = today();
    let todayCount = 0, upcoming = 0, past = 0;

    tickets.forEach(function(t) {
      const d = parseTicketDate(t.boardingDate);
      if (!d) return;
      d.setHours(0, 0, 0, 0);
      if (d.getTime() === now.getTime()) todayCount++;
      else if (d > now) upcoming++;
      else past++;
    });

    return { total: tickets.length, today: todayCount, upcoming: upcoming, past: past };
  } catch (e) {
    logError('getTicketStats', e);
    return { total: 0, today: 0, upcoming: 0, past: 0 };
  }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

/**
 * Converts a raw sheet row array to a ticket plain object.
 * @param {Array} row - The row values array.
 * @param {number} sheetRow - The 1-indexed sheet row number.
 * @returns {Object}
 */
function rowToObject(row, sheetRow) {
  const chk = row[COL.CHECKBOX - 1];
  return {
    sheetRow:      sheetRow,
    checked:       chk === true || String(chk).toUpperCase() === 'TRUE' || chk === 1,
    pnr:           String(row[COL.PNR - 1]     || '').trim(),
    boardingDate:  String(row[COL.BOARDING_DATE - 1] || '').trim(),
    boardingTime:  String(row[COL.BOARDING_TIME - 1] || '').trim(),
    from:          String(row[COL.FROM - 1]    || '').trim(),
    fromCode:      String(row[COL.FROM_CODE - 1] || '').trim(),
    to:            String(row[COL.TO - 1]      || '').trim(),
    toCode:        String(row[COL.TO_CODE - 1] || '').trim(),
    trainNumber:   String(row[COL.TRAIN_NUMBER - 1] || '').trim(),
    trainName:     String(row[COL.TRAIN_NAME - 1] || '').trim(),
    ticketClass:   String(row[COL.CLASS - 1]   || '').trim(),
    bookingStatus: String(row[COL.BOOKING_STATUS - 1] || '').trim(),
    currentStatus: String(row[COL.CURRENT_STATUS - 1] || '').trim(),
    passengers:    String(row[COL.PASSENGERS - 1] || '').trim(),
    coach:         String(row[COL.COACH - 1]   || '').trim(),
    seat:          String(row[COL.SEAT - 1]    || '').trim(),
    berth:         String(row[COL.BERTH - 1]   || '').trim(),
    fileName:      String(row[COL.FILE_NAME - 1] || '').trim(),
    fileId:        String(row[COL.FILE_ID - 1] || '').trim(),
    driveLink:     String(row[COL.DRIVE_LINK - 1] || '').trim(),
    importDate:    String(row[COL.IMPORT_DATE - 1] || '').trim(),
    rowId:         String(row[COL.ROW_ID - 1]  || '').trim(),
    isArchived:    (function() {
      const bDate = parseTicketDate(String(row[COL.BOARDING_DATE - 1] || ''));
      return bDate ? (bDate.getTime() < today().getTime()) : false;
    })()
  };
}

// ─── Contacts Sheet Management ────────────────────────────────────────────────

/**
 * Returns all saved contacts from the Contacts sheet.
 * @returns {Object[]}
 */
function getContacts() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(SHEET_CONTACTS);
    if (!sheet) {
      initAllSheets();
      sheet = ss.getSheetByName(SHEET_CONTACTS);
      if (!sheet) return [];
    }

    const lastRow = sheet.getLastRow();
    if (lastRow < 2) return [];

    const data = sheet.getRange(2, 1, lastRow - 1, CONTACTS_HEADERS.length).getDisplayValues();
    return data.map(function(r, idx) {
      return {
        id:        String(r[0] || '').trim(),
        name:      String(r[1] || '').trim(),
        phone:     String(r[2] || '').trim(),
        groupLink: String(r[3] || '').trim(),
        notes:     String(r[4] || '').trim(),
        created:   String(r[5] || '').trim(),
        sheetRow:  idx + 2
      };
    }).filter(function(c) { return c.name || c.phone || c.groupLink; });
  } catch (e) {
    logError('getContacts', e);
    return [];
  }
}

/**
 * Saves (inserts or updates) a contact in the Contacts sheet.
 * @param {Object} contact - {id, name, phone, groupLink, notes}
 * @returns {Object} Saved contact
 */
function saveContact(contact) {
  try {
    if (!contact || !contact.name) throw new Error('Contact name is required');
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(SHEET_CONTACTS);
    if (!sheet) {
      initAllSheets();
      sheet = ss.getSheetByName(SHEET_CONTACTS);
    }

    const id = contact.id || ('C_' + Date.now());
    const nowStr = formatDate(new Date());
    const rowData = [
      id,
      contact.name || '',
      contact.phone || '',
      contact.groupLink || '',
      contact.notes || '',
      contact.created || nowStr
    ];

    const lastRow = sheet.getLastRow();
    let foundRow = -1;
    if (lastRow >= 2) {
      const ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (let i = 0; i < ids.length; i++) {
        if (String(ids[i][0]).trim() === id) {
          foundRow = i + 2;
          break;
        }
      }
    }

    if (foundRow > 0) {
      sheet.getRange(foundRow, 1, 1, rowData.length).setValues([rowData]);
    } else {
      sheet.appendRow(rowData);
    }

    return {
      id: id,
      name: contact.name,
      phone: contact.phone || '',
      groupLink: contact.groupLink || '',
      notes: contact.notes || '',
      created: contact.created || nowStr
    };
  } catch (e) {
    logError('saveContact', e);
    throw e;
  }
}

/**
 * Deletes a contact by ID from the Contacts sheet.
 * @param {string} id - The contact ID.
 * @returns {boolean}
 */
function deleteContact(id) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_CONTACTS);
    if (!sheet || sheet.getLastRow() < 2) return false;

    const data = sheet.getRange(2, 1, sheet.getLastRow() - 1, 1).getValues();
    for (let i = 0; i < data.length; i++) {
      if (String(data[i][0]).trim() === String(id).trim()) {
        sheet.deleteRow(i + 2);
        return true;
      }
    }
    return false;
  } catch (e) {
    logError('deleteContact', e, id);
    return false;
  }
}

/**
 * Deletes old tickets where journey date is older than X days.
 * @param {number} daysOlderThan - Days cutoff (e.g. 15, 30, 60).
 * @param {boolean} deleteFiles - If true, trashes Google Drive PDFs as well.
 * @returns {{deleted: number, filesMoved: number}}
 */
function deleteOldTickets(daysOlderThan, deleteFiles) {
  const days = parseInt(daysOlderThan || 30, 10);
  const cutoff = today();
  cutoff.setDate(cutoff.getDate() - days);
  cutoff.setHours(23, 59, 59, 999);

  const startD = new Date(2000, 0, 1);
  return deleteTicketsByDateRange(startD, cutoff, deleteFiles);
}
