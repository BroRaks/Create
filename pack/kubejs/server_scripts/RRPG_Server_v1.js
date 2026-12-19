// RRPG 차원 (kubejs:rrpg) — 공허 월드 + 입체 사냥터 섬(1~10레벨) + 사냥터 보호/안내
//
// ── 구조 ──────────────────────────────────────────────────────
//   차원 자체는 아무것도 생성되지 않는 공허(flat, 빈 레이어, 평원 바이옴)이고,
//   시작 지점(0, 64, 0)에 반경 96(지름 192) 사냥터 섬을 최초 1회 자동 생성한다.
//   섬은 heightAt(x, z) 결정적 지형 함수(사인/코사인)로 언덕(64~68)·연못 분지(62~63)·
//   외곽 전망 구릉이 입체적으로 만들어진다.
//
// ── 사냥터 구간 (광장 중심에서의 거리) ────────────────────────
//   반경 0~14   : 안전지대 — 모험가 광장 (적대 몹 스폰/침입 차단 · PvP 차단 · Lv.0)
//   반경 14~32  : 1구간 — 평원 초원        (권장 Lv.1~3)
//   반경 32~64  : 2구간 — 숲과 바위 지대    (권장 Lv.4~7)
//   반경 64~96  : 3구간 — 고대 유적 고지대  (권장 Lv.8~10)
//
// ── 명령어 (대소문자 모두 등록) ───────────────────────────────
//   /RRPG, /rrpg, /모험차원  -> RRPG 차원 사냥터 광장으로 이동 (떠나기 전 위치를 기억)
//   /생활월드                -> 떠나기 전 위치로 복귀 (기록이 없으면 오버월드 지표면)
//   /RRPG재생성, /rrpg재생성 -> OP 전용. 섬을 처음 상태로 다시 생성 (섬 위 건축물 삭제됨)
//
// ── 어디에 반영하나 ───────────────────────────────────────────
//   pack/kubejs/server_scripts/RRPG_Server_v1.js
//   pack/kubejs/data/kubejs/dimension/rrpg.json
//   pack/kubejs/data/kubejs/dimension_type/rrpg.json (monster_spawn_light_level 0..15 — 낮에도 일부 스폰)
//
// ── 능력치(RPG 스탯)는 이 차원에서만 적용하는 설계 규칙 ────────
//   판정은 항상 차원 ID 검사로 한다: isRrpgDimension(entity).
//   생활 월드(오버월드 등)에서는 스탯 보너스·몹 레벨 보정을 전부 끄고,
//   차원 이동 시(PlayerChangedDimensionEvent) 재계산해 보너스가 즉시 빠지게 한다.
//   연동 지점은 rrpgOnRpgDimensionState(player, inRrpg, fromId, toId) 한 곳으로 모아 둔다.
//
// ── 1.21.1 API 확인 메모 ─────────────────────────────────────
//   · Level.setBlock(BlockPos, BlockState, int):boolean
//       — kubejs-neoforge-2101.7.2-build.381.jar 바이트코드에서 signature
//         (Lnet/minecraft/core/BlockPos;Lnet/minecraft/world/level/block/state/BlockState;I)Z 확인.
//     대량 생성은 명령어(setblock/fill) 대신 이 네이티브 호출을 쓴다.
//   · BlockState 인자: KubeJS TypeWrapperRegistry 가 BlockState 를 등록해 두어
//     'minecraft:oak_log[axis=z]' 같은 문자열과 Block.defaultBlockState() 객체를 모두 받는다.
//     기본 상태는 Blocks.X.defaultBlockState() 를 한 번 만든 뒤 캐시한다(문자열 파싱 반복 방지).
//   · 엔티티 시선각: 1.21.1 Entity 는 getYRot()/getXRot() 이 정식이고 p.yaw/p.pitch 는 없다.
//     rrpgYawOf/rrpgPitchOf 가 getYRot() → yRot → yaw 순으로 isFinite 를 확인해 읽는다(NaN 저장 방지).
//   · PlayerEvents 에 changedDimension 은 없다 → NativeEvents 로
//     net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerChangedDimensionEvent 를 등록한다.
//   · 폭발 보호: NativeEvents ExplosionEvent$Detonate 의 getAffectedBlocks().clear()
//     (OP/크리에이티브 플레이어가 원인인 폭발은 허용).
//   · PvP: AttackEntityEvent + LivingIncomingDamageEvent(화살 등 투사체 포함).

var RRPG_DIM = 'kubejs:rrpg'
var RRPG_TOP_Y = 64
var RRPG_RADIUS = 96
var RRPG_SAFE_RADIUS = 14
var RRPG_PLAZA_R2 = 196            // 14^2 — 안전지대(광장) 반경
var RRPG_ZONE1_R2 = 1024           // 32^2
var RRPG_ZONE2_R2 = 4096           // 64^2
var RRPG_WALL_MIN_R2 = 8930.25     // 94.5^2 — 외곽 돌담 링
var RRPG_WALL_MAX_R2 = 9120.25     // 95.5^2
var RRPG_BUILT_KEY = 'rrpg_built_v3'
var RRPG_RETURN_KEY = 'rrpg_return_pos'
var RRPG_LAST_DIM_KEY = 'rrpg_last_dim'
var RRPG_LEVEL_KEY = 'rrpg_mob_level'
var RRPG_LEVELED_KEY = 'rrpg_mob_leveled'

// 연못 4곳 — 각 구간 안에 들어오도록 배치. (cx, cz) 중심, rx/rz 반지름
//   분지: 중심 타원 거리 e < 0.55 -> 62(물), 0.55 <= e < 1.0 -> 63(모래·자갈 호안)
var RRPG_PONDS = [
  { cx: 22, cz: -15, rx: 4.2, rz: 6.4 },   // 1구간 작은 연못 (나무 다리)
  { cx: 42, cz: 36, rx: 8, rz: 5.5 },      // 2구간 연못
  { cx: -42, cz: 28, rx: 7, rz: 5 },       // 2구간 연못
  { cx: -48, cz: -60, rx: 8.5, rz: 6.5 }   // 3구간 연못
]

// 3구간 고대 유적 제단 고정 4곳
var RRPG_RUIN_SITES = [[-70, 20], [40, -74], [74, -18], [18, 74]]

// 사냥터 구간 안내 문구
var RRPG_ZONE_TEXT = [
  '🛡 [안전지대] 모험가 광장',
  '⚔ [1구간] 평원 초원 (권장 Lv.1~3)',
  '⚔ [2구간] 숲과 바위 지대 (권장 Lv.4~7)',
  '☠ [3구간] 고대 유적 고지대 (권장 Lv.8~10)'
]

// 적대 몹 판정용 (net.minecraft.world.entity.monster.Monster 상속 + 알려진 ID)
var RRPG_HOSTILE_IDS = {
  'minecraft:zombie': 1, 'minecraft:husk': 1, 'minecraft:drowned': 1, 'minecraft:zombie_villager': 1,
  'minecraft:skeleton': 1, 'minecraft:stray': 1, 'minecraft:bogged': 1, 'minecraft:wither_skeleton': 1,
  'minecraft:creeper': 1, 'minecraft:spider': 1, 'minecraft:cave_spider': 1, 'minecraft:silverfish': 1,
  'minecraft:endermite': 1, 'minecraft:enderman': 1, 'minecraft:witch': 1, 'minecraft:slime': 1,
  'minecraft:magma_cube': 1, 'minecraft:blaze': 1, 'minecraft:ghast': 1, 'minecraft:phantom': 1,
  'minecraft:pillager': 1, 'minecraft:vindicator': 1, 'minecraft:evoker': 1, 'minecraft:ravager': 1,
  'minecraft:vex': 1, 'minecraft:illusioner': 1, 'minecraft:guardian': 1, 'minecraft:shulker': 1,
  'minecraft:breeze': 1
}
// 보스는 레벨 스케일링에서 제외
var RRPG_BOSS_IDS = {
  'minecraft:wither': 1, 'minecraft:ender_dragon': 1, 'minecraft:warden': 1, 'minecraft:elder_guardian': 1
}
// 한국어 몹 이름 (없으면 getName() / ID 로 대체)
var RRPG_MOB_NAMES = {
  'minecraft:zombie': '좀비', 'minecraft:husk': '허스크', 'minecraft:drowned': '익사한 좀비',
  'minecraft:zombie_villager': '좀비 주민', 'minecraft:skeleton': '스켈레톤', 'minecraft:stray': '스트레이',
  'minecraft:creeper': '크리퍼', 'minecraft:spider': '거미', 'minecraft:cave_spider': '동굴 거미',
  'minecraft:witch': '마녀', 'minecraft:slime': '슬라임', 'minecraft:magma_cube': '마그마 큐브',
  'minecraft:enderman': '엔더맨', 'minecraft:endermite': '엔더마이트', 'minecraft:phantom': '팬텀',
  'minecraft:pillager': '약탈자', 'minecraft:vindicator': '변명자', 'minecraft:evoker': '소환사',
  'minecraft:blaze': '블레이즈', 'minecraft:ghast': '가스트', 'minecraft:guardian': '가디언'
}

// 모듈 상태
var RRPG_STATES = {}
var RRPG_POS_CLASS = null
var RRPG_BLOCKS_CLASS = null
var RRPG_ATTRIBUTES_CLASS = null
var RRPG_MONSTER_CLASS = null
var RRPG_PLAYER_CLASS = null
var RRPG_WARNED = {}
var RRPG_BUILD_ERRORS = 0
var RRPG_PLACED_COUNT = 0
var RRPG_CMD_COUNT = 0
var RRPG_RNG_STATE = 20261220
var RRPG_RESERVED = []
var RRPG_ZONE_CACHE = {}
var RRPG_TICK_FALLBACK = 0
var RRPG_PROTECT_MSG_AT = {}
var RRPG_RESCUE_COUNT = 0

function rrpgWarnOnce(key, err) {
  if (RRPG_WARNED[key]) return
  RRPG_WARNED[key] = true
  try { console.error('[RRPG] ' + key + ' 오류: ' + err) } catch (e) {}
}

// ══════════════════════════════════════════════════════════════
// 1) 차원 판정 (설계 규칙의 단일 진입점)
// ══════════════════════════════════════════════════════════════
function rrpgDimString(obj) {
  if (obj == null) return ''
  try {
    var dl = obj.level
    if (dl) {
      var d0 = dl.dimension
      if (d0 !== undefined && d0 !== null) {
        var s0 = String(d0)
        if (s0 && s0 !== 'undefined') return s0
      }
    }
  } catch (e0) {}
  try {
    var d1 = obj.dimension
    if (d1 !== undefined && d1 !== null) {
      var s1 = String(d1)
      if (s1 && s1 !== 'undefined') return s1
    }
  } catch (e1) {}
  try {
    var lv = obj.getLevel()
    if (lv) {
      var d2 = lv.dimension
      if (d2 !== undefined && d2 !== null) {
        var s2 = String(d2)
        if (s2 && s2 !== 'undefined') return s2
      }
    }
  } catch (e2) {}
  try {
    var d3 = obj.getDimension()
    if (d3 !== undefined && d3 !== null) {
      var s3 = String(d3)
      if (s3 && s3 !== 'undefined') return s3
    }
  } catch (e3) {}
  return ''
}

function isRrpgDimension(entity) {
  return rrpgDimString(entity) === RRPG_DIM
}

// 다중 대륙(RRPG_World_Shared_v1 · RRPG_Continent_Server_v1 · RRPG_Portal_Server_v1) 연동 지점.
//   · 시작 섬(광장 중심 반경 96 + 여유) 밖의 테마 섬은 대륙 스크립트가 구역 안내·안전지대·몹 레벨을 맡는다.
function rrpgOnStarterIsland(x, z) {
  var ex = Number(x), ez = Number(z)
  if (!isFinite(ex) || !isFinite(ez)) return true
  var lim = RRPG_RADIUS + 8
  return (ex * ex + ez * ez) <= lim * lim
}
function rrpgContinentHook(name) {
  try {
    if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.srv) {
      var fn = global.RRPGWorld.srv[name]
      if (typeof fn === 'function') return fn
    }
  } catch (e) {}
  return null
}

function rrpgResourceKeyId(key) {
  if (!key) return ''
  try {
    var loc = key.location()
    var s = String(loc)
    if (s.indexOf(':') > 0) return s
  } catch (e0) {}
  try {
    var s2 = String(key)
    // ResourceKey[minecraft:dimension / kubejs:rrpg]
    var m0 = /\/\s*([a-z0-9_.-]+:[a-z0-9_.\/-]+)\s*\]/.exec(s2)
    if (m0) return m0[1]
    var all = s2.match(/[a-z0-9_.-]+:[a-z0-9_.\/-]+/g)
    if (all && all.length > 0) return all[all.length - 1]
  } catch (e1) {}
  return ''
}

// ══════════════════════════════════════════════════════════════
// 2) 지형 함수 — heightAt(x, z) · 구간 판정 · 몹 레벨
// ══════════════════════════════════════════════════════════════
function rrpgClamp(v, lo, hi) {
  if (v < lo) return lo
  if (v > hi) return hi
  return v
}

function rrpgSmooth(t) {
  return t * t * (3 - 2 * t)
}

function rrpgHash2(x, z) {
  var n = Math.imul(x | 0, 374761393) + Math.imul(z | 0, 668265263)
  n = (n ^ (n >>> 13)) | 0
  n = Math.imul(n, 1274126177) | 0
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function rrpgHash3(x, y, z) {
  var n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 1274126177)
  n = (n ^ (n >>> 13)) | 0
  n = Math.imul(n, 1103515245) | 0
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296
}

function rrpgInCampCell(x, z) {
  return x >= -17 && x <= -5 && z >= -17 && z <= -5
}

function rrpgIsPathPoint(x, z) {
  if (x >= -1 && x <= 1 && Math.abs(z) >= 14 && Math.abs(z) <= 93) return true
  if (z >= -1 && z <= 1 && Math.abs(x) >= 14 && Math.abs(x) <= 93) return true
  return false
}

function rrpgIsTrailPoint(x, z) {
  // 동쪽 길 → 1구간 연못 나무 다리로 이어지는 1칸 오솔길
  return x === 16 && z >= -13 && z <= -2
}

