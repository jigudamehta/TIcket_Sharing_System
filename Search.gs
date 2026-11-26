/**
 * @fileoverview Search and filter engine for Railway Ticket Manager.
 *
 * Supports universal text search across all ticket fields,
 * plus advanced filters: date range, PNR, train, passenger, from, to, class, coach.
 *
 * All search is case-insensitive. Multiple filters are applied with AND logic.
 *
 * @version 1.0.0
 */

/**
 * Searches and filters tickets based on a query string and filter parameters.
 *
 * @param {Object} params - Search parameters.
 * @param {string} [params.query=''] - Universal search query (searches all fields).
 * @param {string} [params.pnr=''] - Exact PNR filter.
 * @param {string} [params.passenger=''] - Passenger name substring filter.
 * @param {string} [params.train=''] - Train number or name substring filter.
 * @param {string} [params.from=''] - Source station code or name filter.
 * @param {string} [params.to=''] - Destination station code or name filter.
 * @param {string} [params.ticketClass=''] - Class code filter (CC, SL, 3A, etc.).
 * @param {string} [params.coach=''] - Coach label filter (e.g. C10L).
 * @param {string} [params.dateFrom=''] - Start date filter (DD-MM-YYYY).
 * @param {string} [params.dateTo=''] - End date filter (DD-MM-YYYY).
 * @param {number} [params.limit=200] - Max results to return.
 * @returns {{tickets: Object[], total: number, filtered: number}}
 */
function searchTickets(params) {
  params = params || {};
  const query      = (params.query      || '').trim().toLowerCase();
  const pnr        = (params.pnr        || '').trim();
  const passenger  = (params.passenger  || '').trim().toLowerCase();
  const train      = (params.train      || '').trim().toLowerCase();
  const from       = (params.from       || '').trim().toLowerCase();
  const to         = (params.to         || '').trim().toLowerCase();
  const cls        = (params.ticketClass|| '').trim().toUpperCase();
  const coach      = (params.coach      || '').trim().toUpperCase();
  const dateFrom   = params.dateFrom    || '';
  const dateTo     = params.dateTo      || '';
  const bookingFilter = (params.bookingFilter || '').trim().toLowerCase(); // 'today' | 'yesterday'
  const archiveFilter = (params.archiveFilter || 'all').trim().toLowerCase(); // 'active' | 'archived' | 'all'
  const limit      = parseInt(params.limit || 500, 10);

  try {
    const allTickets = getTickets();
    const total      = allTickets.length;
    const dateFromD  = parseTicketDate(dateFrom);
    const dateToD    = parseTicketDate(dateTo);
    if (dateToD) dateToD.setHours(23, 59, 59, 999);

    const now = today();
    const yday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const todayStr = formatDate(now);
    const ydayStr = formatDate(yday);

    const filtered = allTickets.filter(function(t) {
      // ── Archive status filter ───────────────────────────────────────────
      if (archiveFilter === 'active' && t.isArchived) return false;
      if (archiveFilter === 'archived' && !t.isArchived) return false;

      // ── Booking Date Filter (Import / Folder Save Date) ──────────────────
      if (bookingFilter === 'today') {
        const impD = parseTicketDate(t.importDate);
        if (!impD) return false;
        if (formatDate(impD) !== todayStr) return false;
      } else if (bookingFilter === 'yesterday') {
        const impD = parseTicketDate(t.importDate);
        if (!impD) return false;
        if (formatDate(impD) !== ydayStr) return false;
      }
      // ── Universal query ──────────────────────────────────────────────────
      if (query) {
        const searchable = [
          t.pnr, t.from, t.fromCode, t.to, t.toCode,
          t.trainNumber, t.trainName, t.ticketClass,
          t.passengers, t.coach, t.boardingDate, t.fileName
        ].join(' ').toLowerCase();
        if (!searchable.includes(query)) return false;
      }

      // ── PNR exact match ──────────────────────────────────────────────────
      if (pnr && t.pnr !== pnr) return false;

      // ── Passenger name substring ─────────────────────────────────────────
      if (passenger && !t.passengers.toLowerCase().includes(passenger)) return false;

      // ── Train number or name ─────────────────────────────────────────────
      if (train && !(t.trainNumber.toLowerCase().includes(train) ||
                     t.trainName.toLowerCase().includes(train))) return false;

      // ── From station ─────────────────────────────────────────────────────
      if (from && !(t.from.toLowerCase().includes(from) ||
                    t.fromCode.toLowerCase().includes(from))) return false;

      // ── To station ───────────────────────────────────────────────────────
      if (to && !(t.to.toLowerCase().includes(to) ||
                  t.toCode.toLowerCase().includes(to))) return false;

      // ── Class ────────────────────────────────────────────────────────────
      if (cls && t.ticketClass.toUpperCase() !== cls) return false;

      // ── Coach ────────────────────────────────────────────────────────────
      if (coach && !t.coach.toUpperCase().includes(coach)) return false;

      // ── Date range ───────────────────────────────────────────────────────
      if (dateFromD || dateToD) {
        const ticketD = parseTicketDate(t.boardingDate);
        if (!ticketD) return false;
        if (dateFromD && ticketD < dateFromD) return false;
        if (dateToD   && ticketD > dateToD)   return false;
      }

      return true;
    });

    return {
      tickets:  filtered.slice(0, limit),
      total:    total,
      filtered: filtered.length
    };
  } catch (e) {
    logError('searchTickets', e);
    return { tickets: [], total: 0, filtered: 0 };
  }
}

/**
 * Returns tickets for today's boarding date only.
 * @returns {Object[]}
 */
function getTodaysTickets() {
  const todayStr = formatDate(today());
  return searchTickets({ dateFrom: todayStr, dateTo: todayStr }).tickets;
}

/**
 * Returns upcoming tickets (boarding date >= today).
 * @param {number} [days=30] - How many days ahead to look.
 * @returns {Object[]}
 */
function getUpcomingTickets(days) {
  days = days || 30;
  const from = formatDate(today());
  const toD  = new Date();
  toD.setDate(toD.getDate() + days);
  const to = formatDate(toD);
  return searchTickets({ dateFrom: from, dateTo: to }).tickets;
}

/**
 * Returns all distinct values for a given field (for filter dropdown population).
 * @param {string} field - The ticket field name (e.g. 'ticketClass', 'fromCode').
 * @returns {string[]} Sorted unique values.
 */
function getDistinctValues(field) {
  try {
    const tickets = getTickets();
    const values  = new Set();
    tickets.forEach(function(t) {
      const v = String(t[field] || '').trim();
      if (v) values.add(v);
    });
    return Array.from(values).sort();
  } catch (e) {
    logError('getDistinctValues', e, field);
    return [];
  }
}

/**
 * Finds duplicate PNRs in the sheet.
 * @returns {Object[]} Array of {pnr, rows: [rowNums], count} for duplicates.
 */
function findDuplicates() {
  try {
    const tickets = getTickets();
    const pnrMap  = {};
    tickets.forEach(function(t) {
      if (!t.pnr) return;
      if (!pnrMap[t.pnr]) pnrMap[t.pnr] = [];
      pnrMap[t.pnr].push(t.sheetRow);
    });
    return Object.entries(pnrMap)
      .filter(function(e) { return e[1].length > 1; })
      .map(function(e) { return { pnr: e[0], rows: e[1], count: e[1].length }; });
  } catch (e) {
    logError('findDuplicates', e);
    return [];
  }
}
