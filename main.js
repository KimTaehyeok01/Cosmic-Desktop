// Cosmic Desktop 메인 프로세스 — 런처 창, 설정·라이브러리, 배경화면 적용, 트레이, 단일 인스턴스
const { app, BrowserWindow, Tray, Menu, nativeImage, screen, ipcMain, dialog } = require('electron');
const fs = require('fs');
const path = require('path');
const settingsStore = require('./main/settings');
const library = require('./main/library');
const lol = require('./main/lol');
const ghibli = require('./main/ghibli');
const runeterra = require('./main/runeterra');
const { fitImage } = require('./main/fit');
const segment = require('./main/segment');
const rigprep = require('./main/rigprep');
const cosmicProtocol = require('./main/protocol');
const wallpaper = require('./main/wallpaper-manager');

// 바탕화면 레이어에 붙은 창은 GPU 합성 출력이 표시되지 않아 GDI(소프트웨어) 경로로 그린다
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.setAppUserModelId('com.cosmicdesktop.app');
cosmicProtocol.registerScheme();

const ICON_PNG = path.join(__dirname, 'assets', 'icon', 'app.png');
const ICON_ICO = path.join(__dirname, 'assets', 'icon', 'app.ico');
const SPACE_DIR = path.join(__dirname, 'assets', 'space');
const ID_RE = /^[0-9a-f-]{36}$/;

let launcher = null;
let tray = null;
let settings = null;
let bgmOn = true;

if (!app.requestSingleInstanceLock()) {
  app.quit();
}

const appUrl = (p) => `cosmic://app/${p}`;
const libUrl = (file) => appUrl(`library/${encodeURIComponent(file)}`);

function spaceCatalog() {
  const file = path.join(SPACE_DIR, 'catalog.json');
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
}

function stateForUi() {
  const primaryId = screen.getPrimaryDisplay().id;
  return {
    settings,
    active: wallpaper.isActive(),
    displays: screen.getAllDisplays().map((d, i) => ({
      id: String(d.id),
      label: `모니터 ${i + 1}`,
      primary: d.id === primaryId,
      width: Math.round(d.bounds.width * d.scaleFactor),
      height: Math.round(d.bounds.height * d.scaleFactor),
      scale: d.scaleFactor,
    })),
    space: spaceCatalog().map((s) => ({ id: s.id, name: s.name, credit: s.credit, video: Boolean(s.video), thumb: appUrl(`space/thumbs/${s.id}.jpg`) })),
    library: library.list().map((i) => ({
      id: i.id, name: i.name, type: i.type, src: libUrl(i.file), thumb: i.thumb ? libUrl(i.thumb) : null,
    })),
  };
}

// 그 모니터의 실제 픽셀 크기 (직접 입력 모드면 입력값)
function pixelSize(s, display) {
  if (wallpaper.usesCustomSize(s)) return { width: s.width, height: s.height };
  return {
    width: Math.round(display.bounds.width * display.scaleFactor),
    height: Math.round(display.bounds.height * display.scaleFactor),
  };
}

// 모니터마다 다른 배경 모드면 그 모니터에 지정된 배경, 지정이 없으면 기본 배경
const wallpaperFor = (s, display) => (s.display === 'each' && s.perDisplay[String(display.id)]) || s.wallpaper;

// 적용 중 진행 단계를 런처에 알림 (적용이 수 초~수십 초 걸릴 수 있어 멈춘 것처럼 보이지 않게)
const progress = (message) => launcher?.webContents.send('apply:progress', message);

// 리그(지정 부위 움직임) 목록: assets/rigs/*.json — 배경값(wallpaper)마다 하나
const RIG_DIR = path.join(__dirname, 'assets', 'rigs');
function rigs() {
  if (!fs.existsSync(RIG_DIR)) return [];
  return fs.readdirSync(RIG_DIR).filter((f) => f.endsWith('.json')).map((file) => {
    const r = JSON.parse(fs.readFileSync(path.join(RIG_DIR, file), 'utf8'));
    return { file, wallpaper: r.wallpaper, name: r.name, thumb: r.thumb };
  });
}

