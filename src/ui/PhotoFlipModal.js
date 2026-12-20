import { EVENTS } from '../core/events.js';
import { CARD_STATES } from '../core/CardStateMachine.js';

/**
 * 照片金光翻牌模态框（原生 <dialog> + 严格零闪图 5 态流转）
 * 状态机：
 *   HIDDEN -> DECODING -> MEASURED -> READY_INITIAL_POSE -> VISIBLE_ANIMATE_IN
 *
 * 特性：
 * - 使用原生 <dialog> showModal()（自动获得 top-layer、焦点管理、Esc 退回与背景惰性）；
 * - 在 READY_INITIAL_POSE 完成前图片严格隐藏，快速连切/反复开关通过 requestToken 丢弃过期回调；
 * - 完整展示原图，自动计算横图与竖图的最佳适配尺寸，绝不裁切原图；
 * - 支持上一张/下一张、键盘左右方向键、移动端左右滑动切换；
 * - 若配置了 date 或 note，支持 3D 翻转查看背面明信片回忆，否则隐藏翻面按钮；
 * - 浏览完所有照片后触发 EVENTS.ALL_PHOTOS_VIEWED 解锁信纸彩蛋寄语；
 * - 尊重系统 prefers-reduced-motion 偏好。
 */
export class PhotoFlipModal {
  constructor({ container, config, eventBus, imagePreloader }) {
    this._el = container;
    this._config = config;
    this._bus = eventBus;
    this._preloader = imagePreloader;

    this._viewedIds = new Set();
    this._stampedIds = new Set();
    this._filmFilter = false;
    this._currentIndex = 0;
    this._isFlipped = false;
    this._phase = 'HIDDEN';
    this._requestToken = 0;

    this._touchStartX = 0;
    this._touchStartY = 0;

    this._dialog = null;
    this._mountDialog();
    this._bindEvents();
  }

  _mountDialog() {
    this._el.classList.remove('is-hidden');
    this._el.removeAttribute('aria-hidden');

    const { photoModal } = this._config.strings;
    this._el.innerHTML = `
      <dialog class="photo-flip-dialog" closedby="any" aria-labelledby="photo-modal-heading">
        <div class="photo-modal-shell">
          <header class="photo-modal-header">
            <h1 id="photo-modal-heading" class="photo-modal-title"></h1>
            <span class="photo-modal-counter" aria-live="polite"></span>
            <button type="button" class="photo-modal-close" data-action="close" aria-label="${this._escape(photoModal.close)}" autofocus>✕</button>
          </header>

          <div class="photo-stage">
            <button type="button" class="photo-nav-btn photo-nav-btn--prev" data-action="prev" aria-label="${this._escape(photoModal.prev)}">‹</button>

            <div class="photo-card-viewport">
              <div class="photo-loading-hint">${this._escape(photoModal.loading)}</div>
              <div class="photo-flip-card" data-phase="HIDDEN">
                <div class="photo-face photo-face--front">
                  <div class="photo-gold-sheen" aria-hidden="true"></div>
                  <img class="photo-full-img" alt="" />
                </div>
                <div class="photo-face photo-face--back">
                  <div class="postcard-inner">
                    <div class="postcard-stamp" aria-hidden="true">❄ ${this._escape(this._config.meta.year)}</div>
                    <p class="postcard-date"></p>
                    <h2 class="postcard-title"></h2>
                    <p class="postcard-note"></p>
                    <p class="postcard-sign"></p>
                  </div>
                </div>
              </div>
            </div>

            <button type="button" class="photo-nav-btn photo-nav-btn--next" data-action="next" aria-label="${this._escape(photoModal.next)}">›</button>
          </div>

          <footer class="photo-modal-footer">
            <button type="button" class="ctrl-btn photo-flip-toggle is-hidden" data-action="flip">${this._escape(photoModal.flipToBack)}</button>
            <button type="button" class="ctrl-btn" data-action="toggle-film">暖冬胶片质感</button>
            <button type="button" class="ctrl-btn" data-action="stamp-memory">❄ 盖上珍藏雪印</button>
          </footer>
        </div>
      </dialog>
    `;

    this._dialog = this._el.querySelector('.photo-flip-dialog');
    this._cardEl = this._el.querySelector('.photo-flip-card');
    this._imgEl = this._el.querySelector('.photo-full-img');
    this._loadingEl = this._el.querySelector('.photo-loading-hint');
    this._titleEl = this._el.querySelector('.photo-modal-title');
    this._counterEl = this._el.querySelector('.photo-modal-counter');
    this._flipBtn = this._el.querySelector('[data-action="flip"]');
    this._filmBtn = this._el.querySelector('[data-action="toggle-film"]');
    this._stampBtn = this._el.querySelector('[data-action="stamp-memory"]');
    this._prevBtn = this._el.querySelector('[data-action="prev"]');
    this._nextBtn = this._el.querySelector('[data-action="next"]');
    this._postcodeDateEl = this._el.querySelector('.postcard-date');
    this._postcodeTitleEl = this._el.querySelector('.postcard-title');
    this._postcodeNoteEl = this._el.querySelector('.postcard-note');
    this._postcodeSignEl = this._el.querySelector('.postcard-sign');
    this._postcodeStampEl = this._el.querySelector('.postcard-stamp');

    this._bindDialogInteractions();
  }

