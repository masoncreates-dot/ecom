'use strict';
// Scenery and characters, all drawn with canvas paths (no image files).

const HORIZON = 720;
const DISPLAY = '"Lilita One", "Arial Black", Impact, sans-serif';

const THEMES = {
  sunset: {
    name: 'Sunset lagoon',
    sky: ['#2b1055', '#7c2a8a', '#ff6f61', '#ffc46b'],
    sun: '#fff0b3', sunX: 760, sunY: 610, sunR: 120,
    mountains: [['#a04a7a', '#6d2c6b'], ['#6b2a63', '#4a1d52'], ['#3d1747', '#2a1036']],
    water: ['#ff8a65', '#b0426e', '#3a1c5c'],
    trees: 'palm', treeColor: '#1e0b2b',
    floor: ['#ffe0b0', '#f7c98a'], line: 'rgba(160,70,40,0.35)', rim: '#5a2340', rimTop: '#7a3352',
    bulb: '#ffd56b', ball: '#ffd23f', clouds: 'rgba(255,190,170,0.55)',
  },
  night: {
    name: 'Neon night',
    sky: ['#04020f', '#120a35', '#2d0f5c', '#6a1b7c'],
    sun: '#ff4fc3', sunX: 820, sunY: 560, sunR: 135, synthSun: true, stars: true,
    mountains: [['#3b1572', '#24104d'], ['#24104d', '#170a35'], ['#13072b', '#0b0420']],
    water: ['#2a0b52', '#12052e', '#05010f'],
    trees: null, grid: '#ff3fd8',
    floor: ['#191240', '#221858'], line: 'rgba(0,240,255,0.55)', rim: '#0d0826', rimTop: '#1d1450',
    bulb: '#00f0ff', ball: '#7dfcff', neon: true,
  },
  jungle: {
    name: 'Jungle falls',
    sky: ['#2fa5e8', '#6cc6f2', '#aee3f7', '#e6f8ff'],
    sun: '#fffbe0', sunX: 860, sunY: 250, sunR: 90,
    mountains: [['#5fae7a', '#3e8a5b'], ['#3b8a55', '#2a6a41'], ['#226b3c', '#17502c']],
    water: ['#3fd0d4', '#14a0a8', '#0b6b78'],
    trees: 'jungle', treeColor: '#14512c', waterfall: true,
    floor: ['#b9e48a', '#a6d877'], line: 'rgba(255,255,255,0.5)', rim: '#6b4428', rimTop: '#8a5a36',
    bulb: '#fff27a', ball: '#ff4f9a', clouds: 'rgba(255,255,255,0.85)',
  },
  snow: {
    name: 'Snowy peaks',
    sky: ['#0b1b3f', '#1d3b78', '#4f7cc0', '#b8d3ef'],
    sun: '#f4f8ff', sunX: 300, sunY: 260, sunR: 60, stars: true, aurora: true,
    mountains: [['#f4f8ff', '#9db4d6'], ['#e3ecf8', '#7f98c0'], ['#cfdcef', '#5f7aa6']],
    water: ['#bfe3f7', '#7fb3dd', '#45729f'],
    trees: 'pine', treeColor: '#1d3a4f',
    floor: ['#eef7ff', '#dbeefc'], line: 'rgba(80,140,200,0.35)', rim: '#2b4366', rimTop: '#3b5a85',
    bulb: '#9ef6ff', ball: '#ff6b3d',
  },
};

function hexRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function shade(h, k) {
  const [r, g, b] = hexRgb(h);
  const m = k < 0 ? 0 : 255, a = Math.abs(k);
  return `rgb(${Math.round(r + (m - r) * a)},${Math.round(g + (m - g) * a)},${Math.round(b + (m - b) * a)})`;
}
function rgba(h, a) {
  const [r, g, b] = hexRgb(h);
  return `rgba(${r},${g},${b},${a})`;
}

function makeCanvas(q) {
  const c = document.createElement('canvas');
  c.width = Math.round(W * q);
  c.height = Math.round(H * q);
  const g = c.getContext('2d');
  g.setTransform(q, 0, 0, q, 0, 0);
  return [c, g];
}

function ridge(rand, base, amp) {
  const p = [rand() * 6, rand() * 6, rand() * 6];
  const pts = [];
  for (let i = 0; i <= 64; i++) {
    const x = i / 64 * (W + 80) - 40, u = x / W;
    const n = 0.5 * Math.sin(u * 5 + p[0]) + 0.3 * Math.sin(u * 11 + p[1]) + 0.2 * Math.abs(Math.sin(u * 23 + p[2]));
    pts.push([x, base - amp * (0.55 + 0.45 * n)]);
  }
  return pts;
}

