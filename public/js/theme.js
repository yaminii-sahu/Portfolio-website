/**
 * Theme Engine: Light & Dark Mode Management
 * Handles localStorage persistence, OS preference listening,
 * smooth 0.3s transition class management, and theme button updates.
 */

(function () {
  'use strict';

  const STORAGE_KEY = 'portfolio_theme';

  // Sun & Moon inline SVG icons
  const SUN_ICON = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="5"></circle>
      <line x1="12" y1="1" x2="12" y2="3"></line>
      <line x1="12" y1="21" x2="12" y2="23"></line>
      <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
      <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
      <line x1="1" y1="12" x2="3" y2="12"></line>
      <line x1="21" y1="12" x2="23" y2="12"></line>
      <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
      <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
    </svg>
  `;

  const MOON_ICON = `
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
    </svg>
  `;

  // Get effective theme (localStorage -> CMS default -> system preference)
  function getEffectiveTheme() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') {
      return saved;
    }

    // Check CMS preference if available
    if (window.portfolioData && window.portfolioData.theme) {
      const def = window.portfolioData.theme.defaultTheme;
      if (def === 'dark' || def === 'light') return def;
    }

    // Default to OS system preference
    if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
      return 'light';
    }
    return 'dark';
  }

  // Apply theme to document
  function applyTheme(theme, animate = false) {
    if (animate) {
      document.documentElement.classList.add('theme-transitioning');
      window.setTimeout(() => {
        document.documentElement.classList.remove('theme-transitioning');
      }, 350);
    }

    document.documentElement.setAttribute('data-theme', theme);
    updateToggleButtons(theme);
    applyDynamicAccents(theme);

    if (typeof window.updateThemeAvatars === 'function') {
      window.updateThemeAvatars(theme);
    }
  }

  // Toggle between dark and light
  function toggleTheme() {
    const current = document.documentElement.getAttribute('data-theme') || 'dark';
    const next = current === 'dark' ? 'light' : 'dark';
    localStorage.setItem(STORAGE_KEY, next);
    applyTheme(next, true);
  }

  // Update theme toggle buttons in UI
  function updateToggleButtons(theme) {
    const buttons = document.querySelectorAll('.theme-toggle-btn');
    buttons.forEach(btn => {
      // In dark mode, show sun icon (to switch to light); in light mode, show moon icon
      btn.innerHTML = theme === 'dark' ? SUN_ICON : MOON_ICON;
      btn.setAttribute('aria-pressed', theme === 'light' ? 'true' : 'false');
      btn.setAttribute('aria-label', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
      btn.title = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    });
  }

  // Apply custom accents from CMS
  function applyDynamicAccents(theme) {
    if (!window.portfolioData || !window.portfolioData.theme) return;
    const { accentColorDark, accentColorLight } = window.portfolioData.theme;

    if (theme === 'dark' && accentColorDark) {
      document.documentElement.style.setProperty('--accent', accentColorDark);
    } else if (theme === 'light' && accentColorLight) {
      document.documentElement.style.setProperty('--accent', accentColorLight);
    }
  }

  // Listen to OS system preference change
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
      // Only adapt if user hasn't explicitly set their own preference in localStorage
      if (!localStorage.getItem(STORAGE_KEY)) {
        applyTheme(e.matches ? 'dark' : 'light', true);
      }
    });
  }

  // Initialize on page load
  document.addEventListener('DOMContentLoaded', () => {
    const currentTheme = document.documentElement.getAttribute('data-theme') || getEffectiveTheme();
    applyTheme(currentTheme, false);

    // Event delegation for theme toggle buttons
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('.theme-toggle-btn');
      if (btn) {
        e.preventDefault();
        toggleTheme();
      }
    });
  });

  // Export to window
  window.ThemeEngine = {
    getEffectiveTheme,
    applyTheme,
    toggleTheme,
    applyDynamicAccents
  };

})();
