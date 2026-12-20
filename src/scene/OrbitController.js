import * as THREE from 'three';
import { EVENTS } from '../core/events.js';

/**
 * 360° 电影级轨道控制器（支持 3D 鼠标视差 + 轻摇弹簧物理 + 开场推镜仪式）
 * - 桌面端：鼠标左键拖动 360° 环绕俯仰、滚轮缩放、非拖拽时响应柔和 3D 指针视差；
 * - 移动端：单指旋转、双指捏合缩放，不阻断球外区域页面滚动；
 * - 支持「轻摇水晶球」弹簧晃动、开场丝滑推进运镜、自动环绕与平滑回正。
 */
export class OrbitController {
  constructor({ camera, domElement, eventBus }) {
    this._camera = camera;
    this._dom = domElement;
    this._bus = eventBus;

    this._target = new THREE.Vector3(0, -0.34, 0);
    this._targetGoalY = -0.34;

    // 默认开场桌面黄金视角（贴合胡桃木书桌，饱满大气）
    this._defaultTheta = 0;
    this._defaultPhi = 1.34;
    this._defaultRadius = 6.95;
    this.enabled = false;

    this._theta = this._defaultTheta;
    this._phi = this._defaultPhi;
    this._radius = this._defaultRadius;

    this._targetTheta = this._defaultTheta;
    this._targetPhi = this._defaultPhi;
    this._targetRadius = this._defaultRadius;

    this._minPhi = 0.42;
    this._maxPhi = 1.76;
    this._minRadius = 5.1;
    this._maxRadius = 10.6;

    this._autoOrbit = true;
    this._hasNotifiedFirstDrag = false;
    this._isResetting = false;

    // 实时 3D 鼠标视差偏移
    this._parallaxTargetX = 0;
    this._parallaxTargetY = 0;
    this._parallaxX = 0;
    this._parallaxY = 0;

    // 开场电影感推镜动画
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this._prefersReduced = Boolean(prefersReduced);
    this._introAnim = 0; // 1 -> 0 倒计时

    // 轻摇水晶球弹簧物理（供外部读取施加到水晶球容器上）
    this.shakeOffset = new THREE.Vector3();
    this.shakeRotZ = 0;
    this._shakeEnergy = 0;
    this._shakePhase = 0;

    // 指针状态
    this._pointers = new Map();
    this._isDragging = false;
    this._lastX = 0;
    this._lastY = 0;
    this._lastPinchDist = 0;
    this._dragAccumulatedPx = 0;

    this._bindEvents();
    this._applyCameraPosition();
  }

  /**
   * 切换至水晶球全景构图（绽放升起时平滑抬升焦点，完整容纳玻璃球顶与底座）
   */
  setGlobeFraming(isGlobe,immediate=false) {
    this._targetGoalY = isGlobe ? 0.14 : -0.34;
    this._defaultRadius = isGlobe ? 8.35 : 6.95;
    this._defaultPhi = isGlobe ? 1.38 : 1.34;
    this._targetRadius = this._defaultRadius;
    this._targetPhi = this._defaultPhi;
    if (!isGlobe || immediate) {
      this._theta = this._targetTheta = this._defaultTheta;
      this._phi = this._defaultPhi;
      this._radius = this._defaultRadius;
      this._target.y = this._targetGoalY;
      this._pointers.clear();
      this._isDragging = false;
    }
  }

  /**
   * 播放开场丝滑推镜与环绕唤醒运镜
   */
  playAwakeningIntro() {
    if (this._prefersReduced) {
      this._theta = this._defaultTheta;
      this._phi = this._defaultPhi;
      this._radius = this._defaultRadius;
      this._applyCameraPosition();
      return;
    }
    this._theta = -0.68;
    this._phi = 1.18;
    this._radius = 10.4;
    this._targetTheta = this._defaultTheta;
    this._targetPhi = this._defaultPhi;
    this._targetRadius = this._defaultRadius;
    this._introAnim = 2.2;
    this._applyCameraPosition();
  }

  /**
   * 触发「轻摇水晶球」弹簧晃动（配合飘雪爆发）
   */
  triggerShake(strength=1) {
    if (this._prefersReduced) return;
    this._shakeEnergy = strength;
    this._shakePhase = 0;
  }

