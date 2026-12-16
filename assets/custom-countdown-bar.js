/*
 * Custom: Valentine's Sale countdown bar (Asana task 1221516671742554).
 * Rendered by sections/custom-countdown-bar.liquid. Loaded with `defer`.
 *
 * - The end moment comes from an absolute ISO 8601 timestamp WITH a timezone
 *   offset (e.g. 2027-02-14T23:59:00+05:30), so every visitor timezone counts
 *   down to the same instant. Liquid 'now' is not used (pages can be cached).
 * - The bar is rendered with the `hidden` attribute and only revealed when the
 *   end moment is valid and still in the future. It hides itself (and clears its
 *   timers) when the countdown reaches zero.
 * - Pure helpers (parseEndTime, getRemaining, formatRemaining) are exported for
 *   Node unit tests when `module` exists; in the browser nothing is global.
 */
(function () {
  'use strict';

  // Date + time, optional seconds/milliseconds, and a REQUIRED offset (Z or +HH:MM / -HH:MM).
  var ISO_WITH_OFFSET =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|([+-])(\d{2}):(\d{2}))$/;

  /**
   * Parses the timestamp without relying on browser-specific Date.parse behaviour.
   * Impossible dates (e.g. 2027-02-30) and timestamps without an offset are rejected.
   * @param {unknown} value
   * @returns {number|null} epoch milliseconds, or null when missing/invalid
   */
  function parseEndTime(value) {
    if (typeof value !== 'string') return null;
    var m = ISO_WITH_OFFSET.exec(value.trim());
    if (!m) return null;
    var year = +m[1];
    var month = +m[2];
    var day = +m[3];
    var hour = +m[4];
    var minute = +m[5];
    var second = m[6] ? +m[6] : 0;
    var millis = m[7] ? +(m[7] + '00').slice(0, 3) : 0;
    var offsetMinutes = 0;
    if (m[8] !== 'Z') {
      var offH = +m[10];
      var offM = +m[11];
      if (offH > 23 || offM > 59) return null;
      offsetMinutes = (m[9] === '-' ? -1 : 1) * (offH * 60 + offM);
    }
    if (hour > 23 || minute > 59 || second > 59) return null;
    var wallClock = Date.UTC(year, month - 1, day, hour, minute, second, millis);
    var check = new Date(wallClock);
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
    var ms = wallClock - offsetMinutes * 60000;
    return isFinite(ms) ? ms : null;
  }

  /**
   * Remaining time, rounded up to whole seconds. Returns null when the end
   * moment has been reached or passed, so negative values are never produced.
   * @param {number} endMs
   * @param {number} nowMs
   */
  function getRemaining(endMs, nowMs) {
    var diff = endMs - nowMs;
    if (!isFinite(diff) || diff <= 0) return null;
    var total = Math.ceil(diff / 1000);
    return {
      total: total,
      days: Math.floor(total / 86400),
      hours: Math.floor((total % 86400) / 3600),
      minutes: Math.floor((total % 3600) / 60),
      seconds: total % 60
    };
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  /** "{d}d {HH}h {MM}m {SS}s" - days unpadded, the rest padded to 2 digits. */
  function formatRemaining(r) {
    return r.days + 'd ' + pad2(r.hours) + 'h ' + pad2(r.minutes) + 'm ' + pad2(r.seconds) + 's';
  }

  if (typeof module === 'object' && module && module.exports) {
    module.exports = { parseEndTime: parseEndTime, getRemaining: getRemaining, formatRemaining: formatRemaining };
  }

  if (typeof window === 'undefined' || !window.customElements || typeof HTMLElement === 'undefined') return;

  /** Re-sync --header-height / --header-group-height after the bar is shown or hidden. */
  function refreshHeaderHeights() {
    try {
      import('@theme/utilities')
        .then(function (utilities) {
          if (utilities && typeof utilities.updateAllHeaderCustomProperties === 'function') {
            utilities.updateAllHeaderCustomProperties();
          }
        })
        .catch(function () {});
    } catch (error) {
      /* ignore: header.js ResizeObserver still updates the group height */
    }
  }

  class CustomCountdownBar extends HTMLElement {
    connectedCallback() {
      this.start();
    }

    disconnectedCallback() {
      this.stop();
    }

    start() {
      this.stop();
      this.endMs = parseEndTime(this.getAttribute('data-end'));
      this.timeEl = this.querySelector('[data-countdown-time]');

      if (this.endMs === null || !this.timeEl || !this.tick()) {
        this.hide();
        return;
      }

      this.show();
      // Align ticks to the end moment's second boundary, then update every second.
      var self = this;
      var offset = (this.endMs - Date.now()) % 1000;
      this.alignTimeout = window.setTimeout(function () {
        self.alignTimeout = null;
        if (!self.tick()) return;
        self.interval = window.setInterval(function () {
          self.tick();
        }, 1000);
      }, offset > 0 ? offset + 20 : 1000);
    }

    stop() {
      if (this.alignTimeout) window.clearTimeout(this.alignTimeout);
      if (this.interval) window.clearInterval(this.interval);
      this.alignTimeout = null;
      this.interval = null;
    }

    /** @returns {boolean} true while the countdown is still running */
    tick() {
      var remaining = this.endMs === null ? null : getRemaining(this.endMs, Date.now());
      if (!remaining || !this.timeEl) {
        this.stop();
        this.hide();
        return false;
      }
      var text = formatRemaining(remaining);
      if (this.timeEl.textContent !== text) this.timeEl.textContent = text;
      return true;
    }

    show() {
      if (this.hidden) {
        this.hidden = false;
        refreshHeaderHeights();
      }
    }

    hide() {
      if (!this.hidden) {
        this.hidden = true;
        refreshHeaderHeights();
      }
    }
  }

  if (!window.customElements.get('custom-countdown-bar')) {
    window.customElements.define('custom-countdown-bar', CustomCountdownBar);
  }

  // Theme editor: stop timers when a section is removed/re-rendered, restart on load.
  // (connectedCallback/disconnectedCallback also cover this; listeners are registered once.)
  if (!window.__customCountdownBarEditorEvents) {
    window.__customCountdownBarEditorEvents = true;
    document.addEventListener('shopify:section:unload', function (event) {
      var target = event.target;
      if (!(target instanceof Element)) return;
      target.querySelectorAll('custom-countdown-bar').forEach(function (bar) {
        if (typeof bar.stop === 'function') bar.stop();
      });
    });
    document.addEventListener('shopify:section:load', function (event) {
      var target = event.target;
      if (!(target instanceof Element)) return;
      target.querySelectorAll('custom-countdown-bar').forEach(function (bar) {
        if (bar.isConnected && typeof bar.start === 'function') bar.start();
      });
    });
  }
})();
