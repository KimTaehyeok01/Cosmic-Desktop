// 사진·영상·장면 위에 겹치는 움직임 효과 7종과, 이미지 색감을 보고 어울리는 효과를 고르는 자동 선택
(() => {
  const TAU = Math.PI * 2;
  const rand = (a, b) => a + Math.random() * (b - a);
  const areaFactor = (W, H) => Math.max(0.35, (W * H) / (1920 * 1080));

  function meteors(W, H) {
    const s = W / 1920;
    const list = [];
    let next = 0;
    return (ctx, t) => {
      if (t > next) {
        next = t + rand(3000, 7000);
        list.push({ x: rand(W * 0.3, W * 1.1), y: rand(-H * 0.1, H * 0.3), vx: -rand(6, 10) * s, vy: rand(3, 5) * s, life: 1 });
      }
      for (let i = list.length - 1; i >= 0; i--) {
        const m = list[i];
        m.x += m.vx;
        m.y += m.vy;
        m.life -= 0.015;
        if (m.life <= 0) { list.splice(i, 1); continue; }
        const tx = m.x - m.vx * 12;
        const ty = m.y - m.vy * 12;
        const gr = ctx.createLinearGradient(m.x, m.y, tx, ty);
        gr.addColorStop(0, `rgba(250,240,255,${m.life.toFixed(2)})`);
        gr.addColorStop(1, 'rgba(250,240,255,0)');
        ctx.strokeStyle = gr;
        ctx.lineWidth = Math.max(1, 2 * s);
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(tx, ty);
        ctx.stroke();
      }
    };
  }

  function stars(W, H) {
    const s = W / 1920;
    const pts = Array.from({ length: Math.floor((W * H) / 11000) }, () => ({
      x: rand(0, W), y: rand(0, H), r: Math.max(1, rand(1, 2.8) * s),
      a: Math.random(), v: rand(0.01, 0.03) * (Math.random() < 0.5 ? -1 : 1),
    }));
    const shower = meteors(W, H);
    return (ctx, t) => {
      for (const p of pts) {
        p.a += p.v;
        if (p.a > 1 || p.a < 0) { p.v = -p.v; p.a = Math.min(1, Math.max(0, p.a)); }
        ctx.fillStyle = `rgba(255,250,255,${(p.a * 0.9).toFixed(2)})`;
        ctx.fillRect(p.x, p.y, p.r, p.r);
        if (p.r > 2 * s && p.a > 0.75) {
          ctx.fillRect(p.x - p.r * 2, p.y + p.r / 2 - 0.5, p.r * 5, 1);
          ctx.fillRect(p.x + p.r / 2 - 0.5, p.y - p.r * 2, 1, p.r * 5);
        }
      }
      shower(ctx, t);
    };
  }

  function sakura(W, H) {
    const s = W / 1920;
    const size = Math.max(0.3, s);
    const spawn = (anywhere) => ({
      x: rand(-0.1 * W, W), y: anywhere ? rand(-H, H) : rand(-0.15 * H, -10),
      size: rand(6, 12) * size, vx: rand(0.4, 1.3) * s * 1.4, vy: rand(0.7, 1.6) * s * 1.4,
      rot: rand(0, TAU), vr: rand(-0.04, 0.04), ph: rand(0, TAU),
      c: `255,${Math.round(rand(170, 205))},${Math.round(rand(205, 232))}`,
    });
    const petals = Array.from({ length: Math.round(60 * areaFactor(W, H)) }, () => spawn(true));
    return (ctx, t) => {
      for (let i = 0; i < petals.length; i++) {
        const p = petals[i];
        p.x += p.vx + Math.sin(t / 900 + p.ph) * 0.6 * s;
        p.y += p.vy;
        p.rot += p.vr;
        if (p.y > H + 20 || p.x > W + 40) { petals[i] = spawn(false); continue; }
        const z = p.size;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        // 꽃잎이 뒤집히며 떨어지는 느낌
        ctx.scale(1, 0.45 + 0.55 * Math.abs(Math.cos(t / 700 + p.ph)));
        ctx.fillStyle = `rgba(${p.c},0.88)`;
        ctx.beginPath();
        ctx.moveTo(0, -z);
        ctx.bezierCurveTo(z * 0.8, -z * 0.6, z * 0.6, z * 0.6, 0, z);
        ctx.bezierCurveTo(-z * 0.6, z * 0.6, -z * 0.8, -z * 0.6, 0, -z);
        ctx.fill();
        ctx.restore();
      }
    };
  }

  function snow(W, H) {
    const s = Math.max(0.3, W / 1920);
    const spawn = (anywhere) => {
      const r = rand(1, 3.6) * s;
      return { x: rand(0, W), y: anywhere ? rand(0, H) : -10, r, vy: r * 0.45 + 0.3 * s, ph: rand(0, TAU), a: rand(0.5, 0.95) };
    };
    const flakes = Array.from({ length: Math.round(220 * areaFactor(W, H)) }, () => spawn(true));
    return (ctx, t) => {
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy;
        f.x += Math.sin(t / 1400 + f.ph) * 0.5 * s;
        if (f.y > H + 10) { flakes[i] = spawn(false); continue; }
        ctx.fillStyle = `rgba(255,255,255,${f.a})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, TAU);
        ctx.fill();
      }
    };
  }

  function glowDot(ctx, x, y, r, rgb, a) {
    const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb},${a.toFixed(2)})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = gr;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  function fireflies(W, H) {
    const s = Math.max(0.3, W / 1920);
    const flies = Array.from({ length: Math.round(45 * areaFactor(W, H)) }, () => ({
      x: rand(0, W), y: rand(H * 0.25, H), ang: rand(0, TAU), sp: rand(0.3, 0.8) * s, ph: rand(0, TAU),
    }));
    return (ctx, t) => {
      ctx.globalCompositeOperation = 'lighter';
      for (const f of flies) {
        f.ang += rand(-0.12, 0.12);
        f.x = (f.x + Math.cos(f.ang) * f.sp + W) % W;
        f.y = Math.min(H, Math.max(H * 0.15, f.y + Math.sin(f.ang) * f.sp));
        const a = 0.35 + 0.65 * Math.max(0, Math.sin(t / 650 + f.ph));
        glowDot(ctx, f.x, f.y, 14 * s, '215,255,140', a * 0.6);
        glowDot(ctx, f.x, f.y, 3 * s, '250,255,215', a);
      }
      ctx.globalCompositeOperation = 'source-over';
    };
  }

  function embers(W, H) {
    const s = Math.max(0.3, W / 1920);
    const spawn = (anywhere) => ({
      x: rand(0, W), y: anywhere ? rand(0, H) : H + 10, vy: rand(0.8, 2.2) * s * 1.3,
      ph: rand(0, TAU), r: rand(1.5, 3.5) * s, hot: Math.random() < 0.3,
    });
    const sparks = Array.from({ length: Math.round(90 * areaFactor(W, H)) }, () => spawn(true));
    return (ctx, t) => {
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < sparks.length; i++) {
        const e = sparks[i];
        e.y -= e.vy;
        e.x += Math.sin(t / 500 + e.ph) * 0.8 * s;
        if (e.y < -10) { sparks[i] = spawn(false); continue; }
        const life = Math.min(1, e.y / H + 0.15);
        const flick = 0.6 + 0.4 * Math.sin(t / 90 + e.ph * 7);
        const rgb = e.hot ? '255,220,140' : '255,120,50';
        glowDot(ctx, e.x, e.y, e.r * 4, rgb, life * flick * 0.5);
        ctx.fillStyle = `rgba(255,235,190,${(life * flick).toFixed(2)})`;
        ctx.fillRect(e.x, e.y, e.r, e.r);
      }
      ctx.globalCompositeOperation = 'source-over';
    };
  }

  function rain(W, H) {
    const s = Math.max(0.3, W / 1920);
    const spawn = (anywhere) => ({
      x: rand(-0.1 * W, W * 1.1), y: anywhere ? rand(0, H) : rand(-H * 0.2, -20),
      len: rand(18, 34) * s, vy: rand(18, 26) * s, a: rand(0.15, 0.4),
    });
    const drops = Array.from({ length: Math.round(230 * areaFactor(W, H)) }, () => spawn(true));
    return (ctx) => {
      ctx.lineWidth = Math.max(1, 1.2 * s);
      for (let i = 0; i < drops.length; i++) {
        const d = drops[i];
        d.y += d.vy;
        d.x -= d.vy * 0.15;
        if (d.y > H + 20) { drops[i] = spawn(false); continue; }
        ctx.strokeStyle = `rgba(190,210,255,${d.a})`;
        ctx.beginPath();
        ctx.moveTo(d.x, d.y);
        ctx.lineTo(d.x + d.len * 0.15, d.y - d.len);
        ctx.stroke();
      }
    };
  }

  function bokeh(W, H) {
    const s = Math.max(0.3, W / 1920);
    const palette = ['255,190,120', '255,140,200', '140,200,255', '200,160,255'];
    const orbs = Array.from({ length: 26 }, () => ({
      x: rand(0, W), y: rand(0, H), r: rand(30, 110) * s, vx: rand(-0.25, 0.25) * s, vy: rand(-0.2, 0.1) * s,
      ph: rand(0, TAU), rgb: palette[Math.floor(Math.random() * palette.length)],
    }));
    return (ctx, t) => {
      ctx.globalCompositeOperation = 'lighter';
      for (const o of orbs) {
        o.x = (o.x + o.vx + W) % W;
        o.y = (o.y + o.vy + H) % H;
        glowDot(ctx, o.x, o.y, o.r, o.rgb, 0.08 + 0.1 * (0.5 + 0.5 * Math.sin(t / 2200 + o.ph)));
      }
      ctx.globalCompositeOperation = 'source-over';
    };
  }

  const CREATORS = { stars, sakura, snow, fireflies, embers, rain, bokeh };

  // 축소한 이미지의 픽셀 색상(채도·밝기 가중)으로 주된 색 계열을 판단해 효과를 고름
  function autoPick(source) {
    const c = document.createElement('canvas');
    c.width = 48;
    c.height = 27;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.drawImage(source, 0, 0, c.width, c.height);
    const data = g.getImageData(0, 0, c.width, c.height).data;

    const buckets = { pink: 0, warm: 0, green: 0, blue: 0, purple: 0 };
    let light = 0;
    let satSum = 0;
    const n = data.length / 4;
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i] / 255;
      const gg = data[i + 1] / 255;
      const b = data[i + 2] / 255;
      const max = Math.max(r, gg, b);
      const min = Math.min(r, gg, b);
      const sat = max === 0 ? 0 : (max - min) / max;
      light += (max + min) / 2;
      satSum += sat;
      if (max === min) continue;
      let h;
      if (max === r) h = ((gg - b) / (max - min) + 6) % 6;
      else if (max === gg) h = (b - r) / (max - min) + 2;
      else h = (r - gg) / (max - min) + 4;
      h *= 60;
      const w = sat * max;
      if (h >= 290 && h < 345) buckets.pink += w;
      else if (h >= 345 || h < 45) buckets.warm += w;
      else if (h >= 70 && h < 170) buckets.green += w;
      else if (h >= 170 && h < 255) buckets.blue += w;
      else if (h >= 255 && h < 290) buckets.purple += w;
    }
    const brightness = light / n;
    if (satSum / n < 0.12) return brightness > 0.6 ? 'snow' : brightness < 0.3 ? 'stars' : 'bokeh';
    if (brightness < 0.2) return buckets.warm > buckets.blue ? 'embers' : 'stars';
    const top = Object.entries(buckets).sort((a, b) => b[1] - a[1])[0][0];
    return {
      pink: 'sakura',
      warm: 'embers',
      green: 'fireflies',
      blue: brightness > 0.55 ? 'snow' : 'rain',
      purple: 'stars',
    }[top];
  }

  window.CosmicEffects = {
    list: [
      { id: 'auto', name: '자동 (그림 색감에 맞춤)' },
      { id: 'stars', name: '별빛' },
      { id: 'sakura', name: '벚꽃' },
      { id: 'snow', name: '눈' },
      { id: 'fireflies', name: '반딧불' },
      { id: 'embers', name: '불씨' },
      { id: 'rain', name: '비' },
      { id: 'bokeh', name: '빛망울' },
      { id: 'none', name: '없음' },
    ],
    create: (id, W, H) => (CREATORS[id] ? CREATORS[id](W, H) : null),
    meteors,
    autoPick,
  };
})();
