// 3D 贴图和无 WebGL 的静态封面共用这套烫金版画。
const serif = '"Songti SC","SimSun","Noto Serif SC",serif';

function ink(c, colors) {
  const g = c.createLinearGradient(0, 0, 1000, 450);
  colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color));
  return g;
}

function stroke(c, path, width, color) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke(new Path2D(path));
}

function spark(c, x, y, r, color) {
  c.save();
  c.translate(x, y);
  c.scale(r, r);
  c.fillStyle = color;
  c.fill(new Path2D('M0 -1 Q.08 -.08 .78 0 Q.08 .08 0 1 Q-.08 .08 -.78 0 Q-.08 -.08 0 -1'));
  c.restore();
}

function flake(c, x, y, size, color) {
  c.save();
  c.translate(x, y);
  c.scale(size / 100, size / 100);
  c.lineCap = 'round';
  for (let i = 0; i < 6; i++) {
    stroke(c, 'M0 0V-97 M-19 -69L0 -51L19 -69 M-14 -87L0 -74L14 -87 M0 -48L-17 -29L0 -10L17 -29Z', 5, color);
    c.rotate(Math.PI / 3);
  }
  c.restore();
}

function pine(c, x, y, angle, length, gold) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.scale(length / 150, length / 150);
  stroke(c, 'M0 0 Q55 -12 150 0', 2.6, gold);
  for (let i = 0; i < 17; i++) {
    const u = i * 7.8;
    const v = -6 * Math.sin(u / 48);
    const h = 27 * (1 - i / 21) + 4 * Math.sin(i * 4);
    for (const side of [-1, 1]) {
      stroke(c, `M${u} ${v}q18 ${side * h * .4} 29 ${side * h}`, 2.2, gold);
    }
  }
  c.restore();
}

function corner(c, gold) {
  pine(c, 44, 608, -1.47, 136, gold);
  pine(c, 42, 612, -.13, 178, gold);
  pine(c, 43, 612, -.79, 122, gold);
  for (const [x,y] of [[85,555],[109,565],[88,581]]) {
    const berry = c.createRadialGradient(x-4,y-5,1,x,y,13);
    berry.addColorStop(0,'#ffb8a0');
    berry.addColorStop(.33,'#e23732');
    berry.addColorStop(1,'#820d18');
    c.fillStyle = berry;
    c.beginPath();
    c.arc(x,y,12,0,Math.PI*2);
    c.fill();
  }
}

function paper(c, h, color) {
  c.fillStyle = color;
  c.fillRect(0, 0, 1024, h);
  const pixels = c.getImageData(0,0,c.canvas.width,c.canvas.height);
  const data = pixels.data;
  for (let i = 0; i < data.length; i += 4) {
    const grain = (Math.random() - .5) * 21;
    for (let j = 0; j < 3; j++) data[i+j] += grain;
  }
  c.putImageData(pixels,0,0);
}

export function printStationery(canvas, part, { meta }) {
  const c = canvas.getContext('2d');
  const scale = canvas.width / 1024;
  c.setTransform(scale,0,0,scale,0,0);
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const gold = ink(c,['#ae7129','#ffe6a3','#c3954f','#fff1b8','#b67b35']);
  const text = (str, y, size, color, width = 740) => {
    c.font = `600 ${size}px ${serif}`;
    c.fillStyle = color;
    c.fillText(str,512,y,width);
  };
  if (part === 'seal') {
    paper(c,1024,ink(c,['#680717','#bc1822','#750513']));
    for (const radius of [463,427]) {
      c.setLineDash(radius === 427 ? [10,18] : []);
      stroke(c,`M512 ${512-radius}a${radius} ${radius} 0 1 1 -1 0Z`,14,gold);
    }
    c.setLineDash([]);
    flake(c,512,512,346,'#5b0011');
    flake(c,512,500,346,gold);
    if (meta.sealMark) {
      c.fillStyle = '#900b16';
      c.fillRect(186,414,652,196);
      text(meta.sealMark,512,162,gold,640);
    }
    return;
  }
  if (part === 'lining') {
    paper(c,366,ink(c,['#550a18','#972234','#530b16']));
    for (let y=42;y<340;y+=52) {
      for (let x=72+y%104;x<989;x+=104) spark(c,x,y,9,gold);
    }
    stroke(c,'M34 13H990L512 352Z',4,gold);
    flake(c,512,150,62,gold);
    return;
  }
  if (part === 'face' || part === 'flap') {
    const flap = part === 'flap';
    paper(c,flap ? 366 : 670,ink(c,flap
      ? ['#205448','#113d32','#092920'] : ['#133e32','#092b22','#174334','#061f19']));
    for (let i=1; i<=94; i++) {
      const x = (i * 613) % 1024, y = (i * i * 37) % (flap ? 350 : 640);
      if (!flap && x>230 && x<794 && y>300) continue;
      spark(c,x,y,i%6 ? 3 : 10,gold);
    }
    if (flap) {
      stroke(c,'M38 13H986L512 351Z',4,gold);
      stroke(c,'M77 24H947L512 333Z',1.7,gold);
      flake(c,512,132,68,gold);
      for (const sign of [-1,1]) {
        c.save();
        c.translate(512,0);
        c.scale(sign,1);
        pine(c,96,132,-.32,144,gold);
        spark(c,70,92,12,gold);
        spark(c,117,166,10,gold);
        c.restore();
      }
    } else {
      stroke(c,'M0 637L512 300L1024 637',20,'#03171166');
      stroke(c,'M0 650L512 313L1024 650',2,gold);
      stroke(c,'M0 0L512 366L1024 0',21,'#020c0977');
      stroke(c,'M0 9L512 320L1024 9',4,gold);
      stroke(c,'M21 18H1003V652H21Z',4,gold);
      stroke(c,'M32 30H992V641H32Z',1.5,gold);
      corner(c,gold);
      c.save();
      c.translate(1024,0);
      c.scale(-1,1);
      corner(c,gold);
      c.restore();
      for (const x of [120,904]) flake(c,x,313,43,gold);
      for (const [x,y] of [[68,221],[183,327],[110,413],[956,221],[841,327],[914,413]]) spark(c,x,y,14,gold);
      text(`致 ${meta.recipient}`,519,54,'#ffe6ae',550);
      text(meta.sender ? `来自 ${meta.sender}` : `${meta.year} · 冬`,590,30,'#e0c18d',510);
    }
    return;
  }

  const top = part === 'top';
  paper(c,324,ink(c,['#f8e5bc','#fff8e9','#ffefd5']));
  const edge = c.createLinearGradient(0,top ? 324 : 0,0,top ? 247 : 65);
  edge.addColorStop(0,'#71462155');
  edge.addColorStop(1,'#96602700');
  c.fillStyle = edge;
  c.fillRect(0,0,1024,324);
  stroke(c,top ? 'M24 324V24H1000V324' : 'M24 0V300H1000V0',4,gold);
  if (part === 'back') {
    flake(c,512,162,96,'#b38239');
    for (const x of [245,330,694,779]) spark(c,x,162,19,gold);
  } else if (top) {
    c.fillStyle = '#8b1720';
    c.font = '110px "Great Vibes", Georgia, serif';
    c.fillText('Merry',512,108,440);
    c.fillText('Christmas',512,228,518);
  } else {
    text(`·  ${meta.year}  ·`,114,70,'#815428',460);
    flake(c,512,222,39,'#ab7e3c');
    stroke(c,'M258 222H434M590 222H766',3,gold);
    pine(c,57,261,-.47,145,'#42604a');
    pine(c,967,261,Math.PI+.47,145,'#42604a');
  }
}
