// 런처 — 탭(배경화면·음악·설정), 50종 갤러리, 내 파일 추가·삭제, 음악 미리 듣기, 저장 후 적용
const $ = (id) => document.getElementById(id);

const TABS = {
  wallpapers: ['Wallpapers', '움직이는 배경화면을 골라 바탕화면에 적용하세요'],
  music: ['Music', '배경화면과 함께 흐를 음악을 고르세요'],
  settings: ['Settings', '모니터와 화면 크기, 움직임 효과를 설정하세요'],
};
const FILTERS = [
  ['all', '전체'],
  ['scene', '애니메이션'],
  ['spacescene', '우주 애니메이션'],
  ['space', '우주 사진'],
  ['lol', '롤 스킨'],
  ['runeterra', '롤 세계관'],
  ['ghibli', '지브리'],
  ['lib', '내 배경'],
];

// 외부 컬렉션: 그룹(챔피언·작품) → 항목(스킨·장면). groupOf 는 항목 key 가 어느 그룹 소속인지 판별
const COLLECTIONS = {
  lol: {
    label: '리그 오브 레전드 스킨', groupTag: '챔피언', itemsLabel: '스킨', search: '챔피언 검색 (예: 아리)',
    note: 'riotNote', server: '라이엇 서버', groupOf: (key) => key.split('_')[0],
  },
  runeterra: {
    label: '롤 세계관 일러스트', groupTag: '지역', itemsLabel: '일러스트', search: '지역 검색 (예: 아이오니아)',
    note: 'riotNote', server: '라이엇 서버', groupOf: (key) => key.split('.')[0],
  },
  ghibli: {
    label: '지브리 장면', groupTag: '작품', itemsLabel: '장면', search: '작품 검색 (예: 토토로)',
    note: 'ghibliNote', server: '지브리 공식 사이트', groupOf: (key) => key.replace(/\d+$/, ''),
  },
};

let state = null;
let selWall = null;
let selMusic = null;
let filter = 'all';
let toastTimer = 0;
let previews = [];
let listening = null;
const collGroups = {};
let openGroup = null;
const itemNames = {};
// 모니터마다 다른 배경 모드: picks = { 모니터 id: 배경값 }, curMon = 지금 고르는 모니터
let picks = {};
let curMon = null;

const eachMode = () => $('display').value === 'each';

const collOf = (value) => Object.keys(COLLECTIONS).find((c) => value.startsWith(`${c}:`));

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// sticky 면 다음 안내가 올 때까지 사라지지 않음 (적용 진행 표시용)
function toast(message, sticky = false) {
  const t = $('toast');
  t.textContent = message;
  t.classList.add('show');
  clearTimeout(toastTimer);
  if (!sticky) toastTimer = setTimeout(() => t.classList.remove('show'), 3500);
}

// ───────── 배경화면 ─────────
function wallpapers() {
  return [
    // NASA 블랙홀 실제 시뮬레이션 영상은 우주 애니메이션 맨 앞에
    ...state.space.filter((s) => s.video).map((s) => ({
      value: `space:${s.id}`, group: 'spacescene', tag: 'NASA 실제 영상', name: s.name, desc: s.credit, thumb: s.thumb,
    })),
    ...window.CosmicScenes.map((s) => (s.kind === 'space'
      ? { value: `scene:${s.id}`, group: 'spacescene', tag: '우주 애니메이션', name: s.name, desc: s.desc, scene: s.id }
      : { value: `scene:${s.id}`, group: 'scene', tag: '애니메이션', name: s.name, desc: s.desc, scene: s.id })),
    ...state.space.filter((s) => !s.video).map((s) => ({ value: `space:${s.id}`, group: 'space', tag: '우주 사진', name: s.name, desc: s.credit, thumb: s.thumb })),
    ...state.library.filter((l) => l.type !== 'audio').map((l) => ({
      value: `lib:${l.id}`, group: 'lib', tag: l.type === 'video' ? '영상' : '이미지', name: l.name, desc: '내 배경', thumb: l.thumb, libId: l.id,
    })),
  ];
}

