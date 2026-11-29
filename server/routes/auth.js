/**
 * Authentication Routes Module
 * Handles administrator authentication, session token issuance via HTTP-only cookies,
 * session invalidation, and authentication status verification.
 */
const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { ADMIN_PASSWORD_HASH, JWT_SECRET, NODE_ENV } = require('../config');
const { loginRateLimiter, revokeAllTokens, getCurrentSessionVersion, isTokenRevoked } = require('../middleware/auth');

/**
 * POST /api/login
 * Verifies admin password hash against environment secret and issues a 2-hour JWT cookie.
 */
router.post('/login', loginRateLimiter, async (req, res) => {
  try {
    const { password } = req.body;

    if (!password || typeof password !== 'string') {
      return res.status(400).json({ error: 'Password is required' });
    }

    const activeHash = process.env.ADMIN_PASSWORD_HASH || ADMIN_PASSWORD_HASH;
    if (!activeHash) {
      console.error('[Auth Error] ADMIN_PASSWORD_HASH is not set in environment!');
      return res.status(500).json({ error: 'Server authentication configuration missing' });
    }

    // Securely compare submitted plaintext password against stored bcrypt hash
    const isMatch = await bcrypt.compare(password, activeHash);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid password' });
    }

    // Issue JWT token with 2-hour lifespan and current session version
    const activeSecret = process.env.JWT_SECRET || JWT_SECRET;
    const token = jwt.sign(
      {
        role: 'admin',
        sessionVersion: getCurrentSessionVersion()
      },
      activeSecret,
      { expiresIn: '2h' }
    );

    // Set secure, HTTP-only cookie
    res.cookie('token', token, {
      httpOnly: true,
      secure: NODE_ENV === 'production',
      sameSite: 'strict',
      path: '/',
      maxAge: 2 * 60 * 60 * 1000 // 2 hours
    });

    return res.json({
      success: true,
      token,
      message: 'Authentication successful'
    });
  } catch (err) {
    console.error('[Login Error]', err);
    return res.status(500).json({ error: 'Internal server error during authentication' });
  }
});

/**
 * POST /api/logout & /api/auth/logout
 * Clears the administrative JWT cookie and revokes active session tokens on the server.
 */
router.post(['/logout', '/auth/logout'], (req, res) => {
  // Invalidate session on server to prevent captured cookie reuse
  revokeAllTokens();

  res.clearCookie('token', {
    httpOnly: true,
    secure: NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/'
  });

  return res.json({ success: true, message: 'Logged out successfully' });
});

/**
 * GET /api/auth/check & /check
 * Returns the current authentication state for the frontend client.
 */
router.get(['/check', '/auth/check'], (req, res) => {
  let token = null;

  if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  } else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.json({ authenticated: false });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (decoded && decoded.role === 'admin' && !isTokenRevoked(decoded)) {
      return res.json({ authenticated: true });
    }
    return res.json({ authenticated: false });
  } catch (err) {
    return res.json({ authenticated: false });
  }
});

module.exports = router;
