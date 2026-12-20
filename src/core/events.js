/**
 * 全局领域事件常量（模块间通信契约，禁止各模块直接引用彼此 DOM 或内部对象）
 */
export const EVENTS = Object.freeze({
  // 生命周期与状态机
  STATE_CHANGED: 'state:changed',
  CONFIG_UPDATED: 'config:updated',

  // 开卡与重播
  CARD_OPEN_REQUESTED: 'card:open-requested',
  INTRO_SKIPPED: 'intro:skipped',
  INTRO_COMPLETED: 'intro:completed',
  CARD_REPLAY_REQUESTED: 'card:replay-requested',

  // 3D 水晶球交互
  SCENE_READY: 'scene:ready',
  SCENE_FIRST_DRAG: 'scene:first-drag',
  ORBIT_AUTO_TOGGLE: 'orbit:auto-toggle',
  ORBIT_RESET_VIEW: 'orbit:reset-view',
  SNOW_BURST_TRIGGER: 'snow:burst-trigger',
  STAR_EASTER_EGG_TRIGGER: 'star:easter-egg',
  MOOD_CHANGE: 'scene:mood-change',
  WISH_MODAL_OPEN: 'wish:modal-open',
  WISH_SUBMIT: 'wish:submit',
  WONDER_DISCOVERED: 'wonder:discovered',
  WORKSHOP: 'tree:action',
  TREE_STATE: 'tree:state',
  OPEN_GIFT: 'present:open',
  GIFT_REVEALED: 'present:revealed',
  NOTE: 'audio:note',
  BEAT: 'audio:beat',
  NOTICE: 'play:notice',
  CAPTURE: 'scene:capture',
  POSTCARD_READY: 'scene:postcard-ready',
  CHARGE: 'snow:charge',

  // 照片挂件与翻牌
  ORNAMENT_SELECT: 'ornament:select',
  PHOTO_VIEWED: 'photo:viewed',
  ALL_PHOTOS_VIEWED: 'photo:all-viewed',
  PHOTO_MODAL_CLOSE: 'photo:modal-close',

  // 音频控制与点歌台
  AUDIO_TOGGLE: 'audio:toggle',
  AUDIO_TRACK_SELECT: 'audio:track-select',
  AUDIO_TRACK_NEXT: 'audio:track-next',
  AUDIO_STATE_CHANGED: 'audio:state-changed',
  AUDIO_PLAY_FAILED: 'audio:play-failed',

  // 异常与降级
  WEBGL_UNAVAILABLE: 'error:webgl-unavailable',
});