function wallName(value) {
  const col = collOf(value);
  if (col) return itemNames[value] || COLLECTIONS[col].label;
  return (wallpapers().find((w) => w.value === value) || { name: '알 수 없음' }).name;
}

function renderChips() {
  const all = wallpapers();
  const chips = $('chips');
  chips.replaceChildren();
  for (const [id, label] of FILTERS) {
    let count = id === 'all' ? all.length : all.filter((w) => w.group === id).length;
    if (COLLECTIONS[id]) count = collGroups[id] ? collGroups[id].length : '';
    const chip = el('button', `chip${filter === id ? ' active' : ''}`, label);
    if (count !== '') chip.append(el('b', null, String(count)));
    chip.addEventListener('click', () => {
      filter = id;
      renderChips();
      renderGrid();
    });
    chips.appendChild(chip);
  }
}

function card(w) {
  const c = el('div', 'card');
  c.tabIndex = 0;
  c.setAttribute('role', 'button');
  c.dataset.value = w.value;
  if (w.coll) {
    c.dataset.coll = w.coll;
    c.dataset.group = w.groupId;
  }

  const thumb = el('div', 'thumb');
  if (w.scene) {
    const canvas = el('canvas');
    thumb.append(canvas);
    // 장면 미리보기는 마우스를 올렸거나 선택된 카드만 움직여 런처 CPU 사용을 줄임
    const ctl = window.runScene(canvas, w.scene, 24);
    ctl.pause();
    previews.push({ value: w.value, ctl, hover: false });
    c.addEventListener('mouseenter', () => setHover(w.value, true));
    c.addEventListener('mouseleave', () => setHover(w.value, false));
  } else if (w.thumb) {
    const img = el('img');
    img.loading = 'lazy';
    img.alt = '';
    img.src = w.thumb;
    thumb.append(img);
  } else {
    thumb.append(el('div', 'thumb-empty', '미리보기 없음'));
  }
  thumb.append(el('span', 'badge', '적용 중'), el('span', 'tag', w.tag));

  if (w.libId) {
    const del = el('button', 'del', '✕');
    del.title = '삭제';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      removeLib(w.libId, w.name);
    });
    thumb.append(del);
  }

  const meta = el('div', 'meta');
  meta.append(el('strong', null, w.name), el('span', null, w.desc));
  c.append(thumb, meta);

  const pick = () => {
    if (w.onPick) {
      w.onPick();
      return;
    }
    setSelWall(w.value);
  };
  c.addEventListener('click', pick);
  c.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      pick();
    }
  });
  return c;
}

function setHover(value, on) {
  const p = previews.find((x) => x.value === value);
  if (!p) return;
  p.hover = on;
  syncPreviews();
}

function syncPreviews() {
  for (const p of previews) {
    if (p.hover || p.value === selWall) p.ctl.play();
    else p.ctl.pause();
  }
}

function renderGrid() {
  previews.forEach((p) => p.ctl.stop());
  previews = [];
  const col = COLLECTIONS[filter];
  $('collSearch').hidden = !col;
  $('btnAddMedia').hidden = Boolean(col);
  $('nasaNote').hidden = Boolean(col);
  // 롤 스킨·롤 세계관이 같은 고지 문구를 공유하므로 문구 단위로 표시 여부를 정함
  for (const note of new Set(Object.values(COLLECTIONS).map((c) => c.note))) $(note).hidden = !(col && col.note === note);
  $('itemsWrap').hidden = !(col && openGroup && openGroup.col === filter);
  $('emptyLib').hidden = true;
  if (col) {
    $('collSearch').placeholder = col.search;
    renderCollection(filter);
    return;
  }
  const items = wallpapers().filter((w) => filter === 'all' || w.group === filter);
  $('grid').replaceChildren(...items.map(card));
  $('emptyLib').hidden = !(filter === 'lib' && items.length === 0);
  syncCards();
}

