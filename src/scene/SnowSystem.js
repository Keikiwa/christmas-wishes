import * as THREE from 'three';

/**
 * 球内 3D 飘雪与星尘粒子系统
 * - 按设备性能档位（config.qualityProfile.snowCount）控制粒子数量；
 * - 严格将雪花粒子约束在玻璃球壳内部空间（r <= 1.90, y >= -0.92）；
 * - 支持「飘一场雪」阵雪爆发与点击树顶星星触发的金色星尘特效。
 */
export class SnowSystem {
  constructor({ config, eventBus }) {
    this._config = config;
    this._bus = eventBus;
    this.group = new THREE.Group();
    this.group.name = 'SnowAndStardustGroup';

    this._centerY = 0.35;
    this._maxRadius = 1.88;
    this._minY = -0.90;

    this._snowCount = config.qualityProfile?.snowCount || 420;
    this._snowPositions = null;
    this._snowVelocities = null;
    this._snowPhases = null;
    this._snowGeo = null;
    this._snowMat = null;
    this._burstEnergy = 0;

    // 金色星尘彩蛋粒子
    this._stardustCount = 72;
    this._stardustActive = false;
    this._stardustLife = 0;
    this._stardustPos = null;
    this._stardustVel = null;
    this._stardustGeo = null;
    this._stardustMat = null;

    this._disposables = [];
  }

  build() {
    this._buildSnow();
    this._buildStardust();
    return this.group;
  }

