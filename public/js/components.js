/**
 * Shared Site Components Module
 * Renders common Sticky Header, Nav, Mobile Drawer, Theme Toggle,
 * Scroll Progress Bar, Back-to-Top Button, Footer, and Page Transitions.
 */

(function () {
  'use strict';

  // Determine current route path
  function getCurrentPath() {
    let path = window.location.pathname.toLowerCase();
    // Normalize trailing slash
    if (path.endsWith('/') && path.length > 1) {
      path = path.slice(0, -1);
    }
    // Strip .html extension
    if (path.endsWith('.html')) {
      path = path.slice(0, -5);
    }
    // Match known page suffixes so subpath hosting (e.g. /Portfolio-website/services.html) works
    const known = ['services', 'about', 'skills', 'projects', 'project', 'contact'];
    const lastSeg = path.split('/').filter(Boolean).pop() || '';
    if (known.includes(lastSeg)) {
      return '/' + lastSeg;
    }
    return '/';
  }

  // Resolve internal page routes to relative .html URLs so multi-page works on GitHub Pages, file://, Vercel, and Express
  function resolvePageHref(rawPath) {
    if (!rawPath || typeof rawPath !== 'string') return './index.html';
    if (rawPath.startsWith('http://') || rawPath.startsWith('https://') || rawPath.startsWith('#') || rawPath.startsWith('mailto:')) {
      return rawPath;
    }
    const [basePart, queryPart] = rawPath.split('?');
    const clean = (basePart || '/').replace(/\/+$/, '') || '/';
    const suffix = queryPart ? `?${queryPart}` : '';
    if (clean === '/' || clean === '/index' || clean === '/index.html') return `./index.html${suffix}`;
    const lastSeg = clean.split('/').filter(Boolean).pop() || 'index';
    const pageName = lastSeg.endsWith('.html') ? lastSeg : `${lastSeg}.html`;
    return `./${pageName}${suffix}`;
  }

  // Determine current page key (home, services, about, skills, projects, contact, projectDetail)
  function getCurrentPageKey() {
    const path = getCurrentPath();
    if (path === '/' || path === '') return 'home';
    if (path.startsWith('/services')) return 'services';
    if (path.startsWith('/about')) return 'about';
    if (path.startsWith('/skills')) return 'skills';
    if (path.startsWith('/projects')) return 'projects';
    if (path.startsWith('/project')) return 'projectDetail';
    if (path.startsWith('/contact')) return 'contact';
    return 'home';
  }

  // Render Top Scroll Progress Bar
  function renderScrollProgress() {
    if (document.getElementById('scroll-progress-bar')) return;
    const bar = document.createElement('div');
    bar.id = 'scroll-progress-bar';
    bar.className = 'scroll-progress-bar';
    document.body.prepend(bar);

    window.addEventListener('scroll', () => {
      const scrollHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = scrollHeight > 0 ? (window.scrollY / scrollHeight) * 100 : 0;
      bar.style.width = `${progress}%`;
    }, { passive: true });
  }

  // Render Back-To-Top Button
  function renderBackToTop() {
    if (document.getElementById('back-to-top-btn')) return;
    const btn = document.createElement('button');
    btn.id = 'back-to-top-btn';
    btn.className = 'back-to-top-btn';
    btn.setAttribute('aria-label', 'Back to top of page');
    btn.innerHTML = `
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <polyline points="18 15 12 9 6 15"></polyline>
      </svg>
    `;
    document.body.appendChild(btn);

    window.addEventListener('scroll', () => {
      if (window.scrollY > 350) {
        btn.classList.add('visible');
      } else {
        btn.classList.remove('visible');
      }
    }, { passive: true });

    btn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // Apply Logo Styles & Custom Properties
  function applyLogoStyles(logoConfig) {
    const cfg = (typeof logoConfig === 'object' && logoConfig !== null) ? logoConfig : {};
    const root = document.documentElement;

    const size = parseInt(cfg.size, 10) || 42;
    const fontSize = parseInt(cfg.fontSize, 10) || Math.round(size * 0.42);
    const radius = cfg.borderRadius !== undefined ? `${cfg.borderRadius}%` : '50%';

    root.style.setProperty('--logo-mark-size', `${size}px`);
    root.style.setProperty('--logo-radius', radius);
    root.style.setProperty('--logo-font-family', cfg.fontFamily || "'Poppins', sans-serif");
    root.style.setProperty('--logo-font-size', `${fontSize}px`);
    root.style.setProperty('--logo-font-weight', cfg.fontWeight || '700');
    root.style.setProperty('--logo-letter-spacing', `${cfg.letterSpacing ?? 1}px`);
    root.style.setProperty('--logo-border-width', `${cfg.borderWidth ?? 1}px`);

    if (cfg.color) {
      root.style.setProperty('--logo-color', cfg.color);
    } else {
      root.style.removeProperty('--logo-color');
    }

    if (cfg.bgColor) {
      root.style.setProperty('--logo-bg', cfg.bgColor);
    } else {
      root.style.removeProperty('--logo-bg');
    }

    if (cfg.borderColor) {
      root.style.setProperty('--logo-border-color', cfg.borderColor);
    } else {
      root.style.removeProperty('--logo-border-color');
    }

    updateMonogramFavicon(cfg);
  }

  // Generate SVG Favicon data URI from monogram
  function updateMonogramFavicon(logoConfig) {
    const cfg = (typeof logoConfig === 'object' && logoConfig !== null) ? logoConfig : {};
    const text = cfg.text || 'YS';
    const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
    const isLight = currentTheme === 'light';
    const bg = isLight ? '#E6E6FA' : '#111114';
    const stroke = isLight ? 'rgba(0,0,0,0.18)' : 'rgba(255,255,255,0.2)';
    const fill = isLight ? '#1a1a2e' : '#ffffff';

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="${bg}" stroke="${stroke}" stroke-width="2"/><text x="32" y="39" text-anchor="middle" font-family="system-ui, -apple-system, Poppins, sans-serif" font-weight="700" font-size="22" letter-spacing="1" fill="${fill}">${text}</text></svg>`;
    const svgUri = `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

    let icon = document.querySelector('link[rel="icon"]');
    if (!icon) {
      icon = document.createElement('link');
      icon.rel = 'icon';
      document.head.appendChild(icon);
    }
    icon.type = 'image/svg+xml';
    icon.href = svgUri;

    let appleIcon = document.querySelector('link[rel="apple-touch-icon"]');
    if (!appleIcon) {
      appleIcon = document.createElement('link');
      appleIcon.rel = 'apple-touch-icon';
      document.head.appendChild(appleIcon);
    }
    appleIcon.href = svgUri;
  }

  // Render HTML Monogram Logo Mark
  function renderLogoMark(logoConfig, extraClass = '') {
    const cfg = (typeof logoConfig === 'object' && logoConfig !== null) ? logoConfig : {};
    const text = escapeHtml(cfg.text || 'YS');
    return `
      <span class="site-logo-mark ${extraClass}">
        <span class="site-logo-text">${text}</span>
      </span>
    `;
  }

  // Render Shared Header / Navbar
  function renderHeader(content) {
    const headerContainer = document.getElementById('site-header-container');
    if (!headerContainer) return;

    const data = content || window.portfolioData || {};
    const currentPath = getCurrentPath();
    const logoConfig = data.siteSettings?.logo || { text: 'YS', size: 42, fontSize: 17, fontWeight: '700', letterSpacing: 1, borderRadius: 50 };

    applyLogoStyles(logoConfig);

    const navItems = data.navigation || [
      { id: 'home', label: 'Home', path: '/', visibleInNav: true },
      { id: 'services', label: 'Services', path: '/services', visibleInNav: true },
      { id: 'about', label: 'About', path: '/about', visibleInNav: true },
      { id: 'skills', label: 'Skills', path: '/skills', visibleInNav: true },
      { id: 'projects', label: 'Projects', path: '/projects', visibleInNav: true }
    ];

    const visibleNavItems = navItems.filter(item => item.visibleInNav !== false);

    const navLinksHtml = visibleNavItems.map(item => {
      const isActive = currentPath === item.path || (item.path !== '/' && currentPath.startsWith(item.path));
      return `
        <li>
          <a href="${resolvePageHref(item.path)}" class="nav-link ${isActive ? 'active' : ''}">${escapeHtml(item.label)}</a>
        </li>
      `;
    }).join('');

    headerContainer.innerHTML = `
      <header class="site-header" id="site-header">
        <div class="container navbar">
          <!-- Monogram Logo Mark (HTML/CSS, Sharp at every resolution) -->
          <a href="./index.html" class="site-logo-link" id="nav-logo-link" aria-label="Yamini Sahu - Home">
            ${renderLogoMark(logoConfig)}
          </a>

          <!-- Centered Pill Nav -->
          <nav class="nav-pill-wrapper" aria-label="Main Navigation">
            <ul class="nav-links" id="nav-links-list">
              ${navLinksHtml}
            </ul>
          </nav>

          <!-- Nav Right (Theme Toggle + Talk CTA + Hamburger) -->
          <div class="nav-right">
            <!-- Accessible Light/Dark Mode Toggle -->
            <button class="theme-toggle-btn" id="theme-toggle-btn" aria-label="Toggle color theme" aria-pressed="false" tabindex="0">
              <!-- Dynamically populated by ThemeEngine -->
            </button>

            <a href="./contact.html" class="btn-outline ${currentPath === '/contact' ? 'active' : ''}" id="nav-contact-btn">
              Let's Talk
            </a>

            <button class="hamburger" id="hamburger-btn" aria-label="Toggle navigation menu" aria-expanded="false">
              <span></span>
              <span></span>
              <span></span>
            </button>
          </div>
        </div>
      </header>

      <!-- Mobile Drawer Navigation -->
      <div class="mobile-overlay-backdrop" id="mobile-backdrop"></div>
      <aside class="mobile-nav-drawer" id="mobile-drawer" aria-label="Mobile Navigation Drawer">
        <div style="display: flex; align-items: center; margin-bottom: 24px;">
          <a href="./index.html" class="site-logo-link" aria-label="Yamini Sahu - Home">
            ${renderLogoMark(logoConfig)}
          </a>
        </div>
        <ul class="mobile-nav-links">
          ${visibleNavItems.map(item => {
            const isActive = currentPath === item.path || (item.path !== '/' && currentPath.startsWith(item.path));
            return `<li><a href="${resolvePageHref(item.path)}" class="mobile-nav-link ${isActive ? 'active' : ''}">${escapeHtml(item.label)}</a></li>`;
          }).join('')}
          <li><a href="./contact.html" class="mobile-nav-link ${currentPath === '/contact' ? 'active' : ''}">Contact</a></li>
        </ul>
        <div style="margin-top: auto; padding-top: 24px;">
          <a href="./contact.html" class="btn-outline" style="width: 100%; text-align: center;">Let's Talk</a>
        </div>
      </aside>
    `;

    setupHeaderSticky();
    setupMobileNav();

    // Trigger theme engine button update
    if (window.ThemeEngine) {
      const theme = document.documentElement.getAttribute('data-theme') || 'dark';
      window.ThemeEngine.applyTheme(theme, false);
    }
  }

  // Render Shared Footer
  function renderFooter(content) {
    const footerContainer = document.getElementById('site-footer-container');
    if (!footerContainer) return;

    const data = content || window.portfolioData || {};
    const logoConfig = data.siteSettings?.logo || { text: 'YS', size: 42, fontSize: 17, fontWeight: '700', letterSpacing: 1, borderRadius: 50 };
    const currentYear = new Date().getFullYear();
    const copyText = data.footer?.text || `© ${currentYear} Yamini Sahu. All rights reserved.`;
    const subText = data.footer?.subtext || 'Designed & coded with attention to every pixel and keystroke.';

    footerContainer.innerHTML = `
      <footer class="site-footer">
        <div class="container footer-content">
          <!-- Monogram Logo Mark in Footer -->
          <a href="./index.html" class="site-logo-link" aria-label="Yamini Sahu - Home">
            ${renderLogoMark(logoConfig, 'footer-logo-mark')}
          </a>

          <div class="footer-nav">
            <a href="./index.html">Home</a>
            <a href="./services.html">Services</a>
            <a href="./about.html">About</a>
            <a href="./skills.html">Skills</a>
            <a href="./projects.html">Projects</a>
            <a href="./contact.html">Contact</a>
          </div>
          <p class="footer-copy" id="footer-text" data-cms-path="footer.text">${escapeHtml(copyText)}</p>
          <p class="footer-sub" id="footer-subtext" data-cms-path="footer.subtext">${escapeHtml(subText)}</p>
        </div>
      </footer>
    `;
  }

  // Update Favicon (backwards compatibility wrapper)
  function updateFavicon(logoConfig) {
    updateMonogramFavicon(logoConfig);
  }

  // Setup Sticky Header on Scroll
  function setupHeaderSticky() {
    const header = document.getElementById('site-header');
    if (!header) return;

    const onScroll = () => {
      if (window.scrollY > 20) {
        header.classList.add('scrolled');
      } else {
        header.classList.remove('scrolled');
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // Setup Mobile Drawer
  function setupMobileNav() {
    const hamburger = document.getElementById('hamburger-btn');
    const drawer = document.getElementById('mobile-drawer');
    const backdrop = document.getElementById('mobile-backdrop');
    if (!hamburger || !drawer || !backdrop) return;

    function toggle(open) {
      drawer.classList.toggle('open', open);
      backdrop.classList.toggle('open', open);
      hamburger.classList.toggle('open', open);
      hamburger.setAttribute('aria-expanded', String(open));
      document.body.style.overflow = open ? 'hidden' : '';
    }

    hamburger.addEventListener('click', () => {
      const isOpen = drawer.classList.contains('open');
      toggle(!isOpen);
    });

    backdrop.addEventListener('click', () => toggle(false));
  }

  // Page Transitions (Fade-in on load, fade-out on internal link click)
  function setupPageTransitions() {
    document.body.classList.add('page-enter-active');
    setTimeout(() => {
      document.body.classList.remove('page-enter-active');
    }, 280);

    // Intercept internal links for quick 150ms smooth exit transition
    document.addEventListener('click', (e) => {
      const link = e.target.closest('a');
      if (!link) return;

      const href = link.getAttribute('href');
      const target = link.getAttribute('target');

      // Ignore external, anchor hash, or mailto/tel links
      if (
        !href ||
        href.startsWith('#') ||
        href.startsWith('mailto:') ||
        href.startsWith('tel:') ||
        target === '_blank' ||
        e.ctrlKey ||
        e.metaKey ||
        e.shiftKey
      ) {
        return;
      }

      // Ensure URL is on the same origin
      const url = new URL(href, window.location.origin);
      if (url.origin !== window.location.origin) return;

      // Avoid transitioning to the exact same URL
      if (url.pathname === window.location.pathname && url.search === window.location.search) {
        return;
      }

      e.preventDefault();
      document.body.classList.add('page-exit-active');

      setTimeout(() => {
        window.location.href = href;
      }, 150);
    });
  }

  // Update Page SEO and Title
  function updatePageSEO(content) {
    const pageKey = getCurrentPageKey();
    const seoData = content?.pagesSeo?.[pageKey];
    if (!seoData) return;

    if (seoData.title) {
      document.title = seoData.title;
    }

    // Meta description
    if (seoData.description) {
      let metaDesc = document.querySelector('meta[name="description"]');
      if (!metaDesc) {
        metaDesc = document.createElement('meta');
        metaDesc.name = 'description';
        document.head.appendChild(metaDesc);
      }
      metaDesc.content = seoData.description;
    }

    // OG Title
    if (seoData.ogTitle) {
      let ogTitle = document.querySelector('meta[property="og:title"]');
      if (!ogTitle) {
        ogTitle = document.createElement('meta');
        ogTitle.setAttribute('property', 'og:title');
        document.head.appendChild(ogTitle);
      }
      ogTitle.content = seoData.ogTitle;
    }
  }

  // Scroll-reveal IntersectionObserver
  function setupScrollReveal() {
    const revealEls = document.querySelectorAll('.reveal-fade-up');
    if (!revealEls.length) return;

    if (!('IntersectionObserver' in window)) {
      revealEls.forEach(el => el.classList.add('visible'));
      return;
    }

    const observer = new IntersectionObserver((entries, obs) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          obs.unobserve(entry.target);
        }
      });
    }, {
      rootMargin: '0px 0px -40px 0px',
      threshold: 0.1
    });

    revealEls.forEach(el => observer.observe(el));
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Initialize common components
  async function initComponents() {
    renderScrollProgress();
    renderBackToTop();
    setupPageTransitions();

    // Fetch content & render header/footer
    if (window.portfolioAPI) {
      const content = await window.portfolioAPI.getContent();
      renderHeader(content);
      renderFooter(content);
      updatePageSEO(content);
      setupScrollReveal();
    }
  }

  document.addEventListener('DOMContentLoaded', initComponents);

  window.Components = {
    renderHeader,
    renderFooter,
    renderLogoMark,
    applyLogoStyles,
    updateMonogramFavicon,
    updatePageSEO,
    updateFavicon,
    getCurrentPath,
    getCurrentPageKey,
    setupScrollReveal
  };

})();
