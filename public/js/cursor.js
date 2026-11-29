/**
 * Radiant Glow Cursor Effect
 * Smooth, performant radial glow following the mouse cursor with subtle idle fading.
 * Features presets: OFF, SUBTLE, MEDIUM (default), STRONG.
 * Controls: size, opacity, blur, color, intensity preset.
 * Performance: transform3d, passive event listeners, pointer-events: none.
 * Disabled on touch/mobile devices without fine pointing devices.
 */
(function () {
  'use strict';

  // Disable on touch devices and devices without a fine mouse pointer, or if reduced motion is requested
  const isTouchOrCoarse = 
    ('ontouchstart' in window) ||
    (navigator.maxTouchPoints > 0) ||
    (window.matchMedia && window.matchMedia('(hover: none) or (pointer: coarse)').matches);

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Preset definitions with reduced, elegant aura radius (100px - 150px)
  const PRESETS = {
    OFF: { enabled: false, opacity: 0 },
    SUBTLE: { enabled: true, size: 200, opacity: 0.32, blur: 28 }, // radius 100px
    MEDIUM: { enabled: true, size: 250, opacity: 0.45, blur: 35 }, // radius 125px (default)
    STRONG: { enabled: true, size: 300, opacity: 0.60, blur: 42 }  // radius 150px
  };

  if (isTouchOrCoarse || prefersReducedMotion) {
    // Provide safe no-op export for touch and reduced-motion devices
    window.CursorGlow = {
      init: function () {},
      updateSettings: function () {},
      updateColor: function () {},
      PRESETS: PRESETS
    };
    return;
  }

  let glowEl = null;
  let mouseX = -9999;
  let mouseY = -9999;
  let currentX = -9999;
  let currentY = -9999;
  let isVisible = false;
  let idleTimeout = null;

  function initCursorGlow() {
    if (glowEl || document.getElementById('cursor-glow')) return;

    glowEl = document.createElement('div');
    glowEl.id = 'cursor-glow';
    glowEl.className = 'cursor-glow';
    glowEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(glowEl);

    // Initial setup from portfolioData or MEDIUM default
    applyStoredSettings();

    // Mouse listeners with passive flag for high-FPS smoothness
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    document.addEventListener('mouseenter', () => {
      isVisible = true;
      if (glowEl) {
        const op = getComputedGlowOpacity();
        glowEl.style.opacity = op > 0 ? op.toString() : '0';
      }
    }, { passive: true });

    document.addEventListener('mouseleave', () => {
      isVisible = false;
      if (glowEl) glowEl.style.opacity = '0';
    }, { passive: true });

    // Start 60fps render loop
    requestAnimationFrame(renderLoop);
  }

  function getComputedGlowOpacity() {
    const raw = getComputedStyle(document.documentElement).getPropertyValue('--cursor-glow-opacity');
    const val = parseFloat(raw);
    return isNaN(val) ? 0.45 : val;
  }

  function onMouseMove(e) {
    mouseX = e.clientX;
    mouseY = e.clientY;

    if (!isVisible) {
      isVisible = true;
      currentX = mouseX;
      currentY = mouseY;
    }

    if (glowEl) {
      const targetOp = getComputedGlowOpacity();
      glowEl.style.opacity = targetOp > 0 ? targetOp.toString() : '0';
    }

    // Gentle fade down when cursor stops moving for > 1.6s
    clearTimeout(idleTimeout);
    idleTimeout = setTimeout(() => {
      if (glowEl && isVisible) {
        const baseOp = getComputedGlowOpacity();
        glowEl.style.opacity = (baseOp * 0.35).toFixed(2);
      }
    }, 1600);
  }

  function renderLoop() {
    if (isVisible && glowEl) {
      // Smooth lerp (linear interpolation) for jitter-free fluid movement
      const ease = 0.18;
      currentX += (mouseX - currentX) * ease;
      currentY += (mouseY - currentY) * ease;

      glowEl.style.transform = `translate3d(${currentX}px, ${currentY}px, 0)`;
    }

    requestAnimationFrame(renderLoop);
  }

  function applyStoredSettings() {
    const theme = window.portfolioData?.theme;
    if (theme?.cursorGlow) {
      updateSettings(theme.cursorGlow);
    } else {
      updateSettings({
        preset: 'MEDIUM',
        enabled: theme?.cursorGlowEnabled !== false,
        color: theme?.cursorGlowColor || '#e7d5ef',
        size: 250,
        opacity: 0.45,
        blur: 35
      });
    }
  }

  /**
   * Live settings update from CMS without page refresh
   */
  function updateSettings(cfg = {}) {
    const presetKey = (cfg.preset || 'MEDIUM').toUpperCase();
    const presetVals = PRESETS[presetKey] || PRESETS.MEDIUM;

    const enabled = cfg.enabled !== undefined ? cfg.enabled : presetVals.enabled;
    const color = cfg.color || '#e7d5ef';
    const size = cfg.size || presetVals.size || 250;
    const opacity = typeof cfg.opacity === 'number' ? cfg.opacity : presetVals.opacity;
    const blur = cfg.blur || presetVals.blur || 35;

    const root = document.documentElement;
    root.style.setProperty('--cursor-glow-color', color);
    root.style.setProperty('--cursor-glow-size', `${size}px`);
    root.style.setProperty('--cursor-glow-opacity', enabled ? opacity.toString() : '0');
    root.style.setProperty('--cursor-glow-blur', `${blur}px`);

    if (glowEl) {
      glowEl.style.display = enabled && opacity > 0 ? 'block' : 'none';
      if (isVisible) {
        glowEl.style.opacity = enabled ? opacity.toString() : '0';
      }
    }
  }

  /**
   * Backward-compatible helper
   */
  function updateCursorColor(customColor, enabled) {
    const theme = window.portfolioData?.theme || {};
    const existing = theme.cursorGlow || {};
    updateSettings({
      ...existing,
      color: customColor || existing.color || theme.cursorGlowColor || '#e7d5ef',
      enabled: enabled !== undefined ? enabled : (theme.cursorGlowEnabled !== false)
    });
  }

  document.addEventListener('DOMContentLoaded', initCursorGlow);

  window.CursorGlow = {
    init: initCursorGlow,
    updateSettings: updateSettings,
    updateColor: updateCursorColor,
    PRESETS: PRESETS
  };
})();