  _bindDialogInteractions() {
    if (!this._dialog) return;

    this._el.querySelector('[data-action="close"]')?.addEventListener('click', () => {
      this.close(true);
    });
    this._prevBtn?.addEventListener('click', () => this._step(-1));
    this._nextBtn?.addEventListener('click', () => this._step(1));
    this._flipBtn?.addEventListener('click', () => this._toggleBackFace());
    this._filmBtn?.addEventListener('click', () => {
      this._filmFilter = !this._filmFilter;
      this._imgEl?.classList.toggle('is-warm-film', this._filmFilter);
      if (this._filmBtn) {
        this._filmBtn.textContent = this._filmFilter ? '恢复原图质感' : '暖冬胶片质感';
      }
    });
    this._stampBtn?.addEventListener('click', () => {
      const photo = this._config.photos?.[this._currentIndex];
      const key = photo?.id || this._currentIndex;
      if (this._stampedIds.has(key)) {
        this._stampedIds.delete(key);
      } else {
        this._stampedIds.add(key);
      }
      this._syncStampUI(key);
    });

    // 原生 <dialog> 关闭事件（包含 Esc、移动返回手势或 light-dismiss）
    this._dialog.addEventListener('close', () => {
      this._resetCardHidden();
      this._dialog.returnValue = '';
      this._bus.emit(EVENTS.PHOTO_MODAL_CLOSE);
    });

    // closedby="any" 降级支持（兼容 Safari 等暂未原生支持 closedBy 的浏览器）
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      let pressedOutside = false;
      const isOutside = (e) => {
        const shell = this._dialog.querySelector('.photo-modal-shell');
        if (!shell) return false;
        const r = shell.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      this._dialog.addEventListener('pointerdown', (e) => {
        pressedOutside = isOutside(e);
      });
      this._dialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && isOutside(e)) {
          this.close(true);
        }
        pressedOutside = false;
      });
    }

    // 键盘左右方向键切换照片
    this._dialog.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        this._step(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        this._step(1);
      }
    });

    // 移动端左右滑动切图
    const viewport = this._el.querySelector('.photo-card-viewport');
    viewport?.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        this._touchStartX = e.touches[0].clientX;
        this._touchStartY = e.touches[0].clientY;
      },
      { passive: true }
    );
    viewport?.addEventListener(
      'touchend',
      (e) => {
        if (!e.changedTouches || e.changedTouches.length === 0) return;
        const dx = e.changedTouches[0].clientX - this._touchStartX;
        const dy = e.changedTouches[0].clientY - this._touchStartY;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          this._step(dx < 0 ? 1 : -1);
        }
      },
      { passive: true }
    );
  }

  _bindEvents() {
    this._bus.on(EVENTS.STATE_CHANGED, ({ to, context }) => {
      if (to === CARD_STATES.PHOTO_VIEWER) {
        this.open(context?.index ?? 0);
      } else if (this._dialog?.open) {
        this.close(false);
      }
    });

    this._bus.on(EVENTS.CONFIG_UPDATED, (nextConfig) => {
      this._config = nextConfig;
      if (this._postcodeStampEl) {
        this._postcodeStampEl.textContent = `❄ ${nextConfig.meta.year}`;
      }
      if (this._dialog?.open) {
        this._showPhotoAt(Math.min(this._currentIndex, Math.max(0, nextConfig.photos.length - 1)));
      }
    });
  }

  open(index) {
    const photos = this._config.photos || [];
    if (photos.length === 0 || !this._dialog) return;

    this._resetCardHidden();
    if (!this._dialog.open) {
      this._dialog.showModal();
    }
    this._showPhotoAt(index);
  }

  _step(delta) {
    const total = this._config.photos?.length || 0;
    if (total <= 1) return;
    const next = (this._currentIndex + delta + total) % total;
    this._showPhotoAt(next);
  }

  async _showPhotoAt(index) {
    const photos = this._config.photos || [];
    const safeIdx = ((index % photos.length) + photos.length) % photos.length;
    const photo = photos[safeIdx];
    if (!photo) return;

    this._currentIndex = safeIdx;
    this._isFlipped = false;
    const token = ++this._requestToken;

    // 1. HIDDEN -> DECODING：先彻底隐藏卡片，展示柔和加载提示，杜绝闪图
    this._setPhase('DECODING');
    this._cardEl.classList.remove('is-flipped', 'is-visible', 'is-initial-pose');
    this._loadingEl.classList.remove('is-hidden');

    // 更新头部文字、计数与导航可用性
    this._titleEl.textContent = photo.title || `回忆 ${safeIdx + 1}`;
    this._counterEl.textContent = `${safeIdx + 1} / ${photos.length}`;
    const showNav = photos.length > 1;
    this._prevBtn.classList.toggle('is-hidden', !showNav);
    this._nextBtn.classList.toggle('is-hidden', !showNav);

    // 背面回忆明信片内容（若 date 与 note 皆为空，隐藏翻面入口）
    const hasBackInfo = Boolean((photo.date && photo.date.trim()) || (photo.note && photo.note.trim()));
    this._flipBtn.classList.toggle('is-hidden', !hasBackInfo);
    this._flipBtn.textContent = this._config.strings.photoModal.flipToBack;
    this._postcodeDateEl.textContent = photo.date || '';
    this._postcodeTitleEl.textContent = photo.title || '';
    this._postcodeNoteEl.textContent = photo.note || '';
    this._postcodeSignEl.textContent = this._config.meta.sender
      ? `—— ${this._config.meta.sender}`
      : '';
    this._syncStampUI(photo.id || safeIdx);

    // 等待 img.decode() 完成
    const decoded = await this._preloader.decodePhoto(photo, safeIdx);
    // 若期间用户又快速切换或关闭，直接丢弃过期请求
    if (token !== this._requestToken || !this._dialog?.open) return;

    // 2. MEASURED：按原图宽高比与视口安全区精准计算完整展示尺寸（横竖图均无裁切）
    this._setPhase('MEASURED');
    const maxW = Math.min(window.innerWidth * 0.78, 760);
    const maxH = Math.min(window.innerHeight * 0.64, 620);
    const aspect = decoded?.aspectRatio || 4 / 3;

    let frameW = maxW;
    let frameH = frameW / aspect;
    if (frameH > maxH) {
      frameH = maxH;
      frameW = frameH * aspect;
    }
    // 保证明信片背面有最小可读宽高
    frameW = Math.max(240, Math.round(frameW));
    frameH = Math.max(220, Math.round(frameH));

    this._cardEl.style.width = `${frameW}px`;
    this._cardEl.style.height = `${frameH}px`;
    this._imgEl.src = decoded?.src || '';
    this._imgEl.alt = photo.title || `第 ${safeIdx + 1} 张照片`;

    // 3. READY_INITIAL_POSE：设置翻牌初始 3D 变换姿态（依然保持不可见，强制同步布局）
    this._setPhase('READY_INITIAL_POSE');
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this._cardEl.classList.toggle('is-reduced-motion', prefersReduced);
    this._cardEl.classList.add('is-initial-pose');
    // 强制回流确保初始姿态已提交到渲染树
    void this._cardEl.offsetWidth;

    // 4. VISIBLE_ANIMATE_IN：下一帧触发丝滑金光翻牌展开
    window.requestAnimationFrame(() => {
      if (token !== this._requestToken || !this._dialog?.open) return;
      this._loadingEl.classList.add('is-hidden');
      this._setPhase('VISIBLE_ANIMATE_IN');
      this._cardEl.classList.remove('is-initial-pose');
      this._cardEl.classList.add('is-visible');

      // 记录已浏览照片，全部浏览后派发全览彩蛋事件
      this._viewedIds.add(photo.id || safeIdx);
      this._bus.emit(EVENTS.PHOTO_VIEWED, { index: safeIdx, total: photos.length });
      if (this._viewedIds.size >= photos.length) {
        this._bus.emit(EVENTS.ALL_PHOTOS_VIEWED);
      }
    });
  }

  _syncStampUI(key) {
    const stamped = this._stampedIds.has(key);
    if (this._stampBtn) {
      this._stampBtn.textContent = stamped ? '✦ 已盖珍藏雪印' : '❄ 盖上珍藏雪印';
    }
    if (this._postcodeStampEl) {
      this._postcodeStampEl.classList.toggle('is-stamped', stamped);
      this._postcodeStampEl.textContent = stamped
        ? `✦ 已珍藏 · ${this._config.meta.year}`
        : `❄ ${this._config.meta.year}`;
    }
  }

  _toggleBackFace() {
    this._isFlipped = !this._isFlipped;
    this._cardEl.classList.toggle('is-flipped', this._isFlipped);
    const { photoModal } = this._config.strings;
    this._flipBtn.textContent = this._isFlipped ? photoModal.flipToFront : photoModal.flipToBack;
  }

  _setPhase(phase) {
    this._phase = phase;
    if (this._cardEl) {
      this._cardEl.dataset.phase = phase;
    }
  }

  _resetCardHidden() {
    this._requestToken += 1;
    this._isFlipped = false;
    this._setPhase('HIDDEN');
    if (this._cardEl) {
      this._cardEl.classList.remove('is-visible', 'is-flipped', 'is-initial-pose');
    }
  }

  close(emitEvent = true) {
    this._resetCardHidden();
    if (this._dialog?.open) {
      this._dialog.close();
      // dialog 'close' listener 会自动 emit PHOTO_MODAL_CLOSE
      return;
    }
    if (emitEvent) {
      this._bus.emit(EVENTS.PHOTO_MODAL_CLOSE);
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
