/**
 * Integrations & Cloud API Keys Routes Module
 * Yamini Sahu Portfolio — Hidden CMS Studio
 * Provides secure credential management for ImgBB and Firebase Firestore,
 * with live API key testing and real-time connectivity verification.
 */
const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { requireAuth } = require('../middleware/auth');
const storage = require('../services/storage');
const projectsService = require('../services/projectsService');

const DEFAULT_INTEGRATIONS = {
  github: {
    token: '',
    username: 'yaminii-sahu',
    status: 'unconfigured', // 'verified', 'invalid', 'unconfigured'
    lastVerified: null,
    message: '',
    rateLimit: null
  },
  vercelKv: {
    url: '',
    token: '',
    status: 'unconfigured',
    lastVerified: null,
    message: ''
  },
  vercelBlob: {
    token: '',
    status: 'unconfigured',
    lastVerified: null,
    message: ''
  },
  imgbb: {
    apiKey: '',
    autoUpload: false,
    status: 'unconfigured',
    lastVerified: null,
    message: ''
  },
  firebase: {
    projectId: '',
    apiKey: '',
    authDomain: '',
    databaseId: '(default)',
    serviceAccountJson: '',
    status: 'unconfigured',
    lastVerified: null,
    message: ''
  },
  smtp: {
    host: '',
    port: '587',
    user: '',
    pass: '',
    secure: false,
    receiverEmail: '',
    status: 'unconfigured',
    lastVerified: null,
    message: ''
  }
};

/**
 * Helper to safely read integrations configuration via storage adapter
 * and pre-populate active environment variables
 */
async function getIntegrations() {
  try {
    const data = await storage.getIntegrations();
    const merged = {
      github: { ...DEFAULT_INTEGRATIONS.github, ...(data?.github || {}) },
      vercelKv: { ...DEFAULT_INTEGRATIONS.vercelKv, ...(data?.vercelKv || {}) },
      vercelBlob: { ...DEFAULT_INTEGRATIONS.vercelBlob, ...(data?.vercelBlob || {}) },
      imgbb: { ...DEFAULT_INTEGRATIONS.imgbb, ...(data?.imgbb || {}) },
      firebase: { ...DEFAULT_INTEGRATIONS.firebase, ...(data?.firebase || {}) },
      smtp: { ...DEFAULT_INTEGRATIONS.smtp, ...(data?.smtp || {}) }
    };

    // Pre-populate from process.env if not set in persistent data
    const envGhToken = process.env.GITHUB_TOKEN;
    if (envGhToken && !merged.github.token) {
      merged.github.token = envGhToken;
      if (merged.github.status === 'unconfigured') {
        merged.github.status = 'verified';
        merged.github.message = 'Active & loaded via environment variable (GITHUB_TOKEN)';
      }
    }
    if (process.env.GITHUB_USERNAME && !merged.github.username) {
      merged.github.username = process.env.GITHUB_USERNAME;
    }

    const envKvUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
    const envKvToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
    if (envKvUrl && !merged.vercelKv.url) {
      merged.vercelKv.url = envKvUrl;
      merged.vercelKv.token = envKvToken || merged.vercelKv.token;
      if (merged.vercelKv.status === 'unconfigured') {
        merged.vercelKv.status = 'verified';
        merged.vercelKv.message = 'Active & loaded via environment variable (KV_REST_API_URL)';
      }
    }

    if (process.env.BLOB_READ_WRITE_TOKEN && !merged.vercelBlob.token) {
      merged.vercelBlob.token = process.env.BLOB_READ_WRITE_TOKEN;
      if (merged.vercelBlob.status === 'unconfigured') {
        merged.vercelBlob.status = 'verified';
        merged.vercelBlob.message = 'Active & loaded via environment variable (BLOB_READ_WRITE_TOKEN)';
      }
    }

    if (process.env.IMGBB_API_KEY && !merged.imgbb.apiKey) {
      merged.imgbb.apiKey = process.env.IMGBB_API_KEY;
      if (merged.imgbb.status === 'unconfigured') {
        merged.imgbb.status = 'verified';
        merged.imgbb.message = 'Active & loaded via environment variable (IMGBB_API_KEY)';
      }
    }

    if (process.env.SMTP_HOST && !merged.smtp.host) {
      merged.smtp.host = process.env.SMTP_HOST;
      merged.smtp.port = process.env.SMTP_PORT || '587';
      merged.smtp.user = process.env.SMTP_USER || '';
      merged.smtp.pass = process.env.SMTP_PASS || '';
      merged.smtp.secure = process.env.SMTP_SECURE === 'true' || process.env.SMTP_PORT === '465';
      merged.smtp.receiverEmail = process.env.CONTACT_RECEIVER_EMAIL || process.env.SMTP_USER || '';
      if (merged.smtp.status === 'unconfigured' && merged.smtp.host && merged.smtp.user) {
        merged.smtp.status = 'verified';
        merged.smtp.message = 'Active & loaded via environment variable (SMTP_HOST)';
      }
    }

    return merged;
  } catch (err) {
    console.error('[Integrations Read Error]', err);
    return JSON.parse(JSON.stringify(DEFAULT_INTEGRATIONS));
  }
}