// 일러스트를 화면에 딱 맞게(필요하면 AI 업스케일) 준비. 리그가 있으면 리그로, 없고 살아있는 일러스트 모드면 캐릭터 마스크도 함께
async function illustration(s, value, area, folder, file, size) {
  progress('화질을 모니터 해상도에 맞추는 중…');
  const fitted = await fitImage(path.join(folder, file), size);
  const media = { kind: 'image', src: appUrl(`${area}/${encodeURIComponent(fitted)}`) };
  // 리그는 사람이 지정한 움직임이라 '일러스트 움직임' 설정(자동 인식 방식)과 무관하게 항상 적용.
  // 캐릭터 마스크로 부위를 오려내고 그 자리 배경을 AI 로 채운 층들을 준비 (처음 한 번, 이후 캐시)
  const rig = rigs().find((r) => r.wallpaper === value);
  if (rig) {
    try {
      const downloadMsg = (pct) => progress(pct >= 0 ? `처음 한 번 AI 모델을 받는 중… ${pct}%` : '처음 한 번 AI 모델을 받는 중…');
      progress('AI가 캐릭터 윤곽을 찾는 중…');
      const { file: maskFile } = await segment.maskFor(path.join(folder, fitted), downloadMsg);
      progress('손·머리카락을 오려내고 뒤 배경을 채우는 중…');
      const rigJson = JSON.parse(fs.readFileSync(path.join(RIG_DIR, rig.file), 'utf8'));
      const dir = await rigprep.prepare(path.join(folder, fitted), path.join(folder, maskFile), rigJson, (p) => {
        if (p.stage === 'download') downloadMsg(p.pct);
      });
      media.rig = appUrl(`${area}/${encodeURIComponent(dir)}/meta.json`);
    } catch {
      // 모델을 받지 못한 경우(오프라인 등) 카메라 이동으로 표시
    }
    return media;
  }
  if (s.motion !== 'live') return media;
  progress('AI가 캐릭터를 찾는 중…');
  try {
    const { file: maskFile, coverage } = await segment.maskFor(path.join(folder, fitted), (pct) => {
      progress(pct >= 0 ? `처음 한 번 캐릭터 인식 AI 모델을 받는 중… ${pct}%` : '처음 한 번 캐릭터 인식 AI 모델을 받는 중…');
    });
    // 캐릭터가 거의 없거나(풍경) 화면 대부분이면 어색해서 카메라 이동으로 대체
    if (coverage > 0.03 && coverage < 0.8) media.mask = appUrl(`${area}/${encodeURIComponent(maskFile)}`);
  } catch {
    // 모델을 받지 못한 경우(오프라인 등)에도 배경 적용은 계속 — 카메라 이동으로 표시
  }
  return media;
}

// 모니터마다 배경(해상도 맞춤 포함)을 준비. 음악은 모든 모니터 공통
async function plan(s) {
  const music = resolveMusic(s);
  return Promise.all(wallpaper.targetDisplays(s.display).map(async (display) => ({
    display,
    resolved: { ...(await resolveMedia(s, wallpaperFor(s, display), pixelSize(s, display))), music },
  })));
}

