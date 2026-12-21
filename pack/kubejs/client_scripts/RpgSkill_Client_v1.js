// kubejs/client_scripts/RpgSkill_Client_v1.js
// ⚔️ RRPG 직업 2단계 — 액티브 스킬 클라이언트 (v1 · 2026-12-21)
//   필요: startup_scripts/RpgLevel_Shared_v1.js · RpgSkill_Shared_v1.js
//         client_scripts/RpgLevel_Client_v1.js (rpg:state 수신 → global.RpgLevel.cli.state)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   1) 마나 HUD — KubejsRPG rpg_core.js 의 체력/마나 게이지 규칙을 옮겼다.
//      · 좌측 아래(8px 여백) · 폭 120px · 높이 10px · 파란 채움 · 가운데 "현재 / 최대" 글자.
//      · RRPG 차원(kubejs:rrpg) 안에서 법사·도사의 마나가 있을 때만 그린다.
//        생활 월드에서는 서버가 mana/manaMax 를 0 으로 보내므로 아예 그리지 않는다.
//   2) 구르기 신호 — Combat Roll(클라)의 RollManager.isRolling() 이 false→true 로 바뀌는
//      순간 서버 rpg:skill 채널로 { act:'rolled' } 를 보낸다. 서버는 도적의 '구르기 직후
//      우클릭(그림자 이동)' 판정에만 쓴다. 새 단축키는 없다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · drawString 시그니처 명시.
(function () {
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
  if (!R || !S) {
    console.error('[RPG스킬] RpgLevel_Shared_v1.js / RpgSkill_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RPG스킬] '
  var DIM = R.DIM
  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  // ── 색 — 좌측 아래 HUD 게이지 (슬롯 #A99B84 · 글자 #453D33 톤에 맞춘 테두리) ──
  var C = {
    border: (0xFFA99B84 | 0),
    borderHi: (0xFFF4F1EA | 0),
    track: (0xDD2A2620 | 0),
    fill: (0xFF3A6EB0 | 0),
    fillHi: (0xFF7FB2F0 | 0),
    fillLow: (0xFF8A5A9E | 0),
    text: (0xFFFFF9EC | 0),
    textShadow: (0xAA14120E | 0)
  }
  var BAR_W = 120
  var BAR_H = 10
  var MARGIN_X = 8
  var MARGIN_Y = 8

  function clientDimId() {
    var out = ''
    try {
      var lv = mc.level
      if (lv) {
        try { out = String(lv.dimension().location()) } catch (e0) { out = '' }
        if (!out || out === 'undefined') {
          try { var d0 = lv.dimension; if (d0 !== undefined && d0 !== null) out = String(d0) } catch (e1) {}
        }
      }
    } catch (e2) {}
    if (out === 'undefined' || out === 'null') out = ''
    return out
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
    if (!(sw > 0)) sw = 320
    if (!(sh > 0)) sh = 240
    return { w: sw, h: sh }
  }

  // ── 마나 HUD ────────────────────────────────────────────────────
  function drawManaBar(g, font, cur, max) {
    var size = screenSize(g)
    var bx = MARGIN_X
    var by = size.h - MARGIN_Y - BAR_H
    var ratio = max > 0 ? Math.max(0, Math.min(1, cur / max)) : 0
    // 바깥 테두리(밝은 위 · 어두운 아래) + 빈 칸
    fillRect(g, bx - 1, by - 1, BAR_W + 2, BAR_H + 2, C.border)
    fillRect(g, bx - 1, by - 1, BAR_W + 2, 1, C.borderHi)
    fillRect(g, bx, by, BAR_W, BAR_H, C.track)
    // 채움 — 위 2px 밝은 톤(KubejsRPG 게이지와 같은 위에서 내려오는 광원)
    var fw = Math.round((BAR_W - 2) * ratio)
    if (fw > 0) {
      fillRect(g, bx + 1, by + 1, fw, BAR_H - 2, ratio <= 0.2 ? C.fillLow : C.fill)
      fillRect(g, bx + 1, by + 1, fw, 2, C.fillHi)
      fillRect(g, bx + 1, by + BAR_H - 2, fw, 1, C.fillLow)
    }
    var label = '마나 ' + Math.floor(cur) + ' / ' + Math.floor(max)
    var w = 0
    try { w = Number(font.width(label)) } catch (eW) { w = label.length * 6 }
    var tx = bx + Math.round((BAR_W - w) / 2)
    drawStr(g, font, label, tx + 1, by + 2, C.textShadow, false)
    drawStr(g, font, label, tx, by + 1, C.text, false)
  }

  function onHud(event) {
    var g = null
    try { g = event.getGuiGraphics() } catch (e0) {}
    if (!g) { try { g = event.guiGraphics } catch (e1) {} }
    if (!g || !mc.player || !mc.level) return
    try { if (mc.screen != null) return } catch (eS) {}
    try { if (mc.options && mc.options.hideGui) return } catch (eH) {}
    var dim = clientDimId()
    if (!dim || dim.indexOf(DIM) < 0) return
    var st = null
    try { if (R.cli && typeof R.cli.state === 'function') st = R.cli.state() } catch (eSt) {}
    if (!st || !st.inRrpg) return
    if (!(st.manaMax > 0)) return
    var font = null
    try { font = mc.font } catch (eF) {}
    if (!font) return
    drawManaBar(g, font, Math.max(0, Number(st.mana) || 0), Math.max(1, Number(st.manaMax) || 1))
  }

  try {
    NativeEvents.onEvent('LOWEST', 'net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
      try { onHud(event) } catch (e) { logOnce('hud', e) }
    })
  } catch (e1) {
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.client.event.RenderGuiEvent$Post', function (event) {
        try { onHud(event) } catch (e) { logOnce('hud', e) }
      })
    } catch (e2) {
      console.error(TAG + 'RenderGuiEvent$Post 등록 실패: ' + e2)
    }
  }

  // ── 구르기(Combat Roll) 신호 ────────────────────────────────────
  var wasRolling = false
  var rollApiWarned = false
  function onClientTick() {
    try {
      var pl = mc.player
      if (!pl) { wasRolling = false; return }
      var rm = null
      try { if (typeof pl.getRollManager === 'function') rm = pl.getRollManager() } catch (e0) { rm = null }
      if (!rm) {
        if (!rollApiWarned) { rollApiWarned = true; logOnce('roll_api', 'Combat Roll RollManager 를 읽지 못해 구르기 신호를 보내지 못합니다.') }
        return
      }
      if (typeof rm.isRolling !== 'function') return
      var rolling = !!rm.isRolling()
      if (rolling && !wasRolling) {
        var dim = clientDimId()
        if (dim && dim.indexOf(DIM) >= 0) {
          try { if (typeof pl.sendData === 'function') pl.sendData(S.CH_REQ, { act: 'rolled' }) } catch (eSend) { logOnce('roll_send', eSend) }
        }
      }
      wasRolling = rolling
    } catch (e) { logOnce('tick', e) }
  }
  try {
    if (ClientEvents.tick) ClientEvents.tick(function () { onClientTick() })
  } catch (eTick) { console.error(TAG + ' ClientEvents.tick 등록 실패: ' + eTick) }
  try {
    if (ClientEvents.loggedIn) ClientEvents.loggedIn(function () { wasRolling = false })
  } catch (eLogin) {}

  console.info(TAG + '클라 v1 준비 완료 (마나 HUD · 구르기 신호)')
})()
