/**
 * GitHub Projects Synchronization Service
 * Automatically fetches and caches public repositories for https://github.com/yaminii-sahu.
 * Merges live GitHub data with administrative CMS overrides (pinned, custom descriptions, images, tags).
 */

const https = require('https');
const path = require('path');
const fs = require('fs');
const storage = require('./storage');
const {
  DATA_DIR,
  CONTENT_FILE,
  DEFAULT_CONTENT_FILE,
  readJsonFile,
  writeJsonFile
} = require('../config');

const GITHUB_USERNAME = process.env.GITHUB_USERNAME || 'yaminii-sahu';
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes cache in memory
const PROJECTS_CACHE_FILE = path.join(DATA_DIR, 'projects-cache.json');

// In-memory cache
let memoryCache = {
  data: null,
  timestamp: 0,
  rawRepos: []
};

/**
 * Make an HTTPS request to the GitHub API
 * @param {string} apiPath - API path e.g. /users/yaminii-sahu/repos?per_page=100&sort=updated
 * @returns {Promise<Array|Object>} Parsed JSON response
 */
function requestGithub(apiPath) {
  return new Promise((resolve, reject) => {
    const token = process.env.GITHUB_TOKEN;
    const headers = {
      'User-Agent': 'YaminiSahu-Portfolio-App',
      'Accept': 'application/vnd.github.v3+json'
    };

    if (token && token.trim()) {
      headers['Authorization'] = `token ${token.trim()}`;
    }

    const options = {
      hostname: 'api.github.com',
      path: apiPath,
      method: 'GET',
      headers
    };

    const req = https.request(options, (res) => {
      let rawData = '';
      res.on('data', chunk => { rawData += chunk; });
      res.on('end', () => {
        try {
          const json = JSON.parse(rawData);

          if (res.statusCode >= 200 && res.statusCode < 300) {
            resolve(json);
          } else {
            const errorMsg = json.message || `GitHub API error with status ${res.statusCode}`;
            const isRateLimit = res.statusCode === 403 || res.statusCode === 429;
            const err = new Error(errorMsg);
            err.statusCode = res.statusCode;
            err.isRateLimit = isRateLimit;
            err.resetTime = res.headers['x-ratelimit-reset'] ? new Date(res.headers['x-ratelimit-reset'] * 1000) : null;
            reject(err);
          }
        } catch (parseErr) {
          reject(new Error(`Failed to parse GitHub API response: ${parseErr.message}`));
        }
      });
    });

    req.on('error', (netErr) => {
      reject(netErr);
    });

    req.setTimeout(8000, () => {
      req.destroy(new Error('GitHub API request timed out after 8s'));
    });

    req.end();
  });
}

/**
 * Derive a clean, professional category from repository primary language or topics
 */
function deriveCategory(language, topics = []) {
  const t = (topics || []).map(x => String(x).toLowerCase());

  if (t.includes('design-system') || t.includes('design-tokens') || t.includes('ui-library')) return 'Design Systems';
  if (t.includes('flutter') || t.includes('mobile') || t.includes('android') || t.includes('ios')) return 'Mobile Apps';
  if (t.includes('ai') || t.includes('machine-learning') || t.includes('deep-learning') || t.includes('llm')) return 'AI & Machine Learning';
  if (t.includes('dashboard') || t.includes('web-app') || t.includes('fullstack')) return 'Web Apps';
  if (t.includes('interaction') || t.includes('canvas') || t.includes('webgl') || t.includes('animation')) return 'Interaction';

  const lang = (language || '').toLowerCase();
  switch (lang) {
    case 'typescript':
    case 'javascript':
    case 'html':
    case 'css':
    case 'scss':
      return 'Web Apps';
    case 'dart':
      return 'Mobile Apps';
    case 'python':
      return 'AI & Backend';
    case 'c++':
    case 'c':
    case 'rust':
    case 'go':
      return 'Systems & CLI';
    case 'swift':
    case 'kotlin':
      return 'Mobile Apps';
    default:
      return language || 'Web Apps';
  }
}

