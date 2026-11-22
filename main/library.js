// 사용자가 추가한 이미지·영상·음악을 userData/library 에 복사해 관리 (목록·추가·삭제)
const { app, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MB = 1024 * 1024;
const TYPES = {
  image: { exts: ['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp'], maxBytes: 50 * MB },
  video: { exts: ['.mp4', '.webm', '.m4v', '.mov'], maxBytes: 1024 * MB },
  audio: { exts: ['.mp3', '.ogg', '.wav', '.m4a', '.flac'], maxBytes: 200 * MB },
};
const ID_RE = /^[0-9a-f-]{36}$/;

const dir = () => path.join(app.getPath('userData'), 'library');
const manifestPath = () => path.join(dir(), 'library.json');

function list() {
  if (!fs.existsSync(manifestPath())) return [];
  try {
    return JSON.parse(fs.readFileSync(manifestPath(), 'utf8'));
  } catch {
    // 손상된 목록은 빈 목록으로 취급 (파일 자체는 남겨 둠)
    return [];
  }
}

function save(items) {
  fs.mkdirSync(dir(), { recursive: true });
  fs.writeFileSync(manifestPath(), JSON.stringify(items, null, 2));
}

function typeOf(file) {
  const ext = path.extname(file).toLowerCase();
  return Object.keys(TYPES).find((t) => TYPES[t].exts.includes(ext)) || null;
}

async function makeThumb(file, id) {
  try {
    const img = await nativeImage.createThumbnailFromPath(file, { width: 480, height: 270 });
    if (img.isEmpty()) return null;
    const name = `${id}.jpg`;
    fs.writeFileSync(path.join(dir(), name), img.toJPEG(80));
    return name;
  } catch {
    // 썸네일을 못 만드는 코덱이어도 배경 자체는 쓸 수 있으므로 썸네일 없이 진행
    return null;
  }
}

async function add(filePaths, allowedTypes) {
  fs.mkdirSync(dir(), { recursive: true });
  const items = list();
  const added = [];
  const skipped = [];

  for (const src of filePaths) {
    const type = typeOf(src);
    if (!type || !allowedTypes.includes(type)) { skipped.push(`${path.basename(src)} (지원하지 않는 형식)`); continue; }
    const { size } = fs.statSync(src);
    if (size > TYPES[type].maxBytes) { skipped.push(`${path.basename(src)} (용량 초과)`); continue; }

    const id = crypto.randomUUID();
    const file = `${id}${path.extname(src).toLowerCase()}`;
    await fs.promises.copyFile(src, path.join(dir(), file));
    const item = {
      id,
      name: path.basename(src, path.extname(src)).slice(0, 80),
      type,
      file,
      thumb: type === 'audio' ? null : await makeThumb(path.join(dir(), file), id),
      added: new Date().toISOString(),
    };
    items.push(item);
    added.push(item);
  }

  save(items);
  return { added, skipped };
}

function remove(id) {
  if (!ID_RE.test(id)) return;
  const items = list();
  const target = items.find((i) => i.id === id);
  if (!target) return;
  // 원본·썸네일과 함께 화면 맞춤 사본(<id>_fit<폭>.jpg)·캐릭터 마스크(<id>…_mask.*)도 삭제
  const fitted = fs.readdirSync(dir()).filter((n) => n.startsWith(`${id}_`));
  for (const name of [target.file, target.thumb, ...fitted].filter(Boolean)) {
    fs.rmSync(path.join(dir(), name), { force: true });
  }
  save(items.filter((i) => i.id !== id));
}

const get = (id) => list().find((i) => i.id === id) || null;

module.exports = { list, add, remove, get, dir, TYPES };