// 배경값(scene:/space:/lib:/lol:/ghibli:/runeterra:)을 배경화면 창이 바로 쓸 리소스로 변환
async function resolveMedia(s, value, size) {
  const [kind, id] = value.split(':');
  if (['lol', 'ghibli', 'runeterra'].includes(kind)) progress('이미지를 받는 중…');
  let media = { kind: 'scene', scene: kind === 'scene' ? id : 'nebula' };
  let group = 'scene';
  if (kind === 'lol') {
    media = await illustration(s, value, 'lol', lol.dir(), await lol.ensureSplash(id), size);
    group = 'lol';
  }
  if (kind === 'ghibli') {
    media = await illustration(s, value, 'ghibli', ghibli.dir(), await ghibli.ensureStill(id), size);
    group = 'ghibli';
  }
  if (kind === 'runeterra') {
    media = await illustration(s, value, 'runeterra', runeterra.dir(), await runeterra.ensureArt(id), size);
    group = 'runeterra';
  }
  // 우주 사진은 실사라 일러스트용 AI 를 쓰면 그림처럼 변해 원본 그대로 사용
  const spaceItem = kind === 'space' && spaceCatalog().find((x) => x.id === id);
  if (spaceItem) {
    // NASA 블랙홀 시뮬레이션은 영상 그대로 반복 재생
    media = spaceItem.video
      ? { kind: 'video', src: appUrl(`space/video/${id}.mp4`) }
      : { kind: 'image', src: appUrl(`space/${id}.jpg`) };
    group = 'space';
  }
  if (kind === 'lib') {
    const item = library.get(id);
    if (item && item.type !== 'audio') {
      // GIF 는 첫 프레임만 남게 되므로 화면 맞춤 변환에서 제외
      const still = item.type === 'image' && !item.file.endsWith('.gif');
      media = still
        ? await illustration(s, value, 'library', library.dir(), item.file, size)
        : { kind: item.type, src: libUrl(item.file) };
      group = 'lib';
    }
  }

  // 우주 사진은 별빛이 가장 자연스러워 '자동'일 때 고정, 내 배경은 렌더러가 색감으로 판단
  // NASA 블랙홀 영상은 그 자체로 완성된 장면이라 자동일 때 효과를 겹치지 않음
  const auto = spaceItem?.video ? 'none' : 'stars';
  const effect = s.effect === 'auto' && group === 'space' ? auto : s.effect;
  return { media, effect };
}

function resolveMusic(s) {
  const [kind, id] = s.music.split(':');
  if (kind === 'lib') {
    const item = library.get(id);
    if (item && item.type === 'audio') return { src: libUrl(item.file) };
  }
  return { preset: kind === 'preset' ? id : 'drift' };
}

async function applyWallpaper() {
  wallpaper.apply(settings, await plan(settings));
  refreshTray();
}

// 해상도·배율·모니터 연결이 바뀌면 자동으로 다시 맞춤. 작업표시줄 이동 같은 변화는 무시하도록
// 모니터 크기·배율 목록이 실제로 달라졌을 때만, 연속 이벤트는 1.5초 모아서 한 번 처리
function watchDisplays() {
  const signature = () => JSON.stringify(screen.getAllDisplays().map((d) => [d.id, d.bounds, d.scaleFactor]));
  let last = signature();
  let timer = 0;
  const onChange = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const now = signature();
      if (now === last) return;
      last = now;
      if (wallpaper.isActive()) applyWallpaper().catch(() => {});
      launcher?.webContents.send('displays:changed');
    }, 1500);
  };
  for (const ev of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(ev, onChange);
}

function openLauncher() {
  if (launcher) {
    if (launcher.isMinimized()) launcher.restore();
    launcher.show();
    launcher.focus();
    return;
  }

  launcher = new BrowserWindow({
    width: 1220,
    height: 800,
    minWidth: 1000,
    minHeight: 680,
    frame: false,
    show: false,
    title: 'Cosmic Desktop',
    icon: ICON_ICO,
    backgroundColor: '#0c0920',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  launcher.loadURL(appUrl('renderer/launcher.html'));
  launcher.once('ready-to-show', () => launcher.show());
  launcher.on('closed', () => {
    launcher = null;
    if (!wallpaper.isActive()) app.quit();
  });
}

function refreshTray() {
  const active = wallpaper.isActive();
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: 'Cosmic Desktop', enabled: false },
    { type: 'separator' },
    { label: '런처 열기', click: openLauncher },
    {
      label: bgmOn ? 'BGM 끄기' : 'BGM 켜기',
      enabled: active,
      click: () => {
        bgmOn = !bgmOn;
        wallpaper.setBgm(bgmOn);
        refreshTray();
      },
    },
    { label: '배경화면 끄기', enabled: active, click: () => stopWallpaper() },
    { type: 'separator' },
    { label: '종료', click: () => app.quit() },
  ]));
}

function stopWallpaper() {
  wallpaper.stop();
  settings = { ...settings, enabled: false };
  settingsStore.save(settings);
  refreshTray();
  if (!launcher) app.quit();
}

ipcMain.handle('state:get', () => stateForUi());

ipcMain.handle('wallpaper:apply', async (_event, input) => {
  const next = { ...settingsStore.sanitize(input), enabled: true };
  // 다운로드 등이 실패하면 예외가 런처로 전달되고, 저장·적용은 하지 않아 기존 배경이 유지됨
  const plans = await plan(next);
  settings = next;
  settingsStore.save(settings);
  bgmOn = settings.bgm;
  wallpaper.apply(settings, plans);
  refreshTray();
  return stateForUi();
});