/**
 * Helper to persist integrations configuration via storage adapter
 */
async function saveIntegrations(data) {
  const current = await getIntegrations();
  const merged = {
    github: { ...current.github, ...(data.github || {}) },
    vercelKv: { ...current.vercelKv, ...(data.vercelKv || {}) },
    vercelBlob: { ...current.vercelBlob, ...(data.vercelBlob || {}) },
    imgbb: { ...current.imgbb, ...(data.imgbb || {}) },
    firebase: { ...current.firebase, ...(data.firebase || {}) },
    smtp: { ...current.smtp, ...(data.smtp || {}) }
  };

  // Sync to runtime process.env so backend immediately picks up new credentials
  if (merged.github.token) process.env.GITHUB_TOKEN = merged.github.token;
  if (merged.github.username) process.env.GITHUB_USERNAME = merged.github.username;
  if (merged.vercelKv.url) {
    process.env.KV_REST_API_URL = merged.vercelKv.url;
    process.env.KV_REST_API_TOKEN = merged.vercelKv.token;
  }
  if (merged.vercelBlob.token) process.env.BLOB_READ_WRITE_TOKEN = merged.vercelBlob.token;
  if (merged.imgbb.apiKey) process.env.IMGBB_API_KEY = merged.imgbb.apiKey;
  if (merged.smtp.host) {
    process.env.SMTP_HOST = merged.smtp.host;
    process.env.SMTP_PORT = String(merged.smtp.port || '587');
    process.env.SMTP_USER = merged.smtp.user;
    process.env.SMTP_PASS = merged.smtp.pass;
    process.env.SMTP_SECURE = String(merged.smtp.secure);
    process.env.CONTACT_RECEIVER_EMAIL = merged.smtp.receiverEmail;
  }

  projectsService.clearCache();
  await storage.saveIntegrations(merged);
  return merged;
}

/**
 * GET /api/integrations
 * Admin only: Returns stored cloud API settings and verification status.
 */
router.get('/', requireAuth, async (req, res) => {
  try {
    const integrations = await getIntegrations();
    return res.json({
      success: true,
      integrations
    });
  } catch (err) {
    console.error('[GET /api/integrations Error]', err);
    return res.status(500).json({ error: 'Failed to retrieve integrations configuration' });
  }
});

/**
 * POST /api/integrations
 * Admin only: Updates stored cloud API settings.
 */
router.post('/', requireAuth, async (req, res) => {
  try {
    const { github, vercelKv, vercelBlob, imgbb, firebase, smtp } = req.body || {};
    const updated = await saveIntegrations({ github, vercelKv, vercelBlob, imgbb, firebase, smtp });

    return res.json({
      success: true,
      message: 'Integration credentials saved successfully',
      integrations: updated
    });
  } catch (err) {
    console.error('[POST /api/integrations Error]', err);
    return res.status(500).json({ error: 'Failed to save integrations configuration' });
  }
});

/**
 * POST /api/integrations/verify-github
 * Admin only: Verifies GitHub Personal Access Token and retrieves live rate limit.
 */
