// kubejs/server_scripts/RRPG_NoVanillaLoot_Server_v1.js
// 🚫 모험·보스 차원 바닐라 아이템 드롭 · 바닐라 경험치 구슬 차단 (v1 · 2026-12-24)
//
//   형락님: "모험월드 몹들 아이템 떨구지말고 기본마크경험치도 떨구지마"
//
// ── 무엇을 막나 ──────────────────────────────────────────────────
//   · kubejs:rrpg · kubejs:rrpg_boss 차원에서 플레이어가 아닌 LivingEntity 가 죽을 때
//       ① LivingDropsEvent → event.setCanceled(true)  : 바닐라 아이템 드롭 완전 차단
//       ② LivingExperienceDropEvent → setDroppedExperience(0) + setCanceled(true) : 바닐라 경험치 구슬 차단
//   · 보스 처치 전용 보상·서버 스크립트가 직접 주는 보상(give / addItem / sendData)은 이 이벤트와 무관 — 그대로 유지.
//   · RRPG 레벨 경험치는 RpgLevel_Server 가 persistentData 로 직접 적립 — 그대로 유지.
//   · 생활 월드(minecraft:overworld · the_nether · the_end)는 100% 무간섭 (드롭·XP 정상).
//   · 플레이어 사망(j>아이템 드롭)도 건드리지 않는다 — 대상은 !(entity instanceof Player) 뿐.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · cancel 은 try/catch 밖에서.
(function () {
  'use strict'
  var TAG = '[RRPG노드랍]'
  var BLOCK_DIMS = { 'kubejs:rrpg': 1, 'kubejs:rrpg_boss': 1 }
  var STATS = { dropsBlocked: 0, expBlocked: 0, itemTossBlocked: 0 }

  function warnOnce(key, err) {
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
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
    try { d = levelDimId(ent.level) } catch (e0) {}
    if (!d) { try { d = levelDimId(ent.getLevel()) } catch (e1) {} }
    return d
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e0) {}
    try { if (typeof x.isPlayer === 'function' && x.isPlayer()) return true } catch (e1) {}
    try { if (String(x.type) === 'minecraft:player') return true } catch (e2) {}
    try { if (typeof x.getType === 'function' && String(x.getType()) === 'minecraft:player') return true } catch (e3) {}
    return false
  }
  function entityOf(event) {
    var ent = null
    try { ent = event.getEntity() } catch (e0) {}
    if (!ent) { try { ent = event.entity } catch (e1) {} }
    return ent
  }

  // ① 아이템 드롭 차단 — LivingDropsEvent (취소 가능)
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingDropsEvent', function (event) {
      var block = false
      try {
        var ent = entityOf(event)
        if (!ent) return
        if (isPlayerLike(ent)) return
        if (BLOCK_DIMS[entityDimId(ent)] !== 1) return
        block = true
        STATS.dropsBlocked++
      } catch (eD) { warnOnce('drops', eD) }
      if (block) event.setCanceled(true)
    })
  } catch (eReg1) { console.error(TAG + ' LivingDropsEvent 등록 실패: ' + eReg1) }

  // ② 바닐라 경험치 구슬 차단 — LivingExperienceDropEvent (경험치 0 + 취소)
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingExperienceDropEvent', function (event) {
      var block = false
      try {
        var ent = entityOf(event)
        if (!ent) return
        if (isPlayerLike(ent)) return
        if (BLOCK_DIMS[entityDimId(ent)] !== 1) return
        block = true
        STATS.expBlocked++
        try { event.setDroppedExperience(0) } catch (eSet) {}
      } catch (eX) { warnOnce('exp', eX) }
      if (block) event.setCanceled(true)
    })
  } catch (eReg2) { console.error(TAG + ' LivingExperienceDropEvent 등록 실패: ' + eReg2) }

  // ③ Q(key.drop) 아이템 버리기 서버 이중 차단 — ItemEvents.dropped (ItemTossEvent)
  //   · 클라(RpgHud_Client_v1.js)가 keyDrop 입력을 소비하지만, 다른 경로/지연 패킷으로도 아이템이 버려지지 않게 서버에서 한 번 더 취소
  //   · 모험(kubejs:rrpg)·보스(kubejs:rrpg_boss) 차원의 플레이어만 — 생활 월드 100% 무간섭
  try {
    if (typeof ItemEvents !== 'undefined' && ItemEvents && typeof ItemEvents.dropped === 'function') {
      ItemEvents.dropped(function (event) {
        var block = false
        try {
          var p = null
          try { p = event.entity } catch (e0) {}
          if (!p) { try { p = event.getEntity() } catch (e1) {} }
          if (!p) { try { p = event.player } catch (e2) {} }
          if (!p) return
          if (!isPlayerLike(p)) return
          if (BLOCK_DIMS[entityDimId(p)] !== 1) return
          block = true
          STATS.itemTossBlocked++
        } catch (eT) { warnOnce('itemdrop', eT) }
        if (block) event.cancel()
      })
    }
  } catch (eReg3) { console.error(TAG + ' ItemEvents.dropped 등록 실패: ' + eReg3) }

  // QA·다른 스크립트가 읽을 수 있는 참조 (기존 global 객체의 속성만 채운다)
  try {
    if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.srv) {
      global.RRPGWorld.srv.noVanillaLoot = {
        BLOCK_DIMS: BLOCK_DIMS,
        STATS: STATS,
        isPlayerLike: isPlayerLike,
        entityDimId: entityDimId
      }
    }
  } catch (eBridge) {}

  console.info(TAG + ' 로드 완료 — kubejs:rrpg · kubejs:rrpg_boss 바닐라 아이템 드롭·경험치 구슬 0 (생활 월드 무간섭)')
})()
