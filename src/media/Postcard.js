import { Vector2 } from 'three';

// Re-render at print resolution. Copy within the same frame, before WebGL clears
// its drawing buffer; keep preserveDrawingBuffer off for the interactive scene.
function printScene(ctx, renderer, scene, camera) {
  const size = renderer.getSize(new Vector2());
  const ratio = renderer.getPixelRatio();
  const w = 1440, h = Math.round(w/camera.aspect);
  try {
    renderer.setDrawingBufferSize(w,h,1);
    renderer.render(scene,camera);
    ctx.drawImage(renderer.domElement,80,800-h/2,w,h);
  } finally {
    renderer.setDrawingBufferSize(size.x,size.y,ratio);
    renderer.render(scene,camera);
  }
}

function winterNight(c,mood) {
  const sky = c.createRadialGradient(800,760,20,800,760,940);
  const colors = mood==='aurora' ? ['#558e86','#185455','#101934'] :
    mood==='midnight' ? ['#415676','#203153','#090e23'] : ['#90683c','#293c30','#071c19'];
  colors.forEach((color,i)=>sky.addColorStop(i/2,color));
  c.fillStyle=sky;
  c.fillRect(80,80,1440,1440);
  for (let i=0;i<440;i++) {
    const x=80+Math.random()*1440, y=80+Math.random()*1440;
    const r=i%9===0 ? 14+Math.random()*24 : 1+Math.random()*3;
    c.fillStyle=r>10?'#ffe6a016':`rgba(255,242,202,${.16+Math.random()*.6})`;
    c.beginPath();
    c.arc(x,y,r,0,2*Math.PI);
    c.fill();
    if(i%17===0) {
      c.fillStyle='#ffe7a6';
      c.fillRect(x-1,y-13,2,26);
      c.fillRect(x-8,y-1,16,2);
    }
  }
  for (const side of [-1,1]) {
    c.save();
    c.translate(800+side*720,80);
    c.scale(-side,1);
    for (const angle of [.14,.71,1.36]) {
      c.save();
      c.rotate(angle);
      c.strokeStyle='#c19e5c';
      c.lineWidth=3;
      c.beginPath();
      c.moveTo(0,0);
      c.lineTo(275,0);
      c.stroke();
      for (let i=0;i<27;i++) {
        const x=i*10, length=85-i*2;
        c.strokeStyle=['#53816a','#365e49','#729078','#ac995f'][i%4];
        c.lineWidth=5;
        c.beginPath();
        c.moveTo(x+length,-length*.66);
        c.lineTo(x,0);
        c.lineTo(x+length,length*.66);
        c.stroke();
      }
      c.restore();
    }
    for(const [x,y] of [[68,65],[105,74],[75,105]]) {
      c.fillStyle='#ad3136';
      c.beginPath();
      c.arc(x,y,20,0,Math.PI*2);
      c.fill();
      c.fillStyle='#ffbf80';
      c.fillRect(x-8,y-10,6,6);
    }
    c.restore();
  }
}

function postmark(c,date) {
  c.save();
  c.translate(1354,1668);
  c.rotate(-.20);
  c.strokeStyle=c.fillStyle='#962b29';
  for(const radius of [108,118]) {
    c.beginPath();
    c.lineWidth=radius===108 ? 2 : 5;
    c.arc(0,0,radius,0,Math.PI*2);
    c.stroke();
  }
  c.font='bold 29px Georgia, serif';
  c.fillText(date,0,9,198);
  c.font='22px Georgia, serif';
  c.fillText('NORTH POLE',0,-45);
  c.fillText('✦   POST   ✦',0,60);
  c.lineWidth=3;
  for (const y of [-24,24]) {
    c.beginPath();
    c.moveTo(-104,y);
    c.lineTo(104,y);
    c.stroke();
  }
  c.restore();
}

export async function createPostcard(renderer,scene,camera,{meta,mood,caption,badge}) {
  const canvas=document.createElement('canvas');
  canvas.width=1600;
  canvas.height=2000;
  const c=canvas.getContext('2d');
  const paper=c.createLinearGradient(0,0,1400,2000);
  paper.addColorStop(0,'#f5e3bd');
  paper.addColorStop(.5,'#fff9e9');
  paper.addColorStop(1,'#ecd9b5');
  c.fillStyle=paper;
  c.fillRect(0,0,1600,2000);
  c.strokeStyle='#ab803d';
  c.lineWidth=4;
  c.strokeRect(34,34,1532,1932);
  c.lineWidth=2;
  c.strokeRect(44,44,1512,1912);
  c.save();
  c.beginPath();
  c.rect(80,80,1440,1440);
  c.clip();
  winterNight(c,mood);
  printScene(c,renderer,scene,camera);
  c.restore();
  c.lineWidth=5;
  c.strokeRect(76,76,1448,1448);
  c.textAlign='center';
  c.fillStyle='#87212b';
  c.font='116px "Great Vibes", Georgia, serif';
  c.fillText('Merry Christmas',800,1662,800);
  c.font='30px Georgia, "Microsoft YaHei", serif';
  c.fillStyle='#846029';
  c.fillText(`${meta.year}   ✦   ${badge||'WINTER  MEMORIES'}`,800,1736,740);
  const today=new Date();
  const date=[today.getFullYear(),today.getMonth()+1,today.getDate()].map(n=>String(n).padStart(2,'0')).join('.');
  postmark(c,date);
  const text=(caption || `致 ${meta.recipient}`).replace(/\s+/g,' ');
  c.fillStyle='#183a2b';
  c.font=`${Array.from(text).length>26 ? 40:52}px "Songti SC","SimSun",serif`;
  const lines=[''];
  for (const char of text) {
    if(c.measureText(lines.at(-1)+char).width>1320) lines.push('');
    lines[lines.length-1]+=char;
  }
  lines.forEach((line,i)=>c.fillText(line,800,1850+(i-(lines.length-1)/2)*54,1330));
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
  if (!blob) throw Error('PNG encoding failed');
  return new File([blob],`圣诞纪念照-${date}.png`,{type:blob.type});
}
