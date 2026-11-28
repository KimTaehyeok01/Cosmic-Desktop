// 선택한 모니터마다 배경화면 창을 만들어 바탕화면 레이어에 붙이고, 끄기·BGM 신호를 관리
const { BrowserWindow, screen } = require('electron');
const path = require('path');
const { attachToDesktop, placeOnDesktop, monitorRectAt, refreshDesktopWallpaper } = require('./workerw');

const ROOT = path.join(__dirname, '..');
let windows = [];

function targetDisplays(choice) {
  const primary = screen.getPrimaryDisplay();
  if (choice === 'all' || choice === 'each') return screen.getAllDisplays();
  if (choice === 'primary') return [primary];
  const match = screen.getAllDisplays().find((d) => String(d.id) === choice);
  return [match || primary];
}

// 모니터의 물리 픽셀 영역(화면 좌표). 배율이 섞인 다중 모니터에선 DIP 좌표 차이가 물리 좌표 차이와 달라
// DIP 로 계산하면 창이 밀리거나 잘리므로 물리 픽셀로 계산한다 (직접 입력 모드는 입력값 = 물리 픽셀)
// 직접 입력 크기는 모니터 한 대에 적용할 때만 쓴다. 여러 대면 크기가 서로 달라 한 값으로 맞출 수 없으므로 모니터마다 자동
const usesCustomSize = (settings) => settings.sizeMode === 'custom' && settings.display !== 'all' && settings.display !== 'each';

function physicalRectFor(display, settings) {
  const approx = screen.dipToScreenRect(null, display.bounds);
  const center = { x: approx.x + Math.floor(approx.width / 2), y: approx.y + Math.floor(approx.height / 2) };
  const rect = monitorRectAt(center.x, center.y) || approx;
  if (!usesCustomSize(settings)) return rect;
  return { ...rect, width: settings.width, height: settings.height };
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
  const rect = physicalRectFor(display, settings);
  const win = new BrowserWindow({
    x: display.bounds.x,
    y: display.bounds.y,
    width: display.bounds.width,
    height: display.bounds.height,
    frame: false,
    thickFrame: false,
    show: false,
    // resizable:false 면 Electron 이 크기 제한(DIP)을 걸어 SetWindowPos 물리 크기를 깎는다(125% 화면에서 1536x915).
    // 테두리가 없고 바탕화면 레이어라 사용자가 크기를 바꿀 수 없으므로 막을 필요도 없다
    resizable: true,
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
    // 주입 직후엔 Chromium 이 크기를 되돌릴 수 있어 잠시 뒤 물리 픽셀로 맞춤 (thickFrame:false 라 그대로 유지됨)
    setTimeout(() => { if (!win.isDestroyed()) placeOnDesktop(win, rect); }, 300);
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

module.exports = { apply, stop, setBgm, isActive, targetDisplays, usesCustomSize };
