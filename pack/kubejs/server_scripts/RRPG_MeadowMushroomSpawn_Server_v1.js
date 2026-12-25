// kubejs/server_scripts/RRPG_MeadowMushroomSpawn_Server_v1.js
// 🍄 RRPG 초원 포자쟁이 스폰 (v1 · 2026-12-20)
//
// 지시: "초원에 안전구역밖에 버섯 몬스터 넣을꺼야 띄엄띄엄 몹 젠 조금씩"
//       + "초원 구역에만" + "안전구역 진입/젠 금지"
//       + "버섯처럼 약한데 선공몹 하나 아주 조금씩" → 붉은 포자쟁이 (아래)
//
// ── 어디에 / 얼마나 ─────────────────────────────────────────────
//   · RRPG 차원(kubejs:rrpg) 시작 섬 1구역 초원(Lv.1~4)에서만 젠한다.
//     구역 판정은 startup RRPG_World_Shared_v1.js 의 starterZoneOf(x,z) === 1.
//     (0 = 안전지대 광장 반경 30 + 캠프, 2 = 숲, 3 = 어두운 숲, 4 = 늪지 — 전부 제외)
//   · 안전지대 젠 금지: 현재 외해 안전구역(모험가 마을 -1000,540) 주변만 제외한다 (본섬 옛 안전구역(-382,330)은 제외 안 함)
//     (안전 반경 30 + 여유 18). 젠된 몹이 안전지대 안으로 들어오면 1초 간격 점검에서 제거한다.
//   · 띄엄띄엄 조금씩: 5초(100틱)에 한 번만, 한 번에 1마리만 젠을 시도한다.
//     초원 전체 상한 24마리, 플레이어 주변 48블록 안 상한 6마리,
//     이미 있는 버섯 몬스터와 16블록 이상 떨어진 자리만 고른다.
//     (2026-12-20 증량: 초원이 넓어 전체 8마리·주변 2마리·15초 간격으로는
//      거의 안 보인다는 지적 — 상한 3배, 간격 1/3, 최소 거리 24→16)
//   · 플레이어 기준 26~44블록 떨어진 링에서 자리를 뽑는다 — 눈앞에 갑자기 뜨지 않고,
//     너무 멀어 바로 디스폰되지도 않는다. 초원에 있는 플레이어가 없으면 젠하지 않는다.
//   · 도로 위·연못/개울·절벽 아래에는 젠하지 않는다
//     (starterRoadDistance > 2.5, 지표 높이 64 이상, 바닥이 잔디 블록, 머리 위 2칸 비어 있음).
//   · 시작 섬 생성이 끝나기 전(공용 STARTER_BUILT_KEY 없음 / 생성 진행 중)에는 젠하지 않는다.
//
// ── 어떤 몹인가 (2026-12-24 raks_mobs 전용 모드 몹 2종) ──────────────
//   전용 모드 raks_mobs(GeckoLib 3D · 전용 사운드 · 전용 히트박스)로 직접 만든 자체 버섯 몹 2종.
//   · 갈색 포자쟁이 = raks_mobs:brown_sporeling — 플레이어 선공 근접 몹 · 햇빛에 타지 않음 · 우호(경험치 ×0.6)
//   · 붉은 포자쟁이 = raks_mobs:red_sporeling — 플레이어 선공 (2026-12-25 형락님: 버섯 2종 독 부여 제거) · rrpg_meadow_red_sporeling 태그
//   · CustomName 을 붙이지 않는다 — 언어 파일(ko_kr) 이름 "갈색 포자쟁이"/"붉은 포자쟁이" 를 그대로 쓰고
//     바닐라 흰 이름표는 모드(RenderNameTagEvent DENY + shouldShowName false)에서 100% 차단.
//     상단 RPG HUD 이름표(Lv.N 이름 + 얇은 체력바)만 그려진다.
//   · 스탯은 초원 Lv.1~4에 맞게 소환 NBT 로 맞춘다: 갈색 체력 24 · 공격 3 · 방어 0 · 속도 0.2 · 추적 20,
//     붉은 체력 18 · 공격 2 · 방어 0 · 속도 0.2 · 추적 20. (레벨·이름표·스케일은 RpgLevel_Server_v1.js)
//     2026-12-26 형락님 "모든 선공몹은 20블록이야" + "중립도 20블록" — 붉은 포자쟁이 추적 32→20, 갈색(중립) 추적 24→20
//   · 자연 스폰 차단은 그대로다 — 이 스크립트는 /summon(COMMAND 사유)으로만 소환한다.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [RRPG버섯] 으로 시작하는 줄 (로드 완료 1줄 + 오류 시 1회)
(() => {
  var TAG = '[RRPG버섯]'
  var DIM = 'kubejs:rrpg'
  var BROWN_ID = 'raks_mobs:brown_sporeling'
  var RED_ID = 'raks_mobs:red_sporeling'
  var MOB_TAG = 'rrpg_meadow_mushroom'
  var RED_TAG = 'rrpg_meadow_red_sporeling'
  // 시작 섬 생성 완료 표식 — 공용 STARTER_BUILT_KEY(현재 rrpg_built_v10)를 우선 읽는다 (버전이 올라가도 자동 일치)
  var BUILT_KEY = 'rrpg_built_v10'
  try {
    if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.STARTER_BUILT_KEY) BUILT_KEY = String(global.RRPGWorld.STARTER_BUILT_KEY)
  } catch (eBk0) {}

  // 안전지대(외해 안전구역 섬 모험가 마을 -1000,540) — RRPG_World_Shared_v1.js STARTER.village / SAFE_R 와 같은 값 (공용 값을 우선 읽는다)
  //   · 본섬 옛 안전구역(-382,330)·옛 캠프(-520,420)은 지금 초원이라 스폰 제외 대상이 아니다.
  var SAFE_X = -1000
  var SAFE_Z = 540
  var SAFE_R = 38
  try {
    if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.STARTER && global.RRPGWorld.STARTER.village) {
      SAFE_X = Number(global.RRPGWorld.STARTER.village.x)
      SAFE_Z = Number(global.RRPGWorld.STARTER.village.z)
    }
    if (typeof global !== 'undefined' && global && global.RRPGWorld && typeof global.RRPGWorld.SAFE_R === 'number') SAFE_R = Number(global.RRPGWorld.SAFE_R)
  } catch (eSafe0) {}
  var SPAWN_MIN_SAFE_DIST = 48   // 광장 중심에서 이 거리 미만인 자리는 젠 금지 (안전 반경 30 + 18)

  var INTERVAL_TICKS = 100       // 5초에 한 번만 시도
  var SWEEP_TICKS = 20           // 안전지대 진입 점검 1초 간격
  var MAX_TOTAL = 24             // 초원 전체 상한
  var MAX_NEAR_PLAYER = 6        // 플레이어 주변 48블록 안 상한
  var NEAR_R = 48
  var MIN_SEPARATION = 16        // 이미 있는 버섯 몬스터와 최소 거리 (띄엄띄엄)
  var RING_MIN = 26              // 플레이어에서 젠 자리까지 거리
  var RING_MAX = 44
  var TRIES_PER_ATTEMPT = 24     // 한 번 시도할 때 후보 자리 뽑는 횟수

  // 붉은 포자쟁이(선공) — 갈색보다 훨씬 드물게
  var RED_INTERVAL_TICKS = 600   // 30초에 한 번만 시도
  var RED_MAX_TOTAL = 3          // 초원 전체 상한
  var RED_MAX_NEAR_PLAYER = 1    // 플레이어 주변 48블록 안 상한
  var RED_MIN_SEPARATION = 32    // 붉은 포자쟁이끼리 최소 거리
  var RED_BROWN_SEPARATION = 12  // 갈색 포자쟁이와의 최소 거리 (32면 자리가 거의 안 나옴)
  var RED_RING_MIN = 20          // 플레이어에서 젠 자리까지 거리 (인식 20 — 젠 직후엔 안 달려들고, 다가가면 선공)
  var RED_RING_MAX = 30          // 32블록 밖이면 HOSTILE 디스폰 대상이라 그 안쪽
  var RED_TRIES_PER_ATTEMPT = 48 // 후보 자리 뽑는 횟수

  var tickCount = 0
  var WARNED = {}

  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }

  function world() {
    try {
      if (typeof global !== 'undefined' && global && global.RRPGWorld) return global.RRPGWorld
    } catch (e) {}
    return null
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

  function entityDimId(ent) {
    if (!ent) return ''
    var d = ''
    try { d = levelDimId(ent.level) } catch (e1) {}
    if (d) return d
    try { d = levelDimId(ent.getLevel()) } catch (e2) {}
    return d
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
    try { collectInto(server.players, out) } catch (e1) {}
    if (out.length === 0) {
      try { collectInto(server.getPlayers(), out) } catch (e2) {}
    }
    if (out.length === 0) {
      try { collectInto(server.getPlayerList().getPlayers(), out) } catch (e3) {}
    }
    return out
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

  function isAlive(ent) {
    try { if (typeof ent.isAlive === 'function' && !ent.isAlive()) return false } catch (e1) {}
    try { if (typeof ent.isRemoved === 'function' && ent.isRemoved()) return false } catch (e2) {}
    return true
  }

  // RRPG 차원에 있는 이 스크립트가 젠한 포자쟁이 목록 [{ent,x,z,tag}, ...]
  // tag 를 주면 그 태그만, 안 주면 갈색+붉은 전부
  function taggedMobs(level, tag) {
    var out = []
    var all = []
    try { collectInto(level.getAllEntities(), all) } catch (e) { warnOnce('entities', e) }
    for (var i = 0; i < all.length; i++) {
      var ent = all[i]
      if (!ent || !isAlive(ent)) continue
      var matched = ''
      if (tag) {
        if (!hasTag(ent, tag)) continue
        matched = tag
      } else if (hasTag(ent, MOB_TAG)) {
        matched = MOB_TAG
      } else if (hasTag(ent, RED_TAG)) {
        matched = RED_TAG
      } else continue
      var ex = Number(ent.x), ez = Number(ent.z)
      if (!isFinite(ex) || !isFinite(ez)) continue
      out.push({ ent: ent, x: ex, z: ez, tag: matched })
    }
    return out
  }

  function dist2(ax, az, bx, bz) {
    var dx = ax - bx, dz = az - bz
    return dx * dx + dz * dz
  }

  function inSafeZone(x, z) {
    var W = world()
    if (W && typeof W.inSafeZone === 'function') {
      try { return !!W.inSafeZone(x, z) } catch (e) {}
    }
    return dist2(x, z, SAFE_X, SAFE_Z) <= (SAFE_R + 0.5) * (SAFE_R + 0.5)
  }

  function zoneOf(x, z) {
    var W = world()
    if (W && typeof W.starterZoneOf === 'function') {
      try { return Number(W.starterZoneOf(x, z)) } catch (e) {}
    }
    return -1
  }

  function blockIdAt(level, x, y, z) {
    try {
      var b = level.getBlock(x, y, z)
      if (b) {
        var id = String(b.id)
        var cut = id.indexOf('[')
        if (cut >= 0) id = id.substring(0, cut)
        if (id && id.indexOf(':') > 0) return id
      }
    } catch (e) {}
    return ''
  }

  function isPassable(id) {
    if (!id) return false
    if (id === 'minecraft:air' || id === 'minecraft:cave_air' || id === 'minecraft:void_air') return true
    // 초원 풀·꽃 위에는 젠해도 된다 (밟고 서는 자리)
    return id === 'minecraft:short_grass' || id === 'minecraft:tall_grass' ||
      id === 'minecraft:fern' || id === 'minecraft:large_fern' ||
      id.indexOf('_flower') > 0 || id === 'minecraft:dandelion' || id === 'minecraft:poppy' ||
      id === 'minecraft:azure_bluet' || id === 'minecraft:oxeye_daisy' ||
      id === 'minecraft:cornflower' || id === 'minecraft:allium' ||
      id === 'minecraft:red_tulip' || id === 'minecraft:orange_tulip' ||
      id === 'minecraft:white_tulip' || id === 'minecraft:pink_tulip' ||
      id === 'minecraft:lily_of_the_valley' || id === 'minecraft:brown_mushroom' ||
      id === 'minecraft:red_mushroom' || id === 'minecraft:snow'
  }

  function islandReady(server) {
    try {
      if (String(server.persistentData.getString(BUILT_KEY) || '') !== '1') return false
    } catch (e) { return false }
    // 재생성 진행 중이면 젠하지 않는다 (진행률 다리 — RRPG_Server_v1.js 가 채운다)
    var W = world()
    if (W && W.srv && typeof W.srv.starterProgress === 'function') {
      try {
        var pct = Number(W.srv.starterProgress())
        if (isFinite(pct) && pct > 0 && pct < 100) return false
      } catch (e2) {}
    }
    return true
  }

  // 초원 스폰 바닥 — 잔디뿐 아니라 예전 안전구역 광장 잔여 석재·흙길 같은 단단한 지표도 허용.
  // (물·잎·원목·통나무처럼 몹이 설 수 없는/나무 위 자리만 제외 — 본섬 초원 전 구역에서 정상 스폰)
  function isMeadowGroundId(id) {
    if (!id) return false
    if (id === 'minecraft:water' || id === 'minecraft:lava' || id === 'minecraft:ice' || id === 'minecraft:packed_ice') return false
    if (id.indexOf('_leaves') > 0 || id.indexOf('_log') > 0 || id.indexOf('_wood') > 0 || id === 'minecraft:mushroom_stem') return false
    if (isPassable(id)) return false
    return true
  }

  // 초원(1구역) · 현재 외해 안전구역(모험가 마을 -1000,540) 밖 · 도로 밖 · 설 수 있는 지표인 자리인지
  //   ※ 본섬 옛 안전구역 자리(-382,330) · 옛 캠프(-520,420)는 지금은 평범한 초원이다 — 제외하지 않는다.
  function spotOk(level, x, z, mobs, minSeparation, redMode) {
    if (zoneOf(x, z) !== 1) return -1            // 초원 구역에만 (안전구역 0 · 숲 2 · 어두운 숲 3 · 늪지 4 제외)
    if (inSafeZone(x, z)) return -1              // 현재 안전구역(외해 모험가 마을) 젠 금지 — 이것만
    if (dist2(x, z, SAFE_X, SAFE_Z) < SPAWN_MIN_SAFE_DIST * SPAWN_MIN_SAFE_DIST) return -1   // 모험가 마을 주변 여유 반경(본섬과 무관)
    var W = world()
    if (!W || typeof W.starterHeightAt !== 'function') return -1
    if (typeof W.starterRoadDistance === 'function') {
      try { if (Number(W.starterRoadDistance(x, z)) <= 2.5) return -1 } catch (e) {}
    }
    var y = Number(W.starterHeightAt(x, z))
    if (!isFinite(y) || y < 64) return -1        // 연못·개울·협곡 바닥 제외
    if (!isMeadowGroundId(blockIdAt(level, x, y, z))) return -1
    // 끼임 방지 (2026-12-26 거목 개편) — 중심 머리 위 4칸 + 주변 8칸 y+1~y+3 단단한 블록 금지.
    //   나무 줄기 바로 옆·낮은 수관 아래 스폰을 거른다 (구역 스포너와 같은 기준).
    for (var dy = 1; dy <= 4; dy++) {
      if (!isPassable(blockIdAt(level, x, y + dy, z))) return -1
    }
    for (var ox = -1; ox <= 1; ox++) {
      for (var oz = -1; oz <= 1; oz++) {
        if (ox === 0 && oz === 0) continue
        for (var oy = 1; oy <= 3; oy++) {
          var nid = blockIdAt(level, x + ox, y + oy, z + oz)
          if (!nid || !isPassable(nid)) return -1
        }
      }
    }
    var sep = minSeparation || MIN_SEPARATION
    for (var i = 0; i < mobs.length; i++) {
      var need = (redMode && mobs[i].tag === MOB_TAG) ? RED_BROWN_SEPARATION : sep
      if (dist2(x, z, mobs[i].x, mobs[i].z) < need * need) return -1
    }
    return y
  }

  function summonNbt(red) {
    // raks_mobs 엔티티 — CustomName 을 붙이지 않는다(언어 파일 이름 · 바닐라 흰 이름표 원천 차단).
    if (red) {
      return '{Tags:["' + RED_TAG + '"],' +
        'PersistenceRequired:0b,Health:18f,CustomNameVisible:0b,' +
        'attributes:[' +
        '{id:"minecraft:generic.max_health",base:18d},' +
        '{id:"minecraft:generic.attack_damage",base:2d},' +
        '{id:"minecraft:generic.armor",base:0d},' +
        '{id:"minecraft:generic.movement_speed",base:0.2d},' +
        '{id:"minecraft:generic.follow_range",base:20d}' +
        ']}'
    }
    return '{Tags:["' + MOB_TAG + '"],' +
      'PersistenceRequired:0b,Health:24f,CustomNameVisible:0b,' +
      'attributes:[' +
      '{id:"minecraft:generic.max_health",base:24d},' +
      '{id:"minecraft:generic.attack_damage",base:3d},' +
      '{id:"minecraft:generic.armor",base:0d},' +
      '{id:"minecraft:generic.movement_speed",base:0.2d},' +
      '{id:"minecraft:generic.follow_range",base:20d}' +
      ']}'
  }

  function trySpawn(server, red) {
    if (!islandReady(server)) return
    var level = null
    try { level = server.getLevel(DIM) } catch (e) { level = null }
    if (!level) return

    var maxTotal = red ? RED_MAX_TOTAL : MAX_TOTAL
    var maxNear = red ? RED_MAX_NEAR_PLAYER : MAX_NEAR_PLAYER
    var separation = red ? RED_MIN_SEPARATION : MIN_SEPARATION
    var allMobs = taggedMobs(level)                    // 갈색+붉은 (자리 간격용)
    var mobs = []                                       // 이 종류만 (상한용)
    for (var k = 0; k < allMobs.length; k++) {
      if (allMobs[k].tag === (red ? RED_TAG : MOB_TAG)) mobs.push(allMobs[k])
    }
    if (mobs.length >= maxTotal) return

    // 초원(1구역) · 안전지대 밖에 있는 플레이어만 기준점으로 쓴다
    var anchors = []
    var players = playersOf(server)
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p) continue
      try { if (typeof p.isFake === 'function' && p.isFake()) continue } catch (e1) {}
      try { if (typeof p.isSpectator === 'function' && p.isSpectator()) continue } catch (e2) {}
      if (entityDimId(p) !== DIM) continue
      var px = Number(p.x), pz = Number(p.z)
      if (!isFinite(px) || !isFinite(pz)) continue
      if (zoneOf(px, pz) !== 1) continue
      if (inSafeZone(px, pz)) continue
      var near = 0
      for (var j = 0; j < mobs.length; j++) {
        if (dist2(px, pz, mobs[j].x, mobs[j].z) <= NEAR_R * NEAR_R) near++
      }
      if (near >= maxNear) continue
      anchors.push({ x: px, z: pz })
    }
    if (anchors.length === 0) return

    var anchor = anchors[Math.floor(Math.random() * anchors.length)]
    var ringMin = red ? RED_RING_MIN : RING_MIN
    var ringMax = red ? RED_RING_MAX : RING_MAX
    var tries = red ? RED_TRIES_PER_ATTEMPT : TRIES_PER_ATTEMPT
    for (var t = 0; t < tries; t++) {
      var ang = Math.random() * Math.PI * 2
      var r = ringMin + Math.random() * (ringMax - ringMin)
      var x = Math.floor(anchor.x + Math.cos(ang) * r)
      var z = Math.floor(anchor.z + Math.sin(ang) * r)
      var y = spotOk(level, x, z, allMobs, separation, red)
      if (y < 0) continue
      try {
        server.runCommandSilent('execute in ' + DIM + ' run summon ' + (red ? RED_ID : BROWN_ID) + ' ' +
          (x + 0.5) + ' ' + (y + 1) + ' ' + (z + 0.5) + ' ' + summonNbt(red))
      } catch (e3) {
        warnOnce('summon', e3)
      }
      return // 한 번에 1마리만 — 띄엄띄엄 조금씩
    }
  }

  function isTamed(ent) {
    try { return typeof ent.isTame === 'function' && !!ent.isTame() } catch (e) {}
    return false
  }

  // 안전구역 진입 금지 — 들어온 포자쟁이는 제거한다.
  // 단, 플레이어가 길들인 개체는 펫이라 지우지 않고 태그만 떼어 상한에서 뺀다.
  function sweepSafeZone(server) {
    var level = null
    try { level = server.getLevel(DIM) } catch (e) { level = null }
    if (!level) return
    var mobs = taggedMobs(level)
    for (var i = 0; i < mobs.length; i++) {
      if (isTamed(mobs[i].ent)) {
        try { mobs[i].ent.removeTag(mobs[i].tag) } catch (e0) {}
        continue
      }
      if (!inSafeZone(mobs[i].x, mobs[i].z)) continue
      try { mobs[i].ent.discard() } catch (e1) {
        try { mobs[i].ent.kill() } catch (e2) {}
      }
    }
  }

  try {
    ServerEvents.tick(function (event) {
      tickCount++
      var server = null
      try { server = event.server } catch (e) { server = null }
      if (!server) return
      try {
        if (tickCount % SWEEP_TICKS === 0) sweepSafeZone(server)
        if (tickCount % INTERVAL_TICKS === 0) trySpawn(server, false)
        // 붉은(선공)은 30초 간격 — 갈색 시도와 겹치지 않게 300틱 어긋나게
        if (tickCount % RED_INTERVAL_TICKS === 300) trySpawn(server, true)
      } catch (err) {
        warnOnce('tick', err)
      }
    })
  } catch (eReg) {
    console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eReg)
  }

  console.info(TAG + ' 로드 완료 — 초원(1구역) 안전지대 밖 갈색 포자쟁이 젠 활성 (5초에 1마리 시도 · 전체 최대 ' + MAX_TOTAL + '마리) + 붉은 포자쟁이 선공 (30초에 1마리 시도 · 전체 최대 ' + RED_MAX_TOTAL + '마리)')
})()
