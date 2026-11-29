/**
 * Configuration & Storage Initialization Module
 * Handles environment variables, path definitions, directory creation,
 * seed data bootstrapping, and atomic JSON file I/O operations.
 */
const path = require('path');
const fs = require('fs');
const dotenv = require('dotenv');

// Load environment variables from .env
dotenv.config();

const ROOT_DIR = path.resolve(__dirname, '..');

// Prioritize root /data directory, then env override, then fallback
const DATA_DIR = process.env.DATA_DIR || (
  fs.existsSync(path.join(ROOT_DIR, 'data')) 
    ? path.join(ROOT_DIR, 'data') 
    : path.join(ROOT_DIR, 'server', 'data')
);

const UPLOADS_DIR = process.env.UPLOADS_DIR || path.join(ROOT_DIR, 'uploads');
const CONTENT_FILE = path.join(DATA_DIR, 'content.json');
const DEFAULT_CONTENT_FILE = path.join(DATA_DIR, 'default-content.json');

// Ensure essential directories exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

// Fallback seed content if default-content.json is missing
const FALLBACK_SEED = {
  siteSettings: {
    name: 'Yamini Sahu',
    title: 'Front-End Developer & Designer',
    tagline: 'Crafting clean, accessible, and high-performance digital experiences with pixel perfection and modern web technologies.',
    logo: '/assets/logo.png',
    favicon: '/assets/logo.png',
    theme: 'system',
    themeDefaults: {
      defaultTheme: 'system',
      accentColorDark: '#ffffff',
      accentColorLight: '#5b21b6'
    },
    accentColors: {
      dark: '#ffffff',
      light: '#5b21b6'
    },
    socialLinks: {
      github: 'https://github.com',
      linkedin: 'https://linkedin.com'
    },
    cvFilePath: '/uploads/Yamini_Sahu_Resume.pdf',
    contactEmail: 'yaminisahu1302@gmail.com',
    contactPhone: '',
    contactLocation: 'Bhilai (Dist: DURG) Chhattisgarh',
    pageTitles: {},
    metaDescriptions: {}
  },
  services: [],
  approach: [],
  stats: [],
  skillGroups: [],
  projects: [],
  messages: [],
  navigation: [
    { id: 'home', label: 'Home', path: '/', visible: true, order: 1 },
    { id: 'services', label: 'Services', path: '/services', visible: true, order: 2 },
    { id: 'about', label: 'About', path: '/about', visible: true, order: 3 },
    { id: 'skills', label: 'Skills', path: '/skills', visible: true, order: 4 },
    { id: 'projects', label: 'Projects', path: '/projects', visible: true, order: 5 },
    { id: 'contact', label: 'Contact', path: '/contact', visible: false, order: 6 }
  ]
};

// Check and ensure default-content.json exists
if (!fs.existsSync(DEFAULT_CONTENT_FILE)) {
  const serverDefault = path.join(ROOT_DIR, 'server', 'data', 'default-content.json');
  if (fs.existsSync(serverDefault)) {
    fs.copyFileSync(serverDefault, DEFAULT_CONTENT_FILE);
  } else {
    fs.writeFileSync(DEFAULT_CONTENT_FILE, JSON.stringify(FALLBACK_SEED, null, 2), 'utf-8');
  }
}

// Ensure content.json exists; copy from default-content.json if not present
if (!fs.existsSync(CONTENT_FILE)) {
  fs.copyFileSync(DEFAULT_CONTENT_FILE, CONTENT_FILE);
  console.log('🌱 Bootstrapped initial content.json from seed template.');
}

/**
 * Helper: Read and parse a JSON file synchronously with error handling
 * @param {string} filePath - Absolute file path
 * @returns {object|array} Parsed JSON data
 */
function readJsonFile(filePath) {
  try {
    const raw = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(raw);
  } catch (err) {
    console.error(`[Storage Read Error] Failed reading ${filePath}:`, err.message);
    throw new Error(`Failed to read data from ${path.basename(filePath)}`);
  }
}

/**
 * Helper: Atomically write JSON data to file via a temporary swap file
 * Prevents corrupted files during power loss, restart, or concurrent operations.
 * @param {string} filePath - Target file path
 * @param {object|array} data - Data to serialize and persist
 */
function writeJsonFile(filePath, data) {
  const tempFile = `${filePath}.tmp.${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  try {
    fs.writeFileSync(tempFile, JSON.stringify(data, null, 2), 'utf-8');
    fs.renameSync(tempFile, filePath);
  } catch (err) {
    if (fs.existsSync(tempFile)) {
      try { fs.unlinkSync(tempFile); } catch (_) {}
    }
    console.error(`[Storage Write Error] Failed writing ${filePath}:`, err.message);
    throw new Error(`Failed to write data to ${path.basename(filePath)}`);
  }
}

module.exports = {
  PORT: process.env.PORT || 3000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  JWT_SECRET: process.env.JWT_SECRET || 'dev_secret_jwt_key_yamini_sahu_portfolio',
  ADMIN_PASSWORD_HASH: process.env.ADMIN_PASSWORD_HASH || '$2a$10$101vFqFavwCKccntrdCeHeel3lAtcb9tfYiEHZurRIP4vXQyLd0tm',
  ROOT_DIR,
  DATA_DIR,
  UPLOADS_DIR,
  CONTENT_FILE,
  DEFAULT_CONTENT_FILE,
  readJsonFile,
  writeJsonFile
};
