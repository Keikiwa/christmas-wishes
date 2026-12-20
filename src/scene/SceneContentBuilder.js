import * as THREE from 'three';
import bundledGlobe from '../../assets/models/winter_globe.meshopt.glb?url';
import { MeshoptDecoder } from 'meshoptimizer/decoder';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RailwayVista } from './RailwayVista.js';
import { parcels } from './Parcels.js';
import { giltGlass, silkBow } from './HandmadeOrnaments.js';

/**
 * Blender 5.2 LTS 精细模型 + 动态互动童话场景构建器（v5）
 * - 使用 Blender 精细建模导出的 ./assets/models/winter_globe.glb：
 *   Pedestal_Core / Petal_Template_Emerald / Petal_Template_Ivory / Diorama_Core / Train_Loco / Train_Car2 / Train_Car3；
 * - 拆信后圆台转动，球内微缩世界与玻璃球壳同步升起；
 * - 支持 3 种冬夜氛围切换（炉火暖冬 / 极光雪夜 / 星河午夜）与「放飞星愿灯」3D 许愿光球升空彩蛋！
 */
export class SceneContentBuilder {
  constructor({ config, plaqueGenerator }) {
    this._config = config;
    this._plaqueGenerator = plaqueGenerator;
    this._disposables = [];

    this.starMesh = null;
    this.starHalo = null;
    this.starLight = null;
    this.fairyLights = [];
    this.chimes = [];
    this.gifts = [];
    this.lightMode = 1;
    this.beat = 0;
    this.trainMode = 0;
    this.interactiveMeshes = [];

    // 24 片 Blender 雕塑莲瓣引用
    this._petals = [];
    this._pedestalGroup = null;
    this.dioramaGroup = null;
    this._bloomState = 'IDLE_CRADLE'; // IDLE_CRADLE | BLOOMING | OPEN
    this._bloomTimer = 0;
    this._onBloomComplete = null;
    this.bloomScale = 0.01;
    this.bloomLiftY = -0.95;

    // 火车、木屋、街灯、极光与许愿光球
    this._trainGroup = null;
    this._trainAngle = 0.45;
    this._trainSpeed = 0.24;
    this._trainBoost = 0;
    this._trainRadius = 1.20;
    this._smokePuffs = [];

    this._cottageWinMats = [];
    this._lampMats = [];
    this._lampLight = null;
    this._cottageGlowBoost = 0;

    this._auroraMat = null;
    this._auroraEnergy = 0;
    this._mood = 'hearth'; // hearth | aurora | midnight

    this._wishOrb = null;
    this._wishOrbProgress = -1;

    this._awakeningTimer = -1;
    this._waveActive = false;
    this._waveProgress = 0;
  }

  async build() {
    const root = new THREE.Group();
    root.name = 'SnowGlobeContentRoot';

    const modelSrc = this._config.media?.blenderModelSrc;
    let gltfScene = null;
    if (modelSrc) {
      try {
        const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
        const bundled = ['./assets/models/winter_globe.meshopt.glb','./assets/models/winter_globe.glb','./assets/models/snowglobe_craft.glb'];
        const gltf = await loader.loadAsync(bundled.includes(modelSrc) ? bundledGlobe : modelSrc);
        gltfScene = gltf.scene;
        gltfScene.traverse(obj=>{
          if (obj.isMesh && obj.name.startsWith('Fir_') && !obj.geometry.attributes.normal) {
            obj.geometry.computeVertexNormals();
            obj.material.flatShading = false;
          }
        });
      } catch (err) {
        console.warn('[SceneContentBuilder] 加载 Blender GLB 失败，回退内置几何:', err);
      }
    }

    // 1. 构建圆台 + 24 片雕塑微曲莲瓣 + 动态刻字金属铭牌
    this._pedestalGroup = this._assemblePedestalAndPetals(gltfScene);
    root.add(this._pedestalGroup);

    // 2. 构建球内童话微缩世界（Blender 核心主体 + 丰富彩球/铃铛/拐杖糖/灯串/礼盒/铁路/极光/许愿光球）
    this.dioramaGroup = this._assembleDiorama(gltfScene);
    root.add(this.dioramaGroup);

    // 初始开场态：圆台与 24 片雕塑花瓣清晰可见并承托上方 3D 信封，球内世界暂隐于花蕊中
    this.setIdleCradleState();
    return root;
  }

