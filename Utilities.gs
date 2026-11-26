/**
 * @fileoverview Shared utility functions, constants, and helpers for Railway Ticket Manager.
 * @version 1.0.0
 * @author Railway Ticket Manager
 */

// ─── Sheet Name Constants ─────────────────────────────────────────────────────

/** @const {string} Name of the main tickets sheet */
const SHEET_TICKETS = 'Tickets';

/** @const {string} Name of the settings configuration sheet */
const SHEET_SETTINGS = 'Settings';

/** @const {string} Name of the activity log sheet */
const SHEET_ACTIVITY_LOG = 'Activity Log';

/** @const {string} Name of the error log sheet */
const SHEET_ERROR_LOG = 'Error Log';

/** @const {string} Name of the contacts sheet */
const SHEET_CONTACTS = 'Contacts';

/** @const {string[]} Headers for the Contacts sheet */
const CONTACTS_HEADERS = ['ID', 'Name', 'Phone', 'GroupLink', 'Notes', 'Created'];

// ─── Ticket Column Index Map (1-based) ───────────────────────────────────────

/** @const {Object} Column index map for the Tickets sheet */
const COL = {
  CHECKBOX:       1,
  PNR:            2,
  BOARDING_DATE:  3,
  BOARDING_TIME:  4,
  FROM:           5,
  FROM_CODE:      6,
  TO:             7,
  TO_CODE:        8,
  TRAIN_NUMBER:   9,
  TRAIN_NAME:     10,
  CLASS:          11,
  BOOKING_STATUS: 12,
  CURRENT_STATUS: 13,
  PASSENGERS:     14,
  COACH:          15,
  SEAT:           16,
  BERTH:          17,
  FILE_NAME:      18,
  FILE_ID:        19,
  DRIVE_LINK:     20,
  IMPORT_DATE:    21,
  ROW_ID:         22
};

/** @const {string[]} Headers for the Tickets sheet (in order) */
const TICKETS_HEADERS = [
  '☑', 'PNR', 'Boarding Date', 'Boarding Time', 'From', 'From Code',
  'To', 'To Code', 'Train Number', 'Train Name', 'Class',
  'Booking Status', 'Current Status', 'Passengers', 'Coach', 'Seat',
  'Berth', 'File Name', 'File ID', 'Drive Link', 'Import Date', 'Row ID'
];

/** @const {string[]} Default Settings sheet keys and values */
const DEFAULT_SETTINGS = [
  ['DRIVE_FOLDER_ID',         ''],
  ['PUBLIC_SHARING',          'OFF'],
  ['PASSENGER_SEPARATOR',     '\n'],
  ['USERNAME',                'admin'],
  ['PASSWORD',                'admin123'],
  ['ALLOWED_ACCOUNTS',        ''],
  ['WEB_APP_URL',             ''],
  ['DEPLOYMENT_ID',           ''],
  ['SCAN_INTERVAL_MORNING',   '5'],
  ['SCAN_INTERVAL_AFTERNOON', '30'],
  ['TATKAL_START',            '08:45'],
  ['TATKAL_END',              '11:30'],
  ['CURRENT_VERSION',         '1.0.0'],
  ['LAST_UPDATED',            ''],
  ['LAST_SCAN_TIME',          ''],
  ['MAX_FILES_PER_SCAN',      '50'],
  ['OCR_ENABLED',             'ON'],
  ['LOG_RETENTION_DAYS',      '30'],
  ['BOOKED_BY_FOOTER',        'ticket booked by Jigar - 9898393487']
];

// ─── Config ───────────────────────────────────────────────────────────────────

/**
 * Reads a configuration value from the Settings sheet.
 * @param {string} key - The setting key name.
 * @param {*} [defaultValue=''] - Value to return if key is not found.
 * @returns {string} The setting value, or defaultValue.
 */
function getConfig(key, defaultValue) {
  if (defaultValue === undefined) defaultValue = '';
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_SETTINGS);
    if (!sheet) return defaultValue;
    const data = sheet.getDataRange().getValues();
    for (let i = 0; i < data.length; i++) {
      if (String(data[i][0]).trim() === key) {
        const val = String(data[i][1]).trim();
        return val !== '' ? val : defaultValue;
      }
    }
    return defaultValue;
  } catch (e) {
    return defaultValue;
  }
}

/**
 * Writes a configuration value to the Settings sheet.
 * If the key already exists, its value is updated in-place.
 * If not found, a new row is appended.
 * @param {string} key - The setting key name.
 * @param {string} value - The value to store.
 */
function setConfig(key, value) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_SETTINGS);
    if (!sheet) return;
    const data = sheet.getDataRange().getValues();
    for (let i = 0; i < data.length; i++) {
      if (String(data[i][0]).trim() === key) {
        sheet.getRange(i + 1, 2).setValue(value);
        return;
      }
    }
    sheet.appendRow([key, value]);
  } catch (e) {
    console.error('setConfig error for key "' + key + '":', e);
  }
}

