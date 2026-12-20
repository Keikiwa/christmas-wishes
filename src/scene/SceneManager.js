import * as THREE from 'three';
import { EVENTS } from '../core/events.js';
import { GlobeShell } from './GlobeShell.js';
import { PlaqueGenerator } from './PlaqueGenerator.js';
import { SceneContentBuilder } from './SceneContentBuilder.js';
import { OrnamentSystem } from './OrnamentSystem.js';
import { SnowSystem } from './SnowSystem.js';
import { OrbitController } from './OrbitController.js';
import { Envelope3D } from './Envelope3D.js';
import { TreeWorkshop } from './TreeWorkshop.js';
import { createPostcard } from '../media/Postcard.js';

/** 统一管理拆信、纸雕、水晶球、手势拾取和纪念照渲染。 */
export class SceneManager {
  constructor({ canvas, stage, placeholder, config, eventBus }) {
    this._canvas = canvas;
    this._stage = stage;
    this._placeholder = placeholder;
    this._config = config;
    this._bus = eventBus;
    this._mounted = false;
    this._rafId = null;

    this._renderer = null;
    this._scene = null;
    this._globeWorld = null;
    this._risingGroup = null; // 随花苞绽放从内部升起的玻璃球壳 + 挂件 + 飘雪容器
    this._camera = null;
    this._envRT = null;
    this._clock = new THREE.Clock();

    this._envelope3D = null;
    this._globeShell = null;
    this._plaqueGenerator = null;
    this._contentBuilder = null;
    this._ornamentSystem = null;
    this._snowSystem = null;
    this._orbitController = null;

    this._stageMode = 'COVER'; // COVER | OPENING | SCENE
    this._raycaster = new THREE.Raycaster();
    this._pointerNdc = new THREE.Vector2();
    this._downPos = null;
    this._downTime = 0;
    this._longPressTimer = null;
    this._longPressTriggered = false;

    this._parallaxX = 0;
    this._parallaxY = 0;

    this._unsubscribers = [];
  }

  async mountIfNeeded() {
    if (this._mounted) return;
    this._mounted = true;

    if (!this._checkWebGLSupport()) {
      this._bus.emit(EVENTS.WEBGL_UNAVAILABLE);
      return;
    }

    try {
      this._initRendererAndCamera();
      this._initWarmEnvironmentAndLights();

      this._globeWorld = new THREE.Group();
      this._globeWorld.name = 'SnowGlobeWorld';
      this._globeWorld.visible = false;
      this._scene.add(this._globeWorld);

      this._envelope3D = new Envelope3D({ config: this._config });
      this._scene.add(this._envelope3D.build());

      this._orbitController = new OrbitController({
        camera: this._camera,
        domElement: this._canvas,
        eventBus: this._bus,
      });
      this._orbitController.setAutoOrbit(false);

      this._bindDomainEvents();
      this._bindPointerPicking();
      this._bindResize();

      // 首屏秒开：先立即显示 3D 信封并启动渲染，再在后台异步加载 GLB 与球内微缩世界
      if (this._placeholder) {
        this._placeholder.classList.add('is-hidden');
      }
      this._startLoop();
      this._bus.emit(EVENTS.SCENE_READY);

      this._contentReadyPromise = this._loadGlobeWorldAsync().catch(error => {
        console.warn('[SceneManager] 水晶球加载失败，切换到信纸视图',error);
        this._stageMode = 'PAPER';
        this._bus.emit(EVENTS.WEBGL_UNAVAILABLE);
      });
    } catch (err) {
      console.error('[SceneManager] 3D 场景初始化失败:', err);
      this._bus.emit(EVENTS.WEBGL_UNAVAILABLE);
    }
  }

  async _loadGlobeWorldAsync() {
    this._plaqueGenerator = new PlaqueGenerator({ config: this._config });
    this._contentBuilder = new SceneContentBuilder({
      config: this._config,
      plaqueGenerator: this._plaqueGenerator,
    });
    this._globeShell = new GlobeShell({ config: this._config });
    this._ornamentSystem = new OrnamentSystem({ config: this._config, eventBus: this._bus });
    this._snowSystem = new SnowSystem({ config: this._config, eventBus: this._bus });

    const contentRoot = await this._contentBuilder.build();
    this._globeWorld.add(contentRoot);

    this._risingGroup = new THREE.Group();
    this._risingGroup.name = 'RisingGlobeAssembly';
    this._risingGroup.add(this._ornamentSystem.build());
    this._risingGroup.add(this._snowSystem.build());
    this._risingGroup.add(this._globeShell.build());
    this._risingGroup.visible = false;
    this._risingGroup.scale.setScalar(0.01);
    this._globeWorld.add(this._risingGroup);
    this._workshop = new TreeWorkshop(this._contentBuilder,this._bus,this._camera,this._ornamentSystem.group);
  }

