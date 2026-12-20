import { EVENTS } from '../core/events.js';
import { resolvePhotoSrc } from '../media/placeholderPhotos.js';
import { initialTree, giftBag } from '../core/play.js';
import { renderWorkshop } from './WorkshopPage.js';
import { keepsake } from './Keepsakes.js';

const WRAPPINGS = [
  {art:'ruby', label:'鎏金星辰'},
  {art:'toile', label:'冬青花语'},
  {art:'forest', label:'月下松林'}
];

const CHAPTERS = [
  { id: 'letter', label: '来信' },
  { id: 'tree', label: '装扮' },
  { id: 'album', label: '相册' },
  { id: 'wonders', label: '奇迹' },
  { id: 'fortune', label: '礼物' },
];

const WONDERS_LIST = [
  { id: 'star', art:'star', name: '树顶极光', hint: '点树顶装饰，唤醒极光' },
  { id: 'train', art:'train', name: '复古蒸汽小火车', hint: '点轨道上的列车加速鸣笛' },
  { id: 'cottage', art:'lantern', name: '炉火北欧小木屋', hint: '点雪顶小屋放出萤火虫' },
  { id: 'snow', art:'snow', name: '漫天暴风雪', hint: '长按水晶球蓄力，松手吹雪' },
  { id: 'memories', art:'camera', name: '全套回忆挂件', hint: '翻阅完全部照片回忆解锁' },
];

export class LetterCard {
  constructor({ container, config, eventBus }) {
    this._el = container;
    this._config = config;
    this._bus = eventBus;

    this._pageIndex = 0;
    this._isFlipping = false;
    this._secretUnlocked = false;
    this._viewedIndices = new Set();
    this._wonders = new Set();
    this._mood = 'hearth';
    this._tree = initialTree();
    this._gifts = giftBag();
    this._savedWish = '';

    this._renderShell();
    this._renderPageContent();
    this._bindEvents();
  }

  _bindEvents() {
    this._bus.on(EVENTS.TREE_STATE, state=>{
      this._tree = state;
      if (this._pageIndex===1) this._renderPageContent();
    });
    this._bus.on(EVENTS.OPEN_GIFT, ({index})=>{
      const gift = this._gifts[index];
      if (!gift) return;
      if (this._pageIndex!==4) this.turnToPage(4);
      if (gift.open) return;
      gift.open = true;
      this._bus.emit(EVENTS.GIFT_REVEALED,{...gift,index});
      this._bus.emit(EVENTS.NOTICE,`${gift.title} · ${gift.name}`);
      this._renderPageContent();
      this._bodyEl.querySelector(`[data-gift="${index}"]`)?.classList.add('unwrapping');
    });
    this._bus.on(EVENTS.CONFIG_UPDATED, (nextConfig) => {
      this._config = nextConfig;
      this._renderPageContent();
    });

    this._bus.on(EVENTS.PHOTO_VIEWED, ({ index }) => {
      this._viewedIndices.add(index);
      if (this._pageIndex === 2) this._renderPageContent();
    });

    this._bus.on(EVENTS.ALL_PHOTOS_VIEWED, () => {
      this._secretUnlocked = true;
      this._renderPageContent();
    });

    this._bus.on(EVENTS.WONDER_DISCOVERED, ({ id }) => {
      if (!id || this._wonders.has(id)) return;
      this._wonders.add(id);
      if (this._pageIndex === 3) this._renderPageContent();
      if (this._wonders.size===5) this._bus.emit(EVENTS.WORKSHOP,{tool:'reward'});
    });

    this._bus.on(EVENTS.MOOD_CHANGE, ({ mood }) => {
      this._mood = mood || 'hearth';
      if (this._pageIndex === 3) this._renderPageContent();
    });

    this._bus.on(EVENTS.WISH_SUBMIT, ({ text }) => {
      this._savedWish = text || '';
      if (this._pageIndex === 4) this._renderPageContent();
    });
  }

