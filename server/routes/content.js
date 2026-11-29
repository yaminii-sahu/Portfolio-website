/**
 * Content Management Routes Module
 * Handles public content delivery (excluding private messages), sanitized administrative
 * content updates, and resetting to the default seed content.
 */
const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const projectsService = require('../services/projectsService');
const {
  CONTENT_FILE,
  DEFAULT_CONTENT_FILE,
  readJsonFile,
  writeJsonFile
} = require('../config');

/**
 * Deep sanitization helper
 * Strips script tags, javascript: pseudo-protocols, and malicious HTML strings
 * recursively from objects, arrays, and primitive strings.
 */
function sanitizeValue(val) {
  if (typeof val === 'string') {
    return val
      .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
      .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '')
      .replace(/javascript:[^"']*/gi, '')
      .trim();
  }
  if (Array.isArray(val)) {
    return val.map(sanitizeValue);
  }
  if (val !== null && typeof val === 'object') {
    const cleanObj = {};
    for (const [key, value] of Object.entries(val)) {
      cleanObj[key] = sanitizeValue(value);
    }
    return cleanObj;
  }
  return val;
}

/**
 * GET /api/content
 * Public endpoint: Returns the full content object minus the private messages array.
 */
router.get('/', async (req, res) => {
  try {
    const content = readJsonFile(CONTENT_FILE);
    // Explicitly exclude private contact messages from public output
    const { messages, ...publicContent } = content;

    // Enrich with live/cached GitHub projects
    try {
      const projectsResult = await projectsService.getMergedProjects();
      if (Array.isArray(projectsResult.projects) && projectsResult.projects.length > 0) {
        publicContent.projects = projectsResult.projects;
      }
    } catch (_) {}

    return res.json(publicContent);
  } catch (err) {
    console.error('[Content Fetch Error]', err);
    return res.status(500).json({ error: 'Failed to retrieve portfolio content' });
  }
});

/**
 * PUT /api/content
 * Admin only: Validates, sanitizes, and persists updated content.
 * Preserves existing messages so content edits do not wipe contact form inquiries.
 */
router.put('/', requireAuth, (req, res) => {
  try {
    const newContent = req.body;

    if (!newContent || typeof newContent !== 'object' || Array.isArray(newContent)) {
      return res.status(400).json({ error: 'Invalid payload: Root must be a valid JSON object' });
    }

    // Preserve existing messages stored on the server
    let existingMessages = [];
    try {
      const existing = readJsonFile(CONTENT_FILE);
      if (Array.isArray(existing.messages)) {
        existingMessages = existing.messages;
      }
    } catch (_) {}

    // Deep sanitize input data to prevent stored XSS
    const sanitizedContent = sanitizeValue(newContent);
    sanitizedContent.messages = existingMessages;

    // Atomically persist content
    writeJsonFile(CONTENT_FILE, sanitizedContent);
    projectsService.clearCache();

    // Return the updated public content representation
    const { messages, ...publicResponse } = sanitizedContent;
    return res.json({
      success: true,
      message: 'Portfolio content updated successfully',
      content: publicResponse
    });
  } catch (err) {
    console.error('[Content Update Error]', err);
    return res.status(500).json({ error: 'Failed to save portfolio content' });
  }
});

/**
 * POST /api/reset (and /api/content/reset)
 * Admin only: Resets content.json to seed defaults while preserving messages.
 */
router.post(['/reset', '/api/reset'], requireAuth, (req, res) => {
  try {
    const defaultContent = readJsonFile(DEFAULT_CONTENT_FILE);

    // Keep existing messages so inquiries are not lost on template reset
    try {
      const current = readJsonFile(CONTENT_FILE);
      if (Array.isArray(current.messages)) {
        defaultContent.messages = current.messages;
      }
    } catch (_) {}

    writeJsonFile(CONTENT_FILE, defaultContent);

    const { messages, ...publicResponse } = defaultContent;
    return res.json({
      success: true,
      message: 'Portfolio content has been reset to default',
      content: publicResponse
    });
  } catch (err) {
    console.error('[Content Reset Error]', err);
    return res.status(500).json({ error: 'Failed to reset portfolio content' });
  }
});

module.exports = router;
