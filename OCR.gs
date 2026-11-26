/**
 * @fileoverview OCR fallback for Railway Ticket Manager.
 *
 * When the PDF text parser cannot extract structured data, this module
 * uses Google Drive's native OCR (PDF → Google Doc conversion) to retrieve
 * the raw text, then re-runs the parser on the OCR output.
 *
 * Requires the Drive API v2 Advanced Service to be enabled in the
 * Apps Script project (Resources → Advanced Google Services → Drive API).
 *
 * @version 1.0.0
 */

/**
 * Attempts to extract text from a PDF using Google Drive OCR.
 * The PDF is temporarily copied as a Google Doc, text is read, then the Doc is deleted.
 *
 * @param {string} fileId - The Google Drive file ID of the PDF.
 * @returns {string} The OCR-extracted text, or empty string on failure.
 */
function ocrExtractText(fileId) {
  let tempDocId = null;
  try {
    if (getConfig('OCR_ENABLED', 'ON') !== 'ON') {
      logActivity('ocrExtractText', 'SKIPPED', fileId, 'OCR disabled in Settings');
      return '';
    }

    const pdfFile = DriveApp.getFileById(fileId);
    const blob    = pdfFile.getBlob().setContentType('application/pdf');

    // Insert blob as Google Doc (triggers Drive OCR engine)
    const metadata = {
      title:    'OCR_TMP_' + fileId,
      mimeType: 'application/vnd.google-apps.document'
    };
    const result = Drive.Files.insert(metadata, blob, { convert: true, ocr: true });
    tempDocId = result.id;

    Utilities.sleep(2000); // Give Drive a moment to complete OCR

    const doc  = DocumentApp.openById(tempDocId);
    const text = doc.getBody().getText();

    logActivity('ocrExtractText', 'SUCCESS', fileId,
      'OCR extracted ' + text.length + ' characters');
    return text;
  } catch (e) {
    logError('ocrExtractText', e, fileId);
    return '';
  } finally {
    // Always clean up the temp Doc
    if (tempDocId) {
      try { DriveApp.getFileById(tempDocId).setTrashed(true); } catch (ce) {}
    }
  }
}

/**
 * Full OCR pipeline: extract text, then pass to parser.
 * Returns the parsed ticket object (same shape as parseTicketText).
 *
 * @param {string} fileId   - Google Drive PDF file ID.
 * @param {string} fileName - Original filename (used for filename-based parsing).
 * @returns {Object} Parsed ticket data (may be partial if OCR also fails).
 */
function ocrParseTicket(fileId, fileName) {
  try {
    logActivity('ocrParseTicket', 'START', fileName, 'Beginning OCR extraction');

    const text = ocrExtractText(fileId);
    if (!text || text.trim().length < 20) {
      logActivity('ocrParseTicket', 'FAILED', fileName, 'OCR returned insufficient text');
      return buildEmptyTicket(fileId, fileName);
    }

    // Re-run the parser on OCR text
    const parsed = parseTicketText(text, fileName);
    parsed.ocrUsed = true;

    logActivity('ocrParseTicket', 'SUCCESS', fileName,
      'OCR parse complete. PNR: ' + (parsed.pnr || 'N/A'));
    return parsed;
  } catch (e) {
    logError('ocrParseTicket', e, fileName);
    return buildEmptyTicket(fileId, fileName);
  }
}

/**
 * Returns a minimal ticket skeleton when all extraction methods fail.
 * This ensures a row is still written so the file is not re-scanned.
 *
 * @param {string} fileId
 * @param {string} fileName
 * @returns {Object}
 */
function buildEmptyTicket(fileId, fileName) {
  // Try to extract what we can from filename pattern: FROM_TO_PNR - NAMES.pdf
  const fnData = parseFilename(fileName);
  return {
    pnr:           fnData.pnr           || '',
    boardingDate:  '',
    boardingTime:  '',
    from:          fnData.from          || '',
    fromCode:      fnData.from          || '',
    to:            fnData.to            || '',
    toCode:        fnData.to            || '',
    trainNumber:   '',
    trainName:     '',
    ticketClass:   '',
    bookingStatus: 'UNKNOWN',
    currentStatus: 'PARSE_FAILED',
    passengers:    fnData.passengerStr  || '',
    coach:         '',
    seat:          '',
    berth:         '',
    fileName:      fileName,
    fileId:        fileId,
    driveLink:     getPdfShareUrl(fileId),
    importDate:    formatDate(new Date()),
    rowId:         generateId(),
    ocrUsed:       true,
    parseFailed:   true
  };
}
