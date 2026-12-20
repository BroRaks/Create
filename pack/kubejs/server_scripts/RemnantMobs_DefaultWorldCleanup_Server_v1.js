// kubejs/server_scripts/RemnantMobs_DefaultWorldCleanup_Server_v1.js
// 🧹 Remnants: RPG Mobs 3.3.0 — 기본 월드 + RRPG 차원 몹의 Remnants 레벨 데이터 제거 (v1 · 2026-12-20, RRPG 추가 2026-12-21)
//
// ── 왜 필요한가 ───────────────────────────────────────────────
//   · Remnants 는 pack/config/remnant_mobs/levels.json 의 dimensions 밴드로 차원별 몹 레벨 범위를 정한다.
//     이 팩은 기본 월드 3종을 min 0 / max 0 으로 막아 두었다 → 그 차원 몹은 Lv.0 Common:
//       스탯 배수 0(스탯 변화 없음) · 등급 없음(min_level 1 미만) · 특성 없음 · 커스텀 이름 없음 ·
//       추가 드랍/경험치 배수 없음(ranks.json Common = 1.0 / 0롤) · Hunter's Moon 레벨 보너스도 0~0 클램프.
//   · 2026-12-21: RRPG 차원도 자체 RPG 레벨 시스템(RpgLevel_Server_v1.js)으로 교체되어
//     kubejs:rrpg 밴드도 0/0 으로 껐다. 구역 레벨(초원 Lv.1~4 등)과 'Lv.' 이름표는
//     자체 시스템이 맡고, 이 스크립트가 RRPG 몹의 잔여 Remnants 데이터(이름표·스탯)까지 지운다.
//     (예전 초원 포자쟁이 Lv.21·체력 55 가 Remnants 차원 밴드 1~60 때문이었다.)
//   · 다만 Remnants 는 레벨 0 몹에도 MobData(엔티티 태그 'remnant_mobs:data|…')를 붙이고
//     Network.syncMob 으로 클라이언트에 보내 이름표 Plate 를 그리게 한다(기본 client.json
//     nameplates.common_distance 12 → 12칸 안에서 "0 좀비 + 체력바").
//     이 스크립트가 기본 월드에서 그 MobData 를 지워, Remnants 가 아예 손대지 않은 몹처럼 만든다.
//     (이름표는 자체 RpgLevel_Client 가 그리므로 Remnants 이름표는 전부 지운다.)
//
// ── jar 바이트코드에서 확인한 동작 시점 · 저장 방식 ────────────
//   (remnant_mobs-neoforge-1.21.1-3.3.0.jar — MobMixin·LivingEntityMixin·MobLeveler·RemnantsEvents)
//   · 저장: MobMixin 이 Mob 에 붙인 전용 필드 remnants$state(MobState — data/checked/decoded/fromSpawner) +
//           엔티티 태그('remnant_mobs:data|…', 'remnant_mobs.<rank>', 'remnant_mobs.trait.<trait>') +
//           AttributeModifier id 'remnant_mobs:level' / 'remnant_mobs:rank' / 'remnant_mobs.<trait>'.
//           persistentData·Attachment 가 아니다 → KubeJS 에서 값만 지워 되돌릴 수 없다.
//   · 적용: MobMixin.finalizeSpawn 이 아니라 LivingEntityMixin.tick 이다.
//           몹의 첫 틱에 MobState.checked == false 이면 MobLeveler.firstTick(ServerLevel, Mob) 이
//           레벨·등급·특성·스탯을 계산해 set() → store() + Stats.apply() + Network.syncMob().
//           즉 EntityEvents.spawned(EntityJoinLevelEvent) 시점에는 아직 Remnants 데이터가 없으므로
//           그 자리에서 취소·삭제가 불가능하다. (spawned 는 항상 firstTick 보다 먼저다.)
//   · 제거: MobLeveler.reset(Mob) 은 공개 정적 메서드로
//             ① remnant_mobs:data| / remnant_mobs.* 태그 제거 ② Stats.clear(모든 remnant_mobs:* 모디파이어 제거)
//             ③ MobState.data = null ④ RemnantBars.remove ⑤ Network.syncMob(빈 payload → 클라이언트 이름표 제거)
//           를 하고 MobState.checked 는 그대로 둔다 → 같은 개체에 다시 계산되지 않는다.
//   · 그래서 spawned(EntityJoinLevelEvent — 디스크에서 불러온 몹에도 발생: loadedFromDisk) 에서 대기열에 넣고,
//     ServerEvents.tick 마다 태그가 붙었는지 확인한 뒤(첫 틱 계산 직후) MobLeveler.reset 을 부른다.
//   · MobLeveler.reset 이 실패해도(모드 업데이트로 클래스가 바뀐 경우 등) levels.json 밴드 0 이 이미
//     스탯·등급·특성·이름·드랍을 막고 있다. 피해는 "0 이름표가 남는 것" 뿐이며 모든 호출은 try/catch 로 감싼다.
//
// ── 범위 ──────────────────────────────────────────────────────
//   기본 월드 3종(minecraft:overworld · minecraft:the_nether · minecraft:the_end)과
//   RRPG 차원(kubejs:rrpg)의 Mob 만. 다른 차원(예: Abyssal/모드 차원)은 건드리지 않는다.
//
// ── 로그 ──────────────────────────────────────────────────────
//   logs/kubejs/server.log → [RemnantCleanup] 으로 시작하는 줄 (실패 시 1회만)
(() => {
  var TAG = '[RemnantCleanup]'

  // 대상: 기본 월드 3종 + RRPG 차원 (둘 다 Remnants 밴드 0/0)
  var DEFAULT_DIMS = {
    'minecraft:overworld': true,
    'minecraft:the_nether': true,
    'minecraft:the_end': true,
    'kubejs:rrpg': true
  }

  // Remnants 가 붙이는 엔티티 태그 접두사 (MobLeveler.store / MobLeveler.reset 기준)
  var DATA_TAG = 'remnant_mobs:data|'
  var TAG_PREFIX = 'remnant_mobs.'

  var MAX_AGE = 60     // 대기열 수명(틱) — 이 안에 데이터가 안 붙으면(비적대·소환수 소유 등) 버림
  var MAX_QUEUE = 512  // 대기열 상한 — 폭주해도 메모리·틱 비용 고정
  var TAG_GUARD = 64   // 태그 순회 상한

  var PENDING = []          // [ [ent, age], ... ]
  var MobClass = null       // null = 미로드, undefined = 로드 실패
  var MobLevelerClass = undefined  // undefined = 미로드, null = 로드 실패
  var WARNED = {}

  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }

  // Life_Server_v6 · RpgModSpawnBlock_Server_v1 과 같은 방식 (이 빌드에서 level.dimension 은 문자열)
  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) return String(typeof d === 'function' ? d().location() : d)
    } catch (e1) {}
    try { return String(level.dimension().location()) } catch (e2) {}
    return ''
  }

  function entityDim(ent, event) {
    var lv = null
    try { lv = event.getLevel() } catch (e0) { lv = null }
    if (!lv) { try { lv = event.level } catch (e1) { lv = null } }
    var d = levelDimId(lv)
    if (d) return d
    try { d = levelDimId(ent.level) } catch (e2) { d = '' }
    if (d) return d
    try { d = levelDimId(ent.getLevel()) } catch (e3) { d = '' }
    return d
  }

  function isMob(ent) {
    if (!ent) return false
    if (MobClass === null) {
      try { MobClass = Java.loadClass('net.minecraft.world.entity.Mob') } catch (e0) { MobClass = undefined }
    }
    if (!MobClass) return false
    try { return ent instanceof MobClass } catch (e1) { return false }
  }

  function mobLevelerClass() {
    if (MobLevelerClass !== undefined) return MobLevelerClass
    try {
      MobLevelerClass = Java.loadClass('com.nightbeam.remnants.mobs.mob.MobLeveler')
    } catch (e0) {
      MobLevelerClass = null
      warnOnce('leveler', e0)
    }
    return MobLevelerClass
  }

  function isAliveMob(ent) {
    if (!ent) return false
    try { if (typeof ent.isAlive === 'function' && !ent.isAlive()) return false } catch (e0) {}
    try { if (typeof ent.isRemoved === 'function' && ent.isRemoved()) return false } catch (e1) {}
    return true
  }

  // 엔티티 태그(Set<String>)에 remnant_mobs:data|… 또는 remnant_mobs.* 가 있으면 true
  function hasRemnantTag(ent) {
    try {
      var tags = ent.getTags()
      if (!tags) return false
      var it = tags.iterator()
      var n = 0
      while (it.hasNext() && n < TAG_GUARD) {
        n++
        var s = String(it.next())
        if (s.indexOf(DATA_TAG) === 0 || s.indexOf(TAG_PREFIX) === 0) return true
      }
    } catch (e0) {}
    return false
  }

  function onSpawned(event) {
    try {
      var ent = null
      try { ent = event.getEntity() } catch (e0) { ent = null }
      if (!ent) { try { ent = event.entity } catch (e1) { ent = null } }
      if (!ent) return
      if (!isMob(ent)) return
      var dim = entityDim(ent, event)
      if (DEFAULT_DIMS[dim] !== true) return
      if (PENDING.length >= MAX_QUEUE) PENDING.shift()
      PENDING.push([ent, 0])
    } catch (e) {
      warnOnce('spawned', e)
    }
  }

  // 매 서버 틱 — 첫 틱 계산이 끝난 대기 몹의 Remnants 데이터를 지운다
  function sweep() {
    if (PENDING.length === 0) return
    var ML = null
    var keep = []
    for (var i = 0; i < PENDING.length; i++) {
      var ent = PENDING[i][0]
      var age = PENDING[i][1] + 1
      if (!isAliveMob(ent) || age > MAX_AGE) continue
      if (hasRemnantTag(ent)) {
        if (ML === null) ML = mobLevelerClass()
        if (ML) {
          try {
            ML.reset(ent)
          } catch (eR) {
            warnOnce('reset', eR)
          }
        }
        // reset 성공·실패 모두 여기서 끝 — 다시 기다리지 않는다 (실패해도 밴드 0 이 스탯을 막고 있다)
        continue
      }
      keep.push([ent, age])
    }
    PENDING = keep
  }

  try {
    EntityEvents.spawned(function (event) { onSpawned(event) })
  } catch (eReg) {
    console.error(TAG + ' EntityEvents.spawned 등록 실패: ' + eReg)
  }

  try {
    ServerEvents.tick(function (event) { sweep() })
  } catch (eTick) {
    console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eTick)
  }

  console.info(TAG + ' 로드 완료 — 기본 월드(오버월드·네더·엔드) + RRPG 차원 Remnants 잔여 데이터 정리 활성')
})()
