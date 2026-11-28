/* Effects: confetti on a canvas and sounds made in the browser (Web Audio, no sound files). */
(function () {
  'use strict';
  const FX = window.FX = {};
  // ---------- confetti ----------
  const COLORS = ['#f59e0b', '#fde047', '#22c55e', '#3b82f6', '#8b5cf6', '#ec4899', '#ef4444', '#14b8a6', '#a78bfa', '#fb923c'];
  let cv = null, ctx = null, parts = [], raf = null, rainUntil = 0, W = 0, H = 0;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function size() { if (!cv) return; const d = Math.min(devicePixelRatio || 1, 2); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; ctx.setTransform(d, 0, 0, d, 0, 0); }
  function ensure() {
    if (!cv) { cv = document.createElement('canvas'); cv.className = 'fx-canvas'; cv.setAttribute('aria-hidden', 'true'); document.body.appendChild(cv); ctx = cv.getContext('2d'); addEventListener('resize', size); }
    size();
  }
  function piece(x, y, vx, vy) { parts.push({ x, y, vx, vy, w: rnd(7, 13), h: rnd(10, 19), r: rnd(0, 6.28), vr: rnd(-.25, .25), t: rnd(0, 6.28), vt: rnd(.08, .2), c: COLORS[(Math.random() * COLORS.length) | 0], round: Math.random() < .18 }); }
  function burst(n) {
    const k = Math.min(1.6, Math.max(.7, W / 1400));
    for (let i = 0; i < n; i++) {
      const left = i % 2, x = left ? rnd(-10, W * .05) : rnd(W * .95, W + 10);
      const a = left ? rnd(-1.35, -.55) : rnd(-2.6, -1.8), sp = rnd(13, 27) * k;
      piece(x, H + 10, Math.cos(a) * sp, Math.sin(a) * sp * 1.25);
    }
  }
  function rain(n) { for (let i = 0; i < n; i++) piece(rnd(0, W), rnd(-60, -10), rnd(-2, 2), rnd(2, 6)); }
  function tick() {
    raf = null; ctx.clearRect(0, 0, W, H);
    if (performance.now() < rainUntil) rain(W > 900 ? 5 : 2);
    parts = parts.filter(p => {
      p.vy += .32; p.vx *= .985; p.vy *= .985; if (p.vy > 7.5) p.vy = 7.5;
      p.t += p.vt; p.x += p.vx + Math.sin(p.t) * 1.2; p.y += p.vy; p.r += p.vr;
      if (!(p.y < H + 40 && p.x > -60 && p.x < W + 60)) return false;
      ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c;
      if (p.round) { ctx.beginPath(); ctx.arc(0, 0, p.w * .45, 0, 6.283); ctx.fill(); } else { ctx.scale(1, Math.cos(p.t)); ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); }
      ctx.restore(); return true;
    });
    if (parts.length || performance.now() < rainUntil) raf = requestAnimationFrame(tick); else ctx.clearRect(0, 0, W, H);
  }
  FX.confetti = (o = {}) => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    ensure(); const n = o.count || 380, dur = o.duration || 5500;
    burst(Math.round(n * .6)); setTimeout(() => burst(Math.round(n * .4)), 450);
    rainUntil = Math.max(rainUntil, performance.now() + dur * .6);
    if (!raf) raf = requestAnimationFrame(tick);
  };

  // ---------- sound ----------
  let AC = null, master = null, applauseBuf = null, muted = false;
  try { muted = localStorage.getItem('m3quiz.mute') === '1'; } catch (e) {}
  FX.muted = () => muted;
  FX.setMuted = m => { muted = !!m; try { localStorage.setItem('m3quiz.mute', muted ? '1' : '0'); } catch (e) {} if (master) master.gain.value = muted ? 0 : 1; };
  function ac() {
    try {
      if (!AC) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; AC = new C(); master = AC.createGain(); master.gain.value = muted ? 0 : 1; master.connect(AC.destination); }
      if (AC.state === 'suspended') AC.resume();
      return AC;
    } catch (e) { return null; }
  }
  // browsers allow sound only after a click, so open audio on the first interaction
  FX.unlock = ac;
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => document.addEventListener(ev, ac, { capture: true, once: false, passive: true }));
  function tone(c, f, t0, d, vol, type) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(vol, t0 + .02); g.gain.exponentialRampToValueAtTime(.0001, t0 + d);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + d + .05);
  }
  function makeApplause(c) {
    const sr = c.sampleRate, dur = 5.2, len = Math.floor(sr * dur), buf = c.createBuffer(2, len, sr); let peak = 0;
    const env = t => t < .35 ? t / .35 : t < 3 ? 1 : Math.max(0, 1 - (t - 3) / 2.2);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let k = 0; k < 34; k++) {
        const rate = 3.4 + Math.random() * 2.4, tn = .25 + Math.random() * .5; let t = Math.random() * .25;
        while (t < dur) {
          const e = env(t);
          if (Math.random() < .15 + .85 * e) {
            const amp = (.35 + Math.random() * .65) * Math.sqrt(e), s0 = Math.floor(t * sr), L = Math.floor(sr * .045), dec = sr * (.0035 + Math.random() * .006); let prev = 0;
            for (let i = 0; i < L && s0 + i < len; i++) { const nz = Math.random() * 2 - 1; prev = prev * tn + nz * (1 - tn); d[s0 + i] += (nz - prev * .6) * amp * Math.exp(-i / dec) * (i < 12 ? i / 12 : 1); }
          }
          t += (1 / rate) * (.82 + Math.random() * .36);
        }
      }
      for (let j = 0; j < len; j++) { const a = Math.abs(d[j]); if (a > peak) peak = a; }
    }
    const g = peak ? .85 / peak : 1;
    for (let ch = 0; ch < 2; ch++) { const dd = buf.getChannelData(ch); for (let q = 0; q < len; q++) dd[q] *= g; }
    return buf;
  }
  FX.tick = () => { const c = ac(); if (!c || muted) return; tone(c, 880, c.currentTime + .01, .08, .05, 'sine'); };
  FX.chime = (high) => { const c = ac(); if (!c || muted) return; const t = c.currentTime + .02, b = high ? 659.25 : 523.25; tone(c, b, t, .5, .18); tone(c, b * 1.5, t + .11, .7, .16); };
  FX.drumroll = (sec = 2.2) => {
    const c = ac(); if (!c || muted) return; const t0 = c.currentTime + .02;
    for (let t = 0; t < sec; t += .055) tone(c, 110 + Math.random() * 30, t0 + t, .06, .05 + .1 * (t / sec), 'square');
  };
  FX.fanfare = () => {
    const c = ac(); if (!c || muted) return; const t = c.currentTime + .03;
    [523.25, 659.25, 783.99].forEach((f, i) => tone(c, f, t + i * .12, .35, .16));
    tone(c, 1046.5, t + .36, 1.1, .2); tone(c, 783.99, t + .36, 1.1, .12); tone(c, 659.25, t + .36, 1.1, .1);
  };
  FX.applause = () => {
    const c = ac(); if (!c || muted) return;
    if (!applauseBuf) applauseBuf = makeApplause(c);
    const src = c.createBufferSource(); src.buffer = applauseBuf;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 350;
    const g = c.createGain(); g.gain.value = .9; src.connect(hp); hp.connect(g); g.connect(master); src.start(c.currentTime + .3);
  };
  FX.celebrate = () => { FX.confetti({ count: 420, duration: 6500 }); FX.fanfare(); FX.applause(); };
})();
