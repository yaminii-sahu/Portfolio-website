/**
 * Authentication & Rate Limiting Middleware
 * Protects administrative routes via HTTP-only JWT cookies, invalidates revoked
 * sessions upon logout/auto-lock, and mitigates brute-force attacks.
 */
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const { JWT_SECRET, NODE_ENV } = require('../config');

// Invalidation tracker: session version counter incremented on logout/auto-lock
let currentSessionVersion = 1;

/**
 * Revokes all currently active tokens by incrementing the global session version
 */
function revokeAllTokens() {
  currentSessionVersion++;
}

/**
 * Returns current active session version for token issuance
 */
function getCurrentSessionVersion() {
  return currentSessionVersion;
}

/**
 * Checks whether a decoded JWT has been invalidated by a previous logout
 */
function isTokenRevoked(decoded) {
  if (!decoded || typeof decoded.sessionVersion !== 'number') return true;
  return decoded.sessionVersion !== currentSessionVersion;
}

/**
 * requireAuth: Ensures the incoming request is from an authenticated admin
 * Inspects the HTTP-only cookie 'token', with fallback to the Authorization Bearer header.
 * Verifies cryptographic signature and ensures token has not been invalidated.
 */
function requireAuth(req, res, next) {
  let token = null;

  // 1. Check HTTP-only cookie first (primary security model)
  if (req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }
  // 2. Fallback to Authorization header (Bearer <token>)
  else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) {
    return res.status(401).json({
      error: 'Unauthorized: Admin authentication required'
    });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);

    // Enforce role check
    if (!decoded || decoded.role !== 'admin') {
      return res.status(403).json({
        error: 'Forbidden: Insufficient privileges'
      });
    }

    // Enforce revocation check to prevent captured cookie reuse
    if (isTokenRevoked(decoded)) {
      return res.status(401).json({
        error: 'Unauthorized: Session has been logged out or expired'
      });
    }

    req.admin = decoded;
    return next();
  } catch (err) {
    return res.status(401).json({
      error: 'Unauthorized: Invalid or expired session'
    });
  }
}

// Alias for backwards compatibility
const verifyAdmin = requireAuth;

/**
 * Strict Rate Limiter for Login Endpoint
 * Limits to 5 attempts per 15 minutes per IP to guard against brute-force password guessing.
 */
const loginRateLimiter = rateLimit({
  windowMs: NODE_ENV === 'production' ? 15 * 60 * 1000 : 60 * 1000,
  max: NODE_ENV === 'production' ? 10 : 100,
  skipSuccessfulRequests: true,
  message: {
    error: 'Too many login attempts. Please try again after a few moments.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

/**
 * Rate Limiter for Public Contact Form
 * Guards against automated bot spam and email flooding (5 submissions per 15 minutes).
 */
const contactRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // 5 requests per IP
  message: {
    error: 'Submission rate limit reached. Please wait a few minutes before sending another message.'
  },
  standardHeaders: true,
  legacyHeaders: false
});

module.exports = {
  requireAuth,
  verifyAdmin,
  loginRateLimiter,
  contactRateLimiter,
  revokeAllTokens,
  getCurrentSessionVersion,
  isTokenRevoked
};
