// kubejs/client_scripts/RpgFastBow_Client_v1.js
// 🏹 RRPG 활 차징 없는 즉시 연사 — 클라이언트 (2026-12-22)
//   필요: startup_scripts/RpgBowSpeed_Shared_v1.js (활별 공격속도 표 · 툴팁 문구 · global.RpgBowSpeed)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   1) 툴팁 (ItemTooltipEvent · high 우선순위 — RpgWeapon_Client · RpgGearStats_Client 와 같은 방식)
//        · RRPG 차원(kubejs:rrpg)에서 활(BowItem 전체 — 바닐라 활 · 커스텀 활 8종 · BowItem 모드 활)에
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
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(function () {
  var BS = (typeof global !== 'undefined' && global) ? global.RpgBowSpeed : null
  if (!BS) {
    console.error('[RRPG빠른활] RpgBowSpeed_Shared_v1.js 가 없습니다. 활 공속 툴팁·연사 신호를 표시하지 않습니다.')
    return
  }
  var TAG = '[RRPG빠른활]'
  var DIM = BS.DIM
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

  // ── 현재 차원 (RpgGearStats_Client 와 같은 판정) ──────────────────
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
    if (d) return d.indexOf(DIM) >= 0   // kubejs:rrpg · kubejs:rrpg_boss 둘 다 해당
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

  // QA·다른 스크립트용 다리 (새 global 키 없이 기존 BS 객체의 속성만)
  try {
    BS.cli = {
      CH_HOLD: CH_HOLD,
      tooltipLinesFor: tooltipLinesFor,
      onItemTooltip: onItemTooltip,
      computeWant: computeWant,
      onClientTick: onClientTick,
      isRrpgClient: isRrpgClient,
      isBowStackClient: isBowStackClient,
      holdState: function () { return holdOn }
    }
  } catch (eCli) {}

  console.info(TAG + ' 클라 준비 완료 — RRPG 활 공격속도 툴팁(초당 발수·초) · 우클릭 누름 유지 신호(' + CH_HOLD + ')')
})()
