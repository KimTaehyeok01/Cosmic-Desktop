// NASA 이미지 라이브러리 공식 API로 우주 사진 배경을 받아 assets/space 에 저장 — `npm run fetch-space` (Electron으로 실행)
const { app, nativeImage } = require('electron');
const fs = require('fs');
const path = require('path');

const OUT = path.join(__dirname, '..', 'assets', 'space');
const THUMBS = path.join(OUT, 'thumbs');
const API = 'https://images-api.nasa.gov';

// [id, 표시 이름, 검색어]
const TARGETS = [
  ['orion', '오리온 대성운', 'Orion Nebula'],
  ['andromeda', '안드로메다 은하', 'Andromeda Galaxy'],
  ['pillars', '창조의 기둥', 'Pillars of Creation'],
  ['carina', '용골자리 성운', 'Carina Nebula'],
  ['cosmic-cliffs', '우주 절벽', 'Cosmic Cliffs Carina Webb'],
  ['crab', '게 성운', 'Crab Nebula'],
  ['horsehead', '말머리 성운', 'Horsehead Nebula'],
  ['sombrero', '솜브레로 은하', 'Sombrero Galaxy'],
  ['pinwheel', '바람개비 은하', 'Pinwheel Galaxy M101'],
  ['eagle', '독수리 성운', 'Eagle Nebula'],
  ['helix', '나선 성운', 'Helix Nebula'],
  ['ring', '고리 성운', 'Ring Nebula'],
  ['butterfly', '나비 성운', 'Butterfly Nebula'],
  ['tarantula', '타란툴라 성운', 'Tarantula Nebula'],
  ['southern-ring', '남쪽 고리 성운', 'Southern Ring Nebula'],
  ['trifid', '삼렬 성운', 'Trifid Nebula'],
  ['omega', '오메가 성운', 'Omega Nebula'],
  ['antennae', '더듬이 은하', 'Antennae Galaxies'],
  ['mars', '화성', 'Mars planet'],
  ['milky-way-center', '우리은하 중심', 'Milky Way galactic center'],
  ['cassiopeia', '카시오페이아 A', 'Cassiopeia A'],
  ['rho-oph', '뱀주인자리 로 성운', 'Rho Ophiuchi'],
  ['eclipse', '개기일식', 'Total Solar Eclipse corona'],
  ['iss', '지구 위의 우주정거장', 'International Space Station Earth limb'],
  ['magellanic', '대마젤란 은하', 'Large Magellanic Cloud'],
];

const BAD_WORDS = ['poster', 'logo', 'team', 'briefing', 'conference', 'artist', 'illustration', 'concept',
  'diagram', 'press', 'animation', 'graphic', 'infographic', 'comparison', 'compass', 'scale bar', 'spectrum',
  'speaks', 'news conference', 'audience', 'panel', 'labeled', 'side by side', 'map of', 'data from', 'collage'];
