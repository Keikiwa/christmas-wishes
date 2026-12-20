import * as THREE from 'three';

// The distant mountains and near forest travel at different apparent speeds.
function panorama(near) {
  const canvas=document.createElement('canvas');
  canvas.width=2048;
  canvas.height=512;
  const c=canvas.getContext('2d');
  let seed=near?1932:1225;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  if (!near) {
    const sky=c.createLinearGradient(0,0,0,480);
    ['#081328','#153456','#377480','#e0b37e'].forEach((color,i)=>sky.addColorStop(i/3,color));
    c.fillStyle=sky;
    c.fillRect(0,0,2048,512);
    for(let i=0;i<490;i++) {
      const x=random()*2048, y=random()*407, size=.45+random()*1.25;
      c.fillStyle=`rgba(255,237,200,${.25+random()*.74})`;
      c.beginPath();
      c.arc(x,y,size,0,Math.PI*2);
      c.fill();
      if(i%22===0) {
        c.fillRect(x-.5,y-4,1,8);
        c.fillRect(x-3,y-.5,6,1);
      }
    }
    const glow=c.createRadialGradient(623,266,12,623,266,92);
    glow.addColorStop(0,'#fff2bd91');
    glow.addColorStop(1,'#fff2bd00');
    c.fillStyle=glow;
    c.fillRect(531,174,184,184);
    c.fillStyle='#fff1c4';
    c.beginPath();
    c.arc(623,266,24,0,Math.PI*2);
    c.fill();
    for (let i=0;i<2;i++) {
      c.beginPath();
      c.moveTo(0,512);
      for(let x=0;x<=2048;x+=8) {
        const a=x*Math.PI/1024;
        c.lineTo(x,390+44*i+27*Math.sin(4*a+i)+18*Math.sin(15*a+i)+8*Math.cos(42*a)+random()*9);
      }
      c.lineTo(2048,512);
      c.fillStyle=i?'#174050':'#3d6172';
      c.fill();
    }
  } else {
    for(let i=0;i<140;i++) {
      const x=i*2048/140;
      const h=60+random()**2*162;
      c.fillStyle=h>135?'#0d3038':'#234850';
      for(const dx of [-2048,0,2048]) {
        c.save();
        c.translate(x+dx,513);
        c.scale(h,h);
        c.beginPath();
        for(let j=0;j<12;j++) {
          const width=.05+j*.012;
          const y=-1+j*.071;
          c.moveTo(0,y);
          c.lineTo(width,y+.24);
          c.lineTo(0,y+.19);
          c.lineTo(-width,y+.24);
          c.closePath();
        }
        c.fill();
        c.restore();
      }
    }
    // A painted, snow-covered village sits at the foot of the far forest.
    for(let i=0;i<24;i++) {
      const x=42+i*85, y=473+random()*16, w=18+random()*13;
      c.fillStyle='#2b3034';
      c.fillRect(x-w,y,w*2,36);
      c.fillRect(x+w*.47,y-26,6,24);
      c.beginPath();
      c.moveTo(x-w-4,y);
      c.lineTo(x,y-w*.87);
      c.lineTo(x+w+4,y);
      c.fill();
      c.strokeStyle='#aec6cc';
      c.lineWidth=4;
      c.stroke();
      c.fillStyle='#ffd890';
      for (const dx of [-.62,.62]) {
        c.fillRect(x+dx*w-3,y+6,6,9);
      }
      c.fillRect(x-2,y-10,5,7);
      const glow=c.createRadialGradient(x,y,1,x,y,14);
      glow.addColorStop(0,'#ffdf8844');
      glow.addColorStop(1,'#ff932300');
      c.fillStyle=glow;
      c.fillRect(x-14,y-14,28,28);
    }
  }
  const map=new THREE.CanvasTexture(canvas);
  map.wrapS=THREE.RepeatWrapping;
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

// A separate, nearer layer of snowy spruces gives the driver passing landmarks.
function waysidePine() {
  const canvas=document.createElement('canvas');
  canvas.width=256;
  canvas.height=512;
  const c=canvas.getContext('2d');
  c.lineCap='round';
  c.fillStyle='#342d27';
  c.fillRect(121,105,14,407);
  for(let i=14;i>=0;i--) {
    const w=19+6.9*i, y=18+28*i;
    for(const side of [-1,1]) {
      for(let j=0;j<48;j++) {
        const t=j/47, x=128+side*t*w;
        const h=y+Math.sin(t*1.35)*(.38*w+19);
        c.strokeStyle=j%3===0?'#164345':'#102f36';
        c.lineWidth=7;
        c.beginPath();
        c.moveTo(x,h);
        c.lineTo(x+side*(9+4*Math.sin(j)),h+12+(1-t)*24+Math.sin(i+j)*5);
        c.stroke();
        c.fillStyle=j%5===0?'#d2deda':'#9bb8c0';
        c.beginPath();
        c.arc(x,h+Math.cos(j*.7)*2,(6+Math.sin(j*.45)*2)*(1.28-t*.9),0,Math.PI*2);
        c.fill();
      }
    }
  }
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  return map;
}

function wayside(radius) {
  const verge=new THREE.Group();
  const pose=new THREE.Object3D();
  function repeat(geo,mat,count,place) {
    const mesh=new THREE.InstancedMesh(geo,mat,count);
    for(let i=0;i<count;i++) {
      const a=i*2*Math.PI/count;
      const [r,y,w=1,h=w,d=w]=place(i);
      pose.position.set(r*Math.cos(a),-.912+y,r*Math.sin(a));
      pose.rotation.y=-Math.PI/2-a;
      pose.scale.set(w,h,d);
      pose.updateMatrix();
      mesh.setMatrixAt(i,pose.matrix);
    }
    verge.add(mesh);
  }
  const ink=new THREE.MeshStandardMaterial({color:'#223033',roughness:.6});
  const gold=new THREE.MeshStandardMaterial({color:'#cf9e52',roughness:.36,metalness:.65});
  const glass=new THREE.MeshBasicMaterial({color:'#ffe19d',toneMapped:false});
  const r=radius+.24;
  repeat(new THREE.CylinderGeometry(.008,.016,.38,8),ink,12,()=>[r,.19]);
  repeat(new THREE.CylinderGeometry(.018,.038,.096,8),ink,12,()=>[r,.048]);
  repeat(new THREE.CylinderGeometry(.043,.029,.08,6),glass,12,()=>[r,.404]);
  repeat(new THREE.CylinderGeometry(.035,.017,.035,6),gold,12,()=>[r,.355]);
  repeat(new THREE.ConeGeometry(.061,.061,6),ink,12,()=>[r,.473]);
  repeat(new THREE.SphereGeometry(.011,8,6),gold,12,()=>[r,.505]);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=96;
  const c=canvas.getContext('2d');
  const glow=c.createRadialGradient(48,48,0,48,48,48);
  glow.addColorStop(0,'#ffdd94ee');
  glow.addColorStop(.24,'#ffb54877');
  glow.addColorStop(1,'#ff8d2000');
  c.fillStyle=glow;
  c.fillRect(0,0,96,96);
  const light=new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(canvas),depthWrite:false,
    transparent:true,blending:THREE.AdditiveBlending,side:THREE.DoubleSide});
  repeat(new THREE.PlaneGeometry(.45,.45),light,12,()=>[r-.015,.405]);
  repeat(new THREE.PlaneGeometry(.66,.66).rotateX(-Math.PI/2),light,12,()=>[r,.001]);
  const pine=new THREE.MeshBasicMaterial({map:waysidePine(),alphaTest:.36,side:THREE.DoubleSide,toneMapped:false});
  repeat(new THREE.PlaneGeometry(.5,1),pine,33,i=>{
    const h=.7+.7*Math.sin(5.8*i)**2;
    return [2.76+.44*Math.cos(2.7*i),h/2,h];
  });
  const powder=new THREE.MeshBasicMaterial({color:'#c8d6e0',toneMapped:false});
  repeat(new THREE.SphereGeometry(1,12,7),powder,52,i=>
    [2.39+.17*Math.sin(i*1.7),-.028,.24+.09*Math.cos(i),.12+.05*Math.sin(i*3.7),.2]);
  return verge;
}

