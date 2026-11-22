// 애니·게임 일러스트에서 캐릭터 영역 마스크를 만드는 모듈 — anime-seg(ISNet, Apache-2.0) ONNX, 첫 사용 시 받아 SHA-256 검증
const ort = require('onnxruntime-node');
const { app, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const { fetchVerified } = require('./model-download');

const MODEL_URL = 'https://huggingface.co/skytnt/anime-seg/resolve/main/isnetis.onnx';
// Hugging Face 저장소(skytnt/anime-seg)의 LFS 해시 — 다른 파일이 오면 사용하지 않음
const MODEL_SHA256 = 'f15622d853e8260172812b657053460e20806f04b9e05147d49af7bed31a6e99';
const SIZE = 1024;

const modelPath = () => path.join(app.getPath('userData'), 'models', 'isnetis.onnx');
let sessionPromise = null;

function session(onProgress) {
  if (!sessionPromise) {
    sessionPromise = fetchVerified(MODEL_URL, MODEL_SHA256, modelPath(), onProgress)
      .then((file) => ort.InferenceSession
        .create(file, { executionProviders: ['dml', 'cpu'] })
        .catch(() => ort.InferenceSession.create(file, { executionProviders: ['cpu'] })))
      .catch((err) => {
        sessionPromise = null;
        throw err;
      });
  }
  return sessionPromise;
}

// 그림 비율을 유지한 채 1024 정사각형 가운데에 넣어 추론 (모델 저자 코드와 같은 전처리, 픽셀값 0~1)
async function computeMask(img, onProgress) {
  const { width: W0, height: H0 } = img.getSize();
  const [h, w] = H0 > W0 ? [SIZE, Math.round((SIZE * W0) / H0)] : [Math.round((SIZE * H0) / W0), SIZE];
  const ph = Math.floor((SIZE - h) / 2);
  const pw = Math.floor((SIZE - w) / 2);
  const src = img.resize({ width: w, height: h, quality: 'best' }).toBitmap();
  const plane = SIZE * SIZE;
  const input = new Float32Array(3 * plane);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const p = (y + ph) * SIZE + (x + pw);
      input[p] = src[i + 2] / 255;
      input[plane + p] = src[i + 1] / 255;
      input[2 * plane + p] = src[i] / 255;
    }
  }

  const s = await session(onProgress);
  const out = await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, SIZE, SIZE]) });
  const m = out[s.outputNames[0]].data;

  const bmp = Buffer.alloc(w * h * 4);
  let sum = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const v = Math.min(1, Math.max(0, m[(y + ph) * SIZE + (x + pw)]));
      sum += v;
      const d = (y * w + x) * 4;
      const byte = Math.round(v * 255);
      bmp[d] = byte;
      bmp[d + 1] = byte;
      bmp[d + 2] = byte;
      bmp[d + 3] = 255;
    }
  }
  const mask = nativeImage.createFromBitmap(bmp, { width: w, height: h }).resize({ width: W0, height: H0, quality: 'best' });
  return { mask, coverage: sum / (w * h) };
}

// srcPath 옆에 <이름>_mask.png 와 <이름>_mask.json(캐릭터 비율) 캐시. 반환: { file, coverage }
// onProgress(퍼센트) 는 모델을 처음 받을 때만 호출됨
async function maskFor(srcPath, onProgress) {
  const base = path.join(path.dirname(srcPath), `${path.parse(srcPath).name}_mask`);
  if (fs.existsSync(`${base}.png`) && fs.existsSync(`${base}.json`)) {
    return { file: path.basename(`${base}.png`), ...JSON.parse(fs.readFileSync(`${base}.json`, 'utf8')) };
  }
  const { mask, coverage } = await computeMask(nativeImage.createFromPath(srcPath), onProgress);
  fs.writeFileSync(`${base}.png`, mask.toPNG());
  fs.writeFileSync(`${base}.json`, JSON.stringify({ coverage }));
  return { file: path.basename(`${base}.png`), coverage };
}

module.exports = { maskFor };
