// kubejs/client_scripts/Mail_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  ✉️  우 편 함 — 인벤토리 9탭 일체형 · 다크 베이지 & 올리브 (2026-12-19 리뉴얼)
//
//  · 왼쪽 9탭 세로 독은 Life_Client_v18 · Attendance_Client_v1 · Ranking_Client_v1 · Shop_Client_v21 과
//    똑같다 — life_parchment/widgets.png 의 tab_on·tab_hover·tab_off 판과 life_parchment/icons.png 의
//    48x48 컬러 아이콘을 그대로 쓴다. '우편함' 탭이 세이지 올리브(#506B3E) 활성 · 다른 탭을 누르면
//    Life 와 같은 경로로 화면 전환(runCommand / 전용 창).
//  · 바깥 틀 #C5B9A1 매트 다크 베이지 · 외곽 #4A4232 · 내부 카드 #D0C5AF/#D6CCB7 · 편지지 #D6CCB7~#E8E0D0
//    활성/수령/발송 버튼 #506B3E · 글자 #2E2A22 — 파티(Party_v2)·인벤토리(Life_v18)·출석·랭킹과 통일.
//  · 텍스처 assets/kubejs/textures/gui/mail_parchment/ (4배 슈퍼샘플 → 설계 px×2, 파일 크기는
//    Mail_Shared_v1.js 의 TEX_SIZE 와 정확히 같다). 없거나 blit 이 실패하면 그 조각만 fill 폴백.
//  · 설계 좌표 = GUI 논리 픽셀 1:1 · 블록 568x302 = [왼쪽 9탭 독 48] + [우편함 창 520x302]
//    화면이 작으면 통째로 k 배율로 줄인다 (pose translate + scale, 입력칸 EditBox 만 화면 좌표).
//
//  화면 구성
//    [받은 우편함] 왼쪽 우편 목록 → 오른쪽 편지지(본문·첨부 4칸·원) · [수령하기] [삭제]
//    [우편 쓰기]   받는 사람 고르기 → 제목·내용(편지지 미리보기) → 첨부·송금액 → [발송]
//    [관리 발송]   (OP) 대상 고르기 → 선물 4칸·동봉 금액 → [전체 발송]/[선택 발송 (N명)]
//    아래줄        [모두 받기 (N)] · 안내 문구/결과 토스트 · 보유 금액
//    필터 칩       목록 머리 아래 전체 / 안 받음 / 첨부 있음 / 시스템 (2026-12-31)
//
//  최근 수정 유지 필수
//    · 받는 사람 표시 '프로필닉 (마크아이디)' — personLabel / decodePeople / decodeTargets
//    · 개수 선택 모달 Z-order — 고르기 창 Z=400 → 개수 선택 창 Z=1000 → 툴팁 Z=1500,
//      레이어 경계마다 g.flush() + disableDepthTest + translate(0,0,Z), 종료 시 flush + popPose + enableDepthTest
//    · 선물/첨부 개수 — 새로 고르면 1개로 시작(+1/+10/최대), 이미 담은 칸은 그 개수로 시작,
//      담은 칸 배지·툴팁은 가방 전체 수가 아니라 '담은 개수'를 보여 주고, 서버로 slot:count 를 보낸다.
//    · 받은함 필터(전체/안 받음/첨부 있음/시스템) — 필터를 바꾸면 안 보이는 선택은 첫 보이는 편지로 이동,
//      서버 우편 줄 10번째 flags(시스템·관리)·11번째 hadAttach(수령 후에도 첨부 있었음) 를 읽는다.
//    · 모두 받기 — 서버 claimall 원자 처리 결과(claimResult/claimOk/claimDone/claimPartial/claimRemaining)로
//      아래줄 가운데 토스트 알약(성공 세이지/부분 테라코타/실패 빨강, 4.5초)을 띄운다.
//
//  KubeJS Rhino 1.21.1 규칙
//    · 변수는 전부 var (블록 안 let/const 금지) · 8자리 색은 | 0
//    · blit 은 11인자 스케일 시그니처만, 실패하면 코드 그림 폴백
//    · drawString 은 6인자 명시 시그니처 + 폴백
//    · g.fill 은 끝점 → fillRect(g, x, y, w, h, col) 로만
//    · Java 객체(g·font·mc·screen)에 임의 필드 대입 금지
// ══════════════════════════════════════════════════════════════════════
(() => {
  var Mail = global.Mail
  if (!Mail) {
    console.error('[우편함] startup_scripts/Mail_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var CFG = Mail.CFG
  var CH = Mail.CH
  var ACT = Mail.ACT
  var TAB = Mail.TAB
  var TAB_BULK = 'bulk'      // (OP 전용) 공지·보상 단체 발송 · 템플릿 탭

  // 텍스처 — 공유 파일의 TEX 를 그대로 복사하고, 탭 독·아이콘(life_parchment)만 더한다.
  var TEX = {}
  for (var texKey in Mail.TEX) TEX[texKey] = Mail.TEX[texKey]
  TEX.lifeWidgets = 'kubejs:textures/gui/life_parchment/widgets.png'
  TEX.lifeIcons = 'kubejs:textures/gui/life_parchment/icons.png'
  var SZ = {}
  for (var szKey in Mail.TEX_SIZE) SZ[szKey] = Mail.TEX_SIZE[szKey]
  SZ.lifeWidgets = [256, 128]
  SZ.lifeIcons = [384, 240]
  // 모든 mail_parchment PNG 는 설계 px × 2 (TEXMUL 2) — blit 할 때 설계 px 로 넘긴다.
  // life_parchment 위젯·아이콘은 1:1 (설계 px == 텍셀).

  // C: 어두운 가죽 배경 전제였던 옛 색을 '다크 베이지 & 올리브' 기준으로 다시 잡는다.
  //    (life_parchment · attendance_parchment · ranking_parchment 와 같은 값)
  var C = {}
  for (var cKey in Mail.C) C[cKey] = Mail.C[cKey]
  C.ink = (0xFF2E2A22 | 0)
  C.inkSoft = (0xFF57503F | 0)
  C.inkFaint = (0xFF7A7260 | 0)
  C.inkGold = (0xFF6E5A2C | 0)
  C.paper = (0xFFC5B9A1 | 0)
  C.paperHi = (0xFFD6CCB7 | 0)
  C.paperDk = (0xFFB6AA92 | 0)
  C.card = (0xFFD0C5AF | 0)
  C.sand = (0xFFD6CCB7 | 0)
  C.line = (0xFF6E6654 | 0)
  C.edgeDark = (0xFF4A4232 | 0)
  C.lineSoft = (0x886E6654 | 0)
  C.hiLine = (0x66F7F0E0 | 0)
  C.leather = (0xFFB6AA92 | 0)
  C.leatherHi = (0xFFD6CCB7 | 0)
  C.leatherDk = (0xFFA79B84 | 0)
  C.gold = (0xFF8A6420 | 0)
  C.goldHi = (0xFF453D2B | 0)      // 옛 금색 글자 자리 → 짙은 올리브브라운 잉크 (베이지 위 대비)
  C.goldLo = (0xFF6E6654 | 0)
  C.brass = (0xFF8A7A5C | 0)
  C.cream = (0xFFFFF9EC | 0)
  C.offwhite = (0xFFF4F1EA | 0)
  C.wax = (0xFFA1453C | 0)
  C.waxHi = (0xFFC05B4E | 0)
  C.waxDk = (0xFF6E2A24 | 0)
  C.green = (0xFF506B3E | 0)
  C.greenHi = (0xFF33462A | 0)     // 옛 밝은 초록 글자 → 진한 올리브 잉크
  C.greenDk = (0xFF3D562F | 0)
  C.red = (0xFFA1453C | 0)
  C.redHi = (0xFF8A352C | 0)       // 옛 밝은 빨강 글자 → 테라코타 잉크
  C.redDk = (0xFF6E2A24 | 0)
  C.blue = (0xFF1F4C7A | 0)
  C.white = (0xFFFFF9EC | 0)       // 아이템 수량(그림자 동반) 전용
  C.gray = (0xFF6B6353 | 0)
  C.grayDk = (0xFF57503F | 0)
  C.slotBg = (0x3A8E8268 | 0)
  C.slotEdge = (0xFF6E6654 | 0)
  C.sage = (0xFF506B3E | 0)
  C.sageHi = (0xFF92B27A | 0)
  C.sageDk = (0xFF33462A | 0)
  C.sageDeep = (0xFF3D562F | 0)
  C.sageLight = (0xFFCDE6B6 | 0)
  C.amber = (0xFF8A6420 | 0)
  C.dim = (0xB316130E | 0)
  C.dim2 = (0x6016130E | 0)
  C.shadow = (0x66000000 | 0)
  C.hoverWash = (0x44FFF7E0 | 0)
  C.goldLight = (0xFFFFE9A8 | 0)
  TEX.claimStamp = 'kubejs:textures/gui/mail_parchment/claim_stamp.png'
  SZ.claimStamp = [256, 256]

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var McEditBox = Java.loadClass('net.minecraft.client.gui.components.EditBox')
  var mc = McMinecraft.getInstance()

  var McInventoryScreen = null
  try { McInventoryScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen') } catch (eInv) { McInventoryScreen = null }

  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }
  var RenderSysCls = null
  try { RenderSysCls = Java.loadClass('com.mojang.blaze3d.systems.RenderSystem') } catch (eRS) { RenderSysCls = null }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error('[우편함] ' + label + ': ' + e)
      return undefined
    }
  }

  function nowMs() {
    try { var n = Date.now(); if (n) return Number(n) } catch (e) {}
    return 0
  }

  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v) || 0)
    if (n < lo) n = lo
    if (n > hi) n = hi
    return n
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 텍스처 — 11인자 blit(확대/축소) · 9조각 · Life 탭 위젯
  // ══════════════════════════════════════════════════════════════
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

  // 11인자 blit — 원본(u,v,sw,sh)은 텍셀, 목적지는 설계 px
  function blitSub(g, name, x, y, w, h, u, v, sw, sh) {
    if (!g || !(w > 0) || !(h > 0) || !isFinite(x) || !isFinite(y)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    if (!rl) return false
    var sz = SZ[name] || [256, 256]
    var tw = Math.round(Number(sz[0]) || 0)
    var th = Math.round(Number(sz[1]) || 0)
    if (!(tw > 0) || !(th > 0)) return false
    var u0 = Math.round(Number(u) || 0)
    var v0 = Math.round(Number(v) || 0)
    var sw0 = Math.round(Number(sw) || 0)
    var sh0 = Math.round(Number(sh) || 0)
    if (!(sw0 > 0) || !(sh0 > 0)) return false
    if (u0 < 0) u0 = 0
    if (v0 < 0) v0 = 0
    if (u0 + sw0 > tw) sw0 = tw - u0
    if (v0 + sh0 > th) sh0 = th - v0
    if (!(sw0 > 0) || !(sh0 > 0)) return false
    try {
      g.blit(rl, Math.round(x), Math.round(y), Math.round(w), Math.round(h), u0, v0, sw0, sh0, tw, th)
      return true
    } catch (e1) {
      try {
        if (u0 === 0 && v0 === 0 && sw0 === tw && sh0 === th) {
          g.blit(rl, Math.round(x), Math.round(y), 0, 0, Math.round(w), Math.round(h), tw, th)
          return true
        }
      } catch (e2) {}
    }
    return false
  }

  // 파일 전체를 설계 크기로
  function blitTex(g, name, x, y, w, h) {
    var sz = SZ[name] || [256, 256]
    return blitSub(g, name, x, y, w, h, 0, 0, sz[0], sz[1])
  }

  // 9조각 — c = 설계 px 모서리 (원본 텍셀은 c×2). 모서리는 1:1, 변·가운데는 늘린다.
  function blitNine(g, name, x, y, w, h, c) {
    if (!g || !(w > 0) || !(h > 0) || !isFinite(x) || !isFinite(y)) return false
    if (!texReady(name)) return false
    var rl = texRL(name)
    if (!rl) return false
    var sz = SZ[name] || [256, 256]
    var tw = Math.round(Number(sz[0]) || 0)
    var th = Math.round(Number(sz[1]) || 0)
    if (!(tw > 0) || !(th > 0)) return false
    var X = Math.round(x)
    var Y = Math.round(y)
    var W = Math.round(w)
    var H = Math.round(h)
    if (!(W > 0) || !(H > 0)) return false
    var cc = Math.max(2, Math.round(c || 6))
    var bs = cc * 2
    if (W < cc * 2 + 2 || H < cc * 2 + 2 || bs * 2 >= tw || bs * 2 >= th) return blitTex(g, name, X, Y, W, H)
    var xs = [X, X + cc, X + W - cc]
    var ws = [cc, W - cc * 2, cc]
    var us = [0, bs, tw - bs]
    var uw = [bs, tw - bs * 2, bs]
    var ys = [Y, Y + cc, Y + H - cc]
    var hs = [cc, H - cc * 2, cc]
    var vs = [0, bs, th - bs]
    var vh = [bs, th - bs * 2, bs]
    var rr
    var kk
    var okAll = true
    var drawn = 0
    try {
      for (rr = 0; rr < 3; rr++) {
        for (kk = 0; kk < 3; kk++) {
          if (ws[kk] <= 0 || hs[rr] <= 0) continue
          if (blitSub(g, name, xs[kk], ys[rr], ws[kk], hs[rr], us[kk], vs[rr], uw[kk], vh[rr])) drawn++
          else okAll = false
        }
      }
    } catch (eNine) { okAll = false }
    if (drawn === 0) return false
    return okAll
  }

  // Life 위젯 판 (life_parchment/widgets.png 1:1) — Life_Client_v18 의 W 와 같은 값
  var LW = { tab_off: [0, 52, 6, 8], tab_on: [44, 52, 6, 8], tab_hover: [88, 52, 6, 8] }
  // Life 아이콘 (life_parchment/icons.png 48x48 셀) — Life_Client_v18 의 IC 와 같은 값
  var LIC = {
    knight: [0, 192, 48, 48], sprout: [48, 0, 48, 48], coinbag: [96, 0, 48, 48],
    map: [144, 0, 48, 48], party: [192, 0, 48, 48], calendar: [240, 96, 48, 48],
    crown: [288, 96, 48, 48], scales: [336, 96, 48, 48], mail: [0, 144, 48, 48],
    crest: [240, 0, 48, 48], gear: [288, 0, 48, 48], book: [192, 96, 48, 48], skill: [288, 192, 48, 48]
  }

  // 48x48 Life 아이콘 (life_parchment/icons.png) — 탭 독 · 머리띠 전용
  function txLifeIcon(g, name, x, y, size) {
    var reg = LIC[name]
    if (!reg) return false
    var s = size || 16
    return blitSub(g, 'lifeIcons', x, y, s, s, reg[0], reg[1], 48, 48)
  }

  // Life 탭 판 9조각 — reg = [sx, sy, c, e] (텍셀 = 설계 px 1:1)
  function txWigNine(g, reg, x, y, w, h) {
    if (!reg) return false
    var sx = reg[0]
    var sy = reg[1]
    var c = reg[2]
    var e = reg[3]
    var X = Math.round(x)
    var Y = Math.round(y)
    var W = Math.round(w)
    var H = Math.round(h)
    if (W <= 0 || H <= 0) return true
    if (W < c * 2 + 2 || H < c * 2 + 2) return blitSub(g, 'lifeWidgets', X, Y, W, H, sx, sy, c * 2 + e, c * 2 + e)
    var mw = W - c * 2
    var mh = H - c * 2
    if (!blitSub(g, 'lifeWidgets', X, Y, c, c, sx, sy, c, c)) return false
    if (!blitSub(g, 'lifeWidgets', X + W - c, Y, c, c, sx + c + e, sy, c, c)) return false
    if (!blitSub(g, 'lifeWidgets', X, Y + H - c, c, c, sx, sy + c + e, c, c)) return false
    if (!blitSub(g, 'lifeWidgets', X + W - c, Y + H - c, c, c, sx + c + e, sy + c + e, c, c)) return false
    if (!blitSub(g, 'lifeWidgets', X + c, Y, mw, c, sx + c, sy, e, c)) return false
    if (!blitSub(g, 'lifeWidgets', X + c, Y + H - c, mw, c, sx + c, sy + c + e, e, c)) return false
    if (!blitSub(g, 'lifeWidgets', X, Y + c, c, mh, sx, sy + c, c, e)) return false
    if (!blitSub(g, 'lifeWidgets', X + W - c, Y + c, c, mh, sx + c + e, sy + c, c, e)) return false
    if (!blitSub(g, 'lifeWidgets', X + c, Y + c, mw, mh, sx + c, sy + c, e, e)) return false
    return true
  }

  // 9조각 경계 (설계 px) — mail_parchment_art/build.py 와 같아야 한다
  var C9 = { window: 48, shadow: 48, panel: 12, letter: 14, row: 6, tab: 8, chip: 6, btn: 8 }

  // ══════════════════════════════════════════════════════════════
  // 2. 그리기 도구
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

  function box(g, x, y, w, h, col) {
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

  function bevel(g, x, y, w, h, top, bot, edge) {
    if (!(w > 0) || !(h > 0)) return
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, edge)
    fillRect(g, x + 1, y + 1, w - 2, 1, mixColor(edge, C.cream, 0.5))
    fillRect(g, x + 1, y + h - 2, w - 2, 1, mixColor(edge, C.ink, 0.6))
  }

  // 둥근 사각형 — 텍스처가 없을 때·작은 배지의 코드 폴백
  function roundRect(g, x, y, w, h, r, body, edge) {
    if (!(w > 0) || !(h > 0)) return
    var rr = Math.max(0, Math.min(Math.floor(r || 0), Math.floor(Math.min(w, h) / 2)))
    if (rr <= 0) {
      fillRect(g, x, y, w, h, body)
      if (edge !== undefined && edge !== null) box(g, x, y, w, h, edge)
      return
    }
    fillRect(g, x + rr, y, w - rr * 2, h, body)
    fillRect(g, x, y + rr, rr, h - rr * 2, body)
    fillRect(g, x + w - rr, y + rr, rr, h - rr * 2, body)
    if (edge === undefined || edge === null) return
    fillRect(g, x + rr, y, w - rr * 2, 1, edge)
    fillRect(g, x + rr, y + h - 1, w - rr * 2, 1, edge)
    fillRect(g, x, y + rr, 1, h - rr * 2, edge)
    fillRect(g, x + w - 1, y + rr, 1, h - rr * 2, edge)
    fillRect(g, x + Math.round(rr * 0.35), y + Math.round(rr * 0.35), 1, 1, edge)
    fillRect(g, x + w - 1 - Math.round(rr * 0.35), y + Math.round(rr * 0.35), 1, 1, edge)
    fillRect(g, x + Math.round(rr * 0.35), y + h - 1 - Math.round(rr * 0.35), 1, 1, edge)
    fillRect(g, x + w - 1 - Math.round(rr * 0.35), y + h - 1 - Math.round(rr * 0.35), 1, 1, edge)
  }

  function dashedLine(g, x, y, w, col) {
    for (var i = 0; i < w; i += 4) {
      fillRect(g, x + i, y, Math.min(2, w - i), 1, col)
    }
  }

  // 작은 마름모 점 — 배지 앞 점 표식
  function gemDot(g, cx, cy, r, col) {
    fillRect(g, cx - 1, cy - r, 3, r * 2 + 1, col)
    fillRect(g, cx - r, cy - 1, r * 2 + 1, 3, col)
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
    try { g.drawString(font, s, x0, y0, (color | 0), sh); return } catch (e1) {}
    try { g.drawString(font, s, x0, y0, (color | 0)) } catch (e2) {}
  }

  var widthCache = {}
  var widthFont = null
  function strW(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (widthFont !== font) { widthCache = {}; widthFont = font }
    var w = widthCache[s]
    if (w === undefined) {
      try { w = Number(font.width(s)) || 0 } catch (e) { w = s.length * 6 }
      widthCache[s] = w
    }
    return w
  }

  function drawTextScaled(g, font, text, x, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var sc = Number(scale) || 1
    if (sc <= 0.01) return
    if (Math.abs(sc - 1) < 0.01) { drawStr(g, font, s, x, y, color, shadow); return }
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color, shadow)
    } catch (e) {
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
  }

  function drawCenter(g, font, text, cx, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(cx - strW(font, s) / 2), y, color, shadow)
  }

  function drawRight(g, font, text, right, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    drawStr(g, font, s, Math.round(right - strW(font, s)), y, color, shadow)
  }

  function drawCenterScaled(g, font, text, cx, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    var sc = Number(scale) || 1
    var w = strW(font, s) * sc
    drawTextScaled(g, font, s, Math.round(cx - w / 2), y, sc, color, shadow)
  }

  function drawRightScaled(g, font, text, right, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    var sc = Number(scale) || 1
    var w = strW(font, s) * sc
    drawTextScaled(g, font, s, Math.round(right - w), y, sc, color, shadow)
  }

  // maxW 안에 들어가는 글자 크기 배율
  function fitText(font, text, maxW, scale) {
    var s = String(text === undefined || text === null ? '' : text)
    var sc = Number(scale) || 1
    var w = strW(font, s) * sc
    if (w <= maxW) return sc
    if (w <= 0) return sc
    return Math.max(0.62, sc * (maxW / w))
  }

  // maxW 에 맞게 줄임말(…)
  function fit(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!(maxW > 0)) return ''
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // ── 최상단 레이어 ─────────────────────────────────────────────
  //   GuiGraphics 는 그리기 명령을 RenderType 별 버퍼에 쌓아 두었다가 g.flush() 때 그린다.
  //   RenderSystem.disableDepthTest() 같은 깊이 상태는 flush 되는 순간에 적용되므로,
  //   레이어 경계에서 g.flush() 로 배치를 먼저 비워야 깊이 검사가 실제로 먹는다.
  //   Z 계층은 레이어 안의 renderItem(+150)·개수/내구도 바(+300)·renderItemDecorations(+200)가
  //   다음 레이어 Z 에 닿지 못하게 넉넉히 벌린다: 고르기 창 400 → 개수 선택 창 1000 → 툴팁 1500.
  //   끝나면 반드시 g.flush() 후 popPose + enableDepthTest 로 되돌린다.
  var topLayerDepth = 0

  function flushGfx(g) {
    if (!g) return
    try { if (typeof g.flush === 'function') g.flush() } catch (eFl) {}
  }

  function beginTopLayer(g, z) {
    var layer = { pushed: false, depthOff: false }
    // 이전 레이어 배치를 지금 상태(깊이 검사 켜짐)로 먼저 비운다
    flushGfx(g)
    if (RenderSysCls) {
      try { RenderSysCls.disableDepthTest(); layer.depthOff = true; topLayerDepth++ } catch (eD) {}
    }
    try {
      g.pose().pushPose()
      layer.pushed = true
      g.pose().translate(0, 0, Number(z) || 0)
    } catch (eZ) {
      if (layer.pushed) { try { g.pose().popPose() } catch (eZ2) {} }
      layer.pushed = false
    }
    return layer
  }

  function endTopLayer(g, layer) {
    if (!layer) return
    // 이 레이어 배치는 자세를 되돌리기 전에, 깊이 검사가 꺼진 상태로 지금 그려 낸다
    flushGfx(g)
    if (layer.pushed) { try { g.pose().popPose() } catch (eP) {} }
    if (layer.depthOff && RenderSysCls) {
      if (topLayerDepth > 0) topLayerDepth--
      if (topLayerDepth === 0) { try { RenderSysCls.enableDepthTest() } catch (eE) {} }
    }
  }

  // 아이템 개수 — renderItem 은 깊이(Z)를 갖고 그려져서, 그냥 뒤에 쓴 숫자가
  // 아이콘 뒤에 가려 안 보인다. 툴팁보다는 아래, 아이콘보다는 위인 Z 에서 쓴다.
  function drawCount(g, font, count, right, y) {
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, 300)
    } catch (eZ) {
      if (pushed) { try { g.pose().popPose() } catch (eZ2) {} }
      pushed = false
    }
    try {
      drawRight(g, font, String(count), right, y, C.white, true)
    } catch (e) {} finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
  }

  function drawWidgetAt(g, widget, mx, my, pt, z) {
    if (!g || !widget) return false
    var vis = true
    try { vis = (widget.visible !== false) } catch (eV) { vis = true }
    if (!vis) return false
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, Number(z) || 0)
      if (typeof widget.render === 'function') {
        widget.render(g, mx, my, pt)
        return true
      }
      if (typeof widget.renderWidget === 'function') {
        widget.renderWidget(g, mx, my, pt)
        return true
      }
      return false
    } catch (e) {
      return false
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 소리
  // ══════════════════════════════════════════════════════════════
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (eS) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (eSS) { McSimpleSound = null }

  function soundField(name) {
    if (!McSoundEvents) return null
    try {
      var v = McSoundEvents[name]
      if (v === undefined || v === null) return null
      try { if (typeof v.value === 'function') return v.value() } catch (e1) {}
      return v
    } catch (e3) { return null }
  }

  function playSfx(name, pitch, volume) {
    try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.cli && typeof ra.cli.playUi === 'function') return ra.cli.playUi(name, pitch) } catch (eRa) {}   // 🔊 18번 사운드 믹서: UI 배율(0~100%) 곱해 재생 — 실패/음소거 시 아래 원래 경로
    try {
      var ev = soundField(name)
      if (!ev) return false
      var p = Number(pitch)
      if (!p || p <= 0 || isNaN(p)) p = 1
      var vol = Number(volume)
      if (!vol || vol <= 0 || isNaN(vol)) vol = 1
      try {
        if (McSimpleSound && mc && typeof mc.getSoundManager === 'function') {
          var mgr = mc.getSoundManager()
          if (mgr) {
            var inst = null
            try { inst = McSimpleSound.forUI(ev, p) } catch (e4) { inst = McSimpleSound.forUI(ev, p, vol) }
            if (inst) { mgr.play(inst); return true }
          }
        }
      } catch (e5) {}
      try {
        var pl = mc ? mc.player : null
        if (pl && typeof pl.playSound === 'function') { pl.playSound(ev, vol, p); return true }
      } catch (e6) {}
      return false
    } catch (eAll) { return false }
  }

  var SFX = {
    open: [['UI_TOAST_IN', 1.05, 0.30], ['AMETHYST_BLOCK_CHIME', 1.25, 0.14]],
    click: [['UI_BUTTON_CLICK', 1.0, 0.30]],
    tab: [['BOOK_PAGE_TURN', 1.25, 0.34], ['UI_BUTTON_CLICK', 1.5, 0.14]],
    send: [['ITEM_BOOK_PUT', 1.0, 0.50], ['AMETHYST_BLOCK_CHIME', 1.5, 0.20]],
    receive: [['PLAYER_LEVELUP', 1.0, 0.60], ['ITEM_PICKUP', 1.2, 0.30], ['AMETHYST_BLOCK_CHIME', 1.6, 0.18]],
    money: [['EXPERIENCE_ORB_PICKUP', 1.4, 0.30]],
    error: [['NOTE_BLOCK_BASS', 0.7, 0.35]],
    remove: [['ANVIL_LAND', 0.55, 0.45], ['NOTE_BLOCK_BASS', 0.6, 0.28]],
    attach: [['ITEM_PICKUP', 1.4, 0.22]],
    detach: [['UI_BUTTON_CLICK', 0.8, 0.20]],
    newmail: [['NOTE_BLOCK_PLING', 1.35, 0.34], ['UI_TOAST_IN', 1.1, 0.24]]
  }

  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) playSfx(set[i][0], set[i][1], set[i][2])
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 아이템 그리기
  // ══════════════════════════════════════════════════════════════
  var stackCache = {}
  // renderItem 이 한 번 터진 아이템은 다시 그리지 않는다 (매 프레임 재시도 → 크래시 반복 방지)
  var badItemKeys = {}

  // 인첸트 직접 세팅용 레지스트리 (없으면 글린트·툴팁 폴백)
  function regAccess() {
    try { return (mc && mc.level) ? mc.level.registryAccess() : null } catch (e) { return null }
  }

  function stackFor(rec) {
    if (!rec || !rec.id) return null
    var count = Math.max(1, Math.min(999, Math.floor(Number(rec.count) || 1)))
    var key = String(rec.id) + '\u0001' + String(rec.comps || '') + '\u0001' + count
    if (stackCache[key] !== undefined) return stackCache[key]
    var st = null
    try {
      // ⚠ makeStack(서버 지급용) 금지 — 인첸트 컴포넌트를 클라이언트에서
      //   Item.of 로 파싱하면 잡히지 않는 예외로 렌더가 죽는다(2026-12-16).
      //   표시용은 위험 컴포넌트를 파서에 넣지 않는 makeDisplayStack 만 쓴다.
      st = Mail.makeDisplayStack(String(rec.id), count, String(rec.comps || ''), regAccess())
      if (st) {
        try { if (st.isEmpty()) st = null } catch (e2) { st = null }
      }
      if (st) {
        try { st.setCount(count) } catch (e3) {}
      }
    } catch (e) {
      st = null
    }
    if (Object.keys(stackCache).length > 500) stackCache = {}
    stackCache[key] = st
    return st
  }

  function drawItemAt(g, rec, cx, cy, scale) {
    if (!g || !rec || !rec.id || !isFinite(cx) || !isFinite(cy)) return false
    var badKey = String(rec.id) + '\u0001' + String(rec.comps || '')
    if (badItemKeys[badKey]) return false
    var st = null
    try { st = stackFor(rec) } catch (e0) { st = null }
    if (!st) return false
    var s = Number(scale) || 1
    if (!isFinite(s) || s <= 0) s = 1
    if (s > 4) s = 4
    var half = 8 * s
    var pushed = false
    var drawn = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(Math.round(cx - half), Math.round(cy - half), 0)
      g.pose().scale(s, s, 1)
      // 윗 레이어(깊이 검사 끔) 안에서 그리는 아이콘은 3D 아이템 렌더가 깊이를 쓸 수 있게
      // 잠깐 깊이 검사를 켰다가 끝나면 다시 끈다. 깊이 상태는 flush 되는 순간 적용되므로
      // 켜기 전과 끄기 전에 각각 flush 해서 이 아이콘만 깊이 검사 켠 상태로 그려지게 한다.
      var depthWasOff = topLayerDepth > 0
      if (depthWasOff && RenderSysCls) {
        flushGfx(g)
        try { RenderSysCls.enableDepthTest() } catch (eOn) {}
      }
      try {
        g.renderItem(st, 0, 0)
        if (depthWasOff && RenderSysCls) flushGfx(g)
      } finally {
        if (depthWasOff && RenderSysCls) { try { RenderSysCls.disableDepthTest() } catch (eOff) {} }
      }
      drawn = true
    } catch (e) {
      // 이 아이템만 건너뛰고 나머지는 계속 그린다
      badItemKeys[badKey] = 1
      try { console.error('[우편함] 아이템 그리기 실패, 건너뜀: ' + rec.id + ' / ' + e) } catch (eLog) {}
      return false
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
    if (drawn) drawIconDurability(g, rec, st, cx, cy, s)
    return drawn
  }

  // ══════════════════════════════════════════════════════════════
  // 호버 툴팁 — 인벤토리처럼 실제 아이템 설명 + 내구도
  // ══════════════════════════════════════════════════════════════
  var tipCtxCls = null
  var tipFlagCls = null
  var tipApiBroken = false
  var tipCache = {}

  function cleanTipText(c) {
    var s = ''
    try { s = String(c.getString()) } catch (e) { s = String(c) }
    var out = ''
    for (var i = 0; i < s.length; i++) {
      if (s.charCodeAt(i) === 167) { i++; continue }
      out += s.charAt(i)
    }
    return out
  }

  function realTipLines(st) {
    if (tipApiBroken || !st) return null
    var out = null
    try {
      if (!mc || !mc.level) return null
      if (!tipCtxCls) {
        tipCtxCls = Java.loadClass('net.minecraft.world.item.Item$TooltipContext')
        tipFlagCls = Java.loadClass('net.minecraft.world.item.TooltipFlag$Default')
      }
      var list = st.getTooltipLines(tipCtxCls.of(mc.level), mc.player, tipFlagCls.NORMAL)
      if (!list) return null
      out = []
      for (var i = 0; i < list.size() && i < 28; i++) out.push(cleanTipText(list.get(i)))
    } catch (e) {
      // 이 환경에서 툴팁 API 를 쓸 수 없으면 다시 시도하지 않고 요약으로 대체한다
      tipApiBroken = true
      return null
    }
    return (out && out.length > 0) ? out : null
  }

  function compIntOf(comps, key) {
    var s = String(comps || '')
    var re = new RegExp('(^|[,\\[])(minecraft:)?' + key + '=(-?\\d+)')
    var m = s.match(re)
    return m ? parseInt(m[3], 10) : null
  }

  // 내구도 {remain, max, ratio, damaged} — 내구도 없는 아이템은 null
  function durabilityOf(rec, st) {
    var max = 0
    var dmg = 0
    var ok = false
    if (st) {
      try {
        max = Number(st.getMaxDamage())
        dmg = Number(st.getDamageValue())
        ok = isFinite(max) && isFinite(dmg)
      } catch (e) { ok = false }
    }
    if (!ok || !(max > 0)) {
      var cmax = compIntOf(rec ? rec.comps : '', 'max_damage')
      var cdmg = compIntOf(rec ? rec.comps : '', 'damage')
      if (cmax !== null && cmax > 0) max = cmax
      if (cdmg !== null) dmg = cdmg
      if (!(max > 0)) return null
    }
    if (!(dmg > 0)) dmg = 0
    if (dmg > max) dmg = max
    return { remain: max - dmg, max: max, ratio: (max - dmg) / max, damaged: dmg > 0 }
  }

  function durColorOf(ratio) {
    if (ratio > 0.5) return C.green
    if (ratio > 0.25) return (0xFF825100 | 0)
    return C.red
  }

  function isUnbreakable(rec) {
    return /(^|[,[])(minecraft:)?unbreakable=/.test(String(rec ? rec.comps || '' : ''))
  }

  // 아이콘 아래 바닐라식 내구도 바 (닳았을 때만)
  function drawIconDurability(g, rec, st, cx, cy, scale) {
    var d = durabilityOf(rec, st)
    if (!d || !d.damaged) return
    var w = Math.max(8, Math.round(13 * scale))
    var x = Math.round(cx - w / 2)
    var y = Math.round(cy + 6 * scale)
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, 300)
      fillRect(g, x, y, w, 2, (0xFF000000 | 0))
      fillRect(g, x, y, Math.max(1, Math.round(w * d.ratio)), 1, durColorOf(d.ratio))
    } catch (e) {} finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
  }

  function enhBonusText(itemId, enh) {
    if (!(enh > 0)) return ''
    var fs = null
    try { fs = global.ForgeShared } catch (e) { fs = null }
    if (!fs || typeof fs.bonusOfItem !== 'function') return ''
    var b = null
    try { b = fs.bonusOfItem(String(itemId || ''), enh, []) } catch (e2) { return '' }
    if (!b) return ''
    var parts = []
    if (b.atk > 0) parts.push('공격력 +' + (Math.round(b.atk * 100) / 100))
    if (b.armor > 0) parts.push('방어력 +' + (Math.round(b.armor * 100) / 100))
    if (b.minePct > 0) parts.push('채굴 +' + Math.round(b.minePct) + '%')
    return parts.join(' · ')
  }

  // 실제 툴팁 줄을 양피지 색으로 옮긴다 (첫 줄=이름은 호출 쪽에서 이미 넣음)
  function appendRealTipLines(lines, real, ench, name) {
    var i
    for (i = 0; i < ench.length; i++) {
      if (!real || real.indexOf(ench[i]) < 0) lines.push({ text: ench[i], color: C.blue })
    }
    if (!real) return
    var lastSpacer = true
    for (i = 1; i < real.length && lines.length < 24; i++) {
      var t = String(real[i] || '')
      if (!t.replace(/\s/g, '')) {
        if (!lastSpacer) { lines.push({ text: '', color: C.inkFaint, spacer: true }); lastSpacer = true }
        continue
      }
      if (t === name) continue
      // 고급 툴팁의 내구도 줄은 아래 바+수치로 대신 보여 준다
      if (/^내구도\s*[:：]?\s*\d+\s*\/\s*\d+/.test(t)) continue
      var col = C.inkSoft
      if (ench.indexOf(t) >= 0) col = C.blue
      else if (/^\s*\+/.test(t)) col = C.blue
      else if (/^\s*-\d/.test(t)) col = C.red
      lines.push({ text: t, color: col })
      lastSpacer = false
    }
    while (lines.length > 0 && lines[lines.length - 1].spacer) lines.pop()
  }

  function appendDurabilityLine(lines, rec, st) {
    if (isUnbreakable(rec)) {
      for (var i = 0; i < lines.length; i++) {
        if (String(lines[i].text).indexOf('파괴 불가') >= 0) return
      }
      lines.push({ text: '파괴 불가', color: C.inkSoft })
      return
    }
    var d = durabilityOf(rec, st)
    if (!d) return
    lines.push({
      text: '내구도 ' + d.remain + ' / ' + d.max,
      color: durColorOf(d.ratio),
      bar: d.ratio
    })
  }

  // 아이템 이름 한글화 — 서버 이름이 영어면 클라이언트 언어 이름으로 다시 조회
  var displayNameCache = {}
  function displayName(it) {
    if (!it) return ''
    var raw = String(it.name || '')
    if (/[가-힣]/.test(raw)) return raw
    var key = String(it.id || '') + '\u0001' + String(it.comps || '')
    if (displayNameCache[key] !== undefined) return displayNameCache[key]
    var n = ''
    try {
      var st = stackFor(it)
      if (st && !st.isEmpty()) n = String(st.getHoverName().getString())
    } catch (e) { n = '' }
    if (!n) n = raw || String(it.id || '')
    if (Object.keys(displayNameCache).length > 500) displayNameCache = {}
    displayNameCache[key] = n
    return n
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 상태
  // ══════════════════════════════════════════════════════════════
  function newState() {
    return {
      tab: TAB.INBOX,
      meName: '',
      mailCount: 0,
      unread: 0,
      pending: 0,
      balance: -1,
      mails: [],
      people: [],
      inv: [],
      msg: '',
      msgAt: 0,
      msgErr: false,
      now: 0,
      skew: 0,
      selId: '',
      filter: 'all',             // 받은함 필터 탭 — all / unclaimed / attach / system
      listScroll: 0,
      peopleScroll: 0,
      invScroll: 0,
      attach: [],
      attachCounts: {},       // 칸 -> 첨부 개수 (없으면 칸 전체)
      countPick: null,        // 개수 고르기 창 {slot, max, cur, wasChosen, name}
      toText: '',
      titleText: '',
      bodyText: '',
      moneyText: '0',
      sentOk: false,
      // (OP) 관리 발송 탭
      isOp: false,
      adminCount: 0,
      adminOnline: 0,
      adminList: [],
      adminSel: [],             // 관리 발송에서 고른 대상 ref (UUID 아님)
      adminSelInit: false,      // 한 번이라도 손댔는지 (처음 열면 전원 선택)
      adminScroll: 0,
      adminAttach: [],
      adminAttachCounts: {},
      adminFromText: '서버',
      adminTitleText: '',
      adminBodyText: '',
      adminMoneyText: '0',
      adminOk: false,
      boxAdminFrom: null,
      boxAdminTitle: null,
      boxAdminBody: null,
      boxAdminMoney: null,
      toRef: '',                // 명단에서 고른 수신자 ref (이름이 같아도 정확한 사람)
      toRefName: '',
      sendReqId: '',            // 발송 멱등 키 (더블 클릭 중복 방지)
      adminIdem: '',            // 관리 발송 멱등 키
      adminConfirm: '',         // 관리 발송 확인 토큰 (서버가 발급)
      // (OP) 단체 발송 · 템플릿 탭
      bulkTpls: [],             // [{id,name,title,body,money,preset}]
      bulkTplSel: '',           // 고른 템플릿 id
      bulkTplScroll: 0,
      bulkMode: 'all',          // all(전체·오프라인 포함) / online(접속자) / names(직접 지정)
      bulkNames: '',            // 직접 지정 닉네임 (쉼표 구분)
      bulkFromText: '서버',
      bulkTitleText: '',
      bulkBodyText: '',
      bulkMoneyText: '0',
      bulkAll: 0,
      bulkOnline: 0,
      bulkConfirm: '',          // 발송 확인 토큰 (서버가 발급)
      bulkConfirmAt: 0,
      bulkConfirmFp: '',        // 토큰을 받은 입력 지문 (입력이 바뀌면 확인 무효)
      bulkPendingFp: '',
      bulkSummary: '',          // 서버가 돌려준 확인 요약 (N명 · 총 X원)
      bulkIdem: '',             // 단체 발송 멱등 키
      bulkOk: false,
      bulkSavedName: '',        // 저장 직후 고를 템플릿 이름
      bulkDelArm: '',           // 삭제 두 번 확인용 템플릿 id
      bulkDelArmAt: 0,
      boxBulkFrom: null,
      boxBulkTitle: null,
      boxBulkBody: null,
      boxBulkMoney: null,
      boxBulkNames: null,
      picker: false,
      pickScroll: 0,
      delArmId: '',
      delArmAt: 0,
      hoverTip: null,
      boxTo: null,
      boxTitle: null,
      boxBody: null,
      boxMoney: null,
      // 일괄 수령 결과 토스트 — 4.5초 동안 아래줄 가운데 알약으로 띄운다
      toast: '',
      toastAt: 0,
      toastKind: 'ok',           // ok / warn / err
      claimJust: false,          // 방금 claimall 응답인지 (효과음 선택용)
      claimOk: false,
      claimDone: 0,
      claimPartial: 0,
      claimRemaining: 0,
      openedAt: 0,
      freshAt: 0
    }
  }

  function decodeMails(mailText, attText) {
    var out = []
    var byId = {}
    var lines = Mail.splitLines(mailText)
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (f.length < 9) continue
      var m = {
        id: String(f[0]),
        fromName: String(f[1]),
        sentAt: Math.floor(Mail.numOf(f[2], 0)),
        read: String(f[3]) === '1',
        claimed: String(f[4]) === '1',
        title: String(f[5]),
        body: String(f[6]),
        money: Math.max(0, Math.floor(Mail.numOf(f[7], 0))),
        count: Math.max(0, Math.floor(Mail.numOf(f[8], 0))),
        flags: Math.max(0, Math.floor(Mail.numOf(f.length > 9 ? f[9] : 0, 0))),
        hadAttach: (f.length > 10 && String(f[10]) === '1'),
        items: []
      }
      out.push(m)
      byId[m.id] = m
    }
    var alines = Mail.splitLines(attText)
    for (i = 0; i < alines.length; i++) {
      var g2 = Mail.unpackRec(alines[i])
      if (g2.length < 8) continue
      var owner = byId[String(g2[0])]
      if (!owner) continue
      owner.items.push({
        id: String(g2[2]),
        count: Math.max(1, Math.floor(Mail.numOf(g2[3], 1))),
        comps: String(g2[4]),
        name: String(g2[5] || g2[2]),
        grade: String(g2[6]),
        enh: Math.floor(Mail.numOf(g2[7], 0))
      })
    }
    return out
  }

  function decodePeople(text) {
    var out = []
    var lines = Mail.splitLines(text)
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (f.length < 3) continue
      var uname = String(f[1] || '')
      // 4번째 = 프로필 닉네임 (구형 서버면 없음 → 아이디로 표시)
      var nick = (f.length > 3 && String(f[3] || '')) ? String(f[3]) : uname
      out.push({
        ref: String(f[0]),
        name: uname, username: uname, nick: nick,
        label: personLabel(nick, uname),
        online: String(f[2]) === '1'
      })
    }
    return out
  }

  // 받는 사람 표시 — 프로필 닉네임이 있으면 "닉네임 (아이디)", 없거나 같으면 아이디만
  function personLabel(nick, username) {
    var u = String(username === undefined || username === null ? '' : username).trim()
    var n = String(nick === undefined || nick === null ? '' : nick).replace(/§./g, '').trim()
    if (!n) return u
    if (!u) return n
    if (n.toLowerCase() === u.toLowerCase()) return u
    return n + ' (' + u + ')'
  }

  // 관리 발송 대상 목록 — 'ref|아이디|온라인(1/0)|프로필닉네임' 줄 (UUID 는 서버가 숨긴다)
  function decodeTargets(text) {
    var out = []
    var lines = Mail.splitLines(text)
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (f.length < 2) continue
      var uname2 = String(f[1] || '')
      var nick2 = (f.length > 3 && String(f[3] || '')) ? String(f[3]) : uname2
      out.push({
        ref: String(f[0]),
        name: uname2, username: uname2, nick: nick2,
        label: personLabel(nick2, uname2),
        online: String(f.length > 2 ? f[2] : '0') === '1'
      })
    }
    return out
  }

  // 단체 발송 템플릿 목록 — 'id|이름|제목|본문|금액|기본(1/0)' 줄
  function decodeBulkTemplates(text) {
    var out = []
    var lines = Mail.splitLines(text)
    var i
    for (i = 0; i < lines.length; i++) {
      var f = Mail.unpackRec(lines[i])
      if (f.length < 6) continue
      out.push({
        id: String(f[0]),
        name: String(f[1]),
        title: String(f[2]),
        body: String(f[3]),
        money: Math.max(0, Math.floor(Mail.numOf(f[4], 0))),
        preset: String(f[5]) === '1'
      })
    }
    return out
  }

  function decodeInv(text) {
    var out = []
    var lines = Mail.splitLines(text)
    var i
    for (i = 0; i < lines.length && out.length < 200; i++) {
      var f = Mail.unpackRec(lines[i])
      if (f.length < 7) continue
      var slot = Math.floor(Mail.numOf(f[0], -1))
      var id = String(f[1] || '')
      // 깨진 레코드는 버린다 — 잘못된 슬롯/ID 가 고르기 창 렌더를 죽이지 않게
      if (!(slot >= 0 && slot <= 200)) continue
      if (!id || id.indexOf(':') < 0) continue
      out.push({
        slot: slot,
        id: id,
        count: Math.max(1, Math.min(999, Math.floor(Mail.numOf(f[2], 1)))),
        comps: String(f[3] || ''),
        name: String(f[4] || f[1]),
        grade: String(f[5] || ''),
        enh: Math.floor(Mail.numOf(f[6], 0))
      })
    }
    return out
  }

  function dataStr(d, key) {
    var s = ''
    try { s = String(d.getString(key) || '') } catch (e) { s = '' }
    return s
  }

  // 조각 전송된 긴 텍스트 합치기 (구형 서버의 단일 필드도 폴백으로 읽는다)
  function joinedText(d, key) {
    var n = Math.floor(dataNum(d, key + 'Parts', 0))
    if (!(n > 0)) return dataStr(d, key)
    if (n > 512) n = 512
    var parts = []
    for (var i = 0; i < n; i++) parts.push(dataStr(d, key + i))
    return parts.join('')
  }

  function dataNum(d, key, defVal) {
    var n = defVal
    try { n = Number(d.getDouble(key)) } catch (e) { n = defVal }
    if (!isFinite(n)) n = defVal
    return n
  }

  function applyState(st, d) {
    st.meName = Mail.unesc(dataStr(d, 'meName'))
    st.mailCount = Math.floor(dataNum(d, 'mailCount', 0))
    st.unread = Math.floor(dataNum(d, 'unread', 0))
    st.pending = Math.floor(dataNum(d, 'pending', 0))
    st.balance = Math.floor(dataNum(d, 'balance', -1))
    if (dataNum(d, 'lite', 0) > 0) {
      // 바뀐 게 없어 서버가 본문을 생략한 상태 — 기존 목록을 그대로 둔다
    } else {
      st.mails = decodeMails(joinedText(d, 'mails'), joinedText(d, 'atts'))
    }
    // 서버가 지금 탭에 필요 없는 섹션은 빼고 보낸다 — 그때는 기존 목록을 유지한다
    if (dataNum(d, 'secPeople', 1) > 0) st.people = decodePeople(joinedText(d, 'people'))
    if (dataNum(d, 'secInv', 1) > 0) st.inv = decodeInv(joinedText(d, 'inv'))
    var msg = Mail.unesc(dataStr(d, 'msg'))
    if (msg) {
      st.msg = msg
      st.msgAt = nowMs()
      st.msgErr = (msg.indexOf('부족') >= 0 || msg.indexOf('없') >= 0 || msg.indexOf('못') >= 0 || msg.indexOf('실패') >= 0)
    }
    // 일괄 수령 응답 — 결과 요약을 아래줄 토스트 알약으로 띄운다
    var claimRes = Math.floor(dataNum(d, 'claimResult', 0))
    st.claimJust = claimRes > 0
    if (claimRes > 0) {
      st.claimOk = dataNum(d, 'claimOk', 0) > 0
      st.claimDone = Math.floor(dataNum(d, 'claimDone', 0))
      st.claimPartial = Math.floor(dataNum(d, 'claimPartial', 0))
      st.claimRemaining = Math.floor(dataNum(d, 'claimRemaining', 0))
      if (msg) {
        st.toast = msg
        st.toastAt = nowMs()
        st.toastKind = st.claimOk ? 'ok' : ((st.claimRemaining > 0 || st.claimPartial > 0) ? 'warn' : 'err')
      }
    }
    var nowSrv = Math.floor(dataNum(d, 'now', 0))
    if (nowSrv > 0) st.now = nowSrv
    var sentOk = false
    try { sentOk = !!d.getBoolean('sentOk') } catch (e) { sentOk = dataNum(d, 'sentOk', 0) > 0 }
    st.sentOk = sentOk
    st.isOp = dataNum(d, 'isOp', 0) > 0
    if (dataNum(d, 'secAdmin', 1) > 0) {
      st.adminCount = Math.floor(dataNum(d, 'adminCount', 0))
      st.adminOnline = Math.floor(dataNum(d, 'adminOnline', 0))
    }
    if (dataNum(d, 'secAdmin', 1) > 0) st.adminList = decodeTargets(joinedText(d, 'adminList'))
    st.adminOk = dataNum(d, 'adminOk', 0) > 0
    // 확인 토큰은 새로 발급됐을 때만 바꾼다 (주기 새로고침이 지우지 않게)
    var confirmTok = Mail.unesc(dataStr(d, 'adminConfirm'))
    if (confirmTok) st.adminConfirm = confirmTok
    // (OP) 단체 발송 · 템플릿 — 서버가 이 탭에 필요할 때만 보낸다(옛 서버는 필드 없음)
    if (dataNum(d, 'secBulk', 0) > 0) {
      st.bulkAll = Math.floor(dataNum(d, 'bulkAll', 0))
      st.bulkOnline = Math.floor(dataNum(d, 'bulkOnline', 0))
      st.bulkTpls = decodeBulkTemplates(joinedText(d, 'bulkTpls'))
    }
    st.bulkOk = dataNum(d, 'bulkOk', 0) > 0
    var bulkTok = Mail.unesc(dataStr(d, 'bulkConfirm'))
    if (bulkTok) {
      st.bulkConfirm = bulkTok
      st.bulkConfirmAt = nowMs()
      st.bulkConfirmFp = st.bulkPendingFp || ''
      st.bulkSummary = Mail.unesc(dataStr(d, 'bulkSummary'))
    }
    // 고른 템플릿이 목록에서 사라졌으면 선택을 푼다
    if (st.bulkTplSel) {
      var tplStill = false
      for (var bti = 0; bti < st.bulkTpls.length; bti++) {
        if (st.bulkTpls[bti].id === st.bulkTplSel) { tplStill = true; break }
      }
      if (!tplStill) st.bulkTplSel = ''
    }
    // 저장 직후 그 템플릿을 선택해 둔다
    if (st.bulkSavedName) {
      var wantNm = String(st.bulkSavedName).toLowerCase()
      for (var bsj = 0; bsj < st.bulkTpls.length; bsj++) {
        if (String(st.bulkTpls[bsj].name).toLowerCase() === wantNm) {
          st.bulkTplSel = st.bulkTpls[bsj].id
          break
        }
      }
      st.bulkSavedName = ''
    }
    if (!st.isOp) {
      st.bulkTpls = []
      st.bulkTplSel = ''
      st.bulkConfirm = ''
      st.bulkSummary = ''
      st.bulkConfirmFp = ''
      st.bulkMode = 'all'
    }
    // 고른 대상 유지 — 처음 연 화면은 전원 선택, 그 뒤에는 사라진 사람만 빼고 그대로
    var keepSel = []
    var haveUuid = {}
    var si
    for (si = 0; si < st.adminList.length; si++) haveUuid[String(st.adminList[si].ref)] = 1
    if (!st.adminSelInit && st.adminList.length > 0) {
      // 처음 받은 명단은 전원 선택으로 시작한다 (예전 '전체 발송'과 같은 기본값)
      for (si = 0; si < st.adminList.length; si++) keepSel.push(String(st.adminList[si].ref))
      st.adminSel = keepSel
      st.adminSelInit = true
    } else {
      var picked = st.adminSel || []
      var seenUuid = {}
      for (si = 0; si < picked.length; si++) {
        var pu = String(picked[si])
        if (!pu || !haveUuid[pu] || seenUuid[pu]) continue
        seenUuid[pu] = 1
        keepSel.push(pu)
      }
      st.adminSel = keepSel
    }
    if (!st.isOp) st.adminSel = []
    // 고른 편지 유지
    var found = null
    var i
    for (i = 0; i < st.mails.length; i++) {
      if (st.mails[i].id === st.selId) { found = st.mails[i]; break }
    }
    if (!found && st.mails.length > 0) found = st.mails[0]
    st.selId = found ? found.id : ''
    // 첨부로 고른 칸이 사라졌으면 정리 (쓰기 · 관리 발송 둘 다) + 담은 개수를 지금 가방 수에 맞춘다
    st.attach = keepSlotsInInv(st.attach, st.inv)
    st.adminAttach = keepSlotsInInv(st.adminAttach, st.inv)
    clampAttachCounts(st, st.attach, st.attachCounts)
    clampAttachCounts(st, st.adminAttach, st.adminAttachCounts)
    if (!st.isOp) st.adminAttach = []
    // 고른 편지가 지금 필터에 안 보이면 첫 보이는 편지로 맞춘다
    ensureSelVisible(st)
  }

  function keepSlotsInInv(list, inv) {
    var keep = []
    var i
    var k
    if (!list) return keep
    for (i = 0; i < list.length; i++) {
      var slot = list[i]
      var okSlot = false
      for (k = 0; k < inv.length; k++) {
        if (inv[k].slot === slot) { okSlot = true; break }
      }
      if (okSlot) keep.push(slot)
    }
    return keep
  }

  // 담아 둔 개수(attachCounts[slot])가 지금 가방 칸 수보다 크면 줄인다 · 고른 칸이 아니면 지운다
  function clampAttachCounts(st, list, counts) {
    var i
    var k
    if (!counts) return
    for (var key in counts) {
      var sl = Math.floor(Number(key))
      var inList = false
      for (i = 0; i < list.length; i++) if (list[i] === sl) inList = true
      if (!inList) { delete counts[key]; continue }
      var have = 0
      for (k = 0; k < st.inv.length; k++) {
        if (st.inv[k].slot === sl) { have = Math.floor(Number(st.inv[k].count) || 1); break }
      }
      var cur = Math.floor(Number(counts[key]) || 0)
      if (have <= 0) { delete counts[key]; continue }
      if (cur > have) counts[key] = have
      if (cur < 1) counts[key] = 1
    }
  }

  function selMail(st) {
    var i
    for (i = 0; i < st.mails.length; i++) {
      if (st.mails[i].id === st.selId) return st.mails[i]
    }
    return null
  }

  // ══════════════════════════════════════════════════════════════
  // 5-b. 받은함 필터 탭 + 일괄 수령 도우미
  //   우편 데이터 필드로만 분류한다:
  //     전체 · 안 받음(첨부 미수령) · 첨부 있음(첨부 포함) · 시스템(시스템/관리)
  //   서버가 보낸 flags(10번째 필드, 예전 서버엔 없음 → 0)의 하위 비트가 시스템·관리 표시.
  // ══════════════════════════════════════════════════════════════
  var FILTERS = [
    { id: 'all', label: '전체' },
    { id: 'unclaimed', label: '안 받음' },
    { id: 'attach', label: '첨부 있음' },
    { id: 'system', label: '시스템' }
  ]
  var FLAG_MASK_SYSTEM = 3      // FLAG_SYSTEM(1) | FLAG_ADMIN(2)

  function hasAttachOf(m) {
    if (!m) return false
    if (m.items && m.items.length > 0) return true
    if (Math.floor(Number(m.money) || 0) > 0) return true
    // 수령 후 첨부는 비워지지만 서버가 '원래 첨부가 있던 우편' 표시(11번째 필드)를 보낸다
    return !!m.hadAttach
  }

  function isSystemMail(m) {
    var fl = (m && m.flags) ? Math.floor(Number(m.flags) || 0) : 0
    return (fl & FLAG_MASK_SYSTEM) !== 0
  }

  function matchesFilter(m, fid) {
    if (!m) return false
    if (fid === 'unclaimed') return !m.claimed && hasAttachOf(m)
    if (fid === 'attach') return hasAttachOf(m)
    if (fid === 'system') return isSystemMail(m)
    return true
  }

  function filteredMails(st) {
    var src = (st && st.mails) ? st.mails : []
    var fid = (st && st.filter) ? st.filter : 'all'
    if (fid === 'all') return src
    var out = []
    for (var i = 0; i < src.length; i++) {
      if (matchesFilter(src[i], fid)) out.push(src[i])
    }
    return out
  }

  function filterCount(st, fid) {
    var src = (st && st.mails) ? st.mails : []
    var n = 0
    for (var i = 0; i < src.length; i++) if (matchesFilter(src[i], fid)) n++
    return n
  }

  // 일괄 수령 대상 — 첨부가 있고 아직 안 받은 우편 수
  function claimableCount(st) {
    var src = (st && st.mails) ? st.mails : []
    var n = 0
    for (var i = 0; i < src.length; i++) {
      if (!src[i].claimed && hasAttachOf(src[i])) n++
    }
    return n
  }

  // 지금 필터에서 고른 편지가 보이지 않으면 첫 번째 보이는 편지로 맞춘다
  function ensureSelVisible(st) {
    var vis = filteredMails(st)
    var found = false
    var i
    for (i = 0; i < vis.length; i++) if (vis[i].id === st.selId) { found = true; break }
    if (!found) st.selId = vis.length > 0 ? vis[0].id : ''
    var maxScroll = Math.max(0, vis.length - 1)
    if (st.listScroll > maxScroll) st.listScroll = maxScroll
    if (st.listScroll < 0) st.listScroll = 0
  }

  // 필터 칩 자리 — 글자 폭에 맞춰 가로로 나열 (목록 폭을 넘으면 비율로 줄임)
  function filterRects(font, L) {
    var rects = []
    var gap = 3
    var avail = L.list.w - 12
    var widths = []
    var tot = 0
    var i
    for (i = 0; i < FILTERS.length; i++) {
      var w0 = Math.round(strW(font, FILTERS[i].label)) + 9
      if (w0 < 24) w0 = 24
      widths.push(w0)
      tot += w0
    }
    var total = tot + gap * (FILTERS.length - 1)
    if (total > avail && total > 0) {
      var ratio = avail / total
      for (i = 0; i < FILTERS.length; i++) {
        widths[i] = Math.max(18, Math.floor(widths[i] * ratio))
      }
    }
    var x = L.list.x + 6
    for (i = 0; i < FILTERS.length; i++) {
      rects.push({ id: FILTERS[i].id, label: FILTERS[i].label, x: x, y: L.filterY, w: widths[i], h: L.filterH })
      x += widths[i] + gap
    }
    return rects
  }

  function attachRecordsFor(st, slots) {
    var out = []
    var i
    var k
    if (!slots) return out
    for (i = 0; i < slots.length; i++) {
      for (k = 0; k < st.inv.length; k++) {
        if (st.inv[k].slot === slots[i]) {
          out.push(st.inv[k])
          break
        }
      }
    }
    return out
  }

  function attachRecords(st) {
    return attachRecordsFor(st, st.attach)
  }

  // 지금 탭의 첨부 고른 칸 목록 (쓰기 탭 · 관리 발송 탭)
  function attachList(st) {
    if (st.tab === TAB.ADMIN) {
      if (!st.adminAttach) st.adminAttach = []
      return st.adminAttach
    }
    if (!st.attach) st.attach = []
    return st.attach
  }

  function attachCounts(st) {
    if (st.tab === TAB.ADMIN) {
      if (!st.adminAttachCounts) st.adminAttachCounts = {}
      return st.adminAttachCounts
    }
    if (!st.attachCounts) st.attachCounts = {}
    return st.attachCounts
  }

  // 담아 둔 칸의 개수 — 없으면 0
  function chosenCountOf(counts, slot) {
    if (!counts) return 0
    var n = Math.floor(Number(counts[slot]) || 0)
    return n > 0 ? n : 0
  }

  function pickCount(st) {
    return (st.adminSel || []).length
  }

  function isPicked(st, ref) {
    var u = String(ref === undefined || ref === null ? '' : ref)
    if (!u) return false
    var list = st.adminSel || []
    for (var i = 0; i < list.length; i++) {
      if (String(list[i]) === u) return true
    }
    return false
  }

  function togglePick(st, ref) {
    var u = String(ref === undefined || ref === null ? '' : ref)
    if (!u) return
    if (!st.adminSel) st.adminSel = []
    st.adminSelInit = true
    for (var i = 0; i < st.adminSel.length; i++) {
      if (String(st.adminSel[i]) === u) {
        st.adminSel.splice(i, 1)
        playSfxSet('detach')
        return
      }
    }
    st.adminSel.push(u)
    playSfxSet('attach')
  }

  function pickAllTargets(st) {
    var out = []
    var list = st.adminList || []
    for (var i = 0; i < list.length; i++) out.push(String(list[i].ref))
    st.adminSel = out
    st.adminSelInit = true
  }

  function pickNoTargets(st) {
    st.adminSel = []
    st.adminSelInit = true
  }

  // 받는 대상 요약 — 전원이면 '서버 전체 11명 선택', 아니면 '선택 3명 / 전체 11명'
  function pickSummary(st) {
    var total = (st.adminList || []).length
    var n = pickCount(st)
    if (total > 0 && n >= total) return '서버 전체 ' + total + '명 선택'
    return '선택 ' + n + '명 / 전체 ' + total + '명'
  }

  // 발송 단추 글자 — 0명 '선택 0명' / 전원 '전체 발송' / 일부 '선택 발송 (N명)'
  function pickLabel(st) {
    var total = (st.adminList || []).length
    var n = pickCount(st)
    if (n <= 0) return '선택 0명'
    if (total > 0 && n >= total) return '전체 발송'
    return '선택 발송 (' + n + '명)'
  }

  // ══════════════════════════════════════════════════════════════
  // 5-c. (OP) 단체 발송 · 템플릿 도우미
  // ══════════════════════════════════════════════════════════════
  var BULK_MODES = [
    { id: 'all', label: '① 전체 유저 (오프라인 포함)' },
    { id: 'online', label: '② 현재 접속자 전원' },
    { id: 'names', label: '③ 직접 지정 (닉네임 쉼표)' }
  ]

  // '닉, 닉 , 닉' — 쉼표(전각 포함)·줄바꿈으로 나눔 · 중복 제거 (서버 bulkSplitNames 와 같은 규칙)
  function splitBulkNames(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    s = s.replace(/，/g, ',').replace(/\r/g, '\n')
    var parts = s.split(/[,\n]/)
    var out = []
    var seen = {}
    for (var i = 0; i < parts.length; i++) {
      var w = Mail.trimStr(Mail.oneLine(parts[i]))
      if (w.charAt(0) === '@') w = w.substring(1)
      if (!w) continue
      var key = w.toLowerCase()
      if (seen[key]) continue
      seen[key] = 1
      out.push(w)
    }
    return out
  }

  // 발송 대상 방식별 인원 (전체 = 서버가 센 오프라인 포함 명부 수)
  function bulkTargetCount(st, mode, namesRaw) {
    var m = mode || (st && st.bulkMode) || 'all'
    if (m === 'online') return Math.max(0, Math.floor(Number(st && st.bulkOnline) || 0))
    if (m === 'names') {
      var raw = namesRaw
      if (raw === undefined || raw === null) raw = (st && st.bulkNames) || ''
      return splitBulkNames(raw).length
    }
    return Math.max(0, Math.floor(Number(st && st.bulkAll) || 0))
  }

  function bulkFindTpl(st, id) {
    var list = (st && st.bulkTpls) ? st.bulkTpls : []
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]
    return null
  }

  // 현재 입력칸/상태의 단체 발송 값 + 확인 토큰용 입력 지문
  function bulkLiveValues(st) {
    var from = st.boxBulkFrom ? String(st.boxBulkFrom.getValue() || '') : String(st.bulkFromText || '')
    var title = st.boxBulkTitle ? String(st.boxBulkTitle.getValue() || '') : String(st.bulkTitleText || '')
    var body = st.boxBulkBody ? String(st.boxBulkBody.getValue() || '') : String(st.bulkBodyText || '')
    var moneyRaw = st.boxBulkMoney ? String(st.boxBulkMoney.getValue() || '') : String(st.bulkMoneyText || '0')
    var names = st.boxBulkNames ? String(st.boxBulkNames.getValue() || '') : String(st.bulkNames || '')
    var mode = st.bulkMode || 'all'
    var money = Mail.parseMoney(moneyRaw)
    var cnt = bulkTargetCount(st, mode, names)
    var total = (money > 0 && cnt > 0) ? money * cnt : 0
    var fp = mode + '|' + names + '|' + Mail.trimStr(Mail.oneLine(from)) + '|' +
      Mail.trimStr(Mail.oneLine(title)) + '|' + body + '|' + moneyRaw
    return { from: from, title: title, body: body, moneyRaw: moneyRaw, names: names,
      mode: mode, money: money, count: cnt, total: total, fp: fp }
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 배치 — 설계 좌표 (GUI 논리 픽셀 1:1 · 인벤토리 9탭 일체형)
  //    블록 568 x 302 = [왼쪽 9탭 독 48] + [우편함 창 520 x 302]
  //    화면이 작으면 통째로 k 배율로 줄인다 (pose translate + scale)
  // ══════════════════════════════════════════════════════════════
  var DW = 568
  var DH = 302
  var WINX = 48
  var WINY = 0
  var WINW = 520
  var WINH = 302
  var AX0 = 62               // 내용 왼쪽 (WINX + 14)
  var AX1 = 554              // 내용 오른쪽 (WINX + WINW - 14)
  var AW = 492               // 내용 폭
  var BODY_Y = 66
  var BODY_H = 198           // 66 .. 264
  var FOOT_Y = 270
  var FOOT_H = 18

  // 왼쪽 9탭 독 — Life_Client_v18 · Party_Client_v2 의 TABS 와 같은 순서·아이콘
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
  var TAB_W = 48
  var TAB_H = 28
  var TAB_GAP = 2
  var TAB_STEP = TAB_H + TAB_GAP
  var TAB_ROWS = SIDE_BASE_TABS.length
  var TAB_STRIP_H = (TAB_ROWS - 1) * TAB_STEP + TAB_H   // 208 (참고값)
  // 2026-12-20 형락님: 위 6탭은 창 맨 위에서 시작 · '메뉴' 탭 1개만 창 맨 아래 고정
  var DOCK_TOP = 14
  var DOCK_BOTTOM = 14
  var DOCK_Y = DOCK_TOP                                 // 14 — 첫 탭(캐릭터) 위 여백
  var DOCK_MENU_Y = DH - DOCK_BOTTOM - TAB_H            // 302 → 260

  var HEAD = {
    iconX: 62, iconY: 10, iconSize: 16,
    titleX: 82, titleY: 8, titleScale: 1.8,
    subGap: 6, subY: 17,
    pillY: 12, pillH: 16,
    pillRight: 524,
    closeX: 534, closeY: 8, closeSize: 20,
    divY: 36
  }
  var TROW = { y: 42, h: 19 }

  var LAY_CACHE = null

  function buildLayout(sw, sh, k, ox, oy) {
    var listW = 176
    var listTop = 98           // 목록 머리(71) + 선(81) + 필터 칩(83~96) 아래
    var rowH = 24
    var rowGap = 2
    var listBottom = BODY_Y + BODY_H
    var rows = Math.max(CFG.ROWS_MIN, Math.floor((listBottom - 8 - listTop) / (rowH + rowGap)))
    if (rows > 6) rows = 6
    var detailX = AX0 + listW + 8          // 246
    var detailW = AX1 - detailX            // 308
    var lx = detailX + 10                  // 256
    var lw = detailW - 20                  // 288
    var attachY = 188
    var moneyY = 216
    var btnY = 236
    var slotD = 22

    var colA = 150
    var colB = 194
    var colC = AW - colA - colB - 16       // 132
    var ax = AX0                           // 62
    var bx = ax + colA + 8                 // 220
    var cx = bx + colB + 8                 // 422
    var slot2 = 24
    var gridW = slot2 * 2 + 6
    var gridX = cx + Math.floor((colC - gridW) / 2)   // 461
    var gridY = 88
    var pickY = 150
    var mnyBoxY = 186

    var peopleHead = { x: ax + 8, y: 102, w: colA - 16, h: 10 }
    var peopleTop = 116
    var peopleRowH = 18
    var peopleRows = Math.max(2, Math.floor((listBottom - 8 - peopleTop) / peopleRowH))
    if (peopleRows > 7) peopleRows = 7

    var aSelW = Math.floor((colA - 16 - 4) / 2)
    var aSelY = 108
    var aSelH = 14
    var aSelAll = { x: ax + 6, y: aSelY, w: aSelW, h: aSelH }
    var aSelNone = { x: ax + 6 + aSelW + 4, y: aSelY, w: colA - 12 - aSelW - 4, h: aSelH }
    var aListTop = 126
    var aListRowH = 16
    var aListRows = Math.max(2, Math.floor((listBottom - 8 - aListTop) / aListRowH))
    if (aListRows > 8) aListRows = 8

    // 가방 고르기 창 — 인벤토리와 같은 9열×4행(36칸) 고정
    var pickCols = 9
    var pickRows = 4
    var cell = 20
    var pickPad = 12
    var pickW = pickCols * cell + pickPad * 2     // 204
    var pickH = 30 + pickRows * cell + 18         // 128
    var pickX = Math.floor((DW - pickW) / 2)      // 182
    var pickY2 = Math.floor((DH - pickH) / 2)     // 87
    var cpW = 214
    var cpH = 104
    var cpX = Math.floor((DW - cpW) / 2)          // 177
    var cpY = Math.floor((DH - cpH) / 2)          // 99

    var L = {
      sw: sw, sh: sh, k: k, ox: ox, oy: oy,
      x: WINX, y: WINY, w: WINW, h: WINH,
      cover: { x: Math.floor(-ox / k) - 4, y: Math.floor(-oy / k) - 4, w: Math.ceil(sw / k) + 8, h: Math.ceil(sh / k) + 8 },
      dock: { x: 0, y: DOCK_Y, w: TAB_W, h: TAB_STRIP_H },
      close: { x: HEAD.closeX, y: HEAD.closeY, w: HEAD.closeSize, h: HEAD.closeSize },
      tabs: [
        { id: TAB.INBOX, label: '받은 우편함', x: 62, y: TROW.y, w: 94, h: TROW.h },
        { id: TAB.WRITE, label: '우편 쓰기', x: 160, y: TROW.y, w: 82, h: TROW.h },
        { id: TAB.ADMIN, label: '관리 발송', x: 246, y: TROW.y, w: 82, h: TROW.h },
        { id: TAB_BULK, label: '단체 발송', x: 332, y: TROW.y, w: 66, h: TROW.h }
      ],
      tabChip: { x: 400, y: 43, w: 154, h: 17 },
      body: { x: AX0, y: BODY_Y, w: AW, h: BODY_H },
      // ── 받은 우편함 ──
      list: { x: AX0, y: BODY_Y, w: listW, h: BODY_H },
      listHeadY: 71, listLineY: 81, filterY: 83, filterH: 13, listTop: listTop, rowH: rowH, rows: rows,
      listScroll: { x: AX0 + listW - 6, y: listTop, w: 3, h: rows * (rowH + rowGap) - 2 },
      detail: { x: detailX, y: BODY_Y, w: detailW, h: BODY_H },
      lx: lx, lw: lw,
      dStamp: { x: detailX + detailW - 34, y: 72, w: 24, h: 30 },
      dBodyTop: 112, dBodyBottom: 174,
      attachY: attachY,
      dSlots: [
        { x: lx, y: attachY, w: slotD, h: slotD },
        { x: lx + slotD + 3, y: attachY, w: slotD, h: slotD },
        { x: lx + (slotD + 3) * 2, y: attachY, w: slotD, h: slotD },
        { x: lx + (slotD + 3) * 3, y: attachY, w: slotD, h: slotD }
      ],
      dSummaryX: lx + 98,
      dMoney: { x: lx, y: moneyY, w: 160, h: 14 },
      dClaim: { x: lx, y: btnY, w: 82, h: 18 },
      dDelete: { x: lx + 88, y: btnY, w: 52, h: 18 },
      // ── 우편 쓰기 ──
      ax: ax, bx: bx, cx: cx, colA: colA, colB: colB, colC: colC,
      wRecipPanel: { x: ax, y: BODY_Y, w: colA, h: BODY_H },
      wToBox: { x: ax + 6, y: 82, w: colA - 12, h: 14 },
      wPeopleHead: peopleHead,
      wPeopleTop: peopleTop, wPeopleRowH: peopleRowH, wPeopleRows: peopleRows,
      wPeople: { x: ax + 4, y: peopleTop, w: colA - 8, h: peopleRows * peopleRowH },
      wLetter: { x: bx, y: BODY_Y, w: colB, h: BODY_H },
      wTitleBox: { x: bx + 10, y: 82, w: colB - 20, h: 14 },
      wBodyBox: { x: bx + 10, y: 112, w: colB - 20, h: 14 },
      wPreview: { x: bx + 10, y: 145, w: colB - 20, h: 109 },
      wAttachPanel: { x: cx, y: BODY_Y, w: colC, h: BODY_H },
      wSlots: [
        { x: gridX, y: gridY, w: slot2, h: slot2 },
        { x: gridX + slot2 + 6, y: gridY, w: slot2, h: slot2 },
        { x: gridX, y: gridY + slot2 + 6, w: slot2, h: slot2 },
        { x: gridX + slot2 + 6, y: gridY + slot2 + 6, w: slot2, h: slot2 }
      ],
      wPick: { x: cx + 6, y: pickY, w: colC - 12, h: 18 },
      wMoneyLabelY: 175,
      wMoneyBox: { x: cx + 6, y: mnyBoxY, w: colC - 12, h: 14 },
      wFeeY: 202, wFeeY2: 212, wTotalY: 223,
      wSend: { x: cx + 6, y: 240, w: colC - 12, h: 18 },
      // ── 관리 발송 (OP) ──
      aFromLabelY: 71,
      aFromBox: { x: bx + 10, y: 82, w: colB - 20, h: 14 },
      aFromServer: { x: bx + 10, y: 101, w: Math.floor((colB - 20 - 4) / 2), h: 14 },
      aFromAdmin: { x: bx + 10 + Math.floor((colB - 20 - 4) / 2) + 4, y: 101, w: colB - 20 - Math.floor((colB - 20 - 4) / 2) - 4, h: 14 },
      aTitleLabelY: 119,
      aTitleBox: { x: bx + 10, y: 130, w: colB - 20, h: 14 },
      aBodyLabelY: 148,
      aBodyBox: { x: bx + 10, y: 159, w: colB - 20, h: 14 },
      aPrevLabelY: 178,
      aPreview: { x: bx + 10, y: 191, w: colB - 20, h: 63 },
      aListTop: aListTop, aListRowH: aListRowH, aListRows: aListRows,
      aSelY: aSelY, aSelAll: aSelAll, aSelNone: aSelNone,
      aList: { x: ax + 4, y: aListTop, w: colA - 8, h: aListRows * aListRowH },
      aNote1Y: 206, aNote2Y: 217,
      aSend: { x: cx + 6, y: 240, w: colC - 12, h: 18 },
      // ── 단체 발송 (OP) ──
      bTplPanel: { x: 62, y: 66, w: 142, h: 198 },
      bTplHeadY: 71, bTplSubY: 82, bTplLineY: 93,
      bTplTop: 96, bTplRowH: 16, bTplRows: 9,
      bTplList: { x: 65, y: 96, w: 136, h: 144 },
      bTplSave: { x: 66, y: 243, w: 65, h: 17 },
      bTplDel: { x: 135, y: 243, w: 65, h: 17 },
      bLetter: { x: 210, y: 66, w: 184, h: 198 },
      bFromBox: { x: 220, y: 82, w: 164, h: 14 },
      bFromServer: { x: 220, y: 100, w: 79, h: 14 },
      bFromAdmin: { x: 305, y: 100, w: 79, h: 14 },
      bTitleBox: { x: 220, y: 129, w: 164, h: 14 },
      bBodyBox: { x: 220, y: 158, w: 164, h: 14 },
      bPreview: { x: 220, y: 189, w: 164, h: 68 },
      bSide: { x: 400, y: 66, w: 154, h: 198 },
      bModeAll: { x: 406, y: 84, w: 142, h: 15 },
      bModeOnline: { x: 406, y: 101, w: 142, h: 15 },
      bModeNames: { x: 406, y: 118, w: 142, h: 15 },
      bNamesBox: { x: 406, y: 136, w: 142, h: 14 },
      bMoneyBox: { x: 406, y: 178, w: 142, h: 14 },
      bSend: { x: 404, y: 240, w: 146, h: 18 },
      // ── 아래줄 ──
      footY: FOOT_Y,
      claimAll: { x: AX0, y: FOOT_Y, w: 104, h: FOOT_H },
      balance: { x: AX1 - 114, y: FOOT_Y, w: 114, h: FOOT_H },
      msgArea: { x: AX0 + 110, y: FOOT_Y + 5, w: AW - 110 - 118, h: 14 },
      // ── 아이템 고르기 창 ──
      picker: {
        x: pickX, y: pickY2, w: pickW, h: pickH,
        close: { x: pickX + pickW - 24, y: pickY2 + 7, w: 16, h: 16 },
        cols: pickCols, rows: pickRows, cell: cell,
        gridX: pickX + pickPad, gridY: pickY2 + 30, gridW: pickCols * cell, gridH: pickRows * cell
      },
      // ── 개수 고르기 창 ──
      cp: { x: cpX, y: cpY, w: cpW, h: cpH }
    }
    return L
  }

  function layoutOf(sw, sh) {
    var k = 1
    var availW = sw - 8
    var availH = sh - 8
    if (DW > availW || DH > availH) {
      k = Math.min(availW / DW, availH / DH)
      if (k < 0.45) k = 0.45
    }
    var ox = Math.round((sw - DW * k) / 2)
    var oy = Math.round((sh - DH * k) / 2)
    return buildLayout(sw, sh, k, ox, oy)
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 작은 그림 (텍스처 없을 때도 같은 모양이 나오게)
  // ══════════════════════════════════════════════════════════════
  function drawSeal(g, x, y, s, alpha) {
    if (blitTex(g, 'seal', x, y, s, s)) return
    var cx = x + s / 2
    var cy = y + s / 2
    var r = s / 2
    fillRect(g, cx - r, cy - r * 0.7, s, s * 0.7, C.waxDk)
    fillRect(g, cx - r * 0.7, cy - r, s * 0.7, s, C.wax)
    fillRect(g, cx - r * 0.35, cy - r * 0.35, s * 0.35, s * 0.35, C.waxHi)
  }

  // 수령 완료 도장 — 첨부를 받은 우편에만 찍힌다 (미수령엔 없음)
  function drawClaimStamp(g, font, x, y, s) {
    if (!g || !(s > 0) || !isFinite(x) || !isFinite(y)) return
    if (blitTex(g, 'claimStamp', x, y, s, s)) return
    // 텍스처가 없을 때 폴백: 붉은 이중 원 + 수령 글자
    var cx = x + s / 2
    var cy = y + s / 2
    var r = s / 2
    fillRect(g, cx - r, cy - 1, s, 2, C.wax)
    fillRect(g, cx - 1, cy - r, 2, s, C.wax)
    box(g, x + 2, y + 2, s - 4, s - 4, C.wax)
    if (s >= 20) drawCenter(g, font, '수령', cx, cy - 4, C.wax, false)
  }

  function drawEnvelope(g, x, y, w, h, open) {
    if (blitTex(g, 'envelope', x, y, w, h)) return
    bevel(g, x, y, w, h, C.paperHi, C.paperDk, C.line)
    if (open) {
      fillRect(g, x + 2, y + 2, w - 4, 1, C.line)
      fillRect(g, x + Math.round(w * 0.15), y + 3, Math.round(w * 0.7), 1, C.line)
    } else {
      fillRect(g, x + 2, y + 2, w - 4, 1, C.line)
      fillRect(g, x + 2, y + h / 2, w - 4, 1, C.line)
    }
  }

  function drawCoin(g, x, y, s) {
    if (blitTex(g, 'coin', x, y, s, s)) return
    fillRect(g, x + s * 0.15, y + s * 0.15, s * 0.7, s * 0.7, C.gold)
    fillRect(g, x + s * 0.3, y + s * 0.3, s * 0.4, s * 0.4, C.paperHi)
  }

  function drawWaxDot(g, x, y, s) {
    if (blitTex(g, 'badgeNew', x, y, s, s)) return
    fillRect(g, x + 1, y + 1, s - 2, s - 2, C.wax)
    fillRect(g, x + 2, y + 2, s - 4, s - 4, C.waxHi)
  }

  function drawGiftBadge(g, x, y, s) {
    if (blitTex(g, 'badgeGift', x, y, s, s)) return
    fillRect(g, x + 1, y + s * 0.35, s - 2, s * 0.6, C.brass)
    fillRect(g, x + s * 0.42, y + 1, s * 0.16, s - 2, C.paperHi)
  }

  // 단추 — 텍스처(9조각) 우선, 없으면 코드 베벨
  function drawButton(g, font, r, label, kind, enabled, hovered) {
    var name = 'btnGold'
    if (kind === 'green') name = 'btnGreen'
    else if (kind === 'red') name = 'btnRed'
    else if (kind === 'off') name = 'btnOff'
    var drew = false
    if (!enabled) drew = blitNine(g, 'btnOff', r.x, r.y, r.w, r.h, C9.btn)
    else drew = blitNine(g, name, r.x, r.y, r.w, r.h, C9.btn)
    if (!drew) {
      var top = enabled ? (kind === 'green' ? (0xFF92B27A | 0) : (kind === 'red' ? (0xFFC0625A | 0) : (0xFFE2D8C6 | 0))) : (0xFFC6BCAA | 0)
      var bot = enabled ? (kind === 'green' ? (0xFF3D562F | 0) : (kind === 'red' ? (0xFF7E322C | 0) : (0xFFC2B6A0 | 0))) : (0xFFA89E8C | 0)
      bevel(g, r.x, r.y, r.w, r.h, top, bot, enabled ? C.edgeDark : C.gray)
    }
    if (hovered && enabled) {
      fillRect(g, r.x + 2, r.y + 1, r.w - 4, 1, (0x66FFF7E0 | 0))
      fillRect(g, r.x + 2, r.y + r.h - 2, r.w - 4, 1, (0x30000000 | 0))
    }
    var col = enabled ? (kind === 'green' ? C.offwhite : (kind === 'red' ? C.cream : C.ink)) : C.inkFaint
    drawCenter(g, font, fit(font, label, r.w - 8), r.x + r.w / 2, r.y + Math.round((r.h - 8) / 2), col, false)
  }

  // 작은 표찰 (베이지) / 선택 표찰(세이지)
  function drawChip(g, font, r, label, on, hovered) {
    if (on) {
      roundRect(g, r.x, r.y, r.w, r.h, Math.min(6, Math.round(r.h / 2)), C.sage, C.sageDk)
      fillRect(g, r.x + 3, r.y + 1, r.w - 6, 1, (0x40FFF7E0 | 0))
    } else {
      var drew = blitNine(g, 'chip', r.x, r.y, r.w, r.h, C9.chip)
      if (!drew) {
        roundRect(g, r.x, r.y, r.w, r.h, Math.min(6, Math.round(r.h / 2)), C.paperHi, C.line)
      }
      if (hovered) fillRect(g, r.x + 2, r.y + 1, r.w - 4, 1, (0x66FFFFFF | 0))
    }
    drawCenter(g, font, fit(font, label, r.w - 6), r.x + r.w / 2, r.y + Math.round((r.h - 8) / 2),
      on ? C.offwhite : (hovered ? C.ink : C.inkSoft), false)
  }

  // 알약 배지 — sage / red / dark / neutral
  function drawPill(g, x, y, w, h, kind) {
    if (kind === 'sage' || kind === 'red' || kind === 'dark') {
      var body = kind === 'sage' ? C.sage : (kind === 'red' ? C.red : C.grayDk)
      var edge = kind === 'sage' ? C.sageDk : (kind === 'red' ? C.redDk : C.edgeDark)
      roundRect(g, x, y, w, h, Math.min(6, Math.round(h / 2)), body, edge)
      fillRect(g, x + 3, y + 1, w - 6, 1, (0x38FFF7E0 | 0))
      return
    }
    if (!blitNine(g, 'chip', x, y, w, h, C9.chip)) {
      roundRect(g, x, y, w, h, Math.min(6, Math.round(h / 2)), C.paperHi, C.line)
    }
  }

  // 좁은 상자에 편지지 느낌의 입력칸 바탕
  function drawField(g, r, focused) {
    fillRect(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, focused ? C.offwhite : C.paperHi)
    box(g, r.x - 2, r.y - 2, r.w + 4, r.h + 4, focused ? C.sage : C.line)
    fillRect(g, r.x - 1, r.y + r.h + 1, r.w + 2, 1, C.paperDk)
  }

  // 반투명 판 그림자 (모달용)
  function shadowRect(g, x, y, w, h) {
    fillRect(g, x + 2, y + 3, w, h, (0x30000000 | 0))
    fillRect(g, x + 1, y + 1, w, h, (0x1C000000 | 0))
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 화면 전환 (Life_Client_v18 · Attendance_Client_v1 과 같은 경로)
  // ══════════════════════════════════════════════════════════════
  function chat(text) {
    try {
      mc.player.displayClientMessage(Text.of(String(text)), false)
      return
    } catch (e) {}
    try { mc.gui.getChat().addMessage(Text.of(String(text))) } catch (e2) {}
  }

  function runCommand(cmd) {
    var c = String(cmd === undefined || cmd === null ? '' : cmd)
    if (c.charAt(0) === '/') c = c.substring(1)
    try { if (global.UiLoading) global.UiLoading.beforeCommand(c) } catch (eUL) {}
    try { mc.player.connection.sendCommand(c); return true } catch (e) {}
    try { mc.player.connection.sendUnsignedCommand(c); return true } catch (e2) {}
    chat('[안내] /' + c + ' 명령을 실행하지 못했습니다.')
    return false
  }

  function openCharacterTab() {
    try {
      if (McInventoryScreen) {
        mc.setScreen(new McInventoryScreen(mc.player))
        return true
      }
    } catch (e) {}
    try { mc.setScreen(null) } catch (e2) {}
    return false
  }

  function openLifeTab() {
    try {
      try { if (global.UiLoading) global.UiLoading.beforeChannel('life:request_open') } catch (eUL) {}; mc.player.sendData('life:request_open', {})
      return true
    } catch (e) {}
    return runCommand('생활')
  }

  function openShopTab() {
    try {
      try { if (global.UiLoading) global.UiLoading.beforeChannel('shop:refresh') } catch (eUL) {}; mc.player.sendData('shop:refresh', {})
      return true
    } catch (e) {}
    return runCommand('상점')
  }

  function openRankingTab() { return runCommand('랭킹') }
  function openTradeTab() { return runCommand('경매') }

  function openPartyTab() {
    try {
      var ps = global.PartyShared
      if (ps && ps.cli && typeof ps.cli.requestOpen === 'function') {
        if (ps.cli.requestOpen()) return true
      }
    } catch (eParty) {}
    return runCommand('파티')
  }

  function pressKeyByName(parts) {
    try {
      var KeyMapping = Java.loadClass('net.minecraft.client.KeyMapping')
      var maps = mc.options.keyMappings
      var n = maps.length
      for (var i = 0; i < n; i++) {
        var k = maps[i]
        var nm = String(k.getName()).toLowerCase()
        var all = true
        for (var j = 0; j < parts.length; j++) {
          if (nm.indexOf(parts[j]) < 0) all = false
        }
        if (!all) continue
        var key = k.getKey()
        try {
          KeyMapping.click(key)
          return true
        } catch (e1) {
          try {
            KeyMapping.set(key, true)
            KeyMapping.set(key, false)
            return true
          } catch (e2) {}
        }
      }
    } catch (e3) {}
    return false
  }

  // 지도는 이제 RRPG 대륙지도 하나로 통일 (2026-12-20 형락님)
  function openMapTab() {
    try {
      var rw = global.RRPGWorld
      if (rw && rw.cli && typeof rw.cli.open === 'function') {
        if (rw.cli.open()) return true
      }
    } catch (eRW) {}
    return runCommand('대륙지도')
  }

  // 사이드 독의 다른 탭을 누르면 — 우편함 창을 닫고 Life 와 같은 경로로 그 화면을 연다
  function switchSideTab(id) {
    if (!id || id === 'menu') return false
    playSfx('UI_BUTTON_CLICK', 1.1, 0.3)
    try { mc.setScreen(null) } catch (e0) {}
    activeMail = null
    lastClosedAt = nowMs()
    if (id === 'stats' || id === 'skill' || id === 'codex' || id === 'menu' || id === 'adventureshop') {
      try {
        var mc0 = global.MenuCore
        if (mc0 && mc0.cli && typeof mc0.cli.openTab === 'function' && mc0.cli.openTab(id)) return true
      } catch (eM) {}
      if (id === 'menu') return runCommand('메뉴')
      return false
    }
    if (id === 'fishing') {
      try {
        var fcM = global.FishingCore
        if (fcM && fcM.cli && typeof fcM.cli.openSell === 'function' && fcM.cli.openSell()) return true
      } catch (eFm) {}
      return runCommand('물고기판매')
    }
    if (id === 'character') return openCharacterTab()
    if (id === 'life') return openLifeTab()
    if (id === 'shop') return openShopTab()
    if (id === 'map') return openMapTab()
    if (id === 'party') return openPartyTab()
    if (id === 'ranking') return openRankingTab()
    if (id === 'attendance') return runCommand('출석')
    if (id === 'trade') return openTradeTab()
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 화면
  // ══════════════════════════════════════════════════════════════
  var activeMail = null
  var lastClosedAt = 0

  function sendAct(payload) {
    var msg = payload || {}
    try {
      if (!msg.tab && activeMail && activeMail.__mailState) msg.tab = activeMail.__mailState.tab
    } catch (eTab) {}
    try {
      if (mc.player) mc.player.sendData(CH.ACT, msg)
    } catch (e) {}
  }

  function newReqId(prefix) {
    return prefix + nowMs() + '-' + Mail.hashStr(String(Math.random()) + '|' + nowMs()).substring(0, 8)
  }

  // 입력칸(EditBox)을 화면 좌표(설계 → 실제)에 앉힌다
  function placeBox(b, L, r) {
    if (!b || !r) return
    var x = Math.round(L.ox + r.x * L.k)
    var y = Math.round(L.oy + r.y * L.k)
    var w = Math.max(8, Math.round(r.w * L.k))
    var h = Math.max(8, Math.round(r.h * L.k))
    try { b.setX(x) } catch (e1) { try { b.x = x } catch (e2) {} }
    try { b.setY(y) } catch (e3) { try { b.y = y } catch (e4) {} }
    try { b.setWidth(w) } catch (e5) { try { b.width = w } catch (e6) {} }
    try { b.setHeight(h) } catch (e7) { try { b.height = h } catch (e8) {} }
  }

  function placeBoxes(st2, L) {
    placeBox(st2.boxTo, L, L.wToBox)
    placeBox(st2.boxTitle, L, L.wTitleBox)
    placeBox(st2.boxBody, L, L.wBodyBox)
    placeBox(st2.boxMoney, L, L.wMoneyBox)
    placeBox(st2.boxAdminFrom, L, L.aFromBox)
    placeBox(st2.boxAdminTitle, L, L.aTitleBox)
    placeBox(st2.boxAdminBody, L, L.aBodyBox)
    placeBox(st2.boxAdminMoney, L, L.wMoneyBox)
    placeBox(st2.boxBulkFrom, L, L.bFromBox)
    placeBox(st2.boxBulkTitle, L, L.bTitleBox)
    placeBox(st2.boxBulkBody, L, L.bBodyBox)
    placeBox(st2.boxBulkMoney, L, L.bMoneyBox)
    placeBox(st2.boxBulkNames, L, L.bNamesBox)
  }

  function openMailScreen(st) {
    var scr = null

    function closeScreen() {
      lastClosedAt = nowMs()
      try { mc.setScreen(null) } catch (e) {}
    }

    function switchTab(st2, tab) {
      if (!tab || st2.tab === tab) return
      // OP 전용 탭은 일반 유저에게 열리지 않는다 (서버도 패킷에서 다시 막는다)
      if (tab === TAB_BULK && !st2.isOp) return
      st2.tab = tab
      st2.picker = false
      st2.countPick = null
      st2.bulkDelArm = ''
      playSfxSet('tab')
      syncBoxes(st2, scr)
      sendAct({ act: ACT.REFRESH })
    }

    function syncBoxes(st2, screen) {
      var boxes = [st2.boxTo, st2.boxTitle, st2.boxBody, st2.boxMoney]
      var i
      for (i = 0; i < boxes.length; i++) {
        var b = boxes[i]
        if (!b) continue
        var show = (st2.tab === TAB.WRITE) && !st2.picker
        try { b.setVisible(show) } catch (e) {}
        if (!show) {
          try { if (typeof b.setFocused === 'function') b.setFocused(false) } catch (e2a) {}
          try { if (screen && screen.getFocused && screen.getFocused() === b) screen.setFocused(null) } catch (e2) {}
        }
      }
      var aboxes = [st2.boxAdminFrom, st2.boxAdminTitle, st2.boxAdminBody, st2.boxAdminMoney]
      var showAdmin = (st2.tab === TAB.ADMIN) && !st2.picker && !!st2.isOp
      for (i = 0; i < aboxes.length; i++) {
        var ab = aboxes[i]
        if (!ab) continue
        try { ab.setVisible(showAdmin) } catch (e3) {}
        if (!showAdmin) {
          try { if (typeof ab.setFocused === 'function') ab.setFocused(false) } catch (e4a) {}
          try { if (screen && screen.getFocused && screen.getFocused() === ab) screen.setFocused(null) } catch (e4) {}
        }
      }
      var bboxes = [st2.boxBulkFrom, st2.boxBulkTitle, st2.boxBulkBody, st2.boxBulkMoney, st2.boxBulkNames]
      var showBulk = (st2.tab === TAB_BULK) && !st2.picker && !!st2.isOp
      for (i = 0; i < bboxes.length; i++) {
        var bb = bboxes[i]
        if (!bb) continue
        try { bb.setVisible(showBulk) } catch (e5) {}
        if (!showBulk) {
          try { if (typeof bb.setFocused === 'function') bb.setFocused(false) } catch (e6a) {}
          try { if (screen && screen.getFocused && screen.getFocused() === bb) screen.setFocused(null) } catch (e6) {}
        }
      }
    }

    // 선물/첨부 아이템 고르기 — 1개짜리는 바로 담고/빼고, 여러 개면 개수 선택 창을 띄운다.
    //   · 새로 고르는 칸: 1개로 시작 (+1 / +10 / 최대 로 올린다)
    //   · 이미 담아 둔 칸을 다시 누르면: 그때 담아 둔 개수로 시작
    function pickSelection(st2, slot) {
      slot = Math.floor(Number(slot))
      if (!isFinite(slot) || slot < 0 || slot > 200) return
      if (!st2.inv) st2.inv = []
      var list = attachList(st2)
      if (!list) return
      var counts = attachCounts(st2)
      var it = null
      var i
      for (i = 0; i < st2.inv.length; i++) if (st2.inv[i].slot === slot) { it = st2.inv[i]; break }
      if (!it) return
      var max = Math.max(1, Math.floor(Number(it.count) || 1))
      var chosenAt = -1
      for (i = 0; i < list.length; i++) if (list[i] === slot) chosenAt = i
      if (max <= 1) {
        if (chosenAt >= 0) { list.splice(chosenAt, 1); delete counts[slot]; playSfxSet('detach'); return }
        if (list.length >= CFG.MAX_ATTACH) {
          st2.msg = '첨부는 ' + CFG.MAX_ATTACH + '칸까지입니다.'
          st2.msgAt = nowMs(); st2.msgErr = true; playSfxSet('error'); return
        }
        list.push(slot); counts[slot] = 1; playSfxSet('attach'); return
      }
      // 개수 고르기 창 — 누른 아이템의 개수를 정한다
      if (chosenAt < 0 && list.length >= CFG.MAX_ATTACH) {
        st2.msg = '첨부는 ' + CFG.MAX_ATTACH + '칸까지입니다.'
        st2.msgAt = nowMs(); st2.msgErr = true; playSfxSet('error'); return
      }
      var cur = 1
      if (chosenAt >= 0) {
        var prev = chosenCountOf(counts, slot)
        cur = prev > 0 ? prev : 1
      }
      cur = Math.max(1, Math.min(max, cur))
      st2.countPick = {
        slot: slot, max: max, cur: cur, wasChosen: chosenAt >= 0,
        name: it ? String(it.name || it.id || '') : ''
      }
      playSfxSet('click')
    }

    function countPickAction(st2, kind, amount) {
      var cp = st2.countPick
      if (!cp) return
      var list = attachList(st2)
      var counts = attachCounts(st2)
      if (kind === 'countadj') {
        cp.cur = Math.max(1, Math.min(cp.max, cp.cur + Math.floor(Number(amount) || 0)))
        playSfxSet('click'); return
      }
      if (kind === 'countall') { cp.cur = cp.max; playSfxSet('click'); return }
      if (kind === 'countcancel') { st2.countPick = null; playSfxSet('click'); return }
      if (kind === 'countremove') {
        for (var i = 0; i < list.length; i++) if (list[i] === cp.slot) list.splice(i, 1)
        delete counts[cp.slot]
        st2.countPick = null; playSfxSet('detach'); return
      }
      if (kind === 'countok') {
        var found = false
        for (var j = 0; j < list.length; j++) if (list[j] === cp.slot) found = true
        if (!found) list.push(cp.slot)
        counts[cp.slot] = Math.max(1, Math.min(cp.max, Math.floor(Number(cp.cur) || 1)))
        st2.countPick = null; playSfxSet('attach'); return
      }
    }

    function doSend(st2) {
      var to = Mail.trimStr(st2.boxTo ? String(st2.boxTo.getValue() || '') : st2.toText)
      var title = Mail.trimStr(st2.boxTitle ? String(st2.boxTitle.getValue() || '') : st2.titleText)
      var body = String(st2.boxBody ? String(st2.boxBody.getValue() || '') : st2.bodyText)
      var rawMoney = String(st2.boxMoney ? String(st2.boxMoney.getValue() || '') : st2.moneyText)
      var money = Mail.parseMoney(rawMoney)
      if (!to) {
        st2.msg = '받는 사람 닉네임을 적어 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      if (!title) {
        st2.msg = '제목을 적어 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      if (money < 0) {
        st2.msg = '송금액은 숫자로 적어 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      if (st2.balance < 0) {
        st2.msg = '계좌를 찾지 못해 우편을 보낼 수 없습니다. (기본 우편비 ' + Mail.fmtMoney(Mail.postageFeeOf()) + '원)'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      var sendFee = Mail.mailFeeOf(money)
      var sendTotal = money + sendFee
      if (st2.balance < sendTotal) {
        st2.msg = '잔액이 부족합니다. (필요 ' + Mail.fmtMoney(sendTotal) + '원 = 송금 ' + Mail.fmtMoney(money) +
          ' + 우편비·수수료 ' + Mail.fmtMoney(sendFee) + ' / 보유 ' + Mail.fmtMoney(st2.balance) + '원)'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      var slots = []
      var i
      for (i = 0; i < st2.attach.length; i++) {
        var ac = chosenCountOf(st2.attachCounts, st2.attach[i])
        slots.push(ac > 0 ? (st2.attach[i] + ':' + ac) : st2.attach[i])
      }
      st2.msg = '보내는 중…'
      st2.msgAt = nowMs()
      st2.msgErr = false
      playSfxSet('send')
      if (!st2.sendReqId) st2.sendReqId = newReqId('s')
      sendAct({
        act: ACT.SEND,
        to: to,
        toRef: (st2.toRef && st2.toRefName === to) ? st2.toRef : '',
        title: title,
        body: body,
        money: money,
        slots: slots.join(','),
        reqId: st2.sendReqId
      })
    }

    function doAdminSend(st2) {
      if (!st2.isOp) {
        st2.msg = '관리자(OP) 전용입니다.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      var from = Mail.trimStr(st2.boxAdminFrom ? String(st2.boxAdminFrom.getValue() || '') : st2.adminFromText)
      if (!from) from = '서버'
      var title = Mail.trimStr(st2.boxAdminTitle ? String(st2.boxAdminTitle.getValue() || '') : st2.adminTitleText)
      var body = String(st2.boxAdminBody ? String(st2.boxAdminBody.getValue() || '') : st2.adminBodyText)
      var rawMoney = String(st2.boxAdminMoney ? String(st2.boxAdminMoney.getValue() || '') : st2.adminMoneyText)
      var money = Mail.parseMoney(rawMoney)
      var picked = pickCount(st2)
      if (picked <= 0) {
        st2.msg = '받는 사람을 한 명 이상 골라 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      if (!title) {
        st2.msg = '제목을 적어 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      if (money < 0) {
        st2.msg = '동봉 금액은 숫자로 적어 주세요.'
        st2.msgAt = nowMs()
        st2.msgErr = true
        playSfxSet('error')
        return
      }
      var slots = []
      var i
      var list = attachList(st2)
      var counts2 = attachCounts(st2)
      for (i = 0; i < list.length; i++) {
        var ac2 = chosenCountOf(counts2, list[i])
        slots.push(ac2 > 0 ? (list[i] + ':' + ac2) : list[i])
      }
      // 전원을 골랐으면 '*' (서버 전체), 아니면 고른 사람 UUID 만
      var allPicked = (st2.adminList.length > 0 && picked >= st2.adminList.length)
      var who = allPicked ? Mail.PICK_ALL : Mail.joinPicks(st2.adminSel)
      st2.msg = (allPicked ? '전체 발송 중…' : '선택 발송 중… (' + picked + '명)')
      st2.msgAt = nowMs()
      st2.msgErr = false
      playSfxSet('send')
      if (!st2.adminIdem) st2.adminIdem = newReqId('a')
      sendAct({
        act: ACT.ADMIN_SEND,
        from: from,
        title: title,
        body: body,
        money: money,
        slots: slots.join(','),
        targets: who,
        idem: st2.adminIdem,
        confirm: st2.adminConfirm || ''
      })
    }

    // ── (OP) 단체 발송 · 템플릿 ────────────────────────────────
    function clearBulkConfirm(st2) {
      st2.bulkConfirm = ''
      st2.bulkSummary = ''
      st2.bulkConfirmFp = ''
    }

    function setBulkMsg(st2, text, isErr) {
      st2.msg = text
      st2.msgAt = nowMs()
      st2.msgErr = !!isErr
    }

    function readBulkFields(st2) {
      var from = Mail.trimStr(Mail.oneLine(st2.boxBulkFrom ? String(st2.boxBulkFrom.getValue() || '') : st2.bulkFromText))
      if (!from) from = '서버'
      var title = Mail.trimStr(Mail.oneLine(st2.boxBulkTitle ? String(st2.boxBulkTitle.getValue() || '') : st2.bulkTitleText))
      var body = String(st2.boxBulkBody ? String(st2.boxBulkBody.getValue() || '') : st2.bulkBodyText)
      var moneyRaw = String(st2.boxBulkMoney ? String(st2.boxBulkMoney.getValue() || '') : st2.bulkMoneyText)
      var namesRaw = String(st2.boxBulkNames ? String(st2.boxBulkNames.getValue() || '') : st2.bulkNames)
      var money = Mail.parseMoney(moneyRaw)
      return { from: from, title: title, body: body, money: money, namesRaw: namesRaw }
    }

    function loadBulkTemplate(st2, id) {
      var t = bulkFindTpl(st2, id)
      if (!t) return
      st2.bulkTplSel = t.id
      st2.bulkTitleText = t.title
      st2.bulkBodyText = t.body
      st2.bulkMoneyText = String(Math.floor(Number(t.money) || 0))
      if (st2.boxBulkTitle) { try { st2.boxBulkTitle.setValue(t.title) } catch (eT1) {} }
      if (st2.boxBulkBody) { try { st2.boxBulkBody.setValue(t.body) } catch (eT2) {} }
      if (st2.boxBulkMoney) { try { st2.boxBulkMoney.setValue(String(Math.floor(Number(t.money) || 0))) } catch (eT3) {} }
      clearBulkConfirm(st2)
      st2.bulkDelArm = ''
      st2.msg = '템플릿 "' + t.name + '" 불러오기 완료'
      st2.msgAt = nowMs()
      st2.msgErr = false
      playSfxSet('attach')
    }

    function doBulkTplSave(st2) {
      if (!st2.isOp) { setBulkMsg(st2, '관리자(OP) 전용입니다.', true); playSfxSet('error'); return }
      var f = readBulkFields(st2)
      if (!f.title) { setBulkMsg(st2, '제목을 적어 주세요.', true); playSfxSet('error'); return }
      if (f.money < 0) { setBulkMsg(st2, '금액은 숫자로 적어 주세요.', true); playSfxSet('error'); return }
      if (f.money > CFG.ADMIN_MAX_MONEY_EACH) {
        setBulkMsg(st2, '1인당 금액은 ' + Mail.fmtMoney(CFG.ADMIN_MAX_MONEY_EACH) + '원까지입니다.', true)
        playSfxSet('error'); return
      }
      var nm = f.title.substring(0, 20)
      st2.bulkSavedName = nm
      setBulkMsg(st2, '템플릿 저장 중…', false)
      playSfxSet('click')
      sendAct({ act: 'bulktplsave', name: nm, title: f.title, body: f.body, money: f.money })
    }

    function doBulkTplDel(st2) {
      if (!st2.isOp) { setBulkMsg(st2, '관리자(OP) 전용입니다.', true); playSfxSet('error'); return }
      var t = bulkFindTpl(st2, st2.bulkTplSel)
      if (!t) { setBulkMsg(st2, '삭제할 템플릿을 먼저 골라 주세요.', true); playSfxSet('error'); return }
      if (t.preset) { setBulkMsg(st2, '기본 프리셋은 삭제할 수 없습니다.', true); playSfxSet('error'); return }
      var now = nowMs()
      var armed = (st2.bulkDelArm === t.id) && (now - st2.bulkDelArmAt) < 3000
      if (!armed) {
        st2.bulkDelArm = t.id
        st2.bulkDelArmAt = now
        setBulkMsg(st2, '한 번 더 누르면 템플릿 "' + t.name + '"이 삭제됩니다.', true)
        playSfxSet('click')
        return
      }
      st2.bulkDelArm = ''
      if (st2.bulkTplSel === t.id) st2.bulkTplSel = ''
      setBulkMsg(st2, '템플릿 삭제 중…', false)
      playSfxSet('remove')
      sendAct({ act: 'bulktpldel', id: t.id })
    }

    function doBulkSend(st2) {
      if (!st2.isOp) { setBulkMsg(st2, '관리자(OP) 전용입니다.', true); playSfxSet('error'); return }
      var f = readBulkFields(st2)
      var mode = st2.bulkMode || 'all'
      var names = splitBulkNames(f.namesRaw)
      if (!f.title) { setBulkMsg(st2, '제목을 적어 주세요.', true); playSfxSet('error'); return }
      if (f.money < 0) { setBulkMsg(st2, '1인당 금액은 숫자로 적어 주세요.', true); playSfxSet('error'); return }
      if (f.money > CFG.ADMIN_MAX_MONEY_EACH) {
        setBulkMsg(st2, '1인당 금액은 ' + Mail.fmtMoney(CFG.ADMIN_MAX_MONEY_EACH) + '원까지입니다.', true)
        playSfxSet('error'); return
      }
      var cnt = bulkTargetCount(st2, mode, f.namesRaw)
      if (mode === 'names' && names.length === 0) {
        setBulkMsg(st2, '닉네임을 쉼표로 구분해 적어 주세요.', true); playSfxSet('error'); return
      }
      if (cnt <= 0) {
        setBulkMsg(st2, mode === 'online' ? '현재 접속자가 없습니다.' : (mode === 'all' ? '보낼 대상이 없습니다.' : '받는 사람을 한 명 이상 적어 주세요.'), true)
        playSfxSet('error'); return
      }
      if (f.money * cnt > CFG.ADMIN_MAX_MONEY_TOTAL) {
        setBulkMsg(st2, '총 지급액이 ' + Mail.fmtMoney(CFG.ADMIN_MAX_MONEY_TOTAL) + '원을 넘습니다. (대상 ' + cnt + '명)', true)
        playSfxSet('error'); return
      }
      var v = bulkLiveValues(st2)
      // 입력이 바뀌었으면 이전 확인 토큰을 버리고 다시 1단계부터
      if (st2.bulkConfirm && st2.bulkConfirmFp && st2.bulkConfirmFp !== v.fp) clearBulkConfirm(st2)
      st2.bulkPendingFp = v.fp
      if (!st2.bulkIdem) st2.bulkIdem = newReqId('b')
      var armed = !!st2.bulkConfirm && st2.bulkConfirmFp === v.fp
      setBulkMsg(st2, armed
        ? ((mode === 'all' ? '전체' : (mode === 'online' ? '접속자' : '지정')) + ' ' + cnt + '명 발송 중…')
        : ('발송 확인 중… ' + cnt + '명 · 총 ' + Mail.fmtMoney(v.total) + '원'), false)
      playSfxSet('send')
      sendAct({
        act: 'bulksend',
        from: f.from,
        title: f.title,
        body: f.body,
        money: f.money,
        mode: mode,
        names: mode === 'names' ? names.join(',') : '',
        idem: st2.bulkIdem,
        confirm: (armed && st2.bulkConfirm) ? st2.bulkConfirm : ''
      })
    }

    function openPicker(st2, on) {
      try {
        if (!st2.inv) st2.inv = []
        st2.picker = !!on
        if (on) {
          st2.pickScroll = 0
          playSfxSet('click')
          // 고르기 창이 뜨면 입력칸 포커스를 확실히 놓는다
          try { if (scr && typeof scr.setFocused === 'function') scr.setFocused(null) } catch (eF) {}
        } else {
          st2.countPick = null
        }
        syncBoxes(st2, scr)
      } catch (e) {
        try { console.error('[우편함] 고르기 창 열기 오류: ' + e) } catch (eLog) {}
        st2.picker = false
      }
    }

    scr = new JavaAdapter(McScreen, {
      init() {
        this.super$init()
        var st2 = st
        var boxTo = new McEditBox(this.font, 0, 0, 100, 12, Text.of('받는 사람'))
        try { boxTo.setMaxLength(CFG.NAME_MAX) } catch (e1) {}
        try { boxTo.setValue(String(st2.toText || '')) } catch (e2) {}
        try { boxTo.setBordered(false) } catch (e3) {}
        try { boxTo.setTextColor((0xFF2E2A22 | 0)) } catch (e4) {}
        try { boxTo.setTextShadow(false) } catch (e4s) {}
        // addRenderableWidget 금지: 직접 그리기와 겹쳐 글자가 두 겹이 된다 (포커스는 클릭에서 수동 지정)
        st2.boxTo = boxTo

        var boxTitle = new McEditBox(this.font, 0, 0, 100, 12, Text.of('제목'))
        try { boxTitle.setMaxLength(CFG.MAX_TITLE) } catch (e6) {}
        try { boxTitle.setValue(String(st2.titleText || '')) } catch (e7) {}
        try { boxTitle.setBordered(false) } catch (e8) {}
        try { boxTitle.setTextColor((0xFF2E2A22 | 0)) } catch (e9) {}
        try { boxTitle.setTextShadow(false) } catch (e9s) {}
        st2.boxTitle = boxTitle

        var boxBody = new McEditBox(this.font, 0, 0, 100, 12, Text.of('내용'))
        try { boxBody.setMaxLength(CFG.MAX_BODY) } catch (e11) {}
        try { boxBody.setValue(String(st2.bodyText || '')) } catch (e12) {}
        try { boxBody.setBordered(false) } catch (e13) {}
        try { boxBody.setTextColor((0xFF2E2A22 | 0)) } catch (e14) {}
        try { boxBody.setTextShadow(false) } catch (e14s) {}
        st2.boxBody = boxBody

        var boxMoney = new McEditBox(this.font, 0, 0, 100, 12, Text.of('송금액'))
        try { boxMoney.setMaxLength(12) } catch (e16) {}
        try { boxMoney.setValue(String(st2.moneyText || '0')) } catch (e17) {}
        try { boxMoney.setBordered(false) } catch (e18) {}
        try { boxMoney.setTextColor((0xFF2E2A22 | 0)) } catch (e19) {}
        try { boxMoney.setTextShadow(false) } catch (e19s) {}
        st2.boxMoney = boxMoney

        // (OP) 관리 발송 탭 입력칸
        var boxAdminFrom = new McEditBox(this.font, 0, 0, 100, 12, Text.of('보낸 사람'))
        try { boxAdminFrom.setMaxLength(CFG.NAME_MAX) } catch (e21) {}
        try { boxAdminFrom.setValue(String(st2.adminFromText || '서버')) } catch (e22) {}
        try { boxAdminFrom.setBordered(false) } catch (e23) {}
        try { boxAdminFrom.setTextColor((0xFF2E2A22 | 0)) } catch (e24) {}
        try { boxAdminFrom.setTextShadow(false) } catch (e24s) {}
        st2.boxAdminFrom = boxAdminFrom

        var boxAdminTitle = new McEditBox(this.font, 0, 0, 100, 12, Text.of('제목'))
        try { boxAdminTitle.setMaxLength(CFG.MAX_TITLE) } catch (e26) {}
        try { boxAdminTitle.setValue(String(st2.adminTitleText || '')) } catch (e27) {}
        try { boxAdminTitle.setBordered(false) } catch (e28) {}
        try { boxAdminTitle.setTextColor((0xFF2E2A22 | 0)) } catch (e29) {}
        try { boxAdminTitle.setTextShadow(false) } catch (e29s) {}
        st2.boxAdminTitle = boxAdminTitle

        var boxAdminBody = new McEditBox(this.font, 0, 0, 100, 12, Text.of('내용'))
        try { boxAdminBody.setMaxLength(CFG.MAX_BODY) } catch (e31) {}
        try { boxAdminBody.setValue(String(st2.adminBodyText || '')) } catch (e32) {}
        try { boxAdminBody.setBordered(false) } catch (e33) {}
        try { boxAdminBody.setTextColor((0xFF2E2A22 | 0)) } catch (e34) {}
        try { boxAdminBody.setTextShadow(false) } catch (e34s) {}
        st2.boxAdminBody = boxAdminBody

        var boxAdminMoney = new McEditBox(this.font, 0, 0, 100, 12, Text.of('동봉 금액'))
        try { boxAdminMoney.setMaxLength(12) } catch (e36) {}
        try { boxAdminMoney.setValue(String(st2.adminMoneyText || '0')) } catch (e37) {}
        try { boxAdminMoney.setBordered(false) } catch (e38) {}
        try { boxAdminMoney.setTextColor((0xFF2E2A22 | 0)) } catch (e39) {}
        try { boxAdminMoney.setTextShadow(false) } catch (e39s) {}
        st2.boxAdminMoney = boxAdminMoney

        // (OP) 단체 발송 탭 입력칸
        var boxBulkFrom = new McEditBox(this.font, 0, 0, 100, 12, Text.of('보낸 사람'))
        try { boxBulkFrom.setMaxLength(CFG.NAME_MAX) } catch (e41) {}
        try { boxBulkFrom.setValue(String(st2.bulkFromText || '서버')) } catch (e42) {}
        try { boxBulkFrom.setBordered(false) } catch (e43) {}
        try { boxBulkFrom.setTextColor((0xFF2E2A22 | 0)) } catch (e44) {}
        try { boxBulkFrom.setTextShadow(false) } catch (e45) {}
        st2.boxBulkFrom = boxBulkFrom

        var boxBulkTitle = new McEditBox(this.font, 0, 0, 100, 12, Text.of('제목'))
        try { boxBulkTitle.setMaxLength(CFG.MAX_TITLE) } catch (e46) {}
        try { boxBulkTitle.setValue(String(st2.bulkTitleText || '')) } catch (e47) {}
        try { boxBulkTitle.setBordered(false) } catch (e48) {}
        try { boxBulkTitle.setTextColor((0xFF2E2A22 | 0)) } catch (e49) {}
        try { boxBulkTitle.setTextShadow(false) } catch (e50) {}
        st2.boxBulkTitle = boxBulkTitle

        var boxBulkBody = new McEditBox(this.font, 0, 0, 100, 12, Text.of('내용'))
        try { boxBulkBody.setMaxLength(CFG.MAX_BODY) } catch (e51) {}
        try { boxBulkBody.setValue(String(st2.bulkBodyText || '')) } catch (e52) {}
        try { boxBulkBody.setBordered(false) } catch (e53) {}
        try { boxBulkBody.setTextColor((0xFF2E2A22 | 0)) } catch (e54) {}
        try { boxBulkBody.setTextShadow(false) } catch (e55) {}
        st2.boxBulkBody = boxBulkBody

        var boxBulkMoney = new McEditBox(this.font, 0, 0, 100, 12, Text.of('1인당 금액'))
        try { boxBulkMoney.setMaxLength(12) } catch (e56) {}
        try { boxBulkMoney.setValue(String(st2.bulkMoneyText || '0')) } catch (e57) {}
        try { boxBulkMoney.setBordered(false) } catch (e58) {}
        try { boxBulkMoney.setTextColor((0xFF2E2A22 | 0)) } catch (e59) {}
        try { boxBulkMoney.setTextShadow(false) } catch (e60) {}
        st2.boxBulkMoney = boxBulkMoney

        var boxBulkNames = new McEditBox(this.font, 0, 0, 100, 12, Text.of('닉네임1, 닉네임2'))
        try { boxBulkNames.setMaxLength(200) } catch (e61) {}
        try { boxBulkNames.setValue(String(st2.bulkNames || '')) } catch (e62) {}
        try { boxBulkNames.setBordered(false) } catch (e63) {}
        try { boxBulkNames.setTextColor((0xFF2E2A22 | 0)) } catch (e64) {}
        try { boxBulkNames.setTextShadow(false) } catch (e65) {}
        st2.boxBulkNames = boxBulkNames

        syncBoxes(st2, this)
      },

      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        var st2 = st
        st2.hoverTip = null
        var clicks = []
        var L = layoutOf(this.width, this.height)
        try {
          this.super$renderBackground(g, mx, my, partialTick)
          placeBoxes(st2, L)
          var vmx = (mx - L.ox) / L.k
          var vmy = (my - L.oy) / L.k
          var pushed = false
          try {
            g.pose().pushPose()
            pushed = true
            g.pose().translate(L.ox, L.oy, 0)
            if (L.k !== 1) g.pose().scale(L.k, L.k, 1)
            drawAll(g, this, st2, L, vmx, vmy, partialTick, clicks)
          } catch (eDraw) {
            try { console.error('[우편함] 그리기 오류: ' + eDraw) } catch (eLog) {}
          } finally {
            if (pushed) { try { g.pose().popPose() } catch (ePop) {} }
          }
        } catch (e) {
          try { console.error('[우편함] 그리기 오류: ' + e) } catch (eLog2) {}
        }
        this.__clicks = clicks
        // 입력칸은 화면 좌표에서 맨 위에 그린다 (설계 배율과 무관하게 글자 크기가 일정)
        try {
          if (st2.tab === TAB.WRITE && !st2.picker) {
            drawWidgetAt(g, st2.boxTo, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxTitle, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxBody, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxMoney, mx, my, partialTick, 0)
          } else if (st2.tab === TAB.ADMIN && st2.isOp && !st2.picker) {
            drawWidgetAt(g, st2.boxAdminFrom, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxAdminTitle, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxAdminBody, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxAdminMoney, mx, my, partialTick, 0)
          } else if (st2.tab === TAB_BULK && st2.isOp && !st2.picker) {
            drawWidgetAt(g, st2.boxBulkFrom, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxBulkTitle, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxBulkBody, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxBulkMoney, mx, my, partialTick, 0)
            drawWidgetAt(g, st2.boxBulkNames, mx, my, partialTick, 0)
          }
        } catch (eBox) {
          try { console.error('[우편함] 입력칸 그리기 오류: ' + eBox) } catch (eLog3) {}
        }
      },

      mouseClicked(mx, my, button) {
       try {
        var st2 = st
        var L = layoutOf(this.width, this.height)
        if (button !== 0) return this.super$mouseClicked(mx, my, button)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        // 입력칸은 위젯 목록에 없으므로(직접 그리기와 이중 표시 방지) 포커스를 수동 지정한다
        var boxes = [st2.boxTo, st2.boxTitle, st2.boxBody, st2.boxMoney]
        if (st2.tab === TAB.ADMIN) boxes = [st2.boxAdminFrom, st2.boxAdminTitle, st2.boxAdminBody, st2.boxAdminMoney]
        else if (st2.tab === TAB_BULK) boxes = [st2.boxBulkFrom, st2.boxBulkTitle, st2.boxBulkBody, st2.boxBulkMoney, st2.boxBulkNames]
        var b = null
        var i
        if (!st2.picker && (st2.tab === TAB.WRITE || ((st2.tab === TAB.ADMIN || st2.tab === TAB_BULK) && st2.isOp))) {
          for (i = 0; i < boxes.length; i++) {
            b = boxes[i]
            if (!b) continue
            try {
              if (b.visible !== false && b.isMouseOver(mx, my)) {
                try { this.setFocused(b) } catch (eFoc) {}
                try { b.mouseClicked(mx, my, button) } catch (eClk) {}
                return true
              }
            } catch (e0) {}
          }
        }
        var list = this.__clicks
        if (list) {
          for (i = list.length - 1; i >= 0; i--) {
            var a = list[i]
            if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
            if (a.kind === 'side') { switchSideTab(a.id); return true }
            if (a.kind === 'tab') { switchTab(st2, a.tab); return true }
            if (a.kind === 'close') { playSfxSet('click'); closeScreen(); return true }
            if (a.kind === 'filter') {
              if (st2.filter !== a.id) {
                st2.filter = a.id
                st2.listScroll = 0
                ensureSelVisible(st2)
                playSfxSet('tab')
              }
              return true
            }
            if (a.kind === 'row') {
              st2.selId = String(a.id)
              var m = selMail(st2)
              if (m && !m.read) sendAct({ act: ACT.READ, mailId: m.id })
              playSfxSet('click')
              return true
            }
            if (a.kind === 'claim') {
              var mm = selMail(st2)
              if (mm && !mm.claimed) {
                playSfxSet('click')
                sendAct({ act: ACT.CLAIM, mailId: mm.id })
              } else {
                playSfxSet('error')
              }
              return true
            }
            if (a.kind === 'delete') {
              var md = selMail(st2)
              if (md) {
                var now = nowMs()
                var armed = (st2.delArmId === md.id) && (now - st2.delArmAt) < 3000
                if (armed) {
                  playSfxSet('remove')
                  sendAct({ act: ACT.DELETE, mailId: md.id, confirm: 1 })
                  st2.delArmId = ''
                } else {
                  st2.delArmId = md.id
                  st2.delArmAt = now
                  st2.msg = '한 번 더 누르면 이 편지가 삭제됩니다.'
                  st2.msgAt = now
                  st2.msgErr = true
                  playSfxSet('click')
                }
              }
              return true
            }
            if (a.kind === 'claimall') {
              var bulkN2 = claimableCount(st2)
              var pendingN2 = Math.floor(Number(st2.pending) || 0)
              if (bulkN2 > 0 || pendingN2 > 0) {
                playSfxSet('click')
                sendAct({ act: ACT.CLAIM_ALL })
              } else {
                st2.msg = '받을 첨부가 없습니다.'
                st2.msgAt = nowMs()
                st2.msgErr = true
                playSfxSet('error')
              }
              return true
            }
            if (a.kind === 'send') { doSend(st2); return true }
            if (a.kind === 'adminsend') { doAdminSend(st2); return true }
            if (a.kind === 'adminselall') { pickAllTargets(st2); playSfxSet('click'); return true }
            if (a.kind === 'adminselnone') { pickNoTargets(st2); playSfxSet('click'); return true }
            if (a.kind === 'admintarget') { togglePick(st2, a.ref); return true }
            if (a.kind === 'adminfrom') {
              var fromLabel = (a.label === 'admin') ? '관리자' : '서버'
              if (st2.boxAdminFrom) {
                try { st2.boxAdminFrom.setValue(fromLabel) } catch (eAF) {}
              }
              st2.adminFromText = fromLabel
              playSfxSet('click')
              return true
            }
            if (a.kind === 'bulksend') { doBulkSend(st2); return true }
            if (a.kind === 'bulkmode') {
              if (st2.bulkMode !== a.mode) {
                st2.bulkMode = a.mode
                clearBulkConfirm(st2)
                playSfxSet('tab')
              }
              return true
            }
            if (a.kind === 'bulkfrom') {
              var bFromLabel = (a.label === 'admin') ? '관리자' : '서버'
              if (st2.boxBulkFrom) {
                try { st2.boxBulkFrom.setValue(bFromLabel) } catch (eBF) {}
              }
              st2.bulkFromText = bFromLabel
              playSfxSet('click')
              return true
            }
            if (a.kind === 'bulktpl') { loadBulkTemplate(st2, a.id); return true }
            if (a.kind === 'bulktplsave') { doBulkTplSave(st2); return true }
            if (a.kind === 'bulktpldel') { doBulkTplDel(st2); return true }
            if (a.kind === 'countadj' || a.kind === 'countok' || a.kind === 'countcancel' || a.kind === 'countremove' || a.kind === 'countall') { countPickAction(st2, a.kind, a.amount); return true }
            if (a.kind === 'countblock') { return true }
            if (a.kind === 'pickopen') { openPicker(st2, true); return true }
            if (a.kind === 'pickclose') { openPicker(st2, false); return true }
            if (a.kind === 'pickblock') { return true }
            if (a.kind === 'wslot') { pickSelection(st2, a.slot); return true }
            if (a.kind === 'invslot') {
              pickSelection(st2, a.slot)
              return true
            }
            if (a.kind === 'person') {
              if (st2.boxTo) {
                try { st2.boxTo.setValue(String(a.name)) } catch (eP) {}
              }
              st2.toText = String(a.name)
              st2.toRef = String(a.ref || '')
              st2.toRefName = String(a.name)
              playSfxSet('click')
              return true
            }
            if (a.kind === 'moneyadd') {
              var cur = Mail.parseMoney(st2.boxMoney ? String(st2.boxMoney.getValue() || '') : st2.moneyText)
              if (cur < 0) cur = 0
              var next = cur + Math.floor(Number(a.amount) || 0)
              if (next < 0) next = 0
              if (next > CFG.MAX_MONEY) next = CFG.MAX_MONEY
              if (st2.boxMoney) {
                try { st2.boxMoney.setValue(String(next)) } catch (eM) {}
              }
              st2.moneyText = String(next)
              playSfxSet('click')
              return true
            }
            return true
          }
        }
        try { this.setFocused(null) } catch (eF) {}
        return this.super$mouseClicked(mx, my, button)
       } catch (eClick) {
        // 클릭 핸들러 예외는 그대로 게임 크래시가 된다 — 여기서 끊는다
        try { console.error('[우편함] 클릭 오류: ' + eClick) } catch (eLog) {}
        return true
       }
      },

      mouseScrolled(mx, my, sx, sy) {
       try {
        var st2 = st
        var L = layoutOf(this.width, this.height)
        var vx = (mx - L.ox) / L.k
        var vy = (my - L.oy) / L.k
        if (st2.picker) {
          // 개수 선택 창이 떠 있는 동안에는 뒤쪽 가방 스크롤이 움직이지 않게 막는다
          if (st2.countPick) return true
          var maxPick = Math.max(0, st2.inv.length - L.picker.cols * L.picker.rows)
          st2.pickScroll = clampInt(st2.pickScroll - (sy < 0 ? 1 : -1) * L.picker.cols, 0, maxPick)
          return true
        }
        if (st2.tab === TAB.INBOX) {
          if (!hit(vx, vy, L.list.x, L.list.y, L.list.w, L.list.h)) return false
          var maxScroll = Math.max(0, filteredMails(st2).length - L.rows)
          st2.listScroll = clampInt(st2.listScroll - (sy < 0 ? 1 : -1), 0, maxScroll)
          return true
        }
        if (st2.tab === TAB.WRITE) {
          if (hit(vx, vy, L.wPeople.x, L.wPeople.y, L.wPeople.w, L.wPeople.h)) {
            var maxP = Math.max(0, st2.people.length - L.wPeopleRows)
            st2.peopleScroll = clampInt(st2.peopleScroll - (sy < 0 ? 1 : -1), 0, maxP)
            return true
          }
        }
        if (st2.tab === TAB.ADMIN) {
          if (hit(vx, vy, L.aList.x, L.aList.y, L.aList.w, L.aList.h)) {
            var maxA = Math.max(0, st2.adminList.length - L.aListRows)
            st2.adminScroll = clampInt(st2.adminScroll - (sy < 0 ? 1 : -1), 0, maxA)
            return true
          }
        }
        if (st2.tab === TAB_BULK) {
          if (hit(vx, vy, L.bTplList.x, L.bTplList.y, L.bTplList.w, L.bTplList.h)) {
            var maxT = Math.max(0, st2.bulkTpls.length - L.bTplRows)
            st2.bulkTplScroll = clampInt(st2.bulkTplScroll - (sy < 0 ? 1 : -1), 0, maxT)
            return true
          }
        }
        return false
       } catch (eScroll) {
        try { console.error('[우편함] 스크롤 오류: ' + eScroll) } catch (eLog) {}
        return true
       }
      },

      keyPressed(keyCode, scanCode, modifiers) {
       try {
        var st2 = st
        if (keyCode === 256) {
          if (st2.picker) {
            if (st2.countPick) { st2.countPick = null; playSfxSet('click'); return true }
            openPicker(st2, false); return true
          }
          if (st2.delArmId) { st2.delArmId = ''; return true }
          playSfxSet('click')
          closeScreen()
          return true
        }
        if (keyCode === 258) {
          if (st2.isOp) {
            var nextTab = TAB.INBOX
            if (st2.tab === TAB.INBOX) nextTab = TAB.WRITE
            else if (st2.tab === TAB.WRITE) nextTab = TAB.ADMIN
            else if (st2.tab === TAB.ADMIN) nextTab = TAB_BULK
            switchTab(st2, nextTab)
          } else {
            switchTab(st2, st2.tab === TAB.INBOX ? TAB.WRITE : TAB.INBOX)
          }
          return true
        }
        return this.super$keyPressed(keyCode, scanCode, modifiers)
       } catch (eKey) {
        try { console.error('[우편함] 키 오류: ' + eKey) } catch (eLog) {}
        return true
       }
      },

      charTyped(ch, modifiers) {
        try { return this.super$charTyped(ch, modifiers) } catch (eChar) {
          try { console.error('[우편함] 문자 입력 오류: ' + eChar) } catch (eLog) {}
          return true
        }
      },

      removed() {
        // 다른 화면(사이드 탭 전환 포함)으로 바뀌면 늦게 온 상태 패킷으로 다시 열리지 않게 시각을 남긴다
        if (activeMail === this) activeMail = null
        lastClosedAt = nowMs()
      },

      isPauseScreen() { return false }
    }, Text.of('우편함'))

    try { scr.__mailState = st } catch (eS) {}
    try { scr.__mailSync = function () { syncBoxes(st, scr) } } catch (eS2) {}
    try { scr.__mailLayout = layoutOf } catch (eS3) {}
    return scr
  }

  // ══════════════════════════════════════════════════════════════
  // 10. 그리기 — 전체 (설계 좌표)
  // ══════════════════════════════════════════════════════════════
  function drawWindow(g) {
    if (!blitNine(g, 'shadow', WINX - 4, WINY - 2, WINW + 8, WINH + 6, C9.shadow)) {
      fillRect(g, WINX - 3, WINY + 3, WINW + 6, WINH + 2, C.shadow)
    }
    if (!blitNine(g, 'window', WINX, WINY, WINW, WINH, C9.window)) {
      vgrad(g, WINX, WINY, WINW, WINH, C.paperHi, C.paperDk)
      box(g, WINX, WINY, WINW, WINH, C.edgeDark)
      box(g, WINX + 4, WINY + 4, WINW - 8, WINH - 8, C.line)
    }
  }

  // 왼쪽 9탭 독 — Life_Client_v18 · Attendance_Client_v1 과 같은 모양
  function drawSideTab(g, font, x, y, tab, sel, hov) {
    var th = TAB_H
    var ox = sel ? -4 : 0
    var ow = sel ? TAB_W + 4 : TAB_W
    var bx = x + ox
    var reg = sel ? LW.tab_on : (hov ? LW.tab_hover : LW.tab_off)
    if (!txWigNine(g, reg, bx, y, ow, th)) {
      fillRect(g, bx, y, ow, th, sel ? C.sage : C.paperHi)
      box(g, bx, y, ow, th, sel ? C.sageDk : C.line)
    }
    var isz = 16
    var iconX = bx + Math.round((ow - isz) / 2)
    if (!txLifeIcon(g, tab.glyph, iconX, y + 1, isz)) {
      fillRect(g, iconX + 3, y + 4, 10, 10, sel ? C.sageHi : C.sageDeep)
    }
    var label = fit(font, tab.label, ow - 4)
    drawCenterScaled(g, font, label, bx + Math.round(ow / 2), y + th - 10,
      1, sel ? C.offwhite : (hov ? C.ink : C.inkSoft), false)
  }

  function drawSidebar(g, font, mx, my, clicks) {
    var i
    var hovIdx = -1
    var rects = []
    var tabs = sideTabsNow()
    var n = tabs.length
    for (i = 0; i < n; i++) {
      var r = { x: 0, y: (i === n - 1) ? DOCK_MENU_Y : (DOCK_Y + i * TAB_STEP), w: TAB_W, h: TAB_H }
      rects.push(r)
      var sel = (tabs[i].id === 'menu')
      var hov = !sel && hit(mx, my, r.x, r.y, r.w, r.h)
      if (hov) { hovIdx = i; continue }
      drawSideTab(g, font, r.x, r.y, tabs[i], sel, false)
    }
    if (hovIdx >= 0) {
      drawSideTab(g, font, rects[hovIdx].x, rects[hovIdx].y, tabs[hovIdx], false, true)
    }
    for (i = 0; i < n; i++) {
      if (tabs[i].id === 'menu') continue
      var ar = rects[i]
      clicks.push({ x: ar.x, y: ar.y, w: ar.w, h: ar.h, kind: 'side', id: tabs[i].id })
    }
  }

  function subTitleOf(st) {
    if (st.tab === TAB.WRITE) return '· 편지 쓰기'
    if (st.tab === TAB.ADMIN && st.isOp) return '· 관리 발송'
    if (st.tab === TAB_BULK && st.isOp) return '· 공지·보상 단체 발송'
    return '· 받은 편지'
  }

  function drawHeader(g, font, st, mx, my, clicks) {
    var h = HEAD
    if (!txLifeIcon(g, 'mail', h.iconX, h.iconY, h.iconSize)) {
      fillRect(g, h.iconX + 2, h.iconY + 3, 12, 9, C.sage)
    }
    drawTextScaled(g, font, '우편함', h.titleX, h.titleY, h.titleScale, C.ink, false)
    var titleW = strW(font, '우편함') * h.titleScale
    var subX = h.titleX + titleW + h.subGap
    var subTxt = subTitleOf(st)
    drawStr(g, font, subTxt, subX, h.subY, C.inkSoft, false)
    var subW = strW(font, subTxt)

    // 새 편지 배지 — 읽지 않은 우편이 있을 때만 세이지 알약
    if (st.unread > 0) {
      var btxt = '새 편지 ' + st.unread + '통'
      var bx = Math.round(subX + subW + 10)
      var bw = Math.max(46, Math.round(strW(font, btxt)) + 22)
      var maxW = h.pillRight - bx
      if (bw > maxW) bw = maxW
      if (bw >= 40) {
        drawPill(g, bx, h.pillY, bw, h.pillH, 'sage')
        gemDot(g, bx + 8, h.pillY + Math.round(h.pillH / 2), 1, C.sageLight)
        drawStr(g, font, fit(font, btxt, bw - 20), bx + 14, h.pillY + Math.round((h.pillH - 8) / 2), C.offwhite, false)
      }
    }

    // 닫기 — 청동 단추 (텍스처)
    var cb = { x: h.closeX, y: h.closeY, w: h.closeSize, h: h.closeSize }
    var chov = hit(mx, my, cb.x, cb.y, cb.w, cb.h)
    if (!blitTex(g, 'close', cb.x, cb.y, cb.w, cb.h)) {
      roundRect(g, cb.x, cb.y, cb.w, cb.h, 4, chov ? (0xFFC08A7C | 0) : (0xFF9E8F76 | 0), C.edgeDark)
      drawCenter(g, font, '✕', cb.x + cb.w / 2, cb.y + 6, C.cream, false)
    }
    if (chov) box(g, cb.x, cb.y, cb.w, cb.h, (0x66FFF7E0 | 0))
    clicks.push({ x: cb.x, y: cb.y, w: cb.w, h: cb.h, kind: 'close' })

    // 구분선 — 가는 선 + 아래 밝은 선
    fillRect(g, AX0, h.divY, AW, 1, C.lineSoft)
    fillRect(g, AX0, h.divY + 1, AW, 1, C.hiLine)
  }

  function drawTabRow(g, font, st, mx, my, clicks) {
    var i
    for (i = 0; i < LAY_TABS.length; i++) {
      var t = LAY_TABS[i]
      // 관리 발송·단체 발송 탭은 OP에게만 보인다
      if ((t.id === TAB.ADMIN || t.id === TAB_BULK) && !st.isOp) continue
      var on = (st.tab === t.id)
      var hov = hit(mx, my, t.x, t.y, t.w, t.h)
      var drew = on ? blitNine(g, 'tabOn', t.x, t.y, t.w, t.h, C9.tab)
        : blitNine(g, 'tabOff', t.x, t.y, t.w, t.h, C9.tab)
      if (!drew) {
        bevel(g, t.x, t.y, t.w, t.h, on ? (0xFF668951 | 0) : (0xFFE2D8C6 | 0),
          on ? (0xFF3D562F | 0) : (0xFFC2B6A0 | 0), on ? C.sageDk : C.line)
      }
      if (hov && !on) fillRect(g, t.x + 2, t.y + 1, t.w - 4, 1, (0x66FFF7E0 | 0))
      drawCenter(g, font, fit(font, t.label, t.w - 8), t.x + t.w / 2, t.y + Math.round((t.h - 8) / 2),
        on ? C.offwhite : (hov ? C.ink : C.inkSoft), false)
      clicks.push({ x: t.x, y: t.y, w: t.w, h: t.h, kind: 'tab', tab: t.id })
    }

    // 탭 오른쪽 표찰 — 읽지 않은 우편 · 보관 수
    var chip = LAY_TABCHIP
    var cOk = blitNine(g, 'chip', chip.x, chip.y, chip.w, chip.h, C9.chip)
    if (!cOk) roundRect(g, chip.x, chip.y, chip.w, chip.h, 6, C.paperHi, C.line)
    var chipText = '읽지 않음 ' + st.unread + '통 · 보관 ' + st.mailCount + '통'
    var dotW = st.unread > 0 ? 10 : 0
    drawCenter(g, font, fit(font, chipText, chip.w - 16 - dotW), chip.x + chip.w / 2 + Math.round(dotW / 2),
      chip.y + Math.round((chip.h - 8) / 2), st.unread > 0 ? C.ink : C.inkSoft, false)
    if (st.unread > 0) drawWaxDot(g, chip.x + 6, chip.y + Math.round((chip.h - 8) / 2), 8)
  }

  // 탭 배치 값 (레이아웃과 같은 값 — 그리기에서 바로 쓴다)
  var LAY_TABS = [
    { id: TAB.INBOX, label: '받은 우편함', x: 62, y: TROW.y, w: 94, h: TROW.h },
    { id: TAB.WRITE, label: '우편 쓰기', x: 160, y: TROW.y, w: 82, h: TROW.h },
    { id: TAB.ADMIN, label: '관리 발송', x: 246, y: TROW.y, w: 82, h: TROW.h },
    { id: TAB_BULK, label: '단체 발송', x: 332, y: TROW.y, w: 66, h: TROW.h }
  ]
  var LAY_TABCHIP = { x: 400, y: 43, w: 154, h: 17 }

  function drawAll(g, screen, st, L, mx, my, pt, clicks) {
    var font = screen.font

    drawWindow(g)
    drawSidebar(g, font, mx, my, clicks)
    drawHeader(g, font, st, mx, my, clicks)
    drawTabRow(g, font, st, mx, my, clicks)

    if (st.tab === TAB.INBOX) drawInbox(g, font, L, st, mx, my, clicks)
    else if (st.tab === TAB.WRITE) drawWrite(g, font, L, st, mx, my, clicks)
    else if (st.tab === TAB.ADMIN && st.isOp) drawAdmin(g, font, L, st, mx, my, clicks)
    else if (st.tab === TAB_BULK && st.isOp) drawBulk(g, font, L, st, mx, my, clicks)
    else drawInbox(g, font, L, st, mx, my, clicks)

    drawFooter(g, font, L, st, mx, my, clicks)

    if (st.picker) drawPicker(g, font, L, st, mx, my, clicks)
    // 개수 선택 창은 고르기 창 위(Z=1000)에 겹쳐 띄운다 — 담은 칸을 다시 눌러 고칠 때도 그린다
    if (st.countPick) drawCountPick(g, font, L, st, mx, my, clicks)

    // 개수 선택 모달이 떠 있으면 뒤쪽 아이템 툴팁은 띄우지 않는다 (호버 관통 방지)
    if (st.countPick) st.hoverTip = null
    if (st.hoverTip) drawTooltip(g, font, L, mx, my, st.hoverTip, pt)
  }

  // 아래줄 — 모두 받기 · 안내 문구 · 보유 금액
  function drawFooter(g, font, L, st, mx, my, clicks) {
    if (st.tab === TAB.INBOX) {
      var ca = L.claimAll
      var bulkN = claimableCount(st)
      var pendingN = Math.floor(Number(st.pending) || 0)
      var canBulk = (bulkN > 0 || pendingN > 0)
      var bulkLabel = bulkN > 0 ? ('모두 받기 (' + bulkN + ')') : '모두 받기'
      drawButton(g, font, ca, bulkLabel, 'gold', canBulk, hit(mx, my, ca.x, ca.y, ca.w, ca.h))
      clicks.push({ x: ca.x, y: ca.y, w: ca.w, h: ca.h, kind: 'claimall', enabled: canBulk ? 1 : 0 })
    }

    var msg = st.msg
    var toastOn = (st.toast && (nowMs() - st.toastAt) < 4500)
    if (toastOn) {
      // 일괄 수령 결과 — 아래줄 가운데 알약 토스트 (ok=세이지 / warn=테라코타 / err=짙은 빨강)
      var area = L.msgArea
      var tw = strW(font, st.toast) + 24
      if (tw > area.w) tw = area.w
      if (tw < 44) tw = 44
      var tx0 = Math.round(area.x + (area.w - tw) / 2)
      var ty0 = L.footY + 1
      var th = FOOT_H - 2
      var tBody = st.toastKind === 'ok' ? C.sage : (st.toastKind === 'warn' ? C.wax : C.redDk)
      var tEdge = st.toastKind === 'ok' ? C.sageDk : (st.toastKind === 'warn' ? C.waxDk : C.redDk)
      roundRect(g, tx0, ty0, tw, th, 6, tBody, tEdge)
      fillRect(g, tx0 + 4, ty0 + 1, tw - 8, 1, (0x33FFF7E0 | 0))
      drawCenter(g, font, fit(font, st.toast, tw - 14), tx0 + tw / 2, ty0 + 4, C.offwhite, false)
    } else if (msg && (nowMs() - st.msgAt) < 6000) {
      var col = st.msgErr ? C.redHi : C.greenHi
      drawStr(g, font, fit(font, msg, L.msgArea.w), L.msgArea.x, L.msgArea.y, col, false)
    } else {
      var hint = 'TAB 탭 전환 · ESC 닫기'
      if (st.tab === TAB.ADMIN && st.isOp) hint = '전체 ' + st.adminList.length + '명 중 ' + pickCount(st) + '명 선택 · OP 전용'
      else if (st.tab === TAB_BULK && st.isOp) hint = '템플릿 ' + st.bulkTpls.length + '개 · 대상 ' + bulkTargetCount(st) + '명 · OP 전용'
      drawStr(g, font, fit(font, hint, L.msgArea.w), L.msgArea.x, L.msgArea.y, C.inkFaint, false)
    }

    // 보유 금액
    var bal = L.balance
    var bOk = blitNine(g, 'chip', bal.x, bal.y, bal.w, bal.h, C9.chip)
    if (!bOk) roundRect(g, bal.x, bal.y, bal.w, bal.h, 6, C.paperHi, C.line)
    var balText = (st.balance < 0) ? '계좌 없음' : (Mail.fmtMoney(st.balance) + '원')
    var balGroupW = 10 + 4 + strW(font, balText)
    var balGroupX = Math.round(bal.x + Math.max(4, (bal.w - balGroupW) / 2))
    drawCoin(g, balGroupX, bal.y + Math.round((bal.h - 10) / 2), 10)
    drawStr(g, font, balText, balGroupX + 14, bal.y + Math.round((bal.h - 8) / 2), C.goldHi, false)
  }

  // ══════════════════════════════════════════════════════════════
  // 11. 받은 우편함
  // ══════════════════════════════════════════════════════════════
  function drawInbox(g, font, L, st, mx, my, clicks) {
    var i

    // 목록 판
    var list = L.list
    var panelOk = blitNine(g, 'panel', list.x, list.y, list.w, list.h, C9.panel)
    if (!panelOk) {
      vgrad(g, list.x, list.y, list.w, list.h, C.paperHi, C.paperDk)
      box(g, list.x, list.y, list.w, list.h, C.line)
    }
    var allMails = st.mails || []
    var shown = filteredMails(st)
    var curLabel = '전체'
    for (i = 0; i < FILTERS.length; i++) if (FILTERS[i].id === st.filter) curLabel = FILTERS[i].label
    drawStr(g, font, '받은 편지', list.x + 9, L.listHeadY, C.goldHi, false)
    var countText = shown.length + '통'
    if (st.filter !== 'all') countText = shown.length + '/' + allMails.length + '통'
    drawRight(g, font, countText, list.x + list.w - 10, L.listHeadY, C.inkSoft, false)
    fillRect(g, list.x + 8, L.listLineY, list.w - 16, 1, (0x776E6654 | 0))

    // 필터 칩 — 전체 / 안 받음 / 첨부 있음 / 시스템
    var fRects = filterRects(font, L)
    for (i = 0; i < fRects.length; i++) {
      var fr = fRects[i]
      var fOn = (st.filter === fr.id)
      var fHov = hit(mx, my, fr.x, fr.y, fr.w, fr.h)
      drawChip(g, font, fr, fr.label, fOn, fHov)
      clicks.push({ x: fr.x, y: fr.y, w: fr.w, h: fr.h, kind: 'filter', id: fr.id })
    }

    if (shown.length === 0) {
      drawEnvelope(g, list.x + Math.round(list.w / 2) - 22, list.y + Math.round(list.h / 2) - 26, 44, 30, false)
      var emptyText = allMails.length === 0 ? '받은 편지가 없습니다' : '해당 우편이 없습니다'
      drawCenter(g, font, emptyText, list.x + list.w / 2, list.y + Math.round(list.h / 2) + 10, C.inkSoft, false)
      if (allMails.length > 0 && st.filter !== 'all') {
        drawCenter(g, font, curLabel + ' 필터', list.x + list.w / 2, list.y + Math.round(list.h / 2) + 22, C.inkFaint, false)
      }
    }

    var maxScroll = Math.max(0, shown.length - L.rows)
    if (st.listScroll > maxScroll) st.listScroll = maxScroll
    if (st.listScroll < 0) st.listScroll = 0
    for (i = 0; i < L.rows; i++) {
      var idx = i + st.listScroll
      if (idx >= shown.length) break
      var m = shown[idx]
      var ry = L.listTop + i * (L.rowH + 2)
      var rx = list.x + 5
      var rw = list.w - 12
      var selected = (m.id === st.selId)
      var hov = hit(mx, my, rx, ry, rw, L.rowH)
      var rowOk = blitNine(g, selected ? 'rowSel' : 'row', rx, ry, rw, L.rowH, C9.row)
      if (!rowOk) {
        bevel(g, rx, ry, rw, L.rowH,
          selected ? (0xFFF0E8D6 | 0) : (hov ? (0xFFE5DBC9 | 0) : (0xFFD7CDB9 | 0)),
          selected ? (0xFFD7CDB9 | 0) : (0xFFC5B9A1 | 0), selected ? C.sage : C.line)
        if (selected) fillRect(g, rx, ry, 2, L.rowH, C.sage)
      } else if (hov && !selected) {
        fillRect(g, rx + 2, ry + 1, rw - 4, 1, (0x55FFF7E0 | 0))
      }
      // 새 우편 점
      if (!m.read) drawWaxDot(g, rx + 5, ry + 5, 7)
      var hasAtt = hasAttachOf(m)
      var stampW = (hasAtt && m.claimed) ? 22 : 0
      var tx = rx + (m.read ? 8 : 15)
      var rightEdge = rx + rw - 6 - stampW
      drawStr(g, font, fit(font, m.fromName, rightEdge - tx - 36), tx, ry + 3, m.read ? C.inkSoft : C.ink, false)
      drawRight(g, font, Mail.fmtAgo(m.sentAt, st.now), rightEdge, ry + 3, C.inkFaint, false)
      drawStr(g, font, fit(font, m.title, rightEdge - tx), tx, ry + 13, m.read ? C.inkFaint : C.inkSoft, false)
      if (hasAtt) {
        if (m.claimed) {
          drawClaimStamp(g, font, rx + rw - 22, ry + 2, 20)
        } else {
          drawGiftBadge(g, rx + rw - 19, ry + 13, 9)
        }
      }
      clicks.push({ x: rx, y: ry, w: rw, h: L.rowH, kind: 'row', id: m.id })
    }

    // 스크롤 손잡이
    if (shown.length > L.rows) {
      var sb = L.listScroll
      fillRect(g, sb.x, sb.y, sb.w, sb.h, (0x406E6654 | 0))
      var trackH = sb.h
      var thumbH = Math.max(10, Math.round(trackH * L.rows / Math.max(1, shown.length)))
      var t = maxScroll > 0 ? (st.listScroll / maxScroll) : 0
      var thumbY = sb.y + Math.round((trackH - thumbH) * t)
      if (!blitTex(g, 'scroll', sb.x - 1, thumbY, sb.w + 2, thumbH)) {
        fillRect(g, sb.x - 1, thumbY, sb.w + 2, thumbH, C.brass)
      }
    }

    // 상세 — 편지지
    var d = L.detail
    var paperOk = blitNine(g, 'letter', d.x, d.y, d.w, d.h, C9.letter)
    if (!paperOk) {
      vgrad(g, d.x, d.y, d.w, d.h, C.paperHi, C.paperDk)
      box(g, d.x, d.y, d.w, d.h, C.line)
      box(g, d.x + 2, d.y + 2, d.w - 4, d.h - 4, (0x408A7F6C | 0))
    }
    var m2 = selMail(st)
    if (!m2) {
      drawEnvelope(g, d.x + Math.round(d.w / 2) - 26, d.y + Math.round(d.h / 2) - 34, 52, 36, true)
      drawCenter(g, font, '편지를 고르면 여기에 보입니다', d.x + d.w / 2, d.y + Math.round(d.h / 2) + 8, C.inkSoft, false)
      return
    }

    // 상단 — 보낸 사람 · 날짜
    drawStr(g, font, '보낸 사람', L.lx, d.y + 6, C.inkFaint, false)
    drawStr(g, font, fit(font, m2.fromName, L.lw - 64), L.lx + 46, d.y + 6, C.ink, false)
    drawStr(g, font, Mail.fmtDate(m2.sentAt), L.lx, d.y + 17, C.inkFaint, false)
    // 우표
    if (!blitTex(g, 'stamp', L.dStamp.x, L.dStamp.y, L.dStamp.w, L.dStamp.h)) {
      fillRect(g, L.dStamp.x, L.dStamp.y, L.dStamp.w, L.dStamp.h, (0x26A1453C | 0))
      box(g, L.dStamp.x, L.dStamp.y, L.dStamp.w, L.dStamp.h, C.waxDk)
      drawSeal(g, L.dStamp.x + 4, L.dStamp.y + 8, L.dStamp.w - 8)
    }

    // 제목
    drawStr(g, font, fit(font, m2.title, L.lw - 40), L.lx, d.y + 30, C.ink, false)
    fillRect(g, L.lx, d.y + 41, L.lw, 1, (0x666E6654 | 0))

    // 본문 (옅은 괘선 위에)
    var bodyTop = L.dBodyTop
    var bodyBottom = L.dBodyBottom
    var lineH = 10
    var ruleY = bodyTop + 8
    while (ruleY < bodyBottom - 2) {
      fillRect(g, L.lx, ruleY, L.lw, 1, (0x226E6654 | 0))
      ruleY += lineH
    }
    if (m2.body) {
      var lines = Mail.wrapText(m2.body, L.lw, function (s) { return strW(font, s) })
      var maxLines = Math.max(1, Math.floor((bodyBottom - bodyTop) / lineH))
      for (i = 0; i < lines.length && i < maxLines; i++) {
        drawStr(g, font, String(lines[i]), L.lx, bodyTop + i * lineH, C.inkSoft, false)
      }
      if (lines.length > maxLines) {
        drawStr(g, font, '…', L.lx, bodyTop + maxLines * lineH, C.inkFaint, false)
      }
    } else {
      drawStr(g, font, '(내용 없음)', L.lx, bodyTop, C.inkFaint, false)
    }

    // 첨부 칸 4
    drawStr(g, font, '첨부', L.lx, L.attachY - 10, C.inkFaint, false)
    for (i = 0; i < 4; i++) {
      var s = L.dSlots[i]
      var it = m2.items[i]
      var slotHov = hit(mx, my, s.x, s.y, s.w, s.h)
      var okTex = blitTex(g, (it && slotHov) ? 'slotSel' : 'slot', s.x, s.y, s.w, s.h)
      if (!okTex) {
        fillRect(g, s.x, s.y, s.w, s.h, C.slotBg)
        box(g, s.x, s.y, s.w, s.h, it ? C.gold : C.slotEdge)
      }
      if (it) {
        drawItemAt(g, it, s.x + s.w / 2, s.y + s.h / 2 - 1, 1)
        if (it.count > 1) drawCount(g, font, it.count, s.x + s.w - 1, s.y + s.h - 9)
        if (slotHov) st.hoverTip = tooltipFor(it, 0)
      }
    }
    // 첨부 요약
    var summary = ''
    if (m2.items.length > 0) {
      summary = displayName(m2.items[0]) + (m2.items.length > 1 ? ' 외 ' + (m2.items.length - 1) + '종' : '')
    }
    drawStr(g, font, fit(font, summary, L.lw - 102), L.dSummaryX, L.attachY + 7, C.inkSoft, false)

    // 금액
    var mny = L.dMoney
    if (m2.money > 0) {
      var mText = Mail.fmtMoney(m2.money) + '원'
      var mw = Math.max(64, Math.min(L.lw, strW(font, mText) + 30))
      var mOk = blitNine(g, 'chip', mny.x, mny.y, mw, mny.h, C9.chip)
      if (!mOk) {
        roundRect(g, mny.x, mny.y, mw, mny.h, 6, C.paperHi, C.line)
      }
      drawCoin(g, mny.x + 4, mny.y + 2, 10)
      drawStr(g, font, mText, mny.x + 17, mny.y + 3, m2.claimed ? C.inkFaint : C.ink, false)
    } else {
      drawStr(g, font, '동봉된 금액 없음', mny.x + 2, mny.y + 3, C.inkFaint, false)
    }

    // 단추 — 수령 / 삭제
    var canClaim = !m2.claimed && hasAttachOf(m2)
    var claimLabel = m2.claimed ? '수령 완료' : '수령하기'
    drawButton(g, font, L.dClaim, claimLabel, 'green', canClaim, hit(mx, my, L.dClaim.x, L.dClaim.y, L.dClaim.w, L.dClaim.h))
    if (canClaim) clicks.push({ x: L.dClaim.x, y: L.dClaim.y, w: L.dClaim.w, h: L.dClaim.h, kind: 'claim' })
    var armed = (st.delArmId === m2.id)
    drawButton(g, font, L.dDelete, armed ? '정말?' : '삭제', 'red', true, hit(mx, my, L.dDelete.x, L.dDelete.y, L.dDelete.w, L.dDelete.h))
    clicks.push({ x: L.dDelete.x, y: L.dDelete.y, w: L.dDelete.w, h: L.dDelete.h, kind: 'delete' })

    // 수령 완료 도장 — 받은 우편에만 편지지 오른쪽 아래에 찍힌다
    if (m2.claimed && hasAttachOf(m2)) {
      drawClaimStamp(g, font, d.x + d.w - 64, L.dBodyBottom - 56, 54)
    }

    // 봉인 도장 (편지지 오른쪽 아래 모서리)
    drawSeal(g, d.x + d.w - 18, d.y + d.h - 15, 8, 1)
  }

  // st.mails 길이 (그리기 편하게)
  function mailCountOf(st) {
    return st.mails ? st.mails.length : 0
  }

  // 툴팁 줄 — chosenCount > 0 이면 '수량 N개'를 그 값으로 (담아 둔 개수)
  function tooltipFor(it, chosenCount) {
    if (!it) return null
    var key = String(it.id || '') + '\u0001' + String(it.comps || '') + '\u0001' +
      String(it.grade || '') + '\u0001' + (it.enh || 0)
    var base = tipCache[key]
    if (!base) {
      base = []
      var st = null
      try { st = stackFor(it) } catch (eSt) { st = null }
      var name = displayName(it)
      base.push({ text: name, color: mixColor(Mail.gradeColorHi(it.grade), C.ink, 0.45) })
      var gname = Mail.gradeName(it.grade)
      if (gname || it.enh > 0) {
        var gtxt = (gname || '') + (it.enh > 0 ? ((gname ? ' · ' : '') + '강화 +' + it.enh) : '')
        var bonus = enhBonusText(it.id, it.enh)
        if (bonus) gtxt += ' (' + bonus + ')'
        base.push({ text: gtxt, color: mixColor(Mail.gradeColor(it.grade), C.ink, 0.35) })
      }
      appendRealTipLines(base, realTipLines(st), Mail.enchantLines(it.comps || ''), name)
      appendDurabilityLine(base, it, st)
      if (Object.keys(tipCache).length > 300) tipCache = {}
      tipCache[key] = base
    }
    var lines = base.slice()
    var cnt = Math.floor(Number(chosenCount) || 0)
    if (!(cnt > 0)) cnt = Math.floor(Number(it.count) || 0)
    if (cnt > 1) lines.push({ text: '수량 ' + cnt + '개', color: C.inkSoft })
    return { lines: lines }
  }

  // ══════════════════════════════════════════════════════════════
  // 12. 우편 쓰기
  // ══════════════════════════════════════════════════════════════
  function drawWrite(g, font, L, st, mx, my, clicks) {
    var i

    // ── 받는 사람 ─────────────────────────────────────────────
    var rp = L.wRecipPanel
    var pOk = blitNine(g, 'panel', rp.x, rp.y, rp.w, rp.h, C9.panel)
    if (!pOk) {
      vgrad(g, rp.x, rp.y, rp.w, rp.h, C.paperHi, C.paperDk)
      box(g, rp.x, rp.y, rp.w, rp.h, C.line)
    }
    drawStr(g, font, '받는 사람', rp.x + 8, rp.y + 5, C.goldHi, false)
    drawField(g, L.wToBox, false)
    fillRect(g, rp.x + 8, rp.y + 32, rp.w - 16, 1, (0x776E6654 | 0))
    drawStr(g, font, '아는 사람', rp.x + 8, rp.y + 35, C.inkSoft, false)

    for (i = 0; i < L.wPeopleRows; i++) {
      var idx = i + st.peopleScroll
      if (idx >= st.people.length) break
      var p = st.people[idx]
      var ry = L.wPeopleTop + i * L.wPeopleRowH
      var rx = L.wPeople.x
      var rw = L.wPeople.w
      var hov = hit(mx, my, rx, ry, rw, L.wPeopleRowH - 1)
      if (hov) {
        roundRect(g, rx, ry, rw, L.wPeopleRowH - 2, 4, (0x44FFF7E0 | 0), null)
      }
      if (p.online) {
        fillRect(g, rx + 3, ry + 6, 5, 5, C.sage)
        fillRect(g, rx + 4, ry + 7, 3, 3, C.sageHi)
      } else {
        fillRect(g, rx + 3, ry + 6, 5, 5, C.grayDk)
      }
      drawStr(g, font, fit(font, p.label || p.name, rw - 18), rx + 12, ry + 4, p.online ? C.ink : C.inkFaint, false)
      clicks.push({ x: rx, y: ry, w: rw, h: L.wPeopleRowH - 1, kind: 'person', name: p.label || p.name, ref: p.ref })
    }
    if (st.people.length === 0) {
      drawStr(g, font, '함께 접속한 사람이 없습니다', rp.x + 8, L.wPeopleTop + 4, C.inkFaint, false)
    }

    // ── 편지지 (제목·내용·미리보기) ───────────────────────────
    var lt = L.wLetter
    var lOk = blitNine(g, 'letter', lt.x, lt.y, lt.w, lt.h, C9.letter)
    if (!lOk) {
      vgrad(g, lt.x, lt.y, lt.w, lt.h, C.paperHi, C.paperDk)
      box(g, lt.x, lt.y, lt.w, lt.h, C.line)
    }
    drawStr(g, font, '제목', lt.x + 10, 71, C.inkFaint, false)
    drawField(g, L.wTitleBox, false)
    drawStr(g, font, '내용', lt.x + 10, 101, C.inkFaint, false)
    drawField(g, L.wBodyBox, false)
    drawStr(g, font, '편지지 미리보기', lt.x + 10, 131, C.inkFaint, false)
    fillRect(g, lt.x + 10, 141, lt.w - 20, 1, (0x556E6654 | 0))

    // 미리보기 — 입력한 내용이 편지지에 어떻게 보일지
    var pv = L.wPreview
    var pvRule = pv.y + 8
    while (pvRule < pv.y + pv.h - 2) {
      fillRect(g, pv.x, pvRule, pv.w, 1, (0x226E6654 | 0))
      pvRule += 10
    }
    var textVal = ''
    try { textVal = st.boxBody ? String(st.boxBody.getValue() || '') : st.bodyText } catch (eP) { textVal = '' }
    if (textVal) {
      var lines = Mail.wrapText(textVal, pv.w, function (s) { return strW(font, s) })
      var maxLines = Math.max(1, Math.floor(pv.h / 10))
      for (i = 0; i < lines.length && i < maxLines; i++) {
        drawStr(g, font, String(lines[i]), pv.x, pv.y + i * 10, C.inkSoft, false)
      }
    } else {
      drawStr(g, font, '여기에 쓴 내용이 편지지로 보입니다.', pv.x, pv.y, C.inkFaint, false)
      drawStr(g, font, '받는 사람을 고르고 제목을 적어 보세요.', pv.x, pv.y + 11, C.inkFaint, false)
    }
    // 봉인
    drawSeal(g, lt.x + lt.w - 28, lt.y + lt.h - 30, 18, 1)

    // ── 첨부 · 송금 · 발송 ────────────────────────────────────
    var ap = L.wAttachPanel
    var aOk = blitNine(g, 'panel', ap.x, ap.y, ap.w, ap.h, C9.panel)
    if (!aOk) {
      vgrad(g, ap.x, ap.y, ap.w, ap.h, C.paperHi, C.paperDk)
      box(g, ap.x, ap.y, ap.w, ap.h, C.line)
    }
    drawAttachPanel(g, font, L, st, mx, my, clicks, '첨부', '송금액', '발송하면 가방에서 빠집니다')

    var send = L.wSend
    drawButton(g, font, send, '발송', 'green', true, hit(mx, my, send.x, send.y, send.w, send.h))
    clicks.push({ x: send.x, y: send.y, w: send.w, h: send.h, kind: 'send' })
  }

  // 첨부 4칸 + 가방에서 고르기 + 금액칸 + 안내 (쓰기·관리 발송 공용)
  function drawAttachPanel(g, font, L, st, mx, my, clicks, headWord, moneyWord, noteLine) {
    var i
    var ap = L.wAttachPanel
    if (st.tab === TAB.ADMIN) {
      drawStr(g, font, '선물 ' + headWord + ' ' + st.adminAttach.length + '/' + CFG.MAX_ATTACH, ap.x + 7, ap.y + 5, C.goldHi, false)
    } else {
      drawStr(g, font, headWord + ' ' + st.attach.length + '/' + CFG.MAX_ATTACH, ap.x + 7, ap.y + 5, C.goldHi, false)
    }
    var isAdmin = (st.tab === TAB.ADMIN)
    var recs = isAdmin ? attachRecordsFor(st, st.adminAttach) : attachRecords(st)
    var counts = attachCounts(st)
    for (i = 0; i < 4; i++) {
      var s = L.wSlots[i]
      var it = recs[i]
      var hov = hit(mx, my, s.x, s.y, s.w, s.h)
      var okT = blitTex(g, (it && hov) ? 'slotSel' : 'slot', s.x, s.y, s.w, s.h)
      if (!okT) {
        fillRect(g, s.x, s.y, s.w, s.h, C.slotBg)
        box(g, s.x, s.y, s.w, s.h, it ? C.sage : C.slotEdge)
      }
      if (it) {
        // 담아 둔 개수 — 가방 칸 전체 수(it.count)가 아니다
        var putCount = chosenCountOf(counts, it.slot)
        if (putCount < 1) putCount = 1
        drawItemAt(g, it, s.x + s.w / 2, s.y + s.h / 2 - 1, 1)
        drawCount(g, font, putCount > 0 ? putCount : it.count, s.x + s.w - 1, s.y + s.h - 9)
        if (hov) st.hoverTip = tooltipFor(it, putCount)
        clicks.push({ x: s.x, y: s.y, w: s.w, h: s.h, kind: 'wslot', slot: it.slot })
      }
    }
    var pk = L.wPick
    drawButton(g, font, pk, '가방에서 고르기', 'gold', true, hit(mx, my, pk.x, pk.y, pk.w, pk.h))
    clicks.push({ x: pk.x, y: pk.y, w: pk.w, h: pk.h, kind: 'pickopen' })

    drawStr(g, font, moneyWord, ap.x + 7, L.wMoneyLabelY, C.inkSoft, false)
    drawField(g, L.wMoneyBox, false)
    drawCoin(g, L.wMoneyBox.x + L.wMoneyBox.w - 11, L.wMoneyBox.y + 2, 10)
    if (isAdmin) {
      drawStr(g, font, fit(font, '가방 차감 없음(복제)', ap.w - 12), ap.x + 7, L.aNote1Y, C.inkFaint, false)
      drawStr(g, font, fit(font, '계좌 차감 없음(서버)', ap.w - 12), ap.x + 7, L.aNote2Y, C.inkFaint, false)
    } else {
      var rawFeeMoney = String(st.boxMoney ? String(st.boxMoney.getValue() || '') : st.moneyText)
      var curAmt = Mail.parseMoney(rawFeeMoney)
      if (!(curAmt > 0)) curAmt = 0
      var curTransferFee = Mail.transferFeeOf(curAmt)
      var curTotalFee = Mail.mailFeeOf(curAmt)
      drawStr(g, font, fit(font, '기본 우편비 ' + Mail.fmtMoney(Mail.postageFeeOf()) + '원', ap.w - 12), ap.x + 7, L.wFeeY, C.inkFaint, false)
      drawStr(g, font, fit(font, '송금 수수료 ' + Mail.fmtMoney(curTransferFee) + '원', ap.w - 12), ap.x + 7, L.wFeeY2, C.inkFaint, false)
      drawStr(g, font, fit(font, '총 차감액 ' + Mail.fmtMoney(curAmt + curTotalFee) + '원', ap.w - 12), ap.x + 7, L.wTotalY, C.inkSoft, false)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 12-b. 관리 발송 (OP 전용) — 서버 전체 선물 / 고른 사람 선물
  // ══════════════════════════════════════════════════════════════
  function drawAdmin(g, font, L, st, mx, my, clicks) {
    var i

    // ── 받는 대상 ─────────────────────────────────────────────
    var rp = L.wRecipPanel
    var pOk = blitNine(g, 'panel', rp.x, rp.y, rp.w, rp.h, C9.panel)
    if (!pOk) {
      vgrad(g, rp.x, rp.y, rp.w, rp.h, C.paperHi, C.paperDk)
      box(g, rp.x, rp.y, rp.w, rp.h, C.line)
    }
    drawStr(g, font, '받는 대상', rp.x + 8, rp.y + 5, C.goldHi, false)
    drawStr(g, font, fit(font, pickSummary(st), rp.w - 16), rp.x + 8, rp.y + 16, C.ink, false)
    var offN = Math.max(0, st.adminCount - st.adminOnline)
    drawStr(g, font, fit(font, '온라인 ' + st.adminOnline + ' · 오프라인 ' + offN, rp.w - 16), rp.x + 8, rp.y + 27, C.inkSoft, false)
    fillRect(g, rp.x + 8, rp.y + 38, rp.w - 16, 1, (0x776E6654 | 0))

    // ── 전체 선택 / 선택 해제 ─────────────────────────────────
    var allOn = (st.adminList.length > 0 && pickCount(st) >= st.adminList.length)
    drawChip(g, font, L.aSelAll, '전체 선택', allOn, hit(mx, my, L.aSelAll.x, L.aSelAll.y, L.aSelAll.w, L.aSelAll.h))
    clicks.push({ x: L.aSelAll.x, y: L.aSelAll.y, w: L.aSelAll.w, h: L.aSelAll.h, kind: 'adminselall' })
    var noneOn = (pickCount(st) === 0)
    drawChip(g, font, L.aSelNone, '선택 해제', noneOn, hit(mx, my, L.aSelNone.x, L.aSelNone.y, L.aSelNone.w, L.aSelNone.h))
    clicks.push({ x: L.aSelNone.x, y: L.aSelNone.y, w: L.aSelNone.w, h: L.aSelNone.h, kind: 'adminselnone' })

    var maxA = Math.max(0, st.adminList.length - L.aListRows)
    if (st.adminScroll > maxA) st.adminScroll = maxA
    if (st.adminScroll < 0) st.adminScroll = 0
    for (i = 0; i < L.aListRows; i++) {
      var idx = i + st.adminScroll
      if (idx >= st.adminList.length) break
      var tg = st.adminList[idx]
      var ry = L.aListTop + i * L.aListRowH
      var rx = L.aList.x
      var rw = L.aList.w
      var hh = L.aListRowH - 1
      var picked = isPicked(st, tg.ref)
      var rowHov = hit(mx, my, rx, ry, rw, hh)
      if (picked) {
        roundRect(g, rx, ry, rw, hh, 4, (0x44506B3E | 0), null)
        fillRect(g, rx, ry + 1, 2, hh - 2, C.sage)
      }
      if (rowHov) fillRect(g, rx + 2, ry + 1, rw - 4, 1, picked ? (0x40FFF7E0 | 0) : (0x44FFF7E0 | 0))
      // 체크 상자
      var cbx = rx + 5
      var cby = ry + 3
      if (picked) {
        roundRect(g, cbx, cby, 10, 10, 2, C.sage, C.sageDk)
        // ✓ — 짧은 획을 이어 붙인 체크
        fillRect(g, cbx + 2, cby + 5, 2, 1, C.offwhite)
        fillRect(g, cbx + 3, cby + 6, 2, 1, C.offwhite)
        fillRect(g, cbx + 4, cby + 7, 2, 1, C.offwhite)
        fillRect(g, cbx + 5, cby + 6, 2, 1, C.offwhite)
        fillRect(g, cbx + 6, cby + 5, 2, 1, C.offwhite)
        fillRect(g, cbx + 7, cby + 4, 2, 1, C.offwhite)
      } else {
        roundRect(g, cbx, cby, 10, 10, 2, C.paperHi, C.slotEdge)
      }
      drawStr(g, font, fit(font, tg.label || tg.name, rw - 38), rx + 18, ry + 4, picked ? C.ink : C.inkFaint, false)
      // 접속 중 표시
      if (tg.online) {
        fillRect(g, rx + rw - 11, ry + 6, 5, 5, C.sage)
        fillRect(g, rx + rw - 10, ry + 7, 3, 3, C.sageHi)
      } else {
        fillRect(g, rx + rw - 11, ry + 6, 5, 5, C.grayDk)
      }
      clicks.push({ x: rx, y: ry, w: rw, h: hh, kind: 'admintarget', ref: String(tg.ref) })
    }
    if (st.adminList.length === 0) {
      drawStr(g, font, '대상이 없습니다', L.aList.x + 4, L.aListTop + 4, C.inkFaint, false)
    }
    if (st.adminList.length > L.aListRows) {
      var trackH = L.aList.h
      var thumbH = Math.max(10, Math.round(trackH * L.aListRows / Math.max(1, st.adminList.length)))
      var tRatio = maxA > 0 ? (st.adminScroll / maxA) : 0
      var thumbY = L.aList.y + Math.round((trackH - thumbH) * tRatio)
      var sbx = L.aList.x + L.aList.w - 2
      if (!blitTex(g, 'scroll', sbx, thumbY, 4, thumbH)) {
        fillRect(g, sbx, thumbY, 3, thumbH, C.brass)
      }
    }

    // ── 편지지 (보낸 사람 · 제목 · 내용 · 미리보기) ──────────────
    var lt = L.wLetter
    var lOk = blitNine(g, 'letter', lt.x, lt.y, lt.w, lt.h, C9.letter)
    if (!lOk) {
      vgrad(g, lt.x, lt.y, lt.w, lt.h, C.paperHi, C.paperDk)
      box(g, lt.x, lt.y, lt.w, lt.h, C.line)
    }
    drawStr(g, font, '보낸 사람', lt.x + 10, 71, C.inkFaint, false)
    drawField(g, L.aFromBox, false)
    var curFrom = ''
    try { curFrom = st.boxAdminFrom ? String(st.boxAdminFrom.getValue() || '') : String(st.adminFromText || '') } catch (eF) { curFrom = '' }
    var hovS = hit(mx, my, L.aFromServer.x, L.aFromServer.y, L.aFromServer.w, L.aFromServer.h)
    drawChip(g, font, L.aFromServer, '서버', curFrom === '서버', hovS)
    clicks.push({ x: L.aFromServer.x, y: L.aFromServer.y, w: L.aFromServer.w, h: L.aFromServer.h, kind: 'adminfrom', label: 'server' })
    var hovA = hit(mx, my, L.aFromAdmin.x, L.aFromAdmin.y, L.aFromAdmin.w, L.aFromAdmin.h)
    drawChip(g, font, L.aFromAdmin, '관리자', curFrom === '관리자', hovA)
    clicks.push({ x: L.aFromAdmin.x, y: L.aFromAdmin.y, w: L.aFromAdmin.w, h: L.aFromAdmin.h, kind: 'adminfrom', label: 'admin' })
    drawStr(g, font, '제목', lt.x + 10, L.aTitleLabelY, C.inkFaint, false)
    drawField(g, L.aTitleBox, false)
    drawStr(g, font, '내용', lt.x + 10, L.aBodyLabelY, C.inkFaint, false)
    drawField(g, L.aBodyBox, false)
    drawStr(g, font, '편지지 미리보기', lt.x + 10, L.aPrevLabelY, C.inkFaint, false)
    fillRect(g, lt.x + 10, 188, lt.w - 20, 1, (0x556E6654 | 0))

    var pv = L.aPreview
    var pvRule = pv.y + 8
    while (pvRule < pv.y + pv.h - 2) {
      fillRect(g, pv.x, pvRule, pv.w, 1, (0x226E6654 | 0))
      pvRule += 10
    }
    var bodyVal = ''
    try { bodyVal = st.boxAdminBody ? String(st.boxAdminBody.getValue() || '') : st.adminBodyText } catch (eB) { bodyVal = '' }
    if (bodyVal) {
      var lines = Mail.wrapText(bodyVal, pv.w, function (s) { return strW(font, s) })
      var maxLines = Math.max(1, Math.floor(pv.h / 10))
      for (i = 0; i < lines.length && i < maxLines; i++) {
        drawStr(g, font, String(lines[i]), pv.x, pv.y + i * 10, C.inkSoft, false)
      }
    } else {
      drawStr(g, font, '전체 선물 편지입니다.', pv.x, pv.y, C.inkFaint, false)
      drawStr(g, font, '가방·계좌 차감 없음', pv.x, pv.y + 11, C.inkFaint, false)
    }
    drawSeal(g, lt.x + lt.w - 26, lt.y + lt.h - 30, 16, 1)

    // ── 선물 첨부 · 동봉 금액 · 전체 발송 ─────────────────────────
    var ap = L.wAttachPanel
    var aOk = blitNine(g, 'panel', ap.x, ap.y, ap.w, ap.h, C9.panel)
    if (!aOk) {
      vgrad(g, ap.x, ap.y, ap.w, ap.h, C.paperHi, C.paperDk)
      box(g, ap.x, ap.y, ap.w, ap.h, C.line)
    }
    drawAttachPanel(g, font, L, st, mx, my, clicks, '첨부', '동봉 금액', '')

    var send = L.aSend
    var canSend = (pickCount(st) > 0)
    drawButton(g, font, send, pickLabel(st), canSend ? 'green' : 'off', canSend,
      canSend && hit(mx, my, send.x, send.y, send.w, send.h))
    if (canSend) clicks.push({ x: send.x, y: send.y, w: send.w, h: send.h, kind: 'adminsend' })
  }

  // ══════════════════════════════════════════════════════════════
  // 12-c. (OP) 공지·보상 단체 발송 · 템플릿
  //   왼쪽: 템플릿(기본 프리셋 3종 + OP 저장) · 가운데: 편지지 · 오른쪽: 대상·금액·확인 발송
  // ══════════════════════════════════════════════════════════════
  function drawBulk(g, font, L, st, mx, my, clicks) {
    var i
    var v = bulkLiveValues(st)
    // 확인 토큰은 입력이 바뀌거나 60초가 지나면 무효 (서버도 같은 내용일 때만 받는다)
    if (st.bulkConfirm) {
      if (!st.bulkConfirmFp || st.bulkConfirmFp !== v.fp || (nowMs() - st.bulkConfirmAt) > 60000) {
        st.bulkConfirm = ''
        st.bulkSummary = ''
        st.bulkConfirmFp = ''
      }
    }
    var armed = !!st.bulkConfirm && st.bulkConfirmFp === v.fp

    // ── 템플릿 목록 ──────────────────────────────────────────────
    var tp = L.bTplPanel
    var tpOk = blitNine(g, 'panel', tp.x, tp.y, tp.w, tp.h, C9.panel)
    if (!tpOk) {
      vgrad(g, tp.x, tp.y, tp.w, tp.h, C.paperHi, C.paperDk)
      box(g, tp.x, tp.y, tp.w, tp.h, C.line)
    }
    drawStr(g, font, '템플릿', tp.x + 8, L.bTplHeadY, C.goldHi, false)
    drawRight(g, font, st.bulkTpls.length + '개', tp.x + tp.w - 8, L.bTplHeadY, C.inkSoft, false)
    drawStr(g, font, '골라서 불러오기', tp.x + 8, L.bTplSubY, C.inkFaint, false)
    fillRect(g, tp.x + 8, L.bTplLineY, tp.w - 16, 1, (0x776E6654 | 0))

    var tpls = st.bulkTpls || []
    var maxT = Math.max(0, tpls.length - L.bTplRows)
    if (st.bulkTplScroll > maxT) st.bulkTplScroll = maxT
    if (st.bulkTplScroll < 0) st.bulkTplScroll = 0
    for (i = 0; i < L.bTplRows; i++) {
      var tidx = i + st.bulkTplScroll
      if (tidx >= tpls.length) break
      var tt = tpls[tidx]
      var ry = L.bTplTop + i * L.bTplRowH
      var rx = L.bTplList.x
      var rw = L.bTplList.w
      var hh = L.bTplRowH - 1
      var on = (tt.id === st.bulkTplSel)
      var hov = hit(mx, my, rx, ry, rw, hh)
      if (on) {
        roundRect(g, rx, ry, rw, hh, 4, (0x44506B3E | 0), null)
        fillRect(g, rx, ry + 1, 2, hh - 2, C.sage)
      } else if (hov) {
        fillRect(g, rx + 2, ry + 1, rw - 4, 1, (0x44FFF7E0 | 0))
      }
      gemDot(g, rx + 8, ry + 7, 2, tt.preset ? C.gold : C.sage)
      drawStr(g, font, fit(font, tt.name, rw - 40), rx + 15, ry + 4, on ? C.ink : (tt.preset ? C.inkSoft : C.ink), false)
      drawRight(g, font, tt.preset ? '기본' : '내 것', rx + rw - 6, ry + 4, tt.preset ? C.goldLo : C.sageDk, false)
      clicks.push({ x: rx, y: ry, w: rw, h: hh, kind: 'bulktpl', id: String(tt.id) })
    }
    if (tpls.length === 0) {
      drawStr(g, font, '템플릿이 없습니다', L.bTplList.x + 6, L.bTplTop + 6, C.inkFaint, false)
      drawStr(g, font, 'OP 화면을 새로 열어 주세요', L.bTplList.x + 6, L.bTplTop + 18, C.inkFaint, false)
    }
    if (tpls.length > L.bTplRows) {
      var trackT = L.bTplList.h
      var thumbT = Math.max(10, Math.round(trackT * L.bTplRows / Math.max(1, tpls.length)))
      var ratioT = maxT > 0 ? (st.bulkTplScroll / maxT) : 0
      var thumbTY = L.bTplList.y + Math.round((trackT - thumbT) * ratioT)
      var sbxT = L.bTplList.x + L.bTplList.w - 2
      if (!blitTex(g, 'scroll', sbxT, thumbTY, 4, thumbT)) fillRect(g, sbxT, thumbTY, 3, thumbT, C.brass)
    }

    // 템플릿 저장 / 삭제
    var selTpl = bulkFindTpl(st, st.bulkTplSel)
    var canDelTpl = !!(selTpl && !selTpl.preset)
    var hovSave = hit(mx, my, L.bTplSave.x, L.bTplSave.y, L.bTplSave.w, L.bTplSave.h)
    drawButton(g, font, L.bTplSave, '템플릿 저장', 'gold', true, hovSave)
    clicks.push({ x: L.bTplSave.x, y: L.bTplSave.y, w: L.bTplSave.w, h: L.bTplSave.h, kind: 'bulktplsave' })
    var hovDel = hit(mx, my, L.bTplDel.x, L.bTplDel.y, L.bTplDel.w, L.bTplDel.h)
    drawButton(g, font, L.bTplDel, '삭제', canDelTpl ? 'red' : 'off', canDelTpl, canDelTpl && hovDel)
    clicks.push({ x: L.bTplDel.x, y: L.bTplDel.y, w: L.bTplDel.w, h: L.bTplDel.h, kind: 'bulktpldel' })

    // ── 편지지 (보낸 사람 · 제목 · 내용 · 미리보기) ──────────────
    var lt = L.bLetter
    var lOk = blitNine(g, 'letter', lt.x, lt.y, lt.w, lt.h, C9.letter)
    if (!lOk) {
      vgrad(g, lt.x, lt.y, lt.w, lt.h, C.paperHi, C.paperDk)
      box(g, lt.x, lt.y, lt.w, lt.h, C.line)
    }
    drawStr(g, font, '보낸 사람', lt.x + 10, 71, C.inkFaint, false)
    drawField(g, L.bFromBox, false)
    var curFrom = Mail.trimStr(Mail.oneLine(v.from)) || '서버'
    var hovBS = hit(mx, my, L.bFromServer.x, L.bFromServer.y, L.bFromServer.w, L.bFromServer.h)
    drawChip(g, font, L.bFromServer, '서버', curFrom === '서버', hovBS)
    clicks.push({ x: L.bFromServer.x, y: L.bFromServer.y, w: L.bFromServer.w, h: L.bFromServer.h, kind: 'bulkfrom', label: 'server' })
    var hovBA = hit(mx, my, L.bFromAdmin.x, L.bFromAdmin.y, L.bFromAdmin.w, L.bFromAdmin.h)
    drawChip(g, font, L.bFromAdmin, '관리자', curFrom === '관리자', hovBA)
    clicks.push({ x: L.bFromAdmin.x, y: L.bFromAdmin.y, w: L.bFromAdmin.w, h: L.bFromAdmin.h, kind: 'bulkfrom', label: 'admin' })
    drawStr(g, font, '제목', lt.x + 10, 118, C.inkFaint, false)
    drawField(g, L.bTitleBox, false)
    drawStr(g, font, '내용', lt.x + 10, 147, C.inkFaint, false)
    drawField(g, L.bBodyBox, false)
    drawStr(g, font, '편지지 미리보기', lt.x + 10, 177, C.inkFaint, false)
    fillRect(g, lt.x + 10, 187, lt.w - 20, 1, (0x556E6654 | 0))

    var pv = L.bPreview
    var pvRule = pv.y + 8
    while (pvRule < pv.y + pv.h - 2) {
      fillRect(g, pv.x, pvRule, pv.w, 1, (0x226E6654 | 0))
      pvRule += 10
    }
    if (v.title) drawStr(g, font, fit(font, v.title, pv.w), pv.x, pv.y + 1, C.ink, false)
    else drawStr(g, font, '제목을 적어 주세요', pv.x, pv.y + 1, C.inkFaint, false)
    if (v.body) {
      var lines = Mail.wrapText(v.body, pv.w, function (s) { return strW(font, s) })
      var maxLines = Math.max(1, Math.floor(pv.h / 10)) - (v.title ? 1 : 0)
      for (i = 0; i < lines.length && i < maxLines; i++) {
        drawStr(g, font, String(lines[i]), pv.x, pv.y + 12 + i * 10, C.inkSoft, false)
      }
    } else if (v.title) {
      drawStr(g, font, '내용을 적어 주세요', pv.x, pv.y + 12, C.inkFaint, false)
    }

    // ── 발송 대상 · 금액 · 확인 발송 ────────────────────────────
    var sp = L.bSide
    var spOk = blitNine(g, 'panel', sp.x, sp.y, sp.w, sp.h, C9.panel)
    if (!spOk) {
      vgrad(g, sp.x, sp.y, sp.w, sp.h, C.paperHi, C.paperDk)
      box(g, sp.x, sp.y, sp.w, sp.h, C.line)
    }
    drawStr(g, font, '발송 대상', sp.x + 6, 71, C.goldHi, false)
    var modeRects = [L.bModeAll, L.bModeOnline, L.bModeNames]
    for (i = 0; i < BULK_MODES.length; i++) {
      var mr = modeRects[i]
      var mOn = (v.mode === BULK_MODES[i].id)
      drawChip(g, font, mr, BULK_MODES[i].label, mOn, hit(mx, my, mr.x, mr.y, mr.w, mr.h))
      clicks.push({ x: mr.x, y: mr.y, w: mr.w, h: mr.h, kind: 'bulkmode', mode: BULK_MODES[i].id })
    }
    drawField(g, L.bNamesBox, false)
    if (!String(v.names || '').length) {
      drawStr(g, font, '닉네임1, 닉네임2', L.bNamesBox.x + 4, L.bNamesBox.y + 3, C.inkFaint, false)
    }
    drawStr(g, font, '대상 ' + v.count + '명', sp.x + 6, 156, C.ink, false)
    drawStr(g, font, '1인당 금액 (원)', sp.x + 6, 168, C.inkFaint, false)
    drawField(g, L.bMoneyBox, false)
    var overEach = (v.money > CFG.ADMIN_MAX_MONEY_EACH)
    var overTotal = (v.money > 0 && v.count > 0 && v.money * v.count > CFG.ADMIN_MAX_MONEY_TOTAL)
    var totCol = overTotal ? C.redHi : C.goldHi
    drawStr(g, font, fit(font, '총 ' + Mail.fmtMoney(v.total) + '원', sp.w - 12), sp.x + 6, 196, totCol, false)
    drawStr(g, font, '가방·계좌 차감 없음', sp.x + 6, 207, C.inkFaint, false)
    if (overEach) drawStr(g, font, fit(font, '1인당 상한 초과', sp.w - 12), sp.x + 6, 218, C.redHi, false)
    else if (overTotal) drawStr(g, font, fit(font, '총 상한 초과', sp.w - 12), sp.x + 6, 218, C.redHi, false)
    else if (armed) drawStr(g, font, fit(font, '확인 대기 · 다시 누르면 발송', sp.w - 12), sp.x + 6, 218, C.waxHi, false)
    else if (v.count <= 0) drawStr(g, font, fit(font, '대상 없음', sp.w - 12), sp.x + 6, 218, C.inkFaint, false)
    else drawStr(g, font, fit(font, '2단계 확인 후 발송', sp.w - 12), sp.x + 6, 218, C.inkFaint, false)

    var send = L.bSend
    var canSend = (v.count > 0 && !overEach && !overTotal)
    var sendLabel = armed ? ('확인 발송 (' + v.count + '명)') : '발송 확인'
    drawButton(g, font, send, sendLabel, armed ? 'green' : 'gold', canSend, canSend && hit(mx, my, send.x, send.y, send.w, send.h))
    clicks.push({ x: send.x, y: send.y, w: send.w, h: send.h, kind: 'bulksend', enabled: canSend ? 1 : 0 })
  }

  // ══════════════════════════════════════════════════════════════
  // 13. 가방에서 첨부 고르기 (모달)
  // ══════════════════════════════════════════════════════════════
  function drawPicker(g, font, L, st, mx, my, clicks) {
    var P = L.picker
    // 고르기 창 전체를 맨 위 레이어(Z=400 · 깊이 검사 끔)에 그린다 — 뒤 화면 아이콘의 깊이에 가리지 않게
    var layer = beginTopLayer(g, 400)
    try {
      fillRect(g, L.cover.x, L.cover.y, L.cover.w, L.cover.h, (0x66000000 | 0))
      shadowRect(g, P.x, P.y, P.w, P.h)
      var wOk = blitNine(g, 'window', P.x, P.y, P.w, P.h, C9.window)
      if (!wOk) {
        vgrad(g, P.x, P.y, P.w, P.h, C.paperHi, C.paperDk)
        box(g, P.x, P.y, P.w, P.h, C.edgeDark)
      }
      // 모달 빈 곳 클릭이 아래 화면 버튼으로 새지 않게 먼저 막는다 (칸 클릭이 뒤에 쌓여 우선)
      clicks.push({ x: P.x, y: P.y, w: P.w, h: P.h, kind: 'pickblock' })
      drawStr(g, font, '가방에서 첨부 고르기', P.x + 11, P.y + 9, C.goldHi, false)
      var adminPick = (st.tab === TAB.ADMIN)
      var pickList = attachList(st)
      drawRight(g, font, pickList.length + ' / ' + CFG.MAX_ATTACH, P.close.x - 5, P.y + 9, C.inkSoft, false)
      if (!blitTex(g, 'close', P.close.x, P.close.y, P.close.w, P.close.h)) {
        roundRect(g, P.close.x, P.close.y, P.close.w, P.close.h, 4, C.paperHi, C.line)
        drawCenter(g, font, 'X', P.close.x + P.close.w / 2, P.close.y + 4, C.redHi, false)
      }
      clicks.push({ x: P.close.x, y: P.close.y, w: P.close.w, h: P.close.h, kind: 'pickclose' })

      // 그리드 바탕 — 창 안쪽에 딱 맞는 홈 판 (9열×4행 = 인벤토리 크기)
      fillRect(g, P.gridX - 4, P.gridY - 4, P.gridW + 8, P.gridH + 8, (0x336E6654 | 0))
      box(g, P.gridX - 4, P.gridY - 4, P.gridW + 8, P.gridH + 8, C.line)

      if (!st.inv) st.inv = []
      var maxScroll = Math.max(0, st.inv.length - P.cols * P.rows)
      st.pickScroll = clampInt(st.pickScroll, 0, maxScroll)
      // 개수 선택 창이 떠 있는 동안에는 뒤쪽 가방 칸 호버/툴팁이 관통하지 않게 막는다
      var countOpen = !!st.countPick
      var counts = attachCounts(st)
      var i
      for (i = 0; i < P.cols * P.rows; i++) {
        var idx = i + st.pickScroll
        var cx = P.gridX + (i % P.cols) * P.cell
        var cy = P.gridY + Math.floor(i / P.cols) * P.cell
        var r = { x: cx + 1, y: cy + 1, w: P.cell - 2, h: P.cell - 2 }
        var it = (idx < st.inv.length) ? st.inv[idx] : null
        if (!it || !it.id) {
          // 빈 칸 — 들어간 홈
          fillRect(g, r.x, r.y, r.w, r.h, (0x226E6654 | 0))
          box(g, r.x, r.y, r.w, r.h, (0x556E6654 | 0))
          continue
        }
        var chosen = false
        for (var q = 0; q < pickList.length; q++) {
          if (pickList[q] === it.slot) { chosen = true; break }
        }
        var hov = !countOpen && hit(mx, my, r.x, r.y, r.w, r.h)
        var okT = blitTex(g, chosen || hov ? 'slotSel' : 'slot', r.x, r.y, r.w, r.h)
        if (!okT) {
          fillRect(g, r.x, r.y, r.w, r.h, C.slotBg)
          box(g, r.x, r.y, r.w, r.h, chosen ? C.sage : C.slotEdge)
        }
        drawItemAt(g, it, r.x + r.w / 2, r.y + r.h / 2 - 1, 1)
        var putN = chosenCountOf(counts, it.slot)
        var showCount = chosen ? (putN > 0 ? putN : it.count) : it.count
        if (showCount > 1 || chosen) drawCount(g, font, showCount, r.x + r.w - 1, r.y + r.h - 9)
        if (chosen) box(g, r.x, r.y, r.w, r.h, C.sage)
        if (hov) st.hoverTip = tooltipFor(it, chosen ? putN : 0)
        clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, kind: 'invslot', slot: it.slot })
      }
      if (st.inv.length === 0) {
        drawCenter(g, font, '가방이 비어 있습니다', P.x + P.w / 2, P.gridY + Math.floor(P.gridH / 2) - 4, C.inkSoft, false)
      }
      var pickHint = adminPick ? '아이템을 누르면 개수를 정해 선물에 담깁니다 (가방 차감 없음)' : '아이템을 누르면 개수를 정해 첨부에 담깁니다'
      if (maxScroll > 0) {
        var pageNow = Math.floor(st.pickScroll / P.cols) + 1
        var pageAll = Math.floor(maxScroll / P.cols) + 1
        pickHint += ' · 휠로 넘기기 ' + pageNow + '/' + pageAll
      }
      drawStr(g, font, fit(font, pickHint, P.w - 22), P.x + 11, P.y + P.h - 13, C.inkFaint, false)
    } finally {
      endTopLayer(g, layer)
    }
  }

  // 개수 고르기 창 — 아이템을 누른 뒤 개수를 정한다 (새로 고르면 1개로 시작)
  function drawCountPick(g, font, L, st, mx, my, clicks) {
    var cp = st.countPick
    if (!cp) return
    var R = L.cp
    var w = R.w
    var h = R.h
    var x = R.x
    var y = R.y
    // 가방 아이콘·고르기 창(400 · 안쪽 숫자/내구도 바 700)보다 위인 Z=1000 · 깊이 검사 끔으로 그린다
    var layer = beginTopLayer(g, 1000)
    try {
      fillRect(g, L.cover.x, L.cover.y, L.cover.w, L.cover.h, (0x55000000 | 0))
      clicks.push({ x: L.cover.x, y: L.cover.y, w: L.cover.w, h: L.cover.h, kind: 'countblock' })
      shadowRect(g, x, y, w, h)
      if (!blitNine(g, 'window', x, y, w, h, C9.window)) {
        vgrad(g, x, y, w, h, C.paperHi, C.paperDk)
        box(g, x, y, w, h, C.edgeDark)
      }
      drawCenter(g, font, fit(font, cp.name || '아이템', w - 26), x + w / 2, y + 9, C.goldHi, false)
      drawCenter(g, font, cp.cur + ' / ' + cp.max + '개', x + w / 2, y + 24, C.ink, false)
      var btns = [
        { label: '-10', kind: 'countadj', amount: -10 }, { label: '-1', kind: 'countadj', amount: -1 },
        { label: '+1', kind: 'countadj', amount: 1 }, { label: '+10', kind: 'countadj', amount: 10 },
        { label: '최대', kind: 'countall', amount: 0 }
      ]
      var bw = 34
      var bx = x + Math.floor((w - (bw * 5 + 16)) / 2)
      for (var i = 0; i < btns.length; i++) {
        var r = { x: bx + i * (bw + 4), y: y + 40, w: bw, h: 16 }
        var onAll = (i === 4) && cp.cur >= cp.max
        drawChip(g, font, r, btns[i].label, onAll, hit(mx, my, r.x, r.y, r.w, r.h))
        clicks.push({ x: r.x, y: r.y, w: r.w, h: r.h, kind: btns[i].kind, amount: btns[i].amount })
      }
      var okR = { x: x + w - 10 - 48, y: y + h - 24, w: 48, h: 16 }
      drawButton(g, font, okR, '확인', 'green', true, hit(mx, my, okR.x, okR.y, okR.w, okR.h))
      clicks.push({ x: okR.x, y: okR.y, w: okR.w, h: okR.h, kind: 'countok' })
      var caR = { x: okR.x - 4 - 48, y: y + h - 24, w: 48, h: 16 }
      drawChip(g, font, caR, '취소', false, hit(mx, my, caR.x, caR.y, caR.w, caR.h))
      clicks.push({ x: caR.x, y: caR.y, w: caR.w, h: caR.h, kind: 'countcancel' })
      if (cp.wasChosen) {
        var rmR = { x: x + 10, y: y + h - 24, w: 48, h: 16 }
        drawChip(g, font, rmR, '빼기', false, hit(mx, my, rmR.x, rmR.y, rmR.w, rmR.h))
        clicks.push({ x: rmR.x, y: rmR.y, w: rmR.w, h: rmR.h, kind: 'countremove' })
      }
    } finally {
      endTopLayer(g, layer)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 14. 툴팁
  // ══════════════════════════════════════════════════════════════
  function drawTooltip(g, font, L, mx, my, tip, pt) {
    if (!g || !font || !tip) return
    var lines = tip.lines
    if (!lines || lines.length === 0) return
    if (!isFinite(mx)) mx = 0
    if (!isFinite(my)) my = 0
    var i
    var maxW = 0
    var boxH = 6
    for (i = 0; i < lines.length; i++) {
      if (!lines[i]) continue
      var w = strW(font, lines[i].text)
      if (lines[i].bar !== undefined && w < 96) w = 96
      if (w > maxW) maxW = w
      boxH += lines[i].spacer ? 5 : 11
      if (lines[i].bar !== undefined) boxH += 5
    }
    var boxW = Math.min(maxW + 10, DW - 8)
    if (boxH > DH - 4) boxH = DH - 4
    var tx = mx + 8
    var ty = my - 6
    if (tx + boxW > DW - 2) tx = mx - boxW - 8
    if (ty + boxH > DH - 2) ty = DH - 2 - boxH
    if (tx < 2) tx = 2
    if (ty < 2) ty = 2
    // 아이템 아이콘·입력칸·개수 배지·모달(400/1000)보다 위에 뜨도록 Z=1500 + 깊이 검사 끔
    var layer = beginTopLayer(g, 1500)
    try {
      fillRect(g, tx - 1, ty - 1, boxW + 2, boxH + 2, (0x66000000 | 0))
      vgrad(g, tx, ty, boxW, boxH, C.offwhite, C.paperHi)
      box(g, tx, ty, boxW, boxH, C.edgeDark)
      var ly = ty + 4
      for (i = 0; i < lines.length; i++) {
        if (!lines[i]) continue
        if (ly + 9 > ty + boxH - 2) break
        if (lines[i].spacer) { ly += 5; continue }
        drawStr(g, font, fit(font, String(lines[i].text || ''), boxW - 10),
          tx + 5, ly, (lines[i].color | 0), false)
        ly += 11
        if (lines[i].bar !== undefined) {
          var bw = boxW - 10
          fillRect(g, tx + 5, ly - 3, bw, 3, (0xFF453D2B | 0))
          fillRect(g, tx + 5, ly - 3, Math.max(1, Math.round(bw * lines[i].bar)), 3,
            durColorOf(lines[i].bar))
          ly += 5
        }
      }
    } catch (e) {} finally {
      endTopLayer(g, layer)
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 15. 패킷
  // ══════════════════════════════════════════════════════════════
  function openMail(st) {
    var scr = openMailScreen(st)
    try { mc.setScreen(scr) } catch (e) {}
    activeMail = scr
    playSfxSet('open')
  }

  NetworkEvents.dataReceived(CH.STATE, event => safe('state', () => {
    var d = event.data
    var kind = dataStr(d, 'kind')
    if (activeMail && mc.screen === activeMail) {
      var st = activeMail.__mailState
      if (!st) return
      var before = st.mailCount
      var prevMsg = st.msg
      applyState(st, d)
      if (kind === 'admin' && st.isOp) {
        // '/우편함 관리' — 관리 발송 탭으로 연다
        st.tab = TAB.ADMIN
        st.picker = false
      }
      if (!st.isOp && (st.tab === TAB.ADMIN || st.tab === TAB_BULK)) st.tab = TAB.INBOX
      // 수령 결과에 맞는 효과음 (성공/실패) — 일괄 수령 응답은 결과 플래그로 고른다
      if (st.claimJust) {
        st.claimJust = false
        if (st.claimOk) playSfxSet('receive')
        else playSfxSet('error')
      } else if (st.msg && st.msg !== prevMsg) {
        if (st.msg.indexOf('받았습니다') >= 0) playSfxSet('receive')
        else if (st.msg.indexOf('부족') >= 0 || st.msg.indexOf('못') >= 0 || st.msg.indexOf('없') >= 0) playSfxSet('error')
      }
      if (st.adminOk) {
        st.adminOk = false
        st.adminIdem = ''
        st.adminConfirm = ''
        // 전체 발송 성공 — 보낸 사람 표기는 남기고 나머지 입력을 비운다 (관리 탭 유지)
        st.adminAttach = []
        st.adminAttachCounts = {}
        st.countPick = null
        st.adminMoneyText = '0'
        st.adminTitleText = ''
        st.adminBodyText = ''
        if (st.boxAdminTitle) { try { st.boxAdminTitle.setValue('') } catch (eAT) {} }
        if (st.boxAdminBody) { try { st.boxAdminBody.setValue('') } catch (eAB) {} }
        if (st.boxAdminMoney) { try { st.boxAdminMoney.setValue('0') } catch (eAM) {} }
        st.picker = false
        playSfxSet('send')
      }
      if (st.bulkOk) {
        st.bulkOk = false
        st.bulkIdem = ''
        st.bulkConfirm = ''
        st.bulkSummary = ''
        st.bulkConfirmFp = ''
        st.bulkPendingFp = ''
        st.bulkDelArm = ''
        // 단체 발송 성공 — 보낸 사람·대상 방식은 남기고 제목·내용·금액을 비운다
        st.bulkTitleText = ''
        st.bulkBodyText = ''
        st.bulkMoneyText = '0'
        if (st.boxBulkTitle) { try { st.boxBulkTitle.setValue('') } catch (eBT) {} }
        if (st.boxBulkBody) { try { st.boxBulkBody.setValue('') } catch (eBB) {} }
        if (st.boxBulkMoney) { try { st.boxBulkMoney.setValue('0') } catch (eBM) {} }
        st.picker = false
        playSfxSet('send')
      }
      if (st.sentOk) {
        st.sentOk = false
        st.sendReqId = ''
        st.toRef = ''
        st.toRefName = ''
        // 보낸 편지는 받은함에서 확인하도록
        st.attach = []
        st.attachCounts = {}
        st.countPick = null
        st.moneyText = '0'
        st.titleText = ''
        st.bodyText = ''
        if (st.boxTitle) { try { st.boxTitle.setValue('') } catch (eT) {} }
        if (st.boxBody) { try { st.boxBody.setValue('') } catch (eB) {} }
        if (st.boxMoney) { try { st.boxMoney.setValue('0') } catch (eM) {} }
        st.tab = TAB.INBOX
        st.picker = false
        st.selId = st.mails.length > 0 ? st.mails[0].id : ''   // 목록은 최신순
        playSfxSet('send')
      }
      if (st.mailCount > before && before > 0) playSfxSet('newmail')
      if (activeMail.__mailSync) { try { activeMail.__mailSync() } catch (eSync) {} }
      return
    }
    if (kind === 'end') return
    // 방금 ESC로 닫았으면 늦게 도착한 상태 패킷으로 다시 열지 않는다
    if ((nowMs() - lastClosedAt) < 900) return
    var st2 = newState()
    applyState(st2, d)
    st2.openedAt = nowMs()
    st2.sentOk = false
    st2.adminOk = false
    st2.bulkOk = false
    if (kind === 'admin' && st2.isOp) st2.tab = TAB.ADMIN
    openMail(st2)
  }))

  NetworkEvents.dataReceived(CH.NEWS, event => safe('news', () => {
    playSfxSet('newmail')
  }))

  // 화면을 열어 둔 동안 가방·우편이 바뀌면 주기적으로 새로 받는다 (4초)
  var refreshCounter = 0
  ClientEvents.tick(event => {
    refreshCounter++
    if (refreshCounter % 80 !== 0) return
    if (!activeMail || mc.screen !== activeMail) return
    var st = null
    try { st = activeMail.__mailState } catch (e) { st = null }
    if (!st) return
    sendAct({ act: ACT.REFRESH })
  })

  // QA·다른 화면에서 배치를 확인할 수 있게 열어 둔다
  Mail.cli.layoutOf = layoutOf
  Mail.cli.openScreen = openMail
  Mail.cli.state = function () { return activeMail ? activeMail.__mailState : null }
  Mail.cli.newState = newState
  Mail.cli.applyState = applyState
  Mail.cli.version = Mail.VERSION
  // 관리 발송 대상 선택 도구 (QA·다른 화면에서 확인)
  Mail.cli.pickCount = pickCount
  Mail.cli.isPicked = isPicked
  Mail.cli.togglePick = togglePick
  Mail.cli.pickAll = pickAllTargets
  Mail.cli.pickNone = pickNoTargets
  Mail.cli.pickSummary = pickSummary
  Mail.cli.pickLabel = pickLabel
  Mail.cli.personLabel = personLabel
  Mail.cli.clicks = function () { return (activeMail && activeMail.__clicks) ? activeMail.__clicks : [] }
  Mail.cli.design = { w: DW, h: DH, winX: WINX, winY: WINY, winW: WINW, winH: WINH }
  // 받은함 필터 · 일괄 수령 도우미 (QA·다른 화면에서 확인)
  Mail.cli.filters = FILTERS
  Mail.cli.matchesFilter = matchesFilter
  Mail.cli.filteredMails = filteredMails
  Mail.cli.filterRects = filterRects
  Mail.cli.claimableCount = claimableCount
  Mail.cli.hasAttachOf = hasAttachOf
  Mail.cli.isSystemMail = isSystemMail
  // (OP) 단체 발송 · 템플릿 도우미
  Mail.cli.TAB_BULK = TAB_BULK
  Mail.cli.bulkModes = BULK_MODES
  Mail.cli.splitBulkNames = splitBulkNames
  Mail.cli.bulkTargetCount = bulkTargetCount
  Mail.cli.bulkLiveValues = bulkLiveValues
  Mail.cli.decodeBulkTemplates = decodeBulkTemplates

  console.info('[우편함] 클라이언트 v1 준비 완료 — 인벤토리 9탭 일체형 · 다크 베이지 & 올리브')
})()
