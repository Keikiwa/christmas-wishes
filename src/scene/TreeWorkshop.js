import * as THREE from 'three';
import { EVENTS } from '../core/events.js';
import { initialTree, JINGLE, NOTES, TRAIN } from '../core/play.js';
import { handmadeOrnaments } from './HandmadeOrnaments.js';

const V = THREE.Vector3;
const finish = (color, metalness=.25) => new THREE.MeshStandardMaterial({color,metalness,roughness:.29});
function part(parent,geo,mat,x=0,y=0,z=0) {
  const o = new THREE.Mesh(geo,mat);
  o.position.set(x,y,z);
  parent.add(o);
  return o;
}

function toppers(goldStar) {
  const ice = finish('#c2eeff',.46);
  ice.emissive.set('#519aaa');
  const gold = finish('#f6c767',.7);
  gold.emissive.set('#965814');
  const flake = new THREE.Group();
  const halo = new THREE.Group();
  for (let i=0;i<6;i++) {
    const arm = new THREE.Group();
    arm.rotation.z = i*Math.PI/3;
    flake.add(arm);
    part(arm,new THREE.CylinderGeometry(.014,.022,.247,6),ice,0,.12);
    for (const sign of [-1,1]) {
      part(arm,new THREE.CylinderGeometry(.01,.016,.1,6),ice,sign*.035,.153).rotation.z=-sign*.78;
    }
    part(arm,new THREE.OctahedronGeometry(.029),ice,0,.239);
  }
  part(flake,new THREE.IcosahedronGeometry(.064),ice);
  for (const r of [.178,.228]) {
    part(halo,new THREE.TorusGeometry(r,.014,8,44),gold,0,.065).rotation.x=1.03;
  }
  for (const sign of [-1,1]) {
    for(let i=0;i<4;i++) {
      const feather=part(halo,new THREE.SphereGeometry(1,12,8),ice,sign*(.074+i*.033),-.126+i*.026);
      feather.scale.set(.104,.032,.034);
      feather.rotation.z=sign*(.35+.11*i);
    }
  }
  part(halo,new THREE.OctahedronGeometry(.06),gold,0,-.057);
  for (const top of [flake,halo]) {
    top.position.copy(goldStar.position);
    goldStar.parent.add(top);
  }
  return [goldStar,flake,halo];
}

export class TreeWorkshop {
  constructor(builder,bus,camera,photos) {
    this.builder=builder;
    this.bus=bus;
    this.camera=camera;
    this.photos=photos;
    this.state=initialTree();
    this.tops=builder.goldStar ? toppers(builder.goldStar):[];
    this.templates=handmadeOrnaments();
    this.hung=[];
    this.chimes=builder.chimes;
    this.flashes=new Map();
    this.guide=new THREE.Group();
    builder.dioramaGroup.add(this.guide);
    const ball=new THREE.SphereGeometry(.113,20,14);
    const ring=new THREE.TorusGeometry(.148,.014,8,36);
    this.keys=NOTES.map((_,i)=>{
      const mat=finish(['#b52825','#358875','#b87921','#405682','#92234c'][i]);
      const mesh=part(this.guide,ball,mat,(i-2)*.325,.29-Math.abs(i-2)*.17,.93);
      part(mesh,ring,new THREE.MeshBasicMaterial({color:'#fff297'}));
      return {mesh,note:i};
    });
    for(const item of [...this.chimes,...this.keys]) {
      item.scale=item.mesh.scale.x;
      item.mesh.userData.chime=item;
    }
    this.surface = new THREE.Mesh(new THREE.CylinderGeometry(.17,1.07,1.88,48,1,true));
    this.surface.position.y=.36;
    this.surface.updateMatrixWorld();
    this.sync();
  }

  sync() {
    const {state:s,builder:b}=this;
    if (!s.ride) s.cab=false;
    this.guide.visible=s.note>=0;
    this.photos.visible=!this.guide.visible && !s.ride;
    this.tops.forEach((top,i)=>{top.visible=i===s.top;});
    b.starMesh=this.tops[s.top] || null;
    b.lightMode=s.lights;
    s.count=this.hung.length;
    this.bus.emit(EVENTS.TREE_STATE,{...s});
  }

  action({tool,value}) {
    const s=this.state, b=this.builder;
    switch(tool) {
      case 'top': s.top=value; b.triggerStarWave(); break;
      case 'lights': s.lights=value; break;
      case 'toy': s.toy=value; s.placing=true; s.ride=false; s.note=-1; break;
      case 'place': s.placing=!s.placing; s.ride=false; s.note=-1; break;
      case 'add': {
        const yaw=s.ride ? this.boardingYaw : Math.atan2(this.camera.position.x,this.camera.position.z);
        s.ride=false; s.note=-1;
        const t=[.36,.65,.84,.49,.74,.23][s.count%6];
        const a=yaw+Math.sin(s.count*2.4+.8)*.86;
        const r=.17+.90*t;
        this.hang(new V(Math.sin(a)*r,1.30-t*1.88,Math.cos(a)*r));
        break;
      }
      case 'undo': {
        const last = this.hung.pop();
        if (last?.bell) {
          this.flashes.delete(last.bell);
          last.bell.bright?.dispose();
          this.chimes.splice(this.chimes.indexOf(last.bell),1);
        }
        last?.mesh.removeFromParent();
        break;
      }
      case 'guide': s.note=s.note<0?0:-1; s.placing=s.ride=false; break;
      case 'key': return this.strike(this.keys[value]);
      case 'train':
        s.train=b.triggerTrainBoost();
        if(s.train===1) this.bus.emit(EVENTS.NOTE,{whistle:true});
        this.bus.emit(EVENTS.NOTICE,`小火车 · ${TRAIN[s.train]}`);
        break;
      case 'ride':
        if (!s.ride) this.boardingYaw=Math.atan2(this.camera.position.x,this.camera.position.z);
        s.ride=!s.ride; s.placing=false; s.note=-1;
        break;
      case 'cab': s.cab=!s.cab; break;
      case 'leave': s.placing=s.ride=false; s.note=-1; break;
      case 'reward': b.triggerStarWave(); break;
      default: return;
    }
    this.sync();
  }

