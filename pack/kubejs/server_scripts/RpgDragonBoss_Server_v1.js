// kubejs/server_scripts/RpgDragonBoss_Server_v1.js
// 🐉 삼두 흑요석 드래곤 — OP 테스트 전용 서버 명령어 + 전용 흑요석 아레나 (v2 · 2026-12-24 · 독립 파일)
//
//   · 보스방 포탈·월드 구조물 없음(전용 아레나만 · 포탈 0개). 명령어로만 입장·소환·제거·정보·포격한다.
//   · 전용 아레나 「흑요석 투기장」 — kubejs:rrpg_boss 차원 (0, 80, 1600) · 반지름 r=72 (직경 144블록 ·
//       드래곤 전장 21.6블록의 약 6.7배) · 바닥 흑요석 / 깊은 슬레이트 타일 / 울고 있는 흑요석 균열(균열 링·방사선 8줄)
//       + 자수정 링 2겹 · 외곽 낮은 석조 난간(2칸) + 투명 배리어 · 지붕 없는 탁 트인 밤하늘 · 외곽 기둥 10개(8~12).
//       최초 입장 때 틱 분할(행 단위 fill) 빌드로 서버 렉 없이 생성한다.
//       균사체 포자 군주 아레나(보통 0,0 · 어려움 800,0 · r38)와 1600블록 이상 떨어져 절대 겹치지 않는다.
//   · 엔티티: raks_mobs:tri_obsidian_dragon (raks_mobs.jar GeckoLib · MAX_HEALTH 30,000 · ARMOR 10 → 2027-01-01 RRPG 방어 8/12/18 ·
//            넉백 면역 · 원거리 소멸 없음 · 바닐라 드롭 0 · 1페이즈 근접(물기)/포격(3발 DragonFireball)).
//   · 3단계 난이도 (2026-12-24): 쉬움(easy) 18,000 HP · 피해 ×0.60 · 포격 쿨 8초 여유 / 보통(normal) 30,000 HP · ×1.00 · 5초 /
//       어려움(hard) 52,000 HP · 피해 ×1.35 · 포격 쿨 3초 단축. 기본값은 「쉬움」.
//       HP·근접 공격력은 summon NBT attributes + AttributeInstance.setBaseValue, 포격 화염구 피해는 EntityEvents.beforeHurt 보정,
//       포격 쿨은 Java 필드 barrageCd 를 리플렉션으로 조정한다(모드 소스는 건드리지 않는다).
//   · 명령어 (OP 권한 2 · /rrpg보스 입장 드래곤 [쉬움|보통|어려움] 에서도 같은 입장 호출):
//       /드래곤 입장 [쉬움|보통|어려움]  — 전용 아레나 자동 생성(최초 1회) → 남쪽 입장 지점 이동 → 정중앙에 드래곤 1마리(중복 소환 금지 · 기본 쉬움)
//       /드래곤 퇴장 | 나가기 — 입장 전 위치로 복귀
//       /드래곤 재생성 [쉬움|보통|어려움] — 아레나 강제 리빌드 + 드래곤 초기화(1마리 재소환 · 기본 직전 난이도)
//       /드래곤 소환 [거리] / /드래곤 소환 <쉬움|보통|어려움> [거리] — 바라보는 방향 거리(기본 14 · 4~48) 블록 앞에 1마리 소환 (기본 보통)
//       /드래곤 제거 [전체]   — 현재 차원(전체 = 알려진 모든 차원)의 드래곤 전부 제거
//       /드래곤 정보          — 현재 차원 드래곤 수 · 가장 가까운 개체의 난이도/체력/방어/위치/대상/포격 쿨
//       /드래곤 포격          — 가장 가까운 드래곤이 대상(없으면 명령어 사용자)에게 즉시 3발 포격
//       /드래곤소환 [거리]    — /드래곤 소환 단축
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · 블록 안 var 금지 · global 새 키 없음(RpgBossSpore.dragon 속성만).
(function () {
  var TAG = '[삼두흑요석드래곤]'
  var MOB_ID = 'raks_mobs:tri_obsidian_dragon'
  var DRAGON_TAG = 'rrpg_dragon_boss'
  var BOSS_NAME = '삼두 흑요석 드래곤'
  var DEFAULT_DIST = 14
  var MIN_DIST = 4
  var MAX_DIST = 48
  var SEARCH_RADIUS = 160
  var KNOWN_DIMS = ['minecraft:overworld', 'minecraft:the_nether', 'minecraft:the_end', 'kubejs:rrpg', 'kubejs:rrpg_boss']

  // ── 전용 흑요석 아레나 「흑요석 투기장」 ────────────────────────
  //   kubejs:rrpg_boss 는 빈 초평면(보이드) 차원 · 고정 시각 18000(밤) · 하늘 있음 → 지붕 없이 탁 트인 밤하늘.
  //   균사체 포자 군주 슬롯: normal (0,64,0) · hard (800,64,0) · r38 · clearR 44.
  //   드래곤 아레나: (0,80,1600) · r72 · outerR 75 · clearR 80 → 최단 거리 1600블록(반경 합 119) → 충돌 0.
  var ARENA_DIM = 'kubejs:rrpg_boss'
  var PAD_DIM = 'kubejs:rrpg'
  var ARENA = {
    x: 0, y: 80, z: 1600,
    r: 72,                 // 전용 투기장 반지름 (직경 144블록 · 드래곤 전장 21.6의 약 6.7배)
    outerR: 75.0,          // 바닥 최외곽(외곽 커브 포함) 반지름
    wallR: 72.0,           // 낮은 석조 난간 + 배리어 링 안쪽 반지름
    wallBand: 1.6,         // 난간 링 두께 (72.0 ~ 73.6)
    curbFrom: 73.6,        // 외곽 커브(깊은 슬레이트 타일) 73.6 ~ 75.0
    wallBaseY: 1,          // 난간 아래층: AY+1
    wallBaseTo: 2,         // 난간 위층: AY+2 (낮은 2칸 석조 난간)
    barrierFrom: 3,        // 투명 배리어: AY+3 ~ AY+22 (낙사 방지 · 지붕 없음)
    barrierTo: 22,
    clearR: 80,            // forceload 반경
    clearH: 24,            // 바닥 위 공간 정리 높이 (AY+1 ~ AY+24)
    floorDepth: 2,         // 지지층 AY-2, AY-1 (deepslate)
    entry: { dx: 0, dz: 58 },   // 남쪽 입장 지점 (중앙을 바라봄 · yaw 180)
    center: { dx: 0, dz: 0 },   // 드래곤 출현 = 아레나 정중앙
    pillarCount: 12,            // 12각도 중 남쪽 입장로(±18°) 2개를 뺀 10개 기둥
    pillarAngleOffsetDeg: 15,
    pillarSkipDeg: 18,          // 남쪽(+z = 90°) 기준 제외 각도
    pillarR: 68.5,              // 기둥 반지름 (외곽 가까이 — 중앙 전투 공간 비움)
    crackCount: 8,              // 울고 있는 흑요석 방사선 균열 8줄
    crackOffsetDeg: 22.5,
    crackFrom: 17.5,
    crackTo: 69.0
  }
  var ARENA_KEY = 'rrpg_dragon_arena_v1'
  // 바닥 동심원 밴드 [안쪽 r, 바깥 r, 블록] — r=0 부터 75 까지 빈틈없이 이어진다.
  var FLOOR_BANDS = [
    [0.0, 2.5, 'minecraft:crying_obsidian'],
    [2.5, 3.3, 'minecraft:deepslate_tiles'],
    [3.3, 16.0, 'minecraft:obsidian'],
    [16.0, 17.0, 'minecraft:crying_obsidian'],
    [17.0, 26.0, 'minecraft:deepslate_tiles'],
    [26.0, 27.2, 'minecraft:amethyst_block'],
    [27.2, 46.0, 'minecraft:obsidian'],
    [46.0, 47.0, 'minecraft:crying_obsidian'],
    [47.0, 56.0, 'minecraft:deepslate_tiles'],
    [56.0, 57.2, 'minecraft:amethyst_block'],
    [57.2, 72.0, 'minecraft:obsidian'],
    [72.0, 73.6, 'minecraft:polished_blackstone'],
    [73.6, 75.0, 'minecraft:deepslate_tiles']
  ]
  var BUILD_ROWS_PER_TICK = 14   // 틱당 처리할 z 행 수 (한 행 ≈ 20 fill 명령 → 서버 렉 없음)
  var BUILD = null               // 진행 중인 아레나 빌드 작업 상태
  var PENDING_ENTER = []         // 아레나 생성 완료 후 입장할 플레이어 목록 [{ key, name, rebuild }]
  var ENTRY_POS = {}             // 플레이어별 입장 전 위치 { key: { dim, x, y, z, yaw, pitch } }
  var WARNED = {}

  // ── 3단계 난이도 (2026-12-24) ─────────────────────────────────
  //   · 기본값(DEFAULT_DIFF) = 「쉬움」 — /드래곤 입장 · /rrpg보스 입장 드래곤 모두 인자 없으면 쉬움.
  //   · HP : 쉬움 18,000(×0.60) · 보통 30,000(×1.00) · 어려움 52,000(×1.733)
  //   · 공격 : 기본 ATTACK_DAMAGE 45 → 쉬움 27(×0.60) · 보통 45 · 어려움 60.75(×1.35)
  //   · 포격 쿨 : Java 기본 100틱(5초) → 쉬움 160틱(8초 여유) · 보통 100틱 · 어려움 60틱(3초 단축)
  //   · 쉬움/어려움 피해 배율은 포격 화염구(DragonFireball → AreaEffectCloud)에도 beforeHurt 에서 한 번 더 곱해진다.
  var DEFAULT_DIFF = 'easy'
  var DIFF_ORDER = ['easy', 'normal', 'hard']
  var BASE_ATTACK = 45
  var DRAGON_DIFF_KEY = 'raks_dragon_diff'
  var DIFFS = {
    // 2027-01-01 RRPG 방어 개편 — armor = RRPG 방어력(def/(def+50) 곡선 · 13.8% / 19.4% / 26.5%).
    //   ARMOR_TOUGHNESS 속성에 저장하고 바닐라 ARMOR(10)는 0으로 막는다 (applyDragonDiff · RpgGearStats_Server 훅).
    easy: { id: 'easy', name: '쉬움', en: 'Easy', hp: 18000, hpMult: 0.60, dmgMult: 0.60, attack: 27, barrageCd: 160, armor: 8 },
    normal: { id: 'normal', name: '보통', en: 'Normal', hp: 30000, hpMult: 1.00, dmgMult: 1.00, attack: 45, barrageCd: 100, armor: 12 },
    hard: { id: 'hard', name: '어려움', en: 'Hard', hp: 52000, hpMult: 1.733, dmgMult: 1.35, attack: 60.75, barrageCd: 60, armor: 18 }
  }
  var CUR_DIFF = DEFAULT_DIFF      // 아레나의 현재 난이도 (입장·재생성 시 바뀜)
  var LAST_CD = {}                 // 드래곤별 직전 포격 쿨 (발사 감지용)
  var DIFF_WARNED = false
  var AttributesCls = null
  try { AttributesCls = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes') } catch (eAttrCls) { AttributesCls = null }

  var IArg = null
  try { IArg = Java.loadClass('com.mojang.brigadier.arguments.IntegerArgumentType') } catch (eIArg) { IArg = null }
  var BlockPosCls = null
  try { BlockPosCls = Java.loadClass('net.minecraft.core.BlockPos') } catch (eBp) { BlockPosCls = null }

  function logWarn(label, err) {
    try { console.error(TAG + ' ' + label + ': ' + err) } catch (e) {}
  }
  function warnOnce(label, err) {
    if (WARNED[label]) return
    WARNED[label] = true
    logWarn(label, err)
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
  function diffAtk(d) { return Math.round(Number(d && d.attack) * 100) / 100 }
  function cdSecOf(d) { return Math.round(Number(d && d.barrageCd) / 20 * 10) / 10 }
  function attrOf(ent, name) {
    if (!ent || !AttributesCls) return null
    try {
      var holder = AttributesCls[name]
      if (!holder) return null
      return ent.getAttribute(holder)
    } catch (e) { return null }
  }
  // 난이도 반영 — MAX_HEALTH · ATTACK_DAMAGE 속성 기본값 + 현재 체력 + persistentData 표식
  function applyDragonDiff(ent, diffId) {
    if (!ent) return null
    var d = diffOf(diffId)
    try {
      var hpInst = attrOf(ent, 'MAX_HEALTH')
      if (hpInst && typeof hpInst.setBaseValue === 'function') hpInst.setBaseValue(d.hp)
    } catch (eHp) {}
    try {
      var atkInst = attrOf(ent, 'ATTACK_DAMAGE')
      if (atkInst && typeof atkInst.setBaseValue === 'function') atkInst.setBaseValue(diffAtk(d))
    } catch (eAtk) {}
    // RRPG 방어력 — ARMOR_TOUGHNESS(난이도별 8/12/18) 에 넣고 바닐라 ARMOR 는 0으로 막는다
    try {
      var armInst = attrOf(ent, 'ARMOR')
      if (armInst && typeof armInst.setBaseValue === 'function') armInst.setBaseValue(0)
    } catch (eArm0) {}
    try {
      var defInst = attrOf(ent, 'ARMOR_TOUGHNESS')
      if (defInst && typeof defInst.setBaseValue === 'function') defInst.setBaseValue(Number(d.armor) || 0)
    } catch (eDef) {}
    try { if (typeof ent.setHealth === 'function') ent.setHealth(d.hp) } catch (eSh) {}
    try { if (ent.persistentData) ent.persistentData.putString(DRAGON_DIFF_KEY, d.id) } catch (ePd) {}
    return d
  }
  function dragonDiffOf(ent) {
    if (!ent) return 'normal'
    var s = ''
    try { if (ent.persistentData) s = String(ent.persistentData.getString(DRAGON_DIFF_KEY) || '') } catch (e) {}
    if (DIFFS[s]) return s
    return 'normal'      // 난이도 표식이 없는 기존 드래곤(30,000 HP) = 보통
  }
  // summon NBT 에 붙는 난이도별 attributes 조각 (1.21.1: minecraft:generic.*)
  function diffAttrNbt(d) {
    return 'attributes:[{id:"minecraft:generic.max_health",base:' + Number(d.hp) + 'd},' +
      '{id:"minecraft:generic.attack_damage",base:' + diffAtk(d) + 'd}]'
  }
  function anyPlayerInArena(server) {
    var pls = playersOf(server)
    for (var i = 0; i < pls.length; i++) { if (inArena(pls[i])) return true }
    return false
  }

  // ── 명령 소스·서버·플레이어 ───────────────────────────────────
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
    if (p) {
      try { if (typeof p.tell === 'function') { p.tell(t); return } } catch (e0) {}
    }
    try { ctx.source.sendSuccess(Text.of(t), false); return } catch (e1) {}
    try { ctx.source.sendSystemMessage(Text.of(t)); return } catch (e2) {}
    try { console.info(TAG + ' ' + t) } catch (e3) {}
  }
  function replyTo(p, text) {
    try { if (p && typeof p.tell === 'function') p.tell(String(text)) } catch (e0) {}
  }
  function nameOf(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    try { if (p && p.scoreboardName) return String(p.scoreboardName) } catch (e2) {}
    return '플레이어'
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
  function playerKey(p) { return uuidStr(p) || nameOf(p) }

  // ── 엔티티·차원 도우미 ────────────────────────────────────────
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
  function entityTypeId(ent) {
    var raw = ''
    try { raw = String(ent.type) } catch (e0) {}
    if (!raw || raw.indexOf(':') < 0) { try { raw = String(ent.getType().kjs$getId()) } catch (e1) {} }
    if (!raw || raw.indexOf(':') < 0) { try { raw = String(ent.getType().location()) } catch (e2) {} }
    if (raw && raw.indexOf('.') > 0 && raw.indexOf(':') < 0) raw = ''
    return raw
  }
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
  function isDragon(ent) {
    if (!ent) return false
    try { if (typeof ent.isRemoved === 'function' && ent.isRemoved()) return false } catch (e0) {}
    if (entityTypeId(ent) === MOB_ID) return true
    return hasTag(ent, DRAGON_TAG)
  }
  function allEntitiesOf(level) {
    var out = []
    if (!level) return out
    try { collectInto(level.getAllEntities(), out) } catch (e) {}
    return out
  }
  function dragonsOf(level) {
    var out = []
    var all = allEntitiesOf(level)
    for (var i = 0; i < all.length; i++) {
      if (isDragon(all[i])) out.push(all[i])
    }
    return out
  }
  function nearestOf(list, x, y, z) {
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
  function nearestDragon(level, x, y, z, radius) {
    var list = dragonsOf(level)
    var best = nearestOf(list, x, y, z)
    if (!best) return null
    var dx = Number(best.x) - x, dy = Number(best.y) - y, dz = Number(best.z) - z
    var lim = radius * radius
    if (dx * dx + dy * dy + dz * dz > lim) return null
    return best
  }
  function playersOf(server) {
    var out = []
    if (!server) return out
    try { collectInto(server.players, out) } catch (e1) {}
    if (out.length === 0) { try { collectInto(server.getPlayers(), out) } catch (e2) {} }
    if (out.length === 0) { try { collectInto(server.getPlayerList().getPlayers(), out) } catch (e3) {} }
    return out
  }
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
  function argDist(ctx) {
    var d = DEFAULT_DIST
    try { d = Math.floor(Number(IArg.getInteger(ctx, '거리'))) } catch (e0) {
      try { d = Math.floor(Number(ctx.getArgument('거리', 0))) } catch (e1) { d = DEFAULT_DIST }
    }
    if (!isFinite(d)) d = DEFAULT_DIST
    if (d < MIN_DIST) d = MIN_DIST
    if (d > MAX_DIST) d = MAX_DIST
    return d
  }

  // ══════════════════════════════════════════════════════════════
  //  전용 흑요석 아레나 「흑요석 투기장」 — 생성 · 빌드 · 판정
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
    var c = 'execute in ' + ARENA_DIM + ' run fill ' + ax + ' ' + ay + ' ' + az + ' ' + bx + ' ' + by + ' ' + bz + ' ' + id
    try { server.runCommandSilent(c); return true } catch (e) { warnOnce('fill', e); return false }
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
  // 아레나 한 행(z) 빌드 — 지지층 → 바닥 밴드 → 위 공간 정리 → 난간 → 배리어
  function buildRow(server, z) {
    var A = ARENA
    var i, xo
    // 1) 지지층 AY-2 ~ AY-1 (디스크 전체)
    bandFill(server, z, 0, A.outerR, A.y - 2, A.y - 1, 'minecraft:deepslate')
    // 2) 바닥 AY — 동심원 밴드 (흑요석 / 깊은 슬레이트 타일 / 울고 있는 흑요석 / 자수정 링 / 난간 바닥 / 외곽 커브)
    for (i = 0; i < FLOOR_BANDS.length; i++) {
      bandFill(server, z, FLOOR_BANDS[i][0], FLOOR_BANDS[i][1], A.y, A.y, FLOOR_BANDS[i][2])
    }
    // 3) 바닥 위 공간 정리 (AY+1 ~ AY+clearH) — 재생성 때 옛 기둥·난간·배리어까지 깨끗이 비운다
    xo = rowMaxX(A.outerR, z)
    if (xo >= 0) fillCmd(server, A.x - xo, A.y + 1, A.z + z, A.x + xo, A.y + A.clearH, A.z + z, 'minecraft:air')
    // 4) 낮은 석조 난간 (AY+1 ~ AY+2) — 링 [wallR, wallR + wallBand)
    bandFill(server, z, A.wallR, A.wallR + A.wallBand, A.y + A.wallBaseY, A.y + A.wallBaseTo, 'minecraft:polished_blackstone')
    // 5) 투명 배리어 (AY+3 ~ AY+22) — 낙사 방지 · 지붕 없음
    bandFill(server, z, A.wallR, A.wallR + A.wallBand, A.y + A.barrierFrom, A.y + A.barrierTo, 'minecraft:barrier')
  }
  // 마무리 장식 — 난간 돌기둥 12칸마다 · 외곽 기둥 10개 · 방사선 균열 8줄
  function decorateArena(server) {
    var A = ARENA
    var level = server ? server.getLevel(ARENA_DIM) : null
    if (!level) return 0
    var PI2 = Math.PI * 2
    var DEG = Math.PI / 180
    var i, k, deg, diff, ang, px, pz, r, pts, mid, built
    // 1) 낮은 난간 위 장식 돌 (성벽 총안) — 링 둘레 12칸마다
    mid = A.wallR + A.wallBand * 0.5
    pts = Math.round(PI2 * mid)
    if (pts < 64) pts = 64
    for (i = 0; i < pts; i++) {
      if (i % 12 !== 0) continue
      ang = PI2 * i / pts
      px = Math.round(A.x + Math.cos(ang) * mid)
      pz = Math.round(A.z + Math.sin(ang) * mid)
      setBlock(level, px, A.y + A.wallBaseTo, pz, 'minecraft:chiseled_deepslate')
    }
    // 2) 외곽 기둥 — 12각도(15° + i·30°) 중 남쪽 입장로(90° ±18°) 2개를 뺀 10개
    built = 0
    for (i = 0; i < A.pillarCount; i++) {
      deg = A.pillarAngleOffsetDeg + i * (360 / A.pillarCount)
      diff = deg - 90
      while (diff > 180) diff -= 360
      while (diff < -180) diff += 360
      if (Math.abs(diff) < A.pillarSkipDeg) continue
      ang = deg * DEG
      px = Math.round(A.x + Math.cos(ang) * A.pillarR)
      pz = Math.round(A.z + Math.sin(ang) * A.pillarR)
      setBlock(level, px, A.y + 1, pz, 'minecraft:polished_blackstone')
      setBlock(level, px, A.y + 2, pz, 'minecraft:chiseled_deepslate')
      for (k = 3; k <= 8; k++) setBlock(level, px, A.y + k, pz, 'minecraft:obsidian')
      setBlock(level, px, A.y + 9, pz, 'minecraft:crying_obsidian')
      setBlock(level, px, A.y + 10, pz, 'minecraft:amethyst_block')
      setBlock(level, px, A.y + 11, pz, 'minecraft:sea_lantern')
      setBlock(level, px, A.y + 12, pz, 'minecraft:purple_stained_glass')
      setBlock(level, px, A.y + 13, pz, 'minecraft:amethyst_block')
      built++
    }
    // 3) 울고 있는 흑요석 방사선 균열 8줄 (17.5 ~ 69)
    for (i = 0; i < A.crackCount; i++) {
      ang = (A.crackOffsetDeg + i * (360 / A.crackCount)) * DEG
      for (r = A.crackFrom; r <= A.crackTo + 0.001; r += 0.5) {
        px = Math.round(A.x + Math.cos(ang) * r)
        pz = Math.round(A.z + Math.sin(ang) * r)
        setBlock(level, px, A.y, pz, 'minecraft:crying_obsidian')
      }
    }
    return built
  }
  // 아레나 판정 — 중심 시길 · 자수정 링 · 흑요석 바닥 · 난간 · 배리어 · 바깥 공백
  function isArenaBuilt(level) {
    if (!level) return false
    var A = ARENA
    if (blockIdAt(level, A.x, A.y, A.z) !== 'minecraft:crying_obsidian') return false
    if (!isAirId(blockIdAt(level, A.x, A.y + 1, A.z))) return false
    if (blockIdAt(level, A.x + 20, A.y, A.z) !== 'minecraft:deepslate_tiles') return false
    if (blockIdAt(level, A.x + 26, A.y, A.z) !== 'minecraft:amethyst_block') return false
    if (blockIdAt(level, A.x + 40, A.y, A.z) !== 'minecraft:obsidian') return false
    if (blockIdAt(level, A.x + 60, A.y, A.z) !== 'minecraft:obsidian') return false
    if (blockIdAt(level, A.x + 74, A.y, A.z) !== 'minecraft:deepslate_tiles') return false
    if (blockIdAt(level, A.x + Math.round(A.wallR), A.y + A.wallBaseY, A.z) !== 'minecraft:polished_blackstone') return false
    if (blockIdAt(level, A.x + Math.round(A.wallR), A.y + A.barrierFrom, A.z) !== 'minecraft:barrier') return false
    if (blockIdAt(level, A.x + Math.round(A.wallR), A.y + A.barrierTo, A.z) !== 'minecraft:barrier') return false
    // 원 밖(모서리)은 반드시 비어 있어야 한다 — 정사각형으로 채워지지 않았는지 확인
    if (!isAirId(blockIdAt(level, A.x + 60, A.y, A.z + 60))) return false
    return true
  }
  function arenaMarked(server) {
    try { return String(server.persistentData.getString(ARENA_KEY) || '') === '1' } catch (e) { return false }
  }
  function arenaReady(server) {
    if (!server) return false
    if (BUILD) return false
    var level = null
    try { level = server.getLevel(ARENA_DIM) } catch (e0) { level = null }
    if (!level) return false
    if (!arenaMarked(server)) return false
    return isArenaBuilt(level)
  }
  // 이 아레나 안(반지름 +12)의 드래곤만 골라낸다 — 다른 차원·다른 곳 드래곤은 건드리지 않는다
  function arenaDragons(level) {
    var out = []
    if (!level) return out
    var list = dragonsOf(level)
    var A = ARENA
    var lim = (A.r + 12) * (A.r + 12)
    for (var i = 0; i < list.length; i++) {
      var e = list[i]
      var dx = Number(e.x) - A.x, dz = Number(e.z) - A.z
      if (dx * dx + dz * dz <= lim) out.push(e)
    }
    return out
  }
  function inArena(p) {
    if (!p) return false
    if (entityDimId(p) !== ARENA_DIM) return false
    var dx = Number(p.x) - ARENA.x, dz = Number(p.z) - ARENA.z
    if (!isFinite(dx) || !isFinite(dz)) return false
    var lim = ARENA.r + 8
    return (dx * dx + dz * dz) <= lim * lim
  }
  // 아레나 정중앙에 드래곤 1마리 — 이미 아레나 안에 있으면 중복 소환 금지
  function spawnDragonAtCenterIfNone(server, diffId) {
    var level = server ? server.getLevel(ARENA_DIM) : null
    if (!level) return { spawned: false, count: 0, diff: normDiff(diffId) }
    var have = arenaDragons(level)
    if (have.length > 0) return { spawned: false, count: have.length, diff: dragonDiffOf(have[0]) }
    var dd = diffOf(diffId || CUR_DIFF)
    var A = ARENA
    var sx = A.x + A.center.dx + 0.5
    var sy = A.y + 1
    var sz = A.z + A.center.dz + 0.5
    var c = 'execute in ' + ARENA_DIM + ' run summon ' + MOB_ID + ' ' + sx + ' ' + sy + ' ' + sz +
      ' {Tags:["' + DRAGON_TAG + '"],PersistenceRequired:1b,CustomNameVisible:0b,' + diffAttrNbt(dd) + '}'
    try { server.runCommandSilent(c) } catch (eS) { logWarn('summon_center', eS) }
    var ent = nearestDragon(level, sx, sy, sz, 8)
    if (!ent) return { spawned: false, count: 0, diff: dd.id }
    applyDragonDiff(ent, dd.id)
    return { spawned: true, count: arenaDragons(level).length, diff: dd.id }
  }
  // ── 빌드 작업(틱 분할) ─────────────────────────────────────────
  function startBuildJob(server, force, reason, requesterKey, diffId) {
    if (BUILD) { BUILD.force = BUILD.force || !!force; if (diffId) BUILD.diff = normDiff(diffId); return BUILD }
    var A = ARENA
    var fl = Math.ceil(A.clearR)
    try { server.runCommandSilent('execute in ' + ARENA_DIM + ' run forceload add ' + (A.x - fl) + ' ' + (A.z - fl) + ' ' + (A.x + fl) + ' ' + (A.z + fl)) } catch (eFl) { logWarn('forceload', eFl) }
    var half = Math.ceil(A.outerR)
    BUILD = {
      server: server, z: -half, maxZ: half, phase: 'rows', force: !!force, reason: String(reason || ''),
      requester: String(requesterKey || ''), pillars: 0, startedAt: Date.now(), rowsDone: 0, totalRows: half * 2 + 1,
      diff: normDiff(diffId || CUR_DIFF)
    }
    return BUILD
  }
  function stepBuild(server) {
    if (!BUILD || !server) return
    var b = BUILD
    var n = 0
    if (b.phase === 'rows') {
      while (b.z <= b.maxZ && n < BUILD_ROWS_PER_TICK) {
        buildRow(server, b.z)
        b.z++
        b.rowsDone++
        n++
      }
      if (b.z > b.maxZ) b.phase = 'deco'
      return
    }
    if (b.phase === 'deco') {
      b.pillars = decorateArena(server)
      b.phase = 'done'
      try { server.persistentData.putString(ARENA_KEY, '1') } catch (ePk) {}
      BUILD = null
      onBuildDone(server, b)
    }
  }
  function onBuildDone(server, b) {
    try {
      console.info(TAG + ' 흑요석 아레나 생성 완료 — ' + ARENA_DIM + ' (' + ARENA.x + ',' + ARENA.y + ',' + ARENA.z + ') r=' + ARENA.r +
        ' (지름 ' + (ARENA.r * 2) + ') · 기둥 ' + b.pillars + '개 · 행 ' + b.totalRows + ' · ' + (Date.now() - b.startedAt) + 'ms · 포탈 0개')
    } catch (eL) {}
    var pending = PENDING_ENTER
    PENDING_ENTER = []
    var pls = playersOf(server)
    var i, j, q, p, handled = {}
    var bdiff = b.diff || CUR_DIFF
    for (i = 0; i < pending.length; i++) {
      q = pending[i]
      p = null
      for (j = 0; j < pls.length; j++) { if (playerKey(pls[j]) === q.key) { p = pls[j]; break } }
      if (!p) continue
      handled[q.key] = true
      enterArrive(server, p, q.diff || bdiff)
    }
    if (b.reason === 'rebuild') {
      var sp = spawnDragonAtCenterIfNone(server, bdiff)
      var spd = diffOf(sp.diff || bdiff)
      if (b.requester && !handled[b.requester]) {
        p = null
        for (j = 0; j < pls.length; j++) { if (playerKey(pls[j]) === b.requester) { p = pls[j]; break } }
        if (p) {
          replyTo(p, '§5[삼두 흑요석 드래곤] §f아레나 재생성 완료 — 기둥 ' + b.pillars + '개 · 드래곤 ' +
            (sp.spawned ? '1마리 재소환(아레나 정중앙 · ' + spd.name + ' · 체력 ' + fmtNum(spd.hp) + ')' : (sp.count > 0 ? sp.count + '마리 유지' : '소환 실패')))
        }
      }
    }
  }
  function queuePendingEnter(p, rebuild, diffId) {
    var k = playerKey(p)
    for (var i = 0; i < PENDING_ENTER.length; i++) {
      if (PENDING_ENTER[i].key === k) {
        if (rebuild) PENDING_ENTER[i].rebuild = true
        if (diffId) PENDING_ENTER[i].diff = normDiff(diffId)
        return
      }
    }
    PENDING_ENTER.push({ key: k, name: nameOf(p), rebuild: !!rebuild, diff: normDiff(diffId || CUR_DIFF) })
  }
  // 입장 전 위치 기억 (dim·x·y·z·yaw·pitch)
  function captureEntryPos(p) {
    if (!p) return false
    var k = playerKey(p)
    if (!k) return false
    var x = Number(p.x), y = Number(p.y), z = Number(p.z)
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return false
    var yaw = 0, pitch = 0
    try { yaw = Number(p.getYaw()) } catch (e0) { try { yaw = Number(p.getYRot()) } catch (e1) {} }
    try { pitch = Number(p.getPitch()) } catch (e2) { try { pitch = Number(p.getXRot()) } catch (e3) {} }
    if (!isFinite(yaw)) yaw = 0
    if (!isFinite(pitch)) pitch = 0
    ENTRY_POS[k] = { dim: entityDimId(p) || ARENA_DIM, x: x, y: y, z: z, yaw: yaw, pitch: pitch }
    return true
  }
  // 아레나 남쪽 입장 지점으로 이동 + 중앙 드래곤 1마리 보장(중복 소환 금지)
  function enterArrive(server, p, diffId) {
    if (!server || !p) return false
    var A = ARENA
    var dReq = diffOf(diffId || CUR_DIFF)
    var ex = A.x + A.entry.dx + 0.5
    var ey = A.y + 1
    var ez = A.z + A.entry.dz + 0.5
    try { server.runCommandSilent('execute in ' + ARENA_DIM + ' run tp ' + nameOf(p) + ' ' + ex + ' ' + ey + ' ' + ez + ' 180 0') } catch (eTp) { logWarn('tp_enter', eTp) }
    var sp = spawnDragonAtCenterIfNone(server, dReq.id)
    var spd = diffOf(sp.diff || dReq.id)
    replyTo(p, '§5[삼두 흑요석 드래곤] §f「흑요석 투기장」 남쪽 입장 지점으로 이동했습니다. §7(r=' + A.r + ' · 지름 ' + (A.r * 2) + ' · 포탈 없음 · 난이도 ' + dReq.name + ')')
    if (sp.spawned) {
      replyTo(p, '§7 · 아레나 정중앙에 ' + BOSS_NAME + '이(가) 깨어났습니다. §f[' + spd.name + '] 체력 ' + fmtNum(spd.hp) + ' §7· 피해 ×' + Number(spd.dmgMult).toFixed(2) + ' · 포격 쿨 ' + cdSecOf(spd) + '초 §7· /드래곤 정보 · 퇴장: /드래곤 퇴장 · /RRPG보스 나가기')
    } else if (sp.count > 0) {
      replyTo(p, '§7 · 아레나에 이미 ' + BOSS_NAME + ' ' + sp.count + '마리가 있어 추가 소환하지 않았습니다. §f(현재 난이도: ' + spd.name + ' · 체력 ' + fmtNum(spd.hp) + ')')
      if (spd.id !== dReq.id) {
        replyTo(p, '§e · 요청한 난이도(' + dReq.name + ')와 다릅니다 — /드래곤 재생성 ' + dReq.name + ' 로 다시 소환할 수 있습니다.')
      }
    } else {
      replyTo(p, '§c · 드래곤 소환에 실패했습니다 — 서버 로그를 확인하세요.')
    }
    return true
  }
  // 입장 전 위치로 복귀 — /드래곤 퇴장 · /드래곤 나가기 · /RRPG보스 나가기(드래곤 아레나 안일 때)
  function leaveArena(server, p) {
    if (!server || !p) return false
    var k = playerKey(p)
    var e = ENTRY_POS[k]
    if (!e) {
      replyTo(p, '§e[드래곤] 기억된 입장 위치가 없습니다 — /드래곤 입장으로 아레나에 들어온 뒤 사용하세요.')
      return false
    }
    var lv = null
    try { lv = server.getLevel(e.dim) } catch (eLv) { lv = null }
    if (!lv) {
      replyTo(p, '§c[드래곤] 복귀할 차원을 찾을 수 없습니다: ' + e.dim)
      return false
    }
    try {
      server.runCommandSilent('execute in ' + e.dim + ' run tp ' + nameOf(p) + ' ' + e.x + ' ' + e.y + ' ' + e.z + ' ' + e.yaw + ' ' + e.pitch)
    } catch (eTp) { logWarn('tp_leave', eTp); return false }
    try { delete ENTRY_POS[k] } catch (eDel) {}
    replyTo(p, '§5[삼두 흑요석 드래곤] §f입장했던 자리로 돌아왔습니다. §7(' + e.dim + ' · ' + fmtPos(e.x) + ', ' + fmtPos(e.y) + ', ' + fmtPos(e.z) + ')')
    return true
  }
  function ensureArena(server) {
    if (arenaReady(server)) return true
    startBuildJob(server, false, 'ensure', '')
    return false
  }

  // ── /드래곤 소환 [거리] · /드래곤 소환 <쉬움|보통|어려움> [거리] ──
  function doSummon(ctx, dist, diffId) {
    var server = cmdServer(ctx)
    var p = cmdSource(ctx)
    if (!server || !p) { reply(ctx, '§c[드래곤] 플레이어만 사용할 수 있습니다.'); return 0 }
    var dd = diffOf(diffId || 'normal')
    var dim = entityDimId(p)
    if (!dim) dim = 'minecraft:overworld'
    var px = Number(p.x), py = Number(p.y), pz = Number(p.z)
    var dx = 0, dz = 1
    try {
      var look = p.getLookAngle()
      if (look) {
        var lx = Number(look.x), lz = Number(look.z)
        var lh = Math.sqrt(lx * lx + lz * lz)
        if (lh > 0.0001) { dx = lx / lh; dz = lz / lh }
      }
    } catch (eLook) {}
    var d = Math.max(MIN_DIST, Math.min(MAX_DIST, Number(dist) || DEFAULT_DIST))
    var sx = Math.round((px + dx * d) * 100) / 100
    var sy = Math.round(py * 100) / 100
    var sz = Math.round((pz + dz * d) * 100) / 100
    var c = 'execute in ' + dim + ' run summon ' + MOB_ID + ' ' + sx + ' ' + sy + ' ' + sz +
      ' {Tags:["' + DRAGON_TAG + '"],PersistenceRequired:1b,CustomNameVisible:0b,' + diffAttrNbt(dd) + '}'
    try { server.runCommandSilent(c) } catch (eCmd) { logWarn('summon', eCmd) }
    var level = server.getLevel(dim)
    var ent = nearestDragon(level, sx, sy, sz, 8)
    if (!ent) {
      reply(ctx, '§c[드래곤] 소환에 실패했습니다 — ' + dim + ' (' + sx + ', ' + sy + ', ' + sz + ') · 서버 로그를 확인하세요.')
      return 0
    }
    applyDragonDiff(ent, dd.id)
    var hp = '?', mx = '?'
    try { hp = fmtNum(ent.getHealth()) } catch (eH) {}
    try { mx = fmtNum(ent.getMaxHealth()) } catch (eM) {}
    reply(ctx, '§5[삼두 흑요석 드래곤] §f[' + dd.name + '] 소환 완료 — ' + dim + ' (' + fmtPos(sx) + ', ' + fmtPos(sy) + ', ' + fmtPos(sz) + ')')
    reply(ctx, '§7 · 체력 ' + hp + ' / ' + mx + ' · 방어 ' + (Number(dd.armor) || 0) + ' (RRPG ' + Math.round((Number(dd.armor) || 0) / ((Number(dd.armor) || 0) + 50) * 1000) / 10 + '%) · 넉백 면역 · 1페이즈 근접/포격 · 제거: /드래곤 제거')
    return 1
  }

  // ── /드래곤 제거 [전체] ───────────────────────────────────────
  function collectDims(server, p) {
    var out = []
    var seen = {}
    var i
    function addDim(id) {
      if (!id) return
      if (seen[id]) return
      seen[id] = true
      out.push(String(id))
    }
    for (i = 0; i < KNOWN_DIMS.length; i++) addDim(KNOWN_DIMS[i])
    addDim(entityDimId(p))
    var pls = playersOf(server)
    for (i = 0; i < pls.length; i++) addDim(entityDimId(pls[i]))
    return out
  }
  function doRemove(ctx, allDims) {
    var server = cmdServer(ctx)
    var p = cmdSource(ctx)
    if (!server) return 0
    var dims = []
    if (allDims) dims = collectDims(server, p)
    else dims.push(entityDimId(p) || 'minecraft:overworld')
    var total = 0
    var detail = []
    for (var i = 0; i < dims.length; i++) {
      var lv = null
      try { lv = server.getLevel(dims[i]) } catch (eLv) { lv = null }
      if (!lv) continue
      var list = dragonsOf(lv)
      if (list.length === 0) continue
      var n = 0
      for (var j = 0; j < list.length; j++) {
        try { list[j].discard(); n++ } catch (eD) {}
      }
      if (n > 0) {
        total += n
        detail.push(dims[i] + ' ' + n + '마리')
      }
    }
    if (total === 0) {
      reply(ctx, '§7[드래곤] ' + (allDims ? '모든 차원에 ' : dims[0] + '에 ') + '제거할 삼두 흑요석 드래곤이 없습니다.')
      return 1
    }
    reply(ctx, '§5[드래곤] §f삼두 흑요석 드래곤 ' + total + '마리 제거 — ' + detail.join(', '))
    return 1
  }

  // ── /드래곤 정보 ──────────────────────────────────────────────
  function doInfo(ctx) {
    var server = cmdServer(ctx)
    var p = cmdSource(ctx)
    if (!server) return 0
    var dim = p ? entityDimId(p) : 'minecraft:overworld'
    if (!dim) dim = 'minecraft:overworld'
    var level = server.getLevel(dim)
    var list = dragonsOf(level)
    reply(ctx, '§5[삼두 흑요석 드래곤] §f' + dim + ' — ' + list.length + '마리')
    if (list.length === 0) {
      reply(ctx, '§7 · 입장: /드래곤 입장 (또는 /rrpg보스 입장 드래곤) — 전용 흑요석 아레나 ' + ARENA_DIM + ' (' + ARENA.x + ',' + ARENA.y + ',' + ARENA.z + ') r=' + ARENA.r)
      reply(ctx, '§7 · 소환: /드래곤 소환 [거리 ' + MIN_DIST + '~' + MAX_DIST + ', 기본 ' + DEFAULT_DIST + '] (현재 차원 어디서나)')
      return 1
    }
    var near = p ? nearestOf(list, Number(p.x), Number(p.y), Number(p.z)) : list[0]
    var diffId = dragonDiffOf(near)
    var nd = diffOf(diffId)
    var hp = '?', mx = '?', armor = '?'
    try { hp = fmtNum(near.getHealth()) } catch (eH) {}
    try { mx = fmtNum(near.getMaxHealth()) } catch (eM) {}
    try {
      var defAttr = attrOf(near, 'ARMOR_TOUGHNESS')
      armor = defAttr ? fmtNum(defAttr.getValue()) : fmtNum(nd.armor || 0)
    } catch (eA) { armor = fmtNum(nd.armor || 0) }
    var tgt = null
    try { tgt = near.getTarget() } catch (eT) { tgt = null }
    var tgtText = (tgt && String(tgt) !== 'null') ? nameOf(tgt) : '없음'
    var atk = 0, bcd = 0
    try { atk = Number(near.getAttackTicks()) } catch (eAtk) {}
    try { bcd = Number(near.getBarrageCooldown()) } catch (eBcd) {}
    var state = '대기'
    if (atk > 0) state = '공격 모션 (' + atk + '틱)'
    else if (bcd > 0) state = '포격 쿨 ' + (Math.round(bcd / 20 * 10) / 10) + '초'
    else if (tgt && String(tgt) !== 'null') state = '교전 중'
    reply(ctx, '§7 · 난이도 §f' + nd.name + ' §7· 체력 §f' + hp + ' §7/ §f' + mx + ' §7· 방어 §f' + armor + ' §7· 위치 §f(' + fmtPos(near.x) + ', ' + fmtPos(near.y) + ', ' + fmtPos(near.z) + ')')
    reply(ctx, '§7 · 대상 §f' + tgtText + ' §7· 상태 §f' + state + ' §7· 넉백 면역 §fON §7· 원거리 소멸 §fOFF §7· 드롭 §f0')
    reply(ctx, '§7 · 피해 ×' + Number(nd.dmgMult).toFixed(2) + ' · 포격 쿨 ' + cdSecOf(nd) + '초 §8(기본 5초) §7· 테스트: /드래곤 포격 · /드래곤 제거 · /드래곤 제거 전체')
    reply(ctx, '§7 · 난이도 변경: /드래곤 재생성 <쉬움|보통|어려움>')
    return 1
  }

  // ── /드래곤 포격 ──────────────────────────────────────────────
  function doBarrage(ctx) {
    var server = cmdServer(ctx)
    var p = cmdSource(ctx)
    if (!server || !p) { reply(ctx, '§c[드래곤] 플레이어만 사용할 수 있습니다.'); return 0 }
    var dim = entityDimId(p)
    var level = server.getLevel(dim)
    var d = nearestDragon(level, Number(p.x), Number(p.y), Number(p.z), SEARCH_RADIUS)
    if (!d) {
      reply(ctx, '§e[드래곤] 반경 ' + SEARCH_RADIUS + '블록 안에 삼두 흑요석 드래곤이 없습니다. 먼저 /드래곤 소환')
      return 0
    }
    var target = null
    try { target = d.getTarget() } catch (e0) { target = null }
    if (!target || String(target) === 'null') {
      target = p
      try { d.setTarget(p) } catch (e1) {}
    }
    var ok = false
    try { ok = !!d.forceBarrageAt(target) } catch (e2) { logWarn('barrage', e2) }
    if (!ok) {
      reply(ctx, '§c[드래곤] 포격 실패 — 서버 로그를 확인하세요.')
      return 0
    }
    var dist = 0
    try { dist = Math.round(Math.sqrt(d.distanceToSqr(target))) } catch (e3) { dist = 0 }
    var dgDef = diffOf(dragonDiffOf(d))
    reply(ctx, '§5[드래곤] §f3두 포격 발사 → 대상 §b' + nameOf(target) + ' §7(거리 ' + dist + '블록 · 난이도 ' + dgDef.name + ' · 쿨 ' + cdSecOf(dgDef) + '초)')
    return 1
  }

  // ── /드래곤 입장 · 퇴장 · 나가기 · 재생성 ──────────────────────
  function enterFromCommand(ctx, server, p, diffId) {
    if (!server || !p) return 0
    var diff = normDiff(diffId || DEFAULT_DIFF)
    CUR_DIFF = diff
    var dd = diffOf(diff)
    // 입장 전 위치 기억 — 이미 아레나 안이면 기존 기억을 덮어쓰지 않는다
    if (!inArena(p)) captureEntryPos(p)
    // 아레나에 다른 난이도의 드래곤이 있고 아무도 없다면 — 요청한 난이도로 교체 소환
    var lv0 = null
    try { lv0 = server.getLevel(ARENA_DIM) } catch (eLv0) { lv0 = null }
    if (lv0 && arenaReady(server)) {
      var have = arenaDragons(lv0)
      if (have.length > 0 && dragonDiffOf(have[0]) !== diff && !anyPlayerInArena(server)) {
        for (var hi = 0; hi < have.length; hi++) { try { have[hi].discard() } catch (eD0) {} }
      }
    }
    if (arenaReady(server)) {
      enterArrive(server, p, diff)
      return 1
    }
    queuePendingEnter(p, false, diff)
    startBuildJob(server, false, 'enter', playerKey(p), diff)
    stepBuild(server)   // 첫 분량 즉시 처리 — 나머지는 틱 분할
    reply(ctx, '§5[삼두 흑요석 드래곤] §f전용 흑요석 아레나 「흑요석 투기장」을 생성하는 중입니다… (r=' + ARENA.r + ' · 지름 ' + (ARENA.r * 2) + ' · 난이도 ' + dd.name + ' · 약 1초)')
    reply(ctx, '§7 · 생성이 끝나면 남쪽 입장 지점으로 이동하고 아레나 정중앙에 드래곤 1마리(' + dd.name + ' · 체력 ' + fmtNum(dd.hp) + ')가 깨어납니다.')
    return 1
  }
  function doEnter(ctx, diffId) {
    var server = cmdServer(ctx)
    var p = cmdSource(ctx)
    if (!server || !p) { reply(ctx, '§c[드래곤] 플레이어만 사용할 수 있습니다.'); return 0 }
    return enterFromCommand(ctx, server, p, diffId || DEFAULT_DIFF)
  }
  function doLeave(ctx) {
    var server = cmdServer(ctx)
    var p = cmdSource(ctx)
    if (!server || !p) { reply(ctx, '§c[드래곤] 플레이어만 사용할 수 있습니다.'); return 0 }
    return leaveArena(server, p) ? 1 : 0
  }
  function doRebuild(ctx, diffId) {
    var server = cmdServer(ctx)
    var p = cmdSource(ctx)
    if (!server) return 0
    if (BUILD) { reply(ctx, '§e[드래곤] 이미 아레나를 생성/재생성하는 중입니다 — 잠시 후 다시 시도하세요.'); return 0 }
    var diff = normDiff(diffId || CUR_DIFF)
    CUR_DIFF = diff
    var dd = diffOf(diff)
    var level = null
    try { level = server.getLevel(ARENA_DIM) } catch (eLv) { level = null }
    var removed = 0
    if (level) {
      var old = arenaDragons(level)
      for (var i = 0; i < old.length; i++) {
        try { old[i].discard(); removed++ } catch (eD) {}
      }
    }
    try { server.persistentData.putString(ARENA_KEY, '0') } catch (ePk) {}
    if (p && inArena(p)) queuePendingEnter(p, true, diff)
    startBuildJob(server, true, 'rebuild', p ? playerKey(p) : '', diff)
    stepBuild(server)
    reply(ctx, '§5[삼두 흑요석 드래곤] §f아레나 재생성 시작[' + dd.name + '] — 기존 드래곤 ' + removed + '마리 제거 · 강제 리빌드 중(r=' + ARENA.r + ' · 지름 ' + (ARENA.r * 2) + ' · 약 1초)…')
    return 1
  }

  // ── 난이도별 포격 쿨다운 ─────────────────────────────────────────
  //   Java 기본 포격 쿨 = barrageCd 100틱(5초). 모드 소스는 건드리지 않고(병렬 작업 보호)
  //   Java 필드 barrageCd 를 리플렉션으로 덮어쓴다 — 쉬움 160틱(8초 여유) · 어려움 60틱(3초 단축) · 보통은 손대지 않는다.
  //   드래곤이 포격을 발사하면 Java 가 barrageCd 를 새로 100 이상으로 세팅한다 — 그 순간(쿨 상승)을 감지해 난이도 쿨로 바꾼다.
  function dragonKey(ent) {
    if (!ent) return ''
    try { var id = Number(ent.getId()); if (isFinite(id)) return 'id:' + Math.floor(id) } catch (e0) {}
    try { var u = String(ent.uuid || ''); if (u && u !== 'undefined') return 'id:' + u } catch (e1) {}
    return 'pos:' + fmtPos(ent.x) + ',' + fmtPos(ent.z)
  }
  function readBarrageCd(ent) {
    try { return Number(ent.getBarrageCooldown()) || 0 } catch (e) { return -1 }
  }
  function setBarrageCd(ent, ticks) {
    if (!ent) return false
    try {
      var cls = ent.getClass()
      if (!cls) return false
      var f = cls.getDeclaredField('barrageCd')
      f.setAccessible(true)
      f.setInt(ent, Math.max(0, Math.floor(Number(ticks) || 0)))
      return true
    } catch (e0) {}
    return false
  }
  function tickDragonDiff(server) {
    var level = null
    try { level = server ? server.getLevel(ARENA_DIM) : null } catch (eLv) { level = null }
    if (!level) return
    var list = dragonsOf(level)
    if (list.length === 0) { if (Object.keys(LAST_CD).length > 0) LAST_CD = {}; return }
    for (var i = 0; i < list.length; i++) {
      var d = list[i]
      var key = dragonKey(d)
      var diff = dragonDiffOf(d)
      var cd = readBarrageCd(d)
      if (cd < 0) continue
      var prev = (LAST_CD[key] === undefined) ? 0 : Number(LAST_CD[key])
      var want = Number(diffOf(diff).barrageCd) || 100
      if (diff !== 'normal' && cd > prev && cd >= 100) {
        if (cd !== want) {
          if (setBarrageCd(d, want)) cd = want
          else if (!DIFF_WARNED) {
            DIFF_WARNED = true
            try { console.error(TAG + ' barrageCd 리플렉션 실패 — 포격 쿨 난이도 보정을 건너뜁니다') } catch (eW) {}
          }
        }
      }
      LAST_CD[key] = cd
    }
  }

  // ── 2026-12-25 드래곤 패턴 3D 연출 (형락님 "보스들도 공격들 모션이랑 3d이펙트 저걸로 교체" · "사각형 패턴") ──
  //   Java 몹의 attackTicks 를 읽어 전조·착탄 타이밍에 맞춰 RaksFx 사각 타일(진홍/황금) + 수직 빛기둥 + 사각 충격파를 보낸다.
  //   · 근접(삼두 물기)   : 전방 정사각 타일(half 11 = 22×22블록) 0.8초 예고 → 착탄 빛기둥 + 사각 충격파
  //   · 포격(흑요석 화염구): 3두 앞 정사각 타일 0.7초 예고 → 발사 순간 대상 위치 조준 사각 타일 → 착탄 빛기둥
  //   · 바닐라 파티클 0 — 전부 RaksFx 3D (rpg:boss_spore 채널 재사용 · 클라 RpgBossSpore_Client.applyFx 가 RaksFx 호출).
  var DR_FX = {}
  var DR_FX_TICK = 0
  var DR_FX_CH = 'rpg:boss_spore'
  var DR_FX_HEIGHT = 30
  var DR_DEG = Math.PI / 180
  function drSnap(v) { return Math.round(Number(v) || 0) }
  function drEdge(v, h) { return Math.round(Number(v) || 0) - h }
  function drFxTo(p, payload) {
    if (!p || typeof p.sendData !== 'function') return false
    try { p.sendData(DR_FX_CH, payload); return true } catch (e) { return false }
  }
  function drFxPlayers(server) {
    var out = []
    var all = playersOf(server)
    for (var i = 0; i < all.length; i++) {
      var p = all[i]
      if (!p) continue
      if (entityDimId(p) !== ARENA_DIM) continue
      var dx = Number(p.x) - ARENA.x, dz = Number(p.z) - ARENA.z
      if (dx * dx + dz * dz > (ARENA.r + 14) * (ARENA.r + 14)) continue
      out.push(p)
    }
    return out
  }
  function drSquare(list, rawX, y, rawZ, half, durMs, delayMs, color, accent, mode) {
    var h = Math.max(0.25, Number(half) || 1)
    var cx = drEdge(rawX, h) + h, cz = drEdge(rawZ, h) + h
    var pl = { act: 'tele', shape: 'square', x: cx, y: y, z: cz, r: h, durMs: durMs, delayMs: delayMs || 0, color: color, color2: accent, mode: mode || 0 }
    for (var i = 0; i < list.length; i++) drFxTo(list[i], pl)
  }
  function drBeam(list, rawX, y, rawZ, half, height, delayMs, color, core) {
    var h = Math.max(0.25, Number(half) || 1)
    var cx = drEdge(rawX, h) + h, cz = drEdge(rawZ, h) + h
    var cc = (core === undefined || core === null) ? 0xFFF4D2 : core
    var pl1 = { act: 'tele', shape: 'beam', x: cx, y: y, z: cz, r: Math.max(0.30, h * 0.42), inner: height || DR_FX_HEIGHT, durMs: 430, delayMs: delayMs || 0, color: color, color2: cc }
    var pl2 = { act: 'impact', shape: 'square', x: cx, y: y, z: cz, r: h + 0.4, durMs: 420, delayMs: delayMs || 0, color: color, color2: cc }
    for (var i = 0; i < list.length; i++) { drFxTo(list[i], pl1); drFxTo(list[i], pl2) }
  }
  function drShake(list, power, ms) {
    var pl = { act: 'shake', power: power, ms: ms }
    for (var i = 0; i < list.length; i++) drFxTo(list[i], pl)
  }
  // ── 2026-12-25 보스 내려찍기 3D 이펙트 — 드래곤 = 딥 퍼플(몸통) / 청백(날) 양 날개 곡선 리본 ──
  var SLAM_DRAGON_MAIN = 0x7C4DFF, SLAM_DRAGON_ACCENT = 0xCFE9FF
  //   궤적 지속 = 예고 × 1.25 → t=0.80 에서 정확히 지면 도달(착탄), 나머지 20% 는 잔상 페이드아웃
  function drSlamTrail(list, rawX, y, rawZ, half, telegraphMs, delayMs, yawRad, color, accent, style) {
    var h = Math.max(0.25, Number(half) || 1)
    var cx = drEdge(rawX, h) + h, cz = drEdge(rawZ, h) + h
    var pl = { act: 'tele', shape: 'slam_trail', x: cx, y: y, z: cz, r: h, inner: h * 2.0, dirRad: Number(yawRad) || 0, durMs: Math.round(Number(telegraphMs) * 1.25), delayMs: delayMs || 0, color: color, color2: accent, mode: style || 1 }
    for (var i = 0; i < list.length; i++) drFxTo(list[i], pl)
  }
  //   착탄: 발광 사각 테두리 충격파 확산 + 안쪽 계단 바위 균열 · 솟구치는 3D 블록 파편 (시각 전용 — 월드 블록 파괴 0)
  function drSlamImpact(list, rawX, y, rawZ, half, delayMs, color, accent, style) {
    var h = Math.max(0.25, Number(half) || 1)
    var cx = drEdge(rawX, h) + h, cz = drEdge(rawZ, h) + h
    var pl = { act: 'impact', shape: 'slam_impact', x: cx, y: y, z: cz, r: h, durMs: 920, delayMs: delayMs || 0, color: color, color2: accent, mode: style || 1 }
    for (var i = 0; i < list.length; i++) drFxTo(list[i], pl)
  }
  function tickDragonFx(server) {
    var level = null
    try { level = server ? server.getLevel(ARENA_DIM) : null } catch (e0) { level = null }
    if (!level) return
    DR_FX_TICK++
    var list = dragonsOf(level)
    if (list.length === 0) { if (Object.keys(DR_FX).length > 0) DR_FX = {}; return }
    var pls = drFxPlayers(server)
    if (pls.length === 0) return
    var gy = ARENA.y
    for (var di = 0; di < list.length; di++) {
      var d = list[di]
      var key = dragonKey(d)
      var st = DR_FX[key]
      if (!st) { st = { prev: 0, pend: [], barrage: false }; DR_FX[key] = st }
      var at = 0
      try { at = Number(d.getAttackTicks()) || 0 } catch (eAt) { at = 0 }
      // 1) 예약된 착탄 — 내려찍기는 사각 충격파·블록 파편, 그 외 포격은 빛기둥 + 사각 충격파
      for (var pi = st.pend.length - 1; pi >= 0; pi--) {
        if (DR_FX_TICK < st.pend[pi].due) continue
        var pe = st.pend[pi]
        st.pend.splice(pi, 1)
        if (pe.slam) drSlamImpact(pls, pe.x, gy, pe.z, pe.half, 0, SLAM_DRAGON_MAIN, SLAM_DRAGON_ACCENT, 1)
        else drBeam(pls, pe.x, gy, pe.z, pe.half, pe.height || DR_FX_HEIGHT, 0, pe.color, pe.core)
        if (pe.shake) drShake(pls, pe.shake, pe.shakeMs || 180)
      }
      var bx = Number(d.x) || 0, bz = Number(d.z) || 0
      var yaw = 0
      try { yaw = Number(typeof d.getYaw === 'function' ? d.getYaw() : d.getYRot()) || 0 } catch (eYaw) { yaw = 0 }
      var fwx = -Math.sin(yaw * DR_DEG), fwz = Math.cos(yaw * DR_DEG)
      // 2) 공격 모션 시작 감지 (attackTicks 상승)
      if (at > st.prev) {
        if (at >= 50) {
          // 근접 — 삼두 물기: 전방 정사각 타일 (half 11 = 22×22블록) 0.8초 예고 + 양 날개 곡선 리본 궤적
          var mx = bx + fwx * 14, mz = bz + fwz * 14
          drSquare(pls, mx, gy, mz, 11, 800, 0, 0xF22D4E, 0xFFE9A8, 1)
          drSlamTrail(pls, mx, gy, mz, 11, 800, 0, yaw * DR_DEG, SLAM_DRAGON_MAIN, SLAM_DRAGON_ACCENT, 1)
          st.pend.push({ due: DR_FX_TICK + 16, x: mx, z: mz, half: 11, color: 0xF22D4E, core: 0xFFE9A8, shake: 0.85, shakeMs: 240, slam: true })
          st.barrage = false
        } else if (at >= 40) {
          // 포격 전조 — 3두 입 앞 정사각 타일 (좌/중/우) 0.7초 예고
          var hx = bx + fwx * 13, hz = bz + fwz * 13
          var sdx = -fwz, sdz = fwx
          for (var hi = -1; hi <= 1; hi++) {
            var ox = hx + sdx * hi * 4.4, oz = hz + sdz * hi * 4.4
            drSquare(pls, ox, gy, oz, 2, 700, 0, 0xF22D4E, 0xFFE9A8, 1)
            st.pend.push({ due: DR_FX_TICK + 14, x: ox, z: oz, half: 2, color: 0xF22D4E, core: 0xFFE9A8, height: 22 })
          }
          st.barrage = true
        }
      }
      // 3) 포격 발사 순간 — 대상 위치 조준 사각 타일 + 착탄 예약
      if (st.barrage && st.prev > 30 && at <= 30) {
        st.barrage = false
        var tgt = null
        var bestD = 1e18
        for (var qi = 0; qi < pls.length; qi++) {
          var q = pls[qi]
          var qdx = Number(q.x) - bx, qdz = Number(q.z) - bz
          var qd = qdx * qdx + qdz * qdz
          if (qd < bestD) { bestD = qd; tgt = q }
        }
        if (tgt) {
          var tx = Number(tgt.x), tz = Number(tgt.z)
          drSquare(pls, tx, gy, tz, 4, 1100, 0, 0xF22D4E, 0xFFE07A, 1)
          st.pend.push({ due: DR_FX_TICK + 22, x: tx, z: tz, half: 4, color: 0xF22D4E, core: 0xFFE9A8, shake: 0.45, shakeMs: 160 })
        }
      }
      st.prev = at
    }
  }

  // ── 난이도별 피해 배율 — 포격 화염구(DragonFireball → AreaEffectCloud) ──
  //   근접(물기)은 ATTACK_DAMAGE 속성(쉬움 27 · 보통 45 · 어려움 60.75)이 이미 처리하므로 건너뛴다.
  //   바닐라 고정 피해인 포격 화염구/구름 피해만 beforeHurt 에서 ×0.60 / ×1.35 로 보정한다.
  function dragonProjectileHurt(event) {
    if (!event) return 0
    var target = null
    try { target = event.entity } catch (e0) {}
    if (!target) { try { target = event.getEntity() } catch (e1) {} }
    if (!target) return 0
    var source = null
    try { source = event.source } catch (e2) {}
    if (!source) { try { source = event.getSource() } catch (e3) {} }
    if (!source) return 0
    var attacker = null, direct = null, msg = ''
    try { attacker = source.getEntity() } catch (e4) { attacker = null }
    try { direct = source.getDirectEntity() } catch (e5) { direct = null }
    try { msg = String(source.getMsgId() || '') } catch (e6) { msg = '' }
    if (!attacker || !isDragon(attacker)) return 0
    var dt = direct ? entityTypeId(direct) : ''
    var isFireball = (dt === 'minecraft:dragon_fireball' || dt === 'minecraft:area_effect_cloud' || msg === 'indirectMagic' || msg === 'fireball')
    if (!isFireball) return 0          // 근접(물기) — 속성 배율이 이미 적용됨
    var diff = dragonDiffOf(attacker)
    var d = diffOf(diff)
    var mult = Number(d.dmgMult) || 1
    if (Math.abs(mult - 1) < 0.0001) return 0
    var dmg = 0
    try { dmg = Number(event.getDamage()) } catch (e7) { dmg = 0 }
    if (!(dmg > 0)) return 0
    var out = Math.round(dmg * mult * 100) / 100
    try { if (typeof event.setDamage === 'function') { event.setDamage(out); return out } } catch (e8) {}
    try { event.damage = out; return out } catch (e9) {}
    return 0
  }

  // ── 틱: 아레나 빌드 작업 진행 + 난이도별 포격 쿨 보정 ───────────
  try {
    ServerEvents.tick(function (event) {
      var server = null
      try { server = event.server } catch (e0) { server = null }
      if (!server) return
      if (BUILD) { try { stepBuild(server) } catch (eBuild) { warnOnce('build_tick', eBuild) } }
      try { tickDragonDiff(server) } catch (eDiffTick) { warnOnce('diff_tick', eDiffTick) }
      try { tickDragonFx(server) } catch (eFxTick) { warnOnce('fx_tick', eFxTick) }
    })
  } catch (eRegTick) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eRegTick) }

  // ── 난이도별 피해 보정 — 플레이어 피격 beforeHurt ────────────────
  try {
    EntityEvents.beforeHurt(function (event) {
      try { dragonProjectileHurt(event) } catch (eHurtD) { warnOnce('beforeHurt', eHurtD) }
    })
  } catch (eRegHurt) { /* EntityEvents 없음 — 목 환경 */ }

  // ── 명령어 등록 ───────────────────────────────────────────────
  try {
    ServerEvents.commandRegistry(function (event) {
      var C = event.commands
      function opReq(source) { return source.hasPermission(2) }
      function usage(ctx) {
        reply(ctx, '§5[삼두 흑요석 드래곤] §fOP 테스트 명령어 · 난이도 3단계 (쉬움/보통/어려움)')
        reply(ctx, '§7  /드래곤 입장 [쉬움|보통|어려움]  §8— 전용 흑요석 아레나(r=' + ARENA.r + ' · 지름 ' + (ARENA.r * 2) + ') 남쪽 입장 · 중앙 드래곤 1마리(기본 쉬움)')
        reply(ctx, '§7  /rrpg보스 입장 드래곤 [쉬움|보통|어려움]  §8— 같은 아레나 입장 (/rrpg보스 입장 균사체기사 = 균사체 포자 군주 · /rrpg보스 입장 기사 = 강철 기사)')
        reply(ctx, '§7  /드래곤 퇴장 | /드래곤 나가기  §8— 입장 전 위치로 복귀 (/RRPG보스 나가기도 동일)')
        reply(ctx, '§7  /드래곤 재생성 [쉬움|보통|어려움]  §8— 아레나 강제 리빌드 + 드래곤 초기화(1마리 재소환)')
        reply(ctx, '§7  /드래곤 소환 [쉬움|보통|어려움] [거리 ' + MIN_DIST + '~' + MAX_DIST + ']  §8— 바라보는 방향 거리(기본 ' + DEFAULT_DIST + ') 블록 앞에 소환(기본 보통)')
        reply(ctx, '§7  /드래곤 제거 [전체]  §8— 이 차원(전체 = 모든 차원)의 드래곤 제거')
        reply(ctx, '§7  /드래곤 정보  §8— 드래곤 수 · 난이도 · 체력/방어/위치/대상/포격 쿨')
        reply(ctx, '§7  /드래곤 포격  §8— 가장 가까운 드래곤이 즉시 3발 포격')
        reply(ctx, '§7  /드래곤소환 [거리]  §8— /드래곤 소환 단축')
        reply(ctx, '§8  · 난이도: 쉬움 18,000 HP · 피해 ×0.60 · 포격 8초 여유 / 보통 30,000 HP · ×1.00 · 5초 / 어려움 52,000 HP · ×1.35 · 3초 단축')
        return 1
      }

      var root = C.literal('드래곤')
      root.requires(opReq)
      root.executes(usage)

      var enterNode = C.literal('입장')
      enterNode.requires(opReq)
      enterNode.executes(function (ctx) { return doEnter(ctx, DEFAULT_DIFF) })
      enterNode.then(C.literal('쉬움').executes(function (ctx) { return doEnter(ctx, 'easy') }))
      enterNode.then(C.literal('보통').executes(function (ctx) { return doEnter(ctx, 'normal') }))
      enterNode.then(C.literal('어려움').executes(function (ctx) { return doEnter(ctx, 'hard') }))
      root.then(enterNode)

      var leaveNode = C.literal('퇴장')
      leaveNode.requires(opReq)
      leaveNode.executes(function (ctx) { return doLeave(ctx) })
      root.then(leaveNode)

      var quitNode = C.literal('나가기')
      quitNode.requires(opReq)
      quitNode.executes(function (ctx) { return doLeave(ctx) })
      root.then(quitNode)

      var rebuildNode = C.literal('재생성')
      rebuildNode.requires(opReq)
      rebuildNode.executes(function (ctx) { return doRebuild(ctx) })
      rebuildNode.then(C.literal('쉬움').executes(function (ctx) { return doRebuild(ctx, 'easy') }))
      rebuildNode.then(C.literal('보통').executes(function (ctx) { return doRebuild(ctx, 'normal') }))
      rebuildNode.then(C.literal('어려움').executes(function (ctx) { return doRebuild(ctx, 'hard') }))
      root.then(rebuildNode)

      var summonNode = C.literal('소환')
      summonNode.requires(opReq)
      summonNode.executes(function (ctx) { return doSummon(ctx, DEFAULT_DIST, 'normal') })
      summonNode.then(C.literal('쉬움').executes(function (ctx) { return doSummon(ctx, DEFAULT_DIST, 'easy') }))
      summonNode.then(C.literal('보통').executes(function (ctx) { return doSummon(ctx, DEFAULT_DIST, 'normal') }))
      summonNode.then(C.literal('어려움').executes(function (ctx) { return doSummon(ctx, DEFAULT_DIST, 'hard') }))
      if (IArg) {
        summonNode.then(C.argument('거리', IArg.integer(MIN_DIST, MAX_DIST)).requires(opReq).executes(function (ctx) {
          return doSummon(ctx, argDist(ctx), 'normal')
        }))
      }
      root.then(summonNode)

      var removeNode = C.literal('제거')
      removeNode.requires(opReq)
      removeNode.executes(function (ctx) { return doRemove(ctx, false) })
      removeNode.then(C.literal('전체').requires(opReq).executes(function (ctx) { return doRemove(ctx, true) }))
      root.then(removeNode)

      root.then(C.literal('정보').requires(opReq).executes(function (ctx) { return doInfo(ctx) }))
      root.then(C.literal('포격').requires(opReq).executes(function (ctx) { return doBarrage(ctx) }))

      event.register(root)

      // 단축: /드래곤소환 [거리]
      var shortRoot = C.literal('드래곤소환')
      shortRoot.requires(opReq)
      shortRoot.executes(function (ctx) { return doSummon(ctx, DEFAULT_DIST, 'normal') })
      if (IArg) {
        shortRoot.then(C.argument('거리', IArg.integer(MIN_DIST, MAX_DIST)).requires(opReq).executes(function (ctx) {
          return doSummon(ctx, argDist(ctx), 'normal')
        }))
      }
      event.register(shortRoot)
    })
  } catch (eRegCmd) {
    console.error(TAG + ' 명령어 등록 실패: ' + eRegCmd)
  }

  // ══════════════════════════════════════════════════════════════
  //  🏰 「보스 던전」 입장 UI 편입 (추가 4번 · 2027-01-02)
  //    · BossDungeon_Client_v1.js 보스 선택 탭 '삼두 흑요석 드래곤' 상태 · 입장 경로.
  //    · 드래곤은 전투 락·재정비 쿨타임이 없는 OP 테스트 아레나다 — 상태는 실제 DIFFS·ARENA 값만 읽고
  //      쿨타임은 항상 0, 입장은 기존 enterArrive/queuePendingEnter 경로를 그대로 쓴다.
  // ══════════════════════════════════════════════════════════════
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
  function diffListText() {
    var parts = []
    for (var i = 0; i < DIFF_ORDER.length; i++) {
      var d = DIFFS[DIFF_ORDER[i]]
      parts.push(d.id + '~' + d.name + '~0')
    }
    return parts.join('|')
  }
  function buildUiState(server, p, diffId) {
    var dk = normDiff(diffId || DEFAULT_DIFF)
    var dd = diffOf(dk)
    var lv = myLevelOf(p)
    var dim = entityDimId(p)
    var okDim = (dim === PAD_DIM) || (dim === ARENA_DIM && inArena(p))
    var reason = okDim ? 'ok' : 'dim'
    return {
      boss: 'dragon', bossKey: 'dragon', bossName: BOSS_NAME, bossSub: '흑요석 투기장',
      levelReq: 0, levelReqBase: 0, diff: dk, diffName: dd.name, fee: 0,
      minPower: 0, recPower: 0, myPower: 0, myLevel: lv, gold: 0,
      dailyLimit: 0, dailyUsed: 0, dailyLeft: 0,
      locked: 0, lockMine: 0, lockOwner: '', lockRemain: 0, lockRemainTxt: '00:00',
      cooldown: 0, cooldownMs: 0, cooldownTotalMs: 0,
      canEnter: reason === 'ok' ? 1 : 0, reason: reason,
      diffList: diffListText(), rewards: '', limitSec: 0,
      stat1Label: '제한 시간', stat1Value: '없음', stat1Tone: 'soft',
      info: '보스 체력~' + fmtNum(dd.hp) + '|공격력~' + String(diffAtk(dd)) + '|RRPG 방어~' + (Number(dd.armor) || 0) + '|3두 포격~' + cdSecOf(dd) + '초',
      footLeftLabel: '제한 시간', footLeftValue: '없음', footLeftTone: 'soft',
      footer: '일일 제한 없음 · 무료 입장 · 퇴장은 /RRPG보스 나가기 · 난이도 변경은 빈 아레나에서'
    }
  }
  // 「보스 던전」 UI [입장하기] — 기존 enterArrive/queuePendingEnter 경로 그대로 (새 입장 규칙 없음)
  function enterFromUi(server, p, diffId) {
    if (!server || !p) return false
    var diff = normDiff(diffId || DEFAULT_DIFF)
    var dim = entityDimId(p)
    if (dim !== PAD_DIM && !(dim === ARENA_DIM && inArena(p))) {
      replyTo(p, '§e[삼두 흑요석 드래곤] 모험 차원에서만 입장할 수 있습니다.')
      return false
    }
    CUR_DIFF = diff
    if (!inArena(p)) captureEntryPos(p)
    var lv0 = null
    try { lv0 = server.getLevel(ARENA_DIM) } catch (eLv0) { lv0 = null }
    if (lv0 && arenaReady(server)) {
      var have = arenaDragons(lv0)
      if (have.length > 0 && dragonDiffOf(have[0]) !== diff && !anyPlayerInArena(server)) {
        for (var hi = 0; hi < have.length; hi++) { try { have[hi].discard() } catch (eD0) {} }
      }
    }
    if (arenaReady(server)) {
      enterArrive(server, p, diff)
      return true
    }
    queuePendingEnter(p, false, diff)
    startBuildJob(server, false, 'enter', playerKey(p), diff)
    stepBuild(server)
    replyTo(p, '§5[삼두 흑요석 드래곤] §f전용 흑요석 아레나 「흑요석 투기장」을 생성하는 중입니다… (난이도 ' + diffOf(diff).name + ' · 약 1초)')
    return true
  }

  // ── QA · /RRPG보스 연결 다리 (기존 global.RpgBossSpore 객체의 속성만 채운다) ──
  var API = {
    ARENA: ARENA,
    arenaDragons: arenaDragons,
    arenaReady: arenaReady,
    isArenaBuilt: isArenaBuilt,
    ensureArena: ensureArena,
    inArena: inArena,
    enterFromCommand: enterFromCommand,
    enterFromUi: enterFromUi,
    buildUiState: buildUiState,
    myLevelOf: myLevelOf,
    enterArrive: enterArrive,
    leave: leaveArena,
    captureEntryPos: captureEntryPos,
    stepTick: stepBuild,
    buildState: function () { return BUILD },
    pendingEnter: function () { return PENDING_ENTER },
    entryPos: function () { return ENTRY_POS },
    spawnDragonAtCenterIfNone: spawnDragonAtCenterIfNone,
    blockIdAt: blockIdAt,
    arenaKey: ARENA_KEY,
    // 2026-12-24 3단계 난이도
    DIFFS: DIFFS,
    DIFF_ORDER: DIFF_ORDER,
    DEFAULT_DIFF: DEFAULT_DIFF,
    diffOf: diffOf,
    normDiff: normDiff,
    curDiff: function () { return CUR_DIFF },
    setCurDiff: function (id) { CUR_DIFF = normDiff(id); return CUR_DIFF },
    applyDragonDiff: applyDragonDiff,
    dragonDiffOf: dragonDiffOf,
    tickDragonDiff: tickDragonDiff,
    tickDragonFx: tickDragonFx,
    DR_FX: function () { return DR_FX },
    setBarrageCd: setBarrageCd,
    readBarrageCd: readBarrageCd,
    dragonProjectileHurt: dragonProjectileHurt,
    anyPlayerInArena: anyPlayerInArena
  }
  try {
    var bridge = (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null
    if (bridge) bridge.dragon = API
  } catch (eBr) { warnOnce('bridge', eBr) }

  console.info(TAG + ' 로드 완료 — OP 테스트 명령어 /드래곤 입장 [쉬움|보통|어려움]·퇴장·나가기·재생성·소환·제거·정보·포격 · /드래곤소환 · ' +
    '전용 흑요석 아레나 ' + ARENA_DIM + ' (' + ARENA.x + ',' + ARENA.y + ',' + ARENA.z + ' · r=' + ARENA.r + ' · 지름 ' + (ARENA.r * 2) + ' · 포탈 0) · ' + MOB_ID + ' · 난이도 쉬움 18,000/보통 30,000/어려움 52,000')
})()
