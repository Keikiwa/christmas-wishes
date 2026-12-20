import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import paperFir from '../../assets/models/paper_fir.glb?url';
import { printStationery } from '../media/Stationery.js';

const step = THREE.MathUtils.smoothstep;
const halfPage = .58;
const mouth = .68;
const departure = 5.52;
const duration = departure + 1.30;

function place(parent, object, x = 0, y = 0, z = 0) {
  parent.add(object);
  object.position.set(x,y,z);
  return object;
}

function mesh(parent, geometry, material, ...position) {
  return place(parent,new THREE.Mesh(geometry,material),...position);
}

function printedShape(shape, material, height, top) {
  const geo = new THREE.ShapeGeometry(shape);
  const {position,uv} = geo.attributes;
  for (let i=0;i<position.count;i++) {
    uv.setXY(i,.5+position.getX(i)/2.08,1+(position.getY(i)-top)/height);
  }
  return new THREE.Mesh(geo,material);
}

export class Envelope3D {
  constructor({config}) {
    this.config = config;
    this.group = new THREE.Group();
    this.group.name = 'ChristmasPost';
    this.pickableMeshes = [];
    this.textures = new Map();
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  _print(part, height) {
    const canvas = document.createElement('canvas');
    canvas.width = this.config.qualityTier === 'low' ? 512 : 1024;
    canvas.height = height * canvas.width / 1024;
    printStationery(canvas,part,this.config);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    this.textures.set(part,map);
    return new THREE.MeshStandardMaterial({
      map, roughness: .69, metalness: .07, emissiveMap: map,
      emissive: 0xffffff, emissiveIntensity: .18
    });
  }

  build() {
    // 共用倾斜坐标系，但口袋和折页的位移、缩放各自独立。
    this.rig = place(this.group,new THREE.Group());
    const pocket = this.pocket = place(this.rig,new THREE.Group());
    const gold = new THREE.MeshStandardMaterial({color:'#f0b65b',metalness:.83,roughness:.26});
    const lining = new THREE.MeshStandardMaterial({color:'#701322',roughness:.81});
    const paper = new THREE.MeshStandardMaterial({color:'#113f31',roughness:.8});
    const wall = new THREE.BoxGeometry(2.08,1.36,.012);
    const cut = new THREE.Shape();
    cut.moveTo(-1.04,mouth);
    cut.lineTo(0,.05);
    cut.lineTo(1.04,mouth);
    cut.lineTo(1.04,-mouth);
    cut.lineTo(-1.04,-mouth);
    cut.closePath();
    const frame = mesh(pocket,new THREE.ExtrudeGeometry(cut,{depth:.011,bevelEnabled:false}),[lining,gold],0,0,.033);
    const face = place(pocket,printedShape(cut,this._print('face',670),1.36,mouth),0,0,.045);
    const rear = mesh(pocket,wall,[gold,gold,gold,gold,lining,paper],0,0,-.039);
    for (const sign of [-1,1]) {
      mesh(pocket,new THREE.BoxGeometry(.014,1.36,.066),paper,sign*1.033);
    }
    mesh(pocket,new THREE.BoxGeometry(2.08,.012,.066),paper,0,-.674);

    // 封舌的正反面分别为烫金花纹与酒红内衬。
    this.flap = place(pocket,new THREE.Group(),0,mouth,.047);
    const shape = new THREE.Shape();
    shape.moveTo(-1.04,0);
    shape.lineTo(0,-.744);
    shape.lineTo(1.04,0);
    shape.closePath();
    const body = mesh(this.flap,new THREE.ExtrudeGeometry(shape,{depth:.012,bevelEnabled:false}),[lining,gold]);
    const front = place(this.flap,printedShape(shape,this._print('flap',366),.744,0),0,0,.013);
    const inside = this._print('lining',366);
    inside.side = THREE.BackSide;
    place(this.flap,printedShape(shape,inside,.744,0),0,0,-.001);
    this.seal = place(this.flap,new THREE.Group(),0,-.687,.045);
    const wax = new THREE.MeshStandardMaterial({color:'#a20818',roughness:.34,metalness:.18});
    const base = new THREE.CylinderGeometry(.207,.221,.055,96).rotateX(Math.PI/2);
    const rim = new THREE.TorusGeometry(.19,.026,14,96);
    // 保持边缘微小的不规则起伏，模拟滴落后冷却的封蜡。
    for (const g of [base,rim]) {
      const p = g.attributes.position;
      for (let i=0;i<p.count;i++) {
        const a = Math.atan2(p.getY(i),p.getX(i));
        const f = 1+.027*Math.cos(7*a)+.019*Math.sin(11*a)+.012*Math.cos(17*a);
        p.setXY(i,p.getX(i)*f,p.getY(i)*f);
      }
      g.computeVertexNormals();
    }
    const stamp = mesh(this.seal,base,wax);
    mesh(this.seal,rim,wax,0,0,.023);
    mesh(this.seal,new THREE.TorusGeometry(.166,.005,8,80),gold,0,0,.033);
    const sealFace = mesh(this.seal,new THREE.CircleGeometry(.166,80),this._print('seal',1024),0,0,.03);
    this.pickableMeshes.push(face,frame,rear,front,body,stamp,sealFace);

    this.card = place(this.rig,new THREE.Group());
    const page = new THREE.BoxGeometry(1.84,halfPage,.01);
    const back = this._print('back',324);
    const pageMaterials = part => [gold,gold,gold,gold,this._print(part,324),back];
    mesh(this.card,page,pageMaterials('bottom'),0,-halfPage/2,-.006);
    this.fold = place(this.card,new THREE.Group(),0,0,.006);
    mesh(this.fold,page,pageMaterials('top'),0,halfPage/2);
    this.trees = [];
    this._loadPopups(gold,paper);
    this._buildDust();
    this.reset();
    document.fonts.load('110px "Great Vibes"').then(()=>{
      if (this.disposed) return;
      const tex = this.textures.get('top');
      printStationery(tex.image,'top',this.config);
      tex.needsUpdate = true;
    });
    return this.group;
  }

  async _loadPopups(gold,paper) {
    let gltf;
    try {
      gltf = await new GLTFLoader().loadAsync(paperFir);
    } catch (error) {
      if (!this.disposed) this._fallbackPopups(gold,paper);
      return;
    }
    const model = gltf.scene.getObjectByName('PopUpFir');
    if (this.disposed) {
      this._disposeMeshes(gltf.scene);
      return;
    }
    // 纸面投影随树展开加深。两棵树共享几何及贴图，每层独立绕底部铰链展开。
    const shadow = document.createElement('canvas');
    shadow.width = 192;
    shadow.height = 256;
    const ctx = shadow.getContext('2d');
    ctx.filter = 'blur(10px)';
    ctx.fillStyle = '#472309';
    ctx.fill(new Path2D('M96 30L163 225H29Z'));
    this.treeShadow = new THREE.CanvasTexture(shadow);
    const glint = document.createElement('canvas');
    glint.width = glint.height = 128;
    const glow = glint.getContext('2d');
    const bloom = glow.createRadialGradient(64,64,1,64,64,64);
    bloom.addColorStop(0,'#fffce4');
    bloom.addColorStop(.23,'#ffd27070');
    bloom.addColorStop(1,'#ffc05c00');
    glow.fillStyle = bloom;
    glow.fillRect(0,0,128,128);
    glow.fillStyle = '#fffce6';
    glow.fill(new Path2D('M64 0Q67 60 120 64Q67 68 64 128Q61 68 8 64Q61 60 64 0'));
    this.glintTexture = new THREE.CanvasTexture(glint);
    const plane = new THREE.PlaneGeometry(.424,.565);
    for (const side of [-1,1]) {
      const tree = place(this.card,model.clone(),side*.681,.015,.025);
      const cast = mesh(this.fold,plane,new THREE.MeshBasicMaterial({
        map:this.treeShadow, transparent:true, depthWrite:false, opacity:0
      }),side*.681+.012,.282,.006);
      const star = tree.getObjectByName('Paper_Star');
      const flash = place(star,new THREE.Sprite(new THREE.SpriteMaterial({
        map:this.glintTexture, transparent:true, blending:THREE.AdditiveBlending,
        depthWrite:false, toneMapped:false
      })),.015*side,.012,.026);
      this.trees.push({
        tree, side, cast, star, flash,
        fans:Array.from({length:5},(_,i)=>tree.getObjectByName(`Fold_${i}`))
      });
      tree.visible = false;
    }
  }

  _fallbackPopups(gold,paper) {
    const leaf = new THREE.Shape();
    leaf.moveTo(0,0);
    for (const [x,y] of [[.142,0],[.076,.114],[.114,.114],[.059,.211],[.088,.211],[0,.356]]) {
      leaf.lineTo(x,y);
    }
    leaf.closePath();
    const silhouette = new THREE.ExtrudeGeometry(leaf,{depth:.005,bevelEnabled:true,bevelSize:.003,bevelThickness:.002});
    const star = new THREE.Shape();
    for (let i=0;i<10;i++) {
      const r = i%2 ? .022 : .054;
      const a = i*Math.PI/5;
      star[i ? 'lineTo' : 'moveTo'](Math.sin(a)*r,Math.cos(a)*r);
    }
    star.closePath();
    const topper = new THREE.ExtrudeGeometry(star,{depth:.009,bevelSize:.004,bevelThickness:.004});
    const beads = new THREE.SphereGeometry(.012,8,6);
    const lighter = new THREE.MeshStandardMaterial({color:'#267456',roughness:.58});
    for (const side of [-1,1]) {
      const tree = place(this.card,new THREE.Group(),side*.696,.032,.014);
      for (const sign of [-1,1]) {
        const fan = mesh(tree,silhouette,[sign===1 ? paper : lighter,gold]);
        fan.scale.x = sign;
        fan.rotation.y = sign*.61;
        fan.position.z = .092;
        for (let k=0;k<3;k++) mesh(fan,beads,gold,.077-k*.023,.048+k*.097,.012);
      }
      mesh(tree,topper,gold,0,.367,.099);
      tree.visible = false;
      this.trees.push({tree,side});
    }
  }

  _unfoldTrees(t) {
    for (const {tree,side,cast,star,flash,fans} of this.trees) {
      const time = t - (side>0 ? .10 : 0);
      const pop = step(time,2.68,3.26);
      tree.visible = pop>0;
      tree.rotation.x = (1-pop)*1.24+.085;
      tree.rotation.y = -side*.12*pop;
      tree.scale.setScalar(pop+.092*Math.sin(pop*Math.PI));
      if (!fans) continue;
      cast.material.opacity = .35*pop;
      fans.forEach((layer,i) => {
        const spread = step(time,2.77+i*.055,3.31+i*.055);
        layer.scale.set(.12+.88*spread,1,.18+.82*spread);
        layer.rotation.x = (1-spread)*.6;
      });
      const shine = step(time,3.18,3.69);
      star.scale.setScalar(shine+.25*Math.sin(shine*Math.PI));
      star.rotation.y = side*((1-shine)*Math.PI+.32*Math.sin(time*4));
      const burst = Math.exp(-Math.pow((time-3.69)/.18,2));
      flash.scale.setScalar(.065+.186*burst);
      flash.material.opacity = shine*(.34+.66*burst);
    }
  }

  _buildDust() {
    const count = this.config.qualityTier === 'low' ? 48 : 130;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.BufferAttribute(new Float32Array(count*3),3));
    const mat = new THREE.ShaderMaterial({
      transparent:true, blending:THREE.AdditiveBlending, depthWrite:false,
      uniforms:{progress:{value:0}},
      vertexShader:`
        uniform float progress;
        varying float intensity;
        void main(){
          vec4 p = modelViewMatrix * vec4(position,1.);
          gl_Position = projectionMatrix*p;
          float f = sin(position.x*17.+progress*12.+position.y*7.);
          intensity = (0.6+0.4*f)*sin(progress*3.14159);
          gl_PointSize = (10.+29.*intensity)/max(1.,-p.z*.22);
        }`,
      fragmentShader:`
        varying float intensity;
        void main(){
          vec2 q = abs(gl_PointCoord-.5)*2.;
          float star = pow(max(0.,1.-sqrt(q.x)-sqrt(q.y)),1.3);
          float halo = pow(max(0.,1.-length(q)),3.);
          gl_FragColor=vec4(1.,.76,.34,intensity*(star*3.+halo));
        }`
    });
    this.dust = place(this.rig,new THREE.Points(geo,mat));
    this.dust.frustumCulled = false;
  }

