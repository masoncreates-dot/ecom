'use strict';
// Draws a frame: backdrop, arena, hippos, ball, effects and the on-video text.

class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.q = 0;
    this.themeKey = '';
  }

  setup(q, themeKey) {
    if (q !== this.q) {
      this.q = q;
      this.canvas.width = Math.round(W * q);
      this.canvas.height = Math.round(H * q);
      this.themeKey = '';
    }
    if (themeKey !== this.themeKey) {
      this.themeKey = themeKey;
      this.th = THEMES[themeKey];
      this.bg = buildBackdrop(this.th, q);
      this.arena = buildArena(this.th, q);
      const r = mulberry32(3);
      this.clouds = Array.from({ length: 6 }, () => ({ x: r() * W, y: 80 + r() * 380, s: 0.6 + r() * 0.8, v: 6 + r() * 12 }));
    }
  }

  reset(cfg) {
    this.cfg = cfg;
    this.parts = [];
    this.pops = [];
    this.rings = [];
    this.ghosts = [];
    this.shake = 0;
    this.flash = 0;
    this.flashCol = '#fff';
    this.punch = 0;
    this.rimCol = null;
    this.rimT = 0;
    this.level = 0;
    this.banner = null;
  }

  // Visual reaction to simulation events.
  handle(ev, m) {
    const h = ev.h !== undefined ? m.hippos[ev.h] : null;
    if (ev.type === 'eat') {
      this.shake = 1;
      this.flash = 0.75;
      this.flashCol = '#ffffff';
      this.punch = 1;
      this.rimCol = h.color;
      this.rimT = 1.2;
      this.burst(ev.x, ev.y, h.color, 70, 900);
      this.burst(ev.x, ev.y, '#ffffff', 25, 600);
      this.rings.push({ x: ev.x, y: ev.y, r: 40, a: 1, col: h.color, w: 26 });
      this.rings.push({ x: CX, y: CY, r: 60, a: 0.8, col: '#ffffff', w: 14, v: 1600 });
      this.ghosts.push({ x: ev.bx, y: ev.by, tx: ev.x, ty: ev.y, t: 0 });
      const words = ['CHOMP!', 'GULP!', 'NOM!', 'YOINK!', 'MUNCH!'];
      this.pops.push({ x: ev.x, y: ev.y - 40, text: words[(ev.score + ev.h) % words.length], col: h.color, t: 0, big: true });
      this.pops.push({ x: ev.x, y: ev.y + 60, text: `${h.name} +1`, col: '#ffffff', t: -0.08, big: false });
    } else if (ev.type === 'win') {
      this.shake = 1.4;
      this.flash = 1;
      this.flashCol = h.color;
      this.rimCol = h.color;
      this.rimT = 99;
    } else if (ev.type === 'matchpoint') {
      this.banner = { text: `MATCH POINT: ${h.name.toUpperCase()}!`, col: h.color, t: -0.35 };
    } else if (ev.type === 'bounce') {
      this.rings.push({ x: ev.x, y: ev.y, r: 10, a: 0.6, col: '#ffffff', w: 6, v: 300 });
    } else if (ev.type === 'close') {
      this.pops.push({ x: ev.x, y: ev.y - 30, text: 'SO CLOSE!', col: h.color, t: 0, big: false });
    } else if (ev.type === 'go') {
      this.punch = 0.6;
      this.rings.push({ x: CX, y: CY, r: 40, a: 1, col: '#ffffff', w: 20, v: 1400 });
    } else if (ev.type === 'count') {
      this.punch = 0.3;
    }
  }

  burst(x, y, col, n, sp) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = sp * (0.25 + Math.random() * 0.75);
      this.parts.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, col,
        life: 0.6 + Math.random() * 0.6, t: 0, s: 6 + Math.random() * 10,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 12, conf: Math.random() < 0.6,
      });
    }
  }

  confetti(dt, m) {
    if (m.phase !== 'win' && m.phase !== 'done') return;
    const cols = [m.hippos[m.winner].color, '#ffd23f', '#ffffff', '#ff4f9a', '#3de0ff'];
    for (let i = 0; i < 4; i++) {
      this.parts.push({
        x: Math.random() * W, y: -20, vx: (Math.random() - 0.5) * 120, vy: 300 + Math.random() * 300,
        col: cols[(Math.random() * cols.length) | 0], life: 6, t: 0, s: 10 + Math.random() * 10,
        rot: Math.random() * 6, vr: (Math.random() - 0.5) * 10, conf: true, fall: true,
      });
    }
  }

  draw(m, level, dt, wall) {
    const g = this.g, th = this.th, q = this.q;
    this.level += (level - this.level) * 0.5;
    const lv = this.level;
    this.shake = Math.max(0, this.shake - dt * 2.2);
    this.flash = Math.max(0, this.flash - dt * 2.5);
    this.punch = Math.max(0, this.punch - dt * 3);
    this.rimT -= dt;
    this.dt = dt;
    this.confetti(dt, m);

    g.setTransform(q, 0, 0, q, 0, 0);
    g.drawImage(this.bg, 0, 0, W, H);
    this.drawSkyLife(g, wall, lv);

    // camera: shake + punch zoom + a little bounce on the beat
    const sh = this.shake * this.shake * 28;
    const zoom = 1 + this.punch * 0.05 + lv * 0.012;
    g.save();
    g.translate(CX + (Math.random() - 0.5) * sh, CY + (Math.random() - 0.5) * sh);
    g.scale(zoom, zoom);
    g.translate(-CX, -CY);

    this.drawRipples(g, wall, lv);
    g.drawImage(this.arena, 0, 0, W, H);
    this.drawBulbs(g, wall, lv);

    // balls under the hippos' heads
    if (m.phase === 'play') {
      g.font = `64px ${DISPLAY}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillStyle = rgba(th.neon ? '#00f0ff' : '#1a0b2e', 0.16);
      g.fillText(`FIRST TO ${m.target}`, CX, CY + 150);
    }
    for (const b of m.balls) this.drawBall(g, b, wall);
    this.drawGhosts(g, dt);

    const ball = m.balls.find(b => b.drop <= 0);
    m.hippos.forEach(h => this.drawHippoAt(g, h, m, ball, wall));
    this.drawFx(g, dt);
    g.restore();

    this.drawHud(g, m, lv, wall);
    if (this.flash > 0) {
      g.globalAlpha = this.flash * 0.7;
      g.fillStyle = this.flashCol;
      g.fillRect(0, 0, W, H);
      g.globalAlpha = 1;
    }
  }

  drawSkyLife(g, wall, lv) {
    const th = this.th;
    if (th.clouds) {
      g.fillStyle = th.clouds;
      for (const c of this.clouds) {
        const x = ((c.x + wall * c.v) % (W + 400)) - 200;
        for (const [dx, dy, r] of [[0, 0, 46], [48, -14, 54], [100, 4, 40], [50, 18, 44]]) {
          g.beginPath();
          g.arc(x + dx * c.s, c.y + dy * c.s, r * c.s, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    if (th.aurora) {
      for (let k = 0; k < 3; k++) {
        g.strokeStyle = ['rgba(80,255,170,0.22)', 'rgba(120,200,255,0.18)', 'rgba(200,120,255,0.14)'][k];
        g.lineWidth = 60 - k * 14;
        g.beginPath();
        for (let x = -20; x <= W + 20; x += 30) {
          const y = 160 + k * 60 + Math.sin(x * 0.006 + wall * 0.5 + k) * 50 + Math.sin(x * 0.017 - wall * 0.8) * 16;
          x === -20 ? g.moveTo(x, y) : g.lineTo(x, y);
        }
        g.stroke();
      }
    }
    if (th.stars) {
      for (let i = 0; i < 18; i++) {
        const a = 0.5 + 0.5 * Math.sin(wall * 3 + i * 7.1);
        g.fillStyle = `rgba(255,255,255,${a * 0.9})`;
        g.beginPath();
        g.arc((i * 211) % W, (i * 97) % 420 + 20, 2.6, 0, Math.PI * 2);
        g.fill();
      }
    }
    if (th.waterfall) {
      g.strokeStyle = 'rgba(255,255,255,0.7)';
      g.lineWidth = 4;
      for (let k = 0; k < 7; k++) {
        const y = 440 + ((wall * 260 + k * 47) % 280);
        const x = 100 + k * 9;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + 2, y + 30);
        g.stroke();
      }
      g.fillStyle = 'rgba(255,255,255,0.5)';
      for (let k = 0; k < 6; k++) {
        g.beginPath();
        g.arc(80 + k * 18, HORIZON + 4 + Math.sin(wall * 6 + k) * 4, 14, 0, Math.PI * 2);
        g.fill();
      }
    }
    // shimmer on the water, with the sun's reflection
    g.fillStyle = 'rgba(255,255,255,0.25)';
    for (let i = 0; i < 26; i++) {
      const y = HORIZON + 20 + ((i * 53) % (H - HORIZON - 30));
      const x = (i * 337 + wall * 30 * (i % 2 ? 1 : -1)) % (W + 100) - 50;
      const w = 30 + (i % 5) * 14;
      g.fillRect(x, y, w, 3);
    }
    g.fillStyle = rgba(th.sun, 0.35 + lv * 0.3);
    for (let k = 0; k < 9; k++) {
      const y = HORIZON + 10 + k * 14;
      const w = 160 - k * 10 + Math.sin(wall * 4 + k) * 20;
      g.fillRect(th.sunX - w / 2, y, w, 5);
    }
  }

  drawRipples(g, wall, lv) {
    g.lineWidth = 5;
    for (let k = 0; k < 3; k++) {
      const p = (wall * 0.5 + k / 3) % 1;
      g.strokeStyle = `rgba(255,255,255,${(1 - p) * 0.35})`;
      g.beginPath();
      g.arc(CX, CY + 20, 470 + p * 200 + lv * 20, 0, Math.PI * 2);
      g.stroke();
    }
  }

  drawBulbs(g, wall, lv) {
    const th = this.th, n = 40;
    const hot = this.rimT > 0 ? this.rimCol : null;
    for (let k = 0; k < n; k++) {
      const a = k / n * Math.PI * 2;
      const x = CX + Math.cos(a) * 414, y = CY + Math.sin(a) * 414;
      const chase = 0.5 + 0.5 * Math.sin(wall * 8 - k * 0.9);
      const on = Math.min(1, 0.25 + lv * 1.1 + chase * 0.35 + (hot ? 0.4 : 0));
      const col = hot && k % 2 === 0 ? hot : th.bulb;
      g.fillStyle = rgba(col, on * 0.35);
      g.beginPath();
      g.arc(x, y, 18, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = rgba(col, 0.4 + on * 0.6);
      g.beginPath();
      g.arc(x, y, 7, 0, Math.PI * 2);
      g.fill();
    }
  }

  drawBall(g, b, wall) {
    const th = this.th;
    const k = b.drop > 0 ? b.drop / 0.45 : 0;
    const s = 1 + k * 2.6;
    // shadow stays on the floor
    g.fillStyle = `rgba(0,0,0,${0.3 * (1 - k * 0.6)})`;
    g.beginPath();
    g.ellipse(b.x + 10 + k * 40, b.y + 14 + k * 60, BALL_R * (1 - k * 0.3), BALL_R * 0.7 * (1 - k * 0.3), 0, 0, Math.PI * 2);
    g.fill();
    // trail
    const tr = b.trail;
    for (let i = 2; i < tr.length; i += 2) {
      const a = i / tr.length;
      g.strokeStyle = rgba(th.ball, a * 0.5);
      g.lineWidth = BALL_R * 1.6 * a;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(tr[i - 2], tr[i - 1]);
      g.lineTo(tr[i], tr[i + 1]);
      g.stroke();
    }
    const r = BALL_R * s;
    const glow = g.createRadialGradient(b.x, b.y, r * 0.5, b.x, b.y, r * 2.4);
    glow.addColorStop(0, rgba(th.ball, 0.55));
    glow.addColorStop(1, rgba(th.ball, 0));
    g.fillStyle = glow;
    g.beginPath();
    g.arc(b.x, b.y, r * 2.4, 0, Math.PI * 2);
    g.fill();
    const bg = g.createRadialGradient(b.x - r * 0.35, b.y - r * 0.35, r * 0.1, b.x, b.y, r);
    bg.addColorStop(0, '#ffffff');
    bg.addColorStop(0.45, th.ball);
    bg.addColorStop(1, shade(th.ball, -0.35));
    g.fillStyle = bg;
    g.beginPath();
    g.arc(b.x, b.y, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.8)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(b.x, b.y, r * 0.62, wall * 6, wall * 6 + 1.4);
    g.stroke();
  }

  drawGhosts(g, dt) {
    for (const o of this.ghosts) {
      o.t += dt;
      const p = Math.min(1, o.t / 0.14);
      const x = o.x + (o.tx - o.x) * p, y = o.y + (o.ty - o.y) * p;
      g.fillStyle = rgba(this.th.ball, 1 - p);
      g.beginPath();
      g.arc(x, y, BALL_R * (1 - p * 0.8), 0, Math.PI * 2);
      g.fill();
    }
    this.ghosts = this.ghosts.filter(o => o.t < 0.14);
  }

  hippoPop(m, h) {
    // during the intro each hippo pops in on its own beat
    if (m.phase !== 'intro') return 1;
    const t = m.t - (h.i + 1) * m.spb;
    if (t < 0) return 0;
    const p = Math.min(1, t / 0.35);
    return 1 + Math.sin(p * Math.PI) * 0.25 * (1 - p) + (p < 1 ? (p - 1) * 0.9 : 0);
  }

  drawHippoAt(g, h, m, ball, wall) {
    const pop = this.hippoPop(m, h);
    if (pop <= 0.02) return;
    const rot = Math.atan2(h.uy, h.ux);
    let look = { x: 1, y: 0 };
    if (ball) {
      const mo = m.mouth(h, 0);
      const dx = ball.x - mo.x, dy = ball.y - mo.y, d = Math.hypot(dx, dy) || 1;
      const c = Math.cos(-rot), s = Math.sin(-rot);
      look = { x: (dx * c - dy * s) / d, y: (dx * s + dy * c) / d };
    } else {
      look = { x: Math.cos(wall * 2 + h.i), y: Math.sin(wall * 2 + h.i) * 0.8 };
    }
    g.save();
    g.translate(h.bx, h.by);
    g.scale(pop, pop);
    g.rotate(rot);
    drawHippo(g, h, look);
    g.restore();

    // label on the body, always upright
    const lx = Math.min(990, Math.max(90, h.bx - h.ux * 92)), ly = h.by - h.uy * 92;
    g.save();
    g.translate(lx, ly);
    g.scale(pop, pop);
    const lead = m.leader() === h.i;
    g.fillStyle = '#ffffff';
    g.strokeStyle = shade(h.color, -0.55);
    g.lineWidth = 6;
    g.beginPath();
    g.arc(-0, -26, 24, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.fillStyle = shade(h.color, -0.55);
    g.font = `40px ${DISPLAY}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(h.i + 1), 0, -23);
    g.font = `34px ${DISPLAY}`;
    g.lineWidth = 8;
    g.lineJoin = 'round';
    g.strokeStyle = 'rgba(20,8,30,0.85)';
    g.strokeText(h.name, 0, 22);
    g.fillStyle = '#fff';
    g.fillText(h.name, 0, 22);
    if (lead && m.phase === 'play') {
      g.font = `30px ${DISPLAY}`;
      g.fillText('👑', -48, -28);
    }
    g.restore();
  }

  drawFx(g, dt) {
    for (const r of this.rings) {
      r.r += (r.v || 700) * dt;
      r.a -= dt * 1.6;
      if (r.a <= 0) continue;
      g.strokeStyle = rgba(r.col, r.a);
      g.lineWidth = r.w * r.a;
      g.beginPath();
      g.arc(r.x, r.y, r.r, 0, Math.PI * 2);
      g.stroke();
    }
    this.rings = this.rings.filter(r => r.a > 0);
    for (const p of this.parts) {
      p.t += dt;
      if (p.fall) {
        p.vx += Math.sin(p.t * 3 + p.rot) * 30 * dt;
      } else {
        p.vx *= 1 - dt * 2.5;
        p.vy *= 1 - dt * 2.5;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      const a = Math.max(0, 1 - p.t / p.life);
      g.globalAlpha = p.fall ? 1 : a;
      g.fillStyle = p.col;
      if (p.conf) {
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rot);
        g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2 * (0.4 + Math.abs(Math.sin(p.t * 8))));
        g.restore();
      } else {
        g.beginPath();
        g.arc(p.x, p.y, p.s * 0.5 * a, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.globalAlpha = 1;
    this.parts = this.parts.filter(p => p.t < p.life && p.y < H + 40);
    for (const p of this.pops) {
      p.t += dt;
      if (p.t < 0) continue;
      const a = Math.max(0, 1 - p.t / 1.0);
      const s = p.t < 0.12 ? 0.4 + p.t / 0.12 * 0.9 : 1.3 - Math.min(0.3, (p.t - 0.12));
      g.save();
      g.translate(p.x, p.y - p.t * 90);
      g.scale(s, s);
      g.rotate(-0.08);
      g.globalAlpha = a;
      outlined(g, p.text, 0, 0, p.big ? 96 : 50, p.col, p.big ? 14 : 9);
      g.restore();
    }
    g.globalAlpha = 1;
    this.pops = this.pops.filter(p => p.t < 1);
  }

  drawHud(g, m, lv, wall) {
    const cfg = this.cfg;
    // hook at the top
    const wob = Math.sin(wall * 2.2) * 0.02;
    g.save();
    g.translate(540, 190);
    g.rotate(wob);
    g.scale(1 + lv * 0.05, 1 + lv * 0.05);
    fitText(g, cfg.hook, 0, 0, 104, 1000, '#ffffff', 18);
    g.restore();
    if (cfg.sub) {
      g.save();
      g.translate(540, 300);
      fitText(g, cfg.sub, 0, 0, 52, 960, '#ffd23f', 11);
      g.restore();
    }

    this.drawBoard(g, m);

    if (m.phase === 'intro') {
      const t = m.t;
      const a = Math.min(1, t / 0.4);
      g.save();
      g.globalAlpha = a;
      g.translate(CX, CY);
      g.rotate(-0.05);
      const s = 1 + Math.sin(t * 6) * 0.03;
      g.scale(s, s);
      outlined(g, 'PICK YOUR', 0, -50, 92, '#ffffff', 16);
      outlined(g, 'HIPPO!', 0, 50, 130, '#ffd23f', 18);
      g.restore();
    } else if (m.phase === 'countdown') {
      const k = m.countShown;
      const into = (m.t - m.introLen - k * m.spb) / m.spb;
      const s = 1.6 - Math.min(0.6, into * 1.5);
      g.save();
      g.translate(CX, CY);
      g.scale(s, s);
      g.globalAlpha = Math.max(0, 1 - into * 0.6);
      const cols = ['#3de0ff', '#ffd23f', '#ff4f9a'];
      outlined(g, String(3 - k), 0, 0, 260, cols[k] || '#fff', 24);
      g.restore();
    } else if (m.phase === 'play' && m.t - m.introLen - m.countLen < 0.7) {
      const into = m.t - m.introLen - m.countLen;
      g.save();
      g.translate(CX, CY);
      const s = 1 + into * 0.8;
      g.scale(s, s);
      g.globalAlpha = Math.max(0, 1 - into / 0.7);
      outlined(g, 'GO!', 0, 0, 240, '#7cff6b', 24);
      g.restore();
    }

    if (this.banner && m.phase === 'play') {
      const b = this.banner;
      b.t += this.dt || 0;
      if (b.t > 0 && b.t < 1.8) {
        const into = Math.min(1, b.t / 0.18), out = Math.max(0, (b.t - 1.5) / 0.3);
        g.save();
        g.globalAlpha = 1 - out;
        g.fillStyle = 'rgba(14,6,26,0.78)';
        g.fillRect(0, CY - 70, W * into, 140);
        g.fillStyle = b.col;
        g.fillRect(0, CY - 70, W * into, 8);
        g.fillRect(0, CY + 62, W * into, 8);
        g.translate(CX + (1 - into) * -400, CY);
        fitText(g, b.text, 0, 4, 84, 1000, b.col, 14);
        g.restore();
      }
    }
    if (m.phase === 'win' || m.phase === 'done') this.drawWin(g, m, wall);
  }

  drawBoard(g, m) {
    const leader = m.leader();
    m.hippos.forEach((h, i) => {
      const col = i % 3, row = (i / 3) | 0;
      const x = 24 + col * 348, y = 1712 + row * 98, w = 336, hh = 86;
      g.fillStyle = 'rgba(14,6,26,0.72)';
      roundRect(g, x, y, w, hh, 22);
      g.fill();
      if (i === leader) {
        g.strokeStyle = '#ffd23f';
        g.lineWidth = 5;
        g.stroke();
      }
      g.fillStyle = h.color;
      g.beginPath();
      g.arc(x + 43, y + hh / 2, 30, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#fff';
      g.font = `38px ${DISPLAY}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(i + 1), x + 43, y + hh / 2 + 2);
      g.textAlign = 'left';
      g.font = `32px ${DISPLAY}`;
      let name = h.name;
      while (g.measureText(name).width > 160 && name.length > 3) name = name.slice(0, -1);
      g.fillText(name, x + 84, y + 30);
      const n = m.target, pip = Math.min(22, 200 / n);
      for (let k = 0; k < n; k++) {
        g.fillStyle = k < h.score ? h.color : 'rgba(255,255,255,0.18)';
        g.beginPath();
        g.arc(x + 84 + pip / 2 + k * (pip + 8), y + 64, pip / 2, 0, Math.PI * 2);
        g.fill();
      }
      g.textAlign = 'right';
      g.font = `48px ${DISPLAY}`;
      g.fillStyle = h.score ? '#fff' : 'rgba(255,255,255,0.35)';
      g.fillText(String(h.score), x + w - 20, y + hh / 2 + 2);
    });
  }

  drawWin(g, m, wall) {
    const h = m.hippos[m.winner];
    const w = m.t - m.winT;
    if (w < 0.1) return;
    const a = Math.min(1, (w - 0.1) / 0.5);
    g.fillStyle = `rgba(10,4,20,${0.62 * a})`;
    g.fillRect(0, 0, W, 1700);
    // spotlight
    const sp = g.createRadialGradient(540, 1060, 40, 540, 1060, 560);
    sp.addColorStop(0, rgba(h.color, 0.55 * a));
    sp.addColorStop(1, rgba(h.color, 0));
    g.fillStyle = sp;
    g.fillRect(0, 400, W, 1300);
    // rays
    g.save();
    g.translate(540, 1080);
    g.rotate(wall * 0.4);
    g.fillStyle = `rgba(255,255,255,${0.08 * a})`;
    for (let k = 0; k < 12; k++) {
      g.rotate(Math.PI / 6);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(-60, -900);
      g.lineTo(60, -900);
      g.closePath();
      g.fill();
    }
    g.restore();

    // the champion, big and facing up
    const pop = Math.min(1, (w - 0.1) / 0.35);
    const s = 1.75 * (pop < 1 ? easeOut(pop) * 1.08 : 1 + Math.sin(w * 8) * 0.02);
    g.save();
    g.translate(540, 1250);
    g.scale(s, s);
    g.rotate(-Math.PI / 2);
    drawHippo(g, h, { x: 1, y: 0 });
    g.restore();

    const ts = Math.min(1, (w - 0.25) / 0.3);
    if (ts > 0) {
      g.save();
      g.translate(540, 560);
      g.scale(0.6 + easeOut(ts) * 0.4, 0.6 + easeOut(ts) * 0.4);
      g.rotate(-0.04);
      g.font = `150px ${DISPLAY}`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('🏆', 0, -150);
      fitText(g, h.name.toUpperCase(), 0, 0, 170, 1000, h.color, 22);
      outlined(g, 'WINS!', 0, 150, 140, '#ffffff', 20);
      g.restore();
    }
    if (w > 1.6) {
      const b = Math.min(1, (w - 1.6) / 0.3);
      g.save();
      g.globalAlpha = b;
      g.translate(540, 1560);
      fitText(g, this.cfg.outro, 0, 0, 70, 980, '#ffd23f', 14);
      g.restore();
    }
  }
}

function outlined(g, text, x, y, size, fill, stroke) {
  g.font = `${size}px ${DISPLAY}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = stroke;
  g.strokeStyle = '#1a0b2e';
  g.strokeText(text, x, y + stroke * 0.25);
  g.strokeText(text, x, y);
  g.fillStyle = fill;
  g.fillText(text, x, y);
}

function fitText(g, text, x, y, size, maxW, fill, stroke) {
  g.font = `${size}px ${DISPLAY}`;
  const w = g.measureText(text).width;
  const s = w > maxW ? size * maxW / w : size;
  outlined(g, text, x, y, s, fill, stroke * s / size);
}