  _buildSnow() {
    const count = this._snowCount;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const phases = new Float32Array(count);

    for (let i = 0; i < count; i += 1) {
      const p = this._randomPointInGlobe(false);
      positions[i * 3] = p.x;
      positions[i * 3 + 1] = p.y;
      positions[i * 3 + 2] = p.z;

      velocities[i * 3] = (Math.random() - 0.5) * 0.08;
      velocities[i * 3 + 1] = -(0.18 + Math.random() * 0.24);
      velocities[i * 3 + 2] = (Math.random() - 0.5) * 0.08;
      phases[i] = Math.random() * Math.PI * 2;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const tex = this._createSoftFlakeTexture('#ffffff', 'rgba(255, 252, 245, 0)');
    const mat = new THREE.PointsMaterial({
      map: tex,
      color: new THREE.Color('#fffdf8'),
      size: 0.072,
      transparent: true,
      opacity: 0.88,
      depthWrite: false,
      sizeAttenuation: true,
      blending: THREE.NormalBlending,
    });

    const points = new THREE.Points(geo, mat);
    points.name = 'SnowParticles';
    points.renderOrder = 16;
    this.group.add(points);

    this._snowPositions = positions;
    this._snowVelocities = velocities;
    this._snowPhases = phases;
    this._snowGeo = geo;
    this._snowMat = mat;
    this._disposables.push(geo, mat, tex);
  }

  _buildStardust() {
    const count = this._stardustCount;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const tex = this._createSoftFlakeTexture('#ffe799', 'rgba(255, 200, 70, 0)');
    const mat = new THREE.PointsMaterial({
      map: tex,
      color: new THREE.Color('#ffe499'),
      size: 0.12,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geo, mat);
    points.name = 'StarDustParticles';
    points.renderOrder = 17;
    this.group.add(points);

    this._stardustPos = positions;
    this._stardustVel = velocities;
    this._stardustGeo = geo;
    this._stardustMat = mat;
    this._disposables.push(geo, mat, tex);
  }

  triggerBurst(strength=1) {
    this._burstEnergy = strength;
    // 给部分雪花一个向上的轻旋初速，模拟轻摇水晶球的立体阵雪感
    for (let i = 0; i < this._snowCount; i += 1) {
      const idx = i * 3;
      const angle = Math.random() * Math.PI * 2;
      const speed = (.25 + Math.random() * .55)*strength;
      this._snowVelocities[idx] = Math.cos(angle) * speed;
      this._snowVelocities[idx + 1] = (.28 + Math.random() * .72)*strength;
      this._snowVelocities[idx + 2] = Math.sin(angle) * speed;
    }
  }

  triggerStardust(origin = new THREE.Vector3(0, 1.54, 0)) {
    this._stardustActive = true;
    this._stardustLife = 1.0;
    for (let i = 0; i < this._stardustCount; i += 1) {
      const idx = i * 3;
      this._stardustPos[idx] = origin.x;
      this._stardustPos[idx + 1] = origin.y;
      this._stardustPos[idx + 2] = origin.z;

      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const speed = 0.45 + Math.random() * 1.05;
      this._stardustVel[idx] = Math.sin(phi) * Math.cos(theta) * speed;
      this._stardustVel[idx + 1] = Math.cos(phi) * speed * 0.65 + 0.2;
      this._stardustVel[idx + 2] = Math.sin(phi) * Math.sin(theta) * speed;
    }
    this._stardustGeo.attributes.position.needsUpdate = true;
  }

  update(elapsedSeconds, deltaSeconds) {
    const dt = Math.min(deltaSeconds, 0.05);
    if (!this._snowPositions) return;

    if (this._burstEnergy > 0) {
      this._burstEnergy = Math.max(0, this._burstEnergy - dt * 0.3);
    }

    const pos = this._snowPositions;
    const vel = this._snowVelocities;
    const phases = this._snowPhases;
    const spin = dt*this._burstEnergy*2.65;
    const c=Math.cos(spin), s=Math.sin(spin);

    for (let i = 0; i < this._snowCount; i += 1) {
      const idx = i * 3;
      const swirl = Math.sin(elapsedSeconds * 0.9 + phases[i]) * (0.14 + this._burstEnergy * 0.4);
      const swirlZ = Math.cos(elapsedSeconds * 0.75 + phases[i]) * (0.14 + this._burstEnergy * 0.4);

      // 阵雪后逐渐恢复柔和下落速度
      const targetVy = -(0.2 + (i % 7) * 0.032) * (1 + this._burstEnergy * 0.65);
      vel[idx] += (swirl * 0.35 - vel[idx]) * dt * 1.4;
      vel[idx + 1] += (targetVy - vel[idx + 1]) * dt * 1.25;
      vel[idx + 2] += (swirlZ * 0.35 - vel[idx + 2]) * dt * 1.4;

      pos[idx] += vel[idx] * dt;
      pos[idx + 1] += vel[idx + 1] * dt;
      pos[idx + 2] += vel[idx + 2] * dt;
      if(spin>0) {
        const x=pos[idx], z=pos[idx+2];
        pos[idx]=x*c-z*s;
        pos[idx+2]=x*s+z*c;
      }

      // 约束在玻璃球内
      const dy = pos[idx + 1] - this._centerY;
      const dist = Math.hypot(pos[idx], dy, pos[idx + 2]);
      if (pos[idx + 1] < this._minY || dist > this._maxRadius) {
        const respawn = this._randomPointInGlobe(true);
        pos[idx] = respawn.x;
        pos[idx + 1] = respawn.y;
        pos[idx + 2] = respawn.z;
        vel[idx] = (Math.random() - 0.5) * 0.08;
        vel[idx + 1] = -(0.18 + Math.random() * 0.24);
        vel[idx + 2] = (Math.random() - 0.5) * 0.08;
      }
    }
    this._snowGeo.attributes.position.needsUpdate = true;

    // 更新星尘彩蛋粒子
    if (this._stardustActive && this._stardustPos) {
      this._stardustLife -= dt * 0.55;
      if (this._stardustLife <= 0) {
        this._stardustActive = false;
        this._stardustMat.opacity = 0;
      } else {
        for (let i = 0; i < this._stardustCount; i += 1) {
          const idx = i * 3;
          this._stardustVel[idx + 1] -= dt * 0.75; // 轻重力
          this._stardustPos[idx] += this._stardustVel[idx] * dt;
          this._stardustPos[idx + 1] += this._stardustVel[idx + 1] * dt;
          this._stardustPos[idx + 2] += this._stardustVel[idx + 2] * dt;

          // 约束在球壳内
          const dx = this._stardustPos[idx];
          const dy = this._stardustPos[idx + 1] - this._centerY;
          const dz = this._stardustPos[idx + 2];
          const r = Math.hypot(dx, dy, dz);
          if (r > this._maxRadius) {
            const s = this._maxRadius / r;
            this._stardustPos[idx] = dx * s;
            this._stardustPos[idx + 1] = this._centerY + dy * s;
            this._stardustPos[idx + 2] = dz * s;
          }
        }
        this._stardustMat.opacity = Math.min(1, this._stardustLife * 1.25);
        this._stardustGeo.attributes.position.needsUpdate = true;
      }
    }
  }

  _randomPointInGlobe(fromTop) {
    // 球内均匀随机采样，且 y >= _minY
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * Math.PI * 2;
      const phi = Math.acos(2 * v - 1);
      const r = this._maxRadius * Math.cbrt(Math.random());
      const x = r * Math.sin(phi) * Math.cos(theta);
      let y = this._centerY + r * Math.cos(phi);
      const z = r * Math.sin(phi) * Math.sin(theta);

      if (fromTop && y < this._centerY + 0.55) {
        y = this._centerY + 0.6 + Math.random() * 1.15;
        const maxHorizontal = Math.sqrt(Math.max(0.04, this._maxRadius ** 2 - (y - this._centerY) ** 2));
        const a = Math.random() * Math.PI * 2;
        const hr = maxHorizontal * Math.sqrt(Math.random());
        return { x: Math.cos(a) * hr, y, z: Math.sin(a) * hr };
      }

      if (y >= this._minY) {
        return { x, y, z };
      }
    }
    return { x: 0, y: this._centerY + 1.2, z: 0 };
  }

  _createSoftFlakeTexture(innerColor, outerColor) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.45, innerColor);
    grad.addColorStop(1, outerColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  dispose() {
    this._disposables.forEach((d) => d?.dispose?.());
    this._disposables = [];
  }
}
