// kubejs/client_scripts/RpgMageCast_Client_v1.js
// 🔮 RRPG 법사 원소 캐스팅 — 클라이언트 (v2 · 2026-12-22)
//   필요: startup_scripts/RpgMageCast_Shared_v1.js (채널 · 원소 · 스킬별 캐스팅 시간 · global.RpgMageCast)
//
// ── 무엇을 하나 (v2 — 로스트아크 소서리스 감성) ───────────────────
//   1) 화면 하단 중앙 "로아풍 캐스팅 바" (RenderGuiEvent$Post · LOW · RRPG 차원 + 캐스팅 중에만)
//        · 2026-12-23: RpgHud_Client 컴팩트 스킬 바(체력바 위 중앙) 바로 위 6px — GUI 배율 4/3/2 모두 안 겹침
//        · 각진 어두운 금속 프레임 + 씹은 금빛 외곽 테두리 + 안쪽 원소색 그라데이션 게이지
//        · 오른쪽 끝 빛나는 선두 하이라이트 커서 (금빛/흰빛)
//        · 상단 중앙 스킬명(선택 스킬 이름, 기본 마법탄은 "불 원소 마법탄") · 오른쪽 남은 초(0.4s)
//        · 완료 순간 짧은 금빛-원소 완료 플래시(180ms)
//        · 실패(마나·쿨타임·해금·무기 제한)는 붉은 패널 + 사유 900ms
//        · 생활 월드(및 RRPG 밖 차원) · GUI 열림 · F1(숨김) 에서는 그리지 않는다.
//   2) 스킬 선택 상태(프라이밍) 동기화 — 서버 'prime' / 'unprime' 패킷을 저장해 HUD(RpgHud_Client) 가 읽는다.
//        · primedSkillOf() → { skill, name, el, c1, c2, ms } | null
//   3) 우클릭 시작/해제 동기화 (rrpg:magecast · 양방향)
//        · 서버 'start' → 바 시작 / 'end' → 바 해제(발사면 플래시) / 'fail' → 실패 표시
//        · 캐스팅 중 우클릭(keyUse)을 떼면 { act:'release' } · 화면(GUI)이 열리면 { act:'gui' } 를 서버로 보내
//          서버가 안전 취소한다(마나 미소모). 스킬이 선택된 채 GUI가 열리면 선택도 해제한다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · drawString 시그니처 명시.
(function () {
  var MC = (typeof global !== 'undefined' && global) ? global.RpgMageCast : null
  if (!MC) {
    console.error('[법사캐스팅] RpgMageCast_Shared_v1.js 가 없습니다. 캐스팅 바를 표시하지 않습니다.')
    return
  }
  var TAG = '[법사캐스팅]'
  var DIM = MC.DIM
  var CH = MC.CH
  var POST_EVENT = 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post'
  // HUD 편집 모드 공통 모듈(2026-12-30) — 없으면 100% 기존 동작
  var HudEditApi = (typeof global !== 'undefined' && global && global.HudEdit) ? global.HudEdit : null

  // 캐스팅 바 배치 — 화면 하단 중앙, RpgHud_Client 스킬 5칸(위 줄) 바로 위
  //   2026-12-23: 고정 BAR_BOTTOM(96) 대신 GUI 배율에 따라 스킬 바 상단 위 6px 로 올린다.
  //   2026-12-24: 스킬 5칸이 체력바 바로 위 3~6px 로 내려가고 38 설계 단위로 작아짐(SLOT_TOP_D 18 → 23.5 · 그림자 상단 = y0 + HUD_TOP_D 16.5)
  //     → 캐스팅 바 Y 도 「HUD 맨 윗줄(스킬 타일 그림자 상단)」 기준으로 함께 내린다.
  //     HUD_TOP_H = PADB_D + HUD_H_D − HUD_TOP_D = 3 + 132 − 16.5 = 118.5 (설계 단위) · SCALE_K 0.44.
  var BAR_W = 176
  var BAR_H = 32
  var BAR_BOTTOM = 96      // (구) 고정 하단 여백 — 이제 castBarY() 가 스킬 바 위로 계산한다
  var HUD_PADB_D = 3       // RpgHud_Client PADB_D (바닥 여백)
  var HUD_H_D = 132        // RpgHud_Client HUD_H_D (HUD 박스 높이)
  var HUD_TOP_D = 16.5     // RpgHud_Client HUD_TOP_D (= SLOT_TOP_D 23.5 − SLOT_PAD_D 7)
  var HUD_W_D = 560        // RpgHud_Client HUD_W_D (전체 폭)
  var HUD_SCALE_K = 0.44   // RpgHud_Client SCALE_K
  var HUD_TOP_H = HUD_PADB_D + HUD_H_D - HUD_TOP_D   // 118.5 (설계 단위)
  var CAST_GAP = 6         // 캐스팅 바 프레임(바디+2px) 바닥 ↔ 스킬 바 상단 여유
  var FLASH_MS = 180       // 로아풍 금빛-원소 완료 플래시 (0.18초)
  var FAIL_SHOW_MS = 900

  // 로아 감성 팔레트 — 어두운 금속 + 금빛 테두리
  var COL_METAL = 0x0E0D14
  var COL_METAL_HI = 0x4A4558
  var COL_METAL_LO = 0x050409
  var COL_GOLD = 0xD8B858
  var COL_GOLD_HI = 0xFFF0B0
  var COL_GOLD_DK = 0x7C6024
  var COL_CREAM = 0xF6F2E8

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + ' Minecraft 인스턴스를 얻지 못했습니다.'); return }

  var SAFE_LOGGED = {}
  function logOnce(label, e) {
    var msg = TAG + ' ' + label + ': ' + e
    if (SAFE_LOGGED[msg]) return
    SAFE_LOGGED[msg] = true
    try { console.error(msg) } catch (e2) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { logOnce(label, e); return undefined }
  }

  // ── 패킷 값 읽기 ─────────────────────────────────────────────────
  function dataNum(d, key, defVal) {
    if (!d) return defVal
    var v = NaN
    try { v = Number(d.getDouble(key)) } catch (e0) { v = NaN }
    if (isNaN(v)) { try { v = Number(d[key]) } catch (e1) { v = NaN } }
    if (isNaN(v)) { try { v = Number(d.getInt(key)) } catch (e2) { v = NaN } }
    return isNaN(v) ? defVal : v
  }
  function dataStr(d, key) {
    if (!d) return ''
    var s = ''
    try { s = String(d.getString(key) || '') } catch (e0) { s = '' }
    if (!s) { try { s = String(d[key] === undefined || d[key] === null ? '' : d[key]) } catch (e1) { s = '' } }
    if (s === 'null' || s === 'undefined') s = ''
    return s
  }

  // ── 현재 차원 (RpgHud_Client 와 같은 판정) ──────────────────────────
  var __dimCache = null // 파일별 차원 캐시 (global 대입은 클라 스크립트에서 크래시)
  function clientDimId() {
    var __now = Date.now()
    var __c = __dimCache
    if (__c && (__now - __c.at) < 250) return __c.id
    var out = ''
    try {
      var lv = mc ? mc.level : null
      if (lv) {
        try { out = String(lv.dimension().location()) } catch (e0) { out = '' }
        if (!out || out === 'undefined') {
          try { var d0 = lv.dimension; if (d0 !== undefined && d0 !== null) out = String(d0) } catch (e1) {}
        }
      }
    } catch (e2) {}
    if (out === 'undefined' || out === 'null') out = ''
    __dimCache = { id: out, at: __now }
    return out
  }
  function isRrpgClient() {
    var d = clientDimId()
    return !!d && d.indexOf(DIM) >= 0
  }

  // ── 상태 ─────────────────────────────────────────────────────────
  var cast = null     // { start, total, el, elEn, c1, c2, item, skill, skillName, isSkill, sentRelease, sentGui }
  var flash = null    // { until, c1, c2, fire }
  var fail = null     // { until, text, reason }
  var primed = null   // { skill, name, el, elEn, c1, c2, ms, at } — 스킬 선택 상태(HUD 가 읽는다)
  var guiSentForPrime = false

  function resetAll() {
    cast = null
    flash = null
    fail = null
    primed = null
    guiSentForPrime = false
  }

  function failTextOf(reason, ms) {
    var r = String(reason || '')
    if (r === 'mana') return '마나 부족 — 필요 ' + ((MC && MC.MANA_COST) ? MC.MANA_COST : 2)
    if (r === 'cooldown') {
      var sec = Math.max(0.1, Math.ceil(Number(ms) / 100) / 10)
      return '쿨타임 ' + sec.toFixed(1) + '초'
    }
    return '시전할 수 없어요'
  }

  function onCastPacket(event) {
    var d = null
    try { d = event.data } catch (e0) { return }
    if (!d) return
    var act = dataStr(d, 'act')
    var now = Date.now()
    if (act === 'start') {
      var ms = dataNum(d, 'ms', MC.CAST_MS)
      if (!(ms > 0)) ms = MC.CAST_MS
      cast = {
        start: now, total: ms,
        el: dataStr(d, 'el') || '마력', elEn: dataStr(d, 'elEn') || 'Arcane',
        c1: Math.floor(dataNum(d, 'c1', 0x9E6BFF)) & 0xFFFFFF,
        c2: Math.floor(dataNum(d, 'c2', 0xE3CCFF)) & 0xFFFFFF,
        item: dataStr(d, 'item'),
        skill: dataStr(d, 'skill'), skillName: dataStr(d, 'skillName'),
        isSkill: dataNum(d, 'isSkill', 0) !== 0,
        sentRelease: false, sentGui: false
      }
      flash = null
      fail = null
    } else if (act === 'end') {
      if (cast) {
        flash = {
          until: now + FLASH_MS, c1: cast.c1, c2: cast.c2,
          fire: dataStr(d, 'result') === 'fire'
        }
      }
      cast = null
      // 취소로 끝나면 실패 표시는 띄우지 않는다
    } else if (act === 'fail') {
      var reason = dataStr(d, 'reason')
      var fms = dataNum(d, 'ms', MC.FAIL_CD_MS)
      var txt = dataStr(d, 'text')
      if (!txt) txt = failTextOf(reason, fms)
      fail = { until: now + Math.max(FAIL_SHOW_MS, fms), text: txt, reason: reason }
      cast = null
      flash = null
    } else if (act === 'prime') {
      primed = {
        skill: dataStr(d, 'skill'), name: dataStr(d, 'name'),
        el: dataStr(d, 'el') || '', elEn: dataStr(d, 'elEn') || '',
        c1: Math.floor(dataNum(d, 'c1', 0x9E6BFF)) & 0xFFFFFF,
        c2: Math.floor(dataNum(d, 'c2', 0xE3CCFF)) & 0xFFFFFF,
        ms: dataNum(d, 'ms', MC.CAST_MS), at: now
      }
      fail = null
    } else if (act === 'unprime') {
      primed = null
    }
  }

  // ── 우클릭 해제 · GUI 열림 동기화 ──────────────────────────────────
  function keyUseDown() {
    var down = false
    try {
      var o = mc ? mc.options : null
      var k = o ? o.keyUse : null
      if (k && typeof k.isDown === 'function') down = !!k.isDown()
    } catch (e1) { down = false }
    return down
  }
  function screenOpen() {
    var open = false
    try { open = mc ? (mc.screen != null) : false } catch (e1) { open = false }
    return !!open
  }
  function sendAct(obj) {
    try {
      if (mc && mc.player && typeof mc.player.sendData === 'function') {
        mc.player.sendData(CH, obj)
        return true
      }
    } catch (e1) { logOnce('send', e1) }
    return false
  }
  function onClientTick() {
    if (!mc || !mc.player) return
    if (!isRrpgClient()) { cast = null; primed = null; return }
    // GUI(인벤토리·ESC 등)가 열리면 서버에 안전 취소 요청 — 캐스팅 취소 + 스킬 선택 해제
    if (screenOpen()) {
      if (cast) {
        if (!cast.sentGui) {
          cast.sentGui = true
          sendAct({ act: 'gui' })
        }
      } else if (primed && !guiSentForPrime) {
        guiSentForPrime = true
        primed = null
        sendAct({ act: 'gui' })
      }
      return
    }
    guiSentForPrime = false
    if (!cast) return
    // 우클릭을 떼면(캐스팅 완료 전) 서버에 취소 요청 — 짧게 클릭한 경우에도 해제가 반영된다
    if (!keyUseDown() && !cast.sentRelease) {
      cast.sentRelease = true
      sendAct({ act: 'release' })
    }
  }

  // ── 그리기 도우미 ────────────────────────────────────────────────
  function evGui(e) {
    try { if (e && typeof e.getGuiGraphics === 'function') return e.getGuiGraphics() } catch (x) {}
    try { if (e && e.guiGraphics) return e.guiGraphics } catch (x2) {}
    return null
  }
  // RpgHud_Client hudScaleFor 와 동일한 GUI 배율 ((w/480)×0.44 · 상한 3.0 · 하한 0.12 · 화면 맞춤 상한)
  function hudScaleOf(w, h) {
    var s = (w / 480) * HUD_SCALE_K
    var fitW = (w - 8) / HUD_W_D
    if (s > fitW) s = fitW
    var fitH = (h * 0.56) / HUD_H_D
    if (s > fitH) s = fitH
    if (s > 3.0) s = 3.0
    if (s < 0.12) s = 0.12
    return s
  }
  // 캐스팅 바 Y — RpgHud_Client 위 줄(스킬 타일 그림자 상단)과 같은 반올림 식으로 계산해
  //   캐스팅 바 프레임 바닥이 스킬 바 상단보다 정확히 CAST_GAP(6px) 위에 오게 한다.
  //   skillTop = h − padB − round(HUD_H_D·s) + round(HUD_TOP_D·s)
  //   480×270 → 178 · 640×360 → 251 · 960×540 → 396
  function castBarY(w, h) {
    var s = hudScaleOf(w, h)
    var padB = Math.max(1, Math.round(HUD_PADB_D * s))
    var y0 = h - padB - Math.round(HUD_H_D * s)
    var skillTop = y0 + Math.round(HUD_TOP_D * s)
    var py = skillTop - BAR_H - (2 + CAST_GAP)
    if (py < 2) py = 2
    return py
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
    if (!(sw > 0)) sw = 480
    if (!(sh > 0)) sh = 270
    return { w: sw, h: sh }
  }
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function fillRect(g, x, y, w, h, col) {
    var ww = Math.round(Number(w) || 0)
    var hh = Math.round(Number(h) || 0)
    if (!(ww > 0) || !(hh > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x) + ww, Math.round(y) + hh, col | 0) } catch (e) {}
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
  var widthCacheN = 0
  function strWidth(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    var v = widthCache[s]
    if (v !== undefined) return v
    var w = 0
    try { w = Number(font.width(s)) } catch (e) { w = s.length * 6 }
    if (!isFinite(w)) w = s.length * 6
    if (widthCacheN > 400) { widthCache = {}; widthCacheN = 0 }
    widthCache[s] = w
    widthCacheN++
    return w
  }
  function drawCentered(g, font, text, cx, y, color, shadow) {
    var w = strWidth(font, text)
    drawStr(g, font, text, Math.round(cx - w / 2), y, color, shadow)
  }
  function drawRight(g, font, text, right, y, color, shadow) {
    var w = strWidth(font, text)
    drawStr(g, font, text, Math.round(right - w), y, color, shadow)
  }
  function argb(a, hex) {
    var aa = Math.round(Number(a) || 0)
    if (aa < 0) aa = 0
    if (aa > 255) aa = 255
    return ((aa << 24) | (Math.floor(Number(hex) || 0) & 0xFFFFFF)) | 0
  }
  // 두 색 혼합 (t=0 → a, t=1 → b)
  function mixHex(a, b, t) {
    var k = Number(t)
    if (!(k >= 0)) k = 0
    if (k > 1) k = 1
    var ar = (a >> 16) & 0xFF, ag = (a >> 8) & 0xFF, ab = a & 0xFF
    var br = (b >> 16) & 0xFF, bg = (b >> 8) & 0xFF, bb = b & 0xFF
    var r = Math.round(ar + (br - ar) * k)
    var g2 = Math.round(ag + (bg - ag) * k)
    var bl = Math.round(ab + (bb - ab) * k)
    return ((r << 16) | (g2 << 8) | bl) & 0xFFFFFF
  }

  // ── 로아풍 금속 프레임 ─────────────────────────────────────────────
  function drawMetalFrame(g, px, py, accent, bright) {
    // 바깥 금빛 테두리 (2px) — 모서리는 밝은 금빛
    fillRect(g, px - 2, py - 2, BAR_W + 4, BAR_H + 4, argb(235, COL_GOLD_DK))
    fillRect(g, px - 2, py - 2, BAR_W + 4, 1, argb(255, COL_GOLD))
    fillRect(g, px - 2, py + BAR_H + 1, BAR_W + 4, 1, argb(255, COL_GOLD))
    fillRect(g, px - 2, py - 2, 1, BAR_H + 4, argb(255, COL_GOLD))
    fillRect(g, px + BAR_W + 1, py - 2, 1, BAR_H + 4, argb(255, COL_GOLD))
    // 모서리 금빛 장식
    fillRect(g, px - 2, py - 2, 4, 2, argb(255, COL_GOLD_HI))
    fillRect(g, px + BAR_W - 2, py - 2, 4, 2, argb(255, COL_GOLD_HI))
    fillRect(g, px - 2, py + BAR_H, 4, 2, argb(255, COL_GOLD_HI))
    fillRect(g, px + BAR_W - 2, py + BAR_H, 4, 2, argb(255, COL_GOLD_HI))
    // 각진 어두운 금속 몸통 + 위/아래 베벨
    fillRect(g, px, py, BAR_W, BAR_H, argb(242, COL_METAL))
    fillRect(g, px, py + 1, BAR_W, 1, argb(150, COL_METAL_HI))
    fillRect(g, px, py + BAR_H - 2, BAR_W, 1, argb(210, COL_METAL_LO))
    fillRect(g, px, py + 1, 1, BAR_H - 2, argb(110, COL_METAL_HI))
    fillRect(g, px + BAR_W - 1, py + 1, 1, BAR_H - 2, argb(160, COL_METAL_LO))
    // 상단 중앙 원소색 가는 라인 (장식)
    if (accent !== undefined) {
      fillRect(g, px + BAR_W / 2 - 24, py, 48, 1, argb(220, accent))
      if (bright !== undefined) fillRect(g, px + BAR_W / 2 - 10, py, 20, 1, argb(255, bright))
    }
  }

  // ── 캐스팅 바 ────────────────────────────────────────────────────
  //   게이지 본체 — 원소색 세로 그라데이션 (위 밝음 → 아래 진함)
  function drawGaugeBody(g, bx, by, bw, bh, c1, c2) {
    var rows = bh
    if (rows < 1) rows = 1
    var r
    for (r = 0; r < rows; r++) {
      var t = (rows <= 1) ? 0 : (r / (rows - 1))
      var col
      if (t < 0.3) col = mixHex(c2, c1, t / 0.3)
      else col = mixHex(c1, 0x000000, ((t - 0.3) / 0.7) * 0.42)
      fillRect(g, bx, by + r, bw, 1, argb(255, col))
    }
  }
  function drawActive(g, font, px, py, now) {
    var c1 = cast.c1 & 0xFFFFFF
    var c2 = cast.c2 & 0xFFFFFF
    var progress = (now - cast.start) / cast.total
    if (!(progress >= 0)) progress = 0
    if (progress > 1) progress = 1
    drawMetalFrame(g, px, py, c1, c2)
    // 상단 — 스킬명 (중앙) · 남은 초 (오른쪽)
    var title = cast.skillName ? cast.skillName : (cast.el + ' 원소 마법탄')
    var remMs = cast.total - (now - cast.start)
    if (remMs < 0) remMs = 0
    var secTxt = (Math.round(remMs / 100) / 10).toFixed(1) + 's'
    var pctTxt = Math.round(progress * 100) + '%'
    var rightTxt = secTxt + ' ' + pctTxt
    var tw = strWidth(font, title)
    var rightW = strWidth(font, rightTxt)
    // 스킬명 — 오른쪽 남은 초·% 와 겹치지 않으면 정중앙, 아니면 왼쪽 정렬
    if (tw + rightW + 18 <= BAR_W) drawCentered(g, font, title, px + BAR_W / 2, py + 5, argb(255, COL_CREAM), true)
    else drawStr(g, font, title, px + 8, py + 5, argb(255, COL_CREAM), true)
    drawRight(g, font, rightTxt, px + BAR_W - 8, py + 5, argb(255, COL_GOLD_HI), true)
    // 게이지 — 트랙 + 원소색 그라데이션 + 선두 하이라이트 커서
    var bx = px + 8, by = py + 20, bw = BAR_W - 16, bh = 7
    fillRect(g, bx - 1, by - 1, bw + 2, bh + 2, argb(235, COL_GOLD_DK))
    fillRect(g, bx, by, bw, bh, argb(255, 0x191522))
    fillRect(g, bx, by, bw, 1, argb(120, 0x000000))
    var fillW = Math.round(bw * progress)
    if (fillW > 0) {
      drawGaugeBody(g, bx, by, fillW, bh, c1, c2)
      // 게이지 위 잔잔한 하이라이트 라인
      fillRect(g, bx, by, fillW, 1, argb(130, 0xFFFFFF))
      // 선두 하이라이트 커서 — 금빛 테두리 + 흰빛 코어 + 위로 솟은 불꼭지
      var cx = bx + fillW
      fillRect(g, cx - 3, by - 1, 3, bh + 2, argb(105, c2))
      fillRect(g, cx - 1, by - 2, 3, bh + 4, argb(245, COL_GOLD_HI))
      fillRect(g, cx, by - 2, 1, bh + 4, argb(255, 0xFFFFFF))
      fillRect(g, cx - 1, by - 4, 3, 2, argb(255, 0xFFFFFF))
      fillRect(g, cx - 1, by - 5, 1, 1, argb(220, COL_GOLD_HI))
    }
  }
  // 완료 플래시 — 금빛-원소가 한 번 번쩍 (0.18초)
  function drawFlash(g, px, py, now) {
    if (!flash || !(flash.until > now) || !flash.fire) return
    var k = (flash.until - now) / FLASH_MS
    if (k < 0) k = 0
    if (k > 1) k = 1
    var c1 = flash.c1 & 0xFFFFFF
    var c2 = flash.c2 & 0xFFFFFF
    // 금빛 프레임 밝아짐
    fillRect(g, px - 2, py - 2, BAR_W + 4, 1, argb(Math.round(200 + 55 * k), COL_GOLD_HI))
    fillRect(g, px - 2, py + BAR_H + 1, BAR_W + 4, 1, argb(Math.round(200 + 55 * k), COL_GOLD_HI))
    // 몸통 — 금빛 → 원소색으로 번지는 짧은 섬광
    fillRect(g, px, py, BAR_W, BAR_H, argb(Math.round(90 + 130 * k), mixHex(COL_GOLD_HI, c1, 1 - k)))
    // 게이지 전체 원소색 플래시 + 흰빛 선두
    var bx = px + 8, by = py + 20, bw = BAR_W - 16, bh = 7
    drawGaugeBody(g, bx, by, bw, bh, c1, c2)
    fillRect(g, bx, by, bw, bh, argb(Math.round(140 * k), COL_GOLD_HI))
    fillRect(g, bx, by, bw, 2, argb(Math.round(220 * k), 0xFFFFFF))
  }
  function drawFail(g, font, px, py) {
    drawMetalFrame(g, px, py, 0xC9363B, 0xFF8A80)
    fillRect(g, px, py, BAR_W, BAR_H, argb(215, 0x1A0D10))
    fillRect(g, px - 2, py - 2, BAR_W + 4, 1, argb(255, 0xFF8A80))
    var text = fail.text
    var tw = strWidth(font, text)
    var sc = 1
    if (tw > BAR_W - 16 && tw > 0) sc = (BAR_W - 16) / tw
    if (sc < 0.62) sc = 0.62
    if (sc < 1) {
      try {
        g.pose().pushPose()
        g.pose().translate(px + BAR_W / 2 - tw * sc / 2, py + 12, 0)
        g.pose().scale(sc, sc, 1)
        drawStr(g, font, text, 0, 0, argb(255, 0xFFB3AC), true)
        try { g.pose().popPose() } catch (eP) {}
      } catch (e0) { drawCentered(g, font, text, px + BAR_W / 2, py + 12, argb(255, 0xFFB3AC), true) }
    } else {
      drawCentered(g, font, text, px + BAR_W / 2, py + 12, argb(255, 0xFFB3AC), true)
    }
  }
  function onRender(event) {
    // 2026-12-31 프레임 최적화 — 캐스팅·완료 플래시·실패 표시가 모두 없으면 자바 객체를 읽기 전에 바로 빠진다.
    var now = Date.now()
    var hasCast = !!cast
    var hasFlash = !!(flash && flash.fire && flash.until > now)
    var hasFail = !!(fail && fail.until > now)
    if (!hasCast && !hasFlash && !hasFail) return
    var g = evGui(event)
    if (!g) return
    if (!mc || !mc.player || !mc.level) return
    var heEditing = !!(HudEditApi && typeof HudEditApi.isEditing === 'function' && HudEditApi.isEditing())
    if (screenOpen() && !heEditing) return
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    if (!isRrpgClient()) return
    var font = null
    try { font = mc.font } catch (eF) { font = null }
    if (!font) return
    var size = screenSize(g)
    var px = Math.floor((size.w - BAR_W) / 2)
    var py = castBarY(size.w, size.h)
    // HUD 편집(2026-12-30) — 숨김·오프셋·배율. 기본값이면 pose 변환 없음(0px 동일)
    var heOff = null
    if (HudEditApi && typeof HudEditApi.getOffset === 'function') {
      heOff = HudEditApi.getOffset('mage_cast', size.w, size.h)
      if (heOff && heOff.hidden) return
    }
    var hePose = false
    if (heOff && heOff.active && HudEditApi && typeof HudEditApi.beginPose === 'function') {
      hePose = !!HudEditApi.beginPose(g, 'mage_cast', px - 2, py - 2, BAR_W + 4, BAR_H + 4)
    }
    try {
      if (hasCast) drawActive(g, font, px, py, now)
      else if (hasFail) drawFail(g, font, px, py)
      else if (hasFlash) drawFlash(g, px, py, now)
    } finally {
      if (hePose && HudEditApi && typeof HudEditApi.endPose === 'function') { try { HudEditApi.endPose(g) } catch (eHeP) {} }
    }
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  try {
    NetworkEvents.dataReceived(CH, function (event) {
      safe('packet', function () { onCastPacket(event) })
    })
  } catch (eReg1) { console.error(TAG + ' ' + CH + ' 등록 실패: ' + eReg1) }

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function () { safe('tick', function () { onClientTick() }) })
    }
  } catch (eReg2) { console.error(TAG + ' ClientEvents.tick 등록 실패: ' + eReg2) }

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.loggedIn === 'function') {
      ClientEvents.loggedIn(function () { resetAll() })
    }
  } catch (eReg3) {}
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.loggedOut === 'function') {
      ClientEvents.loggedOut(function () { resetAll() })
    }
  } catch (eReg4) {}

  function registerRender() {
    try {
      NativeEvents.onEvent('LOW', POST_EVENT, function (event) {
        safe('render', function () { onRender(event) })
      })
      return true
    } catch (e1) {
      try {
        NativeEvents.onEvent(POST_EVENT, function (event) {
          safe('render', function () { onRender(event) })
        })
        return true
      } catch (e2) {
        console.error(TAG + ' RenderGuiEvent$Post 등록 실패: ' + e2)
        return false
      }
    }
  }
  registerRender()

  // ── QA·다른 스크립트용 다리 (새 global 키 없이 기존 MC.cli 속성만 채운다) ──
  try {
    MC.cli = {
      CH: CH,
      BAR_W: BAR_W,
      BAR_H: BAR_H,
      BAR_BOTTOM: BAR_BOTTOM,
      CAST_GAP: CAST_GAP,
      hudScaleOf: hudScaleOf,
      castBarY: castBarY,
      FLASH_MS: FLASH_MS,
      onCastPacket: onCastPacket,
      onClientTick: onClientTick,
      onRender: onRender,
      isRrpgClient: isRrpgClient,
      failTextOf: failTextOf,
      primedSkillOf: function () { return primed },
      stateOf: function () {
        return {
          casting: !!cast,
          cast: cast,
          flash: flash,
          fail: fail,
          primed: primed
        }
      },
      resetAll: resetAll
    }
  } catch (eCli) {}

  // HUD 편집 등록(2026-12-30) — 기본 자리: 화면 하단 중앙 · 스킬 바 위 6px · 프레임 포함 BAR_W+4 × BAR_H+4
  try {
    if (HudEditApi && typeof HudEditApi.register === 'function') {
      HudEditApi.register('mage_cast', {
        label: '법사 캐스팅 바',
        bounds: function (w, h) {
          var px = Math.floor((w - BAR_W) / 2)
          var py = castBarY(w, h)
          return { x: px - 2, y: py - 2, w: BAR_W + 4, h: BAR_H + 4 }
        }
      })
    }
  } catch (eHeReg) {}

  console.info(TAG + ' 클라 준비 완료 — 로아풍 금속 캐스팅 바(금빛 테두리 · 원소색 그라데이션 · 선두 커서 · 스킬명/남은 초 · 0.18초 완료 플래시) · 스킬 선택 동기화 · 우클릭 해제/GUI 취소(' + CH + ')')
})()
