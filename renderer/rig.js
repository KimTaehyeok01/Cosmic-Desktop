// 리그 재생 (Wallpaper Engine 의 층 분리 + 퍼펫 워프 방식) — 배경판은 고정, 손은 관절에서 단단히 회전, 머리카락 층만 바람에 물결
(() => {
  const TAU = Math.PI * 2;

  const loadImage = (src) => new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });

  // 사람 손짓처럼 끝에서 잠깐 머무르는 흔들림 (순수 사인보다 덜 기계적)
  const swingCurve = (p) => 0.85 * Math.sin(p) + 0.15 * Math.sin(2 * p + 0.6);

  // 클립을 꼭짓점 방향으로 1px 넓혀 틈을 메움. 머리카락 층은 안쪽이 불투명이라 겹쳐 그려도 티 나지 않음
  // ('copy' 합성은 안티앨리어싱 가장자리를 반투명으로 덮어써 격자선이 생겨서 쓰지 않음)
  function drawTri(g, img, x0, y0, x1, y1, x2, y2, u0, v0, u1, v1, u2, v2) {
    const det = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
    if (!det) return;
    const cx = (x0 + x1 + x2) / 3;
    const cy = (y0 + y1 + y2) / 3;
    const grow = (x, y) => {
      const l = Math.hypot(x - cx, y - cy) || 1;
      return [x + (x - cx) / l, y + (y - cy) / l];
    };
    const a = ((x1 - x0) * (v2 - v0) - (x2 - x0) * (v1 - v0)) / det;
    const b = ((u1 - u0) * (x2 - x0) - (u2 - u0) * (x1 - x0)) / det;
    const c = ((y1 - y0) * (v2 - v0) - (y2 - y0) * (v1 - v0)) / det;
    const d = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / det;
    g.save();
    g.beginPath();
    g.moveTo(...grow(x0, y0));
    g.lineTo(...grow(x1, y1));
    g.lineTo(...grow(x2, y2));
    g.closePath();
    g.clip();
    g.transform(a, c, b, d, x0 - a * u0 - b * v0, y0 - c * u0 - d * v0);
    g.drawImage(img, 0, 0);
    g.restore();
  }

  // 머리카락 층: 뿌리에서 멀수록 크게, 물결이 뿌리→끝으로 전해지며 바람 방향으로 날림
  function hairLayer(layer, img, wind, scale) {
    const margin = Math.ceil(wind.amp * (layer.amp ?? 1) * layer.imgW * 1.6) + 4;
    const off = document.createElement('canvas');
    off.width = layer.w + margin * 2;
    off.height = layer.h + margin * 2;
    const og = off.getContext('2d');
    // 큰 층(꼬리 등)은 칸을 키움 — 휘는 모양은 같고 매 프레임 그리는 삼각형 수만 줄어듦
    const cell = Math.max(8, Math.round(layer.imgW / 110), Math.round(Math.sqrt(layer.w * layer.h) / 20));
    const cols = Math.ceil(layer.w / cell) + 1;
    const rows = Math.ceil(layer.h / cell) + 1;
    const rootX = layer.root[0] - layer.x;
    const rootY = layer.root[1] - layer.y;
    const reachMax = Math.max(...[[0, 0], [layer.w, 0], [0, layer.h], [layer.w, layer.h]]
      .map(([x, y]) => Math.hypot(x - rootX, y - rootY))) || 1;

    // 투명한 칸은 건너뜀
    const probe = document.createElement('canvas');
    probe.width = layer.w;
    probe.height = layer.h;
    const pg = probe.getContext('2d', { willReadFrequently: true });
    pg.drawImage(img, 0, 0);
    const alpha = pg.getImageData(0, 0, layer.w, layer.h).data;
    // 옷·몸 뒤로 가려지는 경계점 근처는 움직임을 0 으로 (부드럽게 풀려 falloff 밖에서는 그대로)
    const pins = (layer.pins || []).map(([x, y]) => [x - layer.x, y - layer.y]);
    const falloff = layer.imgW * 0.035;
    const pinWeight = (u, v) => {
      let d = Infinity;
      for (const [x, y] of pins) d = Math.min(d, Math.hypot(u - x, v - y));
      const s = Math.min(1, d / falloff);
      return s * s * (3 - 2 * s);
    };
    const verts = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const u = Math.min(layer.w, c * cell);
        const v = Math.min(layer.h, r * cell);
        const reach = Math.min(1, Math.hypot(u - rootX, v - rootY) / reachMax);
        verts.push({ u, v, reach, w: reach ** 1.4 * pinWeight(u, v) });
      }
    }
    const cells = [];
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        let hit = false;
        for (let y = r * cell; y < Math.min(layer.h, (r + 1) * cell) && !hit; y += 3) {
          for (let x = c * cell; x < Math.min(layer.w, (c + 1) * cell) && !hit; x += 3) {
            if (alpha[(y * layer.w + x) * 4 + 3] > 4) hit = true;
          }
        }
        if (hit) cells.push(r * cols + c);
      }
    }

    // 부위마다 날리는 방향이 다를 수 있음 (예: 머리카락은 오른쪽, 스카프는 왼쪽)
    const dir = layer.dir || wind.dir;
    const wl = Math.hypot(...dir) || 1;
    const dx = dir[0] / wl;
    const dy = dir[1] / wl;
    const amp = wind.amp * (layer.amp ?? 1) * layer.imgW;
    const pos = new Float32Array(verts.length * 2);

    return (ctx, t, gust) => {
      for (let i = 0; i < verts.length; i++) {
        const v = verts[i];
        const wave = Math.sin((t / wind.period) * TAU - v.reach * 4.5);
        const flutter = Math.sin((t / (wind.period * 0.47)) * TAU - v.reach * 8 + v.u * 0.012);
        const push = amp * v.w * gust * (0.55 + 0.45 * wave);
        const side = amp * 0.4 * v.w * flutter;
        pos[i * 2] = margin + v.u + dx * push - dy * side;
        pos[i * 2 + 1] = margin + v.v + dy * push + dx * side;
      }
      og.clearRect(0, 0, off.width, off.height);
      for (const k of cells) {
        const a = verts[k]; const b = verts[k + 1]; const c = verts[k + cols]; const d = verts[k + cols + 1];
        const i0 = k * 2; const i1 = (k + 1) * 2; const i2 = (k + cols) * 2; const i3 = (k + cols + 1) * 2;
        drawTri(og, img, pos[i0], pos[i0 + 1], pos[i1], pos[i1 + 1], pos[i2], pos[i2 + 1], a.u, a.v, b.u, b.v, c.u, c.v);
        drawTri(og, img, pos[i1], pos[i1 + 1], pos[i3], pos[i3 + 1], pos[i2], pos[i2 + 1], b.u, b.v, d.u, d.v, c.u, c.v);
      }
      ctx.drawImage(off, (layer.x - margin) * scale, (layer.y - margin) * scale, off.width * scale, off.height * scale);
    };
  }

  // ── 장면 요소: 배경판 위에서 직접 움직이는 것들 (오려내지 않음) ──

  // 점 (x, y) 가 다각형 안이면 가장 가까운 변까지 거리, 밖이면 0
  function insideDepth(poly, x, y) {
    let inside = false;
    let d = Infinity;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      const ex = xj - xi; const ey = yj - yi;
      const k = Math.max(0, Math.min(1, ((x - xi) * ex + (y - yi) * ey) / (ex * ex + ey * ey || 1)));
      d = Math.min(d, Math.hypot(x - xi - k * ex, y - yi - k * ey));
    }
    return inside ? d : 0;
  }

  // 배경판의 다각형 영역을 격자로 나눠 꼭짓점마다 offset(u, v, w, t) 만큼 밀어 그림.
  // 경계로 갈수록 w 가 0 이 되어 바깥 배경판과 이음매 없이 붙음 (나뭇가지 흔들림, 물결)
  // cellFrac: 격자 칸 크기(그림 너비 비율). 느리게 크게 휘는 나뭇가지는 크게, 잔물결은 작게
  function plateWarp(plate, imgW, imgH, region, cellFrac, offset) {
    const poly = region.poly.map(([u, v]) => [u * imgW, v * imgH]);
    const feather = (region.feather ?? 0.03) * imgW;
    const xs = poly.map((p) => p[0]); const ys = poly.map((p) => p[1]);
    const x0 = Math.max(0, Math.floor(Math.min(...xs))); const y0 = Math.max(0, Math.floor(Math.min(...ys)));
    const x1 = Math.min(imgW, Math.ceil(Math.max(...xs))); const y1 = Math.min(imgH, Math.ceil(Math.max(...ys)));
    const src = document.createElement('canvas');
    src.width = x1 - x0;
    src.height = y1 - y0;
    src.getContext('2d').drawImage(plate, -x0, -y0);
    const cell = Math.max(8, Math.round(imgW * cellFrac));
    const cols = Math.ceil(src.width / cell) + 1;
    const rows = Math.ceil(src.height / cell) + 1;
    const verts = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const u = Math.min(src.width, c * cell);
        const v = Math.min(src.height, r * cell);
        const s = Math.min(1, insideDepth(poly, x0 + u, y0 + v) / feather);
        verts.push({ u, v, x: x0 + u, y: y0 + v, w: s * s * (3 - 2 * s) });
      }
    }
    // 네 꼭짓점 중 하나라도 움직이는 칸만 다시 그림
    const cells = [];
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const k = r * cols + c;
        if (verts[k].w || verts[k + 1].w || verts[k + cols].w || verts[k + cols + 1].w) cells.push(k);
      }
    }
    const pos = new Float32Array(verts.length * 2);
    return (ctx, t, gust) => {
      for (let i = 0; i < verts.length; i++) {
        const p = verts[i];
        if (!p.w) { pos[i * 2] = p.u; pos[i * 2 + 1] = p.v; continue; }
        const [dx, dy] = offset(p, t, gust);
        pos[i * 2] = p.u + dx * p.w;
        pos[i * 2 + 1] = p.v + dy * p.w;
      }
      ctx.save();
      ctx.translate(x0, y0);
      for (const k of cells) {
        const a = verts[k]; const b = verts[k + 1]; const c = verts[k + cols]; const d = verts[k + cols + 1];
        const i0 = k * 2; const i1 = (k + 1) * 2; const i2 = (k + cols) * 2; const i3 = (k + cols + 1) * 2;
        drawTri(ctx, src, pos[i0], pos[i0 + 1], pos[i1], pos[i1 + 1], pos[i2], pos[i2 + 1], a.u, a.v, b.u, b.v, c.u, c.v);
        drawTri(ctx, src, pos[i1], pos[i1 + 1], pos[i3], pos[i3 + 1], pos[i2], pos[i2 + 1], b.u, b.v, d.u, d.v, c.u, c.v);
      }
      ctx.restore();
    };
  }

  // 나뭇가지·풀: 밑동(anchor)은 고정, 멀수록 바람 방향으로 크게 + 잎이 잘게 떨림. 바람(gust)과 같은 박자
  function sway(plate, imgW, imgH, s, wind) {
    const ax = s.anchor[0] * imgW; const ay = s.anchor[1] * imgH;
    const reach = Math.max(...s.poly.map(([u, v]) => Math.hypot(u * imgW - ax, v * imgH - ay))) || 1;
    const dir = s.dir || wind.dir;
    const l = Math.hypot(...dir) || 1;
    const dx = dir[0] / l; const dy = dir[1] / l;
    const amp = (s.amp ?? 0.01) * imgW;
    const period = s.period || wind.period * 1.3;
    return plateWarp(plate, imgW, imgH, s, 1 / 45, (p, t, gust) => {
      const r = Math.min(1, Math.hypot(p.x - ax, p.y - ay) / reach);
      const k = r ** 1.5;
      const push = amp * k * gust * (0.6 + 0.4 * Math.sin((t / period) * TAU - r * 2.5));
      const leaf = amp * 0.18 * k * Math.sin(t / 380 + p.x * 0.045 + p.y * 0.03);
      return [dx * push - dy * leaf, dy * push + dx * leaf];
    });
  }

  // 물: ripple 은 가로로 잔잔히 일렁임, fall(폭포)은 물결 무늬가 아래로 흘러내림
  function water(plate, imgW, imgH, w) {
    const amp = (w.amp ?? 0.003) * imgW;
    return plateWarp(plate, imgW, imgH, w, w.mode === 'fall' ? 1 / 70 : 1 / 110, (p, t) => (w.mode === 'fall'
      ? [amp * 0.35 * Math.sin(p.y * 0.07 - t / 260 + p.x * 0.02), amp * Math.sin(p.y * 0.045 - t / 200)]
      : [amp * Math.sin(p.y * 0.12 + t / 650 + Math.sin(p.x * 0.01)), amp * 0.25 * Math.sin(p.x * 0.03 + t / 900)]));
  }

  // 빛나는 것(연꽃·정령)이 숨 쉬듯 밝아졌다 어두워짐 — 더하기 합성
  function glow(imgW, imgH, gl) {
    const x = gl.at[0] * imgW; const y = gl.at[1] * imgH; const r = gl.r * imgW;
    const period = gl.period || 3200;
    return (ctx, t) => {
      const a = (gl.alpha ?? 0.5) * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin((t / period) * TAU + (gl.phase || 0) * TAU)));
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${gl.color},${a.toFixed(3)})`);
      g.addColorStop(0.4, `rgba(${gl.color},${(a * 0.35).toFixed(3)})`);
      g.addColorStop(1, `rgba(${gl.color},0)`);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      ctx.restore();
    };
  }

  // 꽃잎: from 영역(나무)에서 떨어져 장면과 같은 바람을 타고 날아감. 돌풍이 세지면 빨라지고 많이 흩날림
  function petals(imgW, imgH, pt, wind) {
    const [fx0, fy0, fx1, fy1] = pt.from;
    const l = Math.hypot(...wind.dir) || 1;
    const dx = wind.dir[0] / l; const dy = wind.dir[1] / l;
    const size = (pt.size ?? 0.006) * imgW;
    const colors = pt.colors || ['255,190,215'];
    const rnd = (a, b) => a + Math.random() * (b - a);
    const spawn = (anywhere) => ({
      x: anywhere ? rnd(0, imgW) : rnd(fx0, fx1) * imgW,
      y: anywhere ? rnd(0, imgH) : rnd(fy0, fy1) * imgH,
      z: rnd(0.55, 1.25), rot: rnd(0, TAU), vr: rnd(-1.6, 1.6), ph: rnd(0, TAU),
      c: colors[Math.floor(Math.random() * colors.length)], life: 0,
    });
    const list = Array.from({ length: pt.count || 24 }, () => spawn(true));
    let last = null;
    return (ctx, t, gust) => {
      const dt = last === null ? 0 : Math.min(0.1, (t - last) / 1000);
      last = t;
      const speed = imgW * 0.06 * (0.35 + gust);
      for (let i = 0; i < list.length; i++) {
        const p = list[i];
        p.life += dt;
        p.x += (dx * speed * p.z + Math.sin(t / 700 + p.ph) * imgW * 0.008) * dt;
        p.y += (dy * speed * p.z + imgH * 0.03 * p.z + Math.cos(t / 900 + p.ph) * imgH * 0.01) * dt;
        p.rot += p.vr * dt * (0.5 + gust);
        if (p.x > imgW + 30 || p.y > imgH + 30 || p.x < -60) { list[i] = spawn(false); continue; }
        const fade = Math.min(1, p.life / 0.8);
        const z = size * p.z;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.scale(1, 0.35 + 0.65 * Math.abs(Math.sin(t / 500 + p.ph)));
        ctx.fillStyle = `rgba(${p.c},${(0.85 * fade).toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(0, -z);
        ctx.quadraticCurveTo(z * 0.9, -z * 0.2, 0, z);
        ctx.quadraticCurveTo(-z * 0.9, -z * 0.2, 0, -z);
        ctx.fill();
        ctx.restore();
      }
    };
  }

  // metaUrl: 메인이 만들어 둔 리그 캐시 폴더의 meta.json. 반환: (ctx, W, H) => draw(t) 를 만드는 함수
  async function load(metaUrl) {
    const base = metaUrl.slice(0, metaUrl.lastIndexOf('/') + 1);
    const meta = await fetch(metaUrl).then((r) => r.json());
    const plate = await loadImage(`${base}plate.jpg`);
    const images = await Promise.all(meta.layers.map((l) => loadImage(`${base}${l.file}`)));

    const factory = (ctx, W, H) => {
      // 그림 → 화면: cover 배치 (그림 좌표에 scale 을 곱하고 ox, oy 만큼 이동)
      const scale = Math.max(W / meta.width, H / meta.height);
      const ox = (W - meta.width * scale) / 2;
      const oy = (H - meta.height * scale) / 2;
      const layers = meta.layers.map((l, i) => ({ ...l, img: images[i], imgW: meta.width }));
      const byId = Object.fromEntries(layers.map((l) => [l.id, l]));
      const hairs = layers.filter((l) => l.type === 'hair').map((l) => hairLayer(l, l.img, meta.wind, scale));
      const bones = layers.filter((l) => l.type === 'bone');
      const scene = meta.scene || {};
      const iw = meta.width; const ih = meta.height;
      const warps = [
        ...(scene.sway || []).map((s) => sway(plate, iw, ih, s, meta.wind)),
        ...(scene.water || []).map((w) => water(plate, iw, ih, w)),
      ];
      const glows = (scene.glows || []).map((g) => glow(iw, ih, g));
      const flying = scene.petals ? petals(iw, ih, scene.petals, meta.wind) : null;
      // 그림 좌표로 그리는 장면 요소용 변환
      const inImage = (fn) => {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.scale(scale, scale);
        fn();
        ctx.restore();
      };

      // 뼈대 변환: 부모의 회전을 먼저 적용한 좌표계에서 자기 관절 기준으로 회전 (순기구학)
      const applyBone = (g, b, t) => {
        if (b.parent && byId[b.parent]) applyBone(g, byId[b.parent], t);
        const angle = (b.swing * Math.PI / 180) * swingCurve((t / b.period) * TAU + b.phase * TAU);
        g.translate(b.pivot[0], b.pivot[1]);
        g.rotate(angle);
        g.translate(-b.pivot[0], -b.pivot[1]);
      };

      return (t) => {
        ctx.save();
        ctx.translate(ox, oy);
        ctx.drawImage(plate, 0, 0, meta.width * scale, meta.height * scale);
        ctx.restore();

        // 장면 전체가 공유하는 돌풍 — 머리카락·옷·나뭇가지·꽃잎이 같은 순간에 세지고 잦아듦
        const gust = 0.55 + 0.3 * Math.sin((t / 5300) * TAU) + 0.15 * Math.sin((t / 1700) * TAU + 1.3);
        if (warps.length) inImage(() => { for (const w of warps) w(ctx, t, gust); });
        ctx.save();
        ctx.translate(ox, oy);
        for (const draw of hairs) draw(ctx, t, gust);
        ctx.restore();

        for (const b of bones) {
          ctx.save();
          ctx.translate(ox, oy);
          ctx.scale(scale, scale);
          applyBone(ctx, b, t);
          ctx.drawImage(b.img, b.x, b.y);
          ctx.restore();
        }

        if (glows.length || flying) {
          inImage(() => {
            for (const g of glows) g(ctx, t);
            if (flying) flying(ctx, t, gust);
          });
        }
      };
    };
    // 장면이 자기 꽃잎을 가지면 화면 효과(벚꽃 등)를 겹치지 않음 — 다른 바람으로 날리면 어색함
    factory.ownsEffects = Boolean(meta.scene && meta.scene.petals);
    return factory;
  }

  window.CosmicRig = { load };
})();
