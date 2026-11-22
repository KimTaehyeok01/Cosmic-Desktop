// SVG 원본으로 앱 아이콘(app.png, app.ico)을 생성하는 스크립트 — `npm run icon` (Electron으로 실행)
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');

const SIZES = [16, 24, 32, 48, 64, 128, 256];
const OUT_DIR = path.join(__dirname, '..', 'assets', 'icon');

const sparkle = (x, y, s) =>
  `<path d="M${x} ${y - s} Q${x} ${y} ${x + s} ${y} Q${x} ${y} ${x} ${y + s} Q${x} ${y} ${x - s} ${y} Q${x} ${y} ${x} ${y - s}Z" fill="#fff"/>`;

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
<defs>
  <radialGradient id="bg" cx="40%" cy="35%" r="75%">
    <stop offset="0" stop-color="#6a3fd8"/><stop offset="0.55" stop-color="#25106a"/><stop offset="1" stop-color="#07031c"/>
  </radialGradient>
  <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1">
    <stop offset="0" stop-color="#f6e8ff"/><stop offset="0.5" stop-color="#a57bff"/><stop offset="1" stop-color="#4b6dff"/>
  </linearGradient>
  <radialGradient id="planet" cx="35%" cy="30%" r="80%">
    <stop offset="0" stop-color="#ffd6f5"/><stop offset="0.45" stop-color="#c06bff"/><stop offset="1" stop-color="#3a1a8a"/>
  </radialGradient>
  <radialGradient id="glow">
    <stop offset="0" stop-color="#c9a8ff" stop-opacity="0.75"/><stop offset="1" stop-color="#c9a8ff" stop-opacity="0"/>
  </radialGradient>
  <clipPath id="front"><rect x="0" y="134" width="256" height="122"/></clipPath>
</defs>
<circle cx="128" cy="128" r="122" fill="url(#bg)"/>
<circle cx="128" cy="128" r="117" fill="none" stroke="url(#rim)" stroke-width="9"/>
<circle cx="128" cy="128" r="80" fill="url(#glow)"/>
<g transform="rotate(-18 128 134)">
  <ellipse cx="128" cy="134" rx="86" ry="24" fill="none" stroke="#e9d6ff" stroke-opacity="0.5" stroke-width="8"/>
</g>
<circle cx="128" cy="128" r="48" fill="url(#planet)"/>
<g transform="rotate(-18 128 134)">
  <ellipse cx="128" cy="134" rx="86" ry="24" fill="none" stroke="#f8efff" stroke-width="8" clip-path="url(#front)"/>
</g>
${sparkle(66, 70, 13)}${sparkle(192, 64, 9)}${sparkle(194, 192, 7)}${sparkle(72, 188, 6)}
</svg>`;

function renderInPage(svg, sizes) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve(sizes.map((s) => {
        const c = document.createElement('canvas');
        c.width = s;
        c.height = s;
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, 0, 0, s, s);
        return c.toDataURL('image/png').split(',')[1];
      }));
    };
    img.onerror = () => reject(new Error('SVG 로드 실패'));
    img.src = `data:image/svg+xml;base64,${btoa(svg)}`;
  });
}

// PNG 데이터를 그대로 담는 ICO 컨테이너 (Windows Vista 이상 지원)
function buildIco(pngs) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);

  const entries = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, data } of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    entries.push(e);
    offset += data.length;
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('data:text/html,<html><body></body></html>');
  const base64s = await win.webContents.executeJavaScript(
    `(${renderInPage.toString()})(${JSON.stringify(SVG)}, ${JSON.stringify(SIZES)})`,
  );

  const pngs = base64s.map((b, i) => ({ size: SIZES[i], data: Buffer.from(b, 'base64') }));
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'app.svg'), SVG);
  fs.writeFileSync(path.join(OUT_DIR, 'app.png'), pngs.find((p) => p.size === 256).data);
  fs.writeFileSync(path.join(OUT_DIR, 'app.ico'), buildIco(pngs));
  console.log(`아이콘 생성 완료 → ${OUT_DIR}`);
  app.quit();
});
