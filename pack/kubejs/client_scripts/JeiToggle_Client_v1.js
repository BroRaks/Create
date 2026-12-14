// kubejs/client_scripts/JeiToggle_Client_v1.js
// JEI 기본 숨김 + [검색]/[검색 닫기] 버튼 — Life_Client_v15.js 와 독립된 스크립트
//
//  · JEI 의 오버레이 켜짐/꺼짐 값(mezz.jei.common.Internal#getClientToggleState)은
//    파일에 남지 않고 게임을 켤 때마다 '켜짐'으로 시작한다.
//    → 월드에 들어갈 때마다 한 번 끈다. 이후 켜고 끄기는 [검색] 버튼이나
//      JEI 원래 키(Ctrl+O) 그대로.
//  · 버튼 자리: 플레이어 인벤토리 = 조합칸 아래 빈 자리(슬롯·위젯을 피해 훑는다),
//    상자·화로 등 다른 컨테이너 창 = 창 아래 오른쪽 끝(화면 밖이면 창 위 오른쪽).
//    인벤토리 안 자리가 없으면 Life UI 프레임·탭·장신구 패널·금액 판을 피해 창 아래로 물러난다.
//  · JEI 가 없으면 아무것도 등록하지 않는다.
//
//  Rhino 주의: 최상위 이름 없음(IIFE) · Java 콜백 안은 var 만.
;(function () {
  var TAG = '[JeiToggle] '
  var $Minecraft = null
  var $Internal = null
  var $ACS = null
  var $InvScreen = null
  var $AW = null
  try { $Minecraft = Java.loadClass('net.minecraft.client.Minecraft') } catch (e) { return }
  try { $Internal = Java.loadClass('mezz.jei.common.Internal') } catch (e2) { $Internal = null }
  if ($Internal === null) { console.info(TAG + 'JEI 없음 — 꺼짐'); return }
  try {
    $ACS = Java.loadClass('net.minecraft.client.gui.screens.inventory.AbstractContainerScreen')
    $InvScreen = Java.loadClass('net.minecraft.client.gui.screens.inventory.InventoryScreen')
    $AW = Java.loadClass('net.minecraft.client.gui.components.AbstractWidget')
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
  function toggle() { setShown(!shown()) }

  // 월드에 들어갈 때마다 한 번 숨긴다 — 들어온 뒤 JEI 가 늦게 떠도 잡히게 뜰 때까지 본다.
  // 월드를 나가면(player 없음) 초기화해서 다음 입장 때 다시 숨긴다.
  // 입장 뒤에는 건드리지 않으므로 버튼/Ctrl+O 로 켠 상태가 유지된다.
  var hidden = false
  var tickCount = 0
  try {
    ClientEvents.tick(function (event) {
      // ★ Java 콜백 — var 만
      var mc = null
      var s = null
      tickCount++
      if (tickCount % 10 !== 0) return
      try {
        mc = $Minecraft.getInstance()
        if (!mc || !mc.player) { hidden = false; return }
        if (hidden) return
        s = state()
        if (s === null) return
        if (s.isOverlayEnabled()) s.toggleOverlayEnabled()
        hidden = true
      } catch (err) { logOnce('기본 숨김', err) }
    })
  } catch (eTick) { logOnce('틱 등록', eTick) }

  // ------------------------------------------------------------
  // [검색] 버튼 — 베이지 양피지, 높이 14, 돋보기 7x7 + 글자
  // ------------------------------------------------------------
  var BTN_H = 14
  var EDGE = 2
  var GAP = 3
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
        if (ICON[iy].charAt(ix) === 'X') box(g, r.x + 5 + ix, r.y + 3 + iy, 1, 1, PAL.text)
      }
    }
    drawText(g, font, label, r.x + 15, r.y + Math.floor((r.h - 9) / 2) + 1, PAL.text)
  }
  function inRect(mx, my, r) { return mx >= r.x && mx < r.x + r.w && my >= r.y && my < r.y + r.h }
  // 1px 틈을 두고 겹치나
  function hits(a, b) { return a.x < b.x + b.w + 1 && b.x < a.x + a.w + 1 && a.y < b.y + b.h + 1 && b.y < a.y + a.h + 1 }
  function clearOf(r, obs) {
    var i = 0
    for (i = 0; i < obs.length; i++) if (hits(r, obs[i])) return false
    return true
  }
  function fitsScreen(s, r) {
    return r.x >= EDGE && r.y >= EDGE && r.x + r.w <= s.width - EDGE && r.y + r.h <= s.height - EDGE
  }

  // 슬롯 + 보이는 위젯 자리 (인벤토리 안/밖 공통 장애물)
  function slotWidgetObstacles(s, gl, gt) {
    var out = []
    var slots = null
    var kids = null
    var i = 0
    var sl = null
    var wd = null
    try {
      slots = s.getMenu().slots
      for (i = 0; i < slots.size(); i++) {
        sl = slots.get(i)
        if (sl.isActive()) out.push({ x: gl + sl.x - 1, y: gt + sl.y - 1, w: 18, h: 18 })
      }
    } catch (errS) { logOnce('칸 읽기', errS) }
    try {
      kids = s.children()
      for (i = 0; i < kids.size(); i++) {
        wd = kids.get(i)
        if ((wd instanceof $AW) && wd.visible) {
          out.push({ x: wd.getX(), y: wd.getY(), w: wd.getWidth(), h: wd.getHeight() })
        }
      }
    } catch (errW) { logOnce('위젯 읽기', errW) }
    return out
  }
  // 보이는 위젯 서명 — 레시피 책 버튼처럼 뒤늦게 숨겨지는 위젯이 있으면 캐시를 다시 계산한다
  function widgetSignature(s) {
    var kids = null
    var i = 0
    var wd = null
    var sig = ''
    try {
      kids = s.children()
      for (i = 0; i < kids.size(); i++) {
        wd = kids.get(i)
        if ((wd instanceof $AW) && wd.visible) {
          sig += wd.getX() + ',' + wd.getY() + ',' + wd.getWidth() + 'x' + wd.getHeight() + ';'
        }
      }
    } catch (err) { sig = '?' }
    return sig
  }

  // Life UI(Life_Client_v15.js) 요소 자리 — 인벤토리 밖으로 물러날 때 피한다.
  // 프레임 좌우 +18 · 위 +36 · 아래 +16, 탭 56x46(간격 2, 5개), 장신구 패널 88x168,
  // 금액 판은 프레임 아래 오른쪽(높이 22, 너비는 금액에 따라 늘어 넉넉히 140 으로 본다).
  function lifeObstacles(s, gl, gt, xsize, ysize) {
    var out = []
    var f = { x: gl - 18, y: gt - 36, w: xsize + 36, h: ysize + 52 }
    var dockX = f.x - 56
    var dockRight = false
    var dy = f.y + 10
    var jl = null
    var jx = f.x + f.w + 6
    var jy = f.y + Math.round((f.h - 168) / 2)
    var moneyRight = f.x + f.w
    var moneyY = f.y + f.h + 4
    out.push(f)
    if (dockX < 2) {
      if (f.x + f.w + 56 <= s.width - 2) { dockX = f.x + f.w; dockRight = true }
      else { dockX = Math.max(2, s.width - 56 - 2); dockRight = true }
    }
    if (dy + 240 > s.height - 2) dy = Math.max(2, s.height - 2 - 240)
    out.push({ x: dockX, y: dy, w: 56, h: 240 })
    // 장신구 패널 (Curios 화면에서는 Life UI 가 패널을 그리지 않는다)
    if (String(s.getClass().getName()).indexOf('CuriosScreen') < 0) {
      if (jy < 2) jy = 2
      if (jy + 168 > s.height - 2) jy = s.height - 2 - 168
      if (!dockRight && jx + 88 <= s.width - 2 && jy >= 2 && jy + 168 <= s.height - 2) {
        jl = { x: jx, y: jy, w: 88, h: 168 }
      } else if (f.y + f.h + 6 + 168 <= s.height - 2) {
        jl = { x: Math.max(2, Math.min(f.x + Math.round((f.w - 88) / 2), s.width - 2 - 88)), y: f.y + f.h + 6, w: 88, h: 168 }
      } else if (f.y - 6 - 168 >= 2) {
        jl = { x: Math.max(2, Math.min(f.x + Math.round((f.w - 88) / 2), s.width - 2 - 88)), y: f.y - 6 - 168, w: 88, h: 168 }
      }
      if (jl) {
        out.push(jl)
        if (jl.x >= f.x + f.w) moneyRight = jl.x + jl.w
      }
    }
    if (moneyY + 22 > s.height - 2) moneyY = Math.max(2, s.height - 2 - 22)
    out.push({ x: moneyRight - 140, y: moneyY, w: 140, h: 22 })
    return out
  }

  // 인벤토리 안 자리 — 조합칸 아래 줄(x 97~172)을 위에서부터 왼쪽부터 훑어 처음 비는 곳.
  // 위 = 조합칸 아래 끝(53), 아래 = 가방 첫 줄(83). 없으면 null.
  var INV_X0 = 97
  var INV_X1 = 172
  var INV_YS = [54, 55, 56, 57, 58, 59, 60, 61, 62, 63, 64, 65, 66, 67, 68]
  var invSpot = null
  function invSpotFor(s, gl, gt, w) {
    var key = ''
    var obs = null
    var i = 0
    var x = 0
    var r = null
    var found = null
    key = gl + '|' + gt + '|' + s.width + '|' + s.height + '|' + w + '|' + widgetSignature(s)
    if (invSpot !== null && invSpot.screen === s && invSpot.key === key) return invSpot.r
    obs = slotWidgetObstacles(s, gl, gt)
    obs.push({ x: gl + 25, y: gt + 7, w: 52, h: 72 })   // 캐릭터 그림
    for (i = 0; i < INV_YS.length && found === null; i++) {
      for (x = INV_X0; x + w <= INV_X1; x++) {
        r = { x: gl + x, y: gt + INV_YS[i], w: w, h: BTN_H }
        if (fitsScreen(s, r) && clearOf(r, obs)) { found = { x: r.x, y: r.y }; break }
      }
    }
    invSpot = { screen: s, key: key, r: found }
    return found
  }

  // 창 밖 자리 — 창 아래 오른쪽 끝이 기본. 장애물/화면 밖이면 왼쪽으로 비키고,
  // 그래도 안 되면 창 위 오른쪽, 그다음 아래쪽 줄로 내려가며 찾는다.
  function exteriorSpot(s, gl, gt, xsize, ysize, w, isInv) {
    var obs = slotWidgetObstacles(s, gl, gt)
    var right = isInv ? (gl + xsize + 18) : (gl + xsize)
    var belowY = isInv ? (gt + ysize + 16 + GAP) : (gt + ysize + GAP)
    var aboveY = isInv ? (gt - 36 - GAP - BTN_H) : (gt - GAP - BTN_H)
    var ys = [belowY, aboveY, belowY + BTN_H + GAP, belowY + (BTN_H + GAP) * 2, aboveY - BTN_H - GAP]
    var minX = Math.max(EDGE, gl - (isInv ? 74 : 20))
    var i = 0
    var x = 0
    var r = null
    if (isInv) obs = obs.concat(lifeObstacles(s, gl, gt, xsize, ysize))
    for (i = 0; i < ys.length; i++) {
      for (x = right - w; x >= minX; x--) {
        r = { x: x, y: ys[i], w: w, h: BTN_H }
        if (fitsScreen(s, r) && clearOf(r, obs)) return r
      }
    }
    return null
  }

  // 지금 상태의 버튼 자리·글자 — 컨테이너 창이 아니거나 JEI 가 안 떴으면 null
  function spotFor(s) {
    var font = null
    var label = ''
    var w = 0
    var gl = 0
    var gt = 0
    var xsize = 0
    var ysize = 0
    var p = null
    var r = null
    var isInv = false
    if (!s || !(s instanceof $ACS) || state() === null) return null
    font = $Minecraft.getInstance().font
    label = shown() ? LABEL_ON : LABEL_OFF
    w = font.width(label) + 20   // 왼쪽 여백 5 + 아이콘 7 + 틈 3 + 글자 + 오른쪽 여백 5
    gl = s.getGuiLeft()
    gt = s.getGuiTop()
    xsize = s.getXSize()
    ysize = s.getYSize()
    isInv = (s instanceof $InvScreen)
    if (isInv) {
      p = invSpotFor(s, gl, gt, w)
      if (p) return { x: p.x, y: p.y, w: w, h: BTN_H, label: label }
    }
    r = exteriorSpot(s, gl, gt, xsize, ysize, w, isInv)
    if (!r) return null
    r.label = label
    return r
  }

  function onNative(className, label, fn) {
    try {
      NativeEvents.onEvent(className, function (event) {
        // ★ Java 콜백 — var 만
        try { fn(event) } catch (err) { logOnce(label, err) }
      })
      return true
    } catch (e) {
      console.error(TAG + className + ' 등록 실패: ' + e)
      return false
    }
  }

  onNative('net.neoforged.neoforge.client.event.ScreenEvent$Render$Post', '버튼 그리기', function (event) {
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
      // 창 안에 그리므로 아이템 개수 글자 위 · 툴팁(400) 아래 층
      pose = g.pose()
      pose.pushPose()
      pushed = true
      pose.translate(0, 0, 250)
      drawButton(g, $Minecraft.getInstance().font, r, r.label, inRect(event.getMouseX(), event.getMouseY(), r))
    } finally {
      if (pushed) { try { pose.popPose() } catch (errP) {} }
    }
  })

  onNative('net.neoforged.neoforge.client.event.ScreenEvent$MouseButtonPressed$Pre', '버튼 클릭', function (event) {
    var s = null
    var r = null
    if (event.getButton() !== 0) return
    s = event.getScreen()
    r = spotFor(s)
    if (!r || !inRect(event.getMouseX(), event.getMouseY(), r)) return
    event.setCanceled(true)   // 창 바깥 클릭 = 든 아이템 버리기 — 막는다
    toggle()
  })

  console.info(TAG + '로드 — 월드 들어가면 JEI 숨김 · [검색] 버튼(인벤토리 조합칸 아래 · 컨테이너 창 아래 오른쪽 끝)')
})()
