// kubejs/client_scripts/RpgWeaponFx_Client_v1.js
// ⚔️ RRPG 무기 평타 이펙트 — 클라이언트 (v3 · 2026-12-24 · 공속 쿨다운 엄수 + 바닐라 swing 감지)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   ① 공속 쿨다운 게이트 (2026-12-24 · 형락님 "마우스 광클해도 공속따라 때려져야해")
//      · RRPG 차원(kubejs:rrpg · kubejs:rrpg_boss)에서 근접 무기를 들었을 때,
//        무기 공격 속도(툴팁 표기 값 · RpgGearStats.attackSpeedOf)로 계산한 쿨다운 1000/attackSpeed ms(50ms 틱 정렬)가
//        차기 전에는 다음 공격이 절대 발동하지 않는다.
//      · 좌클릭(InteractionKeyMappingTriggered.isAttack) → 쿨다운 중이면 이벤트를 취소(바닐라 startAttack 차단).
//      · 홀드 자동 공격(continueAttack) → 틱마다 감시하다 쿨다운 중에 시작된 스윙을 되돌리고(swinging/attackAnim 0),
//        가능하면 mc.missTime 도 잠근다. → 모션·참격 FX·스윙 패킷 0.
//      · 쿨다운이 차면 항상 풀 스윙(1인칭 모션 + 3D 초승달 참격 FX)과 100% 풀 피해가 들어간다.
//      · 생활 월드(overworld · nether · end)와 활·석궁·도구·맨손은 100% 바닐라 그대로.
//   ② RRPG 차원에서 클라이언트 틱마다 바닐라 좌클릭 스윙(player.swinging / swingTime 리셋)을 감지해
//      서버로 `rpg:weapon_fx` { act:'swing' } 를 보낸다(90ms 디바운스). 서버(RpgWeaponFx_Server_v1.js)가
//      같은 공속 쿨다운을 2차로 강제하고 콤보 단계를 계산해 rpg:combat_motion 패킷으로 3D 참격 이미지(RaksFx)와
//      raks_mobs 독자 무기 모션(CombatMotionClient · FirstPersonSwingRenderer)을 띄운다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · global 새 키 없음.
(function () {
  var CH = 'rpg:weapon_fx'
  var DIM = 'kubejs:rrpg'
  var DIM_BOSS = 'kubejs:rrpg_boss'
  var TAG = '[RPG무기FX-클라] '
  var CLIENT_DEBOUNCE_MS = 90
  var ATTACK_TICK_MS = 50
  var ATTACK_INTERVAL_FALLBACK_MS = 650
  var ATTACK_GRACE_MS = 160

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  function clientDimId() {
    var out = ''
    try {
      var lv = mc.level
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

  function isRrpgDim(dim) {
    return dim === DIM || dim === DIM_BOSS
  }

  function idOfStack(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    try { var id = String(st.id === undefined || st.id === null ? '' : st.id); return (id === 'undefined' || id === 'null') ? '' : id } catch (e1) {}
    return ''
  }

  // ── 공속 쿨다운 계산 — RpgGearStats(툴팁 공격 속도 표) 와 1:1 ────────
  function gsShared() {
    try { if (typeof global !== 'undefined' && global && global.RpgGearStats) return global.RpgGearStats } catch (e0) {}
    return null
  }
  function attackSpeedOfItem(itemId) {
    if (!itemId) return 0
    var G = gsShared()
    try {
      if (G && typeof G.attackSpeedOf === 'function') {
        var v = Number(G.attackSpeedOf(itemId, null)) || 0
        if (v > 0) return v
      }
    } catch (e1) {}
    return 0
  }
  function attackIntervalOfItem(itemId) {
    if (!itemId) return 0
    var G = gsShared()
    try {
      if (G && typeof G.attackIntervalMs === 'function') {
        var v = Number(G.attackIntervalMs(itemId, null)) || 0
        if (v > 0) return v
      }
    } catch (e1) {}
    var sp = attackSpeedOfItem(itemId)
    if (sp > 0) return Math.ceil((1000 / sp) / ATTACK_TICK_MS) * ATTACK_TICK_MS
    return 0
  }
  function pathOfId(id) {
    var s = String(id || '').toLowerCase()
    var i = s.indexOf(':')
    return i >= 0 ? s.substring(i + 1) : s
  }
  function isBowLike(id) {
    var p = pathOfId(id)
    if (!p) return false
    return p === 'bow' || p === 'crossbow' || (p.length > 4 && p.substring(p.length - 4) === '_bow') ||
      (p.length > 9 && p.substring(p.length - 9) === '_crossbow') || p.indexOf('crossbow') >= 0
  }
  function isToolLike(id) {
    var p = pathOfId(id)
    if (!p) return false
    if (p === 'axe' || p === 'pickaxe' || p === 'shovel' || p === 'hoe' || p === 'shears' || p === 'flint_and_steel') return true
    if (p.length > 4 && p.substring(p.length - 4) === '_axe') return true
    if (p.length > 7 && p.substring(p.length - 7) === 'pickaxe') return true
    if (p.length > 7 && p.substring(p.length - 7) === '_shovel') return true
    if (p.length > 4 && p.substring(p.length - 4) === '_hoe') return true
    return false
  }
  /** 근접 공속 쿨다운 대상인가 — 활·석궁·도구·표에 없는 비무기는 제외(바닐라 그대로). */
  function isGatedWeapon(id) {
    if (!id) return false
    if (isBowLike(id)) return false
    if (isToolLike(id)) return false
    return attackSpeedOfItem(id) > 0
  }

  // ── 상태 ────────────────────────────────────────────────────────
  var wasSwinging = false
  var prevSwingTime = 0
  var lastSentAt = 0
  var sentCount = 0
  // 공속 게이트 상태
  var lastAttackMs = 0
  var graceUntil = 0
  var prevSwGate = false
  var prevStGate = 0
  var allowedClicks = 0
  var blockedClicks = 0
  var blockedSwings = 0
  var revertedAnim = 0

  function resetGate() {
    lastAttackMs = 0
    graceUntil = 0
    prevSwGate = false
    prevStGate = 0
  }

  /** 초단위 쿨다운 판정: 아직 공속 간격이 안 찼는가. */
  function inCooldown(now, iv) {
    return lastAttackMs > 0 && iv > 0 && now - lastAttackMs < iv - 1
  }

  // ① 좌클릭(공격 키) — NeoForge InteractionKeyMappingTriggered 취소로 바닐라 startAttack 자체를 막는다
  function onAttackKeyTriggered(event) {
    try {
      if (!event) return
      var isAtk = false
      try { isAtk = !!event.isAttack() } catch (e0) { isAtk = false }
      if (!isAtk) return
      var pl = mc.player
      if (!pl) return
      var dim = clientDimId()
      if (!isRrpgDim(dim)) return
      var id = ''
      try { id = idOfStack(pl.mainHandItem) } catch (e1) { id = '' }
      if (!id) { try { id = idOfStack(pl.getMainHandItem()) } catch (e2) { id = '' } }
      if (!isGatedWeapon(id)) return
      var iv = attackIntervalOfItem(id)
      if (!(iv > 0)) iv = ATTACK_INTERVAL_FALLBACK_MS
      var now = Date.now()
      if (inCooldown(now, iv)) {
        blockedClicks++
        try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (e3) {}
        return
      }
      lastAttackMs = now
      graceUntil = now + ATTACK_GRACE_MS
      allowedClicks++
    } catch (e) { logOnce('attackKey', e) }
  }

  // ② 틱: 홀드 자동 공격(continueAttack) 감시 + 공속 게이트 + 바닐라 swing 감지 → swing 패킷
  function onClientTick() {
    try {
      var pl = mc.player
      if (!pl) { wasSwinging = false; prevSwingTime = 0; resetGate(); return }
      var dim = clientDimId()
      if (!isRrpgDim(dim)) { wasSwinging = false; prevSwingTime = 0; resetGate(); return }

      var now = Date.now()
      var id = ''
      try { id = idOfStack(pl.mainHandItem) } catch (eI0) { id = '' }
      if (!id) { try { id = idOfStack(pl.getMainHandItem()) } catch (eI1) { id = '' } }
      var gated = isGatedWeapon(id)
      var iv = gated ? attackIntervalOfItem(id) : 0
      if (gated && !(iv > 0)) iv = ATTACK_INTERVAL_FALLBACK_MS

      var sw = false
      var stime = 0
      try { sw = !!pl.swinging } catch (eS) { sw = false }
      try { stime = Number(pl.swingTime) } catch (eT) { stime = 0 }
      if (!isFinite(stime)) stime = 0

      var allowedNow = false
      if (gated) {
        var freshGate = sw && (!prevSwGate || stime < prevStGate)
        prevSwGate = sw
        prevStGate = sw ? stime : 0
        if (freshGate) {
          if (inCooldown(now, iv) && now > graceUntil) {
            // 쿨다운 중 시작된 스윙(홀드 자동 공격 등) — 되돌린다: 모션·FX·패킷 0
            blockedSwings++
            try { pl.swinging = false; revertedAnim++ } catch (eR0) {}
            try { pl.swingTime = 0 } catch (eR1) {}
            try { pl.attackAnim = 0 } catch (eR2) {}
            try { pl.oAttackAnim = 0 } catch (eR3) {}
            sw = false
            stime = 0
            prevSwGate = false
            prevStGate = 0
          } else {
            // 허용된 스윙(클릭 게이트 통과 또는 쿨다운 완료 후 홀드 자동 공격) — 이 시각을 쿨다운 기준으로 기록
            lastAttackMs = now
            graceUntil = 0
            allowedNow = true
          }
        }
        if (inCooldown(now, iv)) {
          // 바닐라 홀드 공격을 잠시 멈춘다 (필드 접근 불가 환경이면 위 되돌리기가 막는다)
          try { if (mc.missTime !== undefined) mc.missTime = 2 } catch (eMt) {}
        }
      } else {
        prevSwGate = sw
        prevStGate = sw ? stime : 0
      }

      // ── 바닐라 swing 감지 → rpg:weapon_fx swing ──
      var fresh = false
      if (sw) {
        if (!wasSwinging) fresh = true
        else if (stime < prevSwingTime) fresh = true
      }
      wasSwinging = sw
      prevSwingTime = sw ? stime : 0
      if (!fresh) return
      if (gated && !allowedNow && inCooldown(now, iv) && now > graceUntil) return
      if (now - lastSentAt < CLIENT_DEBOUNCE_MS) return
      lastSentAt = now
      sentCount++
      try { if (typeof pl.sendData === 'function') pl.sendData(CH, { act: 'swing' }) } catch (eSend) { logOnce('send', eSend) }
    } catch (e) { logOnce('tick', e) }
  }

  try {
    if (ClientEvents.tick) ClientEvents.tick(function () { onClientTick() })
  } catch (eTick) { console.error(TAG + ' ClientEvents.tick 등록 실패: ' + eTick) }
  try {
    if (ClientEvents.loggedIn) ClientEvents.loggedIn(function () { wasSwinging = false; prevSwingTime = 0; lastSentAt = 0; resetGate() })
  } catch (eLogin) {}

  // 공속 게이트 — 좌클릭(공격 키) 이벤트 구독
  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      var EVT_ATK_KEY = 'net.neoforged.neoforge.client.event.InputEvent$InteractionKeyMappingTriggered'
      var atkHandler = function (event) { onAttackKeyTriggered(event) }
      try { NativeEvents.onEvent(EVT_ATK_KEY, atkHandler) } catch (eN1) {
        try { NativeEvents.onEvent('LOWEST', EVT_ATK_KEY, atkHandler) } catch (eN2) {}
      }
    }
  } catch (eRegKey) { logOnce('attackKeyReg', eRegKey) }

  // 점검용 핸들 (파일 지역 변수 — global 에는 아무것도 쓰지 않는다: 클라 스크립트 global 새 키 금지)
  var API = {
    CH: CH,
    CLIENT_DEBOUNCE_MS: CLIENT_DEBOUNCE_MS,
    ATTACK_TICK_MS: ATTACK_TICK_MS,
    ATTACK_INTERVAL_FALLBACK_MS: ATTACK_INTERVAL_FALLBACK_MS,
    ATTACK_GRACE_MS: ATTACK_GRACE_MS,
    poll: function () { onClientTick() },
    reset: function () { wasSwinging = false; prevSwingTime = 0; lastSentAt = 0; sentCount = 0; resetGate(); allowedClicks = 0; blockedClicks = 0; blockedSwings = 0; revertedAnim = 0 },
    sentCount: function () { return sentCount },
    dimOf: function () { return clientDimId() },
    isRrpgDim: function (d) { return isRrpgDim(d) },
    // 공속 게이트 점검용
    attackSpeedOf: function (id) { return attackSpeedOfItem(id) },
    attackIntervalOf: function (id) { return attackIntervalOfItem(id) },
    isGatedWeapon: function (id) { return isGatedWeapon(id) },
    onAttackKeyTriggered: function (event) { onAttackKeyTriggered(event) },
    lastAttackAt: function () { return lastAttackMs },
    gateStats: function () { return { allowed: allowedClicks, blocked: blockedClicks, blockedSwings: blockedSwings, revertedAnim: revertedAnim } }
  }
  // (API 는 파일 지역 핸들 — 클라 스크립트는 global 새 키를 만들지 않는다)

  console.info(TAG + '클라 v3 준비 완료 — 공속 쿨다운 게이트(광클·홀드 차단) + 바닐라 swing 감지 → ' + CH + ' (RRPG/보스 차원 전용)')
})()
