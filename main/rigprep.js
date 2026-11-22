// 리그 층 분리 — 캐릭터 마스크 ∩ 리그 영역으로 손·머리카락을 실제 윤곽대로 오려내고, 오려낸 자리 배경을 LaMa 로 채워 저장
const ort = require('onnxruntime-node');
const { app, nativeImage } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { fetchVerified } = require('./model-download');

// big-lama 의 ONNX 변환본 (Carve/LaMa-ONNX, Apache-2.0, 입력 512×512 고정) — 해시가 다르면 사용하지 않음
const LAMA_URL = 'https://huggingface.co/Carve/LaMa-ONNX/resolve/main/lama_fp32.onnx';
const LAMA_SHA256 = '1faef5301d78db7dda502fe59966957ec4b79dd64e16f03ed96913c7a4eb68d6';
const LAMA_SIZE = 512;
// 리그 처리 방식이 바뀌면 올려서 예전 캐시를 쓰지 않게 함
const PREP_VERSION = 6;

let lamaPromise = null;

function lama(onProgress) {
  if (!lamaPromise) {
    const dest = path.join(app.getPath('userData'), 'models', 'lama_fp32.onnx');
    // 이 모델의 푸리에 변환 MatMul 이 DirectML 에서 실행 오류(80070057)를 내서 CPU 로 실행 (512² 1회 약 1초)
    lamaPromise = fetchVerified(LAMA_URL, LAMA_SHA256, dest, onProgress)
      .then((file) => ort.InferenceSession.create(file, { executionProviders: ['cpu'] }))
      .catch((err) => {
        lamaPromise = null;
        throw err;
      });
  }
  return lamaPromise;
}

// 다각형(그림 기준 0~1 좌표)을 W×H 마스크(0/255)로 칠함 — 짝홀 규칙 스캔라인
function rasterPoly(poly, W, H) {
  const pts = poly.map(([u, v]) => [u * W, v * H]);
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const cy = y + 0.5;
    const xs = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i];
      const [xj, yj] = pts[j];
      if ((yi > cy) !== (yj > cy)) xs.push(xi + ((cy - yi) / (yj - yi)) * (xj - xi));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const a = Math.max(0, Math.ceil(xs[k] - 0.5));
      const b = Math.min(W - 1, Math.floor(xs[k + 1] - 0.5));
      out.fill(255, y * W + a, y * W + b + 1);
    }
  }
  return out;
}

// 정사각형 범위 최대값 필터(팽창) — 가로·세로 분리해 빠르게
function dilate(mask, W, H, r) {
  const tmp = new Uint8Array(W * H);
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let m = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(W - 1, x + r) && m < 255; k++) m = Math.max(m, mask[y * W + k]);
      tmp[y * W + x] = m;
    }
  }
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) {
      let m = 0;
      for (let k = Math.max(0, y - r); k <= Math.min(H - 1, y + r) && m < 255; k++) m = Math.max(m, tmp[k * W + x]);
      out[y * W + x] = m;
    }
  }
  return out;
}

// 상자 흐림 — 오려낸 경계를 1~2px 부드럽게
function blur(mask, W, H, r) {
  const tmp = new Float32Array(W * H);
  const out = new Uint8Array(W * H);
  const n = r * 2 + 1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += mask[y * W + Math.min(W - 1, Math.max(0, x + k))];
      tmp[y * W + x] = s / n;
    }
  }
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) {
      let s = 0;
      for (let k = -r; k <= r; k++) s += tmp[Math.min(H - 1, Math.max(0, y + k)) * W + x];
      out[y * W + x] = Math.round(s / n);
    }
  }
  return out;
}

// BGRA 픽셀 i 의 색상(도)이 [from, to] 범위(360 을 넘어 감싸는 범위 허용)이고 채도가 minSat 이상인지
function inHue(bgra, i, [from, to], minSat) {
  const b = bgra[i * 4] / 255;
  const g = bgra[i * 4 + 1] / 255;
  const r = bgra[i * 4 + 2] / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === 0 || (max - min) / max < minSat) return false;
  let h;
  if (max === r) h = (((g - b) / (max - min)) + 6) % 6;
  else if (max === g) h = (b - r) / (max - min) + 2;
  else h = (r - g) / (max - min) + 4;
  h *= 60;
  return from <= to ? h >= from && h <= to : h >= from || h <= to;
}

