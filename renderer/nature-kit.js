// 풍경 장면 조립 엔진 — 설정(하늘·산·물·나무·풀·건물·날씨·입자)을 받아 공통 바람으로 함께 움직이는 장면을 만듦
(() => {
  const { TAU, rand, clamp, lerp, seeded, layer, glow, dot, gust } = window.CosmicKit;

  const rgb = (hex) => {
    const n = parseInt(hex.slice(1), 16);
    return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
  };

  // ───────── 하늘 ─────────
  function skyLayer(W, H, sky) {
    return layer(W, H, (g) => {
      const gr = g.createLinearGradient(0, 0, 0, H * (sky.span ?? 1));
      sky.colors.forEach((c, i) => gr.addColorStop(i / (sky.colors.length - 1), c));
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
      for (const [x, y, r, c, a] of sky.hazes || []) glow(g, x * W, y * H, r * W, rgb(c), a);
    });
  }

  function starsLayer(W, H, density, maxY, rng) {
    const s = W / 1920;
    const pts = Array.from({ length: Math.floor((W * H * maxY) / density) }, () => ({
      x: rng() * W, y: rng() ** 1.4 * maxY * H, r: Math.max(0.7, (0.5 + rng() * 1.5) * s), ph: rng() * TAU, sp: 0.5 + rng() * 1.5,
    }));
    return (ctx, t) => {
      ctx.fillStyle = '#fff';
      for (const p of pts) {
        ctx.globalAlpha = (0.3 + 0.7 * (0.5 + 0.5 * Math.sin((t / 1000) * p.sp + p.ph))) * (1 - p.y / (maxY * H) * 0.6);
        ctx.fillRect(p.x, p.y, p.r, p.r);
      }
      ctx.globalAlpha = 1;
    };
  }

  // 해·달: 은은한 빛 + 원반 (달은 무늬)
  function orbLayer(W, H, o, rng) {
    const r = o.r * W;
    const x = o.x * W; const y = o.y * H;
    const img = layer(r * 8, r * 8, (g, w) => {
      const c = w / 2;
      glow(g, c, c, r * 4, rgb(o.glow || o.color), o.glowA ?? 0.45);
      g.fillStyle = o.color;
      g.beginPath();
      g.arc(c, c, r, 0, TAU);
      g.fill();
      if (o.moon) {
        for (let i = 0; i < 7; i++) {
          g.fillStyle = 'rgba(120,120,140,0.18)';
          g.beginPath();
          g.arc(c + (rng() - 0.5) * r * 1.2, c + (rng() - 0.5) * r * 1.2, r * (0.1 + rng() * 0.2), 0, TAU);
          g.fill();
        }
      }
    });
    return (ctx, t) => {
      const pulse = 1 + 0.02 * Math.sin(t / 2500);
      ctx.drawImage(img, x - r * 4 * pulse, y - r * 4 * pulse, r * 8 * pulse, r * 8 * pulse);
    };
  }

  // 오로라: 세로 그라디언트 커튼이 물결치며 흐름
  function auroraLayer(W, H, a) {
    const s = W / 1920;
    const cols = Math.ceil(W / (6 * s + 2));
    return (ctx, t) => {
      ctx.globalCompositeOperation = 'lighter';
      for (const [k, col] of (a.colors || ['80,255,170', '120,140,255']).entries()) {
        for (let i = 0; i < cols; i++) {
          const x = (i / cols) * W;
          const u = x / W;
          const top = H * (a.y + 0.08 * Math.sin(u * 5 + t / 4000 + k) + 0.04 * Math.sin(u * 13 - t / 2500));
          const hgt = H * a.h * (0.6 + 0.4 * Math.sin(u * 7 + t / 3000 + k * 2));
          const al = (0.12 + 0.1 * Math.sin(u * 23 + t / 900 + k)) * (a.alpha ?? 1);
          const gr = ctx.createLinearGradient(0, top, 0, top + hgt);
          gr.addColorStop(0, `rgba(${col},0)`);
          gr.addColorStop(0.7, `rgba(${col},${al.toFixed(3)})`);
          gr.addColorStop(1, `rgba(${col},0)`);
          ctx.fillStyle = gr;
          ctx.fillRect(x, top, W / cols + 1, hgt);
        }
      }
      ctx.globalCompositeOperation = 'source-over';
    };
  }

  // 구름: 부드러운 원을 뭉친 스프라이트가 바람 따라 흐름
  function cloudsLayer(W, H, c, rng) {
    const s = W / 1920;
    const sprites = Array.from({ length: 4 }, () => layer(500 * s + 20, 200 * s + 10, (g, w, h) => {
      for (let i = 0; i < 14; i++) {
        const x = w * (0.2 + rng() * 0.6); const y = h * (0.45 + rng() * 0.25);
        glow(g, x, y, h * (0.25 + rng() * 0.3), rgb(c.color || '#ffffff'), 0.5);
      }
    }));
    const items = Array.from({ length: c.count || 6 }, () => ({
      x: rng() * W * 1.3, y: lerp(c.y[0], c.y[1], rng()) * H, sc: (c.scale || 1) * (0.7 + rng() * 0.8), k: Math.floor(rng() * 4), sp: 0.6 + rng() * 0.8,
    }));
    return (ctx, t, dt, wind) => {
      ctx.globalAlpha = c.alpha ?? 0.8;
      for (const it of items) {
        it.x += (c.speed ?? 12) * s * it.sp * wind * dt;
        const w = sprites[it.k].width * it.sc;
        if (it.x > W + w * 0.5) it.x = -w;
        if (it.x < -w) it.x = W + w * 0.4;
        ctx.drawImage(sprites[it.k], it.x - w / 2, it.y - sprites[it.k].height * it.sc / 2, w, sprites[it.k].height * it.sc);
      }
      ctx.globalAlpha = 1;
    };
  }

  // 산·언덕 능선 (미리 그림)
  function ridgeLayer(W, H, m, rng) {
    return layer(W, H, (g) => {
      const ph = rng() * 100;
      g.beginPath();
      g.moveTo(0, H);
      for (let x = 0; x <= W + 8; x += 8) {
        const u = x / W;
        let y = m.y;
        y -= m.rough * (0.5 * Math.sin(u * (m.freq || 3) * TAU / 3 + ph) + 0.3 * Math.sin(u * 9 + ph * 2) + 0.15 * Math.sin(u * 23 + ph * 3));
        if (m.peaks) y -= m.rough * 1.4 * Math.max(0, Math.sin(u * m.peaks * Math.PI + ph)) ** 6;
        g.lineTo(x, y * H);
      }
      g.lineTo(W, H);
      g.closePath();
      const gr = g.createLinearGradient(0, (m.y - m.rough * 1.5) * H, 0, H);
      gr.addColorStop(0, m.color);
      gr.addColorStop(1, m.color2 || m.color);
      g.fillStyle = gr;
      g.fill();
      if (m.snow) {
        g.save();
        g.clip();
        const sg = g.createLinearGradient(0, (m.y - m.rough * 1.6) * H, 0, (m.y - m.rough * 0.4) * H);
        sg.addColorStop(0, 'rgba(250,252,255,0.9)');
        sg.addColorStop(1, 'rgba(250,252,255,0)');
        g.fillStyle = sg;
        g.fillRect(0, 0, W, H);
        g.restore();
      }
    });
  }

  // ───────── 나무 스프라이트 (밑동 중심 아래) ─────────
  function treeSprite(type, size, col, rng) {
    const w = size; const h = size * 1.6;
    return layer(w, h, (g) => {
      const bx = w / 2; const by = h;
      const blob = (x, y, r, c) => {
        g.fillStyle = c;
        g.beginPath();
        g.arc(x, y, r, 0, TAU);
        g.fill();
      };
      const trunk = (tw, th, c) => {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(bx - tw, by);
        g.lineTo(bx - tw * 0.4, by - th);
        g.lineTo(bx + tw * 0.4, by - th);
        g.lineTo(bx + tw, by);
        g.fill();
      };
      if (type === 'pine') {
        trunk(w * 0.04, h * 0.2, col.trunk || '#1a1410');
        for (let i = 0; i < 6; i++) {
          const y = by - h * (0.12 + i * 0.14);
          const hw = w * (0.42 - i * 0.06);
          g.fillStyle = i % 2 ? col.leaf : col.leaf2 || col.leaf;
          g.beginPath();
          g.moveTo(bx - hw, y);
          g.lineTo(bx, y - h * 0.22);
          g.lineTo(bx + hw, y);
          g.fill();
          if (col.snow) {
            g.fillStyle = 'rgba(245,250,255,0.85)';
            g.beginPath();
            g.moveTo(bx - hw * 0.5, y - h * 0.11);
            g.lineTo(bx, y - h * 0.22);
            g.lineTo(bx + hw * 0.5, y - h * 0.11);
            g.fill();
          }
        }
      } else if (type === 'palm') {
        g.strokeStyle = col.trunk || '#3a2a1a';
        g.lineWidth = w * 0.05;
        g.beginPath();
        g.moveTo(bx, by);
        g.quadraticCurveTo(bx + w * 0.15, by - h * 0.5, bx + w * 0.05, by - h * 0.8);
        g.stroke();
        const tx = bx + w * 0.05; const ty = by - h * 0.8;
        g.fillStyle = col.leaf;
        for (let i = 0; i < 8; i++) {
          const a = -Math.PI / 2 + (i - 3.5) * 0.42;
          const lx = tx + Math.cos(a) * w * 0.48; const ly = ty + Math.sin(a) * w * 0.3 + w * 0.12;
          g.beginPath();
          g.moveTo(tx, ty);
          g.quadraticCurveTo((tx + lx) / 2 + Math.sin(a) * w * 0.08, (ty + ly) / 2 - w * 0.12, lx, ly);
          g.quadraticCurveTo((tx + lx) / 2, (ty + ly) / 2 - w * 0.02, tx, ty);
          g.fill();
        }
      } else if (type === 'bamboo') {
        for (let k = 0; k < 3; k++) {
          const x = bx + (k - 1) * w * 0.18;
          g.fillStyle = k === 1 ? col.trunk : col.leaf2 || col.trunk;
          g.fillRect(x - w * 0.025, 0, w * 0.05, h);
          for (let y = h * 0.15; y < h; y += h * 0.13) g.fillRect(x - w * 0.035, y, w * 0.07, 2);
          g.fillStyle = col.leaf;
          for (let i = 0; i < 5; i++) {
            const ly = h * (0.05 + rng() * 0.5);
            const dir = rng() < 0.5 ? -1 : 1;
            g.beginPath();
            g.ellipse(x + dir * w * 0.1, ly, w * 0.1, w * 0.025, dir * 0.4, 0, TAU);
            g.fill();
          }
        }
      } else if (type === 'bare') {
        const branch = (x, y, len, ang, d) => {
          const ex = x + Math.cos(ang) * len; const ey = y + Math.sin(ang) * len;
          g.strokeStyle = col.trunk;
          g.lineWidth = Math.max(1, d * w * 0.012);
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(ex, ey);
          g.stroke();
          if (d > 1) {
            branch(ex, ey, len * 0.72, ang - 0.45 - rng() * 0.2, d - 1);
            branch(ex, ey, len * 0.72, ang + 0.45 + rng() * 0.2, d - 1);
          }
        };
        branch(bx, by, h * 0.3, -Math.PI / 2, 6);
      } else {
        // 둥근 잎 나무: round·sakura·maple·birch 는 색만 다름
        trunk(w * 0.05, h * 0.5, col.trunk || '#2a1d14');
        g.strokeStyle = col.trunk || '#2a1d14';
        g.lineWidth = w * 0.025;
        for (let i = 0; i < 4; i++) {
          g.beginPath();
          g.moveTo(bx, by - h * 0.35);
          g.lineTo(bx + (rng() - 0.5) * w * 0.6, by - h * (0.5 + rng() * 0.2));
          g.stroke();
        }
        const leaves = [col.leaf, col.leaf2 || col.leaf, col.leaf3 || col.leaf];
        for (let i = 0; i < 26; i++) {
          const a = rng() * TAU; const d = rng() ** 0.6 * w * 0.33;
          blob(bx + Math.cos(a) * d, by - h * 0.62 + Math.sin(a) * d * 0.75, w * (0.09 + rng() * 0.08), leaves[i % 3]);
        }
      }
    });
  }

  // 나무 줄: 스프라이트를 밑동 기준으로 기울여(전단) 바람에 흔들림 — 꼭대기일수록 크게
  function treesLayer(W, H, tr, rng) {
    const s = W / 1920;
    const col = tr.colors;
    const sprites = Array.from({ length: 4 }, () => treeSprite(tr.type, tr.size * 1920 * s, col, rng));
    const n = tr.count;
    const items = Array.from({ length: n }, (_, i) => {
      const x = tr.xs ? tr.xs[i] : lerp(tr.x?.[0] ?? -0.05, tr.x?.[1] ?? 1.05, (i + rng() * 0.8) / n);
      return { x: x * W, y: lerp(tr.y[0], tr.y[1], rng()) * H, sc: 0.7 + rng() * 0.6, k: Math.floor(rng() * 4), ph: rng() * TAU };
    }).sort((a, b) => a.y - b.y);
    const stiff = tr.type === 'pine' ? 0.5 : tr.type === 'palm' ? 1.3 : 1;
    return (ctx, t, dt, wind, gst) => {
      for (const it of items) {
        const sp = sprites[it.k];
        const w = sp.width * it.sc; const h = sp.height * it.sc;
        const sway = (tr.sway ?? 0.05) * stiff * wind * gst * (0.6 + 0.4 * Math.sin(t / 1300 + it.ph)) + 0.012 * Math.sin(t / 470 + it.ph * 3);
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.transform(1, 0, -sway, 1, 0, 0);
        if (tr.shade) ctx.globalAlpha = tr.shade;
        ctx.drawImage(sp, -w / 2, -h, w, h);
        ctx.restore();
      }
    };
  }

  // 풀밭: 풀잎 띠를 조각으로 나눠 조각마다 시차를 두고 기울임 — 바람 물결이 옆으로 지나감
  function grassLayer(W, H, gs, rng) {
    const s = W / 1920;
    const pieces = 12;
    const pw = Math.ceil(W / pieces) + 2;
    const bh = gs.h * H;
    const strips = Array.from({ length: pieces }, () => layer(pw, bh + 4, (g, w, h) => {
      const n = Math.round(w * (gs.density ?? 0.7));
      for (let i = 0; i < n; i++) {
        const x = rng() * w; const len = h * (0.4 + rng() * 0.6);
        g.strokeStyle = rng() < 0.5 ? gs.color : gs.color2 || gs.color;
        g.lineWidth = Math.max(1, (1 + rng() * 1.5) * s);
        g.beginPath();
        g.moveTo(x, h);
        g.quadraticCurveTo(x + (rng() - 0.5) * 6 * s, h - len * 0.5, x + (rng() - 0.3) * 10 * s, h - len);
        g.stroke();
        if (gs.flowers && rng() < 0.08) {
          g.fillStyle = gs.flowers[Math.floor(rng() * gs.flowers.length)];
          g.beginPath();
          g.arc(x + (rng() - 0.3) * 10 * s, h - len, (2 + rng() * 2.5) * s, 0, TAU);
          g.fill();
        }
      }
    }));
    const y0 = gs.y * H;
    return (ctx, t, dt, wind, gst) => {
      if (gs.ground) {
        ctx.fillStyle = gs.ground;
        ctx.fillRect(0, y0, W, H - y0);
      }
      for (let i = 0; i < pieces; i++) {
        const sway = 0.25 * wind * gst * (0.5 + 0.5 * Math.sin(t / 900 - i * 0.6)) + 0.05 * Math.sin(t / 380 + i);
        ctx.save();
        ctx.translate(i * (pw - 2), y0);
        ctx.transform(1, 0, -sway, 1, 0, 0);
        ctx.drawImage(strips[i], 0, -bh - 4);
        ctx.restore();
      }
    };
  }

  // 물: 위 장면을 거꾸로 비추고 줄마다 흔들어 잔물결 + 반짝임
  function waterLayer(W, H, wt, rng) {
    const s = W / 1920;
    const y0 = wt.y * H;
    const hgt = H - y0;
    const sparkles = Array.from({ length: Math.round((W * hgt) / 6000) }, () => ({ x: rng() * W, y: y0 + rng() ** 1.5 * hgt, ph: rng() * TAU }));
    const tint = layer(W, Math.max(1, hgt), (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, wt.tint || 'rgba(20,40,80,0.35)');
      gr.addColorStop(1, wt.tint2 || 'rgba(5,10,25,0.75)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
    });
    // 비출 영역(수평선 위)을 프레임마다 한 번만 떠 둠 — 화면 캔버스를 자기 자신에 줄마다 복사하면 매우 느림
    const squash = wt.squash ?? 0.9;
    const reflH = Math.max(1, Math.min(Math.ceil(y0), Math.ceil(hgt * squash) + 4));
    const buf = layer(W, reflH, () => {});
    const bg = buf.getContext('2d');
    return (ctx, t) => {
      bg.clearRect(0, 0, W, reflH);
      bg.drawImage(ctx.canvas, 0, y0 - reflH, W, reflH, 0, 0, W, reflH);
      const step = Math.max(3, Math.round(4 * s));
      for (let y = 0; y < hgt; y += step) {
        const k = y / hgt;
        const src = reflH - (y + step) * squash;
        if (src < 0) break;
        const off = Math.sin(y * 0.25 / s + t / 600) * (1 + k * 6) * s * (wt.ripple ?? 1);
        ctx.drawImage(buf, 0, src, W, step * squash, off, y0 + y, W, step);
      }
      ctx.drawImage(tint, 0, y0);
      if (wt.sparkle) {
        ctx.fillStyle = wt.sparkle;
        for (const p of sparkles) {
          const a = Math.max(0, Math.sin(t / 400 + p.ph)) ** 6;
          if (a < 0.05) continue;
          ctx.globalAlpha = a;
          ctx.fillRect(p.x, p.y, (4 + 8 * a) * s, Math.max(1, s));
        }
        ctx.globalAlpha = 1;
      }
    };
  }

  // 건물: city(빌딩 창문 깜빡임) · village(지붕 집 + 굴뚝 연기) · torii(신사 문) · lighthouse(도는 빛)
  function buildingsLayer(W, H, b, rng) {
    const s = W / 1920;
    const y0 = b.y * H;
    const windows = [];
    const chimneys = [];
    const img = layer(W, H, (g) => {
      g.fillStyle = b.color;
      if (b.type === 'city') {
        let x = 0;
        while (x < W) {
          const bw = (40 + rng() * 90) * s; const bh = (b.h || 0.3) * H * (0.3 + rng() * 0.7);
          g.fillRect(x, y0 - bh, bw - 2 * s, bh + H);
          for (let wy = y0 - bh + 8 * s; wy < y0 - 6 * s; wy += 14 * s) {
            for (let wx = x + 6 * s; wx < x + bw - 12 * s; wx += 12 * s) {
              if (rng() < (b.lit ?? 0.35)) windows.push({ x: wx, y: wy, ph: rng() * TAU, sp: rng() < 0.08 ? 1 : 0 });
            }
          }
          x += bw;
        }
      } else if (b.type === 'village') {
        for (const hx of b.xs) {
          const x = hx * W; const hw = (70 + rng() * 40) * s; const hh = hw * 0.65;
          g.fillStyle = b.color;
          g.fillRect(x, y0 - hh, hw, hh);
          g.beginPath();
          g.moveTo(x - hw * 0.12, y0 - hh);
          g.lineTo(x + hw / 2, y0 - hh - hw * 0.45);
          g.lineTo(x + hw * 1.12, y0 - hh);
          g.fill();
          if (b.snow) {
            g.fillStyle = 'rgba(240,245,255,0.95)';
            g.beginPath();
            g.moveTo(x - hw * 0.12, y0 - hh);
            g.lineTo(x + hw / 2, y0 - hh - hw * 0.45);
            g.lineTo(x + hw * 1.12, y0 - hh);
            g.lineTo(x + hw / 2, y0 - hh - hw * 0.35);
            g.fill();
            g.fillStyle = b.color;
          }
          g.fillRect(x + hw * 0.7, y0 - hh - hw * 0.4, hw * 0.1, hw * 0.25);
          chimneys.push({ x: x + hw * 0.75, y: y0 - hh - hw * 0.4 });
          windows.push({ x: x + hw * 0.2, y: y0 - hh * 0.65, w: hw * 0.2, h: hh * 0.3, ph: rng() * TAU, sp: 0 });
          windows.push({ x: x + hw * 0.6, y: y0 - hh * 0.65, w: hw * 0.2, h: hh * 0.3, ph: rng() * TAU, sp: 0 });
        }
      } else if (b.type === 'torii') {
        const x = b.x * W; const tw = b.w * W; const th = tw * 0.85;
        g.fillStyle = b.color;
        g.fillRect(x - tw * 0.38, y0 - th, tw * 0.07, th);
        g.fillRect(x + tw * 0.31, y0 - th, tw * 0.07, th);
        g.fillRect(x - tw * 0.45, y0 - th * 0.78, tw * 0.9, tw * 0.05);
        g.beginPath();
        g.moveTo(x - tw * 0.55, y0 - th * 0.98);
        g.quadraticCurveTo(x, y0 - th * 0.9, x + tw * 0.55, y0 - th * 0.98);
        g.lineTo(x + tw * 0.5, y0 - th * 0.9);
        g.quadraticCurveTo(x, y0 - th * 0.83, x - tw * 0.5, y0 - th * 0.9);
        g.fill();
      } else if (b.type === 'lighthouse') {
        const x = b.x * W; const lw = 30 * s; const lh = b.h * H;
        g.fillStyle = b.color;
        g.beginPath();
        g.moveTo(x - lw, y0);
        g.lineTo(x - lw * 0.6, y0 - lh);
        g.lineTo(x + lw * 0.6, y0 - lh);
        g.lineTo(x + lw, y0);
        g.fill();
        g.fillRect(x - lw * 0.8, y0 - lh - 22 * s, lw * 1.6, 22 * s);
        windows.push({ beacon: true, x, y: y0 - lh - 11 * s });
      }
    });
    const smoke = [];
    return (ctx, t, dt, wind) => {
      ctx.drawImage(img, 0, 0);
      for (const w of windows) {
        if (w.beacon) {
          // 등대: 회전하는 빛줄기
          const a = (t / 4000) * TAU;
          const len = W * 0.7;
          const dir = Math.cos(a);
          ctx.globalCompositeOperation = 'lighter';
          const gr = ctx.createLinearGradient(w.x, w.y, w.x + dir * len, w.y);
          gr.addColorStop(0, `rgba(255,240,190,${(0.35 * Math.abs(Math.sin(a)) + 0.1).toFixed(3)})`);
          gr.addColorStop(1, 'rgba(255,240,190,0)');
          ctx.fillStyle = gr;
          ctx.beginPath();
          ctx.moveTo(w.x, w.y);
          ctx.lineTo(w.x + dir * len, w.y - len * 0.08);
          ctx.lineTo(w.x + dir * len, w.y + len * 0.08);
          ctx.fill();
          glow(ctx, w.x, w.y, 40 * s, '255,240,190', 0.9);
          ctx.globalCompositeOperation = 'source-over';
          continue;
        }
        const a = w.sp ? 0.5 + 0.5 * Math.sin(t / 600 + w.ph) : 0.85 + 0.15 * Math.sin(t / 3000 + w.ph);
        ctx.globalAlpha = a;
        ctx.fillStyle = b.window || '#ffcf7a';
        ctx.fillRect(w.x, w.y, w.w || 5 * s, w.h || 7 * s);
      }
      ctx.globalAlpha = 1;
      if (chimneys.length) {
        for (const c of chimneys) if (Math.random() < 0.25) smoke.push({ x: c.x, y: c.y, life: 0, r: 6 * s });
        for (let i = smoke.length - 1; i >= 0; i--) {
          const p = smoke[i];
          p.life += dt;
          if (p.life > 5) { smoke.splice(i, 1); continue; }
          p.x += 10 * s * wind * dt * (0.5 + p.life);
          p.y -= 14 * s * dt;
          p.r += 4 * s * dt;
          dot(ctx, p.x, p.y, p.r * 2, '200,205,215', 0.18 * (1 - p.life / 5));
        }
      }
    };
  }

  // ───────── 입자 ─────────
  // 종류: rain snow petals leaves fireflies embers bubbles dust lanterns birds sparkles
  function particlesLayer(W, H, p, rng) {
    const s = W / 1920;
    const n = Math.round((p.count ?? 80) * clamp((W * H) / (1920 * 1080), 0.25, 1.5));
    const colors = p.colors || ['#ffffff'];
    const [ry0, ry1] = p.region || [0, 1];
    const spawn = (q, anywhere) => {
      q.x = rng() * W * 1.2 - W * 0.1;
      q.y = anywhere ? lerp(ry0, ry1, rng()) * H : (p.type === 'embers' || p.type === 'bubbles' || p.type === 'lanterns' ? ry1 * H + 10 : ry0 * H - 10);
      q.z = 0.5 + rng() * 0.8;
      q.ph = rng() * TAU;
      q.rot = rng() * TAU;
      q.c = colors[Math.floor(rng() * colors.length)];
      q.life = 0;
      return q;
    };
    const list = Array.from({ length: n }, () => spawn({}, true));
    const leafPath = (ctx, z) => {
      ctx.beginPath();
      ctx.moveTo(0, -z);
      ctx.quadraticCurveTo(z * 0.9, -z * 0.2, 0, z);
      ctx.quadraticCurveTo(-z * 0.9, -z * 0.2, 0, -z);
      ctx.fill();
    };
    return (ctx, t, dt, wind, gst) => {
      const wx = wind * gst;
      if (p.type === 'rain') {
        ctx.strokeStyle = p.color || 'rgba(190,210,240,0.45)';
        ctx.lineWidth = Math.max(1, 1.2 * s);
        ctx.beginPath();
      }
      for (const q of list) {
        q.life += dt;
        switch (p.type) {
          case 'rain': {
            const vx = wx * 260 * s; const vy = 1300 * s * q.z;
            q.x += vx * dt; q.y += vy * dt;
            if (q.y > ry1 * H) spawn(q, false);
            ctx.moveTo(q.x, q.y);
            ctx.lineTo(q.x - vx * 0.025, q.y - vy * 0.025);
            break;
          }
          case 'snow': {
            q.x += (wx * 50 + Math.sin(t / 1200 + q.ph) * 18) * s * q.z * dt;
            q.y += 45 * s * q.z * dt;
            if (q.y > ry1 * H || q.x > W + 20) spawn(q, false);
            dot(ctx, q.x, q.y, (2.5 + 2.5 * q.z) * s, '255,255,255', 0.75 * q.z);
            break;
          }
          case 'petals': case 'leaves': {
            q.x += (wx * 110 + Math.sin(t / 900 + q.ph) * 25) * s * q.z * dt;
            q.y += (p.type === 'leaves' ? 60 : 45) * s * q.z * dt;
            q.rot += (1 + wx) * dt;
            if (q.y > ry1 * H + 20 || q.x > W + 30) spawn(q, false);
            ctx.save();
            ctx.translate(q.x, q.y);
            ctx.rotate(q.rot);
            ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(t / 500 + q.ph)));
            ctx.globalAlpha = 0.85;
            ctx.fillStyle = q.c;
            leafPath(ctx, (p.type === 'leaves' ? 7 : 5.5) * s * q.z + 1);
            ctx.restore();
            break;
          }
          case 'fireflies': {
            q.x += Math.sin(t / 2000 + q.ph) * 14 * s * dt + wx * 6 * s * dt;
            q.y += Math.cos(t / 2600 + q.ph * 2) * 10 * s * dt;
            if (q.x > W + 10) q.x = -10;
            const a = Math.max(0, Math.sin(t / 900 + q.ph * 3));
            dot(ctx, q.x, q.y, 10 * s * q.z + 2, rgb(q.c), a * 0.9);
            break;
          }
          case 'embers': {
            q.x += (wx * 30 + Math.sin(t / 700 + q.ph) * 20) * s * dt;
            q.y -= 70 * s * q.z * dt;
            if (q.y < ry0 * H || q.life > 6) spawn(q, false);
            dot(ctx, q.x, q.y, 4 * s * q.z + 1, rgb(q.c), clamp(1 - q.life / 6, 0, 1) * 0.9);
            break;
          }
          case 'bubbles': {
            q.x += Math.sin(t / 800 + q.ph) * 12 * s * dt;
            q.y -= 60 * s * q.z * dt;
            if (q.y < ry0 * H) spawn(q, false);
            ctx.strokeStyle = 'rgba(200,235,255,0.45)';
            ctx.lineWidth = Math.max(1, s);
            ctx.beginPath();
            ctx.arc(q.x, q.y, 5 * s * q.z + 1, 0, TAU);
            ctx.stroke();
            break;
          }
          case 'dust': {
            q.x += (wx * 20 + Math.sin(t / 3000 + q.ph) * 8) * s * dt;
            q.y += Math.cos(t / 2500 + q.ph) * 6 * s * dt;
            if (q.x > W + 10) q.x = -10;
            dot(ctx, q.x, q.y, 3 * s * q.z + 1, rgb(q.c), 0.5 * (0.5 + 0.5 * Math.sin(t / 700 + q.ph)));
            break;
          }
          case 'lanterns': {
            q.x += (wx * 10 + Math.sin(t / 2000 + q.ph) * 8) * s * dt;
            q.y -= 22 * s * q.z * dt;
            if (q.y < ry0 * H - 40) spawn(q, false);
            const z = 9 * s * q.z + 2;
            const fl = 0.85 + 0.15 * Math.sin(t / 200 + q.ph);
            dot(ctx, q.x, q.y, z * 4, '255,170,80', 0.35 * fl);
            ctx.fillStyle = q.c;
            ctx.fillRect(q.x - z * 0.6, q.y - z, z * 1.2, z * 1.6);
            break;
          }
          case 'birds': {
            q.x += (40 + q.z * 30) * s * dt;
            q.y += Math.sin(t / 1500 + q.ph) * 6 * s * dt;
            if (q.x > W + 30) { q.x = -30; q.y = lerp(ry0, ry1, rng()) * H; }
            const f = Math.sin(t / 120 + q.ph) * 5 * s * q.z;
            ctx.strokeStyle = p.color || 'rgba(20,20,30,0.8)';
            ctx.lineWidth = Math.max(1, 1.6 * s);
            ctx.beginPath();
            ctx.moveTo(q.x - 9 * s * q.z, q.y - f);
            ctx.lineTo(q.x, q.y);
            ctx.lineTo(q.x + 9 * s * q.z, q.y - f);
            ctx.stroke();
            break;
          }
          default: break;
        }
      }
      if (p.type === 'rain') ctx.stroke();
      ctx.globalAlpha = 1;
    };
  }

  // ───────── 효과 ─────────
  function fogLayer(W, H, f, rng) {
    const s = W / 1920;
    const puff = layer(600 * s + 10, 180 * s + 6, (g, w, h) => {
      for (let i = 0; i < 10; i++) glow(g, w * (0.2 + rng() * 0.6), h * 0.5, h * 0.5, rgb(f.color || '#dfe6f0'), 0.35);
    });
    const items = Array.from({ length: f.count || 8 }, () => ({ x: rng() * W, y: lerp(f.y[0], f.y[1], rng()) * H, sp: 0.5 + rng(), sc: 0.8 + rng() * 1.2 }));
    return (ctx, t, dt, wind) => {
      ctx.globalAlpha = f.alpha ?? 0.5;
      for (const it of items) {
        it.x += 8 * s * it.sp * wind * dt;
        const w = puff.width * it.sc;
        if (it.x > W + w / 2) it.x = -w / 2;
        ctx.drawImage(puff, it.x - w / 2, it.y - puff.height * it.sc / 2, w, puff.height * it.sc);
      }
      ctx.globalAlpha = 1;
    };
  }

  // 빛 내림: 위에서 비스듬히 내려오는 빛줄기가 천천히 일렁임
  function raysLayer(W, H, r) {
    return (ctx, t) => {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < (r.count || 6); i++) {
        const x = (r.x + (i - (r.count || 6) / 2) * (r.gap ?? 0.06)) * W;
        const a = (r.alpha ?? 0.08) * (0.5 + 0.5 * Math.sin(t / 2200 + i * 1.7));
        const gr = ctx.createLinearGradient(x, 0, x + W * (r.tilt ?? 0.15), H * (r.len ?? 0.9));
        gr.addColorStop(0, `rgba(${rgb(r.color || '#fff4d6')},${a.toFixed(3)})`);
        gr.addColorStop(1, `rgba(${rgb(r.color || '#fff4d6')},0)`);
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.moveTo(x - W * 0.012, 0);
        ctx.lineTo(x + W * 0.012, 0);
        ctx.lineTo(x + W * (r.tilt ?? 0.15) + W * 0.05, H * (r.len ?? 0.9));
        ctx.lineTo(x + W * (r.tilt ?? 0.15) - W * 0.03, H * (r.len ?? 0.9));
        ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
    };
  }

  // 번개: 가끔 갈라지는 번개 + 하늘 섬광
  function lightningLayer(W, H, l) {
    let next = 3000; let bolt = null; let born = 0;
    return (ctx, t) => {
      if (t > next) {
        next = t + rand(4000, 11000);
        born = t;
        const pts = [[rand(0.2, 0.8) * W, 0]];
        while (pts[pts.length - 1][1] < (l.ground ?? 0.7) * H) {
          const [x, y] = pts[pts.length - 1];
          pts.push([x + rand(-40, 40) * (W / 1920), y + rand(20, 50) * (W / 1920)]);
        }
        bolt = pts;
      }
      const age = (t - born) / 1000;
      if (bolt && age < 0.6) {
        const a = Math.max(0, 1 - age / 0.6) * (age < 0.1 || (age > 0.18 && age < 0.26) ? 1 : 0.4);
        ctx.fillStyle = `rgba(200,210,255,${(a * 0.35).toFixed(3)})`;
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = `rgba(240,245,255,${a.toFixed(3)})`;
        ctx.lineWidth = Math.max(1, 3 * (W / 1920));
        ctx.beginPath();
        bolt.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.stroke();
      }
    };
  }

  // 무지개
  function rainbowLayer(W, H, r) {
    const cols = ['255,80,80', '255,170,60', '255,240,90', '90,220,110', '80,160,255', '150,100,240'];
    return (ctx, t) => {
      ctx.globalCompositeOperation = 'lighter';
      const a = (r.alpha ?? 0.18) * (0.8 + 0.2 * Math.sin(t / 3000));
      cols.forEach((c, i) => {
        ctx.strokeStyle = `rgba(${c},${a.toFixed(3)})`;
        ctx.lineWidth = r.w * W;
        ctx.beginPath();
        ctx.arc(r.x * W, r.y * H, (r.r - i * r.w) * W, Math.PI, TAU);
        ctx.stroke();
      });
      ctx.globalCompositeOperation = 'source-over';
    };
  }

  // 폭포: 세로 물줄기가 아래로 흐르고 아래에 물보라
  function waterfallLayer(W, H, f, rng) {
    const s = W / 1920;
    const x0 = f.x * W; const w = f.w * W; const y0 = f.y0 * H; const y1 = f.y1 * H;
    const streaks = Array.from({ length: Math.round(w / (3 * s)) }, () => ({ x: x0 + rng() * w, ph: rng(), len: 0.1 + rng() * 0.3 }));
    return (ctx, t) => {
      ctx.fillStyle = f.color || 'rgba(200,225,240,0.55)';
      ctx.fillRect(x0, y0, w, y1 - y0);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = Math.max(1, 1.5 * s);
      ctx.beginPath();
      for (const st of streaks) {
        const u = ((t / 1400) + st.ph) % 1;
        const y = y0 + u * (y1 - y0);
        ctx.moveTo(st.x, y);
        ctx.lineTo(st.x, Math.min(y1, y + st.len * (y1 - y0)));
      }
      ctx.stroke();
      for (let i = 0; i < 6; i++) dot(ctx, x0 + w * (i / 5), y1, w * 0.4 + 20 * s, '230,240,250', 0.18 + 0.06 * Math.sin(t / 500 + i));
    };
  }

  // 지나가는 것: 기차(창문 불빛) · 배(물결에 까딱) · 열기구(떠오름)
  function moversLayer(W, H, m, rng) {
    const s = W / 1920;
    if (m.type === 'train') {
      const cars = 7; const cw = 110 * s; const ch = 26 * s; const y = m.y * H;
      return (ctx, t) => {
        const x = ((t / (m.period || 22000)) % 1) * (W + cars * cw * 1.6) - cars * cw * 1.2;
        for (let i = 0; i < cars; i++) {
          const cx = x + i * cw * 1.05;
          ctx.fillStyle = m.color || '#141820';
          ctx.fillRect(cx, y - ch, cw, ch);
          ctx.fillStyle = m.window || '#ffd88a';
          for (let k = 0; k < 6; k++) ctx.fillRect(cx + 8 * s + k * 16 * s, y - ch + 6 * s, 9 * s, 8 * s);
        }
      };
    }
    if (m.type === 'boats') {
      const boats = (m.xs || [0.3, 0.7]).map((x) => ({ x: x * W, ph: rng() * TAU, sc: 0.7 + rng() * 0.6 }));
      return (ctx, t, dt, wind) => {
        for (const b of boats) {
          b.x += 6 * s * wind * dt;
          if (b.x > W + 60) b.x = -60;
          const y = m.y * H + Math.sin(t / 900 + b.ph) * 3 * s;
          const z = 50 * s * b.sc;
          ctx.save();
          ctx.translate(b.x, y);
          ctx.rotate(Math.sin(t / 1100 + b.ph) * 0.05);
          ctx.fillStyle = m.color || '#1b1b22';
          ctx.beginPath();
          ctx.moveTo(-z, 0); ctx.lineTo(z, 0); ctx.lineTo(z * 0.7, z * 0.25); ctx.lineTo(-z * 0.7, z * 0.25);
          ctx.fill();
          ctx.fillRect(-z * 0.03, -z * 1.1, z * 0.05, z * 1.1);
          ctx.beginPath();
          ctx.moveTo(0, -z * 1.05); ctx.lineTo(z * 0.65, -z * 0.1); ctx.lineTo(0, -z * 0.1);
          ctx.fillStyle = m.sail || '#e8e2d6';
          ctx.fill();
          if (m.light) dot(ctx, 0, -z * 0.2, 14 * s, '255,200,120', 0.6);
          ctx.restore();
        }
      };
    }
    if (m.type === 'balloons') {
      const cols = m.colors || ['#e85d5d', '#f2b84b', '#5da9e8', '#7bd389'];
      const items = Array.from({ length: m.count || 6 }, () => ({ x: rng() * W, y: rng() * H, z: 0.5 + rng() * 0.8, c: cols[Math.floor(rng() * cols.length)], ph: rng() * TAU }));
      return (ctx, t, dt, wind) => {
        for (const b of items) {
          b.y -= 10 * s * b.z * dt;
          b.x += 8 * s * wind * b.z * dt;
          if (b.y < -80 * s) { b.y = H + 60 * s; b.x = rng() * W; }
          const r = 26 * s * b.z;
          const x = b.x + Math.sin(t / 2000 + b.ph) * 6 * s;
          ctx.fillStyle = b.c;
          ctx.beginPath();
          ctx.arc(x, b.y, r, Math.PI * 0.9, Math.PI * 2.1);
          ctx.lineTo(x + r * 0.35, b.y + r * 1.2);
          ctx.lineTo(x - r * 0.35, b.y + r * 1.2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          ctx.fillRect(x - r * 0.15, b.y - r, r * 0.3, r * 2.1);
          ctx.fillStyle = '#4a3220';
          ctx.fillRect(x - r * 0.22, b.y + r * 1.35, r * 0.44, r * 0.32);
        }
      };
    }
    return () => {};
  }

  // ───────── 조립 ─────────
  // spec.layers 순서대로 그림. 각 항목 { kind, ...설정 }
  function compose(spec) {
    return (ctx, W, H) => {
      const rng = seeded(spec.seed || 1);
      const wind = spec.wind ?? 1;
      const parts = spec.layers.map((L) => {
        switch (L.kind) {
          case 'sky': { const img = skyLayer(W, H, L); return (c) => c.drawImage(img, 0, 0); }
          case 'stars': return starsLayer(W, H, L.density || 3000, L.maxY ?? 0.7, rng);
          case 'orb': return orbLayer(W, H, L, rng);
          case 'aurora': return auroraLayer(W, H, L);
          case 'clouds': return cloudsLayer(W, H, L, rng);
          case 'ridge': { const img = ridgeLayer(W, H, L, rng); return (c) => c.drawImage(img, 0, 0); }
          case 'trees': return treesLayer(W, H, L, rng);
          case 'grass': return grassLayer(W, H, L, rng);
          case 'water': return waterLayer(W, H, L, rng);
          case 'buildings': return buildingsLayer(W, H, L, rng);
          case 'particles': return particlesLayer(W, H, L, rng);
          case 'fog': return fogLayer(W, H, L, rng);
          case 'rays': return raysLayer(W, H, L);
          case 'lightning': return lightningLayer(W, H, L);
          case 'rainbow': return rainbowLayer(W, H, L);
          case 'waterfall': return waterfallLayer(W, H, L, rng);
          case 'movers': return moversLayer(W, H, L, rng);
          case 'fill': return (c) => { c.fillStyle = L.color; c.fillRect(0, L.y * H, W, H - L.y * H); };
          case 'glow': return (c, t) => {
            c.globalCompositeOperation = 'lighter';
            glow(c, L.x * W, L.y * H, L.r * W, rgb(L.color), (L.alpha ?? 0.4) * (1 + (L.pulse ?? 0) * Math.sin(t / 1500)));
            c.globalCompositeOperation = 'source-over';
          };
          default: return () => {};
        }
      });
      let last = null;
      return (t) => {
        const dt = last === null ? 0 : Math.min(0.1, (t - last) / 1000);
        last = t;
        const gst = gust(t);
        for (const p of parts) p(ctx, t, dt, wind, gst);
      };
    };
  }

  window.CosmicNature = { compose };
})();
