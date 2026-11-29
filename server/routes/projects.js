/**
 * Projects API Routes Module
 * Handles public retrieval of synchronized GitHub projects, immediate cache re-syncing,
 * and saving administrative project overrides.
 */

const express = require('express');
const router = express.Router();
const projectsService = require('../services/projectsService');
const storage = require('../services/storage');
const { requireAuth } = require('../middleware/auth');

/**
 * GET /api/projects
 * Returns live/cached projects with GitHub data merged with CMS overrides.
 * Query param ?sync=true forces an immediate fresh fetch from GitHub.
 * Sets Vercel Edge caching headers (s-maxage=600, stale-while-revalidate=1200).
 */
router.get('/', async (req, res) => {
  try {
    const force = req.query.sync === 'true' || req.query.force === 'true';
    const result = await projectsService.getMergedProjects({ force });
    
    // Vercel Edge Cache: cache at Edge for 10 minutes, serve stale up to 20 minutes while revalidating
    res.setHeader('Cache-Control', 'public, s-maxage=600, stale-while-revalidate=1200');

    return res.status(200).json({
      success: true,
      projects: result.projects,
      total: result.total,
      cached: result.cached,
      source: result.source,
      lastUpdated: result.lastUpdated,
      stats: result.stats
    });
  } catch (err) {
    console.error('[Projects API Error]', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to retrieve projects',
      message: err.message
    });
  }
});

/**
 * POST /api/projects/sync
 * Admin / manual trigger to clear 10-minute cache and immediately sync from GitHub.
 */
router.post('/sync', async (req, res) => {
  try {
    projectsService.clearCache();
    const result = await projectsService.getMergedProjects({ force: true });

    // Force non-cached response on manual sync
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');

    return res.status(200).json({
      success: true,
      message: 'Projects successfully synchronized with GitHub',
      projects: result.projects,
      total: result.total,
      stats: result.stats,
      lastUpdated: result.lastUpdated
    });
  } catch (err) {
    console.error('[Projects Sync Error]', err);
    return res.status(500).json({
      success: false,
      error: 'Failed to synchronize with GitHub',
      message: err.message
    });
  }
});

/**
 * PUT /api/projects/settings
 * Admin: Update GitHub sync settings (includePortfolioRepo, includeForks, etc.)
 */
router.put('/settings', requireAuth, async (req, res) => {
  try {
    const { includePortfolioRepo, includeForks, includeArchived } = req.body || {};
    const content = await storage.getContent();
    
    content.githubSettings = {
      includePortfolioRepo: Boolean(includePortfolioRepo),
      includeForks: Boolean(includeForks),
      includeArchived: Boolean(includeArchived)
    };

    await storage.saveContent(content);
    projectsService.clearCache();

    return res.json({
      success: true,
      message: 'GitHub project sync settings saved',
      settings: content.githubSettings
    });
  } catch (err) {
    console.error('[GitHub Settings Error]', err);
    return res.status(500).json({ error: 'Failed to update GitHub settings' });
  }
});

module.exports = router;
