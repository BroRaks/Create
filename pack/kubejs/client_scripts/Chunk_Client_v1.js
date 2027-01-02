// kubejs/client_scripts/Chunk_Client_v1.js
// 필요: kubejs/startup_scripts/Chunk_Shared_v1.js + 서버의 Chunk_Server_v1.js
//        kubejs/assets/kubejs/textures/gui/chunk_glass/*.png
//
// 영토 보호 화면 — CG «모노 다크 글래스» (2027-01-01 · 15번 UI 통일 리뉴얼) — /청크
//   · 옛 다크 베이지 & 올리브 카드형(2026-12-18)을 버리고 RS-A / PF-C / AT-B v2 / EG 와
//     같은 모노 다크 글래스로 전면 교체 — 반투명 옵시디언 유리 · 1px 하이라이트 보더 ·
//     스카이(점령·해제 / 내 영토) · 골드(포스 로드) · 에메랄드(동맹 영토·보호 활성) · 로즈(타인 영토) · 레드(전체 해제).
//   · 텍스처: assets/kubejs/textures/gui/chunk_glass/ (9-slice 19장 = win9·shadow9·panel·modalBg·tipBg·chip·
//     단추 8종·막대 3종·ring·fillTint + glow·dot·hatch + Phosphor 아이콘 13칸 + 방향 화살표 8칸 · 8-bit RGBA · rgb<4 0픽셀)
//     — 없으면 그 조각만 fill 폴백. 생성기: work/chunk_glass_art/build_textures.py
//   · 모든 blit 은 rawBlit 하나를 거친다 (RenderSystem.enableBlend / defaultBlendFunc /
//     setShaderColor(1,1,1,1) → 틴트 → g.blit → finally 복원).
//   · 설계 캔버스·좌표·클릭 영역은 100% 그대로 (456×262 · Chunk_Shared_v1.js LAYOUT 무변경).
//   · T 키 → FTB Chunks 기본 청크 점유 화면(ChunkScreen.openChunkScreen()) 바로 열기 (2026-12-20 전환)
//   · /청크 → 이 커스텀 영토 보호 화면 (보조 수단 · ScreenEvent$Opening 가드 없음)
//   · 헤더: 영토 보호 (FTB Chunks) · 서버/파티/보호 칩 · 점령·포스로드 프로그레스 · 설정·도움말·닫기
//   · 좌  : 확대·축소·새로고침·내 위치 + 15x15 청크 지도(지형색 4분할 · 영토/포스로드 · 플레이어 화살표) + 범례
//   · 우  : 클릭 모드 선택 · 파티 권한 설정 · 영역 관리(확인 창)
//   · 클릭: 점령/해제 · Shift+클릭: 청크 로드 · Ctrl+클릭: 다중 선택(영역) · 휠: 확대/축소 · 우클릭 끌기: 이동
//
// Rhino 규칙: var 만 사용, 8자리 색은 |0, blit 은 11인자, drawString 은 시그니처 명시.
(() => {
  var S = global.ChunkCore
  if (!S) {
    console.error('[청크] kubejs/startup_scripts/Chunk_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[청크] '
  var L = S.LAYOUT
  var CH = S.CH
  var REL = S.REL
  // ══════════════════════════════════════════════════════════════
  // 색 — CG «모노 다크 글래스» (RS-A · PF-C · AT-B v2 · EG 와 같은 팔레트)
  //   반투명 옵시디언 유리(~#0D0E12) 위에 읽히는 밝은 글자 + 스카이/골드 포인트
  //   · 스카이 = 점령·해제 / 내 영토 · 골드 = 포스 로드 · 에메랄드 = 동맹 영토 · 보호 활성
  //   · 로즈 = 타인 영토 · 레드 = 전체 해제 / 오류 (옛 다크 베이지 & 올리브 톤 폐지)
  // ══════════════════════════════════════════════════════════════
  function argb(a, r, g, b) {
    return (((a & 0xFF) << 24) | ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF)) | 0
  }
  var BG_R = 11
  var BG_G = 12
  var BG_B = 15
  // 글자 알파를 어두운 유리 배경(~11,12,15)에 미리 합성한 불투명 색
  function T(r, g, b, a) {
    var k = Math.max(0, Math.min(1, a === undefined || a === null ? 1 : a))
    return argb(255, Math.round(r * k + BG_R * (1 - k)), Math.round(g * k + BG_G * (1 - k)),
      Math.round(b * k + BG_B * (1 - k)))
  }
  var RGB = {
    white: [245, 247, 250], muted: [176, 184, 197], faint: [146, 155, 170],
    sky: [124, 200, 255], skyHi: [190, 231, 255],
    gold: [240, 200, 120], goldHi: [255, 228, 165],
    emerald: [52, 211, 153], emeraldHi: [110, 231, 183],
    rose: [226, 152, 172], roseHi: [245, 196, 210],
    red: [255, 122, 112], redSoft: [255, 190, 184],
    ink: [7, 24, 38], inkGold: [40, 26, 6]
  }
  var C = {
    white: T(245, 247, 250, 1), muted: T(176, 184, 197, 1), faint: T(146, 155, 170, 1),
    sky: T(124, 200, 255, 1), skyHi: T(190, 231, 255, 1),
    gold: T(240, 200, 120, 1), goldHi: T(255, 228, 165, 1),
    emerald: T(52, 211, 153, 1), emeraldHi: T(110, 231, 183, 1),
    rose: T(226, 152, 172, 1), red: T(255, 122, 112, 1), redSoft: T(255, 190, 184, 1),
    ink: argb(255, 7, 24, 38), inkGold: argb(255, 40, 26, 6),
    // 반투명 오버레이 (유리 · 지형 위)
    scrim: (0xB0070A0E | 0),        // 확인 창 뒤 딤
    dimScreen: (0x66070A10 | 0),    // 창 바깥 화면 딤
    wash: (0x5C070A0F | 0),         // 영토 칸 어두운 눌림
    terrainDim: (0x46070A0F | 0),   // 지형 전체 다크 글레이즈
    grid: (0x1CFFFFFF | 0),         // 격자선 (흰 11%)
    rowHov: (0x14FFFFFF | 0),       // 권한 줄 호버
    hair: (0x0FFFFFFF | 0),         // 권한 줄 구분선 (흰 6%)
    shadow: (0x4404070B | 0)
  }

  // ── 텍스처 — assets/kubejs/textures/gui/chunk_glass/ (CG «모노 다크 글래스»)
  //   · TEXDEF = { path, size:[w,h], corner } — 9-slice 한 변 = 4×corner px (= 2×corner 논리)
  //   · 모든 blit 은 rawBlit 하나를 거친다 (RenderSystem.enableBlend / defaultBlendFunc /
  //     setShaderColor(1,1,1,1) → 틴트 → g.blit → finally 복원 · RS-A · PF-C · EG 와 같은 규칙)
  //   · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백한다.
  // ══════════════════════════════════════════════════════════════
  var CG = 'textures/gui/chunk_glass/'
  var TEXDEF = {
    win9: { path: CG + 'win9.png', size: [56, 56], corner: 14 },
    shadow9: { path: CG + 'shadow9.png', size: [56, 56], corner: 14 },
    panel: { path: CG + 'panel.png', size: [40, 40], corner: 10 },
    modalBg: { path: CG + 'modalbg.png', size: [56, 56], corner: 14 },
    tipBg: { path: CG + 'tipbg.png', size: [40, 40], corner: 10 },
    chip: { path: CG + 'chip.png', size: [24, 24], corner: 6 },
    btnOff: { path: CG + 'btnoff.png', size: [16, 16], corner: 4 },
    btnHover: { path: CG + 'btnhover.png', size: [16, 16], corner: 4 },
    btnSky: { path: CG + 'btnsky.png', size: [16, 16], corner: 4 },
    btnSkyHov: { path: CG + 'btnskyhov.png', size: [16, 16], corner: 4 },
    btnGold: { path: CG + 'btngold.png', size: [16, 16], corner: 4 },
    btnGoldHov: { path: CG + 'btngoldhov.png', size: [16, 16], corner: 4 },
    btnDanger: { path: CG + 'btndanger.png', size: [16, 16], corner: 4 },
    btnDangerHov: { path: CG + 'btndangerhov.png', size: [16, 16], corner: 4 },
    barTrack: { path: CG + 'bartrack.png', size: [12, 12], corner: 3 },
    barSky: { path: CG + 'barsky.png', size: [12, 12], corner: 3 },
    barGold: { path: CG + 'bargold.png', size: [12, 12], corner: 3 },
    ring: { path: CG + 'ring.png', size: [12, 12], corner: 3 },
    fillTint: { path: CG + 'filltint.png', size: [8, 8], corner: 2 },
    glow: { path: CG + 'glow.png', size: [128, 128] },
    dot: { path: CG + 'dot.png', size: [32, 32] },
    hatch: { path: CG + 'hatch.png', size: [22, 22] },
    arrows: { path: CG + 'arrows.png', size: [256, 32] },
    icons: { path: CG + 'icons.png', size: [832, 64] }
  }
  // icons.png 칸 순서 — chunk_glass_art/build_textures.py ICONS 와 같아야 한다
  var ICON_IDX = {
    map: 0, pin: 1, anchor: 2, flag: 3, user: 4, gear: 5, help: 6, close: 7,
    plus: 8, minus: 9, refresh: 10, locate: 11, check: 12
  }
  var ICON_CELL = 64
  var ICON_N = 13
  var ARROW_CELL = 32
  var ARROW_N = 8
  var W = L.W
  var H = L.H
  var GN = L.GRID.n
  var CELL = L.GRID.cell

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) {
    console.error(logTag + 'Minecraft 인스턴스를 얻지 못했습니다.')
    return
  }
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e1) { McScreen = null }
  if (!McScreen) {
    console.error(logTag + 'Screen 클래스를 읽지 못했습니다.')
    return
  }
  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (e2) { McRL = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (e3) { McSimpleSound = null }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (e4) { McSoundEvents = null }
  var McInputConstants = null
  try { McInputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (e5) { McInputConstants = null }

  // ══════════════════════════════════════════════════════════════
  // 텍스처 — chunk_glass/ (CG «모노 다크 글래스»)
  // ══════════════════════════════════════════════════════════════
  var TX = { tried: false, map: {}, fail: 0 }

  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { if (typeof RL.fromNamespaceAndPath === 'function') return RL.fromNamespaceAndPath('kubejs', path) } catch (e0) {}
      try { return RL.parse('kubejs:' + path) } catch (e1) {}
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
          var p = String(TEXDEF[k].path)
          if (p.indexOf('kubejs:') === 0) p = p.substring(7)
          var rl = txRl(p)
          if (!rl) continue
          var res = rm.getResource(rl)
          var present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
          if (present) TX.map[k] = rl
        } catch (e1) {}
      }
      // 하나도 못 찾았으면(리소스 매니저 준비 전 등) 다음 기회에 다시 시도
      var got = 0
      for (var kk in TX.map) got++
      if (got === 0) TX.tried = false
    } catch (e2) {}
  }

  // ── 블렌드 가드 — 모든 blit 은 rawBlit 하나로 ─────────────────
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRs) { RenderSysCls = null }
  var blendWarned = false
  function logOnce(what, err) {
    if (blendWarned) return
    blendWarned = true
    try { console.error(logTag + what + ': ' + err) } catch (e0) {}
  }
  function blendBegin() {
    var prev = null
    if (!RenderSysCls) return prev
    try {
      var c = RenderSysCls.getShaderColor()
      if (c && c.length >= 4) prev = [Number(c[0]), Number(c[1]), Number(c[2]), Number(c[3])]
    } catch (eC) { prev = null }
    try { RenderSysCls.enableBlend() } catch (eB) { logOnce('blend', eB) }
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
    var prev = blendBegin()
    try {
      if (RenderSysCls && (tr !== 1 || tg !== 1 || tb !== 1 || ta !== 1)) {
        RenderSysCls.setShaderColor(tr, tg, tb, ta)
      }
      g.blit(rl, dx, dy, dw, dh, u, v, uw, vh, twx, thx)
      return true
    } catch (e) {
      TX.fail++
      // 실패한 blit 은 false 를 돌려주고, 호출한 쪽이 같은 자리를 fill 폴백으로 그린다
      logOnce('blit', e)
      return false
    } finally {
      blendEnd(prev)
    }
  }

  // 아이콘 아틀라스 — 가운데(cx,cy) 기준 size 정사각형 · col 은 0xAARRGGBB · am 추가 알파 배율
  function txIcon(g, name, cx, cy, size, col, am) {
    var idx = ICON_IDX[name]
    if (idx === undefined) return false
    if (!TX.tried) txInit()
    var rl = TX.map.icons
    if (!rl) return false
    var c = col | 0
    var a = (((c >>> 24) & 0xFF) / 255) * (am === undefined ? 1 : am)
    return rawBlit(g, rl, cx - size / 2, cy - size / 2, size, size, idx * ICON_CELL, 0,
      ICON_CELL, ICON_CELL, ICON_CELL * ICON_N, ICON_CELL,
      ((c >> 16) & 0xFF) / 255, ((c >> 8) & 0xFF) / 255, (c & 0xFF) / 255, a)
  }

  // 방향 화살표 아틀라스 (idx 0 = 위 · 45° 간격) — 가운데(cx,cy) 기준 size 정사각형
  function txArrow(g, idx, cx, cy, size, r, gg, b, a) {
    if (!(idx >= 0) || idx >= ARROW_N) return false
    if (!TX.tried) txInit()
    var rl = TX.map.arrows
    if (!rl) return false
    return rawBlit(g, rl, cx - size / 2, cy - size / 2, size, size, idx * ARROW_CELL, 0,
      ARROW_CELL, ARROW_CELL, ARROW_CELL * ARROW_N, ARROW_CELL,
      r / 255, gg / 255, b / 255, a === undefined ? 1 : a)
  }

  // 방사형 글로우 (흰 텍스처 → 셰이더 색 틴트)
  function txGlow(g, cx, cy, w, h, r, gg, b, am) {
    if (!TX.tried) txInit()
    var rl = TX.map.glow
    if (!rl) return false
    return rawBlit(g, rl, cx - w / 2, cy - h / 2, w, h, 0, 0, 128, 128, 128, 128,
      r / 255, gg / 255, b / 255, am === undefined ? 1 : am)
  }

  // 원형 점 (흰 disc → 셰이더 색 틴트) — 칩 점 · 라디오 · 토스트 점
  function txDot(g, cx, cy, size, r, gg, b, am) {
    if (!TX.tried) txInit()
    var rl = TX.map.dot
    if (!rl) return false
    var def = TEXDEF.dot
    return rawBlit(g, rl, cx - size / 2, cy - size / 2, size, size, 0, 0, def.size[0], def.size[1], def.size[0], def.size[1],
      r / 255, gg / 255, b / 255, am === undefined ? 1 : am)
  }

  // 지도 칸 빗금 (흰 45° 빗금 22×22 → 칸 크기로 늘려 그림 · 셰이더 색 틴트)
  function txHatch(g, x, y, w, h, r, gg, b, am) {
    if (!TX.tried) txInit()
    var rl = TX.map.hatch
    if (!rl) return false
    return rawBlit(g, rl, x, y, w, h, 0, 0, 22, 22, 22, 22, r / 255, gg / 255, b / 255, am === undefined ? 1 : am)
  }

  // 9-slice — 텍스처 한 변 = 2 × corner(논리) · 가운데 스트립은 2px 소스(균일 영역)를 늘린다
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

  // RGB(0~255) 틴트 9-slice — 셀 테두리(ring) · 범례 스와치 · 체크박스(fillTint)
  function txNineRgb(g, key, x, y, w, h, rgb, a) {
    return txNine(g, key, x, y, w, h, rgb[0] / 255, rgb[1] / 255, rgb[2] / 255, a === undefined ? 1 : a)
  }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error(logTag + label + ': ' + e)
      return undefined
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 그리기 도구
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return false
    var x0 = Math.round(Number(x) || 0)
    var y0 = Math.round(Number(y) || 0)
    g.fill(x0, y0, x0 + ww, y0 + hh, col)
    return true
  }

  function boxBorder(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }

  function mixColor(c1, c2, t) {
    var a1 = (c1 >> 24) & 0xFF
    var r1 = (c1 >> 16) & 0xFF
    var g1 = (c1 >> 8) & 0xFF
    var b1 = c1 & 0xFF
    var a2 = (c2 >> 24) & 0xFF
    var r2 = (c2 >> 16) & 0xFF
    var g2 = (c2 >> 8) & 0xFF
    var b2 = c2 & 0xFF
    var k = Math.max(0, Math.min(1, Number(t) || 0))
    var a = Math.round(a1 + (a2 - a1) * k)
    var r = Math.round(r1 + (r2 - r1) * k)
    var gg = Math.round(g1 + (g2 - g1) * k)
    var b = Math.round(b1 + (b2 - b1) * k)
    return ((a << 24) | (r << 16) | (gg << 8) | b) | 0
  }

  function vgrad(g, x, y, w, h, top, bot) {
    var hh = Math.round(Number(h) || 0)
    if (!(hh > 0)) return
    var step = 2
    for (var i = 0; i < hh; i += step) {
      var t = hh <= step ? 0 : i / hh
      var band = Math.min(step, hh - i)
      fillRect(g, x, y + i, w, band, mixColor(top, bot, t))
    }
  }

  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'

  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, s, x0, y0, (color | 0), sh)
        return
      }
    } catch (e0) {}
    try {
      g.drawString(font, s, x0, y0, (color | 0), sh)
      return
    } catch (e1) {}
    try { g.drawString(font, s, x0, y0, (color | 0)) } catch (e2) {}
  }

  var widthCache = {}
  var widthCacheCount = 0
  function strW(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    var v = widthCache[s]
    if (v !== undefined) return v
    var w = 0
    try { w = font.width(s) } catch (e) { w = s.length * 6 }
    if (widthCacheCount > 512) { widthCache = {}; widthCacheCount = 0 }
    widthCache[s] = w
    widthCacheCount++
    return w
  }

  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (maxW <= 0) return ''
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '..') > maxW) out = out.substring(0, out.length - 1)
    return out + '..'
  }

  function drawCenter(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(cx - strW(font, s) / 2), y, color, shadow)
  }

  function drawRight(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(right - strW(font, s)), y, color, shadow)
  }

  function drawScaled(g, font, text, x, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    try {
      g.pose().pushPose()
      g.pose().translate(x, y, 0)
      g.pose().scale(scale, scale, 1)
      drawStr(g, font, s, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      drawStr(g, font, s, x, y, color, shadow)
    }
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  function fmtNum(n) {
    var v = Math.floor(Number(n) || 0)
    if (v < 0) return '-' + fmtNum(-v)
    var s = String(v)
    var out = ''
    var c = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      c++
      if (c % 3 === 0 && i > 0) out = ',' + out
    }
    return out
  }

  // ══════════════════════════════════════════════════════════════
  // 상태
  // ══════════════════════════════════════════════════════════════
  var LAY = { k: 1, ox: 0, oy: 0 }
  var currentScreen = null
  var frameNow = 0
  var clickPool = []
  var clickCount = 0

  var st = {
    ready: 0,
    cx: 0, cz: 0, span: 15, spanIdx: 1,
    cols: null,          // 900색 int 배열
    claims: null,        // 225 char
    force: null,         // 225 char
    names: [], rels: [],
    claimed: 0, maxClaim: 0, forceCount: 0, maxForce: 0,
    bypass: 0, party: '', perms: [0, 0, 0, 0, 0],
    px: 0, pz: 0,
    have: false
  }
  var clickMode = 0      // 0 = 점령/해제 · 1 = 청크 로드
  var selection = {}
  var selectionCount = 0
  var hoverCell = -1
  var confirmKind = ''
  var msgText = ''
  var msgOk = true
  var msgAt = 0
  var busy = 0
  var lastStateAt = 0        // 마지막으로 서버 상태(chunk:open)를 받은 시각 — 응답 감시용
  var hbScreen = null
  var hbOpenedAt = 0
  var hbLastSent = 0

  function addClick(x, y, w, h, kind, id) {
    var a = clickPool[clickCount]
    if (!a) {
      a = { x: 0, y: 0, w: 0, h: 0, kind: '', id: '' }
      clickPool.push(a)
    }
    a.x = x; a.y = y; a.w = w; a.h = h; a.kind = kind; a.id = id || ''
    clickCount++
  }

  function notify(kindKey) {
    try {
      var ev = null
      if (McSoundEvents && McSimpleSound) {
        if (kindKey === 'click') ev = McSoundEvents.UI_BUTTON_CLICK
        else if (kindKey === 'ok') ev = McSoundEvents.NOTE_BLOCK_PLING
        else if (kindKey === 'err') ev = McSoundEvents.NOTE_BLOCK_BASS
        if (ev) {
          var inst = McSimpleSound.create(ev, 0.9, kindKey === 'err' ? 0.8 : 1.0)
          mc.getSoundManager().play(inst)
        }
      }
    } catch (e) {}
  }

  function sendAct(obj) {
    var p = mc.player
    if (!p) return
    var payload = {
      cx: st.cx, cz: st.cz, span: st.span
    }
    for (var k in obj) payload[k] = obj[k]
    try { p.sendData(CH.ACT, payload) } catch (e) {
      console.error(logTag + '요청 전송 실패: ' + e)
    }
  }

  function requestRefresh() {
    sendAct({ act: 'refresh' })
  }

  // ══════════════════════════════════════════════════════════════
  // 데이터 해석
  // ══════════════════════════════════════════════════════════════
  function dStr(d, key) {
    if (!d) return ''
    var v = ''
    try { v = String(d.getString(key)) } catch (e) { v = '' }
    if (v === 'null' || v === 'undefined') v = ''
    return v
  }

  function dNum(d, key) {
    if (!d) return 0
    var v = 0
    try { v = Number(d.getInt(key)) } catch (e0) {
      try { v = Number(d.getDouble(key)) } catch (e1) { v = 0 }
    }
    if (!isFinite(v)) v = 0
    return Math.floor(v)
  }

  function parseColors(hex) {
    var n = GN * GN * 4
    var out = new Array(n)
    var s = String(hex || '')
    for (var i = 0; i < n; i++) {
      var off = i * 6
      if (off + 6 > s.length) { out[i] = 0x5A6B58; continue }
      var v = parseInt(s.substring(off, off + 6), 16)
      if (!isFinite(v)) v = 0x5A6B58
      out[i] = v
    }
    return out
  }

  function applyData(d) {
    if (!d) return
    st.ready = dNum(d, 'ready')
    var span = dNum(d, 'span')
    if (span > 0) {
      st.span = span
      st.spanIdx = S.spanIndex(span)
    }
    st.cx = dNum(d, 'cx')
    st.cz = dNum(d, 'cz')
    var cols = dStr(d, 'cols')
    st.cols = parseColors(cols)
    st.claims = dStr(d, 'claims')
    st.force = dStr(d, 'force')
    var names = dStr(d, 'teams')
    var rels = dStr(d, 'rels')
    st.names = names ? names.split('|') : []
    st.rels = rels ? rels.split('|') : []
    st.claimed = dNum(d, 'claimed')
    st.maxClaim = dNum(d, 'maxClaim')
    st.forceCount = dNum(d, 'forceCount')
    st.maxForce = dNum(d, 'maxForce')
    st.bypass = dNum(d, 'bypass')
    st.party = dStr(d, 'party')
    var ps = dStr(d, 'perms')
    var parts = ps ? ps.split(',') : []
    for (var i = 0; i < 5; i++) st.perms[i] = parts.length > i ? (parseInt(parts[i], 10) || 0) : 0
    st.px = dNum(d, 'px')
    st.pz = dNum(d, 'pz')
    st.have = true
    busy = 0
    lastStateAt = Date.now()
    var m = dStr(d, 'msg')
    if (m) {
      msgText = m
      msgOk = dNum(d, 'msgOk') !== 0
      msgAt = Date.now()
      notify(msgOk ? 'ok' : 'err')
    }
  }

  function claimAt(i, j) {
    if (!st.claims) return '0'
    var k = j * GN + i
    if (k < 0 || k >= st.claims.length) return '0'
    return st.claims.charAt(k)
  }

  function forceAt(i, j) {
    if (!st.force) return '0'
    var k = j * GN + i
    if (k < 0 || k >= st.force.length) return '0'
    return st.force.charAt(k)
  }

  var B36 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'

  function relOf(ch) {
    if (!ch || ch === '0') return REL.NONE
    var idx = B36.indexOf(ch)
    if (idx <= 0) return REL.NONE
    var r = st.rels.length >= idx ? parseInt(st.rels[idx - 1], 10) : 3
    if (!isFinite(r) || r < 1 || r > 3) r = 3
    return r
  }

  function nameOf(ch) {
    if (!ch || ch === '0') return ''
    var idx = B36.indexOf(ch)
    if (idx <= 0 || st.names.length < idx) return ''
    return String(st.names[idx - 1] || '')
  }

  // ══════════════════════════════════════════════════════════════
  // 레이아웃 · 배치
  // ══════════════════════════════════════════════════════════════
  function layout(sw, sh) {
    var k = 1
    var availW = sw - 8
    var availH = sh - 8
    if (W > availW || H > availH) {
      k = Math.min(availW / W, availH / H)
      if (k < 0.5) k = 0.5
    }
    LAY.k = k
    LAY.ox = Math.round((sw - W * k) / 2)
    LAY.oy = Math.round((sh - H * k) / 2)
    return LAY
  }

  function gridX(i) { return L.GRID.x + i * CELL }
  function gridY(j) { return L.GRID.y + j * CELL }

  function permRowY(i) { return L.PERM_ROW0 + i * L.PERM_ROW_H }

  // 관전 모드·투명 상태면 청크 지도에 내 위치 표시를 그리지 않는다
  function isSelfHiddenOnMap() {
    var p = null
    var hidden = false
    try { p = mc ? mc.player : null } catch (e0) { p = null }
    if (!p) return false
    try { if (typeof p.isSpectator === 'function' && p.isSpectator()) hidden = true } catch (e1) { }
    try { if (!hidden && typeof p.isInvisible === 'function' && p.isInvisible()) hidden = true } catch (e2) { }
    return hidden
  }

  // 플레이어의 지도 위 위치 (GUI 좌표)
  function playerMapPos() {
    var px = st.px
    var pz = st.pz
    try {
      if (mc.player) {
        px = Number(mc.player.getX())
        pz = Number(mc.player.getZ())
      }
    } catch (e) {}
    var chunkF = px / 16
    var chunkFz = pz / 16
    var left = st.cx - st.span / 2
    var top = st.cz - st.span / 2
    var sx = L.GRID.x + (chunkF - left) * (GN * CELL / st.span)
    var sy = L.GRID.y + (chunkFz - top) * (GN * CELL / st.span)
    return { x: sx, y: sy }
  }

  // ══════════════════════════════════════════════════════════════
  // 창 · 헤더
  // ══════════════════════════════════════════════════════════════
  function drawWindow(g, font) {
    var ox = Math.round(-LAY.ox / LAY.k)
    var oy = Math.round(-LAY.oy / LAY.k)
    var overW = Math.round((LAY.ox / LAY.k) * 2 + W)
    var overH = Math.round((LAY.oy / LAY.k) * 2 + H)
    fillRect(g, ox, oy, overW, overH, C.dimScreen)
    // 드롭 섀도 (창 바깥 4px) — 없으면 옅은 fill
    if (!txNine(g, 'shadow9', -4, -4, W + 8, H + 8)) fillRect(g, 2, 3, W, H, C.shadow)
    // 옵시디언 유리 창 — 없으면 어두운 그라디언트 + 보더로 폴백
    if (!txNine(g, 'win9', 0, 0, W, H)) {
      vgrad(g, 0, 0, W, H, argb(0xE8, 14, 15, 18), argb(0xE8, 11, 12, 15))
      boxBorder(g, 0, 0, W, H, argb(0x38, 255, 255, 255))
      boxBorder(g, 1, 1, W - 2, H - 2, argb(0x10, 255, 255, 255))
    }
  }

  function serverLabel() {
    var s = ''
    try {
      var sd = mc.getCurrentServer()
      if (sd) s = String(sd.name)
    } catch (e) {}
    if (!s) s = mc.hasSingleplayerServer && mc.hasSingleplayerServer() ? '싱글 플레이' : '싱글 플레이'
    return s
  }

  // 헤더 칩 — 다크 글래스 알약 (점 색 = 상태)
  function drawChip(g, font, x, y, text, textCol, dotRgb, dotA) {
    var hasDot = dotRgb !== null && dotRgb !== undefined
    var w = strW(font, text) + 12 + (hasDot ? 7 : 0)
    if (!txNine(g, 'chip', x, y, w, 12)) {
      fillRect(g, x, y, w, 12, argb(0x0C, 255, 255, 255))
      boxBorder(g, x, y, w, 12, argb(0x2A, 255, 255, 255))
    }
    var tx0 = x + 6
    if (hasDot) {
      if (!txDot(g, x + 9, y + 6, 4.5, dotRgb[0], dotRgb[1], dotRgb[2], dotA === undefined ? 1 : dotA)) {
        fillRect(g, x + 7, y + 4, 4, 4, argb(255, dotRgb[0], dotRgb[1], dotRgb[2]))
      }
      tx0 = x + 13
    }
    drawStr(g, font, text, tx0, y + 2, textCol, false)
    return w
  }

  // 진행 막대 — 유리 홈(barTrack) + 스카이/골드 채움 + 칸 눈금
  function drawBar(g, font, x, y, label, value, cur, max, kind) {
    drawStr(g, font, label, x, y - 12, C.muted, false)
    drawRight(g, font, value, x + L.BAR1.w, y - 12, C.white, false)
    if (!txNine(g, 'barTrack', x, y, L.BAR1.w, L.BAR1.h)) {
      fillRect(g, x, y, L.BAR1.w, L.BAR1.h, argb(0xCC, 8, 9, 12))
      boxBorder(g, x, y, L.BAR1.w, L.BAR1.h, argb(0x24, 255, 255, 255))
    }
    var frac = 0
    if (max > 0) frac = cur / max
    if (frac < 0) frac = 0
    if (frac > 1) frac = 1
    var fw = Math.round(L.BAR1.w * frac)
    if (fw > 0) {
      var key = kind === 'gold' ? 'barGold' : 'barSky'
      if (!txNine(g, key, x, y, fw, L.BAR1.h)) {
        fillRect(g, x, y, fw, L.BAR1.h, kind === 'gold' ? C.gold : C.sky)
      }
    }
  }

  function drawHeader(g, font, mx, my) {
    // 아이콘 배지 — 어두운 유리 타일 + 스카이 글로우 + 지도 글리프
    var ib = L.ICON
    var icx = ib.x + ib.size / 2
    var icy = ib.y + ib.size / 2
    txGlow(g, icx, icy, 28, 28, RGB.sky[0], RGB.sky[1], RGB.sky[2], 0.20)
    if (!txNine(g, 'btnOff', ib.x, ib.y, ib.size, ib.size)) {
      fillRect(g, ib.x, ib.y, ib.size, ib.size, argb(0x0C, 255, 255, 255))
      boxBorder(g, ib.x, ib.y, ib.size, ib.size, argb(0x2A, 255, 255, 255))
    }
    if (!txIcon(g, 'map', icx, icy, 14, argb(255, 190, 231, 255), 1)) {
      drawCenter(g, font, 'M', icx, ib.y + 7, C.skyHi, false)
    }
    drawScaled(g, font, '영토 보호', L.TITLE.x, L.TITLE.y, 1.75, C.white, true)
    var titleW = strW(font, '영토 보호') * 1.75
    // 부제 '(FTB Chunks)' 는 0.85배 작은 캡션 — 오른쪽 '점령한 청크' 라벨(x=180)과 부딪히지 않게 줄인다
    drawScaled(g, font, '(FTB Chunks)', L.TITLE.x + titleW + 6, L.TITLE.y + 7, 0.85, C.sky, false)

    // 칩 줄
    var cx = L.TITLE.x
    var w1 = drawChip(g, font, cx, L.CHIPS_Y, '서버: ' + fitText(font, serverLabel(), 90), C.muted, null)
    cx += w1 + 4
    var partyText = st.party ? ('파티: ' + st.party) : '파티: 없음'
    var w2 = drawChip(g, font, cx, L.CHIPS_Y, fitText(font, partyText, 96), st.party ? C.skyHi : C.faint, null)
    cx += w2 + 4
    var guard = st.ready
      ? (st.bypass ? '보호: 관리자 우회' : '보호: 활성')
      : '보호: 모드 없음'
    drawChip(g, font, cx, L.CHIPS_Y, guard, st.ready ? (st.bypass ? C.gold : C.emerald) : C.red,
      st.ready ? (st.bypass ? RGB.gold : RGB.emerald) : RGB.red, 1)

    // 프로그레스 — 점령(스카이) · 포스 로드(골드)
    var maxC = st.maxClaim
    var maxF = st.maxForce
    drawBar(g, font, L.BAR1.x, L.BAR1.y, '점령한 청크', fmt2(st.claimed, maxC), st.claimed, maxC, 'sky')
    drawBar(g, font, L.BAR2.x, L.BAR2.y, '포스 로드', fmt2(st.forceCount, maxF), st.forceCount, maxF, 'gold')

    // 오른쪽 단추 (설정 · 도움말 · 닫기)
    drawIconBtn(g, font, L.BTN_GEAR, 'gear', mx, my, 'gear', RGB.muted, RGB.white, '')
    drawIconBtn(g, font, L.BTN_HELP, 'help', mx, my, 'help', RGB.muted, RGB.white, '')
    drawIconBtn(g, font, L.BTN_CLOSE, 'close', mx, my, 'close', RGB.redSoft, RGB.red, 'danger')
  }

  function fmt2(a, b) {
    if (b < 0) return fmtNum(a) + ' / ∞'
    return fmtNum(a) + ' / ' + fmtNum(b)
  }

  // 아이콘 단추 — 12px 유리 타일 + Phosphor 글리프 (hover 밝아짐 · 닫기는 레드 유리)
  function drawIconBtn(g, font, box, glyph, mx, my, kind, idleRgb, hovRgb, style) {
    var hov = hit(mx, my, box.x, box.y, box.w, box.h)
    var key = hov ? (style === 'danger' ? 'btnDangerHov' : 'btnHover') : 'btnOff'
    if (!txNine(g, key, box.x, box.y, box.w, box.h)) {
      fillRect(g, box.x, box.y, box.w, box.h, hov ? argb(0x18, 255, 255, 255) : argb(0x0A, 255, 255, 255))
      boxBorder(g, box.x, box.y, box.w, box.h, hov ? argb(0x4C, 255, 255, 255) : argb(0x1E, 255, 255, 255))
    }
    var col = hov ? hovRgb : idleRgb
    if (!txIcon(g, glyph, box.x + box.w / 2, box.y + box.h / 2, 8, argb(255, col[0], col[1], col[2]), 1)) {
      drawCenter(g, font, '·', box.x + box.w / 2, box.y + 2, C.muted, false)
    }
    addClick(box.x, box.y, box.w, box.h, kind, '')
  }

  // ══════════════════════════════════════════════════════════════
  // 지도 (15x15 청크) — 영토 색
  // ══════════════════════════════════════════════════════════════
  var showGrid = true
  var showHatch = true

  function cellColor(idx) {
    if (!st.cols) return argb(255, 0x5A, 0x6B, 0x58)
    var v = st.cols[idx]
    if (v === undefined || v === null) v = 0x5A6B58
    return argb(255, (v >> 16) & 0xFF, (v >> 8) & 0xFF, v & 0xFF)
  }

  // 영토 종류별 색 — 포스 로드(골드)가 있으면 골드, 아니면 관계별 (내=스카이 · 동맹=에메랄드 · 타인=로즈)
  function accentRgb(rel, fl) {
    if (fl) return RGB.goldHi
    if (rel === REL.MINE) return RGB.skyHi
    if (rel === REL.ALLY) return RGB.emeraldHi
    if (rel === REL.OTHER) return RGB.roseHi
    return null
  }

  function glowRgb(rel, fl) {
    if (fl) return RGB.gold
    if (rel === REL.MINE) return RGB.sky
    if (rel === REL.ALLY) return RGB.emerald
    if (rel === REL.OTHER) return RGB.rose
    return null
  }

  function washCol(rel, fl) {
    if (fl) return argb(0x4E, 240, 200, 120)
    if (rel === REL.MINE) return argb(0x52, 124, 200, 255)
    if (rel === REL.ALLY) return argb(0x48, 52, 211, 153)
    if (rel === REL.OTHER) return argb(0x40, 226, 152, 172)
    return 0
  }
  // ══════════════════════════════════════════════════════════════
  // FTB Chunks 지형 레이어 (방안 A — 픽셀 복사 → 우리 동적 텍스처 blit)
  // ══════════════════════════════════════════════════════════════
  //   ftb-chunks-neoforge-2101.1.25 바이트코드(javap)로 확인한 실제 구조:
  //     · FTBChunksClient.renderHud → updateMinimapIfNeeded(playerChunkX, playerChunkZ, dim, blur) 가
  //       240×240 GL 텍스처(minimapTextureId)를 채운다 — 15×15 청크 × 16px = 240px (1px = 1블록).
  //     · 그 원본은 MapRegion.getRenderedMapImage(): 구역(32×32청크 = 512블록)마다 512×512 RGBA NativeImage.
  //       RenderMapImageTask 가 지형을 그리고, FTB 는 그중 청크 자리 16×16 픽셀을 미니맵 텍스처에 upload 한다.
  //     · ChunkScreenPanel.drawBackground 는 minimapTextureId(GL id)를 RenderSystem.setShaderTexture 로
  //       직접 묶어 그린다.
  //   → 우리는 GL id 대신 MapRegion.getRenderedMapImage() 의 픽셀을 NativeImage.copyRect 로
  //     우리 240×240 NativeImage(DynamicTexture)에 복사해 바닐라 blit(ResourceLocation) 으로 그린다.
  //     (Map_Client_v1.js 의 Xaero 타일과 같은 방식 — 이 팩(Sodium/Iris/ImmediatelyFast)에서 GL id 직접 묶기는
  //      Missing Texture 가 떴던 전례가 있다. 또 FTB 미니맵 텍스처는 항상 '플레이어 중심' 고정이라
  //      이동·확대/축소가 자유로운 우리 지도에는 그대로 쓸 수 없다.)
  //   · FTB 클라이언트 지도 클래스가 없거나 텍스처를 못 만들면 조용히 꺼지고 서버 지형색 4분할 격자가 폴백이다.
  //   · FTB 지도에 아직 안 찍힌 칸은 픽셀 alpha 가 0(투명)이라 아래 폴백 지형이 그대로 비친다.
  var FT_SUB = 16                 // 칸(청크) 하나 = 16블록 = FTB 지도 16px
  var FT_SZ = GN * FT_SUB         // 240×240
  var FT_REFRESH_MS = 2500        // FTB 가 지형을 다시 그리는 속도에 맞춘 재복사 간격
  var FT_UP_GAP_MS = 50           // DynamicTexture.upload 최소 간격
  var FT_NI_CLS = null
  var FT_DT_CLS = null
  var FT_XZ_CLS = null
  var FT_DIM_CLS = null
  var FT = {
    ready: 0, fail: 0, ni: null, dt: null, rl: null,
    key: '', builtAt: 0, dirty: false, lastUpAt: 0, cells: 0, missing: 0
  }
  var ftXzCache = {}
  var ftXzCount = 0

  function ftbTerrainSetup() {
    if (FT.ready) return true
    if (FT.fail) return false
    try { FT_NI_CLS = Java.loadClass('com.mojang.blaze3d.platform.NativeImage') } catch (e0) { FT_NI_CLS = null }
    try { FT_DT_CLS = Java.loadClass('net.minecraft.client.renderer.texture.DynamicTexture') } catch (e1) { FT_DT_CLS = null }
    try { FT_XZ_CLS = Java.loadClass('dev.ftb.mods.ftblibrary.math.XZ') } catch (e2) { FT_XZ_CLS = null }
    try { FT_DIM_CLS = Java.loadClass('dev.ftb.mods.ftbchunks.client.map.MapDimension') } catch (e3) { FT_DIM_CLS = null }
    if (!FT_NI_CLS || !FT_DT_CLS || !FT_XZ_CLS || !FT_DIM_CLS) {
      FT.fail = 1
      console.info(logTag + 'FTB Chunks 지형 클래스를 찾지 못했습니다 → 서버 지형색 격자로 그립니다')
      return false
    }
    FT.ready = 1
    return true
  }

  function ftbTerrainEnsureTexture() {
    if (FT.rl) return true
    if (FT.fail) return false
    var ni = null
    var dt = null
    try {
      ni = new FT_NI_CLS(FT_SZ, FT_SZ, true)
      dt = new FT_DT_CLS(ni)
      var tm = mc.getTextureManager()
      var rl = null
      if (tm) rl = tm.register('chunk_ftb_map', dt)
      if (!rl) throw 'register 실패'
      FT.ni = ni
      FT.dt = dt
      FT.rl = rl
      return true
    } catch (eTex) {
      FT.fail = 1
      FT.rl = null
      console.error(logTag + 'FTB 지형 텍스처를 만들지 못했습니다 → 서버 지형색 격자로 그립니다: ' + eTex)
      try { if (dt && typeof dt.close === 'function') dt.close() } catch (eC1) {}
      try { if (ni && typeof ni.close === 'function') ni.close() } catch (eC2) {}
      return false
    }
  }

  // 구역(32청크) 좌표 → XZ 키 (자주 쓰는 키만 캐시)
  function ftbRegionXZ(rx, rz) {
    var k = rx + ',' + rz
    var v = ftXzCache[k]
    if (v) return v
    if (ftXzCount > 256) { ftXzCache = {}; ftXzCount = 0 }
    var xz = null
    try { xz = FT_XZ_CLS.of(rx, rz) } catch (e0) { xz = null }
    if (!xz) return null
    ftXzCache[k] = xz
    ftXzCount++
    return xz
  }

  // 보이는 15×15 칸의 지형을 FTB MapRegion.getRenderedMapImage()(512×512 RGBA)에서 복사한다
  function ftbTerrainRebuild(cx, cz, span, nowMs) {
    var dim = null
    try {
      var opt = FT_DIM_CLS.getCurrent()
      if (opt && opt.isPresent()) dim = opt.get()
    } catch (e0) { dim = null }
    if (!dim) { FT.cells = 0; ftMissingReset(); FT.builtAt = nowMs; FT.dirty = true; return }
    var regions = null
    try { regions = dim.getRegions() } catch (e1) { regions = null }
    try { FT.ni.fillRect(0, 0, FT_SZ, FT_SZ, 0) } catch (eClear) {}
    var cells = 0
    var missing = 0
    var i, j
    if (regions) {
      for (j = 0; j < GN; j++) {
        var czk = S.chunkOfCell(j, cz, span, GN)
        var rz = czk >> 5
        var lz = (czk & 31) * 16
        for (i = 0; i < GN; i++) {
          var cxk = S.chunkOfCell(i, cx, span, GN)
          var rx = cxk >> 5
          var region = null
          var xz = ftbRegionXZ(rx, rz)
          if (xz) { try { region = regions.get(xz) } catch (eR) { region = null } }
          if (!region) { missing++; continue }
          var img = null
          try { img = region.getRenderedMapImage() } catch (eImg) { img = null }
          if (!img) { missing++; continue }
          var lx = (cxk & 31) * 16
          var dx = i * FT_SUB
          var dz = j * FT_SUB
          var copied = false
          try {
            // NativeImage.copyRect(복사 받는 쪽, srcX, srcY, destX, destY, w, h, flipX, flipY)
            //   1.21.1 바이트코드: 수신자(this)에서 읽어 첫 인자 쪽으로 쓴다 → 구역 이미지가 수신자
            img.copyRect(FT.ni, lx, lz, dx, dz, FT_SUB, FT_SUB, false, false)
            copied = true
          } catch (eCp) { copied = false }
          if (!copied) {
            try {
              for (var yy = 0; yy < FT_SUB; yy++) {
                for (var xx = 0; xx < FT_SUB; xx++) {
                  FT.ni.setPixelRGBA(dx + xx, dz + yy, img.getPixelRGBA(lx + xx, lz + yy))
                }
              }
              copied = true
            } catch (eMan) { copied = false }
          }
          if (copied) cells++
          else missing++
        }
      }
    } else {
      missing = GN * GN
    }
    FT.cells = cells
    FT.missing = missing
    FT.builtAt = nowMs
    FT.dirty = true
  }

  function ftMissingReset() { FT.missing = GN * GN }

  // 지도 칸에 FTB 지형을 덧그린다 (칸 폴백 지형 위 · 점령 오버레이 아래)
  function drawFtbTerrain(g) {
    if (!ftbTerrainSetup()) return 0
    // 리소스 리로드(F3+T) 후에는 TextureManager 가 동적 텍스처를 닫아 버리므로 다시 만들어야 한다
    if (FT.rl) {
      var tm0 = null
      try { tm0 = mc.getTextureManager() } catch (eTm) { tm0 = null }
      if (tm0 && typeof tm0.getTexture === 'function') {
        var still = null
        try { still = tm0.getTexture(FT.rl) } catch (eGt) { still = null }
        if (!still) { FT.rl = null; FT.dt = null; FT.ni = null; FT.dirty = false; FT.builtAt = 0; FT.key = '' }
      }
    }
    if (!ftbTerrainEnsureTexture()) return 0
    var now = Date.now()
    var dimStr = ''
    try { dimStr = String(mc.level.dimension().location()) } catch (eD) { dimStr = '' }
    var key = st.cx + ',' + st.cz + ',' + st.span + ',' + dimStr
    if (key !== FT.key || (now - FT.builtAt) >= FT_REFRESH_MS) {
      FT.key = key
      try { ftbTerrainRebuild(st.cx, st.cz, st.span, now) } catch (eR) {
        FT.builtAt = now
        console.error(logTag + 'FTB 지형 복사 실패: ' + eR)
      }
    }
    if (FT.dirty && (now - FT.lastUpAt) >= FT_UP_GAP_MS) {
      try {
        FT.dt.upload()   // NativeImage → GL 텍스처 올리기 (DynamicTexture.upload)
        FT.dirty = false
        FT.lastUpAt = now
      } catch (eUp) {}
    }
    if (FT.cells <= 0) return 0
    var G = L.GRID
    if (rawBlit(g, FT.rl, G.x, G.y, gw, gw, 0, 0, FT_SZ, FT_SZ, FT_SZ, FT_SZ, 1, 1, 1, 1)) return FT.cells
    FT.fail = 1
    console.error(logTag + 'FTB 지형 blit 실패 → 서버 지형색 격자로 그립니다: ' + FT.rl)
    return 0
  }
  // 칸의 폴백 지형 — 서버가 보낸 4분할 지형색 (FTB 지형이 없거나 덮지 않은 곳에 보인다)
  function drawCellTerrain(g, i, j) {
    var x = gridX(i)
    var y = gridY(j)
    var b = (j * GN + i) * 4
    fillRect(g, x, y, 6, 6, cellColor(b))
    fillRect(g, x + 6, y, 5, 6, cellColor(b + 1))
    fillRect(g, x, y + 6, 6, 5, cellColor(b + 2))
    fillRect(g, x + 6, y + 6, 5, 5, cellColor(b + 3))
  }

  // 칸 위에 얹는 우리 표시 — 글로우 · 어두운 눌림 + 영토 틴트 · 빗금 · 링 · 글리프 · 선택 · 호버
  function drawCellOverlay(g, i, j, hovered, selected) {
    var x = gridX(i)
    var y = gridY(j)
    var ch = claimAt(i, j)
    var fl = forceAt(i, j) === '1'
    var rel = relOf(ch)
    var gl = glowRgb(rel, fl)
    var ac = accentRgb(rel, fl)
    var wash = washCol(rel, fl)
    if (gl) {
      txGlow(g, x + CELL / 2, y + CELL / 2, CELL + 9, CELL + 9, gl[0], gl[1], gl[2], 0.42)
      // 영토 칸은 지형을 어둡게 눌러 두고 유리 틴트를 얹는다
      fillRect(g, x, y, CELL, CELL, C.wash)
      fillRect(g, x, y, CELL, CELL, wash)
    }
    if (ac) {
      if (showHatch) txHatch(g, x, y, CELL, CELL, ac[0], ac[1], ac[2], fl ? 0.62 : 0.46)
      if (!txNineRgb(g, 'ring', x, y, CELL, CELL, ac, 1)) boxBorder(g, x, y, CELL, CELL, argb(255, ac[0], ac[1], ac[2]))
      var ic = 'user'
      var icrgb = [252, 224, 234]
      if (fl) { ic = 'anchor'; icrgb = [255, 238, 196] }
      else if (rel === REL.MINE) { ic = 'pin'; icrgb = [232, 246, 255] }
      else if (rel === REL.ALLY) { ic = 'flag'; icrgb = [196, 246, 224] }
      if (!txIcon(g, ic, x + CELL / 2, y + CELL / 2, 7, argb(255, icrgb[0], icrgb[1], icrgb[2]), 1)) {
        fillRect(g, x + 3, y + 3, 5, 5, argb(255, ac[0], ac[1], ac[2]))
      }
    }
    if (selected) {
      fillRect(g, x, y, CELL, CELL, argb(0x3D, 190, 231, 255))
      if (!txNineRgb(g, 'ring', x, y, CELL, CELL, RGB.skyHi, 1)) boxBorder(g, x, y, CELL, CELL, C.skyHi)
    }
    if (hovered) {
      if (!txNineRgb(g, 'ring', x, y, CELL, CELL, RGB.white, 0.92)) boxBorder(g, x, y, CELL, CELL, C.white)
    }
  }

  function drawMap(g, font, mx, my) {
    var G = L.GRID
    var gw = GN * CELL
    var MP = L.MAP
    // 왼쪽 지도 카드 — 반투명 옵시디언 유리 판
    if (!txNine(g, 'panel', MP.x, MP.y, MP.w, MP.h)) {
      fillRect(g, MP.x, MP.y, MP.w, MP.h, argb(0xD6, 13, 15, 19))
      boxBorder(g, MP.x, MP.y, MP.w, MP.h, argb(0x2E, 255, 255, 255))
    }
    // 지도 바탕 (지형이 없을 때)
    fillRect(g, G.x, G.y, gw, gw, (0xFF0E1116 | 0))
    hoverCell = -1
    var hoverI = -1
    var hoverJ = -1
    if (hit(mx, my, G.x, G.y, gw, gw)) {
      hoverI = Math.floor((mx - G.x) / CELL)
      hoverJ = Math.floor((my - G.y) / CELL)
      if (hoverI >= 0 && hoverI < GN && hoverJ >= 0 && hoverJ < GN) hoverCell = hoverJ * GN + hoverI
    }
    var i, j
    // 1) 칸 폴백 지형 (서버 지형색 4분할)
    for (j = 0; j < GN; j++) {
      for (i = 0; i < GN; i++) drawCellTerrain(g, i, j)
    }
    // 2) FTB Chunks 실제 지형 — 픽셀 복사한 동적 텍스처를 rawBlit 으로 덧그린다 (없는 칸은 투명 → 폴백이 보임)
    drawFtbTerrain(g)
    // 3) 다크 글래스 글레이즈 — 지형을 한 번 눌러 유리 톤으로 (옛 양피지 웜그레이즈 자리)
    fillRect(g, G.x, G.y, gw, gw, C.terrainDim)
    // 4) 우리 영토 표시 — 글로우 · 틴트 · 빗금 · 링 · 글리프 · 선택 · 호버
    for (j = 0; j < GN; j++) {
      for (i = 0; i < GN; i++) {
        var sel = false
        if (selectionCount > 0) {
          var cxk = S.chunkOfCell(i, st.cx, st.span, GN)
          var czk = S.chunkOfCell(j, st.cz, st.span, GN)
          sel = !!selection[cxk + ',' + czk]
        }
        drawCellOverlay(g, i, j, hoverI === i && hoverJ === j, sel)
      }
    }
    // 격자선 — 흰 11% 헤어라인
    if (showGrid) {
      for (i = 0; i <= GN; i++) fillRect(g, G.x + i * CELL, G.y, 1, gw, C.grid)
      for (j = 0; j <= GN; j++) fillRect(g, G.x, G.y + j * CELL, gw, 1, C.grid)
    }
    // 지도 테두리 — 1px 흰 24% 링
    if (!txNineRgb(g, 'ring', G.x, G.y, gw, gw, RGB.white, 0.24)) boxBorder(g, G.x, G.y, gw, gw, argb(0x3C, 255, 255, 255))

    // 축 라벨
    var half = st.span / 2
    var bx0 = Math.round((st.cx - half) * 16)
    var bx1 = Math.round((st.cx + half) * 16)
    var bz0 = Math.round((st.cz - half) * 16)
    var bz1 = Math.round((st.cz + half) * 16)
    drawRight(g, font, 'X: ' + bx0 + ' ~ ' + bx1, L.MAP.x + L.MAP.w - 6, L.TOOLS.y + 1, C.faint, false)
    drawStr(g, font, 'Z:', 12, G.y + 1, C.faint, false)
    drawStr(g, font, String(bz0), 12, G.y + 10, C.faint, false)
    drawStr(g, font, String(bz1), 12, G.y + gw - 10, C.faint, false)

    // 플레이어
    drawPlayerMark(g)
  }

  var lastArrow = -1
  function drawPlayerMark(g) {
    if (isSelfHiddenOnMap()) { lastArrow = -1; return }
    var p = playerMapPos()
    var inMap = p.x >= L.GRID.x - 2 && p.x <= L.GRID.x + GN * CELL + 2 && p.y >= L.GRID.y - 2 && p.y <= L.GRID.y + GN * CELL + 2
    if (!inMap) return
    var x = Math.round(p.x)
    var y = Math.round(p.y)
    // 어두운 유리 마커 타일 + 스카이 링 + 방향 화살표
    if (!txNineRgb(g, 'fillTint', x - 5, y - 5, 11, 11, [8, 11, 16], 0.92)) fillRect(g, x - 5, y - 5, 11, 11, argb(0xEA, 8, 11, 16))
    if (!txNineRgb(g, 'ring', x - 5, y - 5, 11, 11, RGB.skyHi, 0.92)) boxBorder(g, x - 5, y - 5, 11, 11, C.skyHi)
    var yaw = 0
    try { yaw = Number(mc.player.getYRot()) } catch (e) { yaw = 0 }
    var idx = Math.round((yaw + 180) / 45) % 8
    if (idx < 0) idx += 8
    lastArrow = idx
    if (!txArrow(g, idx, x, y, 7, 245, 247, 250, 1)) fillRect(g, x - 1, y - 2, 3, 5, C.white)
  }

  function drawTools(g, font, mx, my) {
    var t = L.TOOLS
    var gap = t.size + t.gap
    var defs = [
      { kind: 'zoomIn', glyph: 'plus', tip: '확대' },
      { kind: 'zoomOut', glyph: 'minus', tip: '축소' },
      { kind: 'refresh', glyph: 'refresh', tip: '새로고침' },
      { kind: 'locate', glyph: 'locate', tip: '내 위치' }
    ]
    for (var i = 0; i < defs.length; i++) {
      var d = defs[i]
      var x = t.x + i * gap
      var hov = hit(mx, my, x, t.y, t.size, t.size)
      if (hov) txGlow(g, x + t.size / 2, t.y + t.size / 2, 18, 18, RGB.sky[0], RGB.sky[1], RGB.sky[2], 0.26)
      if (!txNine(g, hov ? 'btnHover' : 'btnOff', x, t.y, t.size, t.size)) {
        fillRect(g, x, t.y, t.size, t.size, hov ? argb(0x18, 255, 255, 255) : argb(0x0A, 255, 255, 255))
        boxBorder(g, x, t.y, t.size, t.size, hov ? argb(0x4C, 255, 255, 255) : argb(0x1E, 255, 255, 255))
      }
      var col = hov ? RGB.skyHi : RGB.muted
      if (!txIcon(g, d.glyph, x + t.size / 2, t.y + t.size / 2, 8, argb(255, col[0], col[1], col[2]), 1)) {
        drawCenter(g, font, '.', x + t.size / 2, t.y + 2, C.muted, false)
      }
      addClick(x, t.y, t.size, t.size, d.kind, '')
    }
  }

  function drawLegend(g, font) {
    // 한 줄 범례 — 지도 카드 아래 남는 12px
    var y = L.MAP.y + L.MAP.h - 12
    var items = [
      { x: 16, rgb: RGB.sky, text: '내 영토' },
      { x: 70, rgb: RGB.gold, text: '포스 로드' },
      { x: 127, rgb: RGB.emerald, text: '동맹 영토' },
      { x: 180, rgb: RGB.rose, text: '타인 영토' }
    ]
    for (var i = 0; i < items.length; i++) {
      var it = items[i]
      if (!txNineRgb(g, 'fillTint', it.x, y + 1, 6, 6, it.rgb, 0.95)) {
        fillRect(g, it.x, y + 1, 6, 6, argb(255, it.rgb[0], it.rgb[1], it.rgb[2]))
      }
      drawStr(g, font, it.text, it.x + 9, y, C.muted, false)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 오른쪽 — 클릭 모드 · 파티 권한 · 영역 관리
  // ══════════════════════════════════════════════════════════════
  function drawPanelTitle(g, font, x, y, text) {
    if (!txNineRgb(g, 'fillTint', x, y + 2, 2, 9, RGB.sky, 0.95)) fillRect(g, x, y + 3, 2, 8, C.sky)
    drawStr(g, font, text, x + 6, y, C.white, false)
  }

  // 체크박스 — 9px 유리 칸 + 스카이 체크 글리프 (on) / 흐린 테두리 (off)
  function drawCheck(g, x, y, on) {
    var okFill = txNineRgb(g, 'fillTint', x, y, 9, 9, on ? RGB.sky : RGB.white, on ? 0.92 : 0.06)
    if (!okFill) fillRect(g, x, y, 9, 9, on ? C.sky : argb(0x10, 255, 255, 255))
    var okRing = txNineRgb(g, 'ring', x, y, 9, 9, on ? RGB.skyHi : RGB.white, on ? 1 : 0.26)
    if (!okRing) boxBorder(g, x, y, 9, 9, on ? C.skyHi : argb(0x44, 255, 255, 255))
    if (on) {
      if (!txIcon(g, 'check', x + 4.5, y + 4.5, 7, argb(255, 7, 24, 38), 1)) {
        fillRect(g, x + 2, y + 4, 2, 2, C.ink)
        fillRect(g, x + 4, y + 6, 4, 2, C.ink)
      }
    }
  }

  // 클릭 모드 단추 — 활성 = 스카이/골드 알약(어두운 글자) · 비활성 = 어두운 유리
  function drawModeBtn(g, font, x, y, w, h, active, accent, glyph, label, kindId, mx, my) {
    var hov = hit(mx, my, x, y, w, h)
    var key
    if (active) key = accent === 'gold' ? 'btnGold' : 'btnSky'
    else key = hov ? 'btnHover' : 'btnOff'
    var acc = accent === 'gold' ? RGB.gold : RGB.sky
    var accHi = accent === 'gold' ? RGB.goldHi : RGB.skyHi
    if (active && hov) txGlow(g, x + 18, y + h / 2, 30, 22, acc[0], acc[1], acc[2], 0.30)
    if (!txNine(g, key, x, y, w, h)) {
      fillRect(g, x, y, w, h, active ? argb(255, acc[0], acc[1], acc[2]) : argb(0x10, 255, 255, 255))
      boxBorder(g, x, y, w, h, active ? argb(255, accHi[0], accHi[1], accHi[2]) : argb(0x2A, 255, 255, 255))
    }
    var ink = accent === 'gold' ? RGB.inkGold : RGB.ink
    var gcol = active ? ink : (hov ? accHi : acc)
    if (!txIcon(g, glyph, x + 10, y + h / 2, 9, argb(255, gcol[0], gcol[1], gcol[2]), 1)) {
      fillRect(g, x + 6, y + 5, 6, 6, active ? argb(255, ink[0], ink[1], ink[2]) : argb(255, acc[0], acc[1], acc[2]))
    }
    var col = active ? argb(255, ink[0], ink[1], ink[2]) : (hov ? C.white : C.muted)
    drawStr(g, font, fitText(font, label, w - 32), x + 17, y + Math.round((h - 8) / 2), col, false)
    if (active) {
      // 선택 표시 — 라디오 점
      var rx = x + w - 9
      var ry = y + h / 2
      if (!txDot(g, rx, ry, 6.5, ink[0], ink[1], ink[2], 0.38)) fillRect(g, rx - 3, ry - 3, 6, 6, argb(0x50, ink[0], ink[1], ink[2]))
      if (!txDot(g, rx, ry, 3.4, ink[0], ink[1], ink[2], 0.96)) fillRect(g, rx - 1, ry - 1, 3, 3, argb(255, ink[0], ink[1], ink[2]))
    }
    addClick(x, y, w, h, 'mode', kindId)
  }

  function drawClickPanel(g, font, mx, my) {
    var p = L.CLICK
    if (!txNine(g, 'panel', p.x, p.y, p.w, p.h)) {
      fillRect(g, p.x, p.y, p.w, p.h, argb(0xD6, 13, 15, 19))
      boxBorder(g, p.x, p.y, p.w, p.h, argb(0x2E, 255, 255, 255))
    }
    drawPanelTitle(g, font, p.x + 10, p.y + 6, '클릭 모드 선택')
    var b = L.CLICK_BTN
    drawModeBtn(g, font, b.x, b.y1, b.w, b.h, clickMode === 0, 'sky', 'pin', '클릭: 점령 / 해제', '0', mx, my)
    drawModeBtn(g, font, b.x, b.y2, b.w, b.h, clickMode === 1, 'gold', 'anchor', 'Shift+클릭: 청크 로드', '1', mx, my)
    var ry = b.rowY
    if (selectionCount > 0) {
      drawStr(g, font, '선택 ' + selectionCount + '칸', p.x + 10, ry + 3, C.skyHi, false)
      var bx = p.x + 74
      drawSmallBtn(g, font, bx, ry, 36, 14, '점령', 'sel_claim', mx, my, 'sky')
      drawSmallBtn(g, font, bx + 39, ry, 36, 14, '해제', 'sel_unclaim', mx, my, 'gold')
      drawSmallBtn(g, font, bx + 78, ry, 30, 14, '취소', 'sel_clear', mx, my, 'neutral')
    } else {
      if (!txNine(g, 'chip', p.x + 10, ry, p.w - 20, 14)) {
        fillRect(g, p.x + 10, ry, p.w - 20, 14, argb(0x0C, 255, 255, 255))
      }
      drawStr(g, font, 'Ctrl+클릭: 다중 선택 (영역 지정)', p.x + 15, ry + 3, C.faint, false)
    }
  }

  // 작은 단추 — style: 'sky' | 'gold' | 'danger' | 'neutral'
  function drawSmallBtn(g, font, x, y, w, h, label, kind, mx, my, style) {
    var hov = hit(mx, my, x, y, w, h)
    var key
    if (style === 'sky') key = hov ? 'btnSkyHov' : 'btnSky'
    else if (style === 'gold') key = hov ? 'btnGoldHov' : 'btnGold'
    else if (style === 'danger') key = hov ? 'btnDangerHov' : 'btnDanger'
    else key = hov ? 'btnHover' : 'btnOff'
    if (!txNine(g, key, x, y, w, h)) {
      fillRect(g, x, y, w, h, argb(0x14, 255, 255, 255))
      boxBorder(g, x, y, w, h, argb(0x3C, 255, 255, 255))
    }
    var col
    if (style === 'sky') col = argb(255, RGB.ink[0], RGB.ink[1], RGB.ink[2])
    else if (style === 'gold') col = argb(255, RGB.inkGold[0], RGB.inkGold[1], RGB.inkGold[2])
    else if (style === 'danger') col = hov ? C.redSoft : C.red
    else col = hov ? C.white : C.muted
    var tw = strW(font, label)
    if (tw > w - 8 && tw > 0) {
      // 단추 폭보다 긴 글자는 살짝 줄여 가운데 — 양쪽 4px 여백 확보
      var ks = (w - 8) / tw
      drawScaled(g, font, label, x + (w - tw * ks) / 2, y + (h - 8 * ks) / 2, ks, col, false)
    } else {
      drawCenter(g, font, label, x + w / 2, y + Math.round((h - 8) / 2), col, false)
    }
    addClick(x, y, w, h, kind, '')
  }

  function drawPermPanel(g, font, mx, my) {
    var p = L.PERM
    if (!txNine(g, 'panel', p.x, p.y, p.w, p.h)) {
      fillRect(g, p.x, p.y, p.w, p.h, argb(0xD6, 13, 15, 19))
      boxBorder(g, p.x, p.y, p.w, p.h, argb(0x2E, 255, 255, 255))
    }
    drawPanelTitle(g, font, p.x + 10, p.y + 6, '파티 권한 설정')
    for (var i = 0; i < S.PERMS.length; i++) {
      var def = S.PERMS[i]
      var y = permRowY(i)
      var idx = st.perms[i]
      var on = i === 4 ? (idx >= 2) : (idx >= 1)
      var hov = hit(mx, my, p.x + 6, y - 2, p.w - 12, L.PERM_ROW_H - 1)
      if (hov) fillRect(g, p.x + 6, y - 2, p.w - 12, L.PERM_ROW_H - 1, C.rowHov)
      drawCheck(g, p.x + 8, y + 1, on)
      drawStr(g, font, fitText(font, def.label, 108), p.x + 22, y + 1, on ? C.white : C.muted, false)
      var tag = i === 4 ? (on ? '허용' : '파티원만') : S.privacyName(idx)
      var tagCol = i === 4 ? (on ? C.gold : C.faint) : (idx === 2 ? C.skyHi : (idx === 1 ? C.muted : C.faint))
      drawRight(g, font, tag, p.x + p.w - 10, y + 1, tagCol, false)
      if (i < S.PERMS.length - 1) fillRect(g, p.x + 8, y + 11, p.w - 16, 1, C.hair)
      addClick(p.x + 6, y - 2, p.w - 12, L.PERM_ROW_H - 1, 'perm', def.id)
    }
  }

  function drawAreaPanel(g, font, mx, my) {
    var p = L.AREA
    if (!txNine(g, 'panel', p.x, p.y, p.w, p.h)) {
      fillRect(g, p.x, p.y, p.w, p.h, argb(0xD6, 13, 15, 19))
      boxBorder(g, p.x, p.y, p.w, p.h, argb(0x2E, 255, 255, 255))
    }
    drawPanelTitle(g, font, p.x + 10, p.y + 3, '영역 관리')
    drawRight(g, font, '실수 방지 · 확인 창', p.x + p.w - 10, p.y + 3, C.faint, false)
    var b = L.AREA_BTN
    drawSmallBtn(g, font, b.x1, b.y, b.w, b.h, '모든 청크 점령 해제', 'area_unclaim', mx, my, 'danger')
    drawSmallBtn(g, font, b.x2, b.y, b.w, b.h, '청크 로드 해제', 'area_unload', mx, my, 'danger')
  }

  // ══════════════════════════════════════════════════════════════
  // 툴팁 · 안내창 · 토스트
  // ══════════════════════════════════════════════════════════════
  var TOOLTIP_Z = 400
  var MODAL_Z = 600

  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    if (!lines || lines.length === 0) return
    var maxW = 0
    var i
    for (i = 0; i < lines.length; i++) {
      var w = strW(font, String(lines[i].text))
      if (w > maxW) maxW = w
    }
    var boxW = maxW + 10
    var boxH = lines.length * 10 + 6
    var tx = mx + 8
    var ty = my - 6
    if (tx + boxW > sw - 4) tx = mx - boxW - 8
    if (tx < 4) tx = 4
    if (ty + boxH > sh - 4) ty = sh - boxH - 4
    if (ty < 4) ty = 4
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, TOOLTIP_Z)
    } catch (eZ) {
      if (pushed) { try { g.pose().popPose() } catch (eZ2) {} }
      pushed = false
    }
    try {
      fillRect(g, tx - 1, ty - 1, boxW + 2, boxH + 2, C.shadow)
      if (!txNine(g, 'tipBg', tx, ty, boxW, boxH)) {
        vgrad(g, tx, ty, boxW, boxH, argb(0xF7, 10, 11, 15), argb(0xF7, 10, 11, 15))
        boxBorder(g, tx, ty, boxW, boxH, argb(0x4C, 255, 255, 255))
      }
      for (var j = 0; j < lines.length; j++) {
        drawStr(g, font, String(lines[j].text), tx + 5, ty + 4 + j * 10, (lines[j].color | 0), false)
      }
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
  }

  function hoverLines() {
    var out = []
    if (hoverCell < 0) return out
    var i = hoverCell % GN
    var j = Math.floor(hoverCell / GN)
    var cxk = S.chunkOfCell(i, st.cx, st.span, GN)
    var czk = S.chunkOfCell(j, st.cz, st.span, GN)
    out.push({ text: '청크 ' + cxk + ', ' + czk, color: C.white })
    var ch = claimAt(i, j)
    var rel = relOf(ch)
    var fl = forceAt(i, j) === '1'
    if (rel === REL.NONE) out.push({ text: '미점령 청크', color: C.faint })
    else if (rel === REL.MINE) out.push({ text: '내 영토', color: C.skyHi })
    else if (rel === REL.ALLY) out.push({ text: '동맹: ' + (nameOf(ch) || '?'), color: C.emeraldHi })
    else out.push({ text: '타인: ' + (nameOf(ch) || '?'), color: C.rose })
    if (fl) out.push({ text: '포스 로드 중', color: C.goldHi })
    if (selectionCount > 0) out.push({ text: 'Ctrl+클릭: 선택에 추가/제외', color: C.faint })
    else if (rel === REL.MINE) out.push({ text: '클릭: 영토 해제 · Shift: 로드 해제', color: C.faint })
    else if (rel === REL.NONE) out.push({ text: '클릭: 점령 · Shift: 로드', color: C.faint })
    else out.push({ text: '다른 팀 영토는 점령할 수 없습니다', color: C.faint })
    return out
  }

  function modalBox() {
    return { x: Math.round((W - 240) / 2), y: Math.round((H - 96) / 2), w: 240, h: 96 }
  }

  function drawModal(g, font, mx, my) {
    if (!modal) return
    var b = modalBox()
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, MODAL_Z)
    } catch (eZ) {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
      pushed = false
    }
    try {
      // 딤 — 창이 놓인 논리 화면 전체를 정확히 덮는다 (좁은 화면에서도 화면 밖으로 안 나감)
      var dx0 = -LAY.ox / LAY.k
      var dy0 = -LAY.oy / LAY.k
      fillRect(g, dx0, dy0, W + LAY.ox / LAY.k * 2, H + LAY.oy / LAY.k * 2, C.scrim)
      if (!txNine(g, 'modalBg', b.x, b.y, b.w, b.h)) {
        vgrad(g, b.x, b.y, b.w, b.h, argb(0xF6, 12, 13, 17), argb(0xF6, 12, 13, 17))
        boxBorder(g, b.x, b.y, b.w, b.h, argb(0x40, 255, 255, 255))
      }
      if (modal === 'unclaim_all' || modal === 'unload_all') {
        drawStr(g, font, modal === 'unclaim_all' ? '모든 청크 점령 해제' : '청크 로드 전체 해제', b.x + 14, b.y + 10, C.white, true)
        drawStr(g, font, '이 작업은 되돌릴 수 없습니다.', b.x + 14, b.y + 26, C.muted, false)
        drawStr(g, font, modal === 'unclaim_all'
          ? '점령한 청크 ' + fmtNum(st.claimed) + '개를 모두 해제할까요?'
          : '포스 로드 ' + fmtNum(st.forceCount) + '개를 모두 해제할까요?', b.x + 14, b.y + 38, C.redSoft, false)
        drawSmallBtn(g, font, b.x + 60, b.y + b.h - 26, 56, 16, '취소', 'modal_no', mx, my, 'neutral')
        drawSmallBtn(g, font, b.x + 124, b.y + b.h - 26, 56, 16, '해제', 'modal_yes', mx, my, 'danger')
        return
      }
      if (modal === 'help') {
        drawStr(g, font, '조작 방법', b.x + 14, b.y + 8, C.white, true)
        var lines = [
          '클릭 — 점령 / 해제',
          'Shift+클릭 — 청크 로드 / 해제',
          'Ctrl+클릭 — 여러 칸 선택 후 한꺼번에',
          '휠 — 확대 / 축소 · 우클릭 끌기 — 지도 이동',
          'R — 새로고침 · ESC — 닫기'
        ]
        for (var i = 0; i < lines.length; i++) drawStr(g, font, lines[i], b.x + 14, b.y + 22 + i * 11, C.muted, false)
        drawSmallBtn(g, font, b.x + b.w - 68, b.y + b.h - 24, 56, 16, '닫기', 'modal_no', mx, my, 'neutral')
        return
      }
      if (modal === 'settings') {
        drawStr(g, font, '지도 설정', b.x + 14, b.y + 8, C.white, true)
        var o1 = showGrid
        var o2 = showHatch
        drawCheck(g, b.x + 14, b.y + 24, o1)
        drawStr(g, font, '격자선 표시', b.x + 28, b.y + 24, o1 ? C.white : C.muted, false)
        addClick(b.x + 12, b.y + 22, 90, 12, 'set_grid', '')
        drawCheck(g, b.x + 14, b.y + 38, o2)
        drawStr(g, font, '영토 빗금 표시', b.x + 28, b.y + 38, o2 ? C.white : C.muted, false)
        addClick(b.x + 12, b.y + 36, 90, 12, 'set_hatch', '')
        drawStr(g, font, '설정은 이번 접속에만 적용됩니다', b.x + 14, b.y + 56, C.faint, false)
        drawSmallBtn(g, font, b.x + b.w - 68, b.y + b.h - 24, 56, 16, '닫기', 'modal_no', mx, my, 'neutral')
        return
      }
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (eP2) {} }
    }
  }

  var modal = ''

  function drawToast(g, font) {
    if (!msgText) return
    var age = Date.now() - msgAt
    if (age > 4200) return
    var rgb = msgOk ? RGB.sky : RGB.red
    var text = fitText(font, msgText, 300)
    var w = strW(font, text) + 22
    var x = Math.round((W - w) / 2)
    var y = H - 19
    fillRect(g, x + 1, y + 2, w, 14, C.shadow)
    if (!txNine(g, 'chip', x, y, w, 14)) {
      fillRect(g, x, y, w, 14, argb(0x0C, 255, 255, 255))
      boxBorder(g, x, y, w, 14, argb(0x2A, 255, 255, 255))
    }
    if (!txDot(g, x + 9, y + 7, 4.5, rgb[0], rgb[1], rgb[2], 1)) {
      fillRect(g, x + 7, y + 5, 4, 4, argb(255, rgb[0], rgb[1], rgb[2]))
    }
    drawStr(g, font, text, x + 15, y + 3, msgOk ? C.white : C.redSoft, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 조작
  // ══════════════════════════════════════════════════════════════
  function hasShift() {
    try { return !!McScreen.hasShiftDown() } catch (e) { return false }
  }

  function hasCtrl() {
    try { return !!McScreen.hasControlDown() } catch (e) { return false }
  }

  function clampSpanIdx(idx) {
    return S.clampInt(idx, 0, S.SPANS.length - 1)
  }

  function setSpan(idx) {
    st.spanIdx = clampSpanIdx(idx)
    st.span = S.spanOf(st.spanIdx)
    notify('click')
    requestRefresh()
  }

  function locateMe() {
    try {
      st.cx = Math.floor(Number(mc.player.getX()) / 16)
      st.cz = Math.floor(Number(mc.player.getZ()) / 16)
    } catch (e) {}
    notify('click')
    requestRefresh()
  }

  function toggleSelection(cxk, czk) {
    var key = cxk + ',' + czk
    if (selection[key]) {
      delete selection[key]
      selectionCount--
    } else {
      selection[key] = 1
      selectionCount++
    }
    if (selectionCount < 0) selectionCount = 0
    notify('click')
  }

  function clearSelection() {
    selection = {}
    selectionCount = 0
  }

  function sendSelection(mode) {
    if (selectionCount <= 0) return
    var parts = []
    for (var key in selection) parts.push(key)
    sendAct({ act: 'batch', mode: mode, cells: parts.join(';') })
    clearSelection()
    notify('click')
  }

  function clickCell(cxk, czk, shift) {
    var i = S.cellOfChunk(cxk, st.cx, st.span, GN)
    var j = S.cellOfChunk(czk, st.cz, st.span, GN)
    var ch = claimAt(i, j)
    var rel = relOf(ch)
    var fl = forceAt(i, j) === '1'
    var forceMode = shift || clickMode === 1
    if (forceMode) {
      if (fl) sendAct({ act: 'unforceload', x: cxk, z: czk })
      else {
        if (rel === REL.NONE || rel !== REL.MINE) {
          // 포스 로드는 먼저 점령이 필요하다 (FTB 규칙)
          if (rel === REL.NONE) {
            sendAct({ act: 'claim', x: cxk, z: czk })
            return
          }
          if (rel !== REL.MINE) {
            msgText = '다른 팀 영토는 로드할 수 없습니다.'
            msgOk = false
            msgAt = Date.now()
            notify('err')
            return
          }
        }
        sendAct({ act: 'forceload', x: cxk, z: czk })
      }
      return
    }
    if (rel === REL.NONE) sendAct({ act: 'claim', x: cxk, z: czk })
    else if (rel === REL.MINE) sendAct({ act: 'unclaim', x: cxk, z: czk })
    else {
      msgText = '다른 팀 영토는 점령할 수 없습니다.'
      msgOk = false
      msgAt = Date.now()
      notify('err')
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 화면
  // ══════════════════════════════════════════════════════════════
  var drag = { on: false, x: 0, y: 0, accX: 0, accY: 0 }

  function drawAll(g, mx, my, sw, sh) {
    var font = mc.font
    clickCount = 0
    frameNow = Date.now()
    drawWindow(g, font)
    drawHeader(g, font, mx, my)
    drawMap(g, font, mx, my)
    drawTools(g, font, mx, my)
    drawLegend(g, font)
    drawClickPanel(g, font, mx, my)
    drawPermPanel(g, font, mx, my)
    drawAreaPanel(g, font, mx, my)
    if (modal) drawModal(g, font, mx, my)
    else if (hoverCell >= 0 && !drag.on) drawTooltip(g, font, mx, my, sw, sh, hoverLines())
    drawToast(g, font)
  }

  function makeScreen() {
    // ⚠ 세 번째 인자(제목 Component)는 반드시 필요하다.
    //   1.21.1 의 Screen 생성자는 Screen(Component) 하나뿐이라, JavaAdapter 를 2인자로 부르면
    //   어댑터의 (Scriptable, Context) 생성자가 없어 NoSuchMethodException 이 나고 화면이 열리지 않는다.
    //   (다른 화면들도 모두 }, Text.of('...') 로 제목을 넘긴다.)
    return new JavaAdapter(McScreen, {
      init() { this.super$init() },

      render(g, mx, my, pt) {
        try { this.super$renderBackground(g, mx, my, pt) } catch (e0) {}
        var L2 = layout(this.width, this.height)
        var vmx = (mx - L2.ox) / L2.k
        var vmy = (my - L2.oy) / L2.k
        try {
          g.pose().pushPose()
          g.pose().translate(L2.ox, L2.oy, 0)
          if (L2.k !== 1) g.pose().scale(L2.k, L2.k, 1)
        } catch (eP) {}
        try {
          drawAll(g, vmx, vmy, this.width / L2.k, this.height / L2.k)
        } catch (eD) {
          console.error(logTag + '그리기 오류: ' + eD)
        }
        try { g.pose().popPose() } catch (ePop) {}
      },

      mouseClicked(mx, my, button) {
        try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eS) {}
        var L2 = layout(this.width, this.height)
        var vx = (mx - L2.ox) / L2.k
        var vy = (my - L2.oy) / L2.k
        if (modal) {
          var b = modalBox()
          for (var m = clickCount - 1; m >= 0; m--) {
            var am = clickPool[m]
            if (!hit(vx, vy, am.x, am.y, am.w, am.h)) continue
            if (am.kind === 'modal_yes') {
              var k = modal
              modal = ''
              if (k === 'unclaim_all') sendAct({ act: 'unclaim_all' })
              else if (k === 'unload_all') sendAct({ act: 'unload_all' })
              notify('click')
              return true
            }
            if (am.kind === 'modal_no') { modal = ''; notify('click'); return true }
            if (am.kind === 'set_grid') { showGrid = !showGrid; notify('click'); return true }
            if (am.kind === 'set_hatch') { showHatch = !showHatch; notify('click'); return true }
            return true
          }
          if (hit(vx, vy, b.x, b.y, b.w, b.h)) return true
          modal = ''
          return true
        }
        if (button === 1) {
          // 우클릭 끌기 — 지도 이동
          if (hit(vx, vy, L.GRID.x, L.GRID.y, GN * CELL, GN * CELL)) {
            drag.on = true
            drag.x = vx
            drag.y = vy
            drag.accX = 0
            drag.accY = 0
            return true
          }
          return false
        }
        if (button !== 0) return false
        for (var i = clickCount - 1; i >= 0; i--) {
          var a = clickPool[i]
          if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
          if (a.kind === 'close') { closeScreen(); return true }
          if (a.kind === 'gear') { modal = 'settings'; notify('click'); return true }
          if (a.kind === 'help') { modal = 'help'; notify('click'); return true }
          if (a.kind === 'zoomIn') { setSpan(st.spanIdx + 1); return true }
          if (a.kind === 'zoomOut') { setSpan(st.spanIdx - 1); return true }
          if (a.kind === 'refresh') { notify('click'); requestRefresh(); return true }
          if (a.kind === 'locate') { locateMe(); return true }
          if (a.kind === 'mode') { clickMode = a.id === '1' ? 1 : 0; notify('click'); return true }
          if (a.kind === 'perm') {
            var pi = permIndexById(a.id)
            var cur = st.perms[pi]
            var on = 0
            if (pi === 4) on = cur >= 2 ? 0 : 1
            else on = cur >= 1 ? 0 : 1
            if (a.id === 'guest') sendAct({ act: 'guest', on: on })
            else sendAct({ act: 'perm', id: a.id, on: on })
            notify('click')
            return true
          }
          if (a.kind === 'area_unclaim') { modal = 'unclaim_all'; notify('click'); return true }
          if (a.kind === 'area_unload') { modal = 'unload_all'; notify('click'); return true }
          if (a.kind === 'sel_claim') { sendSelection('claim'); return true }
          if (a.kind === 'sel_unclaim') { sendSelection('unclaim'); return true }
          if (a.kind === 'sel_clear') { clearSelection(); notify('click'); return true }
          if (a.kind === 'cell') {
            var xy = a.id.split(',')
            var cxk = parseInt(xy[0], 10)
            var czk = parseInt(xy[1], 10)
            if (!isFinite(cxk) || !isFinite(czk)) return true
            if (hasCtrl()) { toggleSelection(cxk, czk); return true }
            clickCell(cxk, czk, hasShift())
            return true
          }
          return true
        }
        // 셀 클릭 (등록된 영역이 없을 때를 대비해 좌표로 직접 판정)
        if (hit(vx, vy, L.GRID.x, L.GRID.y, GN * CELL, GN * CELL)) {
          var ci = Math.floor((vx - L.GRID.x) / CELL)
          var cj = Math.floor((vy - L.GRID.y) / CELL)
          var cx2 = S.chunkOfCell(ci, st.cx, st.span, GN)
          var cz2 = S.chunkOfCell(cj, st.cz, st.span, GN)
          if (hasCtrl()) { toggleSelection(cx2, cz2); return true }
          clickCell(cx2, cz2, hasShift())
          return true
        }
        return false
      },

      mouseReleased(mx, my, button) {
        if (drag.on && button === 1) {
          drag.on = false
          if (drag.accX !== 0 || drag.accY !== 0) {
            var perPx = st.span / (GN * CELL)
            st.cx = Math.round(st.cx - drag.accX * perPx)
            st.cz = Math.round(st.cz - drag.accY * perPx)
            notify('click')
            requestRefresh()
          }
          return true
        }
        try { return this.super$mouseReleased(mx, my, button) } catch (e) { return false }
      },

      mouseDragged(mx, my, button, dx, dy) {
        if (drag.on) {
          var L2 = layout(this.width, this.height)
          var vx = (mx - L2.ox) / L2.k
          var vy = (my - L2.oy) / L2.k
          drag.accX += (vx - drag.x)
          drag.accY += (vy - drag.y)
          drag.x = vx
          drag.y = vy
          return true
        }
        try { return this.super$mouseDragged(mx, my, button, dx, dy) } catch (e) { return false }
      },

      mouseScrolled(mx, my, sx, sy) {
        var L2 = layout(this.width, this.height)
        var vx = (mx - L2.ox) / L2.k
        var vy = (my - L2.oy) / L2.k
        if (!hit(vx, vy, L.GRID.x, L.GRID.y, GN * CELL, GN * CELL)) {
          try { return this.super$mouseScrolled(mx, my, sx, sy) } catch (e) { return false }
        }
        if (sy > 0) setSpan(st.spanIdx - 1)
        else if (sy < 0) setSpan(st.spanIdx + 1)
        return true
      },

      keyPressed(key, sc, mods) {
        try { if (this.super$keyPressed(key, sc, mods)) return true } catch (e) {}
        if (key === 82) { requestRefresh(); return true }
        if (key === 61 || key === 334) { setSpan(st.spanIdx + 1); return true }
        if (key === 45 || key === 333) { setSpan(st.spanIdx - 1); return true }
        return false
      },

      isPauseScreen() { return false },

      onClose() {
        // 바닐라 Screen.onClose 는 mc.setScreen(null) 로 창을 닫는다 — 여기서 currentScreen 만
        // 비우면 ESC(keyCode 256)를 눌러도 화면이 그대로 남는다. 바닐라 닫기를 그대로 부른다.
        currentScreen = null
        try { this.super$onClose() } catch (eC) { try { mc.setScreen(null) } catch (eC2) {} }
      },

      removed() {
        if (currentScreen === this) currentScreen = null
      }
    }, Text.of('영토 보호'))
  }

  function permIndexById(id) {
    for (var i = 0; i < S.PERMS.length; i++) if (S.PERMS[i].id === id) return i
    return 0
  }

  function openScreen() {
    if (!st.have) {
      try {
        st.cx = Math.floor(Number(mc.player.getX()) / 16)
        st.cz = Math.floor(Number(mc.player.getZ()) / 16)
      } catch (e) {}
    }
    var scr = makeScreen()
    currentScreen = scr
    try { mc.setScreen(scr) } catch (e) {
      console.error(logTag + '화면 열기 실패: ' + e)
      currentScreen = null
    }
  }

  function closeScreen() {
    notify('click')
    try { mc.setScreen(null) } catch (e) {}
    currentScreen = null
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived(CH.OPEN, event => safe('open', () => {
    var d = event.data
    var wantOpen = dNum(d, 'open') === 1
    applyData(d)
    if (wantOpen) {
      if (currentScreen && mc.screen === currentScreen) return
      openScreen()
    }
  }))

  // ══════════════════════════════════════════════════════════════
  // FTB Chunks 기본 점유 화면(ChunkScreen) 연결 — T 키
  // ══════════════════════════════════════════════════════════════
  //   T 키를 누르면 우리 커스텀 창이 아니라 FTB Chunks 의 기본 청크 점유 화면을 그대로 연다.
  //   · 예전에는 ScreenEvent$Opening 에서 ChunkScreen(ScreenWrapper) 열기를 가로채 취소하고
  //     우리 창을 띄웠지만, 이제 그 가드를 두지 않는다 — FTB 키매핑(key.ftbchunks.claim_manager = T,
  //     FtbMapKeyFix 가 맞춤)이 여는 ChunkScreen 이 그대로 뜬다.
  //   · ChunkScreen 은 마크 Screen 이 아니라 FTB Library Panel(AbstractThreePanelScreen) 이라
  //     우리 창 안에 임베드할 수 없다 → FTB 가 제공하는 정적 팩토리 ChunkScreen.openChunkScreen() 로 띄운다.
  //     (javap 로 확인: public static void openChunkScreen() — MapDimension.getCurrent() 가 있으면
  //      ScreenWrapper 를 mc.setScreen 으로 바로 열고, 없으면 경고만 남긴다.)
  //   · LargeMapScreen(지도)과 미니맵은 FTB 기능 그대로 둔다.
  //   · 우리 커스텀 영토 보호 화면은 /청크 명령(서버 chunk:open 패킷)으로 여는 보조 수단으로 남긴다.
  var FtbChunkScreenCls = null
  try { FtbChunkScreenCls = Java.loadClass('dev.ftb.mods.ftbchunks.client.gui.ChunkScreen') } catch (eFtb0) { FtbChunkScreenCls = null }
  if (!FtbChunkScreenCls) {
    console.error(logTag + 'FTB ChunkScreen 클래스를 찾지 못했습니다 — T 키는 우리 영토 보호 창으로 대체합니다.')
  }
  var ftbScreenErrLogged = false
  var tOpenLogDone = false

  function openFtbChunkScreen() {
    if (!FtbChunkScreenCls) return false
    try {
      try { FtbChunkScreenCls.openChunkScreen() } catch (ePlain) {
        FtbChunkScreenCls['openChunkScreen()']()
      }
      return true
    } catch (eOpenF) {
      if (!ftbScreenErrLogged) { ftbScreenErrLogged = true; console.error(logTag + 'FTB ChunkScreen 열기 실패: ' + eOpenF) }
      return false
    }
  }

  // ══════════════════════════════════════════════════════════════
  // T 키 직접 열기 — FTB 키매핑/키 이벤트에 기대지 않는다
  // ══════════════════════════════════════════════════════════════
  //   FTB Chunks 의 doesKeybindMatch 는 modifiers == 0 만 허용한다.
  //   Caps Lock · Num Lock 이 켜져 있으면 GLFW modifiers 에 그 비트(CAPS=16, NUM=32)가
  //   실려 와서 T(key.ftbchunks.claim_manager)가 통째로 씹힌다. 또 로컬 options.txt 의
  //   키매핑이 claim_manager 가 아닌 다른 값(LargeMap 등)으로 남아 있어도 T 로는
  //   청크 화면이 열리지 않는다.
  //   → KeyMapping 과 무관하게 GLFW T 를 직접 보고 FTB 기본 점유 화면을 연다.
  //     1) InputEvent$Key (누를 때 action=1) — 게임 중 화면이 없을 때
  //     2) ClientEvents.tick 에서 InputConstants.isKeyDown 폴백 (이벤트가 안 올 때 대비)
  //   화면(채팅·인벤토리 등)이 열려 있거나 F3 조합(F3+T 리로드)일 때는 무시한다.
  //   FTB ChunkScreen 클래스가 없을 때만 우리 /청크 창을 대신 연다.
  var T_GLFW_KEY = 84
  var F3_GLFW_KEY = 292
  var tPollDown = false
  var tErrLogged = false

  function glfwKeyDown(code) {
    if (!McInputConstants) return false
    try {
      var h = mc.getWindow().getWindow()
      return !!McInputConstants.isKeyDown(h, code)
    } catch (e) { return false }
  }

  function canOpenByT() {
    if (!mc || !mc.player) return false
    var scr = null
    try { scr = mc.screen } catch (e0) { scr = null }
    if (scr) return false
    if (glfwKeyDown(F3_GLFW_KEY)) return false
    return true
  }

  function openByT() {
    try {
      if (!mc || !mc.player) return
      var cur = null
      try { cur = mc.screen } catch (eS) { cur = null }
      if (cur) return
      if (openFtbChunkScreen()) {
        if (!tOpenLogDone) { tOpenLogDone = true; console.info(logTag + 'T 키 → FTB Chunks 기본 점유 화면(ChunkScreen) 열기') }
        return
      }
      // FTB Chunks 클라이언트 클래스가 없을 때만 우리 영토 보호 창으로 대체
      if (currentScreen && mc.screen === currentScreen) return
      openScreen()
      requestRefresh()
    } catch (eT) {
      if (!tErrLogged) { tErrLogged = true; console.error(logTag + 'T 키 처리 실패: ' + eT) }
    }
  }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$Key', event => {
      try {
        var key = 0
        var action = 0
        try { key = Number(event.getKey()) } catch (eK) { key = 0 }
        try { action = Number(event.getAction()) } catch (eA) { action = 0 }
        if (key !== T_GLFW_KEY) return
        if (action !== 1) return // GLFW_PRESS (0 = release, 2 = repeat)
        if (!canOpenByT()) return
        openByT()
      } catch (eI) {
        if (!tErrLogged) { tErrLogged = true; console.error(logTag + 'T 키 이벤트 처리 실패: ' + eI) }
      }
    })
  } catch (eRegT) {
    console.error(logTag + 'InputEvent$Key 등록 실패: ' + eRegT)
  }

  try {
    ClientEvents.tick(event => {
      var down = glfwKeyDown(T_GLFW_KEY)
      if (down && !tPollDown) {
        tPollDown = true
        if (canOpenByT()) openByT()
        return
      }
      if (!down) tPollDown = false
    })
  } catch (ePollReg) {
    console.error(logTag + 'T 키 tick 감시 등록 실패: ' + ePollReg)
  }

  // ══════════════════════════════════════════════════════════════
  // 서버 응답 감시 — 화면이 열렸는데 서버 상태가 안 오면 refresh 를 다시 보낸다
  // ══════════════════════════════════════════════════════════════
  //   · 화면을 연 뒤 1.8초가 지나도 아직 상태가 없으면 1.5초 간격으로 refresh 재전송
  //   · 상태가 온 뒤에는 4초마다 refresh (다른 사람의 점령·FTB 명령으로 바뀐 상태를 따라간다)
  //   · 3.5초 동안 응답이 없으면 토스트로 원인(서버 스크립트 미로드 → 서버 재시작/리로드 필요)을 알린다
  //   · 서버가 예전 Chunk_Server_v1.js 거나 아예 없어도 화면은 열리므로, 무반응이면 이 안내가 뜬다.
  try {
    ClientEvents.tick(event => {
      if (!currentScreen) { hbScreen = null; return }
      var cur = null
      try { cur = mc.screen } catch (eA) { cur = null }
      if (cur !== currentScreen) { hbScreen = null; return }
      var now = Date.now()
      if (hbScreen !== cur) {
        hbScreen = cur
        hbOpenedAt = now
        hbLastSent = 0
      }
      var need = false
      if (!st.have) need = (now - hbOpenedAt) >= 1800 && (now - hbLastSent) >= 1500
      else need = (now - lastStateAt) >= 4000 && (now - hbLastSent) >= 2500
      if (need) {
        hbLastSent = now
        sendAct({ act: 'refresh' })
      }
      // 응답이 계속 없으면 토스트를 3초마다 다시 띄워 화면에 남겨 둔다 (4.2초 뒤 사라지는 토스트라서)
      if (!st.have && (now - hbOpenedAt) >= 3500 && (now - msgAt) >= 3000) {
        msgText = '서버 응답이 없습니다 · 서버에 Chunk_Server_v1.js 가 로드됐는지 확인하세요 (서버 재시작 필요)'
        msgOk = false
        msgAt = now
      }
    })
  } catch (eHb) {
    console.error(logTag + 'tick 응답 감시 등록 실패: ' + eHb)
  }

  console.info(logTag + '클라이언트 v1 준비 완료 (CG 모노 다크 글래스 · chunk_glass 텍스처 · 지도 15x15 · 권한 5종 · T → FTB ChunkScreen · /청크 커스텀)')
})()

