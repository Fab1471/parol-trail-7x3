/*
 * game.js - Act 2 of "Kathlyn 21": a tiny side-scrolling walk (Canvas 2D, no libraries).
 *
 *   Game.start({ canvas, stage, pad, counter, toast, items, onItem(i, resume), onStall(), onWin() })
 *   Game.stop()
 *
 * Coordinates: the world is measured in "units". The view is always VIEW_H units tall
 * (more sky is shown on tall portrait screens), and one unit is scaled to however many
 * CSS pixels fit the screen. The ground surface is at y = GROUND; y grows downwards.
 */
(function () {
  'use strict';

  /* ===================== tuning ===================== */
  var VIEW_H = 360;          // logical height that always fits on screen
  var MIN_VIEW_W = 300;      // never show less than this width (narrow phones show extra sky instead)
  var GROUND = 322;          // y of the ground surface
  var WORLD_W = 2900;        // level length (~4 desktop screens)
  var STEP = 1 / 120;        // fixed physics timestep (seconds)
  var CHAR_SCALE = 0.72;     // Kathlyn is ~81 units tall
  var HALF_W = 13, BODY_H = 76;   // her hitbox (feet-centred)
  var GOAL_X = 2720;         // where Fabri waits
  var STALL_MS = 40000;      // show "Skip" after this long without progress

  var PHYS = {
    speed: 185,              // max walking speed (units/s)
    accel: 1500, friction: 2000,
    gravity: 1500,
    jumpV: 565,              // => jump height = v^2 / (2g) ~ 106 units, airtime ~0.75 s
    coyote: 0.1,             // can still jump this long after walking off a ledge
    buffer: 0.15             // a jump pressed this early before landing still counts
  };

  // One-way platforms: you can jump up through them and land on top. x = left edge, top = surface y.
  var PLATFORMS = [
    { x: 560,  w: 150, top: GROUND - 62 },
    { x: 1100, w: 130, top: GROUND - 58 },
    { x: 1270, w: 150, top: GROUND - 112 },   // reached from the previous one (a step up)
    { x: 1820, w: 140, top: GROUND - 66 },
    { x: 2200, w: 120, top: GROUND - 60 }
  ];
  // Collectible positions, same order as CONTENT.act2. Some need a jump.
  var ITEM_POS = [
    { x: 380,  y: GROUND - 45 },    // on the ground: teaches "walk into it"
    { x: 635,  y: GROUND - 108 },   // above platform 1
    { x: 900,  y: GROUND - 150 },   // in the air: needs a jump
    { x: 1345, y: GROUND - 162 },   // above the high platform (also reachable by jumping from the ground)
    { x: 1600, y: GROUND - 48 },    // on the ground
    { x: 2010, y: GROUND - 165 },   // high in the air: jump (easier from platform 4)
    { x: 2420, y: GROUND - 140 }    // in the air: jump
  ];
  var ITEM_R = 17;

  /* ===================== state ===================== */
  var cv, ctx, opt, raf = 0, last = 0, acc = 0, running = false, paused = false;
  var view = { w: 640, h: VIEW_H, scale: 1, dpr: 1 };
  var player, items, collected, cam, prevCam, time, won, wonAt, goalAt, lastProgress, stallTimer, toastTimer, hintAt;
  var input = { left: false, right: false, jumpHeld: false, jumpQueued: false };
  var sprites = [];          // pre-rendered glowing emoji (drawing text every frame is slow on phones)
  var hills = { far: [], near: [] };
  var stars = [];
  var resizeObs = null;

  /* ===================== setup ===================== */
  function start(o) {
    stop();
    opt = o; cv = o.canvas; ctx = cv.getContext('2d');
    player = { x: 90, y: GROUND, px: 90, py: GROUND, vx: 0, vy: 0, onGround: true, facing: 1, phase: 0, coyote: 0, buffer: 0 };
    items = ITEM_POS.map(function (p, i) { return { x: p.x, y: p.y, taken: false, takenAt: 0, i: i }; });
    collected = 0; cam = 0; prevCam = 0; time = 0; won = false; wonAt = 0; goalAt = 0; hintAt = -99;
    clearInput();
    buildSprites(o.items);
    buildScenery();
    updateCounter();

    resize();
    if (window.ResizeObserver) { resizeObs = new ResizeObserver(resize); resizeObs.observe(o.stage); }
    addEventListener('resize', resize);
    addEventListener('keydown', onKey);
    addEventListener('keyup', onKey);
    addEventListener('blur', clearInput);
    document.addEventListener('visibilitychange', onVisibility);
    bindPad(o.pad);

    var touch = matchMedia('(pointer: coarse), (max-width: 820px)').matches;
    showToast(touch
      ? 'Tap <svg viewBox="0 0 24 24"><path d="M16 4 6 12l10 8z"/></svg> <svg viewBox="0 0 24 24"><path d="M8 4l10 8-10 8z"/></svg> to move, <svg viewBox="0 0 24 24"><path d="M4 4h16v2.5H4zM12 8l8 9h-5v4H9v-4H4z"/></svg> to jump'
      : '← → or A D to move, Space or ↑ to jump', 5000);

    lastProgress = performance.now();
    stallTimer = setInterval(function () {
      if (!paused && !won && performance.now() - lastProgress > STALL_MS) opt.onStall();
    }, 1000);

    running = true; paused = false; loop();
  }

  function stop() {
    running = false;
    cancelAnimationFrame(raf); raf = 0;
    clearInterval(stallTimer); clearTimeout(toastTimer);
    if (resizeObs) { resizeObs.disconnect(); resizeObs = null; }
    removeEventListener('resize', resize);
    removeEventListener('keydown', onKey);
    removeEventListener('keyup', onKey);
    removeEventListener('blur', clearInput);
    document.removeEventListener('visibilitychange', onVisibility);
    if (opt && opt.pad) unbindPad(opt.pad);
    clearInput();
  }

  // Fit the canvas to its box, sharp on high-DPI screens.
  function resize() {
    if (!cv) return;
    var r = opt.stage.getBoundingClientRect();
    var w = Math.max(1, r.width), h = Math.max(1, r.height);
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);       // cap at 2x: sharper than that costs fps for nothing
    view.scale = Math.min(h / VIEW_H, w / MIN_VIEW_W);
    view.w = w / view.scale;                                    // visible world width
    view.h = h / view.scale;                                    // visible world height (>= VIEW_H)
    cv.width = Math.round(w * view.dpr); cv.height = Math.round(h * view.dpr);
    cam = prevCam = targetCam();
    if (running && paused) render(1);                           // repaint behind an open card
  }

  /* ===================== input ===================== */
  var KEYS = { ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right', Space: 'jump', ArrowUp: 'jump', KeyW: 'jump' };
  function onKey(e) {
    var k = KEYS[e.code];
    if (!k || paused || document.querySelector('#card.show')) return;
    e.preventDefault();                                         // no page scrolling with arrows/space
    setKey(k, e.type === 'keydown', e.repeat);
  }
  function setKey(k, down, repeat) {
    if (k === 'jump') {
      if (down && !input.jumpHeld && !repeat) input.jumpQueued = true;
      input.jumpHeld = down;
    } else input[k] = down;
  }
  function clearInput() { input.left = input.right = input.jumpHeld = input.jumpQueued = false; markPad(); }

  // On-screen buttons. Each button tracks its own pointers, so move + jump work at the same time.
  var padPointers = {};      // pointerId -> key
  function onPadDown(e) {
    var b = e.target.closest('[data-key]'); if (!b) return;
    e.preventDefault();
    try { b.setPointerCapture(e.pointerId); } catch (_) { /* old browsers */ }
    padPointers[e.pointerId] = b.dataset.key;
    setKey(b.dataset.key, true, false); markPad();
  }
  function onPadUp(e) {
    var k = padPointers[e.pointerId]; if (!k) return;
    delete padPointers[e.pointerId];
    var still = false;
    for (var id in padPointers) if (padPointers[id] === k) still = true;   // another finger on the same button
    if (!still) setKey(k, false, false);
    markPad();
  }
  function markPad() {
    if (!opt || !opt.pad) return;
    var downKeys = {};
    for (var id in padPointers) downKeys[padPointers[id]] = true;
    opt.pad.querySelectorAll('[data-key]').forEach(function (b) { b.classList.toggle('down', !!downKeys[b.dataset.key]); });
  }
  function noMenu(e) { e.preventDefault(); }
  function bindPad(pad) {
    padPointers = {};
    pad.addEventListener('pointerdown', onPadDown);
    pad.addEventListener('pointerup', onPadUp);
    pad.addEventListener('pointercancel', onPadUp);
    pad.addEventListener('lostpointercapture', onPadUp);
    pad.addEventListener('contextmenu', noMenu);                // long-press menu on Android
  }
  function unbindPad(pad) {
    pad.removeEventListener('pointerdown', onPadDown);
    pad.removeEventListener('pointerup', onPadUp);
    pad.removeEventListener('pointercancel', onPadUp);
    pad.removeEventListener('lostpointercapture', onPadUp);
    pad.removeEventListener('contextmenu', noMenu);
    padPointers = {};
  }

  function onVisibility() {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; clearInput(); padPointers = {}; }
    else if (running && !paused && !raf) loop();
  }

  /* ===================== main loop (fixed timestep) ===================== */
  function loop() {
    last = performance.now(); acc = 0;
    raf = requestAnimationFrame(frame);
  }
  function frame(now) {
    if (!running || paused) { raf = 0; return; }
    raf = requestAnimationFrame(frame);
    var dt = (now - last) / 1000; last = now;
    if (dt > 0.25) dt = 0.25;                                   // after a hiccup, don't simulate a huge jump in time
    acc += dt;
    while (acc >= STEP) {
      player.px = player.x; player.py = player.y; prevCam = cam;
      step(STEP);
      acc -= STEP;
      if (paused) { acc = 0; break; }
    }
    render(paused ? 1 : acc / STEP);                            // interpolate between physics steps: smooth on 60/90/120 Hz
  }

  function step(dt) {
    time += dt;
    var p = player;

    if (won) {                                                  // short happy pause next to Fabri, then Act 3
      p.vx = 0; p.vy = Math.min(p.vy + PHYS.gravity * dt, 900); p.y = Math.min(GROUND, p.y + p.vy * dt);
      if (p.y >= GROUND) { p.y = GROUND; p.vy = 0; p.onGround = true; }
      if (time - wonAt > 1.6) { running = false; opt.onWin(); }
      return;
    }

    // horizontal movement with a little acceleration so it feels soft, not twitchy
    var dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir) {
      p.vx += dir * PHYS.accel * dt;
      if (p.vx > PHYS.speed) p.vx = PHYS.speed;
      if (p.vx < -PHYS.speed) p.vx = -PHYS.speed;
      p.facing = dir;
    } else {
      var f = PHYS.friction * dt;
      p.vx = Math.abs(p.vx) <= f ? 0 : p.vx - Math.sign(p.vx) * f;
    }

    // forgiving jump: coyote time + jump buffer
    if (input.jumpQueued) { p.buffer = PHYS.buffer; input.jumpQueued = false; }
    p.coyote = p.onGround ? PHYS.coyote : p.coyote - dt;
    p.buffer -= dt;
    if (p.buffer > 0 && p.coyote > 0) { p.vy = -PHYS.jumpV; p.onGround = false; p.coyote = 0; p.buffer = 0; }

    p.vy = Math.min(p.vy + PHYS.gravity * dt, 900);
    var prevFeet = p.y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;

    // the world has soft walls: she can never leave it
    if (p.x < 24) { p.x = 24; p.vx = 0; }
    if (p.x > WORLD_W - 24) { p.x = WORLD_W - 24; p.vx = 0; }

    // landing: ground, or the top of a platform (only when falling onto it from above)
    p.onGround = false;
    if (p.vy >= 0) {
      for (var i = 0; i < PLATFORMS.length; i++) {
        var pl = PLATFORMS[i];
        if (p.x + HALF_W * 0.6 > pl.x && p.x - HALF_W * 0.6 < pl.x + pl.w && prevFeet <= pl.top + 0.5 && p.y >= pl.top) {
          p.y = pl.top; p.vy = 0; p.onGround = true;
        }
      }
    }
    if (p.y >= GROUND) { p.y = GROUND; p.vy = 0; p.onGround = true; }

    // walk-cycle angle advances with the distance walked
    if (p.onGround && Math.abs(p.vx) > 10) p.phase += Math.abs(p.vx) * dt * 0.056;

    // pick up items
    for (var j = 0; j < items.length; j++) {
      var it = items[j];
      if (!it.taken && overlaps(p, it)) { collect(it); break; }
    }

    // near the end without every item: say what is missing instead of leaving her wondering
    if (collected < items.length && p.x > GOAL_X - 330 && time - hintAt > 14) {
      hintAt = time; showToast('Almost there! ' + (items.length - collected) + ' item(s) still hiding. Look back ←', 5000);
    }

    // reached Fabri?
    if (collected === items.length && p.x >= GOAL_X - 58) {
      won = true; wonAt = time; p.facing = 1; clearInput(); if (opt.onGoal) opt.onGoal();
      p.vy = -380;                                              // a happy little hop
      showToast('You found me ❣️', 2000);
    }

    cam = targetCam();
  }

  function overlaps(p, it) {                                     // circle vs. her hitbox, with a little extra grace
    var r = ITEM_R + 5;
    var cx = Math.max(p.x - HALF_W, Math.min(it.x, p.x + HALF_W));
    var cy = Math.max(p.y - BODY_H, Math.min(it.y, p.y));
    var dx = it.x - cx, dy = it.y - cy;
    return dx * dx + dy * dy < r * r;
  }

  function collect(it) {
    it.taken = true; it.takenAt = time; collected++;
    updateCounter();
    clearInput(); padPointers = {}; markPad();
    paused = true;
    render(1);
    opt.onItem(it.i, resume);
  }

  function resume() {
    if (!running) return;
    lastProgress = performance.now();                           // a card counts as progress
    if (collected === items.length) { goalAt = time; showToast('All 7! Keep walking →', 3500); }
    paused = false; clearInput();
    if (!document.hidden) loop();
  }

  function targetCam() {
    var c = player.x - view.w * 0.38;
    return Math.max(0, Math.min(c, WORLD_W - view.w));
  }

  function updateCounter() { opt.counter.textContent = collected + ' / ' + items.length; }

  function showToast(html, ms) {
    var t = opt.toast; t.innerHTML = html; t.classList.remove('off');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.add('off'); }, ms);
  }

  /* ===================== drawing ===================== */
  function buildSprites(list) {
    sprites = list.map(function (d) {
      var s = 64, c = document.createElement('canvas'); c.width = c.height = s * 2;   // 2x for sharpness
      var g = c.getContext('2d'); g.scale(2, 2);
      var grad = g.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
      grad.addColorStop(0, 'rgba(255,236,170,.95)'); grad.addColorStop(0.45, 'rgba(255,200,110,.45)'); grad.addColorStop(1, 'rgba(255,190,90,0)');
      g.fillStyle = grad; g.fillRect(0, 0, s, s);
      g.font = '30px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(d.emoji, s / 2, s / 2 + 2);
      return c;
    });
  }

  // deterministic scenery so it looks the same every time
  function buildScenery() {
    var seed = 7;
    function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
    stars = [];
    for (var i = 0; i < 70; i++) stars.push({ x: rnd(), y: rnd() * 0.75, r: 0.6 + rnd() * 1.3, tw: rnd() * 6 });
    hills.far = []; hills.near = [];
    for (var j = 0; j < 4; j++) {
      hills.far.push({ a: 10 + rnd() * 18, f: 0.004 + rnd() * 0.006, o: rnd() * 6 });
      hills.near.push({ a: 8 + rnd() * 14, f: 0.006 + rnd() * 0.01, o: rnd() * 6 });
    }
  }
  function hillY(layer, x, base) {
    var y = base;
    for (var i = 0; i < layer.length; i++) y -= layer[i].a * (0.5 + 0.5 * Math.sin(x * layer[i].f + layer[i].o));
    return y;
  }

  // colour helpers for the sunset -> night -> dawn sky
  function hex(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgb(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + (a == null ? 1 : a) + ')'; }
  var SKY = [   // [top, middle, horizon] at progress 0 (sunset), 0.5 (night), 1 (dawn)
    [hex('#2d2a6e'), hex('#b4507a'), hex('#ffad66')],
    [hex('#060924'), hex('#121a4a'), hex('#2a2c6a')],
    [hex('#3e5fa6'), hex('#e99790'), hex('#ffd8a0')]
  ];
  function skyAt(p) {
    var a = p < 0.5 ? SKY[0] : SKY[1], b = p < 0.5 ? SKY[1] : SKY[2], t = p < 0.5 ? p * 2 : (p - 0.5) * 2;
    t = t * t * (3 - 2 * t);                                    // smoothstep
    return [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
  }

  function render(alpha) {
    var k = view.dpr * view.scale, W = view.w, H = view.h;
    var top = VIEW_H - H;                                       // world y at the top of the screen (<= 0 on tall screens)
    var camX = prevCam + (cam - prevCam) * alpha;
    var px = player.px + (player.x - player.px) * alpha;
    var py = player.py + (player.y - player.py) * alpha;
    var prog = Math.max(0, Math.min(1, px / (WORLD_W - 200)));
    var night = 1 - Math.min(1, Math.abs(prog - 0.5) * 2.4);   // 0 at the ends, 1 in the middle
    var sky = skyAt(prog);

    ctx.setTransform(k, 0, 0, k, 0, 0);

    // --- sky (screen space) ---
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, rgb(sky[0])); g.addColorStop(0.55, rgb(sky[1])); g.addColorStop(1, rgb(sky[2]));
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // stars fade in at night
    if (night > 0.05) {
      ctx.fillStyle = '#fff';
      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        ctx.globalAlpha = night * (0.45 + 0.45 * Math.sin(time * 2 + s.tw));
        ctx.beginPath(); ctx.arc(s.x * W, s.y * (H - (VIEW_H - GROUND)), s.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // sun sets, moon crosses, sun rises
    var horizon = H - (VIEW_H - GROUND) - 30;
    if (prog < 0.3) drawSun(W * 0.72, horizon - 70 + prog / 0.3 * 110, '#ffcf6a');
    if (prog > 0.22 && prog < 0.8) {
      var m = (prog - 0.22) / 0.58;
      drawMoon(W * (0.85 - m * 0.7), horizon - 40 - Math.sin(m * Math.PI) * (horizon * 0.55));
    }
    if (prog > 0.72) drawSun(W * 0.3, horizon + 40 - (prog - 0.72) / 0.28 * 110, '#ffd98a');

    // --- parallax hills (move slower than the ground) ---
    ctx.save(); ctx.translate(0, -top);
    drawHills(hills.far, camX * 0.2, GROUND - 40, rgb(mix(sky[2], hex('#1b1640'), 0.55 + night * 0.25)));
    drawHills(hills.near, camX * 0.45, GROUND - 8, rgb(mix(sky[2], hex('#14122f'), 0.72 + night * 0.18)));
    drawPalms(camX * 0.45, rgb(mix(sky[2], hex('#0e0c24'), 0.8 + night * 0.15)));
    ctx.restore();

    // --- world layer (moves with the camera) ---
    ctx.save(); ctx.translate(-camX, -top);
    drawGround(camX, W, top, night);
    for (var pIdx = 0; pIdx < PLATFORMS.length; pIdx++) drawPlatform(PLATFORMS[pIdx], night);
    drawItems(camX, W);
    if (collected === items.length) drawGoal();
    Characters.draw(ctx, 'kathlyn', px, py, {
      pose: !player.onGround ? 'jump' : (Math.abs(player.vx) > 15 ? 'walk' : 'idle'),
      phase: player.phase, t: time, scale: CHAR_SCALE, facing: player.facing
    });
    ctx.restore();
  }

  function drawSun(x, y, col) {
    var g = ctx.createRadialGradient(x, y, 6, x, y, 60);
    g.addColorStop(0, col); g.addColorStop(0.35, col); g.addColorStop(0.36, 'rgba(255,210,120,.35)'); g.addColorStop(1, 'rgba(255,210,120,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 60, 0, 6.283); ctx.fill();
  }
  function drawMoon(x, y) {
    ctx.fillStyle = 'rgba(255,244,214,.18)'; ctx.beginPath(); ctx.arc(x, y, 26, 0, 6.283); ctx.fill();
    ctx.fillStyle = '#fff4d6'; ctx.beginPath(); ctx.arc(x, y, 15, 0, 6.283); ctx.fill();
    ctx.fillStyle = 'rgba(200,190,170,.5)'; ctx.beginPath(); ctx.arc(x - 4, y - 3, 3, 0, 6.283); ctx.arc(x + 5, y + 4, 2.2, 0, 6.283); ctx.fill();
  }
  function drawHills(layer, offset, base, col) {
    var W = view.w;
    ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(0, GROUND + 4);
    for (var x = 0; x <= W + 20; x += 16) ctx.lineTo(x, hillY(layer, x + offset, base));
    ctx.lineTo(W + 20, GROUND + 4); ctx.closePath(); ctx.fill();
  }
  function drawPalms(offset, col) {                             // simple original palm silhouettes
    var W = view.w, gap = 340;
    var first = Math.floor(offset / gap) * gap;
    ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'round';
    for (var wx = first; wx < offset + W + gap; wx += gap) {
      var x = wx - offset + 120, base = GROUND - 4, h = 70 + ((wx / gap) % 3) * 12;
      ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x, base); ctx.quadraticCurveTo(x + 10, base - h / 2, x + 4, base - h); ctx.stroke();
      for (var a = 0; a < 5; a++) {
        var ang = -2.6 + a * 0.55, lx = x + 4 + Math.cos(ang) * 30, ly = base - h + Math.sin(ang) * 14 + 8;
        ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(x + 4, base - h); ctx.quadraticCurveTo((x + 4 + lx) / 2, base - h - 12, lx, ly); ctx.stroke();
      }
    }
  }
  function drawGround(camX, W, top, night) {
    var bottom = top + view.h + 2;
    ctx.fillStyle = rgb(mix(hex('#5b3d3a'), hex('#2c1f2c'), night)); ctx.fillRect(camX - 2, GROUND, W + 4, bottom - GROUND);
    ctx.fillStyle = rgb(mix(hex('#5fa253'), hex('#2a5544'), night)); ctx.fillRect(camX - 2, GROUND, W + 4, 12);
    ctx.strokeStyle = '#2a1a2c'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(camX - 2, GROUND); ctx.lineTo(camX + W + 2, GROUND); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(camX - 2, GROUND + 12); ctx.lineTo(camX + W + 2, GROUND + 12); ctx.lineWidth = 1.5; ctx.stroke();
  }
  function drawPlatform(pl, night) {
    var r = 7, h = 16;
    ctx.beginPath(); ctx.moveTo(pl.x + r, pl.top);
    ctx.arcTo(pl.x + pl.w, pl.top, pl.x + pl.w, pl.top + h, r); ctx.arcTo(pl.x + pl.w, pl.top + h, pl.x, pl.top + h, r);
    ctx.arcTo(pl.x, pl.top + h, pl.x, pl.top, r); ctx.arcTo(pl.x, pl.top, pl.x + pl.w, pl.top, r); ctx.closePath();
    ctx.fillStyle = rgb(mix(hex('#b9804f'), hex('#6c4a3a'), night)); ctx.fill();
    ctx.strokeStyle = '#2a1a2c'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.fillStyle = rgb(mix(hex('#6bb35d'), hex('#2f6150'), night)); ctx.fillRect(pl.x + 3, pl.top + 1.5, pl.w - 6, 4);
  }
  function drawItems(camX, W) {
    for (var i = 0; i < items.length; i++) {
      var it = items[i], sp = sprites[i];
      if (it.x < camX - 60 || it.x > camX + W + 60) continue;
      if (it.taken) {                                           // quick "pop" after pickup
        var a = (time - it.takenAt) / 0.5; if (a >= 1) continue;
        ctx.globalAlpha = 1 - a; ctx.drawImage(sp, it.x - 24 - a * 16, it.y - 24 - a * 30 - a * 16, 48 + a * 32, 48 + a * 32); ctx.globalAlpha = 1;
        continue;
      }
      var bob = Math.sin(time * 2.4 + i) * 4;
      ctx.drawImage(sp, it.x - 24, it.y - 24 + bob, 48, 48);
    }
  }
  function drawGoal() {
    var fade = Math.min(1, (time - goalAt) / 0.6);
    ctx.globalAlpha = fade;
    // wooden sign: "July 2027"
    var sx = GOAL_X + 52;
    ctx.fillStyle = '#7a5235'; ctx.strokeStyle = '#2a1a2c'; ctx.lineWidth = 2;
    ctx.fillRect(sx - 3, GROUND - 46, 6, 46); ctx.strokeRect(sx - 3, GROUND - 46, 6, 46);
    ctx.beginPath(); ctx.moveTo(sx - 34, GROUND - 74); ctx.lineTo(sx + 34, GROUND - 74); ctx.lineTo(sx + 34, GROUND - 46); ctx.lineTo(sx - 34, GROUND - 46); ctx.closePath();
    ctx.fillStyle = '#c99a62'; ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#3a1f12'; ctx.font = 'bold 12px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('July 2027', sx, GROUND - 60);
    // Fabri, waiting and looking towards her
    Characters.draw(ctx, 'fabri', GOAL_X, GROUND, { pose: won && time - wonAt < 0.5 ? 'jump' : 'idle', t: time + 1.3, scale: CHAR_SCALE, facing: -1 });
    if (won) {                                                  // a heart between them
      var hx = GOAL_X - 30, hy = GROUND - 104 - Math.min(1, (time - wonAt)) * 14, r = 8;
      ctx.fillStyle = '#ff6b8a'; ctx.beginPath(); ctx.moveTo(hx, hy + r);
      ctx.bezierCurveTo(hx - r * 1.6, hy - r * 0.2, hx - r * 0.7, hy - r * 1.4, hx, hy - r * 0.5);
      ctx.bezierCurveTo(hx + r * 0.7, hy - r * 1.4, hx + r * 1.6, hy - r * 0.2, hx, hy + r); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  /* ===================== public API ===================== */
  window.Game = {
    start: start,
    stop: stop,
    // read-only snapshot for automated tests (no effect on the game)
    debug: function () {
      return { x: player.x, y: player.y, onGround: player.onGround, collected: collected, won: won, paused: paused,
               items: ITEM_POS, platforms: PLATFORMS, goalX: GOAL_X, worldW: WORLD_W };
    }
  };
})();