/**
 * Format repository name for display
 */
function formatRepoTitle(name) {
  if (!name) return 'Untitled Project';
  // If name has lowercase words separated by dashes or dots, make readable
  if (name.includes('-') || name.includes('_')) {
    return name
      .split(/[-_]/)
      .map(part => part.charAt(0).toUpperCase() + part.slice(1))
      .join(' ');
  }
  return name;
}

/**
 * Transform a raw GitHub repository item into our standardized Project schema
 */
function mapRepoToProject(repo) {
  const topics = Array.isArray(repo.topics) ? repo.topics : [];
  const primaryLang = repo.language || '';
  
  // Build tags: topics first, plus language if not already present
  const tags = [...topics];
  if (primaryLang && !tags.some(t => t.toLowerCase() === primaryLang.toLowerCase())) {
    tags.unshift(primaryLang);
  }

  const category = deriveCategory(primaryLang, topics);
  const repoFullName = repo.full_name || `${GITHUB_USERNAME}/${encodeURIComponent(repo.name)}`;
  const socialPreviewImage = `https://opengraph.githubassets.com/1/${repoFullName}`;
  const defaultDesc = repo.description || 'No description yet, add one in your GitHub repo or CMS.';

  // Automatically derive authentic project homepage image / mockup thumbnail
  let homepageImage = null;
  const repoLower = (repo.name || '').toLowerCase();

  if (repoLower.includes('yaschi')) {
    homepageImage = 'https://raw.githubusercontent.com/yaminii-sahu/YASCHI.com/main/preview.png';
  } else if (repoLower.includes('kishanverify') || repoLower.includes('kisanverify')) {
    homepageImage = 'https://raw.githubusercontent.com/yaminii-sahu/KishanVerify/main/docs/KisanVerify%20Agricultural%20Dashboard%20Mockup-1.png';
  } else if (repoLower.includes('likhai')) {
    homepageImage = '/assets/likhai-preview.svg';
  } else if (repo.homepage && (repo.homepage.startsWith('http://') || repo.homepage.startsWith('https://')) && !repo.homepage.includes('example.com')) {
    homepageImage = `https://s0.wp.com/mshots/v1/${encodeURIComponent(repo.homepage.trim())}?w=900&h=560`;
  }

  const projectImage = homepageImage || socialPreviewImage;

  return {
    id: repo.name.toLowerCase().replace(/[^a-z0-9_-]/g, '-'),
    repoName: repo.name,
    title: repo.name,
    category,
    summary: defaultDesc.length > 150 ? defaultDesc.slice(0, 147) + '...' : defaultDesc,
    description: defaultDesc,
    image: projectImage,
    gallery: [projectImage],
    tags,
    language: primaryLang,
    stargazers_count: repo.stargazers_count || 0,
    forks_count: repo.forks_count || 0,
    updated_at: repo.updated_at,
    created_at: repo.created_at,
    html_url: repo.html_url,
    githubUrl: repo.html_url,
    homepage: repo.homepage || '',
    liveUrl: repo.homepage || '',
    demoUrl: repo.homepage || '',
    visible: true,
    featured: false,
    isGithub: true
  };
}

/**
 * Load offline backup projects from local file
 */