/**
 * Returns all Settings as a plain key-value object.
 * @returns {Object.<string, string>}
 */
function getAllConfig() {
  const result = {};
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sheet = ss.getSheetByName(SHEET_SETTINGS);
    if (!sheet) return result;
    const data = sheet.getDataRange().getValues();
    data.forEach(function(row) {
      if (row[0]) result[String(row[0]).trim()] = String(row[1]).trim();
    });
  } catch (e) {
    console.error('getAllConfig error:', e);
  }
  return result;
}

// ─── Logging ──────────────────────────────────────────────────────────────────

/**
 * Appends a row to the Activity Log sheet.
 * @param {string} fn - The function or action name.
 * @param {string} result - Short result summary (SUCCESS / SKIPPED / etc).
 * @param {string} [file=''] - File name or ID involved in the action.
 * @param {string} [details=''] - Any extra detail or note.
 */
function logActivity(fn, result, file, details) {
  file = file || '';
  details = details || '';
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(SHEET_ACTIVITY_LOG);
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_ACTIVITY_LOG);
      sheet.appendRow(['Time', 'Function', 'Result', 'File', 'Details']);
      sheet.getRange(1, 1, 1, 5).setFontWeight('bold').setBackground('#4CAF50').setFontColor('#ffffff');
    }
    sheet.appendRow([new Date(), fn, result, file, details]);
  } catch (e) {
    console.error('logActivity error:', e);
  }
}

/**
 * Appends a row to the Error Log sheet.
 * @param {string} fn - The function where the error occurred.
 * @param {Error|string} error - The error object or message.
 * @param {string} [file=''] - File name or ID involved, if any.
 */
function logError(fn, error, file) {
  file = file || '';
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    let sheet = ss.getSheetByName(SHEET_ERROR_LOG);
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_ERROR_LOG);
      sheet.appendRow(['Time', 'Function', 'Error', 'File', 'Stack']);
      sheet.getRange(1, 1, 1, 5).setFontWeight('bold').setBackground('#F44336').setFontColor('#ffffff');
    }
    const msg = (error && error.message) ? error.message : String(error);
    const stack = (error && error.stack) ? error.stack : '';
    sheet.appendRow([new Date(), fn, msg, file, stack]);
  } catch (e) {
    console.error('logError error:', e);
  }
}

// ─── Sheet Initialisation ─────────────────────────────────────────────────────

/**
 * Ensures all required sheets exist with correct headers.
 * Called on first run / repair.
 */
function initAllSheets() {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();

    // Settings sheet
    let settings = ss.getSheetByName(SHEET_SETTINGS);
    if (!settings) {
      settings = ss.insertSheet(SHEET_SETTINGS);
      settings.appendRow(['Key', 'Value', 'Description']);
      settings.getRange(1, 1, 1, 3).setFontWeight('bold').setBackground('#1565C0').setFontColor('#ffffff');
      DEFAULT_SETTINGS.forEach(function(pair) { settings.appendRow(pair); });
      logActivity('initAllSheets', 'CREATED', 'Settings', 'Settings sheet initialised with defaults');
    }

    // Tickets sheet
    let tickets = ss.getSheetByName(SHEET_TICKETS);
    if (!tickets) {
      tickets = ss.insertSheet(SHEET_TICKETS);
      tickets.appendRow(TICKETS_HEADERS);
      const headerRange = tickets.getRange(1, 1, 1, TICKETS_HEADERS.length);
      headerRange.setFontWeight('bold').setBackground('#0D47A1').setFontColor('#ffffff');
      tickets.setFrozenRows(1);
      logActivity('initAllSheets', 'CREATED', 'Tickets', 'Tickets sheet initialised');
    }

    // Activity Log sheet
    let actLog = ss.getSheetByName(SHEET_ACTIVITY_LOG);
    if (!actLog) {
      actLog = ss.insertSheet(SHEET_ACTIVITY_LOG);
      actLog.appendRow(['Time', 'Function', 'Result', 'File', 'Details']);
      actLog.getRange(1, 1, 1, 5).setFontWeight('bold').setBackground('#4CAF50').setFontColor('#ffffff');
    }

    // Error Log sheet
    let errLog = ss.getSheetByName(SHEET_ERROR_LOG);
    if (!errLog) {
      errLog = ss.insertSheet(SHEET_ERROR_LOG);
      errLog.appendRow(['Time', 'Function', 'Error', 'File', 'Stack']);
      errLog.getRange(1, 1, 1, 5).setFontWeight('bold').setBackground('#F44336').setFontColor('#ffffff');
    }

    // Contacts sheet
    let contacts = ss.getSheetByName(SHEET_CONTACTS);
    if (!contacts) {
      contacts = ss.insertSheet(SHEET_CONTACTS);
      contacts.appendRow(CONTACTS_HEADERS);
      const cHeader = contacts.getRange(1, 1, 1, CONTACTS_HEADERS.length);
      cHeader.setFontWeight('bold').setBackground('#00897B').setFontColor('#ffffff');
      contacts.setFrozenRows(1);
      logActivity('initAllSheets', 'CREATED', 'Contacts', 'Contacts sheet initialised');
    }

    SpreadsheetApp.getUi().alert('✅ All sheets initialised successfully!');
  } catch (e) {
    logError('initAllSheets', e);
    SpreadsheetApp.getUi().alert('❌ Error initialising sheets: ' + e.message);
  }
}

