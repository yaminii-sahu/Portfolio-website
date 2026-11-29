/**
 * Document Proxy and Download Controller
 * Provides in-page PDF preview streaming and direct file download
 * without external redirects to Google Drive.
 */
const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const https = require('https');
const http = require('http');
const { UPLOADS_DIR, DATA_FILE } = require('../config');

/**
 * Read current portfolio content
 */
function getContent() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    }
  } catch (err) {
    console.error('[Document Route] Error reading content.json:', err);
  }
  return {};
}

/**
 * Extract Google Drive file ID from varied share URLs
 */
function extractGoogleDriveId(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  const fileMatch = trimmed.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (fileMatch && fileMatch[1]) return fileMatch[1];
  const openMatch = trimmed.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/);
  if (openMatch && openMatch[1]) return openMatch[1];
  const ucMatch = trimmed.match(/drive\.google\.com\/uc\?(?:export=download&)?id=([a-zA-Z0-9_-]+)/);
  if (ucMatch && ucMatch[1]) return ucMatch[1];
  const userContentMatch = trimmed.match(/drive\.usercontent\.google\.com\/download\?id=([a-zA-Z0-9_-]+)/);
  if (userContentMatch && userContentMatch[1]) return userContentMatch[1];
  return null;
}

/**
 * Follow HTTP redirects and return response stream
 */
function fetchRemoteStream(url, maxRedirects = 5) {
  return new Promise((resolve, reject) => {
    if (maxRedirects <= 0) {
      return reject(new Error('Too many HTTP redirects'));
    }
    const client = url.startsWith('https:') ? https : http;
    const req = client.get(
      url,
      {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          Accept: 'application/pdf,application/octet-stream,*/*'
        }
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          let redirectUrl = res.headers.location;
          if (!redirectUrl.startsWith('http')) {
            const origin = new URL(url).origin;
            redirectUrl = new URL(redirectUrl, origin).href;
          }
          return resolve(fetchRemoteStream(redirectUrl, maxRedirects - 1));
        }
        if (res.statusCode !== 200) {
          return reject(new Error(`Failed to fetch file: HTTP ${res.statusCode}`));
        }
        resolve(res);
      }
    );
    req.on('error', reject);
  });
}

/**
 * Fetch Google Drive file buffer with local disk cache
 */
async function getDriveFileBuffer(fileId) {
  const cacheFile = path.join(UPLOADS_DIR, `drive_cache_${fileId}.pdf`);
  if (fs.existsSync(cacheFile)) {
    const stats = fs.statSync(cacheFile);
    if (stats.size > 2000) {
      return fs.readFileSync(cacheFile);
    }
  }

  // Primary Google Drive direct stream
  const directUrl = `https://drive.usercontent.google.com/download?id=${fileId}&export=download`;
  try {
    const stream = await fetchRemoteStream(directUrl);
    return await new Promise((resolve, reject) => {
      const chunks = [];
      stream.on('data', chunk => chunks.push(chunk));
      stream.on('end', () => {
        const buffer = Buffer.concat(chunks);
        if (buffer.length > 500) {
          try {
            fs.writeFileSync(cacheFile, buffer);
          } catch (_) {}
        }
        resolve(buffer);
      });
      stream.on('error', reject);
    });
  } catch (err) {
    // Secondary fallback URL format
    const fallbackUrl = `https://drive.google.com/uc?export=download&id=${fileId}`;
    const stream = await fetchRemoteStream(fallbackUrl);
    return await new Promise((resolve, reject) => {
      const chunks = [];
      stream.on('data', chunk => chunks.push(chunk));
      stream.on('end', () => {
        const buffer = Buffer.concat(chunks);
        if (buffer.length > 500) {
          try {
            fs.writeFileSync(cacheFile, buffer);
          } catch (_) {}
        }
        resolve(buffer);
      });
      stream.on('error', reject);
    });
  }
}

/**
 * Core handler for in-page preview and direct download
 */
async function handleDocument(req, res, isDownload) {
  let requestedUrl = (req.query.url || '').trim();
  const docType = (req.query.type || '').trim().toLowerCase();
  const content = getContent();

  // If no URL specified, look up from profile content
  if (!requestedUrl) {
    if (docType === 'cv') {
      requestedUrl = content.profile?.cvUrl || content.siteSettings?.cvUrl || '/uploads/Yamini_Sahu_CV.pdf';
    } else {
      requestedUrl = content.profile?.resumeUrl || content.siteSettings?.resumeUrl || '/uploads/Yamini_Sahu_Resume.pdf';
    }
  }

  let fileName = (req.query.name || '').trim();
  if (!fileName) {
    if (docType === 'cv' || requestedUrl.toLowerCase().includes('cv')) {
      fileName = content.profile?.cvFileName || content.siteSettings?.cvFileName || 'Yamini_Sahu_CV.pdf';
    } else {
      fileName = content.profile?.resumeFileName || content.siteSettings?.resumeFileName || 'Yamini_Sahu_Resume.pdf';
    }
  }
  if (!fileName.toLowerCase().endsWith('.pdf')) {
    fileName += '.pdf';
  }

  const disposition = isDownload ? 'attachment' : 'inline';

  // 1. Google Drive Link
  const driveId = extractGoogleDriveId(requestedUrl);
  if (driveId) {
    try {
      const pdfBuffer = await getDriveFileBuffer(driveId);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `${disposition}; filename="${fileName}"`);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      return res.send(pdfBuffer);
    } catch (driveErr) {
      console.warn('[Document Route] Drive fetch error, falling back to local file:', driveErr.message);
    }
  }

  // 2. Local uploads file (/uploads/...)
  let localFileName = requestedUrl.replace(/^\/uploads\//, '').replace(/^uploads[\\/]/, '');
  let localPath = path.join(UPLOADS_DIR, localFileName);

  if (fs.existsSync(localPath) && fs.statSync(localPath).isFile()) {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${fileName}"`);
    return res.sendFile(localPath);
  }

  // 3. Fallback to canonical PDF in UPLOADS_DIR
  const isCv = docType === 'cv' || requestedUrl.toLowerCase().includes('cv');
  const canonicalName = isCv ? 'Yamini_Sahu_CV.pdf' : 'Yamini_Sahu_Resume.pdf';
  const canonicalPath = path.join(UPLOADS_DIR, canonicalName);

  if (fs.existsSync(canonicalPath)) {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `${disposition}; filename="${fileName}"`);
    return res.sendFile(canonicalPath);
  }

  // Find any PDF in UPLOADS_DIR
  try {
    const files = fs.readdirSync(UPLOADS_DIR).filter(f => f.endsWith('.pdf'));
    const matched = files.find(f => isCv ? f.toLowerCase().includes('cv') : f.toLowerCase().includes('resume')) || files[0];
    if (matched) {
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `${disposition}; filename="${fileName}"`);
      return res.sendFile(path.join(UPLOADS_DIR, matched));
    }
  } catch (_) {}

  return res.status(404).send('Document not found');
}

// In-Page Preview Stream (inline)
router.get('/preview', (req, res) => handleDocument(req, res, false));

// Direct File Download Stream (attachment)
router.get('/download', (req, res) => handleDocument(req, res, true));

module.exports = router;
