import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// One set of reusable, centimetre-scale ornaments. All hang from local +Y.
const V = THREE.Vector3;
function attach(parent, geometry, material, x=0, y=0, z=0) {
  const mesh=new THREE.Mesh(geometry,material);
  mesh.position.set(x,y,z);
  parent.add(mesh);
  return mesh;
}

function thread(parent,points,width,mat) {
  const path=new THREE.CatmullRomCurve3(points.map(p=>new V(...p)));
  return attach(parent,new THREE.TubeGeometry(path,Math.max(10,points.length*3),width,6,false),mat);
}

// A strip folds back on itself, leaving air between the two faces of the bow.
function ribbon(parent,spine,widths,velvet,braid,tail=false) {
  const curve=new THREE.CatmullRomCurve3(spine.map(p=>new V(...p)));
  const positions=[], indices=[], seams=[[],[]];
  for (let i=0;i<=22;i++) {
    const t=i/22;
    const p=curve.getPoint(t);
    const w=widths[0]+widths[1]*Math.sin(t*Math.PI);
    for(let j=0;j<=6;j++) {
      const v=j/3-1;
      const crease=w*.17*Math.cos(v*Math.PI*1.7);
      const point=tail
        ? new V(p.x+v*w,p.y+(1-Math.abs(v))*.028*t**8,p.z+crease)
        : new V(p.x,p.y+v*w,p.z+crease+.009*v);
      if(j===0 || j===6) seams[j/6].push(point.toArray());
      positions.push(...point.toArray());
      const n=i*7+j;
      if(i && j) indices.push(n-8,n-1,n,n-8,n,n-7);
    }
  }
  const geo=new THREE.BufferGeometry();
  geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  attach(parent,geo,velvet);
  for(const seam of seams) thread(parent,seam,.0026,braid);
}

function bowLoops(parent,velvet,gold,withTails) {
  for(const sign of [-1,1]) {
    const side=new THREE.Group();
    side.scale.x=sign;
    parent.add(side);
    ribbon(side,[[0,0,.008],[.084,.015,-.035],[.143,.036,-.017],
      [.141,.042,.02],[.085,.031,.043],[.009,.002,.029]],[.014,.045],velvet,gold);
    if (withTails) ribbon(side,[[.006,0,0],[.036,-.036,.006],[.046,-.083,-.013],
      [.079,-.126,.016]],[.027,.007],velvet,gold,true);
  }
  attach(parent,new THREE.TorusGeometry(.03,.006,8,24),gold,0,0,.047);
  attach(parent,new THREE.IcosahedronGeometry(.031,1),velvet,0,0,.048);
}

// Bake the stitching and jewellery once, rather than drawing every thread for
// every copy on the tree. Keep the bell shell separate for picking and ringing.
function batchDetails(group) {
  const batches=new Map();
  group.updateMatrixWorld(true);
  group.traverse(o=>{
    if (!o.isMesh || o.name==='BellBody') return;
    const geo=o.geometry.clone().applyMatrix4(o.matrixWorld);
    // Reflected ribbon loops need their winding restored before merging.
    if (o.matrixWorld.determinant()<0) {
      const index=geo.index.array;
      for (let i=0;i<index.length;i+=3) [index[i],index[i+1]]=[index[i+1],index[i]];
    }
    if (!o.material.map) geo.deleteAttribute('uv');
    if (!batches.has(o.material)) batches.set(o.material,[]);
    batches.get(o.material).push(geo.index?geo.toNonIndexed():geo);
  });
  const bell=group.getObjectByName('BellBody');
  group.clear();
  if (bell) group.add(bell);
  for (const [mat,parts] of batches) attach(group,mergeGeometries(parts),mat);
  return group;
}

export function silkBow(silk,braid) {
  const group=new THREE.Group();
  bowLoops(group,silk,braid,false);
  return batchDetails(group);
}

