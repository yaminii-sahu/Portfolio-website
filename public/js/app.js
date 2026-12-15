/**
 * Main Application Script for Multi-Page Portfolio
 * Coordinates page-specific rendering for Home, Services, About,
 * Skills, Projects, Project Detail, and Contact views.
 */

(function () {
  'use strict';

  // Global state
  window.portfolioData = null;

  document.addEventListener('DOMContentLoaded', initPage);

  async function initPage() {
    if (!window.portfolioAPI) return;

    // Show skeleton placeholders immediately in project grids while data loads
    const homeGrid = document.getElementById('home-projects-grid');
    if (homeGrid) homeGrid.innerHTML = renderProjectSkeletonCards(3);
    const pageGrid = document.getElementById('projects-page-grid');
    if (pageGrid) pageGrid.innerHTML = renderProjectSkeletonCards(6);

    const data = await window.portfolioAPI.getContent();
    window.portfolioData = data;
    if (window.Components && window.Components.applyLogoStyles) {
      window.Components.applyLogoStyles(data?.siteSettings?.logo);
    }
    if (window.CursorGlow) {
      if (window.CursorGlow.updateSettings && data?.theme?.cursorGlow) {
        window.CursorGlow.updateSettings(data.theme.cursorGlow);
      } else if (window.CursorGlow.updateColor) {
        window.CursorGlow.updateColor(data?.theme?.cursorGlowColor, data?.theme?.cursorGlowEnabled);
      }
    }
    renderPage(data);

    // Also verify latest GitHub projects asynchronously from /api/projects
    if (window.portfolioAPI.getProjects) {
      window.portfolioAPI.getProjects().then(projRes => {
        if (projRes.success && Array.isArray(projRes.projects) && projRes.projects.length > 0) {
          const prevStr = JSON.stringify(data.projects || []);
          const newStr = JSON.stringify(projRes.projects);
          if (prevStr !== newStr) {
            data.projects = projRes.projects;
            window.portfolioData = data;
            renderPage(data);
          }
        }
      }).catch(() => {});
    }
  }

  function renderPage(data) {
    if (!data) return;

    const pageType = document.body.getAttribute('data-page') || 
      (window.Components ? window.Components.getCurrentPageKey() : 'home');

    switch (pageType) {
      case 'home':
        renderHomePage(data);
        break;
      case 'services':
        renderServicesPage(data);
        break;
      case 'about':
        renderAboutPage(data);
        break;
      case 'skills':
        renderSkillsPage(data);
        break;
      case 'projects':
        renderProjectsPage(data);
        break;
      case 'projectDetail':
        renderProjectDetailPage(data);
        break;
      case 'contact':
        renderContactPage(data);
        break;
    }

    // Refresh scroll reveal animations
    if (window.Components && window.Components.setupScrollReveal) {
      window.Components.setupScrollReveal();
    }
  }

  /* ==========================================================================
     INTERACTIVE PROJECT CARDS, SKELETONS & GITHUB ASSETS
     ========================================================================== */
  function getRepoInitials(name) {
    if (!name) return 'YS';
    const clean = String(name).replace(/[^a-zA-Z0-9]/g, ' ').trim();
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return clean.slice(0, 2).toUpperCase() || 'YS';
  }

  function getProjectFallbackSvg(title, category) {
    const initials = getRepoInitials(title);
    const cat = (category || 'PROJECT').toUpperCase();
    return `data:image/svg+xml;utf8,${encodeURIComponent(`
      <svg xmlns="http://www.w3.org/2000/svg" width="600" height="375" viewBox="0 0 600 375">
        <defs>
          <linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#312e81"/>
            <stop offset="50%" stop-color="#4f46e5"/>
            <stop offset="100%" stop-color="#9333ea"/>
          </linearGradient>
        </defs>
        <rect width="600" height="375" fill="url(#g)"/>
        <text x="50%" y="46%" font-family="system-ui, -apple-system, sans-serif" font-size="64" font-weight="800" fill="#ffffff" text-anchor="middle" dominant-baseline="middle" letter-spacing="2">${initials}</text>
        <text x="50%" y="65%" font-family="system-ui, -apple-system, sans-serif" font-size="16" font-weight="600" fill="rgba(255,255,255,0.75)" text-anchor="middle" dominant-baseline="middle" letter-spacing="3">${cat}</text>
      </svg>
    `)}`;
  }

  function renderProjectSkeletonCards(count = 3) {
    return Array.from({ length: count }).map(() => `
      <div class="project-card-skeleton">
        <div class="skeleton-img skeleton-shimmer"></div>
        <div class="skeleton-body">
          <div class="skeleton-line short skeleton-shimmer"></div>
          <div class="skeleton-line title skeleton-shimmer"></div>
          <div class="skeleton-line text skeleton-shimmer"></div>
          <div class="skeleton-line text-sub skeleton-shimmer"></div>
          <div class="skeleton-tags">
            <span class="skeleton-tag skeleton-shimmer"></span>
            <span class="skeleton-tag skeleton-shimmer"></span>
            <span class="skeleton-tag skeleton-shimmer"></span>
          </div>
          <div class="skeleton-footer">
            <span class="skeleton-btn skeleton-shimmer"></span>
            <span class="skeleton-btn skeleton-shimmer" style="width: 36px; border-radius: 50%;"></span>
          </div>
        </div>
      </div>
    `).join('');
  }

  function renderInteractiveCardHtml(proj, idx, isDetailed = true, activeTag = '') {
    const projId = proj.id || `proj-${idx}`;
    const liveLink = proj.liveUrl || proj.demoUrl || proj.homepage || '';
    const githubLink = proj.githubUrl || proj.html_url || '';
    const allTags = Array.isArray(proj.tags) ? proj.tags : (Array.isArray(proj.topics) ? proj.topics : []);
    const maxVisibleTags = 5;
    const hasExtraTags = allTags.length > maxVisibleTags;
    const visibleTags = hasExtraTags ? allTags.slice(0, maxVisibleTags) : allTags;
    const hiddenTags = hasExtraTags ? allTags.slice(maxVisibleTags) : [];

    const categoryText = proj.category || proj.language || 'Web Apps';
    const descText = proj.summary || proj.description || 'No description yet, add one in your GitHub repo or CMS.';
    const fallbackSvg = getProjectFallbackSvg(proj.title || proj.repoName, categoryText);
    const imgSrc = (proj.image && proj.image.trim())
      ? proj.image
      : (proj.repoName ? `https://opengraph.githubassets.com/1/yaminii-sahu/${encodeURIComponent(proj.repoName)}` : fallbackSvg);

    const tagsHtml = `
      <div class="tag-pills" data-project-tags="${escapeHtml(projId)}">
        ${visibleTags.map(t => `
          <button type="button" class="tag-pill interactive-tag ${activeTag.toLowerCase() === t.toLowerCase() ? 'active' : ''}" data-tag="${escapeHtml(t)}" title="Filter by #${escapeHtml(t)}">
            #${escapeHtml(t)}
          </button>
        `).join('')}
        ${hasExtraTags ? `
          <span class="extra-tags-wrap" style="display: none;">
            ${hiddenTags.map(t => `
              <button type="button" class="tag-pill interactive-tag ${activeTag.toLowerCase() === t.toLowerCase() ? 'active' : ''}" data-tag="${escapeHtml(t)}" title="Filter by #${escapeHtml(t)}">
                #${escapeHtml(t)}
              </button>
            `).join('')}
          </span>
          <button type="button" class="tag-expand-btn" data-expand-tags="${escapeHtml(projId)}">+${hiddenTags.length} more</button>
        ` : ''}
      </div>
    `;

    return `
      <article class="project-card reveal-fade-up" data-project-id="${escapeHtml(projId)}" data-category="${escapeHtml(categoryText)}">
        <div class="project-card-glare"></div>

        <div class="project-img-box" data-quickview-id="${escapeHtml(projId)}" role="button" tabindex="0" aria-label="Open quick preview of ${escapeHtml(proj.title)}">
          <span class="project-card-badge">
            <span class="project-badge-dot"></span>
            ${escapeHtml(categoryText)}
          </span>

          <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(proj.title)}" class="project-img" loading="lazy" onerror="this.onerror=null; this.src='${fallbackSvg}';">

          <div class="project-img-overlay">
            <span class="project-overlay-prompt">Quick Preview</span>
            <div class="project-overlay-actions">
              <button type="button" class="project-overlay-btn primary btn-quickview-trigger" data-quickview-id="${escapeHtml(projId)}">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                Quick View
              </button>
              ${liveLink ? `
                <a href="${escapeHtml(liveLink)}" target="_blank" rel="noopener noreferrer" class="project-overlay-btn ghost" onclick="event.stopPropagation();" title="Live Preview">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/></svg>
                  Live &nearr;
                </a>
              ` : ''}
            </div>
          </div>
        </div>

        <div class="project-body">
          <div class="project-category-tag">${escapeHtml(categoryText)}</div>
          <h3 class="project-title">
            <a href="./project.html?id=${escapeHtml(projId)}">${escapeHtml(proj.title)}</a>
          </h3>
          <p class="project-desc">${escapeHtml(descText)}</p>

          ${tagsHtml}

          <div class="project-footer">
            <div class="project-action-group">
              <a href="./project.html?id=${escapeHtml(projId)}" class="project-btn-pill primary">
                Case Study <span class="arrow-icon">&rarr;</span>
              </a>
              ${liveLink ? `
                <a href="${escapeHtml(liveLink)}" target="_blank" rel="noopener noreferrer" class="project-btn-pill secondary">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/></svg>
                  Live Demo &nearr;
                </a>
              ` : ''}
              ${githubLink ? `
                <a href="${escapeHtml(githubLink)}" target="_blank" rel="noopener noreferrer" class="project-btn-pill icon-only" title="View Source on GitHub">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.1-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 14.42 22 12A10 10 0 0 0 12 2z"/></svg>
                </a>
              ` : ''}
            </div>
            <button type="button" class="project-btn-pill icon-only btn-quickview-trigger" data-quickview-id="${escapeHtml(projId)}" title="Open Quick View">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7"/></svg>
            </button>
          </div>
        </div>
      </article>
    `;
  }

  function initProject3DTilt() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (('ontouchstart' in window) || (navigator.maxTouchPoints > 0)) return;

    const cards = document.querySelectorAll('.project-card');
    cards.forEach(card => {
      if (card._tiltInitialized) return;
      card._tiltInitialized = true;

      const glare = card.querySelector('.project-card-glare');

      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        const width = rect.width;
        const height = rect.height;

        const xNorm = x / width;
        const yNorm = y / height;

        const rotateX = (0.5 - yNorm) * 12;
        const rotateY = (xNorm - 0.5) * 12;

        card.classList.add('is-tilting');
        card.style.transform = `perspective(1000px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) translateZ(8px) scale3d(1.015, 1.015, 1.015)`;

        if (glare) {
          const isLight = document.documentElement.getAttribute('data-theme') === 'light';
          const glareColor = isLight ? 'rgba(91, 33, 182, 0.12)' : 'rgba(255, 255, 255, 0.14)';
          glare.style.background = `radial-gradient(circle at ${xNorm * 100}% ${yNorm * 100}%, ${glareColor}, transparent 65%)`;
        }
      });

      card.addEventListener('mouseleave', () => {
        card.classList.remove('is-tilting');
        card.style.transform = 'perspective(1000px) rotateX(0deg) rotateY(0deg) translateZ(0px) scale3d(1, 1, 1)';
      });
    });
  }

  function initTagExpansion() {
    document.querySelectorAll('[data-expand-tags]').forEach(btn => {
      if (btn._expandInit) return;
      btn._expandInit = true;
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        const wrap = btn.previousElementSibling;
        if (wrap && wrap.classList.contains('extra-tags-wrap')) {
          wrap.style.display = 'inline-flex';
          wrap.style.gap = '6px';
          btn.style.display = 'none';
        }
      });
    });
  }

  function initProjectQuickView(allProjects) {
    if (!Array.isArray(allProjects)) return;

    let modal = document.getElementById('project-quickview-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'project-quickview-modal';
      modal.className = 'project-modal-backdrop';
      modal.setAttribute('aria-hidden', 'true');
      modal.innerHTML = `
        <div class="project-modal-card" role="dialog" aria-modal="true" aria-labelledby="qv-title">
          <div class="project-modal-browser-bar">
            <div class="browser-dots">
              <span class="browser-dot red"></span>
              <span class="browser-dot yellow"></span>
              <span class="browser-dot green"></span>
            </div>
            <div class="browser-url-pill" id="qv-url-bar">https://portfolio.preview</div>
            <button class="project-modal-close-btn" id="qv-close-btn" aria-label="Close modal">&times;</button>
          </div>
          <div class="project-modal-scrollable">
            <div class="project-modal-preview-box">
              <img id="qv-img" src="" alt="" class="project-modal-preview-img">
            </div>
            <div class="project-modal-info-grid">
              <div>
                <div style="font-size: 0.75rem; text-transform: uppercase; color: var(--accent); font-weight: 600; margin-bottom: 6px;" id="qv-category"></div>
                <h2 style="font-size: 1.6rem; font-weight: 700; margin-bottom: 12px; color: var(--text);" id="qv-title"></h2>
                <p style="font-size: 0.95rem; color: var(--text-muted); line-height: 1.7; margin-bottom: 18px;" id="qv-desc"></p>
                <div class="tag-pills" id="qv-tags" style="margin-bottom: 24px;"></div>
                <div class="project-modal-actions-bar">
                  <a id="qv-live-link" href="#" target="_blank" rel="noopener noreferrer" class="project-btn-pill primary">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/></svg>
                    Launch Live Demo &nearr;
                  </a>
                  <a id="qv-case-link" href="#" class="project-btn-pill secondary">Full Case Study &rarr;</a>
                  <a id="qv-github-link" href="#" target="_blank" rel="noopener noreferrer" class="project-btn-pill secondary" title="GitHub Source">GitHub Code &nearr;</a>
                </div>
              </div>
              <div>
                <div class="project-modal-meta-box">
                  <h4 style="font-size: 0.82rem; text-transform: uppercase; letter-spacing: 0.5px; color: var(--text-dim); margin-bottom: 8px;">Specifications</h4>
                  <div class="project-meta-row">
                    <span class="project-meta-label">Client</span>
                    <span class="project-meta-val" id="qv-meta-client">—</span>
                  </div>
                  <div class="project-meta-row">
                    <span class="project-meta-label">Role</span>
                    <span class="project-meta-val" id="qv-meta-role">—</span>
                  </div>
                  <div class="project-meta-row">
                    <span class="project-meta-label">Timeline</span>
                    <span class="project-meta-val" id="qv-meta-year">—</span>
                  </div>
                  <div class="project-meta-row">
                    <span class="project-meta-label">Platform</span>
                    <span class="project-meta-val" id="qv-meta-platform">Responsive Web</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      `;
      document.body.appendChild(modal);

      const closeBtn = document.getElementById('qv-close-btn');
      if (closeBtn) closeBtn.addEventListener('click', closeModal);
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeModal();
      });
      window.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal.classList.contains('open')) closeModal();
      });
    }

    function closeModal() {
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
      document.body.style.overflow = '';
    }

    function openModal(projId) {
      const proj = allProjects.find(p => String(p.id) === String(projId));
      if (!proj) return;

      document.getElementById('qv-title').textContent = proj.title;
      document.getElementById('qv-category').textContent = proj.category || 'Engineering';
      document.getElementById('qv-desc').textContent = proj.summary || proj.description || '';

      const imgEl = document.getElementById('qv-img');
      imgEl.src = proj.image || '/assets/project-1.svg';
      imgEl.alt = proj.title;

      const urlPill = document.getElementById('qv-url-bar');
      urlPill.textContent = (proj.liveUrl || proj.demoUrl || `https://portfolio.yamini/project/${proj.id}`).replace(/^https?:\/\//, '');

      const tagsContainer = document.getElementById('qv-tags');
      tagsContainer.innerHTML = (proj.tags || []).map(t => `<span class="tag-pill">#${escapeHtml(t)}</span>`).join('');

      document.getElementById('qv-meta-client').textContent = proj.client || 'Proprietary';
      document.getElementById('qv-meta-role').textContent = proj.role || 'Front-End Architect';
      document.getElementById('qv-meta-year').textContent = proj.year || '2026';

      const liveBtn = document.getElementById('qv-live-link');
      const live = proj.liveUrl || proj.demoUrl;
      if (live) {
        liveBtn.href = live;
        liveBtn.style.display = 'inline-flex';
      } else {
        liveBtn.style.display = 'none';
      }

      const caseBtn = document.getElementById('qv-case-link');
      caseBtn.href = `./project.html?id=${proj.id}`;

      const ghBtn = document.getElementById('qv-github-link');
      if (proj.githubUrl) {
        ghBtn.href = proj.githubUrl;
        ghBtn.style.display = 'inline-flex';
      } else {
        ghBtn.style.display = 'none';
      }

      modal.classList.add('open');
      modal.setAttribute('aria-hidden', 'false');
      document.body.style.overflow = 'hidden';
    }

    // Attach click listeners to all triggers
    document.querySelectorAll('[data-quickview-id]').forEach(el => {
      el.addEventListener('click', (e) => {
        if (e.target.closest('a') && !e.target.closest('.project-img-box')) return;
        e.preventDefault();
        const id = el.getAttribute('data-quickview-id');
        openModal(id);
      });
    });
  }

  /* ==========================================================================
     HOME PAGE RENDERER
     ========================================================================== */
  function updateThemeAvatars(theme) {
    const data = window.portfolioData;
    if (!data || !data.profile) return;
    const { profile } = data;
    const currentTheme = theme || document.documentElement.getAttribute('data-theme') || 'dark';
    const isLight = currentTheme === 'light';

    const chosenSrc = isLight 
      ? (profile.avatarUrlLight || profile.avatarUrl)
      : (profile.avatarUrlDark || profile.avatarUrl);

    if (!chosenSrc) return;

    const applyAvatar = (imgEl) => {
      if (!imgEl) return;
      imgEl.onerror = () => {
        if (!imgEl.dataset.fallbackTried) {
          imgEl.dataset.fallbackTried = '1';
          imgEl.src = './assets/profile-photo.png';
        } else {
          imgEl.onerror = null;
          imgEl.src = './assets/avatar-placeholder.svg';
        }
      };
      imgEl.src = chosenSrc;
    };

    applyAvatar(document.getElementById('hero-avatar'));
    applyAvatar(document.getElementById('about-avatar'));
  }
  window.updateThemeAvatars = updateThemeAvatars;

  function renderHomePage(data) {
    const { profile, services, about, projects } = data;

    // Profile & Hero
    if (profile) {
      setText('hero-greeting', profile.greeting || `I am ${profile.name || 'Yamini Sahu'}`);
      setText('hero-title', profile.title || 'Front-End Developer & Designer');
      setText('hero-tagline', profile.tagline || '');
      setText('hero-availability-text', profile.availabilityText || 'Available for new projects');

      updateThemeAvatars();

      // 1. "Download Resume" Button Configuration (Opens in-page document viewer on the same page)
      const resumeUrl = (data.siteSettings && data.siteSettings.resumeUrl) || 
                        (profile && profile.resumeUrl) || '';
      
      const resumeBtn = document.getElementById('hero-resume-btn');
      if (resumeBtn) {
        resumeBtn.style.display = 'inline-flex';
        resumeBtn.removeAttribute('download');
        resumeBtn.removeAttribute('target');
        setText('hero-resume-btn-text', (profile && profile.resumeButtonText) || 'Download Resume');

        const cleanResumeUrl = typeof resumeUrl === 'string' ? resumeUrl.trim() : '';
        const isResumeValid = Boolean(cleanResumeUrl && cleanResumeUrl !== '#' && cleanResumeUrl !== 'javascript:void(0)');

        if (isResumeValid) {
          resumeBtn.href = cleanResumeUrl;
          resumeBtn.onclick = function(e) {
            e.preventDefault();
            openDocumentViewer({
              title: (profile && profile.name) ? `${profile.name} — Resume` : 'Resume Preview',
              subtitle: 'Official Resume Document',
              icon: '📄',
              url: cleanResumeUrl,
              downloadName: (data.siteSettings && data.siteSettings.resumeFileName) || 'Yamini_Sahu_Resume.pdf'
            });
          };
        } else {
          resumeBtn.href = '#';
          resumeBtn.onclick = function(e) {
            e.preventDefault();
            showSiteToast('The Resume link has not been added yet. Feel free to contact me directly via the form below!', 'info');
            const contactSection = document.getElementById('contact');
            if (contactSection) {
              contactSection.scrollIntoView({ behavior: 'smooth' });
            }
          };
        }
      }

      // 2. "Download CV" Button Configuration (Opens in-page document viewer on the same page)
      const cvUrl = (data.siteSettings && data.siteSettings.cvUrl) || 
                    (profile && profile.cvUrl) || '';
      
      const cvBtn = document.getElementById('hero-cv-btn');
      if (cvBtn) {
        cvBtn.style.display = 'inline-flex';
        cvBtn.removeAttribute('download');
        cvBtn.removeAttribute('target');
        setText('hero-cv-btn-text', (profile && profile.cvButtonText) || 'Download CV');

        const cleanCvUrl = typeof cvUrl === 'string' ? cvUrl.trim() : '';
        const isCvValid = Boolean(cleanCvUrl && cleanCvUrl !== '#' && cleanCvUrl !== 'javascript:void(0)');

        if (isCvValid) {
          cvBtn.href = cleanCvUrl;
          cvBtn.onclick = function(e) {
            e.preventDefault();
            openDocumentViewer({
              title: (profile && profile.name) ? `${profile.name} — Curriculum Vitae` : 'Curriculum Vitae (CV) Preview',
              subtitle: 'Comprehensive CV Document',
              icon: '📑',
              url: cleanCvUrl,
              downloadName: (data.siteSettings && data.siteSettings.cvFileName) || 'Yamini_Sahu_CV.pdf'
            });
          };
        } else {
          cvBtn.href = '#';
          cvBtn.onclick = function(e) {
            e.preventDefault();
            showSiteToast('The CV link has not been added yet. Feel free to contact me directly via the form below!', 'info');
            const contactSection = document.getElementById('contact');
            if (contactSection) {
              contactSection.scrollIntoView({ behavior: 'smooth' });
            }
          };
        }
      }

      if (profile.socialLinks) {
        const gh = document.getElementById('social-github');
        if (gh && profile.socialLinks.github) gh.href = profile.socialLinks.github;
        const li = document.getElementById('social-linkedin');
        if (li && profile.socialLinks.linkedin) li.href = profile.socialLinks.linkedin;
        const ig = document.getElementById('social-instagram');
        if (ig && profile.socialLinks.instagram) ig.href = profile.socialLinks.instagram;
        const xBtn = document.getElementById('social-x');
        if (xBtn && (profile.socialLinks.x || profile.socialLinks.twitter)) {
          xBtn.href = profile.socialLinks.x || profile.socialLinks.twitter;
        }
      }
    }

    // What I Do (Services Teaser) Heading & Subtitle
    const whatIDoHeading = document.getElementById('home-services-heading');
    if (whatIDoHeading) {
      whatIDoHeading.textContent = data.whatIDo?.heading || 'What I Do';
    }
    const whatIDoSubtitle = document.getElementById('home-services-subtitle');
    if (whatIDoSubtitle) {
      whatIDoSubtitle.textContent = data.whatIDo?.subtitle || 'Tailored creative and engineering solutions crafted for startups, businesses, and digital agencies.';
    }

    // Services Teaser Cards (Unlimited, responsive grid)
    const servicesGrid = document.getElementById('home-services-grid');
    if (servicesGrid && Array.isArray(services)) {
      const activeServices = services.filter(s => s.visible !== false && (s.title || s.description));
      servicesGrid.innerHTML = activeServices.map((srv, idx) => `
        <div class="service-card reveal-fade-up" data-service-id="${srv.id || idx}">
          <h3 class="service-title" data-cms-path="services.${idx}.title">${escapeHtml(srv.title)}</h3>
          <p class="service-desc" data-cms-path="services.${idx}.description">${escapeHtml(srv.description)}</p>
          <div class="card-divider"></div>
          <div class="tag-pills">
            ${(srv.tags || []).map(t => `<span class="tag-pill">${escapeHtml(t)}</span>`).join('')}
          </div>
        </div>
      `).join('');
    }

    // Stats Strip
    const statsGrid = document.getElementById('home-stats-grid');
    const statsSection = document.getElementById('stats-section') || (statsGrid ? statsGrid.closest('section') : null);
    const isStatsVisible = data.sectionsVisibility?.stats !== false && data.about?.showStats !== false;
    if (statsSection) {
      statsSection.style.display = isStatsVisible ? 'block' : 'none';
    }
    if (statsGrid) {
      statsGrid.style.display = isStatsVisible ? '' : 'none';
    }
    if (statsGrid && about && Array.isArray(about.stats)) {
      const activeStats = about.stats.filter(s => s.visible !== false && ((s.value && s.value.trim()) || (s.label && s.label.trim())));
      statsGrid.innerHTML = activeStats.map((s, idx) => `
        <div class="stat-card reveal-fade-up" data-stat-id="${s.id || idx}">
          <div class="stat-value" data-cms-path="about.stats.${idx}.value">${escapeHtml(s.value)}</div>
          <div class="stat-label" data-cms-path="about.stats.${idx}.label">${escapeHtml(s.label)}</div>
        </div>
      `).join('');
    }

    // Featured Projects
    const homeProjectsHeading = document.getElementById('home-projects-heading');
    if (homeProjectsHeading) {
      homeProjectsHeading.textContent = data.homeProjects?.heading || 'Featured Projects';
    }
    const homeProjectsSubtitle = document.getElementById('home-projects-subtitle');
    if (homeProjectsSubtitle) {
      homeProjectsSubtitle.textContent = data.homeProjects?.subtitle || 'A curated selection of recent work blending technical engineering with high-touch aesthetic execution.';
    }

    const projectsGrid = document.getElementById('home-projects-grid');
    const homeFilterGroup = document.getElementById('home-project-filter-buttons');

    if (projectsGrid && Array.isArray(projects)) {
      const activeProjects = projects.filter(p => p.visible !== false);

      if (activeProjects.length === 0) {
        projectsGrid.innerHTML = `
          <div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 50px 20px;">
            <div style="font-size: 2.4rem; margin-bottom: 12px;">📂</div>
            <h3 style="font-size: 1.2rem; margin-bottom: 8px; color: var(--text);">No public repositories found</h3>
            <p style="font-size: 0.875rem; margin-bottom: 20px;">Whenever you create a new public repository on GitHub, it will appear here automatically.</p>
            <a href="https://github.com/yaminii-sahu" target="_blank" rel="noopener noreferrer" class="btn-outline">View GitHub Profile &rarr;</a>
          </div>
        `;
        if (homeFilterGroup) homeFilterGroup.style.display = 'none';
        return;
      }

      let activeHomeCat = 'All';
      const homeCategories = ['All', ...new Set(activeProjects.map(p => p.category).filter(Boolean))];

      function renderHomeFilterButtons() {
        if (!homeFilterGroup) return;
        if (homeCategories.length <= 2) {
          homeFilterGroup.style.display = 'none';
          return;
        }
        homeFilterGroup.style.display = 'flex';
        homeFilterGroup.innerHTML = homeCategories.map(cat => {
          const count = cat === 'All' ? activeProjects.length : activeProjects.filter(p => p.category === cat).length;
          return `
            <button class="filter-btn ${cat === activeHomeCat ? 'active' : ''}" data-home-cat="${escapeHtml(cat)}">
              ${escapeHtml(cat)} <span class="filter-badge-count">${count}</span>
            </button>
          `;
        }).join('');

        homeFilterGroup.querySelectorAll('.filter-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            activeHomeCat = btn.getAttribute('data-home-cat');
            renderHomeFilterButtons();
            renderHomeCards();
          });
        });
      }

      function renderHomeCards() {
        let toShow = activeProjects;
        if (activeHomeCat !== 'All') {
          toShow = toShow.filter(p => p.category === activeHomeCat);
        }

        // Show featured first, or newest
        const featured = toShow.filter(p => p.featured === true || p.pinned === true);
        const others = toShow.filter(p => p.featured !== true && p.pinned !== true);
        const combined = [...featured, ...others];
        const displayLimit = activeHomeCat === 'All' ? 6 : combined.length;
        const finalProjects = combined.slice(0, displayLimit);

        if (finalProjects.length === 0) {
          projectsGrid.innerHTML = `
            <div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 40px 20px;">
              <p style="font-size: 0.9rem;">No projects found in this category.</p>
            </div>
          `;
          return;
        }

        projectsGrid.innerHTML = finalProjects.map((proj, idx) => renderInteractiveCardHtml(proj, idx, false)).join('');
        initProject3DTilt();
        initProjectQuickView(projects);
        initTagExpansion();
      }

      renderHomeFilterButtons();
      renderHomeCards();
    }
  }

  /* ==========================================================================
     SERVICES PAGE RENDERER
     ========================================================================== */
  function renderServicesPage(data) {
    const { services, about, servicesPage } = data;

    // Services Page Header
    const srvHeading = document.getElementById('services-page-heading');
    if (srvHeading) {
      srvHeading.textContent = servicesPage?.heading || data.servicesHeading || 'Services & Offerings';
    }
    const srvSubtitle = document.getElementById('services-page-subtitle');
    if (srvSubtitle) {
      srvSubtitle.textContent = servicesPage?.subtitle || data.servicesSubtitle || 'Delivering high-caliber front-end engineering, scalable design tokens, and user experience craft tailored for modern web products.';
    }

    const grid = document.getElementById('services-page-grid');
    if (grid && Array.isArray(services)) {
      grid.innerHTML = services.map((srv, idx) => {
        if (srv.visible === false) return '';
        const deliverablesHtml = (srv.deliverables || [
          'Modular Architecture',
          'Cross-Device Testing',
          'Performant Code'
        ]).map(d => `<li>${escapeHtml(d)}</li>`).join('');

        return `
          <div class="service-card reveal-fade-up" data-service-id="${srv.id || idx}">
            <div>
              <h3 class="service-title" data-cms-path="services.${idx}.title">${escapeHtml(srv.title)}</h3>
              <p class="service-desc" data-cms-path="services.${idx}.description">${escapeHtml(srv.description)}</p>
              
              <div class="card-divider"></div>
              <div style="font-size: 0.75rem; text-transform: uppercase; letter-spacing: 0.05em; color: var(--text-muted); margin-bottom: 6px;">
                Key Deliverables:
              </div>
              <ul class="service-deliverables-list">
                ${deliverablesHtml}
              </ul>
            </div>

            <div class="tag-pills" style="margin-top: 24px;">
              ${(srv.tags || []).map(t => `<span class="tag-pill">${escapeHtml(t)}</span>`).join('')}
            </div>
          </div>
        `;
      }).join('');
    }

    // Process section ("How I Work")
    const procHeading = document.getElementById('services-process-heading');
    if (procHeading) {
      procHeading.textContent = about?.approachHeading || 'How I Work';
    }
    const procSubtitle = document.getElementById('services-process-subheading');
    if (procSubtitle) {
      procSubtitle.textContent = about?.approachSubheading || 'A deliberate, iterative workflow built to deliver clean code, frictionless collaboration, and measurable product results.';
    }

    const procGrid = document.getElementById('services-process-grid');
    if (procGrid && about && Array.isArray(about.approach)) {
      procGrid.innerHTML = about.approach.map((app, idx) => `
        <div class="approach-card reveal-fade-up" data-approach-index="${idx}">
          <span class="approach-num">${escapeHtml(app.step || `0${idx + 1}`)}</span>
          <h3 class="approach-title" data-cms-path="about.approach.${idx}.title">${escapeHtml(app.title)}</h3>
          <p class="approach-desc" data-cms-path="about.approach.${idx}.description">${escapeHtml(app.description)}</p>
        </div>
      `).join('');
    }
  }

  /* ==========================================================================
     ABOUT PAGE RENDERER
     ========================================================================== */
  function renderAboutPage(data) {
    const { about, profile } = data;
    if (!about) return;

    // Eyebrow Badge & Hero Title
    const badgeEl = document.getElementById('about-hero-badge');
    if (badgeEl) {
      const isBadgeVisible = about.showBadge !== false;
      badgeEl.style.display = isBadgeVisible ? 'inline-block' : 'none';
      badgeEl.textContent = about.badgeText || 'Full Biography & Ethos';
    }
    const heroTitleEl = document.getElementById('about-hero-title');
    if (heroTitleEl) {
      heroTitleEl.textContent = about.heroTitle || about.heading || 'Deliberate Engineering. Thoughtful Design.';
    }

    setText('about-page-bio', about.bio || '');

    updateThemeAvatars();

    // Stats
    const statsGrid = document.getElementById('about-page-stats-grid');
    const isStatsVisible = data.sectionsVisibility?.stats !== false && data.about?.showStats !== false;
    if (statsGrid) {
      statsGrid.style.display = isStatsVisible ? '' : 'none';
    }
    if (statsGrid && Array.isArray(about.stats)) {
      statsGrid.innerHTML = about.stats.map((s, idx) => {
        if (s.visible === false) return '';
        if (!((s.value && s.value.trim()) || (s.label && s.label.trim()))) return '';
        return `
        <div class="stat-card reveal-fade-up" data-stat-id="${s.id || idx}">
          <div class="stat-value" data-cms-path="about.stats.${idx}.value">${escapeHtml(s.value)}</div>
          <div class="stat-label" data-cms-path="about.stats.${idx}.label">${escapeHtml(s.label)}</div>
        </div>
      `;
      }).join('');
    }

    // Approach Section Header & Cards
    const appHeading = document.getElementById('about-approach-heading');
    if (appHeading) {
      appHeading.textContent = about.approachHeading || 'My Approach to Building';
    }
    const appSub = document.getElementById('about-approach-subheading');
    if (appSub) {
      appSub.textContent = about.approachSubheading || 'Bridging the chasm between design intent and production implementation with structure and speed.';
    }

    const approachGrid = document.getElementById('about-approach-grid');
    if (approachGrid && Array.isArray(about.approach)) {
      approachGrid.innerHTML = about.approach.map((app, idx) => `
        <div class="approach-card reveal-fade-up" data-approach-index="${idx}">
          <span class="approach-num">${escapeHtml(app.step || `0${idx + 1}`)}</span>
          <h3 class="approach-title" data-cms-path="about.approach.${idx}.title">${escapeHtml(app.title)}</h3>
          <p class="approach-desc" data-cms-path="about.approach.${idx}.description">${escapeHtml(app.description)}</p>
        </div>
      `).join('');
    }

    // Timeline (Experience & Education)
    const expHeading = document.getElementById('about-timeline-heading');
    if (expHeading && about) {
      expHeading.textContent = about.experienceHeading || 'Experience & Education';
    }
    const expSub = document.getElementById('about-timeline-subheading');
    if (expSub && about) {
      expSub.textContent = about.experienceSubheading || 'A progressive trajectory of architectural focus, team leadership, and craftsmanship in web development.';
    }

    const timelineContainer = document.getElementById('about-timeline-container');
    const timelineSection = document.getElementById('timeline-section') || (timelineContainer ? timelineContainer.closest('section') : null);
    const isTimelineVisible = about?.showTimeline !== false && data.sectionsVisibility?.timeline !== false;
    if (timelineSection) {
      timelineSection.style.display = isTimelineVisible ? 'block' : 'none';
    }
    if (timelineContainer && Array.isArray(about.timeline)) {
      timelineContainer.innerHTML = about.timeline.map((item, idx) => {
        if (item.visible === false) return '';
        if (!((item.role && item.role.trim()) || (item.company && item.company.trim()))) return '';
        return `
        <div class="timeline-item reveal-fade-up" data-timeline-index="${idx}">
          <div class="timeline-dot"></div>
          <div class="timeline-year" data-cms-path="about.timeline.${idx}.year">${escapeHtml(item.year)}</div>
          <h3 class="timeline-role" data-cms-path="about.timeline.${idx}.role">${escapeHtml(item.role)}</h3>
          <div class="timeline-company" data-cms-path="about.timeline.${idx}.company">${escapeHtml(item.company)}</div>
          <p class="timeline-desc" data-cms-path="about.timeline.${idx}.description">${escapeHtml(item.description)}</p>
        </div>
      `;
      }).join('');
    }
  }

  /* ==========================================================================
     SKILLS PAGE RENDERER
     ========================================================================== */
  function renderSkillsPage(data) {
    const { skills, toolsList } = data;

    // Skills Page Header
    const skillsHeading = document.getElementById('skills-page-heading');
    if (skillsHeading) {
      skillsHeading.textContent = data.skillsHeading || 'Skills & Technologies';
    }
    const skillsSubtitle = document.getElementById('skills-page-subtitle');
    if (skillsSubtitle) {
      skillsSubtitle.textContent = data.skillsSubtitle || 'A balanced spectrum of modern front-end engineering, interactive systems, design tokens, and performance diagnostics.';
    }

    // Development & Design Stack Header
    const stackHeading = document.getElementById('skills-stack-heading');
    if (stackHeading) {
      stackHeading.textContent = data.toolsStackHeading || 'Development & Design Stack';
    }
    const stackSubtitle = document.getElementById('skills-stack-subtitle');
    if (stackSubtitle) {
      stackSubtitle.textContent = data.toolsStackSubtitle || 'The software, build utilities, and platforms I rely on day-to-day to ship production software.';
    }

    const grid = document.getElementById('skills-page-grid');
    if (grid && Array.isArray(skills)) {
      grid.innerHTML = skills.map((group, idx) => {
        if (group.visible === false) return '';
        const proficiency = group.proficiency || 90;
        const iconHtml = group.icon ? `<span class="skill-category-icon" style="margin-right: 6px;">${escapeHtml(group.icon)}</span>` : '';

        return `
          <div class="skill-card reveal-fade-up" data-skill-id="${group.id || idx}">
            <h3 class="skill-category-title" data-cms-path="skills.${idx}.category">${iconHtml}${escapeHtml(group.category)}</h3>
            
            <div class="skill-bar-wrapper">
              <div class="skill-bar-header">
                <span>Proficiency</span>
                <span>${proficiency}%</span>
              </div>
              <div class="skill-progress-track">
                <div class="skill-progress-fill" style="width: ${proficiency}%;"></div>
              </div>
            </div>

            <div class="skill-tags">
              ${(group.items || []).map((i, iIdx) => `<span class="skill-pill" data-cms-path="skills.${idx}.items.${iIdx}">${escapeHtml(i)}</span>`).join('')}
            </div>
          </div>
        `;
      }).join('');
    }

    const toolsContainer = document.getElementById('tools-cloud-container');
    if (toolsContainer && Array.isArray(toolsList)) {
      toolsContainer.innerHTML = toolsList.map((tool, tIdx) => `
        <div class="tool-chip" data-cms-path="toolsList.${tIdx}">${escapeHtml(tool)}</div>
      `).join('');
    }
  }

  /* ==========================================================================
     PROJECTS PAGE RENDERER (Filterable)
     ========================================================================== */
  function renderProjectsPage(data) {
    const { projects, projectCategories, projectsPage } = data;
    if (!Array.isArray(projects)) return;

    // Header dynamic render
    const headingEl = document.getElementById('projects-page-heading');
    if (headingEl) {
      headingEl.textContent = projectsPage?.heading || data.projectsHeading || 'Selected Works';
    }
    const subtitleEl = document.getElementById('projects-page-subtitle');
    if (subtitleEl) {
      subtitleEl.textContent = projectsPage?.subtitle || data.projectsSubtitle || 'Real-world applications, reusable component architectures, and creative front-end experiments built with speed, accessibility, and precision.';
    }

    const visibleProjects = projects.filter(p => p.visible !== false);
    const dynamicCategories = ['All', ...new Set(visibleProjects.map(p => p.category).filter(Boolean))];
    const categories = dynamicCategories.length > 1 ? dynamicCategories : (projectCategories || ['All', 'Web Apps', 'Mobile Apps', 'Design Systems']);
    let activeCategory = 'All';
    let activeTag = '';
    let searchKeyword = '';

    const filterGroup = document.getElementById('project-filter-buttons');
    const grid = document.getElementById('projects-page-grid');
    const searchInput = document.getElementById('project-search-input');
    const searchClear = document.getElementById('project-search-clear');
    const activeTagBar = document.getElementById('active-tag-filter-container');

    function renderFilters() {
      if (!filterGroup) return;

      filterGroup.innerHTML = categories.map(cat => {
        const count = cat === 'All' 
          ? visibleProjects.length 
          : visibleProjects.filter(p => p.category === cat).length;

        return `
          <button class="filter-btn ${cat === activeCategory ? 'active' : ''}" data-cat="${escapeHtml(cat)}">
            ${escapeHtml(cat)} <span class="filter-badge-count">${count}</span>
          </button>
        `;
      }).join('');

      filterGroup.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          activeCategory = btn.getAttribute('data-cat');
          renderFilters();
          renderCards();
        });
      });
    }

    function renderActiveTagBar() {
      if (!activeTagBar) return;
      if (activeTag) {
        activeTagBar.style.display = 'flex';
        activeTagBar.innerHTML = `
          <span class="active-tag-chip">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>
            Filtered by: #${escapeHtml(activeTag)}
          </span>
          <button type="button" class="clear-tag-btn" id="btn-clear-active-tag">&times; Clear tag filter</button>
        `;
        const clearBtn = document.getElementById('btn-clear-active-tag');
        if (clearBtn) {
          clearBtn.addEventListener('click', () => {
            activeTag = '';
            renderActiveTagBar();
            renderCards();
          });
        }
      } else {
        activeTagBar.style.display = 'none';
        activeTagBar.innerHTML = '';
      }
    }

    function renderCards() {
      if (!grid) return;
      const visibleProjects = projects.filter(p => p.visible !== false);

      if (!visibleProjects.length) {
        grid.innerHTML = `
          <div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 60px 20px;">
            <div style="font-size: 2.8rem; margin-bottom: 14px;">📂</div>
            <h3 style="font-size: 1.25rem; margin-bottom: 8px; color: var(--text);">No public repositories found</h3>
            <p style="font-size: 0.9rem; max-width: 440px; margin: 0 auto 20px auto;">Whenever you create a new public repository on GitHub, it will appear here automatically.</p>
            <a href="https://github.com/yaminii-sahu" target="_blank" rel="noopener noreferrer" class="btn-outline">Visit GitHub Profile &rarr;</a>
          </div>
        `;
        return;
      }

      let filtered = visibleProjects;

      // 1. Category filter
      if (activeCategory !== 'All') {
        filtered = filtered.filter(p => p.category === activeCategory);
      }

      // 2. Tag filter
      if (activeTag) {
        filtered = filtered.filter(p => Array.isArray(p.tags) && p.tags.some(t => t.toLowerCase() === activeTag.toLowerCase()));
      }

      // 3. Search keyword filter
      if (searchKeyword) {
        filtered = filtered.filter(p => {
          const title = (p.title || '').toLowerCase();
          const summary = (p.summary || '').toLowerCase();
          const desc = (p.description || '').toLowerCase();
          const cat = (p.category || '').toLowerCase();
          const tags = (p.tags || []).join(' ').toLowerCase();
          return title.includes(searchKeyword) || summary.includes(searchKeyword) || desc.includes(searchKeyword) || cat.includes(searchKeyword) || tags.includes(searchKeyword);
        });
      }

      if (!filtered.length) {
        grid.innerHTML = `
          <div style="grid-column: 1 / -1; text-align: center; color: var(--text-muted); padding: 50px 20px;">
            <div style="font-size: 2.2rem; margin-bottom: 12px;">🔍</div>
            <h3 style="font-size: 1.15rem; margin-bottom: 8px; color: var(--text);">No matching projects found</h3>
            <p style="font-size: 0.875rem; margin-bottom: 20px;">Try adjusting your search keyword or clearing the active filters.</p>
            <button type="button" class="project-btn-pill primary" id="btn-reset-filters">Reset All Filters</button>
          </div>
        `;
        const resetBtn = document.getElementById('btn-reset-filters');
        if (resetBtn) {
          resetBtn.addEventListener('click', () => {
            activeCategory = 'All';
            activeTag = '';
            searchKeyword = '';
            if (searchInput) searchInput.value = '';
            if (searchClear) searchClear.style.display = 'none';
            renderFilters();
            renderActiveTagBar();
            renderCards();
          });
        }
        return;
      }

      grid.innerHTML = filtered.map((proj, idx) => renderInteractiveCardHtml(proj, idx, true, activeTag)).join('');

      // Attach 3D tilt, Quick View, and Tag interaction
      initProject3DTilt();
      initProjectQuickView(projects);
      initTagExpansion();

      // Clickable tag filtering
      grid.querySelectorAll('.tag-pill.interactive-tag').forEach(tagBtn => {
        tagBtn.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          const clickedTag = tagBtn.getAttribute('data-tag');
          if (activeTag.toLowerCase() === clickedTag.toLowerCase()) {
            activeTag = '';
          } else {
            activeTag = clickedTag;
          }
          renderActiveTagBar();
          renderCards();
        });
      });
    }

    // Attach Search Input Handlers
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        searchKeyword = e.target.value.trim().toLowerCase();
        if (searchClear) {
          searchClear.style.display = searchKeyword ? 'flex' : 'none';
        }
        renderCards();
      });
    }

    if (searchClear) {
      searchClear.addEventListener('click', () => {
        if (searchInput) searchInput.value = '';
        searchKeyword = '';
        searchClear.style.display = 'none';
        renderCards();
      });
    }

    renderFilters();
    renderActiveTagBar();
    renderCards();
  }

  /* ==========================================================================
     PROJECT DETAIL PAGE RENDERER (project.html?id=...)
     ========================================================================== */
  function renderProjectDetailPage(data) {
    const container = document.getElementById('project-detail-content');
    if (!container || !Array.isArray(data.projects)) return;

    const params = new URLSearchParams(window.location.search);
    const projId = params.get('id');

    // Find by ID or fallback to first project
    const project = data.projects.find(p => p.id === projId) || data.projects[0];

    if (!project) {
      container.innerHTML = `
        <div style="text-align: center; padding: 60px 0;">
          <h2 class="section-title">Project Not Found</h2>
          <p class="section-subtitle">The requested project could not be located.</p>
          <a href="./projects.html" class="btn-primary" style="margin-top: 20px;">Browse All Projects</a>
        </div>
      `;
      return;
    }

    // Set page title dynamically
    document.title = `${project.title} — Case Study | Yamini Sahu`;

    container.innerHTML = `
      <div class="reveal-fade-up">
        <span class="hero-badge">${escapeHtml(project.category || 'Featured Work')}</span>
        <h1 class="hero-title" style="margin-bottom: 16px;">${escapeHtml(project.title)}</h1>
        <p class="hero-tagline" style="max-width: 800px; margin-bottom: 24px;">
          ${escapeHtml(project.summary || project.description)}
        </p>

        <!-- Project Meta Strip -->
        <div class="project-detail-meta">
          <div class="project-meta-item">
            <div class="meta-label">Client / Context</div>
            <div class="meta-val">${escapeHtml(project.client || 'Proprietary Project')}</div>
          </div>
          <div class="project-meta-item">
            <div class="meta-label">Role</div>
            <div class="meta-val">${escapeHtml(project.role || 'Frontend Engineer')}</div>
          </div>
          <div class="project-meta-item">
            <div class="meta-label">Year</div>
            <div class="meta-val">${escapeHtml(project.year || '2024')}</div>
          </div>
          <div class="project-meta-item">
            <div class="meta-label">Live Product</div>
            <div class="meta-val">
              ${(project.liveUrl || project.demoUrl) ? `<a href="${project.liveUrl || project.demoUrl}" target="_blank" rel="noopener noreferrer" style="color: var(--accent);">Visit Site &nearr;</a>` : 'Internal Platform'}
            </div>
          </div>
        </div>

        <!-- Featured Project Hero Screenshot -->
        <div class="profile-card" style="max-width: 100%; aspect-ratio: 16 / 9; margin-bottom: 50px;">
          <img src="${project.image || '/assets/project-1.svg'}" alt="${escapeHtml(project.title)}" class="profile-img" style="filter: none;">
        </div>

        <!-- Narrative & Challenges Layout -->
        <div class="project-detail-grid">
          <div>
            <h2 style="font-size: 1.5rem; margin-bottom: 16px; color: var(--text);">Project Overview</h2>
            <p class="project-full-desc">${escapeHtml(project.description)}</p>

            ${project.challenges ? `
              <div class="project-challenge-box">
                <h3 style="font-size: 1.15rem; color: var(--text); margin-bottom: 8px;">The Engineering Challenge</h3>
                <p style="font-size: 0.9375rem; color: var(--text-muted); line-height: 1.6;">${escapeHtml(project.challenges)}</p>
              </div>
            ` : ''}

            ${project.solution ? `
              <div class="project-challenge-box" style="border-left: 3px solid var(--accent);">
                <h3 style="font-size: 1.15rem; color: var(--text); margin-bottom: 8px;">Architectural Solution</h3>
                <p style="font-size: 0.9375rem; color: var(--text-muted); line-height: 1.6;">${escapeHtml(project.solution)}</p>
              </div>
            ` : ''}
          </div>

          <!-- Sidebar Tags & Action Links -->
          <div>
            <div class="contact-info-card">
              <div>
                <h3 style="font-size: 1.15rem; margin-bottom: 14px; color: var(--text);">Technologies Deployed</h3>
                <div class="tag-pills" style="margin-bottom: 24px;">
                  ${(project.tags || []).map(t => `<span class="tag-pill">${escapeHtml(t)}</span>`).join('')}
                </div>
              </div>

              <div style="display: flex; flex-direction: column; gap: 10px;">
                ${(project.liveUrl || project.demoUrl) ? `
                  <a href="${project.liveUrl || project.demoUrl}" target="_blank" rel="noopener noreferrer" class="btn-primary" style="width: 100%; text-align: center;">
                    Launch Live Demo &nearr;
                  </a>
                ` : ''}
                ${project.githubUrl ? `
                  <a href="${project.githubUrl}" target="_blank" rel="noopener noreferrer" class="btn-outline" style="width: 100%; text-align: center;">
                    Inspect Source on GitHub
                  </a>
                ` : ''}
              </div>
            </div>
          </div>
        </div>

      </div>
    `;
  }

  /* ==========================================================================
     CONTACT PAGE RENDERER
     ========================================================================== */
  function renderContactPage(data) {
    const { contact, profile } = data;
    if (!contact) return;

    setText('contact-heading', contact.heading || "Let's Talk");
    setText('contact-subheading', contact.subheading || '');
    setText('contact-email', contact.email || profile?.socialLinks?.email || '');
    setText('contact-location', contact.location || '');

    const socialsRow = document.getElementById('contact-socials-row');
    if (socialsRow && profile?.socialLinks) {
      socialsRow.innerHTML = `
        <a href="${profile.socialLinks.github || '#'}" target="_blank" rel="noopener" class="social-icon-btn" aria-label="GitHub">
          <svg viewBox="0 0 24 24"><path d="M12 2A10 10 0 0 0 2 12c0 4.42 2.87 8.17 6.84 9.5.5.08.66-.23.66-.5v-1.69c-2.77.6-3.36-1.34-3.36-1.34-.46-1.16-1.11-1.47-1.11-1.47-.91-.62.07-.6.07-.6 1 .07 1.53 1.03 1.53 1.03.87 1.52 2.34 1.07 2.91.83.1-.65.35-1.09.63-1.34-2.22-.25-4.55-1.11-4.55-4.92 0-1.11.38-2 1.03-2.71-.1-.25-.45-1.29.1-2.64 0 0 .84-.27 2.75 1.02.79-.22 1.65-.33 2.5-.33.85 0 1.71.11 2.5.33 1.91-1.29 2.75-1.02 2.75-1.02.55 1.35.2 2.39.1 2.64.65.71 1.03 1.6 1.03 2.71 0 3.82-2.34 4.66-4.57 4.91.36.31.69.92.69 1.85V21c0 .27.16.59.67.5C19.14 20.16 22 14.42 22 12A10 10 0 0 0 12 2z"/></svg>
        </a>
        <a href="${profile.socialLinks.linkedin || '#'}" target="_blank" rel="noopener" class="social-icon-btn" aria-label="LinkedIn">
          <svg viewBox="0 0 24 24"><path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5v-5.3a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.2V10.9H6.46M7.83 6.45a1.64 1.64 0 1 0 0 3.28 1.64 1.64 0 0 0 0-3.28z"/></svg>
        </a>
        <a href="${profile.socialLinks.instagram || '#'}" target="_blank" rel="noopener noreferrer" class="social-icon-btn" aria-label="Instagram">
          <svg viewBox="0 0 24 24"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>
        </a>
        <a href="${profile.socialLinks.x || profile.socialLinks.twitter || 'https://x.com/YaminiiSahu'}" target="_blank" rel="noopener noreferrer" class="social-icon-btn" aria-label="X (formerly Twitter)">
          <svg viewBox="0 0 24 24"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
        </a>
      `;
    }

    setupContactForm();
  }

  function setupContactForm() {
    const form = document.getElementById('contact-form');
    const statusEl = document.getElementById('contact-form-status');
    const submitBtn = document.getElementById('contact-submit-btn');
    if (!form || !statusEl || !submitBtn) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = form.name.value.trim();
      const email = form.email.value.trim();
      const subject = form.subject.value.trim();
      const message = form.message.value.trim();

      if (!name || !email || !message) {
        statusEl.className = 'form-status error';
        statusEl.textContent = 'Please fill out all required fields.';
        return;
      }

      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span>Sending...</span>';
      statusEl.textContent = '';
      statusEl.className = 'form-status';

      try {
        const response = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, subject, message })
        });
        const result = await response.json();

        if (response.ok && result.success) {
          statusEl.className = 'form-status success';
          statusEl.textContent = result.message || 'Message sent successfully!';
          form.reset();
        } else {
          statusEl.className = 'form-status error';
          statusEl.textContent = result.error || 'Failed to send message.';
        }
      } catch (err) {
        statusEl.className = 'form-status error';
        statusEl.textContent = 'Network error. Please try again.';
      } finally {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<span>Send Message</span>';
      }
    });
  }

  function setText(id, text) {
    const el = document.getElementById(id);
    if (el) el.textContent = text;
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

  function showSiteToast(message, type = 'info') {
    let container = document.getElementById('site-toast-container');
    if (!container) {
      container = document.getElementById('cms-toast-container');
    }
    if (!container) {
      container = document.createElement('div');
      container.id = 'site-toast-container';
      container.className = 'cms-toast-container';
      document.body.appendChild(container);
    }

    const toast = document.createElement('div');
    toast.className = `cms-toast ${type}`;
    const icon = type === 'success' ? '✅' : (type === 'error' ? '❌' : '📄');
    toast.innerHTML = `<span style="font-size: 1.15rem; display: flex; align-items: center;">${icon}</span><span>${escapeHtml(message)}</span>`;
    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
      setTimeout(() => toast.remove(), 250);
    }, 4000);
  }

  /**
   * Transforms document URLs (e.g. Google Drive / Dropbox share links) into embeddable iframe preview URLs
   */
  function getEmbeddableDocumentUrl(rawUrl, docName = '') {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    if (trimmed.startsWith('/api/document/preview')) return trimmed;
    const nameParam = docName ? `&name=${encodeURIComponent(docName)}` : '';
    return `/api/document/preview?url=${encodeURIComponent(trimmed)}${nameParam}`;
  }

  function getDocumentDownloadUrl(rawUrl, docName = '') {
    if (!rawUrl || typeof rawUrl !== 'string') return '#';
    const trimmed = rawUrl.trim();
    if (trimmed.startsWith('/api/document/download')) return trimmed;
    const nameParam = docName ? `&name=${encodeURIComponent(docName)}` : '';
    return `/api/document/download?url=${encodeURIComponent(trimmed)}${nameParam}`;
  }

  /**
   * In-Page Document Viewer Modal (Resume & CV Preview)
   */
  function openDocumentViewer(options = {}) {
    // If running inside an iframe (e.g. CMS preview), delegate to top-level window so modal opens across full screen
    if (window.top && window.top !== window) {
      try {
        if (typeof window.top.openDocumentViewer === 'function') {
          return window.top.openDocumentViewer(options);
        }
      } catch (_) {}
    }

    const {
      title = 'Document Preview',
      subtitle = 'In-Page Document Viewer',
      icon = '📄',
      url = '',
      downloadName = 'document.pdf'
    } = options;

    if (!url || url === '#' || url === 'javascript:void(0)') {
      showSiteToast('Document URL has not been provided yet.', 'info');
      return;
    }

    let modal = document.getElementById('doc-viewer-modal');
    if (!modal) {
      modal = document.createElement('div');
      modal.id = 'doc-viewer-modal';
      modal.className = 'doc-viewer-backdrop';
      modal.setAttribute('aria-hidden', 'true');
      modal.innerHTML = `
        <div class="doc-viewer-dialog" role="dialog" aria-modal="true" aria-labelledby="doc-viewer-title">
          <div class="doc-viewer-header">
            <div class="doc-viewer-title-box">
              <span class="doc-viewer-icon" id="doc-viewer-icon">📄</span>
              <div>
                <h3 class="doc-viewer-title" id="doc-viewer-title">Document Preview</h3>
                <span class="doc-viewer-subtitle" id="doc-viewer-subtitle">In-Page Viewer</span>
              </div>
            </div>
            <div class="doc-viewer-actions">
              <a href="#" class="doc-viewer-btn" id="doc-viewer-download-btn" download>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
                  <polyline points="7 10 12 15 17 10"></polyline>
                  <line x1="12" y1="15" x2="12" y2="3"></line>
                </svg>
                <span>Download</span>
              </a>
              <a href="#" class="doc-viewer-btn doc-viewer-btn-icon" id="doc-viewer-open-external-btn" target="_blank" rel="noopener noreferrer" title="Open preview in dedicated tab">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"></path>
                  <polyline points="15 3 21 3 21 9"></polyline>
                  <line x1="10" y1="14" x2="21" y2="3"></line>
                </svg>
              </a>
              <button class="doc-viewer-close-btn" id="doc-viewer-close-btn" aria-label="Close document preview (Esc)">&times;</button>
            </div>
          </div>
          <div class="doc-viewer-body">
            <div class="doc-viewer-loader" id="doc-viewer-loader">
              <div class="doc-viewer-spinner"></div>
              <span>Loading document preview...</span>
            </div>
            <iframe id="doc-viewer-iframe" class="doc-viewer-iframe" title="Document Viewer" src="about:blank"></iframe>
          </div>
          <div class="doc-viewer-footer">
            <span class="doc-viewer-hint">Press <kbd>Esc</kbd> or click outside to close preview</span>
            <a href="#" class="doc-viewer-fallback-link" id="doc-viewer-fallback-link" download>
              Direct Download &darr;
            </a>
          </div>
        </div>
      `;
      document.body.appendChild(modal);
    }

    const titleEl = document.getElementById('doc-viewer-title');
    const subtitleEl = document.getElementById('doc-viewer-subtitle');
    const iconEl = document.getElementById('doc-viewer-icon');
    const iframeEl = document.getElementById('doc-viewer-iframe');
    const loaderEl = document.getElementById('doc-viewer-loader');
    const downloadBtn = document.getElementById('doc-viewer-download-btn');
    const externalBtn = document.getElementById('doc-viewer-open-external-btn');
    const fallbackLink = document.getElementById('doc-viewer-fallback-link');
    const closeBtn = document.getElementById('doc-viewer-close-btn');

    if (titleEl) titleEl.textContent = title;
    if (subtitleEl) subtitleEl.textContent = subtitle;
    if (iconEl) iconEl.textContent = icon;

    const embedUrl = getEmbeddableDocumentUrl(url, downloadName);
    const downloadUrl = getDocumentDownloadUrl(url, downloadName);

    if (downloadBtn) {
      downloadBtn.href = downloadUrl;
      downloadBtn.setAttribute('download', downloadName);
      downloadBtn.title = `Download ${downloadName}`;
    }

    if (externalBtn) {
      externalBtn.href = embedUrl;
    }

    if (fallbackLink) {
      fallbackLink.href = downloadUrl;
      fallbackLink.setAttribute('download', downloadName);
      fallbackLink.innerHTML = `Click here to download <strong>${escapeHtml(downloadName)}</strong> directly &darr;`;
    }

    if (loaderEl) loaderEl.classList.remove('hidden');

    if (iframeEl) {
      iframeEl.onload = function() {
        if (loaderEl) loaderEl.classList.add('hidden');
      };
      iframeEl.onerror = function() {
        if (loaderEl) loaderEl.classList.add('hidden');
      };
      // Reset first then assign embed URL
      iframeEl.src = embedUrl;
    }

    // Always move modal to end of body to ensure highest stacking order
    document.body.appendChild(modal);
    modal.style.zIndex = '99999999';
    modal.classList.add('active');
    modal.setAttribute('aria-hidden', 'false');
    document.body.style.overflow = 'hidden';

    if (closeBtn) {
      closeBtn.onclick = closeDocumentViewer;
    }

    modal.onclick = function(e) {
      if (e.target === modal) {
        closeDocumentViewer();
      }
    };
  }

  function closeDocumentViewer() {
    if (window.top && window.top !== window) {
      try {
        if (typeof window.top.closeDocumentViewer === 'function') {
          return window.top.closeDocumentViewer();
        }
      } catch (_) {}
    }

    const modal = document.getElementById('doc-viewer-modal');
    if (!modal) return;
    modal.classList.remove('active');
    modal.setAttribute('aria-hidden', 'true');
    if (!document.body.classList.contains('cms-studio-open')) {
      document.body.style.overflow = '';
    }
    const iframeEl = document.getElementById('doc-viewer-iframe');
    if (iframeEl) {
      iframeEl.src = 'about:blank';
    }
  }

  // Keyboard shortcut: Esc to close viewer
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const modal = document.getElementById('doc-viewer-modal');
      if (modal && modal.classList.contains('active')) {
        e.stopPropagation();
        closeDocumentViewer();
      }
    }
  });

  window.showSiteToast = showSiteToast;
  window.renderPortfolio = renderPage;
  window.openDocumentViewer = openDocumentViewer;
  window.closeDocumentViewer = closeDocumentViewer;
  window.getEmbeddableDocumentUrl = getEmbeddableDocumentUrl;
  window.getDocumentDownloadUrl = getDocumentDownloadUrl;

})();
