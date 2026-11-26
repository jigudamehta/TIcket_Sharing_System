/**
 * @fileoverview IRCTC/Railway PDF parser for Railway Ticket Manager.
 *
 * Extracts all 19 ticket fields from PDF text using configurable regex patterns.
 * Supports multiple PDF layouts (IRCTC web, Tatkal, 3rd-party portals like Aireo).
 * Also parses from the filename convention: FROM_TO_PNR - NAMES.pdf
 *
 * Extraction priority:
 *  1. Full PDF text parsing (direct text extraction)
 *  2. OCR text parsing (if text extraction fails)
 *  3. Filename-based parsing (PNR, route, passenger names only)
 *
 * @version 1.0.0
 */

// ─── Patterns ─────────────────────────────────────────────────────────────────

/** @const {RegExp} Matches 10-digit PNR */
var RE_PNR = /\b(\d{10})\b/;

/** @const {RegExp} Matches train number (4–5 digits) */
var RE_TRAIN_NUMBER = /\b(\d{4,5})\b/;

/** @const {RegExp[]} Patterns for boarding date (multiple formats) */
var RE_DATE_PATTERNS = [
  /\b(\d{2}[-\/]\d{2}[-\/]\d{4})\b/,   // DD-MM-YYYY or DD/MM/YYYY
  /\b(\d{4}[-\/]\d{2}[-\/]\d{2})\b/,   // YYYY-MM-DD
  /(\d{2}[-\s]\w{3}[-\s]\d{4})/i        // 24 Jul 2026
];

/** @const {RegExp} Matches HH:MM or HH:MM:SS time */
var RE_TIME = /\b(\d{2}:\d{2}(?::\d{2})?)\b/;

/** @const {RegExp} Matches train class codes */
var RE_CLASS = /\b(SL|3A|2A|1A|CC|EC|2S|FC|3E|GN)\b/i;

/** @const {RegExp} Matches Indian station codes (2-4 uppercase letters) */
var RE_STATION_CODE = /\b([A-Z]{2,5})\b/;

/** @const {RegExp} Booking/Current status */
var RE_STATUS = /\b(CNF|WL|RAC|PQWL|GNWL|RLWL|CAN|REGRET)\b/i;

/**
 * Coach pattern: e.g. C10L, S9, B4, A1, H1
 * @const {RegExp}
 */
var RE_COACH = /\b([A-Z]\d+[A-Z]?)\b/;

// ─── Main Entry Point ─────────────────────────────────────────────────────────

/**
 * Parses a railway ticket PDF: first tries text extraction, then OCR.
 *
 * @param {GoogleAppsScript.Drive.File} driveFile - The Drive PDF file.
 * @returns {Object} Parsed ticket data object.
 */
function parseTicketFile(driveFile) {
  const fileId   = driveFile.getId();
  const fileName = driveFile.getName();

  try {
    logActivity('parseTicketFile', 'START', fileName, 'Attempting PDF text extraction');

    // Step 1: Direct text extraction via Drive conversion
    let text = extractPdfText(fileId);

    // Step 2: OCR fallback
    if (!text || text.trim().length < 30) {
      logActivity('parseTicketFile', 'OCR_FALLBACK', fileName, 'Text extraction yielded < 30 chars, trying OCR');
      return ocrParseTicket(fileId, fileName);
    }

    // Step 3: Parse the text
    const ticket = parseTicketText(text, fileName);
    ticket.fileId    = fileId;
    ticket.fileName  = fileName;
    ticket.driveLink = getPdfShareUrl(fileId);
    ticket.importDate = ticket.importDate || formatDate(new Date());
    ticket.rowId      = ticket.rowId || generateId();

    logActivity('parseTicketFile', 'SUCCESS', fileName, 'PNR: ' + (ticket.pnr || 'N/A'));
    return ticket;
  } catch (e) {
    logError('parseTicketFile', e, fileName);
    return ocrParseTicket(fileId, fileName);
  }
}

/**
 * Parses raw text (from PDF or OCR) into a structured ticket object.
 * This is the core extraction engine.
 *
 * @param {string} text - The raw PDF/OCR text.
 * @param {string} [fileName=''] - Original filename (used as supplementary data source).
 * @returns {Object} Ticket data object.
 */
