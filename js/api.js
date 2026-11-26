/**
 * @fileoverview API client for Railway Ticket Manager PWA.
 * All communication with the Google Apps Script backend goes through this module.
 * @version 1.0.0
 */

const API = (() => {
  'use strict';

  const DEFAULT_GAS_URL = 'https://script.google.com/macros/s/AKfycbxdMW4SQEfXS0CW2nXOLRQihrgrOapIWU1oRkL8yISwlvOy6uFhgfzWF-q2hGQw-dAn/exec';

  /** @type {string} Web App URL (injected by Apps Script template) */
  let _webAppUrl = localStorage.getItem('rtm_gas_url') || DEFAULT_GAS_URL;

  /** @type {string|null} Current session token */
  let _token = null;

  /**
   * Initialises the API client.
   * @param {string} webAppUrl - The deployed Apps Script web app URL.
   */
  function init(webAppUrl) {
    _webAppUrl = webAppUrl || localStorage.getItem('rtm_gas_url') || DEFAULT_GAS_URL;
    _token = localStorage.getItem('rtm_token') || null;
  }

  /**
   * Sets the session token (after login).
   * @param {string} token
   */
  function setToken(token) {
    _token = token;
    if (token) localStorage.setItem('rtm_token', token);
    else        localStorage.removeItem('rtm_token');
  }

  /** @returns {string|null} Current token. */
  function getToken() { return _token; }

  /**
   * Core POST request to the Apps Script API.
   * @param {Object} body - The request body (must include `action`).
   * @returns {Promise<Object>} Parsed JSON response.
   * @throws {Error} On network failure or API error.
   */
  async function post(body) {
    if (!_webAppUrl) throw new Error('API not initialised — missing webAppUrl.');

    const payload = Object.assign({ token: _token }, body);

    const res = await fetch(_webAppUrl, {
      method:  'POST',
      headers: { 'Content-Type': 'text/plain' }, // Apps Script CORS requires text/plain
      body:    JSON.stringify(payload)
    });

    if (!res.ok) throw new Error('HTTP ' + res.status + ': ' + res.statusText);
    const json = await res.json();
    if (!json.success) throw new Error(json.message || 'API error');
    return json.data;
  }

  // ── Auth ──────────────────────────────────────────────────────────────────

  /** Attempts Google login. */
  async function loginGoogle() {
    const data = await post({ action: 'login_google' });
    if (data.success) setToken(data.token);
    return data;
  }

  /**
   * Attempts username/password login.
   * @param {string} username
   * @param {string} password
   */
  async function loginPassword(username, password) {
    const data = await post({ action: 'login_password', username, password });
    if (data.success) setToken(data.token);
    return data;
  }

  /** Logs out the current user. */
  async function logout() {
    await post({ action: 'logout' });
    setToken(null);
  }

  // ── Data ──────────────────────────────────────────────────────────────────

  /**
   * Searches tickets.
   * @param {Object} params - Search/filter parameters.
   */
  async function search(params) {
    return post({ action: 'search', params: params || {} });
  }

  /** Fetches the dashboard data payload. */
  async function dashboard() {
    return post({ action: 'dashboard' });
  }

  /** Fetches the WhatsApp message for one ticket. */
  async function getMessage(rowId, footer) {
    return post({ action: 'get_message', rowId, footer });
  }

  /** Fetches a batch WhatsApp message for multiple tickets. */
  async function getBatchMessage(rowIds, footer) {
    return post({ action: 'get_batch_message', rowIds, footer });
  }

  /** Gets ticket stats only. */
  async function getStats() {
    return post({ action: 'get_stats' });
  }

  /** Gets distinct values for a field (for filter dropdowns). */
  async function getDistinct(field) {
    return post({ action: 'get_distinct', field });
  }

  // ── Contacts & Settings ───────────────────────────────────────────────────

  /** Fetches contacts list. */
  async function getContacts() {
    return post({ action: 'get_contacts' });
  }

  /** Saves a contact (create or update). */
  async function saveContact(contact) {
    return post({ action: 'save_contact', contact });
  }

  /** Deletes a contact by ID. */
  async function deleteContact(id) {
    return post({ action: 'delete_contact', id });
  }

  /** Fetches settings (e.g. bookedByFooter). */
  async function getSettings() {
    return post({ action: 'get_settings' });
  }

  /** Saves settings. */
  async function saveSettings(settings) {
    return post({ action: 'save_settings', ...settings });
  }

  /** Deletes tickets older than X days. */
  async function deleteOldTickets(days, deleteFiles) {
    return post({ action: 'delete_old_tickets', days, deleteFiles: !!deleteFiles });
  }

  // ── Actions ───────────────────────────────────────────────────────────────

  /** Triggers a Drive folder scan. */
  async function scan() {
    return post({ action: 'scan' });
  }

  /** Toggles public/private sharing. */
  async function toggleSharing() {
    return post({ action: 'toggle_sharing' });
  }

  /**
   * Reparses a ticket from its file.
   * @param {string} fileId
   */
  async function reparse(fileId) {
    return post({ action: 'reparse', fileId });
  }

  /**
   * Deletes tickets by date range.
   * @param {string} dateFrom - DD-MM-YYYY
   * @param {string} dateTo   - DD-MM-YYYY
   * @param {boolean} deleteFiles
   */
  async function deleteRange(dateFrom, dateTo, deleteFiles) {
    return post({ action: 'delete_range', dateFrom, dateTo, deleteFiles: !!deleteFiles });
  }

  // ── System ────────────────────────────────────────────────────────────────

  /** Validates settings and returns result. */
  async function validateSettings() {
    return post({ action: 'validate_settings' });
  }

  /** Runs database repair. */
  async function repair() {
    return post({ action: 'repair' });
  }

  /** Finds duplicate PNRs. */
  async function findDuplicates() {
    return post({ action: 'find_duplicates' });
  }

  /** Backs up settings. */
  async function backup() {
    return post({ action: 'backup' });
  }

  // Public API
  return {
    init, setToken, getToken,
    loginGoogle, loginPassword, logout,
    search, dashboard, getMessage, getBatchMessage, getStats, getDistinct,
    getContacts, saveContact, deleteContact, getSettings, saveSettings, deleteOldTickets,
    scan, toggleSharing, reparse, deleteRange,
    validateSettings, repair, findDuplicates, backup
  };
})();