  _scatter(progress, y, z) {
    this.dust.visible = progress>0 && progress<1;
    if (!this.dust.visible) return;
    this.dust.material.uniforms.progress.value = progress;
    const p = this.dust.geometry.attributes.position;
    for (let i=0;i<p.count;i++) {
      const a = i*2.4 + progress*.45;
      const r = (.35+1.32*((i*31)%101)/101)*Math.sqrt(progress);
      p.setXYZ(i,r*Math.cos(a),y+r*Math.sin(a)+progress*.48,z+r*Math.sin(i*9));
    }
    p.needsUpdate = true;
  }

  reset() {
    this.state = 'idle';
    this.group.visible = true;
    this.pocket.visible = this.seal.visible = true;
    this.pocket.position.y = 0;
    this.pocket.scale.setScalar(1);
    this.seal.scale.setScalar(1);
    this.seal.position.z = .045;
    this.flap.rotation.x = 0;
    this.flap.position.z = .047;
    this.fold.rotation.x = Math.PI;
    this.card.rotation.set(0,0,0);
    this.card.visible = true;
    this.card.scale.setScalar(1);
    this.card.position.set(0,0,0);
    this._unfoldTrees(0);
    this.dust.visible = false;
    this.update(0,0);
  }

  startOpening({onMidwayReveal,onComplete}) {
    if (this.state !== 'idle') return;
    this.state = 'opening';
    this.reveal = onMidwayReveal;
    this.complete = onComplete;
    this.time = 0;
    this.startRotation = this.rig.rotation.clone();
    this.startY = this.rig.position.y;
    this.startScale = this.rig.scale.x;
  }

