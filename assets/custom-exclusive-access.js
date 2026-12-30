/**
 * Exclusive Access sign-up (task 1221894804867410)
 * - <exclusive-access-banner>: smooth-scrolls the banner link to its #target,
 *   updates the URL hash and moves focus to the target section.
 * - <exclusive-access-form>: after a contact-form post (success or errors),
 *   brings the form section into view and focuses the status message.
 * Pure helpers are exported for Node unit tests.
 */
(function () {
  'use strict';

  /**
   * Scroll behaviour for scrollIntoView. 'instant' (not 'auto') is used for reduced
   * motion because the theme sets html { scroll-behavior: smooth }.
   * @param {boolean} prefersReducedMotion
   * @returns {'smooth'|'instant'}
   */
  function getScrollBehavior(prefersReducedMotion) {
    return prefersReducedMotion ? 'instant' : 'smooth';
  }

  /**
   * Returns the element id from an in-page href ('#exclusive-access' -> 'exclusive-access').
   * Returns '' for anything that is not a plain in-page anchor.
   * @param {string} href
   * @returns {string}
   */
  function getHashTarget(href) {
    if (typeof href !== 'string') return '';
    var trimmed = href.trim();
    if (trimmed.charAt(0) !== '#' || trimmed.length < 2) return '';
    var id = trimmed.slice(1);
    try {
      id = decodeURIComponent(id);
    } catch (e) {
      /* keep raw id */
    }
    return /^[A-Za-z][\w\-:.]*$/.test(id) ? id : '';
  }

  /**
   * Whether the form section should bring itself into view on load.
   * @param {string|null|undefined} postedFlag - data-exclusive-access-status value rendered inside
   *   the {% form %} after a post: 'success', 'error'; null/'' on a normal page load
   * @returns {boolean}
   */
  function shouldRevealAfterPost(postedFlag) {
    return postedFlag === 'success' || postedFlag === 'error';
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { getScrollBehavior: getScrollBehavior, getHashTarget: getHashTarget, shouldRevealAfterPost: shouldRevealAfterPost };
  }

  if (typeof window === 'undefined' || typeof customElements === 'undefined') return;

  function reducedMotion() {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch (e) {
      return false;
    }
  }

  function revealAndFocus(target, focusEl) {
    target.scrollIntoView({ behavior: getScrollBehavior(reducedMotion()), block: 'start' });
    var el = focusEl || target;
    if (!el.hasAttribute('tabindex') && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
      el.setAttribute('tabindex', '-1');
    }
    try {
      el.focus({ preventScroll: true });
    } catch (e) {
      el.focus();
    }
  }

  if (!customElements.get('exclusive-access-banner')) {
    customElements.define(
      'exclusive-access-banner',
      class ExclusiveAccessBanner extends HTMLElement {
        connectedCallback() {
          this.onClick = this.onClick.bind(this);
          this.addEventListener('click', this.onClick);
        }

        disconnectedCallback() {
          this.removeEventListener('click', this.onClick);
        }

        onClick(event) {
          var link = event.target.closest('a[href^="#"]');
          if (!link || !this.contains(link)) return;
          var id = getHashTarget(link.getAttribute('href'));
          var target = id ? document.getElementById(id) : null;
          // No target on the page (e.g. form section switched off): keep default browser behaviour.
          if (!target) return;
          event.preventDefault();
          if (window.history && typeof window.history.pushState === 'function') {
            window.history.pushState(null, '', '#' + id);
          } else {
            window.location.hash = id;
          }
          revealAndFocus(target);
        }
      }
    );
  }

  if (!customElements.get('exclusive-access-form')) {
    customElements.define(
      'exclusive-access-form',
      class ExclusiveAccessForm extends HTMLElement {
        connectedCallback() {
          var status = this.querySelector('[data-exclusive-access-status]');
          if (!status || !shouldRevealAfterPost(status.getAttribute('data-exclusive-access-status'))) return;
          var self = this;
          window.requestAnimationFrame(function () {
            revealAndFocus(self.closest('#exclusive-access') || self, status);
          });
        }
      }
    );
  }
})();
