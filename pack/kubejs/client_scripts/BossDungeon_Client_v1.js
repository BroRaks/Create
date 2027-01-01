// kubejs/client_scripts/BossDungeon_Client_v1.js
// 🏰 「보스 던전」 입장 UI — 베이지 & 올리브 (v1 · 2026-12-24)
//
//   늪지 보스 입구 포탈(500,38) 밟기/우클릭 또는 /RRPG보스 → 서버가 rpg:boss_dungeon 상태를 보내면
//   이 화면이 뜬다. 입장하기 → rpg:boss_dungeon_act { act:'enter', diff } → 서버가
//   락·레벨·일일 횟수·입장료(자체 지갑)를 검사·차감한 뒤 kubejs:rrpg_boss 아레나로 보낸다.
//
//   구성 (설계 440 x 250 · 화면에 맞게 스케일)
//     헤더      '보스 던전' (올리브 장식선)
//     히어로    균사체 공포 기사왕 일러스트(hero_dreadknight.png) + 이름 · 입장 레벨 · 균사체 심장부
//               최소 전투력 / 권장 전투력 · 난이도 탭 [쉬움] [보통] [어려움] · 내 전투력
//     보상      선택한 난이도의 보상 아이콘 목록 + 남은 횟수(일일) · 파티 인원
//     잠금 띠   다른 파티가 진행 중이면 '진행 중 (입장 불가) · 남은 시간 mm:ss' + 입장 버튼 비활성
//     하단 바   [닫기] [파티 찾기] · 소지금 (원) | 입장료 (원) · [입장하기 / 입장료 부족 / 진행 중 …]
//
//   ※ 텍스처: kubejs:textures/gui/boss_dungeon/*.png (없으면 fill 폴백)
//   ⏳ 2027-01-01 (추가 22번 · 버튼 안 통합) — 보스 재도전 쿨타임 카운트다운: 서버 rpg:boss_dungeon 의 cooldownMs(남은 ms) · cooldown(초) · cooldownTotalMs 를 받아
//      쿨타임 동안 비활성 입장 버튼([재정비 중] 회색 버튼) 안 자체에 모래시계 아이콘 + '재정비 중 · 42초 / 1분 00초' + 하단 안쪽 2px 남은 비율 막대를 그린다(버튼 위 별도 배너 없음).
//      히어로 아래 띠에도 '재정비 중 · 42초 뒤 다시 도전할 수 있습니다' 를 실시간 갱신 · 0초가 되면 refresh 1회로 서버와 해제 시각을 맞춘다.
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음.
(function () {
  var TAG = '[보스던전UI] '
  var S = (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null
  var CH_UI = 'rpg:boss_dungeon'
  var CH_ACT = 'rpg:boss_dungeon_act'

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }
  var McScreen = null
  try { McScreen = Java.loadClass('net.minecraft.client.gui.screens.Screen') } catch (e1) { McScreen = null }
  if (!McScreen) { console.error(TAG + 'Screen 클래스를 읽지 못했습니다.'); return }
  var McSoundEvents = null
  try { McSoundEvents = Java.loadClass('net.minecraft.sounds.SoundEvents') } catch (e3) { McSoundEvents = null }
  var McSimpleSound = null
  try { McSimpleSound = Java.loadClass('net.minecraft.client.resources.sounds.SimpleSoundInstance') } catch (e4) { McSimpleSound = null }
  var McMinecraft = null
  try { McMinecraft = Java.loadClass('net.minecraft.client.Minecraft') } catch (e5) { McMinecraft = null }

  // ══════════════════════════════════════════════════════════════
  // 0. 배치 — 설계 440 x 250
  // ══════════════════════════════════════════════════════════════
  var W = 440
  var H = 250
  // 2026-12-24 형락님: 전체 패널을 약 75~80% 로 컴팩트 축소 (여백 깔끔 · pose.scale 하나로 글씨·버튼·클릭 히트박스가 같은 비율)
  var SCALE_COMPACT = 0.78
  var HDR = { y: 8, titleScale: 1.25 }
  var HERO = { x: 14, y: 24, w: 256, h: 166 }
  var REW = { x: 278, y: 24, w: 148, h: 166 }
  var TAB = { x: 208, y: 30, w: 56, h: 18, gap: 3 }
  var STATS = { x: 22, y: 122, w: 116, h: 34 }
  var MYPOW = { x: 22, y: 177 }   // 히어로 일러스트 왼쪽 아래 띠 안 (하단 바·잠금 띠와 겹치지 않게)
  var SLOTS = { x: 286, y: 50, cell: 32, size: 28, cols: 4, rows: 2 }
  var LOCK = { x: 14, y: 152, w: 256, h: 24 }
  var B_CLOSE = { x: 14, y: 204, w: 52, h: 24 }
  var B_PARTY = { x: 70, y: 204, w: 66, h: 24 }
  var B_ENTER = { x: 330, y: 200, w: 96, h: 32 }   // ⏳ 재도전 쿨타임 카운트다운은 이 버튼 안 자체에 그린다 (추가 22번 · 버튼 안 통합)
  var B_REC = { x: 206, y: 174, w: 56, h: 14 }   // 🏆 보스 처치 기록판(5번 · 2027-01-01) — 히어로 아래 띠 오른쪽 [기록] 버튼
  var B_BOARD = { x: 146, y: 174, w: 56, h: 14 } // 🤝 보스 파티 모집 게시판(2번 · 2027-01-01) — [기록] 왼쪽 [파티 모집] 버튼
  var FOOT = { y: 228 }

  // ══════════════════════════════════════════════════════════════
  // 1. 팔레트 — 베이지 & 올리브
  // ══════════════════════════════════════════════════════════════
  var C = {
    ink: (0xFF2E2A22 | 0), inkSoft: (0xFF57503F | 0), inkFaint: (0xFF7A7260 | 0),
    cream: (0xFFFFF6E0 | 0), creamDim: (0xFFE7DCBC | 0),
    paperHi: (0xFFF3ECD8 | 0), paperDk: (0xFFDFD3B6 | 0),
    edge: (0xFF4A4232 | 0), edgeSoft: (0xFF7A715C | 0),
    olive: (0xFF5E683E | 0), oliveDk: (0xFF424A2C | 0), oliveLt: (0xFFB9C08C | 0),
    gold: (0xFFF2DE8A | 0), goldDk: (0xFFC4AA56 | 0),
    green: (0xFF4FA65A | 0), greenLt: (0xFF9BE37A | 0),
    red: (0xFFA1453C | 0), redLt: (0xFFFF6B6B | 0),
    dark: (0xB816120C | 0), darker: (0xE014100C | 0),
    white: (0xFFFFFFFF | 0), offwhite: (0xFFF4F1EA | 0),
    inkStrong: (0xFF1A1610 | 0), redDeep: (0xFF8A2A22 | 0),
    shadow: (0x66000000 | 0), hiLine: (0x66FFF6E0 | 0)
  }

  // ══════════════════════════════════════════════════════════════
  // 2. 텍스처 — kubejs:textures/gui/boss_dungeon
  // ══════════════════════════════════════════════════════════════
  var GT = 'kubejs:textures/gui/boss_dungeon/'
  var TEX = {
    window: GT + 'window.png', hero: GT + 'hero_dreadknight.png',
    btn: GT + 'btn.png', btnHover: GT + 'btn_hover.png', btnDisabled: GT + 'btn_disabled.png',
    btnPrimary: GT + 'btn_primary.png', btnPrimaryHover: GT + 'btn_primary_hover.png',
    tabOn: GT + 'tab_on.png', tabOff: GT + 'tab_off.png', tabHover: GT + 'tab_hover.png',
    slot: GT + 'slot.png', pill: GT + 'pill.png', bar: GT + 'bar.png'
  }
  var TEX_SIZE = {
    window: [96, 96], hero: [762, 504], btn: [48, 48], btnHover: [48, 48], btnDisabled: [48, 48],
    btnPrimary: [48, 48], btnPrimaryHover: [48, 48], tabOn: [48, 48], tabOff: [48, 48], tabHover: [48, 48],
    slot: [32, 32], pill: [32, 32], bar: [48, 48]
  }
  var TX = { tried: false, map: {} }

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
      if (!rm) { TX.tried = false; return }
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
  function txBlit(g, key, dx, dy, dw, dh, u, v, sw, sh) {
    if (!TX.tried) txInit()
    var rl = TX.map[key]
    var sz = TEX_SIZE[key]
    if (!rl || !sz) return false
    dx = Math.round(dx); dy = Math.round(dy); dw = Math.round(dw); dh = Math.round(dh)
    if (dw <= 0 || dh <= 0 || sw <= 0 || sh <= 0) return true
    try { g.blit(rl, dx, dy, dw, dh, u, v, sw, sh, sz[0], sz[1]); return true } catch (e) { delete TX.map[key]; return false }
  }
  function txSprite(g, key, x, y, w, h) {
    var sz = TEX_SIZE[key]
    if (!sz) return false
    return txBlit(g, key, x, y, w, h, 0, 0, sz[0], sz[1])
  }
  // 9조각 — window (모서리 14 · 변 16)
  function txWindow(g, x, y, w, h) {
    var c = 14, e = 16
    var sz = TEX_SIZE.window
    x = Math.round(x); y = Math.round(y); w = Math.round(w); h = Math.round(h)
    if (!TX.map.window) { if (!TX.tried) txInit() }
    if (!TX.map.window) return false
    var mw = w - 2 * c, mh = h - 2 * c
    if (!txBlit(g, 'window', x, y, c, c, 0, 0, c, c)) return false
    if (!txBlit(g, 'window', x + w - c, y, c, c, c + e, 0, c, c)) return false
    if (!txBlit(g, 'window', x, y + h - c, c, c, 0, c + e, c, c)) return false
    if (!txBlit(g, 'window', x + w - c, y + h - c, c, c, c + e, c + e, c, c)) return false
    if (!txBlit(g, 'window', x + c, y, mw, c, c, 0, e, c)) return false
    if (!txBlit(g, 'window', x + c, y + h - c, mw, c, c, c + e, e, c)) return false
    if (!txBlit(g, 'window', x, y + c, c, mh, 0, c, c, e)) return false
    if (!txBlit(g, 'window', x + w - c, y + c, c, mh, c + e, c, c, e)) return false
    if (!txBlit(g, 'window', x + c, y + c, mw, mh, c, c, e, e)) return false
    return true
  }

  // ══════════════════════════════════════════════════════════════
  // 3. 그리기 기본
  // ══════════════════════════════════════════════════════════════
  function fillRect(g, x, y, w, h, col) {
    if (w <= 0 || h <= 0) return
    try { g.fill(Math.round(x), Math.round(y), Math.round(x + w), Math.round(y + h), (col | 0)) } catch (e) {}
  }
  function boxBorder(g, x, y, w, h, col) {
    fillRect(g, x, y, w, 1, col)
    fillRect(g, x, y + h - 1, w, 1, col)
    fillRect(g, x, y, 1, h, col)
    fillRect(g, x + w - 1, y, 1, h, col)
  }
  function roundRect(g, x, y, w, h, r, body, edge) {
    if (w <= 0 || h <= 0) return
    fillRect(g, x + r, y, w - r * 2, h, body)
    fillRect(g, x, y + r, r, h - r * 2, body)
    fillRect(g, x + w - r, y + r, r, h - r * 2, body)
    if (edge === undefined || edge === null) return
    fillRect(g, x + r, y, w - r * 2, 1, edge)
    fillRect(g, x + r, y + h - 1, w - r * 2, 1, edge)
    fillRect(g, x, y + r, 1, h - r * 2, edge)
    fillRect(g, x + w - 1, y + r, 1, h - r * 2, edge)
  }
  var DRAW_STR_SIG = 'drawString(net.minecraft.client.gui.Font,java.lang.String,int,int,int,boolean)'
  function drawStr(g, font, text, x, y, color, shadow) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return
    var x0 = Math.round(x), y0 = Math.round(y), c = (color | 0), sh = !!shadow
    try {
      if (typeof g[DRAW_STR_SIG] === 'function') { g[DRAW_STR_SIG](font, s, x0, y0, c, sh); return }
    } catch (e1) {}
    try { g.drawString(font, s, x0, y0, c, sh); return } catch (e2) {}
    try { g.drawString(font, s, x0, y0, c) } catch (e3) {}
  }
  function drawStrScaled(g, font, text, x, y, sc, color, shadow) {
    var s = Number(sc)
    if (!s || s === 1) { drawStr(g, font, text, x, y, color, shadow); return }
    try {
      g.pose().pushPose()
      g.pose().translate(Math.round(x), Math.round(y), 0)
      g.pose().scale(s, s, 1)
      drawStr(g, font, text, 0, 0, color, shadow)
      g.pose().popPose()
    } catch (e) { drawStr(g, font, text, x, y, color, shadow) }
  }
  var widthCache = {}
  var widthFont = null
  function textW(font, text, sc) {
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return 0
    if (widthFont !== font) { widthCache = {}; widthFont = font }
    var w = widthCache[s]
    if (w === undefined) {
      try { w = Number(font.width(s)) || 0 } catch (e) { w = s.length * 6 }
      widthCache[s] = w
    }
    return w * (sc || 1)
  }
  function drawCenter(g, font, text, cx, y, sc, color, shadow) {
    drawStrScaled(g, font, text, cx - textW(font, text, sc) / 2, y, sc, color, shadow)
  }
  function drawRight(g, font, text, right, y, sc, color, shadow) {
    drawStrScaled(g, font, text, right - textW(font, text, sc), y, sc, color, shadow)
  }
  function fit(font, text, maxW) {
    var s = String(text === undefined || text === null ? '' : text)
    if (textW(font, s) <= maxW) return s
    var out = s
    while (out.length > 1 && textW(font, out + '…') > maxW) out = out.substring(0, out.length - 1)
    return out + '…'
  }
  function hit(mx, my, x, y, w, h) {
    return mx >= x && mx < x + w && my >= y && my < y + h
  }
  function sound(name, pitch) {
    try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.cli && typeof ra.cli.playUi === 'function') return ra.cli.playUi(name, pitch) } catch (eRa) {}   // 🔊 18번 사운드 믹서: UI 배율(0~100%) 곱해 재생 — 실패/음소거 시 아래 원래 경로
    try {
      var ev = McSoundEvents ? McSoundEvents[name] : null
      if (ev && typeof ev.value === 'function') ev = ev.value()
      if (!ev) return
      mc.getSoundManager().play(McSimpleSound.forUI(ev, pitch || 1.0))
    } catch (e) {}
  }
  function drawItemScaled(g, stk, cx, cy, scale) {
    if (!stk) return
    var half = 8 * scale
    var pushed = false
    try {
      g.pose().pushPose()
      pushed = true
      g.pose().translate(cx - half, cy - half, 0)
      g.pose().scale(scale, scale, 1)
      g.renderItem(stk, 0, 0)
    } catch (e) {
    } finally {
      if (pushed) { try { g.pose().popPose() } catch (e2) {} }
    }
  }
  function stackOf(id) {
    try {
      var TA = null
      try { TA = global.TradeAuction } catch (e0) { TA = null }
      if (TA && typeof TA.makeDisplayStack === 'function') {
        var mci = McMinecraft ? McMinecraft.getInstance() : null
        var ra = (mci && mci.level) ? mci.level.registryAccess() : null
        var st = TA.makeDisplayStack(String(id), 1, '', ra)
        if (st) return st
      }
    } catch (e1) {}
    try { return Item.of(String(id)) } catch (e2) {}
    return null
  }
  function wonFmt(n) {
    var v = Math.floor(Number(n) || 0)
    var s = String(Math.abs(v))
    var out = ''
    var cnt = 0
    var i
    for (i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return (v < 0 ? '-' : '') + out
  }
  function fmtTime(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0))
    var m = Math.floor(s / 60), r = s % 60
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r
  }

  // ══════════════════════════════════════════════════════════════
  // 4. 상태 · 패킷 해석
  // ══════════════════════════════════════════════════════════════
  var st = {
    open: false, busy: false, busyAt: 0,
    bossName: '균사체 공포 기사왕', bossSub: '균사체 심장부', levelReq: 15,
    diff: 'easy', diffName: '쉬움', fee: 0,
    minPower: 3500, recPower: 4500, myPower: 0, myLevel: 1, gold: 0,
    dailyLimit: 2, dailyUsed: 0, dailyLeft: 2, partySize: 1,
    locked: 0, lockMine: 0, lockOwner: '', lockRemain: 0, lockAt: 0,
    canEnter: 0, reason: 'ok',
    cooldown: 0, cooldownMs: 0, cooldownTotalMs: 60000, cdAt: 0, cdRefreshSent: 0,
    diffList: [], rewards: [], rewardsRaw: '', diffListRaw: ''
  }
  var LAY = { k: 1, ox: 0, oy: 0 }
  var currentScreen = null
  var clickPool = []
  var lastMouse = { x: -1, y: -1 }
  var stackCache = {}

  function dStr(d, key, defVal) {
    if (!d) return defVal === undefined ? '' : defVal
    try { if (typeof d.getString === 'function') { var v = String(d.getString(key) || ''); if (v) return v } } catch (e1) {}
    try { var t = d[key]; if (t !== undefined && t !== null) return String(t) } catch (e2) {}
    return defVal === undefined ? '' : defVal
  }
  function dNum(d, key, defVal) {
    if (!d) return defVal
    try {
      if (typeof d.getDouble === 'function' && (typeof d.contains !== 'function' || d.contains(key))) {
        var n = Number(d.getDouble(key)); if (isFinite(n)) return n
      }
    } catch (e1) {}
    try { var n2 = Number(d[key]); if (isFinite(n2)) return n2 } catch (e2) {}
    return defVal
  }
  // 'id~name~min~max~chance;...' → [{id,name,min,max,chance}]
  function parseRewards(raw) {
    var out = []
    var s = String(raw || '')
    if (!s) return out
    var rows = s.split(';')
    for (var i = 0; i < rows.length; i++) {
      var p = String(rows[i] || '').split('~')
      if (p.length < 5) continue
      out.push({ id: p[0], name: p[1], min: Number(p[2]) || 1, max: Number(p[3]) || 1, chance: Number(p[4]) })
    }
    return out
  }
  // 'normal~보통~31000|hard~어려움~45000' → [{id,name,fee}]
  function parseDiffs(raw) {
    var out = []
    var s = String(raw || '')
    if (!s) return out
    var rows = s.split('|')
    for (var i = 0; i < rows.length; i++) {
      var p = String(rows[i] || '').split('~')
      if (p.length < 3) continue
      out.push({ id: p[0], name: p[1], fee: Number(p[2]) || 0 })
    }
    return out
  }
  function applyState(d) {
    var act = dStr(d, 'act', '')
    if (act === 'close') { st.open = false; closeScreenNow(true); return false }
    st.bossName = dStr(d, 'bossName', st.bossName)
    st.bossSub = dStr(d, 'bossSub', st.bossSub)
    st.levelReq = dNum(d, 'levelReq', st.levelReq)
    st.diff = dStr(d, 'diff', st.diff) || 'easy'
    st.diffName = dStr(d, 'diffName', st.diffName)
    st.fee = dNum(d, 'fee', st.fee)
    st.minPower = dNum(d, 'minPower', st.minPower)
    st.recPower = dNum(d, 'recPower', st.recPower)
    st.myPower = dNum(d, 'myPower', 0)
    st.myLevel = dNum(d, 'myLevel', 1)
    st.gold = dNum(d, 'gold', 0)
    st.dailyLimit = dNum(d, 'dailyLimit', 2)
    st.dailyUsed = dNum(d, 'dailyUsed', 0)
    st.dailyLeft = dNum(d, 'dailyLeft', Math.max(0, st.dailyLimit - st.dailyUsed))
    st.partySize = dNum(d, 'partySize', 1)
    st.locked = dNum(d, 'locked', 0) ? 1 : 0
    st.lockMine = dNum(d, 'lockMine', 0) ? 1 : 0
    st.lockOwner = dStr(d, 'lockOwner', '')
    st.lockRemain = dNum(d, 'lockRemain', 0)
    st.lockAt = Date.now()
    st.canEnter = dNum(d, 'canEnter', 0) ? 1 : 0
    st.reason = dStr(d, 'reason', 'ok') || 'ok'
    // ⏳ 재도전 쿨타임 — 서버가 보낸 남은 ms 를 받은 시각(cdAt)에 앵커한다 (cooldownMs 없으면 cooldown 초 ×1000 폴백)
    st.cooldown = dNum(d, 'cooldown', 0)
    var cdMsIn = dNum(d, 'cooldownMs', -1)
    st.cooldownMs = (cdMsIn >= 0) ? cdMsIn : Math.max(0, st.cooldown * 1000)
    st.cooldownTotalMs = dNum(d, 'cooldownTotalMs', st.cooldownTotalMs)
    if (!(st.cooldownTotalMs > 0)) st.cooldownTotalMs = 60000
    st.cdAt = Date.now()
    st.cdRefreshSent = 0
    st.rewardsRaw = dStr(d, 'rewards', '')
    st.diffListRaw = dStr(d, 'diffList', '')
    st.rewards = parseRewards(st.rewardsRaw)
    st.diffList = parseDiffs(st.diffListRaw)
    st.open = true
    st.busy = false
    st.busyAt = 0
    if (McScreen) openScreen()
    return true
  }
  // 남은 시간(mm:ss) — 서버 상태 수신 시각부터 로컬 카운트다운
  function lockRemainNow(now) {
    if (!st.locked) return 0
    var t0 = (now === undefined) ? Date.now() : now
    var el = Math.max(0, Math.floor((t0 - st.lockAt) / 1000))
    return Math.max(0, st.lockRemain - el)
  }
  function lockText(now) {
    if (!st.locked) return ''
    var rem = lockRemainNow(now)
    if (st.lockMine) return '진행 중 · 남은 시간 ' + fmtTime(rem) + ' — 같은 파티 합류 가능'
    return '진행 중 (입장 불가) · 남은 시간 ' + fmtTime(rem)
  }
  // ⏳ 2027-01-01 (추가 22번) — 보스 재도전 쿨타임 실시간 카운트다운 (서버 cooldownMs 앵커 → 로컬 1초 단위 감소)
  function cdRemainMs(now) {
    if (!(st.cooldownMs > 0)) return 0
    var t0 = (now === undefined) ? Date.now() : now
    var rem = st.cooldownMs - Math.max(0, t0 - st.cdAt)
    return rem > 0 ? rem : 0
  }
  function fmtCd(ms) {
    var s = Math.max(0, Math.ceil((Number(ms) || 0) / 1000))
    if (s <= 0) return ''
    if (s >= 60) {
      var m = Math.floor(s / 60), r = s % 60
      return m + '분 ' + (r < 10 ? '0' : '') + r + '초'
    }
    return s + '초'
  }
  // 버튼 안 카운트다운 문구 — '재정비 중 · 42초' / '재정비 중 · 1분 00초'
  function cdButtonText(now) {
    var rem = cdRemainMs(now)
    if (!(rem > 0)) return ''
    return '재정비 중 · ' + fmtCd(rem)
  }
  function cdStripText(now) {
    var rem = cdRemainMs(now)
    if (!(rem > 0)) return ''
    return '재정비 중 · ' + fmtCd(rem) + ' 뒤 다시 도전할 수 있습니다'
  }
  // 하단 입장 버튼 라벨
  function enterLabel(now) {
    if (st.locked && !st.lockMine) return '진행 중'
    if (st.reason === 'fee') return '입장료 부족'
    if (st.reason === 'level') return '레벨 부족'
    if (st.reason === 'daily') return '횟수 소진'
    if (st.reason === 'cooldown' || cdRemainMs(now) > 0) return '재정비 중'
    if (st.reason === 'dim') return '입장 불가'
    if (st.busy) return '입장 중…'
    return st.locked && st.lockMine ? '합류하기' : '입장하기'
  }
  function canPressEnter(now) {
    return !!st.open && !st.busy && !!st.canEnter && !(st.locked && !st.lockMine) && cdRemainMs(now) <= 0
  }
  // ⏳ 재정비 쿨타임이 입장 버튼을 잠근 주된 이유일 때만 버튼 안 카운트다운을 그린다 (진행 중·레벨 부족 등 다른 사유가 먼저면 그 라벨 유지)
  function cdButtonActive(now) {
    return cdRemainMs(now) > 0 && enterLabel(now) === '재정비 중'
  }
  function myPowerColor() {
    if (st.myPower >= st.recPower) return C.greenLt
    if (st.myPower >= st.minPower) return C.gold
    return C.redLt
  }
  function sendAct(payload) {
    try { mc.player.sendData(CH_ACT, payload); return true } catch (e0) {}
    try { if (typeof mc.player === 'object') { mc.player.sendData(CH_ACT, payload); return true } } catch (e1) {}
    return false
  }

  // ══════════════════════════════════════════════════════════════
  // 5. 버튼 · 클릭 처리
  // ══════════════════════════════════════════════════════════════
  function drawBtn(g, font, x, y, w, h, label, hover, disabled, primary, scale) {
    var sc = scale || 0.95
    var key = primary ? (disabled ? 'btnDisabled' : (hover ? 'btnPrimaryHover' : 'btnPrimary')) : (disabled ? 'btnDisabled' : (hover ? 'btnHover' : 'btn'))
    if (!txSprite(g, key, x, y, w, h)) {
      var body = primary ? (disabled ? 0xFF9AA07E : (hover ? 0xFF6C7848 : C.olive)) : (disabled ? 0xFFC6BDA8 : (hover ? 0xFFE6DCC4 : 0xFFD3C7AC))
      roundRect(g, x, y, w, h, 4, body | 0, disabled ? C.edgeSoft : C.edge)
    }
    var tc = primary ? (disabled ? 0xFF6A6656 : C.cream) : (disabled ? C.inkFaint : C.ink)
    var tw = textW(font, label, sc)
    var ty = y + Math.round((h - 8 * sc) / 2)
    drawStrScaled(g, font, label, x + Math.round((w - tw) / 2), ty, sc, tc, false)
  }

  function handleClick(kind, arg) {
    if (kind === 'close') { closeAll(); return }
    if (kind === 'board') {
      // 🤝 보스 파티 모집 게시판(2번 · 2027-01-01) — 보던 난이도 탭을 폼 기본값으로 이어서 연다 (보스는 균사체 포자 군주 = 'spore')
      sound('UI_BUTTON_CLICK', 1.1)
      try {
        var pbApi = (S && S.partyBoard && typeof S.partyBoard.open === 'function') ? S.partyBoard : null
        if (pbApi) { pbApi.open('spore', st.diff); return }
      } catch (eBoard) {}
      return
    }
    if (kind === 'record') {
      // 🏆 보스 처치 기록판(5번) — 보던 난이도 탭을 그대로 이어서 연다 (보스는 균사체 포자 군주 = 'spore')
      sound('UI_BUTTON_CLICK', 1.1)
      try {
        var recApi = (S && S.record && typeof S.record.open === 'function') ? S.record : null
        if (recApi) { recApi.open('spore', st.diff); return }
      } catch (eRec) {}
      return
    }
    if (kind === 'party') {
      closeAll()
      try {
        var ps = global.PartyShared
        var pc = ps ? ps.cli : null
        if (pc && typeof pc.requestOpen === 'function' && pc.requestOpen()) return
      } catch (e4) {}
      try { mc.player.connection.sendCommand('파티') } catch (e5) {
        try { mc.player.connection.sendUnsignedCommand('파티') } catch (e6) {}
      }
      return
    }
    if (kind === 'diff') {
      if (!arg || arg === st.diff) return
      sound('UI_BUTTON_CLICK', 1.1)
      st.diff = arg
      sendAct({ act: 'refresh', diff: arg })
      return
    }
    if (kind === 'enter') {
      if (!canPressEnter()) {
        if (st.reason === 'fee' || st.reason === 'cooldown' || cdRemainMs() > 0) sound('VILLAGER_NO', 0.9)
        return
      }
      sound('UI_BUTTON_CLICK', 1.0)
      st.busy = true
      st.busyAt = Date.now()
      sendAct({ act: 'enter', diff: st.diff })
      return
    }
  }
  function closeAll() {
    sendAct({ act: 'close' })
    st.open = false
    closeScreenNow(false)
  }
  function closeScreenNow(skipSend) {
    try { mc.setScreen(null) } catch (e0) {}
    currentScreen = null
  }

  // ══════════════════════════════════════════════════════════════
  // 6. 레이아웃 — 화면에 맞게 스케일
  // ══════════════════════════════════════════════════════════════
  function layout(w, h) {
    var sw = Number(w) || 480, sh = Number(h) || 270
    var k = Math.min(sw * 0.94 / W, sh * 0.94 / H) * SCALE_COMPACT
    if (!(k > 0)) k = 1
    if (k > 2.2) k = 2.2
    LAY.k = k
    LAY.ox = Math.round((sw - W * k) / 2)
    LAY.oy = Math.round((sh - H * k) / 2)
    return LAY
  }

  // ══════════════════════════════════════════════════════════════
  // 7. 그리기
  // ══════════════════════════════════════════════════════════════
  function drawBackdrop(g) {
    fillRect(g, -4, -4, W + 8, H + 8, (0x99000000 | 0))
  }
  function drawWindow(g) {
    if (!txWindow(g, 0, 0, W, H)) {
      fillRect(g, 0, 0, W, H, C.paperHi)
      boxBorder(g, 0, 0, W, H, C.edge)
      boxBorder(g, 4, 4, W - 8, H - 8, C.edgeSoft)
    }
  }
  function drawHeader(g, font) {
    var cx = W / 2
    drawCenter(g, font, '보스 던전', cx, HDR.y, HDR.titleScale, C.oliveDk, false)
    var tw = textW(font, '보스 던전', HDR.titleScale)
    var lineY = Math.round(HDR.y + 8)
    fillRect(g, 18, lineY, Math.round(cx - tw / 2 - 16 - 18), 1, C.edgeSoft)
    fillRect(g, Math.round(cx + tw / 2 + 16), lineY, Math.round(W - 18 - (cx + tw / 2 + 16)), 1, C.edgeSoft)
    // 좌우 올리브 마름모
    fillRect(g, 14, lineY - 1, 3, 3, C.olive)
    fillRect(g, W - 17, lineY - 1, 3, 3, C.olive)
  }
  function drawHero(g, font, mx, my) {
    var hx = HERO.x, hy = HERO.y, hw = HERO.w, hh = HERO.h
    if (!txSprite(g, 'hero', hx, hy, hw, hh)) {
      fillRect(g, hx, hy, hw, hh, 0xFF2A2238)
    }
    // 테두리
    boxBorder(g, hx - 1, hy - 1, hw + 2, hh + 2, C.edge)
    boxBorder(g, hx, hy, hw, hh, C.goldDk)
    // 아래쪽 어두운 그라디언트(가독성) — 단색 반투명 띠 3단
    fillRect(g, hx + 1, hy + hh - 18, hw - 2, 17, 0x66140F0A)
    fillRect(g, hx + 1, hy, 148, 44, 0x55140F0A)
    // 이름 · 입장 레벨 · 장소
    drawStrScaled(g, font, st.bossName, hx + 8, hy + 7, 1.35, C.cream, true)
    var lvTxt = '입장 레벨 : ' + st.levelReq
    var lvCol = (st.myLevel >= st.levelReq) ? C.creamDim : C.redLt
    drawStrScaled(g, font, lvTxt, hx + 9, hy + 25, 0.9, lvCol, true)
    drawStrScaled(g, font, st.bossSub, hx + 9, hy + 36, 0.9, 0xFFE2D2A6 | 0, true)
    // 난이도 탭 (세로 배치)
    var i, dy, hovered, key, tc
    for (i = 0; i < st.diffList.length; i++) {
      dy = TAB.y + i * (TAB.h + TAB.gap)
      hovered = hit(mx, my, TAB.x, dy, TAB.w, TAB.h)
      if (st.diffList[i].id === st.diff) key = 'tabOn'
      else key = hovered ? 'tabHover' : 'tabOff'
      if (!txSprite(g, key, TAB.x, dy, TAB.w, TAB.h)) {
        roundRect(g, TAB.x, dy, TAB.w, TAB.h, 3, st.diffList[i].id === st.diff ? C.gold : C.paperDk, C.edgeSoft)
      }
      tc = st.diffList[i].id === st.diff ? C.ink : C.inkSoft
      drawCenter(g, font, st.diffList[i].name, TAB.x + TAB.w / 2, dy + 5, 0.85, tc, false)
      clickPool.push({ x: TAB.x, y: dy, w: TAB.w, h: TAB.h, kind: 'diff', arg: st.diffList[i].id })
    }
    // 최소 / 권장 전투력 칩
    var sx = STATS.x, sy = STATS.y, sw = STATS.w, sh = STATS.h
    if (!txSprite(g, 'pill', sx, sy, sw, sh)) roundRect(g, sx, sy, sw, sh, 4, C.dark, 0x55E0D2AA)
    drawStrScaled(g, font, '최소 전투력', sx + 6, sy + 5, 0.8, C.creamDim, false)
    drawRight(g, font, wonFmt(st.minPower), sx + sw - 6, sy + 5, 0.85, C.white, false)
    drawStrScaled(g, font, '권장 전투력', sx + 6, sy + 18, 0.8, C.creamDim, false)
    drawRight(g, font, wonFmt(st.recPower), sx + sw - 6, sy + 18, 0.85, C.gold, false)
    // 내 전투력 (히어로 일러스트 아래 띠 · 어두운 배경 위 밝은 글자)
    drawStrScaled(g, font, '내 전투력', MYPOW.x, MYPOW.y, 0.9, C.creamDim, true)
    drawStrScaled(g, font, wonFmt(st.myPower), MYPOW.x + 52, MYPOW.y - 1, 1.05, myPowerColor(), true)
    // 🏆 보스 처치 기록판(추가 10종 중 5번 · 2027-01-01) — 히어로 아래 띠 오른쪽 [기록] 버튼 → RpgBossRecord_Client_v1.js 화면
    //   (기존 히어로 띠의 남는 오른쪽 자리 · 보스 던전 배치·다른 버튼 무변경)
    var recHov = hit(mx, my, B_REC.x, B_REC.y, B_REC.w, B_REC.h)
    roundRect(g, B_REC.x, B_REC.y, B_REC.w, B_REC.h, 3, recHov ? (0xF0332A12 | 0) : (0xCC140F0A | 0), recHov ? C.gold : C.goldDk)
    drawCenter(g, font, '기록', B_REC.x + B_REC.w / 2, B_REC.y + 4, 0.8, recHov ? C.cream : C.gold, false)
    clickPool.push({ x: B_REC.x, y: B_REC.y, w: B_REC.w, h: B_REC.h, kind: 'record' })
    // 🤝 보스 파티 모집 게시판(추가 10종 중 2번 · 2027-01-01) — [기록] 왼쪽 [파티 모집] 버튼 → RpgBossPartyBoard_Client_v1.js 화면
    var brdHov = hit(mx, my, B_BOARD.x, B_BOARD.y, B_BOARD.w, B_BOARD.h)
    roundRect(g, B_BOARD.x, B_BOARD.y, B_BOARD.w, B_BOARD.h, 3, brdHov ? (0xF0332A12 | 0) : (0xCC140F0A | 0), brdHov ? C.gold : C.goldDk)
    drawCenter(g, font, '파티 모집', B_BOARD.x + B_BOARD.w / 2, B_BOARD.y + 4, 0.8, brdHov ? C.cream : C.gold, false)
    clickPool.push({ x: B_BOARD.x, y: B_BOARD.y, w: B_BOARD.w, h: B_BOARD.h, kind: 'board' })
  }
  function drawRewards(g, font, mx, my) {
    var rx = REW.x, ry = REW.y, rw = REW.w, rh = REW.h
    fillRect(g, rx, ry, rw, rh, 0xF2EFE6CF | 0)
    boxBorder(g, rx, ry, rw, rh, C.edgeSoft)
    // 난이도 이름 탭
    var tw2 = 44
    if (!txSprite(g, 'tabOn', rx + 6, ry + 5, tw2, 15)) roundRect(g, rx + 6, ry + 5, tw2, 15, 3, C.gold, C.goldDk)
    drawCenter(g, font, st.diffName, rx + 6 + tw2 / 2, ry + 9, 0.8, C.ink, false)
    drawRight(g, font, '일일 ' + st.dailyUsed + '/' + st.dailyLimit, rx + rw - 7, ry + 9, 0.75, C.inkSoft, false)
    fillRect(g, rx + 6, ry + 23, rw - 12, 1, C.edgeSoft)
    // 보상 아이콘 그리드
    var s = SLOTS
    var list = st.rewards
    var i, col, row, x, y, r, hov
    var tipDraw = null   // 2026-12-24: 툴팁은 모든 아이콘을 다 그린 뒤 최상단(z +400)에 한 번에 그린다 (아랫줄 아이콘에 가려지던 Z-레이어 버그)
    for (i = 0; i < list.length && i < s.cols * s.rows; i++) {
      r = list[i]
      col = i % s.cols
      row = Math.floor(i / s.cols)
      x = s.x + col * s.cell
      y = s.y + row * s.cell
      if (!txSprite(g, 'slot', x, y, s.size, s.size)) {
        fillRect(g, x, y, s.size, s.size, C.paperDk)
        boxBorder(g, x, y, s.size, s.size, C.edgeSoft)
      }
      hov = hit(mx, my, x, y, s.size, s.size)
      if (hov) boxBorder(g, x, y, s.size, s.size, C.olive)
      var stk = stackCache[r.id]
      if (stk === undefined) { stk = stackOf(r.id); stackCache[r.id] = stk || null }
      if (stk) drawItemScaled(g, stk, x + s.size / 2, y + s.size / 2, 1.25)
      if (hov) {
        // 간단 툴팁 내용만 모아 둔다 — 실제 그리기는 루프 밖(최상단)
        var tipName = r.name
        var tipCnt = r.min === r.max ? ('×' + r.min) : ('×' + r.min + '~' + r.max)
        var tipCh = r.chance >= 1 ? '확정' : Math.round(r.chance * 100) + '%'
        var tip = tipName + '  ' + tipCnt + ' · ' + tipCh
        var tw3 = textW(font, tip, 0.8) + 10
        var tx3 = Math.min(rx + rw - tw3 - 2, Math.max(rx + 2, x))
        var ty3 = y + s.size + 2
        tipDraw = { tip: tip, tx: tx3, ty: ty3, tw: tw3 }
      }
    }
    if (tipDraw) {
      var tipZOk = false
      try {
        g.pose().pushPose()
        g.pose().translate(0, 0, 400)
        tipZOk = true
      } catch (eTipZ) {}
      fillRect(g, tipDraw.tx, tipDraw.ty, tipDraw.tw, 13, C.darker)
      boxBorder(g, tipDraw.tx, tipDraw.ty, tipDraw.tw, 13, C.goldDk)
      drawStrScaled(g, font, tipDraw.tip, tipDraw.tx + 5, tipDraw.ty + 3, 0.8, C.cream, false)
      if (tipZOk) { try { g.pose().popPose() } catch (eTipP) {} }
    }
    // 구분선 + 남은 횟수 / 인원
    var by = ry + rh - 20
    fillRect(g, rx + 6, by - 4, rw - 12, 1, C.edgeSoft)
    drawStrScaled(g, font, '남은 횟수', rx + 8, by + 2, 0.8, C.inkSoft, false)
    drawStrScaled(g, font, st.dailyLeft + '/' + st.dailyLimit, rx + 46, by + 1, 0.95, st.dailyLeft > 0 ? C.olive : C.red, false)
    drawRight(g, font, st.partySize + '인', rx + rw - 8, by + 2, 0.85, C.ink, false)
  }
  function drawLockStrip(g, font, now) {
    var cdRem = cdRemainMs(now)
    if (!st.locked && !(cdRem > 0)) return
    var txt = st.locked ? lockText(now) : cdStripText(now)
    var red = st.locked ? !st.lockMine : false
    var x = LOCK.x, y = LOCK.y, w = LOCK.w, h = LOCK.h
    fillRect(g, x, y, w, h, red ? (0xD61E0C10 | 0) : (0xD6141A0C | 0))
    fillRect(g, x, y, 3, h, red ? C.redLt : C.gold)
    fillRect(g, x, y, w, 1, red ? (0xAAFF6B6B | 0) : (0xAAE8D9A0 | 0))
    fillRect(g, x, y + h - 1, w, 1, red ? (0xAAFF6B6B | 0) : (0xAAE8D9A0 | 0))
    var sc = 0.88
    var tw2 = textW(font, txt, sc)
    if (tw2 > w - 13) sc = Math.max(0.6, sc * (w - 13) / tw2)
    drawStrScaled(g, font, txt, x + Math.round((w - textW(font, txt, sc)) / 2), y + Math.round((h - 8 * sc) / 2), sc, red ? 0xFFFFD9D9 | 0 : C.gold, false)
  }
  // ⏳ 2027-01-01 (추가 22번 · 버튼 안 통합) — 입장 버튼 안 카운트다운
  //   쿨타임으로 잠긴 [재정비 중] 비활성 버튼 안 자체에 모래시계(6×7) + '재정비 중 · 42초 / 1분 00초' + 하단 안쪽 2px 남은 비율 막대를 그린다.
  //   버튼 위에 따로 떠 있던 배너 박스는 없앴다 — 버튼 박스(B_ENTER)와 바깥 레이아웃은 그대로.
  function drawEnterButton(g, font, mx, my, now, enabled) {
    var x = B_ENTER.x, y = B_ENTER.y, w = B_ENTER.w, h = B_ENTER.h
    var hov = hit(mx, my, x, y, w, h)
    if (!cdButtonActive(now)) {
      drawBtn(g, font, x, y, w, h, enterLabel(now), hov, !enabled, true, 0.95)
      return
    }
    // 비활성 입장 버튼 몸통(기존 btnDisabled 텍스처/폴백 그대로 · 라벨은 아래에서 직접 그린다)
    drawBtn(g, font, x, y, w, h, '', hov, true, true, 0.95)
    var txt = cdButtonText(now)
    var sc = 0.75
    var maxTextW = w - 8 - 6 - 2   // 좌우 여백 4 · 모래시계 6 · 간격 2
    var tw2 = textW(font, txt, sc)
    if (tw2 > maxTextW) sc = Math.max(0.5, sc * maxTextW / tw2)
    tw2 = textW(font, txt, sc)
    var totalW = 6 + 2 + tw2
    var gx = Math.round(x + (w - totalW) / 2)
    var cy = y + (h - 4) / 2      // 하단 진행 바(2px)를 뺀 버튼 안쪽 세로 중앙
    var gy = Math.round(cy - 3.5)
    // 모래시계 아이콘 (6×7 · 올리브 진한 먹색 — 비활성 베이지 버튼 위에서 또렷하게)
    fillRect(g, gx, gy, 6, 1, C.oliveDk)
    fillRect(g, gx + 1, gy + 1, 4, 1, C.oliveDk)
    fillRect(g, gx + 2, gy + 2, 2, 1, C.oliveDk)
    fillRect(g, gx + 2, gy + 3, 2, 1, C.oliveDk)
    fillRect(g, gx + 1, gy + 4, 4, 1, C.oliveDk)
    fillRect(g, gx, gy + 5, 1, 1, C.oliveDk)
    fillRect(g, gx + 5, gy + 5, 1, 1, C.oliveDk)
    fillRect(g, gx, gy + 6, 6, 1, C.oliveDk)
    // 카운트다운 문구 — 버튼 안 중앙 정렬 (진한 먹색)
    drawStrScaled(g, font, txt, gx + 8, Math.round(cy - (8 * sc) / 2), sc, C.inkStrong, false)
    // 버튼 하단 안쪽 2px 진행 바 — 남은 쿨타임 비율(서버 cooldownTotalMs 대비)만큼 올리브로 채운다
    var total = st.cooldownTotalMs > 0 ? st.cooldownTotalMs : 60000
    var ratio = Math.max(0, Math.min(1, cdRemainMs(now) / total))
    var bx = x + 3, bw = w - 6, by = y + h - 4
    fillRect(g, bx, by, bw, 2, (0x55261E12 | 0))
    var fw = Math.round(bw * ratio)
    if (fw > 0) fillRect(g, bx, by, fw, 2, C.olive)
  }
  function drawBottom(g, font, mx, my, now) {
    // 하단 바 배경 — 불투명한 따뜻한 베이지 띠 (미리보기·인게임 모두 같은 색) 위에 진한 먹색 글씨
    fillRect(g, 12, 196, W - 24, 44, 0xFFE2D8C0 | 0)
    fillRect(g, 12, 196, W - 24, 1, C.edgeSoft)
    // 닫기 · 파티 찾기
    drawBtn(g, font, B_CLOSE.x, B_CLOSE.y, B_CLOSE.w, B_CLOSE.h, '닫기', hit(mx, my, B_CLOSE.x, B_CLOSE.y, B_CLOSE.w, B_CLOSE.h), false, false, 0.95)
    clickPool.push({ x: B_CLOSE.x, y: B_CLOSE.y, w: B_CLOSE.w, h: B_CLOSE.h, kind: 'close' })
    drawBtn(g, font, B_PARTY.x, B_PARTY.y, B_PARTY.w, B_PARTY.h, '파티 찾기', hit(mx, my, B_PARTY.x, B_PARTY.y, B_PARTY.w, B_PARTY.h), false, false, 0.9)
    clickPool.push({ x: B_PARTY.x, y: B_PARTY.y, w: B_PARTY.w, h: B_PARTY.h, kind: 'party' })
    // 소지금 · 입장료 — 베이지 띠 위에서 선명하게 읽히도록 더 진한 먹색(부족 시 진한 적색)
    var feeCol = st.gold >= st.fee ? C.inkStrong : C.redDeep
    var midRight = B_ENTER.x - 8
    var feeTxt = '입장료 ' + wonFmt(st.fee) + '원'
    var goldTxt = '소지금 ' + wonFmt(st.gold) + '원'
    drawRight(g, font, feeTxt, midRight, 204, 0.9, feeCol, false)
    var feeW = textW(font, feeTxt, 0.9)
    fillRect(g, Math.round(midRight - feeW - 8), 203, 1, 10, C.edgeSoft)
    drawRight(g, font, goldTxt, midRight - feeW - 14, 204, 0.9, C.inkStrong, false)
    // 입장 버튼 — 쿨타임 중이면 비활성 버튼 안 자체에 모래시계+카운트다운+하단 진행 바를 그린다
    var enabled = canPressEnter(now)
    drawEnterButton(g, font, mx, my, now, enabled)
    clickPool.push({ x: B_ENTER.x, y: B_ENTER.y, w: B_ENTER.w, h: B_ENTER.h, kind: 'enter' })
    // 꼬리말
    drawCenter(g, font, '일일 ' + st.dailyLimit + '회 · 입장료는 파티원 각자 지불 · 처치·전멸·시간 종료 시 입장했던 자리로 복귀', W / 2, FOOT.y, 0.72, C.inkFaint, false)
  }

  function renderAll(g, font, mx, my, now) {
    clickPool = []
    drawBackdrop(g)
    drawWindow(g)
    drawHeader(g, font)
    drawHero(g, font, mx, my)
    drawRewards(g, font, mx, my)
    drawLockStrip(g, font, now)
    drawBottom(g, font, mx, my, now)
  }

  // ══════════════════════════════════════════════════════════════
  // 8. 화면 클래스
  // ══════════════════════════════════════════════════════════════
  function makeScreen() {
    var scr = new JavaAdapter(McScreen, {
      init() { this.super$init() },
      renderBackground(g, mx, my, pt) { this.super$renderBackground(g, mx, my, pt) },
      render(g, mx, my, pt) {
        try {
          var font = this.font
          var L = layout(this.width, this.height)
          var k = L.k
          var vmx = (mx - L.ox) / k
          var vmy = (my - L.oy) / k
          lastMouse.x = vmx; lastMouse.y = vmy
          try {
            g.pose().pushPose()
            g.pose().translate(L.ox, L.oy, 0)
            if (k !== 1) g.pose().scale(k, k, 1)
            renderAll(g, font, vmx, vmy, Date.now())
            g.pose().popPose()
          } catch (eP) { try { g.pose().popPose() } catch (eP2) {} }
        } catch (e) {
          try { console.error(TAG + '그리기 오류: ' + e) } catch (e2) {}
        }
      },
      mouseClicked(mx, my, button) {
        try {
          if (this.super$mouseClicked(mx, my, button)) return true
          if (button !== 0) return false
          var L = layout(this.width, this.height)
          var vx = (mx - L.ox) / L.k
          var vy = (my - L.oy) / L.k
          if (st.busy) return true
          for (var i = clickPool.length - 1; i >= 0; i--) {
            var a = clickPool[i]
            if (!hit(vx, vy, a.x, a.y, a.w, a.h)) continue
            handleClick(a.kind, a.arg)
            return true
          }
          return false
        } catch (e) {
          try { console.error(TAG + '클릭 오류: ' + e) } catch (e2) {}
          return true
        }
      },
      keyPressed(keyCode, scanCode, modifiers) {
        try {
          if (keyCode === 256) { if (!st.busy) closeAll(); return true }
          return this.super$keyPressed(keyCode, scanCode, modifiers)
        } catch (e) { return true }
      },
      isPauseScreen() { return false }
    }, Text.of('보스 던전'))
    return scr
  }
  function openScreen() {
    if (currentScreen && mc.screen === currentScreen) return true
    try {
      currentScreen = makeScreen()
      mc.setScreen(currentScreen)
      return true
    } catch (e) {
      try { console.error(TAG + '화면 열기 실패: ' + e) } catch (e2) {}
      return false
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 9. 패킷 · 주기
  // ══════════════════════════════════════════════════════════════
  try {
    NetworkEvents.dataReceived(CH_UI, function (event) {
      try {
        var d = event ? event.data : null
        if (!d) return
        applyState(d)
      } catch (e) { try { console.error(TAG + CH_UI + ' 처리 실패: ' + e) } catch (e2) {} }
    })
  } catch (eNet) { console.error(TAG + CH_UI + ' 수신기 등록 실패: ' + eNet) }

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function (event) {
        if (!currentScreen) return
        if (mc.screen !== currentScreen) {
          // 다른 화면(ESC 메뉴·파티 화면 등)이 대신 열렸다 — 세션 닫기
          try { sendAct({ act: 'close' }) } catch (e0) {}
          currentScreen = null
          st.open = false
          return
        }
        if (st.busy && st.busyAt && (Date.now() - st.busyAt) > 4000) {
          st.busy = false
          st.busyAt = 0
        }
        // ⏳ 쿨타임 카운트다운 0초 도달 → 서버에 refresh 1회 (서버 틱 기준 실제 해제 시각과 맞춘다)
        if (st.open && st.cooldownMs > 0 && !st.cdRefreshSent && cdRemainMs(Date.now()) <= 0) {
          st.cdRefreshSent = 1
          sendAct({ act: 'refresh', diff: st.diff })
        }
      })
    }
  } catch (eTick) {}

  // ══════════════════════════════════════════════════════════════
  // 10. QA · 미리보기용 참조 (startup 이 만든 S.cli 그릇만 채운다)
  // ══════════════════════════════════════════════════════════════
  if (S) {
    if (!S.cli) S.cli = {}
    S.cli.dungeon = {
      state: st,
      applyState: applyState,
      parseRewards: parseRewards,
      parseDiffs: parseDiffs,
      layout: layout,
      lockRemainNow: lockRemainNow,
      lockText: lockText,
      cdRemainMs: cdRemainMs,
      fmtCd: fmtCd,
      cdButtonText: cdButtonText,
      cdButtonActive: cdButtonActive,
      cdStripText: cdStripText,
      enterLabel: enterLabel,
      canPressEnter: canPressEnter,
      handleClick: handleClick,
      isOpen: function () { return !!(currentScreen && mc.screen === currentScreen) },
      clicks: function () { return clickPool.slice() },
      boxes: { close: B_CLOSE, party: B_PARTY, enter: B_ENTER, tab: TAB, hero: HERO, rew: REW, lock: LOCK, record: B_REC, board: B_BOARD },
      design: { W: W, H: H }
    }
  }

  console.info(TAG + '클라이언트 준비 완료 (「보스 던전」 입장 UI v1 · 베이지 & 올리브 · 난이도 쉬움/보통/어려움 3탭 · 진행 중 · 남은 시간 표시 · ⏳ 재도전 쿨타임 버튼 내 카운트다운)')
})()
