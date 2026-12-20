// kubejs/startup_scripts/RRPG_World_Shared_v1.js
// 🗺️ RRPG 시작 섬 단일 세계 — 서버/클라 공용 정의 (v1 · 2026-12-20 v5 개편)
//
//   · 2026-12-20 v5: 시작 섬 1개만 남기고(다른 대륙 섬 8곳·부속 섬 8곳 전부 제거) 반경 300 → 580(지름 약 1,110~1,200블록)으로 2배 확장.
//     안전지대(모험가 광장) 반경 14 → 30. 구간은 1~4 + 보스 구역(반경 26 투기장) 5단계.
//   · 채널  : 'rrpg:map_state' (서버 → 클라 지도 상태) · 'rrpg:map_act' (클라 → 서버 동작 요청)
//   · 지도  : 1024x1024 PNG 텍스처(assets/kubejs/textures/gui/rrpg_map/starter_map.png) 가 월드 x,z ∈ [-640, 640] 을 1:1 로 덮는다.
//             POI 의 mx,my 는 그 텍스처 픽셀 좌표(실제 월드 좌표를 그대로 투영 — 마커 보정 없음).
//   · 서버 쪽 다리 그릇 : global.RRPGWorld.srv  ← RRPG_Continent_Server_v1.js(단일 섬 다리) · RRPG_Portal_Server_v1.js · RRPG_Server_v1.js
//       srv.isIslandBuilt(server, id) · srv.ensureIsland(server, id) · srv.ensureStarter(server) · srv.isStarterBuilt(server)
//       srv.isInSafeZone(x, z) · srv.openMap(player)
//   · 클라 쪽 다리 그릇 : global.RRPGWorld.cli  ← RRPG_Map_Client_v1.js 가 채운다
//       cli.open() · cli.close() · cli.state()
//
// ※ startup 파일이라 이 파일을 바꾸면 게임을 "재시작"해야 적용됩니다.
// ※ 접속하는 모든 클라이언트의 kubejs/startup_scripts 에도 같은 파일이 있어야 합니다.
// ※ Rhino 규칙: var 만 사용 · 8자리 색은 |0 · 화살표 함수/템플릿/전개 연산자 금지.
global.RRPGWorld = (function () {
  var VERSION = 5

  // ── 채널 · 동작 ──────────────────────────────────────────────
  var CH = {
    STATE: 'rrpg:map_state',   // 서버 → 클라 { ver, open, msg, msgOk, dim, unlocked, built, visited, zone, px, py, pz, yaw, cur, nav, navX, navZ, navName }
    ACT: 'rrpg:map_act'        // 클라 → 서버 { act: 'open'|'refresh'|'warp'|'nav'|'nav_stop', poi }
  }
  var ACT = {
    OPEN: 'open',
    REFRESH: 'refresh',
    WARP: 'warp',
    NAV: 'nav',
    NAV_STOP: 'nav_stop'
  }

  var DIM = 'kubejs:rrpg'
  var TOP_Y = 64              // 섬 지표 기준 높이 (마을·광장은 y=64 평지, 발 y=65)
  var SAFE_R = 30             // 모험가 광장 안전지대 반경 (적대 몹 스폰/침입 차단 · PvP 차단 · v5: 14 → 30)
  var PORTAL_R = 4.5          // 포탈 제단 자동 판정 반경(4블록)
  var NAV_DONE_R = 6          // 길 안내 도착 판정 반경
  var STARTER_ID = 'starter'
  var UNLOCK_KEY = 'rrpg_unlocked_islands'
  var VISITED_KEY = 'rrpg_visited_pois'
  var NAV_KEY = 'rrpg_nav_target'
  var BUILT_KEY_PREFIX = 'rrpg_island_built_'
  // 시작 섬 생성 완료 표식 — 2026-12-20 v5(반경 580 단일 섬 · 5구역). v4(반경 300)·v3(반경 96) 는 구버전 판별에만 쓴다.
  var STARTER_BUILT_KEY = 'rrpg_built_v5'
  var STARTER_LEGACY_BUILT_KEY = 'rrpg_built_v4'
  var STARTER_LEGACY_BUILT_KEYS = ['rrpg_built_v4', 'rrpg_built_v3']

  // ── 시작 섬(v5 · 반경 580 단일 섬) 설정 ──────────────────────
  //   · 중심 (0,0) · 기본 반경 580블록(기존 300 의 약 2배, 면적 약 3.7배 ≈ 100만 칸) · 불규칙한 해안선(만·곶·반도)
  //   · 남서쪽 해안(-350,290)의 「모험가 광장」(안전지대 반경 30)에서 동북쪽 최심부 보스 투기장(377,-319)으로 갈수록 어려워진다.
  //     1구역 d≤300 (Lv.1~4) → 2구역 d≤520 (Lv.5~9) → 3구역 d≤760 (Lv.10~14) → 4구역 d≤900 (Lv.15~20) → 보스 구역 d>900 (Lv.20 보스)
  //     (d = 광장 중심에서의 거리)
  //   · 부속 섬 없음 · 연못 4곳 · 남쪽으로 흐르는 개울(강) 1줄기 · 도로 5줄기 · 구간 경계 관문 4곳
  var STARTER = {
    radius: 580,
    village: { x: -350, z: 290 },
    camp: { x0: -373, x1: -362, z0: 298, z1: 309 },
    zone1R: 30, zone2R: 300, zone3R: 520, zone4R: 760, zone5R: 900,
    bossArenaR: 26,
    islets: [],
    ponds: [
      { x: -217, z: 203, rx: 16.5, rz: 10.6 },
      { x: -126, z: 87, rx: 18.4, rz: 13.5 },
      { x: 48, z: -145, rx: 15.5, rz: 11.6 },
      { x: 184, z: -300, rx: 16.4, rz: 12.6 }
    ],
    stream: [[-126, 87], [-93, 108], [-66, 151], [-54, 209], [-44, 286], [-39, 367], [-35, 460], [-34, 530]],
    streamHalf: 2.5,
    streamShore: 4.8,
    streamBlend: 7.7,
    roads: {
      main: {
        width: 1.65,
        pts: [[-350, 290], [-320, 290], [-300, 236], [-251, 155], [-193, 143], [-135, 162], [-77, 155], [-70, 100], [-58, 50], [-48, -10], [35, -35], [106, -68], [104, -164], [87, -271], [178, -255], [280, -193], [333, -261], [364, -300]]
      },
      hunt2: { width: 1.4, pts: [[-350, 290], [-350, 317], [-317, 360], [-253, 387], [-193, 396]] },
      north: { width: 1.3, pts: [[-350, 290], [-350, 263], [-323, 240], [-300, 236]] },
      west: { width: 1.1, pts: [[-350, 290], [-377, 290], [-412, 282], [-443, 248]] },
      pond1: { width: 1.1, pts: [[-251, 155], [-246, 178], [-242, 203], [-234, 203]] }
    },
    // 구간 경계 관문(메인 도로 위) — 좌표 · 진행축 · 표지 문구
    gates: [
      { x: -82, z: 156, alongZ: false, title: '2구역 · 자작·참나무 숲', sub: '권장 Lv.5~9' },
      { x: 50, z: -42, alongZ: false, title: '3구역 · 어두운 이끼 숲·호박 늪', sub: '권장 Lv.10~14' },
      { x: 181, z: -253, alongZ: false, title: '4구역 · 잿빛 바위 고원·고대 폐허', sub: '권장 Lv.15~20' },
      { x: 347, z: -279, alongZ: false, title: '보스 구역 · 유적의 수호자', sub: '권장 Lv.20 보스' }
    ]
  }

  // ── 지도 텍스처 좌표 (1024 x 1024 PNG · 월드 [-640, 640]) ─────
  var MAP = {
    TEX: 1024,
    WORLD: 640,            // 텍스처가 덮는 월드 반경 (x,z ∈ [-640, 640])
    BLOCK_SPAN: 1280,      // 2 * WORLD
    PX_PER_BLOCK: 0.8,     // 1024 / 1280
    VIEW_W: 512, VIEW_H: 302
  }
  function worldToTex(x, z) {
    return {
      x: (Number(x) + MAP.WORLD) * MAP.PX_PER_BLOCK,
      y: (Number(z) + MAP.WORLD) * MAP.PX_PER_BLOCK
    }
  }
  function texToWorld(tx, ty) {
    return {
      x: Number(tx) / MAP.PX_PER_BLOCK - MAP.WORLD,
      z: Number(ty) / MAP.PX_PER_BLOCK - MAP.WORLD
    }
  }

  // ── 구역 (안전지대 0 · 1~4구역 · 보스 구역 5) ─────────────────
  var ZONES = [
    { id: 0, key: 'safe', shell: '안전지대', name: '모험가 광장', short: '안전지대', lvMin: 1, lvMax: 20, lvText: '안전지대', color: (0xFFE8D9A8 | 0) },
    { id: 1, key: 'zone1', shell: '1구역', name: '해안 초원·벚꽃 숲길', short: '1구역', lvMin: 1, lvMax: 4, lvText: 'Lv.1~4', color: (0xFF7FC46A | 0) },
    { id: 2, key: 'zone2', shell: '2구역', name: '자작·참나무 숲·개울', short: '2구역', lvMin: 5, lvMax: 9, lvText: 'Lv.5~9', color: (0xFF4F9A5B | 0) },
    { id: 3, key: 'zone3', shell: '3구역', name: '어두운 이끼 숲·호박 늪', short: '3구역', lvMin: 10, lvMax: 14, lvText: 'Lv.10~14', color: (0xFF3B6B4A | 0) },
    { id: 4, key: 'zone4', shell: '4구역', name: '잿빛 바위 고원·고대 폐허', short: '4구역', lvMin: 15, lvMax: 20, lvText: 'Lv.15~20', color: (0xFF8A8377 | 0) },
    { id: 5, key: 'boss', shell: '보스 구역', name: '최심부 보스 투기장', short: '보스 구역', lvMin: 20, lvMax: 20, lvText: 'Lv.20 보스', color: (0xFF8A5BC2 | 0) }
  ]
  function zoneById(id) {
    var n = Number(id)
    if (!isFinite(n) || n < 0 || n >= ZONES.length) return ZONES[0]
    return ZONES[Math.floor(n)]
  }

  // ── POI 종류 ─────────────────────────────────────────────────
  var POI_TYPES = {
    village: { id: 'village', label: '마을' },
    hunt: { id: 'hunt', label: '사냥터' },
    boss: { id: 'boss', label: '보스' },
    portal: { id: 'portal', label: '포탈' }
  }
  var LEGEND = [
    { id: 'village', label: '마을' },
    { id: 'hunt', label: '사냥터' },
    { id: 'boss', label: '보스' },
    { id: 'portal', label: '포탈' }
  ]

  // ── 수학 도우미 ──────────────────────────────────────────────
  function clamp(v, lo, hi) {
    if (v < lo) return lo
    if (v > hi) return hi
    return v
  }
  function smooth(t) { return t * t * (3 - 2 * t) }
  function round2(v) { return Math.round(Number(v) * 100) / 100 }
  function hash2(x, z) {
    var n = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)
    n = (n ^ (n >>> 13)) | 0
    n = Math.imul(n, 1274126177) | 0
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }
  function hash3(x, y, z) {
    var n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177)
    n = (n ^ (n >>> 13)) | 0
    n = Math.imul(n, 1103515245) | 0
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296
  }

  // ── 대륙 목록 (v5: 시작 섬 1개 단일 세계) ─────────────────────
  var CONTINENTS = [
    { id: 'all', name: '시작의 섬', short: '시작 섬', color: (0xFF8CCB6B | 0), islands: [] },
    { id: 'starter', name: '시작의 섬', short: '시작 섬', color: (0xFF8CCB6B | 0), islands: ['starter'] }
  ]
  var CONTINENT_BY_ID = {}
  ;(function () {
    for (var ci = 0; ci < CONTINENTS.length; ci++) CONTINENT_BY_ID[CONTINENTS[ci].id] = CONTINENTS[ci]
  })()

  // ── 단일 섬 원본 표 ──────────────────────────────────────────
  //   poi 줄: [type, tag, name, dx, dz, lvMin, lvMax, 설명] — dx,dz 는 월드 절대 좌표(섬 중심 0,0 기준).
  var RAW = [
    {
      id: 'starter', idx: 0, continent: 'starter',
      name: '시작의 섬', short: '시작 섬',
      biome: 'minecraft:plains', cx: 0, cz: 0, radius: 580, minLv: 1, maxLv: 20,
      seed: 1.0, style: 'starter', builtBy: 'legacy',
      villageName: '모험가 광장', portalName: '모험가 포탈', portalNext: '',
      blurb: '남서 해안 모험가 광장 → 동북 최심부 보스 투기장 (Lv.1~20 · 5구역)',
      palette: { base: (0xFF83C163 | 0), dark: (0xFF5A9A4E | 0), hi: (0xFFA6D97C | 0), shore: (0xFFE3D89B | 0), halo: (0xFF9AD9F2 | 0) },
      pois: [
        ['village', 'village', '모험가 광장', -350, 290, 1, 20, '남서쪽 해안가 안전지대 · 분수 워프 제단, 모험가 캠프와 상점 터'],
        ['portal', 'portal', '모험가 포탈', -320, 290, 1, 20, '광장 동쪽 출구의 귀환 포탈 — 우클릭하면 광장 중앙으로 돌아와요'],
        ['hunt', 'hunt1', '해안 초원', -251, 155, 1, 4, '1구역 · 꽃밭과 나무 다리 연못이 있는 해안 초원'],
        ['hunt', 'hunt2', '벚꽃 해안', -193, 396, 1, 4, '1구역 · 벚꽃나무가 흐드러진 남쪽 모래 해안'],
        ['hunt', 'hunt3', '자작나무 숲길', -77, 155, 5, 9, '2구역 · 하얀 자작나무가 길게 이어지는 숲길'],
        ['hunt', 'hunt4', '참나무 숲과 바위 지대', -48, -10, 5, 9, '2구역 · 굵은 참나무와 이끼 바위 · 무너진 석조 아치 유적'],
        ['hunt', 'hunt5', '어두운 이끼 숲', 106, -68, 10, 14, '3구역 · 짙은 이끼와 가문비나무가 우거진 어두운 숲'],
        ['hunt', 'hunt6', '호박 늪지대', 87, -271, 10, 14, '3구역 · 호박등과 거대 버섯이 번지는 으스스한 늪지대'],
        ['hunt', 'hunt7', '잿빛 바위 고원', 280, -193, 15, 20, '4구역 · 바위 절벽과 보초탑이 이어지는 잿빛 고원'],
        ['hunt', 'hunt8', '고대 폐허', 230, -220, 15, 20, '4구역 · 심층암 제단과 부러진 석주가 남은 고대 폐허'],
        ['boss', 'boss', '유적의 수호자', 377, -319, 20, 20, '보스 구역 · 반경 26 최심부 원형 투기장에 출몰하는 시작 섬의 보스']
      ]
    }
  ]

  // ── 섬 · POI 객체로 확장 + 지도 텍스처 좌표 계산 ──────────────
  var ISLANDS = []
  var ISLAND_BY_ID = {}
  var POIS = []
  var POI_BY_ID = {}

  function projectWorld(x, z) { return worldToTex(x, z) }

  function lvTextOf(type, lvMin, lvMax) {
    if (type === 'village') return '안전지대 · Lv.1~20'
    if (type === 'portal') return '귀환 포탈'
    if (lvMin === lvMax) return 'Lv.' + lvMin
    return 'Lv.' + lvMin + '~' + lvMax
  }

  function expand() {
    var i, j
    for (i = 0; i < RAW.length; i++) {
      var src = RAW[i]
      var vdx = 0, vdz = 0, pdx = 0, pdz = 0, foundV = false, foundP = false
      for (j = 0; j < src.pois.length; j++) {
        var rw = src.pois[j]
        if (rw[0] === 'village' && !foundV) { vdx = rw[3]; vdz = rw[4]; foundV = true }
        if (rw[0] === 'portal' && !foundP) { pdx = rw[3]; pdz = rw[4]; foundP = true }
      }
      var isl = {
        id: src.id, idx: src.idx, continent: src.continent,
        name: src.name, short: src.short,
        biome: src.biome,
        center: { x: src.cx, z: src.cz },
        radius: src.radius, minLv: src.minLv, maxLv: src.maxLv,
        seed: src.seed, style: src.style, builtBy: src.builtBy,
        villageName: src.villageName, portalName: src.portalName, portalNext: src.portalNext,
        blurb: src.blurb, palette: src.palette,
        rawPois: src.pois,
        pois: [], poiById: {},
        village: { name: src.villageName, x: src.cx + vdx, z: src.cz + vdz, safe: SAFE_R },
        portal: { name: src.portalName, x: src.cx + pdx, z: src.cz + pdz, next: src.portalNext }
      }
      var ic = projectWorld(src.cx, src.cz)
      isl.mxc = round2(ic.x)
      isl.myc = round2(ic.y)
      isl.mr = round2(src.radius * MAP.PX_PER_BLOCK)
      isl.mapBounds = { x0: round2((-MAP.WORLD) * MAP.PX_PER_BLOCK), x1: round2(MAP.WORLD * MAP.PX_PER_BLOCK), y0: round2((-MAP.WORLD) * MAP.PX_PER_BLOCK), y1: round2(MAP.WORLD * MAP.PX_PER_BLOCK) }
      isl.labelY = round2(MAP.TEX - 14)
      ISLANDS.push(isl)
      ISLAND_BY_ID[isl.id] = isl
      if (CONTINENT_BY_ID['all'].islands.indexOf(isl.id) < 0) CONTINENT_BY_ID['all'].islands.push(isl.id)
      var cdef = CONTINENT_BY_ID[isl.continent]
      if (cdef && cdef.islands.indexOf(isl.id) < 0) cdef.islands.push(isl.id)
    }
    for (i = 0; i < ISLANDS.length; i++) {
      var isl2 = ISLANDS[i]
      for (j = 0; j < isl2.rawPois.length; j++) {
        var p = isl2.rawPois[j]
        var type = p[0], tag = p[1], pname = p[2], dx = p[3], dz = p[4], lvMin = p[5], lvMax = p[6], desc = p[7]
        var pj = projectWorld(isl2.center.x + dx, isl2.center.z + dz)
        var zid = starterZoneOf(isl2.center.x + dx, isl2.center.z + dz)
        var zone = zoneById(zid)
        var poi = {
          id: isl2.id + ':' + tag, tag: tag, island: isl2.id, type: type,
          name: pname, dx: dx, dz: dz,
          x: isl2.center.x + dx, z: isl2.center.z + dz,
          lvMin: lvMin, lvMax: lvMax,
          lvText: lvTextOf(type, lvMin, lvMax),
          zone: zid, zoneName: zone.shell,
          desc: desc,
          mx: round2(pj.x), my: round2(pj.y)
        }
        if (type === 'portal') { poi.next = isl2.portalNext || ''; isl2.portal.x = poi.x; isl2.portal.z = poi.z }
        if (type === 'village') { isl2.village.x = poi.x; isl2.village.z = poi.z }
        isl2.pois.push(poi)
        isl2.poiById[poi.id] = poi
        POIS.push(poi)
        POI_BY_ID[poi.id] = poi
      }
    }
  }

  // ── 시작 섬 모양 · 지형 (반경 580 · 불규칙 해안선 + 만·곶·반도 + 연못·개울) ─────
  function gaussAngle(a, a0, sig) {
    var d = (a - a0 + Math.PI) % (2 * Math.PI) - Math.PI
    if (d < -Math.PI) d += 2 * Math.PI
    return Math.exp(-(d * d) / (2 * sig * sig))
  }
  function starterShapeRadius(dx, dz) {
    var a = Math.atan2(dz, dx)
    var f = 0.955
      + 0.105 * Math.sin(2 * a + 0.55)
      + 0.070 * Math.sin(3 * a - 1.75)
      + 0.048 * Math.sin(5 * a + 2.40)
      + 0.025 * Math.sin(8 * a + 0.35)
      + 0.015 * Math.sin(13 * a - 1.10)
    var nx = Math.cos(a), nz = Math.sin(a)
    f += 0.030 * Math.sin(nx * 7.3 + nz * 4.1 + 1.2) * Math.cos(nz * 6.7 - nx * 3.9 + 0.4)
    f += 0.018 * Math.sin(nx * 15.1 - nz * 12.7 + 2.3)
    f += 0.100 * gaussAngle(a, 140 * Math.PI / 180, 30 * Math.PI / 180)   // 남서 해안 로브(마을)
    f += 0.075 * gaussAngle(a, -37 * Math.PI / 180, 26 * Math.PI / 180)  // 북동 곶(보스 투기장)
    f += 0.055 * gaussAngle(a, 8 * Math.PI / 180, 14 * Math.PI / 180)    // 동쪽 곶
    f += 0.050 * gaussAngle(a, 187 * Math.PI / 180, 16 * Math.PI / 180)  // 서쪽 곶
    f -= 0.130 * gaussAngle(a, 77 * Math.PI / 180, 16 * Math.PI / 180)   // 남동 만
    f -= 0.100 * gaussAngle(a, -118 * Math.PI / 180, 14 * Math.PI / 180) // 북북서 협만
    if (f < 0.72) f = 0.72
    if (f > 1.07) f = 1.07
    return STARTER.radius * f
  }
  // v5: 부속 섬 없음 — 호환용으로 항상 null
  function starterIsletAt(dx, dz) { return null }
  function starterInsideWithMargin(dx, dz, margin) {
    var m = Number(margin) || 0
    var r = Math.sqrt(dx * dx + dz * dz)
    return r <= starterShapeRadius(dx, dz) + m
  }
  function insideStarter(x, z, margin) {
    var ex = Number(x), ez = Number(z)
    if (!isFinite(ex) || !isFinite(ez)) return false
    return starterInsideWithMargin(ex, ez, margin)
  }
  function starterCliffAt(x, z) {
    var a = Math.atan2(z, x)
    return 0.9 * gaussAngle(a, -37 * Math.PI / 180, 20 * Math.PI / 180)
      + 0.9 * gaussAngle(a, 187 * Math.PI / 180, 16 * Math.PI / 180)
      + 0.7 * gaussAngle(a, 8 * Math.PI / 180, 12 * Math.PI / 180)
  }
  // 0 = 안전지대(반경 30) · 1~4 = 구간 · 5 = 보스 구역(d > 900)
  function starterZoneOf(x, z) {
    var dx = x - STARTER.village.x, dz = z - STARTER.village.z
    var d2 = dx * dx + dz * dz
    if (d2 <= STARTER.zone1R * STARTER.zone1R) return 0
    if (d2 <= STARTER.zone2R * STARTER.zone2R) return 1
    if (d2 <= STARTER.zone3R * STARTER.zone3R) return 2
    if (d2 <= STARTER.zone4R * STARTER.zone4R) return 3
    if (d2 <= STARTER.zone5R * STARTER.zone5R) return 4
    return 5
  }
  function starterHeightAt(x, z) {
    var vx = STARTER.village.x, vz = STARTER.village.z
    var dxv = x - vx, dzv = z - vz
    var dV = Math.sqrt(dxv * dxv + dzv * dzv)
    if (dV <= SAFE_R) return TOP_Y
    if (x >= STARTER.camp.x0 && x <= STARTER.camp.x1 && z >= STARTER.camp.z0 && z <= STARTER.camp.z1) return TOP_Y
    // v5: 보스 투기장(반지름 26) 은 평탄한 전투 바닥 — 발자국 최고 높이로 고르게 한 뒤(서버가 기초를 채움) 여기서는 바닥 아래 높이를 돌려준다
    var bx = STARTER.boss.x, bz = STARTER.boss.z
    var bdx = x - bx, bdz = z - bz
    var bd2 = bdx * bdx + bdz * bdz
    if (bd2 <= STARTER.bossArenaR * STARTER.bossArenaR) return starterBossArenaFloorY() - 1
    var r = Math.sqrt(x * x + z * z)
    var sr = starterShapeRadius(x, z)
    if (r > sr + 1) return TOP_Y
    var h = 64.9
      + 1.15 * Math.sin(x * 0.016 + 0.4) * Math.cos(z * 0.014 - 0.8)
      + 0.85 * Math.sin((x + z) * 0.011 + 1.1)
      + 0.45 * Math.cos(x * 0.037 - z * 0.029)
    // 구간별 단계적 상승: 1구역 64~67 → 2구역 ~68 → 3구역 ~71 → 4구역 ~75 → 보스 구역 ~79
    h += 2.6 * smooth(clamp((dV - 185) / 300, 0, 1))
    h += 4.8 * smooth(clamp((dV - 430) / 260, 0, 1))
    h += 5.6 * smooth(clamp((dV - 690) / 220, 0, 1))
    h += 3.4 * smooth(clamp((dV - 876) / 110, 0, 1))
    h += smooth(clamp((dV - 360) / 220, 0, 1)) * 1.5 * Math.sin(x * 0.024 - z * 0.020 + 1.0) * Math.cos(z * 0.022 + x * 0.010 - 0.4)
    h += smooth(clamp((dV - 676) / 190, 0, 1)) * 1.9 * Math.sin(x * 0.043 + z * 0.031 + 2.0) * Math.sin(z * 0.040 - x * 0.026 + 0.6)
    h += 0.35 * Math.sin(x * 0.098 + z * 0.067) * Math.sin(z * 0.088 - x * 0.057 + 0.7)
    var cliff = starterCliffAt(x, z)
    var edge = sr - r
    if (edge < 44) {
      var et = smooth(clamp(edge / 44, 0, 1))
      if (cliff > 0.35) {
        var bedge = 64 + 4.5 * cliff + 1.2 * Math.sin(x * 0.077 + z * 0.057)
        h = bedge + (h - bedge) * et
      } else {
        h = 64 + (h - 64) * et
      }
    }
    var tv = smooth(clamp((dV - SAFE_R) / 20, 0, 1))
    h = 64 + (h - 64) * tv
    var e = starterPondE(x, z)
    if (e < 0.55) return 62
    if (e < 1.0) return 63
    if (e < 1.6) {
      var w = smooth(clamp((e - 1.0) / 0.6, 0, 1))
      h = 64 + (h - 64) * w
    }
    var sd = starterStreamDistance(x, z)
    if (sd < STARTER.streamHalf) return 62
    if (sd < STARTER.streamShore) return 63
    if (sd < STARTER.streamBlend) {
      var ws = smooth(clamp((sd - STARTER.streamShore) / (STARTER.streamBlend - STARTER.streamShore), 0, 1))
      h = 64 + (h - 64) * ws
    }
    var out = Math.floor(h + 0.5)
    if (out < 64) out = 64
    if (out > 92) out = 92
    return out
  }
  // 보스 투기장 바닥 높이(밟는 블록 y) — 발자국 주변(반지름 26 + 여유 3)의 가장 높은 지형 + 1 (결정적 상수 캐시)
  //   주의: 이 함수는 starterHeightAt 안에서 불리므로 반경 밖 지형 함수를 직접 계산해야 한다(순환 호출 방지).
  //   보스 투기장은 zone5(깊은 고원) 한가운데라 구간 상승 공식만으로 기준을 잡는다.
  var BOSS_ARENA_FLOOR = 0
  function starterBossArenaFloorY() {
    if (BOSS_ARENA_FLOOR > 0) return BOSS_ARENA_FLOOR
    var bx = STARTER.boss.x, bz = STARTER.boss.z, R = Math.ceil(STARTER.bossArenaR) + 3
    var best = 64
    var vx = STARTER.village.x, vz = STARTER.village.z
    for (var dx = -R; dx <= R; dx += 2) {
      for (var dz = -R; dz <= R; dz += 2) {
        var x = bx + dx, z = bz + dz
        var dV = Math.sqrt((x - vx) * (x - vx) + (z - vz) * (z - vz))
        var h = 64.9 + 2.6 * smooth(clamp((dV - 185) / 300, 0, 1)) + 5.6 * smooth(clamp((dV - 690) / 220, 0, 1)) + 3.4 * smooth(clamp((dV - 876) / 110, 0, 1))
        h += 4.8 * smooth(clamp((dV - 430) / 260, 0, 1))
        h += 1.5 * Math.sin(x * 0.024 - z * 0.020 + 1.0) * Math.cos(z * 0.022 + x * 0.010 - 0.4)
        h += 1.9 * Math.sin(x * 0.043 + z * 0.031 + 2.0) * Math.sin(z * 0.040 - x * 0.026 + 0.6)
        h += 1.15 * Math.sin(x * 0.016 + 0.4) * Math.cos(z * 0.014 - 0.8)
        h += 0.85 * Math.sin((x + z) * 0.011 + 1.1)
        h += 0.45 * Math.cos(x * 0.037 - z * 0.029)
        h += 0.35 * Math.sin(x * 0.098 + z * 0.067) * Math.sin(z * 0.088 - x * 0.057 + 0.7)
        var hi = Math.floor(h + 0.5)
        if (hi > best) best = hi
      }
    }
    BOSS_ARENA_FLOOR = best + 1
    if (BOSS_ARENA_FLOOR < 80) BOSS_ARENA_FLOOR = 80
    if (BOSS_ARENA_FLOOR > 92) BOSS_ARENA_FLOOR = 92
    return BOSS_ARENA_FLOOR
  }
  function segDist(px, pz, ax, az, bx, bz) {
    var vx = bx - ax, vz = bz - az
    var l2 = vx * vx + vz * vz
    if (l2 <= 0.0001) return Math.sqrt((px - ax) * (px - ax) + (pz - az) * (pz - az))
    var t = ((px - ax) * vx + (pz - az) * vz) / l2
    if (t < 0) t = 0
    if (t > 1) t = 1
    var qx = ax + vx * t, qz = az + vz * t
    return Math.sqrt((px - qx) * (px - qx) + (pz - qz) * (pz - qz))
  }
  var STARTER_ROAD_SEGS = []
  ;(function () {
    for (var k in STARTER.roads) {
      var rd = STARTER.roads[k]
      for (var i = 0; i < rd.pts.length - 1; i++) {
        var ax = rd.pts[i][0], az = rd.pts[i][1], bx = rd.pts[i + 1][0], bz = rd.pts[i + 1][1]
        STARTER_ROAD_SEGS.push({
          ax: ax, az: az, bx: bx, bz: bz, w: rd.width, name: k,
          x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz)
        })
      }
    }
  })()
  var STARTER_STREAM_SEGS = []
  ;(function () {
    var st = STARTER.stream
    for (var i = 0; i < st.length - 1; i++) {
      var ax = st[i][0], az = st[i][1], bx = st[i + 1][0], bz = st[i + 1][1]
      STARTER_STREAM_SEGS.push({
        ax: ax, az: az, bx: bx, bz: bz,
        x0: Math.min(ax, bx), x1: Math.max(ax, bx), z0: Math.min(az, bz), z1: Math.max(az, bz)
      })
    }
  })()
  var STARTER_ROAD_PAD = 9
  function starterRoadDistance(x, z) {
    var best = 1e9
    for (var i = 0; i < STARTER_ROAD_SEGS.length; i++) {
      var s = STARTER_ROAD_SEGS[i]
      var pad = s.w + STARTER_ROAD_PAD
      if (x < s.x0 - pad || x > s.x1 + pad || z < s.z0 - pad || z > s.z1 + pad) continue
      var d = segDist(x, z, s.ax, s.az, s.bx, s.bz) - s.w
      if (d < best) best = d
    }
    return best
  }
  function starterRoadNameAt(x, z) {
    var best = 1e9, name = ''
    for (var i = 0; i < STARTER_ROAD_SEGS.length; i++) {
      var s = STARTER_ROAD_SEGS[i]
      var pad = s.w + STARTER_ROAD_PAD
      if (x < s.x0 - pad || x > s.x1 + pad || z < s.z0 - pad || z > s.z1 + pad) continue
      var d = segDist(x, z, s.ax, s.az, s.bx, s.bz) - s.w
      if (d < best) { best = d; name = s.name }
    }
    return name
  }
  function starterStreamDistance(x, z) {
    var best = 1e9
    for (var i = 0; i < STARTER_STREAM_SEGS.length; i++) {
      var s = STARTER_STREAM_SEGS[i]
      if (x < s.x0 - STARTER_ROAD_PAD || x > s.x1 + STARTER_ROAD_PAD || z < s.z0 - STARTER_ROAD_PAD || z > s.z1 + STARTER_ROAD_PAD) continue
      var d = segDist(x, z, s.ax, s.az, s.bx, s.bz)
      if (d < best) best = d
    }
    return best
  }
  function starterPondE(x, z) {
    var best = 1e9
    var ps = STARTER.ponds
    for (var i = 0; i < ps.length; i++) {
      var p = ps[i]
      var ex = (x - p.x) / p.rx, ez = (z - p.z) / p.rz
      var e = Math.sqrt(ex * ex + ez * ez)
      if (e < best) best = e
    }
    return best
  }

  // ── 섬 모양 · 지형 높이 (순수 함수 — 서버 생성기와 QA·지도 렌더가 같이 쓴다) ──
  function shapeRadius(isl, dx, dz) {
    if (isl && isl.id === STARTER_ID) return starterShapeRadius(dx, dz)
    return STARTER.radius * 0.95
  }
  function insideIsland(isl, dx, dz) {
    var r = Math.sqrt(dx * dx + dz * dz)
    return r <= shapeRadius(isl, dx, dz)
  }
  function terrainHeight(isl, dx, dz) {
    if (isl && isl.id === STARTER_ID) return starterHeightAt(dx, dz)
    return TOP_Y
  }

  // ── 섬 판정 도우미 ───────────────────────────────────────────
  function islandById(id) { return ISLAND_BY_ID[String(id || '')] || null }
  function poiById(id) { return POI_BY_ID[String(id || '')] || null }
  function continentById(id) { return CONTINENT_BY_ID[String(id || '')] || null }
  function islandAt(x, z, margin) {
    var ex = Number(x), ez = Number(z)
    if (!isFinite(ex) || !isFinite(ez)) return null
    var mg = margin || 0
    if (starterInsideWithMargin(ex, ez, mg)) return ISLAND_BY_ID[STARTER_ID] || null
    return null
  }
  function nearestIsland(x, z) {
    var ex = Number(x), ez = Number(z)
    if (!isFinite(ex) || !isFinite(ez)) return null
    return ISLAND_BY_ID[STARTER_ID] || null
  }
  function nextIsland(id) { return null }
  function portalPoiOf(islandId) {
    var isl = islandById(islandId)
    if (!isl) return null
    for (var i = 0; i < isl.pois.length; i++) if (isl.pois[i].type === 'portal') return isl.pois[i]
    return null
  }
  function villagePoiOf(islandId) {
    var isl = islandById(islandId)
    if (!isl) return null
    for (var i = 0; i < isl.pois.length; i++) if (isl.pois[i].type === 'village') return isl.pois[i]
    return null
  }
  function inSafeZone(x, z) {
    var ex = Number(x), ez = Number(z)
    if (!isFinite(ex) || !isFinite(ez)) return false
    var c = STARTER.village
    var dx = ex - c.x, dz = ez - c.z
    if (dx * dx + dz * dz <= (SAFE_R + 0.5) * (SAFE_R + 0.5)) return true
    // 캠프 칸도 안전지대 안
    if (ex >= STARTER.camp.x0 && ex <= STARTER.camp.x1 + 1 && ez >= STARTER.camp.z0 && ez <= STARTER.camp.z1 + 1) return true
    return false
  }
  function distToVillage(islandId, x, z) {
    var dx = Number(x) - STARTER.village.x, dz = Number(z) - STARTER.village.z
    return Math.sqrt(dx * dx + dz * dz)
  }

  // ── 해금 · 방문 목록 문자열 도우미 ──────────────────────────
  function parseUnlocked(csv) {
    var out = {}
    out[STARTER_ID] = true
    var parts = String(csv || '').split(',')
    for (var i = 0; i < parts.length; i++) {
      var s = parts[i].replace(/^\s+|\s+$/g, '')
      if (s && ISLAND_BY_ID[s]) out[s] = true
    }
    return out
  }
  function unlockedCsv(map) {
    var out = []
    for (var i = 0; i < ISLANDS.length; i++) {
      var id = ISLANDS[i].id
      if (map && map[id]) out.push(id)
    }
    if (out.indexOf(STARTER_ID) < 0) out.unshift(STARTER_ID)
    return out.join(',')
  }
  function unlockedList(csv) {
    var m = parseUnlocked(csv)
    var out = []
    for (var i = 0; i < ISLANDS.length; i++) if (m[ISLANDS[i].id]) out.push(ISLANDS[i].id)
    return out
  }
  function parseVisited(csv) {
    var out = {}
    var parts = String(csv || '').split(',')
    for (var i = 0; i < parts.length; i++) {
      var s = parts[i].replace(/^\s+|\s+$/g, '')
      if (s && POI_BY_ID[s]) out[s] = true
    }
    return out
  }
  function visitedCsv(map) {
    var out = []
    for (var i = 0; i < POIS.length; i++) {
      var id = POIS[i].id
      if (map && map[id]) out.push(id)
    }
    return out.join(',')
  }
  function builtFlagKey(id) { return BUILT_KEY_PREFIX + String(id) }

  // 보스 좌표를 STARTER 에 채운다 (보스 투기장 높이 계산·지도가 바로 쓰도록)
  ;(function () {
    for (var i = 0; i < RAW.length; i++) {
      for (var j = 0; j < RAW[i].pois.length; j++) {
        if (RAW[i].pois[j][0] === 'boss') {
          STARTER.boss = { x: RAW[i].cx + RAW[i].pois[j][3], z: RAW[i].cz + RAW[i].pois[j][4] }
        }
      }
    }
    if (!STARTER.boss) STARTER.boss = { x: 377, z: -319 }
  })()
  expand()

  // ── 서버 · 클라 다리 그릇 ───────────────────────────────────
  var srv = {}   // RRPG_Continent_Server_v1.js · RRPG_Portal_Server_v1.js · RRPG_Server_v1.js 가 채움
  var cli = {}   // RRPG_Map_Client_v1.js 가 채움

  return {
    VERSION: VERSION,
    CH: CH, ACT: ACT,
    DIM: DIM, TOP_Y: TOP_Y, SAFE_R: SAFE_R, PORTAL_R: PORTAL_R, NAV_DONE_R: NAV_DONE_R,
    STARTER_ID: STARTER_ID, UNLOCK_KEY: UNLOCK_KEY, VISITED_KEY: VISITED_KEY, NAV_KEY: NAV_KEY, BUILT_KEY_PREFIX: BUILT_KEY_PREFIX,
    STARTER_BUILT_KEY: STARTER_BUILT_KEY, STARTER_LEGACY_BUILT_KEY: STARTER_LEGACY_BUILT_KEY, STARTER_LEGACY_BUILT_KEYS: STARTER_LEGACY_BUILT_KEYS,
    STARTER: STARTER,
    MAP: MAP, worldToTex: worldToTex, texToWorld: texToWorld, projectWorld: projectWorld,
    ZONES: ZONES, zoneById: zoneById,
    POI_TYPES: POI_TYPES, LEGEND: LEGEND,
    CONTINENTS: CONTINENTS, CONTINENT_BY_ID: CONTINENT_BY_ID,
    ISLANDS: ISLANDS, ISLAND_BY_ID: ISLAND_BY_ID,
    POIS: POIS, POI_BY_ID: POI_BY_ID,
    clamp: clamp, smooth: smooth, round2: round2, hash2: hash2, hash3: hash3,
    shapeRadius: shapeRadius, insideIsland: insideIsland, terrainHeight: terrainHeight,
    starterShapeRadius: starterShapeRadius, starterIsletAt: starterIsletAt,
    starterInsideWithMargin: starterInsideWithMargin, insideStarter: insideStarter,
    starterHeightAt: starterHeightAt, starterZoneOf: starterZoneOf, starterCliffAt: starterCliffAt,
    starterBossArenaFloorY: starterBossArenaFloorY,
    starterRoadDistance: starterRoadDistance, starterRoadNameAt: starterRoadNameAt,
    starterStreamDistance: starterStreamDistance, starterPondE: starterPondE,
    islandById: islandById, poiById: poiById, continentById: continentById,
    islandAt: islandAt, nearestIsland: nearestIsland, nextIsland: nextIsland,
    portalPoiOf: portalPoiOf, villagePoiOf: villagePoiOf,
    inSafeZone: inSafeZone, distToVillage: distToVillage,
    parseUnlocked: parseUnlocked, unlockedCsv: unlockedCsv, unlockedList: unlockedList,
    parseVisited: parseVisited, visitedCsv: visitedCsv,
    builtFlagKey: builtFlagKey,
    srv: srv, cli: cli
  }
})()
