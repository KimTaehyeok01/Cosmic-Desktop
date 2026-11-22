// 살아있는 일러스트 — 캐릭터 마스크로 배경판·캐릭터 층을 나눠, 캐릭터를 메시 변형(살랑임·숨쉬기)하고 층별 시차를 줌
(() => {
  const TAU = Math.PI * 2;
  const OVERSCAN = 1.04;

  function canvasOf(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  // 화면을 꽉 채우도록(cover) 시차 여유분만큼 조금 크게 그림
  function drawCover(g, img, W, H) {
    const s = Math.max(W / img.naturalWidth, H / img.naturalHeight) * OVERSCAN;
    const w = img.naturalWidth * s;
    const h = img.naturalHeight * s;
    g.imageSmoothingQuality = 'high';
    g.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  }

  // 캐릭터 자리를 주변 배경색으로 메움: 저해상도에서 마스크 밖 픽셀을 반복 확산한 뒤 확대
  function fillHoles(baseData, maskData, W, H) {
    const k = 8;
    const w = Math.ceil(W / k);
    const h = Math.ceil(H / k);
    const rgb = new Float32Array(w * h * 3);
    const known = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const sx = Math.min(W - 1, x * k + (k >> 1));
        const sy = Math.min(H - 1, y * k + (k >> 1));
        const i = (sy * W + sx) * 4;
        const j = y * w + x;
        rgb[j * 3] = baseData[i];
        rgb[j * 3 + 1] = baseData[i + 1];
        rgb[j * 3 + 2] = baseData[i + 2];
        known[j] = maskData[i] < 40 ? 1 : 0;
      }
    }
    // 아직 모르는 칸을 이미 아는 이웃 평균으로 채우는 과정을 반복
    for (let pass = 0; pass < w + h; pass++) {
      let changed = false;
      const next = known.slice();
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const j = y * w + x;
          if (known[j]) continue;
          let r = 0; let g = 0; let b = 0; let n = 0;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const q = ny * w + nx;
            if (!known[q]) continue;
            r += rgb[q * 3]; g += rgb[q * 3 + 1]; b += rgb[q * 3 + 2]; n++;
          }
          if (n) {
            rgb[j * 3] = r / n; rgb[j * 3 + 1] = g / n; rgb[j * 3 + 2] = b / n;
            next[j] = 1;
            changed = true;
          }
        }
      }
      known.set(next);
      if (!changed) break;
    }
    const small = canvasOf(w, h);
    const sg = small.getContext('2d');
    const id = sg.createImageData(w, h);
    for (let j = 0; j < w * h; j++) {
      id.data[j * 4] = rgb[j * 3]; id.data[j * 4 + 1] = rgb[j * 3 + 1]; id.data[j * 4 + 2] = rgb[j * 3 + 2]; id.data[j * 4 + 3] = 255;
    }
    sg.putImageData(id, 0, 0);
    return small;
  }

  // 소스 삼각형(u,v)을 목적지 삼각형(x,y)로 옮겨 그림. 클립 경계의 안티앨리어싱 틈으로 뒤 배경판이 비쳐
  // 격자선이 보이지 않도록 클립을 꼭짓점 방향으로 1.5px 넓힘 (캐릭터 내부는 불투명이라 겹쳐도 티 나지 않음)
  function drawTri(ctx, img, x0, y0, x1, y1, x2, y2, u0, v0, u1, v1, u2, v2) {
    const cx = (x0 + x1 + x2) / 3;
    const cy = (y0 + y1 + y2) / 3;
    const grow = (x, y) => {
      const dx = x - cx;
      const dy = y - cy;
      const len = Math.hypot(dx, dy) || 1;
      return [x + (dx / len) * 1.5, y + (dy / len) * 1.5];
    };
    const [a0, b0] = grow(x0, y0);
    const [a1, b1] = grow(x1, y1);
    const [a2, b2] = grow(x2, y2);
    const det = (u1 - u0) * (v2 - v0) - (u2 - u0) * (v1 - v0);
    if (!det) return;
    const a = ((x1 - x0) * (v2 - v0) - (x2 - x0) * (v1 - v0)) / det;
    const b = ((u1 - u0) * (x2 - x0) - (u2 - u0) * (x1 - x0)) / det;
    const c = ((y1 - y0) * (v2 - v0) - (y2 - y0) * (v1 - v0)) / det;
    const d = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / det;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(a0, b0);
    ctx.lineTo(a1, b1);
    ctx.lineTo(a2, b2);
    ctx.closePath();
    ctx.clip();
    ctx.transform(a, c, b, d, x0 - a * u0 - b * v0, y0 - c * u0 - d * v0);
    ctx.drawImage(img, 0, 0);
    ctx.restore();
  }

  // ctx 크기 W×H 에 맞춘 그리기 함수 draw(t) 를 돌려줌
  function create(ctx, W, H, img, maskImg) {
    const base = canvasOf(W, H);
    drawCover(base.getContext('2d'), img, W, H);
    const maskC = canvasOf(W, H);
    drawCover(maskC.getContext('2d'), maskImg, W, H);

    const baseData = base.getContext('2d').getImageData(0, 0, W, H).data;
    const maskData = maskC.getContext('2d').getImageData(0, 0, W, H).data;

    // 캐릭터 층: 원본을 마스크 모양으로 잘라냄. 반투명 영역이 넓으면 메시 삼각형이 겹치는 곳마다 격자선이 비쳐서,
    // 마스크를 기준값으로 확실히 나눈 뒤 경계만 1~2px 흐리게 해 반투명을 테두리 한 줄로만 남김
    const binary = canvasOf(W, H);
    const bg2 = binary.getContext('2d');
    const binImg = bg2.createImageData(W, H);
    for (let i = 0; i < maskData.length; i += 4) {
      binImg.data[i + 3] = maskData[i] > 128 ? 255 : 0;
    }
    bg2.putImageData(binImg, 0, 0);
    const charC = canvasOf(W, H);
    const cg = charC.getContext('2d');
    cg.drawImage(base, 0, 0);
    cg.globalCompositeOperation = 'destination-in';
    cg.filter = `blur(${Math.max(1, W / 1600)}px)`;
    cg.drawImage(binary, 0, 0);
    cg.filter = 'none';
    cg.globalCompositeOperation = 'source-over';

    // 배경판: 캐릭터 둘레를 넉넉히 덮도록 마스크를 번지게 한 뒤, 그 자리에 메운 색을 깔고 원본을 마스크 반대로 얹음
    const fill = fillHoles(baseData, maskData, W, H);
    const plate = canvasOf(W, H);
    const pg = plate.getContext('2d');
    pg.imageSmoothingQuality = 'high';
    pg.drawImage(fill, 0, 0, W, H);
    const keep = canvasOf(W, H);
    const kg = keep.getContext('2d');
    kg.drawImage(base, 0, 0);
    kg.globalCompositeOperation = 'destination-out';
    kg.filter = `blur(${Math.max(2, Math.round(W / 300))}px)`;
    kg.drawImage(charC, 0, 0);
    kg.drawImage(charC, 0, 0);
    kg.filter = 'none';
    kg.globalCompositeOperation = 'source-over';
    pg.drawImage(keep, 0, 0);

    // 메시: 캐릭터 경계 상자 위 격자. 행마다 캐릭터 중심선·반폭을 구해 바깥쪽(머리카락·옷자락)일수록 크게 흔듦
    const cell = Math.max(28, Math.round(W / 48));
    let top = H; let bottom = 0; let left = W; let right = 0;
    const rowSpan = [];
    for (let y = 0; y < H; y += 4) {
      let lo = -1; let hi = -1;
      for (let x = 0; x < W; x += 4) {
        if (maskData[(y * W + x) * 4] > 60) {
          if (lo < 0) lo = x;
          hi = x;
        }
      }
      rowSpan[y >> 2] = lo < 0 ? null : [lo, hi];
      if (lo >= 0) {
        top = Math.min(top, y); bottom = Math.max(bottom, y);
        left = Math.min(left, lo); right = Math.max(right, hi);
      }
    }
    if (bottom <= top) return null;

    const gx0 = Math.max(0, Math.floor(left / cell) - 1);
    const gx1 = Math.min(Math.ceil(W / cell), Math.ceil(right / cell) + 1);
    const gy0 = Math.max(0, Math.floor(top / cell) - 1);
    const gy1 = Math.min(Math.ceil(H / cell), Math.ceil(bottom / cell) + 1);
    const cols = gx1 - gx0 + 1;
    const rows = gy1 - gy0 + 1;
    const charH = bottom - top;

    const verts = [];
    for (let r = 0; r < rows; r++) {
      const y = Math.min(H, (gy0 + r) * cell);
      const span = rowSpan[Math.min(rowSpan.length - 1, Math.max(0, Math.round(y / 4)))] || [left, right];
      const mid = (span[0] + span[1]) / 2;
      const half = Math.max(cell, (span[1] - span[0]) / 2);
      for (let c = 0; c < cols; c++) {
        const x = Math.min(W, (gx0 + c) * cell);
        const edge = Math.min(1.4, Math.abs(x - mid) / half) ** 1.5;
        const lift = Math.min(1, Math.max(0, (bottom - y) / charH));
        // 화면 가장자리에 붙은 점은 고정 — 움직이면 캐릭터가 화면 끝에서 떨어져 틈이 보임
        const pinX = x <= 0 || x >= W;
        const pinY = y <= 0 || y >= H;
        verts.push({ x, y, edge, lift, pinX, pinY });
      }
    }

    // 캐릭터가 걸친 칸만 그림 (빈 칸까지 그리면 소프트웨어 렌더링 비용만 늘어남)
    const cellsToDraw = [];
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const x0 = (gx0 + c) * cell;
        const y0 = (gy0 + r) * cell;
        let hit = false;
        for (let y = y0; y < Math.min(H, y0 + cell) && !hit; y += 6) {
          for (let x = x0; x < Math.min(W, x0 + cell) && !hit; x += 6) {
            if (maskData[(y * W + x) * 4] > 8) hit = true;
          }
        }
        if (hit) cellsToDraw.push(r * cols + c);
      }
    }

    const sway = W * 0.0045;
    const breathe = H * 0.004;
    const pos = new Float32Array(verts.length * 2);

    // 배경판이 시차로 움직여도 화면 가장자리에 틈이 생기지 않도록 이동 폭만큼 살짝 크게 그림
    const pad = Math.ceil(Math.max(W * 0.005, H * 0.004) * 0.5) + 2;

    return (t) => {
      const camX = Math.sin((t / 9000) * TAU) * W * 0.005;
      const camY = Math.cos((t / 11000) * TAU) * H * 0.004;
      ctx.drawImage(plate, camX * 0.5 - pad, camY * 0.5 - pad, W + pad * 2, H + pad * 2);

      const breath = 0.5 + 0.5 * Math.sin((t / 4200) * TAU);
      for (let i = 0; i < verts.length; i++) {
        const v = verts[i];
        // 위에서 아래로 흘러내리는 물결 — 바람에 머리카락이 순서대로 날리는 느낌
        const wave = Math.sin((t / 3600) * TAU - (v.y / H) * 5 + v.x * 0.002);
        pos[i * 2] = v.pinX ? v.x : v.x + camX * 1.6 + sway * v.edge * wave;
        pos[i * 2 + 1] = v.pinY ? v.y
          : v.y + camY * 1.6 - breathe * v.lift * breath + sway * 0.3 * v.edge * Math.cos((t / 2700) * TAU + v.x * 0.003);
      }
      for (const k of cellsToDraw) {
        const i0 = k;
        const i1 = k + 1;
        const i2 = k + cols;
        const i3 = k + cols + 1;
        const v0 = verts[i0]; const v1 = verts[i1]; const v2 = verts[i2]; const v3 = verts[i3];
        drawTri(ctx, charC, pos[i0 * 2], pos[i0 * 2 + 1], pos[i1 * 2], pos[i1 * 2 + 1], pos[i2 * 2], pos[i2 * 2 + 1],
          v0.x, v0.y, v1.x, v1.y, v2.x, v2.y);
        drawTri(ctx, charC, pos[i1 * 2], pos[i1 * 2 + 1], pos[i3 * 2], pos[i3 * 2 + 1], pos[i2 * 2], pos[i2 * 2 + 1],
          v1.x, v1.y, v3.x, v3.y, v2.x, v2.y);
      }
    };
  }

  window.CosmicLiving = { create };
})();