// ───────── 외부 컬렉션 (롤: 라이엇 Data Dragon / 지브리: 공식 사이트 장면 사진) ─────────
async function renderCollection(colId) {
  const col = COLLECTIONS[colId];
  if (!collGroups[colId]) {
    $('grid').replaceChildren(el('div', 'loading', `${col.groupTag} 목록을 불러오는 중…`));
    try {
      collGroups[colId] = await window.cosmic.collectionGroups(colId);
    } catch {
      $('grid').replaceChildren(el('div', 'loading', `${col.server}에 연결할 수 없어요. 인터넷 연결을 확인해 주세요.`));
      return;
    }
    renderChips();
    if (filter !== colId) return;
  }
  const q = $('collSearch').value.trim().toLowerCase();
  const groups = collGroups[colId].filter((g) => !q || g.name.toLowerCase().includes(q) || g.id.toLowerCase().includes(q));
  $('grid').replaceChildren(...groups.map((g) => card({
    value: `${colId}-group:${g.id}`, coll: colId, groupId: g.id, tag: col.groupTag, name: g.name, desc: g.desc, thumb: g.thumb,
    onPick: () => openCollectionGroup(colId, g),
  })));
  syncCards();
}

async function openCollectionGroup(colId, g) {
  const col = COLLECTIONS[colId];
  openGroup = { col: colId, id: g.id };
  $('itemsWrap').hidden = false;
  $('itemsTitle').textContent = `${g.name} ${col.itemsLabel} 불러오는 중…`;
  $('items').replaceChildren();
  let items;
  try {
    items = await window.cosmic.collectionItems(colId, g.id);
  } catch {
    $('itemsTitle').textContent = `${col.itemsLabel} 목록을 불러오지 못했어요. 인터넷 연결을 확인해 주세요.`;
    return;
  }
  if (!openGroup || openGroup.id !== g.id) return;
  for (const it of items) itemNames[`${colId}:${it.key}`] = it.name;
  $('itemsTitle').textContent = `${g.name} ${col.itemsLabel} ${items.length}개 — 골라서 저장하고 적용`;
  $('items').replaceChildren(...items.map((it) => card({
    value: `${colId}:${it.key}`, tag: it.tag, name: it.name, desc: g.name, thumb: it.thumb,
  })));
  const selCol = collOf(selWall);
  if (selCol !== colId || col.groupOf(selWall.slice(colId.length + 1)) !== g.id) setSelWall(`${colId}:${items[0].key}`);
  else syncCards();
  $('itemsWrap').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// 그룹 카드는 소속 항목이 선택·적용 중일 때 함께 표시
function inGroup(value, coll, groupId) {
  return collOf(value) === coll && COLLECTIONS[coll].groupOf(value.slice(coll.length + 1)) === groupId;
}

// 지금 고르는 모니터의 선택을 바꾸고, 모니터별 모드면 그 모니터 몫으로 기억
function setSelWall(value) {
  selWall = value;
  if (eachMode()) {
    picks[curMon] = value;
    renderMonitorBar();
  }
  syncCards();
}

function renderMonitorBar() {
  const bar = $('monitorBar');
  bar.hidden = !eachMode();
  if (bar.hidden) return;
  const primary = state.displays.find((d) => d.primary) || state.displays[0];
  if (!state.displays.some((d) => d.id === curMon)) curMon = primary.id;
  for (const d of state.displays) picks[d.id] = picks[d.id] || selWall;
  const label = el('span', null, '배경을 고를 모니터');
  bar.replaceChildren(label, ...state.displays.map((d) => {
    const btn = el('button', `monitor-btn${d.id === curMon ? ' active' : ''}`);
    btn.append(el('b', null, `${d.label}${d.primary ? ' (주)' : ''} · ${d.width}×${d.height}`), el('small', null, wallName(picks[d.id])));
    btn.addEventListener('click', () => {
      curMon = d.id;
      selWall = picks[d.id];
      renderMonitorBar();
      syncCards();
    });
    return btn;
  }));
}

// 지금 바탕화면에 적용돼 있는 배경들 (모니터별 모드면 모니터마다)
function liveValues() {
  const s = state.settings;
  return s.display === 'each' ? [s.wallpaper, ...Object.values(s.perDisplay)] : [s.wallpaper];
}

function syncCards() {
  const lives = liveValues();
  for (const c of document.querySelectorAll('.card')) {
    const { coll, group, value } = c.dataset;
    const selected = coll ? inGroup(selWall, coll, group) : value === selWall;
    const live = coll ? lives.some((v) => inGroup(v, coll, group)) : lives.includes(value);
    c.classList.toggle('selected', selected);
    c.classList.toggle('live', state.active && live);
  }
  syncPreviews();
}

// ───────── 음악 ─────────
function musics() {
  return [
    ...window.CosmicMusic.presets.map((p) => ({ value: `preset:${p.id}`, name: p.name, desc: p.desc, preset: p.id })),
    ...state.library.filter((l) => l.type === 'audio').map((l) => ({ value: `lib:${l.id}`, name: l.name, desc: '내 음악', src: l.src, libId: l.id })),
  ];
}

function musicRow(m) {
  const row = el('div', 'music-row');
  row.dataset.value = m.value;
  const play = el('button', 'play', '▶');
  play.title = '미리 듣기';
  play.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleListen(m);
  });
  const info = el('div', 'info');
  info.append(el('strong', null, m.name), el('span', null, m.desc));
  row.append(play, info, el('span', 'check', '✓'));
  if (m.libId) {
    const del = el('button', 'del', '✕');
    del.title = '삭제';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      removeLib(m.libId, m.name);
    });
    row.append(del);
  }
  row.addEventListener('click', () => {
    selMusic = m.value;
    syncMusic();
  });
  return row;
}

