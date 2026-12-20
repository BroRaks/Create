// RRPG 차원 (kubejs:rrpg) — 공허 월드 + 시작 섬(예시 대개편 v4) + 사냥터 보호/안내
//
// ── 2026-12-20 시작 섬 예시 대개편 (v4 · 반경 300) ──────────────
//   · 기존 반경 96 원형 섬 → 반경 300(면적 약 9.4배) 불규칙 섬 + 주변 부속 섬 8곳
//   · 모양·높이·구간·도로·연못·개울·부속 섬은 startup 의 RRPG_World_Shared_v1.js 가 단일 정의
//   · 마을/스폰을 남서쪽 해안 「모험가 광장」(-180,150) 으로 옮기고, 동북쪽 끝(195,-165)으로
//     멀어질수록 1구간(Lv.1~4) → 2구간(Lv.5~10) → 3구간(Lv.11~16) → 4구간(Lv.17~21) 로 어려워진다.
//   · 블록 약 100만 개를 한 틱에 배치하면 서버 워치독이 죽이므로 ServerEvents.tick 에서
//     매 틱 5ms/800블록 예산으로 나눠 짓는 분할 생성기(rrpgBuildTick)로 만든다.
//     진행률은 콘솔 로그 + RRPG 차원 플레이어 액션바로 안내하고, 완료 표식은 rrpg_built_v4.
//   · 구버전(v3, 반경 96) 섬이 있던 서버는 첫 부팅 때 옛 섬 영역만 비우고 새 섬을 지으며,
//     완료 전까지 플레이어를 안전한 광장(또는 재생성 대기 발판)으로 옮긴다.
//
// ── 몹 레벨링은 Remnants: RPG Mobs 담당 ─────────────────────────
//   (2026-12-20 자체 거리 기반 레벨링·스탯 배수·EntityEvents.spawned 훅 제거 — 이 스크립트는 몹 스탯을 만지지 않는다.
//    구간 안내 문구·표지판의 권장 Lv.x~y 는 섬 설계 구간 값이다.)
//
// ── 나뭇잎 ─────────────────────────────────────────────────────
//   모든 *_leaves 블록은 rrpgState() 가 자동으로 persistent=true 상태로 바꿔 배치한다 — 시간이 지나도 사라지지 않는다.
//
// ── 명령어 (대소문자 모두 등록) ───────────────────────────────
//   /RRPG, /rrpg, /모험차원  -> RRPG 차원 모험가 광장(-180,150)으로 이동 (떠나기 전 위치 기억)
//   /생활월드                -> 떠나기 전 위치로 복귀 (기록이 없으면 오버월드 지표면)
//   /RRPG재생성, /rrpg재생성 -> OP 전용. 시작 섬을 분할 생성으로 처음부터 다시 만든다
//
// ── 어디에 반영하나 ───────────────────────────────────────────
//   pack/kubejs/startup_scripts/RRPG_World_Shared_v1.js  (시작 섬 모양·높이·구간·도로·POI·실루엣)
//   pack/kubejs/server_scripts/RRPG_Server_v1.js          (이 파일 — 분할 생성기 · 보호 · 안내)
//   pack/kubejs/data/kubejs/dimension/rrpg.json
//   pack/kubejs/data/kubejs/dimension_type/rrpg.json

var RRPG_DIM = 'kubejs:rrpg'
var RRPG_TOP_Y = 64
var RRPG_SAFE_RADIUS = 14
var RRPG_RADIUS = 300
var RRPG_SCAN_R = 380
var RRPG_VILLAGE_X = -180
var RRPG_VILLAGE_Z = 150
var RRPG_BUILT_KEY = 'rrpg_built_v4'
var RRPG_LEGACY_BUILT_KEY = 'rrpg_built_v3'
var RRPG_RETURN_KEY = 'rrpg_return_pos'
var RRPG_LAST_DIM_KEY = 'rrpg_last_dim'

var RRPG_W = (typeof global !== 'undefined' && global && global.RRPGWorld) ? global.RRPGWorld : null
if (RRPG_W && RRPG_W.STARTER) {
  RRPG_RADIUS = RRPG_W.STARTER.radius
  RRPG_VILLAGE_X = RRPG_W.STARTER.village.x
  RRPG_VILLAGE_Z = RRPG_W.STARTER.village.z
  if (RRPG_W.STARTER_BUILT_KEY) RRPG_BUILT_KEY = RRPG_W.STARTER_BUILT_KEY
  if (RRPG_W.STARTER_LEGACY_BUILT_KEY) RRPG_LEGACY_BUILT_KEY = RRPG_W.STARTER_LEGACY_BUILT_KEY
} else {
  try { console.error('[RRPG] RRPG_World_Shared_v1.js(global.RRPGWorld) 를 찾지 못했습니다 — 시작 섬 지형 함수를 쓸 수 없어요.') } catch (e0) {}
}

// 5개 구간 안내 문구 (0 = 안전지대, 1~4 = 권장 레벨 구간)
var RRPG_ZONE_TEXT = [
  '🛡 [안전지대] 모험가 광장',
  '⚔ [1구간] 평원 초원 · 벚꽃 해안 (권장 Lv.1~4)',
  '⚔ [2구간] 자작나무·참나무 숲 (권장 Lv.5~10)',
  '☠ [3구간] 어두운 이끼·바위 언덕 (권장 Lv.11~16)',
  '☠ [4구간] 고대 유적 고지대 (권장 Lv.17~21)'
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
// 보스는 광장 스폰 차단·정리 대상에서 제외
var RRPG_BOSS_IDS = {
  'minecraft:wither': 1, 'minecraft:ender_dragon': 1, 'minecraft:warden': 1, 'minecraft:elder_guardian': 1
}

// 구간 경계 관문 (메인 도로 위) 스타일 — RRPG_W.STARTER.gates 와 같은 순서
var RRPG_GATE_STYLES = [
  {
    pillar: ['minecraft:mossy_stone_bricks', 'minecraft:stone_bricks', 'minecraft:stone_bricks', 'minecraft:chiseled_stone_bricks'],
    beam: 'minecraft:stone_bricks', beamEdge: 'minecraft:mossy_stone_bricks'
  },
  {
    pillar: ['minecraft:deepslate_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:deepslate_bricks', 'minecraft:chiseled_deepslate'],
    beam: 'minecraft:deepslate_bricks', beamEdge: 'minecraft:cracked_deepslate_bricks'
  },
  {
    pillar: ['minecraft:deepslate_tiles', 'minecraft:deepslate_bricks', 'minecraft:cracked_deepslate_bricks', 'minecraft:chiseled_deepslate'],
    beam: 'minecraft:deepslate_tiles', beamEdge: 'minecraft:polished_deepslate'
  }
]

// 모듈 상태
var RRPG_STATES = {}
var RRPG_POS_CLASS = null
var RRPG_BLOCKS_CLASS = null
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

// 분할 생성 작업 상태 (null 이면 생성 중 아님)
var RRPG_JOB = null
var RRPG_TICK_BUDGET_MS = 5
var RRPG_MAX_OPS_PER_TICK = 800

function rrpgWarnOnce(key, err) {
  if (RRPG_WARNED[key]) return
  RRPG_WARNED[key] = true
  try { console.error('[RRPG] ' + key + ' 오류: ' + err) } catch (e) {}
}

function rrpgW() { return RRPG_W }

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

// 다중 대륙 연동 지점 — 시작 섬 영역(반경 300 + 여유) 밖의 테마 섬은 대륙 스크립트가 맡는다
function rrpgOnStarterIsland(x, z) {
  var ex = Number(x), ez = Number(z)
  if (!isFinite(ex) || !isFinite(ez)) return true
  if (RRPG_W && RRPG_W.insideStarter) return RRPG_W.insideStarter(ex, ez, 8)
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
    var m0 = /\/\s*([a-z0-9_.-]+:[a-z0-9_.\/-]+)\s*\]/.exec(s2)
    if (m0) return m0[1]
    var all = s2.match(/[a-z0-9_.-]+:[a-z0-9_.\/-]+/g)
    if (all && all.length > 0) return all[all.length - 1]
  } catch (e1) {}
  return ''
}

// ══════════════════════════════════════════════════════════════
// 2) 지형 함수 — 시작 섬 공용 함수(shared) 위에 얹는 래퍼 · 구간 판정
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
  if (!RRPG_W || !RRPG_W.STARTER) return false
  var c = RRPG_W.STARTER.camp
  return x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1
}

function rrpgStarterIsland() {
  return RRPG_W ? RRPG_W.islandById('starter') : null
}

function rrpgHeightAt(x, z) {
  if (RRPG_W && RRPG_W.starterHeightAt) return RRPG_W.starterHeightAt(x, z)
  return RRPG_TOP_Y
}

function rrpgZoneOf(x, z) {
  if (RRPG_W && RRPG_W.starterZoneOf) return RRPG_W.starterZoneOf(x, z)
  return 0
}

function rrpgZoneMessage(zone) {
  if (zone === 0) return '§b' + RRPG_ZONE_TEXT[0]
  if (zone === 1) return '§a' + RRPG_ZONE_TEXT[1]
  if (zone === 2) return '§e' + RRPG_ZONE_TEXT[2]
  if (zone === 3) return '§6' + RRPG_ZONE_TEXT[3]
  return '§c' + RRPG_ZONE_TEXT[4]
}

function rrpgInSafeZone(x, z) {
  var ex = Number(x)
  var ez = Number(z)
  if (!isFinite(ex) || !isFinite(ez)) return false
  var dx = ex - RRPG_VILLAGE_X, dz = ez - RRPG_VILLAGE_Z
  if (dx * dx + dz * dz <= RRPG_SAFE_RADIUS * RRPG_SAFE_RADIUS) return true
  var hz = rrpgContinentHook('isInSafeZone')
  if (hz) {
    try { return !!hz(ex, ez) } catch (e) {}
  }
  return false
}

function rrpgOnRoadCell(x, z) {
  if (!RRPG_W || !RRPG_W.starterRoadDistance) return false
  return RRPG_W.starterRoadDistance(x, z) <= 0.25
}

// ══════════════════════════════════════════════════════════════
// 3) 지표 블록 결정 (구간별 테마 · 광장 · 도로 · 연못/개울 · 부속 섬)
// ══════════════════════════════════════════════════════════════
function rrpgPlazaFloorId(dx, dz) {
  var r = Math.sqrt(dx * dx + dz * dz)
  if (dx === 0 && dz === 0) return 'minecraft:polished_andesite'
  if (r <= 2.9) return 'minecraft:polished_andesite'
  if (Math.abs(r - 5.5) <= 0.55) return 'minecraft:stone_bricks'
  if (Math.abs(r - 10.5) <= 0.55) return 'minecraft:stone_bricks'
  if (r >= 12.9) {
    var hb = rrpgHash2(dx, dz)
    return hb < 0.3 ? 'minecraft:mossy_stone_bricks' : 'minecraft:stone_bricks'
  }
  var h = rrpgHash2(dx, dz)
  if (h < 0.42) return 'minecraft:stone_bricks'
  if (h < 0.57) return 'minecraft:mossy_stone_bricks'
  if (h < 0.82) return 'minecraft:andesite'
  return 'minecraft:cobblestone'
}

function rrpgSurfaceId(x, z, h) {
  var w = RRPG_W
  if (w && w.starterIsletAt) {
    var il = w.starterIsletAt(x, z)
    if (il) {
      var ti = il.d / il.rr
      if (ti > 0.78) return 'minecraft:sand'
      var zni = w.starterZoneOf(x, z)
      if (zni >= 4) return 'minecraft:moss_block'
      if (zni === 3) return 'minecraft:podzol'
      return 'minecraft:grass_block'
    }
  }
  if (h < 64) {
    var hp = rrpgHash2(x + 11, z - 7)
    if (h <= 62) {
      if (hp < 0.80) return 'minecraft:sand'
      if (hp < 0.93) return 'minecraft:gravel'
      return 'minecraft:clay'
    }
    if (hp < 0.55) return 'minecraft:sand'
    if (hp < 0.85) return 'minecraft:gravel'
    return 'minecraft:clay'
  }
  var dxv = x - RRPG_VILLAGE_X, dzv = z - RRPG_VILLAGE_Z
  if (dxv * dxv + dzv * dzv <= RRPG_SAFE_RADIUS * RRPG_SAFE_RADIUS) return rrpgPlazaFloorId(dxv, dzv)
  if (rrpgInCampCell(x, z)) return 'minecraft:coarse_dirt'
  if (w && w.starterRoadDistance && w.starterRoadDistance(x, z) <= 0) return 'minecraft:dirt_path'
  if (!w) return 'minecraft:grass_block'
  var r = Math.sqrt(x * x + z * z)
  var sr = w.shapeRadius(rrpgStarterIsland(), x, z)
  var edge = sr - r
  var cliff = w.starterCliffAt(x, z)
  var zn = w.starterZoneOf(x, z)
  if (edge < 11 && cliff > 0.35) return zn >= 3 ? 'minecraft:deepslate' : 'minecraft:stone'
  if (edge < 4.5) return 'minecraft:sand'
  var hsh = rrpgHash2(x, z)
  if (zn <= 1) {
    if (hsh < 0.04) return 'minecraft:coarse_dirt'
    if (hsh < 0.08) return 'minecraft:podzol'
    return 'minecraft:grass_block'
  }
  if (zn === 2) {
    if (hsh < 0.10) return 'minecraft:podzol'
    if (hsh < 0.16) return 'minecraft:coarse_dirt'
    if (hsh < 0.22) return 'minecraft:moss_block'
    return 'minecraft:grass_block'
  }
  if (zn === 3) {
    if (hsh < 0.22) return 'minecraft:moss_block'
    if (hsh < 0.40) return 'minecraft:podzol'
    if (hsh < 0.52) return 'minecraft:coarse_dirt'
    if (hsh < 0.58) return 'minecraft:stone'
    return 'minecraft:grass_block'
  }
  if (hsh < 0.30) return 'minecraft:coarse_dirt'
  if (hsh < 0.50) return 'minecraft:stone'
  if (hsh < 0.64) return 'minecraft:moss_block'
  if (hsh < 0.72) return 'minecraft:podzol'
  return 'minecraft:grass_block'
}