export class RailwayVista {
  constructor() {
    this.radius=1.74;
    this.look=new THREE.Vector3();
    this.group=new THREE.Group();
    this.group.name='Northbound panorama';
    for (const r of [13,6]) {
      const near=r===6;
      const belt=new THREE.Mesh(new THREE.CylinderGeometry(r,r,r*1.56,128,1,true),
        new THREE.MeshBasicMaterial({map:panorama(near),side:THREE.BackSide,
          transparent:near,depthWrite:!near,toneMapped:false}));
      belt.position.y=r*.78-1.12;
      belt.renderOrder=near?-3:-4;
      this.group.add(belt);
    }
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=512;
    const c=canvas.getContext('2d');
    const snow=c.createRadialGradient(256,256,0,256,256,256);
    for(const [at,color] of [[0,'#6f7e8d'],[.16,'#eee6cf'],[.19,'#f2eddd'],[.24,'#c3ced3'],[.32,'#92aabd'],[1,'#34495c']]) {
      snow.addColorStop(at,color);
    }
    c.fillStyle=snow;
    c.fillRect(0,0,512,512);
    for(const [x,z,width] of [[0,0,.54],[-.74,.44,.36],[-.34,.82,.32],[.07,.89,.29],[.48,.73,.31]]) {
      const px=256+x*256/6.15, py=256+z*256/6.15;
      const shadow=c.createRadialGradient(px,py,0,px,py,width*256/6.15);
      shadow.addColorStop(0,'#362840a6');
      shadow.addColorStop(1,'#36284000');
      c.fillStyle=shadow;
      c.fillRect(px-28,py-28,56,56);
    }
    const map=new THREE.CanvasTexture(canvas);
    map.colorSpace=THREE.SRGBColorSpace;
    const meadow=new THREE.Mesh(new THREE.CircleGeometry(6.15,96),
      new THREE.MeshBasicMaterial({map,toneMapped:false}));
    meadow.rotation.x=-Math.PI/2;
    meadow.position.y=-.912;
    this.group.add(meadow);
    this.verge=wayside(this.radius);
    this.group.add(this.verge);
  }

  update(camera,angle,time,loco) {
    this.verge.visible=Boolean(loco);
    if (loco) {
      // The outer circuit keeps the cab clear of the tree, even along the
      // widest lower branches. Aim through the curve, past the brass funnel.
      loco.updateWorldMatrix(true,false);
      const cab=loco.matrixWorld;
      camera.position.set(.03,.248+.003*Math.sin(time*4),-.065).applyMatrix4(cab);
      camera.lookAt(this.look.set(-.554,.19,1).applyMatrix4(cab));
      return;
    }
    // Radial camera boom keeps the widest branch over two units from the lens.
    const a=angle-.42+.085*Math.sin(angle*2);
    const r=3.62+.09*Math.sin(angle*3);
    camera.position.set(Math.cos(a)*r,.04+.028*Math.sin(time*1.8),Math.sin(a)*r);
    camera.lookAt(0,.29,0);
  }

  dispose() {
    const resources=new Set();
    this.group.traverse(mesh=>{
      if (!mesh.isMesh) return;
      if (mesh.isInstancedMesh) mesh.dispose();
      resources.add(mesh.geometry);
      resources.add(mesh.material);
      if (mesh.material.map) resources.add(mesh.material.map);
    });
    resources.forEach(r=>r.dispose());
  }
}
