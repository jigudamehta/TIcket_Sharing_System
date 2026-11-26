/**
 * @fileoverview Google Drive utilities for Railway Ticket Manager.
 * Handles folder file listing, public/private sharing toggle,
 * direct download URL generation, and folder operations.
 * @version 1.0.0
 */

// ─── File Listing ─────────────────────────────────────────────────────────────

/**
 * Returns all PDF files in the configured Drive folder.
 * @returns {GoogleAppsScript.Drive.File[]} Array of DriveApp File objects.
 */
function getPdfsInFolder() {
  try {
    const folderId = getConfig('DRIVE_FOLDER_ID', '');
    if (!folderId) throw new Error('DRIVE_FOLDER_ID is not configured in Settings.');

    const folder  = DriveApp.getFolderById(folderId);
    const files   = folder.getFiles();
    const pdfs    = [];

    while (files.hasNext()) {
      const file = files.next();
      if (file.getMimeType() === 'application/pdf') {
        pdfs.push(file);
      }
    }
    return pdfs;
  } catch (e) {
    logError('getPdfsInFolder', e);
    return [];
  }
}

/**
 * Returns metadata for all PDFs in the folder (lightweight — no file content).
 * @returns {Object[]} Array of {id, name, size, mimeType, createdDate, modifiedDate, downloadUrl}
 */
function getPdfMetadata() {
  try {
    const pdfs = getPdfsInFolder();
    return pdfs.map(function(f) {
      return {
        id:           f.getId(),
        name:         f.getName(),
        size:         f.getSize(),
        mimeType:     f.getMimeType(),
        createdDate:  formatDate(f.getDateCreated()),
        modifiedDate: formatDate(f.getLastUpdated()),
        downloadUrl:  getPdfDownloadUrl(f.getId()),
        viewUrl:      getPdfViewUrl(f.getId())
      };
    });
  } catch (e) {
    logError('getPdfMetadata', e);
    return [];
  }
}

// ─── URL Builders ─────────────────────────────────────────────────────────────

/**
 * Builds a direct download URL for a Drive file.
 * @param {string} fileId - The Google Drive file ID.
 * @returns {string} Direct download URL.
 */
function getPdfDownloadUrl(fileId) {
  return 'https://drive.google.com/uc?export=download&id=' + fileId;
}

/**
 * Builds a browser view URL for a Drive file.
 * @param {string} fileId - The Google Drive file ID.
 * @returns {string} View URL.
 */
function getPdfViewUrl(fileId) {
  return 'https://drive.google.com/file/d/' + fileId + '/view';
}

/**
 * Builds a shareable "Anyone with link" URL for a Drive file.
 * @param {string} fileId
 * @returns {string}
 */
function getPdfShareUrl(fileId) {
  return 'https://drive.google.com/file/d/' + fileId + '/view?usp=sharing';
}

// ─── Sharing Toggle ───────────────────────────────────────────────────────────

/**
 * Makes all PDFs in the configured Drive folder publicly accessible
 * to anyone with the link (VIEWER). Does not change file URLs.
 * @returns {{changed: number, errors: number}}
 */
function setFolderPublic() {
  const result = { changed: 0, errors: 0 };
  try {
    const pdfs = getPdfsInFolder();
    pdfs.forEach(function(file) {
      try {
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        result.changed++;
      } catch (fe) {
        logError('setFolderPublic', fe, file.getName());
        result.errors++;
      }
    });

    setConfig('PUBLIC_SHARING', 'ON');
    logActivity('setFolderPublic', 'SUCCESS', '',
      'Made ' + result.changed + ' files public (' + result.errors + ' errors)');
  } catch (e) {
    logError('setFolderPublic', e);
  }
  return result;
}

/**
 * Restricts all PDFs in the configured Drive folder to owner only.
 * @returns {{changed: number, errors: number}}
 */
function setFolderPrivate() {
  const result = { changed: 0, errors: 0 };
  try {
    const pdfs = getPdfsInFolder();
    pdfs.forEach(function(file) {
      try {
        file.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE);
        result.changed++;
      } catch (fe) {
        logError('setFolderPrivate', fe, file.getName());
        result.errors++;
      }
    });

    setConfig('PUBLIC_SHARING', 'OFF');
    logActivity('setFolderPrivate', 'SUCCESS', '',
      'Restricted ' + result.changed + ' files (' + result.errors + ' errors)');
  } catch (e) {
    logError('setFolderPrivate', e);
  }
  return result;
}

/**
 * Toggles sharing based on current PUBLIC_SHARING setting.
 * @returns {{action: string, changed: number, errors: number}}
 */
function toggleSharing() {
  try {
    const current = getConfig('PUBLIC_SHARING', 'OFF');
    if (current === 'ON') {
      const r = setFolderPrivate();
      return Object.assign({ action: 'PRIVATE' }, r);
    } else {
      const r = setFolderPublic();
      return Object.assign({ action: 'PUBLIC' }, r);
    }
  } catch (e) {
    logError('toggleSharing', e);
    return { action: 'ERROR', changed: 0, errors: 1 };
  }
}

// ─── File Text Extraction ─────────────────────────────────────────────────────

/**
 * Extracts raw text content from a PDF file using Google Drive's built-in
 * text extraction (converts to Google Doc temporarily).
 * @param {string} fileId - The Drive file ID of the PDF.
 * @returns {string} Extracted text, or empty string on failure.
 */
function extractPdfText(fileId) {
  try {
    const pdfFile = DriveApp.getFileById(fileId);
    const blob    = pdfFile.getBlob();

    // Insert as Google Doc to extract text
    const resource = {
      title:    'TMP_' + fileId,
      mimeType: 'application/vnd.google-apps.document'
    };
    const docFile = Drive.Files.insert(resource, blob, { convert: true });
    const docId   = docFile.id;

    // Get text from the Doc
    const doc  = DocumentApp.openById(docId);
    const text = doc.getBody().getText();

    // Clean up temp file
    DriveApp.getFileById(docId).setTrashed(true);

    return text;
  } catch (e) {
    logError('extractPdfText', e, fileId);
    return '';
  }
}

// ─── Folder Utilities ─────────────────────────────────────────────────────────

/**
 * Gets or creates a subfolder inside the configured main folder.
 * @param {string} name - Subfolder name.
 * @returns {GoogleAppsScript.Drive.Folder|null}
 */
function getOrCreateSubFolder(name) {
  try {
    const folderId = getConfig('DRIVE_FOLDER_ID', '');
    if (!folderId) return null;
    const parent = DriveApp.getFolderById(folderId);
    const it = parent.getFoldersByName(name);
    if (it.hasNext()) return it.next();
    return parent.createFolder(name);
  } catch (e) {
    logError('getOrCreateSubFolder', e, name);
    return null;
  }
}

/**
 * Verifies that the configured Drive folder ID is valid and accessible.
 * @returns {{valid: boolean, name: string, error: string}}
 */
function validateFolderAccess() {
  try {
    const folderId = getConfig('DRIVE_FOLDER_ID', '');
    if (!folderId) return { valid: false, name: '', error: 'DRIVE_FOLDER_ID not set in Settings' };
    const folder = DriveApp.getFolderById(folderId);
    return { valid: true, name: folder.getName(), error: '' };
  } catch (e) {
    return { valid: false, name: '', error: e.message };
  }
}