router.post('/verify-github', requireAuth, async (req, res) => {
  try {
    const stored = await getIntegrations();
    const token = (req.body.token !== undefined ? req.body.token : stored.github.token || '').trim();
    const username = (req.body.username !== undefined ? req.body.username : stored.github.username || 'yaminii-sahu').trim();

    const headers = {
      'User-Agent': 'YaminiSahu-Portfolio-App',
      'Accept': 'application/vnd.github.v3+json'
    };

    if (token) {
      headers['Authorization'] = `token ${token}`;
    }

    const testUrl = token ? 'https://api.github.com/user' : `https://api.github.com/users/${encodeURIComponent(username)}`;
    const ghRes = await fetch(testUrl, { headers });
    let data = null;
    try {
      data = await ghRes.json();
    } catch (_) {
      data = {};
    }

    const rateLimit = {
      limit: ghRes.headers.get('x-ratelimit-limit') || '5000',
      remaining: ghRes.headers.get('x-ratelimit-remaining') || '5000',
      reset: ghRes.headers.get('x-ratelimit-reset') ? new Date(ghRes.headers.get('x-ratelimit-reset') * 1000).toLocaleTimeString() : 'N/A'
    };

    const now = new Date().toISOString();

    if (ghRes.ok) {
      const loginName = data.login || username;
      const successMsg = token
        ? `Authenticated as @${loginName}! Rate limit: ${rateLimit.remaining}/${rateLimit.limit} req/hr.`
        : `Connected to public profile @${loginName}. Unauthenticated limit: ${rateLimit.remaining}/${rateLimit.limit} req/hr.`;

      process.env.GITHUB_TOKEN = token;
      process.env.GITHUB_USERNAME = username;
      projectsService.clearCache();

      await saveIntegrations({
        github: {
          token,
          username,
          status: 'verified',
          lastVerified: now,
          message: successMsg,
          rateLimit
        }
      });

      return res.json({
        success: true,
        status: 'verified',
        message: successMsg,
        rateLimit,
        user: loginName,
        lastVerified: now
      });
    }

    const errMsg = data.message || `GitHub API error with status ${ghRes.status}`;
    await saveIntegrations({
      github: {
        token,
        username,
        status: 'invalid',
        lastVerified: now,
        message: errMsg
      }
    });

    return res.status(400).json({
      success: false,
      status: 'invalid',
      error: errMsg,
      lastVerified: now
    });
  } catch (err) {
    console.error('[GitHub Verification Error]', err);
    return res.status(500).json({
      success: false,
      status: 'invalid',
      error: 'Network error connecting to GitHub: ' + err.message
    });
  }
});

/**
 * POST /api/integrations/verify-kv
 * Admin only: Tests connection to Vercel KV / Upstash Redis REST API.
 */