// ─── Date / Time Helpers ──────────────────────────────────────────────────────

/**
 * Formats a Date as DD-MM-YYYY.
 * @param {Date} date
 * @returns {string}
 */
function formatDate(date) {
  if (!date || !(date instanceof Date) || isNaN(date.getTime())) return '';
  const d = String(date.getDate()).padStart(2, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return d + '-' + m + '-' + date.getFullYear();
}

/**
 * Formats a Date as HH:MM:SS.
 * @param {Date} date
 * @returns {string}
 */
function formatTime(date) {
  if (!date || !(date instanceof Date) || isNaN(date.getTime())) return '';
  const h = String(date.getHours()).padStart(2, '0');
  const m = String(date.getMinutes()).padStart(2, '0');
  const s = String(date.getSeconds()).padStart(2, '0');
  return h + ':' + m + ':' + s;
}

/**
 * Returns today's Date at midnight (for comparisons).
 * @returns {Date}
 */
function today() {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}

/**
 * Parses a date string in various railway ticket formats.
 * Supports: DD-MM-YYYY, DD/MM/YYYY, YYYY-MM-DD.
 * @param {string} str - The date string.
 * @returns {Date|null}
 */
function parseTicketDate(str) {
  if (!str) return null;
  str = String(str).trim();
  // DD-MM-YYYY or DD/MM/YYYY
  let m = str.match(/^(\d{2})[-\/](\d{2})[-\/](\d{4})/);
  if (m) return new Date(parseInt(m[3]), parseInt(m[2]) - 1, parseInt(m[1]));
  // YYYY-MM-DD
  m = str.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return new Date(parseInt(m[1]), parseInt(m[2]) - 1, parseInt(m[3]));
  // DD-MMM-YYYY (e.g., 20-Jul-2026 or 20/Jul/2026)
  m = str.match(/^(\d{2})[-\/]([A-Za-z]{3,4})[-\/](\d{4})/);
  if (m) {
    const months = {
      jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
      jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11
    };
    const monthName = m[2].toLowerCase().substr(0, 3);
    const monthIndex = months[monthName] !== undefined ? months[monthName] : 0;
    return new Date(parseInt(m[3]), monthIndex, parseInt(m[1]));
  }
  return null;
}

// ─── String Helpers ───────────────────────────────────────────────────────────

/**
 * Generates a unique ticket row ID.
 * @returns {string} e.g. "T1721234567890_AB3XY1"
 */
function generateId() {
  return 'T' + Date.now() + '_' + Math.random().toString(36).substr(2, 6).toUpperCase();
}

/**
 * Cleans a string: trims whitespace and collapses internal spaces.
 * @param {string} str
 * @returns {string}
 */
function cleanStr(str) {
  return String(str || '').trim().replace(/\s+/g, ' ');
}

/**
 * Converts a string to Title Case.
 * @param {string} str
 * @returns {string}
 */
function toTitleCase(str) {
  return String(str || '').toLowerCase().replace(/\b\w/g, function(c) { return c.toUpperCase(); });
}

/**
 * Returns true if the string is a valid 10-digit PNR.
 * @param {string} pnr
 * @returns {boolean}
 */
function isValidPnr(pnr) {
  return /^\d{10}$/.test(String(pnr || '').trim());
}

/**
 * Escapes special characters for use in a RegExp.
 * @param {string} str
 * @returns {string}
 */
function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// ─── API Response Helper ──────────────────────────────────────────────────────

/**
 * Creates a JSON ContentService response for doGet / doPost endpoints.
 * @param {boolean} success - Whether the request succeeded.
 * @param {*} data - The response payload.
 * @param {string} [message=''] - Optional human-readable message.
 * @returns {GoogleAppsScript.Content.TextOutput}
 */
function jsonResponse(success, data, message) {
  message = message || '';
  const payload = JSON.stringify({ success: success, data: data, message: message });
  return ContentService.createTextOutput(payload)
    .setMimeType(ContentService.MimeType.JSON);
}

/**
 * Converts a time string "HH:MM" to total minutes from midnight.
 * @param {string} timeStr
 * @returns {number}
 */
function timeToMin(timeStr) {
  const parts = String(timeStr || '0:0').split(':');
  return parseInt(parts[0], 10) * 60 + parseInt(parts[1] || '0', 10);
}