const GOOD_WORDS = ['hubble', 'webb', 'chandra', 'spitzer', 'juno', 'cassini', 'sdo', 'mosaic'];

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} ${url}`);
  return res.json();
}

function score(data, query) {
  const title = (data.title || '').toLowerCase();
  const text = `${title} ${(data.description || '').toLowerCase()}`;
  const core = query.toLowerCase().split(' ').slice(0, 2);
  let s = 0;
  if (core.every((w) => title.includes(w.replace(/'s$/, '')))) s += 6;
  else if (core.some((w) => title.includes(w))) s += 2;
  for (const w of GOOD_WORDS) if (text.includes(w)) s += 1;
  for (const w of BAD_WORDS) if (text.includes(w)) s -= 6;
  return s;
}

function pickHref(hrefs) {
  const https = hrefs.map((h) => h.replace(/^http:/, 'https:'));
  // ~large 는 최대 1920px 로 제한된 사본이라 원본(~orig)을 우선
  return ['~orig.jpg', '~orig.png', '~large.jpg']
    .map((suffix) => https.find((h) => h.toLowerCase().endsWith(suffix)))
    .filter(Boolean);
}

const MIN_WIDTH = 1920;
const MAX_WIDTH = 3840;

// 16:9 로 가운데를 잘라 최대 4K 로 저장. 자른 뒤에도 MIN_WIDTH 보다 작으면 저장하지 않고 false
function saveWallpaper(buf, id) {
  let img = nativeImage.createFromBuffer(buf);
  const { width, height } = img.getSize();
  if (!width || width / height < 0.6 || width / height > 2.6) return false;
  const cw = Math.min(width, Math.round((height * 16) / 9));
  const ch = Math.min(height, Math.round((cw * 9) / 16));
  if (cw < MIN_WIDTH) return false;
  img = img.crop({ x: Math.round((width - cw) / 2), y: Math.round((height - ch) / 2), width: cw, height: ch });
  if (cw > MAX_WIDTH) img = img.resize({ width: MAX_WIDTH, quality: 'best' });
  fs.writeFileSync(path.join(OUT, `${id}.jpg`), img.toJPEG(90));
  fs.writeFileSync(path.join(THUMBS, `${id}.jpg`), img.resize({ width: 480, quality: 'best' }).toJPEG(80));
  return true;
}

async function download(href) {
  const res = await fetch(href);
  if (!res.ok) return null;
  const buf = Buffer.from(await res.arrayBuffer());
  return buf.length > 120 * 1024 * 1024 ? null : buf;
}

// 이미 검수한 카탈로그의 같은 NASA ID 로 원본만 다시 받아 교체. 원본도 작으면 기존 파일 유지
async function upgrade(entry) {
  const manifest = await getJson(`${API}/asset/${encodeURIComponent(entry.nasaId)}`);
  for (const href of pickHref(manifest.collection.items.map((i) => i.href))) {
    const buf = await download(href);
    if (buf && saveWallpaper(buf, entry.id)) return true;
  }
  return false;
}

async function fetchTarget([id, name, query], skip = []) {
  const search = await getJson(`${API}/search?q=${encodeURIComponent(query)}&media_type=image&page_size=50`);
  const candidates = search.collection.items
    .map((item) => ({ data: item.data[0] }))
    .filter((c) => c.data && !skip.includes(c.data.nasa_id))
    .map((c) => ({ ...c, score: score(c.data, query) }))
    .filter((c) => c.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  for (const { data } of candidates) {
    const manifest = await getJson(`${API}/asset/${encodeURIComponent(data.nasa_id)}`);
    for (const href of pickHref(manifest.collection.items.map((i) => i.href))) {
      const buf = await download(href);
      if (!buf || !saveWallpaper(buf, id)) continue;
      return {
        id,
        name,
        query,
        nasaId: data.nasa_id,
        nasaTitle: data.title,
        credit: data.secondary_creator || data.photographer || `NASA ${data.center || ''}`.trim(),
        date: (data.date_created || '').slice(0, 10),
        source: `https://images.nasa.gov/details/${encodeURIComponent(data.nasa_id)}`,
      };
    }
  }
  throw new Error('조건에 맞는 이미지 없음');
}

async function main() {
  fs.mkdirSync(THUMBS, { recursive: true });
  const catalogPath = path.join(OUT, 'catalog.json');
  const all = fs.existsSync(catalogPath) ? JSON.parse(fs.readFileSync(catalogPath, 'utf8')) : [];
  // NASA SVS 블랙홀 영상 항목(video)은 이 스크립트가 받는 사진이 아니라 손대지 않고 보존
  const videos = all.filter((e) => e.video);
  const existing = all.filter((e) => !e.video);

  if (process.argv.includes('--upgrade')) {
    const low = [];
    for (let i = 0; i < existing.length; i += 3) {
      await Promise.all(existing.slice(i, i + 3).map(async (e) => {
        const ok = await upgrade(e).catch(() => false);
        if (!ok) low.push(e.id);
        process.stdout.write(`${ok ? 'HD ' : 'LOW'}  ${e.id}\n`);
      }));
    }
    process.stdout.write(`\n원본 교체 ${existing.length - low.length}/${existing.length}, 원본도 작음: ${low.join(' ') || '없음'}\n`);
    return;
  }

  // 인자로 id 를 주면 그 항목만 다시 받음 (검수에서 탈락한 이미지 교체용, 기존 NASA ID 는 제외)
  const only = process.argv.slice(2).filter((a) => !a.startsWith('-') && a !== '.' && !a.endsWith('.js'));
  const targets = only.length ? TARGETS.filter((t) => only.includes(t[0])) : TARGETS;

  const results = new Map(existing.map((e) => [e.id, e]));
  const failed = [];
  for (let i = 0; i < targets.length; i += 4) {
    await Promise.all(targets.slice(i, i + 4).map(async (t) => {
      try {
        const skip = only.length && results.get(t[0]) ? [results.get(t[0]).nasaId] : [];
        results.set(t[0], await fetchTarget(t, skip));
        process.stdout.write(`OK   ${t[0]}\n`);
      } catch (err) {
        failed.push(t[0]);
        process.stdout.write(`FAIL ${t[0]} — ${err.message}\n`);
      }
    }));
  }

  const ordered = [...videos, ...TARGETS.map((t) => results.get(t[0])).filter(Boolean)];
  fs.writeFileSync(catalogPath, JSON.stringify(ordered, null, 2));
  process.stdout.write(`\n완료 ${ordered.length}/${TARGETS.length}, 실패: ${failed.join(', ') || '없음'}\n`);
}

app.whenReady().then(main).catch((err) => {
  process.stdout.write(`오류: ${err.stack}\n`);
}).finally(() => app.quit());