function renderMusic() {
  const all = musics();
  $('presetList').replaceChildren(...all.filter((m) => m.preset).map(musicRow));
  const mine = all.filter((m) => m.libId);
  $('myMusicList').replaceChildren(...mine.map(musicRow));
  $('emptyMusic').hidden = mine.length > 0;
  syncMusic();
}

function syncMusic() {
  for (const row of document.querySelectorAll('.music-row')) {
    row.classList.toggle('selected', row.dataset.value === selMusic);
    const btn = row.querySelector('.play');
    const on = listening && listening.value === row.dataset.value;
    btn.classList.toggle('on', Boolean(on));
    btn.textContent = on ? '■' : '▶';
  }
}

function stopListen() {
  if (listening) listening.stop();
  listening = null;
  syncMusic();
}

function toggleListen(m) {
  const same = listening && listening.value === m.value;
  stopListen();
  if (same) return;
  const vol = Number($('volume').value);
  if (m.preset) {
    const synth = window.CosmicMusic.start(m.preset, vol);
    listening = { value: m.value, stop: synth.stop, setVolume: synth.setVolume };
  } else {
    const audio = new Audio(m.src);
    audio.volume = vol / 100;
    audio.loop = true;
    audio.play().catch(() => toast('이 음악 파일을 재생할 수 없어요'));
    listening = { value: m.value, stop: () => audio.pause(), setVolume: (v) => { audio.volume = v / 100; } };
  }
  syncMusic();
}

// ───────── 설정 ─────────
function displayFor(value) {
  const primary = state.displays.find((d) => d.primary) || state.displays[0];
  if (value === 'primary' || value === 'all' || value === 'each') return primary;
  return state.displays.find((d) => d.id === value) || primary;
}

function fillDisplays() {
  const select = $('display');
  select.replaceChildren();
  const add = (value, text) => select.appendChild(Object.assign(el('option', null, text), { value }));
  const primary = displayFor('primary');
  add('primary', `주 모니터 (${primary.width}×${primary.height})`);
  if (state.displays.length > 1) {
    add('all', `모든 모니터에 같은 배경 (${state.displays.length}대)`);
    add('each', `모니터마다 다른 배경 (${state.displays.length}대)`);
  }
  for (const d of state.displays) add(d.id, `${d.label} · ${d.width}×${d.height}${d.primary ? ' · 주 모니터' : ''}`);
  const saved = state.settings.display;
  select.value = [...select.options].some((o) => o.value === saved) ? saved : 'primary';
}

