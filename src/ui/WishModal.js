import { EVENTS } from '../core/events.js';

/**
 * 「许下圣诞心愿 · 放飞星愿灯」原生 <dialog> 互动玩法
 * 收礼人可输入自己的 2026 圣诞心愿或点选诗意预设，点击放飞后在 3D 水晶球内化作金色螺旋星光升向树顶金星。
 */
export class WishModal {
  constructor({ container, config, eventBus }) {
    this._el = container;
    this._config = config;
    this._bus = eventBus;
    this._dialog = null;

    this._mount();
    this._bindEvents();
  }

  _mount() {
    const presets = [
      '和喜欢的人一起看一场初雪。',
      '明年，去坐一次穿过森林的小火车。',
      '给自己留出十二个没有计划的周日。',
    ];

    this._el.innerHTML = `
      <dialog class="wish-dialog" closedby="any" aria-labelledby="wish-dialog-title">
        <div class="wish-card">
          <header class="wish-card__head">
            <h1 id="wish-dialog-title" class="wish-card__title">放飞一盏圣诞星愿灯</h1>
            <button type="button" class="photo-modal-close" data-action="close-wish" aria-label="关闭心愿窗">✕</button>
          </header>
          <p class="wish-card__desc">写下你的 ${this._config.meta.year} 冬日心愿，它将化作一束金色星光，螺旋升入水晶球顶端的星星里。</p>
          <textarea class="wish-textarea" rows="3" maxlength="80" placeholder="写下你的圣诞心愿…" autofocus></textarea>
          <div class="wish-presets">
            ${presets.map((p) => `<button type="button" class="wish-preset-btn" data-preset="${p}">${p}</button>`).join('')}
          </div>
          <footer class="wish-card__foot">
            <button type="button" class="cover-open-btn wish-launch-btn" data-action="launch-wish">✦ 放飞至水晶球</button>
          </footer>
        </div>
      </dialog>
    `;

    this._dialog = this._el.querySelector('.wish-dialog');
    this._textarea = this._el.querySelector('.wish-textarea');

    this._el.querySelector('[data-action="close-wish"]')?.addEventListener('click', () => {
      this._dialog?.close();
    });

    this._el.querySelectorAll('.wish-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (this._textarea) this._textarea.value = btn.dataset.preset || '';
      });
    });

    this._el.querySelector('[data-action="launch-wish"]')?.addEventListener('click', () => {
      const text = (this._textarea?.value || '').trim() || presets[0];
      this._dialog?.close();
      this._bus.emit(EVENTS.WISH_SUBMIT, { text });
    });

    this._dialog?.addEventListener('close', () => {
      this._dialog.returnValue = '';
    });
  }

  _bindEvents() {
    this._bus.on(EVENTS.WISH_MODAL_OPEN, () => {
      if (this._dialog && !this._dialog.open) {
        this._dialog.showModal();
      }
    });
  }
}
