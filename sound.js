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
  let sfxGain = null;
  let musicMasterGain = null;
  let noiseBuffer = null;

  function getContext() {
    try {
      const AudioCtor = global.AudioContext || global.webkitAudioContext;
      if (!AudioCtor) return null;
      if (!audioCtx) {
        audioCtx = new AudioCtor();
        sfxGain = audioCtx.createGain();
        sfxGain.gain.setValueAtTime(0.3, audioCtx.currentTime);
        sfxGain.connect(audioCtx.destination);

        musicMasterGain = audioCtx.createGain();
        musicMasterGain.gain.setValueAtTime(0.2, audioCtx.currentTime);
        let limiter = null;
        try {
          if (typeof audioCtx.createDynamicsCompressor === 'function') {
            limiter = audioCtx.createDynamicsCompressor();
            limiter.threshold.setValueAtTime(-12, audioCtx.currentTime);
            limiter.knee.setValueAtTime(18, audioCtx.currentTime);
            limiter.ratio.setValueAtTime(4, audioCtx.currentTime);
            limiter.attack.setValueAtTime(0.005, audioCtx.currentTime);
            limiter.release.setValueAtTime(0.15, audioCtx.currentTime);
          }
        } catch {
          limiter = null;
        }
        if (limiter) {
          musicMasterGain.connect(limiter);
          limiter.connect(audioCtx.destination);
        } else {
          musicMasterGain.connect(audioCtx.destination);
        }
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
    if (!ctx || !sfxGain) return;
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
        scheduleTone(ctx, sfxGain, {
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
          scheduleTone(ctx, sfxGain, {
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
        scheduleTone(ctx, sfxGain, {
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

  const MUSIC_THEMES = Object.freeze({
    fire: Object.freeze({
      name: 'fire',
      scaleName: 'D Dorian',
      bpm: 66,
      steps: 16,
      stepSec: 60 / 66 / 2,
      loopSec: 16 * (60 / 66 / 2),
      scale: [50, 53, 55, 57, 60, 62, 64, 69],
      bed: 'warm D2 sine/triangle heartbeat pulse and low fire noise',
      grain: 'sparse rising sparks',
      level: 0.85
    }),
    danxia: Object.freeze({
      name: 'danxia',
      scaleName: 'F pentatonic',
      bpm: 48,
      steps: 8,
      stepSec: 1.25,
      loopSec: 10,
      scale: [53, 55, 57, 60, 62, 65, 67, 69],
      bed: 'F3+C4 and G3+D4 slowly crossfading detuned pad',
      grain: 'soft long fifth and ninth overtones',
      level: 0.80
    }),
    desert: Object.freeze({
      name: 'desert',
      scaleName: 'D Phrygian dominant',
      bpm: 72,
      steps: 16,
      stepSec: 60 / 72 / 2,
      loopSec: 16 * (60 / 72 / 2),
      scale: [50, 51, 54, 55, 57, 58, 60, 62],
      bed: 'D2+A2 drone and band-passed sand wind',
      grain: 'soft plucked caravan rhythm',
      level: 0.82
    }),
    forest: Object.freeze({
      name: 'forest',
      scaleName: 'G pentatonic',
      bpm: 56,
      steps: 16,
      stepSec: 60 / 56 / 2,
      loopSec: 16 * (60 / 56 / 2),
      scale: [67, 69, 71, 74, 76, 79],
      bed: 'bamboo-leaf filtered noise and a light G3 air tone',
      grain: 'sparse wooden mallet notes and a soft flute',
      level: 0.78
    }),
    mist: Object.freeze({
      name: 'mist',
      scaleName: 'C Lydian',
      bpm: 50,
      steps: 16,
      stepSec: 0.75,
      loopSec: 12,
      scale: [48, 55, 62, 64, 66, 71, 74],
      bed: 'three-voice detuned C3+G3+D4 pad with slow breathing filter',
      grain: 'occasional water-drop tones',
      level: 0.80
    }),
    deepblue: Object.freeze({
      name: 'deepblue',
      scaleName: 'A Dorian',
      bpm: 50,
      steps: 16,
      stepSec: 0.75,
      loopSec: 12,
      scale: [45, 52, 57, 59, 60, 64, 67],
      bed: 'tidal low-passed noise and A1/A2 sub swells',
      grain: 'sparse rising glissando accents',
      level: 0.86
    }),
    lavender: Object.freeze({
      name: 'lavender',
      scaleName: 'Eb major seventh/ninth',
      bpm: 64,
      steps: 12,
      stepSec: 60 / 64 / 2,
      loopSec: 12 * (60 / 64 / 2),
      scale: [63, 67, 70, 72, 74, 77],
      bed: 'soft Eb3 and C3 sine bed swaying in three',
      grain: 'music-box broken chords',
      level: 0.76
    })
  });

  const MUSIC_SCHEDULER_MS = 100;
  const MUSIC_SCHEDULE_AHEAD_SEC = 0.55;
  const MUSIC_LATE_SEC = 0.12;
  const MUSIC_RESTART_AHEAD_SEC = 0.04;
  let activeTrack = null;
  const fadingTracks = new Set();
  let musicGeneration = 0;

  function midiToFreq(midi) {
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function clampNumber(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function getNoiseBuffer(ctx) {
    if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) return noiseBuffer;
    const sampleRate = ctx.sampleRate;
    const loopSeconds = 4;
    const fadeSeconds = 0.25;
    const loopLength = Math.floor(sampleRate * loopSeconds);
    const fadeLength = Math.floor(sampleRate * fadeSeconds);
    const raw = new Float32Array(loopLength + fadeLength);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < raw.length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      raw[i] = clampNumber(pink, -1, 1);
    }
    const buffer = ctx.createBuffer(1, loopLength, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < loopLength; i++) data[i] = raw[i];
    for (let i = 0; i < fadeLength; i++) {
      const ratio = i / fadeLength;
      data[i] = raw[i] * ratio + raw[loopLength + i] * (1 - ratio);
    }
    noiseBuffer = buffer;
    return buffer;
  }

  function registerNode(track, node) {
    if (node) track.nodes.add(node);
    return node;
  }

  function addOscillator(track, opts) {
    const ctx = track.ctx;
    const start = opts.startTime;
    const osc = registerNode(track, ctx.createOscillator());
    osc.type = opts.type || 'sine';
    osc.frequency.setValueAtTime(opts.freq, start);
    if (opts.detune) osc.detune.setValueAtTime(opts.detune, start);
    const gain = registerNode(track, ctx.createGain());
    gain.gain.setValueAtTime(opts.gain, start);
    let filter = null;
    if (opts.cutoff) {
      filter = registerNode(track, ctx.createBiquadFilter());
      filter.type = opts.filterType || 'lowpass';
      filter.frequency.setValueAtTime(opts.cutoff, start);
      filter.Q.setValueAtTime(opts.q || 0.7, start);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(opts.dest || track.gain);
    osc.start(start);
    return { osc, filter, gain };
  }

  function addNoise(track, opts) {
    const ctx = track.ctx;
    const start = opts.startTime;
    const source = registerNode(track, ctx.createBufferSource());
    source.buffer = getNoiseBuffer(ctx);
    source.loop = true;
    const filter = registerNode(track, ctx.createBiquadFilter());
    filter.type = opts.filterType || 'bandpass';
    filter.frequency.setValueAtTime(opts.frequency, start);
    filter.Q.setValueAtTime(opts.q || 0.8, start);
    const gain = registerNode(track, ctx.createGain());
    gain.gain.setValueAtTime(opts.gain, start);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(opts.dest || track.gain);
    source.start(start);
    return { source, filter, gain };
  }

  function addLfo(track, param, rate, depth, startTime) {
    const ctx = track.ctx;
    const lfo = registerNode(track, ctx.createOscillator());
    lfo.type = 'sine';
    lfo.frequency.setValueAtTime(rate, startTime);
    const amount = registerNode(track, ctx.createGain());
    amount.gain.setValueAtTime(depth, startTime);
    lfo.connect(amount);
    amount.connect(param);
    lfo.start(startTime);
    return { lfo, amount };
  }

  function playTone(track, opts) {
    try {
      const ctx = track.ctx;
      const t0 = opts.when;
      const duration = Math.max(0.08, opts.duration);
      const attack = clampNumber(opts.attack || 0.02, 0.01, duration * 0.6);
      const tEnd = t0 + duration;
      const peak = opts.peak;
      const noteNodes = [];
      const keepNode = node => {
        noteNodes.push(node);
        return node;
      };
      const filter = registerNode(track, ctx.createBiquadFilter());
      keepNode(filter);
      filter.type = opts.filterType || 'lowpass';
      filter.Q.setValueAtTime(opts.q || 0.65, t0);
      filter.frequency.setValueAtTime(Math.max(80, opts.cutoffStart || 2400), t0);
      if (opts.cutoffEnd) {
        filter.frequency.exponentialRampToValueAtTime(
          Math.max(60, opts.cutoffEnd),
          t0 + Math.max(0.03, opts.cutoffSec || duration)
        );
      }

      const amp = registerNode(track, ctx.createGain());
      keepNode(amp);
      amp.gain.setValueAtTime(0.0001, t0);
      amp.gain.linearRampToValueAtTime(peak, t0 + attack);
      amp.gain.exponentialRampToValueAtTime(0.0001, tEnd);
      amp.gain.linearRampToValueAtTime(0, tEnd + 0.02);
      filter.connect(amp);
      amp.connect(track.gain);

      const oscillators = [];
      const makeOsc = (frequency, type, level, detune) => {
        const osc = registerNode(track, ctx.createOscillator());
        keepNode(osc);
        osc.type = type;
        osc.frequency.setValueAtTime(Math.max(20, frequency), t0);
        if (detune) osc.detune.setValueAtTime(detune, t0);
        const oscGain = registerNode(track, ctx.createGain());
        keepNode(oscGain);
        oscGain.gain.setValueAtTime(level, t0);
        osc.connect(oscGain);
        oscGain.connect(filter);
        oscillators.push(osc);
        return osc;
      };

      const base = makeOsc(opts.freq, opts.type || 'sine', 1, opts.detune);
      const partials = opts.partials || [];
      for (let i = 0; i < partials.length; i++) {
        const partial = partials[i];
        makeOsc(
          opts.freq * partial.ratio,
          partial.type || 'sine',
          partial.gain,
          partial.detune || 0
        );
      }

      if (opts.glideTo) {
        base.frequency.exponentialRampToValueAtTime(
          Math.max(20, opts.glideTo),
          t0 + Math.max(0.02, opts.glideSec || 0.35)
        );
      }
      if (opts.vibratoRate && opts.vibratoDepth) {
        const vibrato = ctx.createOscillator();
        const vibratoGain = ctx.createGain();
        keepNode(registerNode(track, vibrato));
        keepNode(registerNode(track, vibratoGain));
        vibrato.type = 'sine';
        vibrato.frequency.setValueAtTime(opts.vibratoRate, t0);
        vibratoGain.gain.setValueAtTime(opts.vibratoDepth, t0);
        vibrato.connect(vibratoGain);
        vibratoGain.connect(base.frequency);
        vibrato.start(t0);
        vibrato.stop(tEnd + 0.05);
      }

      const stopAt = tEnd + 0.05;
      base.onended = function () {
        for (let i = 0; i < noteNodes.length; i++) {
          const node = noteNodes[i];
          track.nodes.delete(node);
          try { node.disconnect(); } catch {}
        }
        noteNodes.length = 0;
      };
      for (let i = 0; i < oscillators.length; i++) {
        oscillators[i].start(t0);
        oscillators[i].stop(stopAt);
      }
    } catch {}
  }

  // 层增益与音粒 peak 按 2026-12 实测标定：总线 RMS ≈ −39 dBFS、峰值 ≤ −24 dBFS（AnalyserNode 于 destination 前采样）。
  function buildAmbient(track, spec, startTime) {
    const ctx = track.ctx;
    if (track.theme === 'fire') {
      const pulse = registerNode(track, ctx.createGain());
      pulse.gain.setValueAtTime(0.59, startTime);
      pulse.connect(track.gain);
      addOscillator(track, { type: 'sine', freq: midiToFreq(38), gain: 0.095, cutoff: 220, dest: pulse, startTime });
      addOscillator(track, { type: 'triangle', freq: midiToFreq(38), gain: 0.032, cutoff: 220, detune: 5, dest: pulse, startTime });
      addOscillator(track, { type: 'sine', freq: midiToFreq(50), gain: 0.016, cutoff: 360, dest: pulse, startTime });
      addLfo(track, pulse.gain, 1.1, 0.15, startTime);
      addNoise(track, { filterType: 'bandpass', frequency: 350, q: 0.75, gain: 0.13, startTime });
      return;
    }

    if (track.theme === 'danxia') {
      const padFilter = registerNode(track, ctx.createBiquadFilter());
      padFilter.type = 'lowpass';
      padFilter.frequency.setValueAtTime(760, startTime);
      padFilter.Q.setValueAtTime(0.55, startTime);
      padFilter.connect(track.gain);
      addLfo(track, padFilter.frequency, 0.07, 320, startTime);

      const low = registerNode(track, ctx.createGain());
      low.gain.setValueAtTime(0.46, startTime);
      low.connect(padFilter);
      const high = registerNode(track, ctx.createGain());
      high.gain.setValueAtTime(0.46, startTime);
      high.connect(padFilter);
      addLfo(track, low.gain, 0.1, 0.39, startTime);
      addLfo(track, high.gain, 0.1, -0.39, startTime);

      addOscillator(track, { type: 'sine', freq: midiToFreq(53), gain: 0.07, detune: 4, dest: low, startTime });
      addOscillator(track, { type: 'triangle', freq: midiToFreq(60), gain: 0.033, detune: -4, dest: low, startTime });
      addOscillator(track, { type: 'sine', freq: midiToFreq(55), gain: 0.07, detune: -4, dest: high, startTime });
      addOscillator(track, { type: 'triangle', freq: midiToFreq(62), gain: 0.033, detune: 4, dest: high, startTime });
      return;
    }

    if (track.theme === 'desert') {
      const bed = registerNode(track, ctx.createGain());
      bed.gain.setValueAtTime(0.60, startTime);
      bed.connect(track.gain);
      addOscillator(track, { type: 'sine', freq: midiToFreq(38), gain: 0.09, cutoff: 280, dest: bed, startTime });
      addOscillator(track, { type: 'sine', freq: midiToFreq(45), gain: 0.06, cutoff: 280, detune: 3, dest: bed, startTime });
      const wind = addNoise(track, { filterType: 'bandpass', frequency: 900, q: 1.4, gain: 0.18, startTime });
      addLfo(track, wind.filter.frequency, 0.11, 280, startTime);
      return;
    }

    if (track.theme === 'forest') {
      const leaves = addNoise(track, { filterType: 'highpass', frequency: 1600, q: 0.5, gain: 0.05, startTime });
      const rustle = registerNode(track, ctx.createBiquadFilter());
      rustle.type = 'bandpass';
      rustle.frequency.setValueAtTime(2200, startTime);
      rustle.Q.setValueAtTime(0.7, startTime);
      leaves.gain.disconnect();
      leaves.filter.disconnect();
      leaves.filter.connect(rustle);
      rustle.connect(leaves.gain);
      leaves.gain.connect(track.gain);
      addLfo(track, rustle.frequency, 0.15, 420, startTime);
      addOscillator(track, { type: 'sine', freq: midiToFreq(55), gain: 0.08, cutoff: 900, startTime });
      return;
    }

    if (track.theme === 'mist') {
      const pad = registerNode(track, ctx.createGain());
      pad.gain.setValueAtTime(0.56, startTime);
      pad.connect(track.gain);
      addLfo(track, pad.gain, 0.05, 0.16, startTime);
      addOscillator(track, { type: 'sine', freq: midiToFreq(48), gain: 0.08, detune: -5, cutoff: 520, dest: pad, startTime });
      addOscillator(track, { type: 'triangle', freq: midiToFreq(55), gain: 0.055, detune: 4, cutoff: 520, dest: pad, startTime });
      addOscillator(track, { type: 'sine', freq: midiToFreq(62), gain: 0.045, detune: -3, cutoff: 520, dest: pad, startTime });
      addOscillator(track, { type: 'triangle', freq: midiToFreq(48) * 2, gain: 0.012, detune: 6, cutoff: 760, dest: pad, startTime });
      return;
    }

    if (track.theme === 'deepblue') {
      const tide = addNoise(track, { filterType: 'lowpass', frequency: 400, q: 0.5, gain: 0.21, startTime });
      addLfo(track, tide.filter.frequency, 0.083, 220, startTime);
      const sub = registerNode(track, ctx.createGain());
      sub.gain.setValueAtTime(0.60, startTime);
      sub.connect(track.gain);
      addLfo(track, sub.gain, 0.083, 0.22, startTime);
      addOscillator(track, { type: 'sine', freq: midiToFreq(33), gain: 0.07, cutoff: 200, dest: sub, startTime });
      addOscillator(track, { type: 'sine', freq: midiToFreq(45), gain: 0.042, cutoff: 220, detune: -3, dest: sub, startTime });
      return;
    }

    if (track.theme === 'lavender') {
      const bed = registerNode(track, ctx.createGain());
      bed.gain.setValueAtTime(0.72, startTime);
      bed.connect(track.gain);
      addLfo(track, bed.gain, 0.533, 0.10, startTime);
      addOscillator(track, { type: 'sine', freq: midiToFreq(51), gain: 0.075, cutoff: 480, dest: bed, startTime });
      addOscillator(track, { type: 'triangle', freq: midiToFreq(48), gain: 0.045, cutoff: 480, detune: 3, dest: bed, startTime });
      addLfo(track, bed.gain, 0.178, 0.11, startTime);
    }
  }

  function scheduleStep(track, spec, step, when) {
    const bar = track.loopCount;
    if (track.theme === 'fire') {
      if (step === 0 || step === 3 || step === 8 || step === 11) {
        playTone(track, {
          freq: midiToFreq(38), type: 'sine', when, attack: 0.045, duration: 0.5,
          peak: 0.24, cutoffStart: 190, cutoffEnd: 150
        });
      }
      const sparks = [
        { step: 5, from: 62, to: 69 },
        { step: 9, from: 65, to: 72 },
        { step: 14, from: 62, to: 69 }
      ];
      for (let i = 0; i < sparks.length; i++) {
        const spark = sparks[i];
        if (step !== spark.step) continue;
        const lift = bar % 2 === 0 ? 0 : 2;
        playTone(track, {
          freq: midiToFreq(spark.from + lift), type: 'sine', when, attack: 0.018, duration: 0.35,
          peak: 0.10, glideTo: midiToFreq(spark.to + lift), glideSec: 0.26,
          cutoffStart: 1800, cutoffEnd: 900, partials: [{ ratio: 2, gain: 0.08 }]
        });
      }
      return;
    }

    if (track.theme === 'danxia') {
      if (step === 1 || step === 4 || step === 6) {
        const pairs = [
          [65, 72],
          [67, 74],
          [69, 76]
        ];
        const pair = pairs[(step + bar) % pairs.length];
        playTone(track, {
          freq: midiToFreq(pair[0]), type: 'sine', when, attack: 0.6, duration: 3.6,
          peak: 0.11, cutoffStart: 1250, cutoffEnd: 720,
          partials: [{ ratio: 2, gain: 0.08 }]
        });
        playTone(track, {
          freq: midiToFreq(pair[1]), type: 'triangle', when: when + 0.08, attack: 0.75, duration: 3.3,
          peak: 0.067, cutoffStart: 1100, cutoffEnd: 600
        });
      }
      return;
    }

    if (track.theme === 'desert') {
      const pattern = {
        0: [50, 0.25],
        2: [54, 0.13],
        3: [55, 0.10],
        6: [57, 0.18],
        8: [60, 0.21],
        10: [58, 0.13],
        11: [55, 0.11],
        12: [54, 0.17],
        14: [50, 0.16]
      };
      const hit = pattern[step];
      if (hit) {
        playTone(track, {
          freq: midiToFreq(hit[0] + (bar % 2)), type: 'triangle', when, attack: 0.022,
          duration: 0.38, peak: hit[1], cutoffStart: 2100, cutoffEnd: 480, cutoffSec: 0.22,
          filterType: 'lowpass', partials: [{ ratio: 2, gain: 0.06 }]
        });
      }
      return;
    }

    if (track.theme === 'forest') {
      const mallets = { 2: 79, 7: 81, 12: 83 };
      if (mallets[step]) {
        playTone(track, {
          freq: midiToFreq(mallets[step] + (bar % 2 === 1 ? -2 : 0)), type: 'sine', when,
          attack: 0.012, duration: 0.45, peak: 0.09,
          cutoffStart: 2300, cutoffEnd: 1050,
          partials: [{ ratio: 3, gain: 0.12 }, { ratio: 2, gain: 0.04 }]
        });
      }
      if (step === 4 && bar % 2 === 0) {
        playTone(track, {
          freq: midiToFreq(bar % 4 === 0 ? 74 : 76), type: 'sine', when,
          attack: 0.25, duration: 1.6, peak: 0.07,
          cutoffStart: 1700, cutoffEnd: 1200,
          vibratoRate: 4.5, vibratoDepth: 1.4,
          partials: [{ ratio: 2, gain: 0.05 }]
        });
      }
      return;
    }

    if (track.theme === 'mist') {
      const drops = { 2: 74, 6: 79, 9: 86, 13: 90 };
      if (drops[step]) {
        playTone(track, {
          freq: midiToFreq(drops[step]), type: 'sine', when,
          attack: 0.012, duration: 0.75, peak: 0.17,
          glideTo: midiToFreq(drops[step] + 1.5), glideSec: 0.035,
          cutoffStart: 3000, cutoffEnd: 1800,
          partials: [{ ratio: 2, gain: 0.035 }]
        });
      }
      return;
    }

    if (track.theme === 'deepblue') {
      const glides = { 1: [64, 69], 6: [67, 74], 11: [64, 69] };
      if (glides[step]) {
        const glide = glides[step];
        playTone(track, {
          freq: midiToFreq(glide[0]), type: 'sine', when,
          attack: 0.22, duration: 1.8, peak: 0.10,
          glideTo: midiToFreq(glide[1]), glideSec: 0.45,
          cutoffStart: 1300, cutoffEnd: 650,
          partials: [{ ratio: 2, gain: 0.06, type: 'triangle' }]
        });
      }
      return;
    }

    if (track.theme === 'lavender') {
      const pattern = { 0: 63, 2: 67, 3: 70, 5: 72, 6: 74, 8: 77, 9: 74, 11: 70 };
      if (pattern[step]) {
        playTone(track, {
          freq: midiToFreq(pattern[step]), type: 'sine', when,
          attack: 0.012, duration: 1.1, peak: 0.15,
          cutoffStart: 2200, cutoffEnd: 1100, cutoffSec: 0.4,
          partials: [{ ratio: 2, gain: 0.18 }, { ratio: 3, gain: 0.05 }]
        });
      }
    }
  }

  function stopScheduler(track) {
    if (track.schedulerId !== null) {
      clearInterval(track.schedulerId);
      track.schedulerId = null;
    }
  }

  function startScheduler(track, spec) {
    const tick = () => {
      if (track.stopped || track.ended) return;
      const ctx = track.ctx;
      try {
        if (track.nextStepTime < ctx.currentTime - MUSIC_LATE_SEC) {
          const skipped = Math.max(1, Math.round((ctx.currentTime + MUSIC_RESTART_AHEAD_SEC - track.nextStepTime) / spec.stepSec));
          const nextIndex = (track.stepIndex + skipped) % spec.steps;
          track.loopCount += Math.floor((track.stepIndex + skipped) / spec.steps);
          track.stepIndex = nextIndex;
          track.nextStepTime = ctx.currentTime + MUSIC_RESTART_AHEAD_SEC;
        }
        const horizon = ctx.currentTime + MUSIC_SCHEDULE_AHEAD_SEC;
        while (track.nextStepTime < horizon) {
          scheduleStep(track, spec, track.stepIndex, track.nextStepTime);
          track.nextStepTime += spec.stepSec;
          track.stepIndex += 1;
          if (track.stepIndex >= spec.steps) {
            track.stepIndex = 0;
            track.loopCount += 1;
          }
        }
      } catch {}
    };
    tick();
    track.schedulerId = setInterval(tick, MUSIC_SCHEDULER_MS);
  }

  function createTrack(theme, startTime, fadeInSec) {
    const ctx = getContext();
    if (!ctx || !musicMasterGain) return null;
    const spec = MUSIC_THEMES[theme];
    const track = {
      ctx,
      theme,
      spec,
      nodes: new Set(),
      gain: null,
      schedulerId: null,
      cleanupTimer: null,
      stepIndex: 0,
      loopCount: 0,
      nextStepTime: startTime,
      stopped: false,
      fading: false,
      ended: false
    };
    try {
      track.gain = registerNode(track, ctx.createGain());
      track.gain.gain.setValueAtTime(0.0001, ctx.currentTime);
      track.gain.gain.setValueAtTime(0.0001, startTime);
      track.gain.gain.linearRampToValueAtTime(
        spec.level,
        startTime + Math.max(0.05, fadeInSec)
      );
      track.gain.connect(musicMasterGain);
      buildAmbient(track, spec, startTime);
      startScheduler(track, spec);
      return track;
    } catch {
      destroyTrack(track);
      return null;
    }
  }

  function destroyTrack(track) {
    if (!track || track.ended) return;
    track.ended = true;
    track.stopped = true;
    stopScheduler(track);
    if (track.cleanupTimer !== null) {
      clearTimeout(track.cleanupTimer);
      track.cleanupTimer = null;
    }
    track.nodes.forEach(node => {
      try {
        if (typeof node.stop === 'function') node.stop();
      } catch {}
      try { node.disconnect(); } catch {}
    });
    track.nodes.clear();
    fadingTracks.delete(track);
    if (activeTrack === track) activeTrack = null;
  }

  function fadeTrack(track, fadeOutSec) {
    if (!track || track.ended) return;
    track.stopped = true;
    stopScheduler(track);
    const ctx = track.ctx;
    const duration = Math.max(0.02, fadeOutSec);
    const now = ctx.currentTime;
    const gain = track.gain.gain;
    try {
      if (typeof gain.cancelAndHoldAtTime === 'function') {
        gain.cancelAndHoldAtTime(now);
      } else {
        const current = Math.max(0.0001, gain.value);
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(current, now);
      }
    } catch {
      try {
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(Math.max(0.0001, gain.value), now);
      } catch {}
    }
    try {
      gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.02, duration - 0.02));
      gain.linearRampToValueAtTime(0, now + duration);
    } catch {}
    track.fading = true;
    fadingTracks.add(track);
    if (track.cleanupTimer !== null) clearTimeout(track.cleanupTimer);
    track.cleanupTimer = setTimeout(() => destroyTrack(track), (duration + 0.08) * 1000);
  }

  function runWhenContextReady(generation, renderFn) {
    const ctx = getContext();
    if (!ctx || !musicMasterGain) return;
    if (ctx.state === 'running') {
      renderFn();
      return;
    }
    if (ctx.state === 'closed') return;
    try {
      const resumed = ctx.resume();
      if (resumed && typeof resumed.then === 'function') {
        resumed.then(() => {
          if (generation === musicGeneration) renderFn();
        }).catch(() => {});
      } else if (generation === musicGeneration) {
        renderFn();
      }
    } catch {}
  }

  function startMusic(theme, opts = {}) {
    if (!MUSIC_THEMES[theme]) return;
    const generation = ++musicGeneration;
    const fadeInSec = clampNumber(Number(opts.fadeInSec) || 0.75, 0.05, 12);
    const delaySec = clampNumber(Number(opts.delaySec) || 0, 0, 12);
    const oldTrack = activeTrack;
    activeTrack = null;
    if (oldTrack) fadeTrack(oldTrack, 0.16);
    runWhenContextReady(generation, () => {
      if (generation !== musicGeneration) return;
      const ctx = getContext();
      if (!ctx) return;
      const track = createTrack(theme, ctx.currentTime + 0.02 + delaySec, fadeInSec);
      if (track) activeTrack = track;
    });
  }

  function switchMusic(theme, opts = {}) {
    if (!MUSIC_THEMES[theme]) return;
    if (activeTrack && activeTrack.theme === theme && !activeTrack.fading) return;
    const generation = ++musicGeneration;
    const fadeOutSec = clampNumber(Number(opts.fadeOutSec) || 0.45, 0.02, 12);
    const fadeInSec = clampNumber(Number(opts.fadeInSec) || 0.65, 0.05, 12);
    const oldTrack = activeTrack;
    activeTrack = null;
    if (oldTrack) fadeTrack(oldTrack, fadeOutSec);
    runWhenContextReady(generation, () => {
      if (generation !== musicGeneration) return;
      const ctx = getContext();
      if (!ctx) return;
      const track = createTrack(theme, ctx.currentTime + 0.02, fadeInSec);
      if (track) activeTrack = track;
    });
  }

  function stopMusic(opts = {}) {
    ++musicGeneration;
    const fadeOutSec = clampNumber(Number(opts.fadeOutSec) || 0.3, 0.02, 12);
    if (activeTrack) {
      const track = activeTrack;
      activeTrack = null;
      fadeTrack(track, fadeOutSec);
    }
    fadingTracks.forEach(track => {
      if (!track.fading) fadeTrack(track, fadeOutSec);
    });
  }

  function getMusicState() {
    return {
      playing: Boolean(activeTrack && !activeTrack.ended),
      theme: activeTrack && !activeTrack.ended ? activeTrack.theme : null
    };
  }

  const api = Object.freeze({
    unlock: unlock,
    playStart: playStart,
    playFinish: playFinish,
    startMusic: startMusic,
    switchMusic: switchMusic,
    stopMusic: stopMusic,
    getMusicState: getMusicState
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