  _bindEvents() {
    this._onPointerDown = (e) => {
      if (!this.enabled) return;
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      if (e.isTrusted) this._dom.setPointerCapture?.(e.pointerId);
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this._isResetting = false;
      this._introAnim = 0;

      if (this._pointers.size === 1) {
        this._isDragging = true;
        this._lastX = e.clientX;
        this._lastY = e.clientY;
        this._dragAccumulatedPx = 0;
      } else if (this._pointers.size === 2) {
        this._isDragging = false;
        this._lastPinchDist = this._getPinchDistance();
      }
    };

    this._onPointerMove = (e) => {
      // 全屏柔和 3D 视差采样（即使鼠标在信纸或空白处移动，水晶球也有呼吸感微偏）
      if (e.pointerType === 'mouse' && !this._isDragging) {
        const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
        const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
        this._parallaxTargetX = nx * 0.14;
        this._parallaxTargetY = ny * 0.08;
      }

      if (!this._pointers.has(e.pointerId)) return;
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (this._pointers.size === 2) {
        const dist = this._getPinchDistance();
        if (this._lastPinchDist > 0) {
          const delta = this._lastPinchDist - dist;
          this._targetRadius = THREE.MathUtils.clamp(
            this._targetRadius + delta * 0.012,
            this._minRadius,
            this._maxRadius
          );
        }
        this._lastPinchDist = dist;
        return;
      }

      if (!this._isDragging) return;
      const dx = e.clientX - this._lastX;
      const dy = e.clientY - this._lastY;
      this._lastX = e.clientX;
      this._lastY = e.clientY;

      this._dragAccumulatedPx += Math.hypot(dx, dy);
      if (this._dragAccumulatedPx > 12 && !this._hasNotifiedFirstDrag) {
        this._hasNotifiedFirstDrag = true;
        this._bus.emit(EVENTS.SCENE_FIRST_DRAG);
      }

      this._targetTheta -= dx * 0.0075;
      this._targetPhi = THREE.MathUtils.clamp(
        this._targetPhi - dy * 0.0065,
        this._minPhi,
        this._maxPhi
      );
    };

    this._onPointerUp = (e) => {
      this._pointers.delete(e.pointerId);
      if (this._pointers.size === 0) {
        this._isDragging = false;
        this._lastPinchDist = 0;
      } else if (this._pointers.size === 1) {
        const remaining = Array.from(this._pointers.values())[0];
        this._lastX = remaining.x;
        this._lastY = remaining.y;
        this._isDragging = true;
        this._lastPinchDist = 0;
      }
    };

    this._onWheel = (e) => {
      if (!this.enabled) return;
      e.preventDefault();
      this._isResetting = false;
      this._introAnim = 0;
      const zoomStep = e.deltaY * 0.0028;
      this._targetRadius = THREE.MathUtils.clamp(
        this._targetRadius + zoomStep,
        this._minRadius,
        this._maxRadius
      );
    };

    this._dom.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    window.addEventListener('pointercancel', this._onPointerUp);
    this._dom.addEventListener('wheel', this._onWheel, { passive: false });
  }

  _getPinchDistance() {
    const pts = Array.from(this._pointers.values());
    if (pts.length < 2) return 0;
    return Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  }

  setAutoOrbit(enabled) {
    this._autoOrbit = Boolean(enabled);
  }

  resetToFrontView() {
    const twoPi = Math.PI * 2;
    const normalized = ((((this._theta % twoPi) + twoPi) % twoPi) + Math.PI) % twoPi - Math.PI;
    this._theta = normalized;
    this._targetTheta = this._defaultTheta;
    this._targetPhi = this._defaultPhi;
    this._targetRadius = this._defaultRadius;
    this._isResetting = true;
    this._introAnim = 0;
  }

  update(deltaSeconds) {
    const dt = Math.min(deltaSeconds, 0.05);

    if (this._introAnim > 0) {
      this._introAnim = Math.max(0, this._introAnim - dt);
      const ease = Math.min(1, dt * 2.8);
      this._theta += (this._targetTheta - this._theta) * ease;
      this._phi += (this._targetPhi - this._phi) * ease;
      this._radius += (this._targetRadius - this._radius) * ease;
    } else {
      if (this._autoOrbit && !this._isDragging && !this._isResetting && this._pointers.size === 0) {
        this._targetTheta += dt * 0.2;
      }

      const damping = Math.min(1, dt * 7.5);
      this._theta += (this._targetTheta - this._theta) * damping;
      this._phi += (this._targetPhi - this._phi) * damping;
      this._radius += (this._targetRadius - this._radius) * damping;

      if (this._isResetting) {
        const done =
          Math.abs(this._theta - this._targetTheta) < 0.004 &&
          Math.abs(this._phi - this._targetPhi) < 0.004 &&
          Math.abs(this._radius - this._targetRadius) < 0.01;
        if (done) this._isResetting = false;
      }
    }

    // 柔和 3D 视差平滑插值 + 焦点高度平滑过渡
    const pEase = Math.min(1, dt * 4.5);
    this._parallaxX += (this._parallaxTargetX - this._parallaxX) * pEase;
    this._parallaxY += (this._parallaxTargetY - this._parallaxY) * pEase;
    this._target.y += (this._targetGoalY - this._target.y) * Math.min(1, dt * 3.2);

    // 轻摇水晶球弹簧衰减
    if (this._shakeEnergy > 0.001) {
      this._shakePhase += dt * 22;
      this._shakeEnergy *= Math.exp(-dt * 4.2);
      this.shakeRotZ = Math.sin(this._shakePhase) * 0.085 * this._shakeEnergy;
      this.shakeOffset.set(
        Math.sin(this._shakePhase) * 0.06 * this._shakeEnergy,
        Math.abs(Math.cos(this._shakePhase * 0.5)) * 0.035 * this._shakeEnergy,
        0
      );
    } else {
      this._shakeEnergy = 0;
      this.shakeRotZ = 0;
      this.shakeOffset.set(0, 0, 0);
    }

    this._applyCameraPosition();
  }

  _applyCameraPosition() {
    const effTheta = this._theta + (this._prefersReduced ? 0 : this._parallaxX);
    const effPhi = THREE.MathUtils.clamp(
      this._phi + (this._prefersReduced ? 0 : this._parallaxY),
      this._minPhi,
      this._maxPhi
    );
    const sinPhi = Math.sin(effPhi);
    const x = this._target.x + this._radius * sinPhi * Math.sin(effTheta);
    const y = this._target.y + this._radius * Math.cos(effPhi);
    const z = this._target.z + this._radius * sinPhi * Math.cos(effTheta);
    this._camera.position.set(x, y, z);
    this._camera.lookAt(this._target);
  }

  dispose() {
    this._dom.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    window.removeEventListener('pointercancel', this._onPointerUp);
    this._dom.removeEventListener('wheel', this._onWheel);
  }
}
