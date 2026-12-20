import * as THREE from 'three';

/**
 * 金色底座铭牌刻字生成器
 * 使用离屏高清 Canvas 动态绘制「致 [收件人] · [年份]」金属铭牌贴图与微凸 bumpMap，
 * 支持在 EVENTS.CONFIG_UPDATED 时实时刷新刻字内容。
 */
export class PlaqueGenerator {
  constructor({ config }) {
    this._config = config;
    this._colorCanvas = document.createElement('canvas');
    this._colorCanvas.width = 1024;
    this._colorCanvas.height = 256;

    this._bumpCanvas = document.createElement('canvas');
    this._bumpCanvas.width = 1024;
    this._bumpCanvas.height = 256;

    this.colorTexture = null;
    this.bumpTexture = null;
  }

  createTextures() {
    const { recipient, year } = this._config.meta;
    this._draw(recipient, year);

    this.colorTexture = new THREE.CanvasTexture(this._colorCanvas);
    this.colorTexture.colorSpace = THREE.SRGBColorSpace;
    this.colorTexture.anisotropy = 8;

    this.bumpTexture = new THREE.CanvasTexture(this._bumpCanvas);
    this.bumpTexture.anisotropy = 4;

    return {
      map: this.colorTexture,
      bumpMap: this.bumpTexture,
    };
  }

  updateText({ recipient, year }) {
    this._draw(recipient, year);
    if (this.colorTexture) this.colorTexture.needsUpdate = true;
    if (this.bumpTexture) this.bumpTexture.needsUpdate = true;
  }

  _draw(recipient = '亲爱的朋友', year = '2026') {
    const w = this._colorCanvas.width;
    const h = this._colorCanvas.height;
    const ctx = this._colorCanvas.getContext('2d');
    const bCtx = this._bumpCanvas.getContext('2d');
    if (!ctx || !bCtx) return;

    // 1. 香槟金拉丝金属底色
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#c69f56');
    grad.addColorStop(0.28, '#f0d699');
    grad.addColorStop(0.52, '#d8b468');
    grad.addColorStop(0.76, '#f4dfa8');
    grad.addColorStop(1, '#a9813b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 细微横向拉丝纹理
    ctx.strokeStyle = 'rgba(255, 248, 224, 0.14)';
    ctx.lineWidth = 1;
    for (let y = 4; y < h; y += 5) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // 凹凸图底色（中灰）
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, w, h);

    // 2. 双层细金装饰边线与四角铆钉
    ctx.strokeStyle = '#6f4e1c';
    ctx.lineWidth = 5;
    ctx.strokeRect(18, 18, w - 36, h - 36);
    ctx.strokeStyle = 'rgba(255, 246, 218, 0.72)';
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 28, w - 56, h - 56);

    bCtx.strokeStyle = '#d8d8d8';
    bCtx.lineWidth = 5;
    bCtx.strokeRect(18, 18, w - 36, h - 36);

    const rivets = [
      [44, 44],
      [w - 44, 44],
      [44, h - 44],
      [w - 44, h - 44],
    ];
    for (const [rx, ry] of rivets) {
      ctx.beginPath();
      ctx.arc(rx, ry, 7, 0, Math.PI * 2);
      ctx.fillStyle = '#825d22';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(rx - 1.5, ry - 1.5, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#fff0c4';
      ctx.fill();

      bCtx.beginPath();
      bCtx.arc(rx, ry, 7, 0, Math.PI * 2);
      bCtx.fillStyle = '#ffffff';
      bCtx.fill();
    }

    // 3. 铭牌刻字（自动适配文字长度，保证清晰优雅）
    const safeRecipient = String(recipient || '亲爱的朋友').trim();
    const safeYear = String(year || '2026').trim();
    const text = `致 ${safeRecipient} · ${safeYear}`;

    let fontSize = 68;
    const fontFamily = '"Songti SC", "STSong", "Noto Serif SC", "SimSun", Georgia, serif';
    ctx.font = `600 ${fontSize}px ${fontFamily}`;
    const maxTextWidth = w - 160;
    while (ctx.measureText(text).width > maxTextWidth && fontSize > 34) {
      fontSize -= 4;
      ctx.font = `600 ${fontSize}px ${fontFamily}`;
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // 浅金下缘高光（模拟凹刻反光）
    ctx.fillStyle = 'rgba(255, 248, 224, 0.78)';
    ctx.fillText(text, w / 2, h / 2 + 2.5);

    // 深古铜刻字主体
    ctx.fillStyle = '#3b2609';
    ctx.fillText(text, w / 2, h / 2);

    // 凹凸贴图同步刻痕（暗色下凹）
    bCtx.font = ctx.font;
    bCtx.textAlign = 'center';
    bCtx.textBaseline = 'middle';
    bCtx.fillStyle = '#222222';
    bCtx.fillText(text, w / 2, h / 2);
  }

  dispose() {
    this.colorTexture?.dispose();
    this.bumpTexture?.dispose();
  }
}