  _renderShell() {
    const tabsHtml = CHAPTERS.map(
      (ch, idx) => `
        <button
          type="button"
          class="book-tab ${idx === 0 ? 'is-active' : ''}"
          role="tab"
          aria-selected="${idx === 0 ? 'true' : 'false'}"
          data-book-tab="${idx}"
        >${ch.label}</button>
        ${ch.id === 'letter' && import.meta.env.MODE !== 'single' ? `
          <button type="button" class="book-tab" role="tab" aria-selected="false"
            title="进入《这一枝还有位置》" data-game>游戏</button>` : ''}
      `
    ).join('');

    this._el.innerHTML = `
      <div class="book-3d-stage">
        <div class="book-hardcover">
          <div class="book-tabs" role="tablist" aria-label="圣诞手账章节">${tabsHtml}</div>
          <article class="letter-card book-card">
            <div class="book-spine" aria-hidden="true"></div>
            <div class="book-page-viewport">
              <div class="book-page-body"></div>
              <div class="book-under-shadow" aria-hidden="true"></div>
              <div class="book-turn-sheet" aria-hidden="true" inert>
                <div class="book-turn-sheet__front">
                  <div class="book-turn-sheet__content"></div>
                  <div class="book-turn-sheet__sheen"></div>
                </div>
                <div class="book-turn-sheet__back"></div>
              </div>
            </div>
            <footer class="book-footer">
              <button type="button" class="book-nav-btn" data-book-nav="prev">上一页</button>
              <span class="book-page-num">1 / ${CHAPTERS.length}</span>
              <button type="button" class="book-nav-btn" data-book-nav="next">下一页</button>
            </footer>
          </article>
        </div>
      </div>
    `;

    this._bodyEl = this._el.querySelector('.book-page-body');
    this._underShadowEl = this._el.querySelector('.book-under-shadow');
    this._sheetEl = this._el.querySelector('.book-turn-sheet');
    this._sheetFrontEl = this._el.querySelector('.book-turn-sheet__content');
    this._pageNumEl = this._el.querySelector('.book-page-num');
    this._prevBtn = this._el.querySelector('[data-book-nav="prev"]');
    this._nextBtn = this._el.querySelector('[data-book-nav="next"]');

    // 游戏直接打开独立页面，不占用手账页码。
    this._el.querySelector('[data-game]')?.addEventListener('click', () => {
      history.replaceState({ ...history.state, fromGame: true }, '');
      location.assign('./game/index.html#card');
    });
    this._el.querySelectorAll('[data-book-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.turnToPage(Number(btn.dataset.bookTab));
      });
    });

    this._prevBtn?.addEventListener('click', () => {
      if (this._pageIndex > 0) this.turnToPage(this._pageIndex - 1);
    });

    this._nextBtn?.addEventListener('click', () => {
      if (this._pageIndex < CHAPTERS.length - 1) this.turnToPage(this._pageIndex + 1);
    });
  }

  /**
   * 3D 立体精装手账翻页动效（带动态折影、纸面高光扫过与书脊景深收折，严格限定在书框内）
   */
  turnToPage(targetIndex) {
    const safeIdx = Math.max(0, Math.min(CHAPTERS.length - 1, targetIndex));
    if (this._isFlipping) {
      this._queuedPage = safeIdx;
      return;
    }
    if (safeIdx === this._pageIndex) return;
    if (this._pageIndex===1) this._bus.emit(EVENTS.WORKSHOP,{tool:'leave'});
    this._bodyEl.scrollTop = 0;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !this._sheetEl || !this._sheetFrontEl) {
      this._pageIndex = safeIdx;
      this._renderPageContent();
      return;
    }

    this._isFlipping = true;
    const isForward = safeIdx > this._pageIndex;

    // 向前翻：当前页放在翻页纸上向书脊翻走，新页在底层随阴影散去显现
    // 向后翻：新页放在翻页纸上从书脊翻回盖住旧页
    if (isForward) {
      this._sheetFrontEl.innerHTML = this._bodyEl.innerHTML;
      this._pageIndex = safeIdx;
      this._renderPageContent();
    } else {
      const prevHtml = this._bodyEl.innerHTML;
      this._pageIndex = safeIdx;
      this._renderPageContent();
      this._sheetFrontEl.innerHTML = this._bodyEl.innerHTML;
      this._bodyEl.innerHTML = prevHtml;
    }

    this._sheetEl.classList.remove('is-flipping-next', 'is-flipping-prev');
    this._underShadowEl?.classList.remove('is-shadow-next', 'is-shadow-prev');
    void this._sheetEl.offsetWidth;

    this._sheetEl.classList.add(isForward ? 'is-flipping-next' : 'is-flipping-prev');
    this._underShadowEl?.classList.add(isForward ? 'is-shadow-next' : 'is-shadow-prev');

    window.setTimeout(() => {
      if (!isForward) {
        this._renderPageContent();
      }
      this._sheetEl?.classList.remove('is-flipping-next', 'is-flipping-prev');
      this._underShadowEl?.classList.remove('is-shadow-next', 'is-shadow-prev');
      if (this._sheetFrontEl) this._sheetFrontEl.innerHTML = '';
      this._isFlipping = false;
      if (this._queuedPage != null) {
        const next = this._queuedPage;
        this._queuedPage = null;
        this.turnToPage(next);
      }
    }, 640);
  }

  _renderPageContent() {
    if (!this._bodyEl) return;

    // 同步顶部书签与底部分页
    this._el.querySelectorAll('[data-book-tab]').forEach((btn) => {
      const active = Number(btn.dataset.bookTab) === this._pageIndex;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', String(active));
    });
    if (this._pageNumEl) {
      this._pageNumEl.textContent = `${this._pageIndex + 1} / ${CHAPTERS.length}`;
    }
    if (this._prevBtn) this._prevBtn.disabled = this._pageIndex === 0;
    if (this._nextBtn) this._nextBtn.disabled = this._pageIndex === CHAPTERS.length - 1;

    if (this._pageIndex === 0) {
      this._renderLetterPage();
    } else if (this._pageIndex === 1) {
      renderWorkshop(this._bodyEl,this._tree,this._bus);
    } else if (this._pageIndex === 2) {
      this._renderAlbumPage();
    } else if (this._pageIndex === 3) {
      this._renderWondersPage();
    } else {
      this._renderFortuneWishPage();
    }
  }

  _renderLetterPage() {
    const { meta, messages, photos, strings } = this._config;
    const senderHtml = meta.sender
      ? `<p class="letter-card__sender">${this._escape(meta.sender)}${this._escape(strings.letter.senderSuffix)}</p>`
      : '';
    const enHtml = messages.en
      ? `<p class="letter-card__body-en">${this._escape(messages.en)}</p>`
      : '';
    const secretHtml =
      this._secretUnlocked && messages.secretNote
        ? `<p class="letter-card__secret">${this._escape(messages.secretNote)}</p>`
        : '';

    const quickThumbs = photos
      .map((photo, index) => {
        const thumbSrc = resolvePhotoSrc(photo, index);
        const viewedClass = this._viewedIndices.has(index) ? ' is-viewed' : '';
        return `
          <button type="button" class="letter-photo-btn${viewedClass}" data-photo-index="${index}" aria-label="查看${this._escape(photo.title || `第 ${index + 1} 张照片`)}">
            <img src="${this._escape(thumbSrc)}" alt="${this._escape(photo.title || `照片 ${index + 1}`)}" />
          </button>
        `;
      })
      .join('');

    this._bodyEl.innerHTML = `
      <div class="book-letter-wrap">
        <div class="letter-card__head">
          <p class="letter-card__salutation">${this._escape(strings.letter.salutationPrefix)}${this._escape(meta.recipient)}：</p>
          <span class="letter-card__date">${this._escape(meta.year)} · 冬</span>
        </div>
        <h2 class="letter-card__title">${this._escape(messages.title || strings.letter.greetingTitle)}</h2>
        <p class="letter-card__body-zh">${this._escape(messages.zh)}</p>
        ${enHtml}
        ${secretHtml}
        ${senderHtml}
        <div class="letter-photos">
          ${this._pinned?`<span class="pinned-badge">${keepsake('badge')}${this._pinned}</span>`:''}
          <p class="letter-photos__label">${this._escape(strings.letter.photosEntryTitle)}</p>
          <div class="letter-photos__grid">${quickThumbs}</div>
        </div>
      </div>
    `;

    this._bodyEl.querySelectorAll('.letter-photo-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._bus.emit(EVENTS.ORNAMENT_SELECT, { index: Number(btn.dataset.photoIndex), source: 'letter' });
      });
    });
  }

  _renderAlbumPage() {
    const { photos } = this._config;
    const cards = photos
      .map((photo, index) => {
        const src = resolvePhotoSrc(photo, index);
        const viewed = this._viewedIndices.has(index);
        return `
          <button type="button" class="polaroid-tile ${viewed ? 'is-viewed' : ''}" data-photo-index="${index}">
            <div class="polaroid-tile__frame">
              <img src="${this._escape(src)}" alt="${this._escape(photo.title || `照片 ${index + 1}`)}" />
              ${viewed ? '<span class="polaroid-tile__badge" aria-label="已翻阅">✓</span>' : ''}
            </div>
            <div class="polaroid-tile__meta">
              <span class="polaroid-tile__title">${this._escape(photo.title || `回忆 ${index + 1}`)}</span>
              <span class="polaroid-tile__date">${this._escape(photo.date || '')}</span>
            </div>
          </button>
        `;
      })
      .join('');

    this._bodyEl.innerHTML = `
      <h2 class="book-chapter-title">时光相册</h2>
      <p class="book-chapter-sub">已翻阅 ${this._viewedIndices.size} / ${photos.length} 枚挂件回忆，点击可查看原图与背面明信片。</p>
      <div class="polaroid-grid">${cards}</div>
    `;

    this._bodyEl.querySelectorAll('.polaroid-tile').forEach((btn) => {
      btn.addEventListener('click', () => {
        this._bus.emit(EVENTS.ORNAMENT_SELECT, { index: Number(btn.dataset.photoIndex), source: 'album' });
      });
    });
  }

  _renderWondersPage() {
    const rows = WONDERS_LIST.map((w) => {
      const done = this._wonders.has(w.id);
      return `
        <div class="wonder-stamp-row ${done ? 'is-done' : ''}">
          ${keepsake(w.art)}
          <div class="wonder-stamp-row__info">
            <strong>${w.name}</strong>
            <span>${w.hint}</span>
          </div>
          <span class="wonder-stamp-seal">${done ? '已点亮' : '待发现'}</span>
        </div>
      `;
    }).join('');

    const moods = [
      { id: 'hearth', label: '炉火暖冬' },
      { id: 'aurora', label: '极光雪夜' },
      { id: 'midnight', label: '星河午夜' },
    ];
    const moodBtns = moods
      .map(
        (m) => `
          <button type="button" class="book-mood-btn ${this._mood === m.id ? 'is-active' : ''}" data-mood="${m.id}">${m.label}</button>
        `
      )
      .join('');

    this._bodyEl.innerHTML = `
      <h2 class="book-chapter-title">冬夜奇迹 · ${this._wonders.size} / 5</h2>
      <p class="book-chapter-sub">集齐五枚印章，点亮极光。</p>
      <div class="wonder-stamp-list">${rows}</div>
      <div class="book-mood-bar">
        <span class="book-mood-label">光影氛围 <button class="motion-btn" data-motion>开启摇一摇</button></span>
        <div class="book-mood-group">${moodBtns}</div>
      </div>
    `;

    const motion = this._bodyEl.querySelector('[data-motion]');
    motion.hidden = !window.DeviceMotionEvent || !matchMedia('(any-pointer: coarse)').matches;
    motion.textContent = this._motion ? '关闭摇一摇' : '开启摇一摇';
    motion.onclick = async () => {
      if (!this._motion) {
        try {
          const ask = window.DeviceMotionEvent.requestPermission;
          if (ask && await ask.call(window.DeviceMotionEvent) !== 'granted') throw Error();
        } catch {
          motion.textContent = '权限未开启 · 可长按吹雪';
          return;
        }
      }
      this._motion = !this._motion;
      this._bus.emit(EVENTS.WORKSHOP,{tool:'motion',value:this._motion});
      this._renderPageContent();
    };
    this._bodyEl.querySelectorAll('[data-mood]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mood = btn.dataset.mood;
        this._mood = mood;
        document.body.dataset.mood = mood;
        this._bus.emit(EVENTS.MOOD_CHANGE, { mood });
      });
    });
  }

  _renderFortuneWishPage() {
    const opened = this._gifts.filter(g=>g.open);

    const wishHtml = this._savedWish
      ? `<p class="book-saved-wish">已放飞星愿：「${this._escape(this._savedWish)}」</p>`
      : '';

    this._bodyEl.innerHTML = `
      <h2 class="book-chapter-title">树下的礼物 · ${opened.length} / 3</h2>
      <p class="book-chapter-sub">轻点丝带拆礼物，也可以直接点树下的礼盒。</p>
      <div class="gift-trio">${this._gifts.map((g,i)=>`
        <button data-gift="${i}" class="${g.open?'opened':''}" ${g.open?'disabled':''}
          aria-label="${g.open?`${g.title} · ${g.name}`:`拆开第 ${i+1} 份礼物 · ${WRAPPINGS[i].label}`}">
          <span class="gift-art">${keepsake(WRAPPINGS[i].art)}${g.open?keepsake(g.kind):''}</span>
          ${g.open?g.title:WRAPPINGS[i].label}
        </button>`).join('')}</div>
      <div class="rewards" aria-live="polite">${opened.map(g=>`<div>${keepsake(g.kind)}${g.name}
        ${g.kind==='music'?'<button data-song>再听一次</button>':''}
        ${g.kind==='badge'?`<button data-pin>${this._pinned?'已贴到来信':'贴在来信上'}</button>`:''}</div>`).join('')}</div>
      <div class="book-action-row">
        <button type="button" class="book-cta-btn" data-capture>${keepsake('camera')}定格纪念照</button>
        <button type="button" class="book-cta-btn book-cta-btn--gold" data-action="open-wish">${keepsake('lantern')}放飞星愿灯</button>
      </div>
      ${wishHtml}
    `;

    this._bodyEl.querySelectorAll('[data-gift]').forEach(btn=>btn.onclick=()=>{
      this._bus.emit(EVENTS.OPEN_GIFT,{index:Number(btn.dataset.gift)});
    });
    this._bodyEl.querySelector('[data-song]')?.addEventListener('click',()=>this._bus.emit(EVENTS.NOTE,{song:true}));
    this._bodyEl.querySelector('[data-pin]')?.addEventListener('click',()=>{
      this._pinned = opened.find(g=>g.kind==='badge').name;
      this.turnToPage(0);
    });
    this._bodyEl.querySelector('[data-capture]').onclick=()=>this._bus.emit(EVENTS.CAPTURE);

    this._bodyEl.querySelector('[data-action="open-wish"]')?.addEventListener('click', () => {
      this._bus.emit(EVENTS.WISH_MODAL_OPEN);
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