function loadFallbackProjects() {
  let list = [];
  // 1. Try reading projects-cache.json
  if (fs.existsSync(PROJECTS_CACHE_FILE)) {
    try {
      const cached = readJsonFile(PROJECTS_CACHE_FILE);
      if (Array.isArray(cached) && cached.length > 0) {
        list = cached;
      }
    } catch (_) {}
  }

  // 2. Try reading projects from content.json
  if (list.length === 0 && fs.existsSync(CONTENT_FILE)) {
    try {
      const content = readJsonFile(CONTENT_FILE);
      if (Array.isArray(content.projects) && content.projects.length > 0) {
        list = content.projects;
      }
    } catch (_) {}
  }

  // 3. Fallback to default-content.json (always tracked in Git)
  if (list.length === 0) {
    try {
      const defaultContent = readJsonFile(DEFAULT_CONTENT_FILE);
      if (Array.isArray(defaultContent.projects) && defaultContent.projects.length > 0) {
        list = defaultContent.projects;
      }
    } catch (_) {}
  }

  return list.map(p => {
    const live = (p.liveUrl && !p.liveUrl.includes('example.com')) ? p.liveUrl : (p.homepage && !p.homepage.includes('example.com') ? p.homepage : (p.demoUrl && !p.demoUrl.includes('example.com') ? p.demoUrl : ''));
    return {
      ...p,
      liveUrl: live,
      demoUrl: live,
      homepage: live || p.homepage,
      hasLiveDemo: Boolean(live)
    };
  });
}

/**
 * Fetch raw repositories from GitHub with error and rate limit handling
 */
async function fetchGithubRepos() {
  const apiPath = `/users/${GITHUB_USERNAME}/repos?per_page=100&sort=updated`;
  try {
    const userRepos = await requestGithub(apiPath);
    if (!Array.isArray(userRepos)) {
      throw new Error('GitHub API did not return an array');
    }

    const repoMap = new Map();
    for (const r of userRepos) {
      if (r && r.full_name) repoMap.set(r.full_name.toLowerCase(), r);
    }

    // Also include public organization & collaborator repositories
    try {
      const token = (process.env.GITHUB_TOKEN || '').trim();
      if (token) {
        const authPublicRepos = await requestGithub('/user/repos?per_page=100&sort=updated&visibility=public&affiliation=owner,collaborator,organization_member');
        if (Array.isArray(authPublicRepos)) {
          for (const r of authPublicRepos) {
            if (r && !r.private && r.full_name && !repoMap.has(r.full_name.toLowerCase())) {
              repoMap.set(r.full_name.toLowerCase(), r);
            }
          }
        }
      } else {
        const orgs = await requestGithub(`/users/${GITHUB_USERNAME}/orgs`);
        if (Array.isArray(orgs)) {
          for (const org of orgs) {
            if (!org || !org.login) continue;
            const orgRepos = await requestGithub(`/orgs/${encodeURIComponent(org.login)}/repos?per_page=100&sort=updated`);
            if (Array.isArray(orgRepos)) {
              for (const r of orgRepos) {
                if (r && !r.private && r.full_name && !repoMap.has(r.full_name.toLowerCase())) {
                  repoMap.set(r.full_name.toLowerCase(), r);
                }
              }
            }
          }
        }
      }
    } catch (_) {
      // Non-fatal: still return personal public repos
    }

    return { repos: Array.from(repoMap.values()), source: 'github', error: null };
  } catch (err) {
    console.warn(`[GitHub Projects Sync] Warning: ${err.message}. Serving cached/fallback data.`);
    return { repos: null, source: 'fallback', error: err };
  }
}

/**
 * Main service method: Returns the unified, merged projects list.
 * Merges live GitHub data with administrative CMS overrides and manual projects.
 * @param {Object} options
 * @param {boolean} options.force - Force clear cache and refetch from GitHub
 * @returns {Promise<Object>} { projects, total, cached, source, lastUpdated, stats }
 */