  skip() {
    if (this.state === 'opening') this.update(0,duration);
  }

  update(elapsed,delta,px=0,py=0) {
    if (!this.group.visible) return;
    const {rig,pocket,seal,card} = this;
    if (this.state === 'idle') {
      const drift = this.reduced ? 0 : Math.sin(elapsed*1.35);
      rig.position.y = -.46 + drift*.025;
      const ease = 1-Math.exp(-delta*6);
      this.px = this.reduced ? 0 : THREE.MathUtils.lerp(this.px||0,px,ease);
      this.py = this.reduced ? 0 : THREE.MathUtils.lerp(this.py||0,py,ease);
      rig.rotation.set(-.19+this.py*.08,-.07+this.px*.22+drift*.024,.035);
      rig.scale.setScalar(Math.min(1.93,1.59*Math.max(1,innerHeight/innerWidth)));
      return;
    }
    this.time += this.reduced ? duration : delta;
    const t = this.time;
    const release = step(t,0,.43);
    const open = step(t,.22,1.02);
    const lift = step(t,.81,1.93);
    const push = step(t,1.93,2.78);
    const unfold = step(t,2.11,2.99);
    const depart = step(t,departure,departure+.88);
    const settle = step(t,0,1.25);
    const start = this.startRotation;
    rig.position.y = THREE.MathUtils.lerp(this.startY,-.34,settle);
    rig.rotation.set(
      THREE.MathUtils.lerp(start.x,-.23,settle),
      THREE.MathUtils.lerp(start.y,-.38,settle)+push*.38,
      start.z*(1-settle)-.055*Math.sin(lift*Math.PI)
    );
    rig.scale.setScalar(THREE.MathUtils.lerp(this.startScale,1.34,settle));
    seal.position.z = .045+.28*release;
    seal.scale.setScalar((1+.17*Math.sin(release*Math.PI))*(1-step(t,.21,.43)));
    seal.visible = release<1;
    this.flap.rotation.x = -3.51*open;
    this.flap.position.z = .047-.094*open;

    // 全抽出后，下沿比袋口高 0.09；翻页前保持两层纸均在 ±0.033 的夹层内。
    pocket.position.y = -.24*open-.46*lift-1.2*push;
    pocket.scale.setScalar(1-step(t,2.16,2.96));
    pocket.visible = t<2.96;
    const hinge = mouth+halfPage+.09;
    card.position.set(
      .58*Math.sin(Math.PI*depart),
      -.24*open-.46*lift+hinge*lift-.65*push-.48*depart,
      .84*push+.36*Math.sin(push*Math.PI)-.84*depart
    );
    const sway = Math.sin((t-3)*2.08)*unfold*(1-depart);
    card.rotation.set(.14*Math.sin(push*Math.PI),-.32*Math.sin(push*Math.PI)+depart*2.6+.15*sway,-depart*.34);
    card.scale.setScalar((1+.39*push)*(1-depart));
    card.visible = depart<1;
    this.fold.rotation.x = Math.PI*(1-unfold)+.065*unfold;
    this._unfoldTrees(t);
    if (t<1.35) this._scatter(step(t,.14,1.35),0,.25);
    else if (t<departure-.12) this._scatter(step(t,1.45,4.35),.24,.55);
    else this._scatter(step(t,departure-.12,duration),0,.72);
    if (t>=departure+.21 && this.reveal) {
      this.reveal();
      this.reveal = null;
    }
    if (t>=duration) {
      this.group.visible = false;
      this.complete?.();
    }
  }

  updateConfig(next) {
    this.config = next;
    for (const [part,tex] of this.textures) {
      printStationery(tex.image,part,next);
      tex.needsUpdate = true;
    }
  }

  dispose() {
    this.disposed = true;
    this.treeShadow?.dispose();
    this.glintTexture?.dispose();
    this.textures.forEach(tex => tex.dispose());
    this._disposeMeshes(this.group);
    this.pickableMeshes.length = 0;
  }

  _disposeMeshes(group) {
    const resources = new Set();
    group.traverse(obj => {
      if (!obj.geometry) return;
      resources.add(obj.geometry);
      for (const m of [obj.material].flat()) resources.add(m);
    });
    resources.forEach(item=>item.dispose());
  }
}
