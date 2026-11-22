// 스튜디오 지브리 공식 사이트의 작품 장면 사진("상식 범위 내 자유 사용")을 목록화하고, 고를 때 받아 userData/ghibli 에 캐시
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const BASE = 'https://www.ghibli.jp';
const KEY_RE = /^[a-z0-9_-]{1,40}$/;
const NAMES = {
  nausicaa: '바람계곡의 나우시카', laputa: '천공의 성 라퓨타', totoro: '이웃집 토토로', hotarunohaka: '반딧불이의 묘',
  majo: '마녀 배달부 키키', omoide: '추억은 방울방울', porco: '붉은 돼지', umi: '바다가 들린다', tanuki: '폼포코 너구리 대작전',
  mimi: '귀를 기울이면', onyourmark: 'On Your Mark', mononoke: '원령공주', yamada: '이웃집 야마다군',
  chihiro: '센과 치히로의 행방불명', ghiblies: '기블리즈', baron: '고양이의 보은', howl: '하울의 움직이는 성', ged: '게드 전기',
  ponyo: '벼랑 위의 포뇨', karigurashi: '마루 밑 아리에티', kokurikozaka: '코쿠리코 언덕에서', kazetachinu: '바람이 분다',
  kaguyahime: '가구야 공주 이야기', marnie: '추억의 마니', 'red-turtle': '붉은 거북', aya: '아야와 마녀',
  kimitachi: '그대들은 어떻게 살 것인가',
};

let cache = null;

const dir = () => path.join(app.getPath('userData'), 'ghibli');
const stillUrl = (key) => `${BASE}/gallery/${key}.jpg`;

async function getText(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`지브리 사이트 응답 ${res.status}`);
  return res.text();
}

// 작품 목록 페이지 → 각 작품 페이지의 장면 사진 목록. 장면 사진이 없는 작품은 제외
async function load() {
  if (cache) return cache;
  const html = await getText(`${BASE}/works/`);
  const ids = [...new Set([...html.matchAll(/href="https:\/\/www\.ghibli\.jp\/works\/([a-z0-9_-]+)\/"/g)].map((m) => m[1]))];
  const works = [];
  for (let i = 0; i < ids.length; i += 6) {
    works.push(...await Promise.all(ids.slice(i, i + 6).map(async (id) => {
      const page = await getText(`${BASE}/works/${id}/`);
      const stills = [...new Set([...page.matchAll(/https:\/\/www\.ghibli\.jp\/gallery\/([a-z0-9_-]+)\.jpg/g)].map((m) => m[1]))];
      return { id, name: NAMES[id] || id, stills };
    })));
  }
  cache = works.filter((w) => w.stills.length > 0);
  return cache;
}

async function works() {
  return (await load()).map((w) => ({ id: w.id, name: w.name, desc: `장면 ${w.stills.length}장`, thumb: stillUrl(w.stills[0]) }));
}

async function stills(id) {
  const work = (await load()).find((w) => w.id === id);
  if (!work) return [];
  return work.stills.map((key, i) => ({ key, name: `${work.name} #${i + 1}`, tag: '장면', thumb: stillUrl(key) }));
}

// 목록에 실제로 있는 장면만 받음. 이미 받아 둔 파일이 있으면 네트워크 없이 사용
async function ensureStill(key) {
  if (!KEY_RE.test(key)) throw new Error('잘못된 장면 값');
  const file = `${key}.jpg`;
  const dest = path.join(dir(), file);
  if (!fs.existsSync(dest)) {
    const known = (await load()).some((w) => w.stills.includes(key));
    if (!known) throw new Error('알 수 없는 장면');
    const res = await fetch(stillUrl(key));
    if (!res.ok) throw new Error(`장면 사진 다운로드 실패 (${res.status})`);
    fs.mkdirSync(dir(), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  }
  return file;
}

module.exports = { works, stills, ensureStill, dir };
