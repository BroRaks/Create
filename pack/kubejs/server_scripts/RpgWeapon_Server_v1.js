// kubejs/server_scripts/RpgWeapon_Server_v1.js
// ⚔️ RRPG 직업별 무기 사용 제한 — 서버 (2026-12-21)
//   필요: startup_scripts/RpgWeapon_Shared_v1.js (분류표 · global.RpgWeapon)
//         startup_scripts/RpgJob_Shared_v1.js (직업 정의 · global.RpgJob)
//
// ── 무엇을 막나 (RRPG 차원 kubejs:rrpg 안에서만) ─────────────────
//   · 다른 직업 전용 무기(또는 직업 미선택 상태에서 직업 전용 무기)를 주손/왼손에 들고
//       공격       AttackEntityEvent        → 취소
//       우클릭     RightClickItem           → 취소 (활 시위 · 지팡이 · 부적 · 무기 능력)
//       블록 우클릭 RightClickBlock          → 취소 (문·상자·포탈 같은 블록 상호작용은 통과)
//       피해       LivingIncomingDamageEvent → 취소 (스킬 직접 피해 · 화살 피해까지 막는 최종 방어)
//     → 액션바: "이 무기는 [직업] 전용입니다" / 직업 미선택이면 "직업을 먼저 선택해 주세요"
//   · 액티브 스킬은 RpgSkill_Server_v1.js 의 tryCast 가 같은 규칙(RpgWeapon.restrictionOfPlayer)으로
//     먼저 막는다 — 쿨타임·마나·효과가 나가지 않는다.
//   · 손에 든 채로 있는 것만으로는 막지 않는다(아이템을 버리게 하지 않는다). 대신 처음 들었을 때
//     같은 안내를 액션바로 1회 띄운다.
//   · 고티어 무기는 직업이 맞아도 플레이어 RPG 레벨(raks_rpg_level)이 그 무기의 reqLevel 미만이면
//     같은 이벤트들에서 막고 액션바: "이 무기는 Lv.XX 이상 사용 가능해요 (현재 Lv.YY)"
//     (판정은 RpgWeapon.restrictionOfPlayer — 직업 불일치 → 레벨 부족 순서).
//   · 생활 월드(overworld)와 RRPG 밖 차원에서는 아무것도 막지 않는다(레벨 제한도 없음).
//   · 기본 바닐라 검 6종(나무·돌·철·금·다이아·네더라이트)은 RRPG 안에서도 공용이라 막지 않는다.
//   · 도구(곡괭이·도끼·삽·괭이)·음식·포션·방패는 분류표에 없으므로 막지 않는다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · cancel 은 try/catch 밖에서.
(() => {
  var J = (typeof global !== 'undefined' && global) ? global.RpgJob : null
  var W = (typeof global !== 'undefined' && global) ? global.RpgWeapon : null
  if (!J || !W) {
    console.error('[RPG무기] RpgJob_Shared_v1.js / RpgWeapon_Shared_v1.js 가 없습니다. 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RPG무기]'
  var DIM = W.DIM

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
  }
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var InteractionResultCls = loadClass('net.minecraft.world.InteractionResult')

  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) return String(typeof d === 'function' ? d().location() : d)
    } catch (e1) {}
    try { return String(level.dimension().location()) } catch (e2) {}
    return ''
  }
  function entityDimId(ent) {
    if (!ent) return ''
    var d = ''
    try { d = levelDimId(ent.level) } catch (e1) {}
    if (!d) { try { d = levelDimId(ent.getLevel()) } catch (e2) {} }
    // 2026-12-24 보스 전용 차원(kubejs:rrpg_boss)도 RRPG 차원으로 취급한다
    if (d === 'kubejs:rrpg_boss') d = 'kubejs:rrpg'
    return d
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
  }
  function uuidStr(p) {
    if (!p) return ''
    var u = null
    try { u = p.getUUID() } catch (e1) { u = null }
    if (!u) { try { u = p.uuid } catch (e2) { u = null } }
    if (!u) return ''
    try {
      var t = String(u)
      return (t && t !== '[object Object]') ? t : ''
    } catch (e3) { return '' }
  }
  function playerName(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    return ''
  }
  function playerOf(event) {
    var p = null
    try { p = event.getEntity() } catch (e0) {}
    if (!p) { try { p = event.entity } catch (e1) {} }
    if (!p) { try { p = event.player } catch (e2) {} }
    return p
  }

  // ── RRPG 차원 + 막아야 하는 무기일 때만 결과를 돌려준다 ────────────
  // 손 단위 판정: 실제로 쓴 손만 본다(왼손 오탐 제거). hand 생략 시 주손.
  function restrictionInRrpg(p, hand) {
    if (!p || !isPlayerLike(p)) return null
    if (entityDimId(p) !== DIM) return null
    try {
      if (typeof W.restrictionOfHand === 'function') return W.restrictionOfHand(p, hand === 'off' ? 'off' : 'main')
      return W.restrictionOfPlayer(p)
    } catch (e) { warnOnce('check', e); return null }
  }
  function eventHand(event) {
    var h = ''
    try { h = String(event.getHand()) } catch (e0) {}
    if (!h) { try { h = String(event.hand) } catch (e1) {} }
    return h.toUpperCase().indexOf('OFF') >= 0 ? 'off' : 'main'
  }
  // ── 발사·소환 시점 꼬리표 ────────────────────────────────────────
  // 투사체/소환수/장판 엔티티가 스폰될 때 주인·무기·차단 여부를 persistentData에 박는다.
  // 피해 판정은 이 꼬리표로만 하고, 착탄 시점 손 무기는 보지 않는다(교체 우회·오취소 방지).
  var K_STAMP = 'raks_weapon_stamp'
  var K_BLOCKED = 'raks_weapon_blocked'
  var K_ITEM = 'raks_weapon_item'
  var K_JOB = 'raks_weapon_job'
  var K_REQ = 'raks_weapon_req'
  var K_OWNER = 'raks_weapon_owner'
  var K_MSG = 'raks_weapon_msg'
  function ownerOf(ent) {
    if (!ent) return null
    var o = null
    try { o = ent.getOwner() } catch (e0) {}
    if (o && isPlayerLike(o)) return o
    try { o = ent.owner } catch (e1) {}
    if (o && isPlayerLike(o)) return o
    return null
  }
  function stampEntity(ent) {
    if (!ent) return
    // 초고속 가드: 소유자(getOwner)가 있는 발사체만 대상 — 낙하 블록·아이템·경험치 구슬은 즉시 종료
    try { if (typeof ent.getOwner !== 'function') return } catch (eG) { return }
    if (isPlayerLike(ent)) return
    if (entityDimId(ent) !== DIM) return
    var pd = null
    try { pd = ent.persistentData } catch (e0) {}
    if (!pd) return
    try { if (pd.getInt(K_STAMP) === 1) return } catch (e1) {}
    var owner = ownerOf(ent)
    if (!owner) return
    // 발사 무기는 보통 주손. 주손이 비무기/공용이면 왼손도 확인(왼손 활 등).
    var r = restrictionInRrpg(owner, 'main') || restrictionInRrpg(owner, 'off')
    var mainId = ''
    try { mainId = W.stackId(owner.mainHandItem) } catch (e2) {}
    try {
      pd.putInt(K_STAMP, 1)
      pd.putInt(K_BLOCKED, r ? 1 : 0)
      pd.putString(K_ITEM, r ? String(r.itemId || '') : mainId)
      pd.putString(K_JOB, String(W.jobOfPlayer(owner) || ''))
      pd.putInt(K_REQ, W.reqLevelOf(r ? r.itemId : mainId))
      pd.putString(K_OWNER, uuidStr(owner))
      pd.putString(K_MSG, r ? String(r.message || '') : '')
    } catch (e3) { warnOnce('stamp', e3) }
  }
  function stampOf(ent) {
    if (!ent) return null
    try {
      var pd = ent.persistentData
      if (!pd || pd.getInt(K_STAMP) !== 1) return null
      return {
        blocked: pd.getInt(K_BLOCKED) === 1,
        itemId: String(pd.getString(K_ITEM) || ''),
        message: String(pd.getString(K_MSG) || ''),
        owner: String(pd.getString(K_OWNER) || '')
      }
    } catch (e) { return null }
  }

  // 액션바 안내 (같은 사람·같은 무기·같은 사유끼리 ms 안에 한 번만)
  var MSG_AT = {}
  function announce(p, r, key, ms) {
    if (!r || !r.message) return
    var uid = uuidStr(p) || playerName(p)
    var k = uid + '|' + String(key || 'use') + '|' + String(r.itemId || '') + '|' + String(r.reason || '') +
      (r.reason === 'lowlevel' ? ('|' + String(r.reqLevel || '') + '|' + String(r.level || '')) : '')
    var now = Date.now()
    if (MSG_AT[k] && now - MSG_AT[k] < ms) return
    MSG_AT[k] = now
    try { p.displayClientMessage(Text.of(String(r.message)), true) } catch (e) {}
  }

  // 블록 우클릭에서 막지 않을 '블록 상호작용' — 문·상자·포탈 등은 무기를 들고 있어도 쓸 수 있게 둔다
  var PASS_BLOCK_PARTS = [
    'chest', 'barrel', 'shulker_box', 'door', 'trapdoor', 'fence_gate', 'gate', 'button', 'lever',
    'crafting_table', 'table', 'furnace', 'smelter', 'anvil', 'grindstone', 'smithing', 'enchant',
    'stonecutter', 'loom', 'cartography', 'lectern', 'sign', 'bed', 'campfire', 'bell', 'jukebox',
    'note_block', 'cake', 'candle', 'composter', 'beehive', 'bee_nest', 'cauldron', 'respawn_anchor',
    'chiseled_stone_bricks', 'portal'
  ]
  function isPassBlock(blockId) {
    var id = String(blockId || '').toLowerCase()
    if (!id) return false
    var path = id.indexOf(':') >= 0 ? id.substring(id.indexOf(':') + 1) : id
    for (var i = 0; i < PASS_BLOCK_PARTS.length; i++) {
      if (path.indexOf(PASS_BLOCK_PARTS[i]) >= 0) return true
    }
    return false
  }
  function blockIdAt(event) {
    try {
      var lv = event.getLevel()
      var pos = event.getPos()
      var lb = lv.kjs$getBlock(pos)
      if (lb) {
        var a = ''
        try { a = String(typeof lb.kjs$getId === 'function' ? lb.kjs$getId() : lb.id) } catch (eA) { a = '' }
        if (a && a.indexOf(':') > 0) return a
        var b = String(lb.id || '')
        if (b && b.indexOf(':') > 0) return b
      }
    } catch (e0) {}
    try {
      var lv2 = event.getLevel()
      var st = lv2.getBlockState(event.getPos())
      var bl = st.getBlock()
      var key = bl.kjs$getKey()
      var k = String(key.location())
      if (k && k.indexOf(':') > 0) return k
    } catch (e1) {}
    return ''
  }

  // ── 이벤트 1: 공격 (AttackEntityEvent) ───────────────────────────
  function onAttack(event) {
    var p = playerOf(event)
    var r = restrictionInRrpg(p)
    if (!r) return false
    announce(p, r, 'attack', 1200)
    return true
  }

  // ── 이벤트 2: 우클릭 (RightClickItem / RightClickBlock) ──────────
  function onUseItem(event) {
    var p = playerOf(event)
    var r = restrictionInRrpg(p, eventHand(event))
    if (!r) return { cancel: false, r: null, p: p }
    announce(p, r, 'use', 1200)
    return { cancel: true, r: r, p: p }
  }
  function onUseBlock(event) {
    var p = playerOf(event)
    var r = restrictionInRrpg(p, eventHand(event))
    if (!r) return { cancel: false, r: null, p: p }
    if (isPassBlock(blockIdAt(event))) return { cancel: false, r: r, p: p }
    announce(p, r, 'useblock', 1200)
    return { cancel: true, r: r, p: p }
  }

  // ── 이벤트 3: 받는 피해 (LivingIncomingDamageEvent) ──────────────
  //   스킬의 직접 피해(hurt) · 화살 피해까지 막는 최종 방어
  function onIncomingDamage(event) {
    var victim = null
    try { victim = event.getEntity() } catch (e0) {}
    if (!victim) return false
    var src = null
    try { src = event.getSource() } catch (e1) {}
    if (!src) return false
    var attacker = null
    var direct = null
    try { attacker = src.getEntity() } catch (e2) {}
    try { direct = src.getDirectEntity() } catch (e3) {}
    if (!attacker && !direct) return false
    if (attacker === victim) return false
    // 간접 피해(투사체·소환수·장판): 꼬리표가 있으면 꼬리표로만 판정한다.
    if (direct && direct !== attacker) {
      var st = stampOf(direct)
      if (st) {
        if (!st.blocked) return false
        var who = isPlayerLike(attacker) ? attacker : ownerOf(direct)
        if (who) announce(who, { message: st.message, itemId: st.itemId, reason: 'stamp' }, 'hurt', 1200)
        return true
      }
      // 꼬리표 없는 기존 엔티티: 주인이 플레이어면 기존 방식(주손)으로 폴백, 아니면 통과.
      var ow = isPlayerLike(attacker) ? attacker : ownerOf(direct)
      if (!ow) return false
      var rf = restrictionInRrpg(ow, 'main')
      if (!rf) return false
      announce(ow, rf, 'hurt', 1200)
      return true
    }
    // 근접·직접 피해: 주손만 검사(왼손 방패·제한 무기 오탐 제거).
    if (!isPlayerLike(attacker)) return false
    var r = restrictionInRrpg(attacker, 'main')
    if (!r) return false
    announce(attacker, r, 'hurt', 1200)
    return true
  }

  // 일반 도구 전투 피해 제한 — RRPG에서 도구(직업 무기 표 밖 곡괭이·도끼·삽·괭이)로
  // 때리면 피해 1로 캡. 생활 월드는 자유. 블록 채굴은 건드리지 않는다.
  function onBeforeHurtTool(event) {
    var target = null
    try { target = event.entity } catch (e0) {}
    if (!target) { try { target = event.getEntity() } catch (e1) {} }
    if (!target || entityDimId(target) !== DIM) return
    var src = null
    try { src = event.source } catch (e2) {}
    if (!src) { try { src = event.getSource() } catch (e3) {} }
    if (!src) return
    var attacker = null
    var direct = null
    try { attacker = src.getEntity() } catch (e4) {}
    try { direct = src.getDirectEntity() } catch (e5) {}
    if (!attacker || !isPlayerLike(attacker) || attacker === target) return
    if (direct && direct !== attacker) return
    var id = ''
    try { id = W.stackId(attacker.mainHandItem) } catch (e6) {}
    if (!id || typeof W.isToolId !== 'function' || !W.isToolId(id)) return
    var dmg = NaN
    try { dmg = Number(event.getDamage()) } catch (e7) {}
    if (isNaN(dmg)) { try { dmg = Number(event.damage) } catch (e8) {} }
    if (!(dmg > 1)) return
    try { if (typeof event.setDamage === 'function') { event.setDamage(1); return } } catch (e9) {}
    try { event.damage = 1 } catch (e10) {}
  }

  // ── 이벤트 4: 손에 든 상태 안내 (10틱마다 확인, 처음 들었을 때 1회) ──
  var HOLD_STATE = {}
  var tickCount = 0
  function onPlayerTick(event) {
    tickCount++
    if (tickCount % 10 !== 0) return
    var p = null
    try { p = event.player } catch (e0) {}
    if (!p || !isPlayerLike(p)) return
    var uid = uuidStr(p) || playerName(p)
    if (!uid) return
    var r = restrictionInRrpg(p)
    if (!r) { delete HOLD_STATE[uid]; return }
    var sig = String(r.itemId || '') + '|' + String(r.reason || '') + '|' + String(r.need || '') +
      '|' + String(r.reqLevel || '') + '|' + String(r.level || '')
    if (HOLD_STATE[uid] === sig) return
    HOLD_STATE[uid] = sig
    try { p.displayClientMessage(Text.of(String(r.message)), true) } catch (eMsg) {}
  }

  // ── 이벤트 등록 ──────────────────────────────────────────────────
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.AttackEntityEvent', function (event) {
      var cancel = false
      safe('attack', function () { cancel = onAttack(event) })
      if (cancel) event.setCanceled(true)
    })
  } catch (eReg1) { console.error(TAG + ' AttackEntityEvent 등록 실패: ' + eReg1) }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickItem', function (event) {
      var res = null
      safe('rc_item', function () { res = onUseItem(event) })
      if (res && res.cancel) event.setCanceled(true)
    })
  } catch (eReg2) { console.error(TAG + ' RightClickItem 등록 실패: ' + eReg2) }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickBlock', function (event) {
      var res = null
      safe('rc_block', function () { res = onUseBlock(event) })
      if (res && res.cancel) {
        try { if (InteractionResultCls && typeof event.setCancellationResult === 'function') event.setCancellationResult(InteractionResultCls.SUCCESS) } catch (eRes) {}
        event.setCanceled(true)
      }
    })
  } catch (eReg3) { console.error(TAG + ' RightClickBlock 등록 실패: ' + eReg3) }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent', function (event) {
      var cancel = false
      safe('incoming', function () { cancel = onIncomingDamage(event) })
      if (cancel) event.setCanceled(true)
    })
  } catch (eReg4) { console.error(TAG + ' LivingIncomingDamageEvent 등록 실패: ' + eReg4) }

  try {
    PlayerEvents.tick(function (event) {
      safe('tick', function () { onPlayerTick(event) })
    })
  } catch (eReg5) { console.error(TAG + ' PlayerEvents.tick 등록 실패: ' + eReg5) }

  try {
    EntityEvents.spawned(function (event) {
      safe('spawned', function () {
        var ent = null
        try { ent = event.getEntity() } catch (e0) {}
        if (!ent) { try { ent = event.entity } catch (e1) {} }
        if (ent) stampEntity(ent)
      })
    })
  } catch (eReg6) { console.error(TAG + ' EntityEvents.spawned 등록 실패: ' + eReg6) }

  try {
    EntityEvents.beforeHurt(function (event) {
      safe('tool_hurt', function () { onBeforeHurtTool(event) })
    })
  } catch (eReg7) { console.error(TAG + ' EntityEvents.beforeHurt 등록 실패: ' + eReg7) }

  console.info(TAG + ' 로드 완료 — RRPG 차원 직업별·레벨별 무기 제한 (공용 기본 검 6종 · 생활 월드 무제한 · 공격/우클릭/피해/스킬 차단)')
})()