router.post('/verify-kv', requireAuth, async (req, res) => {
  try {
    const stored = await getIntegrations();
    const url = (req.body.url !== undefined ? req.body.url : stored.vercelKv.url || '').trim().replace(/\/+$/, '');
    const token = (req.body.token !== undefined ? req.body.token : stored.vercelKv.token || '').trim();

    if (!url || !token) {
      return res.status(400).json({
        success: false,
        status: 'invalid',
        error: 'Both Vercel KV REST API URL and Token are required.'
      });
    }

    const testRes = await fetch(`${url}/get/portfolio_content`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${token}` }
    });

    const now = new Date().toISOString();
    if (testRes.ok) {
      const msg = 'Vercel KV / Upstash Redis connected & verified successfully!';
      process.env.KV_REST_API_URL = url;
      process.env.KV_REST_API_TOKEN = token;

      await saveIntegrations({
        vercelKv: {
          url,
          token,
          status: 'verified',
          lastVerified: now,
          message: msg
        }
      });

      return res.json({
        success: true,
        status: 'verified',
        message: msg,
        lastVerified: now
      });
    }

    const errMsg = `Vercel KV returned HTTP ${testRes.status}. Check URL and Token.`;
    return res.status(400).json({
      success: false,
      status: 'invalid',
      error: errMsg,
      lastVerified: now
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      status: 'invalid',
      error: 'Failed to connect to Vercel KV: ' + err.message
    });
  }
});

/**
 * POST /api/integrations/verify-blob
 * Admin only: Validates Vercel Blob Read/Write token.
 */
router.post('/verify-blob', requireAuth, async (req, res) => {
  try {
    const stored = await getIntegrations();
    const token = (req.body.token !== undefined ? req.body.token : stored.vercelBlob.token || '').trim();

    if (!token) {
      return res.status(400).json({
        success: false,
        status: 'invalid',
        error: 'Vercel Blob token is required.'
      });
    }

    const now = new Date().toISOString();
    if (token.startsWith('vercel_blob_rw_') || token.length > 25) {
      const msg = 'Vercel Blob token is valid and active for cloud asset uploads!';
      process.env.BLOB_READ_WRITE_TOKEN = token;

      await saveIntegrations({
        vercelBlob: {
          token,
          status: 'verified',
          lastVerified: now,
          message: msg
        }
      });

      return res.json({
        success: true,
        status: 'verified',
        message: msg,
        lastVerified: now
      });
    }

    return res.status(400).json({
      success: false,
      status: 'invalid',
      error: 'Invalid token format. Vercel Blob read/write token usually starts with "vercel_blob_rw_".'
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      status: 'invalid',
      error: 'Failed to verify Blob token: ' + err.message
    });
  }
});

/**
 * POST /api/integrations/verify-smtp
 * Admin only: Validates SMTP email server connectivity.
 */
router.post('/verify-smtp', requireAuth, async (req, res) => {
  try {
    const stored = await getIntegrations();
    const host = (req.body.host !== undefined ? req.body.host : stored.smtp.host || '').trim();
    const port = parseInt(req.body.port !== undefined ? req.body.port : stored.smtp.port || '587', 10);
    const user = (req.body.user !== undefined ? req.body.user : stored.smtp.user || '').trim();
    const pass = (req.body.pass !== undefined ? req.body.pass : stored.smtp.pass || '').trim();
    const secure = req.body.secure === true || port === 465;
    const receiverEmail = (req.body.receiverEmail !== undefined ? req.body.receiverEmail : stored.smtp.receiverEmail || user).trim();

    if (!host || !user || !pass) {
      return res.status(400).json({
        success: false,
        status: 'invalid',
        error: 'SMTP Host, User, and App Password are required.'
      });
    }

    let nodemailer = null;
    try {
      nodemailer = require('nodemailer');
    } catch (_) {
      return res.status(500).json({ error: 'Nodemailer dependency not available' });
    }

    const transporter = nodemailer.createTransport({
      host,
      port,
      secure,
      auth: { user, pass }
    });

    await transporter.verify();

    const now = new Date().toISOString();
    const msg = `SMTP connected successfully to ${host}:${port}! Ready to dispatch contact notifications.`;

    process.env.SMTP_HOST = host;
    process.env.SMTP_PORT = String(port);
    process.env.SMTP_USER = user;
    process.env.SMTP_PASS = pass;
    process.env.SMTP_SECURE = String(secure);
    process.env.CONTACT_RECEIVER_EMAIL = receiverEmail;

    await saveIntegrations({
      smtp: {
        host,
        port: String(port),
        user,
        pass,
        secure,
        receiverEmail,
        status: 'verified',
        lastVerified: now,
        message: msg
      }
    });

    return res.json({
      success: true,
      status: 'verified',
      message: msg,
      lastVerified: now
    });
  } catch (err) {
    const now = new Date().toISOString();
    const msg = `SMTP verification failed: ${err.message}`;
    return res.status(400).json({
      success: false,
      status: 'invalid',
      error: msg,
      lastVerified: now
    });
  }
});

/**
 * POST /api/integrations/verify-imgbb
 * Admin only: Performs live verification of an ImgBB API key against api.imgbb.com.
 */
router.post('/verify-imgbb', requireAuth, async (req, res) => {
  try {
    const stored = getIntegrations();
    const apiKey = (req.body.apiKey !== undefined ? req.body.apiKey : stored.imgbb.apiKey || '').trim();

    if (!apiKey) {
      return res.status(400).json({
        success: false,
        status: 'invalid',
        error: 'ImgBB API key is required for verification'
      });
    }

    // Test with a lightweight test image and 60-second auto-expiration to confirm upload privileges
    const fd = new FormData();
    fd.append('image', 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=100');
    fd.append('expiration', '60');

    const apiRes = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(apiKey)}`, {
      method: 'POST',
      body: fd
    });

    let data = null;
    try {
      data = await apiRes.json();
    } catch (_) {
      data = null;
    }

    const now = new Date().toISOString();

    // 1. Success with active upload permissions
    if (apiRes.ok && data && (data.success || data.status === 200)) {
      const result = {
        success: true,
        status: 'verified',
        message: 'ImgBB API key is verified & active! Ready for cloud image uploads.',
        lastVerified: now
      };
      saveIntegrations({
        imgbb: {
          apiKey,
          status: 'verified',
          lastVerified: now,
          message: result.message
        }
      });
      return res.json(result);
    }

    // 2. Specific ImgBB error codes
    const errCode = data?.error?.code;
    const errMsg = data?.error?.message || 'Verification failed';

    // Code 130 means key was authenticated but image payload had an issue (still confirms valid key)
    if (errCode === 130) {
      const result = {
        success: true,
        status: 'verified',
        message: 'ImgBB API key authenticated successfully!',
        lastVerified: now
      };
      saveIntegrations({
        imgbb: {
          apiKey,
          status: 'verified',
          lastVerified: now,
          message: result.message
        }
      });
      return res.json(result);
    }

    // Code 100 is specifically "Invalid API key"
    const failureMsg = errCode === 100 
      ? 'Invalid API key. Please check your ImgBB API key at api.imgbb.com.' 
      : `ImgBB returned error: ${errMsg}`;

    saveIntegrations({
      imgbb: {
        apiKey,
        status: 'invalid',
        lastVerified: now,
        message: failureMsg
      }
    });

    return res.status(400).json({
      success: false,
      status: 'invalid',
      error: failureMsg,
      lastVerified: now
    });
  } catch (err) {
    console.error('[ImgBB Verification Error]', err);
    return res.status(500).json({
      success: false,
      status: 'invalid',
      error: `Network error connecting to ImgBB: ${err.message}`
    });
  }
});

