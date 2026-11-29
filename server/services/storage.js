/**
 * Persistent Storage Service
 * Supports Vercel KV / Upstash Redis for serverless deployment with local JSON file fallback.
 * Automatically synchronizes content and integrations across serverless function instances.
 */

const fs = require('fs');
const path = require('path');
const {
  CONTENT_FILE,
  DEFAULT_CONTENT_FILE,
  DATA_DIR,
  readJsonFile,
  writeJsonFile
} = require('../config');

// In-memory cache to prevent redundant fetches within the same serverless invocation
let memoryContentCache = null;
let memoryIntegrationsCache = null;

// Determine if Upstash / Vercel KV is configured
function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '';
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN || '';
  return {
    isConfigured: Boolean(url && token),
    url: url.replace(/\/+$/, ''),
    token
  };
}

/**
 * Fetch a key from Upstash / Vercel KV via REST API
 */
async function kvGet(key) {
  const { isConfigured, url, token } = getKvConfig();
  if (!isConfigured) return null;

  try {
    const res = await fetch(`${url}/get/${encodeURIComponent(key)}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`
      }
    });

    if (!res.ok) {
      console.warn(`[KV Warning] GET ${key} returned status ${res.status}`);
      return null;
    }

    const data = await res.json();
    if (!data || data.result === null || data.result === undefined) {
      return null;
    }

    // Upstash returns the stored string in data.result
    if (typeof data.result === 'string') {
      try {
        return JSON.parse(data.result);
      } catch (_) {
        return data.result;
      }
    }
    return data.result;
  } catch (err) {
    console.warn(`[KV Error] Failed to GET ${key}:`, err.message);
    return null;
  }
}

/**
 * Set a key in Upstash / Vercel KV via REST API
 */
async function kvSet(key, value) {
  const { isConfigured, url, token } = getKvConfig();
  if (!isConfigured) return false;

  try {
    const payload = typeof value === 'string' ? value : JSON.stringify(value);
    const res = await fetch(`${url}/set/${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload)
    });

    if (!res.ok) {
      console.warn(`[KV Warning] SET ${key} returned status ${res.status}`);
      return false;
    }
    return true;
  } catch (err) {
    console.warn(`[KV Error] Failed to SET ${key}:`, err.message);
    return false;
  }
}

/**
 * Read initial fallback content from local files
 */
function getInitialLocalContent() {
  if (memoryContentCache) return memoryContentCache;

  try {
    if (fs.existsSync(CONTENT_FILE)) {
      const data = readJsonFile(CONTENT_FILE);
      memoryContentCache = data;
      return data;
    }
  } catch (_) {}

  try {
    if (fs.existsSync(DEFAULT_CONTENT_FILE)) {
      const data = readJsonFile(DEFAULT_CONTENT_FILE);
      memoryContentCache = data;
      return data;
    }
  } catch (_) {}

  return {};
}

/**
 * Retrieve portfolio content
 * Prioritizes KV -> local content.json -> default-content.json
 */
async function getContent() {
  const { isConfigured } = getKvConfig();

  if (isConfigured) {
    const kvData = await kvGet('portfolio_content');
    if (kvData && typeof kvData === 'object' && Object.keys(kvData).length > 0) {
      memoryContentCache = kvData;
      return kvData;
    }

    // If KV is empty, seed it with local initial content
    const initial = getInitialLocalContent();
    if (initial && Object.keys(initial).length > 0) {
      await kvSet('portfolio_content', initial);
      memoryContentCache = initial;
      return initial;
    }
  }

  // Local file fallback
  const local = getInitialLocalContent();
  return local;
}

/**
 * Synchronous read fallback (used when synchronous signature is required)
 */
function getContentSync() {
  if (memoryContentCache) return memoryContentCache;
  return getInitialLocalContent();
}

/**
 * Persist portfolio content
 * Saves to KV (if configured) AND attempts to save to local file (for local dev)
 */
async function saveContent(content) {
  memoryContentCache = content;

  const { isConfigured } = getKvConfig();
  let kvSuccess = false;

  if (isConfigured) {
    kvSuccess = await kvSet('portfolio_content', content);
  }

  // Also write to local file if filesystem is writable (local dev)
  try {
    writeJsonFile(CONTENT_FILE, content);
  } catch (err) {
    // Expected on read-only serverless file systems like Vercel
    if (!isConfigured) {
      console.warn('[Storage Notice] Running in read-only environment without KV configured. Content saved in memory for this instance.');
    }
  }

  return { success: true, kvSaved: kvSuccess };
}

/**
 * Retrieve integrations settings (ImgBB API key, etc.)
 */
async function getIntegrations() {
  const { isConfigured } = getKvConfig();

  if (isConfigured) {
    const kvData = await kvGet('portfolio_integrations');
    if (kvData) {
      memoryIntegrationsCache = kvData;
      return kvData;
    }
  }

  if (memoryIntegrationsCache) return memoryIntegrationsCache;

  const integrationsFile = path.join(DATA_DIR, 'integrations.json');
  try {
    if (fs.existsSync(integrationsFile)) {
      const data = JSON.parse(fs.readFileSync(integrationsFile, 'utf-8'));
      memoryIntegrationsCache = data;
      return data;
    }
  } catch (_) {}

  return {};
}

/**
 * Persist integrations settings
 */
async function saveIntegrations(data) {
  memoryIntegrationsCache = data;

  const { isConfigured } = getKvConfig();
  if (isConfigured) {
    await kvSet('portfolio_integrations', data);
  }

  const integrationsFile = path.join(DATA_DIR, 'integrations.json');
  try {
    fs.writeFileSync(integrationsFile, JSON.stringify(data, null, 2), 'utf-8');
  } catch (_) {}

  return { success: true };
}

module.exports = {
  getKvConfig,
  getContent,
  getContentSync,
  saveContent,
  getIntegrations,
  saveIntegrations
};
