/*
 * characters.js - chibi avatars for the "Kathlyn 21" birthday game.
 * Pure canvas 2D, no dependencies, no images. Works as <script src> or require().
 *
 *   Characters.draw(ctx, 'kathlyn', x, y, { pose:'walk', phase:t*9, t:time, scale:2, facing:1 })
 *     x, y   = position of the FEET (bottom centre) in canvas pixels
 *     pose   = 'idle' | 'walk' | 'jump'
 *     phase  = walk-cycle angle in radians (advance it while she moves)
 *     t      = time in seconds (idle breathing, blinking)
 *     scale  = 1 means ~112 px tall
 *     facing = 1 (right) or -1 (left)
 *     overrides = { glasses:true, flower:false, moustache:false, beard:null, ... } any CONFIG key
 *
 *   Characters.HEIGHT / Characters.WIDTH  = size at scale 1
 *   Characters.CONFIG                     = colours and options (edit freely)
 */
(function (root) {
  'use strict';

  var CONFIG = {
    kathlyn: {
      skin: '#dfa97f', blush: '#ff8fa0',
      hair: '#1b1522', hairHi: '#41334f',
      top: '#33b5ad', topShade: '#27968f', sleeve: '#ffffff',
      shorts: '#4b73ad', shortsDark: '#385a8c',
      shoe: '#fbfaf6', sole: '#c8996a',
      flower: true, flowerColor: '#ff7fb0', flowerCenter: '#ffd45e',
      glasses: false, outline: '#2a1a2c'
    },
    fabri: {
      skin: '#e7b58f', blush: '#f0988a',
      hair: '#2b1b17', hairHi: '#4d352c', beard: '#2f1e17', beardLine: '#1e120d', moustache: true,
      top: '#223760', topShade: '#1a2c4f', sleeve: '#223760',
      pants: '#2a2b36', pantsDark: '#202029',
      shoe: '#31323c', sole: '#e8e4da',
      glasses: false, outline: '#2a1a2c'
    }
  };

  var HEIGHT = 112, WIDTH = 66;
  var TAU = Math.PI * 2;

  /* ---------- tiny drawing helpers ---------- */
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function ell(c, x, y, rx, ry) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); }
  function fo(c, fill, outline, lw) {
    c.fillStyle = fill; c.fill();
    if (outline) { c.lineJoin = 'round'; c.lineWidth = lw || 1.6; c.strokeStyle = outline; c.stroke(); }
  }
  function limb(c, x1, y1, x2, y2, w, color, outline) {
    c.lineCap = 'round';
    if (outline) { c.strokeStyle = outline; c.lineWidth = w + 2.4; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
    c.strokeStyle = color; c.lineWidth = w; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke();
  }
  // draws a list of shape-makers as ONE outlined silhouette (outline pass, then fill pass)
  function solid(c, shapes, fill, outline) {
    var i;
    c.lineJoin = 'round';
    for (i = 0; i < shapes.length; i++) { shapes[i](c); c.fillStyle = outline; c.fill(); c.lineWidth = 3.2; c.strokeStyle = outline; c.stroke(); }
    for (i = 0; i < shapes.length; i++) { shapes[i](c); c.fillStyle = fill; c.fill(); }
  }

  /* ---------- poses ---------- */
  function poseOf(name, t, phase) {
    var P = { bob: 0, fL: { x: -6, y: -3.5 }, fR: { x: 6, y: -3.5 }, hL: { x: -18, y: -29 }, hR: { x: 18, y: -29 }, mouth: 'smile', blink: (t % 3.6) > 3.47, sway: 0 };
    var s, c;
    if (name === 'walk') {
      s = Math.sin(phase); c = Math.cos(phase);
      P.bob = -Math.abs(s) * 1.8;
      P.fL = { x: -6 + s * 8, y: -3.5 - Math.max(0, c) * 4 };
      P.fR = { x: 6 - s * 8, y: -3.5 - Math.max(0, -c) * 4 };
      P.hL = { x: -18 - s * 6, y: -29 };
      P.hR = { x: 18 + s * 6, y: -29 };
      P.sway = s * 2.5;
    } else if (name === 'jump') {
      P.fL = { x: -8, y: -11 }; P.fR = { x: 8, y: -7 };
      P.hL = { x: -25, y: -62 }; P.hR = { x: 25, y: -62 };
      P.mouth = 'open'; P.sway = -1.5; P.blink = false;
    } else {
      P.bob = Math.sin(t * 2.4) * 1.1;
      P.hL.y = -29 + Math.sin(t * 2.4 + 1) * 0.8;
      P.hR.y = -29 + Math.sin(t * 2.4 + 1) * 0.8;
    }
    return P;
  }

  /* ---------- parts ---------- */
  function legs(c, k, who, P) {
    var o = k.outline, feet = [P.fL, P.fR], hips = [-6, 6], i, f;
    for (i = 0; i < 2; i++) {
      f = feet[i];
      if (who === 'fabri') limb(c, hips[i], -22, f.x, f.y, 10, i ? k.pants : k.pantsDark, o);
      else limb(c, hips[i], -22, f.x, f.y, 8, k.skin, o);
    }
    for (i = 0; i < 2; i++) {
      f = feet[i];
      if (who === 'fabri') {            // sneakers
        ell(c, f.x + 2, f.y + 0.2, 8.5, 3.9); fo(c, k.shoe, o, 1.5);
        c.beginPath(); c.ellipse(f.x + 2, f.y + 2.6, 8.3, 1.5, 0, 0, TAU); c.fillStyle = k.sole; c.fill();
      } else {                           // white sandals, tan sole
        ell(c, f.x + 2, f.y + 1.6, 8.3, 2.6); fo(c, k.sole, o, 1.4);
        ell(c, f.x + 2.5, f.y + 0.2, 6.6, 2.4); fo(c, k.shoe, o, 1.2);
      }
    }
  }

  function torso(c, k, who) {
    if (who === 'fabri') {
      // slim, slightly tapered tee with a straight hem (no belly)
      c.beginPath(); c.moveTo(-13, -45); c.quadraticCurveTo(-13, -51, -8, -51); c.lineTo(8, -51);
      c.quadraticCurveTo(13, -51, 13, -45); c.lineTo(11, -23); c.lineTo(-11, -23); c.closePath();
      fo(c, k.top, k.outline, 1.7);
      c.fillStyle = k.pantsDark; c.fillRect(-10.8, -22.6, 21.6, 2.4);   // waistband peeking under the hem
    } else {
      rr(c, -13, -51, 26, 29, 9); fo(c, k.top, k.outline, 1.7);
      c.save(); rr(c, -13, -51, 26, 29, 9); c.clip();
      c.fillStyle = k.topShade; c.fillRect(-14, -30, 28, 9);      // soft shade near the hem
      c.restore();
    }
    if (who === 'kathlyn') {                                    // shorts
      rr(c, -13.5, -27, 27, 13, 4.5); fo(c, k.shorts, k.outline, 1.6);
      c.strokeStyle = k.shortsDark; c.lineWidth = 1.2; c.beginPath(); c.moveTo(0, -26); c.lineTo(0, -15); c.stroke();
    }
    c.strokeStyle = k.outline; c.lineWidth = 1.3; c.beginPath();      // collar
    c.moveTo(-4.5, -51); c.quadraticCurveTo(0, -46.5, 4.5, -51); c.stroke();
  }

  function arms(c, k, P) {
    var sides = [[-13, P.hL], [13, P.hR]], i, sx, h, mx, my;
    for (i = 0; i < 2; i++) {
      sx = sides[i][0]; h = sides[i][1];
      mx = sx + (h.x - sx) * 0.4; my = -46 + (h.y + 46) * 0.4;
      limb(c, sx, -46, h.x, h.y, 6, k.skin, k.outline);
      limb(c, sx, -46, mx, my, 8.4, k.sleeve, k.outline);
      ell(c, h.x, h.y + 0.5, 3.8, 3.8); fo(c, k.skin, k.outline, 1.4);
    }
  }

  function backHair(c, k, P) {            // Kathlyn: long hair behind the body
    var sw = P.sway;
    solid(c, [function (c) {
      c.beginPath(); c.moveTo(-26, -80);
      c.bezierCurveTo(-31, -62, -29, -46, -23 + sw, -35);
      c.quadraticCurveTo(0 + sw, -29, 23 + sw, -35);
      c.bezierCurveTo(29, -46, 31, -62, 26, -80); c.closePath();
    }], k.hair, k.outline);
  }

  function head(c, k, who, P, look) {
    // ears
    ell(c, -25, -70, 4, 4.6); fo(c, k.skin, k.outline, 1.4);
    ell(c, 25, -70, 4, 4.6); fo(c, k.skin, k.outline, 1.4);
    // face
    ell(c, 0, -76, 25, 23); fo(c, k.skin, k.outline, 1.8);
    // blush
    c.globalAlpha = (who === 'fabri') ? 0.12 : 0.5; c.fillStyle = k.blush;
    ell(c, -15.5, -62, 4.4, 2.7); c.fill(); ell(c, 15.5, -62, 4.4, 2.7); c.fill(); c.globalAlpha = 1;
    // beard (Fabri): solid short beard from the sideburns along the jaw to a small goatee
    if (who === 'fabri' && k.beard) {
      var tT = Math.asin(-4 / 23);                                  // face edge at y = -80
      c.beginPath();
      c.ellipse(0, -76, 25, 23, 0, tT, Math.PI - tT, false);        // outer edge: right temple -> chin -> left temple
      c.lineTo(-21.2, -80);                                         // inner edge, left side going down
      c.bezierCurveTo(-21.4, -70, -19, -63.6, -14.2, -59.8);
      c.bezierCurveTo(-10.6, -57, -7, -56.4, -4.8, -56);
      c.quadraticCurveTo(-3.6, -56.4, 0, -56.4);                    // goatee top: leaves a little skin under the lip
      c.quadraticCurveTo(3.6, -56.4, 4.8, -56);
      c.bezierCurveTo(7, -56.4, 10.6, -57, 14.2, -59.8);
      c.bezierCurveTo(19, -63.6, 21.4, -70, 21.2, -80);
      c.closePath();
      c.fillStyle = k.beard; c.fill();
      c.lineWidth = 0.9; c.strokeStyle = k.beardLine; c.stroke();
      ell(c, 0, -76, 25, 23); c.lineWidth = 1.8; c.strokeStyle = k.outline; c.stroke();   // re-stroke the face edge
    }
    // eyes
    var ex, ey = -69, ry = P.blink ? 0.9 : 4.4;
    [-9.5, 9.5].forEach(function (x) {
      ex = x + look * 1.5;
      ell(c, ex, ey, 3.2, ry); c.fillStyle = k.outline; c.fill();
      if (!P.blink) { c.fillStyle = '#fff'; c.beginPath(); c.arc(ex + 1, ey - 1.6, 1.2, 0, TAU); c.fill(); }
    });
    // brows
    c.lineCap = 'round';
    if (who === 'fabri') {                                   // thick, straight, a little lower towards the nose
      c.strokeStyle = k.hair; c.lineWidth = 3;
      c.beginPath(); c.moveTo(-14, -78); c.quadraticCurveTo(-9.8, -79.3, -5.4, -77.5); c.stroke();
      c.beginPath(); c.moveTo(5.4, -77.5); c.quadraticCurveTo(9.8, -79.3, 14, -78); c.stroke();
    } else {
      c.strokeStyle = k.hairHi; c.lineWidth = 1.6;
      c.beginPath(); c.moveTo(-13, -75.5); c.quadraticCurveTo(-9.5, -77.5, -6, -75.8); c.stroke();
      c.beginPath(); c.moveTo(6, -75.8); c.quadraticCurveTo(9.5, -77.5, 13, -75.5); c.stroke();
    }
    // nose + mouth
    if (who === 'fabri') {
      ell(c, 0.4, -65.6, 1.5, 1); c.fillStyle = 'rgba(120,60,50,.4)'; c.fill();
      if (P.mouth === 'open') {
        ell(c, 0, -58.4, 2.6, 2.2); c.fillStyle = '#6e2a36'; c.fill();
      } else {
        c.strokeStyle = '#7a3040'; c.lineWidth = 1.4; c.beginPath();
        c.moveTo(-3, -59.4); c.quadraticCurveTo(0, -58.2, 3, -59.4); c.stroke();
      }
      if (k.moustache) {                                     // horseshoe moustache, ends slightly down
        c.beginPath(); c.moveTo(0, -63);
        c.bezierCurveTo(2.8, -63.9, 6.2, -63.2, 7.2, -59.6);
        c.quadraticCurveTo(5.4, -61.6, 0, -61.5);
        c.quadraticCurveTo(-5.4, -61.6, -7.2, -59.6);
        c.bezierCurveTo(-6.2, -63.2, -2.8, -63.9, 0, -63);
        c.closePath(); c.fillStyle = k.hair; c.fill();
        c.lineWidth = 0.8; c.strokeStyle = k.beardLine; c.stroke();
      }
    } else {
      ell(c, 0, -65, 1.2, 0.8); c.fillStyle = 'rgba(120,60,50,.35)'; c.fill();
      if (P.mouth === 'open') {
        ell(c, 0, -60.5, 3, 3.3); c.fillStyle = '#7a3040'; c.fill();
        ell(c, 0, -59.3, 1.8, 1.2); c.fillStyle = '#ff8fa0'; c.fill();
      } else {
        c.strokeStyle = '#7a3040'; c.lineWidth = 1.6; c.beginPath();
        c.moveTo(-3.6, -62); c.quadraticCurveTo(0, -58.4, 3.6, -62); c.stroke();
      }
    }
    // glasses (optional)
    if (k.glasses) {
      c.strokeStyle = '#1d1a24'; c.lineWidth = 1.7;
      c.beginPath(); c.arc(-9.5 + look, ey, 8, 0, TAU); c.stroke();
      c.beginPath(); c.arc(9.5 + look, ey, 8, 0, TAU); c.stroke();
      c.beginPath(); c.moveTo(-1.5 + look, ey - 1); c.lineTo(1.5 + look, ey - 1); c.stroke();
    }
  }

  function frontHairKathlyn(c, k) {
    var cap = function (c) { c.beginPath(); c.ellipse(0, -78, 27, 25, 0, Math.PI, TAU, false); c.closePath(); };
    var left = function (c) {
      c.beginPath(); c.moveTo(0.5, -102);
      c.bezierCurveTo(-12, -99, -27, -92, -27, -76);
      c.lineTo(-27, -66); c.lineTo(-21, -66);
      c.bezierCurveTo(-21, -72, -20, -77, -14, -81);
      c.bezierCurveTo(-8, -84, -3, -91, 0.5, -102); c.closePath();
    };
    var right = function (c) {
      c.beginPath(); c.moveTo(-0.5, -102);
      c.bezierCurveTo(12, -99, 27, -92, 27, -76);
      c.lineTo(27, -66); c.lineTo(21, -66);
      c.bezierCurveTo(21, -72, 20, -77, 14, -81);
      c.bezierCurveTo(8, -84, 3, -91, -0.5, -102); c.closePath();
    };
    var lockL = function (c) { rr(c, -28.5, -72, 7.5, 36, 3.5); };
    var lockR = function (c) { rr(c, 21, -72, 7.5, 36, 3.5); };
    solid(c, [cap, left, right, lockL, lockR], k.hair, k.outline);
    // highlight sheen
    c.strokeStyle = k.hairHi; c.lineWidth = 2; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-20, -90); c.quadraticCurveTo(-13, -97, -5, -97); c.stroke();
    c.beginPath(); c.moveTo(6, -97); c.quadraticCurveTo(13, -97, 20, -90); c.stroke();
    // part line
    c.strokeStyle = k.outline; c.lineWidth = 1.1; c.beginPath(); c.moveTo(0, -102); c.lineTo(0, -97); c.stroke();
    if (k.flower) {                       // hair flower
      var fx = -17, fy = -92, i, a;
      for (i = 0; i < 5; i++) {
        a = i * TAU / 5 - Math.PI / 2;
        ell(c, fx + Math.cos(a) * 5.6, fy + Math.sin(a) * 5.6, 4.4, 4.4); fo(c, k.flowerColor, k.outline, 1.1);
      }
      ell(c, fx, fy, 3, 3); fo(c, k.flowerCenter, k.outline, 1);
    }
  }

  function frontHairFabri(c, k) {
    // wavy, messy top with a point on the forehead; temples covered; ears visible
    var shapes = [];
    function lockShape(x1, y1, x2, y2, w, bend) {          // a soft, slightly curved lock of hair
      shapes.push(function (c) {
        var dx = x2 - x1, dy = y2 - y1, L = Math.sqrt(dx * dx + dy * dy) || 1;
        var ux = dx / L, uy = dy / L, nx = -uy, ny = ux, h = w / 2, r = Math.min(h * 0.55, L * 0.3);
        var mx = (x1 + x2) / 2 + nx * bend, my = (y1 + y2) / 2 + ny * bend;
        c.beginPath();
        c.moveTo(x1 + nx * h, y1 + ny * h);
        c.quadraticCurveTo(mx + nx * h * 0.9, my + ny * h * 0.9, x2 - ux * r + nx * r * 0.9, y2 - uy * r + ny * r * 0.9);
        c.quadraticCurveTo(x2 + ux * r * 0.5, y2 + uy * r * 0.5, x2 - ux * r - nx * r * 0.9, y2 - uy * r - ny * r * 0.9);   // rounded tip
        c.quadraticCurveTo(mx - nx * h * 0.9, my - ny * h * 0.9, x1 - nx * h, y1 - ny * h);
        c.closePath();
      });
    }
    shapes.push(function (c) {                              // base mass
      c.beginPath();
      c.moveTo(-25.8, -73.5);
      c.bezierCurveTo(-28.5, -92, -16, -104.5, 0, -104.5);
      c.bezierCurveTo(16, -104.5, 28.5, -92, 25.8, -73.5);
      c.bezierCurveTo(23.5, -80, 19, -86.5, 12, -89);       // right temple -> forehead
      c.quadraticCurveTo(6, -90.6, 0, -90.4);
      c.quadraticCurveTo(-6, -90.6, -12, -89);
      c.bezierCurveTo(-19, -86.5, -23.5, -80, -25.8, -73.5);
      c.closePath();
    });
    lockShape(0.5, -94, -0.6, -84.5, 9, -1.4);              // fringe: point in the middle of the forehead
    lockShape(-8, -92, -12, -86, 8.5, -1.6);
    lockShape(9, -92.5, 12.2, -86.6, 8.5, 1.6);
    lockShape(-20.5, -86, -24, -75.5, 7.5, -1.2);           // temples
    lockShape(20.5, -86, 24, -75.5, 7.5, 1.2);
    lockShape(-17, -97, -25, -101.5, 10, -1.5);             // messy wavy top (soft, not spiky)
    lockShape(-8, -100, -12, -107, 11, -2);
    lockShape(2, -101, 3, -107.5, 11.5, 2);
    lockShape(11, -99.5, 17, -105, 11, 2);
    lockShape(18.5, -95, 26, -98.5, 9, 1.5);
    lockShape(-23.5, -87, -28.5, -89, 8, -1.2);             // a little width above the ears
    lockShape(23.5, -87, 28.5, -89, 8, 1.2);
    solid(c, shapes, k.hair, k.outline);
    c.strokeStyle = k.hairHi; c.lineWidth = 1.6; c.lineCap = 'round';   // strands
    [[-18, -97, -14, -101.5, 1.5], [-8, -100, -5, -104.5, 1.5], [3, -100.5, 7, -104.5, -1.5], [12, -98, 16, -101.5, -1.5], [-4, -92, 0, -95.5, 1.2]].forEach(function (t) {
      c.beginPath(); c.moveTo(t[0], t[1]);
      c.quadraticCurveTo((t[0] + t[2]) / 2 + t[4], (t[1] + t[3]) / 2, t[2], t[3]); c.stroke();
    });
  }

  /* ---------- public draw ---------- */
  function draw(ctx, who, x, y, o) {
    o = o || {};
    var base = CONFIG[who];
    if (!base) throw new Error('Unknown character: ' + who);
    var k = {}, key;
    for (key in base) k[key] = base[key];
    if (o.overrides) for (key in o.overrides) k[key] = o.overrides[key];

    var s = o.scale || 1, face = o.facing < 0 ? -1 : 1;
    var P = poseOf(o.pose || 'idle', o.t || 0, o.phase || 0);

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s * face, s);
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';

    ctx.fillStyle = 'rgba(0,0,0,.25)'; ell(ctx, 0, 0.8, 17, 4); ctx.fill();   // ground shadow

    legs(ctx, k, who, P);                                                      // lower body does not bob
    ctx.save(); ctx.translate(0, P.bob);
    if (who === 'kathlyn') backHair(ctx, k, P);
    torso(ctx, k, who);
    arms(ctx, k, P);
    head(ctx, k, who, P, 1);
    if (who === 'kathlyn') frontHairKathlyn(ctx, k); else frontHairFabri(ctx, k);
    ctx.restore();

    ctx.restore();
  }

  var api = { draw: draw, CONFIG: CONFIG, HEIGHT: HEIGHT, WIDTH: WIDTH };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.Characters = api;
})(typeof window !== 'undefined' ? window : this);
