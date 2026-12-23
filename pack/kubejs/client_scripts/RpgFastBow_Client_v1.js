// kubejs/client_scripts/RpgFastBow_Client_v1.js
// 🏹 RRPG 활 차징 없는 즉시 연사 — 클라이언트 (2026-12-22 · 2026-12-24 클라 예측 차징 차단)
//   필요: startup_scripts/RpgBowSpeed_Shared_v1.js (활별 공격속도 표 · 툴팁 문구 · RRPG 차원 판정 · global.RpgBowSpeed)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   1) 툴팁 (ItemTooltipEvent · high 우선순위 — RpgWeapon_Client · RpgGearStats_Client 와 같은 방식)
//        · RRPG 차원(kubejs:rrpg · kubejs:rrpg_boss)에서 활(BowItem 전체 — 바닐라 활 · 커스텀 활 8종 · BowItem 모드 활)에
//          마우스를 올리면 한 줄:  "공격 속도: 초당 2.50발 (0.40초)"
//          (활별 값은 startup_scripts/RpgBowSpeed_Shared_v1.js 표 — 서버 발사 간격과 같은 표)
//        · 생활 월드(및 RRPG 밖 차원)에서는 아무 줄도 붙이지 않는다(바닐라 그대로).
//        · 활이 아닌 아이템에는 붙이지 않는다.
//        · high 우선순위로 먼저 붙여 Tooltip_Client_v1.js 등급 카드는 카드 안 '그 밖의 정보' 줄로 옮긴다.
//   2) 누르고 있기 신호 (rrpg:fastbow_hold)
//        · 서버(RpgFastBow_Server_v1.js)의 RightClickItem 취소 때문에 우클릭 첫 발은 RightClickItem 이 바로 쏘고,
//          꾹 누르고 있는 동안은 이 스크립트가 "누름/뗌"이 바뀔 때만 rrpg:fastbow_hold 를 보낸다.
//        · 조건: RRPG 차원 · GUI 없음 · 살아 있음 · 관전 아님 · 주손이 활 · 우클릭(keyUse) 이 눌림.
//        · 화살·쿨타임·직업/레벨 제한은 서버가 매 틱 다시 확인한다(클라 신호는 힌트일 뿐).
//   3) 바닐라 활 차징(사용) 차단 — 클라이언트 예측 (2026-12-24 · 근본 원인 수정)
//        · 서버 스크립트는 전용 서버에서만 돈다. 클라이언트는 우클릭 순간 자기 NeoForge 이벤트 버스에서
//          PlayerInteractEvent$RightClickItem 을 먼저 발사하고, 아무도 취소하지 않으면 바닐라 BowItem.use →
//          player.startUsingItem 으로 '활 당기기(차징)'를 로컬 예측으로 시작해 버린다.
//          → 서버가 즉시 화살을 쏴도 화면에는 바닐라 차징이 보이고, 누르고 있는 동안 클라이언트가 '사용 중'이 된다.
//        · 그래서 클라이언트에서도 RRPG 차원(kubejs:rrpg · kubejs:rrpg_boss)의 활 우클릭 RightClickItem 을 취소한다.
//          NeoForge MultiPlayerGameMode.useItem 은 취소돼도 ServerboundUseItemPacket 을 그대로 보내므로
//          서버의 RightClickItem(RpgFastBow_Server_v1.js)이 정상적으로 즉시 발사한다.
//        · 보조로 LivingEntityUseItemEvent$Start 도 취소해 다른 경로로 차징이 시작되지 않게 한다.
//        · 생활 월드(오버월드·네더·엔더)에서는 아무것도 취소하지 않는다 — 바닐라 차징 활 그대로.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(function () {
  var BS = (typeof global !== 'undefined' && global) ? global.RpgBowSpeed : null
  if (!BS) {
    console.error('[RRPG빠른활] RpgBowSpeed_Shared_v1.js 가 없습니다. 활 공속 툴팁·연사 신호를 표시하지 않습니다.')
    return
  }
  var TAG = '[RRPG빠른활]'
  var CH_HOLD = 'rrpg:fastbow_hold'
  var SAFE_LOGGED = {}
  function logOnce(label, e) {
    var msg = TAG + ' ' + label + ': ' + e
    if (SAFE_LOGGED[msg]) return
    SAFE_LOGGED[msg] = true
    try { console.error(msg) } catch (e2) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { logOnce(label, e); return undefined }
  }
  function textOf(s) {
    var str = String(s === undefined || s === null ? '' : s)
    try { if (typeof Text !== 'undefined' && Text && typeof Text.of === 'function') return Text.of(str) } catch (e1) {}
    return str
  }

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  var BowItemCls = null
  try { BowItemCls = Java.loadClass('net.minecraft.world.item.BowItem') } catch (eB) { BowItemCls = null }

  // ── 현재 차원 (RpgGearStats_Client 와 같은 판정 · 기준은 startup 공용 표 BS.isRrpgDim) ──
  //   이 KubeJS 빌드에서 Level.dimension 은 'kubejs:rrpg' 같은 ResourceLocation 문자열/객체 프로퍼티고
  //   dimension() 메서드는 getDimensionKey 로 이름이 바뀌어 있다. 함수·프로퍼티·문자열을 모두 받아 준다.
  function dimOfLevel(lv) {
    if (!lv) return ''
    try {
      var d0 = lv.dimension
      if (d0 !== undefined && d0 !== null) {
        if (typeof d0 === 'function') {
          try { var l0 = d0().location(); if (l0 !== undefined && l0 !== null) { var n0 = BS.normalizeDim(l0); if (n0) return n0 } } catch (e00) {}
        } else {
          var n1 = BS.normalizeDim(d0)
          if (n1) return n1
        }
      }
    } catch (e01) {}
    try { var l1 = lv.dimension().location(); var n2 = BS.normalizeDim(l1); if (n2) return n2 } catch (e02) {}
    try { var n3 = BS.normalizeDim(lv.getDimension()); if (n3) return n3 } catch (e03) {}
    return ''
  }
  function clientDimId() {
    var out = ''
    try { out = dimOfLevel(mc ? mc.level : null) } catch (e2) { out = '' }
    if (!out) { try { out = dimOfLevel(mc && mc.player ? mc.player.level : null) } catch (e3) {} }
    if (out === 'undefined' || out === 'null') out = ''
    return out
  }
  function isRrpgClient() {
    var d = clientDimId()
    if (d) return BS.isRrpgDim(d)   // kubejs:rrpg · kubejs:rrpg_boss 둘 다 해당 (생활 월드는 false)
    try {
      var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (R && R.cli && typeof R.cli.state === 'function') {
        var st = R.cli.state()
        if (st) return !!st.inRrpg
      }
    } catch (e) {}
    return false
  }

  // ── 활 판정 ──────────────────────────────────────────────────────
  function stackIdOf(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    var id = ''
    try { id = String(st.id === undefined || st.id === null ? '' : st.id) } catch (e1) { id = '' }
    if (!id) { try { id = String(st.getId()) } catch (e2) { id = '' } }
    if (id === 'minecraft:air' || id === 'air') return ''
    return id
  }
  function isBowItemClient(item) {
    if (!item) return false
    if (BowItemCls) {
      try { if (item instanceof BowItemCls) return true } catch (e1) {}
    }
    return false
  }
  function isBowStackClient(st) {
    if (!st) return false
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return false } catch (e0) {}
    var item = null
    try { item = st.getItem() } catch (e1) { item = null }
    if (item && isBowItemClient(item)) return true
    // instanceof 가 안 되는 환경(목 등)에서는 알려진 활 ID 로 폴백
    var id = stackIdOf(st)
    return !!id && BS.isKnownBowId(id)
  }

  // ── 1) 툴팁 ──────────────────────────────────────────────────────
  // 아이템 스택 → 툴팁에 붙일 줄 목록 (활이 아니면 빈 배열). RRPG 차원 판정은 호출부(onItemTooltip)가 한다.
  function tooltipLinesFor(st) {
    var out = []
    if (!st) return out
    if (!isBowStackClient(st)) return out
    var id = stackIdOf(st)
    out.push(BS.tooltipLine(id))
    return out
  }
  function onItemTooltip(event) {
    if (!isRrpgClient()) return   // 생활 월드: 바닐라 그대로
    var st = null
    try { st = (typeof event.getItemStack === 'function') ? event.getItemStack() : event.itemStack } catch (e0) { st = null }
    if (!st) return
    var lines = tooltipLinesFor(st)
    if (!lines.length) return
    var list = null
    try { list = (typeof event.getToolTip === 'function') ? event.getToolTip() : event.toolTip } catch (e3) { list = null }
    if (!list) return
    for (var i = 0; i < lines.length; i++) {
      try { list.add(textOf(lines[i])) } catch (eAdd) {}
    }
  }
  var tooltipHandler = function (event) { safe('tooltip', function () { onItemTooltip(event) }) }
  var TOOLTIP_EVENT = 'net.neoforged.neoforge.event.entity.player.ItemTooltipEvent'
  try {
    NativeEvents.onEvent('high', TOOLTIP_EVENT, tooltipHandler)
  } catch (eHigh) {
    try {
      NativeEvents.onEvent(TOOLTIP_EVENT, tooltipHandler)
    } catch (eNorm) {
      console.error(TAG + ' ItemTooltipEvent 등록 실패: ' + eNorm)
    }
  }

  // ── 2) 누르고 있기 신호 ──────────────────────────────────────────
  var holdOn = 0
  var failTick = -1
  var tickN = 0
  function holdsBowNow(p) {
    var st = null
    try { st = p.mainHandItem } catch (e1) { st = null }
    if (!st) { try { st = p.getMainHandItem() } catch (e2) { st = null } }
    return isBowStackClient(st)
  }
  function keyUseDown() {
    var down = false
    try {
      var o = mc ? mc.options : null
      var k = o ? o.keyUse : null
      if (k && typeof k.isDown === 'function') down = !!k.isDown()
    } catch (e1) { down = false }
    return down
  }
  // 지금 rrpg:fastbow_hold 를 보내야 하면 1, 아니면 0
  function computeWant() {
    if (!mc || !mc.player) return 0
    try { if (mc.screen) return 0 } catch (eS) { return 0 }
    if (!isRrpgClient()) return 0
    var p = mc.player
    try { if (typeof p.isAlive === 'function' && !p.isAlive()) return 0 } catch (eA) {}
    try { if (typeof p.isSpectator === 'function' && p.isSpectator()) return 0 } catch (eSp) {}
    if (!keyUseDown()) return 0
    return holdsBowNow(p) ? 1 : 0
  }
  function sendHold(p, want) {
    try {
      if (!p || typeof p.sendData !== 'function') return false
      p.sendData(CH_HOLD, { on: want })
      return true
    } catch (e1) { logOnce('send', e1); return false }
  }
  function onClientTick(event) {
    tickN++
    if (!mc || !mc.player) { holdOn = 0; return }
    var want = computeWant()
    if (want === holdOn) return
    // 전송 실패 직후 1초(20틱)는 다시 시도하지 않는다(로그·패킷 폭주 방지)
    if (failTick >= 0 && tickN - failTick < 20) return
    if (sendHold(mc.player, want)) {
      holdOn = want
      failTick = -1
    } else {
      failTick = tickN
    }
  }
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function (event) { safe('tick', function () { onClientTick(event) }) })
    }
  } catch (eTick) { console.error(TAG + ' ClientEvents.tick 등록 실패: ' + eTick) }
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.loggedOut === 'function') {
      ClientEvents.loggedOut(function (event) { holdOn = 0; failTick = -1 })
    }
  } catch (eOut) {}
  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.loggedIn === 'function') {
      ClientEvents.loggedIn(function (event) { holdOn = 0; failTick = -1 })
    }
  } catch (eIn) {}

  // ── 3) 바닐라 활 차징(사용) 차단 — 클라이언트 예측 ──────────────────
  //   서버 RightClickItem 취소만으로는 클라이언트가 먼저 시작하는 바닐라 활 사용(차징)을 막지 못한다.
  //   클라이언트 이벤트 버스에서도 RightClickItem · LivingEntityUseItemEvent$Start 를 취소한다.
  //   (취소해도 ServerboundUseItemPacket 은 그대로 서버로 가서 서버가 즉시 발사한다.)
  function playerUuid(p) {
    if (!p) return ''
    try { return String(p.getUUID()) } catch (e0) {}
    try { return String(p.uuid) } catch (e1) {}
    return ''
  }
  function isLocalPlayer(p) {
    if (!p) return false
    var lp = null
    try { lp = mc ? mc.player : null } catch (e0) { lp = null }
    if (!lp) return false
    var a = playerUuid(p)
    var b = playerUuid(lp)
    if (a && b) return a === b
    return p === lp
  }
  function eventHandOf(event) {
    var h = ''
    try { h = String(event.getHand()) } catch (e0) {}
    if (!h) { try { h = String(event.hand) } catch (e1) {} }
    return h.toUpperCase().indexOf('OFF') >= 0 ? 'off' : 'main'
  }
  function handStackClient(p, hand) {
    var st = null
    try { st = hand === 'off' ? p.offHandItem : p.mainHandItem } catch (e0) { st = null }
    if (!st) { try { st = hand === 'off' ? p.getOffhandItem() : p.getMainHandItem() } catch (e1) { st = null } }
    return st
  }
  // 클라이언트 RightClickItem — RRPG 차원에서 (로컬) 플레이어가 활을 우클릭하면 바닐라 활 사용(차징)을 시작하지 않게 취소.
  //   반환: { cancel: true/false, result: 사유 } (QA 용)
  function onClientRightClickItem(event) {
    if (!event) return { cancel: false, result: 'none' }
    var p = null
    try { p = event.getEntity() } catch (e0) {}
    if (!p) { try { p = event.entity } catch (e1) {} }
    if (!p || !isLocalPlayer(p)) return { cancel: false, result: 'not_local' }
    if (!isRrpgClient()) return { cancel: false, result: 'not_rrpg' }
    try { if (mc && mc.screen) return { cancel: false, result: 'screen' } } catch (eS) {}
    try { if (typeof p.isSpectator === 'function' && p.isSpectator()) return { cancel: false, result: 'spectator' } } catch (eSp) {}
    var hand = eventHandOf(event)
    var st = handStackClient(p, hand)
    if (!isBowStackClient(st)) return { cancel: false, result: 'not_bow' }
    return { cancel: true, result: 'canceled' }
  }
  // 클라이언트 LivingEntityUseItemEvent$Start — 바닐라 활 사용(차징) 시작 자체를 막는다(보조).
  //   반환: true 면 취소해야 한다.
  function onClientUseItemStart(event) {
    if (!event) return false
    var ent = null
    try { ent = event.getEntity() } catch (e0) { ent = null }
    if (!ent || !isLocalPlayer(ent)) return false
    if (!isRrpgClient()) return false
    var st = null
    try { st = event.getItem() } catch (e1) { st = null }
    if (!st) st = handStackClient(ent, eventHandOf(event))
    if (!isBowStackClient(st)) return false
    return true
  }
  var EVENT_RC_ITEM = 'net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickItem'
  var rcHandler = function (event) {
    var res = null
    safe('client_rc_item', function () { res = onClientRightClickItem(event) })
    if (res && res.cancel) event.setCanceled(true)
  }
  try {
    NativeEvents.onEvent('LOWEST', EVENT_RC_ITEM, rcHandler)
  } catch (eRegC1a) {
    try {
      NativeEvents.onEvent(EVENT_RC_ITEM, rcHandler)
    } catch (eRegC1) { console.error(TAG + ' 클라 RightClickItem 등록 실패: ' + eRegC1) }
  }
  var EVENT_USE_START = 'net.neoforged.neoforge.event.entity.living.LivingEntityUseItemEvent$Start'
  var useStartHandler = function (event) {
    var cancel = false
    safe('client_use_start', function () { cancel = onClientUseItemStart(event) })
    if (cancel) event.setCanceled(true)
  }
  try {
    NativeEvents.onEvent('LOWEST', EVENT_USE_START, useStartHandler)
  } catch (eRegC2a) {
    try {
      NativeEvents.onEvent(EVENT_USE_START, useStartHandler)
    } catch (eRegC2) { console.error(TAG + ' 클라 LivingEntityUseItemEvent$Start 등록 실패: ' + eRegC2) }
  }

  // QA·다른 스크립트용 다리 (새 global 키 없이 기존 BS 객체의 속성만)
  try {
    BS.cli = {
      CH_HOLD: CH_HOLD,
      EVENT_RC_ITEM: EVENT_RC_ITEM,
      EVENT_USE_START: EVENT_USE_START,
      tooltipLinesFor: tooltipLinesFor,
      onItemTooltip: onItemTooltip,
      computeWant: computeWant,
      onClientTick: onClientTick,
      isRrpgClient: isRrpgClient,
      isBowStackClient: isBowStackClient,
      onClientRightClickItem: onClientRightClickItem,
      onClientUseItemStart: onClientUseItemStart,
      isLocalPlayer: isLocalPlayer,
      holdState: function () { return holdOn }
    }
  } catch (eCli) {}

  console.info(TAG + ' 클라 준비 완료 — RRPG 활 공격속도 툴팁(초당 발수·초) · 우클릭 누름 유지 신호(' + CH_HOLD + ') · 바닐라 차징 차단')
})()
