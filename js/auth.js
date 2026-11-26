/**
 * @fileoverview Authentication module for Railway Ticket Manager PWA.
 * Manages session state, login/logout flow, and redirects.
 * @version 1.0.0
 */

const Auth = (() => {
  'use strict';

  const TOKEN_KEY = 'rtm_token';
  const EMAIL_KEY = 'rtm_email';

  /** @returns {string|null} Stored session token. */
  function getToken() {
    return localStorage.getItem(TOKEN_KEY);
  }

  /** @returns {string} Stored user email or 'User'. */
  function getEmail() {
    return localStorage.getItem(EMAIL_KEY) || 'User';
  }

  /** @returns {boolean} Whether user appears to be logged in. */
  function isLoggedIn() {
    return !!getToken();
  }

  /**
   * Saves login result to localStorage.
   * @param {Object} result - {token, email}
   */
  function saveSession(result) {
    localStorage.setItem(TOKEN_KEY, result.token || '');
    localStorage.setItem(EMAIL_KEY, result.email || '');
    API.setToken(result.token);
  }

  /**
   * Clears session data and redirects to login.
   */
  function clearSession() {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(EMAIL_KEY);
    API.setToken(null);
  }

  /**
   * Redirects to login page if not authenticated.
   * Called on app startup.
   */
  function requireLogin() {
    if (!isLoggedIn()) {
      window.location.href = '?page=login';
    }
  }

  /**
   * Logs in with username/password.
   * @param {string} username
   * @param {string} password
   * @returns {Promise<{success: boolean, message: string}>}
   */
  async function loginPassword(username, password) {
    try {
      const result = await API.loginPassword(username, password);
      if (result.success) {
        saveSession(result);
        return { success: true, message: result.message };
      }
      return { success: false, message: result.message || 'Login failed.' };
    } catch (e) {
      return { success: false, message: e.message };
    }
  }

  /**
   * Logs in via Google (requires page to be served by Apps Script).
   * @returns {Promise<{success: boolean, message: string}>}
   */
  async function loginGoogle() {
    try {
      const result = await API.loginGoogle();
      if (result.success) {
        saveSession(result);
        return { success: true, message: result.message };
      }
      return { success: false, message: result.message || 'Google login failed.' };
    } catch (e) {
      return { success: false, message: e.message };
    }
  }

  /**
   * Logs out and clears session.
   */
  async function logout() {
    try { await API.logout(); } catch (e) { /* ignore network errors on logout */ }
    clearSession();
    window.location.href = '?page=login';
  }

  return { getToken, getEmail, isLoggedIn, requireLogin, loginPassword, loginGoogle, logout, saveSession };
})();
