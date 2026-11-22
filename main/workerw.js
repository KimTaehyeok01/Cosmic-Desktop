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

const SMTO_NORMAL = 0x0000;
const SWP_ZORDER_ONLY = 0x0001 | 0x0002 | 0x0010; // NOSIZE | NOMOVE | NOACTIVATE
const HWND_BOTTOM = 1;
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

// 우리 창이 사라진 뒤 잔상이 남지 않도록 현재 벽지를 다시 지정해 바탕화면을 다시 그리게 함
function refreshDesktopWallpaper() {
  const buf = Buffer.alloc(520 * 2);
  if (!SystemParametersInfoW(SPI_GETDESKWALLPAPER, 520, buf, 0)) return;
  const current = buf.toString('utf16le').split('\0')[0];
  SystemParametersInfoW(SPI_SETDESKWALLPAPER, 0, Buffer.from(`${current}\0`, 'utf16le'), SPIF_UPDATE_AND_BROADCAST);
}

module.exports = { attachToDesktop, refreshDesktopWallpaper };
