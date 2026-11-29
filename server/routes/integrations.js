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
const { DATA_DIR, readJsonFile, writeJsonFile } = require('../config');

const INTEGRATIONS_FILE = path.join(DATA_DIR, 'integrations.json');

const DEFAULT_INTEGRATIONS = {
  imgbb: {
    apiKey: '',
    autoUpload: false,
    status: 'unconfigured', // 'verified', 'invalid', 'unconfigured'
    lastVerified: null,
    message: ''
  },
  firebase: {
    projectId: '',
    apiKey: '',
    authDomain: '',
    databaseId: '(default)',
    serviceAccountJson: '',
    status: 'unconfigured', // 'verified', 'invalid', 'unconfigured'
    lastVerified: null,
    message: ''
  }
};

/**
 * Helper to safely read integrations configuration
 */
function getIntegrations() {
  if (!fs.existsSync(INTEGRATIONS_FILE)) {
    writeJsonFile(INTEGRATIONS_FILE, DEFAULT_INTEGRATIONS);
    return JSON.parse(JSON.stringify(DEFAULT_INTEGRATIONS));
  }
  try {
    const data = readJsonFile(INTEGRATIONS_FILE);
    return {
      imgbb: { ...DEFAULT_INTEGRATIONS.imgbb, ...(data.imgbb || {}) },
      firebase: { ...DEFAULT_INTEGRATIONS.firebase, ...(data.firebase || {}) }
    };
  } catch (err) {
    console.error('[Integrations Read Error]', err);
    return JSON.parse(JSON.stringify(DEFAULT_INTEGRATIONS));
  }
}

/**
 * Helper to persist integrations configuration
 */
function saveIntegrations(data) {
  const current = getIntegrations();
  const merged = {
    imgbb: { ...current.imgbb, ...(data.imgbb || {}) },
    firebase: { ...current.firebase, ...(data.firebase || {}) }
  };
  writeJsonFile(INTEGRATIONS_FILE, merged);
  return merged;
}

/**
 * GET /api/integrations
 * Admin only: Returns stored cloud API settings and verification status.
 */
router.get('/', requireAuth, (req, res) => {
  try {
    const integrations = getIntegrations();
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
router.post('/', requireAuth, (req, res) => {
  try {
    const { imgbb, firebase } = req.body || {};
    const updated = saveIntegrations({ imgbb, firebase });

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
