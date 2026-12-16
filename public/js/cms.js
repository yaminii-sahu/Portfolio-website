/**
 * Hidden CMS Module — Multi-Page & Modular Editor
 * Triggered by shortcut 'Alt + Y'. Features page-specific editors (Home, Services, About,
 * Skills, Projects, Contact) + dedicated Global Settings (Theme, Monogram Logo,
 * Radiant Glow Cursor, Navigation, SEO, Animations).
 */

(function () {
  'use strict';

  // CMS State
  let cmsActive = false;
  let cmsDraft = null;
  let isDrawerOpen = false;
  let activeTab = 'page'; // 'page' or 'global'
  let selectedPage = 'home'; // 'home', 'services', 'about', 'skills', 'projects', 'contact'
  let currentViewport = 'desktop'; // 'desktop', 'tablet', or 'mobile'
  let visibilityTimer = null;
  let idleTimer = null;
  let pendingVisibilityLock = false;

  let cmsAuthToken = '';
  try {
    cmsAuthToken = sessionStorage.getItem('cms_admin_token') || '';
  } catch (e) {}

  function getApiBaseUrl() {
    if (window.location.protocol === 'file:') {
      return 'http://localhost:3000';
    }
    return '';
  }

  async function apiFetch(path, options = {}) {
    const url = (path.startsWith('http://') || path.startsWith('https://')) 
      ? path 
      : `${getApiBaseUrl()}${path}`;

    const headers = Object.assign({}, options.headers || {});
    if (cmsAuthToken && !headers['Authorization']) {
      headers['Authorization'] = `Bearer ${cmsAuthToken}`;
    }

    const fetchOpts = Object.assign({
      credentials: 'include'
    }, options, { headers });

    return fetch(url, fetchOpts);
  }

  document.addEventListener('DOMContentLoaded', () => {
    initCMS();
  });

  function initCMS() {
    if (window.self !== window.top) {
      // In preview iframe - disable CMS triggers inside the frame
      return;
    }
    setupKeyboardTrigger();
    setupLoginModal();
    setupBannerControls();
    setupFooterButtons();
    setupAutoLock();
  }

  /**
   * Listen for 'Alt + Y' key to trigger CMS Studio and 'Escape' to close
   */
  function setupKeyboardTrigger() {
    window.addEventListener('keydown', async (e) => {
      const activeEl = document.activeElement;
      const tag = activeEl ? activeEl.tagName.toLowerCase() : '';
      const isEditable = activeEl && (activeEl.isContentEditable || activeEl.getAttribute('contenteditable') === 'true');

      if (tag === 'input' || tag === 'textarea' || tag === 'select' || isEditable) {
        return;
      }

      const isAltY = e.altKey && (e.key === 'y' || e.key === 'Y' || e.code === 'KeyY');
      if (isAltY || e.key === '1') {
        e.preventDefault();
        await handleCMSTrigger();
      } else if (e.key === 'Escape') {
        closeAllCMS();
      }
    });
  }

  /**
   * Handle 'Alt + Y' key press
   */
  async function handleCMSTrigger() {
    if (cmsActive) {
      toggleDrawer();
      return;
    }

    try {
      const res = await apiFetch('/api/auth/check');
      const data = await res.json();

      if (data.authenticated) {
        startLiveEditMode();
      } else {
        openLoginModal();
      }
    } catch (err) {
      openLoginModal();
    }
  }

  /**
   * Login Modal
   */
  function openLoginModal() {
    const modal = document.getElementById('cms-login-modal');
    const pwdInput = document.getElementById('cms-password');
    const errorEl = document.getElementById('cms-login-error');
    const toggleBtn = document.getElementById('cms-password-toggle-btn');

    if (modal) {
      modal.classList.add('active');
      modal.setAttribute('aria-hidden', 'false');
      if (errorEl) errorEl.textContent = '';
      if (pwdInput) {
        pwdInput.type = 'password';
        pwdInput.value = '';
        setTimeout(() => pwdInput.focus(), 100);
      }
      if (toggleBtn) {
        const showIcon = toggleBtn.querySelector('.eye-show');
        const hideIcon = toggleBtn.querySelector('.eye-hide');
        if (showIcon) showIcon.style.display = 'block';
        if (hideIcon) hideIcon.style.display = 'none';
        toggleBtn.setAttribute('aria-label', 'Show password');
        toggleBtn.setAttribute('title', 'Show password');
      }
    }
  }

  function closeLoginModal() {
    const modal = document.getElementById('cms-login-modal');
    if (modal) {
      modal.classList.remove('active');
      modal.setAttribute('aria-hidden', 'true');
    }
  }

  function setupLoginModal() {
    const closeBtn = document.getElementById('cms-modal-close');
    const form = document.getElementById('cms-login-form');
    const errorEl = document.getElementById('cms-login-error');
    const submitBtn = document.getElementById('cms-login-submit');
    const toggleBtn = document.getElementById('cms-password-toggle-btn');

    if (closeBtn) closeBtn.addEventListener('click', closeLoginModal);

    if (toggleBtn) {
      toggleBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const pwdInput = document.getElementById('cms-password');
        if (!pwdInput) return;
        const isPassword = pwdInput.type === 'password';
        pwdInput.type = isPassword ? 'text' : 'password';

        const showIcon = toggleBtn.querySelector('.eye-show');
        const hideIcon = toggleBtn.querySelector('.eye-hide');
        if (showIcon) showIcon.style.display = isPassword ? 'none' : 'block';
        if (hideIcon) hideIcon.style.display = isPassword ? 'block' : 'none';
        toggleBtn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
        toggleBtn.setAttribute('title', isPassword ? 'Hide password' : 'Show password');
        pwdInput.focus();
      });
    }

    const backdrop = document.getElementById('cms-login-modal');
    if (backdrop) {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) closeLoginModal();
      });
    }

    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const pwdInput = document.getElementById('cms-password');
        const password = pwdInput ? pwdInput.value : '';

        if (!password) return;

        submitBtn.disabled = true;
        submitBtn.textContent = 'Verifying...';
        if (errorEl) errorEl.textContent = '';

        try {
          const res = await apiFetch('/api/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password })
          });

          const rawText = await res.text();
          let data = {};
          try {
            data = JSON.parse(rawText);
          } catch (_) {
            if (errorEl) {
              errorEl.textContent = res.status === 404
                ? 'Backend API (/api/login) not found on this host (404). Ensure the server/API is deployed.'
                : `Unexpected server response (${res.status}).`;
            }
            return;
          }

          if (res.ok && data.success) {
            if (data.token) {
              cmsAuthToken = data.token;
              try {
                sessionStorage.setItem('cms_admin_token', data.token);
              } catch (_) {}
            }
            closeLoginModal();
            showToast('Admin authenticated successfully', 'success');
            startLiveEditMode();
          } else {
            if (errorEl) errorEl.textContent = data.error || 'Invalid admin password';
            pwdInput.select();
          }
        } catch (err) {
          if (errorEl) {
            if (window.location.protocol === 'file:') {
              errorEl.innerHTML = 'Cannot connect from file:// protocol. Please open <a href="http://localhost:3000" target="_blank" style="color:var(--accent,#6366f1);text-decoration:underline;font-weight:600;">http://localhost:3000</a> in your browser.';
            } else if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
              errorEl.textContent = 'Connection error. Ensure server is running on port 3000.';
            } else {
              errorEl.textContent = 'Connection error reaching /api/login on this host.';
            }
          }
        } finally {
          submitBtn.disabled = false;
          submitBtn.textContent = 'Unlock Editor';
        }
      });
    }
  }

  /**
   * Enter Live-Edit Mode
   */
  /**
   * Enter Live-Edit Mode
   */
  function startLiveEditMode() {
    cmsActive = true;
    document.body.classList.add('cms-active');

    // Clone deep copy of current data for draft
    cmsDraft = JSON.parse(JSON.stringify(window.portfolioData || {}));

    // Ensure siteSettings & logo schema exist
    ensureDraftDefaults();

    // Auto-detect current page key
    const detectedPage = window.Components ? window.Components.getCurrentPageKey() : 'home';
    selectedPage = detectedPage || 'home';
    activeTab = 'page';

    // Top banner is hidden per user request
    const topBanner = document.getElementById('cms-topbar-banner');
    if (topBanner) topBanner.style.display = 'none';

    // Reset idle timer
    resetIdleTimer();

    // Enable in-place editing
    attachInlineEditors();

    // Render drawer & open studio
    ensureStudioWorkspaceStructure();
    renderDrawer();
    openDrawer();

    showToast('Live Edit mode activated. Press Esc to exit.', 'success');
  }

  function ensureDraftDefaults() {
    if (!cmsDraft) cmsDraft = {};
    if (!cmsDraft.siteSettings) cmsDraft.siteSettings = {};
    if (!cmsDraft.siteSettings.resumeUrl) {
      cmsDraft.siteSettings.resumeUrl = cmsDraft.profile?.resumeUrl || cmsDraft.siteSettings.cvUrl || cmsDraft.profile?.cvUrl || '';
    }
    if (!cmsDraft.siteSettings.cvUrl) {
      cmsDraft.siteSettings.cvUrl = cmsDraft.profile?.cvUrl || cmsDraft.siteSettings.resumeUrl || '';
    }
    if (!cmsDraft.theme) {
      cmsDraft.theme = {
        defaultTheme: 'system',
        accentColorDark: '#ffffff',
        accentColorLight: '#5b21b6',
        fontFamily: 'Poppins, sans-serif',
        cursorGlow: {
          enabled: true,
          preset: 'MEDIUM',
          color: '#e7d5ef',
          size: 250,
          opacity: 0.45,
          blur: 35
        },
        cursorGlowColor: '#e7d5ef',
        cursorGlowEnabled: true
      };
    }
    if (!cmsDraft.theme.cursorGlow || typeof cmsDraft.theme.cursorGlow !== 'object') {
      cmsDraft.theme.cursorGlow = {
        enabled: cmsDraft.theme.cursorGlowEnabled !== false,
        preset: 'MEDIUM',
        color: cmsDraft.theme.cursorGlowColor || '#e7d5ef',
        size: 250,
        opacity: 0.45,
        blur: 35
      };
    }
    if (!cmsDraft.siteSettings.logo || typeof cmsDraft.siteSettings.logo !== 'object') {
      cmsDraft.siteSettings.logo = {
        text: 'YS',
        fontFamily: 'Poppins, sans-serif',
        size: 42,
        fontSize: 17,
        fontWeight: '700',
        letterSpacing: 1,
        color: '',
        bgColor: '',
        borderColor: '',
        borderWidth: 1,
        borderRadius: 50
      };
    }
    if (!cmsDraft.profile) cmsDraft.profile = {};
    if (!cmsDraft.profile.resumeUrl) {
      cmsDraft.profile.resumeUrl = cmsDraft.siteSettings.resumeUrl || '';
    }
    if (!cmsDraft.profile.cvUrl) {
      cmsDraft.profile.cvUrl = cmsDraft.siteSettings.cvUrl || '';
    }
    if (!cmsDraft.profile.resumeButtonText) {
      cmsDraft.profile.resumeButtonText = 'Download Resume';
    }
    if (!cmsDraft.profile.cvButtonText) {
      cmsDraft.profile.cvButtonText = 'Download CV';
    }
    if (!cmsDraft.profile.avatarUrlDark) cmsDraft.profile.avatarUrlDark = cmsDraft.profile.avatarUrl || '/uploads/yaminisahu.jpeg';
    if (!cmsDraft.profile.avatarUrlLight) cmsDraft.profile.avatarUrlLight = cmsDraft.profile.avatarUrl || '/uploads/yaminisahu.jpeg';
    if (!cmsDraft.profile.socialLinks) cmsDraft.profile.socialLinks = {};
    if (!cmsDraft.contact) cmsDraft.contact = {};
    // Ensure no phone in contact
    delete cmsDraft.contact.phone;

    // Ensure section visibility & stats defaults
    if (!cmsDraft.sectionsVisibility) cmsDraft.sectionsVisibility = {};
    if (cmsDraft.sectionsVisibility.stats === undefined) {
      cmsDraft.sectionsVisibility.stats = cmsDraft.about?.showStats !== false;
    }
    if (!cmsDraft.about) cmsDraft.about = {};
    if (cmsDraft.about.showStats === undefined) {
      cmsDraft.about.showStats = cmsDraft.sectionsVisibility.stats !== false;
    }
    if (!Array.isArray(cmsDraft.about.stats)) {
      cmsDraft.about.stats = Array.isArray(cmsDraft.stats) ? cmsDraft.stats : [];
    }
    if (cmsDraft.about.showTimeline === undefined) {
      cmsDraft.about.showTimeline = true;
    }
    if (!Array.isArray(cmsDraft.about.timeline)) {
      cmsDraft.about.timeline = [];
    }
    if (!cmsDraft.about.experienceHeading) {
      cmsDraft.about.experienceHeading = 'Experience & Education';
    }
    if (!cmsDraft.about.experienceSubheading) {
      cmsDraft.about.experienceSubheading = 'A progressive trajectory of architectural focus, team leadership, and craftsmanship in web development.';
    }

    // What I Do defaults
    if (!cmsDraft.whatIDo) cmsDraft.whatIDo = {};
    if (!cmsDraft.whatIDo.heading) cmsDraft.whatIDo.heading = 'What I Do';
    if (!cmsDraft.whatIDo.subtitle) cmsDraft.whatIDo.subtitle = 'Tailored creative and engineering solutions crafted for startups, businesses, and digital agencies.';

    // Services Page defaults
    if (!cmsDraft.servicesPage) cmsDraft.servicesPage = {};
    if (!cmsDraft.servicesPage.heading) cmsDraft.servicesPage.heading = cmsDraft.servicesHeading || 'Services & Offerings';
    if (!cmsDraft.servicesPage.subtitle) cmsDraft.servicesPage.subtitle = cmsDraft.servicesSubtitle || 'Delivering high-caliber front-end engineering, scalable design tokens, and user experience craft tailored for modern web products.';

    // About Page badge & approach defaults
    if (!cmsDraft.about.badgeText) cmsDraft.about.badgeText = 'Full Biography & Ethos';
    if (cmsDraft.about.showBadge === undefined) cmsDraft.about.showBadge = true;
    if (!cmsDraft.about.heroTitle) cmsDraft.about.heroTitle = cmsDraft.about.heading || 'Deliberate Engineering. Thoughtful Design.';
    if (!cmsDraft.about.approachHeading) cmsDraft.about.approachHeading = 'My Approach to Building';
    if (!cmsDraft.about.approachSubheading) cmsDraft.about.approachSubheading = 'Bridging the chasm between design intent and production implementation with structure and speed.';
    if (!Array.isArray(cmsDraft.about.approach)) cmsDraft.about.approach = [];

    // Skills Page defaults
    if (!cmsDraft.skillsHeading) cmsDraft.skillsHeading = 'Skills & Technologies';
    if (!cmsDraft.skillsSubtitle) cmsDraft.skillsSubtitle = 'A balanced spectrum of modern front-end engineering, interactive systems, design tokens, and performance diagnostics.';
    if (!cmsDraft.toolsStackHeading) cmsDraft.toolsStackHeading = 'Development & Design Stack';
    if (!cmsDraft.toolsStackSubtitle) cmsDraft.toolsStackSubtitle = 'The software, build utilities, and platforms I rely on day-to-day to ship production software.';

    // Projects Page defaults
    if (!cmsDraft.projectsPage) cmsDraft.projectsPage = {};
    if (!cmsDraft.projectsPage.heading) cmsDraft.projectsPage.heading = cmsDraft.projectsHeading || 'Selected Works';
    if (!cmsDraft.projectsPage.subtitle) cmsDraft.projectsPage.subtitle = cmsDraft.projectsSubtitle || 'Real-world applications, reusable component architectures, and creative front-end experiments built with speed, accessibility, and precision.';

    if (!cmsDraft.homeProjects) cmsDraft.homeProjects = {};
    if (!cmsDraft.homeProjects.heading) cmsDraft.homeProjects.heading = 'Featured Projects';
    if (!cmsDraft.homeProjects.subtitle) cmsDraft.homeProjects.subtitle = 'A curated selection of recent work blending technical engineering with high-touch aesthetic execution.';

    if (!Array.isArray(cmsDraft.projects)) cmsDraft.projects = [];
    cmsDraft.projects.forEach(p => {
      if (p.visible === undefined) p.visible = true;
      if (p.featured === undefined) p.featured = true;
      if (!p.demoUrl && p.liveUrl) p.demoUrl = p.liveUrl;
      if (!p.projectUrl && p.id) p.projectUrl = `/project?id=${p.id}`;
    });
  }

  /**
   * Exit Live-Edit Mode
   */
  function exitLiveEditMode() {
    cmsActive = false;
    document.body.classList.remove('cms-active');
    document.body.removeAttribute('data-viewport-preview');

    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    if (visibilityTimer) {
      clearTimeout(visibilityTimer);
      visibilityTimer = null;
    }
    pendingVisibilityLock = false;

    const topBanner = document.getElementById('cms-topbar-banner');
    if (topBanner) topBanner.style.display = 'none';

    detachInlineEditors();
    closeDrawer();
    closeLoginModal();
  }

  function closeAllCMS() {
    if (isDrawerOpen) {
      closeDrawer();
    } else if (cmsActive) {
      exitLiveEditMode();
    } else {
      closeLoginModal();
    }
  }

  /**
   * Centered CMS Studio Window Management
   */
  function ensureStudioBackdrop() {
    let backdrop = document.getElementById('cms-studio-backdrop');
    const panel = document.getElementById('cms-editor-panel');
    if (!backdrop && panel) {
      backdrop = document.createElement('div');
      backdrop.id = 'cms-studio-backdrop';
      backdrop.className = 'cms-studio-backdrop';
      document.body.appendChild(backdrop);
      backdrop.appendChild(panel);
    }
    if (backdrop && backdrop.parentElement !== document.body) {
      document.body.appendChild(backdrop);
    }
    if (backdrop && panel && panel.parentElement !== backdrop) {
      backdrop.appendChild(panel);
    }
    if (backdrop && !backdrop.dataset.listenerAttached) {
      backdrop.dataset.listenerAttached = 'true';
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          closeDrawer();
        }
      });
    }
    return backdrop;
  }

  /**
   * Studio Workspace & Live Preview Frame Management
   */
  function ensureStudioWorkspaceStructure() {
    const panel = document.getElementById('cms-editor-panel');
    if (!panel) return;

    let workspace = panel.querySelector('.cms-studio-workspace');
    if (!workspace) {
      const header = panel.querySelector('.cms-panel-header');
      const body = document.getElementById('cms-panel-body');
      const footer = panel.querySelector('.cms-panel-footer');

      workspace = document.createElement('div');
      workspace.className = 'cms-studio-workspace';
      workspace.id = 'cms-studio-workspace';

      const sidebar = document.createElement('div');
      sidebar.className = 'cms-editor-sidebar';
      sidebar.id = 'cms-editor-sidebar';

      if (body) sidebar.appendChild(body);
      if (footer) sidebar.appendChild(footer);

      const previewStage = document.createElement('div');
      previewStage.className = 'cms-preview-stage';
      previewStage.id = 'cms-preview-stage';
      previewStage.innerHTML = `
        <div class="cms-preview-frame-wrapper" id="cms-preview-frame-wrapper" data-viewport="desktop">
          <div class="cms-preview-frame-bar">
            <div class="cms-preview-window-controls">
              <span class="preview-dot dot-close"></span>
              <span class="preview-dot dot-min"></span>
              <span class="preview-dot dot-max"></span>
            </div>
            <div class="cms-preview-url-pill" id="cms-preview-url-pill">
              <span class="cms-preview-lock-icon">🔒</span>
              <span id="cms-preview-url-text">preview/</span>
            </div>
            <div class="cms-preview-dimension-badge" id="cms-preview-dim-badge">Desktop (100% Fluid)</div>
            <button type="button" class="cms-preview-refresh-btn" id="cms-preview-refresh-btn" title="Reload Preview Frame">
              🔄
            </button>
          </div>
          <div class="cms-preview-iframe-container">
            <iframe id="cms-preview-iframe" class="cms-preview-iframe" title="Yamini Sahu Portfolio — Live Preview"></iframe>
          </div>
        </div>
      `;

      workspace.appendChild(sidebar);
      workspace.appendChild(previewStage);

      if (header && header.nextSibling) {
        panel.insertBefore(workspace, header.nextSibling);
      } else {
        panel.appendChild(workspace);
      }

      setupIframeSync();

      document.getElementById('cms-preview-refresh-btn')?.addEventListener('click', () => {
        const iframe = document.getElementById('cms-preview-iframe');
        if (iframe) {
          const target = getPreviewUrlForPage(selectedPage);
          iframe.src = target;
        }
      });
    }

    applyViewportMode(currentViewport);
    updatePreviewIframeSource();
  }

  function applyViewportMode(mode) {
    currentViewport = mode; // 'desktop', 'tablet', or 'mobile'
    const wrapper = document.getElementById('cms-preview-frame-wrapper');
    const dimBadge = document.getElementById('cms-preview-dim-badge');
    const buttons = document.querySelectorAll('.cms-viewport-btn');

    buttons.forEach(btn => {
      if (btn.getAttribute('data-viewport') === mode) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    if (!wrapper) return;
    wrapper.setAttribute('data-viewport', mode);

    if (mode === 'desktop') {
      wrapper.style.width = '100%';
      if (dimBadge) dimBadge.textContent = 'Desktop (100% Fluid)';
      document.body.removeAttribute('data-viewport-preview');
    } else if (mode === 'tablet') {
      wrapper.style.width = '768px';
      if (dimBadge) dimBadge.textContent = 'Tablet (768px × 1024px)';
      document.body.setAttribute('data-viewport-preview', 'tablet');
    } else if (mode === 'mobile') {
      wrapper.style.width = '375px';
      if (dimBadge) dimBadge.textContent = 'Mobile (375px × 667px)';
      document.body.setAttribute('data-viewport-preview', 'mobile');
    }
  }

  function getPreviewUrlForPage(pageKey) {
    if (activeTab === 'global' || activeTab === 'integrations' || pageKey === 'home') {
      return '/';
    }
    return '/' + pageKey;
  }

  function updatePreviewIframeSource() {
    const iframe = document.getElementById('cms-preview-iframe');
    const urlText = document.getElementById('cms-preview-url-text');
    if (!iframe) return;

    const targetPath = getPreviewUrlForPage(selectedPage);
    if (urlText) {
      const displayHost = window.location.host || 'localhost:3000';
      urlText.textContent = `${displayHost}${targetPath}`;
    }

    try {
      const currentPath = iframe.contentWindow?.location?.pathname;
      if (currentPath !== targetPath) {
        iframe.src = targetPath;
      } else {
        syncPreviewIframeContent();
      }
    } catch (_) {
      iframe.src = targetPath;
    }
  }

  function setupIframeSync() {
    const iframe = document.getElementById('cms-preview-iframe');
    if (!iframe || iframe.dataset.syncBound) return;
    iframe.dataset.syncBound = 'true';

    iframe.addEventListener('load', () => {
      syncPreviewIframeContent();
    });
  }

  function syncPreviewIframeContent() {
    const iframe = document.getElementById('cms-preview-iframe');
    if (!iframe || !iframe.contentWindow) return;
    try {
      const win = iframe.contentWindow;
      if (!win.document || !win.document.body) return;

      if (win.document.readyState === 'loading') {
        win.addEventListener('DOMContentLoaded', () => syncPreviewIframeContent(), { once: true });
        return;
      }

      win.portfolioData = JSON.parse(JSON.stringify(cmsDraft));

      if (win.portfolioAPI && typeof win.portfolioAPI.setContent === 'function') {
        win.portfolioAPI.setContent(win.portfolioData);
      }

      if (typeof win.renderPortfolio === 'function') {
        win.renderPortfolio(win.portfolioData);
      }
      if (win.Components) {
        if (typeof win.Components.renderHeader === 'function') win.Components.renderHeader(win.portfolioData);
        if (typeof win.Components.renderFooter === 'function') win.Components.renderFooter(win.portfolioData);
        if (typeof win.Components.applyLogoStyles === 'function') win.Components.applyLogoStyles(win.portfolioData.siteSettings?.logo);
        if (typeof win.Components.updatePageSEO === 'function') win.Components.updatePageSEO(win.portfolioData);
      }
      if (typeof win.updateThemeAvatars === 'function') {
        win.updateThemeAvatars();
      }
      if (win.CursorGlow && typeof win.CursorGlow.updateSettings === 'function' && win.portfolioData.theme?.cursorGlow) {
        win.CursorGlow.updateSettings(win.portfolioData.theme.cursorGlow);
      }
      if (win.ThemeEngine && typeof win.ThemeEngine.applyDynamicAccents === 'function') {
        const curTheme = win.document.documentElement.getAttribute('data-theme') || 'dark';
        win.ThemeEngine.applyDynamicAccents(curTheme);
      }

      // Sync section visibility in preview iframe
      if (win.portfolioData.sectionsVisibility) {
        Object.entries(win.portfolioData.sectionsVisibility).forEach(([key, visible]) => {
          const sec = win.document.getElementById(`${key}-section`);
          if (sec) sec.style.display = visible ? 'block' : 'none';
        });
      }

      // Explicitly sync Highlight Stats visibility in preview frame & parent
      const isStatsVisible = win.portfolioData.sectionsVisibility?.stats !== false && win.portfolioData.about?.showStats !== false;
      const iframeHomeStatsSec = win.document.getElementById('stats-section');
      if (iframeHomeStatsSec) iframeHomeStatsSec.style.display = isStatsVisible ? 'block' : 'none';
      const iframeHomeStatsGrid = win.document.getElementById('home-stats-grid');
      if (iframeHomeStatsGrid) iframeHomeStatsGrid.style.display = isStatsVisible ? '' : 'none';
      const iframeAboutStatsGrid = win.document.getElementById('about-page-stats-grid');
      if (iframeAboutStatsGrid) iframeAboutStatsGrid.style.display = isStatsVisible ? '' : 'none';

      const mainHomeStatsSec = document.getElementById('stats-section');
      if (mainHomeStatsSec) mainHomeStatsSec.style.display = isStatsVisible ? 'block' : 'none';
      const mainHomeStatsGrid = document.getElementById('home-stats-grid');
      if (mainHomeStatsGrid) mainHomeStatsGrid.style.display = isStatsVisible ? '' : 'none';
      const mainAboutStatsGrid = document.getElementById('about-page-stats-grid');
      if (mainAboutStatsGrid) mainAboutStatsGrid.style.display = isStatsVisible ? '' : 'none';

      // Explicitly sync Timeline (Experience & Education) visibility in preview frame & parent
      const isTimelineVisible = win.portfolioData.about?.showTimeline !== false && win.portfolioData.sectionsVisibility?.timeline !== false;
      const iframeTimelineSec = win.document.getElementById('timeline-section');
      if (iframeTimelineSec) iframeTimelineSec.style.display = isTimelineVisible ? 'block' : 'none';
      const iframeTimelineContainer = win.document.getElementById('about-timeline-container');
      if (iframeTimelineContainer) iframeTimelineContainer.style.display = isTimelineVisible ? '' : 'none';

      const mainTimelineSec = document.getElementById('timeline-section');
      if (mainTimelineSec) mainTimelineSec.style.display = isTimelineVisible ? 'block' : 'none';
      const mainTimelineContainer = document.getElementById('about-timeline-container');
      if (mainTimelineContainer) mainTimelineContainer.style.display = isTimelineVisible ? '' : 'none';

      // Explicitly sync About Eyebrow Badge
      const isBadgeVisible = win.portfolioData.about?.showBadge !== false;
      const iframeBadge = win.document.getElementById('about-hero-badge');
      if (iframeBadge) {
        iframeBadge.style.display = isBadgeVisible ? 'inline-block' : 'none';
        iframeBadge.textContent = win.portfolioData.about?.badgeText || 'Full Biography & Ethos';
      }
      const mainBadge = document.getElementById('about-hero-badge');
      if (mainBadge) {
        mainBadge.style.display = isBadgeVisible ? 'inline-block' : 'none';
        mainBadge.textContent = win.portfolioData.about?.badgeText || 'Full Biography & Ethos';
      }

      // Explicitly sync Projects Page & Home Page section headers
      const projectsPageHeading = win.document.getElementById('projects-page-heading');
      if (projectsPageHeading) {
        projectsPageHeading.textContent = win.portfolioData.projectsPage?.heading || 'Selected Works';
      }
      const projectsPageSubtitle = win.document.getElementById('projects-page-subtitle');
      if (projectsPageSubtitle) {
        projectsPageSubtitle.textContent = win.portfolioData.projectsPage?.subtitle || 'Real-world applications, reusable component architectures, and creative front-end experiments built with speed, accessibility, and precision.';
      }
      const homeProjectsHeading = win.document.getElementById('home-projects-heading');
      if (homeProjectsHeading) {
        homeProjectsHeading.textContent = win.portfolioData.homeProjects?.heading || 'Featured Projects';
      }
      const homeProjectsSubtitle = win.document.getElementById('home-projects-subtitle');
      if (homeProjectsSubtitle) {
        homeProjectsSubtitle.textContent = win.portfolioData.homeProjects?.subtitle || 'A curated selection of recent work blending technical engineering with high-touch aesthetic execution.';
      }

      const mainProjectsHeading = document.getElementById('projects-page-heading');
      if (mainProjectsHeading) {
        mainProjectsHeading.textContent = cmsDraft.projectsPage?.heading || 'Selected Works';
      }
      const mainProjectsSubtitle = document.getElementById('projects-page-subtitle');
      if (mainProjectsSubtitle) {
        mainProjectsSubtitle.textContent = cmsDraft.projectsPage?.subtitle || 'Real-world applications, reusable component architectures, and creative front-end experiments built with speed, accessibility, and precision.';
      }
      const mainHomeProjectsHeading = document.getElementById('home-projects-heading');
      if (mainHomeProjectsHeading) {
        mainHomeProjectsHeading.textContent = cmsDraft.homeProjects?.heading || 'Featured Projects';
      }
      const mainHomeProjectsSubtitle = document.getElementById('home-projects-subtitle');
      if (mainHomeProjectsSubtitle) {
        mainHomeProjectsSubtitle.textContent = cmsDraft.homeProjects?.subtitle || 'A curated selection of recent work blending technical engineering with high-touch aesthetic execution.';
      }

      // Sync any individual elements with data-cms-path in iframe document
      win.document.querySelectorAll('[data-cms-path]').forEach(el => {
        const p = el.getAttribute('data-cms-path');
        const v = getNestedValue(win.portfolioData, p);
        if (v !== undefined && v !== null && (typeof v === 'string' || typeof v === 'number')) {
          el.textContent = String(v);
        }
      });

      // Ensure visible class on reveal-fade-up elements in iframe so newly rendered cards appear immediately
      win.document.querySelectorAll('.reveal-fade-up').forEach(el => el.classList.add('visible'));

      // Explicitly sync both hero action buttons in live preview
      const curResume = (cmsDraft.siteSettings?.resumeUrl || cmsDraft.profile?.resumeUrl || '').trim();
      const curResumeText = cmsDraft.profile?.resumeButtonText || 'Download Resume';
      updateLiveHeroResumeButton(curResume, curResumeText);

      const curCv = (cmsDraft.siteSettings?.cvUrl || cmsDraft.profile?.cvUrl || '').trim();
      const curCvText = cmsDraft.profile?.cvButtonText || 'Download CV';
      updateLiveHeroCvButton(curCv, curCvText);
    } catch (err) {
      console.warn('[CMS Preview Sync Warning]', err);
    }
  }

  function updateLiveHeroResumeButton(url, buttonText) {
    const targets = [
      { doc: document, btnId: 'hero-resume-btn', textId: 'hero-resume-btn-text' },
      { doc: document.getElementById('cms-preview-iframe')?.contentDocument, btnId: 'hero-resume-btn', textId: 'hero-resume-btn-text' }
    ];
    targets.forEach(({ doc, btnId, textId }) => {
      if (!doc) return;
      const btn = doc.getElementById(btnId);
      const text = doc.getElementById(textId);
      if (btn) {
        btn.style.display = 'inline-flex';
        btn.removeAttribute('download');
        btn.removeAttribute('target');
        if (text) text.textContent = buttonText || 'Download Resume';

        const cleanUrl = typeof url === 'string' ? url.trim() : '';
        const isValid = Boolean(cleanUrl && cleanUrl !== '#' && cleanUrl !== 'javascript:void(0)');

        if (isValid) {
          btn.href = cleanUrl;
          btn.onclick = function(e) {
            e.preventDefault();
            const openViewer = window.openDocumentViewer || doc.defaultView?.openDocumentViewer;
            if (typeof openViewer === 'function') {
              openViewer({
                title: (cmsDraft.profile && cmsDraft.profile.name) ? `${cmsDraft.profile.name} — Resume` : 'Resume Preview',
                subtitle: 'Official Resume Document',
                icon: '📄',
                url: cleanUrl,
                downloadName: (cmsDraft.siteSettings && cmsDraft.siteSettings.resumeFileName) || 'Yamini_Sahu_Resume.pdf'
              });
            } else {
              window.open(cleanUrl, '_blank');
            }
          };
        } else {
          btn.href = '#';
          btn.onclick = function(e) {
            e.preventDefault();
            if (typeof doc.defaultView?.showSiteToast === 'function') {
              doc.defaultView.showSiteToast('The Resume link has not been added yet. Feel free to contact me directly via the form below!', 'info');
            } else if (typeof showToast === 'function') {
              showToast('The Resume link has not been added yet.', 'info');
            }
            const contactSection = doc.getElementById('contact');
            if (contactSection) {
              contactSection.scrollIntoView({ behavior: 'smooth' });
            }
          };
        }
      }
    });
  }

  function updateLiveHeroCvButton(url, buttonText) {
    const targets = [
      { doc: document, btnId: 'hero-cv-btn', textId: 'hero-cv-btn-text' },
      { doc: document.getElementById('cms-preview-iframe')?.contentDocument, btnId: 'hero-cv-btn', textId: 'hero-cv-btn-text' }
    ];
    targets.forEach(({ doc, btnId, textId }) => {
      if (!doc) return;
      const btn = doc.getElementById(btnId);
      const text = doc.getElementById(textId);
      if (btn) {
        btn.style.display = 'inline-flex';
        btn.removeAttribute('download');
        btn.removeAttribute('target');
        if (text) text.textContent = buttonText || 'Download CV';

        const cleanUrl = typeof url === 'string' ? url.trim() : '';
        const isValid = Boolean(cleanUrl && cleanUrl !== '#' && cleanUrl !== 'javascript:void(0)');

        if (isValid) {
          btn.href = cleanUrl;
          btn.onclick = function(e) {
            e.preventDefault();
            const openViewer = window.openDocumentViewer || doc.defaultView?.openDocumentViewer;
            if (typeof openViewer === 'function') {
              openViewer({
                title: (cmsDraft.profile && cmsDraft.profile.name) ? `${cmsDraft.profile.name} — Curriculum Vitae` : 'Curriculum Vitae (CV) Preview',
                subtitle: 'Comprehensive CV Document',
                icon: '📑',
                url: cleanUrl,
                downloadName: (cmsDraft.siteSettings && cmsDraft.siteSettings.cvFileName) || 'Yamini_Sahu_CV.pdf'
              });
            } else {
              window.open(cleanUrl, '_blank');
            }
          };
        } else {
          btn.href = '#';
          btn.onclick = function(e) {
            e.preventDefault();
            if (typeof doc.defaultView?.showSiteToast === 'function') {
              doc.defaultView.showSiteToast('The CV link has not been added yet. Feel free to contact me directly via the form below!', 'info');
            } else if (typeof showToast === 'function') {
              showToast('The CV link has not been added yet.', 'info');
            }
            const contactSection = doc.getElementById('contact');
            if (contactSection) {
              contactSection.scrollIntoView({ behavior: 'smooth' });
            }
          };
        }
      }
    });
  }

  /**
   * Auto-Lock Security Suite
   */
  function hasUnsavedChanges() {
    if (!cmsActive || !cmsDraft || !window.portfolioData) return false;
    try {
      return JSON.stringify(cmsDraft) !== JSON.stringify(window.portfolioData);
    } catch (_) {
      return false;
    }
  }

  async function executeAutoLock(reason) {
    if (!cmsActive) return;

    // Server-side invalidation of session token
    try {
      await apiFetch('/api/auth/logout', {
        method: 'POST'
      });
    } catch (_) {}

    cmsAuthToken = '';
    try {
      sessionStorage.removeItem('cms_admin_token');
    } catch (_) {}

    exitLiveEditMode();
    showToast(`CMS auto-locked: ${reason || 'Session expired'}. Press Alt + Y to log in.`, 'info');
  }

  function resetIdleTimer() {
    if (idleTimer) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
    if (!cmsActive) return;

    idleTimer = setTimeout(() => {
      if (!cmsActive) return;
      if (hasUnsavedChanges()) {
        const proceed = confirm('CMS session idle for 10 minutes. You have unsaved changes. Discard changes and lock session?');
        if (proceed) {
          executeAutoLock('Session idle timeout (10 minutes)');
        } else {
          resetIdleTimer();
        }
      } else {
        executeAutoLock('Session idle timeout (10 minutes)');
      }
    }, 10 * 60 * 1000); // 10 minutes
  }

  function setupAutoLock() {
    // 1. Page Visibility API (> 2 minutes away from tab)
    document.addEventListener('visibilitychange', () => {
      if (!cmsActive) return;

      if (document.hidden) {
        if (visibilityTimer) clearTimeout(visibilityTimer);
        visibilityTimer = setTimeout(() => {
          if (document.hidden && cmsActive) {
            pendingVisibilityLock = true;
          }
        }, 2 * 60 * 1000); // 2 minutes
      } else {
        if (visibilityTimer) {
          clearTimeout(visibilityTimer);
          visibilityTimer = null;
        }

        if (pendingVisibilityLock) {
          pendingVisibilityLock = false;
          if (hasUnsavedChanges()) {
            const proceed = confirm('Your CMS session was inactive in the background for over 2 minutes. You have unsaved changes. Discard and lock?');
            if (proceed) {
              executeAutoLock('Tab inactive for > 2 minutes');
            } else {
              resetIdleTimer();
            }
          } else {
            executeAutoLock('Tab inactive for > 2 minutes');
          }
        }
      }
    });

    // 2. Idle user activity listeners
    ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'].forEach(evt => {
      window.addEventListener(evt, () => {
        if (cmsActive) resetIdleTimer();
      }, { passive: true });
    });

    // 3. Tab closed / refreshed: prompt on unsaved + beacon invalidation
    window.addEventListener('beforeunload', (e) => {
      if (!cmsActive) return;
      if (hasUnsavedChanges()) {
        e.preventDefault();
        e.returnValue = 'You have unsaved changes in CMS.';
      }
      if (navigator.sendBeacon) {
        navigator.sendBeacon('/api/auth/logout');
      }
    });

    // 4. Navigation to another internal route
    document.addEventListener('click', (e) => {
      if (!cmsActive) return;
      const anchor = e.target.closest('a');
      if (!anchor) return;
      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;

      if (anchor.origin === window.location.origin && anchor.target !== '_blank') {
        if (hasUnsavedChanges()) {
          const proceed = confirm('You have unsaved CMS changes. Do you want to leave and lock the session?');
          if (!proceed) {
            e.preventDefault();
            return;
          }
        }
        if (navigator.sendBeacon) {
          navigator.sendBeacon('/api/auth/logout');
        }
        exitLiveEditMode();
      }
    });
  }

  function openDrawer() {
    const backdrop = ensureStudioBackdrop();
    ensureStudioWorkspaceStructure();
    const panel = document.getElementById('cms-editor-panel');
    if (panel) {
      panel.classList.add('open');
    }
    if (backdrop) {
      backdrop.classList.add('open');
      backdrop.setAttribute('aria-hidden', 'false');
    }
    // Prevent background page from scrolling while studio is open
    document.documentElement.classList.add('cms-studio-open');
    document.body.classList.add('cms-studio-open');
    isDrawerOpen = true;
    updatePreviewIframeSource();
  }

  function closeDrawer() {
    const backdrop = document.getElementById('cms-studio-backdrop');
    const panel = document.getElementById('cms-editor-panel');
    if (panel) {
      panel.classList.remove('open');
    }
    if (backdrop) {
      backdrop.classList.remove('open');
      backdrop.setAttribute('aria-hidden', 'true');
    }
    document.documentElement.classList.remove('cms-studio-open');
    document.body.classList.remove('cms-studio-open');
    document.body.removeAttribute('data-viewport-preview');
    isDrawerOpen = false;

    // Refresh parent page view to match latest portfolioData
    if (window.renderPortfolio && window.portfolioData) {
      window.renderPortfolio(window.portfolioData);
    }
    if (window.Components && window.portfolioData) {
      if (window.Components.renderHeader) window.Components.renderHeader(window.portfolioData);
      if (window.Components.renderFooter) window.Components.renderFooter(window.portfolioData);
      if (window.Components.applyLogoStyles) window.Components.applyLogoStyles(window.portfolioData.siteSettings?.logo);
    }
    attachInlineEditors();
  }

  function toggleDrawer() {
    if (isDrawerOpen) closeDrawer();
    else openDrawer();
  }

  function setupBannerControls() {
    const toggleBtn = document.getElementById('cms-banner-toggle-drawer');
    const closeBtn = document.getElementById('cms-banner-close');
    const saveBtn = document.getElementById('cms-banner-save');
    const drawerCloseBtn = document.getElementById('cms-close-drawer-btn');

    if (toggleBtn) toggleBtn.addEventListener('click', toggleDrawer);
    if (closeBtn) closeBtn.addEventListener('click', exitLiveEditMode);
    if (saveBtn) saveBtn.addEventListener('click', saveContentChanges);
    if (drawerCloseBtn) drawerCloseBtn.addEventListener('click', closeDrawer);
  }

  function setupFooterButtons() {
    const saveBtn = document.getElementById('cms-save-btn');
    const resetBtn = document.getElementById('cms-reset-btn');
    const logoutBtn = document.getElementById('cms-logout-btn');

    if (saveBtn) saveBtn.addEventListener('click', saveContentChanges);
    if (resetBtn) resetBtn.addEventListener('click', resetToDefaultContent);
    if (logoutBtn) logoutBtn.addEventListener('click', logoutAdmin);
  }

  /**
   * Save content changes to backend (PUT /api/content)
   */
  async function saveContentChanges() {
    if (!cmsDraft) return;

    // Clean up draft: ensure phone is removed
    if (cmsDraft.contact) delete cmsDraft.contact.phone;

    const saveBtns = [
      document.getElementById('cms-save-btn'),
      document.getElementById('cms-banner-save')
    ];

    saveBtns.forEach(b => {
      if (b) {
        b.disabled = true;
        b.textContent = 'Saving...';
      }
    });

    try {
      const res = await apiFetch('/api/content', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cmsDraft)
      });

      const data = await res.json();

      if (res.ok && data.success) {
        window.portfolioData = JSON.parse(JSON.stringify(cmsDraft));

        if (window.portfolioAPI && typeof window.portfolioAPI.setContent === 'function') {
          window.portfolioAPI.setContent(window.portfolioData);
        }

        // Re-render site views on main window
        if (window.renderPortfolio) {
          window.renderPortfolio(window.portfolioData);
        }
        if (window.Components) {
          if (window.Components.renderHeader) window.Components.renderHeader(window.portfolioData);
          if (window.Components.renderFooter) window.Components.renderFooter(window.portfolioData);
          if (window.Components.applyLogoStyles) window.Components.applyLogoStyles(window.portfolioData.siteSettings?.logo);
          if (window.Components.updateMonogramFavicon) window.Components.updateMonogramFavicon(window.portfolioData.siteSettings?.logo);
          if (window.Components.updatePageSEO) window.Components.updatePageSEO(window.portfolioData);
        }
        if (window.CursorGlow) {
          if (window.CursorGlow.updateSettings && window.portfolioData.theme?.cursorGlow) {
            window.CursorGlow.updateSettings(window.portfolioData.theme.cursorGlow);
          } else if (window.CursorGlow.updateColor) {
            window.CursorGlow.updateColor(window.portfolioData.theme?.cursorGlowColor, window.portfolioData.theme?.cursorGlowEnabled);
          }
        }
        if (window.ThemeEngine && window.ThemeEngine.applyDynamicAccents) {
          const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
          window.ThemeEngine.applyDynamicAccents(currentTheme);
        }

        const curResume = (cmsDraft.siteSettings?.resumeUrl || cmsDraft.profile?.resumeUrl || '').trim();
        const curResumeText = cmsDraft.profile?.resumeButtonText || 'Download Resume';
        updateLiveHeroResumeButton(curResume, curResumeText);

        const curCv = (cmsDraft.siteSettings?.cvUrl || cmsDraft.profile?.cvUrl || '').trim();
        const curCvText = cmsDraft.profile?.cvButtonText || 'Download CV';
        updateLiveHeroCvButton(curCv, curCvText);

        attachInlineEditors();

        // Immediately sync the live preview iframe
        syncPreviewIframeContent();

        showToast('Portfolio changes published successfully!', 'success');
      } else {
        showToast(data.error || 'Failed to save changes.', 'error');
      }
    } catch (err) {
      showToast('Error saving changes. Check network connection.', 'error');
    } finally {
      saveBtns.forEach(b => {
        if (b) {
          b.disabled = false;
          b.textContent = 'Save & Publish';
        }
      });
    }
  }

  /**
   * Reset content to default (POST /api/content/reset)
   */
  async function resetToDefaultContent() {
    const confirmed = confirm('Are you sure you want to reset all portfolio content to factory defaults? Custom text, skills, and projects will be restored.');
    if (!confirmed) return;

    try {
      const res = await apiFetch('/api/content/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' }
      });

      const data = await res.json();

      if (res.ok && data.success) {
        window.portfolioData = data.content;
        cmsDraft = JSON.parse(JSON.stringify(data.content));
        ensureDraftDefaults();

        if (window.renderPortfolio) {
          window.renderPortfolio(window.portfolioData);
        }
        if (window.Components) {
          if (window.Components.renderHeader) window.Components.renderHeader(window.portfolioData);
          if (window.Components.renderFooter) window.Components.renderFooter(window.portfolioData);
          if (window.Components.applyLogoStyles) window.Components.applyLogoStyles(window.portfolioData.siteSettings?.logo);
          if (window.Components.updateMonogramFavicon) window.Components.updateMonogramFavicon(window.portfolioData.siteSettings?.logo);
        }
        if (window.CursorGlow) {
          if (window.CursorGlow.updateSettings && window.portfolioData.theme?.cursorGlow) {
            window.CursorGlow.updateSettings(window.portfolioData.theme.cursorGlow);
          } else if (window.CursorGlow.updateColor) {
            window.CursorGlow.updateColor(window.portfolioData.theme?.cursorGlowColor, window.portfolioData.theme?.cursorGlowEnabled);
          }
        }

        attachInlineEditors();
        renderDrawer();
        syncPreviewIframeContent();
        showToast('Portfolio successfully reset to defaults!', 'success');
      } else {
        showToast(data.error || 'Failed to reset content', 'error');
      }
    } catch (err) {
      showToast('Network error while resetting content.', 'error');
    }
  }

  /**
   * Logout admin (POST /api/auth/logout)
   */
  async function logoutAdmin() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch (_) {}
    cmsAuthToken = '';
    try {
      sessionStorage.removeItem('cms_admin_token');
    } catch (_) {}
    exitLiveEditMode();
    showToast('Logged out of Admin CMS.', 'success');
  }

  /**
   * Inline Content Editable Setup
   */
  function attachInlineEditors() {
    const editableElements = document.querySelectorAll('[data-cms-path]');

    editableElements.forEach(el => {
      el.setAttribute('contenteditable', 'true');
      el.setAttribute('data-cms-editable', 'true');

      const newEl = el.cloneNode(true);
      el.parentNode.replaceChild(newEl, el);

      newEl.addEventListener('input', () => {
        const path = newEl.getAttribute('data-cms-path');
        const text = newEl.textContent.trim();
        setNestedValue(cmsDraft, path, text);
        syncInputInDrawer(path, text);
        syncPreviewIframeContent();
      });
    });
  }

  function detachInlineEditors() {
    const editableElements = document.querySelectorAll('[data-cms-editable]');
    editableElements.forEach(el => {
      el.removeAttribute('contenteditable');
      el.removeAttribute('data-cms-editable');
    });
  }

  function setNestedValue(obj, path, value) {
    const parts = path.split('.');
    let curr = obj;
    for (let i = 0; i < parts.length - 1; i++) {
      if (!curr[parts[i]]) curr[parts[i]] = {};
      curr = curr[parts[i]];
    }
    curr[parts[parts.length - 1]] = value;
  }

  function getNestedValue(obj, path) {
    if (!obj || !path) return undefined;
    const parts = path.split('.');
    let curr = obj;
    for (let i = 0; i < parts.length; i++) {
      if (curr === null || curr === undefined) return undefined;
      curr = curr[parts[i]];
    }
    return curr;
  }

  function syncInputInDrawer(path, text) {
    const input = document.querySelector(`[data-drawer-sync="${path}"]`);
    if (input && input !== document.activeElement) {
      input.value = text;
    }
  }

  function getPageTitle(pageKey) {
    switch (pageKey) {
      case 'home': return 'Home Page';
      case 'services': return 'Services Page';
      case 'about': return 'About Page';
      case 'skills': return 'Skills Page';
      case 'projects': return 'Projects Page';
      case 'contact': return 'Contact Page';
      default: return 'Page Content';
    }
  }

  /**
   * ==========================================================================
   * RENDER DRAWER (Tabs + Page-Specific View or Global Settings)
   * ==========================================================================
   */
  function renderDrawer() {
    const drawer = document.getElementById('cms-editor-panel');
    const header = drawer?.querySelector('.cms-panel-header');
    const body = document.getElementById('cms-panel-body');
    if (!drawer || !header || !body || !cmsDraft) return;

    ensureStudioWorkspaceStructure();
    ensureDraftDefaults();

    const pages = [
      { id: 'home', label: 'Home', icon: '🏠' },
      { id: 'services', label: 'Services', icon: '⚡' },
      { id: 'about', label: 'About', icon: '👤' },
      { id: 'skills', label: 'Skills', icon: '🛠️' },
      { id: 'projects', label: 'Projects', icon: '💼' },
      { id: 'contact', label: 'Contact', icon: '📬' },
      { id: 'global', label: 'Global Settings', icon: '🌐' },
      { id: 'integrations', label: 'Cloud & APIs', icon: '🔑' }
    ];

    const currentActiveId = activeTab === 'global' ? 'global' : (activeTab === 'integrations' ? 'integrations' : selectedPage);

    header.innerHTML = `
      <div class="cms-header-top-row">
        <div class="cms-panel-title-box">
          <h3 style="font-size: 1.125rem; font-weight: 600; margin: 0; color: var(--text);">Portfolio Editor</h3>
          <span class="cms-live-badge">Live Edit</span>
          <span class="cms-shortcut-tag" title="Keyboard Shortcut">Alt + Y</span>
        </div>

        <!-- Viewport Responsive Preview Switcher -->
        <div class="cms-viewport-switcher" id="cms-viewport-switcher" role="group" aria-label="Responsive Preview Switcher">
          <button type="button" class="cms-viewport-btn ${currentViewport === 'desktop' ? 'active' : ''}" data-viewport="desktop" title="Desktop View (100% Fluid)">
            <span>🖥️</span> <span>Desktop</span>
          </button>
          <button type="button" class="cms-viewport-btn ${currentViewport === 'tablet' ? 'active' : ''}" data-viewport="tablet" title="Tablet View (768px)">
            <span>📱</span> <span>Tablet</span>
          </button>
          <button type="button" class="cms-viewport-btn ${currentViewport === 'mobile' ? 'active' : ''}" data-viewport="mobile" title="Mobile View (375px)">
            <span>📱</span> <span>Mobile</span>
          </button>
        </div>

        <button class="cms-modal-close-studio" id="cms-close-drawer-btn" aria-label="Close Portfolio Editor" title="Close Portfolio Editor (Esc)">&times;</button>
      </div>

      <div class="cms-studio-tabs-row" id="cms-studio-tabs-container">
        ${pages.map(p => `
          <button type="button" class="cms-studio-tab-btn ${currentActiveId === p.id ? 'active' : ''}" data-nav-target="${p.id}">
            <span>${p.icon}</span> <span>${p.label}</span>
          </button>
        `).join('')}
      </div>
    `;

    // Bind viewport switcher buttons
    header.querySelectorAll('.cms-viewport-btn').forEach(vpBtn => {
      vpBtn.addEventListener('click', () => {
        const vp = vpBtn.getAttribute('data-viewport');
        applyViewportMode(vp);
      });
    });

    // Bind header close button
    document.getElementById('cms-close-drawer-btn')?.addEventListener('click', closeDrawer);

    // Bind top tab button clicks
    header.querySelectorAll('.cms-studio-tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.getAttribute('data-nav-target');
        if (target === 'global') {
          activeTab = 'global';
        } else if (target === 'integrations') {
          activeTab = 'integrations';
        } else {
          activeTab = 'page';
          selectedPage = target;
        }
        renderDrawer();
        updatePreviewIframeSource();
      });
    });

    // Render scrollable body content based on active tab
    if (activeTab === 'page') {
      renderPageEditorContent(selectedPage, body);
    } else if (activeTab === 'global') {
      renderGlobalSettingsContent(body);
    } else if (activeTab === 'integrations') {
      renderIntegrationsContent(body);
    }

    // Common setup for accordion expanders and inputs
    setupAccordionToggles();
    setupDrawerInputsSync();
    updatePreviewIframeSource();
  }

  /**
   * ==========================================================================
   * PAGE-SPECIFIC EDITORS
   * ==========================================================================
   */
  function renderPageEditorContent(page, container) {
    switch (page) {
      case 'home':
        container.innerHTML = renderHomePageEditorHtml();
        setupFileUploads();
        break;
      case 'services':
        container.innerHTML = renderServicesPageEditorHtml();
        setupServicesEvents();
        break;
      case 'about':
        container.innerHTML = renderAboutPageEditorHtml();
        setupAboutEvents();
        break;
      case 'skills':
        container.innerHTML = renderSkillsPageEditorHtml();
        setupSkillsEvents();
        break;
      case 'projects':
        container.innerHTML = renderProjectsPageEditorHtml();
        setupProjectsEvents();
        break;
      case 'contact':
        container.innerHTML = renderContactPageEditorHtml();
        setupInboxEvents();
        break;
      default:
        container.innerHTML = renderHomePageEditorHtml();
        setupFileUploads();
    }
  }

  /**
   * 1. HOME EDITOR HTML
   */
  function renderHomePageEditorHtml() {
    const currentResumeUrl = (cmsDraft.siteSettings?.resumeUrl || cmsDraft.profile?.resumeUrl || '').trim();
    const currentCvUrl = (cmsDraft.siteSettings?.cvUrl || cmsDraft.profile?.cvUrl || '').trim();

    return `
      <!-- Hero & Identity -->
      <div class="cms-accordion active" id="acc-home-hero">
        <div class="cms-accordion-header">
          <span>👤 Hero &amp; Profile Identity</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <div class="cms-input-group">
            <label class="form-label">Full Name</label>
            <input type="text" class="cms-input" data-drawer-sync="profile.name" value="${escapeVal(cmsDraft.profile?.name)}">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Greeting Line</label>
            <input type="text" class="cms-input" data-drawer-sync="profile.greeting" value="${escapeVal(cmsDraft.profile?.greeting)}">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Main Title / Professional Role</label>
            <input type="text" class="cms-input" data-drawer-sync="profile.title" value="${escapeVal(cmsDraft.profile?.title)}">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Hero Tagline / Description</label>
            <textarea class="cms-input" data-drawer-sync="profile.tagline" rows="3">${escapeVal(cmsDraft.profile?.tagline)}</textarea>
          </div>

          <!-- Availability Badge -->
          <div style="padding: 12px; background: var(--surface-2); border-radius: 8px; border: 1px solid var(--border); margin-bottom: 16px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <span style="font-size: 0.85rem; font-weight: 600; color: var(--text);">Availability Badge</span>
              <label class="cms-switch">
                <input type="checkbox" id="cms-available-toggle" ${cmsDraft.profile?.availableForHire !== false ? 'checked' : ''}>
                <span class="cms-slider"></span>
              </label>
            </div>
            <input type="text" class="cms-input" data-drawer-sync="profile.availabilityText" value="${escapeVal(cmsDraft.profile?.availabilityText || 'Available for new projects')}" placeholder="Badge text...">
          </div>

          <!-- Dark Mode / Monochrome Profile Photo -->
          <div class="cms-input-group" style="padding: 12px; background: var(--surface-2); border-radius: 8px; border: 1px solid var(--border); margin-bottom: 14px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <label class="form-label" style="margin-bottom: 0; font-weight: 600;">🌙 Dark Mode Avatar (Monochrome Cut-out)</label>
              <span style="font-size: 0.72rem; color: var(--text-dim);">Active in dark theme</span>
            </div>
            <div style="display: flex; gap: 12px; align-items: center; margin-bottom: 8px;">
              <img id="cms-avatar-preview" src="${cmsDraft.profile?.avatarUrlDark || cmsDraft.profile?.avatarUrl || '/assets/avatar-placeholder.svg'}" style="width: 52px; height: 52px; border-radius: 8px; object-fit: cover; border: 1px solid var(--border); filter: grayscale(100%);">
              <div style="flex: 1;">
                <input type="file" id="cms-avatar-file" accept="image/jpeg,image/png,image/webp,image/svg+xml" style="display: none;">
                <button type="button" class="cms-btn cms-btn-secondary" id="cms-avatar-upload-btn" style="width: 100%;">
                  📷 Upload Dark Avatar
                </button>
              </div>
            </div>
            <input type="text" class="cms-input" id="cms-avatar-url" placeholder="Or enter dark avatar image URL" value="${escapeVal(cmsDraft.profile?.avatarUrlDark || cmsDraft.profile?.avatarUrl)}">
          </div>

          <!-- Light Mode / Coloured Profile Photo -->
          <div class="cms-input-group" style="padding: 12px; background: var(--surface-2); border-radius: 8px; border: 1px solid var(--border); margin-bottom: 16px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <label class="form-label" style="margin-bottom: 0; font-weight: 600;">☀️ Light Mode Avatar (Vibrant Coloured)</label>
              <span style="font-size: 0.72rem; color: var(--text-dim);">Active in light theme</span>
            </div>
            <div style="display: flex; gap: 12px; align-items: center; margin-bottom: 8px;">
              <img id="cms-avatar-light-preview" src="${cmsDraft.profile?.avatarUrlLight || cmsDraft.profile?.avatarUrl || '/assets/avatar-placeholder.svg'}" style="width: 52px; height: 52px; border-radius: 8px; object-fit: cover; border: 1px solid var(--border);">
              <div style="flex: 1;">
                <input type="file" id="cms-avatar-light-file" accept="image/jpeg,image/png,image/webp,image/svg+xml" style="display: none;">
                <button type="button" class="cms-btn cms-btn-secondary" id="cms-avatar-light-upload-btn" style="width: 100%;">
                  🎨 Upload Light Coloured Photo
                </button>
              </div>
            </div>
            <input type="text" class="cms-input" id="cms-avatar-light-url" placeholder="Or enter light avatar image URL" value="${escapeVal(cmsDraft.profile?.avatarUrlLight || cmsDraft.profile?.avatarUrl)}">
          </div>

          <!-- Resume & CV Links Configuration (Direct URLs, No File Storage) -->
          <div class="cms-input-group" id="cms-resume-section" style="padding: 14px; background: var(--surface-2); border-radius: 8px; border: 1px solid var(--border); margin-bottom: 16px;">
            <!-- Resume Block -->
            <div style="margin-bottom: 14px; padding-bottom: 12px; border-bottom: 1px solid var(--border);">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                <label class="form-label" style="font-weight: 600; margin-bottom: 0;">📄 Resume URL</label>
                <span style="font-size: 0.72rem; color: var(--text-dim);">Google Drive, Dropbox, or direct URL</span>
              </div>
              <p style="font-size: 0.78rem; color: var(--text-muted); margin-bottom: 8px; line-height: 1.45;">
                Direct URL for your Resume. The "Download Resume" button opens an interactive in-page document preview right on your portfolio without leaving the page.
              </p>
              <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px;">
                <input type="url" class="cms-input" id="cms-resume-url" data-drawer-sync="siteSettings.resumeUrl" placeholder="https://drive.google.com/file/d/.../view?usp=sharing" value="${escapeVal(currentResumeUrl)}">
                <button type="button" class="cms-btn cms-btn-secondary" id="cms-test-resume-btn" style="white-space: nowrap;" title="Preview Resume in-page">
                  👁️ Preview Link
                </button>
              </div>
              <div>
                <label class="form-label" style="font-size: 0.78rem; margin-bottom: 4px;">Download Resume Button Label</label>
                <input type="text" class="cms-input" data-drawer-sync="profile.resumeButtonText" id="cms-resume-btn-label" placeholder="Download Resume" value="${escapeVal(cmsDraft.profile?.resumeButtonText || 'Download Resume')}">
              </div>
            </div>

            <!-- CV Block -->
            <div>
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px;">
                <label class="form-label" style="font-weight: 600; margin-bottom: 0;">📑 Curriculum Vitae (CV) URL</label>
                <span style="font-size: 0.72rem; color: var(--text-dim);">Google Drive, Dropbox, or direct URL</span>
              </div>
              <p style="font-size: 0.78rem; color: var(--text-muted); margin-bottom: 8px; line-height: 1.45;">
                Direct URL for your comprehensive CV. The "Download CV" button opens an interactive in-page document preview right on your portfolio without leaving the page.
              </p>
              <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px;">
                <input type="url" class="cms-input" id="cms-cv-url" data-drawer-sync="siteSettings.cvUrl" placeholder="https://drive.google.com/file/d/.../view?usp=sharing" value="${escapeVal(currentCvUrl)}">
                <button type="button" class="cms-btn cms-btn-secondary" id="cms-test-cv-btn" style="white-space: nowrap;" title="Preview CV in-page">
                  👁️ Preview Link
                </button>
              </div>
              <div>
                <label class="form-label" style="font-size: 0.78rem; margin-bottom: 4px;">Download CV Button Label</label>
                <input type="text" class="cms-input" data-drawer-sync="profile.cvButtonText" id="cms-cv-btn-label" placeholder="Download CV" value="${escapeVal(cmsDraft.profile?.cvButtonText || 'Download CV')}">
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Social Links -->
      <div class="cms-accordion" id="acc-home-socials">
        <div class="cms-accordion-header">
          <span>🔗 Social &amp; External Profiles</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <div class="cms-input-group">
            <label class="form-label">GitHub Profile URL</label>
            <input type="url" class="cms-input" data-drawer-sync="profile.socialLinks.github" value="${escapeVal(cmsDraft.profile?.socialLinks?.github)}">
          </div>
          <div class="cms-input-group">
            <label class="form-label">LinkedIn Profile URL</label>
            <input type="url" class="cms-input" data-drawer-sync="profile.socialLinks.linkedin" value="${escapeVal(cmsDraft.profile?.socialLinks?.linkedin)}">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Instagram Profile URL</label>
            <input type="url" class="cms-input" data-drawer-sync="profile.socialLinks.instagram" value="${escapeVal(cmsDraft.profile?.socialLinks?.instagram || cmsDraft.siteSettings?.socialLinks?.instagram)}">
          </div>
          <div class="cms-input-group">
            <label class="form-label">X (formerly Twitter) Profile URL</label>
            <input type="url" class="cms-input" data-drawer-sync="profile.socialLinks.x" value="${escapeVal(cmsDraft.profile?.socialLinks?.x || cmsDraft.profile?.socialLinks?.twitter || 'https://x.com/YaminiiSahu')}">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Direct Contact Email</label>
            <input type="email" class="cms-input" data-drawer-sync="profile.socialLinks.email" value="${escapeVal(cmsDraft.profile?.socialLinks?.email || cmsDraft.contact?.email)}">
          </div>
        </div>
      </div>

      <!-- "What I Do" (Services Teaser Section) -->
      <div class="cms-accordion" id="acc-home-what-i-do">
        <div class="cms-accordion-header">
          <span>💼 "What I Do" (Services Teaser)</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 12px;">Controls the section title and narrative description for the services teaser on your Home page.</p>
          <div class="cms-input-group">
            <label class="form-label">Section Heading</label>
            <input type="text" class="cms-input" data-drawer-sync="whatIDo.heading" value="${escapeVal(cmsDraft.whatIDo?.heading || 'What I Do')}" placeholder="e.g. What I Do">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Subtitle / Description</label>
            <textarea class="cms-input" data-drawer-sync="whatIDo.subtitle" rows="3" placeholder="Brief section description...">${escapeVal(cmsDraft.whatIDo?.subtitle || '')}</textarea>
          </div>
        </div>
      </div>

      <!-- Home Section Visibility -->
      <div class="cms-accordion" id="acc-home-sections">
        <div class="cms-accordion-header">
          <span>👁️ Home Section Visibility</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 12px;">Toggle display of specific module blocks on the Home page.</p>
          ${renderVisibilityToggles()}
        </div>
      </div>
    `;
  }

  /**
   * 2. SERVICES EDITOR HTML
   */
  function renderServicesPageEditorHtml() {
    return `
      <!-- Section Header (Services & Offerings) -->
      <div class="cms-accordion active" id="acc-services-header">
        <div class="cms-accordion-header">
          <span>⚡ Section Header (Services &amp; Offerings)</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <div class="cms-input-group">
            <label class="form-label">Section Heading</label>
            <input type="text" class="cms-input" data-drawer-sync="servicesPage.heading" value="${escapeVal(cmsDraft.servicesPage?.heading || cmsDraft.servicesHeading || 'Services & Offerings')}" placeholder="e.g. Services & Offerings">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Subtitle / Description</label>
            <textarea class="cms-input" data-drawer-sync="servicesPage.subtitle" rows="3" placeholder="Brief section overview...">${escapeVal(cmsDraft.servicesPage?.subtitle || cmsDraft.servicesSubtitle || '')}</textarea>
          </div>
        </div>
      </div>

      <!-- Service Cards (Unlimited Cards) -->
      <div class="cms-accordion active" id="acc-services-cards">
        <div class="cms-accordion-header">
          <span>💼 Service Cards (${cmsDraft.services?.length || 0})</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 12px;">Create and manage unlimited service cards with key deliverables, technology tags, and custom card ordering.</p>
          <div id="cms-services-list">
            ${renderServicesManager()}
          </div>
          <button type="button" id="cms-add-service-btn" class="cms-btn cms-btn-secondary cms-btn-block" style="margin-top: 10px;">
            + Add New Service Card
          </button>
        </div>
      </div>

      <!-- Process Workflow ("How I Work") -->
      <div class="cms-accordion" id="acc-services-process">
        <div class="cms-accordion-header">
          <span>🔄 Process Workflow ("How I Work")</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <div class="cms-input-group">
            <label class="form-label">Process Heading</label>
            <input type="text" class="cms-input" data-drawer-sync="about.approachHeading" value="${escapeVal(cmsDraft.about?.approachHeading || 'How I Work')}" placeholder="e.g. How I Work">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Process Subtitle</label>
            <textarea class="cms-input" data-drawer-sync="about.approachSubheading" rows="2" placeholder="Brief process description...">${escapeVal(cmsDraft.about?.approachSubheading || '')}</textarea>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * 3. ABOUT EDITOR HTML
   */
  function renderAboutPageEditorHtml() {
    return `
      <div class="cms-accordion active" id="acc-about-main">
        <div class="cms-accordion-header">
          <span>📝 Bio &amp; Story</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <!-- Small Eyebrow Badge Toggle & Text -->
          <div style="padding: 12px; background: var(--surface-2); border-radius: 8px; border: 1px solid var(--border); margin-bottom: 14px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <span style="font-size: 0.85rem; font-weight: 600; color: var(--text);">Eyebrow Badge</span>
              <label class="cms-switch" title="Enable or disable the eyebrow badge">
                <input type="checkbox" id="cms-about-badge-toggle" ${cmsDraft.about?.showBadge !== false ? 'checked' : ''}>
                <span class="cms-slider"></span>
              </label>
            </div>
            <input type="text" class="cms-input" data-drawer-sync="about.badgeText" value="${escapeVal(cmsDraft.about?.badgeText || 'Full Biography & Ethos')}" placeholder="Badge text, e.g. Full Biography & Ethos">
          </div>

          <div class="cms-input-group">
            <label class="form-label">Hero Main Title / Heading</label>
            <input type="text" class="cms-input" data-drawer-sync="about.heroTitle" value="${escapeVal(cmsDraft.about?.heroTitle || cmsDraft.about?.heading || 'Deliberate Engineering. Thoughtful Design.')}" placeholder="e.g. Deliberate Engineering. Thoughtful Design.">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Short Subtitle / Role Narrative</label>
            <input type="text" class="cms-input" data-drawer-sync="about.subheading" value="${escapeVal(cmsDraft.about?.subheading)}" placeholder="Brief narrative subtitle...">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Full Bio Narrative</label>
            <textarea class="cms-input" data-drawer-sync="about.bio" rows="5" placeholder="Your complete biography, journey, and ethos...">${escapeVal(cmsDraft.about?.bio)}</textarea>
          </div>
        </div>
      </div>

      <div class="cms-accordion" id="acc-about-approach">
        <div class="cms-accordion-header">
          <span>📐 My Approach to Building (Process Steps)</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <div class="cms-input-group" style="margin-bottom: 10px;">
            <label class="form-label" style="font-size: 0.75rem;">Section Heading</label>
            <input type="text" class="cms-input" data-drawer-sync="about.approachHeading" value="${escapeVal(cmsDraft.about?.approachHeading || 'My Approach to Building')}" placeholder="e.g. My Approach to Building">
          </div>
          <div class="cms-input-group" style="margin-bottom: 14px;">
            <label class="form-label" style="font-size: 0.75rem;">Section Subtitle</label>
            <textarea class="cms-input" data-drawer-sync="about.approachSubheading" rows="2" placeholder="Brief approach description...">${escapeVal(cmsDraft.about?.approachSubheading || '')}</textarea>
          </div>

          <h4 style="font-size: 0.85rem; margin: 12px 0 8px; color: var(--text); font-weight: 600;">Process Steps</h4>
          <div id="cms-approach-list">
            ${renderApproachManager()}
          </div>

          <button type="button" id="cms-add-approach-btn" class="cms-btn cms-btn-secondary cms-btn-block" style="margin-top: 10px;">
            + Add New Approach Step
          </button>
        </div>
      </div>

      <div class="cms-accordion" id="acc-about-stats">
        <div class="cms-accordion-header">
          <span>📊 Highlight Stats</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <!-- Main Show/Hide Toggle Switch for Highlight Stats -->
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 12px 14px; background: var(--surface-2); border-radius: 8px; border: 1px solid var(--border); margin-bottom: 14px;">
            <div style="display: flex; flex-direction: column;">
              <span style="font-size: 0.85rem; font-weight: 600; color: var(--text);">Show Highlight Stats</span>
              <span style="font-size: 0.72rem; color: var(--text-dim);">Display or hide the stats strip across your portfolio</span>
            </div>
            <label class="cms-switch" style="flex-shrink: 0;" title="Toggle Highlight Stats visibility">
              <input type="checkbox" id="cms-stats-section-toggle" ${cmsDraft.about?.showStats !== false && cmsDraft.sectionsVisibility?.stats !== false ? 'checked' : ''}>
              <span class="cms-slider"></span>
            </label>
          </div>

          <div id="cms-stats-list">
            ${renderStatsManager()}
          </div>

          <button type="button" id="cms-add-stat-btn" class="cms-btn cms-btn-secondary cms-btn-block" style="margin-top: 10px;">
            + Add Stat Item
          </button>
        </div>
      </div>

      <div class="cms-accordion" id="acc-about-timeline">
        <div class="cms-accordion-header">
          <span>⏳ Experience &amp; Education Timeline</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <!-- Main Show/Hide Toggle Switch for Timeline Section -->
          <div style="display: flex; justify-content: space-between; align-items: center; padding: 12px 14px; background: var(--surface-2); border-radius: 8px; border: 1px solid var(--border); margin-bottom: 14px;">
            <div style="display: flex; flex-direction: column;">
              <span style="font-size: 0.85rem; font-weight: 600; color: var(--text);">Show Timeline Section</span>
              <span style="font-size: 0.72rem; color: var(--text-dim);">Display or hide the Experience &amp; Education section on the About page</span>
            </div>
            <label class="cms-switch" style="flex-shrink: 0;" title="Toggle Timeline section visibility">
              <input type="checkbox" id="cms-timeline-section-toggle" ${cmsDraft.about?.showTimeline !== false && cmsDraft.sectionsVisibility?.timeline !== false ? 'checked' : ''}>
              <span class="cms-slider"></span>
            </label>
          </div>

          <div class="cms-input-group" style="margin-bottom: 10px;">
            <label class="form-label" style="font-size: 0.75rem;">Section Title</label>
            <input type="text" class="cms-input" id="cms-timeline-heading-input" data-drawer-sync="about.experienceHeading" value="${escapeVal(cmsDraft.about?.experienceHeading || 'Experience & Education')}" placeholder="e.g. Experience & Education">
          </div>

          <div class="cms-input-group" style="margin-bottom: 14px;">
            <label class="form-label" style="font-size: 0.75rem;">Section Subtitle</label>
            <textarea class="cms-input" id="cms-timeline-subheading-input" data-drawer-sync="about.experienceSubheading" rows="2" placeholder="Brief section description">${escapeVal(cmsDraft.about?.experienceSubheading || '')}</textarea>
          </div>

          <h4 style="font-size: 0.85rem; margin: 12px 0 8px; color: var(--text); font-weight: 600;">Timeline Items</h4>
          <div id="cms-timeline-list">
            ${renderTimelineManager()}
          </div>

          <button type="button" id="cms-add-timeline-btn" class="cms-btn cms-btn-secondary cms-btn-block" style="margin-top: 10px;">
            + Add Experience / Education Item
          </button>
        </div>
      </div>
    `;
  }

  /**
   * 4. SKILLS EDITOR HTML
   */
  function renderSkillsPageEditorHtml() {
    return `
      <!-- Section Header (Skills & Technologies) -->
      <div class="cms-accordion active" id="acc-skills-header">
        <div class="cms-accordion-header">
          <span>⚡ Section Header (Skills &amp; Technologies)</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <div class="cms-input-group">
            <label class="form-label">Section Heading</label>
            <input type="text" class="cms-input" data-drawer-sync="skillsHeading" value="${escapeVal(cmsDraft.skillsHeading || 'Skills & Technologies')}" placeholder="e.g. Skills & Technologies">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Subtitle / Description</label>
            <textarea class="cms-input" data-drawer-sync="skillsSubtitle" rows="3" placeholder="Brief skills overview...">${escapeVal(cmsDraft.skillsSubtitle || '')}</textarea>
          </div>
        </div>
      </div>

      <!-- Development & Design Stack -->
      <div class="cms-accordion" id="acc-skills-stack">
        <div class="cms-accordion-header">
          <span>💻 Development &amp; Design Stack</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <div class="cms-input-group">
            <label class="form-label">Stack Section Heading</label>
            <input type="text" class="cms-input" data-drawer-sync="toolsStackHeading" value="${escapeVal(cmsDraft.toolsStackHeading || 'Development & Design Stack')}" placeholder="e.g. Development & Design Stack">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Stack Subtitle</label>
            <input type="text" class="cms-input" data-drawer-sync="toolsStackSubtitle" value="${escapeVal(cmsDraft.toolsStackSubtitle || '')}" placeholder="Brief stack description...">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Everyday Tooling List (Comma separated chips)</label>
            <input type="text" class="cms-input" id="cms-tools-input" value="${escapeVal((cmsDraft.toolsList || []).join(', '))}" placeholder="VS Code, Figma, Git, Chrome DevTools...">
          </div>
        </div>
      </div>

      <!-- Skill Categories & Competencies -->
      <div class="cms-accordion active" id="acc-skills-tools">
        <div class="cms-accordion-header">
          <span>🛠️ Skill Categories &amp; Competencies (${cmsDraft.skills?.length || 0})</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 12px;">Create, reorder, and configure skill groups, icons, proficiency meters, and individual tech tags.</p>
          <div id="cms-skills-list">
            ${renderSkillsManager()}
          </div>
          <button type="button" id="cms-add-skill-btn" class="cms-btn cms-btn-secondary cms-btn-block" style="margin-top: 10px;">
            + Add Skill Category
          </button>
        </div>
      </div>
    `;
  }

  /**
   * 5. PROJECTS EDITOR HTML
   */
  function renderProjectsPageEditorHtml() {
    return `
      <!-- Section Header (Selected Works) -->
      <div class="cms-accordion active" id="acc-projects-header">
        <div class="cms-accordion-header">
          <span>⚡ Section Header (Selected Works)</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <div class="cms-input-group">
            <label class="form-label">Section Heading</label>
            <input type="text" class="cms-input" data-drawer-sync="projectsPage.heading" value="${escapeVal(cmsDraft.projectsPage?.heading || 'Selected Works')}" placeholder="e.g. Selected Works">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Subtitle / Description</label>
            <textarea class="cms-input" data-drawer-sync="projectsPage.subtitle" rows="3" placeholder="Brief projects overview...">${escapeVal(cmsDraft.projectsPage?.subtitle || '')}</textarea>
          </div>
        </div>
      </div>

      <!-- Home Featured Projects Section Header -->
      <div class="cms-accordion" id="acc-home-projects-header">
        <div class="cms-accordion-header">
          <span>🏠 Home Section Header (Featured Projects)</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <div class="cms-input-group">
            <label class="form-label">Home Section Heading</label>
            <input type="text" class="cms-input" data-drawer-sync="homeProjects.heading" value="${escapeVal(cmsDraft.homeProjects?.heading || 'Featured Projects')}" placeholder="e.g. Featured Projects">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Home Subtitle / Description</label>
            <textarea class="cms-input" data-drawer-sync="homeProjects.subtitle" rows="2" placeholder="Brief featured description...">${escapeVal(cmsDraft.homeProjects?.subtitle || '')}</textarea>
          </div>
        </div>
      </div>

      <!-- GitHub Auto-Sync Status & Live Controls -->
      <div class="cms-accordion active" id="acc-github-sync">
        <div class="cms-accordion-header">
          <span>🐙 GitHub Auto-Sync (@yaminii-sahu)</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <div style="background: rgba(99, 102, 241, 0.08); border: 1px solid rgba(99, 102, 241, 0.2); border-radius: 8px; padding: 12px; margin-bottom: 12px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; flex-wrap: wrap; gap: 8px;">
              <span style="font-size: 0.82rem; font-weight: 600; color: var(--text);">
                Connected: <a href="https://github.com/yaminii-sahu" target="_blank" rel="noopener noreferrer" style="color: var(--accent); text-decoration: underline;">github.com/yaminii-sahu</a>
              </span>
              <span class="cms-live-badge" style="background: rgba(16, 185, 129, 0.15); color: #10b981;">Live Sync Active</span>
            </div>
            <p style="font-size: 0.78rem; color: var(--text-muted); margin: 0 0 10px 0;">
              Public repositories automatically appear on your portfolio. Edits made below override live GitHub fields and persist across syncs.
            </p>
            <div style="display: flex; gap: 8px; flex-wrap: wrap;">
              <button type="button" id="cms-sync-github-btn" class="cms-btn cms-btn-primary" style="font-size: 0.8rem; padding: 6px 14px;">
                🔄 Sync from GitHub Now
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Projects & Case Studies Manager -->
      <div class="cms-accordion active" id="acc-projects-list">
        <div class="cms-accordion-header">
          <span>💼 Projects &amp; Repositories (${cmsDraft.projects?.length || 0})</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 12px;">Customize thumbnails, descriptions, categories, or toggle visibility &amp; featured status for each project.</p>
          <div id="cms-projects-list">
            ${renderProjectsManager()}
          </div>
          <button type="button" id="cms-add-project-btn" class="cms-btn cms-btn-secondary cms-btn-block" style="margin-top: 10px;">
            + Add Manual Project (Not on GitHub)
          </button>
        </div>
      </div>
    `;
  }

  /**
   * 6. CONTACT EDITOR HTML (ZERO PHONE)
   */
  function renderContactPageEditorHtml() {
    return `
      <div class="cms-accordion active" id="acc-contact-details">
        <div class="cms-accordion-header">
          <span>📬 Contact Information</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <div class="cms-input-group">
            <label class="form-label">Section Heading</label>
            <input type="text" class="cms-input" data-drawer-sync="contact.heading" value="${escapeVal(cmsDraft.contact?.heading || "Let's Talk")}">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Subheading / Message</label>
            <textarea class="cms-input" data-drawer-sync="contact.subheading" rows="2">${escapeVal(cmsDraft.contact?.subheading)}</textarea>
          </div>
          <div class="cms-input-group">
            <label class="form-label">Direct Email</label>
            <input type="email" class="cms-input" data-drawer-sync="contact.email" value="${escapeVal(cmsDraft.contact?.email)}">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Location / Base</label>
            <input type="text" class="cms-input" data-drawer-sync="contact.location" value="${escapeVal(cmsDraft.contact?.location)}">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Form Heading</label>
            <input type="text" class="cms-input" data-drawer-sync="contact.formHeading" value="${escapeVal(cmsDraft.contact?.formHeading || 'Send a Message')}">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Submit Button Text</label>
            <input type="text" class="cms-input" data-drawer-sync="contact.formButtonText" value="${escapeVal(cmsDraft.contact?.formButtonText || 'Send Message')}">
          </div>
        </div>
      </div>

      <div class="cms-accordion" id="acc-contact-inbox">
        <div class="cms-accordion-header">
          <span>📨 Received Messages Inbox</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px;">
            <span style="font-size: 0.8125rem; color: var(--text-muted);">Inquiries sent via contact form</span>
            <button type="button" class="cms-mini-btn" id="cms-refresh-messages-btn">Refresh</button>
          </div>
          <div id="cms-inbox-container">
            <p style="font-size: 0.8125rem; color: var(--text-muted);">Loading messages...</p>
          </div>
        </div>
      </div>
    `;
  }

  /**
   * ==========================================================================
   * GLOBAL SETTINGS EDITOR HTML
   * ==========================================================================
   */
  function renderGlobalSettingsContent(container) {
    const logo = cmsDraft.siteSettings?.logo || {};
    const cursorCfg = cmsDraft.theme?.cursorGlow || {
      enabled: cmsDraft.theme?.cursorGlowEnabled !== false,
      preset: 'MEDIUM',
      color: cmsDraft.theme?.cursorGlowColor || '#e7d5ef',
      size: 480,
      opacity: 0.48,
      blur: 50
    };
    const currentPreset = (cursorCfg.preset || 'MEDIUM').toUpperCase();

    container.innerHTML = `
      <!-- Theme & Accents -->
      <div class="cms-accordion active" id="acc-global-theme">
        <div class="cms-accordion-header">
          <span>🎨 Theme &amp; Accents</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <div class="cms-input-group">
            <label class="form-label">Default Theme for New Visitors</label>
            <select class="cms-input" id="cms-default-theme-select">
              <option value="system" ${cmsDraft.theme?.defaultTheme === 'system' ? 'selected' : ''}>Follow system preference</option>
              <option value="dark" ${cmsDraft.theme?.defaultTheme === 'dark' ? 'selected' : ''}>Dark mode (Default)</option>
              <option value="light" ${cmsDraft.theme?.defaultTheme === 'light' ? 'selected' : ''}>Light mode (Lavender)</option>
            </select>
          </div>

          <div class="cms-input-group">
            <label class="form-label">Dark Mode Accent Color</label>
            <div class="cms-color-group">
              <input type="color" class="cms-color-picker" id="cms-accent-dark-picker" value="${cmsDraft.theme?.accentColorDark || '#ffffff'}">
              <input type="text" class="cms-input" id="cms-accent-dark-text" value="${cmsDraft.theme?.accentColorDark || '#ffffff'}" placeholder="#ffffff">
            </div>
          </div>

          <div class="cms-input-group">
            <label class="form-label">Light Mode Accent Color</label>
            <div class="cms-color-group">
              <input type="color" class="cms-color-picker" id="cms-accent-light-picker" value="${cmsDraft.theme?.accentColorLight || '#5b21b6'}">
              <input type="text" class="cms-input" id="cms-accent-light-text" value="${cmsDraft.theme?.accentColorLight || '#5b21b6'}" placeholder="#5b21b6">
            </div>
          </div>

          <button type="button" class="cms-btn cms-btn-secondary cms-btn-block" id="cms-toggle-theme-preview-btn">
            🌓 Toggle Site Preview Theme
          </button>
        </div>
      </div>

      <!-- YS Monogram Logo Mark (HTML/CSS Text & Styling — NO PNG) -->
      <div class="cms-accordion" id="acc-global-logo">
        <div class="cms-accordion-header">
          <span>✨ YS Logo Mark (Monogram)</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <p style="font-size: 0.8rem; color: var(--text-muted); margin-bottom: 12px;">
            Rendered purely in HTML/CSS for crisp sharpness at any resolution. No PNG upload required.
          </p>

          <!-- Live Preview Box -->
          <div class="cms-monogram-preview-card">
            <div class="cms-monogram-preview" id="cms-monogram-preview-badge">
              <span id="cms-monogram-preview-text">${escapeHtml(logo.text || 'YS')}</span>
            </div>
            <span style="font-size: 0.75rem; color: var(--text-muted);">Monogram Live Preview</span>
          </div>

          <div class="cms-input-group">
            <label class="form-label">Logo Initials / Text</label>
            <input type="text" class="cms-input" id="cms-logo-text-input" value="${escapeVal(logo.text || 'YS')}" maxlength="4" placeholder="YS">
          </div>

          <div class="cms-input-group">
            <label class="form-label">Font Family</label>
            <select class="cms-input" id="cms-logo-font-select">
              <option value="'Poppins', sans-serif" ${logo.fontFamily?.includes('Poppins') ? 'selected' : ''}>Poppins (Google Fonts)</option>
              <option value="system-ui, -apple-system, sans-serif" ${logo.fontFamily?.includes('system-ui') ? 'selected' : ''}>System UI (Clean &amp; Fast)</option>
              <option value="monospace" ${logo.fontFamily?.includes('monospace') ? 'selected' : ''}>Monospace (Code Aesthetic)</option>
              <option value="Georgia, serif" ${logo.fontFamily?.includes('Georgia') ? 'selected' : ''}>Georgia (Editorial Serif)</option>
            </select>
          </div>

          <!-- Mark Size Slider -->
          <div class="cms-input-group">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <label class="form-label" style="margin-bottom: 0;">Badge Size</label>
              <span id="cms-logo-size-badge" style="font-size: 0.85rem; font-weight: 600; color: var(--accent);">${logo.size || 42}px</span>
            </div>
            <input type="range" class="cms-range-slider" id="cms-logo-size-slider" min="28" max="64" step="1" value="${logo.size || 42}">
          </div>

          <!-- Font Size Slider -->
          <div class="cms-input-group">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <label class="form-label" style="margin-bottom: 0;">Text Font Size</label>
              <span id="cms-logo-fontsize-badge" style="font-size: 0.85rem; font-weight: 600; color: var(--accent);">${logo.fontSize || 17}px</span>
            </div>
            <input type="range" class="cms-range-slider" id="cms-logo-fontsize-slider" min="12" max="28" step="1" value="${logo.fontSize || 17}">
          </div>

          <!-- Font Weight Select -->
          <div class="cms-input-group">
            <label class="form-label">Font Weight</label>
            <select class="cms-input" id="cms-logo-weight-select">
              <option value="500" ${logo.fontWeight === '500' ? 'selected' : ''}>500 — Medium</option>
              <option value="600" ${logo.fontWeight === '600' ? 'selected' : ''}>600 — Semi-Bold</option>
              <option value="700" ${logo.fontWeight === '700' || !logo.fontWeight ? 'selected' : ''}>700 — Bold (Default)</option>
              <option value="800" ${logo.fontWeight === '800' ? 'selected' : ''}>800 — Extra-Bold</option>
              <option value="900" ${logo.fontWeight === '900' ? 'selected' : ''}>900 — Black</option>
            </select>
          </div>

          <!-- Letter Spacing Slider -->
          <div class="cms-input-group">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <label class="form-label" style="margin-bottom: 0;">Letter Spacing</label>
              <span id="cms-logo-spacing-badge" style="font-size: 0.85rem; font-weight: 600; color: var(--accent);">${logo.letterSpacing ?? 1}px</span>
            </div>
            <input type="range" class="cms-range-slider" id="cms-logo-spacing-slider" min="-2" max="6" step="1" value="${logo.letterSpacing ?? 1}">
          </div>

          <!-- Border Radius (0% Square to 50% Circle) -->
          <div class="cms-input-group">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <label class="form-label" style="margin-bottom: 0;">Corner Radius</label>
              <span id="cms-logo-radius-badge" style="font-size: 0.85rem; font-weight: 600; color: var(--accent);">${logo.borderRadius ?? 50}%</span>
            </div>
            <input type="range" class="cms-range-slider" id="cms-logo-radius-slider" min="0" max="50" step="5" value="${logo.borderRadius ?? 50}">
            <div style="display: flex; justify-content: space-between; font-size: 0.7rem; color: var(--text-muted); margin-top: 4px;">
              <span>0% (Square)</span>
              <span>25% (Pill)</span>
              <span>50% (Circle)</span>
            </div>
          </div>

          <!-- Custom Colors (Leave blank to use active theme colors) -->
          <div class="cms-input-group">
            <label class="form-label">Custom Text Color (Empty = Theme Adaptive)</label>
            <input type="text" class="cms-input" id="cms-logo-color-input" value="${escapeVal(logo.color || '')}" placeholder="Leave empty for theme default">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Custom Background Color (Empty = Theme Adaptive)</label>
            <input type="text" class="cms-input" id="cms-logo-bg-input" value="${escapeVal(logo.bgColor || '')}" placeholder="Leave empty for theme default">
          </div>
          <div class="cms-input-group">
            <label class="form-label">Custom Border Color (Empty = Theme Adaptive)</label>
            <input type="text" class="cms-input" id="cms-logo-border-input" value="${escapeVal(logo.borderColor || '')}" placeholder="Leave empty for theme default">
          </div>
        </div>
      </div>

      <!-- Radiant Glow Cursor & Effects -->
      <div class="cms-accordion" id="acc-global-cursor">
        <div class="cms-accordion-header">
          <div style="display: flex; align-items: center; gap: 8px;">
            <span>✨ Cursor / Effects (Radiant Glow)</span>
          </div>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <p style="font-size: 0.8125rem; color: var(--text-muted); margin-bottom: 16px; line-height: 1.5;">
            Soft, blurred ambient radial glow following mouse movement on desktop screens. Fluid 60fps lerp trailing with live preview, automatically disabled on touch devices.
          </p>

          <!-- Master Enable Switch -->
          <div class="cms-toggle-row" style="margin-bottom: 16px;">
            <div>
              <div style="font-size: 0.875rem; font-weight: 600; color: var(--text);">Enable Radiant Cursor Glow</div>
              <div style="font-size: 0.75rem; color: var(--text-muted);">Non-intrusive ambient light following pointer</div>
            </div>
            <label class="cms-switch">
              <input type="checkbox" id="cms-cursor-enabled-toggle" ${cursorCfg.enabled !== false ? 'checked' : ''}>
              <span class="cms-slider"></span>
            </label>
          </div>

          <!-- Glow Intensity Presets -->
          <div class="cms-input-group" style="margin-bottom: 18px;">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
              <label class="form-label" style="margin-bottom: 0;">Glow Intensity Presets</label>
              <span id="cms-cursor-preset-status" style="font-size: 0.75rem; font-weight: 600; color: var(--accent);">${currentPreset}</span>
            </div>
            <div class="cms-preset-group">
              <button type="button" class="cms-preset-btn ${currentPreset === 'OFF' ? 'active' : ''}" data-cursor-preset="OFF">OFF</button>
              <button type="button" class="cms-preset-btn ${currentPreset === 'SUBTLE' ? 'active' : ''}" data-cursor-preset="SUBTLE">SUBTLE</button>
              <button type="button" class="cms-preset-btn ${currentPreset === 'MEDIUM' ? 'active' : ''}" data-cursor-preset="MEDIUM">MEDIUM (Default)</button>
              <button type="button" class="cms-preset-btn ${currentPreset === 'STRONG' ? 'active' : ''}" data-cursor-preset="STRONG">STRONG</button>
            </div>
          </div>

          <!-- Controls Grid -->
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-bottom: 18px;">
            <!-- Glow Size / Radius Slider -->
            <div class="cms-input-group" style="margin-bottom: 0;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <label class="form-label" style="margin-bottom: 0;">Glow Radius &amp; Diameter</label>
                <span id="cms-cursor-size-badge" style="font-size: 0.85rem; font-weight: 600; color: var(--accent);">r: ${Math.round((cursorCfg.size || 250) / 2)}px (Ø ${cursorCfg.size || 250}px)</span>
              </div>
              <input type="range" class="cms-range-slider" id="cms-cursor-size-slider" min="120" max="440" step="10" value="${cursorCfg.size || 250}">
            </div>

            <!-- Glow Opacity Slider -->
            <div class="cms-input-group" style="margin-bottom: 0;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <label class="form-label" style="margin-bottom: 0;">Glow Opacity</label>
                <span id="cms-cursor-opacity-badge" style="font-size: 0.85rem; font-weight: 600; color: var(--accent);">${cursorCfg.opacity !== undefined ? cursorCfg.opacity : 0.45}</span>
              </div>
              <input type="range" class="cms-range-slider" id="cms-cursor-opacity-slider" min="0.05" max="0.90" step="0.02" value="${cursorCfg.opacity !== undefined ? cursorCfg.opacity : 0.45}">
            </div>

            <!-- Glow Blur Slider -->
            <div class="cms-input-group" style="margin-bottom: 0;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <label class="form-label" style="margin-bottom: 0;">Glow Blur</label>
                <span id="cms-cursor-blur-badge" style="font-size: 0.85rem; font-weight: 600; color: var(--accent);">${cursorCfg.blur || 35}px</span>
              </div>
              <input type="range" class="cms-range-slider" id="cms-cursor-blur-slider" min="15" max="80" step="2" value="${cursorCfg.blur || 35}">
            </div>

            <!-- Glow Color Picker -->
            <div class="cms-input-group" style="margin-bottom: 0;">
              <label class="form-label" style="margin-bottom: 6px;">Glow Ambient Color</label>
              <div class="cms-color-group">
                <input type="color" class="cms-color-picker" id="cms-cursor-color-picker" value="${cursorCfg.color || '#e7d5ef'}">
                <input type="text" class="cms-input" id="cms-cursor-color-text" value="${cursorCfg.color || '#e7d5ef'}" placeholder="#e7d5ef">
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Navigation Links -->
      <div class="cms-accordion" id="acc-global-nav">
        <div class="cms-accordion-header">
          <span>🧭 Navigation Links</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          <div id="cms-nav-list">
            ${renderNavigationManager()}
          </div>
        </div>
      </div>

      <!-- Page SEO & Metadata -->
      <div class="cms-accordion" id="acc-global-seo">
        <div class="cms-accordion-header">
          <span>🔍 Pages SEO &amp; Meta</span>
          <span class="cms-accordion-arrow">&#9654;</span>
        </div>
        <div class="cms-accordion-body">
          ${renderSeoManager()}
        </div>
      </div>
    `;

    setupThemeControls();
    setupMonogramLogoControls();
    setupCursorGlowControls();
    setupNavigationEvents();
    setupSeoEvents();
  }

  /**
   * ==========================================================================
   * CLOUD & API KEYS INTEGRATIONS (ImgBB & Firebase Firestore)
   * ==========================================================================
   */
  let integrationsDraft = null;

  async function renderIntegrationsContent(container) {
    container.innerHTML = `
      <div style="padding: 36px 20px; text-align: center; color: var(--text-muted);">
        <div class="badge-spinner" style="width: 24px; height: 24px; border-width: 3px; margin: 0 auto 14px auto; color: var(--accent);"></div>
        <p style="font-size: 0.875rem; margin: 0;">Loading cloud integrations &amp; credentials...</p>
      </div>
    `;

    try {
      const res = await apiFetch('/api/integrations');
      const data = await res.json();
      if (res.ok && data.success && data.integrations) {
        integrationsDraft = data.integrations;
      } else {
        integrationsDraft = {
          github: { username: 'yaminii-sahu', token: '', status: 'unconfigured', message: '' },
          vercelKv: { url: '', token: '', status: 'unconfigured', message: '' },
          vercelBlob: { readWriteToken: '', status: 'unconfigured', message: '' },
          smtp: { host: 'smtp.gmail.com', port: '587', user: '', pass: '', receiverEmail: '', status: 'unconfigured', message: '' },
          imgbb: { apiKey: '', autoUpload: false, status: 'unconfigured', message: '' },
          firebase: { projectId: '', apiKey: '', authDomain: '', databaseId: '(default)', serviceAccountJson: '', status: 'unconfigured', message: '' }
        };
      }
    } catch (e) {
      integrationsDraft = {
        github: { username: 'yaminii-sahu', token: '', status: 'unconfigured', message: '' },
        vercelKv: { url: '', token: '', status: 'unconfigured', message: '' },
        vercelBlob: { readWriteToken: '', status: 'unconfigured', message: '' },
        smtp: { host: 'smtp.gmail.com', port: '587', user: '', pass: '', receiverEmail: '', status: 'unconfigured', message: '' },
        imgbb: { apiKey: '', autoUpload: false, status: 'unconfigured', message: '' },
        firebase: { projectId: '', apiKey: '', authDomain: '', databaseId: '(default)', serviceAccountJson: '', status: 'unconfigured', message: '' }
      };
    }

    container.innerHTML = renderIntegrationsHtml(integrationsDraft);
    setupIntegrationsEvents(container);
  }

  function getStatusBadgeHtml(status, lastVerified) {
    if (status === 'verified') {
      return `<span class="cms-status-badge success" title="Verified & active"><span class="badge-dot"></span> Verified &amp; Active</span>`;
    } else if (status === 'invalid') {
      return `<span class="cms-status-badge error" title="Verification failed"><span class="badge-dot"></span> Invalid / Error</span>`;
    } else if (status === 'loading') {
      return `<span class="cms-status-badge loading" title="Verifying..."><span class="badge-spinner"></span> Verifying...</span>`;
    } else {
      return `<span class="cms-status-badge unconfigured" title="Not yet configured"><span class="badge-dot"></span> Unconfigured</span>`;
    }
  }

  function renderIntegrationsHtml(data) {
    const github = data.github || {};
    const vercelKv = data.vercelKv || {};
    const vercelBlob = data.vercelBlob || {};
    const smtp = data.smtp || {};
    const imgbb = data.imgbb || {};
    const firebase = data.firebase || {};

    const githubBadge = getStatusBadgeHtml(github.status, github.lastVerified);
    const vercelKvBadge = getStatusBadgeHtml(vercelKv.status, vercelKv.lastVerified);
    const vercelBlobBadge = getStatusBadgeHtml(vercelBlob.status, vercelBlob.lastVerified);
    const smtpBadge = getStatusBadgeHtml(smtp.status, smtp.lastVerified);
    const imgbbBadge = getStatusBadgeHtml(imgbb.status, imgbb.lastVerified);
    const firebaseBadge = getStatusBadgeHtml(firebase.status, firebase.lastVerified);

    return `
      <!-- Intro Banner -->
      <div class="cms-integrations-intro">
        <div style="display: flex; gap: 14px; align-items: flex-start;">
          <span style="font-size: 1.6rem; line-height: 1;">🛡️</span>
          <div>
            <div style="font-size: 0.95rem; font-weight: 600; color: var(--text); margin-bottom: 3px;">
              Cloud Services &amp; API Credentials
            </div>
            <p style="font-size: 0.8125rem; color: var(--text-muted); margin: 0; line-height: 1.45;">
              Manage, configure, and verify all active API keys and cloud services used by your portfolio. Credentials are encrypted on the backend server and never leaked into public client bundles.
            </p>
          </div>
        </div>
      </div>

      <!-- 1. GitHub REST API (Git API) -->
      <div class="cms-integration-card" id="cms-card-github">
        <div class="cms-integration-header">
          <div class="cms-integration-brand">
            <span class="cms-integration-icon">🐙</span>
            <div>
              <div class="cms-integration-name">GitHub REST API (Git API)</div>
              <div class="cms-integration-desc">Syncs public repositories, commit metadata, live repo stats, and automatic project cards</div>
            </div>
          </div>
          <div id="cms-github-status-badge">
            ${githubBadge}
          </div>
        </div>

        <div class="cms-integration-body">
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px;">
            <div class="cms-input-group" style="margin-bottom: 0;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <label class="form-label" style="margin-bottom: 0;">GitHub Username</label>
                <a href="https://github.com/${escapeVal(github.username || 'yaminii-sahu')}" target="_blank" rel="noopener noreferrer" class="cms-external-link">
                  Open Profile ↗
                </a>
              </div>
              <input type="text" class="cms-input" id="cms-github-username" placeholder="e.g. yaminii-sahu" value="${escapeVal(github.username || 'yaminii-sahu')}">
              <div class="cms-input-help">Owner profile to fetch public repos and project cards from.</div>
            </div>

            <div class="cms-input-group" style="margin-bottom: 0;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <label class="form-label" style="margin-bottom: 0;">Personal Access Token (PAT)</label>
                <a href="https://github.com/settings/tokens/new?description=Portfolio%20Projects%20API&scopes=public_repo" target="_blank" rel="noopener noreferrer" class="cms-external-link">
                  Generate Token ↗
                </a>
              </div>
              <div class="cms-input-password-wrapper">
                <input type="password" class="cms-input" id="cms-github-token" placeholder="ghp_... or github_pat_..." value="${escapeVal(github.token)}">
                <button type="button" class="cms-eye-btn" data-target="cms-github-token" title="Toggle Show/Hide" aria-label="Toggle Password Visibility">
                  <span class="eye-icon">👁️</span>
                </button>
              </div>
              <div class="cms-input-help">Raises rate limit from 60 to 5,000 requests/hour. (Classic token: <code>public_repo</code> or Fine-grained: read-only).</div>
            </div>
          </div>

          <!-- Diagnostic Feedback Box -->
          <div class="cms-feedback-box ${github.status === 'verified' ? 'success' : (github.status === 'invalid' ? 'error' : '')}" id="cms-github-feedback" style="${github.message ? 'display: block;' : 'display: none;'}">
            <div class="cms-feedback-content">
              <span class="cms-feedback-icon">${github.status === 'verified' ? '✅' : '❌'}</span>
              <div class="cms-feedback-text" id="cms-github-feedback-text">${escapeHtml(github.message || '')}</div>
            </div>
            ${github.lastVerified ? `<div class="cms-feedback-time">Verified on: ${new Date(github.lastVerified).toLocaleString()}</div>` : ''}
          </div>

          <div class="cms-integration-actions">
            <button type="button" class="cms-btn cms-btn-secondary" id="cms-verify-github-btn">
              <span>⚡</span> <span>Verify Git API Connection &amp; Check Rate Limits</span>
            </button>
          </div>
        </div>
      </div>

      <!-- 2. Vercel KV / Upstash Redis Storage -->
      <div class="cms-integration-card" id="cms-card-kv">
        <div class="cms-integration-header">
          <div class="cms-integration-brand">
            <span class="cms-integration-icon">⚡</span>
            <div>
              <div class="cms-integration-name">Vercel KV / Upstash Redis Storage</div>
              <div class="cms-integration-desc">Serverless persistent database for CMS edits, content changes, and fast low-latency cache</div>
            </div>
          </div>
          <div id="cms-kv-status-badge">
            ${vercelKvBadge}
          </div>
        </div>

        <div class="cms-integration-body">
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 14px;">
            <div class="cms-input-group" style="margin-bottom: 0;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <label class="form-label" style="margin-bottom: 0;">KV REST API URL</label>
                <a href="https://vercel.com/docs/storage/vercel-kv" target="_blank" rel="noopener noreferrer" class="cms-external-link">
                  Vercel KV Docs ↗
                </a>
              </div>
              <input type="text" class="cms-input" id="cms-kv-url" placeholder="https://....upstash.io" value="${escapeVal(vercelKv.url)}">
              <div class="cms-input-help">REST endpoint URL provided in Vercel Storage or Upstash Console.</div>
            </div>

            <div class="cms-input-group" style="margin-bottom: 0;">
              <label class="form-label" style="margin-bottom: 6px;">KV REST API Token</label>
              <div class="cms-input-password-wrapper">
                <input type="password" class="cms-input" id="cms-kv-token" placeholder="AX..." value="${escapeVal(vercelKv.token)}">
                <button type="button" class="cms-eye-btn" data-target="cms-kv-token" title="Toggle Show/Hide" aria-label="Toggle Password Visibility">
                  <span class="eye-icon">👁️</span>
                </button>
              </div>
              <div class="cms-input-help">Bearer read/write token for Vercel KV / Upstash Redis REST.</div>
            </div>
          </div>

          <!-- Diagnostic Feedback Box -->
          <div class="cms-feedback-box ${vercelKv.status === 'verified' ? 'success' : (vercelKv.status === 'invalid' ? 'error' : '')}" id="cms-kv-feedback" style="${vercelKv.message ? 'display: block;' : 'display: none;'}">
            <div class="cms-feedback-content">
              <span class="cms-feedback-icon">${vercelKv.status === 'verified' ? '✅' : '❌'}</span>
              <div class="cms-feedback-text" id="cms-kv-feedback-text">${escapeHtml(vercelKv.message || '')}</div>
            </div>
            ${vercelKv.lastVerified ? `<div class="cms-feedback-time">Verified on: ${new Date(vercelKv.lastVerified).toLocaleString()}</div>` : ''}
          </div>

          <div class="cms-integration-actions">
            <button type="button" class="cms-btn cms-btn-secondary" id="cms-verify-kv-btn">
              <span>⚡</span> <span>Ping Vercel KV Database</span>
            </button>
          </div>
        </div>
      </div>

      <!-- 3. Vercel Blob Storage -->
      <div class="cms-integration-card" id="cms-card-blob">
        <div class="cms-integration-header">
          <div class="cms-integration-brand">
            <span class="cms-integration-icon">🗄️</span>
            <div>
              <div class="cms-integration-name">Vercel Blob Storage</div>
              <div class="cms-integration-desc">Edge object store for direct image uploads, project banners, and document assets</div>
            </div>
          </div>
          <div id="cms-blob-status-badge">
            ${vercelBlobBadge}
          </div>
        </div>

        <div class="cms-integration-body">
          <div class="cms-input-group">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <label class="form-label" style="margin-bottom: 0;">Blob Read-Write Token</label>
              <a href="https://vercel.com/docs/storage/vercel-blob" target="_blank" rel="noopener noreferrer" class="cms-external-link">
                Vercel Blob Docs ↗
              </a>
            </div>
            <div class="cms-input-password-wrapper">
              <input type="password" class="cms-input" id="cms-blob-token" placeholder="vercel_blob_rw_..." value="${escapeVal(vercelBlob.readWriteToken)}">
              <button type="button" class="cms-eye-btn" data-target="cms-blob-token" title="Toggle Show/Hide" aria-label="Toggle Password Visibility">
                <span class="eye-icon">👁️</span>
              </button>
            </div>
            <div class="cms-input-help">Starts with <code>vercel_blob_rw_</code>. Enables direct CDN uploads from the CMS media manager.</div>
          </div>

          <!-- Diagnostic Feedback Box -->
          <div class="cms-feedback-box ${vercelBlob.status === 'verified' ? 'success' : (vercelBlob.status === 'invalid' ? 'error' : '')}" id="cms-blob-feedback" style="${vercelBlob.message ? 'display: block;' : 'display: none;'}">
            <div class="cms-feedback-content">
              <span class="cms-feedback-icon">${vercelBlob.status === 'verified' ? '✅' : '❌'}</span>
              <div class="cms-feedback-text" id="cms-blob-feedback-text">${escapeHtml(vercelBlob.message || '')}</div>
            </div>
            ${vercelBlob.lastVerified ? `<div class="cms-feedback-time">Verified on: ${new Date(vercelBlob.lastVerified).toLocaleString()}</div>` : ''}
          </div>

          <div class="cms-integration-actions">
            <button type="button" class="cms-btn cms-btn-secondary" id="cms-verify-blob-btn">
              <span>⚡</span> <span>Validate Blob Token Format</span>
            </button>
          </div>
        </div>
      </div>

      <!-- 4. SMTP Email Delivery -->
      <div class="cms-integration-card" id="cms-card-smtp">
        <div class="cms-integration-header">
          <div class="cms-integration-brand">
            <span class="cms-integration-icon">✉️</span>
            <div>
              <div class="cms-integration-name">SMTP Email Notifications</div>
              <div class="cms-integration-desc">Automated email delivery pipeline when visitors submit inquiries via the Contact section</div>
            </div>
          </div>
          <div id="cms-smtp-status-badge">
            ${smtpBadge}
          </div>
        </div>

        <div class="cms-integration-body">
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px;">
            <div class="cms-input-group" style="margin-bottom: 0;">
              <label class="form-label">SMTP Host</label>
              <input type="text" class="cms-input" id="cms-smtp-host" placeholder="smtp.gmail.com" value="${escapeVal(smtp.host || 'smtp.gmail.com')}">
            </div>

            <div class="cms-input-group" style="margin-bottom: 0;">
              <label class="form-label">SMTP Port</label>
              <input type="text" class="cms-input" id="cms-smtp-port" placeholder="587 or 465" value="${escapeVal(smtp.port || '587')}">
            </div>

            <div class="cms-input-group" style="margin-bottom: 0;">
              <label class="form-label">SMTP User / Username</label>
              <input type="email" class="cms-input" id="cms-smtp-user" placeholder="your-email@gmail.com" value="${escapeVal(smtp.user)}">
            </div>

            <div class="cms-input-group" style="margin-bottom: 0;">
              <label class="form-label">SMTP Pass / App Password</label>
              <div class="cms-input-password-wrapper">
                <input type="password" class="cms-input" id="cms-smtp-pass" placeholder="16-character App Password" value="${escapeVal(smtp.pass)}">
                <button type="button" class="cms-eye-btn" data-target="cms-smtp-pass" title="Toggle Show/Hide" aria-label="Toggle Password Visibility">
                  <span class="eye-icon">👁️</span>
                </button>
              </div>
            </div>
          </div>

          <div class="cms-input-group" style="margin-top: 14px; margin-bottom: 0;">
            <label class="form-label">Receiver Email (Where Inquiries are Sent)</label>
            <input type="email" class="cms-input" id="cms-smtp-receiver" placeholder="your-personal-email@domain.com" value="${escapeVal(smtp.receiverEmail)}">
            <div class="cms-input-help">The inbox that will receive portfolio contact form submissions.</div>
          </div>

          <!-- Diagnostic Feedback Box -->
          <div class="cms-feedback-box ${smtp.status === 'verified' ? 'success' : (smtp.status === 'invalid' ? 'error' : '')}" id="cms-smtp-feedback" style="${smtp.message ? 'display: block;' : 'display: none;'}">
            <div class="cms-feedback-content">
              <span class="cms-feedback-icon">${smtp.status === 'verified' ? '✅' : '❌'}</span>
              <div class="cms-feedback-text" id="cms-smtp-feedback-text">${escapeHtml(smtp.message || '')}</div>
            </div>
            ${smtp.lastVerified ? `<div class="cms-feedback-time">Verified on: ${new Date(smtp.lastVerified).toLocaleString()}</div>` : ''}
          </div>

          <div class="cms-integration-actions">
            <button type="button" class="cms-btn cms-btn-secondary" id="cms-verify-smtp-btn">
              <span>⚡</span> <span>Test SMTP Handshake &amp; Auth</span>
            </button>
          </div>
        </div>
      </div>

      <!-- 5. ImgBB Cloud Image Hosting -->
      <div class="cms-integration-card" id="cms-card-imgbb">
        <div class="cms-integration-header">
          <div class="cms-integration-brand">
            <span class="cms-integration-icon">🖼️</span>
            <div>
              <div class="cms-integration-name">ImgBB Image Hosting</div>
              <div class="cms-integration-desc">Cloud image hosting and CDN for portfolio project &amp; profile images</div>
            </div>
          </div>
          <div id="cms-imgbb-status-badge">
            ${imgbbBadge}
          </div>
        </div>

        <div class="cms-integration-body">
          <div class="cms-input-group">
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
              <label class="form-label" style="margin-bottom: 0;">ImgBB API Key (v1)</label>
              <a href="https://api.imgbb.com/" target="_blank" rel="noopener noreferrer" class="cms-external-link">
                Get API Key at api.imgbb.com ↗
              </a>
            </div>
            <div class="cms-input-password-wrapper">
              <input type="password" class="cms-input" id="cms-imgbb-key" placeholder="Enter your 32-character ImgBB API key" value="${escapeVal(imgbb.apiKey)}">
              <button type="button" class="cms-eye-btn" data-target="cms-imgbb-key" title="Toggle Show/Hide" aria-label="Toggle Password Visibility">
                <span class="eye-icon">👁️</span>
              </button>
            </div>
            <div class="cms-input-help">Found in your ImgBB account under API documentation / v1 key.</div>
          </div>

          <!-- Diagnostic Feedback Box -->
          <div class="cms-feedback-box ${imgbb.status === 'verified' ? 'success' : (imgbb.status === 'invalid' ? 'error' : '')}" id="cms-imgbb-feedback" style="${imgbb.message ? 'display: block;' : 'display: none;'}">
            <div class="cms-feedback-content">
              <span class="cms-feedback-icon">${imgbb.status === 'verified' ? '✅' : '❌'}</span>
              <div class="cms-feedback-text" id="cms-imgbb-feedback-text">${escapeHtml(imgbb.message || '')}</div>
            </div>
            ${imgbb.lastVerified ? `<div class="cms-feedback-time">Verified on: ${new Date(imgbb.lastVerified).toLocaleString()}</div>` : ''}
          </div>

          <div class="cms-integration-actions">
            <button type="button" class="cms-btn cms-btn-secondary" id="cms-verify-imgbb-btn">
              <span>⚡</span> <span>Verify ImgBB Key</span>
            </button>
          </div>
        </div>
      </div>

      <!-- 6. Firebase Firestore Database -->
      <div class="cms-integration-card" id="cms-card-firebase">
        <div class="cms-integration-header">
          <div class="cms-integration-brand">
            <span class="cms-integration-icon">🔥</span>
            <div>
              <div class="cms-integration-name">Firebase Firestore Database</div>
              <div class="cms-integration-desc">NoSQL real-time cloud database by Google Cloud Platform</div>
            </div>
          </div>
          <div id="cms-firebase-status-badge">
            ${firebaseBadge}
          </div>
        </div>

        <div class="cms-integration-body">
          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px;">
            <div class="cms-input-group" style="margin-bottom: 0;">
              <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
                <label class="form-label" style="margin-bottom: 0;">Firebase Project ID</label>
                <a href="https://console.firebase.google.com/" target="_blank" rel="noopener noreferrer" class="cms-external-link">
                  Firebase Console ↗
                </a>
              </div>
              <input type="text" class="cms-input" id="cms-firebase-project-id" placeholder="e.g. yamini-portfolio-12345" value="${escapeVal(firebase.projectId)}">
              <div class="cms-input-help">Found in Firebase Project Settings &gt; General.</div>
            </div>

            <div class="cms-input-group" style="margin-bottom: 0;">
              <label class="form-label" style="margin-bottom: 6px;">Web API Key</label>
              <div class="cms-input-password-wrapper">
                <input type="password" class="cms-input" id="cms-firebase-api-key" placeholder="AIzaSy..." value="${escapeVal(firebase.apiKey)}">
                <button type="button" class="cms-eye-btn" data-target="cms-firebase-api-key" title="Toggle Show/Hide" aria-label="Toggle Password Visibility">
                  <span class="eye-icon">👁️</span>
                </button>
              </div>
              <div class="cms-input-help">Web API Key from Firebase Console Project Settings.</div>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 14px; margin-top: 14px;">
            <div class="cms-input-group" style="margin-bottom: 0;">
              <label class="form-label">Auth Domain (Optional)</label>
              <input type="text" class="cms-input" id="cms-firebase-auth-domain" placeholder="project-id.firebaseapp.com" value="${escapeVal(firebase.authDomain)}">
            </div>

            <div class="cms-input-group" style="margin-bottom: 0;">
              <label class="form-label">Database ID</label>
              <input type="text" class="cms-input" id="cms-firebase-database-id" placeholder="(default)" value="${escapeVal(firebase.databaseId || '(default)')}">
            </div>
          </div>

          <!-- Advanced Web App Config (Storage Bucket, App ID, Messaging ID, Measurement ID) -->
          <div class="cms-accordion" id="acc-firebase-advanced" style="margin-top: 14px;">
            <div class="cms-accordion-header">
              <span>⚙️ Additional Web App Config (Storage Bucket, App ID)</span>
              <span class="cms-accordion-arrow">&#9654;</span>
            </div>
            <div class="cms-accordion-body">
              <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 12px;">
                <div class="cms-input-group" style="margin-bottom: 0;">
                  <label class="form-label">Storage Bucket</label>
                  <input type="text" class="cms-input" id="cms-firebase-storage-bucket" placeholder="project-id.firebasestorage.app" value="${escapeVal(firebase.storageBucket)}">
                </div>
                <div class="cms-input-group" style="margin-bottom: 0;">
                  <label class="form-label">App ID</label>
                  <input type="text" class="cms-input" id="cms-firebase-app-id" placeholder="1:123456789:web:abcdef..." value="${escapeVal(firebase.appId)}">
                </div>
                <div class="cms-input-group" style="margin-bottom: 0;">
                  <label class="form-label">Messaging Sender ID</label>
                  <input type="text" class="cms-input" id="cms-firebase-sender-id" placeholder="1234567890" value="${escapeVal(firebase.messagingSenderId)}">
                </div>
                <div class="cms-input-group" style="margin-bottom: 0;">
                  <label class="form-label">Measurement ID</label>
                  <input type="text" class="cms-input" id="cms-firebase-measurement-id" placeholder="G-XXXXXXXXXX" value="${escapeVal(firebase.measurementId)}">
                </div>
              </div>
            </div>
          </div>

          <!-- Service Account JSON Accordion -->
          <div class="cms-accordion" id="acc-firebase-sa" style="margin-top: 12px;">
            <div class="cms-accordion-header">
              <span>🔐 Service Account JSON (Optional Admin Credentials)</span>
              <span class="cms-accordion-arrow">&#9654;</span>
            </div>
            <div class="cms-accordion-body">
              <p style="font-size: 0.78rem; color: var(--text-muted); margin-bottom: 8px;">
                Paste your Google Service Account private key JSON if utilizing server-side Firestore operations.
              </p>
              <textarea class="cms-input" id="cms-firebase-sa-json" rows="4" style="font-family: monospace; font-size: 0.75rem;" placeholder='{\n  "type": "service_account",\n  "project_id": "...",\n  "private_key": "..."\n}'>${escapeVal(firebase.serviceAccountJson)}</textarea>
            </div>
          </div>

          <!-- Diagnostic Feedback Box -->
          <div class="cms-feedback-box ${firebase.status === 'verified' ? 'success' : (firebase.status === 'invalid' ? 'error' : '')}" id="cms-firebase-feedback" style="${firebase.message ? 'display: block;' : 'display: none;'}">
            <div class="cms-feedback-content">
              <span class="cms-feedback-icon">${firebase.status === 'verified' ? '✅' : '❌'}</span>
              <div class="cms-feedback-text" id="cms-firebase-feedback-text">${escapeHtml(firebase.message || '')}</div>
            </div>
            ${firebase.lastVerified ? `<div class="cms-feedback-time">Verified on: ${new Date(firebase.lastVerified).toLocaleString()}</div>` : ''}
          </div>

          <div class="cms-integration-actions">
            <button type="button" class="cms-btn cms-btn-secondary" id="cms-verify-firebase-btn">
              <span>⚡</span> <span>Verify Firestore Connection</span>
            </button>
          </div>
        </div>
      </div>

      <!-- Save Credentials Footer -->
      <div class="cms-integrations-save-footer">
        <button type="button" class="cms-btn cms-btn-primary" id="cms-save-integrations-btn" style="min-width: 220px;">
          <span>💾</span> <span>Save API Credentials</span>
        </button>
        <span style="font-size: 0.8125rem; color: var(--text-muted);">
          Credentials are stored securely in backend storage.
        </span>
      </div>
    `;
  }

  function setupIntegrationsEvents(container) {
    // 1. Password reveal buttons
    container.querySelectorAll('.cms-eye-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-target');
        const input = document.getElementById(targetId);
        if (!input) return;
        const isPassword = input.type === 'password';
        input.type = isPassword ? 'text' : 'password';
        const iconSpan = btn.querySelector('.eye-icon');
        if (iconSpan) iconSpan.textContent = isPassword ? '🙈' : '👁️';
      });
    });

    // 2. Accordions in integrations view
    container.querySelectorAll('.cms-accordion-header').forEach(h => {
      h.addEventListener('click', () => {
        h.parentElement.classList.toggle('active');
      });
    });

    // 3. Verify GitHub (Git API) Button
    const verifyGithubBtn = document.getElementById('cms-verify-github-btn');
    if (verifyGithubBtn) {
      verifyGithubBtn.addEventListener('click', async () => {
        const usernameInput = document.getElementById('cms-github-username');
        const tokenInput = document.getElementById('cms-github-token');
        const username = (usernameInput ? usernameInput.value : '').trim() || 'yaminii-sahu';
        const token = (tokenInput ? tokenInput.value : '').trim();
        const badgeContainer = document.getElementById('cms-github-status-badge');
        const feedbackBox = document.getElementById('cms-github-feedback');

        verifyGithubBtn.disabled = true;
        verifyGithubBtn.innerHTML = '<span class="badge-spinner"></span> <span>Testing Git API &amp; limits...</span>';
        if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('loading');

        try {
          const res = await apiFetch('/api/integrations/verify-github', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ username, token })
          });
          const data = await res.json();

          if (res.ok && data.success) {
            if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('verified', data.lastVerified);
            if (feedbackBox) {
              feedbackBox.className = 'cms-feedback-box success';
              feedbackBox.style.display = 'block';
              feedbackBox.innerHTML = `
                <div class="cms-feedback-content">
                  <span class="cms-feedback-icon">✅</span>
                  <div class="cms-feedback-text">${escapeHtml(data.message)}</div>
                </div>
                ${data.rateLimit ? `<div style="font-size:0.75rem; color:var(--text-muted); margin-top:4px;">Remaining: <strong>${data.rateLimit.remaining}</strong> / ${data.rateLimit.limit} req/hr (resets ${new Date(data.rateLimit.reset * 1000).toLocaleTimeString()})</div>` : ''}
                <div class="cms-feedback-time">Verified on: ${new Date(data.lastVerified || Date.now()).toLocaleString()}</div>
              `;
            }
            showToast('Git API verified successfully!', 'success');
          } else {
            if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('invalid');
            if (feedbackBox) {
              feedbackBox.className = 'cms-feedback-box error';
              feedbackBox.style.display = 'block';
              feedbackBox.innerHTML = `
                <div class="cms-feedback-content">
                  <span class="cms-feedback-icon">❌</span>
                  <div class="cms-feedback-text">${escapeHtml(data.error || 'GitHub verification failed')}</div>
                </div>
              `;
            }
            showToast(data.error || 'GitHub API verification failed.', 'error');
          }
        } catch (err) {
          if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('invalid');
          if (feedbackBox) {
            feedbackBox.className = 'cms-feedback-box error';
            feedbackBox.style.display = 'block';
            feedbackBox.innerHTML = `
              <div class="cms-feedback-content">
                <span class="cms-feedback-icon">❌</span>
                <div class="cms-feedback-text">Network error verifying GitHub: ${escapeHtml(err.message)}</div>
              </div>
            `;
          }
          showToast('Network error connecting to GitHub verification.', 'error');
        } finally {
          verifyGithubBtn.disabled = false;
          verifyGithubBtn.innerHTML = '<span>⚡</span> <span>Verify Git API Connection &amp; Check Rate Limits</span>';
        }
      });
    }

    // 4. Verify Vercel KV Button
    const verifyKvBtn = document.getElementById('cms-verify-kv-btn');
    if (verifyKvBtn) {
      verifyKvBtn.addEventListener('click', async () => {
        const urlInput = document.getElementById('cms-kv-url');
        const tokenInput = document.getElementById('cms-kv-token');
        const url = (urlInput ? urlInput.value : '').trim();
        const token = (tokenInput ? tokenInput.value : '').trim();
        const badgeContainer = document.getElementById('cms-kv-status-badge');
        const feedbackBox = document.getElementById('cms-kv-feedback');

        if (!url || !token) {
          showToast('Please enter both KV REST API URL and Token.', 'error');
          if (!url && urlInput) urlInput.focus();
          else if (tokenInput) tokenInput.focus();
          return;
        }

        verifyKvBtn.disabled = true;
        verifyKvBtn.innerHTML = '<span class="badge-spinner"></span> <span>Pinging KV Redis...</span>';
        if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('loading');

        try {
          const res = await apiFetch('/api/integrations/verify-kv', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url, token })
          });
          const data = await res.json();

          if (res.ok && data.success) {
            if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('verified', data.lastVerified);
            if (feedbackBox) {
              feedbackBox.className = 'cms-feedback-box success';
              feedbackBox.style.display = 'block';
              feedbackBox.innerHTML = `
                <div class="cms-feedback-content">
                  <span class="cms-feedback-icon">✅</span>
                  <div class="cms-feedback-text">${escapeHtml(data.message)}</div>
                </div>
                <div class="cms-feedback-time">Verified on: ${new Date(data.lastVerified || Date.now()).toLocaleString()}</div>
              `;
            }
            showToast('Vercel KV connection verified successfully!', 'success');
          } else {
            if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('invalid');
            if (feedbackBox) {
              feedbackBox.className = 'cms-feedback-box error';
              feedbackBox.style.display = 'block';
              feedbackBox.innerHTML = `
                <div class="cms-feedback-content">
                  <span class="cms-feedback-icon">❌</span>
                  <div class="cms-feedback-text">${escapeHtml(data.error || 'KV ping failed')}</div>
                </div>
              `;
            }
            showToast(data.error || 'Vercel KV ping failed.', 'error');
          }
        } catch (err) {
          if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('invalid');
          if (feedbackBox) {
            feedbackBox.className = 'cms-feedback-box error';
            feedbackBox.style.display = 'block';
            feedbackBox.innerHTML = `
              <div class="cms-feedback-content">
                <span class="cms-feedback-icon">❌</span>
                <div class="cms-feedback-text">Network error verifying KV: ${escapeHtml(err.message)}</div>
              </div>
            `;
          }
          showToast('Network error verifying KV storage.', 'error');
        } finally {
          verifyKvBtn.disabled = false;
          verifyKvBtn.innerHTML = '<span>⚡</span> <span>Ping Vercel KV Database</span>';
        }
      });
    }

    // 5. Verify Vercel Blob Button
    const verifyBlobBtn = document.getElementById('cms-verify-blob-btn');
    if (verifyBlobBtn) {
      verifyBlobBtn.addEventListener('click', async () => {
        const tokenInput = document.getElementById('cms-blob-token');
        const readWriteToken = (tokenInput ? tokenInput.value : '').trim();
        const badgeContainer = document.getElementById('cms-blob-status-badge');
        const feedbackBox = document.getElementById('cms-blob-feedback');

        if (!readWriteToken) {
          showToast('Please enter a Blob Read-Write Token.', 'error');
          if (tokenInput) tokenInput.focus();
          return;
        }

        verifyBlobBtn.disabled = true;
        verifyBlobBtn.innerHTML = '<span class="badge-spinner"></span> <span>Validating Blob token...</span>';
        if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('loading');

        try {
          const res = await apiFetch('/api/integrations/verify-blob', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ readWriteToken })
          });
          const data = await res.json();

          if (res.ok && data.success) {
            if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('verified', data.lastVerified);
            if (feedbackBox) {
              feedbackBox.className = 'cms-feedback-box success';
              feedbackBox.style.display = 'block';
              feedbackBox.innerHTML = `
                <div class="cms-feedback-content">
                  <span class="cms-feedback-icon">✅</span>
                  <div class="cms-feedback-text">${escapeHtml(data.message)}</div>
                </div>
                <div class="cms-feedback-time">Verified on: ${new Date(data.lastVerified || Date.now()).toLocaleString()}</div>
              `;
            }
            showToast('Blob token verified successfully!', 'success');
          } else {
            if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('invalid');
            if (feedbackBox) {
              feedbackBox.className = 'cms-feedback-box error';
              feedbackBox.style.display = 'block';
              feedbackBox.innerHTML = `
                <div class="cms-feedback-content">
                  <span class="cms-feedback-icon">❌</span>
                  <div class="cms-feedback-text">${escapeHtml(data.error || 'Blob verification failed')}</div>
                </div>
              `;
            }
            showToast(data.error || 'Blob token verification failed.', 'error');
          }
        } catch (err) {
          if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('invalid');
          if (feedbackBox) {
            feedbackBox.className = 'cms-feedback-box error';
            feedbackBox.style.display = 'block';
            feedbackBox.innerHTML = `
              <div class="cms-feedback-content">
                <span class="cms-feedback-icon">❌</span>
                <div class="cms-feedback-text">Network error verifying Blob: ${escapeHtml(err.message)}</div>
              </div>
            `;
          }
          showToast('Network error verifying Blob token.', 'error');
        } finally {
          verifyBlobBtn.disabled = false;
          verifyBlobBtn.innerHTML = '<span>⚡</span> <span>Validate Blob Token Format</span>';
        }
      });
    }

    // 6. Verify SMTP Email Button
    const verifySmtpBtn = document.getElementById('cms-verify-smtp-btn');
    if (verifySmtpBtn) {
      verifySmtpBtn.addEventListener('click', async () => {
        const host = document.getElementById('cms-smtp-host')?.value.trim() || 'smtp.gmail.com';
        const port = document.getElementById('cms-smtp-port')?.value.trim() || '587';
        const user = document.getElementById('cms-smtp-user')?.value.trim() || '';
        const pass = document.getElementById('cms-smtp-pass')?.value.trim() || '';
        const receiverEmail = document.getElementById('cms-smtp-receiver')?.value.trim() || '';
        const badgeContainer = document.getElementById('cms-smtp-status-badge');
        const feedbackBox = document.getElementById('cms-smtp-feedback');

        if (!user || !pass) {
          showToast('Please enter both SMTP user/email and password.', 'error');
          if (!user) document.getElementById('cms-smtp-user')?.focus();
          else document.getElementById('cms-smtp-pass')?.focus();
          return;
        }

        verifySmtpBtn.disabled = true;
        verifySmtpBtn.innerHTML = '<span class="badge-spinner"></span> <span>Testing SMTP handshake...</span>';
        if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('loading');

        try {
          const res = await apiFetch('/api/integrations/verify-smtp', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ host, port, user, pass, receiverEmail })
          });
          const data = await res.json();

          if (res.ok && data.success) {
            if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('verified', data.lastVerified);
            if (feedbackBox) {
              feedbackBox.className = 'cms-feedback-box success';
              feedbackBox.style.display = 'block';
              feedbackBox.innerHTML = `
                <div class="cms-feedback-content">
                  <span class="cms-feedback-icon">✅</span>
                  <div class="cms-feedback-text">${escapeHtml(data.message)}</div>
                </div>
                <div class="cms-feedback-time">Verified on: ${new Date(data.lastVerified || Date.now()).toLocaleString()}</div>
              `;
            }
            showToast('SMTP credentials verified successfully!', 'success');
          } else {
            if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('invalid');
            if (feedbackBox) {
              feedbackBox.className = 'cms-feedback-box error';
              feedbackBox.style.display = 'block';
              feedbackBox.innerHTML = `
                <div class="cms-feedback-content">
                  <span class="cms-feedback-icon">❌</span>
                  <div class="cms-feedback-text">${escapeHtml(data.error || 'SMTP verification failed')}</div>
                </div>
              `;
            }
            showToast(data.error || 'SMTP verification failed.', 'error');
          }
        } catch (err) {
          if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('invalid');
          if (feedbackBox) {
            feedbackBox.className = 'cms-feedback-box error';
            feedbackBox.style.display = 'block';
            feedbackBox.innerHTML = `
              <div class="cms-feedback-content">
                <span class="cms-feedback-icon">❌</span>
                <div class="cms-feedback-text">Network error verifying SMTP: ${escapeHtml(err.message)}</div>
              </div>
            `;
          }
          showToast('Network error connecting to verification service.', 'error');
        } finally {
          verifySmtpBtn.disabled = false;
          verifySmtpBtn.innerHTML = '<span>⚡</span> <span>Test SMTP Handshake &amp; Auth</span>';
        }
      });
    }

    // 7. Verify ImgBB Button
    const verifyImgbbBtn = document.getElementById('cms-verify-imgbb-btn');
    if (verifyImgbbBtn) {
      verifyImgbbBtn.addEventListener('click', async () => {
        const keyInput = document.getElementById('cms-imgbb-key');
        const apiKey = (keyInput ? keyInput.value : '').trim();
        const badgeContainer = document.getElementById('cms-imgbb-status-badge');
        const feedbackBox = document.getElementById('cms-imgbb-feedback');

        if (!apiKey) {
          showToast('Please enter an ImgBB API key to verify.', 'error');
          if (keyInput) keyInput.focus();
          return;
        }

        verifyImgbbBtn.disabled = true;
        verifyImgbbBtn.innerHTML = '<span class="badge-spinner"></span> <span>Verifying with ImgBB...</span>';
        if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('loading');

        try {
          const res = await apiFetch('/api/integrations/verify-imgbb', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ apiKey })
          });
          const data = await res.json();

          if (res.ok && data.success) {
            if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('verified', data.lastVerified);
            if (feedbackBox) {
              feedbackBox.className = 'cms-feedback-box success';
              feedbackBox.style.display = 'block';
              feedbackBox.innerHTML = `
                <div class="cms-feedback-content">
                  <span class="cms-feedback-icon">✅</span>
                  <div class="cms-feedback-text">${escapeHtml(data.message)}</div>
                </div>
                <div class="cms-feedback-time">Verified on: ${new Date(data.lastVerified || Date.now()).toLocaleString()}</div>
              `;
            }
            showToast('ImgBB API Key verified successfully!', 'success');
          } else {
            if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('invalid');
            if (feedbackBox) {
              feedbackBox.className = 'cms-feedback-box error';
              feedbackBox.style.display = 'block';
              feedbackBox.innerHTML = `
                <div class="cms-feedback-content">
                  <span class="cms-feedback-icon">❌</span>
                  <div class="cms-feedback-text">${escapeHtml(data.error || 'ImgBB verification failed')}</div>
                </div>
              `;
            }
            showToast(data.error || 'ImgBB API key verification failed.', 'error');
          }
        } catch (err) {
          if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('invalid');
          if (feedbackBox) {
            feedbackBox.className = 'cms-feedback-box error';
            feedbackBox.style.display = 'block';
            feedbackBox.innerHTML = `
              <div class="cms-feedback-content">
                <span class="cms-feedback-icon">❌</span>
                <div class="cms-feedback-text">Network error verifying ImgBB key: ${escapeHtml(err.message)}</div>
              </div>
            `;
          }
          showToast('Network error connecting to verification service.', 'error');
        } finally {
          verifyImgbbBtn.disabled = false;
          verifyImgbbBtn.innerHTML = '<span>⚡</span> <span>Verify ImgBB Key</span>';
        }
      });
    }

    // 4. Verify Firebase Button
    const verifyFirebaseBtn = document.getElementById('cms-verify-firebase-btn');
    if (verifyFirebaseBtn) {
      verifyFirebaseBtn.addEventListener('click', async () => {
        const projectIdInput = document.getElementById('cms-firebase-project-id');
        const apiKeyInput = document.getElementById('cms-firebase-api-key');
        const authDomainInput = document.getElementById('cms-firebase-auth-domain');
        const databaseIdInput = document.getElementById('cms-firebase-database-id');
        const saInput = document.getElementById('cms-firebase-sa-json');

        const projectId = (projectIdInput ? projectIdInput.value : '').trim();
        const apiKey = (apiKeyInput ? apiKeyInput.value : '').trim();
        const authDomain = (authDomainInput ? authDomainInput.value : '').trim();
        const databaseId = (databaseIdInput ? databaseIdInput.value : '').trim() || '(default)';
        const storageBucket = document.getElementById('cms-firebase-storage-bucket')?.value.trim() || '';
        const appId = document.getElementById('cms-firebase-app-id')?.value.trim() || '';
        const messagingSenderId = document.getElementById('cms-firebase-sender-id')?.value.trim() || '';
        const measurementId = document.getElementById('cms-firebase-measurement-id')?.value.trim() || '';
        const serviceAccountJson = (saInput ? saInput.value : '').trim();

        const badgeContainer = document.getElementById('cms-firebase-status-badge');
        const feedbackBox = document.getElementById('cms-firebase-feedback');

        if (!projectId && !serviceAccountJson) {
          showToast('Please enter a Firebase Project ID or Service Account JSON.', 'error');
          if (projectIdInput) projectIdInput.focus();
          return;
        }

        verifyFirebaseBtn.disabled = true;
        verifyFirebaseBtn.innerHTML = '<span class="badge-spinner"></span> <span>Connecting to Firestore...</span>';
        if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('loading');

        try {
          const res = await apiFetch('/api/integrations/verify-firebase', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              projectId,
              apiKey,
              authDomain,
              storageBucket,
              messagingSenderId,
              appId,
              measurementId,
              databaseId,
              serviceAccountJson
            })
          });
          const data = await res.json();

          if (res.ok && data.success) {
            if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('verified', data.lastVerified);
            if (feedbackBox) {
              feedbackBox.className = 'cms-feedback-box success';
              feedbackBox.style.display = 'block';
              feedbackBox.innerHTML = `
                <div class="cms-feedback-content">
                  <span class="cms-feedback-icon">✅</span>
                  <div class="cms-feedback-text">${escapeHtml(data.message)}</div>
                </div>
                <div class="cms-feedback-time">Verified on: ${new Date(data.lastVerified || Date.now()).toLocaleString()}</div>
              `;
            }
            showToast('Firebase credentials verified successfully!', 'success');
          } else {
            if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('invalid');
            if (feedbackBox) {
              feedbackBox.className = 'cms-feedback-box error';
              feedbackBox.style.display = 'block';
              feedbackBox.innerHTML = `
                <div class="cms-feedback-content">
                  <span class="cms-feedback-icon">❌</span>
                  <div class="cms-feedback-text">${escapeHtml(data.error || 'Firebase verification failed')}</div>
                </div>
              `;
            }
            showToast(data.error || 'Firebase verification failed.', 'error');
          }
        } catch (err) {
          if (badgeContainer) badgeContainer.innerHTML = getStatusBadgeHtml('invalid');
          if (feedbackBox) {
            feedbackBox.className = 'cms-feedback-box error';
            feedbackBox.style.display = 'block';
            feedbackBox.innerHTML = `
              <div class="cms-feedback-content">
                <span class="cms-feedback-icon">❌</span>
                <div class="cms-feedback-text">Network error verifying Firebase: ${escapeHtml(err.message)}</div>
              </div>
            `;
          }
          showToast('Network error connecting to verification service.', 'error');
        } finally {
          verifyFirebaseBtn.disabled = false;
          verifyFirebaseBtn.innerHTML = '<span>⚡</span> <span>Verify Firestore Connection</span>';
        }
      });
    }

    // 9. Save Integrations Button
    const saveBtn = document.getElementById('cms-save-integrations-btn');
    if (saveBtn) {
      saveBtn.addEventListener('click', async () => {
        const githubUsername = document.getElementById('cms-github-username')?.value.trim() || 'yaminii-sahu';
        const githubToken = document.getElementById('cms-github-token')?.value.trim() || '';

        const kvUrl = document.getElementById('cms-kv-url')?.value.trim() || '';
        const kvToken = document.getElementById('cms-kv-token')?.value.trim() || '';

        const blobToken = document.getElementById('cms-blob-token')?.value.trim() || '';

        const smtpHost = document.getElementById('cms-smtp-host')?.value.trim() || 'smtp.gmail.com';
        const smtpPort = document.getElementById('cms-smtp-port')?.value.trim() || '587';
        const smtpUser = document.getElementById('cms-smtp-user')?.value.trim() || '';
        const smtpPass = document.getElementById('cms-smtp-pass')?.value.trim() || '';
        const smtpReceiver = document.getElementById('cms-smtp-receiver')?.value.trim() || '';

        const imgbbKey = document.getElementById('cms-imgbb-key')?.value.trim() || '';

        const projectId = document.getElementById('cms-firebase-project-id')?.value.trim() || '';
        const apiKey = document.getElementById('cms-firebase-api-key')?.value.trim() || '';
        const authDomain = document.getElementById('cms-firebase-auth-domain')?.value.trim() || '';
        const databaseId = document.getElementById('cms-firebase-database-id')?.value.trim() || '(default)';
        const storageBucket = document.getElementById('cms-firebase-storage-bucket')?.value.trim() || '';
        const appId = document.getElementById('cms-firebase-app-id')?.value.trim() || '';
        const messagingSenderId = document.getElementById('cms-firebase-sender-id')?.value.trim() || '';
        const measurementId = document.getElementById('cms-firebase-measurement-id')?.value.trim() || '';
        const saJson = document.getElementById('cms-firebase-sa-json')?.value.trim() || '';

        saveBtn.disabled = true;
        saveBtn.innerHTML = '<span class="badge-spinner"></span> <span>Saving credentials...</span>';

        try {
          const res = await apiFetch('/api/integrations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              github: {
                username: githubUsername,
                token: githubToken
              },
              vercelKv: {
                url: kvUrl,
                token: kvToken
              },
              vercelBlob: {
                readWriteToken: blobToken
              },
              smtp: {
                host: smtpHost,
                port: smtpPort,
                user: smtpUser,
                pass: smtpPass,
                receiverEmail: smtpReceiver
              },
              imgbb: {
                apiKey: imgbbKey
              },
              firebase: {
                projectId,
                apiKey,
                authDomain,
                storageBucket,
                messagingSenderId,
                appId,
                measurementId,
                databaseId,
                serviceAccountJson: saJson
              }
            })
          });
          const data = await res.json();
          if (res.ok && data.success) {
            showToast('Cloud credentials saved securely!', 'success');
          } else {
            showToast(data.error || 'Failed to save credentials.', 'error');
          }
        } catch (err) {
          showToast('Network error saving credentials.', 'error');
        } finally {
          saveBtn.disabled = false;
          saveBtn.innerHTML = '<span>💾</span> <span>Save API Credentials</span>';
        }
      });
    }
  }

  /**
   * ==========================================================================
   * CONTROL LOGIC & EVENT ATTACHMENT
   * ==========================================================================
   */

  function setupAccordionToggles() {
    const headers = document.querySelectorAll('.cms-accordion-header');
    headers.forEach(h => {
      h.addEventListener('click', () => {
        const acc = h.parentElement;
        acc.classList.toggle('active');
      });
    });
  }

  /**
   * Robust Upload Helper with Client Validation & Credentials
   */
  async function uploadFile(file, type = 'image') {
    if (!file) return null;

    const maxSizeBytes = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSizeBytes) {
      showToast('File exceeds 10MB size limit', 'error');
      return null;
    }

    const ext = file.name.split('.').pop().toLowerCase();
    const allowedImageExts = ['jpg', 'jpeg', 'png', 'webp', 'svg', 'gif'];
    const allowedPdfExts = ['pdf'];

    if (type === 'image' && !allowedImageExts.includes(ext)) {
      showToast('Allowed image formats: JPG, PNG, WEBP, SVG, GIF', 'error');
      return null;
    }

    if (type === 'pdf' && !allowedPdfExts.includes(ext)) {
      showToast('Allowed document format: PDF only', 'error');
      return null;
    }

    const formData = new FormData();
    formData.append('file', file);

    try {
      showToast(`Uploading ${file.name}...`, 'info');
      const res = await apiFetch('/api/upload', {
        method: 'POST',
        body: formData
      });

      const data = await res.json();
      if (res.ok && data.success && data.fileUrl) {
        showToast('Upload successful!', 'success');
        return data;
      } else {
        showToast(data.error || 'Server rejected file upload', 'error');
        return null;
      }
    } catch (err) {
      console.error('Upload error:', err);
      showToast('Network error during file upload', 'error');
      return null;
    }
  }

  /**
   * File Upload Handlers (Hero Photo & CV PDF)
   */
  function setupFileUploads() {
    // 1. Dark Mode Avatar Photo Upload
    const avatarBtn = document.getElementById('cms-avatar-upload-btn');
    const avatarInput = document.getElementById('cms-avatar-file');
    const avatarPreview = document.getElementById('cms-avatar-preview');
    const avatarUrlInput = document.getElementById('cms-avatar-url');

    if (avatarBtn && avatarInput) {
      avatarBtn.addEventListener('click', () => {
        avatarInput.value = '';
        avatarInput.click();
      });

      avatarInput.addEventListener('change', async () => {
        if (!avatarInput.files || !avatarInput.files[0]) return;
        const file = avatarInput.files[0];
        const res = await uploadFile(file, 'image');
        if (res && res.fileUrl) {
          cmsDraft.profile.avatarUrlDark = res.fileUrl;
          cmsDraft.profile.avatarUrl = res.fileUrl;
          if (avatarPreview) avatarPreview.src = res.fileUrl;
          if (avatarUrlInput) avatarUrlInput.value = res.fileUrl;
          if (window.updateThemeAvatars) window.updateThemeAvatars();
        }
      });
    }

    if (avatarUrlInput) {
      avatarUrlInput.addEventListener('input', (e) => {
        const val = e.target.value.trim();
        cmsDraft.profile.avatarUrlDark = val;
        cmsDraft.profile.avatarUrl = val;
        if (avatarPreview) avatarPreview.src = val;
        if (window.updateThemeAvatars) window.updateThemeAvatars();
      });
    }

    // 1b. Light Mode Avatar Photo Upload (Coloured)
    const avatarLightBtn = document.getElementById('cms-avatar-light-upload-btn');
    const avatarLightInput = document.getElementById('cms-avatar-light-file');
    const avatarLightPreview = document.getElementById('cms-avatar-light-preview');
    const avatarLightUrlInput = document.getElementById('cms-avatar-light-url');

    if (avatarLightBtn && avatarLightInput) {
      avatarLightBtn.addEventListener('click', () => {
        avatarLightInput.value = '';
        avatarLightInput.click();
      });

      avatarLightInput.addEventListener('change', async () => {
        if (!avatarLightInput.files || !avatarLightInput.files[0]) return;
        const file = avatarLightInput.files[0];
        const res = await uploadFile(file, 'image');
        if (res && res.fileUrl) {
          cmsDraft.profile.avatarUrlLight = res.fileUrl;
          if (avatarLightPreview) avatarLightPreview.src = res.fileUrl;
          if (avatarLightUrlInput) avatarLightUrlInput.value = res.fileUrl;
          if (window.updateThemeAvatars) window.updateThemeAvatars();
        }
      });
    }

    if (avatarLightUrlInput) {
      avatarLightUrlInput.addEventListener('input', (e) => {
        const val = e.target.value.trim();
        cmsDraft.profile.avatarUrlLight = val;
        if (avatarLightPreview) avatarLightPreview.src = val;
        if (window.updateThemeAvatars) window.updateThemeAvatars();
      });
    }

    // 2. Direct Resume & CV URL Configuration (No file storage required)
    // Resume Controls
    const resumeUrlInput = document.getElementById('cms-resume-url');
    const testResumeBtn = document.getElementById('cms-test-resume-btn');
    const resumeLabelInput = document.getElementById('cms-resume-btn-label');

    if (resumeUrlInput) {
      resumeUrlInput.addEventListener('input', (e) => {
        const val = e.target.value.trim();
        if (!cmsDraft.siteSettings) cmsDraft.siteSettings = {};
        if (!cmsDraft.profile) cmsDraft.profile = {};

        cmsDraft.siteSettings.resumeUrl = val;
        cmsDraft.profile.resumeUrl = val;

        updateLiveHeroResumeButton(val, cmsDraft.profile?.resumeButtonText);
        syncPreviewIframeContent();
      });
    }

    function handlePreviewResumeClick(e) {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      const resumeInput = document.getElementById('cms-resume-url');
      const url = (resumeInput ? resumeInput.value : (cmsDraft?.siteSettings?.resumeUrl || cmsDraft?.profile?.resumeUrl || '')).trim();
      if (url && url !== '#') {
        const openViewer = window.openDocumentViewer || (typeof window.top !== 'undefined' ? window.top.openDocumentViewer : null);
        if (typeof openViewer === 'function') {
          openViewer({
            title: (cmsDraft?.profile && cmsDraft?.profile.name) ? `${cmsDraft.profile.name} — Resume` : 'Resume Preview',
            subtitle: 'Official Resume Document',
            icon: '📄',
            url: url,
            downloadName: (cmsDraft?.siteSettings && cmsDraft?.siteSettings.resumeFileName) || 'Yamini_Sahu_Resume.pdf'
          });
        } else {
          window.open(url, '_blank');
        }
      } else {
        showToast('Please enter a Resume URL first to preview.', 'error');
      }
    }

    function handlePreviewCvClick(e) {
      if (e) {
        e.preventDefault();
        e.stopPropagation();
      }
      const cvInput = document.getElementById('cms-cv-url');
      const url = (cvInput ? cvInput.value : (cmsDraft?.siteSettings?.cvUrl || cmsDraft?.profile?.cvUrl || '')).trim();
      if (url && url !== '#') {
        const openViewer = window.openDocumentViewer || (typeof window.top !== 'undefined' ? window.top.openDocumentViewer : null);
        if (typeof openViewer === 'function') {
          openViewer({
            title: (cmsDraft?.profile && cmsDraft?.profile.name) ? `${cmsDraft.profile.name} — Curriculum Vitae` : 'Curriculum Vitae (CV) Preview',
            subtitle: 'Comprehensive CV Document',
            icon: '📑',
            url: url,
            downloadName: (cmsDraft?.siteSettings && cmsDraft?.siteSettings.cvFileName) || 'Yamini_Sahu_CV.pdf'
          });
        } else {
          window.open(url, '_blank');
        }
      } else {
        showToast('Please enter a CV URL first to preview.', 'error');
      }
    }

    if (testResumeBtn) {
      testResumeBtn.onclick = handlePreviewResumeClick;
    }

    if (resumeLabelInput) {
      resumeLabelInput.addEventListener('input', (e) => {
        const val = e.target.value.trim() || 'Download Resume';
        if (!cmsDraft.profile) cmsDraft.profile = {};
        cmsDraft.profile.resumeButtonText = val;
        const currentUrl = cmsDraft.siteSettings?.resumeUrl || cmsDraft.profile?.resumeUrl || '';
        updateLiveHeroResumeButton(currentUrl, val);
        syncPreviewIframeContent();
      });
    }

    // CV Controls
    const cvUrlInput = document.getElementById('cms-cv-url');
    const testCvBtn = document.getElementById('cms-test-cv-btn');
    const cvLabelInput = document.getElementById('cms-cv-btn-label');

    if (cvUrlInput) {
      cvUrlInput.addEventListener('input', (e) => {
        const val = e.target.value.trim();
        if (!cmsDraft.siteSettings) cmsDraft.siteSettings = {};
        if (!cmsDraft.profile) cmsDraft.profile = {};

        cmsDraft.siteSettings.cvUrl = val;
        cmsDraft.profile.cvUrl = val;

        updateLiveHeroCvButton(val, cmsDraft.profile?.cvButtonText);
        syncPreviewIframeContent();
      });
    }

    if (testCvBtn) {
      testCvBtn.onclick = handlePreviewCvClick;
    }

    if (cvLabelInput) {
      cvLabelInput.addEventListener('input', (e) => {
        const val = e.target.value.trim() || 'Download CV';
        if (!cmsDraft.profile) cmsDraft.profile = {};
        cmsDraft.profile.cvButtonText = val;
        const currentUrl = cmsDraft.siteSettings?.cvUrl || cmsDraft.profile?.cvUrl || '';
        updateLiveHeroCvButton(currentUrl, val);
        syncPreviewIframeContent();
      });
    }

    // Availability Toggle
    const availToggle = document.getElementById('cms-available-toggle');
    if (availToggle) {
      availToggle.addEventListener('change', (e) => {
        cmsDraft.profile.availableForHire = e.target.checked;
        const heroBadge = document.querySelector('.hero-availability');
        if (heroBadge) heroBadge.style.display = e.target.checked ? 'inline-flex' : 'none';
      });
    }
  }

  // Delegated event listener for CMS Preview buttons (ensures clicks work anytime, anywhere in CMS)
  document.addEventListener('click', (e) => {
    const resumeBtn = e.target.closest('#cms-test-resume-btn');
    if (resumeBtn) {
      e.preventDefault();
      e.stopPropagation();
      const resumeInput = document.getElementById('cms-resume-url');
      const url = (resumeInput ? resumeInput.value : (cmsDraft?.siteSettings?.resumeUrl || cmsDraft?.profile?.resumeUrl || '')).trim();
      if (url && url !== '#') {
        const openViewer = window.openDocumentViewer || (typeof window.top !== 'undefined' ? window.top.openDocumentViewer : null);
        if (typeof openViewer === 'function') {
          openViewer({
            title: (cmsDraft?.profile && cmsDraft?.profile.name) ? `${cmsDraft.profile.name} — Resume` : 'Resume Preview',
            subtitle: 'Official Resume Document',
            icon: '📄',
            url: url,
            downloadName: (cmsDraft?.siteSettings && cmsDraft?.siteSettings.resumeFileName) || 'Yamini_Sahu_Resume.pdf'
          });
        } else {
          window.open(url, '_blank');
        }
      } else {
        showToast('Please enter a Resume URL first to preview.', 'error');
      }
      return;
    }

    const cvBtn = e.target.closest('#cms-test-cv-btn');
    if (cvBtn) {
      e.preventDefault();
      e.stopPropagation();
      const cvInput = document.getElementById('cms-cv-url');
      const url = (cvInput ? cvInput.value : (cmsDraft?.siteSettings?.cvUrl || cmsDraft?.profile?.cvUrl || '')).trim();
      if (url && url !== '#') {
        const openViewer = window.openDocumentViewer || (typeof window.top !== 'undefined' ? window.top.openDocumentViewer : null);
        if (typeof openViewer === 'function') {
          openViewer({
            title: (cmsDraft?.profile && cmsDraft?.profile.name) ? `${cmsDraft.profile.name} — Curriculum Vitae` : 'Curriculum Vitae (CV) Preview',
            subtitle: 'Comprehensive CV Document',
            icon: '📑',
            url: url,
            downloadName: (cmsDraft?.siteSettings && cmsDraft?.siteSettings.cvFileName) || 'Yamini_Sahu_CV.pdf'
          });
        } else {
          window.open(url, '_blank');
        }
      } else {
        showToast('Please enter a CV URL first to preview.', 'error');
      }
      return;
    }

    const pwdToggleBtn = e.target.closest('#cms-password-toggle-btn, .cms-password-toggle-btn');
    if (pwdToggleBtn) {
      e.preventDefault();
      e.stopPropagation();
      const wrapper = pwdToggleBtn.closest('.cms-password-wrapper') || pwdToggleBtn.parentElement;
      const pwdInput = wrapper ? wrapper.querySelector('input') : document.getElementById('cms-password');
      if (!pwdInput) return;
      const isPassword = pwdInput.type === 'password';
      pwdInput.type = isPassword ? 'text' : 'password';

      const showIcon = pwdToggleBtn.querySelector('.eye-show');
      const hideIcon = pwdToggleBtn.querySelector('.eye-hide');
      if (showIcon) showIcon.style.display = isPassword ? 'none' : 'block';
      if (hideIcon) hideIcon.style.display = isPassword ? 'block' : 'none';
      pwdToggleBtn.setAttribute('aria-label', isPassword ? 'Hide password' : 'Show password');
      pwdToggleBtn.setAttribute('title', isPassword ? 'Hide password' : 'Show password');
      pwdInput.focus();
      return;
    }
  });

  /**
   * Monogram Logo Controls (Pure HTML/CSS text & style suite)
   */
  function setupMonogramLogoControls() {
    const textInput = document.getElementById('cms-logo-text-input');
    const fontSelect = document.getElementById('cms-logo-font-select');
    const sizeSlider = document.getElementById('cms-logo-size-slider');
    const sizeBadge = document.getElementById('cms-logo-size-badge');
    const fontsizeSlider = document.getElementById('cms-logo-fontsize-slider');
    const fontsizeBadge = document.getElementById('cms-logo-fontsize-badge');
    const weightSelect = document.getElementById('cms-logo-weight-select');
    const spacingSlider = document.getElementById('cms-logo-spacing-slider');
    const spacingBadge = document.getElementById('cms-logo-spacing-badge');
    const radiusSlider = document.getElementById('cms-logo-radius-slider');
    const radiusBadge = document.getElementById('cms-logo-radius-badge');
    const colorInput = document.getElementById('cms-logo-color-input');
    const bgInput = document.getElementById('cms-logo-bg-input');
    const borderInput = document.getElementById('cms-logo-border-input');

    const previewBadge = document.getElementById('cms-monogram-preview-badge');
    const previewText = document.getElementById('cms-monogram-preview-text');

    function syncLogo() {
      const logo = cmsDraft.siteSettings?.logo || {};

      // Update preview card
      if (previewText) previewText.textContent = logo.text || 'YS';
      if (previewBadge) {
        previewBadge.style.fontFamily = logo.fontFamily || "'Poppins', sans-serif";
        previewBadge.style.fontWeight = logo.fontWeight || '700';
        previewBadge.style.letterSpacing = `${logo.letterSpacing ?? 1}px`;
        previewBadge.style.borderRadius = `${logo.borderRadius ?? 50}%`;
        if (logo.color) previewBadge.style.color = logo.color;
        else previewBadge.style.removeProperty('color');
        if (logo.bgColor) previewBadge.style.background = logo.bgColor;
        else previewBadge.style.removeProperty('background');
        if (logo.borderColor) previewBadge.style.borderColor = logo.borderColor;
        else previewBadge.style.removeProperty('border-color');
      }

      // Update live DOM logos (Navbar, Footer, Drawer)
      const allLogoTexts = document.querySelectorAll('.site-logo-text');
      allLogoTexts.forEach(el => { el.textContent = logo.text || 'YS'; });

      // Apply CSS properties and update SVG favicon
      if (window.Components && window.Components.applyLogoStyles) {
        window.Components.applyLogoStyles(logo);
      }

      syncPreviewIframeContent();
    }

    if (textInput) {
      textInput.addEventListener('input', (e) => {
        if (!cmsDraft.siteSettings.logo) cmsDraft.siteSettings.logo = {};
        cmsDraft.siteSettings.logo.text = e.target.value.trim().toUpperCase() || 'YS';
        syncLogo();
      });
    }

    if (fontSelect) {
      fontSelect.addEventListener('change', (e) => {
        if (!cmsDraft.siteSettings.logo) cmsDraft.siteSettings.logo = {};
        cmsDraft.siteSettings.logo.fontFamily = e.target.value;
        syncLogo();
      });
    }

    if (sizeSlider) {
      const onSize = (e) => {
        const val = parseInt(e.target.value, 10) || 42;
        if (!cmsDraft.siteSettings.logo) cmsDraft.siteSettings.logo = {};
        cmsDraft.siteSettings.logo.size = val;
        if (sizeBadge) sizeBadge.textContent = `${val}px`;
        syncLogo();
      };
      sizeSlider.addEventListener('input', onSize);
      sizeSlider.addEventListener('change', onSize);
    }

    if (fontsizeSlider) {
      const onFontSize = (e) => {
        const val = parseInt(e.target.value, 10) || 17;
        if (!cmsDraft.siteSettings.logo) cmsDraft.siteSettings.logo = {};
        cmsDraft.siteSettings.logo.fontSize = val;
        if (fontsizeBadge) fontsizeBadge.textContent = `${val}px`;
        syncLogo();
      };
      fontsizeSlider.addEventListener('input', onFontSize);
      fontsizeSlider.addEventListener('change', onFontSize);
    }

    if (weightSelect) {
      weightSelect.addEventListener('change', (e) => {
        if (!cmsDraft.siteSettings.logo) cmsDraft.siteSettings.logo = {};
        cmsDraft.siteSettings.logo.fontWeight = e.target.value;
        syncLogo();
      });
    }

    if (spacingSlider) {
      const onSpacing = (e) => {
        const val = parseInt(e.target.value, 10);
        if (!cmsDraft.siteSettings.logo) cmsDraft.siteSettings.logo = {};
        cmsDraft.siteSettings.logo.letterSpacing = val;
        if (spacingBadge) spacingBadge.textContent = `${val}px`;
        syncLogo();
      };
      spacingSlider.addEventListener('input', onSpacing);
      spacingSlider.addEventListener('change', onSpacing);
    }

    if (radiusSlider) {
      const onRadius = (e) => {
        const val = parseInt(e.target.value, 10);
        if (!cmsDraft.siteSettings.logo) cmsDraft.siteSettings.logo = {};
        cmsDraft.siteSettings.logo.borderRadius = val;
        if (radiusBadge) radiusBadge.textContent = `${val}%`;
        syncLogo();
      };
      radiusSlider.addEventListener('input', onRadius);
      radiusSlider.addEventListener('change', onRadius);
    }

    if (colorInput) {
      colorInput.addEventListener('input', (e) => {
        if (!cmsDraft.siteSettings.logo) cmsDraft.siteSettings.logo = {};
        cmsDraft.siteSettings.logo.color = e.target.value.trim();
        syncLogo();
      });
    }

    if (bgInput) {
      bgInput.addEventListener('input', (e) => {
        if (!cmsDraft.siteSettings.logo) cmsDraft.siteSettings.logo = {};
        cmsDraft.siteSettings.logo.bgColor = e.target.value.trim();
        syncLogo();
      });
    }

    if (borderInput) {
      borderInput.addEventListener('input', (e) => {
        if (!cmsDraft.siteSettings.logo) cmsDraft.siteSettings.logo = {};
        cmsDraft.siteSettings.logo.borderColor = e.target.value.trim();
        syncLogo();
      });
    }
  }

  /**
   * Radiant Glow Cursor Controls with Presets and Live Preview
   */
  function setupCursorGlowControls() {
    const toggle = document.getElementById('cms-cursor-enabled-toggle');
    const presetBtns = document.querySelectorAll('[data-cursor-preset]');
    const presetStatus = document.getElementById('cms-cursor-preset-status');
    const sizeSlider = document.getElementById('cms-cursor-size-slider');
    const sizeBadge = document.getElementById('cms-cursor-size-badge');
    const opacitySlider = document.getElementById('cms-cursor-opacity-slider');
    const opacityBadge = document.getElementById('cms-cursor-opacity-badge');
    const blurSlider = document.getElementById('cms-cursor-blur-slider');
    const blurBadge = document.getElementById('cms-cursor-blur-badge');
    const picker = document.getElementById('cms-cursor-color-picker');
    const textInput = document.getElementById('cms-cursor-color-text');

    const presets = {
      OFF: { enabled: false, opacity: 0 },
      SUBTLE: { enabled: true, size: 200, opacity: 0.32, blur: 28 },
      MEDIUM: { enabled: true, size: 250, opacity: 0.45, blur: 35 },
      STRONG: { enabled: true, size: 300, opacity: 0.60, blur: 42 }
    };

    function highlightPresetBtn(activePreset) {
      if (presetStatus) {
        presetStatus.textContent = activePreset || 'CUSTOM';
      }
      presetBtns.forEach(btn => {
        if (btn.getAttribute('data-cursor-preset') === activePreset) {
          btn.classList.add('active');
        } else {
          btn.classList.remove('active');
        }
      });
    }

    function syncCursorLive(presetName) {
      if (!cmsDraft.theme) cmsDraft.theme = {};
      if (!cmsDraft.theme.cursorGlow) cmsDraft.theme.cursorGlow = {};

      const g = cmsDraft.theme.cursorGlow;
      g.enabled = toggle ? toggle.checked : true;
      g.size = sizeSlider ? parseInt(sizeSlider.value, 10) : 250;
      g.opacity = opacitySlider ? parseFloat(opacitySlider.value) : 0.45;
      g.blur = blurSlider ? parseInt(blurSlider.value, 10) : 35;
      g.color = textInput ? textInput.value.trim() : '#e7d5ef';
      if (presetName !== undefined) {
        g.preset = presetName;
      }

      // Backward-compatible fields
      cmsDraft.theme.cursorGlowColor = g.color;
      cmsDraft.theme.cursorGlowEnabled = g.enabled;

      // Update live cursor effect instantly on viewport
      if (window.CursorGlow && window.CursorGlow.updateSettings) {
        window.CursorGlow.updateSettings(g);
      } else if (window.CursorGlow && window.CursorGlow.updateColor) {
        window.CursorGlow.updateColor(g.color, g.enabled);
      }

      syncPreviewIframeContent();
    }

    if (toggle) {
      toggle.addEventListener('change', () => {
        if (!toggle.checked) {
          highlightPresetBtn('OFF');
          syncCursorLive('OFF');
        } else {
          highlightPresetBtn('MEDIUM');
          syncCursorLive('MEDIUM');
        }
      });
    }

    presetBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const pKey = btn.getAttribute('data-cursor-preset');
        const pData = presets[pKey];
        if (!pData) return;

        highlightPresetBtn(pKey);

        if (pKey === 'OFF') {
          if (toggle) toggle.checked = false;
        } else {
          if (toggle) toggle.checked = true;
          if (sizeSlider && pData.size) {
            sizeSlider.value = pData.size;
            if (sizeBadge) sizeBadge.textContent = `r: ${Math.round(pData.size / 2)}px (Ø ${pData.size}px)`;
          }
          if (opacitySlider && pData.opacity !== undefined) {
            opacitySlider.value = pData.opacity;
            if (opacityBadge) opacityBadge.textContent = pData.opacity.toString();
          }
          if (blurSlider && pData.blur) {
            blurSlider.value = pData.blur;
            if (blurBadge) blurBadge.textContent = `${pData.blur}px`;
          }
        }
        syncCursorLive(pKey);
      });
    });

    if (sizeSlider && sizeBadge) {
      sizeSlider.addEventListener('input', (e) => {
        const val = parseInt(e.target.value, 10) || 250;
        sizeBadge.textContent = `r: ${Math.round(val / 2)}px (Ø ${val}px)`;
        highlightPresetBtn('');
        syncCursorLive('CUSTOM');
      });
    }

    if (opacitySlider && opacityBadge) {
      opacitySlider.addEventListener('input', (e) => {
        opacityBadge.textContent = e.target.value;
        highlightPresetBtn('');
        syncCursorLive('CUSTOM');
      });
    }

    if (blurSlider && blurBadge) {
      blurSlider.addEventListener('input', (e) => {
        blurBadge.textContent = `${e.target.value}px`;
        highlightPresetBtn('');
        syncCursorLive('CUSTOM');
      });
    }

    if (picker && textInput) {
      picker.addEventListener('input', (e) => {
        textInput.value = e.target.value;
        syncCursorLive();
      });

      textInput.addEventListener('input', (e) => {
        if (/^#[0-9A-Fa-f]{6}$/.test(e.target.value)) {
          picker.value = e.target.value;
        }
        syncCursorLive();
      });
    }
  }

  /**
   * Theme configuration handlers
   */
  function setupThemeControls() {
    const defaultSelect = document.getElementById('cms-default-theme-select');
    const darkPicker = document.getElementById('cms-accent-dark-picker');
    const darkText = document.getElementById('cms-accent-dark-text');
    const lightPicker = document.getElementById('cms-accent-light-picker');
    const lightText = document.getElementById('cms-accent-light-text');
    const togglePreviewBtn = document.getElementById('cms-toggle-theme-preview-btn');

    if (defaultSelect) {
      defaultSelect.addEventListener('change', (e) => {
        if (!cmsDraft.theme) cmsDraft.theme = {};
        cmsDraft.theme.defaultTheme = e.target.value;
      });
    }

    function syncDarkAccent(color) {
      if (!cmsDraft.theme) cmsDraft.theme = {};
      cmsDraft.theme.accentColorDark = color;
      const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
      if (currentTheme === 'dark') {
        document.documentElement.style.setProperty('--accent', color);
      }
      syncPreviewIframeContent();
    }

    function syncLightAccent(color) {
      if (!cmsDraft.theme) cmsDraft.theme = {};
      cmsDraft.theme.accentColorLight = color;
      const currentTheme = document.documentElement.getAttribute('data-theme') || 'dark';
      if (currentTheme === 'light') {
        document.documentElement.style.setProperty('--accent', color);
      }
      syncPreviewIframeContent();
    }

    if (darkPicker && darkText) {
      darkPicker.addEventListener('input', (e) => {
        darkText.value = e.target.value;
        syncDarkAccent(e.target.value);
      });
      darkText.addEventListener('input', (e) => {
        darkPicker.value = e.target.value;
        syncDarkAccent(e.target.value);
      });
    }

    if (lightPicker && lightText) {
      lightPicker.addEventListener('input', (e) => {
        lightText.value = e.target.value;
        syncLightAccent(e.target.value);
      });
      lightText.addEventListener('input', (e) => {
        lightPicker.value = e.target.value;
        syncLightAccent(e.target.value);
      });
    }

    if (togglePreviewBtn) {
      togglePreviewBtn.addEventListener('click', () => {
        if (window.ThemeEngine) window.ThemeEngine.toggleTheme();
        const iframe = document.getElementById('cms-preview-iframe');
        if (iframe?.contentWindow?.ThemeEngine) {
          iframe.contentWindow.ThemeEngine.toggleTheme();
        }
      });
    }
  }

  /**
   * Navigation links manager
   */
  function renderNavigationManager() {
    if (!Array.isArray(cmsDraft.navigation)) return '<p>No navigation configured.</p>';

    return cmsDraft.navigation.map((item, index) => `
      <div class="cms-item-card" data-nav-index="${index}">
        <div style="display: flex; gap: 8px; align-items: center; justify-content: space-between;">
          <input type="text" class="cms-input nav-label-input" value="${escapeVal(item.label)}" style="width: 45%; font-size: 0.8125rem;">
          <span style="font-size: 0.75rem; color: var(--text-muted); font-family: monospace;">${item.path}</span>
          <label class="cms-switch" title="Visible in Navbar">
            <input type="checkbox" class="nav-visible-input" ${item.visibleInNav !== false ? 'checked' : ''}>
            <span class="cms-slider"></span>
          </label>
        </div>
        <div class="cms-item-actions">
          <button type="button" class="cms-mini-btn nav-up" ${index === 0 ? 'disabled' : ''}>▲ Up</button>
          <button type="button" class="cms-mini-btn nav-down" ${index === cmsDraft.navigation.length - 1 ? 'disabled' : ''}>▼ Down</button>
        </div>
      </div>
    `).join('');
  }

  function setupNavigationEvents() {
    const list = document.getElementById('cms-nav-list');
    if (!list) return;

    list.addEventListener('input', (e) => {
      if (e.target.classList.contains('nav-label-input')) {
        const card = e.target.closest('.cms-item-card');
        const idx = parseInt(card.getAttribute('data-nav-index'), 10);
        if (cmsDraft.navigation[idx]) {
          cmsDraft.navigation[idx].label = e.target.value;
          refreshNavbarPreview();
        }
      }
    });

    list.addEventListener('change', (e) => {
      if (e.target.classList.contains('nav-visible-input')) {
        const card = e.target.closest('.cms-item-card');
        const idx = parseInt(card.getAttribute('data-nav-index'), 10);
        if (cmsDraft.navigation[idx]) {
          cmsDraft.navigation[idx].visibleInNav = e.target.checked;
          refreshNavbarPreview();
        }
      }
    });

    list.addEventListener('click', (e) => {
      const card = e.target.closest('.cms-item-card');
      if (!card) return;
      const idx = parseInt(card.getAttribute('data-nav-index'), 10);

      if (e.target.classList.contains('nav-up') && idx > 0) {
        const temp = cmsDraft.navigation[idx];
        cmsDraft.navigation[idx] = cmsDraft.navigation[idx - 1];
        cmsDraft.navigation[idx - 1] = temp;
        refreshNavManagerUI();
      } else if (e.target.classList.contains('nav-down') && idx < cmsDraft.navigation.length - 1) {
        const temp = cmsDraft.navigation[idx];
        cmsDraft.navigation[idx] = cmsDraft.navigation[idx + 1];
        cmsDraft.navigation[idx + 1] = temp;
        refreshNavManagerUI();
      }
    });
  }

  function refreshNavManagerUI() {
    const list = document.getElementById('cms-nav-list');
    if (list) list.innerHTML = renderNavigationManager();
    refreshNavbarPreview();
  }

  function refreshNavbarPreview() {
    if (window.Components && window.Components.renderHeader) {
      const orig = window.portfolioData;
      window.portfolioData = cmsDraft;
      window.Components.renderHeader(cmsDraft);
      window.portfolioData = orig;
    }
    syncPreviewIframeContent();
  }

  /**
   * Pages SEO Manager
   */
  function renderSeoManager() {
    if (!cmsDraft.pagesSeo) cmsDraft.pagesSeo = {};
    const pages = [
      { key: 'home', name: 'Home (/)' },
      { key: 'services', name: 'Services (/services)' },
      { key: 'about', name: 'About (/about)' },
      { key: 'skills', name: 'Skills (/skills)' },
      { key: 'projects', name: 'Projects (/projects)' },
      { key: 'contact', name: 'Contact (/contact)' }
    ];

    return pages.map(p => {
      const seo = cmsDraft.pagesSeo[p.key] || {};
      return `
        <div class="cms-item-card" style="margin-bottom: 12px;">
          <h4 style="font-size: 0.85rem; color: var(--text); margin-bottom: 8px;">${p.name}</h4>
          <div class="cms-input-group" style="margin-bottom: 8px;">
            <label class="form-label" style="font-size: 0.75rem;">Page Title</label>
            <input type="text" class="cms-input seo-title-input" data-seo-key="${p.key}" value="${escapeVal(seo.title)}">
          </div>
          <div class="cms-input-group" style="margin-bottom: 0;">
            <label class="form-label" style="font-size: 0.75rem;">Meta Description</label>
            <textarea class="cms-input seo-desc-input" rows="2" data-seo-key="${p.key}">${escapeVal(seo.description)}</textarea>
          </div>
        </div>
      `;
    }).join('');
  }

  function setupSeoEvents() {
    const inputs = document.querySelectorAll('[data-seo-key]');
    inputs.forEach(input => {
      input.addEventListener('input', () => {
        const key = input.getAttribute('data-seo-key');
        if (!cmsDraft.pagesSeo[key]) cmsDraft.pagesSeo[key] = {};
        if (input.classList.contains('seo-title-input')) {
          cmsDraft.pagesSeo[key].title = input.value;
          cmsDraft.pagesSeo[key].ogTitle = input.value;
        } else if (input.classList.contains('seo-desc-input')) {
          cmsDraft.pagesSeo[key].description = input.value;
        }
        syncPreviewIframeContent();
      });
    });
  }

  /**
   * Home Section Visibility Toggles
   */
  function renderVisibilityToggles() {
    const sections = [
      { key: 'hero', label: 'Hero Introduction' },
      { key: 'services', label: 'Services Preview Cards' },
      { key: 'stats', label: 'Highlight Stats Strip' },
      { key: 'about', label: 'About & Bio Narrative' },
      { key: 'skills', label: 'Skills & Capabilities' },
      { key: 'projects', label: 'Featured Projects Grid' },
      { key: 'contact', label: 'Bottom Contact CTA Banner' }
    ];

    if (!cmsDraft.sectionsVisibility) cmsDraft.sectionsVisibility = {};

    return sections.map(sec => {
      const isChecked = cmsDraft.sectionsVisibility[sec.key] !== false;
      return `
        <div class="cms-toggle-row">
          <span style="font-size: 0.875rem; color: var(--text);">${sec.label}</span>
          <label class="cms-switch">
            <input type="checkbox" data-vis-key="${sec.key}" ${isChecked ? 'checked' : ''}>
            <span class="cms-slider"></span>
          </label>
        </div>
      `;
    }).join('');
  }

  /**
   * Drawer Form Inputs Synchronization
   */
  function setupDrawerInputsSync() {
    const inputs = document.querySelectorAll('[data-drawer-sync]');
    inputs.forEach(input => {
      input.addEventListener('input', () => {
        const path = input.getAttribute('data-drawer-sync');
        const val = input.value;
        setNestedValue(cmsDraft, path, val);

        const inlineEl = document.querySelector(`[data-cms-path="${path}"]`);
        if (inlineEl && inlineEl !== document.activeElement) {
          inlineEl.textContent = val;
        }
        syncPreviewIframeContent();
      });
    });

    const visCheckboxes = document.querySelectorAll('[data-vis-key]');
    visCheckboxes.forEach(cb => {
      cb.addEventListener('change', () => {
        const key = cb.getAttribute('data-vis-key');
        if (!cmsDraft.sectionsVisibility) cmsDraft.sectionsVisibility = {};
        cmsDraft.sectionsVisibility[key] = cb.checked;

        if (key === 'stats') {
          if (!cmsDraft.about) cmsDraft.about = {};
          cmsDraft.about.showStats = cb.checked;
          const statsSectionToggle = document.getElementById('cms-stats-section-toggle');
          if (statsSectionToggle) statsSectionToggle.checked = cb.checked;
        }

        if (key === 'timeline') {
          if (!cmsDraft.about) cmsDraft.about = {};
          cmsDraft.about.showTimeline = cb.checked;
          const timelineSectionToggle = document.getElementById('cms-timeline-section-toggle');
          if (timelineSectionToggle) timelineSectionToggle.checked = cb.checked;
        }

        const secEl = document.getElementById(`${key}-section`);
        if (secEl) {
          secEl.style.display = cb.checked ? 'block' : 'none';
        }
        syncPreviewIframeContent();
      });
    });
  }

  /**
   * Services Manager
   */
  function renderServicesManager() {
    if (!Array.isArray(cmsDraft.services)) cmsDraft.services = [];

    return cmsDraft.services.map((item, index) => `
      <div class="cms-item-card" data-service-index="${index}" style="margin-bottom: 12px;">
        <div class="cms-input-group" style="margin-bottom: 8px;">
          <label class="form-label" style="font-size: 0.75rem;">Service Title</label>
          <input type="text" class="cms-input srv-title-input" value="${escapeVal(item.title)}">
        </div>
        <div class="cms-input-group" style="margin-bottom: 8px;">
          <label class="form-label" style="font-size: 0.75rem;">Description</label>
          <textarea class="cms-input srv-desc-input" rows="2">${escapeVal(item.description)}</textarea>
        </div>
        <div class="cms-input-group" style="margin-bottom: 8px;">
          <label class="form-label" style="font-size: 0.75rem;">Pill Tags (Comma separated)</label>
          <input type="text" class="cms-input srv-tags-input" value="${escapeVal((item.tags || []).join(', '))}">
        </div>
        <div class="cms-input-group" style="margin-bottom: 8px;">
          <label class="form-label" style="font-size: 0.75rem;">Key Deliverables (Comma separated)</label>
          <input type="text" class="cms-input srv-deliv-input" value="${escapeVal((item.deliverables || []).join(', '))}">
        </div>
        <div class="cms-item-actions">
          <button type="button" class="cms-mini-btn srv-up" ${index === 0 ? 'disabled' : ''}>▲ Up</button>
          <button type="button" class="cms-mini-btn srv-down" ${index === cmsDraft.services.length - 1 ? 'disabled' : ''}>▼ Down</button>
          <button type="button" class="cms-mini-btn srv-del" style="color: #ef4444;">Delete</button>
        </div>
      </div>
    `).join('');
  }

  function setupServicesEvents() {
    const list = document.getElementById('cms-services-list');
    const addBtn = document.getElementById('cms-add-service-btn');

    if (list) {
      list.addEventListener('input', (e) => {
        const card = e.target.closest('.cms-item-card');
        if (!card) return;
        const idx = parseInt(card.getAttribute('data-service-index'), 10);
        const srv = cmsDraft.services[idx];
        if (!srv) return;

        if (e.target.classList.contains('srv-title-input')) srv.title = e.target.value;
        if (e.target.classList.contains('srv-desc-input')) srv.description = e.target.value;
        if (e.target.classList.contains('srv-tags-input')) srv.tags = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
        if (e.target.classList.contains('srv-deliv-input')) srv.deliverables = e.target.value.split(',').map(s => s.trim()).filter(Boolean);

        refreshServicesView();
      });

      list.addEventListener('click', (e) => {
        const card = e.target.closest('.cms-item-card');
        if (!card) return;
        const idx = parseInt(card.getAttribute('data-service-index'), 10);

        if (e.target.classList.contains('srv-up') && idx > 0) {
          const temp = cmsDraft.services[idx];
          cmsDraft.services[idx] = cmsDraft.services[idx - 1];
          cmsDraft.services[idx - 1] = temp;
          refreshServicesManager();
        } else if (e.target.classList.contains('srv-down') && idx < cmsDraft.services.length - 1) {
          const temp = cmsDraft.services[idx];
          cmsDraft.services[idx] = cmsDraft.services[idx + 1];
          cmsDraft.services[idx + 1] = temp;
          refreshServicesManager();
        } else if (e.target.classList.contains('srv-del')) {
          cmsDraft.services.splice(idx, 1);
          refreshServicesManager();
        }
      });
    }

    if (addBtn) {
      addBtn.addEventListener('click', () => {
        cmsDraft.services.push({
          id: `srv-${Date.now()}`,
          title: 'New Service Capability',
          description: 'Specialized design and engineering solutions crafted for scalable digital interfaces.',
          tags: ['Design', 'Development'],
          deliverables: ['Custom Architecture', 'Accessibility Compliance', 'Performance Tuning']
        });
        refreshServicesManager();
      });
    }
  }

  function refreshServicesManager() {
    const list = document.getElementById('cms-services-list');
    if (list) list.innerHTML = renderServicesManager();
    refreshServicesView();
  }

  function refreshServicesView() {
    if (window.renderPortfolio) {
      const orig = window.portfolioData;
      window.portfolioData = cmsDraft;
      window.renderPortfolio(cmsDraft);
      window.portfolioData = orig;
      attachInlineEditors();
    }
    syncPreviewIframeContent();
  }

  /**
   * Approach Steps Manager
   */
  function renderApproachManager() {
    if (!Array.isArray(cmsDraft.about?.approach)) cmsDraft.about.approach = [];

    return cmsDraft.about.approach.map((item, index) => {
      const isFirst = index === 0;
      const isLast = index === cmsDraft.about.approach.length - 1;

      return `
        <div class="cms-item-card" data-approach-index="${index}" style="margin-bottom: 12px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="font-size: 0.75rem; color: var(--text-muted); font-weight: 600;">Step #${index + 1}</span>
              <button type="button" class="cms-mini-btn app-up" data-idx="${index}" title="Move Step Up" ${isFirst ? 'disabled style="opacity: 0.3; cursor: not-allowed; padding: 1px 6px; font-size: 0.7rem;"' : 'style="padding: 1px 6px; font-size: 0.7rem;"'}>▲</button>
              <button type="button" class="cms-mini-btn app-down" data-idx="${index}" title="Move Step Down" ${isLast ? 'disabled style="opacity: 0.3; cursor: not-allowed; padding: 1px 6px; font-size: 0.7rem;"' : 'style="padding: 1px 6px; font-size: 0.7rem;"'}>▼</button>
            </div>
            <button type="button" class="cms-mini-btn app-del" style="color: #ef4444; padding: 2px 7px; font-size: 0.75rem;" title="Delete this step">✕ Delete</button>
          </div>

          <div style="display: flex; gap: 8px; margin-bottom: 8px;">
            <div style="width: 25%;">
              <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Number</label>
              <input type="text" class="cms-input app-step-input" value="${escapeVal(item.step || `0${index + 1}`)}" style="font-weight: 700; text-align: center;" placeholder="01">
            </div>
            <div style="width: 75%;">
              <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Step Title</label>
              <input type="text" class="cms-input app-title-input" value="${escapeVal(item.title)}" style="font-weight: 600;" placeholder="Step Title">
            </div>
          </div>

          <div class="cms-input-group" style="margin-bottom: 0;">
            <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Description</label>
            <textarea class="cms-input app-desc-input" rows="2" placeholder="Summary of what happens in this phase...">${escapeVal(item.description)}</textarea>
          </div>
        </div>
      `;
    }).join('');
  }

  function setupApproachEvents() {
    const list = document.getElementById('cms-approach-list');
    const addBtn = document.getElementById('cms-add-approach-btn');
    if (!list) return;

    list.addEventListener('input', (e) => {
      const card = e.target.closest('.cms-item-card');
      if (!card) return;
      const idx = parseInt(card.getAttribute('data-approach-index'), 10);
      const app = cmsDraft.about.approach[idx];
      if (!app) return;

      if (e.target.classList.contains('app-step-input')) app.step = e.target.value;
      if (e.target.classList.contains('app-title-input')) app.title = e.target.value;
      if (e.target.classList.contains('app-desc-input')) app.description = e.target.value;

      refreshApproachView();
    });

    list.addEventListener('click', (e) => {
      const card = e.target.closest('.cms-item-card');
      if (!card) return;
      const idx = parseInt(card.getAttribute('data-approach-index'), 10);
      if (!Array.isArray(cmsDraft.about?.approach)) return;

      if (e.target.classList.contains('app-up') && idx > 0) {
        const temp = cmsDraft.about.approach[idx];
        cmsDraft.about.approach[idx] = cmsDraft.about.approach[idx - 1];
        cmsDraft.about.approach[idx - 1] = temp;
        refreshApproachManager();
      } else if (e.target.classList.contains('app-down') && idx < cmsDraft.about.approach.length - 1) {
        const temp = cmsDraft.about.approach[idx];
        cmsDraft.about.approach[idx] = cmsDraft.about.approach[idx + 1];
        cmsDraft.about.approach[idx + 1] = temp;
        refreshApproachManager();
      } else if (e.target.classList.contains('app-del')) {
        cmsDraft.about.approach.splice(idx, 1);
        refreshApproachManager();
      }
    });

    if (addBtn) {
      addBtn.addEventListener('click', () => {
        if (!Array.isArray(cmsDraft.about.approach)) cmsDraft.about.approach = [];
        const nextNum = String(cmsDraft.about.approach.length + 1).padStart(2, '0');
        cmsDraft.about.approach.push({
          step: nextNum,
          title: 'Deploy & Maintain',
          description: 'Ensuring reliable deployment, proactive monitoring, and smooth operational handover.'
        });
        refreshApproachManager();
      });
    }
  }

  function refreshApproachManager() {
    const list = document.getElementById('cms-approach-list');
    if (list) list.innerHTML = renderApproachManager();
    refreshApproachView();
  }

  function refreshApproachView() {
    if (window.renderPortfolio) {
      const orig = window.portfolioData;
      window.portfolioData = cmsDraft;
      window.renderPortfolio(cmsDraft);
      window.portfolioData = orig;
      attachInlineEditors();
    }
    syncPreviewIframeContent();
  }

  function setupAboutEvents() {
    setupApproachEvents();
    setupStatsEvents();
    setupTimelineEvents();

    const badgeToggle = document.getElementById('cms-about-badge-toggle');
    if (badgeToggle) {
      badgeToggle.addEventListener('change', () => {
        if (!cmsDraft.about) cmsDraft.about = {};
        cmsDraft.about.showBadge = badgeToggle.checked;
        const mainBadge = document.getElementById('about-hero-badge');
        if (mainBadge) mainBadge.style.display = badgeToggle.checked ? 'inline-block' : 'none';
        refreshApproachView();
      });
    }
  }

  /**
   * Stats Manager
   */
  function renderStatsManager() {
    if (!Array.isArray(cmsDraft.about?.stats)) return '';

    return cmsDraft.about.stats.map((stat, index) => {
      const isVisible = stat.visible !== false;
      return `
        <div class="cms-item-card" data-stat-index="${index}" style="margin-bottom: 10px; ${!isVisible ? 'opacity: 0.55;' : ''}">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <span style="font-size: 0.75rem; color: var(--text-muted); font-weight: 600;">Stat #${index + 1}</span>
            <div style="display: flex; align-items: center; gap: 8px;">
              <label style="font-size: 0.72rem; display: flex; align-items: center; gap: 6px; color: var(--text-dim); cursor: pointer;" title="Show or hide this specific stat">
                <span class="stat-vis-label">${isVisible ? 'Show' : 'Hide'}</span>
                <label class="cms-switch cms-switch-sm">
                  <input type="checkbox" class="stat-toggle-vis" ${isVisible ? 'checked' : ''}>
                  <span class="cms-slider"></span>
                </label>
              </label>
              <button type="button" class="cms-mini-btn stat-del" style="color: #ef4444; padding: 2px 7px; font-size: 0.75rem;" title="Delete this stat">✕</button>
            </div>
          </div>
          <div style="display: flex; gap: 8px;">
            <input type="text" class="cms-input stat-val-input" value="${escapeVal(stat.value)}" placeholder="e.g. 04+" style="width: 35%; font-weight: 700; font-size: 1rem;">
            <input type="text" class="cms-input stat-label-input" value="${escapeVal(stat.label)}" placeholder="e.g. Years of Experience" style="width: 65%;">
          </div>
        </div>
      `;
    }).join('');
  }

  function setupStatsEvents() {
    const list = document.getElementById('cms-stats-list');
    const sectionToggle = document.getElementById('cms-stats-section-toggle');
    const addBtn = document.getElementById('cms-add-stat-btn');

    if (sectionToggle) {
      sectionToggle.addEventListener('change', () => {
        const checked = sectionToggle.checked;
        if (!cmsDraft.sectionsVisibility) cmsDraft.sectionsVisibility = {};
        cmsDraft.sectionsVisibility.stats = checked;
        if (!cmsDraft.about) cmsDraft.about = {};
        cmsDraft.about.showStats = checked;

        // Sync Home section visibility toggle if present in DOM
        const homeVisCheckbox = document.querySelector('[data-vis-key="stats"]');
        if (homeVisCheckbox) homeVisCheckbox.checked = checked;

        refreshApproachView();
      });
    }

    if (list) {
      list.addEventListener('input', (e) => {
        const card = e.target.closest('.cms-item-card');
        if (!card) return;
        const idx = parseInt(card.getAttribute('data-stat-index'), 10);
        const stat = cmsDraft.about.stats[idx];
        if (!stat) return;

        if (e.target.classList.contains('stat-val-input')) stat.value = e.target.value;
        if (e.target.classList.contains('stat-label-input')) stat.label = e.target.value;

        // Keep root stats array synchronized if present
        if (Array.isArray(cmsDraft.stats) && cmsDraft.stats[idx]) {
          cmsDraft.stats[idx].value = stat.value;
          cmsDraft.stats[idx].label = stat.label;
        }

        refreshApproachView();
      });

      list.addEventListener('change', (e) => {
        const card = e.target.closest('.cms-item-card');
        if (!card) return;
        const idx = parseInt(card.getAttribute('data-stat-index'), 10);
        const stat = cmsDraft.about.stats[idx];
        if (!stat) return;

        if (e.target.classList.contains('stat-toggle-vis')) {
          stat.visible = e.target.checked;
          if (Array.isArray(cmsDraft.stats) && cmsDraft.stats[idx]) {
            cmsDraft.stats[idx].visible = stat.visible;
          }
          const label = card.querySelector('.stat-vis-label');
          if (label) label.textContent = stat.visible ? 'Show' : 'Hide';
          card.style.opacity = stat.visible ? '1' : '0.55';
          refreshApproachView();
        }
      });

      list.addEventListener('click', (e) => {
        if (e.target.classList.contains('stat-del')) {
          const card = e.target.closest('.cms-item-card');
          if (!card) return;
          const idx = parseInt(card.getAttribute('data-stat-index'), 10);
          cmsDraft.about.stats.splice(idx, 1);
          if (Array.isArray(cmsDraft.stats)) {
            cmsDraft.stats.splice(idx, 1);
          }
          list.innerHTML = renderStatsManager();
          refreshApproachView();
        }
      });
    }

    if (addBtn) {
      addBtn.addEventListener('click', () => {
        if (!Array.isArray(cmsDraft.about.stats)) cmsDraft.about.stats = [];
        const newStat = {
          id: `stat-${Date.now()}`,
          value: '10+',
          label: 'New Metric',
          visible: true
        };
        cmsDraft.about.stats.push(newStat);
        if (!Array.isArray(cmsDraft.stats)) cmsDraft.stats = [];
        cmsDraft.stats.push(newStat);
        list.innerHTML = renderStatsManager();
        refreshApproachView();
      });
    }
  }

  /**
   * Experience & Education Timeline Manager
   */
  function renderTimelineManager() {
    if (!Array.isArray(cmsDraft.about?.timeline)) return '';

    return cmsDraft.about.timeline.map((item, index) => {
      const isVisible = item.visible !== false;
      const isFirst = index === 0;
      const isLast = index === cmsDraft.about.timeline.length - 1;

      return `
        <div class="cms-item-card" data-timeline-index="${index}" style="margin-bottom: 12px; ${!isVisible ? 'opacity: 0.55;' : ''}">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
            <div style="display: flex; align-items: center; gap: 6px;">
              <span style="font-size: 0.75rem; color: var(--text-muted); font-weight: 600;">Entry #${index + 1}</span>
              <button type="button" class="cms-mini-btn timeline-move-up" data-idx="${index}" style="padding: 1px 6px; font-size: 0.7rem;" title="Move Up" ${isFirst ? 'disabled style="opacity: 0.3; cursor: not-allowed; padding: 1px 6px; font-size: 0.7rem;"' : ''}>▲</button>
              <button type="button" class="cms-mini-btn timeline-move-down" data-idx="${index}" style="padding: 1px 6px; font-size: 0.7rem;" title="Move Down" ${isLast ? 'disabled style="opacity: 0.3; cursor: not-allowed; padding: 1px 6px; font-size: 0.7rem;"' : ''}>▼</button>
            </div>
            <div style="display: flex; align-items: center; gap: 8px;">
              <label style="font-size: 0.72rem; display: flex; align-items: center; gap: 6px; color: var(--text-dim); cursor: pointer;" title="Show or hide this specific timeline entry">
                <span class="timeline-vis-label">${isVisible ? 'Show' : 'Hide'}</span>
                <label class="cms-switch cms-switch-sm">
                  <input type="checkbox" class="timeline-toggle-vis" ${isVisible ? 'checked' : ''}>
                  <span class="cms-slider"></span>
                </label>
              </label>
              <button type="button" class="cms-mini-btn timeline-del" style="color: #ef4444; padding: 2px 7px; font-size: 0.75rem;" title="Delete this timeline entry">✕</button>
            </div>
          </div>

          <div style="display: grid; grid-template-columns: 2fr 3fr; gap: 8px; margin-bottom: 8px;">
            <div>
              <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Year / Period</label>
              <input type="text" class="cms-input timeline-year-input" data-drawer-sync="about.timeline.${index}.year" value="${escapeVal(item.year)}" placeholder="e.g. 2023 — Present">
            </div>
            <div>
              <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Company / Institution</label>
              <input type="text" class="cms-input timeline-company-input" data-drawer-sync="about.timeline.${index}.company" value="${escapeVal(item.company)}" placeholder="e.g. Studio Nova">
            </div>
          </div>

          <div class="cms-input-group" style="margin-bottom: 8px;">
            <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Role / Degree</label>
            <input type="text" class="cms-input timeline-role-input" data-drawer-sync="about.timeline.${index}.role" value="${escapeVal(item.role)}" placeholder="e.g. Senior Frontend Engineer" style="font-weight: 600;">
          </div>

          <div class="cms-input-group" style="margin-bottom: 0;">
            <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Description</label>
            <textarea class="cms-input timeline-desc-input" data-drawer-sync="about.timeline.${index}.description" rows="2" placeholder="Summary of responsibilities or achievements...">${escapeVal(item.description)}</textarea>
          </div>
        </div>
      `;
    }).join('');
  }

  function setupTimelineEvents() {
    const list = document.getElementById('cms-timeline-list');
    const sectionToggle = document.getElementById('cms-timeline-section-toggle');
    const headingInput = document.getElementById('cms-timeline-heading-input');
    const subheadingInput = document.getElementById('cms-timeline-subheading-input');
    const addBtn = document.getElementById('cms-add-timeline-btn');

    if (sectionToggle) {
      sectionToggle.addEventListener('change', () => {
        const checked = sectionToggle.checked;
        if (!cmsDraft.sectionsVisibility) cmsDraft.sectionsVisibility = {};
        cmsDraft.sectionsVisibility.timeline = checked;
        if (!cmsDraft.about) cmsDraft.about = {};
        cmsDraft.about.showTimeline = checked;

        refreshTimelineView();
      });
    }

    if (headingInput) {
      headingInput.addEventListener('input', () => {
        if (!cmsDraft.about) cmsDraft.about = {};
        cmsDraft.about.experienceHeading = headingInput.value;
        const mainHeading = document.getElementById('about-timeline-heading');
        if (mainHeading) mainHeading.textContent = headingInput.value;
        refreshTimelineView();
      });
    }

    if (subheadingInput) {
      subheadingInput.addEventListener('input', () => {
        if (!cmsDraft.about) cmsDraft.about = {};
        cmsDraft.about.experienceSubheading = subheadingInput.value;
        const mainSubheading = document.getElementById('about-timeline-subheading');
        if (mainSubheading) mainSubheading.textContent = subheadingInput.value;
        refreshTimelineView();
      });
    }

    if (list) {
      list.addEventListener('input', (e) => {
        const card = e.target.closest('.cms-item-card');
        if (!card) return;
        const idx = parseInt(card.getAttribute('data-timeline-index'), 10);
        if (!Array.isArray(cmsDraft.about?.timeline) || !cmsDraft.about.timeline[idx]) return;
        const item = cmsDraft.about.timeline[idx];

        if (e.target.classList.contains('timeline-year-input')) item.year = e.target.value;
        if (e.target.classList.contains('timeline-company-input')) item.company = e.target.value;
        if (e.target.classList.contains('timeline-role-input')) item.role = e.target.value;
        if (e.target.classList.contains('timeline-desc-input')) item.description = e.target.value;

        refreshTimelineView();
      });

      list.addEventListener('change', (e) => {
        const card = e.target.closest('.cms-item-card');
        if (!card) return;
        const idx = parseInt(card.getAttribute('data-timeline-index'), 10);
        if (!Array.isArray(cmsDraft.about?.timeline) || !cmsDraft.about.timeline[idx]) return;
        const item = cmsDraft.about.timeline[idx];

        if (e.target.classList.contains('timeline-toggle-vis')) {
          item.visible = e.target.checked;
          const label = card.querySelector('.timeline-vis-label');
          if (label) label.textContent = item.visible ? 'Show' : 'Hide';
          card.style.opacity = item.visible ? '1' : '0.55';
          refreshTimelineView();
        }
      });

      list.addEventListener('click', (e) => {
        const card = e.target.closest('.cms-item-card');
        if (!card) return;
        const idx = parseInt(card.getAttribute('data-timeline-index'), 10);
        if (!Array.isArray(cmsDraft.about?.timeline) || idx < 0 || idx >= cmsDraft.about.timeline.length) return;

        if (e.target.classList.contains('timeline-del')) {
          cmsDraft.about.timeline.splice(idx, 1);
          list.innerHTML = renderTimelineManager();
          refreshTimelineView();
        } else if (e.target.classList.contains('timeline-move-up')) {
          if (idx > 0) {
            const temp = cmsDraft.about.timeline[idx];
            cmsDraft.about.timeline[idx] = cmsDraft.about.timeline[idx - 1];
            cmsDraft.about.timeline[idx - 1] = temp;
            list.innerHTML = renderTimelineManager();
            refreshTimelineView();
          }
        } else if (e.target.classList.contains('timeline-move-down')) {
          if (idx < cmsDraft.about.timeline.length - 1) {
            const temp = cmsDraft.about.timeline[idx];
            cmsDraft.about.timeline[idx] = cmsDraft.about.timeline[idx + 1];
            cmsDraft.about.timeline[idx + 1] = temp;
            list.innerHTML = renderTimelineManager();
            refreshTimelineView();
          }
        }
      });
    }

    if (addBtn) {
      addBtn.addEventListener('click', () => {
        if (!Array.isArray(cmsDraft.about.timeline)) cmsDraft.about.timeline = [];
        const newItem = {
          year: '2024 — Present',
          role: 'Frontend Engineer',
          company: 'Company / Project Name',
          description: 'Description of your key responsibilities, features shipped, and impact.',
          visible: true
        };
        cmsDraft.about.timeline.push(newItem);
        list.innerHTML = renderTimelineManager();
        refreshTimelineView();
      });
    }
  }

  function refreshTimelineView() {
    if (window.renderPortfolio) {
      const orig = window.portfolioData;
      window.portfolioData = cmsDraft;
      window.renderPortfolio(cmsDraft);
      window.portfolioData = orig;
      attachInlineEditors();
    }
    syncPreviewIframeContent();
  }

  /**
   * Skills Manager
   */
  function renderSkillsManager() {
    if (!Array.isArray(cmsDraft.skills)) cmsDraft.skills = [];

    return cmsDraft.skills.map((cat, index) => {
      const isFirst = index === 0;
      const isLast = index === cmsDraft.skills.length - 1;
      const itemsList = Array.isArray(cat.items) ? cat.items : [];

      return `
      <div class="cms-item-card" data-skill-index="${index}" style="margin-bottom: 14px;">
        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
          <div style="display: flex; align-items: center; gap: 6px;">
            <span style="font-size: 0.75rem; color: var(--text-muted); font-weight: 600;">Category #${index + 1}</span>
            <button type="button" class="cms-mini-btn skill-up" data-idx="${index}" title="Move Category Up" ${isFirst ? 'disabled style="opacity: 0.3; cursor: not-allowed; padding: 1px 6px; font-size: 0.7rem;"' : 'style="padding: 1px 6px; font-size: 0.7rem;"'}>▲</button>
            <button type="button" class="cms-mini-btn skill-down" data-idx="${index}" title="Move Category Down" ${isLast ? 'disabled style="opacity: 0.3; cursor: not-allowed; padding: 1px 6px; font-size: 0.7rem;"' : 'style="padding: 1px 6px; font-size: 0.7rem;"'}>▼</button>
          </div>
          <button type="button" class="cms-mini-btn skill-del" style="color: #ef4444; padding: 2px 7px; font-size: 0.75rem;" title="Delete this skill category">✕ Delete</button>
        </div>

        <div style="display: grid; grid-template-columns: 3fr 1fr 1fr; gap: 8px; margin-bottom: 8px;">
          <div>
            <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Category Title</label>
            <input type="text" class="cms-input cat-title-input" value="${escapeVal(cat.category)}" style="font-weight: 600;" placeholder="e.g. Core Skills">
          </div>
          <div>
            <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Icon</label>
            <input type="text" class="cms-input cat-icon-input" value="${escapeVal(cat.icon || '⚡')}" style="text-align: center;" placeholder="⚡">
          </div>
          <div>
            <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Proficiency %</label>
            <input type="number" min="10" max="100" class="cms-input cat-prof-input" value="${cat.proficiency || 90}" style="text-align: center;">
          </div>
        </div>

        <div class="cms-input-group" style="margin-bottom: 8px;">
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 6px;">
            <label class="form-label" style="font-size: 0.72rem; margin-bottom: 0;">Individual Skills &amp; Technologies</label>
            <button type="button" class="cms-mini-btn cat-add-item-btn" data-cat-idx="${index}" style="font-size: 0.7rem; padding: 2px 8px; color: var(--accent);">+ Add Skill</button>
          </div>

          <div class="cat-items-list" style="display: flex; flex-direction: column; gap: 5px; margin-bottom: 8px;">
            ${itemsList.map((item, iIdx) => `
              <div style="display: flex; align-items: center; gap: 6px;" data-item-idx="${iIdx}">
                <input type="text" class="cms-input cat-single-item-input" data-cat-idx="${index}" data-item-idx="${iIdx}" value="${escapeVal(item)}" style="font-size: 0.8rem; padding: 4px 8px; height: 30px;">
                <button type="button" class="cms-mini-btn item-up" data-cat-idx="${index}" data-item-idx="${iIdx}" title="Move Skill Up" ${iIdx === 0 ? 'disabled style="opacity:0.3; padding: 2px 5px;"' : 'style="padding: 2px 5px;"'}>▲</button>
                <button type="button" class="cms-mini-btn item-down" data-cat-idx="${index}" data-item-idx="${iIdx}" title="Move Skill Down" ${iIdx === itemsList.length - 1 ? 'disabled style="opacity:0.3; padding: 2px 5px;"' : 'style="padding: 2px 5px;"'}>▼</button>
                <button type="button" class="cms-mini-btn item-del" data-cat-idx="${index}" data-item-idx="${iIdx}" title="Remove Skill" style="color: #ef4444; padding: 2px 6px;">✕</button>
              </div>
            `).join('')}
          </div>

          <div>
            <span style="font-size: 0.7rem; color: var(--text-dim);">Quick edit tags (comma separated):</span>
            <input type="text" class="cms-input cat-items-input" value="${escapeVal(itemsList.join(', '))}" style="font-size: 0.75rem; margin-top: 2px;">
          </div>
        </div>
      </div>
      `;
    }).join('');
  }

  function setupSkillsEvents() {
    const list = document.getElementById('cms-skills-list');
    const toolsInput = document.getElementById('cms-tools-input');
    const addBtn = document.getElementById('cms-add-skill-btn');

    if (toolsInput) {
      toolsInput.addEventListener('input', (e) => {
        cmsDraft.toolsList = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
        refreshSkillsView();
      });
    }

    if (list) {
      list.addEventListener('input', (e) => {
        const card = e.target.closest('.cms-item-card');
        if (!card) return;
        const idx = parseInt(card.getAttribute('data-skill-index'), 10);
        const cat = cmsDraft.skills[idx];
        if (!cat) return;

        if (e.target.classList.contains('cat-title-input')) {
          cat.category = e.target.value;
          refreshSkillsView();
        } else if (e.target.classList.contains('cat-icon-input')) {
          cat.icon = e.target.value;
          refreshSkillsView();
        } else if (e.target.classList.contains('cat-prof-input')) {
          cat.proficiency = parseInt(e.target.value, 10) || 90;
          refreshSkillsView();
        } else if (e.target.classList.contains('cat-items-input')) {
          cat.items = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
          refreshSkillsView();
        } else if (e.target.classList.contains('cat-single-item-input')) {
          const itemIdx = parseInt(e.target.getAttribute('data-item-idx'), 10);
          if (Array.isArray(cat.items) && cat.items[itemIdx] !== undefined) {
            cat.items[itemIdx] = e.target.value;
            const quickInput = card.querySelector('.cat-items-input');
            if (quickInput) quickInput.value = cat.items.join(', ');
            refreshSkillsView();
          }
        }
      });

      list.addEventListener('click', (e) => {
        const card = e.target.closest('.cms-item-card');
        if (!card) return;
        const catIdx = parseInt(card.getAttribute('data-skill-index'), 10);
        const cat = cmsDraft.skills[catIdx];
        if (!cat) return;

        // Category Up
        if (e.target.classList.contains('skill-up') && catIdx > 0) {
          const temp = cmsDraft.skills[catIdx];
          cmsDraft.skills[catIdx] = cmsDraft.skills[catIdx - 1];
          cmsDraft.skills[catIdx - 1] = temp;
          refreshSkillsManager();
          return;
        }

        // Category Down
        if (e.target.classList.contains('skill-down') && catIdx < cmsDraft.skills.length - 1) {
          const temp = cmsDraft.skills[catIdx];
          cmsDraft.skills[catIdx] = cmsDraft.skills[catIdx + 1];
          cmsDraft.skills[catIdx + 1] = temp;
          refreshSkillsManager();
          return;
        }

        // Category Delete
        if (e.target.classList.contains('skill-del')) {
          cmsDraft.skills.splice(catIdx, 1);
          refreshSkillsManager();
          return;
        }

        // Add Skill Item
        if (e.target.classList.contains('cat-add-item-btn')) {
          if (!Array.isArray(cat.items)) cat.items = [];
          cat.items.push('New Skill');
          refreshSkillsManager();
          return;
        }

        // Individual Item Up
        if (e.target.classList.contains('item-up')) {
          const itemIdx = parseInt(e.target.getAttribute('data-item-idx'), 10);
          if (Array.isArray(cat.items) && itemIdx > 0) {
            const temp = cat.items[itemIdx];
            cat.items[itemIdx] = cat.items[itemIdx - 1];
            cat.items[itemIdx - 1] = temp;
            refreshSkillsManager();
          }
          return;
        }

        // Individual Item Down
        if (e.target.classList.contains('item-down')) {
          const itemIdx = parseInt(e.target.getAttribute('data-item-idx'), 10);
          if (Array.isArray(cat.items) && itemIdx < cat.items.length - 1) {
            const temp = cat.items[itemIdx];
            cat.items[itemIdx] = cat.items[itemIdx + 1];
            cat.items[itemIdx + 1] = temp;
            refreshSkillsManager();
          }
          return;
        }

        // Individual Item Delete
        if (e.target.classList.contains('item-del')) {
          const itemIdx = parseInt(e.target.getAttribute('data-item-idx'), 10);
          if (Array.isArray(cat.items) && itemIdx >= 0 && itemIdx < cat.items.length) {
            cat.items.splice(itemIdx, 1);
            refreshSkillsManager();
          }
          return;
        }
      });
    }

    if (addBtn) {
      addBtn.addEventListener('click', () => {
        cmsDraft.skills.push({
          id: `sk-${Date.now()}`,
          category: 'New Capability Group',
          icon: '🚀',
          proficiency: 90,
          items: ['Modern CSS', 'Accessible UI', 'Component Libraries']
        });
        refreshSkillsManager();
      });
    }
  }

  function refreshSkillsManager() {
    const list = document.getElementById('cms-skills-list');
    if (list) list.innerHTML = renderSkillsManager();
    refreshSkillsView();
  }

  function refreshSkillsView() {
    if (window.renderPortfolio) {
      const orig = window.portfolioData;
      window.portfolioData = cmsDraft;
      window.renderPortfolio(cmsDraft);
      window.portfolioData = orig;
      attachInlineEditors();
    }
    syncPreviewIframeContent();
  }

  /**
   * Projects Manager (Full CMS Controls for Selected Works)
   */
  function renderProjectsManager() {
    if (!Array.isArray(cmsDraft.projects)) cmsDraft.projects = [];

    return cmsDraft.projects.map((proj, index) => {
      const isVisible = proj.visible !== false;
      const isFeatured = proj.featured !== false;
      const tagsList = Array.isArray(proj.tags) ? proj.tags : [];

      return `
        <div class="cms-item-card" data-project-index="${index}" style="margin-bottom: 16px; border: 1px solid var(--border); border-radius: 8px; padding: 14px; background: var(--surface); opacity: ${isVisible ? '1' : '0.65'}; transition: opacity 0.2s ease;">
          
          <!-- Card Header: Title Preview, Visibility Badge & Action Buttons -->
          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; padding-bottom: 8px; border-bottom: 1px solid var(--border);">
            <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
              <span style="font-weight: 700; font-size: 0.8rem; color: var(--accent); background: var(--surface-2, rgba(255,255,255,0.05)); padding: 2px 6px; border-radius: 4px;">#${index + 1}</span>
              <span class="proj-card-title-preview" style="font-weight: 600; font-size: 0.85rem; color: var(--text); max-width: 140px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">${escapeVal(proj.title || 'Untitled Project')}</span>
              <span style="font-size: 0.68rem; padding: 2px 6px; border-radius: 4px; background: rgba(99, 102, 241, 0.15); color: #818cf8; font-weight: 600;">${proj.isGithub !== false && (proj.repoName || !proj.isManual) ? '🐙 GitHub' : '✏️ Manual'}</span>
              ${!isVisible ? `<span style="font-size: 0.68rem; padding: 2px 6px; border-radius: 4px; background: rgba(239, 68, 68, 0.15); color: #ef4444; font-weight: 600;">Hidden</span>` : ''}
              ${isFeatured ? `<span style="font-size: 0.68rem; padding: 2px 6px; border-radius: 4px; background: rgba(16, 185, 129, 0.15); color: #10b981; font-weight: 600;">Pinned / Featured</span>` : ''}
            </div>

            <div style="display: flex; gap: 4px; align-items: center;">
              <button type="button" class="cms-mini-btn proj-up" ${index === 0 ? 'disabled' : ''} title="Move Up">▲</button>
              <button type="button" class="cms-mini-btn proj-down" ${index === cmsDraft.projects.length - 1 ? 'disabled' : ''} title="Move Down">▼</button>
              <button type="button" class="cms-mini-btn proj-dup" title="Duplicate Project">📋 Duplicate</button>
              <button type="button" class="cms-mini-btn proj-del" style="color: #ef4444;" title="Delete Project">✕</button>
            </div>
          </div>

          <!-- Toggles: Visibility & Featured -->
          <div style="display: flex; gap: 16px; align-items: center; margin-bottom: 12px; background: rgba(255,255,255,0.02); padding: 6px 10px; border-radius: 6px; border: 1px solid var(--border);">
            <label style="font-size: 0.78rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; color: var(--text); font-weight: 500;">
              <input type="checkbox" class="proj-toggle-vis" ${isVisible ? 'checked' : ''}>
              <span>Show on Portfolio</span>
            </label>
            <label style="font-size: 0.78rem; display: inline-flex; align-items: center; gap: 6px; cursor: pointer; color: var(--text); font-weight: 500;">
              <input type="checkbox" class="proj-featured-input" ${isFeatured ? 'checked' : ''}>
              <span>Featured Status</span>
            </label>
          </div>

          <!-- Project Title -->
          <div class="cms-input-group" style="margin-bottom: 8px;">
            <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Project Title</label>
            <input type="text" class="cms-input proj-title-input" value="${escapeVal(proj.title)}" placeholder="e.g. Aura Design System" style="font-weight: 600;">
          </div>

          <!-- Category & Year -->
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px;">
            <div>
              <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Category</label>
              <input type="text" class="cms-input proj-category-input" value="${escapeVal(proj.category || 'Web Apps')}" placeholder="e.g. Web Apps, Design Systems">
            </div>
            <div>
              <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Year</label>
              <input type="text" class="cms-input proj-year-input" value="${escapeVal(proj.year || '2024')}" placeholder="e.g. 2024">
            </div>
          </div>

          <!-- Short Description / Card Summary -->
          <div class="cms-input-group" style="margin-bottom: 8px;">
            <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Short Description (Card Summary)</label>
            <textarea class="cms-input proj-summary-input" rows="2" placeholder="Brief summary displayed on project cards...">${escapeVal(proj.summary || proj.description || '')}</textarea>
          </div>

          <!-- Full Project Description (Case Study Narrative) -->
          <div class="cms-input-group" style="margin-bottom: 8px;">
            <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Full Project Description (Case Study Narrative)</label>
            <textarea class="cms-input proj-desc-input" rows="3" placeholder="In-depth narrative for the dedicated project page...">${escapeVal(proj.description || '')}</textarea>
          </div>

          <!-- Key Challenges & Solutions -->
          <div class="cms-input-group" style="margin-bottom: 8px;">
            <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Key Challenges &amp; Solutions</label>
            <textarea class="cms-input proj-challenges-input" rows="2" placeholder="Engineering challenges & solutions...">${escapeVal(proj.challenges || '')}</textarea>
          </div>

          <!-- Project Image Upload & URL -->
          <div class="cms-input-group" style="margin-bottom: 8px;">
            <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Project Image / Thumbnail</label>
            <div style="display: flex; gap: 8px; align-items: center;">
              <img src="${proj.image || '/assets/project-1.svg'}" class="proj-img-preview" alt="Preview" style="width: 54px; height: 38px; border-radius: 4px; object-fit: cover; border: 1px solid var(--border); flex-shrink: 0; background: var(--bg);">
              <input type="file" class="proj-file-input" accept="image/jpeg,image/png,image/webp,image/svg+xml" style="display: none;">
              <button type="button" class="cms-mini-btn proj-upload-btn" style="flex-shrink: 0;">Upload Image</button>
              <input type="text" class="cms-input proj-img-url" value="${escapeVal(proj.image || '')}" placeholder="Image URL (e.g. /assets/...)" style="font-size: 0.75rem; padding: 6px;">
            </div>
          </div>

          <!-- Technology / Stack Tags -->
          <div class="cms-input-group" style="margin-bottom: 8px;">
            <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Technology / Stack Tags</label>
            <input type="text" class="cms-input proj-tags-input" value="${escapeVal(tagsList.join(', '))}" placeholder="HTML5, CSS, React, TypeScript (comma separated)">
            
            <!-- Quick Chips List -->
            <div class="proj-tags-chips" style="display: flex; flex-wrap: wrap; gap: 5px; margin-top: 6px;">
              ${tagsList.map((tag, tIdx) => `
                <span class="proj-tag-chip" style="display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 10px; font-size: 0.72rem; background: var(--surface-2, rgba(255,255,255,0.06)); border: 1px solid var(--border);">
                  <span>${escapeHtml(tag)}</span>
                  <button type="button" class="proj-remove-tag-btn" data-tag-idx="${tIdx}" style="background: none; border: none; cursor: pointer; color: var(--text-muted); font-size: 0.75rem; padding: 0; line-height: 1;">&times;</button>
                </span>
              `).join('')}
            </div>

            <!-- Quick Add Tag Input -->
            <div style="display: flex; gap: 6px; margin-top: 6px;">
              <input type="text" class="cms-input proj-new-tag-input" placeholder="Add single tag..." style="font-size: 0.75rem; padding: 4px 8px;">
              <button type="button" class="cms-mini-btn proj-add-tag-btn" style="flex-shrink: 0;">+ Add Tag</button>
            </div>
          </div>

          <!-- URLs: Live Demo URL, GitHub URL, Project URL -->
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 8px;">
            <div>
              <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Live Demo URL</label>
              <input type="text" class="cms-input proj-live-input" value="${escapeVal(proj.liveUrl || proj.demoUrl || '')}" placeholder="https://example.com/demo">
            </div>
            <div>
              <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">GitHub URL</label>
              <input type="text" class="cms-input proj-gh-input" value="${escapeVal(proj.githubUrl || '')}" placeholder="https://github.com/repo">
            </div>
          </div>

          <div class="cms-input-group" style="margin-bottom: 0;">
            <label class="form-label" style="font-size: 0.72rem; margin-bottom: 3px;">Project URL / Case Study URL</label>
            <input type="text" class="cms-input proj-url-input" value="${escapeVal(proj.projectUrl || '')}" placeholder="e.g. /project?id=${escapeVal(proj.id || index)}">
          </div>

        </div>
      `;
    }).join('');
  }

  function setupProjectsEvents() {
    const list = document.getElementById('cms-projects-list');
    const addBtn = document.getElementById('cms-add-project-btn');

    if (list) {
      // Keystroke inputs
      list.addEventListener('input', (e) => {
        const card = e.target.closest('.cms-item-card');
        if (!card) return;
        const idx = parseInt(card.getAttribute('data-project-index'), 10);
        const proj = cmsDraft.projects[idx];
        if (!proj) return;

        if (e.target.classList.contains('proj-title-input')) {
          proj.title = e.target.value;
          const previewTitle = card.querySelector('.proj-card-title-preview');
          if (previewTitle) previewTitle.textContent = e.target.value || 'Untitled Project';
        } else if (e.target.classList.contains('proj-category-input')) {
          proj.category = e.target.value;
        } else if (e.target.classList.contains('proj-year-input')) {
          proj.year = e.target.value;
        } else if (e.target.classList.contains('proj-summary-input')) {
          proj.summary = e.target.value;
        } else if (e.target.classList.contains('proj-desc-input')) {
          proj.description = e.target.value;
        } else if (e.target.classList.contains('proj-challenges-input')) {
          proj.challenges = e.target.value;
        } else if (e.target.classList.contains('proj-tags-input')) {
          proj.tags = e.target.value.split(',').map(s => s.trim()).filter(Boolean);
          const chipsContainer = card.querySelector('.proj-tags-chips');
          if (chipsContainer) {
            chipsContainer.innerHTML = proj.tags.map((t, tIdx) => `
              <span class="proj-tag-chip" style="display: inline-flex; align-items: center; gap: 4px; padding: 2px 7px; border-radius: 10px; font-size: 0.72rem; background: var(--surface-2, rgba(255,255,255,0.06)); border: 1px solid var(--border);">
                <span>${escapeHtml(t)}</span>
                <button type="button" class="proj-remove-tag-btn" data-tag-idx="${tIdx}" style="background: none; border: none; cursor: pointer; color: var(--text-muted); font-size: 0.75rem; padding: 0; line-height: 1;">&times;</button>
              </span>
            `).join('');
          }
        } else if (e.target.classList.contains('proj-live-input')) {
          proj.liveUrl = e.target.value;
          proj.demoUrl = e.target.value;
        } else if (e.target.classList.contains('proj-gh-input')) {
          proj.githubUrl = e.target.value;
        } else if (e.target.classList.contains('proj-url-input')) {
          proj.projectUrl = e.target.value;
        } else if (e.target.classList.contains('proj-img-url')) {
          proj.image = e.target.value;
          const preview = card.querySelector('.proj-img-preview');
          if (preview) preview.src = e.target.value || '/assets/project-1.svg';
        }

        refreshProjectsView();
      });

      // Checkbox changes and File Uploads
      list.addEventListener('change', async (e) => {
        const card = e.target.closest('.cms-item-card');
        if (!card) return;
        const idx = parseInt(card.getAttribute('data-project-index'), 10);
        const proj = cmsDraft.projects[idx];
        if (!proj) return;

        if (e.target.classList.contains('proj-toggle-vis')) {
          proj.visible = e.target.checked;
          card.style.opacity = proj.visible ? '1' : '0.65';
          refreshProjectsManager();
          return;
        }

        if (e.target.classList.contains('proj-featured-input')) {
          proj.featured = e.target.checked;
          refreshProjectsManager();
          return;
        }

        if (e.target.classList.contains('proj-file-input') && e.target.files && e.target.files[0]) {
          const res = await uploadFile(e.target.files[0], 'image');
          if (res && res.fileUrl) {
            proj.image = res.fileUrl;
            const preview = card.querySelector('.proj-img-preview');
            if (preview) preview.src = res.fileUrl;
            const urlInput = card.querySelector('.proj-img-url');
            if (urlInput) urlInput.value = res.fileUrl;
            refreshProjectsView();
          }
        }
      });

      // Button clicks (Reorder, Duplicate, Delete, Add Tag, Remove Tag, Upload)
      list.addEventListener('click', (e) => {
        const card = e.target.closest('.cms-item-card');
        if (!card) return;
        const idx = parseInt(card.getAttribute('data-project-index'), 10);
        const proj = cmsDraft.projects[idx];
        if (!proj) return;

        // Upload Button Click
        if (e.target.classList.contains('proj-upload-btn')) {
          const fileInput = card.querySelector('.proj-file-input');
          if (fileInput) {
            fileInput.value = '';
            fileInput.click();
          }
          return;
        }

        // Reorder Up
        if (e.target.classList.contains('proj-up') && idx > 0) {
          const temp = cmsDraft.projects[idx];
          cmsDraft.projects[idx] = cmsDraft.projects[idx - 1];
          cmsDraft.projects[idx - 1] = temp;
          refreshProjectsManager();
          return;
        }

        // Reorder Down
        if (e.target.classList.contains('proj-down') && idx < cmsDraft.projects.length - 1) {
          const temp = cmsDraft.projects[idx];
          cmsDraft.projects[idx] = cmsDraft.projects[idx + 1];
          cmsDraft.projects[idx + 1] = temp;
          refreshProjectsManager();
          return;
        }

        // Duplicate
        if (e.target.classList.contains('proj-dup')) {
          const clone = JSON.parse(JSON.stringify(proj));
          clone.id = `proj-${Date.now()}`;
          clone.title = `${clone.title || 'Project'} (Copy)`;
          clone.projectUrl = `/project?id=${clone.id}`;
          cmsDraft.projects.splice(idx + 1, 0, clone);
          refreshProjectsManager();
          showToast('Project duplicated successfully!', 'success');
          return;
        }

        // Delete
        if (e.target.classList.contains('proj-del')) {
          cmsDraft.projects.splice(idx, 1);
          refreshProjectsManager();
          showToast('Project removed.', 'info');
          return;
        }

        // Remove Single Tag Chip
        if (e.target.classList.contains('proj-remove-tag-btn')) {
          const tagIdx = parseInt(e.target.getAttribute('data-tag-idx'), 10);
          if (Array.isArray(proj.tags) && tagIdx >= 0 && tagIdx < proj.tags.length) {
            proj.tags.splice(tagIdx, 1);
            const tagsInput = card.querySelector('.proj-tags-input');
            if (tagsInput) tagsInput.value = proj.tags.join(', ');
            refreshProjectsManager();
          }
          return;
        }

        // Add Single Tag Chip
        if (e.target.classList.contains('proj-add-tag-btn')) {
          const newTagInput = card.querySelector('.proj-new-tag-input');
          const val = newTagInput ? newTagInput.value.trim() : '';
          if (val) {
            if (!Array.isArray(proj.tags)) proj.tags = [];
            proj.tags.push(val);
            if (newTagInput) newTagInput.value = '';
            const tagsInput = card.querySelector('.proj-tags-input');
            if (tagsInput) tagsInput.value = proj.tags.join(', ');
            refreshProjectsManager();
          }
          return;
        }
      });
    }

    // Sync from GitHub Button
    const syncBtn = document.getElementById('cms-sync-github-btn');
    if (syncBtn) {
      syncBtn.addEventListener('click', async () => {
        syncBtn.disabled = true;
        syncBtn.innerHTML = '<span>⏳ Syncing from GitHub...</span>';
        try {
          const res = await apiFetch('/api/projects/sync', { method: 'POST' });
          const data = await res.json();
          if (res.ok && data.success && Array.isArray(data.projects)) {
            cmsDraft.projects = data.projects;
            if (window.portfolioData) {
              window.portfolioData.projects = data.projects;
            }
            refreshProjectsManager();
            if (window.renderPortfolio) {
              window.renderPortfolio(window.portfolioData);
            }
            showToast(`Synced ${data.projects.length} repositories from GitHub!`, 'success');
          } else {
            showToast(data.error || 'Failed to sync with GitHub', 'error');
          }
        } catch (err) {
          showToast('Sync error: ' + err.message, 'error');
        } finally {
          syncBtn.disabled = false;
          syncBtn.innerHTML = '🔄 Sync from GitHub Now';
        }
      });
    }

    if (addBtn) {
      addBtn.addEventListener('click', () => {
        const newId = `manual-proj-${Date.now()}`;
        cmsDraft.projects.unshift({
          id: newId,
          title: 'New Manual Project',
          category: 'Web Apps',
          summary: 'A bespoke project crafted outside GitHub.',
          description: 'A comprehensive web application with modular component architecture, accessible UI, and modern styling.',
          image: '/assets/project-1.svg',
          gallery: ['/assets/project-1.svg'],
          tags: ['JavaScript', 'HTML5', 'CSS'],
          liveUrl: '',
          demoUrl: '',
          projectUrl: `/project?id=${newId}`,
          githubUrl: '',
          client: '',
          role: 'Developer & Designer',
          year: new Date().getFullYear().toString(),
          featured: false,
          visible: true,
          isManual: true,
          isGithub: false
        });
        refreshProjectsManager();
        showToast('New manual project added! Fill in details and click Save & Publish.', 'success');
      });
    }
  }

  function refreshProjectsManager() {
    const list = document.getElementById('cms-projects-list');
    if (list) list.innerHTML = renderProjectsManager();
    refreshProjectsView();
  }

  function refreshProjectsView() {
    if (window.renderPortfolio) {
      const orig = window.portfolioData;
      window.portfolioData = cmsDraft;
      window.renderPortfolio(cmsDraft);
      window.portfolioData = orig;
      attachInlineEditors();
    }
    syncPreviewIframeContent();
  }

  /**
   * Inbox messages
   */
  function setupInboxEvents() {
    const refreshBtn = document.getElementById('cms-refresh-messages-btn');
    if (refreshBtn) {
      refreshBtn.addEventListener('click', loadInboxMessages);
    }
    loadInboxMessages();
  }

  async function loadInboxMessages() {
    const container = document.getElementById('cms-inbox-container');
    if (!container) return;

    try {
      container.innerHTML = '<p style="font-size: 0.8125rem; color: var(--text-muted);">Fetching messages...</p>';
      const res = await apiFetch('/api/contact/messages');
      const data = await res.json();

      if (res.ok && data.success) {
        if (!data.messages || data.messages.length === 0) {
          container.innerHTML = '<p style="font-size: 0.8125rem; color: var(--text-muted);">No messages received yet.</p>';
          return;
        }

        container.innerHTML = data.messages.map(m => `
          <div class="cms-item-card" style="margin-bottom: 8px; border-left: 3px solid var(--accent);">
            <div style="display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 4px;">
              <strong style="font-size: 0.85rem; color: var(--text);">${escapeHtml(m.name)}</strong>
              <span style="font-size: 0.7rem; color: var(--text-muted);">${new Date(m.date || m.timestamp).toLocaleDateString()}</span>
            </div>
            <div style="font-size: 0.78rem; color: var(--accent); margin-bottom: 4px;">${escapeHtml(m.email)}</div>
            <div style="font-size: 0.8125rem; color: var(--text); white-space: pre-wrap;">${escapeHtml(m.message)}</div>
          </div>
        `).join('');
      } else {
        container.innerHTML = `<p style="font-size: 0.8125rem; color: #ef4444;">${data.error || 'Failed to load messages'}</p>`;
      }
    } catch (err) {
      container.innerHTML = '<p style="font-size: 0.8125rem; color: #ef4444;">Network error loading messages.</p>';
    }
  }

  /**
   * Toast notification system
   */
  function showToast(message, type = 'info') {
    const container = document.getElementById('cms-toast-container');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `cms-toast ${type}`;
    const icon = type === 'success' ? '✅' : (type === 'error' ? '❌' : 'ℹ️');
    toast.innerHTML = `<span>${icon}</span><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'opacity 0.25s, transform 0.25s';
      setTimeout(() => toast.remove(), 250);
    }, 3200);
  }

  function escapeVal(val) {
    if (val === undefined || val === null) return '';
    return String(val).replace(/"/g, '&quot;');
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

})();
