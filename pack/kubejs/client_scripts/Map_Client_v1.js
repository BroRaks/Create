// kubejs/client_scripts/Map_Client_v1.js
// 인벤토리 사이드바형 전용 지도 (Map v1) — 모노 다크 글래스 (map_glass · RS-A / PF-C / AT-B v2)
// 필요: kubejs/startup_scripts/Map_Shared_v1.js + kubejs/server_scripts/Map_Server_v1.js
//
//  2027-01-02 모노 다크 글래스 리뉴얼 — 남아 있던 양피지 틀·버튼·독을 버리고
//    반투명 옵시디언 유리 + 1px 흰 하이라이트 보더 + Phosphor 글리프(에메랄드 활성 · 골드 포인트)로 통일.
//    · 텍스처 assets/kubejs/textures/gui/map_glass/ (MG · 9-slice + 글로우 + 아이콘 아틀라스)
//      없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백(검정 뭉개짐 방지).
//    · 모든 blit 은 rawBlit 하나를 거친다 — RenderSystem.enableBlend / defaultBlendFunc /
//      setShaderColor(1,1,1,1) → 틴트 → g.blit → finally 복원.
//    · 패킷·지형/Xaero 타일·마커·웨이포인트·줌·드래그·토글·탭 전환 동작은 그대로.
//
//  형락님 요청: "인벤토리에 지도 누르면 전체화면되는 그 지도 말고 따로 인벤텝처럼
//              사이드 버튼있으면서 지도가 안에서 켜지게 하는 js"
//
//  · 왼쪽 9탭 사이드바는 차원별 탭(MenuCore.tabsForDim · 생활 7탭 / 모험·보스 8탭) —
//    '메뉴' 탭이 활성(에메랄드)이고, 다른 탭을 누르면 Life 의 탭 전환
//    (global.MapCore.cli.tapTab)을 그대로 불러 인벤토리·상점·거래소·우편함·생활·파티·출석·랭킹으로 넘어간다.
//  · 오른쪽 카드 안에서 지도가 열린다 (전체화면 Xaero 아님):
//      상단 바 — 월드 지도 · 차원 · 내 좌표 · 방향 · 줌 -/+ · 내 위치로 · 전체 지도(Xaero)
//      중앙    — 지형 캔버스 (드래그 이동 · 휠 확대/축소 · 호버 좌표 · 내 위치 화살표 ·
//                다른 플레이어/파티원 마커 · 웨이포인트(스폰·사망·침대) · 청크 격자 토글)
//      오른쪽  — 커서 위치 카드 + 플레이어/웨이포인트 목록 · 범례
//      하단    — 격자 / 플레이어 / 웨이포인트 토글 · 조작 안내 · 닫기
//  · 지형은 서버가 보낸 64x64칸(RGB555)을 NativeImage 동적 텍스처로 구워 blit 한다
//    (4천 개 fill 대신 1번의 blit). 텍스처 생성이 실패하면 보이는 칸만 fill 로 그린다.
//  · 그 위에 Xaero's World Map 이 GPU 에 올려 둔 리프 타일(64x64px = 64x64블록 ·
//    1블록 = 1픽셀)을 glGetTexImage 로 되읽어 우리 동적 텍스처에 복사한 뒤 바닐라 blit 으로
//    덧그려 선명한 Xaero 지도를 보여 준다. Xaero 타일이 아직 없는 곳은 아래 깔린 서버/로컬 지형이 그대로 보인다.
//    (왜 CPU 버퍼(getDirectColorBuffer)가 아니라 GL 되읽기인지 · 왜 GuiMap 자체는 못 넣는지는 아래 XR 블록 주석)
//  · 데이터 갱신: maptab:req { act:'open'|'view', cx, cz } → maptab:state.
//    드래그로 지도 밖까지 나가면 0.7초 간격으로 보던 중심 청크를 다시 요청한다.
// ※ 이 파일을 바꾸면 게임을 "재시작"해야 적용됩니다.
(() => {
  var M = global.MapCore
  if (!M) {
    console.error('[지도] kubejs/startup_scripts/Map_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var McInventoryScreen = null
  try { McInventoryScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen') } catch (e0) { McInventoryScreen = null }
  var mc = McMinecraft.getInstance()
  var logTag = '[지도] '

  // ── 모노 다크 글래스 팔레트 (RS-A · PF-C · AT-B v2 · party_glass 와 같은 값) ──
  var S = {
    ink: (0xFFF2F5FA | 0), inkSoft: (0xFFAEB8C6 | 0), inkFaint: (0xFF7C8796 | 0), inkGold: (0xFFF0C878 | 0),
    offwhite: (0xFFF5F7FA | 0), cream: (0xFFF5F7FA | 0),
    paper: (0xCC12161E | 0), paperHi: (0xCC1B222D | 0), paper2: (0xCC0F1218 | 0), paperDk: (0xCC0C0F15 | 0),
    wood: (0xD90E1219 | 0), paperEdge: (0x38FFFFFF | 0),
    brass: (0xFF133328 | 0), brassHi: (0xFF1C4A3B | 0), brassDk: (0xFF6EE7B7 | 0),
    emerald: (0xFF34D399 | 0), emeraldHi: (0xFF6EE7B7 | 0), emeraldDk: (0xFF6EE7B7 | 0),
    sage: (0xFF34D399 | 0), sageHi: (0xFF6EE7B7 | 0), sageDk: (0xFF0E3A2C | 0),
    ruby: (0xFFFF7A70 | 0), rubyHi: (0xFFFFA8A0 | 0),
    gold: (0xFFF0C878 | 0), goldHi: (0xFFFFE4A5 | 0), goldDk: (0xFF8A6A2C | 0)
  }
  // 지도 전용 색 — 짙은 옵시디언 판 위 에메랄드(파티) · 스카이(다른 플레이어) · 골드(웨이포인트)
  var MAPC = {
    bg: (0xFF0A0C11 | 0),
    unknown: (0xFF12151C | 0),
    grid: (0x22FFFFFF | 0),
    gridHi: (0x44FFFFFF | 0),
    player: (0xFFF5F7FA | 0),
    edge: (0xF205080C | 0),
    other: (0xFF7CC8FF | 0),
    otherHi: (0xFFD0ECFF | 0),
    party: (0xFF34D399 | 0),
    partyHi: (0xFFB8F5DC | 0),
    marker: (0xFFF0C878 | 0),
    markerHi: (0xFFFFE9BE | 0),
    hover: (0xCCFFFFFF | 0),
    sep: (0x1EFFFFFF | 0),
    lane: (0x22000000 | 0)
  }
  var G = M.GRID

  // ══════════════════════════════════════════════
  // 텍스처 — kubejs/assets/kubejs/textures/gui/map_glass/ (MG «모노 다크 글래스»)
  //   size = 실제 PNG px · corner = 9조각 모서리 논리 px (텍스처 한 변 = 4×corner px = 2×corner 논리)
  //   map_glass_art/build_textures.py · RRPG_Map_Client_v1.js 와 같은 값
  // ══════════════════════════════════════════════
  var MG = 'textures/gui/map_glass/'
  var TEXDEF = {
    win9: { path: MG + 'win9.png', size: [56, 56], corner: 14 },
    shadow9: { path: MG + 'shadow9.png', size: [56, 56], corner: 14 },
    well: { path: MG + 'well.png', size: [40, 40], corner: 10 },
    card: { path: MG + 'card.png', size: [28, 28], corner: 7 },
    chip: { path: MG + 'chip.png', size: [28, 28], corner: 7 },
    btn: { path: MG + 'btn.png', size: [24, 24], corner: 6 },
    btnHover: { path: MG + 'btnhover.png', size: [24, 24], corner: 6 },
    btnPrimary: { path: MG + 'btnprimary.png', size: [24, 24], corner: 6 },
    btnPrimaryHover: { path: MG + 'btnprimaryhover.png', size: [24, 24], corner: 6 },
    btnOff: { path: MG + 'btnoff.png', size: [24, 24], corner: 6 },
    closeC: { path: MG + 'closec.png', size: [36, 36], corner: 9 },
    closeCHov: { path: MG + 'closechov.png', size: [36, 36], corner: 9 },
    tabOn: { path: MG + 'tabon.png', size: [28, 28], corner: 7 },
    tabOff: { path: MG + 'taboff.png', size: [28, 28], corner: 7 },
    tabHov: { path: MG + 'tabhov.png', size: [28, 28], corner: 7 },
    glow: { path: MG + 'glow.png', size: [128, 128], corner: 0 },
    icons: { path: MG + 'icons.png', size: [1024, 64], corner: 0 }
  }
  // icons.png 칸 순서 — build_textures.py 의 ICONS 와 같아야 한다 (16칸 × 64px)
  var ICON_IDX = {
    user: 0, chart: 1, sparkle: 2, plant: 3, storefront: 4,
    fish: 5, users: 6, book: 7, grid: 8,
    map: 9, x: 10, pin: 11, flag: 12, locate: 13, plus: 14, minus: 15
  }
  var ICON_CELL = 64
  var ICON_N = 16
  // 왼쪽 독 글리프 — MenuCore 탭 id → icons.png 이름 (party_glass · exchange_glass · PF-C 와 같은 배정)
  var DOCK_ICON = {
    character: 'user', stats: 'chart', skill: 'sparkle', life: 'plant',
    shop: 'storefront', adventureshop: 'storefront', fishing: 'fish',
    party: 'users', codex: 'book', menu: 'grid'
  }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS) { RenderSysCls = null }

  // ══════════════════════════════════════════════
  // 창 배치 (GUI 단위 · Life_Client_v18 수첩과 같은 520x302 카드)
  // ══════════════════════════════════════════════
  var WIN_W = 520
  var WIN_H = 302
  var TAB_W = 48
  var TAB_H = 28
  var TAB_GAP = 2
  var TAB_STEP = TAB_H + TAB_GAP
  var TAB_COUNT = 7
  var TAB_STRIP_H = (9 - 1) * TAB_STEP + TAB_H   // 9탭 최대 기준(차원별 7 또는 8)
  // 2026-12-20 형락님: 위 6탭은 창 맨 위에서 시작 · '메뉴' 탭 1개만 창 맨 아래 고정
  var DOCK_TOP = 14
  var DOCK_BOTTOM = 14
  var DOCK_MENU_Y = WIN_H - DOCK_BOTTOM - TAB_H           // 302 → 260
  var MAPX = 10
  var MAPY = 36
  var MAPW = 352
  var MAPH = 228
  var PANX = 368
  var PANY = 36
  var PANW = 142
  var PANH = 228
  var BAR_Y = 272
  // 줌 단계 — 블록당 픽셀 수. ZOOMS[0] 은 16청크(256블록)가 캔버스 높이 228px 에 딱 맞는 배율
  var ZOOMS = [0.890625, 1.336, 2.0, 3.0, 4.5]
  var ZOOM_DEFAULT = 1

  // 2026-12-29 — 사이드 독 탭을 차원별로 통일 (생활 7탭 · 모험/보스 7탭). 고정 TABS 대신 global.MenuCore.tabsForDim(dimIdNow())
  //   차원 읽기 3중 안전화: ① mc.level.dimension() ② mc.player.level().dimension() ③ Client.level + 'namespace:path' 정규화
  //   ('ResourceKey[minecraft:dimension / kubejs:rrpg]' 표기도 kubejs:rrpg 로 뽑는다)
  var SIDE_BASE_TABS = [
    { id: 'character', label: '캐릭터', glyph: 'knight' },
    { id: 'stats', label: '능력치', glyph: 'crest' },
    { id: 'skill', label: '스킬', glyph: 'skill' },
    { id: 'life', label: '생활', glyph: 'sprout' },
    { id: 'shop', label: '상점', glyph: 'coinbag' },
    { id: 'fishing', label: '낚시', glyph: 'fishing' },
    { id: 'party', label: '파티', glyph: 'party' },
    { id: 'codex', label: '도감', glyph: 'book' },
    { id: 'menu', label: '메뉴', glyph: 'gear' }
  ]
  function dimNorm(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var m = s.match(/[a-z0-9_.-]+:[a-z0-9_\/.-]+/g)
    return (m && m.length > 0) ? m[m.length - 1] : ''
  }
  function dimReadOf(lv) {
    if (!lv) return ''
    var out = ''
    try {
      var d = lv.dimension
      if (typeof d === 'function') {
        try { var k = d(); if (k) { try { out = dimNorm(k.location()) } catch (eL) { out = '' } if (!out) out = dimNorm(k) } } catch (eD) {}
      } else if (d) {
        try { out = dimNorm(d.location()) } catch (eL2) { out = '' }
        if (!out) out = dimNorm(d)
      }
    } catch (e1) { out = '' }
    if (!out) { try { out = dimNorm(lv.dimension().location()) } catch (e2) {} }
    if (!out) { try { out = dimNorm(lv.dimension()) } catch (e3) {} }
    return out
  }
  function dimIdNow() {
    var mci = null
    try { if (typeof mc !== 'undefined' && mc) mci = mc } catch (eM0) {}
    if (!mci) { try { mci = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (eM1) { mci = null } }
    var out = ''
    try { out = dimReadOf(mci ? mci.level : null) } catch (eA) { out = '' }
    if (out) return out
    try {
      var pl = mci ? mci.player : null
      if (pl) {
        var lv1 = null
        try { lv1 = (typeof pl.level === 'function') ? pl.level() : pl.level } catch (eP) { lv1 = null }
        out = dimReadOf(lv1)
        if (out) return out
      }
    } catch (eB) {}
    try {
      if (typeof Client !== 'undefined' && Client) {
        var clv = Client.level
        if (typeof clv === 'function') clv = clv()
        out = dimReadOf(clv)
      }
    } catch (eC) { out = '' }
    return out || ''
  }
  function sideTabsNow() {
    try {
      var mc0 = (typeof global !== 'undefined' && global) ? global.MenuCore : null
      if (mc0 && typeof mc0.tabsForDim === 'function') {
        var t0 = mc0.tabsForDim(dimIdNow())
        if (t0 && t0.length) return t0
      }
    } catch (eT) {}
    return SIDE_BASE_TABS
  }

  // 버튼 자리 (창 기준 좌표)
  var BTN = {
    zoomOut: { x: 342, y: 9, w: 18, h: 18 },
    zoomIn: { x: 364, y: 9, w: 18, h: 18 },
    locate: { x: 386, y: 9, w: 58, h: 18 },
    full: { x: 448, y: 9, w: 62, h: 18 },
    close: { x: 496, y: BAR_Y + 2, w: 14, h: 14 }
  }
  var TOGGLES = [
    { id: 'grid', label: '격자', x: 12, w: 46 },
    { id: 'players', label: '플레이어', x: 62, w: 58 },
    { id: 'markers', label: '웨이포인트', x: 124, w: 72 }
  ]

  // ══════════════════════════════════════════════
  // 상태
  // ══════════════════════════════════════════════
  var St = {
    data: null,            // 지금 그리는 데이터 (서버 state 또는 로컬 스캔 폴백)
    server: null,          // 서버 maptab:state (파싱)
    serverCells: null,     // 서버 지형 n*n 칸 색
    cells: null,           // 지금 그리는 n*n 칸 색 (0xFFRRGGBB · -1 미탐사)
    activeKind: '',        // 'server' | 'local'
    texRl: null,           // 동적 텍스처 ResourceLocation
    texObj: null,          // DynamicTexture
    texFail: false,        // 텍스처 실패 → 칸 fill 폴백
    texDirty: true,
    zoom: ZOOM_DEFAULT,
    vx: 0, vz: 0,          // 보는 중심 (월드 블록 좌표)
    follow: true,          // 내 위치를 따라간다
    toggles: { grid: true, players: true, markers: true },
    drag: { on: false, lastX: 0, lastY: 0, moved: false },
    lastReqAt: 0,
    reqCx: null,
    reqCz: null,
    screen: null,
    clickAreas: []
  }
  var LZ = { k: 1, ox: 0, oy: 0 }
  var NI_CLS = null
  var DT_CLS = null
  var TX = { tried: false, map: {}, n: 0, fail: 0 }

  var __safeLogged = {}
  function safe(label, fn) {
    try { return fn() } catch (e) {
      if (!__safeLogged[label]) { __safeLogged[label] = true; console.error(logTag + label + ': ' + e) }
      return undefined
    }
  }
  function nowMs() {
    var t = 0
    try { t = Number(Date.now()) || 0 } catch (e) { t = 0 }
    return t
  }
  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }
  function clampNum(v, lo, hi) {
    var n = Number(v)
    if (isNaN(n)) n = lo
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }
  function nbtStr(data, key) {
    var s = ''
    if (!data) return ''
    try { if (typeof data.getString === 'function') s = String(data.getString(key) || '') } catch (e0) { s = '' }
    if (!s) {
      try { s = String(data[key] || '') } catch (e1) { s = '' }
    }
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1)
    return s
  }
  function nbtNum(data, key, defVal) {
    var n = defVal
    if (!data) return defVal
    try {
      if (typeof data.contains === 'function' && data.contains(key)) n = Number(data.getDouble(key))
    } catch (e0) { n = defVal }
    if (n === defVal) {
      try { var raw = Number(data[key]); if (!isNaN(raw)) n = raw } catch (e1) { }
    }
    return isNaN(n) ? defVal : n
  }

  // ══════════════════════════════════════════════
  // 클라이언트 로컬 지형 스캔 — 서버 응답이 없거나 늦어도 지도가 바로 뜨게 하는 폴백
  //   · mc.level 에서 '이미 로드된' 청크만 읽는다 (동기 청크 로드 금지)
  //   · 청크 하나(4x4칸)를 타일로 캐시하고, 열 때 가까운 곳만 먼저 스캔한 뒤 틱마다 나눠 읽는다
  //   · 서버 maptab:state 가 도착하면 서버 지형으로 갈아탄다
  // ══════════════════════════════════════════════
  var LC = {
    data: null,            // 로컬 지형 데이터 (서버 state 와 같은 모양)
    cells: null,           // 로컬 n*n 칸 색
    tiles: {},             // 청크 타일 캐시
    tileOrder: [],
    tileMax: 384,
    loadedTtl: 8000,
    unloadedTtl: 1500,
    pending: null,         // 아직 안 읽은 청크 목록
    pendingIdx: 0,
    syncTiles: 49,         // 열 때 바로 읽는 가까운 청크 수 (7x7)
    tickTiles: 14,         // 틱마다 이어 읽는 청크 수
    metaAt: 0,
    lastReleaseAt: 0,
    scanned: 0,
    scanFallback: 0,
    recenterMargin: 32
  }
  var CPOS_CLS = null
  var CPOS_TRIED = false
  var CHM_CLS = null
  var CHM_SURF = null
  var CHM_TRIED = false

  function clientLevel() {
    var lv = null
    try { lv = mc.level } catch (e0) { lv = null }
    if (!lv) { try { lv = mc.world } catch (e1) { lv = null } }
    return lv
  }

  function clientPosClass() {
    if (CPOS_TRIED) return CPOS_CLS
    CPOS_TRIED = true
    try { CPOS_CLS = Java.loadClass('net.minecraft.core.BlockPos') } catch (e0) { CPOS_CLS = null }
    return CPOS_CLS
  }

  function clientHeightType() {
    if (CHM_TRIED) return CHM_SURF
    CHM_TRIED = true
    try { CHM_CLS = Java.loadClass('net.minecraft.world.level.levelgen.Heightmap$Types') } catch (e0) { CHM_CLS = null }
    if (CHM_CLS) {
      try { CHM_SURF = CHM_CLS.WORLD_SURFACE } catch (e1) { CHM_SURF = null }
      if (!CHM_SURF) { try { CHM_SURF = CHM_CLS.WORLD_SURFACE_WG } catch (e2) { CHM_SURF = null } }
      if (!CHM_SURF) { try { CHM_SURF = CHM_CLS.MOTION_BLOCKING } catch (e3) { CHM_SURF = null } }
    }
    return CHM_SURF
  }

  function clientChunkLoaded(lv, ccx, ccz) {
    var ok = false
    var cs = null
    try { ok = !!lv.hasChunk(ccx, ccz) } catch (e0) {
      ok = false
      try {
        cs = lv.getChunkSource()
        if (cs) {
          if (typeof cs.hasChunk === 'function') ok = !!cs.hasChunk(ccx, ccz)
          else if (typeof cs.getChunkNow === 'function') ok = !!cs.getChunkNow(ccx, ccz)
        }
      } catch (e1) { ok = false }
    }
    return ok
  }

  function clientChunkOf(lv, ccx, ccz) {
    var ck = null
    var cs = null
    try { ck = lv.getChunk(ccx, ccz) } catch (e0) { ck = null }
    if (!ck) {
      try {
        cs = lv.getChunkSource()
        if (cs && typeof cs.getChunkNow === 'function') ck = cs.getChunkNow(ccx, ccz)
      } catch (e1) { ck = null }
    }
    return ck
  }

  // 높이맵 API 가 없거나 실패할 때만 쓰는 제한된 세로 스캔
  function clientScanHeight(lv, bx, bz) {
    var top = 160
    var bottom = -64
    var bp = null
    var st = null
    var air = false
    var y = 0
    var bpCls = clientPosClass()
    if (!bpCls || LC.scanFallback <= 0) return 64
    LC.scanFallback--
    try { top = Number(lv.getMaxBuildHeight()) - 1 } catch (e0) { top = 160 }
    try { bottom = Number(lv.getMinBuildHeight()) } catch (e1) { bottom = -64 }
    if (!isFinite(top) || !isFinite(bottom) || top < bottom) { top = 160; bottom = -64 }
    if (top > 511) top = 511
    try {
      for (y = top; y >= bottom; y--) {
        bp = new bpCls(bx, y, bz)
        st = lv.getBlockState(bp)
        if (!st) continue
        air = false
        try { air = !!st.isAir() } catch (e2) { air = false }
        if (!air) return y + 1
      }
    } catch (e3) { }
    return 64
  }

  function clientHeightAt(lv, ck, bx, bz) {
    var hm = null
    var y = NaN
    var lx = 0
    var lz = 0
    hm = clientHeightType()
    if (hm) {
      try { y = Number(lv.getHeight(hm, bx, bz)) } catch (e0) { y = NaN }
      if ((!isFinite(y) || y < -128 || y > 512) && ck) {
        lx = ((bx % 16) + 16) % 16
        lz = ((bz % 16) + 16) % 16
        try { y = Number(ck.getHeight(hm, lx, lz)) } catch (e1) { y = NaN }
      }
    }
    if (!isFinite(y) || y < -128 || y > 512) y = clientScanHeight(lv, bx, bz)
    if (!isFinite(y) || y < -128 || y > 512) y = 64
    return y
  }

  function clientMapColor(lv, bx, by, bz) {
    var col = 0x7FB238
    var bpCls = clientPosClass()
    var bp = null
    var st = null
    var mc0 = null
    var cv = null
    if (!bpCls) return col
    try { bp = new bpCls(bx, by, bz) } catch (e0) { bp = null }
    if (!bp) return col
    try { st = lv.getBlockState(bp) } catch (e1) { st = null }
    if (!st) return col
    try { mc0 = st.getMapColor(lv, bp) } catch (e2) { mc0 = null }
    if (!mc0) { try { mc0 = st.getMapColor() } catch (e3) { mc0 = null } }
    if (mc0) {
      try { cv = mc0.col } catch (e4) { cv = null }
      if (cv !== null && cv !== undefined && isFinite(Number(cv))) col = Number(cv) | 0
    }
    return col
  }

  function buildClientTile(lv, ccx, ccz) {
    var cols = []
    var ck = clientChunkOf(lv, ccx, ccz)
    var j = 0
    var i = 0
    var bx = 0
    var bz = 0
    var y = 64
    var by = 0
    var col = 0
    var r = 0
    var g = 0
    var b = 0
    var hn = 0
    var k = 1
    var hsh = 0
    var rgb = 0
    for (j = 0; j < G.PER_CHUNK; j++) {
      for (i = 0; i < G.PER_CHUNK; i++) {
        bx = ccx * 16 + i * 4 + 2
        bz = ccz * 16 + j * 4 + 2
        y = clientHeightAt(lv, ck, bx, bz)
        if (!isFinite(y)) y = 64
        by = Math.floor(y) - 1
        if (by < -64) by = -64
        if (by > 511) by = 511
        col = clientMapColor(lv, bx, by, bz)
        r = (col >> 16) & 0xFF
        g = (col >> 8) & 0xFF
        b = col & 0xFF
        hn = (y - 40) / 90
        if (hn < 0) hn = 0
        if (hn > 1) hn = 1
        k = 0.84 + 0.30 * hn
        hsh = ((bx * 73856093) ^ (bz * 19349663)) & 255
        k = k * (0.965 + (hsh / 255) * 0.07)
        rgb = M.dec555(M.enc555(Math.round(r * k), Math.round(g * k), Math.round(b * k)))
        cols.push(rgb)
      }
    }
    return { loaded: 1, cols: cols, at: nowMs() }
  }

  function clientTileFor(lv, dim, ccx, ccz, now) {
    var key = dim + '|' + ccx + ',' + ccz
    var t = LC.tiles[key]
    var ttl = 0
    var drop = null
    if (t) {
      ttl = t.loaded ? LC.loadedTtl : LC.unloadedTtl
      if ((now - t.at) < ttl) return t
    }
    if (clientChunkLoaded(lv, ccx, ccz)) {
      try { t = buildClientTile(lv, ccx, ccz) } catch (e0) {
        t = { loaded: 0, cols: null, at: now }
      }
    } else {
      t = { loaded: 0, cols: null, at: now }
    }
    LC.tiles[key] = t
    LC.tileOrder.push(key)
    while (LC.tileOrder.length > LC.tileMax) {
      drop = LC.tileOrder.shift()
      if (drop) { try { delete LC.tiles[drop] } catch (e1) { } }
    }
    LC.scanned++
    return t
  }

  // 격자 안 16x16 청크를 중심에서 가까운 순서로
  function localQueueFor(cx, cz) {
    var out = []
    var list = []
    var i = 0
    var j = 0
    var cx0 = cx - G.HALF
    var cz0 = cz - G.HALF
    var dx = 0
    var dz = 0
    var item = null
    for (j = 0; j < G.CHUNKS; j++) {
      for (i = 0; i < G.CHUNKS; i++) {
        dx = i - G.HALF
        dz = j - G.HALF
        list.push({ x: cx0 + i, z: cz0 + j, d: dx * dx + dz * dz })
      }
    }
    list.sort(function (a, b) { return a.d - b.d })
    for (i = 0; i < list.length; i++) {
      item = list[i]
      out.push({ x: item.x, z: item.z, d: item.d })
    }
    return out
  }

  function localWriteTile(ccx, ccz, tile) {
    var data = LC.data
    var cells = LC.cells
    var cx0 = 0
    var cz0 = 0
    var ti = 0
    var tj = 0
    var i = 0
    var j = 0
    var idx = 0
    var v = 0
    var changed = false
    if (!data || !cells || !tile || !tile.loaded || !tile.cols) return false
    cx0 = data.cx - G.HALF
    cz0 = data.cz - G.HALF
    ti = (ccx - cx0) * G.PER_CHUNK
    tj = (ccz - cz0) * G.PER_CHUNK
    if (ti < 0 || tj < 0 || ti + G.PER_CHUNK > data.n || tj + G.PER_CHUNK > data.n) return false
    for (j = 0; j < G.PER_CHUNK; j++) {
      for (i = 0; i < G.PER_CHUNK; i++) {
        idx = (tj + j) * data.n + (ti + i)
        v = tile.cols[j * G.PER_CHUNK + i]
        if (cells[idx] !== v) {
          cells[idx] = v
          changed = true
        }
      }
    }
    return changed
  }

  function entityNameOf(p) {
    var n = ''
    if (!p) return '?'
    try { n = String(p.getName().getString()) } catch (e0) { n = '' }
    if (!n || n === 'undefined' || n === 'null') { try { n = String(p.getScoreboardName()) } catch (e1) { n = '' } }
    if (!n || n === 'undefined' || n === 'null') { try { n = String(p.username) } catch (e2) { n = '' } }
    if (!n || n === 'undefined' || n === 'null') { try { n = String(p.name) } catch (e3) { n = '' } }
    if (!n || n === 'undefined' || n === 'null') n = '?'
    return n
  }

  function entityUuidOf(p) {
    var id = ''
    if (!p) return ''
    try { id = String(p.getUUID()) } catch (e0) { id = '' }
    if (!id || id === 'undefined' || id === 'null') { try { id = String(p.uuid) } catch (e1) { id = '' } }
    if (!id || id === 'undefined' || id === 'null') id = ''
    return id
  }

  // 관전 모드이거나 투명 상태인 플레이어인가 — 지도 아이콘·목록에서 숨긴다
  function entityHiddenForMap(p) {
    var hidden = false
    if (!p) return false
    try { if (typeof p.isSpectator === 'function' && p.isSpectator()) hidden = true } catch (e0) { }
    try { if (!hidden && typeof p.isInvisible === 'function' && p.isInvisible()) hidden = true } catch (e1) { }
    return hidden
  }

  function entityDimOf(p) {
    var out = ''
    var lv = null
    var d = null
    if (!p) return ''
    try { lv = p.level } catch (e0) { lv = null }
    if (!lv) { try { lv = p.level() } catch (e1) { lv = null } }
    if (!lv) return ''
    try {
      d = lv.dimension
      if (typeof d === 'function') out = M.normalizeDim(d().location())
      else if (d) out = M.normalizeDim(d)
    } catch (e2) { out = '' }
    if (!out) { try { out = M.normalizeDim(lv.dimension().location()) } catch (e3) { out = '' } }
    return out
  }

  function localPlayerRows(lv, dim) {
    var out = []
    var list = null
    var me = null
    var meId = ''
    var meName = ''
    var n = 0
    var i = 0
    var p = null
    var nm = ''
    var pd = ''
    var px = 0
    var py = 0
    var pz = 0
    if (!lv) return out
    try { me = mc.player } catch (e0) { me = null }
    if (me) {
      meId = entityUuidOf(me)
      meName = entityNameOf(me)
    }
    try {
      if (typeof lv.players === 'function') list = lv.players()
      else list = lv.players
    } catch (e1) { list = null }
    if (!list) return out
    try {
      if (typeof list.size === 'function' && typeof list.get === 'function') n = Number(list.size())
      else if (list.length !== undefined) n = Number(list.length)
      for (i = 0; i < n; i++) {
        try { p = typeof list.get === 'function' ? list.get(i) : list[i] } catch (e2) { p = null }
        if (!p) continue
        if (me && p === me) continue
        if (meId && entityUuidOf(p) === meId) continue
        if (entityHiddenForMap(p)) continue
        nm = entityNameOf(p)
        if (meName && nm === meName) continue
        pd = entityDimOf(p)
        if (pd && dim && pd !== dim) continue
        try { px = Math.round(Number(p.getX())) } catch (e3) { px = 0 }
        try { py = Math.round(Number(p.getY())) } catch (e4) { py = 0 }
        try { pz = Math.round(Number(p.getZ())) } catch (e5) { pz = 0 }
        out.push([M.cleanName(nm), String(px), String(py), String(pz), '0'])
      }
    } catch (e6) { }
    return out
  }

  function localMarkerRows(lv, dim) {
    var out = []
    var me = null
    var sp = null
    var sx = 0
    var sy = 64
    var sz = 0
    var od = null
    var gp = null
    var dp = null
    var dd = ''
    var rp = null
    var rd = ''
    var present = false
    if (!lv) return out
    if (dim === 'minecraft:overworld') {
      try { sp = lv.getSharedSpawnPos() } catch (e0) { sp = null }
      if (!sp) { try { sp = lv.getLevelData().getSpawnPos() } catch (e1) { sp = null } }
      if (sp) {
        try { sx = Math.round(Number(sp.getX())) } catch (e2) { sx = 0 }
        try { sy = Math.round(Number(sp.getY())) } catch (e3) { sy = 64 }
        try { sz = Math.round(Number(sp.getZ())) } catch (e4) { sz = 0 }
        out.push(['spawn', '월드 스폰', String(sx), String(sy), String(sz), dim])
      }
    }
    try { me = mc.player } catch (e5) { me = null }
    if (me) {
      try {
        od = me.getLastDeathLocation()
        if (od) {
          present = true
          try { if (typeof od.isPresent === 'function') present = !!od.isPresent() } catch (e6) { present = false }
          if (present) {
            try { gp = od.get() } catch (e7) { gp = od }
            dd = ''
            try { dd = M.normalizeDim(gp.dimension().location()) } catch (e8) { dd = '' }
            if (dd === dim) {
              try { dp = gp.pos() } catch (e9) { dp = null }
              if (dp) {
                out.push(['death', '사망 지점', String(Math.round(Number(dp.getX()))), String(Math.round(Number(dp.getY()))), String(Math.round(Number(dp.getZ()))), dim])
              }
            }
          }
        }
      } catch (eD) { }
      try {
        rp = me.getRespawnPosition()
        if (rp) {
          rd = dim
          try { rd = M.normalizeDim(me.getRespawnDimension().location()) } catch (e10) { rd = dim }
          if (rd === dim) {
            out.push(['bed', '침대', String(Math.round(Number(rp.getX()))), String(Math.round(Number(rp.getY()))), String(Math.round(Number(rp.getZ()))), dim])
          }
        }
      } catch (eB) { }
    }
    return out
  }

  function localNewData(cx, cz, dim, lv) {
    var cells = []
    var data = null
    var total = G.N * G.N
    var i = 0
    var me = myClientPos()
    for (i = 0; i < total; i++) cells.push(-1)
    data = {
      open: 0,
      ready: 1,
      local: 1,
      msg: '',
      dim: dim,
      cx: cx,
      cz: cz,
      n: G.N,
      cell: G.CELL,
      px: me ? me.x : cx * 16,
      py: me ? me.y : 64,
      pz: me ? me.z : cz * 16,
      yaw: me ? me.yaw : 0,
      cols: '',
      players: localPlayerRows(lv, dim),
      markers: localMarkerRows(lv, dim),
      ts: nowMs()
    }
    LC.data = data
    LC.cells = cells
    LC.pending = localQueueFor(cx, cz)
    LC.pendingIdx = 0
    LC.metaAt = nowMs()
    LC.scanFallback = 32
    return data
  }

  function localRunBatch(lv, limit) {
    var data = LC.data
    var list = LC.pending
    var idx = LC.pendingIdx
    var count = 0
    var item = null
    var now = 0
    var tile = null
    var changed = false
    var dim = ''
    var me = null
    if (!data || !list) return 0
    now = nowMs()
    dim = data.dim
    while (idx < list.length && count < limit) {
      item = list[idx]
      idx++
      if (!item) continue
      tile = clientTileFor(lv, dim, item.x, item.z, now)
      if (localWriteTile(item.x, item.z, tile)) changed = true
      count++
    }
    LC.pendingIdx = idx
    if (changed) {
      me = myClientPos()
      if (me) {
        data.px = me.x
        data.py = me.y
        data.pz = me.z
        data.yaw = me.yaw
      }
      data.ts = now
      if (St.data === data) {
        St.texDirty = true
        // 점진 스캔 중에는 0.25초에 한 번/완료 시에만 텍스처를 다시 굽는다 (매 틱 재생성 방지)
        if (idx >= list.length || (now - LC.lastReleaseAt) >= 250) {
          if (St.texRl && !St.texFail) {
            releaseTexture()
            LC.lastReleaseAt = now
          }
        }
      }
    }
    if (idx >= list.length) {
      LC.pending = null
      LC.pendingIdx = 0
    }
    return count
  }

  function localEnsure() {
    var lv = clientLevel()
    var view = null
    var cx = 0
    var cz = 0
    var dim = ''
    var span = G.N * G.CELL
    var data = LC.data
    var needNew = false
    var now = 0
    var me = null
    if (!lv) return false
    view = viewCenter()
    cx = Math.floor(view.x / 16)
    cz = Math.floor(view.z / 16)
    if (!isFinite(cx)) cx = 0
    if (!isFinite(cz)) cz = 0
    dim = myClientDim() || 'minecraft:overworld'
    if (!data) needNew = true
    else if (data.dim !== dim || data.n !== G.N) needNew = true
    else if (Math.abs(view.x - data.cx * 16) > span / 2 - LC.recenterMargin) needNew = true
    else if (Math.abs(view.z - data.cz * 16) > span / 2 - LC.recenterMargin) needNew = true
    if (needNew) {
      localNewData(cx, cz, dim, lv)
      localRunBatch(lv, LC.syncTiles)
      return true
    }
    now = nowMs()
    if ((now - LC.metaAt) >= 500) {
      LC.metaAt = now
      data.players = localPlayerRows(lv, dim)
      data.markers = localMarkerRows(lv, dim)
      me = myClientPos()
      if (me) {
        data.px = me.x
        data.py = me.y
        data.pz = me.z
        data.yaw = me.yaw
      }
      data.ts = now
    }
    return false
  }

  function localTick() {
    var lv = clientLevel()
    if (!lv) return 0
    if (!LC.data) {
      localEnsure()
      return 0
    }
    if (LC.pending && LC.pendingIdx < LC.pending.length) return localRunBatch(lv, LC.tickTiles)
    return 0
  }

  // 지도를 새로 열 때 — 캐시는 살리고 현재 중심 격자를 다시 훑는다
  function localKick() {
    var data = LC.data
    var lv = null
    if (data) {
      LC.pending = localQueueFor(data.cx, data.cz)
      LC.pendingIdx = 0
      LC.metaAt = 0
      LC.scanFallback = 32
    }
    localEnsure()
    lv = clientLevel()
    if (lv && LC.pending) localRunBatch(lv, LC.syncTiles)
  }

  function dataCovers(data, view) {
    var span = 0
    if (!data || !data.ready) return false
    span = data.n * data.cell
    if (Math.abs(view.x - data.cx * 16) > span / 2 - 8) return false
    if (Math.abs(view.z - data.cz * 16) > span / 2 - 8) return false
    return true
  }

  function setActiveData(nextData, nextCells, kind) {
    if (St.data === nextData && St.cells === nextCells) {
      St.activeKind = kind
      return false
    }
    St.data = nextData
    St.cells = nextCells
    St.activeKind = kind
    if (!St.texFail) releaseTexture()
    St.texDirty = true
    return true
  }

  function refreshActiveData() {
    var view = viewCenter()
    var srv = St.server
    var local = LC.data
    if (srv && srv.ready && St.serverCells && dataCovers(srv, view)) {
      setActiveData(srv, St.serverCells, 'server')
      return St.data
    }
    if (local && local.ready && LC.cells && dataCovers(local, view)) {
      setActiveData(local, LC.cells, 'local')
      return St.data
    }
    if (srv && (!local || !local.ready)) {
      setActiveData(srv, srv.ready ? St.serverCells : null, 'server')
    }
    return St.data
  }

  // ══════════════════════════════════════════════
  // 그리기 도구 — Life_Client_v18 과 같은 모양 (fill 끝점 함정 피하려 항상 fillRect)
  // ══════════════════════════════════════════════
  function txRl(path) {
    var out = null
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { out = RL.fromNamespaceAndPath('kubejs', path) } catch (e1) { out = null }
      if (!out) { try { out = RL.parse('kubejs:' + path) } catch (e2) { out = null } }
    } catch (e) { out = null }
    return out
  }

  function rgbOf(col) {
    var c = col | 0
    return { r: (c >> 16) & 0xFF, g: (c >> 8) & 0xFF, b: c & 0xFF, a: (c >>> 24) & 0xFF }
  }

  function txInit() {
    var rm = null
    var k = ''
    var rl = null
    var res = null
    var present = false
    if (TX.tried) return
    TX.tried = true
    try {
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) {
        TX.tried = false
        return
      }
      for (k in TEXDEF) {
        if (!Object.prototype.hasOwnProperty.call(TEXDEF, k)) continue
        try {
          rl = txRl(String(TEXDEF[k].path))
          if (!rl) continue
          res = rm.getResource(rl)
          present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
          if (present) TX.map[k] = rl
        } catch (e1) { }
      }
    } catch (e) { }
  }

  // ── 블렌드 가드 — 모든 blit 은 rawBlit 하나를 거친다 ─────────
  function blendBegin() {
    var prev = null
    if (!RenderSysCls) return prev
    try {
      var c = RenderSysCls.getShaderColor()
      if (c && c.length >= 4) prev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
    } catch (eC) { prev = null }
    try { RenderSysCls.enableBlend() } catch (eB) { }
    try { RenderSysCls.defaultBlendFunc() } catch (eF) { }
    try { RenderSysCls.setShaderColor(1, 1, 1, 1) } catch (eS) { }
    return prev
  }
  function blendEnd(prev) {
    if (!RenderSysCls) return
    try {
      if (prev && prev.length >= 4) RenderSysCls.setShaderColor(prev[0], prev[1], prev[2], prev[3])
      else RenderSysCls.setShaderColor(1, 1, 1, 1)
    } catch (e0) { }
    try { RenderSysCls.enableBlend() } catch (e1) { }
    try { RenderSysCls.defaultBlendFunc() } catch (e2) { }
  }

  // 11인자 blit + 틴트(셰이더 색 배율) — 전후 블렌드·셰이더 색을 강제하고 finally 로 되돌린다
  function rawBlit(g, rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx, tr, tg, tb, ta) {
    if (!rl) return false
    dx = Math.round(dx); dy = Math.round(dy); dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || !(uw > 0) || !(vh > 0)) return true
    if (tr === undefined) tr = 1
    if (tg === undefined) tg = 1
    if (tb === undefined) tb = 1
    if (ta === undefined) ta = 1
    var prev = blendBegin()
    try {
      if (RenderSysCls && (tr !== 1 || tg !== 1 || tb !== 1 || ta !== 1)) {
        RenderSysCls.setShaderColor(tr, tg, tb, ta)
      }
      g.blit(rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx)
      return true
    } catch (e) {
      TX.fail++
      console.error(logTag + 'blit 실패 → 기본 그리기로 전환: ' + e)
      return false
    } finally {
      blendEnd(prev)
    }
  }

  // 파일 전체 blit — key 의 실제 PNG 크기를 그대로 쓴다 (틴트 = 0..1 배율)
  function txFull(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def) return false
    return rawBlit(g, rl, x, y, w, h, 0, 0, def.size[0], def.size[1], def.size[0], def.size[1], tr, tg, tb, ta)
  }

  // 9조각 — 모서리 C 논리 px 고정 · 가운데는 텍스처 중심 2px 를 늘린다
  function txNine(g, key, x, y, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def || !def.corner) return false
    var r2 = tr === undefined ? 1 : tr
    var g2 = tg === undefined ? 1 : tg
    var b2 = tb === undefined ? 1 : tb
    var a2 = ta === undefined ? 1 : ta
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var twx = def.size[0]
    var thx = def.size[1]
    var Cc = def.corner
    var cs = Math.round(twx / 2)
    var mx0 = Math.round(twx / 2) - 1
    var my0 = Math.round(thx / 2) - 1
    if (w <= Cc * 2 && h <= Cc * 2) {
      return rawBlit(g, rl, x, y, w, h, 0, 0, twx, thx, twx, thx, r2, g2, b2, a2)
    }
    if (h <= Cc * 2) {
      var midW1 = w - Cc * 2
      if (!rawBlit(g, rl, x, y, Cc, h, 0, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x + w - Cc, y, Cc, h, twx - cs, 0, cs, thx, twx, thx, r2, g2, b2, a2)) return false
      if (midW1 > 0) {
        if (!rawBlit(g, rl, x + Cc, y, midW1, h, mx0, 0, 2, thx, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    if (w <= Cc * 2) {
      var midH1 = h - Cc * 2
      if (!rawBlit(g, rl, x, y, w, Cc, 0, 0, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (!rawBlit(g, rl, x, y + h - Cc, w, Cc, 0, thx - cs, twx, cs, twx, thx, r2, g2, b2, a2)) return false
      if (midH1 > 0) {
        if (!rawBlit(g, rl, x, y + Cc, w, midH1, 0, my0, twx, 2, twx, thx, r2, g2, b2, a2)) return false
      }
      return true
    }
    var midW = w - Cc * 2
    var midH = h - Cc * 2
    if (!rawBlit(g, rl, x, y, Cc, Cc, 0, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - Cc, y, Cc, Cc, twx - cs, 0, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + h - Cc, Cc, Cc, 0, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - Cc, y + h - Cc, Cc, Cc, twx - cs, thx - cs, cs, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + Cc, y, midW, Cc, mx0, 0, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + Cc, y + h - Cc, midW, Cc, mx0, thx - cs, 2, cs, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x, y + Cc, Cc, midH, 0, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    if (!rawBlit(g, rl, x + w - Cc, y + Cc, Cc, midH, twx - cs, my0, cs, 2, twx, thx, r2, g2, b2, a2)) return false
    return rawBlit(g, rl, x + Cc, y + Cc, midW, midH, mx0, my0, 2, 2, twx, thx, r2, g2, b2, a2)
  }

  function fillRect(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) { }
  }

  function vgrad(g, x, y, w, h, topCol, botCol) {
    if (!(w > 0) || !(h > 0)) return
    try {
      g.fillGradient(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), topCol | 0, botCol | 0)
    } catch (e) {
      fillRect(g, x, y, w, h, topCol)
    }
  }

  function boxBorder(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }

  function fillCircle(g, cx, cy, r, col) {
    var dy = 0
    var dx = 0
    if (!(r > 0)) return
    cx = Math.round(cx); cy = Math.round(cy)
    for (dy = -Math.floor(r); dy <= Math.floor(r); dy++) {
      dx = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)))
      fillRect(g, cx - dx, cy + dy, dx * 2 + 1, 1, col)
    }
  }

  // 삼각형 — y 스캔라인으로 가로줄 채우기 (화살표·핀에 쓴다)
  function fillTriangle(g, x1, y1, x2, y2, x3, y3, col) {
    var xs = [x1, x2, x3]
    var ys = [y1, y2, y3]
    var i = 0
    var j = 0
    var tx = 0
    var ty = 0
    for (i = 0; i < 2; i++) {
      for (j = 0; j < 2 - i; j++) {
        if (ys[j] > ys[j + 1]) {
          ty = ys[j]; ys[j] = ys[j + 1]; ys[j + 1] = ty
          tx = xs[j]; xs[j] = xs[j + 1]; xs[j + 1] = tx
        }
      }
    }
    var yTop = Math.round(ys[0])
    var yBot = Math.round(ys[2])
    var y = yTop
    var xa = 0
    var xb = 0
    var t = 0
    var xL = 0
    var xR = 0
    if (yBot - yTop > 64) yBot = yTop + 64
    for (y = yTop; y <= yBot; y++) {
      // 왼쪽 변 (ys[0]→ys[2]) 과 나머지 두 점 사이의 변
      xa = edgeXAt(ys[0], xs[0], ys[2], xs[2], y)
      if (y < ys[1]) xb = edgeXAt(ys[0], xs[0], ys[1], xs[1], y)
      else xb = edgeXAt(ys[1], xs[1], ys[2], xs[2], y)
      if (xa > xb) { t = xa; xa = xb; xb = t }
      xL = Math.round(xa); xR = Math.round(xb)
      fillRect(g, xL, y, xR - xL + 1, 1, col)
    }
  }

  function edgeXAt(ya, xa, yb, xb, y) {
    if (yb === ya) return xa
    var t = (y - ya) / (yb - ya)
    if (t < 0) t = 0
    if (t > 1) t = 1
    return xa + (xb - xa) * t
  }

  function drawLine(g, x1, y1, x2, y2, col, thick) {
    var t = thick || 2
    var dx = x2 - x1
    var dy = y2 - y1
    var steps = Math.max(Math.abs(dx), Math.abs(dy))
    var s = 0
    if (steps < 1) {
      fillRect(g, x1, y1, t, t, col)
      return
    }
    for (s = 0; s <= steps; s += 2) {
      fillRect(g, Math.round(x1 + dx * s / steps), Math.round(y1 + dy * s / steps), t, t, col)
    }
  }

  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var c = (color | 0)
    var sh = !!shadow
    if (!s) return
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, s, x0, y0, c, sh)
        return
      }
    } catch (e1) { }
    try { g.drawString(font, s, x0, y0, c, sh); return } catch (e2) { }
    try { g.drawString(font, s, x0, y0, c) } catch (e3) { }
  }

  function drawCenterStr(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, cx - font.width(s) / 2, y, color, shadow)
  }

  function drawRightStr(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    drawStr(g, font, s, right - font.width(s), y, color, shadow)
  }

  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    var out = ''
    var i = 0
    if (maxW <= 0) return ''
    if (font.width(s) <= maxW) return s
    for (i = 0; i < s.length; i++) {
      if (font.width(out + s.charAt(i) + '..') > maxW) break
      out = out + s.charAt(i)
    }
    return out.length > 0 ? (out + '..') : ''
  }

  // ══════════════════════════════════════════════
  // 9조각 · 아이콘 · 글로우 — 모노 다크 글래스 (map_glass)
  // ══════════════════════════════════════════════
  function txSprite(g, key, reg, x, y, w, h) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def || !reg) return false
    return rawBlit(g, rl, x, y, w, h, reg[0], reg[1], reg[2], reg[3], def.size[0], def.size[1])
  }

  // 아이콘 아틀라스 — 좌상단 (x, y) 기준 size 정사각형 · 셰이더 색 틴트(0..1 배율)
  function txIcon(g, name, x, y, size, tr, tg, tb, ta) {
    var idx = ICON_IDX[name]
    if (idx === undefined) return false
    if (!TX.tried) txInit()
    var rl = TX.map.icons
    if (!rl) return false
    var def = TEXDEF.icons
    var s = size || 16
    return rawBlit(g, rl, Math.round(x), Math.round(y), s, s, idx * ICON_CELL, 0, ICON_CELL, ICON_CELL,
      def.size[0], def.size[1], tr === undefined ? 1 : tr, tg === undefined ? 1 : tg, tb === undefined ? 1 : tb, ta === undefined ? 1 : ta)
  }
  function txIconC(g, name, cx, cy, size, tr, tg, tb, ta) {
    var s = size || 16
    return txIcon(g, name, Math.round(cx - s / 2), Math.round(cy - s / 2), s, tr, tg, tb, ta)
  }
  // 방사형 글로우 — 중심 (cx, cy) 기준 w×h (셰이더 색 틴트)
  function txGlow(g, cx, cy, w, h, tr, tg, tb, ta) {
    if (!TX.tried) txInit()
    var rl = TX.map.glow
    var def = TEXDEF.glow
    if (!rl) return false
    return rawBlit(g, rl, cx - w / 2, cy - h / 2, w, h, 0, 0, def.size[0], def.size[1], def.size[0], def.size[1], tr, tg, tb, ta)
  }

  function drawButton(g, font, x, y, w, h, label, tone, hovered, active) {
    var t = tone ? String(tone) : 'bronze'
    var key = 'btn'
    var ok = false
    var on = false
    if (!active) key = 'btnOff'
    else if (t === 'gold') { key = hovered ? 'btnPrimaryHover' : 'btnPrimary'; on = true }
    else key = hovered ? 'btnHover' : 'btn'
    ok = txNine(g, key, x, y, w, h)
    if (!ok) {
      var fill = on ? (hovered ? (0xFF48E2A8 | 0) : S.emerald) : (hovered ? (0x29E6E7B7 | 0) : (active ? (0x0EFFFFFF | 0) : (0x06FFFFFF | 0)))
      fillRect(g, x, y, w, h, fill)
      boxBorder(g, x, y, w, h, on ? (0x8CFFE4F4 | 0) : (hovered ? (0x99AAE7B7 | 0) : (active ? S.paperEdge : (0x1FFFFFFF | 0))))
    }
    var tx = S.ink
    if (on) tx = (0xFF07221A | 0)
    else if (!active) tx = S.inkFaint
    drawCenterStr(g, font, fitText(font, String(label), w - 6), x + Math.round(w / 2),
      y + Math.round((h - 8) / 2), tx, false)
  }

  function drawCloseButton(g, font, x, y, hovered) {
    var ok = txNine(g, hovered ? 'closeCHov' : 'closeC', x, y, 14, 14)
    if (!ok) {
      fillRect(g, x, y, 14, 14, hovered ? (0x38FF7A70 | 0) : (0x2EFFFFFF | 0))
      boxBorder(g, x, y, 14, 14, hovered ? S.ruby : S.paperEdge)
    }
    var col = hovered ? S.rubyHi : S.ink
    var c = rgbOf(col)
    if (!txIcon(g, 'x', x + 2, y + 2, 10, c.r / 255, c.g / 255, c.b / 255, 1)) {
      drawLine(g, x + 4, y + 4, x + 9, y + 9, col, 1)
      drawLine(g, x + 9, y + 4, x + 4, y + 9, col, 1)
    }
    return ok
  }

  function drawPanel(g, x, y, w, h, tone) {
    var t = (tone === undefined || tone === null) ? 'card' : String(tone)
    var key = TEXDEF[t] ? t : 'card'
    if (txNine(g, key, x, y, w, h)) return true
    fillRect(g, x, y, w, h, S.paper)
    boxBorder(g, x, y, w, h, S.paperEdge)
    return false
  }

  // ══════════════════════════════════════════════
  // 화면 배치 — 수첩과 같은 방식(작은 화면이면 통째로 축소)
  // ══════════════════════════════════════════════
  function mapLayout(sw, sh) {
    var totalW = TAB_W + WIN_W
    var k = 1
    var availW = sw - 6
    var availH = sh - 4
    var ox = 0
    var oy = 0
    if (totalW > availW || WIN_H > availH) {
      k = Math.min(availW / totalW, availH / WIN_H)
      if (k < 0.5) k = 0.5
    }
    ox = Math.round((sw - totalW * k) / 2 + TAB_W * k)
    oy = Math.round((sh - WIN_H * k) / 2)
    return { k: k, ox: ox, oy: oy, w: totalW * k, h: WIN_H * k }
  }

  // ══════════════════════════════════════════════
  // 클라이언트 내 위치·차원
  // ══════════════════════════════════════════════
  function myClientPos() {
    var pl = null
    var x = 0
    var y = 64
    var z = 0
    var yaw = 0
    try { pl = mc.player } catch (e0) { pl = null }
    if (!pl) return null
    try { x = Number(pl.getX()) } catch (e1) { x = 0 }
    try { y = Number(pl.getY()) } catch (e2) { y = 64 }
    try { z = Number(pl.getZ()) } catch (e3) { z = 0 }
    try { yaw = Number(pl.getYRot()) } catch (e4) {
      try { yaw = Number(pl.yRot) } catch (e5) { yaw = 0 }
    }
    if (!isFinite(x)) x = 0
    if (!isFinite(y)) y = 64
    if (!isFinite(z)) z = 0
    if (!isFinite(yaw)) yaw = 0
    return { x: x, y: y, z: z, yaw: yaw }
  }

  function myClientDim() {
    var d = null
    var out = ''
    try {
      d = mc.level.dimension
      if (typeof d === 'function') {
        try { out = M.normalizeDim(d().location()) } catch (e0) { out = M.normalizeDim(d()) }
      } else if (d) {
        out = M.normalizeDim(d)
      }
    } catch (e1) { out = '' }
    return out
  }

  // ══════════════════════════════════════════════
  // 보는 중심 · 좌표 변환
  // ══════════════════════════════════════════════
  function viewCenter() {
    var me = null
    if (St.follow) {
      me = myClientPos()
      if (me) {
        St.vx = me.x
        St.vz = me.z
      } else if (St.data) {
        St.vx = St.data.px
        St.vz = St.data.pz
      }
    }
    return { x: St.vx, z: St.vz }
  }

  function centerOnPlayer() {
    var me = myClientPos()
    if (me) {
      St.vx = me.x
      St.vz = me.z
    } else if (St.data) {
      St.vx = St.data.px
      St.vz = St.data.pz
    }
    St.follow = true
  }

  function worldToScreen(wx, wz) {
    var view = viewCenter()
    var s = ZOOMS[St.zoom]
    return {
      x: (MAPX + MAPW / 2) + (wx - view.x) * s,
      y: (MAPY + MAPH / 2) + (wz - view.z) * s
    }
  }

  function insideMap(x, y, pad) {
    var p = pad || 0
    return x >= MAPX - p && x <= MAPX + MAPW + p && y >= MAPY - p && y <= MAPY + MAPH + p
  }

  function hoverInfo(mx, my) {
    var view = null
    var s = ZOOMS[St.zoom]
    if (!(mx >= MAPX && mx <= MAPX + MAPW && my >= MAPY && my <= MAPY + MAPH)) return null
    view = viewCenter()
    return {
      mx: mx, my: my,
      wx: view.x + (mx - (MAPX + MAPW / 2)) / s,
      wz: view.z + (my - (MAPY + MAPH / 2)) / s
    }
  }

  function setZoom(nz, vmx, vmy) {
    var oldS = ZOOMS[St.zoom]
    var newS = 0
    var wxc = 0
    var wzc = 0
    nz = Math.round(clampNum(nz, 0, ZOOMS.length - 1))
    if (nz === St.zoom) return
    if (vmx !== undefined && vmy !== undefined && !St.follow) {
      // 커서 아래 지점을 그대로 두고 확대/축소
      newS = ZOOMS[nz]
      wxc = St.vx + (vmx - (MAPX + MAPW / 2)) / oldS
      wzc = St.vz + (vmy - (MAPY + MAPH / 2)) / oldS
      St.zoom = nz
      St.vx = wxc - (vmx - (MAPX + MAPW / 2)) / newS
      St.vz = wzc - (vmy - (MAPY + MAPH / 2)) / newS
    } else {
      St.zoom = nz
    }
  }

  // ══════════════════════════════════════════════
  // 서버 데이터 — 파싱 · 격자 디코드 · 동적 텍스처
  // ══════════════════════════════════════════════
  function parseLines(text, fields) {
    var out = []
    var lines = String(text || '').split('\n')
    var i = 0
    var parts = null
    var line = ''
    for (i = 0; i < lines.length; i++) {
      line = String(lines[i])
      if (!line) continue
      parts = line.split('|')
      if (parts.length < fields) continue
      out.push(parts)
    }
    return out
  }

  function decodeCells(cols, n) {
    var total = n * n
    var out = []
    var i = 0
    var code = ''
    if (!cols || cols.length < total * 3) {
      for (i = 0; i < total; i++) out.push(-1)
      return out
    }
    for (i = 0; i < total; i++) {
      var v = M.dec555(cols.substring(i * 3, i * 3 + 3))
      // 0xFFRRGGBB 는 int32 로 음수다 — 미탐사(-1)와 헷갈리지 않게 부호 없는 수로 보관한다
      out.push(v === -1 ? -1 : (v >>> 0))
    }
    return out
  }

  function releaseTexture() {
    var old = St.texRl
    var tm = null
    St.texRl = null
    St.texObj = null
    St.texDirty = true
    if (old) {
      try {
        tm = mc.getTextureManager()
        if (tm) tm.release(old)
      } catch (e) { }
    }
  }

  function argbToAbgr(c) {
    // 0xFFRRGGBB → NativeImage.setPixelRGBA 가 받는 ABGR (0xAABBGGRR)
    return ((0xFF000000 | ((c & 0xFF) << 16) | (c & 0xFF00) | ((c >> 16) & 0xFF)) | 0)
  }

  function ensureTexture() {
    var n = 0
    var ni = null
    var i = 0
    var j = 0
    var c = 0
    var dt = null
    var tm = null
    var old = null
    var rl = null
    if (St.texRl || St.texFail || !St.cells || !St.data) return
    if (!NI_CLS) {
      try { NI_CLS = Java.loadClass('com.mojang.blaze3d.platform.NativeImage') } catch (e0) { NI_CLS = null }
    }
    if (!DT_CLS) {
      try { DT_CLS = Java.loadClass('net.minecraft.client.renderer.texture.DynamicTexture') } catch (e1) { DT_CLS = null }
    }
    if (!NI_CLS || !DT_CLS) {
      St.texFail = true
      console.error(logTag + '동적 텍스처 클래스를 찾지 못했습니다 → 칸 그리기로 전환')
      return
    }
    try {
      n = St.data.n
      ni = new NI_CLS(n, n, true)
      for (j = 0; j < n; j++) {
        for (i = 0; i < n; i++) {
          c = St.cells[j * n + i]
          if (c === undefined || c === null || c < 0) ni.setPixelRGBA(i, j, argbToAbgr(0xFF241F18 | 0))
          else ni.setPixelRGBA(i, j, argbToAbgr(c))
        }
      }
      dt = new DT_CLS(ni)
      tm = mc.getTextureManager()
      old = St.texRl
      rl = tm.register('maptab_map', dt)
      if (rl) {
        St.texObj = dt
        St.texRl = rl
        St.texDirty = false
        if (old) { try { tm.release(old) } catch (eR) { } }
      } else {
        St.texFail = true
      }
    } catch (e2) {
      St.texFail = true
      console.error(logTag + '지도 텍스처 생성 실패 → 칸 그리기로 전환: ' + e2)
      try { if (ni && typeof ni.close === 'function') ni.close() } catch (eC) { }
    }
  }

  function applyState(d) {
    var data = null
    var cols = ''
    var cells = null
    var view = null
    if (!d) return
    data = {
      open: nbtNum(d, 'open', 0) ? 1 : 0,
      ready: nbtNum(d, 'ready', 0) ? 1 : 0,
      msg: nbtStr(d, 'msg'),
      dim: M.normalizeDim(nbtStr(d, 'dim')),
      cx: Math.round(nbtNum(d, 'cx', 0)),
      cz: Math.round(nbtNum(d, 'cz', 0)),
      n: Math.max(4, Math.round(nbtNum(d, 'n', G.N))),
      cell: Math.max(1, Math.round(nbtNum(d, 'cell', G.CELL))),
      px: nbtNum(d, 'px', 0),
      py: nbtNum(d, 'py', 64),
      pz: nbtNum(d, 'pz', 0),
      yaw: nbtNum(d, 'yaw', 0),
      hideSelf: nbtNum(d, 'hideSelf', 0) ? 1 : 0,
      cols: '',
      players: parseLines(nbtStr(d, 'players'), 5),
      markers: parseLines(nbtStr(d, 'markers'), 6),
      ts: nbtNum(d, 'ts', 0)
    }
    cols = nbtStr(d, 'cols')
    St.server = data
    if (!data.ready) {
      St.serverCells = null
      // 서버가 지형을 못 만들었어도 로컬 폴백 데이터가 있으면 지도는 그대로 보여 준다
      if (!LC.data || !LC.data.ready) setActiveData(data, null, 'server')
      return
    }
    cells = decodeCells(cols, data.n)
    St.serverCells = cells
    view = viewCenter()
    if (dataCovers(data, view)) {
      // 지금 보는 곳을 덮으면 서버 지형(플레이어·파티·마커 포함)으로 갈아탄다
      setActiveData(data, cells, 'server')
    } else if (!LC.data || !LC.data.ready) {
      // 로컬 데이터가 없으면 일단 서버 데이터를 그대로 받아 둔다
      setActiveData(data, cells, 'server')
    }
    // 현재 보는 곳 밖에서 온 늦은 응답이면 로컬 지형을 유지한다 (다음 응답이 오면 갈아탄다)
  }

  // ══════════════════════════════════════════════
  // 요청
  // ══════════════════════════════════════════════
  function sendReq(act, cx, cz) {
    var payload = { act: String(act) }
    if (!mc || !mc.player) return
    if (cx !== undefined && cx !== null && isFinite(Number(cx))) payload.cx = Math.round(Number(cx))
    if (cz !== undefined && cz !== null && isFinite(Number(cz))) payload.cz = Math.round(Number(cz))
    St.lastReqAt = nowMs()
    St.reqCx = payload.cx === undefined ? null : payload.cx
    St.reqCz = payload.cz === undefined ? null : payload.cz
    try {
      mc.player.sendData('maptab:req', payload)
    } catch (e) {
      console.error(logTag + '지도 요청 전송 실패: ' + e)
    }
  }

  // 보는 중심이 서버 데이터 범위 밖으로 나갔으면 그 청크를 다시 요청
  function checkCenterRequest() {
    var data = St.server
    var span = 0
    var view = null
    var half = 0
    var margin = 40
    var need = false
    var ncx = 0
    var ncz = 0
    var now = 0
    var me = null
    view = viewCenter()
    ncx = Math.floor(view.x / 16)
    ncz = Math.floor(view.z / 16)
    // 서버가 응답하는 범위(플레이어 청크에서 64청크) 밖이면 더 요청하지 않는다 (연속 재요청 방지)
    me = myClientPos()
    if (me) {
      if (Math.abs(ncx - Math.floor(me.x / 16)) > 63) return false
      if (Math.abs(ncz - Math.floor(me.z / 16)) > 63) return false
    }
    if (!data || !data.ready) {
      // 서버 응답이 아직 없거나 아예 오지 않을 때 — 보는 청크가 바뀌면 그 청크로 한 번 요청
      if (St.reqCx === ncx && St.reqCz === ncz) return false
      now = nowMs()
      if (now - St.lastReqAt < 700) return false
      sendReq('view', ncx, ncz)
      return true
    }
    span = data.n * data.cell
    half = span / 2
    if (Math.abs(view.x - data.cx * 16) > half - margin) need = true
    if (Math.abs(view.z - data.cz * 16) > half - margin) need = true
    if (!need) return false
    if (ncx === data.cx && ncz === data.cz) return false
    now = nowMs()
    if (now - St.lastReqAt < 700) return false
    sendReq('view', ncx, ncz)
    return true
  }

  // ══════════════════════════════════════════════
  // Xaero's World Map 리프 타일 — Xaero 가 GPU 에 올려 둔 64x64 RGBA 텍스처를 되읽어
  // 우리 동적 텍스처에 복사한 뒤 바닐라 GuiGraphics.blit 으로 그린다 (1블록 = 1픽셀).
  //   · xaeroworldmap-neoforge-1.21.1-1.47.0.jar 구조 (javap 확인 · 전부 public):
  //       WorldMapSession.getCurrentSession().getMapProcessor()
  //       MapProcessor.getLeafMapRegion(caveLayer, regionX, regionZ, false)   regionX = blockX >> 9 (512블록 구역)
  //       MapRegion.getTexture(i, j)                    i = (blockX >> 6) & 7 · 64블록 타일 → LeafRegionTexture
  //       LeafRegionTexture.getTextureVersion()         타일 내용이 갱신될 때마다 올라가는 버전
  //       LeafRegionTexture.getGlColorTexture()         64x64 GL_RGBA8 텍스처 id (-1 = 아직 GPU 에 없음)
  //   · 왜 CPU 원본(getDirectColorBuffer)을 쓰지 않는가 (bfe6d12 가 이걸 써서 타일이 하나도 안 그려졌다):
  //       RegionTexture.getDirectColorBuffer() = colorBuffer==null ? null : colorBuffer.getDirectBuffer()
  //       RegionTexture.uploadBufferHelper() 는 업로드를 마치면 colorBufferFormat = -1 로 바꾸고,
  //       uploadBuffer() 가 colorBufferFormat==-1 이면 deleteColorBuffer() 를 불러
  //       colorBuffer 를 풀에 돌려주고 null 로 비운다. → 이미 GPU 에 올라간 타일은 CPU 버퍼가 항상 null.
  //       (그래서 bfe6d12 는 모든 타일을 '없음'으로 처리 → 폴백 서버 지형만 보였음)
  //   · 왜 GuiMap 자체를 틀 안에 넣지 않는가:
  //       GuiMap.render 는 Window.getWidth()/Height() 기준 전체화면 전용이고, 자체 전체화면 FBO(primaryScaleFBO)에
  //       그린 뒤 mc.mainRenderTarget 을 갈아끼워(리플렉션) 화면 전체에 blit 한다. enableScissor 는 GL 전역 상태라
  //       그 FBO 렌더까지 잘라 버리고, 마우스/드래그/호버는 전달받은 x,y 가 아니라 Misc.getMouseX/Y(실제 마우스)로만
  //       계산하며 카메라(cameraX/Z·userScale)는 private 라 공개 API 가 없다 → 우리 352x228 칸에 직접 임베드 불가.
  //   · 그래서 타일 픽셀은 GL 텍스처에서 되읽는다 (그리기는 우리 blit 경로 그대로):
  //       GlStateManager._activeTexture(33984) → _bindTexture(glId)
  //       → NativeImage(64x64, calloc).downloadTexture(0, false)  (= GlStateManager._getTexImage GL_TEXTURE_2D/GL_RGBA/GL_UNSIGNED_BYTE)
  //       → copyRect 로 합성 NativeImage 의 (col*64, row*64) 칸에 복사
  //       GL_RGBA/UNSIGNED_BYTE 로 받은 바이트(R,G,B,A)를 리틀엔디언 int 로 보면 곧 NativeImage 의 ABGR 이라 변환 없이 들어간다.
  //       row 0 = Xaero 가 올린 첫 행 = 북(-Z) = 화면 위 · 열 = +X (V 가 blockZ&63 그대로라 위아래 뒤집힘 없음)
  //   · GL 오류가 남으면 Xaero 의 OpenGLException.checkGLError 를 건드릴 수 있어 _getError 로 끝까지 비운다(그 프레임은 실패 처리)
  //   · 보이는 타일 격자 전체를 합성 NativeImage 하나(DynamicTexture 하나)로 만들어 blit 한 번으로 그린다.
  //     타일 복사는 프레임당 예산(최대 copyBudget 장 · copyMs ms)만큼만 나눠 하고, 아직 복사하지 못한 칸은
  //     투명하게 두어 아래 깔린 서버/로컬 지형(Map_Server_v1)이 그대로 보이게 한다.
  //   · 되읽은 타일이 전부 투명이면(업로드 직후 아직 내용이 없음) 몇 프레임 재시도 후 빈 타일로 넘긴다.
  //   · Missing Texture(missingno 마젠타) 픽셀이 대부분인 타일은 아예 복사하지 않는다(2차 안전장치).
  //   · Xaero 가 아직 로드하지 않은 타일은 건너뛴다 → 아래 깔린 서버/로컬 지형이 보인다
  //   · 보는 곳 주변 중 Xaero 세이브에 있는 구역(regionExists)은 GuiMap 과 같은 requestLoad 로
  //     불러오게 간격을 두고 부탁한다 (pauseRequests · affectingLoadingFrequencyCount 로 제한 · 실패는 조용히 무시)
  // ══════════════════════════════════════════════
  var XR = {
    tried: false,
    ready: false,          // 타일 API 클래스 로드 성공
    fail: false,           // 타일 그리기 경로 실패 → 다시 시도하지 않고 서버 지형만 그린다
    sessionCls: null,      // xaero.map.WorldMapSession
    worldMapCls: null,     // xaero.map.WorldMap (pauseRequests)
    niCls: null,           // com.mojang.blaze3d.platform.NativeImage
    dtCls: null,           // net.minecraft.client.renderer.texture.DynamicTexture
    rsCls: null,           // com.mojang.blaze3d.systems.RenderSystem (밤밝기 색)
    glsmCls: null,         // com.mojang.blaze3d.platform.GlStateManager (GL 텍스처 되읽기)
    tmpNi: null,           // 64x64 NativeImage — GL 텍스처 되읽기 착지용
    tileRetry: {},         // 'tx,tz@버전' → 빈 타일 재시도 횟수
    tileEmpty: {},         // 'tx,tz' → 빈 타일/ missingno 로 넘긴 textureVersion
    readTotal: 0,          // 지금까지 GL 에서 되읽어 복사한 타일 수 (진단용)
    lastReqAt: 0,
    reqGapMs: 400,         // 구역 불러오기 부탁 간격
    drew: 0,               // 이번 프레임에 화면에 그려진(합성에 들어 있는) Xaero 타일 수
    tiles: 0,              // 보이는 Xaero 타일 칸 수 (격자 전체)
    missing: 0,            // Xaero 타일이 없어 건너뛴 타일 수
    reqs: 0,               // requestLoad 부탁 횟수
    lastErr: '',
    // 합성 텍스처 — 보이는 타일 격자 전체 (cols*64 x rows*64)
    texRl: null,           // DynamicTexture ResourceLocation
    texDt: null,           // DynamicTexture
    texNi: null,           // NativeImage
    texW: 0,
    texH: 0,
    gx0: 0, gz0: 0, gx1: -1, gz1: -1,   // 합성 중인 타일 격자 범위
    tileVer: {},           // 'tx,tz' → 합성에 복사해 둔 textureVersion (-2 = 이 버전은 빼기로 함)
    rebuildSeq: 0,         // 합성 텍스처 이름을 매번 새로 만들어 이전 텍스처를 깔끔히 release
    dirty: false,          // 픽셀 변경 → upload() 필요
    lastUpAt: 0,           // 마지막 upload() 시각
    copiedTotal: 0,        // 지금까지 복사한 타일 수 (진단용)
    copyBudget: 3,         // 프레임당 복사할 최대 타일 수
    copyMs: 4              // 프레임당 복사 시간 예산(ms)
  }

  function xrInit() {
    if (XR.tried) return XR.ready
    XR.tried = true
    try {
      XR.sessionCls = Java.loadClass('xaero.map.WorldMapSession')
      XR.worldMapCls = Java.loadClass('xaero.map.WorldMap')
      XR.niCls = Java.loadClass('com.mojang.blaze3d.platform.NativeImage')
      XR.dtCls = Java.loadClass('net.minecraft.client.renderer.texture.DynamicTexture')
      XR.glsmCls = Java.loadClass('com.mojang.blaze3d.platform.GlStateManager')
    } catch (e) {
      XR.ready = false
      XR.lastErr = String(e)
      console.warn(logTag + 'Xaero World Map 타일 API를 찾지 못했습니다 → 서버 지형으로 그립니다: ' + e)
      return false
    }
    try { XR.rsCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eR) { XR.rsCls = null }
    XR.ready = true
    return true
  }

  // 지금 세션의 MapProcessor — Xaero 가 없거나 월드를 바꾸는 중이면 null
  function xrMapProcessor() {
    var sess = null
    var mp = null
    var mw = null
    var dim = ''
    var mine = ''
    try {
      sess = XR.sessionCls.getCurrentSession()
      if (!sess) return null
      try { if (typeof sess.isUsable === 'function' && !sess.isUsable()) return null } catch (e0) { }
      mp = sess.getMapProcessor()
      if (!mp) return null
      try { if (typeof mp.isMapWorldUsable === 'function' && !mp.isMapWorldUsable()) return null } catch (e1) { }
      mw = mp.getMapWorld()
      if (!mw) return null
      // Xaero 가 보고 있는 차원과 내 클라이언트 차원이 다르면 다른 차원 타일이 섞이므로 쓰지 않는다
      //   ※ MapProcessor.getCurrentDimension() 은 'placeholder' 를 돌려주는 스텁이라 쓰지 않는다
      try {
        dim = M.normalizeDim(String(mw.getCurrentDimension().getDimId().location()))
      } catch (e2) { dim = '' }
      mine = myClientDim()
      if (dim && mine && dim !== mine) return null
      return mp
    } catch (e) { return null }
  }

  // Xaero 가 지금 보고 있는 지도 레이어(지표면 = 0 · 동굴 모드면 그 레이어) — GuiMap 과 같은 값
  function xrCaveLayer(mp) {
    var layer = 0
    try { layer = Number(mp.getCurrentCaveLayer()) || 0 } catch (e) { layer = 0 }
    return layer
  }

  // 64블록 타일(tx, tz)이 속한 구역(regionX = tx >> 3)의 MapRegion — 한 프레임 안에서 한 번만 묻는다
  function xrRegionAt(mp, layer, tx, tz, cache) {
    var rx = tx >> 3
    var rz = tz >> 3
    var key = rx + ',' + rz
    var region = null
    if (Object.prototype.hasOwnProperty.call(cache, key)) return cache[key]
    try { region = mp.getLeafMapRegion(layer, rx, rz, false) } catch (e) { region = null }
    cache[key] = region || null
    return cache[key]
  }

  // Xaero 세이브에 존재하는 구역이면 GuiMap 처럼 requestLoad 로 불러오게 부탁한다
  //   · 한 번에 한 구역 · reqGapMs 간격 · pauseRequests/과부하(freq>=16)일 때는 쉰다
  function xrNudge(mp, layer, tx, tz, now) {
    var rx = tx >> 3
    var rz = tz >> 3
    var exists = false
    var region = null
    var freq = 0
    var saveLoad = null
    if (now - XR.lastReqAt < XR.reqGapMs) return false
    try { if (XR.worldMapCls && XR.worldMapCls.pauseRequests) return false } catch (e0) { }
    // 이미 만들어 둔 구역이 있으면 그것을 쓰고, 없으면 세이브에 있는 구역만 새로 만든다
    try { region = mp.getLeafMapRegion(layer, rx, rz, false) } catch (eA) { region = null }
    if (!region) {
      try { exists = !!mp.regionExists(layer, rx, rz) } catch (e1) { exists = false }
      if (!exists) return false
      try { region = mp.getLeafMapRegion(layer, rx, rz, true) } catch (e2) { region = null }
      if (!region) return false
    }
    try {
      if (typeof region.canRequestReload_unsynced === 'function' && !region.canRequestReload_unsynced()) return false
      try { freq = Number(mp.getAffectingLoadingFrequencyCount()) || 0 } catch (e3) { freq = 0 }
      if (freq >= 16) return false
      saveLoad = mp.getMapSaveLoad()
      if (!saveLoad) return false
      XR.lastReqAt = now
      if (Number(region.getLoadState()) === 2) {
        region.requestRefresh(mp)
      } else {
        saveLoad.requestLoad(region, 'MapTab')
      }
      XR.reqs++
      return true
    } catch (e4) { XR.lastReqAt = now; return false }
  }

  // 보이는 타일 격자 크기에 맞춰 합성 텍스처(NativeImage + DynamicTexture)를 새로 만든다
  function xrRebuild(tx0, tz0, tx1, tz1) {
    var cols = tx1 - tx0 + 1
    var rows = tz1 - tz0 + 1
    var w = cols * 64
    var h = rows * 64
    var ni = null
    var dt = null
    var tm = null
    var rl = null
    var oldRl = XR.texRl
    try {
      ni = new XR.niCls(w, h, true)
      dt = new XR.dtCls(ni)
      tm = mc.getTextureManager()
      XR.rebuildSeq++
      rl = tm.register('maptab_xaero_' + XR.rebuildSeq, dt)
      if (!rl) throw 'register failed'
    } catch (e) {
      XR.lastErr = String(e)
      XR.fail = true
      XR.texRl = null
      XR.texDt = null
      XR.texNi = null
      console.error(logTag + 'Xaero 타일 텍스처를 만들지 못했습니다 → 서버 지형으로 그립니다: ' + e)
      try { if (dt && typeof dt.close === 'function') dt.close() } catch (eC) { }
      try { if (ni && typeof ni.close === 'function') ni.close() } catch (eN) { }
      return false
    }
    XR.texNi = ni
    XR.texDt = dt
    XR.texRl = rl
    XR.texW = w
    XR.texH = h
    XR.gx0 = tx0
    XR.gz0 = tz0
    XR.gx1 = tx1
    XR.gz1 = tz1
    XR.tileVer = {}
    XR.tileRetry = {}
    XR.tileEmpty = {}
    XR.dirty = false
    XR.drew = 0
    if (oldRl && String(oldRl) !== String(rl)) {
      try { tm.release(oldRl) } catch (eR) { }
    }
    return true
  }

  // 64x64 되읽기 착지용 NativeImage — 한 번만 만든다
  function xrEnsureTmp() {
    if (XR.tmpNi) return true
    try {
      XR.tmpNi = new XR.niCls(64, 64, true)
      return true
    } catch (e) {
      XR.tmpNi = null
      XR.lastErr = String(e)
      return false
    }
  }

  // 되읽은 64x64 타일(NativeImage · ABGR int) 검사 — 빈 타일인지 · missingno 체커보드인지
  //   ABGR = A<<24 | B<<16 | G<<8 | R (리틀엔디언으로 GL_RGBA 바이트를 받은 그대로)
  //   empty  : 보이는 픽셀(alpha>0) 이 하나도 없다 (업로드 직후 아직 내용이 없거나 그은 곳이 없는 타일)
  //   missing: 마젠타(248,0,248) 체커보드가 픽셀의 45% 이상
  function xrScanTmp() {
    var res = { empty: false, missing: false }
    var px = null
    var n = 0
    var i = 0
    var v = 0
    var a = 0
    var r = 0
    var g2 = 0
    var b = 0
    var nonEmpty = 0
    var mag = 0
    try { px = XR.tmpNi.getPixelsRGBA() } catch (e0) { px = null }
    if (!px) return res
    n = Number(px.length) || 0
    for (i = 0; i < n; i++) {
      v = px[i] | 0
      a = (v >>> 24) & 0xFF
      if (a === 0) continue
      nonEmpty++
      r = v & 0xFF
      g2 = (v >>> 8) & 0xFF
      b = (v >>> 16) & 0xFF
      if (a === 255 && r >= 235 && g2 <= 12 && b >= 235) mag++
    }
    res.empty = (n > 0 && nonEmpty === 0)
    res.missing = (n > 0 && mag * 100 >= n * 45)
    return res
  }

  // Xaero 타일 하나(LeafRegionTexture)를 GL 에서 되읽어 합성 이미지의 (col, row) 칸으로 복사한다
  //   반환: 1 = 복사함 · 0 = 아직 비어/못 읽음(다음 프레임 재시도) · -1 = missingno(그리지 않음)
  function xrReadTile(tex, col, row) {
    var gl = -1
    var err = 0
    var n = 0
    var scan = null
    if (!tex) return 0
    try { gl = Number(tex.getGlColorTexture()) } catch (eG) { gl = -1 }
    if (!(gl >= 0)) return 0
    if (!xrEnsureTmp()) return 0
    try {
      // 되읽기 — 현재 GL_TEXTURE_2D 바인딩에서 64x64 RGBA 를 tmpNi 로 받는다
      XR.glsmCls._activeTexture(33984)
      XR.glsmCls._bindTexture(gl)
      XR.tmpNi.downloadTexture(0, false)
      XR.glsmCls._bindTexture(0)
    } catch (eD) {
      try { XR.glsmCls._bindTexture(0) } catch (eB) { }
      return 0
    }
    // GL 오류는 여기서 끝까지 비운다 (Xaero 의 checkGLError 가 물고 가지 않도록) · 오류가 있었으면 실패 처리
    try {
      while (n < 16) {
        if (XR.glsmCls._getError() === 0) break
        err++
        n++
      }
    } catch (eE) { }
    if (err > 0) return 0
    scan = xrScanTmp()
    if (scan.empty) return 0
    if (scan.missing) return -1
    try {
      // copyRect(다른 이미지, sx, sy, dx, dy, w, h, 가로뒤집기, 세로뒤집기) — this 가 원본(방금 되읽은 타일)
      XR.tmpNi.copyRect(XR.texNi, 0, 0, col * 64, row * 64, 64, 64, false, false)
    } catch (eC2) {
      return 0
    }
    return 1
  }

  // 보이는 64블록 타일을 우리 합성 텍스처에 복사해 덧그린다 — 없는 타일은 그냥 비운다
  function drawXaeroTerrain(g) {
    var mp = null
    var layer = 0
    var s = 0
    var view = null
    var x0 = 0
    var x1 = 0
    var z0 = 0
    var z1 = 0
    var tx0 = 0
    var tx1 = 0
    var tz0 = 0
    var tz1 = 0
    var cols = 0
    var rows = 0
    var now = 0
    var cache = null
    var nudged = false
    var pend = null
    var pendN = 0
    var i = 0
    var p = null
    var tx = 0
    var tz = 0
    var key = ''
    var region = null
    var tex = null
    var ver = -1
    var filled = 0
    var copied = 0
    var tried = 0
    var res = 0
    var rk = ''
    var rc = 0
    var t0 = 0
    var bright = 1
    var rs = null
    var cx = 0
    var cy = 0
    var sx = 0
    var sy = 0
    var sw = 0
    var sh = 0
    var dx = 0
    var dy = 0
    var dw = 0
    var dh = 0
    XR.drew = 0
    XR.tiles = 0
    XR.missing = 0
    if (XR.fail) return 0
    if (!xrInit()) return 0
    mp = xrMapProcessor()
    if (!mp) return 0
    layer = xrCaveLayer(mp)
    s = ZOOMS[St.zoom]
    view = viewCenter()
    x0 = view.x - (MAPW / 2) / s
    x1 = view.x + (MAPW / 2) / s
    z0 = view.z - (MAPH / 2) / s
    z1 = view.z + (MAPH / 2) / s
    tx0 = Math.floor(x0 / 64)
    tx1 = Math.floor((x1 - 0.0001) / 64)
    tz0 = Math.floor(z0 / 64)
    tz1 = Math.floor((z1 - 0.0001) / 64)
    cols = tx1 - tx0 + 1
    rows = tz1 - tz0 + 1
    if (cols <= 0 || rows <= 0) return 0
    if (cols * rows > 64) return 0      // 안전 상한 (정상 범위는 8x5 이하)
    now = nowMs()

    // 1) 격자가 바뀌면(드래그 · 줌) 합성 텍스처를 새로 만든다
    if (!XR.texRl || !XR.texNi || !XR.texDt || tx0 !== XR.gx0 || tz0 !== XR.gz0 || tx1 !== XR.gx1 || tz1 !== XR.gz1) {
      if (!xrRebuild(tx0, tz0, tx1, tz1)) return 0
    }

    // 2) 보이는 타일을 훑는다 — 없는 타일은 불러오기 부탁(nudge), 새 내용만 복사 후보(pend)로 모은다
    cache = {}
    pend = []
    pendN = 0
    filled = 0
    for (tz = tz0; tz <= tz1; tz++) {
      for (tx = tx0; tx <= tx1; tx++) {
        key = tx + ',' + tz
        region = xrRegionAt(mp, layer, tx, tz, cache)
        tex = null
        if (region) {
          try { tex = region.getTexture(tx & 7, tz & 7) } catch (eT) { tex = null }
        }
        ver = -1
        if (tex) {
          try { ver = Number(tex.getTextureVersion()) } catch (eV) { ver = -1 }
        }
        if (!tex || !(ver >= 0)) {
          XR.missing++
          if (!nudged) nudged = xrNudge(mp, layer, tx, tz, now)
          continue
        }
        if (XR.tileVer[key] === ver) {
          filled++
          continue
        }
        // 이 버전은 이미 빈 타일/missingno 로 넘겼다 — 다시 되읽지 않는다
        if (XR.tileEmpty[key] === ver) {
          XR.missing++
          continue
        }
        pend.push({ key: key, tex: tex, col: tx - tx0, row: tz - tz0, ver: ver })
        pendN++
        // 이전 버전 픽셀이 아직 합성에 남아 있으면 이번 프레임에도 그 타일은 보인다
        if (XR.tileVer[key] !== undefined && XR.tileVer[key] !== -2) filled++
      }
    }
    XR.tiles = cols * rows

    // 3) 새 타일을 프레임 예산만큼 GL 에서 되읽어 복사한다
    t0 = nowMs()
    copied = 0
    tried = 0
    for (i = 0; i < pendN && tried < XR.copyBudget; i++) {
      p = pend[i]
      if (tried > 0 && (nowMs() - t0) >= XR.copyMs) break
      tried++
      res = 0
      try { res = xrReadTile(p.tex, p.col, p.row) } catch (eCp) { res = 0 }
      if (res === 1) {
        XR.tileVer[p.key] = p.ver
        XR.dirty = true
        XR.copiedTotal++
        XR.readTotal++
        copied++
        filled++
      } else if (res === -1) {
        // missingno 체커보드 — 이 버전은 그리지 않는다
        XR.tileVer[p.key] = -2
        XR.tileEmpty[p.key] = p.ver
        XR.missing++
      } else {
        // 아직 내용이 없거나 못 읽음 — 몇 프레임 재시도 후 빈 타일로 넘긴다
        rk = p.key + '@' + p.ver
        rc = (Number(XR.tileRetry[rk]) || 0) + 1
        if (rc >= 8) {
          XR.tileRetry[rk] = 0
          XR.tileEmpty[p.key] = p.ver
          XR.missing++
        } else {
          XR.tileRetry[rk] = rc
        }
      }
    }

    // 4) 바뀐 픽셀을 GPU 로 올린다 (최소 간격)
    if (XR.dirty && (nowMs() - XR.lastUpAt) >= 50) {
      try {
        XR.texDt.upload()
        XR.dirty = false
        XR.lastUpAt = nowMs()
      } catch (eUp) { }
    }

    // 5) 합성 텍스처를 지도 캔버스에 blit 한다 (아래 서버/로컬 지형 위에 덧그림 · 바닐라 blit 경로)
    XR.drew = filled
    if (filled <= 0) return 0
    cx = MAPX + MAPW / 2
    cy = MAPY + MAPH / 2
    sx = cx + (tx0 * 64 - view.x) * s
    sy = cy + (tz0 * 64 - view.z) * s
    sw = cols * 64 * s
    sh = rows * 64 * s
    dx = Math.round(sx)
    dy = Math.round(sy)
    dw = Math.round(sx + sw) - dx
    dh = Math.round(sy + sh) - dy
    if (dw <= 0 || dh <= 0) return 0
    // Xaero 전체 지도와 같은 밤밝기 — MapProcessor.getBrightness() (1 = 낮 · 0.2 근처 = 밤)
    try {
      bright = Number(mp.getBrightness())
      if (!(bright >= 0.05)) bright = 1
      if (bright > 1) bright = 1
    } catch (eBr) { bright = 1 }
    // rawBlit 이 블렌드·셰이더 색을 강제하고 밤밝기(bright)를 틴트로 곱한 뒤 finally 로 흰색 복원
    if (!rawBlit(g, XR.texRl, dx, dy, dw, dh, 0, 0, XR.texW, XR.texH, XR.texW, XR.texH, bright, bright, bright, 1)) {
      XR.fail = true
      XR.lastErr = 'rawBlit failed'
      XR.drew = 0
      console.error(logTag + 'Xaero 타일 blit 실패 → 서버 지형만 그립니다.')
      return 0
    }
    return XR.drew
  }

  // ══════════════════════════════════════════════
  // 지도 그리기
  // ══════════════════════════════════════════════
  function drawTerrain(g) {
    var data = St.data
    var n = 0
    var cell = 0
    var span = 0
    var s = 0
    var view = null
    var wx0 = 0
    var wz0 = 0
    var FX = 0
    var FY = 0
    var FS = 0
    var iu0 = 0
    var iu1 = 0
    var iv0 = 0
    var iv1 = 0
    var dx0 = 0
    var dy0 = 0
    var dx1 = 0
    var dy1 = 0
    var i = 0
    var j = 0
    var cw = 0
    var runStart = -1
    var runCol = 0
    var c = 0
    var col = 0
    var done = false
    if (!data || !data.ready || !St.cells) return
    n = data.n
    cell = data.cell
    span = n * cell
    s = ZOOMS[St.zoom]
    view = viewCenter()
    wx0 = data.cx * 16 - span / 2
    wz0 = data.cz * 16 - span / 2
    FX = (MAPX + MAPW / 2) + (wx0 - view.x) * s
    FY = (MAPY + MAPH / 2) + (wz0 - view.z) * s
    FS = span * s
    if (FX + FS <= MAPX || FX >= MAPX + MAPW || FY + FS <= MAPY || FY >= MAPY + MAPH) return
    ensureTexture()
    if (St.texRl && !St.texFail) {
      iu0 = Math.floor((MAPX - FX) / FS * n)
      iu1 = Math.ceil((MAPX + MAPW - FX) / FS * n)
      iv0 = Math.floor((MAPY - FY) / FS * n)
      iv1 = Math.ceil((MAPY + MAPH - FY) / FS * n)
      if (iu0 < 0) iu0 = 0
      if (iv0 < 0) iv0 = 0
      if (iu1 > n) iu1 = n
      if (iv1 > n) iv1 = n
      if (iu1 > iu0 && iv1 > iv0) {
        dx0 = Math.round(FX + iu0 / n * FS)
        dy0 = Math.round(FY + iv0 / n * FS)
        dx1 = Math.round(FX + iu1 / n * FS)
        dy1 = Math.round(FY + iv1 / n * FS)
        try {
          if (!rawBlit(g, St.texRl, dx0, dy0, dx1 - dx0, dy1 - dy0, iu0, iv0, iu1 - iu0, iv1 - iv0, n, n, 1, 1, 1, 1)) throw new Error('rawBlit failed')
          done = true
        } catch (eB) {
          St.texFail = true
          console.error(logTag + '지도 텍스처 blit 실패 → 칸 그리기로 전환: ' + eB)
        }
      } else {
        done = true
      }
    }
    if (done) return
    // 폴백 — 보이는 칸만 fill (가로 같은 색은 묶어서)
    iu0 = Math.floor((MAPX - FX) / FS * n)
    iu1 = Math.ceil((MAPX + MAPW - FX) / FS * n)
    iv0 = Math.floor((MAPY - FY) / FS * n)
    iv1 = Math.ceil((MAPY + MAPH - FY) / FS * n)
    if (iu0 < 0) iu0 = 0
    if (iv0 < 0) iv0 = 0
    if (iu1 > n) iu1 = n
    if (iv1 > n) iv1 = n
    cw = FS / n
    for (j = iv0; j < iv1; j++) {
      runStart = -1
      runCol = -2
      for (i = iu0; i < iu1; i++) {
        c = St.cells[j * n + i]
        col = (c === undefined || c === null || c < 0) ? (MAPC.unknown | 0) : (c | 0)
        if (runStart < 0) {
          runStart = i
          runCol = col
          continue
        }
        if (col !== runCol) {
          fillRect(g, FX + runStart * cw, FY + j * cw, (i - runStart) * cw + 1, cw + 1, runCol)
          runStart = i
          runCol = col
        }
      }
      if (runStart >= 0) fillRect(g, FX + runStart * cw, FY + j * cw, (iu1 - runStart) * cw + 1, cw + 1, runCol)
    }
  }

  function drawChunkGrid(g) {
    var view = viewCenter()
    var s = ZOOMS[St.zoom]
    var x0 = view.x - (MAPW / 2) / s
    var x1 = view.x + (MAPW / 2) / s
    var z0 = view.z - (MAPH / 2) / s
    var z1 = view.z + (MAPH / 2) / s
    var c0 = Math.floor(x0 / 16)
    var c1 = Math.ceil(x1 / 16)
    var r0 = Math.floor(z0 / 16)
    var r1 = Math.ceil(z1 / 16)
    var cx = 0
    var cz = 0
    var sx = 0
    var sy = 0
    var major = false
    for (cx = c0; cx <= c1; cx++) {
      sx = Math.round((MAPX + MAPW / 2) + (cx * 16 - view.x) * s)
      if (sx <= MAPX || sx >= MAPX + MAPW) continue
      major = (cx % 4 === 0)
      fillRect(g, sx, MAPY, 1, MAPH, major ? MAPC.gridHi : MAPC.grid)
    }
    for (cz = r0; cz <= r1; cz++) {
      sy = Math.round((MAPY + MAPH / 2) + (cz * 16 - view.z) * s)
      if (sy <= MAPY || sy >= MAPY + MAPH) continue
      major = (cz % 4 === 0)
      fillRect(g, MAPX, sy, MAPW, 1, major ? MAPC.gridHi : MAPC.grid)
    }
  }

  function drawPin(g, x, y, col, hi) {
    fillTriangle(g, x, y - 8, x - 6, y, x + 6, y, MAPC.edge)
    fillTriangle(g, x, y + 7, x - 6, y, x + 6, y, MAPC.edge)
    fillTriangle(g, x, y - 5.5, x - 4, y, x + 4, y, col)
    fillTriangle(g, x, y + 4.5, x - 4, y, x + 4, y, col)
    fillRect(g, x - 1, y - 2, 2, 2, hi)
  }

  function drawArrowTri(g, cx, cy, dx, dy, tipLen, baseLen, halfW, col) {
    var px = -dy
    var py = dx
    var tipX = cx + dx * tipLen
    var tipY = cy + dy * tipLen
    var bx = cx - dx * baseLen
    var by = cy - dy * baseLen
    fillTriangle(g, tipX, tipY, bx + px * halfW, by + py * halfW, bx - px * halfW, by - py * halfW, col)
  }

  function drawOtherPlayers(g, font) {
    var data = St.data
    var i = 0
    var p = null
    var sp = null
    var party = false
    var col = 0
    var hi = 0
    var nm = ''
    if (!data) return
    for (i = 0; i < data.players.length; i++) {
      p = data.players[i]
      if (!p || p.length < 5) continue
      sp = worldToScreen(Number(p[1]) || 0, Number(p[3]) || 0)
      if (!insideMap(sp.x, sp.y, 0)) continue
      party = (String(p[4]) === '1')
      col = party ? MAPC.party : MAPC.other
      hi = party ? MAPC.partyHi : MAPC.otherHi
      fillCircle(g, sp.x, sp.y, 5.5, MAPC.edge)
      fillCircle(g, sp.x, sp.y, 4.2, col)
      fillRect(g, sp.x - 1, sp.y - 2, 2, 2, hi)
      nm = fitText(font, String(p[0]), 64)
      drawStr(g, font, nm, sp.x + 8, sp.y - 4, S.offwhite, true)
    }
  }

  function drawWaypoints(g, font) {
    var data = St.data
    var i = 0
    var mk = null
    var sp = null
    var dim = ''
    if (!data) return
    for (i = 0; i < data.markers.length; i++) {
      mk = data.markers[i]
      if (!mk || mk.length < 6) continue
      dim = M.normalizeDim(mk[5])
      if (dim && data.dim && dim !== data.dim) continue
      sp = worldToScreen(Number(mk[2]) || 0, Number(mk[4]) || 0)
      if (!insideMap(sp.x, sp.y, 0)) continue
      drawPin(g, sp.x, sp.y, MAPC.marker, MAPC.markerHi)
      drawStr(g, font, fitText(font, String(mk[1]), 64), sp.x + 8, sp.y - 4, (0xFFFFE0A0 | 0), true)
    }
  }

  function drawMe(g) {
    var data = St.data
    var me = myClientPos()
    var wx = 0
    var wz = 0
    var yaw = 0
    var sp = null
    var rad = 0
    var dx = 0
    var dy = 0
    var self = null
    if (!data && !me) return
    // 관전 모드·투명 상태면 내 아이콘(화살표)을 그리지 않는다 — 서버 플래그와 로컬 상태 둘 다 확인
    if (data && data.hideSelf) return
    try { self = mc ? mc.player : null } catch (eSelf) { self = null }
    if (entityHiddenForMap(self)) return
    wx = me ? me.x : (data ? data.px : 0)
    wz = me ? me.z : (data ? data.pz : 0)
    yaw = me ? me.yaw : (data ? data.yaw : 0)
    sp = worldToScreen(wx, wz)
    if (!insideMap(sp.x, sp.y, 0)) return
    rad = yaw * Math.PI / 180
    dx = -Math.sin(rad)
    dy = Math.cos(rad)
    // 은은한 바탕 원 + 테두리 삼각형 + 밝은 삼각형
    fillCircle(g, sp.x + dx * 1.5, sp.y + dy * 1.5, 9, (0x551A1812 | 0))
    drawArrowTri(g, sp.x, sp.y, dx, dy, 10.5, 5, 7.2, MAPC.edge)
    drawArrowTri(g, sp.x, sp.y, dx, dy, 7.6, 2.6, 4.6, MAPC.player)
    fillCircle(g, sp.x - dx * 1.6, sp.y - dy * 1.6, 2.2, S.sage)
  }

  function drawMapArea(g, font, mx, my, hv) {
    var ok = false
    var clipX1 = 0
    var clipY1 = 0
    var clipX2 = 0
    var clipY2 = 0
    // 들어간 옵시디언 유리 판 테두리 (well 9조각 + 안쪽 짙은 바탕)
    txNine(g, 'well', MAPX - 2, MAPY - 2, MAPW + 4, MAPH + 4)
    fillRect(g, MAPX, MAPY, MAPW, MAPH, MAPC.bg)

    // 지도 내용은 판 안으로 가둔다 (스크롤·마커 이름표가 밖으로 나가지 않게)
    clipX1 = Math.round(LZ.ox + MAPX * LZ.k)
    clipY1 = Math.round(LZ.oy + MAPY * LZ.k)
    clipX2 = Math.round(LZ.ox + (MAPX + MAPW) * LZ.k)
    clipY2 = Math.round(LZ.oy + (MAPY + MAPH) * LZ.k)
    ok = false
    try {
      g.enableScissor(clipX1, clipY1, clipX2, clipY2)
      ok = true
    } catch (eC) { ok = false }
    try {
      drawTerrain(g)
      drawXaeroTerrain(g)       // Xaero 리프 타일을 위에 덧그린다 — 없는 곳은 아래 폴백이 보인다
      if (St.toggles.grid) drawChunkGrid(g)
      if (St.toggles.markers) drawWaypoints(g, font)
      if (St.toggles.players) drawOtherPlayers(g, font)
      drawMe(g)
      if (hv) {
        fillRect(g, hv.mx - 5, hv.my, 11, 1, MAPC.hover)
        fillRect(g, hv.mx, hv.my - 5, 1, 11, MAPC.hover)
      }
    } finally {
      if (ok) { try { g.disableScissor() } catch (eD) { } }
    }

    // 판 테두리 — 1px 흰 하이라이트 + 안쪽 위 왼쪽 헤어라인
    boxBorder(g, MAPX, MAPY, MAPW, MAPH, (0x3DFFFFFF | 0))
    fillRect(g, MAPX + 1, MAPY + 1, MAPW - 2, 1, (0x14FFFFFF | 0))
    fillRect(g, MAPX + 1, MAPY + 1, 1, MAPH - 2, (0x14FFFFFF | 0))

    // 상태 안내 — Xaero 타일이라도 그렸으면 안내를 띄우지 않는다
    if (XR.drew <= 0 && !St.data) {
      drawCenterStr(g, font, '지도 데이터를 불러오는 중...', MAPX + MAPW / 2, MAPY + MAPH / 2 - 4, S.offwhite, false)
    } else if (XR.drew <= 0 && St.data && !St.data.ready) {
      drawCenterStr(g, font, fitText(font, St.data.msg || '지도를 불러오지 못했습니다.', MAPW - 20),
        MAPX + MAPW / 2, MAPY + MAPH / 2 - 4, S.offwhite, false)
    }
  }

  // ══════════════════════════════════════════════
  // 상단 바 · 오른쪽 패널 · 하단 바 · 사이드 탭
  // ══════════════════════════════════════════════
  function drawTopBar(g, font, mx, my) {
    var data = St.data
    var me = myClientPos()
    var px = me ? me.x : (data ? data.px : 0)
    var py = me ? me.y : (data ? data.py : 64)
    var pz = me ? me.z : (data ? data.pz : 0)
    var yaw = me ? me.yaw : (data ? data.yaw : 0)
    var dim = data && data.dim ? data.dim : myClientDim()
    var dimText = M.dimLabel(dim)
    var dimW = Math.max(40, font.width(dimText) + 14)
    var coordText = 'X ' + M.fmtInt(px) + ' · Y ' + M.fmtInt(py) + ' · Z ' + M.fmtInt(pz) + ' · ' + M.facingName(yaw)
    var coordW = font.width(coordText) + 14
    var coordX = 0
    var dimX = 0
    var zTxt = ''
    var hov = false

    // 아이콘 + 제목
    txIcon(g, 'map', 12, 9, 16, 0.941, 0.784, 0.471, 1)
    drawStr(g, font, '월드 지도', 32, 13, S.ink, false)

    // 차원 칩 — 제목 오른쪽 (제목 폭만큼 띄운다)
    dimX = 32 + font.width('월드 지도') + 5
    drawPanel(g, dimX, 10, dimW, 16, 'chip')
    drawCenterStr(g, font, dimText, dimX + dimW / 2, 14, S.inkGold, false)

    // 내 좌표 칩
    coordX = dimX + dimW + 4
    drawPanel(g, coordX, 10, coordW, 16, 'chip')
    drawStr(g, font, coordText, coordX + 7, 14, S.ink, false)

    // 줌 % — 버튼 왼쪽
    zTxt = Math.round(ZOOMS[St.zoom] / ZOOMS[0] * 100) + '%'
    drawRightStr(g, font, zTxt, BTN.zoomOut.x - 4, 14, S.inkSoft, false)

    // 줌 - / +
    hov = hit(mx, my, BTN.zoomOut.x, BTN.zoomOut.y, BTN.zoomOut.w, BTN.zoomOut.h)
    drawButton(g, font, BTN.zoomOut.x, BTN.zoomOut.y, BTN.zoomOut.w, BTN.zoomOut.h, '-', 'bronze', hov, St.zoom > 0)
    St.clickAreas.push({ x: BTN.zoomOut.x, y: BTN.zoomOut.y, w: BTN.zoomOut.w, h: BTN.zoomOut.h, fn: function () { setZoom(St.zoom - 1) } })
    hov = hit(mx, my, BTN.zoomIn.x, BTN.zoomIn.y, BTN.zoomIn.w, BTN.zoomIn.h)
    drawButton(g, font, BTN.zoomIn.x, BTN.zoomIn.y, BTN.zoomIn.w, BTN.zoomIn.h, '+', 'bronze', hov, St.zoom < ZOOMS.length - 1)
    St.clickAreas.push({ x: BTN.zoomIn.x, y: BTN.zoomIn.y, w: BTN.zoomIn.w, h: BTN.zoomIn.h, fn: function () { setZoom(St.zoom + 1) } })

    // 내 위치로
    hov = hit(mx, my, BTN.locate.x, BTN.locate.y, BTN.locate.w, BTN.locate.h)
    drawButton(g, font, BTN.locate.x, BTN.locate.y, BTN.locate.w, BTN.locate.h, '내 위치로', 'bronze', hov, true)
    St.clickAreas.push({ x: BTN.locate.x, y: BTN.locate.y, w: BTN.locate.w, h: BTN.locate.h, fn: function () {
      centerOnPlayer()
      St.lastReqAt = 0
      checkCenterRequest()
    } })

    // 전체 지도 (Xaero) — 보조
    hov = hit(mx, my, BTN.full.x, BTN.full.y, BTN.full.w, BTN.full.h)
    drawButton(g, font, BTN.full.x, BTN.full.y, BTN.full.w, BTN.full.h, '전체 지도', 'bronze', hov, true)
    St.clickAreas.push({ x: BTN.full.x, y: BTN.full.y, w: BTN.full.w, h: BTN.full.h, fn: function () { openXaeroFullMap() } })

    // 구분선
    fillRect(g, 10, 31, WIN_W - 20, 1, MAPC.sep)
  }

  function drawSidePanel(g, font, mx, my, hv) {
    var data = St.data
    var me = myClientPos()
    var px0 = PANX + 9
    var px1 = PANX + PANW - 9
    var cardAY = PANY
    var cardAH = 46
    var cardBY = PANY + cardAH + 6
    var cardBH = PANH - cardAH - 6
    var y = 0
    var i = 0
    var p = null
    var mk = null
    var ox = 0
    var oz = 0
    var dist = 0
    var dx = 0
    var dz = 0
    var nm = ''
    var cnt = 0
    var lgY = 0
    var dotX = 0

    // 카드 A — 커서 위치
    txNine(g, 'card', PANX, cardAY, PANW, cardAH)
    drawStr(g, font, '커서 위치', px0, cardAY + 6, S.inkSoft, false)
    if (hv) {
      drawStr(g, font, 'X ' + M.fmtInt(Math.floor(hv.wx)) + ' · Z ' + M.fmtInt(Math.floor(hv.wz)), px0, cardAY + 19, S.ink, false)
      drawStr(g, font, '청크 ' + Math.floor(hv.wx / 16) + ', ' + Math.floor(hv.wz / 16), px0, cardAY + 31, S.inkFaint, false)
    } else {
      drawStr(g, font, fitText(font, '지도 위에 마우스를 올려 주세요', PANW - 18), px0, cardAY + 22, S.inkFaint, false)
    }

    // 카드 B — 플레이어 · 웨이포인트 목록 + 범례
    txNine(g, 'card', PANX, cardBY, PANW, cardBH)
    y = cardBY + 7
    cnt = data ? data.players.length : 0
    drawStr(g, font, '플레이어', px0, y, S.inkSoft, false)
    drawRightStr(g, font, String(cnt), px1, y, S.inkFaint, false)
    y += 12
    if (!data) {
      drawStr(g, font, '불러오는 중...', px0, y, S.inkFaint, false)
      y += 11
    } else if (cnt === 0) {
      drawStr(g, font, fitText(font, '같은 차원에 다른 플레이어가 없어요', PANW - 18), px0, y, S.inkFaint, false)
      y += 11
    } else {
      for (i = 0; i < data.players.length && i < 5; i++) {
        p = data.players[i]
        if (!p || p.length < 5) continue
        fillCircle(g, px0 + 3, y + 4, 3.2, MAPC.edge)
        fillCircle(g, px0 + 3, y + 4, 2.4, String(p[4]) === '1' ? MAPC.party : MAPC.other)
        nm = fitText(font, String(p[0]), 54)
        drawStr(g, font, nm, px0 + 10, y, S.ink, false)
        if (me) {
          dx = (Number(p[1]) || 0) - me.x
          dz = (Number(p[3]) || 0) - me.z
          dist = Math.round(Math.sqrt(dx * dx + dz * dz))
          drawRightStr(g, font, dist + 'm', px1, y, S.emeraldDk, false)
        }
        y += 11
      }
    }

    // 웨이포인트
    y += 4
    fillRect(g, px0, y - 3, PANW - 18, 1, MAPC.sep)
    y += 2
    cnt = data ? data.markers.length : 0
    drawStr(g, font, '웨이포인트', px0, y, S.inkSoft, false)
    drawRightStr(g, font, String(cnt), px1, y, S.inkFaint, false)
    y += 12
    if (data && cnt === 0) {
      drawStr(g, font, fitText(font, '스폰·사망 지점이 없어요', PANW - 18), px0, y, S.inkFaint, false)
      y += 11
    } else if (data) {
      for (i = 0; i < data.markers.length && i < 4; i++) {
        mk = data.markers[i]
        if (!mk || mk.length < 6) continue
        if (String(mk[5]) !== data.dim && M.normalizeDim(mk[5]) !== data.dim) continue
        drawPin(g, px0 + 4, y + 4, MAPC.marker, MAPC.markerHi)
        nm = fitText(font, String(mk[1]), 54)
        drawStr(g, font, nm, px0 + 12, y, S.ink, false)
        if (me) {
          dx = (Number(mk[2]) || 0) - me.x
          dz = (Number(mk[4]) || 0) - me.z
          dist = Math.round(Math.sqrt(dx * dx + dz * dz))
          drawRightStr(g, font, dist + 'm', px1, y, S.inkSoft, false)
        }
        y += 11
      }
    }

    // 범례 — 카드 아래쪽
    lgY = cardBY + cardBH - 28
    fillRect(g, px0, lgY - 4, PANW - 18, 1, MAPC.sep)
    dotX = px0
    // 1행: 나 · 파티원
    drawArrowTri(g, dotX + 4, lgY + 4, 0, -1, 4, 2, 2.6, S.sage)
    drawStr(g, font, '나', dotX + 11, lgY, S.inkSoft, false)
    fillCircle(g, dotX + 66, lgY + 4, 3.2, MAPC.edge)
    fillCircle(g, dotX + 66, lgY + 4, 2.4, MAPC.party)
    drawStr(g, font, '파티원', dotX + 73, lgY, S.inkSoft, false)
    // 2행: 다른 플레이어 · 웨이포인트
    fillCircle(g, dotX + 4, lgY + 15, 3.2, MAPC.edge)
    fillCircle(g, dotX + 4, lgY + 15, 2.4, MAPC.other)
    drawStr(g, font, '플레이어', dotX + 11, lgY + 11, S.inkSoft, false)
    drawPin(g, dotX + 66, lgY + 15, MAPC.marker, MAPC.markerHi)
    drawStr(g, font, fitText(font, '웨이포인트', 50), dotX + 73, lgY + 11, S.inkSoft, false)
  }

  function drawBottomBar(g, font, mx, my) {
    var i = 0
    var tg = null
    var on = false
    var hov = false
    var hint = '드래그 이동 · 휠 확대/축소 · 우클릭/버튼 내 위치'
    for (i = 0; i < TOGGLES.length; i++) {
      tg = TOGGLES[i]
      on = !!St.toggles[tg.id]
      hov = hit(mx, my, tg.x, BAR_Y, tg.w, 18)
      drawButton(g, font, tg.x, BAR_Y, tg.w, 18, tg.label, on ? 'gold' : 'bronze', hov, true)
      St.clickAreas.push({ x: tg.x, y: BAR_Y, w: tg.w, h: 18, fn: makeToggleClick(tg.id) })
    }
    drawRightStr(g, font, fitText(font, hint, 280), BTN.close.x - 8, BAR_Y + 5, S.inkFaint, false)
    hov = hit(mx, my, BTN.close.x, BTN.close.y, BTN.close.w, BTN.close.h)
    drawCloseButton(g, font, BTN.close.x, BTN.close.y, hov)
    St.clickAreas.push({ x: BTN.close.x, y: BTN.close.y, w: BTN.close.w, h: BTN.close.h, fn: function () { closeMap() } })
  }

  function makeToggleClick(id) {
    return function () { St.toggles[id] = !St.toggles[id] }
  }

  // ── 사이드 독 탭 — 모노 다크 글래스 알약 + Phosphor 글리프 (party_glass 와 같은 모양) ──
  function drawSideTab(g, font, x, y, tab, sel, hov, tabH) {
    var th = tabH || TAB_H
    var cx = x + TAB_W / 2
    var glyph = DOCK_ICON[String(tab.id)] || 'grid'
    var isz = th >= 26 ? 14 : (th >= 22 ? 12 : 10)
    var label = ''
    if (sel) {
      txGlow(g, cx, y + th / 2, TAB_W - 2, th + 14, 52 / 255, 211 / 255, 153 / 255, 0.30)
      if (!txNine(g, 'tabOn', x, y, TAB_W, th)) {
        fillRect(g, x, y, TAB_W, th, (0xD9122A24 | 0))
        boxBorder(g, x, y, TAB_W, th, S.sageHi)
      }
      if (!txIconC(g, glyph, cx, y + 9, isz, 110 / 255, 231 / 255, 183 / 255, 1)) fillRect(g, cx - 2, y + 7, 4, 4, S.sageHi)
      label = fitText(font, tab.label, TAB_W - 4)
      drawCenterStr(g, font, label, cx, y + th - 10, S.offwhite, false)
      return
    }
    if (!txNine(g, hov ? 'tabHov' : 'tabOff', x, y, TAB_W, th)) {
      fillRect(g, x, y, TAB_W, th, hov ? (0x18FFFFFF | 0) : (0x0DFFFFFF | 0))
      boxBorder(g, x, y, TAB_W, th, hov ? (0x47FFFFFF | 0) : (0x1AFFFFFF | 0))
    }
    if (!txIconC(g, glyph, cx, y + 9, isz, 1, 1, 1, hov ? 0.94 : 0.62)) fillRect(g, cx - 2, y + 7, 4, 4, S.inkFaint)
    label = fitText(font, tab.label, TAB_W - 4)
    drawCenterStr(g, font, label, cx, y + th - 10, hov ? S.ink : S.inkSoft, false)
  }

  function tabRectAt(dock, idx, tabCount) {
    var n = (tabCount && tabCount > 0) ? tabCount : sideTabsNow().length
    var y = dock.y + idx * dock.step
    if (dock.menuY !== undefined && dock.menuY !== null && idx === n - 1) y = dock.menuY
    return { x: dock.x, y: y, w: TAB_W, h: dock.tabH }
  }

  function drawTabStrip(g, font, dock, mx, my) {
    var i = 0
    var hovIdx = -1
    var rects = []
    var r = null
    var sel = false
    var hov = false
    var tabs = sideTabsNow()
    var n = tabs.length
    for (i = 0; i < n; i++) {
      r = tabRectAt(dock, i, n)
      rects.push(r)
      sel = (tabs[i].id === 'menu')
      hov = !sel && hit(mx, my, r.x, r.y, r.w, r.h)
      if (hov) { hovIdx = i; continue }
      drawSideTab(g, font, r.x, r.y, tabs[i], sel, false, dock.tabH)
    }
    if (hovIdx >= 0) {
      r = rects[hovIdx]
      drawSideTab(g, font, r.x, r.y, tabs[hovIdx], false, true, dock.tabH)
    }
    for (i = 0; i < n; i++) {
      if (tabs[i].id === 'menu') continue
      St.clickAreas.push({
        x: rects[i].x, y: rects[i].y, w: rects[i].w, h: rects[i].h,
        fn: makeTabSwitch(tabs[i].id)
      })
    }
  }

  function makeTabSwitch(id) {
    return function () { switchTab(id) }
  }

  // ══════════════════════════════════════════════
  // 탭 전환 · 전체 지도(Xaero) · 닫기
  // ══════════════════════════════════════════════
  function chat(text) {
    try { mc.player.displayClientMessage(Text.of(String(text)), false); return } catch (e) { }
    try { mc.gui.getChat().addMessage(Text.of(String(text))) } catch (e2) { }
  }

  function runCommand(cmd) {
    var c = String(cmd === undefined || cmd === null ? '' : cmd)
    if (c.charAt(0) === '/') c = c.substring(1)
    try { if (global.UiLoading) global.UiLoading.beforeCommand(c) } catch (eUL) {}
    try { mc.player.connection.sendCommand(c); return true } catch (e) { }
    try { mc.player.connection.sendUnsignedCommand(c); return true } catch (e2) { }
    chat('[안내] /' + c + ' 명령을 실행하지 못했습니다.')
    return false
  }

  function pressKeyByName(parts) {
    var i = 0
    var maps = null
    var n = 0
    var k = null
    var nm = ''
    var all = false
    var j = 0
    var key = null
    try {
      var KeyMapping = Java.loadClass('net.minecraft.client.KeyMapping')
      maps = mc.options.keyMappings
      n = maps.length
      for (i = 0; i < n; i++) {
        k = maps[i]
        nm = String(k.getName()).toLowerCase()
        all = true
        for (j = 0; j < parts.length; j++) if (nm.indexOf(parts[j]) < 0) all = false
        if (!all) continue
        key = k.getKey()
        try { KeyMapping.click(key); return true } catch (e1) {
          try { KeyMapping.set(key, true); KeyMapping.set(key, false); return true } catch (e2) { }
        }
      }
    } catch (e) { }
    return false
  }

  // 전체 지도(Xaero) — 예전 인벤토리 '지도' 탭이 열던 전체화면 지도 (보조 버튼)
  function openXaeroFullMap() {
    var GuiMap = null
    var scr = null
    try { GuiMap = Java.loadClass('xaero.map.gui.GuiMap') } catch (e0) { GuiMap = null }
    try {
      if (GuiMap) {
        try { scr = new GuiMap(null) } catch (e1) { scr = null }
        if (!scr) { try { scr = new GuiMap(mc.screen) } catch (e2) { scr = null } }
        if (!scr) { try { scr = new GuiMap() } catch (e3) { scr = null } }
        if (scr) {
          mc.setScreen(scr)
          return true
        }
      }
    } catch (e) { }
    try {
      var LMS = Java.loadClass('dev.ftb.mods.ftbchunks.client.gui.LargeMapScreen')
      if (LMS.openMap()) return true
    } catch (e2) { }
    try { mc.setScreen(null) } catch (e3) { }
    if (pressKeyByName(['xaero', 'map'])) return true
    if (pressKeyByName(['xaeroworldmap'])) return true
    if (pressKeyByName(['xaero', 'waypoint'])) return true
    if (pressKeyByName(['xaero', 'enlarge'])) return true
    if (pressKeyByName(['ftbchunks', 'map'])) return true
    chat('[지도] 전체 지도를 열지 못했습니다. Xaero 월드맵 단축키(M 등)를 확인해 주세요.')
    return false
  }

  // 다른 탭 — Life_Client_v18 의 탭 전환(tapTab)을 그대로 부른다
  function switchTab(id) {
    var core = null
    var cli = null
    var ps = null
    var pc = null
    if (id === 'menu') return true
    try { core = global.MapCore; cli = core ? core.cli : null } catch (e0) { cli = null }
    if (cli && typeof cli.tapTab === 'function') {
      try { if (cli.tapTab(id)) return true } catch (e1) { }
    }
    // 폴백 — Life_Client_v19 이 없을 때도 탭이 동작하게
    if (id === 'stats' || id === 'skill' || id === 'codex' || id === 'menu' || id === 'adventureshop') {
      try {
        var mc0 = global.MenuCore
        if (mc0 && mc0.cli && typeof mc0.cli.openTab === 'function' && mc0.cli.openTab(id)) return true
      } catch (eM) { }
      if (id === 'menu') return runCommand('메뉴')
      return false
    }
    if (id === 'map') {
      try {
        var rw = global.RRPGWorld
        if (rw && rw.cli && typeof rw.cli.open === 'function' && rw.cli.open()) return true
      } catch (eR) { }
      return runCommand('대륙지도')
    }
    if (id === 'character') {
      try { if (McInventoryScreen) { mc.setScreen(new McInventoryScreen(mc.player)); return true } } catch (e2) { }
      closeMap()
      return true
    }
    if (id === 'shop') {
      try { try { if (global.UiLoading) global.UiLoading.beforeChannel('shop:refresh') } catch (eUL) {}; mc.player.sendData('shop:refresh', {}); return true } catch (e3) { }
      return runCommand('상점')
    }
    if (id === 'trade') return runCommand('경매')
    if (id === 'mail') return runCommand('우편함')
    if (id === 'life') {
      try { try { if (global.UiLoading) global.UiLoading.beforeChannel('life:request_open') } catch (eUL) {}; mc.player.sendData('life:request_open', {}); return true } catch (e4) { }
      return runCommand('생활')
    }
    if (id === 'party') {
      try {
        ps = global.PartyShared
        pc = ps ? ps.cli : null
        if (pc && typeof pc.requestOpen === 'function' && pc.requestOpen()) return true
      } catch (e5) { }
      return runCommand('파티')
    }
    if (id === 'attendance') return runCommand('출석')
    if (id === 'ranking') return runCommand('랭킹')
    return false
  }

  function closeMap() {
    try { mc.setScreen(null) } catch (e) { }
  }

  // ══════════════════════════════════════════════
  // 그리기 전체
  // ══════════════════════════════════════════════
  function drawAll(g, font, mx, my, hv) {
    var dockX = -TAB_W
    var dockY = DOCK_TOP
    // 창 그림자 + 옵시디언 유리 판 (map_glass 9조각)
    txNine(g, 'shadow9', -6, -5, WIN_W + 12, WIN_H + 14)
    if (!txNine(g, 'win9', 0, 0, WIN_W, WIN_H)) {
      fillRect(g, 0, 0, WIN_W, WIN_H, S.wood)
      boxBorder(g, 0, 0, WIN_W, WIN_H, S.paperEdge)
    }
    // 머리 위 얇은 하이라이트 (카드가 떠 보이게)
    fillRect(g, 12, 3, WIN_W - 24, 1, (0x14FFFFFF | 0))

    drawTopBar(g, font, mx, my)
    drawMapArea(g, font, mx, my, hv)
    drawSidePanel(g, font, mx, my, hv)
    drawBottomBar(g, font, mx, my)
    drawTabStrip(g, font, { x: dockX, y: dockY, dir: 'left', compact: false, step: TAB_STEP, tabH: TAB_H, menuY: DOCK_MENU_Y }, mx, my)
  }

  // ══════════════════════════════════════════════
  // Screen
  // ══════════════════════════════════════════════
  function makeScreen() {
    return new JavaAdapter(McScreen, {
      init() {
        this.super$init()
      },

      // 배경은 바닐라와 같다 — 게임 화면이 비쳐 보이게 super 에 맡긴다
      renderBackground(g, mx, my, pt) { },

      render(g, mx, my, pt) {
        this.super$renderBackground(g, mx, my, pt)
        St.clickAreas.length = 0
        var font = this.font
        var L = mapLayout(this.width, this.height)
        var k = L.k
        var vmx = (mx - L.ox) / k
        var vmy = (my - L.oy) / k
        var hv = null
        LZ.k = k
        LZ.ox = L.ox
        LZ.oy = L.oy
        // 로컬 지형 폴백 — 서버 응답이 없거나 늦어도 보는 곳 주변을 바로 그린다
        try {
          localEnsure()
          refreshActiveData()
        } catch (eLoc) { }
        try {
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (k !== 1) g.pose().scale(k, k, 1)
        } catch (ePose) { }
        try {
          hv = hoverInfo(vmx, vmy)
          drawAll(g, font, vmx, vmy, hv)
        } catch (eD) {
          console.error(logTag + '그리기 오류: ' + eD)
        }
        try { g.pose().popPose() } catch (ePop) { }
      },

      mouseClicked(mx, my, button) {
        var L = null
        var vx = 0
        var vy = 0
        var i = 0
        var a = null
        try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eS) { }
        L = mapLayout(this.width, this.height)
        vx = (mx - L.ox) / L.k
        vy = (my - L.oy) / L.k
        if (button === 0) {
          for (i = St.clickAreas.length - 1; i >= 0; i--) {
            a = St.clickAreas[i]
            if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
            a.fn()
            return true
          }
        }
        if (hit(vx, vy, MAPX, MAPY, MAPW, MAPH)) {
          // 우클릭 — 내 위치로
          if (button === 1) {
            centerOnPlayer()
            St.lastReqAt = 0
            checkCenterRequest()
            return true
          }
          // 좌클릭 — 드래그 이동 시작
          if (button === 0) {
            St.drag.on = true
            St.drag.lastX = vx
            St.drag.lastY = vy
            St.drag.moved = false
            return true
          }
        }
        return false
      },

      mouseDragged(mx, my, button, dx, dy) {
        var L = null
        var vx = 0
        var vy = 0
        var s = 0
        if (St.drag.on && button === 0) {
          L = mapLayout(this.width, this.height)
          vx = (mx - L.ox) / L.k
          vy = (my - L.oy) / L.k
          s = ZOOMS[St.zoom]
          St.vx -= (vx - St.drag.lastX) / s
          St.vz -= (vy - St.drag.lastY) / s
          St.drag.lastX = vx
          St.drag.lastY = vy
          St.drag.moved = true
          St.follow = false
          return true
        }
        try { return this.super$mouseDragged(mx, my, button, dx, dy) } catch (e) { return false }
      },

      mouseReleased(mx, my, button) {
        if (St.drag.on && button === 0) {
          St.drag.on = false
          if (St.drag.moved) checkCenterRequest()
          return true
        }
        try { return this.super$mouseReleased(mx, my, button) } catch (e) { return false }
      },

      mouseScrolled(mx, my, sx, sy) {
        var L = null
        var vx = 0
        var vy = 0
        L = mapLayout(this.width, this.height)
        vx = (mx - L.ox) / L.k
        vy = (my - L.oy) / L.k
        if (hit(vx, vy, MAPX, MAPY, MAPW, MAPH)) {
          if (sy > 0) setZoom(St.zoom + 1, vx, vy)
          else if (sy < 0) setZoom(St.zoom - 1, vx, vy)
          return true
        }
        try { return this.super$mouseScrolled(mx, my, sx, sy) } catch (e) { return false }
      },

      keyPressed(key, sc, mods) {
        if (key === 256) { closeMap(); return true }   // ESC — 지도 창 닫기 (열려 있는 모달 없음)
        try { if (this.super$keyPressed(key, sc, mods)) return true } catch (e) { }
        if (key === 61 || key === 334) { setZoom(St.zoom + 1); return true }      // = / + (넘패드 +)
        if (key === 45 || key === 333) { setZoom(St.zoom - 1); return true }      // - (넘패드 -)
        if (key === 82) {   // R — 다시 받기
          if (St.data) sendReq('view', St.data.cx, St.data.cz)
          else sendReq('open')
          return true
        }
        return false
      },

      isPauseScreen() { return false },

      onClose() {
        // 바닐라 Screen.onClose 는 mc.setScreen(null) 로 창을 닫는다 — 여기서 St.screen 만 비우면
        // ESC(keyCode 256)를 눌러도 화면이 그대로 남는다. 바닐라 닫기를 그대로 부른다.
        try { this.super$onClose() } catch (e) { closeMap() }
      },

      removed() {
        releaseTexture()
        St.screen = null
      }
    }, Text.of('월드 지도'))
  }

  // ══════════════════════════════════════════════
  // 열기 / 요청
  // ══════════════════════════════════════════════
  function openMap() {
    if (St.screen && mc.screen === St.screen) {
      St.follow = true
      return true
    }
    St.screen = makeScreen()
    St.zoom = ZOOM_DEFAULT
    St.follow = true
    St.drag.on = false
    St.lastReqAt = 0
    St.reqCx = null
    St.reqCz = null
    centerOnPlayer()
    try {
      localKick()
      refreshActiveData()
    } catch (eLocO) { }
    try {
      mc.setScreen(St.screen)
    } catch (e) {
      console.error(logTag + '화면 열기 실패: ' + e)
      St.screen = null
      return false
    }
    sendReq('open')
    return true
  }

  // 서버가 밀어 준 열기(/지도 명령)
  function openFromServer() {
    if (St.screen && mc.screen === St.screen) return
    St.screen = makeScreen()
    St.zoom = ZOOM_DEFAULT
    St.follow = true
    St.drag.on = false
    centerOnPlayer()
    try {
      localKick()
      refreshActiveData()
    } catch (eLocS) { }
    try {
      mc.setScreen(St.screen)
    } catch (e) {
      console.error(logTag + '화면 열기 실패: ' + e)
      St.screen = null
    }
  }

  // ══════════════════════════════════════════════
  // 이벤트 · 패킷 · 다리(global.MapCore.cli)
  // ══════════════════════════════════════════════
  NetworkEvents.dataReceived('maptab:state', event => safe('state', () => {
    var d = null
    var wantOpen = false
    try { d = event.data } catch (e0) { d = null }
    if (!d) return
    applyState(d)
    wantOpen = nbtNum(d, 'open', 0) ? true : false
    if (wantOpen) openFromServer()
  }))

  try {
    ClientEvents.tick(event => {
      if (!St.screen || mc.screen !== St.screen) return
      try { localEnsure() } catch (eL0) { }
      try { localTick() } catch (eL1) { }
      try { refreshActiveData() } catch (eR1) { }
      try { checkCenterRequest() } catch (eReq) { }
    })
  } catch (eTick) { }

  // 인벤토리(Life_Client_v18)의 '지도' 탭이 이 창을 연다
  var CLI = M.cli
  CLI.open = function () { return openMap() }
  CLI.isOpen = function () { return !!(St.screen && mc.screen === St.screen) }
  CLI.close = function () { closeMap() }
  CLI.debug = {
    state: function () { return St },
    layout: mapLayout,
    hoverInfo: hoverInfo,
    setZoom: setZoom,
    switchTab: switchTab,
    requestCenter: function () {
      if (St.server) sendReq('view', St.server.cx, St.server.cz)
      else sendReq('open')
    },
    xaero: function () { return XR },
    local: function () { return LC },
    refreshActive: refreshActiveData,
    localEnsure: localEnsure,
    localTick: localTick
  }

  console.info(logTag + '클라이언트 v1 준비 완료 (모노 다크 글래스 map_glass · 사이드 독 · 64x64 지형 · 동적 텍스처 지도 · Xaero World Map 타일)')
})()
