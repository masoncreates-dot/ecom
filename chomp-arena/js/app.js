'use strict';
// Page wiring: settings, preview loop, recording and download.
{
  const $ = id => document.getElementById(id);
  const cv = $('cv');
  const R = new Renderer(cv);
  const SONGS = {
    anthem: { label: STYLES.anthem.name, sub: '126 BPM, big room', bg: 'linear-gradient(135deg,#7c2a8a,#ff6f61)' },
    phonk: { label: STYLES.phonk.name, sub: '140 BPM, cowbell + 808', bg: 'linear-gradient(135deg,#120a35,#c03cff)' },
    tropical: { label: STYLES.tropical.name, sub: '112 BPM, marimba', bg: 'linear-gradient(135deg,#14a0a8,#6cc93a)' },
    own: { label: 'My own song', sub: 'Upload a file', bg: 'linear-gradient(135deg,#3b2a5a,#6b4a8a)' },
  };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  let eng = null, track = null, match = null, running = false, recorder = null, chunks = [];
  let discard = false, t0 = 0, lastWall = 0, endAt = 0, songBuf = null, lastBlob = null, lastName = '';
  let idle = null, introBeat = -1, dl = null;

  // ---------- build the form ----------
  $('names').innerHTML = HIPPOS.map((h, i) =>
    `<label><span class="dot" style="background:${h.color}">${i + 1}</span><input type="text" id="n${i}" maxlength="10" value="${h.name}" aria-label="Hippo ${i + 1} name"></label>`).join('');

  $('themes').innerHTML = Object.entries(THEMES).map(([k, t], i) =>
    `<label class="chip" style="background:linear-gradient(180deg,${t.sky[0]},${t.sky[2]} 60%,${t.water[1]})"><input type="radio" name="theme" id="th-${k}" value="${k}" ${i ? '' : 'checked'}><b>${t.name}</b></label>`).join('');

  $('songs').innerHTML = Object.entries(SONGS).map(([k, s], i) =>
    `<label class="chip" style="background:${s.bg}"><input type="radio" name="song" id="sg-${k}" value="${k}" ${i ? '' : 'checked'}><b>${s.label}</b><small>${s.sub}</small></label>`).join('');

  function names() {
    return HIPPOS.map((h, i) => ($(`n${i}`).value.trim() || h.name).slice(0, 10));
  }

  function fillPickers() {
    const n = names();
    for (const [id, first] of [['winner', 'Random'], ['guess', 'No guess']]) {
      const sel = $(id), keep = sel.value;
      sel.innerHTML = `<option value="-1">${first}</option>` + n.map((x, i) => `<option value="${i}">${i + 1}. ${esc(x)}</option>`).join('');
      sel.value = keep || '-1';
    }
  }
  fillPickers();
  $('seed').value = 1 + Math.floor(Math.random() * 999999);

  const pick = name => document.querySelector(`input[name=${name}]:checked`).value;

  function readCfg() {
    return {
      seed: Math.max(1, parseInt($('seed').value, 10) || 1),
      names: names(),
      target: +$('target').value,
      balls: +$('balls').value,
      winner: +$('winner').value,
      hook: $('hook').value.trim() || 'GUESS WHO WINS',
      sub: $('sub').value.trim(),
      outro: $('outro').value.trim() || 'Did you guess right?',
      theme: pick('theme'),
      q: +$('quality').value,
    };
  }

  function status(text, live) {
    $('status').textContent = text;
    $('status').classList.toggle('live', !!live);
  }

  // ---------- idle poster ----------
  function poster() {
    if (running) return;
    const cfg = readCfg();
    cfg.spb = 60 / 126;
    R.setup(cfg.q, cfg.theme);
    R.reset(cfg);
    idle = new Match(cfg);
    for (let t = 0.25; t < idle.introLen - 0.1; t += 0.25) idle.advance(t);
  }

  function idleLoop(ts) {
    if (!running && idle) R.draw(idle, 0, 1 / 60, ts / 1000);
    requestAnimationFrame(idleLoop);
  }

  // ---------- running a match ----------
  function makeTrack() {
    if (pick('song') !== 'own') return new Synth(eng, pick('song'));
    return new SongTrack(eng, songBuf, {
      offset: +$('offset').value || 0,
      hold: +$('hold').value || 3,
      bpm: +$('bpm').value || 120,
      muffle: $('muffle').checked,
    });
  }

  async function run(record) {
    halt(true);
    if (pick('song') === 'own' && !songBuf) {
      status('Choose an audio file first, or pick a built-in song.', true);
      return;
    }
    if (!eng) eng = new Engine();
    try { await eng.ctx.resume(); } catch (e) { /* resumes on the next click */ }
    const cfg = readCfg();
    track = makeTrack();
    cfg.spb = track.spb;
    R.setup(cfg.q, cfg.theme);
    R.reset(cfg);
    match = new Match(cfg);
    $('verdict').textContent = '';
    if (record) {
      if (!startRecorder(cfg)) return;
      $('out').hidden = true;
    }
    t0 = eng.ctx.currentTime + 0.3;
    lastWall = eng.ctx.currentTime;
    track.start(t0);
    running = true;
    endAt = 0;
    introBeat = -1;
    setButtons(true);
    status(record ? '● Recording… keep this tab open' : 'Playing preview…', record);
    requestAnimationFrame(frame);
  }

  function frame() {
    if (!running) return;
    const now = eng.ctx.currentTime;
    match.advance(Math.max(0, now - t0));
    const evs = match.events.splice(0);
    for (const ev of evs) react(ev, evs, now);
    if (match.phase === 'intro') {
      const b = Math.floor(match.t / match.spb);
      if (b !== introBeat && b >= 1 && b <= 6) eng.bounce(now, 67 + b * 2);
      introBeat = b;
    }
    const dt = Math.min(0.05, Math.max(0, now - lastWall));
    lastWall = now;
    R.draw(match, eng.level(), dt, now);
    if (match.phase === 'done' && !endAt) {
      endAt = now + 0.7;
      track.stop(0.6);
    }
    if (endAt && now >= endAt) return finish();
    requestAnimationFrame(frame);
  }

  const BOUNCE_NOTES = [72, 74, 76, 79, 81, 84];
  function react(ev, evs, now) {
    const m = match;
    R.handle(ev, m);
    if (ev.type === 'eat') {
      eng.chomp(now);
      if (!evs.some(e => e.type === 'win')) track.drop(2, false);
    } else if (ev.type === 'win') {
      track.drop(4, true);
      eng.cheer(now + 0.1, 4);
    } else if (ev.type === 'bounce') {
      eng.bounce(now, BOUNCE_NOTES[(m.t * 7 | 0) % BOUNCE_NOTES.length]);
    } else if (ev.type === 'count') {
      eng.beep(now, 72);
    } else if (ev.type === 'go') {
      eng.beep(now, 84, true);
      eng.whistle(now);
    } else if (ev.type === 'snap') {
      eng.snap(now);
    } else if (ev.type === 'close') {
      eng.clank(now);
    } else if (ev.type === 'matchpoint') {
      eng.beep(now + 0.35, 79);
      eng.beep(now + 0.5, 84, true);
    } else if (ev.type === 'spawn') {
      eng.bounce(now, 60);
    }
  }

  function finish() {
    running = false;
    setButtons(false);
    const w = match.hippos[match.winner];
    const g = +$('guess').value;
    if (g >= 0) $('verdict').textContent = g === match.winner ? `You called it! ${w.name} won 🎉` : `Not this time: ${w.name} won.`;
    if (recorder && recorder.state !== 'inactive') {
      status('Finishing the video…');
      recorder.stop();
    } else {
      status(`${w.name} won. Record it, or roll a new match.`);
    }
  }

  // Stop whatever is playing. quiet: no status change (a new run is starting).
  function halt(quiet) {
    if (!running) return;
    running = false;
    if (track) track.stop(0.25);
    if (recorder && recorder.state !== 'inactive') { discard = true; recorder.stop(); }
    setButtons(false);
    if (!quiet) status('Stopped.');
  }

  function setButtons(busy) {
    $('play').disabled = busy;
    $('rec').disabled = busy;
    $('stop').disabled = !busy;
  }

  // ---------- recording ----------
  const TYPES = [
    'video/mp4;codecs=avc1.640032,mp4a.40.2',
    'video/mp4;codecs=avc1.4d0032,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4;codecs=avc1',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];

  function startRecorder(cfg) {
    if (!window.MediaRecorder || !cv.captureStream) {
      status('This browser cannot record video. Try Chrome, Edge or Safari.', true);
      return false;
    }
    const mime = TYPES.find(t => MediaRecorder.isTypeSupported(t)) || '';
    const stream = new MediaStream([
      ...cv.captureStream(60).getVideoTracks(),
      ...eng.recDest.stream.getAudioTracks(),
    ]);
    try {
      recorder = new MediaRecorder(stream, {
        mimeType: mime,
        videoBitsPerSecond: cfg.q === 1 ? 14e6 : 8e6,
        audioBitsPerSecond: 192000,
      });
    } catch (e) {
      recorder = new MediaRecorder(stream);
    }
    chunks = [];
    discard = false;
    const rec = recorder;
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    rec.onstop = () => {
      stream.getVideoTracks().forEach(t => t.stop());
      if (discard) { chunks = []; return; }
      const type = rec.mimeType || mime || 'video/webm';
      lastBlob = new Blob(chunks, { type });
      chunks = [];
      const ext = type.includes('mp4') ? 'mp4' : 'webm';
      const w = match.hippos[match.winner];
      lastName = `chomp-arena-${match.cfg.seed}-${w.name.toLowerCase().replace(/[^a-z0-9]+/g, '')}.${ext}`;
      const v = $('vid');
      if (v.src) URL.revokeObjectURL(v.src);
      v.src = URL.createObjectURL(lastBlob);
      $('out').hidden = false;
      $('saveNote').textContent = `${(lastBlob.size / 1048576).toFixed(1)} MB ${ext.toUpperCase()}. On a phone you can also press and hold the video to save it.`;
      status(`Video ready. ${w.name} won.`);
    };
    rec.start(500);
    return true;
  }

  // ---------- download ----------
  if (window.claude && claude.use) claude.use('downloads').then(d => { dl = d; }).catch(() => {});

  async function save() {
    if (!lastBlob) return;
    const note = $('saveNote');
    if (dl) {
      try {
        await dl.save({ filename: lastName, data: lastBlob });
        note.textContent = 'Saved to your device.';
      } catch (e) {
        const code = e && e.code;
        if (code === 'declined') note.textContent = 'Download cancelled.';
        else if (code === 'host_unavailable') note.textContent = 'This app cannot save files. Open the page in a browser to download it.';
        else if (code === 'rate_limited') note.textContent = 'A save is already open. Try again in a moment.';
        else note.textContent = 'Could not save here. Press and hold the video, or open the page in a browser.';
      }
      return;
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(lastBlob);
    a.download = lastName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  // ---------- events ----------
  $('play').addEventListener('click', () => run(false));
  $('rec').addEventListener('click', () => run(true));
  $('stop').addEventListener('click', () => halt(false));
  $('save').addEventListener('click', save);
  $('dice').addEventListener('click', () => {
    $('seed').value = 1 + Math.floor(Math.random() * 999999);
    $('verdict').textContent = '';
    poster();
  });
  $('form').addEventListener('submit', e => e.preventDefault());
  $('form').addEventListener('input', e => {
    if (/^n\d$/.test(e.target.id)) fillPickers();
    if (e.target.name === 'song') $('own').hidden = pick('song') !== 'own';
    if (e.target.id !== 'file') poster();
  });
  $('form').addEventListener('change', e => {
    if (e.target.name === 'song') $('own').hidden = pick('song') !== 'own';
  });

  $('file').addEventListener('change', async () => {
    const f = $('file').files[0];
    if (!f) return;
    $('fileNote').textContent = 'Loading song…';
    try {
      if (!eng) eng = new Engine();
      const buf = await f.arrayBuffer();
      songBuf = await new Promise((res, rej) => {
        const p = eng.ctx.decodeAudioData(buf, res, rej);
        if (p && p.then) p.then(res, rej);
      });
      $('fileNote').textContent = `Loaded “${f.name}” (${Math.round(songBuf.duration)} s). Set the start time to just before its drop.`;
    } catch (e) {
      songBuf = null;
      $('fileNote').textContent = 'That file could not be read as audio. Try an MP3 or WAV.';
    }
  });

  window.addEventListener('claude:export', e => {
    if (e.detail && e.detail.setRows) {
      e.detail.setRows('#names', names().map((n, i) => ({ Hippo: String(i + 1), Name: n })));
    }
  });

  poster();
  requestAnimationFrame(idleLoop);
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load(`40px "Lilita One"`), document.fonts.ready]).then(() => poster()).catch(() => {});
  }
}
