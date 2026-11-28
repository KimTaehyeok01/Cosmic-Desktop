// Win32 API로 창을 바탕화면 아이콘 뒤(WorkerW/Progman) 레이어에 붙이는 모듈
const koffi = require('koffi');

const user32 = koffi.load('user32.dll');

const EnumWindowsProc = koffi.proto('bool __stdcall EnumWindowsProc(intptr_t hwnd, intptr_t lparam)');
const FindWindowW = user32.func('intptr_t __stdcall FindWindowW(str16 cls, str16 name)');
const FindWindowExW = user32.func('intptr_t __stdcall FindWindowExW(intptr_t parent, intptr_t after, str16 cls, str16 name)');
const SendMessageTimeoutW = user32.func('intptr_t __stdcall SendMessageTimeoutW(intptr_t hwnd, uint32_t msg, uintptr_t w, intptr_t l, uint32_t flags, uint32_t timeout, intptr_t result)');
const EnumWindows = user32.func('bool __stdcall EnumWindows(EnumWindowsProc *cb, intptr_t lparam)');
const SetParent = user32.func('intptr_t __stdcall SetParent(intptr_t child, intptr_t parent)');
const SetWindowPos = user32.func('bool __stdcall SetWindowPos(intptr_t hwnd, intptr_t after, int x, int y, int cx, int cy, uint32_t flags)');
const GetWindowLongPtrW = user32.func('intptr_t __stdcall GetWindowLongPtrW(intptr_t hwnd, int index)');
const SetWindowLongPtrW = user32.func('intptr_t __stdcall SetWindowLongPtrW(intptr_t hwnd, int index, intptr_t value)');
const SetLayeredWindowAttributes = user32.func('bool __stdcall SetLayeredWindowAttributes(intptr_t hwnd, uint32_t key, uint8_t alpha, uint32_t flags)');
const SystemParametersInfoW = user32.func('bool __stdcall SystemParametersInfoW(uint32_t action, uint32_t uiParam, void *pv, uint32_t winIni)');
const RECT = koffi.struct('RECT', { left: 'int', top: 'int', right: 'int', bottom: 'int' });
// GetParent 는 WS_POPUP 창이면 부모 대신 소유자(없음)를 돌려주므로 GetAncestor(GA_PARENT) 사용
const GetAncestor = user32.func('intptr_t __stdcall GetAncestor(intptr_t hwnd, uint32_t flags)');
const GetWindowRect = user32.func('bool __stdcall GetWindowRect(intptr_t hwnd, _Out_ RECT *rect)');
const POINT = koffi.struct('POINT', { x: 'int', y: 'int' });
const MONITORINFO = koffi.struct('MONITORINFO', { cbSize: 'uint32_t', rcMonitor: RECT, rcWork: RECT, dwFlags: 'uint32_t' });
const MonitorFromPoint = user32.func('intptr_t __stdcall MonitorFromPoint(POINT pt, uint32_t flags)');
const GetMonitorInfoW = user32.func('bool __stdcall GetMonitorInfoW(intptr_t monitor, _Inout_ MONITORINFO *info)');

const SMTO_NORMAL = 0x0000;
const SWP_ZORDER_ONLY = 0x0001 | 0x0002 | 0x0010; // NOSIZE | NOMOVE | NOACTIVATE
const SWP_NOZORDER = 0x0004;
const SWP_NOACTIVATE = 0x0010;
const HWND_BOTTOM = 1;
const GA_PARENT = 1;
const MONITOR_DEFAULTTONEAREST = 2;
const GWL_EXSTYLE = -20;
const WS_EX_LAYERED = 0x00080000;
const LWA_ALPHA = 0x00000002;
const SPI_GETDESKWALLPAPER = 0x0073;
const SPI_SETDESKWALLPAPER = 0x0014;
const SPIF_UPDATE_AND_BROADCAST = 0x0003;

function hwndOf(win) {
  return Number(win.getNativeWindowHandle().readBigUInt64LE(0));
}

