import { EVENTS } from '../core/events.js';
import { CARD_STATES } from '../core/CardStateMachine.js';
import { printStationery } from '../media/Stationery.js';

/**
 * 极简地平线开卡引导层（配合 3D 实体火漆信封使用，绝不遮挡 3D 信封主体）
 * 用户既可直接点击画布中的 3D 火漆印章，也可点击底部磁吸按钮开启一镜到底 3D 拆信仪式。
 */
export class CoverView {
  constructor({ container, config, eventBus }) {
    this._el = container;
    this._config = config;
    this._bus = eventBus;
    this._isOpening = false;
    this._render();
    this._bindEvents();
  }

  _bindEvents() {
    this._bus.on(EVENTS.WEBGL_UNAVAILABLE, () => {
      this._paperOnly = true;
      this._render();
    });
    this._bus.on(EVENTS.STATE_CHANGED, ({ to }) => {
      if (to === CARD_STATES.COVER) {
        this._isOpening = false;
        this._el.classList.remove('is-hidden', 'is-fading');
      } else {
        this._el.classList.add('is-fading');
      }
    });

    this._bus.on(EVENTS.CONFIG_UPDATED, (nextConfig) => {
      this._config = nextConfig;
      this._render();
    });
  }

  _render() {
    const { strings } = this._config;

    this._el.innerHTML = `
      <div class="cover-dedication">
        <h1 lang="en">Merry Christmas</h1>
        <div><i></i>圣诞来信 <b>✦</b> ${this._escape(this._config.meta.year)}<i></i></div>
      </div>
      <div class="cover-horizon__inner">
        <button type="button" class="cover-open-btn" data-action="open-card">
          <svg aria-hidden="true" width="21" height="18" viewBox="0 0 24 20" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="1" y="2" width="22" height="16" rx="2"/><path d="m2 4 10 7L22 4M2 17l7-7m13 7-7-7"/></svg>
          <span>${this._escape(strings.cover.openButton)}</span>
        </button>
        <p class="cover-horizon__hint">轻触火漆印章，也能拆封</p>
      </div>
    `;

    const open = () => {
      if (this._isOpening) return;
      this._isOpening = true;
      this._el.classList.add('is-fading');
      this._bus.emit(EVENTS.CARD_OPEN_REQUESTED, { source: 'cover-btn' });
    };
    this._el.querySelector('[data-action="open-card"]')?.addEventListener('click', open);
    if (this._paperOnly) {
      const canvas = document.createElement('canvas');
      canvas.width = 1024;
      canvas.height = 670;
      canvas.className = 'paper-envelope';
      const ctx = canvas.getContext('2d');
      printStationery(canvas,'face',this._config);
      const layer = document.createElement('canvas');
      layer.width = 1024;
      layer.height = 366;
      printStationery(layer,'flap',this._config);
      ctx.save();
      ctx.clip(new Path2D('M0 0H1024L512 366Z'));
      ctx.drawImage(layer,0,0);
      ctx.restore();
      layer.height = 1024;
      printStationery(layer,'seal',this._config);
      ctx.beginPath();
      ctx.arc(512,336,101,0,Math.PI*2);
      ctx.clip();
      ctx.drawImage(layer,411,235,202,202);
      canvas.addEventListener('click',open);
      this._el.append(canvas);
    }
  }

  _escape(text) {
    return String(text ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }
}
