// kubejs/client_scripts/Engrave_Client_v1.js
// ◆ 마법부여대 마력 각인 — 클라이언트 (다크 아케인 크리스탈 창 · 진짜 마법부여 랜덤 각인)
//
// 필요 파일
//   kubejs/startup_scripts/Forge_Shared_v5.js    (등급·인챈트 후보 표)
//   kubejs/server_scripts/Forge_Server_v8.js     (인챈트 컴포넌트)
//   kubejs/server_scripts/Engrave_Server_v1.js   (마법부여대 · /각인)
//   kubejs/client_scripts/Engrave_Client_v1.js   ← 이 파일
//   kubejs/assets/kubejs/textures/gui/engrave_v1/ (각인 창 텍스처)
//
// ── v2 화면 ────────────────────────────────────────────────────
//  왼쪽  장비 목록 (감정 등급 · 칸 수)
//  가운데 장비 카드 + 각인 칸 6개 (등급이 정한 칸만 열립니다) + 선택 칸 상세
//  오른쪽 등급 카드 · 재료(마력 결정·경험치) · [랜덤 각인] / [칸 비우기 10,000원]
//  아래  결과 문구 — 각인이 붙으면 룬이 돌고 이름이 떠오릅니다
//
// ── v3 변경 (2026-12-16, 형락님) ─────────────────────────────
//  · 교체 각인 없앰 — 찬 칸은 덮어쓰지 않습니다. 빈 칸에만 [랜덤 각인].
//    바꾸려면 [칸 비우기]로 비운 뒤 다시 각인합니다. (서버도 찬 칸 roll 을 거절)
//  · 칸 비우기 = 10,000원 (/각인 관리 무료 세션만 무료) + 확인 팝업
//    팝업은 z=600 (MODAL_Z) 으로 화면 최상단, [취소]·ESC·바깥 클릭으로 닫힘,
//    [비우기]를 눌렀을 때만 서버로 engrave:clear 를 보냅니다.
//
// ── 채널 ────────────────────────────────────────────────────────
//   engrave:open 수신 / engrave:refresh · engrave:roll · engrave:clear · engrave:close 송신
//
// ── KubeJS Rhino 1.21.1 규칙 ────────────────────────────────────
//  · drawString 6인자 명시 시그니처 + 5인자 폴백 · g.fill 은 fillRect 로만
//  · 변수는 전부 ES5 함수 스코프 var
(() => {
  var S = global.ForgeShared
  if (!S) {
    console.error('[Engrave] kubejs/startup_scripts/Forge_Shared_v5.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var F = S.F

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen')
  var mc = McMinecraft.getInstance()

  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }

  var TEX_BASE = 'kubejs:textures/gui/engrave_v1/'
  var TEX = {
    window: TEX_BASE + 'window.png',
    shadow: TEX_BASE + 'window_shadow.png',
    title: TEX_BASE + 'title_plate.png',
    tabOn: TEX_BASE + 'button_small_on.png',
    tabOff: TEX_BASE + 'button_small.png',
    panel: TEX_BASE + 'panel.png',
    inset: TEX_BASE + 'inset.png',
    plate: TEX_BASE + 'plate.png',
    slot: TEX_BASE + 'slot.png',
    crystal: TEX_BASE + 'crystal_mark.png',
    divider: TEX_BASE + 'rune_divider_v.png',
    portal: TEX_BASE + 'portal.png',
    chip: TEX_BASE + 'chip.png',
    rowSel: TEX_BASE + 'row_selected.png',
    slotSel: TEX_BASE + 'slot_selected.png',
    btnPrimary: TEX_BASE + 'button_primary.png',
    btnGhost: TEX_BASE + 'button_ghost.png',
    close: TEX_BASE + 'close.png'
  }
  var TEX_SIZE = {
    window: [1024, 576],
    shadow: [1024, 576],
    title: [512, 96],
    tabOn: [256, 64],
    tabOff: [256, 64],
    panel: [256, 256],
    inset: [128, 128],
    plate: [256, 64],
    slot: [64, 64],
    crystal: [96, 96],
    divider: [32, 256],
    portal: [768, 512],
    chip: [192, 48],
    rowSel: [256, 64],
    slotSel: [64, 64],
    btnPrimary: [256, 64],
    btnGhost: [256, 64],
    close: [64, 64]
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




  // 9-슬라이스 — 모서리는 원본 픽셀 그대로, 변만 늘려 그린다 (패널·inset 용)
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
    try { return fn() } catch (e) { console.error('[Engrave] ' + label + ': ' + e) }
    return undefined
  }

  // ══════════════════════════════════════════════════════════════
  // 색 — 딥 네이비 · 퍼플 · 시안/바이올렛 룬 글로우 (D 스타일 팔레트)
  // ══════════════════════════════════════════════════════════════
  var T = {
    ink: (0xFF07061A | 0),
    ink2: (0xFF100E2E | 0),
    wood: (0xFF241A52 | 0),
    woodDk: (0xFF140F36 | 0),
    iron: (0xFF12102E | 0),
    iron2: (0xFF06051A | 0),
    ironLt: (0xFF2A2060 | 0),

    arc: (0xFF9A6BFF | 0),
    arcMid: (0xFF7A4FE0 | 0),
    arcHi: (0xFF8FE8FF | 0),
    arcLit: (0xFFD8F6FF | 0),
    arcDk: (0xFF4A2E96 | 0),
    arcDeep: (0xFF1E1448 | 0),
    copper: (0xFF6A4AC8 | 0),
    copperHi: (0xFFB98AF0 | 0),

    gold: (0xFFA8F0FF | 0),
    goldDim: (0xFF8A7AC8 | 0),
    parch: (0xFFE4E8FF | 0),
    parchDk: (0xFFB8B4E8 | 0),

    // 글자 — 어두운 배경 위 크림/아케인
    txt: (0xFFE8ECFF | 0),
    txtDim: (0xFFA8ACD8 | 0),
    txtFaint: (0xFF7A7EB8 | 0),
    txtInk: (0xFF14102E | 0),
    inkSoft: (0xFFA8ACD8 | 0),
    inkFaint: (0xFF7A7EB8 | 0),
    inkGold: (0xFF8FE8FF | 0),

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
    slotIn: (0xFF1A1644 | 0),
    slotIn2: (0xFF0A0824 | 0)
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

  // 위(밝)/아래(어두운) 베벨이 있는 아케인 판 — 텍스처가 없을 때의 폴백이자 작은 장식용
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

// ── 아케인 크리스탈 공통 장식 (engrave_v1 텍스처 + 코드 폴백) ──────────
  // 종이 결·얼룩: 결정적 해시로 찍는 작은 점들 (프레임마다 같은 자리)


  // 모서리 L자 아케인 장식 (이중선)


  // 가운데 마름모가 있는 아케인 구분선 (안내 띠 아래)
  function ornRule(g, x, y, w, col) {
    var cx = x + Math.floor(w / 2)
    fillRect(g, x, y, Math.max(0, cx - x - 6), 1, col)
    fillRect(g, cx + 6, y, Math.max(0, x + w - cx - 6), 1, col)
    fillRect(g, cx - 1, y - 2, 3, 1, col)
    fillRect(g, cx - 2, y - 1, 5, 1, col)
    fillRect(g, cx - 2, y, 5, 1, col)
    fillRect(g, cx - 1, y + 1, 3, 1, col)
  }





  // 아케인 크리스탈 표식 (관리자 배지·잠금·상태 장식) — crystal_mark 텍스처
  function crystalMark(g, cx, cy, r) {
    var d = Math.max(4, Math.round(r * 2))
    if (blitTex(g, 'crystal', cx - Math.round(d / 2), cy - Math.round(d / 2), d, d)) return
    fillCircle(g, cx, cy + 1, r, argb(90, 0x000000))
    fillCircle(g, cx, cy, r, T.arcMid)
    fillCircle(g, cx, cy, Math.max(1, r - 2), T.arcHi)
    fillCircle(g, cx, cy, Math.max(1, r - 4), T.arcDeep)
  }

  // 강화 단계 글자색 — 어두운 배경용 공유표 enhColor 그대로
  function inkEnhColor(level) {
    var lv = Math.floor(Number(level) || 0)
    try { if (S && typeof S.enhColor === 'function') return S.enhColor(lv) } catch (e) {}
    if (lv >= 20) return (0xFFFFD98A | 0)
    if (lv >= 11) return (0xFFFF9A4D | 0)
    if (lv >= 10) return (0xFFF0C04A | 0)
    if (lv >= 7) return (0xFFB98AF0 | 0)
    if (lv >= 4) return (0xFF7FE3FF | 0)
    if (lv >= 1) return (0xFF6ED49A | 0)
    return T.txtDim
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
    try { st = Item.of(key) } catch (e) { st = null }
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


  function drawCrystalIcon(g, x, y, size) {
    var s = Math.max(6, Math.round(size || 16))
    if (blitTex(g, 'crystal', x, y, s, s)) return true
    drawItem(g, F.ITEM_CRYSTAL, x, y)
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
    FLASH_MS: 700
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
    click: [['UI_BUTTON_CLICK', 1.0, 0.30]],
    open: [['UI_TOAST_IN', 1.05, 0.28], ['AMETHYST_BLOCK_CHIME', 1.3, 0.16]],
    seal: [['ENCHANTMENT_TABLE_USE', 1.2, 0.6], ['AMETHYST_BLOCK_CHIME', 1.8, 0.4]],
    done: [['PLAYER_LEVELUP', 1.35, 0.42], ['AMETHYST_BLOCK_CHIME', 2.0, 0.30]],
    unseal: [['ITEM_BREAK', 1.4, 0.32], ['AMETHYST_BLOCK_CHIME', 0.9, 0.22]],
    fail: [['NOTE_BLOCK_BASS', 0.6, 0.32]]
  }

  function playSfxSet(key) {
    var set = SFX[key]
    if (!set) return
    for (var i = 0; i < set.length; i++) {
      playSfx(set[i][0], set[i][1], set[i][2])
    }
  }







  // 타격마다 줄어드는 속도를 랜덤하게 (0.55초 ~ 1.05초)




  // 한 타 판정 — hit(+1%p) / miss(+0%p)
  //  reason: '' 성공 / 'early' 너무 이름 / 'late' 늦음 / 'passed' 링이 지나감 / 'off' 원 밖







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

  // 원호를 따라 점을 찍는다 — 회전하는 룬 링 연출용
  function arcDots(g, r, cx, cy, rad, a0, a1, col, sz) {
    var steps = Math.max(6, Math.round(Math.abs(a1 - a0) * rad * 0.5))
    var s = Math.max(1, Math.round(sz || 2))
    for (var i = 0; i <= steps; i++) {
      var a = a0 + (a1 - a0) * (i / steps)
      fillClip(g, r, Math.round(cx + Math.cos(a) * rad), Math.round(cy + Math.sin(a) * rad), s, s, col)
    }
  }

  function dotStar(g, r, x, y, sz, col) {
    fillClip(g, r, x, y, sz, sz, col)
    if (sz >= 2) {
      fillClip(g, r, x - 1, y + 1, sz + 2, sz - 2, col)
      fillClip(g, r, x + 1, y - 1, sz - 2, sz + 2, col)
    }
  }









  // ── 목표 원 + 줄어드는 원(타이밍 링) ───────────────────────────

  // ── 타격감 — 흰 충격파 + 모루 위로 튀는 불꽃 ────────────────────



  // ── 상단 HUD ─────────────────────────────────────────────────

  // ── 결과 팡! ─────────────────────────────────────────────────

  // ══════════════════════════════════════════════════════════════
  // 스테이지 한 프레임
  // ══════════════════════════════════════════════════════════════


  SFX.charge = [['AMETHYST_BLOCK_CHIME', 0.8, 0.3], ['UI_BUTTON_CLICK', 0.9, 0.2]]

  // 마름모 채우기 — 각인 칸의 마법부여 표식 (fillClip 으로만 칠한다)
  function fillDiamond(g, r, cx, cy, rad, col) {
    var rr = Math.round(rad)
    for (var dy = -rr; dy <= rr; dy++) {
      var w = rr - Math.abs(dy)
      if (w < 0) continue
      fillClip(g, r, cx - w, cy + dy, w * 2 + 1, 1, col)
    }
  }

  // ── 패킷 읽기 (KubeJS 이벤트 data 는 CompoundTag — 프로퍼티로 바로 못 읽는다) ──
  function pStr(data, key) {
    if (!data) return ''
    try { if (typeof data.getString === 'function') return String(data.getString(key) || '') } catch (e) {}
    var s = String(data[key] === undefined || data[key] === null ? '' : data[key])
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1)
    return s
  }

  function pNum(data, key, defVal) {
    if (!data) return defVal
    try { if (typeof data.getDouble === 'function') return Number(data.getDouble(key)) } catch (e) {}
    var n = Number(data[key])
    return isNaN(n) ? defVal : n
  }

  function pBool(data, key) {
    if (!data) return false
    try { if (typeof data.getBoolean === 'function' && data.getBoolean(key)) return true } catch (e) {}
    try { if (typeof data.getDouble === 'function' && Number(data.getDouble(key))) return true } catch (e2) {}
    var v = data[key]
    return v === true || v === 1 || v === '1' || v === 'true'
  }

  function readPacket(d) {
    return {
      itemsText: pStr(d, 'itemsText'),
      gold: pNum(d, 'gold', 0), goldIngots: pNum(d, 'goldIngots', 0), goldTotal: pNum(d, 'goldTotal', 0),
      cost: pNum(d, 'cost', 0),
      crystals: pNum(d, 'crystals', 0), crystalSub: pNum(d, 'crystalSub', 0),
      crystalNeed: pNum(d, 'crystalNeed', 0),
      gold: pNum(d, 'gold', -1), goldIngots: pNum(d, 'goldIngots', 0), goldTotal: pNum(d, 'goldTotal', -1),
      clearNeed: pNum(d, 'clearNeed', 0),
      xp: pNum(d, 'xp', -1), xpNeed: pNum(d, 'xpNeed', 0),
      hasBlock: pBool(d, 'hasBlock') ? 1 : 0, freeAdmin: pBool(d, 'freeAdmin') ? 1 : 0,
      win: pNum(d, 'win', 0),
      outcome: pStr(d, 'outcome'), grade: pStr(d, 'grade'), prev: pStr(d, 'prev'),
      slotFrom: pNum(d, 'slotFrom', 0), slotTo: pNum(d, 'slotTo', 0),
      slot: pNum(d, 'slot', 0), enchId: pStr(d, 'enchId'), enchName: pStr(d, 'enchName'),
      enchLv: pNum(d, 'enchLv', 0), msg: pStr(d, 'msg')
    }
  }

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
    vgrad(g, L.x, L.y, L.w, L.h, (0xFF241A52 | 0), (0xFF1C120C | 0))
    box(g, L.x, L.y, L.w, L.h, T.arcDk)
    box(g, L.x + 2, L.y + 2, L.w - 4, L.h - 4, T.arcHi)
    box(g, L.x + 3, L.y + 3, L.w - 6, L.h - 6, T.arcMid)
    for (var i = 0; i < 3; i++) {
      box(g, L.x + 5 + i, L.y + 5 + i, L.w - 10 - i * 2, L.h - 10 - i * 2, argb(90 - i * 20, 0x000000))
    }
  }

  // 아케인 명판 「마력 각인」 + 양옆 크리스탈 (title_plate 텍스처)

  function drawTitlePlate(g, font, L, text) {
    var r = L.title
    if (blitTex(g, 'title', r.x, r.y, r.w, r.h)) {
      drawFitCentered(g, font, text, r.x + r.w / 2, r.y + Math.round(r.h * 0.34), r.w - 52, 1.32, T.gold, true)
      return
    }
    bevelBox(g, r.x + 12, r.y + 4, r.w - 24, r.h - 8, T.arcMid, T.arcDk, T.arcHi)
    drawFitCentered(g, font, text, r.x + r.w / 2, r.y + 9, r.w - 52, 1.32, T.gold, true)
  }



  // 자원 칩 (아이콘 + 값) — 오른쪽 위

  function drawChip(g, font, x, y, itemId, text, col, money) {
    var tw = strW(font, text)
    var w = tw + 21
    var h = 16
    fillRect(g, x + 1, y + 2, w, h, (0x66000000 | 0))
    if (!blitTex(g, 'chip', x, y, w, h)) {
      vgrad(g, x, y, w, h, (0xFF1E1A4A | 0), (0xFF0A0824 | 0))
    }
    box(g, x, y, w, h, T.arcDk)
    fillRect(g, x + 1, y + 1, w - 2, 1, argb(60, 0xB98AF0))
    if (money) drawCrystalIcon(g, x + 1, y, 16)
    else drawItem(g, itemId, x + 1, y)
    drawStr(g, font, text, x + 18, y + 4, col || T.txt, true)
    return w
  }

  // 새로고침 작은 버튼 (탭 줄 오른쪽)

  function drawRefreshBtn(g, font, x, y, hovered, h) {
    var w = 54
    var hh = Math.max(14, Math.round(Number(h) || 18))
    fillRect(g, x + 1, y + 2, w, hh, (0x66000000 | 0))
    if (!blitTex(g, hovered ? 'tabOn' : 'tabOff', x, y, w, hh)) {
      bevelBox(g, x, y, w, hh, hovered ? T.arcMid : (0xFF2A2060 | 0), hovered ? T.arcDk : (0xFF0C0A28 | 0), hovered ? T.arcHi : T.arcDk)
    }
    // 순환 화살표 글리프
    var cy = y + Math.round(hh / 2)
    ringCircle(g, x + 9, cy, 4, hovered ? T.gold : T.arcHi, 1)
    fillRect(g, x + 11, cy - 6, 4, 2, hovered ? T.gold : T.arcHi)
    fillRect(g, x + 13, cy - 4, 2, 2, hovered ? T.gold : T.arcHi)
    drawStr(g, font, '새로고침', x + 17, y + Math.round((hh - 8) / 2), hovered ? T.gold : T.txtDim, true)
    return w
  }

  // 관리자 무료 모드 배지 — 창 왼쪽 위
  // 관리자 무료 배지 — 아케인 명판 + 크리스탈 표식 (freeMode 일 때만)

  function drawAdminBadge(g, font, L, st, t) {
    if (!st || !st.freeMode) return
    var label = '관리자 무료'
    var w = strW(font, label) + strW(font, '· 비용 0') + 26
    var x = L.x + 7
    var y = L.y + 6
    var h = 16
    var pulse = 0.5 + 0.5 * Math.sin((t || 0) * 0.006)
    fillRect(g, x + 1, y + 2, w, h, (0x66000000 | 0))
    if (!blitTex(g, 'plate', x, y, w, h)) {
      vgrad(g, x, y, w, h, (0xFF3A1460 | 0), (0xFF180A36 | 0))
    }
    box(g, x, y, w, h, T.red)
    box(g, x + 1, y + 1, w - 2, h - 2, argb(150 + Math.round(90 * pulse), 0xFF9A6A))
    crystalMark(g, x + 9, y + 8, 5)
    drawStr(g, font, label, x + 18, y + 4, (0xFFFFE9A8 | 0), true)
    drawStr(g, font, '· 비용 0', x + 18 + strW(font, label) + 2, y + 4, T.gold, true)
  }

  function drawClose(g, font, x, y, hovered) {
    if (blitTex(g, 'close', x, y, 16, 16)) {
      if (hovered) fillRect(g, x + 1, y + 1, 14, 14, argb(90, 0xA8321E))
      return
    }
    fillRect(g, x + 1, y + 2, 16, 16, (0x66000000 | 0))
    if (!blitTex(g, 'slot', x, y, 16, 16)) {
      vgrad(g, x, y, 16, 16, (0xFF2E2470 | 0), (0xFF120E36 | 0))
      box(g, x, y, 16, 16, T.arcDk)
    }
    if (hovered) {
      fillRect(g, x + 1, y + 1, 14, 14, argb(150, 0xA8321E))
      box(g, x, y, 16, 16, (0xFFFFD0C0 | 0))
    }
    drawCenterStr(g, font, '×', x + 8, y + 4, hovered ? T.white : T.txtDim, true)
  }

  function drawPanel(g, r) {
    if (blitNine(g, 'panel', r.x, r.y, r.w, r.h, 48, 8)) return
    vgrad(g, r.x, r.y, r.w, r.h, (0xFF1C1848 | 0), (0xFF0A0824 | 0))
    box(g, r.x, r.y, r.w, r.h, T.arcDk)
    box(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, T.arcMid)
  }

  function drawInset(g, x, y, w, h) {
    if (blitNine(g, 'inset', x, y, w, h, 28, 4)) return
    vgrad(g, x, y, w, h, (0xFF1C1848 | 0), (0xFF08061E | 0))
    box(g, x, y, w, h, (0xFF05041A | 0))
  }

  // 패널 머리띠 (inset 텍스처 띠 + 아케인 제목)

  function drawPanelHead(g, font, r, title, sub) {
    var h = 13
    var y = r.y + 2
    drawInset(g, r.x + 2, y, r.w - 4, h)
    fillRect(g, r.x + 2, y, r.w - 4, 1, argb(70, 0xB98AF0))
    drawStr(g, font, fitText(font, title, r.w - 26), r.x + 5, y + 3, T.gold, true)
    if (sub) drawRightStr(g, font, sub, r.x + r.w - 5, y + 3, T.txtDim, true)
    return y + h + 2
  }

  function toneOf(tone) {
    // plate(아케인 명판) 위에 얹는 색조 오버레이 · 테두리 · 글자색
    if (tone === 'gold') return { overlay: 0, line: T.cyan, text: T.white, shadow: true }
    if (tone === 'danger') return { overlay: argb(120, 0x8E2412), line: (0xFFF08A70 | 0), text: T.white, shadow: true }
    if (tone === 'cyan') return { overlay: argb(60, 0x14586E), line: T.cyan, text: (0xFFE8FBFF | 0), shadow: true }
    if (tone === 'ghost') return { overlay: argb(60, 0x140E3A), line: T.arcDk, text: T.txt, shadow: true }
    return { overlay: argb(50, 0x140E3A), line: T.arcDk, text: T.txt, shadow: true }
  }

  function drawArcaneButton(g, font, x, y, w, h, label, tone, enabled, hovered) {
    var c = toneOf(tone)
    fillRect(g, x + 1, y + 2, w, h, (0x66000000 | 0))
    var btnTex = (tone === 'cyan' || tone === 'gold') ? 'btnPrimary' : 'btnGhost'
    if (!blitTex(g, btnTex, x, y, w, h)) {
      bevelBox(g, x, y, w, h, T.arcMid, T.arcDk, T.arcHi)
    }
    if (c.overlay) fillRect(g, x + 1, y + 1, w - 2, h - 2, c.overlay)
    if (!enabled) fillRect(g, x + 1, y + 1, w - 2, h - 2, argb(150, 0x0A0705))
    else if (hovered) fillRect(g, x + 1, y + 1, w - 2, h - 2, argb(42, 0xFFFFFF))
    box(g, x, y, w, h, enabled ? c.line : (0xFF4A4480 | 0))
    fillRect(g, x + 1, y + 1, w - 2, 1, enabled ? argb(110, 0xFFFFFF) : argb(40, 0xFFFFFF))
    fillRect(g, x + 1, y + h - 2, w - 2, 1, (0x66000000 | 0))
    // 양끝 리벳
    fillRect(g, x + 3, y + Math.round(h / 2) - 1, 2, 2, enabled ? T.arcLit : (0xFF6A64A8 | 0))
    fillRect(g, x + w - 5, y + Math.round(h / 2) - 1, 2, 2, enabled ? T.arcLit : (0xFF6A64A8 | 0))
    drawFitCentered(g, font, label, x + w / 2, y + Math.round((h - 8) / 2), w - 16, 1.0, enabled ? c.text : (0xFF9A9EC8 | 0), enabled && c.shadow)
  }

  // 원형 계기 — 눈금판 + 바늘 (성공 확률)
  // 원형 계기 — 아케인 테 + 크림 눈금판 + 바늘 (성공 확률)

  // 확률 타일 (성공/유지/하락/파괴)

  // 촉매 스위치 — [아이콘][이름][개수] (ON/OFF 알약)
  // 촉매 스위치 — [아이콘][이름][개수] (ON/OFF 알약)

  function drawMiniSlot(g, x, y, w, h, selected) {
    if (blitTex(g, selected ? 'slotSel' : 'slot', x, y, w, h)) {
      if (selected) box(g, x, y, w, h, T.cyan)
      return
    }
    vgrad(g, x, y, w, h, T.slotIn, T.slotIn2)
    box(g, x, y, w, h, selected ? T.gold : T.arcDk)
  }

  // 20칸 강화 게이지
  // 20칸 강화 게이지

  function drawStatus(g, font, L, msg) {
    if (!msg) return
    var text = fitText(font, msg, L.w - 80)
    var tw = strW(font, text)
    var w = tw + 22
    var x = L.x + Math.floor((L.w - w) / 2)
    var y = L.console.y - 13
    fillRect(g, x + 1, y + 2, w, 12, (0x66000000 | 0))
    if (!blitTex(g, 'inset', x, y, w, 11)) {
      vgrad(g, x, y, w, 11, (0xFF1E1A4A | 0), (0xFF08061E | 0))
    }
    box(g, x, y, w, 11, T.arcHi)
    crystalMark(g, x + 6, y + 5, 3)
    drawStr(g, font, text, x + 12, y + 2, T.txt, true)
  }

  // 툴팁은 z=500 — 목록 아이콘(z=150)·글자(z+0.03)가 툴팁 배경을 뚫고 나오지 않게
  //   배경·테두리·글자를 한 번에 올린다 (2026-12-15 형락님 제보, 강화 창과 같은 처리)
  var TOOLTIP_Z = 500

  function drawTooltip(g, font, mx, my, sw, sh, lines) {
    var maxW = 0
    for (var i = 0; i < lines.length; i++) {
      var w = strW(font, String(lines[i].text))
      if (w > maxW) maxW = w
    }
    var boxW = maxW + 12
    var boxH = lines.length * 10 + 7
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
      fillRect(g, tx + 2, ty + 3, boxW, boxH, (0x66000000 | 0))
      var tooltipImg = blitNine(g, 'panel', tx, ty, boxW, boxH, 48, 6)
      if (!tooltipImg) {
        vgrad(g, tx, ty, boxW, boxH, (0xFF201A52 | 0), (0xFF0A0824 | 0))
      }
      box(g, tx, ty, boxW, boxH, T.arcMid)
      for (var j = 0; j < lines.length; j++) {
        drawStr(g, font, String(lines[j].text), tx + 6, ty + 4 + j * 10, (lines[j].color | 0), true)
      }
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
  }

  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }

  // ── 칸 비우기 확인 팝업 ────────────────────────────────────────
  //  z=600 (MODAL_Z) — 이 창의 아이템(150)·툴팁(500)보다 위.
  //  [취소] · ESC · 바깥 클릭 → 그냥 닫힘. [비우기]를 눌러야만 서버로 나간다.
  var MODAL_Z = 600

  function drawClearConfirm(g, font, sw, sh, L, st, mx, my, push) {
    var ask = st.clearAsk
    if (!ask) return
    var w = Math.min(278, L.w - 20)
    var h = 112
    var x = L.x + Math.floor((L.w - w) / 2)
    var y = L.y + Math.floor((L.h - h) / 2)
    var cx = x + Math.floor(w / 2)
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, MODAL_Z)
    } catch (eZ) {
      if (pushed) { try { g.pose().popPose() } catch (eZ2) {} }
      pushed = false
    }
    try {
      // 뒤 화면은 어둡게 — 팝업이 화면 맨 위임을 보이게
      fillRect(g, 0, 0, sw, sh, argb(155, 0x03020C))
      fillRect(g, x + 3, y + 4, w, h, (0x66000000 | 0))
      if (!blitNine(g, 'panel', x, y, w, h, 48, 8)) {
        vgrad(g, x, y, w, h, (0xFF241A52 | 0), (0xFF0A0824 | 0))
      }
      box(g, x, y, w, h, T.arcMid)
      box(g, x + 1, y + 1, w - 2, h - 2, argb(120, 0x8FE8FF))

      // 머리띠
      drawInset(g, x + 6, y + 5, w - 12, 16)
      fillRect(g, x + 6, y + 5, w - 12, 1, argb(70, 0xB98AF0))
      crystalMark(g, x + 16, y + 13, 5)
      drawFitCentered(g, font, '칸 비우기', cx + 5, y + 9, w - 40, 1.15, T.gold, true)
      ornRule(g, x + 10, y + 25, w - 20, T.arcMid)

      // 물음 + 사라질 각인
      drawCenterStr(g, font, '선택한 각인 칸을 비우시겠습니까?', cx, y + 31, T.txt, true)
      var sub = ask.name + ' ' + S.roman(ask.lv) + ' — 이 마법부여가 사라집니다'
      drawCenterStr(g, font, fitText(font, sub, w - 22), cx, y + 44, enchColor(ask.id), true)

      // 비용 + 보유
      var costTxt = ask.cost > 0 ? ('비용  ' + fmtMoney(ask.cost) + '원') : '비용  무료 (관리자 무료 세션)'
      var haveTxt = ''
      if (ask.cost > 0 && st.goldTotal >= 0) haveTxt = '보유 ' + fmtMoney(st.goldTotal) + '원'
      var poor = ask.cost > 0 && st.goldTotal >= 0 && st.goldTotal < ask.cost
      var cw = strW(font, costTxt)
      // 두 값을 가운데 기준으로 좌우에 붙인다 — 글자 폭이 달라도 간격이 일정하다
      drawStr(g, font, costTxt, cx - 8 - cw, y + 58, poor ? T.redHi : T.gold, true)
      if (haveTxt) drawStr(g, font, haveTxt, cx + 8, y + 58, poor ? T.redHi : T.txtDim, true)

      // 버튼 [취소] / [비우기]
      var bw = Math.min(104, Math.floor((w - 26) / 2))
      var by = y + h - 26
      var bx1 = cx - bw - 4
      var bx2 = cx + 4
      var hovNo = hit(mx, my, bx1, by, bw, 18)
      drawArcaneButton(g, font, bx1, by, bw, 18, '취소', 'ghost', true, hovNo)
      push(bx1, by, bw, 18, 'clearNo')
      var hovYes = hit(mx, my, bx2, by, bw, 18)
      drawArcaneButton(g, font, bx2, by, bw, 18, '비우기', 'danger', true, hovYes)
      push(bx2, by, bw, 18, 'clearYes')
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
  }


  // ══════════════════════════════════════════════════════════════
  // 이 파일의 화면 — 마력 각인
  // ══════════════════════════════════════════════════════════════
  var AN = { ROLL: 780, REVEAL: 1500 }
  var ROW_H = 21
  var TILE = 28

  function layoutOf(sw, sh) {
    var W = Math.min(478, Math.max(400, sw - 20))
    var H = Math.min(268, Math.max(226, sh - 14))
    var x = Math.floor((sw - W) / 2)
    var y = Math.floor((sh - H) / 2)
    var inner = 22
    var titleH = 26
    var infoY = y + 30
    var infoH = 16
    // 안내 띠는 아래 패널 줄과 같은 좌우 끝선을 쓴다 (창 테두리 밖으로 넘치지 않게)
    var infoX = x + inner
    var infoW = W - inner * 2
    var infoGap = 6
    var consoleH = clampInt(H * 0.215, 46, 54)
    var consoleY = y + H - 25 - consoleH
    var bodyY = infoY + infoH + infoGap
    var bodyH = Math.max(54, consoleY - 4 - bodyY)
    var availW = W - inner * 2
    var leftW = clampInt(availW * 0.255, 98, 116)
    var rightW = clampInt(availW * 0.26, 104, 126)
    var gap = 6
    var heroW = availW - leftW - rightW - gap * 2
    return {
      sw: sw, sh: sh,
      x: x, y: y, w: W, h: H,
      title: { x: x + Math.floor((W - 150) / 2), y: y + 3, w: 150, h: titleH },
      infoY: infoY, infoH: infoH, infoX: infoX, infoW: infoW, infoGap: infoGap,
      bodyY: bodyY, bodyH: bodyH,
      left: { x: x + inner, y: bodyY, w: leftW, h: bodyH },
      hero: { x: x + inner + leftW + gap, y: bodyY, w: heroW, h: bodyH },
      right: { x: x + inner + leftW + gap + heroW + gap, y: bodyY, w: rightW, h: bodyH },
      console: { x: x + inner, y: consoleY, w: availW, h: consoleH }
    }
  }

  // 인첸트별 표식 색 — 이름 해시로 고정 (같은 인첸트는 항상 같은 색)
  function enchColor(id) {
    var pal = [(0xFF63C08A | 0), (0xFF6FB6FF | 0), (0xFFC77DFF | 0), (0xFFFFB23E | 0),
      (0xFF7FE3D2 | 0), (0xFFF07A62 | 0), (0xFFB6F0CE | 0), (0xFFE8C8FF | 0)]
    var h = 0
    var s = String(id || '')
    for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) & 0x7FFFFFFF
    return pal[h % pal.length]
  }

  function newState(d) {
    var st = {
      items: [],
      selKey: '',
      selSlot: -1,
      listScroll: 0,
      crystals: 0, crystalSub: 0, crystalNeed: F.ENGRAVE_CRYSTAL || 1,
      xp: 0, xpNeed: F.ENGRAVE_XP || 3,
      gold: -1, goldIngots: 0, goldTotal: -1,
      clearNeed: Number(F.ENGRAVE_CLEAR_GOLD) > 0 ? Number(F.ENGRAVE_CLEAR_GOLD) : 10000,
      clearAsk: null,
      freeMode: false,
      hasBlock: false,
      win: 0,
      msg: '',
      busyT0: 0,
      reveal: null
    }
    applyPatch(st, d)
    return st
  }

  function applyPatch(st, d) {
    if (!d) return st
    if (String(d.itemsText || '').length > 0) st.items = S.decodeItems(String(d.itemsText))
    st.crystals = Number(d.crystals) || 0
    st.crystalSub = Number(d.crystalSub) || 0
    if (Number(d.crystalNeed) > 0) st.crystalNeed = Number(d.crystalNeed)
    if (Number(d.xp) >= 0) st.xp = Number(d.xp) || 0
    if (Number(d.xpNeed) > 0) st.xpNeed = Number(d.xpNeed)
    // freeAdmin 은 readPacket 이 0/1 로 꺼낸 값이다 (원본 Tag 를 Boolean 으로 읽지 않는다)
    st.freeMode = (d.freeAdmin === 1 || d.freeAdmin === true)
    st.hasBlock = Number(d.hasBlock) === 1
    if (Number(d.win) > 0) st.win = Number(d.win)
    if (d.msg || d.outcome) st.busyT0 = 0
    if (Number(d.clearNeed) > 0) st.clearNeed = Math.floor(Number(d.clearNeed))
    if (Number(d.goldTotal) >= 0) { st.goldTotal = Number(d.goldTotal) || 0; st.gold = Number(d.gold) || 0; st.goldIngots = Number(d.goldIngots) || 0 }
    if (d.msg) st.msg = String(d.msg)
    var outcome = d.outcome === undefined || d.outcome === null ? '' : String(d.outcome)
    if (outcome === 'rolled' || outcome === 'cleared') {
      st.busyT0 = 0
      st.clearAsk = null
      st.reveal = {
        t0: nowMs(),
        outcome: outcome,
        slot: Number(d.slot || 0),
        enchId: String(d.enchId || ''),
        enchName: String(d.enchName || ''),
        enchLv: Number(d.enchLv || 0)
      }
      if (outcome === 'rolled') {
        st.selSlot = Number(d.slot || 0)
        playSfxSet('seal')
      } else {
        playSfxSet('unseal')
      }
    }
    return st
  }

  function findItem(st, key) {
    var k = String(key || '')
    if (!k) return null
    for (var i = 0; i < st.items.length; i++) {
      if (st.items[i].key === k) return st.items[i]
    }
    return null
  }

  function ensureSel(st) {
    if (findItem(st, st.selKey)) return
    st.selKey = st.items.length > 0 ? st.items[0].key : ''
  }

  function slotCount(item) {
    if (!item) return 0
    return S.gradeSlots(S.gradeIdOf(item.grade))
  }

  function usedSlots(item) {
    var n = 0
    if (!item || !item.slots) return 0
    for (var i = 0; i < item.slots.length; i++) {
      if (item.slots[i] && item.slots[i].id) n++
    }
    return n
  }

  function fixSlot(st, item) {
    var n = slotCount(item)
    if (n <= 0) { st.selSlot = -1; return }
    if (st.selSlot < 0 || st.selSlot >= n) {
      // 빈 칸을 먼저 고른다
      var pick = -1
      for (var i = 0; i < n; i++) {
        if (!item.slots[i]) { pick = i; break }
      }
      st.selSlot = pick >= 0 ? pick : 0
    }
  }

  function haveCrystals(st) {
    return st.crystals + Math.floor(st.crystalSub / (F.SUB_CRYSTAL_N || 4))
  }

  function canPayEngrave(st) {
    if (st.freeMode) return true
    return haveCrystals(st) >= st.crystalNeed && st.xp >= st.xpNeed
  }

  // ── 왼쪽: 장비 목록 ─────────────────────────────────────────
  function drawDex(g, font, L, st, sel, mx, my, push) {
    var r = L.left
    drawPanel(g, r)
    var y = drawPanelHead(g, font, r, '장비 목록', (st.items || []).length + '개')
    var listTop = y + 1
    var listH = r.y + r.h - 5 - listTop
    var visible = Math.max(1, Math.floor(listH / ROW_H))
    var items = st.items || []
    var maxScroll = Math.max(0, items.length - visible)
    var sc = clampInt(st.listScroll, 0, maxScroll)
    st.listScroll = sc
    for (var i = 0; i < visible; i++) {
      var idx = sc + i
      if (idx >= items.length) break
      var it = items[idx]
      var ry = listTop + i * ROW_H
      var on = sel && sel.key === it.key
      var hov = hit(mx, my, r.x + 2, ry, r.w - 4, ROW_H - 1)
      if (on) {
        if (!blitTex(g, 'rowSel', r.x + 2, ry, r.w - 4, ROW_H - 1)) fillRect(g, r.x + 2, ry, r.w - 4, ROW_H - 1, argb(70, 0x9A6BFF))
      } else if (hov) {
        fillRect(g, r.x + 2, ry, r.w - 4, ROW_H - 1, argb(38, 0xB98AF0))
      }
      drawMiniSlot(g, r.x + 3, ry + 1, 17, 17, on)
      drawItem(g, it.itemId, r.x + 4, ry + 2)
      drawStr(g, font, fitText(font, itemName(it.itemId), r.w - 26), r.x + 22, ry + 3,
        it.enh > 0 ? inkEnhColor(it.enh) : T.txt, true)
      var gid = S.gradeIdOf(it.grade)
      var n = S.gradeSlots(gid)
      var tag = gid === S.GRADE_UNID ? '미확인' : (S.gradeName(gid) + ' ' + usedSlots(it) + '/' + n)
      var tagCol = gid === S.GRADE_UNID ? T.txtFaint : S.gradeColor(gid)
      drawStr(g, font, fitText(font, tag, r.w - 30), r.x + 22, ry + 12, tagCol, true)
      if (it.lock) drawRightStr(g, font, '잠김', r.x + r.w - 5, ry + 3, T.redHi, true)
      push(r.x + 2, ry, r.w - 4, ROW_H - 1, 'sel:' + it.key)
    }
    return { maxScroll: maxScroll }
  }

  // ── 가운데: 장비 카드 + 각인 칸 6개 ─────────────────────────
  function drawSlots(g, font, L, st, sel, mx, my, push, t) {
    var r = L.hero
    drawPanel(g, r)
    var gid = sel ? S.gradeIdOf(sel.grade) : S.GRADE_UNID
    var head = drawPanelHead(g, font, r, '각인 제단', sel ? S.gradeName(gid) : '장비 없음')

    // 장비 카드
    var cardH = 19
    var cardX = r.x + 4
    var cardW = r.w - 8
    if (!blitTex(g, 'plate', cardX, head, cardW, cardH)) fillRect(g, cardX, head, cardW, cardH, argb(120, 0x140F36))
    if (sel) {
      drawItem(g, sel.itemId, cardX + 2, head + 1)
      drawStr(g, font, fitText(font, itemName(sel.itemId), cardW - 70), cardX + 20, head + 5,
        sel.enh > 0 ? inkEnhColor(sel.enh) : T.txt, true)
      var tag = gid === S.GRADE_UNID ? '미확인' : S.gradeName(gid)
      drawRightStr(g, font, (sel.enh > 0 ? ('+' + sel.enh + '  ') : '') + tag, cardX + cardW - 5, head + 5,
        gid === S.GRADE_UNID ? T.txtFaint : S.gradeColor(gid), true)
    } else {
      drawStr(g, font, '장비를 선택하세요', cardX + 5, head + 5, T.txtFaint, true)
    }

    var gridY = head + cardH + 5
    var n = slotCount(sel)
    var cols = 3
    var gap = 4
    var tile = Math.min(TILE, Math.floor((cardW - gap * (cols - 1)) / cols))
    var gridW = tile * cols + gap * (cols - 1)
    var gx = r.x + Math.round((r.w - gridW) / 2)
    var reveal = st.reveal
    var spinning = st.busyT0 > 0

    for (var i = 0; i < F.MAX_SLOTS; i++) {
      var col = i % cols
      var row = Math.floor(i / cols)
      var tx = gx + col * (tile + gap)
      var ty = gridY + row * (tile + gap)
      var open = i < n
      var entry = sel && sel.slots ? sel.slots[i] : null
      var isSel = st.selSlot === i && open
      var flash = 0
      if (reveal && reveal.outcome === 'rolled' && reveal.slot === i) {
        var e = nowMs() - reveal.t0
        if (e < AN.REVEAL) flash = 1 - e / AN.REVEAL
      }
      if (!open) {
        drawInset(g, tx, ty, tile, tile)
        fillRect(g, tx + 1, ty + 1, tile - 2, tile - 2, argb(150, 0x08061E))
        drawCenterStr(g, font, '—', tx + Math.round(tile / 2), ty + Math.round(tile / 2) - 3, argb(120, 0x8A7AC8), true)
      } else if (!entry) {
        if (!blitTex(g, isSel ? 'slotSel' : 'slot', tx, ty, tile, tile)) drawMiniSlot(g, tx, ty, tile, tile, isSel)
        if (isSel) box(g, tx, ty, tile, tile, T.gold)
        var mm = spinning && isSel
        var lbl = mm ? '?' : ''
        if (mm) {
          var dots = Math.floor((nowMs() % 900) / 300)
          lbl = ''
          for (var dd = 0; dd <= dots; dd++) lbl += '·'
        }
        if (lbl) drawCenterStr(g, font, lbl, tx + Math.round(tile / 2), ty + Math.round(tile / 2) - 3, T.gold, true)
        else {
          var pcx = tx + Math.round(tile / 2)
          var pcy = ty + Math.round(tile / 2) - 1
          fillRect(g, pcx - 3, pcy, 7, 1, argb(110, 0x8FE8FF))
          fillRect(g, pcx, pcy - 3, 1, 7, argb(110, 0x8FE8FF))
        }
      } else {
        if (!blitTex(g, isSel ? 'slotSel' : 'slot', tx, ty, tile, tile)) drawMiniSlot(g, tx, ty, tile, tile, isSel)
        var ec = enchColor(entry.id)
        // 마법부여 표식 — 마름모 결정 + 레벨
        var ccx = tx + Math.round(tile / 2)
        var ccy = ty + Math.round(tile / 2) - 2
        var rad = Math.max(5, Math.round(tile * 0.30))
        fillDiamond(g, r, ccx, ccy, rad, argb(230, 0x0A0824))
        fillDiamond(g, r, ccx, ccy, rad - 1, ec)
        fillDiamond(g, r, ccx - 1, ccy - 1, Math.max(1, rad - 4), mixColor(ec, T.white, 0.55))
        fillClip(g, r, ccx - 1, ccy - rad + 1, 2, 2, argb(220, 0xFFFFFF))
        box(g, tx + 1, ty + tile - 10, tile - 2, 9, argb(170, 0x05041A))
        drawCenterStr(g, font, S.roman(entry.lv), ccx, ty + tile - 9, T.white, true)
        if (isSel) box(g, tx, ty, tile, tile, T.gold)
        if (flash > 0) fillRect(g, tx + 1, ty + 1, tile - 2, tile - 2, argb(Math.round(200 * flash), 0xFFFFFF))
      }
      push(tx, ty, tile, tile, open ? ('slot:' + i) : '')
    }

    // 선택 칸 상세
    var detY = gridY + tile * 2 + gap + 4
    var detH = Math.max(14, r.y + r.h - 4 - detY)
    drawInset(g, r.x + 4, detY, r.w - 8, detH)
    var entry2 = sel && sel.slots && st.selSlot >= 0 ? sel.slots[st.selSlot] : null
    if (!sel) {
      drawStr(g, font, '장비를 선택하세요', r.x + 8, detY + Math.round((detH - 8) / 2), T.txtFaint, true)
    } else if (n <= 0) {
      drawStr(g, font, gid === S.GRADE_UNID ? '먼저 숫돌에서 감정하세요' : '이 등급은 각인 칸이 없습니다', r.x + 8, detY + Math.round((detH - 8) / 2), T.txtFaint, true)
    } else if (entry2) {
      var ec2 = enchColor(entry2.id)
      fillRect(g, r.x + 7, detY + 3, 3, detH - 6, ec2)
      drawStr(g, font, S.enchName(entry2.id), r.x + 12, detY + 3, mixColor(ec2, T.white, 0.35), true)
      drawRightStr(g, font, 'Lv.' + entry2.lv + ' / 최대 ' + Math.min(S.gradeMaxLv(gid), S.enchTableMax(entry2.id)),
        r.x + r.w - 8, detY + 3, T.txtDim, true)
      if (detH >= 16) {
        // 교체 각인 없음 — 바꾸려면 비우고(10,000원) 다시 새긴다
        var swapTxt = '바꾸려면 [칸 비우기] ' + (st.freeMode ? '무료' : (fmtMoney(st.clearNeed) + '원')) + ' 후 각인'
        drawStr(g, font, fitText(font, swapTxt, r.w - 20), r.x + 12, detY + 12, T.txtFaint, true)
      }
    } else {
      drawStr(g, font, '빈 칸 — [랜덤 각인]으로 마법부여를 새깁니다', r.x + 8, detY + Math.round((detH - 8) / 2), T.txtFaint, true)
    }
  }

  // ── 오른쪽: 등급 · 재료 · 버튼 ───────────────────────────────
  function drawSide(g, font, L, st, sel, mx, my, push, t) {
    var r = L.right
    drawPanel(g, r)
    var y = drawPanelHead(g, font, r, '각인 정보', st.freeMode ? '무료' : '')
    var gid = sel ? S.gradeIdOf(sel.grade) : S.GRADE_UNID
    var n = slotCount(sel)
    var gcol = S.gradeColor(gid)

    // 등급 카드
    var cardH = 26
    var cardX = r.x + 3
    var cardW = r.w - 6
    if (!blitTex(g, 'plate', cardX, y, cardW, cardH)) fillRect(g, cardX, y, cardW, cardH, argb(120, 0x140F36))
    // 등급 색 띠 — 카드 테두리 안쪽에만 (위/아래 4px 여백)
    fillRect(g, cardX + 3, y + 4, 3, cardH - 8, gcol)
    drawStr(g, font, gid === S.GRADE_UNID ? '미확인' : S.gradeName(gid), cardX + 11, y + 3,
      gid === S.GRADE_UNID ? T.txtFaint : S.gradeColorHi(gid), true)
    drawRightStr(g, font, n + '칸', cardX + cardW - 14, y + 3, T.txt, true)
    drawStr(g, font, n > 0 ? ('최대 Lv.' + S.gradeMaxLv(gid)) : '각인 불가', cardX + 11, y + 13,
      n > 0 ? T.txtDim : T.txtFaint, true)
    drawRightStr(g, font, usedSlots(sel) + '/' + (n > 0 ? n : 0), cardX + cardW - 14, y + 13, T.txtDim, true)
    y += cardH + 4

    // 재료
    var cTxt = st.freeMode ? '무료' : (st.crystals + '/' + st.crystalNeed)
    var w1 = drawChip(g, font, r.x + 3, y, F.ITEM_CRYSTAL, cTxt, st.freeMode || st.crystals >= st.crystalNeed ? T.txt : T.redHi, false)
    var xTxt = st.freeMode ? '무료' : (Math.floor(st.xp) + '/' + st.xpNeed + 'Lv')
    drawChip(g, font, r.x + 7 + w1, y, 'minecraft:experience_bottle', xTxt, st.freeMode || st.xp >= st.xpNeed ? T.txt : T.redHi, false)
    y += 18
    if (!st.freeMode && st.crystalSub > 0 && st.crystals < st.crystalNeed) {
      drawStr(g, font, '자수정 ' + st.crystalSub + '개 보유', r.x + 4, y, T.txtFaint, true)
      y += 9
    }

    // 버튼 — 랜덤 각인(빈 칸) / 칸 비우기(10,000원)
    var bw = r.w - 8
    var bh = 18
    var bx = r.x + 4
    var filled = !!(sel && sel.slots && st.selSlot >= 0 && sel.slots[st.selSlot])
    var emptySel = !!(sel && sel.slots && st.selSlot >= 0 && !sel.slots[st.selSlot])
    // 찬 칸에는 각인할 수 없다 (교체 각인 없음) — 비우기는 아래 버튼
    var enabled = !!sel && n > 0 && emptySel && st.busyT0 <= 0 && canPayEngrave(st) && !sel.lock
    var by = y + 2
    var label = '랜덤 각인'
    if (st.busyT0 > 0) label = '각인 중…'
    var hov = hit(mx, my, bx, by, bw, bh)
    drawArcaneButton(g, font, bx, by, bw, bh, label, 'gold', enabled, hov && enabled)
    if (enabled) push(bx, by, bw, bh, 'engrave')
    by += bh + 3

    var canClear = !!(sel && filled && st.busyT0 <= 0 && !sel.lock && !st.clearAsk)
    var hov2 = hit(mx, my, bx, by, bw, bh)
    var clearLabel = st.freeMode ? '칸 비우기 (무료)' : ('칸 비우기 ' + fmtMoney(st.clearNeed) + '원')
    drawArcaneButton(g, font, bx, by, bw, bh, clearLabel, 'ghost', canClear, hov2 && canClear)
    if (canClear) push(bx, by, bw, bh, 'clear')

    // 안내
    var hintY = r.y + r.h - 22
    if (hintY > by + bh + 2) {
      drawStr(g, font, fitText(font, '칸을 눌러 고른 뒤 각인', r.w - 8), r.x + 4, hintY, T.txtFaint, true)
      drawStr(g, font, fitText(font, '같은 마법부여는 중복되지 않습니다', r.w - 8), r.x + 4, hintY + 9, T.txtFaint, true)
    }
  }

  // ── 아래: 결과 문구 ─────────────────────────────────────────
  function drawConsole(g, font, L, st, sel, mx, my, push, t) {
    var r = L.console
    drawInset(g, r.x, r.y, r.w, r.h)
    fillRect(g, r.x, r.y, r.w, 1, argb(60, 0xB98AF0))
    var line1 = sel ? (itemName(sel.itemId) + (sel.enh > 0 ? ('  +' + sel.enh) : '')) : '장비를 고르세요'
    var gid = sel ? S.gradeIdOf(sel.grade) : S.GRADE_UNID
    if (sel) line1 += '  [' + (gid === S.GRADE_UNID ? '미확인' : S.gradeName(gid)) + ']'
    drawStr(g, font, fitText(font, line1, r.w - 180), r.x + 6, r.y + 5, T.txt, true)
    var msg = st.msg || (st.busyT0 > 0 ? '룬이 마법부여를 고르는 중…' : '칸을 고르고 [랜덤 각인]을 누르세요')
    drawStr(g, font, fitText(font, msg, r.w - 12), r.x + 6, r.y + 16, T.txtDim, true)
    var costTxt = st.freeMode ? '관리자 무료 — 재료 없음'
      : ('마력 결정 ' + st.crystalNeed + ' + 경험치 ' + st.xpNeed + 'Lv')
    drawRightStr(g, font, costTxt, r.x + r.w - 6, r.y + 5, st.freeMode ? T.gold : T.txtFaint, true)
    if (r.h >= 46) {
      // 찬 칸을 고르면 바꾸는 방법을 아래 줄에 알려 준다 (교체 각인 없음)
      var foot = '1 ~ ' + Math.max(1, S.gradeMaxLv(gid)) + '레벨 · 장비 종류에 맞는 마법부여'
      if (sel && sel.slots && st.selSlot >= 0 && sel.slots[st.selSlot]) {
        foot = '이 칸은 [칸 비우기] ' + (st.freeMode ? '무료' : (fmtMoney(st.clearNeed) + '원')) + ' 후 다시 각인할 수 있습니다'
      }
      drawStr(g, font, fitText(font, foot, r.w - 12), r.x + 6, r.y + r.h - 11, T.txtFaint, true)
    }
  }

  // ── 각인 결과 띠 ────────────────────────────────────────────
  function drawResultStrip(g, font, L, st, t) {
    if (!st.reveal) return
    var e = t - st.reveal.t0
    if (e > AN.REVEAL) { st.reveal = null; return }
    var isClear = st.reveal.outcome === 'cleared'
    var txt = isClear
      ? ('칸 비움 — ' + st.reveal.enchName + ' ' + S.roman(st.reveal.enchLv))
      : ('◆ ' + st.reveal.enchName + ' ' + S.roman(st.reveal.enchLv))
    var w = strW(font, txt) + 30
    var scaled = 1.0 + 0.45 * Math.max(0, 1 - e / 280)
    var cx = L.hero.x + L.hero.w / 2
    var y = L.hero.y + 2
    var x = cx - w / 2
    var a = Math.round(235 * Math.min(1, Math.max(0, (AN.REVEAL - e) / 460)))
    fillRect(g, x + 1, y + 2, w, 14, argb(Math.round(a * 0.6), 0x000000))
    if (!blitTex(g, 'plate', x, y, w, 14)) fillRect(g, x, y, w, 14, argb(200, 0x140F36))
    box(g, x, y, w, 14, isClear ? T.arcDk : T.gold)
    drawFitCentered(g, font, txt, cx, y + 3, w - 8, scaled, isClear ? T.txtDim : (0xFFFFE9A8 | 0), true)
  }

  // ══════════════════════════════════════════════════════════════
  // 화면 클래스
  // ══════════════════════════════════════════════════════════════
  var activeEngrave = null

  function sendCloseOnce(scr) {
    if (!scr || scr.__engraveClosed) return
    scr.__engraveClosed = true
    // 새 창으로 교체되는 중이면 닫힘 패킷을 보내지 않는다
    // (보내면 서버가 방금 연 관리자 무료 세션을 지워 버린다)
    if (scr.__engraveSuppressClose) return
    var win = 0
    try { win = Number(scr.__engraveState.win) || 0 } catch (e0) {}
    try { mc.player.sendData('engrave:close', { win: win }) } catch (e) {}
  }

  function doAction(st, action) {
    if (!action) return
    if (action === 'refresh') {
      playSfxSet('click')
      try { mc.player.sendData('engrave:refresh', { win: st.win || 0 }) } catch (e0) {}
      return
    }
    if (action.indexOf('sel:') === 0) {
      st.selKey = action.substring(4)
      st.selSlot = -1
      st.msg = ''
      playSfxSet('click')
      return
    }
    if (action.indexOf('slot:') === 0) {
      st.selSlot = clampInt(Number(action.substring(5)), 0, F.MAX_SLOTS - 1)
      playSfxSet('click')
      return
    }
    var sel = findItem(st, st.selKey)
    if ((action === 'engrave' || action === 'clearYes') && st.busyT0 > 0 && (nowMs() - st.busyT0) < 4000) return
    if (action === 'engrave') {
      if (!sel) { st.msg = '장비를 먼저 고르세요.'; return }
      if (sel.lock) { st.msg = '잠긴 장비입니다. 강화창 [잠금] 탭에서 먼저 풀어 주세요.'; return }
      var gid = S.gradeIdOf(sel.grade)
      if (slotCount(sel) <= 0) {
        st.msg = gid === S.GRADE_UNID ? '감정하지 않은 장비입니다 — 숫돌에서 먼저 감정하세요.' : '이 등급은 각인 칸이 없습니다 — 다시 감정해 보세요.'
        playSfxSet('fail')
        return
      }
      if (st.selSlot < 0) { st.msg = '각인할 칸을 먼저 고르세요.'; return }
      if (sel.slots && sel.slots[st.selSlot]) {
        st.msg = '이미 각인이 있는 칸입니다 — 바꾸려면 먼저 [칸 비우기]로 비워 주세요.'
        playSfxSet('fail')
        return
      }
      if (!canPayEngrave(st)) {
        st.msg = '재료가 부족합니다 — 마력 결정 ' + st.crystalNeed + '개 + 경험치 ' + st.xpNeed + 'Lv'
        playSfxSet('fail')
        return
      }
      st.busyT0 = nowMs()
      st.msg = '룬이 마법부여를 고르는 중…'
      playSfxSet('charge')
      var ok = true
      try { mc.player.sendData('engrave:roll', { key: sel.key, item: sel.itemId, slot: st.selSlot, win: st.win || 0 }) } catch (e1) { ok = false }
      if (!ok) { st.busyT0 = 0; st.msg = '서버로 요청을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.' }
      return
    }
    if (action === 'clear') {
      if (!sel || !sel.slots || st.selSlot < 0) return
      if (sel.lock) { st.msg = '잠긴 장비입니다.'; return }
      var had = sel.slots[st.selSlot]
      if (!had) { st.msg = '비어 있는 칸입니다.'; return }
      // 바로 서버로 보내지 않고 확인 팝업을 띄운다 — [비우기]를 눌러야 나간다
      st.clearAsk = {
        key: sel.key, item: sel.itemId, slot: st.selSlot,
        name: S.enchName(had.id), lv: had.lv, id: had.id,
        cost: st.freeMode ? 0 : st.clearNeed, win: st.win || 0
      }
      st.msg = '칸 비우기 — 비용 ' + (st.freeMode ? '무료 (관리자)' : (fmtMoney(st.clearNeed) + '원')) + ' · 확인해 주세요'
      playSfxSet('click')
      return
    }
    if (action === 'clearYes') {
      var ask = st.clearAsk
      st.clearAsk = null
      if (!ask) return
      st.busyT0 = nowMs()
      st.msg = ask.cost > 0 ? ('칸을 비우는 중… (-' + fmtMoney(ask.cost) + '원)') : '칸을 비우는 중…'
      playSfxSet('click')
      try { mc.player.sendData('engrave:clear', { key: ask.key, item: ask.item, slot: ask.slot, win: ask.win || st.win || 0 }) } catch (e2) {}
      return
    }
    if (action === 'clearNo') {
      st.clearAsk = null
      st.msg = '칸 비우기를 취소했습니다.'
      playSfxSet('click')
    }
  }

  function openEngraveScreen(state, data) {
    var scr = new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, partialTick) {},

      render(g, mx, my, partialTick) {
        this.super$renderBackground(g, mx, my, partialTick)
        var font = this.font
        var st = state
        var clicks = []
        var now = nowMs()
        if (st.busyT0 > 0 && (now - st.busyT0) > (AN.ROLL + 3200)) st.busyT0 = 0

        var L = layoutOf(this.width, this.height)
        drawBackdrop(g, this.width, this.height, L)
        drawWindowBase(g, L)
        drawTitlePlate(g, font, L, '마력 각인')

        var chipY = L.title.y + 4
        var closeX = L.x + L.w - 28
        var right = closeX - 5
        var cTxt = String(st.crystals)
        var w2 = strW(font, cTxt) + 21
        var xpTxt = 'Lv ' + Math.floor(st.xp || 0)
        var w1 = strW(font, xpTxt) + 21
        drawChip(g, font, right - w1, chipY, 'minecraft:experience_bottle', xpTxt, T.txt, false)
        drawChip(g, font, right - w1 - 3 - w2, chipY, F.ITEM_CRYSTAL, cTxt, T.txt, false)
        drawAdminBadge(g, font, L, st, now)
        var closeHov = hit(mx, my, closeX, chipY, 16, 16)
        drawClose(g, font, closeX, chipY, closeHov)
        clicks.push({ x: closeX, y: chipY, w: 16, h: 16, action: 'close' })

        drawInset(g, L.infoX, L.infoY, L.infoW, L.infoH)
        fillRect(g, L.infoX, L.infoY, L.infoW, 1, argb(50, 0xB98AF0))
        var tip = st.hasBlock
          ? '마법부여대 — 칸을 고르면 맞는 마법부여가 무작위로 새겨집니다'
          : '/각인 — 칸을 고르면 맞는 마법부여가 무작위로 새겨집니다'
        var refX = L.infoX + L.infoW - 4 - 54
        drawStr(g, font, fitText(font, tip, refX - 4 - (L.infoX + 7)), L.infoX + 7, L.infoY + 5, T.txtDim, true)
        var refHov = hit(mx, my, refX, L.infoY, 54, L.infoH)
        drawRefreshBtn(g, font, refX, L.infoY, refHov, L.infoH)
        clicks.push({ x: refX, y: L.infoY, w: 54, h: L.infoH, action: 'refresh' })
        ornRule(g, L.infoX + 8, L.infoY + L.infoH + 3, L.infoW - 16, T.arcMid)

        ensureSel(st)
        var sel = findItem(st, st.selKey)
        fixSlot(st, sel)
        var res = drawDex(g, font, L, st, sel, mx, my, function (x, y, w, h, a) {
          clicks.push({ x: x, y: y, w: w, h: h, action: a })
        })
        st.listScroll = clampInt(st.listScroll, 0, res.maxScroll)
        drawSlots(g, font, L, st, sel, mx, my, function (x, y, w, h, a) {
          clicks.push({ x: x, y: y, w: w, h: h, action: a })
        }, now)
        drawSide(g, font, L, st, sel, mx, my, function (x, y, w, h, a) {
          clicks.push({ x: x, y: y, w: w, h: h, action: a })
        }, now)
        drawConsole(g, font, L, st, sel, mx, my, function (x, y, w, h, a) {
          clicks.push({ x: x, y: y, w: w, h: h, action: a })
        }, now)
        drawResultStrip(g, font, L, st, now)
        if (!st.reveal) drawStatus(g, font, L, st.msg)
        // 확인 팝업은 맨 마지막 — 화면 최상단(z=600)
        drawClearConfirm(g, font, this.width, this.height, L, st, mx, my, function (x, y, w, h, a) {
          clicks.push({ x: x, y: y, w: w, h: h, action: a })
        })

        this.__clicks = clicks
      },

      mouseClicked(mx, my, button) {
        // 팝업이 떠 있으면 팝업 밖 클릭은 "닫기" — 뒤 버튼으로 새지 않게 여기서 끝낸다
        if (button === 0 && state.clearAsk) {
          var cs = this.__clicks || []
          for (var ci = cs.length - 1; ci >= 0; ci--) {
            var ca = cs[ci]
            if (ca.action !== 'clearYes' && ca.action !== 'clearNo') continue
            if (hit(mx, my, ca.x, ca.y, ca.w, ca.h)) { doAction(state, ca.action); return true }
          }
          state.clearAsk = null
          state.msg = '칸 비우기를 취소했습니다.'
          return true
        }
        if (button === 0 && this.__clicks) {
          for (var i = this.__clicks.length - 1; i >= 0; i--) {
            var a = this.__clicks[i]
            if (!a.action) continue
            if (hit(mx, my, a.x, a.y, a.w, a.h)) {
              if (a.action === 'close') { playSfxSet('click'); mc.setScreen(null); return true }
              doAction(state, a.action)
              return true
            }
          }
        }
        return this.super$mouseClicked(mx, my, button)
      },

      mouseScrolled(mx, my, sx, sy) {
        var L = layoutOf(this.width, this.height)
        if (hit(mx, my, L.left.x, L.left.y, L.left.w, L.left.h)) {
          state.listScroll = Math.max(0, state.listScroll + (sy < 0 ? 1 : -1))
          return true
        }
        return false
      },

      keyPressed(keyCode, scanCode, modifiers) {
        // 팝업이 떠 있으면 ESC는 팝업만 닫고, 다른 키는 잡아 둔다 (엉뚱한 각인 방지)
        if (state.clearAsk) {
          if (keyCode === 256) { doAction(state, 'clearNo'); return true }
          return true
        }
        if (keyCode === 256) { mc.setScreen(null); return true }
        if (keyCode === 82) { doAction(state, 'refresh'); return true }
        if (keyCode === 257 || keyCode === 32) { doAction(state, 'engrave'); return true }
        return this.super$keyPressed(keyCode, scanCode, modifiers)
      },

      removed() { sendCloseOnce(this) },

      isPauseScreen() { return false }
    }, Text.of('마력 각인'))

    try { scr.__engraveState = state } catch (eS) {}
    return scr
  }

  function openEngrave(state, data) {
    var scr = openEngraveScreen(state, data)
    playSfxSet('open')
    try { if (activeEngrave && mc.screen === activeEngrave) activeEngrave.__engraveSuppressClose = true } catch (eSup) {}
    mc.setScreen(scr)
    activeEngrave = scr
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived('engrave:open', event => safe('engrave_open', () => {
    var d = readPacket(event.data)
    var patch = newState(d)
    if (activeEngrave && mc.screen === activeEngrave) {
      var st = null
      try { st = activeEngrave.__engraveState } catch (e0) { st = null }
      if (st) { applyPatch(st, d); return }
    }
    openEngrave(patch, d)
  }))

  NetworkEvents.dataReceived('engrave:force_close', event => safe('engrave_force_close', () => {
    if (!activeEngrave || mc.screen !== activeEngrave) return
    activeEngrave = null
    mc.setScreen(null)
  }))

  console.info('[Engrave] 클라이언트 v1 · v2 준비 완료 (진짜 마법부여 랜덤 각인 · 칸 0~6)')
})()
