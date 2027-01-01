// kubejs/client_scripts/RRPG_Map_Client_v1.js
// 🗺️ RRPG 3개 섬 모험 월드 지도 — 모노 다크 글래스 리뉴얼 (2027-01-02 · map_glass · RS-A / PF-C / AT-B v2)
// 필요: kubejs/startup_scripts/RRPG_World_Shared_v1.js + 서버 RRPG_Portal_Server_v1.js · RRPG_Server_v1.js
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   · 전체 화면 지도를 없애고, 인벤 통합 카드 프레임(창 512×302 + 왼쪽 탭 독 · '메뉴' 탭 활성 · MenuCore.dockTabRects) 안에서 지도가 열린다.
//   · 2027-01-02 모노 다크 글래스 리뉴얼 — 남아 있던 양피지 틀·독·버튼·팝업을 버리고 반투명 옵시디언 유리 +
//     1px 흰 하이라이트 보더 + Phosphor 글리프(에메랄드 활성 · 골드 포인트)로 통일.
//     · 텍스처 assets/kubejs/textures/gui/map_glass/ (MG · 9-slice + 글로우 + 아이콘 아틀라스) + rrpg_map(섬 PNG·마커)
//       없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백(검정 뭉개짐 방지).
//     · 모든 blit 은 rawBlit 하나를 거친다 — RenderSystem.enableBlend / defaultBlendFunc /
//       setShaderColor(1,1,1,1) → 틴트 → g.blit → finally 복원.
//     · 짙은 밤바다(옵시디언 해역) 위에 섬 PNG 3장을 제 자리에 blit — 마커·라벨·뱃길·구역 경계는 그대로.
//   · 지도 그림은 실제 섬 지형을 1:1 로 구운 PNG 텍스처(starter_map.png · 1024×1024 · 월드 [-640,640])를
//     rawBlit 으로 표시한다 — 해안선·수심·모래·바이옴 색·길·연못·개울·다리·광장·관문·폐허까지.
//   · 마커(마을 · 사냥터 · 포탈) + 이름 라벨 + KubejsRPG 스타일 클릭 팝업(취소 · 정보 · 길 안내 · 이동)
//     미방문 사냥터는 "한 번 가 본 뒤부터 이동할 수 있습니다" 안내 + [이동] 잠금.
//     마을(모험가 광장) · 모험가 포탈 · 한 번 방문한 장소는 바로 이동할 수 있다(서버 rrpg:map_act warp).
//   · 부드러운 휠 줌(0.6x~4.0x · 커서 기준 앵커 · 상단 −/%/＋ 칩) · 드래그 이동 · 빈 곳 더블클릭/`R`/0: 처음 배율로 리셋 ·
//     마커 더블클릭: 바로 이동 · ESC 닫기 · 3D 위치 핑(RRPG_NavPing_Client_v1)과 st.nav 공유.
//   · v13(2026-12-28): 구역 경계(ZONE_RINGS) · 마커(부두 dock) · 지도 텍스처를 v13 시작 섬 기준으로 갱신.
//   · v14(2026-12-28) 통합 월드 지도 — 섬별 지도 전환(⇄ 필터)을 없앴다:
//       - 지도는 "월드 좌표 그대로" 한 좌표계로 그린다. 1섬(시작의 섬) · 2섬(잿빛 왕관) · 3섬(침몰한 산호 도시) · 모험가 마을(-1000,540)이
//         실제 거리 비율 그대로 놓여, 축소하면 한 화면에 전부 보이고 확대하면 해당 섬이 선명하게 크다(섬별 1024² 텍스처를 제 위치에 blit).
//       - 머리띠의 [전체] [1섬] [2섬] [3섬] 칩 = 카메라를 그 섬으로 이동(포커스). 숨김/필터가 아니라 카메라 이동이다.
//       - 사냥터 마커 LOD: 아주 멀리(통합 뷰)엔 사냥터 0개(섬·구역 이름과 마을·관문·부두·보스만) · 중간엔 구역당 대표 1~2곳만 작은 아이콘 · 가까이엔 화면 안 사냥터.
//       - 뱃길 점선: 1섬 고대 폐허 부두 ↔ 2섬 모래 관문 · 2섬 잿불 대장간 폐허 부두 ↔ 3섬 산호 부두 · 안전구역 마을 출발 포탈 ↔ 1섬 시작 지점(-497,269).
//   · v15(2026-12-28) 비대칭 RPG 월드맵 — 섬 좌표 자체를 비대칭으로 옮겼다(디스플레이 오프셋 없음 · 실제 월드 1:1):
//       - 시작의 섬(0,0) · 잿빛 왕관(3000,-650 · 북동) · 침몰한 산호 도시(2300,1800 · 남동) · 모험가 마을(-1000,540).
//       - 3개 섬 PNG 는 바다 알파 투명 컷아웃(네모 테두리 0) · 구워진 글자 0 → 동적 라벨만 표시.
//       - 바다 배경: 짙은 옵시디언 밤바다 그라데이션 + 미세 해도 격자 · 등심선 · 나침반. 뱃길 3개는 자연스러운 cubic 베지어 곡선 점선.
//   · v16(2026-12-31) 1·2·3섬 마커 1:1 동기화 — 1섬 v16(새 동선 13구간 · H1~H14 · 보스 입구 443,-285 · 다음 섬 부두 544,148) · 2·3섬 v4.
//       - 뱃길 점선 좌표를 POI 표(poiById)에서 직접 읽어 옛 v3 좌표(2099,-481 · 1527,1917) 제거 · 사냥터 아이콘이 랜드마크 아이콘과 겹치면 확대 전까지 접음 · 범례 호버 툴팁.
//   · 구역 호버: 마우스를 구역 위(또는 그 구역 마커·이름 라벨·상단 구역 칩)에 올리면 그 구역 경계(ZONE_RINGS — 실제
//     starterZoneOf 경계 그대로)가 약한 반투명 채움 + 흰/은빛 외곽선으로 밝아지고 `구역 이름 · 적정 레벨 Lv X~Y` 툴팁이 뜬다.
//   · 여는 법: /대륙지도 · /RRPG지도 · /지도(대륙지도 별칭) · 메뉴의 지도 카드 · 각 화면의 지도 버튼(RRPGWorld.cli.open)
//
// ── 그리기 규칙 ────────────────────────────────────────────────────
//   · 텍스처: map_glass(옵시디언 유리 9조각·아이콘 아틀라스) + rrpg_map(starter_map · marker_*.png). 없으면 fill 폴백.
//   · Rhino: var 만 · 화살표 함수/템플릿/구조분해 금지 · 8자리 색은 |0 · drawString 시그니처 명시.
(function () {
  var W = (typeof global !== 'undefined' && global && global.RRPGWorld) ? global.RRPGWorld : null
  if (!W) {
    console.error('[시작지도] kubejs/startup_scripts/RRPG_World_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[시작지도] '
  var MCORE = (typeof global !== 'undefined' && global && global.MenuCore) ? global.MenuCore : null

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var mc = McMinecraft.getInstance()
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e0) { McScreen = null }
  if (!McScreen) { console.error(logTag + 'Screen 클래스를 읽지 못했습니다.'); return }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS) { RenderSysCls = null }

  // ══════════════════════════════════════════════════════════════
  // 1. 색 — 모노 다크 글래스 (RS-A · PF-C · AT-B v2 · party_glass 와 같은 값)
  //    그리기 코드가 쓰는 양피지 이름을 그대로 옮겨 쓰고 값만 옵시디언 유리 팔레트로 바꿨다.
  // ══════════════════════════════════════════════════════════════
  var C = {
    ink: (0xFFF2F5FA | 0), inkSoft: (0xFFAEB8C6 | 0), inkFaint: (0xFF7C8796 | 0),
    inkBrown: (0xFFFFE4A5 | 0), inkGold: (0xFFF0C878 | 0),
    paper: (0xCC12161E | 0), paperHi: (0xCC1B222D | 0), paperDk: (0xCC0E1219 | 0),
    card: (0xCC11151C | 0), cardHi: (0xCC171C25 | 0), popup: (0xFB0B0C10 | 0), popupHi: (0xCC1D242F | 0),
    line: (0x33FFFFFF | 0), lineSoft: (0x1FFFFFFF | 0), edgeDark: (0x42FFFFFF | 0),
    offwhite: (0xFFF5F7FA | 0), cream: (0xFFF5F7FA | 0),
    sage: (0xFF34D399 | 0), sageHi: (0xFF6EE7B7 | 0), sageDk: (0xFF0E3A2C | 0), sageDeep: (0xFF6EE7B7 | 0), sageLight: (0xFF6EE7B7 | 0),
    red: (0xFFFF7A70 | 0), redHi: (0xFFFFA8A0 | 0),
    gold: (0xFFF0C878 | 0), goldHi: (0xFFFFE4A5 | 0), goldDk: (0xFF8A6A2C | 0),
    sea: (0xFF0E1B2B | 0), seaDeep: (0xFF070C14 | 0),
    overlay: (0xE60C1017 | 0), overlaySoft: (0xCC0C1017 | 0), overlayEdge: (0x66FFFFFF | 0),
    white: (0xFFF5F7FA | 0), shadow: (0x80030508 | 0), shade: (0x33030508 | 0),
    outline: (0xEE05080C | 0), label: (0xFFF7F9FC | 0), disabled: (0xCC12161E | 0), disabledTxt: (0xFF7C8796 | 0)
  }
  var WHITE = (0xFFF5F7FA | 0)
  var SOLID_WHITE = (0xFFF5F7FA | 0)
  var SOFT_WHITE = (0xFFDDE3EC | 0)
  var MUTED = (0xFFB0B8C5 | 0)
  var FAINT = (0xFF7C8796 | 0)
  var EMERALD = (0xFF34D399 | 0)
  var EMERALD_HI = (0xFF6EE7B7 | 0)
  var GOLD = (0xFFF0C878 | 0)
  var GOLD_HI = (0xFFFFE4A5 | 0)
  var RED = (0xFFFF7A70 | 0)
  var RED_HI = (0xFFFFA8A0 | 0)
  var DARK_TXT = (0xFF07221A | 0)

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 — map_glass(옵시디언 유리 9조각·아이콘) + rrpg_map(지도 PNG·마커)
  //    size = 실제 PNG px · corner = 9조각 모서리 논리 px (텍스처 한 변 = 4×corner px = 2×corner 논리)
  //    map_glass_art/build_textures.py · Map_Client_v1.js 와 같은 값
  // ══════════════════════════════════════════════════════════════
  var MG = 'textures/gui/map_glass/'
  var RM = 'textures/gui/rrpg_map/'
  var TEXDEF = {
    win9: { path: MG + 'win9.png', size: [56, 56], corner: 14 },
    shadow9: { path: MG + 'shadow9.png', size: [56, 56], corner: 14 },
    popupBg: { path: MG + 'popupBg.png', size: [56, 56], corner: 14 },
    panel: { path: MG + 'panel.png', size: [40, 40], corner: 10 },
    well: { path: MG + 'well.png', size: [40, 40], corner: 10 },
    card: { path: MG + 'card.png', size: [28, 28], corner: 7 },
    chip: { path: MG + 'chip.png', size: [28, 28], corner: 7 },
    pillOff: { path: MG + 'pillOff.png', size: [28, 28], corner: 7 },
    pillHov: { path: MG + 'pillHov.png', size: [28, 28], corner: 7 },
    pillOn: { path: MG + 'pillOn.png', size: [28, 28], corner: 7 },
    btn: { path: MG + 'btn.png', size: [24, 24], corner: 6 },
    btnHover: { path: MG + 'btnHover.png', size: [24, 24], corner: 6 },
    btnPrimary: { path: MG + 'btnPrimary.png', size: [24, 24], corner: 6 },
    btnPrimaryHover: { path: MG + 'btnPrimaryHover.png', size: [24, 24], corner: 6 },
    btnOff: { path: MG + 'btnOff.png', size: [24, 24], corner: 6 },
    closeC: { path: MG + 'closeC.png', size: [36, 36], corner: 9 },
    closeCHov: { path: MG + 'closeCHov.png', size: [36, 36], corner: 9 },
    tabOn: { path: MG + 'tabOn.png', size: [28, 28], corner: 7 },
    tabOff: { path: MG + 'tabOff.png', size: [28, 28], corner: 7 },
    tabHov: { path: MG + 'tabHov.png', size: [28, 28], corner: 7 },
    tipBg: { path: MG + 'tipBg.png', size: [32, 32], corner: 8 },
    glow: { path: MG + 'glow.png', size: [128, 128], corner: 0 },
    fillTint: { path: MG + 'fillTint.png', size: [16, 16], corner: 4 },
    icons: { path: MG + 'icons.png', size: [1024, 64], corner: 0 },
    map: { path: RM + 'starter_map.png', size: [1024, 1024], corner: 0 },
    map2: { path: RM + 'island2_map.png', size: [1024, 1024], corner: 0 },
    map3: { path: RM + 'island3_map.png', size: [1024, 1024], corner: 0 },
    mk_village: { path: RM + 'marker_village.png', size: [16, 16], corner: 0 },
    mk_hunt: { path: RM + 'marker_hunt.png', size: [16, 16], corner: 0 },
    mk_portal: { path: RM + 'marker_portal.png', size: [16, 16], corner: 0 },
    mk_boss: { path: RM + 'marker_boss.png', size: [16, 16], corner: 0 },
    mk_dock: { path: RM + 'marker_dock.png', size: [16, 16], corner: 0 },
    mk_player: { path: RM + 'marker_player.png', size: [16, 16], corner: 0 },
    mk_flag: { path: RM + 'marker_flag.png', size: [16, 16], corner: 0 }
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
  var TX = { tried: false, map: {}, n: 0, fail: 0 }

  function txRl(full) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { if (typeof RL.parse === 'function') return RL.parse(String(full)) } catch (e0) {}
      try { if (typeof RL.tryParse === 'function') return RL.tryParse(String(full)) } catch (e1) {}
      return null
    } catch (e2) { return null }
  }
  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) { TX.tried = false; return }
      for (var k in TEXDEF) {
        if (!Object.prototype.hasOwnProperty.call(TEXDEF, k)) continue
        try {
          var rl = txRl(TEXDEF[k].path)
          if (!rl) continue
          var res = rm.getResource(rl)
          var ok = false
          try { ok = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true)) } catch (eP) { ok = false }
          if (ok) TX.map[k] = rl
        } catch (eOne) {}
      }
    } catch (eAll) { TX.tried = false }
  }
  function hasTex(key) {
    if (!TX.tried) txInit()
    return !!TX.map[key]
  }
  function rgbOf(col) {
    var c = col | 0
    return { r: (c >> 16) & 0xFF, g: (c >> 8) & 0xFF, b: c & 0xFF, a: (c >>> 24) & 0xFF }
  }

  // ── 블렌드 가드 — 모든 blit 은 rawBlit 하나를 거친다 ─────────
  function blendBegin() {
    var prev = null
    if (!RenderSysCls) return prev
    try {
      var c = RenderSysCls.getShaderColor()
      if (c && c.length >= 4) prev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
    } catch (eC) { prev = null }
    try { RenderSysCls.enableBlend() } catch (eB) {}
    try { RenderSysCls.defaultBlendFunc() } catch (eF) {}
    try { RenderSysCls.setShaderColor(1, 1, 1, 1) } catch (eS) {}
    return prev
  }
  function blendEnd(prev) {
    if (!RenderSysCls) return
    try {
      if (prev && prev.length >= 4) RenderSysCls.setShaderColor(prev[0], prev[1], prev[2], prev[3])
      else RenderSysCls.setShaderColor(1, 1, 1, 1)
    } catch (e0) {}
    try { RenderSysCls.enableBlend() } catch (e1) {}
    try { RenderSysCls.defaultBlendFunc() } catch (e2) {}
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
      if (tr !== 1 || tg !== 1 || tb !== 1 || ta !== 1) {
        try { if (RenderSysCls) RenderSysCls.setShaderColor(tr, tg, tb, ta) } catch (eTint) {}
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

  // 색 틴트 파일 전체 blit — col 은 0xAARRGGBB, am 은 추가 알파 배율
  function txTintFull(g, key, x, y, w, h, col, am) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def) return false
    var c = rgbOf(col)
    var a = (c.a / 255) * (am === undefined ? 1 : am)
    return rawBlit(g, rl, x, y, w, h, 0, 0, def.size[0], def.size[1], def.size[0], def.size[1], c.r / 255, c.g / 255, c.b / 255, a)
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

  // 파일 조각 blit — 목적 크기와 소스 사각형을 따로 준다 (섬 PNG·마커 PNG)
  function txBlit(g, key, dx, dy, dw, dh, u, v, sw, sh) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var def = TEXDEF[key]
    if (!rl || !def) return false
    dx = Math.round(dx); dy = Math.round(dy); dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || !(sw > 0) || !(sh > 0)) return true
    if (!rawBlit(g, rl, dx, dy, dw, dh, u, v, sw, sh, def.size[0], def.size[1], 1, 1, 1, 1)) {
      delete TX.map[key]
      return false
    }
    TX.n++
    return true
  }
  // 아이콘 아틀라스 — 좌상단 (x, y) 기준 size 정사각형 · 셰이더 색 틴트(0..1 배율)
  function txIcon(g, name, x, y, size, tr, tg, tb, ta) {
    var idx = ICON_IDX[name]
    if (idx === undefined) return false
    if (!TX.tried) txInit()
    var rl = TX.map.icons
    var def = TEXDEF.icons
    if (!rl) return false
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
  // 마커 아이콘 (16×16 PNG) — 실패하면 fill 폴백
  function txMarker(g, key, cx, cy, size) {
    var s = size || 16
    var x = Math.round(cx - s / 2), y = Math.round(cy - s / 2)
    if (txBlit(g, key, x, y, s, s, 0, 0, 16, 16)) return true
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 그리기 기본
  // ══════════════════════════════════════════════════════════════
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return false
    var x0 = Math.round(Number(x) || 0)
    var y0 = Math.round(Number(y) || 0)
    try { g.fill(x0, y0, x0 + ww, y0 + hh, col | 0) } catch (e) { return false }
    return true
  }
  function boxBorder(g, x, y, w, h, col) {
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }
  function vgrad(g, x, y, w, h, top, bot) {
    var steps = Math.max(1, Math.min(24, Math.round(h)))
    var sh = h / steps
    for (var i = 0; i < steps; i++) {
      var t = steps <= 1 ? 0 : i / (steps - 1)
      var c = mixColor(top, bot, t)
      fillRect(g, x, y + i * sh, w, Math.ceil(sh), c)
    }
  }
  function mixColor(c1, c2, t) {
    var a1 = (c1 >>> 24) & 0xFF, r1 = (c1 >> 16) & 0xFF, g1 = (c1 >> 8) & 0xFF, b1 = c1 & 0xFF
    var a2 = (c2 >>> 24) & 0xFF, r2 = (c2 >> 16) & 0xFF, g2 = (c2 >> 8) & 0xFF, b2 = c2 & 0xFF
    var k = Math.max(0, Math.min(1, Number(t) || 0))
    return (((Math.round(a1 + (a2 - a1) * k)) << 24) | ((Math.round(r1 + (r2 - r1) * k)) << 16) | ((Math.round(g1 + (g2 - g1) * k)) << 8) | Math.round(b1 + (b2 - b1) * k)) | 0
  }
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x), y0 = Math.round(y), sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, color | 0, sh); return }
    } catch (e0) {}
    try { g.drawString(font, s, x0, y0, color | 0, sh); return } catch (e1) {}
    try { g.drawString(font, s, x0, y0, color | 0) } catch (e2) {}
  }
  var widthCache = {}
  function strW(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    var v = widthCache[s]
    if (v !== undefined) return v
    var w = 0
    try { w = Number(font.width(s)) } catch (e) { w = s.length * 6 }
    if (!isFinite(w)) w = s.length * 6
    widthCache[s] = w
    return w
  }
  function fit(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (maxW <= 0) return ''
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '..') > maxW) out = out.substring(0, out.length - 1)
    return out + '..'
  }
  function wrapText(font, text, maxW, maxLines) {
    var s = String(text === undefined || text === null ? '' : text)
    var lines = []
    var cur = ''
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (ch === '\n') { lines.push(cur); cur = ''; continue }
      if (strW(font, cur + ch) > maxW && cur.length > 0) {
        lines.push(cur)
        cur = ch
        if (lines.length >= maxLines) break
      } else cur += ch
    }
    if (lines.length < maxLines && cur.length > 0) lines.push(cur)
    return lines
  }
  function drawCenter(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(cx - strW(font, s) / 2), y, color, shadow)
  }
  function drawRight(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(right - strW(font, s)), y, color, shadow)
  }
  function drawTextScaled(g, font, text, x, y, scale, color, shadow) {
    var p = g.pose()
    p.pushPose()
    p.translate(x, y, 0)
    p.scale(scale, scale, 1)
    drawStr(g, font, text, 0, 0, color, shadow)
    p.popPose()
  }
  function drawCenterScaled(g, font, text, cx, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawTextScaled(g, font, s, cx - (strW(font, s) * scale) / 2, y, scale, color, shadow)
  }
  // 검은 테두리가 있는 지도 라벨 (지도 위에서 잘 읽히게)
  function drawLabelOutlined(g, font, text, x, y, color) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, x - 1, y, C.outline, false)
    drawStr(g, font, s, x + 1, y, C.outline, false)
    drawStr(g, font, s, x, y - 1, C.outline, false)
    drawStr(g, font, s, x, y + 1, C.outline, false)
    drawStr(g, font, s, x, y, color, false)
  }
  function hit(mx, my, x, y, w, h) { return mx >= x && mx <= x + w && my >= y && my <= y + h }
  function playClick() {
    try {
      var SE = Java.loadClass('net.minecraft.sounds.SoundEvents')
      var Sim = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance')
      var ev = SE.UI_BUTTON_CLICK
      if (ev && typeof Sim.forUI === 'function' && mc.getSoundManager) {
        var inst = Sim.forUI(typeof ev.value === 'function' ? ev.value() : ev, 1.0, 0.08)
        mc.getSoundManager().play(inst)
      }
    } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 화면 배치 — 설계 좌표 560×302 = [왼쪽 7탭 독 48] + [창 512×302]
  // ══════════════════════════════════════════════════════════════
  var TOTAL_W = 560
  var HT = 302
  var WX = 48
  var WW = 512
  var WH = 302
  var TAB_W = 48
  var TAB_H = 28
  var TAB_GAP = 2
  var TAB_STEP = TAB_H + TAB_GAP
  var DOCK_TOP = 14
  var DOCK_BOTTOM = 14
  var LAY = { k: 1, ox: 0, oy: 0, sw: 0, sh: 0 }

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
  var ACTIVE_TAB = 'menu'

  // 지도 뷰포트 · 범례 · 구역 카드 자리 (창 기준 상대 좌표 + WX)
  var VX = WX + 10, VY = 42, VW = 492, VH = 222
  var LX = WX + 10, LY = 268, LW = 492, LH = 30
  // 구역 안내 띠 — 뷰포트 위쪽 한 줄 칩 + 현재 구역 상세 한 줄 (지도를 가리지 않게 얇게)
  var ZX = VX + 6, ZY = VY + 4, ZW = VW - 12, ZH = 31

  var TEX_SIZE = W.MAP.TEX
  var WORLD_R = W.MAP.WORLD
  // ── v15 실제 월드 좌표 1:1 통합 지도 (비대칭 RPG 배치) ────────────
  //   카메라 st.camX/camY = 실제 월드 블록 좌표. 배율 1.0 = 1섬(1280블록)이 뷰포트 높이(222px)에 꽉 차는 배율 → BASE_PPB.
  //   실제 kubejs:rrpg 섬 중심: 시작의 섬(0,0) · 잿빛 왕관(3000,-650) · 침몰한 산호 도시(2300,1800) · 모험가 마을(-1000,540).
  //   디스플레이 오프셋 없음 — worldToMap / mapToWorld 는 실제 월드 좌표 그대로 1:1 동일하다.
  //   worldMaps() = 섬별 1024² 텍스처가 덮는 실제 월드 사각형(1섬 [-640,640]² · 2섬 1950..4010 × -1760..300 · 3섬 1380..3220 × 895..2735).
  var BASE_PPB = VH / 1280
  var ZOOM_BASE = 1.0
  var ZOOM_MAX = 4.0
  var ZOOM_WHEEL = 1.26
  var ZOOM_KEY = 1.45
  // 카메라가 움직일 수 있는 전체 월드 범위(텍스처 + 마을) 와 실제 내용(육지·마을) 범위(통합 뷰 맞춤 기준)
  var WORLD_VIEW = { x0: -2900, x1: 5800, z0: -2050, z1: 3100 }
  var CONTENT_BOX = { x0: -1110, x1: 4000, z0: -1410, z1: 2360 }
  // 1섬 텍스처(starter_map.png) 왼쪽 아래에 그려진 외해 마을 미니 인셋(투명 배경 + 깨끗한 섬 실루엣만) — 통합 지도에선 이 자리를 비우고,
  //   그 안의 마을 그림을 실제 자리(-1000,540)로 옮겨 그린다.
  //   v15: 미니 인셋 실루엣(중심 86,944 · 알파 bbox x31..136 y884..1002)만 정확히 비우는 좁은 상자 — 본섬 남서 해안(x145..343,y868..929)을 자르지 않는다.
  var INSET_BOX = { x0: 24, y0: 880, x1: 142, y1: 1006 }
  var WORLD_MAPS = null
  function worldMaps() {
    if (WORLD_MAPS) return WORLD_MAPS
    var out = []
    out.push({ id: 'starter', texKey: 'map', texSize: W.MAP.TEX, pxPerBlock: W.MAP.PX_PER_BLOCK,
               wx0: -W.MAP.WORLD, wz0: -W.MAP.WORLD, wx1: W.MAP.WORLD, wz1: W.MAP.WORLD, hasInset: true, landR: 600 })
    var i2 = (typeof W.getIsland2 === 'function') ? W.getIsland2() : null
    if (i2 && i2.MAP) {
      out.push({ id: 'island2', texKey: 'map2', texSize: i2.MAP.tex, pxPerBlock: i2.MAP.pxPerBlock,
                 wx0: i2.OX + i2.MAP.x0, wz0: i2.OZ + i2.MAP.z0, wx1: i2.OX + i2.MAP.x1, wz1: i2.OZ + i2.MAP.z1, landR: 1050 })
    }
    var i3 = (typeof W.getIsland3 === 'function') ? W.getIsland3() : null
    if (i3 && i3.MAP) {
      out.push({ id: 'island3', texKey: 'map3', texSize: i3.MAP.tex, pxPerBlock: i3.MAP.pxPerBlock,
                 wx0: i3.OX + i3.MAP.x0, wz0: i3.OZ + i3.MAP.z0, wx1: i3.OX + i3.MAP.x1, wz1: i3.OZ + i3.MAP.z1, landR: 900 })
    }
    WORLD_MAPS = out
    return out
  }
  function worldMapOf(iid) {
    var ms = worldMaps()
    for (var i = 0; i < ms.length; i++) if (ms[i].id === iid) return ms[i]
    return ms[0]
  }
  // 그 섬 텍스처가 뷰포트 높이에 꼭 차는 포커스 배율 (1섬 = 1.0x · 2섬 = 0.62x · 3섬 = 0.70x)
  function focusZoomOf(iid) {
    var m = worldMapOf(iid)
    if (!m) return 1.0
    var span = Math.max(m.wx1 - m.wx0, m.wz1 - m.wz0)
    if (!(span > 0)) return 1.0
    return (VH / span) / BASE_PPB
  }
  // 통합(전체) 뷰 배율 — 육지·마을 전체가 뷰포트에 들어오는 가장 큰 배율 = 최소 줌
  function zoomMin() {
    var zx = VW / (CONTENT_BOX.x1 - CONTENT_BOX.x0), zz = VH / (CONTENT_BOX.z1 - CONTENT_BOX.z0)
    var z = (zx < zz ? zx : zz) / BASE_PPB
    return z
  }
  function zoomStops() {
    return [zoomMin(), 0.62, 0.8, 1.0, 1.4, 2.0, 2.8, 4.0]
  }
  var ZOOM_MIN = 0.36   // zoomMin() 이 실제 하한을 계산한다 (아래 clampZoom 참고)

  // 구역 경계 폴리곤(월드 좌표 [x,z] 고리들의 목록) — RRPG_World_Shared_v1 의 starterShapeRadius·starterZoneOf·inSafeIsland 를
  // 격자 샘플링(마칭 스퀘어즈 → Chaikin 스무딩 → Douglas-Peucker)해 만든 실제 구역 경계 그대로다 (rrpg_mapzoom_qa/gen_zone_poly.py).
  //   0 = 안전구역 섬(모험가 마을 — 지도 왼쪽 아래 미니 인셋으로 투영) · 1 초원 · 2 숲 · 3 어두운 숲 · 4 늪지
  var ZONE_RINGS = {
    0: [[[-992.0,487.9],[-1005.5,491.5],[-1009.5,494.1],[-1019.6,505.5],[-1023.9,512.2],[-1037.8,524.9],[-1042.0,526.6],[-1046.0,532.0],[-1046.2,536.8],[-1047.4,538.7],[-1047.4,546.5],[-1046.1,548.7],[-1047.3,563.1],[-1039.6,578.5],[-1035.7,582.4],[-1029.3,586.3],[-1025.7,586.4],[-1016.3,590.1],[-988.5,590.1],[-983.0,587.5],[-975.0,574.5],[-972.3,563.2],[-962.6,554.7],[-957.5,544.5],[-956.2,537.2],[-958.5,533.3],[-961.2,522.0],[-967.3,512.0],[-967.4,508.4],[-970.1,501.8],[-981.5,489.1],[-986.0,487.6]]],
    1: [[[-350.5,199.2],[-356.2,205.4],[-356.3,212.1],[-358.8,215.9],[-356.7,220.5],[-360.5,221.7],[-364.9,226.0],[-369.6,226.3],[-375.5,229.2],[-378.3,232.0],[-379.5,235.8],[-390.4,241.2],[-394.6,241.2],[-397.4,239.0],[-400.1,239.0],[-402.0,245.8],[-407.9,248.7],[-415.1,249.0],[-417.3,250.9],[-422.9,246.3],[-427.1,246.3],[-430.2,248.4],[-437.0,241.7],[-440.1,241.5],[-443.7,245.4],[-444.0,257.6],[-449.8,260.9],[-453.8,256.6],[-453.7,247.9],[-451.6,244.8],[-457.0,239.2],[-460.1,239.0],[-467.4,243.5],[-472.1,243.8],[-475.2,245.9],[-480.8,243.0],[-481.7,239.5],[-489.5,229.2],[-495.1,228.5],[-497.9,226.3],[-504.6,226.3],[-508.4,228.8],[-519.6,228.8],[-523.4,231.2],[-539.6,231.3],[-542.9,233.7],[-550.1,234.0],[-553.8,238.4],[-553.3,240.5],[-543.8,250.9],[-543.8,264.6],[-551.0,274.9],[-551.0,280.1],[-547.6,283.5],[-539.5,284.2],[-534.2,289.5],[-531.3,295.4],[-531.5,302.6],[-536.2,308.4],[-533.8,312.9],[-533.3,320.5],[-528.0,325.8],[-524.9,326.5],[-521.7,329.5],[-521.0,337.6],[-517.6,341.0],[-507.9,341.2],[-502.6,336.5],[-495.4,336.3],[-491.7,339.5],[-490.5,343.3],[-487.0,344.2],[-484.0,347.4],[-483.7,357.1],[-478.8,365.4],[-478.8,374.6],[-486.0,379.9],[-486.3,392.1],[-491.0,399.9],[-491.3,404.6],[-493.3,408.0],[-488.0,413.3],[-474.9,419.0],[-468.0,425.8],[-464.2,427.0],[-463.5,435.1],[-458.8,442.9],[-458.3,453.0],[-448.0,465.8],[-440.4,466.3],[-437.6,468.5],[-432.4,469.0],[-429.2,472.0],[-428.8,479.1],[-431.2,482.9],[-431.0,490.1],[-428.0,493.3],[-424.2,494.5],[-423.3,498.0],[-413.0,508.3],[-402.6,513.5],[-397.9,513.8],[-394.6,516.2],[-385.4,516.3],[-374.1,521.2],[-367.9,521.2],[-360.1,516.5],[-352.9,516.2],[-349.6,513.8],[-334.9,513.5],[-325.5,504.2],[-317.0,500.8],[-311.5,495.1],[-311.2,490.4],[-308.8,487.1],[-308.7,480.4],[-306.2,476.6],[-308.7,470.4],[-304.6,466.3],[-299.9,466.5],[-296.2,470.9],[-296.5,475.1],[-303.3,483.0],[-299.1,486.2],[-294.6,483.8],[-289.9,484.0],[-280.5,495.8],[-274.9,496.5],[-272.7,498.4],[-269.6,496.3],[-258.4,496.2],[-254.6,493.8],[-249.9,493.5],[-244.5,490.8],[-241.2,486.6],[-242.0,484.2],[-245.1,483.5],[-248.3,480.5],[-249.0,474.9],[-251.2,472.1],[-251.2,455.4],[-246.5,450.1],[-246.3,442.9],[-253.3,435.5],[-258.7,424.6],[-258.8,405.4],[-261.0,402.6],[-261.3,397.9],[-266.2,386.6],[-266.3,365.4],[-273.8,351.6],[-273.7,342.9],[-271.5,340.1],[-271.0,334.9],[-265.8,324.5],[-261.5,320.1],[-261.0,314.9],[-256.0,304.9],[-251.3,299.6],[-251.2,273.4],[-253.7,269.6],[-254.0,259.9],[-257.3,254.1],[-263.0,256.7],[-270.4,263.7],[-273.0,263.3],[-278.3,258.0],[-284.2,242.0],[-287.0,239.2],[-290.8,238.0],[-291.7,234.5],[-296.0,230.1],[-296.3,225.4],[-301.2,214.6],[-301.5,207.4],[-307.0,199.2],[-309.6,198.8],[-313.4,201.2],[-324.6,201.3],[-330.1,204.0],[-333.5,207.4],[-333.8,214.6],[-335.9,216.2],[-338.5,215.1],[-339.2,207.0],[-347.0,199.2]]],
    2: [[[-28.0,-30.8],[-33.0,-28.3],[-41.0,-20.1],[-41.3,-5.4],[-44.2,0.5],[-49.5,5.8],[-55.1,6.5],[-63.5,12.4],[-63.7,24.6],[-58.8,30.9],[-58.8,39.6],[-62.0,43.3],[-73.4,48.8],[-87.1,48.7],[-95.9,43.8],[-112.1,43.8],[-118.0,46.7],[-132.0,60.8],[-152.9,71.2],[-162.6,71.0],[-167.0,66.7],[-175.8,62.0],[-176.2,67.1],[-174.1,70.2],[-186.2,93.4],[-183.8,97.9],[-183.5,105.1],[-181.3,107.9],[-181.2,124.6],[-176.5,129.9],[-176.0,137.6],[-165.1,148.5],[-159.6,151.2],[-154.9,151.5],[-148.0,158.3],[-137.6,163.5],[-129.5,164.2],[-129.0,172.6],[-132.9,176.2],[-146.6,176.2],[-154.9,171.5],[-157.6,171.5],[-161.0,174.9],[-161.3,184.6],[-163.4,186.2],[-168.0,185.8],[-182.9,173.8],[-187.1,173.8],[-190.4,176.2],[-197.1,176.3],[-199.9,178.5],[-205.1,179.0],[-206.2,180.9],[-206.3,194.6],[-211.0,199.9],[-214.2,208.0],[-220.4,213.7],[-224.6,213.7],[-227.9,211.3],[-234.1,211.2],[-238.3,214.5],[-241.2,220.4],[-241.5,225.1],[-248.5,232.4],[-249.0,237.6],[-253.5,242.4],[-253.8,247.1],[-256.2,250.4],[-256.2,257.1],[-253.8,260.9],[-253.7,269.6],[-251.2,273.4],[-251.3,299.6],[-256.0,304.9],[-261.0,314.9],[-261.5,320.1],[-266.0,324.9],[-273.8,343.4],[-273.5,352.6],[-266.3,365.4],[-266.2,387.1],[-264.0,389.9],[-263.7,394.6],[-258.8,405.4],[-258.7,424.6],[-253.3,435.5],[-246.3,442.9],[-246.5,450.1],[-251.2,455.4],[-251.2,471.6],[-248.8,475.4],[-248.5,480.1],[-245.5,483.3],[-239.6,486.2],[-232.9,486.2],[-227.0,483.3],[-222.6,479.0],[-212.4,478.5],[-205.1,471.5],[-200.4,471.2],[-197.1,468.8],[-192.4,469.0],[-170.5,490.8],[-162.0,494.2],[-143.0,513.3],[-128.4,513.8],[-124.6,511.3],[-117.4,511.5],[-112.0,514.2],[-106.7,519.5],[-105.5,523.3],[-99.6,526.2],[-94.9,526.5],[-85.5,535.8],[-69.1,543.8],[-60.4,543.7],[-49.5,538.3],[-45.1,534.0],[-34.5,533.3],[-31.5,530.1],[-31.2,525.4],[-28.8,522.1],[-28.3,514.5],[-20.5,506.7],[-14.5,505.8],[-13.3,502.0],[-4.1,493.8],[0.1,494.0],[1.2,495.9],[1.2,507.1],[-3.3,513.0],[-0.1,516.0],[4.6,516.3],[10.5,519.2],[25.2,533.4],[30.8,528.0],[39.0,509.9],[44.5,504.2],[50.4,501.3],[55.1,501.0],[62.0,494.2],[65.5,493.3],[89.5,469.2],[97.1,468.7],[108.4,463.8],[112.1,463.8],[115.5,465.8],[121.2,459.1],[121.2,450.4],[118.0,446.7],[110.9,443.8],[105.1,448.5],[102.0,448.3],[98.8,443.4],[103.5,437.6],[103.5,434.9],[102.1,433.8],[94.9,434.0],[87.7,440.9],[84.2,438.0],[83.8,435.4],[92.4,426.5],[97.1,426.3],[99.9,428.5],[103.0,428.3],[105.8,425.5],[106.7,422.0],[110.4,418.8],[115.1,419.0],[122.4,426.0],[130.1,426.0],[135.5,423.3],[138.3,420.5],[139.5,416.7],[147.6,416.0],[153.5,410.1],[153.8,405.4],[156.2,401.6],[156.2,395.4],[153.8,391.6],[153.7,377.9],[148.0,371.7],[144.2,370.5],[141.3,364.6],[141.2,358.4],[149.5,349.2],[158.3,345.5],[158.8,337.9],[161.2,334.6],[161.2,312.9],[158.3,307.0],[154.0,302.6],[154.2,294.5],[165.1,293.5],[175.5,288.3],[180.4,283.8],[185.1,284.0],[190.2,288.4],[194.9,284.0],[202.6,283.5],[207.4,279.0],[212.9,276.3],[220.1,276.0],[232.4,266.5],[237.6,266.0],[242.0,261.7],[250.5,258.3],[259.9,249.0],[280.1,248.5],[284.5,244.2],[293.0,240.8],[296.2,236.6],[296.2,227.9],[293.8,224.1],[293.8,220.4],[295.9,217.3],[290.5,211.7],[284.6,208.8],[282.0,209.2],[275.5,215.8],[272.0,216.7],[262.6,226.0],[247.6,233.5],[240.4,233.7],[212.0,220.8],[206.5,212.6],[206.2,207.9],[203.3,202.0],[197.6,199.0],[190.4,198.7],[186.6,196.2],[142.9,196.2],[127.6,186.5],[122.4,186.0],[107.4,178.5],[100.5,171.7],[95.1,169.0],[75.9,168.8],[69.5,165.8],[66.3,159.6],[66.2,147.9],[61.3,139.6],[61.3,125.4],[64.9,121.5],[70.4,118.8],[77.6,118.5],[80.8,115.5],[83.7,109.6],[83.8,100.4],[86.2,96.6],[86.2,70.4],[84.0,67.6],[81.0,54.9],[76.5,47.6],[76.0,42.4],[70.8,32.0],[64.0,25.1],[60.8,17.0],[53.0,9.2],[39.5,3.3],[31.7,-4.5],[25.5,-15.8],[19.6,-18.7],[14.9,-19.0],[12.1,-21.2],[7.4,-21.5],[-7.9,-31.2]]],
    3: [[[-115.5,-488.3],[-122.9,-483.8],[-131.6,-483.8],[-135.4,-481.3],[-144.6,-481.2],[-152.9,-476.3],[-159.6,-476.3],[-167.3,-480.9],[-170.4,-478.8],[-182.1,-478.7],[-188.3,-473.0],[-189.9,-469.0],[-194.6,-468.7],[-197.9,-466.3],[-207.1,-466.2],[-210.4,-463.8],[-219.6,-463.8],[-225.2,-468.4],[-231.0,-462.6],[-231.7,-457.0],[-243.3,-445.5],[-248.5,-435.1],[-249.5,-429.2],[-252.1,-428.8],[-255.9,-431.2],[-271.6,-431.2],[-275.4,-433.7],[-278.3,-433.0],[-278.7,-430.4],[-276.2,-426.6],[-276.2,-417.9],[-271.5,-412.6],[-271.0,-404.9],[-264.2,-398.0],[-258.5,-382.4],[-253.0,-376.7],[-247.1,-373.8],[-242.4,-373.5],[-239.6,-371.3],[-234.9,-371.0],[-232.1,-368.8],[-228.4,-368.8],[-221.7,-374.5],[-220.8,-380.5],[-214.6,-383.7],[-205.9,-383.8],[-202.1,-381.3],[-195.4,-381.2],[-186.6,-376.2],[-180.1,-381.0],[-177.9,-381.2],[-174.0,-377.6],[-173.3,-369.5],[-166.3,-362.1],[-167.4,-359.0],[-172.1,-358.8],[-177.4,-366.0],[-184.6,-366.2],[-187.9,-363.8],[-200.1,-363.5],[-205.5,-360.8],[-210.8,-355.5],[-211.5,-339.9],[-214.2,-334.5],[-223.7,-324.6],[-223.7,-315.4],[-221.2,-311.6],[-221.5,-302.4],[-224.2,-297.0],[-232.0,-289.2],[-235.5,-288.3],[-238.3,-285.5],[-239.2,-282.0],[-247.0,-274.2],[-259.6,-273.8],[-262.4,-276.0],[-267.6,-276.5],[-272.0,-280.8],[-277.9,-283.7],[-287.1,-283.8],[-290.9,-286.2],[-307.1,-286.3],[-312.4,-291.0],[-317.1,-291.3],[-320.4,-293.7],[-327.1,-293.8],[-339.9,-301.0],[-344.6,-301.3],[-347.9,-303.7],[-354.6,-303.8],[-357.9,-306.2],[-374.6,-306.2],[-385.9,-298.8],[-390.1,-299.0],[-392.9,-301.2],[-397.6,-301.0],[-403.3,-295.5],[-403.7,-292.9],[-391.5,-282.6],[-388.8,-277.1],[-388.5,-272.4],[-383.8,-264.6],[-383.7,-255.4],[-381.2,-251.6],[-381.2,-238.4],[-383.8,-233.4],[-378.8,-222.9],[-388.4,-216.2],[-395.8,-217.0],[-396.2,-222.1],[-393.8,-227.1],[-399.9,-233.5],[-414.6,-233.8],[-417.4,-236.0],[-422.6,-236.5],[-429.9,-241.0],[-435.1,-241.5],[-445.5,-246.7],[-448.5,-252.4],[-449.2,-258.0],[-464.5,-275.8],[-470.1,-276.0],[-478.3,-270.5],[-471.3,-259.6],[-471.3,-255.4],[-473.5,-252.6],[-474.2,-247.0],[-490.1,-246.0],[-498.3,-240.5],[-501.2,-234.6],[-501.2,-215.4],[-496.6,-204.8],[-501.2,-196.6],[-501.2,-183.4],[-499.1,-179.8],[-503.5,-172.6],[-503.8,-162.9],[-508.8,-154.1],[-508.5,-147.4],[-503.8,-139.6],[-504.0,-132.4],[-510.5,-130.8],[-516.0,-122.6],[-516.3,-117.9],[-518.8,-114.1],[-519.2,-94.5],[-524.9,-89.0],[-534.6,-88.7],[-538.3,-85.5],[-539.0,-77.4],[-543.3,-73.0],[-548.7,-62.1],[-548.7,-57.9],[-543.8,-46.6],[-543.8,-42.9],[-546.2,-39.1],[-546.2,-20.4],[-540.5,-11.7],[-523.4,-11.2],[-519.6,-13.7],[-507.9,-13.8],[-505.1,-16.0],[-499.9,-16.5],[-492.1,-21.2],[-479.9,-21.5],[-473.0,-28.3],[-469.5,-29.2],[-464.0,-34.9],[-463.3,-48.0],[-457.6,-53.5],[-449.5,-54.2],[-435.5,-68.3],[-432.0,-69.2],[-424.0,-77.4],[-423.7,-92.1],[-418.3,-103.0],[-414.1,-107.3],[-423.3,-117.0],[-426.2,-122.9],[-426.2,-144.1],[-423.3,-150.5],[-414.9,-151.5],[-407.1,-156.2],[-400.4,-156.2],[-396.6,-153.8],[-392.3,-155.9],[-387.0,-153.3],[-384.0,-147.6],[-384.0,-144.9],[-386.2,-142.1],[-385.8,-137.0],[-382.1,-133.8],[-373.4,-133.8],[-371.5,-132.6],[-371.5,-127.4],[-375.8,-123.0],[-378.4,-117.7],[-376.0,-112.4],[-373.0,-109.2],[-369.2,-108.0],[-368.3,-104.5],[-354.2,-90.5],[-353.3,-87.0],[-349.0,-82.6],[-348.8,-72.9],[-351.2,-68.4],[-346.6,-57.7],[-348.7,-54.6],[-348.5,-47.4],[-345.8,-42.0],[-340.5,-36.7],[-337.4,-36.0],[-334.2,-33.0],[-330.8,-24.5],[-325.1,-19.0],[-317.9,-18.8],[-314.1,-21.2],[-295.9,-21.2],[-289.9,-18.5],[-273.0,-1.7],[-257.6,6.0],[-249.9,6.5],[-243.0,13.3],[-237.0,14.2],[-235.8,18.0],[-226.7,27.0],[-225.5,30.8],[-219.6,33.7],[-214.9,34.0],[-212.1,36.2],[-204.5,36.7],[-201.7,39.5],[-200.8,43.0],[-190.5,53.3],[-187.0,54.2],[-182.6,58.5],[-174.5,61.7],[-162.1,71.2],[-152.4,71.0],[-132.4,61.0],[-118.0,46.7],[-112.1,43.8],[-95.9,43.8],[-87.1,48.7],[-73.4,48.8],[-62.4,43.5],[-59.2,40.5],[-58.8,30.4],[-63.7,24.6],[-63.5,12.4],[-55.1,6.5],[-49.5,5.8],[-44.2,0.5],[-41.3,-5.4],[-40.8,-20.5],[-33.0,-28.3],[-24.1,-32.3],[-43.5,-54.9],[-43.5,-72.6],[-38.0,-78.3],[-27.6,-83.5],[-14.5,-86.7],[2.0,-103.3],[5.5,-104.2],[16.0,-114.9],[16.2,-119.6],[11.3,-130.4],[11.2,-136.6],[21.2,-155.4],[21.2,-176.6],[23.7,-180.4],[23.8,-189.6],[26.2,-192.9],[26.3,-209.6],[29.2,-215.5],[50.8,-237.0],[58.5,-252.4],[58.8,-259.1],[57.3,-260.9],[52.6,-256.5],[47.4,-256.0],[39.6,-251.3],[34.9,-251.5],[31.7,-254.5],[31.0,-260.1],[29.1,-262.3],[31.2,-265.9],[31.3,-284.6],[38.4,-292.7],[33.3,-303.0],[29.0,-307.4],[26.3,-312.9],[25.8,-318.0],[11.7,-327.0],[11.0,-332.6],[8.8,-335.4],[8.8,-344.6],[11.0,-347.4],[11.3,-352.1],[13.7,-355.4],[13.8,-362.1],[16.5,-367.6],[25.1,-369.0],[28.5,-372.4],[28.8,-377.1],[31.2,-380.4],[31.2,-386.6],[28.0,-390.8],[24.5,-390.8],[17.1,-383.8],[10.4,-383.7],[6.6,-381.2],[-7.6,-381.0],[-12.0,-376.7],[-17.3,-374.1],[-21.0,-377.4],[-21.7,-383.0],[-29.5,-390.8],[-35.9,-393.8],[-56.6,-393.8],[-72.9,-386.3],[-94.6,-386.2],[-107.9,-376.3],[-114.6,-376.3],[-118.3,-379.5],[-118.5,-392.6],[-115.8,-398.0],[-109.2,-404.5],[-108.0,-408.3],[-87.9,-408.7],[-82.6,-404.0],[-79.9,-404.0],[-74.0,-409.9],[-73.3,-418.0],[-69.5,-419.2],[-64.2,-424.5],[-63.3,-428.0],[-56.2,-435.9],[-56.5,-450.1],[-63.5,-462.4],[-64.2,-468.0],[-72.0,-475.8],[-92.9,-486.2],[-106.6,-486.2],[-110.4,-488.7]],[[34.5,-20.8],[26.7,-15.5],[26.7,-12.0],[30.8,-8.0],[31.7,-4.5],[39.5,3.3],[55.5,10.8],[56.0,7.4],[51.5,0.1],[51.0,-5.1],[45.8,-15.5],[40.1,-21.0]]],
    4: [[[459.5,-378.3],[458.8,-375.4],[461.2,-372.1],[461.2,-367.9],[457.1,-363.8],[447.9,-363.7],[439.8,-359.1],[435.5,-363.3],[429.6,-366.2],[424.1,-363.8],[419.6,-366.2],[416.7,-365.5],[416.3,-360.4],[418.8,-356.6],[418.7,-322.9],[405.5,-311.7],[399.6,-308.8],[392.9,-308.7],[390.1,-306.5],[387.4,-306.5],[374.2,-319.5],[373.5,-322.6],[369.2,-327.0],[366.3,-332.9],[366.2,-341.6],[368.7,-345.4],[368.5,-352.6],[363.0,-358.3],[357.7,-360.9],[345.5,-346.7],[342.0,-345.8],[334.0,-337.6],[333.8,-332.9],[336.0,-330.1],[336.2,-325.9],[333.8,-322.1],[333.8,-315.9],[336.2,-312.1],[336.2,-307.9],[331.7,-303.0],[330.8,-299.5],[325.2,-294.1],[322.1,-296.2],[317.4,-296.5],[309.6,-301.2],[302.9,-301.2],[299.8,-299.1],[297.1,-301.2],[292.4,-301.5],[277.6,-316.0],[259.5,-316.7],[258.5,-322.6],[256.3,-325.4],[256.2,-336.6],[260.8,-342.0],[260.1,-343.5],[249.9,-343.5],[245.5,-339.2],[238.4,-336.2],[232.6,-341.0],[220.4,-343.7],[211.7,-335.5],[210.8,-332.0],[200.5,-321.7],[187.0,-315.8],[181.5,-310.1],[181.3,-305.4],[183.8,-301.6],[184.0,-289.9],[191.2,-284.6],[191.2,-270.9],[181.7,-263.0],[180.1,-259.0],[174.6,-256.3],[169.9,-256.5],[164.5,-259.2],[155.5,-268.3],[152.4,-269.0],[148.0,-273.3],[142.1,-276.2],[125.9,-276.2],[122.1,-278.7],[113.4,-278.8],[99.2,-265.5],[98.3,-262.0],[95.1,-259.0],[90.4,-258.8],[86.6,-261.2],[78.4,-261.2],[74.6,-258.8],[59.2,-258.0],[58.5,-252.4],[50.8,-237.0],[29.2,-215.5],[26.3,-209.6],[26.2,-192.9],[23.8,-189.6],[23.7,-180.4],[21.2,-176.6],[21.2,-155.4],[11.2,-136.6],[11.3,-130.4],[16.2,-119.6],[16.0,-114.9],[5.5,-104.2],[2.0,-103.3],[-14.5,-86.7],[-27.6,-83.5],[-38.0,-78.3],[-43.7,-72.1],[-43.8,-55.9],[-34.2,-45.5],[-33.3,-42.0],[-22.6,-31.5],[-7.9,-31.2],[7.4,-21.5],[12.1,-21.2],[22.9,-16.3],[27.6,-16.5],[35.4,-21.2],[40.5,-20.8],[45.8,-15.5],[51.0,-5.1],[51.3,-0.4],[56.0,7.4],[56.5,12.6],[60.8,17.0],[64.2,25.5],[71.0,32.4],[76.0,42.4],[76.5,47.6],[81.0,54.9],[84.0,67.6],[86.2,70.4],[86.2,96.6],[83.8,100.4],[83.7,109.6],[80.8,115.5],[77.6,118.5],[70.4,118.8],[64.9,121.5],[61.3,125.4],[61.3,139.6],[66.2,147.9],[66.3,159.6],[69.5,165.8],[75.9,168.8],[95.1,169.0],[100.5,171.7],[107.4,178.5],[122.4,186.0],[127.6,186.5],[142.9,196.2],[186.6,196.2],[190.4,198.7],[197.6,199.0],[203.3,202.0],[206.2,207.9],[206.5,212.6],[212.0,220.8],[232.4,231.0],[237.1,231.3],[240.4,233.7],[246.6,233.8],[263.0,225.8],[272.0,216.7],[275.5,215.8],[282.4,209.0],[290.1,211.5],[295.9,216.2],[303.3,210.5],[306.2,204.6],[306.2,200.9],[303.0,196.7],[295.9,196.2],[292.6,198.5],[288.4,198.8],[283.8,194.6],[284.2,184.5],[289.5,179.2],[295.4,176.3],[303.0,176.7],[311.0,184.9],[311.7,193.0],[314.9,196.0],[320.5,196.7],[323.5,199.9],[324.2,205.5],[337.0,218.3],[343.0,218.3],[345.8,214.5],[340.5,209.2],[331.5,205.1],[331.3,190.4],[334.2,184.5],[337.0,181.7],[340.5,180.8],[346.0,175.1],[348.7,169.6],[349.0,164.9],[351.2,162.1],[351.5,157.4],[359.2,142.0],[369.5,134.2],[373.0,133.3],[379.9,126.5],[384.6,126.2],[395.4,121.3],[422.6,121.0],[434.5,109.2],[445.4,103.8],[455.1,104.0],[460.8,109.5],[461.5,115.1],[464.5,118.3],[470.4,121.2],[477.6,121.5],[488.3,129.5],[488.8,136.6],[486.5,139.9],[486.2,144.1],[488.7,147.9],[488.7,152.1],[483.8,160.9],[487.9,166.2],[497.1,166.2],[500.9,163.8],[519.6,163.7],[529.9,154.0],[542.6,153.5],[563.3,130.5],[563.7,122.9],[560.8,117.0],[556.5,112.6],[556.0,104.9],[540.5,89.2],[532.0,85.8],[525.5,79.2],[522.4,78.5],[518.0,74.2],[512.6,71.5],[501.6,70.2],[506.7,59.5],[512.0,54.2],[515.1,53.5],[518.3,50.5],[518.8,45.4],[521.2,41.6],[518.3,34.5],[513.8,29.6],[513.7,17.9],[511.2,14.1],[511.2,-7.1],[509.0,-9.9],[508.7,-14.6],[506.0,-20.1],[503.0,-23.3],[499.5,-24.2],[494.6,-28.7],[487.9,-28.8],[484.6,-31.2],[477.4,-31.5],[471.5,-39.9],[471.2,-52.1],[469.1,-55.2],[473.8,-64.1],[466.3,-72.9],[466.2,-79.1],[468.7,-82.9],[468.7,-89.6],[465.8,-95.5],[459.2,-102.0],[458.7,-107.1],[456.0,-112.6],[451.5,-117.4],[451.0,-122.6],[446.3,-130.4],[446.0,-140.1],[441.3,-145.4],[441.0,-157.6],[434.0,-169.9],[433.5,-175.1],[428.3,-185.5],[424.1,-188.8],[419.9,-188.5],[417.1,-186.3],[410.4,-186.2],[401.6,-178.8],[390.4,-178.8],[386.6,-181.2],[382.4,-181.0],[379.6,-178.8],[372.9,-178.8],[366.3,-185.4],[366.5,-195.1],[376.2,-205.9],[375.8,-210.5],[370.5,-215.8],[366.5,-217.4],[367.3,-225.9],[373.3,-220.5],[374.2,-217.0],[377.4,-214.0],[399.6,-213.7],[407.4,-206.5],[412.1,-206.2],[416.6,-203.8],[421.2,-207.9],[418.8,-212.9],[419.0,-220.1],[423.0,-221.7],[424.9,-226.0],[427.6,-226.0],[430.4,-223.8],[439.1,-223.8],[443.4,-226.2],[464.1,-226.2],[466.0,-227.4],[466.2,-236.6],[463.8,-240.4],[463.8,-244.6],[465.4,-246.2],[472.6,-246.5],[475.8,-249.5],[478.7,-255.4],[479.0,-260.1],[483.3,-264.5],[491.0,-279.9],[488.8,-289.1],[491.2,-294.1],[489.0,-297.4],[488.8,-301.6],[493.5,-307.4],[493.8,-311.6],[485.5,-320.8],[482.0,-321.7],[476.7,-327.0],[475.8,-330.5],[471.5,-334.9],[471.0,-342.6],[466.7,-347.0],[463.8,-353.4],[464.2,-360.5],[468.0,-361.7],[471.0,-364.9],[471.2,-372.1],[465.1,-378.5]]]
,
    5: [[[2403.2,-813.2],[2402.0,-805.5],[2405.2,-799.2],[2391.9,-797.6],[2389.2,-791.2],[2380.8,-782.8],[2370.4,-780.1],[2370.0,-757.5],[2374.0,-749.5],[2369.2,-739.2],[2363.2,-737.2],[2361.2,-731.2],[2342.8,-716.8],[2336.8,-702.8],[2327.9,-701.6],[2316.8,-686.8],[2306.8,-684.8],[2306.1,-676.6],[2309.2,-671.2],[2303.2,-669.2],[2292.8,-658.8],[2287.2,-657.2],[2285.2,-651.2],[2279.4,-646.1],[2255.2,-646.8],[2253.2,-656.8],[2247.2,-658.8],[2245.2,-664.8],[2236.8,-673.2],[2231.2,-674.8],[2220.1,-685.6],[2211.9,-686.4],[2204.8,-693.2],[2199.2,-694.8],[2197.2,-700.8],[2188.8,-709.2],[2182.8,-711.2],[2181.2,-716.8],[2174.4,-723.9],[2173.9,-743.4],[2166.8,-751.2],[2164.8,-757.2],[2155.9,-757.6],[2145.5,-750.0],[2136.1,-757.6],[2128.6,-758.1],[2111.4,-765.9],[2099.2,-765.2],[2097.2,-759.2],[2090.1,-755.4],[2090.1,-744.6],[2097.6,-736.1],[2098.0,-729.5],[2090.5,-720.2],[2093.9,-712.6],[2086.4,-704.1],[2086.0,-697.5],[2089.9,-691.4],[2090.4,-683.9],[2101.6,-668.1],[2102.0,-661.5],[2097.2,-651.2],[2090.4,-644.1],[2089.9,-628.6],[2086.1,-623.4],[2085.6,-611.9],[2078.1,-599.4],[2078.0,-589.5],[2080.6,-586.1],[2099.4,-586.1],[2113.5,-598.0],[2121.5,-591.8],[2106.8,-576.8],[2104.1,-570.4],[2080.6,-569.9],[2068.8,-558.8],[2059.9,-557.6],[2055.4,-554.1],[2041.5,-554.0],[2035.4,-557.9],[2031.2,-557.2],[2026.4,-552.1],[2020.8,-538.8],[2012.6,-541.9],[2006.4,-536.1],[2006.8,-531.2],[2013.6,-528.1],[2014.0,-513.5],[2006.8,-504.8],[2006.1,-500.6],[2019.9,-482.4],[2031.4,-482.1],[2047.4,-489.9],[2057.2,-480.8],[2063.2,-470.8],[2072.6,-466.1],[2087.4,-466.1],[2093.5,-470.0],[2118.5,-470.0],[2121.6,-468.1],[2122.4,-415.9],[2133.2,-408.8],[2135.2,-398.8],[2160.8,-385.2],[2162.0,-382.5],[2161.6,-375.9],[2158.5,-372.2],[2161.5,-367.8],[2157.2,-359.2],[2150.4,-356.1],[2149.2,-343.2],[2143.2,-341.2],[2141.2,-335.2],[2132.8,-326.8],[2115.2,-317.2],[2106.1,-307.4],[2106.4,-275.9],[2121.2,-268.8],[2122.4,-259.9],[2129.2,-256.8],[2131.2,-246.8],[2144.1,-245.6],[2149.5,-238.0],[2164.6,-245.9],[2183.4,-245.9],[2188.6,-242.1],[2200.1,-241.6],[2207.9,-234.4],[2228.1,-229.6],[2230.8,-223.2],[2236.8,-221.2],[2238.8,-215.2],[2245.6,-212.1],[2246.1,-196.6],[2253.6,-188.1],[2254.8,-175.2],[2267.4,-173.9],[2271.8,-170.5],[2277.5,-174.0],[2284.6,-170.1],[2292.8,-170.8],[2297.6,-175.9],[2298.8,-188.8],[2303.4,-189.9],[2308.8,-186.8],[2310.4,-200.1],[2315.2,-205.2],[2336.1,-214.4],[2351.9,-225.6],[2362.5,-226.0],[2368.6,-222.1],[2382.5,-222.0],[2392.6,-229.9],[2412.1,-229.6],[2414.0,-226.5],[2413.2,-211.2],[2407.2,-209.2],[2386.4,-192.1],[2385.9,-184.6],[2382.0,-178.5],[2385.9,-164.6],[2378.0,-150.5],[2381.9,-140.6],[2374.1,-131.4],[2374.8,-123.2],[2392.6,-106.1],[2399.4,-106.1],[2405.5,-110.0],[2423.4,-110.1],[2432.8,-114.8],[2453.6,-135.9],[2453.2,-144.8],[2448.2,-149.5],[2444.2,-146.5],[2442.1,-148.6],[2447.2,-157.2],[2456.1,-158.4],[2460.6,-161.9],[2480.1,-162.4],[2485.2,-167.2],[2487.2,-173.2],[2495.8,-177.5],[2509.2,-164.8],[2513.9,-155.4],[2514.4,-143.9],[2519.9,-138.4],[2532.1,-138.4],[2543.2,-149.2],[2559.9,-157.6],[2575.4,-157.9],[2589.6,-144.1],[2589.6,-131.9],[2582.5,-123.8],[2591.2,-114.8],[2600.6,-110.1],[2618.5,-110.0],[2624.6,-106.1],[2631.4,-106.1],[2633.9,-108.6],[2633.9,-119.4],[2627.2,-122.8],[2627.2,-125.2],[2644.1,-126.4],[2653.5,-138.0],[2660.8,-137.2],[2664.6,-130.1],[2680.1,-130.4],[2685.9,-136.6],[2686.0,-154.5],[2684.2,-157.5],[2679.8,-154.5],[2666.5,-159.8],[2673.2,-163.2],[2678.0,-173.5],[2677.6,-184.1],[2668.8,-197.2],[2648.6,-198.1],[2644.1,-201.6],[2635.9,-202.4],[2627.2,-206.8],[2625.2,-212.8],[2618.4,-219.9],[2617.6,-232.1],[2610.1,-240.6],[2613.5,-248.2],[2606.0,-258.5],[2617.6,-271.9],[2618.8,-284.8],[2635.9,-293.6],[2648.8,-294.8],[2650.4,-304.1],[2657.5,-310.0],[2678.5,-310.0],[2685.5,-306.0],[2692.1,-306.4],[2696.6,-309.9],[2708.1,-309.6],[2727.2,-286.8],[2741.5,-278.0],[2744.8,-278.8],[2753.5,-290.0],[2769.5,-278.0],[2780.6,-285.9],[2802.5,-282.0],[2808.6,-285.9],[2828.8,-286.8],[2833.5,-292.2],[2826.4,-295.9],[2825.9,-307.4],[2822.4,-311.9],[2822.0,-318.5],[2829.9,-328.6],[2830.1,-343.4],[2833.6,-347.9],[2834.4,-356.1],[2841.9,-360.6],[2841.9,-367.4],[2838.0,-373.5],[2838.4,-388.1],[2848.1,-390.4],[2855.9,-397.6],[2864.1,-398.4],[2871.8,-405.5],[2876.8,-402.8],[2883.2,-417.2],[2895.4,-418.1],[2905.5,-423.8],[2900.1,-429.6],[2891.4,-433.9],[2883.9,-434.4],[2882.0,-437.5],[2882.4,-444.1],[2887.2,-449.2],[2895.4,-450.1],[2897.9,-452.6],[2897.9,-487.4],[2890.8,-491.2],[2881.2,-512.8],[2875.2,-514.8],[2872.1,-521.6],[2848.1,-533.6],[2832.6,-534.1],[2828.2,-537.5],[2820.1,-530.4],[2811.2,-530.8],[2802.1,-544.6],[2801.9,-555.4],[2798.1,-560.6],[2797.6,-576.1],[2788.8,-585.2],[2771.9,-585.6],[2769.2,-571.2],[2759.2,-570.8],[2758.4,-576.1],[2765.2,-579.2],[2766.0,-586.5],[2758.1,-592.6],[2757.9,-615.4],[2750.8,-623.2],[2749.2,-628.8],[2734.8,-643.2],[2730.1,-652.6],[2729.2,-660.8],[2679.4,-681.9],[2672.6,-681.9],[2666.5,-678.0],[2649.5,-678.0],[2639.2,-682.8],[2633.2,-692.8],[2627.2,-694.8],[2625.2,-700.8],[2619.2,-702.8],[2617.2,-708.8],[2608.8,-717.2],[2603.2,-718.8],[2600.8,-725.2],[2594.8,-727.2],[2585.2,-748.8],[2580.1,-753.6],[2567.2,-758.8],[2552.8,-777.2],[2536.1,-785.6],[2528.6,-786.1],[2519.9,-790.4],[2515.4,-797.9],[2468.6,-798.1],[2442.5,-814.0],[2427.2,-813.2],[2423.8,-802.5]],[[2255.2,-373.2],[2251.4,-370.1],[2235.9,-369.6],[2222.1,-359.4],[2222.8,-355.2],[2229.6,-348.1],[2230.4,-339.9],[2237.6,-332.1],[2238.8,-319.2],[2247.8,-310.5],[2253.2,-315.2],[2255.2,-321.2],[2264.6,-325.9],[2268.8,-325.2],[2276.6,-318.1],[2292.8,-318.8],[2297.6,-323.9],[2298.0,-334.5],[2289.2,-348.8],[2272.8,-369.2],[2263.4,-373.9]]],
    6: [[[3019.2,-1269.2],[3012.1,-1258.4],[2996.6,-1261.9],[2992.1,-1254.4],[2974.4,-1252.1],[2970.4,-1235.9],[2975.9,-1230.4],[2984.8,-1229.2],[2989.9,-1223.4],[2985.6,-1207.9],[2982.5,-1206.0],[2974.8,-1211.2],[2971.4,-1217.9],[2960.6,-1217.9],[2954.5,-1214.0],[2947.2,-1214.8],[2945.2,-1224.8],[2938.5,-1227.8],[2945.2,-1232.8],[2931.4,-1241.9],[2911.9,-1237.6],[2909.2,-1231.2],[2903.4,-1226.1],[2883.9,-1226.4],[2881.2,-1232.8],[2875.8,-1237.5],[2842.5,-1222.0],[2823.9,-1222.4],[2820.1,-1229.6],[2795.9,-1237.6],[2790.1,-1231.4],[2790.4,-1215.9],[2797.6,-1208.1],[2798.4,-1199.9],[2805.2,-1192.8],[2806.8,-1187.2],[2813.2,-1184.8],[2814.8,-1179.2],[2821.5,-1172.2],[2812.2,-1162.5],[2804.8,-1169.2],[2799.2,-1170.8],[2796.1,-1177.6],[2782.8,-1179.2],[2772.8,-1205.2],[2751.4,-1213.9],[2740.6,-1213.9],[2731.9,-1209.6],[2712.1,-1190.4],[2691.9,-1189.6],[2689.2,-1183.2],[2676.8,-1170.8],[2666.8,-1164.8],[2664.8,-1158.8],[2651.2,-1153.2],[2634.8,-1132.8],[2633.9,-1100.6],[2626.8,-1092.8],[2625.2,-1087.2],[2618.8,-1084.8],[2616.8,-1074.8],[2606.5,-1070.0],[2598.5,-1074.0],[2579.9,-1073.6],[2576.8,-1066.8],[2566.8,-1060.8],[2565.2,-1055.2],[2550.4,-1036.1],[2546.0,-1026.5],[2548.8,-1014.8],[2524.6,-1013.9],[2518.5,-1010.0],[2508.6,-1010.1],[2499.9,-1013.6],[2494.8,-1008.8],[2492.8,-1002.8],[2487.2,-1001.2],[2476.8,-990.8],[2463.9,-985.6],[2458.8,-980.8],[2458.1,-976.6],[2461.5,-971.8],[2458.1,-967.4],[2458.4,-959.9],[2469.2,-948.8],[2470.4,-939.9],[2487.2,-918.8],[2493.5,-922.0],[2512.8,-921.2],[2518.8,-911.2],[2524.8,-909.2],[2527.2,-902.8],[2533.2,-900.8],[2534.8,-887.2],[2540.8,-885.2],[2542.8,-879.2],[2548.8,-877.2],[2550.8,-871.2],[2559.9,-862.4],[2587.4,-862.1],[2595.8,-869.5],[2601.2,-864.8],[2602.4,-855.9],[2613.6,-844.1],[2613.6,-831.9],[2608.8,-822.8],[2591.2,-813.2],[2574.8,-796.8],[2573.2,-775.2],[2559.9,-773.6],[2558.1,-768.6],[2567.2,-758.8],[2580.1,-753.6],[2585.2,-748.8],[2594.8,-727.2],[2600.8,-725.2],[2602.8,-719.2],[2608.8,-717.2],[2617.2,-708.8],[2618.8,-703.2],[2624.8,-701.2],[2626.8,-695.2],[2633.2,-692.8],[2639.2,-682.8],[2649.5,-678.0],[2666.5,-678.0],[2672.6,-681.9],[2679.4,-681.9],[2683.9,-678.4],[2692.1,-677.6],[2711.9,-666.4],[2727.4,-662.1],[2733.5,-671.8],[2730.5,-676.2],[2735.2,-681.2],[2755.4,-682.1],[2764.8,-686.8],[2775.2,-697.2],[2780.8,-698.8],[2791.2,-709.2],[2796.8,-710.8],[2798.8,-716.8],[2807.9,-725.6],[2819.4,-726.1],[2825.5,-730.0],[2854.5,-730.0],[2881.2,-704.8],[2882.4,-695.9],[2897.2,-676.8],[2903.2,-662.8],[2920.8,-661.2],[2923.2,-650.8],[2945.2,-640.8],[2947.9,-626.4],[2964.1,-625.6],[2971.9,-618.4],[2980.1,-617.6],[2992.6,-610.1],[3000.8,-610.8],[3004.6,-617.9],[3020.1,-618.4],[3028.6,-625.9],[3044.8,-626.8],[3046.8,-632.8],[3053.2,-635.2],[3062.8,-652.8],[3071.2,-661.2],[3076.8,-662.8],[3095.2,-681.2],[3105.5,-686.0],[3115.4,-685.9],[3124.8,-681.2],[3149.2,-652.8],[3153.9,-643.4],[3154.8,-635.2],[3160.6,-630.1],[3169.2,-631.2],[3169.9,-643.4],[3166.5,-648.2],[3170.8,-656.8],[3177.6,-659.9],[3185.6,-675.9],[3186.4,-684.1],[3193.9,-696.6],[3194.0,-722.5],[3190.1,-728.6],[3190.0,-742.5],[3193.9,-748.6],[3194.4,-760.1],[3209.2,-775.2],[3210.8,-780.8],[3216.8,-782.8],[3218.8,-788.8],[3225.5,-791.8],[3218.5,-798.0],[3214.8,-796.8],[3212.8,-790.8],[3210.1,-792.6],[3209.9,-807.4],[3206.0,-813.5],[3206.1,-819.4],[3210.0,-825.5],[3209.9,-831.4],[3206.0,-837.5],[3206.1,-847.4],[3210.0,-853.5],[3206.1,-860.6],[3206.0,-866.5],[3210.0,-874.5],[3206.0,-882.5],[3215.2,-893.2],[3220.8,-894.8],[3225.6,-899.9],[3226.4,-912.1],[3233.9,-920.6],[3233.9,-935.4],[3215.4,-945.9],[3199.2,-946.8],[3194.4,-951.9],[3193.2,-960.8],[3180.8,-973.2],[3175.2,-974.8],[3168.1,-981.6],[3159.4,-985.9],[3144.6,-986.1],[3135.2,-990.8],[3134.1,-1003.4],[3141.5,-1012.2],[3131.9,-1014.4],[3126.8,-1019.2],[3124.8,-1033.2],[3112.6,-1033.9],[3104.1,-1026.4],[3096.6,-1026.1],[3090.4,-1031.9],[3090.1,-1039.4],[3094.8,-1048.8],[3101.6,-1051.9],[3103.9,-1065.6],[3108.1,-1065.6],[3116.2,-1058.5],[3119.9,-1065.6],[3137.2,-1067.2],[3137.9,-1079.4],[3134.5,-1084.2],[3137.9,-1088.6],[3138.4,-1104.1],[3153.5,-1110.0],[3164.8,-1109.2],[3166.4,-1099.9],[3169.5,-1096.2],[3164.8,-1090.8],[3158.8,-1088.8],[3154.1,-1079.4],[3154.1,-1064.6],[3159.2,-1058.8],[3168.1,-1057.6],[3177.5,-1050.0],[3185.5,-1054.0],[3192.1,-1053.6],[3196.6,-1050.1],[3207.4,-1050.1],[3216.6,-1057.9],[3236.8,-1058.8],[3245.2,-1067.2],[3249.9,-1076.6],[3246.0,-1085.5],[3246.4,-1108.1],[3255.9,-1117.6],[3263.4,-1118.1],[3272.8,-1122.8],[3281.2,-1131.2],[3282.8,-1136.8],[3293.2,-1143.2],[3294.4,-1160.1],[3303.2,-1169.2],[3309.2,-1171.2],[3310.4,-1180.1],[3317.6,-1187.9],[3317.9,-1195.4],[3309.2,-1212.8],[3295.2,-1214.8],[3278.8,-1231.2],[3277.2,-1236.8],[3266.8,-1243.2],[3264.8,-1253.2],[3248.6,-1254.1],[3244.1,-1257.6],[3237.5,-1258.0],[3230.5,-1254.0],[3203.9,-1253.6],[3192.8,-1234.8],[3183.4,-1230.1],[3175.2,-1229.2],[3168.8,-1222.8],[3163.2,-1221.2],[3156.8,-1210.8],[3147.9,-1209.6],[3127.4,-1198.1],[3115.9,-1197.6],[3113.2,-1187.2],[3107.2,-1185.2],[3100.1,-1178.4],[3080.6,-1178.1],[3070.4,-1199.9],[3069.6,-1208.1],[3062.4,-1215.9],[3061.6,-1228.1],[3054.1,-1236.6],[3053.2,-1260.8],[3047.4,-1265.9],[3029.5,-1266.0],[3023.4,-1269.9]],[[3015.2,-1185.2],[3011.4,-1182.1],[3003.9,-1181.6],[2998.4,-1176.1],[2998.4,-1155.9],[3007.2,-1142.8],[3021.2,-1136.8],[3023.2,-1122.8],[3044.1,-1114.4],[3051.2,-1121.2],[3056.8,-1122.8],[3061.6,-1127.9],[3062.8,-1136.8],[3069.6,-1139.9],[3069.6,-1160.1],[3060.1,-1173.6],[3048.6,-1173.9],[3043.4,-1170.1],[3036.6,-1170.1],[3024.8,-1185.2]],[[2903.2,-1073.2],[2898.0,-1066.5],[2898.4,-1035.9],[2909.5,-1030.0],[2916.6,-1033.9],[2924.1,-1034.4],[2930.0,-1041.5],[2925.6,-1068.1],[2921.5,-1070.0],[2915.4,-1066.1],[2908.6,-1066.1]],[[2895.2,-509.2],[2887.2,-505.2],[2886.1,-500.6],[2890.8,-491.2],[2896.8,-489.2],[2900.2,-482.5],[2905.6,-487.9],[2905.9,-499.4]]],
    7: [[[3423.2,-837.2],[3416.1,-830.4],[3407.2,-829.2],[3404.1,-822.4],[3388.6,-825.9],[3384.1,-822.4],[3375.9,-821.6],[3372.8,-814.8],[3366.8,-812.8],[3366.1,-800.6],[3373.5,-791.8],[3369.2,-783.2],[3363.2,-781.2],[3358.4,-776.1],[3361.5,-768.2],[3359.4,-766.1],[3355.2,-766.8],[3353.2,-772.8],[3342.4,-779.9],[3341.2,-808.8],[3319.4,-829.9],[3284.6,-829.9],[3272.1,-814.4],[3250.8,-812.8],[3246.8,-799.2],[3252.8,-797.2],[3254.8,-791.2],[3265.9,-783.4],[3265.6,-775.9],[3260.2,-770.5],[3248.1,-781.6],[3232.6,-782.1],[3224.1,-789.6],[3219.2,-789.2],[3217.2,-783.2],[3210.8,-780.8],[3209.2,-775.2],[3194.1,-759.4],[3193.9,-748.6],[3190.0,-742.5],[3190.1,-728.6],[3194.0,-722.5],[3193.9,-696.6],[3186.4,-684.1],[3185.6,-675.9],[3177.6,-659.9],[3170.8,-656.8],[3166.5,-648.2],[3169.9,-643.4],[3169.2,-631.2],[3160.6,-630.1],[3154.8,-635.2],[3153.9,-643.4],[3149.2,-652.8],[3134.8,-667.2],[3133.2,-672.8],[3128.2,-677.5],[3116.8,-662.8],[3106.8,-656.8],[3107.2,-650.8],[3116.8,-649.2],[3118.8,-643.2],[3127.2,-634.8],[3136.1,-633.6],[3141.5,-627.8],[3128.1,-610.4],[3123.9,-610.4],[3116.2,-617.5],[3110.8,-612.8],[3109.9,-576.6],[3102.8,-568.8],[3101.2,-563.2],[3095.2,-561.2],[3088.1,-554.4],[3079.2,-553.2],[3077.6,-543.9],[3068.8,-534.8],[3051.9,-533.6],[3046.8,-528.8],[3044.8,-522.8],[3030.8,-516.8],[3029.9,-492.6],[3022.8,-488.8],[3018.1,-476.6],[3029.6,-460.1],[3030.8,-443.2],[3051.2,-422.8],[3056.8,-421.2],[3061.6,-416.1],[3061.6,-399.9],[3054.0,-394.5],[3059.2,-386.8],[3068.1,-386.4],[3079.9,-397.6],[3091.4,-397.9],[3099.9,-390.4],[3116.8,-389.2],[3118.8,-383.2],[3127.2,-374.8],[3132.8,-373.2],[3139.9,-366.4],[3166.5,-366.0],[3176.1,-369.6],[3183.2,-358.8],[3192.1,-357.6],[3199.9,-350.4],[3208.8,-349.2],[3210.8,-343.2],[3217.6,-340.1],[3222.8,-323.2],[3231.2,-314.8],[3235.4,-314.1],[3241.5,-318.0],[3260.8,-317.2],[3273.9,-303.4],[3274.8,-255.2],[3285.5,-246.0],[3299.4,-253.9],[3309.6,-244.1],[3309.6,-231.9],[3302.1,-223.4],[3302.0,-209.5],[3311.9,-198.4],[3324.1,-197.6],[3327.2,-190.8],[3332.1,-190.4],[3349.2,-207.2],[3351.2,-213.2],[3357.2,-215.2],[3363.2,-225.2],[3372.1,-226.4],[3384.2,-233.5],[3388.6,-230.1],[3396.1,-229.6],[3404.6,-222.1],[3425.2,-220.8],[3433.6,-204.1],[3434.4,-195.9],[3441.9,-187.4],[3438.0,-173.5],[3441.9,-167.4],[3442.4,-143.9],[3449.2,-136.8],[3451.2,-130.8],[3464.1,-125.6],[3471.8,-118.5],[3481.6,-127.9],[3482.1,-151.4],[3495.2,-169.2],[3515.4,-169.9],[3523.9,-162.4],[3530.5,-162.0],[3539.9,-169.6],[3561.5,-178.0],[3573.2,-168.8],[3575.2,-162.8],[3588.1,-157.6],[3599.2,-146.8],[3604.8,-145.2],[3607.2,-138.8],[3620.1,-137.6],[3625.2,-132.8],[3627.2,-126.8],[3635.4,-126.1],[3645.2,-131.2],[3650.4,-148.1],[3659.2,-157.2],[3668.1,-158.4],[3673.2,-163.2],[3674.0,-178.5],[3672.8,-181.2],[3658.4,-187.9],[3657.9,-203.4],[3650.1,-216.6],[3649.9,-243.4],[3638.1,-264.6],[3641.9,-272.6],[3642.4,-292.1],[3649.9,-296.6],[3649.6,-320.1],[3634.8,-335.2],[3631.4,-341.9],[3622.8,-336.8],[3621.2,-331.2],[3616.1,-326.4],[3606.8,-327.2],[3602.1,-336.6],[3602.8,-340.8],[3616.1,-342.4],[3622.0,-350.5],[3616.8,-357.2],[3607.4,-361.9],[3599.9,-362.4],[3594.4,-367.9],[3597.9,-376.6],[3598.1,-387.4],[3602.0,-393.5],[3601.9,-399.4],[3598.5,-404.2],[3607.2,-413.2],[3621.6,-419.9],[3622.0,-446.5],[3618.5,-452.2],[3631.9,-461.6],[3639.4,-462.1],[3644.2,-465.5],[3648.6,-462.1],[3660.1,-461.6],[3664.6,-458.1],[3678.5,-458.0],[3699.8,-469.5],[3704.2,-466.5],[3713.2,-471.2],[3722.0,-485.5],[3721.9,-499.4],[3714.4,-503.9],[3714.1,-515.4],[3717.6,-519.9],[3718.8,-528.8],[3729.6,-539.9],[3730.1,-555.4],[3737.2,-559.2],[3737.9,-567.4],[3735.4,-569.9],[3727.2,-569.2],[3724.2,-558.5],[3719.4,-561.9],[3711.9,-562.4],[3686.5,-586.0],[3679.2,-585.2],[3667.4,-574.1],[3663.2,-574.8],[3650.5,-586.0],[3643.9,-585.6],[3636.2,-578.5],[3627.8,-585.5],[3620.1,-578.4],[3608.6,-574.1],[3603.4,-577.9],[3591.9,-578.4],[3583.4,-585.9],[3575.8,-582.5],[3572.8,-589.2],[3562.5,-594.0],[3547.2,-585.2],[3532.1,-570.4],[3520.6,-570.1],[3518.5,-572.2],[3522.0,-578.5],[3518.4,-583.9],[3518.0,-590.5],[3522.0,-598.5],[3518.5,-602.0],[3506.8,-592.8],[3504.8,-586.8],[3499.2,-586.8],[3498.0,-598.5],[3501.9,-604.6],[3502.4,-616.1],[3516.8,-618.8],[3521.5,-623.8],[3518.4,-632.1],[3525.5,-635.8],[3514.4,-651.9],[3514.0,-662.5],[3521.9,-680.6],[3522.4,-692.1],[3525.9,-696.6],[3525.9,-723.4],[3521.2,-732.8],[3512.8,-741.2],[3483.2,-758.8],[3470.4,-771.9],[3470.1,-787.4],[3473.6,-791.9],[3474.1,-803.4],[3478.0,-809.5],[3477.9,-815.4],[3473.2,-824.8],[3459.8,-833.5],[3457.2,-823.2],[3448.6,-822.1],[3440.1,-829.6]],[[3551.2,-633.2],[3542.8,-624.8],[3543.2,-622.8],[3548.1,-622.4],[3555.8,-629.5],[3561.5,-626.0],[3573.5,-627.8],[3567.4,-633.9]]],
    8: [[[3667.2,-1357.2],[3659.4,-1350.1],[3621.5,-1350.0],[3614.8,-1344.8],[3609.6,-1331.9],[3602.1,-1323.4],[3602.1,-1316.6],[3605.9,-1311.4],[3606.0,-1297.5],[3598.1,-1287.4],[3597.9,-1264.6],[3590.8,-1260.8],[3584.8,-1246.8],[3564.6,-1245.9],[3555.9,-1241.6],[3550.4,-1236.1],[3544.8,-1222.8],[3535.9,-1221.6],[3520.2,-1210.5],[3515.8,-1213.5],[3504.2,-1206.5],[3499.4,-1209.9],[3493.5,-1210.0],[3488.1,-1206.4],[3479.2,-1205.2],[3473.2,-1195.2],[3456.8,-1178.8],[3450.8,-1176.8],[3448.8,-1170.8],[3434.8,-1168.8],[3433.6,-1159.9],[3422.1,-1147.4],[3425.2,-1131.2],[3414.5,-1122.0],[3403.9,-1122.4],[3395.2,-1129.2],[3393.2,-1123.2],[3386.4,-1120.1],[3385.6,-1107.9],[3373.2,-1083.2],[3343.2,-1081.2],[3334.4,-1072.1],[3333.9,-1060.6],[3330.0,-1054.5],[3334.4,-1039.9],[3341.6,-1032.1],[3342.4,-1023.9],[3349.6,-1016.1],[3350.4,-1003.9],[3365.6,-988.1],[3370.1,-960.6],[3375.2,-954.8],[3384.1,-954.4],[3393.2,-963.2],[3394.1,-975.4],[3396.2,-977.5],[3403.2,-970.8],[3409.2,-968.8],[3406.4,-955.9],[3417.2,-948.8],[3419.2,-942.8],[3424.1,-942.4],[3432.2,-949.5],[3447.2,-934.8],[3452.8,-933.2],[3457.6,-928.1],[3458.1,-884.6],[3474.0,-870.5],[3473.9,-848.6],[3466.8,-844.8],[3462.0,-834.5],[3463.2,-830.8],[3473.2,-824.8],[3478.0,-814.5],[3477.6,-807.9],[3474.1,-803.4],[3473.9,-792.6],[3470.1,-787.4],[3470.1,-772.6],[3483.2,-758.8],[3512.8,-741.2],[3521.2,-732.8],[3525.9,-723.4],[3525.9,-696.6],[3522.1,-691.4],[3521.9,-680.6],[3518.4,-676.1],[3517.6,-667.9],[3514.1,-663.4],[3514.4,-651.9],[3518.8,-643.2],[3527.8,-634.5],[3531.8,-637.5],[3536.2,-634.5],[3542.5,-638.0],[3547.8,-630.5],[3552.6,-633.9],[3567.4,-633.9],[3579.8,-622.5],[3589.2,-631.2],[3590.8,-640.8],[3605.2,-651.2],[3606.4,-660.1],[3611.2,-665.2],[3639.4,-666.1],[3645.2,-671.2],[3646.4,-680.1],[3658.0,-697.5],[3657.6,-708.1],[3650.1,-716.6],[3650.1,-731.4],[3664.6,-745.9],[3696.1,-745.6],[3699.2,-738.8],[3705.2,-736.8],[3707.2,-730.8],[3721.2,-724.8],[3722.4,-715.9],[3725.5,-714.0],[3740.6,-725.9],[3751.4,-725.9],[3759.4,-722.1],[3768.6,-729.9],[3775.4,-729.9],[3780.2,-726.5],[3789.5,-734.0],[3807.4,-730.1],[3811.2,-737.2],[3816.1,-737.6],[3818.0,-734.5],[3818.4,-707.9],[3820.2,-706.5],[3825.5,-710.0],[3833.2,-708.8],[3830.1,-703.4],[3830.1,-688.6],[3841.5,-678.0],[3855.9,-689.6],[3864.1,-690.4],[3877.5,-698.0],[3891.4,-697.9],[3903.9,-690.4],[3911.4,-689.9],[3916.6,-686.1],[3924.1,-686.4],[3937.6,-695.9],[3938.1,-711.4],[3942.0,-717.5],[3937.6,-744.1],[3930.1,-752.6],[3929.9,-763.4],[3926.1,-768.6],[3921.2,-796.8],[3915.2,-798.8],[3907.4,-805.9],[3896.6,-805.9],[3891.2,-802.8],[3874.8,-815.2],[3874.1,-819.4],[3877.9,-827.4],[3868.8,-837.2],[3859.9,-838.4],[3856.2,-841.5],[3848.6,-838.1],[3846.0,-842.5],[3847.9,-845.6],[3856.8,-846.8],[3864.6,-853.9],[3874.5,-850.0],[3880.6,-853.9],[3896.8,-854.8],[3894.4,-864.1],[3899.2,-869.2],[3904.8,-870.8],[3910.0,-878.5],[3904.8,-885.2],[3894.4,-887.9],[3897.5,-895.8],[3894.1,-900.6],[3894.8,-908.8],[3901.2,-908.8],[3903.9,-898.4],[3924.1,-898.4],[3935.2,-909.2],[3945.2,-911.2],[3945.6,-928.1],[3926.8,-939.2],[3925.6,-948.1],[3922.1,-952.6],[3921.2,-964.8],[3915.2,-966.8],[3892.8,-985.2],[3887.2,-986.8],[3870.4,-1007.9],[3869.6,-1020.1],[3862.8,-1027.2],[3858.0,-1037.5],[3869.9,-1064.6],[3868.8,-1081.2],[3860.6,-1082.1],[3855.8,-1085.5],[3843.8,-1074.5],[3830.5,-1090.0],[3827.2,-1089.2],[3814.5,-1074.0],[3810.8,-1075.2],[3808.8,-1081.2],[3803.2,-1082.8],[3795.4,-1089.9],[3768.6,-1089.9],[3755.8,-1082.5],[3738.8,-1103.2],[3737.6,-1132.1],[3722.8,-1151.2],[3721.6,-1160.1],[3714.4,-1167.9],[3713.9,-1195.4],[3705.6,-1212.1],[3699.2,-1214.8],[3690.4,-1223.9],[3694.0,-1233.5],[3693.9,-1251.4],[3682.8,-1255.2],[3685.9,-1263.4],[3678.5,-1271.8],[3689.9,-1280.6],[3686.1,-1288.6],[3686.0,-1298.5],[3690.0,-1306.5],[3688.8,-1309.2],[3682.8,-1311.2],[3674.5,-1328.2],[3689.2,-1339.2],[3693.9,-1351.4],[3687.4,-1357.9]],[[3595.2,-1221.2],[3590.1,-1215.4],[3589.2,-1199.2],[3575.2,-1193.2],[3566.8,-1184.8],[3569.9,-1179.4],[3569.9,-1172.6],[3562.1,-1159.4],[3562.4,-1151.9],[3569.2,-1144.8],[3580.6,-1122.1],[3589.2,-1123.2],[3590.8,-1136.8],[3599.2,-1145.2],[3605.5,-1147.8],[3600.8,-1153.2],[3594.8,-1155.2],[3594.8,-1160.8],[3600.2,-1165.5],[3607.8,-1154.5],[3613.5,-1159.8],[3606.1,-1168.6],[3605.6,-1184.1],[3598.5,-1191.8],[3605.9,-1200.6],[3605.9,-1215.4]]],
    9: [[[1667.2,1640.8],[1663.4,1643.9],[1655.9,1644.4],[1646.5,1652.0],[1625.5,1652.0],[1619.4,1648.1],[1611.9,1648.4],[1609.6,1662.1],[1602.4,1669.9],[1600.1,1679.6],[1591.9,1679.6],[1587.4,1672.1],[1574.8,1673.2],[1574.8,1678.8],[1584.1,1680.4],[1585.9,1685.4],[1579.2,1688.8],[1577.2,1694.8],[1571.2,1696.8],[1566.4,1701.9],[1562.1,1710.6],[1562.0,1728.5],[1571.2,1739.2],[1577.6,1741.9],[1578.4,1750.1],[1585.9,1762.6],[1584.8,1775.2],[1575.9,1775.6],[1558.5,1760.0],[1543.2,1760.8],[1526.8,1777.2],[1523.4,1783.9],[1511.2,1783.2],[1508.1,1772.4],[1495.9,1772.4],[1490.1,1778.6],[1489.2,1802.8],[1470.4,1813.9],[1474.0,1823.5],[1470.4,1834.1],[1489.9,1858.6],[1482.8,1870.8],[1489.2,1877.2],[1490.8,1882.8],[1507.2,1899.2],[1516.1,1900.4],[1521.5,1905.8],[1514.4,1909.9],[1514.1,1921.4],[1521.9,1934.6],[1522.4,1970.1],[1533.5,1977.8],[1528.8,1991.2],[1511.9,1996.4],[1500.8,2007.2],[1487.2,2012.8],[1474.4,2029.9],[1474.0,2036.5],[1479.9,2047.6],[1497.2,2049.2],[1497.6,2054.1],[1491.2,2056.8],[1490.1,2061.4],[1503.4,2067.9],[1519.9,2048.4],[1535.4,2047.9],[1541.5,2044.0],[1555.4,2043.9],[1564.8,2039.2],[1573.9,2021.4],[1574.8,2005.2],[1587.9,1996.4],[1596.8,1995.2],[1598.4,1985.9],[1607.2,1976.8],[1627.4,1980.1],[1633.5,1984.0],[1641.2,1981.2],[1641.6,1998.1],[1634.8,2005.2],[1633.2,2010.8],[1626.8,2013.2],[1622.5,2021.8],[1625.9,2026.6],[1626.0,2032.5],[1618.1,2042.6],[1617.2,2070.8],[1604.8,2087.2],[1595.9,2084.4],[1592.2,2091.5],[1587.4,2088.1],[1576.6,2088.1],[1570.1,2098.6],[1570.4,2114.1],[1581.9,2126.6],[1578.4,2146.1],[1593.9,2166.6],[1593.2,2170.8],[1586.4,2177.9],[1586.4,2182.1],[1591.9,2187.6],[1600.8,2188.8],[1602.8,2194.8],[1608.8,2196.8],[1610.0,2199.5],[1608.2,2203.5],[1600.2,2196.5],[1595.4,2199.9],[1587.9,2200.4],[1585.6,2210.1],[1579.2,2212.8],[1578.1,2217.4],[1589.5,2228.0],[1596.8,2227.2],[1599.2,2220.8],[1607.8,2216.5],[1612.6,2219.9],[1628.1,2219.6],[1630.1,2198.6],[1632.8,2196.8],[1634.8,2202.8],[1641.6,2205.9],[1642.8,2218.8],[1648.8,2220.8],[1650.8,2226.8],[1656.8,2228.8],[1665.2,2237.2],[1666.8,2242.8],[1673.2,2245.2],[1682.8,2262.8],[1689.2,2265.2],[1690.8,2270.8],[1697.6,2277.9],[1698.8,2286.8],[1705.6,2289.9],[1706.8,2302.8],[1714.5,2304.0],[1720.6,2300.1],[1736.1,2299.6],[1753.2,2282.8],[1754.1,2266.6],[1765.9,2241.4],[1766.1,2222.6],[1773.6,2214.1],[1775.2,2204.8],[1788.1,2203.6],[1817.5,2188.0],[1831.4,2188.1],[1835.9,2195.6],[1844.8,2195.2],[1846.8,2189.2],[1853.6,2186.1],[1854.1,2174.6],[1859.2,2168.8],[1879.4,2167.9],[1889.2,2162.8],[1893.9,2153.4],[1893.9,2146.6],[1888.8,2140.8],[1882.8,2138.8],[1883.9,2136.4],[1888.1,2136.4],[1896.6,2143.9],[1920.1,2143.6],[1925.5,2138.2],[1922.1,2133.4],[1922.4,2125.9],[1929.5,2120.0],[1937.2,2121.2],[1930.5,2130.2],[1944.6,2143.9],[1952.8,2143.2],[1965.2,2130.8],[1966.8,2121.2],[1981.5,2106.2],[1974.8,2102.8],[1973.2,2093.2],[1965.5,2088.0],[1956.1,2095.6],[1951.9,2095.6],[1947.8,2084.5],[1938.8,2089.2],[1937.6,2098.1],[1935.2,2099.2],[1933.6,2081.9],[1929.2,2073.2],[1918.1,2061.4],[1918.1,2050.6],[1925.9,2037.4],[1927.2,2008.8],[1948.8,2003.2],[1953.6,1998.1],[1955.8,1988.5],[1960.6,1991.9],[1966.5,1992.0],[1972.6,1988.1],[1987.4,1987.9],[1997.5,1980.0],[2016.1,1980.4],[2024.2,1995.5],[2043.2,1972.8],[2052.6,1968.1],[2061.5,1972.0],[2102.5,1972.0],[2109.5,1976.0],[2122.5,1976.0],[2128.6,1972.1],[2139.4,1971.9],[2149.6,1962.1],[2150.0,1943.5],[2141.2,1929.2],[2118.8,1906.8],[2117.2,1901.2],[2099.4,1892.1],[2077.5,1892.0],[2071.4,1888.1],[2064.6,1888.1],[2044.8,1907.2],[2036.6,1908.1],[2031.8,1911.5],[2027.4,1908.1],[2019.9,1907.6],[2012.1,1900.4],[2004.6,1899.9],[1999.4,1896.1],[1983.9,1895.6],[1970.4,1886.1],[1970.1,1878.6],[1974.0,1872.5],[1974.1,1838.6],[1987.9,1828.4],[2003.4,1827.9],[2009.5,1824.0],[2035.4,1824.1],[2045.2,1829.2],[2046.4,1838.1],[2053.2,1845.2],[2055.2,1851.2],[2066.5,1856.0],[2073.6,1850.1],[2077.5,1841.8],[2062.4,1818.1],[2062.0,1803.5],[2069.6,1794.1],[2070.8,1785.2],[2077.9,1777.4],[2078.0,1751.5],[2072.8,1744.8],[2066.8,1742.8],[2060.8,1728.8],[2047.9,1727.6],[2038.5,1720.0],[2023.9,1723.6],[2020.8,1712.8],[1999.9,1711.6],[1987.4,1696.1],[1975.9,1696.4],[1967.4,1703.9],[1939.9,1704.4],[1914.8,1733.2],[1913.2,1746.8],[1907.2,1748.8],[1898.5,1757.8],[1913.2,1769.2],[1914.1,1777.4],[1918.0,1783.5],[1917.9,1793.4],[1912.8,1799.2],[1900.6,1799.9],[1894.4,1794.1],[1889.2,1777.2],[1880.8,1768.8],[1855.2,1767.2],[1853.2,1749.2],[1848.1,1744.4],[1835.2,1739.2],[1824.1,1728.4],[1815.2,1727.2],[1790.8,1702.8],[1789.2,1693.2],[1766.8,1670.8],[1756.8,1652.8],[1733.5,1652.0],[1727.4,1655.9],[1713.5,1656.0],[1707.4,1652.1],[1684.6,1651.9],[1678.8,1646.8],[1676.8,1640.8]]],
    10: [[[2231.2,1588.8],[2228.1,1591.6],[2207.2,1596.8],[2202.1,1602.6],[2201.2,1618.8],[2186.1,1630.6],[2186.8,1638.8],[2195.2,1647.2],[2201.2,1649.2],[2202.8,1654.8],[2218.0,1671.5],[2217.2,1678.8],[2202.4,1693.9],[2201.6,1702.1],[2194.4,1709.9],[2193.9,1717.4],[2189.2,1726.8],[2182.5,1732.0],[2175.9,1731.6],[2171.4,1728.1],[2156.6,1728.1],[2152.1,1735.6],[2140.6,1736.1],[2133.5,1740.0],[2119.4,1732.1],[2112.6,1732.1],[2105.5,1736.0],[2087.4,1728.1],[2079.9,1727.6],[2075.4,1724.1],[2067.2,1724.8],[2066.4,1742.1],[2072.8,1744.8],[2077.9,1750.6],[2078.0,1776.5],[2070.4,1785.9],[2069.2,1794.8],[2062.4,1801.9],[2062.0,1816.5],[2077.5,1841.8],[2073.2,1850.8],[2066.5,1856.0],[2055.2,1851.2],[2053.2,1845.2],[2046.4,1838.1],[2045.2,1829.2],[2035.4,1824.1],[2009.5,1824.0],[2003.4,1827.9],[1988.6,1828.1],[1974.1,1838.6],[1974.0,1872.5],[1970.4,1877.9],[1970.0,1884.5],[1975.2,1891.2],[1983.9,1895.6],[1999.4,1896.1],[2003.9,1899.6],[2012.1,1900.4],[2019.9,1907.6],[2027.4,1908.1],[2031.8,1911.5],[2036.6,1908.1],[2044.8,1907.2],[2065.5,1888.0],[2071.4,1888.1],[2077.5,1892.0],[2099.4,1892.1],[2117.2,1901.2],[2118.8,1906.8],[2141.2,1929.2],[2142.8,1934.8],[2149.6,1941.9],[2149.2,1962.8],[2140.1,1971.6],[2128.6,1972.1],[2122.5,1976.0],[2108.6,1975.9],[2102.5,1972.0],[2061.5,1972.0],[2052.6,1968.1],[2043.2,1972.8],[2030.8,1985.2],[2029.2,1990.8],[2022.5,1997.8],[2025.9,2002.6],[2026.4,2010.1],[2033.6,2017.9],[2034.8,2030.8],[2039.9,2035.6],[2052.8,2040.8],[2061.6,2053.9],[2061.2,2058.8],[2050.8,2065.2],[2050.4,2070.1],[2075.9,2083.6],[2083.4,2084.1],[2088.2,2087.5],[2096.8,2083.2],[2107.9,2068.4],[2123.4,2068.1],[2129.5,2074.2],[2123.2,2076.8],[2114.8,2085.2],[2115.2,2087.2],[2130.5,2084.0],[2136.6,2087.9],[2152.8,2088.8],[2158.0,2120.5],[2142.1,2134.6],[2146.0,2152.5],[2138.0,2164.5],[2142.8,2174.8],[2152.8,2176.8],[2155.2,2187.2],[2164.1,2188.4],[2171.9,2195.6],[2195.4,2196.1],[2203.9,2203.6],[2219.4,2204.1],[2227.9,2211.6],[2240.1,2212.4],[2247.9,2219.6],[2256.8,2220.8],[2259.9,2227.6],[2270.5,2228.0],[2297.2,2210.8],[2301.9,2201.4],[2302.1,2186.6],[2305.9,2181.4],[2305.9,2174.6],[2302.0,2168.5],[2301.6,2149.9],[2292.8,2140.8],[2286.5,2138.2],[2289.9,2133.4],[2290.8,2109.2],[2300.1,2107.6],[2304.6,2104.1],[2312.8,2104.8],[2318.0,2111.5],[2314.5,2118.2],[2321.5,2128.0],[2332.8,2127.2],[2348.6,2108.1],[2355.4,2108.1],[2360.6,2111.9],[2371.4,2112.1],[2379.4,2115.9],[2397.2,2098.8],[2398.4,2089.9],[2409.5,2070.2],[2402.0,2056.5],[2406.0,2048.5],[2406.0,2019.5],[2402.4,2014.1],[2401.2,2005.2],[2388.6,2004.1],[2375.2,2011.2],[2373.2,1997.2],[2368.1,1992.4],[2359.2,1991.2],[2352.8,1980.8],[2347.2,1980.8],[2344.1,1987.6],[2335.2,1987.2],[2326.4,1978.1],[2326.0,1963.5],[2329.9,1957.4],[2330.1,1934.6],[2341.6,1918.1],[2342.4,1909.9],[2349.6,1902.1],[2350.8,1889.2],[2360.8,1887.2],[2371.9,1876.4],[2380.8,1875.2],[2389.6,1866.1],[2390.8,1857.2],[2401.6,1846.1],[2402.1,1834.6],[2409.9,1821.4],[2410.0,1803.5],[2405.2,1793.2],[2398.4,1786.1],[2398.0,1779.5],[2405.6,1774.1],[2406.1,1762.6],[2410.0,1755.5],[2390.8,1734.8],[2381.2,1717.2],[2372.8,1708.8],[2366.8,1706.8],[2365.6,1697.9],[2358.8,1690.8],[2357.2,1685.2],[2350.8,1682.8],[2348.8,1676.8],[2343.2,1675.2],[2335.4,1668.1],[2298.8,1666.8],[2294.0,1656.5],[2292.8,1592.8],[2284.6,1591.9],[2278.5,1588.0]],[[1895.2,1760.8],[1893.6,1770.1],[1890.1,1774.6],[1890.4,1786.1],[1899.2,1799.2],[1912.1,1799.6],[1918.0,1792.5],[1917.9,1782.6],[1914.4,1778.1],[1913.6,1769.9],[1904.1,1760.4]]],
    11: [[[2375.2,1324.8],[2346.4,1353.9],[2346.1,1369.4],[2349.5,1374.2],[2346.1,1381.4],[2355.9,1387.6],[2364.1,1388.4],[2375.9,1395.6],[2383.4,1396.1],[2392.8,1400.8],[2397.5,1409.8],[2393.6,1418.1],[2387.4,1423.9],[2371.2,1424.8],[2354.8,1441.2],[2352.8,1447.2],[2331.2,1456.8],[2326.5,1461.8],[2329.9,1466.6],[2328.1,1471.6],[2323.9,1471.6],[2315.4,1464.1],[2307.2,1464.8],[2290.8,1481.2],[2282.4,1497.9],[2282.1,1509.4],[2285.6,1518.1],[2266.1,1538.6],[2266.8,1542.8],[2274.0,1551.5],[2266.1,1562.6],[2266.4,1586.1],[2279.4,1588.1],[2293.9,1594.6],[2294.4,1658.1],[2299.9,1667.6],[2335.4,1668.1],[2343.2,1675.2],[2348.8,1676.8],[2350.8,1682.8],[2357.2,1685.2],[2358.8,1690.8],[2365.6,1697.9],[2366.8,1706.8],[2372.8,1708.8],[2381.2,1717.2],[2390.8,1734.8],[2409.2,1753.2],[2410.8,1758.8],[2425.2,1761.2],[2427.9,1779.6],[2432.1,1779.6],[2437.2,1774.8],[2438.4,1765.9],[2444.6,1760.1],[2491.4,1759.9],[2509.5,1744.0],[2519.4,1744.1],[2529.2,1749.2],[2522.4,1757.9],[2521.2,1766.8],[2515.2,1768.8],[2508.1,1775.6],[2499.2,1776.8],[2497.2,1786.8],[2482.5,1797.8],[2489.9,1802.6],[2490.0,1832.5],[2478.5,1850.2],[2485.9,1866.6],[2485.9,1873.4],[2482.0,1880.5],[2485.9,1886.6],[2486.1,1897.4],[2495.2,1911.2],[2543.4,1911.9],[2547.9,1908.4],[2555.4,1907.9],[2583.8,1896.5],[2588.6,1899.9],[2594.5,1900.0],[2600.6,1896.1],[2615.4,1895.9],[2619.9,1892.4],[2628.1,1891.6],[2637.2,1882.8],[2638.8,1877.2],[2645.6,1874.1],[2645.2,1869.2],[2638.8,1865.2],[2653.6,1854.1],[2654.1,1826.6],[2661.6,1818.1],[2662.4,1809.9],[2669.6,1798.1],[2670.4,1785.9],[2675.9,1780.4],[2684.1,1779.6],[2693.6,1774.1],[2693.9,1766.6],[2690.0,1760.5],[2690.0,1747.5],[2694.8,1737.2],[2709.5,1728.0],[2768.1,1727.6],[2777.2,1718.8],[2789.6,1694.1],[2789.6,1673.9],[2766.8,1650.8],[2765.6,1641.9],[2758.8,1634.8],[2757.2,1629.2],[2736.1,1616.4],[2728.6,1615.9],[2719.2,1611.2],[2714.1,1605.4],[2714.1,1594.6],[2717.6,1590.1],[2718.4,1581.9],[2733.6,1562.1],[2734.4,1553.9],[2743.2,1536.8],[2752.6,1532.1],[2767.4,1531.9],[2771.9,1528.4],[2780.1,1527.6],[2791.2,1516.8],[2800.6,1512.1],[2819.4,1512.1],[2826.5,1516.0],[2833.2,1510.8],[2826.0,1500.5],[2826.1,1490.6],[2830.0,1484.5],[2829.6,1469.9],[2822.8,1462.8],[2821.2,1457.2],[2815.2,1455.2],[2813.2,1449.2],[2807.2,1447.2],[2794.8,1434.8],[2792.8,1428.8],[2779.2,1423.2],[2768.8,1412.8],[2763.4,1415.9],[2755.9,1415.6],[2732.8,1392.8],[2724.6,1392.1],[2719.8,1395.5],[2707.4,1384.1],[2687.9,1388.4],[2682.8,1393.2],[2681.2,1398.8],[2670.5,1405.8],[2675.2,1411.2],[2681.2,1413.2],[2681.2,1422.8],[2678.8,1422.8],[2676.1,1416.4],[2668.6,1415.9],[2663.8,1412.5],[2650.4,1425.9],[2650.1,1453.4],[2657.5,1466.2],[2642.4,1485.9],[2641.9,1509.4],[2629.2,1534.8],[2619.9,1536.4],[2607.4,1547.9],[2600.6,1547.9],[2595.8,1544.5],[2591.4,1551.9],[2587.2,1551.2],[2580.1,1544.4],[2571.2,1544.8],[2570.1,1553.4],[2577.2,1561.2],[2577.9,1565.4],[2559.8,1579.5],[2550.8,1570.8],[2549.2,1565.2],[2539.2,1559.2],[2526.1,1545.4],[2526.4,1533.9],[2534.0,1524.5],[2533.9,1506.6],[2526.8,1502.8],[2526.1,1498.6],[2533.6,1494.1],[2537.9,1485.4],[2538.4,1473.9],[2546.0,1463.5],[2534.5,1450.2],[2537.9,1445.4],[2538.0,1435.5],[2534.1,1429.4],[2533.6,1417.9],[2526.4,1410.1],[2525.2,1401.2],[2516.8,1392.8],[2510.8,1390.8],[2509.2,1377.2],[2495.4,1364.1],[2487.9,1364.4],[2478.5,1372.0],[2464.6,1371.9],[2460.1,1368.4],[2451.2,1367.2],[2450.0,1363.5],[2453.9,1357.4],[2453.9,1346.6],[2444.1,1336.4],[2428.6,1336.1],[2412.1,1347.6],[2400.6,1347.9],[2390.8,1338.8],[2388.8,1332.8]],[[2683.2,1624.8],[2670.4,1629.9],[2670.1,1657.4],[2679.9,1667.6],[2695.4,1667.9],[2701.9,1657.4],[2701.9,1634.6],[2692.1,1624.4]]],
    12: [[[3003.2,1448.8],[2986.8,1465.2],[2984.8,1471.2],[2978.5,1468.0],[2961.5,1468.0],[2955.4,1471.9],[2947.9,1472.4],[2940.1,1479.6],[2931.2,1480.8],[2922.8,1489.2],[2921.2,1494.8],[2914.8,1497.2],[2913.9,1505.4],[2910.0,1511.5],[2910.4,1518.1],[2913.9,1522.6],[2914.1,1533.4],[2918.0,1539.5],[2914.1,1546.6],[2913.9,1557.4],[2898.8,1569.2],[2897.6,1578.1],[2890.4,1585.9],[2889.9,1593.4],[2886.0,1599.5],[2889.9,1621.4],[2880.2,1631.5],[2866.4,1610.1],[2865.2,1597.2],[2860.1,1592.4],[2847.2,1591.2],[2845.2,1585.2],[2830.4,1570.1],[2830.1,1542.6],[2837.5,1533.8],[2830.8,1526.8],[2829.2,1521.2],[2819.4,1512.1],[2800.6,1512.1],[2791.2,1516.8],[2780.1,1527.6],[2772.6,1528.1],[2767.4,1531.9],[2752.6,1532.1],[2743.2,1536.8],[2734.4,1553.9],[2733.6,1562.1],[2718.4,1581.9],[2717.9,1589.4],[2714.1,1594.6],[2714.8,1606.8],[2719.9,1611.6],[2728.6,1615.9],[2736.1,1616.4],[2756.8,1628.8],[2758.8,1634.8],[2765.6,1641.9],[2766.8,1650.8],[2790.0,1675.5],[2789.6,1694.1],[2777.2,1718.8],[2768.8,1727.2],[2708.6,1728.1],[2694.8,1737.2],[2690.0,1747.5],[2690.1,1761.4],[2693.9,1766.6],[2694.1,1781.4],[2697.6,1785.9],[2698.4,1794.1],[2705.6,1801.9],[2710.4,1822.1],[2721.2,1833.2],[2722.4,1842.1],[2725.9,1846.6],[2722.0,1856.5],[2725.6,1861.9],[2726.0,1868.5],[2714.1,1886.6],[2717.9,1894.6],[2717.2,1906.8],[2692.8,1927.2],[2687.2,1928.8],[2682.1,1937.4],[2687.8,1943.5],[2692.6,1940.1],[2698.5,1940.0],[2707.8,1947.5],[2712.2,1944.5],[2721.6,1953.9],[2721.6,1958.1],[2714.0,1967.5],[2714.0,2008.5],[2717.5,2013.8],[2714.0,2019.5],[2714.1,2045.4],[2717.5,2048.0],[2728.8,2047.2],[2733.6,2042.1],[2734.1,2026.6],[2736.8,2024.8],[2738.8,2038.8],[2753.9,2050.6],[2752.8,2055.2],[2746.4,2057.9],[2747.9,2063.6],[2752.8,2063.2],[2767.8,2048.5],[2776.6,2055.9],[2803.4,2056.1],[2817.2,2073.2],[2814.5,2078.2],[2818.5,2080.0],[2821.6,2078.1],[2826.8,2065.2],[2836.8,2063.2],[2840.2,2056.5],[2843.2,2063.2],[2857.2,2069.2],[2858.4,2082.1],[2871.2,2095.2],[2880.1,2096.4],[2891.9,2103.6],[2912.1,2103.6],[2927.8,2088.5],[2935.9,2095.6],[2951.4,2099.9],[2955.9,2096.4],[2964.1,2095.6],[2980.6,2084.1],[3008.8,2083.2],[3009.9,2078.6],[3006.0,2072.5],[3006.8,2057.2],[3035.2,2028.8],[3044.8,2027.2],[3059.2,2012.8],[3064.8,2011.2],[3069.6,2006.1],[3070.4,1997.9],[3077.9,1985.4],[3078.0,1959.5],[3074.1,1953.4],[3073.9,1942.6],[3070.4,1938.1],[3069.6,1929.9],[3062.4,1922.1],[3060.8,1912.8],[3052.2,1908.5],[3048.2,1911.5],[3043.8,1908.5],[3036.2,1919.5],[3030.5,1916.0],[3007.9,1916.4],[3005.2,1922.8],[2992.8,1935.2],[2976.1,1943.6],[2968.6,1943.9],[2964.8,1936.8],[2951.9,1935.6],[2940.8,1924.8],[2935.2,1923.2],[2932.8,1916.8],[2924.1,1912.4],[2903.2,1911.2],[2901.2,1901.2],[2894.4,1898.1],[2893.6,1885.9],[2882.5,1866.2],[2885.9,1861.4],[2886.8,1853.2],[2895.9,1848.4],[2903.4,1847.9],[2909.5,1844.0],[2919.4,1844.1],[2923.9,1847.6],[2930.5,1848.0],[2936.6,1844.1],[2948.1,1843.6],[2957.2,1834.8],[2958.4,1825.9],[2964.2,1820.5],[2972.8,1824.8],[2977.2,1830.8],[2968.1,1839.6],[2959.2,1840.8],[2953.2,1850.8],[2938.8,1862.8],[2947.9,1871.6],[2956.1,1871.6],[2961.2,1866.8],[2968.2,1852.5],[2975.2,1867.2],[2984.1,1868.4],[3001.2,1881.2],[3002.4,1890.1],[3007.2,1895.2],[3023.4,1899.9],[3029.5,1894.2],[3022.4,1890.1],[3024.6,1884.1],[3028.8,1884.8],[3036.6,1891.9],[3053.2,1890.8],[3054.0,1879.5],[3050.1,1873.4],[3050.0,1863.5],[3053.6,1858.1],[3055.2,1848.8],[3064.1,1847.6],[3068.6,1844.1],[3086.5,1844.0],[3091.9,1851.6],[3100.1,1851.6],[3109.6,1842.1],[3109.9,1830.6],[3104.2,1824.5],[3099.4,1827.9],[3095.2,1827.2],[3094.8,1821.2],[3101.2,1814.8],[3102.8,1809.2],[3109.2,1806.8],[3111.9,1800.4],[3120.1,1800.4],[3127.8,1807.5],[3129.9,1805.4],[3129.9,1794.6],[3126.0,1788.5],[3129.9,1781.4],[3129.9,1774.6],[3124.8,1768.8],[3118.8,1766.8],[3117.6,1757.9],[3112.8,1752.8],[3107.8,1755.5],[3103.4,1752.1],[3095.9,1751.6],[3088.2,1744.5],[3083.4,1747.9],[3075.2,1747.2],[3070.4,1742.1],[3069.9,1730.6],[3065.2,1721.2],[3056.8,1712.8],[3051.2,1711.2],[3040.8,1696.8],[3032.6,1695.9],[3023.2,1691.2],[3008.8,1668.8],[2998.5,1664.0],[2988.6,1664.1],[2980.6,1667.9],[2970.4,1658.1],[2970.8,1645.2],[2976.8,1643.2],[2991.2,1628.8],[3000.8,1627.2],[3013.2,1614.8],[3015.2,1604.8],[3034.5,1604.0],[3042.5,1608.0],[3049.9,1601.4],[3049.2,1597.2],[3039.2,1591.2],[3038.0,1587.5],[3053.9,1573.4],[3054.0,1503.5],[3057.9,1497.4],[3057.9,1490.6],[3053.2,1481.2],[3046.8,1478.8],[3036.8,1456.8],[3027.4,1452.1],[3015.9,1451.6],[3011.4,1448.1]],[[2683.2,1624.8],[2670.4,1629.9],[2670.1,1657.4],[2679.9,1667.6],[2695.4,1667.9],[2701.9,1657.4],[2701.9,1634.6],[2692.1,1624.4]]]
  }

  function layout(sw, sh) {
    var k = 1
    var availW = sw - 12
    var availH = sh - 8
    if (TOTAL_W > availW || HT > availH) {
      k = Math.min(availW / TOTAL_W, availH / HT)
      if (k < 0.45) k = 0.45
    }
    LAY.k = k
    LAY.ox = Math.round((sw - TOTAL_W * k) / 2)
    LAY.oy = Math.round((sh - HT * k) / 2)
    LAY.sw = sw
    LAY.sh = sh
    return LAY
  }
  // 지도 뷰포트를 자르는 스크롤 리전 — GuiGraphics.enableScissor 는 포즈(translate/scale)를 따라가지 않고
  //   GUI 픽셀(스케일된 화면) 좌표를 그대로 받는다. 그래서 설계 좌표(VX..VX+VW, VY..VY+VH)를 현재 레이아웃
  //   변환(ox + x*k)으로 화면 좌표로 바꿔 넘긴다. (안 바꾸면 k>1 인 GUI 스케일에서 지도가 왼쪽 위만 잘려 보인다)
  function viewportScissor() {
    var k = Number(LAY.k) || 1, ox = Number(LAY.ox) || 0, oy = Number(LAY.oy) || 0
    var x0 = Math.round(ox + VX * k), y0 = Math.round(oy + VY * k)
    var x1 = Math.round(ox + (VX + VW) * k), y1 = Math.round(oy + (VY + VH) * k)
    if (LAY.sw > 0) { if (x0 < 0) x0 = 0; if (x1 > LAY.sw) x1 = LAY.sw }
    if (LAY.sh > 0) { if (y0 < 0) y0 = 0; if (y1 > LAY.sh) y1 = LAY.sh }
    if (x1 < x0) x1 = x0
    if (y1 < y0) y1 = y0
    return { x0: x0, y0: y0, x1: x1, y1: y1 }
  }
  // 왼쪽 사이드 독 자리 — MenuCore.dockTabRects(창 높이, 현재 차원 탭 수) 사용 (위 탭 상단 14px · 메뉴 탭 하단 고정)
  function dockRects(tabCount) {
    var n = (tabCount && tabCount > 0) ? tabCount : sideTabsNow().length
    if (MCORE && typeof MCORE.dockTabRects === 'function') {
      try { return MCORE.dockTabRects(WH, n) } catch (e0) {}
    }
    var out = []
    for (var i = 0; i < n; i++) {
      var y = (i === n - 1) ? Math.round(WH - DOCK_BOTTOM - TAB_H) : DOCK_TOP + i * TAB_STEP
      out.push({ x: 0, y: y, w: TAB_W, h: TAB_H })
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 상태
  // ══════════════════════════════════════════════════════════════
  var st = {
    have: false, dim: '', visited: {}, unlocked: { starter: true }, built: '', zone: 0,
    px: 0, py: 65, pz: 0, yaw: 0, cur: '', mapIsland: '',
    nav: { on: false, poi: '', x: 0, z: 0, name: '' },
    zoom: ZOOM_BASE, zoomTarget: ZOOM_BASE, zoomFocus: null, zoomAnimAt: 0,
    camX: 0, camY: 0,
    selPoi: '', selInfo: false, hoverPoi: '', hoverZone: -1, hoverLegend: '', hoverLegendCol: 0,
    drag: null, labelRects: [], chipRects: [], lastMapClick: { x: 0, y: 0, at: 0 },
    msg: '', msgOk: true, msgAt: 0,
    lastClick: { poi: '', at: 0 },
    lastStateAt: 0, openedAt: 0
  }
  var currentScreen = null
  var hb = { screen: null, lastSent: 0 }
  var clicks = []
  var markers = []
  var errLogged = false

  function zoomNow() { return st.zoom }
  // 화면 px / 월드 블록
  function viewScale() { return zoomNow() * BASE_PPB }
  function clampView() {
    var s = viewScale()
    var halfW = (VW / 2) / s
    var halfH = (VH / 2) / s
    var wx = WORLD_VIEW.x1 - WORLD_VIEW.x0, wz = WORLD_VIEW.z1 - WORLD_VIEW.z0
    if (halfW * 2 >= wx) st.camX = (WORLD_VIEW.x0 + WORLD_VIEW.x1) / 2
    else st.camX = Math.max(WORLD_VIEW.x0 + halfW, Math.min(WORLD_VIEW.x1 - halfW, st.camX))
    if (halfH * 2 >= wz) st.camY = (WORLD_VIEW.z0 + WORLD_VIEW.z1) / 2
    else st.camY = Math.max(WORLD_VIEW.z0 + halfH, Math.min(WORLD_VIEW.z1 - halfH, st.camY))
  }
  // ── 현재 보고 있는(포커스) 섬 ──
  //   st.mapIsland 가 비어 있으면 현재 서 있는 섬(st.cur)을 따라간다. 머리띠의 [전체][1섬][2섬][3섬] 칩은 카메라를 그 섬으로 옮긴다(숨김 필터 아님).
  function mapIslandModule(iid) {
    var id = String(iid || '')
    if (id === 'island2') return (typeof W.getIsland2 === 'function') ? W.getIsland2() : null
    if (id === 'island3') return (typeof W.getIsland3 === 'function') ? W.getIsland3() : null
    return null
  }
  function mapIslandId() {
    if (st.mapIsland === 'starter' || st.mapIsland === 'island2' || st.mapIsland === 'island3') return st.mapIsland
    if (st.cur === 'island2' || st.cur === 'island3') return st.cur
    return 'starter'
  }
  function mapTexKey() {
    var mi = mapIslandId()
    return (mi === 'island2') ? 'map2' : ((mi === 'island3') ? 'map3' : 'map')
  }
  function islandCenterOf(iid) {
    var m = worldMapOf(iid)
    return { x: (m.wx0 + m.wx1) / 2, z: (m.wz0 + m.wz1) / 2 }
  }
  // 카메라를 그 섬으로 부드럽게 이동 (포커스 — 숨김/필터가 아니다)
  function focusIsland(iid) {
    var id = (iid === 'island2') ? 'island2' : ((iid === 'island3') ? 'island3' : 'starter')
    st.mapIsland = id
    var c = islandCenterOf(id)
    st.zoomTarget = clampZoom(focusZoomOf(id))
    st.zoomFocus = { vx: VX + VW / 2, vy: VY + VH / 2, wx: c.x, wz: c.z }
    st.zoomAnimAt = Date.now()
    st.selPoi = ''
    st.selInfo = false
    st.hoverPoi = ''
    st.hoverZone = -1
  }
  // 통합(전체) 뷰로 부드럽게 이동 — 3개 섬 + 모험가 마을이 한 화면에
  function focusWorld() {
    st.zoomTarget = clampZoom(zoomMin())
    st.zoomFocus = { vx: VX + VW / 2, vy: VY + VH / 2, wx: (CONTENT_BOX.x0 + CONTENT_BOX.x1) / 2, wz: (CONTENT_BOX.z0 + CONTENT_BOX.z1) / 2 }
    st.zoomAnimAt = Date.now()
    st.selPoi = ''
    st.selInfo = false
    st.hoverPoi = ''
    st.hoverZone = -1
  }
  // 애니메이션 없이 즉시 그 섬 포커스로 (열 때 · 현재 섬이 바뀔 때)
  function snapFocusTo(iid) {
    var id = (iid === 'island2') ? 'island2' : ((iid === 'island3') ? 'island3' : 'starter')
    var c = islandCenterOf(id)
    st.zoom = clampZoom(focusZoomOf(id))
    st.zoomTarget = st.zoom
    st.zoomFocus = null
    st.camX = c.x
    st.camY = c.z
    clampView()
  }
  function switchMapIsland() {
    var curId = mapIslandId()
    focusIsland(curId === 'starter' ? 'island2' : ((curId === 'island2') ? 'island3' : 'starter'))
  }
  function worldToScreen(wx, wz) {
    var s = viewScale()
    return { x: VX + VW / 2 + (Number(wx) - st.camX) * s, y: VY + VH / 2 + (Number(wz) - st.camY) * s }
  }
  function screenToWorld(vx, vy) {
    var s = viewScale()
    return { x: st.camX + (vx - VX - VW / 2) / s, z: st.camY + (vy - VY - VH / 2) / s }
  }
  function clampZoom(z) {
    var n = Number(z)
    var lo = zoomMin()
    if (!isFinite(n)) return ZOOM_BASE
    if (n < lo) return lo
    if (n > ZOOM_MAX) return ZOOM_MAX
    return n
  }
  // 목표 배율로 부드럽게 이동 — aroundVx/Vy(화면 설계 좌표) 아래의 지도를 고정점으로 둔다(커서 기준 줌)
  function zoomTo(target, aroundVx, aroundVy) {
    var nt = clampZoom(target)
    var vx = (aroundVx === undefined || aroundVx === null) ? (VX + VW / 2) : Number(aroundVx)
    var vy = (aroundVy === undefined || aroundVy === null) ? (VY + VH / 2) : Number(aroundVy)
    var under = screenToWorld(vx, vy)
    st.zoomTarget = nt
    st.zoomFocus = { vx: vx, vy: vy, wx: under.x, wz: under.z }
    st.zoomAnimAt = Date.now()
  }
  // 휠 한 칸 / +/- 키 한 번
  function zoomStep(dir, aroundVx, aroundVy, factor) {
    var f = factor || ZOOM_WHEEL
    var mul = dir > 0 ? f : (1 / f)
    zoomTo(st.zoomTarget * mul, aroundVx, aroundVy)
  }
  // 매 프레임 — 목표 배율·앵커로 지수 감쇠(약 70ms 시정수). 앵커가 있으면 그 지점을 정확히 고정한 채 배율만 따라간다.
  function stepZoomAnim(forceSnap) {
    var now = Date.now()
    var dt = now - (st.zoomAnimAt || now)
    st.zoomAnimAt = now
    if (!isFinite(dt) || dt < 0) dt = 16
    if (dt > 120) dt = 120
    var k = forceSnap ? 1 : (dt > 0 ? (1 - Math.exp(-dt / 70)) : 1)
    var d = st.zoomTarget - st.zoom
    var changing = false
    if (forceSnap) st.zoom = st.zoomTarget
    else if (Math.abs(d) > 0.0004) { st.zoom += d * k; changing = true }
    else st.zoom = st.zoomTarget
    if (st.zoomFocus) {
      var s = viewScale()
      var tcx = st.zoomFocus.wx - (st.zoomFocus.vx - VX - VW / 2) / s
      var tcy = st.zoomFocus.wz - (st.zoomFocus.vy - VY - VH / 2) / s
      if (changing) {
        // 배율이 바뀌는 동안은 앵커 지점을 화면에 그대로 고정
        st.camX = tcx; st.camY = tcy
      } else {
        var dc = Math.abs(tcx - st.camX) + Math.abs(tcy - st.camY)
        if (dc > 0.05 && !forceSnap) {
          st.camX += (tcx - st.camX) * k
          st.camY += (tcy - st.camY) * k
        } else {
          st.camX = tcx; st.camY = tcy
          if (st.zoom === st.zoomTarget) st.zoomFocus = null
        }
      }
    }
    clampView()
  }
  // 포커스한 섬으로 부드럽게 되돌림 (더블클릭·R·0·배율 칩) — 통합 뷰에 있으면 전체 보기로
  function resetView() {
    if (zoomNow() <= zoomMin() * 1.12) { focusWorld(); return }
    focusIsland(mapIslandId())
  }
  // 애니메이션 없이 즉시 포커스 배율로
  function snapView() {
    snapFocusTo(mapIslandId())
  }
  // 이전 API 호환 — 배율 단계표 인덱스로 이동
  function setZoom(idx, aroundVx, aroundVy) {
    var zs = zoomStops()
    var ni = Math.max(0, Math.min(zs.length - 1, Math.round(Number(idx) || 0)))
    zoomTo(zs[ni], aroundVx, aroundVy)
    playClick()
  }
  function isVisited(poiId) { return !!st.visited[poiId] }
  function canWarp(poi) {
    if (!poi) return false
    if (poi.type === 'village' || poi.type === 'portal') return true
    return isVisited(poi.id)
  }
  function selPoiObj() { return st.selPoi ? W.poiById(st.selPoi) : null }
  function navPoiObj() {
    if (!st.nav.on || !st.nav.poi) return null
    return W.poiById(st.nav.poi)
  }
  function toast(text, ok) {
    st.msg = String(text || '')
    st.msgOk = ok !== false
    st.msgAt = Date.now()
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 패킷
  // ══════════════════════════════════════════════════════════════
  function sendAct(obj) {
    try {
      if (mc && mc.player && typeof mc.player.sendData === 'function') mc.player.sendData('rrpg:map_act', obj)
    } catch (e) {
      if (!errLogged) { errLogged = true; console.error(logTag + '패킷 전송 실패: ' + e) }
    }
  }
  function dStr(d, key) {
    if (!d) return ''
    var v = ''
    try { v = String(d.getString(key)) } catch (e) { v = '' }
    if (v === 'null' || v === 'undefined') v = ''
    return v
  }
  function dInt(d, key) {
    if (!d) return 0
    var v = 0
    try { v = Number(d.getInt(key)) } catch (e0) {
      try { v = Number(d.getDouble(key)) } catch (e1) { v = 0 }
    }
    if (!isFinite(v)) v = 0
    return Math.floor(v)
  }
  function dNum(d, key) {
    if (!d) return 0
    var v = 0
    try { v = Number(d.getDouble(key)) } catch (e0) {
      try { v = Number(d.getInt(key)) } catch (e1) { v = 0 }
    }
    if (!isFinite(v)) v = 0
    return v
  }
  function applyState(d) {
    if (!d) return
    st.have = true
    st.dim = dStr(d, 'dim')
    st.built = dStr(d, 'built')
    st.unlocked = W.parseUnlocked(dStr(d, 'unlocked'))
    st.visited = W.parseVisited(dStr(d, 'visited'))
    st.zone = dInt(d, 'zone')
    st.px = dNum(d, 'px')
    st.py = dNum(d, 'py')
    st.pz = dNum(d, 'pz')
    st.yaw = dNum(d, 'yaw')
    var prevCur0 = st.cur
    st.cur = dStr(d, 'cur')
    if (st.cur !== prevCur0) {
      st.mapIsland = ''
      // v14: 섬이 바뀌면 카메라를 그 섬으로 (화면이 닫혀 있으면 열 때 snapFocus)
      if (currentScreen) snapFocusTo(st.cur === 'island2' ? 'island2' : (st.cur === 'island3' ? 'island3' : 'starter'))
    }
    var navId = dStr(d, 'nav')
    st.nav = {
      on: !!navId, poi: navId,
      x: dNum(d, 'navX'), z: dNum(d, 'navZ'),
      name: dStr(d, 'navName') || (navId && W.poiById(navId) ? W.poiById(navId).name : '')
    }
    if (st.nav.on && !st.nav.name) st.nav.name = '목표'
    var msg = dStr(d, 'msg')
    if (msg) toast(msg, dInt(d, 'msgOk') !== 0)
    st.lastStateAt = Date.now()
    var wantOpen = dInt(d, 'open') === 1
    if (wantOpen) openScreen()
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 그리기 — 창 · 독 · 머리띠
  // ══════════════════════════════════════════════════════════════
  function drawWindow(g) {
    txNine(g, 'shadow9', WX - 6, -5, WW + 12, WH + 14)
    if (!txNine(g, 'win9', WX, 0, WW, WH)) {
      fillRect(g, WX, 0, WW, WH, C.paperDk)
      boxBorder(g, WX, 0, WW, WH, C.edgeDark)
      boxBorder(g, WX + 4, 4, WW - 8, WH - 8, C.line)
    }
    fillRect(g, WX + 12, 3, WW - 24, 1, (0x14FFFFFF | 0))
  }
  function drawSideTab(g, font, x, y, tab, sel, hov) {
    var cx = x + TAB_W / 2
    var glyph = DOCK_ICON[String(tab.id)] || 'grid'
    var isz = 14
    var label = fit(font, tab.label, TAB_W - 4)
    if (sel) {
      txGlow(g, cx, y + TAB_H / 2, TAB_W - 2, TAB_H + 14, 52 / 255, 211 / 255, 153 / 255, 0.30)
      if (!txNine(g, 'tabOn', x, y, TAB_W, TAB_H)) {
        fillRect(g, x, y, TAB_W, TAB_H, (0xD9122A24 | 0))
        boxBorder(g, x, y, TAB_W, TAB_H, EMERALD_HI)
      }
      if (!txIconC(g, glyph, cx, y + 9, isz, 110 / 255, 231 / 255, 183 / 255, 1)) fillRect(g, cx - 2, y + 7, 4, 4, EMERALD_HI)
      drawCenterScaled(g, font, label, cx, y + TAB_H - 10, 1, WHITE, false)
      return
    }
    if (!txNine(g, hov ? 'tabHov' : 'tabOff', x, y, TAB_W, TAB_H)) {
      fillRect(g, x, y, TAB_W, TAB_H, hov ? (0x18FFFFFF | 0) : (0x0DFFFFFF | 0))
      boxBorder(g, x, y, TAB_W, TAB_H, hov ? (0x47FFFFFF | 0) : (0x1AFFFFFF | 0))
    }
    if (!txIconC(g, glyph, cx, y + 9, isz, 1, 1, 1, hov ? 0.94 : 0.62)) fillRect(g, cx - 2, y + 7, 4, 4, MUTED)
    drawCenterScaled(g, font, label, cx, y + TAB_H - 10, 1, hov ? WHITE : MUTED, false)
  }
  function drawDock(g, font, mx, my, push) {
    var i
    var tabs = sideTabsNow()
    var n = tabs.length
    var rects = dockRects(n)
    var hovIdx = -1
    for (i = 0; i < n; i++) {
      var r = rects[i]
      var sel = (tabs[i].id === ACTIVE_TAB)
      var hov = !sel && hit(mx, my, r.x, r.y, r.w, r.h)
      if (hov) { hovIdx = i; continue }
      drawSideTab(g, font, r.x, r.y, tabs[i], sel, false)
    }
    if (hovIdx >= 0) {
      var hr = rects[hovIdx]
      drawSideTab(g, font, hr.x, hr.y, tabs[hovIdx], false, true)
    }
    for (i = 0; i < n; i++) {
      if (tabs[i].id === ACTIVE_TAB) continue
      var ar = rects[i]
      push(ar.x, ar.y, ar.w, ar.h, 'tab:' + tabs[i].id)
    }
  }
  var FOCUS_CHIPS = [
    { id: 'world', label: '전체' },
    { id: 'starter', label: '1섬' },
    { id: 'island2', label: '2섬' },
    { id: 'island3', label: '3섬' }
  ]
  // 지금 화면이 어느 섬에 포커스돼 있나 — 최소 줌 근처면 'world'(통합 보기)
  function focusIslandOfView() {
    if (zoomNow() <= zoomMin() * 1.12) return 'world'
    return mapIslandId()
  }
  // 머리띠 자리 계산 — 해상도·GUI 스케일·폰트 폭과 무관하게 제목 · 부제 · [전체][1섬][2섬][3섬] · 닫기(X)가
  //   카드 안에서 절대 겹치거나 잘리지 않도록 오른쪽 묶음(닫기 → 칩)을 오른쪽부터 역산하고, 남은 왼쪽 폭에 맞춰
  //   제목 배율과 부제(전체 → 짧은 판 → 말줄임)를 고른다.
  var HDR = { padL: 12, padR: 14, icon: 18, titleX: WX + 36, closeSize: 14, closeY: 10, closeGap: 8, chipGap: 3, chipY: 9, chipH: 16, chipMinW: 26, chipPadX: 10, leftGap: 10 }
  function headerLayout(font, fv, islObj) {
    var cs = HDR.closeSize
    var closeX = WX + WW - HDR.padR - cs
    var closeY = HDR.closeY
    var chipW = [], totalChips = 0, i
    for (i = 0; i < FOCUS_CHIPS.length; i++) {
      var w = Math.max(HDR.chipMinW, Math.round(strW(font, FOCUS_CHIPS[i].label)) + HDR.chipPadX)
      chipW.push(w)
      totalChips += w
      if (i > 0) totalChips += HDR.chipGap
    }
    var chipsRight = closeX - HDR.closeGap
    var chipsX = chipsRight - totalChips
    var maxLeft = chipsX - HDR.leftGap
    var title = (fv === 'world') ? '모험 월드 지도' : ((fv === 'island3') ? '침몰한 산호 도시' : ((fv === 'island2') ? '잿빛 왕관' : '시작의 섬'))
    var subFull = (fv === 'world')
      ? ('전체 보기 · 3개 섬 1~12구역 · ' + W.POIS.length + '곳')
      : ((fv === 'island3')
        ? ('모험 지도 · 9~12구역 · ' + (islObj ? islObj.pois.length : 17) + '개 장소')
        : ((fv === 'island2')
          ? ('모험 지도 · 5~8구역 · ' + (islObj ? islObj.pois.length : 18) + '개 장소')
          : ('모험 지도 · 1~4구역 · ' + (islObj ? islObj.pois.length : 18) + '개 장소')))
    var subShort = (fv === 'world')
      ? ('3개 섬 · 1~12구역')
      : ((fv === 'island3')
        ? ('9~12구역 · ' + (islObj ? islObj.pois.length : 17) + '곳')
        : ((fv === 'island2')
          ? ('5~8구역 · ' + (islObj ? islObj.pois.length : 18) + '곳')
          : ('1~4구역 · ' + (islObj ? islObj.pois.length : 18) + '곳')))
    var titleW0 = strW(font, title)
    var avail = maxLeft - HDR.titleX
    var tScale = 1.8
    var tW = titleW0 * tScale
    var subFullW = strW(font, subFull)
    var subShortW = strW(font, subShort)
    // ① 전체 부제가 들어가면 그대로(모자라면 제목을 1.5배까지 살짝 줄여 전체 부제 유지)
    // ② 그래도 안 되면 제목을 1.35배까지 줄이며 짧은 부제 → 말줄임 순으로
    if (tW + 8 + subFullW > avail) {
      var fitFull = (avail - 8 - subFullW) / Math.max(1, titleW0)
      if (fitFull >= 1.5) {
        tScale = Math.min(tScale, fitFull)
      } else if (tW + 8 + subShortW > avail) {
        var fitShort = (avail - 8 - subShortW) / Math.max(1, titleW0)
        tScale = Math.max(1.35, Math.min(tScale, fitShort))
      }
      tW = titleW0 * tScale
    }
    var subX = Math.ceil(HDR.titleX + tW + 8)
    var subMax = maxLeft - subX
    var subTxt = ''
    if (subMax >= 24) {
      if (subFullW <= subMax) subTxt = subFull
      else if (subShortW <= subMax) subTxt = subShort
      else subTxt = fit(font, subShort, subMax)
    }
    var titleMax = Math.max(0, Math.floor(avail))
    return {
      closeX: closeX, closeY: closeY, cs: cs,
      chipW: chipW, chipsX: chipsX, chipsRight: chipsRight, chipY: HDR.chipY, chipH: HDR.chipH, chipGap: HDR.chipGap,
      maxLeft: maxLeft, title: title, titleX: HDR.titleX, titleScale: tScale, titleW: tW, titleMax: titleMax,
      subFull: subFull, subShort: subShort, subTxt: subTxt, subX: subX, subMax: subMax
    }
  }
  function drawHeader(g, font, mx, my, push) {
    if (!txIcon(g, 'map', WX + HDR.padL, 10, HDR.icon, 0.941, 0.784, 0.471, 1)) fillRect(g, WX + HDR.padL + 3, 13, 12, 12, GOLD)
    var fv = focusIslandOfView()
    var iid = (fv === 'world') ? 'starter' : fv
    var islObj = (typeof W.islandById === 'function') ? W.islandById(iid) : null
    var H = headerLayout(font, fv, islObj)
    drawTextScaled(g, font, H.title, H.titleX, 8, H.titleScale, C.ink, false)
    if (H.subTxt) drawStr(g, font, H.subTxt, H.subX, 17, C.inkSoft, false)
    // 섬 포커스 칩 — [전체][1섬][2섬][3섬] : 카메라를 그 섬으로 이동(숨김/필터 아님)
    var fx = H.chipsX
    for (var fi = 0; fi < FOCUS_CHIPS.length; fi++) {
      var fc = FOCUS_CHIPS[fi]
      var cw = H.chipW[fi]
      var fact = (fv === fc.id)
      var fhov = hit(mx, my, fx, H.chipY, cw, H.chipH)
      if (!txNine(g, fact ? 'pillOn' : (fhov ? 'pillHov' : 'pillOff'), fx, H.chipY, cw, H.chipH)) {
        fillRect(g, fx, H.chipY, cw, H.chipH, fact ? EMERALD : (fhov ? (0x29E6E7B7 | 0) : (0x0DFFFFFF | 0)))
        boxBorder(g, fx, H.chipY, cw, H.chipH, fact ? (0x8CFFE4F4 | 0) : (fhov ? EMERALD_HI : (0x29FFFFFF | 0)))
      }
      drawCenter(g, font, fc.label, fx + cw / 2, H.chipY + 4, fact ? DARK_TXT : (fhov ? WHITE : SOFT_WHITE), false)
      push(fx, H.chipY, cw, H.chipH, 'focus:' + fc.id)
      fx += cw + H.chipGap
    }
    // 닫기 (오른쪽 위 — 카드 오른쪽 여백 12 안에 온전히)
    var cx = H.closeX
    var cy = H.closeY
    var cs = H.cs
    var chov = hit(mx, my, cx, cy, cs, cs)
    if (!txNine(g, chov ? 'closeCHov' : 'closeC', cx, cy, cs, cs)) {
      fillRect(g, cx, cy, cs, cs, chov ? (0x38FF7A70 | 0) : (0x2EFFFFFF | 0))
      boxBorder(g, cx, cy, cs, cs, chov ? RED : (0x57FFFFFF | 0))
    }
    var ccol = chov ? RED_HI : WHITE
    var cc = rgbOf(ccol)
    if (!txIconC(g, 'x', cx + cs / 2, cy + cs / 2, 10, cc.r / 255, cc.g / 255, cc.b / 255, 1)) {
      drawCenter(g, font, '✕', cx + cs / 2, cy + 3, ccol, false)
    }
    push(cx, cy, cs, cs, 'close')
    fillRect(g, WX + 12, 36, WW - 24, 1, (0x24FFFFFF | 0))
    fillRect(g, WX + 12, 37, WW - 24, 1, (0x0EFFFFFF | 0))
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 지도 — 텍스처 · 마커 · 라벨 · 플레이어 · 길 안내
  // ══════════════════════════════════════════════════════════════
  // ── v14: 월드 좌표 그대로 — 섬 텍스처 3장을 각자 제 자리에 blit 하고, 마을은 미니 인셋 그림을 실제 자리로 옮겨 그린다 ──
  //   텍스처 사각형의 월드 범위(m.wx0..wx1) 안에서 뷰포트에 보이는 월드 구간만 잘라 텍스처 픽셀(u,v,u+w,v+h)로 blit.
  function blitWorldRect(g, m, wx0, wz0, wx1, wz1) {
    var s = viewScale()
    var vx0 = Math.max(wx0, st.camX - (VW / 2) / s), vx1 = Math.min(wx1, st.camX + (VW / 2) / s)
    var vz0 = Math.max(wz0, st.camY - (VH / 2) / s), vz1 = Math.min(wz1, st.camY + (VH / 2) / s)
    if (vx1 <= vx0 + 0.001 || vz1 <= vz0 + 0.001) return true
    var dx = VX + VW / 2 + (vx0 - st.camX) * s
    var dy = VY + VH / 2 + (vz0 - st.camY) * s
    var dw = (vx1 - vx0) * s, dh = (vz1 - vz0) * s
    var u0 = (vx0 - m.wx0) * m.pxPerBlock, v0 = (vz0 - m.wz0) * m.pxPerBlock
    var u1 = (vx1 - m.wx0) * m.pxPerBlock, v1 = (vz1 - m.wz0) * m.pxPerBlock
    if (u0 < 0) u0 = 0
    if (v0 < 0) v0 = 0
    if (u1 > m.texSize) u1 = m.texSize
    if (v1 > m.texSize) v1 = m.texSize
    if (u1 <= u0 || v1 <= v0) return true
    // 픽셀 경계로 자름 (blit 은 정수 픽셀)
    var ru0 = Math.round(u0), rv0 = Math.round(v0), ru1 = Math.round(u1), rv1 = Math.round(v1)
    if (ru1 <= ru0 || rv1 <= rv0) return true
    return txBlit(g, m.texKey, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh), ru0, rv0, ru1 - ru0, rv1 - rv0)
  }
  // ── v15 바다 배경 — 밝고 맑은 판타지 해역 그라데이션 + 미세 해도 격자 · 등심선 · 나침반 ──
  function drawCompassRose(g, font, cx, cy, r) {
    var colRing = (0x55D8F2FF | 0), colLine = (0x88FFF2C8 | 0), colDim = (0x55FFFFFF | 0)
    var a, k, p, w, ang
    for (a = 0; a < 64; a++) {
      ang = a * Math.PI / 32
      fillRect(g, Math.round(cx + Math.cos(ang) * r), Math.round(cy + Math.sin(ang) * r), 1, 1, colRing)
    }
    for (k = -r; k <= r; k++) {
      if (k === 0) continue
      w = (k >= -r * 0.28 && k <= r * 0.28) ? colLine : colDim
      fillRect(g, Math.round(cx + k), Math.round(cy), 1, 1, w)
      fillRect(g, Math.round(cx), Math.round(cy + k), 1, 1, w)
    }
    for (p = 0; p < r * 0.82; p++) {
      w = Math.max(0, Math.round((1 - p / (r * 0.82)) * 3))
      fillRect(g, Math.round(cx) - w, Math.round(cy - p), w * 2 + 1, 1, colLine)
      fillRect(g, Math.round(cx) - w, Math.round(cy + p), w * 2 + 1, 1, p <= r * 0.55 ? colDim : colRing)
      fillRect(g, Math.round(cx - p), Math.round(cy) - w, 1, w * 2 + 1, colDim)
      fillRect(g, Math.round(cx + p), Math.round(cy) - w, 1, w * 2 + 1, colDim)
    }
    fillRect(g, Math.round(cx) - 1, Math.round(cy) - 1, 3, 3, (0xCCFFE9A8 | 0))
    if (font) {
      var tw = strW(font, 'N')
      drawStr(g, font, 'N', Math.round(cx - tw / 2), Math.round(cy - r - 11), (0xCCFFE9A8 | 0), false)
    }
  }
  function drawSeaBackground(g, font) {
    var i, k, gx, gy
    // 1) 위는 맑고 아래로 갈수록 깊어지는 바다 그라데이션
    var steps = 24
    for (i = 0; i < steps; i++) {
      var t = i / (steps - 1)
      var col = mixColor((0xFF1A2C42 | 0), (0xFF080D15 | 0), t)
      fillRect(g, VX, VY + Math.floor(VH * i / steps), VW, Math.ceil(VH / steps) + 1, col)
    }
    // 2) 잔잔한 물결 하이라이트
    for (k = 0; k < 34; k++) {
      var yy = VY + 5 + ((k * 47 + 13) % (VH - 8))
      var xx = VX + ((k * 83 + 29) % (VW - 36))
      var ww = 9 + ((k * 17) % 16)
      fillRect(g, xx, yy, ww, 1, (0x1FCFF0FF | 0))
      fillRect(g, xx + ww + 4, yy + 2, Math.max(3, Math.floor(ww / 2)), 1, (0x14CFF0FF | 0))
    }
    // 3) 미세 해도 격자 (점선)
    for (gx = 1; gx < 8; gx++) {
      var xline = VX + Math.round(VW * gx / 8)
      for (var yv = VY + 2; yv < VY + VH - 2; yv += 9) fillRect(g, xline, yv, 1, 3, (0x14FFFFFF | 0))
    }
    for (gy = 1; gy < 4; gy++) {
      var yline = VY + Math.round(VH * gy / 4)
      for (var xv = VX + 4; xv < VX + VW - 4; xv += 11) fillRect(g, xv, yline, 4, 1, (0x14FFFFFF | 0))
    }
    // 4) 섬 둘레 등심선 (해도 풍의 점선 타원 — 지도 텍스처가 그 위를 덮는다)
    var ms = worldMaps()
    for (var mi = 0; mi < ms.length; mi++) {
      var m = ms[mi]
      var c = islandCenterOf(m.id)
      var baseR = Number(m.landR) || 600
      for (var ri = 0; ri < 2; ri++) {
        var rad = baseR * (ri === 0 ? 1.06 : 1.18)
        var n = Math.max(24, Math.min(72, Math.round(rad / 24)))
        for (var q = 0; q < n; q += 2) {
          var ang = q * Math.PI * 2 / n
          var sp = worldToScreen(c.x + Math.cos(ang) * rad, c.z + Math.sin(ang) * rad * 0.92)
          if (sp.x < VX || sp.x > VX + VW - 1 || sp.y < VY || sp.y > VY + VH - 1) continue
          fillRect(g, Math.round(sp.x), Math.round(sp.y), 1, 1, ri === 0 ? (0x30CFF2FF | 0) : (0x1CCFF2FF | 0))
        }
      }
    }
    // 5) 작은 나침반 — 화면 왼쪽 위 바다에 은은하게 (육지 텍스처가 위를 덮는다)
    drawCompassRose(g, font, VX + 34, VY + 58, 17)
  }
  function drawMapTexture(g, font) {
    drawSeaBackground(g, font)
    var maps = worldMaps()
    var s = viewScale()
    var ok = true
    for (var mi = 0; mi < maps.length; mi++) {
      var m = maps[mi]
      // 뷰포트 밖이면 건너뜀
      if (m.wx1 < st.camX - (VW / 2) / s || m.wx0 > st.camX + (VW / 2) / s ||
          m.wz1 < st.camY - (VH / 2) / s || m.wz0 > st.camY + (VH / 2) / s) continue
      if (!m.hasInset) { if (!blitWorldRect(g, m, m.wx0, m.wz0, m.wx1, m.wz1)) ok = false; continue }
      // 1섬 텍스처: 왼쪽 아래 미니 인셋 상자(INSET_BOX)는 비우고 4조각으로 나눠 그린다
      var bx = m.wx0 + INSET_BOX.x0 / m.pxPerBlock, bz = m.wz0 + INSET_BOX.y0 / m.pxPerBlock
      var ex = m.wx0 + INSET_BOX.x1 / m.pxPerBlock, ez = m.wz0 + INSET_BOX.y1 / m.pxPerBlock
      if (!blitWorldRect(g, m, m.wx0, m.wz0, m.wx1, bz)) ok = false                      // 위
      if (!blitWorldRect(g, m, m.wx0, ez, m.wx1, m.wz1)) ok = false                      // 아래
      if (!blitWorldRect(g, m, m.wx0, bz, bx, ez)) ok = false                           // 왼쪽
      if (!blitWorldRect(g, m, ex, bz, m.wx1, ez)) ok = false                           // 오른쪽
      // v15: 1섬 PNG 바다가 알파 투명이라 비운 자리를 따로 메우지 않는다 — 아래 바다 배경이 그대로 비친다.
    }
    // 외해 안전구역 마을 — 1섬 텍스처 인셋 픽셀(투명 배경 + 깨끗한 섬 실루엣)을 실제 자리(-1000,540)로 옮겨 그린다 (인셋 1px = 1블록)
    var SI = W.STARTER ? W.STARTER.safeIsland : null
    if (SI && SI.inset) {
      var sc = Number(SI.inset.scale) || 1
      // v15: 깨끗한 인셋 실루엣(반경 ≈50px)만 담고 본섬 남서 해안 픽셀(x≥145)은 넣지 않는 크롭
      var rad = (Number(SI.inset.radius) || 62) - 2
      var mcx = Number(SI.x), mcz = Number(SI.z)
      var s2 = viewScale()
      var mx0 = mcx - rad / sc, mx1 = mcx + rad / sc, mz0 = mcz - rad / sc, mz1 = mcz + rad / sc
      if (!(mx1 < st.camX - (VW / 2) / s2 || mx0 > st.camX + (VW / 2) / s2 || mz1 < st.camY - (VH / 2) / s2 || mz0 > st.camY + (VH / 2) / s2)) {
        var dx2 = VX + VW / 2 + (mx0 - st.camX) * s2, dy2 = VY + VH / 2 + (mz0 - st.camY) * s2
        txBlit(g, 'map', Math.round(dx2), Math.round(dy2), Math.round((mx1 - mx0) * s2), Math.round((mz1 - mz0) * s2),
          Math.round(SI.inset.cx - rad), Math.round(SI.inset.cy - rad), Math.round(rad * 2), Math.round(rad * 2))
      }
    }
    if (!ok) drawMapFallback(g)
  }
  // 폴백 — 텍스처가 없을 때: 섬마다 제 자리에 원형 실루엣
  function drawMapFallback(g) {
    var ms = worldMaps(), s = viewScale()
    for (var i = 0; i < ms.length; i++) {
      var c = islandCenterOf(ms[i].id)
      var sp = worldToScreen(c.x, c.z)
      var rad = (ms[i].id === 'starter' ? 580 : 700) * s
      if (sp.x + rad < VX || sp.x - rad > VX + VW || sp.y + rad < VY || sp.y - rad > VY + VH) continue
      for (var k = 0; k < 8; k++) {
        var t = k / 8
        fillRect(g, sp.x - rad + rad * 0.12, sp.y - rad + rad * 2 * t, rad * 2 * 0.88, rad * 2 / 8 + 1, mixColor(C.sageHi, C.sageDk, t))
      }
    }
  }
  // ── v15 뱃길(섬 사이 연결) — 자연스러운 cubic 베지어 곡선 점선 ────────
  //   v16(2026-12-31) — 좌표를 POI 표(W.poiById)에서 직접 읽는다(하드코딩 금지 · 1:1 동기화 · 옛 v3 좌표 2099,-481 · 1527,1917 제거):
  //   1섬 고대 폐허 부두(544,148) ↔ 2섬 모래 관문(2116,-678) · 2섬 잿불 대장간 폐허 부두(3569,-189) ↔ 3섬 산호 부두(1506,1862) · 마을 출발 포탈(-972,540) ↔ 1섬 시작 지점(-497,269).
  //   b1/b2 = 진행 방향의 왼쪽/오른쪽(수직) 법선으로 휘어지는 비율(음수 = 진행 왼쪽, 양수 = 오른쪽).
  function poiWorldXZ(pid, fx, fz) {
    var p = null
    try { p = (W && typeof W.poiById === 'function') ? W.poiById(pid) : null } catch (eP) { p = null }
    if (p && isFinite(Number(p.x)) && isFinite(Number(p.z))) return [Number(p.x), Number(p.z)]
    return [fx, fz]
  }
  function safeDepartPortalXZ() {
    try {
      var S = W.STARTER
      if (S && S.village && S.safeIsland && S.safeIsland.portal) return [S.village.x + S.safeIsland.portal.dx, S.village.z + S.safeIsland.portal.dz]
    } catch (eS) {}
    return [-972, 540]
  }
  var FERRY_ROUTES = [
    { a: poiWorldXZ('starter:eastdock', 544, 148), b: poiWorldXZ('island2:sandgate', 2116, -678), label: '뱃길 ①', b1: -0.20, b2: -0.10 },
    { a: poiWorldXZ('island2:ashdock', 3569, -189), b: poiWorldXZ('island3:coralharbor', 1506, 1862), label: '뱃길 ②', b1: 0.16, b2: 0.14 },
    { a: safeDepartPortalXZ(), b: poiWorldXZ('starter:portal', -497, 269), label: '출발 포탈', b1: -0.18, b2: -0.06 }
  ]
  // t(0..1) 위치의 cubic 베지어 좌표 — pa·pb = 화면 좌표, cPt 는 이번에 계산한 조정점
  function ferryCubic(r, pa, pb, t) {
    var dx = pb.x - pa.x, dy = pb.y - pa.y
    var L = Math.sqrt(dx * dx + dy * dy)
    var nx = L > 0 ? -dy / L : 0, ny = L > 0 ? dx / L : 0
    var b1 = Number(r.b1) || 0, b2 = Number(r.b2) || 0
    var c1x = pa.x + dx * 0.34 + nx * (L * b1), c1y = pa.y + dy * 0.34 + ny * (L * b1)
    var c2x = pa.x + dx * 0.68 + nx * (L * b2), c2y = pa.y + dy * 0.68 + ny * (L * b2)
    var u = 1 - t
    var ax = u * u * u, bx = 3 * u * u * t, cx = 3 * u * t * t, dx2 = t * t * t
    return { x: ax * pa.x + bx * c1x + cx * c2x + dx2 * pb.x, y: ax * pa.y + bx * c1y + cx * c2y + dx2 * pb.y }
  }
  function drawFerryRoutes(g, font) {
    var showLbl = (zoomNow() <= 0.85)
    for (var i = 0; i < FERRY_ROUTES.length; i++) {
      var r = FERRY_ROUTES[i]
      var pa = worldToScreen(r.a[0], r.a[1]), pb = worldToScreen(r.b[0], r.b[1])
      // 뷰포트 밖이면 건너뜀 (곡선 여유 포함)
      var mnx = Math.min(pa.x, pb.x), mxx = Math.max(pa.x, pb.x), mny = Math.min(pa.y, pb.y), mxy = Math.max(pa.y, pb.y)
      if (mxx < VX - 80 || mnx > VX + VW + 80 || mxy < VY - 80 || mny > VY + VH + 80) continue
      var dx = pb.x - pa.x, dy = pb.y - pa.y
      var L = Math.sqrt(dx * dx + dy * dy)
      if (L < 8) continue
      var steps = Math.max(24, Math.min(110, Math.floor(L / 8)))
      var dots = []
      for (var k = 1; k < steps; k++) {
        if (k % 2 === 0) continue
        var q = ferryCubic(r, pa, pb, k / steps)
        if (q.x < VX + 1 || q.x > VX + VW - 1 || q.y < VY + 1 || q.y > VY + VH - 1) continue
        fillRect(g, Math.round(q.x) - 1, Math.round(q.y) - 1, 3, 3, (0xCC0C1622 | 0))
        fillRect(g, Math.round(q.x), Math.round(q.y), 2, 1, (0xFFBFE9FF | 0))
        fillRect(g, Math.round(q.x), Math.round(q.y) + 1, 1, 1, (0xFFBFE9FF | 0))
        dots.push(q)
      }
      if (showLbl && font && dots.length) {
        var mid = ferryCubic(r, pa, pb, 0.5)
        var lx = mid.x, ly = mid.y - 12
        if (lx > VX + 14 && lx < VX + VW - 14 && ly > VY + 4 && ly < VY + VH - 12) {
          var tw = strW(font, r.label)
          drawLabelOutlined(g, font, r.label, Math.round(lx - tw / 2), Math.round(ly), (0xFFCDEBFF | 0))
        }
      }
    }
  }
  function markerKeyOf(poi) {
    if (poi.type === 'village') return 'mk_village'
    if (poi.type === 'portal') return 'mk_portal'
    if (poi.type === 'boss') return 'mk_boss'
    if (poi.type === 'dock') return 'mk_dock'
    return 'mk_hunt'
  }
  function fallbackMarker(g, poi, sx, sy) {
    var col = C.sageHi
    if (poi.type === 'portal') col = (0xFFB98BE0 | 0)
    else if (poi.type === 'village') col = C.gold
    else if (poi.type === 'boss') col = C.redHi
    else if (poi.type === 'dock') col = (0xFF9AD9F2 | 0)
    fillRect(g, sx - 4, sy - 4, 8, 8, C.ink)
    fillRect(g, sx - 3, sy - 3, 6, 6, col)
  }
  // ── v14 사냥터 마커 LOD ─────────────────────────────────────────
  //   · 아주 멀리(통합 뷰, zoom <= 0.52) : 사냥터 0개 — 마을 · 관문 · 부두 · 보스만
  //   · 중간(0.52 < zoom <= 1.15)       : 구역마다 대표 사냥터 1~2곳만 작은 아이콘(11px)
  //   · 가까이(zoom > 1.15)             : 화면 안에 들어온 사냥터를 보통 아이콘으로
  var OVERVIEW_ZOOM = 0.52
  var CLOSE_ZOOM = 1.15
  var REP_HUNTS = null
  function repHunts() {
    if (REP_HUNTS) return REP_HUNTS
    var m = {}
    var byZone = {}
    var i
    for (i = 0; i < W.POIS.length; i++) {
      var p = W.POIS[i]
      if (p.type !== 'hunt') continue
      var k = p.island + ':' + p.zone
      if (!byZone[k]) byZone[k] = []
      byZone[k].push(p)
    }
    for (var zk in byZone) {
      var arr = byZone[zk]
      if (arr.length <= 2) { for (i = 0; i < arr.length; i++) m[arr[i].id] = true; continue }
      // 첫 사냥터 + 그에서 가장 먼 사냥터 = 구역 대표 2곳
      var a = arr[0], bi = 1, bd = -1
      for (i = 1; i < arr.length; i++) {
        var ddx = arr[i].x - a.x, ddz = arr[i].z - a.z, dd = ddx * ddx + ddz * ddz
        if (dd > bd) { bd = dd; bi = i }
      }
      m[a.id] = true
      m[arr[bi].id] = true
    }
    REP_HUNTS = m
    return m
  }
  function huntMode() {
    var z = zoomNow()
    if (z <= OVERVIEW_ZOOM) return 0
    if (z <= CLOSE_ZOOM) return 1
    return 2
  }
  function drawMarkers(g, font, mx, my) {
    markers = []
    var i, j
    var np = navPoiObj()
    var order = []
    var hm = huntMode()
    var reps = repHunts()
    for (i = 0; i < W.POIS.length; i++) {
      var p0 = W.POIS[i]
      if (p0.type === 'hunt') {
        if (hm === 0) continue
        if (hm === 1 && !reps[p0.id]) continue
      }
      order.push(p0)
    }
    // 그리기 순서: 사냥터 → 부두 → 보스 → 포탈 → 마을(맨 위). 랜드마크를 먼저 놓고, 사냥터 아이콘이 그 아이콘과 겹치면 접는다.
    var rank = function (p) {
      if (p.type === 'village') return 50
      if (p.type === 'portal') return 40
      if (p.type === 'boss') return 30
      if (p.type === 'dock') return 25
      return 10
    }
    order.sort(function (a, b) { return rank(b) - rank(a) })
    var landmarkIcons = []
    for (i = 0; i < order.length; i++) {
      var poi = order[i]
      var sp = worldToScreen(poi.x, poi.z)
      var sx = Math.round(sp.x), sy = Math.round(sp.y)
      if (sx < VX - 14 || sx > VX + VW + 14 || sy < VY - 14 || sy > VY + VH + 14) continue
      var small = (poi.type === 'hunt' && hm === 1)
      var msz = small ? 11 : (poi.type === 'village' ? 18 : 16)
      var r = small ? 7 : 9
      // 겹침 방지 — 사냥터 아이콘이 마을·포탈·보스·부두 아이콘과 겹치는 자리(예: 보스 입구 앞 마당 H12)는 확대 전까지 접는다
      if (poi.type === 'hunt') {
        var hitLand = false
        for (j = 0; j < landmarkIcons.length; j++) {
          var ldx = sx - landmarkIcons[j].x, ldy = sy - landmarkIcons[j].y
          var lrr = r + landmarkIcons[j].r - 1
          if (ldx * ldx + ldy * ldy < lrr * lrr) { hitLand = true; break }
        }
        if (hitLand) continue
      }
      // 호버 판정은 프레임 시작에서 hoverPoiAt(mx,my) 로 미리 끝낸다(라벨 호버·구역 호버와 순서를 맞추기 위해)
      var hov = (st.hoverPoi === poi.id)
      // 해금 마을 후광
      if (poi.type === 'village') {
        fillRect(g, sx - 10, sy - 10, 20, 20, (0x33FFE58A | 0))
        fillRect(g, sx - 8, sy - 8, 16, 16, (0x44FFE58A | 0))
      }
      if (!txMarker(g, markerKeyOf(poi), sx, sy, msz)) fallbackMarker(g, poi, sx, sy)
      // 길 안내 깃발
      if (np && np.id === poi.id) {
        if (!txBlit(g, 'mk_flag', sx - 8, sy - 26, 14, 14, 0, 0, 16, 16)) fillRect(g, sx - 2, sy - 24, 4, 10, C.gold)
      }
      // 선택·호버 — 모서리 브래킷
      if (poi.id === st.selPoi || hov) {
        var c0 = (poi.id === st.selPoi) ? C.goldHi : C.offwhite
        var hx = sx - 11, hy = sy - 11, hs = 22
        fillRect(g, hx, hy, 5, 2, c0); fillRect(g, hx, hy, 2, 5, c0)
        fillRect(g, hx + hs - 5, hy, 5, 2, c0); fillRect(g, hx + hs - 2, hy, 2, 5, c0)
        fillRect(g, hx, hy + hs - 2, 5, 2, c0); fillRect(g, hx, hy + hs - 5, 2, 5, c0)
        fillRect(g, hx + hs - 5, hy + hs - 2, 5, 2, c0); fillRect(g, hx + hs - 2, hy + hs - 5, 2, 5, c0)
      }
      markers.push({ poi: poi, x: sx, y: sy, r: r })
      if (poi.type !== 'hunt') landmarkIcons.push({ x: sx, y: sy, r: r })
    }
  }
  // 구역 이름 라벨 자리 — ZONE_RINGS 의 가장 큰 고리 중심(평균 꼭짓점)을 캐시
  var ZONE_LABEL_POS = null
  function zoneLabelPos(zid) {
    if (!ZONE_LABEL_POS) ZONE_LABEL_POS = {}
    if (ZONE_LABEL_POS[zid] !== undefined) return ZONE_LABEL_POS[zid]
    var rings = ZONE_RINGS[zid]
    var out = null
    if (rings && rings.length) {
      var best = null, bl = -1
      for (var r = 0; r < rings.length; r++) {
        if (rings[r].length > bl) { bl = rings[r].length; best = rings[r] }
      }
      if (best && best.length) {
        var sx = 0, sz = 0
        for (var i = 0; i < best.length; i++) { sx += best[i][0]; sz += best[i][1] }
        out = { x: sx / best.length, z: sz / best.length }
      }
    }
    ZONE_LABEL_POS[zid] = out
    return out
  }
  function drawLabels(g, font) {
    // 겹치지 않게 — 우선순위(마을 · 선택 · 호버 · 포탈 → 나머지) 순서로 자리를 잡는다
    var np = navPoiObj()
    var hm = huntMode()
    var znow = zoomNow()
    var cand = []
    var i, j
    var placed = []
    var labelRects = []
    // ── v14 동적 라벨: 축소하면 텍스처 글자가 작아 읽히지 않으므로 섬 이름 · 구역 이름을 직접 그린다 ──
    if (znow <= 1.05) {
      var ms = worldMaps()
      for (i = 0; i < ms.length; i++) {
        var c0 = islandCenterOf(ms[i].id)
        var inm = (ms[i].id === 'island3') ? '침몰한 산호 도시' : ((ms[i].id === 'island2') ? '잿빛 왕관' : '시작의 섬')
        var sp0 = worldToScreen(c0.x, c0.z)
        if (sp0.x < VX - 50 || sp0.x > VX + VW + 50 || sp0.y < VY - 20 || sp0.y > VY + VH + 20) continue
        var tw0 = strW(font, inm)
        var lx0 = Math.round(sp0.x - tw0 / 2), ly0 = Math.round(sp0.y - (znow <= 0.52 ? 4 : 12))
        if (lx0 < VX + 2 || lx0 + tw0 > VX + VW - 2 || ly0 < VY + 2 || ly0 + 9 > VY + VH - 2) ly0 = Math.round(sp0.y + 6)
        placed.push({ x: lx0 - 2, y: ly0 - 2, w: tw0 + 4, h: 13 })
        drawLabelOutlined(g, font, inm, lx0, ly0, (0xFFFFE9A0 | 0))
      }
    }
    if (znow <= 0.85) {
      for (var zid = 1; zid < W.ZONES.length; zid++) {
        var zp = zoneLabelPos(zid)
        if (!zp) continue
        var spz = worldToScreen(zp.x, zp.z)
        if (spz.x < VX + 8 || spz.x > VX + VW - 8 || spz.y < VY + 10 || spz.y > VY + VH - 6) continue
        var znm = W.zoneById(zid).short || W.zoneById(zid).name
        var twz = strW(font, znm)
        var lxz = Math.round(spz.x - twz / 2), lyz = Math.round(spz.y - 4)
        if (lxz < VX + 2 || lxz + twz > VX + VW - 2 || lyz < VY + 2 || lyz + 9 > VY + VH - 2) continue
        // 섬 이름·다른 구역 이름과 겹치면 건너뛴다 (통합 뷰에서 글자가 뭉치지 않게)
        var zOver = false
        for (var qz = 0; qz < placed.length; qz++) {
          var pz0 = placed[qz]
          if (lxz < pz0.x + pz0.w + 3 && lxz + twz + 3 > pz0.x && lyz < pz0.y + pz0.h + 2 && lyz + 9 + 2 > pz0.y) { zOver = true; break }
        }
        if (zOver) continue
        placed.push({ x: lxz - 2, y: lyz - 2, w: twz + 4, h: 13 })
        drawLabelOutlined(g, font, znm, lxz, lyz, (0xFFDCE6F2 | 0))
      }
    }
    for (i = 0; i < markers.length; i++) {
      var m = markers[i]
      var pr = 20
      if (m.poi.type === 'village') pr = 100
      else if (m.poi.id === st.selPoi) pr = 90
      else if (m.poi.id === st.hoverPoi) pr = 80
      else if (m.poi.type === 'portal') pr = 60
      else if (m.poi.type === 'boss') pr = 50
      else if (m.poi.type === 'dock') pr = 55
      else pr = 40 - (m.poi.zone || 0)
      if (np && np.id === m.poi.id) pr += 30
      cand.push({ m: m, pr: pr })
    }
    cand.sort(function (a, b) { return b.pr - a.pr })
    for (i = 0; i < cand.length; i++) {
      var mm = cand[i].m
      var poi = mm.poi
      var text = poi.name
      var tw = strW(font, text)
      var th2 = 9
      // 선택 팝업이 열려 있으면 선택된 마커 라벨은 팝업이 대신한다
      if (st.selPoi && poi.id === st.selPoi) continue
      var isFocus = (poi.id === st.hoverPoi || (np && np.id === poi.id))
      if (poi.type === 'hunt') {
        // 사냥터 라벨: 통합 뷰(hm 0)에선 0개 · 중간(hm 1)에선 호버/길안내만 · 가까이(hm 2)에선 아주 확대(zoom >= 1.9)부터
        if (!isFocus) {
          if (hm < 2) continue
          if (znow < 1.9) continue
        }
      } else if (hm === 0 && poi.type === 'boss' && !isFocus) continue
      var tries = [
        { x: mm.x - tw / 2, y: mm.y + 12 },
        { x: mm.x - tw / 2, y: mm.y - 21 },
        { x: mm.x + 12, y: mm.y - 4 },
        { x: mm.x - tw - 12, y: mm.y - 4 },
        { x: mm.x - tw / 2, y: mm.y + 22 },
        { x: mm.x - tw / 2, y: mm.y - 31 },
        { x: mm.x + 15, y: mm.y + 9 },
        { x: mm.x - tw - 15, y: mm.y + 9 },
        { x: mm.x + 15, y: mm.y - 14 },
        { x: mm.x - tw - 15, y: mm.y - 14 },
        { x: mm.x - tw / 2, y: mm.y + 32 },
        { x: mm.x - tw / 2, y: mm.y - 41 }
      ]
      var put = null
      for (j = 0; j < tries.length; j++) {
        var rx = Math.round(tries[j].x), ry = Math.round(tries[j].y)
        if (rx < VX + 2 || rx + tw > VX + VW - 2 || ry < VY + 2 || ry + th2 > VY + VH - 2) continue
        // 구역 카드(왼쪽 위) 와 겹치지 않게
        if (rx < ZX + ZW && rx + tw > ZX && ry < ZY + ZH && ry + th2 > ZY) continue
        var over = false
        for (var q = 0; q < placed.length; q++) {
          var p2 = placed[q]
          if (rx < p2.x + p2.w + 2 && rx + tw + 2 > p2.x && ry < p2.y + p2.h + 1 && ry + th2 + 1 > p2.y) { over = true; break }
        }
        if (over) continue
        // 다른 마커 아이콘과 겹치지 않게
        for (var k = 0; k < markers.length; k++) {
          var o2 = markers[k]
          if (o2 === mm) continue
          if (rx < o2.x + 5 && rx + tw > o2.x - 5 && ry < o2.y + 5 && ry + th2 > o2.y - 5) { over = true; break }
        }
        if (over) continue
        put = { x: rx, y: ry }
        break
      }
      if (!put) continue
      placed.push({ x: put.x, y: put.y, w: tw, h: th2 })
      labelRects.push({ poi: poi.id, x: put.x, y: put.y, w: tw, h: th2 })
      var col = C.label
      if (poi.type === 'village') col = (0xFFFFE58A | 0)
      else if (poi.type === 'portal') col = (0xFFE2C8FF | 0)
      else if (poi.type === 'boss') col = (0xFFFF8C7A | 0)
      else if (poi.type === 'dock') col = (0xFFB9E6FF | 0)
      drawLabelOutlined(g, font, text, put.x, put.y, col)
    }
    st.labelRects = labelRects
  }

  // ══════════════════════════════════════════════════════════════
  // 8b. 구역 호버 — 경계 폴리곤 하이라이트 · 구역 판정
  // ══════════════════════════════════════════════════════════════
  function markerScreenAt(poi) {
    var sp = worldToScreen(poi.x, poi.z)
    return { x: Math.round(sp.x), y: Math.round(sp.y) }
  }
  // 이번 프레임에 호버한 장소 — ① 마커 아이콘 반경 10px ② 지난 프레임에 그려 둔 이름 라벨 사각형
  function hoverPoiAt(mx, my) {
    if (!hit(mx, my, VX, VY, VW, VH)) return ''
    var i
    // v14: 지난 프레임에 실제로 그린 마커(사냥터 LOD 반영)만 호버 대상 — 보이지 않는 사냥터는 잡히지 않는다
    var best = '', bestD = 12 * 12
    for (i = 0; i < markers.length; i++) {
      var mk = markers[i]
      var d2 = (mx - mk.x) * (mx - mk.x) + (my - mk.y) * (my - mk.y)
      var lim = (mk.r + 3) * (mk.r + 3)
      if (d2 <= lim && d2 <= bestD) { bestD = d2; best = mk.poi.id }
    }
    if (best) return best
    var lr = st.labelRects
    for (i = 0; i < lr.length; i++) {
      var r = lr[i]
      if (hit(mx, my, r.x - 2, r.y - 2, r.w + 4, r.h + 4)) return r.poi
    }
    return ''
  }
  // 화면 설계 좌표의 커서 아래가 실제로 어느 구역인지 — RRPG_World_Shared 의 starterZoneOf / inSafeIsland 그대로 판정
  function zoneAtScreen(vx, vy) {
    if (!hit(vx, vy, VX, VY, VW, VH)) return -1
    var w = screenToWorld(vx, vy)
    if (W.inSafeIsland(w.x, w.z, 0)) return 0
    if (W.starterLandAt(w.x, w.z)) return W.starterZoneOf(w.x, w.z)
    var i2 = (typeof W.getIsland2 === 'function') ? W.getIsland2() : null
    if (i2 && i2.landAtWorld(w.x, w.z)) return i2.zoneAtWorld(w.x, w.z)
    var i3 = (typeof W.getIsland3 === 'function') ? W.getIsland3() : null
    if (i3 && i3.landAtWorld(w.x, w.z)) return i3.zoneAtWorld(w.x, w.z)
    return -1
  }
  // 호버 구역 결정 — 상단 구역 칩 → 구역 카드/팝업/배율 칩은 제외 → 마커·라벨이 가리키는 구역 → 커서 아래 구역
  function hoverZoneAt(mx, my) {
    if (!hit(mx, my, VX, VY, VW, VH)) return -1
    var i
    var cr = st.chipRects
    for (i = 0; i < cr.length; i++) {
      if (hit(mx, my, cr[i].x, cr[i].y, cr[i].w, cr[i].h)) return cr[i].id
    }
    if (hit(mx, my, ZX, ZY, ZW, ZH)) return -1
    if (st.hoverPoi) {
      var poi = W.poiById(st.hoverPoi)
      if (poi) {
        if (poi.type === 'village') return 0
        return poi.zone
      }
    }
    if (st.selPoi) {
      var pr = popupRect()
      if (hit(mx, my, pr.x, pr.y, pr.w, pr.h)) return -1
    }
    return zoneAtScreen(mx, my)
  }
  // 구역 경계 폴리곤을 화면 좌표로 — 월드 좌표 그대로(통합 월드 지도에서는 섬 구분 없이 제 자리에 그린다)
  function zoneScreenRings(zid) {
    var rings = ZONE_RINGS[zid]
    if (!rings || !rings.length) return []
    var out = []
    var r, i
    for (r = 0; r < rings.length; r++) {
      var ring = rings[r]
      var sp = []
      for (i = 0; i < ring.length; i++) {
        var q = worldToScreen(ring[i][0], ring[i][1])
        sp.push({ x: q.x, y: q.y })
      }
      out.push(sp)
    }
    return out
  }
  // 반투명 폴리곤 채움 — 스캔라인(2px 줄) 으로 가로 구간을 채운다
  function fillPolyScreen(g, pts, col) {
    var n = pts.length
    if (n < 3) return
    var i, k
    var minY = 1e9, maxY = -1e9
    for (i = 0; i < n; i++) {
      if (pts[i].y < minY) minY = pts[i].y
      if (pts[i].y > maxY) maxY = pts[i].y
    }
    var y0 = Math.max(VY, Math.floor(minY))
    var y1 = Math.min(VY + VH - 2, Math.floor(maxY))
    if (y1 < y0) return
    var xs = []
    for (var y = y0; y <= y1; y += 2) {
      var yc = y + 1
      xs.length = 0
      for (i = 0; i < n; i++) {
        var a = pts[i], b = pts[(i + 1) % n]
        if ((a.y <= yc && b.y > yc) || (b.y <= yc && a.y > yc)) {
          xs.push(a.x + (yc - a.y) * (b.x - a.x) / (b.y - a.y))
        }
      }
      if (xs.length < 2) continue
      xs.sort(function (p, q) { return p - q })
      for (k = 0; k + 1 < xs.length; k += 2) {
        var xa = Math.max(VX, Math.floor(xs[k]))
        var xb = Math.min(VX + VW, Math.ceil(xs[k + 1]))
        if (xb > xa) fillRect(g, xa, y, xb - xa, 2, col)
      }
    }
  }
  // 굵은 폴리곤 외곽선 — 변을 step px 간격으로 찍어 width×width 사각형으로 잇는다(반올림한 중심을 공유해 층끼리 대칭)
  function strokePolyScreen(g, pts, col, width, step) {
    var n = pts.length
    if (n < 2) return
    var w = Math.max(1, Math.round(width))
    var half = Math.floor(w / 2)
    for (var i = 0; i < n; i++) {
      var a = pts[i], b = pts[(i + 1) % n]
      var dx = b.x - a.x, dy = b.y - a.y
      var len = Math.sqrt(dx * dx + dy * dy)
      if (len < 0.001) continue
      if ((a.x < VX - 6 && b.x < VX - 6) || (a.x > VX + VW + 6 && b.x > VX + VW + 6) ||
          (a.y < VY - 6 && b.y < VY - 6) || (a.y > VY + VH + 6 && b.y > VY + VH + 6)) continue
      var cnt = Math.max(1, Math.ceil(len / step))
      for (var k = 0; k < cnt; k++) {
        var t = cnt <= 1 ? 0.5 : (k / (cnt - 1))
        var x = a.x + dx * t, y = a.y + dy * t
        if (x < VX - 4 || x > VX + VW + 4 || y < VY - 4 || y > VY + VH + 4) continue
        fillRect(g, Math.round(x) - half, Math.round(y) - half, w, w, col)
      }
    }
  }
  // 호버한 구역만 — 약한 반투명 채움(구역 색을 밝힌 은은한 빛) + 은빛 글로우 + 어두운 대비선 + 밝은 은백 코어
  function drawZoneHighlight(g, zid, now) {
    var rings = zoneScreenRings(zid)
    if (!rings.length) return
    var zinfo = W.zoneById(zid)
    var pulse = 0.5 + 0.5 * Math.sin(now * 0.006)
    var fillCol = (0x3AFFFFFF | 0)
    if (zinfo && zinfo.color) {
      var lite = mixColor(zinfo.color, (0xFFFFFFFF | 0), 0.52)
      fillCol = (((0x3A) << 24) | (lite & 0x00FFFFFF)) | 0
    }
    var glowA = Math.round(66 + pulse * 48)
    var glowCol = (((glowA << 24) | 0x00D6E4FF)) | 0
    var shadowCol = (0xB80C141E | 0)
    var coreCol = (0xFFF6F9FF | 0)
    var coreHi = (0xFFFFFFFF | 0)
    var r
    for (r = 0; r < rings.length; r++) fillPolyScreen(g, rings[r], fillCol)
    for (r = 0; r < rings.length; r++) strokePolyScreen(g, rings[r], glowCol, 6, 1.5)
    for (r = 0; r < rings.length; r++) strokePolyScreen(g, rings[r], shadowCol, 4, 1.0)
    for (r = 0; r < rings.length; r++) strokePolyScreen(g, rings[r], coreCol, 2, 1.0)
    for (r = 0; r < rings.length; r++) strokePolyScreen(g, rings[r], coreHi, 1, 1.0)
  }
  function drawNavRoute(g) {
    if (!st.nav.on || st.dim !== W.DIM) return
    var np = navPoiObj()
    if (!np) return
    var t = worldToScreen(np.x, np.z)
    var p = worldToScreen(st.px, st.pz)
    var dx = t.x - p.x, dy = t.y - p.y
    var dist = Math.sqrt(dx * dx + dy * dy)
    if (dist < 6) return
    var steps = Math.min(90, Math.max(2, Math.floor(dist / 5)))
    for (var i = 1; i < steps; i += 2) {
      var f = i / steps
      var x = Math.round(p.x + dx * f), y = Math.round(p.y + dy * f)
      if (x < VX + 1 || x > VX + VW - 1 || y < VY + 1 || y > VY + VH - 1) continue
      fillRect(g, x, y, 2, 2, C.outline)
      fillRect(g, x, y, 1, 1, C.goldHi)
    }
  }
  function drawPlayerPin(g, font) {
    if (st.dim !== W.DIM) return
    var sp = worldToScreen(st.px, st.pz)
    var sx = Math.round(sp.x), sy = Math.round(sp.y)
    if (sx < VX - 10 || sx > VX + VW + 10 || sy < VY - 10 || sy > VY + VH + 10) return
    if (!txBlit(g, 'mk_player', sx - 8, sy - 15, 16, 16, 0, 0, 16, 16)) {
      fillRect(g, sx - 3, sy - 8, 6, 6, C.ink)
      fillRect(g, sx - 2, sy - 7, 4, 4, (0xFF5FD0FF | 0))
    }
  }
  // 구역 안내 띠 자리 — 왼쪽: 구역 칩 1~12 · 오른쪽: − % ＋ 배율 칩(띠 오른쪽 여백 8 안), 아래 줄: 현재 구역 설명
  //   띠 높이 31: 윗줄(칩 상자 14 + 위 여백 3) · 간격 3 · 아랫줄(글자 8) · 아래 여백 3 — 칩과 안내 문구가 붙지 않는다
  var ZC = { padL: 8, padR: 8, row1Y: 4, chipH: 12, zoomW: 84, zoomH: 14, zoomY: 3, gapChip: 7, line2Y: 20 }
  function zoneCardLayout(font) {
    var chipRects = [], total = 0, i
    var x0 = ZX + ZC.padL + Math.round(strW(font, '구역')) + ZC.gapChip
    var x = x0
    for (i = 1; i < W.ZONES.length; i++) {
      var z = W.ZONES[i]
      var tw = strW(font, String(z.id))
      var cw = tw + 14
      chipRects.push({ id: z.id, x: x - 2, y: ZY + ZC.row1Y - 1, w: cw, h: ZC.chipH + 2, tx: x, tw: tw, cw: cw })
      x += cw + 3
    }
    var chipsRight = x - 3
    var zbx = ZX + ZW - ZC.padR - ZC.zoomW
    return { x0: x0, chipRects: chipRects, chipsRight: chipsRight, zbx: zbx, zby: ZY + ZC.zoomY, zbw: ZC.zoomW, zbh: ZC.zoomH, gap: zbx - chipsRight }
  }
  function drawZoneCard(g, font, push) {
    if (!txNine(g, 'panel', ZX, ZY, ZW, ZH)) {
      fillRect(g, ZX, ZY, ZW, ZH, C.overlay)
      boxBorder(g, ZX, ZY, ZW, ZH, C.overlayEdge)
    }
    fillRect(g, ZX + 1, ZY + 1, ZW - 2, 1, (0x14FFFFFF | 0))
    drawStr(g, font, '구역', ZX + ZC.padL, ZY + ZC.row1Y + 1, GOLD_HI, false)
    var inR = (st.dim === W.DIM)
    var curZone = (inR && st.cur === mapIslandId()) ? st.zone : 0
    // 구역 칩 — 1~12구역 전체를 한 줄에 담기 위해 숫자 라벨(색 + 번호)로 압축. 호버 시 전체 이름은 툴팁에 표시.
    var ZL = zoneCardLayout(font)
    var chipRects = []
    for (var i = 0; i < ZL.chipRects.length; i++) {
      var cr = ZL.chipRects[i]
      var zid = cr.id
      var z = W.ZONES[zid]
      var cur = (curZone === zid)
      var chipHov = (st.hoverZone === zid)
      if (cur) {
        fillRect(g, cr.x, cr.y, cr.w, cr.h, (0x3834D399 | 0))
        boxBorder(g, cr.x, cr.y, cr.w, cr.h, EMERALD_HI)
      } else if (chipHov) {
        fillRect(g, cr.x, cr.y, cr.w, cr.h, (0x14FFFFFF | 0))
        boxBorder(g, cr.x, cr.y, cr.w, cr.h, (0x5CFFFFFF | 0))
      }
      fillRect(g, cr.tx, cr.y + 3, 7, 7, C.outline)
      fillRect(g, cr.tx + 1, cr.y + 4, 5, 5, z.color)
      drawStr(g, font, String(zid), cr.tx + 9, cr.y + 3, (cur || chipHov) ? WHITE : (0xFFC9D2DE | 0), false)
      chipRects.push({ id: zid, x: cr.x, y: cr.y, w: cr.w, h: cr.h })
    }
    st.chipRects = chipRects
    // 배율 칩 — − 100% ＋ (가운데를 누르면 처음 배율로) · 띠 오른쪽 여백 8 안에 온전히
    var zbw = ZL.zbw, zbx = ZL.zbx, zby = ZL.zby, zbh = ZL.zbh
    if (!txNine(g, 'chip', zbx, zby, zbw, zbh)) {
      fillRect(g, zbx, zby, zbw, zbh, (0xCC0A0D13 | 0))
      boxBorder(g, zbx, zby, zbw, zbh, (0x55FFFFFF | 0))
    }
    fillRect(g, zbx + 16, zby + 2, 1, zbh - 4, (0x2EFFFFFF | 0))
    fillRect(g, zbx + zbw - 16, zby + 2, 1, zbh - 4, (0x2EFFFFFF | 0))
    var ty1 = zby + Math.round((zbh - 8) / 2)
    drawCenter(g, font, '-', zbx + 8, ty1, WHITE, false)
    drawCenter(g, font, Math.round(st.zoom * 100) + '%', zbx + zbw / 2, ty1, GOLD_HI, false)
    drawCenter(g, font, '+', zbx + zbw - 8, ty1, WHITE, false)
    push(zbx, zby, 16, zbh, 'zoom_out')
    push(zbx + 16, zby, zbw - 32, zbh, 'zoom_reset')
    push(zbx + zbw - 16, zby, 16, zbh, 'zoom_in')
    var zc = W.ZONES[curZone] || W.ZONES[1]
    var line2 = inR
      ? (zc.shell + ' · ' + zc.name + '  (권장 ' + zc.lvText + ')')
      : 'RRPG 차원에서 현재 구역이 표시됩니다 · 1~12구역 (Lv.1~60)'
    drawStr(g, font, fit(font, line2, ZW - ZC.padL * 2), ZX + ZC.padL, ZY + ZC.line2Y, inR ? GOLD_HI : (0xFFC9D2DE | 0), false)
  }
  function legendDescOf(label) {
    if (label === '마을') return '안전구역 모험가 마을 — 바로 이동'
    if (label === '사냥터') return '길가 사냥터 공터 H1~H14 — 방문 후 이동'
    if (label === '포탈') return '섬 사이 뱃길 아치 · 귀환 포탈'
    if (label === '보스') return '보스 입구 제단 — 공허의 꽃 · 잿빛 왕관 · 침몰한 산호 도시'
    if (label === '부두') return '섬 사이 뱃길 부두 — 고대 폐허 · 잿불 대장간'
    if (label === '내 위치') return '현재 내가 서 있는 자리'
    if (label === '길 안내') return '길 안내 목표 깃발'
    if (label === '구역 테두리') return '구역에 마우스를 올리면 실제 경계를 강조 표시'
    return ''
  }
  function drawLegend(g, font, mx, my) {
    if (!txNine(g, 'card', LX, LY, LW, LH)) {
      fillRect(g, LX, LY, LW, LH, C.card)
      boxBorder(g, LX, LY, LW, LH, C.line)
    }
    var items = [
      { key: 'mk_village', label: '마을', col: C.gold },
      { key: 'mk_hunt', label: '사냥터', col: C.sageHi },
      { key: 'mk_portal', label: '포탈', col: (0xFFB98BE0 | 0) },
      { key: 'mk_boss', label: '보스', col: C.redHi },
      { key: 'mk_dock', label: '부두', col: (0xFF9AD9F2 | 0) },
      { key: 'mk_player', label: '내 위치', col: (0xFF7FD0FF | 0) },
      { key: 'mk_flag', label: '길 안내', col: C.goldHi },
      { key: '', label: '구역 테두리', col: (0xFFF6F9FF | 0) }
    ]
    var x = LX + 8
    var y = LY + 4
    var hovLabel = '', hovCol = 0
    for (var i = 0; i < items.length; i++) {
      var it = items[i]
      var itemW = 14 + strW(font, it.label) + 10
      var ih = hit(mx, my, x - 3, y - 2, itemW + 4, 15)
      if (ih) {
        fillRect(g, x - 3, y - 2, itemW + 4, 15, (0x26F0C878 | 0))
        hovLabel = it.label
        hovCol = it.col
      }
      if (!it.key) {
        // 구역 호버 테두리 — 은백 외곽선 사각형
        fillRect(g, x + 1, y + 1, 9, 9, (0xFF283040 | 0))
        boxBorder(g, x + 1, y + 1, 9, 9, it.col)
      } else if (!txBlit(g, it.key, x, y, 11, 11, 0, 0, 16, 16)) {
        fillRect(g, x + 1, y + 1, 9, 9, C.ink)
        fillRect(g, x + 2, y + 2, 7, 7, it.col)
      }
      drawStr(g, font, it.label, x + 14, y + 2, ih ? GOLD_HI : WHITE, false)
      x += itemW
    }
    st.hoverLegend = hovLabel
    st.hoverLegendCol = hovCol
    var hint = '휠: 확대/축소 · 드래그: 이동 · 클릭: 장소 · 더블클릭: 이동/리셋 · R: 리셋 · ESC: 닫기'
    drawStr(g, font, fit(font, hint, LW - 14), LX + 8, LY + 17, C.inkSoft, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 팝업 · 툴팁 · 토스트
  // ══════════════════════════════════════════════════════════════
  function drawButton(g, font, x, y, w, h, label, style, disabled, hovered, active) {
    var key = 'btn'
    var keyHov = 'btnHover'
    var dark = false
    if (style === 'primary') { key = 'btnPrimary'; keyHov = 'btnPrimaryHover'; dark = true }
    else if (active) { key = 'btnPrimary'; keyHov = 'btnPrimaryHover'; dark = true }
    var finalKey = disabled ? 'btnOff' : (hovered ? keyHov : key)
    if (!txNine(g, finalKey, x, y, w, h)) {
      var fill = disabled ? (0x06FFFFFF | 0) : (dark ? EMERALD : (hovered ? (0x29E6E7B7 | 0) : (0x0EFFFFFF | 0)))
      var edge = disabled ? (0x1FFFFFFF | 0) : (dark ? (0x8CFFE4F4 | 0) : (hovered ? (0x99AAE7B7 | 0) : (0x2BFFFFFF | 0)))
      fillRect(g, x, y, w, h, fill)
      boxBorder(g, x, y, w, h, edge)
    }
    var fg = disabled ? FAINT : (dark ? DARK_TXT : WHITE)
    drawCenter(g, font, label, x + w / 2, y + Math.round((h - 7) / 2), fg, false)
  }
  function lvTitleOf(poi) {
    if (poi.type === 'hunt' || poi.type === 'boss') {
      if (poi.lvMin === poi.lvMax) return '적정 레벨 Lv ' + poi.lvMin
      return '적정 레벨 Lv ' + poi.lvMin + '~' + poi.lvMax
    }
    if (poi.type === 'village') return '안전지대 · Lv 1~20'
    return poi.lvText
  }
  function zoneLvLine(z) {
    if (!z) return ''
    if (z.id === 0) return '안전지대 · Lv 1~20'
    if (z.lvMin === z.lvMax) return '적정 레벨 Lv ' + z.lvMin
    return '적정 레벨 Lv ' + z.lvMin + '~' + z.lvMax
  }
  function popupRect() {
    var PW = 306
    var PH = st.selInfo ? 92 : 78
    return { x: Math.round(VX + (VW - PW) / 2), y: Math.round(VY + VH - PH - 8), w: PW, h: PH }
  }
  function statusTextOf(poi) {
    if (poi.type === 'village') return { t: '안전지대 — 언제든 바로 이동할 수 있습니다', c: C.sageDeep }
    if (poi.type === 'portal') {
      if (poi.island === 'starter') return { t: '우클릭하면 안전구역 마을 중앙 광장으로 돌아오는 귀환 포탈입니다', c: C.sageDeep }
      if (poi.tag === 'sandgate' || poi.tag === 'coralharbor') return { t: '우클릭 아치로 이전 섬 부두와 오가는 뱃길 포탈입니다', c: C.sageDeep }
      return { t: '다음 섬으로 이어지는 포탈 자리 — 아직 열리지 않았습니다', c: C.inkSoft }
    }
    if (poi.type === 'dock') {
      var dockTxt = (poi.island === 'starter')
        ? '2섬 잿빛 왕관 모래 관문과 오가는 뱃길 부두 — 우클릭 아치'
        : '3섬 침몰한 산호 도시 산호 부두와 오가는 뱃길 부두 — 우클릭 아치'
      if (isVisited(poi.id)) return { t: '방문 완료 — ' + dockTxt + ' · 바로 이동할 수 있습니다', c: C.sageDeep }
      return { t: dockTxt + ' · 지도 이동은 가 본 뒤부터 됩니다', c: C.red }
    }
    if (poi.type === 'boss') {
      if (isVisited(poi.id)) return { t: '방문 완료 — 보스 입구로 바로 이동할 수 있습니다', c: C.sageDeep }
      return { t: '보스 입구 제단 — 한 번 가 본 뒤부터 이동할 수 있습니다', c: C.red }
    }
    if (isVisited(poi.id)) return { t: '방문 완료 — 바로 이동할 수 있습니다', c: C.sageDeep }
    return { t: '한 번 가 본 뒤부터 이동할 수 있습니다', c: C.red }
  }
  function drawPopup(g, font, mx, my, push) {
    var poi = selPoiObj()
    if (!poi) return
    var pr = popupRect()
    var PW = pr.w, PH = pr.h
    var px = pr.x
    var py = pr.y
    // 그림자 + 옵시디언 유리 팝업 카드 (map_glass popupBg)
    fillRect(g, px + 3, py + 3, PW, PH, C.shadow)
    if (!txNine(g, 'popupBg', px, py, PW, PH)) {
      fillRect(g, px, py, PW, PH, C.popup)
      boxBorder(g, px, py, PW, PH, C.edgeDark)
    }
    fillRect(g, px + 1, py + 1, PW - 2, 1, (0x14FFFFFF | 0))
    boxBorder(g, px + 2, py + 2, PW - 4, PH - 4, (0x1FFFFFFF | 0))
    // 제목 줄 — 이름 + 적정 레벨
    if (!txMarker(g, markerKeyOf(poi), px + 14, py + 13, 14)) fallbackMarker(g, poi, px + 14, py + 13)
    drawStr(g, font, fit(font, poi.name, 150), px + 25, py + 8, WHITE, false)
    drawRight(g, font, lvTitleOf(poi), px + PW - 10, py + 8, GOLD, false)
    // 상태 줄 (또는 정보 본문)
    if (st.selInfo) {
      var lines = wrapText(font, poi.desc || '', PW - 24, 2)
      drawStr(g, font, poi.zoneName + ' · ' + poi.x + ', ' + poi.z, px + 12, py + 21, C.inkGold, false)
      for (var i = 0; i < lines.length; i++) drawStr(g, font, lines[i], px + 12, py + 32 + i * 10, C.inkSoft, false)
    } else {
      var stt = statusTextOf(poi)
      drawStr(g, font, fit(font, stt.t, PW - 24), px + 12, py + 23, stt.c, false)
    }
    // 버튼 4개 — 취소 · 정보 · 길 안내 · 이동
    var bw = 66, bh = 18, gap = 5
    var total = bw * 4 + gap * 3
    var bx0 = Math.round(px + (PW - total) / 2)
    var by = py + PH - bh - 8
    var warpOk = canWarp(poi)
    var btns = [
      { label: '취소', act: 'pop_cancel', disabled: false, active: false, style: 'normal' },
      { label: '정보', act: 'pop_info', disabled: false, active: !!st.selInfo, style: 'normal' },
      { label: '길 안내', act: 'pop_nav', disabled: false, active: false, style: 'primary' },
      { label: '이동', act: 'pop_warp', disabled: !warpOk, active: false, style: 'normal' }
    ]
    for (var b = 0; b < btns.length; b++) {
      var bx = bx0 + b * (bw + gap)
      var hover = hit(mx, my, bx, by, bw, bh)
      var bn = btns[b]
      drawButton(g, font, bx, by, bw, bh, bn.label, bn.style, bn.disabled, hover, bn.active)
      push(bx, by, bw, bh, bn.act)
    }
  }
  function drawHoverTip(g, font, mx, my) {
    if (st.selPoi) return
    var l1 = '', l2 = '', poi = null, zinfo = null
    if (st.hoverPoi) {
      poi = W.poiById(st.hoverPoi)
      if (poi) { l1 = poi.name; l2 = lvTitleOf(poi) }
    }
    if (!l1 && st.hoverLegend) {
      l1 = st.hoverLegend
      l2 = legendDescOf(st.hoverLegend)
    }
    if (!l1 && st.hoverZone >= 0) {
      zinfo = W.zoneById(st.hoverZone)
      if (zinfo) {
        // 0 = 안전구역 마을(모험가 마을) · 1~4 = 구역 이름 (사진 3·4 구도)
        if (zinfo.id === 0) l1 = zinfo.name
        else l1 = zinfo.shell + ' · ' + zinfo.name
        l2 = zoneLvLine(zinfo)
      }
    }
    if (!l1) return
    // 짙은 남회색 카드 + 은빛 테두리 + 왼쪽 아이콘 틀 (사진 3·4 구도)
    var icon = 17
    var tw = Math.max(strW(font, l1), strW(font, l2))
    var w = tw + 16 + icon + 10
    if (w < 112) w = 112
    var h = 32
    var tx = Math.round(mx + 14), ty = Math.round(my + 12)
    if (tx + w > VX + VW - 4) tx = Math.round(mx - w - 12)
    if (ty + h > VY + VH - 4) ty = Math.round(my - h - 10)
    if (tx < VX + 4) tx = VX + 4
    if (ty < VY + 4) ty = VY + 4
    fillRect(g, tx + 2, ty + 2, w, h, (0x59030508 | 0))
    if (!txNine(g, 'tipBg', tx, ty, w, h)) {
      fillRect(g, tx, ty, w, h, (0xF40A0B0F | 0))
      boxBorder(g, tx, ty, w, h, (0x47FFFFFF | 0))
    }
    fillRect(g, tx + 1, ty + 1, w - 2, 1, (0x26FFFFFF | 0))
    fillRect(g, tx + 6, ty + 7, icon, icon, (0xCC0A0D13 | 0))
    boxBorder(g, tx + 6, ty + 7, icon, icon, (0x5CFFFFFF | 0))
    if (poi) {
      if (!txMarker(g, markerKeyOf(poi), tx + 6 + 9, ty + 7 + 9, 14)) fallbackMarker(g, poi, tx + 6 + 9, ty + 7 + 9)
    } else if (zinfo) {
      fillRect(g, tx + 10, ty + 11, 9, 9, zinfo.color || C.sageHi)
      boxBorder(g, tx + 10, ty + 11, 9, 9, C.outline)
    } else if (st.hoverLegend) {
      fillRect(g, tx + 10, ty + 11, 9, 9, st.hoverLegendCol || C.sageHi)
      boxBorder(g, tx + 10, ty + 11, 9, 9, C.outline)
    }
    var textX = tx + 6 + icon + 6
    drawStr(g, font, l1, textX, ty + 7, C.white, true)
    drawStr(g, font, l2, textX, ty + 19, (0xFFD6DEEB | 0), false)
  }
  function drawToast(g, font) {
    if (!st.msg) return
    if (Date.now() - st.msgAt > 4000) return
    var w = Math.min(VW - 20, strW(font, st.msg) + 20)
    var x = Math.round(VX + (VW - w) / 2)
    var y = VY + VH - 24
    if (!txNine(g, 'tipBg', x, y, w, 16)) {
      fillRect(g, x, y, w, 16, (0xEE0A0B0F | 0))
      boxBorder(g, x, y, w, 16, st.msgOk ? EMERALD_HI : RED_HI)
    }
    boxBorder(g, x + 1, y + 1, w - 2, 14, st.msgOk ? (0xAA34D399 | 0) : (0xB3FF7A70 | 0))
    drawStr(g, font, fit(font, st.msg, w - 12), x + 6, y + 4, st.msgOk ? EMERALD_HI : RED_HI, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 한 프레임 그리기
  // ══════════════════════════════════════════════════════════════
  function drawAll(g, font, mx, my, push) {
    drawWindow(g)
    drawDock(g, font, mx, my, push)
    drawHeader(g, font, mx, my, push)

    // 이번 프레임 호버 — 장소(마커·이름 라벨) 와 구역(경계 하이라이트·툴팁)을 먼저 판정한다
    st.hoverPoi = hoverPoiAt(mx, my)
    st.hoverZone = hoverZoneAt(mx, my)

    // 뷰포트 베젤 — 들어간 옵시디언 유리 홈(map_glass well)이 지도 가장자리를 감싼다
    txNine(g, 'well', VX - 5, VY - 5, VW + 10, VH + 10)
    // 지도 뷰포트 (스크롤 리전 안에서 자른다) — 스크롤 리전은 GUI 픽셀 좌표여야 한다(포즈 스케일 미적용)
    var scissor = false
    try {
      if (typeof g.enableScissor === 'function') {
        var sc = viewportScissor()
        g.enableScissor(sc.x0, sc.y0, sc.x1, sc.y1)
        scissor = true
      }
    } catch (eSc) { scissor = false }
    drawMapTexture(g, font)
    if (st.hoverZone >= 0) drawZoneHighlight(g, st.hoverZone, Date.now())
    drawFerryRoutes(g, font)
    drawNavRoute(g)
    drawMarkers(g, font, mx, my)
    drawPlayerPin(g, font)
    drawLabels(g, font)
    if (scissor) { try { g.disableScissor() } catch (eSc2) {} }
    // 뷰포트 테두리 (지도 위에 덮지 않도록 프레임만) — 1px 흰 하이라이트 + 안쪽 헤어라인
    boxBorder(g, VX, VY, VW, VH, (0x3DFFFFFF | 0))
    boxBorder(g, VX + 1, VY + 1, VW - 2, VH - 2, (0x14FFFFFF | 0))
    // 뷰포트 빈 곳 클릭 = 드래그 시작 / 팝업 닫기 (팝업·버튼보다 먼저 넣어야 버튼이 위에 온다)
    push(VX, VY, VW, VH, 'map_area')
    drawZoneCard(g, font, push)
    drawLegend(g, font, mx, my)
    drawToast(g, font)
    drawPopup(g, font, mx, my, push)
    drawHoverTip(g, font, mx, my)
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 입력
  // ══════════════════════════════════════════════════════════════
  function markerAt(mx, my) {
    // 가장 가까운 마커 우선 (축소 시 마을·포탈이 붙어 보여도 정확히 고른다)
    var best = null, bestD = 11 * 11
    for (var i = 0; i < markers.length; i++) {
      var m = markers[i]
      var d2 = (mx - m.x) * (mx - m.x) + (my - m.y) * (my - m.y)
      if (d2 <= bestD) { bestD = d2; best = m.poi }
    }
    return best
  }
  function openPopup(poi) {
    st.selPoi = poi.id
    st.selInfo = false
  }
  function closePopup() {
    st.selPoi = ''
    st.selInfo = false
  }
  function doWarp(poi) {
    if (!poi) return
    if (!canWarp(poi)) {
      toast('한 번 가 본 뒤부터 이동할 수 있습니다 — [길 안내]로 먼저 찾아가 보세요.', false)
      playClick()
      return
    }
    sendAct({ act: 'warp', poi: poi.id })
    playClick()
    closePopup()
    closeScreen()
  }
  function doNav(poi) {
    if (!poi) return
    sendAct({ act: 'nav', poi: poi.id })
    playClick()
    closePopup()
    closeScreen()
  }
  function onTabClick(id) {
    var t = String(id || '')
    playClick()
    try {
      if (MCORE && MCORE.cli && typeof MCORE.cli.openTab === 'function') {
        if (MCORE.cli.openTab(t)) return
      }
    } catch (e0) {}
    closeScreen()
  }
  function clickMarker(poi) {
    if (!poi) return
    var now = Date.now()
    var dbl = st.lastClick.poi === poi.id && (now - st.lastClick.at) <= 450
    if (dbl) {
      st.lastClick = { poi: '', at: 0 }
      if (canWarp(poi)) { doWarp(poi); return }
      openPopup(poi)
      toast('한 번 가 본 뒤부터 이동할 수 있습니다 — [길 안내]로 먼저 찾아가 보세요.', false)
      playClick()
      return
    }
    st.lastClick = { poi: poi.id, at: now }
    openPopup(poi)
    playClick()
  }
  function handleAction(action) {
    var a = String(action || '')
    if (a === 'close') { closeScreen(); return }
    if (a === 'tab:menu') { return }
    if (a.indexOf('tab:') === 0) { onTabClick(a.substring(4)); return }
    if (a === 'pop_cancel') { playClick(); closePopup(); return }
    if (a === 'pop_info') { playClick(); st.selInfo = !st.selInfo; return }
    if (a === 'pop_nav') { doNav(selPoiObj()); return }
    if (a === 'pop_warp') { doWarp(selPoiObj()); return }
    if (a === 'zoom_in') { playClick(); zoomStep(1, VX + VW / 2, VY + VH / 2, ZOOM_KEY); return }
    if (a === 'zoom_out') { playClick(); zoomStep(-1, VX + VW / 2, VY + VH / 2, ZOOM_KEY); return }
    if (a === 'zoom_reset') { playClick(); resetView(); return }
    if (a === 'focus:world') { playClick(); focusWorld(); return }
    if (a.indexOf('focus:') === 0) { playClick(); focusIsland(a.substring(6)); return }
    if (a === 'map_switch') { playClick(); switchMapIsland(); return }
  }
  function onMouseClicked(screen, mx, my, button) {
    if (button !== 0) return false
    var L = layout(screen.width, screen.height)
    var vx = (mx - L.ox) / L.k
    var vy = (my - L.oy) / L.k
    var i
    // 클릭 영역 — 뒤에 그려진 것이 위에 있다
    for (i = clicks.length - 1; i >= 0; i--) {
      var c = clicks[i]
      if (!c || !hit(vx, vy, c.x, c.y, c.w, c.h)) continue
      var act = String(c.action || '')
      if (act === 'map_area') {
        // 지도 빈 곳 — 마커면 선택(더블클릭 = 바로 이동), 빈 곳을 빠르게 두 번 누르면(더블클릭) 시야를 처음 배율로 리셋,
        // 한 번 클릭은 드래그 시작(팝업이 열려 있으면 닫기)
        var mk = markerAt(vx, vy)
        if (mk) { clickMarker(mk); return true }
        var nowc = Date.now()
        var am = st.lastMapClick
        if (am && am.at > 0 && (nowc - am.at) <= 340 && Math.abs(vx - am.x) <= 7 && Math.abs(vy - am.y) <= 7) {
          st.lastMapClick = { x: 0, y: 0, at: 0 }
          st.drag = null
          resetView()
          playClick()
          return true
        }
        st.lastMapClick = { x: vx, y: vy, at: nowc }
        st.drag = { on: true, moved: false, lx: vx, ly: vy, sx: vx, sy: vy }
        if (st.selPoi) closePopup()
        return true
      }
      handleAction(act)
      return true
    }
    return false
  }
  function onMouseDragged(screen, mx, my, button, dx, dy) {
    if (!st.drag || !st.drag.on) return false
    var L = layout(screen.width, screen.height)
    var vx = (mx - L.ox) / L.k
    var vy = (my - L.oy) / L.k
    if (Math.abs(vx - st.drag.sx) + Math.abs(vy - st.drag.sy) > 3) st.drag.moved = true
    if (!st.drag.moved) return true
    // 드래그를 시작하면 진행 중이던 줌/리셋 앵커는 놓는다 (카메라를 사용자가 직접 옮기므로)
    st.zoomFocus = null
    var s = viewScale()
    st.camX -= (vx - st.drag.lx) / s
    st.camY -= (vy - st.drag.ly) / s
    clampView()
    st.drag.lx = vx
    st.drag.ly = vy
    return true
  }
  function onMouseReleased(screen, mx, my, button) {
    if (st.drag && st.drag.on) { st.drag.on = false; return true }
    return false
  }
  function onMouseScrolled(screen, mx, my, sx, sy) {
    var L = layout(screen.width, screen.height)
    var vx = (mx - L.ox) / L.k
    var vy = (my - L.oy) / L.k
    if (!hit(vx, vy, VX, VY, VW, VH)) return false
    // 커서 아래 지점을 고정한 채 부드럽게 확대·축소 (0.6x ~ 4.0x)
    if (sy > 0) zoomStep(1, vx, vy)
    else if (sy < 0) zoomStep(-1, vx, vy)
    return true
  }
  function onKeyPressed(key) {
    if (key === 256) {
      if (st.selPoi) { closePopup(); return true }
      closeScreen()
      return true
    }
    if (key === 61 || key === 334) { zoomStep(1, VX + VW / 2, VY + VH / 2, ZOOM_KEY); return true }
    if (key === 45 || key === 333) { zoomStep(-1, VX + VW / 2, VY + VH / 2, ZOOM_KEY); return true }
    if (key === 48 || key === 82) { resetView(); playClick(); return true }
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 화면 열기 / 닫기
  // ══════════════════════════════════════════════════════════════
  function openScreen() {
    if (currentScreen && mc.screen === currentScreen) return true
    st.selPoi = ''
    st.selInfo = false
    st.drag = null
    st.hoverPoi = ''
    st.hoverZone = -1
    st.lastMapClick = { x: 0, y: 0, at: 0 }
    // v14: 열 때는 지금 서 있는 섬(st.cur)에 맞춘 포커스 상태로 연다 — 휠로 축소하면 3개 섬이 한 화면에 모인다
    st.mapIsland = ''
    snapFocusTo(st.cur === 'island2' ? 'island2' : (st.cur === 'island3' ? 'island3' : 'starter'))
    st.zoomAnimAt = Date.now()
    var scr = new JavaAdapter(McScreen, {
      init: function () { this.super$init() },
      renderBackground: function (g, mx, my, pt) {},
      render: function (g, mx, my, pt) {
        try { this.super$renderBackground(g, mx, my, pt) } catch (eBg) {}
        try { stepZoomAnim(false) } catch (eZ) {}
        var L = layout(this.width, this.height)
        var vmx = (mx - L.ox) / L.k
        var vmy = (my - L.oy) / L.k
        try {
          g.pose().pushPose()
          g.pose().translate(L.ox, L.oy, 0)
          if (L.k !== 1) g.pose().scale(L.k, L.k, 1)
        } catch (eP) {}
        clicks = []
        try {
          var font = null
          try { font = this.font } catch (eF) { font = null }
          if (!font) { try { font = mc.font } catch (eF2) { font = null } }
          var push = function (x, y, w, h, action) { clicks.push({ x: x, y: y, w: w, h: h, action: action }) }
          drawAll(g, font, vmx, vmy, push)
        } catch (eD) {
          console.error(logTag + '그리기 오류: ' + eD)
        }
        try { g.pose().popPose() } catch (ePop) {}
        this.__clicks = clicks
      },
      mouseClicked: function (mx, my, button) {
        try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eS) {}
        try { return onMouseClicked(this, mx, my, button) } catch (e1) { console.error(logTag + '클릭 오류: ' + e1); return false }
      },
      mouseDragged: function (mx, my, button, dx, dy) {
        try { return onMouseDragged(this, mx, my, button, dx, dy) } catch (e2) { return false }
      },
      mouseReleased: function (mx, my, button) {
        try { return onMouseReleased(this, mx, my, button) } catch (e3) { return false }
      },
      mouseScrolled: function (mx, my, sx, sy) {
        try { return onMouseScrolled(this, mx, my, sx, sy) } catch (e4) { return false }
      },
      keyPressed: function (key, sc, mods) {
        try { return onKeyPressed(key) } catch (e6) { return false }
      },
      isPauseScreen: function () { return false },
      onClose: function () {
        if (currentScreen === this) currentScreen = null
        try { this.super$onClose() } catch (eC) { try { mc.setScreen(null) } catch (eC2) {} }
      },
      removed: function () {
        if (currentScreen === this) currentScreen = null
      }
    }, Text.of('시작의 섬 모험 지도'))
    currentScreen = scr
    st.openedAt = Date.now()
    st.drag = null
    hb.screen = null
    try { mc.setScreen(scr) } catch (e) {
      console.error(logTag + '화면 열기 실패: ' + e)
      currentScreen = null
      return false
    }
    return true
  }
  function closeScreen() {
    try { mc.setScreen(null) } catch (e) {}
    currentScreen = null
    st.drag = null
  }
  function requestOpen() {
    sendAct({ act: 'open' })
    openScreen()
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 13. 서버 상태 수신 · 주기 갱신
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived('rrpg:map_state', function (event) {
    try {
      var d = null
      try { d = event.data } catch (eD) { d = null }
      applyState(d)
    } catch (e) { console.error(logTag + '상태 처리 오류: ' + e) }
  })
  try {
    ClientEvents.tick(function (event) {
      if (!currentScreen) { hb.screen = null; return }
      var cur = null
      try { cur = mc.screen } catch (eA) { cur = null }
      if (cur !== currentScreen) { hb.screen = null; return }
      var now = Date.now()
      if (hb.screen !== cur) {
        hb.screen = cur
        hb.lastSent = 0
      }
      if ((now - st.lastStateAt) >= 2500 && (now - hb.lastSent) >= 2000) {
        hb.lastSent = now
        sendAct({ act: 'refresh' })
      }
    })
  } catch (eHb) {
    console.error(logTag + 'tick 응답 감시 등록 실패: ' + eHb)
  }

  // 클라 다리 (다른 스크립트 · NavPing · QA 용)
  W.cli.open = requestOpen
  W.cli.close = closeScreen
  W.cli.state = function () { return st }
  W.cli.debug = {
    openScreen: function () { return openScreen() },
    layout: function () { if (mc.screen) layout(mc.screen.width, mc.screen.height); return LAY },
    viewport: function () { return { x: VX, y: VY, w: VW, h: VH, legendY: LY, legendX: LX, legendW: LW, legendH: LH, winX: WX, winW: WW, winH: WH } },
    zoneCard: function () { return { x: ZX, y: ZY, w: ZW, h: ZH } },
    scissorRect: function () { return viewportScissor() },
    headerLayout: function (fv, islObj) {
      var f = null
      try { f = (mc.screen && mc.screen.font) ? mc.screen.font : mc.font } catch (eF) { f = null }
      var iid = (fv === 'world') ? 'starter' : fv
      var io = islObj || ((typeof W.islandById === 'function') ? W.islandById(iid) : null)
      return headerLayout(f, fv, io)
    },
    zoneCardLayout: function () {
      var f = null
      try { f = (mc.screen && mc.screen.font) ? mc.screen.font : mc.font } catch (eF) { f = null }
      return zoneCardLayout(f)
    },
    clicks: function () { return currentScreen && currentScreen.__clicks ? currentScreen.__clicks : [] },
    markers: function () { return markers },
    zoom: function () { return st.zoom },
    zoomTarget: function () { return st.zoomTarget },
    zoomAnimAt: function () { return st.zoomAnimAt },
    zoomRange: function () { return { min: zoomMin(), max: ZOOM_MAX, base: ZOOM_BASE, wheel: ZOOM_WHEEL, key: ZOOM_KEY, stops: zoomStops() } },
    viewScale: function () { return viewScale() },
    worldToScreen: function (wx, wz) { return worldToScreen(wx, wz) },
    screenToWorld: function (vx, vy) { return screenToWorld(vx, vy) },
    // v15: 디스플레이 오프셋 없음 — 지도 좌표 = 실제 월드 좌표 1:1
    worldToMap: function (wx, wz) { return { x: Number(wx), z: Number(wz) } },
    mapToWorld: function (mx, mz) { return { x: Number(mx), z: Number(mz) } },
    mapPoint: function (wx, wz) { return worldToScreen(wx, wz) },
    texToScreen: function (wx, wz) { return worldToScreen(wx, wz) },
    screenToTex: function (vx, vy) { return screenToWorld(vx, vy); },
    focusWorld: function () { focusWorld() },
    focusIsland: function (iid) { focusIsland(iid) },
    snapFocusTo: function (iid) { snapFocusTo(iid) },
    zoomMin: function () { return zoomMin() },
    focusZoomOf: function (iid) { return focusZoomOf(iid) },
    zoomStops: function () { return zoomStops() },
    worldMaps: function () { return worldMaps() },
    huntMode: function () { return huntMode() },
    repHunts: function () { return repHunts() },
    focusIslandOfView: function () { return focusIslandOfView() },
    ferryRoutes: function () { return FERRY_ROUTES },
    setZoom: function (i) { setZoom(i) },
    zoomTo: function (z, vx, vy) { zoomTo(z, vx, vy) },
    zoomStep: function (dir, vx, vy, factor) { zoomStep(dir, vx, vy, factor) },
    stepZoomAnim: function (snap) { stepZoomAnim(!!snap) },
    resetView: function () { resetView() },
    snapView: function () { snapView() },
    hoverZone: function () { return st.hoverZone },
    hoverPoi: function () { return st.hoverPoi },
    zoneRings: function () { return ZONE_RINGS },
    mapIslandId: function () { return mapIslandId() },
    switchMapIsland: function () { switchMapIsland() },
    mapTexKey: function () { return mapTexKey() },
    zoneAtScreen: function (vx, vy) { return zoneAtScreen(vx, vy) },
    zoneScreenRings: function (zid) { return zoneScreenRings(zid) },
    labelRects: function () { return st.labelRects },
    chipRects: function () { return st.chipRects },
    popupRect: function () { return popupRect() }
  }

  console.info(logTag + '클라 v1 준비 완료 (인벤 통합 512×302 + 7탭 독 · v15 비대칭 RPG 월드 지도: 실제 좌표 1:1(1섬 0,0 · 2섬 3000,-650 · 3섬 2300,1800 · 마을 -1000,540) · [전체][1섬][2섬][3섬] 포커스 칩 · 사냥터 마커 LOD · 곡선 뱃길 점선 · 해도 배경 · 휠 줌(통합 뷰~4.0x)·드래그 · 구역 호버 경계 테두리+툴팁)')
})()