// 컬렉션(롤·지브리): groups = 챔피언/작품 목록, items = 스킨/장면 목록
const COLLECTIONS = {
  lol: { groups: () => lol.champions(), items: (id) => lol.skins(id) },
  ghibli: { groups: () => ghibli.works(), items: (id) => ghibli.stills(id) },
  runeterra: { groups: () => runeterra.regions(), items: (id) => runeterra.arts(id) },
};
ipcMain.handle('collection:groups', (_event, col) => COLLECTIONS[col]?.groups() ?? []);
ipcMain.handle('collection:items', (_event, col, id) => COLLECTIONS[col]?.items(String(id)) ?? []);

ipcMain.handle('wallpaper:stop', () => {
  wallpaper.stop();
  settings = { ...settings, enabled: false };
  settingsStore.save(settings);
  refreshTray();
  return stateForUi();
});

ipcMain.handle('library:import', async (_event, kind) => {
  const audio = kind === 'audio';
  const types = audio ? ['audio'] : ['image', 'video'];
  const extensions = types.flatMap((t) => library.TYPES[t].exts.map((e) => e.slice(1)));
  const picked = await dialog.showOpenDialog(launcher, {
    title: audio ? '음악 파일 추가' : '이미지·영상 추가',
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: audio ? '음악' : '이미지·영상', extensions }],
  });
  if (picked.canceled) return { ...stateForUi(), added: [], skipped: [] };
  const { added, skipped } = await library.add(picked.filePaths, types);
  return { ...stateForUi(), added: added.map((a) => a.id), skipped };
});

ipcMain.handle('library:remove', async (_event, id) => {
  if (!ID_RE.test(String(id))) return stateForUi();
  library.remove(id);
  // 지운 파일을 쓰고 있었다면 기본값으로 되돌리고(모니터별 지정은 항목 삭제), 적용 중이면 다시 적용
  const value = `lib:${id}`;
  const usedAsWallpaper = settings.wallpaper === value;
  const usedAsMusic = settings.music === value;
  const usedOnDisplays = Object.values(settings.perDisplay).includes(value);
  if (usedAsWallpaper || usedAsMusic || usedOnDisplays) {
    settings = {
      ...settings,
      wallpaper: usedAsWallpaper ? settingsStore.DEFAULTS.wallpaper : settings.wallpaper,
      music: usedAsMusic ? settingsStore.DEFAULTS.music : settings.music,
      perDisplay: Object.fromEntries(Object.entries(settings.perDisplay).filter(([, v]) => v !== value)),
    };
    settingsStore.save(settings);
    if (wallpaper.isActive()) await applyWallpaper();
  }
  return stateForUi();
});

ipcMain.on('launcher:minimize', () => launcher?.minimize());
ipcMain.on('launcher:close', () => launcher?.close());

app.on('second-instance', openLauncher);

// 런처를 닫아도 배경화면이 돌고 있으면 트레이에 남는다 (종료는 직접 관리)
app.on('window-all-closed', () => {});

app.on('will-quit', () => wallpaper.stop());

app.whenReady().then(() => {
  cosmicProtocol.handle({
    renderer: path.join(__dirname, 'renderer'),
    assets: path.join(__dirname, 'assets'),
    space: SPACE_DIR,
    library: library.dir(),
    lol: lol.dir(),
    ghibli: ghibli.dir(),
    runeterra: runeterra.dir(),
  });

  settings = settingsStore.load();
  bgmOn = settings.bgm;

  tray = new Tray(nativeImage.createFromPath(ICON_PNG).resize({ width: 16, height: 16 }));
  tray.setToolTip('Cosmic Desktop');
  tray.on('double-click', openLauncher);
  refreshTray();

  if (settings.enabled) {
    // 시작 시 적용 실패(예: 캐시 없는 롤 스킨 + 오프라인)는 런처에서 다시 고르면 되므로 꺼진 상태로 둠
    applyWallpaper().catch(() => {});
  }
  watchDisplays();
  openLauncher();
});
