// kubejs/client_scripts/MoneyHud_Client_v1.js
// 💰 우하단 실시간 돈 잔액 HUD — 클라이언트 전용 (v1 · 2026-12-23)
//
//   형락님 요청: "오른쪽 제일아래에 돈 떠있는 UI 만들어줘"
//   + "생활월드에서만 뜨게" → kubejs:rrpg 차원에서는 숨기고 생활 월드에서만 보인다.
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 화면 오른쪽 맨 아래(오른쪽 여백 8px · 아래 여백 8px)에 현재 '원' 잔액을
//     5번 울트라 미니멀 클린(노 프레임) 결로 그린다.
//         (골드 코인) 123,450원
//       · 숫자 — 천 단위 콤마 · 아이보리(0xFFF7F2E6) · 그림자
//       · '원' — 0.8배로 살짝 작게 · 따뜻한 골드(0xFFE8C57C)
//       · 배경 — 무거운 테두리/상자 없이 아주 옅은 다크 필(0x660A0E18) 하나
//       · 왼쪽 작은 골드 코인 — kubejs:textures/gui/ranking_v1/icon_coin.png (32×32 → 12×12)
//   · 표시 조건 — kubejs:rrpg 가 아닌 차원(생활 월드)에서만.
//       · kubejs:rrpg 차원(global.RRPGWorld.DIM) → 숨김
//       · 인벤토리/상자/메뉴 등 Screen 이 열려 있거나 F1(hideGui) → 숨김
//       · 타이틀 화면(mc.player/mc.level 없음) · 잔액을 아직 못 받았을 때 → 숨김
//   · 잔액 변동 펄스 — 입금은 초록, 차감은 코럴. 0.8초 동안 배경 필·숫자 색이
//     부드럽게 물들었다가 원래 색으로 돌아온다 (+ 아래쪽 1px 강조선).
//   · 실시간 동기화 — 기존 자체 지갑 푸시 채널을 그대로 재사용한다(새 서버 파일 없음).
//       · 서버→클라 'life:bar_info' { total, levelsText, money }
//           Wallet_Server_v1 이 잔액을 바꿀 때마다 LifeShared.pushMoneyBar 가 즉시
//           밀어 준다(입금·차감·송금·상점·거래소·우편·출석 전부 이 경로).
//       · 클라→서버 'life:bar' {}
//           접속 직후 · 생활 월드 차원 이동 직후 · 5초 안전 새로고침 때 현재 잔액을 요청한다.
//           (Life_Server_v6 의 기존 'life:bar' 응답을 그대로 받는다)
//       · money 가 -1(지갑을 못 읽음)이면 마지막으로 확인된 잔액을 그대로 둔다.
//   · draw 호출 — 평상시 4회(배경 필 1 · 코인 blit 1 · 숫자 1 · 원 1), 펄스 중 5회.
//     텍스처를 못 읽는 환경에서만 코인을 fill 3회로 폴백한다(그때 6/7회).
//
// ── 위치 — GUI Scale 2/3/4 모두 화면 밖 0 · 기존 중앙 HUD/바닐라 핫바와 0px 겹침 ──
//   · 오른쪽 끝에서 RIGHT_MARGIN(8) · 아래 끝에서 BOTTOM_MARGIN(8)
//   · 바닐라 핫바(화면 가운데 182×22)와 기존 중앙 HUD 자리(화면 폭의 약 75.7% 이내)를 비우고
//     최대 폭을 제한한다. 긴 금액(1,234,567,890원 등)은 숫자만 비례 축소해 절대 겹치지 않는다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 ·
//               drawString 시그니처 명시 · 블록 안 var 금지 · global 새 키 대입 금지.
(function () {
  var TAG = '[돈HUD] '
  var CH_REQ = 'life:bar'          // 클라→서버 — Life_Server_v6 의 기존 잔액 조회
  var CH_INFO = 'life:bar_info'    // 서버→클라 — { total, levelsText, money }
  var POST_EVENT = 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post'
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  var RW = (typeof global !== 'undefined' && global) ? global.RRPGWorld : null
  var DIM = (RW && RW.DIM) ? String(RW.DIM) : 'kubejs:rrpg'
  // HUD 편집 모드 공통 모듈(2026-12-30) — 없으면 100% 기존 동작
  var HudEditApi = (typeof global !== 'undefined' && global && global.HudEdit) ? global.HudEdit : null

  // ── 레이아웃 (GUI 픽셀) ────────────────────────────────────────
  var RIGHT_MARGIN = 8
  var BOTTOM_MARGIN = 8
  var H = 20
  var PAD_L = 6
  var PAD_R = 7
  var ICON = 12
  var GAP_ICON = 4
  var GAP_UNIT = 2
  var UNIT_SCALE = 0.8
  // 바닐라 핫바 — 화면 가운데 182×22 (x = 화면폭/2 - 91). 오른쪽 끝 + 2px 여유.
  var HOTBAR_HALF = 91
  var HOTBAR_GAP = 2
  // 기존 중앙 HUD(RRPG 5번 울트라 미니멀 클린 — 하단 정중앙 · 화면 폭의 약 51% · 가운데 정렬)의
  // 오른쪽 끝 ≈ 화면 폭의 75.7%. 생활 월드에서는 그리지 않지만 자리 자체를 침범하지 않도록 넉넉히 비운다.
  var CENTER_HUD_RIGHT_RATIO = 0.7567
  var COIN_TEX = 'kubejs:textures/gui/ranking_v1/icon_coin.png'
  var COIN_TEX_SIZE = 32

  // ── 펄스 · 새로고침 ─────────────────────────────────────────────
  var PULSE_MS = 800
  var REFRESH_MS = 5000
  var REQ_MIN_GAP_MS = 1000
  var DIM_REQ_DELAY_TICKS = 15

  // ── 색 (울트라 미니멀 클린 — 노 프레임 · 옅은 다크 필 · 아이보리/골드) ──
  var COL_BG = (0x660A0E18 | 0)
  var COL_BG_UP = (0x8C2E7A4E | 0)
  var COL_BG_DOWN = (0x8C973F33 | 0)
  var COL_NUM = (0xFFF7F2E6 | 0)
  var COL_NUM_UP = (0xFFB9F6C9 | 0)
  var COL_NUM_DOWN = (0xFFFFB3A4 | 0)
  var COL_UNIT = (0xFFE8C57C | 0)
  var COL_UNIT_HI = (0xFFFFF0C8 | 0)
  var COL_LINE_UP = (0xFF6FE39A | 0)
  var COL_LINE_DOWN = (0xFFFF9E8A | 0)

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  // ══════════════════════════════════════════════════════════════
  // 1) 상태 — 잔액 · 변동 펄스
  // ══════════════════════════════════════════════════════════════
  var money = { known: false, value: 0, at: 0 }
  var pulse = { dir: 0, start: 0 }

  // 1234567 → "1,234,567" — 지갑 공용 포맷터(global.RaksWallet.format)와 같은 규칙.
  function formatNumber(n) {
    var num = Math.floor(Number(n))
    if (isNaN(num) || !isFinite(num)) num = 0
    if (num < 0) num = 0
    var W = null
    try { W = (typeof global !== 'undefined' && global) ? global['RaksWallet'] : null } catch (e0) { W = null }
    if (W && typeof W.format === 'function') {
      try { return String(W.format(num)) } catch (e1) {}
    }
    var s = String(num)
    var out = ''
    var count = 0
    var i
    for (i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      count++
      if (count % 3 === 0 && i > 0) out = ',' + out
    }
    return out
  }

  // life:bar_info 의 money — 정수(≥0). 못 읽거나 -1(모름)이면 -1.
  function parseMoney(data) {
    if (!data) return -1
    var v = NaN
    try {
      if (typeof data.contains === 'function' && data.contains('money')) v = Number(data.getDouble('money'))
    } catch (e0) { v = NaN }
    if (isNaN(v)) { try { v = Number(data.getDouble('money')) } catch (e1) { v = NaN } }
    if (isNaN(v)) { try { v = Number(data.getInt('money')) } catch (e2) { v = NaN } }
    if (isNaN(v)) { try { v = Number(data.getLong('money')) } catch (e3) { v = NaN } }
    if (isNaN(v)) { try { v = Number(data['money']) } catch (e4) { v = NaN } }
    if (isNaN(v) || !isFinite(v)) return -1
    v = Math.floor(v)
    if (v < 0) return -1
    return v
  }

  function onBarInfo(event) {
    try {
      var d = null
      try { d = event.data } catch (e0) { return }
      var v = parseMoney(d)
      if (v < 0) return            // -1(모름)은 마지막으로 확인된 잔액을 덮지 않는다
      var now = Date.now()
      if (money.known && v !== money.value) {
        pulse.dir = (v > money.value) ? 1 : -1
        pulse.start = now
      }
      money.known = true
      money.value = v
      money.at = now
    } catch (e) { logOnce('barinfo', e) }
  }

  try {
    NetworkEvents.dataReceived(CH_INFO, function (event) { onBarInfo(event) })
  } catch (eReg) {
    console.error(TAG + ' ' + CH_INFO + ' 수신 등록 실패: ' + eReg)
  }

  // ══════════════════════════════════════════════════════════════
  // 2) 차원 판정 — RpgHud_Client_v1.js 의 isRrpgClient() 와 같은 방식
  // ══════════════════════════════════════════════════════════════
  var __dimCache = null
  function clientDimId() {
    var now = Date.now()
    if (__dimCache && (now - __dimCache.at) < 250) return __dimCache.id
    var out = ''
    try {
      var lv = mc.level
      if (lv) {
        try { out = String(lv.dimension().location()) } catch (e0) { out = '' }
        if (!out || out === 'undefined') {
          try {
            var d0 = lv.dimension
            if (d0 !== undefined && d0 !== null) out = String(d0)
          } catch (e1) {}
        }
      }
    } catch (e2) {}
    if (out === 'undefined' || out === 'null') out = ''
    __dimCache = { id: out, at: now }
    return out
  }

  // kubejs:rrpg 차원이면 true.
  function isRrpgClient() {
    var d = clientDimId()
    return !!d && d.indexOf(DIM) >= 0
  }

  // 생활 월드 = kubejs:rrpg 가 아닌 월드(overworld 등). 월드 정보가 아직 없으면 false.
  function isLivingWorld() {
    var d = clientDimId()
    if (!d) return false
    return d.indexOf(DIM) < 0
  }

  // ══════════════════════════════════════════════════════════════
  // 3) 그리기 도우미
  // ══════════════════════════════════════════════════════════════
  function evGui(e) {
    try { if (e && typeof e.getGuiGraphics === 'function') return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }

  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x) + ww, Math.round(y) + hh, col | 0) } catch (e) {}
  }

  var widthCache = {}
  function strWidth(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    if (Object.prototype.hasOwnProperty.call(widthCache, s)) return widthCache[s]
    var w = 0
    try { w = Number(font.width(s)) } catch (e) { w = s.length * 6 }
    if (!isFinite(w) || w < 0) w = s.length * 6
    widthCache[s] = w
    return w
  }

  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, color | 0, sh); return }
    } catch (e0) {}
    try { g.drawString(font, s, x0, y0, color | 0, sh); return } catch (e1) {}
    try { g.drawString(font, s, x0, y0, color | 0) } catch (e2) {}
  }

  function drawStrScaled(g, font, text, x, y, scale, color, shadow) {
    var sc = Number(scale)
    if (!(sc > 0) || sc === 1) { drawStr(g, font, text, x, y, color, shadow); return }
    try {
      g.pose().pushPose()
      g.pose().translate(Number(x) || 0, Number(y) || 0, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, text, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (ePose) {
      try { g.pose().popPose() } catch (ePose2) {}
      drawStr(g, font, text, x, y, color, shadow)
    }
  }

  function lerpColor(c1, c2, t) {
    if (!(t > 0)) return c1 | 0
    if (t >= 1) return c2 | 0
    var a1 = (c1 >>> 24) & 255, r1 = (c1 >>> 16) & 255, g1 = (c1 >>> 8) & 255, b1 = c1 & 255
    var a2 = (c2 >>> 24) & 255, r2 = (c2 >>> 16) & 255, g2 = (c2 >>> 8) & 255, b2 = c2 & 255
    var a = Math.round(a1 + (a2 - a1) * t)
    var r = Math.round(r1 + (r2 - r1) * t)
    var gg = Math.round(g1 + (g2 - g1) * t)
    var b = Math.round(b1 + (b2 - b1) * t)
    return ((a << 24) | (r << 16) | (gg << 8) | b) | 0
  }

  function withAlpha(c, a) {
    var n = Math.round(Number(a) || 0)
    if (n < 0) n = 0
    if (n > 255) n = 255
    return ((n << 24) | (c & 0x00FFFFFF)) | 0
  }

  // ── 골드 코인 아이콘 — ranking_v1/icon_coin.png (32×32) ──────────
  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }
  var coinRlCache = null
  var coinReadyCache = -1

  function coinRL() {
    if (coinRlCache) return coinRlCache
    if (!McRL) return null
    try {
      if (typeof McRL.parse === 'function') coinRlCache = McRL.parse(COIN_TEX)
      else coinRlCache = new McRL(COIN_TEX)
    } catch (e0) { coinRlCache = null }
    return coinRlCache
  }

  function coinReady() {
    if (coinReadyCache >= 0) return coinReadyCache === 1
    var ok = false
    try {
      var rl = coinRL()
      if (rl && mc && typeof mc.getResourceManager === 'function') {
        var res = mc.getResourceManager().getResource(rl)
        if (res) ok = (typeof res.isPresent === 'function') ? !!res.isPresent() : !!res
      }
    } catch (e1) { ok = false }
    coinReadyCache = ok ? 1 : 0
    return ok
  }

  function blitCoin(g, x, y, sz) {
    var w = Math.round(Number(sz) || 0)
    if (!(w > 0)) return false
    if (!coinReady()) return false
    var rl = coinRL()
    if (!rl) return false
    try {
      g.blit(rl, Math.round(x), Math.round(y), w, w, 0, 0, COIN_TEX_SIZE, COIN_TEX_SIZE, COIN_TEX_SIZE, COIN_TEX_SIZE)
      return true
    } catch (e0) { return false }
  }

  // 텍스처를 못 읽는 환경 폴백 — 12×12 금화를 fill 3회로 (바깥 테 → 안쪽 밝은 금)
  function drawCoinFallback(g, x, y, sz) {
    var s = Math.max(6, Math.round(Number(sz) || 12))
    fillRect(g, x + 1, y, s - 2, s, (0xFFC9962F | 0))
    fillRect(g, x, y + 1, s, s - 2, (0xFFC9962F | 0))
    fillRect(g, x + 2, y + 2, s - 4, s - 4, (0xFFFFD36A | 0))
  }

  function screenSize(g) {
    var sw = 0, sh = 0
    try {
      if (g && typeof g.guiWidth === 'function') { sw = Number(g.guiWidth()); sh = Number(g.guiHeight()) }
    } catch (e0) {}
    if (!(sw > 0) || !(sh > 0)) {
      try {
        var win = mc.getWindow()
        if (win) { sw = Number(win.getGuiScaledWidth()); sh = Number(win.getGuiScaledHeight()) }
      } catch (e1) {}
    }
    if (!(sw > 0) || !(sh > 0)) {
      try {
        var scr = mc.screen
        if (scr) { sw = Number(scr.width); sh = Number(scr.height) }
      } catch (e2) {}
    }
    if (!(sw > 0)) sw = 480
    if (!(sh > 0)) sh = 270
    return { w: sw, h: sh }
  }

  // ══════════════════════════════════════════════════════════════
  // 4) HUD 그리기 — 우하단 · 울트라 미니멀 클린
  //    평상시 draw 4회(필 1 · 코인 1 · 숫자 1 · 원 1), 펄스 중 5회.
  // ══════════════════════════════════════════════════════════════
  // ── 프레임 최적화(2026-12-31) — 잔액이 바뀌지 않으면 금액 문자열·폭을 매 프레임 다시 만들/재지 않는다 ──
  var hudTxt = { ok: false, font: null, val: NaN, numText: '', numW1: 0, unitW1: 0 }
  function hudTextMetrics(font) {
    var c = hudTxt
    var val = money.value
    if (c.ok && c.font === font && c.val === val) return c
    var nt = formatNumber(val)
    var nw = strWidth(font, nt)
    if (!(nw > 0)) nw = nt.length * 6
    var uw = strWidth(font, '원')
    if (!(uw > 0)) uw = 9
    c.ok = true; c.font = font; c.val = val; c.numText = nt; c.numW1 = nw; c.unitW1 = uw
    return c
  }

  function drawHud(g, font) {
    var now = Date.now()
    var scr = screenSize(g)
    var sw = scr.w
    var sh = scr.h

    // ── 펄스 강도 (0.8초 · ease-out) ──
    var dir = 0
    var strength = 0
    var age, rem
    if (pulse.dir !== 0) {
      age = now - pulse.start
      if (age >= 0 && age < PULSE_MS) {
        dir = pulse.dir
        rem = 1 - age / PULSE_MS
        strength = rem * rem
      } else {
        pulse.dir = 0
      }
    }
    var bgCol = COL_BG
    var numCol = COL_NUM
    var unitCol = COL_UNIT
    var lineCol = 0
    if (strength > 0) {
      if (dir > 0) {
        bgCol = lerpColor(COL_BG, COL_BG_UP, strength)
        numCol = lerpColor(COL_NUM, COL_NUM_UP, strength)
        unitCol = lerpColor(COL_UNIT, COL_UNIT_HI, strength * 0.7)
        lineCol = COL_LINE_UP
      } else if (dir < 0) {
        bgCol = lerpColor(COL_BG, COL_BG_DOWN, strength)
        numCol = lerpColor(COL_NUM, COL_NUM_DOWN, strength)
        unitCol = lerpColor(COL_UNIT, COL_UNIT_HI, strength * 0.7)
        lineCol = COL_LINE_DOWN
      }
    }

    var tn = hudTextMetrics(font)
    var numText = tn.numText
    var unitText = '원'
    var numW1 = tn.numW1
    var unitW1 = tn.unitW1
    var unitW = Math.ceil(unitW1 * UNIT_SCALE)
    if (unitW < 1) unitW = 1

    // 최대 폭 — 화면 오른쪽 여백 · 바닐라 핫바(가운데 182×22) · 기존 중앙 HUD 자리와 0px 겹침
    var hotRight = Math.floor(sw / 2) + HOTBAR_HALF
    var hudRight = Math.round(sw * CENTER_HUD_RIGHT_RATIO) + 2
    var safeRight = hotRight
    if (hudRight > safeRight) safeRight = hudRight
    var maxW = sw - RIGHT_MARGIN - safeRight - HOTBAR_GAP
    if (maxW < 24) maxW = sw - RIGHT_MARGIN * 2
    var fixed = PAD_L + ICON + GAP_ICON + GAP_UNIT + PAD_R + unitW
    var numScale = 1
    var numW = numW1
    var availNum = 0
    if (fixed + numW > maxW) {
      availNum = maxW - fixed
      if (availNum > 0) {
        numScale = availNum / numW1
        if (numScale > 1) numScale = 1
        numW = Math.max(1, Math.ceil(numW1 * numScale))
      } else {
        numScale = 0
        numW = 0
      }
    }
    var w = fixed + numW
    if (w > maxW) w = maxW
    var x = sw - RIGHT_MARGIN - w
    var y = sh - BOTTOM_MARGIN - H
    if (x < 0) x = 0
    if (y < 0) y = 0

    // HUD 편집(2026-12-30) — 숨김·오프셋·배율. 기본값이면 pose 변환 없음(기존과 0px 동일)
    var heOff = null
    if (HudEditApi && typeof HudEditApi.getOffset === 'function') {
      heOff = HudEditApi.getOffset('money', sw, sh)
      if (heOff && heOff.hidden) return
    }
    var hePose = false
    if (heOff && heOff.active && HudEditApi && typeof HudEditApi.beginPose === 'function') {
      hePose = !!HudEditApi.beginPose(g, 'money', x, y, w, H)
    }
    try {
      // 1) 옅은 다크 필 — 테두리 없음
      fillRect(g, x, y, w, H, bgCol)

      // 2) 골드 코인 (왼쪽) — 텍스처 없으면 fill 폴백
      var coinX = x + PAD_L
      var coinY = y + Math.round((H - ICON) / 2)
      if (!blitCoin(g, coinX, coinY, ICON)) drawCoinFallback(g, coinX, coinY, ICON)

      // 3) 숫자 — 천 단위 콤마 · 아이보리 (긴 금액은 비례 축소)
      var numX = x + PAD_L + ICON + GAP_ICON
      var numTop = y + Math.round((H - 8 * numScale) / 2)
      if (numScale >= 0.999) drawStr(g, font, numText, numX, numTop, numCol, true)
      else if (numScale > 0) drawStrScaled(g, font, numText, numX, numTop, numScale, numCol, true)

      // 4) '원' — 살짝 작게 · 따뜻한 골드 (숫자 바로 오른쪽)
      var unitX = numX + numW + GAP_UNIT
      var unitTop = y + Math.round((H - 8 * UNIT_SCALE) / 2)
      drawStrScaled(g, font, unitText, unitX, unitTop, UNIT_SCALE, unitCol, true)

      // 5) 펄스 중에만 — 아래쪽 1px 강조선
      if (strength > 0.02 && lineCol) {
        fillRect(g, x + 1, y + H - 1, w - 2, 1, withAlpha(lineCol, Math.round(255 * strength * 0.9)))
      }
    } finally {
      if (hePose && HudEditApi && typeof HudEditApi.endPose === 'function') { try { HudEditApi.endPose(g) } catch (eHeP) {} }
    }
  }

  function onHud(event) {
    var g = evGui(event)
    if (!g) return
    if (!mc || !mc.player || !mc.level) return
    var heEditing = !!(HudEditApi && typeof HudEditApi.isEditing === 'function' && HudEditApi.isEditing())
    try { if (mc.screen != null && !heEditing) return } catch (eS) {}
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    if (isRrpgClient()) return          // kubejs:rrpg 차원 → 숨김 ("생활 월드에서만")
    if (!isLivingWorld()) return        // 월드 정보 없음(로딩·타이틀) → 숨김
    if (!money.known) return            // 잔액을 아직 못 받음 → 0원 깜빡임 방지
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return
    drawHud(g, font)
  }

  function registerHud() {
    try {
      NativeEvents.onEvent('LOWEST', POST_EVENT, function (event) {
        try { onHud(event) } catch (e) { logOnce('hud', e) }
      })
      return true
    } catch (e1) {
      try {
        NativeEvents.onEvent(POST_EVENT, function (event) {
          try { onHud(event) } catch (e) { logOnce('hud', e) }
        })
        return true
      } catch (e2) {
        console.error(TAG + ' RenderGuiEvent$Post 등록 실패: ' + e2)
        return false
      }
    }
  }
  registerHud()

  // ══════════════════════════════════════════════════════════════
  // 5) 잔액 요청 — 접속 직후 · 생활 월드 차원 이동 직후 · 5초 안전 새로고침
  // ══════════════════════════════════════════════════════════════
  var lastReqAt = 0
  var lastDim = ''
  var dimReqDelay = 0

  function sendBarRequest() {
    if (!mc || !mc.player) return false
    try {
      if (typeof mc.player.sendData !== 'function') return false
      mc.player.sendData(CH_REQ, {})
      lastReqAt = Date.now()
      return true
    } catch (e) { return false }
  }

  function onClientTick() {
    if (!mc || !mc.player) return
    var now = Date.now()
    var d = clientDimId()
    if (d !== lastDim) {
      lastDim = d
      // 생활 월드로 들어온 직후 — 서버가 새 플레이어를 붙인 뒤 요청한다
      dimReqDelay = isLivingWorld() ? DIM_REQ_DELAY_TICKS : 0
    }
    if (dimReqDelay > 0) {
      dimReqDelay--
      if (dimReqDelay === 0) {
        if (now - lastReqAt >= REQ_MIN_GAP_MS) sendBarRequest()
        else dimReqDelay = 2          // 1초 간격이 안 됐으면 2틱 뒤 다시
      }
      return
    }
    if (isLivingWorld() && now - lastReqAt >= REFRESH_MS) sendBarRequest()
  }

  try {
    if (ClientEvents.tick) ClientEvents.tick(function () { try { onClientTick() } catch (e) { logOnce('tick', e) } })
  } catch (eTick) {
    logOnce('tickReg', eTick)
  }

  function resetSync() {
    money.known = false
    money.value = 0
    money.at = 0
    pulse.dir = 0
    pulse.start = 0
    lastDim = ''
    dimReqDelay = 0
    lastReqAt = 0
    __dimCache = null
  }

  try {
    if (ClientEvents.loggedIn) ClientEvents.loggedIn(function () { resetSync() })
  } catch (eLogin) { logOnce('loginReg', eLogin) }

  try {
    if (ClientEvents.loggedOut) ClientEvents.loggedOut(function () { resetSync() })
  } catch (eLogout) { logOnce('logoutReg', eLogout) }

  // HUD 편집 등록(2026-12-30) — 기본 자리: 오른쪽 아래 8px · 높이 20 · 폭은 현재 금액 글자 폭 기준
  try {
    if (HudEditApi && typeof HudEditApi.register === 'function') {
      HudEditApi.register('money', {
        label: '생활 돈 HUD',
        bounds: function (sw, sh) {
          var numText = formatNumber(money.value)
          var numW = 54
          try { if (mc && mc.font) numW = Number(mc.font.width(String(numText))) || 54 } catch (eB) { numW = 54 }
          if (numW < 20) numW = 54
          var unitW = 8
          try { if (mc && mc.font) unitW = Math.max(1, Math.ceil(Number(mc.font.width('원')) * UNIT_SCALE)) } catch (eU) { unitW = 8 }
          var ww = PAD_L + ICON + GAP_ICON + numW + GAP_UNIT + unitW + PAD_R
          var maxWw = sw - RIGHT_MARGIN * 2
          if (ww > maxWw) ww = maxWw
          return { x: sw - RIGHT_MARGIN - ww, y: sh - BOTTOM_MARGIN - H, w: ww, h: H }
        }
      })
    }
  } catch (eHeReg) {}

  console.info(TAG + '클라 v1 준비 완료 (우하단 8/8px · 생활 월드 전용 · life:bar_info 실시간 · 평시 draw 4회 · 펄스 0.8초)')
})()
