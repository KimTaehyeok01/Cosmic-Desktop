// 사용자 설정(배경·음악·효과·모니터·크기·시계)을 userData/settings.json 에 검증 후 저장·로드
const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const DEFAULTS = Object.freeze({
  wallpaper: 'scene:nebula',
  music: 'preset:drift',
  effect: 'auto',
  display: 'primary',
  sizeMode: 'auto',
  width: 1920,
  height: 1080,
  clock: true,
  bgm: true,
  volume: 35,
  enabled: false,
  perDisplay: {},
  motion: 'live',
});

const EFFECTS = ['auto', 'stars', 'sakura', 'snow', 'fireflies', 'none'];
const WALLPAPER_RE = /^((scene|space|lib):[a-z0-9-]{1,64}|lol:[A-Za-z0-9]{1,40}_\d{1,3}|ghibli:[a-z0-9_-]{1,40}|runeterra:[a-z-]{1,30}\.[0-9a-f]{40})$/;
const MUSIC_RE = /^(preset:[a-z]{1,32}|lib:[0-9a-f-]{36})$/;

const filePath = () => path.join(app.getPath('userData'), 'settings.json');

function clampInt(value, min, max, fallback) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

// 모니터별 배경 { 모니터 id: 배경값 } — 형식이 맞는 항목만, 최대 16개
function sanitizePerDisplay(map) {
  const out = {};
  if (!map || typeof map !== 'object') return out;
  for (const [id, value] of Object.entries(map).slice(0, 16)) {
    if (/^\d{1,20}$/.test(id) && WALLPAPER_RE.test(value)) out[id] = value;
  }
  return out;
}

function sanitize(input = {}) {
  const display = String(input.display ?? '');
  // 이전 버전 설정(scene 필드)을 새 wallpaper 형식으로 옮김
  const wallpaper = input.wallpaper ?? (input.scene ? `scene:${input.scene}` : undefined);
  return {
    wallpaper: WALLPAPER_RE.test(wallpaper) ? wallpaper : DEFAULTS.wallpaper,
    music: MUSIC_RE.test(input.music) ? input.music : DEFAULTS.music,
    effect: EFFECTS.includes(input.effect) ? input.effect : DEFAULTS.effect,
    display: ['all', 'primary', 'each'].includes(display) || /^\d{1,20}$/.test(display) ? display : DEFAULTS.display,
    sizeMode: input.sizeMode === 'custom' ? 'custom' : 'auto',
    width: clampInt(input.width, 640, 7680, DEFAULTS.width),
    height: clampInt(input.height, 480, 4320, DEFAULTS.height),
    clock: input.clock !== false,
    bgm: input.bgm !== false,
    volume: clampInt(input.volume, 0, 100, DEFAULTS.volume),
    enabled: input.enabled === true,
    perDisplay: sanitizePerDisplay(input.perDisplay),
    motion: input.motion === 'camera' ? 'camera' : 'live',
  };
}

function load() {
  if (!fs.existsSync(filePath())) return { ...DEFAULTS };
  try {
    return sanitize(JSON.parse(fs.readFileSync(filePath(), 'utf8')));
  } catch {
    // 손상된 설정 파일은 기본값으로 대체 (다음 저장 때 덮어씀)
    return { ...DEFAULTS };
  }
}

function save(settings) {
  fs.mkdirSync(path.dirname(filePath()), { recursive: true });
  fs.writeFileSync(filePath(), JSON.stringify(settings, null, 2));
}

module.exports = { load, save, sanitize, DEFAULTS };