const multiMode = () => ['all', 'each'].includes($('display').value);
const describe = (d) => `${d.width}×${d.height} · 배율 ${Math.round(d.scale * 100)}%`;

function updateDetected() {
  $('detected').textContent = multiMode()
    ? `감지된 모니터 ${state.displays.map((d) => `${d.label} ${describe(d)}`).join(' / ')}`
    : `감지된 해상도 ${describe(displayFor($('display').value))}`;
}

const sizeMode = () => document.querySelector('input[name="sizeMode"]:checked').value;

// 여러 모니터에 적용할 때는 모니터마다 크기가 달라 한 값으로 맞출 수 없으므로 자동만 허용
function syncSizeInputs() {
  const customRadio = document.querySelector('input[name="sizeMode"][value="custom"]');
  customRadio.disabled = multiMode();
  if (multiMode() && customRadio.checked) document.querySelector('input[name="sizeMode"][value="auto"]').checked = true;
  const custom = sizeMode() === 'custom';
  $('width').disabled = !custom;
  $('height').disabled = !custom;
  if (!custom) {
    const d = displayFor($('display').value);
    $('width').value = d.width;
    $('height').value = d.height;
  }
}

function fillSettings() {
  fillDisplays();
  updateDetected();
  document.querySelector(`input[name="sizeMode"][value="${state.settings.sizeMode}"]`).checked = true;
  $('width').value = state.settings.width;
  $('height').value = state.settings.height;
  syncSizeInputs();
  $('effect').replaceChildren(...window.CosmicEffects.list.map((e) => Object.assign(el('option', null, e.name), { value: e.id })));
  $('effect').value = state.settings.effect;
  $('motion').value = state.settings.motion;
  $('clock').checked = state.settings.clock;
  $('bgm').checked = state.settings.bgm;
  $('volume').value = state.settings.volume;
  $('volumeOut').textContent = state.settings.volume;
}

// ───────── 공통 ─────────
function syncStatus() {
  const s = $('status');
  const perMonitor = state.settings.display === 'each';
  s.textContent = !state.active ? '적용된 배경화면 없음'
    : perMonitor ? '적용 중 · 모니터마다 다른 배경' : `적용 중 · ${wallName(state.settings.wallpaper)}`;
  s.classList.toggle('on', state.active);
  $('btnStop').disabled = !state.active;
  syncCards();
}

function showTab(name) {
  for (const btn of document.querySelectorAll('.rail-btn')) btn.classList.toggle('active', btn.dataset.tab === name);
  for (const id of Object.keys(TABS)) $(`tab-${id}`).hidden = id !== name;
  $('tabTitle').textContent = TABS[name][0];
  $('tabDesc').textContent = TABS[name][1];
}

function collect() {
  const each = eachMode();
  const primaryId = (state.displays.find((d) => d.primary) || state.displays[0]).id;
  return {
    // 모니터별 모드에서는 주 모니터 선택을 기본 배경으로도 저장 (모니터 구성이 바뀌었을 때 대비)
    wallpaper: each ? picks[primaryId] || selWall : selWall,
    perDisplay: each ? picks : state.settings.perDisplay,
    music: selMusic,
    effect: $('effect').value,
    motion: $('motion').value,
    display: $('display').value,
    sizeMode: sizeMode(),
    width: Number($('width').value),
    height: Number($('height').value),
    clock: $('clock').checked,
    bgm: $('bgm').checked,
    volume: Number($('volume').value),
  };
}

function refreshLibraryViews() {
  renderChips();
  renderGrid();
  renderMusic();
}

async function importLib(kind) {
  const result = await window.cosmic.importLibrary(kind);
  state = { ...state, library: result.library };
  if (result.added.length && kind === 'media') {
    selWall = `lib:${result.added[result.added.length - 1]}`;
    filter = 'lib';
  }
  if (result.added.length && kind === 'audio') selMusic = `lib:${result.added[result.added.length - 1]}`;
  refreshLibraryViews();
  if (result.added.length) toast(`${result.added.length}개를 추가했어요`);
  if (result.skipped.length) toast(`추가하지 못한 파일: ${result.skipped.join(', ')}`);
}

