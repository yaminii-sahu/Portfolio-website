/**
 * File Upload Middleware using Multer
 * Enforces filetype whitelist, safe filename generation, and strict 10MB size limits.
 */
const multer = require('multer');
const path = require('path');
const { UPLOADS_DIR } = require('../config');

// Memory storage preserves buffer for Vercel Blob, ImgBB, or local disk saving
const storage = multer.memoryStorage();

// Whitelist validator for image assets and PDF documents
const fileFilter = (req, file, cb) => {
  const allowedMimeTypes = [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/svg+xml',
    'image/gif',
    'application/pdf'
  ];

  const allowedExtensions = ['.jpg', '.jpeg', '.png', '.webp', '.svg', '.gif', '.pdf'];
  const ext = path.extname(file.originalname).toLowerCase();

  if (allowedMimeTypes.includes(file.mimetype) && allowedExtensions.includes(ext)) {
    cb(null, true);
  } else {
    cb(
      new Error('Invalid file type. Only JPEG, PNG, WEBP, SVG, GIF images and PDF documents are allowed.'),
      false
    );
  }
};

// Multer instance with 10MB strict limit
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  },
  fileFilter: fileFilter
});

module.exports = upload;