export function giltGlass(color) {
  const canvas=document.createElement('canvas');
  canvas.width=512;
  canvas.height=256;
  const c=canvas.getContext('2d');
  c.fillStyle=color;
  c.fillRect(0,0,512,256);
  c.fillStyle='#ffda8e';
  for(const y of [80,88,165,173]) c.fillRect(0,y,512,3);
  for(let i=0;i<12;i++) {
    const x=(i+.5)*512/12;
    c.beginPath();
    for(let j=0;j<8;j++) {
      const a=j*Math.PI/4, r=j%2 ? .29 : 1;
      c.lineTo(x+Math.cos(a)*r*19,128+Math.sin(a)*r*(i%2?26:17));
    }
    c.fill();
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({map,metalness:.37,roughness:.31});
}

function peppermint(parent) {
  const candy=document.createElement('canvas');
  candy.width=512;
  candy.height=128;
  const c=candy.getContext('2d');
  c.fillStyle='#fff9dd';
  c.fillRect(0,0,512,128);
  c.fillStyle='#aa0820';
  c.transform(1,0,-.5,1,0,0);
  for (let i=0;i<10;i++) {
    c.fillRect(i*64,0,23,128);
    c.fillRect(i*64+30,0,5,128);
  }
  const map=new THREE.CanvasTexture(candy);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapT=THREE.RepeatWrapping;
  const glaze=new THREE.MeshStandardMaterial({map,roughness:.34});
  const hook=new THREE.CatmullRomCurve3([new V(-.032,-.13,0),new V(-.032,.055,0),
    new V(-.02,.11,0),new V(.029,.132,0),new V(.077,.11,0),new V(.09,.058,0)]);
  attach(parent,new THREE.TubeGeometry(hook,58,.023,12,false),glaze);
  const tip=new THREE.SphereGeometry(.023,12,8);
  for(const t of [0,1]) attach(parent,tip,glaze,...hook.getPoint(t).toArray());
}

function biscuit(parent,red,icing,spice) {
  const shape=new THREE.Shape();
  shape.moveTo(0,.154);
  shape.bezierCurveTo(-.061,.154,-.088,.087,-.05,.048);
  shape.bezierCurveTo(-.135,.089,-.17,.012,-.067,-.021);
  shape.bezierCurveTo(-.052,-.032,-.086,-.074,-.091,-.097);
  shape.bezierCurveTo(-.105,-.145,-.035,-.165,-.018,-.113);
  shape.quadraticCurveTo(0,-.071,.018,-.113);
  shape.bezierCurveTo(.035,-.165,.105,-.145,.091,-.097);
  shape.bezierCurveTo(.086,-.074,.052,-.032,.067,-.021);
  shape.bezierCurveTo(.17,.012,.135,.089,.05,.048);
  shape.bezierCurveTo(.088,.087,.061,.154,0,.154);
  const dough=new THREE.MeshStandardMaterial({color:'#b9692c',roughness:.89});
  attach(parent,new THREE.ExtrudeGeometry(shape,{depth:.028,bevelSize:.006,bevelThickness:.006,bevelSegments:3}),dough,0,0,-.014);
  const drop=new THREE.SphereGeometry(.009,12,8);
  for(const sign of [-1,1]) {
    attach(parent,drop,spice,sign*.026,.107,.022);
    thread(parent,[[sign*.099,.055,.021],[sign*.087,.04,.021],[sign*.104,.026,.021],[sign*.094,.001,.021]],.005,icing);
    thread(parent,[[sign*.027,-.105,.021],[sign*.04,-.093,.021],[sign*.062,-.108,.021],[sign*.09,-.095,.021]],.005,icing);
  }
  thread(parent,[[-.024,.082,.022],[0,.07,.022],[.024,.082,.022]],.0045,icing);
  thread(parent,[[-.059,.045,.02],[0,.036,.02],[.058,.045,.02]],.013,red);
  thread(parent,[[.033,.039,.024],[.051,.005,.024],[.04,-.023,.024]],.011,red);
  for(const y of [.004,-.032,-.067]) attach(parent,drop,icing,0,y,.022);
}

export function handmadeOrnaments() {
  const models=Array.from({length:4},()=>new THREE.Group());
  const [bow,cane,bell,cookie]=models;
  const gold=new THREE.MeshStandardMaterial({color:'#f4bd61',metalness:.81,roughness:.29,side:THREE.DoubleSide});
  const red=new THREE.MeshPhysicalMaterial({color:'#a30b22',sheen:1,sheenColor:'#ec5552',
    sheenRoughness:.65,roughness:.66,side:THREE.DoubleSide});
  const pine=new THREE.MeshStandardMaterial({color:'#125239',roughness:.66,side:THREE.DoubleSide});
  const icing=new THREE.MeshStandardMaterial({color:'#fff7da',roughness:.67});
  const spice=new THREE.MeshStandardMaterial({color:'#311606',roughness:.7});
  bowLoops(bow,red,gold,true);
  peppermint(cane);
  const bellShape=[[0,.092],[.034,.087],[.058,.069],[.07,.023],[.075,-.026],
    [.089,-.06],[.111,-.077],[.112,-.087],[.103,-.092],[.096,-.078],[.061,-.034],[0,.074]];
  const body=attach(bell,new THREE.LatheGeometry(bellShape.map(p=>new THREE.Vector2(...p)),36),gold);
  body.name='BellBody';
  for(const [r,y] of [[.072,.017],[.081,-.04],[.105,-.085]]) {
    attach(bell,new THREE.TorusGeometry(r,.004,6,32),gold,0,y).rotation.x=Math.PI/2;
  }
  for(let i=0;i<10;i++) {
    const a=i*Math.PI/5;
    const jewel=attach(bell,new THREE.OctahedronGeometry(.009),red,Math.sin(a)*.075,-.012,Math.cos(a)*.075);
    jewel.scale.y=1.7;
  }
  attach(bell,new THREE.SphereGeometry(.029,14,10),gold,0,-.101);
  for(const parent of [cane,bell]) {
    const knot=new THREE.Group();
    knot.scale.setScalar(.51);
    knot.position.set(parent===cane?-.028:0,parent===cane?.022:.085,.024);
    parent.add(knot);
    bowLoops(knot,parent===cane ? pine : red,gold,false);
  }
  biscuit(cookie,red,icing,spice);
  const hanger=new THREE.TorusGeometry(.017,.0037,8,18);
  models.forEach((model,i)=>{
    const y=[.03,.157,.113,.17][i];
    attach(model,hanger,gold,0,y);
    thread(model,[[0,y+.011,0],[0,.215,-.024],[0,.245,-.13],[0,.212,-.23]],.0035,gold);
  });
  return models.map(batchDetails);
}
