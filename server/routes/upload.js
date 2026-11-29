/**
 * File Upload and Asset Management Routes Module
 * Handles multipart file uploads (images and PDF resumes) and deletion of unused assets.
 */
const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { requireAuth } = require('../middleware/auth');
const upload = require('../middleware/upload');
const { UPLOADS_DIR } = require('../config');

/**
 * POST /api/upload
 * Admin only: Uploads a single file (image or PDF document up to 5MB).
 * Returns the public relative URL for use in frontend templates.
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

    let fileUrl = `/uploads/${req.file.filename}`;
    const isImage = req.file.mimetype && req.file.mimetype.startsWith('image/');

    // If ImgBB is configured with autoUpload, mirror/upload directly to ImgBB CDN
    if (isImage) {
      try {
        const integrationsFile = path.join(path.dirname(UPLOADS_DIR), 'data', 'integrations.json');
        if (fs.existsSync(integrationsFile)) {
          const integrations = JSON.parse(fs.readFileSync(integrationsFile, 'utf-8'));
          if (integrations.imgbb?.apiKey && integrations.imgbb.status === 'verified') {
            const fileBuffer = fs.readFileSync(req.file.path);
            const fd = new FormData();
            fd.append('image', new Blob([fileBuffer], { type: req.file.mimetype }), req.file.originalname);

            const imgbbRes = await fetch(`https://api.imgbb.com/1/upload?key=${encodeURIComponent(integrations.imgbb.apiKey)}`, {
              method: 'POST',
              body: fd
            });
            const imgbbData = await imgbbRes.json();
            if (imgbbRes.ok && imgbbData?.data?.url) {
              fileUrl = imgbbData.data.url;
              console.log(`[ImgBB CDN Upload Success] Uploaded ${req.file.filename} -> ${fileUrl}`);
            }
          }
        }
      } catch (cloudErr) {
        console.warn('[ImgBB Upload Warning, falling back to local file]', cloudErr.message);
      }
    }

    return res.status(201).json({
      success: true,
      message: 'File uploaded successfully',
      fileUrl: fileUrl,
      filename: req.file.filename,
      originalName: req.file.originalname,
      size: req.file.size,
      mimetype: req.file.mimetype
    });
  });
});

/**
 * DELETE /api/upload/:filename
 * Admin only: Removes an uploaded file no longer needed.
 * Uses path.basename to guard against directory traversal attacks.
 */
router.delete('/:filename', requireAuth, (req, res) => {
  try {
    const rawFilename = req.params.filename;
    if (!rawFilename) {
      return res.status(400).json({ error: 'Filename parameter is required' });
    }

    // Prevent path traversal attempts (e.g., ../../etc/passwd)
    const safeFilename = path.basename(rawFilename);
    const targetFilePath = path.join(UPLOADS_DIR, safeFilename);

    if (!fs.existsSync(targetFilePath)) {
      return res.status(404).json({ error: 'File not found' });
    }

    // Delete the file from the uploads directory
    fs.unlinkSync(targetFilePath);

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