function rrpgSoilId(surfaceId) {
  if (surfaceId === 'minecraft:sand') return 'minecraft:sand'
  if (surfaceId === 'minecraft:clay') return 'minecraft:clay'
  if (surfaceId === 'minecraft:gravel') return 'minecraft:sand'
  if (surfaceId === 'minecraft:stone' || surfaceId === 'minecraft:deepslate' || surfaceId === 'minecraft:cobbled_deepslate') return 'minecraft:cobbled_deepslate'
  return 'minecraft:dirt'
}

function rrpgDeepId(x, y, z, zone, yb, islet) {
  var n = rrpgHash3(x, y, z)
  if (islet) {
    if (y <= yb + 1) return n < 0.55 ? 'minecraft:stone' : 'minecraft:deepslate'
    if (zone >= 3) return n < 0.5 ? 'minecraft:deepslate' : 'minecraft:stone'
    return n < 0.6 ? 'minecraft:stone' : 'minecraft:deepslate'
  }
  if (y <= yb + 1) {
    if (zone >= 3) return n < 0.55 ? 'minecraft:deepslate' : 'minecraft:stone'
    return n < 0.55 ? 'minecraft:stone' : 'minecraft:deepslate'
  }
  if (zone <= 1) {
    if (n < 0.72) return 'minecraft:stone'
    if (n < 0.84) return 'minecraft:andesite'
    if (n < 0.92) return 'minecraft:diorite'
    return 'minecraft:deepslate'
  }
  if (zone === 2) {
    if (n < 0.56) return 'minecraft:stone'
    if (n < 0.74) return 'minecraft:andesite'
    if (n < 0.86) return 'minecraft:tuff'
    return 'minecraft:deepslate'
  }
  if (n < 0.42) return 'minecraft:deepslate'
  if (n < 0.64) return 'minecraft:stone'
  if (n < 0.80) return 'minecraft:tuff'
  if (n < 0.92) return 'minecraft:cobbled_deepslate'
  return 'minecraft:andesite'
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

// 기본 상태 BlockState 캐시 — 'minecraft:oak_log' 같은 단순 ID 는 Blocks.X.defaultBlockState()
// 속성이 필요한 소수 블록은 문자열 그대로 넘겨 KubeJS 가 BlockState 로 변환하게 한다.
// 나뭇잎(*_leaves)은 항상 persistent=true 상태 문자열로 바꿔 기억한다(시간이 지나도 안 사라짐).
function rrpgState(id) {
  var cached = RRPG_STATES[id]
  if (cached !== undefined) return cached
  var realId = id
  if (realId.indexOf('_leaves') >= 0 && realId.indexOf('[') < 0 && realId.indexOf('{') < 0) realId = realId + '[persistent=true]'
  var B = rrpgBlocks()
  var st = null
  if (B && realId.indexOf('[') < 0 && realId.indexOf('{') < 0) {
    try {
      var cut = realId.indexOf(':')
      var path = cut >= 0 ? realId.substring(cut + 1) : realId
      var blk = B[path.toUpperCase()]
      if (blk && typeof blk.defaultBlockState === 'function') st = blk.defaultBlockState()
    } catch (e) {}
  }
  if (!st) st = realId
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
  for (var y = h + 1; y <= baseY; y++) rrpgPlaceId(level, x, y, z, id)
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
      var bi = id.indexOf('[')
      if (bi >= 0) id = id.substring(0, bi)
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
        var bi2 = id2.indexOf('[')
        if (bi2 >= 0) id2 = id2.substring(0, bi2)
        if (id2 && id2.indexOf(':') > 0) return id2
      }
    }
  } catch (e4) {}
  return ''
}

// ══════════════════════════════════════════════════════════════
// 5) 구조물 도우미 — 아치 관문 · 표지판 · 캠프 · 광장 · 다리
// ══════════════════════════════════════════════════════════════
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
  rrpgPlace(level, gx, beamY - 1, gz, 'minecraft:lantern[hanging=true]')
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

// 표지판은 블록 자체를 네이티브 setBlock 으로 먼저 세우고, 문구(NBT)는 setblock 명령으로 덧입힌다.
//   — 명령어 setblock 이 조용히 실패하는 환경에서도 표지판 블록은 남아 생성 확인이 통과한다(2026-12-20).
function rrpgPlaceSign(level, server, x, y, z, signBlockId, line1, line2) {
  if (level) rrpgPlaceId(level, x, y, z, signBlockId)
  rrpgSet(server, x, y, z, signBlockId + rrpgSignSnbt(line1, line2))
  if (level && rrpgBlockIdAt(level, x, y, z) !== 'minecraft:oak_sign') rrpgPlaceId(level, x, y, z, signBlockId)
}

function rrpgGateBaseY(gx, gz, alongZ) {
  var baseY = 0
  for (var o = -2; o <= 2; o++) {
    var h = alongZ ? rrpgHeightAt(gx + o, gz) : rrpgHeightAt(gx, gz + o)
    if (h > baseY) baseY = h
  }
  return baseY
}

