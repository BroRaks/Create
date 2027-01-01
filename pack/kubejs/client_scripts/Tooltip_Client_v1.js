// kubejs/client_scripts/Tooltip_Client_v1.js
// 🃏 등급별 RPG 아이템 툴팁 카드 — 장비에 마우스를 올리면 등급 색 카드가 뜬다
//
// 필요 파일
//   kubejs/startup_scripts/Forge_Shared_v5.js       (등급 표 · 각인 칸 · 색)
//   kubejs/client_scripts/Forge_Client_v14.js        (강화 창 — 툴팁 텍스트는 이 파일로 옮겼다)
//   kubejs/assets/kubejs/textures/gui/tooltip_v1/    (카드 텍스처 — tools/tooltip/make_tooltip_textures.py 가 만든다)
//   kubejs/client_scripts/Tooltip_Client_v1.js       ← 이 파일
//
// ── 무엇을 하는가 ────────────────────────────────────────────────
//  1) 감정 등급이 있는 장비(무기·도구·갑옷·방패·활·겉날개 …)에 마우스를 올리면
//     바닐라 툴팁 대신 등급 색 RPG 카드가 뜬다. 미감정 장비는 '미확인' 카드.
//     블록·음식·재료처럼 감정 대상이 아닌 아이템은 바닐라 툴팁 그대로다.
//  2) 카드 구성
//       상단 — 등급색 그라데이션 · 전통 문양 테두리 · 중앙 원형 액자에 아이템 아이콘
//              이름(강화 단계 포함) 위, 왼쪽 등급명 / 오른쪽 장비 종류, 아래 한 줄 요약
//       구분 장식선
//       하단 — 어두운 패널: 내구도 · 강화 · 등급 · 마력 각인 · 개수 · 잠금
//              각인 배지(마법부여 이름 + 단계), 그 밖의 모드/바닐라 정보 줄
//  3) 화면 오른쪽/아래로 넘어가면 카드가 왼쪽/위로 뒤집히고, 그래도 넘치면 화면 안으로 밀어 넣는다.
//  4) 카드는 화면의 맨 마지막에 그린다 — 생활 인벤토리 '장신구' 패널·JEI 목록/검색창처럼
//     RenderTooltipEvent$Pre 뒤에(화면 render() 다음, ScreenEvent$Render$Post 에서) 그리는 UI
//     위에도 카드가 올라오게 하려면 그 시점에 그려야 한다. Z 레이어는 CARD_Z(800).
//     (2026-12-15 제보 "UI가 뒤에있어" → 5. 이벤트 절의 설명 참고)
//
// ── 1.21.1 NeoForge API (neoforge-21.1.268 jar 바이트코드로 확인) ──────────
//   net.neoforged.neoforge.client.event.RenderTooltipEvent
//     getItemStack() · getGraphics() → GuiGraphics · getX() · getY() · getFont()
//     getComponents() → List<ClientTooltipComponent>   (수정 불가 목록)
//   RenderTooltipEvent$Pre  (extends RenderTooltipEvent, implements ICancellableEvent)
//     getScreenWidth() · getScreenHeight() · getTooltipPositioner() · setX(int) · setY(int) · setFont(Font)
//     setCanceled(true) 로 바닐라 툴팁 그리기를 취소하고 이 카드만 그린다.
//   net.neoforged.neoforge.event.entity.player.ItemTooltipEvent  (취소 불가 · 읽기 전용)
//     getItemStack() · getToolTip() → List<Component>
//       → 이 카드가 이미 보여 주는 줄(등급·강화·각인·마법부여)을 걸러 내고 나머지만 카드에 옮긴다.
//
// ── Rhino 규칙 (← Forge_Client_v14 에서 얻은 것) ────────────────────
//   · blit 은 11인자 시그니처만. drawString 은 6인자 명시 시그니처 + 폴백.
//   · g.fill 은 끝점 두 개 → 폭/높이는 fillRect 헬퍼로만.
//   · 변수는 함수 맨 위에서 var 로 선언(블록 안 선언 금지) · let/const 금지 · 템플릿 리터럴 금지.
(() => {
  var S = global.ForgeShared
  if (!S) {
    console.error('[Tooltip] kubejs/startup_scripts/Forge_Shared_v5.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var F = S.F

  var McMinecraft = Java.loadClass('net.minecraft.client.Minecraft')
  var mc = McMinecraft.getInstance()
  var McRL = null
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eRL) { McRL = null }
  var McDataComponents = null
  var McItemEnch = null
  try { McDataComponents = Java.loadClass('net.minecraft.core.component.DataComponents') } catch (eDC) { McDataComponents = null }
  try { McItemEnch = Java.loadClass('net.minecraft.world.item.enchantment.ItemEnchantments') } catch (eIE) { McItemEnch = null }

  // ══════════════════════════════════════════════════════════════
  // 0. 카드 설정값
  // ══════════════════════════════════════════════════════════════
  var CARD_W = 196        // 카드 폭 (GUI px)
  var HEAD_W = 186        // 상단 아트 폭 (텍스처 원본과 1:1)
  var HEAD_H = 104        // 상단 아트 높이
  var HEAD_Y = 2
  var RING = 72           // 원형 액자 크기 (텍스처 72x72 · 장식 여백 포함)
  var RING_X = Math.round((CARD_W - RING) / 2)
  var RING_Y = 21
  var DIVIDER_Y = 104     // 구분 장식선 y
  var BODY_Y = 116        // 정보 패널 시작 y
  var PADX = 12           // 내용 좌우 여백
  var ROW_H = 13          // 정보 한 줄 높이
  var BADGE_H = 14        // 각인 배지 한 줄 높이
  var EXTRA_H = 11        // 그 밖의 정보 줄 높이
  var BOTTOM_PAD = 10      // 카드 아래 여백 (아래 힌트 줄이 테두리에 붙지 않게)
  var MAX_W = 236         // 카드 최대 폭까지 늘리지 않는다 (텍스트가 길면 줄여 쓴다)
  var FRAME_CORNER = 26   // 9-슬라이스 모서리
  var CARD_CORNER = 24
  var CMP_GAP = 4         // ⚖ [장착 중 비교] 블록 위 여백 (EquipCompare_Client_v1.js)
  var CMP_HEAD_H = 12     // 비교 헤더 줄 높이
  var CMP_ROW_H = 12      // 비교 스탯 한 줄 높이

  var GRADE_IDS = ['unidentified', 'normal', 'uncommon', 'rare', 'epic', 'unique', 'legendary', 'mythic']
  // 2027-01-01 개선 14번 — 갑옷 4부위 종류명을 모험 상점 RS-A 표기(투구·갑옷·바지·신발)와 통일.
  //   (기존: 흉갑·각반·부츠 → EquipCompare_Client_v1.js SLOT_LABEL 과도 일치)
  var KIND_NAME = {
    sword: '검', axe: '도끼', pickaxe: '곡괭이', shovel: '삽', hoe: '괭이',
    trident: '삼지창', mace: '철퇴', bow: '활', crossbow: '석궁',
    shield: '방패', elytra: '겉날개', helmet: '투구', chestplate: '갑옷',
    leggings: '바지', boots: '신발', shears: '가위', fishing_rod: '낚싯대', other: '장비'
  }
  var CHIP_KIND = { weapon: 'atk', armor: 'def', tool: 'mine' }

  var COL = {
    label: 0xFFD6D6D6 | 0,
    value: 0xFFF4F4F4 | 0,
    dim: 0xFF9C9C9C | 0,
    faint: 0xFF7E7E7E | 0,
    ok: 0xFF7FE08C | 0,
    warn: 0xFFF0C24A | 0,
    bad: 0xFFF0705A | 0,
    chip: 0xFFF2E6FF | 0,
    ench: 0xFFC0E4FF | 0
  }

  // ══════════════════════════════════════════════════════════════
  // 1. 텍스처 — assets/kubejs/textures/gui/tooltip_v1/
  // ══════════════════════════════════════════════════════════════
  var TEX_BASE = 'kubejs:textures/gui/tooltip_v1/'
  var TEX_SIZE = {
    card: [120, 120], head: [186, 104], frame: [78, 78], ring: [72, 72],
    stamp: [8, 8], divider: [128, 8], glow: [128, 128], body: [96, 96],
    shadow: [96, 96], star: [8, 8], chip: [32, 12]
  }
  var TEX_SHARED = { body: TEX_BASE + 'body.png', shadow: TEX_BASE + 'shadow.png', star: TEX_BASE + 'star.png' }
  var texState = {}

  function texPath(kind, g) {
    if (TEX_SHARED[kind]) return TEX_SHARED[kind]
    return TEX_BASE + kind + '_' + g + '.png'
  }

  var texRLCache = {}
  function texRL(path) {
    // 매 프레임 blit 마다 ResourceLocation 을 다시 파싱하지 않게 캐시한다
    if (path && texRLCache[path] !== undefined) return texRLCache[path]
    var rl = null
    try {
      if (!path || !McRL) rl = null
      else if (typeof McRL.parse === 'function') rl = McRL.parse(path)
      else rl = new McRL(path)
    } catch (e) { rl = null }
    if (path) texRLCache[path] = rl
    return rl
  }

  function texReady(path) {
    if (texState[path] !== undefined) return texState[path]
    var ok = false
    var rl = texRL(path)
    if (rl && mc && typeof mc.getResourceManager === 'function') {
      try {
        var res = mc.getResourceManager().getResource(rl)
        if (res) ok = (typeof res.isPresent === 'function') ? !!res.isPresent() : !!res
      } catch (e2) { ok = false }
    }
    texState[path] = ok
    return ok
  }

  function blitUV(g, path, sz, dx, dy, dw, dh, u, v, uw, vh) {
    if (!(dw > 0) || !(dh > 0)) return false
    if (!texReady(path)) return false
    var rl = texRL(path)
    if (!rl) return false
    try {
      g.blit(rl, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh),
        Math.round(u), Math.round(v), Math.round(uw), Math.round(vh), sz[0], sz[1])
      return true
    } catch (e) { return false }
  }

  function blitTex(g, kind, grade, x, y, w, h) {
    var sz = TEX_SIZE[kind] || [16, 16]
    return blitUV(g, texPath(kind, grade), sz, x, y, w, h, 0, 0, sz[0], sz[1])
  }

  // 9-슬라이스 — 모서리는 원본 그대로, 변만 늘린다 (테두리 문양이 안 찌그러진다)
  function blitNine(g, kind, grade, x, y, w, h, bs, bd) {
    var sz = TEX_SIZE[kind] || [16, 16]
    var path = texPath(kind, grade)
    var tw = sz[0]
    var th = sz[1]
    var b = Math.max(2, Math.round(bd || 8))
    var s = Math.max(2, Math.round(bs || 8))
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var w0 = Math.round(w)
    var h0 = Math.round(h)
    if (w0 < b * 2 + 2 || h0 < b * 2 + 2 || s * 2 > tw || s * 2 > th) {
      return blitTex(g, kind, grade, x0, y0, w0, h0)
    }
    var xs = [x0, x0 + b, x0 + w0 - b]
    var ws = [b, w0 - b * 2, b]
    var us = [0, s, tw - s]
    var uws = [s, tw - s * 2, s]
    var ys = [y0, y0 + b, y0 + h0 - b]
    var hs = [b, h0 - b * 2, b]
    var vs = [0, s, th - s]
    var vhs = [s, th - s * 2, s]
    var row = 0
    var col = 0
    var any = false
    for (row = 0; row < 3; row++) {
      for (col = 0; col < 3; col++) {
        if (ws[col] <= 0 || hs[row] <= 0) continue
        if (!(uws[col] > 0) || !(vhs[row] > 0)) continue
        if (blitUV(g, path, sz, xs[col], ys[row], ws[col], hs[row], us[col], vs[row], uws[col], vhs[row])) any = true
      }
    }
    return any
  }

  // 3-슬라이스 (좌우 캡만 고정) — 배지 바탕
  function blitThree(g, kind, grade, x, y, w, h, cap) {
    var sz = TEX_SIZE[kind] || [16, 16]
    var path = texPath(kind, grade)
    var tw = sz[0]
    var c = Math.max(1, Math.round(cap || 6))
    var w0 = Math.round(w)
    var x0 = Math.round(x)
    var y0 = Math.round(y)
    var h0 = Math.round(h)
    if (w0 <= c * 2 + 1) return blitTex(g, kind, grade, x0, y0, w0, h0)
    var ok = false
    if (blitUV(g, path, sz, x0, y0, c, h0, 0, 0, c, sz[1])) ok = true
    if (blitUV(g, path, sz, x0 + c, y0, w0 - c * 2, h0, c, 0, tw - c * 2, sz[1])) ok = true
    if (blitUV(g, path, sz, x0 + w0 - c, y0, c, h0, tw - c, 0, c, sz[1])) ok = true
    return ok
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 글자 도우미 (v8 오버로드 크래시 재발 방지)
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
    try { g.drawString(font, s, x0, y0, (color | 0), sh) } catch (e1) {}
  }

  function strW(font, text) {
    var w = 0
    try { w = font.width(String(text === undefined || text === null ? '' : text)) } catch (e) { w = 0 }
    return w
  }

  function fitText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (strW(font, s) <= maxW) return s
    // 한 글자씩 줄이면 긴 줄에서 매 프레임 폭 계산이 폭주한다 — 이진 탐색으로 자른다
    var lo = 1
    var hi = s.length
    while (lo < hi) {
      var mid = Math.ceil((lo + hi) / 2)
      if (strW(font, s.substring(0, mid) + '…') <= maxW) lo = mid
      else hi = mid - 1
    }
    return s.substring(0, lo) + '…'
  }

  // 긴 글자를 카드 폭에 맞춰 여러 줄로 나눈다 — '…'로 잘려 내용이 사라지지 않게
  function wrapText(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    var out = []
    var rest = ''
    var lo = 0
    var hi = 0
    var mid = 0
    var line = ''
    var sp = -1
    var guard = 0
    if (!s) return out
    if (!(maxW > 0)) { out.push(s); return out }
    rest = s
    while (rest.length > 0 && guard < 200) {
      guard++
      if (strW(font, rest) <= maxW) { out.push(rest); break }
      lo = 1
      hi = rest.length
      while (lo < hi) {
        mid = Math.ceil((lo + hi) / 2)
        if (strW(font, rest.substring(0, mid)) <= maxW) lo = mid
        else hi = mid - 1
      }
      line = rest.substring(0, lo)
      sp = line.lastIndexOf(' ')
      if (sp >= 1 && sp < line.length - 1) line = line.substring(0, sp)
      line = line.replace(/\s+$/, '')
      if (!line) line = rest.substring(0, 1)
      out.push(line)
      rest = rest.substring(line.length).replace(/^\s+/, '')
    }
    return out
  }

  // 정보 한 줄 배치 — 값이 라벨과 겹치면 살짝 줄이고, 그래도 길면 여러 줄로 나눈다
  function rowLayoutOf(font, row, maxW) {
    var baseScale = 0.92
    var label = String(row && row.label !== undefined && row.label !== null ? row.label : '')
    var value = String(row && row.value !== undefined && row.value !== null ? row.value : '')
    var labelW = strW(font, label) * baseScale
    var gap = 6
    var avail = maxW - labelW - gap
    var vScale = baseScale
    var lines = []
    if (avail < 24) avail = Math.max(24, maxW - labelW - 2)
    if (strW(font, value) * baseScale <= avail) {
      lines.push(value)
    } else if (strW(font, value) * 0.78 <= avail) {
      vScale = 0.78
      lines.push(value)
    } else {
      vScale = 0.82
      lines = wrapText(font, value, avail / vScale)
      if (!lines.length) lines.push(value)
    }
    return { label: label, valueLines: lines, labelScale: baseScale, valueScale: vScale }
  }

  function drawTextScaled(g, font, text, x, y, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var sc = Number(scale) || 1
    try {
      g.pose().pushPose()
      g.pose().translate(x, y, 0)
      g.pose().scale(sc, sc, 1)
      drawStr(g, font, s, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) {
      try { g.pose().popPose() } catch (e2) {}
      drawStr(g, font, s, x, y, color, shadow)
    }
  }

  // 가운데 정렬 + 폭에 맞춰 크기 제한
  function drawCenterScaled(g, font, text, cx, y, maxW, scale, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    var w = strW(font, s)
    var sc = Number(scale) || 1
    if (w > 0 && w * sc > maxW) sc = Math.max(0.72, maxW / w)
    drawTextScaled(g, font, s, cx - (w * sc) / 2, y, sc, color, shadow)
    return w * sc
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 아이템 읽기 — 등급 · 강화 · 각인 · 내구도 · 종류
  // ══════════════════════════════════════════════════════════════
  function compsOfStack(st) {
    var s = ''
    if (!st) return s
    try {
      var v = st.componentString
      if (typeof v === 'function') { try { v = v() } catch (e1) { v = null } }
      if (v !== undefined && v !== null) s = String(v)
    } catch (e) {}
    if (!s || s === '[]') {
      try {
        var t = String(st.toItemString())
        var idx = t.indexOf('[')
        if (idx > 0) s = t.substring(idx)
      } catch (e3) {}
    }
    return s
  }

  // 컴포넌트 문자열에서 minecraft:custom_data={...} 구간만 잘라낸다.
  // 로어/이름에 fsys_grade:"mythic" 같은 글자를 적어 등급을 위조하지 못하게,
  // 등급·강화·각인은 custom_data 안의 값만 인정한다.
  function customDataText(text) {
    var s = String(text || '')
    var i = s.indexOf('minecraft:custom_data=')
    if (i < 0) i = s.indexOf('custom_data=')
    if (i < 0) return ''
    var j = s.indexOf('{', i)
    if (j < 0) return ''
    var depth = 0
    var inStr = false
    var k = j
    while (k < s.length) {
      var ch = s.charAt(k)
      if (inStr) {
        if (ch === '\\') { k += 2; continue }
        if (ch === '"') inStr = false
      } else if (ch === '"') inStr = true
      else if (ch === '{') depth++
      else if (ch === '}') {
        depth--
        if (depth === 0) return s.substring(j, k + 1)
      }
      k++
    }
    return s.substring(j)
  }

  function numInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    var j = 0
    var out = ''
    var ch = ''
    if (i < 0) return null
    j = i + key.length + 1
    while (j < s.length) {
      ch = s.charAt(j)
      if ((ch >= '0' && ch <= '9') || ch === '-' || ch === '+') { out += ch; j++ } else break
    }
    if (!out) return null
    var n = parseInt(out, 10)
    return isNaN(n) ? null : n
  }

  function strInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    var j = 0
    var out = ''
    var ch = ''
    if (i < 0) return ''
    j = i + key.length + 1
    while (j < s.length && s.charAt(j) === ' ') j++
    if (s.charAt(j) !== '"') return ''
    j++
    while (j < s.length) {
      ch = s.charAt(j)
      if (ch === '\\') { out += s.charAt(j + 1); j += 2; continue }
      if (ch === '"') break
      out += ch
      j++
    }
    return out
  }

  function stripColors(s) {
    var out = ''
    var i = 0
    var t = String(s === undefined || s === null ? '' : s)
    while (i < t.length) {
      if (t.charAt(i) === '§') { i += 2; continue }
      out += t.charAt(i)
      i++
    }
    return out
  }

  function textOf(c) {
    var s = ''
    if (c === undefined || c === null) return s
    try { if (typeof c.getString === 'function') return String(c.getString()) } catch (e) {}
    try { if (c.s !== undefined) return String(c.s) } catch (e2) {}
    try { if (c.text !== undefined) return String(c.text) } catch (e3) {}
    try { return String(c) } catch (e4) {}
    return s
  }

  // List(자바) / 배열(목) 둘 다에서 길이·원소를 꺼낸다
  function listLen(list) {
    var n = 0
    if (!list) return 0
    try {
      if (typeof list.size === 'function') n = Number(list.size())
      else if (list.length !== undefined) n = Number(list.length)
    } catch (e) { n = 0 }
    return isNaN(n) ? 0 : n
  }

  function listAt(list, i) {
    var v = null
    if (!list) return v
    try {
      if (typeof list.get === 'function') return list.get(i)
    } catch (e) {}
    try { return list[i] } catch (e2) {}
    return v
  }

  // 실제 마법부여 컴포넌트 읽기 — { 'minecraft:sharpness': 3, ... }
  function readEnchants(st) {
    var out = {}
    var got = null
    if (!st || !McDataComponents || !McItemEnch) return out
    try {
      got = st.getOrDefault(McDataComponents.ENCHANTMENTS, McItemEnch.EMPTY)
    } catch (e) { got = null }
    if (!got) return out
    try {
      var keys = got.keySet()
      var it = keys.iterator()
      var holder = null
      var id = ''
      while (it.hasNext()) {
        holder = it.next()
        id = ''
        try { id = String(holder.getRegisteredName()) } catch (e2) { id = '' }
        if (!id) continue
        out[id] = Number(got.getLevel(holder))
      }
    } catch (e3) {}
    return out
  }

  function duraOf(st) {
    var d = { cur: 0, max: 0 }
    if (!st) return d
    try {
      if (typeof st.getMaxDamage === 'function') d.max = Number(st.getMaxDamage())
    } catch (e) { d.max = 0 }
    try {
      if (d.max > 0 && typeof st.getDamageValue === 'function') d.cur = d.max - Number(st.getDamageValue())
    } catch (e2) { d.cur = d.max }
    if (!(d.max > 0)) { d.max = 0; d.cur = 0 }
    return d
  }

  // 카드 정보 한 벌 — 아이템 하나로 계산하고 stackKey 로 캐시한다
  var INFO_CACHE = {}
  var INFO_KEYS = []

  function stackKey(st) {
    var id = ''
    try { id = String(st.id) } catch (e) {}
    var cnt = 1
    try { cnt = Number(st.count) } catch (e2) {}
    return id + '|' + cnt + '|' + compsOfStack(st)
  }

  function infoOf(st) {
    var key = stackKey(st)
    if (INFO_CACHE[key]) return INFO_CACHE[key]
    var v = {
      key: key, id: '', name: '', grade: 'unidentified', gradeName: '미확인', enh: 0, lock: false,
      slots: [], cat: '', kindName: '', dur: 0, durMax: 0, count: 1, ench: {}, card: true,
      total: 0, used: 0, stack: st
    }
    try { v.id = String(st.id) } catch (e0) { v.id = '' }
    try { v.count = Number(st.count) } catch (e1) { v.count = 1 }
    try { v.name = String(st.getHoverName().getString()) } catch (e2) { v.name = v.id }
    try { v.cat = S.categoryOf(v.id) } catch (e3) { v.cat = '' }
    v.card = !!v.cat
    var txt = customDataText(compsOfStack(st))
    var g = S.gradeIdOf(strInText(txt, F.KEY_GRADE))
    v.grade = g
    v.gradeName = S.gradeName(g)
    var n = numInText(txt, F.KEY_ENH)
    v.enh = n === null ? 0 : S.clampInt(n, 0, F.MAX_ENH)
    var l = numInText(txt, F.KEY_LOCK)
    v.lock = l !== null && l > 0
    var sealKeys = [F.KEY_SEAL1, F.KEY_SEAL2, F.KEY_SEAL3, F.KEY_SEAL4, F.KEY_SEAL5, F.KEY_SEAL6]
    var i = 0
    for (i = 0; i < sealKeys.length; i++) v.slots.push(S.parseSlotText(strInText(txt, sealKeys[i])))
    v.slots = S.clampSlots(v.slots, v.grade)
    v.total = S.gradeSlots(v.grade)
    for (i = 0; i < v.slots.length; i++) if (v.slots[i]) v.used++
    v.kindName = KIND_NAME[S.itemKindOf(v.id)] || ''
    if (!v.kindName) v.kindName = v.cat === 'armor' ? '갑옷' : (v.cat === 'weapon' ? '무기' : '장비')
    var dur = duraOf(st)
    v.dur = dur.cur
    v.durMax = dur.max
    v.ench = readEnchants(st)
    if (INFO_KEYS.length > 240) {
      delete INFO_CACHE[INFO_KEYS.shift()]
    }
    INFO_CACHE[key] = v
    INFO_KEYS.push(key)
    return v
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 색 — 등급색과 상태색
  // ══════════════════════════════════════════════════════════════
  function gradeColor(id) {
    var c = S.gradeColor(id)
    return (Number(c) | 0) || (0xFFD6D6D6 | 0)
  }

  function gradeHi(id) {
    var c = S.gradeColorHi(id)
    return (Number(c) | 0) || (0xFFFFFFFF | 0)
  }

  function durColor(cur, max) {
    var r = max > 0 ? cur / max : 1
    if (r <= 0.12) return COL.bad
    if (r <= 0.32) return COL.warn
    return COL.value
  }

  function chipKindOf(info, encId) {
    var cat = CHIP_KIND[info.cat] || 'util'
    var id = S.normEnchId(encId)
    // 수선(minecraft:mending)은 서버에서 쓰지 않아 분류 목록에도 없습니다 (Forge_Shared_v5 BLOCKED_ENCHANTS)
    if (id === 'minecraft:unbreaking' ||
      id === 'minecraft:infinity' || id === 'minecraft:aqua_affinity') return 'util'
    if (id === 'minecraft:efficiency' || id === 'minecraft:fortune' ||
      id === 'minecraft:silk_touch') return 'mine'
    if (id === 'minecraft:protection' || id === 'minecraft:fire_protection' ||
      id === 'minecraft:blast_protection' || id === 'minecraft:projectile_protection' ||
      id === 'minecraft:thorns' || id === 'minecraft:respiration' ||
      id === 'minecraft:feather_falling' || id === 'minecraft:depth_strider' ||
      id === 'minecraft:frost_walker' || id === 'minecraft:soul_speed' ||
      id === 'minecraft:swift_sneak') return 'def'
    if (id === 'minecraft:sharpness' || id === 'minecraft:smite' ||
      id === 'minecraft:bane_of_arthropods' || id === 'minecraft:knockback' ||
      id === 'minecraft:fire_aspect' || id === 'minecraft:looting' ||
      id === 'minecraft:sweeping_edge' || id === 'minecraft:power' ||
      id === 'minecraft:punch' || id === 'minecraft:flame' ||
      id === 'minecraft:impaling' || id === 'minecraft:density' ||
      id === 'minecraft:breach' || id === 'minecraft:wind_burst') return 'atk'
    return cat
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 카드 내용 만들기
  // ══════════════════════════════════════════════════════════════
  function badgeList(info) {
    if (info._badges) return info._badges
    var out = []
    var i = 0
    var sl = null
    for (i = 0; i < info.slots.length; i++) {
      sl = info.slots[i]
      if (!sl || !sl.id) continue
      out.push({ id: S.normEnchId(sl.id), name: S.enchName(sl.id), lv: sl.lv, kind: chipKindOf(info, sl.id), note: '', sealed: true })
    }
    if (out.length) { info._badges = out; return out }
    // 각인 칸이 비어 있으면 실제 마법부여 컴포넌트를 보여 준다 (마법부여대·루트로 붙은 것)
    for (var id in info.ench) {
      if (!info.ench.hasOwnProperty(id)) continue
      out.push({ id: S.normEnchId(id), name: S.enchName(id), lv: Number(info.ench[id]), kind: chipKindOf(info, id), note: '', sealed: false })
      if (out.length >= 6) break
    }
    info._badges = out
    return out
  }

  // ── 무기 규격 — RpgWeapon_Shared_v1.js · RpgSkill_Shared_v1.js · RpgGearStats_Shared_v1.js ──
  //   카드 안에 전용 직업 · 필요 레벨 · RRPG 공격력/방어력 규격을 전용 줄로 정돈해 보여 주고,
  //   RpgWeapon_Client_v1.js · RpgGearStats_Client_v1.js 가 바닐라 툴팁에 붙인
  //   [직업 제한]/[필요 레벨 ...]/[공용 무기]/[RRPG ...] 줄은 '그 밖의 정보'에서 걸러 중복을 없앤다.
  //   필요 레벨은 RpgWeapon.reqLevelOf 가 RpgGearStats 의 바닐라 표(철검 Lv.5 등)를 먼저 읽는다.
  function weaponInfoOf(info) {
    if (info._weapon !== undefined) return info._weapon
    info._weapon = null
    var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
    if (!W || !info || !info.id) return null
    var job = ''
    var shared = false
    var common = false
    var req = 1
    try { job = String(W.jobOfItem(info.id) || '') } catch (e0) { job = '' }
    if (!job) {
      try { shared = !!W.isSharedSword(info.id) } catch (e1) { shared = false }
      try { common = !!(W.isCommonWeapon && W.isCommonWeapon(info.id)) } catch (e1b) { common = false }
    }
    if (!job && !shared && !common) return null
    var wi = { kind: job ? 'job' : 'shared', job: job, jobLabel: '', reqLevel: 1, common: common }
    try {
      req = Math.floor(Number(W.reqLevelOf(info.id)))
      if (isFinite(req) && req >= 0) wi.reqLevel = req   // Lv.0(초보자 공용 나무검) 도 그대로 둔다
    } catch (eReq) { wi.reqLevel = 1 }
    if (job) {
      try { wi.jobLabel = String(W.labelOf(job) || '') } catch (e2) { wi.jobLabel = '' }
      if (!wi.jobLabel) wi.jobLabel = job
    }
    info._weapon = wi
    return wi
  }

  // ── RRPG 장비 수치 — 현재 RRPG 레벨·직업 ────────────────────────────
  //   RpgLevel_Client 가 동기화한 rpg:state 값. 아직 없으면 레벨 0(모름)으로 둔다.
  function currentRpgLevel() {
    var lv = 0
    try {
      var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (R && R.cli && typeof R.cli.state === 'function') {
        var st = R.cli.state()
        if (st && st.level !== undefined && st.level !== null) {
          var n = Number(st.level)
          if (isFinite(n) && n >= 1) lv = Math.floor(n)
        }
      }
    } catch (e) {}
    return lv
  }

  function currentRpgJobId() {
    try {
      var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (R && R.cli && typeof R.cli.state === 'function') {
        var st = R.cli.state()
        if (st && st.job) return String(st.job)
      }
    } catch (e) {}
    return ''
  }

  function tagValueOf(ln) {
    var c = ln.indexOf(']')
    if (c < 0) return ''
    return String(ln.substring(c + 1)).trim()
  }

  // 바닐라 장비 — minecraft: 네임스페이스의 장비(검·도끼·활·갑옷·방패·도구)
  //   2026-12-24 인벤 분리 이후: 바닐라 장비 툴팁은 '전용 직업 · 필요 레벨' 줄을 숨기고
  //   바닐라 실제 수치(공격력·공격 속도·방어력)만 보여 준다. 커스텀 RRPG 장비만 규격 줄을 유지한다.
  function isVanillaGearId(id) {
    return String(id === undefined || id === null ? '' : id).indexOf('minecraft:') === 0
  }

  // 숫자 표시 — 불필요한 0 소수는 뗀다 (3.4 · 2 · 0.25)
  function numText(v, digits) {
    var n = Number(v)
    if (!isFinite(n)) return String(v)
    var p = digits === undefined ? 2 : digits
    var f = Math.pow(10, p)
    var r = Math.round(n * f) / f
    return String(r)
  }

  // 지금 RRPG 차원인가 — 상단 표 수치를 실제 적용 값과 같은 기준으로 고른다
  function isRrpgNow() {
    try {
      var G0 = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
      if (G0 && G0.cli && typeof G0.cli.isRrpg === 'function') return !!G0.cli.isRrpg()
    } catch (e0) {}
    try {
      var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (R && R.cli && typeof R.cli.state === 'function') {
        var st = R.cli.state()
        if (st) return !!st.inRrpg
      }
    } catch (e1) {}
    return true
  }

  // 아이템에 붙은 바닐라 속성 측정값 — 실패하면 전부 null
  function measureOf(info) {
    var out = { attack: null, attackSpeed: null, armor: null, toughness: null }
    try {
      var G1 = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
      if (G1 && G1.cli && typeof G1.cli.measureStack === 'function' && info && info.stack) {
        var m = G1.cli.measureStack(info.stack)
        if (m) out = m
      }
    } catch (e2) {}
    return out
  }

  // 활 공격 속도 — RpgBowSpeed 표의 초당 발수. 표에 있는 활이 아니면 ''
  function bowSpeedText(id) {
    try {
      var B = (typeof global !== 'undefined' && global) ? global.RpgBowSpeed : null
      if (B && typeof B.isKnownBowId === 'function' && B.isKnownBowId(id) &&
        typeof B.baseMsOf === 'function' && typeof B.shotsPerSec === 'function') {
        return '초당 ' + numText(B.shotsPerSec(B.baseMsOf(id)), 2) + '발'
      }
    } catch (eB) {}
    return ''
  }

  // 장비 수치 — 카드 상단 표에 올린다.
  //   바닐라 장비(minecraft:): 차원과 무관하게 바닐라 실제 수치만 — RRPG 공식값(검 1.5~3.5·
  //     원거리 2.0/2.5·도구 1·부위당 방어력 2/4/6)은 표시하지 않는다
  //   커스텀 RRPG 장비: RRPG 차원은 RpgGearStats 공식 값([공격력] · [방어력] 줄), 생활 월드는 바닐라 속성 값
  //   공격 속도는 공용 표(RpgGearStats.attackSpeedOf), 활은 초당 발수(RpgBowSpeed)
  function rrpgStatsOf(info) {
    var curJob = currentRpgJobId()
    var curLv = currentRpgLevel()
    var inRrpg = isRrpgNow()
    var cacheKey = curJob + '|' + curLv + '|' + (inRrpg ? 'r' : 'l')
    if (info._rrpgStats !== undefined && info._rrpgStatsKey === cacheKey) return info._rrpgStats
    info._rrpgStats = null
    info._rrpgStatsKey = cacheKey
    var GS = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
    if (!GS || !info || !info.id) return null
    var vanillaGear = isVanillaGearId(info.id)
    var out = {
      req: 0, reqKnown: false, reqArmor: false,
      inRrpg: inRrpg, vanilla: vanillaGear,
      hasAttack: false, attack: '', attackRanged: false,
      hasDefense: false, defense: '', defenseExterior: false,
      speedText: ''
    }
    var lines = []
    var i = 0
    var ln = ''
    var val = ''
    var cut = 0
    var req = 0
    try {
      if (info.stack && GS.cli && typeof GS.cli.tooltipLinesFor === 'function') {
        lines = GS.cli.tooltipLinesFor(info.stack) || []
      }
    } catch (eL) { lines = [] }
    for (i = 0; i < lines.length; i++) {
      ln = stripColors(lines[i]).trim()
      if (ln.indexOf('[필요 레벨 Lv.') === 0) {
        cut = ln.indexOf(']')
        req = parseInt(ln.substring(ln.indexOf('Lv.') + 3, cut), 10)
        if (isFinite(req) && req >= 1) {
          out.req = req
          out.reqKnown = true
          out.reqArmor = ln.indexOf('착용') >= 0
        }
      } else if (ln.indexOf('[공격력]') === 0) {
        val = tagValueOf(ln)
        out.hasAttack = true
        cut = val.indexOf(' · ')
        if (cut >= 0) val = val.substring(0, cut).trim()
        out.attack = val
      } else if (ln.indexOf('[방어력]') === 0) {
        val = tagValueOf(ln)
        out.hasDefense = true
        cut = val.indexOf(' · ')
        out.defense = cut >= 0 ? val.substring(0, cut).trim() : val.trim()
        if (isFinite(Number(out.defense)) && out.defense !== '') {
          out.defense = numText(out.defense, 2)
        }
        if (val.indexOf('외형만') >= 0 || val.indexOf('직업 갑옷이 아님') >= 0 || val.indexOf('전용이 아님') >= 0) {
          out.defenseExterior = true
        }
      }
    }
    // 폴백 — tooltipLinesFor 가 없는 환경에서는 공용 표만 직접 읽는다
    if (!out.reqKnown) {
      var r1 = 0
      var r2 = 0
      try { r1 = Number(GS.vanillaWeaponReqLevelOf(info.id)) || 0 } catch (e1) { r1 = 0 }
      try { r2 = Number(GS.rrpgTableArmorReqLevelOf(info.id)) || 0 } catch (e2) { r2 = 0 }
      if (r1 > 0 || r2 > 0) {
        out.req = r1 > 0 ? r1 : r2
        out.reqKnown = true
        out.reqArmor = !(r1 > 0)
      }
    }
    var measured = measureOf(info)
    if (out.hasAttack) {
      var ranged = false
      try { ranged = GS.isRangedId(info.id) } catch (e5) { ranged = false }
      out.attackRanged = ranged
      if (vanillaGear) {
        // 바닐라 장비: RRPG 공식값(검 하향 표·원거리 기본치·도구 1)을 쓰지 않고 바닐라 실제 값만 보여 준다
        var vAtk = Number(measured.attack)
        if (measured.attack === null || measured.attack === undefined || !isFinite(vAtk) || vAtk < 1) {
          try { vAtk = Number(GS.vanillaWeaponTotalOf(info.id)) || 1 } catch (eV) { vAtk = 1 }
        }
        if (vAtk > 1) {
          out.attack = numText(vAtk, 2)
          var spV = 0
          try { spV = Number(GS.attackSpeedOf(info.id, measured.attackSpeed)) || 0 } catch (eV2) { spV = 0 }
          if (spV > 0) out.speedText = numText(spV, 2)
        } else {
          // 활·석궁처럼 바닐라에 공격 수치가 없는 원거리 무기는 '공격력 1' 대신 줄 자체를 숨긴다
          out.hasAttack = false
          out.speedText = ''
        }
      } else if (inRrpg) {
        if (ranged) {
          out.speedText = bowSpeedText(info.id)
          if (!out.speedText) {
            var sp0 = 0
            try { sp0 = Number(GS.attackSpeedOf(info.id, measured.attackSpeed)) || 0 } catch (e6) { sp0 = 0 }
            if (sp0 > 0) out.speedText = numText(sp0, 2)
          }
        } else {
          var sp1 = 0
          try { sp1 = Number(GS.attackSpeedOf(info.id, measured.attackSpeed)) || 0 } catch (e7) { sp1 = 0 }
          if (sp1 > 0) out.speedText = numText(sp1, 2)
        }
      } else {
        if (ranged) {
          // 생활 월드의 활·석궁은 바닐라 차징 — 수치로 보여 주지 않는다
          out.hasAttack = false
          out.speedText = ''
        } else {
          var va = Number(measured.attack)
          if (measured.attack === null || !isFinite(va) || va < 1) {
            try { va = Number(GS.vanillaWeaponTotalOf(info.id)) || 1 } catch (e8) { va = 1 }
          }
          out.attack = numText(va, 2)
          var sp2 = 0
          try { sp2 = Number(GS.attackSpeedOf(info.id, measured.attackSpeed)) || 0 } catch (e9) { sp2 = 0 }
          if (sp2 > 0) out.speedText = numText(sp2, 2)
        }
      }
    }
    if (out.hasDefense && (vanillaGear || !inRrpg)) {
      var av = 0
      if (measured.armor !== null && measured.armor !== undefined) av = Number(measured.armor)
      if (!isFinite(av)) av = 0
      if (measured.armor === null || measured.armor === undefined) {
        try { av = Number(GS.vanillaArmorOf(info.id).a) || 0 } catch (e10) { av = 0 }
      }
      out.defense = numText(av, 2)
      out.defenseExterior = false
    }
    info._rrpgStats = out
    info._rrpgStatsKey = cacheKey
    return out
  }

  // 방어구 규격 — 직업 전용 갑옷(RpgJob) · 바닐라/모드 방어구(RpgGearStats 부위 표)
  function armorInfoOf(info) {
    if (info._armorGear !== undefined) return info._armorGear
    info._armorGear = null
    var GS = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
    if (!GS || !info || !info.id) return null
    var slot = 0
    try { slot = Number(GS.armorSlotOf(info.id)) || 0 } catch (e0) { slot = 0 }
    if (!(slot >= 1 && slot <= 4)) return null
    var jobId = ''
    var jobLabel = ''
    var gi = null
    try {
      var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
      if (J && typeof J.gearOf === 'function') {
        gi = J.gearOf(info.id)
        if (gi && gi.slot >= 1 && gi.slot <= 4 && gi.job) {
          jobId = String(gi.job.id || '')
          jobLabel = String(gi.job.label || '')
        }
      }
    } catch (e1) { jobId = ''; jobLabel = '' }
    var rs = rrpgStatsOf(info)
    if (!jobId && (!rs || (!rs.reqKnown && !rs.hasDefense))) return null
    var ai = { slot: slot, kind: jobId ? 'job' : 'vanilla', job: jobId, jobLabel: jobLabel }
    info._armorGear = ai
    return ai
  }

  // 필요 레벨 줄 — 현재 RRPG 레벨을 알면 부족/충족을 색이 아닌 문구로도 보여 준다
  function levelRowOf(req, curLv) {
    var n = Math.floor(Number(req) || 0)
    if (n === 0) return { label: '필요 레벨', value: 'Lv.0', color: COL.ok }   // 2026-12-24 초보자 공용 나무검 — 필요 레벨 Lv.0 표기
    if (!(n > 1)) return { label: '필요 레벨', value: '없음 (Lv.1+)', color: COL.dim }
    if (curLv >= 1 && curLv < n) {
      return { label: '필요 레벨', value: 'Lv.' + n + ' (부족 · 현재 Lv.' + curLv + ')', color: COL.bad }
    }
    return { label: '필요 레벨', value: 'Lv.' + n + ' 이상', color: curLv >= 1 ? COL.ok : COL.warn }
  }

  // 직업 방어구의 2세트 / 4세트 효과 줄 — RpgJob.setBonusLinesOf 단일 표 (2027-01-01)
  function armorSetRowsOf(id) {
    var out = []
    var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    if (!J || typeof J.gearOf !== 'function' || typeof J.setBonusLinesOf !== 'function') return out
    var gi = null
    try { gi = J.gearOf(id) } catch (e0) { gi = null }
    if (!gi || !(gi.slot >= 1 && gi.slot <= 4) || !gi.job) return out
    var tier = String(gi.tier || '')
    if (!tier || tier === 'lv5' || tier === 'lv1') return out
    var lines = null
    try { lines = J.setBonusLinesOf(gi.job.id, tier) } catch (e1) { lines = null }
    if (!lines) return out
    if (lines.p2) out.push({ label: '2세트', value: String(lines.p2), color: COL.ok })
    if (lines.p4) out.push({ label: '4세트', value: String(lines.p4), color: COL.value })
    return out
  }

  function rowsOf(info) {
    var curLv = currentRpgLevel()
    var curJob = currentRpgJobId()
    var inRrpg = isRrpgNow()
    var rkey = String(curLv) + '|' + curJob + '|' + (inRrpg ? 'r' : 'l')
    if (info._rows && info._rowsKey === rkey) return info._rows
    var rows = []
    var b = { atk: 0, armor: 0, minePct: 0 }
    var wi = weaponInfoOf(info)
    var rs = rrpgStatsOf(info)
    var ai = null
    var dv = ''
    var parts = []
    var extra = ''
    // 바닐라 장비(minecraft:)는 '전용 직업 · 필요 레벨' 줄을 숨긴다 — 인벤 분리 이후 바닐라 장비는
    // 생활 월드 소속이라 RRPG 규격 줄을 적지 않는다. 커스텀 RRPG 장비(kubejs: 등)만 그대로 유지.
    var vanillaGear = isVanillaGearId(info.id)
    // 1) 능력치 줄을 맨 위에 — 공격력 · 공격 속도 (방어구는 방어력)
    if (wi) {
      if (rs && rs.hasAttack) rows.push({ label: '공격력', value: rs.attack, color: COL.value })
      if (rs && rs.speedText) rows.push({ label: '공격 속도', value: rs.speedText, color: COL.value })
      if (!vanillaGear) {
        if (wi.kind === 'shared') {
          rows.push({ label: '전용 직업', value: '공용 (누구나)', color: COL.ok })
        } else {
          rows.push({ label: '전용 직업', value: wi.jobLabel + ' 전용', color: COL.warn })
        }
        rows.push(levelRowOf(wi.reqLevel, curLv))
      }
    } else {
      ai = armorInfoOf(info)
      if (ai) {
        if (rs && rs.hasDefense) {
          dv = rs.defense
          if (rs.defenseExterior) dv += ' (외형만)'
          rows.push({ label: '방어력', value: dv, color: rs.defenseExterior ? COL.dim : COL.value })
        }
        if (!vanillaGear) {
          if (ai.kind === 'job') {
            rows.push({ label: '전용 직업', value: ai.jobLabel + ' 전용', color: COL.warn })
          } else {
            rows.push({ label: '전용 직업', value: '공용 (누구나)', color: COL.ok })
          }
          if (rs && rs.reqKnown) rows.push(levelRowOf(rs.req, curLv))
        }
        // 방어구 세트 효과 — 2세트 / 4세트 (Lv.10·15·20 직업 방어구만)
        if (ai.kind === 'job') {
          var sbRows = armorSetRowsOf(info.id)
          for (var sr = 0; sr < sbRows.length; sr++) rows.push(sbRows[sr])
        }
      } else if (rs && rs.hasAttack) {
        // 도구·기타 — 공격력 · 공격 속도를 상단 표로 흡수한다
        rows.push({ label: '공격력', value: rs.attack, color: COL.value })
        if (rs.speedText) rows.push({ label: '공격 속도', value: rs.speedText, color: COL.value })
      }
    }
    // 아이템 단위 보너스 — 도끼(채굴+공격력)·방패(방어력)·활(공격력) 예외까지 실제 적용과 같은 기준
    if (info.enh > 0) {
      b = (typeof S.bonusOfItem === 'function')
        ? S.bonusOfItem(info.id, info.enh, [])
        : S.bonusOf(info.cat, info.enh, [])
    }
    if (info.durMax > 0) {
      rows.push({ label: '내구도', value: String(info.dur) + ' / ' + String(info.durMax), color: durColor(info.dur, info.durMax) })
    }
    if (info.enh > 0) {
      // 강화 보너스는 고정값이다 (% 아님) — 공격력 +0.8/단계 · 방어력 +1.0/단계 (2027-01-01). 채굴 속도만 % 다.
      parts = []
      if (b.atk > 0) parts.push('공격력 +' + pct2(b.atk))
      if (b.armor > 0) parts.push('방어력 +' + pct2(b.armor))
      if (b.minePct > 0) parts.push('채굴 +' + Math.round(b.minePct) + '%')
      extra = parts.join(' · ')
      rows.push({ label: '강화', value: '+' + info.enh + (extra ? '  ' + extra : ''), color: S.enhColor(info.enh) })
    }
    rows.push({
      label: '등급', value: info.gradeName,
      color: info.grade === 'unidentified' ? COL.dim : gradeHi(info.grade)
    })
    rows.push({
      label: '마력 각인',
      value: info.grade === 'unidentified' ? '미확인' : (info.used + ' / ' + info.total + '칸'),
      color: info.used > 0 ? COL.ench : COL.dim
    })
    // 장비처럼 최대 스택이 1인 아이템은 '1 / 1' 이 중복이라 개수 줄을 넣지 않는다
    var maxSt = maxStackOf(info)
    if (maxSt > 1) rows.push({ label: '개수', value: String(info.count) + ' / ' + String(maxSt), color: COL.value })
    if (info.lock) rows.push({ label: '잠금', value: '잠김 (강화·각인 금지)', color: COL.warn })
    info._rows = rows
    info._rowsKey = rkey
    return rows
  }

  function pct2(v) {
    var n = Number(v) || 0
    if (Math.abs(n - Math.round(n)) < 0.0001) return String(Math.round(n))
    return String(Math.round(n * 100) / 100)
  }

  var MAXSTACK_CACHE = {}

  function maxStackOf(info) {
    if (MAXSTACK_CACHE[info.id] !== undefined) return MAXSTACK_CACHE[info.id]
    var n = 64
    try {
      // Item.of 직접 호출 금지 — 없는 ID 는 잡히지 않는 예외를 던진다
      var TA = null
      try { TA = global.TradeAuction } catch (eTA) { TA = null }
      var st = (TA && TA.makeDisplayStack) ? TA.makeDisplayStack(info.id, 1, '', null) : null
      if (st && typeof st.getMaxStackSize === 'function') n = Number(st.getMaxStackSize())
      else if (st && typeof st.getMaxCount === 'function') n = Number(st.getMaxCount())
    } catch (e) { n = 64 }
    if (!(n > 0)) n = 64
    MAXSTACK_CACHE[info.id] = n
    return n
  }

  function subtitleOf(info) {
    if (info.grade === 'unidentified') return '숫돌에서 감정 — 등급과 각인 칸이 정해집니다'
    var s
    var wi = weaponInfoOf(info)
    if (wi) {
      // 무기 카드는 아래 줄에 강화 · 등급 · 각인 수치가 이미 있으므로 요약 줄은 최대 각인 등급만
      s = info.total > 0 ? ('각인 최대 Lv.' + S.gradeMaxLv(info.grade)) : '각인 불가 등급'
    } else {
      s = '각인 ' + info.used + ' / ' + info.total + '칸'
      if (info.total > 0) s += ' · 최대 Lv.' + S.gradeMaxLv(info.grade)
    }
    if (info.lock) s += ' · 잠김'
    return s
  }

  // 바닐라 장비 능력치 블록 머리줄 — '주로 사용하는 손에 있을 때:' · '가슴에 장착하면:' 등
  function isVanillaAttrHeader(t) {
    if (!t) return false
    var c = t.charAt(t.length - 1)
    if (c !== ':' && c !== '：') return false
    if (t.indexOf('있을 때') >= 0) return true
    if (t.indexOf('장착하면') >= 0) return true
    return false
  }

  // 바닐라 능력치 줄 — '6 공격 피해' · '2.2 공격 속도' · '2.5 공격 범위' · '+8 방어' · '+2 방어 강도' 등
  //   상단 표(공격력·공격 속도·방어력)로 옮기므로 하단에 겹쳐 보이지 않게 뺀다.
  var STAT_SUFFIXES = [
    '공격 피해', '공격 속도', '공격 범위', '방어 강도', '방어', '넉백 저항', '이동 속도',
    '최대 체력', '최대 흡수 체력', '채굴 속도', '점프 강도', '중력', '낙하 피해', '행운',
    '엔티티 상호작용 범위', '블록 상호작용 범위', '블록 파괴 속도', '수중 채굴 속도',
    '산소 보너스', '독 면역', '화염 저항'
  ]
  function isVanillaStatLine(t) {
    if (!t) return false
    var c = t.charAt(0)
    if (!((c >= '0' && c <= '9') || c === '+' || c === '-' || c === '.')) return false
    var i = 0
    for (i = 0; i < STAT_SUFFIXES.length; i++) {
      if (t.indexOf(STAT_SUFFIXES[i]) >= 0) return true
    }
    return false
  }

  // 다른 모드·바닐라 정보 줄 (ItemTooltipEvent 에서 걸러 온 것)
  var LAST_EXTRA = { key: '', lines: [] }

  function shouldDropLine(info, plain) {
    var t = plain
    var badges = null
    var i = 0
    if (!t) return true
    if (t.indexOf('fsys_') >= 0) return true
    if (t.indexOf('[미확인]') === 0) return true
    if (t.indexOf('◆') >= 0) return true
    if (t.indexOf('강화') >= 0 && t.charAt(0) === '+') return true
    if (t.indexOf('잠김') >= 0) return true
    if (t.indexOf('각인 ') === 0) return true
    // RpgWeapon_Client_v1.js · RpgGearStats_Client_v1.js 가 붙인 장비 규격 줄 —
    // 카드 상단 표(전용 직업 · 필요 레벨 · 공격력/방어력)로 옮겼다
    if (t.indexOf('[직업 제한]') >= 0) return true
    if (t.indexOf('[필요 레벨') >= 0) return true      // [필요 레벨] · [필요 레벨 Lv.5] 둘 다
    if (t.indexOf('[공용 무기]') >= 0) return true
    if (t.indexOf('[공격력]') === 0) return true
    if (t.indexOf('[방어력]') === 0) return true
    if (t.indexOf('[2세트]') === 0) return true
    if (t.indexOf('[4세트]') === 0) return true
    if (t.indexOf('2세트:') === 0 || t.indexOf('4세트:') === 0) return true
    if (t.indexOf('RRPG ') === 0 && t.indexOf('전용 · 필요 레벨') >= 0) return true
    if (t.indexOf('[RRPG ') >= 0) return true          // 예전 [RRPG ...] 줄이 남아 있어도 감춘다
    // 예전 직업 장비 로어 '도적 전용 · Lv.1 · 보정은 RRPG 차원에서만' — 중복이라 뺀다
    if (t.indexOf('보정은 RRPG') >= 0) return true
    if (t.indexOf('RRPG 차원에서만') >= 0) return true
    // 커스텀 RPG 무기 설명 첫 줄 '도적 전용 · ★★★★★ · 바람' — 전용 직업 줄과 중복이라 뺀다
    if (t.indexOf('전용 · ★') >= 0) return true
    // 바닐라 능력치 블록(하단)은 상단 표로 통합 — 남기는 줄 0
    if (isVanillaAttrHeader(t)) return true
    if (isVanillaStatLine(t)) return true
    // RpgFastBow_Client 가 붙이는 '공격 속도: 초당 2.50발 (0.40초)' — 상단 표 공격 속도로 흡수
    if (t.indexOf('공격 속도:') === 0) return true
    badges = badgeList(info)
    for (i = 0; i < badges.length; i++) {
      if (t === badges[i].name) return true
      if (t.indexOf(badges[i].name + ' ') === 0) return true
    }
    // 강화 도구의 아이템 ATTRIBUTE_MODIFIERS 줄 — 카드의 '강화 … 채굴 +%' 와 같은 내용이라 뺀다
    if (t.indexOf('블록 파괴 속도') >= 0) return true
    if (t.indexOf('Block Break Speed') >= 0) return true
    return false
  }

  function extrasOf(info, list) {
    var out = []
    var i = 0
    var plain = ''
    var line = ''
    var n = listLen(list)
    if (!n) return out
    for (i = 0; i < n; i++) {
      line = textOf(listAt(list, i))
      plain = stripColors(line).trim()
      if (i === 0) continue                  // 이름은 카드가 직접 그린다
      if (shouldDropLine(info, plain)) continue
      if (!plain) continue
      out.push(plain)
      if (out.length >= 10) break
    }
    return out
  }

  // ── ⚖ [장착 중 비교] 블록 — EquipCompare_Client_v1.js 가 계산한다 ──────────
  //   기존 카드 내용(rows · 각인 배지 · 그 밖의 정보) 아래에 한 블록만 덧붙인다.
  //   rows: [{ label, value, dir }] — dir 1 = 상승(▲ 초록) · -1 = 하락(▼ 빨강)
  function compareBlockOf(info) {
    var G = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
    if (!G || !G.cli || typeof G.cli.equipCompare !== 'function') return null
    var c = null
    try { c = G.cli.equipCompare(info.stack) } catch (e0) { c = null }
    if (!c) return null
    var rows = []
    var src = c.rows || []
    var i = 0
    for (i = 0; i < src.length; i++) {
      rows.push({ label: String(src[i].label), value: String(src[i].value), dir: src[i].dir > 0 ? 1 : -1 })
    }
    var st = String(c.status || '')
    var sl = String(c.slotLabel || '')
    var right = ''
    if (st === 'same') right = sl + ' · 장착 중인 장비와 동일'
    else if (st === 'empty') right = sl + ' · 장착 중 없음'
    else if (st === 'noDiff') right = sl + ' · 변화 없음'
    else right = sl + ' · vs ' + String(c.equippedName || '')
    return { head: '[장착 중 비교]', right: right, rows: rows, status: st }
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 그리기
  // ══════════════════════════════════════════════════════════════
  function drawItemScaled(g, st, cx, cy, scale) {
    var half = 8 * scale
    if (!st) return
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

  function drawHeader(g, font, info, x, y) {
    var grade = info.grade
    var gx = x
    var gy = y

    // 원형 액자 + 아이콘
    blitTex(g, 'ring', grade, gx + RING_X, gy + RING_Y, RING, RING)
    var iconScale = 2.5
    drawItemScaled(g, info.stack, gx + RING_X + RING / 2, gy + RING_Y + RING / 2, iconScale)

    // 이름 (강화 단계 포함)
    var nameY = gy + 11
    var prefix = info.enh > 0 ? ('+' + info.enh + ' ') : ''
    var nameColor = info.grade === 'unidentified' ? (0xFFE6E6E6 | 0) : gradeHi(grade)
    var full = prefix + info.name
    var nameScale = 1.26
    var nameMax = CARD_W - 44
    var nameW = strW(font, full)
    if (nameW > 0 && nameW * nameScale > nameMax) nameScale = Math.max(0.9, nameMax / nameW)
    var drawn = drawCenterScaled(g, font, full, gx + CARD_W / 2, nameY, nameMax, nameScale, nameColor, true)
    // 이름 양옆 장식
    var starY = nameY + Math.round(9 * nameScale / 2) - 2
    blitTex(g, 'star', grade, gx + CARD_W / 2 - drawn / 2 - 12, starY, 8, 8)
    blitTex(g, 'star', grade, gx + CARD_W / 2 + drawn / 2 + 4, starY, 8, 8)

    // 왼쪽 등급명 · 오른쪽 장비 종류
    var labelY = gy + RING_Y + RING / 2 - 4
    var gname = info.grade === 'unidentified' ? '미확인' : info.gradeName
    drawTextScaled(g, font, gname, gx + PADX + 2, labelY, 1.0, info.grade === 'unidentified' ? COL.dim : gradeHi(grade), true)
    var kw = strW(font, info.kindName)
    drawTextScaled(g, font, info.kindName, gx + CARD_W - PADX - 2 - kw, labelY, 1.0, (0xFFE8E8E8 | 0), true)

    // 아래 한 줄 요약
    var sub = subtitleOf(info)
    drawCenterScaled(g, font, sub, gx + CARD_W / 2, gy + 92, CARD_W - 40, 0.82, (0xFFCFCFCF | 0), true)
  }

  function drawBody(g, font, info, plan, x, y) {
    var rows = plan.rows
    var layouts = plan.rowLayouts || []
    var badges = plan.badges
    var extraLines = plan.extraLines || []
    var i = 0
    var j = 0
    var left = x + PADX
    var right = x + CARD_W - PADX
    var cy = y + 8
    var lay = null
    var vw = 0
    var cmp = plan.cmp || null
    var cmpHW = 0
    var cmpRTxt = ''
    var cmpRW = 0
    var cmpMaxR = 0
    var cmpRow = null
    var cmpVT = ''
    var cmpVW = 0

    for (i = 0; i < rows.length; i++) {
      lay = layouts[i]
      if (!lay) lay = rowLayoutOf(font, rows[i], CARD_W - PADX * 2)
      drawTextScaled(g, font, lay.label, left, cy, lay.labelScale, COL.label, true)
      for (j = 0; j < lay.valueLines.length; j++) {
        vw = strW(font, lay.valueLines[j]) * lay.valueScale
        drawTextScaled(g, font, lay.valueLines[j], right - vw, cy + j * ROW_H, lay.valueScale, rows[i].color, true)
      }
      cy += ROW_H * lay.valueLines.length
    }

    if (badges.length) {
      cy += 3
      for (i = 0; i < badges.length; i++) {
        var bd = badges[i]
        var label = '[' + bd.name + ' ' + S.roman(bd.lv) + ']'
        if (!S.roman(bd.lv)) label = '[' + bd.name + ']'
        var tw = strW(font, label)
        var chipW = Math.min(tw + 12, CARD_W - PADX * 2 - 54)
        blitThree(g, 'chip', bd.kind, left, cy - 1, chipW, 11, 6)
        drawTextScaled(g, font, fitText(font, label, chipW - 8), left + 5, cy + 1, 0.82, COL.chip, false)
        var note = 'Lv.' + bd.lv
        if (bd.sealed) note = '각인 Lv.' + bd.lv
        var nw = strW(font, note) * 0.8
        drawTextScaled(g, font, note, right - nw, cy + 1, 0.8, COL.faint, false)
        cy += BADGE_H
      }
    }

    if (extraLines.length) {
      cy += 3
      for (i = 0; i < extraLines.length; i++) {
        drawTextScaled(g, font, extraLines[i], left, cy, 0.82, COL.dim, false)
        cy += EXTRA_H
      }
    }

    // ⚖ [장착 중 비교] — 헤더(왼쪽 제목 · 오른쪽 부위/장착 장비) + 스탯 증감 줄
    if (cmp) {
      cy += CMP_GAP
      drawTextScaled(g, font, cmp.head, left, cy, 0.86, COL.warn, true)
      cmpHW = strW(font, cmp.head) * 0.86
      cmpMaxR = CARD_W - PADX * 2 - cmpHW - 4
      if (cmp.right && cmpMaxR > 24) {
        cmpRTxt = fitText(font, cmp.right, cmpMaxR / 0.78)
        cmpRW = strW(font, cmpRTxt) * 0.78
        drawTextScaled(g, font, cmpRTxt, right - cmpRW, cy + 1, 0.78, COL.dim, false)
      }
      cy += CMP_HEAD_H
      for (i = 0; i < cmp.rows.length; i++) {
        cmpRow = cmp.rows[i]
        drawTextScaled(g, font, cmpRow.label, left, cy, 0.86, COL.label, true)
        cmpVT = (cmpRow.dir > 0 ? '▲ ' : '▼ ') + cmpRow.value
        cmpVW = strW(font, cmpVT) * 0.86
        drawTextScaled(g, font, cmpVT, right - cmpVW, cy, 0.86, cmpRow.dir > 0 ? COL.ok : COL.bad, true)
        cy += CMP_ROW_H
      }
    }

    // 아래 힌트
    if (plan.hint) {
      cy += 2
      var hint = info.grade === 'unidentified' ? '감정: 숫돌   ·   강화: 모루' : '강화: 모루   ·   각인: 마법부여대'
      drawCenterScaled(g, font, hint, x + CARD_W / 2, cy, CARD_W - 30, 0.78, COL.faint, false)
      cy += 7
    }
    return cy + 4
  }

  // 내용 높이 (테두리 위 여백 + 줄 + 장식)
  function bodyHeightOf(plan) {
    var h = 8 + plan.rows.length * ROW_H
    var layouts = plan.rowLayouts || []
    var extraLines = plan.extraLines || []
    var i = 0
    for (i = 0; i < layouts.length; i++) {
      if (layouts[i].valueLines.length > 1) h += (layouts[i].valueLines.length - 1) * ROW_H
    }
    if (plan.badges.length) h += 3 + plan.badges.length * BADGE_H
    if (extraLines.length) h += 3 + extraLines.length * EXTRA_H
    if (plan.cmp) h += CMP_GAP + CMP_HEAD_H + plan.cmp.rows.length * CMP_ROW_H
    if (plan.hint) h += 14
    return h
  }

  // 내용을 재서 카드 높이·요소를 정한다
  //  화면이 짧으면 → 남는 정보 줄(다른 모드/바닐라 줄)부터 덜어 내고,
  //  그래도 넘치면 카드 전체를 줄여 그린다(plan.scale).
  //  등급·강화·각인 배지는 정보의 핵심이라 가능한 한 그대로 남긴다.
  function buildPlan(info, font, maxH) {
    var plan = {
      rows: rowsOf(info), rowLayouts: [], badges: badgeList(info), extras: [], extraLines: [],
      cmp: null, h: 0, bodyH: 0, hint: true, scale: 1
    }
    var list = LAST_EXTRA.key === info.key ? LAST_EXTRA.lines : []
    var maxW = CARD_W - PADX * 2
    var i = 0
    var j = 0
    var wrapped = []
    for (i = 0; i < plan.rows.length; i++) plan.rowLayouts.push(rowLayoutOf(font, plan.rows[i], maxW))
    for (i = 0; i < list.length; i++) {
      plan.extras.push(list[i])
      wrapped = wrapText(font, list[i], maxW / 0.82)
      for (j = 0; j < wrapped.length; j++) plan.extraLines.push(wrapped[j])
    }
    // ⚖ [장착 중 비교] — EquipCompare_Client_v1.js 가 없으면 null(카드 그대로)
    plan.cmp = compareBlockOf(info)
    var guard = 0
    plan.bodyH = bodyHeightOf(plan)
    plan.h = BODY_Y + plan.bodyH + BOTTOM_PAD
    while (plan.h > maxH && plan.extraLines.length && guard < 80) {
      guard++
      plan.extraLines.pop()
      plan.bodyH = bodyHeightOf(plan)
      plan.h = BODY_Y + plan.bodyH + BOTTOM_PAD
    }
    // 그래도 화면이 짧으면 비교 줄부터 덜어 낸다 (기존 정보 줄 · 배지 · 테두리는 그대로)
    while (plan.h > maxH && plan.cmp && guard < 160) {
      guard++
      if (plan.cmp.rows.length > 0) plan.cmp.rows.pop()
      else plan.cmp = null
      plan.bodyH = bodyHeightOf(plan)
      plan.h = BODY_Y + plan.bodyH + BOTTOM_PAD
    }
    if (plan.h > maxH) plan.scale = Math.min(1, Math.max(0.5, maxH / plan.h))
    return plan
  }

  function drawCard(g, font, info, plan, x, y) {
    var grade = info.grade
    var w = CARD_W
    var h = plan.h
    var sc = Number(plan.scale) || 1
    var pushed = false

    // 화면이 짧아 내용이 다 안 들어가면 카드 전체를 줄여 그린다 (좌상단(x,y) 기준)
    if (sc < 0.995) {
      try {
        g.pose().pushPose()
        pushed = true
        g.pose().translate(x * (1 - sc), y * (1 - sc), 0)
        g.pose().scale(sc, sc, 1)
      } catch (eS) {
        if (pushed) { try { g.pose().popPose() } catch (eS2) {} }
        pushed = false
      }
    }

    // 번짐 (등급이 높을수록 조금 더 크게)
    var glowPad = info.grade === 'unidentified' ? 4 : 8
    blitTex(g, 'glow', grade, x - glowPad, y - glowPad, w + glowPad * 2, h + glowPad * 2)
    // 그림자
    blitNine(g, 'shadow', grade, x + 1, y + 3, w, h, 16, 16)
    // 바탕판
    blitNine(g, 'card', grade, x, y, w, h, CARD_CORNER, CARD_CORNER)
    // 상단 아트
    blitTex(g, 'head', grade, x + Math.round((w - HEAD_W) / 2), y + HEAD_Y, HEAD_W, HEAD_H)
    // 정보 패널
    blitNine(g, 'body', grade, x + 5, y + BODY_Y, w - 10, plan.bodyH, 16, 16)
    // 구분 장식선
    blitTex(g, 'divider', grade, x + Math.round((w - 128) / 2), y + DIVIDER_Y, 128, 8)

    drawHeader(g, font, info, x, y)
    drawBody(g, font, info, plan, x, y + BODY_Y)

    // 테두리 — 내용 위에 마지막으로 덮는다
    blitNine(g, 'frame', grade, x, y, w, h, FRAME_CORNER, FRAME_CORNER)
    // 변 중앙 장식
    blitTex(g, 'stamp', grade, x + Math.round(w / 2) - 4, y + 1, 8, 8)
    blitTex(g, 'stamp', grade, x + Math.round(w / 2) - 4, y + h - 9, 8, 8)
    blitTex(g, 'stamp', grade, x + 1, y + Math.round(h / 2) - 4, 8, 8)
    blitTex(g, 'stamp', grade, x + w - 9, y + Math.round(h / 2) - 4, 8, 8)

    if (pushed) { try { g.pose().popPose() } catch (eP) {} }
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 위치 — 마우스 기준, 화면 밖으로 넘치면 뒤집고 밀어 넣는다
  // ══════════════════════════════════════════════════════════════
  function mousePos() {
    var p = { x: null, y: null }
    if (!mc) return p
    try {
      var mh = mc.mouseHandler
      if (mh && typeof mh.xpos === 'function' && typeof mh.ypos === 'function') {
        // xpos/ypos 는 프레임버퍼 픽셀 — GUI 스케일이 1이 아니면 카드가 엉뚱한 곳에 뜬다.
        // 창 크기와 GUI 스케일 크기의 비율로 GUI 좌표로 바꾼다.
        var win = mc.getWindow()
        var sx = Number(win.getGuiScaledWidth()) / Number(win.getWidth())
        var sy = Number(win.getGuiScaledHeight()) / Number(win.getHeight())
        if (!(sx > 0) || !(sy > 0)) { sx = 1; sy = 1 }
        p.x = Number(mh.xpos()) * sx
        p.y = Number(mh.ypos()) * sy
      }
    } catch (e) { p.x = null; p.y = null }
    return p
  }

  function placeCard(ex, ey, w, h, sw, sh) {
    var mp = mousePos()
    var mx = mp.x === null ? ex : mp.x
    var my = mp.y === null ? ey : mp.y
    var x = mx + 12
    var y = my - 10
    var margin = 2
    if (x + w > sw - margin) x = mx - 12 - w
    if (y + h > sh - margin) y = sh - margin - h
    if (y < margin) y = margin
    if (x < margin) x = margin
    if (x + w > sw - margin) x = sw - margin - w
    if (x < margin) x = margin
    return { x: Math.round(x), y: Math.round(y) }
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 이벤트 — 툴팁 줄 걷어 오기 / 카드 그리기
  // ══════════════════════════════════════════════════════════════
  // 툴팁 이벤트는 호버 중 매 프레임 온다 — 같은 오류를 매번 찍으면 로그가 폭주하므로
  // (label + 오류 내용) 조합마다 한 번만 찍는다.
  var SAFE_LOGGED = {}
  var SAFE_LOG_COUNT = 0
  function safe(label, fn) {
    try { return fn() } catch (e) {
      var msg = '[Tooltip] ' + label + ': ' + e
      if (!SAFE_LOGGED[msg] && SAFE_LOG_COUNT < 32) {
        SAFE_LOGGED[msg] = true
        SAFE_LOG_COUNT++
        console.error(msg)
      }
    }
    return undefined
  }

  // ItemTooltipEvent — 이 카드가 이미 보여 주는 줄을 빼고 나머지를 기억한다
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.ItemTooltipEvent', event => safe('item_tooltip', () => {
      var st = null
      var list = null
      try { st = typeof event.getItemStack === 'function' ? event.getItemStack() : event.itemStack } catch (e) { st = null }
      if (!st) return
      try { list = typeof event.getToolTip === 'function' ? event.getToolTip() : event.toolTip } catch (e2) { list = null }
      if (!list) return
      var info = infoOf(st)
      if (!info.card) {
        LAST_EXTRA.key = ''
        LAST_EXTRA.lines = []
        return
      }
      LAST_EXTRA.key = info.key
      LAST_EXTRA.lines = extrasOf(info, list)
    }))
  } catch (eTT) {
    console.error('[Tooltip] ItemTooltipEvent 등록 실패: ' + eTT)
  }

  // ── 카드의 Z 레이어와 그리는 시점 ────────────────────────────────
  //  RenderTooltipEvent$Pre 는 컨테이너 화면의 render() 안 — 곧, 바닐라가 툴팁을 그리는
  //  자리에서 불린다. 그 자리에서 그리면 이렇게 된다(2026-12-15 제보 "UI가 뒤에있어"):
  //    · 생활 인벤토리의 '장신구' 패널과 JEI 목록/검색창은 ScreenEvent$Render$Post 에서
  //      그려지므로 카드보다 '나중'에 칠해져 카드 배경을 덮는다 (같은 z=0 이면 나중 것이 위).
  //    · 카드 글자는 텍스트가 배경보다 z +0.03 앞에 놓이는 바닐라 규칙 때문에
  //      패널 위로 '미확인' 같은 글자만 떠 보였다 — 사진에서 보이던 그 증상이다.
  //  그래서 Pre 에서는 그릴 내용(아이템·줄·자리)만 담아 두고 이벤트만 취소하며,
  //  실제 그리기는 화면이 전부 끝난 ScreenEvent$Render$Post 의 'lowest' 우선순위에서 한다.
  //    JEI(기본 우선순위) · 생활 패널(기본) · JEI 버튼('low') → 이 카드('lowest') 순서.
  //  CARD_Z 는 그 위에 얹는 보험 — 아이템 150 · JEI 버튼 250 · 상점 모달 400·450 · 바닐라 툴팁 400 보다 위.
  //  (맨 마지막에 그리므로 depth 로 다른 UI 를 잘라내는 부작용도 없다.)
  var CARD_Z = 800
  var PENDING = null      // { info, plan, pos, font, at } — Pre 가 담고 Post 가 그린다
  var PENDING_STALE = 0   // Post 가 안 와서 PENDING 이 오래 남은 횟수 (연속)
  var DEFER = true        // Post 등록에 실패하면 false 가 되어 예전처럼 Pre 에서 바로 그린다

  function renderCardNow(g, font, info, plan, pos) {
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(0, 0, CARD_Z)
    } catch (eZ) {
      if (pushed) { try { g.pose().popPose() } catch (eZ2) {} }
      pushed = false
    }
    try {
      drawCard(g, font, info, plan, pos.x, pos.y)
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (eP) {} }
    }
  }

  // 화면이 전부 그려진 뒤(ScreenEvent$Render$Post 의 lowest) 카드를 맨 마지막에 그린다
  var drawPendingCard = function (event) {
    var p = PENDING
    var g = null
    if (!p) return
    PENDING = null
    PENDING_STALE = 0 // Post 가 온 것 자체가 미루기 방식이 동작한다는 증거
    // Pre 와 Post 는 같은 화면 render 안에서 붙어 온다. 오래된 PENDING 은
    // 화면이 닫혀 Post 가 안 온 지난 프레임 잔재이므로 버린다(엉뚱한 화면에 그리지 않게).
    if (p.at && Date.now() - p.at > 250) return
    try { g = typeof event.getGuiGraphics === 'function' ? event.getGuiGraphics() : event.guiGraphics } catch (eG) { g = null }
    if (!g) {
      // GuiGraphics 를 못 얻는 환경이면 다음 프레임부터는 Pre 에서 바로 그린다
      DEFER = false
      return
    }
    renderCardNow(g, p.font, p.info, p.plan, p.pos)
  }

  // 우선순위 인자를 받는지부터 확인하고, 안 되면 기본 우선순위로 등록한다
  var postHandler = function (event) { safe('card_post', function () { drawPendingCard(event) }) }
  try {
    NativeEvents.onEvent('lowest', 'net.neoforged.neoforge.client.event.ScreenEvent$Render$Post', postHandler)
  } catch (ePost1) {
    try {
      NativeEvents.onEvent('net.neoforged.neoforge.client.event.ScreenEvent$Render$Post', postHandler)
    } catch (ePost2) {
      DEFER = false
      console.error('[Tooltip] ScreenEvent$Render$Post 등록 실패 — 카드를 예전처럼 바로 그립니다: ' + ePost2)
    }
  }

  // RenderTooltipEvent$Pre — 바닐라 툴팁을 취소하고, 그릴 내용을 담아 둔다
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.client.event.RenderTooltipEvent$Pre', event => safe('render_tooltip', () => {
      var st = null
      var g = null
      var sw = 0
      var sh = 0
      var ex = 0
      var ey = 0
      var font = null
      try { st = typeof event.getItemStack === 'function' ? event.getItemStack() : event.itemStack } catch (e) { st = null }
      if (!st) return
      try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return } catch (e0) {}
      var info = infoOf(st)
      if (!info.card) return
      try { g = typeof event.getGraphics === 'function' ? event.getGraphics() : event.guiGraphics } catch (e2) { g = null }
      if (!g) return
      try { ex = Number(typeof event.getX === 'function' ? event.getX() : event.x) } catch (e3) { ex = 0 }
      try { ey = Number(typeof event.getY === 'function' ? event.getY() : event.y) } catch (e4) { ey = 0 }
      try { sw = Number(typeof event.getScreenWidth === 'function' ? event.getScreenWidth() : 0) } catch (e5) { sw = 0 }
      try { sh = Number(typeof event.getScreenHeight === 'function' ? event.getScreenHeight() : 0) } catch (e6) { sh = 0 }
      try { font = typeof event.getFont === 'function' ? event.getFont() : null } catch (e7) { font = null }
      if (!font) { try { font = mc.font } catch (e8) { font = null } }
      if (!font) return
      if (!(sw > 0)) { try { sw = Number(mc.getWindow().getGuiScaledWidth()) } catch (e9) { sw = 320 } }
      if (!(sh > 0)) { try { sh = Number(mc.getWindow().getGuiScaledHeight()) } catch (e10) { sh = 240 } }
      info.stack = st
      var maxH = Math.max(96, sh - 6)
      var plan = buildPlan(info, font, maxH)
      var sc = Number(plan.scale) || 1
      var pos = placeCard(ex, ey, CARD_W * sc, plan.h * sc, sw, sh)
      // 바닐라 툴팁은 그리지 않는다 (그리든 안 그리든 먼저 취소해야 한다)
      try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (e11) {}
      if (DEFER) {
        // 그릴 내용만 담고, 실제 그리기는 ScreenEvent$Render$Post(lowest) 에서.
        // PENDING 이 이미 있어도(지난 프레임 잔재·같은 프레임 두 번째 Pre) 최신 것으로
        // 덮어쓴다. 예전처럼 여기서 바로 그리면 JEI·장신구 패널 아래로 깔리고,
        // 잔재가 남을 때마다 한 프레임씩 번갈아 그렇게 됐다.
        if (PENDING && PENDING.at && Date.now() - PENDING.at > 100) {
          // 오래 남은 잔재가 연속되면 Post 가 아예 안 오는 환경이다 — 미루기를 끄고 바로 그린다
          PENDING_STALE++
          if (PENDING_STALE >= 3) {
            DEFER = false
            PENDING = null
            console.error('[Tooltip] ScreenEvent$Render$Post 가 오지 않아 카드를 바로 그립니다')
          }
        } else if (!PENDING) {
          PENDING_STALE = 0
        }
        if (DEFER) {
          PENDING = { info: info, plan: plan, pos: pos, font: font, at: Date.now() }
          return
        }
      }
      renderCardNow(g, font, info, plan, pos)
    }))
  } catch (eRT) {
    console.error('[Tooltip] RenderTooltipEvent$Pre 등록 실패: ' + eRT)
  }

  // QA·다른 스크립트가 읽을 수 있는 참조 (기존 global.ForgeShared 객체의 속성만 채운다 — 새 global 키 아님)
  try {
    if (typeof global !== 'undefined' && global && global.ForgeShared) {
      global.ForgeShared.tooltipDebug = {
        weaponInfoOf: weaponInfoOf,
        rrpgStatsOf: rrpgStatsOf,
        armorInfoOf: armorInfoOf,
        levelRowOf: levelRowOf,
        rowsOf: rowsOf,
        subtitleOf: subtitleOf,
        shouldDropLine: shouldDropLine,
        extrasOf: extrasOf,
        compareBlockOf: compareBlockOf,
        wrapText: wrapText,
        infoOf: infoOf,
        gradeIds: GRADE_IDS
      }
    }
  } catch (eBridge) {}

  console.info('[Tooltip] 등급별 RPG 툴팁 카드 v1 준비 완료 — 등급 ' + GRADE_IDS.length + '종 · ' +
    '텍스처는 처음 그릴 때 확인합니다 (없으면 테두리 없이 그립니다)')
})()
