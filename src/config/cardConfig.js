import { getThemePreset } from './themes.js';
import { UI_STRINGS_ZH } from './strings.zh.js';

/**
 * 单一数据源配置中心（Single Source of Truth）
 * 修改收件人、赠送人、祝福语、照片与 BGM 均只需改动此处。
 */
export const DEFAULT_CARD_CONFIG = {
  meta: {
    recipient: '亲爱的朋友',
    sender: '折木柯南',
    year: '2026',
    sealMark: '', // 留空使用雪花浮雕，也可改为赠送人首字
  },
  messages: {
    title: '圣诞快乐',
    zh: '还记得那些一起走过的冬夜吗？路灯把影子拉得好长，我们总有说不完的话。\n这一次，我把雪、灯火和几段回忆装进了水晶球。愿你忙碌了一年，也能给自己留一个慢悠悠的晚上。',
    en: '',
    // 浏览完所有照片后在信纸角落悄悄浮现的彩蛋寄语（留空则不触发）
    secretNote: '谢谢你一路同行，愿新的一年里，所有美好都如约而至。',
  },
  themeId: 'pineGold',
  // 动态照片数组（支持任意 1~N 张，当前为占位配置，放入真实照片后替换 src 即可）
  photos: [
    {
      id: 'photo-1',
      title: '回忆碎片 · 一',
      src: '',
      focalPoint: [0.5, 0.35],
      date: '2026.12',
      note: '那些一起笑过的瞬间，都藏在冬夜的暖光里。',
    },
    {
      id: 'photo-2',
      title: '回忆碎片 · 二',
      src: '',
      focalPoint: [0.5, 0.35],
      date: '2026.12',
      note: '挂最后一颗星星的时候，谁也够不着树顶。',
    },
    {
      id: 'photo-3',
      title: '回忆碎片 · 三',
      src: '',
      focalPoint: [0.5, 0.35],
      date: '2026.12',
      note: '热可可上浮着两颗棉花糖，窗外刚好开始下雪。',
    },
    {
      id: 'photo-4',
      title: '回忆碎片 · 四',
      src: '',
      focalPoint: [0.5, 0.35],
      date: '2026.12',
      note: '那晚趴在窗边数星星，数着数着就忘了时间。',
    },
  ],
  media: {
    bgmSrc: '', // 可选覆盖单曲（如通过定制面板上传本地 MP3）
    playlist: [
      {
        id: 'jingle-bells',
        title: 'Jingle Bells',
        artist: '音乐会爵士纯钢琴',
        src: './assets/audio/01-jingle-bells.mp3',
      },
      {
        id: 'we-wish-you',
        title: 'We Wish You a Merry Christmas',
        artist: '温暖圣诞纯钢琴',
        src: './assets/audio/02-we-wish-you-a-merry-christmas.mp3',
      },
      {
        id: 'mr-lawrence',
        title: 'Merry Christmas Mr. Lawrence',
        artist: '坂本龙一 · 原版纯钢琴',
        src: './assets/audio/03-merry-christmas-mr-lawrence.mp3',
      },
      {
        id: 'santa-ni-naritai',
        title: 'サンタになりたい（我想成为圣诞老人）',
        artist: '高木同学 · 抒情纯钢琴',
        src: './assets/audio/04-santa-ni-naritai-piano.mp3',
      },
    ],
    introVideoSrc: '', // 可选开场视频: './assets/video/intro.mp4'
    blenderModelSrc: './assets/models/winter_globe.meshopt.glb',
    enableSubtleSfx: true,
  },
  performance: {
    low: { maxDpr: 1.35, snowCount: 160, enablePostGlow: false },
    medium: { maxDpr: 1.75, snowCount: 380, enablePostGlow: true },
    high: { maxDpr: 2.0, snowCount: 560, enablePostGlow: true },
  },
  strings: UI_STRINGS_ZH,
};

/**
 * 合并默认配置、全局注入配置（用于导出单文件 HTML）与 URL 查询参数
 * 支持 URL 参数示例：?to=小明&from=折木柯南&year=2026&theme=pineGold&edit=1
 */
export function resolveCardConfig(search = window.location.search) {
  const injected = window.__CHRISTMAS_CARD_CONFIG__ || {};
  const params = new URLSearchParams(search);

  const merged = {
    ...DEFAULT_CARD_CONFIG,
    ...injected,
    meta: {
      ...DEFAULT_CARD_CONFIG.meta,
      ...(injected.meta || {}),
    },
    messages: {
      ...DEFAULT_CARD_CONFIG.messages,
      ...(injected.messages || {}),
    },
    media: {
      ...DEFAULT_CARD_CONFIG.media,
      ...(injected.media || {}),
    },
    photos: Array.isArray(injected.photos)
      ? injected.photos
      : DEFAULT_CARD_CONFIG.photos.map((p) => ({ ...p })),
    strings: {
      ...UI_STRINGS_ZH,
      ...(injected.strings || {}),
    },
  };

  if (params.has('to')) merged.meta.recipient = params.get('to').trim() || merged.meta.recipient;
  if (params.has('from')) merged.meta.sender = params.get('from').trim();
  if (params.has('year')) merged.meta.year = params.get('year').trim() || merged.meta.year;
  if (params.has('theme')) merged.themeId = params.get('theme').trim() || merged.themeId;

  merged.theme = getThemePreset(merged.themeId);
  merged.isEditMode = params.get('edit') === '1';
  merged.qualityTier = detectQualityTier();
  merged.qualityProfile = merged.performance[merged.qualityTier];

  return merged;
}

export function detectQualityTier() {
  const cores = navigator.hardwareConcurrency || 4;
  const isMobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) ||
    window.matchMedia?.('(max-width: 860px) and (pointer: coarse)').matches;
  if (isMobile) return 'low';
  if (cores <= 6) return 'medium';
  return 'high';
}
