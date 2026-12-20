'use strict';
// Match simulation. It runs on a fixed time step with a seeded random generator,
// so the same seed always plays out the same way: preview a match, then record that exact match.

const W = 1080, H = 1920;
const CX = 540, CY = 1060;
const ARENA_R = 380;        // the floor the ball bounces in
const BASE_R = 500;         // where each hippo's body sits
const BALL_R = 30;
const EAT_R = 64;
const DT = 1 / 120;

const HIPPOS = [
  { name: 'Bubbles', color: '#ff5fa2', acc: 'bow' },
  { name: 'Chomp', color: '#8b5cf6', acc: 'shades' },
  { name: 'Mango', color: '#ff9f1c', acc: 'headband' },
  { name: 'Kiwi', color: '#6cc93a', acc: 'cap' },
  { name: 'Splash', color: '#1fb3f0', acc: 'crown' },
  { name: 'Duke', color: '#ef4444', acc: 'tophat' },
];

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const easeOut = p => 1 - Math.pow(1 - p, 3);
const easeInOut = p => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);

class Match {
  constructor(cfg) {
    this.cfg = cfg;
    this.rng = mulberry32(cfg.seed >>> 0);
    this.target = cfg.target;
    this.spb = cfg.spb;
    this.t = 0;          // sim time
    this.realT = 0;      // wall time fed in by advance()
    this.timeScale = 1;
    this.phase = 'intro';
    this.introLen = this.spb * 8;
    this.countLen = this.spb * 4;
    this.events = [];
    this.balls = [];
    this.pending = [];   // queued respawns
    this.lastEat = 0;
    this.winner = -1;
    this.winT = 0;
    this.countShown = -1;
    this.hippos = cfg.names.map((name, i) => {
      const ang = (i * 60 - 90) * Math.PI / 180;   // hippo 1 at the top, clockwise
      const dx = Math.cos(ang), dy = Math.sin(ang);
      return {
        i, name, color: HIPPOS[i].color, acc: HIPPOS[i].acc, ang,
        bx: CX + dx * BASE_R, by: CY + dy * BASE_R, ux: -dx, uy: -dy,
        state: 'idle', st: 0, ext: 0, jaw: 0,
        cd: 0.3 + this.rng() * 0.5, think: 0,
        skill: 0.32 + this.rng() * 0.22,
        score: 0, squash: 0, ate: 0,
      };
    });
  }

  emit(type, data) { this.events.push(Object.assign({ type, t: this.t }, data)); }

  // Mouth centre for a given extension, in world coordinates.
  mouth(h, ext = h.ext) {
    const d = 90 + 170 * ext;
    return { x: h.bx + h.ux * d, y: h.by + h.uy * d };
  }

  advance(realT) {
    let n = 0;
    while (this.realT + DT <= realT && n < 60) {
      this.realT += DT;
      this.step(DT * this.timeScale);
      n++;
    }
    if (n === 60) this.realT = realT; // fell far behind: skip rather than spiral
  }

  step(dt) {
    this.t += dt;
    const t = this.t;
    if (this.phase === 'intro' && t >= this.introLen) this.phase = 'countdown';
    if (this.phase === 'countdown') {
      const k = Math.floor((t - this.introLen) / this.spb);
      if (k !== this.countShown && k < 4) { this.countShown = k; this.emit(k < 3 ? 'count' : 'go', { n: 3 - k }); }
      if (k >= 3) {
        this.phase = 'play';
        this.lastEat = t;
        for (let b = 0; b < this.cfg.balls; b++) this.spawn(b * 0.35);
      }
    }
    for (const h of this.hippos) this.stepHippo(h, dt);
    if (this.phase === 'play') {
      for (let k = this.pending.length - 1; k >= 0; k--) {
        if (t >= this.pending[k]) { this.pending.splice(k, 1); this.launch(); }
      }
      for (const b of this.balls) this.stepBall(b, dt);
      this.balls = this.balls.filter(b => b.alive);
    }
    if (this.phase === 'win') {
      const w = t - this.winT;
      this.timeScale = w < 0.12 ? 0.15 : 1;
      if (w > this.spb * 12) this.phase = 'done';
    }
  }

  spawn(delay) { this.pending.push(this.t + delay); }

  launch() {
    const a = this.rng() * Math.PI * 2;
    const sp = 760 + this.rng() * 120;
    this.balls.push({
      x: CX, y: CY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
      alive: true, drop: 0.45, trail: [],
    });
    this.emit('spawn', {});
  }

  stepBall(b, dt) {
    if (b.drop > 0) { b.drop -= dt; return; }
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.trail.push(b.x, b.y);
    if (b.trail.length > 24) b.trail.splice(0, 2);
    const dx = b.x - CX, dy = b.y - CY, d = Math.hypot(dx, dy);
    if (d > ARENA_R - BALL_R) {
      const nx = dx / d, ny = dy / d;
      const dot = b.vx * nx + b.vy * ny;
      if (dot > 0) {
        b.vx -= 2 * dot * nx;
        b.vy -= 2 * dot * ny;
        const turn = (this.rng() - 0.5) * 0.5;
        const c = Math.cos(turn), s = Math.sin(turn);
        const vx = b.vx * c - b.vy * s, vy = b.vx * s + b.vy * c;
        const sp = Math.min(1150, Math.hypot(vx, vy) * 1.025);
        const k = sp / Math.hypot(vx, vy);
        b.vx = vx * k; b.vy = vy * k;
        this.steer(b, nx, ny);
        this.emit('bounce', { x: CX + nx * ARENA_R, y: CY + ny * ARENA_R });
      }
      b.x = CX + nx * (ARENA_R - BALL_R);
      b.y = CY + ny * (ARENA_R - BALL_R);
    }
    for (const h of this.hippos) {
      if (h.ext < 0.12) continue;
      const m = this.mouth(h);
      const mx = b.x - m.x, my = b.y - m.y, md = Math.hypot(mx, my);
      if (md > EAT_R + BALL_R * 0.5) continue;
      const open = (h.state === 'out' && h.st > 0.04) || (h.state === 'snap' && h.st < 0.05);
      if (open && this.canEat(h)) { this.eat(h, b); return; }
      const nx = mx / (md || 1), ny = my / (md || 1);
      const dot = b.vx * nx + b.vy * ny;
      if (dot < 0) {
        b.vx -= 2 * dot * nx;
        b.vy -= 2 * dot * ny;
        b.x = m.x + nx * (EAT_R + BALL_R * 0.5 + 1);
        b.y = m.y + ny * (EAT_R + BALL_R * 0.5 + 1);
        this.emit(open ? 'close' : 'bonk', { h: h.i, x: b.x, y: b.y });
      }
    }
  }

