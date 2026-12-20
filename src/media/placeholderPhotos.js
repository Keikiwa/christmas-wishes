/**
 * 诗意冬日绘本风内置插画生成器
 * 当用户尚未放入私人照片（photo.src 为空）时，生成 4 幅协调横竖画幅的温暖圣诞绘本插画（DataURL），
 * 确保挂件裁切、3D 翻牌与横竖图适配均拥有高级节日美感，无开发态占位文字破坏氛围。
 */

const PLACEHOLDER_PALETTES = [
  {
    width: 960,
    height: 720,
    bgTop: '#0b1e1a',
    bgMid: '#17382e',
    bgBottom: '#234a3a',
    glow: '#ffda8e',
    accent: '#e0a958',
    motif: 'cabin',
    caption: '雪夜暖灯',
  },
  {
    width: 720,
    height: 960,
    bgTop: '#0d182b',
    bgMid: '#182b47',
    bgBottom: '#263f61',
    glow: '#f9e3ad',
    accent: '#d8b468',
    motif: 'tree',
    caption: '星光松林',
  },
  {
    width: 960,
    height: 600,
    bgTop: '#240f15',
    bgMid: '#3d1921',
    bgBottom: '#57272c',
    glow: '#ffd18b',
    accent: '#e5ae63',
    motif: 'cocoa',
    caption: '炉边热可可',
  },
  {
    width: 760,
    height: 950,
    bgTop: '#0d1f21',
    bgMid: '#173335',
    bgBottom: '#224947',
    glow: '#f6dfa4',
    accent: '#d4a657',
    motif: 'window',
    caption: '平安夜雪窗',
  },
];

const cache = new Map();

export function getPlaceholderPhotoDataUrl(index = 0, title = '') {
  const key = `${index}:${title}`;
  if (cache.has(key)) return cache.get(key);

  const spec = PLACEHOLDER_PALETTES[index % PLACEHOLDER_PALETTES.length];
  const canvas = document.createElement('canvas');
  canvas.width = spec.width;
  canvas.height = spec.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const { width: w, height: h } = spec;

  // 1. 多段夜空渐变底色
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, spec.bgTop);
  bg.addColorStop(0.55, spec.bgMid);
  bg.addColorStop(1, spec.bgBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 2. 柔焦暖光散景光晕
  const rad = ctx.createRadialGradient(w * 0.5, h * 0.44, 16, w * 0.5, h * 0.44, Math.max(w, h) * 0.56);
  rad.addColorStop(0, 'rgba(255, 224, 156, 0.36)');
  rad.addColorStop(0.45, 'rgba(216, 175, 102, 0.12)');
  rad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, w, h);

  // 3. 大颗柔和散景光斑
  for (let i = 0; i < 12; i += 1) {
    const bx = (((i * 211 + index * 97) % 880) / 880 + 0.06) * w;
    const by = (((i * 157 + index * 61) % 720) / 720 + 0.06) * h;
    const br = Math.min(w, h) * (0.025 + (i % 4) * 0.014);
    const bGrad = ctx.createRadialGradient(bx, by, 0, bx, by, br);
    bGrad.addColorStop(0, 'rgba(255, 236, 188, 0.22)');
    bGrad.addColorStop(1, 'rgba(255, 236, 188, 0)');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. 主题绘本场景绘制
  ctx.save();
  if (spec.motif === 'cabin') {
    drawCabinScene(ctx, w, h, spec);
  } else if (spec.motif === 'tree') {
    drawTreeScene(ctx, w, h, spec);
  } else if (spec.motif === 'cocoa') {
    drawCocoaScene(ctx, w, h, spec);
  } else {
    drawWindowScene(ctx, w, h, spec);
  }
  ctx.restore();

  // 5. 细密飘雪星点
  for (let i = 0; i < 64; i += 1) {
    const sx = ((i * 173 + index * 59) % 940) / 940 * w;
    const sy = ((i * 229 + index * 37) % 860) / 860 * h;
    const sr = 1.2 + (i % 4) * 0.95;
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, Math.PI * 2);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 246, 220, 0.78)' : 'rgba(255, 255, 255, 0.48)';
    ctx.fill();
  }

  // 6. 精致暗角 + 细金画框内线
  const vig = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.34, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(4, 10, 8, 0.48)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  const pad = Math.min(w, h) * 0.045;
  ctx.strokeStyle = 'rgba(241, 220, 167, 0.38)';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(pad, pad, w - pad * 2, h - pad * 2);

  // 7. 底部优雅衬线印记
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(250, 236, 200, 0.92)';
  ctx.font = `600 ${Math.round(Math.min(w, h) * 0.048)}px "Songti SC", "STSong", "SimSun", Georgia, serif`;
  ctx.fillText(title || spec.caption, w * 0.5, h * 0.915);

  const url = canvas.toDataURL('image/png');
  cache.set(key, url);
  return url;
}

