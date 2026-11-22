// 우주 애니메이션 장면 — 블랙홀 9종(회전·흡입), 혜성·유성·소행성(이동), 은하·펄서·초신성·쌍성·행성 등
(() => {
  const { TAU, rand, clamp, lerp, seeded, layer, glow, dot, starfield, softNoise, clock, register } = window.CosmicKit;

  // 화면 크기에 비례한 입자 수 (미리보기처럼 작은 캔버스는 적게)
  const count = (W, H, per, min, max) => Math.round(clamp((W * H) / per, min, max));

  // 어두운 우주 배경 + 성운 빛 (미리 그린 레이어)
  function spaceBg(W, H, base, hazes) {
    return layer(W, H, (g) => {
      g.fillStyle = base;
      g.fillRect(0, 0, W, H);
      for (const [x, y, r, rgb, a] of hazes) glow(g, x * W, y * H, r * Math.max(W, H), rgb, a);
    });
  }

  // ───────── 빛줄기 원반 텍스처 — 정면에서 본 원반을 미리 그려 두고 매 프레임 돌리고 눌러 기울임 ─────────
  // inner·outer: 반지름(텍스처 반폭 비율), spiral: 빛줄기가 안쪽으로 감기는 정도 (돌리면 빨려 드는 느낌)
  function diskTexture(D, inner, outer, pal, rng, { spiral = 0.12, streaks = 1400, base = 0.55 } = {}) {
    const c = D / 2;
    const tex = layer(D, D, (g) => {
      const fill = g.createRadialGradient(c, c, inner * c, c, c, outer * c);
      fill.addColorStop(0, `rgba(${pal[0]},${base})`);
      fill.addColorStop(0.35, `rgba(${pal[1]},${base * 0.55})`);
      fill.addColorStop(1, `rgba(${pal[2]},0)`);
      g.fillStyle = fill;
      g.beginPath();
      g.arc(c, c, outer * c, 0, TAU);
      g.arc(c, c, inner * c, 0, TAU, true);
      g.fill();
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      for (let i = 0; i < streaks; i++) {
        const k = rng() ** 1.6;
        const r = (inner + (outer - inner) * k) * c;
        const a = rng() * TAU;
        const len = 0.3 + rng() * 1.4;
        g.strokeStyle = `rgba(${k < 0.25 ? pal[0] : k < 0.6 ? pal[1] : pal[2]},${(0.05 + 0.3 * (1 - k) * rng()).toFixed(3)})`;
        g.lineWidth = Math.max(0.6, (0.5 + rng() * 2.2) * (D / 900));
        g.beginPath();
        for (let j = 0; j <= 14; j++) {
          const th = a + (len * j) / 14;
          const rr = r * (1 - spiral * (len * j) / 14);
          if (rr < inner * c * 0.9) break;
          const x = c + Math.cos(th) * rr;
          const y = c + Math.sin(th) * rr;
          if (j) g.lineTo(x, y); else g.moveTo(x, y);
        }
        g.stroke();
      }
      // 안팎 가장자리를 부드럽게 — 다른 속도로 도는 고리끼리 겹쳐도 이음매가 안 보이게
      g.globalCompositeOperation = 'destination-in';
      const edge = g.createRadialGradient(c, c, inner * c * 0.92, c, c, outer * c);
      edge.addColorStop(0, 'rgba(0,0,0,0)');
      edge.addColorStop(0.12, 'rgba(0,0,0,1)');
      edge.addColorStop(0.75, 'rgba(0,0,0,1)');
      edge.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = edge;
      g.fillRect(0, 0, D, D);
    });
    // 빛번짐: 흐린 사본을 더해 빛나는 느낌
    const bloom = layer(D, D, (g) => {
      g.filter = `blur(${Math.max(1, D * 0.012)}px)`;
      g.drawImage(tex, 0, 0);
    });
    return { tex, bloom };
  }

  // 원반 고리 여러 겹 — 안쪽일수록 빠르게 (케플러 회전). 텍스처는 최대 1400px 로 만들고 늘려 그림
  function diskRings(R, bands, pal, rng, opts) {
    return bands.map(([a, b, n]) => {
      const outerPx = R * b;
      const D = Math.round(clamp(outerPx * 2, 64, 1400));
      const t = diskTexture(D, a / b, 1, pal, rng, { streaks: n, ...opts });
      return { ...t, size: outerPx * 2, w: 1.4 * ((a + b) / 2) ** -1.5 };
    });
  }

  function drawRings(ctx, rings, t, spin, bloomA = 0.8) {
    for (const ring of rings) {
      ctx.save();
      ctx.rotate((t / 1000) * ring.w * spin);
      ctx.drawImage(ring.tex, -ring.size / 2, -ring.size / 2, ring.size, ring.size);
      ctx.globalAlpha = bloomA;
      ctx.drawImage(ring.bloom, -ring.size / 2, -ring.size / 2, ring.size, ring.size);
      ctx.restore();
    }
  }

  // ───────── 원반형 블랙홀 (설정으로 5종) ─────────
  // tilt: 원반 납작함(작을수록 옆에서 본 모습), lens: 원반 뒤쪽 빛이 블랙홀을 감싸 휘어 보이는 고리,
  // jets: 극 방향 제트, inflow: 빨려 들어가는 입자 속도
  function diskHole(o) {
    return (ctx, W, H) => {
      const s = W / 1920;
      const rng = seeded(o.seed);
      const cx = W * o.x;
      const cy = H * o.y;
      const R = Math.min(W, H) * o.r;
      const sq = o.tilt;
      const bg = spaceBg(W, H, o.base, o.hazes);
      const stars = starfield(W, H, { density: 4200, s, rng });
      const pal = o.palette;
      const rings = diskRings(R, o.bands || [[1.25, 2.1, 1400], [1.9, 3.2, 1300], [2.9, 4.8, 1000]], pal, rng, { spiral: o.spiral ?? 0.12 });
      const lens = o.lens ? diskRings(R, [[1.06, 1.6, 1100]], pal, rng, { spiral: 0.03, base: 0.45 })[0] : null;
      // 빨려 드는 빛 알갱이 — 원반 위를 나선으로 돌다 지평선에서 사라짐
      const n = count(W, H, 9000, 40, 260);
      const spawn = (p, outer) => {
        p.d = R * (outer ? 4 + rng() * 0.6 : 1.3 + rng() * 3.3);
        p.a = rng() * TAU;
        p.c = rng();
        return p;
      };
      const parts = Array.from({ length: n }, () => spawn({}, false));
      const jets = [];
      const tick = clock();

      const half = (front, fn) => {
        ctx.save();
        ctx.beginPath();
        if (front) ctx.rect(0, cy, W, H - cy); else ctx.rect(0, 0, W, cy);
        ctx.clip();
        fn();
        ctx.restore();
      };
      const disk = (t, front) => half(front, () => {
        ctx.globalCompositeOperation = 'lighter';
        ctx.translate(cx, cy);
        ctx.scale(1, sq);
        drawRings(ctx, rings, t, o.spin);
      });
      const particles = (front) => {
        ctx.globalCompositeOperation = 'lighter';
        for (const p of parts) {
          if ((Math.sin(p.a) >= 0) !== front) continue;
          const k = clamp((p.d / R - 1.1) / 3.5, 0, 1);
          dot(ctx, cx + Math.cos(p.a) * p.d, cy + Math.sin(p.a) * p.d * sq, (3 + 4 * (1 - k)) * s + 1, pal[k < 0.4 ? 0 : 1], 0.5 * clamp((p.d / R - 1.05) / 0.3, 0, 1));
        }
        ctx.globalCompositeOperation = 'source-over';
      };

      return (t) => {
        const dt = tick(t);
        ctx.drawImage(bg, 0, 0);
        stars(ctx, t);
        ctx.save();
        if (o.roll) {
          ctx.translate(cx, cy);
          ctx.rotate(o.roll);
          ctx.translate(-cx, -cy);
        }
        for (const p of parts) {
          p.a += o.spin * 1.4 * (R / p.d) ** 1.5 * dt;
          p.d -= o.inflow * R * (R / p.d) * dt;
          if (p.d < R * 1.05) spawn(p, true);
        }
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, cx, cy, R * 4.5, pal[1], 0.18);
        ctx.globalCompositeOperation = 'source-over';
        disk(t, false);
        particles(false);
        if (lens) {
          // 렌즈 고리: 위쪽은 원반 뒤 빛이 휘어 밝게, 아래쪽은 가늘고 어둡게
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.translate(cx, cy);
          ctx.beginPath();
          ctx.rect(-R * 2, -R * 2, R * 4, R * 2);
          ctx.clip();
          drawRings(ctx, [lens], t, o.spin * 0.6, 0.55);
          ctx.restore();
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.translate(cx, cy);
          ctx.beginPath();
          ctx.rect(-R * 2, 0, R * 4, R * 2);
          ctx.clip();
          ctx.globalAlpha = 0.55;
          ctx.scale(0.97, 0.9);
          drawRings(ctx, [lens], t, -o.spin * 0.6, 0.6);
          ctx.restore();
        }
        // 사건의 지평선 + 광자 고리
        ctx.fillStyle = '#000';
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, TAU);
        ctx.fill();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = `rgba(${pal[0]},0.9)`;
        ctx.lineWidth = Math.max(1, 1.6 * s);
        ctx.beginPath();
        ctx.arc(cx, cy, R * 1.015, 0, TAU);
        ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
        disk(t, true);
        particles(true);

        if (o.jets) {
          // 양극으로 뿜어져 나가는 제트 — 맥동하며 나옴
          const pulse = 0.7 + 0.3 * Math.sin(t / 600);
          ctx.globalCompositeOperation = 'lighter';
          for (const dir of [-1, 1]) {
            const gr = ctx.createLinearGradient(cx, cy, cx, cy + dir * H * 0.6);
            gr.addColorStop(0, `rgba(${pal[0]},${(0.4 * pulse).toFixed(2)})`);
            gr.addColorStop(1, `rgba(${pal[1]},0)`);
            ctx.fillStyle = gr;
            ctx.beginPath();
            ctx.moveTo(cx - R * 0.08, cy);
            ctx.lineTo(cx - R * 0.16, cy + dir * H * 0.6);
            ctx.lineTo(cx + R * 0.16, cy + dir * H * 0.6);
            ctx.lineTo(cx + R * 0.08, cy);
            ctx.fill();
          }
          for (let i = 0; i < 3; i++) {
            const dir = Math.random() < 0.5 ? -1 : 1;
            jets.push({ x: cx + rand(-1, 1) * R * 0.06, y: cy, vx: rand(-0.08, 0.08) * R, vy: dir * R * rand(2.5, 3.5), life: 0 });
          }
          for (let i = jets.length - 1; i >= 0; i--) {
            const j = jets[i];
            j.life += dt;
            j.x += j.vx * dt;
            j.y += j.vy * dt;
            if (j.life > 2) { jets.splice(i, 1); continue; }
            dot(ctx, j.x, j.y, R * 0.05 * (1 + j.life), pal[0], 0.5 * (1 - j.life / 2));
          }
          ctx.globalCompositeOperation = 'source-over';
        }
        ctx.restore();
      };
    };
  }

  const holes = [
    {
      id: 'bh-gargantua', name: '가르강튀아', desc: '빛을 휘감으며 도는 황금빛 강착원반',
      o: { seed: 11, x: 0.5, y: 0.5, r: 0.11, tilt: 0.12, lens: true, spin: 0.9, inflow: 0.08, base: '#030202',
        hazes: [[0.5, 0.5, 0.35, '90,50,20', 0.25]], palette: ['255,244,220', '255,180,90', '210,90,40'] },
    },
    {
      id: 'bh-violet', name: '보랏빛 사건의 지평선', desc: '보라 성운 속에서 소용돌이치는 블랙홀',
      o: { seed: 23, x: 0.58, y: 0.48, r: 0.1, tilt: 0.42, roll: -0.35, lens: true, spin: 1, inflow: 0.08, base: '#05020e',
        hazes: [[0.3, 0.3, 0.5, '110,50,190', 0.3], [0.75, 0.7, 0.4, '40,60,170', 0.25]], palette: ['240,230,255', '185,130,255', '100,70,230'] },
    },
    {
      id: 'bh-crimson', name: '붉은 블랙홀', desc: '기울어진 채 타오르는 붉은 원반',
      o: { seed: 37, x: 0.45, y: 0.52, r: 0.09, tilt: 0.28, roll: 0.3, lens: true, spin: 0.85, inflow: 0.08, base: '#060102',
        hazes: [[0.45, 0.5, 0.45, '140,25,25', 0.25]], palette: ['255,230,200', '255,110,60', '170,25,35'] },
    },
    {
      id: 'bh-vortex', name: '블랙홀 소용돌이', desc: '나선을 그리며 빨려 들어가는 빛의 강',
      o: { seed: 41, x: 0.5, y: 0.5, r: 0.07, tilt: 0.9, spiral: 0.45, spin: 1.4, inflow: 0.25, base: '#020208',
        bands: [[1.15, 2.4, 1600], [2.1, 4, 1500], [3.5, 6.5, 1300]],
        hazes: [[0.5, 0.5, 0.4, '60,80,200', 0.3]], palette: ['235,245,255', '120,170,255', '150,80,240'] },
    },
    {
      id: 'bh-quasar', name: '퀘이사 제트', desc: '양극으로 뿜어져 나오는 빛의 제트',
      o: { seed: 53, x: 0.5, y: 0.52, r: 0.08, tilt: 0.2, lens: true, jets: true, spin: 1.1, inflow: 0.1, base: '#010208',
        hazes: [[0.5, 0.5, 0.45, '50,90,180', 0.3]], palette: ['240,250,255', '140,200,255', '90,110,230'] },
    },
  ].map((h) => ({ id: h.id, name: h.name, desc: h.desc, kind: 'space', create: diskHole(h.o) }));

  // 작은 원반 블랙홀 하나 그리기 (쌍둥이·조석 붕괴 장면 공용): 뒤쪽 원반 → 지평선 → 앞쪽 원반
  function smallHole(ctx, x, y, R, sq, rings, t, spin, pal, s) {
    const part = (front) => {
      ctx.save();
      ctx.beginPath();
      if (front) ctx.rect(x - R * 8, y, R * 16, R * 8); else ctx.rect(x - R * 8, y - R * 8, R * 16, R * 8);
      ctx.clip();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(x, y);
      ctx.scale(1, sq);
      drawRings(ctx, rings, t, spin);
      ctx.restore();
    };
    ctx.globalCompositeOperation = 'lighter';
    glow(ctx, x, y, R * 3.5, pal[1], 0.2);
    ctx.globalCompositeOperation = 'source-over';
    part(false);
    ctx.fillStyle = '#000';
    ctx.beginPath();
    ctx.arc(x, y, R, 0, TAU);
    ctx.fill();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(${pal[0]},0.9)`;
    ctx.lineWidth = Math.max(1, 1.5 * s);
    ctx.beginPath();
    ctx.arc(x, y, R * 1.03, 0, TAU);
    ctx.stroke();
    ctx.globalCompositeOperation = 'source-over';
    part(true);
  }

  // ───────── 쌍둥이 블랙홀 — 서로 돌며 중력파 고리를 퍼뜨림 ─────────
  function binaryHoles(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(61);
    const cx = W * 0.5; const cy = H * 0.5;
    const R = Math.min(W, H) * 0.045;
    const sep = R * 3.6;
    const pal = ['255,240,215', '255,170,95', '200,90,60'];
    const bg = spaceBg(W, H, '#02030a', [[0.5, 0.5, 0.5, '40,70,140', 0.3]]);
    const stars = starfield(W, H, { density: 4200, s, rng });
    const rings = [0, 1].map(() => diskRings(R, [[1.2, 2.2, 700], [2, 3.4, 600]], pal, rng, { spiral: 0.15 }));
    const waves = [];
    let nextWave = 0;
    return (t) => {
      ctx.drawImage(bg, 0, 0);
      stars(ctx, t);
      const phi = (t / 9000) * TAU;
      const hp = [0, 1].map((i) => {
        const a = phi + i * Math.PI;
        return { i, x: cx + Math.cos(a) * sep, y: cy + Math.sin(a) * sep * 0.4, z: Math.sin(a) };
      });
      if (t > nextWave) {
        nextWave = t + 1100;
        waves.push({ born: t });
      }
      ctx.lineWidth = Math.max(1, 2 * s);
      for (let i = waves.length - 1; i >= 0; i--) {
        const age = (t - waves[i].born) / 1000;
        if (age > 6) { waves.splice(i, 1); continue; }
        const r = sep + age * R * 6;
        ctx.strokeStyle = `rgba(150,190,255,${(0.25 * (1 - age / 6)).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * 0.45, 0, 0, TAU);
        ctx.stroke();
      }
      for (const h of hp.sort((a, b) => a.z - b.z)) smallHole(ctx, h.x, h.y, R, 0.3, rings[h.i], t, 1.3, pal, s);
    };
  }

  // ───────── 별을 찢어 삼키는 블랙홀 (조석 붕괴) ─────────
  function tidalHole(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(71);
    const cx = W * 0.55; const cy = H * 0.52;
    const R = Math.min(W, H) * 0.06;
    const sq = 0.5;
    const pal = ['255,245,235', '255,160,150', '220,110,210'];
    const bg = spaceBg(W, H, '#03020a', [[0.55, 0.52, 0.4, '120,60,160', 0.25], [0.2, 0.25, 0.3, '40,70,150', 0.2]]);
    const stars = starfield(W, H, { density: 4200, s, rng });
    const rings = diskRings(R, [[1.15, 2, 900], [1.8, 3.2, 700]], pal, rng, { spiral: 0.2 });
    const max = count(W, H, 1400, 200, 1500);
    const parts = [];
    const tick = clock();
    return (t) => {
      const dt = tick(t);
      ctx.drawImage(bg, 0, 0);
      stars(ctx, t);
      // 별은 블랙홀 주위를 크게 돌며 블랙홀 쪽 표면이 뜯겨 나감
      const sa = (t / 14000) * TAU;
      const sd = R * (5.2 + 0.8 * Math.sin(sa * 0.5));
      const sx = cx + Math.cos(sa) * sd;
      const sy = cy + Math.sin(sa) * sd * sq;
      for (let i = 0; i < 4 && parts.length < max; i++) {
        parts.push({ d: sd - R * rand(0.25, 0.55), a: sa + rand(-0.05, 0.05), c: Math.random() });
      }
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.a += 1.6 * (R / p.d) ** 1.5 * dt;
        p.d -= 0.35 * R * (R / p.d) ** 0.5 * dt;
        if (p.d < R * 1.6) parts.splice(i, 1);
      }
      const stream = (front) => {
        ctx.globalCompositeOperation = 'lighter';
        for (const p of parts) {
          if ((Math.sin(p.a) >= 0) !== front) continue;
          const k = clamp((p.d / R - 1.6) / 4, 0, 1);
          ctx.globalAlpha = 0.55 * (0.4 + 0.6 * (1 - k));
          ctx.fillStyle = `rgb(${k < 0.35 ? pal[0] : k < 0.7 ? pal[1] : pal[2]})`;
          const z = (2.2 - k) * s + 0.8;
          ctx.fillRect(cx + Math.cos(p.a) * p.d, cy + Math.sin(p.a) * p.d * sq, z, z);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      };
      const star = () => {
        ctx.globalCompositeOperation = 'lighter';
        glow(ctx, sx, sy, R * 1.8, '255,225,170', 0.9);
        dot(ctx, sx, sy, R * 0.5, '255,255,240', 1);
        ctx.globalCompositeOperation = 'source-over';
      };
      const starFront = Math.sin(sa) >= 0;
      stream(false);
      if (!starFront) star();
      smallHole(ctx, cx, cy, R, sq, rings, t, 1.2, pal, s);
      stream(true);
      if (starFront) star();
    };
  }

  // ───────── 은하 중심 블랙홀 — 별들이 궤도를 그리며 돌고 잔상을 남김 ─────────
  function galacticCore(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(83);
    const cx = W * 0.5; const cy = H * 0.5;
    const U = Math.min(W, H);
    const bg = spaceBg(W, H, '#050304', [[0.5, 0.5, 0.55, '160,110,60', 0.35], [0.5, 0.5, 0.2, '255,200,140', 0.3]]);
    const stars = starfield(W, H, { density: 2600, s, rng });
    const orbits = Array.from({ length: 16 }, () => ({
      a: U * (0.08 + rng() * 0.32), e: 0.3 + rng() * 0.6, rot: rng() * TAU, tilt: 0.25 + rng() * 0.75,
      ph: rng() * TAU, c: rng() < 0.5 ? '200,225,255' : '255,235,200',
    }));
    for (const o of orbits) o.period = 9000 * (o.a / (U * 0.2)) ** 1.5;
    // 케플러 운동: 이심 이상(E)을 뉴턴법으로 풀어 근점에서 빨라지는 궤도
    const pos = (o, t) => {
      const M = (t / o.period) * TAU + o.ph;
      let E = M;
      for (let i = 0; i < 5; i++) E -= (E - o.e * Math.sin(E) - M) / (1 - o.e * Math.cos(E));
      const x = o.a * (Math.cos(E) - o.e);
      const y = o.a * Math.sqrt(1 - o.e * o.e) * Math.sin(E) * o.tilt;
      return [cx + x * Math.cos(o.rot) - y * Math.sin(o.rot), cy + x * Math.sin(o.rot) + y * Math.cos(o.rot)];
    };
    const pal = ['255,240,215', '255,180,110', '210,100,60'];
    const r = U * 0.035;
    const rings = diskRings(r, [[1.2, 2.4, 800], [2.1, 4, 700]], pal, rng, { spiral: 0.2 });
    return (t) => {
      ctx.drawImage(bg, 0, 0);
      stars(ctx, t);
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const o of orbits) {
        // 전체 궤도는 옅게, 지나온 길은 점점 옅어지는 빛 꼬리로
        ctx.strokeStyle = `rgba(${o.c},0.07)`;
        ctx.lineWidth = Math.max(1, s);
        ctx.beginPath();
        for (let k = 0; k <= 60; k++) {
          const [x, y] = pos(o, (k / 60) * o.period - o.ph / TAU * o.period);
          if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y);
        }
        ctx.stroke();
        let prev = pos(o, t);
        for (let k = 1; k <= 24; k++) {
          const cur = pos(o, t - k * o.period * 0.006);
          ctx.strokeStyle = `rgba(${o.c},${(0.5 * (1 - k / 24)).toFixed(3)})`;
          ctx.lineWidth = Math.max(1, 2.4 * s * (1 - k / 30));
          ctx.beginPath();
          ctx.moveTo(prev[0], prev[1]);
          ctx.lineTo(cur[0], cur[1]);
          ctx.stroke();
          prev = cur;
        }
        const [x, y] = pos(o, t);
        dot(ctx, x, y, 9 * s + 2, o.c, 1);
      }
      ctx.globalCompositeOperation = 'source-over';
      smallHole(ctx, cx, cy, r, 0.35, rings, t, 1.2, pal, s);
    };
  }

  // ───────── 웜홀 — 회전하며 빨려 드는 빛의 터널 ─────────
  function wormhole(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(97);
    const cx = W * 0.5; const cy = H * 0.5;
    const Rmax = Math.hypot(W, H) * 0.62;
    const Rmin = Math.min(W, H) * 0.03;
    const span = Math.log(Rmax / Rmin);
    const n = count(W, H, 2600, 120, 900);
    const parts = Array.from({ length: n }, () => ({ a: rng() * TAU, z: rng(), c: rng() }));
    const tick = clock();
    // 터널 깊이 z(0 안쪽 ~ 1 바깥) → 화면 반지름, 터널이 휘어 보이게 중심을 조금씩 흔듦
    const ringAt = (z, t) => ({
      r: Rmin * Math.exp(z * span),
      x: cx + Math.sin(z * 4 + t / 3000) * Rmin * 3 * (1 - z),
      y: cy + Math.cos(z * 3 + t / 3700) * Rmin * 2 * (1 - z),
    });
    return (t) => {
      const dt = tick(t);
      ctx.fillStyle = '#03020a';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      // 터널 벽 고리 — 안쪽에서 생겨 바깥으로 흘러나감 (우리가 빨려 드는 느낌)
      const rings = 26;
      for (let k = 0; k < rings; k++) {
        const z = ((k / rings) + t / 9000) % 1;
        const g = ringAt(z, t);
        const a = Math.sin(z * Math.PI) * 0.22;
        ctx.strokeStyle = `rgba(${k % 3 === 0 ? '200,140,255' : k % 3 === 1 ? '120,180,255' : '255,160,220'},${a.toFixed(3)})`;
        ctx.lineWidth = Math.max(1, g.r * 0.025);
        ctx.beginPath();
        ctx.ellipse(g.x, g.y, g.r, g.r * 0.88, z * 3 + t / 4000, 0, TAU);
        ctx.stroke();
      }
      // 벽을 따라 나선으로 흐르는 빛 알갱이
      for (const p of parts) {
        p.z += 0.11 * dt;
        p.a += 0.9 * dt;
        if (p.z > 1) { p.z = 0; p.a = rng() * TAU; }
        const g = ringAt(p.z, t);
        const g2 = ringAt(Math.max(0, p.z - 0.03), t);
        ctx.strokeStyle = `rgba(${p.c < 0.5 ? '210,190,255' : '170,220,255'},${(Math.sin(p.z * Math.PI) * 0.8).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, g.r * 0.012);
        ctx.beginPath();
        ctx.moveTo(g2.x + Math.cos(p.a - 0.03) * g2.r, g2.y + Math.sin(p.a - 0.03) * g2.r * 0.88);
        ctx.lineTo(g.x + Math.cos(p.a) * g.r, g.y + Math.sin(p.a) * g.r * 0.88);
        ctx.stroke();
      }
      // 터널 끝 — 다른 우주의 빛
      const end = ringAt(0, t);
      glow(ctx, end.x, end.y, Rmin * 6, '170,210,255', 0.7 + 0.15 * Math.sin(t / 800));
      glow(ctx, end.x, end.y, Rmin * 1.8, '255,255,255', 1);
      ctx.globalCompositeOperation = 'source-over';
    };
  }

  // ───────── 혜성 (여러 장면에서 씀) — 머리가 하늘을 가로지르고 태양 반대쪽으로 꼬리 ─────────
  function makeComet(W, H, { from, to, period, sun, scale = 1 }) {
    const s = (W / 1920) * scale;
    const ion = [];
    const dust = [];
    const tick = clock();
    return (ctx, t) => {
      const dt = tick(t);
      const u = (t % period) / period;
      const hx = lerp(from[0], to[0], u) * W;
      const hy = (lerp(from[1], to[1], u) + Math.sin(u * Math.PI) * 0.06) * H;
      const tx = hx - sun[0] * W; const ty = hy - sun[1] * H;
      const tl = Math.hypot(tx, ty) || 1;
      const dx = tx / tl; const dy = ty / tl;
      if (u > 0.01 && u < 0.99) {
        for (let i = 0; i < 4; i++) {
          ion.push({ x: hx, y: hy, vx: dx * rand(260, 420) * s + rand(-8, 8) * s, vy: dy * rand(260, 420) * s + rand(-8, 8) * s, life: 0, max: rand(1.4, 2.2) });
          dust.push({ x: hx, y: hy, vx: dx * rand(40, 110) * s + rand(-14, 14) * s, vy: dy * rand(40, 110) * s + rand(-14, 14) * s, life: 0, max: rand(2.5, 4) });
        }
      }
      ctx.globalCompositeOperation = 'lighter';
      for (const [list, rgb, size] of [[dust, '255,225,170', 9], [ion, '140,190,255', 6]]) {
        for (let i = list.length - 1; i >= 0; i--) {
          const p = list[i];
          p.life += dt;
          if (p.life > p.max) { list.splice(i, 1); continue; }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          const k = p.life / p.max;
          dot(ctx, p.x, p.y, size * s * (1 + k * 2), rgb, 0.22 * (1 - k));
        }
      }
      if (u > 0.005 && u < 0.995) {
        glow(ctx, hx, hy, 40 * s, '190,230,255', 0.55);
        dot(ctx, hx, hy, 7 * s + 1, '255,255,255', 1);
      }
      ctx.globalCompositeOperation = 'source-over';
    };
  }

  function cometPass(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(101);
    const bg = spaceBg(W, H, '#03050d', [[0.95, 0.05, 0.4, '255,200,140', 0.15], [0.3, 0.7, 0.5, '40,60,130', 0.2]]);
    const stars = starfield(W, H, { density: 3000, s, rng });
    const comet = makeComet(W, H, { from: [1.12, 0.12], to: [-0.15, 0.62], period: 26000, sun: [1.35, -0.4], scale: 1.5 });
    return (t) => {
      ctx.drawImage(bg, 0, 0);
      stars(ctx, t);
      comet(ctx, t);
    };
  }

  // ───────── 유성우 — 복사점에서 사방으로 쏟아지는 유성 ─────────
  function meteorShower(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(113);
    const rx = W * 0.78; const ry = H * 0.14;
    const sky = layer(W, H, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#020414');
      gr.addColorStop(0.75, '#0c1838');
      gr.addColorStop(1, '#1d2a4a');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      // 은하수 띠: 띠 중심에 몰린 별 무리 + 빛구름 + 가운데 어두운 먼지 띠
      g.save();
      g.translate(W * 0.5, H * 0.45);
      g.rotate(-0.5);
      const gauss = () => (rng() + rng() + rng() - 1.5) / 1.5;
      const bw = H * 0.16;
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 70; i++) {
        glow(g, (rng() - 0.5) * W * 1.5, gauss() * bw * 0.6, bw * (0.4 + rng() * 0.8), rng() < 0.5 ? '120,120,210' : rng() < 0.5 ? '210,160,200' : '230,210,180', 0.07);
      }
      for (let i = 0; i < (W * H) / 260; i++) {
        g.globalAlpha = 0.25 + rng() * 0.6;
        g.fillStyle = rng() < 0.2 ? '#ffe8d0' : '#dfe6ff';
        const z = (rng() < 0.05 ? 1.8 : 0.9) * (W / 1920) + 0.3;
        g.fillRect((rng() - 0.5) * W * 1.5, gauss() * bw, z, z);
      }
      g.globalAlpha = 1;
      g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 320; i++) {
        const x = (rng() - 0.5) * W * 1.5;
        glow(g, x, Math.sin(x / W * 6) * bw * 0.15 + gauss() * bw * 0.08, bw * (0.2 + rng() * 0.25), '4,6,18', 0.16);
      }
      g.restore();
      // 지평선 산 실루엣
      g.fillStyle = '#04060c';
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W; x += W / 60) g.lineTo(x, H * (0.86 - 0.05 * Math.sin(x / W * 7 + 1) - 0.03 * Math.sin(x / W * 19) - rng() * 0.01));
      g.lineTo(W, H);
      g.fill();
    });
    const stars = starfield(W, H, { density: 2400, s, rng, region: [0, 0, 1, 0.85] });
    const meteors = [];
    let next = 0;
    const tick = clock();
    return (t) => {
      const dt = tick(t);
      ctx.drawImage(sky, 0, 0);
      stars(ctx, t);
      if (t > next) {
        next = t + rand(120, 500);
        const ang = rand(1.75, 3.6);
        const off = rand(0.03, 0.25) * W;
        meteors.push({ x: rx + Math.cos(ang) * off, y: ry + Math.sin(ang) * off * 0.6 + rand(0, 0.05) * H, vx: Math.cos(ang), vy: Math.abs(Math.sin(ang)) * 0.8 + 0.25, sp: rand(700, 1300) * s, life: 0, max: rand(0.5, 1.1), w: rand(1, 2.4) * s });
      }
      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        m.life += dt;
        if (m.life > m.max) { meteors.splice(i, 1); continue; }
        m.x += m.vx * m.sp * dt;
        m.y += m.vy * m.sp * dt;
        const k = m.life / m.max;
        const a = Math.sin(k * Math.PI);
        const len = m.sp * 0.12;
        const gr = ctx.createLinearGradient(m.x, m.y, m.x - m.vx * len, m.y - m.vy * len);
        gr.addColorStop(0, `rgba(255,255,255,${a.toFixed(2)})`);
        gr.addColorStop(0.3, `rgba(170,210,255,${(a * 0.5).toFixed(2)})`);
        gr.addColorStop(1, 'rgba(170,210,255,0)');
        ctx.strokeStyle = gr;
        ctx.lineWidth = Math.max(1, m.w);
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x - m.vx * len, m.y - m.vy * len);
        ctx.stroke();
      }
    };
  }

  // ───────── 소행성대 — 원근에 따라 다른 속도로 굴러 지나가는 바위들 ─────────
  function asteroidBelt(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(127);
    const bg = spaceBg(W, H, '#030308', [[1.05, 0.35, 0.45, '255,210,150', 0.35], [0.15, 0.2, 0.3, '70,90,160', 0.2]]);
    const stars = starfield(W, H, { density: 3800, s, rng });
    const planet = layer(W * 0.3, W * 0.3, (g, w) => {
      const r = w * 0.42;
      const gr = g.createRadialGradient(w * 0.62, w * 0.42, r * 0.1, w / 2, w / 2, r);
      gr.addColorStop(0, '#e9c9a0');
      gr.addColorStop(0.6, '#9a6a48');
      gr.addColorStop(1, '#2a1810');
      g.fillStyle = gr;
      g.beginPath();
      g.arc(w / 2, w / 2, r, 0, TAU);
      g.fill();
    });
    const rocks = Array.from({ length: 6 }, (_, k) => layer(128, 128, (g) => {
      const pts = Array.from({ length: 11 }, (_, i) => {
        const a = (i / 11) * TAU;
        const r = 44 + rng() * 18;
        return [64 + Math.cos(a) * r, 64 + Math.sin(a) * r * (0.7 + rng() * 0.3)];
      });
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      const gr = g.createRadialGradient(80, 46, 4, 64, 64, 70);
      gr.addColorStop(0, k % 2 ? '#b8a690' : '#a49a8e');
      gr.addColorStop(0.55, '#5e5248');
      gr.addColorStop(1, '#1a1612');
      g.fillStyle = gr;
      g.fill();
      for (let i = 0; i < 6; i++) {
        g.fillStyle = 'rgba(20,15,10,0.35)';
        g.beginPath();
        g.arc(40 + rng() * 50, 40 + rng() * 50, 3 + rng() * 7, 0, TAU);
        g.fill();
      }
    }));
    const n = Math.round(clamp((W * H) / 45000, 12, 46));
    const items = Array.from({ length: n }, () => ({
      z: 0.15 + rng() ** 1.5 * 0.85, x: rng() * W * 1.2, y: rng() * H, rot: rng() * TAU, vr: (rng() - 0.5) * 0.8, k: Math.floor(rng() * 6),
    })).sort((a, b) => a.z - b.z);
    const tick = clock();
    return (t) => {
      const dt = tick(t);
      ctx.drawImage(bg, 0, 0);
      stars(ctx, t);
      ctx.drawImage(planet, W * 0.08, H * 0.12);
      for (const r of items) {
        r.x -= r.z * 90 * s * dt;
        r.y += r.z * 14 * s * dt;
        r.rot += r.vr * dt;
        const size = r.z * 150 * s;
        if (r.x < -size) { r.x = W + size; r.y = rand(-0.1, 0.9) * H; }
        if (r.y > H + size) r.y = -size;
        ctx.save();
        ctx.globalAlpha = 0.35 + 0.65 * r.z;
        ctx.translate(r.x, r.y);
        ctx.rotate(r.rot);
        ctx.drawImage(rocks[r.k], -size / 2, -size / 2, size, size);
        ctx.restore();
      }
    };
  }

  // 고리 행성 (여러 장면에서 씀)
  function ringedPlanet(g, x, y, r, tint) {
    const ring = (from, to, alpha) => {
      g.save();
      g.translate(x, y);
      g.rotate(-0.3);
      for (let i = 0; i < 5; i++) {
        g.strokeStyle = `rgba(${tint},${(alpha * (0.5 + 0.1 * i)).toFixed(2)})`;
        g.lineWidth = r * 0.05;
        g.beginPath();
        g.ellipse(0, 0, r * (1.55 + i * 0.12), r * (0.4 + i * 0.03), 0, from, to);
        g.stroke();
      }
      g.restore();
    };
    ring(Math.PI, TAU, 0.45);
    const body = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    body.addColorStop(0, '#fff1d8');
    body.addColorStop(0.45, '#d9a96a');
    body.addColorStop(0.85, '#6b4022');
    body.addColorStop(1, '#22120a');
    g.fillStyle = body;
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    ring(0, Math.PI, 0.9);
  }

  function cometPlanet(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(131);
    const bg = spaceBg(W, H, '#03030a', [[0.3, 0.6, 0.45, '120,80,60', 0.2]]);
    const stars = starfield(W, H, { density: 3500, s, rng });
    const planet = layer(W, H, (g) => ringedPlanet(g, W * 0.3, H * 0.6, Math.min(W, H) * 0.17, '235,210,170'));
    const comet = makeComet(W, H, { from: [1.1, 0.05], to: [0.25, 0.25], period: 30000, sun: [0.6, 1.4], scale: 0.8 });
    return (t) => {
      ctx.drawImage(bg, 0, 0);
      stars(ctx, t);
      ctx.save();
      ctx.translate(W * 0.3, H * 0.6);
      ctx.scale(1 + 0.01 * Math.sin(t / 6000), 1 + 0.01 * Math.sin(t / 6000));
      ctx.translate(-W * 0.3, -H * 0.6);
      ctx.drawImage(planet, 0, 0);
      ctx.restore();
      comet(ctx, t);
    };
  }

  // ───────── 나선은하 — 별·성운이 있는 은하 그림을 천천히 돌림 ─────────
  function galaxyTexture(D, rng) {
    const c = D / 2;
    const gauss = () => (rng() + rng() + rng() - 1.5) / 1.5;
    return layer(D, D, (g) => {
      g.globalCompositeOperation = 'lighter';
      glow(g, c, c, c * 0.95, '90,110,200', 0.18);
      glow(g, c, c, c * 0.4, '255,215,160', 0.6);
      const armAt = (d, arm) => arm + Math.log(d / c * 9 + 1) * 2.3;
      // 팔을 따라 퍼진 빛구름
      for (let i = 0; i < 260; i++) {
        const d = c * (0.12 + rng() * 0.85);
        const arm = rng() < 0.5 ? 0 : Math.PI;
        const a = armAt(d, arm) + gauss() * 0.45;
        glow(g, c + Math.cos(a) * d, c + Math.sin(a) * d, c * (0.06 + rng() * 0.09), rng() < 0.7 ? '120,150,255' : '200,170,255', 0.15);
      }
      // 별
      for (let i = 0; i < D * 14; i++) {
        const d = c * (0.03 + rng() ** 0.85 * 0.95);
        const arm = rng() < 0.5 ? 0 : Math.PI;
        const a = armAt(d, arm) + gauss() * (0.55 + 0.5 * (1 - d / c));
        g.globalAlpha = 0.3 + rng() * 0.7;
        g.fillStyle = d < c * 0.2 ? '#ffe9c8' : rng() < 0.6 ? '#cfe0ff' : '#ffffff';
        const z = rng() < 0.03 ? 2.2 : 1;
        g.fillRect(c + Math.cos(a) * d, c + Math.sin(a) * d, z * (D / 1000) + 0.5, z * (D / 1000) + 0.5);
      }
      g.globalAlpha = 1;
      // 분홍 별 탄생 구역
      for (let i = 0; i < 60; i++) {
        const d = c * (0.25 + rng() * 0.65);
        const a = armAt(d, rng() < 0.5 ? 0 : Math.PI) + gauss() * 0.15;
        glow(g, c + Math.cos(a) * d, c + Math.sin(a) * d, c * 0.02, '255,120,190', 0.8);
      }
      // 팔 안쪽 가장자리의 어두운 먼지 띠
      g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 400; i++) {
        const d = c * (0.15 + rng() * 0.7);
        const a = armAt(d, rng() < 0.5 ? 0 : Math.PI) - 0.28 + gauss() * 0.06;
        glow(g, c + Math.cos(a) * d, c + Math.sin(a) * d, c * 0.03, '10,5,15', 0.25);
      }
      g.globalCompositeOperation = 'lighter';
      glow(g, c, c, c * 0.1, '255,250,235', 0.9);
    });
  }

  function spiralGalaxy(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(137);
    const cx = W * 0.5; const cy = H * 0.5;
    const R = Math.min(W, H) * 0.62;
    const bg = spaceBg(W, H, '#020208', [[0.5, 0.5, 0.4, '60,60,140', 0.25]]);
    const stars = starfield(W, H, { density: 4500, s, rng });
    const tex = galaxyTexture(Math.round(clamp(R * 2, 128, 1600)), rng);
    return (t) => {
      ctx.drawImage(bg, 0, 0);
      stars(ctx, t);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.translate(cx, cy);
      ctx.rotate(-0.4);
      ctx.scale(1, 0.55);
      ctx.rotate((t / 1000) * 0.035);
      ctx.drawImage(tex, -R, -R, R * 2, R * 2);
      ctx.restore();
    };
  }

  // ───────── 펄서 — 등대처럼 도는 빛줄기 ─────────
  function pulsar(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(149);
    const cx = W * 0.5; const cy = H * 0.5;
    const U = Math.min(W, H);
    const bg = layer(W, H, (g) => {
      g.fillStyle = '#020309';
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 40; i++) {
        const a = rng() * TAU; const d = U * rng() * 0.35;
        glow(g, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.7, U * (0.06 + rng() * 0.12), rng() < 0.5 ? '70,110,220' : rng() < 0.5 ? '200,90,170' : '90,190,210', 0.12);
      }
      g.globalCompositeOperation = 'source-over';
      glow(g, cx, cy, U * 0.5, '80,120,220', 0.35);
      glow(g, cx + U * 0.1, cy - U * 0.05, U * 0.3, '200,90,160', 0.25);
    });
    const stars = starfield(W, H, { density: 4000, s, rng });
    const wind = Array.from({ length: count(W, H, 4000, 80, 500) }, () => ({ a: rng() * TAU, d: rng() * U * 0.5 }));
    const tick = clock();
    return (t) => {
      const dt = tick(t);
      ctx.drawImage(bg, 0, 0);
      stars(ctx, t);
      const spin = (t / 1600) * TAU;
      const axis = 0.35 + 0.5 * Math.sin(spin);
      const facing = Math.cos(spin);
      // 자기장 고리
      ctx.strokeStyle = 'rgba(140,180,255,0.18)';
      ctx.lineWidth = Math.max(1, s);
      for (let k = 1; k <= 4; k++) {
        for (const side of [-1, 1]) {
          ctx.beginPath();
          for (let th = 0.05; th < Math.PI - 0.05; th += 0.08) {
            const r = U * 0.07 * k * Math.sin(th) ** 2;
            const lx = side * r * Math.sin(th); const ly = -r * Math.cos(th);
            const x = cx + lx * Math.cos(axis) - ly * Math.sin(axis);
            const y = cy + lx * Math.sin(axis) + ly * Math.cos(axis);
            if (th === 0.05) ctx.moveTo(x, y); else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      ctx.globalCompositeOperation = 'lighter';
      for (const p of wind) {
        p.d += U * 0.03 * dt;
        if (p.d > U * 0.5) { p.d = U * 0.02; p.a = rng() * TAU; }
        ctx.globalAlpha = 0.5 * (1 - p.d / (U * 0.5));
        ctx.fillStyle = 'rgb(150,200,255)';
        ctx.fillRect(cx + Math.cos(p.a) * p.d, cy + Math.sin(p.a) * p.d * 0.8, 1.4 * s + 0.4, 1.4 * s + 0.4);
      }
      ctx.globalAlpha = 1;
      // 양극 빛줄기 — 우리 쪽을 향할수록 밝음
      const len = U * 0.75;
      for (const dir of [-1, 1]) {
        const ex = cx - Math.sin(axis) * len * dir; const ey = cy + Math.cos(axis) * len * dir;
        const wdt = U * 0.05;
        const gr = ctx.createLinearGradient(cx, cy, ex, ey);
        const a = 0.25 + 0.35 * Math.max(0, facing * dir);
        gr.addColorStop(0, `rgba(200,225,255,${a.toFixed(2)})`);
        gr.addColorStop(1, 'rgba(200,225,255,0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(ex + Math.cos(axis) * wdt, ey + Math.sin(axis) * wdt);
        ctx.lineTo(ex - Math.cos(axis) * wdt, ey - Math.sin(axis) * wdt);
        ctx.closePath();
        ctx.fill();
      }
      const flash = Math.max(0, Math.abs(facing) - 0.9) * 10;
      glow(ctx, cx, cy, U * (0.06 + 0.06 * flash), '210,230,255', 0.8);
      dot(ctx, cx, cy, U * 0.012, '255,255,255', 1);
      ctx.globalCompositeOperation = 'source-over';
    };
  }

  // ───────── 초신성 — 별이 부풀다 붕괴, 섬광 후 껍질이 퍼져 성운으로 (24초 주기) ─────────
  function supernova(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(157);
    const cx = W * 0.5; const cy = H * 0.5;
    const U = Math.min(W, H);
    const bg = spaceBg(W, H, '#020206', [[0.5, 0.5, 0.4, '60,50,120', 0.2]]);
    const stars = starfield(W, H, { density: 3600, s, rng });
    const T = 24000;
    let cycle = -1;
    let debris = [];
    const n = count(W, H, 1000, 300, 2200);
    return (t) => {
      ctx.drawImage(bg, 0, 0);
      stars(ctx, t);
      const c = Math.floor(t / T);
      const p = (t % T) / 1000;
      if (c !== cycle) {
        cycle = c;
        debris = Array.from({ length: n }, () => {
          const v = U * (0.12 + rng() ** 0.7 * 0.28);
          return { a: rng() * TAU, v, c: v > U * 0.3 ? '255,120,90' : v > U * 0.2 ? '255,200,140' : '170,210,255', al: 0.4 + rng() * 0.6 };
        });
      }
      const blow = 8;
      if (p < blow) {
        // 부풀며 붉어지는 별, 마지막에 급격히 수축
        const grow = p < 7.3 ? 1 + 0.5 * (p / 7.3) + 0.04 * Math.sin(p * 5) : 1.5 * (1 - (p - 7.3) / 0.7 * 0.8);
        const r = U * 0.035 * grow;
        const red = clamp(p / 7, 0, 1);
        glow(ctx, cx, cy, r * 4, `255,${Math.round(lerp(230, 140, red))},${Math.round(lerp(200, 90, red))}`, 0.6);
        dot(ctx, cx, cy, r, '255,245,230', 1);
      } else {
        const age = p - blow;
        const fade = clamp(1 - (age - 11) / 5, 0, 1);
        ctx.globalCompositeOperation = 'lighter';
        // 충격파 고리
        const shock = U * 0.45 * (1 - Math.exp(-age / 3));
        ctx.strokeStyle = `rgba(190,220,255,${(0.5 * fade * Math.exp(-age / 6)).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, 4 * s);
        ctx.beginPath();
        ctx.arc(cx, cy, shock, 0, TAU);
        ctx.stroke();
        for (const d of debris) {
          const r = d.v * 3 * (1 - Math.exp(-age / 3));
          ctx.globalAlpha = d.al * fade * (0.5 + 0.5 * Math.exp(-age / 8));
          ctx.fillStyle = `rgb(${d.c})`;
          ctx.fillRect(cx + Math.cos(d.a) * r, cy + Math.sin(d.a) * r, 1.8 * s + 0.6, 1.8 * s + 0.6);
        }
        ctx.globalAlpha = 1;
        glow(ctx, cx, cy, U * 0.25, '255,170,120', 0.3 * fade);
        // 남은 중성자별
        if (age > 3) dot(ctx, cx, cy, U * 0.008, '220,235,255', fade * (0.6 + 0.4 * Math.sin(t / 150)));
        ctx.globalCompositeOperation = 'source-over';
        // 섬광
        if (age < 1.6) {
          ctx.fillStyle = `rgba(255,250,240,${(0.85 * (1 - age / 1.6)).toFixed(3)})`;
          ctx.fillRect(0, 0, W, H);
        }
      }
    };
  }

  // ───────── 쌍성 — 거성의 가스가 흘러 작은 별의 원반으로 ─────────
  function binaryStars(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(163);
    const cx = W * 0.5; const cy = H * 0.5;
    const U = Math.min(W, H);
    const bg = spaceBg(W, H, '#030208', [[0.5, 0.5, 0.45, '120,60,40', 0.2]]);
    const stars = starfield(W, H, { density: 4000, s, rng });
    const RA = U * 0.13; const RB = U * 0.015;
    const parts = [];
    const max = count(W, H, 1300, 200, 1600);
    const tick = clock();
    return (t) => {
      const dt = tick(t);
      ctx.drawImage(bg, 0, 0);
      stars(ctx, t);
      const phi = (t / 16000) * TAU;
      const sep = U * 0.34;
      const ax = cx + Math.cos(phi) * sep * 0.35; const ay = cy + Math.sin(phi) * sep * 0.35 * 0.4;
      const bx = cx - Math.cos(phi) * sep * 0.65; const by = cy - Math.sin(phi) * sep * 0.65 * 0.4;
      const ang = Math.atan2(ay - by, ax - bx);
      const dist = Math.hypot(ax - bx, ay - by);
      for (let i = 0; i < 4 && parts.length < max; i++) parts.push({ d: dist - RA * 0.95, a: ang + rand(-0.05, 0.05), c: Math.random() });
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.a += 2.4 * (U * 0.03 / p.d) ** 1.5 * dt + 0.15 * dt;
        p.d -= U * 0.05 * dt * (U * 0.06 / Math.max(p.d, U * 0.02)) ** 0.5;
        if (p.d < RB * 1.2) parts.splice(i, 1);
      }
      const drawStream = () => {
        ctx.globalCompositeOperation = 'lighter';
        for (const p of parts) {
          ctx.globalAlpha = 0.5;
          ctx.fillStyle = p.c < 0.5 ? 'rgb(255,170,110)' : 'rgb(255,220,170)';
          ctx.fillRect(bx + Math.cos(p.a) * p.d, by + Math.sin(p.a) * p.d * 0.45, 1.6 * s + 0.5, 1.6 * s + 0.5);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      };
      const drawA = () => {
        glow(ctx, ax, ay, RA * 2.2, '255,140,80', 0.45);
        const gr = ctx.createRadialGradient(ax - RA * 0.3, ay - RA * 0.3, RA * 0.1, ax, ay, RA);
        gr.addColorStop(0, '#fff0c8');
        gr.addColorStop(0.5, '#ff9a4a');
        gr.addColorStop(1, '#a3301a');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.arc(ax, ay, RA * (1 + 0.015 * Math.sin(t / 900)), 0, TAU);
        ctx.fill();
      };
      const drawB = () => {
        glow(ctx, bx, by, RB * 9, '150,190,255', 0.6);
        dot(ctx, bx, by, RB * 1.6, '255,255,255', 1);
      };
      if (Math.sin(phi) > 0) { drawB(); drawStream(); drawA(); } else { drawA(); drawStream(); drawB(); }
    };
  }

  // ───────── 궤도 위 일출 — 도는 행성 구름 너머로 떠오르는 태양 ─────────
  function orbitSunrise(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(173);
    const pr = W * 1.1;
    const pcx = W * 0.5; const pcy = H * 0.68 + pr;
    const noise = softNoise(Math.ceil(W / 2), Math.ceil(H / 3), 10, rng, 4);
    const clouds = layer(noise.width, noise.height, (g, w, h) => {
      const src = noise.getContext('2d').getImageData(0, 0, w, h);
      for (let i = 0; i < w * h; i++) {
        const v = src.data[i * 4];
        src.data[i * 4] = 255; src.data[i * 4 + 1] = 255; src.data[i * 4 + 2] = 255;
        src.data[i * 4 + 3] = clamp((v - 128) * 4, 0, 255);
      }
      g.putImageData(src, 0, 0);
    });
    const bg = spaceBg(W, H, '#01020a', [[0.6, 0.66, 0.35, '255,190,120', 0.25]]);
    const stars = starfield(W, H, { density: 3500, s, rng, region: [0, 0, 1, 0.6] });
    return (t) => {
      ctx.drawImage(bg, 0, 0);
      stars(ctx, t);
      const sx = W * 0.62; const sy = H * 0.665;
      glow(ctx, sx, sy, W * 0.25, '255,200,140', 0.5);
      ctx.save();
      ctx.beginPath();
      ctx.arc(pcx, pcy, pr, 0, TAU);
      ctx.clip();
      ctx.fillStyle = '#0b2a5a';
      ctx.fillRect(0, pcy - pr, W, pr);
      // 구름이 천천히 흘러 행성이 도는 느낌
      const off = ((t / 1000) * 6 * s) % W;
      ctx.globalAlpha = 0.85;
      ctx.drawImage(clouds, -off, H * 0.6, W, H * 0.45);
      ctx.drawImage(clouds, W - off, H * 0.6, W, H * 0.45);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      const shade = ctx.createLinearGradient(sx, 0, sx - W * 0.7, 0);
      shade.addColorStop(0, 'rgba(0,0,10,0)');
      shade.addColorStop(1, 'rgba(0,0,10,0.75)');
      ctx.fillStyle = shade;
      ctx.fillRect(0, H * 0.6, W, H * 0.4);
      ctx.restore();
      // 대기층
      ctx.strokeStyle = 'rgba(110,180,255,0.6)';
      ctx.lineWidth = 6 * s + 1;
      ctx.beginPath();
      ctx.arc(pcx, pcy, pr + 3 * s, Math.PI * 1.2, Math.PI * 1.8);
      ctx.stroke();
      glow(ctx, sx, sy, W * 0.05, '255,250,235', 1);
      // 햇살
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI + t / 20000;
        ctx.strokeStyle = `rgba(255,230,200,${(0.08 + 0.05 * Math.sin(t / 700 + i)).toFixed(3)})`;
        ctx.lineWidth = 2 * s + 0.5;
        ctx.beginPath();
        ctx.moveTo(sx - Math.cos(a) * W * 0.18, sy - Math.sin(a) * W * 0.18);
        ctx.lineTo(sx + Math.cos(a) * W * 0.18, sy + Math.sin(a) * W * 0.18);
        ctx.stroke();
      }
      ctx.globalCompositeOperation = 'source-over';
    };
  }

  // ───────── 가스 거인과 위성 — 띠가 흐르며 자전, 위성은 앞뒤로 공전 ─────────
  function gasGiant(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(181);
    const cx = W * 0.42; const cy = H * 0.52;
    const r = Math.min(W, H) * 0.34;
    const bg = spaceBg(W, H, '#02030a', [[0.42, 0.52, 0.4, '200,150,100', 0.15]]);
    const stars = starfield(W, H, { density: 3800, s, rng });
    const bands = ['#e7d2b0', '#c79a6a', '#f0e2c8', '#a8704a', '#e6c79a', '#8f5a3a', '#efdcbc', '#b98656'];
    const tex = layer(r * 4, r * 2, (g, w, h) => {
      const noise = softNoise(Math.ceil(w / 4), Math.ceil(h / 4), 8, rng);
      for (let y = 0; y < h; y += 2) {
        g.fillStyle = bands[Math.floor((y / h) * bands.length * 1.6 + Math.sin(y * 0.05) * 0.8) % bands.length];
        g.fillRect(0, y, w, 2);
      }
      g.globalAlpha = 0.35;
      g.globalCompositeOperation = 'overlay';
      g.drawImage(noise, 0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
      g.globalAlpha = 1;
      g.fillStyle = 'rgba(190,80,50,0.75)';
      g.beginPath();
      g.ellipse(w * 0.3, h * 0.62, r * 0.18, r * 0.09, 0, 0, TAU);
      g.fill();
    });
    const moons = [
      { a: r * 1.7, b: 0.16, period: 17000, ph: 0, size: r * 0.07, c: ['#f2f2f2', '#6d6d72'] },
      { a: r * 2.2, b: 0.18, period: 26000, ph: 2, size: r * 0.1, c: ['#f2d9a8', '#7a5a36'] },
      { a: r * 1.35, b: 0.14, period: 11000, ph: 4, size: r * 0.05, c: ['#d6e6ff', '#4a5a78'] },
    ];
    const moonAt = (m, t) => {
      const a = (t / m.period) * TAU + m.ph;
      return { x: cx + Math.cos(a) * m.a, y: cy + Math.sin(a) * m.a * m.b - Math.cos(a) * m.a * 0.06, front: Math.sin(a) > 0 };
    };
    const drawMoon = (m, p) => {
      const gr = ctx.createRadialGradient(p.x - m.size * 0.4, p.y - m.size * 0.4, m.size * 0.1, p.x, p.y, m.size);
      gr.addColorStop(0, m.c[0]);
      gr.addColorStop(1, m.c[1]);
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(p.x, p.y, m.size, 0, TAU);
      ctx.fill();
    };
    return (t) => {
      ctx.drawImage(bg, 0, 0);
      stars(ctx, t);
      const ps = moons.map((m) => [m, moonAt(m, t)]);
      for (const [m, p] of ps) if (!p.front) drawMoon(m, p);
      glow(ctx, cx, cy, r * 1.25, '230,180,130', 0.2);
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.clip();
      const off = ((t / 1000) * r * 0.025) % (r * 4);
      ctx.drawImage(tex, cx - r - off, cy - r, r * 4, r * 2);
      ctx.drawImage(tex, cx - r - off + r * 4, cy - r, r * 4, r * 2);
      const sh = ctx.createRadialGradient(cx - r * 0.45, cy - r * 0.35, r * 0.1, cx, cy, r * 1.05);
      sh.addColorStop(0, 'rgba(255,255,255,0.18)');
      sh.addColorStop(0.6, 'rgba(0,0,0,0)');
      sh.addColorStop(1, 'rgba(0,0,8,0.85)');
      ctx.fillStyle = sh;
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
      ctx.restore();
      for (const [m, p] of ps) if (p.front) drawMoon(m, p);
    };
  }

  // ───────── 성운 폭풍 — 빛구름이 서로 다른 속도로 소용돌이 ─────────
  function nebulaStorm(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(191);
    const cx = W * 0.5; const cy = H * 0.5;
    const U = Math.max(W, H);
    const colors = ['200,70,160', '70,110,230', '90,200,210', '240,150,90', '150,80,230', '255,110,140'];
    const clouds = colors.map((c) => ({
      img: layer(U * 0.5, U * 0.5, (g, w) => {
        for (let i = 0; i < 5; i++) glow(g, w * (0.45 + rng() * 0.1), w * (0.45 + rng() * 0.1), w * (0.2 + rng() * 0.08), c, 0.17);
      }),
      d: U * (0.05 + rng() * 0.32), a: rng() * TAU, w: (rng() - 0.5) * 0.06, sc: 1.2 + rng() * 0.6,
    }));
    const stars = starfield(W, H, { density: 3200, s, rng });
    const dust = Array.from({ length: count(W, H, 3000, 100, 700) }, () => ({ d: rng() * U * 0.6, a: rng() * TAU, c: rng() }));
    const tick = clock();
    return (t) => {
      const dt = tick(t);
      ctx.fillStyle = '#04030a';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'lighter';
      for (const c of clouds) {
        const a = c.a + c.w * (t / 1000);
        const sc = c.sc * (1 + 0.06 * Math.sin(t / 7000 + c.a));
        const size = U * 0.5 * sc;
        ctx.drawImage(c.img, cx + Math.cos(a) * c.d - size / 2, cy + Math.sin(a) * c.d * 0.6 - size / 2, size, size);
      }
      for (const p of dust) {
        p.a += (0.03 + 0.05 * (1 - p.d / (U * 0.6))) * dt;
        ctx.globalAlpha = 0.5;
        ctx.fillStyle = p.c < 0.5 ? 'rgb(255,200,230)' : 'rgb(180,210,255)';
        ctx.fillRect(cx + Math.cos(p.a) * p.d, cy + Math.sin(p.a) * p.d * 0.6, 1.3 * s + 0.4, 1.3 * s + 0.4);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      stars(ctx, t);
    };
  }

  // ───────── 태양 홍염 — 표면에서 솟아 흐르는 불꽃 고리 ─────────
  function solarFlare(ctx, W, H) {
    const s = W / 1920;
    const rng = seeded(197);
    const R = H * 0.95;
    const cx = -R * 0.45; const cy = H * 0.5;
    const surf = softNoise(Math.ceil(R / 2), Math.ceil(R / 2), 18, rng, 3);
    const tinted = layer(R * 2, R * 2, (g, w) => {
      g.drawImage(surf, 0, 0, w, w);
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = '#ff8a1e';
      g.fillRect(0, 0, w, w);
      g.globalCompositeOperation = 'screen';
      g.fillStyle = 'rgba(120,30,0,0.6)';
      g.fillRect(0, 0, w, w);
    });
    const stars = starfield(W, H, { density: 6000, s, rng });
    // 홍염 고리: 표면의 두 발 사이로 입자가 흐름
    const loops = Array.from({ length: 6 }, (_, i) => {
      const base = -0.55 + i * 0.22 + rng() * 0.05;
      return { a1: base, a2: base + 0.05 + rng() * 0.05, h: R * (0.12 + rng() * 0.18), ph: rng() * TAU, parts: Array.from({ length: 140 }, () => rng()) };
    });
    const ejecta = [];
    let nextEject = 6000;
    const tick = clock();
    return (t) => {
      const dt = tick(t);
      ctx.fillStyle = '#030104';
      ctx.fillRect(0, 0, W, H);
      stars(ctx, t);
      glow(ctx, cx, cy, R * 1.45, '255,130,40', 0.5 + 0.05 * Math.sin(t / 1300));
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.clip();
      ctx.translate(cx, cy);
      ctx.rotate(t / 90000);
      ctx.drawImage(tinted, -R, -R, R * 2, R * 2);
      ctx.restore();
      const limb = ctx.createRadialGradient(cx, cy, R * 0.6, cx, cy, R);
      limb.addColorStop(0, 'rgba(255,240,180,0)');
      limb.addColorStop(1, 'rgba(120,20,0,0.55)');
      ctx.fillStyle = limb;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.fill();
      ctx.globalCompositeOperation = 'lighter';
      for (const L of loops) {
        const h = L.h * (0.85 + 0.15 * Math.sin(t / 2500 + L.ph));
        const p0 = [cx + Math.cos(L.a1) * R, cy + Math.sin(L.a1) * R];
        const p2 = [cx + Math.cos(L.a2) * R, cy + Math.sin(L.a2) * R];
        const am = (L.a1 + L.a2) / 2;
        const p1 = [cx + Math.cos(am) * (R + h * 2), cy + Math.sin(am) * (R + h * 2)];
        for (let i = 0; i < L.parts.length; i++) {
          const u = (L.parts[i] + t / 6000) % 1;
          const x = (1 - u) ** 2 * p0[0] + 2 * (1 - u) * u * p1[0] + u * u * p2[0];
          const y = (1 - u) ** 2 * p0[1] + 2 * (1 - u) * u * p1[1] + u * u * p2[1];
          dot(ctx, x, y, 10 * s + 2, '255,120,50', 0.3);
        }
      }
      if (t > nextEject) {
        nextEject = t + rand(9000, 15000);
        const a = rand(-0.4, 0.4);
        for (let i = 0; i < 80; i++) ejecta.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R, vx: Math.cos(a + rand(-0.2, 0.2)) * rand(60, 220) * s, vy: Math.sin(a + rand(-0.2, 0.2)) * rand(60, 220) * s, life: 0 });
      }
      for (let i = ejecta.length - 1; i >= 0; i--) {
        const e = ejecta[i];
        e.life += dt;
        if (e.life > 5) { ejecta.splice(i, 1); continue; }
        e.x += e.vx * dt;
        e.y += e.vy * dt;
        dot(ctx, e.x, e.y, 8 * s + 1, '255,170,90', 0.4 * (1 - e.life / 5));
      }
      ctx.globalCompositeOperation = 'source-over';
    };
  }

  register([
    ...holes,
    { id: 'bh-binary', name: '쌍둥이 블랙홀', desc: '서로 돌며 중력파를 퍼뜨리는 두 블랙홀', kind: 'space', create: binaryHoles },
    { id: 'bh-tidal', name: '별을 삼키는 블랙홀', desc: '찢겨 나간 별의 가스가 나선으로 빨려 듦', kind: 'space', create: tidalHole },
    { id: 'bh-core', name: '은하 중심 블랙홀', desc: '블랙홀 둘레를 도는 별들의 궤도', kind: 'space', create: galacticCore },
    { id: 'bh-wormhole', name: '웜홀', desc: '회전하며 빨려 드는 빛의 터널', kind: 'space', create: wormhole },
    { id: 'comet-pass', name: '지나가는 혜성', desc: '푸른 이온 꼬리와 먼지 꼬리를 끌며 가로지르는 혜성', kind: 'space', create: cometPass },
    { id: 'meteor-shower', name: '유성우', desc: '은하수 아래 쏟아지는 별똥별', kind: 'space', create: meteorShower },
    { id: 'asteroid-belt', name: '소행성대', desc: '굴러 지나가는 소행성 사이를 비행', kind: 'space', create: asteroidBelt },
    { id: 'comet-planet', name: '혜성과 고리 행성', desc: '고리 행성 곁을 스치는 혜성', kind: 'space', create: cometPlanet },
    { id: 'spiral-galaxy', name: '회전하는 나선은하', desc: '안쪽부터 천천히 도는 은하의 팔', kind: 'space', create: spiralGalaxy },
    { id: 'pulsar', name: '펄서', desc: '등대처럼 빛줄기를 돌리는 중성자별', kind: 'space', create: pulsar },
    { id: 'supernova', name: '초신성', desc: '별이 붕괴해 폭발하고 성운으로 퍼짐', kind: 'space', create: supernova },
    { id: 'binary-stars', name: '쌍성', desc: '거성의 가스를 빨아들이는 작은 별', kind: 'space', create: binaryStars },
    { id: 'orbit-sunrise', name: '궤도 위 일출', desc: '도는 행성 구름 너머로 떠오르는 태양', kind: 'space', create: orbitSunrise },
    { id: 'gas-giant', name: '가스 거인과 위성', desc: '띠가 흐르는 행성과 앞뒤로 도는 위성', kind: 'space', create: gasGiant },
    { id: 'nebula-storm', name: '성운 폭풍', desc: '빛구름이 소용돌이치는 성운', kind: 'space', create: nebulaStorm },
    { id: 'solar-flare', name: '태양 홍염', desc: '표면에서 솟아 흐르는 불꽃 고리', kind: 'space', create: solarFlare },
  ]);
})();
