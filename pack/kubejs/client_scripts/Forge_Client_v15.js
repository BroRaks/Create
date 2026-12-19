// kubejs/client_scripts/Forge_Client_v15.js
// ⚙ 장비 강화 — 흑요석+골드 왕실 대장간 화면(클라이언트) · forge_v15 텍스처
//
// 필요 파일
//   kubejs/startup_scripts/Forge_Shared_v5.js    (공통 표 · 재료 아이템 등록)
//   kubejs/server_scripts/Forge_Server_*.js      (서버)
//   kubejs/client_scripts/Forge_Client_v15.js    ← 이 파일 (강화 · 수리 · 잠금)
//   kubejs/client_scripts/Engrave_Client_v1.js   (마력 각인 전용 창 — 별도 파일)
//   (구버전 Forge_Client_v14.js 는 지워 주세요 — 같이 있으면 창이 두 번 열립니다)
//
// ── v15 · 2026-12-16 감사 수정 ───────────────────────────────────
//  단조 미니게임은 서버 토큰(forge:mg_begin → forge:mg_token)으로 시작하고
//  라운드 판정을 forge:mg_hit 로 보고한다. 보너스는 서버가 센 hit 수로만
//  정해지며 클라 bonus 값은 쓰지 않는다. 파괴 확인도 서버 확인
//  (forge:confirm_required)을 거친다. 파괴방지 칩은 파괴 확률>0 일 때만
//  켜지고, +20 에서는 가짜 다음 단계/확률/비용을 표시하지 않는다.
//  방패=왼손 방어력 · 활/석궁=화살 피해 · 도끼=공격+채굴 로 표시한다.
//
// ── v15 · 2026-12-15 바닐라 모루·마법부여대 화면 최후 방어 ─────────────────
//  형락님: "모루는 각인창 뜨다가 꺼지면서 기본 마크 모루창으로 바뀌어"
//  서버(Forge_Server_v9 · Engrave_Server_v2)의 취소가 고쳐지기 전까지는 서버가
//  바닐라 OpenScreen(AnvilMenu) 패킷을 보내 우리 창을 덮어썼습니다. 서버 쪽이
//  1차 수정이고, 이 파일은 마지막 그물입니다:
//   · ScreenEvent$Opening 에서 **정확히 바닐라 AnvilScreen / EnchantmentScreen /
//     GrindstoneScreen 만** 열리지 않게 막고(다른 모드 화면·우리 커스텀 창은 절대 건드리지 않음),
//     서버가 열어 둔 바닐라 컨테이너는 바로 닫아 화면·컨테이너가 어긋나지 않게 합니다.
//
// ── v14 · 2026-12-15 분해 탭 제거 ───────────────────────────────
//  형락님: "분해기능 빼버려"
//  0) 모루 창은 탭 3종(강화 · 수리 · 잠금, 숫자키 1·2·3)입니다. 「분해」 탭·화면·버튼·안내 문구와
//     forge:disassemble 송신을 모두 걷어냈습니다. 여분 재료·경험치를 돌려주는 경로도 없습니다.
//     (구버전 클라이언트가 forge:disassemble 을 보내면 서버가 안내만 하고 무시합니다)
//  1) 탭 폭은 창 폭과 새로고침 버튼 자리를 빼고 3칸으로 나눠 계산합니다 — 좁은 화면(400px)에서도
//     겹치거나 잘리지 않습니다.
//     (같은 날 수리 탭을 넣을 때는 4탭이었습니다 — 지금은 분해가 빠져 3탭입니다.)
//  2) 수리 탭 — 왼쪽 목록은 내구 % 를 보여 주고, 가운데는 장비 위 내구도 막대와
//     3칸 띠(현재 내구도 · 손상 % · 수리 후 가득), 아래 콘솔은 내구도 게이지 → 수리비 → [수리하기].
//     Enter/Space 로도 수리합니다. 다 고친 장비는 버튼이 [수리 불필요] 로 잠기고,
//     수리 결과가 오면 anvil.use 소리와 함께 _수리 완료_ 빛무리가 잠깐 돕니다.
//  3) 2026-12-15 수리비 상향으로 금액이 7자리(1,210,000원)까지 커졌습니다.
//     오른쪽 패널은 금액이 라벨 옆에 안 들어가면 한 줄 내려 그립니다(겹침 없음).
//     콘솔 수리비 칸은 폭을 넓혀(0.205→0.235) 7자리 + 원 이 잘리지 않습니다.
//
// ── v14 ─────────────────────────────────────────────────────────
//  1) 마력 각인 탭을 빼고 탭을 줄였습니다. (지금은 분해까지 빠져 강화 · 수리 · 잠금 3종)
//     각인은 Engrave_Client_v1.js 의 독립 창으로 분리했습니다.
//     (툴팁의 각인 목록 표시는 정보 표시라 이 파일에 그대로 있습니다.)
//  2) 화면 그림은 새 텍스처 세트(forge_v15)를 blit 으로 그립니다 —
//     흑요석 검은 돌 창 + 금박 필리그리 명판/탭/패널 + 용광로 코어 + 단조 무대.
//     텍스처가 없으면 전부 코드 그림(fill)으로 자동 폴백합니다.
//     하단 콘솔 순서: 게이지 → 재료 → 확률 카드 4종 → 보호권 토글 칩 3개
//     (파괴방지/하락방지/보석보호) → 강화하기 버튼. 칩은 확률 카드 바로
//     오른쪽, 강화하기 버튼 바로 왼쪽에 붙습니다.
//  3) 서버 데이터 freeAdmin=1 일 때만 「관리자 무료」 배지를 크게 띄우고
//     비용을 무료로 표시합니다. freeAdmin=0 이면 OP 여도 재료 표시 그대로입니다.
//  4) 채널: forge:open_anvil 수신 / forge:enhance · lock · repair ·
//     refresh 송신. 창을 닫을 때(닫기 버튼 · ESC · 다른 화면으로 교체)
//     forge:close 를 한 번만 보냅니다. 탭 오른쪽 [새로고침] 버튼과 R 키로
//     forge:refresh 를 보낼 수 있습니다.
//  5) 단조 미니게임(5타 · 타이밍 링 · 결과 연출)은 로직 그대로, 무대는 stage 텍스처로.
//
// ── v14 · 2026-12-15 리뉴얼 (forge_v15 텍스처 전면 교체 + 배치 정리) ──
//  1) 창틀·패널·inset 은 9-슬라이스(blitNine)로 그립니다. 예전처럼 384×384 패널 한 장을
//     106×128 같은 다른 비율에 통째로 늘리면 금박 테두리와 모서리 장식이 찌그러졌습니다.
//     이제 모서리는 원본 크기대로, 변만 늘어납니다.
//  2) 레이아웃을 새 창틀 두께(가로 28px · 위 30px · 아래 26px)에 맞췄습니다.
//     예전 inner=5 는 테두리 위에 패널을 얹어 창틀 장식을 덮었습니다.
//  3) 자원 칩(원·강화석)과 닫기 버튼을 창틀 위 오른쪽에 정렬하고, 새로고침은 탭 줄 오른쪽
//     안쪽으로 옮겼습니다.
//  4) 확률 카드(성공/유지/하락/파괴)는 콘솔 높이에 맞춰 세로만 줄여 원래 비율(160:216)을
//     지킵니다 — 예전에는 납작하게 눌렸습니다.
//  5) 단조 무대 좌표를 새 stage.png 에 맞췄습니다(모루 윗면 0.427 · 중심 0.575).
//  6) 골드 표시가 -1(미확인)일 때 '-1원' 대신 '-' 로 나옵니다. 탭은 1·2·3 키로도 전환됩니다.
//
// ── KubeJS Rhino 1.21.1 규칙 (v13 에서 얻은 것 그대로) ────────────
//  · blit 은 11인자(확대/축소) 시그니처만 씁니다. 9-슬라이스도 같은 시그니처로 조각내 호출합니다.
//  · drawString 은 6인자 명시 시그니처 + 5인자 폴백 (오버로드 크래시 방지).
//  · g.fill 은 끝점 두 개를 받습니다 → 폭/높이는 fillRect 헬퍼로만 넘깁니다.
//  · 변수는 전부 ES5 함수 스코프 var. if/for 블록 안 선언 금지.
//  · Java 객체(g·font·mc·screen)에 임의 프로퍼티 대입 금지 (__clicks 등 기존 예외만).
(() => {
  var S = global.ForgeShared
  if (!S) {
    console.error('[Forge] kubejs/startup_scripts/Forge_Shared_v5.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var F = S.F

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var mc = McMinecraft.getInstance()

  // ══════════════════════════════════════════════════════════════
  // GUI 텍스처 — kubejs/assets/kubejs/textures/gui/forge_v15/
  //   없으면 전부 fill 그림으로 자동 폴백한다 (화면이 죽지 않는다)
  // ══════════════════════════════════════════════════════════════
  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }

  var TEX_BASE = 'kubejs:textures/gui/forge_v15/'
  var TEX = {
    window: TEX_BASE + 'window.png',
    shadow: TEX_BASE + 'window_shadow.png',
    title: TEX_BASE + 'title_plate.png',
    tabOn: TEX_BASE + 'tab_on.png',
    tabOff: TEX_BASE + 'tab_off.png',
    panel: TEX_BASE + 'panel.png',
    inset: TEX_BASE + 'inset.png',
    plate: TEX_BASE + 'plate.png',
    slot: TEX_BASE + 'slot.png',
    slotSel: TEX_BASE + 'slot_sel.png',
    rowSel: TEX_BASE + 'row_sel.png',
    gauge: TEX_BASE + 'gauge.png',
    buttonGold: TEX_BASE + 'button_gold.png',
    buttonDanger: TEX_BASE + 'button_danger.png',
    buttonOff: TEX_BASE + 'button_off.png',
    chipOn: TEX_BASE + 'chip_on.png',
    chipOff: TEX_BASE + 'chip_off.png',
    switchOn: TEX_BASE + 'switch_on.png',
    switchOff: TEX_BASE + 'switch_off.png',
    tileSucc: TEX_BASE + 'tile_succ.png',
    tileStay: TEX_BASE + 'tile_stay.png',
    tileDown: TEX_BASE + 'tile_down.png',
    tileDestroy: TEX_BASE + 'tile_destroy.png',
    close: TEX_BASE + 'close.png',
    reactor: TEX_BASE + 'reactor.png',
    stage: TEX_BASE + 'stage.png',
    money: TEX_BASE + 'coin.png'
  }
  var TEX_SIZE = {
    window: [956, 536],
    shadow: [956, 536],
    title: [600, 104],
    tabOn: [336, 84],
    tabOff: [336, 84],
    panel: [384, 384],
    inset: [192, 192],
    plate: [512, 72],
    slot: [96, 96],
    slotSel: [96, 96],
    rowSel: [512, 88],
    gauge: [256, 256],
    buttonGold: [384, 256],
    buttonDanger: [384, 256],
    buttonOff: [384, 256],
    chipOn: [400, 72],
    chipOff: [400, 72],
    switchOn: [160, 64],
    switchOff: [160, 64],
    tileSucc: [160, 216],
    tileStay: [160, 216],
    tileDown: [160, 216],
    tileDestroy: [160, 216],
    close: [64, 64],
    reactor: [1024, 640],
    stage: [1280, 720],
    money: [64, 64]
  }
  var texCache = {}

  function texRL(name) {
    try {
      var path = TEX[name]
      if (!path || !McRL) return null
      if (typeof McRL.parse === 'function') return McRL.parse(path)
      return new McRL(path)
    } catch (e) { return null }
  }

  function texReady(name) {
    if (texCache[name] !== undefined) return texCache[name]
    var ok = false
    try {
      var rl = texRL(name)
      if (rl && mc && typeof mc.getResourceManager === 'function') {
        var res = mc.getResourceManager().getResource(rl)
        if (res) ok = (typeof res.isPresent === 'function') ? !!res.isPresent() : !!res
      }
    } catch (e2) { ok = false }
    texCache[name] = ok
    return ok
  }

  function blitTex(g, name, x, y, w, h) {
    if (!(w > 0) || !(h > 0)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    if (!rl) return false
    var sz = TEX_SIZE[name] || [256, 256]
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var w0 = Math.round(w)
    var h0 = Math.round(h)
    var tw = Math.round(sz[0])
    var th = Math.round(sz[1])
    try {
      g.blit(rl, x0, y0, w0, h0, 0, 0, tw, th, tw, th)
      return true
    } catch (e1) {
      try {
        if (w0 === tw && h0 === th) {
          g.blit(rl, x0, y0, 0, 0, w0, h0, tw, th)
          return true
        }
      } catch (e2) {}
    }
    return false
  }

  // 9-슬라이스 — 모서리는 원본 픽셀 그대로, 변만 늘려 그린다.
  //   bsrc: 원본에서 잘라 쓸 모서리 크기(px) · bdst: 화면에서의 모서리 크기(px)
  //   (패널·inset 처럼 목적 사각형 비율이 매번 달라지는 요소에 쓴다)
  function blitNine(g, name, x, y, w, h, bsrc, bdst) {
    if (!(w > 0) || !(h > 0)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    if (!rl) return false
    var sz = TEX_SIZE[name] || [256, 256]
    var tw = Math.round(sz[0])
    var th = Math.round(sz[1])
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var w0 = Math.round(w)
    var h0 = Math.round(h)
    var b = Math.max(2, Math.round(bdst || 6))
    var bs = Math.max(2, Math.round(bsrc || b * 2))
    if (w0 < b * 3 + 2 || h0 < b * 3 + 2) return blitTex(g, name, x0, y0, w0, h0)
    if (bs * 2 > tw || bs * 2 > th) return blitTex(g, name, x0, y0, w0, h0)
    var xs = [x0, x0 + b, x0 + w0 - b]
    var ws = [b, w0 - b * 2, b]
    var us = [0, bs, tw - bs]
    var uw = [bs, tw - bs * 2, bs]
    var ys = [y0, y0 + b, y0 + h0 - b]
    var hs = [b, h0 - b * 2, b]
    var vs = [0, bs, th - bs]
    var vh = [bs, th - bs * 2, bs]
    try {
      for (var rr = 0; rr < 3; rr++) {
        for (var cc = 0; cc < 3; cc++) {
          if (ws[cc] <= 0 || hs[rr] <= 0) continue
          g.blit(rl, xs[cc], ys[rr], ws[cc], hs[rr], us[cc], vs[rr], uw[cc], vh[rr], tw, th)
        }
      }
      return true
    } catch (eNine) {}
    return blitTex(g, name, x0, y0, w0, h0)
  }

  // 텍스처 비율을 지켜 그린다 — 목적 사각형이 더 넓거나 좁으면 원본을 가운데서 잘라낸다.
  //   (히어로 그림이 가로로 늘어나 원이 타원이 되던 문제)
  function blitFit(g, name, x, y, w, h) {
    if (!(w > 0) || !(h > 0)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    if (!rl) return false
    var sz = TEX_SIZE[name] || [256, 256]
    var tw = Math.round(sz[0])
    var th = Math.round(sz[1])
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var w0 = Math.round(w)
    var h0 = Math.round(h)
    var want = w0 / h0
    var u = 0
    var v = 0
    var uw = tw
    var uh = th
    if (tw / th > want) {
      uw = Math.max(1, Math.round(th * want))
      u = Math.floor((tw - uw) / 2)
    } else if (tw / th < want) {
      uh = Math.max(1, Math.round(tw / want))
      v = Math.floor((th - uh) / 2)
    }
    try {
      g.blit(rl, x0, y0, w0, h0, u, v, uw, uh, tw, th)
      return true
    } catch (eFit) {}
    return blitTex(g, name, x0, y0, w0, h0)
  }

  function safe(label, fn) {
    try { return fn() } catch (e) { console.error('[Forge] ' + label + ': ' + e) }
    return undefined
  }

  // ══════════════════════════════════════════════════════════════
  // 색 — 흑요석 검은 돌 · 금박 · 용광로 엠버
  // ══════════════════════════════════════════════════════════════
  var T = {
    ink: (0xFF07070B | 0),
    ink2: (0xFF101018 | 0),
    wood: (0xFF1B1B26 | 0),
    woodDk: (0xFF0D0D14 | 0),
    iron: (0xFF14141E | 0),
    iron2: (0xFF08080E | 0),
    ironLt: (0xFF2C2C3C | 0),

    brass: (0xFFC9973F | 0),
    brassMid: (0xFFA8762A | 0),
    brassHi: (0xFFF3D27A | 0),
    brassLit: (0xFFFFF0B8 | 0),
    brassDk: (0xFF5E3E10 | 0),
    copper: (0xFF9A6428 | 0),
    copperHi: (0xFFC98A4A | 0),

    gold: (0xFFF6D98C | 0),
    goldDim: (0xFFB08A4C | 0),
    parch: (0xFFE8DCB4 | 0),
    parchDk: (0xFFC9B487 | 0),

    txt: (0xFFF2E4C4 | 0),
    txtDim: (0xFFB8A888 | 0),
    txtFaint: (0xFF8A7E68 | 0),
    txtInk: (0xFF2A1F14 | 0),

    green: (0xFF6ED49A | 0),
    greenDk: (0xFF2C7B4F | 0),
    amber: (0xFFF0C04A | 0),
    amberDk: (0xFFB07E14 | 0),
    red: (0xFFD4553F | 0),
    redHi: (0xFFF07A62 | 0),
    redDk: (0xFF8E2A1E | 0),
    cyan: (0xFF7FE3FF | 0),
    mint: (0xFF6FE3C8 | 0),
    ember: (0xFFFF9A4D | 0),

    white: (0xFFFFFFFF | 0),
    shadow: (0x55000000 | 0),
    shadowSoft: (0x2A000000 | 0),
    slotIn: (0xFF1E1E2A | 0),
    slotIn2: (0xFF0C0C13 | 0)
  }

  // 연출 전용 색 (ARGB / RGB)
  var FX = {
    gold: (0xFFFFD98A | 0),
    goldRGB: 0xFFD98A,
    goldFlashRGB: 0xF3C24A,
    cyan: (0xFF7FE3FF | 0),
    cyanRGB: 0x7FE3FF,
    silver: (0xFFCFE0F2 | 0),
    silverRGB: 0xCFE0F2,
    blueRGB: 0x6FA8DE,
    violet: (0xFFB98AF0 | 0),
    violetRGB: 0xB98AF0,
    mint: (0xFF6FE3C8 | 0),
    mintRGB: 0x6FE3C8,
    ember: (0xFFFF7A45 | 0),
    emberRGB: 0xFF7A45,
    blood: (0xFFE03A2E | 0),
    bloodRGB: 0xE03A2E
  }

  // ══════════════════════════════════════════════════════════════
  // 기본 유틸
  // ══════════════════════════════════════════════════════════════
  function clamp(v, lo, hi) {
    var n = Number(v)
    if (isNaN(n)) n = lo
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }

  function clampInt(v, lo, hi) { return Math.floor(clamp(v, lo, hi)) }

  function mixColor(a, b, t) {
    var aa = a | 0
    var bb = b | 0
    var aA = (aa >>> 24) & 0xFF
    var aR = (aa >>> 16) & 0xFF
    var aG = (aa >>> 8) & 0xFF
    var aB = aa & 0xFF
    var bA = (bb >>> 24) & 0xFF
    var bR = (bb >>> 16) & 0xFF
    var bG = (bb >>> 8) & 0xFF
    var bB = bb & 0xFF
    var r = Math.round(aR + (bR - aR) * t)
    var g2 = Math.round(aG + (bG - aG) * t)
    var b2 = Math.round(aB + (bB - aB) * t)
    var a2 = Math.round(aA + (bA - aA) * t)
    return ((a2 << 24) | (r << 16) | (g2 << 8) | b2) | 0
  }

  function argb(a, rgb) {
    var al = Math.round(clamp(a, 0, 255))
    return (((al & 0xFF) << 24) | (rgb & 0xFFFFFF)) | 0
  }

  function vgrad(g, x, y, w, h, topCol, botCol) {
    if (!(w > 0) || !(h > 0)) return
    var step = 2
    for (var i = 0; i < h; i += step) {
      var t = h <= step ? 0 : i / h
      var band = Math.min(step, h - i)
      g.fill(x, y + i, x + w, y + i + band, mixColor(topCol, botCol, t))
    }
  }

  function hgrad(g, x, y, w, h, leftCol, rightCol) {
    if (!(w > 0) || !(h > 0)) return
    var step = 2
    for (var i = 0; i < w; i += step) {
      var t = w <= step ? 0 : i / w
      var band = Math.min(step, w - i)
      g.fill(x + i, y, x + i + band, y + h, mixColor(leftCol, rightCol, t))
    }
  }

  // 폭·높이로 그리는 사각형 — fill 은 끝점(x1,y1,x2,y2)을 받으므로 여기서만 폭을 더한다.
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return false
    var x0 = Math.round(Number(x) || 0)
    var y0 = Math.round(Number(y) || 0)
    g.fill(x0, y0, x0 + ww, y0 + hh, col)
    return true
  }

  function box(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }

  // 위(밝)/아래(어두운) 베벨이 있는 황동 판 — 텍스처가 없을 때의 폴백이자 작은 장식용
  function bevelBox(g, x, y, w, h, top, bot, edge) {
    if (!(w > 0) || !(h > 0)) return
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, edge)
    fillRect(g, x + 1, y + 1, w - 2, 1, mixColor(edge, T.white, 0.45))
    fillRect(g, x + 1, y + h - 2, w - 2, 1, mixColor(edge, T.ink, 0.55))
  }

  function dashedLine(g, x, y, w, col) {
    for (var i = 0; i < w; i += 3) {
      fillRect(g, x + i, y, Math.min(2, w - i), 1, col)
    }
  }

  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (font.width(s) <= maxW) return s
    var out = s
    while (out.length > 1 && font.width(out + '…') > maxW) {
      out = out.substring(0, out.length - 1)
    }
    return out + '…'
  }

  function wrapText(font, text, maxW, maxLines) {
    var s = String(text === undefined || text === null ? '' : text)
    var lines = []
    var cur = ''
    for (var i = 0; i < s.length; i++) {
      var ch = s.charAt(i)
      if (ch === '\n') { lines.push(cur); cur = ''; continue }
      var next = cur + ch
      if (font.width(next) > maxW && cur.length > 0) {
        lines.push(cur)
        cur = ch
      } else {
        cur = next
      }
      if (lines.length >= maxLines) break
    }
    if (cur && lines.length < maxLines) lines.push(cur)
    return lines
  }

  function fmtMoney(n) {
    var v = Math.floor(Number(n) || 0)
    var s = String(v)
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return out
  }

  function pct2(v) {
    var n = Number(v) || 0
    if (Math.abs(n - Math.round(n)) < 0.0001) return String(Math.round(n))
    return String(Math.round(n * 100) / 100)
  }

  function hash01(i) {
    var x = Math.sin(Number(i) * 12.9898 + 78.233) * 43758.5453
    return x - Math.floor(x)
  }

  // ══════════════════════════════════════════════════════════════
  // 아이템
  // ══════════════════════════════════════════════════════════════
  var stackCache = {}

  function safeItem(itemId) {
    var key = String(itemId === undefined || itemId === null ? '' : itemId)
    if (!key) return null
    if (stackCache[key] !== undefined) return stackCache[key]
    var st = null
    // ⚠ Item.of 직접 호출 금지 — 없는 ID 는 잡히지 않는 예외를 던진다.
    //   존재 검사를 거치는 표시용 메이커만 쓴다(실패 null 도 캐시에 남아 재시도 없음).
    var TA = null
    try { TA = global.TradeAuction } catch (eTA) { TA = null }
    try { st = (TA && TA.makeDisplayStack) ? TA.makeDisplayStack(key, 1, '', null) : null } catch (e) { st = null }
    if (st && typeof st.isEmpty === 'function' && st.isEmpty()) st = null
    stackCache[key] = st
    return st
  }

  var nameCache = {}

  function itemName(itemId) {
    var key = String(itemId || '')
    if (nameCache[key]) return nameCache[key]
    var st = safeItem(key)
    var out = key
    if (st) {
      try { out = String(st.getHoverName().getString()) } catch (e) {}
    }
    nameCache[key] = out
    return out
  }

  function drawMoneyIcon(g, x, y, size) {
    var s = Math.max(6, Math.round(size || 16))
    if (blitTex(g, 'money', x, y, s, s)) return true
    drawItem(g, 'minecraft:gold_ingot', x, y)
    return false
  }

  function drawItem(g, itemId, x, y) {
    var st = safeItem(itemId)
    if (!st) return
    try { g.renderItem(st, x, y) } catch (e) {}
  }

  function drawItemScaled(g, itemId, cx, cy, scale) {
    var st = safeItem(itemId)
    if (!st) return
    var half = 8 * scale
    try {
      g.pose().pushPose()
      g.pose().translate(cx - half, cy - half, 0)
      g.pose().scale(scale, scale, 1)
      g.renderItem(st, 0, 0)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 글자 — 6인자 명시 시그니처 + 폴백 (v8 오버로드 크래시 재발 방지)
  // ══════════════════════════════════════════════════════════════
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

  function strW(font, text) {
    var w = 0
    try { w = font.width(String(text === undefined || text === null ? '' : text)) } catch (e) { w = 0 }
    return w
  }

  function drawCenterStr(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(cx - strW(font, s) / 2), y, color, shadow)
  }

  function drawRightStr(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(right - strW(font, s)), y, color, shadow)
  }

  function drawTextScaled(g, font, text, x, y, scale, color, shadow) {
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

  // 가운데 정렬 + 크기 제한 (넘치면 줄여서라도 한 줄에 넣는다)
  function drawFitCentered(g, font, text, cx, y, maxW, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    var w = strW(font, s)
    var sc = Number(scale) || 1
    if (w > 0 && w * sc > maxW) sc = Math.max(0.62, maxW / w)
    var tw = w * sc
    drawTextScaled(g, font, s, Math.round(cx - tw / 2), y, sc, color, shadow)
    return tw
  }

  // ══════════════════════════════════════════════════════════════
  // 시간 · 효과음
  // ══════════════════════════════════════════════════════════════
  var ANIM = {
    HIT_FX_MS: 320,
    RESULT_MS: 1000,
    WAIT_TIMEOUT_MS: 6000
  }

  var SysClass = null
  try { SysClass = Java.loadClass('java.lang.System') } catch (e0) { SysClass = null }

  function nowMs() {
    try { var n = Date.now(); if (n) return Number(n) } catch (e) {}
    try { if (SysClass) return Number(SysClass.currentTimeMillis()) } catch (e2) {}
    return 0
  }

  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eSnd) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (eSS) { McSimpleSound = null }

  function soundField(name) {
    if (!McSoundEvents) return null
    try {
      var v = McSoundEvents[name]
      if (v === undefined || v === null) return null
      try { if (typeof v.value === 'function') return v.value() } catch (e1) {}
      try {
        var inner = v.value
        if (inner !== undefined && inner !== null) return inner
      } catch (e2) {}
      return v
    } catch (e3) { return null }
  }

  function playSfx(name, pitch, volume) {
    try {
      var ev = soundField(name)
      if (!ev) return false
      var p = Number(pitch)
      if (!p || p <= 0 || isNaN(p)) p = 1
      var vol = Number(volume)
      if (!vol || vol <= 0 || isNaN(vol)) vol = 1
      var played = false
      try {
        if (McSimpleSound && mc && typeof mc.getSoundManager === 'function') {
          var mgr = mc.getSoundManager()
          if (mgr) {
            var inst = null
            try { inst = McSimpleSound.forUI(ev, p) } catch (e4) { inst = McSimpleSound.forUI(ev, p, vol) }
            if (inst) { mgr.play(inst); played = true }
          }
        }
      } catch (e5) { played = false }
      if (!played) {
        try {
          var pl = mc ? mc.player : null
          if (pl && typeof pl.playSound === 'function') { pl.playSound(ev, vol, p); played = true }
        } catch (e6) { played = false }
      }
      return played
    } catch (eAll) {
      return false
    }
  }

  var SFX = {
    click: [['UI_BUTTON_CLICK', 1.0, 0.32]],
    tab: [['UI_BUTTON_CLICK', 1.22, 0.30], ['NOTE_BLOCK_PLING', 1.9, 0.10]],
    open: [['UI_TOAST_IN', 1.05, 0.30], ['AMETHYST_BLOCK_CHIME', 1.25, 0.16]],
    start: [['ANVIL_USE', 1.0, 0.7], ['NOTE_BLOCK_PLING', 1.6, 0.3]],
    aim: [['NOTE_BLOCK_PLING', 1.42, 0.16]],
    miss: [['ANVIL_LAND', 0.55, 0.55], ['NOTE_BLOCK_BASS', 0.55, 0.28]],
    settle: [['ITEM_BREAK', 1.9, 0.18], ['NOTE_BLOCK_PLING', 0.9, 0.12]],
    success: [['PLAYER_LEVELUP', 1.0, 0.9], ['AMETHYST_BLOCK_CHIME', 1.45, 0.55], ['NOTE_BLOCK_PLING', 1.7, 0.22]],
    keep: [['ANVIL_LAND', 0.65, 0.7], ['NOTE_BLOCK_BASS', 0.7, 0.45]],
    down: [['ANVIL_LAND', 0.5, 0.8], ['ITEM_BREAK', 0.85, 0.4], ['NOTE_BLOCK_BASS', 0.45, 0.3]],
    destroy: [['GLASS_BREAK', 0.8, 0.9], ['ITEM_BREAK', 0.6, 0.8], ['GENERIC_EXPLODE', 1.2, 0.3]],
    repair: [['ANVIL_USE', 1.08, 0.85], ['AMETHYST_BLOCK_CHIME', 1.55, 0.42], ['NOTE_BLOCK_PLING', 1.82, 0.16]]
  }

  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) {
      playSfx(set[i][0], set[i][1], set[i][2])
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 서버 문구 → 결과 종류
  // ══════════════════════════════════════════════════════════════
  // 서버 결과 이름 → 화면 결과 이름 (서버는 유지를 'stay' 로 보낸다)
  function clientOutcome(v) {
    var s = String(v === undefined || v === null ? '' : v)
    if (s === 'stay') return 'keep'
    if (s === 'max') return 'success'
    return s
  }

  function outcomeOfMsg(msg) {
    var m = String(msg === undefined || msg === null ? '' : msg)
    // v13: 결과는 서버의 outcome 필드로 받는다. 이 함수는 그 필드가 없을 때만 쓰는
    //      보조 수단이라, '파괴 방지석이 없습니다' 같은 거절 문구를 파괴로 오인하지 않게
    //      결과 문구만 정확히 찾는다.
    if (m.indexOf('장비가 파괴되었습니다') >= 0) return 'destroy'
    if (m.indexOf('단계 하락') >= 0) return 'down'
    if (m.indexOf('강화 성공') >= 0) return 'success'
    if (m.indexOf('유지') >= 0 && m.indexOf('부족') < 0 && m.indexOf('없습니다') < 0) return 'keep'
    return ''
  }

  function resultTheme(out) {
    if (out === 'success') {
      return { flash: FX.goldFlashRGB, plateTop: (0xFF3E2F12 | 0), plateBot: (0xFF221806 | 0),
        line: FX.gold, text: FX.gold, sub: (0xFFE7D6A8 | 0), spark1: FX.goldRGB, spark2: FX.cyanRGB }
    }
    if (out === 'down') {
      return { flash: FX.emberRGB, plateTop: (0xFF3E2314 | 0), plateBot: (0xFF221208 | 0),
        line: FX.ember, text: FX.ember, sub: (0xFFE7C3A8 | 0), spark1: FX.emberRGB, spark2: FX.goldRGB }
    }
    if (out === 'destroy') {
      return { flash: FX.bloodRGB, plateTop: (0xFF3E1410 | 0), plateBot: (0xFF230806 | 0),
        line: FX.blood, text: (0xFFFF8A7A | 0), sub: (0xFFE7B0A8 | 0), spark1: FX.bloodRGB, spark2: FX.emberRGB }
    }
    return { flash: FX.blueRGB, plateTop: (0xFF232F42 | 0), plateBot: (0xFF141C28 | 0),
      line: FX.silver, text: FX.silver, sub: (0xFFB9C2D2 | 0), spark1: FX.silverRGB, spark2: FX.cyanRGB }
  }

  function bannerOf(out, from, to, item) {
    var nm = item ? itemName(item.itemId) : '장비'
    if (out === 'success') {
      return {
        banner: '★ 강화 성공! +' + to + ' ★',
        sub: to >= F.MAX_ENH ? '★ 최고 단계 달성! ★' : ('+' + from + ' → +' + to + ' 상승!')
      }
    }
    if (out === 'keep') return { banner: '단계 유지', sub: '+' + from + ' 그대로' }
    if (out === 'down') return { banner: '강화 하락...', sub: '+' + from + ' → +' + to }
    return { banner: '장비 파괴!', sub: nm }
  }

  function snapshotOf(sel) {
    if (!sel) return null
    return {
      key: sel.key,
      itemId: sel.itemId,
      enh: sel.enh || 0,
      lock: !!sel.lock,
      slots: (sel.slots || []).slice(0, F.MAX_SLOTS),
      grade: sel.grade || '',
      cat: sel.cat,
      worn: !!sel.worn
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 단조 미니게임 상태 전이 (v3~v11 로직 그대로)
  //  intro  : 장비를 모루 위에 올리는 준비 (0.32초)
  //  aim    : 달궈진 지점 1개 — 식기 전에(0.55~1.05초) 원 안을 클릭
  //  gap    : 판정 글자가 남아 있는 짧은 틈 (0.26초)
  //  settle : 5타 종료 → 서버로 forge:enhance 전송, 0.35초 여운
  //  result : 이 단조 무대 위에서 결과 팡!
  var STAGE = {
    INTRO_MS: 320,
    GAP_MS: 260,
    SETTLE_MS: 350,
    WAIT_MAX_MS: 6000,
    POPUP_MS: 480,
    CONFIRM_MS: 1500,
    CLICK_RETURN_MS: 1500,
    SHAKE_MS: 240
  }

  // 줄어드는 원(타이밍 링)
  var MG = {
    RING_START: 3.0,
    ZONE_OUT: 1.35,
    ZONE_IN: 0.70,
    FAIL_P: 0.82
  }

  function mgRingR(tg, p) {
    if (!tg) return 0
    return Math.max(0, Number(tg.r) * MG.RING_START * (1 - clamp(p, 0, 1)))
  }

  // 0 = 지금이 판정 구간 / -1 = 아직 이름 / 1 = 이미 지나감
  function mgZoneOf(p) {
    var pp = clamp(p, 0, 1)
    var z0 = 1 - MG.ZONE_OUT / MG.RING_START
    var z1 = 1 - MG.ZONE_IN / MG.RING_START
    if (pp < z0) return -1
    if (pp > z1) return 1
    return 0
  }

  var MG_SPOTS = [
    { fx: 0.16, fy: 0.76 },
    { fx: 0.84, fy: 0.76 },
    { fx: 0.18, fy: 0.42 },
    { fx: 0.82, fy: 0.42 },
    { fx: 0.24, fy: 0.22 },
    { fx: 0.76, fy: 0.22 },
    { fx: 0.12, fy: 0.58 },
    { fx: 0.88, fy: 0.58 }
  ]

  function stageEnter(state, sel, t, token, schedule) {
    state.stage = {
      token: String(token || ''),
      schedule: schedule || null,
      phase: 'intro',
      t0: t,
      round: 0,
      grades: [],
      bonus: 0,
      target: null,
      last: null,
      lastX: 0,
      lastY: 0,
      animFrom: sel ? (sel.enh || 0) : 0,
      animTo: sel ? (sel.enh || 0) : 0,
      item: snapshotOf(sel),
      pending: null,
      outcome: '',
      banner: '',
      sub: '',
      sentAt: 0,
      shakeT: 0,
      seed: Math.floor(t % 9973)
    }
    state.confirm = false
    state.msg = ''
    state.animState = 'stage'
    playSfxSet('open')
    playSfx('ANVIL_LAND', 0.72, 0.4)
  }

  // 타격마다 줄어드는 속도 — 서버 토큰 일정(schedule)이 정한다 (0.55초 ~ 1.05초)
  function stageWindowFor(state, round) {
    var sg = state ? state.stage : null
    if (sg && sg.schedule && sg.schedule[round]) {
      var w = Math.floor(Number(sg.schedule[round].window) || 0)
      if (w >= 300 && w <= 2000) return w
    }
    var lo = 550
    var hi = 1050
    return lo + Math.floor(Math.random() * (hi - lo + 1))
  }

  function stageTargetRadius(L) {
    return L && L.rad ? L.rad : 12
  }

  function stagePickSpot(sg, L) {
    var rad = stageTargetRadius(L)
    var minX = L.r.x + rad + 12
    var maxX = L.r.x + L.r.w - rad - 12
    var minY = L.hud.y + L.hud.h + rad + 10
    var maxY = L.anvil.topY - rad - 6
    var areaX = L.r.x + L.r.w * 0.14
    var areaW = L.r.w * 0.72
    var areaY = minY
    var areaH = Math.max(24, maxY - minY)
    var itemHalf = Math.round((L.iconScale || 2.5) * 8)
    var minItemDist = itemHalf + rad + 14
    // 서버 일정에 위치가 있으면 그 위치를 쓴다 (서버가 정한 라운드 배치)
    if (sg.schedule && sg.schedule[sg.round]) {
      var sch = sg.schedule[sg.round]
      return {
        x: clampInt(areaX + Number(sch.fx) * areaW, minX, maxX),
        y: clampInt(areaY + Number(sch.fy) * areaH, minY, maxY),
        r: rad
      }
    }
    var picks = []
    var start = (Math.abs(Math.floor(sg.seed || 0)) + sg.round * 3) % MG_SPOTS.length
    for (var i = 0; i < MG_SPOTS.length; i++) {
      var s = MG_SPOTS[(start + i) % MG_SPOTS.length]
      var x = clampInt(areaX + s.fx * areaW, minX, maxX)
      var y = clampInt(areaY + s.fy * areaH, minY, maxY)
      var idx0 = x - L.anvil.cx
      var idy0 = y - L.anvil.iconCy
      if (Math.sqrt(idx0 * idx0 + idy0 * idy0) < minItemDist) continue
      var far = true
      if (sg.lastX || sg.lastY) {
        var dx = x - sg.lastX
        var dy = y - sg.lastY
        if (Math.sqrt(dx * dx + dy * dy) < rad * 2.5) far = false
      }
      if (far) picks.push({ x: x, y: y })
    }
    var chosen = null
    if (picks.length > 0) {
      var idx = 0
      try { idx = Math.floor(Math.random() * picks.length) } catch (e) { idx = 0 }
      if (!(idx >= 0) || idx >= picks.length) idx = 0
      chosen = picks[idx]
    } else {
      var side = (sg.round % 2 === 0) ? -1 : 1
      chosen = {
        x: clampInt(L.anvil.cx + side * (minItemDist + 10), minX, maxX),
        y: clampInt(L.anvil.iconCy - 8, minY, maxY)
      }
    }
    return { x: chosen.x, y: chosen.y, r: rad }
  }

  function stageSpawn(state, t, L) {
    var sg = state.stage
    if (!sg) return
    var spot = stagePickSpot(sg, L)
    sg.target = { x: spot.x, y: spot.y, r: spot.r, t0: t, window: stageWindowFor(state, sg.round) }
    sg.phase = 'aim'
    sg.t0 = t
    playSfxSet('aim')
  }

  // 한 타 판정 — hit(+1%p) / miss(+0%p)
  //  reason: '' 성공 / 'early' 너무 이름 / 'late' 늦음 / 'passed' 링이 지나감 / 'off' 원 밖
  function stageGrade(state, grade, t, L, reason) {
    var sg = state.stage
    if (!sg || sg.phase !== 'aim') return false
    var tg = sg.target
    var g = String(grade || 'miss')
    var pts = S.mgPoints ? S.mgPoints(g) : (g === 'hit' ? 1 : 0)
    var roundIdx = sg.grades.length
    sg.grades.push(g)
    sg.bonus = S.mgBonus ? S.mgBonus(sg.grades) : Math.min((F.MG_MAX_BONUS || 5), sg.bonus + pts)
    sg.round = sg.grades.length
    // 판정을 서버에 보고 — 실제 보너스는 서버가 검증해 센 hit 수다
    try {
      mc.player.sendData('forge:mg_hit', {
        token: sg.token || '',
        round: roundIdx,
        hit: g === 'hit' ? 1 : 0,
        elapsed: tg ? Math.max(0, Math.floor(t - tg.t0)) : 0
      })
    } catch (eHit) {}
    sg.last = { grade: g, pts: pts, x: tg ? tg.x : 0, y: tg ? tg.y : 0, t: t, reason: String(reason || '') }
    if (tg) { sg.lastX = tg.x; sg.lastY = tg.y }
    sg.target = null
    sg.phase = 'gap'
    sg.t0 = t
    if (g === 'hit') {
      sg.shakeT = t
      playSfx('ANVIL_USE', 0.95 + 0.05 * sg.round, 0.8)
      playSfx('NOTE_BLOCK_PLING', 1.15 + 0.07 * sg.round, 0.16)
      if (sg.round >= (F.MG_ROUNDS || 5)) playSfx('ANVIL_LAND', 0.8, 0.85)
    } else {
      playSfxSet('miss')
    }
    return true
  }

  function stageSettle(state, t) {
    var sg = state.stage
    if (!sg) return
    playSfxSet('settle')
    sg.phase = 'settle'
    sg.t0 = t
    sg.sentAt = t
    sg.target = null
    var it = sg.item
    var ok = true
    try {
      mc.player.sendData('forge:enhance', {
        key: it ? it.key : '',
        item: it ? it.itemId : '',
        protect: state.protectOn ? 1 : 0,
        downProtect: state.downProtectOn ? 1 : 0,
        luck: state.luckOn ? 1 : 0,
        // bonus 는 표시용일 뿐 서버는 읽지 않는다 (토큰 hit 수로 계산)
        bonus: sg.bonus,
        token: sg.token || '',
        win: state.win || 0
      })
    } catch (e) { ok = false }
    if (!ok) {
      state.msg = '서버로 요청을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.'
      stageExit(state)
    }
  }

  function stageBeginResult(state, t) {
    var sg = state.stage
    if (!sg) return
    var patch = sg.pending
    sg.pending = null
    if (patch) applyPatchNow(state, patch)
    // v13: 서버가 보낸 결과 필드가 우선. 없을 때만 문구로 판단한다.
    var out = String(state.lastOutcome || '')
    if (!out) out = outcomeOfMsg(state.msg)
    var from = sg.animFrom || 0
    if (state.lastFrom >= 0) from = state.lastFrom
    var it = sg.item
    var found = it ? findItem(state, it.key) : null
    var to = from
    if (found) to = found.enh || 0
    if (state.lastTo >= 0) to = state.lastTo
    if (out === 'success' && (to <= from || !found)) to = Math.min(F.MAX_ENH, from + 1)
    else if (out === 'down' && !found) to = Math.max(0, from - 1)
    else if (out === 'keep' && !found) to = from
    if (!out) {
      state.animState = 'idle'
      state.stage = null
      return
    }
    if (out === 'destroy') to = from
    var b = bannerOf(out, from, to, it)
    sg.outcome = out
    sg.animTo = to
    sg.banner = b.banner
    sg.sub = b.sub
    sg.phase = 'result'
    sg.t0 = t
    playSfxSet(out)
  }

  function stageExit(state) {
    state.stage = null
    state.animState = 'idle'
    state.confirm = false
  }

  function stageEsc(state) {
    var sg = state.stage
    if (!sg) return
    if (sg.phase === 'settle' || sg.phase === 'result') {
      if (sg.pending) {
        var p = sg.pending
        sg.pending = null
        applyPatchNow(state, p)
      }
      stageExit(state)
      return
    }
    try { mc.player.sendData('forge:mg_cancel', { token: sg.token || '' }) } catch (eCancel) {}
    stageExit(state)
    state.msg = '단조를 취소했습니다. 재료는 쓰지 않았습니다.'
  }

  function tickStage(state, t, L) {
    var sg = state.stage
    if (!sg) return
    if (sg.phase === 'intro') {
      if (t - sg.t0 >= STAGE.INTRO_MS) stageSpawn(state, t, L)
      return
    }
    if (sg.phase === 'aim') {
      if (!sg.target) { stageSpawn(state, t, L); return }
      var ap = (t - sg.target.t0) / sg.target.window
      if (ap >= MG.FAIL_P) stageGrade(state, 'miss', t, L, 'passed')
      return
    }
    if (sg.phase === 'gap') {
      if (t - sg.t0 >= STAGE.GAP_MS) {
        if (sg.round >= (F.MG_ROUNDS || 5)) stageSettle(state, t)
        else stageSpawn(state, t, L)
      }
      return
    }
    if (sg.phase === 'settle') {
      var el = t - sg.t0
      if (el >= STAGE.SETTLE_MS) {
        if (sg.pending) stageBeginResult(state, t)
        else if (el >= STAGE.SETTLE_MS + STAGE.WAIT_MAX_MS) {
          state.msg = '서버 응답이 없어 단조를 멈췄습니다. 한 번 더 시도해 주세요.'
          stageExit(state)
        }
      }
      return
    }
  }

  function stageMouse(state, mx, my, t, L) {
    var sg = state.stage
    if (!sg) return false
    if (sg.phase === 'aim' && sg.target) {
      var tg = sg.target
      var p = (t - tg.t0) / tg.window
      var dx = mx - tg.x
      var dy = my - tg.y
      var inside = false
      try {
        inside = S.mgHitTest ? !!S.mgHitTest(dx, dy, tg.r) : (dx * dx + dy * dy <= tg.r * tg.r)
      } catch (e) { inside = (dx * dx + dy * dy <= tg.r * tg.r) }
      if (!inside) { stageGrade(state, 'miss', t, L, 'off'); return true }
      var zone = mgZoneOf(p)
      if (zone === 0) { stageGrade(state, 'hit', t, L, ''); return true }
      stageGrade(state, 'miss', t, L, zone < 0 ? 'early' : 'late')
      return true
    }
    if (sg.phase === 'result') {
      if (t - sg.t0 >= STAGE.CLICK_RETURN_MS) stageExit(state)
      return true
    }
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 회전·원 그리기 (레버 손잡이·바늘·불티)
  // ══════════════════════════════════════════════════════════════
  function fillCircle(g, cx, cy, rad, col) {
    var rr = Math.round(rad)
    if (rr <= 0) return
    for (var dy = -rr; dy <= rr; dy++) {
      var w = Math.round(Math.sqrt(Math.max(0, rr * rr - dy * dy)))
      if (w <= 0) continue
      g.fill(cx - w, cy + dy, cx + w, cy + dy + 1, col)
    }
  }

  function ringCircle(g, cx, cy, rad, col, thick) {
    var rr = Math.round(rad)
    if (rr <= 0) return
    var t = Math.max(1, Math.round(thick || 1))
    var innerR = Math.max(0, rr - t)
    for (var dy = -rr; dy <= rr; dy++) {
      var outer = Math.round(Math.sqrt(Math.max(0, rr * rr - dy * dy)))
      if (outer <= 0) continue
      var inner = 0
      if (Math.abs(dy) < innerR) inner = Math.round(Math.sqrt(Math.max(0, innerR * innerR - dy * dy)))
      if (inner <= 0) {
        g.fill(cx - outer, cy + dy, cx + outer, cy + dy + 1, col)
      } else {
        g.fill(cx - outer, cy + dy, cx - inner, cy + dy + 1, col)
        g.fill(cx + inner, cy + dy, cx + outer, cy + dy + 1, col)
      }
    }
  }

  // 각도(라디안, 화면 좌표: y 아래로) 방향으로 굵은 선 — 바늘·레버 팔
  function thickLine(g, x0, y0, x1, y1, col, thick) {
    var t = Math.max(1, Math.round(thick || 1))
    var dx = x1 - x0
    var dy = y1 - y0
    var len = Math.sqrt(dx * dx + dy * dy)
    if (!(len > 0)) return
    var steps = Math.ceil(len)
    for (var i = 0; i <= steps; i++) {
      var px = x0 + dx * (i / steps)
      var py = y0 + dy * (i / steps)
      fillCircle(g, px, py, t / 2, col)
    }
  }

  function fillClip(g, r, x, y, w, h, col) {
    var x0 = Math.max(Math.round(x), r.x + 1)
    var y0 = Math.max(Math.round(y), r.y + 1)
    var x1 = Math.min(Math.round(x + w), r.x + r.w - 1)
    var y1 = Math.min(Math.round(y + h), r.y + r.h - 1)
    if (x1 <= x0 || y1 <= y0) return
    g.fill(x0, y0, x1, y1, col)
  }

  function fillCircleClip(g, r, cx, cy, rad, col) {
    var rr = Math.round(rad)
    if (rr <= 0) return
    for (var dy = -rr; dy <= rr; dy++) {
      var w = Math.round(Math.sqrt(Math.max(0, rr * rr - dy * dy)))
      if (w <= 0) continue
      fillClip(g, r, cx - w, cy + dy, w * 2, 1, col)
    }
  }

  // 원호를 따라 점을 찍는다 — 회전하는 룬 링 연출용 (rect 밖으로는 그리지 않는다)
  function arcDots(g, r, cx, cy, rad, a0, a1, col, sz) {
    var steps = Math.max(6, Math.round(Math.abs(a1 - a0) * rad * 0.5))
    var s = Math.max(1, Math.round(sz || 2))
    for (var i = 0; i <= steps; i++) {
      var a = a0 + (a1 - a0) * (i / steps)
      var x = cx + Math.cos(a) * rad
      var y = cy + Math.sin(a) * rad
      fillClip(g, r, Math.round(x), Math.round(y), s, s, col)
    }
  }

  function dotStar(g, r, x, y, sz, col) {
    fillClip(g, r, x, y, sz, sz, col)
    if (sz >= 2) {
      fillClip(g, r, x - 1, y + 1, sz + 2, sz - 2, col)
      fillClip(g, r, x + 1, y - 1, sz - 2, sz + 2, col)
    }
  }

  function bannerText(g, font, text, cx, y, maxW, col) {
    var s = String(text === undefined || text === null ? '' : text)
    var w = strW(font, s)
    var scale = 1.4
    if (w > 0 && w * scale > maxW) scale = Math.max(0.72, maxW / w)
    var drawW = w * scale
    drawTextScaled(g, font, s, Math.round(cx - drawW / 2), y, scale, col, true)
    return drawW
  }

  // ══════════════════════════════════════════════════════════════
  // 단조 무대 — 배치 (forge_v15 stage.png 위에 모루 자리를 맞춘다)
  // ══════════════════════════════════════════════════════════════
  //  stage.png(1280×720) 실측값 — 모루 윗면 y 0.427 · 작업면 중심 x 0.575
  //  (텍스처를 바꿀 때는 이 두 값만 다시 재서 고치면 된다)
  var STAGE_SURF_Y = 0.427
  var STAGE_FACE_X = 0.575

  function stageLayout(sw, sh) {
    // 창 바깥으로는 마크 화면이 비친다 — 무대는 화면 가장자리에서 한 걸음 띄워 놓는다
    var m = clampInt(Math.min(sw, sh) * 0.045, 6, 16)
    var r = { x: m, y: m, w: sw - m * 2, h: sh - m * 2 }
    var hudH = clampInt(r.h * 0.135, 28, 38)
    var hud = { x: r.x + 5, y: r.y + 5, w: r.w - 10, h: hudH }
    var bg = texReady('stage')
    var iconScale = 0
    var rad = 0
    var anvil = null
    if (bg) {
      var surfaceY = r.y + r.h * STAGE_SURF_Y
      iconScale = clamp(sw / 115, 2.3, 4.4)
      anvil = {
        cx: r.x + r.w * STAGE_FACE_X,
        topY: surfaceY - 5,
        iconCy: surfaceY - iconScale * 8 - 1
      }
      rad = clampInt(r.w * 0.030, 10, 22)
    } else {
      var aw = clampInt(r.w * 0.34, 96, 200)
      var baseY = r.y + r.h - 40
      iconScale = clamp(aw / 42, 2.0, 3.4)
      anvil = {
        cx: r.x + Math.floor(r.w / 2),
        topY: baseY - 30,
        iconCy: baseY - 30 - Math.round(iconScale * 8) - 1
      }
      rad = clampInt(aw * 0.10, 10, 18)
    }
    return { sw: sw, sh: sh, r: r, hud: hud, anvil: anvil, iconScale: iconScale, bg: bg, rad: rad }
  }

  // 달궈진 정도 1(백황색) → 0(어두운 적색)
  function heatColor(heat) {
    var h = clamp(heat, 0, 1)
    var white = (0xFFFFF2C8 | 0)
    var orange = (0xFFFF8A2B | 0)
    var red = (0xFF6E1A0E | 0)
    if (h >= 0.5) return mixColor(orange, white, (h - 0.5) * 2)
    return mixColor(red, orange, h * 2)
  }

  // ── 무대 배경 ─────────────────────────────────────────────────
  function drawStageBackdrop(g, L, t) {
    var r = L.r
    if (L.bg) {
      blitTex(g, 'stage', r.x, r.y, r.w, r.h)
    } else {
      vgrad(g, r.x, r.y, r.w, r.h, (0xFF17171F | 0), (0xFF07070B | 0))
      var fy = L.anvil.topY + 30
      for (var i = 0; i < 16; i++) {
        var p = i / 15
        var half = Math.round(r.w * (0.34 - p * 0.22))
        var yy = fy - Math.round((15 - i) * r.h * 0.012)
        fillRect(g, L.anvil.cx - half, yy, half * 2, Math.round(r.h * 0.014) + 1, argb(8 + Math.round(18 * p * p), 0xFF7A3C))
      }
      vgrad(g, r.x, fy, r.w, r.y + r.h - fy, (0xFF241A14 | 0), (0xFF0A0705 | 0))
    }
    // 가장자리 어둡게 (무대 조명 느낌)
    for (var vd = 0; vd < 10; vd++) {
      fillRect(g, r.x, r.y + vd * 3, r.w, 3, argb(20 - vd * 1.8, 0x000000))
      fillRect(g, r.x, r.y + r.h - (vd + 1) * 3, r.w, 3, argb(16 - vd * 1.4, 0x000000))
    }
    for (var hd0 = 0; hd0 < 8; hd0++) {
      fillRect(g, r.x + hd0 * 3, r.y, 3, r.h, argb(16 - hd0 * 1.8, 0x000000))
      fillRect(g, r.x + r.w - (hd0 + 1) * 3, r.y, 3, r.h, argb(14 - hd0 * 1.6, 0x000000))
    }
    drawStageEmbers(g, L, t)
    // 금박 창틀
    box(g, r.x, r.y, r.w, r.h, T.brassDk)
    box(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, T.brassHi)
    box(g, r.x + 2, r.y + 2, r.w - 4, r.h - 4, argb(90, 0x000000))
    for (var rx = r.x + 10; rx < r.x + r.w - 6; rx += 26) {
      fillRect(g, rx, r.y + 2, 2, 2, T.brassLit)
      fillRect(g, rx, r.y + r.h - 4, 2, 2, T.brassMid)
    }
  }

  // 화로에서 떠오르는 불티
  function drawStageEmbers(g, L, t) {
    var cx = L.anvil.cx
    var fy = L.anvil.iconCy + L.iconScale * 10
    for (var k = 0; k < 18; k++) {
      var ph = hash01(k * 13 + 5)
      var life = 1 - ((t * 0.00030 + ph) % 1)
      var sx = cx + (hash01(k * 7 + 3) - 0.5) * L.r.w * 0.7
      var sy = fy - life * L.sh * 0.55
      var al2 = Math.round(150 * life * life)
      if (al2 < 8) continue
      dotStar(g, L.r, Math.round(sx), Math.round(sy), life > 0.78 ? 2 : 1, argb(al2, k % 3 === 0 ? 0xFFD98A : 0xFF7A45))
    }
  }

  // 코어에서 올라오는 빛 (아이템 뒤)
  function drawStageCoreGlow(g, L, t, heat) {
    var a = L.anvil
    var cx = a.cx
    var cy = a.iconCy
    var pulse = 0.72 + 0.28 * Math.sin(t * 0.005)
    for (var i = 6; i >= 1; i--) {
      fillCircleClip(g, L.r, cx, cy + 4, i * 9 + 6, argb(Math.round(11 * heat * pulse), 0xFF7A26))
    }
    // 장비가 앉은 자리의 앞쪽 반원 (모루를 가로지르지 않게)
    var ringW = Math.round(L.iconScale * 9)
    var ringY = a.topY + 1
    var ringH = Math.max(3, Math.round(ringW * 0.30))
    for (var dx = -ringW; dx <= ringW; dx++) {
      var kk = 1 - (dx * dx) / (ringW * ringW)
      if (kk <= 0) continue
      var yy = ringY + Math.round(Math.sqrt(kk) * ringH)
      fillRect(g, cx + dx, yy, 1, 1, argb(Math.round(150 * heat), 0xFFB060))
      fillRect(g, cx + dx, yy + 1, 1, 1, argb(Math.round(80 * heat), 0xFFF0C0))
    }
  }

  function drawStageItem(g, L, sg, t) {
    var a = L.anvil
    var scale = L.iconScale
    var el = sg.last ? (t - sg.last.t) : 99999
    var bump = 0
    if (sg.last && sg.last.grade === 'hit' && el >= 0 && el < 240) {
      bump = -Math.round(Math.sin((el / 240) * Math.PI) * 5)
    }
    var cx = a.cx
    var cy = a.iconCy + bump
    var half = Math.round(scale * 8)
    var heat = 0.4 + 0.25 * Math.sin(t * 0.005)
    if (sg.phase === 'result') heat = sg.outcome === 'destroy' ? 0.15 : 0.5
    for (var i = 3; i >= 1; i--) {
      fillCircleClip(g, L.r, cx, cy, half + i * 5, argb(Math.round(10 * heat), 0xFF7A45))
    }
    // 모루 위 그림자
    fillRect(g, cx - half, a.topY - 4, half * 2, 2, (0x77000000 | 0))
    if (sg.outcome === 'destroy' && sg.phase === 'result') return
    drawItemScaled(g, sg.item && sg.item.itemId ? sg.item.itemId : 'minecraft:anvil', cx, cy, scale)
  }

  // ── 목표 원 + 줄어드는 원(타이밍 링) ───────────────────────────
  function drawStageTarget(g, font, L, sg, t) {
    var tg = sg.target
    if (!tg) return
    var p = clamp((t - tg.t0) / tg.window, 0, 1)
    var zone = mgZoneOf(p)
    var inZone = zone === 0
    var cx = tg.x
    var cy = tg.y
    var rad = Math.max(5, Math.round(tg.r))
    var ringR = Math.round(mgRingR(tg, p))
    var pulse = 0.7 + 0.3 * Math.sin(t * 0.028)

    var hotRGB = 0xFFC46A
    var zRGB = 0x8CF5B0
    var edge = inZone ? zRGB : hotRGB
    var edgeA = inZone ? Math.round(200 + 55 * pulse) : 225

    var glowN = inZone ? 3 : 2
    for (var i = 0; i < glowN; i++) {
      var gx = rad + 3 + i * 3
      var ga = inZone ? Math.round((70 - i * 18) * pulse) : 26
      if (ga > 2) ringCircle(g, cx, cy, gx, argb(ga, edge), 1)
    }

    ringCircle(g, cx, cy, rad + 2, argb(120, 0x000000), 1)
    fillCircle(g, cx, cy, rad, argb(inZone ? 78 : 60, inZone ? zRGB : hotRGB))
    ringCircle(g, cx, cy, rad, argb(edgeA, edge), 2)
    ringCircle(g, cx, cy, Math.max(2, rad - 3), argb(inZone ? Math.round(120 * pulse) : 90, inZone ? 0xFFF6C8 : hotRGB), 1)
    fillRect(g, cx - rad - 4, cy, 4, 1, argb(170, edge))
    fillRect(g, cx + rad + 1, cy, 4, 1, argb(170, edge))
    fillRect(g, cx, cy - rad - 4, 1, 4, argb(170, edge))
    fillRect(g, cx, cy + rad + 1, 1, 4, argb(170, edge))

    if (ringR > 0) {
      var thick = inZone ? 3 : 2
      var ringA = inZone ? 255 : Math.round(185 + 55 * (1 - p))
      var rcol = inZone ? 0xEAFFF2 : (ringR <= rad * 1.9 ? 0xFFF0C0 : 0xFFE3B26A)
      ringCircle(g, cx, cy, ringR + 1, argb(120, 0x000000), 1)
      ringCircle(g, cx, cy, ringR + 3, argb(inZone ? 95 : 42, rcol), 1)
      ringCircle(g, cx, cy, ringR + 5, argb(inZone ? 52 : 24, rcol), 1)
      ringCircle(g, cx, cy, ringR, argb(ringA, rcol), thick)
      fillCircle(g, cx, cy, Math.max(1, Math.round(rad * 0.16)), argb(inZone ? 235 : 150, inZone ? 0xFFF6C8 : 0xFFE7C0))
    }

    // 타이밍 게이지 — 초록 칸 = 판정 구간, 흰 선 = 지금 위치
    var gw = Math.max(40, rad * 2 + 18)
    var gLeft = cx - Math.round(gw / 2)
    var gy = cy + rad + 9
    var limY = L.r.y + L.r.h - 30
    if (gy > limY) gy = limY
    var z0 = 1 - MG.ZONE_OUT / MG.RING_START
    var z1 = 1 - MG.ZONE_IN / MG.RING_START
    fillRect(g, gLeft - 1, gy - 1, gw + 2, 6, (0x99000000 | 0))
    fillRect(g, gLeft, gy, gw, 4, (0xFF2A1A12 | 0))
    fillRect(g, gLeft + gw * z0, gy, Math.max(1, gw * (z1 - z0)), 4, (0xFF2E8B5A | 0))
    var markX = gLeft + Math.round(gw * clamp(p, 0, 1))
    fillRect(g, markX - 1, gy - 2, 3, 8, inZone ? (0xFFFFE7A0 | 0) : (0xFFFFFFFF | 0))
  }

  // ── 타격감 — 흰 충격파 + 모루 위로 튀는 불꽃 ────────────────────
  function drawStageStrike(g, L, sg, t) {
    var last = sg.last
    if (!last) return
    var el = t - last.t
    if (el < 0) return
    var cx = last.x
    var cy = last.y

    if (last.grade !== 'hit') {
      if (el >= 520) return
      var mp = el / 520
      ringCircle(g, cx, cy, Math.round(10 + mp * 26), argb(Math.round(120 * (1 - mp)), 0x9AA2AF), 2)
      for (var k = 0; k < 6; k++) {
        var a2 = hash01(k * 5 + 2) * 6.2832
        var d2 = 6 + mp * 20
        dotStar(g, L.r, Math.round(cx + Math.cos(a2) * d2), Math.round(cy + Math.sin(a2) * d2), 1, argb(Math.round(140 * (1 - mp)), 0xE05A4A))
      }
      return
    }
    if (el >= 620) return

    if (el < 200) {
      var fp = 1 - el / 200
      var fr = Math.round(8 + (1 - fp) * 30)
      ringCircle(g, cx, cy, fr, argb(Math.round(210 * fp), 0xFFFFFF), 2)
      ringCircle(g, cx, cy, Math.round(fr * 0.55), argb(Math.round(140 * fp), 0xFFF2C8), 1)
      fillCircle(g, cx, cy, Math.round(5 + 4 * fp), argb(Math.round(120 * fp), 0xFFFFFF))
    }

    var n = 28
    for (var i = 0; i < n; i++) {
      var ang = (-Math.PI / 2) + (hash01(i * 7 + 3) - 0.5) * 2.4
      var sp = 45 + hash01(i * 11 + 1) * 110
      var vx = Math.cos(ang) * sp * 0.85
      var vy = Math.sin(ang) * sp
      var tt = el / 1000
      var px = cx + vx * tt
      var py = cy + vy * tt + 135 * tt * tt
      var fade = Math.pow(Math.max(0, 1 - el / 900), 1.1)
      var al = Math.round(250 * fade)
      if (al < 8) continue
      var sz = el < 420 ? 2 : 1
      dotStar(g, L.r, Math.round(px), Math.round(py), sz + 1, argb(Math.round(al * 0.28), 0xFF7A2E))
      dotStar(g, L.r, Math.round(px), Math.round(py), sz, argb(al, i % 3 === 0 ? 0xFFF6C85A : 0xFFB25A))
    }
    if (el >= 180 && el < 460) {
      var sp2 = (el - 180) / 280
      ringCircle(g, cx, cy, Math.round(14 + sp2 * 34), argb(Math.round(70 * (1 - sp2)), 0xFFD9A0), 1)
    }
  }

  // ── 문틀기(settle) 연출 — 불티가 장비로 빨려 들어가고 코어가 밝아진다 ──
  function drawStageSettleFx(g, L, sg, t) {
    var a = L.anvil
    var cx = a.cx
    var cy = a.iconCy
    var el = clamp(t - sg.t0, 0, STAGE.SETTLE_MS * 2)
    var p = el / (STAGE.SETTLE_MS * 2)
    // 장비로 모여드는 불티 16개
    for (var i = 0; i < 16; i++) {
      var ph = hash01(i * 17 + 3)
      var rad = (1 - p) * (26 + ph * 46) + 6
      var ang = ph * 6.2832 + p * 3.4 + i * 0.4
      var px = cx + Math.cos(ang) * rad
      var py = cy + Math.sin(ang) * rad * 0.75
      var al = Math.round(200 * (0.35 + 0.65 * p))
      dotStar(g, L.r, Math.round(px), Math.round(py), p > 0.6 ? 2 : 1, argb(al, i % 3 === 0 ? 0xFFF0C0 : 0xFFB060))
    }
    // 밝아지는 코어 링
    var ring = Math.round(10 + p * 30)
    ringCircle(g, cx, cy, ring, argb(Math.round(90 * (1 - p * 0.5)), 0xFFD98A), 2)
    ringCircle(g, cx, cy, Math.round(ring * 0.7), argb(Math.round(60 * (1 - p)), 0xFFFFFF), 1)
    // 모루 위 흰 섬광
    if (p > 0.55) {
      var fp = (p - 0.55) / 0.45
      fillCircleClip(g, L.r, cx, cy, Math.round(6 + fp * 10), argb(Math.round(70 * (1 - fp)), 0xFFF2C8))
    }
  }

  function drawStageGrade(g, font, L, sg, t) {
    var last = sg.last
    if (!last) return
    var el = t - last.t
    if (el < 0 || el >= STAGE.POPUP_MS) return
    var p = el / STAGE.POPUP_MS
    var rise = Math.round(12 * p)
    var alpha = Math.round(255 * (1 - p * 0.85))
    var label = ''
    var sub = ''
    var rgb = 0x8CF5B0
    if (last.grade === 'hit') { label = '성공!'; sub = '+1%p'; rgb = 0x8CF5B0 }
    else if (last.reason === 'early') { label = '실패!'; sub = '조금 빠름'; rgb = 0xE8C46A }
    else if (last.reason === 'late') { label = '실패!'; sub = '조금 느림'; rgb = 0xE8A05A }
    else if (last.reason === 'passed') { label = '실패!'; sub = ''; rgb = 0x9AA2AF }
    else { label = '실패!'; sub = '원 밖'; rgb = 0xE05A4A }
    var x = clampInt(last.x, L.r.x + 30, L.r.x + L.r.w - 30)
    var y = clampInt(last.y - 20 - rise, L.r.y + 16, L.r.y + L.r.h - 30)
    var sc = 1.5 + 0.3 * (1 - p)
    var tw = strW(font, label) * sc
    drawTextScaled(g, font, label, Math.round(x - tw / 2), y, sc, argb(alpha, rgb), true)
    drawCenterStr(g, font, sub, x, y + Math.round(13 * sc), argb(alpha, rgb), true)
  }

  function stageGradeLine(sg) {
    var parts = []
    var arr = sg.grades || []
    for (var i = 0; i < arr.length; i++) parts.push(arr[i] === 'hit' ? '성공' : '실패')
    var line = parts.join(' · ')
    if (line) line += '  →  +' + (sg.bonus || 0) + '%p'
    return line || ('+' + (sg.bonus || 0) + '%p')
  }

  // ── 상단 HUD ─────────────────────────────────────────────────
  function drawStageHud(g, font, L, state, t) {
    var sg = state.stage
    if (!sg) return
    var h = L.hud
    bevelBox(g, h.x, h.y, h.w, h.h, (0xFF23232F | 0), (0xFF0E0E15 | 0), T.brassDk)
    fillRect(g, h.x + 1, h.y + 1, h.w - 2, 1, argb(70, 0xFFFFFF))
    fillRect(g, h.x + 1, h.y + h.h - 2, h.w - 2, 1, T.brassMid)

    var item = sg.item
    var enh = sg.animFrom || 0
    var nm = item ? itemName(item.itemId) : '장비'
    var nameCol = enh > 0 ? S.enhColor(enh) : T.gold
    drawStr(g, font, fitText(font, nm, Math.floor(h.w * 0.34)), h.x + 7, h.y + 5, nameCol, true)
    var step = enh >= F.MAX_ENH ? ('+' + enh + ' 최고 단계') : ('+' + enh + ' → +' + Math.min(F.MAX_ENH, enh + 1))
    drawStr(g, font, step, h.x + 7, h.y + 15, argb(225, 0xFFF0B8), true)

    var rounds = F.MG_ROUNDS || 5
    var pw = 13
    var gap = 3
    var totalW = rounds * pw + (rounds - 1) * gap
    var px0 = h.x + Math.round(h.w / 2) - Math.round(totalW / 2)
    var py = h.y + 5
    for (var i = 0; i < rounds; i++) {
      var bx = px0 + i * (pw + gap)
      var done = i < sg.round
      var grade = done ? sg.grades[i] : ''
      var cur = !done && sg.phase !== 'result' && i === sg.round
      var top = done ? (grade === 'hit' ? (0xFFFFE7A8 | 0) : (0xFF34343E | 0)) : (0xFF1B1B26 | 0)
      var bot = done ? (grade === 'hit' ? (0xFFB07E14 | 0) : (0xFF1B1B26 | 0)) : (0xFF0C0C13 | 0)
      bevelBox(g, bx, py, pw, 8, top, bot, done && grade === 'hit' ? FX.gold : (0xFF4A3C2A | 0))
      if (done && grade !== 'hit') {
        thickLine(g, bx + 3, py + 2, bx + pw - 4, py + 6, T.redHi, 1.2)
        thickLine(g, bx + pw - 4, py + 2, bx + 3, py + 6, T.redHi, 1.2)
      }
      if (cur) {
        var pa = 0.5 + 0.5 * Math.sin(t * 0.01)
        box(g, bx - 1, py - 1, pw + 2, 10, argb(90 + Math.round(90 * pa), 0xFFB03A))
      }
    }
    drawCenterStr(g, font, sg.round + ' / ' + rounds, h.x + Math.floor(h.w / 2), py + 10, sg.round > 0 ? FX.gold : T.txtDim, true)

    var bonusTxt = '보너스 +' + (sg.bonus || 0) + '%p'
    drawRightStr(g, font, bonusTxt, h.x + h.w - 7, h.y + 5, sg.bonus > 0 ? FX.gold : T.txtDim, true)
    var oc = null
    try { oc = S.odds(enh, state.protectOn, state.luckOn, state.downProtectOn, sg.bonus) } catch (e) { oc = null }
    if (oc) {
      var succTxt = '성공 ' + oc.succ + '%'
      drawRightStr(g, font, succTxt, h.x + h.w - 7, h.y + 15, (0xFF9BE3B4 | 0), true)
    }
    var hint = sg.phase === 'result' ? 'ESC — 돌아가기' : 'ESC — 취소 (재료 미소모)'
    drawStr(g, font, fitText(font, hint, Math.floor(L.r.w * 0.5)), L.r.x + 8, L.r.y + L.r.h - 12, T.txtDim, true)
  }

  // ── 결과 팡! ─────────────────────────────────────────────────
  function drawStageResult(g, font, L, state, t) {
    var sg = state.stage
    if (!sg) return
    var el = t - sg.t0
    var out = sg.outcome || 'keep'
    var theme = resultTheme(out)
    var p = clamp(el / 1500, 0, 1)
    var cx = L.anvil.cx
    var cy = L.anvil.iconCy

    if (el < 300) {
      var fa = Math.round(150 * (1 - el / 300))
      fillRect(g, L.r.x + 3, L.r.y + 3, L.r.w - 6, L.r.h - 6, argb(fa, theme.flash))
    }

    // 성공·하락 때 장비 중심에서 퍼지는 링 2겹 (예전엔 resultTheme 안에 잘못
    // 들어가 있어 도달 불가 + 미정의 변수(p·g·cx·cy)였던 블록을 여기로 복원)
    if (out === 'success' || out === 'down') {
      for (var q = 0; q < 2; q++) {
        var qp = clamp((p - q * 0.18) / 0.7, 0, 1)
        if (qp <= 0 || qp >= 1) continue
        ringCircle(g, cx, cy, Math.round(16 + qp * 96), argb(Math.round(150 * (1 - qp)), out === 'success' ? 0xFFD98A : 0xFF7A45), q === 0 ? 2 : 1)
      }
    }

    var n = out === 'success' ? 26 : (out === 'down' ? 14 : (out === 'destroy' ? 20 : 10))
    for (var i = 0; i < n; i++) {
      var ang = (i / n) * 6.2832 + hash01(i * 11 + 5) * 0.6
      var sp = 30 + hash01(i * 17 + 2) * 84
      var dd = sp * Math.min(1, p * 1.2)
      var px = cx + Math.cos(ang) * dd
      var py = cy + Math.sin(ang) * dd * 0.8
      if (out === 'destroy') py += 26 * p * p
      var fade = Math.max(0, 1 - Math.max(0, p - 0.3) / 0.7)
      var al = Math.round(235 * fade)
      if (al < 8) continue
      dotStar(g, L.r, Math.round(px), Math.round(py), p < 0.45 ? 2 : 1, argb(al, i % 4 === 0 ? theme.spark2 : theme.spark1))
    }

    if (out === 'destroy') {
      for (var k = 0; k < 12; k++) {
        var ang2 = hash01(k * 9 + 4) * 6.2832
        var d2 = (10 + hash01(k * 5 + 1) * 30) * Math.min(1, p * 1.4)
        var fx = cx + Math.cos(ang2) * d2
        var fy = cy + Math.sin(ang2) * d2 * 0.8 + 22 * p * p
        var fs = (k % 3 === 0) ? 4 : 3
        var al2 = Math.round(240 * Math.max(0, 1 - p * 0.8))
        fillClip(g, L.r, Math.round(fx), Math.round(fy), fs, fs, argb(al2, 0xB9C6D6))
      }
    }

    var bw = Math.min(L.r.w - 30, 330)
    var bh = 34
    var bx = cx - Math.floor(bw / 2)
    // 결과 배너는 모루 아래쪽(불꽃 위)에 — 장비 아이콘과 겹치지 않게
    var by = Math.round(Math.min(L.r.y + L.r.h * 0.60, L.r.y + L.r.h - 92))
    var shake = 0
    if ((out === 'down' || out === 'destroy') && el < 420) {
      shake = Math.round(Math.sin(el * 0.11) * (out === 'destroy' ? 4 : 3) * (1 - el / 420))
    }
    fillRect(g, bx + shake + 2, by + 3, bw, bh, (0x88000000 | 0))
    bevelBox(g, bx + shake, by, bw, bh, theme.plateTop, theme.plateBot, theme.line)
    fillRect(g, bx + shake + 2, by + 1, bw - 4, 1, argb(70, 0xFFFFFF))
    bannerText(g, font, sg.banner, cx + shake, by + 9, bw - 18, theme.text)
    if (sg.sub) drawCenterStr(g, font, fitText(font, sg.sub, bw - 14), cx + shake, by + bh + 5, theme.sub, true)

    var line = stageGradeLine(sg)
    drawCenterStr(g, font, fitText(font, line, L.r.w - 40), cx, by + bh + 19, T.txtDim, true)
  }

  // ══════════════════════════════════════════════════════════════
  // 스테이지 한 프레임
  // ══════════════════════════════════════════════════════════════
  function drawStage(g, font, sw, sh, state, t, mx, my, out) {
    var L = stageLayout(sw, sh)
    var sg = state.stage
    if (!sg) return
    // 무대 바깥은 원래 마크 화면이 어두운 틴트 너머로 보이게 둔다
    g.fill(0, 0, sw, sh, (0x99000000 | 0))
    drawStageBackdrop(g, L, t)

    var heat = 0.75
    if (sg.target) heat = 1 - clamp((t - sg.target.t0) / sg.target.window, 0, 1) * 0.75
    if (sg.phase === 'result') heat = sg.outcome === 'destroy' ? 0.15 : 0.9

    var shakeX = 0
    var shakeY = 0
    if (sg.shakeT && t - sg.shakeT < STAGE.SHAKE_MS) {
      var k = 1 - (t - sg.shakeT) / STAGE.SHAKE_MS
      shakeX = Math.round(Math.sin((t - sg.shakeT) * 0.09) * 4 * k)
      shakeY = Math.round(Math.cos((t - sg.shakeT) * 0.13) * 3 * k)
    }
    var shook = false
    if (shakeX !== 0 || shakeY !== 0) {
      try { g.pose().pushPose(); g.pose().translate(shakeX, shakeY, 0); shook = true } catch (e) { shook = false }
    }

    drawStageCoreGlow(g, L, t, heat)
    drawStageItem(g, L, sg, t)
    if (sg.phase === 'settle') drawStageSettleFx(g, L, sg, t)
    if (sg.phase === 'aim' && sg.target) drawStageTarget(g, font, L, sg, t)
    drawStageStrike(g, L, sg, t)
    drawStageGrade(g, font, L, sg, t)

    if (shook) { try { g.pose().popPose() } catch (e2) {} }

    drawStageHud(g, font, L, state, t)

    var hint = ''
    var hintCol = T.txt
    if (sg.phase === 'intro') hint = '장비를 모루 위에 올린다...'
    else if (sg.phase === 'aim') {
      var hp = sg.target ? (t - sg.target.t0) / sg.target.window : 0
      hint = '줄어드는 원이 목표 원에 닿는 순간, 원 안을 클릭!'
      hintCol = (sg.target && mgZoneOf(hp) === 0) ? (0xFF8CF5B0 | 0) : FX.gold
    } else if (sg.phase === 'settle') hint = '모루가 빛난다...'
    if (hint) {
      var hw = strW(font, hint)
      var hx = Math.round(L.anvil.cx - hw / 2)
      var hy = L.r.y + L.r.h - 26
      fillRect(g, hx - 6, hy - 3, hw + 12, 14, (0x99000000 | 0))
      drawStr(g, font, hint, hx, hy, hintCol, true)
    }

    if (sg.phase === 'result') {
      drawStageResult(g, font, L, state, t)
      var el = t - sg.t0
      var ready = el >= STAGE.CONFIRM_MS
      var bw = 92
      var bh = 18
      var bx = L.r.x + L.r.w - bw - 10
      var by = L.r.y + L.r.h - bh - 8
      var hov = hit(mx, my, bx, by, bw, bh)
      drawBrassButton(g, font, bx, by, bw, bh, '확인', 'gold', ready, ready && hov)
      if (el >= STAGE.CLICK_RETURN_MS) {
        var ct = '스테이지 클릭'
        drawStr(g, font, ct, bx - 6 - strW(font, ct), by + 5, T.txtDim, true)
      }
      if (out) out.push({ x: bx, y: by, w: bw, h: bh, action: 'confirm' })
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 레이아웃 — 상단 명판 · 탭 3종 · 좌 장비 목록 · 중앙 융합로 · 우 정보 · 하단 콘솔
  // ══════════════════════════════════════════════════════════════
  function layoutOf(sw, sh) {
    // 창 바깥 가장자리로는 마크 화면이 비쳐 보이게 — 배경 그림은 깔지 않고 어두운 틴트만 준다
    var W = Math.min(478, Math.max(400, sw - 20))
    var H = Math.min(268, Math.max(226, sh - 14))
    var x = Math.floor((sw - W) / 2)
    var y = Math.floor((sh - H) / 2)
    var inner = 28          // forge_v15 window.png 의 금박 테두리 안쪽 — 콘텐츠는 테두리를 덮지 않는다
    var titleH = 26
    var tabY = y + 30
    var tabH = 17
    var consoleH = clampInt(H * 0.204, 48, 54)
    var consoleY = y + H - 26 - consoleH
    var bodyY = tabY + tabH + 3
    var bodyH = Math.max(60, consoleY - 4 - bodyY)
    var availW = W - inner * 2
    var leftW = clampInt(availW * 0.252, 100, 126)
    var rightW = clampInt(availW * 0.196, 82, 100)
    var gap = 6
    var heroW = availW - leftW - rightW - gap * 2
    var tabN = 3
    var gapTab = 3
    var refW = 54
    var refX = x + W - 28 - refW
    var tabLeft = x + inner
    var tabRight = refX - 4
    var tabW = Math.floor(((tabRight - tabLeft) - gapTab * (tabN - 1)) / tabN)
    if (tabW > 74) tabW = 74
    if (tabW < 44) tabW = 44
    var tabsTotal = tabW * tabN + gapTab * (tabN - 1)
    var tabX = tabLeft + Math.floor((tabRight - tabLeft - tabsTotal) / 2)
    return {
      sw: sw, sh: sh,
      x: x, y: y, w: W, h: H,
      title: { x: x + Math.floor((W - 150) / 2), y: y + 3, w: 150, h: titleH },
      tabX: tabX, tabY: tabY, tabW: tabW, tabH: tabH,
      refX: refX, refW: refW,
      bodyY: bodyY, bodyH: bodyH,
      left: { x: x + inner, y: bodyY, w: leftW, h: bodyH },
      hero: { x: x + inner + leftW + gap, y: bodyY, w: heroW, h: bodyH },
      right: { x: x + inner + leftW + gap + heroW + gap, y: bodyY, w: rightW, h: bodyH },
      console: { x: x + inner, y: consoleY, w: availW, h: consoleH }
    }
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // ══════════════════════════════════════════════════════════════
  // 창 크롬 — 흑요석 창틀 + 금박 명판 + 탭 3종 + 자원 칩
  // ══════════════════════════════════════════════════════════════
  function drawBackdrop(g, sw, sh, L) {
    g.fill(0, 0, sw, sh, (0x99000000 | 0))
    // 창 그림자 (텍스처의 실루엣을 그대로 쓴다)
    if (!blitTex(g, 'shadow', L.x + 3, L.y + 4, L.w, L.h)) {
      fillRect(g, L.x + 3, L.y + 4, L.w, L.h, (0x55000000 | 0))
    }
  }

  function drawWindowBase(g, L) {
    if (blitTex(g, 'window', L.x, L.y, L.w, L.h)) return
    // 폴백 — 텍스처가 없어도 같은 톤으로
    vgrad(g, L.x, L.y, L.w, L.h, (0xFF1E1E2A | 0), (0xFF0A0A10 | 0))
    box(g, L.x, L.y, L.w, L.h, T.brassDk)
    box(g, L.x + 2, L.y + 2, L.w - 4, L.h - 4, T.brassHi)
    box(g, L.x + 3, L.y + 3, L.w - 6, L.h - 6, T.brassMid)
    for (var i = 0; i < 3; i++) {
      box(g, L.x + 5 + i, L.y + 5 + i, L.w - 10 - i * 2, L.h - 10 - i * 2, argb(90 - i * 20, 0x000000))
    }
  }

  // 제목 명판 「장비 강화」
  // 제목 명판 — 흑요석 판 + 금박 필리그리 + 모루 문장
  function drawTitlePlate(g, font, L, text) {
    var r = L.title
    if (blitTex(g, 'title', r.x, r.y, r.w, r.h)) {
      drawFitCentered(g, font, text, r.x + r.w / 2, r.y + Math.round(r.h * 0.30), r.w - 64, 1.45, T.gold, true)
      return
    }
    bevelBox(g, r.x + 12, r.y + 4, r.w - 24, r.h - 8, T.brassMid, T.brassDk, T.brassHi)
    drawFitCentered(g, font, text, r.x + r.w / 2, r.y + 9, r.w - 52, 1.32, T.gold, true)
  }

  function tabInfo() {
    return [
      { id: 'enhance', label: '강화' },
      { id: 'repair', label: '수리' },
      { id: 'lock', label: '잠금' }
    ]
  }

  function drawTabs(g, font, L, activeId, mx, my, pushClick) {
    var tabs = tabInfo()
    var y = L.tabY
    var h = L.tabH
    for (var i = 0; i < tabs.length; i++) {
      var t = tabs[i]
      var x = L.tabX + i * (L.tabW + 3)
      var sel = activeId === t.id
      var hov = hit(mx, my, x, y, L.tabW, h)
      if (blitTex(g, sel ? 'tabOn' : 'tabOff', x, y, L.tabW, h)) {
        if (hov && !sel) fillRect(g, x + 2, y + 2, L.tabW - 4, h - 4, argb(24, 0xFFFFFF))
        if (sel) fillRect(g, x + 3, y + h - 4, L.tabW - 6, 2, argb(170, 0xFF9A3C))
      } else {
        bevelBox(g, x, y, L.tabW, h - 3, sel ? (0xFF33291A | 0) : (0xFF17171F | 0), sel ? (0xFF1A140C | 0) : (0xFF0C0C12 | 0), sel ? T.brassHi : T.brassDk)
      }
      drawFitCentered(g, font, t.label, x + L.tabW / 2, y + Math.round((h - 8) / 2) - 1, L.tabW - 10, 1.05, sel ? T.gold : T.txtDim, true)
      if (pushClick) pushClick(x, y, L.tabW, h, 'tab:' + t.id)
    }
  }

  // 자원 칩 (아이콘 + 값) — 오른쪽 위
  function drawChip(g, font, x, y, itemId, text, col, money) {
    var tw = strW(font, text)
    var w = tw + 21
    var h = 16
    fillRect(g, x + 1, y + 2, w, h, (0x66000000 | 0))
    vgrad(g, x, y, w, h, (0xFF23232F | 0), (0xFF0E0E15 | 0))
    box(g, x, y, w, h, T.brassDk)
    fillRect(g, x + 1, y + 1, w - 2, 1, argb(60, 0xF6DCA0))
    if (money) drawMoneyIcon(g, x + 1, y, 16)
    else drawItem(g, itemId, x + 1, y)
    drawStr(g, font, text, x + 18, y + 4, col || T.txt, true)
    return w
  }

  // 새로고침 작은 버튼 (탭 줄 오른쪽)
  function drawRefreshBtn(g, font, x, y, hovered) {
    var w = 54
    var h = 18
    fillRect(g, x + 1, y + 2, w, h, (0x66000000 | 0))
    vgrad(g, x, y, w, h, hovered ? (0xFF33333F | 0) : (0xFF23232F | 0), hovered ? (0xFF191922 | 0) : (0xFF0E0E15 | 0))
    box(g, x, y, w, h, hovered ? T.brassHi : T.brassDk)
    fillRect(g, x + 1, y + 1, w - 2, 1, argb(70, 0xF6DCA0))
    // 순환 화살표 글리프
    ringCircle(g, x + 9, y + 9, 4, T.brassHi, 1)
    fillRect(g, x + 11, y + 3, 4, 2, T.brassHi)
    fillRect(g, x + 13, y + 5, 2, 2, T.brassHi)
    drawStr(g, font, '새로고침', x + 17, y + 5, hovered ? T.gold : T.txtDim, true)
    return w
  }

  // 관리자 무료 모드 배지 — 창 왼쪽 위
  // 관리자 무료 배지 — 적색 명판 (freeAdmin=1 일 때만)
  function drawAdminBadge(g, font, L, st, t) {
    if (!st || !st.freeMode) return
    var label = '관리자 무료'
    var w = strW(font, label) + strW(font, '· 비용 0') + 26
    var x = L.x + 7
    var y = L.y + 6
    var h = 16
    var pulse = 0.5 + 0.5 * Math.sin((t || 0) * 0.006)
    fillRect(g, x + 1, y + 2, w, h, (0x66000000 | 0))
    vgrad(g, x, y, w, h, (0xFF5A1E14 | 0), (0xFF2A0C08 | 0))
    box(g, x, y, w, h, (0xFFFF9A6A | 0))
    fillRect(g, x + 1, y + 1, w - 2, 1, argb(90 + Math.round(60 * pulse), 0xFFD3A0))
    fillCircle(g, x + 9, y + 8, 4, (0xFF9E2B1E | 0))
    ringCircle(g, x + 9, y + 8, 3, argb(200, 0xFFD3A0), 1)
    fillRect(g, x + 8, y + 7, 3, 3, (0xFFFFE08A | 0))
    drawStr(g, font, label, x + 18, y + 4, (0xFFFFE9A8 | 0), true)
    drawStr(g, font, '· 비용 0', x + 18 + strW(font, label) + 2, y + 4, T.brassHi, true)
  }

  function drawClose(g, font, x, y, hovered) {
    if (blitTex(g, 'close', x, y, 16, 16)) {
      if (hovered) fillRect(g, x + 1, y + 1, 14, 14, argb(70, 0xFF5A3A))
      return
    }
    if (hovered) {
      vgrad(g, x, y, 16, 16, T.redHi, T.redDk)
      box(g, x, y, 16, 16, (0xFFFFD0C0 | 0))
    } else {
      vgrad(g, x, y, 16, 16, (0xFF2C2C3A | 0), (0xFF12121A | 0))
      box(g, x, y, 16, 16, T.brassDk)
      fillRect(g, x + 1, y + 1, 14, 1, argb(70, 0xF6DCA0))
    }
    drawCenterStr(g, font, '×', x + 8, y + 4, T.white, true)
  }

  // ══════════════════════════════════════════════════════════════
  // 패널 · 위젯
  // ══════════════════════════════════════════════════════════════
  function drawPanel(g, r) {
    if (blitNine(g, 'panel', r.x, r.y, r.w, r.h, 72, 10)) return
    vgrad(g, r.x, r.y, r.w, r.h, (0xFF1E1E2A | 0), (0xFF0C0C13 | 0))
    box(g, r.x, r.y, r.w, r.h, T.brassDk)
    box(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, T.brassMid)
  }

  function drawInset(g, x, y, w, h) {
    if (blitNine(g, 'inset', x, y, w, h, 36, 4)) return
    vgrad(g, x, y, w, h, (0xFF17171F | 0), (0xFF09090F | 0))
    box(g, x, y, w, h, (0xFF0C0805 | 0))
  }

  // 패널 머리띠 (작은 황동 띠 + 제목)
// 패널 머리 — 제목 + 금박 구분선
  function drawPanelHead(g, font, r, title, sub) {
    var h = 13
    var y = r.y + 2
    drawInset(g, r.x + 2, y, r.w - 4, h)
    fillRect(g, r.x + 2, y, r.w - 4, 1, argb(70, 0xF6DCA0))
    drawStr(g, font, fitText(font, title, r.w - 26), r.x + 5, y + 3, T.gold, true)
    if (sub) drawRightStr(g, font, sub, r.x + r.w - 5, y + 3, T.txtDim, true)
    return y + h + 2
  }

  function toneOf(tone) {
    if (tone === 'gold') return { top: (0xFFE0B45E | 0), bot: (0xFF8A5A18 | 0), line: T.brassHi, text: T.txtInk }
    if (tone === 'danger') return { top: (0xFFC9553E | 0), bot: (0xFF6E1E12 | 0), line: (0xFFF08A70 | 0), text: T.white }
    if (tone === 'cyan') return { top: (0xFF3E8FA8 | 0), bot: (0xFF164450 | 0), line: T.cyan, text: T.white }
    if (tone === 'ghost') return { top: (0xFF2A2A38 | 0), bot: (0xFF12121A | 0), line: T.brassDk, text: T.txt }
    return { top: (0xFF2E2E3E | 0), bot: (0xFF14141E | 0), line: T.brassDk, text: T.txt }
  }

  function drawBrassButton(g, font, x, y, w, h, label, tone, enabled, hovered) {
    var texName = !enabled ? 'buttonOff' : (tone === 'danger' ? 'buttonDanger' : 'buttonGold')
    if (blitTex(g, texName, x, y, w, h)) {
      if (enabled && hovered) fillRect(g, x + 2, y + 2, w - 4, h - 4, argb(36, 0xFFFFFF))
      var tcol = !enabled ? (0xFFB8AC94 | 0) : (tone === 'danger' ? (0xFFFFE2D2 | 0) : T.txtInk)
      drawFitCentered(g, font, label, x + w / 2, y + Math.round((h - 8) / 2), w - 14, h >= 30 ? 1.3 : 1.0, tcol, tone === 'danger')
      return
    }
    var c = toneOf(tone)
    var top = enabled ? c.top : (0xFF4A3E30 | 0)
    var bot = enabled ? c.bot : (0xFF241C14 | 0)
    if (enabled && hovered) {
      top = mixColor(c.top, T.white, 0.20)
      bot = mixColor(c.bot, T.white, 0.06)
    }
    fillRect(g, x + 1, y + 2, w, h, (0x66000000 | 0))
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, enabled ? c.line : (0xFF5A4C3A | 0))
    fillRect(g, x + 1, y + 1, w - 2, 1, enabled ? argb(110, 0xFFFFFF) : argb(40, 0xFFFFFF))
    fillRect(g, x + 1, y + h - 2, w - 2, 1, (0x66000000 | 0))
    drawFitCentered(g, font, label, x + w / 2, y + Math.round((h - 8) / 2), w - 8, 1.0, enabled ? c.text : (0xFFA89A80 | 0), enabled && tone !== 'gold')
  }

  // 원형 계기 — 눈금판 + 바늘 (성공 확률)
  // 원형 계기 — 금박 테 + 흑요석 눈금판 + 용광로 코어 + 바늘 (성공 확률)
  function drawGauge(g, font, cx, cy, size, pct, labelText) {
    var s = Math.round(size)
    var x = Math.round(cx - s / 2)
    var y = Math.round(cy - s / 2)
    if (!blitTex(g, 'gauge', x, y, s, s)) {
      fillCircle(g, cx, cy, s / 2, T.brassMid)
      fillCircle(g, cx, cy, s / 2 - 3, (0xFF14141E | 0))
    }
    var p = clamp(pct, 0, 100) / 100
    var rad = s * 0.34
    var ang = (210 - 240 * p) * Math.PI / 180.0
    var nx = cx + Math.cos(ang) * rad * 0.92
    var ny = cy - Math.sin(ang) * rad * 0.92
    var tx = cx - Math.cos(ang) * rad * 0.28
    var ty = cy + Math.sin(ang) * rad * 0.28
    thickLine(g, tx, ty, nx, ny, (0xFF3A120A | 0), 3)
    thickLine(g, tx, ty, nx, ny, (0xFFFF7A5A | 0), 1.6)
    fillCircle(g, cx, cy, Math.max(2, s * 0.045), T.brassHi)
    fillCircle(g, cx, cy, Math.max(1, s * 0.025), T.brassLit)
    if (labelText) drawFitCentered(g, font, labelText, cx, cy + Math.round(s * 0.115), s * 0.5, 1.1, T.gold, true)
  }

  // 확률 카드 (성공/유지/하락/파괴) — 흑요석 카드 + 금박 모서리 + 아이콘
  function drawOddsTile(g, font, x, y, w, h, label, value, rgb, mark, dim) {
    var texName = mark === 'up' ? 'tileSucc' : (mark === 'same' ? 'tileStay' : (mark === 'down' ? 'tileDown' : 'tileDestroy'))
    if (blitTex(g, texName, x, y, w, h)) {
      if (dim) fillRect(g, x + 1, y + 1, w - 2, h - 2, argb(150, 0x06060A))
      drawFitCentered(g, font, label, x + w / 2, y + h - 23, w - 6, 0.92, dim ? T.txtFaint : T.txtDim, true)
      drawFitCentered(g, font, value + '%', x + w / 2, y + h - 14, w - 4, 1.22, dim ? T.txtFaint : rgb, true)
      return
    }
    var top = mixColor((0xFF1B1B26 | 0), rgb, dim ? 0.08 : 0.22)
    var bot = mixColor((0xFF0B0B11 | 0), rgb, dim ? 0.04 : 0.10)
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, dim ? (0xFF4A4234 | 0) : argb(210, rgb))
    fillRect(g, x + 1, y + 1, w - 2, 1, argb(dim ? 26 : 80, 0xFFFFFF))
    drawFitCentered(g, font, label, x + w / 2, y + h - 23, w - 6, 0.92, dim ? T.txtFaint : T.txtDim, true)
    drawFitCentered(g, font, value + '%', x + w / 2, y + h - 14, w - 4, 1.22, dim ? T.txtFaint : rgb, true)
    var my = y + 6
    var mx0 = x + Math.round(w / 2)
    if (mark === 'up') {
      thickLine(g, mx0 - 5, my + 6, mx0 - 1, my + 10, argb(dim ? 90 : 235, rgb), 2.2)
      thickLine(g, mx0 - 1, my + 10, mx0 + 6, my, argb(dim ? 90 : 235, rgb), 2.2)
    } else if (mark === 'down') {
      fillRect(g, mx0 - 2, my, 4, 7, argb(dim ? 90 : 235, rgb))
      fillRect(g, mx0 - 5, my + 6, 10, 2, argb(dim ? 90 : 235, rgb))
      fillRect(g, mx0 - 2, my + 8, 4, 2, argb(dim ? 90 : 235, rgb))
    } else if (mark === 'same') {
      fillRect(g, mx0 - 5, my + 3, 10, 3, argb(dim ? 90 : 235, rgb))
      fillRect(g, mx0 - 5, my + 8, 10, 1, argb(dim ? 60 : 160, rgb))
    } else {
      thickLine(g, mx0 - 4, my + 1, mx0 + 4, my + 9, argb(dim ? 80 : 235, rgb), 2.0)
      thickLine(g, mx0 + 4, my + 1, mx0 - 4, my + 9, argb(dim ? 80 : 235, rgb), 2.0)
    }
  }

  // 보호권 토글 칩 — [아이콘][이름][개수][ON/OFF 알약] · 클릭 영역 = 칩 전체
  function drawSwitchRow(g, font, x, y, w, h, itemId, label, count, on, enabled, hovered, freeMode) {
    var ch2 = h - 2
    var cy2 = y + 1
    if (!blitTex(g, on ? 'chipOn' : 'chipOff', x, cy2, w, ch2)) {
      vgrad(g, x, cy2, w, ch2, on ? (0xFF2E2A1A | 0) : (0xFF17171F | 0), on ? (0xFF191610 | 0) : (0xFF0C0C12 | 0))
      box(g, x, cy2, w, ch2, on ? T.brassHi : T.brassDk)
    }
    if (!enabled) fillRect(g, x + 1, cy2 + 1, w - 2, ch2 - 2, argb(120, 0x050508))
    if (hovered && enabled) fillRect(g, x + 2, cy2 + 2, w - 4, ch2 - 4, argb(30, 0xFFF0B8))
    var sw = 22
    var sx = x + w - sw - 3
    var sy = cy2 + Math.round((ch2 - 9) / 2)
    drawItem(g, itemId, x + 2, cy2 + Math.round((ch2 - 16) / 2))
    var nameX = x + 19
    var cnt = String(count)
    var cntW = freeMode ? 0 : strW(font, cnt) + 3
    var nameW = sx - cntW - nameX - 2
    var shown = label
    if (strW(font, shown) > nameW) {
      var short2 = String(label).substring(0, 2)
      shown = (strW(font, short2) <= nameW) ? short2 : fitText(font, label, nameW)
    }
    drawStr(g, font, shown, nameX, cy2 + Math.round((ch2 - 8) / 2), freeMode ? T.gold : (enabled ? (on ? T.gold : T.txt) : T.txtFaint), true)
    if (freeMode) {
      fillRect(g, sx - 4, sy - 2, sw + 6, 13, (0xFF14301E | 0))
      box(g, sx - 4, sy - 2, sw + 6, 13, (0xFF4FC98A | 0))
      drawCenterStr(g, font, '무료', sx + Math.round(sw / 2) - 1, sy, (0xFF9BE3B4 | 0), true)
      return
    }
    drawRightStr(g, font, cnt, sx - 3, cy2 + Math.round((ch2 - 8) / 2), count > 0 ? (on ? (0xFF9BE3B4 | 0) : T.brassHi) : T.red, true)
    if (blitTex(g, on ? 'switchOn' : 'switchOff', sx, sy, sw, 9)) {
      if (!enabled) fillRect(g, sx, sy, sw, 9, argb(120, 0x000000))
    } else {
      bevelBox(g, sx, sy, sw, 9, on ? T.green : (0xFF2A2A36 | 0), on ? T.greenDk : (0xFF12121A | 0), T.brassDk)
      fillCircle(g, on ? sx + sw - 5 : sx + 5, sy + 4, 3, on ? T.white : T.txtFaint)
    }
  }

  // 대형 실행 버튼 — 금박 명판 (강화하기) / 적색 명판 (위험) / 어두운 명판 (불가)
  function drawLever(g, font, x, y, w, h, label, enabled, hovered, tone) {
    var hot = enabled && hovered
    var texName = !enabled ? 'buttonOff' : (tone === 'danger' ? 'buttonDanger' : 'buttonGold')
    if (blitTex(g, texName, x, y, w, h)) {
      if (hot) {
        fillRect(g, x + 3, y + 3, w - 6, h - 6, argb(42, 0xFFFFFF))
        box(g, x + 1, y + 1, w - 2, h - 2, argb(200, 0xFFF0B8))
      }
    } else {
      var c = toneOf(enabled ? tone : 'ghost')
      vgrad(g, x, y, w, h, hot ? mixColor(c.top, T.white, 0.18) : c.top, c.bot)
      box(g, x, y, w, h, c.line)
      box(g, x + 3, y + 3, w - 6, h - 6, T.brassDk)
    }
    var col = !enabled ? (0xFFB8AC94 | 0) : (tone === 'danger' ? (0xFFFFE2D2 | 0) : T.txtInk)
    var sc = h >= 44 ? 1.55 : 1.25
    drawFitCentered(g, font, label, x + w / 2, y + Math.round(h / 2 - 5 * sc), w - 16, sc, col, tone === 'danger' && enabled)
  }

  function drawMiniSlot(g, x, y, w, h, selected) {
    if (blitTex(g, selected ? 'slotSel' : 'slot', x, y, w, h)) return
    vgrad(g, x, y, w, h, T.slotIn, T.slotIn2)
    box(g, x, y, w, h, selected ? T.gold : T.brassDk)
  }

  // 20칸 강화 게이지
  // 20칸 강화 게이지
  function drawCellBar(g, x, y, w, h, level, maxLevel) {
    var n = maxLevel
    var gap = 1
    var cw = Math.floor((w - gap * (n - 1)) / n)
    if (!(cw > 0) || !(h > 0)) return
    for (var i = 0; i < n; i++) {
      var cxp = x + i * (cw + gap)
      var on = i < level
      if (on) {
        var col = S.enhColor(i + 1)
        vgrad(g, cxp, y, cw, h, mixColor(col, T.white, 0.35), mixColor(col, T.ink, 0.30))
        box(g, cxp, y, cw, h, mixColor(col, T.white, 0.55))
      } else {
        fillRect(g, cxp, y, cw, h, (0xFF1B1B26 | 0))
        box(g, cxp, y, cw, h, (0xFF3A3428 | 0))
      }
    }
  }

  // 각인 슬롯 한 칸
  // 상태 문구 토스트
  // 상태 문구 토스트 — 황동 명판
  function drawStatus(g, font, L, msg) {
    if (!msg) return
    var text = fitText(font, msg, L.w - 80)
    var tw = strW(font, text)
    var w = tw + 22
    var x = L.x + Math.floor((L.w - w) / 2)
    var y = L.console.y - 13
    fillRect(g, x + 1, y + 2, w, 12, (0x66000000 | 0))
    vgrad(g, x, y, w, 11, (0xFF23232F | 0), (0xFF0E0E15 | 0))
    box(g, x, y, w, 11, T.brassHi)
    fillRect(g, x + 4, y + 4, 3, 3, T.gold)
    drawStr(g, font, text, x + 10, y + 2, T.txt, true)
  }


  // ── 각인 칸 헬퍼 (감정 등급 + 진짜 마법부여) ──────────────────
  function slotList(item) {
    var out = []
    var arr = (item && item.slots) ? item.slots : []
    for (var i = 0; i < arr.length; i++) if (arr[i] && arr[i].id) out.push(arr[i])
    return out
  }

  function gradeTotal(item) {
    return S.gradeSlots(S.gradeIdOf(item ? item.grade : ''))
  }

  function slotLabel(e) {
    return S.enchName(e.id) + ' ' + S.roman(e.lv)
  }

  // 툴팁은 z=500 에 그린다.
  //   목록 아이콘(g.renderItem)은 z=150, 글자는 z+0.03 에 놓이므로 툴팁 배경(z=0)을
  //   뚫고 올라왔다 (2026-12-15 형락님 제보 "강화에 UI 뒤에있는거 고쳐").
  //   배경·테두리·글자를 한 번에 올려서 목록 위에 완전히 덮이게 한다.
  //   (RPG 툴팁 카드 Tooltip_Client_v1 은 z=800 에 그리므로 이 아래에 있다)
  var TOOLTIP_Z = 500

  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    var maxW = 0
    for (var i = 0; i < lines.length; i++) {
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
      fillRect(g, tx - 1, ty - 1, boxW + 2, boxH + 2, (0x70000000 | 0))
      vgrad(g, tx, ty, boxW, boxH, (0xFF22222E | 0), (0xFF0E0E15 | 0))
      box(g, tx, ty, boxW, boxH, T.brassMid)
      for (var j = 0; j < lines.length; j++) {
        drawStr(g, font, String(lines[j].text), tx + 5, ty + 4 + j * 10, (lines[j].color | 0), true)
      }
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 왼쪽 — 장비 목록 (목록 · 20칸 강화 단계)
  // ══════════════════════════════════════════════════════════════
  var ROW_H = 20

  function drawDex(g, font, L, state, item, mx, my, pushClick) {
    var r = L.left
    drawPanel(g, r)
    var y = drawPanelHead(g, font, r, '장비 목록', (state.items || []).length + '개')
    var enh = item ? (item.enh || 0) : 0
    var stepTxt = item ? (enh >= F.MAX_ENH ? ('+' + enh + ' 최고 단계') : ('+' + enh + ' → +' + Math.min(F.MAX_ENH, enh + 1))) : ''
    var stepW = item ? strW(font, stepTxt) : 0
    var labelTxt = (r.w - 10 - stepW - 8 >= strW(font, '강화 단계')) ? '강화 단계' : '단계'
    drawStr(g, font, labelTxt, r.x + 5, y + 1, T.txtDim, true)
    if (item) {
      drawRightStr(g, font, stepTxt, r.x + r.w - 5, y + 1, enh > 0 ? S.enhColor(enh) : T.txtDim, true)
    }
    y += 9
    drawInset(g, r.x + 5, y, r.w - 10, 7)
    drawCellBar(g, r.x + 6, y + 1, r.w - 12, 5, enh, F.MAX_ENH)
    y += 9

    var listTop = y + 1
    var listH = r.y + r.h - 5 - listTop
    var visible = Math.max(1, Math.floor(listH / ROW_H))
    var items = state.items || []
    var maxScroll = Math.max(0, items.length - visible)
    var sc = clampInt(state.listScroll, 0, maxScroll)
    var tip = null
    for (var i = 0; i < visible; i++) {
      var idx = sc + i
      if (idx >= items.length) break
      var it = items[idx]
      var ry = listTop + i * ROW_H
      if (ry + ROW_H - 2 > r.y + r.h - 5) break
      var hov = hit(mx, my, r.x + 3, ry, r.w - 6, ROW_H - 2)
      var sel = it.key === state.selKey
      if (sel) {
        if (!blitTex(g, 'rowSel', r.x + 3, ry, r.w - 6, ROW_H - 2)) {
          vgrad(g, r.x + 3, ry, r.w - 6, ROW_H - 2, (0xFF33291A | 0), (0xFF1A140C | 0))
          box(g, r.x + 3, ry, r.w - 6, ROW_H - 2, T.gold)
          fillRect(g, r.x + 3, ry, 2, ROW_H - 2, T.brassHi)
        }
      } else if (hov) {
        fillRect(g, r.x + 3, ry, r.w - 6, ROW_H - 2, argb(22, 0xFFF0B8))
      }
      drawMiniSlot(g, r.x + 5, ry + 1, 18, 18, sel)
      drawItem(g, it.itemId, r.x + 6, ry + 2)
      var nameW = r.w - 34
      var nm = fitText(font, itemName(it.itemId), nameW)
      var nameCol = it.enh > 0 ? S.enhColor(it.enh) : T.txt
      if (it.lock) nameCol = T.txtDim
      drawStr(g, font, nm, r.x + 26, ry + 1, nameCol, true)
      var sub = []
      var itDmg = dmgPartsOf(it)
      if (state.tab === 'repair') {
        if (itDmg.max > 0) sub.push(itDmg.dmg > 0 ? ('내구 ' + (100 - itDmg.pct) + '%') : '내구 가득')
        else sub.push('내구도 없음')
      } else {
        if (it.enh > 0) sub.push('+' + it.enh)
        sub.push(it.cat === 'weapon' ? '무기' : (it.cat === 'armor' ? '방어구' : '도구'))
      }
      if (stackCount(it) > 1) sub.push('x' + stackCount(it) + ' 겹침')
      if (slotList(it).length > 0 && nameW > 90) sub.push('◆' + slotList(it).length)
      drawStr(g, font, fitText(font, sub.join(' · '), nameW), r.x + 26, ry + 11, T.txtDim, true)
      if (it.lock) {
        // 잠금 표시는 아이콘 칸 모서리에 작게 — 이름을 가리지 않게
        fillRect(g, r.x + 18, ry + 15, 8, 8, argb(235, 0x14141E))
        box(g, r.x + 18, ry + 15, 8, 8, T.gold)
        fillRect(g, r.x + 19, ry + 18, 5, 4, T.goldDim)
        fillRect(g, r.x + 21, ry + 16, 1, 3, T.gold)
      }
      if (pushClick) pushClick(r.x + 3, ry, r.w - 6, ROW_H - 2, 'sel:' + it.key)
      if (hov) {
        tip = []
        tip.push({ text: itemName(it.itemId), color: S.enhColor(it.enh || 0) })
        tip.push({ text: '강화 +' + (it.enh || 0) + ' · ' + (it.cat === 'weapon' ? '무기' : (it.cat === 'armor' ? '방어구' : '도구')), color: T.brassHi })
        var gtag = S.gradeIdOf(it.grade || '')
        tip.push({ text: gtag === 'unidentified' ? '[미확인]' : ('[' + S.gradeName(gtag) + '] 각인 ' + gradeTotal(it) + '칸'),
          color: gtag === 'unidentified' ? T.txtFaint : S.gradeColor(gtag) })
        var sList = slotList(it)
        for (var k = 0; k < sList.length; k++) {
          tip.push({ text: '◆ ' + slotLabel(sList[k]), color: T.mint })
        }
        if (state.tab === 'repair' && itDmg.max > 0) {
          var itQ = repairQuoteOf(it, state.repairDiscount)
          tip.push({ text: '내구도 ' + fmtMoney(itDmg.cur) + ' / ' + fmtMoney(itDmg.max) +
            (itQ.ok ? ('  ·  수리비 ' + fmtMoney(itQ.gold) + '원' + (Number(itQ.discountPct) > 0 ? (' (대장장이 -' + itQ.discountPct + '%)') : '')) : '  ·  수리 불필요'),
            color: itQ.ok ? (itDmg.pct >= 70 ? T.redHi : T.amber) : T.green })
        }
        if (stackCount(it) > 1) tip.push({ text: stackCount(it) + '개 겹쳐 있음 — 1개만 분리해야 강화할 수 있습니다', color: T.redHi })
        tip.push({ text: it.lock ? '잠김 — 잠금 탭에서 해제' : '클릭해서 선택', color: T.txtDim })
      }
    }
    // 스크롤 표시
    if (maxScroll > 0) {
      var trackX = r.x + r.w - 5
      var trackY = listTop
      var trackH = listH - 2
      fillRect(g, trackX, trackY, 2, trackH, argb(40, 0x000000))
      var thumbH = Math.max(10, Math.floor(trackH * visible / items.length))
      var travel = Math.max(1, trackH - thumbH)
      var tpos = maxScroll === 0 ? 0 : sc / maxScroll
      fillRect(g, trackX, trackY + Math.round(travel * tpos), 2, thumbH, T.brassMid)
    }
    return { tip: tip, maxScroll: maxScroll, visible: visible }
  }

  // ══════════════════════════════════════════════════════════════
  // 가운데 — 용광로 코어(reactor) + 장비 + 3칸 계기판
  // ══════════════════════════════════════════════════════════════
  function drawHeroStrip(g, font, r, cells, selIdx, pushClick) {
    var h = Math.min(34, Math.round(r.h * 0.24))
    var y = r.y + r.h - h
    vgrad(g, r.x + 1, y, r.w - 2, h, (0xFF1B1B26 | 0), (0xFF0B0B11 | 0))
    fillRect(g, r.x + 1, y, r.w - 2, 1, T.brassDk)
    var n = cells.length
    var cw = Math.floor((r.w - 4) / n)
    for (var i = 0; i < n; i++) {
      var cx0 = r.x + 2 + i * cw
      if (selIdx !== undefined && selIdx !== null && i === selIdx) {
        fillRect(g, cx0 + 1, y + 2, cw - 2, h - 4, argb(60, 0xC9973F))
        box(g, cx0 + 1, y + 2, cw - 2, h - 4, T.gold)
      } else if (i > 0) {
        fillRect(g, cx0, y + 3, 1, h - 6, argb(90, 0xB08A4C))
      }
      drawFitCentered(g, font, cells[i].label, cx0 + cw / 2, y + 3, cw - 6, 0.86, T.txtDim, true)
      drawFitCentered(g, font, cells[i].value, cx0 + cw / 2, y + 13, cw - 6, 1.08, cells[i].color, true)
      if (cells[i].value2 && h >= 32) drawFitCentered(g, font, cells[i].value2, cx0 + cw / 2, y + 23, cw - 6, 0.86, cells[i].color2 || T.txtDim, true)
      if (pushClick && cells[i].action) pushClick(cx0, y, cw, h, cells[i].action)
    }
    box(g, r.x + 1, y, r.w - 2, h, T.brassDk)
  }

  // ── 용광로 코어 연출 — 회전 룬 링 + 떠오르는 불티 + 맥동하는 열광 ──
  //    (강화 단계가 높을수록 뜨겁게 — +20 은 백금빛)
  function drawReactorFx(g, r, item, t) {
    var cx = r.x + Math.round(r.w * 0.5)
    var cy = r.y + Math.round(r.h * 0.42)
    var enh = item ? (item.enh || 0) : 0
    var hot = 0.35 + Math.min(1, enh / 20) * 0.65
    var base = r.h * 0.30
    var pulse = 0.6 + 0.4 * Math.sin(t * 0.0035)
    var rgbA = enh >= 15 ? 0xFFD98A : (enh >= 8 ? 0xFFB060 : 0xFF8A3C)

    // 1) 뒤에서 도는 금빛 원호 3개 (24초에 한 바퀴)
    var spin = t * 0.00026
    for (var i = 0; i < 3; i++) {
      var a0 = spin + i * 2.0944
      arcDots(g, r, cx, cy, Math.round(base * (1.02 + i * 0.10)), a0, a0 + 0.85,
        argb(Math.round(185 * hot * pulse), rgbA), 2)
    }
    // 2) 반대로 도는 점 룬 링 12개
    var n = 12
    for (var k = 0; k < n; k++) {
      var ang = -spin * 1.8 + (k / n) * 6.2832
      var rad2 = base * 1.22
      var px = cx + Math.cos(ang) * rad2
      var py = cy + Math.sin(ang) * rad2 * 0.82
      var al = 150 + Math.round(90 * (0.5 + 0.5 * Math.sin(t * 0.004 + k)))
      fillClip(g, r, Math.round(px), Math.round(py), 2, 2, argb(Math.round(al * hot), 0xFFE7C0))
    }
    // 3) 코어에서 떠오르는 불티
    for (var e = 0; e < 18; e++) {
      var ph = hash01(e * 13 + 7)
      var life = 1 - ((t * 0.00022 + ph) % 1)
      var sx = cx + (hash01(e * 5 + 2) - 0.5) * r.w * 0.44
      var sy = cy + r.h * 0.20 - life * r.h * 0.52
      var alpha = Math.round(215 * life * life * hot)
      if (alpha < 10) continue
      dotStar(g, r, Math.round(sx), Math.round(sy), life > 0.75 ? 2 : 1, argb(alpha, e % 3 === 0 ? 0xFFD98A : 0xFF7A45))
    }
    // 4) 아이템 뒤 맥동하는 열광
    for (var g2 = 4; g2 >= 1; g2--) {
      fillCircleClip(g, r, cx, cy, Math.round(r.h * 0.13) + g2 * 4, argb(Math.round(13 * pulse * hot), rgbA))
    }
  }

  function drawHero(g, font, L, state, item, mx, my, pushClick) {
    var r = L.hero
    if (!blitFit(g, 'reactor', r.x, r.y, r.w, r.h)) {
      vgrad(g, r.x, r.y, r.w, r.h, (0xFF1B161E | 0), (0xFF0A0708 | 0))
      for (var k = 0; k < 10; k++) {
        fillCircle(g, r.x + r.w / 2, r.y + r.h * 0.5, 8 + k * 5, argb(7, 0xFF7A26))
      }
    }
    // 위아래 비네트
    for (var vd = 0; vd < 8; vd++) {
      fillRect(g, r.x, r.y + vd * 2, r.w, 2, argb(46 - vd * 5, 0x000000))
    }
    var cx = r.x + Math.round(r.w * 0.5)
    var cy = r.y + Math.round(r.h * 0.42)
    var t = nowMs()
    safe('reactor_fx', () => drawReactorFx(g, r, item, t))

    if (!item) {
      drawFitCentered(g, font, '왼쪽에서 장비를 선택하세요', cx, cy - 4, r.w - 24, 1.0, T.txtDim, true)
      drawFitCentered(g, font, '인벤토리에 있는 장비가 여기에 걸립니다', cx, cy + 7, r.w - 24, 0.86, T.txtFaint, true)
      drawHeroStrip(g, font, r, [
        { label: '강화 전', value: '-', color: T.txtFaint },
        { label: '강화 후', value: '-', color: T.txtFaint },
        { label: '마력 각인', value: '-', color: T.txtFaint }
      ])
      return
    }

    var enh = item.enh || 0
    var pulse = 0.68 + 0.32 * Math.sin(t * 0.004)
    // 코어 빛 ( 장비 뒤 ) — drawReactorFx 가 그린 열광 위에 한 겹 더
    for (var i = 3; i >= 1; i--) {
      fillCircleClip(g, r, cx, cy, Math.round(r.h * 0.14) + i * 5, argb(Math.round(9 * pulse), 0xFF7A26))
    }
    ringCircle(g, cx, cy, Math.round(r.h * 0.20), argb(Math.round(80 * pulse), 0xFF9A3C), 1)
    ringCircle(g, cx, cy, Math.round(r.h * 0.26), argb(Math.round(44 * pulse), 0xFFF0B8), 1)

    var scale = clamp(r.h * 0.24, 1.8, 3.1)
    // 장비 아래 반짝이는 받침
    fillCircle(g, cx, cy + Math.round(scale * 8), Math.round(scale * 9), argb(70, 0xFF7A26))
    drawItemScaled(g, item.itemId, cx, cy, scale)

    // 수리 탭 — 장비 위에 내구도 막대 (지금 얼마나 상했는지 한눈에)
    var dp = dmgPartsOf(item)
    if (state.tab === 'repair') {
      if (dp.max > 0) {
        var dbW = Math.min(Math.round(r.w * 0.44), 108)
        var dbX = cx - Math.round(dbW / 2)
        var dbY = cy - Math.round(scale * 9) - 10
        var dbCol = dp.pct >= 70 ? T.red : (dp.pct > 0 ? T.amber : T.green)
        fillRect(g, dbX, dbY, dbW, 5, (0xFF0A0A10 | 0))
        box(g, dbX, dbY, dbW, 5, (0xFF3A3428 | 0))
        var dbFill = Math.round((dbW - 2) * (dp.cur / dp.max))
        if (dbFill > 0) fillRect(g, dbX + 1, dbY + 1, dbFill, 3, dbCol)
      } else {
        drawFitCentered(g, font, '내구도 없음', cx, cy - Math.round(scale * 9) - 10, r.w - 24, 0.86, T.txtFaint, true)
      }
    }

    // 수리 직후 은은한 빛무리 (0.9초)
    if (state.tab === 'repair' && state.repairT) {
      var rAge = t - state.repairT
      if (rAge >= 0 && rAge < 900) {
        var rk = rAge / 900
        ringCircle(g, cx, cy, Math.round(r.h * (0.18 + rk * 0.26)), argb(Math.round(150 * (1 - rk)), 0x9BE3B4), rk < 0.5 ? 2 : 1)
        drawFitCentered(g, font, '수리 완료', cx, cy - Math.round(r.h * 0.32), r.w - 24, 1.12, (0xFF9BE3B4 | 0), true)
      }
    }

    // 금박 명판 (장비 이름 + 강화 단계)
    var stripH = Math.min(34, Math.round(r.h * 0.24))
    var plateW = Math.min(r.w - 36, 170)
    var plateH = 18
    var px = cx - Math.round(plateW / 2)
    var py = r.y + r.h - stripH - plateH - 3
    if (!blitTex(g, 'plate', px, py, plateW, plateH)) {
      bevelBox(g, px, py, plateW, plateH, T.brassMid, T.brassDk, T.brassHi)
    }
    var nmCol = enh > 0 ? S.enhColor(enh) : T.gold
    var enhTag = enh > 0 ? ('+' + enh) : ''
    var tagW = enhTag ? strW(font, enhTag) + 8 : 0
    drawFitCentered(g, font, itemName(item.itemId), cx - Math.round(tagW / 2), py + 5, plateW - 14 - tagW, 1.0, nmCol, true)
    if (enhTag) drawStr(g, font, enhTag, px + plateW - 11 - strW(font, enhTag), py + 5, nmCol, true)
    if (item.lock) {
      fillCircle(g, px + 8, py + 9, 4, (0xFF9E2B1E | 0))
      ringCircle(g, px + 8, py + 9, 3, argb(200, 0xFFD3A0), 1)
      fillRect(g, px + 7, py + 8, 3, 3, (0xFFFFE08A | 0))
    }

    // 3칸 정보 띠 — 탭마다 내용이 다르다 (각인 표시는 정보일 뿐)
    var b = S.bonusOfItem ? S.bonusOfItem(item.itemId, enh, item.slots) : S.bonusOf(item.cat, enh, item.slots)
    var nx = Math.min(F.MAX_ENH, enh + 1)
    var cells = []
    if (state.tab === 'repair') {
      cells.push({ label: '현재 내구도', value: fmtMoney(dp.cur) + ' / ' + fmtMoney(dp.max),
        color: dp.max <= 0 ? T.txtFaint : (dp.pct >= 70 ? T.redHi : (dp.pct > 0 ? T.amber : T.green)) })
      cells.push({ label: '손상', value: dp.max <= 0 ? '-' : (dp.pct + '%'),
        color: dp.max <= 0 ? T.txtFaint : (dp.pct >= 70 ? T.redHi : (dp.pct > 0 ? T.amber : T.green)) })
      cells.push({ label: '수리 후', value: dp.max <= 0 ? '-' : (fmtMoney(dp.max) + ' / ' + fmtMoney(dp.max)),
        color: dp.max <= 0 ? T.txtFaint : T.green })
    } else if (state.tab === 'lock') {
      cells.push({ label: '잠금 상태', value: item.lock ? '잠김' : '열림', color: item.lock ? T.redHi : T.green })
      cells.push({ label: '강화 단계', value: '+' + enh, color: enh > 0 ? S.enhColor(enh) : T.gold })
      cells.push({ label: '각인', value: slotList(item).length + ' / ' + gradeTotal(item), color: T.mint })
    } else {
      var kindH = kindOfItem(item)
      var isAxe = kindH === 'axe'
      var statName = kindH === 'shield' ? '방어력(손 장착)'
        : (kindH === 'bow' || kindH === 'crossbow') ? '화살 피해'
        : item.cat === 'weapon' ? '공격력' : (item.cat === 'armor' ? '방어력' : '채굴')
      var unit = item.cat === 'tool' && !isAxe ? '%' : ''
      var fromV = item.cat === 'weapon' ? b.atk : (item.cat === 'armor' ? b.armor : b.minePct)
      var toV = item.cat === 'weapon' ? nx * S.BONUS.ATK_PER : (item.cat === 'armor' ? nx * S.BONUS.ARMOR_PER : nx * S.BONUS.MINE_PER * 100)
      var fromTxt = isAxe
        ? ('공격 +' + pct2(b.atk) + ' · 채굴 +' + pct2(b.minePct) + '%')
        : (statName + ' +' + pct2(fromV) + unit)
      var toTxt = enh >= F.MAX_ENH ? '최고 단계'
        : isAxe ? ('공격 +' + pct2((S.bonusOfItem ? S.bonusOfItem(item.itemId, nx, item.slots) : b).atk) + ' · 채굴 +' + pct2(nx * S.BONUS.MINE_PER * 100) + '%')
        : ('+' + pct2(toV) + unit)
      cells.push({ label: '강화 전', value: fromTxt, color: T.txt })
      cells.push({ label: '강화 후', value: toTxt, color: S.enhColor(nx) })
      var sealNames = []
      var sList2 = slotList(item)
      for (var si = 0; si < sList2.length; si++) sealNames.push(S.roman(sList2[si].lv))
      cells.push({ label: '각인', value: sList2.length ? ('칸 ' + sList2.length + ' / ' + gradeTotal(item)) : '없음',
        color: sList2.length ? T.mint : T.txtFaint })
    }
    drawHeroStrip(g, font, r, cells)
    box(g, r.x, r.y, r.w, r.h, T.brassDk)
    box(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, argb(80, 0xB08A4C))
  }

  // ══════════════════════════════════════════════════════════════
  // 오른쪽 — 각인 정보(표시만) / 수리 / 잠금
  // ══════════════════════════════════════════════════════════════
  function drawInstrument(g, font, L, state, item, mx, my, pushClick) {
    var r = L.right
    drawPanel(g, r)

    if (state.tab === 'repair') {
      var dpR = dmgPartsOf(item)
      var yR = drawPanelHead(g, font, r, '수리', item ? (dpR.pct > 0 ? ('손상 ' + dpR.pct + '%') : '가득') : '')
      // 수리비 안내 — 장비를 고르기 전에도 보이게 (강화·등급·각인이 많을수록 비싸진다)
      var drawRepairCostNote = function (ny) {
        if (ny + 30 > r.y + r.h - 2) return ny
        drawInset(g, r.x + 3, ny, r.w - 6, 30)
        box(g, r.x + 3, ny, r.w - 6, 30, argb(160, 0xB08A4C))
        drawFitCentered(g, font, '강화·등급·각인이', r.x + r.w / 2, ny + 2, r.w - 10, 1, T.amber, true)
        drawFitCentered(g, font, '높을수록 수리비가', r.x + r.w / 2, ny + 11, r.w - 10, 1, T.amber, true)
        drawFitCentered(g, font, '올라갑니다', r.x + r.w / 2, ny + 20, r.w - 10, 1, T.amber, true)
        return ny + 34
      }
      if (!item) { drawRepairCostNote(yR + 2); return }
      var qR = repairQuoteOf(item, state.repairDiscount)
      drawStr(g, font, '내구도', r.x + 4, yR, T.txtDim, true)
      drawRightStr(g, font, fmtMoney(dpR.cur) + ' / ' + fmtMoney(dpR.max), r.x + r.w - 4, yR + 9,
        dpR.max <= 0 ? T.txtFaint : (dpR.pct >= 70 ? T.redHi : T.txt), true)
      var iw = r.w - 8
      var iy = yR + 19
      fillRect(g, r.x + 4, iy, iw, 6, (0xFF0A0A10 | 0))
      box(g, r.x + 4, iy, iw, 6, (0xFF3A3428 | 0))
      if (dpR.max > 0 && dpR.cur > 0) {
        fillRect(g, r.x + 5, iy + 1, Math.round((iw - 2) * dpR.cur / dpR.max), 4,
          dpR.pct >= 70 ? T.red : (dpR.pct > 0 ? T.amber : T.green))
      }
      drawStr(g, font, '수리비', r.x + 4, iy + 9, T.txtDim, true)
      var repTxt = state.freeMode ? '무료' : (qR.ok ? (fmtMoney(qR.gold) + '원') : '-')
      var repCol = state.freeMode ? (0xFF9BE3B4 | 0) : (qR.ok ? T.gold : T.txtFaint)
      // 금액이 길면(신화 +20 네더라이트 갑옷 = 1,210,000원) 라벨 옆에 우겨넣지 않고 한 줄 내려 쓴다
      var repTwo = strW(font, repTxt) > (r.w - 8) - strW(font, '수리비') - 6
      drawRightStr(g, font, repTxt, r.x + r.w - 4, repTwo ? (iy + 20) : (iy + 9), repCol, true)
      var yyR = iy + (repTwo ? 33 : 22)
      // 대장장이 할인율 — 일반 유료 수리에서 할인율이 0 보다 크면 한 줄 보여 준다
      var discR = Number(qR.discountPct) || 0
      if (!state.freeMode && qR.ok && discR > 0) {
        drawStr(g, font, '대장장이', r.x + 4, yyR, T.mint, true)
        drawRightStr(g, font, '-' + discR + '%', r.x + r.w - 4, yyR, T.mint, true)
        yyR += 10
      }
      fillRect(g, r.x + 4, yyR - 1, r.w - 8, 1, argb(90, 0xB08A4C))
      yyR = drawRepairCostNote(yyR + 2)
      var notes = ['잠금 가능', '강화 유지', '실패 없음']
      for (var ni = 0; ni < notes.length; ni++) {
        if (yyR + ni * 10 > r.y + r.h - 11) break
        drawStr(g, font, '·', r.x + 4, yyR + ni * 10, T.green, true)
        drawStr(g, font, fitText(font, notes[ni], r.w - 16), r.x + 11, yyR + ni * 10, T.txtDim, true)
      }
      return
    }

    if (state.tab === 'lock') {
      var y1 = drawPanelHead(g, font, r, '잠금', item && item.lock ? '잠김' : '열림')
      if (!item) return
      drawStr(g, font, item.lock ? '잠겨 있음' : '열려 있음', r.x + 4, y1 + 2, item.lock ? T.redHi : T.green, true)
      var msg = item.lock
        ? ['이 장비는 잠김.', '강화·각인 막힘.']
        : ['잠그면 이 장비는', '강화·각인 금지.']
      for (var li = 0; li < msg.length; li++) {
        drawStr(g, font, msg[li], r.x + 4, y1 + 15 + li * 11, T.txtDim, true)
      }
      var ly = y1 + 15 + msg.length * 11 + 3
      fillRect(g, r.x + 4, ly, r.w - 8, 1, argb(90, 0xB08A4C))
      ly += 5
      var lockRows = ['강화', '마력 각인']
      for (var lr = 0; lr < lockRows.length; lr++) {
        if (ly + lr * 11 > r.y + r.h - 12) break
        var blocked = item.lock
        drawStr(g, font, blocked ? '×' : '·', r.x + 5, ly + lr * 11, blocked ? T.redHi : T.green, true)
        drawStr(g, font, lockRows[lr] + (blocked ? ' 막힘' : ' 가능'), r.x + 14, ly + lr * 11, blocked ? T.txtDim : T.txt, true)
      }
      return
    }

    // ── 강화 탭 — 각인 정보(표시만) + 장비 효과 + 경고 ──
    var y3 = drawPanelHead(g, font, r, '각인 정보', '')
    if (!item) return
    var slotH = 13
    var slotTotal = Math.max(1, gradeTotal(item))
    var slotArr = (item.slots || [])
    for (var k2 = 0; k2 < slotTotal; k2++) {
      var entry2 = slotArr[k2] || null
      var sy2 = y3 + k2 * (slotH + 2)
      drawInset(g, r.x + 3, sy2, r.w - 6, slotH)
      if (entry2 && entry2.id) {
        fillRect(g, r.x + 4, sy2 + 1, 2, slotH - 2, S.gradeColor(S.gradeIdOf(item.grade)))
        drawStr(g, font, fitText(font, slotLabel(entry2), r.w - 18), r.x + 8, sy2 + 3, T.txt, true)
        drawRightStr(g, font, 'Lv.' + entry2.lv, r.x + r.w - 8, sy2 + 3, T.txtFaint, true)
      } else {
        drawStr(g, font, '빈 칸', r.x + 8, sy2 + 3, T.txtFaint, true)
      }
    }
    var yy2 = y3 + slotTotal * (slotH + 2) + 1
    fillRect(g, r.x + 4, yy2, r.w - 8, 1, argb(90, 0xB08A4C))
    yy2 += 4
    // 경고 칸(맨 아래 inset) 위까지만 그린다 — 칸이 꽉 찬 장비(6칸)에서 글자가 겹치지 않게
    var wy = r.y + r.h - 15
    if (yy2 + 8 <= wy - 2) drawStr(g, font, '장비 효과', r.x + 4, yy2, T.txtDim, true)
    yy2 += 10
    var eff = []
    var bb = S.bonusOfItem ? S.bonusOfItem(item.itemId, item.enh, item.slots) : S.bonusOf(item.cat, item.enh, item.slots)
    var kindE = kindOfItem(item)
    if (kindE === 'shield' && bb.armor > 0) eff.push('방어력 +' + pct2(bb.armor) + ' (손 장착)')
    else if ((kindE === 'bow' || kindE === 'crossbow') && bb.atk > 0) eff.push('화살 피해 +' + pct2(bb.atk))
    else if (item.cat === 'weapon' && bb.atk > 0) eff.push('공격력 +' + pct2(bb.atk))
    else if (item.cat === 'armor' && bb.armor > 0) eff.push('방어력 +' + pct2(bb.armor))
    if (kindE === 'axe' && bb.atk > 0) eff.push('공격력 +' + pct2(bb.atk))
    if (item.cat === 'tool' && bb.minePct > 0) eff.push('채굴 +' + Math.round(bb.minePct) + '%')
    var sList3 = slotList(item)
    for (var s3 = 0; s3 < sList3.length; s3++) eff.push(slotLabel(sList3[s3]))
    if (eff.length === 0) eff.push('아직 없음')
    for (var e = 0; e < eff.length && e < 3; e++) {
      if (yy2 + 8 > wy - 2) break
      fillRect(g, r.x + 5, yy2 + 3, 2, 2, T.gold)
      drawStr(g, font, fitText(font, eff[e], r.w - 16), r.x + 10, yy2, T.txt, true)
      yy2 += 9
    }
    var o0 = null
    try { o0 = S.odds(item.enh, state.protectOn, state.luckOn, state.downProtectOn) } catch (e4) { o0 = null }
    var warnTxt = ''
    var warnCol = T.green
    if (item.lock) { warnTxt = '잠김 — 강화 불가'; warnCol = T.redHi }
    else if (o0 && o0.destroy > 0) { warnTxt = '파괴 ' + o0.destroy + '% 주의'; warnCol = T.redHi }
    else if (o0 && o0.down > 0) { warnTxt = '하락 ' + o0.down + '%'; warnCol = T.amber }
    else { warnTxt = '안전 구간'; warnCol = T.green }
    drawInset(g, r.x + 3, wy - 2, r.w - 6, 12)
    drawStr(g, font, fitText(font, warnTxt, r.w - 12), r.x + 5, wy + 1, warnCol, true)
  }

  // ══════════════════════════════════════════════════════════════
  // 하단 전폭 콘솔 (강화 · 수리 · 잠금)
  // ══════════════════════════════════════════════════════════════
  // 하단 순서: 게이지 → 재료 → 확률 카드 4종 → 보호권 칩 3개 → 강화하기
  // (보호권 칩은 확률 카드 바로 오른쪽, 강화하기 버튼 바로 왼쪽)
  function consoleGeom(c) {
    var x0 = c.x + 4
    var y0 = c.y + 4
    var cw = c.w - 8
    var ch = c.h - 8
    var gw = clampInt(ch * 0.88, 38, 48)
    var levW = clampInt(cw * 0.170, 62, 84)
    var chipW = clampInt(cw * 0.210, 80, 100)
    var matsW = clampInt(cw * 0.160, 60, 78)
    var tileArea = cw - gw - matsW - chipW - levW - 16
    var tileW = Math.max(24, Math.floor((tileArea - 6) / 4))
    return { x0: x0, y0: y0, cw: cw, ch: ch, gw: gw, levW: levW, matsW: matsW, chipW: chipW, tileW: tileW }
  }

  function drawConsole(g, font, L, state, item, mx, my, pushClick) {
    var c = L.console
    drawPanel(g, c)
    var G0 = consoleGeom(c)

    if (state.tab === 'lock') {
      drawConsoleLock(g, font, c, G0, state, item, mx, my, pushClick)
    } else if (state.tab === 'repair') {
      drawConsoleRepair(g, font, c, G0, state, item, mx, my, pushClick)
    } else {
      drawConsoleEnhance(g, font, c, G0, state, item, mx, my, pushClick)
    }
  }

  // ── 수리 탭 콘솔 — 내구도 게이지(현재 → 가득) + 수리비 + 수리하기 ──
  function drawConsoleRepair(g, font, c, G0, state, item, mx, my, pushClick) {
    var adminFree = !!state.freeMode
    var maxD = item ? Math.max(0, Math.floor(item.maxDmg || 0)) : 0
    var dmgD = (item && maxD > 0) ? Math.min(maxD, Math.max(0, Math.floor(item.dmg || 0))) : 0
    var curD = Math.max(0, maxD - dmgD)
    var pctD = maxD > 0 ? Math.round(dmgD / maxD * 100) : 0
    var pctCol = pctD >= 70 ? T.redHi : (pctD > 0 ? T.amber : T.green)
    var q = repairQuoteOf(item, state.repairDiscount)
    var costW = clampInt(G0.cw * 0.235, 84, 112)
    var mainW = G0.cw - G0.levW - costW - 12
    var bx = G0.x0
    var by = G0.y0

    // 1) 내구도 게이지
    drawInset(g, bx, by, mainW, G0.ch)
    drawStr(g, font, '내구도', bx + 5, by + 3, T.txtDim, true)
    if (item) drawRightStr(g, font, pctD > 0 ? ('손상 ' + pctD + '%') : '가득 참', bx + mainW - 5, by + 3, pctCol, true)
    var barW = mainW - 10
    var barH = 9
    var barY = by + 14
    fillRect(g, bx + 5, barY, barW, barH, (0xFF0A0A10 | 0))
    box(g, bx + 5, barY, barW, barH, (0xFF3A3428 | 0))
    if (item && maxD > 0) {
      var fw = Math.round((barW - 2) * (curD / maxD))
      if (fw > 0) {
        var barCol = pctD >= 70 ? T.red : (pctD > 0 ? T.amber : T.green)
        vgrad(g, bx + 6, barY + 1, fw, barH - 2, mixColor(barCol, T.white, 0.35), mixColor(barCol, T.ink, 0.25))
        box(g, bx + 6, barY + 1, fw, barH - 2, mixColor(barCol, T.white, 0.55))
      }
      for (var ti = 1; ti < 10; ti++) {
        fillRect(g, bx + 6 + Math.round((barW - 2) * ti / 10), barY + 1, 1, barH - 2, argb(60, 0x000000))
      }
    }
    var numL = item ? (fmtMoney(curD) + ' / ' + fmtMoney(maxD)) : '장비를 선택하세요'
    drawStr(g, font, fitText(font, numL, Math.floor(mainW * 0.46)), bx + 5, barY + 12, item ? T.txt : T.txtFaint, true)
    if (item && maxD > 0) {
      drawRightStr(g, font, fitText(font, '→ ' + fmtMoney(maxD) + ' / ' + fmtMoney(maxD), Math.floor(mainW * 0.50)),
        bx + mainW - 5, barY + 12, T.green, true)
    }

    // 2) 수리비 + 보유 금액
    var cxp = bx + mainW + 4
    drawInset(g, cxp, by, costW, G0.ch)
    drawStr(g, font, '수리비', cxp + 4, by + 3, T.txtDim, true)
    if (!adminFree && q && q.ok && Number(q.discountPct) > 0) {
      drawRightStr(g, font, '-' + q.discountPct + '%', cxp + costW - 4, by + 3, T.mint, true)
    }
    if (adminFree) {
      drawStr(g, font, '무료', cxp + 5, by + 16, (0xFF9BE3B4 | 0), true)
      drawStr(g, font, '관리자', cxp + 5, by + 27, T.brassHi, true)
    } else {
      var haveGold = Math.floor(Number(state.goldTotal) || 0)
      drawMoneyIcon(g, cxp + 2, by + 14, 14)
      var goldTxt = q.ok ? (fmtMoney(q.gold) + '원') : '-'
      drawStr(g, font, fitText(font, goldTxt, costW - 22), cxp + 17, by + 17,
        q.ok ? (haveGold >= q.gold ? T.gold : T.redHi) : T.txtFaint, true)
      drawStr(g, font, fitText(font, '보유 ' + fmtMoney(haveGold), costW - 8), cxp + 4, by + 28, T.txtDim, true)
    }

    // 3) 수리하기 — 내구도가 가득 찼거나 내구도가 없는 장비는 잠금
    var label = '수리하기'
    if (stackCount(item) > 1) label = '분리 필요'
    else if (item && maxD <= 0) label = '수리 불가'
    else if (item && dmgD <= 0) label = '수리 불필요'
    var can = !!item && maxD > 0 && dmgD > 0 && stackCount(item) <= 1 && !animBusy(state)
    drawLeverSlot(g, font, c, G0, label, can, 'gold', mx, my, pushClick, 'repair')
  }

  function drawLeverSlot(g, font, c, G0, label, enabled, tone, mx, my, pushClick, action) {
    var lx = c.x + c.w - 4 - G0.levW
    var ly = c.y + 4
    var lh = c.h - 8
    var hov = hit(mx, my, lx, ly, G0.levW, lh)
    drawLever(g, font, lx, ly, G0.levW, lh, label, enabled, hov, tone)
    if (pushClick) pushClick(lx, ly, G0.levW, lh, enabled ? action : 'none')
    return lx
  }

  function drawConsoleEnhance(g, font, c, G0, state, item, mx, my, pushClick) {
    var enh = item ? (item.enh || 0) : 0
    var atMax = !!item && enh >= F.MAX_ENH
    // +20 에서는 가짜 다음 단계 확률/비용을 보여주지 않는다
    var o = (item && !atMax) ? S.odds(enh, state.protectOn, state.luckOn, state.downProtectOn) : { succ: 0, stay: 0, down: 0, destroy: 0 }
    var cost = atMax ? { gold: 0, stones: 0 } : S.costOf(enh)
    var adminFree = !!state.freeMode

    // 1) 원형 게이지 — 성공 확률
    var gx = G0.x0 + Math.round(G0.gw / 2)
    var gy = G0.y0 + Math.round(G0.ch / 2)
    drawGauge(g, font, gx, gy, G0.gw, atMax ? 100 : o.succ, atMax ? 'MAX' : (String(o.succ) + '%'))

    // 2) 재료 — 원 / 강화석
    var mx0 = G0.x0 + G0.gw + 4
    drawInset(g, mx0, G0.y0, G0.matsW, G0.ch)
    drawStr(g, font, '재료', mx0 + 4, G0.y0 + 3, T.txtDim, true)
    var haveGold = Math.floor(state.goldTotal || 0)
    var haveStone = stoneTotal(state)
    var rowY = G0.y0 + G0.ch - 30
    drawMoneyIcon(g, mx0 + 2, rowY, 14)
    var gt = atMax ? '최고 단계' : adminFree ? '무료' : (fmtMoney(haveGold) + ' / ' + fmtMoney(cost.gold))
    if (!atMax && !adminFree && strW(font, gt) > G0.matsW - 18) gt = fmtMoney(cost.gold) + '원'
    drawStr(g, font, gt, mx0 + 16, rowY + 3, atMax ? T.gold : adminFree ? (0xFF9BE3B4 | 0) : (haveGold >= cost.gold ? T.green : T.red), true)
    drawItem(g, F.ITEM_STONE, mx0 + 2, rowY + 15)
    var stTxt = atMax ? '-' : adminFree ? '무료' : (haveStone + ' / ' + cost.stones)
    drawStr(g, font, stTxt, mx0 + 16, rowY + 18, adminFree ? (0xFF9BE3B4 | 0) : (haveStone >= cost.stones ? T.green : T.red), true)

    // 3) 확률 카드 4종 (성공/유지/하락/파괴) — 원본 비율(160:216) 유지
    var tx = mx0 + G0.matsW + 4
    var th = Math.min(G0.ch, Math.round(G0.tileW * 216 / 160))
    var ty0 = G0.y0 + Math.floor((G0.ch - th) / 2)
    var tw = G0.tileW
    drawOddsTile(g, font, tx, ty0, tw, th, '성공', o.succ, 0x6ED49A, 'up', false)
    drawOddsTile(g, font, tx + tw + 2, ty0, tw, th, '유지', o.stay, 0x9CC8F5, 'same', false)
    drawOddsTile(g, font, tx + (tw + 2) * 2, ty0, tw, th, '하락', o.down, 0xF0C04A, 'down', o.down <= 0)
    drawOddsTile(g, font, tx + (tw + 2) * 3, ty0, tw, th, '파괴', o.destroy, 0xF07A62, 'x', o.destroy <= 0)
    var tilesRight = tx + (tw + 2) * 3 + tw

    // 4) 보호권 토글 칩 3개 — 확률 카드 바로 오른쪽, 강화하기 바로 왼쪽
    var cx0 = tilesRight + 4
    var rowH = Math.floor(G0.ch / 3)
    var downPossible = canDownRow(enh) && !atMax
    var destroyPossible = canDestroyRow(enh) && !atMax
    var rows = [
      { id: F.ITEM_PROTECT, label: '파괴방지', n: state.protect, on: state.protectOn && destroyPossible, en: destroyPossible, act: 'protect' },
      { id: F.ITEM_DOWN, label: '하락방지', n: state.downProtect, on: state.downProtectOn && downPossible, en: downPossible, act: 'down' },
      { id: F.ITEM_LUCK, label: '보석보호', n: state.luck, on: state.luckOn && canLuckRow(enh), en: canLuckRow(enh) && !atMax, act: 'luck' }
    ]
    for (var i = 0; i < rows.length; i++) {
      var ry = G0.y0 + i * rowH
      var hov = hit(mx, my, cx0, ry, G0.chipW, rowH)
      drawSwitchRow(g, font, cx0, ry, G0.chipW, rowH, rows[i].id, rows[i].label, rows[i].n, rows[i].on, rows[i].en, hov, adminFree)
      if (pushClick) pushClick(cx0, ry, G0.chipW, rowH, rows[i].en ? rows[i].act : 'none')
    }

    // 5) 강화하기 버튼 (칩 바로 오른쪽 끝)
    var needConfirm = o.destroy > 0 && !state.protectOn
    var stacked = stackCount(item) > 1
    var can = !!item && !item.lock && enh < F.MAX_ENH && !stacked && !animBusy(state)
    var label = '강화하기'
    var tone = 'gold'
    if (stacked) label = '분리 필요'
    else if (item && enh >= F.MAX_ENH) label = '최고 단계'
    else if (state.confirm && needConfirm) { label = '정말 강화'; tone = 'danger' }
    else if (needConfirm) { label = '위험 강화'; tone = 'danger' }
    drawLeverSlot(g, font, c, G0, label, can, tone, mx, my, pushClick, 'enhance')
  }

  function drawConsoleLock(g, font, c, G0, state, item, mx, my, pushClick) {
    var locked = !!(item && item.lock)
    drawStr(g, font, fitText(font, locked ? '잠금 중 — 강화·각인이 막힙니다' : '잠그면 실수로 강화하지 않습니다', G0.cw - G0.levW - 14), G0.x0 + 4, G0.y0 + 6, locked ? T.red : T.txt, true)
    drawStr(g, font, '잠금 상태', G0.x0 + 4, G0.y0 + 22, T.txtDim, true)
    drawStr(g, font, locked ? '잠김' : '열림', G0.x0 + 52, G0.y0 + 22, locked ? T.redHi : T.green, true)
    var can = !!item && stackCount(item) <= 1 && !animBusy(state)
    drawLeverSlot(g, font, c, G0, stackCount(item) > 1 ? '분리 필요' : (locked ? '잠금 해제' : '잠그기'), can, locked ? 'cyan' : 'gold', mx, my, pushClick, locked ? 'unlock' : 'lock')
  }


  // ══════════════════════════════════════════════════════════════
  // 상태 — 서버 데이터 → 화면 상태
  // ══════════════════════════════════════════════════════════════
  function nbtStr(data, key) {
    if (!data) return ''
    try { if (typeof data.getString === 'function') return String(data.getString(key) || '') } catch (e) {}
    var s = String(data[key] || '')
    if (s.length >= 2 && s.charAt(0) === '\"' && s.charAt(s.length - 1) === '\"') s = s.substring(1, s.length - 1)
    return s
  }

  function nbtNum(data, key, defVal) {
    if (!data) return defVal
    try { if (typeof data.getDouble === 'function') return Number(data.getDouble(key)) } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }

  // KubeJS 의 CompoundTag 는 data[key] 로 Tag 객체를 돌려줍니다 (숫자 0 도 truthy).
  //   예전 마지막 줄 `return Boolean(data[key])` 는 **키가 있기만 하면 true** 였고,
  //   서버가 freeAdmin:0 을 보내도 무료 모드로 읽혔습니다 — 강화 창에만 「관리자 무료」 배지와
  //   '무료' 비용 표시가 남아 있던 원인입니다 (2026-12-15 형락님: "강화는 아직도 걸려있어").
  //   각인·감정 창은 처음부터 값 비교(`=== 1`)로 읽어서 이 버그가 없었습니다.
  //   지금은 '값'만 본다: getDouble/getInt 가 0 이 아니거나, getBoolean 이 true 이거나,
  //   리터럴 true·1·'1'·'true' 일 때만 참.
  function nbtBool(data, key) {
    if (!data) return false
    try { if (typeof data.getDouble === 'function' && Number(data.getDouble(key)) !== 0) return true } catch (e) {}
    try { if (typeof data.getBoolean === 'function' && data.getBoolean(key) === true) return true } catch (e2) {}
    try { if (typeof data.getInt === 'function' && Number(data.getInt(key)) !== 0) return true } catch (e3) {}
    try {
      var v = data[key]
      return v === true || v === 1 || v === '1' || v === 'true'
    } catch (e4) {}
    return false
  }

  function newForgeState(d) {
    return {
      mode: 'anvil',
      tab: 'enhance',
      items: S.decodeItems(nbtStr(d, 'itemsText')),
      stones: nbtNum(d, 'stones', 0),
      stoneSub: nbtNum(d, 'stoneSub', 0),
      crystals: nbtNum(d, 'crystals', 0),
      crystalSub: nbtNum(d, 'crystalSub', 0),
      protect: nbtNum(d, 'protect', 0),
      downProtect: nbtNum(d, 'downProtect', 0),
      luck: nbtNum(d, 'luck', 0),
      gold: nbtNum(d, 'gold', -1),
      goldIngots: nbtNum(d, 'goldIngots', 0),
      goldTotal: nbtNum(d, 'goldTotal', 0),
      xp: nbtNum(d, 'xp', 0),
      hasBlock: nbtBool(d, 'hasBlock'),
      // freeAdmin=1 일 때만 무료. OP 여부와 무관하게 이 값만 본다.
      freeMode: nbtBool(d, 'freeAdmin'),
      // 창 번호 — 강화·수리 요청에 그대로 되돌려 보낸다 (관리자 창이 아니면 0)
      win: nbtNum(d, 'win', 0),
      // 생활 '대장장이' — 수리비 할인율(%)과 레벨 (서버가 blacksmithInfo 로 계산해 보낸다)
      repairDiscount: nbtNum(d, 'repairDiscount', 0),
      blacksmithLv: nbtNum(d, 'blacksmithLv', 1),
      lastOutcome: nbtStr(d, 'outcome'),
      lastFrom: nbtNum(d, 'from', -1),
      lastTo: nbtNum(d, 'to', -1),
      selKey: '',
      protectOn: false,
      downProtectOn: false,
      luckOn: false,
      confirm: false,
      mgPending: null,
      mgPendingAt: 0,
      msg: nbtStr(d, 'msg'),
      listScroll: 0,
      animState: 'idle',
      repairT: 0,
      stage: null
    }
  }

  function findItem(state, key) {
    var list = state.items || []
    for (var i = 0; i < list.length; i++) {
      if (list[i].key === key) return list[i]
    }
    return null
  }

  function ensureSelection(state) {
    if (findItem(state, state.selKey)) return
    state.selKey = (state.items && state.items.length > 0) ? state.items[0].key : ''
  }

  function canDownRow(level) {
    try { if (typeof S.canDown === 'function') return !!S.canDown(level) } catch (e) {}
    try { if (typeof S.downRate === 'function') return S.downRate(level) > 0 } catch (e2) {}
    return false
  }

  function canLuckRow(level) {
    try { if (typeof S.canLuck === 'function') return !!S.canLuck(level) } catch (e) {}
    return level < F.MAX_ENH
  }

  function stackCount(it) {
    var n = it ? Math.floor(Number(it.count) || 1) : 1
    return n > 0 ? n : 1
  }

  function animBusy(state) {
    return !!(state && (state.stage || state.mgPending))
  }

  function canDestroyRow(level) {
    try { if (typeof S.canProtect === 'function') return !!S.canProtect(level) } catch (e) {}
    try { if (typeof S.destroyRate === 'function') return S.destroyRate(level) > 0 } catch (e2) {}
    return false
  }

  function kindOfItem(it) {
    if (!it) return ''
    try { return S.itemKindOf(it.itemId) } catch (e) { return '' }
  }


  function applyPatchNow(st, patch) {
    if (!st || !patch) return
    st.items = patch.items
    st.stones = patch.stones
    st.stoneSub = patch.stoneSub
    st.crystals = patch.crystals
    st.crystalSub = patch.crystalSub
    st.protect = patch.protect
    st.downProtect = patch.downProtect
    st.luck = patch.luck
    st.gold = patch.gold
    st.goldIngots = patch.goldIngots
    st.goldTotal = patch.goldTotal
    st.xp = patch.xp
    st.hasBlock = patch.hasBlock
    st.freeMode = !!patch.freeMode
    st.win = (patch.win === undefined || patch.win === null) ? 0 : patch.win
    st.repairDiscount = (patch.repairDiscount === undefined || patch.repairDiscount === null) ? 0 : patch.repairDiscount
    st.blacksmithLv = (patch.blacksmithLv === undefined || patch.blacksmithLv === null) ? 1 : patch.blacksmithLv
    st.lastOutcome = clientOutcome(patch.lastOutcome)
    st.lastFrom = (patch.lastFrom === undefined || patch.lastFrom === null) ? -1 : patch.lastFrom
    st.lastTo = (patch.lastTo === undefined || patch.lastTo === null) ? -1 : patch.lastTo
    st.msg = patch.msg
    st.confirm = false
    st.mgPending = null
    ensureSelection(st)
    normalizeToggles(st)
  }

  // ── 재료 계산 헬퍼 (서버와 같은 규칙) ──────────────────────────
  function stoneTotal(st) {
    return Number(st.stones || 0) + Math.floor(Number(st.stoneSub || 0) / F.SUB_STONE_N)
  }

  // ── 수리 견적 — 서버와 같은 공식(Forge_Shared.repairQuote)을 그대로 쓴다 ──
  //   discountPct: 생활 '대장장이' 할인율(%) — 서버가 forge:open_anvil 로 보낸 값을 그대로 넘긴다
  function repairQuoteOf(it, discountPct) {
    if (!it) return { ok: false, gold: 0, baseGold: 0, discountPct: 0, pct: 0, max: 0, damage: 0, cur: 0 }
    try {
      if (typeof S.repairQuote === 'function') {
        var disc = Number(discountPct)
        if (!isFinite(disc) || disc < 0) disc = 0
        var q = S.repairQuote(it.itemId, it.dmg || 0, it.maxDmg || 0, it.enh || 0, it.grade || '', it.slots || [], disc)
        if (!q || isNaN(Number(q.gold)) || !isFinite(Number(q.gold)) || Number(q.gold) < 0) {
          return { ok: false, gold: 0, baseGold: 0, discountPct: 0, pct: 0, max: 0, damage: 0, cur: 0 }
        }
        q.gold = Math.floor(Number(q.gold))
        return q
      }
    } catch (e) {}
    return { ok: false, gold: 0, baseGold: 0, discountPct: 0, pct: 0, max: 0, damage: 0, cur: 0 }
  }

  // 내구도 숫자 (없으면 0)
  function dmgPartsOf(it) {
    var maxD = it ? Math.max(0, Math.floor(it.maxDmg || 0)) : 0
    var dmg = (it && maxD > 0) ? Math.min(maxD, Math.max(0, Math.floor(it.dmg || 0))) : 0
    return { max: maxD, dmg: dmg, cur: Math.max(0, maxD - dmg), pct: maxD > 0 ? Math.round(dmg / maxD * 100) : 0 }
  }


  // 강화 한 번에 모자란 것들 (없으면 빈 배열)
  function enhanceLack(st, sel) {
    var lack = []
    if (!st) return lack
    var lv = sel ? (sel.enh || 0) : 0
    var cost = S.costOf(lv)
    if (Number(st.goldTotal || 0) < cost.gold) {
      lack.push('원 ' + fmtMoney(cost.gold - Math.floor(Number(st.goldTotal || 0))) + ' 부족')
    }
    if (stoneTotal(st) < cost.stones) {
      lack.push('강화석 ' + (cost.stones - stoneTotal(st)) + '개 부족')
    }
    return lack
  }


  // 다 쓴 촉매·필요 없는 촉매 스위치는 자동으로 끈다 (관리자 무료 모드는 수량 없이도 켜 둘 수 있다)
  function normalizeToggles(st) {
    if (!st) return
    var sel = findItem(st, st.selKey)
    var enh = sel ? (sel.enh || 0) : 0
    // 파괴/하락이 없는 단계에서는 보호 칩을 자동으로 끈다 (소비 방지)
    if (!canDownRow(enh)) st.downProtectOn = false
    if (!canDestroyRow(enh)) st.protectOn = false
    if (!canLuckRow(enh)) st.luckOn = false
    if (st.freeMode) return
    if (Number(st.protect || 0) < 1) st.protectOn = false
    if (Number(st.downProtect || 0) < 1) st.downProtectOn = false
    if (Number(st.luck || 0) < 1) st.luckOn = false
  }

  // ══════════════════════════════════════════════════════════════
  // 화면 하나 — 탭 3종 (강화 · 수리 · 잠금)
  // ══════════════════════════════════════════════════════════════
  var activeForge = null

  function openForgeScreen(state, data) {
    var scr = null
    var closeSent = false
    // 창을 닫을 때 forge:close 를 딱 한 번만 보낸다.
    // (같은 강화 창을 새 화면으로 교체할 때는 openForge 가 억제 플래그를 세운다)
    function sendCloseOnce() {
      if (closeSent) return
      try { if (scr && scr.__forgeSuppressClose) return } catch (eSup) {}
      closeSent = true
      try { mc.player.sendData('forge:close', {}) } catch (eClose) {}
    }

    function doAction(st, action) {
      if (!action || action === 'none') return
      if (action.indexOf('tab:') === 0) playSfxSet('tab')
      else if (action !== 'enhance' && action !== 'repair' && action !== 'lock' && action !== 'unlock') playSfxSet('click')
      if (action === 'refresh') {
        if (animBusy(st)) return
        try { mc.player.sendData('forge:refresh', { mode: 'anvil' }) } catch (eR) {}
        return
      }
      if (action.indexOf('tab:') === 0) {
        if (animBusy(st)) return
        var tabId = action.substring(4)
        if (tabId !== 'enhance' && tabId !== 'repair' && tabId !== 'lock') return
        st.tab = tabId
        st.msg = ''
        st.confirm = false
        return
      }
      if (action.indexOf('sel:') === 0) {
        if (animBusy(st)) return
        st.selKey = action.substring(4)
        st.msg = ''
        st.confirm = false
        // 수리 탭에서는 고른 장비 상태를 바로 알려 준다 (고칠 게 없으면 그렇다고)
        if (st.tab === 'repair') {
          var sp = dmgPartsOf(findItem(st, st.selKey))
          if (sp.max <= 0) st.msg = '내구도가 없는 아이템은 수리할 수 없습니다.'
          else if (sp.dmg <= 0) st.msg = '수리할 필요가 없습니다 — 내구도가 가득 찼습니다. (' + sp.max + ' / ' + sp.max + ')'
        }
        return
      }
      if (action === 'protect') {
        if (animBusy(st)) return
        var selP = findItem(st, st.selKey)
        if (!canDestroyRow(selP ? (selP.enh || 0) : 0)) {
          st.protectOn = false
          st.msg = '이 단계는 파괴가 없어 파괴 방지석이 필요 없습니다.'
          return
        }
        if (!st.freeMode && st.protect < 1) { st.msg = '파괴 방지석이 없습니다.'; return }
        st.protectOn = !st.protectOn
        st.confirm = false
        st.msg = st.protectOn ? ('파괴 방지석 사용 — 파괴 0% (남은 ' + st.protect + '개)') : '파괴 방지석을 껐습니다.'
        return
      }
      if (action === 'luck') {
        if (animBusy(st)) return
        var selL = findItem(st, st.selKey)
        if (!canLuckRow(selL ? (selL.enh || 0) : 0)) {
          st.luckOn = false
          st.msg = '이 단계는 성공률 보석이 필요 없습니다.'
          return
        }
        if (!st.freeMode && st.luck < 1) { st.msg = '성공률 보석이 없습니다.'; return }
        st.luckOn = !st.luckOn
        st.confirm = false
        st.msg = st.luckOn ? ('성공률 보석 사용 — 성공 +' + F.LUCK_BONUS + '%p (남은 ' + st.luck + '개)') : '성공률 보석을 껐습니다.'
        return
      }
      if (action === 'down') {
        if (animBusy(st)) return
        var selD = findItem(st, st.selKey)
        if (!canDownRow(selD ? (selD.enh || 0) : 0)) {
          st.msg = '이 단계(+0~+4)는 하락이 없어 하락 방지권이 필요 없습니다.'
          return
        }
        if (!st.freeMode && st.downProtect < 1) { st.msg = '하락 방지권이 없습니다.'; return }
        st.downProtectOn = !st.downProtectOn
        st.confirm = false
        st.msg = st.downProtectOn ? ('하락 방지권 사용 — 하락 0% (남은 ' + st.downProtect + '개)') : '하락 방지권을 껐습니다.'
        return
      }
      var sel = findItem(st, st.selKey)
      if (action === 'enhance') {
        if (!sel || animBusy(st)) return
        if (stackCount(sel) > 1) { st.msg = '겹쳐 있는 아이템은 강화할 수 없습니다. 1개만 분리해 주세요.'; return }
        if (sel.lock) { st.msg = '잠긴 장비입니다. 잠금 탭에서 먼저 풀어 주세요.'; return }
        if ((sel.enh || 0) >= F.MAX_ENH) { st.msg = '이미 최고 단계입니다.'; return }
        // v13: 재료·골드가 모자라면 단조 스테이지로 넘어가지 않는다 (관리자 무료 모드는 통과)
        normalizeToggles(st)
        if (!st.freeMode) {
          var lack = enhanceLack(st, sel)
          if (lack.length > 0) {
            st.confirm = false
            st.msg = '재료가 부족합니다 — ' + lack.join(' · ')
            return
          }
          if (st.protectOn && Number(st.protect || 0) < 1) { st.msg = '파괴 방지석이 없습니다.'; return }
          if (st.luckOn && Number(st.luck || 0) < 1) { st.msg = '성공률 보석이 없습니다.'; return }
          if (st.downProtectOn && Number(st.downProtect || 0) < 1) { st.msg = '하락 방지권이 없습니다.'; return }
        }
        // 서버 토큰을 받아야 단조가 시작된다. 파괴 위험이면 서버가
        // forge:confirm_required 로 한 번 더 확인시킨다 (더블클릭 방지).
        st.mgPending = { key: sel.key, itemId: sel.itemId }
        st.mgPendingAt = nowMs()
        st.msg = '단조 준비 중...'
        try {
          mc.player.sendData('forge:mg_begin', {
            key: sel.key,
            item: sel.itemId,
            protect: st.protectOn ? 1 : 0,
            downProtect: st.downProtectOn ? 1 : 0,
            luck: st.luckOn ? 1 : 0,
            confirm: st.confirm ? 1 : 0,
            win: st.win || 0
          })
        } catch (eBegin) {
          st.mgPending = null
          st.msg = '서버로 요청을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.'
        }
        return
      }
      if (action === 'repair') {
        if (!sel || animBusy(st)) return
        if (stackCount(sel) > 1) { st.msg = '겹쳐 있는 아이템은 수리할 수 없습니다. 1개만 분리해 주세요.'; return }
        var rq = repairQuoteOf(sel, st.repairDiscount)
        var rp = dmgPartsOf(sel)
        if (rp.max <= 0) { st.msg = '내구도가 없는 아이템은 수리할 수 없습니다.'; return }
        if (rp.dmg <= 0) { st.msg = '수리할 필요가 없습니다 — 내구도가 가득 찼습니다. (' + rp.max + ' / ' + rp.max + ')'; return }
        if (!st.freeMode && Number(st.goldTotal || 0) < rq.gold) {
          st.msg = '금액이 부족합니다 — 필요 ' + fmtMoney(rq.gold) + '원 · 보유 ' + fmtMoney(st.goldTotal) + '원'
          return
        }
        st.confirm = false
        try { mc.player.sendData('forge:repair', { key: sel.key, item: sel.itemId, win: st.win || 0 }) } catch (eRP) {}
        return
      }
      if (action === 'lock' || action === 'unlock') {
        if (!sel || animBusy(st)) return
        if (stackCount(sel) > 1) { st.msg = '겹쳐 있는 아이템은 잠글 수 없습니다. 1개만 분리해 주세요.'; return }
        try { mc.player.sendData('forge:lock', { key: sel.key, item: sel.itemId, lock: action === 'lock' ? 1 : 0, win: st.win || 0 }) } catch (e3) {}
        return
      }
    }

    scr = new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        this.super$renderBackground(g, mx, my, partialTick)
        var font = this.font
        var st = state
        var clicks = []
        var hoverTip = null
        var now = nowMs()
        if (st.mgPending && now - (st.mgPendingAt || 0) > 4000) {
          st.mgPending = null
          st.confirm = false
          st.msg = '서버 응답이 없습니다. 한 번 더 시도해 주세요.'
        }

        // ── 단조 무대 ──
        var SL = null
        if (st.stage) {
          SL = stageLayout(this.width, this.height)
          tickStage(st, now, SL)
          if (!st.stage) SL = null
        }
        if (st.stage && SL) {
          drawStage(g, font, this.width, this.height, st, now, mx, my, clicks)
          this.__clicks = clicks
          return
        }

        var L = layoutOf(this.width, this.height)
        drawBackdrop(g, this.width, this.height, L)
        drawWindowBase(g, L)
        drawTitlePlate(g, font, L, '장비 강화')
        drawTabs(g, font, L, st.tab, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })

        // 자원 칩 + 닫기
        var chipY = L.title.y + 4
        var closeX = L.x + L.w - 30
        var closeY = chipY
        var right = closeX - 5
        var moneyTxt = Number(st.goldTotal) < 0 ? '-' : (fmtMoney(st.goldTotal) + '원')
        if (strW(font, moneyTxt) > 74) moneyTxt = fmtMoney(Math.round(st.goldTotal / 10000)) + '만원'
        var w1 = strW(font, moneyTxt) + 21
        var stoneTxt = String(st.stones + Math.floor(st.stoneSub / F.SUB_STONE_N))
        var w2 = strW(font, stoneTxt) + 21
        drawChip(g, font, right - w1, chipY, null, moneyTxt, (0xFFF3D98A | 0), true)
        drawChip(g, font, right - w1 - 3 - w2, chipY, F.ITEM_STONE, stoneTxt, T.txt)
        drawAdminBadge(g, font, L, st, now)
        var closeHov = hit(mx, my, closeX, closeY, 16, 16)
        drawClose(g, font, closeX, closeY, closeHov)
        clicks.push({ x: closeX, y: closeY, w: 16, h: 16, action: 'close' })
        // 새로고침 — 탭 줄 오른쪽 빈자리 (창틀 안쪽, 탭 3개와 겹치지 않게 layoutOf 가 자리를 잡아 준다)
        var refHov = hit(mx, my, L.refX, L.tabY, L.refW, L.tabH)
        drawRefreshBtn(g, font, L.refX, L.tabY, refHov)
        clicks.push({ x: L.refX, y: L.tabY, w: L.refW, h: L.tabH, action: 'refresh' })

        ensureSelection(st)
        var sel = findItem(st, st.selKey)

        var res = drawDex(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })
        st.listScroll = clampInt(st.listScroll, 0, res.maxScroll)
        if (res.tip) hoverTip = res.tip

        drawHero(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })

        drawInstrument(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })

        drawConsole(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })

        drawStatus(g, font, L, st.msg)
        if (hoverTip) drawTooltip(g, font, mx, my, this.width, this.height, hoverTip)

        this.__clicks = clicks      },

      mouseClicked(mx, my, button) {
        if (button === 0 && state.stage) {
          return stageMouse(state, mx, my, nowMs(), stageLayout(this.width, this.height))
        }
        if (button === 0 && this.__clicks) {
          for (var i = this.__clicks.length - 1; i >= 0; i--) {
            var a = this.__clicks[i]
            if (hit(mx, my, a.x, a.y, a.w, a.h)) {
              var act = a.action
              if (act === 'close') { playSfxSet('click'); sendCloseOnce(); mc.setScreen(null); return true }
              if (act) doAction(state, act)
              return true
            }
          }
        }
        return this.super$mouseClicked(mx, my, button)
      },

      mouseScrolled(mx, my, sx, sy) {
        if (state.stage) return true
        var L = layoutOf(this.width, this.height)
        if (hit(mx, my, L.left.x, L.left.y, L.left.w, L.left.h)) {
          state.listScroll = Math.max(0, state.listScroll + (sy < 0 ? 1 : -1))
          return true
        }
        return false
      },

      keyPressed(keyCode, scanCode, modifiers) {
        if (keyCode === 256) {
          if (state.stage) { stageEsc(state); return true }
          sendCloseOnce()
          mc.setScreen(null)
          return true
        }
        if (keyCode === 82 && !state.stage) { doAction(state, 'refresh'); return true }
        // 1 · 2 · 3 — 탭 전환 (강화 · 수리 · 잠금)
        if (!state.stage && keyCode >= 49 && keyCode <= 51) {
          var tabOrder = ['enhance', 'repair', 'lock']
          doAction(state, 'tab:' + tabOrder[keyCode - 49])
          return true
        }
        if (!state.stage && (keyCode === 257 || keyCode === 32)) {
          // Enter / Space — 지금 탭의 주 버튼 (강화하기 / 수리하기)
          if (state.tab === 'enhance') doAction(state, 'enhance')
          else if (state.tab === 'repair') doAction(state, 'repair')
          return true
        }
        return this.super$keyPressed(keyCode, scanCode, modifiers)
      },

      removed() {
        // 다른 화면(각인창 등)으로 교체되거나 강제로 닫혀도 서버에 알린다
        sendCloseOnce()
      },

      isPauseScreen() { return false }
    }, Text.of('장비 강화'))

    try { scr.__forgeState = state } catch (eS) {}
    try { scr.__forgeMode = state.mode } catch (eM) {}
    return scr
  }

  function openForge(state, data) {
    var scr = openForgeScreen(state, data)
    // 강화 창끼리 교체하는 경우엔 forge:close 를 보내지 않는다
    try { if (activeForge && mc.screen === activeForge) activeForge.__forgeSuppressClose = true } catch (eSup2) {}
    mc.setScreen(scr)
    activeForge = scr
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷 — 강화 창은 forge:open_anvil 만 받는다.
  //   마력 각인은 Engrave_Client_v1.js 가 engrave:open 으로 따로 받는다.
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived('forge:open_anvil', event => safe('open_anvil', () => {
    var d = event.data
    var patch = newForgeState(d)
    if (activeForge && mc.screen === activeForge) {
      applyAnvilPatch(activeForge, patch)
      if (patch.lastOutcome === 'repair') {
        playSfxSet('repair')
        try { activeForge.__forgeState.repairT = nowMs() } catch (eRT) {}
      }
      return
    }
    if (patch.lastOutcome === 'repair') patch.repairT = nowMs()
    openForge(patch, d)
    if (patch.lastOutcome === 'repair') playSfxSet('repair')
  }))

  // 서버 단조 토큰 — 받으면 그 일정으로 단조 무대를 연다
  NetworkEvents.dataReceived('forge:mg_token', event => safe('mg_token', () => {
    if (!activeForge || mc.screen !== activeForge) return
    var st = activeForge.__forgeState
    if (!st || !st.mgPending) return
    var sel = findItem(st, st.mgPending.key)
    st.mgPending = null
    st.confirm = false
    if (!sel) { st.msg = '장비를 찾지 못했습니다. 다시 선택해 주세요.'; return }
    var schedule = []
    var parts = nbtStr(event.data, 'schedule').split(';')
    for (var i = 0; i < parts.length; i++) {
      if (!parts[i]) continue
      var f = parts[i].split(',')
      schedule.push({ fx: Number(f[0]), fy: Number(f[1]), window: Number(f[2]) })
    }
    stageEnter(st, sel, nowMs(), nbtStr(event.data, 'token'), schedule.length ? schedule : null)
  }))

  // 파괴 확인 — 서버가 요구하면 확인 상태로 바꾸고 한 번 더 누르게 한다
  NetworkEvents.dataReceived('forge:confirm_required', event => safe('confirm_required', () => {
    if (!activeForge || mc.screen !== activeForge) return
    var st = activeForge.__forgeState
    if (!st) return
    st.mgPending = null
    st.confirm = true
    st.msg = nbtStr(event.data, 'msg') || '파괴 위험 — 한 번 더 누르면 강화합니다.'
    playSfxSet('click')
  }))

  NetworkEvents.dataReceived('forge:mg_denied', event => safe('mg_denied', () => {
    if (!activeForge || mc.screen !== activeForge) return
    var st = activeForge.__forgeState
    if (!st) return
    st.mgPending = null
    st.confirm = false
    st.msg = nbtStr(event.data, 'msg') || '강화할 수 없습니다.'
  }))

  function applyAnvilPatch(screen, patch) {
    if (!screen || !screen.__forgeState || !patch) return
    var st = screen.__forgeState
    if (st.stage) {
      st.stage.pending = patch
      var now = nowMs()
      if (st.stage.phase === 'settle' && (now - st.stage.t0) >= STAGE.SETTLE_MS) stageBeginResult(st, now)
      return
    }
    // 탭은 사용자가 고른 것을 유지한다
    applyPatchNow(st, patch)
  }

  // /강화 관리 무료 — 열려 있는 창에만 무료 모드 상태를 반영한다 (창을 강제로 열지 않음)
  NetworkEvents.dataReceived('forge:admin_state', event => safe('admin_state', () => {
    var v = nbtBool(event.data, 'freeAdmin')
    var st = null
    if (activeForge && mc.screen === activeForge) {
      try { st = activeForge.__forgeState } catch (e0) { st = null }
    }
    if (!st) return
    st.freeMode = !!v
    normalizeToggles(st)
    st.msg = v ? '관리자 무료 모드 ON — 재료·골드 없이 강화합니다.' : '관리자 무료 모드 OFF'
  }))

  // 점검 시작 시 서버가 보내는 강제 종료 — 열려 있는 강화 화면만 닫는다
  // (removed() 가 forge:close 를 보내 관리자 무료 세션도 해제된다)
  NetworkEvents.dataReceived('forge:force_close', event => safe('force_close', () => {
    if (!activeForge || mc.screen !== activeForge) return
    activeForge = null
    mc.setScreen(null)
  }))

  // ── 아이템 툴팁: 강화 수치 + 각인 목록 ─────────────────────────
  function compsOfStack(st) {
    if (!st) return ''
    var s = ''
    try {
      var v = st.componentString
      if (typeof v === 'function') { try { v = v() } catch (e2) { v = null } }
      if (v !== undefined && v !== null) s = String(v)
    } catch (e) {}
    if (!s || s === '[]') {
      try {
        var t = String(st.toItemString())
        var idx = t.indexOf('[')
        if (idx > 0) s = t.substring(idx)
      } catch (e3) {}
    }
    return s
  }

  function numInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    if (i < 0) return null
    var j = i + key.length + 1
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if ((ch >= '0' && ch <= '9') || ch === '-' || ch === '+') { out += ch; j++ }
      else break
    }
    if (!out) return null
    var n = parseInt(out, 10)
    return isNaN(n) ? null : n
  }

  function strInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    if (i < 0) return ''
    var j = i + key.length + 1
    while (j < s.length && s.charAt(j) === ' ') j++
    if (s.charAt(j) !== '\"') return ''
    j++
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if (ch === '\\') { out += s.charAt(j + 1); j += 2; continue }
      if (ch === '\"') break
      out += ch
      j++
    }
    return out
  }

  // 감정 등급 → 툴팁 색 코드 (§)
  var GRADE_CODE = {
    normal: '\u00a78', uncommon: '\u00a7a', rare: '\u00a79', epic: '\u00a75',
    unique: '\u00a76', legendary: '\u00a7c', mythic: '\u00a7d'
  }

  function stackState(st) {
    var out = { enh: 0, lock: false, grade: 'unidentified', slots: [] }
    if (!st) return out
    var txt = compsOfStack(st)
    var n = numInText(txt, F.KEY_ENH)
    if (n !== null) out.enh = S.clampInt(n, 0, F.MAX_ENH)
    var l = numInText(txt, F.KEY_LOCK)
    out.lock = l !== null && l > 0
    out.grade = S.gradeIdOf(strInText(txt, F.KEY_GRADE))
    var keys = [F.KEY_SEAL1, F.KEY_SEAL2, F.KEY_SEAL3, F.KEY_SEAL4, F.KEY_SEAL5, F.KEY_SEAL6]
    for (var i = 0; i < keys.length; i++) {
      var e = S.parseSlotText(strInText(txt, keys[i]))
      out.slots.push(e)
    }
    out.slots = S.clampSlots(out.slots, out.grade)
    return out
  }

  function registerTooltip() {
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.ItemTooltipEvent', event => safe('tooltip', () => {
        var st = null
        try { st = typeof event.getItemStack === 'function' ? event.getItemStack() : event.itemStack } catch (e) { st = null }
        if (!st) return
        var state = stackState(st)
        var hasSlot = false
        for (var k = 0; k < state.slots.length; k++) if (state.slots[k]) hasSlot = true
        if (state.enh <= 0 && !hasSlot && state.grade === 'unidentified') return
        var lines = []
        // 감정 등급 — [미확인] / [노말] … [신화]
        var code = GRADE_CODE[state.grade] || '\u00a78'
        if (state.grade === 'unidentified') {
          lines.push('\u00a78[미확인] \u00a77숫돌에서 감정하면 등급과 각인 칸이 정해집니다')
        } else {
          lines.push(code + '\u00a7l[' + S.gradeName(state.grade) + ']\u00a7r \u00a77각인 ' +
            S.gradeSlots(state.grade) + '칸' +
            (S.gradeSlots(state.grade) > 0 ? (' \u00a78· 최대 Lv.' + S.gradeMaxLv(state.grade)) : ' \u00a78· 재감정으로 등급을 올리세요'))
        }
        if (state.enh > 0) {
          var cat = S.categoryOf(String(st.id))
          var kindT = ''
          try { kindT = S.itemKindOf(String(st.id)) } catch (eKind) {}
          var b = S.bonusOfItem ? S.bonusOfItem(String(st.id), state.enh, []) : S.bonusOf(cat, state.enh, [])
          var extra = ''
          if (kindT === 'shield') extra = '  방어력 +' + pct2(b.armor) + ' (손 장착)'
          else if (kindT === 'bow' || kindT === 'crossbow') extra = '  화살 피해 +' + pct2(b.atk)
          else if (kindT === 'axe') extra = '  공격력 +' + pct2(b.atk) + ' · 채굴 +' + Math.round(b.minePct) + '%'
          else if (cat === 'weapon') extra = '  공격력 +' + pct2(b.atk)
          else if (cat === 'armor') extra = '  방어력 +' + pct2(b.armor)
          else if (cat === 'tool') extra = '  채굴 +' + Math.round(b.minePct) + '%'
          lines.push('\u00a76\u00a7l+ ' + state.enh + ' 강화\u00a7r\u00a77' + extra)
        }
        for (var i = 0; i < state.slots.length; i++) {
          var sl = state.slots[i]
          if (!sl) continue
          lines.push('\u00a7b\u25c6 ' + S.enchName(sl.id) + ' ' + S.roman(sl.lv) + '\u00a7r \u00a78(Lv.' + sl.lv + ')')
        }
        if (state.lock) lines.push('\u00a78잠김 (강화·각인 금지)')
        var list = null
        try { list = event.getToolTip() } catch (e2) { list = null }
        if (!list) return
        var at = 1
        for (var j = 0; j < lines.length; j++) {
          try { list.add(at + j, Text.of(lines[j])) } catch (e3) { break }
        }
      }))
    } catch (e) {
      console.error('[Forge] 툴팁 이벤트 등록 실패(툴팁 없이 동작): ' + e)
    }
  }
  registerTooltip()

  // ══════════════════════════════════════════════════════════════
  // 바닐라 모루·마법부여대 화면 최후 방어 (2026-12-15)
  // ══════════════════════════════════════════════════════════════
  //  서버가 어떤 이유로든 바닐라 OpenScreen(AnvilMenu · EnchantmentMenu)을 보내면
  //  그 화면이 우리 창을 덮어씁니다. 서버(Forge_Server_v9 · Engrave_Server_v2)가
  //  1차 방어이고, 여기는 마지막 그물입니다 — 정확히 바닐라 AnvilScreen /
  //  EnchantmentScreen 두 클래스(그 하위 포함)만 막습니다.
  //  다른 모드 화면·우리 커스텀 창은 절대 건드리지 않습니다.
  function registerVanillaScreenGuard() {
    var AnvilScreenCls = null
    var EnchantScreenCls = null
    var GrindScreenCls = null
    try { AnvilScreenCls = Java.loadClass('net.minecraft.client.gui.screens.inventory.AnvilScreen') } catch (e1) { AnvilScreenCls = null }
    try { EnchantScreenCls = Java.loadClass('net.minecraft.client.gui.screens.inventory.EnchantmentScreen') } catch (e2) { EnchantScreenCls = null }
    try { GrindScreenCls = Java.loadClass('net.minecraft.client.gui.screens.inventory.GrindstoneScreen') } catch (e3) { GrindScreenCls = null }
    if (!AnvilScreenCls && !EnchantScreenCls && !GrindScreenCls) {
      console.error('[Forge] 바닐라 화면 가드를 등록하지 못했습니다 (화면 클래스 로드 실패)')
      return
    }
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.client.event.ScreenEvent$Opening', event => {
        var scr = null
        try { scr = event.getNewScreen() } catch (e0) { return }
        if (!scr) return
        var hit = false
        try { if (AnvilScreenCls && (scr instanceof AnvilScreenCls)) hit = true } catch (e3) {}
        try { if (!hit && EnchantScreenCls && (scr instanceof EnchantScreenCls)) hit = true } catch (e4) {}
        try { if (!hit && GrindScreenCls && (scr instanceof GrindScreenCls)) hit = true } catch (e5) {}
        if (!hit) return
        // 1) 바닐라 화면은 열지 않는다 — 우리 창이 그대로 남는다
        try { event.setCanceled(true) } catch (eC) {}
        // 2) 서버가 방금 연 바닐라 컨테이너는 바로 닫는다 (빈 모루창이 서버에 남지 않게)
        closeServerContainer()
      })
    } catch (eR) {
      console.error('[Forge] 바닐라 화면 가드 등록 실패: ' + eR)
    }
  }

  // 바닐라가 열어 둔 컨테이너를 서버에 닫으라고 알리고 클라 상태도 인벤토리로 되돌린다.
  function closeServerContainer() {
    try {
      var p = mc.player
      if (!p) return
      var menu = null
      try { menu = p.containerMenu } catch (e0) { menu = null }
      if (!menu) return
      var id = 0
      try { id = Number(menu.containerId) } catch (e1) { id = 0 }
      if (id <= 0) return
      try {
        var PktCls = Java.loadClass('net.minecraft.network.protocol.game.ServerboundContainerClosePacket')
        p.connection.send(new PktCls(id))
      } catch (e2) {}
      try { p.containerMenu = p.inventoryMenu } catch (e3) {}
    } catch (e) {}
  }
  registerVanillaScreenGuard()

  console.info('[Forge] 클라이언트 v15 준비 완료 (흑요석+금박 텍스처 · 탭 3종 강화/수리/잠금 · 5타 단조 · 바닐라창 가드)')
})()