function drawCabinScene(ctx, w, h, spec) {
  // 远山雪坡
  ctx.fillStyle = 'rgba(13, 35, 28, 0.85)';
  ctx.beginPath();
  ctx.moveTo(0, h * 0.72);
  ctx.quadraticCurveTo(w * 0.28, h * 0.54, w * 0.58, h * 0.66);
  ctx.quadraticCurveTo(w * 0.82, h * 0.58, w, h * 0.7);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // 近景雪丘
  const snowGrad = ctx.createLinearGradient(0, h * 0.64, 0, h);
  snowGrad.addColorStop(0, '#d8e3dc');
  snowGrad.addColorStop(0.45, '#9ab2a7');
  snowGrad.addColorStop(1, '#314f44');
  ctx.fillStyle = snowGrad;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.74);
  ctx.quadraticCurveTo(w * 0.45, h * 0.62, w, h * 0.76);
  ctx.lineTo(w, h);
  ctx.lineTo(0, h);
  ctx.closePath();
  ctx.fill();

  // 两侧松树剪影
  drawMiniPine(ctx, w * 0.2, h * 0.67, h * 0.18, '#0c241c');
  drawMiniPine(ctx, w * 0.28, h * 0.66, h * 0.13, '#102d23');
  drawMiniPine(ctx, w * 0.77, h * 0.68, h * 0.19, '#0c241c');
  drawMiniPine(ctx, w * 0.85, h * 0.71, h * 0.14, '#113025');

  // 中央暖光木屋
  const cx = w * 0.5;
  const baseY = h * 0.69;
  const cw = w * 0.24;
  const ch = h * 0.18;

  // 窗户投射到雪地的暖光
  const spill = ctx.createRadialGradient(cx, baseY + 12, 8, cx, baseY + 26, cw * 0.9);
  spill.addColorStop(0, 'rgba(255, 212, 128, 0.52)');
  spill.addColorStop(1, 'rgba(255, 212, 128, 0)');
  ctx.fillStyle = spill;
  ctx.fillRect(cx - cw, baseY - 20, cw * 2, h * 0.22);

  // 烟囱与袅袅白烟
  ctx.fillStyle = '#3a241b';
  ctx.fillRect(cx + cw * 0.2, baseY - ch * 1.48, cw * 0.12, ch * 0.55);
  ctx.strokeStyle = 'rgba(244, 240, 232, 0.36)';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx + cw * 0.26, baseY - ch * 1.54);
  ctx.bezierCurveTo(cx + cw * 0.2, baseY - ch * 1.9, cx + cw * 0.42, baseY - ch * 2.1, cx + cw * 0.32, baseY - ch * 2.45);
  ctx.stroke();

  // 屋身
  ctx.fillStyle = '#3e271c';
  ctx.fillRect(cx - cw * 0.5, baseY - ch, cw, ch);

  // 厚雪屋顶
  ctx.fillStyle = '#edf1ee';
  ctx.beginPath();
  ctx.moveTo(cx - cw * 0.64, baseY - ch + 8);
  ctx.lineTo(cx, baseY - ch * 1.72);
  ctx.lineTo(cx + cw * 0.64, baseY - ch + 8);
  ctx.closePath();
  ctx.fill();

  // 暖光窗格
  ctx.fillStyle = spec.glow;
  ctx.shadowColor = '#ffbe55';
  ctx.shadowBlur = 24;
  ctx.fillRect(cx - cw * 0.28, baseY - ch * 0.66, cw * 0.22, ch * 0.34);
  ctx.fillRect(cx + cw * 0.06, baseY - ch * 0.66, cw * 0.22, ch * 0.34);
  ctx.shadowBlur = 0;

  // 弯月
  ctx.fillStyle = '#f8e6b8';
  ctx.beginPath();
  ctx.arc(w * 0.78, h * 0.22, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = spec.bgTop;
  ctx.beginPath();
  ctx.arc(w * 0.78 + 10, h * 0.22 - 6, 24, 0, Math.PI * 2);
  ctx.fill();
}

