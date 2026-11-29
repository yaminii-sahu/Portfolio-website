/**
 * File Upload and Asset Management Routes Module
 * Handles multipart file uploads (images and PDF resumes) supporting
 * Vercel Blob, ImgBB CDN, and local disk storage fallback.
 */
const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { requireAuth } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { UPLOADS_DIR } = require('../config');
const storage = require('../services/storage');

/**
 * POST /api/upload
 * Admin only: Uploads a single file (image or PDF document up to 10MB).
 * Prioritizes Vercel Blob -> ImgBB CDN -> Local disk storage.
 */
router.post('/', requireAuth, (req, res) => {
  upload.single('file')(req, res, async (err) => {
    if (err) {
      console.error('[Upload Error]', err.message);
      return res.status(400).json({ error: err.message });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No file provided' });
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    const rawBase = path.basename(req.file.originalname, ext);
    const safeBase = rawBase
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .replace(/_{2,}/g, '_')
      .substring(0, 32);
    const filename = `${safeBase || 'upload'}-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`;
    const isImage = req.file.mimetype && req.file.mimetype.startsWith('image/');

    let fileUrl = null;
    let storageProvider = 'local';

    // 1. Try Vercel Blob if BLOB_READ_WRITE_TOKEN is configured
    if (process.env.BLOB_READ_WRITE_TOKEN) {
      try {
        const { put } = require('@vercel/blob');
        const blob = await put(filename, req.file.buffer, {
          access: 'public',
          token: process.env.BLOB_READ_WRITE_TOKEN
        });
        if (blob && blob.url) {
          fileUrl = blob.url;
          storageProvider = 'vercel-blob';
          console.log(`[Vercel Blob Upload Success] ${filename} -> ${fileUrl}`);
        }
      } catch (blobErr) {
        console.warn('[Vercel Blob Upload Warning, trying fallbacks]', blobErr.message);
      }
    }

    // 2. If image and Vercel Blob not used, try ImgBB CDN
    if (!fileUrl && isImage) {
      try {
        let imgbbKey = process.env.IMGBB_API_KEY;
        if (!imgbbKey) {
          const integrations = await storage.getIntegrations();
          if (integrations?.imgbb?.apiKey && integrations.imgbb.status === 'verified') {
            imgbbKey = integrations.imgbb.apiKey;
          }
        }

        if (imgbbKey) {
          const fd = new FormData();
          fd.append('image', new Blob([req.file.buffer], { type: req.file.mimetype }), req.file.originalname);

          const imgbbRes = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(imgbbKey)}`, {
            method: 'POST',
            body: fd
          });
          const imgbbData = await imgbbRes.json();
          if (imgbbRes.ok && imgbbData?.data?.url) {
            fileUrl = imgbbData.data.url;
            storageProvider = 'imgbb';
            console.log(`[ImgBB CDN Upload Success] ${filename} -> ${fileUrl}`);
          }
        }
      } catch (cloudErr) {
        console.warn('[ImgBB Upload Warning, falling back to local file]', cloudErr.message);
      }
    }

    // 3. Fallback: Save to local disk (development) or Data URI (read-only serverless fallback)
    if (!fileUrl) {
      try {
        const targetPath = path.join(UPLOADS_DIR, filename);
        fs.writeFileSync(targetPath, req.file.buffer);
        fileUrl = `/uploads/${filename}`;
        storageProvider = 'local';
      } catch (fsErr) {
        // In read-only serverless environment without Vercel Blob configured
        console.warn('[Disk Write Failed, using inline data URI fallback]:', fsErr.message);
        fileUrl = `data:${req.file.mimetype};base64,${req.file.buffer.toString('base64')}`;
        storageProvider = 'inline-data-uri';
      }
    }

    return res.status(201).json({
      success: true,
      message: 'File uploaded successfully',
      fileUrl: fileUrl,
      filename: filename,
      originalName: req.file.originalname,
      size: req.file.size,
      mimetype: req.file.mimetype,
      provider: storageProvider
    });
  });
});

/**
 * DELETE /api/upload/:filename
 * Admin only: Removes an uploaded file no longer needed.
 */
router.delete('/:filename', requireAuth, async (req, res) => {
  try {
    const rawFilename = req.params.filename;
    if (!rawFilename) {
      return res.status(400).json({ error: 'Filename parameter is required' });
    }

    // Check if it's a Vercel Blob URL / token
    if (process.env.BLOB_READ_WRITE_TOKEN && (rawFilename.startsWith('http://') || rawFilename.startsWith('https://'))) {
      try {
        const { del } = require('@vercel/blob');
        await del(rawFilename, { token: process.env.BLOB_READ_WRITE_TOKEN });
        return res.json({ success: true, message: `Blob ${rawFilename} deleted successfully` });
      } catch (_) {}
    }

    // Prevent path traversal attempts
    const safeFilename = path.basename(rawFilename);
    const targetFilePath = path.join(UPLOADS_DIR, safeFilename);

    if (fs.existsSync(targetFilePath)) {
      fs.unlinkSync(targetFilePath);
    }

    return res.json({
      success: true,
      message: `File ${safeFilename} deleted successfully`
    });
  } catch (err) {
    console.error('[Delete File Error]', err);
    return res.status(500).json({ error: 'Failed to delete file' });
  }
});

module.exports = router;
