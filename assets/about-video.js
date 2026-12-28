/**
 * <about-video-player>: plays a Shopify-hosted video inline when the play button is used.
 * Markup comes from snippets/about-video-media.liquid. The <video> lives in a <template>
 * until the visitor asks for it, so no video data loads before that. No popup.
 */
if (!customElements.get('about-video-player')) {
  class AboutVideoPlayer extends HTMLElement {
    connectedCallback() {
      this.playButton = this.querySelector('[data-about-video-play]');
      if (!this.playButton) return;
      this.handlePlay = this.play.bind(this);
      this.playButton.addEventListener('click', this.handlePlay);
    }

    disconnectedCallback() {
      if (this.playButton && this.handlePlay) {
        this.playButton.removeEventListener('click', this.handlePlay);
      }
    }

    play() {
      if (this.hasAttribute('data-playing')) return;
      const template = this.querySelector('template[data-about-video-template]');
      if (!template) return;

      const fragment = template.content.cloneNode(true);
      const video = fragment.querySelector('video');
      if (!video) return;

      video.setAttribute('playsinline', '');
      video.controls = true;
      this.appendChild(fragment);
      template.remove();
      this.setAttribute('data-playing', '');

      video.focus({ preventScroll: true });
      const attempt = video.play();
      if (attempt && typeof attempt.catch === 'function') {
        attempt.catch(() => {
          /* Autoplay with sound can be refused; the native controls stay available. */
        });
      }
    }
  }

  customElements.define('about-video-player', AboutVideoPlayer);
}