function drawTreeScene(ctx, w, h, spec) {
  // 柔和极光弧带
  const aur = ctx.createLinearGradient(0, h * 0.14, w, h * 0.36);
  aur.addColorStop(0, 'rgba(94, 214, 178, 0)');
  aur.addColorStop(0.5, 'rgba(130, 232, 198, 0.24)');
  aur.addColorStop(1, 'rgba(168, 192, 255, 0)');
  ctx.fillStyle = aur;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.28);
  ctx.quadraticCurveTo(w * 0.46, h * 0.12, w, h * 0.26);
  ctx.lineTo(w, h * 0.38);
  ctx.quadraticCurveTo(w * 0.48, h * 0.24, 0, h * 0.39);
  ctx.closePath();
  ctx.fill();

  // 雪地基座
  ctx.fillStyle = 'rgba(210, 224, 238, 0.22)';
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h * 0.77, w * 0.42, h * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();

  // 中心多层圣诞树
  const cx = w * 0.5;
  const topY = h * 0.22;
  const treeH = h * 0.52;
  const layers = 5;
  for (let i = 0; i < layers; i += 1) {
    const t = i / layers;
    const ly = topY + t * treeH * 0.74;
    const lh = treeH * (0.28 + t * 0.06);
    const lw = w * (0.14 + t * 0.22);
    const g = ctx.createLinearGradient(cx, ly, cx, ly + lh);
    g.addColorStop(0, '#1f4f3c');
    g.addColorStop(1, '#0f2b21');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(cx, ly);
    ctx.lineTo(cx + lw, ly + lh);
    ctx.lineTo(cx - lw, ly + lh);
    ctx.closePath();
    ctx.fill();
  }

  // 圣诞树暖光灯珠
  for (let i = 0; i < 24; i += 1) {
    const frac = 0.14 + (i / 24) * 0.76;
    const py = topY + frac * treeH;
    const spread = w * (0.04 + frac * 0.24);
    const px = cx + Math.sin(i * 2.3) * spread;
    ctx.fillStyle = i % 3 === 0 ? '#e65b50' : spec.glow;
    ctx.shadowColor = spec.glow;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(px, py, 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.shadowBlur = 0;

  // 树顶星芒
  drawStar(ctx, cx, topY - 12, 5, 24, 10, spec.glow);
}

function drawCocoaScene(ctx, w, h, spec) {
  // 温暖木桌
  const desk = ctx.createLinearGradient(0, h * 0.68, 0, h);
  desk.addColorStop(0, '#3e1e18');
  desk.addColorStop(1, '#1d0d0a');
  ctx.fillStyle = desk;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  // 桌面暖光倒影
  const ref = ctx.createRadialGradient(w * 0.5, h * 0.72, 10, w * 0.5, h * 0.72, w * 0.28);
  ref.addColorStop(0, 'rgba(255, 200, 120, 0.34)');
  ref.addColorStop(1, 'rgba(255, 200, 120, 0)');
  ctx.fillStyle = ref;
  ctx.fillRect(0, h * 0.66, w, h * 0.2);

  // 陶瓷热可可杯
  const cx = w * 0.5;
  const cy = h * 0.54;
  const cw = w * 0.22;
  const ch = h * 0.3;

  // 杯柄
  ctx.strokeStyle = '#efe2c8';
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.arc(cx + cw * 0.48, cy + ch * 0.04, ch * 0.25, -Math.PI * 0.45, Math.PI * 0.45);
  ctx.stroke();

  // 杯身
  const cupGrad = ctx.createLinearGradient(cx - cw * 0.5, cy, cx + cw * 0.5, cy);
  cupGrad.addColorStop(0, '#d7c3a1');
  cupGrad.addColorStop(0.35, '#fbf3e4');
  cupGrad.addColorStop(1, '#b69c74');
  ctx.fillStyle = cupGrad;
  ctx.beginPath();
  ctx.roundRect(cx - cw * 0.5, cy - ch * 0.45, cw, ch, [12, 12, 42, 42]);
  ctx.fill();

  // 金色杯口细线
  ctx.strokeStyle = spec.accent;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - cw * 0.46, cy - ch * 0.34);
  ctx.lineTo(cx + cw * 0.46, cy - ch * 0.34);
  ctx.stroke();

  // 袅袅热气
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.42)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  for (let i = -1; i <= 1; i += 1) {
    const sx = cx + i * cw * 0.2;
    ctx.beginPath();
    ctx.moveTo(sx, cy - ch * 0.54);
    ctx.bezierCurveTo(sx - 18, cy - ch * 0.82, sx + 22, cy - ch * 1.05, sx - 4, cy - ch * 1.32);
    ctx.stroke();
  }
}