// 0x052C 는 Explorer에게 아이콘 레이어와 배경 레이어를 분리(WorkerW 생성)하라는 비공개 메시지
function spawnWorkerW(progman) {
  SendMessageTimeoutW(progman, 0x052C, 0xD, 0x1, SMTO_NORMAL, 1000, 0);
  SendMessageTimeoutW(progman, 0x052C, 0, 0, SMTO_NORMAL, 1000, 0);
}

function findLegacyWorkerW() {
  let target = 0;
  EnumWindows((hwnd) => {
    if (FindWindowExW(hwnd, 0, 'SHELLDLL_DefView', null)) {
      target = FindWindowExW(0, hwnd, 'WorkerW', null);
    }
    return true;
  }, 0);
  return target;
}

function attachToDesktop(win) {
  const progman = FindWindowW('Progman', null);
  if (!progman) throw new Error('Progman 창을 찾지 못했습니다');
  spawnWorkerW(progman);
  const hwnd = hwndOf(win);

  // Windows 11 24H2+ : WorkerW(기본 벽지)와 아이콘(DefView)이 모두 Progman 의 자식
  const childWorkerW = FindWindowExW(progman, 0, 'WorkerW', null);
  if (childWorkerW) {
    const defView = FindWindowExW(progman, 0, 'SHELLDLL_DefView', null);
    // Progman 은 WS_EX_NOREDIRECTIONBITMAP 이라 자식이 layered 여야 합성되어 보인다
    SetWindowLongPtrW(hwnd, GWL_EXSTYLE, GetWindowLongPtrW(hwnd, GWL_EXSTYLE) | WS_EX_LAYERED);
    SetLayeredWindowAttributes(hwnd, 0, 255, LWA_ALPHA);
    SetParent(hwnd, progman);
    // 순서: 아이콘(DefView) → 우리 창 → 기본 벽지(WorkerW)
    SetWindowPos(hwnd, defView, 0, 0, 0, 0, SWP_ZORDER_ONLY);
    SetWindowPos(childWorkerW, HWND_BOTTOM, 0, 0, 0, 0, SWP_ZORDER_ONLY);
    return;
  }

  const workerW = findLegacyWorkerW();
  if (!workerW) throw new Error('WorkerW 창을 찾지 못했습니다');
  SetParent(hwnd, workerW);
}

// 붙인 뒤 위치·크기를 물리 픽셀(화면 좌표)로 지정 — 부모(Progman/WorkerW) 원점 기준으로 바꿔 넣는다.
// Electron setBounds(DIP) 는 모니터마다 배율이 다르면 자식 창 좌표를 엉뚱한 배율로 변환해 밀리거나 잘린다.
function placeOnDesktop(win, rect) {
  const hwnd = hwndOf(win);
  const parent = {};
  if (!GetWindowRect(GetAncestor(hwnd, GA_PARENT), parent)) return;
  SetWindowPos(hwnd, 0, rect.x - parent.left, rect.y - parent.top, rect.width, rect.height, SWP_NOZORDER | SWP_NOACTIVATE);
}

// 그 지점이 속한 모니터의 정확한 물리 픽셀 영역 (DIP 역변환은 125%·150% 등에서 1~2px 반올림 오차가 생김)
function monitorRectAt(x, y) {
  const info = { cbSize: koffi.sizeof(MONITORINFO) };
  if (!GetMonitorInfoW(MonitorFromPoint({ x, y }, MONITOR_DEFAULTTONEAREST), info)) return null;
  const r = info.rcMonitor;
  return { x: r.left, y: r.top, width: r.right - r.left, height: r.bottom - r.top };
}

// 우리 창이 사라진 뒤 잔상이 남지 않도록 현재 벽지를 다시 지정해 바탕화면을 다시 그리게 함
function refreshDesktopWallpaper() {
  const buf = Buffer.alloc(520 * 2);
  if (!SystemParametersInfoW(SPI_GETDESKWALLPAPER, 520, buf, 0)) return;
  const current = buf.toString('utf16le').split('\0')[0];
  SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, Buffer.from(`${current}\0`, 'utf16le'), SPIF_UPDATE_AND_BROADCAST);
}

module.exports = { attachToDesktop, placeOnDesktop, monitorRectAt, refreshDesktopWallpaper };
