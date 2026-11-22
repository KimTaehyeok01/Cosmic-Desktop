// AI 모델 파일을 받아 SHA-256 으로 검증한 뒤 저장 — 다른 파일이면 저장하지 않음, 진행률(%) 콜백 지원
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

async function fetchVerified(url, sha256, dest, onProgress) {
  if (fs.existsSync(dest)) return dest;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`AI 모델 다운로드 실패 (${res.status})`);
  const total = Number(res.headers.get('content-length')) || 0;
  const chunks = [];
  let received = 0;
  let lastPct = -2;
  for await (const chunk of res.body) {
    chunks.push(chunk);
    received += chunk.length;
    const pct = total ? Math.floor((received / total) * 100) : -1;
    if (pct !== lastPct && onProgress) onProgress(pct);
    lastPct = pct;
  }
  const buf = Buffer.concat(chunks);
  if (crypto.createHash('sha256').update(buf).digest('hex') !== sha256) {
    throw new Error('AI 모델 파일의 무결성 검증에 실패했어요');
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(`${dest}.part`, buf);
  fs.renameSync(`${dest}.part`, dest);
  return dest;
}

module.exports = { fetchVerified };