// BGRA 픽셀 i 가 밝기 minLight(0~1) 이상이고 채도 maxSat 이하인지 — 흰·은·연금발 (반투명 머리는 배경색이 비쳐 채도가 조금 오름)
function isPale(bgra, i, [minLight, maxSat]) {
  const max = Math.max(bgra[i * 4], bgra[i * 4 + 1], bgra[i * 4 + 2]);
  const min = Math.min(bgra[i * 4], bgra[i * 4 + 1], bgra[i * 4 + 2]);
  return max / 255 >= minLight && (max - min) / max <= maxSat;
}

// 4방향 연결 덩어리 중 가장 큰 것의 minRatio 배보다 작은 조각을 지움 — 따로 떨어진 조각이 제멋대로 움직이지 않게
function dropIslands(mask, W, H, minRatio) {
  const label = new Int32Array(W * H);
  const sizes = [0];
  const stack = new Int32Array(W * H);
  for (let s = 0; s < W * H; s++) {
    if (!mask[s] || label[s]) continue;
    const id = sizes.length;
    let n = 0; let top = 0;
    stack[top++] = s; label[s] = id;
    while (top) {
      const i = stack[--top]; n++;
      const x = i % W;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j >= 0 && j < W * H && mask[j] && !label[j]) { label[j] = id; stack[top++] = j; }
      }
    }
    sizes.push(n);
  }
  const keep = Math.max(...sizes) * minRatio;
  for (let i = 0; i < W * H; i++) if (label[i] && sizes[label[i]] < keep) mask[i] = 0;
}

// 머리카락이 다른 캐릭터 부위(옷·몸) 뒤로 가려지는 경계점 — 여기는 움직이면 가린 부위 앞으로 튀어나오므로 고정.
// 배경과 맞닿은 끝은 자유롭게 날림. step px 간격으로 솎아 그림 좌표 [x, y] 목록으로 돌려줌
function occlusionPins(mask, occluder, W, H, step) {
  const pins = [];
  const taken = new Set();
  for (let y = 2; y < H - 2; y++) {
    for (let x = 2; x < W - 2; x++) {
      if (!mask[y * W + x]) continue;
      let touches = false;
      for (let k = -2; k <= 2 && !touches; k++) {
        for (const j of [(y + k) * W + x - 2, (y + k) * W + x + 2, (y - 2) * W + x + k, (y + 2) * W + x + k]) {
          if (occluder[j] && !mask[j]) { touches = true; break; }
        }
      }
      if (!touches) continue;
      const key = `${Math.floor(x / step)},${Math.floor(y / step)}`;
      if (taken.has(key)) continue;
      taken.add(key);
      pins.push([x, y]);
    }
  }
  return pins;
}

function bboxOf(mask, W, H) {
  let x0 = W; let y0 = H; let x1 = -1; let y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (mask[y * W + x] > 8) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

// 구멍(hole)을 감싸는 정사각형 영역을 512 로 줄여 LaMa 로 채운 뒤 원래 크기로 되돌려 구멍 부분만 덮어씀
async function inpaint(bgra, W, H, hole, onProgress) {
  const box = bboxOf(hole, W, H);
  if (!box) return;
  const side = Math.min(Math.max(W, H), Math.max(box.w, box.h) + 160);
  const cx = Math.round(box.x + box.w / 2);
  const cy = Math.round(box.y + box.h / 2);
  const sx = Math.max(0, Math.min(W - side, cx - Math.round(side / 2)));
  const sy = Math.max(0, Math.min(H - side, cy - Math.round(side / 2)));
  const sw = Math.min(side, W);
  const sh = Math.min(side, H);

  const crop = nativeImage.createFromBitmap(bgra, { width: W, height: H }).crop({ x: sx, y: sy, width: sw, height: sh });
  const small = crop.resize({ width: LAMA_SIZE, height: LAMA_SIZE, quality: 'best' }).toBitmap();
  const plane = LAMA_SIZE * LAMA_SIZE;
  const image = new Float32Array(3 * plane);
  const mask = new Float32Array(plane);
  for (let y = 0; y < LAMA_SIZE; y++) {
    for (let x = 0; x < LAMA_SIZE; x++) {
      const p = y * LAMA_SIZE + x;
      image[p] = small[p * 4 + 2] / 255;
      image[plane + p] = small[p * 4 + 1] / 255;
      image[2 * plane + p] = small[p * 4] / 255;
      const hx = sx + Math.min(sw - 1, Math.floor((x / LAMA_SIZE) * sw));
      const hy = sy + Math.min(sh - 1, Math.floor((y / LAMA_SIZE) * sh));
      mask[p] = hole[hy * W + hx] > 0 ? 1 : 0;
    }
  }

  const s = await lama(onProgress);
  const { output } = await s.run({
    image: new ort.Tensor('float32', image, [1, 3, LAMA_SIZE, LAMA_SIZE]),
    mask: new ort.Tensor('float32', mask, [1, 1, LAMA_SIZE, LAMA_SIZE]),
  });
  const o = output.data;
  const res = Buffer.alloc(plane * 4);
  for (let p = 0; p < plane; p++) {
    res[p * 4] = Math.min(255, Math.max(0, o[2 * plane + p]));
    res[p * 4 + 1] = Math.min(255, Math.max(0, o[plane + p]));
    res[p * 4 + 2] = Math.min(255, Math.max(0, o[p]));
    res[p * 4 + 3] = 255;
  }
  const filled = nativeImage.createFromBitmap(res, { width: LAMA_SIZE, height: LAMA_SIZE })
    .resize({ width: sw, height: sh, quality: 'best' }).toBitmap();
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      const a = hole[(sy + y) * W + (sx + x)] / 255;
      if (!a) continue;
      const d = ((sy + y) * W + (sx + x)) * 4;
      const q = (y * sw + x) * 4;
      for (let c = 0; c < 3; c++) bgra[d + c] = Math.round(bgra[d + c] * (1 - a) + filled[q + c] * a);
    }
  }
}

