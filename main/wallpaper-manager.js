// 선택한 모니터마다 배경화면 창을 만들어 바탕화면 레이어에 붙이고, 끄기·BGM 신호를 관리
const { BrowserWindow, screen } = require('electron');
const path = require('path');
const { attachToDesktop, refreshDesktopWallpaper } = require('./workerw');

const ROOT = path.join(__dirname, '..');
let windows = [];

function targetDisplays(choice) {
  const primary = screen.getPrimaryDisplay();
  if (choice === 'all' || choice === 'each') return screen.getAllDisplays();
  if (choice === 'primary') return [primary];
  const match = screen.getAllDisplays().find((d) => String(d.id) === choice);
  return [match || primary];
}

// 바탕화면 레이어(Progman)의 원점은 가상 화면의 좌상단이므로 그 기준으로 위치를 옮긴다
function boundsFor(display, settings) {
  const all = screen.getAllDisplays();
  const minX = Math.min(...all.map((d) => d.bounds.x));
  const minY = Math.min(...all.map((d) => d.bounds.y));
  const custom = settings.sizeMode === 'custom';
  return {
    x: display.bounds.x - minX,
    y: display.bounds.y - minY,
    width: custom ? Math.round(settings.width / display.scaleFactor) : display.bounds.width,
    height: custom ? Math.round(settings.height / display.scaleFactor) : display.bounds.height,
  };
}

// resolved: main 이 설정값을 실제 리소스로 풀어 준 결과 { media, effect, music }
function queryFor(settings, resolved, withBgm) {
  const { media, effect, music } = resolved;
  return {
    kind: media.kind,
    scene: media.scene || '',
    src: media.src || '',
    mask: media.mask || '',
    rig: media.rig || '',
    effect,
    clock: settings.clock ? '1' : '0',
    owner: withBgm ? '1' : '0',
    bgm: settings.bgm ? '1' : '0',
    preset: music.preset || '',
    musicSrc: music.src || '',
    volume: String(settings.volume),
  };
}

function createWindow(display, settings, query) {
  const bounds = boundsFor(display, settings);
  const win = new BrowserWindow({
    x: display.bounds.x,
    y: display.bounds.y,
    width: bounds.width,
    height: bounds.height,
    frame: false,
    thickFrame: false,
    show: false,
    resizable: false,
    movable: false,
    focusable: false,
    skipTaskbar: true,
    hasShadow: false,
    enableLargerThanScreen: true,
    backgroundColor: '#03010f',
    webPreferences: {
      preload: path.join(ROOT, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  // cosmic:// 로 열어야 사진·영상과 같은 출처가 되어 색감 분석(getImageData)이 막히지 않음
  win.loadURL(`cosmic://app/renderer/wallpaper.html?${new URLSearchParams(query)}`);

  win.once('ready-to-show', () => {
    attachToDesktop(win);
    // show:false 상태로 두면 Chromium 이 페이지를 숨김으로 보고 그리기를 멈춘다
    win.showInactive();
    // Chromium 이 외부 SetWindowPos 크기를 무시하므로 Electron API 로 맞춤
    setTimeout(() => { if (!win.isDestroyed()) win.setBounds(bounds); }, 300);
  });

  return win;
}

function stop({ refresh = true } = {}) {
  for (const win of windows) if (!win.isDestroyed()) win.destroy();
  const wasActive = windows.length > 0;
  windows = [];
  if (refresh && wasActive) refreshDesktopWallpaper();
}

// plans: [{ display, resolved }] — 모니터마다 각자의 배경(해상도 맞춤 포함)
function apply(settings, plans) {
  stop({ refresh: false });
  // BGM 은 여러 모니터에서 겹쳐 울리지 않도록 첫 창에서만 재생
  windows = plans.map((p, i) => createWindow(p.display, settings, queryFor(settings, p.resolved, i === 0)));
}

function setBgm(on) {
  for (const win of windows) if (!win.isDestroyed()) win.webContents.send('bgm:set', on);
}

const isActive = () => windows.length > 0;

module.exports = { apply, stop, setBgm, isActive, targetDisplays };
