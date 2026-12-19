// kubejs/server_scripts/NoEndermanGrief_Server_v1.js
// 👾 엔더맨 블록 집기·설치 차단 — 엔더맨(minecraft:enderman)만, 모드 추가 없이 (v1)
//
// ── 왜 만드나 ──────────────────────────────────────────────────
//   형락님 요청(2026-12-19): "엔더맨 흙블럭같은거 못들고 가고 설치못하게하는 모드나 설정 넣어버려"
//   모드 추가 없이 KubeJS 서버 스크립트로 엔더맨만 막는다.
//   크리퍼 폭발 · 주민 농사 · 좀비 문 부수기 등 다른 몹의 블록 행동은 건드리지 않는다.
//
// ── 어떻게 막나 (2중) ───────────────────────────────────────────
//   1) 집기 차단 — ServerEvents.tags('block'):
//        minecraft:enderman_holdable 블록 태그를 통째로 비운다(event.removeAll).
//        바닐라 EndermanTakeBlockGoal 은 대상 블록이 이 태그에 속하는지 보고 집어 들기 때문에
//        (1.21.1 EnderMan$EndermanTakeBlockGoal.tick → BlockTags.ENDERMAN_HOLDABLE),
//        태그가 비면 어떤 블록도 집을 수 없다. 모드가 태그에 넣은 블록까지 함께 비워진다.
//   2) 설치 차단 (이미 블록을 들고 있는 엔더맨 포함) — NativeEvents.onEvent:
//        NeoForge EntityMobGriefingEvent 에서 event.getEntity() 가 minecraft:enderman 일 때만
//        event.setCanGrief(false) 로 바꾼다.
//        NeoForge 는 엔더맨의 집기·설치 목표(EndermanTakeBlockGoal.canUse /
//        EndermanLeaveBlockGoal.canUse)가 엔더맨의 몹 그리핑 허용 여부를 EventHooks.canEntityGrief →
//        EntityMobGriefingEvent 로 물어보게 패치했고, canGrief() 가 false 면 두 목표 모두
//        시작하지 않는다. 그래서 태그가 비기 전부터 블록을 들고 있던 엔더맨도 설치하지 못한다.
//
// ── 확인한 클래스 시그니처 (이 팩 jar 바이트코드 직접 확인) ─────
//   · net.neoforged.neoforge.event.entity.EntityMobGriefingEvent (neoforge-universal.jar)
//       public EntityMobGriefingEvent(Level, Entity)
//       public boolean isMobGriefingEnabled()
//       public void setCanGrief(boolean)
//       public boolean canGrief()
//       extends EntityEvent → public Entity getEntity()
//     취소 가능한 이벤트가 아니다(setCanceled 없음) — setCanGrief(false) 로 막는다.
//   · EventHooks.canEntityGrief(Level, Entity): EntityMobGriefingEvent 를 EVENT_BUS 에 던져
//     canGrief() 결과를 그대로 돌려준다.
//   · KubeJS 2101.7.2
//       ServerEvents.tags(target, handler) → TagKubeEvent.removeAll(ResourceLocation)
//       NativeEvents.onEvent(Class, Consumer) — 게임 버스(NeoForge.EVENT_BUS) 리스너 등록
//
// ── 건드리지 않는 것 ───────────────────────────────────────────
//   · 엔더맨이 아닌 모든 엔티티 (EntityMobGriefingEvent 에서 타입이 enderman 이 아니면 return)
//   · 엔더맨의 순간이동 · 공격 · 아이템 드롭 등 블록 집기/설치 외 행동
//   · /gamerule mobGriefing 값 자체 (전역 설정은 바꾸지 않는다)
//
// ── 로그 ──────────────────────────────────────────────────────
//   logs/kubejs/server.log → [NoEndermanGrief] 로 시작하는 줄
(() => {
  var TAG = '[NoEndermanGrief]'
  var ENDERMAN_ID = 'minecraft:enderman'
  var HOLDABLE_TAG = 'minecraft:enderman_holdable'

  // 1) 집기 차단 — 엔더맨이 집어 들 수 있는 블록 태그를 비운다
  try {
    ServerEvents.tags('block', function (event) {
      try {
        event.removeAll(HOLDABLE_TAG)
      } catch (e) {
        console.error(TAG + ' enderman_holdable 태그를 비우지 못했습니다: ' + e)
      }
    })
  } catch (eTag) {
    console.error(TAG + ' ServerEvents.tags 등록 실패: ' + eTag)
  }

  // 2) 설치 차단 — 블록을 들고 있는 엔더맨이 놓지 못하게
  //    EntityMobGriefingEvent 는 취소 이벤트가 아니라 setCanGrief(false) 로 막는다.
  var ENTITY_TYPE_ENDERMAN = 0
  var ENDERMAN_CLASS = 0

  function entityTypeEnderman() {
    if (ENTITY_TYPE_ENDERMAN !== 0) return ENTITY_TYPE_ENDERMAN
    try { ENTITY_TYPE_ENDERMAN = Java.loadClass('net.minecraft.world.entity.EntityType').ENDERMAN || null } catch (e1) { ENTITY_TYPE_ENDERMAN = null }
    return ENTITY_TYPE_ENDERMAN
  }

  function endermanClass() {
    if (ENDERMAN_CLASS !== 0) return ENDERMAN_CLASS
    try { ENDERMAN_CLASS = Java.loadClass('net.minecraft.world.entity.monster.EnderMan') || null } catch (e2) { ENDERMAN_CLASS = null }
    return ENDERMAN_CLASS
  }

  // 문자열이 'entity.minecraft.enderman' 처럼 와도 'ns:path' 부분만 뽑아 비교한다 (ItemCleanup_Server_v1.js 와 같은 방식)
  function resIdOf(raw) {
    var lower = String(raw || '').toLowerCase()
    var colon = lower.indexOf(':')
    if (colon < 0) return ''
    var start = colon - 1
    while (start >= 0) {
      var ch = lower.charAt(start)
      if ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch === '_' || ch === '.' || ch === '-') start--
      else break
    }
    var end = colon + 1
    while (end < lower.length) {
      var c2 = lower.charAt(end)
      if ((c2 >= 'a' && c2 <= 'z') || (c2 >= '0' && c2 <= '9') || c2 === '_' || c2 === '.' || c2 === '-' || c2 === '/') end++
      else break
    }
    return lower.substring(start + 1, end)
  }

  function entityIdOf(en) {
    var raw = ''
    try { raw = String(en.type) } catch (e3) { raw = '' }
    if (!raw) { try { raw = String(en.getType().kjs$getId()) } catch (e4) { raw = '' } }
    if (!raw) { try { raw = String(en.getType()) } catch (e5) { raw = '' } }
    return resIdOf(raw)
  }

  function isEnderman(en) {
    if (en == null) return false
    var t = entityTypeEnderman()
    if (t) {
      try { if (t.equals(en.getType())) return true } catch (e6) {}
    }
    var id = entityIdOf(en)
    if (id === ENDERMAN_ID) return true
    if (id !== '') return false
    var c = endermanClass()
    if (c) {
      try { if (en instanceof c) return true } catch (e7) {}
    }
    return false
  }

  ;(function registerMobGriefingHook() {
    var EventClass = null
    try { EventClass = Java.loadClass('net.neoforged.neoforge.event.entity.EntityMobGriefingEvent') } catch (eC) { EventClass = null }
    if (!EventClass) {
      console.error(TAG + ' EntityMobGriefingEvent 클래스를 찾지 못했습니다 — 설치 차단은 꺼집니다.')
      return
    }
    if (typeof NativeEvents === 'undefined' || !NativeEvents || !NativeEvents.onEvent) {
      console.error(TAG + ' NativeEvents 가 없습니다 — 설치 차단은 꺼집니다.')
      return
    }
    NativeEvents.onEvent(EventClass, function (event) {
      try {
        var entity = null
        try { entity = event.getEntity() } catch (e0) { entity = null }
        if (!isEnderman(entity)) return // 엔더맨이 아니면 절대 건드리지 않는다
        event.setCanGrief(false)
      } catch (e) {
        console.error(TAG + ' EntityMobGriefingEvent 처리 오류: ' + e)
      }
    })
    console.info(TAG + ' 엔더맨 블록 설치 차단 등록 (EntityMobGriefingEvent → setCanGrief(false))')
  })()

  console.info(TAG + ' 로드 완료 — 엔더맨만 블록 집기(minecraft:enderman_holdable 비움)와 설치(EntityMobGriefingEvent) 차단')
})()
