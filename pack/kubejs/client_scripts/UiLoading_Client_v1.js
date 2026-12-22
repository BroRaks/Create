// kubejs/client_scripts/UiLoading_Client_v1.js
// ⏳ 커스텀 UI 로딩 화면 — 클라이언트 (v1 · 2026-12-22)
//   필요: kubejs/startup_scripts/UiLoading_Shared_v1.js (global.UiLoading)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 상점/우편함/거래소/출석/랭킹/파티/생활/프로필/청크/이름변경/메뉴/
//     그룹 보이스/강화/각인/감정 화면을 여는 요청을 보내는 순간
//     베이지 톤 로딩 화면을 먼저 띄운다 (요청 훅은 각 화면 runCommand 등).
//   · 서버 응답이 도착해 실제 화면이 열리면 그 화면이 이 화면을 교체한다.
//   · 5초 안에 응답이 없으면 늦어진다는 안내를 띄우고, [닫기]/ESC 로
//     언제든 닫을 수 있다 (닫아도 서버 요청 자체는 취소되지 않는다).
//   · 모루(강화)/마법부여대(각인)/숫돌(감정) 우클릭도 같은 로딩을 띄우고,
//     점검 등으로 서버가 force_close 를 보내면 로딩을 내린다.
//
// ── 그리기 규칙 (다른 화면과 같다) ───────────────────────────────
//   · 베이지 톤: 슬롯 #A99B84 · 글자 #453D33 · 판 #D6CCB7/#C5B9A1.
//   · 기존 화면 틀/레이아웃은 건드리지 않는다 (별도 화면으로 교체만 됨).
//   · 글자 그림자 없음: drawString shadow=false (EditBox 가 없어
//     setTextShadow 대상 자체가 없다). 글자 겹침 없이 줄 간격 고정.
//   · g.fill 은 끝점 좌표 → fillRect 헬퍼만. 8자리 색은 |0.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(function () {
  'use strict'

  var UL = (typeof global !== 'undefined' && global) ? global.UiLoading : null
  if (!UL) {
    console.error('[로딩] kubejs/startup_scripts/UiLoading_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var logTag = '[로딩] '
  var TIMEOUT_MS = Number(UL.TIMEOUT_MS) || 5000

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var mc = McMinecraft.getInstance()
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e0) { McScreen = null }
  if (!McScreen) { console.error(logTag + 'Screen 클래스를 읽지 못했습니다.'); return }

  var C = {
    ink: (0xFF453D33 | 0),
    inkSoft: (0xFF6B6152 | 0),
    paper: (0xFFD6CCB7 | 0),
    paperDk: (0xFFC5B9A1 | 0),
    slot: (0xFFA99B84 | 0),
    slotDk: (0xFF8A7C64 | 0),
    edge: (0xFF453D33 | 0),
    btn: (0xFFC5B9A1 | 0),
    btnHi: (0xFFD6CCB7 | 0),
    dim: (0x66000000 | 0)
  }
  var PANEL_W = 252
  var PANEL_H = 118

  var currentScreen = null
  var state = { title: '', shownAt: 0 }

  function nowMs() { return Date.now() }
  function fillRect(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), col | 0) } catch (e) {}
  }
  function frameRect(g, x, y, w, h, col) {
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    // 그림자 끔(false) — 밝은 베이지 판 위 이중 그림자 방지
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, color | 0, false); return }
    } catch (e0) {}
    try { g.drawString(font, s, x0, y0, color | 0, false); return } catch (e1) {}
    try { g.drawString(font, s, x0, y0, color | 0) } catch (e2) {}
  }
  function strW(font, text) {
    var s = String(text === undefined || text === null ? '' : text)
    try { return Number(font.width(s)) || 0 } catch (e) { return s.length * 6 }
  }
  function drawCenter(g, font, text, cx, y, color) {
    drawStr(g, font, text, Math.round(cx - strW(font, text) / 2), y, color)
  }
  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }
  function isOurs(scr) {
    return !!scr && scr === currentScreen
  }
  function closeNow() {
    if (!isOurs(mc.screen)) { currentScreen = null; return false }
    currentScreen = null
    try { mc.setScreen(null) } catch (e) {}
    return true
  }

  function show(title) {
    try {
      if (!mc || !mc.player) return false
    } catch (eP) { return false }
    state.title = String(title || '화면')
    state.shownAt = nowMs()
    if (isOurs(mc.screen)) return true // 이미 로딩 중 — 제목/시간만 갱신
    var scr = new JavaAdapter(McScreen, {
      init: function () { this.super$init() },

      renderBackground: function (g, mx, my, partialTick) {},

      render: function (g, mx, my, partialTick) {
        try { this.super$renderBackground(g, mx, my, partialTick) } catch (eBg) {}
        var font = this.font
        var sw = this.width
        var sh = this.height
        fillRect(g, 0, 0, sw, sh, C.dim)
        var px = Math.round((sw - PANEL_W) / 2)
        var py = Math.round((sh - PANEL_H) / 2)
        // 판 — 베이지 + 슬롯색 테두리 (기존 화면 틀과 같은 톤, 틀 자체는 안 건드림)
        fillRect(g, px, py, PANEL_W, PANEL_H, C.paper)
        fillRect(g, px, py, PANEL_W, 22, C.paperDk)
        frameRect(g, px, py, PANEL_W, PANEL_H, C.slotDk)
        frameRect(g, px + 3, py + 3, PANEL_W - 6, PANEL_H - 6, C.slot)
        var cx = px + PANEL_W / 2
        drawCenter(g, font, state.title, cx, py + 7, C.ink)

        var elapsed = nowMs() - state.shownAt
        var timedOut = elapsed >= TIMEOUT_MS
        // 점 3개 — 0.4초마다 하나씩 켜진다
        var step = Math.floor(elapsed / 400) % 3
        var i
        for (i = 0; i < 3; i++) {
          var dx = cx - 22 + i * 18
          fillRect(g, dx, py + 38, 10, 10, i === step ? C.slotDk : C.slot)
          frameRect(g, dx, py + 38, 10, 10, C.edge)
        }
        if (timedOut) {
          drawCenter(g, font, '서버 응답이 늦어지고 있어요.', cx, py + 58, C.ink)
          drawCenter(g, font, '잠시 더 기다리거나 닫고 다시 열어 주세요.', cx, py + 72, C.inkSoft)
        } else {
          drawCenter(g, font, '불러오는 중이에요…', cx, py + 58, C.ink)
          drawCenter(g, font, '잠시만 기다려 주세요.', cx, py + 72, C.inkSoft)
        }
        // 닫기 버튼 — 타임아웃 전에도 항상 누를 수 있다
        var bw = 72
        var bh = 20
        var bx = Math.round(cx - bw / 2)
        var by = py + PANEL_H - bh - 10
        var hov = hit(mx, my, bx, by, bw, bh)
        fillRect(g, bx, by, bw, bh, hov ? C.btnHi : C.btn)
        frameRect(g, bx, by, bw, bh, C.slotDk)
        drawCenter(g, font, '닫기', cx, by + 6, C.ink)
        this.__closeRect = { x: bx, y: by, w: bw, h: bh }
      },

      mouseClicked: function (mx, my, button) {
        try { if (this.super$mouseClicked(mx, my, button)) return true } catch (eS) {}
        if (button !== 0) return false
        var r = this.__closeRect
        if (r && hit(mx, my, r.x, r.y, r.w, r.h)) { closeNow(); return true }
        return false
      },

      keyPressed: function (keyCode, scanCode, modifiers) {
        if (keyCode === 256) { closeNow(); return true } // ESC
        try { return this.super$keyPressed(keyCode, scanCode, modifiers) } catch (e) { return false }
      },

      removed: function () {
        if (currentScreen === this) currentScreen = null
      },

      isPauseScreen: function () { return false }
    }, Text.of(state.title + ' 불러오는 중'))
    currentScreen = scr
    try {
      mc.setScreen(scr)
    } catch (eSet) {
      console.error(logTag + '로딩 화면 전환 실패: ' + eSet)
      currentScreen = null
      return false
    }
    return true
  }

  // 클라 다리 (startup 그릇에만 넣는다 — global 새 키 금지 규칙)
  try {
    UL.cli.show = function (title) { return show(title) }
    UL.cli.hide = function () { return closeNow() }
    UL.cli.isShowing = function () { return isOurs(mc.screen) }
    UL.cli.debug = {
      state: function () { return { title: state.title, shownAt: state.shownAt, showing: isOurs(mc.screen) } }
    }
  } catch (eCli) {
    console.error(logTag + '다리 연결 실패: ' + eCli)
  }

  // 서버가 점검/거부로 창을 강제 종료하면 로딩도 내린다
  var FORCE_CLOSE = ['forge:force_close', 'engrave:force_close', 'appraise:force_close', 'shop:close']
  var fi
  for (fi = 0; fi < FORCE_CLOSE.length; fi++) {
    try {
      NetworkEvents.dataReceived(FORCE_CLOSE[fi], function (event) {
        try { closeNow() } catch (eFc) {}
      })
    } catch (eReg) {}
  }

  // 모루/마법부여대/숫돌 우클릭 — 서버 응답으로 열리는 창이라 클릭 순간 로딩
  // (클라이언트 BlockEvents 가 없는 환경이면 조용히 건너뛴다)
  var BLOCK_TITLES = [
    ['minecraft:anvil', '강화'],
    ['minecraft:chipped_anvil', '강화'],
    ['minecraft:damaged_anvil', '강화'],
    ['minecraft:enchanting_table', '각인'],
    ['minecraft:grindstone', '감정']
  ]
  try {
    if (typeof BlockEvents !== 'undefined' && BlockEvents && typeof BlockEvents.rightClicked === 'function') {
      var bi
      for (bi = 0; bi < BLOCK_TITLES.length; bi++) {
        (function (pair) {
          try {
            BlockEvents.rightClicked(pair[0], function (event) {
              try {
                var h = String(event.hand || '')
                if (h.toUpperCase().indexOf('OFF') >= 0) return
                if (mc.screen) return // 이미 창이 열려 있으면 건드리지 않는다
                show(pair[1])
              } catch (eClick) {}
            })
          } catch (eOne) {}
        })(BLOCK_TITLES[bi])
      }
    }
  } catch (eBlock) {}

  console.info(logTag + '준비 완료 — 서버 응답 대기 화면에 로딩 표시 (타임아웃 ' + Math.round(TIMEOUT_MS / 1000) + '초)')
})()
