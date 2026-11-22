// 이미지를 사용자 화면 크기에 딱 맞추기 — 화면을 꽉 채우는(cover) 데 필요한 폭보다 원본이 작으면 AI 로 그 폭까지 키워 해상도별로 캐시
const { nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const { upscale } = require('./upscale');

const MODEL_SCALE = 4;
// 5% 이내 차이는 눈에 띄지 않아 AI 변환(수 초)을 생략 — 예: 지브리 1920×1038 을 1920×1080 화면에
const TOLERANCE = 0.95;

// required: { width, height } 실제 픽셀. 반환: 사용할 파일 이름 (같은 폴더)
async function fitImage(srcPath, required) {
  const img = nativeImage.createFromPath(srcPath);
  const { width, height } = img.getSize();
  const needed = Math.max(required.width, Math.ceil(required.height * (width / height)));
  const target = Math.min(width * MODEL_SCALE, needed);
  if (width >= target * TOLERANCE) return path.basename(srcPath);

  const name = `${path.parse(srcPath).name}_fit${target}.jpg`;
  const dest = path.join(path.dirname(srcPath), name);
  if (!fs.existsSync(dest)) fs.writeFileSync(dest, (await upscale(img, target)).toJPEG(92));
  return name;
}

module.exports = { fitImage };
