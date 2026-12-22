/**
 * Countdown bar (Valentine's sale) - custom element <countdown-bar>.
 * Vanilla JS, no dependencies. Loaded with "defer" from sections/countdown-bar.liquid.
 *
 * The bar is rendered with the "hidden" attribute. It is only revealed when the
 * configured end moment (ISO 8601 with timezone offset) is valid and still in the future.
 * When the remaining time reaches zero the bar hides itself without a reload.
 *
 * The pure logic (parseEndDate, getRemaining, padUnit, msUntilNextTick, formatAccessible)
 * is exported for Node unit tests when "module" exists.
 */
(function () {
  'use strict';

  // ISO 8601 date-time WITH a mandatory offset ("Z", "+05:30", "+0530").
  // Without an offset the moment would depend on the visitor's timezone, so it is rejected.
  var ISO_WITH_OFFSET =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:?\d{2})$/;

  /**
   * @param {unknown} value
   * @returns {number} epoch milliseconds, or NaN when empty/invalid/without offset
   */
  function parseEndDate(value) {
    if (typeof value !== 'string') return NaN;
    var match = ISO_WITH_OFFSET.exec(value.trim());
    if (!match) return NaN;

    var year = Number(match[1]);
    var month = Number(match[2]);
    var day = Number(match[3]);
    var hour = Number(match[4]);
    var minute = Number(match[5]);
    var second = match[6] ? Number(match[6]) : 0;
    var millis = match[7] ? Number((match[7] + '00').slice(0, 3)) : 0;
    var zone = match[8];

    if (month < 1 || month > 12 || day < 1 || hour > 23 || minute > 59 || second > 59) return NaN;

    var offsetMinutes = 0;
    if (zone !== 'Z') {
      var sign = zone.charAt(0) === '-' ? -1 : 1;
      var digits = zone.slice(1).replace(':', '');
      var offH = Number(digits.slice(0, 2));
      var offM = Number(digits.slice(2, 4));
      if (offH > 14 || offM > 59) return NaN;
      offsetMinutes = sign * (offH * 60 + offM);
    }

    var utc = Date.UTC(year, month - 1, day, hour, minute, second, millis);
    // Reject impossible calendar dates such as 2027-02-30 (Date.UTC would roll them over).
    var check = new Date(utc);
    if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) {
      return NaN;
    }
    return utc - offsetMinutes * 60000;
  }

  /**
   * Remaining time, rounded UP to whole seconds so "00:00:00:00" is never shown.
   * @param {number} endMs
   * @param {number} nowMs
   * @returns {{days:number,hours:number,minutes:number,seconds:number,total:number}|null} null when expired/invalid
   */
  function getRemaining(endMs, nowMs) {
    if (!isFinite(endMs) || !isFinite(nowMs)) return null;
    var diff = endMs - nowMs;
    if (diff <= 0) return null;
    var total = Math.ceil(diff / 1000);
    return {
      days: Math.floor(total / 86400),
      hours: Math.floor((total % 86400) / 3600),
      minutes: Math.floor((total % 3600) / 60),
      seconds: total % 60,
      total: total,
    };
  }

  /**
   * Zero-pads to at least 2 digits; larger values keep all digits (e.g. 120 days -> "120").
   * @param {number} value
   * @returns {string}
   */
  function padUnit(value) {
    var n = Math.max(0, Math.floor(Number(value) || 0));
    var text = String(n);
    return text.length < 2 ? '0' + text : text;
  }

  /**
   * Milliseconds until the displayed (ceil-rounded) second changes.
   * @param {number} endMs
   * @param {number} nowMs
   */
  function msUntilNextTick(endMs, nowMs) {
    var diff = endMs - nowMs;
    if (!(diff > 0)) return 0;
    var rest = diff % 1000;
    return rest === 0 ? 1000 : rest;
  }

  /**
   * Text for screen readers, e.g. "8 Days, 7 Hours, 32 Minutes".
   * Seconds are left out on purpose, so the text changes once per minute only.
   */
  function formatAccessible(remaining, labels) {
    if (!remaining) return '';
    return (
      remaining.days + ' ' + labels.days + ', ' +
      remaining.hours + ' ' + labels.hours + ', ' +
      remaining.minutes + ' ' + labels.minutes
    );
  }

  var logic = {
    parseEndDate: parseEndDate,
    getRemaining: getRemaining,
    padUnit: padUnit,
    msUntilNextTick: msUntilNextTick,
    formatAccessible: formatAccessible,
  };

  if (typeof module === 'object' && module && module.exports) {
    module.exports = logic;
    return;
  }

  if (typeof window === 'undefined' || !window.customElements || window.customElements.get('countdown-bar')) return;

  var UNITS = ['days', 'hours', 'minutes', 'seconds'];

  class CountdownBar extends HTMLElement {
    connectedCallback() {
      this.timeoutId = null;
      this.endMs = parseEndDate(this.getAttribute('data-end'));
      this.reducedMotion =
        typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.srText = this.querySelector('[data-countdown-sr]');
      this.lastSr = '';
      this.tileGroups = {};
      this.labels = {};
      for (var i = 0; i < UNITS.length; i++) {
        var unit = UNITS[i];
        var unitEl = this.querySelector('[data-unit="' + unit + '"]');
        this.tileGroups[unit] = unitEl ? unitEl.querySelector('[data-tiles]') : null;
        var labelEl = unitEl ? unitEl.querySelector('[data-label]') : null;
        this.labels[unit] = labelEl ? labelEl.textContent.trim() : unit;
      }
      this.tick = this.tick.bind(this);
      this.tick();
    }

    disconnectedCallback() {
      this.stop();
    }

    stop() {
      if (this.timeoutId !== null) {
        window.clearTimeout(this.timeoutId);
        this.timeoutId = null;
      }
    }

    tick() {
      this.stop();
      var now = Date.now();
      var remaining = getRemaining(this.endMs, now);

      if (!remaining) {
        // Expired, empty or invalid end date: hide the whole bar, never show zeros.
        this.hidden = true;
        return;
      }

      for (var i = 0; i < UNITS.length; i++) {
        this.renderUnit(UNITS[i], padUnit(remaining[UNITS[i]]));
      }

      var sr = formatAccessible(remaining, this.labels);
      if (this.srText && sr !== this.lastSr) {
        this.srText.textContent = sr;
        this.lastSr = sr;
      }

      if (this.hidden) this.hidden = false;
      this.timeoutId = window.setTimeout(this.tick, msUntilNextTick(this.endMs, now));
    }

    renderUnit(unit, text) {
      var group = this.tileGroups[unit];
      if (!group) return;

      // Days can need 3+ tiles; add or remove tiles to match the digit count.
      while (group.children.length < text.length) {
        var tile = document.createElement('span');
        tile.className = 'countdown-bar__tile';
        group.insertBefore(tile, group.firstChild);
      }
      while (group.children.length > text.length) {
        group.removeChild(group.firstChild);
      }

      for (var i = 0; i < text.length; i++) {
        var tileEl = group.children[i];
        var digit = text.charAt(i);
        if (tileEl.textContent === digit) continue;
        tileEl.textContent = digit;
        if (!this.reducedMotion && !this.hidden) this.flip(tileEl);
      }
    }

    flip(tile) {
      tile.classList.remove('is-flipping');
      // Force a reflow so the animation restarts.
      void tile.offsetWidth;
      tile.classList.add('is-flipping');
    }
  }

  window.customElements.define('countdown-bar', CountdownBar);
})();