  hang(point) {
    this.state.placing=false;
    if (this.hung.length>=30) {
      this.bus.emit(EVENTS.NOTICE,'树上挂满啦，撤回一枚再试试');
      return;
    }
    const mesh=this.templates[this.state.toy].clone();
    mesh.rotation.y=Math.atan2(point.x,point.z);
    mesh.position.copy(point).addScaledVector(new V(point.x,0,point.z).normalize(),.082);
    this.builder.dioramaGroup.add(mesh);
    const toy={mesh,y:point.y,age:0};
    if (this.state.toy===2) {
      toy.bell={mesh:mesh.getObjectByName('BellBody'),note:5,scale:1};
      toy.bell.mesh.userData.chime=toy.bell;
      this.chimes.push(toy.bell);
    }
    this.hung.push(toy);
    this.bus.emit(EVENTS.NOTE,{note:4});
    if (this.hung.length%5===0) {
      this.builder.triggerStarWave();
      this.bus.emit(EVENTS.NOTICE,'挂满五枚 · 环树流光已点亮');
    }
  }

  strike(item) {
    const {state:s,bus}=this;
    if (s.note>=0 && JINGLE[s.note]!==item.note) {
      bus.emit(EVENTS.NOTICE,`跟着金光，轻敲 ${NOTES[JINGLE[s.note]]}`);
      return;
    }
    bus.emit(EVENTS.NOTE,{note:item.note});
    const key=this.keys.includes(item);
    if(key && !this.guide.visible) {
      // Free play on the paper keys also rings a visible ornament on the fir.
      const nearest=this.chimes.filter(c=>c.note===(item.note===3?5:item.note))
        .sort((a,b)=>a.mesh.position.distanceToSquared(this.camera.position)-b.mesh.position.distanceToSquared(this.camera.position))[0];
      if (nearest) this.flashes.set(nearest,0);
    } else {
      this.flashes.set(item,0);
    }
    if(s.note<0) return;
    if (++s.note===JINGLE.length) {
      s.note=-1;
      this.builder.triggerStarWave();
      bus.emit(EVENTS.SNOW_BURST_TRIGGER);
      bus.emit(EVENTS.NOTICE,'《铃儿响叮当》演奏完成 · 极光降雪');
    }
    this.sync();
  }

  pick(ray) {
    if (this.state.ride) return null;
    if (this.state.placing) {
      const face=ray.intersectObject(this.surface,false)[0];
      return face ? {type:'place',point:face.point}:null;
    }
    if (this.guide.visible) {
      const hit=ray.intersectObjects(this.keys.map(k=>k.mesh),false)[0];
      return hit && {type:'chime',item:hit.object.userData.chime};
    }
    const star=this.builder.starMesh;
    if(star && ray.intersectObject(star,true).length) return {type:'star'};
    return null;
  }

  update(time,dt) {
    this.guide.rotation.y=Math.atan2(this.camera.position.x,this.camera.position.z);
    if(this.guide.visible) {
      this.keys.forEach(({mesh},i)=>{
        const lit=i===JINGLE[this.state.note];
        mesh.children[0].visible=lit;
        mesh.material.emissive.set(lit?'#ffb11a':'#000000');
        mesh.material.emissiveIntensity=1+.6*Math.sin(time*6);
      });
    }
    for(const [item,age] of this.flashes) {
      const f=Math.min(1,age/.52);
      const pulse=Math.sin(f*Math.PI);
      item.mesh.scale.setScalar(item.scale*(1+.38*pulse));
      if (!this.keys.includes(item)) {
        if(!item.original) {
          item.original=item.mesh.material;
          item.bright=item.original.clone();
          item.bright.emissive.set('#ffbf54');
          item.tilt=item.mesh.rotation.z;
          item.restX=item.mesh.position.x;
        }
        item.mesh.rotation.z=item.tilt+pulse*.4*Math.sin(11*f);
        item.mesh.position.x=item.restX+pulse*.04*Math.sin(11*f);
        item.bright.emissiveIntensity=pulse*2;
        item.mesh.material=f===1?item.original:item.bright;
      }
      if(f===1) this.flashes.delete(item);
      else this.flashes.set(item,age+dt);
    }
    for(const toy of this.hung) {
      const t=toy.age=Math.min(1,toy.age+dt*1.45);
      toy.mesh.position.y=toy.y+.36*(1-t)**3;
      toy.mesh.scale.setScalar(Math.min(1,t*4)+Math.sin(t*Math.PI)*.14);
      toy.mesh.rotation.z=(1-t)*Math.sin(12*t)*.54;
    }
  }

  dispose() {
    const resources=new Set();
    for(const root of [...this.templates,...this.tops.slice(1),this.guide,this.surface]) {
      root.traverse(o=>{
        if(!o.isMesh) return;
        resources.add(o.geometry);
        for(const m of [o.material].flat()) {
          if (m.map) resources.add(m.map);
          resources.add(m);
        }
      });
    }
    resources.forEach(r=>r.dispose());
    this.chimes.forEach(item=>item.bright?.dispose());
  }
}
