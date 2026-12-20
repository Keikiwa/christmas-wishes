import '@fontsource/great-vibes/latin-400.css';
import { resolveCardConfig } from './config/cardConfig.js';
import { EVENTS } from './core/events.js';
import { EventBus } from './core/EventBus.js';
import { CardStateMachine, CARD_STATES } from './core/CardStateMachine.js';
import { CoverView } from './ui/CoverView.js';
import { LetterCard } from './ui/LetterCard.js';
import { ControlBar } from './ui/ControlBar.js';
import { VinylJukebox } from './ui/VinylJukebox.js';
import { WishModal } from './ui/WishModal.js';
import { FallbackOverlay } from './ui/FallbackOverlay.js';
import { PhotoFlipModal } from './ui/PhotoFlipModal.js';
import { LocalEditorPanel } from './ui/LocalEditorPanel.js';
import { AudioManager } from './media/AudioManager.js';
import { ImagePreloader } from './media/ImagePreloader.js';
import { SceneManager } from './scene/SceneManager.js';

/**
 * 应用入口装配器（Composition Root · v4 一镜到底 3D + 2.5D 舞台）
 */
function applyThemeTokens(theme) {
  const root = document.documentElement;
  root.style.setProperty('--bg-primary', theme.bgPrimary);
  root.style.setProperty('--bg-radial-center', theme.bgRadialCenter);
  root.style.setProperty('--bg-radial-edge', theme.bgRadialEdge);
  root.style.setProperty('--accent-gold', theme.accentGold);
  root.style.setProperty('--accent-gold-light', theme.accentGoldLight);
  root.style.setProperty('--accent-gold-dark', theme.accentGoldDark);
  root.style.setProperty('--paper-bg', theme.paperBg);
  root.style.setProperty('--paper-text', theme.paperText);
  root.style.setProperty('--paper-subtle', theme.paperSubtle);
  root.style.setProperty('--wax-seal-bg', theme.waxSealBg);
  root.style.setProperty('--wax-seal-edge', theme.waxSealEdge);
  root.style.setProperty('--ambient-glow', theme.ambientGlow);
}

function mountAmbientParticles(container, isLowTier = false) {
  if (!container) return;
  const frag = document.createDocumentFragment();
  const layers = isLowTier
    ? [{ name: 'near', count: 10, minSize: 2, step: 2 }]
    : [
        { name: 'far', count: 7, minSize: 44, step: 16 },
        { name: 'mid', count: 14, minSize: 4, step: 3 },
        { name: 'near', count: 12, minSize: 2, step: 2 },
      ];

  layers.forEach((layer, lIdx) => {
    const wrap = document.createElement('div');
    wrap.className = `parallax-layer parallax-layer--${layer.name}`;
    for (let i = 0; i < layer.count; i += 1) {
      const dot = document.createElement('span');
      dot.className = `ambient-dot ambient-dot--${layer.name}`;
      const size = layer.minSize + ((i * 3 + lIdx) % 5) * layer.step;
      dot.style.width = `${size}px`;
      dot.style.height = `${size}px`;
      dot.style.left = `${(i * 23 + lIdx * 17) % 96}%`;
      dot.style.top = `${(i * 31 + lIdx * 13) % 94}%`;
      dot.style.setProperty('--dur', `${8 + (i % 7) * 2.2}s`);
      dot.style.setProperty('--dx', `${(i % 2 === 0 ? 1 : -1) * (10 + (i % 16))}px`);
      dot.style.setProperty('--dy', `${-14 - (i % 22)}px`);
      wrap.appendChild(dot);
    }
    frag.appendChild(wrap);
  });
  container.appendChild(frag);
}

function mountGlobalParallax() {
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  let tx = 0;
  let ty = 0;
  let cx = 0;
  let cy = 0;
  let raf = null;

  const update = () => {
    cx += (tx - cx) * 0.075;
    cy += (ty - cy) * 0.075;
    document.documentElement.style.setProperty('--px', cx.toFixed(4));
    document.documentElement.style.setProperty('--py', cy.toFixed(4));
    if (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) {
      raf = window.requestAnimationFrame(update);
    } else {
      raf = null;
    }
  };

  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    tx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
    ty = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
    if (!raf) raf = window.requestAnimationFrame(update);
  });
}