// 실제 지표(맨 위 고체 블록)의 y. 광장·캠프는 64 평지, 연못 분지는 62~63, 그 외 완만한 언덕 64~68.
function rrpgHeightAt(x, z) {
  var r = Math.sqrt(x * x + z * z)
  if (r <= 14) return RRPG_TOP_Y
  if (rrpgInCampCell(x, z)) return RRPG_TOP_Y
  var i
  for (i = 0; i < RRPG_PONDS.length; i++) {
    var p = RRPG_PONDS[i]
    var ex = (x - p.cx) / p.rx
    var ez = (z - p.cz) / p.rz
    var e = Math.sqrt(ex * ex + ez * ez)
    if (e < 0.55) return 62
    if (e < 1.0) return 63
  }
  var h = 65.3
    + 1.15 * Math.sin(x * 0.085) * Math.cos(z * 0.075)
    + 0.85 * Math.sin((x + z) * 0.05 + 1.3)
    + 0.5 * Math.cos(x * 0.16 - z * 0.12)
  var t = rrpgSmooth(rrpgClamp((r - 14) / 7, 0, 1))
  h = 64 + (h - 64) * t
  // 외곽으로 갈수록 높아지는 전망 구릉 (r 76~92)
  var rim = rrpgClamp((r - 76) / 16, 0, 1)
  h += rim * rim * 2.0
  // 작은 기복
  h += 0.35 * Math.sin(x * 0.37 + z * 0.21) * Math.sin(z * 0.31 - x * 0.11 + 0.7)
  // 연못 가장자리는 완만하게 64 로 이어 준다
  for (i = 0; i < RRPG_PONDS.length; i++) {
    var p2 = RRPG_PONDS[i]
    var ex2 = (x - p2.cx) / p2.rx
    var ez2 = (z - p2.cz) / p2.rz
    var e2 = Math.sqrt(ex2 * ex2 + ez2 * ez2)
    if (e2 < 1.6) {
      var w = rrpgSmooth(rrpgClamp((e2 - 1.0) / 0.6, 0, 1))
      h = 64 + (h - 64) * w
    }
  }
  var out = Math.round(h)
  if (out < 64) out = 64
  if (out > 68) out = 68
  return out
}

function rrpgZoneOf(x, z) {
  var r2 = x * x + z * z
  if (r2 <= RRPG_PLAZA_R2) return 0
  if (r2 <= RRPG_ZONE1_R2) return 1
  if (r2 <= RRPG_ZONE2_R2) return 2
  return 3
}

function rrpgZoneMessage(zone) {
  if (zone === 0) return '§b' + RRPG_ZONE_TEXT[0]
  if (zone === 1) return '§a' + RRPG_ZONE_TEXT[1]
  if (zone === 2) return '§e' + RRPG_ZONE_TEXT[2]
  return '§c' + RRPG_ZONE_TEXT[3]
}

function rrpgInSafeZone(x, z) {
  var ex = Number(x)
  var ez = Number(z)
  if (!isFinite(ex) || !isFinite(ez)) return false
  if (ex * ex + ez * ez <= RRPG_PLAZA_R2) return true
  var hz = rrpgContinentHook('isInSafeZone')
  if (hz) {
    try { return !!hz(ex, ez) } catch (e) {}
  }
  return false
}

// 거리 기반 몹 레벨(0 = 안전지대). 1구간 1~3 · 2구간 4~7 · 3구간 8~10
function rrpgMobLevelAt(x, z) {
  var r = Math.sqrt(x * x + z * z)
  if (r <= 14) return 0
  if (r <= 32) return 1 + Math.min(2, Math.floor((r - 14) / 6))
  if (r <= 64) return 4 + Math.min(3, Math.floor((r - 32) / 8))
  return 8 + Math.min(2, Math.floor((r - 64) / 11))
}

// Lv.1 = 1.0배, Lv.10 = 체력 2.2배 · 공격력 1.6배 (선형)
function rrpgHealthScale(lv) {
  if (lv <= 1) return 1
  return Math.round((1 + (lv - 1) * (1.2 / 9)) * 1000) / 1000
}

function rrpgAttackScale(lv) {
  if (lv <= 1) return 1
  return Math.round((1 + (lv - 1) * (0.6 / 9)) * 1000) / 1000
}

function rrpgLevelColor(lv) {
  if (lv <= 3) return 'green'
  if (lv <= 7) return 'yellow'
  return 'red'
}

// ══════════════════════════════════════════════════════════════
// 3) 지표 블록 결정 (지형·연못·길·구간 테마)
// ══════════════════════════════════════════════════════════════
function rrpgSurfaceId(x, z, h) {
  if (h < 64) {
    if (h <= 62) return 'minecraft:sand'
    var hp = rrpgHash2(x + 11, z - 7)
    if (hp < 0.5) return 'minecraft:sand'
    if (hp < 0.8) return 'minecraft:gravel'
    return 'minecraft:clay'
  }
  if (rrpgIsPathPoint(x, z) || rrpgIsTrailPoint(x, z)) return 'minecraft:dirt_path'
  if (rrpgInCampCell(x, z)) return 'minecraft:coarse_dirt'
  var r = Math.sqrt(x * x + z * z)
  if (r > 93.5) return 'minecraft:cobbled_deepslate'
  if (r <= 14) return 'minecraft:grass_block' // 광장 바닥으로 덮어 쓴다
  var hsh = rrpgHash2(x, z)
  if (r <= 32) {
    if (hsh < 0.03) return 'minecraft:coarse_dirt'
    return 'minecraft:grass_block'
  }
  if (r <= 64) {
    var n2 = Math.sin(x * 0.21 + 1.1) * Math.cos(z * 0.19) + Math.sin((x - z) * 0.11)
    if (hsh > 0.965) return 'minecraft:podzol'
    if (n2 < -1.2) return 'minecraft:moss_block'
    if (hsh < 0.05) return 'minecraft:coarse_dirt'
    return 'minecraft:grass_block'
  }
  // 3구간: 어두운 흙·이끼·돌이 섞인 고지대
  if (hsh < 0.22) return 'minecraft:coarse_dirt'
  if (hsh < 0.42) return 'minecraft:podzol'
  if (hsh < 0.62) return 'minecraft:moss_block'
  if (hsh < 0.76) return 'minecraft:stone'
  if (hsh < 0.84) return 'minecraft:mossy_cobblestone'
  return 'minecraft:grass_block'
}

function rrpgSoilId(surfaceId) {
  if (surfaceId === 'minecraft:sand') return 'minecraft:sand'
  if (surfaceId === 'minecraft:clay') return 'minecraft:clay'
  if (surfaceId === 'minecraft:gravel') return 'minecraft:sand'
  if (surfaceId === 'minecraft:stone' || surfaceId === 'minecraft:mossy_cobblestone' || surfaceId === 'minecraft:cobbled_deepslate') return 'minecraft:cobbled_deepslate'
  return 'minecraft:dirt'
}

function rrpgDeepId(x, y, z, r, yb) {
  var n = rrpgHash3(x, y, z)
  // 밑동 아래쪽 2칸은 더 어두운 바위
  if (y <= yb + 1) {
    if (r > 64) return 'minecraft:deepslate'
    return n < 0.55 ? 'minecraft:stone' : 'minecraft:deepslate'
  }
  if (r > 64) {
    if (n < 0.46) return 'minecraft:deepslate'
    if (n < 0.68) return 'minecraft:stone'
    if (n < 0.82) return 'minecraft:tuff'
    if (n < 0.93) return 'minecraft:andesite'
    return 'minecraft:cobbled_deepslate'
  }
  if (n < 0.72) return 'minecraft:stone'
  if (n < 0.84) return 'minecraft:andesite'
  if (n < 0.92) return 'minecraft:diorite'
  return 'minecraft:deepslate'
}

function rrpgPlazaFloorId(x, z) {
  var r = Math.sqrt(x * x + z * z)
  if (x === 0 && z === 0) return 'minecraft:polished_andesite'
  if (r <= 2.9) return 'minecraft:polished_andesite'
  if (Math.abs(r - 5.5) <= 0.55) return 'minecraft:stone_bricks'
  if (Math.abs(r - 10.5) <= 0.55) return 'minecraft:stone_bricks'
  if (r >= 12.9) {
    var hb = rrpgHash2(x, z)
    return hb < 0.3 ? 'minecraft:mossy_stone_bricks' : 'minecraft:stone_bricks'
  }
  var h = rrpgHash2(x, z)
  if (h < 0.42) return 'minecraft:stone_bricks'
  if (h < 0.57) return 'minecraft:mossy_stone_bricks'
  if (h < 0.82) return 'minecraft:andesite'
  return 'minecraft:cobblestone'
}

// ══════════════════════════════════════════════════════════════
// 4) 네이티브 블록 배치 도우미 (Level.setBlock)
// ══════════════════════════════════════════════════════════════
function rrpgBlocks() {
  if (RRPG_BLOCKS_CLASS !== null) return RRPG_BLOCKS_CLASS
  try { RRPG_BLOCKS_CLASS = Java.loadClass('net.minecraft.world.level.block.Blocks') } catch (e) { RRPG_BLOCKS_CLASS = undefined }
  return RRPG_BLOCKS_CLASS
}

function rrpgPosClass() {
  if (RRPG_POS_CLASS !== null) return RRPG_POS_CLASS
  try { RRPG_POS_CLASS = Java.loadClass('net.minecraft.core.BlockPos') } catch (e) {
    try { RRPG_POS_CLASS = BlockPos } catch (e2) { RRPG_POS_CLASS = undefined }
  }
  return RRPG_POS_CLASS
}

