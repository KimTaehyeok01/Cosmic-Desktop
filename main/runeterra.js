// 라이엇 공식 세계관 사이트(Universe) 데이터에서 룬테라 지역별 큰 풍경 일러스트를 목록화하고, 고를 때 받아 userData/runeterra 에 캐시
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const API = 'https://universe-meeps.leagueoflegends.com/v1/ko_kr';
// 이미지 파일명 끝의 "-가로x세로" 로 크기를 판별. 1215x717 챔피언 스플래시·세로 이미지는 배경화면용이 아니라 제외
const ART_RE = /https:\/\/cmsassets\.rgpub\.io\/sanity\/images\/[a-z0-9]+\/universe(?:_live)?\/([0-9a-f]{40})-(\d+)x(\d+)\.jpg/g;
const KEY_RE = /^([a-z-]{1,30})\.([0-9a-f]{40})$/;
const MIN_WIDTH = 1600;

let cache = null;

const dir = () => path.join(app.getPath('userData'), 'runeterra');

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`라이엇 세계관 서버 응답 ${res.status}`);
  return res.json();
}

async function load() {
  if (cache) return cache;
  const { factions } = await getJson(`${API}/faction-browse/index.json`);
  cache = await Promise.all(factions.map(async (f) => {
    // "다른 지역 둘러보기"(explore-factions) 에는 다른 지역 대표 이미지가 있어 중복되므로 제외
    const { 'explore-factions': _others, ...page } = await getJson(`${API}/factions/${f.slug}/index.json`);
    const text = JSON.stringify(page);
    const arts = new Map();
    for (const m of text.matchAll(ART_RE)) {
      const [url, hash, w, h] = m;
      if (Number(w) >= MIN_WIDTH && Number(w) / Number(h) > 1.3 && !arts.has(hash)) arts.set(hash, url);
    }
    return { id: f.slug, name: f.name, arts: [...arts].map(([hash, url]) => ({ hash, url })) };
  }));
  cache = cache.filter((r) => r.arts.length > 0);
  return cache;
}

async function regions() {
  return (await load()).map((r) => ({ id: r.id, name: r.name, desc: `일러스트 ${r.arts.length}장`, thumb: `${r.arts[0].url}?w=480` }));
}

async function arts(id) {
  const region = (await load()).find((r) => r.id === id);
  if (!region) return [];
  return region.arts.map((a, i) => ({ key: `${id}.${a.hash}`, name: `${region.name} #${i + 1}`, tag: '일러스트', thumb: `${a.url}?w=480` }));
}

// 목록에 실제로 있는 일러스트만 받음. 이미 받아 둔 파일이 있으면 네트워크 없이 사용
async function ensureArt(key) {
  const m = KEY_RE.exec(key);
  if (!m) throw new Error('잘못된 일러스트 값');
  const file = `${m[2]}.jpg`;
  const dest = path.join(dir(), file);
  if (!fs.existsSync(dest)) {
    const art = (await load()).find((r) => r.id === m[1])?.arts.find((a) => a.hash === m[2]);
    if (!art) throw new Error('알 수 없는 일러스트');
    const res = await fetch(art.url);
    if (!res.ok) throw new Error(`일러스트 다운로드 실패 (${res.status})`);
    fs.mkdirSync(dir(), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  }
  return file;
}

module.exports = { regions, arts, ensureArt, dir };
