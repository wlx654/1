/* ═══════════════════════════════════════════════════════════════
   威风锣鼓 · 声场引擎
   All percussion is synthesised live with the Web Audio API.
   No recordings, no samples, no external audio files.
   Exposes window.WeifengSound
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';

  var AC = window.AudioContext || window.webkitAudioContext;

  function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }

  var Sound = {
    ctx: null,
    master: null,
    reverbSend: null,
    convolver: null,
    compressor: null,
    noiseBuffer: null,
    supported: !!AC,
    enabled: false,
    _initialising: false,

    _init: function () {
      if (this.ctx || !this.supported) return this.ctx;
      var ctx;
      try { ctx = new AC(); } catch (e) { this.supported = false; return null; }
      this.ctx = ctx;

      // master gain → gentle bus compressor → speakers
      var master = ctx.createGain();
      master.gain.value = 0.0001;
      this.master = master;

      var compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -15;
      compressor.knee.value = 22;
      compressor.ratio.value = 5;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.24;
      this.compressor = compressor;
      master.connect(compressor);
      compressor.connect(ctx.destination);

      // shared synthetic reverb (short, warm hall)
      var len = Math.floor(ctx.sampleRate * 1.9);
      var impulse = ctx.createBuffer(2, len, ctx.sampleRate);
      for (var ch = 0; ch < 2; ch++) {
        var data = impulse.getChannelData(ch);
        for (var i = 0; i < len; i++) {
          var t = i / len;
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.8) * (1 - t * 0.35);
        }
      }
      var convolver = ctx.createConvolver();
      convolver.buffer = impulse;
      var wet = ctx.createGain();
      wet.gain.value = 0.23;
      convolver.connect(wet);
      wet.connect(master);
      var send = ctx.createGain();
      send.gain.value = 0.34;
      send.connect(convolver);
      this.reverbSend = send;
      this.convolver = convolver;

      // reusable noise buffer
      var nlen = Math.floor(ctx.sampleRate * 1.5);
      var nb = ctx.createBuffer(1, nlen, ctx.sampleRate);
      var nd = nb.getChannelData(0);
      for (var j = 0; j < nlen; j++) nd[j] = Math.random() * 2 - 1;
      this.noiseBuffer = nb;

      return ctx;
    },

    _ensure: function () {
      if (!this.supported) return null;
      var ctx = this._init();
      if (!ctx) return null;
      if (ctx.state === 'suspended') {
        try { ctx.resume(); } catch (e) {}
      }
      return ctx;
    },

    /** Enable or disable the master output. Must be called from a user gesture. */
    setEnabled: function (on) {
      if (on) {
        var ctx = this._ensure();
        if (!ctx) return false;
        this.enabled = true;
        var now = ctx.currentTime;
        try {
          this.master.gain.cancelScheduledValues(now);
          this.master.gain.setValueAtTime(Math.max(this.master.gain.value, 0.0001), now);
          this.master.gain.exponentialRampToValueAtTime(0.85, now + 0.08);
        } catch (e) {}
        return true;
      }
      this.enabled = false;
      if (this.ctx && this.master) {
        var t = this.ctx.currentTime;
        try {
          this.master.gain.cancelScheduledValues(t);
          this.master.gain.setValueAtTime(Math.max(this.master.gain.value, 0.0001), t);
          this.master.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
        } catch (e) {}
      }
      return false;
    },

    toggle: function () { return this.setEnabled(!this.enabled); },

    _out: function (pan) {
      var ctx = this.ctx;
      var node;
      if (ctx.createStereoPanner) {
        node = ctx.createStereoPanner();
        node.pan.value = clamp(pan || 0, -1, 1);
      } else {
        node = ctx.createGain();
      }
      node.connect(this.master);
      if (this.reverbSend) node.connect(this.reverbSend);
      return node;
    },

    _noise: function (when, dur, peak, filterType, freq, q, pan) {
      var ctx = this.ctx;
      var src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      var filter = ctx.createBiquadFilter();
      filter.type = filterType || 'bandpass';
      filter.frequency.value = freq || 2000;
      if (q) filter.Q.value = q;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), when + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      var out = this._out(pan || 0);
      src.connect(filter);
      filter.connect(g);
      g.connect(out);
      src.start(when);
      src.stop(when + dur + 0.05);
    },

    _tone: function (when, type, f0, f1, dur, peak, pan) {
      var ctx = this.ctx;
      var osc = ctx.createOscillator();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(f0, 20), when);
      if (f1 && f1 !== f0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(f1, 20), when + dur * 0.72);
      }
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), when + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
      var out = this._out(pan || 0);
      osc.connect(g);
      g.connect(out);
      osc.start(when);
      osc.stop(when + dur + 0.06);
    },

    /* ── The four voices ───────────────────────────────────── */

    drum: function (when, vel) {
      var ctx = this.ctx; if (!ctx) return;
      var t = when || ctx.currentTime;
      var v = typeof vel === 'number' ? vel : 1;
      var pan = 0;

      // low thump with a quick pitch drop
      var osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(152 + Math.random() * 8, t);
      osc.frequency.exponentialRampToValueAtTime(46, t + 0.24);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.92 * v, t + 0.007);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.46);
      var out = this._out(pan);
      osc.connect(g); g.connect(out);
      osc.start(t); osc.stop(t + 0.55);

      // woody body
      var o2 = ctx.createOscillator();
      o2.type = 'triangle';
      o2.frequency.setValueAtTime(236, t);
      o2.frequency.exponentialRampToValueAtTime(92, t + 0.16);
      var g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.0001, t);
      g2.gain.exponentialRampToValueAtTime(0.34 * v, t + 0.006);
      g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      o2.connect(g2); g2.connect(out);
      o2.start(t); o2.stop(t + 0.26);

      // stick attack
      this._noise(t, 0.09, 0.32 * v, 'lowpass', 1700, 0.7, pan);
    },

    gong: function (when, vel) {
      var ctx = this.ctx; if (!ctx) return;
      var t = when || ctx.currentTime;
      var v = typeof vel === 'number' ? vel : 1;
      var pan = -0.24;
      // inharmonic brass partials, long shimmering decay
      var partials = [
        [128, 0.185, 3.0], [193, 0.16, 2.7], [262, 0.125, 2.35], [339, 0.088, 2.05],
        [431, 0.062, 1.75], [548, 0.048, 1.45], [692, 0.035, 1.22], [882, 0.026, 1.02],
        [1146, 0.018, 0.85], [1510, 0.012, 0.68]
      ];
      var out = this._out(pan);
      for (var i = 0; i < partials.length; i++) {
        var p = partials[i];
        var osc = ctx.createOscillator();
        osc.type = 'sine';
        var f = p[0] * (1 + (Math.random() - 0.5) * 0.009);
        osc.frequency.setValueAtTime(f * 1.007, t);
        osc.frequency.exponentialRampToValueAtTime(f * 0.992, t + p[2] * 0.8);
        var g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(p[1] * v, t + 0.01 + i * 0.002);
        g.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
        osc.connect(g); g.connect(out);
        osc.start(t); osc.stop(t + p[2] + 0.08);
      }
      // mallet strike
      this._noise(t, 0.1, 0.24 * v, 'bandpass', 1900, 0.9, pan);
      this._tone(t, 'sine', 94, 74, 0.36, 0.2 * v, pan);
    },

    nao: function (when, vel) {
      var ctx = this.ctx; if (!ctx) return;
      var t = when || ctx.currentTime;
      var v = typeof vel === 'number' ? vel : 1;
      var pan = 0.27;
      var out = this._out(pan);

      // the big wash of two bronze plates
      var src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      var bp = ctx.createBiquadFilter();
      bp.type = 'bandpass'; bp.frequency.value = 1850; bp.Q.value = 0.7;
      var hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 780;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.3 * v, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.11 * v, t + 0.35);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.05);
      src.connect(bp); bp.connect(hp); hp.connect(g); g.connect(out);
      src.start(t); src.stop(t + 1.12);

      // metallic ring tones
      var partials = [[537, 0.105, 0.9], [742, 0.085, 0.8], [1018, 0.065, 0.7], [1396, 0.048, 0.58], [1831, 0.034, 0.48], [2390, 0.022, 0.38]];
      for (var i = 0; i < partials.length; i++) {
        var q = partials[i];
        this._tone(t, 'sine', q[0] * 1.009, q[0] * 0.994, q[2], q[1] * v, pan);
      }
    },

    cha: function (when, vel) {
      var ctx = this.ctx; if (!ctx) return;
      var t = when || ctx.currentTime;
      var v = typeof vel === 'number' ? vel : 1;
      var pan = 0.4;

      var src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      var hp = ctx.createBiquadFilter();
      hp.type = 'highpass'; hp.frequency.value = 3900;
      var bp = ctx.createBiquadFilter();
      bp.type = 'peaking'; bp.frequency.value = 6500; bp.Q.value = 0.8; bp.gain.value = 5;
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.34 * v, t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
      var out = this._out(pan);
      src.connect(hp); hp.connect(bp); bp.connect(g); g.connect(out);
      src.start(t); src.stop(t + 0.29);

      var partials = [[2110, 0.055, 0.25], [3080, 0.04, 0.22], [4280, 0.03, 0.18], [5610, 0.02, 0.14]];
      for (var i = 0; i < partials.length; i++) {
        var q = partials[i];
        this._tone(t, 'sine', q[0] * 1.01, q[0] * 0.997, q[2], q[1] * v, pan);
      }
      this._noise(t, 0.07, 0.16 * v, 'bandpass', 3100, 1.2, pan);
    },

    /* ── Public helpers ────────────────────────────────────── */

    trigger: function (name, when, vel) {
      if (!this.supported) return false;
      if (!this._ensure()) return false;
      var t = when || this.ctx.currentTime;
      switch (name) {
        case 'drum': this.drum(t, vel); break;
        case 'gong': this.gong(t, vel); break;
        case 'nao': this.nao(t, vel); break;
        case 'cha': this.cha(t, vel); break;
        default: return false;
      }
      return true;
    },

    /** A single full-ensemble hit for the hero drum. */
    heroHit: function (when, strength) {
      if (!this.supported) return false;
      if (!this._ensure()) return false;
      var t = when || this.ctx.currentTime;
      var s = typeof strength === 'number' ? strength : 1;
      this.drum(t, 1.02 * s);
      this.gong(t + 0.004, 0.46 * s);
      this.nao(t + 0.008, 0.42 * s);
      this.cha(t + 0.01, 0.34 * s);
      return true;
    },

    /** Three escalating strokes: used by 击鼓开场. Returns beat offsets (ms). */
    heroRoll: function () {
      if (!this.supported) { return null; }
      if (!this._ensure()) return null;
      var t = this.ctx.currentTime + 0.03;
      this.drum(t, 0.8); this.gong(t + 0.004, 0.26);
      this.drum(t + 0.17, 0.72); this.nao(t + 0.172, 0.32); this.cha(t + 0.176, 0.3);
      this.drum(t + 0.36, 1.06); this.gong(t + 0.364, 0.58); this.nao(t + 0.37, 0.44); this.cha(t + 0.372, 0.42);
      return [0, 170, 360, 900];
    },

    /** A short two-bar ensemble passage for "四器合鸣". Returns duration (ms). */
    ensemble: function (bpm) {
      if (!this.supported) return 0;
      if (!this._ensure()) return 0;
      var tempo = bpm || 110;
      var step = 60 / tempo / 4;
      var start = this.ctx.currentTime + 0.05;
      var twoBars = step * 32;
      var pattern = {
        drum: [0, 3, 6, 8, 11, 14, 16, 19, 22, 24, 27, 30, 31],
        gong: [0, 4, 8, 12, 16, 20, 24, 28],
        nao: [2, 6, 10, 14, 18, 22, 26, 30],
        cha: [1, 2, 5, 7, 9, 10, 13, 15, 17, 18, 21, 23, 25, 26, 29, 31]
      };
      var names = ['drum', 'gong', 'nao', 'cha'];
      for (var n = 0; n < names.length; n++) {
        var name = names[n];
        var steps = pattern[name];
        for (var i = 0; i < steps.length; i++) {
          var s = steps[i];
          var vel = name === 'drum' ? (s === 31 ? 1.1 : s % 8 === 0 ? 0.96 : 0.76)
            : name === 'gong' ? (s === 0 ? 0.82 : 0.62)
            : name === 'nao' ? (s === 31 ? 0.72 : 0.56)
            : (s % 4 === 3 ? 0.52 : 0.4);
          this.trigger(name, start + s * step, vel);
        }
      }
      return Math.ceil((twoBars + 1.2) * 1000);
    },

    /** A single rhythmic accent for drawing a fortune lot. */
    fortuneRoll: function () {
      if (!this.supported) return null;
      if (!this._ensure()) return null;
      var t = this.ctx.currentTime + 0.03;
      this.drum(t, 0.78); this.cha(t + 0.01, 0.3);
      this.drum(t + 0.14, 0.68); this.nao(t + 0.142, 0.34);
      this.drum(t + 0.3, 1.02); this.gong(t + 0.305, 0.56); this.nao(t + 0.31, 0.45); this.cha(t + 0.315, 0.4);
      return 900;
    }
  };

  window.WeifengSound = Sound;
})();