function rrpgAttrClass() {
  if (RRPG_ATTRIBUTES_CLASS !== null) return RRPG_ATTRIBUTES_CLASS
  try { RRPG_ATTRIBUTES_CLASS = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes') } catch (e) { RRPG_ATTRIBUTES_CLASS = undefined }
  return RRPG_ATTRIBUTES_CLASS
}

function rrpgAttrHolder(name) {
  var C = rrpgAttrClass()
  if (!C) return null
  try { return C[name] || null } catch (e) { return null }
}

// 기본 상태 BlockState 캐시 — 'minecraft:oak_log' 같은 단순 ID 는 Blocks.X.defaultBlockState()
// 속성이 필요한 소수 블록은 문자열 그대로 넘겨 KubeJS 가 BlockState 로 변환하게 한다.
function rrpgState(id) {
  var cached = RRPG_STATES[id]
  if (cached !== undefined) return cached
  var B = rrpgBlocks()
  var st = null
  if (B && id.indexOf('[') < 0 && id.indexOf('{') < 0) {
    try {
      var cut = id.indexOf(':')
      var path = cut >= 0 ? id.substring(cut + 1) : id
      var field = path.toUpperCase()
      var blk = B[field]
      if (blk && typeof blk.defaultBlockState === 'function') st = blk.defaultBlockState()
    } catch (e) {}
  }
  if (!st) st = id
  RRPG_STATES[id] = st
  return st
}

function rrpgPlace(level, x, y, z, state) {
  var C = rrpgPosClass()
  if (!C) return false
  try {
    level.setBlock(new C(x, y, z), state, 3)
    RRPG_PLACED_COUNT++
    return true
  } catch (e) {
    RRPG_BUILD_ERRORS++
    if (RRPG_BUILD_ERRORS <= 5) console.error('[RRPG] 블록 배치 실패 (' + x + ',' + y + ',' + z + '): ' + e)
    return false
  }
}

function rrpgPlaceId(level, x, y, z, id) {
  return rrpgPlace(level, x, y, z, rrpgState(id))
}

function rrpgPlaceFoundation(level, x, z, h, baseY, id) {
  for (var y = h + 1; y < baseY; y++) rrpgPlaceId(level, x, y, z, id)
}

function rrpgSet(server, x, y, z, block) {
  rrpgCmd(server, 'setblock ' + x + ' ' + y + ' ' + z + ' ' + block)
}

function rrpgCmd(server, cmd) {
  RRPG_CMD_COUNT++
  try {
    server.runCommandSilent('execute in ' + RRPG_DIM + ' run ' + cmd)
  } catch (e) {
    console.error('[RRPG] 명령 실패: ' + cmd + ' / ' + e)
  }
}

function rrpgBlockIdAt(level, x, y, z) {
  try {
    var b = level.getBlock(x, y, z)
    if (b) {
      var id = String(b.id)
      if (id && id.indexOf(':') > 0) return id
    }
  } catch (e) {}
  try {
    var C = rrpgPosClass()
    if (C) {
      var st = level.getBlockState(new C(x, y, z))
      if (st) {
        var id2 = ''
        try { id2 = String(st.getBlock().kjs$getId()) } catch (e2) {}
        if (!id2) { try { id2 = String(st.id) } catch (e3) {} }
        if (id2 && id2.indexOf(':') > 0) return id2
      }
    }
  } catch (e4) {}
  return ''
}

// ══════════════════════════════════════════════════════════════
// 5) 월드(섬) 생성 — 지형 · 광장 · 캠프 · 관문 · 구간별 테마 · 외곽 담
// ══════════════════════════════════════════════════════════════
function rrpgClearAll(server) {
  // y 48..86, x -96..96, z -96..96 을 z 4행씩 49개 fill 로 비운다
  //   한 명령 = 193 * 39 * 4 = 30,108 블록 (바닐라 fill 한도 32,768 이하)
  for (var z0 = -96; z0 <= 96; z0 += 4) {
    var z1 = Math.min(96, z0 + 3)
    rrpgCmd(server, 'fill -96 48 ' + z0 + ' 96 86 ' + z1 + ' minecraft:air')
  }
}

function rrpgBuildTerrain(level) {
  var R = RRPG_RADIUS
  var x, z
  for (x = -R; x <= R; x++) {
    for (z = -R; z <= R; z++) {
      var r2 = x * x + z * z
      if (r2 > R * R) continue
      var r = Math.sqrt(r2)
      var h = rrpgHeightAt(x, z)
      var surf = rrpgSurfaceId(x, z, h)
      rrpgPlaceId(level, x, h, z, surf)
      var soil = rrpgSoilId(surf)
      // 부유섬 두께: 가장자리로 갈수록 얇아지고, 사인 굴곡 + 종유석 돌기가 붙는다
      var thick = 3 + 8.5 * Math.pow(1 - r / R, 1.2)
        + 1.8 * Math.sin(x * 0.19 + z * 0.07) * Math.cos(z * 0.16 - 0.5)
        + 1.0 * Math.sin(x * 0.41 + 0.3)
      var spike = Math.sin(x * 0.53 + 0.3) * Math.sin(z * 0.47 + 1.1)
      if (spike > 0.7) thick += (spike - 0.7) * 14
      var depth = Math.round(thick)
      if (depth < 2) depth = 2
      var yb = h - depth + 1
      if (yb < 42) yb = 42
      for (var y = h - 1; y >= yb; y--) {
        var id = y >= h - 3 ? soil : rrpgDeepId(x, y, z, r, yb)
        rrpgPlaceId(level, x, y, z, id)
      }
    }
  }
  // 생성 확인용 심층 표식 (광장 한가운데 아래 바위 속)
  rrpgPlaceId(level, 0, 53, 0, 'minecraft:bedrock')
}

function rrpgNearWaterCol(x, z) {
  return rrpgHeightAt(x + 1, z) === 62 || rrpgHeightAt(x - 1, z) === 62 ||
    rrpgHeightAt(x, z + 1) === 62 || rrpgHeightAt(x, z - 1) === 62
}

function rrpgFillPonds(level) {
  var i, x, z
  for (i = 0; i < RRPG_PONDS.length; i++) {
    var p = RRPG_PONDS[i]
    var x0 = Math.floor(p.cx - p.rx - 1), x1 = Math.ceil(p.cx + p.rx + 1)
    var z0 = Math.floor(p.cz - p.rz - 1), z1 = Math.ceil(p.cz + p.rz + 1)
    for (x = x0; x <= x1; x++) {
      for (z = z0; z <= z1; z++) {
        if (rrpgHeightAt(x, z) === 62) rrpgPlaceId(level, x, 63, z, 'minecraft:water')
      }
    }
  }
  // 수련잎 (물 위 y=64)
  var pads = [
    [21, -12], [23, -12], [22, -18], [21, -17],
    [40, 35], [43, 37], [45, 35], [41, 38],
    [-44, 27], [-41, 29], [-43, 31],
    [-50, -60], [-47, -58], [-52, -62]
  ]
  for (var j = 0; j < pads.length; j++) {
    if (rrpgHeightAt(pads[j][0], pads[j][1]) === 62) rrpgPlaceId(level, pads[j][0], 64, pads[j][1], 'minecraft:lily_pad')
  }
  // 호안(63) 중 물(62)에 인접한 칸에 사탕수수 (결정적 해시로 몇 그루만)
  var canes = 0
  for (i = 0; i < RRPG_PONDS.length; i++) {
    var p2 = RRPG_PONDS[i]
    var a0 = Math.floor(p2.cx - p2.rx - 1), a1 = Math.ceil(p2.cx + p2.rx + 1)
    var b0 = Math.floor(p2.cz - p2.rz - 1), b1 = Math.ceil(p2.cz + p2.rz + 1)
    for (x = a0; x <= a1 && canes < 10; x++) {
      for (z = b0; z <= b1 && canes < 10; z++) {
        if (rrpgHeightAt(x, z) !== 63) continue
        if (rrpgSurfaceId(x, z, 63) !== 'minecraft:sand') continue // 사탕수수는 모래 위에서만 자란다
        if (!rrpgNearWaterCol(x, z)) continue
        if (rrpgHash2(x + 31, z - 17) > 0.06) continue
        rrpgPlaceId(level, x, 64, z, 'minecraft:sugar_cane')
        rrpgPlaceId(level, x, 65, z, 'minecraft:sugar_cane')
        canes++
      }
    }
  }
}

function rrpgBuildBridge(level) {
  // 1구간 작은 연못 (22, -15) 위 나무 다리 — x 16..28, z -16..-14, 판자 y=64
  for (var x = 16; x <= 28; x++) {
    for (var z = -16; z <= -14; z++) {
      var edge = (z === -16 || z === -14)
      var id = edge ? 'minecraft:oak_planks'
        : ((x % 2 === 0) ? 'minecraft:spruce_planks' : 'minecraft:oak_planks')
      rrpgPlaceId(level, x, 64, z, id)
      if (x >= 17 && x <= 27) {
        rrpgPlaceId(level, x, 65, -16, 'minecraft:oak_fence')
        rrpgPlaceId(level, x, 65, -14, 'minecraft:oak_fence')
      }
    }
  }
  // 물속 받침 통나무 기둥
  var supports = [[21, -16], [23, -16], [21, -14], [23, -14]]
  for (var s = 0; s < supports.length; s++) rrpgPlaceId(level, supports[s][0], 63, supports[s][1], 'minecraft:oak_log')
}

function rrpgBuildPlaza(level) {
  var top = RRPG_TOP_Y
  var x, z
  for (x = -14; x <= 14; x++) {
    for (z = -14; z <= 14; z++) {
      if (x * x + z * z > RRPG_PLAZA_R2) continue
      rrpgPlaceId(level, x, top, z, rrpgPlazaFloorId(x, z))
    }
  }
  // 중앙 워프 제단/분수 — 5x5 테두리 + 3x3 물 + 중앙 기둥 + 등대
  for (x = -2; x <= 2; x++) {
    for (z = -2; z <= 2; z++) {
      if (x === 0 && z === 0) continue
      if (Math.abs(x) === 2 || Math.abs(z) === 2) {
        var corner = (Math.abs(x) === 2 && Math.abs(z) === 2)
        rrpgPlaceId(level, x, top + 1, z, corner ? 'minecraft:chiseled_stone_bricks' : 'minecraft:stone_bricks')
      } else {
        rrpgPlaceId(level, x, top + 1, z, 'minecraft:water')
      }
    }
  }
  rrpgPlaceId(level, 0, top + 1, 0, 'minecraft:polished_andesite')
  rrpgPlaceId(level, 0, top + 2, 0, 'minecraft:polished_andesite')
  rrpgPlaceId(level, 0, top + 3, 0, 'minecraft:chiseled_stone_bricks')
  rrpgPlaceId(level, 0, top + 4, 0, 'minecraft:sea_lantern')
  // 광장 네 모서리 랜턴 기둥
  var posts = [[8, 8], [8, -8], [-8, 8], [-8, -8]]
  for (var i = 0; i < posts.length; i++) {
    var px = posts[i][0], pz = posts[i][1]
    rrpgPlaceId(level, px, top + 1, pz, 'minecraft:stone_bricks')
    rrpgPlaceId(level, px, top + 2, pz, 'minecraft:stone_bricks')
    rrpgPlaceId(level, px, top + 3, pz, 'minecraft:chiseled_stone_bricks')
    rrpgPlaceId(level, px, top + 4, pz, 'minecraft:lantern')
  }
}

// 진행축에 수직 ±3 까지 들보가 놓인 아치 관문.
// alongZ=true 이면 길이 z 축(북/남 관문), false 면 x 축(동/서 관문).
function rrpgArchGate(level, gx, gz, alongZ, baseY, pillarH, pillarIds, beamId, beamEdgeId) {
  var p1x = alongZ ? gx - 2 : gx
  var p1z = alongZ ? gz : gz - 2
  var p2x = alongZ ? gx + 2 : gx
  var p2z = alongZ ? gz : gz + 2
  var h1 = rrpgHeightAt(p1x, p1z)
  var h2 = rrpgHeightAt(p2x, p2z)
  rrpgPlaceFoundation(level, p1x, p1z, h1, baseY, pillarIds[0])
  rrpgPlaceFoundation(level, p2x, p2z, h2, baseY, pillarIds[0])
  var k
  for (k = 0; k < pillarH; k++) {
    var pid = pillarIds[Math.min(k, pillarIds.length - 1)]
    rrpgPlaceId(level, p1x, baseY + 1 + k, p1z, pid)
    rrpgPlaceId(level, p2x, baseY + 1 + k, p2z, pid)
  }
  var beamY = baseY + pillarH + 1
  for (var perp = -3; perp <= 3; perp++) {
    var bx = alongZ ? gx + perp : gx
    var bz = alongZ ? gz : gz + perp
    var bid = (perp === -3 || perp === 3) ? beamEdgeId : beamId
    rrpgPlaceId(level, bx, beamY, bz, bid)
    if (perp === -3 || perp === 3) rrpgPlaceId(level, bx, beamY + 1, bz, 'minecraft:stone_brick_slab')
  }
  // 들보 아래 중앙에 매다는 랜턴
  var lx = alongZ ? gx : gx
  var lz = alongZ ? gz : gz
  rrpgPlace(level, lx, beamY - 1, lz, 'minecraft:lantern[hanging=true]')
}

function rrpgJsonText(text, color, bold) {
  var s = String(text).replace(/\\/g, '\\\\').replace(/"/g, '\\"')
  return '{"text":"' + s + '","color":"' + color + '"' + (bold ? ',"bold":true' : '') + '}'
}

function rrpgSignSnbt(line1, line2) {
  var m1 = rrpgJsonText(line1, 'gold', true)
  var m2 = rrpgJsonText(line2, 'white', false)
  var e = '{"text":""}'
  return '{front_text:{messages:[\'' + m1 + '\',\'' + m2 + '\',\'' + e + '\',\'' + e + '\'],color:"black",has_glowing_text:0b}}'
}

function rrpgPlaceSign(server, x, y, z, signBlockId, line1, line2) {
  rrpgSet(server, x, y, z, signBlockId + rrpgSignSnbt(line1, line2))
}

function rrpgGateBaseY(gx, gz, alongZ) {
  // 기둥(±2) 뿐 아니라 통행로(±1, 0) 의 지형 높이까지 포함해야 아치 입구를
  // 언덕이 막지 않는다.
  var baseY = 0
  for (var o = -2; o <= 2; o++) {
    var h = alongZ ? rrpgHeightAt(gx + o, gz) : rrpgHeightAt(gx, gz + o)
    if (h > baseY) baseY = h
  }
  return baseY
}

function rrpgBuildExitArches(level, server) {
  // [dirX, dirZ, signRotation, line1, line2]
  var exits = [
    [0, -1, 0, '북쪽 · 숲길', '1구간 Lv.1~3'],
    [0, 1, 8, '남쪽 · 초원 연못', '1구간 Lv.1~3'],
    [1, 0, 12, '동쪽 · 바위 지대', '2구간 Lv.4~7'],
    [-1, 0, 4, '서쪽 · 유적 고지대', '3구간 Lv.8~10']
  ]
  for (var i = 0; i < exits.length; i++) {
    var dx = exits[i][0], dz = exits[i][1], rot = exits[i][2]
    var alongZ = dz !== 0
    var gx = dx * 14, gz = dz * 14
    var baseY = rrpgGateBaseY(gx, gz, alongZ)
    rrpgArchGate(level, gx, gz, alongZ, baseY, 4,
      ['minecraft:chiseled_stone_bricks', 'minecraft:stone_bricks', 'minecraft:stone_bricks', 'minecraft:mossy_stone_bricks'],
      'minecraft:stone_bricks', 'minecraft:mossy_stone_bricks')
    var sx = alongZ ? (dz < 0 ? -3 : 3) : dx * 16
    var sz = alongZ ? dz * 16 : (dx > 0 ? 3 : -3)
    var sy = rrpgHeightAt(sx, sz) + 1
    rrpgPlaceSign(server, sx, sy, sz, 'minecraft:oak_sign[rotation=' + rot + ']', exits[i][3], exits[i][4])
  }
}

function rrpgBuildCamp(level) {
  var top = RRPG_TOP_Y
  var x, z
  for (x = -15; x <= -6; x++) {
    for (z = -15; z <= -6; z++) rrpgPlaceId(level, x, top, z, 'minecraft:coarse_dirt')
  }
  // 모닥불 화덕 바닥
  for (x = -12; x <= -10; x++) {
    for (z = -12; z <= -10; z++) rrpgPlaceId(level, x, top, z, 'minecraft:stone_bricks')
  }
  // 양털 천막 지붕 (5x5, 테두리 주황 · 안쪽 흰색) y=67
  for (x = -14; x <= -10; x++) {
    for (z = -13; z <= -9; z++) {
      var border = (x === -14 || x === -10 || z === -13 || z === -9)
      rrpgPlaceId(level, x, top + 3, z, border ? 'minecraft:orange_wool' : 'minecraft:white_wool')
    }
  }
  // 천막 기둥 4개
  var posts = [[-14, -13], [-10, -13], [-14, -9], [-10, -9]]
  for (var i = 0; i < posts.length; i++) {
    rrpgPlaceId(level, posts[i][0], top + 1, posts[i][1], 'minecraft:oak_log')
    rrpgPlaceId(level, posts[i][0], top + 2, posts[i][1], 'minecraft:oak_log')
  }
  // 모닥불 · 통나무 의자
  rrpgPlaceId(level, -12, top + 1, -11, 'minecraft:campfire')
  rrpgPlace(level, -14, top + 1, -11, 'minecraft:oak_log[axis=z]')
  rrpgPlace(level, -10, top + 1, -11, 'minecraft:oak_log[axis=z]')
  rrpgPlace(level, -12, top + 1, -13, 'minecraft:oak_log[axis=x]')
  // 모루 · 작업대 · 배럴 · 랜턴
  rrpgPlaceId(level, -8, top + 1, -13, 'minecraft:anvil')
  rrpgPlaceId(level, -8, top + 1, -12, 'minecraft:crafting_table')
  rrpgPlaceId(level, -8, top + 1, -11, 'minecraft:barrel')
  rrpgPlaceId(level, -7, top + 1, -14, 'minecraft:barrel')
  rrpgPlaceId(level, -7, top + 1, -9, 'minecraft:lantern')
  rrpgPlace(level, -13, top + 2, -10, 'minecraft:lantern[hanging=true]')
  rrpgPlace(level, -11, top + 2, -12, 'minecraft:lantern[hanging=true]')
}

function rrpgBuildGates(level) {
  var dirs1 = [[0, -32], [0, 32], [32, 0], [-32, 0]]
  var i
  for (i = 0; i < dirs1.length; i++) {
    var gx = dirs1[i][0], gz = dirs1[i][1]
    var alongZ = gx === 0
    var baseY = rrpgGateBaseY(gx, gz, alongZ)
    rrpgArchGate(level, gx, gz, alongZ, baseY, 4,
      ['minecraft:stone_bricks', 'minecraft:stone_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:chiseled_stone_bricks'],
      'minecraft:stone_bricks', 'minecraft:mossy_stone_bricks')
  }
  var dirs2 = [[0, -64], [0, 64], [64, 0], [-64, 0]]
  for (i = 0; i < dirs2.length; i++) {
    var gx2 = dirs2[i][0], gz2 = dirs2[i][1]
    var alongZ2 = gx2 === 0
    var baseY2 = rrpgGateBaseY(gx2, gz2, alongZ2)
    rrpgArchGate(level, gx2, gz2, alongZ2, baseY2, 5,
      ['minecraft:mossy_stone_bricks', 'minecraft:stone_bricks', 'minecraft:cracked_stone_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:chiseled_stone_bricks'],
      'minecraft:mossy_stone_bricks', 'minecraft:cracked_stone_bricks')
  }
}

// ── 장식 배치 공통 도우미 ──────────────────────────────────────
function rrpgReserve(x, z, r) {
  RRPG_RESERVED.push({ x: x, z: z, r: r })
}

function rrpgResetReserved() {
  RRPG_RESERVED = []
  rrpgReserve(0, 0, 15.5)
  rrpgReserve(-10.5, -10.5, 7.5)
  var i
  for (i = 0; i < RRPG_PONDS.length; i++) rrpgReserve(RRPG_PONDS[i].cx, RRPG_PONDS[i].cz, Math.max(RRPG_PONDS[i].rx, RRPG_PONDS[i].rz) + 1.5)
  rrpgReserve(22, -15, 6.5)
  var gates = [[0, -32], [0, 32], [32, 0], [-32, 0], [0, -64], [0, 64], [64, 0], [-64, 0]]
  for (i = 0; i < gates.length; i++) rrpgReserve(gates[i][0], gates[i][1], 5)
  for (i = 0; i < RRPG_RUIN_SITES.length; i++) rrpgReserve(RRPG_RUIN_SITES[i][0], RRPG_RUIN_SITES[i][1], 5)
  rrpgReserve(66, 34, 5.5)
  rrpgReserve(61.5, 32, 4)
  var signs = [[-3, -16], [3, 16], [16, 3], [-16, -3]]
  for (i = 0; i < signs.length; i++) rrpgReserve(signs[i][0], signs[i][1], 2)
}

function rrpgSpotFree(x, z, margin) {
  var r = Math.sqrt(x * x + z * z)
  if (r < 15.5 + margin || r > 91 - margin) return false
  // 길(3칸) · 오솔길 · 다리 주변
  if (Math.abs(x) <= 3 + margin && Math.abs(z) >= 12) return false
  if (Math.abs(z) <= 3 + margin && Math.abs(x) >= 12) return false
  if (x >= 14 - margin && x <= 18 + margin && z >= -17 - margin && z <= -1) return false
  // 캠프
  if (x >= -18 - margin && x <= -4 + margin && z >= -18 - margin && z <= -4 + margin) return false
  // 연못
  for (var i = 0; i < RRPG_PONDS.length; i++) {
    var p = RRPG_PONDS[i]
    var ex = (x - p.cx) / (p.rx + 1.5 + margin)
    var ez = (z - p.cz) / (p.rz + 1.5 + margin)
    if (ex * ex + ez * ez < 1) return false
  }
  for (var j = 0; j < RRPG_RESERVED.length; j++) {
    var q = RRPG_RESERVED[j]
    var dx = x - q.x, dz = z - q.z
    var rr = q.r + margin
    if (dx * dx + dz * dz < rr * rr) return false
  }
  return true
}

// 길 가장자리(±2칸)에 놓는 랜턴 기둥 — 길 통행로 자체를 막지 않도록 별도 판정
function rrpgEdgeFree(x, z) {
  var r = Math.sqrt(x * x + z * z)
  if (r < 15 || r > 92) return false
  var h = rrpgHeightAt(x, z)
  if (h < 64) return false
  if (rrpgInCampCell(x, z)) return false
  for (var j = 0; j < RRPG_RESERVED.length; j++) {
    var q = RRPG_RESERVED[j]
    var dx = x - q.x, dz = z - q.z
    if (dx * dx + dz * dz < q.r * q.r) return false
  }
  return true
}

function rrpgRnd() {
  RRPG_RNG_STATE = (RRPG_RNG_STATE + 0x6D2B79F5) | 0
  var n = RRPG_RNG_STATE
  n = Math.imul(n ^ (n >>> 15), n | 1)
  n ^= n + Math.imul(n ^ (n >>> 7), n | 61)
  return ((n ^ (n >>> 14)) >>> 0) / 4294967296
}

function rrpgScatterSpots(count, rMin, rMax, spacing, margin) {
  var out = []
  var attempts = count * 60
  // 좌표는 항상 정수 블록 — 경계값(rMax)이 소수여도 정수 범위로 뽑는다
  var hi = Math.floor(rMax)
  var span = hi * 2 + 1
  for (var a = 0; a < attempts && out.length < count; a++) {
    var x = Math.floor(rrpgRnd() * span) - hi
    var z = Math.floor(rrpgRnd() * span) - hi
    var r = Math.sqrt(x * x + z * z)
    if (r < rMin || r > rMax) continue
    if (!rrpgSpotFree(x, z, margin)) continue
    var ok = true
    for (var k = 0; k < out.length; k++) {
      var dx = x - out[k][0], dz = z - out[k][1]
      if (dx * dx + dz * dz < spacing * spacing) { ok = false; break }
    }
    if (!ok) continue
    out.push([x, z])
  }
  return out
}

function rrpgPlantableCell(x, z) {
  if (!rrpgSpotFree(x, z, 0)) return false
  var h = rrpgHeightAt(x, z)
  if (h < 64) return false
  var s = rrpgSurfaceId(x, z, h)
  return s === 'minecraft:grass_block' || s === 'minecraft:podzol' || s === 'minecraft:moss_block'
}

function rrpgScatterPlants(level, rMin, rMax, count, idList) {
  var placed = 0
  var hi = Math.floor(rMax)
  var span = hi * 2 + 1
  for (var a = 0; a < count * 10 && placed < count; a++) {
    var x = Math.floor(rrpgRnd() * span) - hi
    var z = Math.floor(rrpgRnd() * span) - hi
    var r = Math.sqrt(x * x + z * z)
    if (r < rMin || r > rMax) continue
    if (!rrpgPlantableCell(x, z)) continue
    var h = rrpgHeightAt(x, z)
    rrpgPlaceId(level, x, h + 1, z, idList[Math.floor(rrpgRnd() * idList.length)])
    placed++
  }
  return placed
}

function rrpgPathLanterns(level, dMin, dMax, step, postId, bushId) {
  var arms = [[0, -1], [0, 1], [1, 0], [-1, 0]]
  for (var a = 0; a < arms.length; a++) {
    var dx = arms[a][0], dz = arms[a][1]
    var side = 1
    for (var d = dMin; d <= dMax; d += step) {
      if (Math.abs(d - 32) < 4 || Math.abs(d - 64) < 4) continue
      var px, pz
      if (dz !== 0) { px = 2 * side; pz = dz * d } else { px = dx * d; pz = 2 * side }
      side = -side
      if (!rrpgEdgeFree(px, pz)) continue
      var h = rrpgHeightAt(px, pz)
      rrpgPlaceId(level, px, h + 1, pz, postId)
      rrpgPlaceId(level, px, h + 2, pz, 'minecraft:lantern')
      if (bushId && (d % (step * 2)) === 0) {
        var bx = px + (dz !== 0 ? 2 * side : 0)
        var bz = pz + (dx !== 0 ? 2 * side : 0)
        if (rrpgEdgeFree(bx, bz)) {
          var bh = rrpgHeightAt(bx, bz)
          if (bh >= 64 && rrpgSurfaceId(bx, bz, bh) === 'minecraft:grass_block') {
            rrpgPlaceId(level, bx, bh + 1, bz, bushId)
            rrpgPlaceId(level, bx, bh + 2, bz, bushId)
            rrpgPlaceId(level, bx + 1, bh + 1, bz, bushId)
          }
        }
      }
    }
  }
}

// ── 나무 ──────────────────────────────────────────────────────
function rrpgTrunkColumn(level, x, z, h, topY, id) {
  for (var y = h + 1; y <= topY; y++) rrpgPlaceId(level, x, y, z, id)
}

function rrpgLeafLayer(level, cx, cz, y, radius, leafId, mode, holeRate) {
  for (var dx = -radius; dx <= radius; dx++) {
    for (var dz = -radius; dz <= radius; dz++) {
      if (dx === 0 && dz === 0) continue // 원목 기둥을 잎으로 덮지 않는다 (잎 소멸 거리 유지)
      var ax = Math.abs(dx), az = Math.abs(dz)
      if (mode === 'cross' && ax > 0 && az > 0) continue
      if (mode === 'round' && dx * dx + dz * dz > radius * radius + 1) continue
      if (mode === 'sum' && ax + az > radius) continue
      if (holeRate > 0 && rrpgHash3(cx + dx, y, cz + dz) < holeRate) continue
      rrpgPlaceId(level, cx + dx, y, cz + dz, leafId)
    }
  }
}

function rrpgTreeSmallOak(level, x, z, h, trunkH) {
  var topY = h + trunkH
  rrpgTrunkColumn(level, x, z, h, topY, 'minecraft:oak_log')
  rrpgLeafLayer(level, x, z, topY - 1, 2, 'minecraft:oak_leaves', 'round', 0.12)
  rrpgLeafLayer(level, x, z, topY, 2, 'minecraft:oak_leaves', 'round', 0.10)
  rrpgLeafLayer(level, x, z, topY + 1, 1, 'minecraft:oak_leaves', 'cross', 0)
  rrpgPlaceId(level, x, topY + 2, z, 'minecraft:oak_leaves')
}

function rrpgTreeBirch(level, x, z, h, trunkH) {
  var topY = h + trunkH
  rrpgTrunkColumn(level, x, z, h, topY, 'minecraft:birch_log')
  rrpgLeafLayer(level, x, z, topY - 1, 2, 'minecraft:birch_leaves', 'round', 0.15)
  rrpgLeafLayer(level, x, z, topY, 2, 'minecraft:birch_leaves', 'round', 0.12)
  rrpgLeafLayer(level, x, z, topY + 1, 1, 'minecraft:birch_leaves', 'cross', 0)
  rrpgPlaceId(level, x, topY + 2, z, 'minecraft:birch_leaves')
}

// 굵은 참나무(2x2 원목) 전용 잎 층 — 원목 기둥 4칸까지 맨해튼 거리 6 이내만 둔다
// (LeavesBlock 이 원목과 7칸 이상 멀어지면 스스로 사라지기 때문)
function rrpgBigOakLayer(level, x, z, y, topY, radius, leafId, holeRate) {
  var dy = Math.abs(y - topY)
  for (var dx = -radius; dx <= radius; dx++) {
    for (var dz = -radius; dz <= radius; dz++) {
      if (dx >= 0 && dx <= 1 && dz >= 0 && dz <= 1) continue // 2x2 원목 기둥 보존
      if (dx * dx + dz * dz > radius * radius + 1) continue
      var adx = dx < 0 ? -dx : (dx > 1 ? dx - 1 : 0)
      var adz = dz < 0 ? -dz : (dz > 1 ? dz - 1 : 0)
      if (adx + adz + dy > 6) continue
      if (holeRate > 0 && rrpgHash3(x + dx, y, z + dz) < holeRate) continue
      rrpgPlaceId(level, x + dx, y, z + dz, leafId)
    }
  }
}

function rrpgTreeBigOak(level, x, z, h, trunkH) {
  var h1 = rrpgHeightAt(x, z)
  var h2 = rrpgHeightAt(x + 1, z)
  var h3 = rrpgHeightAt(x, z + 1)
  var h4 = rrpgHeightAt(x + 1, z + 1)
  var baseY = Math.max(Math.max(h1, h2), Math.max(h3, h4))
  var topY = baseY + trunkH
  rrpgTrunkColumn(level, x, z, h1, topY, 'minecraft:oak_log')
  rrpgTrunkColumn(level, x + 1, z, h2, topY, 'minecraft:oak_log')
  rrpgTrunkColumn(level, x, z + 1, h3, topY, 'minecraft:oak_log')
  rrpgTrunkColumn(level, x + 1, z + 1, h4, topY, 'minecraft:oak_log')
  // 굵은 뿌리 느낌
  if (rrpgHeightAt(x - 1, z) >= 64) rrpgPlaceId(level, x - 1, rrpgHeightAt(x - 1, z) + 1, z, 'minecraft:oak_log')
  if (rrpgHeightAt(x + 1, z + 2) >= 64) rrpgPlaceId(level, x + 1, rrpgHeightAt(x + 1, z + 2) + 1, z + 2, 'minecraft:oak_log')
  // 큰 잎 왕관
  rrpgBigOakLayer(level, x, z, topY - 2, topY, 4, 'minecraft:oak_leaves', 0.15)
  rrpgBigOakLayer(level, x, z, topY - 1, topY, 4, 'minecraft:oak_leaves', 0.12)
  rrpgBigOakLayer(level, x, z, topY, topY, 4, 'minecraft:oak_leaves', 0.10)
  rrpgBigOakLayer(level, x, z, topY + 1, topY, 3, 'minecraft:oak_leaves', 0.12)
  rrpgBigOakLayer(level, x, z, topY + 2, topY, 2, 'minecraft:oak_leaves', 0.10)
  rrpgBigOakLayer(level, x, z, topY + 3, topY, 1, 'minecraft:oak_leaves', 0)
  rrpgPlaceId(level, x, topY + 4, z, 'minecraft:oak_leaves')
}

function rrpgTreeSpruce(level, x, z, h, trunkH) {
  var topY = h + trunkH
  rrpgTrunkColumn(level, x, z, h, topY, 'minecraft:spruce_log')
  rrpgPlaceId(level, x, topY + 1, z, 'minecraft:spruce_leaves')
  rrpgLeafLayer(level, x, z, topY, 1, 'minecraft:spruce_leaves', 'cross', 0)
  rrpgLeafLayer(level, x, z, topY - 1, 1, 'minecraft:spruce_leaves', 'cross', 0)
  rrpgLeafLayer(level, x, z, topY - 2, 2, 'minecraft:spruce_leaves', 'sum', 0.08)
  // 'sum' 모드 반경 2 는 |dx|+|dz|<=2 — dy 2 와 합쳐도 원목까지 4 이하
  rrpgLeafLayer(level, x, z, topY - 3, 1, 'minecraft:spruce_leaves', 'cross', 0)
  rrpgLeafLayer(level, x, z, topY - 4, 2, 'minecraft:spruce_leaves', 'sum', 0.05)
  rrpgLeafLayer(level, x, z, topY - 5, 1, 'minecraft:spruce_leaves', 'sum', 0)
}

function rrpgTreeDead(level, x, z, h, trunkH) {
  var topY = h + trunkH
  rrpgTrunkColumn(level, x, z, h, topY, 'minecraft:spruce_log')
  // 마른 가지
  rrpgPlace(level, x + 1, topY - 1, z, 'minecraft:spruce_log[axis=x]')
  if (rrpgHash2(x + 5, z + 3) < 0.7) rrpgPlace(level, x + 2, topY - 1, z, 'minecraft:spruce_log[axis=x]')
  rrpgPlace(level, x, topY - 2, z - 1, 'minecraft:spruce_log[axis=z]')
  if (rrpgHash2(x - 7, z + 1) < 0.6) rrpgPlace(level, x, topY - 2, z - 2, 'minecraft:spruce_log[axis=z]')
  rrpgPlace(level, x - 1, topY, z, 'minecraft:spruce_leaves')
  if (rrpgHash2(x + 2, z + 9) < 0.6) rrpgPlace(level, x, topY, z + 1, 'minecraft:spruce_leaves')
}

// ── 바위 · 잔해 ───────────────────────────────────────────────
function rrpgBoulder(level, x, z, matA, matB, matC) {
  var pattern = [[0, 0, 2], [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 2], [1, 1, 1], [-1, -1, 1]]
  for (var i = 0; i < pattern.length; i++) {
    var bx = x + pattern[i][0], bz = z + pattern[i][1]
    var gh = rrpgHeightAt(bx, bz)
    if (gh < 64) continue
    if (rrpgIsPathPoint(bx, bz) || rrpgIsTrailPoint(bx, bz) || rrpgInCampCell(bx, bz)) continue
    var mat = i === 0 ? matA : (rrpgHash2(bx, bz) < 0.5 ? matB : matC)
    for (var dy = 1; dy <= pattern[i][2]; dy++) rrpgPlaceId(level, bx, gh + dy, bz, mat)
  }
}

function rrpgFallenLog(level, x, z, axis, len) {
  for (var i = 0; i < len; i++) {
    var lx = axis === 'x' ? x + i : x
    var lz = axis === 'z' ? z + i : z
    var gh = rrpgHeightAt(lx, lz)
    if (gh < 64) continue
    if (rrpgIsPathPoint(lx, lz) || rrpgIsTrailPoint(lx, lz) || rrpgInCampCell(lx, lz)) continue
    rrpgPlace(level, lx, gh + 1, lz, 'minecraft:oak_log[axis=' + axis + ']')
    if (i === 1 && rrpgHash2(lx + 9, lz) < 0.5) rrpgPlaceId(level, lx, gh + 2, lz, 'minecraft:moss_block')
  }
}

function rrpgBrokenPillar(level, x, z, h, height) {
  var mats = ['minecraft:deepslate_bricks', 'minecraft:cracked_deepslate_bricks', 'minecraft:deepslate_tiles', 'minecraft:deepslate_bricks', 'minecraft:chiseled_deepslate']
  rrpgPlaceId(level, x, h + 1, z, 'minecraft:mossy_cobblestone')
  for (var i = 1; i < height; i++) rrpgPlaceId(level, x, h + 1 + i, z, mats[Math.min(i, mats.length - 1)])
}

function rrpgRubble(level, x, z, h) {
  var mats = ['minecraft:cobbled_deepslate', 'minecraft:mossy_cobblestone', 'minecraft:tuff', 'minecraft:cracked_deepslate_bricks', 'minecraft:deepslate']
  rrpgPlaceId(level, x, h + 1, z, mats[Math.floor(rrpgHash2(x, z) * mats.length)])
  var offs = [[1, 0], [0, 1], [-1, 0], [0, -1]]
  for (var i = 0; i < offs.length; i++) {
    if (rrpgHash2(x + offs[i][0] * 7, z + offs[i][1] * 13) > 0.45) continue
    var bx = x + offs[i][0], bz = z + offs[i][1]
    var gh = rrpgHeightAt(bx, bz)
    if (gh < 64) continue
    if (rrpgIsPathPoint(bx, bz) || rrpgIsTrailPoint(bx, bz) || rrpgInCampCell(bx, bz)) continue
    rrpgPlaceId(level, bx, gh + 1, bz, mats[Math.floor(rrpgHash2(bx, bz) * mats.length)])
  }
}

function rrpgBuildZone2Ruin(level, x, z, variant) {
  if (variant === 0) {
    // 부러진 석조 기둥
    var h = rrpgHeightAt(x, z)
    rrpgPlaceId(level, x, h + 1, z, 'minecraft:stone_bricks')
    rrpgPlaceId(level, x, h + 2, z, 'minecraft:mossy_stone_bricks')
    rrpgPlaceId(level, x, h + 3, z, 'minecraft:chiseled_stone_bricks')
    if (rrpgHeightAt(x + 1, z) >= 64) rrpgPlaceId(level, x + 1, rrpgHeightAt(x + 1, z) + 1, z, 'minecraft:mossy_cobblestone')
    return
  }
  if (variant === 1) {
    // 무너진 아치 — 한쪽 들보가 떨어져 나간 모양
    var ax = x - 2, bx = x + 2
    var ha = rrpgHeightAt(ax, z), hb = rrpgHeightAt(bx, z)
    var baseY = Math.max(ha, hb)
    rrpgPlaceFoundation(level, ax, z, ha, baseY, 'minecraft:stone_bricks')
    rrpgPlaceFoundation(level, bx, z, hb, baseY, 'minecraft:stone_bricks')
    var mats = ['minecraft:stone_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:cracked_stone_bricks', 'minecraft:mossy_stone_bricks']
    for (var k = 0; k < 4; k++) {
      rrpgPlaceId(level, ax, baseY + 1 + k, z, mats[k])
      rrpgPlaceId(level, bx, baseY + 1 + k, z, mats[(k + 1) % 4])
    }
    for (var xx = ax; xx <= x + 1; xx++) rrpgPlaceId(level, xx, baseY + 5, z, xx % 2 === 0 ? 'minecraft:mossy_stone_bricks' : 'minecraft:stone_bricks')
    return
  }
  // 무너진 석조 담장 (5칸)
  var baseY2 = rrpgHeightAt(x - 2, z)
  var i
  for (i = -2; i <= 2; i++) {
    if (rrpgHeightAt(x + i, z) > baseY2) baseY2 = rrpgHeightAt(x + i, z)
  }
  for (i = -2; i <= 2; i++) {
    var wx = x + i
    var wh = rrpgHeightAt(wx, z)
    rrpgPlaceFoundation(level, wx, z, wh, baseY2, 'minecraft:cobblestone')
    var hs = rrpgHash2(wx, z)
    rrpgPlaceId(level, wx, baseY2 + 1, z, hs < 0.4 ? 'minecraft:stone_bricks' : (hs < 0.7 ? 'minecraft:mossy_stone_bricks' : 'minecraft:cracked_stone_bricks'))
    if (hs > 0.25) rrpgPlaceId(level, wx, baseY2 + 2, z, hs < 0.55 ? 'minecraft:stone_bricks' : 'minecraft:mossy_stone_bricks')
    if (hs > 0.68 && Math.abs(i) <= 1) rrpgPlaceId(level, wx, baseY2 + 3, z, 'minecraft:stone_bricks')
  }
}

function rrpgFootprintBaseY(cx, cz, half) {
  var baseY = 0
  for (var dx = -half; dx <= half; dx++) {
    for (var dz = -half; dz <= half; dz++) {
      var h = rrpgHeightAt(cx + dx, cz + dz)
      if (h > baseY) baseY = h
    }
  }
  return baseY
}

function rrpgRuinPlatformId(cx, cz, dx, dz) {
  if (Math.abs(dx) === 2 && Math.abs(dz) === 2) return 'minecraft:cobbled_deepslate'
  if (Math.abs(dx) === 2 || Math.abs(dz) === 2) {
    var h = rrpgHash2(cx + dx, cz + dz)
    if (h < 0.4) return 'minecraft:deepslate_tiles'
    if (h < 0.75) return 'minecraft:cracked_deepslate_tiles'
    return 'minecraft:mossy_cobblestone'
  }
  if (dx === 0 && dz === 0) return 'minecraft:deepslate_tiles'
  var h2 = rrpgHash2(cx + dx + 3, cz + dz - 2)
  return h2 < 0.6 ? 'minecraft:polished_deepslate' : 'minecraft:deepslate_bricks'
}

function rrpgBuildZone3Ruin(level, cx, cz) {
  var baseY = rrpgFootprintBaseY(cx, cz, 2)
  var dx, dz
  for (dx = -2; dx <= 2; dx++) {
    for (dz = -2; dz <= 2; dz++) {
      var x = cx + dx, z = cz + dz
      var gh = rrpgHeightAt(x, z)
      rrpgPlaceFoundation(level, x, z, gh, baseY, 'minecraft:cobbled_deepslate')
      rrpgPlaceId(level, x, baseY + 1, z, rrpgRuinPlatformId(cx, cz, dx, dz))
    }
  }
  // 중앙 제단 — 심층암 받침 + 흑요석
  rrpgPlaceId(level, cx, baseY + 2, cz, 'minecraft:chiseled_deepslate')
  rrpgPlaceId(level, cx, baseY + 3, cz, 'minecraft:obsidian')
  rrpgPlaceId(level, cx + 1, baseY + 2, cz + 1, 'minecraft:obsidian')
  rrpgPlaceId(level, cx - 1, baseY + 2, cz - 1, 'minecraft:obsidian')
  // 네 모서리 기둥 + 소울 랜턴
  var corners = [[-2, -2], [2, -2], [-2, 2], [2, 2]]
  for (var i = 0; i < corners.length; i++) {
    var px = cx + corners[i][0], pz = cz + corners[i][1]
    rrpgPlaceId(level, px, baseY + 2, pz, 'minecraft:deepslate_bricks')
    rrpgPlaceId(level, px, baseY + 3, pz, 'minecraft:cracked_deepslate_bricks')
    rrpgPlaceId(level, px, baseY + 4, pz, 'minecraft:chiseled_deepslate')
    rrpgPlaceId(level, px, baseY + 5, pz, 'minecraft:soul_lantern')
  }
  // 부서진 가장자리 잔해
  rrpgPlaceId(level, cx + 2, baseY + 2, cz, 'minecraft:deepslate_tiles')
  rrpgPlaceId(level, cx - 2, baseY + 2, cz, 'minecraft:mossy_cobblestone')
  rrpgPlaceId(level, cx, baseY + 2, cz - 2, 'minecraft:cracked_deepslate_bricks')
  rrpgPlaceId(level, cx, baseY + 3, cz - 2, 'minecraft:deepslate_bricks')
}

function rrpgBuildWatchtower(level, cx, cz) {
  var baseY = rrpgFootprintBaseY(cx, cz, 2)
  var dx, dz
  for (dx = -2; dx <= 2; dx++) {
    for (dz = -2; dz <= 2; dz++) {
      var x = cx + dx, z = cz + dz
      var gh = rrpgHeightAt(x, z)
      rrpgPlaceFoundation(level, x, z, gh, baseY, 'minecraft:cobbled_deepslate')
      var edge = Math.abs(dx) === 2 || Math.abs(dz) === 2
      rrpgPlaceId(level, x, baseY + 1, z, edge ? 'minecraft:polished_deepslate' : 'minecraft:deepslate_tiles')
    }
  }
  // 4 모서리 기둥
  var corners = [[-2, -2], [2, -2], [-2, 2], [2, 2]]
  for (var i = 0; i < corners.length; i++) {
    var px = cx + corners[i][0], pz = cz + corners[i][1]
    rrpgPlaceId(level, px, baseY + 2, pz, 'minecraft:deepslate_bricks')
    rrpgPlaceId(level, px, baseY + 3, pz, 'minecraft:cracked_deepslate_bricks')
    rrpgPlaceId(level, px, baseY + 4, pz, 'minecraft:deepslate_bricks')
    rrpgPlaceId(level, px, baseY + 5, pz, 'minecraft:chiseled_deepslate')
  }
  // 가장자리 낮은 담 (남쪽 z+2 가운데는 입구로 비움)
  for (dx = -1; dx <= 1; dx++) {
    for (dz = -1; dz <= 1; dz++) {
      if (Math.abs(dx) + Math.abs(dz) !== 1) continue
      if (dx === 0 && dz === 1) continue
      var ex = cx + dx * 2, ez = cz + dz * 2
      rrpgPlaceId(level, ex, baseY + 2, ez, 'minecraft:deepslate_bricks')
      rrpgPlaceId(level, ex, baseY + 3, ez, 'minecraft:cracked_deepslate_tiles')
      if (rrpgHash2(ex, ez) < 0.5) rrpgPlaceId(level, ex, baseY + 4, ez, 'minecraft:deepslate_tiles')
    }
  }
  // 중앙 등대
  rrpgPlaceId(level, cx, baseY + 2, cz, 'minecraft:polished_deepslate')
  rrpgPlaceId(level, cx, baseY + 3, cz, 'minecraft:soul_lantern')
}

function rrpgBuildTargets(level) {
  var spots = [[61, 30], [62, 34]]
  for (var i = 0; i < spots.length; i++) {
    var tx = spots[i][0], tz = spots[i][1]
    var h = rrpgHeightAt(tx, tz)
    rrpgPlaceId(level, tx, h + 1, tz, 'minecraft:oak_log')
    rrpgPlaceId(level, tx, h + 2, tz, 'minecraft:target')
  }
}

function rrpgBuildOuterWall(level) {
  var R = RRPG_RADIUS
  var pillarStep = Math.PI * 2 / 12
  for (var x = -R; x <= R; x++) {
    for (var z = -R; z <= R; z++) {
      var r2 = x * x + z * z
      if (r2 < RRPG_WALL_MIN_R2 || r2 > RRPG_WALL_MAX_R2) continue
      var h = rrpgHeightAt(x, z)
      var ang = Math.atan2(z, x)
      if (ang < 0) ang += Math.PI * 2
      var seg = Math.round(ang / pillarStep)
      var ca = seg * pillarStep
      var perp = Math.abs(x * Math.sin(ca) - z * Math.cos(ca))
      if (perp < 0.55) {
        // 30도마다 랜턴 기둥 (정동·정서·정남·정북 포함)
        rrpgPlaceId(level, x, h + 1, z, 'minecraft:deepslate_tiles')
        rrpgPlaceId(level, x, h + 2, z, 'minecraft:deepslate_bricks')
        rrpgPlaceId(level, x, h + 3, z, 'minecraft:chiseled_deepslate')
        rrpgPlaceId(level, x, h + 4, z, 'minecraft:lantern')
      } else {
        rrpgPlaceId(level, x, h + 1, z, 'minecraft:deepslate_brick_wall')
        rrpgPlaceId(level, x, h + 2, z, 'minecraft:deepslate_brick_wall')
      }
    }
  }
}

function rrpgBuildZone1(level) {
  var i
  // 작은 참나무·자작나무 12그루
  var trees = rrpgScatterSpots(12, 16, 31, 5.5, 0.5)
  for (i = 0; i < trees.length; i++) {
    var tx = trees[i][0], tz = trees[i][1]
    var th = rrpgHeightAt(tx, tz)
    if ((i % 3) === 1) rrpgTreeBirch(level, tx, tz, th, 4 + (i % 2))
    else rrpgTreeSmallOak(level, tx, tz, th, 3 + (i % 3))
    rrpgReserve(tx, tz, 3)
  }
  // 길가 랜턴 기둥(원목 받침 — 랜턴이 확실히 설 수 있는 온전한 블록) + 덤불
  rrpgPathLanterns(level, 17, 31, 6, 'minecraft:oak_log', 'minecraft:oak_leaves')
  // 꽃밭 클러스터
  var clusters = rrpgScatterSpots(10, 16, 30.5, 5, 0.5)
  var flowers = ['minecraft:poppy', 'minecraft:dandelion', 'minecraft:azure_bluet', 'minecraft:oxeye_daisy', 'minecraft:cornflower', 'minecraft:allium', 'minecraft:lily_of_the_valley']
  for (i = 0; i < clusters.length; i++) {
    var cx = clusters[i][0], cz = clusters[i][1]
    var n = 4 + Math.floor(rrpgRnd() * 6)
    for (var t = 0; t < n; t++) {
      var fx = cx + Math.floor(rrpgRnd() * 5) - 2
      var fz = cz + Math.floor(rrpgRnd() * 5) - 2
      if (!rrpgPlantableCell(fx, fz)) continue
      rrpgPlaceId(level, fx, rrpgHeightAt(fx, fz) + 1, fz, flowers[Math.floor(rrpgRnd() * flowers.length)])
    }
    rrpgReserve(cx, cz, 2)
  }
  // 풀·들꽃 흩뿌리기
  rrpgScatterPlants(level, 15.5, 31.5, 300, ['minecraft:short_grass', 'minecraft:short_grass', 'minecraft:short_grass', 'minecraft:fern', 'minecraft:poppy', 'minecraft:dandelion', 'minecraft:azure_bluet', 'minecraft:oxeye_daisy', 'minecraft:cornflower'])
}

function rrpgBuildZone2(level) {
  var i
  // 굵은 참나무 7그루
  var bigs = rrpgScatterSpots(7, 34, 62, 9, 2.5)
  for (i = 0; i < bigs.length; i++) {
    rrpgTreeBigOak(level, bigs[i][0], bigs[i][1], rrpgHeightAt(bigs[i][0], bigs[i][1]), 6 + (i % 2))
    rrpgReserve(bigs[i][0], bigs[i][1], 4.5)
  }
  // 자작나무·작은 참나무 12그루
  var mids = rrpgScatterSpots(12, 34, 62, 5.5, 2)
  for (i = 0; i < mids.length; i++) {
    var mx = mids[i][0], mz = mids[i][1]
    var mh = rrpgHeightAt(mx, mz)
    if (i % 2 === 0) rrpgTreeBirch(level, mx, mz, mh, 5 + (i % 2))
    else rrpgTreeSmallOak(level, mx, mz, mh, 4 + (i % 2))
    rrpgReserve(mx, mz, 3)
  }
  // 쓰러진 통나무 7개
  var logs = rrpgScatterSpots(7, 36, 62, 7, 3)
  for (i = 0; i < logs.length; i++) {
    rrpgFallenLog(level, logs[i][0], logs[i][1], (i % 2) === 0 ? 'x' : 'z', 3 + (i % 3))
    rrpgReserve(logs[i][0], logs[i][1], 3)
  }
  // 이끼 낀 큰 바위 군락 14곳
  var rocks = rrpgScatterSpots(14, 34, 62, 5, 1.5)
  for (i = 0; i < rocks.length; i++) {
    rrpgBoulder(level, rocks[i][0], rocks[i][1], 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:stone')
    rrpgReserve(rocks[i][0], rocks[i][1], 2.5)
  }
  // 무너진 고대 석조 유적 5곳
  var ruins = rrpgScatterSpots(5, 36, 61, 11, 2.5)
  for (i = 0; i < ruins.length; i++) {
    rrpgBuildZone2Ruin(level, ruins[i][0], ruins[i][1], i % 3)
    rrpgReserve(ruins[i][0], ruins[i][1], 4)
  }
  // 길가 돌기둥 랜턴 (드물게 — 돌벽돌 받침 위 랜턴)
  rrpgPathLanterns(level, 37, 60, 12, 'minecraft:stone_bricks', '')
  // 풀·들꽃
  rrpgScatterPlants(level, 33, 62, 160, ['minecraft:short_grass', 'minecraft:short_grass', 'minecraft:fern', 'minecraft:fern', 'minecraft:poppy', 'minecraft:dandelion', 'minecraft:oxeye_daisy', 'minecraft:lily_of_the_valley'])
}

function rrpgBuildZone3(level) {
  var i
  for (i = 0; i < RRPG_RUIN_SITES.length; i++) rrpgBuildZone3Ruin(level, RRPG_RUIN_SITES[i][0], RRPG_RUIN_SITES[i][1])
  rrpgBuildWatchtower(level, 66, 34)
  rrpgBuildTargets(level)
  // 가문비나무 8그루
  var spruces = rrpgScatterSpots(8, 66, 90, 5, 1.5)
  for (i = 0; i < spruces.length; i++) {
    rrpgTreeSpruce(level, spruces[i][0], spruces[i][1], rrpgHeightAt(spruces[i][0], spruces[i][1]), 6 + (i % 3))
    rrpgReserve(spruces[i][0], spruces[i][1], 3)
  }
  // 고목 6그루
  var deads = rrpgScatterSpots(6, 66, 90, 5, 1.5)
  for (i = 0; i < deads.length; i++) {
    rrpgTreeDead(level, deads[i][0], deads[i][1], rrpgHeightAt(deads[i][0], deads[i][1]), 3 + (i % 3))
    rrpgReserve(deads[i][0], deads[i][1], 2.5)
  }
  // 무너진 기둥 8개
  var pillars = rrpgScatterSpots(8, 66, 90, 4, 1)
  for (i = 0; i < pillars.length; i++) {
    rrpgBrokenPillar(level, pillars[i][0], pillars[i][1], rrpgHeightAt(pillars[i][0], pillars[i][1]), 2 + (i % 3))
    rrpgReserve(pillars[i][0], pillars[i][1], 2)
  }
  // 잔해·바위 무더기 18곳
  var rubble = rrpgScatterSpots(18, 66, 90, 2.5, 0.5)
  for (i = 0; i < rubble.length; i++) {
    rrpgRubble(level, rubble[i][0], rubble[i][1], rrpgHeightAt(rubble[i][0], rubble[i][1]))
    rrpgReserve(rubble[i][0], rubble[i][1], 1.5)
  }
  rrpgScatterPlants(level, 65, 91, 90, ['minecraft:short_grass', 'minecraft:fern', 'minecraft:fern'])
}

// 생성 확인 — 지형 함수/구조 좌표와 실제 블록을 대조 (테스트에서도 같은 목록을 쓴다)
function rrpgBuildChecks() {
  var checks = []
  function add(x, y, z, id) { checks.push({ x: x, y: y, z: z, id: id }) }
  // 광장 바닥 · 분수
  add(0, 64, 0, 'minecraft:polished_andesite')
  add(1, 65, 0, 'minecraft:water')
  add(2, 65, 0, 'minecraft:stone_bricks')
  add(0, 68, 0, 'minecraft:sea_lantern')
  add(8, 68, 8, 'minecraft:lantern')
  // 출구 아치 (북)
  add(2, 65, -14, 'minecraft:chiseled_stone_bricks')
  add(0, 69, -14, 'minecraft:stone_bricks')
  add(0, 68, -14, 'minecraft:lantern')
  // 표지판 (북) — 명령어 setblock 으로 배치
  add(-3, rrpgHeightAt(-3, -16) + 1, -16, 'minecraft:oak_sign')
  // 캠프
  add(-12, 65, -11, 'minecraft:campfire')
  add(-8, 65, -12, 'minecraft:crafting_table')
  add(-8, 65, -13, 'minecraft:anvil')
  add(-12, 67, -11, 'minecraft:white_wool')
  add(-14, 67, -13, 'minecraft:orange_wool')
  // 연못 물
  add(42, 63, 36, 'minecraft:water')
  // 길 · 초원
  add(0, rrpgHeightAt(0, 20), 20, 'minecraft:dirt_path')
  add(18, rrpgHeightAt(18, 6), 6, 'minecraft:grass_block')
  // 나무 다리
  add(22, 64, -15, 'minecraft:spruce_planks')
  add(21, 63, -16, 'minecraft:oak_log')
  add(17, 65, -16, 'minecraft:oak_fence')
  // 경계 관문 r=32 · r=64 (북쪽)
  var base32 = rrpgGateBaseY(0, -32, true)
  add(2, base32 + 1, -32, 'minecraft:stone_bricks')
  add(0, base32 + 4, -32, 'minecraft:lantern')
  var base64 = rrpgGateBaseY(0, -64, true)
  add(2, base64 + 1, -64, 'minecraft:mossy_stone_bricks')
  add(0, base64 + 6, -64, 'minecraft:mossy_stone_bricks')
  // 외곽 돌담 (정동 기둥 + 일반 담)
  var hWallPillar = rrpgHeightAt(95, 0)
  add(95, hWallPillar + 1, 0, 'minecraft:deepslate_tiles')
  add(95, hWallPillar + 4, 0, 'minecraft:lantern')
  add(91, rrpgHeightAt(91, 27) + 2, 27, 'minecraft:deepslate_brick_wall')
  // 3구간 유적 제단 (-70, 20) · 보초탑 · 과녁
  var baseRuin = rrpgFootprintBaseY(-70, 20, 2)
  add(-70, baseRuin + 3, 20, 'minecraft:obsidian')
  add(-72, baseRuin + 5, 18, 'minecraft:soul_lantern')
  var baseTower = rrpgFootprintBaseY(66, 34, 2)
  add(66, baseTower + 1, 34, 'minecraft:deepslate_tiles')
  add(68, baseTower + 5, 36, 'minecraft:chiseled_deepslate')
  add(66, baseTower + 3, 34, 'minecraft:soul_lantern')
  add(61, rrpgHeightAt(61, 30) + 2, 30, 'minecraft:target')
  // 심층 표식
  add(0, 53, 0, 'minecraft:bedrock')
  return checks
}

function rrpgVerifyBuild(level) {
  var checks = rrpgBuildChecks()
  for (var i = 0; i < checks.length; i++) {
    var c = checks[i]
    var id = rrpgBlockIdAt(level, c.x, c.y, c.z)
    if (id !== c.id) {
      console.error('[RRPG] 생성 확인 실패: (' + c.x + ',' + c.y + ',' + c.z + ') 기대=' + c.id + ' 실제=' + id)
      return false
    }
  }
  return true
}

function rrpgBuild(server) {
  var t0 = Date.now()
  RRPG_BUILD_ERRORS = 0
  RRPG_PLACED_COUNT = 0
  RRPG_CMD_COUNT = 0
  RRPG_STATES = {}
  RRPG_RNG_STATE = 20261220
  var level = null
  try { level = server.getLevel(RRPG_DIM) } catch (eL) { level = null }
  if (!level) {
    console.error('[RRPG] 차원 레벨을 찾지 못했습니다: ' + RRPG_DIM)
    return false
  }
  rrpgCmd(server, 'forceload add -96 -96 96 96')
  // 청크를 먼저 만들어 둔다 (공허라 생성은 가볍다)
  try {
    for (var cx = -6; cx <= 6; cx++) {
      for (var cz = -6; cz <= 6; cz++) {
        try { level.getBlock(cx * 16 + 8, RRPG_TOP_Y, cz * 16 + 8) } catch (eChunk) {}
      }
    }
  } catch (eLevel) {}
  rrpgClearAll(server)
  rrpgBuildTerrain(level)
  rrpgFillPonds(level)
  rrpgBuildBridge(level)
  rrpgBuildPlaza(level)
  rrpgBuildExitArches(level, server)
  rrpgBuildCamp(level)
  rrpgBuildGates(level)
  rrpgResetReserved()
  rrpgBuildZone1(level)
  rrpgBuildZone2(level)
  rrpgBuildZone3(level)
  rrpgBuildOuterWall(level)
  rrpgCmd(server, 'forceload remove -96 -96 96 96')
  var ok = rrpgVerifyBuild(level)
  var ms = Date.now() - t0
  console.info('[RRPG] 사냥터 섬 생성 ' + (ok ? '완료' : '확인 실패') + ' — ' + ms + 'ms · 배치 ' + RRPG_PLACED_COUNT + ' · 명령 ' + RRPG_CMD_COUNT + ' · 배치 오류 ' + RRPG_BUILD_ERRORS)
  return ok
}

function rrpgEnsureBuilt(server, force) {
  try {
    if (!force && String(server.persistentData.getString(RRPG_BUILT_KEY) || '') === '1') {
      console.info('[RRPG] 사냥터 섬 이미 생성됨 (건너뜀)')
      return true
    }
  } catch (eFlag) {}
  console.info('[RRPG] 사냥터 섬 생성 시작 (반경 ' + RRPG_RADIUS + ')')
  if (!rrpgBuild(server)) {
    console.error('[RRPG] 섬 생성 실패 — 다음 서버 시작 때 다시 시도합니다')
    return false
  }
  try { server.persistentData.putString(RRPG_BUILT_KEY, '1') } catch (eSave) {}
  console.info('[RRPG] 사냥터 섬 생성 완료 (지름 ' + (RRPG_RADIUS * 2) + ', 지표면 y=' + RRPG_TOP_Y + ')')
  return true
}

// ══════════════════════════════════════════════════════════════
// 6) 플레이어 상태 · 시선각 · 복귀 좌표
// ══════════════════════════════════════════════════════════════
function rrpgPlayerKey(p) {
  if (!p) return 'player'
  try { if (p.uuid) return String(p.uuid) } catch (e0) {}
  try { if (typeof p.getStringUUID === 'function') return String(p.getStringUUID()) } catch (e1) {}
  try { if (p.username) return String(p.username) } catch (e2) {}
  return 'player'
}

function rrpgPlayerName(p) {
  try { var n = String(p.username); if (n && n !== 'undefined') return n } catch (e0) {}
  try { var n2 = String(p.getUsername()); if (n2 && n2 !== 'undefined') return n2 } catch (e1) {}
  try { var n3 = String(p.name); if (n3 && n3 !== 'undefined') return n3 } catch (e2) {}
  return '@p'
}

// 1.21.1 Entity: getYRot()/getXRot() 정식 · KubeJS 프로퍼티 yRot/xRot · 구코드 yaw/pitch
function rrpgYawOf(e) {
  try { if (typeof e.getYRot === 'function') { var v = Number(e.getYRot()); if (isFinite(v)) return v } } catch (e0) {}
  try { var v2 = Number(e.yRot); if (isFinite(v2)) return v2 } catch (e1) {}
  try { var v3 = Number(e.yaw); if (isFinite(v3)) return v3 } catch (e2) {}
  return 0
}

function rrpgPitchOf(e) {
  try { if (typeof e.getXRot === 'function') { var v = Number(e.getXRot()); if (isFinite(v)) return v } } catch (e0) {}
  try { var v2 = Number(e.xRot); if (isFinite(v2)) return v2 } catch (e1) {}
  try { var v3 = Number(e.pitch); if (isFinite(v3)) return v3 } catch (e2) {}
  return 0
}

function rrpgFormatCoord(v) {
  var n = Number(v)
  if (!isFinite(n)) return '0'
  var r = Math.round(n * 1000) / 1000
  if (r === 0) return '0'
  return String(r)
}

function rrpgReadReturn(p) {
  try {
    var raw = String(p.persistentData.getString(RRPG_RETURN_KEY) || '')
    if (!raw) return null
    var parts = raw.split('|')
    if (parts.length !== 6) return null
    if (!/^[a-z0-9_.-]+:[a-z0-9_.\/-]+$/.test(parts[0])) return null
    if (parts[0] === RRPG_DIM) return null
    var nums = []
    for (var i = 1; i < 6; i++) {
      var str = String(parts[i]).trim()
      if (!str || str === 'NaN' || str === 'undefined' || str === 'null') return null
      var n = Number(str)
      if (!isFinite(n)) return null
      nums.push(n)
    }
    if (nums[0] < -30000000 || nums[0] > 30000000) return null
    if (nums[1] < -64 || nums[1] > 320) return null
    if (nums[2] < -30000000 || nums[2] > 30000000) return null
    var yaw = nums[3] % 360
    if (yaw > 180) yaw -= 360
    if (yaw < -180) yaw += 360
    var pitch = rrpgClamp(nums[4], -90, 90)
    return { dim: parts[0], x: nums[0], y: nums[1], z: nums[2], yaw: yaw, pitch: pitch }
  } catch (e) {
    return null
  }
}

function rrpgGoRrpg(ctx) {
  var p = null
  try { p = ctx.source.player } catch (e) { p = null }
  if (!p) return 0
  if (!rrpgEnsureBuilt(p.server, false)) {
    p.tell('§cRRPG 사냥터가 아직 준비되지 않았어요. 잠시 뒤 다시 시도해주세요.')
    return 0
  }
  var inRrpg = isRrpgDimension(p)
  if (!inRrpg) {
    // 떠나기 전 위치 기억 — 시선각은 getYRot()/getXRot() 로 안전하게 읽어 NaN 이 저장되지 않게 한다
    try {
      var px = Number(p.x), py = Number(p.y), pz = Number(p.z)
      if (!isFinite(px)) px = 0
      if (!isFinite(py)) py = 64
      if (!isFinite(pz)) pz = 0
      var yaw = rrpgYawOf(p)
      var pitch = rrpgPitchOf(p)
      var dimId = rrpgDimString(p)
      if (!dimId) dimId = 'minecraft:overworld'
      p.persistentData.putString(RRPG_RETURN_KEY,
        dimId + '|' + rrpgFormatCoord(px) + '|' + rrpgFormatCoord(py) + '|' + rrpgFormatCoord(pz) + '|' + rrpgFormatCoord(yaw) + '|' + rrpgFormatCoord(pitch))
    } catch (eSave) {}
  }
  var name = rrpgPlayerName(p)
  p.server.runCommandSilent('execute in ' + RRPG_DIM + ' run tp ' + name + ' 0.5 ' + (RRPG_TOP_Y + 1) + ' 0.5 0 0')
  delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
  if (inRrpg) p.tell('§a이미 RRPG 사냥터에 있어요. 모험가 광장으로 이동했어요.')
  else p.tell('§aRRPG 사냥터로 이동했어요. 돌아갈 땐 §e/생활월드')
  return 1
}

function rrpgGoHome(ctx) {
  var p = null
  try { p = ctx.source.player } catch (e) { p = null }
  if (!p) return 0
  if (!isRrpgDimension(p)) {
    p.tell('§e이미 생활 월드에 있어요. RRPG 사냥터로 가려면 §a/rrpg §e(또는 §a/모험차원§e)를 입력해주세요.')
    return 1
  }
  var dest = rrpgReadReturn(p)
  var name = rrpgPlayerName(p)
  if (dest) {
    p.server.runCommandSilent('execute in ' + dest.dim + ' run tp ' + name + ' ' +
      rrpgFormatCoord(dest.x) + ' ' + rrpgFormatCoord(dest.y) + ' ' + rrpgFormatCoord(dest.z) + ' ' +
      rrpgFormatCoord(dest.yaw) + ' ' + rrpgFormatCoord(dest.pitch))
    p.tell('§a생활 월드로 돌아왔어요.')
  } else {
    p.server.runCommandSilent('execute in minecraft:overworld run spreadplayers 0 0 0 16 false ' + name)
    p.tell('§a생활 월드(오버월드)로 돌아왔어요.')
  }
  delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
  return 1
}

function rrpgRegenerate(ctx) {
  var ok = false
  try { ok = rrpgEnsureBuilt(ctx.source.server, true) } catch (e) {}
  try {
    if (ctx.source.player) {
      ctx.source.player.tell(ok ? '§aRRPG 사냥터 섬을 재생성했어요.' : '§c재생성에 실패했어요. 서버 로그를 확인해주세요.')
    }
  } catch (e2) {}
  if (ok) rrpgMoveRrpgPlayersToPlaza(ctx.source.server)
  return ok ? 1 : 0
}

function rrpgMoveRrpgPlayersToPlaza(server) {
  if (!server) return
  var list = []
  try { rrpgCollectInto(server.getPlayers(), list) } catch (e0) {}
  if (list.length === 0) {
    try { rrpgCollectInto(server.mcPlayers, list) } catch (e1) {}
  }
  for (var i = 0; i < list.length; i++) {
    var p = list[i]
    if (!p) continue
    if (!isRrpgDimension(p)) continue
    var name = rrpgPlayerName(p)
    try { server.runCommandSilent('execute in ' + RRPG_DIM + ' run tp ' + name + ' 0.5 ' + (RRPG_TOP_Y + 1) + ' 0.5 0 0') } catch (e2) {}
    delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
  }
}

// ══════════════════════════════════════════════════════════════
// 7) 엔티티 판정 · 몹 레벨 스케일링 · 구간 안내 · 공허 구제
// ══════════════════════════════════════════════════════════════
function rrpgNormalizeId(raw) {
  var s = String(raw || '').toLowerCase()
  if (s.indexOf('entity.minecraft.') === 0) return 'minecraft:' + s.substring(17)
  if (s.indexOf('block.minecraft.') === 0) return 'minecraft:' + s.substring(16)
  if (s.indexOf('entity.') === 0) return s.substring(7)
  var m = /[a-z0-9_.-]+:[a-z0-9_.\/-]+/.exec(s)
  if (m) return m[0]
  return ''
}

function rrpgEntityId(ent) {
  var raw = ''
  try { raw = String(ent.type) } catch (e0) {}
  if (!raw || raw.indexOf(':') < 0) {
    try { raw = String(ent.getType().kjs$getId()) } catch (e1) {}
  }
  if (!raw || raw.indexOf(':') < 0) {
    try { raw = String(ent.getType().location()) } catch (e2) {}
  }
  return rrpgNormalizeId(raw)
}

function rrpgIsPlayerEntity(ent) {
  if (!ent) return false
  try { if (typeof ent.isPlayer === 'function' && ent.isPlayer()) return true } catch (e0) {}
  if (RRPG_PLAYER_CLASS === null) {
    try { RRPG_PLAYER_CLASS = Java.loadClass('net.minecraft.world.entity.player.Player') } catch (e1) { RRPG_PLAYER_CLASS = undefined }
  }
  if (RRPG_PLAYER_CLASS) {
    try { if (ent instanceof RRPG_PLAYER_CLASS) return true } catch (e2) {}
  }
  return rrpgEntityId(ent) === 'minecraft:player'
}

function rrpgIsHostile(ent, id) {
  if (RRPG_BOSS_IDS[id]) return false
  if (RRPG_HOSTILE_IDS[id]) return true
  if (RRPG_MONSTER_CLASS === null) {
    try { RRPG_MONSTER_CLASS = Java.loadClass('net.minecraft.world.entity.monster.Monster') } catch (e0) { RRPG_MONSTER_CLASS = undefined }
  }
  if (RRPG_MONSTER_CLASS) {
    try { if (ent instanceof RRPG_MONSTER_CLASS) return true } catch (e1) {}
  }
  return false
}

function rrpgPrettyId(id) {
  var s = String(id || 'mob')
  var i = s.indexOf(':')
  if (i >= 0) s = s.substring(i + 1)
  return s.replace(/_/g, ' ')
}

function rrpgMobBaseName(ent, id) {
  if (RRPG_MOB_NAMES[id]) return RRPG_MOB_NAMES[id]
  var n = ''
  try { n = String(ent.getName().getString()) } catch (e0) {}
  if (!n || n.indexOf('entity.') === 0 || n.indexOf('minecraft:') === 0) n = rrpgPrettyId(id)
  return n
}

function rrpgColoredLevelName(lv, baseName) {
  var s = '[Lv.' + lv + '] ' + baseName
  var comp = null
  try { if (typeof Text !== 'undefined' && Text && Text.of) comp = Text.of(s) } catch (e0) { comp = null }
  if (!comp) return s
  try {
    if (lv <= 3) return Text.green(comp)
    if (lv <= 7) return Text.yellow(comp)
    return Text.red(comp)
  } catch (e1) {
    return comp
  }
}

function rrpgIsAlreadyLeveled(ent) {
  try {
    var name = ent.getCustomName()
    if (name) {
      var s = String(name.getString())
      if (s.indexOf('[Lv.') >= 0) return true
    }
  } catch (e0) {}
  try {
    var pd = ent.persistentData
    if (pd && pd.getBoolean(RRPG_LEVELED_KEY)) return true
  } catch (e1) {}
  return false
}

// KubeJS kjs$getAttributeBaseValue/setAttributeBaseValue 가 1순위, 없으면 AttributeInstance 직접 호출
function rrpgGetAttrBase(ent, holder) {
  try {
    if (typeof ent.getAttributeBaseValue === 'function') {
      var v = Number(ent.getAttributeBaseValue(holder))
      if (isFinite(v)) return v
    }
  } catch (e0) {}
  try {
    var inst = ent.getAttribute(holder)
    if (inst) {
      var v2 = Number(inst.getValue())
      if (isFinite(v2)) return v2
    }
  } catch (e1) {}
  return -1
}

function rrpgSetAttrBase(ent, holder, value) {
  try {
    if (typeof ent.setAttributeBaseValue === 'function') {
      ent.setAttributeBaseValue(holder, value)
      return true
    }
  } catch (e0) {}
  try {
    var inst = ent.getAttribute(holder)
    if (inst && typeof inst.setBaseValue === 'function') {
      inst.setBaseValue(value)
      return true
    }
  } catch (e1) {}
  return false
}

function rrpgApplyMobLevel(ent, id, lv) {
  var baseMax = 20
  try { baseMax = Number(ent.getMaxHealth()) } catch (e0) { baseMax = 20 }
  if (!isFinite(baseMax) || baseMax <= 0) baseMax = 20
  var newMax = Math.round(baseMax * rrpgHealthScale(lv) * 100) / 100
  var maxHolder = rrpgAttrHolder('MAX_HEALTH')
  var atkHolder = rrpgAttrHolder('ATTACK_DAMAGE')
  var baseAtk = -1
  if (atkHolder) baseAtk = rrpgGetAttrBase(ent, atkHolder)
  if (maxHolder) rrpgSetAttrBase(ent, maxHolder, newMax)
  if (atkHolder && isFinite(baseAtk) && baseAtk > 0) {
    var newAtk = Math.round(baseAtk * rrpgAttackScale(lv) * 100) / 100
    rrpgSetAttrBase(ent, atkHolder, newAtk)
  }
  // 현재 체력을 새 최대 체력으로 가득 채운다
  var filled = false
  try { ent.setHealth(newMax); filled = true } catch (e5) { filled = false }
  if (!filled) {
    try { ent.setHealth(ent.getMaxHealth()) } catch (e6) {}
  }
  var comp = rrpgColoredLevelName(lv, rrpgMobBaseName(ent, id))
  try { ent.setCustomName(comp) } catch (e7) {}
  try { ent.setCustomNameVisible(true) } catch (e8) {}
  try { ent.persistentData.putBoolean(RRPG_LEVELED_KEY, true) } catch (e9) {}
  try { ent.persistentData.putInt(RRPG_LEVEL_KEY, lv) } catch (e10) {}
  return newMax
}

function rrpgDiscard(ent) {
  if (!ent) return false
  try { if (typeof ent.discard === 'function') { ent.discard(); return true } } catch (e0) {}
  try { if (typeof ent.kill === 'function') { ent.kill(); return true } } catch (e1) {}
  return false
}

function rrpgOnEntitySpawned(event) {
  var ent = null
  try { ent = event.getEntity() } catch (e0) { ent = null }
  if (!ent) { try { ent = event.entity } catch (e1) { ent = null } }
  if (!ent) return null
  if (rrpgIsPlayerEntity(ent)) return null
  if (!isRrpgDimension(ent)) return null
  var id = rrpgEntityId(ent)
  if (!rrpgIsHostile(ent, id)) return null
  var ex = Number(ent.x), ez = Number(ent.z)
  if (!isFinite(ex) || !isFinite(ez)) return null
  var lv = rrpgMobLevelAt(ex, ez)
  if (!rrpgOnStarterIsland(ex, ez)) {
    var hl = rrpgContinentHook('mobLevelAt')
    if (hl) {
      try {
        var hv = hl(ex, ez)
        if (hv !== undefined && hv !== null && hv >= 0) lv = hv
      } catch (eH) {}
    }
  }
  if (lv <= 0) {
    // 안전지대(광장) 안에서 생겨난 적대 몹은 즉시 제거
    rrpgDiscard(ent)
    return 0
  }
  if (rrpgIsAlreadyLeveled(ent)) return null
  rrpgApplyMobLevel(ent, id, lv)
  return lv
}

function rrpgShouldBlockSpawn(event) {
  var ent = null
  try { ent = event.getEntity() } catch (e0) { ent = null }
  if (!ent) { try { ent = event.entity } catch (e1) { ent = null } }
  if (!ent) return false
  if (rrpgIsPlayerEntity(ent)) return false
  var inRrpg = false
  try { var lv = event.level; if (lv) inRrpg = isRrpgDimension(lv) } catch (e2) {}
  if (!inRrpg) inRrpg = isRrpgDimension(ent)
  if (!inRrpg) return false
  var id = rrpgEntityId(ent)
  if (!rrpgIsHostile(ent, id)) return false
  var bx = NaN, bz = NaN
  try { bx = Number(event.x); bz = Number(event.z) } catch (e3) {}
  if (!isFinite(bx) || !isFinite(bz)) {
    bx = Number(ent.x)
    bz = Number(ent.z)
  }
  if (!isFinite(bx) || !isFinite(bz)) return false
  return rrpgInSafeZone(bx, bz)
}

function rrpgCollectInto(src, out) {
  if (!src) return
  try {
    if (typeof src.size === 'function' && typeof src.get === 'function') {
      var n = Number(src.size())
      for (var i = 0; i < n; i++) out.push(src.get(i))
      return
    }
  } catch (e1) {}
  try {
    var it = src.iterator()
    while (it.hasNext()) out.push(it.next())
    return
  } catch (e2) {}
  try {
    if (src.length !== undefined) {
      for (var j = 0; j < src.length; j++) out.push(src[j])
    }
  } catch (e3) {}
}

function rrpgCollectEntities(level) {
  var out = []
  if (!level) return out
  try {
    var all = level.getAllEntities()
    if (all) { rrpgCollectInto(all, out); if (out.length > 0) return out }
  } catch (e1) {}
  try {
    var getter = level.getEntities()
    if (getter) {
      var all2 = null
      try { all2 = typeof getter.getAll === 'function' ? getter.getAll() : getter } catch (e2) { all2 = null }
      if (all2) rrpgCollectInto(all2, out)
    }
  } catch (e3) {}
  try { if (level.entities) rrpgCollectInto(level.entities, out) } catch (e4) {}
  return out
}

function rrpgSweepPlaza(server) {
  var level = null
  try { level = server.getLevel(RRPG_DIM) } catch (e0) { level = null }
  if (!level) return 0
  var all = rrpgCollectEntities(level)
  var removed = 0
  var limit = (RRPG_SAFE_RADIUS + 0.5) * (RRPG_SAFE_RADIUS + 0.5)
  for (var i = 0; i < all.length; i++) {
    var ent = all[i]
    if (!ent) continue
    if (rrpgIsPlayerEntity(ent)) continue
    var id = rrpgEntityId(ent)
    if (!rrpgIsHostile(ent, id)) continue
    var ex = Number(ent.x), ez = Number(ent.z)
    if (!isFinite(ex) || !isFinite(ez)) continue
    if (ex * ex + ez * ez <= limit) {
      rrpgDiscard(ent)
      removed++
    }
  }
  return removed
}

function rrpgActionBar(p, text) {
  try {
    var comp = text
    try { if (typeof Text !== 'undefined' && Text && Text.of) comp = Text.of(String(text)) } catch (e0) {}
    if (typeof p.displayClientMessage === 'function') p.displayClientMessage(comp, true)
    else if (typeof p.tell === 'function') p.tell(comp)
  } catch (e1) {}
}

function rrpgRescueFromVoid(p) {
  try { if (typeof p.resetFallDistance === 'function') p.resetFallDistance() } catch (e0) {}
  try { p.fallDistance = 0 } catch (e1) {}
  try { if (typeof p.setDeltaMovement === 'function') p.setDeltaMovement(0, 0, 0) } catch (e2) {}
  // 다중 대륙 — 가장 가까운 해금 섬 마을(없으면 시작 광장)로 복귀
  var tx = 0.5, ty = RRPG_TOP_Y + 1, tz = 0.5
  var placeName = '모험가 광장'
  var hr = rrpgContinentHook('rescueTarget')
  if (hr) {
    try {
      var dest = hr(p)
      if (dest && isFinite(Number(dest.x)) && isFinite(Number(dest.y)) && isFinite(Number(dest.z))) {
        tx = Number(dest.x); ty = Number(dest.y); tz = Number(dest.z)
        if (dest.name) placeName = String(dest.name)
      }
    } catch (eH) {}
  }
  var name = rrpgPlayerName(p)
  try { p.server.runCommandSilent('execute in ' + RRPG_DIM + ' run tp ' + name + ' ' + tx + ' ' + ty + ' ' + tz + ' 0 0') } catch (e3) {}
  try { p.tell('§b[RRPG] 공허로 떨어져 「' + placeName + '」으로 안전하게 귀환했어요.') } catch (e4) {}
  delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
  RRPG_RESCUE_COUNT++
}

function rrpgOnPlayerTick(event) {
  var p = null
  try { p = event.player } catch (e0) { p = null }
  if (!p) { try { p = event.getEntity() } catch (e1) { p = null } }
  if (!p) return
  try { if (typeof p.isFake === 'function' && p.isFake()) return } catch (e2) {}
  var key = rrpgPlayerKey(p)
  if (!isRrpgDimension(p)) {
    if (RRPG_ZONE_CACHE[key] !== undefined) delete RRPG_ZONE_CACHE[key]
    return
  }
  // 1) 공허 추락 구제 — y < 20 이면 낙하 데미지 없이 즉시 광장으로
  var py = Number(p.y)
  if (isFinite(py) && py < 20) {
    rrpgRescueFromVoid(p)
    return
  }
  // 2) 구간 판정·안내 (10틱마다) — 구간이 바뀔 때만 액션바
  var age = Number(p.age)
  if (!isFinite(age)) {
    RRPG_TICK_FALLBACK = (RRPG_TICK_FALLBACK + 1) % 10000
    age = RRPG_TICK_FALLBACK
  }
  if (age % 10 !== 0) return
  var px = Number(p.x), pz = Number(p.z)
  if (!isFinite(px) || !isFinite(pz)) return
  // 테마 섬(시작 섬 밖)에서는 대륙 스크립트가 구역 안내·마을 정리를 맡는다
  if (!rrpgOnStarterIsland(px, pz)) {
    if (RRPG_ZONE_CACHE[key] !== undefined) delete RRPG_ZONE_CACHE[key]
    return
  }
  var zone = rrpgZoneOf(px, pz)
  if (RRPG_ZONE_CACHE[key] !== zone) {
    RRPG_ZONE_CACHE[key] = zone
    rrpgActionBar(p, rrpgZoneMessage(zone))
  }
  // 3) 광장 안의 적대 몹 정리 (20틱마다)
  if (age % 20 === 0) {
    var srv = null
    try { srv = p.server } catch (e3) { srv = null }
    if (srv) rrpgSweepPlaza(srv)
  }
}

// ══════════════════════════════════════════════════════════════
// 8) 보호 로직 — 블록 · 폭발 · PvP · 차원 이동 훅
// ══════════════════════════════════════════════════════════════
function rrpgIsOp(p) {
  if (!p) return false
  try { if (typeof p.hasPermissions === 'function' && p.hasPermissions(2)) return true } catch (e0) {}
  try { if (typeof p.hasPermission === 'function' && p.hasPermission(2)) return true } catch (e1) {}
  try {
    var lv = p.permissionLevel
    if (lv !== undefined && lv !== null && Number(lv) >= 2) return true
  } catch (e2) {}
  return false
}

function rrpgIsCreative(p) {
  if (!p) return false
  try { if (typeof p.isCreative === 'function' && p.isCreative()) return true } catch (e0) {}
  try { if (p.gameMode === 'creative') return true } catch (e1) {}
  return false
}

function rrpgIsPrivileged(p) {
  return rrpgIsOp(p) || rrpgIsCreative(p)
}

function rrpgNotifyProtected(p) {
  if (!p) return
  var key = rrpgPlayerKey(p)
  var now = Date.now()
  if (RRPG_PROTECT_MSG_AT[key] && now - RRPG_PROTECT_MSG_AT[key] < 2000) return
  RRPG_PROTECT_MSG_AT[key] = now
  try { p.tell('§c[RRPG] 사냥터 섬은 보호되고 있어요. (OP/크리에이티브만 편집할 수 있어요)') } catch (e0) {}
}

function rrpgShouldProtectBlockEvent(event, mode) {
  var p = null
  try { p = event.player } catch (e0) { p = null }
  if (!p) { try { p = event.getPlayer() } catch (e1) { p = null } }
  var level = null
  try { level = event.level } catch (e2) { level = null }
  if (!level) { try { level = event.getLevel() } catch (e3) { level = null } }
  var inRrpg = false
  if (level) inRrpg = isRrpgDimension(level)
  if (!inRrpg && p) inRrpg = isRrpgDimension(p)
  if (!inRrpg) {
    try {
      var b = event.block
      if (b && b.level) inRrpg = isRrpgDimension(b)
    } catch (e4) {}
  }
  if (!inRrpg) return false
  if (p && rrpgIsPrivileged(p)) return false
  rrpgNotifyProtected(p)
  return true
}

function rrpgIsPrivilegedPlayerEntity(e) {
  if (!e) return false
  if (!rrpgIsPlayerEntity(e)) return false
  return rrpgIsPrivileged(e)
}

function rrpgOnExplosionDetonate(event) {
  var level = null
  try { level = event.getLevel() } catch (e0) { level = null }
  if (!isRrpgDimension(level)) return false
  var explosion = null
  try { explosion = event.getExplosion() } catch (e1) { explosion = null }
  var src1 = null, src2 = null
  if (explosion) {
    try { src1 = explosion.getDirectSourceEntity() } catch (e2) {}
    try { src2 = explosion.getIndirectSourceEntity() } catch (e3) {}
  }
  if (rrpgIsPrivilegedPlayerEntity(src1) || rrpgIsPrivilegedPlayerEntity(src2)) return false
  var cleared = false
  try {
    var list = event.getAffectedBlocks()
    if (list && typeof list.clear === 'function') { list.clear(); cleared = true }
  } catch (e4) {}
  if (!cleared) {
    try {
      var list2 = event.getAffectedBlocks()
      for (var i = list2.size() - 1; i >= 0; i--) list2.remove(i)
    } catch (e5) {}
  }
  return true
}

function rrpgShouldCancelPvp(attacker, target) {
  if (!attacker || !target) return false
  if (attacker === target) return false
  if (!rrpgIsPlayerEntity(attacker) || !rrpgIsPlayerEntity(target)) return false
  if (!isRrpgDimension(attacker) || !isRrpgDimension(target)) return false
  var safe = rrpgInSafeZone(attacker.x, attacker.z) || rrpgInSafeZone(target.x, target.z)
  if (!safe) return false
  try { if (typeof attacker.tell === 'function') attacker.tell('§c[RRPG] 안전지대(광장)에서는 PvP가 금지되어 있어요.') } catch (e0) {}
  return true
}

function rrpgOnIncomingDamage(event) {
  var victim = null
  try { victim = event.getEntity() } catch (e0) { victim = null }
  if (!victim || !rrpgIsPlayerEntity(victim)) return false
  if (!isRrpgDimension(victim)) return false
  if (!rrpgInSafeZone(victim.x, victim.z)) return false
  var src = null
  try { src = event.getSource() } catch (e1) { src = null }
  if (!src) return false
  var attacker = null
  try { attacker = src.getEntity() } catch (e2) { attacker = null }
  if (!attacker) { try { attacker = src.getDirectEntity() } catch (e3) { attacker = null } }
  if (!attacker || attacker === victim) return false
  if (!rrpgIsPlayerEntity(attacker)) return false
  try { if (typeof attacker.tell === 'function') attacker.tell('§c[RRPG] 안전지대(광장)에서는 PvP가 금지되어 있어요.') } catch (e4) {}
  return true
}

// 향후 RPG 스탯(공격력·체력·방어력 보너스) 연동 지점 — 차원 진입/이탈 때마다 호출된다.
//   RRPG 스탯 시스템이 생기면 여기서 inRrpg 일 때만 보너스를 적용하고,
//   생활 월드(inRrpg === false)에서는 보너스를 전부 빼면 된다.
function rrpgOnRpgDimensionState(player, inRrpg) {
  if (!player) return
  try { player.persistentData.putBoolean('rrpg_in_dimension', !!inRrpg) } catch (e0) {}
}

function rrpgOnPlayerChangedDimension(event) {
  var p = null
  try { p = event.getEntity() } catch (e0) { p = null }
  if (!p) { try { p = event.player } catch (e1) { p = null } }
  if (!p) return false
  var fromId = ''
  var toId = ''
  try { fromId = rrpgResourceKeyId(event.getFrom()) } catch (e2) {}
  try { toId = rrpgResourceKeyId(event.getTo()) } catch (e3) {}
  if (!toId) toId = rrpgDimString(p)
  var inRrpg = toId === RRPG_DIM
  delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
  try { p.persistentData.putString(RRPG_LAST_DIM_KEY, inRrpg ? 'rrpg' : 'life') } catch (e4) {}
  rrpgOnRpgDimensionState(p, inRrpg, fromId, toId)
  return inRrpg
}

function rrpgRegisterNative(className, label, fn) {
  try {
    if (typeof NativeEvents === 'undefined' || !NativeEvents || typeof NativeEvents.onEvent !== 'function') {
      console.warn('[RRPG] NativeEvents 가 없어 ' + label + ' 훅을 등록하지 못했어요.')
      return false
    }
    NativeEvents.onEvent(className, function (event) { fn(event) })
    return true
  } catch (e) {
    console.error('[RRPG] ' + label + ' 등록 실패: ' + e)
    return false
  }
}

// ══════════════════════════════════════════════════════════════
// 9) 이벤트 등록
// ══════════════════════════════════════════════════════════════
ServerEvents.loaded(function (event) {
  try { rrpgEnsureBuilt(event.server, false) } catch (e) {
    console.error('[RRPG] 초기화 오류: ' + e)
  }
})

ServerEvents.commandRegistry(function (event) {
  var C = event.commands
  event.register(C.literal('RRPG').executes(function (ctx) { return rrpgGoRrpg(ctx) }))
  event.register(C.literal('rrpg').executes(function (ctx) { return rrpgGoRrpg(ctx) }))
  event.register(C.literal('모험차원').executes(function (ctx) { return rrpgGoRrpg(ctx) }))
  event.register(C.literal('생활월드').executes(function (ctx) { return rrpgGoHome(ctx) }))
  event.register(C.literal('RRPG재생성')
    .requires(function (source) { return source.hasPermission(2) })
    .executes(function (ctx) { return rrpgRegenerate(ctx) }))
  event.register(C.literal('rrpg재생성')
    .requires(function (source) { return source.hasPermission(2) })
    .executes(function (ctx) { return rrpgRegenerate(ctx) }))
})

EntityEvents.spawned(function (event) {
  try { rrpgOnEntitySpawned(event) } catch (e) { rrpgWarnOnce('spawned', e) }
})

EntityEvents.checkSpawn(function (event) {
  var block = false
  try { block = rrpgShouldBlockSpawn(event) } catch (e) { rrpgWarnOnce('checkSpawn', e) }
  if (block) event.cancel()
})

PlayerEvents.tick(function (event) {
  try { rrpgOnPlayerTick(event) } catch (e) { rrpgWarnOnce('tick', e) }
})

BlockEvents.broken(function (event) {
  var block = false
  try { block = rrpgShouldProtectBlockEvent(event, 'break') } catch (e) { rrpgWarnOnce('protect_break', e) }
  if (block) event.cancel()
})

BlockEvents.placed(function (event) {
  var block = false
  try { block = rrpgShouldProtectBlockEvent(event, 'place') } catch (e) { rrpgWarnOnce('protect_place', e) }
  if (block) event.cancel()
})

rrpgRegisterNative('net.neoforged.neoforge.event.entity.player.PlayerEvent$PlayerChangedDimensionEvent', 'dim_change', function (event) {
  rrpgOnPlayerChangedDimension(event)
})

rrpgRegisterNative('net.neoforged.neoforge.event.entity.player.AttackEntityEvent', 'pvp_attack', function (event) {
  var cancel = false
  try { cancel = rrpgShouldCancelPvp(event.getEntity(), event.getTarget()) } catch (e) { rrpgWarnOnce('pvp_attack', e) }
  if (cancel) event.setCanceled(true)
})

rrpgRegisterNative('net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent', 'pvp_damage', function (event) {
  var cancel = false
  try { cancel = rrpgOnIncomingDamage(event) } catch (e) { rrpgWarnOnce('pvp_damage', e) }
  if (cancel) event.setCanceled(true)
})

rrpgRegisterNative('net.neoforged.neoforge.event.level.ExplosionEvent$Detonate', 'explosion_detonate', function (event) {
  try { rrpgOnExplosionDetonate(event) } catch (e) { rrpgWarnOnce('explosion', e) }
})

// 다중 대륙 스크립트에게 '기존 보호·공허 구제가 이미 켜져 있음'을 알린다 (중복 안내·중복 구제 방지)
try {
  if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.srv) {
    global.RRPGWorld.srv.legacyProtect = true
    global.RRPGWorld.srv.legacyVoidRescue = true
  }
} catch (eLegacyFlag) {}
console.info('[RRPG] 로드 완료 — /RRPG · /rrpg · /모험차원 · /생활월드 · /RRPG재생성 (사냥터 구간 안내·몹 레벨·섬 보호)')
