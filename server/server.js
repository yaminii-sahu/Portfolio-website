/**
 * Main Express Application Entry Point
 * Yamini Sahu — Front-End Developer & Designer Portfolio Backend
 * Production-ready server with security middleware, multi-page routing,
 * RESTful API endpoints, file uploads, and static asset serving.
 */
const express = require('express');
const path = require('path');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');

const { PORT, NODE_ENV, ROOT_DIR, UPLOADS_DIR } = require('./config');

const authRoutes = require('./routes/auth');
const contentRoutes = require('./routes/content');
const uploadRoutes = require('./routes/upload');
const contactRoutes = require('./routes/contact');
const integrationsRoutes = require('./routes/integrations');
const documentRoutes = require('./routes/document');
const projectsRoutes = require('./routes/projects');

const app = express();

// Trust reverse proxy (Render, Railway, Heroku, Cloudflare)
app.set('trust proxy', 1);

// Security Headers: Helmet with tailored Content Security Policy
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https:'],
        connectSrc: ["'self'"],
        frameSrc: ["'self'", 'blob:', 'data:'],
        objectSrc: ["'self'", 'blob:'],
        upgradeInsecureRequests: NODE_ENV === 'production' ? [] : null
      }
    },
    crossOriginEmbedderPolicy: false
  })
);

// CORS: Configured for same-origin security
app.use(
  cors({
    origin: true,
    credentials: true
  })
);

// Body and Cookie Parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(cookieParser());

// Static Asset Directories
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
app.use(express.static(PUBLIC_DIR));
app.use('/css', express.static(path.join(PUBLIC_DIR, 'css')));
app.use('/js', express.static(path.join(PUBLIC_DIR, 'js')));
app.use('/assets', express.static(path.join(PUBLIC_DIR, 'assets')));
app.use('/uploads', express.static(UPLOADS_DIR));

// Liveness & Health Probe
app.get(['/health', '/api/health'], (req, res) => {
  res.status(200).json({
    status: 'ok',
    environment: NODE_ENV,
    uptime: Math.floor(process.uptime()),
    timestamp: new Date().toISOString()
  });
});

// Mount API Routes
app.use('/api', authRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/content', contentRoutes);
app.use('/api/upload', uploadRoutes);
app.use('/api/contact', contactRoutes);
app.use('/api/messages', contactRoutes);
app.use('/api/integrations', integrationsRoutes);
app.use('/api/document', documentRoutes);
app.use('/api/projects', projectsRoutes);

// Direct /api/reset endpoint alias
app.post('/api/reset', (req, res, next) => {
  req.url = '/reset';
  contentRoutes(req, res, next);
});

// Clean Multi-Page HTML Routing
const pages = {
  '/': 'index.html',
  '/services': 'services.html',
  '/about': 'about.html',
  '/skills': 'skills.html',
  '/projects': 'projects.html',
  '/project': 'project.html',
  '/contact': 'contact.html'
};

Object.entries(pages).forEach(([routePath, fileName]) => {
  app.get(routePath, (req, res) => {
    res.sendFile(path.join(PUBLIC_DIR, fileName));
  });
});

// Fallback 404 Route Handler
app.use((req, res) => {
  if (req.path.startsWith('/api/')) {
    return res.status(404).json({ error: `API route ${req.method} ${req.path} not found` });
  }
  return res.status(404).sendFile(path.join(PUBLIC_DIR, '404.html'));
});

// Centralized Error-Handling Middleware
app.use((err, req, res, next) => {
  console.error('[Unhandled Error]', err.stack || err.message);
  const status = err.status || err.statusCode || 500;
  return res.status(status).json({
    error: err.message || 'Internal Server Error'
  });
});

// Start Express Server
if (require.main === module) {
  const server = app.listen(PORT, () => {
    console.log('====================================================');
    console.log(`🚀 Yamini Sahu Portfolio Server running on port ${PORT}`);
    console.log(`🌐 Local URL:   http://localhost:${PORT}`);
    console.log(`📁 Environment: ${NODE_ENV}`);
    console.log(`🔒 Hidden CMS:  Press 'Alt + Y' in browser`);
    console.log('====================================================');
  });

  server.on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.error('====================================================');
      console.error(`⚠️  Port ${PORT} is already in use by another process.`);
      console.error(`👉 To free port ${PORT} on Windows PowerShell, run:`);
      console.error(`   Stop-Process -Id (Get-NetTCPConnection -LocalPort ${PORT}).OwningProcess -Force`);
      console.error(`   Or specify a different port in your .env file (e.g. PORT=3001)`);
      console.error('====================================================');
      process.exit(1);
    } else {
      console.error('[Server Listen Error]', err);
    }
  });
}

module.exports = app;
