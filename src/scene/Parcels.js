import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { silkBow } from './HandmadeOrnaments.js';

const boxes=[
  {x:-.34,z:.82,w:.29,h:.222,d:.26,turn:-.28,paper:'#86122a'},
  {x:.07,z:.89,w:.278,h:.192,d:.278,turn:.13,paper:'#fff0c9'},
  {x:.48,z:.73,w:.307,h:.24,d:.234,turn:.33,paper:'#114130'}
];

// Print one repeat per face: foil stars, winterberry sprigs, or tiny firs.
function wrapping(index) {
  const canvas=document.createElement('canvas');
  canvas.width=index===1 ? 768 : 256;
  canvas.height=256;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle=boxes[index].paper;
  ctx.fillRect(0,0,canvas.width,256);
  ctx.strokeStyle=ctx.fillStyle=index===1?'#97172c':'#f5ce7d';
  ctx.lineWidth=3;
  for(const y of [8,15,231,238]) ctx.fillRect(0,y,canvas.width,3);
  for(let i=0;i<canvas.width/64;i++) {
    const x=i*64+32;
    if(index===1) {
      ctx.beginPath();
      ctx.moveTo(x,214);
      ctx.quadraticCurveTo(x-22,135,x+5,66);
      ctx.stroke();
      for(let j=0;j<5;j++) {
        const s=j%2?1:-1;
        ctx.beginPath();
        ctx.ellipse(x-6+9*s,165-j*21,6,16,.65*s,0,2*Math.PI);
        ctx.fill();
      }
      for(const dx of [-8,8,0]) {
        ctx.beginPath();
        ctx.arc(x+5+dx,dx?66:48,7,0,Math.PI*2);
        ctx.fill();
      }
    } else if(index===2) {
      const y=i%2 ? 66 : 106;
      ctx.fillRect(x-2,y,4,216-y);
      for(let j=0;j<7;j++) {
        const w=10+3*j, h=y+(199-y)*j/7;
        ctx.beginPath();
        ctx.moveTo(x-w,h+18);
        ctx.lineTo(x,h);
        ctx.lineTo(x+w,h+18);
        ctx.stroke();
      }
    }
    if(index!==1) {
      for(let j=0;j<(index===0?3:1);j++) {
        const y=index===2 ? 39 : 58+j*66;
        const r=index===2?13:j%2?24:16;
        ctx.beginPath();
        for(let k=0;k<16;k++) {
          const a=k*Math.PI/8, d=k%2?r*.28:r;
          ctx.lineTo(x+Math.cos(a)*d,y+Math.sin(a)*d);
        }
        ctx.fill();
      }
    }
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

export function parcels() {
  const gold=new THREE.MeshStandardMaterial({color:'#f8ca74',metalness:.68,roughness:.33,side:THREE.DoubleSide});
  const velvet=new THREE.MeshStandardMaterial({color:'#971027',roughness:.64,side:THREE.DoubleSide});
  const lining=new THREE.MeshStandardMaterial({color:'#481f19',roughness:.85});
  const gemMat=new THREE.MeshBasicMaterial({color:'#ffe291'});
  const gemGeo=new THREE.OctahedronGeometry(.048);
  return boxes.map(({x,z,w,h,d,turn,paper},index)=>{
    const group=new THREE.Group();
    group.position.set(x,-.922,z);
    group.rotation.y=turn;
    const round=index===1;
    const ribbon=round?velvet:gold;
    const print=new THREE.MeshStandardMaterial({map:wrapping(index),roughness:.68});
    const solid=new THREE.MeshStandardMaterial({color:paper,roughness:.62});
    const form=(height,pad=0)=>round
      ? new THREE.CylinderGeometry(w/2+pad,w/2+pad,height,40)
      : new RoundedBoxGeometry(w+pad*2,height,d+pad*2,2,.006);
    function add(parent,geo,mat,y) {
      const obj=new THREE.Mesh(geo,mat);
      obj.position.y=y;
      parent.add(obj);
      return obj;
    }
    add(group,form(h),print,h/2);
    add(group,form(.006,-.009),lining,h+.002);
    const lid=new THREE.Group();
    group.add(lid);
    lid.position.y=h;
    add(lid,form(.044,.008),solid,0);
    add(lid,form(.006,.009),gold,-.018);
    for (const side of [-1,1]) {
      add(group,new THREE.BoxGeometry(.047,h,.005),ribbon,h/2).position.z=side*d/2;
      add(group,new THREE.BoxGeometry(.005,h,.047),ribbon,h/2).position.x=side*w/2;
    }
    add(lid,new THREE.BoxGeometry(w+.019,.046,.048),ribbon,0);
    add(lid,new THREE.BoxGeometry(.048,.047,d+.019),ribbon,0);
    const bow=silkBow(ribbon,gold);
    bow.scale.setScalar(.77);
    bow.rotation.set(-.58,.08,0);
    bow.position.y=.056;
    lid.add(bow);
    if (index===2) {
      const seal=add(lid,new THREE.CylinderGeometry(.034,.034,.012,16),velvet,-.018);
      seal.rotation.x=Math.PI/2;
      seal.position.z=d/2+.012;
      add(lid,new THREE.TorusGeometry(.022,.0025,6,20),gold,-.018).position.z=d/2+.019;
    }
    const gem=add(group,gemGeo,gemMat,h);
    gem.visible=false;
    return {index,group,lid,gem,base:h,progress:0};
  });
}