async function getMergedProjects({ force = false } = {}) {
  const now = Date.now();
  const isCacheValid = !force && memoryCache.data && (now - memoryCache.timestamp < CACHE_TTL_MS);

  let rawRepos = null;
  let dataSource = 'github';
  let isFromCache = false;

  if (isCacheValid) {
    isFromCache = true;
    rawRepos = memoryCache.rawRepos;
    dataSource = 'cache';
  } else {
    const fetchResult = await fetchGithubRepos();
    if (fetchResult.repos) {
      rawRepos = fetchResult.repos;
      memoryCache.rawRepos = rawRepos;
      dataSource = 'github';
    } else {
      // GitHub API failed (network or rate limit)
      if (memoryCache.rawRepos && memoryCache.rawRepos.length > 0) {
        rawRepos = memoryCache.rawRepos;
        dataSource = 'stale-cache';
      } else {
        const fallback = loadFallbackProjects();
        if (fallback.length > 0) {
          // If we have fallback projects with full structure, return directly
          return {
            projects: fallback,
            total: fallback.length,
            cached: true,
            source: 'fallback',
            lastUpdated: new Date().toISOString(),
            stats: { totalRepos: fallback.length, filteredCount: 0 }
          };
        }
        rawRepos = [];
        dataSource = 'empty';
      }
    }
  }

  // Load CMS content via storage adapter to check for overrides and manual projects
  let contentData = {};
  try {
    contentData = await storage.getContent();
  } catch (_) {
    try {
      if (fs.existsSync(CONTENT_FILE)) {
        contentData = readJsonFile(CONTENT_FILE);
      }
    } catch (e) {}
  }

  const cmsOverrides = contentData.projectOverrides || {};
  const cmsProjects = Array.isArray(contentData.projects) ? contentData.projects : [];
  const cmsGithubSettings = contentData.githubSettings || {
    includePortfolioRepo: false,
    includeForks: false,
    includeArchived: false
  };

  // Filter raw GitHub repos
  const stats = {
    totalReposFound: rawRepos.length,
    forksSkipped: 0,
    archivedSkipped: 0,
    portfolioRepoSkipped: 0,
    included: 0
  };

  const filteredRepos = rawRepos.filter(repo => {
    // 1. Skip forks unless explicitly included
    if (repo.fork && !cmsGithubSettings.includeForks) {
      // Check if user specifically opted in for this repo
      const override = cmsOverrides[repo.name] || cmsOverrides[repo.name.toLowerCase()];
      if (!override || !override.include) {
        stats.forksSkipped++;
        return false;
      }
    }

    // 2. Skip archived unless explicitly included
    if (repo.archived && !cmsGithubSettings.includeArchived) {
      const override = cmsOverrides[repo.name] || cmsOverrides[repo.name.toLowerCase()];
      if (!override || !override.include) {
        stats.archivedSkipped++;
        return false;
      }
    }

    // 3. Skip Portfolio-website repository itself unless user marked it to include in CMS
    const isPortfolioRepo = repo.name.toLowerCase() === 'portfolio-website';
    if (isPortfolioRepo && !cmsGithubSettings.includePortfolioRepo) {
      const override = cmsOverrides[repo.name] || cmsOverrides[repo.name.toLowerCase()];
      if (!override || !override.include) {
        stats.portfolioRepoSkipped++;
        return false;
      }
    }

    return true;
  });

  stats.included = filteredRepos.length;

  // Map GitHub repos to project format
  const githubProjects = filteredRepos.map(repo => {
    const baseProject = mapRepoToProject(repo);

    // Check for CMS overrides by exact repoName, id, or matching githubUrl
    const override = cmsOverrides[repo.name] ||
      cmsOverrides[repo.name.toLowerCase()] ||
      cmsOverrides[baseProject.id] ||
      cmsProjects.find(p => {
        if (!p) return false;
        if (p.repoName && p.repoName.toLowerCase() === repo.name.toLowerCase()) return true;
        if (p.id === baseProject.id) return true;
        if (p.githubUrl && p.githubUrl.toLowerCase().includes(repo.name.toLowerCase())) return true;
        if (p.title && p.title.toLowerCase() === repo.name.toLowerCase()) return true;
        return false;
      });

    if (override) {
      // Prioritize authentic homepage image or custom user image over generic opengraph card
      let finalImage = baseProject.image;
      if (override.image && override.image.trim() && !override.image.includes('opengraph.githubassets.com')) {
        finalImage = override.image;
      }

      return {
        ...baseProject,
        title: override.title || baseProject.title,
        category: override.category || baseProject.category,
        summary: override.summary || override.description || baseProject.summary,
        description: override.description || baseProject.description,
        image: finalImage,
        gallery: (Array.isArray(override.gallery) && override.gallery.length > 0 && !override.gallery[0].includes('opengraph.githubassets.com')) ? override.gallery : [finalImage],
        tags: (Array.isArray(override.tags) && override.tags.length > 0) ? override.tags : baseProject.tags,
        liveUrl: (override.liveUrl && !override.liveUrl.includes('example.com')) ? override.liveUrl : (baseProject.liveUrl || (override.liveUrl && !override.liveUrl.includes('example.com') ? override.liveUrl : '')),
        demoUrl: (override.liveUrl && !override.liveUrl.includes('example.com')) ? override.liveUrl : (baseProject.demoUrl || (override.liveUrl && !override.liveUrl.includes('example.com') ? override.liveUrl : '')),
        homepage: (override.liveUrl && !override.liveUrl.includes('example.com')) ? override.liveUrl : (baseProject.homepage || (override.liveUrl && !override.liveUrl.includes('example.com') ? override.liveUrl : '')),
        hasLiveDemo: Boolean((override.liveUrl && !override.liveUrl.includes('example.com')) ? override.liveUrl : (baseProject.liveUrl || '')),
        githubUrl: override.githubUrl || baseProject.githubUrl,
        html_url: override.githubUrl || baseProject.html_url,
        visible: override.visible !== undefined ? override.visible : true,
        featured: override.featured !== undefined ? override.featured : false,
        pinned: override.featured !== undefined ? override.featured : false,
        order: override.order !== undefined ? override.order : 999,
        isCustomized: true
      };
    }

    return baseProject;
  });

  // Include manual non-GitHub projects created in the CMS
  // (Demo seed projects like proj-2, proj-3 are replaced by real GitHub repos unless explicitly marked isManual: true)
  const manualProjects = cmsProjects.filter(p => {
    if (!p) return false;
    // Check if explicitly created as a manual project by the user in the CMS
    if (p.isManual === true) return true;
    // If not flagged as isGithub and not a default demo seed project
    if (p.isGithub === false && !p.id?.startsWith('proj-')) return true;
    return false;
  });

  // Combine GitHub projects + manual projects
  const allProjects = [...githubProjects, ...manualProjects];

  // Sorting:
  // 1. Featured / Pinned first (featured === true)
  // 2. Within groups, sort by updated_at descending (newest first)
  allProjects.sort((a, b) => {
    const aFeatured = a.featured === true || a.pinned === true;
    const bFeatured = b.featured === true || b.pinned === true;

    if (aFeatured && !bFeatured) return -1;
    if (!aFeatured && bFeatured) return 1;

    // Both are featured or both are not featured: sort by updated_at desc
    const timeA = a.updated_at ? new Date(a.updated_at).getTime() : 0;
    const timeB = b.updated_at ? new Date(b.updated_at).getTime() : 0;
    return timeB - timeA;
  });

  // Update in-memory cache
  memoryCache.data = allProjects;
  memoryCache.timestamp = now;

  // Persist backup snapshot asynchronously
  try {
    writeJsonFile(PROJECTS_CACHE_FILE, allProjects);
  } catch (_) {}

  return {
    projects: allProjects,
    total: allProjects.length,
    cached: isFromCache,
    source: dataSource,
    lastUpdated: new Date(memoryCache.timestamp).toISOString(),
    stats
  };
}

/**
 * Force clear in-memory cache
 */
function clearCache() {
  memoryCache.data = null;
  memoryCache.timestamp = 0;
}

module.exports = {
  getMergedProjects,
  clearCache,
  GITHUB_USERNAME
};
