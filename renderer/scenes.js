// 런처 미리보기와 배경화면이 함께 쓰는 애니메이션 장면 정의 + 캔버스 실행기 (effects.js 다음에 로드)
(() => {
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);

  function layer(w, h, paint) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    paint(c.getContext('2d'), c.width, c.height);
    return c;
  }

  function glow(g, x, y, r, color) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, color);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // 옆으로 이어 붙여 흘려보내는 층(구름·안개)용 납작한 빛 덩어리. 가장자리에 걸치면 반대편에도 그려
  // 이어 붙인 자리에 세로로 잘린 선이 생기지 않게 한다
  function wrapGlow(g, w, x, y, squash, r, color) {
    for (const dx of [-w, 0, w]) {
      if (x + dx + r < 0 || x + dx - r > w) continue;
      g.save();
      g.translate(x + dx, y);
      g.scale(1, squash);
      glow(g, 0, 0, r, color);
      g.restore();
    }
  }

  function makeStars(W, H, density, s) {
    return Array.from({ length: Math.floor((W * H) / density) }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: Math.max(0.8, rand(0.6, 2.2) * s),
      a: Math.random(),
      v: rand(0.004, 0.02) * (Math.random() < 0.5 ? -1 : 1),
      tint: Math.random() < 0.15 ? '190,215,255' : '245,235,255',
    }));
  }

  function drawStars(ctx, stars) {
    for (const st of stars) {
      st.a += st.v;
      if (st.a > 1 || st.a < 0.05) {
        st.v = -st.v;
        st.a = Math.min(1, Math.max(0.05, st.a));
      }
      ctx.fillStyle = `rgba(${st.tint},${st.a.toFixed(2)})`;
      ctx.fillRect(st.x, st.y, st.r, st.r);
    }
  }

  const meteorShower = (W, H) => window.CosmicEffects.meteors(W, H);

  function drawRingedPlanet(ctx, x, y, r) {
    glow(ctx, x, y, r * 2.4, 'rgba(170,110,255,0.28)');
    const ring = (from, to, alpha) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-0.28);
      ctx.strokeStyle = `rgba(236,216,255,${alpha})`;
      ctx.lineWidth = r * 0.1;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.9, r * 0.48, 0, from, to);
      ctx.stroke();
      ctx.restore();
    };
    ring(Math.PI, TAU, 0.4);
    const body = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    body.addColorStop(0, '#ffd9f6');
    body.addColorStop(0.4, '#c06bff');
    body.addColorStop(0.8, '#4b23a8');
    body.addColorStop(1, '#1a0a4a');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
    ring(0, Math.PI, 0.9);
  }

  // ───────── 코스믹 네뷸라 ─────────
  function nebula(ctx, W, H) {
    const s = W / 1920;
    const bg = layer(W, H, (g) => {
      const gr = g.createRadialGradient(W * 0.5, H * 0.5, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.7);
      gr.addColorStop(0, '#120740');
      gr.addColorStop(1, '#04010f');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    });
    // 성운은 1/4 해상도로 그려 확대 → blur 필터 없이 부드러운 구름
    const clouds = layer(W / 4, H / 4, (g, w, h) => {
      glow(g, w * 0.78, h * 0.18, w * 0.32, 'rgba(170,70,230,0.7)');
      glow(g, w * 0.22, h * 0.9, w * 0.38, 'rgba(50,110,255,0.6)');
      glow(g, w * 0.6, h * 0.55, w * 0.22, 'rgba(255,90,180,0.4)');
      glow(g, w * 0.4, h * 0.25, w * 0.18, 'rgba(110,80,255,0.35)');
    });
    const stars = makeStars(W, H, 4000, s);
    const galaxy = Array.from({ length: 1200 }, (_, i) => {
      const d = Math.pow(Math.random(), 0.6);
      return { d, a: (i % 2) * Math.PI + d * 4.2 + rand(-0.3, 0.3), r: Math.max(0.8, rand(0.8, 2) * s), al: rand(0.3, 0.9) };
    });
    const meteors = meteorShower(W, H, s);

    return (t) => {
      ctx.drawImage(bg, 0, 0);
      const dx = Math.sin(t / 18000) * W * 0.03;
      const dy = Math.cos(t / 23000) * H * 0.03;
      ctx.drawImage(clouds, dx - W * 0.05, dy - H * 0.05, W * 1.1, H * 1.1);
      drawStars(ctx, stars);

      const cx = W * 0.7;
      const cy = H * 0.3;
      const R = Math.min(W, H) * 0.24;
      const cs = Math.cos(-0.35);
      const sn = Math.sin(-0.35);
      const rot = t * 0.00004;
      glow(ctx, cx, cy, R * 0.4, 'rgba(255,225,250,0.55)');
      for (const p of galaxy) {
        const ang = p.a + rot / (0.3 + p.d);
        const px = Math.cos(ang) * p.d * R;
        const py = Math.sin(ang) * p.d * R * 0.42;
        ctx.fillStyle = p.d < 0.25
          ? `rgba(255,220,240,${p.al.toFixed(2)})`
          : `rgba(205,185,255,${(p.al * (1 - p.d * 0.6)).toFixed(2)})`;
        ctx.fillRect(cx + px * cs - py * sn, cy + px * sn + py * cs, p.r, p.r);
      }

      drawRingedPlanet(ctx, W * 0.84, H * 0.74 + Math.sin(t / 2500) * H * 0.012, Math.min(W, H) * 0.1);
      meteors(ctx, t);
    };
  }

  // ───────── 은하수 ─────────
  function milkyway(ctx, W, H) {
    const s = W / 1920;
    const D = Math.hypot(W, H);
    const bg = layer(W, H, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#02010a');
      gr.addColorStop(0.65, '#0b0b2e');
      gr.addColorStop(1, '#2a1650');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    });
    const band = layer(D / 3, D / 3, (g, w, h) => {
      g.translate(w / 2, h / 2);
      g.rotate(-0.5);
      g.scale(1, 0.2);
      glow(g, 0, 0, w * 0.55, 'rgba(190,165,255,0.45)');
      glow(g, w * 0.08, 0, w * 0.28, 'rgba(255,215,195,0.35)');
    });
    const bandStars = Array.from({ length: 2600 }, () => ({
      u: rand(-0.6, 0.6) * D,
      v: (Math.random() + Math.random() + Math.random() - 1.5) * D * 0.06,
      r: Math.max(0.7, rand(0.6, 1.7) * s),
      a: rand(0.2, 0.9),
    }));
    const stars = makeStars(W, H, 3500, s);
    const ridgeH = H * 0.28;
    const ridges = layer(W, ridgeH, (g, w, h) => {
      const draw = (color, base, rough) => {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(0, h);
        let y = h * base;
        for (let x = 0; x <= w + 20; x += w / 70) {
          y = Math.min(h * 0.95, Math.max(h * 0.1, y + rand(-rough, rough) * h));
          g.lineTo(x, y);
        }
        g.lineTo(w, h);
        g.closePath();
        g.fill();
      };
      draw('#140c2c', 0.45, 0.07);
      draw('#07041a', 0.7, 0.05);
    });
    const meteors = meteorShower(W, H, s);

    return (t) => {
      ctx.drawImage(bg, 0, 0);
      ctx.save();
      ctx.translate(W / 2, H * 0.55);
      ctx.rotate(t * 0.000006);
      ctx.drawImage(band, -D / 2, -D / 2, D, D);
      ctx.rotate(-0.5);
      ctx.fillStyle = 'rgb(238,228,255)';
      for (const p of bandStars) {
        ctx.globalAlpha = p.a;
        ctx.fillRect(p.u, p.v, p.r, p.r);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      drawStars(ctx, stars);
      meteors(ctx, t);
      ctx.drawImage(ridges, 0, H - ridgeH);
    };
  }

  // ───────── 워프 드라이브 ─────────
  function warp(ctx, W, H) {
    const s = W / 1920;
    const cx = W / 2;
    const cy = H / 2;
    const maxR = Math.hypot(W, H) / 2;
    const spawn = (anywhere) => ({
      a: Math.random() * TAU,
      d: anywhere ? rand(0, maxR) : rand(0, maxR * 0.05),
      v: rand(0.6, 1.5),
      hue: Math.random() < 0.5 ? '180,160,255' : '150,205,255',
    });
    const streaks = Array.from({ length: 520 }, () => spawn(true));
    const bg = layer(W, H, (g) => {
      g.fillStyle = '#03010f';
      g.fillRect(0, 0, W, H);
      glow(g, cx, cy, maxR * 0.55, 'rgba(100,60,220,0.4)');
      glow(g, cx, cy, maxR * 0.12, 'rgba(230,210,255,0.35)');
    });

    return () => {
      ctx.drawImage(bg, 0, 0);
      ctx.lineCap = 'round';
      for (let i = 0; i < streaks.length; i++) {
        const p = streaks[i];
        const k = p.d / maxR;
        const step = (0.8 + k * 7) * p.v * s * 1.4;
        const from = Math.max(0, p.d - step * 5);
        p.d += step;
        if (p.d > maxR) { streaks[i] = spawn(false); continue; }
        const cs = Math.cos(p.a);
        const sn = Math.sin(p.a);
        ctx.strokeStyle = `rgba(${p.hue},${Math.min(1, k * 1.8).toFixed(2)})`;
        ctx.lineWidth = Math.max(0.8, (0.6 + k * 2.6) * s * 1.4);
        ctx.beginPath();
        ctx.moveTo(cx + cs * from, cy + sn * from);
        ctx.lineTo(cx + cs * p.d, cy + sn * p.d);
        ctx.stroke();
      }
    };
  }

  // ───────── 블랙홀 ─────────
  function blackhole(ctx, W, H) {
    const s = W / 1920;
    const cx = W * 0.6;
    const cy = H * 0.48;
    const R = Math.min(W, H) * 0.11;
    const squash = 0.3;
    const bg = layer(W, H, (g) => {
      g.fillStyle = '#020108';
      g.fillRect(0, 0, W, H);
      glow(g, cx, cy, R * 7, 'rgba(120,60,200,0.3)');
    });
    const stars = makeStars(W, H, 4500, s);
    const disk = Array.from({ length: 1800 }, () => {
      const d = R * rand(1.35, 4.4);
      const k = (d / R - 1.35) / 3.05;
      return {
        d,
        a: Math.random() * TAU,
        w: 0.035 / Math.pow(d / R, 1.5),
        r: Math.max(0.8, rand(0.8, 2.4) * s),
        color: k < 0.3 ? '255,236,200' : k < 0.65 ? '255,165,110' : '225,110,205',
        al: rand(0.45, 0.95) * (1 - k * 0.5),
      };
    });

    const drawHalf = (front) => {
      for (const p of disk) {
        if ((Math.sin(p.a) > 0) !== front) continue;
        ctx.fillStyle = `rgba(${p.color},${p.al.toFixed(2)})`;
        ctx.fillRect(cx + Math.cos(p.a) * p.d, cy + Math.sin(p.a) * p.d * squash, p.r, p.r);
      }
    };

    return () => {
      ctx.drawImage(bg, 0, 0);
      drawStars(ctx, stars);
      for (const p of disk) p.a += p.w;
      drawHalf(false);
      glow(ctx, cx, cy, R * 2.3, 'rgba(255,170,95,0.35)');
      // 중력 렌즈로 휘어 보이는 원반 뒤쪽
      ctx.strokeStyle = 'rgba(255,190,140,0.35)';
      ctx.lineWidth = Math.max(1, R * 0.12);
      ctx.beginPath();
      ctx.ellipse(cx, cy, R * 1.55, R * 1.35, 0, Math.PI, TAU);
      ctx.stroke();
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,215,170,0.9)';
      ctx.lineWidth = Math.max(1, 2.5 * s);
      ctx.beginPath();
      ctx.arc(cx, cy, R * 1.04, 0, TAU);
      ctx.stroke();
      drawHalf(true);
    };
  }

  // ───────── 벚꽃 밤 ─────────
  function sakuraNight(ctx, W, H) {
    const s = W / 1920;
    const sky = layer(W, H, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#0b0a2a');
      gr.addColorStop(0.6, '#2b1a4f');
      gr.addColorStop(1, '#5a2d62');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      glow(g, W * 0.7, H * 0.3, H * 0.38, 'rgba(255,230,240,0.28)');
      g.fillStyle = '#fff4f8';
      g.beginPath();
      g.arc(W * 0.7, H * 0.3, H * 0.075, 0, TAU);
      g.fill();
    });
    const fg = layer(W, H, (g) => {
      g.lineCap = 'round';
      const branch = (x, y, ang, len, w, depth) => {
        if (depth === 0) return;
        const x2 = x + Math.cos(ang) * len;
        const y2 = y + Math.sin(ang) * len;
        g.strokeStyle = '#170c1c';
        g.lineWidth = Math.max(1, w);
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo((x + x2) / 2 + rand(-1, 1) * len * 0.15, (y + y2) / 2 + rand(-1, 1) * len * 0.15, x2, y2);
        g.stroke();
        if (depth <= 3) {
          for (let k = 0; k < 14; k++) {
            g.fillStyle = `rgba(255,${Math.round(rand(170, 205))},${Math.round(rand(210, 235))},${rand(0.55, 0.95).toFixed(2)})`;
            g.beginPath();
            g.arc(x2 + rand(-1, 1) * len * 0.45, y2 + rand(-1, 1) * len * 0.35, Math.max(0.8, rand(2, 5.5) * s), 0, TAU);
            g.fill();
          }
        }
        branch(x2, y2, ang + rand(-0.55, -0.1), len * 0.75, w * 0.7, depth - 1);
        branch(x2, y2, ang + rand(0.1, 0.55), len * 0.7, w * 0.65, depth - 1);
      };
      branch(-20 * s, H * 0.05, 0.35, W * 0.16, 26 * s, 7);
      branch(W + 20 * s, 0, Math.PI - 0.5, W * 0.13, 22 * s, 6);
      g.fillStyle = '#120a1a';
      g.beginPath();
      g.moveTo(0, H);
      g.quadraticCurveTo(W * 0.5, H * 0.8, W, H * 0.9);
      g.lineTo(W, H);
      g.fill();
    });
    const stars = makeStars(W, H * 0.6, 9000, s);
    const petals = window.CosmicEffects.create('sakura', W, H);
    return (t) => {
      ctx.drawImage(sky, 0, 0);
      drawStars(ctx, stars);
      ctx.drawImage(fg, 0, 0);
      petals(ctx, t);
    };
  }

  // ───────── 네온 비 ─────────
  function neonRain(ctx, W, H) {
    const s = W / 1920;
    const horizon = H * 0.68;
    const sky = layer(W, H, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, horizon);
      gr.addColorStop(0, '#05040f');
      gr.addColorStop(1, '#22123f');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      glow(g, W * 0.55, horizon, W * 0.5, 'rgba(255,60,170,0.2)');
      glow(g, W * 0.2, horizon, W * 0.3, 'rgba(0,200,255,0.14)');
    });
    const buildings = [];
    for (let x = 0; x < W;) {
      const w = rand(60, 160) * s;
      buildings.push({ x, w, h: rand(0.18, 0.55) * H });
      x += w + rand(4, 14) * s;
    }
    const neon = ['255,63,180', '34,225,255', '180,107,255'];
    const city = layer(W, H, (g) => {
      g.fillStyle = '#0b0916';
      for (const b of buildings) g.fillRect(b.x, horizon - b.h, b.w, b.h);
      for (const b of buildings) {
        if (Math.random() > 0.3) continue;
        const rgb = neon[Math.floor(Math.random() * neon.length)];
        const sx = b.x + b.w * 0.2;
        const sy = horizon - b.h + b.h * 0.15;
        for (const [lw, a] of [[10, 0.12], [5, 0.3], [2, 0.95]]) {
          g.strokeStyle = `rgba(${rgb},${a})`;
          g.lineWidth = Math.max(1, lw * s);
          g.strokeRect(sx, sy, b.w * 0.25, b.h * 0.3);
        }
      }
    });
    const windows = [];
    for (const b of buildings) {
      const cols = Math.floor(b.w / (16 * s));
      const rows = Math.floor(b.h / (22 * s));
      for (let c = 0; c < cols; c++) {
        for (let r = 0; r < rows; r++) {
          if (Math.random() > 0.3) continue;
          windows.push({
            x: b.x + 5 * s + c * 16 * s, y: horizon - b.h + 8 * s + r * 22 * s,
            on: Math.random() < 0.85, flicker: Math.random() < 0.04,
            rgb: Math.random() < 0.7 ? '255,210,140' : neon[Math.floor(Math.random() * neon.length)],
          });
        }
      }
    }
    const rain = window.CosmicEffects.create('rain', W, H);

    return (t) => {
      ctx.drawImage(sky, 0, 0);
      ctx.drawImage(city, 0, 0);
      for (const w of windows) {
        if (w.flicker && Math.random() < 0.05) w.on = !w.on;
        if (!w.on) continue;
        ctx.fillStyle = `rgba(${w.rgb},0.8)`;
        ctx.fillRect(w.x, w.y, Math.max(1, 7 * s), Math.max(1, 10 * s));
      }
      ctx.fillStyle = '#07060f';
      ctx.fillRect(0, horizon, W, H - horizon);
      // 젖은 바닥에 비친 도시
      const depth = H - horizon;
      ctx.save();
      ctx.globalAlpha = 0.35;
      ctx.translate(0, horizon * 2);
      ctx.scale(1, -1);
      ctx.drawImage(ctx.canvas, 0, horizon - depth, W, depth, 0, horizon - depth, W, depth);
      ctx.restore();
      ctx.fillStyle = 'rgba(7,6,15,0.45)';
      for (let i = 0; i < 14; i++) {
        const y = horizon + ((i * 37 * s + t * 0.02 * s) % depth);
        ctx.fillRect(0, y, W, Math.max(1, 2 * s));
      }
      rain(ctx, t);
    };
  }

  // ───────── 노을 바다 ─────────
  function sunsetSea(ctx, W, H) {
    const s = W / 1920;
    const horizon = H * 0.6;
    const sky = layer(W, H, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, horizon);
      gr.addColorStop(0, '#2a1b5c');
      gr.addColorStop(0.55, '#8a3f8c');
      gr.addColorStop(1, '#ff8a6b');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, horizon);
      glow(g, W * 0.5, horizon, H * 0.5, 'rgba(255,190,120,0.55)');
      g.fillStyle = '#ffd9a0';
      g.beginPath();
      g.arc(W * 0.5, horizon, H * 0.09, Math.PI, TAU);
      g.fill();
    });
    const sea = layer(W, H - horizon, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#5a2e6e');
      gr.addColorStop(1, '#120a2a');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    });
    const clouds = layer(W / 3, H / 3, (g, w, h) => {
      for (let i = 0; i < 9; i++) {
        wrapGlow(g, w, rand(0, w), rand(h * 0.15, h * 0.75), 0.22, rand(w * 0.08, w * 0.2), `rgba(255,${Math.round(rand(150, 200))},${Math.round(rand(170, 210))},0.4)`);
      }
    });
    const glints = Array.from({ length: 280 }, () => {
      const d = Math.pow(Math.random(), 1.5);
      return {
        x: W * 0.5 + (Math.random() - 0.5) * (0.05 + d * 0.55) * W,
        y: horizon + d * (H - horizon),
        len: (4 + d * 40) * s,
        ph: rand(0, TAU),
      };
    });

    return (t) => {
      ctx.drawImage(sky, 0, 0);
      const off = (t * 0.006 * s) % W;
      ctx.drawImage(clouds, off - W, 0, W, H);
      ctx.drawImage(clouds, off, 0, W, H);
      ctx.drawImage(sea, 0, horizon);
      ctx.save();
      ctx.translate(W * 0.5, horizon);
      ctx.scale(1, 2.5);
      glow(ctx, 0, 0, H * 0.12, 'rgba(255,190,130,0.35)');
      ctx.restore();
      for (const gl of glints) {
        const a = 0.5 + 0.5 * Math.sin(t / 280 + gl.ph);
        ctx.fillStyle = `rgba(255,214,160,${(a * 0.8).toFixed(2)})`;
        ctx.fillRect(gl.x - gl.len / 2, gl.y, gl.len, Math.max(1, 1.5 * s));
      }
    };
  }

  // ───────── 오로라 설원 ─────────
  function auroraField(ctx, W, H) {
    const s = W / 1920;
    const sky = layer(W, H, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#020615');
      gr.addColorStop(1, '#0d2342');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    });
    const curtain = (rgb) => layer(1, 256, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, `rgba(${rgb},0)`);
      gr.addColorStop(0.75, `rgba(${rgb},0.3)`);
      gr.addColorStop(0.95, `rgba(${rgb},0.85)`);
      gr.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    });
    const bands = [
      { sprite: curtain('90,255,170'), base: 0.4, amp: 0.07, ph: 0 },
      { sprite: curtain('160,110,255'), base: 0.3, amp: 0.06, ph: 2 },
    ];
    const ridges = layer(W, H * 0.35, (g, w, h) => {
      const ridge = (base, rough, top, bottom) => {
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, top);
        gr.addColorStop(1, bottom);
        g.fillStyle = gr;
        g.beginPath();
        g.moveTo(0, h);
        let y = h * base;
        for (let x = 0; x <= w + 20; x += w / 40) {
          y = Math.min(h * 0.95, Math.max(h * 0.05, y + rand(-rough, rough) * h));
          g.lineTo(x, y);
        }
        g.lineTo(w, h);
        g.closePath();
        g.fill();
      };
      ridge(0.35, 0.12, '#3a4a70', '#1a2440');
      ridge(0.65, 0.08, '#dfe8f7', '#7f93b8');
    });
    const stars = makeStars(W, H * 0.7, 5000, s);
    const snow = window.CosmicEffects.create('snow', W, H);
    const step = Math.max(2, 6 * s);

    return (t) => {
      ctx.drawImage(sky, 0, 0);
      drawStars(ctx, stars);
      ctx.globalCompositeOperation = 'lighter';
      for (const b of bands) {
        for (let x = 0; x < W; x += step) {
          const u = x / W;
          const y = H * (b.base + Math.sin(u * 7 + t * 0.0003 + b.ph) * b.amp + Math.sin(u * 19 - t * 0.0005) * b.amp * 0.35);
          const h = H * (0.14 + 0.08 * Math.sin(u * 11 + t * 0.0007 + b.ph));
          ctx.globalAlpha = 0.55 + 0.45 * Math.sin(u * 23 + t * 0.001 + b.ph) ** 2;
          ctx.drawImage(b.sprite, x, y - h, step, h);
        }
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(ridges, 0, H * 0.65);
      snow(ctx, t);
    };
  }

  // 들쭉날쭉한 능선 실루엣 (산·언덕 공통)
  function ridge(g, w, h, base, rough, fill) {
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(0, h);
    let y = h * base;
    for (let x = 0; x <= w + 20; x += w / 40) {
      y = Math.min(h * 0.98, Math.max(h * 0.05, y + rand(-rough, rough) * h));
      g.lineTo(x, y);
    }
    g.lineTo(w, h);
    g.closePath();
    g.fill();
  }

  // 같은 캔버스의 수평선 위쪽을 아래로 뒤집어 물에 비친 모습 + 흐르는 물결 줄
  function reflect(ctx, W, H, horizon, t, s, tint) {
    const depth = H - horizon;
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.translate(0, horizon * 2);
    ctx.scale(1, -1);
    ctx.drawImage(ctx.canvas, 0, horizon - depth, W, depth, 0, horizon - depth, W, depth);
    ctx.restore();
    ctx.fillStyle = tint;
    for (let i = 0; i < 18; i++) {
      const y = horizon + ((i * 31 * s + t * 0.015 * s) % depth);
      ctx.fillRect(0, y, W, Math.max(1, 2 * s));
    }
  }

  // ───────── 불꽃놀이 강변 ─────────
  function fireworks(ctx, W, H) {
    const s = W / 1920;
    const horizon = H * 0.66;
    const sky = layer(W, H, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, horizon);
      gr.addColorStop(0, '#070722');
      gr.addColorStop(1, '#2a1748');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      glow(g, W * 0.5, horizon, W * 0.45, 'rgba(255,140,90,0.14)');
    });
    const city = layer(W, H, (g) => {
      for (let x = 0; x < W;) {
        const w = rand(40, 120) * s;
        const h = rand(0.04, 0.15) * H;
        g.fillStyle = '#0c0a1c';
        g.fillRect(x, horizon - h, w, h);
        g.fillStyle = 'rgba(255,205,130,0.75)';
        for (let wy = horizon - h + 6 * s; wy < horizon - 6 * s; wy += 14 * s) {
          for (let wx = x + 4 * s; wx < x + w - 6 * s; wx += 11 * s) {
            if (Math.random() < 0.28) g.fillRect(wx, wy, Math.max(1, 4 * s), Math.max(1, 6 * s));
          }
        }
        x += w + rand(2, 8) * s;
      }
    });
    const stars = makeStars(W, horizon, 7000, s);
    const palette = ['255,120,170', '255,210,120', '140,200,255', '190,140,255', '140,255,190', '255,250,240'];
    const rockets = [];
    const sparks = [];
    const flashes = [];
    let next = 0;
    const launch = () => rockets.push({
      x: rand(0.15, 0.85) * W, y: horizon, vx: rand(-1, 1) * s, vy: -rand(10, 14) * s * 1.2,
      target: rand(0.12, 0.4) * H, color: palette[Math.floor(Math.random() * palette.length)],
    });
    const explode = (r) => {
      flashes.push({ x: r.x, y: r.y, life: 1, color: r.color });
      const n = Math.round(rand(90, 150));
      const speed = rand(5, 8.5) * s * 1.2;
      const ring = Math.random() < 0.3;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + rand(-0.05, 0.05);
        const v = ring ? speed : speed * Math.sqrt(Math.random());
        sparks.push({
          x: r.x, y: r.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, decay: rand(0.008, 0.014),
          color: Math.random() < 0.15 ? '255,255,255' : r.color,
        });
      }
    };

    return (t) => {
      ctx.drawImage(sky, 0, 0);
      drawStars(ctx, stars);
      if (t > next) {
        next = t + rand(700, 1800);
        launch();
        if (Math.random() < 0.3) launch();
      }
      ctx.globalCompositeOperation = 'lighter';
      // 터지는 순간 주변 하늘이 번쩍
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        f.life -= 0.06;
        if (f.life <= 0) { flashes.splice(i, 1); continue; }
        glow(ctx, f.x, f.y, 260 * s, `rgba(${f.color},${(f.life * 0.3).toFixed(2)})`);
      }
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.x += r.vx;
        r.y += r.vy;
        r.vy *= 0.985;
        ctx.fillStyle = 'rgba(255,230,200,0.9)';
        ctx.fillRect(r.x, r.y, Math.max(1.5, 2.5 * s), Math.max(3, 8 * s));
        if (r.y <= r.target || r.vy > -1.5 * s) {
          explode(r);
          rockets.splice(i, 1);
        }
      }
      for (let i = sparks.length - 1; i >= 0; i--) {
        const p = sparks[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.97;
        p.vy = p.vy * 0.97 + 0.06 * s;
        p.life -= p.decay;
        if (p.life <= 0) { sparks.splice(i, 1); continue; }
        const a = p.life * (0.7 + 0.3 * Math.random());
        const z = Math.max(1.5, 3.6 * s * p.life + 0.8);
        ctx.fillStyle = `rgba(${p.color},${a.toFixed(2)})`;
        ctx.fillRect(p.x, p.y, z, z);
        ctx.fillStyle = `rgba(${p.color},${(a * 0.35).toFixed(2)})`;
        ctx.fillRect(p.x - p.vx * 2, p.y - p.vy * 2, z, z);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(city, 0, 0);
      ctx.fillStyle = '#06061a';
      ctx.fillRect(0, horizon, W, H - horizon);
      reflect(ctx, W, H, horizon, t, s, 'rgba(6,6,26,0.5)');
    };
  }

  // ───────── 깊은 바다 ─────────
  function deepSea(ctx, W, H) {
    const s = W / 1920;
    const bg = layer(W, H, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#1a6f8f');
      gr.addColorStop(0.45, '#0d3a63');
      gr.addColorStop(1, '#04122a');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      glow(g, W * 0.5, -H * 0.1, W * 0.6, 'rgba(160,240,255,0.35)');
    });
    const reef = layer(W, H * 0.3, (g, w, h) => {
      const coral = (x, y, ang, len, depth, color) => {
        if (depth === 0) return;
        const x2 = x + Math.cos(ang) * len;
        const y2 = y + Math.sin(ang) * len;
        g.strokeStyle = color;
        g.lineWidth = Math.max(1, depth * 2.2 * s);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x2, y2);
        g.stroke();
        coral(x2, y2, ang - rand(0.2, 0.6), len * 0.75, depth - 1, color);
        coral(x2, y2, ang + rand(0.2, 0.6), len * 0.75, depth - 1, color);
      };
      g.lineCap = 'round';
      for (let i = 0; i < 14; i++) {
        coral(rand(0, w), h, -Math.PI / 2 + rand(-0.3, 0.3), rand(25, 55) * s, 5,
          ['rgba(255,120,140,0.55)', 'rgba(255,170,90,0.5)', 'rgba(170,120,255,0.5)'][i % 3]);
      }
      g.fillStyle = '#071a30';
      for (let i = 0; i < 10; i++) {
        g.beginPath();
        g.ellipse(rand(0, w), h * rand(0.75, 1), rand(0.06, 0.14) * w, rand(0.25, 0.5) * h, 0, 0, TAU);
        g.fill();
      }
    });
    const rays = Array.from({ length: 7 }, (_, i) => ({
      x: ((i + 0.5) / 7) * W + rand(-60, 60) * s, w: rand(60, 160) * s, ph: rand(0, TAU), tilt: rand(-0.25, 0.1),
    }));
    const weeds = Array.from({ length: 26 }, () => ({
      x: rand(0, W), h: rand(0.12, 0.32) * H, w: Math.max(2, rand(6, 14) * s), ph: rand(0, TAU),
      c: Math.random() < 0.5 ? '18,70,60' : '22,90,70',
    }));
    const school = () => {
      const dir = Math.random() < 0.5 ? 1 : -1;
      return {
        dir,
        y: rand(0.2, 0.65) * H,
        x: dir > 0 ? -rand(100, 600) * s : W + rand(100, 600) * s,
        v: rand(0.8, 1.6) * s * 1.3,
        color: Math.random() < 0.5 ? 'rgba(10,30,55,0.8)' : 'rgba(255,190,90,0.85)',
        members: Array.from({ length: Math.round(rand(6, 14)) }, () => ({
          dx: rand(-80, 80) * s, dy: rand(-40, 40) * s, z: rand(0.7, 1.2), ph: rand(0, TAU),
        })),
      };
    };
    const fish = Array.from({ length: 4 }, school);
    const bubbles = Array.from({ length: 40 }, () => ({
      x: rand(0, W), y: rand(0, H), r: Math.max(1.5, rand(2, 7) * s), v: rand(0.6, 1.6) * s * 1.3, ph: rand(0, TAU),
    }));
    const flakes = Array.from({ length: 120 }, () => ({
      x: rand(0, W), y: rand(0, H), r: Math.max(0.8, rand(0.6, 1.8) * s), v: rand(0.1, 0.4) * s,
    }));

    return (t) => {
      ctx.drawImage(bg, 0, 0);
      ctx.globalCompositeOperation = 'lighter';
      for (const r of rays) {
        const a = 0.06 + 0.05 * Math.sin(t / 2500 + r.ph);
        const sway = Math.sin(t / 4000 + r.ph) * 40 * s;
        const gr = ctx.createLinearGradient(0, 0, 0, H * 0.85);
        gr.addColorStop(0, `rgba(190,250,255,${a.toFixed(3)})`);
        gr.addColorStop(1, 'rgba(190,250,255,0)');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.moveTo(r.x - r.w / 2 + sway, 0);
        ctx.lineTo(r.x + r.w / 2 + sway, 0);
        ctx.lineTo(r.x + r.w * 1.6 + sway + r.tilt * H, H * 0.85);
        ctx.lineTo(r.x - r.w * 0.6 + sway + r.tilt * H, H * 0.85);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';

      ctx.fillStyle = 'rgba(220,240,255,0.35)';
      for (const p of flakes) {
        p.y += p.v;
        p.x += Math.sin(t / 3000 + p.y * 0.01) * 0.2 * s;
        if (p.y > H) p.y = -5;
        ctx.fillRect(p.x, p.y, p.r, p.r);
      }

      for (let k = 0; k < fish.length; k++) {
        const f = fish[k];
        f.x += f.v * f.dir;
        if ((f.dir > 0 && f.x > W + 700 * s) || (f.dir < 0 && f.x < -700 * s)) { fish[k] = school(); continue; }
        ctx.fillStyle = f.color;
        for (const m of f.members) {
          const L = 22 * s * m.z;
          const wag = Math.sin(t / 150 + m.ph) * 0.25;
          ctx.save();
          ctx.translate(f.x + m.dx, f.y + m.dy + Math.sin(t / 600 + m.ph) * 6 * s);
          ctx.scale(f.dir, 1);
          ctx.beginPath();
          ctx.ellipse(0, 0, L, L * 0.38, 0, 0, TAU);
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(-L * 0.85, 0);
          ctx.lineTo(-L * 1.5, -L * 0.4 + wag * L);
          ctx.lineTo(-L * 1.5, L * 0.4 + wag * L);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }
      }

      ctx.lineCap = 'round';
      for (const wd of weeds) {
        const tip = Math.sin(t / 1800 + wd.ph) * wd.h * 0.12;
        ctx.strokeStyle = `rgba(${wd.c},0.95)`;
        ctx.lineWidth = wd.w;
        ctx.beginPath();
        ctx.moveTo(wd.x, H);
        ctx.bezierCurveTo(wd.x + tip * 0.2, H - wd.h * 0.35, wd.x + tip * 0.7, H - wd.h * 0.7, wd.x + tip, H - wd.h);
        ctx.stroke();
      }
      ctx.drawImage(reef, 0, H * 0.7);

      ctx.lineWidth = Math.max(1, 1.2 * s);
      for (const b of bubbles) {
        b.y -= b.v;
        b.x += Math.sin(t / 500 + b.ph) * 0.6 * s;
        if (b.y < -10) { b.y = H + 10; b.x = rand(0, W); }
        ctx.strokeStyle = 'rgba(220,250,255,0.55)';
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(b.x - b.r * 0.4, b.y - b.r * 0.4, Math.max(1, b.r * 0.35), Math.max(1, b.r * 0.35));
      }
    };
  }

  // ───────── 반딧불 숲 ─────────
  function fireflyForest(ctx, W, H) {
    const s = W / 1920;
    const sky = layer(W, H, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#08142a');
      gr.addColorStop(1, '#12302e');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      glow(g, W * 0.78, H * 0.2, H * 0.35, 'rgba(240,240,210,0.22)');
      g.fillStyle = '#f4f1d8';
      g.beginPath();
      g.arc(W * 0.78, H * 0.2, H * 0.05, 0, TAU);
      g.fill();
    });
    // 숲 세 겹 — 바람에 흔들릴 때 좌우 여유가 있도록 화면보다 10% 넓게
    const trees = (color, count, minH, maxH, baseY) => layer(W * 1.1, H, (g, w, h) => {
      g.fillStyle = color;
      for (let i = 0; i < count; i++) {
        const x = rand(0, w);
        const th = rand(minH, maxH) * h;
        g.fillRect(x - Math.max(2, th * 0.02), baseY * h - th * 0.4, Math.max(4, th * 0.04), th * 0.4 + h * (1 - baseY));
        const cw = th * rand(0.22, 0.32);
        for (let k = 0; k < 4; k++) {
          const y = baseY * h - th + k * th * 0.18;
          const ww = cw * (0.5 + k * 0.25);
          g.beginPath();
          g.moveTo(x, y - th * 0.12);
          g.lineTo(x + ww, y + th * 0.24);
          g.lineTo(x - ww, y + th * 0.24);
          g.closePath();
          g.fill();
        }
      }
      g.fillRect(0, baseY * h, w, h * (1 - baseY));
    });
    const far = trees('#11283a', 40, 0.25, 0.45, 0.78);
    const mid = trees('#0a1a24', 16, 0.35, 0.6, 0.86);
    const near = trees('#040b10', 4, 0.6, 0.95, 0.97);
    const mist = layer(W / 3, H / 3, (g, w, h) => {
      for (let i = 0; i < 10; i++) {
        wrapGlow(g, w, rand(0, w), rand(h * 0.45, h * 0.8), 0.2, rand(w * 0.1, w * 0.25), 'rgba(170,210,220,0.35)');
      }
    });
    const stars = makeStars(W, H * 0.5, 9000, s);
    const flies = window.CosmicEffects.create('fireflies', W, H);
    const blades = Array.from({ length: Math.round(260 * Math.max(0.4, s)) }, () => ({
      x: rand(0, W), h: rand(0.03, 0.09) * H, ph: rand(0, TAU),
    }));

    return (t) => {
      const sway = (amp, period) => Math.sin(t / period) * amp * W;
      ctx.drawImage(sky, 0, 0);
      drawStars(ctx, stars);
      ctx.drawImage(far, -W * 0.05 + sway(0.004, 7000), 0);
      const m = (t * 0.01 * s) % W;
      ctx.globalAlpha = 0.8;
      ctx.drawImage(mist, m - W, 0, W, H);
      ctx.drawImage(mist, m, 0, W, H);
      ctx.globalAlpha = 1;
      ctx.drawImage(mid, -W * 0.05 + sway(0.008, 6000), 0);
      flies(ctx, t);
      ctx.drawImage(near, -W * 0.05 + sway(0.014, 5000), 0);
      ctx.strokeStyle = '#03080b';
      ctx.lineWidth = Math.max(1, 2 * s);
      ctx.beginPath();
      for (const b of blades) {
        const bend = Math.sin(t / 900 + b.ph + b.x * 0.004) * b.h * 0.25;
        ctx.moveTo(b.x, H);
        ctx.quadraticCurveTo(b.x + bend * 0.3, H - b.h * 0.5, b.x + bend, H - b.h);
      }
      ctx.stroke();
    };
  }

  // ───────── 눈 내리는 마을 ─────────
  function snowVillage(ctx, W, H) {
    const s = W / 1920;
    const ground = H * 0.8;
    const sky = layer(W, H, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(0, '#0a1030');
      gr.addColorStop(1, '#2a3a6a');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      glow(g, W * 0.2, H * 0.22, H * 0.3, 'rgba(230,235,255,0.25)');
      g.fillStyle = '#f2f4ff';
      g.beginPath();
      g.arc(W * 0.2, H * 0.22, H * 0.055, 0, TAU);
      g.fill();
    });
    const hills = layer(W, H, (g, w, h) => {
      g.save();
      g.translate(0, h * 0.35);
      ridge(g, w, h * 0.5, 0.4, 0.08, '#2c3a66');
      ridge(g, w, h * 0.5, 0.7, 0.05, '#aebbdc');
      g.restore();
    });
    const houses = [];
    for (let x = rand(0, 40) * s; x < W;) {
      const w = rand(90, 170) * s;
      houses.push({ x, w, h: rand(70, 130) * s, roof: rand(40, 70) * s, chimney: Math.random() < 0.6 });
      x += w + rand(20, 90) * s;
    }
    const town = layer(W, H, (g) => {
      for (const hs of houses) {
        const y = ground - hs.h;
        g.fillStyle = '#141a33';
        g.fillRect(hs.x, y, hs.w, hs.h);
        g.beginPath();
        g.moveTo(hs.x - 8 * s, y);
        g.lineTo(hs.x + hs.w / 2, y - hs.roof);
        g.lineTo(hs.x + hs.w + 8 * s, y);
        g.closePath();
        g.fill();
        if (hs.chimney) g.fillRect(hs.x + hs.w * 0.68, y - hs.roof * 0.75, 14 * s, hs.roof * 0.6);
        g.fillStyle = '#e8eefc';
        g.beginPath();
        g.moveTo(hs.x - 10 * s, y + 2 * s);
        g.lineTo(hs.x + hs.w / 2, y - hs.roof - 3 * s);
        g.lineTo(hs.x + hs.w + 10 * s, y + 2 * s);
        g.lineTo(hs.x + hs.w + 4 * s, y + 8 * s);
        g.lineTo(hs.x + hs.w / 2, y - hs.roof + 8 * s);
        g.lineTo(hs.x - 4 * s, y + 8 * s);
        g.closePath();
        g.fill();
        if (hs.chimney) g.fillRect(hs.x + hs.w * 0.68 - 2 * s, y - hs.roof * 0.75 - 4 * s, 18 * s, 6 * s);
      }
      const gr = g.createLinearGradient(0, ground, 0, H);
      gr.addColorStop(0, '#dfe7f7');
      gr.addColorStop(1, '#9fb0d6');
      g.fillStyle = gr;
      g.fillRect(0, ground, W, H - ground);
    });
    const windows = houses.flatMap((hs) => {
      const cols = Math.max(1, Math.floor(hs.w / (40 * s)));
      return Array.from({ length: cols }, (_, c) => ({
        x: hs.x + ((c + 0.5) * hs.w) / cols - 9 * s, y: ground - hs.h * 0.62, w: 18 * s, h: 22 * s,
        ph: rand(0, TAU), on: Math.random() < 0.8,
      }));
    });
    const chimneys = houses.filter((hs) => hs.chimney).map((hs) => ({
      x: hs.x + hs.w * 0.68 + 7 * s, y: ground - hs.h - hs.roof * 0.75 - 4 * s,
    }));
    const smoke = [];
    const stars = makeStars(W, H * 0.55, 6000, s);
    const snow = window.CosmicEffects.create('snow', W, H);

    return (t) => {
      ctx.drawImage(sky, 0, 0);
      drawStars(ctx, stars);
      ctx.drawImage(hills, 0, 0);
      ctx.drawImage(town, 0, 0);
      for (const w of windows) {
        if (!w.on) continue;
        const flicker = 0.85 + 0.15 * Math.sin(t / 300 + w.ph) * Math.sin(t / 170 + w.ph * 2);
        glow(ctx, w.x + w.w / 2, w.y + w.h / 2, w.w * 2.2, `rgba(255,190,110,${(0.28 * flicker).toFixed(2)})`);
        ctx.fillStyle = `rgba(255,214,140,${flicker.toFixed(2)})`;
        ctx.fillRect(w.x, w.y, w.w, w.h);
        ctx.fillStyle = 'rgba(20,26,51,0.9)';
        ctx.fillRect(w.x + w.w / 2 - s, w.y, Math.max(1, 2 * s), w.h);
        ctx.fillRect(w.x, w.y + w.h / 2 - s, w.w, Math.max(1, 2 * s));
      }
      if (Math.random() < 0.25) {
        for (const c of chimneys) smoke.push({ x: c.x, y: c.y, r: 6 * s, a: 0.35, vx: rand(0.2, 0.6) * s, vy: -rand(0.5, 0.9) * s });
      }
      for (let i = smoke.length - 1; i >= 0; i--) {
        const p = smoke[i];
        p.x += p.vx + Math.sin(t / 800 + p.y * 0.02) * 0.2 * s;
        p.y += p.vy;
        p.r += 0.12 * s;
        p.a -= 0.0035;
        if (p.a <= 0) { smoke.splice(i, 1); continue; }
        glow(ctx, p.x, p.y, p.r * 2, `rgba(200,205,220,${p.a.toFixed(3)})`);
      }
      snow(ctx, t);
    };
  }

  window.CosmicScenes = [
    { id: 'nebula', name: '코스믹 네뷸라', desc: '흐르는 성운, 나선은하, 고리 행성', kind: 'space', create: nebula },
    { id: 'milkyway', name: '은하수', desc: '천천히 도는 밤하늘과 산 능선', kind: 'space', create: milkyway },
    { id: 'warp', name: '워프 드라이브', desc: '별빛 사이를 가르는 하이퍼스페이스', kind: 'space', create: warp },
    { id: 'blackhole', name: '블랙홀', desc: '빛을 삼키며 도는 강착원반', kind: 'space', create: blackhole },
    { id: 'sakuranight', name: '벚꽃 밤', desc: '달빛 아래 흩날리는 벚꽃', create: sakuraNight },
    { id: 'neonrain', name: '네온 비', desc: '비 내리는 네온 도시와 젖은 거리', create: neonRain },
    { id: 'sunsetsea', name: '노을 바다', desc: '반짝이는 물결과 흐르는 구름', create: sunsetSea },
    { id: 'aurora', name: '오로라 설원', desc: '춤추는 오로라와 눈 덮인 산', create: auroraField },
    { id: 'fireworks', name: '불꽃놀이 강변', desc: '밤하늘을 수놓는 불꽃과 강물에 비친 도시', create: fireworks },
    { id: 'deepsea', name: '깊은 바다', desc: '햇살이 일렁이는 바닷속 물고기 떼와 해초', create: deepSea },
    { id: 'fireflyforest', name: '반딧불 숲', desc: '안개 낀 숲속을 떠다니는 반딧불', create: fireflyForest },
    { id: 'snowvillage', name: '눈 내리는 마을', desc: '굴뚝 연기와 따뜻한 창문 불빛', create: snowVillage },
  ];

  // 캔버스 크기에 맞춰 그리기 함수를 만들고 fps 제한으로 재생. factory(ctx, W, H) → draw(t)
  window.runCanvas = (canvas, factory, fps = 30) => {
    const ctx = canvas.getContext('2d');
    let draw = null;
    let last = 0;
    let raf = 0;
    let playing = true;

    const setup = () => {
      const dpr = window.devicePixelRatio || 1;
      canvas.width = Math.max(1, Math.round(canvas.clientWidth * dpr));
      canvas.height = Math.max(1, Math.round(canvas.clientHeight * dpr));
      draw = factory(ctx, canvas.width, canvas.height);
      // 정지 상태로 시작해도 빈 화면이 아니도록 첫 장면을 한 번 그림
      draw(performance.now());
    };
    const loop = (t) => {
      raf = requestAnimationFrame(loop);
      if (!playing || t - last < 1000 / fps) return;
      last = t;
      draw(t);
    };

    const observer = new ResizeObserver(setup);
    observer.observe(canvas);
    setup();
    raf = requestAnimationFrame(loop);
    return {
      play: () => { playing = true; },
      pause: () => { playing = false; },
      stop: () => {
        cancelAnimationFrame(raf);
        observer.disconnect();
      },
    };
  };

  window.runScene = (canvas, sceneId, fps = 30) => {
    const scene = window.CosmicScenes.find((sc) => sc.id === sceneId) || window.CosmicScenes[0];
    return window.runCanvas(canvas, scene.create, fps);
  };
})();