  _assemblePedestalAndPetals(gltfScene) {
    const pedestalGroup = new THREE.Group();
    pedestalGroup.name = 'BlenderArtDecoPedestal';

    const pedCore = gltfScene?.getObjectByName('Pedestal_Core');
    if (pedCore) {
      pedestalGroup.add(pedCore);
    } else {
      // 极简兜底圆台
      const fallback = new THREE.Mesh(
        new THREE.CylinderGeometry(1.58, 1.68, 0.88, 64),
        new THREE.MeshStandardMaterial({ color: '#113525', metalness: 0.35, roughness: 0.3 })
      );
      fallback.position.y = -1.5;
      pedestalGroup.add(fallback);
    }

    // 曲面动态刻字金色铭牌（始终清晰位于圆台正前方 +Z，微自发光确保暗光下依然清晰）
    const plaqueTextures = this._plaqueGenerator.createTextures();
    const arcLen = 1.04;
    const plaqueGeo = new THREE.CylinderGeometry(1.588, 1.598, 0.33, 44, 1, true, -arcLen / 2, arcLen);
    const plaqueMat = new THREE.MeshStandardMaterial({
      map: plaqueTextures.map,
      bumpMap: plaqueTextures.bumpMap,
      bumpScale: 0.014,
      metalness: 0.68,
      roughness: 0.26,
      emissive: new THREE.Color('#3b280a'),
      emissiveIntensity: 0.26,
    });
    const plaqueMesh = new THREE.Mesh(plaqueGeo, plaqueMat);
    plaqueMesh.name = 'BaseEngravedPlaque';
    plaqueMesh.position.y = -1.46;
    pedestalGroup.add(plaqueMesh);
    this._track(plaqueGeo, plaqueMat);

    // 移除原 GLB 中突兀的花瓣模板节点（保持经典欧式八音盒圆台轮廓）
    const tplEmerald = gltfScene?.getObjectByName('Petal_Template_Emerald');
    const tplIvory = gltfScene?.getObjectByName('Petal_Template_Ivory');
    if (tplEmerald) tplEmerald.removeFromParent();
    if (tplIvory) tplIvory.removeFromParent();
    this._petals = [];

    // 底座下沿精致鎏金收口环
    const footRingGeo = new THREE.TorusGeometry(1.72, 0.042, 16, 72);
    footRingGeo.rotateX(Math.PI / 2);
    const footRingMat = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#e2be72'),
      metalness: 0.88,
      roughness: 0.22,
    });
    const footRing = new THREE.Mesh(footRingGeo, footRingMat);
    footRing.position.y = -1.94;
    pedestalGroup.add(footRing);
    this._track(footRingGeo, footRingMat);

    // 胡桃木桌面柔和接触阴影圆盘（让 3D 圆台自然“坐”在 2.5D 书桌上）
    const shadowTex = this._createGlowTexture('rgba(4, 10, 7, 0.72)', 'rgba(4, 10, 7, 0)');
    const shadowGeo = new THREE.PlaneGeometry(4.6, 4.6);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    });
    const contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    contactShadow.position.y = -1.98;
    contactShadow.renderOrder = -1;
    pedestalGroup.add(contactShadow);
    this._track(shadowGeo, shadowMat);
    this._disposables.push(shadowTex);

    return pedestalGroup;
  }

  _assembleDiorama(gltfScene) {
    const group = new THREE.Group();
    group.name = 'BlenderWinterDiorama';

    const dioCore = gltfScene?.getObjectByName('Diorama_Core');
    if (dioCore) {
      group.add(dioCore);
      this._snowMound=dioCore.getObjectByName('Diorama_SnowMound');

      // 绑定 Blender 树顶切面金星、木屋与街灯交互
      const star = dioCore.getObjectByName('Tree_Star');
      if (star) {
        this.goldStar = star;
        this.starMesh = star;
        this._attachStarHaloAndLight(group, star.position);
      }

      const cottage = dioCore.getObjectByName('Cottage_Group');
      if (cottage) {
        this.cottage = cottage;
        const door = cottage.getObjectByName('Cottage_Win_Door');
        if (door) {
          this.doorHinge = new THREE.Group();
          this.doorHinge.position.copy(door.position);
          this.doorHinge.position.x -= .035;
          cottage.add(this.doorHinge);
          this.doorHinge.attach(door);
        }
        cottage.traverse((obj) => {
          if (obj.isMesh) {
            obj.userData.interactiveType = 'cottage';
            this.interactiveMeshes.push(obj);
            if (obj.name.startsWith('Cottage_Win_') && obj.material) {
              this._cottageWinMats.push(obj.material);
            }
          }
        });
      }

      const lamp = dioCore.getObjectByName('Street_Lamp');
      if (lamp) {
        lamp.traverse((obj) => {
          if (obj.isMesh && obj.name === 'Lamp_Lantern' && obj.material) {
            this._lampMats.push(obj.material);
          }
        });
        const lampLight = new THREE.PointLight('#ffcb6b', 1.0, 2.3, 1.8);
        lampLight.position.set(0.82, -0.41, 0.44);
        group.add(lampLight);
        this._lampLight = lampLight;
      }
    }

    // 补充丰富挂饰：48 枚亮面彩球、金色铃铛、红白拐杖糖、丝绒蝴蝶结、珍珠花环
    this._buildRichOrnamentsAndGarlands(group);

    // 68 颗暖光微灯串
    this._buildFairyLights(group);

    // 黄铜铁路 + Blender 精雕 3 节蒸汽小火车
    this._buildTrainTrackAndAttachBlenderTrain(group, gltfScene);

    // 树底精致丝带礼盒
    this._buildGiftBoxes(group);

    // 球顶冬夜极光光幕
    this._buildAuroraDome(group);

    // 许愿星灯 3D 上升光球
    this._buildWishOrb(group);

    return group;
  }

  _attachStarHaloAndLight(parent, pos) {
    const haloTex = this._createGlowTexture('#ffefb8', 'rgba(255, 200, 90, 0)');
    const haloMat = new THREE.SpriteMaterial({
      map: haloTex,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.copy(pos);
    halo.scale.set(0.92, 0.92, 1);
    halo.renderOrder = 15;
    parent.add(halo);

    const starLight = new THREE.PointLight('#ffd480', 1.45, 4.0, 1.6);
    starLight.position.set(pos.x, pos.y + 0.04, pos.z + 0.16);
    parent.add(starLight);

    this.starHalo = halo;
    this.starLight = starLight;
    this._track(null, haloMat);
    this._disposables.push(haloTex);
  }

  _buildTrack(rCenter, trackY) {
    const track=new THREE.Group();
    const brassMat = new THREE.MeshStandardMaterial({ color: '#d9b160', metalness: 0.88, roughness: 0.24 });
    const woodMat = new THREE.MeshStandardMaterial({ color: '#5a3921', roughness: 0.85 });
    this._track(null, brassMat);
    this._track(null, woodMat);

    for (const r of [rCenter - 0.042, rCenter + 0.042]) {
      const railGeo = new THREE.TorusGeometry(r, 0.007, 8, 144);
      const rail = new THREE.Mesh(railGeo, brassMat);
      rail.rotation.x = Math.PI / 2;
      rail.position.y = trackY;
      track.add(rail);
      this._track(railGeo);
    }

    const tieGeo = new THREE.BoxGeometry(0.12, 0.012, 0.026);
    const ties=Math.round(rCenter*56);
    const tieInst = new THREE.InstancedMesh(tieGeo, woodMat, ties);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < ties; i += 1) {
      const a = (i / ties) * Math.PI * 2;
      dummy.position.set(Math.cos(a) * rCenter, trackY - 0.006, Math.sin(a) * rCenter);
      dummy.rotation.set(0, -a, 0);
      dummy.updateMatrix();
      tieInst.setMatrixAt(i, dummy.matrix);
    }
    tieInst.instanceMatrix.needsUpdate = true;
    track.add(tieInst);
    this._track(tieGeo);
    return track;
  }

  _buildTrainTrackAndAttachBlenderTrain(parent, gltfScene) {
    const trackY = -0.895;
    this._innerTrack=this._buildTrack(this._trainRadius,trackY);
    parent.add(this._innerTrack);
    const trainRoot = new THREE.Group();
    trainRoot.name = 'BlenderChristmasTrain';

    const loco = gltfScene?.getObjectByName('Train_Loco') || new THREE.Group();
    const car2 = gltfScene?.getObjectByName('Train_Car2') || new THREE.Group();
    const car3 = gltfScene?.getObjectByName('Train_Car3') || new THREE.Group();

    [loco, car2, car3].forEach((car) => {
      car.removeFromParent();
      car.traverse((obj) => {
        if (obj.isMesh) {
          obj.userData.interactiveType = 'train';
          this.interactiveMeshes.push(obj);
        }
      });
      trainRoot.add(car);
    });

    const funnel=new THREE.Mesh(new THREE.CircleGeometry(.023,24),
      new THREE.MeshBasicMaterial({color:'#301b10'}));
    funnel.rotation.x=-Math.PI/2;
    funnel.position.set(0,.199,.095);
    loco.add(funnel);
    this._track(funnel.geometry,funnel.material);
    // Soft steam instead of polygonal bubbles inches from the driver's eyes.
    const steam=this._createGlowTexture('#ffffffcc','rgba(255,255,255,0)');
    this._disposables.push(steam);
    this._smokePuffs = [];
    for (let i = 0; i < 6; i += 1) {
      const puff = new THREE.Sprite(new THREE.SpriteMaterial({map:steam,depthWrite:false}));
      this._track(null,puff.material);
      loco.add(puff);
      this._smokePuffs.push({ mesh: puff, phase: i / 6 });
    }

    parent.add(trainRoot);
    this._trainGroup = { root: trainRoot, loco, car2, car3, trackY };
  }

  _buildRichOrnamentsAndGarlands(parent) {
    const goldMat = new THREE.MeshStandardMaterial({ color: '#ebd086', metalness: 0.92, roughness: 0.15 });
    const redMat = new THREE.MeshStandardMaterial({ color: '#d81028', metalness: 0.38, roughness: 0.18, emissive: '#5f0208', emissiveIntensity: 0.32 });
    const pearlMat = new THREE.MeshStandardMaterial({ color: '#faf2e3', metalness: 0.35, roughness: 0.18 });
    const velvetRedMat = new THREE.MeshStandardMaterial({ color: '#961b24', roughness: .67, side: THREE.DoubleSide });
    this._track(null, goldMat);
    this._track(null, redMat);
    this._track(null, pearlMat);
    this._track(null, velvetRedMat);

    // 48 枚亮面彩球
    const baubleGeo = new THREE.SphereGeometry(1, 16, 12);
    const capGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.38, 10);
    this._track(baubleGeo);
    this._track(capGeo);

    const ruby=giltGlass('#9f0e27'), pine=giltGlass('#0e584b');
    this._disposables.push(ruby,pine,ruby.map,pine.map);
    const baubleMats = [ruby, goldMat, pearlMat, redMat, pine];
    const baubleCount = this._config.qualityTier === 'low' ? 32 : 48;
    for (let i = 0; i < baubleCount; i += 1) {
      const t = 0.12 + (i / baubleCount) * 0.84;
      const y = 1.28 - t * 1.88;
      const r = 0.18 + Math.pow(t, 0.93) * 0.89;
      const angle = i * 2.39996 + 0.42;
      const size = (i % 4 === 0 ? .081 : i % 3 === 0 ? .062 : .05) * (.78 + t*.3);

      const b = new THREE.Mesh(baubleGeo, baubleMats[i % baubleMats.length]);
      b.scale.setScalar(size);
      b.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      parent.add(b);

      const cap = new THREE.Mesh(capGeo, goldMat);
      cap.scale.setScalar(size);
      cap.position.set(Math.cos(angle) * r, y + size * 1.02, Math.sin(angle) * r);
      parent.add(cap);
      this.chimes.push({mesh:b,cap,note:[0,2,4,0,2][i%5]});
    }

    // 10 枚立体金色小铃铛
    const bellGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.078),
        new THREE.Vector2(0.022, 0.072),
        new THREE.Vector2(0.036, 0.042),
        new THREE.Vector2(0.044, -0.015),
        new THREE.Vector2(0.06, -0.052),
        new THREE.Vector2(0.052, -0.058),
      ],
      16
    );
    this._track(bellGeo);
    for (let i = 0; i < 10; i += 1) {
      const t = 0.24 + (i / 10) * 0.66;
      const y = 1.26 - t * 1.84;
      const r = 0.17 + Math.pow(t, 0.93) * 0.88;
      const angle = i * 1.9 + 1.1;
      const bell = new THREE.Mesh(bellGeo, goldMat);
      bell.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      bell.rotation.set(0, -angle, 0.22);
      parent.add(bell);
      this.chimes.push({mesh:bell,note:i%2 ? 5 : 1});
    }

    // 8 支红白条纹拐杖糖
    const caneCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, -0.105, 0),
      new THREE.Vector3(0, 0.04, 0),
      new THREE.Vector3(0.028, 0.082, 0),
      new THREE.Vector3(0.064, 0.07, 0),
      new THREE.Vector3(0.07, 0.035, 0),
    ]);
    const caneGeo = new THREE.TubeGeometry(caneCurve, 22, 0.015, 8, false);
    const caneTex = this._createCandyCaneTexture();
    const caneMat = new THREE.MeshStandardMaterial({ map: caneTex, roughness: 0.24, metalness: 0.08 });
    this._track(caneGeo, caneMat);
    this._disposables.push(caneTex);

    for (let i = 0; i < 8; i += 1) {
      const t = 0.28 + (i / 8) * 0.64;
      const y = 1.24 - t * 1.82;
      const r = 0.18 + Math.pow(t, 0.93) * 0.88;
      const angle = i * 2.15 + 2.3;
      const cane = new THREE.Mesh(caneGeo, caneMat);
      cane.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      cane.rotation.set(0.12, -angle + Math.PI / 2, (i % 2 === 0 ? 1 : -1) * 0.28);
      parent.add(cane);
    }

    // 10 个丝绒小红蝴蝶结 + 144 颗金色珍珠花环
    const silk=silkBow(velvetRedMat,goldMat);
    silk.children.forEach(m=>this._track(m.geometry));
    for (let i = 0; i < 10; i += 1) {
      const t = 0.20 + (i / 10) * 0.72;
      const y = 1.26 - t * 1.84;
      const r = 0.17 + Math.pow(t, 0.93) * 0.88;
      const angle = i * 2.6 + 0.85;
      const bow = silk.clone();
      bow.scale.setScalar(.56);
      bow.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      bow.rotation.y = -angle + Math.PI / 2;
      parent.add(bow);
    }

    const beadCount = this._config.qualityTier === 'low' ? 84 : 144;
    const beadGeo = new THREE.SphereGeometry(0.02, 8, 6);
    const beadInst = new THREE.InstancedMesh(beadGeo, goldMat, beadCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < beadCount; i += 1) {
      const t = i / (beadCount - 1);
      const angle = t * Math.PI * 2 * 4.2 + 0.6;
      const drape = Math.sin(t * Math.PI * 2 * 16) * 0.032;
      const y = 1.24 - t * 1.82 + drape;
      const r = 0.17 + Math.pow(t, 0.93) * 0.88;
      dummy.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      dummy.updateMatrix();
      beadInst.setMatrixAt(i, dummy.matrix);
    }
    beadInst.instanceMatrix.needsUpdate = true;
    parent.add(beadInst);
    this._track(beadGeo);
  }

  _buildFairyLights(parent) {
    const bulbCount = this._config.qualityTier === 'low' ? 42 : 68;
    const bulbGeo = new THREE.SphereGeometry(0.027, 10, 8);
    const glowTex = this._createGlowTexture('#fff6d6', 'rgba(255, 200, 95, 0)');
    this._track(bulbGeo);
    this._disposables.push(glowTex);

    this.fairyLights = [];
    const spiralPoints = [];

    for (let i = 0; i < bulbCount; i += 1) {
      const t = i / (bulbCount - 1);
      const y = 1.30 - t * 1.88;
      const r = 0.18 + Math.pow(t, 0.93) * 0.90;
      const angle = t * Math.PI * 2 * 5.2;
      const x = Math.cos(angle) * r;
      const z = Math.sin(angle) * r;
      spiralPoints.push(new THREE.Vector3(x, y, z));

      const isWarmWhite = i % 2 === 0;
      const bulbMat = new THREE.MeshStandardMaterial({
        color: isWarmWhite ? '#fff8e2' : '#ffd580',
        emissive: isWarmWhite ? '#ffe9a8' : '#ffb84d',
        emissiveIntensity: 1.85,
        roughness: 0.2,
      });
      const bulb = new THREE.Mesh(bulbGeo, bulbMat);
      bulb.position.set(x, y, z);
      parent.add(bulb);
      this._track(null, bulbMat);

      const spriteMat = new THREE.SpriteMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0.56,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.position.set(x, y, z);
      sprite.scale.set(0.22, 0.22, 1);
      sprite.renderOrder = 14;
      parent.add(sprite);
      this._track(null, spriteMat);

      this.fairyLights.push({ t, phase: i * 0.58, mesh: bulb, mat: bulbMat, sprite, spriteMat });
    }

    const curve = new THREE.CatmullRomCurve3(spiralPoints);
    const wireGeo = new THREE.TubeGeometry(curve, bulbCount * 2, 0.0055, 5, false);
    const wireMat = new THREE.MeshStandardMaterial({ color: '#c8a255', metalness: 0.85, roughness: 0.3 });
    parent.add(new THREE.Mesh(wireGeo, wireMat));
    this._track(wireGeo, wireMat);
  }

  _buildGiftBoxes(parent) {
    this.gifts=parcels();
    const resources=new Set();
    for(const {group,index,gem} of this.gifts) {
      parent.add(group);
      group.traverse(o=>{
        if (!o.isMesh) return;
        resources.add(o.geometry);
        resources.add(o.material);
        if (o.material.map) resources.add(o.material.map);
        if (o===gem) return;
        o.userData.interactiveType='gift';
        o.userData.giftIndex=index;
        this.interactiveMeshes.push(o);
      });
    }
    this._disposables.push(...resources);
  }

  _buildAuroraDome(parent) {
    const auroraGeo = new THREE.SphereGeometry(1.94, 48, 24, 0, Math.PI * 2, 0.12, Math.PI * 0.44);
    const auroraMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uIntensity: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        uniform float uIntensity;
        varying vec2 vUv;
        void main() {
          if (uIntensity <= 0.002) discard;
          float wave1 = sin(vUv.x * 18.0 + uTime * 1.3 + sin(vUv.y * 6.0 - uTime)) * 0.5 + 0.5;
          float wave2 = cos(vUv.x * 11.0 - uTime * 0.9 + vUv.y * 5.0) * 0.5 + 0.5;
          float curtain = pow(wave1 * 0.65 + wave2 * 0.35, 2.1);
          float edgeFade = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.52, vUv.y);
          vec3 emerald = vec3(0.16, 0.90, 0.66);
          vec3 gold = vec3(0.98, 0.82, 0.42);
          vec3 violet = vec3(0.58, 0.42, 0.96);
          vec3 col = mix(emerald, gold, wave2);
          col = mix(col, violet, smoothstep(0.52, 0.95, vUv.y) * 0.58);
          gl_FragColor = vec4(col, curtain * edgeFade * uIntensity * 0.62);
        }
      `,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.BackSide,
    });
    const auroraMesh = new THREE.Mesh(auroraGeo, auroraMat);
    auroraMesh.position.y = 0.35;
    auroraMesh.renderOrder = 18;
    parent.add(auroraMesh);
    this._auroraMat = auroraMat;
    this._track(auroraGeo, auroraMat);
  }

  _buildWishOrb(parent) {
    const tex = this._createGlowTexture('#fff6c7', 'rgba(255, 198, 72, 0)');
    const mat = new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const orb = new THREE.Sprite(mat);
    orb.scale.set(0.38, 0.38, 1);
    orb.renderOrder = 19;
    parent.add(orb);
    this._wishOrb = orb;
    this._track(null, mat);
    this._disposables.push(tex);
  }

  /**
   * 开场托举态：圆台稳稳位于下方清晰可见，24 片雕塑金边莲瓣半合呈托举花冠承托上方 3D 信封！
   */
  setIdleCradleState() {
    this._bloomState = 'IDLE_CRADLE';
    this._bloomTimer = 0;
    this.bloomScale = 0.01;
    this.bloomLiftY = -0.95;
    for (const p of this._petals) {
      p.leaf.rotation.x = p.idleTilt;
    }
    if (this._pedestalGroup) {
      this._pedestalGroup.rotation.y = 0;
      this._pedestalGroup.position.y = 0;
      this._pedestalGroup.scale.setScalar(1);
    }
    if (this.dioramaGroup) {
      this.dioramaGroup.visible = false;
      this.dioramaGroup.scale.setScalar(0.01);
    }
  }

  /**
   * 同步启动圆台旋转、水晶球升起和冷杉逐层点灯。
   */
  playOrbBloomReveal(onComplete) {
    this._bloomState = 'BLOOMING';
    this._bloomTimer = 0;
    this._awakeningTimer = 0;
    this._onBloomComplete = onComplete;
    if (this.dioramaGroup) {
      this.dioramaGroup.visible = true;
    }
  }

  setMood(mood) {
    this._mood = mood || 'hearth';
  }

  launchWishOrb() {
    this._wishOrbProgress = 0;
    this.triggerStarWave();
  }

  triggerStarWave() {
    this._waveActive = true;
    this._waveProgress = 0;
    this._auroraEnergy = 1.0;
  }

  triggerAurora() {
    this._auroraEnergy = 1.0;
  }

  triggerTrainBoost() {
    this.trainMode = (this.trainMode+1)%3;
    this._trainBoost = this.trainMode===1 ? 1 : 0;
    return this.trainMode;
  }

  setRiding(enabled,cab) {
    if (enabled && !this._vista) {
      this._vista=new RailwayVista();
      this.dioramaGroup.add(this._vista.group);
    }
    if (cab && !this._outerTrack) {
      this._outerTrack=this._buildTrack(this._vista.radius,this._trainGroup.trackY);
      this.dioramaGroup.add(this._outerTrack);
    }
    this._innerTrack.visible=!cab;
    if (this._snowMound) this._snowMound.visible=!enabled;
    if (this._outerTrack) this._outerTrack.visible=cab;
    if (this._vista) this._vista.group.visible=enabled;
    this._pedestalGroup.visible=!enabled;
    this._riding=enabled;
    this._cab=cab;
  }

  rideCamera(camera,time) {
    this._vista.update(camera,this._trainAngle,time,this._cab ? this._trainGroup.loco : null);
  }

  triggerCottageGlow() {
    this._cottageGlowBoost = 1.0;
    if (!this.cottage) return;
    if (!this.flies) {
      const geo = new THREE.SphereGeometry(.016,6,5);
      const mat = new THREE.MeshBasicMaterial({color:0xffeb72});
      this._track(geo,mat);
      this.flies = Array.from({length:22},()=>{
        const firefly = new THREE.Mesh(geo,mat);
        this.cottage.add(firefly);
        return firefly;
      });
    }
    this.flight = 0;
  }

  update(elapsedSeconds, deltaSeconds, skipReveal = false, camera) {
    const dt = Math.min(deltaSeconds, .25);

    // 0. 开场托举态：圆台铭牌稳稳面朝正前
    if (this._bloomState === 'IDLE_CRADLE') {
      return;
    }

    // 1. 干脆优雅的水晶球浮现仪式（1.85 秒：圆台轻转 + 球内微缩世界与玻璃球壳流畅升起）
    if (this._bloomState === 'BLOOMING') {
      this._bloomTimer = skipReveal ? 1.85 : this._bloomTimer + deltaSeconds;
      const t = this._bloomTimer;

      // Phase A (0.00s - 1.35s): 圆台轻盈自转一圈
      const spinT = THREE.MathUtils.clamp(t / 1.35, 0, 1);
      const spinEase = spinT < 0.5 ? 4 * spinT * spinT * spinT : 1 - Math.pow(-2 * spinT + 2, 3) / 2;
      if (this._pedestalGroup) {
        this._pedestalGroup.rotation.y = spinEase * Math.PI * 2;
      }

      // Phase B (0.25s - 1.75s): 球内微缩世界与玻璃球壳流畅升起绽放
      const riseT = THREE.MathUtils.clamp((t - 0.25) / 1.5, 0, 1);
      const riseEase = 1 - Math.pow(1 - riseT, 3);
      this.bloomScale = Math.max(0.01, riseEase);
      this.bloomLiftY = -0.85 * (1 - riseEase);
      if (this.dioramaGroup) {
        this.dioramaGroup.scale.setScalar(this.bloomScale);
        this.dioramaGroup.position.y = this.bloomLiftY;
      }

      if (t >= 1.85) {
        this._bloomState = 'OPEN';
        this.bloomScale = 1;
        this.bloomLiftY = 0;
        if (this._pedestalGroup) this._pedestalGroup.rotation.y = 0;
        if (this.dioramaGroup) {
          this.dioramaGroup.scale.setScalar(1);
          this.dioramaGroup.position.y = 0;
        }
        this._onBloomComplete?.();
        this._onBloomComplete = null;
      }
    }

    // 冬夜极光穹顶（极光模式下常亮流动，其它模式按彩蛋衰减）
    if (this._auroraMat) {
      this._auroraMat.uniforms.uTime.value = elapsedSeconds;
      const targetMin = this._mood === 'aurora' ? 0.85 : 0;
      if (this._auroraEnergy > targetMin) {
        this._auroraEnergy = Math.max(targetMin, this._auroraEnergy - dt * 0.22);
      } else {
        this._auroraEnergy += (targetMin - this._auroraEnergy) * dt * 2.5;
      }
      this._auroraMat.uniforms.uIntensity.value = this._auroraEnergy;
    }

    // 许愿星灯螺旋升空动画
    if (this._wishOrb && this._wishOrbProgress >= 0) {
      this._wishOrbProgress += dt * 0.42;
      const p = this._wishOrbProgress;
      if (p >= 1) {
        this._wishOrbProgress = -1;
        this._wishOrb.material.opacity = 0;
      } else {
        const angle = p * Math.PI * 4.5;
        const r = (1 - p) * 0.95;
        this._wishOrb.position.set(Math.cos(angle) * r, -0.75 + p * 2.28, Math.sin(angle) * r);
        this._wishOrb.material.opacity = Math.sin(p * Math.PI);
        const s = 0.28 + Math.sin(p * Math.PI) * 0.34;
        this._wishOrb.scale.set(s, s, 1);
      }
    }

    // 唤醒逐层点灯进度
    let awaken = 1;
    if (this._awakeningTimer >= 0) {
      this._awakeningTimer += deltaSeconds;
      awaken = skipReveal ? 1 : THREE.MathUtils.smoothstep(this._awakeningTimer,.58,2.45);
      if (awaken === 1) this._awakeningTimer = -1;
    }

    for (const gift of this.gifts) {
      if (!gift.open) continue;
      gift.progress = Math.min(1,gift.progress + deltaSeconds*1.55);
      const t = gift.progress;
      gift.lid.position.y = gift.base + Math.sin(t*Math.PI)*.14 - t*.04;
      gift.lid.position.z = -t*.178;
      gift.lid.rotation.x = -t*1.52;
      gift.gem.visible=true;
      gift.gem.position.set(0,gift.base+.092*t+.015*Math.sin(elapsedSeconds*4+gift.index),.064);
      gift.gem.scale.set(t,1.48*t,t);
      gift.gem.rotation.y=elapsedSeconds*2;
    }
    if (this.flies && this.flight<1) {
      this.flight = Math.min(1,this.flight+deltaSeconds/4);
      if (this.doorHinge) this.doorHinge.rotation.y = -1.52*Math.min(1,Math.sin(this.flight*Math.PI)*3);
      this.flies.forEach((fly,i)=>{
        const f = Math.max(0,(this.flight-i*.009)*1.24);
        fly.position.set(Math.sin(i*2.4+f*4)*.54*f, f*(.4+i*.035),.16+f*(.4+.25*Math.cos(i+f*7)));
        fly.scale.setScalar(Math.max(0,Math.sin(f*Math.PI))*(.86+.45*Math.sin(11*f+i)));
        fly.visible = this.flight<1;
      });
    }
    // 树顶切面金星
    if (this.starMesh) {
      // 星冠绕竖轴随观赏角度转动，侧面和背面也能看到完整的宝石切面。
      const yaw = this._riding ? Math.PI/2-this._trainAngle+.42 :
        camera ? Math.atan2(camera.position.x, camera.position.z) : 0;
      this.starMesh.rotation.y = yaw + Math.sin(elapsedSeconds * 0.8) * 0.21;
      const starAwake = THREE.MathUtils.clamp((awaken - 0.55) / 0.45, 0, 1);
      const waveScale = this._waveActive
        ? 1 + Math.sin(Math.min(1, this._waveProgress * 2.5) * Math.PI) * 0.26
        : 1;
      this.starMesh.scale.setScalar((0.75 + 0.25 * starAwake) * waveScale);
    }

    if (this._waveActive) {
      this._waveProgress += deltaSeconds * 0.55;
      if (this._waveProgress >= 1.35) {
        this._waveActive = false;
        this._waveProgress = 0;
      }
    }

    if (this.starHalo && this.starLight) {
      const starAwake = THREE.MathUtils.clamp((awaken - 0.55) / 0.45, 0, 1);
      const waveBoost = this._waveActive ? Math.max(0, 1 - this._waveProgress * 1.4) * 0.9 : 0;
      this.starHalo.material.opacity = (.31 + Math.sin(elapsedSeconds * 2.4) * .07 + waveBoost * .23) * starAwake;
      const s = 0.92 + waveBoost * 0.55;
      this.starHalo.scale.set(s, s, 1);
      this.starLight.intensity = (1.45 + waveBoost * 2.2) * starAwake;
    }

    // 暖光微灯串
    for (let i = 0; i < this.fairyLights.length; i += 1) {
      const item = this.fairyLights[i];
      const heightFromBottom = 1 - item.t;
      const bulbAwake = this._awakeningTimer >= 0
        ? THREE.MathUtils.clamp((awaken - 0.15 - heightFromBottom * 0.5) * 5, 0.05, 1)
        : 1;
      const mode = this.lightMode;
      const twinkle = mode===0 ? 1 : mode===2 ? .36+this.beat*1.52 :
        .78 + Math.sin(elapsedSeconds * 2.4 + item.t*5) * .4;
      if (mode===3) {
        item.mat.emissive.setHSL((item.t*2+elapsedSeconds*.16)%1,.98,.48);
        item.mat.color.copy(item.mat.emissive);
        item.spriteMat.color.copy(item.mat.emissive);
      } else {
        item.mat.emissive.set(mode===1 ? (i%2?'#ffaf43':'#ffdfa0') : '#ffcb61');
        item.mat.color.set('#fff1c1');
        item.spriteMat.color.set('#fff0cd');
      }
      let waveBoost = 0;
      if (this._waveActive) {
        const dist = Math.abs(item.t - this._waveProgress);
        if (dist < 0.22) waveBoost = Math.cos((dist / 0.22) * (Math.PI / 2)) * 2.6;
      }
      item.mat.emissiveIntensity = (1.75 * twinkle + waveBoost) * bulbAwake;
      item.mesh.scale.setScalar(1 + waveBoost * 0.25);
      const spriteScale = (0.185 + waveBoost * .045) * bulbAwake;
      item.sprite.scale.set(spriteScale, spriteScale, 1);
      item.spriteMat.opacity = Math.min(.65, (.36 * twinkle + waveBoost * .14) * bulbAwake);
    }

    // 小火车沿黄铜圆轨平滑行驶
    if (this._trainGroup) {
      if (this._trainBoost > 0) this._trainBoost = Math.max(0, this._trainBoost - dt * 0.45);
      this._trainAngle += dt * (this._trainSpeed + (this.trainMode===1 ? .22 : 0) + this._trainBoost * 0.55);

      const r=this._cab ? this._vista.radius : this._trainRadius;
      const placeOnTrack = (obj, angleOffset) => {
        const a = this._trainAngle + angleOffset*this._trainRadius/r;
        obj.position.set(Math.cos(a) * r, this._trainGroup.trackY + 0.004, Math.sin(a) * r);
        obj.rotation.y = -a;
      };
      placeOnTrack(this._trainGroup.loco, 0);
      placeOnTrack(this._trainGroup.car2, -0.21);
      placeOnTrack(this._trainGroup.car3, -0.38);

      for (let i = 0; i < this._smokePuffs.length; i += 1) {
        const p = this._smokePuffs[i];
        p.phase = (p.phase + dt * (0.55 + this._trainBoost * 0.7)) % 1;
        const t = p.phase;
        p.mesh.position.set(Math.sin(t * 5 + i) * 0.018, 0.204 + t * 0.26, 0.095 - t * 0.14);
        p.mesh.scale.setScalar((.036+t*.13)*(this.trainMode===2 ? .53 : 1));
        p.mesh.material.opacity = (1-t)*Math.min(1,t*11)*(this._cab ? .38 : .79);
        p.mesh.material.color.set(this.trainMode===2 ? '#ffbf24':'#ffffff');
      }
    }

    // 小木屋炉火轻柔闪烁
    if (this._cottageGlowBoost > 0) this._cottageGlowBoost = Math.max(0, this._cottageGlowBoost - dt * 0.6);
    const flicker = 2.0 + Math.sin(elapsedSeconds * 5.2) * 0.18 + this._cottageGlowBoost * 1.4;
    this._cottageWinMats.forEach((m) => {
      if ('emissiveIntensity' in m) m.emissiveIntensity = flicker;
    });
  }

  _createCandyCaneTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff9f2';
    ctx.fillRect(0, 0, 64, 64);
    ctx.strokeStyle = '#c42129';
    ctx.lineWidth = 10;
    for (let i = -64; i < 128; i += 22) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 64, 64);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 1);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _createGlowTexture(innerColor, outerColor) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
    grad.addColorStop(0, innerColor);
    grad.addColorStop(0.35, innerColor);
    grad.addColorStop(1, outerColor);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  _track(geo, mat) {
    if (geo) this._disposables.push(geo);
    if (mat) this._disposables.push(mat);
  }

  dispose() {
    this._vista?.dispose();
    this._disposables.forEach((item) => item?.dispose?.());
    this._disposables = [];
    this.interactiveMeshes = [];
  }
}
