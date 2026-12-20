import { EVENTS } from '../core/events.js';

/**
 * 异常与降级中文提示层（WebGL 不可用、音频播放受限等）
 */
export class FallbackOverlay {
  constructor({ container, config, eventBus }) {
    this._el = container;
    this._config = config;
    this._bus = eventBus;

    this._bus.on(EVENTS.WEBGL_UNAVAILABLE, () => {
      const { webglUnavailableTitle, webglUnavailableDesc } = this._config.strings.fallback;
      this.show(`${webglUnavailableTitle}：${webglUnavailableDesc}`, 4000);
    });

    this._bus.on(EVENTS.AUDIO_PLAY_FAILED, () => {
      this.show(this._config.strings.fallback.audioBlocked, 4200);
    });
  }

  show(message, autoHideMs = 3500) {
    this._el.innerHTML = `<div class="fallback-toast" role="status">${message}</div>`;
    if (autoHideMs > 0) {
      window.setTimeout(() => {
        this._el.innerHTML = '';
      }, autoHideMs);
    }
  }
}