function rrpgGateSignPos(g) {
  return { x: g.x - 3, z: g.z + 3 }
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

// ── 장식 배치 공통 도우미 ──────────────────────────────────────
function rrpgReserve(x, z, r) {
  RRPG_RESERVED.push({ x: x, z: z, r: r })
}

function rrpgResetReserved() {
  RRPG_RESERVED = []
  var w = RRPG_W
  if (!w) return
  var vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var i
  rrpgReserve(vx, vz, 16)
  rrpgReserve(vx - 10, vz - 10, 8)
  var ps = w.STARTER.ponds
  for (i = 0; i < ps.length; i++) rrpgReserve(ps[i].x, ps[i].z, Math.max(ps[i].rx, ps[i].rz) + 2)
  var gs = w.STARTER.gates
  for (i = 0; i < gs.length; i++) rrpgReserve(gs[i].x, gs[i].z, 5)
  var st = w.islandById('starter')
  for (i = 0; i < st.pois.length; i++) {
    var p = st.pois[i]
    if (p.type === 'village' || p.type === 'portal') continue
    if (p.type === 'boss') rrpgReserve(p.x, p.z, 13)
    else rrpgReserve(p.x, p.z, 9)
  }
  // 주요 랜드마크 (보초탑 · 유적 제단 · 참나무 유적)
  rrpgReserve(39, -146, 4.5)
  rrpgReserve(154, -95, 4)
  rrpgReserve(137, -97, 4)
  rrpgReserve(-37, -7, 4)
}

function rrpgReservedFree(x, z, margin) {
  for (var j = 0; j < RRPG_RESERVED.length; j++) {
    var q = RRPG_RESERVED[j]
    var dx = x - q.x, dz = z - q.z
    var rr = q.r + margin
    if (dx * dx + dz * dz < rr * rr) return false
  }
  return true
}

// 작업용 나무 자리 판정 — 도로·개울·연못·광장·캠프·예약 구역을 피한다
function rrpgTreeSpotOk(x, z, clear) {
  var w = RRPG_W
  if (!w) return false
  if (!w.insideIsland(rrpgStarterIsland(), x, z)) return false
  var h = rrpgHeightAt(x, z)
  if (h < 64) return false
  if (w.starterRoadDistance(x, z) <= (clear || 2.2)) return false
  if (w.starterPondE(x, z) < 1.35) return false
  if (w.starterStreamDistance(x, z) < 3.2) return false
  var dxv = x - RRPG_VILLAGE_X, dzv = z - RRPG_VILLAGE_Z
  if (dxv * dxv + dzv * dzv <= 16.5 * 16.5) return false
  if (rrpgInCampCell(x, z)) return false
  if (!rrpgReservedFree(x, z, 0)) return false
  return true
}

function rrpgPlantableCell(x, z) {
  var w = RRPG_W
  if (!w) return false
  if (!w.insideIsland(rrpgStarterIsland(), x, z)) return false
  var h = rrpgHeightAt(x, z)
  if (h < 64) return false
  if (w.starterRoadDistance(x, z) <= 1.2) return false
  if (w.starterStreamDistance(x, z) <= 2.6) return false
  if (w.starterPondE(x, z) <= 1.05) return false
  if (rrpgInCampCell(x, z)) return false
  var dxv = x - RRPG_VILLAGE_X, dzv = z - RRPG_VILLAGE_Z
  if (dxv * dxv + dzv * dzv <= 15 * 15) return false
  var s = rrpgSurfaceId(x, z, h)
  return s === 'minecraft:grass_block' || s === 'minecraft:podzol' || s === 'minecraft:moss_block'
}

function rrpgRnd() {
  RRPG_RNG_STATE = (RRPG_RNG_STATE + 0x6D2B79F5) | 0
  var n = RRPG_RNG_STATE
  n = Math.imul(n ^ (n >>> 15), n | 1)
  n ^= n + Math.imul(n ^ (n >>> 7), n | 61)
  return ((n ^ (n >>> 14)) >>> 0) / 4294967296
}

// ── 나무 ──────────────────────────────────────────────────────
function rrpgTrunkColumn(level, x, z, h, topY, id) {
  for (var y = h + 1; y <= topY; y++) rrpgPlaceId(level, x, y, z, id)
}

function rrpgLeafLayer(level, cx, cz, y, radius, leafId, mode, holeRate) {
  for (var dx = -radius; dx <= radius; dx++) {
    for (var dz = -radius; dz <= radius; dz++) {
      if (dx === 0 && dz === 0) continue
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

function rrpgTreeCherry(level, x, z, h, trunkH) {
  var topY = h + trunkH
  rrpgTrunkColumn(level, x, z, h, topY, 'minecraft:cherry_log')
  rrpgLeafLayer(level, x, z, topY - 1, 2, 'minecraft:cherry_leaves', 'round', 0.16)
  rrpgLeafLayer(level, x, z, topY, 2, 'minecraft:cherry_leaves', 'round', 0.12)
  rrpgLeafLayer(level, x, z, topY + 1, 1, 'minecraft:cherry_leaves', 'cross', 0)
  rrpgPlaceId(level, x, topY + 2, z, 'minecraft:cherry_leaves')
  if (rrpgHash2(x + 3, z + 7) < 0.5) rrpgPlaceId(level, x + 1, topY + 2, z, 'minecraft:cherry_leaves')
}

function rrpgTreeBigOak(level, x, z, h, trunkH) {
  rrpgBigTree(level, x, z, h, trunkH, 'minecraft:oak_log', 'minecraft:oak_leaves')
}

// 굵은 2x2 원목 큰 나무 (참나무·어두운 참나무 공용) — 잎은 원목 기둥 4칸까지 맨해튼 거리 6 이내
function rrpgBigTree(level, x, z, h, trunkH, logId, leafId) {
  var h1 = rrpgHeightAt(x, z)
  var h2 = rrpgHeightAt(x + 1, z)
  var h3 = rrpgHeightAt(x, z + 1)
  var h4 = rrpgHeightAt(x + 1, z + 1)
  var baseY = Math.max(Math.max(h1, h2), Math.max(h3, h4))
  var topY = baseY + trunkH
  rrpgTrunkColumn(level, x, z, h1, topY, logId)
  rrpgTrunkColumn(level, x + 1, z, h2, topY, logId)
  rrpgTrunkColumn(level, x, z + 1, h3, topY, logId)
  rrpgTrunkColumn(level, x + 1, z + 1, h4, topY, logId)
  if (rrpgHeightAt(x - 1, z) >= 64) rrpgPlaceId(level, x - 1, rrpgHeightAt(x - 1, z) + 1, z, logId)
  if (rrpgHeightAt(x + 1, z + 2) >= 64) rrpgPlaceId(level, x + 1, rrpgHeightAt(x + 1, z + 2) + 1, z + 2, logId)
  rrpgBigOakLayer(level, x, z, topY - 2, topY, 4, leafId, 0.15)
  rrpgBigOakLayer(level, x, z, topY - 1, topY, 4, leafId, 0.12)
  rrpgBigOakLayer(level, x, z, topY, topY, 4, leafId, 0.10)
  rrpgBigOakLayer(level, x, z, topY + 1, topY, 3, leafId, 0.12)
  rrpgBigOakLayer(level, x, z, topY + 2, topY, 2, leafId, 0.10)
  rrpgBigOakLayer(level, x, z, topY + 3, topY, 1, leafId, 0)
  rrpgPlaceId(level, x, topY + 4, z, leafId)
}

function rrpgBigOakLayer(level, x, z, y, topY, radius, leafId, holeRate) {
  var dy = Math.abs(y - topY)
  for (var dx = -radius; dx <= radius; dx++) {
    for (var dz = -radius; dz <= radius; dz++) {
      if (dx >= 0 && dx <= 1 && dz >= 0 && dz <= 1) continue
      if (dx * dx + dz * dz > radius * radius + 1) continue
      var adx = dx < 0 ? -dx : (dx > 1 ? dx - 1 : 0)
      var adz = dz < 0 ? -dz : (dz > 1 ? dz - 1 : 0)
      if (adx + adz + dy > 6) continue
      if (holeRate > 0 && rrpgHash3(x + dx, y, z + dz) < holeRate) continue
      rrpgPlaceId(level, x + dx, y, z + dz, leafId)
    }
  }
}

function rrpgTreeSpruce(level, x, z, h, trunkH) {
  var topY = h + trunkH
  rrpgTrunkColumn(level, x, z, h, topY, 'minecraft:spruce_log')
  rrpgPlaceId(level, x, topY + 1, z, 'minecraft:spruce_leaves')
  rrpgLeafLayer(level, x, z, topY, 1, 'minecraft:spruce_leaves', 'cross', 0)
  rrpgLeafLayer(level, x, z, topY - 1, 1, 'minecraft:spruce_leaves', 'cross', 0)
  rrpgLeafLayer(level, x, z, topY - 2, 2, 'minecraft:spruce_leaves', 'sum', 0.08)
  rrpgLeafLayer(level, x, z, topY - 3, 1, 'minecraft:spruce_leaves', 'cross', 0)
  rrpgLeafLayer(level, x, z, topY - 4, 2, 'minecraft:spruce_leaves', 'sum', 0.05)
  rrpgLeafLayer(level, x, z, topY - 5, 1, 'minecraft:spruce_leaves', 'sum', 0)
}

function rrpgTreeDead(level, x, z, h, trunkH) {
  var topY = h + trunkH
  rrpgTrunkColumn(level, x, z, h, topY, 'minecraft:spruce_log')
  rrpgPlace(level, x + 1, topY - 1, z, 'minecraft:spruce_log[axis=x]')
  if (rrpgHash2(x + 5, z + 3) < 0.7) rrpgPlace(level, x + 2, topY - 1, z, 'minecraft:spruce_log[axis=x]')
  rrpgPlace(level, x, topY - 2, z - 1, 'minecraft:spruce_log[axis=z]')
  if (rrpgHash2(x - 7, z + 1) < 0.6) rrpgPlace(level, x, topY - 2, z - 2, 'minecraft:spruce_log[axis=z]')
  rrpgPlaceId(level, x - 1, topY, z, 'minecraft:spruce_leaves')
  if (rrpgHash2(x + 2, z + 9) < 0.6) rrpgPlaceId(level, x, topY, z + 1, 'minecraft:spruce_leaves')
}

// ── 바위 · 잔해 ───────────────────────────────────────────────
function rrpgBoulder(level, x, z, matA, matB, matC) {
  var pattern = [[0, 0, 2], [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 2], [1, 1, 1], [-1, -1, 1]]
  for (var i = 0; i < pattern.length; i++) {
    var bx = x + pattern[i][0], bz = z + pattern[i][1]
    var gh = rrpgHeightAt(bx, bz)
    if (gh < 64) continue
    if (rrpgOnRoadCell(bx, bz) || rrpgInCampCell(bx, bz)) continue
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
    if (rrpgOnRoadCell(lx, lz) || rrpgInCampCell(lx, lz)) continue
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
    if (rrpgOnRoadCell(bx, bz) || rrpgInCampCell(bx, bz)) continue
    rrpgPlaceId(level, bx, gh + 1, bz, mats[Math.floor(rrpgHash2(bx, bz) * mats.length)])
  }
}

function rrpgBuildZone2Ruin(level, x, z, variant) {
  if (variant === 0) {
    var h = rrpgHeightAt(x, z)
    rrpgPlaceId(level, x, h + 1, z, 'minecraft:stone_bricks')
    rrpgPlaceId(level, x, h + 2, z, 'minecraft:mossy_stone_bricks')
    rrpgPlaceId(level, x, h + 3, z, 'minecraft:chiseled_stone_bricks')
    if (rrpgHeightAt(x + 1, z) >= 64) rrpgPlaceId(level, x + 1, rrpgHeightAt(x + 1, z) + 1, z, 'minecraft:mossy_cobblestone')
    return
  }
  if (variant === 1) {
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
  rrpgPlaceId(level, cx, baseY + 2, cz, 'minecraft:chiseled_deepslate')
  rrpgPlaceId(level, cx, baseY + 3, cz, 'minecraft:obsidian')
  rrpgPlaceId(level, cx + 1, baseY + 2, cz + 1, 'minecraft:obsidian')
  rrpgPlaceId(level, cx - 1, baseY + 2, cz - 1, 'minecraft:obsidian')
  var corners = [[-2, -2], [2, -2], [-2, 2], [2, 2]]
  for (var i = 0; i < corners.length; i++) {
    var px = cx + corners[i][0], pz = cz + corners[i][1]
    rrpgPlaceId(level, px, baseY + 2, pz, 'minecraft:deepslate_bricks')
    rrpgPlaceId(level, px, baseY + 3, pz, 'minecraft:cracked_deepslate_bricks')
    rrpgPlaceId(level, px, baseY + 4, pz, 'minecraft:chiseled_deepslate')
    rrpgPlaceId(level, px, baseY + 5, pz, 'minecraft:soul_lantern')
  }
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
  var corners = [[-2, -2], [2, -2], [-2, 2], [2, 2]]
  for (var i = 0; i < corners.length; i++) {
    var px = cx + corners[i][0], pz = cz + corners[i][1]
    rrpgPlaceId(level, px, baseY + 2, pz, 'minecraft:deepslate_bricks')
    rrpgPlaceId(level, px, baseY + 3, pz, 'minecraft:cracked_deepslate_bricks')
    rrpgPlaceId(level, px, baseY + 4, pz, 'minecraft:deepslate_bricks')
    rrpgPlaceId(level, px, baseY + 5, pz, 'minecraft:chiseled_deepslate')
  }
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
  rrpgPlaceId(level, cx, baseY + 2, cz, 'minecraft:polished_deepslate')
  rrpgPlaceId(level, cx, baseY + 3, cz, 'minecraft:soul_lantern')
}

// ── 보스 투기장 (반경 9 심층암 원형 제단) ──────────────────────
function rrpgBossFloorId(dx, dz, r) {
  if (r > 8.3) return rrpgHash2(dx + 91, dz - 37) < 0.5 ? 'minecraft:cracked_deepslate_bricks' : 'minecraft:mossy_cobblestone'
  if (r > 6.3) {
    var h = rrpgHash2(dx + 51, dz + 13)
    if (h < 0.55) return 'minecraft:deepslate_bricks'
    if (h < 0.8) return 'minecraft:cracked_deepslate_bricks'
    return 'minecraft:deepslate_tiles'
  }
  return rrpgHash2(dx + 7, dz - 19) < 0.5 ? 'minecraft:deepslate_tiles' : 'minecraft:polished_deepslate'
}

function rrpgBuildBossArena(level, cx, cz) {
  var rad = 9
  var baseY = rrpgFootprintBaseY(cx, cz, rad)
  var dx, dz
  for (dx = -rad; dx <= rad; dx++) {
    for (dz = -rad; dz <= rad; dz++) {
      var r = Math.sqrt(dx * dx + dz * dz)
      if (r > rad + 0.4) continue
      var x = cx + dx, z = cz + dz
      var gh = rrpgHeightAt(x, z)
      rrpgPlaceFoundation(level, x, z, gh, baseY, 'minecraft:cobbled_deepslate')
      rrpgPlaceId(level, x, baseY + 1, z, rrpgBossFloorId(dx, dz, r))
    }
  }
  // 중앙 3x3 제단
  for (dx = -1; dx <= 1; dx++) {
    for (dz = -1; dz <= 1; dz++) {
      if (dx === 0 && dz === 0) continue
      var corner = Math.abs(dx) === 1 && Math.abs(dz) === 1
      rrpgPlaceId(level, cx + dx, baseY + 2, cz + dz, corner ? 'minecraft:polished_deepslate' : 'minecraft:chiseled_deepslate')
    }
  }
  rrpgPlaceId(level, cx, baseY + 2, cz, 'minecraft:chiseled_deepslate')
  rrpgPlaceId(level, cx, baseY + 3, cz, 'minecraft:obsidian')
  // 네 모서리 기둥 + 영혼 랜턴
  var corners = [[-6, -6], [6, -6], [-6, 6], [6, 6]]
  var pils = ['minecraft:deepslate_bricks', 'minecraft:cracked_deepslate_bricks', 'minecraft:deepslate_tiles', 'minecraft:chiseled_deepslate']
  for (var i = 0; i < corners.length; i++) {
    var px = cx + corners[i][0], pz = cz + corners[i][1]
    for (var k = 0; k < 4; k++) rrpgPlaceId(level, px, baseY + 2 + k, pz, pils[k])
    rrpgPlaceId(level, px, baseY + 6, pz, 'minecraft:soul_lantern')
  }
  // 입구 표석 (접근로 쪽 — 북서쪽)
  var ex = cx - 7, ez = cz + 7
  var eh = rrpgHeightAt(ex, ez)
  rrpgPlaceFoundation(level, ex, ez, eh, baseY, 'minecraft.cobbled_deepslate'.replace('.', ':'))
  rrpgPlaceId(level, ex, baseY + 2, ez, 'minecraft:polished_deepslate')
  rrpgPlaceId(level, ex, baseY + 3, ez, 'minecraft:soul_lantern')
}

// ── 나무 다리 (연못1 · 개울) ───────────────────────────────────
function rrpgBuildPond1Bridge(level) {
  var z, x
  for (x = -124; x <= -100; x++) {
    var hMid = rrpgHeightAt(x, 105)
    if (hMid > 64) continue
    for (z = 104; z <= 106; z++) {
      var edge = (z === 104 || z === 106)
      var id = edge ? 'minecraft:oak_planks' : ((x % 2 === 0) ? 'minecraft:spruce_planks' : 'minecraft:oak_planks')
      rrpgPlaceId(level, x, 64, z, id)
      if (edge && x >= -122 && x <= -101) rrpgPlaceId(level, x, 65, z, 'minecraft:oak_fence')
    }
  }
  var sups = [[-119, 104], [-119, 106], [-112, 104], [-112, 106], [-106, 104], [-106, 106]]
  for (var i = 0; i < sups.length; i++) {
    if (rrpgHeightAt(sups[i][0], sups[i][1]) < 64) rrpgPlaceId(level, sups[i][0], 63, sups[i][1], 'minecraft:oak_log')
  }
}

function rrpgBuildStreamBridge(level) {
  var z, x
  for (z = 64; z <= 81; z++) {
    var xmin = 999, xmax = -999
    for (x = -46; x <= -30; x++) {
      if (rrpgHeightAt(x, z) < 64) {
        if (x < xmin) xmin = x
        if (x > xmax) xmax = x
      }
    }
    if (xmin > xmax) continue
    for (x = xmin; x <= xmax; x++) {
      rrpgPlaceId(level, x, 64, z, (x % 2 === 0) ? 'minecraft:spruce_planks' : 'minecraft:oak_planks')
      if ((x === xmin || x === xmax) && rrpgHeightAt(x, z) < 64) rrpgPlaceId(level, x, 65, z, 'minecraft:oak_fence')
    }
  }
}

// ══════════════════════════════════════════════════════════════
// 6) 분할 생성기 — 스테이지별로 나눠 ServerEvents.tick 에서 조금씩 짓는다
// ══════════════════════════════════════════════════════════════
function rrpgClearOldCoreCmds() {
  var cmds = []
  for (var z = -100; z <= 100; z += 2) {
    cmds.push('fill -100 40 ' + z + ' 100 95 ' + (z + 1) + ' minecraft:air')
  }
  return cmds
}

function rrpgFullClearCmds() {
  // x -360..372 (130칸 × 6줄) · y 38..96 (59) · z -325..355 (4줄) = 30,680블록 ≤ 32,768
  var cmds = []
  var xs = [-360, -230, -100, 30, 160, 290]
  var xe = [-231, -101, 29, 159, 289, 372]
  for (var xi = 0; xi < xs.length; xi++) {
    for (var z = -325; z <= 355; z += 4) {
      var z1 = Math.min(355, z + 3)
      cmds.push('fill ' + xs[xi] + ' 38 ' + z + ' ' + xe[xi] + ' 96 ' + z1 + ' minecraft:air')
    }
  }
  return cmds
}

function rrpgForceloadAll(server, add) {
  // 49청크 × 5청크 = 245 (한도 256 이하) 밴드 10개로 전체 섬 영역을 잠근다
  var tag = add ? 'add' : 'remove'
  for (var i = 0; i < 10; i++) {
    var z0 = -384 + i * 80
    var z1 = z0 + 79
    rrpgCmd(server, 'forceload ' + tag + ' -384 ' + z0 + ' 384 ' + z1)
  }
}

function rrpgBuildColumn(level, starter, x, z) {
  var h = rrpgHeightAt(x, z)
  var surf = rrpgSurfaceId(x, z, h)
  var zone = rrpgZoneOf(x, z)
  var w = RRPG_W
  var isl = (w && w.starterIsletAt) ? w.starterIsletAt(x, z) : null
  var rr, r, sr
  if (isl) {
    rr = isl.d / isl.rr
  } else {
    r = Math.sqrt(x * x + z * z)
    sr = w.shapeRadius(starter, x, z)
    rr = r / sr
  }
  if (!isl && h < 64) {
    rrpgPlaceId(level, x, h, z, surf)
    if (h === 62) rrpgPlaceId(level, x, 63, z, 'minecraft:water')
    rrpgPlaceId(level, x, h - 1, z, rrpgSoilId(surf))
    rrpgPlaceId(level, x, h - 2, z, 'minecraft:stone')
    return
  }
  rrpgPlaceId(level, x, h, z, surf)
  var soil = rrpgSoilId(surf)
  rrpgPlaceId(level, x, h - 1, z, soil)
  if (h - 2 >= 40) rrpgPlaceId(level, x, h - 2, z, soil)
  var thick = 2.4 + 3.0 * Math.pow(1 - rr, 1.2)
    + 0.9 * Math.sin(x * 0.19 + z * 0.07) * Math.cos(z * 0.16 - 0.5)
    + 0.5 * Math.sin(x * 0.41 + 0.3)
  if (!isl) {
    var spike = Math.sin(x * 0.53 + 0.3) * Math.sin(z * 0.47 + 1.1)
    if (spike > 0.8) thick += (spike - 0.8) * 9
  }
  var depth = Math.round(thick)
  if (depth < 2) depth = 2
  var yb = h - depth + 1
  if (yb < 40) yb = 40
  for (var y = h - 3; y >= yb; y--) {
    rrpgPlaceId(level, x, y, z, rrpgDeepId(x, y, z, zone, yb, isl !== null))
  }
  if (x === RRPG_VILLAGE_X && z === RRPG_VILLAGE_Z) rrpgPlaceId(level, x, 53, z, 'minecraft:bedrock')
}

function rrpgBuildWaitingPlatform(level) {
  var vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z, y = 120
  var dx, dz
  for (dx = -3; dx <= 3; dx++) {
    for (dz = -3; dz <= 3; dz++) rrpgPlaceId(level, vx + dx, y, vz + dz, 'minecraft:stone_bricks')
  }
  rrpgPlaceId(level, vx, y + 1, vz, 'minecraft:lantern')
}

function rrpgGetPlayers(server) {
  var list = []
  if (!server) return list
  try { rrpgCollectInto(server.getPlayers(), list) } catch (e0) {}
  if (list.length === 0) { try { rrpgCollectInto(server.mcPlayers, list) } catch (e1) {} }
  return list
}

function rrpgMoveRrpgPlayersToVillage(server) {
  var list = rrpgGetPlayers(server)
  for (var i = 0; i < list.length; i++) {
    var p = list[i]
    if (!p) continue
    if (!isRrpgDimension(p)) continue
    var name = rrpgPlayerName(p)
    try {
      server.runCommandSilent('execute in ' + RRPG_DIM + ' run tp ' + name + ' ' +
        rrpgFormatCoord(RRPG_VILLAGE_X + 0.5) + ' ' + (RRPG_TOP_Y + 1) + ' ' + rrpgFormatCoord(RRPG_VILLAGE_Z + 0.5) + ' 0 0')
    } catch (e2) {}
    delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
  }
}

function rrpgMoveRrpgPlayersToWait(job) {
  var server = job.server
  var list = rrpgGetPlayers(server)
  for (var i = 0; i < list.length; i++) {
    var p = list[i]
    if (!p) continue
    if (!isRrpgDimension(p)) continue
    var name = rrpgPlayerName(p)
    try {
      server.runCommandSilent('execute in ' + RRPG_DIM + ' run tp ' + name + ' ' +
        rrpgFormatCoord(RRPG_VILLAGE_X + 0.5) + ' ' + (job.waitY + 1) + ' ' + rrpgFormatCoord(RRPG_VILLAGE_Z + 0.5) + ' 0 0')
      p.tell('§e[RRPG] 시작 섬을 새로 만드는 중이에요. 완성될 때까지 대기 발판에서 잠시 기다려 주세요.')
    } catch (e2) {}
    delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
  }
}

function rrpgMoveWaitPlayersToVillage(job) {
  var server = job.server
  var list = rrpgGetPlayers(server)
  var moved = 0
  for (var i = 0; i < list.length; i++) {
    var p = list[i]
    if (!p) continue
    if (!isRrpgDimension(p)) continue
    var py = Number(p.y)
    if (isFinite(py) && py < 110) continue
    var name = rrpgPlayerName(p)
    try {
      server.runCommandSilent('execute in ' + RRPG_DIM + ' run tp ' + name + ' ' +
        rrpgFormatCoord(RRPG_VILLAGE_X + 0.5) + ' ' + (RRPG_TOP_Y + 1) + ' ' + rrpgFormatCoord(RRPG_VILLAGE_Z + 0.5) + ' 0 0')
      p.tell('§a[RRPG] 시작 섬 생성이 끝났어요! 모험가 광장으로 이동했어요.')
      moved++
    } catch (e2) {}
    delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
  }
  return moved
}

function rrpgNotifyRrpgPlayers(server, text) {
  var list = rrpgGetPlayers(server)
  for (var i = 0; i < list.length; i++) {
    var p = list[i]
    if (!p) continue
    if (!isRrpgDimension(p)) continue
    rrpgActionBar(p, '§e' + text)
  }
}

function rrpgStartBuild(server, force) {
  if (!server) return false
  if (!RRPG_W) { console.error('[RRPG] 공용 설정(RRPG_World_Shared_v1.js) 없이는 시작 섬을 만들 수 없어요.'); return false }
  if (RRPG_JOB) return false
  var level = null
  try { level = server.getLevel(RRPG_DIM) } catch (eL) { level = null }
  if (!level) {
    console.error('[RRPG] 차원 레벨을 찾지 못했습니다: ' + RRPG_DIM)
    return false
  }
  var v4 = false, v3 = false
  try { v4 = String(server.persistentData.getString(RRPG_BUILT_KEY) || '') === '1' } catch (e1) {}
  try { v3 = String(server.persistentData.getString(RRPG_LEGACY_BUILT_KEY) || '') === '1' } catch (e2) {}
  var fullClear = !!force && v4
  RRPG_BUILD_ERRORS = 0
  RRPG_PLACED_COUNT = 0
  RRPG_CMD_COUNT = 0
  RRPG_STATES = {}
  RRPG_RNG_STATE = 20261220
  RRPG_RESERVED = []
  rrpgResetReserved()
  var job = {
    server: server, level: level, force: !!force, v4: v4, v3: v3,
    fullClear: fullClear, stage: 'init', startedAt: Date.now(),
    x: 0, z: 0, cmdIdx: 0, taskIdx: 0, tasks: [],
    villageReady: false, waiting: false, waitY: 120,
    progress: 0, lastLogPct: -1, lastNotifyPct: -1,
    clearCmds: [], vfIx: -14, vfIz: -14,
    terrZ: -RRPG_SCAN_R, terrX: -RRPG_SCAN_R,
    scatter: null, plant: null,
    forceloadOn: false
  }
  RRPG_JOB = job
  var how = fullClear ? '전체 재생성' : (v3 ? '구버전(v3) 섬 → v4 대개편' : '새 시작 섬 생성')
  console.info('[RRPG] 시작 섬 생성 작업 시작 — ' + how + ' · 반경 ' + RRPG_RADIUS + ' · 틱당 예산 ' + RRPG_TICK_BUDGET_MS + 'ms/' + RRPG_MAX_OPS_PER_TICK + '블록')
  return true
}

function rrpgJobProgressPct(job) {
  var st = job.stage
  var pct = 0
  var i, sum, tot
  if (st === 'init') pct = 0
  else if (st === 'forceload') pct = 1
  else if (st === 'village_early') {
    var vfDone = (job.vfIx + 14) * 29 + (job.vfIz + 14)
    pct = 1 + Math.floor(2 * Math.max(0, Math.min(1, vfDone / 841)))
  }
  else if (st === 'clear') {
    var cl = job.clearCmds.length || 1
    pct = 3 + Math.floor(4 * Math.min(1, job.cmdIdx / cl))
  }
  else if (st === 'terrain') {
    var doneRows = job.terrZ + RRPG_SCAN_R
    pct = 7 + Math.floor(72 * Math.max(0, Math.min(1, doneRows / (RRPG_SCAN_R * 2 + 1))))
  }
  else if (st === 'tasks') {
    var tl = job.tasks.length || 1
    pct = 79 + Math.floor(8 * Math.min(1, job.taskIdx / tl))
  }
  else if (st === 'scatter') {
    var tgs = [0, 45, 105, 105, 42]
    tot = 297
    sum = 0
    if (job.scatter) {
      for (i = 1; i < job.scatter.zone && i <= 4; i++) sum += tgs[i]
      if (job.scatter.zone <= 4) sum += Math.min(tgs[job.scatter.zone], job.scatter.placed)
    }
    pct = 87 + Math.floor(10 * Math.max(0, Math.min(1, sum / tot)))
  }
  else if (st === 'plants') {
    var ptgs = [0, 700, 450, 320, 160]
    tot = 1630
    sum = 0
    if (job.plant) {
      for (i = 1; i < job.plant.zone && i <= 4; i++) sum += ptgs[i]
      if (job.plant.zone <= 4) sum += Math.min(ptgs[job.plant.zone], job.plant.placed)
    }
    pct = 97 + Math.floor(2 * Math.max(0, Math.min(1, sum / tot)))
  }
  else pct = 100
  return pct
}

function rrpgJobTickProgress(job) {
  var pct = rrpgJobProgressPct(job)
  job.progress = pct
  if (pct >= job.lastLogPct + 10) {
    job.lastLogPct = pct - (pct % 10)
    console.info('[RRPG] 시작 섬 생성 진행 ' + pct + '% — 단계 ' + job.stage + ' · 배치 ' + RRPG_PLACED_COUNT + ' · 명령 ' + RRPG_CMD_COUNT)
  }
  if (pct >= 20 && pct <= 90 && pct >= job.lastNotifyPct + 25) {
    job.lastNotifyPct = pct - (pct % 25)
    rrpgNotifyRrpgPlayers(job.server, '🏗 [RRPG] 시작 섬 생성 중... ' + pct + '% — 모험가 광장에서 잠시 기다려 주세요')
  }
}

function rrpgBuildTick(server) {
  var job = RRPG_JOB
  if (!job) return
  if (!server) server = job.server
  if (!server) { RRPG_JOB = null; return }
  var deadline = Date.now() + RRPG_TICK_BUDGET_MS
  var startPlaced = RRPG_PLACED_COUNT
  try {
    var guard = 0
    while (guard < 5000 && RRPG_JOB === job) {
      guard++
      var st = job.stage
      if (st === 'done') break
      if (st === 'init') {
        rrpgJobInit(job)
        rrpgJobTickProgress(job)
        continue
      }
      if (st === 'forceload') {
        rrpgJobForceload(job)
        rrpgJobTickProgress(job)
        continue
      }
      if (st === 'village_early') {
        var ve = rrpgJobVillageEarly(job, deadline, startPlaced)
        rrpgJobTickProgress(job)
        if (!ve) break
        continue
      }
      if (st === 'clear') {
        var cl = rrpgJobClear(job, deadline)
        rrpgJobTickProgress(job)
        if (!cl) break
        continue
      }
      if (st === 'terrain') {
        var te = rrpgJobTerrain(job, deadline, startPlaced)
        rrpgJobTickProgress(job)
        if (!te) break
        continue
      }
      if (st === 'tasks') {
        var tk = rrpgJobTasks(job, deadline, startPlaced)
        rrpgJobTickProgress(job)
        if (!tk) break
        continue
      }
      if (st === 'scatter') {
        var sc = rrpgJobScatter(job, deadline, startPlaced)
        rrpgJobTickProgress(job)
        if (!sc) break
        continue
      }
      if (st === 'plants') {
        var pl = rrpgJobPlants(job, deadline, startPlaced)
        rrpgJobTickProgress(job)
        if (!pl) break
        continue
      }
      if (st === 'finish') {
        rrpgJobFinish(job)
        break
      }
      console.error('[RRPG] 알 수 없는 생성 단계: ' + st)
      RRPG_JOB = null
      break
    }
  } catch (eTick) {
    console.error('[RRPG] 생성 틱 오류 (' + job.stage + '): ' + eTick)
    try { RRPG_JOB = null } catch (e2) {}
  }
}

function rrpgJobInit(job) {
  if (job.fullClear) {
    rrpgBuildWaitingPlatform(job.level)
    rrpgMoveRrpgPlayersToWait(job)
    job.waiting = true
    job.clearCmds = rrpgFullClearCmds()
  } else {
    if (job.v3) job.clearCmds = rrpgClearOldCoreCmds()
    else job.clearCmds = []
  }
  job.stage = 'forceload'
}

function rrpgJobForceload(job) {
  rrpgForceloadAll(job.server, true)
  job.forceloadOn = true
  if (job.fullClear) {
    job.stage = 'clear'
  } else {
    job.stage = 'village_early'
  }
}

function rrpgJobVillageEarly(job, deadline, startPlaced) {
  var level = job.level
  while (job.vfIx <= 14) {
    var dx = job.vfIx, dz = job.vfIz
    if (dx * dx + dz * dz <= RRPG_SAFE_RADIUS * RRPG_SAFE_RADIUS) {
      rrpgPlaceId(level, RRPG_VILLAGE_X + dx, RRPG_TOP_Y, RRPG_VILLAGE_Z + dz, rrpgPlazaFloorId(dx, dz))
    }
    job.vfIz++
    if (job.vfIz > 14) { job.vfIz = -14; job.vfIx++ }
    if (Date.now() >= deadline || (RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) {
      if (job.vfIx > 14) break
      return false
    }
  }
  job.villageReady = true
  if (job.fullClear) {
    job.stage = 'terrain'
  } else {
    rrpgMoveRrpgPlayersToVillage(job.server)
    job.stage = job.clearCmds.length > 0 ? 'clear' : 'terrain'
  }
  return true
}

function rrpgJobClear(job, deadline) {
  var cmds = job.clearCmds
  while (job.cmdIdx < cmds.length) {
    rrpgCmd(job.server, cmds[job.cmdIdx])
    job.cmdIdx++
    if (Date.now() >= deadline) break
  }
  if (job.cmdIdx < cmds.length) return false
  if (job.fullClear) {
    if (!job.villageReady) {
      job.vfIx = -14
      job.vfIz = -14
      job.stage = 'village_early'
    } else {
      job.stage = 'terrain'
    }
  } else {
    job.stage = 'terrain'
  }
  return true
}

function rrpgJobTerrain(job, deadline, startPlaced) {
  var level = job.level
  var starter = rrpgStarterIsland()
  var w = RRPG_W
  var colCount = 0
  while (job.terrZ <= RRPG_SCAN_R) {
    var x = job.terrX, z = job.terrZ
    if (w.insideIsland(starter, x, z)) rrpgBuildColumn(level, starter, x, z)
    job.terrX++
    if (job.terrX > RRPG_SCAN_R) {
      job.terrX = -RRPG_SCAN_R
      job.terrZ++
      colCount = 0
    }
    colCount++
    if ((RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) return false
    if ((colCount & 31) === 0 && Date.now() >= deadline) return false
  }
  job.stage = 'tasks'
  return true
}

function rrpgBuildTaskList(job) {
  job.tasks = [
    { kind: 'village_fountain' },
    { kind: 'village_posts' },
    { kind: 'village_arch', dir: 'north' },
    { kind: 'village_arch', dir: 'east' },
    { kind: 'village_arch', dir: 'south' },
    { kind: 'village_arch', dir: 'west' },
    { kind: 'camp' },
    { kind: 'pond_decor' },
    { kind: 'bridge_pond1' },
    { kind: 'bridge_stream' },
    { kind: 'gate', idx: 0 },
    { kind: 'gate', idx: 1 },
    { kind: 'gate', idx: 2 },
    { kind: 'road_lanterns' },
    { kind: 'hunt', idx: 1 },
    { kind: 'hunt', idx: 2 },
    { kind: 'hunt', idx: 3 },
    { kind: 'hunt', idx: 4 },
    { kind: 'hunt', idx: 5 },
    { kind: 'hunt', idx: 6 },
    { kind: 'hunt', idx: 7 },
    { kind: 'boss' },
    { kind: 'islet_decor' }
  ]
}

function rrpgJobTasks(job, deadline, startPlaced) {
  if (job.tasks.length === 0) rrpgBuildTaskList(job)
  while (job.taskIdx < job.tasks.length) {
    if (Date.now() >= deadline || (RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) return false
    var task = job.tasks[job.taskIdx]
    job.taskIdx++
    try { rrpgRunTask(job, task) } catch (eT) { console.error('[RRPG] 작업 오류 ' + task.kind + ': ' + eT) }
  }
  job.stage = 'scatter'
  return true
}

function rrpgRunTask(job, task) {
  var level = job.level
  var server = job.server
  var k = task.kind
  if (k === 'village_fountain') { rrpgTaskVillageFountain(level); return }
  if (k === 'village_posts') { rrpgTaskVillagePosts(level); return }
  if (k === 'village_arch') { rrpgTaskVillageArch(level, server, task.dir); return }
  if (k === 'camp') { rrpgTaskCamp(level); return }
  if (k === 'pond_decor') { rrpgTaskPondDecor(level); return }
  if (k === 'bridge_pond1') { rrpgBuildPond1Bridge(level); return }
  if (k === 'bridge_stream') { rrpgBuildStreamBridge(level); return }
  if (k === 'gate') { rrpgTaskGate(level, server, task.idx); return }
  if (k === 'road_lanterns') { rrpgTaskRoadLanterns(level); return }
  if (k === 'hunt') { rrpgTaskHunt(level, task.idx); return }
  if (k === 'boss') { rrpgTaskBoss(level); return }
  if (k === 'islet_decor') { rrpgTaskIsletDecor(level); return }
}

// ── 작업: 광장 분수 · 랜턴 기둥 ──────────────────────────────
function rrpgTaskVillageFountain(level) {
  var top = RRPG_TOP_Y, vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var dx, dz
  for (dx = -2; dx <= 2; dx++) {
    for (dz = -2; dz <= 2; dz++) {
      if (dx === 0 && dz === 0) continue
      if (Math.abs(dx) === 2 || Math.abs(dz) === 2) {
        var corner = (Math.abs(dx) === 2 && Math.abs(dz) === 2)
        rrpgPlaceId(level, vx + dx, top + 1, vz + dz, corner ? 'minecraft:chiseled_stone_bricks' : 'minecraft:stone_bricks')
      } else {
        rrpgPlaceId(level, vx + dx, top + 1, vz + dz, 'minecraft:water')
      }
    }
  }
  rrpgPlaceId(level, vx, top + 1, vz, 'minecraft:polished_andesite')
  rrpgPlaceId(level, vx, top + 2, vz, 'minecraft:polished_andesite')
  rrpgPlaceId(level, vx, top + 3, vz, 'minecraft:chiseled_stone_bricks')
  rrpgPlaceId(level, vx, top + 4, vz, 'minecraft:sea_lantern')
}

function rrpgTaskVillagePosts(level) {
  var top = RRPG_TOP_Y, vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var posts = [[8, 8], [8, -8], [-8, 8], [-8, -8]]
  for (var i = 0; i < posts.length; i++) {
    var px = vx + posts[i][0], pz = vz + posts[i][1]
    rrpgPlaceId(level, px, top + 1, pz, 'minecraft:stone_bricks')
    rrpgPlaceId(level, px, top + 2, pz, 'minecraft:stone_bricks')
    rrpgPlaceId(level, px, top + 3, pz, 'minecraft:chiseled_stone_bricks')
    rrpgPlaceId(level, px, top + 4, pz, 'minecraft:lantern')
  }
}

function rrpgTaskVillageArch(level, server, dir) {
  var vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var dx = 0, dz = 0, rot = 0, l1 = '', l2 = ''
  if (dir === 'north') { dx = 0; dz = -1; rot = 0; l1 = '북쪽 · 평원 초원'; l2 = '1구간 Lv.1~4' }
  else if (dir === 'south') { dx = 0; dz = 1; rot = 8; l1 = '남쪽 · 벚꽃 해안'; l2 = '1구간 Lv.1~4' }
  else if (dir === 'east') { dx = 1; dz = 0; rot = 12; l1 = '동쪽 · 초원 포탈'; l2 = '대륙으로 가는 길' }
  else { dx = -1; dz = 0; rot = 4; l1 = '서쪽 · 서해안 전망로'; l2 = '산책로' }
  var alongZ = dz !== 0
  var gx = vx + dx * 14, gz = vz + dz * 14
  var baseY = rrpgGateBaseY(gx, gz, alongZ)
  rrpgArchGate(level, gx, gz, alongZ, baseY, 4,
    ['minecraft:chiseled_stone_bricks', 'minecraft:stone_bricks', 'minecraft:stone_bricks', 'minecraft:mossy_stone_bricks'],
    'minecraft:stone_bricks', 'minecraft:mossy_stone_bricks')
  var sx, sz
  if (alongZ) { sx = vx + (dz < 0 ? -3 : 3); sz = vz + dz * 16 }
  else { sx = vx + dx * 16; sz = vz + (dx > 0 ? 3 : -3) }
  var sy = rrpgHeightAt(sx, sz) + 1
  rrpgPlaceSign(level, server, sx, sy, sz, 'minecraft:oak_sign[rotation=' + rot + ']', l1, l2)
}

function rrpgTaskCamp(level) {
  var top = RRPG_TOP_Y, vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var x, z
  for (x = -15; x <= -6; x++) {
    for (z = -15; z <= -6; z++) rrpgPlaceId(level, vx + x, top, vz + z, 'minecraft:coarse_dirt')
  }
  for (x = -12; x <= -10; x++) {
    for (z = -12; z <= -10; z++) rrpgPlaceId(level, vx + x, top, vz + z, 'minecraft:stone_bricks')
  }
  for (x = -14; x <= -10; x++) {
    for (z = -13; z <= -9; z++) {
      var border = (x === -14 || x === -10 || z === -13 || z === -9)
      rrpgPlaceId(level, vx + x, top + 3, vz + z, border ? 'minecraft:orange_wool' : 'minecraft:white_wool')
    }
  }
  var posts = [[-14, -13], [-10, -13], [-14, -9], [-10, -9]]
  for (var i = 0; i < posts.length; i++) {
    rrpgPlaceId(level, vx + posts[i][0], top + 1, vz + posts[i][1], 'minecraft:oak_log')
    rrpgPlaceId(level, vx + posts[i][0], top + 2, vz + posts[i][1], 'minecraft:oak_log')
  }
  rrpgPlaceId(level, vx - 12, top + 1, vz - 11, 'minecraft:campfire')
  rrpgPlace(level, vx - 14, top + 1, vz - 11, 'minecraft:oak_log[axis=z]')
  rrpgPlace(level, vx - 10, top + 1, vz - 11, 'minecraft:oak_log[axis=z]')
  rrpgPlace(level, vx - 12, top + 1, vz - 13, 'minecraft:oak_log[axis=x]')
  rrpgPlaceId(level, vx - 8, top + 1, vz - 13, 'minecraft:anvil')
  rrpgPlaceId(level, vx - 8, top + 1, vz - 12, 'minecraft:crafting_table')
  rrpgPlaceId(level, vx - 8, top + 1, vz - 11, 'minecraft:barrel')
  rrpgPlaceId(level, vx - 7, top + 1, vz - 14, 'minecraft:barrel')
  rrpgPlaceId(level, vx - 7, top + 1, vz - 9, 'minecraft:lantern')
  rrpgPlace(level, vx - 13, top + 2, vz - 10, 'minecraft:lantern[hanging=true]')
  rrpgPlace(level, vx - 11, top + 2, vz - 12, 'minecraft:lantern[hanging=true]')
}

// ── 작업: 연못 장식 (수련잎 · 사탕수수) ──────────────────────
function rrpgNearWaterCol(x, z) {
  return rrpgHeightAt(x + 1, z) === 62 || rrpgHeightAt(x - 1, z) === 62 ||
    rrpgHeightAt(x, z + 1) === 62 || rrpgHeightAt(x, z - 1) === 62
}

function rrpgTaskPondDecor(level) {
  var ps = RRPG_W.STARTER.ponds
  var i, x, z
  for (i = 0; i < ps.length; i++) {
    var p = ps[i]
    var x0 = Math.floor(p.x - p.rx - 1), x1 = Math.ceil(p.x + p.rx + 1)
    var z0 = Math.floor(p.z - p.rz - 1), z1 = Math.ceil(p.z + p.rz + 1)
    for (x = x0; x <= x1; x++) {
      for (z = z0; z <= z1; z++) {
        // 연못1 나무 다리( z 104..106 · x -124..-100 )가 덮는 칸에는 수초를 심지 않는다
        if (i === 0 && z >= 104 && z <= 106 && x >= -124 && x <= -100) continue
        var h = rrpgHeightAt(x, z)
        if (h === 62) {
          if (rrpgHash2(x + 31, z - 17) < 0.045) rrpgPlaceId(level, x, 64, z, 'minecraft:lily_pad')
        } else if (h === 63) {
          if (rrpgSurfaceId(x, z, 63) === 'minecraft:sand' && rrpgNearWaterCol(x, z) && rrpgHash2(x + 13, z + 7) < 0.06) {
            rrpgPlaceId(level, x, 64, z, 'minecraft:sugar_cane')
            rrpgPlaceId(level, x, 65, z, 'minecraft:sugar_cane')
          }
        }
      }
    }
  }
  // 개울가에도 사탕수수·수련잎 몇 개
  var st = RRPG_W.STARTER.stream
  for (i = 0; i < st.length - 1; i++) {
    var ax = st[i][0], az = st[i][1], bx = st[i + 1][0], bz = st[i + 1][1]
    var steps = Math.floor(Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az)) * 2)
    for (var s = 1; s < steps; s++) {
      var t = s / steps
      var cx = Math.round(ax + (bx - ax) * t), cz = Math.round(az + (bz - az) * t)
      for (var ox = -2; ox <= 2; ox++) {
        for (var oz = -2; oz <= 2; oz++) {
          var wx = cx + ox, wz = cz + oz
          // 개울 다리( x -46..-30 · z 64..81 )가 덮는 칸은 건너뛴다
          if (wx >= -46 && wx <= -30 && wz >= 64 && wz <= 81) continue
          var hh = rrpgHeightAt(wx, wz)
          if (hh === 63 && rrpgSurfaceId(wx, wz, 63) === 'minecraft:sand' && rrpgNearWaterCol(wx, wz) && rrpgHash2(wx + 23, wz - 11) < 0.035) {
            rrpgPlaceId(level, wx, 64, wz, 'minecraft:sugar_cane')
            rrpgPlaceId(level, wx, 65, wz, 'minecraft:sugar_cane')
          } else if (hh === 62 && rrpgHash2(wx + 41, wz + 5) < 0.012) {
            rrpgPlaceId(level, wx, 64, wz, 'minecraft:lily_pad')
          }
        }
      }
    }
  }
}

// ── 작업: 구간 경계 관문 ─────────────────────────────────────
function rrpgTaskGate(level, server, idx) {
  var g = RRPG_W.STARTER.gates[idx]
  var st = RRPG_GATE_STYLES[idx]
  var baseY = rrpgGateBaseY(g.x, g.z, g.alongZ)
  rrpgArchGate(level, g.x, g.z, g.alongZ, baseY, 4, st.pillar, st.beam, st.beamEdge)
  var sg = rrpgGateSignPos(g)
  var sy = rrpgHeightAt(sg.x, sg.z) + 1
  rrpgPlaceSign(level, server, sg.x, sy, sg.z, 'minecraft:oak_sign[rotation=12]', g.title, g.sub)
  rrpgReserve(g.x, g.z, 5)
}

// ── 작업: 길가 랜턴 (구간별 기둥·등 색) ─────────────────────
function rrpgTaskRoadLanterns(level) {
  var w = RRPG_W
  var lanes = [
    { name: 'main', step: 18 },
    { name: 'hunt2', step: 18 },
    { name: 'west', step: 11 },
    { name: 'north', step: 10 },
    { name: 'pond1', step: 9 }
  ]
  var li, i, k
  for (li = 0; li < lanes.length; li++) {
    var rd = w.STARTER.roads[lanes[li].name]
    if (!rd) continue
    var pts = rd.pts
    var side = 1
    for (i = 0; i < pts.length - 1; i++) {
      var ax = pts[i][0], az = pts[i][1], bx = pts[i + 1][0], bz = pts[i + 1][1]
      var vx = bx - ax, vz = bz - az
      var len = Math.sqrt(vx * vx + vz * vz)
      if (len < 0.5) continue
      var nx = -vz / len, nz = vx / len
      var steps = Math.floor(len / lanes[li].step)
      for (k = 1; k <= steps; k++) {
        var t = (k * lanes[li].step) / len
        var px = ax + vx * t, pz = az + vz * t
        var off = 3.1 * side
        side = -side
        var lx = Math.round(px + nx * off), lz = Math.round(pz + nz * off)
        if (!w.insideIsland(rrpgStarterIsland(), lx, lz)) continue
        var h = rrpgHeightAt(lx, lz)
        if (h < 64) continue
        if (w.starterRoadDistance(lx, lz) <= 0.7) continue
        if (w.starterStreamDistance(lx, lz) <= 3.2) continue
        if (w.starterPondE(lx, lz) <= 1.3) continue
        if (rrpgInCampCell(lx, lz)) continue
        var dxv = lx - RRPG_VILLAGE_X, dzv = lz - RRPG_VILLAGE_Z
        if (dxv * dxv + dzv * dzv <= 16 * 16) continue
        if (!rrpgReservedFree(lx, lz, 1.2)) continue
        var zn = w.starterZoneOf(lx, lz)
        var postId = 'minecraft:oak_log'
        var lightId = 'minecraft:lantern'
        if (zn === 2) { postId = 'minecraft:stone_bricks'; lightId = 'minecraft:lantern' }
        else if (zn === 3) { postId = 'minecraft:spruce_log'; lightId = 'minecraft:lantern' }
        else if (zn >= 4) { postId = 'minecraft:deepslate_tiles'; lightId = 'minecraft:soul_lantern' }
        rrpgPlaceId(level, lx, h + 1, lz, postId)
        rrpgPlaceId(level, lx, h + 2, lz, lightId)
        rrpgReserve(lx, lz, 1.6)
      }
    }
  }
}

// ── 작업: 사냥터별 랜드마크 ───────────────────────────────────
function rrpgPlaceFixedTree(level, kind, x, z, trunkH) {
  if (!rrpgTreeSpotOk(x, z, 2.2)) return false
  var h = rrpgHeightAt(x, z)
  if (kind === 'cherry') rrpgTreeCherry(level, x, z, h, trunkH)
  else if (kind === 'birch') rrpgTreeBirch(level, x, z, h, trunkH)
  else if (kind === 'oak') rrpgTreeSmallOak(level, x, z, h, trunkH)
  else if (kind === 'spruce') rrpgTreeSpruce(level, x, z, h, trunkH)
  else if (kind === 'dead') rrpgTreeDead(level, x, z, h, trunkH)
  else return false
  rrpgReserve(x, z, 3)
  return true
}

function rrpgPlaceBigTreeFixed(level, kind, x, z, trunkH) {
  if (!rrpgTreeSpotOk(x, z, 3) || !rrpgTreeSpotOk(x + 1, z, 3) || !rrpgTreeSpotOk(x, z + 1, 3) || !rrpgTreeSpotOk(x + 1, z + 1, 3)) return false
  var h = rrpgHeightAt(x, z)
  if (kind === 'dark') rrpgBigTree(level, x, z, h, trunkH, 'minecraft:dark_oak_log', 'minecraft:dark_oak_leaves')
  else rrpgTreeBigOak(level, x, z, h, trunkH)
  rrpgReserve(x, z, 4.5)
  return true
}

function rrpgFlowerCluster(level, cx, cz, rad, count, flowerIds) {
  for (var t = 0; t < count; t++) {
    var ox = Math.floor(rrpgRnd() * (rad * 2 + 1)) - rad
    var oz = Math.floor(rrpgRnd() * (rad * 2 + 1)) - rad
    var fx = cx + ox, fz = cz + oz
    if (!rrpgPlantableCell(fx, fz)) continue
    rrpgPlaceId(level, fx, rrpgHeightAt(fx, fz) + 1, fz, flowerIds[Math.floor(rrpgRnd() * flowerIds.length)])
  }
}

function rrpgTaskHunt(level, idx) {
  var w = RRPG_W
  var st = rrpgStarterIsland()
  var p = w.poiById('starter:hunt' + idx)
  if (!p) return
  // KubeJS Rhino(2101.2.7)는 var 를 블록 스코프로 다룬다 — for (var i …) 뒤에 i 를 다시 쓰려면 함수 첫 블록에서 선언
  var i
  if (idx === 1) {
    // 평원 초원 — 꽃밭 + 벚꽃·참나무 + 연못 다리(별도 작업)
    var flowers1 = ['minecraft:poppy', 'minecraft:dandelion', 'minecraft:azure_bluet', 'minecraft:oxeye_daisy', 'minecraft:cornflower', 'minecraft:allium', 'minecraft:lily_of_the_valley']
    var c1 = [[-4, -8], [7, 5], [-9, 2], [4, 9], [-2, 12], [12, 2], [-13, -6], [10, -8]]
    for (i = 0; i < c1.length; i++) rrpgFlowerCluster(level, p.x + c1[i][0], p.z + c1[i][1], 2, 8, flowers1)
    var t1 = [['cherry', -138, 75, 5], ['cherry', -123, 72, 4], ['cherry', -120, 83, 5], ['cherry', -131, 69, 4], ['oak', -136, 72, 4]]
    for (i = 0; i < t1.length; i++) rrpgPlaceFixedTree(level, t1[i][0], t1[i][1], t1[i][2], t1[i][3])
    return
  }
  if (idx === 2) {
    // 벚꽃 해안 — 벚꽃 군락 + 분홍 꽃잎 + 돌 랜턴
    var t2 = [['cherry', -110, 200, 5], ['cherry', -91, 198, 5], ['cherry', -87, 208, 4], ['cherry', -112, 210, 4], ['cherry', -100, 217, 4], ['cherry', -91, 215, 5], ['cherry', -105, 194, 5]]
    for (var j = 0; j < t2.length; j++) rrpgPlaceFixedTree(level, t2[j][0], t2[j][1], t2[j][2], t2[j][3])
    for (var t = 0; t < 70; t++) {
      var ox = Math.floor(rrpgRnd() * 27) - 13
      var oz = Math.floor(rrpgRnd() * 27) - 13
      var px = p.x + ox, pz = p.z + oz
      if (!rrpgPlantableCell(px, pz)) continue
      if (rrpgHash2(px, pz) < 0.55) rrpgPlaceId(level, px, rrpgHeightAt(px, pz) + 1, pz, 'minecraft:pink_petals')
    }
    var lamps = [[-105, 200], [-95, 210]]
    for (var l = 0; l < lamps.length; l++) {
      var lx = lamps[l][0], lz = lamps[l][1]
      if (!rrpgTreeSpotOk(lx, lz, 1.5)) continue
      var lh = rrpgHeightAt(lx, lz)
      rrpgPlaceId(level, lx, lh + 1, lz, 'minecraft:stone_bricks')
      rrpgPlaceId(level, lx, lh + 2, lz, 'minecraft:stone_bricks')
      rrpgPlaceId(level, lx, lh + 3, lz, 'minecraft:chiseled_stone_bricks')
      rrpgPlaceId(level, lx, lh + 4, lz, 'minecraft:lantern')
      rrpgReserve(lx, lz, 2.5)
    }
    return
  }
  if (idx === 3) {
    // 자작나무 숲길
    var b3 = [['birch', -49, 75, 5], ['birch', -29, 78, 5], ['birch', -46, 89, 4], ['birch', -37, 93, 5], ['birch', -26, 89, 4], ['oak', -52, 67, 4], ['oak', -24, 72, 4]]
    for (var k3 = 0; k3 < b3.length; k3++) rrpgPlaceFixedTree(level, b3[k3][0], b3[k3][1], b3[k3][2], b3[k3][3])
    return
  }
  if (idx === 4) {
    // 참나무 숲과 바위 지대 — 굵은 참나무 2 + 이끼 바위 + 무너진 아치 유적
    rrpgPlaceBigTreeFixed(level, 'oak', -33, -10, 6)
    rrpgPlaceBigTreeFixed(level, 'oak', -18, 2, 7)
    rrpgBoulder(level, -33, 1, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:moss_block')
    rrpgBoulder(level, -24, -16, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:stone')
    rrpgBoulder(level, -15, 5, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:stone')
    rrpgReserve(-33, 1, 2.5); rrpgReserve(-24, -16, 2.5); rrpgReserve(-15, 5, 2.5)
    rrpgBuildZone2Ruin(level, -37, -7, 1)
    rrpgReserve(-37, -7, 4)
    rrpgFallenLog(level, -21, -14, 'x', 3)
    rrpgReserve(-21, -14, 3)
    rrpgPlaceFixedTree(level, 'oak', -16, -12, 4)
    return
  }
  if (idx === 5) {
    // 어두운 이끼 언덕 — 큰 어두운 참나무 + 가문비 + 이끼 바위 + 부러진 기둥
    rrpgPlaceBigTreeFixed(level, 'dark', 48, -41, 6)
    rrpgPlaceBigTreeFixed(level, 'dark', 63, -30, 7)
    rrpgPlaceFixedTree(level, 'spruce', 61, -44, 6)
    rrpgPlaceFixedTree(level, 'spruce', 44, -36, 6)
    rrpgBoulder(level, 64, -26, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:moss_block')
    rrpgBoulder(level, 66, -36, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:stone')
    rrpgReserve(64, -26, 2.5); rrpgReserve(66, -36, 2.5)
    var bh = rrpgHeightAt(51, -45)
    if (bh >= 64) { rrpgBrokenPillar(level, 51, -45, bh, 3); rrpgReserve(51, -45, 2) }
    return
  }
  if (idx === 6) {
    // 잿빛 바위 고지대 — 보초탑 + 바위 + 부러진 기둥 + 고목
    rrpgBuildWatchtower(level, 39, -146)
    rrpgBoulder(level, 36, -138, 'minecraft:stone', 'minecraft:cobbled_deepslate', 'minecraft:tuff')
    rrpgBoulder(level, 55, -148, 'minecraft:stone', 'minecraft:cobbled_deepslate', 'minecraft:tuff')
    rrpgReserve(36, -138, 2.5); rrpgReserve(55, -148, 2.5)
    var ph1 = rrpgHeightAt(35, -148), ph2 = rrpgHeightAt(52, -144)
    if (ph1 >= 64) { rrpgBrokenPillar(level, 35, -148, ph1, 3); rrpgReserve(35, -148, 2) }
    if (ph2 >= 64) { rrpgBrokenPillar(level, 52, -144, ph2, 2); rrpgReserve(52, -144, 2) }
    rrpgPlaceFixedTree(level, 'dead', 54, -134, 4)
    rrpgPlaceFixedTree(level, 'dead', 42, -132, 4)
    return
  }
  if (idx === 7) {
    // 고대 유적 고지대 — 심층암 유적 제단 2곳 + 부러진 기둥 + 고목
    rrpgBuildZone3Ruin(level, 154, -95)
    rrpgBuildZone3Ruin(level, 137, -97)
    rrpgReserve(154, -95, 4); rrpgReserve(137, -97, 4)
    var q1 = rrpgHeightAt(145, -91), q2 = rrpgHeightAt(142, -111)
    if (q1 >= 64) { rrpgBrokenPillar(level, 145, -91, q1, 3); rrpgReserve(145, -91, 2) }
    if (q2 >= 64) { rrpgBrokenPillar(level, 142, -111, q2, 2); rrpgReserve(142, -111, 2) }
    rrpgPlaceFixedTree(level, 'dead', 147, -113, 4)
    return
  }
}

function rrpgTaskBoss(level) {
  var p = RRPG_W.poiById('starter:boss')
  if (!p) return
  rrpgBuildBossArena(level, p.x, p.z)
  rrpgReserve(p.x, p.z, 13)
}

// ── 작업: 부속 섬 장식 ───────────────────────────────────────
function rrpgTaskIsletDecor(level) {
  var w = RRPG_W
  var lbs = w.STARTER.islets
  var i, j
  for (i = 0; i < lbs.length; i++) {
    var il = lbs[i]
    var ix = il[0], iz = il[1], ir = il[2]
    var zn = w.starterZoneOf(ix, iz)
    var nTrees = ir >= 24 ? 2 : 1
    for (j = 0; j < nTrees; j++) {
      var a = i * 1.7 + j * 2.4
      var rr0 = ir * (0.18 + 0.18 * j)
      var tx = Math.round(ix + Math.cos(a) * rr0)
      var tz = Math.round(iz + Math.sin(a) * rr0)
      var kind = 'oak'
      if (zn >= 4) kind = (j % 2 === 0) ? 'dead' : 'spruce'
      else if (zn === 3) kind = (j % 2 === 0) ? 'spruce' : 'birch'
      else if (zn === 2) kind = (j % 2 === 0) ? 'birch' : 'oak'
      else kind = (i % 2 === 0) ? 'cherry' : 'oak'
      if (rrpgTreeSpotOk(tx, tz, 1)) {
        var th = rrpgHeightAt(tx, tz)
        if (th >= 64) {
          if (kind === 'cherry') rrpgTreeCherry(level, tx, tz, th, 4)
          else if (kind === 'birch') rrpgTreeBirch(level, tx, tz, th, 4)
          else if (kind === 'oak') rrpgTreeSmallOak(level, tx, tz, th, 4)
          else if (kind === 'spruce') rrpgTreeSpruce(level, tx, tz, th, 5)
          else rrpgTreeDead(level, tx, tz, th, 3)
        }
      }
    }
    // 꽃·풀 몇 점
    for (j = 0; j < 8; j++) {
      var a2 = i * 0.9 + j * 0.8
      var rr2 = ir * (0.1 + (j % 4) * 0.14)
      var fx = Math.round(ix + Math.cos(a2) * rr2)
      var fz = Math.round(iz + Math.sin(a2) * rr2)
      if (!w.insideIsland(rrpgStarterIsland(), fx, fz)) continue
      var fh = rrpgHeightAt(fx, fz)
      if (fh < 64) continue
      var fs = rrpgSurfaceId(fx, fz, fh)
      if (fs !== 'minecraft:grass_block' && fs !== 'minecraft:podzol' && fs !== 'minecraft:moss_block') continue
      var pid = 'minecraft:short_grass'
      if (zn >= 4) pid = (j % 2 === 0) ? 'minecraft:short_grass' : 'minecraft:fern'
      else if (j === 0) pid = (j % 2 === 0) ? 'minecraft:poppy' : 'minecraft:dandelion'
      else if (j === 3) pid = 'minecraft:dandelion'
      else if (j === 5) pid = 'minecraft:azure_bluet'
      rrpgPlaceId(level, fx, fh + 1, fz, pid)
    }
  }
}

// ── 산개 장식 (구역별 나무·바위·폐허) ─────────────────────────
function rrpgScatterSpotFree(x, z, spots) {
  var w = RRPG_W
  if (rrpgInCampCell(x, z)) return false
  var dxv = x - RRPG_VILLAGE_X, dzv = z - RRPG_VILLAGE_Z
  if (dxv * dxv + dzv * dzv <= 17 * 17) return false
  var h = rrpgHeightAt(x, z)
  if (h < 64) return false
  if (w.starterRoadDistance(x, z) <= 2.6) return false
  if (w.starterStreamDistance(x, z) <= 3.4) return false
  if (w.starterPondE(x, z) <= 1.32) return false
  var r = Math.sqrt(x * x + z * z)
  var sr = w.starterShapeRadius(x, z)
  if (sr - r < 5) return false
  if (!rrpgReservedFree(x, z, 0.5)) return false
  for (var i = 0; i < spots.length; i++) {
    var dx = x - spots[i][0], dz = z - spots[i][1]
    if (dx * dx + dz * dz < 6.5 * 6.5) return false
  }
  return true
}

function rrpgPlaceScatterFeature(level, x, z, zone) {
  var roll = rrpgRnd()
  var h = rrpgHeightAt(x, z)
  var th
  if (zone === 1) {
    if (roll < 0.42) { rrpgTreeCherry(level, x, z, h, 4 + Math.floor(rrpgRnd() * 2)); return }
    if (roll < 0.72) { rrpgTreeSmallOak(level, x, z, h, 3 + Math.floor(rrpgRnd() * 2)); return }
    if (roll < 0.86) { rrpgTreeBirch(level, x, z, h, 4 + Math.floor(rrpgRnd() * 2)); return }
    if (roll < 0.92) { rrpgBoulder(level, x, z, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:stone'); return }
    if (roll < 0.97) { rrpgFallenLog(level, x, z, rrpgRnd() < 0.5 ? 'x' : 'z', 3); return }
    rrpgTreeBirch(level, x, z, h, 4)
    return
  }
  if (zone === 2) {
    if (roll < 0.40) { rrpgTreeBirch(level, x, z, h, 4 + Math.floor(rrpgRnd() * 2)); return }
    if (roll < 0.65) { rrpgTreeSmallOak(level, x, z, h, 4 + Math.floor(rrpgRnd() * 2)); return }
    if (roll < 0.76) {
      var okB = rrpgTreeSpotOk(x + 1, z, 2.2) && rrpgTreeSpotOk(x, z + 1, 2.2) && rrpgTreeSpotOk(x + 1, z + 1, 2.2)
      var ha = rrpgHeightAt(x, z), hb = rrpgHeightAt(x + 1, z), hc = rrpgHeightAt(x, z + 1), hd = rrpgHeightAt(x + 1, z + 1)
      if (okB && Math.max(Math.max(ha, hb), Math.max(hc, hd)) - Math.min(Math.min(ha, hb), Math.min(hc, hd)) <= 2) {
        rrpgTreeBigOak(level, x, z, ha, 5 + Math.floor(rrpgRnd() * 2))
        return
      }
      rrpgTreeSmallOak(level, x, z, h, 4)
      return
    }
    if (roll < 0.86) { rrpgBoulder(level, x, z, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:stone'); return }
    if (roll < 0.94) { rrpgFallenLog(level, x, z, rrpgRnd() < 0.5 ? 'x' : 'z', 3 + Math.floor(rrpgRnd() * 2)); return }
    rrpgTreeSmallOak(level, x, z, h, 4)
    return
  }
  if (zone === 3) {
    if (roll < 0.34) { rrpgTreeSpruce(level, x, z, h, 5 + Math.floor(rrpgRnd() * 3)); return }
    if (roll < 0.54) {
      var okD = rrpgTreeSpotOk(x + 1, z, 2.2) && rrpgTreeSpotOk(x, z + 1, 2.2) && rrpgTreeSpotOk(x + 1, z + 1, 2.2)
      var d1 = rrpgHeightAt(x, z), d2 = rrpgHeightAt(x + 1, z), d3 = rrpgHeightAt(x, z + 1), d4 = rrpgHeightAt(x + 1, z + 1)
      if (okD && Math.max(Math.max(d1, d2), Math.max(d3, d4)) - Math.min(Math.min(d1, d2), Math.min(d3, d4)) <= 2) {
        rrpgBigTree(level, x, z, d1, 5 + Math.floor(rrpgRnd() * 2), 'minecraft:dark_oak_log', 'minecraft:dark_oak_leaves')
        return
      }
      rrpgTreeSpruce(level, x, z, h, 5)
      return
    }
    if (roll < 0.66) { rrpgTreeDead(level, x, z, h, 3 + Math.floor(rrpgRnd() * 3)); return }
    if (roll < 0.78) { rrpgBoulder(level, x, z, 'minecraft:mossy_cobblestone', 'minecraft:cobblestone', 'minecraft:moss_block'); return }
    if (roll < 0.87) { rrpgBrokenPillar(level, x, z, h, 2 + Math.floor(rrpgRnd() * 2)); return }
    if (roll < 0.95) { rrpgRubble(level, x, z, h); return }
    rrpgTreeSpruce(level, x, z, h, 5)
    return
  }
  // zone 4
  if (roll < 0.30) { rrpgTreeDead(level, x, z, h, 3 + Math.floor(rrpgRnd() * 3)); return }
  if (roll < 0.50) { rrpgTreeSpruce(level, x, z, h, 5 + Math.floor(rrpgRnd() * 2)); return }
  if (roll < 0.58) {
    var okE = rrpgTreeSpotOk(x + 1, z, 2.2) && rrpgTreeSpotOk(x, z + 1, 2.2) && rrpgTreeSpotOk(x + 1, z + 1, 2.2)
    var e1 = rrpgHeightAt(x, z), e2 = rrpgHeightAt(x + 1, z), e3 = rrpgHeightAt(x, z + 1), e4 = rrpgHeightAt(x + 1, z + 1)
    if (okE && Math.max(Math.max(e1, e2), Math.max(e3, e4)) - Math.min(Math.min(e1, e2), Math.min(e3, e4)) <= 2) {
      rrpgBigTree(level, x, z, e1, 5 + Math.floor(rrpgRnd()), 'minecraft:dark_oak_log', 'minecraft:dark_oak_leaves')
      return
    }
    rrpgTreeDead(level, x, z, h, 4)
    return
  }
  if (roll < 0.80) { rrpgBoulder(level, x, z, 'minecraft:cobbled_deepslate', 'minecraft:deepslate', 'minecraft:tuff'); return }
  if (roll < 0.90) { rrpgBrokenPillar(level, x, z, h, 2 + Math.floor(rrpgRnd() * 2)); return }
  rrpgRubble(level, x, z, h)
}

function rrpgJobScatter(job, deadline, startPlaced) {
  if (!job.scatter) {
    job.scatter = { zone: 1, placed: 0, attempts: 0, spots: [], targets: [0, 45, 105, 105, 42] }
  }
  var sc = job.scatter
  var w = RRPG_W
  var starter = rrpgStarterIsland()
  while (sc.zone <= 4) {
    var target = sc.targets[sc.zone]
    if (sc.placed >= target || sc.attempts >= target * 45) {
      sc.zone++
      sc.placed = 0
      sc.attempts = 0
      sc.spots = []
      continue
    }
    if (Date.now() >= deadline || (RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) return false
    sc.attempts++
    var x = Math.floor(rrpgRnd() * 662) - 330
    var z = Math.floor(rrpgRnd() * 662) - 330
    if (!w.insideIsland(starter, x, z)) continue
    if (w.starterZoneOf(x, z) !== sc.zone) continue
    if (!rrpgScatterSpotFree(x, z, sc.spots)) continue
    try { rrpgPlaceScatterFeature(job.level, x, z, sc.zone) } catch (eS) { console.error('[RRPG] 산개 장식 오류: ' + eS) }
    sc.spots.push([x, z])
    sc.placed++
  }
  job.stage = 'plants'
  return true
}

// ── 풀·꽃 산개 ───────────────────────────────────────────────
function rrpgJobPlants(job, deadline, startPlaced) {
  if (!job.plant) job.plant = { zone: 1, placed: 0, attempts: 0, targets: [0, 700, 450, 320, 160] }
  var pl = job.plant
  var w = RRPG_W
  var starter = rrpgStarterIsland()
  var ids, i, x, z
  while (pl.zone <= 4) {
    var target = pl.targets[pl.zone]
    if (pl.placed >= target || pl.attempts >= target * 30) {
      pl.zone++
      pl.placed = 0
      pl.attempts = 0
      continue
    }
    if (Date.now() >= deadline || (RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) return false
    for (i = 0; i < 120; i++) {
      pl.attempts++
      x = Math.floor(rrpgRnd() * 662) - 330
      z = Math.floor(rrpgRnd() * 662) - 330
      if (!w.insideIsland(starter, x, z)) continue
      if (w.starterZoneOf(x, z) !== pl.zone) continue
      if (!rrpgPlantableCell(x, z)) continue
      if (pl.zone === 1) ids = ['minecraft:short_grass', 'minecraft:short_grass', 'minecraft:short_grass', 'minecraft:fern', 'minecraft:poppy', 'minecraft:dandelion', 'minecraft:azure_bluet', 'minecraft:oxeye_daisy', 'minecraft:cornflower']
      else if (pl.zone === 2) ids = ['minecraft:short_grass', 'minecraft:fern', 'minecraft:fern', 'minecraft:poppy', 'minecraft:oxeye_daisy', 'minecraft:lily_of_the_valley', 'minecraft:dandelion']
      else if (pl.zone === 3) ids = ['minecraft:short_grass', 'minecraft:fern', 'minecraft:fern', 'minecraft:brown_mushroom', 'minecraft:red_mushroom']
      else ids = ['minecraft:short_grass', 'minecraft:fern', 'minecraft:dead_bush']
      rrpgPlaceId(job.level, x, rrpgHeightAt(x, z) + 1, z, ids[Math.floor(rrpgRnd() * ids.length)])
      pl.placed++
      if (pl.placed >= target) break
      if ((RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) break
    }
    if (Date.now() >= deadline || (RRPG_PLACED_COUNT - startPlaced) >= RRPG_MAX_OPS_PER_TICK) return false
  }
  job.stage = 'finish'
  return true
}

// ── 생성 확인 목록 ───────────────────────────────────────────
function rrpgBuildChecks() {
  var checks = []
  function add(x, y, z, id) { checks.push({ x: x, y: y, z: z, id: id }) }
  var vx = RRPG_VILLAGE_X, vz = RRPG_VILLAGE_Z
  var i
  // 광장 바닥 · 분수
  add(vx, 64, vz, 'minecraft:polished_andesite')
  add(vx + 1, 65, vz, 'minecraft:water')
  add(vx + 2, 65, vz, 'minecraft:stone_bricks')
  add(vx, 68, vz, 'minecraft:sea_lantern')
  add(vx + 8, 68, vz + 8, 'minecraft:lantern')
  // 동쪽 출구 아치 = 초원 포탈 (chiseled_stone_bricks)
  var bE = rrpgGateBaseY(vx + 14, vz, false)
  add(vx + 14, bE + 1, vz + 2, 'minecraft:chiseled_stone_bricks')
  add(vx + 14, bE + 5, vz + 2, 'minecraft:stone_bricks')
  add(vx + 14, bE + 4, vz, 'minecraft:lantern')
  // 북쪽 출구 표지판
  add(vx - 3, rrpgHeightAt(vx - 3, vz - 16) + 1, vz - 16, 'minecraft:oak_sign')
  // 캠프
  add(vx - 12, 65, vz - 11, 'minecraft:campfire')
  add(vx - 8, 65, vz - 12, 'minecraft:crafting_table')
  add(vx - 8, 65, vz - 13, 'minecraft:anvil')
  add(vx - 12, 67, vz - 11, 'minecraft:white_wool')
  add(vx - 14, 67, vz - 13, 'minecraft:orange_wool')
  // 연못1 물 (분지 62 → 물 63) · 개울 물
  add(-112, 63, 105, 'minecraft:water')
  add(-39, 63, 72, 'minecraft:water')
  // 도로 · 광장 밖 길
  add(-100, rrpgHeightAt(-100, 74), 74, 'minecraft:dirt_path')
  add(-130, rrpgHeightAt(-130, 80), 80, 'minecraft:dirt_path')
  // 나무 다리 (연못1) · 개울 다리
  add(-112, 64, 105, 'minecraft:spruce_planks')
  add(-111, 65, 104, 'minecraft:oak_fence')
  add(-39, 64, 72, 'minecraft:oak_planks')
  // 구간 경계 관문 3곳
  var gs = RRPG_W.STARTER.gates
  for (i = 0; i < gs.length; i++) {
    var g = gs[i]
    var style = RRPG_GATE_STYLES[i]
    var bY = rrpgGateBaseY(g.x, g.z, g.alongZ)
    add(g.x, bY + 1, g.z + 2, style.pillar[0])
    add(g.x, bY + 5, g.z + 3, style.beamEdge)
    add(g.x, bY + 4, g.z, 'minecraft:lantern')
    var sg = rrpgGateSignPos(g)
    add(sg.x, rrpgHeightAt(sg.x, sg.z) + 1, sg.z, 'minecraft:oak_sign')
  }
  // 보초탑 (hunt6)
  var wb = rrpgFootprintBaseY(39, -146, 2)
  add(39, wb + 1, -146, 'minecraft:deepslate_tiles')
  add(39, wb + 3, -146, 'minecraft:soul_lantern')
  add(41, wb + 5, -148, 'minecraft:chiseled_deepslate')
  // 유적 제단 2곳 (hunt7)
  var rb1 = rrpgFootprintBaseY(154, -95, 2)
  add(154, rb1 + 3, -95, 'minecraft:obsidian')
  add(156, rb1 + 5, -97, 'minecraft:soul_lantern')
  var rb2 = rrpgFootprintBaseY(137, -97, 2)
  add(137, rb2 + 3, -97, 'minecraft:obsidian')
  // 보스 투기장 (반경 9 심층암 원형 제단)
  var bb = rrpgFootprintBaseY(195, -165, 9)
  add(195, bb + 3, -165, 'minecraft:obsidian')
  add(201, bb + 6, -159, 'minecraft:soul_lantern')
  add(198, bb + 1, -165, rrpgBossFloorId(3, 0, 3))
  // 심층 표식
  add(vx, 53, vz, 'minecraft:bedrock')
  return checks
}

function rrpgVerifyBuild(level) {
  var checks = rrpgBuildChecks()
  var failCount = 0
  for (var i = 0; i < checks.length; i++) {
    var c = checks[i]
    var id = rrpgBlockIdAt(level, c.x, c.y, c.z)
    if (id !== c.id) {
      failCount++
      if (failCount <= 8) console.error('[RRPG] 생성 확인 실패: (' + c.x + ',' + c.y + ',' + c.z + ') 기대=' + c.id + ' 실제=' + id)
    }
  }
  if (failCount > 8) console.error('[RRPG] 생성 확인 실패가 더 있음 — 총 ' + failCount + '곳 / ' + checks.length + '곳')
  return failCount === 0
}

function rrpgJobFinish(job) {
  var ok = false
  try { ok = rrpgVerifyBuild(job.level) } catch (eV) { ok = false }
  if (job.forceloadOn) rrpgForceloadAll(job.server, false)
  job.forceloadOn = false
  var ms = Date.now() - job.startedAt
  var good = ok && RRPG_BUILD_ERRORS === 0
  if (good) {
    try { job.server.persistentData.putString(RRPG_BUILT_KEY, '1') } catch (eS) {}
    console.info('[RRPG] 시작 섬 생성 완료 — ' + ms + 'ms · 배치 ' + RRPG_PLACED_COUNT + ' · 명령 ' + RRPG_CMD_COUNT + ' · 배치 오류 ' + RRPG_BUILD_ERRORS + ' (v4 반경 ' + RRPG_RADIUS + ')')
  } else {
    console.error('[RRPG] 시작 섬 생성 확인 실패 — 검증=' + ok + ' · 배치 오류 ' + RRPG_BUILD_ERRORS + ' · 다음 요청 때 다시 시도')
  }
  if (job.waiting) rrpgMoveWaitPlayersToVillage(job)
  if (good) rrpgJobTickProgress(job)
  job.stage = 'done'
  RRPG_JOB = null
}

function rrpgEnsureBuilt(server, force) {
  try {
    if (!force && String(server.persistentData.getString(RRPG_BUILT_KEY) || '') === '1') {
      return true
    }
  } catch (eFlag) {}
  if (RRPG_JOB) return false
  rrpgStartBuild(server, !!force)
  return false
}

// 대륙·포탈 스크립트에서 부르는 시작 섬 준비 확인 — 완료면 true, 진행 중이면 생성 시작/유지 후 false
function rrpgEnsureStarterReady(server) {
  if (!server) return false
  try {
    if (String(server.persistentData.getString(RRPG_BUILT_KEY) || '') === '1') return true
  } catch (e0) {}
  if (!RRPG_JOB) rrpgStartBuild(server, false)
  return false
}

// ══════════════════════════════════════════════════════════════
// 7) 플레이어 상태 · 시선각 · 복귀 좌표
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
  var ready = rrpgEnsureBuilt(p.server, false)
  if (!ready) {
    var job = RRPG_JOB
    var pct = job ? (job.progress | 0) : 0
    if (job && job.villageReady && !job.fullClear) {
      var vn = rrpgPlayerName(p)
      try {
        p.server.runCommandSilent('execute in ' + RRPG_DIM + ' run tp ' + vn + ' ' +
          rrpgFormatCoord(RRPG_VILLAGE_X + 0.5) + ' ' + (RRPG_TOP_Y + 1) + ' ' + rrpgFormatCoord(RRPG_VILLAGE_Z + 0.5) + ' 0 0')
      } catch (eTp0) {}
      delete RRPG_ZONE_CACHE[rrpgPlayerKey(p)]
      p.tell('§eRRPG 시작 섬을 새로 만드는 중이에요 (진행률 ' + pct + '%). 모험가 광장에서 잠시 기다려 주세요.')
      return 1
    }
    p.tell('§cRRPG 사냥터를 준비하고 있어요. 잠시 뒤 다시 시도해 주세요. (진행률 ' + pct + '%)')
    return 0
  }
  var inRrpg = isRrpgDimension(p)
  if (!inRrpg) {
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
  p.server.runCommandSilent('execute in ' + RRPG_DIM + ' run tp ' + name + ' ' +
    rrpgFormatCoord(RRPG_VILLAGE_X + 0.5) + ' ' + (RRPG_TOP_Y + 1) + ' ' + rrpgFormatCoord(RRPG_VILLAGE_Z + 0.5) + ' 0 0')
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
  var srv = null
  try { srv = ctx.source.server } catch (e0) { srv = null }
  var p = null
  try { p = ctx.source.player } catch (e1) { p = null }
  if (!srv) return 0
  if (RRPG_JOB) {
    try { if (p) p.tell('§e이미 시작 섬을 만드는 중이에요. (진행률 ' + (RRPG_JOB.progress | 0) + '%)') } catch (e2) {}
    return 0
  }
  var started = rrpgStartBuild(srv, true)
  try {
    if (p) {
      if (started) p.tell('§aRRPG 시작 섬 재생성을 시작했어요. 완성될 때까지 안내에 따라 잠시 기다려 주세요.')
      else p.tell('§c재생성을 시작하지 못했어요. 서버 로그를 확인해주세요.')
    }
  } catch (e3) {}
  return started ? 1 : 0
}

function rrpgMoveRrpgPlayersToPlaza(server) {
  rrpgMoveRrpgPlayersToVillage(server)
}

// ══════════════════════════════════════════════════════════════
// 8) 엔티티 판정 · 구간 안내 · 공허 구제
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

function rrpgDiscard(ent) {
  if (!ent) return false
  try { if (typeof ent.discard === 'function') { ent.discard(); return true } } catch (e0) {}
  try { if (typeof ent.kill === 'function') { ent.kill(); return true } } catch (e1) {}
  return false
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
    var dx = ex - RRPG_VILLAGE_X, dz = ez - RRPG_VILLAGE_Z
    if (dx * dx + dz * dz <= limit) {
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
  var tx = RRPG_VILLAGE_X + 0.5, ty = RRPG_TOP_Y + 1, tz = RRPG_VILLAGE_Z + 0.5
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
  if (RRPG_JOB && RRPG_JOB.waiting) {
    tx = RRPG_VILLAGE_X + 0.5; ty = RRPG_JOB.waitY + 1; tz = RRPG_VILLAGE_Z + 0.5
    placeName = '대기 발판'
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
  var py = Number(p.y)
  if (isFinite(py) && py < 20) {
    rrpgRescueFromVoid(p)
    return
  }
  var age = Number(p.age)
  if (!isFinite(age)) {
    RRPG_TICK_FALLBACK = (RRPG_TICK_FALLBACK + 1) % 10000
    age = RRPG_TICK_FALLBACK
  }
  if (age % 10 !== 0) return
  var px = Number(p.x), pz = Number(p.z)
  if (!isFinite(px) || !isFinite(pz)) return
  if (!rrpgOnStarterIsland(px, pz)) {
    if (RRPG_ZONE_CACHE[key] !== undefined) delete RRPG_ZONE_CACHE[key]
    return
  }
  var zone = rrpgZoneOf(px, pz)
  if (RRPG_ZONE_CACHE[key] !== zone) {
    RRPG_ZONE_CACHE[key] = zone
    rrpgActionBar(p, rrpgZoneMessage(zone))
  }
  if (age % 20 === 0) {
    var srv = null
    try { srv = p.server } catch (e3) { srv = null }
    if (srv) rrpgSweepPlaza(srv)
  }
}

// ══════════════════════════════════════════════════════════════
// 9) 보호 로직 — 블록 · 폭발 · PvP · 차원 이동 훅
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
// 10) 이벤트 등록
// ══════════════════════════════════════════════════════════════
ServerEvents.loaded(function (event) {
  try {
    var built = String(event.server.persistentData.getString(RRPG_BUILT_KEY) || '') === '1'
    if (built) {
      console.info('[RRPG] 사냥터 섬 이미 생성됨 (건너뜀)')
      return
    }
    rrpgEnsureBuilt(event.server, false)
  } catch (e) {
    console.error('[RRPG] 초기화 오류: ' + e)
  }
})

// 분할 생성 진행 — 매 서버 틱마다 예산만큼만 짓는다 (워치독 방지)
ServerEvents.tick(function (event) {
  try {
    var srv = null
    try { srv = event.server } catch (e0) { srv = null }
    if (RRPG_JOB) rrpgBuildTick(srv || RRPG_JOB.server)
  } catch (e) {
    rrpgWarnOnce('server_tick', e)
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

// 다중 대륙 스크립트에게 '기존 보호·공허 구제가 이미 켜져 있음'과 시작 섬 준비 확인 다리를 알린다
try {
  if (typeof global !== 'undefined' && global && global.RRPGWorld && global.RRPGWorld.srv) {
    global.RRPGWorld.srv.legacyProtect = true
    global.RRPGWorld.srv.legacyVoidRescue = true
    global.RRPGWorld.srv.ensureStarter = function (server) { return rrpgEnsureStarterReady(server) }
    global.RRPGWorld.srv.starterProgress = function () { return RRPG_JOB ? RRPG_JOB.progress : 0 }
  }
} catch (eLegacyFlag) {}
console.info('[RRPG] 로드 완료 — /RRPG · /rrpg · /모험차원 · /생활월드 · /RRPG재생성 (시작 섬 v4 · 반경 ' + RRPG_RADIUS + ' · 분할 생성 · 섬 보호 · 몹 레벨은 Remnants: RPG Mobs)')
