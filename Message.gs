/**
 * @fileoverview WhatsApp message generator for Railway Ticket Manager.
 *
 * Generates the exact formatted railway ticket message as specified.
 * Supports single and multi-ticket batch message generation.
 *
 * Output format:
 * ────────────────────────────────────────
 * 📌 TICKET DETAILS
 *
 * PNR: 8939333300
 * 12931 -ADI DOUBLE DECKR C
 * MUMBAI CENTRAL (MMCT) → VALSAD (-)
 * 24-07-2026 14:30:00 | CC
 *
 * 👥 Passengers:
 * 1. SANDEEP SHISHODI (52/Male) - CNF/C10L/21/WINDOW
 * ...
 *
 * click below to download full ticket
 * https://drive.google.com/...
 * ────────────────────────────────────────
 *
 * @version 1.0.0
 */

/**
 * Generates the formatted WhatsApp message for a single ticket.
 *
 * @param {Object} ticket - Ticket data object (from rowToObject or searchTickets).
 * @returns {string} The formatted message string.
 */
function generateMessage(ticket, customFooter) {
  try {
    const lines = [];

    lines.push('📌 TICKET DETAILS');
    lines.push('');

    // PNR
    lines.push('PNR: ' + (ticket.pnr || 'N/A'));

    // Train: "12931 -ADI DOUBLE DECKR C"
    const trainLine = buildTrainLine(ticket);
    if (trainLine) lines.push(trainLine);

    // Route: "MUMBAI CENTRAL (MMCT) → VALSAD (-)"
    const routeLine = buildRouteLine(ticket);
    if (routeLine) lines.push(routeLine);

    // Date + Time + Class: "24-07-2026 14:30:00 | CC"
    const dtLine = buildDateTimeLine(ticket);
    if (dtLine) lines.push(dtLine);

    // Passengers
    if (ticket.passengers) {
      lines.push('');
      lines.push('👥 Passengers:');
      const paxLines = ticket.passengers.split('\n');
      paxLines.forEach(function(p) {
        if (p.trim()) lines.push(p.trim());
      });
    }

    // Download link
    if (ticket.driveLink) {
      lines.push('');
      lines.push('click below to download full ticket');
      lines.push(ticket.driveLink);
    }

    // Booked By footer line
    const footer = (customFooter !== undefined ? customFooter : (ticket.bookedBy || getConfig('BOOKED_BY_FOOTER', 'ticket booked by Jigar - 9898393487'))).trim();
    if (footer) {
      lines.push('');
      lines.push(footer);
    }

    return lines.join('\n');
  } catch (e) {
    logError('generateMessage', e, ticket.fileName || '');
    return 'Error generating message: ' + e.message;
  }
}

/**
 * Generates messages for multiple tickets, separated by a divider.
 *
 * @param {Object[]} tickets - Array of ticket objects.
 * @returns {string} Combined formatted messages for all tickets.
 */
function generateBatchMessage(tickets, customFooter) {
  if (!tickets || tickets.length === 0) return '';
  const DIVIDER = '\n' + '─'.repeat(36) + '\n';
  return tickets.map(function(t) { return generateMessage(t, customFooter); }).join(DIVIDER);
}

/**
 * Generates a message for a ticket by its Row ID.
 * (Called by the API.)
 *
 * @param {string} rowId - The unique row ID from the Tickets sheet.
 * @param {string} [customFooter] - Optional custom footer override.
 * @returns {string} Formatted message or error string.
 */
function generateMessageByRowId(rowId, customFooter) {
  try {
    const ticket = getTicketByRowId(rowId);
    if (!ticket) return 'Ticket not found: ' + rowId;
    return generateMessage(ticket, customFooter);
  } catch (e) {
    logError('generateMessageByRowId', e, rowId);
    return 'Error: ' + e.message;
  }
}

/**
 * Generates a batch message for multiple tickets by their Row IDs.
 *
 * @param {string[]} rowIds - Array of row IDs.
 * @param {string} [customFooter] - Optional custom footer override.
 * @returns {string} Combined formatted messages.
 */
function generateBatchMessageByRowIds(rowIds, customFooter) {
  try {
    if (!rowIds || rowIds.length === 0) return '';
    const tickets = rowIds.map(function(id) {
      return getTicketByRowId(id);
    }).filter(Boolean);
    return generateBatchMessage(tickets, customFooter);
  } catch (e) {
    logError('generateBatchMessageByRowIds', e);
    return 'Error: ' + e.message;
  }
}

// ─── Line Builders ────────────────────────────────────────────────────────────

/**
 * Builds the train line: "12931 -ADI DOUBLE DECKR C"
 * @param {Object} t - Ticket object.
 * @returns {string}
 */
function buildTrainLine(t) {
  if (!t.trainNumber && !t.trainName) return '';
  if (t.trainNumber && t.trainName) return t.trainNumber + ' -' + t.trainName;
  return (t.trainNumber || t.trainName);
}

/**
 * Builds the route line: "MUMBAI CENTRAL (MMCT) → VALSAD (-)"
 * @param {Object} t - Ticket object.
 * @returns {string}
 */
function buildRouteLine(t) {
  const fromPart = buildStationPart(t.from, t.fromCode);
  const toPart   = buildStationPart(t.to,   t.toCode);
  if (!fromPart && !toPart) return '';
  return fromPart + ' → ' + toPart;
}

/**
 * Builds a station part: "MUMBAI CENTRAL (MMCT)" or just "MUMBAI CENTRAL"
 * @param {string} name - Full station name.
 * @param {string} code - Station code.
 * @returns {string}
 */
function buildStationPart(name, code) {
  if (!name && !code) return '';
  if (name && code) return name.toUpperCase() + ' (' + code.toUpperCase() + ')';
  return (name || code).toUpperCase();
}

/**
 * Builds the date/time/class line: "24-07-2026 14:30:00 | CC"
 * @param {Object} t - Ticket object.
 * @returns {string}
 */
function buildDateTimeLine(t) {
  const parts = [];
  if (t.boardingDate) parts.push(t.boardingDate);
  if (t.boardingTime) parts.push(t.boardingTime);
  const dtPart = parts.join(' ');
  if (dtPart && t.ticketClass) return dtPart + ' | ' + t.ticketClass;
  return dtPart || (t.ticketClass ? '| ' + t.ticketClass : '');
}
