// kubejs/client_scripts/InvSee_Client_v1.js
// ══════════════════════════════════════════════════════════════════════
//  인벤토리 조회·수정 — 화면 (다크 베이지 & 올리브 · invsee_parchment)
//  탭: 인벤토리 / 엔더상자 · 왼쪽 갑옷·보조손 · 오른쪽 악세서리(Curios)
//  아래: 내 인벤토리. 클릭 선택→놓기, 드래그, 우클릭 절반/1개, Shift 빠른 이동.
//  필요: startup InvSee_Shared_v1.js · Mail_Shared_v1.js(표시용 아이템)
//
//  v2 (2026-12-18) — 인벤토리(Life_Client_v18)·ESC(Pause_Client_v1)와 같은
//    '다크 베이지 & 올리브' 카드형 텍스처로 전면 교체.
//    · 텍스처 assets/kubejs/textures/gui/invsee_parchment/ (4배 슈퍼샘플 → 설계 px×2)
//    · 바깥 틀은 창 크기(winW×winH)에 맞춰 9조각으로 늘린다 (frame.png · win)
//    · 갑옷 · 대상 인벤토리 · 악세서리 · 내 인벤토리를 둥근 구획 카드로 나눈다
//    · 슬롯 홈은 들어간 입체 홈(B0A58C 계열 · 핫바 한 톤 진함),
//      호버·선택은 세이지 올리브 그린 하이라이트
//    · 헤더: 대상 이름 + [온라인]/[오프라인] 배지 · 새로고침 · 닫기 텍스처 버튼
//    · 탭: 선택 = 세이지 올리브(#506B3E) + 오프화이트(#F4F1EA),
//          비선택 = #B1A58D + #2E2A22
//    · 텍스처가 없거나 blit 이 실패하면 그 조각만 기존 fill 그리기로 폴백한다
//    · 동작(선택/이동 · 드래그 · 우클릭 · Shift · 스크롤 · 툴팁 · 상태)은 v1 그대로
// ══════════════════════════════════════════════════════════════════════
(() => {
  var IS = global.InvSee
  if (!IS) {
    console.error('[인벤토리] startup_scripts/InvSee_Shared_v1.js 가 없습니다. 게임을 재시작하세요.')
    return
  }
  var Mail = global.Mail || null
  var CH = IS.CH
  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var mc = McMinecraft.getInstance()
  var logTag = '[인벤토리] '

  // ── 팔레트 — 다크 베이지 & 올리브 (life_parchment · pause_parchment 와 같은 값) ──
  var C = {
    dim: (0xB016130E | 0), shadow: (0x66000000 | 0),
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7A7260 | 0),
    paper: (0xFFC5B9A1 | 0), paperHi: (0xFFD6CCB7 | 0), paperDk: (0xFFB6AA92 | 0),
    outerHi: (0xFFD6CCB7 | 0), outerLo: (0xFFB6AA92 | 0),
    line: (0xFF6E6654 | 0), edgeDark: (0xFF4A4232 | 0), edgeMid: (0xFF6E6654 | 0),
    gold: (0xFF6E5A2C | 0), goldLo: (0xFF6E5A2C | 0),
    cream: (0xFFF4F1EA | 0), white: (0xFFFFF9EC | 0),
    green: (0xFF3F6B3A | 0), red: (0xFFA1453C | 0), blue: (0xFF425E78 | 0),
    amber: (0xFF8A6420 | 0),
    sage: (0xFF506B3E | 0), sageHi: (0xFF92B27A | 0), sageDk: (0xFF33462A | 0),
    offwhite: (0xFFF4F1EA | 0), inkDark: (0xFF2E2A22 | 0),
    slotBg: (0xFFB0A58C | 0), slotEdge: (0xFF6E6654 | 0), slotInk: (0xFF5A5140 | 0),
    card: (0xFFC8BCA4 | 0), cardHi: (0xFFD0C5AF | 0)
  }

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error(logTag + label + ': ' + e)
      return undefined
    }
  }
  function nowMs() { try { return Number(Date.now()) || 0 } catch (e) { return 0 } }
  function clampInt(v, lo, hi) {
    var n = Math.floor(Number(v) || 0)
    return n < lo ? lo : (n > hi ? hi : n)
  }
  function hit(mx, my, x, y, w, h) { return mx >= x && mx < x + w && my >= y && my < y + h }

  // ── 그리기 도구 ────────────────────────────────────────────────
  function fillRect(g, x, y, w, h, col) {
    if (!(w > 0) || !(h > 0)) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }
  function box(g, x, y, w, h, col) {
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }
  function mixColor(a, b, t) {
    function ch(c, s) { return (c >> s) & 0xFF }
    var r = Math.round(ch(a, 16) + (ch(b, 16) - ch(a, 16)) * t)
    var g2 = Math.round(ch(a, 8) + (ch(b, 8) - ch(a, 8)) * t)
    var bl = Math.round(ch(a, 0) + (ch(b, 0) - ch(a, 0)) * t)
    return ((0xFF000000 | (r << 16) | (g2 << 8) | bl) | 0)
  }
  function vgrad(g, x, y, w, h, top, bot) {
    var steps = Math.min(24, Math.max(1, Math.floor(h)))
    var band = Math.ceil(h / steps)
    for (var i = 0; i < h; i += band) {
      fillRect(g, x, y + i, w, Math.min(band, h - i), mixColor(top, bot, h <= 1 ? 0 : i / h))
    }
  }
  function bevel(g, x, y, w, h, top, bot, edge) {
    vgrad(g, x, y, w, h, top, bot)
    box(g, x, y, w, h, edge)
    fillRect(g, x + 1, y + 1, w - 2, 1, mixColor(edge, C.cream, 0.5))
  }
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    // 그림자 없음 — 밝은 베이지에서 두 겹으로 보인다
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') {
        g[DRAW_STR_SIG](font, s, Math.round(x), Math.round(y), (color | 0), false)
        return
      }
    } catch (e0) {}
    try { g.drawString(font, s, Math.round(x), Math.round(y), (color | 0), false) } catch (e1) {}
  }
  function strW(font, text) {
    try { return font.width(String(text === undefined || text === null ? '' : text)) } catch (e) { return 0 }
  }
  function drawCenter(g, font, text, cx, y, color) {
    drawStr(g, font, text, Math.round(cx - strW(font, text) / 2), y, color)
  }
  // 좁은 칸의 이름표 — 폭이 넘치면 글자를 살짝 줄여서라도 끝까지 보여 준다
  function drawCenterFit(g, font, text, cx, y, maxW, color) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var w = strW(font, s)
    if (!(maxW > 0) || w <= maxW) { drawCenter(g, font, s, cx, y, color); return }
    var sc = maxW / w
    if (sc < 0.55) sc = 0.55
    var pushed = false
    try {
      g.pose().pushPose(); pushed = true
      g.pose().translate(cx - w * sc / 2, y + (9 - 9 * sc) / 2, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color)
    } catch (e) {} finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
  }
  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!(maxW > 0)) return ''
    if (strW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && strW(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }
  // 개수 — 아이콘(renderItem Z)보다 앞, 툴팁(400)보다 뒤. 밝은 홈에서도 보이게 그림자 + 밝은 숫자
  function drawCount(g, font, count, right, y, z) {
    var pushed = false
    try {
      g.pose().pushPose(); pushed = true; g.pose().translate(0, 0, z || 300)
    } catch (e) { pushed = false }
    try {
      var s = String(count)
      var tx = Math.round(right - strW(font, s))
      drawStr(g, font, s, tx + 1, y + 1, (0xB32A251C | 0))
      drawStr(g, font, s, tx, y, C.white)
    } catch (e2) {} finally {
      if (pushed) { try { g.pose().popPose() } catch (e3) {} }
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  텍스처 — assets/kubejs/textures/gui/invsee_parchment/
  //    · N9 좌표는 '설계 px' — blit 할 때 TS(2)배 텍셀 좌표로 바꾼다
  //    · 9조각: 모서리 c 는 1:1, 변·가운데는 늘린다 (txNineScale)
  //    · 텍스처가 없거나 blit 이 실패하면 그 조각만 fill 그리기로 폴백
  // ══════════════════════════════════════════════════════════════
  var TS = 2
  var TEX = {
    frame: 'kubejs:textures/gui/invsee_parchment/frame.png',
    refresh: 'kubejs:textures/gui/invsee_parchment/btn_refresh.png',
    refreshHover: 'kubejs:textures/gui/invsee_parchment/btn_refresh_hover.png',
    close: 'kubejs:textures/gui/invsee_parchment/btn_close.png',
    closeHover: 'kubejs:textures/gui/invsee_parchment/btn_close_hover.png'
  }
  var TEX_SIZE = {
    frame: [512, 512],
    refresh: [124, 36],
    refreshHover: [124, 36],
    close: [36, 36],
    closeHover: [36, 36]
  }
  // frame.png 9조각 — [x, y, 모서리 c, 변 e] (설계 px)
  var N9 = {
    win: [0, 0, 14, 16],
    card: [48, 0, 6, 6],
    cardHi: [68, 0, 6, 6],
    well: [88, 0, 4, 8],
    wellHot: [106, 0, 4, 8],
    wellHover: [124, 0, 4, 8],
    wellSel: [142, 0, 4, 8],
    shadow: [162, 0, 14, 8],
    tab_on: [0, 48, 6, 8],
    tab_off: [24, 48, 6, 8],
    tab_hover: [48, 48, 6, 8],
    badge_on: [72, 48, 4, 4],
    badge_off: [88, 48, 4, 4],
    tooltip: [104, 48, 6, 8]
  }
  var TX = { tried: false, map: {}, n: 0, fail: 0 }

  function txRl(path) {
    try {
      var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
      try { return RL.fromNamespaceAndPath('kubejs', path) } catch (e1) {}
      try { return RL.parse('kubejs:' + path) } catch (e2) {}
      return null
    } catch (e) { return null }
  }

  function txInit() {
    if (TX.tried) return
    TX.tried = true
    try {
      var rm = null
      try { rm = mc.getResourceManager() } catch (eRm) { rm = null }
      if (!rm) {
        TX.tried = false
        return
      }
      for (var k in TEX) {
        try {
          var p = String(TEX[k])
          if (p.indexOf('kubejs:') === 0) p = p.substring(7)
          var rl = txRl(p)
          if (!rl) continue
          var res = rm.getResource(rl)
          var present = !!(res && (typeof res.isPresent === 'function' ? res.isPresent() : true))
          if (present) TX.map[k] = rl
        } catch (e1) {}
      }
    } catch (e) {}
  }

  // 11인자 blit — u/v/sw/sh 는 설계 px 로 넘기고 여기서 TS 배 한다
  function txBlit(g, key, dx, dy, dw, dh, u, v, sw, sh) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var sz = TEX_SIZE[key]
    if (!rl || !sz) return false
    dx = Math.round(dx); dy = Math.round(dy)
    dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return true
    try {
      g.blit(rl, dx, dy, dw, dh, u * TS, v * TS, sw * TS, sh * TS, sz[0], sz[1])
      TX.n++
      return true
    } catch (e) {
      TX.fail++
      delete TX.map[key]
      console.error(logTag + '텍스처 blit 실패(' + key + ') → 기본 그리기로 전환: ' + e)
      return false
    }
  }

  // 고정 크기 PNG — 파일 전체를 표시 크기로
  function txSprite(g, key, x, y, w, h) {
    var sz = TEX_SIZE[key]
    if (!sz) return false
    return txBlit(g, key, x, y, w, h, 0, 0, sz[0] / TS, sz[1] / TS)
  }

  // 9조각 — 모서리 1:1, 변·가운데는 늘린다
  function txNineScale(g, reg, x, y, w, h) {
    if (!reg) return false
    var sx = reg[0], sy = reg[1], c = reg[2], e = reg[3]
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (w <= 0 || h <= 0) return true
    var full = 2 * c + e
    if (w < 2 * c + 2 || h < 2 * c + 2) return txBlit(g, 'frame', x, y, w, h, sx, sy, full, full)
    var mw = w - 2 * c
    var mh = h - 2 * c
    if (!txBlit(g, 'frame', x, y, c, c, sx, sy, c, c)) return false
    if (!txBlit(g, 'frame', x + w - c, y, c, c, sx + c + e, sy, c, c)) return false
    if (!txBlit(g, 'frame', x, y + h - c, c, c, sx, sy + c + e, c, c)) return false
    if (!txBlit(g, 'frame', x + w - c, y + h - c, c, c, sx + c + e, sy + c + e, c, c)) return false
    if (!txBlit(g, 'frame', x + c, y, mw, c, sx + c, sy, e, c)) return false
    if (!txBlit(g, 'frame', x + c, y + h - c, mw, c, sx + c, sy + c + e, e, c)) return false
    if (!txBlit(g, 'frame', x, y + c, c, mh, sx, sy + c, c, e)) return false
    if (!txBlit(g, 'frame', x + w - c, y + c, c, mh, sx + c + e, sy + c, c, e)) return false
    if (!txBlit(g, 'frame', x + c, y + c, mw, mh, sx + c, sy + c, e, e)) return false
    return true
  }

  // 구획 카드 — 밝은 카드(cardHi)는 내 인벤토리
  function drawCard(g, x, y, w, h, hi) {
    if (txNineScale(g, hi ? N9.cardHi : N9.card, x, y, w, h)) return
    fillRect(g, x, y, w, h, hi ? C.cardHi : C.card)
    box(g, x, y, w, h, C.line)
  }

  // ── 아이템 표시 ────────────────────────────────────────────────
  var stackCache = {}
  var badItemKeys = {}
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
      // ⚠ Item.of 직접 파싱 금지 — 인첸트 컴포넌트에서 잡히지 않는 예외로 렌더가 죽는다.
      if (Mail && typeof Mail.makeDisplayStack === 'function') {
        st = Mail.makeDisplayStack(String(rec.id), count, String(rec.comps || ''), regAccess())
      } else {
        st = Item.of(String(rec.id))
      }
      if (st) {
        try { if (st.isEmpty()) st = null } catch (e2) { st = null }
      }
      if (st) { try { st.setCount(count) } catch (e3) {} }
    } catch (e) { st = null }
    if (Object.keys(stackCache).length > 500) stackCache = {}
    stackCache[key] = st
    return st
  }
  function compIntOf(comps, key) {
    var m = String(comps || '').match(new RegExp('(^|[,\\[])(minecraft:)?' + key + '=(-?\\d+)'))
    return m ? parseInt(m[3], 10) : null
  }
  function durabilityOf(rec, st) {
    var max = 0, dmg = 0, ok = false
    if (st) {
      try {
        max = Number(st.getMaxDamage()); dmg = Number(st.getDamageValue())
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
    if (ratio > 0.25) return C.amber
    return C.red
  }
  function drawItemAt(g, rec, cx, cy, scale, zBase) {
    if (!g || !rec || !rec.id) return false
    var badKey = String(rec.id) + '\u0001' + String(rec.comps || '')
    if (badItemKeys[badKey]) return false
    var st = stackFor(rec)
    if (!st) return false
    var s = Number(scale) || 1
    var half = 8 * s
    var pushed = false
    try {
      g.pose().pushPose(); pushed = true
      g.pose().translate(Math.round(cx - half), Math.round(cy - half), zBase || 0)
      g.pose().scale(s, s, 1)
      g.renderItem(st, 0, 0)
    } catch (e) {
      badItemKeys[badKey] = 1
      try { console.error(logTag + '아이템 그리기 실패, 건너뜀: ' + rec.id) } catch (e2) {}
      return false
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e3) {} }
    }
    var d = durabilityOf(rec, st)
    if (d && d.damaged) {
      var w = Math.max(8, Math.round(13 * s))
      var x = Math.round(cx - w / 2)
      var y = Math.round(cy + 6 * s)
      var p2 = false
      try {
        g.pose().pushPose(); p2 = true; g.pose().translate(0, 0, zBase ? zBase + 160 : 300)
        fillRect(g, x, y, w, 2, (0xFF2A251C | 0))
        fillRect(g, x, y, Math.max(1, Math.round(w * d.ratio)), 1, durColorOf(d.ratio))
      } catch (e4) {} finally {
        if (p2) { try { g.pose().popPose() } catch (e5) {} }
      }
    }
    return true
  }

  // ── 툴팁 ───────────────────────────────────────────────────────
  var tipCtxCls = null, tipFlagCls = null, tipApiBrokenUntil = 0, tipCache = {}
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
    if (nowMs() < tipApiBrokenUntil || !st || !mc || !mc.level) return null
    try {
      if (!tipCtxCls) {
        tipCtxCls = Java.loadClass('net.minecraft.world.item.Item$TooltipContext')
        tipFlagCls = Java.loadClass('net.minecraft.world.item.TooltipFlag$Default')
      }
      var list = st.getTooltipLines(tipCtxCls.of(mc.level), mc.player, tipFlagCls.NORMAL)
      if (!list) return null
      var out = []
      for (var i = 0; i < list.size() && i < 28; i++) out.push(cleanTipText(list.get(i)))
      return out.length ? out : null
    } catch (e) {
      tipApiBrokenUntil = nowMs() + 5000
      return null
    }
  }
  var displayNameCache = {}
  function displayName(rec) {
    if (!rec) return ''
    var raw = String(rec.name || '')
    if (/[가-힣]/.test(raw)) return raw
    var key = String(rec.id || '') + '\u0001' + String(rec.comps || '')
    if (displayNameCache[key] !== undefined) return displayNameCache[key]
    var n = ''
    try {
      var st = stackFor(rec)
      if (st && !st.isEmpty()) n = String(st.getHoverName().getString())
    } catch (e) { n = '' }
    if (!n) n = raw || String(rec.id || '')
    if (Object.keys(displayNameCache).length > 500) displayNameCache = {}
    displayNameCache[key] = n
    return n
  }
  function tooltipFor(rec, slotLabel) {
    if (!rec) return null
    var key = String(rec.id) + '\u0001' + String(rec.comps || '') + '\u0001' +
      String(rec.grade || '') + '\u0001' + (rec.enh || 0)
    var base = tipCache[key]
    if (!base) {
      base = []
      var st = stackFor(rec)
      var name = displayName(rec)
      var nameColor = C.ink
      try { if (Mail) nameColor = mixColor(Mail.gradeColorHi(rec.grade), C.ink, 0.45) } catch (e) {}
      base.push({ text: name, color: nameColor })
      var gname = ''
      try { if (Mail) gname = Mail.gradeName(rec.grade) } catch (e2) {}
      if (gname || rec.enh > 0) {
        base.push({
          text: (gname || '') + (rec.enh > 0 ? ((gname ? ' · ' : '') + '강화 +' + rec.enh) : ''),
          color: C.inkSoft
        })
      }
      var ench = []
      try { if (Mail && Mail.enchantLines) ench = Mail.enchantLines(rec.comps || '') } catch (e3) {}
      var real = realTipLines(st)
      var i
      for (i = 0; i < ench.length; i++) {
        if (!real || real.indexOf(ench[i]) < 0) base.push({ text: ench[i], color: C.blue })
      }
      if (real) {
        var lastSpacer = true
        for (i = 1; i < real.length && base.length < 24; i++) {
          var t = String(real[i] || '')
          if (!t.replace(/\s/g, '')) {
            if (!lastSpacer) { base.push({ text: '', color: C.inkFaint, spacer: true }); lastSpacer = true }
            continue
          }
          if (t === name) continue
          if (/^내구도\s*[:：]?\s*\d+\s*\/\s*\d+/.test(t)) continue
          var col = C.inkSoft
          if (ench.indexOf(t) >= 0 || /^\s*\+/.test(t)) col = C.blue
          else if (/^\s*-\d/.test(t)) col = C.red
          base.push({ text: t, color: col })
          lastSpacer = false
        }
        while (base.length && base[base.length - 1].spacer) base.pop()
      }
      if (/(^|[,[])(minecraft:)?unbreakable=/.test(String(rec.comps || ''))) {
        base.push({ text: '파괴 불가', color: C.inkSoft })
      } else {
        var d = durabilityOf(rec, st)
        if (d) base.push({ text: '내구도 ' + d.remain + ' / ' + d.max, color: durColorOf(d.ratio), bar: d.ratio })
      }
      if (real) {
        if (Object.keys(tipCache).length > 300) tipCache = {}
        tipCache[key] = base
      }
    }
    var lines = base.slice()
    if (rec.count > 1) lines.push({ text: '수량 ' + rec.count + '개', color: C.inkSoft })
    if (slotLabel) lines.push({ text: slotLabel, color: C.inkFaint })
    return { lines: lines }
  }
  function drawTooltip(g, font, mx, my, sw, sh, tip) {
    if (!tip || !tip.lines || !tip.lines.length) return
    var lines = tip.lines
    var i, maxW = 0, boxH = 6
    for (i = 0; i < lines.length; i++) {
      var w = strW(font, lines[i].text)
      if (lines[i].bar !== undefined && w < 96) w = 96
      if (w > maxW) maxW = w
      boxH += lines[i].spacer ? 5 : 11
      if (lines[i].bar !== undefined) boxH += 5
    }
    var boxW = Math.min(maxW + 10, sw - 4)
    if (boxH > sh - 4) boxH = sh - 4
    var tx = mx + 10, ty = my - 6
    if (tx + boxW > sw - 2) tx = mx - boxW - 10
    if (ty + boxH > sh - 2) ty = sh - 2 - boxH
    if (tx < 2) tx = 2
    if (ty < 2) ty = 2
    var pushed = false
    try {
      g.pose().pushPose(); pushed = true; g.pose().translate(0, 0, 400)
    } catch (e) { pushed = false }
    try {
      if (!txNineScale(g, N9.shadow, tx - 7, ty - 6, boxW + 14, boxH + 14)) {
        fillRect(g, tx - 1, ty - 1, boxW + 2, boxH + 2, (0x70000000 | 0))
      }
      if (!txNineScale(g, N9.tooltip, tx, ty, boxW, boxH)) {
        vgrad(g, tx, ty, boxW, boxH, (0xFFF7F4EE | 0), (0xFFE9E1D0 | 0))
        box(g, tx, ty, boxW, boxH, C.edgeDark)
      }
      var ly = ty + 4
      for (i = 0; i < lines.length; i++) {
        if (ly + 9 > ty + boxH - 2) break
        if (lines[i].spacer) { ly += 5; continue }
        drawStr(g, font, fitText(font, String(lines[i].text || ''), boxW - 10), tx + 5, ly, lines[i].color)
        ly += 11
        if (lines[i].bar !== undefined) {
          var bw = boxW - 10
          fillRect(g, tx + 5, ly - 3, bw, 3, C.ink)
          fillRect(g, tx + 5, ly - 3, Math.max(1, Math.round(bw * lines[i].bar)), 3, durColorOf(lines[i].bar))
          ly += 5
        }
      }
    } catch (e2) {} finally {
      if (pushed) { try { g.pose().popPose() } catch (e3) {} }
    }
  }

  // ── 상태 ───────────────────────────────────────────────────────
  var activeScreen = null
  var lastClosedAt = 0
  function newState() {
    return {
      targetName: '', online: false, rev: 0,
      items: {}, curioTypes: [], tab: 'inv',
      msg: '', msgErr: false, msgAt: 0,
      selected: null, press: null, pending: false, pendingSince: 0, shiftDown: false, curioScroll: 0,
      hoverTip: null, openedAt: 0
    }
  }
  function dataStr(d, key) {
    try { return String(d.getString(key) || '') } catch (e) { return '' }
  }
  function dataNum(d, key, defVal) {
    try {
      var n = Number(d.getDouble(key))
      return isFinite(n) ? n : defVal
    } catch (e) { return defVal }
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
  function applyState(st, d) {
    st.targetName = IS.unesc(dataStr(d, 'targetName'))
    st.online = dataNum(d, 'online', 0) > 0
    st.rev = Math.floor(dataNum(d, 'rev', 0))
    st.items = {}
    var lines = IS.splitLines(joinedText(d, 'items'))
    for (var i = 0; i < lines.length; i++) {
      var f = IS.unpackRec(lines[i])
      if (f.length < 8) continue
      var ref = String(f[0]) + ':' + String(f[1])
      st.items[ref] = {
        ref: ref, id: String(f[2]),
        count: Math.max(1, Math.min(999, Math.floor(IS.numOf(f[3], 1)))),
        comps: String(f[4] || ''), name: String(f[5] || f[2]),
        grade: String(f[6] || ''), enh: Math.floor(IS.numOf(f[7], 0))
      }
    }
    st.curioTypes = []
    var tl = IS.splitLines(joinedText(d, 'curioTypes'))
    for (var k = 0; k < tl.length; k++) {
      var g = IS.unpackRec(tl[k])
      if (g.length < 3) continue
      st.curioTypes.push({
        type: String(g[0]), label: String(g[1]),
        size: clampInt(IS.numOf(g[2], 1), 1, 16)
      })
    }
    var msg = IS.unesc(dataStr(d, 'msg'))
    if (msg) {
      st.msg = msg
      st.msgErr = dataNum(d, 'msgErr', 0) > 0
      st.msgAt = nowMs()
    }
    st.pending = false
    st.pendingSince = 0
    // 선택한 칸 내용이 바뀌었으면 선택 해제
    if (st.selected) {
      var cur = st.items[st.selected.ref]
      if (!cur || cur.id !== st.selected.id || cur.count !== st.selected.count) st.selected = null
    }
  }
  function sendAct(data) {
    try { mc.player.sendData(CH.ACT, data) } catch (e) {}
  }

  // ── 배치 ───────────────────────────────────────────────────────
  //  가로: [갑옷 카드] 8 [대상 인벤토리 카드] 8 [악세서리 카드]
  //  세로: 헤더 → 탭 → 구획 카드(갑옷 · 대상 · 악세서리) → 내 인벤토리 카드 → 안내 두 줄
  //  카드와 슬롯 좌표를 모두 여기서 계산해, 크기가 바뀌어도 겹치지 않게 한다.
  function layoutOf(sw, sh, st) {
    var curioSlots = 0
    for (var i = 0; i < st.curioTypes.length; i++) curioSlots += st.curioTypes[i].size
    var curioRows = Math.max(1, Math.ceil(curioSlots / 3))
    // 큰 칸부터 시도해 화면 안에 들어가는 첫 크기를 쓴다.
    // 악세서리가 많으면 창을 늘리지 않고 스크롤한다(아래 curioVisibleRows).
    var sizes = [22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12]
    for (var k = 0; k < sizes.length; k++) {
      var L = layoutScaled(sw, sh, st, sizes[k], curioRows)
      if (L.fits || k === sizes.length - 1) return L
    }
    return layoutScaled(sw, sh, st, 12, curioRows)
  }
  function layoutScaled(sw, sh, st, c, curioRows) {
    var compact = sh < 320
    var headerH = compact ? 26 : 34
    var tabH = compact ? 22 : 26
    var padX = 14
    var curioCols = 3
    var curioCellW = c + 10
    var curioCellH = c + 10
    // 카드 폭 = 슬롯 폭 + 좌우 여백 3 + 테두리
    var armorColW = c + 4
    var gridColW = 9 * c + 4
    var curioColW = curioCols * curioCellW + 4
    var gapCol = 8
    var xArmorCard = 0
    var xGridCard = armorColW + gapCol
    var xCurioCard = xGridCard + gridColW + gapCol
    var contentW = xCurioCard + curioColW
    var winW = contentW + padX * 2

    var curioShowRows = Math.min(curioRows, 3)
    var cardTopOff = headerH + tabH + 4
    var slotsOff = cardTopOff + 18
    var sectionH = Math.max(4 * c + 3, curioShowRows * curioCellH - 2)
    var targetCardBOff = slotsOff + sectionH + 4
    var curioVisibleRows = Math.max(1, Math.floor((sectionH - curioCellH + 2) / curioCellH) + 1)
    var armorCardBOff = slotsOff + 5 * c + 2 + 4
    var meCardTopOff = targetCardBOff + 6
    var meSlotsOff = meCardTopOff + 18
    var meCardBOff = meSlotsOff + 4 * c + 3 + 4
    var footerOff = meCardBOff + (compact ? 4 : 5)
    var winH = footerOff + (compact ? 14 : 26)

    var fits = winW <= sw - 8 && winH <= sh - 8
    winW = Math.min(sw - 8, winW)
    winH = Math.min(sh - 8, winH)
    var x = Math.round((sw - winW) / 2)
    var y = Math.round((sh - winH) / 2)
    var contentX = x + Math.round((winW - contentW) / 2)
    var tabY = y + headerH - 2
    var btnY = y + (compact ? 4 : 9)
    return {
      c: c, x: x, y: y, w: winW, h: winH, fits: fits, compact: compact,
      contentX: contentX, contentW: contentW,
      cardTop: y + cardTopOff, labelY: y + cardTopOff + 5, slotsY: y + slotsOff,
      targetCardB: y + targetCardBOff, meCardTop: y + meCardTopOff,
      meLabelY: y + meCardTopOff + 5, meSlotsY: y + meSlotsOff, meCardB: y + meCardBOff,
      armorCardX: contentX + xArmorCard, armorCardW: armorColW, armorCardB: y + armorCardBOff,
      gridCardX: contentX + xGridCard, gridCardW: gridColW,
      curioCardX: contentX + xCurioCard, curioCardW: curioColW,
      titleY: y + (compact ? 7 : 11),
      refresh: { x: x + winW - 98, y: btnY, w: 62, h: 18 },
      close: { x: x + winW - 30, y: btnY, w: 18, h: 18 },
      tabInv: { x: x + 16, y: tabY, w: 92, h: tabH - 2 },
      tabEnder: { x: x + 114, y: tabY, w: 92, h: tabH - 2 },
      armorX: contentX + xArmorCard + 3, armorY: y + slotsOff,
      gridX: contentX + xGridCard + 3, gridY: y + slotsOff,
      curioX: contentX + xCurioCard + 3, curioY: y + slotsOff,
      curioCols: curioCols, curioCellW: curioCellW, curioCellH: curioCellH,
      curioRows: curioRows, curioVisibleRows: curioVisibleRows,
      meX: contentX + xGridCard + 3, meY: y + meSlotsOff,
      footerY: y + footerOff
    }
  }

  // ── 슬롯 그리기 ────────────────────────────────────────────────
  var ARMOR_LABEL = ['머리', '가슴', '다리', '발']
  function drawSlot(g, font, st, mx, my, clicks, ref, x, y, w, h, emptyLabel, labelBelow, hot) {
    var rec = st.items[ref] || null
    var hov = hit(mx, my, x, y, w, h)
    var selected = st.selected && st.selected.ref === ref
    var reg = selected ? N9.wellSel : (hov ? N9.wellHover : (hot ? N9.wellHot : N9.well))
    var sx = x, sy = y, sw2 = w, sh2 = h
    if (selected) { sx = x - 1; sy = y - 1; sw2 = w + 2; sh2 = h + 2 }
    if (!txNineScale(g, reg, sx, sy, sw2, sh2)) {
      fillRect(g, x, y, w, h, selected ? (0xFF9FB185 | 0) : (hov ? (0xFFB5C1A2 | 0) : (hot ? (0xFFA69A82 | 0) : C.slotBg)))
      box(g, x, y, w, h, selected ? C.sageDk : (hov ? (0xFF5E7646 | 0) : C.slotEdge))
      if (selected) box(g, x + 1, y + 1, w - 2, h - 2, C.sage)
    }
    var iconCy = labelBelow ? y + (h - 9) / 2 : y + h / 2
    if (rec) {
      drawItemAt(g, rec, x + w / 2, iconCy, Math.min(1.15, (w - 4) / 16))
      if (rec.count > 1) drawCount(g, font, rec.count, x + w - 2, (labelBelow ? y + h - 18 : y + h - 10))
      if (hov) st.hoverTip = tooltipFor(rec, labelBelow || emptyLabel || '')
    } else if (emptyLabel && !labelBelow) {
      drawCenterFit(g, font, emptyLabel, x + w / 2, y + h / 2 - 4, w - 3, C.slotInk)
    }
    if (labelBelow) {
      drawCenterFit(g, font, labelBelow, x + w / 2, y + h - 9, w - 1, C.slotInk)
    }
    clicks.push({ x: x, y: y, w: w, h: h, kind: 'slot', ref: ref })
  }
  function drawGrid(g, font, st, mx, my, clicks, section, gx, gy, c, rows, hotbarGap) {
    for (var r = 0; r < rows; r++) {
      var isHot = !!(hotbarGap && r === rows - 1)
      var yy = gy + r * c + (hotbarGap && r === rows - 1 ? 5 : 0)
      for (var col = 0; col < 9; col++) {
        var slot
        if (section === 'ender') slot = r * 9 + col
        else slot = (r < 3) ? (9 + r * 9 + col) : col
        drawSlot(g, font, st, mx, my, clicks, section + ':' + slot,
          gx + col * c, yy, c - 2, c - 2, '', '', isHot)
      }
    }
  }

  function drawAll(g, screen, st, mx, my, clicks) {
    var font = screen.font
    var sw = screen.width, sh = screen.height
    var L = layoutOf(sw, sh, st)
    var c = L.c
    st.hoverTip = null
    fillRect(g, 0, 0, sw, sh, C.dim)

    // 창 바깥 그림자 · 창 틀 (winW×winH 에 맞춰 9조각)
    if (!txNineScale(g, N9.shadow, L.x - 13, L.y - 11, L.w + 26, L.h + 26)) {
      fillRect(g, L.x - 5, L.y + 4, L.w + 10, L.h + 6, C.shadow)
    }
    if (!txNineScale(g, N9.win, L.x, L.y, L.w, L.h)) {
      vgrad(g, L.x, L.y, L.w, L.h, C.outerHi, C.outerLo)
      box(g, L.x, L.y, L.w, L.h, C.edgeDark)
      vgrad(g, L.x + 8, L.y + 8, L.w - 16, L.h - 16, C.paperHi, C.paper)
      box(g, L.x + 8, L.y + 8, L.w - 16, L.h - 16, C.line)
    }

    // ── 헤더: 대상 이름 + 온라인/오프라인 배지 ─────────────────
    var bText = st.online ? '온라인' : '오프라인'
    var btw = strW(font, bText)
    var bDot = 5
    var bPad = 5
    var bH = 13
    var bW = bPad + bDot + 3 + btw + bPad + 1
    var maxTitleW = L.refresh.x - 6 - (L.x + 18) - 7 - bW
    if (maxTitleW < 40) maxTitleW = 40
    var titleFit = fitText(font, st.targetName + ' 님 인벤토리', maxTitleW)
    drawStr(g, font, titleFit, L.x + 18, L.titleY, C.ink)
    var tw = strW(font, titleFit)
    var bX = L.x + 18 + tw + 7
    var bY = L.titleY - 2
    if (!txNineScale(g, st.online ? N9.badge_on : N9.badge_off, bX, bY, bW, bH)) {
      vgrad(g, bX, bY, bW, bH, st.online ? (0xFF5E7D50 | 0) : (0xFFA29783 | 0),
        st.online ? C.sage : (0xFF968B77 | 0))
      box(g, bX, bY, bW, bH, st.online ? C.sageDk : C.edgeMid)
    }
    fillRect(g, bX + bPad, bY + (bH - bDot) / 2, bDot, bDot, st.online ? (0xFFD9E8C6 | 0) : (0xFFEDE5D5 | 0))
    drawStr(g, font, bText, bX + bPad + bDot + 3, bY + 2, C.offwhite)

    // 새로고침 · 닫기 — 텍스처 버튼
    var rb = L.refresh
    var hovRefresh = hit(mx, my, rb.x, rb.y, rb.w, rb.h)
    if (!txSprite(g, hovRefresh ? 'refreshHover' : 'refresh', rb.x, rb.y, rb.w, rb.h)) {
      bevel(g, rb.x, rb.y, rb.w, rb.h, C.paperHi, C.paperDk, hovRefresh ? C.sage : C.edgeMid)
      drawCenter(g, font, '새로고침', rb.x + rb.w / 2, rb.y + rb.h / 2 - 4, C.ink)
    } else {
      // 왼쪽 아이콘(0..16)을 비켜 가운데 정렬
      drawCenter(g, font, '새로고침', rb.x + 39, rb.y + rb.h / 2 - 4, hovRefresh ? C.sageDk : C.ink)
    }
    clicks.push({ x: rb.x, y: rb.y, w: rb.w, h: rb.h, kind: 'refresh' })
    var cb = L.close
    var hovClose = hit(mx, my, cb.x, cb.y, cb.w, cb.h)
    if (!txSprite(g, hovClose ? 'closeHover' : 'close', cb.x, cb.y, cb.w, cb.h)) {
      bevel(g, cb.x, cb.y, cb.w, cb.h, C.paperHi, C.paperDk, hovClose ? (0xFF684E42 | 0) : C.edgeMid)
      drawCenter(g, font, '✕', cb.x + cb.w / 2, cb.y + cb.h / 2 - 4, C.red)
    }
    clicks.push({ x: cb.x, y: cb.y, w: cb.w, h: cb.h, kind: 'close' })

    // ── 탭: 선택 = 세이지 올리브(#506B3E) + 오프화이트(#F4F1EA) ──
    var tabs = [
      { rect: L.tabInv, id: 'inv', label: '인벤토리' },
      { rect: L.tabEnder, id: 'ender', label: '엔더상자' }
    ]
    for (var ti = 0; ti < tabs.length; ti++) {
      var t = tabs[ti]
      var on = st.tab === t.id
      var thov = !on && hit(mx, my, t.rect.x, t.rect.y, t.rect.w, t.rect.h)
      if (!txNineScale(g, on ? N9.tab_on : (thov ? N9.tab_hover : N9.tab_off),
          t.rect.x, t.rect.y, t.rect.w, t.rect.h)) {
        bevel(g, t.rect.x, t.rect.y, t.rect.w, t.rect.h,
          on ? (0xFF6A8D51 | 0) : (0xFFC4B8A0 | 0), on ? C.sage : (0xFFB1A58D | 0),
          on ? C.sageDk : C.line)
      }
      var tlabel = (on ? '◆ ' : '') + t.label
      drawCenter(g, font, tlabel, t.rect.x + t.rect.w / 2, t.rect.y + t.rect.h / 2 - 4,
        on ? C.offwhite : C.inkDark)
      clicks.push({ x: t.rect.x, y: t.rect.y, w: t.rect.w, h: t.rect.h, kind: 'tab', tab: t.id })
    }

    // ── 구획 카드 (갑옷 · 대상 인벤토리 · 악세서리 · 내 인벤토리) ──
    drawCard(g, L.armorCardX, L.cardTop, L.armorCardW, L.armorCardB - L.cardTop, false)
    drawCard(g, L.gridCardX, L.cardTop, L.gridCardW, L.targetCardB - L.cardTop, false)
    drawCard(g, L.curioCardX, L.cardTop, L.curioCardW, L.targetCardB - L.cardTop, false)
    drawCard(g, L.gridCardX, L.meCardTop, L.gridCardW, L.meCardB - L.meCardTop, true)

    // 구역 이름
    drawCenter(g, font, '갑옷', L.armorX + (c - 2) / 2, L.labelY, C.inkSoft)
    drawStr(g, font, st.tab === 'ender' ? '엔더상자' : '대상 인벤토리', L.gridX, L.labelY, C.inkSoft)
    drawStr(g, font, '악세서리', L.curioX, L.labelY, C.inkSoft)

    // 갑옷 + 보조손
    for (var ai = 0; ai < 4; ai++) {
      drawSlot(g, font, st, mx, my, clicks, 'armor:' + ai,
        L.armorX, L.armorY + ai * c, c - 2, c - 2, ARMOR_LABEL[ai], '', false)
    }
    drawSlot(g, font, st, mx, my, clicks, 'off:0',
      L.armorX, L.armorY + 4 * c + 4, c - 2, c - 2, '보조손', '', false)

    // 대상 그리드
    if (st.tab === 'ender') {
      drawGrid(g, font, st, mx, my, clicks, 'ender', L.gridX, L.gridY, c, 3, false)
    } else {
      drawGrid(g, font, st, mx, my, clicks, 'main', L.gridX, L.gridY, c, 4, true)
    }

    // 악세서리 (Curios) — 보이는 행만 그리고 나머지는 휠 스크롤
    var maxScroll = Math.max(0, L.curioRows - L.curioVisibleRows)
    if (st.curioScroll > maxScroll) st.curioScroll = maxScroll
    if (st.curioScroll < 0) st.curioScroll = 0
    var idx = 0
    for (var ci = 0; ci < st.curioTypes.length; ci++) {
      var ct = st.curioTypes[ci]
      for (var k = 0; k < ct.size; k++) {
        var row = Math.floor(idx / L.curioCols)
        if (row >= st.curioScroll && row < st.curioScroll + L.curioVisibleRows) {
          var cx = L.curioX + (idx % L.curioCols) * L.curioCellW
          var cy = L.curioY + (row - st.curioScroll) * L.curioCellH
          drawSlot(g, font, st, mx, my, clicks, 'curio:' + ct.type + ':' + k,
            cx, cy, L.curioCellW - 2, L.curioCellH - 2, '', ct.label, false)
        }
        idx++
      }
    }
    if (idx === 0) {
      drawStr(g, font, '악세서리 칸 없음', L.curioX, L.curioY + 4, C.inkFaint)
    } else if (maxScroll > 0) {
      // 스크롤바 (슬롯보다 앞, 툴팁보다 뒤) — 카드 오른쪽 여백에 세운다
      var trackH = L.curioVisibleRows * L.curioCellH - 2
      var thumbH = Math.max(12, Math.round(trackH * L.curioVisibleRows / L.curioRows))
      var thumbY = L.curioY + Math.round((trackH - thumbH) * st.curioScroll / maxScroll)
      var trackX = L.curioX + L.curioCols * L.curioCellW - 2
      var sp = false
      try {
        g.pose().pushPose(); sp = true; g.pose().translate(0, 0, 320)
        fillRect(g, trackX, L.curioY, 3, trackH, (0xFF8C816C | 0))
        fillRect(g, trackX, thumbY, 3, thumbH, C.sage)
        fillRect(g, trackX, thumbY, 1, thumbH, C.sageHi)
      } catch (e) {} finally {
        if (sp) { try { g.pose().popPose() } catch (e2) {} }
      }
      drawStr(g, font, '휠 스크롤', L.curioX + 44, L.labelY, C.inkFaint)
    }

    // 내 인벤토리
    drawStr(g, font, '내 인벤토리', L.meX, L.meLabelY, C.inkSoft)
    drawGrid(g, font, st, mx, my, clicks, 'me', L.meX, L.meY, c, 4, true)

    // 안내/메시지 (압축 화면에선 한 줄만 — 그리드와 겹치지 않게)
    var hint = '클릭 선택→놓기 · 드래그 · 우클릭 절반/1개 · Shift+클릭 빠른 이동'
    var msgLine = ''
    var msgColor = C.inkSoft
    if (st.msg && nowMs() - st.msgAt < 6000) {
      msgLine = st.msg
      msgColor = st.msgErr ? C.red : C.green
    } else if (st.selected) {
      var sel0 = st.items[st.selected.ref]
      msgLine = '선택: ' + (sel0 ? displayName(sel0) : '') + ' — 놓을 칸을 클릭하세요 (ESC 취소)'
    }
    if (L.compact) {
      drawStr(g, font, fitText(font, msgLine || hint, L.w - 36), L.x + 18, L.footerY, msgLine ? msgColor : C.inkFaint)
    } else {
      drawStr(g, font, fitText(font, hint, L.w - 36), L.x + 18, L.footerY, C.inkFaint)
      if (msgLine) drawStr(g, font, fitText(font, msgLine, L.w - 36), L.x + 18, L.footerY + 12, msgColor)
    }
    // 선택한 아이템은 커서를 따라다닌다 (슬롯 개수보다 앞, 툴팁보다 뒤)
    if (st.selected) {
      var selRec = st.items[st.selected.ref]
      if (selRec) {
        var showCount = st.selected.amount === -1
          ? Math.ceil(selRec.count / 2) : selRec.count
        drawItemAt(g, selRec, mx + 8, my + 8, 0.95, 180)
        if (showCount > 1) drawCount(g, font, showCount, mx + 17, my + 9, 345)
      }
    }
    if (st.hoverTip) drawTooltip(g, font, mx, my, sw, sh, st.hoverTip)
  }

  // ── 화면 ───────────────────────────────────────────────────────
  function openScreen(st) {
    function closeScreen() {
      lastClosedAt = nowMs()
      if (!scr.__closeSent) { scr.__closeSent = true; sendAct({ act: 'close' }) }
      try { mc.setScreen(null) } catch (e) {}
      if (activeScreen === scr) activeScreen = null
    }
    function slotAt(mx, my) {
      var list = scr.__clicks || []
      for (var i = list.length - 1; i >= 0; i--) {
        if (list[i].kind === 'slot' && hit(mx, my, list[i].x, list[i].y, list[i].w, list[i].h)) {
          return list[i].ref
        }
      }
      return null
    }
    function doMove(fromRef, toRef, amount) {
      var rec = st.items[fromRef]
      if (!rec || st.pending) return
      st.pending = true; st.pendingSince = nowMs()
      st.selected = null
      sendAct({
        act: 'move', from: fromRef, to: toRef, amount: amount,
        expectId: rec.id, expectCount: rec.count
      })
    }
    function doQuick(fromRef) {
      var rec = st.items[fromRef]
      if (!rec || st.pending) return
      st.pending = true; st.pendingSince = nowMs()
      st.selected = null
      sendAct({
        act: 'quick', from: fromRef, prefer: st.tab === 'ender' ? 'ender' : 'main',
        expectId: rec.id, expectCount: rec.count
      })
    }
    function shiftHeld() {
      if (st.shiftDown) return true
      try { return Boolean(McScreen.hasShiftDown()) } catch (e) { return false }
    }

    var scr = new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, partialTick) {},
      render(g, mx, my, partialTick) {
        var clicks = []
        try {
          this.super$renderBackground(g, mx, my, partialTick)
          drawAll(g, this, st, mx, my, clicks)
        } catch (e) {
          console.error(logTag + '그리기 오류: ' + e)
        }
        this.__clicks = clicks
      },
      mouseClicked(mx, my, button) {
        try {
          if (button !== 0 && button !== 1) return this.super$mouseClicked(mx, my, button)
          var list = this.__clicks || []
          for (var i = list.length - 1; i >= 0; i--) {
            var a = list[i]
            if (!hit(mx, my, a.x, a.y, a.w, a.h)) continue
            if (a.kind === 'close') { closeScreen(); return true }
            if (a.kind === 'refresh') {
              if (!st.pending) { st.pending = true; st.pendingSince = nowMs(); sendAct({ act: 'refresh' }) }
              return true
            }
            if (a.kind === 'tab') { st.tab = a.tab; st.selected = null; return true }
            if (a.kind === 'slot') {
              if (st.pending) return true
              st.press = { ref: a.ref, button: button, at: nowMs() }
              if (shiftHeld() && button === 0) { doQuick(a.ref); return true }
              if (st.selected && st.selected.ref !== a.ref) {
                // 우클릭으로 놓으면 1개만
                doMove(st.selected.ref, a.ref, button === 1 ? 1 : st.selected.amount)
                return true
              }
              var rec = st.items[a.ref]
              if (rec) {
                st.selected = {
                  ref: a.ref, id: rec.id, count: rec.count,
                  amount: button === 1 ? -1 : 0
                }
              } else {
                st.selected = null
              }
              return true
            }
          }
          return true
        } catch (e) {
          console.error(logTag + '클릭 오류: ' + e)
          return true
        }
      },
      mouseReleased(mx, my, button) {
        try {
          var press = st.press
          st.press = null
          if (press && !st.pending && nowMs() - press.at > 120) {
            var target = slotAt(mx, my)
            if (target && target !== press.ref && st.items[press.ref]) {
              doMove(press.ref, target, press.button === 1 ? -1 : 0)
              return true
            }
          }
          return this.super$mouseReleased(mx, my, button)
        } catch (e) {
          console.error(logTag + '드래그 오류: ' + e)
          return true
        }
      },
      keyPressed(keyCode, scanCode, modifiers) {
        try {
          if (keyCode === 340 || keyCode === 344) st.shiftDown = true
          if (keyCode === 256) {
            if (st.selected) { st.selected = null; return true }
            closeScreen()
            return true
          }
          if (keyCode === 258) { // Tab
            st.tab = st.tab === 'inv' ? 'ender' : 'inv'
            st.selected = null
            return true
          }
          return this.super$keyPressed(keyCode, scanCode, modifiers)
        } catch (e) {
          console.error(logTag + '키 오류: ' + e)
          return true
        }
      },
      keyReleased(keyCode, scanCode, modifiers) {
        try {
          if (keyCode === 340 || keyCode === 344) st.shiftDown = false
          return this.super$keyReleased(keyCode, scanCode, modifiers)
        } catch (e) { return true }
      },
      mouseScrolled(mx, my, sx, sy) {
        try {
          var st2 = st
          var L2 = layoutOf(this.width, this.height, st2)
          var maxScroll = Math.max(0, L2.curioRows - L2.curioVisibleRows)
          if (maxScroll > 0 && hit(mx, my, L2.curioX - 4, L2.curioY - 14,
              L2.curioCols * L2.curioCellW + 8, L2.curioVisibleRows * L2.curioCellH + 16)) {
            st2.curioScroll = clampInt(st2.curioScroll + (sy < 0 ? 1 : -1), 0, maxScroll)
            return true
          }
          return this.super$mouseScrolled(mx, my, sx, sy)
        } catch (e) { return true }
      },
      isPauseScreen() { return false },
      onClose() {
        lastClosedAt = nowMs()
        if (!scr.__closeSent) { scr.__closeSent = true; sendAct({ act: 'close' }) }
        if (activeScreen === scr) activeScreen = null
        try { this.super$onClose() } catch (e) {}
      },
      removed() {
        // 다른 화면으로 교체·사망 등으로 닫혀도 잠금을 푼다
        lastClosedAt = nowMs()
        if (!scr.__closeSent) { scr.__closeSent = true; sendAct({ act: 'close' }) }
        if (activeScreen === scr) activeScreen = null
        try { this.super$removed() } catch (e) {}
      }
    }, Text.of('인벤토리 조회'))
    scr.__invState = st
    return scr
  }

  NetworkEvents.dataReceived(CH.STATE, event => safe('state', () => {
    if (dataNum(event.data, 'closed', 0) > 0) {
      if (activeScreen && mc.screen === activeScreen) {
        var cs = activeScreen
        activeScreen = null
        lastClosedAt = nowMs()
        try { mc.setScreen(null) } catch (e) {}
      }
      return
    }
    if (activeScreen && mc.screen === activeScreen) {
      applyState(activeScreen.__invState, event.data)
      return
    }
    // 새로 여는 패킷만 화면을 연다 — 닫은 뒤 늦게 온 새로고침/이동 응답이
    // 화면을 다시 열지 않게 한다.
    if (dataNum(event.data, 'open', 0) <= 0) return
    var st = newState()
    applyState(st, event.data)
    st.openedAt = nowMs()
    var scr = openScreen(st)
    activeScreen = scr
    try { mc.setScreen(scr) } catch (e) {}
  }))

  // 열어 둔 동안 주기 새로고침 (온라인 대상 변화 반영, 2초)
  var tickCount = 0
  ClientEvents.tick(event => {
    tickCount++
    if (tickCount % 40 !== 0) return
    if (!activeScreen || mc.screen !== activeScreen) return
    var st = activeScreen.__invState
    if (!st || st.selected) return
    // 응답이 안 오면 pending 에 갇히지 않게 풀어 준다
    if (st.pending) {
      if (st.pendingSince && nowMs() - st.pendingSince > 4000) {
        st.pending = false
        st.pendingSince = 0
        st.msg = '서버 응답이 없어 잠금을 풀었습니다.'
        st.msgErr = true
        st.msgAt = nowMs()
      }
      return
    }
    st.pending = true
    st.pendingSince = nowMs()
    sendAct({ act: 'refresh' })
  })

  IS.cli.version = IS.VERSION
  IS.cli.state = function () { return activeScreen ? activeScreen.__invState : null }
})()
