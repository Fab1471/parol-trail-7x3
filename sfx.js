/*
 * sfx.js - tiny sound effects made with the Web Audio API (no audio files, nothing to download).
 * Every sound is a few oscillators or a burst of noise shaped by a volume envelope.
 *   Sfx.begin(), Sfx.lantern(i), Sfx.star(i), Sfx.next(), Sfx.pickup(i), Sfx.win(), Sfx.burst()
 *   Sfx.enabled = false  -> silence (used by the music button)
 * Browsers only allow sound after a tap, so the AudioContext is created lazily on the first effect.
 */
(function () {
  'use strict';
  var ctx = null, master = null;
  var api = { enabled: true };

  function ac() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function hz(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  // one note: type = oscillator shape, delay in seconds, optional glide to another frequency
  function tone(freq, dur, type, vol, delay, glideTo) {
    var c = ac(); if (!c || !api.enabled) return;
    var t0 = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(dur, vol, delay, fromHz, toHz) {
    var c = ac(); if (!c || !api.enabled) return;
    var n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    var src = c.createBufferSource(); src.buffer = buf;
    var f = c.createBiquadFilter(); f.type = 'bandpass'; var t0 = c.currentTime + (delay || 0);
    f.frequency.setValueAtTime(fromHz, t0); f.frequency.exponentialRampToValueAtTime(toHz, t0 + dur); f.Q.value = 0.8;
    var g = c.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t0);
  }

  var PENT = [72, 74, 76, 79, 81, 84, 86];                              // C D E G A C D (pentatonic: always sounds nice)

  api.begin = function () { tone(hz(72), .35, 'triangle', .22, 0); tone(hz(79), .5, 'triangle', .2, .09); tone(hz(84), .7, 'sine', .16, .18); };
  api.lantern = function (i) { var n = PENT[i % 7]; tone(hz(n), 1.1, 'sine', .22, 0); tone(hz(n + 12), .7, 'triangle', .08, .02); tone(hz(n + 19), .5, 'sine', .05, .06); };
  api.star = function (i) { var n = PENT[i % 7] + 12; tone(hz(n), .9, 'sine', .16, 0); tone(hz(n + 7), .6, 'sine', .1, .07); tone(hz(n + 12), .5, 'triangle', .06, .14); noise(.25, .03, 0, 6000, 9000); };
  api.next = function () { tone(hz(84), .12, 'sine', .14, 0, hz(91)); };
  api.pickup = function (i) {                                            // a quick rising arpeggio, higher for each item
    var base = 67 + (i % 7) * 2, shape = [0, 4, 7, 12];
    for (var k = 0; k < shape.length; k++) tone(hz(base + shape[k]), .14, 'square', .07, k * .06);
    tone(hz(base + 24), .35, 'sine', .08, .24);
  };
  api.win = function () {
    var seq = [72, 76, 79, 84, 79, 84, 88];
    for (var k = 0; k < seq.length; k++) tone(hz(seq[k]), k === seq.length - 1 ? .8 : .16, 'square', .08, k * .13);
    tone(hz(60), 1.2, 'triangle', .12, 0);
  };
  api.burst = function () {                                              // firework: a whoosh, a pop, and a little crackle
    noise(.5, .07, 0, 400, 2200); noise(.35, .12, .38, 1800, 300);
    for (var k = 0; k < 6; k++) noise(.05, .04, .45 + Math.random() * .5, 5000, 3000);
    tone(160, .25, 'sine', .14, .38, 60);
  };

  window.Sfx = api;
})();
