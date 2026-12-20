import { EVENTS } from '../core/events.js';
import { THEME_PRESETS, getThemePreset } from '../config/themes.js';

/**
 * 隐藏式本地定制面板（?edit=1 或快捷键 Ctrl+Shift+E 唤出，默认对收礼人完全隐藏）
 * 支持：
 * 1. 实时修改收件人、赠送人、年份、火漆印记、主题皮肤、祝福语与照片备注/本地图片替换；
 * 2. 派发 EVENTS.CONFIG_UPDATED 实时同步封面、信纸、弹窗与 3D 底座铭牌刻字；
 * 3. 一键导出 card.config.json 配置文件；
 * 4. 一键导出注入当前自定义配置的独立可离线打开单文件 HTML（致[收件人]_圣诞贺卡.html）。
 */
export class LocalEditorPanel {
  constructor({ container, config, eventBus }) {
    this._el = container;
    this._config = config;
    this._bus = eventBus;
    this._isOpen = false;
    this._mounted = false;

    this._bindShortcut();
    if (this._config.isEditMode) {
      this.open();
    }
  }

  _bindShortcut() {
    window.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'e') {
        e.preventDefault();
        this.toggle();
      }
    });
  }

  toggle() {
    if (this._isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  open() {
    this._isOpen = true;
    this._el.classList.remove('is-hidden');
    if (!this._mounted) {
      this._mounted = true;
      this._render();
    }
  }

  close() {
    this._isOpen = false;
    this._el.classList.add('is-hidden');
  }

  _render() {
    const { meta, messages, photos, themeId } = this._config;
    const themeOptions = Object.values(THEME_PRESETS)
      .map(
        (t) =>
          `<option value="${this._escape(t.id)}" ${t.id === themeId ? 'selected' : ''}>${this._escape(t.label)}</option>`
      )
      .join('');

    const photoFields = photos
      .map(
        (p, idx) => `
          <div class="editor-photo-item" data-photo-idx="${idx}">
            <div class="editor-photo-head">
              <strong>照片 ${idx + 1}</strong>
              <label class="editor-upload-btn">
                替换本地图片
                <input type="file" accept="image/*" data-photo-file="${idx}" hidden />
              </label>
            </div>
            <input type="text" class="editor-input" data-photo-field="title" data-idx="${idx}" value="${this._escape(p.title || '')}" placeholder="照片标题" />
            <input type="text" class="editor-input" data-photo-field="date" data-idx="${idx}" value="${this._escape(p.date || '')}" placeholder="拍摄日期（留空隐藏翻面）" />
            <textarea class="editor-textarea" rows="2" data-photo-field="note" data-idx="${idx}" placeholder="背面一句话回忆">${this._escape(p.note || '')}</textarea>
          </div>
        `
      )
      .join('');

    this._el.innerHTML = `
      <div class="editor-drawer">
        <header class="editor-header">
          <div>
            <h2 class="editor-title">本地贺卡定制面板</h2>
            <p class="editor-sub">快捷键 Ctrl+Shift+E 可随时开关 · 默认对收礼人隐藏</p>
          </div>
          <button type="button" class="editor-close-btn" data-action="close-editor" aria-label="收起定制面板">✕</button>
        </header>

        <div class="editor-body">
          <section class="editor-section">
            <h3 class="editor-section-title">收发人与外观</h3>
            <label class="editor-label">
              <span>收件人姓名</span>
              <input type="text" class="editor-input" name="recipient" value="${this._escape(meta.recipient)}" />
            </label>
            <label class="editor-label">
              <span>赠送人 / 落款（留空则隐藏落款行）</span>
              <input type="text" class="editor-input" name="sender" value="${this._escape(meta.sender)}" />
            </label>
            <div class="editor-row-2">
              <label class="editor-label">
                <span>年份</span>
                <input type="text" class="editor-input" name="year" value="${this._escape(meta.year)}" />
              </label>
              <label class="editor-label">
                <span>火漆印记</span>
                <input type="text" class="editor-input" name="sealMark" placeholder="留空使用雪花浮雕" value="${this._escape(meta.sealMark || '')}" />
              </label>
            </div>
            <label class="editor-label">
              <span>主题配色预设</span>
              <select class="editor-select" name="themeId">${themeOptions}</select>
            </label>
          </section>

          <section class="editor-section">
            <h3 class="editor-section-title">圣诞祝福文案</h3>
            <label class="editor-label">
              <span>中文主祝福</span>
              <textarea class="editor-textarea" rows="3" name="zh">${this._escape(messages.zh)}</textarea>
            </label>
            <label class="editor-label">
              <span>英文 / 副祝福（可留空）</span>
              <textarea class="editor-textarea" rows="2" name="en">${this._escape(messages.en)}</textarea>
            </label>
            <label class="editor-label">
              <span>全览照片后彩蛋寄语（留空不触发）</span>
              <textarea class="editor-textarea" rows="2" name="secretNote">${this._escape(messages.secretNote)}</textarea>
            </label>
          </section>

          <section class="editor-section">
            <h3 class="editor-section-title">背景音乐（可选替换）</h3>
            <label class="editor-upload-btn" style="display:inline-block;text-align:center;padding:8px 10px;">
              上传本地圣诞歌曲 (MP3 / M4A)
              <input type="file" accept="audio/*" data-bgm-file hidden />
            </label>
          </section>

          <section class="editor-section">
            <h3 class="editor-section-title">树上照片挂件（${photos.length} 张）</h3>
            <div class="editor-photo-list">${photoFields}</div>
          </section>
        </div>

        <footer class="editor-footer">
          <button type="button" class="editor-btn editor-btn--secondary" data-action="export-json">导出配置文件</button>
          <button type="button" class="editor-btn editor-btn--primary" data-action="export-html">一键导出专属单文件 HTML</button>
        </footer>
        <p class="editor-status" aria-live="polite"></p>
      </div>
    `;

    this._statusEl = this._el.querySelector('.editor-status');
    this._bindFormEvents();
  }

  _bindFormEvents() {
    this._el.querySelector('[data-action="close-editor"]')?.addEventListener('click', () => this.close());

    const bindInput = (selector, handler) => {
      this._el.querySelector(selector)?.addEventListener('input', (e) => {
        handler(e.target.value);
        this._emitUpdate();
      });
    };

    bindInput('input[name="recipient"]', (v) => {
      this._config.meta.recipient = v;
    });
    bindInput('input[name="sender"]', (v) => {
      this._config.meta.sender = v;
    });
    bindInput('input[name="year"]', (v) => {
      this._config.meta.year = v;
    });
    bindInput('input[name="sealMark"]', (v) => {
      this._config.meta.sealMark = v;
    });
    bindInput('textarea[name="zh"]', (v) => {
      this._config.messages.zh = v;
    });
    bindInput('textarea[name="en"]', (v) => {
      this._config.messages.en = v;
    });
    bindInput('textarea[name="secretNote"]', (v) => {
      this._config.messages.secretNote = v;
    });

    this._el.querySelector('select[name="themeId"]')?.addEventListener('change', (e) => {
      this._config.themeId = e.target.value;
      this._config.theme = getThemePreset(this._config.themeId);
      this._emitUpdate();
    });

    this._el.querySelectorAll('[data-photo-field]').forEach((el) => {
      el.addEventListener('input', (e) => {
        const idx = Number(e.target.dataset.idx);
        const field = e.target.dataset.photoField;
        if (this._config.photos[idx]) {
          this._config.photos[idx][field] = e.target.value;
          this._emitUpdate();
        }
      });
    });

    this._el.querySelectorAll('input[data-photo-file]').forEach((input) => {
      input.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        const idx = Number(e.target.dataset.photoFile);
        if (!file || !this._config.photos[idx]) return;
        const reader = new FileReader();
        reader.onload = () => {
          this._config.photos[idx].src = String(reader.result || '');
          this._emitUpdate();
          this._setStatus(`已替换照片 ${idx + 1}：${file.name}`);
        };
        reader.readAsDataURL(file);
      });
    });

    this._el.querySelector('input[data-bgm-file]')?.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        this._config.media.bgmSrc = String(reader.result || '');
        this._emitUpdate();
        this._setStatus(`已替换圣诞歌曲：${file.name}（导出单文件 HTML 时将自动内联）`);
      };
      reader.readAsDataURL(file);
    });

    this._el.querySelector('[data-action="export-json"]')?.addEventListener('click', () => {
      this._exportJson();
    });

    this._el.querySelector('[data-action="export-html"]')?.addEventListener('click', () => {
      this._exportStandaloneHtml();
    });
  }

  _emitUpdate() {
    this._bus.emit(EVENTS.CONFIG_UPDATED, this._config);
  }

  _buildSerializableConfig() {
    return {
      meta: { ...this._config.meta },
      messages: { ...this._config.messages },
      themeId: this._config.themeId,
      photos: this._config.photos.map((p) => ({ ...p })),
      media: { ...this._config.media },
    };
  }

  _exportJson() {
    const payload = JSON.stringify(this._buildSerializableConfig(), null, 2);
    this._triggerDownload(payload, 'card.config.json', 'application/json;charset=utf-8');
    this._setStatus('已导出 card.config.json');
  }

  _exportStandaloneHtml() {
    const serialized = JSON.stringify(this._buildSerializableConfig()).replaceAll('</script>', '<\\/script>');
    const recipientSafe = (this._config.meta.recipient || '朋友')
      .replace(/[\\/:*?"<>|]/g, '_')
      .trim() || '朋友';

    // 克隆当前文档并清理运行时动态节点，保证导出的单文件 HTML 干净且初始处于火漆封面态
    const docClone = document.documentElement.cloneNode(true);
    docClone.querySelector('#injected-card-config')?.remove();

    const clearIds = [
      'ambient-particles',
      'cover-layer',
      'intro-layer',
      'letter-container',
      'control-bar',
      'photo-modal-layer',
      'wish-modal-layer',
      'vinyl-jukebox',
      'local-editor-layer',
      'fallback-layer',
    ];
    clearIds.forEach((id) => {
      const node = docClone.querySelector(`#${id}`);
      if (node) node.innerHTML = '';
    });

    // 重置各层初始显隐类名，使收礼人打开时从火漆封蜡封面开始体验
    docClone.querySelector('body').dataset.stage = 'cover';
    docClone.querySelector('#cover-layer')?.classList.remove('is-hidden', 'is-opening', 'is-fading');
    docClone.querySelector('#intro-layer')?.classList.add('is-hidden');
    const stage = docClone.querySelector('#scene-layer');
    stage.classList.remove('is-hidden', 'is-scene-active', 'paper-only');
    stage.classList.add('is-cover-mode');
    docClone.querySelector('#local-editor-layer')?.classList.add('is-hidden');
    docClone.querySelector('#globe-placeholder')?.classList.remove('is-hidden');

    const head = docClone.querySelector('head');
    if (head) {
      const configScript = document.createElement('script');
      configScript.id = 'injected-card-config';
      configScript.textContent = `window.__CHRISTMAS_CARD_CONFIG__ = ${serialized};`;
      head.insertBefore(configScript, head.firstChild);
    }

    const html = `<!DOCTYPE html>\n${docClone.outerHTML}`;
    const filename = `致${recipientSafe}_圣诞贺卡.html`;
    this._triggerDownload(html, filename, 'text/html;charset=utf-8');
    this._setStatus(`已导出专属贺卡：${filename}`);
  }

  _triggerDownload(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  _setStatus(msg) {
    if (this._statusEl) {
      this._statusEl.textContent = msg;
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
