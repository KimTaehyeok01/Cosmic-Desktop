// 배경화면 창 렌더러 — 장면 재생 또는 사진(천천히 줌·이동)·영상 위에 효과, 시계, 배경음악
const params = new URLSearchParams(window.location.search);
const $ = (id) => document.getElementById(id);
const TAU = Math.PI * 2;

const effectFor = (source) => {
  const chosen = params.get('effect');
  return chosen === 'auto' ? window.CosmicEffects.autoPick(source) : chosen;
};

// 사진이 화면을 항상 덮은 채로 60초 주기로 살짝 확대·축소되고 천천히 흐르도록 그림
// 확대 폭이 크면 저해상도 원본이 흐려지므로 3~6% 로 제한
function drawKenBurns(ctx, img, W, H, t) {
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const base = Math.max(W / img.naturalWidth, H / img.naturalHeight);
  const scale = base * (1.03 + 0.03 * (0.5 - 0.5 * Math.cos((t / 60000) * TAU)));
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  const px = 0.5 * Math.sin((t / 47000) * TAU);
  const py = 0.5 * Math.cos((t / 61000) * TAU);
  ctx.drawImage(img, (W - dw) / 2 + px * (dw - W), (H - dh) / 2 + py * (dh - H), dw, dh);
}

const loadImage = (src) => new Promise((resolve, reject) => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = reject;
  img.src = src;
});

// 우선순위: 리그(지정 부위만 손 흔들기·머리카락 바람) > 마스크(살아있는 일러스트) > 카메라 이동
async function startImage(src, maskSrc, rigSrc) {
  const img = await loadImage(src);
  const rig = rigSrc ? await window.CosmicRig.load(rigSrc).catch(() => null) : null;
  const mask = !rig && maskSrc ? await loadImage(maskSrc).catch(() => null) : null;
  const effect = effectFor(img);
  window.runCanvas($('stage'), (ctx, W, H) => {
    const fx = rig && rig.ownsEffects ? null : window.CosmicEffects.create(effect, W, H);
    const motion = (rig && rig(ctx, W, H))
      || (mask && window.CosmicLiving.create(ctx, W, H, img, mask));
    return (t) => {
      if (motion) motion(t);
      else drawKenBurns(ctx, img, W, H, t);
      if (fx) fx(ctx, t);
    };
  }, 30);
}

function startVideo(src) {
  const video = $('video');
  video.hidden = false;
  video.addEventListener('loadeddata', () => {
    const effect = effectFor(video);
    window.runCanvas($('stage'), (ctx, W, H) => {
      const fx = window.CosmicEffects.create(effect, W, H);
      return (t) => {
        ctx.clearRect(0, 0, W, H);
        if (fx) fx(ctx, t);
      };
    }, 30);
  }, { once: true });
  video.src = src;
  video.play().catch(() => {});
}

const kind = params.get('kind');
if (kind === 'image') startImage(params.get('src'), params.get('mask'), params.get('rig'));
else if (kind === 'video') startVideo(params.get('src'));
else window.runScene($('stage'), params.get('scene'), 30);

// ── 시계 ──
const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];
const pad2 = (n) => String(n).padStart(2, '0');
if (params.get('clock') === '1') {
  const tick = () => {
    const now = new Date();
    $('time').textContent = `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
    $('date').textContent = `${now.getFullYear()}.${pad2(now.getMonth() + 1)}.${pad2(now.getDate())} ${WEEKDAYS[now.getDay()]}요일`;
  };
  tick();
  setInterval(tick, 1000);
} else {
  $('clock').hidden = true;
}

// ── 배경음악: 내 음악 파일이면 <audio>, 아니면 내장 앰비언트 합성 ──
const volume = Number(params.get('volume')) || 0;
let synth = null;

function musicOn() {
  const src = params.get('musicSrc');
  if (src) {
    const audio = $('bgm');
    audio.volume = volume / 100;
    if (!audio.src) audio.src = src;
    audio.play().catch(() => {});
  } else if (!synth) {
    synth = window.CosmicMusic.start(params.get('preset'), volume);
  }
}

function musicOff() {
  $('bgm').pause();
  if (synth) {
    synth.stop();
    synth = null;
  }
}

// 여러 모니터에서 음악이 겹치지 않도록 음악 담당 창(owner)만 반응
if (params.get('owner') === '1') {
  if (params.get('bgm') === '1') musicOn();
  window.cosmic.onBgmSet((on) => (on ? musicOn() : musicOff()));
}