// ---------- static backdrop ----------
function buildBackdrop(th, q) {
  const [c, g] = makeCanvas(q);
  const rand = mulberry32(7);

  const sky = g.createLinearGradient(0, 0, 0, HORIZON);
  th.sky.forEach((col, i) => sky.addColorStop(i / (th.sky.length - 1), col));
  g.fillStyle = sky;
  g.fillRect(0, 0, W, HORIZON + 2);

  if (th.stars) {
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(255,255,255,${0.3 + rand() * 0.7})`;
      const r = rand() * 2.2 + 0.4;
      g.beginPath();
      g.arc(rand() * W, rand() * HORIZON * 0.7, r, 0, Math.PI * 2);
      g.fill();
    }
  }

  // sun / moon
  const glow = g.createRadialGradient(th.sunX, th.sunY, th.sunR * 0.5, th.sunX, th.sunY, th.sunR * 3.2);
  glow.addColorStop(0, rgba(th.sun, 0.55));
  glow.addColorStop(1, rgba(th.sun, 0));
  g.fillStyle = glow;
  g.fillRect(0, 0, W, HORIZON);
  if (th.synthSun) {
    const sg = g.createLinearGradient(0, th.sunY - th.sunR, 0, th.sunY + th.sunR);
    sg.addColorStop(0, '#ffe66b');
    sg.addColorStop(0.55, '#ff6aa8');
    sg.addColorStop(1, '#c03cff');
    g.save();
    g.beginPath();
    g.arc(th.sunX, th.sunY, th.sunR, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = sg;
    g.fillRect(th.sunX - th.sunR, th.sunY - th.sunR, th.sunR * 2, th.sunR * 2);
    g.fillStyle = th.sky[1];
    for (let k = 0; k < 7; k++) {
      const yy = th.sunY + 10 + k * 22;
      g.fillRect(th.sunX - th.sunR, yy, th.sunR * 2, 4 + k * 2);
    }
    g.restore();
  } else {
    g.fillStyle = th.sun;
    g.beginPath();
    g.arc(th.sunX, th.sunY, th.sunR, 0, Math.PI * 2);
    g.fill();
  }

  // mountains, far to near
  th.mountains.forEach(([top, bot], k) => {
    const base = HORIZON + 4;
    const amp = [330, 230, 140][k];
    const pts = ridge(rand, base - [70, 20, 0][k], amp);
    const mg = g.createLinearGradient(0, base - amp * 1.3, 0, base);
    mg.addColorStop(0, top);
    mg.addColorStop(1, bot);
    g.fillStyle = mg;
    g.beginPath();
    g.moveTo(-40, base);
    pts.forEach(([x, y]) => g.lineTo(x, y));
    g.lineTo(W + 40, base);
    g.closePath();
    g.fill();
    if (k === 0 && th.aurora === undefined && !th.neon) {
      // soft haze in front of the far range
      const hz = g.createLinearGradient(0, base - 160, 0, base);
      hz.addColorStop(0, 'rgba(255,255,255,0)');
      hz.addColorStop(1, 'rgba(255,255,255,0.12)');
      g.fillStyle = hz;
      g.fillRect(0, base - 160, W, 160);
    }
  });

  if (th.waterfall) {
    const wf = g.createLinearGradient(0, 430, 0, HORIZON);
    wf.addColorStop(0, '#dff9ff');
    wf.addColorStop(1, '#8fe6f0');
    g.fillStyle = wf;
    g.beginPath();
    g.moveTo(96, 440);
    g.lineTo(150, 440);
    g.lineTo(176, HORIZON);
    g.lineTo(70, HORIZON);
    g.closePath();
    g.fill();
  }

  // trees on the near bank
  if (th.trees) {
    g.fillStyle = th.treeColor;
    g.strokeStyle = th.treeColor;
    for (let i = 0; i < 16; i++) {
      const x = (i + rand() * 0.6) * (W / 15) - 30;
      if (x > 330 && x < 750) continue; // keep the middle open
      const s = 0.7 + rand() * 0.6;
      drawTree(g, th.trees, x, HORIZON + 8, s, rand);
    }
  }

  // water
  const wg = g.createLinearGradient(0, HORIZON, 0, H);
  th.water.forEach((col, i) => wg.addColorStop(i / (th.water.length - 1), col));
  g.fillStyle = wg;
  g.fillRect(0, HORIZON, W, H - HORIZON);
  if (th.grid) {
    g.strokeStyle = rgba(th.grid, 0.35);
    g.lineWidth = 2;
    for (let k = -14; k <= 14; k++) {
      g.beginPath();
      g.moveTo(540 + k * 18, HORIZON);
      g.lineTo(540 + k * 160, H);
      g.stroke();
    }
  }
  // shoreline
  g.fillStyle = 'rgba(255,255,255,0.18)';
  g.fillRect(0, HORIZON, W, 3);
  return c;
}

function drawTree(g, kind, x, y, s, rand) {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  if (kind === 'palm') {
    g.lineWidth = 12;
    g.lineCap = 'round';
    const lean = (rand() - 0.5) * 60;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(lean * 0.3, -110, lean, -210);
    g.stroke();
    g.translate(lean, -210);
    for (let k = 0; k < 7; k++) {
      const a = -Math.PI / 2 + (k - 3) * 0.5;
      g.save();
      g.rotate(a);
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(60, -24, 118, 18);
      g.quadraticCurveTo(60, 4, 0, 0);
      g.fill();
      g.restore();
    }
  } else if (kind === 'jungle') {
    g.fillRect(-7, -120, 14, 120);
    for (const [dx, dy, r] of [[0, -150, 62], [-44, -118, 46], [44, -116, 48], [0, -100, 50]]) {
      g.beginPath();
      g.arc(dx, dy, r, 0, Math.PI * 2);
      g.fill();
    }
  } else if (kind === 'pine') {
    for (let k = 0; k < 4; k++) {
      const w = 70 - k * 14, top = -60 - k * 48;
      g.beginPath();
      g.moveTo(-w, top + 70);
      g.lineTo(0, top - 20);
      g.lineTo(w, top + 70);
      g.closePath();
      g.fill();
    }
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.beginPath();
    g.moveTo(-16, -200);
    g.lineTo(0, -232);
    g.lineTo(16, -200);
    g.closePath();
    g.fill();
  }
  g.restore();
}

// ---------- static arena ----------
function buildArena(th, q) {
  const [c, g] = makeCanvas(q);
  // shadow on the water
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath();
  g.ellipse(CX + 14, CY + 40, 470, 470, 0, 0, Math.PI * 2);
  g.fill();

  // stadium ring
  const rg = g.createRadialGradient(CX, CY - 60, 200, CX, CY, 470);
  rg.addColorStop(0, th.rimTop);
  rg.addColorStop(1, th.rim);
  g.fillStyle = rg;
  g.beginPath();
  g.arc(CX, CY, 448, 0, Math.PI * 2);
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(255,255,255,0.18)';
  g.stroke();

  // a dock under each hippo
  HIPPOS.forEach((hp, i) => {
    const a = (i * 60 - 90) * Math.PI / 180;
    const x = CX + Math.cos(a) * BASE_R, y = CY + Math.sin(a) * BASE_R;
    g.fillStyle = shade(hp.color, -0.45);
    g.beginPath();
    g.arc(x, y, 132, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 8;
    g.strokeStyle = rgba(hp.color, 0.9);
    g.stroke();
  });

  // floor wedges
  g.save();
  g.beginPath();
  g.arc(CX, CY, ARENA_R, 0, Math.PI * 2);
  g.clip();
  for (let k = 0; k < 24; k++) {
    g.fillStyle = th.floor[k % 2];
    g.beginPath();
    g.moveTo(CX, CY);
    g.arc(CX, CY, ARENA_R + 2, k * Math.PI / 12, (k + 1) * Math.PI / 12);
    g.closePath();
    g.fill();
  }
  g.strokeStyle = th.line;
  g.lineWidth = th.neon ? 4 : 6;
  if (th.neon) { g.shadowColor = th.bulb; g.shadowBlur = 18; }
  for (const r of [110, 230, 330]) {
    g.beginPath();
    g.arc(CX, CY, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.shadowBlur = 0;
  // centre mark
  g.fillStyle = th.line;
  star(g, CX, CY, 60, 26, 5);
  g.fill();
  // depth: darker towards the wall
  const sh = g.createRadialGradient(CX, CY, ARENA_R * 0.6, CX, CY, ARENA_R);
  sh.addColorStop(0, 'rgba(0,0,0,0)');
  sh.addColorStop(1, 'rgba(0,0,0,0.28)');
  g.fillStyle = sh;
  g.fillRect(CX - ARENA_R, CY - ARENA_R, ARENA_R * 2, ARENA_R * 2);
  g.restore();
  g.lineWidth = 10;
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.beginPath();
  g.arc(CX, CY, ARENA_R + 3, 0, Math.PI * 2);
  g.stroke();
  return c;
}

function star(g, x, y, ro, ri, n) {
  g.beginPath();
  for (let k = 0; k < n * 2; k++) {
    const r = k % 2 ? ri : ro;
    const a = -Math.PI / 2 + k * Math.PI / n;
    g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  g.closePath();
}

// ---------- hippo ----------
// Drawn in local space: origin at the body centre, +x pointing to the arena centre.
// look: unit vector (local) the eyes point along.
function drawHippo(g, h, look) {
  const col = h.color, dark = shade(col, -0.3), deep = shade(col, -0.5), light = shade(col, 0.35);
  const e = h.ext, jaw = h.jaw;
  const hx = 40 + 170 * e;
  const sq = h.squash;
  g.save();
  g.scale(0.94 * (1 + sq * 0.08), 0.94 * (1 - sq * 0.06));

  // legs and tail
  g.fillStyle = dark;
  for (const [x, y] of [[-78, -80], [-78, 80], [18, -84], [18, 84]]) {
    g.beginPath();
    g.ellipse(x, y, 26, 20, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.beginPath();
  g.ellipse(-130, 0, 16, 8, 0, 0, Math.PI * 2);
  g.fill();

  // body
  const bg = g.createRadialGradient(-50, -36, 10, -20, 0, 125);
  bg.addColorStop(0, light);
  bg.addColorStop(0.55, col);
  bg.addColorStop(1, dark);
  g.fillStyle = bg;
  g.beginPath();
  g.ellipse(-20, 0, 110, 94, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.18)';
  for (const [x, y, r] of [[-70, -30, 10], [-50, 40, 7], [-92, 18, 6]]) {
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }

  // neck (concertina)
  if (hx > 30) {
    g.fillStyle = col;
    roundRect(g, 10, -42, hx - 10, 84, 26);
    g.fill();
    g.strokeStyle = dark;
    g.lineWidth = 5;
    for (let x = 34; x < hx - 20; x += 24) {
      g.beginPath();
      g.moveTo(x, -38);
      g.quadraticCurveTo(x + 8, 0, x, 38);
      g.stroke();
    }
  }

  // mouth interior
  const px = hx + 10;
  if (jaw > 0.03) {
    g.fillStyle = '#5b0f2a';
    g.beginPath();
    g.moveTo(px - 10, 0);
    g.arc(px - 10, 0, 92, -jaw * 0.95, jaw * 0.95);
    g.closePath();
    g.fill();
    g.fillStyle = '#ff7a9c';
    g.beginPath();
    g.ellipse(px + 30, 0, 34, 18 + jaw * 14, 0, 0, Math.PI * 2);
    g.fill();
  }

  // jaws
  for (const s of [-1, 1]) {
    g.save();
    g.translate(px, 0);
    g.rotate(s * jaw);
    const jg = g.createLinearGradient(0, 0, 0, s * 60);
    jg.addColorStop(0, light);
    jg.addColorStop(1, col);
    g.fillStyle = jg;
    g.beginPath();
    g.moveTo(-20, 0);
    g.lineTo(80, 0);
    g.bezierCurveTo(90, s * 42, 64, s * 64, 30, s * 62);
    g.bezierCurveTo(4, s * 60, -20, s * 52, -20, s * 30);
    g.closePath();
    g.fill();
    // nostril
    g.fillStyle = deep;
    g.beginPath();
    g.ellipse(58, s * 24, 8, 5.5, s * 0.4, 0, Math.PI * 2);
    g.fill();
    if (jaw > 0.1) {
      g.fillStyle = '#fffaf0';
      for (const tx of [48, 70]) {
        g.beginPath();
        g.moveTo(tx - 7, 0);
        g.lineTo(tx + 7, 0);
        g.lineTo(tx, -s * 14);
        g.closePath();
        g.fill();
      }
    }
    g.restore();
  }
  if (jaw <= 0.1) {
    g.strokeStyle = deep;
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(px + 10, 0);
    g.lineTo(px + 82, 0);
    g.stroke();
  }
  // blush
  g.fillStyle = 'rgba(255,120,150,0.35)';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(px + 18 * Math.cos(jaw), s * (46 + 20 * jaw), 14, 9, 0, 0, Math.PI * 2);
    g.fill();
  }

  // cranium
  const cx = hx - 20;
  g.fillStyle = dark;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(cx - 40, s * 46, 16, 13, s * 0.5, 0, Math.PI * 2);
    g.fill();
  }
  const cg = g.createRadialGradient(cx - 14, -18, 6, cx, 0, 64);
  cg.addColorStop(0, light);
  cg.addColorStop(1, col);
  g.fillStyle = cg;
  g.beginPath();
  g.arc(cx, 0, 58, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ff9db5';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.ellipse(cx - 40, s * 46, 8, 6, s * 0.5, 0, Math.PI * 2);
    g.fill();
  }

  if (h.acc !== 'shades') drawHeadwear(g, h.acc, cx);

  // eyes
  const ex = hx - 8;
  for (const s of [-1, 1]) {
    g.fillStyle = dark;
    g.beginPath();
    g.arc(ex, s * 30, 20, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(ex, s * 30, 15, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1a1026';
    g.beginPath();
    g.arc(ex + look.x * 6, s * 30 + look.y * 6, 7.5, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(ex + look.x * 6 - 2.5, s * 30 + look.y * 6 - 2.5, 2.5, 0, Math.PI * 2);
    g.fill();
    if (h.state === 'snap' || sq > 0.5) {
      // happy squint
      g.fillStyle = col;
      g.beginPath();
      g.arc(ex, s * 30, 16, Math.PI * 0.5 + 0.15, Math.PI * 1.5 - 0.15);
      g.fill();
    }
  }
  if (h.acc === 'shades') drawHeadwear(g, 'shades', cx);
  g.restore();
}

function drawHeadwear(g, acc, cx) {
  const bx = cx - 26;
  if (acc === 'bow') {
    g.fillStyle = '#ffd23f';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(bx, 0);
      g.lineTo(bx - 22, s * 36);
      g.quadraticCurveTo(bx, s * 46, bx + 20, s * 36);
      g.closePath();
      g.fill();
    }
    g.fillStyle = '#e0a800';
    g.beginPath();
    g.arc(bx, 0, 11, 0, Math.PI * 2);
    g.fill();
  } else if (acc === 'headband') {
    g.fillStyle = '#fff';
    g.fillRect(bx - 4, -56, 22, 112);
    g.fillStyle = '#e63946';
    g.fillRect(bx + 3, -56, 8, 112);
    g.fillStyle = '#fff';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(bx, s * 54);
      g.lineTo(bx - 40, s * 70);
      g.lineTo(bx - 30, s * 52);
      g.closePath();
      g.fill();
    }
  } else if (acc === 'cap') {
    g.fillStyle = '#1d4ed8';
    g.beginPath();
    g.ellipse(bx - 34, 0, 30, 40, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2f6bff';
    g.beginPath();
    g.arc(bx, 0, 46, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#1d4ed8';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(bx - 46, 0);
    g.lineTo(bx + 46, 0);
    g.moveTo(bx, -46);
    g.lineTo(bx, 46);
    g.stroke();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(bx, 0, 7, 0, Math.PI * 2);
    g.fill();
  } else if (acc === 'crown') {
    g.fillStyle = '#ffd23f';
    star(g, bx, 0, 42, 26, 5);
    g.fill();
    g.strokeStyle = '#c98f00';
    g.lineWidth = 4;
    g.stroke();
    g.fillStyle = '#e63946';
    g.beginPath();
    g.arc(bx, 0, 9, 0, Math.PI * 2);
    g.fill();
  } else if (acc === 'tophat') {
    g.fillStyle = '#16121f';
    g.beginPath();
    g.arc(bx, 0, 50, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#d8b24a';
    g.beginPath();
    g.arc(bx, 0, 36, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#2a2236';
    g.beginPath();
    g.arc(bx, 0, 31, 0, Math.PI * 2);
    g.fill();
  } else if (acc === 'shades') {
    const ex = cx + 12;
    g.fillStyle = '#0d0b14';
    for (const s of [-1, 1]) {
      roundRect(g, ex - 18, s * 30 - 18, 36, 36, 10);
      g.fill();
    }
    g.strokeStyle = '#0d0b14';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(ex, -12);
    g.lineTo(ex, 12);
    g.moveTo(ex - 14, -46);
    g.lineTo(ex - 50, -54);
    g.moveTo(ex - 14, 46);
    g.lineTo(ex - 50, 54);
    g.stroke();
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    g.lineWidth = 4;
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(ex - 8, s * 30 - 10);
      g.lineTo(ex + 6, s * 30 - 2);
      g.stroke();
    }
  }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