// 층 하나를 그림 크기 좌표의 경계 상자만큼 잘라 RGBA PNG 로 (Electron 비트맵은 알파 곱셈 상태로 넘김)
function cutLayer(bgra, W, H, alpha) {
  const box = bboxOf(alpha, W, H);
  if (!box) return null;
  const buf = Buffer.alloc(box.w * box.h * 4);
  for (let y = 0; y < box.h; y++) {
    for (let x = 0; x < box.w; x++) {
      const s = ((box.y + y) * W + (box.x + x)) * 4;
      const a = alpha[(box.y + y) * W + (box.x + x)];
      const d = (y * box.w + x) * 4;
      buf[d] = Math.round((bgra[s] * a) / 255);
      buf[d + 1] = Math.round((bgra[s + 1] * a) / 255);
      buf[d + 2] = Math.round((bgra[s + 2] * a) / 255);
      buf[d + 3] = a;
    }
  }
  return { box, png: nativeImage.createFromBitmap(buf, { width: box.w, height: box.h }).toPNG() };
}

// fittedPath: 화면 맞춤 이미지, maskPath: 캐릭터 마스크. 결과는 fittedPath 옆 폴더에 캐시하고 그 폴더 이름을 돌려줌
async function prepare(fittedPath, maskPath, rig, onProgress) {
  const hash = crypto.createHash('sha1').update(JSON.stringify(rig) + PREP_VERSION).digest('hex').slice(0, 10);
  const dirName = `${path.parse(fittedPath).name}_rig_${hash}`;
  const dir = path.join(path.dirname(fittedPath), dirName);
  if (fs.existsSync(path.join(dir, 'meta.json'))) return dirName;

  const img = nativeImage.createFromPath(fittedPath);
  const { width: W, height: H } = img.getSize();
  const original = img.toBitmap();
  const charRaw = nativeImage.createFromPath(maskPath).resize({ width: W, height: H }).toBitmap();
  const isChar = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) isChar[i] = charRaw[i * 4 + 2] > 110 ? 255 : 0;

  // 각 부위: 지정 다각형 ∩ 캐릭터 → 실제 윤곽. 자식 뼈(손)는 부모(팔뚝) 층에서 빼서 겹쳐 보이지 않게
  // 옷·꼬리(cloth)는 머리카락과 같은 방식(뿌리 고정, 끝이 바람에 펄럭임)이라 같은 'hair' 층으로 처리
  const parts = [
    ...(rig.hair || []).map((h, i) => ({ type: 'hair', id: `hair${i}`, src: h })),
    ...(rig.cloth || []).map((c, i) => ({ type: 'hair', id: `cloth${i}`, src: c })),
    ...(rig.bones || []).map((b) => ({ type: 'bone', id: b.id, src: b })),
  ];
  // 앞서 오려낸 펄럭임 층이 차지한 픽셀은 뒤 부위에서 뺌 — 다각형이 겹쳐도 같은 픽셀이 두 층에서 따로 움직이지 않게
  const claimed = new Uint8Array(W * H);
  for (const p of parts) {
    const poly = rasterPoly(p.src.poly, W, H);
    p.mask = new Uint8Array(W * H);
    for (let i = 0; i < W * H; i++) p.mask[i] = poly[i] & isChar[i] & ~claimed[i];
    // 머리카락은 색으로 한 번 더 걸러 다각형 안에 걸친 옷·피부를 뺌 (점 잡음은 흐린 뒤 다시 나눠 메움).
    // hue: 색상 범위 / pale: 흰·은발처럼 색상으로 못 가르는 밝은 머리카락 ([최소 밝기, 최대 채도])
    const isHairColor = p.src.hue ? (i) => inHue(original, i, p.src.hue, p.src.minSat ?? 0.25)
      : p.src.pale ? (i) => isPale(original, i, p.src.pale)
        : null;
    if (isHairColor) {
      const colorMask = new Uint8Array(W * H);
      for (let i = 0; i < W * H; i++) colorMask[i] = isHairColor(i) ? 255 : 0;
      const smooth = blur(colorMask, W, H, 2);
      for (let i = 0; i < W * H; i++) if (smooth[i] < 128) p.mask[i] = 0;
    }
    if (p.type === 'hair') {
      dropIslands(p.mask, W, H, 0.1);
      // 다각형 밖으로 이어지는 같은 색 머리카락은 가리는 물체가 아님 — 옷·피부만.
      // pin: false 는 배경까지 캐릭터로 잡힌 그림용 (가리는 물체를 가를 수 없어 고정점 없이 날림)
      p.pins = [];
      if (p.src.pin !== false) {
        const occluder = new Uint8Array(W * H);
        for (let i = 0; i < W * H; i++) occluder[i] = isChar[i] && !(isHairColor && isHairColor(i)) ? 255 : 0;
        // 옷깃처럼 덩어리진 면만 가림 물체로 — 머리카락 사이 가는 하이라이트 틈은 흐리면 옅어져 빠짐
        const solid = blur(occluder, W, H, 4);
        for (let i = 0; i < W * H; i++) solid[i] = solid[i] >= 200 ? 255 : 0;
        // 흐림으로 깎인 가장자리를 되살려 머리카락 경계에 다시 닿게 함
        p.pins = occlusionPins(p.mask, dilate(solid, W, H, 4), W, H, Math.max(4, Math.round(W / 320)));
      }
      for (let i = 0; i < W * H; i++) if (p.mask[i]) claimed[i] = 255;
    }
  }
  for (const p of parts) {
    if (p.type !== 'bone') continue;
    for (const child of parts.filter((c) => c.src.parent === p.id)) {
      for (let i = 0; i < W * H; i++) if (child.mask[i]) p.mask[i] = 0;
    }
  }

  // 배경판: 움직일 부위가 덮고 있던 자리를 LaMa 로 채움 (부위마다 따로 — 영역이 작을수록 선명).
  // 움직여서 드러나는 곳은 원래 그 부위 자리뿐이라, 경계의 색 번짐만 지울 만큼 몇 px 만 넓힘 (더 넓히면 고정된 얼굴·소매까지 다시 그려짐)
  const plate = Buffer.from(original);
  const margin = Math.max(3, Math.round(W * 0.002));
  for (const p of parts) {
    if (onProgress) onProgress({ stage: 'inpaint', part: p.id });
    await inpaint(plate, W, H, blur(dilate(p.mask, W, H, margin), W, H, 3), (pct) => onProgress && onProgress({ stage: 'download', pct }));
  }

  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'plate.jpg'), nativeImage.createFromBitmap(plate, { width: W, height: H }).toJPEG(92));
  const layers = [];
  for (const p of parts) {
    const cut = cutLayer(original, W, H, blur(p.mask, W, H, 1));
    if (!cut) continue;
    fs.writeFileSync(path.join(dir, `${p.id}.png`), cut.png);
    const px = ([u, v]) => [u * W, v * H];
    layers.push({
      type: p.type, id: p.id, file: `${p.id}.png`, ...cut.box,
      ...(p.type === 'hair' ? { root: px(p.src.root), pins: p.pins, dir: p.src.dir || null, amp: p.src.amp ?? 1 } : {
        pivot: px(p.src.pivot), swing: p.src.swing, period: p.src.period, phase: p.src.phase || 0, parent: p.src.parent || null,
      }),
    });
  }
  // 부모 → 자식 순서로 그려야 손이 팔뚝 위에 놓임
  layers.sort((a, b) => (a.parent ? 1 : 0) - (b.parent ? 1 : 0));
  // scene(배경 흔들림·물·빛·꽃잎)은 오려낼 것이 없어 그림 기준 0~1 좌표 그대로 렌더러에 넘김
  fs.writeFileSync(path.join(dir, 'meta.json'), JSON.stringify({ width: W, height: H, wind: rig.wind, layers, scene: rig.scene || null }));
  return dirName;
}

module.exports = { prepare };
