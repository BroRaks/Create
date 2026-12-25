// kubejs/client_scripts/RpgPotionQuick_Client_v1.js
// 🧪 RRPG 전용 물약 퀵슬롯 클라이언트 — 키 1 = HP 포션 · 키 2 = MP 포션 (v1 · 2026-12-22)
//
//   필요: startup_scripts/RpgPotion_Shared_v1.js (P.CH_QUICK · P.CH_HUD · P.QUICK_SLOTS · P.cli)
//         client_scripts/RpgHud_Client_v1.js (P.cli.potionState() · P.cli.counts() 로 퀵슬롯 표시)
//         server_scripts/RpgPotionQuick_Server_v1.js ('rpg:potion_quick' 수신 → P.srv.quickUse)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · RRPG 차원(kubejs:rrpg)에서 화면(Screen)이 닫혀 있을 때만 키보드 1/2(GLFW 49/50)를 가로채
//     (InputEvent$Key setCanceled) 핫바 전환 대신 'rpg:potion_quick' { slot: 1|2 } 를 보낸다.
//   · 2026-12-25 ` 바닐라 핫바 모드 ON 일 때는 가로채지 않는다 — 1/2 칸 선택도 되고 포션 퀵 사용도 된다.
//   · 생활 월드(!isRrpg)·화면 열림·채팅창 열림에서는 절대 가로채지도 보내지도 않는다 —
//     키 1/2 는 바닐라 핫바 슬롯 전환 그대로 동작한다.
//   · 새 단축키를 options.txt · KeyMapping 에 등록하지 않는다(GLFW 키 코드를 직접 감사).
//   · 'rpg:potion_hud' { hRem, hCd, mRem, mCd, inRrpg } 를 받아 남은 쿨타임을 저장하고,
//     P.cli.potionState() · P.cli.counts() 로 HUD(RpgHud_Client_v1.js)에 제공한다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0 · global 새 키 대입 금지.
(function () {
  'use strict'

  var P = (typeof global !== 'undefined' && global) ? global.RpgPotion : null
  if (!P) {
    try { console.error('[RPG물약퀵UI] startup_scripts/RpgPotion_Shared_v1.js 가 없습니다.') } catch (e0) {}
    return
  }
  var TAG = '[RPG물약퀵UI] '
  var DIM = P.DIM || 'kubejs:rrpg'
  var CH_QUICK = P.CH_QUICK || 'rpg:potion_quick'
  var CH_HUD = P.CH_HUD || 'rpg:potion_hud'
  var DEBOUNCE_MS = 220

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e1) { mc = null }
  var McInputConstants = null
  try { McInputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (e2) { McInputConstants = null }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }
  function nowMs() {
    try { var n = Date.now(); if (n) return Number(n) } catch (e) {}
    return 0
  }
  function num(v, defVal) {
    var n = Number(v)
    return isFinite(n) ? n : defVal
  }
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

  // ── 차원 · 화면 판정 ─────────────────────────────────────────────
  function clientDimId() {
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
    return out
  }
  function isRrpgClient() {
    var d = clientDimId()
    return !!d && d.indexOf(DIM) >= 0
  }
  function screenOpen() {
    try {
      var s = mc ? mc.screen : null
      return s !== null && s !== undefined
    } catch (e) { return true }
  }
  // 키 1/2 를 가로채 포션을 마셔도 되는 순간 — RRPG 차원 + 플레이어 있음 + 화면 닫힘
  function canUseNow() {
    if (!mc || !mc.player) return false
    if (screenOpen()) return false
    if (!isRrpgClient()) return false
    return true
  }

  // ── 쿨타임 상태 (rpg:potion_hud 수신) ────────────────────────────
  var hud = { healUntil: 0, healCd: 0, manaUntil: 0, manaCd: 0, inRrpg: false, at: 0 }
  var recentHealCd = 0
  var recentManaCd = 0
  function onHudPacket(event) {
    try {
      var d = null
      try { d = event.data } catch (e0) { return }
      if (!d) return
      var now = nowMs()
      var hRem = Math.max(0, dataNum(d, 'hRem', 0))
      var hCd = Math.max(0, dataNum(d, 'hCd', 0))
      var mRem = Math.max(0, dataNum(d, 'mRem', 0))
      var mCd = Math.max(0, dataNum(d, 'mCd', 0))
      hud.healUntil = hRem > 0 ? now + hRem : 0
      hud.manaUntil = mRem > 0 ? now + mRem : 0
      hud.healCd = hCd
      hud.manaCd = mCd
      if (hCd > 0) recentHealCd = hCd
      if (mCd > 0) recentManaCd = mCd
      hud.inRrpg = dataNum(d, 'inRrpg', 0) !== 0
      hud.at = now
    } catch (e) { logOnce('hud', e) }
  }
  try {
    if (typeof NetworkEvents !== 'undefined' && NetworkEvents && typeof NetworkEvents.dataReceived === 'function') {
      NetworkEvents.dataReceived(CH_HUD, function (event) { onHudPacket(event) })
    }
  } catch (eRegHud) { logOnce('hudReg', eRegHud) }

  // ── 인벤토리 개수 (HUD 표시용 — 클라 플레이어 인벤토리를 그대로 센다) ──
  function inventoryOf(p) {
    var inv = null
    try { inv = p.inventory } catch (e0) { inv = null }
    if (!inv) { try { if (typeof p.getInventory === 'function') inv = p.getInventory() } catch (e1) { inv = null } }
    return inv
  }
  function invSize(inv) {
    if (!inv) return 0
    var n = NaN
    try { if (typeof inv.getContainerSize === 'function') n = Number(inv.getContainerSize()) } catch (e0) {}
    if (!isFinite(n)) { try { if (typeof inv.getSlots === 'function') n = Number(inv.getSlots()) } catch (e1) {} }
    if (!isFinite(n)) { try { n = Number(inv.size) } catch (e2) {} }
    if (!isFinite(n)) { try { if (inv.items && inv.items.length !== undefined) n = Number(inv.items.length) } catch (e3) {} }
    if (!isFinite(n) || n < 0) return 0
    return Math.floor(n)
  }
  function invItem(inv, i) {
    if (!inv) return null
    try { if (typeof inv.getItem === 'function') return inv.getItem(i) } catch (e0) {}
    try { if (inv.items) return inv.items[i] } catch (e1) {}
    try { return inv[i] } catch (e2) {}
    return null
  }
  function stackId(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    var id = ''
    try { id = String(st.id || '') } catch (e1) { id = '' }
    if (id && id !== 'undefined' && id !== 'null') return id
    try { if (typeof st.getId === 'function') return String(st.getId()) } catch (e2) {}
    try { if (st.getItem && typeof st.getItem === 'function') { var it = st.getItem(); if (it && it.id) return String(it.id) } } catch (e3) {}
    return ''
  }
  function stackCount(st) {
    var n = NaN
    try { n = Number(st.count) } catch (e0) {}
    if (!isFinite(n)) { try { n = Number(st.getCount()) } catch (e1) { n = NaN } }
    if (!isFinite(n)) return 0
    return Math.max(0, Math.floor(n))
  }
  function countCat(cat) {
    if (!mc || !mc.player) return 0
    var inv = inventoryOf(mc.player)
    if (!inv) return 0
    var ids = []
    try { ids = P.idsOfCat(cat) || [] } catch (e0) { ids = [] }
    var n = invSize(inv)
    var total = 0
    var i, k, st, sid
    for (i = 0; i < n; i++) {
      st = invItem(inv, i)
      if (!st) continue
      sid = stackId(st)
      if (!sid) continue
      for (k = 0; k < ids.length; k++) {
        if (sid === ids[k]) { total += stackCount(st); break }
      }
    }
    return total
  }
  var countsCache = { at: 0, hp: 0, mp: 0 }
  function countsNow() {
    var now = Date.now()
    if ((now - countsCache.at) < 250) return { hp: countsCache.hp, mp: countsCache.mp }
    countsCache = { at: now, hp: countCat('heal'), mp: countCat('mana') }
    return { hp: countsCache.hp, mp: countsCache.mp }
  }
  function potionState() {
    var now = nowMs()
    var inR = isRrpgClient()
    var hRem = hud.healUntil > now ? hud.healUntil - now : 0
    var mRem = hud.manaUntil > now ? hud.manaUntil - now : 0
    var hCd = hud.healCd > 0 ? hud.healCd : recentHealCd
    var mCd = hud.manaCd > 0 ? hud.manaCd : recentManaCd
    return {
      inRrpg: inR,
      healRem: hRem, healCd: hCd > 0 ? hCd : 12000,
      manaRem: mRem, manaCd: mCd > 0 ? mCd : 12000,
      hudActive: !!hud.at
    }
  }

  // ── 키 1/2 가로채기 → 퀵슬롯 요청 ─────────────────────────────────
  var lastSendAt = { 1: 0, 2: 0 }
  var lastSent = { slot: 0, at: 0 }
  function slotOfKey(keyCode) {
    var code = Math.floor(Number(keyCode) || 0)
    var qs = null
    try { qs = P.quickSlotOfKey ? P.quickSlotOfKey(code) : null } catch (e0) { qs = null }
    if (qs) return qs.slot
    if (code === 49) return 1
    if (code === 50) return 2
    return 0
  }
  function sendQuick(slot) {
    var n = Math.floor(Number(slot) || 0)
    if (n !== 1 && n !== 2) return false
    if (!canUseNow()) return false   // 생활 월드 · 화면 열림 — 절대 보내지 않는다
    // 2026-12-25 형락님 — 핫바 열림(일반 모드 · vanillaHotbarMode=true)에서는 1·2 키가 포션으로 작동하지 않고
    //   바닐라 핫바 1·2번 슬롯 선택만 된다. 핫바 닫힘(전투 모드 · false)일 때만 포션 퀵 사용.
    if (vanillaHotbarModeNow()) return false
    var now = nowMs()
    if (lastSendAt[n] && now - lastSendAt[n] < DEBOUNCE_MS) return false
    lastSendAt[n] = now
    lastSent = { slot: n, at: now }
    try {
      if (mc.player && typeof mc.player.sendData === 'function') mc.player.sendData(CH_QUICK, { slot: n })
      return true
    } catch (eSend) { logOnce('send', eSend); return false }
  }
  function cancelEvent(event) {
    try { if (event && typeof event.setCanceled === 'function') { event.setCanceled(true); return true } } catch (e0) {}
    return false
  }
  // 2026-12-25 ` 키 = 바닐라 핫바 모드 ON — 이때는 1·2 를 가로채지 않아 바닐라 핫바 1·2 칸 선택도 된다
  //   (포션 [1]/[2] 퀵 사용은 그대로 — 바닐라 슬롯 선택 + 포션만 작동)
  function vanillaHotbarModeNow() {
    try {
      var RL = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (RL && RL.cli && typeof RL.cli.vanillaHotbarMode === 'function') return !!RL.cli.vanillaHotbarMode()
    } catch (eH) {}
    return false
  }
  // InputEvent$Key — RRPG 에서 화면이 닫혀 있을 때만 1/2 를 가로챈다(핫바 전환 방지).
  // 생활 월드·화면 열림에서는 아무것도 하지 않는다(취소하지 않음 → 바닐라 그대로).
  function onKeyEvent(event) {
    try {
      var key = 0, action = 0
      try { key = Number(event.getKey()) } catch (e0) { key = Number(event.key) || 0 }
      try { action = Number(event.getAction()) } catch (e1) { action = Number(event.action) || 0 }
      if (action !== 1) return   // GLFW_PRESS 만
      var slot = slotOfKey(key)
      if (!slot) return
      if (!canUseNow()) return
      // 2026-12-25 형락님 — 핫바 열림(일반 모드)일 때는 1·2 를 가로채지도, 포션으로 쓰지도 않는다(바닐라 슬롯 선택만).
      if (vanillaHotbarModeNow()) return
      sendQuick(slot)
      cancelEvent(event)   // 전투 모드(핫바 닫힘)에서는 1·2 로 바닐라 핫바가 바뀌지 않게 가로챈다
    } catch (e) { logOnce('key_event', e) }
  }
  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      NativeEvents.onEvent('net.neoforged.neoforge.client.event.InputEvent$Key', function (event) { onKeyEvent(event) })
    }
  } catch (eRegKey) { logOnce('keyReg', eRegKey) }

  // tick 폴링 폴백 — InputEvent 가 없는 환경에서도 누름 전이를 감지(이벤트와 220ms 디바운스 공유)
  var prevDown = { 49: false, 50: false }
  function glfwKeyDown(code) {
    if (!McInputConstants) return false
    try {
      var win = null
      try { win = mc.getWindow().getWindow() } catch (eW) { win = null }
      if (!win) return false
      return !!McInputConstants.isKeyDown(win, Math.floor(Number(code) || 0))
    } catch (e) { return false }
  }
  function pollTick() {
    if (!mc || !mc.player) { prevDown[49] = false; prevDown[50] = false; return }
    var codes = [49, 50]
    var i, code, down, was, slot
    for (i = 0; i < codes.length; i++) {
      code = codes[i]
      down = glfwKeyDown(code)
      was = !!prevDown[code]
      if (down && !was) {
        slot = slotOfKey(code)
        if (slot && canUseNow() && !vanillaHotbarModeNow()) sendQuick(slot)
      }
      prevDown[code] = down
    }
  }
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function () { try { pollTick() } catch (e) { logOnce('tick', e) } })
    }
  } catch (eRegTick) { logOnce('tickReg', eRegTick) }
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.loggedIn === 'function') {
      ClientEvents.loggedIn(function () {
        lastSendAt = { 1: 0, 2: 0 }
        prevDown = { 49: false, 50: false }
        hud = { healUntil: 0, healCd: 0, manaUntil: 0, manaCd: 0, inRrpg: false, at: 0 }
      })
    }
  } catch (eRegLogin) {}

  // ── 다리 — RpgHud_Client_v1.js 가 P.cli.* 로 읽는다 ────────────────
  try {
    if (P.cli) {
      P.cli.potionState = potionState
      P.cli.counts = countsNow
      P.cli.countCat = countCat
      P.cli.isRrpg = isRrpgClient
      P.cli.canUseQuick = canUseNow
      P.cli.debug = {
        pressKey: function (code) { return sendQuick(slotOfKey(code)) },
        sendQuick: sendQuick,
        event: onKeyEvent,
        canUse: canUseNow,
        state: potionState,
        counts: countsNow,
        lastSent: function () { return lastSent },
        poll: pollTick,
        injectHud: function (o) { onHudPacket({ data: o || {} }) },
        reset: function () {
          lastSendAt = { 1: 0, 2: 0 }
          prevDown = { 49: false, 50: false }
          hud = { healUntil: 0, healCd: 0, manaUntil: 0, manaCd: 0, inRrpg: false, at: 0 }
          recentHealCd = 0
          recentManaCd = 0
        }
      }
    }
  } catch (eCl) { console.error(TAG + '다리 연결 실패: ' + eCl) }

  console.info(TAG + '클라 v1 준비 완료 — RRPG 전용 키 1 HP · 키 2 MP (생활 월드 미가로채기 · 핫바 전환 유지)')
})()
