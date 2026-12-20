import { EVENTS } from '../core/events.js';

const MOODS = [
  { id: 'hearth', label: '炉火暖冬' },
  { id: 'aurora', label: '极光雪夜' },
  { id: 'midnight', label: '星河午夜' },
];

/**
 * 一体化悬浮磨砂分段控制条 + 5 处冬夜奇迹探索进度星图
 * 集成：自动环绕 / 回正 / 轻摇飘雪 / 3 档氛围光影切换 / 放飞星愿灯 / 重播开场。
 */
export class ControlBar {
  constructor({ container, config, eventBus }) {
    this._el = container;
    this._config = config;
    this._bus = eventBus;
    this._autoOrbit = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._moodIdx = 0;
    this._wonders = new Set();
    this._toastTimer = null;

    this._render();
    this._bindEvents();
  }

  _bindEvents() {
    this._bus.on(EVENTS.NOTICE, text=>this._showBanner(text));
    this._bus.on(EVENTS.POSTCARD_READY, file=>this._showPostcard(file));
    this._bus.on(EVENTS.WONDER_DISCOVERED, ({ id, label }) => {
      if (!id || this._wonders.has(id)) return;
      this._wonders.add(id);
      this._syncQuestUI(label);
    });

    this._bus.on(EVENTS.MOOD_CHANGE, ({ mood }) => {
      const idx = MOODS.findIndex((m) => m.id === mood);
      if (idx >= 0) {
        this._moodIdx = idx;
        if (this._moodBtn) {
          this._moodBtn.textContent = `氛围：${MOODS[idx].label}`;
        }
      }
    });

    this._bus.on(EVENTS.WISH_SUBMIT, ({ text }) => {
      this._showBanner(`星愿已升空：「${text.slice(0, 22)}${text.length > 22 ? '…' : ''}」`);
    });
  }

  _render() {
    const { controls } = this._config.strings;
    this._el.innerHTML = `
      <div class="control-stack">
        <div class="wonder-toast" aria-live="polite"></div>
        <div class="segmented-dock">
          <button type="button" class="dock-btn" data-action="auto-orbit" aria-pressed="${this._autoOrbit}">${controls.autoOrbit}</button>
          <button type="button" class="dock-btn" data-action="front-view">${controls.frontView}</button>
          <button type="button" class="dock-btn" data-action="snow-burst">${controls.letItSnow}</button>
          <button type="button" class="dock-btn" data-action="cycle-mood">氛围：${MOODS[0].label}</button>
          <button type="button" class="dock-btn dock-btn--accent" data-action="open-wish">许下心愿</button>
          ${import.meta.env.MODE !== 'single' ? '<a class="dock-btn game-link" href="./game/index.html#card" title="这一枝还有位置">圣诞冒险</a>' : ''}
          <button type="button" class="dock-btn" data-action="replay">${controls.replay}</button>
        </div>
      </div>
    `;

    this._toastEl = this._el.querySelector('.wonder-toast');
    this._moodBtn = this._el.querySelector('[data-action="cycle-mood"]');

    this._el.querySelector('[data-action="auto-orbit"]')?.addEventListener('click', (e) => {
      this._autoOrbit = !this._autoOrbit;
      e.currentTarget.setAttribute('aria-pressed', String(this._autoOrbit));
      this._bus.emit(EVENTS.ORBIT_AUTO_TOGGLE, { enabled: this._autoOrbit });
    });

    this._el.querySelector('[data-action="front-view"]')?.addEventListener('click', () => {
      this._bus.emit(EVENTS.ORBIT_RESET_VIEW);
    });

    this._el.querySelector('[data-action="snow-burst"]')?.addEventListener('click', () => {
      this._bus.emit(EVENTS.SNOW_BURST_TRIGGER);
    });

    this._moodBtn?.addEventListener('click', () => {
      this._moodIdx = (this._moodIdx + 1) % MOODS.length;
      const mood = MOODS[this._moodIdx];
      this._moodBtn.textContent = `氛围：${mood.label}`;
      document.body.dataset.mood = mood.id;
      this._bus.emit(EVENTS.MOOD_CHANGE, { mood: mood.id });
    });

    this._el.querySelector('[data-action="open-wish"]')?.addEventListener('click', () => {
      this._bus.emit(EVENTS.WISH_MODAL_OPEN);
    });

    this._el.querySelector('[data-action="replay"]')?.addEventListener('click', () => {
      this._bus.emit(EVENTS.CARD_REPLAY_REQUESTED);
    });
  }

  _syncQuestUI(latestLabel) {
    const count = Math.min(5, this._wonders.size);
    if (count >= 5) {
      this._showBanner('已点亮全部 5 处冬夜奇迹 · 圣诞极光为你绽放');
    } else if (latestLabel) {
      this._showBanner(`已发现冬夜奇迹「${latestLabel}」（${count} / 5）`);
    }
  }

  _showBanner(text) {
    if (!this._toastEl) return;
    this._toastEl.textContent = text;
    this._toastEl.classList.add('is-visible');
    if (this._toastTimer) window.clearTimeout(this._toastTimer);
    this._toastTimer = window.setTimeout(() => {
      this._toastEl?.classList.remove('is-visible');
    }, 3600);
  }

  _showPostcard(file) {
    this._toastEl.classList.remove('is-visible');
    const dialog=document.createElement('dialog');
    dialog.className='postcard-viewer';
    dialog.setAttribute('aria-label','圣诞纪念照');
    dialog.innerHTML=`
      <img alt="水晶球纪念照，长按图片也可保存">
      <div><a>保存 PNG</a><button data-share hidden>分享</button><button data-close>关闭</button></div>`;
    const url=URL.createObjectURL(file);
    dialog.querySelector('img').src=url;
    const link=dialog.querySelector('a');
    link.href=url;
    link.download=file.name;
    const share=dialog.querySelector('[data-share]');
    if (navigator.canShare?.({files:[file]})) {
      share.hidden=false;
      share.onclick=()=>navigator.share({files:[file]}).catch(err=>{
        if(err.name!=='AbortError') share.textContent='请先保存图片';
      });
    }
    dialog.querySelector('[data-close]').onclick=()=>dialog.close();
    dialog.onclose=()=>{
      URL.revokeObjectURL(url);
      dialog.remove();
    };
    document.body.append(dialog);
    dialog.showModal();
  }
}
