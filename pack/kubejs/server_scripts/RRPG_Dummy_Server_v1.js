// kubejs/server_scripts/RRPG_Dummy_Server_v1.js
// 🎯 RRPG 안전 광장 딜 측정 허수아비 (추가 9 · 2026-12-22)
//   필요: startup_scripts/RRPG_World_Shared_v1.js (STARTER.village · TOP_Y) — 없으면 기본 좌표 사용
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · RRPG 시작 섬 훈련장(안전지대, STARTER.safeIsland.dummy: 마을 중심 -1000,540 에서 0,-22 —
//     좌표 (-999.5, 65, 518.5))에 훈련용 허수아비를 둔다.
//     ★ 2026-12-24: 투명 좀비 껍데기 → `raks_mobs:training_dummy` (BlockverseStudio 「Wooden Dummy」
//       3D GeckoLib 모델 · Credit: BlockverseStudio (Free release, non-commercial modification allowed)).
//       · Java(TrainingDummy)가 체력 1,000,000 · 타격 직후 전량 회복 · 무적 시간 초기화 · 고정/넉백면역 ·
//         무음 · 피격 시 GeckoLib "damaged" 애니메이션 · 스폰 직후 "spawn" 등장 모션을 담당한다.
//       · 기존 armor_stand · 좀비 허수아비(rrpg_dummy)는 유지 루프가 정리하고 새 허수아비로 교체한다.
//         (2026-12-22 기록: armor_stand 는 기사 타격으로 부서져 드롭되고 체력 피해가 없어 DPS 집계 불가 →
//          피해를 정상으로 받으면서 죽지 않는 표적으로 교체했다.)
//   · 타격해도 죽지 않는다: 최대 체력 +999,980(총 1,000,000) · 매 타격 직후 체력 전량 회복 ·
//     무적 시간(invulnerableTime) 초기화로 연타도 그대로 집계.
//   · 머리 위 텍스트 디스플레이 4줄(실시간):
//       훈련 허수아비
//       마지막 타격: 12.3
//       최근 5초 DPS: 45.6      (최근 5,000ms 안에 들어온 피해 합 ÷ 5)
//       총 누적 피해: 1,234.5
//     그리고 때린 플레이어 액션바에도 한 줄 요약.
//   · 자동 유지: 0.5초마다, 단 플레이어가 광장 96블록 안에 있을 때만 허수아비·라벨이
//     없으면 다시 세우고 체력·최대 체력 보정을 확인한다.
//     (2026-12-22 워치독 크래시 수정: 플레이어가 없을 때 청크가 언로드되면
//      getAllEntities 에 기존 개체가 안 보여 1초마다 새로 소환해 언로드 청크에
//      armor_stand 1,393 + text_display 5,580개가 쌓였다. 근접 게이트 + 중복
//      개체 배치 정리(0.5초당 최대 2,000개) + 재소환 쿨타임 10초로 막는다.)
//   · OP 명령 /RRPG허수아비 — 즉시 (재)설치 · /RRPG허수아비 초기화 — 누적 피해·기록 초기화 ·
//     /RRPG허수아비 정리 — 잔여·중복 개체를 한 번에 정리하고 1세트(본체 1 + 라벨 4)만 유지.
//   · 2026-12-23 깜빡임(생겼다 사라짐) 수정:
//     ① RRPG_Server_v1.js rrpgSweepPlaza 가 광장 반경 30 안의 적대 몹을 1초마다 지워
//        좀비 허수아비(광장 중심에서 22.6블록)가 매번 죽어 10초 재소환 루프에 빠졌다
//        → rrpgIsDummyTagged 로 rrpg_dummy 개체를 적대 몹 정리에서 제외.
//     ② 중복 정리에서 매 스캔 같은 개체(가장 오래된 id)를 남기고, 유지 개체가 바뀌면
//        라벨 문구를 UUID 로 다시 병합한다(옛 문구·중복 문구가 남지 않음).
//     ③ 태그 없는 잔여물 폴백은 허수아비 좌표 바로 위/아래 좁은 상자(±0.75, DY-1~DY+5)의
//        armor_stand·text_display 만 지운다 — 장식·NPC·몬스터·플레이어는 건드리지 않는다.
//     ④ 라벨 재소환에 1초 간격을 둬 실패 시 무한 누적을 막는다.
//   · 저장 없음(메모리) · 새 단축키 없음.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(function () {
  var W = (typeof global !== 'undefined' && global) ? global.RRPGWorld : null
  var TAG = '[RRPG허수아비]'
  var DIM = 'kubejs:rrpg'
  var VILLAGE_X = (W && W.STARTER && W.STARTER.village) ? Number(W.STARTER.village.x) : -1000
  var VILLAGE_Z = (W && W.STARTER && W.STARTER.village) ? Number(W.STARTER.village.z) : 540
  var TOP_Y = (W && typeof W.TOP_Y === 'number') ? Number(W.TOP_Y) : 64
  // 훈련 허수아비 자리 — 안전구역 섬(모험가 마을) 북쪽 훈련장 (STARTER.safeIsland.dummy: 중심에서 0, -22)
  var DUMMY_DEF = (W && W.STARTER && W.STARTER.safeIsland && W.STARTER.safeIsland.dummy) ? W.STARTER.safeIsland.dummy : { dx: 0, dz: -22 }
  var OFF_X = Number(DUMMY_DEF.dx)
  var OFF_Z = Number(DUMMY_DEF.dz)
  var DX = VILLAGE_X + OFF_X + 0.5
  var DY = TOP_Y + 1
  var DZ = VILLAGE_Z + OFF_Z + 0.5
  // 옛 자리(남서 반도 광장)에 남은 허수아비·라벨까지 정리하는 반경 — 이사 후 잔여물 누수 방지
  var FAR_R = 40
  var DPS_WINDOW_MS = 5000
  var DUMMY_TAG = 'rrpg_dummy'
  var LABEL_TAGS = ['rrpg_dummy_l0', 'rrpg_dummy_l1', 'rrpg_dummy_l2', 'rrpg_dummy_l3']
  // 2026-12-24: raks_mobs:training_dummy (키 2.19블록 — 머리 꼭대기 y≈+2.2) 위에 깔끔히 얹히도록 한 칸 올림
  var LINE_DY = [3.25, 2.90, 2.58, 2.26]
  var LINE_COLORS = ['gold', 'yellow', 'aqua', 'white']
  var DUMMY_HP_BONUS = 999980
  var NEAR_R = 96               // 자동 유지·소환은 플레이어가 이 거리 안에 있을 때만
  var RESUMMON_COOLDOWN_MS = 10000
  var DEDUPE_BUDGET = 2000      // 중복 정리 1회(0.5초)당 최대 제거 수
  var CLEANUP_ALL_BUDGET = 20000 // /RRPG허수아비 정리 — 한 번에 정리하는 상한
  var STRAY_RX = 0.75           // 태그 없는 잔여물 폴백 — 허수아비 좌표 기준 가로 반경
  var STRAY_Y_MIN = -1.0        // DY 기준 아래 범위
  var STRAY_Y_MAX = 5.0         // DY 기준 위 범위 (라벨 최고 줄 DY+2.85)
  var LABEL_SUMMON_GAP_MS = 1000 // 라벨 재소환 최소 간격 (연속 실패 시 무한 누적 방지)
  var lastSummonAt = 0
  var lastLabelScanAt = 0
  var pendingDurability = []   // 타격 후 무기 내구도 복원 대기 {player, itemId, dmg, at}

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
  var AttributesCls = loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var OperationCls = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
  var ResourceLocationCls = loadClass('net.minecraft.resources.ResourceLocation')
  var BlockPosCls = loadClass('net.minecraft.core.BlockPos')
  var OP_ADD = OperationCls ? OperationCls.ADD_VALUE : null

  function rl(path) {
    if (!ResourceLocationCls) return null
    try { return ResourceLocationCls.parse(path) } catch (e) {}
    try {
      var cut = path.indexOf(':')
      return ResourceLocationCls.fromNamespaceAndPath(path.substring(0, cut), path.substring(cut + 1))
    } catch (e2) {}
    return null
  }

  // ── 공통 도우미 ──────────────────────────────────────────────────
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
    // iterator 우선: getAllEntities 등 Iterable 래퍼는 get(i)가 Guava Iterables.get 라
    // 인덱스 루프가 O(n^2) 가 된다 (spark: Iterators.get/advance 54%).
    try {
      var it = src.iterator()
      while (it.hasNext()) out.push(it.next())
      return
    } catch (e2) {}
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        var a
        for (a = 0; a < n; a++) out.push(src.get(a))
        return
      }
    } catch (e1) {}
    try {
      if (src.length !== undefined) {
        var b
        for (b = 0; b < src.length; b++) out.push(src[b])
      }
    } catch (e3) {}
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
  function playerName(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    return '플레이어'
  }
  function actionBar(p, text) { try { p.displayClientMessage(Text.of(String(text)), true) } catch (e) {} }
  function tell(p, text) { try { p.tell(String(text)) } catch (e) {} }
  function sourceAttacker(source) {
    if (!source) return null
    var a = null
    try { a = source.getEntity() } catch (e0) {}
    if (a && isPlayerLike(a)) return a
    try { a = source.getDirectEntity() } catch (e1) {}
    if (a && isPlayerLike(a)) return a
    try { a = source.player } catch (e2) {}
    if (a && isPlayerLike(a)) return a
    return null
  }
  function fmt1(n) {
    var tenths = Math.round((Number(n) || 0) * 10)
    var neg = tenths < 0
    if (neg) tenths = -tenths
    var ip = Math.floor(tenths / 10)
    var dec = tenths % 10
    var s = String(ip)
    var out = ''
    var i
    for (i = 0; i < s.length; i++) {
      if (i > 0 && (s.length - i) % 3 === 0) out += ','
      out += s.charAt(i)
    }
    return (neg ? '-' : '') + out + '.' + dec
  }

  // ── 허수아비 상태 (메모리) ────────────────────────────────────────
  var DUMMY = {
    total: 0, last: 0, hits: [], lastHitter: ''
  }
  var LABEL_SENT = ['', '', '', '']
  var labelExists = [false, false, false, false]
  // 마지막으로 문구를 맞춘 라벨 엔티티 id. -1 = 미확인, -2 = 방금 소환(다음 스캔에서 처음 확인)
  var LABEL_ENT_ID = [-1, -1, -1, -1]
  var labelSummonAt = [0, 0, 0, 0]
  var lastMaintainLog = 0

  function pruneHits(now) {
    var keep = []
    var i
    for (i = 0; i < DUMMY.hits.length; i++) {
      if (now - DUMMY.hits[i].t <= DPS_WINDOW_MS) keep.push(DUMMY.hits[i])
    }
    DUMMY.hits = keep
  }
  function dpsNow(now) {
    pruneHits(now)
    var sum = 0
    var i
    for (i = 0; i < DUMMY.hits.length; i++) sum += DUMMY.hits[i].d
    return sum / (DPS_WINDOW_MS / 1000)
  }

  // ── RRPG 월드 · 엔티티 찾기 ──────────────────────────────────────
  function rrpgLevelOf(server) {
    if (!server) return null
    try { return server.getLevel(DIM) } catch (e0) {}
    return null
  }
  function isPlazaReady(server, level) {
    if (!level) return false
    var srv = (W && W.srv) ? W.srv : null
    if (srv && typeof srv.isStarterBuilt === 'function') {
      try { if (!srv.isStarterBuilt(server)) return false } catch (e0) {}
    }
    if (BlockPosCls) {
      try {
        var bp = new BlockPosCls(VILLAGE_X, TOP_Y, VILLAGE_Z)
        var st = level.getBlockState(bp)
        if (st && typeof st.isAir === 'function' && st.isAir()) return false
      } catch (e1) {}
    }
    return true
  }
  function findTagged(level, tag) {
    var out = []
    if (!level) return out
    var all = []
    try { collectInto(level.getAllEntities(), all) } catch (e0) { all = [] }
    var i
    for (i = 0; i < all.length; i++) {
      var ent = all[i]
      if (!ent) continue
      if (hasTag(ent, tag)) out.push(ent)
    }
    return out
  }
  function findDummy(level) {
    var list = findTagged(level, DUMMY_TAG)
    var i
    for (i = 0; i < list.length; i++) {
      if (!hasTag(list[i], 'rrpg_dummy_label')) return list[i]
    }
    return null
  }
  // 플레이어가 광장 근처(RRPG)에 있을 때만 소환·유지한다.
  // 청크가 언로드된 동안에는 기존 개체가 조회되지 않아 무한 소환이 되기 때문.
  function playerNearPlaza(srv) {
    var players = []
    try { collectInto(srv.players, players) } catch (e0) {}
    if (players.length === 0) { try { collectInto(srv.getPlayers(), players) } catch (e1) {} }
    var i
    for (i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p || entityDimId(p) !== DIM) continue
      var px = 0, py = 0, pz = 0
      try { px = Number(p.x); py = Number(p.y); pz = Number(p.z) } catch (e2) {}
      if (!px && !pz) {
        try { px = Number(p.getX()); py = Number(p.getY()); pz = Number(p.getZ()) } catch (e3) {}
      }
      var dx = px - DX, dy = py - DY, dz = pz - DZ
      if (dx * dx + dy * dy + dz * dz <= NEAR_R * NEAR_R) return true
    }
    return false
  }
  // 엔티티 태그를 한 번만 읽어 맵으로 (hasTag 반복 호출 방지)
  function tagSet(ent) {
    var set = {}
    try {
      var tags = ent.getTags()
      if (!tags) return set
      var it = tags.iterator()
      var n = 0
      while (it.hasNext() && n < 64) { n++; set[String(it.next())] = true }
    } catch (e) {}
    return set
  }
  // 엔티티 id — 중복 정리에서 '남길 1개'를 매 스캔 같은 개체로 고르기 위한 안정 키
  function entityId(ent) {
    var id = NaN
    try { id = Number(ent.getId()) } catch (e0) {}
    if (!isFinite(id)) { try { id = Number(ent.id) } catch (e1) {} }
    return isFinite(id) ? Math.floor(id) : 0
  }
  // 엔티티 UUID — 라벨 문구를 정확히 그 개체에만 병합하기 위한 명령 대상
  function entityUuid(ent) {
    try { var u = ent.getUUID(); if (u) return String(u) } catch (e0) {}
    try { if (ent.uuid) return String(ent.uuid) } catch (e1) {}
    return ''
  }
  // 엔티티 종류 id ('minecraft:zombie' 등) — 'EntityType[minecraft:zombie]' 같은 표기도 잘라 낸다
  function entityTypeId(ent) {
    var raw = ''
    try { raw = String(ent.type) } catch (e0) {}
    if (!raw) { try { raw = String(ent.getType()) } catch (e1) {} }
    var s = raw.toLowerCase()
    if (s.indexOf('entity.minecraft.') === 0) return 'minecraft:' + s.substring(17)
    if (s.indexOf('block.minecraft.') === 0) return 'minecraft:' + s.substring(16)
    var colon = s.indexOf(':')
    if (colon >= 0) {
      var start = colon
      while (start > 0) {
        var ch = s.charAt(start - 1)
        if ((ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch === '_' || ch === '.' || ch === '-') start--
        else break
      }
      var end = colon + 1
      while (end < s.length) {
        var c2 = s.charAt(end)
        if ((c2 >= 'a' && c2 <= 'z') || (c2 >= '0' && c2 <= '9') || c2 === '_' || c2 === '.' || c2 === '-' || c2 === '/') end++
        else break
      }
      return s.substring(start, end)
    }
    if (s.indexOf('text_display') >= 0) return 'minecraft:text_display'
    if (s.indexOf('armor_stand') >= 0) return 'minecraft:armor_stand'
    if (s.indexOf('training_dummy') >= 0) return 'raks_mobs:training_dummy'
    if (s.indexOf('zombie') >= 0) return 'minecraft:zombie'
    return s
  }
  // 목록에서 id 가 가장 작은(제일 먼저 생긴) 개체를 [0] 으로 — 매 스캔 같은 개체를 남긴다
  function pickKeep(list) {
    if (!list || list.length <= 1) return list
    var best = 0
    var bestId = entityId(list[0])
    var i
    for (i = 1; i < list.length; i++) {
      var id = entityId(list[i])
      if (id < bestId) { bestId = id; best = i }
    }
    if (best !== 0) {
      var tmp = list[0]
      list[0] = list[best]
      list[best] = tmp
    }
    return list
  }
  // 허수아비·라벨을 한 번의 스캔으로 모은다
  // 주의: 라벨 태그는 rrpg_dummy_label + rrpg_dummy_l0..3 이고 rrpg_dummy 가 없다.
  // 예전 스캔은 rrpg_dummy 를 먼저 요구해서 라벨을 못 찾았고, ensureLabels 가
  // 0.5초마다 라벨 4개를 새로 소환해 text_display 가 무한 누적됐다 (2026-12-23).
  // 태그 없는 잔여물 폴백은 허수아비 바로 위/아래 좁은 상자 안의 armor_stand·text_display 만
  // 집는다 — 근처 장식·NPC·몬스터·플레이어는 건드리지 않는다.
  function scanDummyEntities(level) {
    var out = { dummies: [], labels: [[], [], [], []], strays: [] }
    var all = []
    try { collectInto(level.getAllEntities(), all) } catch (e0) { all = [] }
    var a, b
    for (a = 0; a < all.length; a++) {
      var ent = all[a]
      if (!ent) continue
      var set = tagSet(ent)
      var isLabel = false
      var isDummyTag = !!set[DUMMY_TAG]
      for (b = 0; b < 4; b++) {
        if (set[LABEL_TAGS[b]]) { isLabel = true; break }
      }
      // 옛 자리(남서 반도 광장 등)에 남은 허수아비·라벨은 새 자리에서 멀면 정리 대상(strays)으로 보낸다
      if (isLabel || isDummyTag) {
        var fx = 0, fz = 0
        try { fx = Number(ent.x); fz = Number(ent.z) } catch (eF) {}
        if (isFinite(fx) && isFinite(fz)) {
          var fdx = fx - DX, fdz = fz - DZ
          if (fdx * fdx + fdz * fdz > FAR_R * FAR_R) { out.strays.push(ent); continue }
        }
      }
      if (isLabel) {
        for (b = 0; b < 4; b++) { if (set[LABEL_TAGS[b]]) { out.labels[b].push(ent); break } }
        continue
      }
      if (isDummyTag) { out.dummies.push(ent); continue }
      // 태그 없는 잔여물 폴백: 다른 플러그인·용도로 태그가 붙은 개체는 건드리지 않는다
      var taggedOther = false
      var tk
      for (tk in set) { if (set[tk]) { taggedOther = true; break } }
      if (taggedOther) continue
      // 허수아비 자리(±0.75, Y DY-1~DY+5)의 armor_stand / text_display 만
      var type = entityTypeId(ent)
      if (type !== 'minecraft:armor_stand' && type !== 'minecraft:text_display') continue
      var ex = 0, ey = 0, ez = 0
      try { ex = Number(ent.x); ey = Number(ent.y); ez = Number(ent.z) } catch (eP) {}
      if (!isFinite(ex) || !isFinite(ey) || !isFinite(ez)) continue
      if (Math.abs(ex - DX) <= STRAY_RX && Math.abs(ez - DZ) <= STRAY_RX && ey >= DY + STRAY_Y_MIN && ey <= DY + STRAY_Y_MAX) {
        out.strays.push(ent)
      }
    }
    pickKeep(out.dummies)
    for (b = 0; b < 4; b++) pickKeep(out.labels[b])
    return out
  }
  // 목록의 첫 개체만 남기고 나머지를 budget 만큼 제거. 제거한 수 반환
  function dedupeExtras(list, budget) {
    var removed = 0
    var i
    for (i = 1; i < list.length && removed < budget; i++) {
      var ent = list[i]
      try { ent.discard(); removed++ } catch (e0) {
        try { ent.kill(); removed++ } catch (e1) {}
      }
    }
    return removed
  }
  // 2026-12-24: 새 허수아비 = raks_mobs:training_dummy 1마리 유지 · 구 armor_stand/좀비 제거 · 라벨 태그별 1개 유지 · 잔여물 제거
  // scanned 를 제자리에서 고친다(남긴 개체만 남김). 정리한 수를 반환.
  function purgeScanned(scanned, budget) {
    var removed = 0
    var kept = []
    var di
    for (di = 0; di < scanned.dummies.length; di++) {
      var de = scanned.dummies[di]
      // 구 armor_stand · 구 좀비 허수아비는 전부 제거하고 raks_mobs:training_dummy 만 남긴다
      if (entityTypeId(de) !== 'raks_mobs:training_dummy') {
        if (removed < budget) {
          try { de.discard(); removed++ } catch (eD) {
            try { de.kill(); removed++ } catch (eD2) {}
          }
        }
      } else {
        kept.push(de)
      }
    }
    pickKeep(kept)
    scanned.dummies = kept
    removed += dedupeExtras(scanned.dummies, budget - removed)
    var i
    for (i = 0; i < 4 && removed < budget; i++) removed += dedupeExtras(scanned.labels[i], budget - removed)
    if (scanned.strays && scanned.strays.length > 0) {
      for (i = 0; i < scanned.strays.length && removed < budget; i++) {
        try { scanned.strays[i].discard(); removed++ } catch (eS) {
          try { scanned.strays[i].kill(); removed++ } catch (eS2) {}
        }
      }
      scanned.strays = []
    }
    return removed
  }

  // ── 허수아비 최대 체력 보정 ────────────────────────────────────────
  function attrHolder(attrName) {
    if (!AttributesCls) return null
    try { return AttributesCls[attrName] || null } catch (e) { return null }
  }
  function buffDummy(ent) {
    if (!ent) return
    var holder = attrHolder('MAX_HEALTH')
    var id = rl('raks:dummy_hp')
    var op = OP_ADD
    if (!holder || !id || !op) return
    try {
      var maxHp = Number(ent.getMaxHealth())
      if (maxHp < 500000) {
        try { ent.removeAttribute(holder, id) } catch (e0) {
          try { var inst0 = ent.getAttribute(holder); if (inst0) inst0.removeModifier(id) } catch (e0b) {}
        }
        var okMod = false
        try { ent.modifyAttribute(holder, id, DUMMY_HP_BONUS, op); okMod = true } catch (e1) {}
        if (!okMod) {
          try {
            var AM = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
            var inst = ent.getAttribute(holder)
            if (AM && inst) { inst.addTransientModifier(new AM(id, DUMMY_HP_BONUS, op)); okMod = true }
          } catch (e2) { warnOnce('dummy_hp', e2) }
        }
      }
      var newMax = Number(ent.getMaxHealth())
      if (newMax > 0 && Number(ent.getHealth()) < newMax) ent.setHealth(newMax)
    } catch (e3) { warnOnce('buff', e3) }
    try { ent.invulnerableTime = 0 } catch (e4) {}
  }

  // ── 설치 명령 ────────────────────────────────────────────────────
  function run(srv, cmd) {
    if (!srv) return
    try { srv.runCommandSilent(cmd) } catch (e0) { warnOnce('cmd', e0) }
  }
  function summonDummy(srv) {
    // 2026-12-24: 좀비 껍데기 → raks_mobs:training_dummy (BlockverseStudio Wooden Dummy 3D 모델 · GeckoLib).
    //   체력 1,000,000 · 타격 직후 전량 회복 · 피격 시 damaged 애니메이션 · 고정/무적 · 무음은 Java(TrainingDummy) 담당.
    run(srv, 'execute in ' + DIM + ' run summon raks_mobs:training_dummy ' + DX + ' ' + DY + ' ' + DZ +
      ' {Tags:["' + DUMMY_TAG + '"],CustomName:\'"훈련 허수아비"\',CustomNameVisible:0b,' +
      'NoGravity:0b,PersistenceRequired:1b,Silent:1b,Rotation:[180f,0f]}')
  }
  function lineJson(idx, body) {
    var bold = idx === 0 ? ',"bold":true' : ''
    return '{"text":"' + String(body) + '","color":"' + LINE_COLORS[idx] + '"' + bold + '}'
  }
  function summonLine(srv, idx, body, now) {
    var y = DY + LINE_DY[idx]
    run(srv, 'execute in ' + DIM + ' run summon minecraft:text_display ' + DX + ' ' + y + ' ' + DZ +
      ' {Tags:["' + DUMMY_TAG + '_label","' + LABEL_TAGS[idx] + '"],billboard:"center",alignment:"center",' +
      'line_width:240,background:1073741824,shadow:1b,text:\'' + lineJson(idx, body) + '\'}')
    LABEL_SENT[idx] = body
    labelExists[idx] = true
    LABEL_ENT_ID[idx] = -2
    labelSummonAt[idx] = now || Date.now()
  }
  // 라벨 한 줄 문구를 그 엔티티에만 병합한다(UUID 우선 — 중복이 남아 있는 동안에도 정확히 그 개체에)
  function mergeLine(srv, idx, body, ent) {
    if (LABEL_SENT[idx] === body) return
    var uuid = ent ? entityUuid(ent) : ''
    var target = uuid ? ('entity ' + uuid) : ('entity @e[tag=' + LABEL_TAGS[idx] + ',limit=1]')
    run(srv, 'execute in ' + DIM + ' run data merge ' + target +
      ' {text:\'' + lineJson(idx, body) + '\'}')
    LABEL_SENT[idx] = body
  }
  function labelBodies(now) {
    return [
      '훈련 허수아비',
      '마지막 타격: ' + fmt1(DUMMY.last),
      '최근 5초 DPS: ' + fmt1(dpsNow(now)),
      '총 누적 피해: ' + fmt1(DUMMY.total)
    ]
  }
  // 라벨 4줄을 맞춘다 (없으면 소환, 문구가 바뀌면 data merge) — 엔티티 목록은 한 번만 훑는다
  // 유지 개체(id 최소)가 바뀌면 문구 캐시를 버리고 다시 병합해 옛 문구가 남지 않게 한다.
  function ensureLabels(srv, level, now, preLabels) {
    var bodies = labelBodies(now)
    var found = [null, null, null, null]
    var b
    if (preLabels) {
      for (b = 0; b < 4; b++) found[b] = preLabels[b].length > 0 ? preLabels[b][0] : null
    } else {
      var scanned = scanDummyEntities(level)
      for (b = 0; b < 4; b++) found[b] = scanned.labels[b].length > 0 ? scanned.labels[b][0] : null
    }
    var i
    for (i = 0; i < 4; i++) {
      var ent = found[i]
      if (ent) {
        labelExists[i] = true
        var id = entityId(ent)
        if (LABEL_ENT_ID[i] === -2) {
          // 방금 소환한 라벨을 처음 확인 — 소환 때 같은 문구를 넣었으니 다시 병합하지 않는다
          LABEL_ENT_ID[i] = id
        } else if (LABEL_ENT_ID[i] !== id) {
          LABEL_ENT_ID[i] = id
          LABEL_SENT[i] = ''
        }
        mergeLine(srv, i, bodies[i], ent)
      } else {
        labelExists[i] = false
        if (LABEL_ENT_ID[i] !== -2) {
          LABEL_ENT_ID[i] = -1
          LABEL_SENT[i] = ''
        }
        // 소환한 라벨이 다음 스캔에도 안 보이면 간격을 두고 다시 시도 (0.5초 무한 소환 방지)
        if (now - labelSummonAt[i] >= LABEL_SUMMON_GAP_MS) summonLine(srv, i, bodies[i], now)
      }
    }
  }
  function clearDummy(srv) {
    run(srv, 'execute in ' + DIM + ' run kill @e[tag=' + LABEL_TAGS[0] + ']')
    run(srv, 'execute in ' + DIM + ' run kill @e[tag=' + LABEL_TAGS[1] + ']')
    run(srv, 'execute in ' + DIM + ' run kill @e[tag=' + LABEL_TAGS[2] + ']')
    run(srv, 'execute in ' + DIM + ' run kill @e[tag=' + LABEL_TAGS[3] + ']')
    run(srv, 'execute in ' + DIM + ' run kill @e[tag=' + DUMMY_TAG + ',type=raks_mobs:training_dummy]')
    run(srv, 'execute in ' + DIM + ' run kill @e[tag=' + DUMMY_TAG + ',type=minecraft:zombie]')
    run(srv, 'execute in ' + DIM + ' run kill @e[tag=' + DUMMY_TAG + ',type=minecraft:armor_stand]')
    var i
    for (i = 0; i < 4; i++) { LABEL_SENT[i] = ''; labelExists[i] = false; LABEL_ENT_ID[i] = -1; labelSummonAt[i] = 0 }
  }
  function install(srv, level) {
    clearDummy(srv)
    // 태그 없는 잔여물까지 한 번에 정리하고 본체 1 + 라벨 4줄만 새로 세운다
    var before = scanDummyEntities(level)
    purgeScanned(before, CLEANUP_ALL_BUDGET)
    summonDummy(srv)
    lastSummonAt = Date.now()
    ensureLabels(srv, level, Date.now())
  }
  // 잔여·중복 개체를 한 번에 정리하고 1세트(본체 1 + 라벨 4)를 유지한다 — /RRPG허수아비 정리
  function cleanupAll(srv, level) {
    var now = Date.now()
    var scanned = scanDummyEntities(level)
    var removed = purgeScanned(scanned, CLEANUP_ALL_BUDGET)
    var dummy = scanned.dummies.length > 0 ? scanned.dummies[0] : null
    if (!dummy) {
      lastSummonAt = now
      summonDummy(srv)
    } else {
      buffDummy(dummy)
    }
    ensureLabels(srv, level, now, scanned.labels)
    return removed
  }

  // ── 자동 유지 (0.5초마다, 플레이어 근접 시에만) ─────────────────────
  function maintain(srv) {
    var level = rrpgLevelOf(srv)
    if (!level) return
    if (!playerNearPlaza(srv)) return
    if (!isPlazaReady(srv, level)) return
    var now = Date.now()
    var scanned = scanDummyEntities(level)
    // 중복 개체 정리 (과거 누적분 포함) — 한 번에 다 지우면 틱이 튀므로 배치로
    var removedNow = purgeScanned(scanned, DEDUPE_BUDGET)
    if (removedNow > 0) {
      var keptLabels = 0
      if (scanned.labels[0].length > 0) keptLabels++
      if (scanned.labels[1].length > 0) keptLabels++
      if (scanned.labels[2].length > 0) keptLabels++
      if (scanned.labels[3].length > 0) keptLabels++
      try { console.info(TAG + ' 잔여·중복 개체 ' + removedNow + '개 정리 (남긴 허수아비 ' + scanned.dummies.length + ' · 라벨 ' + keptLabels + '줄)') } catch (eL) {}
    }
    var dummy = scanned.dummies.length > 0 ? scanned.dummies[0] : null
    if (!dummy) {
      if (now - lastSummonAt >= RESUMMON_COOLDOWN_MS) {
        lastSummonAt = now
        summonDummy(srv)
      }
    } else {
      buffDummy(dummy)
    }
    ensureLabels(srv, level, now, scanned.labels)
  }

  // ── 타격 기록 ────────────────────────────────────────────────────
  function onAfterHurt(event) {
    var target = null
    try { target = event.getEntity() } catch (e0) {}
    if (!target) return
    if (!hasTag(target, DUMMY_TAG) || hasTag(target, 'rrpg_dummy_label')) return
    if (entityDimId(target) !== DIM) return
    var dmg = 0
    try { dmg = Number(event.getDamage()) } catch (e1) { dmg = 0 }
    if (!(dmg > 0)) return
    var source = null
    try { source = event.getSource() } catch (e2) {}
    var attacker = sourceAttacker(source)
    if (!attacker || attacker === target) return
    var now = Date.now()
    DUMMY.total += dmg
    DUMMY.last = dmg
    DUMMY.lastHitter = playerName(attacker)
    DUMMY.hits.push({ t: now, d: dmg })
    pruneHits(now)
    // 죽지 않게: 최대 체력·체력 회복 + 무적 시간 초기화(연타 집계)
    buffDummy(target)
    try { target.setHealth(Number(target.getMaxHealth())) } catch (e3) {}
    try { target.invulnerableTime = 0 } catch (e4) {}
    try { target.hurtTime = 0 } catch (e5) {}
    var dps = dpsNow(now)
    actionBar(attacker, '§e[허수아비] 타격 §f' + fmt1(dmg) + ' §7· 5초 DPS §b' + fmt1(dps) + ' §7· 누적 §f' + fmt1(DUMMY.total))
    // 라벨 즉시 갱신
    var srv = null
    try { srv = attacker.server } catch (e6) {}
    if (!srv) { try { srv = target.level.server } catch (e7) {} }
    var level = rrpgLevelOf(srv)
    if (level && now - lastLabelScanAt >= 500) {
      lastLabelScanAt = now
      ensureLabels(srv, level, now)
    }
  }

  // ── 무기 내구도 보호 ─────────────────────────────────────────────
  // 허수아비 타격으로는 무기 내구도가 닳지 않게 한다.
  // beforeHurt 에서 손상도를 1 미리 낮춰 두면 바닐라 타격 소모(+1) 후 원래 값으로
  // 돌아온다(내구도 1 남은 무기여도 부서지지 않음). 내구 인챈트로 소모가 없었던
  // 경우는 다음 틱에 원래 값으로 되돌린다.
  function stackItemId(stack) {
    try { return String(stack.id) } catch (e0) {}
    try { return String(stack.getItem()) } catch (e1) {}
    return ''
  }
  function protectDurability(attacker) {
    if (!attacker) return
    var stack = null
    try { stack = attacker.mainHandItem } catch (e0) {}
    if (!stack) return
    var dmg = NaN, maxDmg = NaN
    try { dmg = Number(stack.getDamageValue()) } catch (e1) {}
    try { maxDmg = Number(stack.getMaxDamage()) } catch (e2) {}
    if (!isFinite(dmg) || !isFinite(maxDmg) || maxDmg <= 0 || dmg <= 0) {
      // 새 무기(dmg 0)는 미리 낮출 수 없으니 타격 후 복원만 예약
      if (isFinite(dmg) && isFinite(maxDmg) && maxDmg > 0) {
        pendingDurability.push({ player: attacker, itemId: stackItemId(stack), dmg: dmg, at: Date.now() })
      }
      return
    }
    try { stack.setDamageValue(dmg - 1) } catch (e3) { return }
    pendingDurability.push({ player: attacker, itemId: stackItemId(stack), dmg: dmg, at: Date.now() })
  }
  function restoreDurability() {
    if (pendingDurability.length === 0) return
    var now = Date.now()
    var keep = []
    var i
    for (i = 0; i < pendingDurability.length; i++) {
      var pd = pendingDurability[i]
      if (now - pd.at < 30) { keep.push(pd); continue }
      var stack = null
      try { stack = pd.player.mainHandItem } catch (e0) {}
      if (stack && stackItemId(stack) === pd.itemId) {
        var cur = NaN
        try { cur = Number(stack.getDamageValue()) } catch (e1) {}
        // 미리 낮춘 만큼만 되돌린다(다른 원인으로 닳은 내구도는 건드리지 않음)
        if (isFinite(cur) && cur !== pd.dmg && Math.abs(cur - pd.dmg) <= 1) {
          try { stack.setDamageValue(pd.dmg) } catch (e2) {}
        }
      }
    }
    pendingDurability = keep
  }
  function onBeforeHurt(event) {
    var target = null
    try { target = event.getEntity() } catch (e0) {}
    if (!target) return
    if (!hasTag(target, DUMMY_TAG) || hasTag(target, 'rrpg_dummy_label')) return
    if (entityDimId(target) !== DIM) return
    // 한 방에 죽지 않게 피해 상한 (체력 1,000,000 · 타격 후 전량 회복)
    // 최대 체력 보정이 아직 안 붙었어도(최대 20) 한 방에 죽지 않도록 최대 체력의 90% 로 제한
    var dmg = 0
    try { dmg = Number(event.getDamage()) } catch (e1) {}
    var cap = 900000
    try {
      var mh = Number(target.getMaxHealth())
      if (isFinite(mh) && mh > 0 && mh * 0.9 < cap) cap = mh * 0.9
    } catch (eM) {}
    if (dmg > cap) {
      try { event.setDamage(cap) } catch (e2) {}
    }
    var source = null
    try { source = event.getSource() } catch (e3) {}
    protectDurability(sourceAttacker(source))
  }

  // ── 이벤트 ───────────────────────────────────────────────────────
  try {
    EntityEvents.spawned(function (event) {
      safe('spawned', function () {
        var ent = null
        try { ent = event.getEntity() } catch (e0) {}
        if (!ent) { try { ent = event.entity } catch (e1) {} }
        if (!ent) return
        // 초고속 가드: 낙하 블록·경험치 구슬·아이템·화살은 허수아비 태그 검사 전 즉시 종료
        var rawT = ''
        try { var tt = ent.type; if (tt != null) rawT = String(tt) } catch (eT0) {}
        if (rawT.indexOf('falling_block') >= 0 || rawT.indexOf('experience_orb') >= 0 || rawT.indexOf('minecraft:item') >= 0 || rawT.indexOf('arrow') >= 0) return
        if (hasTag(ent, DUMMY_TAG) && !hasTag(ent, 'rrpg_dummy_label')) buffDummy(ent)
      })
    })
  } catch (eReg1) { console.error(TAG + ' EntityEvents.spawned 등록 실패: ' + eReg1) }

  try {
    EntityEvents.afterHurt(function (event) {
      safe('afterHurt', function () { onAfterHurt(event) })
    })
  } catch (eReg2) { console.error(TAG + ' EntityEvents.afterHurt 등록 실패: ' + eReg2) }

  try {
    EntityEvents.beforeHurt(function (event) {
      safe('beforeHurt', function () { onBeforeHurt(event) })
    })
  } catch (eReg5) { console.error(TAG + ' EntityEvents.beforeHurt 등록 실패: ' + eReg5) }

  var tickCount = 0
  try {
    ServerEvents.tick(function (event) {
      safe('durability', function () { restoreDurability() })
      tickCount++
      if (tickCount % 10 !== 0) return
      safe('tick', function () {
        var srv = null
        try { srv = event.server } catch (e0) {}
        if (!srv) return
        // 0.5초마다 유지+라벨 갱신 (근접 게이트·중복 정리는 maintain 안에서)
        maintain(srv)
      })
    })
  } catch (eReg3) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg3) }

  // ── OP 명령 /RRPG허수아비 ────────────────────────────────────────
  try {
    ServerEvents.commandRegistry(function (event) {
      var C = event.commands
      if (!C) return
      var root = C.literal('RRPG허수아비')
      root.requires(function (source) { return source.hasPermission(2) })
      root.executes(function (ctx) {
        var p = null
        try { p = ctx.source.player } catch (e0) {}
        var srv = null
        try { srv = ctx.source.server } catch (e1) {}
        if (!srv && p) { try { srv = p.server } catch (e2) {} }
        var level = rrpgLevelOf(srv)
        if (!srv || !level) {
          if (p) tell(p, '§c[RRPG허수아비] RRPG 차원을 찾지 못했어요.')
          return 0
        }
        install(srv, level)
        var d = findDummy(level)
        if (d) buffDummy(d)
        if (p) tell(p, '§a[RRPG허수아비] 안전구역 마을 북쪽 훈련장(' + Math.floor(DX) + ', ' + Math.floor(DY) + ', ' + Math.floor(DZ) + ')에 훈련 허수아비를 설치했어요.')
        return 1
      })
      root.then(C.literal('초기화').executes(function (ctx) {
        var p = null
        try { p = ctx.source.player } catch (e0) {}
        DUMMY.total = 0
        DUMMY.last = 0
        DUMMY.hits = []
        DUMMY.lastHitter = ''
        var srv = null
        try { srv = ctx.source.server } catch (e1) {}
        if (!srv && p) { try { srv = p.server } catch (e2) {} }
        var level = rrpgLevelOf(srv)
        if (srv && level) ensureLabels(srv, level, Date.now())
        if (p) tell(p, '§a[RRPG허수아비] 누적 피해와 DPS 기록을 초기화했어요.')
        return 1
      }))
      root.then(C.literal('정리').executes(function (ctx) {
        var p = null
        try { p = ctx.source.player } catch (e0) {}
        var srv = null
        try { srv = ctx.source.server } catch (e1) {}
        if (!srv && p) { try { srv = p.server } catch (e2) {} }
        var level = rrpgLevelOf(srv)
        if (!srv || !level) {
          if (p) tell(p, '§c[RRPG허수아비] RRPG 차원을 찾지 못했어요.')
          return 0
        }
        var removed = cleanupAll(srv, level)
        if (p) tell(p, '§a[RRPG허수아비] 잔여·중복 개체 ' + removed + '개를 정리했어요. 허수아비 1 · 라벨 4줄만 유지해요.')
        return 1
      }))
      event.register(root)
    })
  } catch (eReg4) { console.error(TAG + ' 명령어 등록 실패: ' + eReg4) }

  console.info(TAG + ' 로드 완료 — 안전구역 마을 훈련장 허수아비 raks_mobs:training_dummy (' + DX + ', ' + DY + ', ' + DZ + ') · 4줄 텍스트 디스플레이 · 자동 유지 · /RRPG허수아비 · Credit: BlockverseStudio')
})()