  // With a chosen winner, once anyone else is stalled the ball drifts towards the winner.
  steer(b, nx, ny) {
    const w = this.cfg.winner;
    if (w < 0 || !this.hippos.some(o => o.i !== w && o.score >= this.target - 1)) return;
    if (this.rng() > 0.45) return;
    const m = this.mouth(this.hippos[w], 0.55);
    const dx = m.x - b.x, dy = m.y - b.y, d = Math.hypot(dx, dy) || 1;
    if (dx * -nx + dy * -ny < 0) return; // only aim back into the arena
    const sp = Math.hypot(b.vx, b.vy);
    const ax = b.vx / sp * 0.4 + dx / d * 0.6, ay = b.vy / sp * 0.4 + dy / d * 0.6;
    const k = sp / (Math.hypot(ax, ay) || 1);
    b.vx = ax * k;
    b.vy = ay * k;
  }

  // With a chosen winner, everyone else stalls one point short ("so close!").
  canEat(h) {
    const w = this.cfg.winner;
    if (w < 0 || h.i === w) return true;
    return h.score < this.target - 1;
  }

  eat(h, b) {
    b.alive = false;
    h.score++;
    h.state = 'snap';
    h.st = 0;
    h.squash = 1;
    h.ate = this.t;
    this.lastEat = this.t;
    const m = this.mouth(h);
    this.emit('eat', { h: h.i, x: m.x, y: m.y, bx: b.x, by: b.y, score: h.score });
    if (h.score >= this.target) {
      this.phase = 'win';
      this.winner = h.i;
      this.winT = this.t;
      this.balls.forEach(o => { o.alive = false; });
      this.pending = [];
      this.emit('win', { h: h.i });
    } else {
      if (h.score === this.target - 1) this.emit('matchpoint', { h: h.i });
      this.spawn(0.8);
    }
  }

  stepHippo(h, dt) {
    h.st += dt;
    h.squash = Math.max(0, h.squash - dt * 3);
    if (h.state === 'idle') {
      h.ext += (0 - h.ext) * Math.min(1, dt * 12);
      h.jaw += (0 - h.jaw) * Math.min(1, dt * 12);
      if (this.phase === 'play') {
        h.cd -= dt;
        h.think -= dt;
        if (h.cd <= 0 && h.think <= 0) {
          h.think = 0.07;
          if (this.decide(h)) { h.state = 'out'; h.st = 0; this.emit('lunge', { h: h.i }); }
        }
      } else if (this.phase === 'win' && h.i === this.winner) {
        // victory chomping
        if (h.st > 0.35) { h.state = 'out'; h.st = 0; }
      }
      return;
    }
    if (h.state === 'out') {
      const p = Math.min(1, h.st / 0.16);
      h.ext = easeOut(p);
      h.jaw = Math.min(1, p * 1.6) * 0.8;
      if (p >= 1) { h.state = 'snap'; h.st = 0; }
    } else if (h.state === 'snap') {
      const p = Math.min(1, h.st / 0.08);
      h.ext = 1;
      h.jaw = 0.8 * (1 - p);
      if (p >= 1) { h.state = 'back'; h.st = 0; this.emit('snap', { h: h.i }); }
    } else if (h.state === 'back') {
      const p = Math.min(1, h.st / 0.28);
      h.ext = 1 - easeInOut(p);
      h.jaw = 0;
      if (p >= 1) { h.state = 'idle'; h.st = 0; h.cd = 0.12 + this.rng() * 0.55; }
    }
  }

  decide(h) {
    const r = this.rng();
    const rush = Math.min(1, (this.t - this.lastEat) / 8);
    let skill = h.skill + rush * 0.25;
    const w = this.cfg.winner;
    if (!this.canEat(h)) skill *= 0.3;
    else if (w === h.i) skill += 0.12;
    if (w === h.i && this.hippos.some(o => o.i !== w && o.score >= this.target - 1)) skill = Math.max(skill, 0.75);
    for (const b of this.balls) {
      if (b.drop > 0) continue;
      const px = b.x + b.vx * 0.12, py = b.y + b.vy * 0.12;
      const dx = px - h.bx, dy = py - h.by;
      const along = dx * h.ux + dy * h.uy;
      const perp = Math.abs(dx * h.uy - dy * h.ux);
      if (along > 120 && along < 330 && perp < 72) return r < skill;
    }
    return r < 0.02 + rush * 0.03;
  }

  leader() {
    let best = -1, top = 0;
    for (const h of this.hippos) if (h.score > top) { top = h.score; best = h.i; }
    return best;
  }
}