function bootstrap() {
  const config = resolveCardConfig();
  document.title = `${config.meta.year} · ${config.strings.pageTitle}`;
  const topbarYearEl = document.getElementById('topbar-year-label');
  if (topbarYearEl) topbarYearEl.textContent = `CHRISTMAS · ${config.meta.year}`;
  applyThemeTokens(config.theme);
  mountAmbientParticles(document.getElementById('ambient-particles'), config.qualityTier === 'low');
  mountGlobalParallax();

  const eventBus = new EventBus();
  const stateMachine = new CardStateMachine(eventBus, CARD_STATES.COVER);

  // 媒体层与统一 3D 引擎层（首帧秒出 3D 信封，非关键照片预解码延后到浏览器空闲时段）
  const audioManager = new AudioManager({ config, eventBus });
  const imagePreloader = new ImagePreloader({ config });
  const schedulePrefetch = () => imagePreloader.prefetchAll(config.photos);
  if (typeof window.requestIdleCallback === 'function') {
    window.requestIdleCallback(schedulePrefetch, { timeout: 1800 });
  } else {
    window.setTimeout(schedulePrefetch, 900);
  }

  const sceneManager = new SceneManager({
    canvas: document.getElementById('globe-canvas'),
    stage: document.getElementById('globe-stage'),
    placeholder: document.getElementById('globe-placeholder'),
    config,
    eventBus,
  });

  // UI 视图层
  new CoverView({
    container: document.getElementById('cover-layer'),
    config,
    eventBus,
  });
  new LetterCard({
    container: document.getElementById('letter-container'),
    config,
    eventBus,
  });
  new ControlBar({
    container: document.getElementById('control-bar'),
    config,
    eventBus,
  });
  new VinylJukebox({
    container: document.getElementById('vinyl-jukebox'),
    config,
    eventBus,
  });
  new WishModal({
    container: document.getElementById('wish-modal-layer'),
    config,
    eventBus,
  });
  new PhotoFlipModal({
    container: document.getElementById('photo-modal-layer'),
    config,
    eventBus,
    imagePreloader,
  });
  new LocalEditorPanel({
    container: document.getElementById('local-editor-layer'),
    config,
    eventBus,
  });
  new FallbackOverlay({
    container: document.getElementById('fallback-layer'),
    config,
    eventBus,
  });

  const sceneLayer = document.getElementById('scene-layer');
  let skipping = false;
  document.getElementById('skip-intro').onclick = () => {
    skipping = true;
    if (stateMachine.current===CARD_STATES.COVER) eventBus.emit(EVENTS.CARD_OPEN_REQUESTED);
    eventBus.emit(EVENTS.INTRO_SKIPPED);
  };
  let paperOnly = false;
  eventBus.on(EVENTS.WEBGL_UNAVAILABLE, () => {
    paperOnly = true;
    sceneLayer.classList.add('paper-only');
    if (stateMachine.current === CARD_STATES.INTRO) stateMachine.transition(CARD_STATES.SCENE);
  });
  const guideHint = document.getElementById('scene-guide-hint');
  if (guideHint) guideHint.textContent = config.strings.controls.guideHint;

  eventBus.on(EVENTS.SCENE_FIRST_DRAG, () => {
    guideHint?.classList.add('is-faded');
  });
  eventBus.on(EVENTS.CHARGE, charging=>{
    guideHint.classList.toggle('charging',charging);
    guideHint.textContent = charging ? '旋风雪蓄力中 · 松手释放' : guideHint.dataset.hint || config.strings.controls.guideHint;
  });
  const railControls=document.querySelector('.rail-controls');
  railControls.querySelectorAll('button').forEach(button=>{
    button.onclick=()=>eventBus.emit(EVENTS.WORKSHOP,{tool:button.dataset.rail});
  });
  eventBus.on(EVENTS.TREE_STATE,({placing,ride,cab,note})=>{
    if (ride && railControls.hidden && matchMedia('(max-width: 739px)').matches) {
      document.getElementById('globe-stage').scrollIntoView({
        block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
      });
    }
    guideHint.hidden=ride;
    railControls.hidden=!ride;
    railControls.querySelector('[data-rail=cab]').textContent=cab?'切到环树全景':'切到驾驶室';
    const hint = placing ? '轻点树枝，挂上选中的装饰' :
      note>=0 ? '轻敲金色光圈里的彩球' : '';
    guideHint.dataset.hint = hint;
    guideHint.classList.toggle('is-guiding',Boolean(hint));
    guideHint.textContent = hint || config.strings.controls.guideHint;
  });

  // 串联核心状态流转（一镜到底：COVER -> INTRO(3D拆信+宝球绽放中) -> SCENE <-> PHOTO_VIEWER）
  eventBus.on(EVENTS.CARD_OPEN_REQUESTED, () => {
    if (stateMachine.current !== CARD_STATES.COVER) return;
    audioManager.unlockAndPlay();
    stateMachine.transition(paperOnly ? CARD_STATES.SCENE : CARD_STATES.INTRO);
  });

  eventBus.on(EVENTS.INTRO_COMPLETED, () => {
    if (stateMachine.current === CARD_STATES.INTRO) {
      stateMachine.transition(CARD_STATES.SCENE);
    }
  });

  eventBus.on(EVENTS.CARD_REPLAY_REQUESTED, () => {
    skipping = false;
    stateMachine.transition(CARD_STATES.COVER);
  });

  eventBus.on(EVENTS.ORNAMENT_SELECT, (payload) => {
    if (stateMachine.current === CARD_STATES.SCENE) {
      stateMachine.transition(CARD_STATES.PHOTO_VIEWER, payload);
    }
  });

  eventBus.on(EVENTS.PHOTO_MODAL_CLOSE, () => {
    if (stateMachine.current === CARD_STATES.PHOTO_VIEWER) {
      stateMachine.transition(CARD_STATES.SCENE);
    }
  });

  eventBus.on(EVENTS.STATE_CHANGED, ({ to }) => {
    const isCover = to === CARD_STATES.COVER;
    const isIntro = to === CARD_STATES.INTRO;
    const isScene = to === CARD_STATES.SCENE || to === CARD_STATES.PHOTO_VIEWER;

    const canvas = document.getElementById('globe-canvas');
    const landing = !paperOnly && !skipping && isScene && sceneLayer.classList.contains('is-cover-mode') &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const start = landing && canvas.getBoundingClientRect();
    document.body.dataset.stage = isCover ? 'cover' : isIntro ? 'opening' : 'scene';
    sceneLayer.classList.toggle('is-cover-mode', isCover || isIntro);
    sceneLayer.classList.toggle('is-scene-active', isScene);
    if (isCover) {
      canvas.getAnimations().forEach(animation => animation.cancel());
      window.scrollTo(0,0);
    }
    if (landing) {
      const end = canvas.getBoundingClientRect();
      const x = start.left - end.left + (start.width-end.width)/2;
      const y = start.top - end.top + (start.height-end.height)/2;
      canvas.animate([
        {transform:`translate(${x}px,${y}px) scale(${start.width/end.width})`},
        {transform:'none'}
      ], {duration:850,easing:'cubic-bezier(.22,1,.36,1)'});
    }
  });

  eventBus.on(EVENTS.CONFIG_UPDATED, (nextConfig) => {
    if (nextConfig.theme) applyThemeTokens(nextConfig.theme);
    if (nextConfig.meta?.year) {
      document.title = `${nextConfig.meta.year} · ${nextConfig.strings.pageTitle}`;
      if (topbarYearEl) topbarYearEl.textContent = `CHRISTMAS · ${nextConfig.meta.year}`;
    }
    imagePreloader.prefetchAll(nextConfig.photos);
  });
  sceneManager.mountIfNeeded();
  // 浏览器无法从往返缓存恢复时，跳过开场，保留贺卡原地址和定制参数。
  document.addEventListener('click', event => {
    if (event.target.closest('a.game-link') && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      history.replaceState({ ...history.state, fromGame: true }, '');
    }
  });
  window.addEventListener('pageshow', () => {
    if (!history.state?.fromGame) return;
    history.replaceState({ ...history.state, fromGame: false }, '');
    if (stateMachine.current === CARD_STATES.COVER) document.getElementById('skip-intro').click();
  });
}

bootstrap();
