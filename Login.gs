/**
 * @fileoverview Authentication module for Railway Ticket Manager.
 *
 * Supports two login methods:
 *  1. Google OAuth (checks if the active user's email is in ALLOWED_ACCOUNTS)
 *  2. Username / Password (credentials stored in Settings sheet)
 *
 * Sessions are stored in Script Properties (server-side, per-script).
 * Passwords are stored as plain text in Settings (as per PRD requirement).
 * No roles. No session timeout.
 *
 * @version 1.0.0
 */

// ─── Session Management ───────────────────────────────────────────────────────

const SESSION_KEY_PREFIX = 'SESSION_';

/**
 * Creates a new session token and stores it in Script Properties.
 * @param {string} email - The authenticated user's email.
 * @returns {string} The generated session token.
 */
function createSession(email) {
  const token = generateId();
  const props = PropertiesService.getScriptProperties();
  props.setProperty(SESSION_KEY_PREFIX + token, JSON.stringify({
    email:     email,
    createdAt: new Date().toISOString()
  }));
  logActivity('createSession', 'SUCCESS', '', 'Session created for: ' + email);
  return token;
}

/**
 * Validates a session token. Returns the session data if valid, null otherwise.
 * @param {string} token
 * @returns {{email: string, createdAt: string}|null}
 */
function validateSession(token) {
  if (!token) return null;
  try {
    const props = PropertiesService.getScriptProperties();
    const raw   = props.getProperty(SESSION_KEY_PREFIX + token);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

/**
 * Invalidates (deletes) a session token.
 * @param {string} token
 */
function destroySession(token) {
  if (!token) return;
  try {
    const props = PropertiesService.getScriptProperties();
    props.deleteProperty(SESSION_KEY_PREFIX + token);
    logActivity('destroySession', 'SUCCESS', '', 'Session token revoked');
  } catch (e) {
    logError('destroySession', e);
  }
}

// ─── Authentication Methods ───────────────────────────────────────────────────

/**
 * Authenticates via Google OAuth.
 * Checks if the currently signed-in Google account is in ALLOWED_ACCOUNTS.
 *
 * @returns {{success: boolean, email: string, token: string, message: string}}
 */
function googleLogin() {
  try {
    const email   = Session.getActiveUser().getEmail();
    const allowed = getConfig('ALLOWED_ACCOUNTS', '');

    if (!email) {
      return { success: false, email: '', token: '', message: 'Could not determine Google account email.' };
    }

    // If ALLOWED_ACCOUNTS is empty, allow all authenticated Google users
    if (allowed) {
      const allowedList = allowed.split(/[,;\n]/).map(function(e) { return e.trim().toLowerCase(); });
      if (!allowedList.includes(email.toLowerCase())) {
        logActivity('googleLogin', 'DENIED', '', email + ' not in allowed list');
        return { success: false, email: '', token: '', message: 'Your Google account is not authorised.' };
      }
    }

    const token = createSession(email);
    return { success: true, email: email, token: token, message: 'Logged in as ' + email };
  } catch (e) {
    logError('googleLogin', e);
    return { success: false, email: '', token: '', message: 'Google login error: ' + e.message };
  }
}

/**
 * Authenticates via username/password stored in Settings.
 *
 * @param {string} username - Submitted username.
 * @param {string} password - Submitted password (plain text).
 * @returns {{success: boolean, email: string, token: string, message: string}}
 */
function passwordLogin(username, password) {
  try {
    if (!username || !password) {
      return { success: false, email: '', token: '', message: 'Username and password are required.' };
    }

    const storedUser = getConfig('USERNAME', '');
    const storedPass = getConfig('PASSWORD', '');

    if (username.trim() !== storedUser || password !== storedPass) {
      logActivity('passwordLogin', 'DENIED', '', 'Failed login attempt for username: ' + username);
      return { success: false, email: '', token: '', message: 'Invalid username or password.' };
    }

    const email = storedUser + '@local';
    const token = createSession(email);
    logActivity('passwordLogin', 'SUCCESS', '', 'Logged in: ' + username);
    return { success: true, email: email, token: token, message: 'Welcome, ' + username + '!' };
  } catch (e) {
    logError('passwordLogin', e);
    return { success: false, email: '', token: '', message: 'Login error: ' + e.message };
  }
}

/**
 * Logs out a user by destroying their session.
 * @param {string} token - The session token to invalidate.
 * @returns {{success: boolean}}
 */
function logout(token) {
  destroySession(token);
  return { success: true };
}

/**
 * Checks whether a request token is valid (used by API endpoints).
 * @param {string} token
 * @returns {boolean}
 */
function isAuthenticated(token) {
  return validateSession(token) !== null;
}

/**
 * Middleware check: validates token and throws if unauthenticated.
 * @param {string} token
 * @throws {Error} If the token is invalid.
 */
function requireAuth(token) {
  if (!isAuthenticated(token)) {
    throw new Error('Unauthorised: invalid or expired session token.');
  }
}
