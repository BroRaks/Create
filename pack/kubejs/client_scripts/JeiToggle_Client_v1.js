// kubejs/client_scripts/JeiToggle_Client_v1.js
// JEI 기본 숨김 + [검색]/[검색 닫기] 버튼 — Life_Client_v17.js 와 독립된 스크립트
//
//  · JEI 의 오버레이 켜짐/꺼짐 값(mezz.jei.common.Internal#getClientToggleState)은
//    파일에 남지 않고 게임을 켤 때마다 '켜짐'으로 시작한다.
//    → 월드에 들어갈 때마다 한 번 끈다. 이후 켜고 끄기는 [검색] 버튼이나
//      JEI 원래 키(Ctrl+O) 그대로.
//  · 버튼 자리: 화면 오른쪽 하단 구석, JEI 구성(렌치) 버튼 자리 그대로.
//    JEI 19.76 에는 구성 버튼을 끄는 공식 설정이 없어서(ClientConfig 확인),
//    높이 20 버튼이 렌치 버튼(20x20, 오른쪽/아래 6px 여백)을 완전히 덮고
//    클릭도 먼저 가로채 취소한다. JEI 가 켜져 검색창이 떠도 렌치는 안 보인다.
//  · 재료 목록 열 수는 최대 7열로 제한한다. 기본값 9열이면 오른쪽 정렬
//    목록이 인벤토리 오른쪽 장신구 패널(64px)까지 덮기 때문이다. 7열보다 적게
//    맞춰 둔 개인 설정(예: 6열)은 존중해서 올리지 않고, 7열을 넘을 때만 내린다.
//    공식 설정 키는 config/jei/jei-client.ini [ingredientList] maxColumns
//    (기본 9, 최소 2) 이지만, 그 파일은 패처 preserve 규칙(config/*-client.toml만 보존)에
//    안 걸려 패치마다 덮어써지므로, 런타임 API
//    Internal.getClientConfigs().getIngredientListConfig().maxColumns().set()
//    으로 월드 입장 때 한 번 적용한다.
//  · JEI 가 없으면 아무것도 등록하지 않는다.
//
//  Rhino 주의: 최상위 이름 없음(IIFE) · Java 콜백 안은 var 만.
;(function () {
  var TAG = '[JeiToggle] '
  var $Minecraft = null
  var $Internal = null
  var $ACS = null
  try { $Minecraft = Java.loadClass('net.minecraft.client.Minecraft') } catch (e) { return }
  try { $Internal = Java.loadClass('mezz.jei.common.Internal') } catch (e2) { $Internal = null }
  if ($Internal === null) { console.info(TAG + 'JEI 없음 — 꺼짐'); return }
  try {
    $ACS = Java.loadClass('net.minecraft.client.gui.screens.inventory.AbstractContainerScreen')
  } catch (e3) { console.error(TAG + '화면 클래스 로드 실패: ' + e3); return }

  var logged = {}
  function logOnce(tag, err) {
    if (logged[tag]) return
    logged[tag] = true
    console.error(TAG + tag + ': ' + err)
  }

  // JEI 가 아직 안 떴으면 예외 → null
  function state() {
    try { return $Internal.getClientToggleState() } catch (e) { return null }
  }
  function shown() {
    var s = state()
    try { return s !== null && !!s.isOverlayEnabled() } catch (e) { return false }
  }
  function setShown(on) {
    var s = state()
    if (s === null) return
    try { if (!!s.isOverlayEnabled() !== !!on) s.toggleOverlayEnabled() } catch (e) { logOnce('켜고 끄기', e) }
  }
  function toggle() { userToggled = true; setShown(!shown()) }

  // 재료 목록 열 수 — 최대 7열 상한만 강제한다 (그보다 적은 개인 설정은 존중).
  var MAX_COLUMNS = 7 // 제작 패널을 가리지 않게 한 열 줄임
  var $Integer = null
  try { $Integer = Java.loadClass('java.lang.Integer') } catch (eInt) { $Integer = null }
  function capColumns() {
    var cfg = null
    var val = null
    var cur = 0
    try {
      cfg = $Internal.getClientConfigs()
      if (!cfg) return false
      val = cfg.getIngredientListConfig().maxColumns()
      cur = Number(val.get())   // Rhino: Java Integer 는 Number() 로 풀어야 === 비교가 된다
      if (cur > MAX_COLUMNS) {
        val.set($Integer ? $Integer.valueOf(MAX_COLUMNS) : MAX_COLUMNS)
        console.info(TAG + '재료 목록 열 수 ' + cur + ' → ' + MAX_COLUMNS + ' (상한)')
      }
      return true
    } catch (err) {
      logOnce('열 수 제한', err)
      return false
    }
  }

  // 월드에 들어갈 때마다 숨긴다. JEI 가 늦게 뜨거나(상태가 뒤늦게 '켜짐'으로 초기화)
  // 입장 직후 다시 켜지는 레이스가 있어, 입장 후 5초 동안은 켜져 있으면 다시 끈다.
  // 단, [검색] 버튼을 직접 누르면 그 뒤로는 건드리지 않는다.
  // 월드를 나가면 초기화해서 다음 입장 때 다시 숨긴다.
  var hideUntilTick = 0
  var userToggled = false
  var columnsDone = false
  var tickCount = 0
  try {
    ClientEvents.tick(function (event) {
      // ★ Java 콜백 — var 만
      var mc = null
      var s = null
      tickCount++
      if (tickCount % 5 !== 0) return
      try {
        mc = $Minecraft.getInstance()
        if (!mc || !mc.player) { hideUntilTick = 0; userToggled = false; columnsDone = false; return }
        if (hideUntilTick === 0) hideUntilTick = tickCount + 100 // 입장 후 5초
        if (!columnsDone) columnsDone = capColumns()
        // 메뉴 › 'JEI 자동 숨김' 설정이 꺼져 있으면 자동으로 끄지 않는다 (열 수 상한은 그대로)
        try {
          if (typeof global !== 'undefined' && global && global.MenuCore && typeof global.MenuCore.cfgInt === 'function' && global.MenuCore.cfgInt('jeiAutoHide') === 0) return
        } catch (eMenu) {}
        if (userToggled || tickCount > hideUntilTick) return
        s = state()
        if (s === null) return
        if (s.isOverlayEnabled()) s.toggleOverlayEnabled()
      } catch (err) { logOnce('기본 숨김', err) }
    })
  } catch (eTick) { logOnce('틱 등록', eTick) }

  // ------------------------------------------------------------
  // [검색] 버튼 — 베이지 양피지, 높이 20(JEI 렌치 버튼과 같은 높이로 덮는다),
  // 돋보기 7x7 + 글자. 오른쪽 끝 6px · 아래 6px = 렌치 버튼 자리.
  // ------------------------------------------------------------
  var BTN_H = 20
  var MARGIN = 6
  var LABEL_OFF = '검색'
  var LABEL_ON = '검색 닫기'
  var PAL = { hi: (0xFFBAAB8E | 0), lo: (0xFFA89877 | 0), edge: (0xFF7E6F52 | 0), text: (0xFF4E4536 | 0) }
  var C_HOVER = (0x28000000 | 0)
  // 돋보기 도트 (참고 아이콘 jei.png 7x7 을 픽셀 맵으로 옮김 — 텍스처 파일 없이 그린다)
  var ICON = [
    '.XXX...',
    'X...X..',
    'X...X..',
    'X...X..',
    '.XXXX..',
    '....XX.',
    '.....XX'
  ]

  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  var drawStrOk = true
  function drawText(g, font, str, x, y, color) {
    var s = String(str)
    if (drawStrOk) {
      try { g[DRAW_STR_SIG](font, s, Math.round(x), Math.round(y), color, false); return }
      catch (err) { drawStrOk = false; logOnce('쉐도우 없는 drawString 불가', err) }
    }
    try { g.drawString(font, Text.string(s), Math.round(x), Math.round(y), color) } catch (e2) {}
  }
  function box(g, x, y, w, h, color) { if (w > 0 && h > 0) g.fill(x, y, x + w, y + h, color) }
  function drawButton(g, font, r, label, hover) {
    var sp = Math.round((r.h - 2) * 0.5)
    var sp2 = Math.round(r.h * 0.5)
    var ix = 0
    var iy = 0
    box(g, r.x + 1, r.y + 1, r.w - 2, sp, PAL.hi)
    box(g, r.x + 1, r.y + 1 + sp, r.w - 2, r.h - 2 - sp, PAL.lo)
    box(g, r.x + 1, r.y, r.w - 2, 1, PAL.hi)
    box(g, r.x + 1, r.y + r.h - 1, r.w - 2, 1, PAL.edge)
    box(g, r.x, r.y + 1, 1, sp2 - 1, PAL.hi)
    box(g, r.x + r.w - 1, r.y + 1, 1, sp2 - 1, PAL.hi)
    box(g, r.x, r.y + sp2, 1, r.h - sp2 - 1, PAL.edge)
    box(g, r.x + r.w - 1, r.y + sp2, 1, r.h - sp2 - 1, PAL.edge)
    if (hover) box(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, C_HOVER)
    for (iy = 0; iy < 7; iy++) {
      for (ix = 0; ix < 7; ix++) {
        if (ICON[iy].charAt(ix) === 'X') box(g, r.x + 5 + ix, r.y + 6 + iy, 1, 1, PAL.text)
      }
    }
    drawText(g, font, label, r.x + 15, r.y + Math.floor((r.h - 9) / 2) + 1, PAL.text)
  }
  function inRect(mx, my, r) { return mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h }

  // 버튼 자리 — 컨테이너 창 공통, 화면 오른쪽 하단 구석(렌치 버튼 자리).
  // 컨테이너 창이 아니거나 JEI 가 안 떴으면 null.
  function spotFor(s) {
    var font = null
    var label = ''
    var w = 0
    if (!s || !(s instanceof $ACS) || state() === null) return null
    font = $Minecraft.getInstance().font
    label = shown() ? LABEL_ON : LABEL_OFF
    w = font.width(label) + 20   // 왼쪽 여백 5 + 아이콘 7 + 틈 3 + 글자 + 오른쪽 여백 5
    return { x: s.width - MARGIN - w, y: s.height - MARGIN - BTN_H, w: w, h: BTN_H, label: label }
  }

  function onNative(priority, className, label, fn) {
    var handler = function (event) {
      // ★ Java 콜백 — var 만
      try { fn(event) } catch (err) { logOnce(label, err) }
    }
    try {
      NativeEvents.onEvent(priority, className, handler)
      return true
    } catch (e) {
      try {
        NativeEvents.onEvent(className, handler)
        return true
      } catch (e2) {
        console.error(TAG + className + ' 등록 실패: ' + e2)
        return false
      }
    }
  }

  // 그리기: JEI 오버레이(렌치 버튼 포함)보다 나중에 그려지도록 low 우선순위 + z 250
  onNative('low', 'net.neoforged.neoforge.client.event.ScreenEvent$Render$Post', '버튼 그리기', function (event) {
    var s = null
    var r = null
    var g = null
    var pose = null
    var pushed = false
    try {
      s = event.getScreen()
      r = spotFor(s)
      if (!r) return
      g = event.getGuiGraphics()
      pose = g.pose()
      pose.pushPose()
      pushed = true
      pose.translate(0, 0, 250)
      drawButton(g, $Minecraft.getInstance().font, r, r.label, inRect(event.getMouseX(), event.getMouseY(), r))
    } finally {
      if (pushed) { try { pose.popPose() } catch (errP) {} }
    }
  })

  // 클릭: JEI 구성 버튼보다 먼저 가로채도록 high 우선순위 + 이벤트 취소
  onNative('high', 'net.neoforged.neoforge.client.event.ScreenEvent$MouseButtonPressed$Pre', '버튼 클릭', function (event) {
    var s = null
    var r = null
    if (event.getButton() !== 0) return
    s = event.getScreen()
    r = spotFor(s)
    if (!r || !inRect(event.getMouseX(), event.getMouseY(), r)) return
    event.setCanceled(true)   // JEI 구성 버튼 클릭과 창 바깥 클릭(아이템 버리기)을 막는다
    toggle()
  })

  console.info(TAG + '로드 — 월드 들어가면 JEI 숨김 · [검색] 버튼(오른쪽 하단, JEI 구성 버튼 자리)')
})()
