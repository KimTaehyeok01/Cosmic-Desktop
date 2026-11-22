// 새 애니메이션 장면들이 함께 쓰는 도구 — 레이어 미리 그리기, 빛번짐, 별, 시드 난수, 부드러운 노이즈, 장면 공통 바람
(() => {
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, k) => a + (b - a) * k;

  // 같은 시드면 같은 배치 — 미리보기와 배경화면이 같은 모습
  function seeded(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function layer(w, h, paint) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    paint(c.getContext('2d'), c.width, c.height);
    return c;
  }

  // rgb: 'r,g,b', a: 중심 불투명도
  function glow(g, x, y, r, rgb, a = 1) {
    if (r <= 0) return;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb},${a})`);
    gr.addColorStop(0.35, `rgba(${rgb},${a * 0.35})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 미리 만든 점광원 스프라이트 — 입자마다 그라디언트를 만들지 않아 빠름
  const spriteCache = new Map();
  function sprite(rgb) {
    if (!spriteCache.has(rgb)) {
      spriteCache.set(rgb, layer(64, 64, (g) => glow(g, 32, 32, 32, rgb, 1)));
    }
    return spriteCache.get(rgb);
  }
  function dot(ctx, x, y, r, rgb, a) {
    ctx.globalAlpha = clamp(a, 0, 1);
    ctx.drawImage(sprite(rgb), x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }

  // 반짝이는 별 (시간 기반이라 상태 없음)
  function starfield(W, H, { density = 5000, s = W / 1920, rng = Math.random, region = [0, 0, 1, 1] } = {}) {
    const [x0, y0, x1, y1] = region;
    const n = Math.floor((W * H * (x1 - x0) * (y1 - y0)) / density);
    const stars = Array.from({ length: n }, () => ({
      x: (x0 + rng() * (x1 - x0)) * W,
      y: (y0 + rng() * (y1 - y0)) * H,
      r: Math.max(0.7, (0.5 + rng() * 1.6) * s),
      ph: rng() * TAU,
      sp: 0.4 + rng() * 1.6,
      tint: rng() < 0.18 ? '190,215,255' : rng() < 0.1 ? '255,220,190' : '245,240,255',
    }));
    return (ctx, t) => {
      for (const st of stars) {
        ctx.globalAlpha = 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(t / 1000 * st.sp + st.ph));
        ctx.fillStyle = `rgb(${st.tint})`;
        ctx.fillRect(st.x, st.y, st.r, st.r);
      }
      ctx.globalAlpha = 1;
    };
  }

  // 부드러운 노이즈: 작은 격자의 난수를 크게 늘려 부드럽게 (옥타브 겹침). 0~255 회색 캔버스
  function softNoise(w, h, cells, rng, octaves = 3) {
    return layer(w, h, (g) => {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, w, h);
      for (let o = 0; o < octaves; o++) {
        const cw = cells * 2 ** o;
        const ch = Math.max(2, Math.round((cw * h) / w));
        const small = layer(cw, ch, (sg) => {
          const img = sg.createImageData(cw, ch);
          for (let i = 0; i < cw * ch; i++) {
            const v = Math.floor(rng() * 255);
            img.data[i * 4] = v; img.data[i * 4 + 1] = v; img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
          }
          sg.putImageData(img, 0, 0);
        });
        g.globalAlpha = 0.6 / (o + 1);
        g.imageSmoothingEnabled = true;
        g.imageSmoothingQuality = 'high';
        g.drawImage(small, 0, 0, w, h);
      }
      g.globalAlpha = 1;
    });
  }

  // 장면 공통 돌풍 세기 (0.3~1.0) — 나무·풀·입자가 같은 박자로 세지고 잦아듦
  const gust = (t) => 0.6 + 0.28 * Math.sin((t / 5300) * TAU) + 0.12 * Math.sin((t / 1700) * TAU + 1.3);

  // 프레임 간 시간(초) 추적기 — 프레임률이 달라도 같은 속도
  function clock() {
    let last = null;
    return (t) => {
      const dt = last === null ? 0 : Math.min(0.1, (t - last) / 1000);
      last = t;
      return dt;
    };
  }

  function register(list) {
    window.CosmicScenes.push(...list);
  }

  window.CosmicKit = { TAU, rand, clamp, lerp, seeded, layer, glow, sprite, dot, starfield, softNoise, gust, clock, register };
})();