  /**
   * 拆信、纸雕展开、冷杉水晶球登场共用同一条时间线。
   */
  triggerOpenSequence() {
    if (this._stageMode !== 'COVER' || !this._envelope3D) return;
    this._stageMode = 'OPENING';
    this._skip = false;
    this._clock.getDelta();

    this._envelope3D.startOpening({
      onMidwayReveal: async () => {
        // 若用户在后台 GLB 尚未完全就绪时极速拆信，无缝等待就绪后再升起水晶球
        if (this._contentReadyPromise) {
          await this._contentReadyPromise;
        }
        if (this._stageMode !== 'OPENING') return;
        this._globeWorld.visible = true;
        this._globeWorld.scale.setScalar(.01);
        this._arrivalTime = 0;
        if (this._risingGroup) {
          this._risingGroup.visible = true;
        }
        this._orbitController?.setGlobeFraming(true,this._skip || this._envelope3D.reduced);
        this._contentBuilder?.playOrbBloomReveal(() => {
          this._stageMode = 'SCENE';
          this._orbitController.enabled = true;
          this._orbitController?.setAutoOrbit(this._autoOrbit ?? !this._envelope3D.reduced);
          this._bus.emit(EVENTS.INTRO_COMPLETED);
        });
        this._snowSystem?.triggerBurst();
      },
      onComplete: () => {},
    });
  }

  /**
   * 重播时回到未拆封状态。
   */
  resetToCoverSequence() {
    if (this._stageMode === 'PAPER') return;
    this._stageMode = 'COVER';
    this._workshop?.action({tool:'leave'});
    this._globeWorld.visible = false;
    this._orbitController.enabled = false;
    this._orbitController?.setAutoOrbit(false);
    this._orbitController?.setGlobeFraming(false);
    this._orbitController?.resetToFrontView();
    this._contentBuilder?.setIdleCradleState();
    if (this._risingGroup) {
      this._risingGroup.visible = false;
      this._risingGroup.scale.setScalar(0.01);
    }
    this._envelope3D?.reset();
  }

