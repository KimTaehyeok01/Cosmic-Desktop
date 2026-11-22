// 내장 앰비언트 BGM — Web Audio로 패드·피아노·오르골·벨·드론·빗소리·리버브를 실시간 합성 (음원 파일·저작권 불필요)
(() => {
  // 음 높이는 MIDI 번호. 각 곡은 chords 를 chordSec 마다 넘기며, 있는 레이어(pad/arp/bells/drone/rain)만 연주
  const PRESETS = {
    drift: {
      name: '코스믹 드리프트', desc: '따뜻하고 웅장한 패드 (D장조)', chordSec: 10, drone: 38,
      chords: [[50, 57, 62, 66, 69], [47, 54, 59, 62, 66], [43, 50, 55, 59, 62], [45, 52, 57, 61, 64]],
      pad: { wave: 'sawtooth', cutoff: 900, level: 0.035 },
      bells: { notes: [74, 76, 78, 81, 83, 86], every: [2.5, 5.5] },
    },
    nebula: {
      name: '성운의 노래', desc: '잔잔한 단조와 반짝이는 벨 (A단조)', chordSec: 9, drone: 33,
      chords: [[45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [48, 55, 60, 64, 67], [43, 50, 55, 59, 62]],
      pad: { wave: 'triangle', cutoff: 1500, level: 0.035 },
      bells: { notes: [69, 72, 74, 76, 79, 81, 84], every: [1.5, 3.5] },
    },
    deep: {
      name: '딥 스페이스', desc: '깊고 느린 드론 (D단조)', chordSec: 14, drone: 26,
      chords: [[38, 45, 50, 53, 57], [34, 41, 46, 50, 53]],
      pad: { wave: 'sawtooth', cutoff: 520, level: 0.035 },
      bells: { notes: [62, 65, 69, 72], every: [5, 9] },
    },
    moonpiano: {
      name: '달빛 피아노', desc: '잔잔한 피아노 아르페지오 (F장조)', chordSec: 8,
      chords: [[53, 57, 60, 64, 67], [52, 55, 59, 62, 67], [50, 53, 57, 60, 64], [48, 55, 60, 64, 67]],
      pad: { wave: 'triangle', cutoff: 700, level: 0.018 },
      arp: { voice: 'piano', step: 0.5, pattern: [0, 2, 4, 3, 1, 3, 4, 2], octave: 12, level: 0.11 },
    },
    lullaby: {
      name: '오르골 자장가', desc: '오르골 소리의 느린 자장가 (C장조)', chordSec: 6.4,
      chords: [[48, 55, 60, 64, 67], [45, 52, 57, 60, 64], [41, 48, 53, 57, 60], [43, 50, 55, 59, 62]],
      pad: { wave: 'sine', cutoff: 900, level: 0.02 },
      arp: { voice: 'musicbox', step: 0.4, pattern: [2, 3, 4, 3, 2, 4, 3, 1], octave: 24, level: 0.07 },
    },
    rainy: {
      name: '빗소리 카페', desc: '창밖 빗소리와 따뜻한 피아노 (E♭장조)', chordSec: 9, rain: 0.06,
      chords: [[51, 58, 62, 63, 67], [48, 55, 58, 62, 63], [44, 51, 55, 60, 63], [46, 53, 58, 62, 65]],
      pad: { wave: 'triangle', cutoff: 800, level: 0.02 },
      arp: { voice: 'piano', step: 1.1, pattern: [0, 3, 4, 2], octave: 12, level: 0.09 },
    },
    dawnlake: {
      name: '새벽 호수', desc: '느리게 번지는 맑은 화음 (G장조)', chordSec: 13, drone: 31,
      chords: [[43, 50, 54, 57, 62], [40, 47, 52, 55, 59], [36, 43, 48, 52, 57], [38, 45, 50, 54, 57]],
      pad: { wave: 'triangle', cutoff: 1100, level: 0.03 },
      bells: { notes: [74, 76, 79, 81, 83, 86], every: [4, 8] },
    },
  };

  const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
  const rand = ([a, b]) => a + Math.random() * (b - a);

  function impulse(ctx, seconds, decay) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** decay;
    }
    return buf;
  }

  // 배음(partials)을 겹친 타격음. 피아노는 부드럽고 길게, 오르골은 맑고 짧게 감쇠
  const VOICES = {
    piano: { partials: [['triangle', 1, 1], ['sine', 2, 0.35], ['sine', 3, 0.1]], attack: 0.012, decay: 3.2, cutoff: 2400 },
    musicbox: { partials: [['sine', 1, 1], ['sine', 4, 0.25], ['sine', 6.8, 0.06]], attack: 0.004, decay: 1.8, cutoff: 6000 },
    bell: { partials: [['sine', 1, 1], ['sine', 2.01, 0.3], ['sine', 3.98, 0.08]], attack: 0.02, decay: 4, cutoff: 8000 },
  };

  function strike(ctx, dest, voice, freq, at, level) {
    const v = VOICES[voice];
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(level, at + v.attack);
    env.gain.exponentialRampToValueAtTime(0.0001, at + v.decay);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = v.cutoff;
    env.connect(lp).connect(dest);
    for (const [type, mult, amp] of v.partials) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq * mult;
      const g = ctx.createGain();
      g.gain.value = amp;
      o.connect(g).connect(env);
      o.start(at);
      o.stop(at + v.decay + 0.1);
    }
  }

  function startRain(ctx, dest, level) {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 400;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 6000;
    const g = ctx.createGain();
    g.gain.value = level;
    // 빗줄기 세기가 천천히 오르내리도록
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const depth = ctx.createGain();
    depth.gain.value = level * 0.25;
    lfo.connect(depth).connect(g.gain);
    src.connect(hp).connect(lp).connect(g).connect(dest);
    src.start();
    lfo.start();
  }

  function start(presetId, volume) {
    const p = PRESETS[presetId] || PRESETS.drift;
    const ctx = new AudioContext();
    ctx.resume();

    const master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    const level = (v) => (Math.min(100, Math.max(0, v)) / 100) * 0.9;
    master.gain.linearRampToValueAtTime(level(volume), ctx.currentTime + 3);

    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(ctx, 6, 2.5);
    const wet = ctx.createGain();
    wet.gain.value = 0.6;
    reverb.connect(wet).connect(master);
    const dry = ctx.createGain();
    dry.gain.value = 0.55;
    dry.connect(master);
    const bus = ctx.createGain();
    bus.connect(dry);
    bus.connect(reverb);

    let padIn = null;
    if (p.pad) {
      padIn = ctx.createBiquadFilter();
      padIn.type = 'lowpass';
      padIn.frequency.value = p.pad.cutoff;
      padIn.Q.value = 0.7;
      padIn.connect(bus);
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.05;
      const lfoDepth = ctx.createGain();
      lfoDepth.gain.value = p.pad.cutoff * 0.4;
      lfo.connect(lfoDepth).connect(padIn.frequency);
      lfo.start();
    }

    if (p.drone) {
      const drone = ctx.createOscillator();
      drone.frequency.value = mtof(p.drone);
      const g = ctx.createGain();
      g.gain.value = 0.16;
      drone.connect(g).connect(bus);
      drone.start();
    }

    if (p.rain) startRain(ctx, dry, p.rain);

    let chordIdx = 0;
    const playChord = () => {
      const now = ctx.currentTime;
      const dur = p.chordSec;
      const chord = p.chords[chordIdx % p.chords.length];
      if (padIn) {
        for (const m of chord) {
          for (const detune of [-7, 7]) {
            const o = ctx.createOscillator();
            o.type = p.pad.wave;
            o.frequency.value = mtof(m);
            o.detune.value = detune;
            const g = ctx.createGain();
            g.gain.setValueAtTime(0, now);
            g.gain.linearRampToValueAtTime(p.pad.level, now + dur * 0.35);
            g.gain.setValueAtTime(p.pad.level, now + dur * 0.75);
            g.gain.linearRampToValueAtTime(0, now + dur * 1.35);
            o.connect(g).connect(padIn);
            o.start(now);
            o.stop(now + dur * 1.4);
          }
        }
      }
      if (p.arp) {
        // 화음 구성음을 정해진 순서로 한 음씩 — 사람이 치는 느낌이 나도록 박자를 아주 조금 흔듦
        const count = Math.floor(dur / p.arp.step);
        for (let i = 0; i < count; i++) {
          const m = chord[p.arp.pattern[i % p.arp.pattern.length]] + p.arp.octave;
          const at = now + i * p.arp.step + Math.random() * 0.03;
          strike(ctx, bus, p.arp.voice, mtof(m), at, p.arp.level * (0.8 + Math.random() * 0.25));
        }
      }
      chordIdx++;
    };

    let bellTimer = 0;
    const playBell = () => {
      const notes = p.bells.notes;
      strike(ctx, bus, 'bell', mtof(notes[Math.floor(Math.random() * notes.length)]), ctx.currentTime, 0.06);
      bellTimer = setTimeout(playBell, rand(p.bells.every) * 1000);
    };

    playChord();
    const chordTimer = setInterval(playChord, p.chordSec * 1000);
    if (p.bells) bellTimer = setTimeout(playBell, 2000);

    return {
      setVolume: (v) => master.gain.setTargetAtTime(level(v), ctx.currentTime, 0.3),
      stop: () => {
        clearInterval(chordTimer);
        clearTimeout(bellTimer);
        master.gain.setTargetAtTime(0, ctx.currentTime, 0.4);
        setTimeout(() => ctx.close(), 2000);
      },
    };
  }

  window.CosmicMusic = {
    presets: Object.entries(PRESETS).map(([id, p]) => ({ id, name: p.name, desc: p.desc })),
    start,
  };
})();
