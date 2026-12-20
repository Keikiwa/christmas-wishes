import { resolvePhotoSrc } from './placeholderPhotos.js';

/**
 * 图片预解码与尺寸测定器
 * 职责：通过 img.decode() 提前解码并缓存自然宽高，保障金光翻牌首帧零闪图。
 */
export class ImagePreloader {
  constructor({ config }) {
    this._config = config;
    this._cache = new Map();
  }

  async decodePhoto(photo, index = 0) {
    const src = resolvePhotoSrc(photo, index);
    return this.decode(src);
  }

  async decode(src) {
    if (!src) return null;
    if (this._cache.has(src)) return this._cache.get(src);

    const img = new Image();
    img.decoding = 'async';
    img.src = src;

    try {
      if (typeof img.decode === 'function') {
        await img.decode();
      } else {
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
        });
      }
    } catch {
      // 某些环境对 dataURL decode() 可能抛异常，降级等待 complete
      if (!img.complete) {
        await new Promise((resolve) => {
          img.onload = resolve;
          img.onerror = resolve;
        });
      }
    }

    const naturalWidth = img.naturalWidth || 800;
    const naturalHeight = img.naturalHeight || 600;
    const record = {
      src,
      naturalWidth,
      naturalHeight,
      aspectRatio: naturalWidth / Math.max(1, naturalHeight),
    };
    this._cache.set(src, record);
    return record;
  }

  prefetchAll(photos = []) {
    photos.forEach((photo, idx) => {
      this.decodePhoto(photo, idx).catch(() => {});
    });
  }
}
