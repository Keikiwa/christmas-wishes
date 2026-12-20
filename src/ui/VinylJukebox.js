import { EVENTS } from '../core/events.js';

/**
 * 复古旋转黑胶点歌台（右下角极简轻磨砂唱片机）
 * - 默认顺序循环播放 4 首高音质纯钢琴圣诞曲目；
 * - 点击唱片可快速暂停/继续，点击曲名可展开极简歌单自由点歌。
 */
export class VinylJukebox {
  constructor({ container, config, eventBus }) {
    this._el = container;
    this._config = config;
    this._bus = eventBus;

    this._playing = false;
    this._trackIndex = 0;
    this._playlist = config.media?.playlist || [];
    this._drawerOpen = false;

    this._render();
    this._bindEvents();
  }

  _bindEvents() {
    this._bus.on(EVENTS.AUDIO_STATE_CHANGED, ({ playing, trackIndex, playlist }) => {
      this._playing = Boolean(playing);
      if (typeof trackIndex === 'number') this._trackIndex = trackIndex;
      if (Array.isArray(playlist) && playlist.length > 0) this._playlist = playlist;
      this._syncUI();
    });

    document.addEventListener('click', (e) => {
      if (this._drawerOpen && !this._el.contains(e.target)) {
        this._drawerOpen = false;
        this._syncUI();
      }
    });
  }

  _render() {
    this._el.innerHTML = `
      <div class="vinyl-jukebox">
        <div class="vinyl-playlist is-hidden" role="menu" aria-label="选择圣诞纯音乐"></div>
        <div class="vinyl-bar">
          <button type="button" class="vinyl-disc-btn" data-action="toggle-play" aria-label="播放或暂停圣诞音乐">
            <span class="vinyl-disc" aria-hidden="true"><span class="vinyl-disc__label"></span></span>
          </button>
          <button type="button" class="vinyl-info-btn" data-action="toggle-list" aria-expanded="false">
            <span class="vinyl-track-name"></span>
            <span class="vinyl-track-meta">点选曲目</span>
          </button>
          <button type="button" class="vinyl-next-btn" data-action="next-track" aria-label="下一首">›</button>
        </div>
      </div>
    `;

    this._playlistEl = this._el.querySelector('.vinyl-playlist');
    this._discEl = this._el.querySelector('.vinyl-disc');
    this._titleEl = this._el.querySelector('.vinyl-track-name');
    this._metaEl = this._el.querySelector('.vinyl-track-meta');
    this._infoBtn = this._el.querySelector('[data-action="toggle-list"]');

    this._el.querySelector('[data-action="toggle-play"]')?.addEventListener('click', () => {
      this._bus.emit(EVENTS.AUDIO_TOGGLE);
    });

    this._infoBtn?.addEventListener('click', () => {
      this._drawerOpen = !this._drawerOpen;
      this._syncUI();
    });

    this._el.querySelector('[data-action="next-track"]')?.addEventListener('click', () => {
      this._bus.emit(EVENTS.AUDIO_TRACK_NEXT);
    });

    this._syncUI();
  }

  _syncUI() {
    if (!this._discEl) return;
    this._discEl.classList.toggle('is-spinning', this._playing);

    const current = this._playlist[this._trackIndex] || { title: '圣诞纯钢琴', artist: '' };
    this._titleEl.textContent = current.title;
    this._metaEl.textContent = this._playing ? `${current.artist || '演奏中'} · 换曲` : '点击播放';

    this._playlistEl.classList.toggle('is-hidden', !this._drawerOpen);
    this._infoBtn?.setAttribute('aria-expanded', String(this._drawerOpen));

    this._playlistEl.innerHTML = this._playlist
      .map((item, idx) => {
        const active = idx === this._trackIndex;
        return `
          <button type="button" class="vinyl-item ${active ? 'is-active' : ''}" data-track-idx="${idx}" role="menuitem">
            <span class="vinyl-item__dot" aria-hidden="true">${active ? '♪' : ''}</span>
            <span class="vinyl-item__text">
              <span class="vinyl-item__title">${this._escape(item.title)}</span>
              <span class="vinyl-item__artist">${this._escape(item.artist || '')}</span>
            </span>
          </button>
        `;
      })
      .join('');

    this._playlistEl.querySelectorAll('[data-track-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.trackIdx);
        this._drawerOpen = false;
        this._bus.emit(EVENTS.AUDIO_TRACK_SELECT, { index: idx });
        this._syncUI();
      });
    });
  }

  _escape(text) {
    return String(text ?? '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }
}