function drawWindowScene(ctx, w, h, spec) {
  const cx = w * 0.5;
  const winW = w * 0.58;
  const winH = h * 0.62;
  const topY = h * 0.14;

  // 拱形窗内夜空
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, topY + winW * 0.5, winW * 0.5, Math.PI, 0);
  ctx.lineTo(cx + winW * 0.5, topY + winH);
  ctx.lineTo(cx - winW * 0.5, topY + winH);
  ctx.closePath();
  ctx.clip();

  const sky = ctx.createLinearGradient(0, topY, 0, topY + winH);
  sky.addColorStop(0, '#0a1829');
  sky.addColorStop(0.65, '#193550');
  sky.addColorStop(1, '#2d5163');
  ctx.fillStyle = sky;
  ctx.fillRect(cx - winW * 0.5, topY, winW, winH);

  // 窗外弯月与远松
  ctx.fillStyle = '#fae7ba';
  ctx.beginPath();
  ctx.arc(cx - winW * 0.16, topY + winH * 0.28, 30, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#102439';
  ctx.beginPath();
  ctx.arc(cx - winW * 0.16 + 11, topY + winH * 0.28 - 6, 28, 0, Math.PI * 2);
  ctx.fill();

  drawMiniPine(ctx, cx - winW * 0.24, topY + winH, winH * 0.34, '#0c202e');
  drawMiniPine(ctx, cx + winW * 0.22, topY + winH, winH * 0.4, '#091a26');
  drawMiniPine(ctx, cx + winW * 0.02, topY + winH, winH * 0.28, '#102838');
  ctx.restore();

  // 窗棂木框
  ctx.strokeStyle = '#d8b468';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, topY + winW * 0.5, winW * 0.5, Math.PI, 0);
  ctx.lineTo(cx + winW * 0.5, topY + winH);
  ctx.lineTo(cx - winW * 0.5, topY + winH);
  ctx.closePath();
  ctx.stroke();

  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx, topY + winH);
  ctx.moveTo(cx - winW * 0.5, topY + winH * 0.54);
  ctx.lineTo(cx + winW * 0.5, topY + winH * 0.54);
  ctx.stroke();

  // 窗台微光烛火
  const candleX = cx + winW * 0.22;
  const candleY = topY + winH - 28;
  const glow = ctx.createRadialGradient(candleX, candleY - 22, 4, candleX, candleY - 22, 68);
  glow.addColorStop(0, 'rgba(255, 226, 150, 0.72)');
  glow.addColorStop(1, 'rgba(255, 226, 150, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(candleX, candleY - 22, 68, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f5ead6';
  ctx.fillRect(candleX - 9, candleY - 12, 18, 40);
  ctx.fillStyle = '#ffdf8c';
  ctx.beginPath();
  ctx.ellipse(candleX, candleY - 22, 6, 11, 0, 0, Math.PI * 2);
  ctx.fill();
}

function drawMiniPine(ctx, x, baseY, height, color) {
  ctx.fillStyle = color;
  for (let i = 0; i < 3; i += 1) {
    const ty = baseY - height + i * height * 0.26;
    const hw = height * (0.18 + i * 0.11);
    ctx.beginPath();
    ctx.moveTo(x, ty);
    ctx.lineTo(x + hw, ty + height * 0.48);
    ctx.lineTo(x - hw, ty + height * 0.48);
    ctx.closePath();
    ctx.fill();
  }
}

function drawStar(ctx, cx, cy, spikes, outerR, innerR, color) {
  let rot = (Math.PI / 2) * 3;
  const step = Math.PI / spikes;
  ctx.beginPath();
  ctx.moveTo(cx, cy - outerR);
  for (let i = 0; i < spikes; i += 1) {
    ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
    rot += step;
    ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
    rot += step;
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 18;
  ctx.fill();
  ctx.shadowBlur = 0;
}

export function resolvePhotoSrc(photo, index) {
  if (photo && photo.src) return photo.src;
  return getPlaceholderPhotoDataUrl(index, photo?.title || '');
}
