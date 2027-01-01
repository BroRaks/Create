// kubejs/server_scripts/RpgBossKnight_Server_v1.js
// ⚔️ RRPG Lv.20 보스 「강철 기사」 (mowziesmobs:ferrous_wroughtnaut) — 전용 아레나 「강철 성채」 서버 (2026-12-30)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   ① 전용 아레나 「강철 성채」 — kubejs:rrpg_boss (0, 64, 3200) · 전투 r=52 (지름 104) · 외곽 r=59.5
//        · 바닥: 심층암 벽돌(deepslate_bricks) · 조약돌 깊은 슬레이트(cobbled_deepslate) · 철 블록 띠(iron_block) · 중앙 문장
//        · 외곽: 성벽 뒤 회랑 → 용암 해자(lava) + 철 격자(iron_bars) → 외곽 석조 테두리
//        · 외벽 기둥 12기(꼭대기 용암 화로 lava_cauldron) + 안쪽 기둥 12기 · 사슬 랜턴(chain + lantern) · 화로(blast_furnace)
//        · 최초 입장 때 틱 분할(행 단위 fill · 장식 예산 분배)로 안전 생성 · 전역 buildLock 준수 · FallingBlock 0
//        · 기존 아레나(균사체 -800/0/800,0 · 드래곤 0,1600 · 공허의 꽃 0,-800)와 3,200블록 이상 떨어져 절대 겹치지 않는다.
//   ② 보스 — mowziesmobs:ferrous_wroughtnaut (Mowzie's Mobs 1.8.2) · 태그 rrpg_boss · rrpg_boss_knight · Lv.20
//        · 원작 기믹 유지: 거대 도끼 내려찍기(전방 40° · 1.5배) · 3연속 회전 베기 · 발구르기 · 도끼가 박힌 동안(취약) 등 뒤에서만 피해
//        · alwaysActive:1b + active:1b 로 항상 활성 — 원작의 '비활성 시 체력 회복(0.3/tick)'은 활성 유지로 발생하지 않는다(LivingHealEvent 불필요).
//        · 원작 hurt() 무적/등 뒤 판정은 건드리지 않고, 체력·공격력·방어 속성만 우리 Lv.20 난이도(쉬움/보통/어려움)로 덮어쓴다.
//   ③ 난이도 3단계 — 쉬움(기본) 7,000 HP · ATK 12 · 방어 8 / 보통 12,000 HP · ATK 18 · 방어 12 / 어려움 19,000 HP · ATK 26 · 방어 18
//        (2027-01-01 RRPG 방어 개편 · def/(def+50) → 13.8% / 19.4% / 26.5% · 방어는 ARMOR_TOUGHNESS 저장 · 바닐라 ARMOR 0)
//        · 2026-12-31 난이도별 패턴 발동 시간 단축 — 쉬움 ×1.00(현행 유지) · 보통 ×0.85(−15%) · 어려움 ×0.72(−28%) (SPIN·KN-1~4 쿨타임·유예·발동 확률 · 모션 duration/키프레임은 무변경)
//   ④ 인원수 스케일링 — 기존 공용 RpgBossPartyScale_Server_v1.js 가 rrpg_boss 태그 + kubejs:rrpg_boss 차원을 자동 감지(어댑터 없음 = 속성 모드)
//        → 2인 ×1.65 HP / ×1.12 ATK / +2 방어 … 8인 ×5.55 / ×1.84 / +14 (2027-01-01 +1.5→+2/인 · 보스바 max·value 는 이 스크립트가 실제 최대 체력 기준으로 매 10틱 동기화)
//   ⑤ 승리 — 처치 알림 · 난이도별 보상(강화석·마력 결정·성공률 보석·파괴 방지석·골드) · 첫 처치 확정 보상 · rrpg_boss_cleared(전직 해금) 플래그 ·
//        80틱(4초) 뒤 입장했던 자리로 복귀 · 60초 재정비 쿨다운
//   ⑥ 실패 정리 — 제한 시간 10분 · 전원 이탈 · 전멸 시 보스·보스바 정리 · 아레나 내 경험치 구슬(experience_orb) 생성 차단
//   ⑦ 명령 연결 — RpgBossSpore_Server_v1.js 의 /rrpg보스 입장 기사 [쉬움|보통|어려움] · /rrpg보스 나가기 가
//        global.RpgBossSpore.knight 브리지(이 파일 API)로 연결된다. 별도 루트 명령어는 만들지 않는다.
//
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · 블록 안 함수 선언 금지 · global 새 키 없음(global.RpgBossSpore.knight 속성만).
(function () {
  'use strict'

  var TAG = '[강철기사]'
  var MOB_ID = 'mowziesmobs:ferrous_wroughtnaut'
  var BASE_TAG = 'rrpg_boss'
  var BOSS_TAG = 'rrpg_boss_knight'
  var BOSS_NAME = '강철 기사'
  var BOSS_LEVEL = 20
  var DIM = 'kubejs:rrpg_boss'
  var PAD_DIM = 'kubejs:rrpg'
  var BOSSBAR_ID = 'rrpg_knight:boss'
  var DIFF_KEY = 'rrpg_knight_diff'
  var ARENA_KEY = 'rrpg_knight_arena_v1'
  var BUILD_LOCK_OWNER = 'rrpg_boss_knight'
  var FALLBACK_RETURN = { dim: 'kubejs:rrpg', x: -497.5, y: 68, z: 269.5 }
  var KNOWN_DIMS = ['minecraft:overworld', 'minecraft:the_nether', 'minecraft:the_end', 'kubejs:rrpg', 'kubejs:rrpg_boss']

  // ── 전용 아레나 「강철 성채」 ─────────────────────────────────────
  //   kubejs:rrpg_boss 는 빈 초평면(보이드) 차원 · 고정 시각 18000(밤) · 하늘 있음.
  //   기존 슬롯: 균사체 (-800,64,0)·(0,64,0)·(800,64,0) r38 · 드래곤 (0,80,1600) r72 · 공허의 꽃 (0,64,-800) r~38.5.
  //   강철 성채: (0,64,3200) r52 outerR59.5 clearR66 → 드래곤과 z 1600 · 균사체와 3200+ 이격 → 충돌 0.
  var ARENA = {
    x: 0, y: 64, z: 3200,
    r: 52,                 // 전투장 반지름 (지름 104)
    outerR: 59.5,          // 외곽(성벽·해자·외곽 테두리) 반지름
    clearR: 66,            // forceload 반경
    clearH: 26,            // 바닥 위 공간 정리 높이 (AY+1 ~ AY+26)
    wallR: 52.0,           // 낮은 성벽 + 배리어 링 안쪽 반지름
    wallBand: 1.4,         // 성벽 링 두께 (52.0 ~ 53.4)
    wallBaseTop: 2,        // 성벽 높이 AY+1 ~ AY+2 (2칸)
    barrierFrom: 3,        // 투명 배리어 AY+3 ~ AY+26
    barrierTo: 26,
    walkFrom: 53.4, walkTo: 54.6,   // 성벽 바깥 회랑 (AY-1)
    moatFrom: 54.6, moatTo: 57.6,   // 용암 해자 (AY-1) + 철 격자 (AY)
    rimFrom: 57.6, rimTo: 59.5,     // 외곽 석조 테두리 (AY-1 ~ AY)
    entry: { dx: 0, dz: 40 },       // 남쪽 입장 지점 (yaw 180 = 중앙 -z 바라봄)
    center: { dx: 0, dz: 0 },       // 보스 출현 = 아레나 정중앙
    innerPillarCount: 12, innerPillarR: 50.6, innerPillarOffsetDeg: 15,
    outerPillarCount: 12, outerPillarR: 54.3, outerPillarOffsetDeg: 0,
    lanternPostCount: 12, lanternPostR: 50.2, lanternPostOffsetDeg: 0,
    wallStudCount: 24, wallStudR: 52.7,
    forgeAngles: [52.5, 142.5, 232.5, 322.5], forgeR: 51.1,
    spokeCount: 8, spokeOffsetDeg: 22.5, spokeFrom: 6, spokeTo: 50
  }

  // 바닥 동심원 밴드 [안쪽 r, 바깥 r, 블록] — r=0 부터 53.4(성벽 바닥)까지 빈틈없이 이어진다.
  var FLOOR_BANDS = [
    [0.0, 3.0, 'minecraft:chiseled_deepslate'],
    [3.0, 4.2, 'minecraft:iron_block'],
    [4.2, 14.0, 'minecraft:deepslate_bricks'],
    [14.0, 15.0, 'minecraft:cobbled_deepslate'],
    [15.0, 16.2, 'minecraft:iron_block'],
    [16.2, 28.0, 'minecraft:deepslate_bricks'],
    [28.0, 29.0, 'minecraft:cobbled_deepslate'],
    [29.0, 30.2, 'minecraft:polished_deepslate'],
    [30.2, 42.0, 'minecraft:cobbled_deepslate'],
    [42.0, 43.0, 'minecraft:deepslate_bricks'],
    [43.0, 44.2, 'minecraft:iron_block'],
    [44.2, 52.0, 'minecraft:deepslate_bricks'],
    [52.0, 53.4, 'minecraft:cobbled_deepslate']
  ]

  var BUILD_ROWS_PER_TICK = 8      // 틱당 처리할 z 행 수 (예산 안전 — 한 행 ~ 25 fill)
  var DECO_BLOCKS_PER_TICK = 220   // 틱당 장식 setBlock 예산
  var BUILD = null                 // 진행 중인 아레나 빌드 작업 상태
  var PENDING_ENTER = []           // 아레나 생성 완료 후 입장할 플레이어 목록 [{ key, name, diff }]
  var ENTRY_POS = {}               // 플레이어별 입장 전 위치 { key: { dim, x, y, z, yaw, pitch } }
  var RETURN_QUEUE = []            // 승리·시간 초과 뒤 복귀 예약 [{ atTick, keys: [] }]
  var FIGHT = null                 // 진행 중인 전투 상태
  var CUR_DIFF = 'easy'
  var TICK = 0
  var COOLDOWN_UNTIL = 0
  var LAST_END = { reason: '', tick: 0, at: 0 }
  var ARENA_STAT = { built: 0, rows: 0, deco: 0, fills: 0 }
  var WARNED = {}

  // ── 3단계 난이도 ────────────────────────────────────────────────
  //   기본값(DEFAULT_DIFF) = 「쉬움」 — /rrpg보스 입장 기사 모두 인자 없으면 쉬움.
  //   · ATK 는 ATTACK_DAMAGE 속성 자체를 덮어쓴다. 내려찍기는 원작 AI 가 공격력 ×1.5 로 피해를 준다.
  //   · 인원수 스케일링은 RpgBossPartyScale 이 rrpg_boss 태그(속성 모드)로 자동 적용한다.
  var DEFAULT_DIFF = 'easy'
  var DIFF_ORDER = ['easy', 'normal', 'hard']
  var DIFFS = {
    easy: {
      id: 'easy', name: '쉬움', en: 'Easy',
      hp: 7000, atk: 12, armor: 8, gold: 5000,
      rewards: [
        { id: 'kubejs:enhance_stone', name: '강화석', min: 5, max: 8, chance: 1.0 },
        { id: 'kubejs:magic_crystal', name: '마력 결정', min: 1, max: 1, chance: 0.35 },
        { id: 'kubejs:luck_gem', name: '성공률 보석', min: 1, max: 1, chance: 0.20 },
        { id: 'kubejs:protect_stone', name: '파괴 방지석', min: 1, max: 1, chance: 0.05 }
      ]
    },
    normal: {
      id: 'normal', name: '보통', en: 'Normal',
      hp: 12000, atk: 18, armor: 12, gold: 9000,
      rewards: [
        { id: 'kubejs:enhance_stone', name: '강화석', min: 8, max: 12, chance: 1.0 },
        { id: 'kubejs:magic_crystal', name: '마력 결정', min: 1, max: 2, chance: 0.50 },
        { id: 'kubejs:luck_gem', name: '성공률 보석', min: 1, max: 1, chance: 0.30 },
        { id: 'kubejs:protect_stone', name: '파괴 방지석', min: 1, max: 1, chance: 0.10 }
      ]
    },
    hard: {
      id: 'hard', name: '어려움', en: 'Hard',
      hp: 19000, atk: 26, armor: 18, gold: 15000,
      rewards: [
        { id: 'kubejs:enhance_stone', name: '강화석', min: 12, max: 16, chance: 1.0 },
        { id: 'kubejs:magic_crystal', name: '마력 결정', min: 2, max: 3, chance: 0.80 },
        { id: 'kubejs:luck_gem', name: '성공률 보석', min: 1, max: 2, chance: 0.50 },
        { id: 'kubejs:protect_stone', name: '파괴 방지석', min: 1, max: 1, chance: 0.18 }
      ]
    }
  }
  // 첫 처치 확정 보상 (파티 전원 각자)
  var FIRST_KILL = [
    { id: 'kubejs:enhance_stone', name: '강화석', min: 5, max: 5 },
    { id: 'kubejs:magic_crystal', name: '마력 결정', min: 2, max: 2 }
  ]
  var B = {
    timeLimitTicks: 10 * 60 * 20,    // 제한 시간 10분
    cooldownTicks: 60 * 20,          // 종료 뒤 60초 재정비
    returnDelayTicks: 80,            // 승리 후 복귀까지 4초
    emptyEndTicks: 40,               // 아레나에 아무도 없으면 2초 뒤 정리
    firstKillKey: 'rrpg_boss_knight_first_kill'
  }

  // ── 자바 클래스 ────────────────────────────────────────────────
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var AttributesCls = loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var MobClz = loadClass('net.minecraft.world.entity.Mob')
  var BlockPosCls = loadClass('net.minecraft.core.BlockPos')

  // ── 공통 도우미 ────────────────────────────────────────────────
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function fullMsg(key, err) {
    try { console.error(TAG + ' ' + key + ': ' + err) } catch (e) {}
  }
  function round2(v) { return Math.round(Number(v) * 100) / 100 }
  function fmtNum(v) {
    var n = Math.round(Number(v))
    if (!isFinite(n)) return '?'
    var s = String(Math.abs(n))
    var out = ''
    while (s.length > 3) {
      out = ',' + s.substring(s.length - 3) + out
      s = s.substring(0, s.length - 3)
    }
    out = s + out
    return (n < 0 ? '-' : '') + out
  }
  function fmtPos(v) {
    var n = Math.round(Number(v) * 10) / 10
    if (!isFinite(n)) return '?'
    return String(n)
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
    try { if (x.player === true) return true } catch (e0) {}
    try { if (x.inventory) return true } catch (e1) {}
    try { if (typeof x.isPlayer === 'function' && x.isPlayer()) return true } catch (e2) {}
    return false
  }
  function isMobEntity(ent) {
    if (!ent || !MobClz) return false
    try { return ent instanceof MobClz } catch (e1) { return false }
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
    if (!u) { try { u = p.getUuid() } catch (e3) { u = null } }
    if (!u) return ''
    try {
      var t = String(u)
      return (t && t !== '[object Object]') ? t : ''
    } catch (e4) { return '' }
  }
  function nameOf(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    try { if (p && p.scoreboardName) return String(p.scoreboardName) } catch (e2) {}
    return '플레이어'
  }
  function playerKey(p) { return uuidStr(p) || nameOf(p) }
  function tell(p, text) { try { if (p && typeof p.tell === 'function') p.tell(String(text)) } catch (e) {} }
  function actionBar(p, text) { try { if (p && typeof p.displayClientMessage === 'function') p.displayClientMessage(Text.of(String(text)), true) } catch (e) {} }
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
    if (!ent) return ''
    try { var id = Number(ent.getId()); if (isFinite(id)) return 'e' + Math.floor(id) } catch (e0) {}
    try { var u = ent.uuid; if (u) return 'u' + String(u) } catch (e1) {}
    return ''
  }
  function entityTypeId(ent) {
    var raw = ''
    try { raw = String(ent.type) } catch (e0) {}
    if (!raw || raw.indexOf(':') < 0) { try { raw = String(ent.getType().kjs$getId()) } catch (e1) {} }
    if (!raw || raw.indexOf(':') < 0) { try { raw = String(ent.getType().location()) } catch (e2) {} }
    if (raw && raw.indexOf('.') > 0 && raw.indexOf(':') < 0) raw = ''
    return raw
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
  function cmd(server, c) {
    if (!server || typeof server.runCommandSilent !== 'function') return false
    try { server.runCommandSilent(String(c)); return true } catch (e) { return false }
  }
  function allEntitiesOf(level) {
    var out = []
    if (!level) return out
    try { collectInto(level.getAllEntities(), out) } catch (e) {}
    return out
  }

  // ── 난이도 도우미 ────────────────────────────────────────────
  function normDiff(id) {
    var k = String(id || DEFAULT_DIFF)
    if (k === '쉬움') k = 'easy'
    else if (k === '보통') k = 'normal'
    else if (k === '어려움') k = 'hard'
    if (!DIFFS[k]) k = DEFAULT_DIFF
    return k
  }
  function diffOf(id) { return DIFFS[normDiff(id)] }
  function diffNameOf(id) { return diffOf(id).name }

  // ── 속성 도우미 ────────────────────────────────────────────────
  function attrInst(ent, name) {
    if (!ent || !AttributesCls) return null
    try {
      var holder = AttributesCls[name]
      if (!holder) return null
      return ent.getAttribute(holder)
    } catch (e) { return null }
  }
  function setAttrBase(ent, name, value) {
    var inst = attrInst(ent, name)
    if (!inst || typeof inst.setBaseValue !== 'function') return false
    try { inst.setBaseValue(Number(value)); return true } catch (e) { return false }
  }
  function attrValue(ent, name) {
    var inst = attrInst(ent, name)
    if (!inst) return 0
    try { if (typeof inst.getValue === 'function') return Number(inst.getValue()) } catch (e0) {}
    try { if (typeof inst.getBaseValue === 'function') return Number(inst.getBaseValue()) } catch (e1) {}
    return 0
  }
  function attrBase(ent, name) {
    var inst = attrInst(ent, name)
    if (!inst) return 0
    try { if (typeof inst.getBaseValue === 'function') return Number(inst.getBaseValue()) } catch (e0) {}
    return 0
  }

  function knightDiffOf(ent) {
    if (!ent) return 'normal'
    var s = ''
    try { if (ent.persistentData) s = String(ent.persistentData.getString(DIFF_KEY) || '') } catch (e) {}
    if (DIFFS[s]) return s
    return 'normal'
  }
  // 난이도 반영 — MAX_HEALTH · ATTACK_DAMAGE · ARMOR · 넉백 저항 · 추적 거리 + 현재 체력 + persistentData 표식
  function applyKnightData(ent, diffId) {
    if (!ent) return false
    var d = diffOf(diffId)
    try {
      ent.persistentData.putInt('raks_rpg_mob_level', BOSS_LEVEL)
      ent.persistentData.putInt('raks_rpg_mob_zone', 0)
      ent.persistentData.putString('raks_rpg_mob_kind', 'boss')
      ent.persistentData.putString(DIFF_KEY, d.id)
    } catch (e0) {}
    try { ent.addTag(BASE_TAG) } catch (e1) {}
    try { ent.addTag(BOSS_TAG) } catch (e2) {}
    try { if (typeof ent.setCustomName === 'function') ent.setCustomName(Text.of(BOSS_NAME)) } catch (e3) {}
    try { if (typeof ent.setCustomNameVisible === 'function') ent.setCustomNameVisible(false) } catch (e4) {}
    try { if (typeof ent.setPersistenceRequired === 'function') ent.setPersistenceRequired() } catch (e5) {}
    try { if (typeof ent.setNoAi === 'function') ent.setNoAi(false) } catch (e6) {}
    setAttrBase(ent, 'MAX_HEALTH', d.hp)
    setAttrBase(ent, 'ATTACK_DAMAGE', d.atk)
    // RRPG 방어력은 ARMOR_TOUGHNESS(난이도별 8/12/18) · 바닐라 ARMOR 는 0으로 막는다 (def/(def+50) 훅 — RpgGearStats_Server)
    setAttrBase(ent, 'ARMOR', 0)
    setAttrBase(ent, 'ARMOR_TOUGHNESS', d.armor)
    setAttrBase(ent, 'KNOCKBACK_RESISTANCE', 1.0)
    setAttrBase(ent, 'FOLLOW_RANGE', 64)
    try { if (typeof ent.setHealth === 'function') ent.setHealth(d.hp) } catch (e7) {}
    // 원작 alwaysActive + active — 비활성 회복(0.3/tick) 차단 · 목표 4.5블록 접근 전 활성화 애니메이션 생략
    try {
      if (typeof ent.isAlwaysActive === 'function' && typeof ent.setAlwaysActive === 'function' && !ent.isAlwaysActive()) ent.setAlwaysActive(true)
    } catch (e8) {}
    try {
      if (typeof ent.isActive === 'function' && typeof ent.setActive === 'function' && !ent.isActive()) ent.setActive(true)
    } catch (e9) {}
    return true
  }
  // 보스 스펙 유지 — 파티 스케일 모디파이어(ADD_MULTIPLIED_BASE · ADD_VALUE)는 base 값과 별개라 지워지지 않는다.
  function ensureBossStats(ent) {
    if (!ent) return
    try {
      var d = diffOf(knightDiffOf(ent))
      // 기준값(base)만 복구한다 — getValue() 는 파티 스케일 모디파이어가 섞여 있으므로 쓰지 않는다.
      var bHp = attrBase(ent, 'MAX_HEALTH')
      if (Math.abs(bHp - d.hp) > 1) setAttrBase(ent, 'MAX_HEALTH', d.hp)
      var bAtk = attrBase(ent, 'ATTACK_DAMAGE')
      if (Math.abs(bAtk - d.atk) > 0.05) setAttrBase(ent, 'ATTACK_DAMAGE', d.atk)
      var bArm = attrBase(ent, 'ARMOR_TOUGHNESS')
      if (Math.abs(bArm - d.armor) > 0.05) setAttrBase(ent, 'ARMOR_TOUGHNESS', d.armor)
      var bVanArm = attrBase(ent, 'ARMOR')
      if (Math.abs(bVanArm) > 0.05) setAttrBase(ent, 'ARMOR', 0)
      var mx = 0, h = 0
      try { mx = Number(ent.getMaxHealth()) } catch (e0) { mx = 0 }
      try { h = Number(ent.getHealth()) } catch (e1) { h = 0 }
      if (mx > 0 && h > mx) { try { ent.setHealth(mx) } catch (e2) {} }
      try {
        if (typeof ent.isAlwaysActive === 'function' && typeof ent.setAlwaysActive === 'function' && !ent.isAlwaysActive()) ent.setAlwaysActive(true)
      } catch (e3) {}
      try {
        if (typeof ent.isActive === 'function' && typeof ent.setActive === 'function' && !ent.isActive()) ent.setActive(true)
      } catch (e4) {}
      try { if (typeof ent.setCustomNameVisible === 'function') ent.setCustomNameVisible(false) } catch (e5) {}
    } catch (e) { warnOnce('stats', e) }
  }

  // ══════════════════════════════════════════════════════════════
  //  전용 아레나 「강철 성채」 — 생성 · 빌드 · 판정
  // ══════════════════════════════════════════════════════════════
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
  function setBlock(level, x, y, z, id) {
    if (!level) return false
    try {
      if (BlockPosCls) { level.setBlock(new BlockPosCls(x, y, z), id, 3); return true }
    } catch (e0) {}
    try { level.getBlock(x, y, z).set(id); return true } catch (e1) {}
    return false
  }
  // 아레나 차원에 행 단위 fill 명령 (한 명령 ≤ 약 3,600블록 — 바닐라 32,768 한도 안전)
  function fillCmd(server, x1, y1, z1, x2, y2, z2, id) {
    if (!server) return false
    var ax = Math.floor(Math.min(x1, x2)), bx = Math.floor(Math.max(x1, x2))
    var ay = Math.floor(Math.min(y1, y2)), by = Math.floor(Math.max(y1, y2))
    var az = Math.floor(Math.min(z1, z2)), bz = Math.floor(Math.max(z1, z2))
    var c = 'execute in ' + DIM + ' run fill ' + ax + ' ' + ay + ' ' + az + ' ' + bx + ' ' + by + ' ' + bz + ' ' + id
    try { server.runCommandSilent(c); ARENA_STAT.fills++; return true } catch (e) { warnOnce('fill', e); return false }
  }
  // 원형 행(r = 반지름, z = 행)에서 |x| < r 를 만족하는 가장 큰 정수 |x| (없으면 -1)
  function rowMaxX(radius, z) {
    var v = radius * radius - z * z
    if (!(v > 0)) return -1
    var m = Math.ceil(Math.sqrt(v)) - 1
    if (m < 0) return -1
    return m
  }
  // 원형 링(안쪽 반지름 r)에서 |x| ≥ r 를 만족하는 가장 작은 정수 |x| (안쪽이 없으면 0)
  function rowMinX(radius, z) {
    var v = radius * radius - z * z
    if (!(v > 0)) return 0
    var m = Math.ceil(Math.sqrt(v))
    if (m < 0) m = 0
    return m
  }
  function bandFill(server, z, fromR, toR, y1, y2, id) {
    var A = ARENA
    var xo = rowMaxX(toR, z)
    if (xo < 0) return 0
    var xi = rowMinX(fromR, z)
    if (xi > xo) return 0
    var n = 0
    if (xi <= 0) {
      fillCmd(server, A.x - xo, y1, A.z + z, A.x + xo, y2, A.z + z, id)
      n++
    } else {
      fillCmd(server, A.x - xo, y1, A.z + z, A.x - xi, y2, A.z + z, id)
      fillCmd(server, A.x + xi, y1, A.z + z, A.x + xo, y2, A.z + z, id)
      n += 2
    }
    return n
  }
  // 아레나 한 행(z) 빌드 — 지지층 → 바닥 밴드 → 외곽 회랑/해자 → 위 공간 정리 → 성벽 → 배리어
  function buildRow(server, z) {
    var A = ARENA
    var i, xo
    // 1) 지지층 AY-2 ~ AY-1 (외곽 디스크 전체)
    bandFill(server, z, 0, A.outerR, A.y - 2, A.y - 1, 'minecraft:deepslate')
    // 2) 바닥 AY — 주 전투장(0 ~ 53.4) 동심원 밴드
    for (i = 0; i < FLOOR_BANDS.length; i++) {
      bandFill(server, z, FLOOR_BANDS[i][0], FLOOR_BANDS[i][1], A.y, A.y, FLOOR_BANDS[i][2])
    }
    // 3) 외곽: 회랑(AY-1) · 용암 해자(AY-1)+철 격자(AY) · 외곽 테두리(AY-1 ~ AY)
    bandFill(server, z, A.walkFrom, A.walkTo, A.y - 1, A.y - 1, 'minecraft:cobbled_deepslate')
    bandFill(server, z, A.moatFrom, A.moatTo, A.y - 1, A.y - 1, 'minecraft:lava')
    bandFill(server, z, A.moatFrom, A.moatTo, A.y, A.y, 'minecraft:iron_bars')
    bandFill(server, z, A.rimFrom, A.rimTo, A.y - 1, A.y - 1, 'minecraft:deepslate_bricks')
    bandFill(server, z, A.rimFrom, A.rimTo, A.y, A.y, 'minecraft:cobbled_deepslate')
    // 4) 바닥 위 공간 정리 (AY+1 ~ AY+clearH) — 재생성 때 옛 기둥·난간·배리어까지 깨끗이 비운다
    xo = rowMaxX(A.outerR, z)
    if (xo >= 0) fillCmd(server, A.x - xo, A.y + 1, A.z + z, A.x + xo, A.y + A.clearH, A.z + z, 'minecraft:air')
    // 5) 낮은 석조 성벽 (AY+1 ~ AY+2) — 링 [wallR, wallR + wallBand)
    bandFill(server, z, A.wallR, A.wallR + A.wallBand, A.y + 1, A.y + A.wallBaseTop, 'minecraft:deepslate_bricks')
    // 6) 투명 배리어 (AY+3 ~ AY+26) — 낙사 방지 · 지붕 없음
    bandFill(server, z, A.wallR, A.wallR + A.wallBand, A.y + A.barrierFrom, A.y + A.barrierTo, 'minecraft:barrier')
  }
  // 장식 목록 — [x, y, z, id] (id 에 '[' 가 있으면 setblock 명령으로 블록 상태까지 지정)
  function buildDecoList() {
    var A = ARENA
    var out = []
    var DEG = Math.PI / 180
    var i, k, ang, px, pz, y, r
    var ax = A.x, ay = A.y, az = A.z
    // 1) 안쪽 기둥 12기 (r 50.6 · 15° + i·30°) — 수직 철 격자 + 꼭대기 랜턴
    for (i = 0; i < A.innerPillarCount; i++) {
      ang = (A.innerPillarOffsetDeg + i * (360 / A.innerPillarCount)) * DEG
      px = Math.round(ax + Math.cos(ang) * A.innerPillarR)
      pz = Math.round(az + Math.sin(ang) * A.innerPillarR)
      out.push([px, ay + 1, pz, 'minecraft:chiseled_deepslate'])
      out.push([px, ay + 2, pz, 'minecraft:deepslate_bricks'])
      out.push([px, ay + 3, pz, 'minecraft:deepslate_bricks'])
      out.push([px, ay + 4, pz, 'minecraft:chiseled_deepslate'])
      for (y = 5; y <= 8; y++) out.push([px, ay + y, pz, 'minecraft:iron_bars'])
      out.push([px, ay + 9, pz, 'minecraft:chiseled_deepslate'])
      out.push([px, ay + 10, pz, 'minecraft:lantern'])
    }
    // 2) 성벽 위 장식 돌 (r 52.7 · 15° 간격)
    for (i = 0; i < A.wallStudCount; i++) {
      ang = (i * (360 / A.wallStudCount)) * DEG
      px = Math.round(ax + Math.cos(ang) * A.wallStudR)
      pz = Math.round(az + Math.sin(ang) * A.wallStudR)
      out.push([px, ay + 2, pz, 'minecraft:chiseled_deepslate'])
    }
    // 3) 랜턴 기둥 12기 (r 50.2 · 30° 간격)
    for (i = 0; i < A.lanternPostCount; i++) {
      ang = (A.lanternPostOffsetDeg + i * (360 / A.lanternPostCount)) * DEG
      px = Math.round(ax + Math.cos(ang) * A.lanternPostR)
      pz = Math.round(az + Math.sin(ang) * A.lanternPostR)
      out.push([px, ay + 1, pz, 'minecraft:chiseled_deepslate'])
      out.push([px, ay + 2, pz, 'minecraft:lantern'])
    }
    // 4) 외벽 기둥 12기 (r 54.3 · 0° + i·30°) — 해자에서 솟는 철제 성채 기둥 + 꼭대기 용암 화로
    for (i = 0; i < A.outerPillarCount; i++) {
      ang = (A.outerPillarOffsetDeg + i * (360 / A.outerPillarCount)) * DEG
      px = Math.round(ax + Math.cos(ang) * A.outerPillarR)
      pz = Math.round(az + Math.sin(ang) * A.outerPillarR)
      out.push([px, ay - 1, pz, 'minecraft:deepslate_bricks'])
      out.push([px, ay, pz, 'minecraft:deepslate_bricks'])
      out.push([px, ay + 1, pz, 'minecraft:deepslate_bricks'])
      out.push([px, ay + 2, pz, 'minecraft:deepslate_bricks'])
      out.push([px, ay + 3, pz, 'minecraft:chiseled_deepslate'])
      for (y = 4; y <= 12; y++) out.push([px, ay + y, pz, 'minecraft:iron_bars'])
      out.push([px, ay + 13, pz, 'minecraft:deepslate_bricks'])
      out.push([px, ay + 14, pz, 'minecraft:chiseled_deepslate'])
      out.push([px, ay + 15, pz, 'minecraft:lava_cauldron'])
    }
    // 5) 화로 4곳 (52.5°·142.5°·232.5°·322.5° · r 51.1) — 강철 화로 3칸 + 상판
    for (i = 0; i < A.forgeAngles.length; i++) {
      for (k = -1; k <= 1; k++) {
        ang = (A.forgeAngles[i] + k * 1.6) * DEG
        px = Math.round(ax + Math.cos(ang) * A.forgeR)
        pz = Math.round(az + Math.sin(ang) * A.forgeR)
        out.push([px, ay + 1, pz, 'minecraft:blast_furnace'])
        out.push([px, ay + 2, pz, 'minecraft:chiseled_deepslate'])
      }
    }
    // 6) 남쪽 입구 아치 (z = az+50) — 철제 대문 빔 + 사슬 랜턴 3기
    var gz = az + 50
    for (y = 1; y <= 10; y++) {
      out.push([ax - 3, ay + y, gz, (y === 1 || y === 6) ? 'minecraft:chiseled_deepslate' : 'minecraft:deepslate_bricks'])
      out.push([ax + 3, ay + y, gz, (y === 1 || y === 6) ? 'minecraft:chiseled_deepslate' : 'minecraft:deepslate_bricks'])
    }
    for (k = -3; k <= 3; k++) out.push([ax + k, ay + 11, gz, 'minecraft:iron_block'])
    for (k = -2; k <= 2; k += 2) {
      out.push([ax + k, ay + 10, gz, 'minecraft:chain'])
      out.push([ax + k, ay + 9, gz, 'minecraft:chain'])
      out.push([ax + k, ay + 8, gz, 'minecraft:lantern[hanging=true]'])
    }
    // 7) 바닥 방사형 문양 8줄 (22.5° + i·45° · r 6~50 · 철 블록 띠 사이는 비움)
    for (i = 0; i < A.spokeCount; i++) {
      ang = (A.spokeOffsetDeg + i * (360 / A.spokeCount)) * DEG
      for (r = A.spokeFrom; r <= A.spokeTo + 0.001; r += 0.5) {
        if ((r > 14.5 && r < 16.7) || (r > 28.5 && r < 30.7) || (r > 42.5 && r < 44.7)) continue
        px = Math.round(ax + Math.cos(ang) * r)
        pz = Math.round(az + Math.sin(ang) * r)
        out.push([px, ay, pz, 'minecraft:polished_deepslate'])
      }
    }
    return out
  }
  function placeDeco(server, level, it) {
    if (!it) return
    var id = String(it[3])
    if (id.indexOf('[') >= 0) {
      cmd(server, 'execute in ' + DIM + ' run setblock ' + it[0] + ' ' + it[1] + ' ' + it[2] + ' ' + id)
      return
    }
    setBlock(level, it[0], it[1], it[2], id)
  }
  // 아레나 판정 — 중앙 문장 · 바닥 밴드 · 외곽 해자/철 격자 · 성벽 · 배리어 · 원 밖 공백
  function isArenaBuilt(level) {
    if (!level) return false
    var A = ARENA
    if (blockIdAt(level, A.x, A.y, A.z) !== 'minecraft:chiseled_deepslate') return false
    if (!isAirId(blockIdAt(level, A.x, A.y + 1, A.z))) return false
    if (blockIdAt(level, A.x + 8, A.y, A.z) !== 'minecraft:deepslate_bricks') return false
    if (blockIdAt(level, A.x + 20, A.y, A.z) !== 'minecraft:deepslate_bricks') return false
    if (blockIdAt(level, A.x + 31, A.y, A.z) !== 'minecraft:cobbled_deepslate') return false
    if (blockIdAt(level, A.x + 45, A.y, A.z) !== 'minecraft:deepslate_bricks') return false
    if (blockIdAt(level, A.x + 53, A.y + 1, A.z) !== 'minecraft:deepslate_bricks') return false
    if (blockIdAt(level, A.x + 53, A.y + A.barrierFrom, A.z) !== 'minecraft:barrier') return false
    if (blockIdAt(level, A.x + 53, A.y + A.barrierTo, A.z) !== 'minecraft:barrier') return false
    if (blockIdAt(level, A.x + 56, A.y - 1, A.z) !== 'minecraft:lava') return false
    if (blockIdAt(level, A.x + 56, A.y, A.z) !== 'minecraft:iron_bars') return false
    // 원 밖(모서리)은 반드시 비어 있어야 한다 — 정사각형으로 채워지지 않았는지 확인
    if (!isAirId(blockIdAt(level, A.x + 45, A.y, A.z + 45))) return false
    return true
  }
  function arenaMarked(server) {
    try { return String(server.persistentData.getString(ARENA_KEY) || '') === '1' } catch (e) { return false }
  }
  function arenaReady(server) {
    if (!server) return false
    if (BUILD) return false
    var level = null
    try { level = server.getLevel(DIM) } catch (e0) { level = null }
    if (!level) return false
    if (!arenaMarked(server)) return false
    return isArenaBuilt(level)
  }
  function buildLockObj() {
    try {
      if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.buildLock) return global.RRPGWorld.buildLock
    } catch (e0) {}
    return null
  }
  function releaseBuildLock(b) {
    var lk = buildLockObj()
    if (!lk || !b || !b.locked) return
    try { if (typeof lk.release === 'function') lk.release(BUILD_LOCK_OWNER, 'knight_arena_done') } catch (e) {}
    b.locked = false
  }
  // ── 빌드 작업(틱 분할 · 전역 buildLock 준수) ────────────────────
  function startBuildJob(server, force, reason, requesterKey, diffId) {
    if (BUILD) {
      if (force) BUILD.force = true
      if (diffId) BUILD.diff = normDiff(diffId)
      return BUILD
    }
    var A = ARENA
    var fl = Math.ceil(A.clearR)
    try { server.runCommandSilent('execute in ' + DIM + ' run forceload add ' + (A.x - fl) + ' ' + (A.z - fl) + ' ' + (A.x + fl) + ' ' + (A.z + fl)) } catch (eFl) { fullMsg('forceload', eFl) }
    var half = Math.ceil(A.outerR)
    BUILD = {
      server: server, z: -half, maxZ: half, phase: 'rows', force: !!force, reason: String(reason || ''),
      requester: String(requesterKey || ''), deco: null, decoIdx: 0, decoDone: 0,
      locked: false, startedAt: Date.now(), rowsDone: 0, totalRows: half * 2 + 1,
      diff: normDiff(diffId || CUR_DIFF)
    }
    return BUILD
  }
  function stepBuild(server) {
    if (!BUILD || !server) return
    var b = BUILD
    var lk = buildLockObj()
    if (lk) {
      try {
        if (typeof lk.isPaused === 'function' && lk.isPaused(server)) return
        if (!b.locked) {
          if (typeof lk.busy === 'function' && lk.busy()) return
          var got = true
          if (typeof lk.acquire === 'function') got = !!lk.acquire(BUILD_LOCK_OWNER, 'rrpg_boss_knight_arena')
          if (!got) return
          b.locked = true
        }
      } catch (eLk) { warnOnce('buildLock', eLk) }
    }
    var n = 0
    if (b.phase === 'rows') {
      while (b.z <= b.maxZ && n < BUILD_ROWS_PER_TICK) {
        buildRow(server, b.z)
        b.z++
        b.rowsDone++
        n++
      }
      if (b.z > b.maxZ) {
        ARENA_STAT.rows += b.rowsDone
        b.phase = 'deco'
      }
      return
    }
    if (b.phase === 'deco') {
      var level = null
      try { level = server.getLevel(DIM) } catch (eLv) { level = null }
      if (!level) return
      if (!b.deco) b.deco = buildDecoList()
      var c = 0
      while (b.decoIdx < b.deco.length && c < DECO_BLOCKS_PER_TICK) {
        placeDeco(server, level, b.deco[b.decoIdx])
        b.decoIdx++
        c++
      }
      if (b.decoIdx >= b.deco.length) {
        b.decoDone = b.deco.length
        ARENA_STAT.deco += b.decoDone
        b.phase = 'done'
        try { server.persistentData.putString(ARENA_KEY, '1') } catch (ePk) {}
        ARENA_STAT.built++
        releaseBuildLock(b)
        BUILD = null
        onBuildDone(server, b)
      }
    }
  }
  function onBuildDone(server, b) {
    try {
      console.info(TAG + ' 강철 성채 생성 완료 — ' + DIM + ' (' + ARENA.x + ',' + ARENA.y + ',' + ARENA.z + ') r=' + ARENA.r +
        ' (지름 ' + (ARENA.r * 2) + ') · 외곽 r=' + ARENA.outerR + ' · 장식 ' + b.decoDone + '블록 · 행 ' + b.totalRows +
        ' · ' + (Date.now() - b.startedAt) + 'ms · FallingBlock 0')
    } catch (eL) {}
    var pending = PENDING_ENTER
    PENDING_ENTER = []
    var pls = playersOf(server)
    var i, j, q, p
    for (i = 0; i < pending.length; i++) {
      q = pending[i]
      p = null
      for (j = 0; j < pls.length; j++) { if (playerKey(pls[j]) === q.key) { p = pls[j]; break } }
      if (!p) continue
      enterArrive(server, p, q.diff || b.diff || CUR_DIFF)
    }
  }
  function queuePendingEnter(p, diffId) {
    var k = playerKey(p)
    for (var i = 0; i < PENDING_ENTER.length; i++) {
      if (PENDING_ENTER[i].key === k) {
        if (diffId) PENDING_ENTER[i].diff = normDiff(diffId)
        return
      }
    }
    PENDING_ENTER.push({ key: k, name: nameOf(p), diff: normDiff(diffId || CUR_DIFF) })
  }
  function ensureArena(server) {
    if (arenaReady(server)) return true
    startBuildJob(server, false, 'ensure', '', CUR_DIFF)
    return false
  }

  // ── 아레나 · 보스 판정 ─────────────────────────────────────────
  function inArena(p) {
    if (!p) return false
    if (entityDimId(p) !== DIM) return false
    var dx = Number(p.x) - ARENA.x, dz = Number(p.z) - ARENA.z
    if (!isFinite(dx) || !isFinite(dz)) return false
    var lim = ARENA.r + 8
    return (dx * dx + dz * dz) <= lim * lim
  }
  function isKnight(ent) {
    if (!ent) return false
    try { if (typeof ent.isRemoved === 'function' && ent.isRemoved()) return false } catch (e0) {}
    if (hasTag(ent, BOSS_TAG)) return true
    return entityTypeId(ent) === MOB_ID && hasTag(ent, BASE_TAG)
  }
  function arenaKnights(level) {
    var out = []
    if (!level) return out
    var all = allEntitiesOf(level)
    var lim = (ARENA.r + 12) * (ARENA.r + 12)
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !isKnight(e)) continue
      var dx = Number(e.x) - ARENA.x, dz = Number(e.z) - ARENA.z
      if (dx * dx + dz * dz <= lim) out.push(e)
    }
    return out
  }
  function nearestKnight(list, x, y, z) {
    var best = null
    var bestD = Infinity
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      if (!e) continue
      var dx = Number(e.x) - x, dy = Number(e.y) - y, dz = Number(e.z) - z
      var d = dx * dx + dy * dy + dz * dz
      if (d < bestD) { bestD = d; best = e }
    }
    return best
  }
  function anyPlayerInArena(server) {
    var pls = playersOf(server)
    for (var i = 0; i < pls.length; i++) { if (inArena(pls[i])) return true }
    return false
  }
  function arenaPlayers(server, extra) {
    var out = []
    var pls = playersOf(server)
    var lim = ARENA.r + (Number(extra) || 0)
    var lim2 = lim * lim
    for (var i = 0; i < pls.length; i++) {
      var p = pls[i]
      if (!p || !isPlayerLike(p)) continue
      if (entityDimId(p) !== DIM) continue
      if (!alive(p)) continue
      var dx = Number(p.x) - ARENA.x, dz = Number(p.z) - ARENA.z
      if (!isFinite(dx) || !isFinite(dz)) continue
      if (dx * dx + dz * dz <= lim2) out.push(p)
    }
    return out
  }
  function discardTagged(level, tag) {
    if (!level) return 0
    var all = allEntitiesOf(level)
    var n = 0
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !hasTag(e, tag)) continue
      try { e.discard(); n++ } catch (e1) {}
    }
    return n
  }
  function discardTaggedNear(level, tag, cx, cz, radius) {
    if (!level) return 0
    var all = allEntitiesOf(level)
    var n = 0
    var r2 = radius * radius
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !hasTag(e, tag)) continue
      if (dist2(e.x, e.z, cx, cz) > r2) continue
      try { e.discard(); n++ } catch (e1) {}
    }
    return n
  }
  // 아레나 정중앙에 강철 기사 1마리 — 이미 아레나 안에 있으면 중복 소환 금지
  function spawnKnightAtCenterIfNone(server, diffId) {
    var level = server ? server.getLevel(DIM) : null
    if (!level) return { spawned: false, count: 0, diff: normDiff(diffId), boss: null }
    var have = arenaKnights(level)
    if (have.length > 0) return { spawned: false, count: have.length, diff: knightDiffOf(have[0]), boss: have[0] }
    var dd = diffOf(diffId || CUR_DIFF)
    var sx = ARENA.x + ARENA.center.dx + 0.5
    var sy = ARENA.y + 1
    var sz = ARENA.z + ARENA.center.dz + 0.5
    // 이름은 applyKnightData 에서 KubeJS 로 붙인다 — summon NBT 는 태그·활성 플래그만 (따옴표 이스케이프 오류 방지)
    var nbt = '{Tags:["' + BASE_TAG + '","' + BOSS_TAG + '"],PersistenceRequired:1b,CustomNameVisible:0b,active:1b,alwaysActive:1b}'
    cmd(server, 'execute in ' + DIM + ' run summon ' + MOB_ID + ' ' + sx + ' ' + sy + ' ' + sz + ' ' + nbt)
    var ent = nearestKnight(arenaKnights(level), sx, sy, sz)
    if (!ent) {
      try { console.error(TAG + ' 보스 소환 실패 — summon 후 엔티티를 찾지 못했습니다 (' + sx + ',' + sy + ',' + sz + ')') } catch (eL) {}
      return { spawned: false, count: 0, diff: dd.id, boss: null }
    }
    applyKnightData(ent, dd.id)
    return { spawned: true, count: arenaKnights(level).length, diff: dd.id, boss: ent }
  }

  // ══════════════════════════════════════════════════════════════
  //  입장 · 퇴장 · 복귀
  // ══════════════════════════════════════════════════════════════
  function entryKeyOf(p) { return uuidStr(p) || nameOf(p) }
  function captureEntryPos(p) {
    if (!p) return false
    var k = entryKeyOf(p)
    if (!k) return false
    var x = Number(p.x), y = Number(p.y), z = Number(p.z)
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return false
    var yaw = 0, pitch = 0
    try { yaw = Number(p.getYaw()) } catch (e0) { try { yaw = Number(p.getYRot()) } catch (e1) {} }
    try { pitch = Number(p.getPitch()) } catch (e2) { try { pitch = Number(p.getXRot()) } catch (e3) {} }
    if (!isFinite(yaw)) yaw = 0
    if (!isFinite(pitch)) pitch = 0
    ENTRY_POS[k] = { dim: entityDimId(p) || DIM, x: x, y: y, z: z, yaw: yaw, pitch: pitch }
    return true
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
    var a = blockIdAt(level, bx, by, bz)
    var b = blockIdAt(level, bx, by + 1, bz)
    if (a && !passableId(a)) return false
    if (b && !passableId(b)) return false
    return true
  }
  function tpToArena(server, p) {
    if (!p) return false
    var ex = ARENA.x + ARENA.entry.dx + 0.5
    var ey = ARENA.y + 1
    var ez = ARENA.z + ARENA.entry.dz + 0.5
    return cmd(server, 'execute in ' + DIM + ' run tp ' + nameOf(p) + ' ' + ex + ' ' + ey + ' ' + ez + ' 180 0')
  }
  function tpBack(server, p) {
    if (!p) return false
    var u = entryKeyOf(p)
    var e = ENTRY_POS[u]
    if (e && isFinite(e.x) && isFinite(e.y) && isFinite(e.z)) {
      var tdim = e.dim || DIM
      var lv = null
      try { lv = server ? server.getLevel(tdim) : null } catch (e0) { lv = null }
      if (lv && spotFree(lv, e.x, e.y, e.z)) {
        var okTp = cmd(server, 'execute in ' + tdim + ' run tp ' + nameOf(p) + ' ' + e.x + ' ' + e.y + ' ' + e.z + ' ' + e.yaw + ' ' + e.pitch)
        try { delete ENTRY_POS[u] } catch (e1) {}
        return okTp
      }
    }
    // 폴백 — 시작의 섬 시작 지점 (-497, 68, 269)
    try {
      var fb = FALLBACK_RETURN
      var lvF = server ? server.getLevel(fb.dim) : null
      if (lvF) {
        var r = cmd(server, 'execute in ' + fb.dim + ' run tp ' + nameOf(p) + ' ' + fb.x + ' ' + fb.y + ' ' + fb.z + ' 0 0')
        try { delete ENTRY_POS[u] } catch (e2) {}
        return r
      }
    } catch (eF) {}
    try { delete ENTRY_POS[u] } catch (e3) {}
    return false
  }
  function processReturns(server) {
    if (!RETURN_QUEUE.length) return
    var players = playersOf(server)
    for (var i = RETURN_QUEUE.length - 1; i >= 0; i--) {
      var q = RETURN_QUEUE[i]
      if (TICK < q.atTick) continue
      RETURN_QUEUE.splice(i, 1)
      for (var j = 0; j < q.keys.length; j++) {
        for (var k = 0; k < players.length; k++) {
          var p = players[k]
          if ((uuidStr(p) || nameOf(p)) === q.keys[j] && entityDimId(p) === DIM && alive(p)) {
            tpBack(server, p)
            break
          }
        }
      }
    }
  }
  // ── /rrpg보스 나가기 지원 (RpgBossSpore_Server_v1.js 명령 트리 → S.knight.inArena / leaveFromCommand) ──
  function leaveFromCommand(server, p) {
    if (!server || !p) return false
    if (entityDimId(p) !== DIM) return false
    if (!inArena(p)) return false
    var ok = tpBack(server, p)
    if (!ok) {
      tell(p, '§c[강철 기사] 입장했던 자리로 복귀하지 못했습니다.')
      return false
    }
    actionBar(p, '§b[강철 기사] §f입장했던 자리로 복귀했습니다.')
    refreshParticipants(server)
    return true
  }
  function replyText(ctx, t, p) {
    var s = String(t)
    if (p) { tell(p, s); return }
    try { if (ctx && ctx.source) { ctx.source.sendSuccess(Text.of(s), false); return } } catch (e0) {}
    try { if (ctx && ctx.source) { ctx.source.sendSystemMessage(Text.of(s)); return } } catch (e1) {}
  }
  function enterArrive(server, p, diffId) {
    if (!server || !p) return false
    var dd = diffOf(diffId || CUR_DIFF)
    tpToArena(server, p)
    var sp = spawnKnightAtCenterIfNone(server, dd.id)
    var curDiff = diffOf(sp.diff || dd.id)
    tell(p, '§8[강철 기사] §f「강철 성채」 남쪽 입장 지점으로 이동했습니다. §7(r=' + ARENA.r + ' · 난이도 ' + dd.name + ')')
    if (sp.spawned) {
      startFight(server, sp.boss, dd.id)
      tell(p, '§7 · 아레나 중앙에 ' + BOSS_NAME + '가 깨어났습니다. §f[' + curDiff.name + '] 체력 ' + fmtNum(curDiff.hp) + ' · 공격력 ' + curDiff.atk + ' · 방어 ' + curDiff.armor)
      tell(p, '§7 · 도끼를 내려찍은 직후 잠시 멈춥니다 — 그때 등 뒤에서 공격! §7· 퇴장: /rrpg보스 나가기')
    } else if (sp.count > 0) {
      if (!FIGHT && sp.boss) startFight(server, sp.boss, sp.diff || dd.id)
      tell(p, '§7 · 아레나에 이미 ' + BOSS_NAME + '가 있습니다. §f(현재 난이도: ' + curDiff.name + ' · 체력 ' + fmtNum(curDiff.hp) + ')')
      if (sp.diff !== dd.id) tell(p, '§e · 요청한 난이도(' + dd.name + ')와 다릅니다 — 전투 중이 아니면 다시 입장해 난이도를 바꿀 수 있습니다.')
    } else {
      tell(p, '§c · ' + BOSS_NAME + ' 소환에 실패했습니다 — 서버 로그를 확인하세요.')
    }
    refreshParticipants(server)
    return true
  }
  // /rrpg보스 입장 기사 [쉬움|보통|어려움] 공용 경로 (RpgBossSpore 명령 트리 → S.knight.enterFromCommand)
  function enterFromCommand(ctx, server, p, diffId) {
    if (!server || !p) return 0
    var diff = normDiff(diffId || DEFAULT_DIFF)
    CUR_DIFF = diff
    var dd = diffOf(diff)
    COOLDOWN_UNTIL = 0
    if (!inArena(p)) captureEntryPos(p)
    var lv0 = null
    try { lv0 = server.getLevel(DIM) } catch (eLv0) { lv0 = null }
    if (lv0 && arenaReady(server)) {
      var have = arenaKnights(lv0)
      if (have.length > 0 && knightDiffOf(have[0]) !== diff && !anyPlayerInArena(server)) {
        for (var hi = 0; hi < have.length; hi++) { try { have[hi].discard() } catch (eD0) {} }
        if (FIGHT) { FIGHT = null; removeBossbar(server) }
      }
    }
    if (arenaReady(server)) {
      enterArrive(server, p, diff)
      replyText(ctx, '§a[RRPG보스] 「강철 성채」(' + dd.name + ')로 이동했습니다.', p)
      return 1
    }
    queuePendingEnter(p, diff)
    startBuildJob(server, false, 'enter', playerKey(p), diff)
    stepBuild(server)
    replyText(ctx, '§a[RRPG보스] 강철 기사 아레나 「강철 성채」를 생성하는 중입니다… (r=' + ARENA.r + ' · 난이도 ' + dd.name + ' · 약 1초)', p)
    return 1
  }

  // ══════════════════════════════════════════════════════════════
  //  보스바 · 전투 시작 · 틱 · 승리 · 정리
  // ══════════════════════════════════════════════════════════════
  function bossbarStart(server, hpMax) {
    var hpv = Math.max(1, Math.round(Number(hpMax) || 1))
    cmd(server, 'bossbar remove ' + BOSSBAR_ID)
    cmd(server, 'bossbar add ' + BOSSBAR_ID + ' {"text":"' + BOSS_NAME + '  Lv.' + BOSS_LEVEL + '","color":"white"}')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' color white')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' style notched_10')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' max ' + hpv)
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' value ' + hpv)
  }
  function bossbarPlayers(server, names) {
    if (!names || names.length === 0) return
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' players ' + names.join(' '))
  }
  function bossbarUpdate(server) {
    if (!FIGHT) return
    var boss = FIGHT.boss
    var cur = 0, mx = 0
    try { cur = Math.max(0, Math.ceil(Number(boss.getHealth()))) } catch (e0) { cur = 0 }
    try { mx = Math.max(1, Math.round(Number(boss.getMaxHealth()))) } catch (e1) { mx = 0 }
    if (!(mx > 0)) return
    if (mx !== FIGHT.lastBarMax) {
      FIGHT.lastBarMax = mx
      cmd(server, 'bossbar set ' + BOSSBAR_ID + ' max ' + mx)
    }
    if (cur !== FIGHT.lastBarVal) {
      FIGHT.lastBarVal = cur
      cmd(server, 'bossbar set ' + BOSSBAR_ID + ' value ' + cur)
    }
  }
  function removeBossbar(server) {
    cmd(server, 'bossbar remove ' + BOSSBAR_ID)
  }
  function refreshParticipants(server) {
    if (!FIGHT) return []
    var list = arenaPlayers(server, 4)
    var map = {}
    var names = []
    for (var i = 0; i < list.length; i++) {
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
      FIGHT.emptyTicks += 5
      if (FIGHT.emptyTicks >= B.emptyEndTicks) endFight(server, FIGHT.deaths > 0 ? 'wipe' : 'leave')
    } else {
      FIGHT.emptyTicks = 0
    }
    return list
  }
  function enforceTarget(boss) {
    if (!boss) return
    var tgt = null
    try { tgt = boss.getTarget() } catch (e0) { tgt = null }
    var ok = false
    if (tgt && isPlayerLike(tgt) && alive(tgt) && entityDimId(tgt) === DIM && dist2(tgt.x, tgt.z, ARENA.x, ARENA.z) <= (ARENA.r + 2) * (ARENA.r + 2)) ok = true
    if (ok) return
    var best = null, bd = 1e18
    var party = FIGHT ? FIGHT.participants : null
    if (party) {
      for (var k in party) {
        if (!party.hasOwnProperty(k)) continue
        var p = party[k]
        if (!p || !alive(p) || entityDimId(p) !== DIM) continue
        var d = dist2(p.x, p.z, boss.x, boss.z)
        if (d < bd) { bd = d; best = p }
      }
    }
    try { boss.setTarget(best) } catch (e1) {}
  }
  // ── 커스텀 패턴: 차징 후 360° 회전 베기 (원본 ATTACK_THRICE 모션 재사용 · 2026-12-30) ──────────
  //   · 원작 AnimationFWNAttackAI 의 ATTACK_THRICE 판정 = tick 24 · r 5.2 (range+0.2) · 각도 검사 없음 = 360°.
  //     모션의 0~23틱이 회전 전 예비(차징 1.2초) — 그 구간을 클라 WroughtnautFxHook 이 정확한 5.2 원 칸으로 점등하고
  //     24틱 착탄에 맞춰 섬광이 들어온다. (계획서의 30틱은 원작 모션 실측 판정 틱 24 에 맞춰 24틱으로 확정)
  //   · 발동 조건: 전투 중 · 전투 시작 4초 유예 후 · 보스 유휴(getAnimation == NO_ANIMATION) · 대상 8블록 이내.
  //   · 쿨타임: 기본 12초(240틱) · 보스 체력 50% 이하 8초(160틱).
  //   · 2026-12-31 난이도별 발동 시간 단축 — 쉬움 ×1.00(현행) · 보통 ×0.85 · 어려움 ×0.72 (PATTERN_TIME_SCALE · 최소 60틱 하한)
  //   · 합성음 0 — 원작 AnimationFWNAttackAI 가 ATTACK_THRICE(1·20·24틱)에서 재생하는 whoosh/grunt 사운드만 난다.
  var SPIN = {
    chargeTicks: 24,          // 판정 직전 예비 = ATTACK_THRICE 24틱 (1.2초)
    range: 8.0,               // 대상과의 거리(블록) — 이 안일 때만 발동
    cooldownTicks: 240,       // 12초 (쉬움 기준 — 보통 ×0.85 · 어려움 ×0.72 는 scalePatternTicks)
    rageCooldownTicks: 160,   // 체력 50% 이하 8초 (쉬움 기준)
    rageHpRatio: 0.5,
    graceTicks: 80            // 전투 시작 4초 유예 (쉬움 기준)
  }
  // ── 난이도별 패턴 발동 시간 단축 (2026-12-31) ──────────────────────────────
  //   형락님 "보통이랑 어려움은 패턴 발동시간 조금씩 더빠르게해"
  //   · 쉬움 = ×1.00 (100% 현행 유지 — 원작 AI · SPIN · 기존 4패턴 그대로)
  //   · 보통 = ×0.85 (−15%) · 어려움 = ×0.72 (−28%)
  //   · 적용 대상: SPIN 쿨타임(240/160틱) · KN-1~4 쿨타임(MOTIONS 표) · 전투 시작 유예(80틱) ·
  //     첫 SPIN 대기(80틱 → 보통 68 · 어려움 60(하한)) · 유휴 틱당 전용 모션 확률(0.22 → 보통 0.26 · 어려움 0.30)
  //   · 무변경: KN-1~4 모션 duration(72/84/96/58틱) · 판정 틱 · 키프레임/리본/장판 — 클라
  //     WroughtnautPatterns · WroughtnautTrail · WroughtnautKeyframes 와 1:1 싱크라서 손대지 않는다.
  //   · 원작 Mowzie AI 자체 공격 틱도 무변경(모드 소스 미수정).
  //   · 최소 하한 PATTERN_MIN_TICKS(60틱 = 3초) — 너무 몰려 불합리해지지 않게.
  var PATTERN_TIME_SCALE = { easy: 1.0, normal: 0.85, hard: 0.72 }
  var PATTERN_MIN_TICKS = 60
  var KN_MOTION_CHANCE_BY_DIFF = { easy: 0.22, normal: 0.26, hard: 0.30 }
  function patternTimeScale(diff) {
    var s = Number(PATTERN_TIME_SCALE[diff])
    return (s > 0 && s <= 1) ? s : 1.0
  }
  // 틱 수를 난이도 배율로 환산 (쉬움 이하 · 미지 값은 원본 그대로 · 최소 하한 60틱)
  function scalePatternTicks(diff, ticks) {
    var n = Number(ticks) || 0
    if (n <= 0) return 0
    var s = patternTimeScale(diff)
    if (s >= 1) return n
    var v = Math.round(n * s)
    if (v < PATTERN_MIN_TICKS) v = Math.min(n, PATTERN_MIN_TICKS)
    return v
  }
  function motionChanceOf(diff) {
    var c = Number(KN_MOTION_CHANCE_BY_DIFF[diff])
    return (c > 0) ? c : KN_MOTION_CHANCE
  }
  var WROUGHTNAUT_CLS = null
  var ANIM_HANDLER_CLS = null
  function wroughtnautClass() {
    if (WROUGHTNAUT_CLS) return WROUGHTNAUT_CLS
    try { WROUGHTNAUT_CLS = Java.loadClass('com.bobmowzie.mowziesmobs.server.entity.wroughtnaut.EntityWroughtnaut') } catch (e0) { WROUGHTNAUT_CLS = null }
    return WROUGHTNAUT_CLS
  }
  function animHandlerInst() {
    if (ANIM_HANDLER_CLS) return ANIM_HANDLER_CLS
    try {
      var c = Java.loadClass('com.ilexiconn.llibrary.server.animation.AnimationHandler')
      if (c) ANIM_HANDLER_CLS = c.INSTANCE || null
    } catch (e1) { ANIM_HANDLER_CLS = null }
    return ANIM_HANDLER_CLS
  }
  // 보스가 유휴 상태인가 — 원작은 getAnimation() == NO_ANIMATION 일 때만 다음 공격을 시작한다.
  function isKnightIdle(boss) {
    try {
      var a = boss.getAnimation()
      if (!a) return true
      var dur = Number(a.getDuration())
      return !(dur > 0)
    } catch (e0) { return false }
  }
  function spinCooldownFor(boss, diff) {
    var ratio = 1
    try { ratio = Number(boss.getHealth()) / Number(boss.getMaxHealth()) } catch (e0) { ratio = 1 }
    if (!isFinite(ratio)) ratio = 1
    var base = (ratio <= SPIN.rageHpRatio) ? SPIN.rageCooldownTicks : SPIN.cooldownTicks
    var dk = diff || (FIGHT ? FIGHT.diff : 'easy')
    // 쉬움 240/160 그대로 · 보통 204/136 · 어려움 173/115 (틱)
    return scalePatternTicks(dk, base)
  }
  // 차징 후 360° 회전 베기 발동 — 원본 ATTACK_THRICE 애니메이션을 AnimationHandler 로 보낸다.
  function fireChargedSpin(server) {
    if (!FIGHT) return false
    var f = FIGHT
    var boss = f.boss
    if (!boss) return false
    if (TICK - f.startTick < scalePatternTicks(f.diff, SPIN.graceTicks)) return false
    if (TICK < f.spinReady) return false
    if (!isKnightIdle(boss)) return false
    var tgt = null
    try { tgt = boss.getTarget() } catch (e0) { tgt = null }
    if (!tgt || !alive(tgt) || entityDimId(tgt) !== DIM) return false
    var d = Math.sqrt(dist2(boss.x, boss.z, tgt.x, tgt.z))
    if (!(d <= SPIN.range)) return false
    var W = wroughtnautClass()
    var AH = animHandlerInst()
    if (!W || !AH || typeof AH.sendAnimationMessage !== 'function') return false
    var anim = W.ATTACK_THRICE_ANIMATION
    if (!anim) return false
    try {
      AH.sendAnimationMessage(boss, anim)
    } catch (e1) { warnOnce('spin_anim', e1); return false }
    f.spinReady = TICK + spinCooldownFor(boss, f.diff)
    f.spinCount = (f.spinCount || 0) + 1
    return true
  }
  // ══════════════════════════════════════════════════════════════
  //  전용 모션 4종 (2026-12-31) — 보통·어려움 전용 · 쉬움(easy)은 0% 발동(현행 보존)
  //   KN-1 강철 돌진 베기(72틱 · 1×12 직선 12칸) · KN-2 도약 내려찍기(84틱 · 3×3 9칸)
  //   KN-3 2연속 360° 회전 베기(96틱 · r5.2 원 89칸 ×2) · KN-4 전진 2연 횡베기(58틱 · 바닥 장판 0 · 서버 부채꼴 판정)
  //   · 모션 = 원작 LLibrary Animation 을 확장(getAnimations() 에 4종 추가)해 서버가 AnimationHandler 로 직접 보낸다.
  //     원작 AI Gol 은 자기 Animation 상수일 때만 canUse → 전용 모션 재생 중 원작 AI 는 자동 정지하고,
  //     판정·이동·사운드·약점 창은 이 스케줄러가 소유한다. 반드시 종료 틱에 NO_ANIMATION(WroughtnautBridge.stop) 을 보낸다.
  //   · 시각 1:1 피격 칸 장판은 클라 WroughtnautFxHook/WroughtnautPatterns 가 같은 duration·틱으로 자동 표시.
  //   · 사운드 = Mowzie 원본 사운드 이벤트만(mowziesmobs:wroughtnaut.* · 합성음 0).
  //   · 약점 창 = 원작 vulnerable 필드(WroughtnautBridge.setVulnerable) → 원작 hurt() 의 '정면 220° 무효 · 등 뒤 140° 피해' 재사용.
  // ══════════════════════════════════════════════════════════════
  //   · 쿨타임 표는 '기준(원래) 틱' — 실제 발동 쿨은 motionCooldownOf 가 난이도 배율(2026-12-31)로 환산한다.
  //     보통 ×0.85 → KN-1 170/136 · KN-4 136/136 · 어려움 ×0.72 → KN-1 115/86 · KN-2 202/158 · KN-3 230/173 · KN-4 115/115 (틱)
  var MOTIONS = {
    rush: { id: 0, name: 'KN-1 강철 돌진', duration: 72, minRange: 6.0, maxRange: 14.0,
      cooldownTicks: { easy: 0, normal: 200, hard: 160 }, rageCooldownTicks: { easy: 0, normal: 160, hard: 120 } },
    leap: { id: 1, name: 'KN-2 도약 내려찍기', duration: 84, minRange: 6.0, maxRange: 16.0,
      cooldownTicks: { easy: 0, normal: 0, hard: 280 }, rageCooldownTicks: { easy: 0, normal: 0, hard: 220 } },
    cyclone: { id: 2, name: 'KN-3 2연속 회전', duration: 96, minRange: 0.0, maxRange: 6.0,
      cooldownTicks: { easy: 0, normal: 0, hard: 320 }, rageCooldownTicks: { easy: 0, normal: 0, hard: 240 } },
    twin: { id: 3, name: 'KN-4 2연 횡베기', duration: 58, minRange: 0.0, maxRange: 5.5,
      cooldownTicks: { easy: 0, normal: 160, hard: 160 }, rageCooldownTicks: { easy: 0, normal: 160, hard: 160 } }
  }
  // 난이도별 허용 — 쉬움 = 전부 false(현행 원작 AI + 기존 4패턴만), 보통 = KN-1·KN-4, 어려움 = +KN-2·KN-3
  var MOTION_DIFF = {
    easy: { rush: false, leap: false, cyclone: false, twin: false },
    normal: { rush: true, leap: false, cyclone: false, twin: true },
    hard: { rush: true, leap: true, cyclone: true, twin: true }
  }
  var MOTION_KEYS = ['rush', 'leap', 'cyclone', 'twin']
  var KN_GRACE_TICKS = 80           // 전투 시작 4초 유예
  var KN_MOTION_CHANCE = 0.22       // 유휴 틱마다 전용 모션 시작 확률(원작 AI 패턴과 번갈아 나오게)
  var KN_DASH_LEN = 12              // KN-1 돌진 칸 수
  var KN_ARENA_EDGE = 2.0           // 아레나 성벽(r=52) 안쪽 여유
  var KN_LEAP_HALF = 1.5            // KN-2 도약 3×3 반폭 (클라 WroughtnautPatterns.LEAP_HALF 와 동일)
  var KN_LEAP_EDGE = 1.0            // KN-2 잠금 앵커 중심을 성벽(r=52) 안쪽 r−1 로 클램프하는 여유
  var KN_BRIDGE_TRIED = false
  var KN_BRIDGE = null
  function knightBridge() {
    if (KN_BRIDGE_TRIED) return KN_BRIDGE
    KN_BRIDGE_TRIED = true
    try { KN_BRIDGE = Java.loadClass('com.raks.mobs.compat.WroughtnautBridge') } catch (e0) { KN_BRIDGE = null }
    return KN_BRIDGE
  }
  function motionBridgePlay(boss, id) {
    var bk = knightBridge()
    if (!bk) return false
    try { return !!bk.play(boss, id) } catch (e) { warnOnce('motion_play', e); return false }
  }
  function motionBridgeStop(boss) {
    var bk = knightBridge()
    if (!bk) return false
    try { return !!bk.stop(boss) } catch (e) { warnOnce('motion_stop', e); return false }
  }
  function motionBridgeVuln(boss, v) {
    var bk = knightBridge()
    if (!bk) return false
    try { return !!bk.setVulnerable(boss, !!v) } catch (e) { warnOnce('motion_vuln', e); return false }
  }
  // KN-2 잠금 앵커(anchorX/Y/Z) S2C — 클라 예고 장판이 서버 착탄 3×3 과 같은 앵커를 쓰게 한다(2027-01-01)
  function motionBridgeAnchor(boss, ax, ay, az) {
    var bk = knightBridge()
    if (!bk) return false
    try { return !!bk.anchor(boss, Number(ax), Number(ay), Number(az)) } catch (e) { warnOnce('motion_anchor', e); return false }
  }
  function motionEnabled(diff, key) {
    var t = MOTION_DIFF[diff]
    return !!(t && t[key])
  }
  function motionCooldownOf(diff, boss, key) {
    var def = MOTIONS[key]
    if (!def) return 0
    var ratio = 1
    try { ratio = Number(boss.getHealth()) / Number(boss.getMaxHealth()) } catch (e) { ratio = 1 }
    if (!isFinite(ratio)) ratio = 1
    var tbl = (ratio <= 0.5) ? def.rageCooldownTicks : def.cooldownTicks
    var v = Number(tbl[diff] || 0)
    if (!(v > 0)) return 0
    // 난이도별 발동 시간 배율 (2026-12-31): 쉬움 ×1.0 · 보통 ×0.85 · 어려움 ×0.72 · 최소 하한 60틱
    return scalePatternTicks(diff, v)
  }
  // 강철 기사 원본 사운드 이벤트(합성음 0)
  function knightSound(server, id, vol, pitch, x, y, z) {
    if (!server) return
    var px = Math.round(Number(x)), py = Math.round(Number(y)), pz = Math.round(Number(z))
    if (!isFinite(px) || !isFinite(py) || !isFinite(pz)) { px = ARENA.x; py = ARENA.y + 1; pz = ARENA.z }
    try {
      cmd(server, 'execute in ' + DIM + ' run playsound mowziesmobs:wroughtnaut.' + id + ' master @a[x=' + px + ',y=' + py + ',z=' + pz + ',distance=64] ' + px + ' ' + py + ' ' + pz + ' ' + vol + ' ' + pitch)
    } catch (e) {}
  }
  function knightAtk(boss) {
    var v = attrValue(boss, 'ATTACK_DAMAGE')
    if (!(v > 0)) v = 1
    return v
  }
  function knightHit(server, boss, p, amount, kbx, kbz, kbStr) {
    if (!p || !alive(p)) return false
    try { if (typeof p.isCreative === 'function' && p.isCreative()) return false } catch (e0) {}
    var amt = Number(amount)
    if (!(amt > 0)) return false
    var hit = false
    try {
      if (typeof p.hurt === 'function') {
        var src = p.damageSources().mobAttack(boss)
        hit = !!p.hurt(src, amt)
      }
    } catch (e1) { hit = false }
    if (hit && kbStr > 0) {
      try { p.push(kbx * kbStr, 0.35, kbz * kbStr) } catch (e2) {}
    }
    return hit
  }
  // 보스 위치 스냅(서버 전용 — 돌진·도약 이동). y 는 유지.
  function knightSetPos(boss, x, y, z) {
    try { boss.setPos(x, y, z); return true } catch (e0) {}
    try { boss.moveTo(x, y, z, boss.getYRot(), boss.getXRot()); return true } catch (e1) {}
    return false
  }
  function knightSetYaw(boss, yawDeg) {
    try { boss.setYRot(yawDeg) } catch (e0) {}
    try { boss.setYHeadRot(yawDeg) } catch (e1) {}
    try { boss.yBodyRot = yawDeg } catch (e2) {}
  }
  // 점 (x,z) 기준으로 가장 가까운 4방향 격자 축(전·후·좌·우) — 1×N 직선이 정확히 블록 한 줄이 되게 스냅
  function snapCardinal(dx, dz) {
    if (Math.abs(dx) >= Math.abs(dz)) return { x: dx >= 0 ? 1 : -1, z: 0 }
    return { x: 0, z: dz >= 0 ? 1 : -1 }
  }
  function yawOfDir(dx, dz) {
    // MC yaw: 전방 = (-sin yaw, cos yaw)
    return Math.atan2(-dx, dz) * 180.0 / Math.PI
  }
  // KN-1 돌진 12칸이 아레나 안(r-여유)에 전부 들어가는지 — 출발 칸 중심 기준
  function rushSpaceOk(boss, tgt) {
    var dx = Number(tgt.x) - Number(boss.x), dz = Number(tgt.z) - Number(boss.z)
    var ax = snapCardinal(dx, dz)
    var ix = Math.floor(Number(boss.x)), iz = Math.floor(Number(boss.z))
    var lim = ARENA.r - KN_ARENA_EDGE
    var lim2 = lim * lim
    for (var k = 1; k <= KN_DASH_LEN; k++) {
      var cx = ix + 0.5 + ax.x * k, cz = iz + 0.5 + ax.z * k
      var ddx = cx - ARENA.x, ddz = cz - ARENA.z
      if (ddx * ddx + ddz * ddz > lim2) return false
    }
    return true
  }
  // KN-2 불변 앵커 — 발동 순간 대상 좌표를 1×1 셀(중심 cx/cz)로 스냅하고 아레나 경계(r−KN_LEAP_EDGE)로 클램프.
  //   이후 예고 장판(S2C 앵커) · 보스 도약 목표 · 착탄 3×3 판정은 모두 이 값만 참조한다(대상 변경·사망·이탈에도 불변).
  function leapAnchorCell(tx, tz) {
    var ix = Math.floor(Number(tx)), iz = Math.floor(Number(tz))
    if (!isFinite(ix) || !isFinite(iz)) { ix = Math.floor(ARENA.x); iz = Math.floor(ARENA.z) }
    var lim = ARENA.r - KN_LEAP_EDGE
    var lim2 = lim * lim
    var cx = ix + 0.5, cz = iz + 0.5
    var dx = cx - ARENA.x, dz = cz - ARENA.z
    var d2 = dx * dx + dz * dz
    if (d2 > lim2) {
      var d = Math.sqrt(d2)
      if (d < 1e-6) { cx = ARENA.x; cz = ARENA.z } else { cx = ARENA.x + dx / d * lim; cz = ARENA.z + dz / d * lim }
      ix = Math.floor(cx); iz = Math.floor(cz)
      var cix = Math.floor(ARENA.x), ciz = Math.floor(ARENA.z)
      var k
      for (k = 0; k < 8; k++) {
        cx = ix + 0.5; cz = iz + 0.5
        var ex = cx - ARENA.x, ez = cz - ARENA.z
        if (ex * ex + ez * ez <= lim2 + 1e-9) break
        if (ix !== cix) ix += (ix > cix ? -1 : 1)
        if (iz !== ciz) iz += (iz > ciz ? -1 : 1)
      }
    }
    return { ix: ix, iz: iz, cx: ix + 0.5, cz: iz + 0.5 }
  }
  function leapSpaceOk(boss, tgt) {
    var cell = leapAnchorCell(tgt.x, tgt.z)
    var lim = ARENA.r - KN_LEAP_EDGE
    var dx = cell.cx - ARENA.x, dz = cell.cz - ARENA.z
    return (dx * dx + dz * dz) <= lim * lim + 1e-9
  }
  // ── 발동 판정 — 유휴·거리·쿨·난이도 확인 후 후보 중 하나를 무작위로 시작 ──
  function tryStartMotion(server, f) {
    if (!f || f.motion) return false
    if (!f.diff || f.diff === 'easy') return false
    if (TICK - f.startTick < scalePatternTicks(f.diff, KN_GRACE_TICKS)) return false
    var boss = f.boss
    if (!boss) return false
    if (!isKnightIdle(boss)) return false
    var tgt = null
    try { tgt = boss.getTarget() } catch (e0) { tgt = null }
    if (!tgt || !alive(tgt) || entityDimId(tgt) !== DIM) return false
    var d = Math.sqrt(dist2(boss.x, boss.z, tgt.x, tgt.z))
    var cds = f.motionCooldowns
    if (!cds) { cds = { rush: 0, leap: 0, cyclone: 0, twin: 0 }; f.motionCooldowns = cds }
    var cand = []
    var i, k, def
    for (i = 0; i < MOTION_KEYS.length; i++) {
      k = MOTION_KEYS[i]
      if (!motionEnabled(f.diff, k)) continue
      if (TICK < Number(cds[k] || 0)) continue
      def = MOTIONS[k]
      if (d < def.minRange || d > def.maxRange) continue
      if (k === 'rush' && !rushSpaceOk(boss, tgt)) continue
      if (k === 'leap' && !leapSpaceOk(boss, tgt)) continue
      cand.push(k)
    }
    if (cand.length === 0) return false
    if (Math.random() > motionChanceOf(f.diff)) return false
    var pick = cand[Math.floor(Math.random() * cand.length)]
    return startKnightMotion(server, f, pick, tgt)
  }
  function startKnightMotion(server, f, key, tgt) {
    var def = MOTIONS[key]
    var boss = f.boss
    if (!def || !boss) return false
    var m = { key: key, id: def.id, startTick: TICK, duration: def.duration, hitSet: {}, data: {} }
    var data = m.data
    if (key === 'rush') {
      var dx = Number(tgt.x) - Number(boss.x), dz = Number(tgt.z) - Number(boss.z)
      var ax = snapCardinal(dx, dz)
      data.ix = Math.floor(Number(boss.x))
      data.iz = Math.floor(Number(boss.z))
      data.ax = ax.x
      data.az = ax.z
      data.y = Number(boss.y)
      data.cx = data.ix + 0.5
      data.cz = data.iz + 0.5
      knightSetPos(boss, data.cx, data.y, data.cz)
      knightSetYaw(boss, yawOfDir(ax.x, ax.z))
    } else if (key === 'leap') {
      // ── KN-2 단일 불변 앵커 잠금 (2027-01-01) ──
      //   발동 시작 시점의 대상 플레이어 좌표를 셀 중심으로 스냅 + 아레나 경계 클램프 후 고정한다.
      //   예고 장판(anchor S2C) · 보스 도약 목표 · 착탄 3×3 판정 모두 이 잠금 값만 참조한다.
      var lc = leapAnchorCell(Number(tgt.x), Number(tgt.z))
      data.ix = lc.ix
      data.iz = lc.iz
      data.anchorX = lc.cx
      data.anchorY = Number(boss.y)
      data.anchorZ = lc.cz
      data.anchorLocked = true
      data.cx = data.anchorX
      data.cz = data.anchorZ
      data.x0 = Number(boss.x)
      data.y0 = data.anchorY
      data.z0 = Number(boss.z)
      data.yaw = yawOfDir(data.anchorX - data.x0, data.anchorZ - data.z0)
      knightSetYaw(boss, data.yaw)
    } else if (key === 'cyclone') {
      data.cx = Number(boss.x)
      data.cz = Number(boss.z)
      knightSetYaw(boss, yawOfDir(Number(tgt.x) - Number(boss.x), Number(tgt.z) - Number(boss.z)))
    } else if (key === 'twin') {
      data.cx = Number(boss.x)
      data.cz = Number(boss.z)
      data.yaw = yawOfDir(Number(tgt.x) - Number(boss.x), Number(tgt.z) - Number(boss.z))
      knightSetYaw(boss, data.yaw)
    }
    if (key === 'leap' && data.anchorLocked) motionBridgeAnchor(boss, data.anchorX, data.anchorY, data.anchorZ)
    if (!motionBridgePlay(boss, def.id)) return false
    f.motion = m
    var cd = motionCooldownOf(f.diff, boss, key)
    f.motionCooldowns[key] = TICK + cd
    if (!f.motionCounts) f.motionCounts = { rush: 0, leap: 0, cyclone: 0, twin: 0 }
    f.motionCounts[key] = Number(f.motionCounts[key] || 0) + 1
    tickKnightMotion(server, f)
    return true
  }
  // 부채꼴 판정 — 보스 yaw 전방 ±halfDeg · r 이내 (KN-4 횡베기 · 장판 없음)
  function fanPlayers(server, boss, cx, cz, yawDeg, range, halfDeg) {
    var out = []
    var list = arenaPlayers(server, 2)
    var rad = yawDeg * Math.PI / 180.0
    var fx = -Math.sin(rad), fz = Math.cos(rad)
    var half = halfDeg * Math.PI / 180.0
    for (var i = 0; i < list.length; i++) {
      var p = list[i]
      if (!p || !alive(p)) continue
      var dx = Number(p.x) - cx, dz = Number(p.z) - cz
      var d2 = dx * dx + dz * dz
      if (d2 > range * range + 1e-6) continue
      if (d2 < 1e-6) { out.push(p); continue }
      var d = Math.sqrt(d2)
      var dot = (dx * fx + dz * fz) / d
      var ang = Math.acos(Math.max(-1, Math.min(1, dot)))
      if (ang <= half + 1e-6) out.push(p)
    }
    return out
  }
  // 정확히 그 블록 칸(ix, iz)에 서 있는 플레이어 — 1:1 칸 판정 (KN-1 돌진: 플레이어 위치의 floor 셀)
  function cellPlayers(server, rx, rz) {
    var out = []
    var list = arenaPlayers(server, 2)
    for (var i = 0; i < list.length; i++) {
      var p = list[i]
      if (!p || !alive(p)) continue
      if (Math.floor(Number(p.x)) === rx && Math.floor(Number(p.z)) === rz) out.push(p)
    }
    return out
  }
  function circlePlayers(server, cx, cz, radius) {
    var out = []
    var list = arenaPlayers(server, 2)
    var r2 = radius * radius + 1e-6
    for (var i = 0; i < list.length; i++) {
      var p = list[i]
      if (!p || !alive(p)) continue
      if (dist2(p.x, p.z, cx, cz) <= r2) out.push(p)
    }
    return out
  }
  // ── 전용 모션 틱 처리 — t = 현재 틱 − 시작 틱 (0부터 duration-1 까지) ──
  function tickKnightMotion(server, f) {
    if (!f || !f.motion) return
    var boss = f.boss
    if (!boss) { f.motion = null; return }
    var m = f.motion
    var t = TICK - m.startTick
    var d = m.data
    var atk, i, list, p, kbx, kbz
    if (m.key === 'rush') {
      atk = knightAtk(boss)
      if (t === 0) { knightSetPos(boss, d.cx, d.y, d.cz); knightSound(server, 'pre_swing2', 1.0, 1.0, d.cx, d.y + 3, d.cz) }
      if (t === 6) knightSound(server, 'creak', 0.9, 0.9, d.cx, d.y + 3, d.cz)
      if (t === 17) knightSound(server, 'grunt2', 1.0, 1.0, d.cx, d.y + 3, d.cz)
      if (t >= 20 && t <= 31) {
        var step = t - 20 + 1
        var nx = d.cx + d.ax * step, nz = d.cz + d.az * step
        knightSetPos(boss, nx, d.y, nz)
        if (t === 20) knightSound(server, 'whoosh', 1.0, 1.0, nx, d.y + 2, nz)
        if (t === 26) knightSound(server, 'swing1', 1.0, 1.0, nx, d.y + 2, nz)
        if (t === 31) knightSound(server, 'step', 0.9, 1.0, nx, d.y + 1, nz)
        list = cellPlayers(server, Math.floor(nx), Math.floor(nz))
        for (i = 0; i < list.length; i++) {
          p = list[i]
          if (m.hitSet[playerKey(p)]) continue
          m.hitSet[playerKey(p)] = true
          knightHit(server, boss, p, atk * 1.0, d.ax, d.az, 0.9)
        }
      }
      if (t === 34) knightSound(server, 'step', 0.9, 1.05, boss.x, d.y + 1, boss.z)
      if (t === 36) { motionBridgeVuln(boss, true); knightSound(server, 'axe_land', 0.9, 1.0, boss.x, d.y + 2, boss.z) }
      if (t === 46) knightSound(server, 'pull1', 0.8, 1.0, boss.x, d.y + 3, boss.z)
      if (t === 55) knightSound(server, 'release2', 0.8, 1.0, boss.x, d.y + 3, boss.z)
      if (t === 60) motionBridgeVuln(boss, false)
      if (t >= m.duration - 1) { motionBridgeVuln(boss, false); motionBridgeStop(boss); f.motion = null }
      return
    }
    if (m.key === 'leap') {
      atk = knightAtk(boss)
      // ── KN-2 잠금 앵커 전용 참조 (2027-01-01) ──
      //   시작 순간 고정한 lkX/lkY/lkZ · 셀(lkIx/lkIz) 만 쓴다. 이후 getTarget() 을 다시 읽지 않으므로
      //   대상이 죽거나 로그아웃·이탈하거나 다른 플레이어가 어그로를 끌어도 장판·도약 목표·착탄 판정은 절대 튀지 않는다.
      var lkX = Number(d.anchorX), lkY = Number(d.anchorY), lkZ = Number(d.anchorZ)
      var lkIx = Number(d.ix), lkIz = Number(d.iz)
      if (!isFinite(lkX) || !isFinite(lkZ)) { lkX = Number(d.cx); lkZ = Number(d.cz); lkIx = Math.floor(lkX); lkIz = Math.floor(lkZ) }
      if (!isFinite(lkY)) lkY = Number(d.y0)
      if (t === 0) knightSound(server, 'shout2', 1.0, 1.0, d.x0, lkY + 3, d.z0)
      if (t === 8) knightSound(server, 'creak', 0.9, 0.9, d.x0, lkY + 3, d.z0)
      if (t === 18) knightSound(server, 'grunt1', 1.0, 1.0, d.x0, lkY + 3, d.z0)
      if (t === 22) knightSound(server, 'whoosh', 1.0, 0.9, d.x0, lkY + 3, d.z0)
      if (t >= 22 && t <= 37) {
        var u = (t - 22) / 15.0
        var hx = d.x0 + (lkX - d.x0) * u
        var hz = d.z0 + (lkZ - d.z0) * u
        var hy = lkY + 7.0 * Math.sin(Math.PI * u)
        knightSetPos(boss, hx, hy, hz)
      }
      if (t >= 38 && t <= 41) {
        var u2 = (t - 37) / 4.0
        knightSetPos(boss, lkX, lkY + 7.0 * (1.0 - u2) * 0.55, lkZ)
      }
      if (t === 40) knightSound(server, 'swing2', 1.0, 1.0, lkX, lkY + 4, lkZ)
      if (t === 42) {
        knightSetPos(boss, lkX, lkY, lkZ)
        knightSound(server, 'axe_land', 1.1, 0.95, lkX, lkY + 1, lkZ)
        knightSound(server, 'step', 1.0, 0.9, lkX, lkY + 1, lkZ)
        list = arenaPlayers(server, 2)
        for (i = 0; i < list.length; i++) {
          p = list[i]
          if (!p || !alive(p)) continue
          var pix = Math.floor(Number(p.x)), piz = Math.floor(Number(p.z))
          if (pix < lkIx - 1 || pix > lkIx + 1 || piz < lkIz - 1 || piz > lkIz + 1) continue
          kbx = Number(p.x) - lkX; kbz = Number(p.z) - lkZ
          var kl = Math.sqrt(kbx * kbx + kbz * kbz)
          if (kl < 0.05) { kbx = 0; kbz = 1; kl = 1 } else { kbx /= kl; kbz /= kl }
          if (knightHit(server, boss, p, atk * 1.5, kbx, kbz, 1.4)) m.hitSet[playerKey(p)] = true
          else m.hitSet[playerKey(p)] = true
        }
      }
      if (t === 45) motionBridgeVuln(boss, true)
      if (t === 58) knightSound(server, 'pull1', 0.8, 1.0, lkX, lkY + 3, lkZ)
      if (t === 68) knightSound(server, 'release2', 0.8, 1.0, lkX, lkY + 3, lkZ)
      if (t >= m.duration - 1) { motionBridgeVuln(boss, false); motionBridgeStop(boss); f.motion = null }
      return
    }
    if (m.key === 'cyclone') {
      atk = knightAtk(boss)
      if (t === 0) knightSound(server, 'pre_swing3', 1.0, 1.0, d.cx, (Number(boss.y) + 2.5), d.cz)
      if (t === 16) knightSound(server, 'whoosh', 0.9, 0.95, d.cx, (Number(boss.y) + 2.5), d.cz)
      if (t === 24) {
        knightSound(server, 'grunt3', 1.0, 1.0, d.cx, (Number(boss.y) + 2.5), d.cz)
        knightSound(server, 'swing1', 1.0, 1.0, d.cx, (Number(boss.y) + 2.5), d.cz)
        list = circlePlayers(server, d.cx, d.cz, 5.2)
        for (i = 0; i < list.length; i++) {
          p = list[i]
          kbx = Number(p.x) - d.cx; kbz = Number(p.z) - d.cz
          var l1 = Math.sqrt(kbx * kbx + kbz * kbz)
          if (l1 < 0.05) { kbx = 0; kbz = 1; l1 = 1 } else { kbx /= l1; kbz /= l1 }
          knightHit(server, boss, p, atk * 1.0, kbx, kbz, 0.9)
        }
      }
      if (t === 30) knightSound(server, 'creak', 0.9, 0.95, d.cx, (Number(boss.y) + 2.5), d.cz)
      if (t === 46) knightSound(server, 'whoosh', 1.0, 0.9, d.cx, (Number(boss.y) + 2.5), d.cz)
      if (t === 52) {
        knightSound(server, 'grunt1', 1.0, 1.0, d.cx, (Number(boss.y) + 2.5), d.cz)
        knightSound(server, 'swing3', 1.0, 1.0, d.cx, (Number(boss.y) + 2.5), d.cz)
        list = circlePlayers(server, d.cx, d.cz, 5.2)
        for (i = 0; i < list.length; i++) {
          p = list[i]
          kbx = Number(p.x) - d.cx; kbz = Number(p.z) - d.cz
          var l2 = Math.sqrt(kbx * kbx + kbz * kbz)
          if (l2 < 0.05) { kbx = 0; kbz = 1; l2 = 1 } else { kbx /= l2; kbz /= l2 }
          knightHit(server, boss, p, atk * 1.15, kbx, kbz, 1.15)
        }
      }
      if (t === 58) knightSound(server, 'step', 0.9, 1.0, d.cx, (Number(boss.y) + 2.5), d.cz)
      if (t === 66) { motionBridgeVuln(boss, true); knightSound(server, 'pull2', 0.8, 1.0, d.cx, (Number(boss.y) + 2.5), d.cz) }
      if (t === 80) knightSound(server, 'release2', 0.8, 1.0, d.cx, (Number(boss.y) + 2.5), d.cz)
      if (t === 90) motionBridgeVuln(boss, false)
      if (t >= m.duration - 1) { motionBridgeVuln(boss, false); motionBridgeStop(boss); f.motion = null }
      return
    }
    if (m.key === 'twin') {
      atk = knightAtk(boss)
      if (t === 0) knightSound(server, 'pre_swing1', 1.0, 1.0, boss.x, (Number(boss.y) + 2.5), boss.z)
      if (t === 10) knightSound(server, 'creak', 0.9, 1.0, boss.x, (Number(boss.y) + 2.5), boss.z)
      if (t === 14) {
        knightSound(server, 'whoosh', 0.9, 1.0, boss.x, (Number(boss.y) + 2.5), boss.z)
        // 1블록 스텝 — 전방(보스 yaw)으로 1칸, 아레나 안(r-여유)일 때만
        var sfx = -Math.sin(d.yaw * Math.PI / 180.0), sfz = Math.cos(d.yaw * Math.PI / 180.0)
        var sx = Number(boss.x) + sfx, sz = Number(boss.z) + sfz
        var sdx = sx - ARENA.x, sdz = sz - ARENA.z
        var slim = ARENA.r - KN_ARENA_EDGE
        if (sdx * sdx + sdz * sdz <= slim * slim) knightSetPos(boss, sx, Number(boss.y), sz)
      }
      if (t === 20) {
        knightSound(server, 'swing1', 1.0, 1.0, boss.x, (Number(boss.y) + 2.5), boss.z)
        list = fanPlayers(server, boss, Number(boss.x), Number(boss.z), d.yaw, 5.0, 70.0)
        for (i = 0; i < list.length; i++) {
          p = list[i]
          var fx = -Math.sin(d.yaw * Math.PI / 180.0), fz = Math.cos(d.yaw * Math.PI / 180.0)
          if (knightHit(server, boss, p, atk * 1.0, fx, fz, 0.6)) knightSound(server, 'axe_hit', 0.9, 1.0, boss.x, (Number(boss.y) + 2.5), boss.z)
        }
      }
      if (t === 24) knightSound(server, 'grunt1', 1.0, 1.0, boss.x, (Number(boss.y) + 2.5), boss.z)
      if (t === 28) knightSound(server, 'whoosh', 0.9, 1.05, boss.x, (Number(boss.y) + 2.5), boss.z)
      if (t === 32) {
        knightSound(server, 'swing3', 1.0, 1.0, boss.x, (Number(boss.y) + 2.5), boss.z)
        list = fanPlayers(server, boss, Number(boss.x), Number(boss.z), d.yaw, 5.2, 70.0)
        for (i = 0; i < list.length; i++) {
          p = list[i]
          var fx2 = -Math.sin(d.yaw * Math.PI / 180.0), fz2 = Math.cos(d.yaw * Math.PI / 180.0)
          if (knightHit(server, boss, p, atk * 1.1, fx2, fz2, 1.1)) knightSound(server, 'axe_hit', 0.9, 1.05, boss.x, (Number(boss.y) + 2.5), boss.z)
        }
      }
      if (t === 38) knightSound(server, 'step', 0.9, 1.0, boss.x, (Number(boss.y) + 2.5), boss.z)
      if (t === 46) { motionBridgeVuln(boss, true); knightSound(server, 'pull1', 0.8, 1.0, boss.x, (Number(boss.y) + 2.5), boss.z) }
      if (t >= m.duration - 1) { motionBridgeVuln(boss, false); motionBridgeStop(boss); f.motion = null }
      return
    }
    // 알 수 없는 키 — 안전 종료
    motionBridgeVuln(boss, false)
    motionBridgeStop(boss)
    f.motion = null
  }
  function cleanupKnightMotion(f) {
    if (!f) return
    try {
      if (f.motion && f.boss) { motionBridgeVuln(f.boss, false); motionBridgeStop(f.boss) }
    } catch (e) {}
    f.motion = null
  }

  function startFight(server, boss, diffId) {
    if (!server || !boss) return false
    var dk = normDiff(diffId || DEFAULT_DIFF)
    var dd = diffOf(dk)
    applyKnightData(boss, dd.id)
    var mx = 0
    try { mx = Number(boss.getMaxHealth()) } catch (e0) { mx = dd.hp }
    if (!(mx > 0)) mx = dd.hp
    FIGHT = {
      server: server,
      boss: boss,
      key: entityKey(boss),
      diff: dd.id,
      diffName: dd.name,
      startTick: TICK,
      deadlineTick: TICK + B.timeLimitTicks,
      hpBase: dd.hp,
      atkBase: dd.atk,
      armorBase: dd.armor,
      deaths: 0,
      emptyTicks: 0,
      barKey: '',
      participantNames: [],
      participants: {},
      lastBarMax: 0,
      lastBarVal: -1,
      spinReady: TICK + scalePatternTicks(dd.id, SPIN.graceTicks),
      spinCount: 0,
      motion: null,
      motionCooldowns: { rush: 0, leap: 0, cyclone: 0, twin: 0 },
      motionCounts: { rush: 0, leap: 0, cyclone: 0, twin: 0 }
    }
    bossbarStart(server, mx)
    refreshParticipants(server)
    bossbarUpdate(server)
    try { console.info(TAG + ' 전투 시작 — ' + dd.name + ' · HP ' + fmtNum(dd.hp) + ' · ATK ' + dd.atk + ' · 방어 ' + dd.armor) } catch (eL) {}
    // 효과음은 Mowzie's Mobs 원본 사운드 이벤트만 쓴다(합성음 0) — 등장 외침 `mowziesmobs:wroughtnaut.shout1`
    try { cmd(server, 'execute in ' + DIM + ' run playsound mowziesmobs:wroughtnaut.shout1 master @a ' + (ARENA.x + 0.5) + ' ' + (ARENA.y + 2) + ' ' + (ARENA.z + 0.5) + ' 1.0 1.0') } catch (eS) {}
    return true
  }
  function tickKnightFight(server) {
    if (!FIGHT) return
    var f = FIGHT
    var boss = f.boss
    var okBoss = false
    try {
      okBoss = !!boss && !(typeof boss.isRemoved === 'function' && boss.isRemoved()) && Number(boss.getHealth()) > 0
    } catch (e0) { okBoss = false }
    if (!okBoss) { finishVictory(server); return }
    if (TICK - f.startTick >= B.timeLimitTicks) { endFight(server, 'timeout'); return }
    if (TICK % 5 === 0) {
      refreshParticipants(server)
      if (!FIGHT) return
    }
    if (TICK % 10 === 0) {
      ensureBossStats(f.boss)
      enforceTarget(f.boss)
      bossbarUpdate(server)
    }
    // 커스텀 패턴 — 차징 후 360° 회전 베기 (재사용 원본 ATTACK_THRICE 모션 · 쿨/체력 구간 SPIN)
    try { fireChargedSpin(server) } catch (eSp) { warnOnce('spin', eSp) }
    // 전용 모션 4종 (보통·어려움 전용 · 쉬움은 tryStartMotion 내부에서 즉시 false)
    try { tickKnightMotion(server, f) } catch (eM) { warnOnce('motion_tick', eM) }
    if (FIGHT === f) { try { tryStartMotion(server, f) } catch (eM2) { warnOnce('motion_start', eM2) } }
  }
  function randInt(min, max) {
    var lo = Math.floor(Number(min) || 0)
    var hi = Math.floor(Number(max) || lo)
    if (hi <= lo) return lo
    return lo + Math.floor(Math.random() * (hi - lo + 1))
  }
  function rollRewards(diffId, isFirst) {
    var out = []
    var def = diffOf(diffId)
    var list = def.rewards || []
    var i, c, ch
    for (i = 0; i < list.length; i++) {
      c = list[i]
      ch = (c.chance === undefined) ? 1 : Number(c.chance)
      if (ch >= 1 || Math.random() < ch) out.push({ id: c.id, name: c.name, count: randInt(c.min, c.max) })
    }
    if (isFirst) {
      for (i = 0; i < FIRST_KILL.length; i++) {
        c = FIRST_KILL[i]
        out.push({ id: c.id, name: c.name, count: randInt(c.min, c.max) })
      }
    }
    return out
  }
  function giveItem(p, id, count) {
    if (!p) return false
    var n = Math.max(1, Math.floor(Number(count) || 1))
    var st = null
    try { st = Item.of(String(id)) } catch (e0) { st = null }
    if (!st) return false
    try { st.setCount(n) } catch (e1) {}
    var inv = null
    try { inv = p.inventory } catch (e2) {}
    if (!inv) { try { if (typeof p.getInventory === 'function') inv = p.getInventory() } catch (e3) {} }
    if (inv && typeof inv.add === 'function') {
      try { inv.add(st); return true } catch (e4) {}
    }
    try { if (typeof p.give === 'function') { p.give(st); return true } } catch (e5) {}
    return false
  }
  function giveGold(server, p, amount) {
    var n = Math.floor(Number(amount) || 0)
    if (!(n > 0)) return 0
    try {
      var W = (typeof global !== 'undefined' && global) ? global.RaksWallet : null
      var u = uuidStr(p)
      if (W && typeof W.deposit === 'function' && u) {
        var res = W.deposit(server, u, n)
        if (res && res.ok) return Math.max(0, Math.floor(Number(res.added) || 0))
      }
    } catch (e) {}
    return 0
  }
  function rewardText(list) {
    var parts = []
    for (var i = 0; i < list.length; i++) parts.push(list[i].name + ' ×' + list[i].count)
    return parts.join(' · ')
  }
  var BOSS_CLEAR_KEY = 'raks_boss_cleared_spore_lord'
  // 보스 처치 → 전직 해금 (RpgJob 브리지) — 기존 균사체 승리 처리와 같은 패턴
  function markBossCleared(p) {
    if (!p) return false
    var JJ = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    var flag = (JJ && JJ.BOSS_FLAG_SPORE_LORD) ? String(JJ.BOSS_FLAG_SPORE_LORD) : BOSS_CLEAR_KEY
    if (JJ && JJ.srv && typeof JJ.srv.markBossCleared === 'function') {
      try { if (JJ.srv.markBossCleared(p, 'spore_lord')) return true } catch (e0) { warnOnce('mark_boss_cleared', e0) }
    }
    try {
      if (p.persistentData && typeof p.persistentData.putBoolean === 'function') {
        p.persistentData.putBoolean(flag, true)
        return true
      }
    } catch (e1) { warnOnce('mark_boss_cleared_direct', e1) }
    return false
  }
  function finishVictory(server) {
    if (!FIGHT) return
    var f = FIGHT
    cleanupKnightMotion(f)
    var dd = diffOf(f.diff)
    var winners = arenaPlayers(server, 2)
    if (winners.length === 0) {
      var pmap = f.participants || {}
      for (var k in pmap) {
        if (!pmap.hasOwnProperty(k)) continue
        var q = pmap[k]
        if (q && alive(q) && entityDimId(q) === DIM) winners.push(q)
      }
    }
    var first = ''
    try { first = String(server.persistentData.getString(B.firstKillKey) || '') } catch (e1) {}
    var isFirst = first !== '1'
    for (var i = 0; i < winners.length; i++) {
      var p = winners[i]
      var list = rollRewards(f.diff, isFirst)
      var given = []
      for (var j = 0; j < list.length; j++) {
        if (giveItem(p, list[j].id, list[j].count)) given.push(list[j])
      }
      var gotGold = giveGold(server, p, dd.gold)
      var txt = rewardText(given)
      markBossCleared(p)
      tell(p, '§d§l══════ 강철 기사 처치 ══════')
      if (isFirst) tell(p, '§6[첫 처치 확정 보상] §f' + txt + (gotGold > 0 ? ' · ' + gotGold + '원' : ''))
      else tell(p, '§f보상: ' + txt + (gotGold > 0 ? ' · ' + gotGold + '원' : ''))
      actionBar(p, '§d[강철 기사] §f처치 완료! §7잠시 후 입장했던 자리로 복귀합니다.')
    }
    if (isFirst && winners.length > 0) {
      try { server.persistentData.putString(B.firstKillKey, '1') } catch (e2) {}
    }
    // 처치 비명은 원작 모드의 사망 사운드(mowziesmobs:wroughtnaut.scream)가 자동 재생된다 — 별도 합성음 없음.
    removeBossbar(server)
    var keys = []
    for (var w = 0; w < winners.length; w++) keys.push(uuidStr(winners[w]) || nameOf(winners[w]))
    if (keys.length > 0) RETURN_QUEUE.push({ atTick: TICK + B.returnDelayTicks, keys: keys })
    FIGHT = null
    COOLDOWN_UNTIL = TICK + B.cooldownTicks
    LAST_END = { reason: 'victory', tick: TICK, at: Date.now() }
    try { console.info(TAG + ' 승리 — 보상 지급 ' + winners.length + '명 · 첫 처치 ' + isFirst + ' · ' + dd.name) } catch (eL) {}
  }
  function endFight(server, reason) {
    var f = FIGHT
    if (!f) return
    cleanupKnightMotion(f)
    FIGHT = null
    var level = server ? server.getLevel(DIM) : null
    if (level) discardTaggedNear(level, BOSS_TAG, ARENA.x, ARENA.z, ARENA.r + 12)
    removeBossbar(server)
    var list = server ? arenaPlayers(server, 4) : []
    var keys = []
    var i, l
    for (i = 0; i < list.length; i++) keys.push(uuidStr(list[i]) || nameOf(list[i]))
    if (reason === 'timeout') {
      for (l = 0; l < list.length; l++) tell(list[l], '§e[강철 기사] 제한 시간 10분을 넘겨 강철 기사가 물러났습니다. 입장했던 자리로 복귀합니다.')
      if (keys.length > 0) RETURN_QUEUE.push({ atTick: TICK + 10, keys: keys })
    } else if (reason === 'leave') {
      for (l = 0; l < list.length; l++) tell(list[l], '§e[강철 기사] 아레나를 떠나 강철 기사가 다시 잠들었습니다.')
    }
    if (reason !== 'timeout_keep') COOLDOWN_UNTIL = TICK + B.cooldownTicks
    LAST_END = { reason: String(reason), tick: TICK, at: Date.now() }
    try { console.info(TAG + ' 전투 종료 — ' + reason) } catch (eL) {}
  }
  function cleanupAll(server) {
    if (FIGHT) endFight(server, 'timeout_keep')
    RETURN_QUEUE.length = 0
    PENDING_ENTER = []
    ENTRY_POS = {}
    COOLDOWN_UNTIL = 0
    var level = server ? server.getLevel(DIM) : null
    var n = 0
    if (level) n += discardTagged(level, BOSS_TAG)
    removeBossbar(server)
    return n
  }
  function statusText(server) {
    var out = []
    out.push('§6[강철 기사 상태]')
    var level = server ? server.getLevel(DIM) : null
    out.push('§7아레나 ' + DIM + ' (' + ARENA.x + ',' + ARENA.y + ',' + ARENA.z + ') r' + ARENA.r + ' ' + (isArenaBuilt(level) ? '§a생성됨' : '§c미생성'))
    var ks = arenaKnights(level)
    out.push('§7강철 기사 ' + ks.length + '마리' + (ks.length > 0 ? ' · 난이도 ' + diffNameOf(knightDiffOf(ks[0])) : ''))
    if (FIGHT) {
      var hp = 0, mx = 0
      try { hp = Math.ceil(Number(FIGHT.boss.getHealth())) } catch (e0) {}
      try { mx = Math.round(Number(FIGHT.boss.getMaxHealth())) } catch (e1) {}
      out.push('§f전투 중 §7— ' + BOSS_NAME + ' Lv.' + BOSS_LEVEL + ' §f[' + FIGHT.diffName + '] HP ' + hp + '/' + mx + ' §7· 참가 ' + (FIGHT.participantNames ? FIGHT.participantNames.join(', ') : ''))
    } else {
      out.push('§7전투 없음' + (TICK < COOLDOWN_UNTIL ? ' · 재정비 ' + Math.max(1, Math.ceil((COOLDOWN_UNTIL - TICK) / 20)) + '초 남음' : ' · 입장 가능'))
    }
    return out.join('\n')
  }

  // ══════════════════════════════════════════════════════════════
  //  이벤트 등록
  // ══════════════════════════════════════════════════════════════
  try {
    ServerEvents.loaded(function (event) {
      try {
        var server = event.server
        FIGHT = null
        // 재시작 전 남은 강철 기사·빌드 상태 정리 (전역 buildLock 은 우리가 잡고 있었을 때만 해제)
        if (BUILD) { releaseBuildLock(BUILD); BUILD = null }
        PENDING_ENTER = []
        RETURN_QUEUE.length = 0
        ENTRY_POS = {}
        COOLDOWN_UNTIL = 0
        var level = server ? server.getLevel(DIM) : null
        if (level) discardTagged(level, BOSS_TAG)
        removeBossbar(server)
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
        if (BUILD) { try { stepBuild(server) } catch (eB) { warnOnce('build_tick', eB); try { releaseBuildLock(BUILD) } catch (eR) {} BUILD = null } }
        processReturns(server)
        if (FIGHT) tickKnightFight(server)
        if (TICK % 200 === 0 && !FIGHT) {
          var lv = server.getLevel(DIM)
          if (lv) discardTaggedNear(lv, BOSS_TAG, ARENA.x, ARENA.z, ARENA.r + 12)
        }
      } catch (eT) { warnOnce('tick', eT) }
    })
  } catch (eRegTick) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eRegTick) }

  // ── 보스 사망 · 플레이어 사망(전멸 카운트) ────────────────────
  try {
    EntityEvents.death(function (event) {
      try {
        var ent = null
        try { ent = event.entity } catch (e0) {}
        if (!ent) { try { ent = event.getEntity() } catch (e1) {} }
        if (!ent) return
        if (isPlayerLike(ent)) {
          if (entityDimId(ent) === DIM && FIGHT && dist2(ent.x, ent.z, ARENA.x, ARENA.z) <= (ARENA.r + 4) * (ARENA.r + 4)) {
            FIGHT.deaths++
          }
          return
        }
        if (!hasTag(ent, BOSS_TAG)) return
        if (entityDimId(ent) !== DIM) return
        if (!FIGHT) return
        var srv = null
        try { srv = FIGHT.server } catch (e2) { srv = null }
        if (ent === FIGHT.boss || entityKey(ent) === FIGHT.key) finishVictory(srv || serverOfEnt(ent))
      } catch (eD) { warnOnce('death', eD) }
    })
  } catch (eRegDeath) { console.error(TAG + ' EntityEvents.death 등록 실패: ' + eRegDeath) }

  // ── 아레나 내 경험치 구슬(experience_orb) 생성 차단 ─────────────
  //   (아이템 드롭은 RRPG_NoVanillaLoot · MowzieDropBlock 이 이미 전 차원 차단 — 여기서는 경험치 구슬만 추가 방어)
  try {
    EntityEvents.spawned(function (event) {
      var block = false
      try {
        if (!event) return
        var ent = null
        try { ent = event.entity } catch (e0) {}
        if (ent == null) { try { ent = event.getEntity() } catch (e1) {} }
        if (!ent) return
        // 초고속 가드: Mob 은 대상이 아니다 (경험치 구슬·아이템·투사체 등 비-Mob 만 아래 검사)
        if (isMobEntity(ent)) return
        var lv = null
        try { lv = event.level } catch (e2) {}
        if (!lv) { try { lv = ent.level } catch (e3) {} }
        if (levelDimId(lv) !== DIM) return
        if (isPlayerLike(ent)) return
        var tid = ''
        try { tid = String(ent.type) } catch (e4) {}
        if (!tid) { try { tid = String(ent.getType()) } catch (e5) {} }
        if (tid.indexOf('experience_orb') < 0) return
        if (dist2(ent.x, ent.z, ARENA.x, ARENA.z) <= (ARENA.r + 8) * (ARENA.r + 8)) block = true
      } catch (eS) { warnOnce('spawned', eS) }
      if (block) {
        try { event.entity.discard() } catch (e6) {}
        try { event.getEntity().discard() } catch (e7) {}
        event.cancel()
      }
    })
  } catch (eRegSp) { console.error(TAG + ' EntityEvents.spawned 등록 실패: ' + eRegSp) }

  function serverOfEnt(ent) {
    if (!ent) return null
    try { var s = ent.server; if (s) return s } catch (e0) {}
    try { var lv = ent.level; if (lv && lv.server) return lv.server } catch (e1) {}
    try { if (FIGHT && FIGHT.server) return FIGHT.server } catch (e2) {}
    return null
  }

  // ══════════════════════════════════════════════════════════════
  //  🏰 「보스 던전」 입장 UI 편입 (추가 4번 · 2027-01-02)
  //    · BossDungeon_Client_v1.js 보스 선택 탭 '강철 기사' 상태 · 입장 경로.
  //    · 상태는 이 파일이 실제로 쓰는 FIGHT · COOLDOWN_UNTIL · DIFFS · TICK 만 읽는다.
  //    · 입장은 기존 enterArrive/queuePendingEnter 경로를 그대로 타고, OP 명령과 달리
  //      입장 레벨(Lv.20) · 전투 중 잠금 · 재정비 쿨타임 · 차원을 검사한다.
  // ══════════════════════════════════════════════════════════════
  function fmtTime(sec) {
    var s = Math.max(0, Math.floor(Number(sec) || 0))
    var m = Math.floor(s / 60), r = s % 60
    return (m < 10 ? '0' : '') + m + ':' + (r < 10 ? '0' : '') + r
  }
  function myLevelOf(p) {
    var lv = 1
    try {
      var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (R && R.srv && typeof R.srv.state === 'function') {
        var stLv = R.srv.state(p)
        if (stLv && isFinite(Number(stLv.level))) lv = Number(stLv.level)
      }
    } catch (eLv) { lv = 1 }
    return lv
  }
  function isParticipant(p) {
    if (!FIGHT || !p) return false
    var u = uuidStr(p) || nameOf(p)
    var pm = FIGHT.participants || {}
    if (u && pm[u]) return true
    return inArena(p)
  }
  function cooldownRemainMsNow() {
    return (TICK < COOLDOWN_UNTIL) ? Math.max(0, (COOLDOWN_UNTIL - TICK) * 50) : 0
  }
  function diffListText() {
    var parts = []
    for (var i = 0; i < DIFF_ORDER.length; i++) {
      var d = DIFFS[DIFF_ORDER[i]]
      parts.push(d.id + '~' + d.name + '~0')
    }
    return parts.join('|')
  }
  function rewardsTextOf(def) {
    var list = (def && def.rewards) ? def.rewards : []
    var parts = []
    for (var i = 0; i < list.length; i++) {
      var c = list[i]
      parts.push(String(c.id) + '~' + String(c.name) + '~' + Number(c.min) + '~' + Number(c.max) + '~' + Number(c.chance === undefined ? 1 : c.chance))
    }
    return parts.join(';')
  }
  function uiReasonOf(p) {
    var lv = myLevelOf(p)
    if (lv < BOSS_LEVEL) return 'level'
    if (FIGHT) return isParticipant(p) ? 'ok' : 'locked'
    if (TICK < COOLDOWN_UNTIL) return 'cooldown'
    var dim = entityDimId(p)
    if (dim !== PAD_DIM && !(dim === DIM && inArena(p))) return 'dim'
    return 'ok'
  }
  function buildUiState(server, p, diffId) {
    var dk = normDiff(diffId || DEFAULT_DIFF)
    var def = diffOf(dk)
    var lv = myLevelOf(p)
    var reason = uiReasonOf(p)
    var cdMs = cooldownRemainMsNow()
    var cdSec = cdMs > 0 ? Math.max(1, Math.ceil(cdMs / 1000)) : 0
    var remain = FIGHT ? Math.max(0, Math.ceil((FIGHT.deadlineTick - TICK) / 20)) : 0
    var limitSec = Math.round(B.timeLimitTicks / 20)
    return {
      boss: 'knight', bossKey: 'knight', bossName: BOSS_NAME, bossSub: '강철 성채',
      levelReq: BOSS_LEVEL, levelReqBase: BOSS_LEVEL,
      diff: dk, diffName: def.name, fee: 0,
      minPower: 0, recPower: 0, myPower: 0, myLevel: lv, gold: 0,
      dailyLimit: 0, dailyUsed: 0, dailyLeft: 0,
      locked: FIGHT ? 1 : 0, lockMine: (FIGHT && isParticipant(p)) ? 1 : 0,
      lockOwner: '', lockRemain: remain, lockRemainTxt: fmtTime(remain),
      cooldown: cdSec, cooldownMs: cdMs, cooldownTotalMs: Math.max(0, Number(B.cooldownTicks) || 0) * 50,
      canEnter: reason === 'ok' ? 1 : 0, reason: reason,
      diffList: diffListText(), rewards: rewardsTextOf(def),
      limitSec: limitSec,
      stat1Label: '제한 시간', stat1Value: fmtTime(limitSec), stat1Tone: 'white',
      footLeftLabel: '처치 골드', footLeftValue: fmtNum(def.gold) + '원', footLeftTone: 'gold',
      footer: '일일 제한 없음 · 무료 입장 · 파티원 각자 입장 · 처치·전멸·시간 종료 시 복귀'
    }
  }
  // 「보스 던전」 UI [입장하기] — OP 명령과 달리 쿨타임을 0 으로 되돌리지 않고 실제 조건을 검사한다
  function enterFromUi(server, p, diffId) {
    if (!server || !p) return false
    var diff = normDiff(diffId || DEFAULT_DIFF)
    var dd = diffOf(diff)
    var lv = myLevelOf(p)
    if (lv < BOSS_LEVEL) {
      tell(p, '§c[강철 기사] Lv.' + BOSS_LEVEL + ' 이상만 입장할 수 있습니다. (현재 Lv.' + lv + ')')
      return false
    }
    if (FIGHT && !isParticipant(p)) {
      var leftSec = Math.max(0, Math.ceil((FIGHT.deadlineTick - TICK) / 20))
      tell(p, '§c[강철 기사] 다른 파티가 전투 중입니다 — 입장 불가 §7· 남은 시간 ' + fmtTime(leftSec))
      return false
    }
    if (!FIGHT && TICK < COOLDOWN_UNTIL) {
      var cd = Math.max(1, Math.ceil((COOLDOWN_UNTIL - TICK) / 20))
      tell(p, '§e[강철 기사] 보스가 재정비 중입니다 — ' + cd + '초 후에 다시 도전할 수 있어요.')
      return false
    }
    var dim = entityDimId(p)
    if (dim !== PAD_DIM && !(dim === DIM && inArena(p))) {
      tell(p, '§e[강철 기사] 모험 차원에서만 입장할 수 있습니다.')
      return false
    }
    CUR_DIFF = diff
    if (!inArena(p)) captureEntryPos(p)
    var lv0 = null
    try { lv0 = server.getLevel(DIM) } catch (eLv0) { lv0 = null }
    if (lv0 && arenaReady(server)) {
      var have = arenaKnights(lv0)
      if (have.length > 0 && knightDiffOf(have[0]) !== diff && !anyPlayerInArena(server)) {
        for (var hi = 0; hi < have.length; hi++) { try { have[hi].discard() } catch (eD0) {} }
        if (FIGHT) { FIGHT = null; removeBossbar(server) }
      }
    }
    if (arenaReady(server)) {
      enterArrive(server, p, diff)
      return true
    }
    queuePendingEnter(p, diff)
    startBuildJob(server, false, 'enter', playerKey(p), diff)
    stepBuild(server)
    tell(p, '§a[강철 기사] 강철 기사 아레나 「강철 성채」를 생성하는 중입니다… (r=' + ARENA.r + ' · 난이도 ' + dd.name + ' · 약 1초)')
    return true
  }

  // ── QA · /rrpg보스 연결 다리 (기존 global.RpgBossSpore 객체의 속성만 채운다) ──
  var API = {
    ARENA: ARENA,
    DIFFS: DIFFS,
    DIFF_ORDER: DIFF_ORDER,
    DEFAULT_DIFF: DEFAULT_DIFF,
    MOB_ID: MOB_ID,
    BOSS_TAG: BOSS_TAG,
    BOSS_NAME: BOSS_NAME,
    BOSS_LEVEL: BOSS_LEVEL,
    BOSSBAR_ID: BOSSBAR_ID,
    arenaReady: arenaReady,
    isArenaBuilt: isArenaBuilt,
    ensureArena: ensureArena,
    buildState: function () { return BUILD },
    stepTick: stepBuild,
    pendingEnter: function () { return PENDING_ENTER },
    inArena: inArena,
    arenaKnights: arenaKnights,
    anyPlayerInArena: anyPlayerInArena,
    enterFromCommand: enterFromCommand,
    enterFromUi: enterFromUi,
    buildUiState: buildUiState,
    uiReasonOf: uiReasonOf,
    myLevelOf: myLevelOf,
    isParticipant: isParticipant,
    cooldownRemainMsNow: cooldownRemainMsNow,
    enterArrive: enterArrive,
    leaveFromCommand: leaveFromCommand,
    leave: leaveFromCommand,
    tpToArena: tpToArena,
    tpBack: tpBack,
    captureEntryPos: captureEntryPos,
    spawnKnightAtCenterIfNone: spawnKnightAtCenterIfNone,
    applyKnightData: applyKnightData,
    ensureBossStats: ensureBossStats,
    startFight: startFight,
    finishVictory: finishVictory,
    endFight: endFight,
    cleanupAll: cleanupAll,
    tickKnightFight: tickKnightFight,
    refreshParticipants: refreshParticipants,
    state: function () { return FIGHT },
    lastEnd: function () { return LAST_END },
    cooldownUntil: function () { return COOLDOWN_UNTIL },
    tickNow: function () { return TICK },
    entryPos: function () { return ENTRY_POS },
    returns: function () { return RETURN_QUEUE },
    arenaStat: function () { return ARENA_STAT },
    knightDiffOf: knightDiffOf,
    diffOf: diffOf,
    normDiff: normDiff,
    rollRewards: rollRewards,
    statusText: statusText,
    blockIdAt: blockIdAt,
    isKnight: isKnight,
    SPIN: SPIN,
    PATTERN_TIME_SCALE: PATTERN_TIME_SCALE,
    PATTERN_MIN_TICKS: PATTERN_MIN_TICKS,
    KN_MOTION_CHANCE: KN_MOTION_CHANCE,
    KN_MOTION_CHANCE_BY_DIFF: KN_MOTION_CHANCE_BY_DIFF,
    KN_GRACE_TICKS: KN_GRACE_TICKS,
    patternTimeScale: patternTimeScale,
    scalePatternTicks: scalePatternTicks,
    motionChanceOf: motionChanceOf,
    isKnightIdle: isKnightIdle,
    spinCooldownFor: spinCooldownFor,
    fireChargedSpin: fireChargedSpin,
    MOTIONS: MOTIONS,
    MOTION_DIFF: MOTION_DIFF,
    MOTION_KEYS: MOTION_KEYS,
    motionEnabled: motionEnabled,
    motionCooldownOf: motionCooldownOf,
    tryStartMotion: tryStartMotion,
    startKnightMotion: startKnightMotion,
    tickKnightMotion: tickKnightMotion,
    cleanupKnightMotion: cleanupKnightMotion,
    rushSpaceOk: rushSpaceOk,
    leapAnchorCell: leapAnchorCell,
    leapSpaceOk: leapSpaceOk,
    KN_LEAP_HALF: KN_LEAP_HALF,
    KN_LEAP_EDGE: KN_LEAP_EDGE,
    knightBridge: knightBridge
  }
  try {
    var bridge = (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null
    if (bridge) bridge.knight = API
  } catch (eBr) { warnOnce('bridge', eBr) }

  console.info(TAG + ' 로드 완료 — ' + MOB_ID + ' (Lv.' + BOSS_LEVEL + ') · ' + DIM + ' 아레나 「강철 성채」 (' + ARENA.x + ',' + ARENA.y + ',' + ARENA.z + ' · r=' + ARENA.r + ' · 외곽 r=' + ARENA.outerR + ') · ' +
    '난이도 쉬움 ' + fmtNum(DIFFS.easy.hp) + ' / 보통 ' + fmtNum(DIFFS.normal.hp) + ' / 어려움 ' + fmtNum(DIFFS.hard.hp) + ' · /rrpg보스 입장 기사 · /rrpg보스 나가기 브리지(S.knight)')
})()
