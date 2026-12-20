import * as THREE from 'three';
import { resolvePhotoSrc } from '../media/placeholderPhotos.js';

/**
 * 动态照片挂件系统
 * - 根据 config.photos（支持 1~N 张）在圣诞树四周 360° 均匀分布金边圆形立体挂件；
 * - 使用离屏高清 Canvas 按 photo.focalPoint 智能裁切，突出人物且无锯齿拉伸；
 * - 每个挂件具备 3D 金边、厚度、雕刻金属背面与顶部小蝴蝶结，旋转观察无穿帮；
 * - 暴露可拾取网格列表，供 SceneManager 做点击/悬停射线检测（仅派发领域事件，不操作 DOM）。
 */
export class OrnamentSystem {
  constructor({ config, eventBus }) {
    this._config = config;
    this._bus = eventBus;
    this.group = new THREE.Group();
    this.group.name = 'PhotoOrnamentsGroup';
    this.pickableMeshes = [];
    this._ornaments = [];
    this._disposables = [];
    this._hoveredIndex = -1;
  }

  build() {
    this._clear();
    const photos = Array.isArray(this._config.photos) ? this._config.photos : [];
    const total = photos.length;
    if (total === 0) return this.group;

    // 共享金色材质与背面刻花贴图
    const goldMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e5c176'),
      metalness: 0.9,
      roughness: 0.2,
    });
    const bowMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#9c262a'),
      roughness: 0.42,
      metalness: 0.15,
    });
    const backTex = this._createBackMedallionTexture();
    const backMat = new THREE.MeshStandardMaterial({
      map: backTex,
      metalness: 0.85,
      roughness: 0.26,
    });
    this._track(null, goldMat);
    this._track(null, bowMat);
    this._track(null, backMat);
    this._disposables.push(backTex);

    const discRadius = 0.238;
    const thickness = 0.048;
    const bodyGeo = new THREE.CylinderGeometry(discRadius, discRadius, thickness, 40);
    bodyGeo.rotateX(Math.PI / 2);

    const rimGeo = new THREE.TorusGeometry(discRadius, 0.025, 16, 48);
    const faceGeo = new THREE.CircleGeometry(discRadius - 0.014, 40);
    const loopGeo = new THREE.TorusGeometry(0.036, 0.008, 8, 18);
    const bowWingGeo = new THREE.TorusGeometry(0.038, 0.012, 8, 16);
    const bowKnotGeo = new THREE.SphereGeometry(0.018, 10, 8);
    // 金线从枝叶间拱起，垂直穿过相框吊环。局部 -Z 指向树干。
    const thread = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0,discRadius+.08,-.62),
      new THREE.Vector3(0,discRadius+.154,-.33),
      new THREE.Vector3(0,discRadius+.16,-.09),
      new THREE.Vector3(0,discRadius+.125,-.006),
      new THREE.Vector3(0,discRadius+.055,0)
    ]);
    const threadGeo = new THREE.TubeGeometry(thread,20,.008,6,false);
    this._track(threadGeo);
    this._track(bodyGeo);
    this._track(rimGeo);
    this._track(faceGeo);
    this._track(loopGeo);
    this._track(bowWingGeo);
    this._track(bowKnotGeo);

    photos.forEach((photo, index) => {
      const ornament = new THREE.Group();
      ornament.name = `PhotoOrnament_${index}`;

      // 360° 均匀分布 + 错落高度，正面优先展示第 1 张（偏正前方便于初见点击）
      const azimuth = (index / total) * Math.PI * 2 + 0.28;
      const heightWave = total <= 4
        ? [0.46, 0.06, 0.36, -0.04][index % 4]
        : 0.56 - (index % 3) * 0.28;
      const y = heightWave;
      // 依据树形锥面半径向外留出充足呼吸感，避免穿插进蓬松松针枝叶
      const normFromTop = THREE.MathUtils.clamp((1.38 - y) / 1.95, 0.18, 0.96);
      const radialDist = .355 + normFromTop * .92;

      const x = Math.sin(azimuth) * radialDist;
      const z = Math.cos(azimuth) * radialDist;
      ornament.position.set(x, y, z);
      // 面向树外侧径向方向
      ornament.rotation.set(-.06,azimuth,0,'YXZ');
      ornament.add(new THREE.Mesh(threadGeo,goldMat));

      // 立体厚度金属身
      const body = new THREE.Mesh(bodyGeo, goldMat);
      body.userData.photoIndex = index;
      ornament.add(body);

      // 外圈金色浮雕边框
      const rim = new THREE.Mesh(rimGeo, goldMat);
      rim.userData.photoIndex = index;
      ornament.add(rim);

      // 正面高清裁切照片面
      const photoTex = this._createCroppedPhotoTexture(photo, index);
      const frontMat = new THREE.MeshStandardMaterial({
        map: photoTex,
        roughness: 0.32,
        metalness: 0.06,
        emissive: new THREE.Color('#20170c'),
        emissiveIntensity: 0.18,
      });
      const frontFace = new THREE.Mesh(faceGeo, frontMat);
      frontFace.position.z = thickness / 2 + 0.003;
      frontFace.userData.photoIndex = index;
      ornament.add(frontFace);
      this._track(null, frontMat);
      this._disposables.push(photoTex);

      // 背面金色雕花盖板（旋转看背面完整精致）
      const backFace = new THREE.Mesh(faceGeo, backMat);
      backFace.position.z = -(thickness / 2 + 0.003);
      backFace.rotation.y = Math.PI;
      backFace.userData.photoIndex = index;
      ornament.add(backFace);

      // 顶部挂环与丝绒小红蝴蝶结
      const loop = new THREE.Mesh(loopGeo, goldMat);
      loop.position.set(0, discRadius + 0.028, 0);
      ornament.add(loop);

      const bowL = new THREE.Mesh(bowWingGeo, bowMat);
      bowL.position.set(-0.032, discRadius + 0.024, 0.014);
      bowL.rotation.set(0.15, 0.25, 0.38);
      const bowR = new THREE.Mesh(bowWingGeo, bowMat);
      bowR.position.set(0.032, discRadius + 0.024, 0.014);
      bowR.rotation.set(0.15, -0.25, -0.38);
      const bowKnot = new THREE.Mesh(bowKnotGeo, bowMat);
      bowKnot.position.set(0, discRadius + 0.022, 0.02);
      ornament.add(bowL, bowR, bowKnot);

      this.group.add(ornament);
      this.pickableMeshes.push(frontFace, body, rim, backFace);
      this._ornaments.push({
        index,
        group: ornament,
        frontMat,
        baseScale: 1,
        currentScale: 1,
        phase: index * 1.35,
      });
    });

    return this.group;
  }

  updateConfig(nextConfig) {
    this._config = nextConfig;
    this.build();
  }

  setHoveredIndex(index) {
    this._hoveredIndex = index;
  }

  update(elapsedSeconds, deltaSeconds) {
    const dt = Math.min(deltaSeconds, 0.05);
    for (let i = 0; i < this._ornaments.length; i += 1) {
      const item = this._ornaments[i];
      const isHovered = item.index === this._hoveredIndex;
      const targetScale = isHovered ? 1.13 : 1.0;
      item.currentScale += (targetScale - item.currentScale) * Math.min(1, dt * 10);
      item.group.scale.setScalar(item.currentScale);
      item.frontMat.emissiveIntensity = isHovered ? 0.38 : 0.18;
      // 极轻柔的悬挂微摆
      item.group.rotation.z = Math.sin(elapsedSeconds * 1.15 + item.phase) * 0.028;
    }
  }

  _createCroppedPhotoTexture(photo, index) {
    const size = 512;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    // 先绘制香槟暖金过渡底色，避免异步图片加载前发黑
    const grad = ctx.createRadialGradient(size / 2, size / 2, 20, size / 2, size / 2, size / 2);
    grad.addColorStop(0, '#30493c');
    grad.addColorStop(1, '#12241b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;

    const src = resolvePhotoSrc(photo, index);
    const focal = Array.isArray(photo?.focalPoint) && photo.focalPoint.length === 2
      ? photo.focalPoint
      : [0.5, 0.35];

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const iw = img.naturalWidth || size;
      const ih = img.naturalHeight || size;
      const cropSize = Math.min(iw, ih);

      // 按 focalPoint 居中裁切正方形，确保不超出图像边界
      const fx = THREE.MathUtils.clamp(Number(focal[0]) || 0.5, 0, 1);
      const fy = THREE.MathUtils.clamp(Number(focal[1]) || 0.35, 0, 1);
      const sx = THREE.MathUtils.clamp(fx * iw - cropSize / 2, 0, Math.max(0, iw - cropSize));
      const sy = THREE.MathUtils.clamp(fy * ih - cropSize / 2, 0, Math.max(0, ih - cropSize));

      ctx.clearRect(0, 0, size, size);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, cropSize, cropSize, 0, 0, size, size);

      // 细微复古暖金内圈暗角，增强挂件立体融合感
      const vignette = ctx.createRadialGradient(size / 2, size / 2, size * 0.34, size / 2, size / 2, size * 0.52);
      vignette.addColorStop(0, 'rgba(0,0,0,0)');
      vignette.addColorStop(1, 'rgba(28, 18, 8, 0.28)');
      ctx.fillStyle = vignette;
      ctx.fillRect(0, 0, size, size);

      // 内金细圈
      ctx.strokeStyle = 'rgba(241, 220, 167, 0.65)';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, size / 2 - 6, 0, Math.PI * 2);
      ctx.stroke();

      texture.needsUpdate = true;
    };
    img.src = src;

    return texture;
  }

  _createBackMedallionTexture() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createRadialGradient(size * 0.38, size * 0.34, 16, size / 2, size / 2, size / 2);
    grad.addColorStop(0, '#f3dba0');
    grad.addColorStop(0.65, '#cfa75a');
    grad.addColorStop(1, '#8c6626');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    // 雕刻感雪花星芒
    ctx.strokeStyle = 'rgba(72, 46, 12, 0.45)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size * 0.4, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.translate(size / 2, size / 2);
    for (let i = 0; i < 6; i += 1) {
      ctx.rotate(Math.PI / 3);
      ctx.beginPath();
      ctx.moveTo(0, -56);
      ctx.lineTo(0, 56);
      ctx.stroke();
    }
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _track(geo, mat) {
    if (geo) this._disposables.push(geo);
    if (mat) this._disposables.push(mat);
  }

  _clear() {
    while (this.group.children.length > 0) {
      this.group.remove(this.group.children[0]);
    }
    this._disposables.forEach((d) => d?.dispose?.());
    this._disposables = [];
    this.pickableMeshes = [];
    this._ornaments = [];
  }

  dispose() {
    this._clear();
  }
}