function parseTicketText(text, fileName) {
  fileName = fileName || '';
  const t = {
    pnr:           '',
    boardingDate:  '',
    boardingTime:  '',
    from:          '',
    fromCode:      '',
    to:            '',
    toCode:        '',
    trainNumber:   '',
    trainName:     '',
    ticketClass:   '',
    bookingStatus: '',
    currentStatus: '',
    passengers:    '',
    coach:         '',
    seat:          '',
    berth:         '',
    fileName:      fileName,
    fileId:        '',
    driveLink:     '',
    importDate:    formatDate(new Date()),
    rowId:         generateId(),
    ocrUsed:       false,
    parseFailed:   false
  };

  try {
    const lines = text.split(/\r?\n/).map(function(l) { return l.trim(); }).filter(Boolean);

    // ── PNR ─────────────────────────────────────────────────────────────────
    t.pnr = extractPnr(text);

    // ── Train Number + Name ──────────────────────────────────────────────────
    const trainInfo = extractTrainInfo(text, lines);
    t.trainNumber = trainInfo.number;
    t.trainName   = trainInfo.name;

    // ── Date + Time ──────────────────────────────────────────────────────────
    const dateTime = extractDateTime(text, lines);
    t.boardingDate = dateTime.date;
    t.boardingTime = dateTime.time;

    // ── Stations (From / To) ─────────────────────────────────────────────────
    const stations = extractStations(text, lines);
    t.from     = stations.from;
    t.fromCode = stations.fromCode;
    t.to       = stations.to;
    t.toCode   = stations.toCode;

    // ── Class ────────────────────────────────────────────────────────────────
    t.ticketClass = extractClass(text);

    // ── Booking / Current Status ─────────────────────────────────────────────
    const status = extractStatus(text);
    t.bookingStatus = status.booking;
    t.currentStatus = status.current;

    // ── Passengers ───────────────────────────────────────────────────────────
    const passengerData = extractPassengers(text, lines);
    t.passengers = passengerData.formatted;
    t.coach      = passengerData.coach;
    t.seat       = passengerData.seat;
    t.berth      = passengerData.berth;

    // Validate station codes. If invalid, reset them so filename fallback can run
    if (!isValidStationCode(t.fromCode)) { t.from = ''; t.fromCode = ''; }
    if (!isValidStationCode(t.toCode))   { t.to = '';   t.toCode = ''; }

    // ── Supplement missing fields from filename ───────────────────────────────
    const fnData = parseFilename(fileName);
    if (!t.pnr      && fnData.pnr)  t.pnr      = fnData.pnr;
    if (!t.from     && fnData.from) { t.from = fnData.from; t.fromCode = fnData.from; }
    if (!t.to       && fnData.to)   { t.to = fnData.to;     t.toCode = fnData.to; }
    if (!t.passengers && fnData.passengerStr) t.passengers = fnData.passengerStr;

  } catch (e) {
    logError('parseTicketText', e, fileName);
    t.parseFailed = true;
  }

  return t;
}

// ─── Field Extractors ─────────────────────────────────────────────────────────

/**
 * Extracts the 10-digit PNR from text.
 * Tries explicit "PNR:" label first, then bare 10-digit number.
 * @param {string} text
 * @returns {string}
 */
