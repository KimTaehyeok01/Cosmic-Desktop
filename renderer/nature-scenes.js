// 풍경 애니메이션 장면 정의 — nature-kit 으로 조립 (모두 같은 바람으로 나무·풀·입자가 함께 움직임)
(() => {
  const { compose } = window.CosmicNature;
  const scene = (id, name, desc, spec) => ({ id, name, desc, create: compose(spec) });

  const SAKURA = { leaf: '#f6b8cf', leaf2: '#f9cfe0', leaf3: '#ee9dbd', trunk: '#4a2f2a' };
  const MAPLE = { leaf: '#d9542b', leaf2: '#f08a2c', leaf3: '#b8322a', trunk: '#3a2418' };
  const GREEN = { leaf: '#3f7a3a', leaf2: '#5c9a45', leaf3: '#2e5e2e', trunk: '#3a2a1c' };

  window.CosmicKit.register([
    scene('spring-river', '벚꽃 강변', '바람에 흩날리는 벚꽃과 반짝이는 강물', {
      seed: 201,
      layers: [
        { kind: 'sky', colors: ['#8fc3ef', '#cfe4f6', '#fbe6ee'] },
        { kind: 'clouds', count: 6, y: [0.08, 0.3], alpha: 0.85, speed: 10 },
        { kind: 'ridge', y: 0.5, rough: 0.05, color: '#9fb6d6', color2: '#b9c9e0' },
        { kind: 'ridge', y: 0.56, rough: 0.03, color: '#7f9fb8' },
        { kind: 'trees', type: 'round', colors: SAKURA, size: 0.11, count: 7, x: [-0.05, 0.32], y: [0.56, 0.6] },
        { kind: 'trees', type: 'round', colors: SAKURA, size: 0.1, count: 6, x: [0.68, 1.05], y: [0.56, 0.6] },
        { kind: 'water', y: 0.6, tint: 'rgba(90,150,200,0.25)', tint2: 'rgba(40,80,130,0.55)', sparkle: '#ffffff' },
        { kind: 'trees', type: 'round', colors: SAKURA, size: 0.24, count: 2, xs: [0.04, 0.95], y: [1.02, 1.04] },
        { kind: 'particles', type: 'petals', count: 90, colors: ['#ffc6da', '#ffd9e6', '#f7a8c6'] },
      ],
    }),
    scene('rapeseed-field', '유채꽃 들판', '노란 꽃물결 위로 흐르는 구름', {
      seed: 202,
      layers: [
        { kind: 'sky', colors: ['#5ea8e6', '#a9d3f3', '#e9f4fb'] },
        { kind: 'clouds', count: 7, y: [0.08, 0.35], alpha: 0.9, speed: 14, scale: 1.2 },
        { kind: 'ridge', y: 0.55, rough: 0.07, color: '#6f97b8', peaks: 2 },
        { kind: 'ridge', y: 0.6, rough: 0.03, color: '#7aa25a' },
        { kind: 'trees', type: 'round', colors: GREEN, size: 0.07, count: 3, xs: [0.2, 0.62, 0.8], y: [0.6, 0.62] },
        { kind: 'grass', y: 0.62, h: 0.06, color: '#6c9a3c', color2: '#88b04a', ground: '#7aa245', flowers: ['#f7d53a', '#ffe45e'], density: 0.6 },
        { kind: 'grass', y: 0.78, h: 0.12, color: '#5f8f34', color2: '#7aa83f', ground: '#6e9b3a', flowers: ['#f7d53a', '#ffe45e', '#f5c61f'], density: 0.9 },
        { kind: 'grass', y: 1, h: 0.2, color: '#4f7f2c', color2: '#6a9a35', flowers: ['#f7d53a', '#ffe45e'], density: 1.1 },
        { kind: 'particles', type: 'birds', count: 5, region: [0.1, 0.3] },
      ],
    }),
    scene('summer-sea', '여름 바다', '눈부신 햇살과 야자수, 반짝이는 파도', {
      seed: 203,
      layers: [
        { kind: 'sky', colors: ['#2f86d6', '#7fc0ee', '#d8eefa'] },
        { kind: 'orb', x: 0.72, y: 0.2, r: 0.035, color: '#fffbe8', glow: '#fff3c0', glowA: 0.6 },
        { kind: 'clouds', count: 6, y: [0.15, 0.4], alpha: 0.95, speed: 9, scale: 1.3 },
        { kind: 'ridge', y: 0.54, rough: 0.015, color: '#4e86a8' },
        { kind: 'water', y: 0.55, tint: 'rgba(30,140,190,0.45)', tint2: 'rgba(10,70,120,0.7)', sparkle: '#ffffff', ripple: 1.4 },
        { kind: 'fill', y: 0.9, color: '#e9d7a8' },
        { kind: 'trees', type: 'palm', colors: { leaf: '#2f6b3a', trunk: '#5a4027' }, size: 0.22, count: 3, xs: [0.82, 0.92, 1.02], y: [0.95, 0.98] },
        { kind: 'particles', type: 'birds', count: 4, region: [0.15, 0.35], color: 'rgba(60,60,70,0.7)' },
      ],
    }),
    scene('rain-field', '소나기 들판', '번개가 치는 하늘과 쏟아지는 비', {
      seed: 204, wind: 1.4,
      layers: [
        { kind: 'sky', colors: ['#2c333d', '#4a535e', '#6b7480'] },
        { kind: 'clouds', count: 9, y: [0.02, 0.3], alpha: 0.7, speed: 25, color: '#5a626d', scale: 1.5 },
        { kind: 'lightning', ground: 0.6 },
        { kind: 'ridge', y: 0.58, rough: 0.05, color: '#3d4a45' },
        { kind: 'trees', type: 'round', colors: { leaf: '#2c4a32', leaf2: '#355a3a', leaf3: '#244029', trunk: '#1e1a16' }, size: 0.09, count: 4, xs: [0.1, 0.35, 0.6, 0.88], y: [0.6, 0.62], sway: 0.09 },
        { kind: 'grass', y: 0.75, h: 0.1, color: '#3b5a35', color2: '#4a6b3e', ground: '#34502f', density: 0.8 },
        { kind: 'grass', y: 1, h: 0.2, color: '#2e4a2a', color2: '#3d5e35', density: 1 },
        { kind: 'fog', y: [0.5, 0.7], alpha: 0.35, color: '#9aa3ad' },
        { kind: 'particles', type: 'rain', count: 500 },
      ],
    }),
    scene('autumn-forest', '단풍 숲', '빛 내림 사이로 떨어지는 단풍잎', {
      seed: 205,
      layers: [
        { kind: 'sky', colors: ['#f2c38a', '#f6dcb4', '#f9ead2'] },
        { kind: 'trees', type: 'round', colors: { leaf: '#c98b5a', leaf2: '#d9a06a', leaf3: '#b97b4e', trunk: '#7a5a44' }, size: 0.12, count: 12, y: [0.5, 0.55], shade: 0.6 },
        { kind: 'fill', y: 0.7, color: '#9a5a30' },
        { kind: 'trees', type: 'round', colors: MAPLE, size: 0.17, count: 8, y: [0.72, 0.8] },
        { kind: 'rays', x: 0.45, count: 7, alpha: 0.1, tilt: 0.12 },
        { kind: 'grass', y: 0.86, h: 0.05, color: '#a35a2a', color2: '#c27a35', ground: '#8a4a26', density: 0.6 },
        { kind: 'trees', type: 'round', colors: MAPLE, size: 0.3, count: 2, xs: [0.02, 0.98], y: [1.04, 1.06] },
        { kind: 'particles', type: 'leaves', count: 70, colors: ['#e0562a', '#f2952e', '#c9302a', '#f5b942'] },
      ],
    }),
    scene('snow-pine', '눈 내리는 소나무 숲', '조용히 눈이 쌓이는 겨울밤 숲', {
      seed: 206, wind: 0.6,
      layers: [
        { kind: 'sky', colors: ['#16213a', '#2c3d5e', '#51658a'] },
        { kind: 'orb', x: 0.25, y: 0.18, r: 0.025, color: '#f4f6ff', glow: '#b8c8ff', moon: true, glowA: 0.35 },
        { kind: 'ridge', y: 0.48, rough: 0.09, color: '#3c4f73', peaks: 3, snow: true },
        { kind: 'trees', type: 'pine', colors: { leaf: '#24344c', leaf2: '#2b3d57', snow: true }, size: 0.06, count: 18, y: [0.6, 0.64] },
        { kind: 'fill', y: 0.64, color: '#c9d4e8' },
        { kind: 'trees', type: 'pine', colors: { leaf: '#1a2638', leaf2: '#213049', snow: true }, size: 0.11, count: 9, y: [0.8, 0.86] },
        { kind: 'fog', y: [0.55, 0.7], alpha: 0.3, color: '#c4d0e6' },
        { kind: 'particles', type: 'snow', count: 220 },
      ],
    }),
    scene('desert-sunset', '사막 노을', '모래 언덕 너머로 지는 해', {
      seed: 207,
      layers: [
        { kind: 'sky', colors: ['#3b2a5c', '#c4567a', '#f39a5a', '#f8cf7a'] },
        { kind: 'orb', x: 0.55, y: 0.56, r: 0.06, color: '#ffe3a8', glow: '#ff9a50', glowA: 0.6 },
        { kind: 'clouds', count: 5, y: [0.12, 0.32], alpha: 0.45, color: '#f7a8a0', speed: 18 },
        { kind: 'ridge', y: 0.62, rough: 0.05, color: '#b0603e', color2: '#8a4a33' },
        { kind: 'ridge', y: 0.72, rough: 0.06, color: '#d0814a', color2: '#9a5634' },
        { kind: 'ridge', y: 0.88, rough: 0.07, color: '#e09a58', color2: '#a8603a' },
        { kind: 'particles', type: 'dust', count: 160, colors: ['#ffd9a0', '#ffe8c0'], region: [0.55, 1] },
        { kind: 'particles', type: 'birds', count: 3, region: [0.25, 0.4], color: 'rgba(40,20,30,0.8)' },
      ],
    }),
    scene('meadow-wind', '바람 부는 초원', '물결치는 풀밭과 흘러가는 구름', {
      seed: 208, wind: 1.5,
      layers: [
        { kind: 'sky', colors: ['#6aa9de', '#b4d6f0', '#eef6fb'] },
        { kind: 'clouds', count: 8, y: [0.05, 0.4], alpha: 0.95, speed: 30, scale: 1.4 },
        { kind: 'ridge', y: 0.6, rough: 0.04, color: '#8cb06a' },
        { kind: 'trees', type: 'round', colors: GREEN, size: 0.16, count: 1, xs: [0.7], y: [0.66, 0.66], sway: 0.08 },
        { kind: 'grass', y: 0.72, h: 0.1, color: '#6f9c45', color2: '#8db455', ground: '#7aa64a', density: 0.9, flowers: ['#ffffff', '#f3e36a'] },
        { kind: 'grass', y: 0.86, h: 0.14, color: '#5f8d3a', color2: '#7aa848', ground: '#6a9940', density: 1 },
        { kind: 'grass', y: 1, h: 0.22, color: '#4c7a2e', color2: '#68973b', density: 1.2, flowers: ['#ffffff', '#c9a0f0'] },
        { kind: 'particles', type: 'dust', count: 30, colors: ['#ffffff'] },
      ],
    }),
    scene('dawn-lake', '새벽 호수', '물안개가 흐르는 고요한 호수', {
      seed: 209, wind: 0.5,
      layers: [
        { kind: 'sky', colors: ['#7b8fbf', '#d6b8c8', '#f6d8c0'] },
        { kind: 'orb', x: 0.6, y: 0.47, r: 0.03, color: '#fff2dc', glow: '#ffc9a0', glowA: 0.45 },
        { kind: 'ridge', y: 0.4, rough: 0.08, color: '#8c8fb5', peaks: 2 },
        { kind: 'ridge', y: 0.46, rough: 0.05, color: '#6d7199' },
        { kind: 'trees', type: 'pine', colors: { leaf: '#3c4566', leaf2: '#434d70' }, size: 0.04, count: 30, y: [0.5, 0.52] },
        { kind: 'water', y: 0.52, tint: 'rgba(120,130,170,0.15)', tint2: 'rgba(40,50,80,0.5)', ripple: 0.5, sparkle: '#fff2dc' },
        { kind: 'fog', y: [0.46, 0.62], alpha: 0.55, color: '#f0e4ea', count: 10 },
        { kind: 'particles', type: 'birds', count: 4, region: [0.2, 0.35], color: 'rgba(50,50,70,0.7)' },
      ],
    }),
    scene('firefly-paddy', '반딧불 논', '달빛 비친 논 위를 떠다니는 반딧불', {
      seed: 210, wind: 0.4,
      layers: [
        { kind: 'sky', colors: ['#0c1430', '#1d2a55', '#3a3f6e'] },
        { kind: 'stars', density: 2500, maxY: 0.5 },
        { kind: 'orb', x: 0.78, y: 0.2, r: 0.028, color: '#fffbe8', glow: '#d8e0ff', moon: true, glowA: 0.4 },
        { kind: 'ridge', y: 0.48, rough: 0.07, color: '#1a2142', peaks: 2 },
        { kind: 'trees', type: 'round', colors: { leaf: '#111a2e', leaf2: '#151f36', leaf3: '#0e1626', trunk: '#0b0f1a' }, size: 0.06, count: 10, y: [0.52, 0.54] },
        { kind: 'water', y: 0.55, tint: 'rgba(20,30,70,0.25)', tint2: 'rgba(5,8,20,0.6)', ripple: 0.4 },
        { kind: 'grass', y: 0.75, h: 0.08, color: '#1a3a2a', color2: '#234a33', density: 0.5 },
        { kind: 'grass', y: 1, h: 0.18, color: '#122a1e', color2: '#1a3626', density: 1 },
        { kind: 'particles', type: 'fireflies', count: 60, colors: ['#d8ff8a', '#f6ffb0'], region: [0.4, 1] },
      ],
    }),
  ]);
})();
