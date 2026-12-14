// kubejs/client_scripts/Engrave_Client_v1.js
// ◆ 마력 각인 — 다크 아케인 크리스탈(D 스타일) 독립 창 (클라이언트)
//
// 필요 파일
//   kubejs/startup_scripts/Forge_Shared_v5.js    (공통 표 · 각인 정의)
//   kubejs/server_scripts/Forge_Server_*.js      (서버)
//   kubejs/client_scripts/Forge_Client_v14.js    (강화 · 분해 · 잠금 창)
//   kubejs/client_scripts/Engrave_Client_v1.js   ← 이 파일 (마력 각인 전용)
//   (구버전 Forge_Client_v13.js 는 지워 주세요 — 각인 탭이 있던 옛 창입니다)
//
// ── v1 ──────────────────────────────────────────────────────────
//  1) 옛 강화 창의 「마력 각인」 탭을 독립 창으로 분리했습니다.
//     장비 선택 · 각인 목록 · 슬롯 2칸 선택 · 적용(교체)/해제 · 비용 표시 ·
//     결과 메시지를 전용 다크 아케인 크리스탈 텍스처 세트
//     kubejs:textures/gui/engrave_v1/ (window·title_plate·panel·inset·
//     plate·slot·crystal_mark·rune_divider_v·portal·button_* 등)로
//     그립니다. 딥 네이비+퍼플 패널에 시안/바이올렛 룬 글로우.
//     텍스처가 없으면 같은 톤의 코드 그리기 폴백으로 자동 전환됩니다.
//  2) 채널: engrave:open 수신 / engrave:refresh · engrave:seal ·
//     engrave:unseal 송신. 데이터 필드는 기존 enchant 모드와 같습니다
//     (itemsText · crystals · crystalSub · xp · freeAdmin · msg 등).
//     각인 무료는 /각인 관리로 연 관리자 각인창만입니다 (일반 창은 OP여도 재료 필요).
//  3) 슬롯을 클릭해 선택합니다. 빈 슬롯이 있으면 처음엔 빈 슬롯이
//     자동으로 선택되고, 찬 슬롯에 적용하면 교체됩니다.
//  4) 아이템 툴팁의 각인 표시는 Forge_Client_v14.js 가 담당합니다
//     (두 파일이 겹쳐 그리지 않도록 여기서는 등록하지 않습니다).
//
// ── v1 · 2026-12-15 리뉴얼 (engrave_v1 텍스처 전면 교체 + 배치 정리) ──
//  1) 창틀·패널·inset 은 9-슬라이스(blitNine)로 그립니다 — 비율이 다른 사각형에
//     통째로 늘려도 룬 테두리·모서리 결정 장식이 찌그러지지 않습니다.
//  2) 레이아웃을 새 창틀 두께(가로 22px · 위 28px · 아래 26px)에 맞췄습니다.
//  3) 닫기 버튼은 각인 전용 close.png(수정 결정 표식)로, 자원 칩은 창틀 위 오른쪽에
//     정렬했습니다.
//  4) 상단 안내 띠를 창틀 안쪽으로 내리고, 그 아래 룬 구분선 위치를 맞췄습니다.
//
// ── KubeJS Rhino 1.21.1 규칙 (강화 창과 동일) ─────────────────────
//  · drawString 은 6인자 명시 시그니처 + 5인자 폴백.
//  · g.fill 은 끝점 두 개 → fillRect 헬퍼로만 폭/높이를 넘깁니다.
//  · 변수는 전부 ES5 함수 스코프 var. 두 파일 모두 IIFE 라 전역 이름이
//    충돌하지 않습니다 (공통 그리기 헬퍼는 각 파일에 복사돼 있습니다).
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

  // ══════════════════════════════════════════════════════════════
  // GUI 텍스처 — kubejs/assets/kubejs/textures/gui/engrave_v1/ (다크 아케인 크리스탈 전용 세트)
  //   없으면 전부 fill 그림으로 자동 폴백한다 (화면이 죽지 않는다)
  // ══════════════════════════════════════════════════════════════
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

  // ══════════════════════════════════════════════════════════════
  // 레이아웃 — 상단 명판 · 안내 띠 · 좌 장비 목록 · 중앙 그림판 · 우 각인 목록 · 하단 콘솔
  // ══════════════════════════════════════════════════════════════
  function layoutOf(sw, sh) {
    var W = Math.min(478, Math.max(400, sw - 20))
    var H = Math.min(268, Math.max(226, sh - 14))
    var x = Math.floor((sw - W) / 2)
    var y = Math.floor((sh - H) / 2)
    var inner = 22          // engrave_v1 window.png 의 룬 테두리 안쪽
    var titleH = 26
    var infoY = y + 30
    var infoH = 17
    var consoleH = clampInt(H * 0.204, 48, 54)
    var consoleY = y + H - 26 - consoleH
    var bodyY = infoY + infoH + 3
    var bodyH = Math.max(60, consoleY - 4 - bodyY)
    var availW = W - inner * 2
    var leftW = clampInt(availW * 0.24, 96, 118)
    var rightW = clampInt(availW * 0.27, 108, 140)
    var gap = 6
    var heroW = availW - leftW - rightW - gap * 2
    return {
      sw: sw, sh: sh,
      x: x, y: y, w: W, h: H,
      title: { x: x + Math.floor((W - 150) / 2), y: y + 3, w: 150, h: titleH },
      infoY: infoY, infoH: infoH,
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
  // 창 크롬 — 아케인 크리스탈 창틀(window) + 제목 명판(title_plate) + 안내 띠 + 자원 칩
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
  function drawRefreshBtn(g, font, x, y, hovered) {
    var w = 54
    var h = 18
    fillRect(g, x + 1, y + 2, w, h, (0x66000000 | 0))
    if (!blitTex(g, hovered ? 'tabOn' : 'tabOff', x, y, w, h)) {
      bevelBox(g, x, y, w, h, hovered ? T.arcMid : (0xFF2A2060 | 0), hovered ? T.arcDk : (0xFF0C0A28 | 0), hovered ? T.arcHi : T.arcDk)
    }
    // 순환 화살표 글리프
    ringCircle(g, x + 9, y + 9, 4, hovered ? T.gold : T.arcHi, 1)
    fillRect(g, x + 11, y + 3, 4, 2, hovered ? T.gold : T.arcHi)
    fillRect(g, x + 13, y + 5, 2, 2, hovered ? T.gold : T.arcHi)
    drawStr(g, font, '새로고침', x + 17, y + 5, hovered ? T.gold : T.txtDim, true)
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

  // ══════════════════════════════════════════════════════════════
  // 패널 · 위젯
  // ══════════════════════════════════════════════════════════════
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
  function drawCellBar(g, x, y, w, h, level, maxLevel) {
    var n = maxLevel
    var gap = 1
    var cw = Math.floor((w - gap * (n - 1)) / n)
    if (!(cw > 0) || !(h > 0)) return
    for (var i = 0; i < n; i++) {
      var cxp = x + i * (cw + gap)
      var on = i < level
      if (on) {
        var col = inkEnhColor(i + 1)
        vgrad(g, cxp, y, cw, h, mixColor(col, T.white, 0.35), mixColor(col, T.ink, 0.30))
        box(g, cxp, y, cw, h, mixColor(col, T.white, 0.55))
      } else {
        fillRect(g, cxp, y, cw, h, (0xFF181444 | 0))
        box(g, cxp, y, cw, h, (0xFF342C78 | 0))
      }
    }
  }

  // 각인 슬롯 한 칸
  // 각인 슬롯 한 칸 (정보 표시 · 각인 창에서는 선택 가능)
  function drawSealSlot(g, font, x, y, w, h, seal, canRemove, mx, my) {
    if (seal) {
      if (!blitTex(g, 'inset', x, y, w, h)) {
        vgrad(g, x, y, w, h, (0xFF2A3A34 | 0), (0xFF131E1A | 0))
      }
      fillRect(g, x + 1, y + 1, w - 2, h - 2, argb(56, 0x1F7A6B))
      box(g, x, y, w, h, T.arcDk)
      fillRect(g, x + 1, y + 1, w - 2, 1, argb(70, 0x6FE3C8))
      drawMiniSlot(g, x + 2, y + Math.round((h - 18) / 2), 18, 18, false)
      drawItem(g, seal.icon, x + 3, y + Math.round((h - 16) / 2))
      drawStr(g, font, fitText(font, seal.name, w - 34), x + 22, y + Math.round((h - 8) / 2) - 1, T.txt, true)
      if (canRemove) {
        var bx = x + w - 12
        var by = y + Math.round((h - 8) / 2)
        if (hit(mx, my, bx - 3, by - 3, 14, 14)) fillRect(g, bx - 3, by - 3, 14, 14, T.redDk)
        drawCenterStr(g, font, '×', bx, by - 1, hit(mx, my, bx - 3, by - 3, 14, 14) ? T.white : T.txtDim, true)
      }
    } else {
      drawInset(g, x, y, w, h)
      drawStr(g, font, '빈 슬롯', x + 5, y + Math.round((h - 8) / 2), T.txtFaint, true)
    }
  }

  // 상태 문구 토스트
  // 상태 문구 토스트 — 아케인 테 inset 쪽지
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
    fillRect(g, tx + 2, ty + 3, boxW, boxH, (0x66000000 | 0))
    var tooltipImg = blitNine(g, 'panel', tx, ty, boxW, boxH, 48, 6)
    if (!tooltipImg) {
      vgrad(g, tx, ty, boxW, boxH, (0xFF201A52 | 0), (0xFF0A0824 | 0))
    }
    box(g, tx, ty, boxW, boxH, T.arcMid)
    for (var j = 0; j < lines.length; j++) {
      drawStr(g, font, String(lines[j].text), tx + 6, ty + 4 + j * 10, (lines[j].color | 0), true)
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
    var stepTxt = item ? ('+' + enh + ' → +' + Math.min(F.MAX_ENH, enh + 1)) : ''
    var stepW = item ? strW(font, stepTxt) : 0
    var labelTxt = (r.w - 10 - stepW - 8 >= strW(font, '강화 단계')) ? '강화 단계' : '단계'
    drawStr(g, font, labelTxt, r.x + 5, y + 1, T.txtDim, true)
    if (item) {
      drawRightStr(g, font, stepTxt, r.x + r.w - 5, y + 1, enh > 0 ? inkEnhColor(enh) : T.txtDim, true)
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
          vgrad(g, r.x + 3, ry, r.w - 6, ROW_H - 2, (0xFF342A78 | 0), (0xFF141038 | 0))
        }
        box(g, r.x + 3, ry, r.w - 6, ROW_H - 2, T.gold)
        fillRect(g, r.x + 3, ry, 2, ROW_H - 2, T.arcHi)
      } else if (hov) {
        fillRect(g, r.x + 3, ry, r.w - 6, ROW_H - 2, argb(22, 0xB98AF0))
      }
      drawMiniSlot(g, r.x + 5, ry + 1, 18, 18, sel)
      drawItem(g, it.itemId, r.x + 6, ry + 2)
      var nameW = r.w - 34
      var nm = fitText(font, itemName(it.itemId), nameW)
      var nameCol = it.enh > 0 ? inkEnhColor(it.enh) : T.txt
      if (it.lock) nameCol = T.txtDim
      drawStr(g, font, nm, r.x + 26, ry + 1, nameCol, true)
      var sub = []
      if (it.enh > 0) sub.push('+' + it.enh)
      sub.push(it.cat === 'weapon' ? '무기' : (it.cat === 'armor' ? '방어구' : '도구'))
      if ((it.seals || []).length > 0 && nameW > 90) sub.push('◆' + it.seals.length)
      drawStr(g, font, fitText(font, sub.join(' · '), nameW), r.x + 26, ry + 11, T.txtDim, true)
      if (it.lock) {
        // 잠금 표시는 아이콘 칸 모서리에 작게 — 이름을 가리지 않게
        fillRect(g, r.x + 18, ry + 15, 8, 8, argb(235, 0x2A1A10))
        box(g, r.x + 18, ry + 15, 8, 8, T.gold)
        fillRect(g, r.x + 19, ry + 18, 5, 4, T.goldDim)
        fillRect(g, r.x + 21, ry + 16, 1, 3, T.inkGold)
      }
      if (pushClick) pushClick(r.x + 3, ry, r.w - 6, ROW_H - 2, 'sel:' + it.key)
      if (hov) {
        tip = []
        tip.push({ text: itemName(it.itemId), color: inkEnhColor(it.enh || 0) })
        tip.push({ text: '강화 +' + (it.enh || 0) + ' · ' + (it.cat === 'weapon' ? '무기' : (it.cat === 'armor' ? '방어구' : '도구')), color: T.inkGold })
        if (it.seals && it.seals.length > 0) {
          for (var k = 0; k < it.seals.length; k++) {
            var sd = S.sealById(it.seals[k])
            if (sd) tip.push({ text: '◆ ' + sd.name, color: T.mint })
          }
        }
        tip.push({ text: it.lock ? '잠김 — 강화창 잠금 탭에서 해제' : '클릭해서 선택', color: T.txtDim })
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
      fillRect(g, trackX, trackY + Math.round(travel * tpos), 2, thumbH, T.arcMid)
    }
    return { tip: tip, maxScroll: maxScroll, visible: visible }
  }

  // ══════════════════════════════════════════════════════════════
  // 가운데 — 아케인 포털 룬 링(portal) + 장비 + 3칸 슬롯 계기판
  // ══════════════════════════════════════════════════════════════
  function drawHeroStrip(g, font, r, cells, selIdx, pushClick) {
    var h = Math.min(34, Math.round(r.h * 0.24))
    var y = r.y + r.h - h
    vgrad(g, r.x + 1, y, r.w - 2, h, (0xFF141038 | 0), (0xFF05041A | 0))
    fillRect(g, r.x + 1, y, r.w - 2, 1, T.arcDk)
    var n = cells.length
    var cw = Math.floor((r.w - 4) / n)
    for (var i = 0; i < n; i++) {
      var cx0 = r.x + 2 + i * cw
      // 각인 슬롯 칸 — inset 텍스처로 움푹 들어가게, 선택 칸은 금테
      drawInset(g, cx0 + 1, y + 2, cw - 2, h - 4)
      if (selIdx !== undefined && selIdx !== null && i === selIdx) {
        fillRect(g, cx0 + 1, y + 2, cw - 2, h - 4, argb(40, 0x6FE3C8))
        box(g, cx0 + 1, y + 2, cw - 2, h - 4, T.gold)
      }
      drawFitCentered(g, font, cells[i].label, cx0 + cw / 2, y + 3, cw - 6, 0.86, T.txtDim, true)
      drawFitCentered(g, font, cells[i].value, cx0 + cw / 2, y + 13, cw - 6, 1.05, cells[i].color, true)
      if (cells[i].value2 && h >= 32) drawFitCentered(g, font, cells[i].value2, cx0 + cw / 2, y + 23, cw - 6, 0.86, cells[i].color2 || T.txtDim, true)
      if (pushClick && cells[i].action) pushClick(cx0, y, cw, h, cells[i].action)
    }
    box(g, r.x + 1, y, r.w - 2, h, T.arcDk)
  }

  // ── 아케인 포털 연출 — 서로 반대로 도는 룬 링 + 떠오르는 결정 가루 + 맥동 ──
  function drawPortalFx(g, r, item, t) {
    var cx = r.x + Math.round(r.w * 0.5)
    var cy = r.y + Math.round(r.h * 0.37)
    var pulse = 0.55 + 0.45 * Math.sin(t * 0.0032)
    var base = r.h * 0.29
    var spin = t * 0.00022

    // 1) 시안 룬 원호 3개 (시계 방향, 28초/바퀴)
    for (var i = 0; i < 3; i++) {
      var a0 = spin + i * 2.0944
      arcDots(g, r, cx, cy, Math.round(base * 1.04), a0, a0 + 0.8, argb(Math.round(175 * pulse), 0x8FE8FF), 2)
    }
    // 2) 바이올렛 점 룬 링 (반시계)
    var n = 10
    for (var k = 0; k < n; k++) {
      var ang = -spin * 2.1 + (k / n) * 6.2832
      var px = cx + Math.cos(ang) * base * 1.20
      var py = cy + Math.sin(ang) * base * 1.20 * 0.84
      var al = 145 + Math.round(100 * (0.5 + 0.5 * Math.sin(t * 0.0045 + k * 1.3)))
      fillClip(g, r, Math.round(px), Math.round(py), 2, 2, argb(al, 0xB98AF0))
    }
    // 3) 결정 가루 (아래에서 위로)
    for (var e = 0; e < 12; e++) {
      var ph = hash01(e * 11 + 4)
      var life = 1 - ((t * 0.00020 + ph) % 1)
      var sx = cx + (hash01(e * 7 + 1) - 0.5) * r.w * 0.46
      var sy = cy + r.h * 0.26 - life * r.h * 0.56
      var alpha = Math.round(205 * life * life)
      if (alpha < 10) continue
      fillClip(g, r, Math.round(sx), Math.round(sy), life > 0.8 ? 2 : 1, life > 0.8 ? 2 : 1, argb(alpha, e % 3 === 0 ? 0xD8F6FF : 0x9A6BFF))
    }
    // 4) 포털 중심 맥동광
    for (var g2 = 4; g2 >= 1; g2--) {
      fillCircleClip(g, r, cx, cy, Math.round(r.h * 0.13) + g2 * 4, argb(Math.round(8 * pulse), 0x6FE3C8))
    }
  }

  function drawHero(g, font, L, state, item, mx, my, pushClick) {
    var r = L.hero
    if (!blitFit(g, 'portal', r.x, r.y, r.w, r.h)) {
      vgrad(g, r.x, r.y, r.w, r.h, (0xFF141A22 | 0), (0xFF07090C | 0))
      for (var k = 0; k < 10; k++) {
        fillCircle(g, r.x + r.w / 2, r.y + r.h * 0.5, 8 + k * 5, argb(6, 0x7FE3FF))
      }
    }
    // 위아래 비네트
    for (var vd = 0; vd < 8; vd++) {
      fillRect(g, r.x, r.y + vd * 2, r.w, 2, argb(46 - vd * 5, 0x000000))
    }
    var cx = r.x + Math.round(r.w * 0.5)
    var cy = r.y + Math.round(r.h * 0.37)
    var t = nowMs()
    safe('portal_fx', () => drawPortalFx(g, r, item, t))

    if (!item) {
      drawFitCentered(g, font, '왼쪽에서 장비를 선택하세요', cx, cy - 4, r.w - 24, 1.0, T.txtDim, true)
      drawFitCentered(g, font, '각인할 장비가 여기에 걸립니다', cx, cy + 7, r.w - 24, 0.86, T.txtFaint, true)
      drawHeroStrip(g, font, r, [
        { label: '슬롯 1', value: '-', color: T.txtFaint },
        { label: '슬롯 2', value: '-', color: T.txtFaint },
        { label: '남은 슬롯', value: '-', color: T.txtFaint }
      ])
      box(g, r.x, r.y, r.w, r.h, T.arcDk)
      box(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, argb(80, 0x8A6AE0))
      return
    }

    var enh = item.enh || 0
    var pulse = 0.68 + 0.32 * Math.sin(t * 0.004)
    // 포털 빛 (장비 뒤) — 시안·바이올렛 마력 글로우
    for (var i = 3; i >= 1; i--) {
      fillCircleClip(g, r, cx, cy, Math.round(r.h * 0.14) + i * 5, argb(Math.round(8 * pulse), 0x6FE3C8))
    }
    ringCircle(g, cx, cy, Math.round(r.h * 0.20), argb(Math.round(70 * pulse), 0x6FE3C8), 1)
    ringCircle(g, cx, cy, Math.round(r.h * 0.26), argb(Math.round(38 * pulse), 0xB98AF0), 1)
    var scale = clamp(r.h / 48, 1.7, 2.6)
    fillCircle(g, cx, cy + Math.round(scale * 8), Math.round(scale * 9), argb(60, 0x7A4FE0))
    drawItemScaled(g, item.itemId, cx, cy, scale)

    // 아케인 명판 (plate 텍스처 — 장비 이름 + 강화 단계)
    var stripH = Math.min(34, Math.round(r.h * 0.24))
    var plateW = Math.min(r.w - 30, 170)
    var plateH = 18
    var px = cx - Math.round(plateW / 2)
    var py = r.y + r.h - stripH - plateH - 3
    fillRect(g, px + 1, py + 2, plateW, plateH, (0x66000000 | 0))
    if (!blitTex(g, 'plate', px, py, plateW, plateH)) {
      bevelBox(g, px, py, plateW, plateH, T.arcMid, T.arcDk, T.arcHi)
    }
    var nmCol = enh > 0 ? inkEnhColor(enh) : T.gold
    var enhTag = enh > 0 ? ('+' + enh) : ''
    var tagW = enhTag ? strW(font, enhTag) + 8 : 0
    drawFitCentered(g, font, itemName(item.itemId), cx - Math.round(tagW / 2), py + 5, plateW - 14 - tagW, 1.0, nmCol, true)
    if (enhTag) drawStr(g, font, enhTag, px + plateW - 6 - strW(font, enhTag), py + 5, nmCol, true)
    if (item.lock) crystalMark(g, px + 8, py + 9, 4)

    // 슬롯 2칸 — 클릭해서 선택 (선택된 칸은 금테)
    var cells = []
    for (var s2 = 0; s2 < F.MAX_SEALS; s2++) {
      var sid = (item.seals || [])[s2] || ''
      var seal2 = S.sealById(sid)
      cells.push({
        label: '슬롯 ' + (s2 + 1) + (state.selSlot === s2 ? ' ●' : ''),
        value: seal2 ? seal2.short : '비어 있음',
        color: seal2 ? T.mint : T.txtFaint,
        action: 'slot:' + s2
      })
    }
    cells.push({ label: '남은 슬롯', value: String(Math.max(0, F.MAX_SEALS - (item.seals || []).length)), color: T.gold })
    drawHeroStrip(g, font, r, cells, state.selSlot, pushClick)
    box(g, r.x, r.y, r.w, r.h, T.arcDk)
    box(g, r.x + 1, r.y + 1, r.w - 2, r.h - 2, argb(80, 0x8A6AE0))

    // 각인 플래시 — 룬 링이 빨라지며 빛이 모이고, 서버가 확정하면 터진다
    if (state.flash) {
      var el = t - state.flash.t0
      var done = !!state.flash.done
      var span = done ? 900 : ANIM.FLASH_MS
      if (el >= 0 && el < span) {
        var fp = clamp(el / span, 0, 1)
        if (!done) {
          // 1) 빨라지는 룬 링 2겹
          var fast = t * 0.004
          for (var fa = 0; fa < 2; fa++) {
            var aa = fast * (fa === 0 ? 1 : -1.4) + fa * 2.0
            arcDots(g, r, cx, cy, Math.round(r.h * (0.20 + fa * 0.06)), aa, aa + 1.6,
              argb(200, fa === 0 ? FX.mintRGB : FX.violetRGB), 2)
          }
          // 2) 바깥에서 안으로 모이는 불씨
          for (var si = 0; si < 14; si++) {
            var ph2 = hash01(si * 9 + 2)
            var rad3 = r.h * 0.40 * (1 - fp) + 8
            var ang3 = ph2 * 6.2832 + fp * 2.2
            fillClip(g, r, Math.round(cx + Math.cos(ang3) * rad3), Math.round(cy + Math.sin(ang3) * rad3 * 0.9), 2, 2,
              argb(Math.round(220 * (0.4 + fp * 0.6)), si % 3 === 0 ? 0xD8F6FF : 0xB98AF0))
          }
          // 3) 중심 섬광 + 밝아지는 링
          for (var fi = 0; fi < 2; fi++) {
            var rp = (fp * 1.3 + fi * 0.4) % 1
            ringCircle(g, cx, cy, Math.round(10 + rp * r.h * 0.34), argb(Math.round(150 * (1 - rp)), fi === 0 ? FX.mintRGB : FX.violetRGB), 1)
          }
          fillCircleClip(g, r, cx, cy, Math.round(6 + fp * 14), argb(Math.round(90 * fp), 0xD8F6FF))
          drawFitCentered(g, font, '마력 각인 중...', cx, cy + Math.round(r.h * 0.30), r.w - 20, 1.0, T.mint, true)
        } else {
          // 완료 — 터지는 빛 + 사방으로 튀는 결정 파편
          var bp = Math.sin(clamp(fp, 0, 1) * Math.PI)
          fillCircleClip(g, r, cx, cy, Math.round(10 + bp * 26), argb(Math.round(140 * bp), 0xF0FBFF))
          for (var bi = 0; bi < 20; bi++) {
            var ang4 = (bi / 20) * 6.2832 + hash01(bi * 13 + 5) * 0.5
            var d4 = (14 + hash01(bi * 7 + 3) * 52) * clamp(fp * 1.4, 0, 1)
            var px4 = cx + Math.cos(ang4) * d4
            var py4 = cy + Math.sin(ang4) * d4 * 0.85
            var a4 = Math.round(240 * (1 - fp))
            if (a4 < 12) continue
            fillClip(g, r, Math.round(px4), Math.round(py4), fp < 0.5 ? 3 : 2, fp < 0.5 ? 3 : 2,
              argb(a4, bi % 2 === 0 ? 0xD8F6FF : 0x9A6BFF))
          }
          ringCircle(g, cx, cy, Math.round(12 + fp * 60), argb(Math.round(200 * (1 - fp)), FX.mintRGB), 2)
          drawFitCentered(g, font, '각인 완료!', cx, cy + Math.round(r.h * 0.30), r.w - 20, 1.15, (0xFFD8FFF2 | 0), true)
        }
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 오른쪽 — 각인 목록 (선택 · 보유 표시 · 비용)
  // ══════════════════════════════════════════════════════════════
  function drawInstrument(g, font, L, state, item, mx, my, pushClick) {
    var r = L.right
    drawPanel(g, r)
    var catName = item ? (item.cat === 'weapon' ? '무기' : (item.cat === 'armor' ? '방어구' : '도구')) : ''
    var y = drawPanelHead(g, font, r, '각인 목록', catName)
    if (!item) {
      drawStr(g, font, '장비를 먼저', r.x + 5, y + 4, T.txtFaint, true)
      drawStr(g, font, '선택하세요', r.x + 5, y + 15, T.txtFaint, true)
      return null
    }
    var seals = S.sealsFor(item.cat)
    var rowH = 28
    var visible = Math.max(1, Math.floor((r.y + r.h - 12 - y) / rowH))
    var maxScroll = Math.max(0, seals.length - visible)
    var sc = clampInt(state.sealScroll, 0, maxScroll)
    var owned = item.seals || []
    var tip = null
    for (var s = 0; s < visible; s++) {
      var idx = sc + s
      if (idx >= seals.length) break
      var seal = seals[idx]
      var ry = y + s * rowH
      var sel = state.selSeal === seal.id
      var hov = hit(mx, my, r.x + 3, ry, r.w - 6, rowH - 2)
      var isOwned = false
      for (var b0 = 0; b0 < owned.length; b0++) if (owned[b0] === seal.id) isOwned = true
      if (sel) {
        if (!blitTex(g, 'rowSel', r.x + 3, ry, r.w - 6, rowH - 2)) {
          vgrad(g, r.x + 3, ry, r.w - 6, rowH - 2, (0xFF342A78 | 0), (0xFF141038 | 0))
        }
        box(g, r.x + 3, ry, r.w - 6, rowH - 2, T.gold)
        fillRect(g, r.x + 3, ry, 2, rowH - 2, T.arcHi)
      } else if (hov) {
        fillRect(g, r.x + 3, ry, r.w - 6, rowH - 2, argb(22, 0xB98AF0))
      }
      drawMiniSlot(g, r.x + 5, ry + 5, 18, 18, sel)
      drawItem(g, seal.icon, r.x + 6, ry + 6)
      drawStr(g, font, fitText(font, seal.short, r.w - 58), r.x + 26, ry + 3, isOwned ? T.txtFaint : T.txt, true)
      drawStr(g, font, '결정 ' + seal.crystals + ' · 경험치 ' + seal.xp + 'Lv', r.x + 26, ry + 14, T.txtDim, true)
      if (isOwned) {
        var bw = strW(font, '보유') + 6
        vgrad(g, r.x + r.w - 5 - bw, ry + 3, bw, 11, (0xFF14301E | 0), (0xFF0C1E14 | 0))
        box(g, r.x + r.w - 5 - bw, ry + 3, bw, 11, T.mint)
        drawCenterStr(g, font, '보유', r.x + r.w - 5 - Math.round(bw / 2), ry + 5, T.mint, true)
      }
      if (pushClick) pushClick(r.x + 3, ry, r.w - 6, rowH - 2, 'seal:' + seal.id)
      if (hov) {
        tip = [{ text: seal.name, color: T.gold }]
        var dl = wrapText(font, seal.desc, 150, 3)
        for (var d = 0; d < dl.length; d++) tip.push({ text: dl[d], color: T.txtDim })
        tip.push({ text: '마력 결정 ' + seal.crystals + '개 · 경험치 ' + seal.xp + '레벨', color: T.inkGold })
        if (isOwned) tip.push({ text: '이미 이 장비에 각인됨', color: T.mint })
      }
    }
    if (maxScroll > 0) {
      var ind = (sc > 0 ? '▲ ' : '') + (sc + 1) + '/' + (maxScroll + 1) + (sc < maxScroll ? ' ▼' : '')
      drawRightStr(g, font, ind, r.x + r.w - 5, r.y + r.h - 11, T.txtFaint, true)
      drawStr(g, font, '스크롤', r.x + 5, r.y + r.h - 11, T.txtFaint, true)
    }
    return { tip: tip, maxScroll: maxScroll }
  }

  // ══════════════════════════════════════════════════════════════
  // 하단 전폭 콘솔 (비용 · 선택 각인 · 적용/해제)
  // ══════════════════════════════════════════════════════════════

  function drawConsole(g, font, L, state, item, mx, my, pushClick) {
    var c = L.console
    drawPanel(g, c)
    var x0 = c.x + 4
    var y0 = c.y + 4
    var cw = c.w - 8
    var ch = c.h - 8
    var seal = S.sealById(state.selSeal)
    var adminFree = !!state.freeMode
    var haveC = crystalTotal(state)
    var haveX = Math.floor(state.xp || 0)
    var needC = seal ? seal.crystals : 0
    var needX = seal ? seal.xp : 0

    // 1) 비용 — 마력 결정 / 경험치 (slot 텍스처 칸 위에)
    drawMiniSlot(g, x0, y0, 20, 20, false)
    drawItem(g, F.ITEM_CRYSTAL, x0 + 2, y0 + 2)
    drawStr(g, font, '마력 결정', x0 + 20, y0 + 1, T.txtDim, true)
    drawStr(g, font, adminFree ? '무료' : (haveC + ' / ' + needC), x0 + 20, y0 + 11,
      adminFree ? T.green : (haveC >= needC ? T.green : T.red), false)
    drawMiniSlot(g, x0, y0 + ch - 20, 20, 20, false)
    drawItem(g, 'minecraft:experience_bottle', x0 + 2, y0 + ch - 18)
    drawStr(g, font, '경험치', x0 + 20, y0 + ch - 19, T.txtDim, true)
    drawStr(g, font, adminFree ? '무료' : (haveX + ' / ' + needX + 'Lv'), x0 + 20, y0 + ch - 9,
      adminFree ? T.green : (haveX >= needX ? T.green : T.red), false)
    // 룬 구분자 (rune_divider_v 텍스처)
    if (!blitTex(g, 'divider', x0 + 100, y0 + 2, 8, ch - 4)) {
      fillRect(g, x0 + 104, y0 + 3, 1, ch - 6, argb(110, 0x8A6AE0))
    }

    // 2) 선택한 각인 설명 + 슬롯 상태
    var midX = x0 + 112
    var midW = cw - 112 - 92
    var slotSeal = item ? S.sealById((item.seals || [])[state.selSlot] || '') : null
    if (seal) {
      drawStr(g, font, fitText(font, '선택: ' + seal.name, midW), midX, y0 + 1, T.inkGold, true)
      var dl = wrapText(font, seal.desc, midW, 2)
      for (var d = 0; d < dl.length; d++) {
        drawStr(g, font, dl[d], midX, y0 + 12 + d * 9, T.txtDim, true)
      }
    } else {
      drawStr(g, font, '오른쪽에서 각인을 고르세요', midX, y0 + 1, T.txtFaint, true)
      drawStr(g, font, '슬롯을 눌러 넣을 자리를 정합니다', midX, y0 + 12, T.txtFaint, true)
    }
    var slotTxt = '슬롯 ' + (state.selSlot + 1) + ': ' + (slotSeal ? slotSeal.name : '비어 있음')
    if (item && item.lock) slotTxt = '잠긴 장비 — 각인 불가'
    drawStr(g, font, fitText(font, slotTxt, midW), midX, y0 + ch - 9, item && item.lock ? T.red : T.txtDim, true)

    // 3) 적용 / 해제 버튼
    var bx = c.x + c.w - 4 - 80
    var owned = false
    if (item && seal) {
      for (var i = 0; i < (item.seals || []).length; i++) if (item.seals[i] === seal.id) owned = true
    }
    var canApply = !!item && !item.lock && !!seal && !owned
    var applyLabel = owned ? '이미 각인됨' : (slotSeal ? '교체 각인' : '각인하기')
    var hovA = hit(mx, my, bx, y0, 80, 20)
    drawArcaneButton(g, font, bx, y0, 80, 20, applyLabel, 'cyan', canApply, hovA)
    if (pushClick) pushClick(bx, y0, 80, 20, canApply ? 'sealApply' : 'none')
    var canRemove = !!item && !item.lock && !!slotSeal
    var hovR = hit(mx, my, bx, y0 + ch - 20, 80, 20)
    drawArcaneButton(g, font, bx, y0 + ch - 20, 80, 20, slotSeal ? '해제하기' : '빈 슬롯', 'ghost', canRemove, hovR)
    if (pushClick) pushClick(bx, y0 + ch - 20, 80, 20, canRemove ? 'unseal' : 'none')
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

  function nbtBool(data, key) {
    if (!data) return false
    try { if (typeof data.getBoolean === 'function' && data.getBoolean(key)) return true } catch (e) {}
    try { if (typeof data.getDouble === 'function' && Number(data.getDouble(key))) return true } catch (e2) {}
    try { if (typeof data.getInt === 'function' && Number(data.getInt(key))) return true } catch (e3) {}
    try { return Boolean(data[key]) } catch (e4) {}
    return false
  }

  function newEngraveState(d) {
    return {
      mode: 'enchant',
      items: S.decodeItems(nbtStr(d, 'itemsText')),
      crystals: nbtNum(d, 'crystals', 0),
      crystalSub: nbtNum(d, 'crystalSub', 0),
      xp: nbtNum(d, 'xp', 0),
      hasBlock: nbtBool(d, 'hasBlock'),
      // 무료는 /각인 관리로 연 관리자 각인창만 (서버 세션 기준 표시값)
      freeMode: nbtBool(d, 'freeAdmin'),
      selKey: '',
      selSeal: '',
      selSlot: 0,
      slotTouched: false,
      msg: nbtStr(d, 'msg'),
      listScroll: 0,
      sealScroll: 0,
      flash: null
    }
  }

  // 슬롯을 직접 고르지 않았으면 빈 슬롯을 자동으로 선택한다
  function fixSlot(st) {
    if (!st || st.slotTouched) return
    var sel = findItem(st, st.selKey)
    if (!sel) return
    for (var i = 0; i < F.MAX_SEALS; i++) {
      if (!((sel.seals || [])[i])) { st.selSlot = i; return }
    }
    st.selSlot = 0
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




  function applyPatchNow(st, patch) {
    if (!st || !patch) return
    // 각인/해제가 실제로 반영되면 완료 연출 (플래시가 떠 있던 경우)
    if (st.flash && String(patch.msg || '').indexOf('각인 완료') >= 0) {
      st.flash = { t0: nowMs(), seal: st.flash.seal, slot: st.flash.slot, done: true }
      playSfxSet('done')
    }
    st.items = patch.items
    st.crystals = patch.crystals
    st.crystalSub = patch.crystalSub
    st.xp = patch.xp
    st.hasBlock = patch.hasBlock
    st.freeMode = !!patch.freeMode
    st.msg = patch.msg
    st.slotTouched = false
    ensureSelection(st)
    // 선택한 각인이 지금 장비 종류에 없으면 해제
    var sel = findItem(st, st.selKey)
    if (sel && st.selSeal) {
      var list = S.sealsFor(sel.cat)
      var okCat = false
      for (var i = 0; i < list.length; i++) if (list[i].id === st.selSeal) okCat = true
      if (!okCat) st.selSeal = ''
    }
  }

  function crystalTotal(st) {
    return Number(st.crystals || 0) + Math.floor(Number(st.crystalSub || 0) / F.SUB_CRYSTAL_N)
  }

  // 각인 한 번에 모자란 것들 (없으면 빈 배열)
  function sealLack(st, seal) {
    var lack = []
    if (!st || !seal) return lack
    if (crystalTotal(st) < seal.crystals) lack.push('마력 결정 ' + (seal.crystals - crystalTotal(st)) + '개 부족')
    if (Math.floor(Number(st.xp || 0)) < seal.xp) lack.push('경험치 ' + (seal.xp - Math.floor(Number(st.xp || 0))) + '레벨 부족')
    return lack
  }

  // ── 재료 계산 헬퍼 (서버와 같은 규칙) ──────────────────────────


  // 강화 한 번에 모자란 것들 (없으면 빈 배열)


  // 다 쓴 촉매·필요 없는 촉매 스위치는 자동으로 끈다 (관리자 무료 모드는 수량 없이도 켜 둘 수 있다)

  // ══════════════════════════════════════════════════════════════
  // 화면 하나 — 마력 각인 전용 창
  // ══════════════════════════════════════════════════════════════
  var activeEngrave = null

  function openEngraveScreen(state, data) {
    var scr = null
    var closeSent = false
    // 창을 닫을 때 engrave:close 를 딱 한 번만 보낸다 (서버가 관리자 무료 세션 해제).
    // 같은 각인 창을 새 화면으로 교체할 때는 openEngrave 가 억제 플래그를 세운다.
    function sendCloseOnce() {
      if (closeSent) return
      try { if (scr && scr.__engraveSuppressClose) return } catch (eSup) {}
      closeSent = true
      try { mc.player.sendData('engrave:close', {}) } catch (eClose) {}
    }

    function doAction(st, action) {
      if (!action || action === 'none') return
      if (action !== 'sealApply' && action !== 'unseal') playSfxSet('click')
      if (action === 'refresh') {
        try { mc.player.sendData('engrave:refresh', { mode: 'enchant' }) } catch (eR) {}
        return
      }
      if (action.indexOf('sel:') === 0) {
        st.selKey = action.substring(4)
        st.slotTouched = false
        st.msg = ''
        var picked = findItem(st, st.selKey)
        if (picked && st.selSeal) {
          var list = S.sealsFor(picked.cat)
          var okCat = false
          for (var i = 0; i < list.length; i++) if (list[i].id === st.selSeal) okCat = true
          if (!okCat) st.selSeal = ''
        }
        return
      }
      if (action.indexOf('seal:') === 0) {
        st.selSeal = action.substring(5)
        return
      }
      if (action.indexOf('slot:') === 0) {
        st.selSlot = clampInt(Number(action.substring(5)), 0, F.MAX_SEALS - 1)
        st.slotTouched = true
        return
      }
      var sel = findItem(st, st.selKey)
      if (action === 'unseal') {
        if (!sel) return
        playSfxSet('unseal')
        if (sel.lock) { st.msg = '잠긴 장비입니다. 강화창 잠금 탭에서 먼저 풀어 주세요.'; return }
        if (!((sel.seals || [])[st.selSlot])) { st.msg = '비어 있는 슬롯입니다.'; return }
        try { mc.player.sendData('engrave:unseal', { key: sel.key, item: sel.itemId, slot: st.selSlot }) } catch (e4) {}
        return
      }
      if (action === 'sealApply') {
        if (!sel || !st.selSeal) return
        if (sel.lock) { st.msg = '잠긴 장비입니다. 강화창 잠금 탭에서 먼저 풀어 주세요.'; return }
        var sealNow = S.sealById(st.selSeal)
        for (var j = 0; j < (sel.seals || []).length; j++) {
          if (sel.seals[j] === st.selSeal) { st.msg = '이미 같은 각인이 붙어 있습니다.'; return }
        }
        if (!st.freeMode) {
          var lackS = sealLack(st, sealNow)
          if (lackS.length > 0) {
            st.msg = '재료가 부족합니다 — ' + lackS.join(' · ')
            return
          }
        }
        st.flash = { t0: nowMs(), seal: st.selSeal, slot: st.selSlot }
        playSfxSet('seal')
        var okSeal = true
        try { mc.player.sendData('engrave:seal', { key: sel.key, item: sel.itemId, seal: st.selSeal, slot: st.selSlot }) } catch (e5) { okSeal = false }
        if (!okSeal) {
          st.flash = null
          st.msg = '서버로 요청을 보내지 못했습니다. 잠시 후 다시 시도해 주세요.'
        }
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
        if (st.flash && (now - st.flash.t0) >= ANIM.FLASH_MS) st.flash = null

        var L = layoutOf(this.width, this.height)
        drawBackdrop(g, this.width, this.height, L)
        drawWindowBase(g, L)
        drawTitlePlate(g, font, L, '마력 각인')

        // 자원 칩 + 닫기
        var chipY = L.title.y + 4
        var closeX = L.x + L.w - 28
        var right = closeX - 5
        var xpTxt = 'Lv ' + Math.floor(st.xp || 0)
        var w1 = strW(font, xpTxt) + 21
        var cryTxt = String(crystalTotal(st))
        var w2 = strW(font, cryTxt) + 21
        drawChip(g, font, right - w1, chipY, 'minecraft:experience_bottle', xpTxt, T.txt, false)
        drawChip(g, font, right - w1 - 3 - w2, chipY, F.ITEM_CRYSTAL, cryTxt, T.txt, false)
        drawAdminBadge(g, font, L, st, now)
        var closeHov = hit(mx, my, closeX, chipY, 16, 16)
        drawClose(g, font, closeX, chipY, closeHov)
        clicks.push({ x: closeX, y: chipY, w: 16, h: 16, action: 'close' })

        // 안내 띠 + 새로고침 (inset 텍스처 띠)
        drawInset(g, L.x + 5, L.infoY, L.w - 10, L.infoH)
        fillRect(g, L.x + 5, L.infoY, L.w - 10, 1, argb(50, 0xB98AF0))
        drawStr(g, font, fitText(font, '장비와 각인을 고른 뒤 슬롯을 눌러 선택하세요', L.w - 150), L.x + 8, L.infoY + 5, T.txtDim, true)
        var refX = L.x + L.w - 22 - 54
        var refHov = hit(mx, my, refX, L.infoY, 54, L.infoH)
        drawRefreshBtn(g, font, refX, L.infoY, refHov)
        clicks.push({ x: refX, y: L.infoY, w: 54, h: L.infoH, action: 'refresh' })
        ornRule(g, L.x + 8, L.infoY + L.infoH + 1, L.w - 16, T.arcMid)

        ensureSelection(st)
        fixSlot(st)
        var sel = findItem(st, st.selKey)

        var res = drawDex(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })
        st.listScroll = clampInt(st.listScroll, 0, res.maxScroll)
        if (res.tip) hoverTip = res.tip

        drawHero(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })

        var res2 = drawInstrument(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })
        if (res2) {
          st.sealScroll = clampInt(st.sealScroll, 0, res2.maxScroll)
          if (res2.tip) hoverTip = res2.tip
        }

        drawConsole(g, font, L, st, sel, mx, my, function (x, y, w, h, action) {
          clicks.push({ x: x, y: y, w: w, h: h, action: action })
        })

        drawStatus(g, font, L, st.msg)
        if (hoverTip) drawTooltip(g, font, mx, my, this.width, this.height, hoverTip)

        this.__clicks = clicks
      },

      mouseClicked(mx, my, button) {
        if (button === 0 && this.__clicks) {
          for (var i = this.__clicks.length - 1; i >= 0; i--) {
            var a = this.__clicks[i]
            if (hit(mx, my, a.x, a.y, a.w, a.h)) {
              var act = a.action
              if (act === 'close') { playSfxSet('click'); mc.setScreen(null); return true }
              if (act) doAction(state, act)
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
        if (hit(mx, my, L.right.x, L.right.y, L.right.w, L.right.h)) {
          state.sealScroll = Math.max(0, state.sealScroll + (sy < 0 ? 1 : -1))
          return true
        }
        return false
      },

      keyPressed(keyCode, scanCode, modifiers) {
        if (keyCode === 256) {
          mc.setScreen(null)
          return true
        }
        if (keyCode === 82) { doAction(state, 'refresh'); return true }
        return this.super$keyPressed(keyCode, scanCode, modifiers)
      },

      removed() {
        // 다른 화면(강화창 등)으로 교체되거나 강제로 닫혀도 서버에 알린다
        sendCloseOnce()
      },

      isPauseScreen() { return false }
    }, Text.of('마력 각인'))

    try { scr.__engraveState = state } catch (eS) {}
    return scr
  }

  function openEngrave(state, data) {
    var scr = openEngraveScreen(state, data)
    playSfxSet('open')
    // 각인 창끼리 교체하는 경우엔 engrave:close 를 보내지 않는다
    try { if (activeEngrave && mc.screen === activeEngrave) activeEngrave.__engraveSuppressClose = true } catch (eSup2) {}
    mc.setScreen(scr)
    activeEngrave = scr
  }

  // ══════════════════════════════════════════════════════════════
  // 패킷 — 각인 창은 engrave:open 만 받는다 (필드는 기존 enchant 모드와 동일)
  // ══════════════════════════════════════════════════════════════
  NetworkEvents.dataReceived('engrave:open', event => safe('engrave_open', () => {
    var d = event.data
    var patch = newEngraveState(d)
    if (activeEngrave && mc.screen === activeEngrave) {
      var st = null
      try { st = activeEngrave.__engraveState } catch (e0) { st = null }
      if (st) { applyPatchNow(st, patch); return }
    }
    openEngrave(patch, d)
  }))

  // 점검 시작 시 서버가 보내는 강제 종료 — 열려 있는 각인 화면만 닫는다
  // (removed() 가 engrave:close 를 보내 관리자 무료 세션도 해제된다)
  NetworkEvents.dataReceived('engrave:force_close', event => safe('engrave_force_close', () => {
    if (!activeEngrave || mc.screen !== activeEngrave) return
    activeEngrave = null
    mc.setScreen(null)
  }))



  console.info('[Engrave] 클라이언트 v1 준비 완료 (아케인 크리스탈 텍스처 · 마력 각인 전용 창 · 슬롯 2칸)')
})()
