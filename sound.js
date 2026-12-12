(function (global) {
  'use strict';

  const NOTES = {
    C5: 523.25,
    D5: 587.33,
    E5: 659.25,
    G5: 783.99,
    A5: 880.0,
    D6: 1174.66
  };

  let audioCtx = null;
  let masterGain = null;

  function getContext() {
    try {
      const AudioCtor = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtor) return null;
      if (!audioCtx) {
        audioCtx = new AudioCtor();
        masterGain = audioCtx.createGain();
        masterGain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        masterGain.connect(audioCtx.destination);
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function unlock() {
    const ctx = getContext();
    if (!ctx) return false;
    if (ctx.state === 'suspended') {
      try {
        const res = ctx.resume();
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {}
    }
    return true;
  }

  function withContext(renderFn) {
    const ctx = getContext();
    if (!ctx || !masterGain) return;
    const run = () => {
      try {
        if (ctx.state === 'running') renderFn(ctx, ctx.currentTime + 0.01);
      } catch {}
    };
    if (ctx.state === 'running') {
      run();
    } else if (ctx.state === 'suspended') {
      try {
        const res = ctx.resume();
        if (res && typeof res.then === 'function') {
          res.then(run).catch(() => {});
        } else {
          run();
        }
      } catch {}
    }
  }

  function scheduleTone(ctx, dest, opts) {
    const t0 = opts.startTime;
    const attack = opts.attack;
    const decay = opts.decay || 0;
    const sustainRatio = opts.sustainRatio || 0;
    const tEnd = t0 + opts.duration;
    const peak = opts.peak;

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.setValueAtTime(0.7, t0);
    filter.frequency.setValueAtTime(opts.cutoffStart, t0);
    filter.frequency.exponentialRampToValueAtTime(Math.max(200, opts.cutoffEnd), tEnd);

    const noteGain = ctx.createGain();
    noteGain.gain.setValueAtTime(0.0001, t0);
    noteGain.gain.linearRampToValueAtTime(peak, t0 + attack);
    if (decay > 0 && sustainRatio > 0 && t0 + attack + decay < tEnd) {
      noteGain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak * sustainRatio), t0 + attack + decay);
    }
    noteGain.gain.exponentialRampToValueAtTime(0.0001, tEnd);
    noteGain.gain.linearRampToValueAtTime(0, tEnd + 0.015);

    filter.connect(noteGain);
    noteGain.connect(dest);

    const nodesToClean = [filter, noteGain];
    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(opts.freq, t0);
    osc1.connect(filter);
    nodesToClean.push(osc1);

    const oscs = [osc1];

    if (opts.h2Gain > 0) {
      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc2.type = opts.h2Type || 'sine';
      osc2.frequency.setValueAtTime(opts.freq * 2, t0);
      g2.gain.setValueAtTime(opts.h2Gain, t0);
      osc2.connect(g2);
      g2.connect(filter);
      nodesToClean.push(osc2, g2);
      oscs.push(osc2);
    }

    if (opts.h3Gain > 0) {
      const osc3 = ctx.createOscillator();
      const g3 = ctx.createGain();
      osc3.type = 'sine';
      osc3.frequency.setValueAtTime(opts.freq * 3, t0);
      g3.gain.setValueAtTime(opts.h3Gain, t0);
      osc3.connect(g3);
      g3.connect(filter);
      nodesToClean.push(osc3, g3);
      oscs.push(osc3);
    }

    const stopTime = tEnd + 0.03;
    osc1.onended = function () {
      for (let i = 0; i < nodesToClean.length; i++) {
        try { nodesToClean[i].disconnect(); } catch {}
      }
    };

    for (let i = 0; i < oscs.length; i++) {
      oscs[i].start(t0);
      oscs[i].stop(stopTime);
    }
  }

  function playStart() {
    withContext(function (ctx, now) {
      const sequence = [
        { freq: NOTES.C5, offset: 0.0, duration: 0.28, peak: 0.42 },
        { freq: NOTES.G5, offset: 0.11, duration: 0.34, peak: 0.46 }
      ];
      for (let i = 0; i < sequence.length; i++) {
        const item = sequence[i];
        scheduleTone(ctx, masterGain, {
          freq: item.freq,
          startTime: now + item.offset,
          attack: 0.012,
          decay: 0.06,
          sustainRatio: 0.48,
          duration: item.duration,
          peak: item.peak,
          h2Type: 'sine',
          h2Gain: 0.22,
          h3Gain: 0.06,
          cutoffStart: 2800,
          cutoffEnd: 1800
        });
      }
    });
  }

  function playFinish(phase) {
    withContext(function (ctx, now) {
      if (phase === 'warmup' || phase === 'rest') {
        const sequence = [
          { freq: NOTES.D5, offset: 0.0, duration: 0.78, peak: 0.44 },
          { freq: NOTES.A5, offset: 0.13, duration: 0.82, peak: 0.42 },
          { freq: NOTES.D6, offset: 0.27, duration: 0.83, peak: 0.38 }
        ];
        for (let i = 0; i < sequence.length; i++) {
          const item = sequence[i];
          scheduleTone(ctx, masterGain, {
            freq: item.freq,
            startTime: now + item.offset,
            attack: 0.014,
            decay: 0.1,
            sustainRatio: 0.44,
            duration: item.duration,
            peak: item.peak,
            h2Type: 'sine',
            h2Gain: 0.26,
            h3Gain: 0.07,
            cutoffStart: 3000,
            cutoffEnd: 1700
          });
        }
        return;
      }

      const focusSequence = [
        { freq: NOTES.C5, offset: 0.0, duration: 1.35, peak: 0.42 },
        { freq: NOTES.E5, offset: 0.14, duration: 1.35, peak: 0.38 },
        { freq: NOTES.G5, offset: 0.28, duration: 1.35, peak: 0.36 },
        { freq: NOTES.D6, offset: 0.44, duration: 1.36, peak: 0.34 }
      ];
      for (let i = 0; i < focusSequence.length; i++) {
        const item = focusSequence[i];
        scheduleTone(ctx, masterGain, {
          freq: item.freq,
          startTime: now + item.offset,
          attack: 0.018,
          decay: 0.16,
          sustainRatio: 0.42,
          duration: item.duration,
          peak: item.peak,
          h2Type: 'triangle',
          h2Gain: 0.24,
          h3Gain: 0.08,
          cutoffStart: 2600,
          cutoffEnd: 1450
        });
      }
    });
  }

  const api = Object.freeze({
    unlock: unlock,
    playStart: playStart,
    playFinish: playFinish
  });

  try {
    Object.defineProperty(global, 'FocusSound', {
      value: api,
      writable: false,
      configurable: false,
      enumerable: true
    });
  } catch {
    if (!global.FocusSound) global.FocusSound = api;
  }
})(window);