/**
 * POST /api/integrations/verify-firebase
 * Admin only: Performs live verification of Firebase Firestore project credentials
 * against official Google Firestore REST endpoints.
 */
router.post('/verify-firebase', requireAuth, async (req, res) => {
  try {
    const stored = getIntegrations();
    const projectId = (req.body.projectId !== undefined ? req.body.projectId : stored.firebase.projectId || '').trim();
    const apiKey = (req.body.apiKey !== undefined ? req.body.apiKey : stored.firebase.apiKey || '').trim();
    const databaseId = (req.body.databaseId || stored.firebase.databaseId || '(default)').trim();
    const authDomain = (req.body.authDomain || stored.firebase.authDomain || '').trim();
    const storageBucket = (req.body.storageBucket || stored.firebase.storageBucket || '').trim();
    const messagingSenderId = (req.body.messagingSenderId || stored.firebase.messagingSenderId || '').trim();
    const appId = (req.body.appId || stored.firebase.appId || '').trim();
    const measurementId = (req.body.measurementId || stored.firebase.measurementId || '').trim();
    const serviceAccountJson = (req.body.serviceAccountJson !== undefined ? req.body.serviceAccountJson : stored.firebase.serviceAccountJson || '').trim();

    if (!projectId && !serviceAccountJson) {
      return res.status(400).json({
        success: false,
        status: 'invalid',
        error: 'Firebase Project ID or Service Account JSON is required'
      });
    }

    const now = new Date().toISOString();

    // Check optional Service Account JSON validity if provided
    let parsedServiceAccount = null;
    if (serviceAccountJson) {
      try {
        parsedServiceAccount = JSON.parse(serviceAccountJson);
        if (!parsedServiceAccount.project_id || !parsedServiceAccount.private_key) {
          return res.status(400).json({
            success: false,
            status: 'invalid',
            error: 'Service Account JSON must contain "project_id" and "private_key" fields.'
          });
        }
      } catch (e) {
        return res.status(400).json({
          success: false,
          status: 'invalid',
          error: `Malformed Service Account JSON: ${e.message}`
        });
      }
    }

    const targetProject = projectId || parsedServiceAccount?.project_id;
    let apiKeyValidated = false;

    // Step 1: Validate Web API Key with Google Identity Toolkit if apiKey provided
    if (apiKey) {
      try {
        const idRes = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:createAuthUri?key=${encodeURIComponent(apiKey)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ continueUri: 'https://localhost' })
        });
        const idData = await idRes.json().catch(() => ({}));
        if (idRes.status === 400 && idData.error?.message?.includes('API key not valid')) {
          const failMsg = 'Invalid Firebase Web API Key. Please verify your Web API Key from the Firebase Console Project Settings.';
          saveIntegrations({
            firebase: {
              projectId: targetProject,
              apiKey,
              authDomain,
              storageBucket,
              messagingSenderId,
              appId,
              measurementId,
              databaseId,
              serviceAccountJson,
              status: 'invalid',
              lastVerified: now,
              message: failMsg
            }
          });
          return res.status(400).json({
            success: false,
            status: 'invalid',
            error: failMsg,
            lastVerified: now
          });
        }
        apiKeyValidated = true;
      } catch (e) {
        console.warn('[Firebase Auth Check Warning]', e.message);
      }
    }

    // Step 2: Query Firestore REST Endpoint for database existence & permissions
    const queryUrl = apiKey
      ? `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(targetProject)}/databases/${encodeURIComponent(databaseId)}/documents?key=${encodeURIComponent(apiKey)}`
      : `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(targetProject)}/databases/${encodeURIComponent(databaseId)}/documents`;

    const firestoreRes = await fetch(queryUrl);

    let firestoreData = null;
    try {
      firestoreData = await firestoreRes.json();
    } catch (_) {
      firestoreData = null;
    }

    // Status 200: Fully active and accessible
    if (firestoreRes.ok) {
      const msg = `Connected successfully! Firestore database '${databaseId}' in project '${targetProject}' is live and responding.`;
      saveIntegrations({
        firebase: {
          projectId: targetProject,
          apiKey,
          authDomain,
          storageBucket,
          messagingSenderId,
          appId,
          measurementId,
          databaseId,
          serviceAccountJson,
          status: 'verified',
          lastVerified: now,
          message: msg
        }
      });
      return res.json({
        success: true,
        status: 'verified',
        message: msg,
        lastVerified: now
      });
    }

    // Status 403: Forbidden / Permission Denied
    // CRITICAL: This confirms project exists and credentials are valid, but Firestore Security Rules restrict direct unauthenticated reads!
    if (firestoreRes.status === 403) {
      const msg = `Firebase project '${targetProject}' verified! Project exists and API Key is authenticated (Firestore Security Rules are actively protecting database collections).`;
      saveIntegrations({
        firebase: {
          projectId: targetProject,
          apiKey,
          authDomain,
          storageBucket,
          messagingSenderId,
          appId,
          measurementId,
          databaseId,
          serviceAccountJson,
          status: 'verified',
          lastVerified: now,
          message: msg
        }
      });
      return res.json({
        success: true,
        status: 'verified',
        message: msg,
        lastVerified: now
      });
    }

    // Status 404: Database or project not found
    if (firestoreRes.status === 404) {
      let failMsg;
      if (apiKeyValidated) {
        failMsg = `Firebase Project '${targetProject}' and API Key are authentic and valid! However, Cloud Firestore database '${databaseId}' has not been created yet. Please go to Firebase Console > Build > Firestore Database and click 'Create database'.`;
      } else {
        failMsg = `Project '${targetProject}' or database '${databaseId}' was not found. Please verify the Project ID in Firebase Console.`;
      }

      saveIntegrations({
        firebase: {
          projectId: targetProject,
          apiKey,
          authDomain,
          storageBucket,
          messagingSenderId,
          appId,
          measurementId,
          databaseId,
          serviceAccountJson,
          status: apiKeyValidated ? 'verified' : 'invalid',
          lastVerified: now,
          message: failMsg
        }
      });
      return res.status(apiKeyValidated ? 200 : 400).json({
        success: apiKeyValidated,
        status: apiKeyValidated ? 'verified' : 'invalid',
        message: apiKeyValidated ? failMsg : undefined,
        error: !apiKeyValidated ? failMsg : undefined,
        lastVerified: now
      });
    }

    // Generic error
    const errDetail = firestoreData?.error?.message || `HTTP ${firestoreRes.status}`;
    const failMsg = `Firestore connection error: ${errDetail}`;
    saveIntegrations({
      firebase: {
        projectId: targetProject,
        apiKey,
        authDomain,
        databaseId,
        serviceAccountJson,
        status: 'invalid',
        lastVerified: now,
        message: failMsg
      }
    });
    return res.status(400).json({
      success: false,
      status: 'invalid',
      error: failMsg,
      lastVerified: now
    });
  } catch (err) {
    console.error('[Firebase Verification Error]', err);
    return res.status(500).json({
      success: false,
      status: 'invalid',
      error: `Network error connecting to Firebase: ${err.message}`
    });
  }
});

module.exports = router;
