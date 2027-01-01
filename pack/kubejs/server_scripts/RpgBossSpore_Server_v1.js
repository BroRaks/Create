// kubejs/server_scripts/RpgBossSpore_Server_v1.js
// 🍄 RRPG 4구역 늪지 보스 「균사체 포자 군주」 — 서버 (v1 · 1.5.36)
//   필요: startup_scripts/RpgBossSpore_Shared_v1.js (스펙·패턴·보상·채널)
//         startup_scripts/RpgLevel_Shared_v1.js · RpgJob_Shared_v1.js (레벨·직업)
//         client_scripts/RpgBossSpore_Client_v1.js (배너·비네트 연출)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   1) 아레나 「균사체 심장부」 — 보스 전용 차원 kubejs:rrpg_boss · 난이도별 슬롯 (보통 0,64,0) · 반경 38(지름 77) · 낙사 방지 석재 테두리+배리어
//      · 거대 버섯 10그루 · 남쪽 퇴장 포탈 · 처음 입장할 때 자동 생성한다(forceload 포함).
//      (1.5.43 이전 옛 아레나 r24 가 있던 kubejs:rrpg 외해 (1600,40) 자리는 이제 아무것도 짓지 않는다 —
//       남은 블록·엔티티·forceload 는 RRPG_OldIslandCleanup_Server_v1.js 가 1회 자동 정리한다.)
//   2) 늪지 보스 텔포진 (500, 38) — 반경 4.5 안에 0.5초 서 있거나 우클릭하면
//      파티원(16블록 안 · RRPG)과 함께 아레나로 입장한다.
//   3) 보스 소환 — raks_mobs:spore_lord (GeckoLib 「균사체 공포 기사왕」) + CustomName 없음(언어 이름) + CustomNameVisible:0b + 태그 rrpg_boss·rrpg_boss_spore
//      + persistentData raks_rpg_mob_level=20 · raks_rpg_mob_zone=4 · raks_rpg_mob_kind='boss'
//      · 가상 HP 16,000(raks_boss_hp/raks_boss_max_hp) — 실제 엔티티 최대 체력 1024(바닐라 상한)에 비율로 동기화
//      · RRPG 방어 쉬움 8 / 보통 12 / 어려움 18 (ARMOR_TOUGHNESS · def/(def+50) 13.8/19.4/26.5% · 2027-01-01) · 넉백 저항 0.8 · 철 주괴 회복 차단 · 블록 파괴 0 · 보스 타겟은 Player.class 하나뿐(소환수·다른 몹 절대 공격 안 함).
//      → RpgLevel 이름표·처치 경험치(보스 ×20) · RpgBossMeter 딜 미터가 그대로 연동된다.
//   4) 1페이즈(100→50%): 포자 내려찍기(원형 r4.0) · 균사 뿌리 휩쓸기(전방 120° r7.0)
//      · 독포자 탄막(3파). 문구 없이 장판·이펙트·전용 사운드로만 표현.
//      2페이즈(50%→): 2초 무적 포효 + 진홍/네온 마젠타 파티클 전환 → 포자 소환(최대 3마리 · 쿨 38초 · 첫 소환 10초 뒤)
//      · 균사 지진(연속 도넛 3중) · 광역 포자 폭발(전장 예고 2.5초 · 청록 안전 구역 3곳 r2.4).
//   5) 보상 — 확정(균사체 포자 코어 1~2 · 강화석 8~12) + 확률(마력 결정·성공률 보석·파괴 방지석
//      · 균사왕의 도끼창·포자군주의 인장·균사핵 목걸이) + 첫 처치 확정(도끼창 1 + 포자 코어 2).
//      보스 경험치 2,640 은 RpgLevel 처치 경험치가 지급한다(파티 50% 공유).
//   6) 전멸 · 8분 초과 · 처치 후 복귀 + 60초 리셋.
//   7) OP 명령어: /RRPG보스 소환 · /RRPG보스 입장 · /RRPG보스 정리 · /RRPG보스 상태
//   8) 2027-01-01 (추가 22번) — 「보스 던전」 UI 상태에 난이도 슬롯별 재도전 쿨타임 남은 ms(cooldownMs · cooldownTotalMs)를 실어
//      보내 클라가 입장 버튼 위에 '재도전까지 42초 / 1분 05초' 실시간 카운트다운 배너를 그리고 버튼을 잠근다
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음.
(function () {
  var S = (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null
  if (!S) {
    console.error('[균사체포자군주] startup_scripts/RpgBossSpore_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[균사체포자군주]'
  var DIM = S.DIM
  var PAD_DIM = S.PAD_DIM || 'kubejs:rrpg'
  // 2026-12-29 형락님 "군주 지우고\n공허꽃도 군주처럼 창뜨고 입장할꺼야"
  //   → 늪지 (500,38) 균사체 포자 군주 입구 포탈/제단·파티클·시각효과 비활성화 (보스 전투·아레나 코드는 그대로 둔다 · 추후 다른 구역 재사용).
  //   기존 월드의 잔존 블록은 RRPG_OldIslandCleanup_Server_v1.js (rrpg_cleanup_old_i2i3_v1 · /RRPG구섬정리) 가 정리.
  //   OP 명령 /RRPG보스 (관리자용 UI) 는 남겨 둔다.
  var PAD_ENABLED = false
  var B = S.BOSS
  var P = S.PAD
  var A = S.ARENA
  var D = S.DUNGEON
  var PAT = S.PAT
  var COL = S.COLORS
  var CH_FX = S.CH.FX
  var CH_UI = 'rpg:boss_dungeon'
  var CH_ACT = 'rpg:boss_dungeon_act'
  var AC = S.arenaCenter('normal')
  var AX = AC.x
  var AZ = AC.z
  var AY = AC.y
  var BOSSBAR_BASE = 'rrpg_spore:lord'
  var BOSSBAR_ID = BOSSBAR_BASE
  var DIFF_KEYS = (S.diffKeys ? S.diffKeys() : ['easy', 'normal', 'hard'])
  var DEFAULT_DIFF = (S.defaultDiff ? S.defaultDiff() : 'easy')   // 2026-12-24 3단계 난이도 — 기본값 「쉬움」
  var EASY_PAT = {}   // 쉬움 전용 패턴 캐시 (예고 ×1.30 · 연속 포격 7발)
  var PI2 = Math.PI * 2
  var DEG = Math.PI / 180

  // ── 상태 ────────────────────────────────────────────────────────
  var TICK = 0
  var FIGHT = null
  var COOLDOWN_UNTIL = 0
  var PENDING_SPAWN_AT = -1
  var PAD_DWELL = {}
  // ★ 입구 포탈 재진입 락 — 창을 열어 줬거나 플레이어가 닫기/ESC(close)를 보내면 잠긴다.
  //   포탈 트리거 반경(＋마진) 밖으로 완전히 나가고 최소 1.5초 유예가 지나야 풀린다.
  //   { blocked: true, sinceMs, graceUntilMs }
  var PORTAL_LOCK = {}
  var PORTAL_LOCK_GRACE_MS = 1500
  var PORTAL_EXIT_MARGIN = 0.9
  var RETURN_QUEUE = []
  // 플레이어별 보스전 입장 순간 좌표 { uuid: { dim, x, y, z, yaw, pitch } } — 복귀는 항상 이 자리로
  var ENTRY_POS = {}
  var LAST_COOLDOWN_MSG = {}
  var ARENA_STAT = { built: 0, blocks: 0 }
  var LAST_END = { reason: '', tick: 0, at: 0 }
  var WARNED = {}
  // 가상 체력 풀 — 바닐라 max_health 속성 상한 1024 때문에 실제 HP 는 1024 로 두고
  // 진짜 체력(16,000)은 엔티티 persistentData 에 저장한다.
  var BK_HP = 'raks_boss_hp'
  var BK_MAX = 'raks_boss_max_hp'
  var PENDING_FINISH = null      // bossHp <= 0 → 다음 틱에 확정 처치(보상+kill)
  var FINISH_KILLING = false     // 확정 처치용 hurt 는 beforeHurt 가 막지 않는다
  // 퇴장 포탈 잠금 표시(바닥 블록 어둡게/원래대로) — null = 아직 동기화 전
  var EXIT_VIS_LOCKED = null
  var OVERFLOW_RATIO = {}        // 실제 HP(1024) 초과 한 방 피해의 가상 피해 환산 비율
  // ── 보스방 1파티 독점 락 ───────────────────────────────────────
  //   같은 종류 보스(spore_lord)는 동시에 한 파티(또는 솔플 1인)만 입장 가능.
  //   해제: 보스 처치 · 전멸 · 시간 종료 · 보스방 인원 0명 · 서버 재시작 · OP /RRPG보스 정리.
  var ROOM_LOCK = null           // { partyId, ownerUuid, ownerName, members:[uuid], diff, atTick }
  var UI_WATCH = {}              // uuid -> { untilTick, diff } — 「보스 던전」 UI 를 보고 있는 플레이어
  var DAILY_KEY = 'rrpg_boss_daily_v1'   // "uuid|YYYY-MM-DD|count" 줄들 (Asia/Seoul 날짜)
  var LAST_CLOCK_SEC = -1

  // ══════════════════════════════════════════════════════════════
  //  ★ 2026-12-24 난이도별 독립 슬롯 (normal · hard)
  //   보통 1파티 + 어려움 1파티가 같은 차원의 서로 다른 아레나(0,0 vs +800,0)에서
  //   동시에 입장·전투·클리어·보상받는다.
  //   아래 전역 변수(FIGHT · ROOM_LOCK · COOLDOWN_UNTIL · PENDING_SPAWN_AT · PENDING_FINISH ·
  //   LAST_CLOCK_SEC · EXIT_VIS_LOCKED) 와 아레나 좌표(AX/AZ/AY), BOSSBAR_ID 는
  //   "지금 바인딩된 슬롯(CUR_SLOT)"의 값이다. bindSlot(key) / saveSlot() 으로 슬롯을 갈아 끼운다.
  //   (기본 바인딩은 항상 'normal' — 기존 코드·QA 호출은 그대로 보통 슬롯을 본다)
  // ══════════════════════════════════════════════════════════════
  var SLOTS = {}
  var CUR_SLOT = 'normal'
  function newSlot(key) {
    return {
      diff: key, fight: null, lock: null, cooldownUntil: 0, pendingSpawnAt: -1,
      pendingFinish: null, lastClockSec: -1, exitVisLocked: null
    }
  }
  function normDiff(key) {
    var k = String(key || DEFAULT_DIFF)
    if (DIFF_KEYS.indexOf(k) < 0) k = DEFAULT_DIFF
    return k
  }
  function slotOf(key) {
    var k = normDiff(key)
    if (!SLOTS[k]) SLOTS[k] = newSlot(k)
    return SLOTS[k]
  }
  function saveSlot() {
    var s = SLOTS[CUR_SLOT]
    if (!s) return
    s.fight = FIGHT; s.lock = ROOM_LOCK; s.cooldownUntil = COOLDOWN_UNTIL; s.pendingSpawnAt = PENDING_SPAWN_AT
    s.pendingFinish = PENDING_FINISH; s.lastClockSec = LAST_CLOCK_SEC; s.exitVisLocked = EXIT_VIS_LOCKED
  }
  function bindSlot(key) {
    var k = normDiff(key)
    if (CUR_SLOT !== k) saveSlot()
    var s = slotOf(k)
    CUR_SLOT = k
    FIGHT = s.fight; ROOM_LOCK = s.lock; COOLDOWN_UNTIL = s.cooldownUntil; PENDING_SPAWN_AT = s.pendingSpawnAt
    PENDING_FINISH = s.pendingFinish; LAST_CLOCK_SEC = s.lastClockSec; EXIT_VIS_LOCKED = s.exitVisLocked
    var c = S.arenaCenter(k)
    AX = c.x; AZ = c.z; AY = c.y
    BOSSBAR_ID = (k === 'normal') ? BOSSBAR_BASE : (BOSSBAR_BASE + '_' + k)
    return s
  }
  function withSlot(key, fn) {
    var prev = CUR_SLOT
    bindSlot(key)
    var r
    try { r = fn() } finally {
      saveSlot()
      if (prev !== CUR_SLOT) bindSlot(prev)
    }
    return r
  }
  // 좌표 → 슬롯 키 (아레나 중심에서 r+14 안이면 그 슬롯)
  function slotAt(x, z) {
    var px = Number(x), pz = Number(z)
    if (!isFinite(px) || !isFinite(pz)) return ''
    for (var i = 0; i < DIFF_KEYS.length; i++) {
      var k = DIFF_KEYS[i]
      var c = S.arenaCenter(k)
      var dx = px - c.x, dz = pz - c.z
      var rr = A.r + 14
      if (dx * dx + dz * dz <= rr * rr) return k
    }
    return ''
  }
  function slotOfEnt(ent) {
    if (!ent) return ''
    try { return slotAt(ent.x, ent.z) } catch (e) { return '' }
  }
  for (var _si = 0; _si < DIFF_KEYS.length; _si++) slotOf(DIFF_KEYS[_si])
  bindSlot('normal')
  saveSlot()

  // ── 자바 클래스 ────────────────────────────────────────────────
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var AttributesCls = loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var MobClz = null
  try { MobClz = loadClass('net.minecraft.world.entity.Mob') } catch (eMobCls) { MobClz = null }
  var OperationCls = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
  var ResourceLocationCls = loadClass('net.minecraft.resources.ResourceLocation')
  var BlockPosCls = loadClass('net.minecraft.core.BlockPos')
  var DustCls = loadClass('net.minecraft.core.particles.DustParticleOptions')
  var Vec3fCls = loadClass('org.joml.Vector3f')
  var Vec3Cls = loadClass('net.minecraft.world.phys.Vec3')
  var ParticleTypesCls = loadClass('net.minecraft.core.particles.ParticleTypes')
  // 속도 설정 — KubeJS 2101 은 3-double setDeltaMovement 에 @RemapForJS("setMotion") 이 붙어 JS 에 안 보인다.
  //   실기 "Can't find method ... 3-double 오버로드" 오류를 재현 → Vec3 인자로만 호출한다.
  function setVelocity(e, vx, vy, vz) {
    if (!e) return false
    var x = Number(vx), y = Number(vy), z = Number(vz)
    if (!isFinite(x)) x = 0
    if (!isFinite(y)) y = 0
    if (!isFinite(z)) z = 0
    if (Vec3Cls) {
      try {
        if (typeof e.setDeltaMovement === 'function') { e.setDeltaMovement(new Vec3Cls(x, y, z)); return true }
      } catch (e0) {}
    }
    try { if (typeof e.setMotion === 'function') { e.setMotion(x, y, z); return true } } catch (e1) {}
    return false
  }
  var SoundEventsCls = loadClass('net.minecraft.sounds.SoundEvents')
  var SoundSourceCls = loadClass('net.minecraft.sounds.SoundSource')
  var FTBTeamsAPI = loadClass('dev.ftb.mods.ftbteams.api.FTBTeamsAPI')
  var McTeamRank = loadClass('dev.ftb.mods.ftbteams.api.TeamRank')
  var OP_ADD = OperationCls ? OperationCls.ADD_VALUE : null
  var OP_MULT_BASE = OperationCls ? OperationCls.ADD_MULTIPLIED_BASE : null

  // ── 공통 도우미 ────────────────────────────────────────────────
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
  }
  function rl(path) {
    if (!ResourceLocationCls) return null
    try { return ResourceLocationCls.parse(path) } catch (e) {}
    try {
      var cut = path.indexOf(':')
      return ResourceLocationCls.fromNamespaceAndPath(path.substring(0, cut), path.substring(cut + 1))
    } catch (e2) {}
    return null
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
    try { d = levelDimId(ent.level) } catch (e1) {}
    if (d) return d
    try { d = levelDimId(ent.getLevel()) } catch (e2) {}
    return d
  }
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
  }
  function collectInto(src, out) {
    if (!src) return
    try {
      var it = src.iterator()
      while (it.hasNext()) out.push(it.next())
      return
    } catch (e2) {}
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        for (var i = 0; i < n; i++) out.push(src.get(i))
        return
      }
    } catch (e1) {}
    try {
      if (src.length !== undefined) {
        for (var j = 0; j < src.length; j++) out.push(src[j])
      }
    } catch (e3) {}
  }
  function playersOf(server) {
    var out = []
    if (!server) return out
    try { collectInto(server.players, out) } catch (e1) {}
    if (out.length === 0) { try { collectInto(server.getPlayers(), out) } catch (e2) {} }
    if (out.length === 0) { try { collectInto(server.getPlayerList().getPlayers(), out) } catch (e3) {} }
    return out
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
  function nameOf(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    try { if (p && p.scoreboardName) return String(p.scoreboardName) } catch (e2) {}
    return '플레이어'
  }
  function tell(p, text) { try { if (p && typeof p.tell === 'function') p.tell(String(text)) } catch (e) {} }
  function actionBar(p, text) { try { p.displayClientMessage(Text.of(String(text)), true) } catch (e) {} }
  function hasTag(ent, tag) {
    try {
      var tags = ent.getTags()
      if (!tags) return false
      var it = tags.iterator()
      var n = 0
      while (it.hasNext() && n < 64) {
        n++
        if (String(it.next()) === tag) return true
      }
    } catch (e) {}
    return false
  }
  function entityKey(ent) {
    try {
      var id = Number(ent.getId())
      if (isFinite(id)) return Math.floor(id)
    } catch (e0) {}
    return -1
  }
  function dist2(ax, az, bx, bz) {
    var dx = Number(ax) - Number(bx), dz = Number(az) - Number(bz)
    return dx * dx + dz * dz
  }
  function alive(p) {
    if (!p) return false
    try { if (typeof p.isAlive === 'function') return !!p.isAlive() } catch (e0) {}
    try { return Number(p.getHealth()) > 0 } catch (e1) {}
    return true
  }
  function isCreative(p) {
    try { if (typeof p.isCreative === 'function' && p.isCreative()) return true } catch (e0) {}
    return false
  }
  function cmd(server, c) {
    if (!server || typeof server.runCommandSilent !== 'function') return false
    try { server.runCommandSilent(String(c)); return true } catch (e) { return false }
  }
  function entityIdOf(ent) {
    try { return String(ent.type) } catch (e) {}
    return ''
  }
  function isMobEntity(ent) {
    if (!ent || !MobClz) return false
    try { return ent instanceof MobClz } catch (e1) { return false }
  }
  // ── 아레나 잡몹 차단 ────────────────────────────────────────────
  function isBossProtected(ent) {
    if (!ent) return false
    // rrpg_dragon_boss = OP 테스트용 삼두 흑요석 드래곤 — 포자 군주 전투 시작 시 잡몹 정리에서 제외.
    return hasTag(ent, B.tag) || hasTag(ent, B.tagBoss) || hasTag(ent, B.tagAdd) || hasTag(ent, 'rrpg_boss_minion') || hasTag(ent, 'rrpg_dragon_boss')
  }
  function inArenaClear(x, z, pad) {
    var dx = Number(x) - AX, dz = Number(z) - AZ
    if (!isFinite(dx) || !isFinite(dz)) return false
    var r = A.r + (pad || 6)
    return (dx * dx + dz * dz) <= r * r
  }
  // 두 아레나(보통·어림움) 중 하나의 반경+pad 안인가 — 스폰 차단처럼 슬롯 바인딩 없이 쓰는 곳용
  function inAnyArenaClear(x, z, pad) {
    for (var i = 0; i < DIFF_KEYS.length; i++) {
      var c = S.arenaCenter(DIFF_KEYS[i])
      var dx = Number(x) - c.x, dz = Number(z) - c.z
      if (!isFinite(dx) || !isFinite(dz)) continue
      var r = A.r + (pad || 6)
      if (dx * dx + dz * dz <= r * r) return true
    }
    return false
  }
  function inArenaClearY(y) {
    var v = Number(y)
    if (!isFinite(v)) return true
    return v >= AY - 6 && v <= AY + 48
  }
  // 아레나 반경(+6) 안의 보스·소환수가 아닌 모든 Mob 자동 제거
  function purgeArenaJunk(server) {
    var lv = server ? server.getLevel(DIM) : null
    if (!lv) return 0
    var all = allEntitiesOf(lv)
    var n = 0
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !alive(e)) continue
      if (isPlayerLike(e)) continue
      if (!isMobEntity(e)) continue
      if (isBossProtected(e)) continue
      var ex = Number(e.x), ey = Number(e.y), ez = Number(e.z)
      if (!inArenaClear(ex, ez, 6)) continue
      if (!inArenaClearY(ey)) continue
      try { e.discard(); n++ } catch (eD) {}
    }
    if (n > 0) safe('arena_purge', function () { console.info(TAG + ' 아레나 반경 ' + (A.r + 6) + ' 안 잡몹 ' + n + '마리 자동 제거') })
    return n
  }

  // ── 파티 (FTB Teams) ───────────────────────────────────────────
  function partyMemberUuids(p) {
    var out = []
    if (!FTBTeamsAPI) return out
    try {
      var api = FTBTeamsAPI.api()
      if (!api || !api.isManagerLoaded()) return out
      var mgr = api.getManager()
      if (!mgr) return out
      var opt = mgr.getTeamForPlayer(p)
      if (!opt || !opt.isPresent()) return out
      var team = opt.get()
      if (!team || !team.isPartyTeam()) return out
      if (McTeamRank) {
        var ranks = [McTeamRank.OWNER, McTeamRank.OFFICER, McTeamRank.MEMBER]
        for (var i = 0; i < ranks.length; i++) {
          var map = team.getPlayersByRank(ranks[i])
          if (!map) continue
          var it = map.keySet().iterator()
          while (it.hasNext()) {
            var u = String(it.next())
            if (out.indexOf(u) < 0) out.push(u)
          }
        }
      }
      if (out.length === 0) {
        var set = team.getMembers()
        var it2 = set.iterator()
        while (it2.hasNext()) out.push(String(it2.next()))
      }
    } catch (e) { warnOnce('party', e) }
    return out
  }
  // 입장하는 본인 + 파티원(16블록 안 · RRPG 차원 · 살아 있음)
  function partyNear(server, p, radius) {
    var out = [p]
    var pu = uuidStr(p)
    var members = partyMemberUuids(p)
    if (!members || members.length <= 1) return out
    var players = playersOf(server)
    var r2 = Number(radius) * Number(radius)
    for (var i = 0; i < players.length; i++) {
      var q = players[i]
      if (!q || q === p || !isPlayerLike(q)) continue
      var qu = uuidStr(q)
      if (!qu || qu === pu) continue
      if (members.indexOf(qu) < 0) continue
      if (entityDimId(q) !== PAD_DIM) continue
      if (!alive(q)) continue
      if (dist2(q.x, q.z, p.x, p.z) > r2) continue
      out.push(q)
    }
    return out
  }

  // ── 아레나 플레이어 ────────────────────────────────────────────
  function arenaPlayers(server, extra) {
    var out = []
    var players = playersOf(server)
    var ex = (extra === undefined) ? 2 : Number(extra)
    var rr = A.r + ex
    var r2 = rr * rr
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p || !isPlayerLike(p)) continue
      if (entityDimId(p) !== DIM) continue
      if (!alive(p)) continue
      if (dist2(p.x, p.z, AX, AZ) > r2) continue
      out.push(p)
    }
    return out
  }

  // ── 파티클 · 소리 ──────────────────────────────────────────────
  var DUST_OK = true
  var DUST_CACHE = {}
  function makeDust(rgb, scale) {
    if (!DUST_OK || !DustCls || !Vec3fCls) return null
    if (!rgb || rgb.length < 3) return null
    var key = Math.round(rgb[0] * 40) + '_' + Math.round(rgb[1] * 40) + '_' + Math.round(rgb[2] * 40) + '_' + Math.round(scale * 10)
    if (DUST_CACHE[key] !== undefined) return DUST_CACHE[key]
    try {
      var v = new Vec3fCls(rgb[0], rgb[1], rgb[2])
      var d = new DustCls(v, scale)
      DUST_CACHE[key] = d
      return d
    } catch (e) {
      DUST_OK = false
      warnOnce('dust', e)
      DUST_CACHE[key] = null
      return null
    }
  }
  function particleByName(name) {
    if (!ParticleTypesCls) return null
    try {
      var pt = ParticleTypesCls[name]
      if (pt === undefined || pt === null) return null
      return pt
    } catch (e) { return null }
  }
  function sendP(level, pt, x, y, z, count, dx, dy, dz, speed) {
    // 2026-12-25 형락님 "파티클 다지우고" — 바닐라 particle 명령/파티클 전면 제거.
    //   모든 장판·폭발·기둥 연출은 raks_mobs RaksFx 3D (사각형 타일 + 수직 빛기둥) 으로만 그린다.
  }
  function dustPoint(level, x, y, z, rgb, scale, fallback) {
    var d = makeDust(rgb, scale)
    if (d) { sendP(level, d, x, y, z, 1, 0, 0, 0, 0); return }
    var pt = particleByName(fallback || 'WITCH')
    if (pt) sendP(level, pt, x, y, z, 1, 0, 0, 0, 0)
  }
  function dustRing(level, cx, cy, cz, radius, points, rgb, scale, fallback, phase) {
    if (!(radius > 0) || !(points > 0)) return
    var ph = Number(phase) || 0
    for (var i = 0; i < points; i++) {
      var ang = PI2 * i / points + ph
      dustPoint(level, cx + Math.cos(ang) * radius, cy, cz + Math.sin(ang) * radius, rgb, scale, fallback)
    }
  }
  function dustArc(level, cx, cy, cz, radius, halfRad, dirRad, points, rgb, scale, fallback) {
    if (!(radius > 0) || !(points > 0)) return
    for (var i = 0; i < points; i++) {
      var t = points > 1 ? (i / (points - 1)) : 0.5
      var ang = dirRad - halfRad + (halfRad * 2) * t
      dustPoint(level, cx + Math.cos(ang) * radius, cy, cz + Math.sin(ang) * radius, rgb, scale, fallback)
    }
  }
  function dustBurst(level, x, y, z, count, rgb, scale, spread, fallback) {
    var d = makeDust(rgb, scale)
    if (d) { sendP(level, d, x, y, z, count, spread, spread, spread, 0.02); return }
    var pt = particleByName(fallback || 'WITCH')
    if (pt) sendP(level, pt, x, y, z, count, spread, spread, spread, 0.02)
  }
  // ── 바닥 예고 장판 파티클 (고대비 · 고밀도 · 2026-12-23) ──────────
  //   구버전: Dust size 1.2~1.7 을 y+0.15 에 띄워 바닥에 묻혀 사실상 안 보였다.
  //   지금은 바닥 위 y+0.18~0.35 에 Dust(size 2.2~3.0) + flame/soul_fire_flame/
  //   dragon_breath/crit 를 촘촘히, 외곽에 작은 수직 기둥, 안전 구역은
  //   end_rod + glow + 밝은 청록 Dust 기둥/테두리로 멀리서도 구분되게 그린다.
  var TEL_FLAME = particleByName('FLAME')
  var TEL_SOUL = particleByName('SOUL_FIRE_FLAME')
  var TEL_DRAGON = particleByName('DRAGON_BREATH')
  var TEL_CRIT = particleByName('CRIT')
  var TEL_ENDROD = particleByName('END_ROD')
  var TEL_GLOW = particleByName('GLOW')

  function clampArena(x, z, margin) {
    var lim = A.r - (margin === undefined ? 0.35 : Number(margin))
    var dx = Number(x) - AX, dz = Number(z) - AZ
    var d = Math.sqrt(dx * dx + dz * dz)
    if (d > lim && d > 1e-6) {
      var f = lim / d
      return { x: AX + dx * f, z: AZ + dz * f, clamped: true }
    }
    return { x: Number(x), z: Number(z), clamped: false }
  }
  function teleDustAt(level, x, y, z, rgb, sz, fb, count) {
    var d = makeDust(rgb, sz)
    if (d) { sendP(level, d, x, y, z, count || 2, 0.12, 0.03, 0.12, 0); return }
    var pt = particleByName(fb || 'WITCH')
    if (pt) sendP(level, pt, x, y, z, count || 2, 0.12, 0.03, 0.12, 0)
  }
  function teleParticle(level, name, x, yOff, z) {
    var pt = null
    if (name === 'SOUL') pt = TEL_SOUL
    else if (name === 'DRAGON') pt = TEL_DRAGON
    else if (name === 'CRIT') pt = TEL_CRIT
    else if (name === 'END_ROD') pt = TEL_ENDROD
    else if (name === 'GLOW') pt = TEL_GLOW
    else if (name === 'NONE') pt = null
    else pt = TEL_FLAME
    if (pt) sendP(level, pt, x, AY + Number(yOff), z, 1, 0, 0, 0, 0)
  }
  function telePillar(level, x, z, rgb, kind, tall) {
    var p = clampArena(x, z, 0.35)
    teleDustAt(level, p.x, AY + 0.22, p.z, rgb, 2.4, 'FLAME', 2)
    teleParticle(level, kind === 'END_ROD' ? 'END_ROD' : 'FLAME', p.x, 0.32, p.z)
    teleParticle(level, kind === 'END_ROD' ? 'GLOW' : (kind === 'SOUL' ? 'SOUL' : 'FLAME'), p.x, 0.62, p.z)
    if (tall) {
      teleParticle(level, kind === 'END_ROD' ? 'END_ROD' : 'CRIT', p.x, 0.95, p.z)
      teleParticle(level, kind === 'END_ROD' ? 'END_ROD' : 'SOUL', p.x, 1.30, p.z)
    }
  }
  function teleRing(level, cx, cz, radius, rgb, size, opts) {
    if (!(radius > 0)) return
    var o = opts || {}
    var pts = o.points || Math.ceil(radius * 4.5)
    if (pts < 14) pts = 14
    if (pts > 56) pts = 56
    var y0 = (o.y === undefined) ? 0.22 : Number(o.y)
    var flame = o.flame || 'FLAME'
    var phase = Number(o.phase) || 0
    var doClamp = !!o.clamp
    var pillars = !!o.pillar
    var pillarEvery = o.pillarEvery || 6
    var tall = !!o.tall
    var fb = o.fallback || 'WITCH'
    var sz = size || 2.6
    var i, ang, x, z, p, a
    for (i = 0; i < pts; i++) {
      ang = PI2 * i / pts + phase
      x = cx + Math.cos(ang) * radius
      z = cz + Math.sin(ang) * radius
      p = doClamp ? clampArena(x, z, 0.3) : { x: x, z: z }
      teleDustAt(level, p.x, AY + y0, p.z, rgb, sz, fb, 2)
      if (i % 3 === 0) teleParticle(level, flame, p.x, y0 + 0.06, p.z)
      if (pillars && i % pillarEvery === 0) telePillar(level, p.x, p.z, rgb, flame, tall)
    }
  }
  function teleDisc(level, cx, cz, radius, rgb, size, spacing, opts) {
    if (!(radius > 0)) return
    var o = opts || {}
    var sp = Number(spacing) || 1.8
    var rings = Math.floor(radius / sp)
    if (rings < 1) rings = 1
    var doClamp = !!o.clamp
    var fb = o.fallback || 'WITCH'
    var sz = size || 2.4
    var y0 = (o.y === undefined) ? 0.20 : Number(o.y)
    var flame = o.flame || 'CRIT'
    var i, j, r, pts, ang, x, z, p
    for (i = 1; i <= rings; i++) {
      r = radius * i / (rings + 1)
      pts = Math.ceil(PI2 * r / sp)
      if (pts < 6) pts = 6
      if (pts > 40) pts = 40
      for (j = 0; j < pts; j++) {
        ang = PI2 * j / pts + (i % 2) * (PI2 / pts / 2)
        x = cx + Math.cos(ang) * r
        z = cz + Math.sin(ang) * r
        p = doClamp ? clampArena(x, z, 0.3) : { x: x, z: z }
        if ((i + j) % 3 === 0) teleParticle(level, flame, p.x, y0 + 0.08, p.z)
        teleDustAt(level, p.x, AY + y0, p.z, rgb, sz, fb, 2)
      }
    }
  }
  function teleFan(level, cx, cz, radius, halfRad, dirRad, rgb, size, opts) {
    var o = opts || {}
    var sz = size || 2.6
    var fb = o.fallback || 'WITCH'
    var flame = o.flame || 'FLAME'
    var doClamp = !!o.clamp
    var y0 = (o.y === undefined) ? 0.22 : Number(o.y)
    var i, t, ang, r, x, z, p
    var arcPts = Math.ceil(radius * halfRad * 2 / 0.8)
    if (arcPts < 20) arcPts = 20
    if (arcPts > 48) arcPts = 48
    for (i = 0; i < arcPts; i++) {
      t = arcPts > 1 ? i / (arcPts - 1) : 0.5
      ang = dirRad - halfRad + halfRad * 2 * t
      x = cx + Math.cos(ang) * radius
      z = cz + Math.sin(ang) * radius
      p = doClamp ? clampArena(x, z, 0.3) : { x: x, z: z }
      teleDustAt(level, p.x, AY + y0, p.z, rgb, sz, fb, 2)
      if (i % 3 === 0) teleParticle(level, flame, p.x, y0 + 0.06, p.z)
      if (i % 6 === 0 || i === arcPts - 1) telePillar(level, p.x, p.z, rgb, flame, false)
    }
    var fr = [0.55, 0.3], q, p2, n, spokes
    for (q = 0; q < fr.length; q++) {
      r = radius * fr[q]
      n = Math.ceil(arcPts * fr[q])
      if (n < 8) n = 8
      for (i = 0; i < n; i++) {
        t = n > 1 ? i / (n - 1) : 0.5
        ang = dirRad - halfRad + halfRad * 2 * t
        x = cx + Math.cos(ang) * r
        z = cz + Math.sin(ang) * r
        p2 = doClamp ? clampArena(x, z, 0.3) : { x: x, z: z }
        teleDustAt(level, p2.x, AY + y0, p2.z, rgb, sz - 0.2, fb, 2)
        if (i % 3 === 0) teleParticle(level, 'CRIT', p2.x, y0 + 0.05, p2.z)
      }
    }
    spokes = [-halfRad, 0, halfRad]
    for (q = 0; q < spokes.length; q++) {
      ang = dirRad + spokes[q]
      for (r = 1.6; r < radius; r += 1.1) {
        x = cx + Math.cos(ang) * r
        z = cz + Math.sin(ang) * r
        p2 = doClamp ? clampArena(x, z, 0.3) : { x: x, z: z }
        teleDustAt(level, p2.x, AY + y0, p2.z, rgb, sz - 0.2, fb, 2)
        if (q !== 1 && Math.round(r * 10) % 22 < 11) teleParticle(level, flame, p2.x, y0 + 0.04, p2.z)
      }
    }
  }
  function teleSafeZone(level, x, z, radius, phase) {
    var i, ang, px, pz, pts = 14, inner = 8
    for (i = 0; i < pts; i++) {
      ang = PI2 * i / pts + (Number(phase) || 0)
      px = x + Math.cos(ang) * radius
      pz = z + Math.sin(ang) * radius
      teleDustAt(level, px, AY + 0.22, pz, COL.safe, 2.8, 'GLOW', 2)
      teleParticle(level, (i % 2 === 0) ? 'END_ROD' : 'GLOW', px, 0.30, pz)
      if (i % 3 === 0) {
        teleParticle(level, 'END_ROD', px, 0.55, pz)
        teleParticle(level, 'GLOW', px, 1.05, pz)
        teleParticle(level, 'END_ROD', px, 1.55, pz)
      }
    }
    for (i = 0; i < inner; i++) {
      ang = PI2 * i / inner - (Number(phase) || 0)
      px = x + Math.cos(ang) * (radius * 0.55)
      pz = z + Math.sin(ang) * (radius * 0.55)
      teleDustAt(level, px, AY + 0.22, pz, COL.safeEdge, 2.5, 'GLOW', 2)
    }
    teleDustAt(level, x, AY + 0.24, z, COL.safeEdge, 2.8, 'GLOW', 3)
    teleParticle(level, 'GLOW', x, 0.32, z)
    teleParticle(level, 'END_ROD', x, 0.85, z)
    teleParticle(level, 'GLOW', x, 1.40, z)
    teleParticle(level, 'END_ROD', x, 1.95, z)
    teleParticle(level, 'END_ROD', x, 2.50, z)
  }
  var __sndEvCls = null
  try { __sndEvCls = Java.loadClass('net.minecraft.sounds.SoundEvent') } catch (eSndEv) { __sndEvCls = null }
  // 2026-12-25 — 사운드 이름 해석 보강: 1.21.1 SoundEvents 상수는 접두사가 없다(ENTITY_PLAYER_ATTACK_SWEEP → PLAYER_ATTACK_SWEEP).
  //   기존에는 ENTITY_/ITEM_/BLOCK_ 접두사 이름이 전부 null 이 되어 스킬·평타 사운드가 조용히 사라졌다.
  //   → ① 정확한 상수명 ② 접두사 제거 변형 ③ 레지스트리 id 직접 생성(minecraft:entity.player.attack.sweep) 순으로 찾는다.
  function soundOf(name) {
    var SE = SoundEventsCls
    if (!SE) return null
    try {
      var key = String(name || '')
      if (!key) return null
      var ev = null
      try { ev = SE[key] } catch (e0) { ev = null }
      if (ev === undefined || ev === null) {
        var alt = key.replace(/^(ENTITY_|ITEM_|BLOCK_|EVENT_)+/, '')
        if (alt && alt !== key) { try { ev = SE[alt] } catch (e1) { ev = null } }
      }
      if ((ev === undefined || ev === null) && __sndEvCls) {
        try {
          var RLc = Java.loadClass('net.minecraft.resources.ResourceLocation')
          var idStr = key.toLowerCase().replace(/_/g, '.')
          var rl = null
          try { rl = RLc.parse('minecraft:' + idStr) } catch (eRL1) { rl = RLc.fromNamespaceAndPath('minecraft', idStr) }
          ev = __sndEvCls.createVariableRangeEvent(rl)
        } catch (e2) { ev = null }
      }
      if (ev === undefined || ev === null) return null
      try { if (typeof ev.value === 'function') ev = ev.value() } catch (e3) {}
      return ev
    } catch (e) { return null }
  }
  function playSoundAt(level, name, vol, pitch, x, y, z) {
    try {
      var ev = soundOf(name)
      if (!ev || !level || typeof level.playSound !== 'function') return
      var src = SoundSourceCls ? SoundSourceCls.HOSTILE : null
      // 🔊 18번 사운드 믹서: '보스 / 전투' 배율을 받는 사람마다 곱해 보낸다 (실패 시 원래 브로드캐스트)
      try { var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null; if (ra && ra.srv && typeof ra.srv.playAt === 'function' && ra.srv.playAt(level, x, y, z, ev, src, vol, pitch, 'boss')) return } catch (eRa) {}
      level.playSound(null, x, y, z, ev, src, vol, pitch)
    } catch (e) {}
  }

  // ── 패킷 (서버 → 클라) ─────────────────────────────────────────
  function fxTo(p, payload) {
    if (!p || typeof p.sendData !== 'function') return false
    try { p.sendData(CH_FX, payload); return true } catch (e) { warnOnce('fx', e); return false }
  }
  function fxArena(server, payload, extra) {
    var list = arenaPlayers(server, extra === undefined ? 4 : extra)
    for (var i = 0; i < list.length; i++) fxTo(list[i], payload)
    return list.length
  }
  function fxArenaRaw(list, payload) {
    if (!list) return
    for (var i = 0; i < list.length; i++) fxTo(list[i], payload)
  }

  // ── 블록 배치 ──────────────────────────────────────────────────
  function setBlock(level, x, y, z, id) {
    if (!level) return false
    try {
      if (BlockPosCls) { level.setBlock(new BlockPosCls(x, y, z), id, 3); return true }
    } catch (e0) {}
    try { level.getBlock(x, y, z).set(id); return true } catch (e1) {}
    return false
  }
  function blockIdAt(level, x, y, z) {
    if (!level) return ''
    try {
      var b = level.getBlock(x, y, z)
      if (b) {
        var id = String(b.id)
        var cut = id.indexOf('[')
        if (cut >= 0) id = id.substring(0, cut)
        return id
      }
    } catch (e0) {}
    return ''
  }
  function isAirId(id) {
    return !id || id === 'minecraft:air' || id === 'minecraft:cave_air' || id === 'minecraft:void_air'
  }
  // 아레나 빌드 판정 — v4: 정중앙 균사 심장(마그마 단상) 0개 · 정중앙이 평평한 바닥.
  //   구 v3 아레나(중앙 shroomlight 심장 or 보스가 +9 에 있던 것)는 false → ensureArena 가 재생성.
  function isArenaBuilt(level) {
    if (!level) return false
    // 바닥: 정중앙도 crimson_nylium — 그 위 AY+1..AY+2 는 완전히 비어 있어야 한다(심장 없음)
    if (blockIdAt(level, AX, AY, AZ) !== 'minecraft:crimson_nylium') return false
    if (!isAirId(blockIdAt(level, AX, AY + 1, AZ))) return false
    if (!isAirId(blockIdAt(level, AX, AY + 2, AZ))) return false
    if (!isAirId(blockIdAt(level, AX + 1, AY + 1, AZ))) return false
    if (!isAirId(blockIdAt(level, AX, AY + 1, AZ + 1))) return false
    if (!isAirId(blockIdAt(level, AX - 1, AY + 1, AZ - 1))) return false
    if (blockIdAt(level, AX + 20, AY, AZ) !== 'minecraft:mycelium') return false
    // v3(반경 38 · 보스 전용 차원) + 낙사 방지 벽/배리어 확인 — 구 아레나(r14/r24)는 false → ensureArena 가 재생성
    var baseId = blockIdAt(level, AX + Math.round(A.r), AY + A.wallBaseY, AZ)
    if (baseId !== 'minecraft:mud_bricks' && baseId !== 'minecraft:deepslate_tiles' &&
        baseId !== 'minecraft:polished_blackstone_wall') return false
    if (blockIdAt(level, AX + Math.round(A.r), AY + A.wallBarrierFrom, AZ) !== 'minecraft:barrier') return false
    if (blockIdAt(level, AX + 35, AY, AZ) !== 'minecraft:mycelium') return false
    return true
  }
  function arenaMarked(server) {
    var key = S.arenaKeyOf ? S.arenaKeyOf(CUR_SLOT) : B.arenaKey
    try { return String(server.persistentData.getString(key) || '') === '1' } catch (e) { return false }
  }

  // 아레나 「균사체 심장부」 자동 생성 — kubejs:rrpg_boss (0,64,0) · 반경 38 · 낙사 방지 벽/배리어
  //   장식물(거대 버섯 10그루 · 장식 기둥 6개)은 전부 최외곽 테두리(r≥35) — 중앙 시야 비움.
  function ensureArena(server) {
    if (!server) return false
    var level = server.getLevel(DIM)
    if (!level) return false
    if (arenaMarked(server) && isArenaBuilt(level)) return true
    var fl = Math.ceil(A.clearR)
    cmd(server, 'execute in ' + DIM + ' run forceload add ' + (AX - fl) + ' ' + (AZ - fl) + ' ' + (AX + fl) + ' ' + (AZ + fl))
    var dx, dz, r, x, z, y, id, i, ang, mx, mz, ox, oz, ddx, ddz, k, cap, px, lim, mr, wy, seg, pa, pdiff, pr, pz2
    var R = Math.ceil(A.outerR)
    // 바닥 (mycelium 반경 24 + 테두리) · 지지층 2겹 · 위 공간 정리
    for (dx = -R; dx <= R; dx++) {
      for (dz = -R; dz <= R; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r > A.outerR) continue
        x = AX + dx; z = AZ + dz
        setBlock(level, x, AY - 2, z, 'minecraft:deepslate')
        setBlock(level, x, AY - 1, z, 'minecraft:deepslate')
        if (r > A.r + 0.6) id = 'minecraft:deepslate_tiles'
        else if (r > A.r) id = 'minecraft:crying_obsidian'
        else if (r >= A.floorRingA && r < A.floorRingA + 0.7) id = 'minecraft:deepslate_tiles'
        else if (r >= A.floorRingB && r < A.floorRingB + 0.7) id = 'minecraft:crimson_nylium'
        else if (r < 2.0) id = 'minecraft:crimson_nylium'
        else id = 'minecraft:mycelium'
        setBlock(level, x, AY, z, id)
        ARENA_STAT.blocks++
        for (y = AY + 1; y <= AY + 8; y++) setBlock(level, x, y, z, 'minecraft:air')
      }
    }
    // ★ 2026-12-24 v4: 중앙 균사 심장(shroomlight + 3×3 둔덕) 삭제 — 정중앙까지 평평하고 넓은 바닥.
    //   위 공간 정리 루프가 AY+1..AY+8 을 air 로 지우므로 구 아레나의 심장 블록도 재생성 때 자동 제거된다.
    // 외곽 테두리 거대 버섯 10그루 (반경 35.0~36.2 — 최외곽 r≥35 · 중앙 동선·남쪽 입퇴장 길 비움)
    for (i = 0; i < A.mushroomCount; i++) {
      ang = PI2 * i / A.mushroomCount + Math.PI / 3
      mr = A.mushroomRMin + ((i % 2) === 0 ? 0.4 : (A.mushroomRMax - A.mushroomRMin - 0.2))
      mx = Math.round(AX + Math.cos(ang) * mr)
      mz = Math.round(AZ + Math.sin(ang) * mr)
      cap = (i % 2 === 0) ? 'minecraft:red_mushroom_block' : 'minecraft:brown_mushroom_block'
      for (k = 0; k <= 2; k++) setBlock(level, mx, AY + 1 + k, mz, 'minecraft:mushroom_stem')
      for (ddx = -1; ddx <= 1; ddx++) {
        for (ddz = -1; ddz <= 1; ddz++) {
          if (Math.abs(ddx) + Math.abs(ddz) <= 1) setBlock(level, mx + ddx, AY + 4, mz + ddz, cap)
        }
      }
      setBlock(level, mx, AY + 5, mz, cap)
      setBlock(level, mx, AY + 4, mz, cap)
    }
    // 최외곽 장식 기둥 6개 (r 35.4~36.4 · 버섯 사이사이 · 남쪽 퇴장로는 비움 · 높이 4로 낮게)
    for (i = 0; i < A.pillarCount; i++) {
      pa = PI2 * i / A.pillarCount + Math.PI / 6
      pdiff = pa - Math.PI / 2
      while (pdiff > Math.PI) pdiff -= PI2
      while (pdiff < -Math.PI) pdiff += PI2
      if (Math.abs(pdiff) < 0.42) continue
      pr = A.pillarRMin + ((i % 2) === 0 ? 0.0 : (A.pillarRMax - A.pillarRMin))
      px = Math.round(AX + Math.cos(pa) * pr)
      pz2 = Math.round(AZ + Math.sin(pa) * pr)
      setBlock(level, px, AY + 1, pz2, 'minecraft:chiseled_deepslate')
      setBlock(level, px, AY + 2, pz2, 'minecraft:polished_blackstone_wall')
      setBlock(level, px, AY + 3, pz2, 'minecraft:deepslate_tiles')
      setBlock(level, px, AY + 4, pz2, 'minecraft:polished_blackstone_wall')
      setBlock(level, px, AY + 5, pz2, 'minecraft:chiseled_deepslate')
      setBlock(level, px, AY + 6, pz2, 'minecraft:soul_lantern')
    }
    // 남쪽 퇴장 포탈 — 자수정·발광석 원형 + 영혼랜턴 기둥 2개
    ox = AX + A.exit.dx; oz = AZ + A.exit.dz
    for (ddx = -2; ddx <= 2; ddx++) {
      for (ddz = -2; ddz <= 2; ddz++) {
        r = Math.sqrt(ddx * ddx + ddz * ddz)
        if (r > 2.2) continue
        id = r < 0.8 ? 'minecraft:glowstone' : (r < 1.6 ? 'minecraft:amethyst_block' : 'minecraft:deepslate_tiles')
        setBlock(level, ox + ddx, AY, oz + ddz, id)
        setBlock(level, ox + ddx, AY + 1, oz + ddz, 'minecraft:air')
      }
    }
    px = ox - 2
    setBlock(level, px, AY + 1, oz, 'minecraft:chiseled_deepslate')
    setBlock(level, px, AY + 2, oz, 'minecraft:soul_lantern')
    px = ox + 2
    setBlock(level, px, AY + 1, oz, 'minecraft:chiseled_deepslate')
    setBlock(level, px, AY + 2, oz, 'minecraft:soul_lantern')
    // ── 낙사 방지 벽 — 원주 360° 빈틈 없이 ─────────────────────────
    //   아랫단 AY+1: 석재/균사체 테두리 (mud_bricks · 6칸마다 deepslate_tiles)
    //   윗단 AY+2~AY+6: 투명 배리어 (하늘·바다 시야는 살리고 밖으로 못 나가게)
    for (dx = -R; dx <= R; dx++) {
      for (dz = -R; dz <= R; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r < A.wallR - A.wallBand || r > A.wallR + A.wallBand) continue
        x = AX + dx; z = AZ + dz
        seg = Math.floor(((Math.atan2(dz, dx) + Math.PI) / PI2) * 48)
        setBlock(level, x, AY + A.wallBaseY, z, (seg % 6 === 0) ? 'minecraft:deepslate_tiles' : 'minecraft:mud_bricks')
        for (wy = A.wallBarrierFrom; wy <= A.wallBarrierTo; wy++) {
          setBlock(level, x, AY + wy, z, 'minecraft:barrier')
        }
      }
    }
    // 바깥쪽 2칸 석재 커브 — r 24.8 ~ 25.8 (장식 + 경계 마감)
    for (dx = -R; dx <= R; dx++) {
      for (dz = -R; dz <= R; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r <= A.wallR + A.wallBand || r > A.wallR + A.wallBand + 1.0) continue
        x = AX + dx; z = AZ + dz
        setBlock(level, x, AY + 1, z, (Math.abs(dx + dz) % 4 === 0) ? 'minecraft:polished_blackstone_wall' : 'minecraft:deepslate_tiles')
        setBlock(level, x, AY + 2, z, 'minecraft:deepslate_tiles')
      }
    }
    try { server.persistentData.putString(S.arenaKeyOf ? S.arenaKeyOf(CUR_SLOT) : B.arenaKey, '1') } catch (ePk) {}
    ARENA_STAT.built++
    safe('arena_save', function () { console.info(TAG + ' 아레나 「균사체 심장부」 v4[' + CUR_SLOT + '] 생성 완료 — ' + DIM + ' (' + AX + ',' + AY + ',' + AZ + ') 반경 ' + A.r + ' · 중앙 심장 없음(평평) · 낙사 방지 벽/배리어 · 최외곽 버섯/기둥 · 블록 ' + ARENA_STAT.blocks) })
    return true
  }

  // ── 보스 속성 ──────────────────────────────────────────────────
  function attrHolder(name) {
    if (!AttributesCls) return null
    try { return AttributesCls[name] || null } catch (e) { return null }
  }
  function setModifier(ent, attrName, idPath, amount, op) {
    var holder = attrHolder(attrName)
    var id = rl(idPath)
    if (!holder || !id || !op) return false
    try { ent.removeAttribute(holder, id) } catch (e0) {
      try {
        var inst0 = ent.getAttribute(holder)
        if (inst0 && typeof inst0.removeModifier === 'function') inst0.removeModifier(id)
      } catch (e0b) {}
    }
    if (!amount) return true
    try { ent.modifyAttribute(holder, id, Number(amount), op); return true } catch (e1) {}
    try {
      var AM = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
      var inst = ent.getAttribute(holder)
      if (AM && inst && typeof inst.addTransientModifier === 'function') {
        inst.addTransientModifier(new AM(id, Number(amount), op))
        return true
      }
    } catch (e2) { warnOnce('modifier_' + idPath, e2) }
    return false
  }
  function removeModifier(ent, attrName, idPath) {
    return setModifier(ent, attrName, idPath, 0, OP_ADD)
  }
  // ── 가상 체력 풀 (bossHp / bossMaxHp) ──────────────────────────
  //   바닐라 generic.max_health 속성 하드 상한 = 1024.0 → 16,000 을 속성으로 주면 1024 로 잘린다.
  //   실제 엔티티 최대 체력은 1024(realHp)로 두고, 진짜 체력(16,000)은 persistentData 에
  //   raks_boss_hp / raks_boss_max_hp 로 관리한다. 실제 HP 는 비율로만 동기화.
  function getBossMaxHp(ent) {
    if (!ent) return 0
    var m = 0
    try { m = Number(ent.persistentData.getDouble(BK_MAX)) } catch (e0) { m = 0 }
    if (!(m > 0)) { try { m = Number(ent.persistentData.getInt(BK_MAX)) } catch (e1) { m = 0 } }
    return m > 0 ? m : 0
  }
  function getBossHp(ent) {
    if (!ent) return 0
    var h = 0
    try { h = Number(ent.persistentData.getDouble(BK_HP)) } catch (e0) { h = 0 }
    if (!(h > 0)) { try { h = Number(ent.persistentData.getInt(BK_HP)) } catch (e1) { h = 0 } }
    return h > 0 ? h : 0
  }
  function setBossHp(ent, hp) {
    if (!ent) return
    var v = Number(hp)
    if (!(v > 0)) v = 0
    try { ent.persistentData.putDouble(BK_HP, v) } catch (e0) {}
  }
  // 실제 HP 를 가상 체력 비율(bossHp/bossMaxHp × realMaxHp)로 동기화 — hp>0 이면 최소 1 유지
  function syncBossRealHp(ent) {
    if (!ent) return
    var max = getBossMaxHp(ent)
    var hp = getBossHp(ent)
    var realMax = 0
    try { realMax = Number(ent.getMaxHealth()) } catch (e0) { realMax = 0 }
    if (!(realMax > 0)) return
    var ratio = max > 0 ? hp / max : 0
    if (ratio < 0) ratio = 0
    if (ratio > 1) ratio = 1
    var rv = ratio * realMax
    if (hp > 0 && rv < 1) rv = 1
    try { ent.setHealth(rv) } catch (e1) {}
  }
  function initBossVirtualHp(ent) {
    if (!ent) return 0
    var max = getBossMaxHp(ent)
    if (!(max > 0)) {
      max = B.hp
      try { ent.persistentData.putDouble(BK_MAX, max) } catch (e0) {}
      try { ent.persistentData.putDouble(BK_HP, max) } catch (e1) {}
    } else if (!(getBossHp(ent) > 0)) {
      setBossHp(ent, max)
    }
    syncBossRealHp(ent)
    return getBossHp(ent)
  }

  // 보스 스펙 재적용 — 실제 최대 체력 1024(가상 16,000) · RRPG 방어 = 난이도별 8/12/18 (ARMOR_TOUGHNESS, 바닐라 ARMOR 0) · 넉백 저항 0.8
  //   청크 재로드로 transient 모디파이어가 날아가도 복구하되, 체력을 가득 채우지 않는다(가상 HP 비율 유지).
  function ensureBossStats(ent) {
    if (!ent) return false
    var cur = 0
    try { cur = Number(ent.getMaxHealth()) } catch (e0) { cur = 0 }
    if (!(cur > 0)) cur = 100
    if (Math.abs(cur - B.realHp) > 2) {
      removeModifier(ent, 'MAX_HEALTH', 'raks:boss_spore_hp')
      var baseCur = 0
      try { baseCur = Number(ent.getMaxHealth()) } catch (e1) { baseCur = 0 }
      if (!(baseCur > 0)) baseCur = 100
      setModifier(ent, 'MAX_HEALTH', 'raks:boss_spore_hp', (B.realHp / baseCur) - 1, OP_MULT_BASE)
    }
    // 2027-01-01 RRPG 방어 개편 — 난이도별 RRPG 방어력(쉬움 8 · 보통 12 · 어려움 18)을 ARMOR_TOUGHNESS 에 넣고
    //   바닐라 ARMOR 는 모디파이어로 0으로 막는다. 실제 경감은 RpgGearStats_Server 의 Pre(LOWEST) 훅(def/(def+50)).
    var spSlot = ''
    try { spSlot = slotAt(ent.x, ent.z) } catch (eSpS) { spSlot = '' }
    var spDiff = S.diffOf(spSlot || (FIGHT && FIGHT.diff) || CUR_SLOT || DEFAULT_DIFF)
    var spArmor = Number(spDiff.armor)
    if (!(spArmor > 0)) spArmor = Number(B.armor) || 0
    var spBaseArm = 0
    try {
      var spVan = ent.getAttribute(attrHolder('ARMOR'))
      if (spVan && typeof spVan.getBaseValue === 'function') spBaseArm = Number(spVan.getBaseValue())
    } catch (eSpB) { spBaseArm = 0 }
    if (!isFinite(spBaseArm) || spBaseArm < 0) spBaseArm = 0
    setModifier(ent, 'ARMOR', 'raks:boss_spore_armor', -spBaseArm, OP_ADD)
    setModifier(ent, 'ARMOR_TOUGHNESS', 'raks:boss_spore_def', spArmor, OP_ADD)
    try {
      var attr = ent.getAttribute(attrHolder('KNOCKBACK_RESISTANCE'))
      if (attr && typeof attr.setBaseValue === 'function') attr.setBaseValue(B.knockbackResist)
    } catch (eKb) {
      setModifier(ent, 'KNOCKBACK_RESISTANCE', 'raks:boss_spore_kb', B.knockbackResist, OP_ADD)
    }
    if (!(getBossMaxHp(ent) > 0)) initBossVirtualHp(ent)
    else syncBossRealHp(ent)
    // 바닐라 흰 이름표 중복 방지 — RPG 이름표가 따로 그린다 (CustomName 문자열은 EMF 매칭용으로 유지)
    try { if (typeof ent.setCustomNameVisible === 'function') ent.setCustomNameVisible(false) } catch (e3b) {}
    return true
  }
  function applyBossData(ent) {
    if (!ent) return
    try {
      ent.persistentData.putInt('raks_rpg_mob_level', B.level)
      ent.persistentData.putInt('raks_rpg_mob_zone', B.zone)
      ent.persistentData.putString('raks_rpg_mob_kind', B.kind)
    } catch (e0) {}
    try { ent.addTag(B.tag) } catch (e1) {}
    try { ent.addTag(B.tagBoss) } catch (e2) {}
    // raks_mobs 엔티티 — CustomName 을 붙이지 않는다 (RPG HUD 는 getName() = 언어 파일 이름 사용)
    try { if (typeof ent.setCustomName === 'function') ent.setCustomName(null) } catch (e3) {}
    try { if (typeof ent.setCustomNameVisible === 'function') ent.setCustomNameVisible(false) } catch (e3b) {}
    try { if (typeof ent.setPersistenceRequired === 'function') ent.setPersistenceRequired() } catch (e3c) {}
    // 새 보스 가상 체력 풀 초기화 (이미 값이 있으면 유지)
    if (!(getBossMaxHp(ent) > 0)) {
      try { ent.persistentData.putDouble(BK_MAX, B.hp) } catch (e4) {}
      try { ent.persistentData.putDouble(BK_HP, B.hp) } catch (e5) {}
    } else if (!(getBossHp(ent) > 0)) {
      setBossHp(ent, getBossMaxHp(ent))
    }
    ensureBossStats(ent)
  }

  // ── 엔티티 탐색 · 정리 ─────────────────────────────────────────
  function allEntitiesOf(level) {
    var out = []
    if (!level) return out
    try { collectInto(level.getAllEntities(), out) } catch (e) {}
    return out
  }
  // 방금 소환한 소환수 — 아직 레벨 표식(raks_rpg_mob_level)이 없는 개체를 고른다
  function findNewAddNear(level, x, y, z, radius) {
    var all = allEntitiesOf(level)
    var best = null
    var bestD = radius * radius
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !hasTag(e, B.tagAdd)) continue
      try { if (typeof e.isRemoved === 'function' && e.isRemoved()) continue } catch (eR) {}
      var lv = 0
      try { lv = Number(e.persistentData.getInt('raks_rpg_mob_level')) } catch (eL) { lv = 0 }
      if (lv > 0) continue
      var dx = Number(e.x) - x, dy = Number(e.y) - y, dz = Number(e.z) - z
      var d = dx * dx + dy * dy + dz * dz
      if (d <= bestD) { bestD = d; best = e }
    }
    return best
  }
  function findTaggedNear(level, tag, x, y, z, radius) {
    var all = allEntitiesOf(level)
    var best = null
    var bestD = radius * radius
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e) continue
      if (!hasTag(e, tag)) continue
      try { if (typeof e.isRemoved === 'function' && e.isRemoved()) continue } catch (eR) {}
      var dx = Number(e.x) - x, dy = Number(e.y) - y, dz = Number(e.z) - z
      var d = dx * dx + dy * dy + dz * dz
      if (d <= bestD) { bestD = d; best = e }
    }
    return best
  }
  function discardTagged(level, tag) {
    if (!level) return 0
    var all = allEntitiesOf(level)
    var n = 0
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !hasTag(e, tag)) continue
      try { e.discard(); n++ } catch (eD) {}
    }
    return n
  }
  // 현재 아레나(반경 radius) 안의 태그 엔티티만 제거 — 다른 난이도 아레나의 보스·소환수를 건드리지 않는다
  function discardTaggedNear(level, tag, cx, cz, radius) {
    if (!level) return 0
    var all = allEntitiesOf(level)
    var n = 0
    var r2 = radius * radius
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !hasTag(e, tag)) continue
      var dx = Number(e.x) - Number(cx), dz = Number(e.z) - Number(cz)
      if (!(dx * dx + dz * dz <= r2)) continue
      try { e.discard(); n++ } catch (eD) {}
    }
    return n
  }
  function cleanupAdds(level) {
    return discardTaggedNear(level, B.tagAdd, AX, AZ, A.r + 12)
  }
  function aliveAddCount(level) {
    var all = allEntitiesOf(level)
    var n = 0
    var r2 = (A.r + 12) * (A.r + 12)
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !hasTag(e, B.tagAdd)) continue
      try { if (typeof e.isRemoved === 'function' && e.isRemoved()) continue } catch (eR) {}
      var dx = Number(e.x) - AX, dz = Number(e.z) - AZ
      if (!(dx * dx + dz * dz <= r2)) continue
      if (alive(e)) n++
    }
    return n
  }

  // ── 보스바 ─────────────────────────────────────────────────────
  function bossbarStart(server, names, hpMax) {
    var hpv = Math.max(1, Math.round(Number(hpMax) || B.hp))
    cmd(server, 'bossbar remove ' + BOSSBAR_ID)
    cmd(server, 'bossbar add ' + BOSSBAR_ID + ' {"text":"' + B.name + '","color":"light_purple"}')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' color purple')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' style notched_10')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' max ' + hpv)
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' value ' + hpv)
    bossbarPlayers(server, names)
  }
  function bossbarPlayers(server, names) {
    if (!names || names.length === 0) return
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' players ' + names.join(' '))
  }
  function bossbarUpdate(server) {
    if (!FIGHT) return
    var hp = 0
    var vmax = getBossMaxHp(FIGHT.boss)
    if (vmax > 0) hp = Math.max(0, Math.round(getBossHp(FIGHT.boss)))
    else { try { hp = Math.max(0, Math.round(Number(FIGHT.boss.getHealth()))) } catch (e0) { hp = 0 } }
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' value ' + hp)
  }
  function removeBossbar(server) {
    cmd(server, 'bossbar remove ' + BOSSBAR_ID)
  }

  // ── 보스 소환 · 전투 시작 ──────────────────────────────────────
  function spawnBoss(server) {
    if (!server || FIGHT) return null
    var level = server.getLevel(DIM)
    if (!level) return null
    ensureArena(server)
    // 이 아레나 안의 보스만 정리 — 다른 난이도 아레나의 보스는 건드리지 않는다
    discardTaggedNear(level, B.tagBoss, AX, AZ, A.r + 12)
    // ★ 2026-12-24: 보스 출현 위치 = 아레나 정중앙 (AX+0.5, AY+1, AZ+0.5) · NoAI:0b 명시
    var sx = AX + A.spawn.dx + 0.5
    var sy = AY + 1
    var sz = AZ + A.spawn.dz + 0.5
    // CustomName 없음 — raks_mobs 언어 파일 이름(균사체 포자 군주) 사용, 바닐라 흰 이름표 0%
    var nbt = '{Tags:["' + B.tag + '","' + B.tagBoss + '"],CustomNameVisible:0b,NoAI:0b,PersistenceRequired:1b}'
    cmd(server, 'execute in ' + DIM + ' run summon ' + B.id + ' ' + sx + ' ' + sy + ' ' + sz + ' ' + nbt)
    var ent = findTaggedNear(level, B.tagBoss, sx, sy, sz, 8)
    if (!ent) {
      safe('spawn_fail', function () { console.error(TAG + ' 보스 소환 실패 — summon 후 엔티티를 찾지 못했습니다 (' + sx + ',' + sy + ',' + sz + ')') })
      return null
    }
    applyBossData(ent)
    return ent
  }
  function startFight(server, boss, diffId) {
    if (!server || !boss) return false
    var did = normDiff(diffId || (ROOM_LOCK && ROOM_LOCK.diff) || CUR_SLOT || DEFAULT_DIFF)
    bindSlot(did)
    var def = S.diffOf(did)
    // ★ 2026-12-24 파티원 수별 난이도 스케일링 — 전투 시작 시점의 실제 입장 인원 n
    //   난이도 기본치(보통 16,000/×1.0 · 어려움 28,000/×1.35) × 파티 배율
    //   1명 ×1.00, 2명 ×1.45, 3명 ×1.85, 4명 ×2.25, 5명+ = 1+(n-1)×0.40 (상한 ×3.00)
    //   공격력(피해) 배율: 1명 ×1.00, 2명 ×1.10, 3명 ×1.20, 4명 ×1.30, 5명+ = 1+(n-1)×0.10 (상한 ×1.60)
    var partyN = arenaPlayers(server, 2).length
    if (!(partyN > 0)) partyN = 1
    var hpScale = S.partyHpMult(partyN)
    var atkScale = S.partyAtkMult(partyN)
    var hpMax = Math.round((Number(def.hp) || B.hp) * hpScale)
    // 난이도별 가상 체력 재설정(보통 16,000 · 어려움 28,000 = ×1.75) × 파티 HP 배율
    try { boss.persistentData.putDouble(BK_MAX, hpMax) } catch (eHp0) {}
    try { boss.persistentData.putDouble(BK_HP, hpMax) } catch (eHp1) {}
    syncBossRealHp(boss)
    var base = AY + 1
    FIGHT = {
      server: server,
      boss: boss,
      key: entityKey(boss),
      phase: 1,
      diff: def.id,
      diffName: def.name,
      startTick: TICK,
      deadlineTick: TICK + B.timeLimitTicks,
      hpMax: hpMax,
      partySize: partyN,
      hpMult: hpScale,
      atkMult: atkScale,
      cd: {
        slam: TICK + 30, sweep: TICK + 70, barrage: TICK + 110,
        summon: TICK + 60, quake: TICK + 100, nova: TICK + 140, volley: TICK + 170
      },
      nextDecide: TICK + 30,
      cast: null,
      invulnUntil: 0,
      participants: {},
      participantNames: [],
      barKey: '',
      deaths: 0,
      emptyTicks: 0,
      lastDeathTick: -1,
      baseY: base
    }
    if (ROOM_LOCK) ROOM_LOCK.diff = def.id
    syncExitPortalVisual(server)   // 전투 시작 → 퇴장 포탈 잠금 표시
    bossbarStart(server, [], hpMax)
    refreshParticipants(server)
    purgeArenaJunk(server)
    fxArena(server, { act: 'phase', phase: 1, title: B.name, sub: '4구역 늪지 · Lv.20 · ' + def.name, color: 0xB07CFF, limitSec: Math.round(B.timeLimitTicks / 20), leftSec: Math.round(B.timeLimitTicks / 20), diff: def.id }, 4)
    fxArena(server, { act: 'clock', leftSec: Math.round(B.timeLimitTicks / 20), limitSec: Math.round(B.timeLimitTicks / 20), diff: def.id }, 4)
    LAST_CLOCK_SEC = Math.round(B.timeLimitTicks / 20)
    playCustomAt(server, 'raks_mobs:spore_lord.attack', 1.3, 0.55, AX, AY + 2, AZ)
    saveSlot()
    return true
  }
  function spawnAndStart(server) {
    var b = spawnBoss(server)
    if (!b) return false
    return startFight(server, b, (ROOM_LOCK && ROOM_LOCK.diff) || CUR_SLOT || DEFAULT_DIFF)
  }
  function refreshParticipants(server) {
    if (!FIGHT) return []
    var list = arenaPlayers(server, 2)
    var map = {}
    var names = []
    var i
    for (i = 0; i < list.length; i++) {
      var p = list[i]
      var u = uuidStr(p) || nameOf(p)
      map[u] = p
      names.push(nameOf(p))
    }
    names.sort()
    FIGHT.participants = map
    var key = names.join(',')
    if (key !== FIGHT.barKey) {
      FIGHT.barKey = key
      FIGHT.participantNames = names
      bossbarPlayers(server, names)
    }
    if (list.length === 0) {
      FIGHT.emptyTicks += 10
      if (FIGHT.emptyTicks >= 40) {
        endFight(server, FIGHT.deaths > 0 ? 'wipe' : 'leave')
      }
    } else {
      FIGHT.emptyTicks = 0
    }
    return list
  }

  // ── 패턴 선택 ──────────────────────────────────────────────────
  //   ★ 난이도 전용 패턴 훅 — hard 전투이고 S.PAT_HARD 가 있으면 그 표를 먼저 보고, 없으면 PAT 로 폴백.
  //     easy 전투는 S.PAT_EASY(연속 포격 7발) + 모든 패턴 예고 ×1.30 여유(easyPat).
  //     (추후 난이도 전용 패턴을 채울 때 startCast / progressCast 가 자동으로 같이 쓴다)
  function easyPat(type) {
    if (EASY_PAT[type] !== undefined) return EASY_PAT[type]
    var custom = (S.PAT_EASY && S.PAT_EASY[type]) ? S.PAT_EASY[type] : null
    var base = custom || PAT[type]
    if (!base) { EASY_PAT[type] = null; return null }
    var out = {}
    for (var k in base) { if (Object.prototype.hasOwnProperty.call(base, k)) out[k] = base[k] }
    if (!custom) {
      var em = Number(S.EASY_TELEGRAPH_MULT) || 1.3
      if (out.telegraph !== undefined) out.telegraph = Math.round(Number(out.telegraph) * em)
      if (out.waveGap !== undefined) out.waveGap = Math.round(Number(out.waveGap) * em)
    }
    EASY_PAT[type] = out
    return out
  }
  function patOf(type) {
    if (FIGHT && FIGHT.diff === 'hard' && S.PAT_HARD && S.PAT_HARD[type]) return S.PAT_HARD[type]
    if (FIGHT && FIGHT.diff === 'easy') return easyPat(type)
    return PAT[type]
  }
  function choosePattern(phase) {
    if (!FIGHT) return null
    var order = Number(phase) === 2 ? S.PRIORITY_P2 : S.PRIORITY_P1
    for (var i = 0; i < order.length; i++) {
      var id = order[i]
      if (!patOf(id)) continue
      var ready = Number(FIGHT.cd[id]) || 0
      if (TICK >= ready) return id
    }
    return null
  }
  // ── 고대비 장판 색 (2026-12-24) — 패턴 종류별 색 구분 ────────────
  //   melee(내려찍기·휩쓸기·지진·소환·탄막) = 선명한 주황/빨강 · nova/광역 = 네온 보라/마젠타 · 조준 = 진홍+황금
  function hexToRgb(hex) {
    var v = Math.floor(Number(hex) || 0)
    return [((v >> 16) & 0xFF) / 255, ((v >> 8) & 0xFF) / 255, (v & 0xFF) / 255]
  }
  function teleStyle(type) {
    var T = S.TELE || {}
    if (type === 'nova' || type === 'volley') {
      return { main: (T.area === undefined ? 0xCC44FF : T.area), accent: (T.areaAccent === undefined ? 0xFF8AF0 : T.areaAccent) }
    }
    if (type === 'safe') {
      return { main: (T.safe === undefined ? 0x35F2E6 : T.safe), accent: (T.safeAccent === undefined ? 0xB8FFFA : T.safeAccent) }
    }
    return { main: (T.melee === undefined ? 0xFF5A1E : T.melee), accent: (T.meleeAccent === undefined ? 0xFFC24A : T.meleeAccent) }
  }
  function castColorA(phase, type) { return hexToRgb(teleStyle(type).main) }
  function castColorB(phase, type) { return hexToRgb(teleStyle(type).accent) }

  function nearestArenaPlayer(server) {
    var list = arenaPlayers(server, 2)
    if (!list.length) return null
    var best = null
    var bestD = 1e18
    var bx = 0, bz = 0
    try { bx = Number(FIGHT.boss.x); bz = Number(FIGHT.boss.z) } catch (e0) {}
    for (var i = 0; i < list.length; i++) {
      var d = dist2(list[i].x, list[i].z, bx, bz)
      if (d < bestD) { bestD = d; best = list[i] }
    }
    return best
  }

  // ── 2026-12-25 사각형 격자 타일 시스템 (마크는 블록 단위 → 블록 격자에 딱 맞는 정사각 타일) ──────
  //   · 타일 왼쪽 아래 모서리는 항상 정수 블록 경계(floor(x)) — RaksFx.teleSquare 도 같은 규칙으로 스냅한다.
  //   · 위험 판정은 "플레이어가 밟고 있는 블록 셀이 타일 안인가" 로만 한다 → 타일 밖은 절대 안 맞는다.
  //   · 시각: RaksFx.teleSquare(이중 사각 테두리 + 조여드는 사각 게이지) · 착탄: beamStrike(수직 빛기둥) + impactSquare.
  function sqSnap(v) { return Math.round(Number(v) || 0) }
  function sqEdge(v, h) { return Math.round(Number(v) || 0) - h }          // 타일 왼쪽/아래 모서리 (정수 블록 경계)
  function sqCenter(v, h) { var hh = Math.max(0.25, Number(h) || 1); return sqEdge(v, hh) + hh }
  function sqHalf(r) { var h = Math.round(Number(r) || 1); if (h < 1) h = 1; return h }
  function inSquare(px, pz, rawX, rawZ, half) {
    var hh = Math.max(0.25, Number(half) || 1)
    var x0 = sqEdge(rawX, hh), z0 = sqEdge(rawZ, hh)
    var x = Number(px), z = Number(pz)
    return x >= x0 && x < x0 + hh * 2 && z >= z0 && z < z0 + hh * 2
  }
  function sqTele(server, rawX, y, rawZ, half, durMs, delayMs, color, accent, mode) {
    var h = Math.max(0.25, Number(half) || 1)
    var cx = sqEdge(rawX, h) + h, cz = sqEdge(rawZ, h) + h
    teleCast(server, { act: 'tele', shape: 'square', x: cx, y: y, z: cz, r: h, durMs: durMs, delayMs: delayMs || 0, color: color, color2: accent === undefined ? 0xFFC24A : accent, mode: mode || 0 })
  }
  function sqBeam(server, rawX, y, rawZ, half, height, delayMs, color, core) {
    var h = Math.max(0.25, Number(half) || 1)
    var cx = sqEdge(rawX, h) + h, cz = sqEdge(rawZ, h) + h
    var cc = (core === undefined || core === null) ? 0xFFF4D2 : core
    teleCast(server, { act: 'tele', shape: 'beam', x: cx, y: y, z: cz, r: Math.max(0.30, h * 0.42), inner: height || 26, durMs: 430, delayMs: delayMs || 0, color: color, color2: cc })
    teleCast(server, { act: 'impact', shape: 'square', x: cx, y: y, z: cz, r: h + 0.4, durMs: 420, delayMs: delayMs || 0, color: color, color2: cc })
  }
  // ── 2026-12-25 보스 내려찍기 3D 이펙트 (RaksFx 궤적 리본 + 착탄 사각 충격파·블록 파편) ──
  //   균사체 포자 군주 = 독빛 청록(중앙 대검 궤적·양옆 파동) / 진홍 보라 (드래곤 색은 RpgDragonBoss_Server_v1.js)
  var SLAM_SPORE_MAIN = 0x3CF2C4, SLAM_SPORE_ACCENT = 0xC42BFF
  //   궤적 지속 = 예고 × 1.25 → t=0.80 에서 정확히 지면 도달(착탄), 나머지 20% 는 잔상 페이드아웃
  function sqSlamTrail(server, rawX, y, rawZ, half, telegraphMs, delayMs, color, accent, style) {
    var h = Math.max(0.25, Number(half) || 1)
    var cx = sqEdge(rawX, h) + h, cz = sqEdge(rawZ, h) + h
    teleCast(server, { act: 'tele', shape: 'slam_trail', x: cx, y: y, z: cz, r: h, inner: h * 2.5, dirRad: 0, durMs: Math.round(Number(telegraphMs) * 1.25), delayMs: delayMs || 0, color: color, color2: accent, mode: style || 0 })
  }
  //   착탄: 발광 사각 테두리 충격파 확산 + 안쪽 계단 바위 균열 · 솟구치는 3D 블록 파편 (시각 전용 — 월드 블록 파괴 0)
  function sqSlamImpact(server, rawX, y, rawZ, half, delayMs, color, accent, style) {
    var h = Math.max(0.25, Number(half) || 1)
    var cx = sqEdge(rawX, h) + h, cz = sqEdge(rawZ, h) + h
    teleCast(server, { act: 'impact', shape: 'slam_impact', x: cx, y: y, z: cz, r: h, durMs: 820, delayMs: delayMs || 0, color: color, color2: accent, mode: style || 0 })
  }
  // 블록 셀 격자(셀 크기 cell 블록) 로 영역을 채운다 — pred(상대 dx, dz, 타일중심 tx, tz)
  function zoneTiles(cx, cz, maxR, cell, pred) {
    var c = Math.max(1, Math.round(Number(cell) || 1))
    var hf = c / 2
    var tiles = []
    var lim = Math.ceil((Number(maxR) + c) / c) * c
    var bx0 = Math.floor((cx - lim) / c) * c, bz0 = Math.floor((cz - lim) / c) * c
    var bx, bz, tx, tz
    for (bx = bx0; bx <= cx + lim; bx += c) {
      for (bz = bz0; bz <= cz + lim; bz += c) {
        tx = bx + hf; tz = bz + hf
        if (!pred(tx - cx, tz - cz, tx, tz)) continue
        // 아레나(r38) 밖 타일은 만들지 않는다 — 장판이 전장 밖으로 넘치지 않게 클램프
        if (dist2(tx, tz, AX, AZ) > A.r * A.r) continue
        tiles.push({ bx: bx, bz: bz, x: tx, z: tz })
      }
    }
    return tiles
  }
  function discPred(r) { return function (dx, dz) { return dx * dx + dz * dz <= r * r } }
  function ringPred(a0, a1) { return function (dx, dz) { var d = Math.sqrt(dx * dx + dz * dz); return d >= a0 && d <= a1 } }
  function swPred(dirRad, halfRad, rng) {
    return function (dx, dz) {
      var d = Math.sqrt(dx * dx + dz * dz)
      if (d > rng) return false
      if (d <= 1.2) return true
      var a = Math.atan2(dz, dx) - dirRad
      while (a > Math.PI) a -= PI2
      while (a < -Math.PI) a += PI2
      return Math.abs(a) <= halfRad
    }
  }
  function tileSet(tiles) {
    var m = {}
    for (var i = 0; i < tiles.length; i++) m[tiles[i].bx + ',' + tiles[i].bz] = 1
    return m
  }
  function playerOnTile(map, cell, p) {
    var c = Math.max(1, Math.round(Number(cell) || 1))
    var bx = Math.floor(Number(p.x) / c) * c
    var bz = Math.floor(Number(p.z) / c) * c
    return !!map[bx + ',' + bz]
  }
  function teleZone(server, tiles, cell, y, durMs, delayMs, color, accent, mode) {
    var c = Math.max(1, Math.round(Number(cell) || 1))
    for (var i = 0; i < tiles.length; i++) sqTele(server, tiles[i].bx + c / 2, y, tiles[i].bz + c / 2, c / 2, durMs, delayMs, color, accent, mode)
  }
  function beamZone(server, tiles, cell, y, height, delayMs, color, core) {
    var c = Math.max(1, Math.round(Number(cell) || 1))
    for (var i = 0; i < tiles.length; i++) sqBeam(server, tiles[i].bx + c / 2, y, tiles[i].bz + c / 2, c / 2, height, delayMs, color, core)
  }

  function startCast(server, type) {
    var def = patOf(type)
    if (!def || !FIGHT) return null
    // 2페이즈 쿨 20% 단축 — 단 포자 소환은 제외(38초 템포 유지, 2026-12-23 밸런스)
    var mult = (FIGHT.phase === 2 && type !== 'summon') ? S.PHASE2_CD_MULT : 1
    FIGHT.cd[type] = TICK + Math.round(def.cdTicks * mult)
    var cast = {
      type: type, phase: FIGHT.phase, startTick: TICK,
      resolveTick: TICK + def.telegraph, endTick: TICK + def.telegraph,
      done: false, waveDone: {}, data: {}
    }
    var boss = FIGHT.boss
    var bx = Number(boss.x), bz = Number(boss.z), by = Number(boss.y)
    if (!isFinite(bx)) bx = AX
    if (!isFinite(bz)) bz = AZ
    if (!isFinite(by)) by = AY + 1
    // 모든 패턴의 기준점 = 보스의 실시간 위치 (아레나 중앙 AX/AZ 고정 금지)
    cast.data.bx = bx; cast.data.bz = bz; cast.data.by = by
    // 2026-12-24 — 패턴 전조 시작마다 대검 휘두르기(attack) 모션을 확실히 재생.
    //   실기 버그: GeckoLib 상태 함수가 triggered 재생 중에도 setAndContinue(WALK) 로 덮어써
    //   칼을 옆구리에 내린 채 걸어오며 공격했다(모션 0%). Java SporeLord.playAttackAnim() 이
    //   동기화 데이터(DATA_ATTACK_TICKS) + triggerable("attack") 두 겹으로 보장한다.
    try {
      if (boss && typeof boss.playAttackAnim === 'function') boss.playAttackAnim()
      else if (boss && typeof boss.triggerAnim === 'function') boss.triggerAnim('main', 'attack')
    } catch (eAtkAnim) {}
    var i, ang, ang2, tx, tz, ddx, ddz, dd, maxR, tgt, sx, sz, sx2, sz2, rr, sp, sp2
    var yaw, sdx, sdz, rad, spots, nSpots, safe, baseAng, jitter
    var shotsV, aimN, areaN, tgts, tg, ax0, az0, cl0, launch0, tele0, lastImp, teleA, launchA, angA, rrA, dirA, tiltA
    if (type === 'slam') {
      tgt = nearestArenaPlayer(server)
      tx = bx; tz = bz
      if (tgt) { tx = Number(tgt.x); tz = Number(tgt.z) }
      // 장판 중심 = 대상(없으면 보스) 현재 위치 · 아레나 안으로 클램프 (확장 r24)
      ddx = tx - AX; ddz = tz - AZ
      dd = Math.sqrt(ddx * ddx + ddz * ddz)
      maxR = A.r - 2.5
      if (dd > maxR && dd > 1e-6) { ddx = ddx / dd * maxR; ddz = ddz / dd * maxR; tx = AX + ddx; tz = AZ + ddz }
      cast.data.cx = tx; cast.data.cz = tz
      // 2026-12-25 사각형(pattern) — 내려찍기 = 블록 10×10 정사각 타일 한 장 (반폭 5)
      cast.data.half = sqHalf(def.radius)
    } else if (type === 'sweep') {
      // 보스 실시간 위치 + 보스가 바라보는 전방(타겟 플레이어 쪽으로 조준) 120° 부채꼴
      yaw = 0
      try {
        // KubeJS 2101 Rhino 는 Mojang 이름 getYRot 대신 getYaw 로 노출된다 (getYaw 우선 · getYRot 폴백)
        if (typeof boss.getYaw === 'function') yaw = Number(boss.getYaw()) || 0
        else yaw = Number(boss.getYRot()) || 0
      } catch (eY) { yaw = 0 }
      tgt = nearestArenaPlayer(server)
      if (tgt) {
        sdx = Number(tgt.x) - bx; sdz = Number(tgt.z) - bz
        if (Math.abs(sdx) + Math.abs(sdz) > 1e-4) {
          yaw = Math.atan2(-sdx, sdz) / DEG
          try {
            if (typeof boss.setYaw === 'function') boss.setYaw(yaw)
            else if (typeof boss.setYRot === 'function') boss.setYRot(yaw)
          } catch (eY2) {}
        }
      }
      rad = yaw * DEG
      cast.data.yaw = yaw
      cast.data.dirx = -Math.sin(rad)
      cast.data.dirz = Math.cos(rad)
      cast.data.dirRad = Math.atan2(cast.data.dirz, cast.data.dirx)
      // 사각 격자 타일 — 부채꼴 120° 영역을 4블록 셀 타일로 (타일 중심이 부채꼴 안이면 포함)
      var swCell = 4
      var swHalf = def.halfAngleDeg * DEG
      var swDir = cast.data.dirRad
      var swTiles = zoneTiles(bx, bz, def.range, swCell, swPred(swDir, swHalf, def.range))
      cast.data.cell = swCell
      cast.data.tiles = swTiles
      cast.data.tileMap = tileSet(swTiles)
    } else if (type === 'barrage') {
      cast.data.shots = []
      cast.data.originY = by + 1.8      // 가슴 높이 = 보스 실시간 y + 1.8
      cast.endTick = cast.resolveTick + def.waveGap * (def.waves - 1) + 14
    } else if (type === 'summon') {
      // 보스 실시간 위치 주변 ±3~4B · 아레나 안 클램프 — 예고와 소환이 같은 자리를 쓴다
      spots = []
      nSpots = def.redSporelings + def.zombies
      for (i = 0; i < nSpots; i++) {
        ang = PI2 * i / Math.max(1, nSpots) + Math.random() * 0.5
        rr = 3.2 + Math.random() * 0.8
        sx = bx + Math.cos(ang) * rr
        sz = bz + Math.sin(ang) * rr
        sp = clampArena(sx, sz, 2.0)
        spots.push({ x: sp.x, z: sp.z })
      }
      cast.data.spots = spots
    } else if (type === 'quake') {
      // 보스 실시간 위치 중심 (장판 좌표만 아레나 r24 안으로 클램프)
      cast.data.cx = bx; cast.data.cz = bz
      var last = def.rings.length - 1
      cast.endTick = cast.resolveTick + def.waveGap * last + 2
      // 사각 격자 타일 — 도넛 링 3개를 4블록 셀 타일로 (타일 중심이 링 [inner, outer] 안이면 포함)
      var qkCell = 4
      cast.data.cell = qkCell
      var qkTiles = []
      for (var qkRi = 0; qkRi < def.rings.length; qkRi++) {
        qkTiles.push(zoneTiles(bx, bz, def.rings[qkRi][1], qkCell, ringPred(def.rings[qkRi][0], def.rings[qkRi][1])))
      }
      cast.data.ringTiles = qkTiles
    } else if (type === 'nova') {
      // 전장(반경 24) 전체 위험 · 청록 안전 구역 3곳은 아레나 안쪽 서로 충분히 떨어진 곳
      safe = []
      baseAng = Math.random() * PI2
      for (i = 0; i < def.safeCount; i++) {
        jitter = (Math.random() - 0.5) * 0.5
        ang2 = baseAng + i * (PI2 / def.safeCount) + jitter
        sx2 = AX + Math.cos(ang2) * def.safeRingR
        sz2 = AZ + Math.sin(ang2) * def.safeRingR
        sp2 = clampArena(sx2, sz2, def.safeR + 0.5)
        safe.push({ x: sp2.x, z: sp2.z, r: def.safeR })
      }
      cast.data.safe = safe
      cast.data.burstSeed = Math.floor(Math.random() * 1000)
      // 사각 격자 타일 — 전장은 8블록 셀 타일(아레나 원 안), 안전 구역 3곳은 2블록 셀 타일(원 안)
      var nvCell = 8
      cast.data.cell = nvCell
      cast.data.areaTiles = zoneTiles(AX, AZ, A.r, nvCell, discPred(A.r))
      var nvSafeCell = 2
      var nvSafeTiles = []
      for (var nvSi = 0; nvSi < safe.length; nvSi++) {
        var nvOne = zoneTiles(safe[nvSi].x, safe[nvSi].z, safe[nvSi].r, nvSafeCell, discPred(safe[nvSi].r))
        for (var nvQ = 0; nvQ < nvOne.length; nvQ++) nvSafeTiles.push(nvOne[nvQ])
      }
      cast.data.safeCell = nvSafeCell
      cast.data.safeTiles = nvSafeTiles
      cast.data.safeMap = tileSet(nvSafeTiles)
    } else if (type === 'volley') {
      // ★ 2026-12-24 2페이즈 신규 「연속 포자 포격 (Volley Barrage)」 — 샷 목록(조준 + 광역)
      //   샷마다 launchTick(등장) → impactTick(착탄) 이 있고, 착탄 시 바닥 타일 반경(s.r) 그대로 피해 판정.
      //   조준: launch 후 lockTick(착탄 14틱=0.7초 전)까지 대상 플레이어를 추적 → 그 뒤 위치 고정.
      //   광역: 아레나 곳곳 랜덤 + areaTelegraphMin~Max 사이 시차 착탄.
      shotsV = []
      aimN = def.aimedCount
      areaN = def.areaCount
      tgts = arenaPlayers(server, 2)
      for (i = 0; i < aimN; i++) {
        tg = tgts.length ? tgts[i % tgts.length] : null
        ax0 = tg ? Number(tg.x) : bx
        az0 = tg ? Number(tg.z) : bz
        cl0 = clampArena(ax0, az0, def.aimRadius + 0.2)
        launch0 = i * def.aimDelayStep
        tele0 = def.aimTelegraph
        dirA = (i * 2.399963) % PI2
        tiltA = def.skyTiltMin + (((i * 0.37) % 1) * (def.skyTiltMax - def.skyTiltMin))
        shotsV.push({
          kind: 'aim', i: i, key: 'va' + i + 'x' + Math.round(AX) + 'x' + (TICK % 100000),
          targetUuid: tg ? (uuidStr(tg) || nameOf(tg)) : '',
          launchTick: TICK + launch0, impactTick: TICK + launch0 + tele0, teleTicks: tele0,
          lockTick: TICK + launch0 + tele0 - def.aimLockTicks,
          x: cl0.x, z: cl0.z, r: def.aimRadius, half: sqHalf(def.aimRadius), damage: def.aimDamage,
          dirRad: dirA, skyH: def.skyHeight, tilt: tiltA,
          tracked: false, locked: false, started: false, resolved: false
        })
      }
      for (i = 0; i < areaN; i++) {
        angA = Math.random() * PI2
        rrA = Math.sqrt(Math.random()) * (A.r - def.areaRadius - 2.0)
        sp2 = clampArena(AX + Math.cos(angA) * rrA, AZ + Math.sin(angA) * rrA, def.areaRadius + 0.2)
        teleA = def.areaTelegraphMin + Math.floor(Math.random() * (def.areaTelegraphMax - def.areaTelegraphMin + 1))
        launchA = i * def.areaDelayStep
        dirA = ((i * 2.399963) + 1.1) % PI2
        tiltA = def.skyTiltMin + ((((i * 0.53) + 0.25) % 1) * (def.skyTiltMax - def.skyTiltMin))
        shotsV.push({
          kind: 'area', i: aimN + i, key: 'vb' + i + 'x' + Math.round(AX) + 'x' + (TICK % 100000),
          launchTick: TICK + launchA, impactTick: TICK + launchA + teleA, teleTicks: teleA,
          lockTick: TICK + launchA + teleA,
          x: sp2.x, z: sp2.z, r: def.areaRadius, half: sqHalf(def.areaRadius), damage: def.areaDamage,
          dirRad: dirA, skyH: def.skyHeight, tilt: tiltA,
          tracked: false, locked: true, started: false, resolved: false
        })
      }
      cast.data.shots = shotsV
      lastImp = 0
      for (i = 0; i < shotsV.length; i++) if (shotsV[i].impactTick > lastImp) lastImp = shotsV[i].impactTick
      cast.endTick = lastImp + 2
    }
    FIGHT.cast = cast
    // 패턴 예고 문구 없음 — 독자 3D 바닥 장판(raks_mobs RaksFx) · 이펙트 · 전용 사운드로만 표현
    bossCastSound(server, type, bx, AY + 1.5, bz)
    // 2026-12-25 사각형 격자 예고 타일 → 클라(raks_mobs RaksFx.teleSquare): 얇은 이중 사각 프레임 + 조여드는 사각 게이지
    var durMs = Math.round(def.telegraph * 50)
    var tsCol = teleStyle(type)
    var col = tsCol.main
    var acc = tsCol.accent
    var wv, wr2, offA, kk, wcol, wac
    var meleeAcc = (S.TELE && S.TELE.meleeAccent !== undefined) ? S.TELE.meleeAccent : 0xFFC24A
    if (type === 'slam') {
      // 내려찍기 — 블록 10×10 정사각 타일 한 장 (조준된 대상 위치) + 위→아래로 휘어 내려오는 3D 곡선 리본 궤적
      sqTele(server, cast.data.cx, AY, cast.data.cz, cast.data.half || 5, durMs, 0, col, acc, 0)
      sqSlamTrail(server, cast.data.cx, AY, cast.data.cz, cast.data.half || 5, durMs, 0, SLAM_SPORE_MAIN, SLAM_SPORE_ACCENT, 0)
    } else if (type === 'sweep') {
      // 휩쓸기 — 부채꼴 120° 를 4블록 셀 사각 타일 묶음으로
      teleZone(server, cast.data.tiles || [], cast.data.cell || 4, AY, durMs, 0, col, acc, 0)
    } else if (type === 'barrage') {
      // 탄막 — 보스 발치 사각 타일 + 파도마다 발사 섬광 기둥 (탄알은 progressCast 가 작은 사각 타일로 날린다)
      sqTele(server, bx, AY, bz, 2, durMs, 0, col, acc, 0)
    } else if (type === 'summon') {
      spots = cast.data.spots || []
      for (kk = 0; kk < spots.length; kk++) sqTele(server, spots[kk].x, AY, spots[kk].z, 1, durMs, 0, col, acc, 0)
    } else if (type === 'quake') {
      // 지진 — 링 3개를 4블록 셀 사각 타일로, 파도 순서대로 시차 예고
      for (wv = 0; wv < def.rings.length; wv++) {
        teleZone(server, (cast.data.ringTiles || [])[wv] || [], cast.data.cell || 4, AY, durMs, wv * def.waveGap * 50, col, acc, 0)
      }
    } else if (type === 'nova') {
      // 광역 폭발 — 전장 8블록 셀 사각 타일(호박/네온 보라) + 안전 구역 3곳은 2블록 청록 사각 타일
      teleZone(server, cast.data.areaTiles || [], cast.data.cell || 8, AY, durMs, 0, col, acc, 0)
      safe = cast.data.safe || []
      teleZone(server, cast.data.safeTiles || [], cast.data.safeCell || 2, AY, durMs, 0, 0x35F2E6, 0xB8FFFA, 2)
    } else if (type === 'volley') {
      // 샷별 사각 타일·빛기둥 패킷은 progressCast 가 각 샷의 launchTick 에 보낸다(시차 발사).
    }
    return cast
  }
  // 패턴별 전용 시작 사운드 (좀비·피글린·철골렘 소리 0%) — 2026-12-24 대검 전조 사운드로 강화
  var CAST_SOUND = {
    slam: ['raks_mobs:boss.swing', 1.15, 0.85],
    sweep: ['raks_mobs:boss.swing', 1.2, 1.05],
    barrage: ['raks_mobs:spore_lord.attack', 0.85, 1.15],
    summon: ['raks_mobs:brown_sporeling.ambient', 0.9, 0.7],
    quake: ['raks_mobs:boss.swing', 1.1, 0.7],
    nova: ['raks_mobs:spore_lord.ambient', 1.1, 0.6],
    volley: ['raks_mobs:spore_lord.attack', 1.25, 0.9]
  }
  function bossCastSound(server, type, x, y, z) {
    var d = CAST_SOUND[type]
    if (!d) return
    playCustomAt(server, d[0], d[1], d[2], x, y, z)
  }
  function playCustomAt(server, soundId, volume, pitch, x, y, z) {
    var srv = server
    if (!srv && FIGHT) srv = FIGHT.server
    if (!srv) return
    var px = Math.round(Number(x)), py = Math.round(Number(y)), pz = Math.round(Number(z))
    if (!isFinite(px) || !isFinite(py) || !isFinite(pz)) { px = AX; py = AY + 1; pz = AZ }
    cmd(srv, 'execute in ' + DIM + ' run playsound ' + soundId + ' hostile @a[x=' + px + ',y=' + py + ',z=' + pz + ',distance=80] ' + px + ' ' + py + ' ' + pz + ' ' + volume + ' ' + pitch)
  }

  // ── 피해 · 상태이상 ────────────────────────────────────────────
  function atkMultOf(f) {
    if (!f) return 1
    var v = Number(f.atkMult)
    return (isFinite(v) && v > 0) ? v : 1
  }
  function dmgMult(diff) {
    var f = FIGHT
    // 난이도 id 를 명시하면 그 난이도의 기본 배율만 돌려준다 (파티 배율은 전투 상태에서만 곱한다)
    if (diff !== undefined) { var d0 = S.diffOf(diff); var m0 = Number(d0.dmgMult); return (isFinite(m0) && m0 > 0) ? m0 : 1 }
    if (!f) { for (var di = 0; di < DIFF_KEYS.length; di++) { var sf = slotOf(DIFF_KEYS[di]).fight; if (sf) { f = sf; break } } }
    var d = S.diffOf(f ? f.diff : CUR_SLOT)
    var m = Number(d.dmgMult)
    var base = (isFinite(m) && m > 0) ? m : 1
    return base * atkMultOf(f)   // 난이도 기본치 × 파티 공격력 배율 (전투 시작 시 고정)
  }
  function damagePlayer(p, amount, boss) {
    if (!p || !alive(p)) return false
    if (isCreative(p)) return false
    var amt = (Number(amount) || 0) * dmgMult()
    try {
      if (typeof p.damageSources === 'function' && typeof p.hurt === 'function') {
        var src = p.damageSources().mobAttack(boss)
        if (src) return !!p.hurt(src, amt)
      }
    } catch (e0) {}
    try { if (typeof p.hurt === 'function') return !!p.hurt(amt) } catch (e1) {}
    return false
  }
  function effectGive(server, p, effectId, seconds, amplifier) {
    if (!p) return
    cmd(server, 'execute in ' + DIM + ' run effect give ' + nameOf(p) + ' ' + effectId + ' ' + seconds + ' ' + amplifier + ' true')
  }
  function knockFrom(p, fromX, fromZ, strength, up) {
    if (!p) return
    try {
      var dx = Number(p.x) - Number(fromX), dz = Number(p.z) - Number(fromZ)
      var len = Math.sqrt(dx * dx + dz * dz)
      if (!(len > 0.0001)) { dx = 0; dz = 1; len = 1 }
      var h = Number(strength) || 0
      setVelocity(p, (dx / len) * h, Number(up) || 0, (dz / len) * h)
    } catch (e) {}
  }
  function slowPlayer(server, p, ticks) {
    effectGive(server, p, 'minecraft:slowness', Math.max(1, Math.round(ticks / 20)), 0)
  }
  function poisonPlayer(server, p, ticks, amp) {
    effectGive(server, p, 'minecraft:poison', Math.max(1, Math.round(ticks / 20)), amp || 0)
  }

  // ── 패턴 처리 ──────────────────────────────────────────────────
  function progressCast(server, cast) {
    if (!cast) return
    var now = TICK
    var type = cast.type
    var level = server.getLevel(DIM)
    var def = patOf(type)
    var elapsed = now - cast.startTick
    var i, j, list, p, ang, d, w, k, shots, waveTick, ring, qcx, qcz, qouter, qinner
    var half, swx, swz
    var spots, spot
    var safe, sidx, isSafe, t
    var shotsV, shotV, remV, tgtV, clV, tv, tvp, allDone
    var colAim, colArea, aimAcc, areaAcc, meleeCol, meleeAcc, p2col
    var bo, bx0, bz0, by0, off, a2, s, st, one, csm, smap, scell, rt, rmap, qcell
    if (type === 'slam') {
      if (!cast.done && now >= cast.resolveTick) {
        cast.done = true
        half = cast.data.half || sqHalf(def.radius)
        list = arenaPlayers(server, 2)
        for (i = 0; i < list.length; i++) {
          p = list[i]
          // 사각 타일 안(블록 경계 기준)만 맞는다
          if (inSquare(p.x, p.z, cast.data.cx, cast.data.cz, half)) {
            damagePlayer(p, def.damage, FIGHT ? FIGHT.boss : null)
            knockFrom(p, cast.data.cx, cast.data.cz, 0.45, def.knockUp * 0.3)
          }
        }
        meleeCol = (cast.phase === 2) ? 0xFF3D8E : 0xFF5A1E
        meleeAcc = (S.TELE && S.TELE.meleeAccent !== undefined) ? S.TELE.meleeAccent : 0xFFC24A
        // 2026-12-25 내려찍기 착탄 — 발광 사각 테두리 충격파 확산 + 사각 안 계단 바위·3D 블록 파편 (빛기둥·일반 사각 충격파 교체)
        sqSlamImpact(server, cast.data.cx, AY, cast.data.cz, half, 0, SLAM_SPORE_MAIN, SLAM_SPORE_ACCENT, 0)
        playCustomAt(server, 'raks_mobs:boss.slam', 1.25, 0.95, cast.data.cx, AY + 0.5, cast.data.cz)
        playSoundAt(level, 'ENTITY_GENERIC_EXPLODE', 1.0, 0.9, cast.data.cx, AY + 0.5, cast.data.cz)
        fxArena(server, { act: 'shake', power: 0.95, ms: 300 }, 4)
        cast.endTick = now
      }
      return
    }
    if (type === 'sweep') {
      if (!cast.done && now >= cast.resolveTick) {
        cast.done = true
        swx = cast.data.bx; swz = cast.data.bz
        rmap = cast.data.tileMap || {}
        qcell = cast.data.cell || 4
        list = arenaPlayers(server, 2)
        for (i = 0; i < list.length; i++) {
          p = list[i]
          // 사각 타일 밖은 절대 안 맞는다 — 부채꼴 안 타일만 포함돼 있다
          if (playerOnTile(rmap, qcell, p)) hitSweep(server, p, swx, swz, def)
        }
        meleeCol = (cast.phase === 2) ? 0xFF3D8E : 0xFF5A1E
        beamZone(server, cast.data.tiles || [], qcell, AY, 22, 0, meleeCol, 0xFFF4D2)
        playCustomAt(server, 'raks_mobs:boss.swing', 1.25, 1.0, swx, AY + 1, swz)
        fxArena(server, { act: 'shake', power: 0.55, ms: 200 }, 4)
        cast.endTick = now
      }
      return
    }
    if (type === 'barrage') {
      if (now < cast.resolveTick) return
      p2col = (cast.phase === 2) ? 0xFF3D8E : 0xFF8AF0
      for (w = 0; w < def.waves; w++) {
        if (now - cast.resolveTick === w * def.waveGap) {
          if (!cast.waveDone['w' + w]) {
            cast.waveDone['w' + w] = true
            bo = FIGHT ? FIGHT.boss : null
            bx0 = bo ? Number(bo.x) : AX
            bz0 = bo ? Number(bo.z) : AZ
            by0 = bo ? Number(bo.y) + 1.8 : AY + 1.8
            off = w * def.waveRotDeg * DEG
            for (k = 0; k < def.perWave; k++) {
              a2 = off + PI2 * k / def.perWave
              cast.data.shots.push({
                x: bx0, z: bz0, y: by0, ox: bx0, oz: bz0, oy: by0,
                dx: Math.cos(a2) * def.speedPerTick, dz: Math.sin(a2) * def.speedPerTick,
                dist: 0, hit: false, wave: w
              })
            }
            // 파도 발사 섬광 — 보스 발치에서 수직 빛기둥
            sqBeam(server, bx0, AY, bz0, 1.5, 12, 0, p2col, 0xFFF4D2)
            playSoundAt(level, 'ENTITY_BLAZE_SHOOT', 0.8, 1.4, bx0, by0, bz0)
          }
        }
      }
      shots = cast.data.shots
      list = arenaPlayers(server, 2)
      for (i = 0; i < shots.length; i++) {
        s = shots[i]
        if (s.hit) continue
        s.x += s.dx; s.z += s.dz; s.dist += def.speedPerTick
        if (s.dist > def.range) { s.hit = true; continue }
        // 탄막 — 작은 1×1블록 사각 타일이 날아간다 (RaksFx square, 2틱 간격)
        if (now % 2 === 0) sqTele(server, s.x, AY, s.z, 0.5, 240, 0, (i % 2 === 0) ? p2col : 0xFFC24A, 0xFFF4D2, 0)
        for (j = 0; j < list.length; j++) {
          p = list[j]
          if (!alive(p)) continue
          if (dist2(s.x, s.z, p.x, p.z) <= def.hitR * def.hitR) {
            s.hit = true
            damagePlayer(p, def.damage, FIGHT ? FIGHT.boss : null)
            poisonPlayer(server, p, def.poisonTicks, 0)
            sqBeam(server, s.x, AY, s.z, 0.75, 14, 0, p2col, 0xFFF4D2)
            break
          }
        }
      }
      return
    }
    if (type === 'summon') {
      if (!cast.done && now >= cast.resolveTick) {
        cast.done = true
        doSummon(server, cast)
        spots = cast.data.spots || []
        for (i = 0; i < spots.length; i++) sqBeam(server, spots[i].x, AY, spots[i].z, 1.0, 16, 0, 0xCC44FF, 0xFF8AF0)
        cast.endTick = now
      }
      return
    }
    if (type === 'quake') {
      qcx = cast.data.cx; qcz = cast.data.cz
      qcell = cast.data.cell || 4
      rt = cast.data.ringTiles || []
      for (w = 0; w < def.rings.length; w++) {
        waveTick = cast.resolveTick + w * def.waveGap
        ring = def.rings[w]
        if (now >= waveTick && !cast.waveDone['q' + w]) {
          cast.waveDone['q' + w] = true
          one = rt[w] || []
          rmap = tileSet(one)
          list = arenaPlayers(server, 2)
          for (i = 0; i < list.length; i++) {
            p = list[i]
            // 도넛 링 타일 안만 맞는다
            if (playerOnTile(rmap, qcell, p)) {
              damagePlayer(p, def.damage, FIGHT ? FIGHT.boss : null)
              slowPlayer(server, p, def.slowTicks)
            }
          }
          beamZone(server, one, qcell, AY, 24, 0, (cast.phase === 2) ? 0xFF3D8E : 0xFF5A1E, 0xFFF4D2)
          playCustomAt(server, 'raks_mobs:boss.slam', 1.3, 0.7, qcx, AY + 0.5, qcz)
          fxArena(server, { act: 'shake', power: 0.95, ms: 280 }, 4)
        }
      }
      if (now >= cast.endTick) cast.done = true
      return
    }
    if (type === 'nova') {
      if (!cast.done && now >= cast.resolveTick) {
        cast.done = true
        safe = cast.data.safe || []
        smap = cast.data.safeMap || {}
        scell = cast.data.safeCell || 2
        list = arenaPlayers(server, 2)
        for (i = 0; i < list.length; i++) {
          p = list[i]
          isSafe = playerOnTile(smap, scell, p)
          if (isSafe) {
            // 안전 구역 — 청록 사각 타일 섬광
            sqTele(server, p.x, AY, p.z, 1, 600, 0, 0x35F2E6, 0xB8FFFA, 2)
          } else {
            damagePlayer(p, def.damage, FIGHT ? FIGHT.boss : null)
            poisonPlayer(server, p, def.poisonTicks, 1)
          }
        }
        // 전장 8블록 사각 타일 폭발 — 안전 구역 타일은 빼고 빛기둥
        one = cast.data.areaTiles || []
        qcell = cast.data.cell || 8
        for (i = 0; i < one.length; i++) {
          t = one[i]
          var inSafe = false
          for (sidx = 0; sidx < safe.length; sidx++) {
            if (dist2(t.x, t.z, safe[sidx].x, safe[sidx].z) <= (safe[sidx].r + 0.5) * (safe[sidx].r + 0.5)) { inSafe = true; break }
          }
          if (inSafe) continue
          sqBeam(server, t.bx + qcell / 2, AY, t.bz + qcell / 2, qcell / 2, 26, 0, 0xCC44FF, 0xFF8AF0)
        }
        playCustomAt(server, 'raks_mobs:boss.slam', 1.35, 0.6, AX, AY + 1, AZ)
        playSoundAt(level, 'ENTITY_GENERIC_EXPLODE', 1.4, 0.7, AX, AY + 1, AZ)
        fxArena(server, { act: 'shake', power: 1.25, ms: 360 }, 4)
        fxArena(server, { act: 'burst', color: 0xFF3D8E }, 4)
        cast.endTick = now
      }
      return
    }
    if (type === 'volley') {
      // 2026-12-25 사각형 격자 「연속 포자 포격」 — 샷마다 정사각 타일 1장 (중심 정수 스냅 · half = 반지름 올림)
      //   · 조준: lockTick(착탄 0.7초 전)까지 대상 추적 → 그 뒤 고정, 고정 순간부터 진홍+황금 조준 타일 맥박
      //   · 착탄: 그 타일 정사각형 안만 피해 + 수직 빛기둥(beamStrike) + 사각 충격파(impactSquare)
      shotsV = cast.data.shots || []
      colAim = (S.TELE && S.TELE.aim !== undefined) ? S.TELE.aim : 0xF22D4E
      colArea = (S.TELE && S.TELE.area !== undefined) ? S.TELE.area : 0xCC44FF
      aimAcc = (S.TELE && S.TELE.aimAccent !== undefined) ? S.TELE.aimAccent : 0xFFE07A
      areaAcc = (S.TELE && S.TELE.areaAccent !== undefined) ? S.TELE.areaAccent : 0xFF8AF0
      list = arenaPlayers(server, 2)
      for (i = 0; i < shotsV.length; i++) {
        shotV = shotsV[i]
        if (shotV.resolved) continue
        if (now < shotV.launchTick) continue
        remV = shotV.impactTick - now
        if (remV < 0) remV = 0
        half = shotV.half || sqHalf(shotV.r)
        // (1) 첫 등장 — 사각 타일 예고
        if (!shotV.started) {
          shotV.started = true
          if (shotV.kind === 'aim') {
            sqTele(server, shotV.x, AY, shotV.z, half, Math.max(50, remV * 50), 0, colAim, aimAcc, 1)
          } else {
            sqTele(server, shotV.x, AY, shotV.z, half, Math.max(50, remV * 50), 0, colArea, areaAcc, 0)
            playSoundAt(level, 'ENTITY_BLAZE_SHOOT', 0.42, 1.25 + (i % 5) * 0.06, shotV.x, AY + 0.4, shotV.z)
          }
        }
        // (2) 조준 추적 — 착탄 0.7초 전(lockTick)까지 대상 플레이어를 따라간다
        if (shotV.kind === 'aim' && !shotV.locked) {
          if (now < shotV.lockTick) {
            tgtV = null
            for (k = 0; k < list.length; k++) {
              tv = list[k]
              if (!tv || !alive(tv)) continue
              tvp = uuidStr(tv) || nameOf(tv)
              if (shotV.targetUuid && tvp === shotV.targetUuid) { tgtV = tv; break }
            }
            if (!tgtV) {
              for (k = 0; k < list.length; k++) { if (list[k] && alive(list[k])) { tgtV = list[k]; break } }
            }
            if (tgtV) {
              clV = clampArena(tgtV.x, tgtV.z, shotV.r + 0.2)
              shotV.x = clV.x; shotV.z = clV.z
              shotV.tracked = true
              if (now % 2 === 0) {
                sqTele(server, shotV.x, AY, shotV.z, half, Math.max(50, remV * 50), 0, colAim, aimAcc, 1)
              }
            }
          } else {
            // (3) 착탄 0.7초 전 — 위치 고정 + 진홍/황금 조준 타일
            shotV.locked = true
            sqTele(server, shotV.x, AY, shotV.z, half, Math.max(50, remV * 50), 0, colAim, aimAcc, 1)
            playSoundAt(level, 'BLOCK_NOTE_BLOCK_PLING', 0.75, 1.9, shotV.x, AY + 0.4, shotV.z)
          }
        }
        // (4) 착탄 — 타일 정사각형 안 그대로 피해 판정 (타일 밖은 절대 안 맞는다)
        if (now >= shotV.impactTick) {
          shotV.resolved = true
          for (j = 0; j < list.length; j++) {
            p = list[j]
            if (!p || !alive(p)) continue
            if (inSquare(p.x, p.z, shotV.x, shotV.z, half)) {
              damagePlayer(p, shotV.damage, FIGHT ? FIGHT.boss : null)
              if ((def.poisonTicks || 0) > 0) poisonPlayer(server, p, def.poisonTicks, def.poisonAmp || 0)
            }
          }
          sqBeam(server, shotV.x, AY, shotV.z, half, 26, 0, (shotV.kind === 'aim') ? colAim : colArea, 0xFFF4D2)
          playCustomAt(server, 'raks_mobs:boss.slam', 0.72, (shotV.kind === 'aim') ? 1.3 : 0.95, shotV.x, AY + 0.5, shotV.z)
          playSoundAt(level, 'ENTITY_GENERIC_EXPLODE', 0.55, 1.15, shotV.x, AY + 0.4, shotV.z)
          fxArena(server, { act: 'shake', power: (shotV.kind === 'aim') ? 0.42 : 0.30, ms: 160 }, 4)
        }
      }
      allDone = true
      for (i = 0; i < shotsV.length; i++) if (!shotsV[i].resolved) { allDone = false; break }
      if (allDone) cast.done = true
      return
    }
  }
  function hitSweep(server, p, ox, oz, def) {
    damagePlayer(p, def.damage, FIGHT ? FIGHT.boss : null)
    knockFrom(p, ox, oz, def.knock * 0.32, 0.28)
    slowPlayer(server, p, def.slowTicks)
  }

  // 포자 소환 — 붉은 포자쟁이(raks_mobs:red_sporeling) 2 + 늪지 좀비(minecraft:zombie) 1 (생존 최대 3마리)
  //   소환수 태그: rrpg_boss_add · rrpg_boss_minion · rrpg_zone_spawn (전역 자연스폰 차단에서 허용)
  function doSummon(server, cast) {
    var def = PAT.summon
    var level = server.getLevel(DIM)
    if (!level) return 0
    var aliveNow = aliveAddCount(level)
    var room = def.maxAdds - aliveNow
    if (room <= 0) return 0
    var plan = []
    var i
    for (i = 0; i < def.redSporelings && plan.length < room; i++) plan.push({ mob: 'raks_mobs:red_sporeling', name: '', red: true })
    for (i = 0; i < def.zombies && plan.length < room; i++) plan.push({ mob: 'minecraft:zombie', name: '늪지 좀비', red: false })
    var spots = (cast && cast.data && cast.data.spots) ? cast.data.spots : []
    var bx = (cast && cast.data) ? Number(cast.data.bx) : AX
    var bz = (cast && cast.data) ? Number(cast.data.bz) : AZ
    var added = 0
    var ang, rr, cpt, nx, nz, nbt, e
    for (i = 0; i < plan.length; i++) {
      if (spots[i]) { nx = Number(spots[i].x); nz = Number(spots[i].z) }
      else {
        ang = PI2 * i / Math.max(1, plan.length) + Math.random() * 0.5
        rr = 3.2 + Math.random() * 0.8
        cpt = clampArena(bx + Math.cos(ang) * rr, bz + Math.sin(ang) * rr, 2.0)
        nx = cpt.x; nz = cpt.z
      }
      nx = Math.max(AX - A.r + 2, Math.min(AX + A.r - 2, Number(nx)))
      nz = Math.max(AZ - A.r + 2, Math.min(AZ + A.r - 2, Number(nz)))
      // 아레나 원 밖으로 벗어나지 않게 한 번 더 원형 클램프
      cpt = clampArena(nx, nz, 2.0)
      nx = cpt.x; nz = cpt.z
      if (plan[i].red) {
        // raks_mobs:red_sporeling — CustomName 없음(언어 이름 '붉은 포자쟁이')
        nbt = '{Tags:["' + B.tagAdd + '","rrpg_boss_minion","rrpg_zone_spawn"],' +
          'CustomNameVisible:0b,PersistenceRequired:1b,' +
          'attributes:[{id:"minecraft:generic.max_health",base:' + def.addHp + 'd},{id:"minecraft:generic.attack_damage",base:' + Math.round(def.addAtk * dmgMult()) + 'd},' +
          '{id:"minecraft:generic.movement_speed",base:0.28d}]}'
      } else {
        nbt = '{Tags:["' + B.tagAdd + '","rrpg_boss_minion","rrpg_zone_spawn"],' +
          'CustomName:\'{"text":"' + plan[i].name + '"}\',CustomNameVisible:0b,PersistenceRequired:1b,' +
          'attributes:[{id:"minecraft:generic.max_health",base:' + def.addHp + 'd},{id:"minecraft:generic.attack_damage",base:' + Math.round(def.addAtk * dmgMult()) + 'd},' +
          '{id:"minecraft:generic.movement_speed",base:0.26d}]}'
      }
      cmd(server, 'execute in ' + DIM + ' run summon ' + plan[i].mob + ' ' + nx.toFixed(2) + ' ' + (AY + 1) + ' ' + nz.toFixed(2) + ' ' + nbt)
      e = findNewAddNear(level, nx, AY + 1, nz, 3.5)
      if (e) {
        try {
          e.persistentData.putInt('raks_rpg_mob_level', def.addLevel)
          e.persistentData.putInt('raks_rpg_mob_zone', 4)
          e.persistentData.putString('raks_rpg_mob_kind', 'hostile')
        } catch (ePd) {}
        try { if (typeof e.setCustomNameVisible === 'function') e.setCustomNameVisible(false) } catch (eCnv) {}
        added++
      }
    }
    dustBurst(level, spots.length ? spots[0].x : bx, AY + 0.6, spots.length ? spots[0].z : bz, 30, COL.p2b, 2.4, 5, 'WITCH')
    return added
  }

  // ── 2페이즈 전환 ───────────────────────────────────────────────
  function enterPhase2(server) {
    if (!FIGHT || FIGHT.phase === 2) return
    FIGHT.phase = 2
    FIGHT.invulnUntil = TICK + B.invulnTicks
    FIGHT.cast = null
    FIGHT.nextDecide = TICK + B.invulnTicks + 10
    var t = TICK + B.invulnTicks
    FIGHT.cd.slam = t + 20
    FIGHT.cd.sweep = t + 50
    FIGHT.cd.barrage = t + 80
    FIGHT.cd.summon = TICK + 200   // 광폭화 진입 직후 첫 소환은 10초 뒤 — 연출·도넛 장판 적응 시간
    FIGHT.cd.quake = t + 70
    FIGHT.cd.nova = t + 120
    FIGHT.cd.volley = t + 95       // 신규 2페이즈 패턴 「연속 포자 포격」 — 광폭화 직후 첫 선보임
    var level = server.getLevel(DIM)
    var bx = AX, bz = AZ
    try { bx = Number(FIGHT.boss.x); bz = Number(FIGHT.boss.z) } catch (e0) {}
    // 2026-12-25 광폭화 전환 — 바닐라 파티클 제거 → RaksFx 3D (진홍 빛기둥 + 사각 충격파)
    sqBeam(server, bx, AY, bz, 3, 30, 0, 0xFF3D8E, 0xFFE07A)
    teleCast(server, { act: 'impact', shape: 'square', x: sqCenter(bx, 5.5), y: AY, z: sqCenter(bz, 5.5), r: 5.5, durMs: 700, delayMs: 0, color: 0xFF3D8E, color2: 0xFFE07A })
    teleCast(server, { act: 'impact', shape: 'square', x: sqCenter(bx, 3.5), y: AY, z: sqCenter(bz, 3.5), r: 3.5, durMs: 700, delayMs: 120, color: 0xCC44FF, color2: 0xFF8AF0 })
    playSoundAt(level, 'ENTITY_WARDEN_ROAR', 1.4, 1.1, bx, AY + 1.5, bz)
    fxArena(server, { act: 'phase', phase: 2, title: '광폭화', sub: '균사체 포자 군주 — 진홍빛 포자 폭주', color: 0xFF3D8E }, 4)
    fxArena(server, { act: 'shake', power: 1.0, ms: 600 }, 4)
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' color red')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' name {"text":"광폭화 · ' + B.name + '","color":"red"}')
    var list = arenaPlayers(server, 4)
    for (var i = 0; i < list.length; i++) tell(list[i], '§c§l[균사체 포자 군주] §r§c광폭화! 2초 무적 포효 뒤 진홍빛 포자가 끓어오릅니다.')
  }
  function checkPhase2(server) {
    if (!FIGHT || FIGHT.phase !== 1) return
    var hp = 0
    if (getBossMaxHp(FIGHT.boss) > 0) hp = getBossHp(FIGHT.boss)
    else { try { hp = Number(FIGHT.boss.getHealth()) } catch (e0) { hp = 0 } }
    if (!(hp > 0)) return          // 가상 체력 0 = 이미 처치 대기 — 광폭화 진입 금지
    // 2페이즈 진입 = 이번 전투의 최대 HP(난이도 · 파티 스케일 반영)의 50% 이하
    var maxHp = Number(FIGHT.hpMax) || B.hp
    if (hp <= maxHp * B.phase2Ratio) enterPhase2(server)
  }

  // ── 퇴장 포탈 잠금 — 보스 클리어 전에는 잠기고, 처치 직후 열린다 ──────
  //   잠금: 전투 중(FIGHT) 또는 보스 소환 대기(PENDING_SPAWN_AT) — 밟거나 우클릭해도 복귀하지 않고
  //         액션바 안내만 · 포탈 바닥(발광석·자수정)을 어두운 블록으로 바꿔 잠금 표시.
  //   개방: 보스 처치(finishVictory) · 전멸 · 시간 초과 · 이탈 · 정리 · 서버 재시작.
  //   중간 포기(/RRPG보스 나가기)는 잠금과 무관하게 기존처럼 입장 좌표로 즉시 복귀한다.
  function exitPortalLocked() {
    return !!FIGHT || PENDING_SPAWN_AT >= 0
  }
  function exitPortalDeny(p) {
    if (!p) return
    actionBar(p, '§c[퇴장 포탈] §f보스를 처치하면 퇴장 포탈이 열립니다! (포기: /RRPG보스 나가기)')
  }
  function setExitPortalVisual(server, locked) {
    var level = server ? server.getLevel(DIM) : null
    if (!level) return false
    var ox = AX + A.exit.dx
    var oz = AZ + A.exit.dz
    var ddx, ddz, rr, id
    for (ddx = -2; ddx <= 2; ddx++) {
      for (ddz = -2; ddz <= 2; ddz++) {
        rr = Math.sqrt(ddx * ddx + ddz * ddz)
        if (rr < 0.8) id = locked ? 'minecraft:crying_obsidian' : 'minecraft:glowstone'
        else if (rr < 1.6) id = locked ? 'minecraft:polished_blackstone' : 'minecraft:amethyst_block'
        else continue
        setBlock(level, ox + ddx, AY, oz + ddz, id)
      }
    }
    return true
  }
  function syncExitPortalVisual(server) {
    var locked = exitPortalLocked()
    if (EXIT_VIS_LOCKED === locked) return false
    if (!setExitPortalVisual(server, locked)) return false
    EXIT_VIS_LOCKED = locked
    return true
  }
  function tryExitPortal(server, p, extra) {
    if (!p) return false
    if (entityDimId(p) !== DIM) return false
    var sk = slotAt(p.x, p.z)
    if (!sk) return false
    return withSlot(sk, function () {
      if (!S.inExit(p.x, p.z, extra || 0, sk)) return false
      if (exitPortalLocked()) { exitPortalDeny(p); return false }
      tpToPad(server, p)
      actionBar(p, '§b[퇴장] §f입장했던 자리로 복귀했습니다.')
      return true
    })
  }

  // ── 전투 틱 ────────────────────────────────────────────────────
  function tickExitPortal(server) {
    var players = playersOf(server)
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p || !isPlayerLike(p)) continue
      if (entityDimId(p) !== DIM) continue
      if (!alive(p)) continue
      var sk = slotAt(p.x, p.z)
      if (!sk) continue
      withSlot(sk, function () {
        if (!S.inExit(p.x, p.z, 0, sk)) return
        tryExitPortal(server, p, 0)
      })
    }
  }
  function tickFight(server) {
    if (!FIGHT) return
    var boss = FIGHT.boss
    var okBoss = false
    try {
      okBoss = !!boss && !(typeof boss.isRemoved === 'function' && boss.isRemoved()) &&
        (Number(boss.getHealth()) > 0 || (getBossMaxHp(boss) > 0 && getBossHp(boss) > 0))
    } catch (e0) { okBoss = false }
    if (!okBoss) { endFight(server, 'gone'); return }
    if (TICK - FIGHT.startTick >= B.timeLimitTicks) { endFight(server, 'timeout'); return }
    syncBossIfDrifted(boss)
    if (TICK % 5 === 0) tickExitPortal(server)
    if (!FIGHT) return
    if (TICK % 20 === 0) {
      // 남은 시간(mm:ss)을 1초마다 전투 참가자에게 — 클라가 보스 체력바 위에 표시
      var leftSec = Math.max(0, Math.ceil((FIGHT.deadlineTick - TICK) / 20))
      if (leftSec !== LAST_CLOCK_SEC) {
        LAST_CLOCK_SEC = leftSec
        fxArena(server, { act: 'clock', leftSec: leftSec, limitSec: Math.round(B.timeLimitTicks / 20), diff: FIGHT.diff }, 4)
      }
    }
    if (TICK % 10 === 0) {
      refreshParticipants(server)
      if (!FIGHT) return
      checkPhase2(server)
      if (!FIGHT) return
      bossbarUpdate(server)
    }
    if (TICK % 20 === 0) { ensureBossStats(boss); purgeArenaJunk(server) }
    if (FIGHT.cast) {
      progressCast(server, FIGHT.cast)
      if (FIGHT.cast && TICK >= FIGHT.cast.endTick) {
        FIGHT.cast = null
        FIGHT.nextDecide = TICK + 8
      }
      return
    }
    if (TICK < FIGHT.invulnUntil) return
    if (TICK >= FIGHT.nextDecide) {
      var next = choosePattern(FIGHT.phase)
      if (next) startCast(server, next)
      else FIGHT.nextDecide = TICK + 10
    }
  }

  // ── 보상 지급 ──────────────────────────────────────────────────
  function randInt(min, max) {
    var lo = Math.floor(Number(min) || 0)
    var hi = Math.floor(Number(max) || lo)
    if (hi <= lo) return lo
    return lo + Math.floor(Math.random() * (hi - lo + 1))
  }
  // 난이도별 보상 표 — def.rewards (확률 chance) + 첫 처치 확정 보상(S.REWARD.firstKill)
  function rollRewards(isFirstKill, diffId) {
    var out = []
    var i, g, c
    var def = S.diffOf(diffId || (FIGHT && FIGHT.diff) || 'normal')
    var list = def.rewards || []
    var ch
    for (i = 0; i < list.length; i++) {
      c = list[i]
      ch = (c.chance === undefined) ? 1 : Number(c.chance)
      if (ch >= 1 || Math.random() < ch) out.push({ id: c.id, count: randInt(c.min, c.max) })
    }
    if (isFirstKill) {
      for (i = 0; i < S.REWARD.firstKill.length; i++) {
        g = S.REWARD.firstKill[i]
        out.push({ id: g.id, count: randInt(g.min, g.max) })
      }
    }
    return out
  }
  function invOf(p) {
    if (!p) return null
    try { if (p.inventory) return p.inventory } catch (e0) {}
    try { if (typeof p.getInventory === 'function') return p.getInventory() } catch (e1) {}
    return null
  }
  function giveItem(p, id, count) {
    if (!p) return false
    var n = Math.max(1, Math.floor(Number(count) || 1))
    var st = null
    try { st = Item.of(String(id)) } catch (e0) { st = null }
    if (!st) return false
    try { st.setCount(n) } catch (e1) {}
    var inv = invOf(p)
    if (inv && typeof inv.add === 'function') {
      try { inv.add(st); return true } catch (e2) {}
    }
    try { if (typeof p.give === 'function') { p.give(st); return true } } catch (e3) {}
    return false
  }
  function rewardText(list) {
    var parts = []
    for (var i = 0; i < list.length; i++) {
      var it = S.itemById(list[i].id)
      var nm = it ? it.name : list[i].id
      parts.push(nm + ' ×' + list[i].count)
    }
    return parts.join(' · ')
  }

  // ── 보스 처치 → 전직 해금 (RpgJob 브리지) ─────────────────────────
  //   1번째 보스 처치 기록은 RpgJob_Shared_v1.js hasBossCleared 가 p.persistentData(raks_boss_cleared_spore_lord) 를 읽는다.
  //   RpgJob_Server_v1.js 의 global.RpgJob.srv.markBossCleared(p, key) 가 같은 저장소(p.persistentData)에 쓰므로
  //   승리자마다 이 브리지를 먼저 호출하고, 브리지가 없거나 실패하면 같은 키를 직접 쓴다(저장소 불일치 없음).
  var BOSS_CLEAR_KEY = 'raks_boss_cleared_spore_lord'
  function markBossCleared(p) {
    if (!p) return false
    var JJ = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    var flag = (JJ && JJ.BOSS_FLAG_SPORE_LORD) ? String(JJ.BOSS_FLAG_SPORE_LORD) : BOSS_CLEAR_KEY
    if (JJ && JJ.srv && typeof JJ.srv.markBossCleared === 'function') {
      try {
        if (JJ.srv.markBossCleared(p, 'spore_lord')) return true
      } catch (e0) { warnOnce('mark_boss_cleared', e0) }
    }
    try {
      if (p.persistentData && typeof p.persistentData.putBoolean === 'function') {
        p.persistentData.putBoolean(flag, true)
        return true
      }
    } catch (e1) { warnOnce('mark_boss_cleared_direct', e1) }
    return false
  }

  // ── 승리 · 종료 · 초기화 ───────────────────────────────────────
  function finishVictory(server) {
    if (!FIGHT) return
    var f = FIGHT
    var boss = f.boss
    var level = server.getLevel(DIM)
    var bx = AX, by = AY + 1, bz = AZ
    try { bx = Number(boss.x); by = Number(boss.y); bz = Number(boss.z) } catch (e0) {}
    var winners = arenaPlayers(server, 2)
    if (winners.length === 0) {
      // 아레나 밖으로 밀려난 참가자까지 포함 — 직전 참여자 목록에서 살아 있는 플레이어
      var pmap = f.participants || {}
      var k
      for (k in pmap) {
        if (!pmap.hasOwnProperty(k)) continue
        var q = pmap[k]
        if (q && alive(q) && entityDimId(q) === DIM) winners.push(q)
      }
    }
    var first = ''
    try { first = String(server.persistentData.getString(B.firstKillKey) || '') } catch (e1) {}
    var isFirst = first !== '1'
    var i, p, list, txt
    var diffId = f.diff || 'normal'
    for (i = 0; i < winners.length; i++) {
      p = winners[i]
      markBossCleared(p)   // Lv.20 + 1번째 보스 처치 → 전직 8종 해금 플래그 (승리자 전원)
      list = rollRewards(isFirst, diffId)
      var given = []
      for (var j = 0; j < list.length; j++) {
        if (giveItem(p, list[j].id, list[j].count)) given.push(list[j])
      }
      txt = rewardText(given)
      tell(p, '§d§l══════ 균사체 포자 군주 처치 ══════')
      if (isFirst) tell(p, '§6[첫 처치 확정 보상] §f' + txt)
      else tell(p, '§f보상: ' + txt)
      actionBar(p, '§d[균사체 포자 군주] §f처치 완료! §b퇴장 포탈이 열렸습니다! §7잠시 후 입장했던 자리로 복귀합니다.')
      fxTo(p, { act: 'victory', title: '균사체 포자 군주 처치', sub: '4구역 늪지 보스 격파 · ' + (S.diffOf(diffId).name), color: 0xFFD36A })
    }
    if (isFirst && winners.length > 0) {
      try { server.persistentData.putString(B.firstKillKey, '1') } catch (e2) {}
    }
    // 승리 연출
    if (level) {
      sqBeam(server, bx, AY, bz, 2.5, 32, 0, 0xFFD36A, 0xFFFBE8)
      teleCast(server, { act: 'impact', shape: 'square', x: sqCenter(bx, 5), y: AY, z: sqCenter(bz, 5), r: 5, durMs: 800, delayMs: 0, color: 0xFFD36A, color2: 0xFFFBE8 })
      teleCast(server, { act: 'impact', shape: 'square', x: sqCenter(bx, 8), y: AY, z: sqCenter(bz, 8), r: 8, durMs: 900, delayMs: 160, color: 0xFF8AF0, color2: 0x35F2E6 })
      playSoundAt(level, 'ENTITY_WITHER_DEATH', 0.9, 1.4, bx, by + 1, bz)
    }
    cleanupAdds(level)
    removeBossbar(server)
    var names = []
    for (i = 0; i < winners.length; i++) names.push(nameOf(winners[i]))
    if (names.length > 0) RETURN_QUEUE.push({ atTick: TICK + D.returnDelayTicks, names: names })
    FIGHT = null
    PENDING_SPAWN_AT = -1
    syncExitPortalVisual(server)   // 보스 처치 직후 퇴장 포탈 개방
    COOLDOWN_UNTIL = TICK + B.cooldownTicks
    LAST_END = { reason: 'victory', tick: TICK, at: Date.now() }
    releaseLock('victory')
  }
  function endFight(server, reason) {
    var f = FIGHT
    if (!f) return
    FIGHT = null
    PENDING_FINISH = null
    var level = server ? server.getLevel(DIM) : null
    if (level) {
      discardTaggedNear(level, B.tagBoss, AX, AZ, A.r + 12)
      cleanupAdds(level)
    }
    removeBossbar(server)
    var names = []
    var list = arenaPlayers(server, 4)
    var i, p
    for (i = 0; i < list.length; i++) names.push(nameOf(list[i]))
    if (reason === 'timeout') {
      fxArenaRaw(list, { act: 'timeout', title: '제한 시간 초과', sub: '보스가 물러났습니다 — 입장했던 자리로 복귀', color: 0xFF6B6B })
      for (i = 0; i < list.length; i++) {
        p = list[i]
        tell(p, '§e[균사체 포자 군주] 제한 시간 8분을 넘겨 보스가 물러났습니다. 입장했던 자리로 복귀합니다.')
      }
      if (names.length > 0) RETURN_QUEUE.push({ atTick: TICK + 10, names: names })
    } else if (reason === 'wipe') {
      fxArenaRaw(list, { act: 'wipe', title: '전멸', sub: '균사체가 스러집니다 — 모험가 마을에서 부활', color: 0xFF3D8E })
    } else if (reason === 'leave') {
      fxArenaRaw(list, { act: 'leave', title: '전장 이탈', sub: '보스가 다시 잠들었습니다', color: 0x9C86C9 })
      for (i = 0; i < list.length; i++) tell(list[i], '§e[균사체 포자 군주] 아레나를 떠나 보스가 다시 잠들었습니다.')
    } else if (reason === 'timeout_keep') {
      // OP 정리 아님 — 메시지 없음
    }
    PENDING_SPAWN_AT = -1
    syncExitPortalVisual(server)   // 전투 종료(시간 초과·전멸·이탈) → 퇴장 포탈 원상 복구
    COOLDOWN_UNTIL = TICK + B.cooldownTicks
    LAST_END = { reason: String(reason), tick: TICK, at: Date.now() }
    releaseLock('end:' + String(reason))
  }
  function cleanupAll(server) {
    // 두 난이도 슬롯 전부 초기화 (보통 · 어려움)
    for (var ci = 0; ci < DIFF_KEYS.length; ci++) {
      withSlot(DIFF_KEYS[ci], function () {
        FIGHT = null
        PENDING_FINISH = null
        PENDING_SPAWN_AT = -1
        COOLDOWN_UNTIL = 0
        ROOM_LOCK = null
        syncExitPortalVisual(server)   // 정리 → 퇴장 포탈 개방 상태로 복구
      })
    }
    bindSlot('normal')
    RETURN_QUEUE = []
    PAD_DWELL = {}
    PORTAL_LOCK = {}
    ENTRY_POS = {}
    UI_WATCH = {}
    var level = server ? server.getLevel(DIM) : null
    var n = 0
    if (level) {
      n += discardTagged(level, B.tagBoss)
      n += discardTagged(level, B.tagAdd)
    }
    removeBossbar(server)
    return n
  }

  // ── 복귀 · 텔레포트 ────────────────────────────────────────────
  function tpToArena(server, p) {
    if (!p) return false
    var ex = AX + A.entry.dx + 0.5
    var ey = AY + 1
    var ez = AZ + A.entry.dz + 0.5
    return cmd(server, 'execute in ' + DIM + ' run tp ' + nameOf(p) + ' ' + ex + ' ' + ey + ' ' + ez + ' 180 0')
  }
  // ── 복귀 좌표: 플레이어가 보스전에 입장한 순간의 정확한 위치(per-player) ──
  function entryKeyOf(p) { return uuidStr(p) || nameOf(p) }
  function captureEntryPos(p) {
    if (!p) return false
    var u = entryKeyOf(p)
    if (!u) return false
    var x = Number(p.x), y = Number(p.y), z = Number(p.z)
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return false
    var yaw = 0, pitch = 0
    try { yaw = Number(p.getYaw()) } catch (e0) { try { yaw = Number(p.getYRot()) } catch (e1) {} }
    try { pitch = Number(p.getPitch()) } catch (e2) { try { pitch = Number(p.getXRot()) } catch (e3) {} }
    if (!isFinite(yaw)) yaw = 0
    if (!isFinite(pitch)) pitch = 0
    ENTRY_POS[u] = { dim: entityDimId(p) || DIM, x: x, y: y, z: z, yaw: yaw, pitch: pitch }
    return true
  }
  function clearEntryPos(p) {
    try { delete ENTRY_POS[entryKeyOf(p)] } catch (e) {}
  }
  function bossBlockIdAt(level, x, y, z) {
    try {
      var b = level.getBlock(x, y, z)
      if (b) {
        var id = String(b.id)
        var cut = id.indexOf('[')
        if (cut > 0) id = id.substring(0, cut)
        if (id && id.indexOf(':') > 0) return id
      }
    } catch (e) {}
    return ''
  }
  function passableId(id) {
    if (!id) return false
    if (id === 'minecraft:air' || id === 'minecraft:cave_air' || id === 'minecraft:void_air') return true
    return id === 'minecraft:short_grass' || id === 'minecraft:tall_grass' || id === 'minecraft:fern' || id === 'minecraft:large_fern' ||
      id === 'minecraft:vine' || id === 'minecraft:glow_lichen' || id === 'minecraft:moss_carpet' || id === 'minecraft:snow' ||
      id === 'minecraft:dandelion' || id === 'minecraft:poppy' || id === 'minecraft:blue_orchid' || id === 'minecraft:oxeye_daisy' ||
      id === 'minecraft:cornflower' || id === 'minecraft:pink_petals' || id === 'minecraft:red_mushroom' || id === 'minecraft:brown_mushroom' ||
      id === 'minecraft:dead_bush' || id.indexOf('_tulip') > 0 || id.indexOf('_flower') > 0
  }
  function spotFree(level, x, y, z) {
    if (!level) return false
    var bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z)
    var a = bossBlockIdAt(level, bx, by, bz)
    var b = bossBlockIdAt(level, bx, by + 1, bz)
    if (a && !passableId(a)) return false
    if (b && !passableId(b)) return false
    return true
  }
  // 저장 좌표가 없거나 막혔을 때만 — 실제 지표면을 아래로 훑어 위 2칸이 빈 안전 Y 를 찾는다
  function surfaceSafeY(level, x, z) {
    if (!level) return -1
    var bx = Math.floor(x), bz = Math.floor(z)
    for (var y = 300; y >= -60; y--) {
      var id = bossBlockIdAt(level, bx, y, bz)
      if (!id) continue
      if (id === 'minecraft:air' || id === 'minecraft:cave_air' || id === 'minecraft:void_air') continue
      if (id === 'minecraft:water' || id === 'minecraft:lava' || id === 'minecraft:kelp' || id === 'minecraft:kelp_plant' || id === 'minecraft:seagrass' || id === 'minecraft:tall_seagrass') continue
      if (passableId(id)) continue
      if (passableId(bossBlockIdAt(level, bx, y + 1, bz)) && passableId(bossBlockIdAt(level, bx, y + 2, bz))) return y + 1
    }
    return -1
  }
  // 복귀: ① 입장 순간 저장 좌표(정확한 자리) → ② 저장값 없음/막힘일 때만 지표면 안전 Y 폴백
  function tpToPad(server, p) {
    if (!p) return false
    var u = entryKeyOf(p)
    var e = ENTRY_POS[u]
    var mainLv = server ? server.getLevel(DIM) : null
    if (!mainLv && FIGHT && FIGHT.server) mainLv = FIGHT.server.getLevel(DIM)
    if (e && isFinite(e.x) && isFinite(e.y) && isFinite(e.z)) {
      var tdim = e.dim || DIM
      var lv2 = null
      try { lv2 = server ? server.getLevel(tdim) : null } catch (eLv) { lv2 = null }
      if (!lv2 && tdim === DIM) lv2 = mainLv
      if (lv2 && spotFree(lv2, e.x, e.y, e.z)) {
        var okTp = cmd(server, 'execute in ' + tdim + ' run tp ' + nameOf(p) + ' ' + e.x + ' ' + e.y + ' ' + e.z + ' ' + e.yaw + ' ' + e.pitch)
        clearEntryPos(p)
        return okTp
      }
    }
    // 폴백 — 텔포진 자리의 실제 지표면
    var ps = S.padSpot()
    var px = Number(ps.x) + 0.5
    var pz = Number(ps.z) + 0.5
    var y = -1
    if (mainLv) y = surfaceSafeY(mainLv, px, pz)
    if (!(y > 0)) y = AY + 1
    var r = cmd(server, 'execute in ' + DIM + ' run tp ' + nameOf(p) + ' ' + px + ' ' + y + ' ' + pz + ' 0 0')
    clearEntryPos(p)
    return r
  }
  function processReturns(server) {
    if (!RETURN_QUEUE.length) return
    var players = playersOf(server)
    var i, j, q
    for (i = RETURN_QUEUE.length - 1; i >= 0; i--) {
      q = RETURN_QUEUE[i]
      if (TICK < q.atTick) continue
      RETURN_QUEUE.splice(i, 1)
      for (j = 0; j < q.names.length; j++) {
        for (var k = 0; k < players.length; k++) {
          if (nameOf(players[k]) === q.names[j] && entityDimId(players[k]) === DIM && alive(players[k])) {
            tpToPad(server, players[k])
            break
          }
        }
      }
    }
  }

  // ── 「보스 던전」 입장 — 검증(락·레벨·일일·지갑) → 입장료 차감 → 좌표 저장 → kubejs:rrpg_boss 아레나 ──
  //   ★ 난이도별 독립 슬롯: diffId 슬롯(normal 아레나 0,0 · hard 아레나 +800,0)으로 바인딩해서 처리한다.
  //      보통 1파티 + 어려움 1파티가 동시에 입장·전투 가능 — 락·쿨·아레나·보스·보상이 완전히 따로.
  function enterArena(server, p, source, diffId) {
    if (!server || !p) return false
    var did = normDiff(diffId || (ROOM_LOCK && ROOM_LOCK.diff) || DEFAULT_DIFF)
    return withSlot(did, function () { return enterArenaSlot(server, p, source, did) })
  }
  function enterArenaSlot(server, p, source, did) {
    var isOp = source === 'op'
    var pDim = entityDimId(p)
    var def = D.diffs[did] || S.diffOf(did)
    var inPadDim = pDim === PAD_DIM
    if (!isOp && !inPadDim && !(pDim === DIM && lockMine(p))) {
      tell(p, '§e[보스 던전] 늪지 보스 입구에서만 입장할 수 있습니다.')
      return false
    }
    // 1파티 독점 락 — 다른 파티/플레이어가 진행 중이면 절대 차단 (입장료 차감 0 · OP 테스트는 예외)
    if (ROOM_LOCK && !lockMine(p) && !isOp) {
      var rem = lockRemainSec()
      tell(p, '§c[보스 던전] 다른 파티가 진행 중입니다 — 입장 불가 §7· 남은 시간 ' + S.fmtTime(rem))
      return false
    }
    if (!ROOM_LOCK && TICK < COOLDOWN_UNTIL && !isOp) {
      var left = Math.max(1, Math.ceil((COOLDOWN_UNTIL - TICK) / 20))
      tell(p, '§e[보스 던전] 보스가 재정비 중입니다 — ' + left + '초 후에 다시 도전할 수 있어요.')
      return false
    }
    if (!isOp) {
      var needLv = Number(def.levelReq) || D.levelReq
      if (myLevelOf(p) < needLv) {
        tell(p, '§c[보스 던전] 입장 레벨이 부족합니다. (필요 Lv.' + needLv + ')')
        return false
      }
      if (dailyUsed(server, p) >= D.dailyLimit) {
        tell(p, '§c[보스 던전] 오늘 입장 횟수를 모두 사용했습니다. (하루 ' + D.dailyLimit + '회)')
        return false
      }
      if (def.fee > 0 && goldOf(server, p) < def.fee) {
        tell(p, '§c[보스 던전] 입장료가 부족합니다. — 필요 ' + fmtWon(def.fee) + ' / 소지금 ' + fmtWon(goldOf(server, p)))
        return false
      }
    }
    ensureArena(server)
    var group = inPadDim ? partyNear(server, p, 16) : [p]
    var i, q, eu, members = []
    var entered = []
    for (i = 0; i < group.length; i++) {
      q = group[i]
      if (!q || !alive(q)) continue
      if (!isOp) {
        // 파티원도 각자 입장료 지불 — 부족하면 그 사람만 제외 (쉬움은 입장료 0원 → 검사·차감 생략)
        if (def.fee > 0 && goldOf(server, q) < def.fee) {
          if (q !== p) tell(q, '§e[보스 던전] 입장료가 부족해 이번 입장에서 제외되었습니다. — 필요 ' + fmtWon(def.fee))
          continue
        }
        if (def.fee > 0 && !deductGold(server, q, def.fee)) {
          if (q !== p) tell(q, '§e[보스 던전] 입장료 결제에 실패해 이번 입장에서 제외되었습니다.')
          continue
        }
        dailyAdd(server, q, 1)
      }
      entered.push(q)
    }
    if (entered.length === 0) return false
    // 락 설정/확장 (같은 파티면 합류 허용)
    if (!ROOM_LOCK) {
      for (i = 0; i < entered.length; i++) members.push(uuidStr(entered[i]))
      ROOM_LOCK = {
        partyId: partyIdOf(p), ownerUuid: uuidStr(p), ownerName: nameOf(p),
        members: members, diff: def.id, atTick: TICK, graceUntil: TICK + 100
      }
    } else {
      for (i = 0; i < entered.length; i++) {
        eu = uuidStr(entered[i])
        if (eu && ROOM_LOCK.members.indexOf(eu) < 0) ROOM_LOCK.members.push(eu)
      }
    }
    for (i = 0; i < entered.length; i++) {
      q = entered[i]
      captureEntryPos(q)   // 입장 바로 그 순간의 dim·x·y·z·yaw·pitch 저장 → 복귀는 항상 이 자리로
      tpToArena(server, q)
      fxTo(q, { act: 'enter', title: '균사체 심장부', sub: D.bossName + ' · ' + def.name, color: 0xB07CFF })
      if (isOp) tell(q, '§5[균사체 심장부] §f「' + D.bossName + '」가 깨어납니다…')
      else if (def.fee > 0) tell(q, '§a[보스 던전] §f입장료 ' + fmtWon(def.fee) + ' 지불 · 「' + D.bossName + '」 ' + def.name + ' 난이도로 입장했습니다.')
      else tell(q, '§a[보스 던전] §f무료 입장 · 「' + D.bossName + '」 ' + def.name + ' 난이도로 입장했습니다.')
      unwatchUi(q)
      try { q.sendData(CH_UI, { act: 'close' }) } catch (eCl) {}
    }
    if (!FIGHT && PENDING_SPAWN_AT < 0) PENDING_SPAWN_AT = TICK + 20
    syncExitPortalVisual(server)   // 입장 즉시 보스 클리어 전까지 퇴장 포탈 잠금
    try { broadcastUi(server) } catch (eBc) {}
    return true
  }
  function fmtWon(n) {
    try {
      var W = (typeof global !== 'undefined' && global) ? global.RaksWallet : null
      if (W && typeof W.won === 'function') return String(W.won(Number(n) || 0))
    } catch (e0) {}
    return String(Math.floor(Number(n) || 0)) + '원'
  }
  // 난이도 슬롯과 무관하게 틱당 1번만 도는 부분 — 늪지 입구 포탈(밟기·잠금) 처리
  function tickPad(server) {
    if (!PAD_ENABLED) return   // 2026-12-29 늪지 입구 포탈 비활성화 — 밟기·파티클·UI 자동 오픈 없음
    var players = playersOf(server)
    var i, p, u, pdim, lk, nowMs
    for (i = 0; i < players.length; i++) {
      p = players[i]
      if (!p || !isPlayerLike(p)) continue
      pdim = entityDimId(p)
      u = uuidStr(p) || nameOf(p)
      if (pdim !== PAD_DIM) {
        // 늪지 포탈 차원을 벗어나면 입구 락·대기 초기화(돌아올 때 바로 열리게)
        PAD_DWELL[u] = 0
        if (PORTAL_LOCK[u]) { try { delete PORTAL_LOCK[u] } catch (ePl) {} }
        continue
      }
      if (!alive(p)) { PAD_DWELL[u] = 0; continue }
      nowMs = Date.now()
      lk = PORTAL_LOCK[u]
      if (S.inPad(p.x, p.z, 0)) {
        if (lk && lk.blocked) {
          // ★ 닫기/오픈 뒤 잠금 — 포탈 밖으로 나가기 전에는 절대 재오픈하지 않는다
          PAD_DWELL[u] = 0
        } else {
          // 늪지 입구 포탈 위에 0.5초 서 있으면 즉시 텔레포트하지 않고 「보스 던전」 UI 를 연다
          PAD_DWELL[u] = (PAD_DWELL[u] || 0) + 1
          if (PAD_DWELL[u] >= P.enterTicks) {
            PAD_DWELL[u] = 0
            requestOpenUi(server, p, 'pad')   // 내부에서 lockPortal(u) 도 건다
          }
        }
      } else {
        PAD_DWELL[u] = 0
        if (lk && lk.blocked) {
          // 이탈 필수 + 최소 1.5초 유예 — 둘 다 만족할 때만 잠금 해제(다시 밟으면 즉시 정상 오픈)
          if (!S.inPad(p.x, p.z, PORTAL_EXIT_MARGIN) && nowMs >= (lk.graceUntilMs || 0)) {
            try { delete PORTAL_LOCK[u] } catch (ePl2) {}
          }
        }
      }
    }
  }
  // 슬롯별 틱(전투 없을 때) — 아레나 잡몹 정리 + 비전투 중 퇴장 포탈 밟기 복귀
  function tickIdle(server) {
    if (TICK % 100 === 0) purgeArenaJunk(server)
    var players = playersOf(server)
    var i, p, skE
    for (i = 0; i < players.length; i++) {
      p = players[i]
      if (!p || !isPlayerLike(p)) continue
      if (entityDimId(p) !== DIM || !alive(p)) continue
      skE = slotAt(p.x, p.z)
      if (skE !== CUR_SLOT) continue
      if (S.inExit(p.x, p.z, 0, skE)) tryExitPortal(server, p, 0)
    }
  }
  // 입구 포탈 잠금 — 플레이어가 닫기(close)를 보내거나 창을 열어 준 순간부터 잠긴다.
  function lockPortal(u) {
    if (!u) return
    var now = Date.now()
    PORTAL_LOCK[u] = { blocked: true, sinceMs: now, graceUntilMs: now + PORTAL_LOCK_GRACE_MS }
  }

  // ── 가상 HP 확정 처치 · 실제 HP 드리프트 보정 ──────────────────
  function serverOfEnt(ent) {
    if (!ent) return null
    try { var s = ent.server; if (s) return s } catch (e0) {}
    try { var lv = ent.level; if (lv && lv.server) return lv.server } catch (e1) {}
    try { if (FIGHT && FIGHT.server) return FIGHT.server } catch (e2) {}
    return null
  }
  function syncBossIfDrifted(boss) {
    if (!boss) return
    if (!(getBossMaxHp(boss) > 0) || !(getBossHp(boss) > 0)) return
    try {
      var realMax = Number(boss.getMaxHealth())
      if (!(realMax > 0)) return
      var want = (getBossHp(boss) / getBossMaxHp(boss)) * realMax
      if (want < 1) want = 1
      if (Math.abs(Number(boss.getHealth()) - want) > 0.5) boss.setHealth(want)
    } catch (e0) {}
  }
  // bossHp <= 0 이면 다음 틱에 여기서 확정 처치: 승리 보상 → 마지막 피해의 공격자 source 로 kill(처치 경험치·딜 미터 발동)
  function resolvePendingFinish(server) {
    if (!PENDING_FINISH) return
    var pf = PENDING_FINISH
    PENDING_FINISH = null
    var boss = pf.boss
    if (!server) server = serverOfEnt(boss)
    if (FIGHT && boss && (boss === FIGHT.boss || entityKey(boss) === FIGHT.key)) {
      setBossHp(boss, 0)
      finishVictory(server)
      if (!server) server = serverOfEnt(boss)
    }
    if (boss && server) {
      var removed = false
      try { removed = !!(typeof boss.isRemoved === 'function' && boss.isRemoved()) } catch (e0) {}
      if (!removed) {
        FINISH_KILLING = true
        try {
          var killed = false
          // 마지막 한 방: 실제 HP 를 아주 작게(0.1) 만들고 공격자 source 로 1 피해 —
          //   무적 시간을 지워 처치 경험치(공격자)·딜 미터·처치 연출이 정상 발동하게 한다.
          try { boss.persistentData.putInt('raks_boss_finishing', 1) } catch (eF0) {}
          try { boss.setHealth(0.1) } catch (eF1) {}
          try { boss.invulnerableTime = 0 } catch (eF2) {}
          try { boss.hurtTime = 0 } catch (eF3) {}
          if (pf.source && typeof boss.hurt === 'function') {
            try { killed = !!boss.hurt(pf.source, 1) } catch (eK1) { killed = false }
          }
          var stillAlive = false
          try { stillAlive = Number(boss.getHealth()) > 0 && !(typeof boss.isRemoved === 'function' && boss.isRemoved()) } catch (eF4) { stillAlive = true }
          if (!killed || stillAlive) {
            try { if (typeof boss.kill === 'function') boss.kill() } catch (eK2) {}
            try { if (Number(boss.getHealth()) > 0) boss.setHealth(0) } catch (eK3) {}
          }
        } finally {
          try { if (boss && boss.persistentData) boss.persistentData.putInt('raks_boss_finishing', 0) } catch (eF5) {}
          FINISH_KILLING = false
        }
      }
    }
    delete OVERFLOW_RATIO[pf.key]
  }

  // ── 상태 요약 (OP /RRPG보스 상태) — 난이도 슬롯별로 따로 보여준다 ──────────
  function statusText(server) {
    var out = []
    out.push('§6[RRPG보스 상태]')
    for (var si = 0; si < DIFF_KEYS.length; si++) {
      var dk = DIFF_KEYS[si]
      bindSlot(dk)
      var dl = D.diffs[dk]
      out.push('§e── [' + (dl ? dl.name : dk) + '] 아레나 (' + AX + ',' + AY + ',' + AZ + ') ──')
      if (FIGHT) {
        var hp = 0
        var vmax = getBossMaxHp(FIGHT.boss)
        if (vmax > 0) hp = Math.round(getBossHp(FIGHT.boss))
        else { try { hp = Math.round(Number(FIGHT.boss.getHealth())) } catch (e0) { hp = 0 } }
        var sec = Math.round((TICK - FIGHT.startTick) / 20)
        var leftSec = Math.max(0, Math.ceil((FIGHT.deadlineTick - TICK) / 20))
        out.push('§f전투 중 §7— ' + B.name + ' · ' + (FIGHT.phase === 2 ? '§c2페이즈(광폭화)' : '§d1페이즈') + ' §f[' + S.diffOf(FIGHT.diff).name + '] HP ' + hp + '/' + Math.round(vmax || B.hp) + ' §7· 경과 ' + sec + '초 / 남은 ' + S.fmtTime(leftSec))
        out.push('§7파티 ' + (FIGHT.partySize || 1) + '명 스케일 — 최대 HP ×' + Number(FIGHT.hpMult || 1).toFixed(2) + ' · 공격력 ×' + Number(FIGHT.atkMult || 1).toFixed(2))
        out.push('§7참가자 ' + (FIGHT.participantNames ? FIGHT.participantNames.length : 0) + '명' + (FIGHT.participantNames && FIGHT.participantNames.length ? ' (' + FIGHT.participantNames.join(', ') + ')' : '') + ' · 소환수 ' + aliveAddCount(server ? server.getLevel(DIM) : null))
        if (FIGHT.cast) out.push('§7시전 중: ' + (patOf(FIGHT.cast.type) || PAT[FIGHT.cast.type]).name)
        if (TICK < FIGHT.invulnUntil) out.push('§7무적 포효 남은 시간: ' + Math.ceil((FIGHT.invulnUntil - TICK) / 20) + '초')
      } else {
        out.push('§7전투 없음' + (TICK < COOLDOWN_UNTIL ? ' · 재정비 ' + Math.ceil((COOLDOWN_UNTIL - TICK) / 20) + '초 남음' : ' · 입장 가능'))
      }
      out.push('§7보스방 락: ' + (ROOM_LOCK ? ('§c진행 중 §7— ' + ROOM_LOCK.ownerName + ' · ' + S.diffOf(ROOM_LOCK.diff).name + ' · 남은 시간 ' + S.fmtTime(lockRemainSec())) : '§a없음'))
      var lv = server ? server.getLevel(DIM) : null
      out.push('§7아레나 ' + DIM + ' (' + AX + ',' + AY + ',' + AZ + ') ' + (isArenaBuilt(lv) ? '생성됨' : '미생성'))
      saveSlot()
    }
    bindSlot('normal')
    out.push('§7입구 포탈 ' + PAD_DIM + ' (' + psText() + ')')
    return out.join('\n')
  }
  function psText() {
    var ps = S.padSpot()
    return ps.x + ',' + ps.z
  }

  // ══════════════════════════════════════════════════════════════
  //  보스방 1파티 독점 락 · 일일 횟수 · 전투력 · 「보스 던전」 UI 상태
  // ══════════════════════════════════════════════════════════════
  function partyIdOf(p) {
    var u = uuidStr(p) || nameOf(p)
    try {
      if (FTBTeamsAPI) {
        var api = FTBTeamsAPI.api()
        if (api && api.isManagerLoaded()) {
          var mgr = api.getManager()
          var opt = mgr ? mgr.getTeamForPlayer(p) : null
          if (opt && opt.isPresent()) {
            var team = opt.get()
            if (team && team.isPartyTeam()) return 'party:' + String(team.getId())
          }
        }
      }
    } catch (eParty) {}
    return 'solo:' + u
  }
  function lockMine(p) {
    if (!ROOM_LOCK || !p) return false
    var u = uuidStr(p)
    if (ROOM_LOCK.ownerUuid === u) return true
    if (ROOM_LOCK.members && ROOM_LOCK.members.indexOf(u) >= 0) return true
    return partyIdOf(p) === ROOM_LOCK.partyId
  }
  function lockRemainSec() {
    var endTick = -1
    if (FIGHT) endTick = FIGHT.deadlineTick
    else if (ROOM_LOCK && ROOM_LOCK.graceUntil) endTick = ROOM_LOCK.graceUntil
    if (endTick < 0) return 0
    return Math.max(0, Math.ceil((endTick - TICK) / 20))
  }
  function releaseLock(reason) {
    if (!ROOM_LOCK) return false
    var name = ROOM_LOCK.ownerName
    ROOM_LOCK = null
    saveSlot()
    try { console.info(TAG + ' 보스방 락 해제 [' + CUR_SLOT + '] (' + String(reason || '') + ') — ' + name) } catch (e0) {}
    try { broadcastUi(null) } catch (e1) {}
    return true
  }
  function lockSetDiff(diff) {
    if (ROOM_LOCK) ROOM_LOCK.diff = diff
  }

  // ── 일일 입장 횟수 (Asia/Seoul 날짜 기준 · player uuid 별) ────────────
  function dateKeyKst() {
    var d = new Date(Date.now() + 9 * 3600 * 1000)
    var y = d.getUTCFullYear()
    var m = d.getUTCMonth() + 1
    var dd = d.getUTCDate()
    return String(y) + '-' + (m < 10 ? '0' : '') + m + '-' + (dd < 10 ? '0' : '') + dd
  }
  function dailyMap(server) {
    var out = {}
    var raw = ''
    try { raw = String(server.persistentData.getString(DAILY_KEY) || '') } catch (e0) { raw = '' }
    if (!raw) return out
    var today = dateKeyKst()
    var lines = raw.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var parts = String(lines[i] || '').split('|')
      if (parts.length < 3) continue
      if (parts[1] !== today) continue
      out[parts[0]] = Number(parts[2]) || 0
    }
    return out
  }
  function dailyUsed(server, p) {
    var u = uuidStr(p)
    if (!u) return 0
    var m = dailyMap(server)
    return Number(m[u]) || 0
  }
  function dailyAdd(server, p, n) {
    var u = uuidStr(p)
    if (!u) return 0
    var today = dateKeyKst()
    var map = dailyMap(server)
    map[u] = (Number(map[u]) || 0) + (Number(n) || 1)
    var lines = []
    for (var k in map) {
      if (!Object.prototype.hasOwnProperty.call(map, k)) continue
      lines.push(k + '|' + today + '|' + map[k])
    }
    try { server.persistentData.putString(DAILY_KEY, lines.join('\n')) } catch (e1) {}
    return map[u]
  }

  // ── 내 전투력 (공격력 × 280 + 방어력 × 90 + 레벨 × 60 + 스탯 보너스) ──
  //   2026-12-24: 민첩·체력·행운 실효 스탯도 더한다 — 능력치 창(Menu_Client combatPowerOf)과 같은 함수(RpgBossSpore.statPower/powerOf)
  function myLevelOf(p) {
    var lv = 1
    try {
      var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (R && R.srv && typeof R.srv.state === 'function') {
        var st = R.srv.state(p)
        if (st && isFinite(Number(st.level))) lv = Number(st.level)
      }
    } catch (e0) {}
    return lv
  }
  function myPowerOf(p) {
    var atk = 0, def = 0, lv = 1, extra = 0
    try {
      var GS = (typeof global !== 'undefined' && global) ? global.RpgGearStats : null
      if (GS && GS.srv && typeof GS.srv.snapshot === 'function') {
        var s = GS.srv.snapshot(p)
        if (s) { atk = Number(s.atk) || 0; def = Number(s.def) || 0 }
      }
    } catch (e1) {}
    try {
      var RL = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (RL && RL.srv && typeof RL.srv.state === 'function') {
        var st = RL.srv.state(p)
        if (st) {
          if (isFinite(Number(st.level))) lv = Number(st.level)
          // 스탯 효과는 RRPG 차원에서만 붙는다 (생활 월드는 0) — 2026-12-24 2차 직업별 스탯(능력치 창과 같은 함수)
          if (st.inRrpg && typeof S.statPower === 'function') {
            extra = Number(S.statPower(st.job || '', { str: st.str, vit: st.vit, agi: st.agi, luk: st.luk }, st.level)) || 0
          }
        }
      }
    } catch (e2) {}
    return S.powerOf(atk, def, lv, extra)
  }
  function goldOf(server, p) {
    try {
      var W = (typeof global !== 'undefined' && global) ? global.RaksWallet : null
      if (W && typeof W.getBalance === 'function') return Number(W.getBalance(server, uuidStr(p))) || 0
    } catch (e0) {}
    return 0
  }
  function deductGold(server, p, amount) {
    try {
      var W = (typeof global !== 'undefined' && global) ? global.RaksWallet : null
      if (W && typeof W.deduct === 'function') {
        var r = W.deduct(server, uuidStr(p), Number(amount) || 0)
        return !!(r && r.ok)
      }
    } catch (e0) {}
    return false
  }

  // ── 「보스 던전」 UI 상태 ──────────────────────────────────────────
  function rewardsTextOf(diffDef) {
    var parts = []
    var list = diffDef.rewards || []
    for (var i = 0; i < list.length; i++) {
      var r = list[i]
      parts.push(r.id + '~' + r.name + '~' + r.min + '~' + r.max + '~' + r.chance)
    }
    return parts.join(';')
  }
  function diffListText() {
    var parts = []
    for (var i = 0; i < D.diffOrder.length; i++) {
      var d = D.diffs[D.diffOrder[i]]
      parts.push(d.id + '~' + d.name + '~' + d.fee)
    }
    return parts.join('|')
  }
  function enterReasonOf(server, p, diffDef, fromPad) {
    var lv = myLevelOf(p)
    var needLv = Number(diffDef && diffDef.levelReq) || D.levelReq
    if (lv < needLv) return 'level'
    if (dailyUsed(server, p) >= D.dailyLimit) return 'daily'
    if (ROOM_LOCK && !lockMine(p)) return 'locked'
    if (!ROOM_LOCK && TICK < COOLDOWN_UNTIL) return 'cooldown'
    if (!fromPad && !(ROOM_LOCK && lockMine(p)) && entityDimId(p) !== PAD_DIM && entityDimId(p) !== DIM) return 'dim'
    if (goldOf(server, p) < diffDef.fee) return 'fee'
    return 'ok'
  }
  // 🏰 2027-01-02 (추가 4번) — 「보스 던전」 UI 보스 선택 탭: spore(기본) · knight(강철 기사) · dragon(삼두 흑요석 드래곤)
  //   강철 기사·드래곤 상태는 각 서버 스크립트가 채우는 global.RpgBossSpore.knight / .dragon 브리지의
  //   buildUiState · enterFromUi 를 그대로 호출한다(실제 난이도·쿨타임·입장 경로만 사용 · 새 보스/명령어 없음).
  function normBoss(key) {
    var k = String(key || 'spore')
    if (k === 'knight' || k === 'dragon' || k === 'spore') return k
    return 'spore'
  }
  function buildUiState(server, p, diffId, bossKey) {
    var bk = normBoss(bossKey)
    if (bk === 'knight' && S && S.knight && typeof S.knight.buildUiState === 'function') {
      try {
        var outK = S.knight.buildUiState(server, p, diffId)
        if (outK) {
          outK.boss = 'knight'
          outK.partySize = partyNear(server, p, 16).length
          outK.gold = goldOf(server, p)
          return outK
        }
      } catch (eUk) { warnOnce('ui_knight', eUk) }
    }
    if (bk === 'dragon' && S && S.dragon && typeof S.dragon.buildUiState === 'function') {
      try {
        var outD = S.dragon.buildUiState(server, p, diffId)
        if (outD) {
          outD.boss = 'dragon'
          outD.partySize = partyNear(server, p, 16).length
          outD.gold = goldOf(server, p)
          return outD
        }
      } catch (eUd) { warnOnce('ui_dragon', eUd) }
    }
    var did = String(diffId || '')
    if (!D.diffs[did]) did = CUR_SLOT || DEFAULT_DIFF
    // ★ 난이도별 진행 여부·락·남은 시간을 그 슬롯 기준으로 보여준다 (보통/어려움 independently)
    return withSlot(did, function () {
      var out = buildUiStateIn(server, p, did)
      out.boss = 'spore'
      out.footer = '일일 ' + D.dailyLimit + '회 · 입장료는 파티원 각자 지불 · 처치·전멸·시간 종료 시 입장했던 자리로 복귀'
      return out
    })
  }
  // ⏳ 2027-01-01 (추가 22번) — 보스 재도전 쿨타임 남은 시간(ms). 서버 틱(TICK) 기준 남은 틱 × 50ms.
  //   슬롯(withSlot) 이 바인딩된 상태에서 호출하면 그 난이도 슬롯의 쿨타임을 돌려준다.
  function cooldownRemainMsNow() {
    return (TICK < COOLDOWN_UNTIL) ? Math.max(0, (COOLDOWN_UNTIL - TICK) * 50) : 0
  }
  function buildUiStateIn(server, p, did) {
    var def = D.diffs[did]
    var reason = enterReasonOf(server, p, def, true)
    var remain = lockRemainSec()
    var group = partyNear(server, p, 16)
    var cdMs = cooldownRemainMsNow()
    var cdSec = cdMs > 0 ? Math.max(1, Math.ceil(cdMs / 1000)) : 0
    return {
      bossKey: D.bossKey, bossName: D.bossName, bossSub: D.bossSub,
      levelReq: Number(def.levelReq) || D.levelReq, levelReqBase: D.levelReq,
      diff: did, diffName: def.name, fee: def.fee,
      minPower: def.minPower, recPower: def.recPower,
      myPower: myPowerOf(p), myLevel: myLevelOf(p), gold: goldOf(server, p),
      dailyLimit: D.dailyLimit, dailyUsed: dailyUsed(server, p), dailyLeft: Math.max(0, D.dailyLimit - dailyUsed(server, p)),
      partySize: group.length,
      locked: ROOM_LOCK ? 1 : 0, lockMine: lockMine(p) ? 1 : 0,
      lockOwner: ROOM_LOCK ? String(ROOM_LOCK.ownerName) : '',
      lockRemain: remain, lockRemainTxt: S.fmtTime(remain),
      cooldown: cdSec, cooldownMs: cdMs, cooldownTotalMs: Math.max(0, Number(B.cooldownTicks) || 0) * 50,
      canEnter: reason === 'ok' ? 1 : 0, reason: reason,
      diffList: diffListText(), rewards: rewardsTextOf(def),
      limitSec: Math.round(B.timeLimitTicks / 20)
    }
  }
  function sendUiState(server, p, diffId, bossKey) {
    if (!server || !p) return false
    var payload = buildUiState(server, p, diffId, bossKey)
    try { p.sendData(CH_UI, payload); return true } catch (e0) { return false }
  }
  function watchUi(p, diffId, bossKey) {
    var u = uuidStr(p)
    if (!u) return
    var prev = UI_WATCH[u] || null
    var prevDiff = prev ? prev.diff : DEFAULT_DIFF
    var prevBoss = prev ? prev.boss : 'spore'
    UI_WATCH[u] = {
      untilTick: TICK + 220,
      diff: normDiff(diffId || prevDiff || DEFAULT_DIFF),
      boss: normBoss(bossKey || prevBoss || 'spore')
    }
  }
  function unwatchUi(p) {
    try { delete UI_WATCH[uuidStr(p)] } catch (e0) {}
  }
  function broadcastUi(server) {
    if (!server) return
    var players = playersOf(server)
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      var u = uuidStr(p)
      if (!u || !UI_WATCH[u]) continue
      sendUiState(server, p, UI_WATCH[u].diff, UI_WATCH[u].boss)
    }
  }
  // 「보스 던전」 UI 를 보고 있는 플레이어에게 1초마다 상태(진행 중 · 남은 시간 포함)를 보낸다
  function tickUiWatch(server) {
    var players = playersOf(server)
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      var u = uuidStr(p)
      if (!u) continue
      var w = UI_WATCH[u]
      if (!w) continue
      if (TICK > w.untilTick) { delete UI_WATCH[u]; continue }
      sendUiState(server, p, w.diff, w.boss)
    }
  }
  // UI 열기 — 이미 보고 있던 난이도(선택 중인 탭)가 있으면 그것을 유지한다.
  //  (2026-12-24: 예전에는 매번 'normal'로 덮어써서, 포탈 위에 서 있는 동안 어려움 탭 선택이
  //   보통으로 되돌아가는 '깜빡임' 버그가 있었다 — portal lock + 탭 유지로 둘 다 수정)
  function requestOpenUi(server, p, source) {
    if (!server || !p) return false
    if (!PAD_ENABLED && (source === 'pad' || source === 'click')) return false   // 2026-12-29 입구 포탈 비활성화 (OP 명령 cmd 만 허용)
    var u = uuidStr(p)
    var w = u ? UI_WATCH[u] : null
    var defDiff = ''
    var defBoss = w ? normBoss(w.boss) : 'spore'
    if (w && D.diffs[String(w.diff || '')]) defDiff = String(w.diff)
    if (!defDiff) defDiff = (FIGHT && D.diffs[FIGHT.diff]) ? FIGHT.diff : ((ROOM_LOCK && D.diffs[ROOM_LOCK.diff]) ? ROOM_LOCK.diff : DEFAULT_DIFF)
    if (source === 'pad' || source === 'cmd' || source === 'click') lockPortal(u)
    watchUi(p, defDiff, defBoss)
    sendUiState(server, p, defDiff, defBoss)
    return true
  }
  // ── 독자 3D 장판/충격파 → 클라(모드 RaksFx) ───────────────────────
  function teleCast(server, payload, extra) {
    return fxArena(server, payload, extra === undefined ? 45 : extra)
  }

  // ── 이벤트 등록 ────────────────────────────────────────────────
  try {
    ServerEvents.loaded(function (event) {
      try {
        var server = event.server
        var level = server ? server.getLevel(DIM) : null
        if (level) discardTagged(level, B.tagBoss)
        OVERFLOW_RATIO = {}
        RETURN_QUEUE = []
        ENTRY_POS = {}
        PAD_DWELL = {}
        PORTAL_LOCK = {}
        UI_WATCH = {}
        // 두 난이도 슬롯 전부 초기화(서버 재시작 → 락 자동 해제) + 구버전 아레나면 자동 재생성
        for (var li = 0; li < DIFF_KEYS.length; li++) {
          var lk = DIFF_KEYS[li]
          withSlot(lk, function () {
            FIGHT = null
            PENDING_FINISH = null
            COOLDOWN_UNTIL = 0
            PENDING_SPAWN_AT = -1
            ROOM_LOCK = null        // 서버 재시작 → 락 자동 해제
            LAST_CLOCK_SEC = -1
            EXIT_VIS_LOCKED = null
            removeBossbar(server)
            if (level) cleanupAdds(level)
            safe('loaded_arena_' + lk, function () { ensureArena(server) })
            safe('loaded_exitportal_' + lk, function () { syncExitPortalVisual(server) })
          })
        }
        bindSlot('normal')
      } catch (eL) { warnOnce('loaded', eL) }
    })
  } catch (eRegLoaded) { console.error(TAG + ' ServerEvents.loaded 등록 실패: ' + eRegLoaded) }

  try {
    ServerEvents.tick(function (event) {
      TICK++
      var server = null
      try { server = event.server } catch (e0) { server = null }
      if (!server) return
      try {
        processReturns(server)
        tickPad(server)   // 늪지 입구 포탈 — 슬롯과 무관하게 틱당 1번
        // ★ 두 난이도 슬롯을 차례로 바인딩하며 틱한다 (보통·어려움 동시 전투 가능)
        for (var ti = 0; ti < DIFF_KEYS.length; ti++) {
          bindSlot(DIFF_KEYS[ti])
          resolvePendingFinish(server)
          if (COOLDOWN_UNTIL > 0 && TICK > COOLDOWN_UNTIL + B.cooldownTicks) COOLDOWN_UNTIL = 0
          if (PENDING_SPAWN_AT >= 0 && TICK >= PENDING_SPAWN_AT) {
            PENDING_SPAWN_AT = -1
            spawnAndStart(server)
          }
          if (FIGHT) tickFight(server)
          else tickIdle(server)
          // 락 안전 해제 — 전투도 대기 중인 보스 소환도 없는데 락만 남아 있으면 해제
          if (ROOM_LOCK && !FIGHT && PENDING_SPAWN_AT < 0 && TICK > (ROOM_LOCK.graceUntil || 0)) {
            releaseLock('empty')
          }
          if (TICK % 200 === 0 && !FIGHT) {
            var lv2 = server.getLevel(DIM)
            if (lv2) discardTaggedNear(lv2, B.tagBoss, AX, AZ, A.r + 12)
          }
          saveSlot()
        }
        bindSlot('normal')
        saveSlot()
        if (TICK % 20 === 0) tickUiWatch(server)
      } catch (eT) { warnOnce('tick', eT) }
    })
  } catch (eRegTick) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eRegTick) }

  // ── 아레나 자연 스폰 차단 (보스 스크립트 자체 방어) ──────────────
  //   아레나 반경 r+6 안에서는 보스(rrpg_boss)·소환수(rrpg_boss_add/rrpg_boss_minion)만 허용.
  try {
    EntityEvents.checkSpawn(function (event) {
      var block = false
      try {
        if (!event) return
        var ent = null
        try { ent = event.entity } catch (e0) {}
        if (ent == null) { try { ent = event.getEntity() } catch (e1) {} }
        if (!ent) return
        if (entityDimId(ent) !== DIM) return
        if (isPlayerLike(ent)) return
        if (!isMobEntity(ent)) return
        if (isBossProtected(ent)) return
        var ex = Number(ent.x), ey = Number(ent.y), ez = Number(ent.z)
        if (!inAnyArenaClear(ex, ez, 6)) return
        if (!inArenaClearY(ey)) return
        var st = ''
        try { st = String(event.type || event.getType() || '').toUpperCase() } catch (eT) {}
        if (st === 'COMMAND' || st === 'SPAWN_EGG') return
        block = true
      } catch (eG) { warnOnce('arena_checkSpawn', eG) }
      if (block) event.cancel()
    })
  } catch (eRegArenaCS) { console.error(TAG + ' 아레나 checkSpawn 등록 실패: ' + eRegArenaCS) }

  try {
    EntityEvents.spawned(function (event) {
      var block = false
      try {
        var ent = null
        try { ent = event.entity } catch (e0) {}
        if (ent == null) { try { ent = event.getEntity() } catch (e1) {} }
        if (!ent) return
        // 초고속 가드: Mob 이 아니면(플레이어·낙하 블록·아이템·경험치 구슬) 즉시 종료
        if (!isMobEntity(ent)) return
        var lv = null
        try { lv = event.level } catch (e2) {}
        if (!lv) { try { lv = ent.level } catch (e3) {} }
        if (levelDimId(lv) !== DIM) return
        if (isPlayerLike(ent)) return
        if (isBossProtected(ent)) return
        var ex = Number(ent.x), ey = Number(ent.y), ez = Number(ent.z)
        if (!inAnyArenaClear(ex, ez, 6)) return
        if (!inArenaClearY(ey)) return
        block = true
      } catch (eS) { warnOnce('arena_spawned', eS) }
      if (block) event.cancel()
    })
  } catch (eRegArenaSp) { console.error(TAG + ' 아레나 spawned 등록 실패: ' + eRegArenaSp) }

  try {
    EntityEvents.death(function (event) {
      try {
        var ent = null
        try { ent = event.entity } catch (e0) {}
        if (!ent) { try { ent = event.getEntity() } catch (e1) {} }
        if (!ent) return
        if (isPlayerLike(ent)) {
          if (entityDimId(ent) === DIM) {
            var dsk = slotAt(ent.x, ent.z)
            if (dsk) withSlot(dsk, function () {
              if (FIGHT && S.inArena(ent.x, ent.z, 4, dsk)) {
                FIGHT.deaths++
                FIGHT.lastDeathTick = TICK
                var srvP = FIGHT.server
                var alive2 = arenaPlayers(srvP, 2)
                if (alive2.length === 0) {
                  // 마지막 생존자까지 쓰러지면 곧 전멸 처리 (refreshParticipants 의 emptyTicks)
                }
              }
            })
          }
          return
        }
        if (entityDimId(ent) !== DIM) return
        if (!hasTag(ent, B.tagBoss)) return
        var bsk = slotAt(ent.x, ent.z) || CUR_SLOT
        withSlot(bsk, function () {
          if (!FIGHT) return
          if (entityKey(ent) === FIGHT.key || ent === FIGHT.boss) {
            // 정상 흐름은 가상 HP 0 → 다음 틱 확정 처치지만, /kill 등 외부 사망도 승리로 마무리
            setBossHp(ent, 0)
            PENDING_FINISH = null
            finishVictory(FIGHT.server)
          }
        })
      } catch (eD) { warnOnce('death', eD) }
    })
  } catch (eRegDeath) { console.error(TAG + ' EntityEvents.death 등록 실패: ' + eRegDeath) }

  // ── 보스 피격 — 가상 체력 풀(bossHp/bossMaxHp) 처리 ─────────────
  //   beforeHurt: 무적 포효 취소 · 실제 HP(1024)가 먼저 0 이 되지 않게 매 타격 전 최대치로 채움
  //   afterHurt : 최종 피해량만큼 bossHp 차감 → 실제 HP 를 비율로 동기화 · 0 이하면 다음 틱 확정 처치
  try {
    EntityEvents.beforeHurt(function (event) {
      var target = null
      try { target = event.entity } catch (e0) {}
      if (!target) { try { target = event.getEntity() } catch (e1) {} }
      if (!target || isPlayerLike(target)) return
      if (!hasTag(target, B.tagBoss)) return
      if (FINISH_KILLING) return
      var hsk = slotAt(target.x, target.z) || CUR_SLOT
      withSlot(hsk, function () {
      if (!FIGHT || !(target === FIGHT.boss || entityKey(target) === FIGHT.key)) return
      if (TICK < FIGHT.invulnUntil) {
        event.cancel()
        return
      }
      var vmax = getBossMaxHp(target)
      if (!(vmax > 0)) { initBossVirtualHp(target); vmax = getBossMaxHp(target) }
      var vhp = getBossHp(target)
      if (vhp <= 0) {
        // 이미 가상 체력 0 — 확정 처치 대기 중 다른 피해로 먼저 죽지 않게 막는다
        event.cancel()
        return
      }
      var realMax = 0
      try { realMax = Number(target.getMaxHealth()) } catch (eM) { realMax = 0 }
      if (realMax > 0) {
        // 이번 타격 전에 실제 HP 를 최대(1024)로 채워 0 이하로 떨어지지 않게 한다
        try { target.setHealth(realMax) } catch (eH) {}
        var raw = 0
        try { raw = Number(event.getDamage()) } catch (eD) { raw = 0 }
        if (isFinite(raw) && raw >= realMax) {
          // 한 방이 실제 HP 상한 이상이면 실제 피해는 상한-0.5 로 자르고, 초과분은 비율로 기억
          var ok = entityKey(target)
          OVERFLOW_RATIO[ok] = raw / (realMax - 0.5)
          try { if (typeof event.setDamage === 'function') event.setDamage(realMax - 0.5) } catch (eS) {}
        }
      }
      })
    })
  } catch (eRegHurt) { console.error(TAG + ' EntityEvents.beforeHurt 등록 실패: ' + eRegHurt) }

  // 보스의 평타가 플레이어에게 적중한 순간 — 묵직한 타격음 · 화면 흔들림 · 충격파 링 (타격감 FX)
  function bossHitFeedbackOnPlayer(event, p) {
    try {
      if (!p || entityDimId(p) !== DIM) return
      var src = null
      try { src = event.getSource() } catch (e0) { src = null }
      if (!src) { try { src = event.source } catch (e0b) { src = null } }
      if (!src) return
      var att = null
      try { att = src.getEntity() } catch (e1) { att = null }
      if (!att) { try { att = src.getDirectEntity() } catch (e1b) { att = null } }
      if (!att || !hasTag(att, B.tagBoss)) return
      var sk = slotAt(p.x, p.z)
      if (!sk) return
      withSlot(sk, function () {
        var srv = FIGHT ? FIGHT.server : null
        if (!srv) return
        fxArena(srv, { act: 'shake', power: 0.65, ms: 230 }, 4)
        playCustomAt(srv, 'raks_mobs:combat.hit_crit', 1.2, 0.7, Number(p.x), Number(p.y) + 1.0, Number(p.z))
        teleCast(srv, { act: 'impact', x: Number(p.x), y: Number(p.y) + 0.9, z: Number(p.z), r: 2.4, durMs: 320, delayMs: 0, color: 0xFF6B6B }, 4)
      })
    } catch (eHf) {}
  }

  try {
    EntityEvents.afterHurt(function (event) {
      try {
        var target = null
        try { target = event.entity } catch (e0) {}
        if (!target) { try { target = event.getEntity() } catch (e1) {} }
        if (!target) return
        if (isPlayerLike(target)) { bossHitFeedbackOnPlayer(event, target); return }
        if (!hasTag(target, B.tagBoss)) return
        if (entityDimId(target) !== DIM) return
        if (FINISH_KILLING) return
        var ask = slotAt(target.x, target.z) || CUR_SLOT
        withSlot(ask, function () {
        if (!FIGHT || !(target === FIGHT.boss || entityKey(target) === FIGHT.key)) return
        var vmax = getBossMaxHp(target)
        if (!(vmax > 0)) { initBossVirtualHp(target); vmax = getBossMaxHp(target) }
        var vhp = getBossHp(target)
        if (!(vhp > 0)) return
        var dmg = 0
        try { dmg = Number(event.getDamage()) } catch (e2) { dmg = 0 }
        if (!isFinite(dmg) || !(dmg > 0)) { syncBossRealHp(target); return }
        var key = entityKey(target)
        var ov = OVERFLOW_RATIO[key]
        if (ov && ov > 1) dmg = dmg * ov
        delete OVERFLOW_RATIO[key]
        var nextHp = Math.max(0, vhp - dmg)
        setBossHp(target, nextHp)
        var server = FIGHT.server || serverOfEnt(target)
        if (nextHp <= 0) {
          // 확정 처치 예약 — 다음 틱에 승리 보상 + 마지막 피해의 공격자 source 로 kill
          PENDING_FINISH = { boss: target, source: null, key: key, at: TICK }
          try { PENDING_FINISH.source = event.getSource() } catch (eSrc) {}
          if (server) { try { bossbarUpdate(server) } catch (eBar) {} }
        } else {
          syncBossRealHp(target)
          if (server) { try { bossbarUpdate(server) } catch (eBar2) {} }
        }
        })
      } catch (eA) { warnOnce('afterHurt', eA) }
    })
  } catch (eRegAfter) { console.error(TAG + ' EntityEvents.afterHurt 등록 실패: ' + eRegAfter) }

  // 늪지 입구 포탈(반경 4.5) 우클릭 → 「보스 던전」 UI · 퇴장 포탈 우클릭 → 입장했던 자리로 복귀
  try {
    BlockEvents.rightClicked(function (event) {
      try {
        var p = null
        try { p = event.player } catch (e0) {}
        if (!p) return
        var pdim = entityDimId(p)
        if (pdim === PAD_DIM && S.inPad(p.x, p.z, 0.5)) {
          if (!PAD_ENABLED) return   // 2026-12-29 늪지 군주 입구 포탈 비활성화 — 우클릭 무시
          var srv = null
          try { srv = p.server } catch (e1) {}
          requestOpenUi(srv, p, 'click')
        } else if (pdim === DIM) {
          var srv2 = null
          try { srv2 = p.server } catch (e2) { srv2 = null }
          var rsk = slotAt(p.x, p.z)
          if (rsk && S.inExit(p.x, p.z, 0.5, rsk)) tryExitPortal(srv2, p, 0.5)
        }
      } catch (eB) { warnOnce('rightclick', eB) }
    })
  } catch (eRegRc) { console.error(TAG + ' BlockEvents.rightClicked 등록 실패: ' + eRegRc) }

  // 「보스 던전」 UI 동작 — 클라 → 서버  { act: 'enter'|'refresh'|'close', diff }
  try {
    NetworkEvents.dataReceived(CH_ACT, function (event) {
      try {
        var p = null
        try { p = event.player } catch (e0) {}
        if (!p) return
        var srv = null
        try { srv = p.server } catch (e1) {}
        if (!srv) return
        var d = null
        try { d = event.data } catch (e2) { d = null }
        var act = ''
        var diff = ''
        var boss = ''
        try { if (d && typeof d.getString === 'function') { act = String(d.getString('act') || ''); diff = String(d.getString('diff') || ''); boss = String(d.getString('boss') || '') } } catch (e3) {}
        if (!act && d) { try { act = String(d.act || '') } catch (e4) {}; try { diff = String(d.diff || '') } catch (e5) {}; try { boss = String(d.boss || '') } catch (e6) {} }
        var watched = UI_WATCH[uuidStr(p)] || null
        var curBoss = normBoss(boss || (watched ? watched.boss : '') || 'spore')
        if (act === 'close') {
          unwatchUi(p)
          // ★ 닫기/ESC — 포탈 밖으로 나가기 전까지 다시 열지 않는다(무한 재오픈 방지)
          lockPortal(uuidStr(p))
          return
        }
        if (act === 'refresh') {
          if (!D.diffs[diff]) diff = DEFAULT_DIFF
          // ★ 새로고침은 보는 중인 탭(난이도 · 보스)을 그대로 유지한다 — 다른 탭으로 되돌리지 않는다
          watchUi(p, diff, curBoss)
          sendUiState(srv, p, diff, curBoss)
          return
        }
        if (act === 'enter') {
          if (!D.diffs[diff]) diff = DEFAULT_DIFF
          if (curBoss === 'knight') {
            var knGo = (S && S.knight && typeof S.knight.enterFromUi === 'function') ? !!S.knight.enterFromUi(srv, p, diff) : false
            if (knGo) {
              unwatchUi(p)
              try { p.sendData(CH_UI, { act: 'close' }) } catch (eClK) {}
              try { broadcastUi(srv) } catch (eBcK) {}
            }
            return
          }
          if (curBoss === 'dragon') {
            var dgGo = (S && S.dragon && typeof S.dragon.enterFromUi === 'function') ? !!S.dragon.enterFromUi(srv, p, diff) : false
            if (dgGo) {
              unwatchUi(p)
              try { p.sendData(CH_UI, { act: 'close' }) } catch (eClD) {}
              try { broadcastUi(srv) } catch (eBcD) {}
            }
            return
          }
          enterArena(srv, p, 'ui', diff)
          return
        }
      } catch (eAct) { warnOnce('ui_act', eAct) }
    })
  } catch (eRegUiAct) { console.error(TAG + ' rpg:boss_dungeon_act 수신기 등록 실패: ' + eRegUiAct) }

  // 철 주괴 회복 차단 — 보스와의 상호작용(철 주괴 · 이름표 · 끈)을 모두 막는다
  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      var EI_CLS = 'net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$EntityInteract'
      NativeEvents.onEvent(EI_CLS, function (event) {
        try {
          var t = null
          try { t = event.getTarget() } catch (e0) {}
          if (!t || !hasTag(t, B.tagBoss)) return
          var p = null
          try { p = event.getEntity() } catch (e1) {}
          var held = ''
          try { held = String(event.getItemStack().id) } catch (e2) {}
          if (held === 'minecraft:iron_ingot') tell(p, '§e[균사체 포자 군주] 철 주괴로는 회복되지 않습니다.')
          event.setCanceled(true)
        } catch (eI) { warnOnce('interact', eI) }
      })
    }
  } catch (eRegEI) { console.error(TAG + ' EntityInteract 등록 실패: ' + eRegEI) }

  // OP 명령어: /RRPG보스 (별칭 /rrpg보스) 소환 · 입장 [보통|어려움|균사체기사 [쉬움|보통|어려움]|기사 [쉬움|보통|어려움]|드래곤 [쉬움|보통|어려움]|식물 [쉬움|보통|어려움]|말레딕투스|이그니스|스킬라|엔더가디언|하빈저|네더라이트몬스트로시티(=몬스트로시티)|고대유물|레비아탄 [각각 쉬움|보통|어려움]] · 나가기 · 정리 · 상태
  //   ★ 2026-12-30 — /rrpg보스 입장 <카타클리즘 보스 8종> (RpgBossCataclysm_Server_v1.js 가 global.RpgBossSpore.cataclysm 으로 연결)
  //   ★ 2026-12-30 — /rrpg보스 입장 균사체기사 (= 균사체 포자 군주 · 기존 아레나 — 구 '기사' 에서 리네임)
  //     · /rrpg보스 입장 기사 (= 강철 기사 mowziesmobs:ferrous_wroughtnaut · 전용 「강철 성채」 아레나 ·
  //       RpgBossKnight_Server_v1.js 가 global.RpgBossSpore.knight 로 연결)
  //   ★ 2026-12-24 — /rrpg보스 입장 드래곤 (= 삼두 흑요석 드래곤 전용 흑요석 아레나 · RpgDragonBoss_Server_v1.js 가 global.RpgBossSpore.dragon 으로 연결)
  //     대소문자 무관하게 /RRPG보스 와 /rrpg보스 둘 다 같은 명령 트리를 등록한다.
  try {
    ServerEvents.commandRegistry(function (event) {
      var C = event.commands
      function op(source) { return source.hasPermission(2) }
      function cmdSource(ctx) {
        var p = null
        try { p = ctx.source.player } catch (e0) {}
        if (!p) { try { p = ctx.source.getPlayer() } catch (e1) {} }
        return p
      }
      function cmdServer(ctx) {
        try { if (ctx.source.server) return ctx.source.server } catch (e0) {}
        try { if (typeof ctx.source.getServer === 'function') return ctx.source.getServer() } catch (e1) {}
        return null
      }
      function reply(ctx, text) {
        var t = String(text)
        var p = null
        try { p = ctx.source.player } catch (eP) { p = null }
        if (p) { tell(p, t); return }
        try { ctx.source.sendSuccess(Text.of(t), false); return } catch (e0) {}
        try { ctx.source.sendSystemMessage(Text.of(t)); return } catch (e1) {}
      }
      // 드래곤 아레나 다리 — RpgDragonBoss_Server_v1.js 가 로드되며 채우는 S.dragon
      function dragonBridge() {
        try { if (S && S.dragon && typeof S.dragon.enterFromCommand === 'function') return S.dragon } catch (eDg) {}
        return null
      }
      // 공허의 꽃(식물) 아레나 다리 — RpgBossVoid_Server_v1.js 가 global.RpgBossVoid.srv.enterFromCommand 로 노출
      function voidBridge() {
        var V = (typeof global !== 'undefined' && global) ? global.RpgBossVoid : null
        try { if (V && V.srv && typeof V.srv.enterFromCommand === 'function') return V.srv } catch (eVd) {}
        return null
      }
      // 강철 기사 아레나 다리 — RpgBossKnight_Server_v1.js 가 로드되며 채우는 S.knight
      function knightBridge() {
        try { if (S && S.knight && typeof S.knight.enterFromCommand === 'function') return S.knight } catch (eKn) {}
        return null
      }
      // 카타클리즘 8종 보스 아레나 다리 — RpgBossCataclysm_Server_v1.js 가 로드되며 채우는 S.cataclysm
      function cataclysmBridge() {
        try { if (S && S.cataclysm && typeof S.cataclysm.enterFromCommand === 'function') return S.cataclysm } catch (eCt) {}
        return null
      }
      // /rrpg보스 입장 <보스이름> [쉬움|보통|어려움] — 카타클리즘 보스 공용 노드 (기본값 = 쉬움)
      function catNode(litName, bossKey) {
        var node = C.literal(litName)
        function handlerFor(dk) {
          return function (ctx) {
            var server = cmdServer(ctx)
            var p = cmdSource(ctx)
            if (!server || !p) return 0
            var cb = cataclysmBridge()
            if (!cb) {
              reply(ctx, '§c[RRPG보스] 카타클리즘 보스 스크립트(RpgBossCataclysm_Server_v1.js)를 찾을 수 없습니다 — 파일·서버 로그를 확인하세요.')
              return 0
            }
            return cb.enterFromCommand(ctx, server, p, bossKey, dk)
          }
        }
        node.executes(handlerFor(DEFAULT_DIFF))
        node.then(C.literal('쉬움').executes(handlerFor('easy')))
        node.then(C.literal('보통').executes(handlerFor('normal')))
        node.then(C.literal('어려움').executes(handlerFor('hard')))
        return node
      }
      function buildRoot(lit) {
        var root = C.literal(lit)
        // /RRPG보스 (인자 없음) → 「보스 던전」 입장 UI 열기
        root.executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          if (entityDimId(p) !== PAD_DIM && entityDimId(p) !== DIM) {
            reply(ctx, '§e[보스 던전] 관리자 명령 — 모험 차원(kubejs:rrpg · kubejs:rrpg_boss)에서만 열 수 있습니다. (늪지 입구 포탈은 2026-12-29 비활성화)')
            return 0
          }
          requestOpenUi(server, p, 'cmd')
          return 1
        })
        root.then(C.literal('나가기').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          // 드래곤 전용 아레나에 있으면 그 아레나의 입장 전 위치로 복귀
          var dg = dragonBridge()
          if (dg && dg.inArena(p)) {
            return dg.leave(server, p) ? 1 : 0
          }
          // 공허의 꽃(식물) 아레나 안이면 그 아레나의 입장 전 위치로 복귀
          var vb = voidBridge()
          if (vb && typeof vb.inArena === 'function' && vb.inArena(p)) {
            return (typeof vb.leaveFromCommand === 'function' && vb.leaveFromCommand(server, p)) ? 1 : 0
          }
          // 강철 기사 아레나 안이면 그 아레나의 입장 전 위치로 복귀
          var kn = knightBridge()
          if (kn && typeof kn.inArena === 'function' && kn.inArena(p)) {
            return (typeof kn.leaveFromCommand === 'function' && kn.leaveFromCommand(server, p)) ? 1 : 0
          }
          // 카타클리즘 8종 보스 아레나 안이면 그 아레나의 입장 전 위치로 복귀
          var ct = cataclysmBridge()
          if (ct && typeof ct.inArena === 'function' && ct.inArena(p)) {
            return (typeof ct.leaveFromCommand === 'function' && ct.leaveFromCommand(server, p)) ? 1 : 0
          }
          if (entityDimId(p) !== DIM || !slotAt(p.x, p.z)) {
            reply(ctx, '§e[RRPG보스] 아레나 안에 있을 때만 나갈 수 있습니다.')
            return 0
          }
          tpToPad(server, p)
          tell(p, '§b[균사체 심장부] §f입장했던 자리로 돌아왔습니다.')
          return 1
        }))
        root.then(C.literal('소환').requires(opReq).executes(function (ctx) {
          var server = cmdServer(ctx)
          if (!server) return 0
          return opSummon(ctx, server, 'normal')
        }).then(C.literal('쉬움').executes(function (ctx) {
          var server = cmdServer(ctx)
          if (!server) return 0
          return opSummon(ctx, server, 'easy')
        })).then(C.literal('어려움').executes(function (ctx) {
          var server = cmdServer(ctx)
          if (!server) return 0
          return opSummon(ctx, server, 'hard')
        })))
        var enterNode = C.literal('입장')
        enterNode.requires(opReq)
        enterNode.executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          return opEnter(ctx, server, p, DEFAULT_DIFF)
        })
        enterNode.then(C.literal('쉬움').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          return opEnter(ctx, server, p, 'easy')
        }))
        enterNode.then(C.literal('보통').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          return opEnter(ctx, server, p, 'normal')
        }))
        enterNode.then(C.literal('어려움').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          return opEnter(ctx, server, p, 'hard')
        }))
        // /rrpg보스 입장 균사체기사 [쉬움|보통|어려움] — 균사체 포자 군주(raks_mobs:spore_lord) 아레나 입장 (기본값 쉬움 · 구 '기사' 리네임)
        var sporeKnightNode = C.literal('균사체기사')
        sporeKnightNode.executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          return opEnter(ctx, server, p, DEFAULT_DIFF)
        })
        sporeKnightNode.then(C.literal('쉬움').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          return opEnter(ctx, server, p, 'easy')
        }))
        sporeKnightNode.then(C.literal('보통').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          return opEnter(ctx, server, p, 'normal')
        }))
        sporeKnightNode.then(C.literal('어려움').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          return opEnter(ctx, server, p, 'hard')
        }))
        enterNode.then(sporeKnightNode)
        // /rrpg보스 입장 기사 [쉬움|보통|어려움] — 강철 기사(mowziesmobs:ferrous_wroughtnaut) 전용 「강철 성채」 아레나 입장 (기본값 쉬움)
        var steelKnightNode = C.literal('기사')
        steelKnightNode.executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          var kn = knightBridge()
          if (!kn) {
            reply(ctx, '§c[RRPG보스] 강철 기사 아레나 스크립트(RpgBossKnight_Server_v1.js)를 찾을 수 없습니다 — 파일·서버 로그를 확인하세요.')
            return 0
          }
          return kn.enterFromCommand(ctx, server, p, DEFAULT_DIFF)
        })
        steelKnightNode.then(C.literal('쉬움').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          var kn = knightBridge()
          if (!kn) {
            reply(ctx, '§c[RRPG보스] 강철 기사 아레나 스크립트(RpgBossKnight_Server_v1.js)를 찾을 수 없습니다 — 파일·서버 로그를 확인하세요.')
            return 0
          }
          return kn.enterFromCommand(ctx, server, p, 'easy')
        }))
        steelKnightNode.then(C.literal('보통').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          var kn = knightBridge()
          if (!kn) {
            reply(ctx, '§c[RRPG보스] 강철 기사 아레나 스크립트(RpgBossKnight_Server_v1.js)를 찾을 수 없습니다 — 파일·서버 로그를 확인하세요.')
            return 0
          }
          return kn.enterFromCommand(ctx, server, p, 'normal')
        }))
        steelKnightNode.then(C.literal('어려움').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          var kn = knightBridge()
          if (!kn) {
            reply(ctx, '§c[RRPG보스] 강철 기사 아레나 스크립트(RpgBossKnight_Server_v1.js)를 찾을 수 없습니다 — 파일·서버 로그를 확인하세요.')
            return 0
          }
          return kn.enterFromCommand(ctx, server, p, 'hard')
        }))
        enterNode.then(steelKnightNode)
        // /rrpg보스 입장 드래곤 [쉬움|보통|어려움] — 삼두 흑요석 드래곤 전용 흑요석 아레나 입장 (기본값 쉬움)
        var dragonNode = C.literal('드래곤')
        dragonNode.executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          var dg = dragonBridge()
          if (!dg) {
            reply(ctx, '§c[RRPG보스] 드래곤 아레나 스크립트(RpgDragonBoss_Server_v1.js)를 찾을 수 없습니다 — 파일·서버 로그를 확인하세요.')
            return 0
          }
          return dg.enterFromCommand(ctx, server, p, DEFAULT_DIFF)
        })
        dragonNode.then(C.literal('쉬움').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          var dg = dragonBridge()
          if (!dg) {
            reply(ctx, '§c[RRPG보스] 드래곤 아레나 스크립트(RpgDragonBoss_Server_v1.js)를 찾을 수 없습니다 — 파일·서버 로그를 확인하세요.')
            return 0
          }
          return dg.enterFromCommand(ctx, server, p, 'easy')
        }))
        dragonNode.then(C.literal('보통').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          var dg = dragonBridge()
          if (!dg) {
            reply(ctx, '§c[RRPG보스] 드래곤 아레나 스크립트(RpgDragonBoss_Server_v1.js)를 찾을 수 없습니다 — 파일·서버 로그를 확인하세요.')
            return 0
          }
          return dg.enterFromCommand(ctx, server, p, 'normal')
        }))
        dragonNode.then(C.literal('어려움').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          var dg = dragonBridge()
          if (!dg) {
            reply(ctx, '§c[RRPG보스] 드래곤 아레나 스크립트(RpgDragonBoss_Server_v1.js)를 찾을 수 없습니다 — 파일·서버 로그를 확인하세요.')
            return 0
          }
          return dg.enterFromCommand(ctx, server, p, 'hard')
        }))
        enterNode.then(dragonNode)
        // /rrpg보스 입장 식물 [쉬움|보통|어려움] — 공허의 꽃(RpgBossVoid) 「공허의 꽃 정원」 입장 (기본값 = 공허의 꽃 기본 난이도 쉬움)
        var voidNode = C.literal('식물')
        voidNode.executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          var vb = voidBridge()
          if (!vb) {
            reply(ctx, '§c[RRPG보스] 공허의 꽃 스크립트(RpgBossVoid_Server_v1.js)를 찾을 수 없습니다 — 파일·서버 로그를 확인하세요.')
            return 0
          }
          return vb.enterFromCommand(ctx, server, p, null)
        })
        voidNode.then(C.literal('쉬움').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          var vb = voidBridge()
          if (!vb) {
            reply(ctx, '§c[RRPG보스] 공허의 꽃 스크립트(RpgBossVoid_Server_v1.js)를 찾을 수 없습니다 — 파일·서버 로그를 확인하세요.')
            return 0
          }
          return vb.enterFromCommand(ctx, server, p, 'easy')
        }))
        voidNode.then(C.literal('보통').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          var vb = voidBridge()
          if (!vb) {
            reply(ctx, '§c[RRPG보스] 공허의 꽃 스크립트(RpgBossVoid_Server_v1.js)를 찾을 수 없습니다 — 파일·서버 로그를 확인하세요.')
            return 0
          }
          return vb.enterFromCommand(ctx, server, p, 'normal')
        }))
        voidNode.then(C.literal('어려움').executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          var vb = voidBridge()
          if (!vb) {
            reply(ctx, '§c[RRPG보스] 공허의 꽃 스크립트(RpgBossVoid_Server_v1.js)를 찾을 수 없습니다 — 파일·서버 로그를 확인하세요.')
            return 0
          }
          return vb.enterFromCommand(ctx, server, p, 'hard')
        }))
        enterNode.then(voidNode)
        // /rrpg보스 입장 <카타클리즘 보스> [쉬움|보통|어려움] — L_Enders Cataclysm 3.33 8종 전용 대형 아레나 (RpgBossCataclysm_Server_v1.js · S.cataclysm)
        enterNode.then(catNode('말레딕투스', 'maledictus'))
        enterNode.then(catNode('이그니스', 'ignis'))
        enterNode.then(catNode('스킬라', 'scylla'))
        enterNode.then(catNode('엔더가디언', 'ender_guardian'))
        enterNode.then(catNode('하빈저', 'harbinger'))
        enterNode.then(catNode('네더라이트몬스트로시티', 'netherite_monstrosity'))
        enterNode.then(catNode('몬스트로시티', 'netherite_monstrosity'))
        enterNode.then(catNode('고대유물', 'ancient_remnant'))
        enterNode.then(catNode('레비아탄', 'leviathan'))
        root.then(enterNode)
        root.then(C.literal('정리').requires(opReq).executes(function (ctx) {
          var server = cmdServer(ctx)
          if (!server) return 0
          var n = cleanupAll(server)
          reply(ctx, '§a[RRPG보스] 정리 완료 — 보스·소환수 ' + n + '개체 제거, 보스바 제거, 보스방 락 해제, 재사용 대기 초기화.')
          return 1
        }))
        root.then(C.literal('상태').requires(opReq).executes(function (ctx) {
          var server = cmdServer(ctx)
          var txt = statusText(server)
          reply(ctx, txt)
          var p = cmdSource(ctx)
          if (p) tell(p, txt)
          return 1
        }))
        return root
      }
      var opReq = function (source) { return op(source) }
      function opSummon(ctx, server, dk) {
        bindSlot(dk)
        if (FIGHT) { reply(ctx, '§e[RRPG보스] 이미 ' + D.diffs[dk].name + ' 전투 중입니다.'); return 0 }
        if (PENDING_SPAWN_AT >= 0) { reply(ctx, '§e[RRPG보스] 보스가 곧 깨어납니다.'); return 1 }
        ensureArena(server)
        var b = spawnBoss(server)
        if (!b) { reply(ctx, '§c[RRPG보스] 보스 소환에 실패했습니다. 아레나 좌표·로그를 확인하세요.'); return 0 }
        startFight(server, b, dk)
        reply(ctx, '§a[RRPG보스] 균사체 포자 군주(' + D.diffs[dk].name + ')를 소환했습니다. (' + AX + ',' + (AY + 1) + ',' + AZ + ')')
        return 1
      }
      function opEnter(ctx, server, p, dk) {
        withSlot(dk, function () { COOLDOWN_UNTIL = 0 })
        enterArena(server, p, 'op', dk)
        withSlot(dk, function () {
          if (!FIGHT && PENDING_SPAWN_AT < 0) {
            ensureArena(server)
            var b = spawnBoss(server)
            if (b) startFight(server, b, dk)
          }
        })
        reply(ctx, '§a[RRPG보스] 「균사체 심장부」(' + D.diffs[dk].name + ')로 이동했습니다.')
        return 1
      }
      // 대소문자 무관 — /RRPG보스 와 /rrpg보스 둘 다 같은 트리
      event.register(buildRoot('RRPG보스'))
      event.register(buildRoot('rrpg보스'))
    })
  } catch (eRegCmd) { console.error(TAG + ' 명령어 등록 실패: ' + eRegCmd) }

  // ── QA · 다른 스크립트용 다리 (기존 global 객체의 속성만 채운다) ──
  var API = {
    state: function (diff) {
      if (diff !== undefined) return slotOf(diff).fight
      if (FIGHT) return FIGHT
      for (var i = 0; i < DIFF_KEYS.length; i++) { var f = slotOf(DIFF_KEYS[i]).fight; if (f) return f }
      return null
    },
    cooldownUntil: function () { return COOLDOWN_UNTIL },
    pendingSpawnAt: function () { return PENDING_SPAWN_AT },
    returns: function () { return RETURN_QUEUE },
    tickNow: function () { return TICK },
    arenaStat: function () { return ARENA_STAT },
    lastEnd: function () { return LAST_END },
    arenaCenter: function () { return { x: AX, y: AY, z: AZ } },
    ensureArena: ensureArena,
    isArenaBuilt: isArenaBuilt,
    spawnBoss: spawnBoss,
    startFight: startFight,
    spawnAndStart: spawnAndStart,
    enterArena: enterArena,
    tpToPad: tpToPad,
    tpToArena: tpToArena,
    entryPos: function () { return ENTRY_POS },
    captureEntryPos: captureEntryPos,
    purgeArenaJunk: purgeArenaJunk,
    surfaceSafeY: surfaceSafeY,
    choosePattern: choosePattern,
    startCast: startCast,
    progressCast: progressCast,
    enterPhase2: enterPhase2,
    endFight: endFight,
    finishVictory: finishVictory,
    exitPortalLocked: exitPortalLocked,
    tryExitPortal: tryExitPortal,
    syncExitPortalVisual: syncExitPortalVisual,
    cleanupAll: cleanupAll,
    rollRewards: rollRewards,
    ensureBossStats: ensureBossStats,
    applyBossData: applyBossData,
    tickFight: tickFight,
    tickIdle: tickIdle,
    processReturns: processReturns,
    refreshParticipants: refreshParticipants,
    statusText: statusText,
    bossbarUpdate: bossbarUpdate,
    getBossHp: getBossHp,
    getBossMaxHp: getBossMaxHp,
    setBossHp: setBossHp,
    syncBossRealHp: syncBossRealHp,
    resolvePendingFinish: resolvePendingFinish,
    BOSSBAR_ID: BOSSBAR_ID,
    // 2026-12-24 v2 — 보스 던전 UI · 락 · 난이도 · 입장료 · 일일 횟수
    roomLock: function (diff) {
      if (diff !== undefined) return slotOf(diff).lock
      if (ROOM_LOCK) return ROOM_LOCK
      for (var ri = 0; ri < DIFF_KEYS.length; ri++) { var rl = slotOf(DIFF_KEYS[ri]).lock; if (rl) return rl }
      return null
    },
    releaseLock: releaseLock,
    lockMine: lockMine,
    lockRemainSec: lockRemainSec,
    partyIdOf: partyIdOf,
    dailyUsed: dailyUsed,
    dailyAdd: dailyAdd,
    dateKeyKst: dateKeyKst,
    myLevelOf: myLevelOf,
    myPowerOf: myPowerOf,
    goldOf: goldOf,
    deductGold: deductGold,
    buildUiState: buildUiState,
    sendUiState: sendUiState,
    requestOpenUi: requestOpenUi,
    watchUi: watchUi,
    unwatchUi: unwatchUi,
    tickUiWatch: tickUiWatch,
    uiWatch: function () { return UI_WATCH },
    enterReasonOf: enterReasonOf,
    diffOf: function (id) { return S.diffOf(id) },
    fmtWon: fmtWon,
    dmgMult: dmgMult,
    atkMultOf: atkMultOf,
    partyHpMult: function (n) { return S.partyHpMult(n) },
    partyAtkMult: function (n) { return S.partyAtkMult(n) },
    swingClock: function () { return LAST_CLOCK_SEC },
    teleCast: teleCast,
    // 2026-12-24 — 난이도별 독립 슬롯(normal · hard) · 포탈 잠금 · 어려움 패턴 훅
    slots: function () { return SLOTS },
    curSlot: function () { return CUR_SLOT },
    slotAt: slotAt,
    bindSlot: bindSlot,
    withSlot: withSlot,
    slotOf: slotOf,
    stateOf: function (d) { return slotOf(d).fight },
    lockOf: function (d) { return slotOf(d).lock },
    cooldownUntilOf: function (d) { return slotOf(d).cooldownUntil },
    cooldownRemainMsOf: function (d) {
      var s = slotOf(d)
      return (TICK < s.cooldownUntil) ? Math.max(0, (s.cooldownUntil - TICK) * 50) : 0
    },
    pendingSpawnAtOf: function (d) { return slotOf(d).pendingSpawnAt },
    portalLock: function () { return PORTAL_LOCK },
    lockPortal: lockPortal,
    runTick: function (server) { /* QA: 메인 틱은 ServerEvents.tick 핸들러 그대로 사용 */ },
    patOf: patOf,
    easyPat: easyPat,
    defaultDiff: function () { return DEFAULT_DIFF },
    diffKeys: function () { return DIFF_KEYS.slice() },
    arenaKeyOf: function (d) { return S.arenaKeyOf ? S.arenaKeyOf(d) : B.arenaKey }
  }
  try { S.srv = API } catch (eApi) { warnOnce('api', eApi) }

  console.info(TAG + ' 로드 완료 — 균사체 포자 군주 raks_mobs:spore_lord(Lv.20) · ' + DIM + ' 아레나(' + AX + ',' + AY + ',' + AZ + ' · r' + A.r + ' + 벽/배리어) · 입구 포탈 ' + PAD_DIM + '(' + psText() + ') → 「보스 던전」 UI → 입장료(자체 지갑) → 차원 입장 · 난이도 쉬움/보통/어려움(기본 쉬움) · 1파티 독점 락 · 일일 ' + D.dailyLimit + '회 · 패턴 6종(독자 3D 장판) · 입장 좌표 복귀')
})()