function extractPnr(text) {
  // "PNR No:", "PNR:", "PNR Number:" etc.
  let m = text.match(/PNR\s*(?:No\.?|Number)?[:\s#]+(\d{10})/i);
  if (m) return m[1];
  // Bare 10-digit number (first occurrence)
  m = text.match(/\b(\d{10})\b/);
  return m ? m[1] : '';
}

/**
 * Extracts train number and name.
 * @param {string} text
 * @param {string[]} lines
 * @returns {{number: string, name: string}}
 */
function extractTrainInfo(text, lines) {
  const result = { number: '', name: '' };

  // Pattern: "12931 -ADI DOUBLE DECKR C" or "12931 / ADI DOUBLE DECKR"
  const m = text.match(/\b(\d{4,5})\s*[-\/]\s*([A-Z][A-Z0-9 &'-]{2,40})/);
  if (m) {
    result.number = m[1];
    result.name   = cleanStr(m[2]);
    return result;
  }

  // Pattern: "Train No: 12931" followed by "Train Name: ..."
  const noM = text.match(/Train\s*(?:No\.?|Number)[:\s]+(\d{4,5})/i);
  if (noM) result.number = noM[1];

  const nmM = text.match(/Train\s*Name[:\s]+([A-Z][A-Z0-9 &'-]{2,40})/i);
  if (nmM) result.name = cleanStr(nmM[1]);

  // Fallback: look for lone 5-digit number in lines
  if (!result.number) {
    for (let i = 0; i < lines.length; i++) {
      const lm = lines[i].match(/^\s*(\d{5})\s*$/);
      if (lm) { result.number = lm[1]; break; }
    }
  }

  return result;
}

/**
 * Extracts boarding date and departure time.
 * @param {string} text
 * @param {string[]} lines
 * @returns {{date: string, time: string}}
 */
function extractDateTime(text, lines) {
  const result = { date: '', time: '' };

  // Look specifically for "Departure* HH:MM DD-MMM-YYYY" (e.g. Departure* 08:17 20-Jul-2026)
  const depMatch = text.match(/Depart(?:ure)?\*?\s*(\d{2}:\d{2}(?::\d{2})?)\s+(\d{2}-[A-Za-z]{3}-\d{4})/i);
  if (depMatch) {
    result.time = depMatch[1];
    result.date = depMatch[2];
    return result;
  }

  // Common label patterns supporting both DD-MM-YYYY and DD-MMM-YYYY
  const dateLabels = ['Boarding Date', 'Date of Journey', 'Travel Date', 'Departure Date', 'Journey Date'];
  for (let i = 0; i < dateLabels.length; i++) {
    const re = new RegExp(dateLabels[i] + '[:\\s]+([\\d]{2}[-\\/](?:\\d{2}|[A-Za-z]{3})[-\\/][\\d]{4})', 'i');
    const m = text.match(re);
    if (m) { result.date = m[1]; break; }
  }

  // Time labels
  const timeLabels = ['Departure', 'Dep.', 'Time', 'Boarding Time'];
  for (let i = 0; i < timeLabels.length; i++) {
    const re = new RegExp(timeLabels[i] + '[:\\s]+(\\d{2}:\\d{2}(?::\\d{2})?)', 'i');
    const m = text.match(re);
    if (m) { result.time = m[1]; break; }
  }

  // Fallback: pattern like "24-07-2026 14:30:00" or "20-Jul-2026 08:17"
  if (!result.date || !result.time) {
    const combined = text.match(/(\d{2}[-\/](?:\d{2}|[A-Za-z]{3})[-\/]\d{4})\s+(\d{2}:\d{2}(?::\d{2})?)/i);
    if (combined) {
      if (!result.date) result.date = combined[1];
      if (!result.time) result.time = combined[2];
    }
  }

  // Final date fallback: first date in text
  if (!result.date) {
    const m = text.match(/\b(\d{2}[-\/](?:\d{2}|[A-Za-z]{3})[-\/]\d{4})\b/i);
    if (m) result.date = m[1];
  }

  // Final time fallback: first HH:MM:SS or HH:MM
  if (!result.time) {
    const m = text.match(/\b(\d{2}:\d{2}(?::\d{2})?)\b/);
    if (m) result.time = m[1];
  }

  return result;
}

/**
 * Extracts source and destination station names and codes.
 * @param {string} text
 * @param {string[]} lines
 * @returns {{from: string, fromCode: string, to: string, toCode: string}}
 */
function extractStations(text, lines) {
  const result = { from: '', fromCode: '', to: '', toCode: '' };

  // Strategy 1: Look for all occurrences of "STATION (CODE)" horizontally
  const matches = [];
  const regex = /([A-Z][A-Z0-9\s\.\-]{1,30})\s*\(([A-Z]{2,5})\)/gi;
  let match;
  while ((match = regex.exec(text)) !== null) {
    const code = match[2].toUpperCase();
    const name = cleanStationName(match[1]);
    if (isValidStationCode(code) && isValidStationName(name)) {
      matches.push({
        name: name,
        code: code
      });
    }
  }

  if (matches.length >= 2) {
    result.from     = matches[0].name;
    result.fromCode = matches[0].code;
    
    // If we have 3 matches (Booked From, Boarding At, To), use the 3rd one as destination
    // If we have 2 matches, use the 2nd one as destination
    const toIndex   = matches.length >= 3 ? 2 : 1;
    result.to       = matches[toIndex].name;
    result.toCode   = matches[toIndex].code;
    return result;
  }

  // Fallback Strategy 2: Pattern: "MUMBAI CENTRAL (MMCT) → VALSAD (-)" or "MUMBAI CENTRAL(MMCT) to VALSAD(VSD)"
  const arrow = text.match(/([A-Z ]+?)\s*\(([A-Z\-]{2,5})\)\s*[→\-–>to]+\s*([A-Z ]+?)\s*\(([A-Z\-]{2,5})\)/);
  if (arrow && isValidStationCode(arrow[2]) && isValidStationCode(arrow[4])) {
    result.from     = cleanStr(arrow[1]);
    result.fromCode = arrow[2].toUpperCase();
    result.to       = cleanStr(arrow[3]);
    result.toCode   = arrow[4].toUpperCase();
    return result;
  }

  // Fallback Strategy 3: "From: ... to: ..."
  const fromM = text.match(/From[:\s]+([A-Z][A-Z ]{2,30})/i);
  const toM   = text.match(/To[:\s]+([A-Z][A-Z ]{2,30})/i);
  if (fromM) result.from = cleanStr(fromM[1]);
  if (toM)   result.to   = cleanStr(toM[1]);

  // Try to get codes from station codes pattern
  const codes = text.match(/\b([A-Z]{3,5})\s*(?:→|\-|to)\s*([A-Z]{3,5})\b/);
  if (codes && isValidStationCode(codes[1]) && isValidStationCode(codes[2])) {
    if (!result.fromCode) result.fromCode = codes[1].toUpperCase();
    if (!result.toCode)   result.toCode   = codes[2].toUpperCase();
  }

  // Fallback Strategy 4: Tab-separated format (IRCTC Tejas/Tatkal PDF)
  // Row looks like: ... SURAT \t ST \t ... \t MUMBAI CENTRAL \t MMCT \t ...
  // Detect consecutive STATION_NAME \t STATION_CODE pairs
  if (!result.fromCode || !result.toCode) {
    const tabParts = text.split(/\t/);
    const staPairs = [];
    for (let i = 0; i < tabParts.length - 1; i++) {
      const name = tabParts[i].trim().replace(/^[\s\S]*\n/, '').trim(); // last word/phrase of segment
      const code = tabParts[i + 1].trim().toUpperCase();
      if (/^[A-Z]{2,5}$/.test(code) && isValidStationCode(code) && /^[A-Z][A-Z ]{1,30}$/.test(name) && isValidStationName(name)) {
        staPairs.push({ name: name, code: code });
      }
    }
    if (staPairs.length >= 2 && !result.fromCode) {
      result.from     = staPairs[0].name;
      result.fromCode = staPairs[0].code;
      result.to       = staPairs[staPairs.length - 1].name;
      result.toCode   = staPairs[staPairs.length - 1].code;
    } else if (staPairs.length >= 1 && result.fromCode && !result.toCode) {
      // We have a from already; pick the first non-matching pair as to
      for (let j = 0; j < staPairs.length; j++) {
        if (staPairs[j].code !== result.fromCode) {
          result.to     = staPairs[j].name;
          result.toCode = staPairs[j].code;
          break;
        }
      }
    }
  }

  return result;
}

/**
 * Extracts ticket class.
 * @param {string} text
 * @returns {string}
 */
function extractClass(text) {
  // "Class: CC" or "CC Coach" or standalone class code
  const labelled = text.match(/Class[:\s]+([A-Z0-9]{1,3})/i);
  if (labelled) {
    const c = labelled[1].toUpperCase();
    if (/^(SL|3A|2A|1A|CC|EC|2S|FC|3E|GN)$/.test(c)) return c;
  }
  const standalone = text.match(/\b(SL|3A|2A|1A|CC|EC|2S|FC|3E|GN)\b/);
  return standalone ? standalone[1].toUpperCase() : '';
}

/**
 * Extracts booking and current statuses.
 * @param {string} text
 * @returns {{booking: string, current: string}}
 */
function extractStatus(text) {
  const result = { booking: '', current: '' };

  const bookM = text.match(/Booking\s*Status[:\s]+(CNF|WL\d*|RAC\/?\d*|PQWL\/?\d*|GNWL\/?\d*|CAN|REGRET)/i);
  if (bookM) result.booking = bookM[1].toUpperCase();

  const currM = text.match(/Current\s*Status[:\s]+(CNF|WL\d*|RAC\/?\d*|PQWL\/?\d*|GNWL\/?\d*|CAN|REGRET)/i);
  if (currM) result.current = currM[1].toUpperCase();

  // Fallback: find CNF / WL / RAC
  if (!result.booking) {
    const m = text.match(/\b(CNF|WL\d*|RAC\/?\d*|PQWL\/?\d*|GNWL\/?\d*|CAN|REGRET)\b/i);
    if (m) result.booking = m[1].toUpperCase();
  }
  if (!result.current) {
    result.current = result.booking;
  }

  return result;
}

/**
 * Extracts passenger list and formats it per the WhatsApp message spec.
 * Format per passenger: "NAME (AGE/Gender) - STATUS/COACH/SEAT/BERTH"
 *
 * @param {string} text
 * @param {string[]} lines
 * @returns {{formatted: string, coach: string, seat: string, berth: string, passengers: Object[]}}
 */
function extractPassengers(text, lines) {
  const result = { formatted: '', coach: '', seat: '', berth: '', passengers: [] };

  try {
    // ── Strategy 1: IRCTC standard passenger table ────────────────────────────
    // Pattern in PDF text: rows with Sno, Name, Age, Gender, Coach, Seat, Quota
    // Look for numbered passenger entries
    const passengerBlock = extractPassengerBlock(text, lines);
    if (passengerBlock.length > 0) {
      result.passengers = passengerBlock;
      result.formatted  = formatPassengers(passengerBlock);
      
      // Combine details for all passengers
      const coaches = passengerBlock.map(function(p) { return p.coach; }).filter(Boolean);
      const seats   = passengerBlock.map(function(p) { return p.seat; }).filter(Boolean);
      const berths  = passengerBlock.map(function(p) { return p.berth; }).filter(Boolean);
      
      // Deduplicate coaches if they are all identical (e.g. B4, B4 -> B4)
      const uniqueCoaches = [];
      coaches.forEach(function(c) {
        if (!uniqueCoaches.includes(c)) uniqueCoaches.push(c);
      });
      
      result.coach = uniqueCoaches.join(', ');
      result.seat  = seats.join(', ');
      result.berth = berths.join(', ');
      return result;
    }
  } catch (e) {
    logError('extractPassengers', e);
  }

  return result;
}

/**
 * Parses the passenger table block from text.
 * Handles multi-line passenger rows in IRCTC PDF text.
 *
 * @param {string} text
 * @param {string[]} lines
 * @returns {Object[]} Array of passenger objects.
 */
function extractPassengerBlock(text, lines) {
  const passengers = [];

  // Pattern 1a: IRCTC Tejas/EC/Tatkal format with catering column
  // Row: "1. SALONI 32 F VEG CNF/E3/31/AISLE"  or "1. SALONI 32 F VEG CNF/E3/31/WINDOW SIDE"
  // Catering (VEG/NVEG/N/A) is optional between gender and status
  const PAX_RE_EC = /(\d+)\.?\s+([A-Z][A-Z\s\.]{1,30}?)\s+(\d{1,3})\s+(Male|Female|M|F)\s+(?:NVEG|VEG|N\/A)?\s*(CNF|WL\d*|RAC\/?[\d]*|CAN)\s*\/\s*([A-Z]\d+[A-Z]?)\s*\/\s*(\d{1,3})\s*\/\s*([A-Z][A-Z ]{0,20})/gi;

  let match;
  while ((match = PAX_RE_EC.exec(text)) !== null) {
    passengers.push({
      index:  parseInt(match[1], 10),
      name:   cleanStr(match[2]),
      age:    parseInt(match[3], 10),
      gender: normaliseGender(match[4]),
      status: match[5].toUpperCase(),
      coach:  match[6].toUpperCase(),
      seat:   match[7],
      berth:  cleanStr(match[8]).toUpperCase()
    });
  }

  // Pattern 1b: Standard IRCTC format WITHOUT catering column, with optional coach/seat/berth
  // Row: "1. AMIN HAMID 32 Male CNF/B4/34/MB"
  if (passengers.length === 0) {
    const PAX_RE = /(\d+)\.?\s+([A-Z][A-Z\s\.]{2,30}?)\s+(\d{1,3})\s+(Male|Female|M|F)\s+(CNF|WL\d*|RAC\/?[\d]*|CAN)\/?([A-Z]\d+[A-Z]?)?\/?(\d{1,3})?\/?([A-Z]+)?/gi;
    while ((match = PAX_RE.exec(text)) !== null) {
      passengers.push({
        index:  parseInt(match[1], 10),
        name:   cleanStr(match[2]),
        age:    parseInt(match[3], 10),
        gender: normaliseGender(match[4]),
        status: (match[5] || '').toUpperCase(),
        coach:  (match[6] || '').toUpperCase(),
        seat:   match[7] || '',
        berth:  (match[8] || '').toUpperCase()
      });
    }
  }

  // Pattern 2: WhatsApp-style lines already in text (e.g. re-parsed from shared message)
  if (passengers.length === 0) {
    const WA_RE = /(\d+)\.\s+([A-Z][A-Z\s\.]+?)\s+\((\d+)\/(Male|Female)\)\s*[-–]\s*([\w\/]+)/gi;
    while ((match = WA_RE.exec(text)) !== null) {
      const parts = match[5].split('/');
      passengers.push({
        index:  parseInt(match[1], 10),
        name:   cleanStr(match[2]),
        age:    parseInt(match[3], 10),
        gender: match[4],
        status: parts[0] || '',
        coach:  parts[1] || '',
        seat:   parts[2] || '',
        berth:  parts[3] || ''
      });
    }
  }

  // Pattern 3: Name-only rows (Tejas/EC format - no age/gender inline)
  // e.g. tab-separated: "1. SALONI KETAN" ... with status/coach on different part of text
  if (passengers.length === 0) {
    const NAME_ONLY_RE = /(\d+)\.?\s+([A-Z][A-Z\s\.]{2,35})(?=[\t\n\r]|$)/gm;
    const nameMatches = [];
    while ((match = NAME_ONLY_RE.exec(text)) !== null) {
      const nm = cleanStr(match[2]);
      // Filter out garbage like train names, station names
      if (nm && nm.split(' ').length <= 6 && !/\d/.test(nm)) {
        nameMatches.push({ index: parseInt(match[1], 10), name: nm, matchEnd: match.index + match[0].length });
      }
    }
    // For each name found, look for associated coach/seat/berth nearby
    // Try to find tab-separated: STATUS \t COACH \t SEAT \t BERTH pattern after each name
    const DETAIL_RE = /\b(CNF|WL\d*|RAC\/?\d*|CAN)\/?([A-Z]\d+[A-Z]?)?\/?(\d{1,3})?\/?([A-Z]+)?/gi;
    const detailMatches = [];
    while ((match = DETAIL_RE.exec(text)) !== null) {
      detailMatches.push({
        pos:    match.index,
        status: (match[1] || '').toUpperCase(),
        coach:  (match[2] || '').toUpperCase(),
        seat:   match[3] || '',
        berth:  (match[4] || '').toUpperCase()
      });
    }
    // Also try standalone coach+seat pattern: C1/12/WINDOW or B4/34/MB
    const COACH_RE = /\b([A-Z]\d+[A-Z]?)\/(\d{1,3})\/([A-Z]+)\b/g;
    const coachMatches = [];
    while ((match = COACH_RE.exec(text)) !== null) {
      coachMatches.push({ pos: match.index, coach: match[1].toUpperCase(), seat: match[2], berth: match[3].toUpperCase() });
    }
    nameMatches.forEach(function(nm, idx) {
      // Find the nearest detail that comes after this name
      const nextNamePos = nameMatches[idx + 1] ? nameMatches[idx + 1].matchEnd : text.length;
      let bestDetail = null;
      for (let d = 0; d < detailMatches.length; d++) {
        if (detailMatches[d].pos >= nm.matchEnd && detailMatches[d].pos <= nextNamePos) {
          bestDetail = detailMatches[d];
          break;
        }
      }
      let bestCoach = null;
      for (let c = 0; c < coachMatches.length; c++) {
        if (coachMatches[c].pos >= nm.matchEnd && coachMatches[c].pos <= nextNamePos) {
          bestCoach = coachMatches[c];
          break;
        }
      }
      passengers.push({
        index:  nm.index,
        name:   nm.name,
        age:    0,
        gender: '',
        status: bestDetail ? bestDetail.status : '',
        coach:  bestCoach ? bestCoach.coach : (bestDetail ? bestDetail.coach : ''),
        seat:   bestCoach ? bestCoach.seat  : (bestDetail ? bestDetail.seat  : ''),
        berth:  bestCoach ? bestCoach.berth : (bestDetail ? bestDetail.berth : '')
      });
    });
  }

  return passengers;
}

/**
 * Formats passenger array into the WhatsApp-ready multi-line string.
 * Each line: "N. NAME (AGE/Gender) - STATUS/COACH/SEAT/BERTH"
 *
 * @param {Object[]} passengers
 * @returns {string}
 */
function formatPassengers(passengers) {
  return passengers.map(function(p, i) {
    const idx   = p.index || (i + 1);
    const parts = [p.status, p.coach, p.seat, p.berth].filter(Boolean).join('/');
    // Only include (age/gender) if at least one is known
    const meta  = (p.age || p.gender) ? ' (' + [p.age || '', p.gender || ''].filter(Boolean).join('/') + ')' : '';
    return idx + '. ' + p.name + meta + (parts ? ' - ' + parts : '');
  }).join('\n');
}

// ─── Filename Parser ──────────────────────────────────────────────────────────

/**
 * Parses the filename convention: FROM_TO_PNR - NAME1_NAME2_NAME3.pdf
 * Examples:
 *   MMCT_ST_8251100109 - HRITI KOTHARI_PRATIMA KOLEKAR.pdf
 *   VG_SC_8831849655 - AMIN HAMID_NEVINA HAMID.pdf
 *   8939333300.pdf
 *
 * @param {string} fileName
 * @returns {{from: string, to: string, pnr: string, passengers: string[], passengerStr: string}}
 */
function parseFilename(fileName) {
  const result = { from: '', to: '', pnr: '', passengers: [], passengerStr: '' };
  if (!fileName) return result;

  // Remove extension
  const base = fileName.replace(/\.pdf$/i, '').trim();

  // Pattern: FROM_TO_PNR - NAMES (or FROM_TO_PNR - NAMES)
  const fullM = base.match(/^([A-Z]{2,5})_([A-Z]{2,5})_(\d{10})\s*[-–]\s*(.+)$/i);
  if (fullM) {
    result.from  = fullM[1].toUpperCase();
    result.to    = fullM[2].toUpperCase();
    result.pnr   = fullM[3];
    const names  = fullM[4].split('_').map(function(n) { return cleanStr(n); });
    result.passengers  = names;
    result.passengerStr = names.map(function(n, i) {
      return (i + 1) + '. ' + n;
    }).join('\n');
    return result;
  }

  // Pattern: PNR only (e.g. 8939333300.pdf)
  const pnrOnly = base.match(/^(\d{10})$/);
  if (pnrOnly) {
    result.pnr = pnrOnly[1];
    return result;
  }

  // Pattern: FROM_TO_PNR (no names)
  const shortM = base.match(/^([A-Z]{2,5})_([A-Z]{2,5})_(\d{10})$/i);
  if (shortM) {
    result.from = shortM[1].toUpperCase();
    result.to   = shortM[2].toUpperCase();
    result.pnr  = shortM[3];
  }

  return result;
}

// ─── Normalisation Helpers ────────────────────────────────────────────────────

/**
 * Normalises a gender string to "Male" or "Female".
 * @param {string} g
 * @returns {string}
 */
function normaliseGender(g) {
  if (!g) return '';
  const upper = g.toUpperCase();
  if (upper === 'M' || upper === 'MALE')   return 'Male';
  if (upper === 'F' || upper === 'FEMALE') return 'Female';
  return g;
}

/**
 * Normalises a date string to DD-MM-YYYY format.
 * Input can be DD/MM/YYYY or DD-MM-YYYY.
 * @param {string} str
 * @returns {string}
 */
function normaliseDateStr(str) {
  if (!str) return '';
  return str.replace(/\//g, '-');
}

/**
 * Public wrapper: tests the parser on a Drive file and returns the result.
 * Used by the Admin panel "Parser Test" feature.
 * @param {string} fileId
 * @returns {Object}
 */
function testParser(fileId) {
  try {
    const file = DriveApp.getFileById(fileId);
    return parseTicketFile(file);
  } catch (e) {
    logError('testParser', e, fileId);
    return { error: e.message };
  }
}

/**
 * DIAGNOSTIC: Dumps raw extracted text + parsed result for a file, by filename search.
 * Run this from the Apps Script editor to debug unknown PDF formats.
 *
 * Usage: In GAS editor, open the Run menu, select dumpRawTextByName,
 *        then check the Execution Log for full raw text + parsed fields.
 *
 * Change SEARCH_NAME below to match part of the filename to debug.
 */
function dumpRawTextByName() {
  const SEARCH_NAME = 'SALONI KETAN'; // ← change to part of filename

  try {
    const folderId = getConfig('DRIVE_FOLDER_ID', '');
    if (!folderId) { Logger.log('ERROR: DRIVE_FOLDER_ID not configured'); return; }

    const folder = DriveApp.getFolderById(folderId);
    const files  = folder.getFiles();
    let found    = null;

    while (files.hasNext()) {
      const f = files.next();
      if (f.getName().toUpperCase().includes(SEARCH_NAME.toUpperCase())) {
        found = f;
        break;
      }
    }

    if (!found) { Logger.log('File not found containing: ' + SEARCH_NAME); return; }

    Logger.log('=== FILE: ' + found.getName() + ' ===');

    // Raw text
    const rawText = extractPdfText(found.getId());
    Logger.log('=== RAW TEXT (' + rawText.length + ' chars) ===\n' + rawText);

    // Parsed result
    const parsed = parseTicketText(rawText, found.getName());
    Logger.log('=== PARSED RESULT ===');
    Logger.log('PNR:         ' + parsed.pnr);
    Logger.log('Date:        ' + parsed.boardingDate);
    Logger.log('Time:        ' + parsed.boardingTime);
    Logger.log('From:        ' + parsed.from + ' (' + parsed.fromCode + ')');
    Logger.log('To:          ' + parsed.to   + ' (' + parsed.toCode + ')');
    Logger.log('Train:       ' + parsed.trainNumber + ' - ' + parsed.trainName);
    Logger.log('Class:       ' + parsed.ticketClass);
    Logger.log('Status:      ' + parsed.bookingStatus);
    Logger.log('Passengers:\n' + parsed.passengers);
    Logger.log('Coach:       ' + parsed.coach);
    Logger.log('Seat:        ' + parsed.seat);
    Logger.log('Berth:       ' + parsed.berth);
  } catch (e) {
    Logger.log('ERROR: ' + e.message + '\n' + e.stack);
  }
}

/**
 * Validates whether a station code is a valid Indian Railways station code.
 * Excludes common acronyms and system keywords.
 * @param {string} code
 * @returns {boolean}
 */
function isValidStationCode(code) {
  if (!code) return false;
  const c = code.trim().toUpperCase();
  if (!/^[A-Z]{2,5}$/.test(c)) return false;
  const blacklist = [
    'ROAD', 'SIDE', 'LIST', 'INFO', 'DATE', 'TIME', 'PAGE', 'PNR', 'CNF', 'WL', 'RAC', 'CAN', 
    'SNO', 'AGE', 'SEX', 'MALE', 'FEME', 'HTML', 'HTTP', 'TO', 'FROM', 'VIA', 
    'ERS', 'IRCTC', 'IST', 'HRS', 'PT', 'DEP', 'ARR', 'CLASS', 'TRAIN', 'NO', 'NAME',
    'GENDER', 'STATUS', 'COACH', 'SEAT', 'BERTH', 'QUOTA', 'AC', 'CC', 'EC', 'SL', '2S', 'GN'
  ];
  return !blacklist.includes(c);
}

/**
 * Validates whether a matched station name contains garbage words.
 * @param {string} name
 * @returns {boolean}
 */
function isValidStationName(name) {
  if (!name) return false;
  const n = name.trim().toUpperCase();
  const blacklist = ['ELECTRONIC', 'RESERVATION', 'SLIP', 'NORMAL', 'USER', 'INDIAN', 'RAILWAYS', 'IRCTC', 'WELCOME', 'TICKET', 'CLASS', 'QUOTA', 'PASSENGER', 'ACRONYMS', 'WAITLIST', 'DEP.', 'DEPARTURE', 'ARRIVAL'];
  for (let i = 0; i < blacklist.length; i++) {
    if (n.includes(blacklist[i])) return false;
  }
  return true;
}

/**
 * Cleans prefix words (like Booked, From, To) from station names.
 * @param {string} name
 * @returns {string}
 */
function cleanStationName(name) {
  if (!name) return '';
  let words = name.trim().split(/\s+/);
  const ignore = [
    'FROM', 'TO', 'BOOKED', 'BOARDING', 'AT', 'START', 'DATE', 'ARRIVAL', 'DEPARTURE', 
    'INDIAAI', 'AIAI', 'ACRONYMS', 'WAITLIST', 'BOOK', 'TICKET', 'VIA', 'ROUTE',
    'AAI', 'IAI'
  ];
  while (words.length > 0 && ignore.includes(words[0].toUpperCase())) {
    words.shift();
  }
  return words.join(' ');
}
