// 라이엇 공식 Data Dragon 에서 챔피언·스킨 목록과 스플래시 아트를 받아 userData/lol 에 캐시 (무료 팬 프로젝트 정책 기준)
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const DD = 'https://ddragon.leagueoflegends.com';
const ID_RE = /^[A-Za-z0-9]{1,40}$/;
const KEY_RE = /^([A-Za-z0-9]{1,40})_(\d{1,3})$/;

let cache = null;

const dir = () => path.join(app.getPath('userData'), 'lol');
const splashUrl = (id, num) => `${DD}/cdn/img/champion/splash/${id}_${num}.jpg`;

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Data Dragon 응답 ${res.status}`);
  return res.json();
}

async function champions() {
  if (!cache) {
    const [version] = await getJson(`${DD}/api/versions.json`);
    const { data } = await getJson(`${DD}/cdn/${version}/data/ko_KR/champion.json`);
    cache = {
      version,
      champions: Object.values(data)
        .map((c) => ({ id: c.id, name: c.name, desc: c.title, thumb: splashUrl(c.id, 0) }))
        .sort((a, b) => a.name.localeCompare(b.name, 'ko')),
    };
  }
  return cache.champions;
}

async function skins(id) {
  if (!ID_RE.test(id)) return [];
  await champions();
  const champ = (await getJson(`${DD}/cdn/${cache.version}/data/ko_KR/champion/${id}.json`)).data[id];
  // 크로마(parentSkin 있음)는 전용 스플래시가 없어 제외
  return champ.skins
    .filter((s) => s.parentSkin === undefined)
    .map((s) => ({
      key: `${id}_${s.num}`, name: s.num === 0 ? champ.name : `${champ.name} · ${s.name}`,
      tag: s.num === 0 ? '기본' : '스킨', thumb: splashUrl(id, s.num),
    }));
}

// key 는 "Ahri_1" 형식. 원본(1215×717)을 받아 두고, 화면 크기 맞춤(AI 업스케일)은 적용 시 fit.js 가 담당
async function ensureSplash(key) {
  const m = KEY_RE.exec(key);
  if (!m) throw new Error('잘못된 스킨 값');
  const file = `${m[1]}_${m[2]}.jpg`;
  const dest = path.join(dir(), file);
  if (!fs.existsSync(dest)) {
    const res = await fetch(splashUrl(m[1], m[2]));
    if (!res.ok) throw new Error(`스플래시 다운로드 실패 (${res.status})`);
    fs.mkdirSync(dir(), { recursive: true });
    fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
  }
  return file;
}

module.exports = { champions, skins, ensureSplash, dir };
