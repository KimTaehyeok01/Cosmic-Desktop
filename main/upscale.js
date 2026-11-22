// Real-ESRGAN(ONNX)으로 일러스트를 4배 키운 뒤 목표 폭으로 줄여 선명도를 올림 — GPU(DirectML) 우선, 안 되면 CPU
const ort = require('onnxruntime-node');
const { nativeImage } = require('electron');
const path = require('path');

const MODEL = path.join(__dirname, '..', 'assets', 'models', 'realesrgan.onnx');
const SCALE = 4;
// 한 번에 넣으면 중간 텐서가 수 GB 라 타일로 나눔. PAD 는 타일 경계 이음새를 없애기 위한 겹침 여백
const TILE = 192;
const PAD = 12;

let sessionPromise = null;

function session() {
  if (!sessionPromise) {
    sessionPromise = ort.InferenceSession
      .create(MODEL, { executionProviders: ['dml', 'cpu'] })
      .catch(() => ort.InferenceSession.create(MODEL, { executionProviders: ['cpu'] }));
  }
  return sessionPromise;
}

const toByte = (v) => Math.round(Math.min(1, Math.max(0, v)) * 255);

// img: nativeImage, 반환: targetWidth 폭으로 줄인 nativeImage (toBitmap/createFromBitmap 은 BGRA 순서)
async function upscale(img, targetWidth) {
  const { width: W, height: H } = img.getSize();
  const src = img.toBitmap();
  const OW = W * SCALE;
  const OH = H * SCALE;
  const out = Buffer.alloc(OW * OH * 4);
  const s = await session();

  for (let ty = 0; ty < H; ty += TILE) {
    for (let tx = 0; tx < W; tx += TILE) {
      const x0 = Math.max(0, tx - PAD);
      const y0 = Math.max(0, ty - PAD);
      const tw = Math.min(W, tx + TILE + PAD) - x0;
      const th = Math.min(H, ty + TILE + PAD) - y0;
      const plane = tw * th;
      const input = new Float32Array(3 * plane);
      for (let y = 0; y < th; y++) {
        for (let x = 0; x < tw; x++) {
          const i = ((y0 + y) * W + (x0 + x)) * 4;
          const p = y * tw + x;
          input[p] = src[i + 2] / 255;
          input[plane + p] = src[i + 1] / 255;
          input[2 * plane + p] = src[i] / 255;
        }
      }

      const { output } = await s.run({ input: new ort.Tensor('float32', input, [1, 3, th, tw]) });
      const o = output.data;
      const ow = tw * SCALE;
      const oPlane = ow * th * SCALE;
      const vx0 = (tx - x0) * SCALE;
      const vy0 = (ty - y0) * SCALE;
      const vw = (Math.min(tx + TILE, W) - tx) * SCALE;
      const vh = (Math.min(ty + TILE, H) - ty) * SCALE;
      for (let y = 0; y < vh; y++) {
        for (let x = 0; x < vw; x++) {
          const q = (vy0 + y) * ow + (vx0 + x);
          const d = ((ty * SCALE + y) * OW + (tx * SCALE + x)) * 4;
          out[d] = toByte(o[2 * oPlane + q]);
          out[d + 1] = toByte(o[oPlane + q]);
          out[d + 2] = toByte(o[q]);
          out[d + 3] = 255;
        }
      }
    }
  }

  const big = nativeImage.createFromBitmap(out, { width: OW, height: OH });
  return targetWidth < OW ? big.resize({ width: targetWidth, quality: 'best' }) : big;
}

module.exports = { upscale };