  _initRendererAndCamera() {
    const renderer = new THREE.WebGLRenderer({
      canvas: this._canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    const maxDpr = this._config.qualityProfile?.maxDpr || 1.75;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.14;
    renderer.setClearColor(0x000000, 0);
    this._renderer = renderer;

    this._scene = new THREE.Scene();

    const rect = this._stage.getBoundingClientRect();
    const width = Math.max(1, rect.width || window.innerWidth || 900);
    const height = Math.max(1, rect.height || window.innerHeight || 700);
    renderer.setSize(width, height, false);

    const aspect = width / height;
    this._camera = new THREE.PerspectiveCamera(aspect < 1.05 ? 40 : 35, aspect, 0.1, 60);
  }

  _initWarmEnvironmentAndLights() {
    const pmrem = new THREE.PMREMGenerator(this._renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color('#0f2018');

    const panelGeo = new THREE.PlaneGeometry(6.5, 6.5);
    const addLightPanel = (color, pos, lookAt) => {
      const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
      const panel = new THREE.Mesh(panelGeo, mat);
      panel.position.set(...pos);
      panel.lookAt(...lookAt);
      envScene.add(panel);
      return mat;
    };
    const mats = [
      addLightPanel('#fff4d8', [4.5, 4.4, 4.6], [0, 0, 0]),
      addLightPanel('#ffbd68', [-5.2, 2.2, 2.4], [0, 0, 0]),
      addLightPanel('#ffe6ae', [0, 6.2, -2.0], [0, 0, 0]),
      addLightPanel('#4b856b', [0, -4.5, 0], [0, 0, 0]),
      addLightPanel('#ffd896', [0, 1.8, -5.5], [0, 0, 0]),
    ];

    this._envRT = pmrem.fromScene(envScene, 0.04);
    this._scene.environment = this._envRT.texture;
    panelGeo.dispose();
    mats.forEach((m) => m.dispose());
    pmrem.dispose();

    // 匹配 2.5D 壁炉书房的光影方向：左侧壁炉暖琥珀主光 + 右侧雪窗冷月轮廓光 + 柔和暖顶光
    const hemi = new THREE.HemisphereLight('#fff2d6', '#163526', 1.15);
    this._scene.add(hemi);

    this._hearthLight = new THREE.DirectionalLight('#ffdfaa', 2.05);
    this._hearthLight.position.set(-4.6, 4.8, 5.4);
    this._scene.add(this._hearthLight);

    this._windowLight = new THREE.DirectionalLight('#d8e8ff', 0.85);
    this._windowLight.position.set(5.2, 3.0, 2.8);
    this._scene.add(this._windowLight);

    const rimLight = new THREE.DirectionalLight('#ffe4b5', 1.15);
    rimLight.position.set(0.4, 3.4, -5.4);
    this._scene.add(rimLight);
  }

  _bindDomainEvents() {
    let previous=null, lastShake=-Infinity;
    this._motion = e=>{
      if(this._stageMode!=='SCENE'||document.hidden) {
        previous=null;
        return;
      }
      const a=e.accelerationIncludingGravity || e.acceleration;
      if(!a) return;
      if (![a.x,a.y,a.z].some(Number.isFinite)) return;
      const v=new THREE.Vector3(a.x||0,a.y||0,a.z||0);
      const strength=previous?previous.distanceTo(v):0;
      previous=v;
      if(strength>11 && performance.now()-lastShake>950) {
        lastShake=performance.now();
        this._bus.emit(EVENTS.SNOW_BURST_TRIGGER,{strength:Math.min(1.6,strength/19)});
      }
    };
    this._unsubscribers.push(
      this._bus.on(EVENTS.INTRO_SKIPPED,()=>{
        if(this._stageMode!=='OPENING') return;
        this._skip=true;
        this._envelope3D.skip();
      }),
      this._bus.on(EVENTS.WORKSHOP,action=>{
        if(action.tool==='motion') {
          previous=null;
          window.removeEventListener('devicemotion',this._motion);
          if(action.value) window.addEventListener('devicemotion',this._motion);
        } else if (this._stageMode==='SCENE') this._workshop?.action(action);
      }),
      this._bus.on(EVENTS.TREE_STATE,({ride,cab,placing,note})=>{
        const active=this._stageMode==='SCENE';
        this._canvas.classList.toggle('is-riding',ride);
        this._contentBuilder.setRiding(ride,cab);
        this._globeShell.group.visible=!ride;
        this._updateLens();
        this._orbitController.enabled=active && !ride;
        this._orbitController.setAutoOrbit(active && !ride && !placing && note<0 &&
          (this._autoOrbit ?? !this._envelope3D.reduced));
      }),
      this._bus.on(EVENTS.BEAT,energy=>{if(this._contentBuilder)this._contentBuilder.beat=energy;}),
      this._bus.on(EVENTS.GIFT_REVEALED,gift=>{
        if(gift.kind==='fortune') this._fortune=gift.name;
        if(gift.kind==='badge') this._badge=gift.name;
        for(const box of this._contentBuilder.gifts) if(box.index===gift.index) box.open=true;
        this._contentBuilder.triggerStarWave();
      }),
      this._bus.on(EVENTS.CAPTURE,()=>{
        if(this._stageMode!=='SCENE' || this._printing) return;
        this._printing=true;
        this._bus.emit(EVENTS.NOTICE,'正在冲印纪念照…');
        createPostcard(this._renderer,this._scene,this._camera,{
          meta:this._config.meta,mood:this._mood,caption:this._wish||this._fortune,badge:this._badge
        }).then(file=>this._bus.emit(EVENTS.POSTCARD_READY,file))
          .catch(()=>this._bus.emit(EVENTS.NOTICE,'纪念照生成失败，请再试一次'))
          .finally(()=>{this._printing=false;});
      })
    );
    this._unsubscribers.push(
      this._bus.on(EVENTS.CARD_OPEN_REQUESTED, () => {
        this.triggerOpenSequence();
      }),
      this._bus.on(EVENTS.CARD_REPLAY_REQUESTED, () => {
        this.resetToCoverSequence();
      }),
      this._bus.on(EVENTS.ORBIT_AUTO_TOGGLE, ({ enabled }) => {
        this._autoOrbit = enabled;
        if (this._stageMode === 'SCENE') {
          const {ride,placing,note}=this._workshop.state;
          this._orbitController?.setAutoOrbit(enabled && !ride && !placing && note<0);
        }
      }),
      this._bus.on(EVENTS.ORBIT_RESET_VIEW, () => {
        if (this._workshop?.state.ride) this._workshop.action({tool:'ride'});
        this._orbitController?.resetToFrontView();
      }),
      this._bus.on(EVENTS.SNOW_BURST_TRIGGER, ({strength=1}={}) => {
        this._orbitController?.triggerShake(strength);
        this._snowSystem?.triggerBurst(strength);
        this._bus.emit(EVENTS.WONDER_DISCOVERED, { id: 'snow', label: '漫天暴风雪' });
      }),
      this._bus.on(EVENTS.MOOD_CHANGE, ({ mood }) => {
        this._mood=mood;
        this._contentBuilder?.setMood(mood);
        if (this._hearthLight && this._windowLight) {
          if (mood === 'aurora') {
            this._hearthLight.color.set('#b6f5dd');
            this._windowLight.color.set('#c4b5ff');
          } else if (mood === 'midnight') {
            this._hearthLight.color.set('#c9dcff');
            this._windowLight.color.set('#8ab4ff');
          } else {
            this._hearthLight.color.set('#ffdfaa');
            this._windowLight.color.set('#d8e8ff');
          }
        }
      }),
      this._bus.on(EVENTS.WISH_SUBMIT, ({text}) => {
        this._wish=text;
        this._contentBuilder?.launchWishOrb();
        this._snowSystem?.triggerStardust(new THREE.Vector3(0, 1.54, 0));
        this._bus.emit(EVENTS.STAR_EASTER_EGG_TRIGGER);
      }),
      this._bus.on(EVENTS.ALL_PHOTOS_VIEWED, () => {
        this._contentBuilder?.triggerAurora();
        this._snowSystem?.triggerStardust(new THREE.Vector3(0, 0.2, 0));
        this._bus.emit(EVENTS.WONDER_DISCOVERED, { id: 'memories', label: '全套回忆挂件' });
      }),
      this._bus.on(EVENTS.CONFIG_UPDATED, (nextConfig) => {
        this._config = nextConfig;
        this._plaqueGenerator?.updateText({
          recipient: nextConfig.meta?.recipient,
          year: nextConfig.meta?.year,
        });
        this._globeShell?.updateTheme(nextConfig.theme);
        this._ornamentSystem?.updateConfig(nextConfig);
        this._envelope3D?.updateConfig(nextConfig);
      })
    );
  }

  _bindPointerPicking() {
    this._onPickDown = (e) => {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      if(e.isPrimary===false && e.pointerType==='touch') {
        this._onPickCancel();
        return;
      }
      this._downPos = { x: e.clientX, y: e.clientY };
      this._downTime = performance.now();
      this._longPressTriggered = false;

      if (this._stageMode === 'SCENE') {
        this._clearLongPress();
        this._longPressTimer = window.setTimeout(() => {
          this._longPressTriggered = true;
          this._bus.emit(EVENTS.CHARGE,true);
        }, 380);
      }
    };

    this._onPickUp = (e) => {
      this._clearLongPress();
      if (!this._downPos) return;
      const dist = Math.hypot(e.clientX - this._downPos.x, e.clientY - this._downPos.y);
      const elapsed = performance.now() - this._downTime;
      this._downPos = null;

      if (this._longPressTriggered) {
        this._onPickCancel();
        if(dist<10 && this._stageMode==='SCENE') {
          this._bus.emit(EVENTS.SNOW_BURST_TRIGGER,{strength:Math.min(1.65,elapsed/850)});
        }
        return;
      }
      if (dist > 8 || elapsed > 380) return;

      const hit = this._raycastInteractive(e.clientX, e.clientY);
      if (!hit) return;

      if (hit.type === 'envelope') {
        this._bus.emit(EVENTS.CARD_OPEN_REQUESTED, { source: 'envelope-3d' });
      } else if (hit.type === 'place') {
        this._workshop.hang(hit.point);
        this._workshop.sync();
      } else if (hit.type === 'gift') {
        this._bus.emit(EVENTS.OPEN_GIFT,{index:hit.index});
      } else if (hit.type === 'chime') {
        this._workshop.strike(hit.item);
      } else if (hit.type === 'ornament') {
        this._bus.emit(EVENTS.ORNAMENT_SELECT, { index: hit.index, source: 'globe-3d' });
      } else if (hit.type === 'star') {
        this._contentBuilder?.triggerStarWave();
        this._snowSystem?.triggerStardust(this._contentBuilder?.starMesh?.position);
        this._bus.emit(EVENTS.STAR_EASTER_EGG_TRIGGER);
        this._bus.emit(EVENTS.WONDER_DISCOVERED, { id: 'star', label: '树顶极光' });
      } else if (hit.type === 'train') {
        this._workshop.action({tool:'train'});
        this._bus.emit(EVENTS.WONDER_DISCOVERED, { id: 'train', label: '复古蒸汽小火车' });
      } else if (hit.type === 'cottage') {
        this._contentBuilder?.triggerCottageGlow();
        this._bus.emit(EVENTS.NOTE,{note:2});
        this._bus.emit(EVENTS.WONDER_DISCOVERED, { id: 'cottage', label: '炉火北欧小木屋' });
      }
    };

    this._onPickHover = (e) => {
      if (this._downPos) {
        const moveDist = Math.hypot(e.clientX - this._downPos.x, e.clientY - this._downPos.y);
        if (moveDist > 10) this._onPickCancel();
      }
      if (e.pointerType !== 'mouse') return;
      this._parallaxX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      this._parallaxY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;

      const hit = this._raycastInteractive(e.clientX, e.clientY);
      if (hit?.type === 'ornament') {
        this._ornamentSystem?.setHoveredIndex(hit.index);
        this._canvas.style.cursor = 'pointer';
      } else if (hit) {
        this._ornamentSystem?.setHoveredIndex(-1);
        this._canvas.style.cursor = 'pointer';
      } else {
        this._ornamentSystem?.setHoveredIndex(-1);
        this._canvas.style.cursor = this._stageMode === 'SCENE' ? 'grab' : 'default';
      }
    };

    this._onPickCancel=()=>{
      this._downPos=null;
      this._clearLongPress();
      if(this._longPressTriggered) this._bus.emit(EVENTS.CHARGE,false);
      this._longPressTriggered=false;
    };
    this._canvas.addEventListener('pointercancel',this._onPickCancel);
    window.addEventListener('blur',this._onPickCancel);
    this._canvas.addEventListener('pointerdown', this._onPickDown);
    window.addEventListener('pointerup', this._onPickUp);
    window.addEventListener('pointermove', this._onPickHover);
  }

  _clearLongPress() {
    if (this._longPressTimer) {
      window.clearTimeout(this._longPressTimer);
      this._longPressTimer = null;
    }
  }

  _raycastInteractive(clientX, clientY) {
    if (!this._camera) return null;
    const rect = this._canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0 || clientX<rect.left || clientX>rect.right ||
        clientY<rect.top || clientY>rect.bottom) return null;

    this._pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this._pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._pointerNdc, this._camera);

    // 封面态优先拾取 3D 实体火漆信封
    if (this._stageMode === 'COVER' && this._envelope3D?.pickableMeshes?.length) {
      const envHits = this._raycaster.intersectObjects(this._envelope3D.pickableMeshes, false);
      if (envHits.length > 0) return { type: 'envelope' };
      return null;
    }

    if (this._stageMode !== 'SCENE' || !this._ornamentSystem) return null;

    const special=this._workshop.pick(this._raycaster);
    const {ride,note,placing}=this._workshop.state;
    if(special || ride || placing || note>=0) return special;
    const targets = [...this._ornamentSystem.pickableMeshes,...this._contentBuilder.chimes.map(c=>c.mesh)];
    if (this._contentBuilder?.interactiveMeshes?.length) {
      targets.push(...this._contentBuilder.interactiveMeshes);
    }

    const hits = this._raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return null;

    const first = hits[0].object;
    if(first.userData.chime) return {type:'chime',item:first.userData.chime};
    if(first.userData.interactiveType==='gift') return {type:'gift',index:first.userData.giftIndex};
    if (first.userData.isStarTopper) return { type: 'star' };
    if (first.userData.interactiveType === 'train') return { type: 'train' };
    if (first.userData.interactiveType === 'cottage') return { type: 'cottage' };
    if (typeof first.userData.photoIndex === 'number') {
      return { type: 'ornament', index: first.userData.photoIndex };
    }
    return null;
  }

  _updateLens() {
    const {ride,cab}=this._workshop?.state || {};
    this._camera.near=cab ? .025 : .1;
    this._camera.fov=cab ? 71 : ride ? 59 : (this._camera.aspect<1.05 ? 40:35);
    this._camera.updateProjectionMatrix();
  }

  _bindResize() {
    this._resizeHandler = () => {
      if (!this._renderer || !this._camera || !this._stage) return;
      const rect = this._stage.getBoundingClientRect();
      const width = Math.max(1, rect.width);
      const height = Math.max(1, rect.height);
      const maxDpr = this._config.qualityProfile?.maxDpr || 1.75;
      this._renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      this._renderer.setSize(width, height, false);

      const aspect = width / height;
      this._camera.aspect = aspect;
      this._updateLens();
    };

    if (typeof ResizeObserver !== 'undefined') {
      this._resizeObserver = new ResizeObserver(this._resizeHandler);
      this._resizeObserver.observe(this._stage);
    }
    window.addEventListener('resize', this._resizeHandler);
  }

  _startLoop() {
    // 切回前台时暂停期间不计入拆信时间；可见但限帧时仍按实际秒数推进。
    this._resumeClock = () => {
      if (!document.hidden) this._clock.getDelta();
    };
    document.addEventListener('visibilitychange', this._resumeClock);
    const tick = () => {
      this._rafId = window.requestAnimationFrame(tick);
      if (document.hidden) return;
      const delta = Math.min(this._clock.getDelta(), 1);
      const elapsed = this._clock.elapsedTime;

      this._orbitController?.update(delta);

      if (this._globeWorld && this._orbitController) {
        this._globeWorld.position.copy(this._orbitController.shakeOffset);
        this._globeWorld.rotation.z = this._orbitController.shakeRotZ;
      }

      this._envelope3D?.update(elapsed, delta, this._parallaxX, this._parallaxY);
      const fastReveal = this._stageMode === 'OPENING' && (this._envelope3D.reduced || this._skip);
      this._contentBuilder?.update(elapsed, delta, fastReveal, this._camera);
      if (this._globeWorld.visible && this._arrivalTime < .8) {
        this._arrivalTime += fastReveal ? 1 : delta;
        this._globeWorld.scale.setScalar(THREE.MathUtils.smoothstep(this._arrivalTime,0,.8));
      }

      // 仅在水晶球可见时才同步更新球内挂件与飘雪粒子，降低封面态 CPU 消耗
      if (this._risingGroup && this._risingGroup.visible) {
        this._workshop?.update(elapsed,delta);
        if (this._workshop?.state.ride) this._contentBuilder.rideCamera(this._camera,elapsed);
        if (this._contentBuilder) {
          this._risingGroup.scale.setScalar(this._contentBuilder.bloomScale);
          this._risingGroup.position.y = this._contentBuilder.bloomLiftY;
        }
        this._ornamentSystem?.update(elapsed, delta);
        this._snowSystem?.update(elapsed, delta);
      }

      this._renderer.render(this._scene, this._camera);
    };
    tick();
  }

  _checkWebGLSupport() {
    try {
      const testCanvas = document.createElement('canvas');
      return Boolean(
        window.WebGLRenderingContext &&
          testCanvas.getContext('webgl2')
      );
    } catch {
      return false;
    }
  }

  dispose() {
    window.removeEventListener('devicemotion',this._motion);
    this._canvas.removeEventListener('pointercancel',this._onPickCancel);
    window.removeEventListener('blur',this._onPickCancel);
    this._workshop?.dispose();
    if (this._resumeClock) document.removeEventListener('visibilitychange', this._resumeClock);
    if (this._rafId) window.cancelAnimationFrame(this._rafId);
    this._clearLongPress();
    this._unsubscribers.forEach((off) => off?.());
    this._resizeObserver?.disconnect();
    window.removeEventListener('resize', this._resizeHandler);
    this._canvas?.removeEventListener('pointerdown', this._onPickDown);
    window.removeEventListener('pointerup', this._onPickUp);
    window.removeEventListener('pointermove', this._onPickHover);

    this._envelope3D?.dispose();
    this._orbitController?.dispose();
    this._globeShell?.dispose();
    this._plaqueGenerator?.dispose();
    this._contentBuilder?.dispose();
    this._ornamentSystem?.dispose();
    this._snowSystem?.dispose();
    this._envRT?.dispose();
    this._renderer?.dispose();
  }
}