async function removeLib(id, name) {
  if (!window.confirm(`'${name}'을(를) 라이브러리에서 삭제할까요?`)) return;
  if (listening && listening.value === `lib:${id}`) stopListen();
  state = await window.cosmic.removeLibrary(id);
  if (selWall === `lib:${id}`) selWall = state.settings.wallpaper;
  if (selMusic === `lib:${id}`) selMusic = state.settings.music;
  refreshLibraryViews();
  syncStatus();
  toast(`'${name}'을(를) 삭제했어요`);
}

function bindEvents() {
  $('btnMin').addEventListener('click', () => window.cosmic.minimize());
  $('btnClose').addEventListener('click', () => window.cosmic.close());
  for (const btn of document.querySelectorAll('.rail-btn')) btn.addEventListener('click', () => showTab(btn.dataset.tab));

  $('btnAddMedia').addEventListener('click', () => importLib('media'));
  $('collSearch').addEventListener('input', () => renderCollection(filter));

  // 해상도·모니터 구성이 바뀌면 감지된 해상도 표시만 갱신 (설정 폼에 입력 중인 값은 유지)
  window.cosmic.onDisplaysChanged(async () => {
    const fresh = await window.cosmic.getState();
    state = { ...state, displays: fresh.displays, active: fresh.active };
    const current = $('display').value;
    fillDisplays();
    if ([...$('display').options].some((o) => o.value === current)) $('display').value = current;
    updateDetected();
    syncSizeInputs();
    toast(state.active ? '모니터 변경을 감지해서 배경화면을 새 화면에 맞췄어요' : '모니터 변경을 감지했어요');
  });
  $('btnAddMusic').addEventListener('click', () => importLib('audio'));

  $('display').addEventListener('change', () => {
    updateDetected();
    syncSizeInputs();
    renderMonitorBar();
    if (eachMode()) toast('배경 탭 위쪽에서 모니터를 고른 뒤 각각 배경을 선택하세요');
  });
  for (const radio of document.querySelectorAll('input[name="sizeMode"]')) radio.addEventListener('change', syncSizeInputs);
  $('volume').addEventListener('input', () => {
    $('volumeOut').textContent = $('volume').value;
    if (listening) listening.setVolume(Number($('volume').value));
  });

  // 적용은 이미지 받기·화질 맞춤·캐릭터 인식으로 수 초(처음엔 모델 다운로드로 수십 초) 걸려서,
  // 끝날 때까지 버튼 문구와 진행 단계를 계속 보여줌
  let applying = false;
  window.cosmic.onApplyProgress((message) => {
    if (applying) toast(message, true);
  });

  $('btnApply').addEventListener('click', async () => {
    stopListen();
    applying = true;
    const btn = $('btnApply');
    btn.disabled = true;
    btn.textContent = '적용하는 중…';
    toast('적용을 준비하는 중…', true);
    try {
      state = await window.cosmic.apply(collect());
      fillSettings();
      syncStatus();
      toast(state.settings.display === 'each' ? '모니터마다 배경을 적용했어요' : `'${wallName(selWall)}' 배경을 바탕화면에 적용했어요`);
    } catch {
      toast('적용하지 못했어요. 인터넷 연결을 확인해 주세요. 기존 배경은 그대로예요');
    } finally {
      applying = false;
      btn.disabled = false;
      btn.textContent = '저장하고 적용';
    }
  });

  $('btnStop').addEventListener('click', async () => {
    state = await window.cosmic.stop();
    syncStatus();
    toast('배경화면을 껐어요. 원래 벽지로 돌아갑니다');
  });
}

(async () => {
  state = await window.cosmic.getState();
  selWall = state.settings.wallpaper;
  selMusic = state.settings.music;
  picks = { ...state.settings.perDisplay };
  curMon = (state.displays.find((d) => d.primary) || state.displays[0]).id;
  if (picks[curMon]) selWall = picks[curMon];
  showTab('wallpapers');
  renderChips();
  renderGrid();
  renderMusic();
  fillSettings();
  bindEvents();
  renderMonitorBar();
  syncStatus();
})();
