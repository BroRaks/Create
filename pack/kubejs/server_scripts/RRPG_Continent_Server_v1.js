// kubejs/server_scripts/RRPG_Continent_Server_v1.js
// 🏝️ RRPG 다중 대륙 — 온디맨드 테마 섬 생성기 · 보호 · 공허 구제 연동 (v1 · 2026-12-20)
//
// ── 하는 일 ───────────────────────────────────────────────────
//   1) 시작 섬(0,0)은 기존 RRPG_Server_v1.js(rrpg_built_v3)가 만든다.
//      나머지 8개 테마 섬은 서버 부팅 때 만들지 않는다(렉 방지).
//      · 플레이어가 포탈/지도 워프로 그 섬에 갈 때 (RRPG_Portal_Server_v1 → W.srv.ensureIsland)
//      · OP 가 /RRPG대륙생성 <섬id|전체> 를 칠 때   → 그때만 생성한다.
//   2) 섬 생성은 Level.setBlock(BlockPos, BlockState, 3) 네이티브 호출로 빠르게(섬당 1~2초)
//      만들고, fillbiome 명령으로 그 섬 영역에 실제 바이옴을 입힌다.
//      (연못·마을·포탈 제단·보스 투기장·시련의 탑/정예 거처/사신 출몰지·테마 나무/구조물·외곽 담장)
//   3) 생성 완료 표식은 server.persistentData 의 'rrpg_island_built_<id>' = '1'.
//   4) 보호: RRPG 차원 전체에서 비-OP · 비-크리에이티브의 블록 파괴/설치와 폭발을 차단한다.
//      (RRPG_Server_v1.js 도 차원 전체를 보호하므로 이중 안전장치 — 중복 안내만 피한다)
//   5) 공허 추락(y < 20): 가장 가까운 '해금된' 섬 마을(없으면 시작 광장)로 안전 복귀.
//      RRPG_Server_v1.js 의 rrpgRescueFromVoid 가 W.srv.rescueTarget(player) 를 불러 이 좌표로 보낸다.
//      RRPG_Server_v1 이 없는 환경에서는 이 파일의 tick 이 직접 구제한다(srv.legacyVoidRescue 로 구분).
//   6) 다른 서버 스크립트에 넘겨주는 다리: global.RRPGWorld.srv
//      buildIsland(server, id, force) · ensureIsland(server, id) · isIslandBuilt(server, id)
//      rescueTarget(player) · isInSafeZone(x, z) · mobLevelAt(x, z) · islandHeightAt(id, x, z)
//
// ── KubeJS/Rhino 규칙 ────────────────────────────────────────
//   · IIFE 안에서 var 만 사용. 화살표 함수/템플릿 리터럴/전개 연산자 금지.
//   · Blocks.X.defaultBlockState() 를 캐시(rrpgState)하고 속성이 필요한 블록만 문자열로 넘긴다.
//   · event.cancel() / setCanceled() 는 체크드 예외라 try/catch 안에서 부르지 않는다.
(function () {
  var W = (typeof global !== 'undefined' && global && global.RRPGWorld) ? global.RRPGWorld : null
  if (!W) {
    console.error('[RRPG대륙] kubejs/startup_scripts/RRPG_World_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RRPG대륙] '
  var DIM = W.DIM
  var TOP_Y = W.TOP_Y
  var SAFE_R = W.SAFE_R
  var SRV = W.srv

  // ── 모듈 상태 ────────────────────────────────────────────────
  var STATES = {}
  var BLOCKS_CLASS = null
  var POS_CLASS = null
  var MONSTER_CLASS = null
  var PLAYER_CLASS = null
  var WARNED = {}
  var PLACED = 0
  var BUILD_ERRORS = 0
  var CMD_COUNT = 0
  var PROTECT_MSG_AT = {}
  var ZONE_CACHE = {}
  var TICK_FALLBACK = 0
  var CHECKPOINTS = []
  var RNG_STATE = 1

  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }
  function rnd() {
    RNG_STATE = (Math.imul(RNG_STATE, 1664525) + 1013904223) | 0
    return ((RNG_STATE >>> 0) % 100000) / 100000
  }
  function rndInt(lo, hi) { return lo + Math.floor(rnd() * (hi - lo + 1)) }

  // ══════════════════════════════════════════════════════════════
  // 1) Java · 블록 배치 도우미
  // ══════════════════════════════════════════════════════════════
  function blocks() {
    if (BLOCKS_CLASS !== null) return BLOCKS_CLASS
    try { BLOCKS_CLASS = Java.loadClass('net.minecraft.world.level.block.Blocks') } catch (e) { BLOCKS_CLASS = undefined }
    return BLOCKS_CLASS
  }
  function posClass() {
    if (POS_CLASS !== null) return POS_CLASS
    try { POS_CLASS = Java.loadClass('net.minecraft.core.BlockPos') } catch (e) {
      try { POS_CLASS = BlockPos } catch (e2) { POS_CLASS = undefined }
    }
    return POS_CLASS
  }
  function stateOf(id) {
    var cached = STATES[id]
    if (cached !== undefined) return cached
    // 나뭇잎(*_leaves)은 persistent=true 로 배치한다 — 시간이 지나도 저절로 사라지지 않는다(2026-12-20)
    var realId = id
    if (realId.indexOf('_leaves') >= 0 && realId.indexOf('[') < 0 && realId.indexOf('{') < 0) realId = realId + '[persistent=true]'
    var B = blocks()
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
    STATES[id] = st
    return st
  }
  function put(level, x, y, z, id) {
    var C = posClass()
    if (!C) return false
    try {
      level.setBlock(new C(x, y, z), stateOf(id), 3)
      PLACED++
      return true
    } catch (e) {
      BUILD_ERRORS++
      if (BUILD_ERRORS <= 5) console.error(TAG + '블록 배치 실패 (' + x + ',' + y + ',' + z + '): ' + e)
      return false
    }
  }
  function putAir(level, x, y, z) { put(level, x, y, z, 'minecraft:air') }
  function cmd(server, c) {
    CMD_COUNT++
    try { server.runCommandSilent('execute in ' + DIM + ' run ' + c) } catch (e) {
      console.error(TAG + '명령 실패: ' + c + ' / ' + e)
    }
  }
  function blockIdAt(level, x, y, z) {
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
      var C = posClass()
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
  function checkpoint(x, y, z, id, label) {
    CHECKPOINTS.push({ x: x, y: y, z: z, id: id, label: label || '' })
  }

  // ══════════════════════════════════════════════════════════════
  // 2) 테마 표 (블록 종류)
  // ══════════════════════════════════════════════════════════════
  function mkTheme(o) {
    var t = {
      shore: 'minecraft:sand', soil: 'minecraft:dirt', path: 'minecraft:dirt_path',
      deep: ['minecraft:stone', 'minecraft:andesite', 'minecraft:deepslate', 'minecraft:tuff'],
      pav: ['minecraft:stone_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:polished_andesite'],
      pavEdge: 'minecraft:polished_andesite',
      wall: 'minecraft:stone_bricks', wallPillar: 'minecraft:polished_andesite', wallLight: 'minecraft:lantern',
      houseWall: 'minecraft:stone_bricks', houseWallAlt: 'minecraft:oak_planks', houseRoof: 'minecraft:stone_bricks',
      houseRoof2: 'minecraft:stone_brick_slab', houseFloor: 'minecraft:polished_andesite', houseLight: 'minecraft:lantern',
      portalBase: 'minecraft:stone_bricks', portalCorner: 'minecraft:polished_andesite', portalPillar: 'minecraft:stripped_oak_log', portalLight: 'minecraft:lantern',
      arenaFloor: 'minecraft:stone_bricks', arenaAccent: 'minecraft:mossy_stone_bricks', arenaPillar: 'minecraft:chiseled_stone_bricks', arenaCore: 'minecraft:crying_obsidian', arenaLight: 'minecraft:lantern',
      towerWall: 'minecraft:stone_bricks', towerAlt: 'minecraft:mossy_stone_bricks', towerPillar: 'minecraft:polished_andesite', towerFloor: 'minecraft:oak_planks', towerLight: 'minecraft:lantern', towerTop: 'minecraft:sea_lantern',
      eliteFloor: 'minecraft:polished_andesite', eliteWall: 'minecraft:stone_bricks', elitePillar: 'minecraft:chiseled_stone_bricks', eliteCore: 'minecraft:crying_obsidian', eliteLight: 'minecraft:lantern',
      shrineFloor: 'minecraft:polished_blackstone_bricks', shrineWall: 'minecraft:blackstone', shrinePillar: 'minecraft:polished_blackstone_bricks', shrineCore: 'minecraft:crying_obsidian', shrineLight: 'minecraft:soul_lantern', shrineSoil: 'minecraft:soul_soil',
      treeTrunk: 'minecraft:oak_log', treeLeaf: 'minecraft:oak_leaves', rock: 'minecraft:mossy_cobblestone', rock2: 'minecraft:cobblestone',
      flowers: ['minecraft:poppy', 'minecraft:dandelion', 'minecraft:azure_bluet', 'minecraft:oxeye_daisy']
    }
    for (var k in o) t[k] = o[k]
    return t
  }
  var THEMES = {
    sakura_mushroom: mkTheme({
      shore: 'minecraft:sand', soil: 'minecraft:dirt', deep: ['minecraft:stone', 'minecraft:andesite', 'minecraft:deepslate', 'minecraft:tuff'],
      pav: ['minecraft:stone_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:polished_andesite', 'minecraft:cherry_planks'],
      houseWall: 'minecraft:cherry_planks', houseWallAlt: 'minecraft:stripped_cherry_log', houseRoof: 'minecraft:cherry_planks', houseRoof2: 'minecraft:cherry_slab',
      portalPillar: 'minecraft:stripped_cherry_log', wallPillar: 'minecraft:stripped_cherry_log',
      towerFloor: 'minecraft:cherry_planks', arenaAccent: 'minecraft:cherry_planks',
      treeTrunk: 'minecraft:cherry_log', treeLeaf: 'minecraft:cherry_leaves', rock: 'minecraft:mossy_cobblestone', rock2: 'minecraft:stone',
      flowers: ['minecraft:pink_petals', 'minecraft:pink_tulip', 'minecraft:allium', 'minecraft:azure_bluet']
    }),
    dark_pumpkin: mkTheme({
      shore: 'minecraft:sand', soil: 'minecraft:dirt', deep: ['minecraft:stone', 'minecraft:deepslate', 'minecraft:tuff', 'minecraft:andesite'],
      pav: ['minecraft:stone_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:mossy_cobblestone', 'minecraft:dark_oak_planks'],
      houseWall: 'minecraft:dark_oak_planks', houseWallAlt: 'minecraft:stripped_dark_oak_log', houseRoof: 'minecraft:dark_oak_planks', houseRoof2: 'minecraft:dark_oak_slab',
      portalPillar: 'minecraft:stripped_dark_oak_log', wall: 'minecraft:mossy_cobblestone', wallPillar: 'minecraft:stripped_dark_oak_log', wallLight: 'minecraft:jack_o_lantern',
      towerFloor: 'minecraft:dark_oak_planks', arenaAccent: 'minecraft:mossy_cobblestone',
      treeTrunk: 'minecraft:dark_oak_log', treeLeaf: 'minecraft:dark_oak_leaves', rock: 'minecraft:mossy_cobblestone', rock2: 'minecraft:moss_block',
      flowers: ['minecraft:red_mushroom', 'minecraft:brown_mushroom', 'minecraft:poppy', 'minecraft:blue_orchid']
    }),
    rock_savanna: mkTheme({
      shore: 'minecraft:sand', soil: 'minecraft:dirt', deep: ['minecraft:stone', 'minecraft:tuff', 'minecraft:andesite', 'minecraft:granite'],
      pav: ['minecraft:terracotta', 'minecraft:stone_bricks', 'minecraft:polished_andesite', 'minecraft:acacia_planks'],
      houseWall: 'minecraft:acacia_planks', houseWallAlt: 'minecraft:stripped_acacia_log', houseRoof: 'minecraft:terracotta', houseRoof2: 'minecraft:acacia_slab',
      portalPillar: 'minecraft:stripped_acacia_log', wallPillar: 'minecraft:stripped_acacia_log', wall: 'minecraft:stone_bricks',
      towerFloor: 'minecraft:acacia_planks', arenaAccent: 'minecraft:terracotta', arenaPillar: 'minecraft:chiseled_sandstone',
      treeTrunk: 'minecraft:acacia_log', treeLeaf: 'minecraft:acacia_leaves', rock: 'minecraft:stone', rock2: 'minecraft:tuff',
      flowers: ['minecraft:short_grass', 'minecraft:dandelion', 'minecraft:dead_bush', 'minecraft:poppy']
    }),
    desert_pyramid: mkTheme({
      shore: 'minecraft:sand', soil: 'minecraft:sandstone', deep: ['minecraft:stone', 'minecraft:sandstone', 'minecraft:tuff', 'minecraft:deepslate'],
      pav: ['minecraft:smooth_sandstone', 'minecraft:cut_sandstone', 'minecraft:sandstone', 'minecraft:smooth_sandstone'],
      pavEdge: 'minecraft:cut_sandstone',
      houseWall: 'minecraft:sandstone', houseWallAlt: 'minecraft:cut_sandstone', houseRoof: 'minecraft:smooth_sandstone', houseRoof2: 'minecraft:sandstone_slab',
      portalBase: 'minecraft:cut_sandstone', portalCorner: 'minecraft:chiseled_sandstone', portalPillar: 'minecraft:stripped_acacia_log',
      wall: 'minecraft:sandstone', wallPillar: 'minecraft:cut_sandstone',
      towerWall: 'minecraft:sandstone', towerAlt: 'minecraft:cut_sandstone', towerPillar: 'minecraft:chiseled_sandstone', towerFloor: 'minecraft:acacia_planks', towerTop: 'minecraft:sea_lantern',
      arenaFloor: 'minecraft:smooth_sandstone', arenaAccent: 'minecraft:cut_sandstone', arenaPillar: 'minecraft:chiseled_sandstone', arenaCore: 'minecraft:gold_block',
      treeTrunk: 'minecraft:oak_log', treeLeaf: 'minecraft:oak_leaves', rock: 'minecraft:sandstone', rock2: 'minecraft:cut_sandstone',
      flowers: ['minecraft:dead_bush', 'minecraft:cactus', 'minecraft:dead_bush']
    }),
    frozen_peaks: mkTheme({
      shore: 'minecraft:gravel', soil: 'minecraft:dirt', deep: ['minecraft:stone', 'minecraft:packed_ice', 'minecraft:deepslate', 'minecraft:tuff'],
      pav: ['minecraft:stone_bricks', 'minecraft:packed_ice', 'minecraft:polished_andesite', 'minecraft:spruce_planks'],
      pavEdge: 'minecraft:blue_ice',
      houseWall: 'minecraft:spruce_planks', houseWallAlt: 'minecraft:stripped_spruce_log', houseRoof: 'minecraft:spruce_planks', houseRoof2: 'minecraft:spruce_slab',
      portalBase: 'minecraft:packed_ice', portalCorner: 'minecraft:blue_ice', portalPillar: 'minecraft:stripped_spruce_log',
      wall: 'minecraft:stone_bricks', wallPillar: 'minecraft:packed_ice', wallLight: 'minecraft:lantern',
      towerWall: 'minecraft:packed_ice', towerAlt: 'minecraft:blue_ice', towerPillar: 'minecraft:stone_bricks', towerFloor: 'minecraft:spruce_planks',
      eliteFloor: 'minecraft:packed_ice', eliteWall: 'minecraft:stone_bricks', elitePillar: 'minecraft:blue_ice',
      treeTrunk: 'minecraft:spruce_log', treeLeaf: 'minecraft:spruce_leaves', rock: 'minecraft:blue_ice', rock2: 'minecraft:packed_ice',
      flowers: ['minecraft:fern', 'minecraft:snow', 'minecraft:spruce_sapling']
    }),
    cursed_grave: mkTheme({
      shore: 'minecraft:gravel', soil: 'minecraft:soul_soil', deep: ['minecraft:blackstone', 'minecraft:deepslate', 'minecraft:tuff', 'minecraft:basalt'],
      pav: ['minecraft:polished_blackstone_bricks', 'minecraft:blackstone', 'minecraft:cracked_polished_blackstone_bricks', 'minecraft:polished_blackstone'],
      pavEdge: 'minecraft:polished_blackstone',
      houseWall: 'minecraft:polished_blackstone_bricks', houseWallAlt: 'minecraft:polished_blackstone', houseRoof: 'minecraft:blackstone', houseRoof2: 'minecraft:polished_blackstone_slab',
      houseFloor: 'minecraft:polished_blackstone', houseLight: 'minecraft:soul_lantern',
      portalBase: 'minecraft:polished_blackstone_bricks', portalCorner: 'minecraft:gilded_blackstone', portalPillar: 'minecraft:polished_blackstone', portalLight: 'minecraft:soul_lantern',
      wall: 'minecraft:blackstone', wallPillar: 'minecraft:polished_blackstone_bricks', wallLight: 'minecraft:soul_lantern',
      arenaFloor: 'minecraft:polished_blackstone_bricks', arenaAccent: 'minecraft:blackstone', arenaPillar: 'minecraft:gilded_blackstone', arenaCore: 'minecraft:crying_obsidian', arenaLight: 'minecraft:soul_lantern',
      towerWall: 'minecraft:polished_blackstone_bricks', towerAlt: 'minecraft:blackstone', towerPillar: 'minecraft:gilded_blackstone', towerFloor: 'minecraft:polished_blackstone', towerLight: 'minecraft:soul_lantern', towerTop: 'minecraft:soul_lantern',
      eliteFloor: 'minecraft:polished_blackstone_bricks', eliteWall: 'minecraft:blackstone', elitePillar: 'minecraft:polished_blackstone_bricks', eliteCore: 'minecraft:crying_obsidian', eliteLight: 'minecraft:soul_lantern',
      treeTrunk: 'minecraft:oak_log', treeLeaf: 'minecraft:oak_leaves', rock: 'minecraft:blackstone', rock2: 'minecraft:tuff',
      flowers: ['minecraft:dead_bush', 'minecraft:dead_bush', 'minecraft:soul_fire']
    }),
    ruined_factory: mkTheme({
      shore: 'minecraft:gravel', soil: 'minecraft:stone', deep: ['minecraft:stone', 'minecraft:deepslate', 'minecraft:tuff', 'minecraft:andesite'],
      pav: ['minecraft:stone_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:cracked_stone_bricks', 'minecraft:polished_andesite'],
      pavEdge: 'minecraft:polished_andesite',
      houseWall: 'minecraft:stone_bricks', houseWallAlt: 'minecraft:cracked_stone_bricks', houseRoof: 'minecraft:polished_andesite', houseRoof2: 'minecraft:stone_brick_slab',
      portalBase: 'minecraft:stone_bricks', portalCorner: 'minecraft:chiseled_stone_bricks', portalPillar: 'minecraft:polished_andesite',
      wall: 'minecraft:stone_bricks', wallPillar: 'minecraft:mossy_stone_bricks',
      towerWall: 'minecraft:stone_bricks', towerAlt: 'minecraft:mossy_stone_bricks', towerPillar: 'minecraft:chiseled_stone_bricks', towerFloor: 'minecraft:polished_andesite',
      treeTrunk: 'minecraft:oak_log', treeLeaf: 'minecraft:oak_leaves', rock: 'minecraft:mossy_cobblestone', rock2: 'minecraft:stone',
      flowers: ['minecraft:short_grass', 'minecraft:fern', 'minecraft:dandelion']
    }),
    dragon_jungle: mkTheme({
      shore: 'minecraft:sand', soil: 'minecraft:dirt', deep: ['minecraft:stone', 'minecraft:deepslate', 'minecraft:andesite', 'minecraft:tuff'],
      pav: ['minecraft:mossy_stone_bricks', 'minecraft:jungle_planks', 'minecraft:stone_bricks', 'minecraft:moss_block'],
      pavEdge: 'minecraft:mossy_stone_bricks',
      houseWall: 'minecraft:jungle_planks', houseWallAlt: 'minecraft:stripped_jungle_log', houseRoof: 'minecraft:jungle_planks', houseRoof2: 'minecraft:jungle_slab',
      portalBase: 'minecraft:mossy_stone_bricks', portalCorner: 'minecraft:chiseled_stone_bricks', portalPillar: 'minecraft:stripped_jungle_log', portalLight: 'minecraft:sea_lantern',
      wall: 'minecraft:mossy_stone_bricks', wallPillar: 'minecraft:stripped_jungle_log', wallLight: 'minecraft:sea_lantern',
      towerWall: 'minecraft:mossy_stone_bricks', towerAlt: 'minecraft:stone_bricks', towerPillar: 'minecraft:stripped_jungle_log', towerFloor: 'minecraft:jungle_planks', towerLight: 'minecraft:sea_lantern',
      eliteFloor: 'minecraft:mossy_stone_bricks', eliteWall: 'minecraft:jungle_planks', elitePillar: 'minecraft:stripped_jungle_log',
      treeTrunk: 'minecraft:jungle_log', treeLeaf: 'minecraft:jungle_leaves', rock: 'minecraft:mossy_cobblestone', rock2: 'minecraft:moss_block',
      flowers: ['minecraft:fern', 'minecraft:short_grass', 'minecraft:melon', 'minecraft:fern']
    })
  }
  function themeOf(isl) { return THEMES[isl.style] || THEMES.sakura_mushroom }

  // 지표 블록 — 테마별 흙·이끼·모래·눈·영혼모래 패치
  function surfaceIdOf(isl, th, dx, dz, h, r, sr) {
    if (r > sr - 2.2) return th.shore
    var hs = W.hash2(dx + isl.idx * 131, dz - isl.idx * 71)
    if (isl.style === 'sakura_mushroom') {
      if (hs < 0.05) return 'minecraft:coarse_dirt'
      if (hs < 0.10) return 'minecraft:moss_block'
      if (hs < 0.15) return 'minecraft:podzol'
      return 'minecraft:grass_block'
    }
    if (isl.style === 'dark_pumpkin') {
      if (hs < 0.14) return 'minecraft:moss_block'
      if (hs < 0.26) return 'minecraft:podzol'
      if (hs < 0.34) return 'minecraft:coarse_dirt'
      if (hs < 0.38) return 'minecraft:pumpkin'
      return 'minecraft:grass_block'
    }
    if (isl.style === 'rock_savanna') {
      if (hs < 0.09) return 'minecraft:stone'
      if (hs < 0.18) return 'minecraft:coarse_dirt'
      if (hs < 0.23) return 'minecraft:terracotta'
      return 'minecraft:grass_block'
    }
    if (isl.style === 'desert_pyramid') {
      if (hs < 0.08) return 'minecraft:red_sand'
      if (hs < 0.16) return 'minecraft:sandstone'
      return 'minecraft:sand'
    }
    if (isl.style === 'frozen_peaks') {
      if (hs < 0.10) return 'minecraft:stone'
      if (hs < 0.18) return 'minecraft:packed_ice'
      if (hs < 0.26) return 'minecraft:gravel'
      return 'minecraft:snow_block'
    }
    if (isl.style === 'cursed_grave') {
      if (hs < 0.26) return 'minecraft:soul_sand'
      if (hs < 0.42) return 'minecraft:coarse_dirt'
      if (hs < 0.54) return 'minecraft:blackstone'
      if (hs < 0.60) return 'minecraft:gravel'
      return 'minecraft:soul_soil'
    }
    if (isl.style === 'ruined_factory') {
      if (hs < 0.16) return 'minecraft:cobblestone'
      if (hs < 0.30) return 'minecraft:mossy_cobblestone'
      if (hs < 0.42) return 'minecraft:gravel'
      if (hs < 0.50) return 'minecraft:tuff'
      return 'minecraft:stone'
    }
    if (isl.style === 'dragon_jungle') {
      if (hs < 0.08) return 'minecraft:moss_block'
      if (hs < 0.16) return 'minecraft:podzol'
      if (hs < 0.24) return 'minecraft:coarse_dirt'
      return 'minecraft:grass_block'
    }
    return 'minecraft:grass_block'
  }
  function soilIdOf(th, surf) {
    if (surf === 'minecraft:sand' || surf === 'minecraft:red_sand') return 'minecraft:sand'
    if (surf === 'minecraft:gravel') return 'minecraft:gravel'
    if (surf === 'minecraft:snow_block' || surf === 'minecraft:packed_ice') return 'minecraft:snow_block' === surf ? 'minecraft:dirt' : 'minecraft:stone'
    if (surf === 'minecraft:soul_soil' || surf === 'minecraft:soul_sand') return 'minecraft:soul_soil'
    if (surf === 'minecraft:stone' || surf === 'minecraft:cobblestone' || surf === 'minecraft:mossy_cobblestone' || surf === 'minecraft:blackstone' || surf === 'minecraft:sandstone' || surf === 'minecraft:tuff') return 'minecraft:stone'
    return th.soil
  }

  // ══════════════════════════════════════════════════════════════
  // 3) 예약 구역 · 길 · 지형
  // ══════════════════════════════════════════════════════════════
  function reserveSpots(isl) {
    // 구조물 자리를 원(relative dx,dz)으로 예약 — 나무·바위 산개가 겹치지 않게
    var out = []
    out.push({ x: 0, z: 0, r: 15 })
    for (var i = 0; i < isl.pois.length; i++) {
      var p = isl.pois[i]
      var rr = 6
      if (p.type === 'village') rr = 15
      else if (p.type === 'portal') rr = 5
      else if (p.type === 'boss') rr = 12
      else if (p.type === 'trial') rr = 6
      else if (p.type === 'elite') rr = 7
      else if (p.type === 'shinigami') rr = 6
      else if (p.type === 'hunt') rr = 5
      out.push({ x: p.dx, z: p.dz, r: rr })
    }
    return out
  }
  function spotFree(spots, dx, dz, margin) {
    for (var i = 0; i < spots.length; i++) {
      var s = spots[i]
      var ex = dx - s.x, ez = dz - s.z
      var rr = s.r + (margin || 0)
      if (ex * ex + ez * ez <= rr * rr) return false
    }
    return true
  }
  // 점 ↔ 선분 거리 (길 위에 나무가 자라지 않게)
  function distToSegment(dx, dz, ax, az, bx, bz) {
    var vx = bx - ax, vz = bz - az
    var len2 = vx * vx + vz * vz
    if (len2 <= 0.0001) return Math.sqrt((dx - ax) * (dx - ax) + (dz - az) * (dz - az))
    var t = ((dx - ax) * vx + (dz - az) * vz) / len2
    if (t < 0) t = 0
    if (t > 1) t = 1
    var px = ax + vx * t, pz = az + vz * t
    return Math.sqrt((dx - px) * (dx - px) + (dz - pz) * (dz - pz))
  }
  function onRoad(isl, dx, dz, width) {
    var w = width || 1.9
    if (dx * dx + dz * dz <= 12 * 12) return true // 마을 광장 안은 길 계산 생략
    for (var i = 0; i < isl.pois.length; i++) {
      var p = isl.pois[i]
      if (p.type === 'village') continue
      if (distToSegment(dx, dz, 0, 0, p.dx, p.dz) <= w) return true
    }
    return false
  }

  function buildTerrain(level, isl, th) {
    var R = Math.ceil(isl.radius * 1.04)
    var cx = isl.center.x, cz = isl.center.z
    var dx, dz
    for (dx = -R; dx <= R; dx++) {
      for (dz = -R; dz <= R; dz++) {
        var r = Math.sqrt(dx * dx + dz * dz)
        var sr = W.shapeRadius(isl, dx, dz)
        if (r > sr) continue
        var x = cx + dx, z = cz + dz
        var h = W.terrainHeight(isl, dx, dz)
        var surf = surfaceIdOf(isl, th, dx, dz, h, r, sr)
        put(level, x, h, z, surf)
        var soil = soilIdOf(th, surf)
        put(level, x, h - 1, z, soil)
        put(level, x, h - 2, z, soil)
        if (h - 3 >= 40) put(level, x, h - 3, z, soil)
        // 부유섬 밑동 — 가장자리로 갈수록 얇아지고 사인 굴곡 + 종유석 돌기
        var thick = 3.5 + 6.5 * Math.pow(1 - r / sr, 1.2)
          + 1.6 * Math.sin(dx * 0.19 + isl.seed) * Math.cos(dz * 0.16 - 0.5)
          + 0.9 * Math.sin(dx * 0.41 + isl.seed * 0.7)
        var spike = Math.sin(dx * 0.53 + 0.3 + isl.seed) * Math.sin(dz * 0.47 + 1.1)
        if (spike > 0.7) thick += (spike - 0.7) * 12
        var depth = Math.round(thick)
        if (depth < 2) depth = 2
        var yb = h - depth + 1
        if (yb < 40) yb = 40
        var y
        for (y = h - 4; y >= yb; y--) {
          var n = W.hash3(x, y, z)
          var id = th.deep[Math.floor(n * th.deep.length) % th.deep.length]
          put(level, x, y, z, id)
        }
      }
    }
  }

  function buildRoads(level, isl, th) {
    var cx = isl.center.x, cz = isl.center.z
    var i, t
    for (i = 0; i < isl.pois.length; i++) {
      var p = isl.pois[i]
      if (p.type === 'village') continue
      var len = Math.sqrt(p.dx * p.dx + p.dz * p.dz)
      var steps = Math.ceil(len * 2) + 1
      for (t = 0; t <= steps; t++) {
        var f = t / steps
        var rx = p.dx * f, rz = p.dz * f
        var r = Math.sqrt(rx * rx + rz * rz)
        if (r <= 11.5) continue
        var ix = Math.round(rx), iz = Math.round(rz)
        if (!W.insideIsland(isl, ix, iz)) continue
        var h = W.terrainHeight(isl, ix, iz)
        // 도로는 지표만 덮는다 (구조물이 나중에 덮어쓴다)
        put(level, cx + ix, h, cz + iz, th.path)
        // 2칸 너비 느낌 — 좌우 한 칸씩 낮은 확률로
        if (W.hash2(ix + 7, iz - 3) < 0.5) {
          var ox = ix + (Math.abs(rx) > Math.abs(rz) ? 0 : 1)
          var oz = iz + (Math.abs(rx) > Math.abs(rz) ? 1 : 0)
          if (W.insideIsland(isl, ox, oz)) put(level, cx + ox, W.terrainHeight(isl, ox, oz), cz + oz, th.path)
        }
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 4) 마을 · 포탈 제단 · 테마 구조물
  // ══════════════════════════════════════════════════════════════
  function buildVillage(level, isl, th) {
    var cx = isl.center.x, cz = isl.center.z, top = TOP_Y
    var dx, dz
    // 광장 바닥 r≤11 (테마 포장 + 고리 무늬)
    for (dx = -11; dx <= 11; dx++) {
      for (dz = -11; dz <= 11; dz++) {
        var r = Math.sqrt(dx * dx + dz * dz)
        if (r > 11.4) continue
        var id
        if (r > 10.3) id = th.pavEdge
        else if (Math.abs(r - 6.5) <= 0.55) id = th.pavEdge
        else if (Math.abs(r - 3.0) <= 0.45) id = th.pav[th.pav.length - 1]
        else {
          var n = W.hash2(dx + isl.idx * 17, dz - isl.idx * 23)
          id = th.pav[Math.floor(n * th.pav.length) % th.pav.length]
        }
        put(level, cx + dx, top, cz + dz, id)
      }
    }
    checkpoint(cx, top, cz, th.pav[Math.floor(W.hash2(isl.idx * 17, -isl.idx * 23) * th.pav.length) % th.pav.length], 'village_center')
    // 네 방향 랜턴 기둥 (±5,0) (0,±5) — 중앙 (0,0) 은 워프 지점이라 비워 둔다
    var posts = [[5, 0], [-5, 0], [0, 5], [0, -5]]
    for (var i = 0; i < posts.length; i++) {
      var px = posts[i][0], pz = posts[i][1]
      put(level, cx + px, top + 1, cz + pz, th.portalPillar)
      put(level, cx + px, top + 2, cz + pz, th.portalPillar)
      put(level, cx + px, top + 3, cz + pz, th.portalBase === 'minecraft:packed_ice' ? 'minecraft:stone_bricks' : th.portalCorner)
      put(level, cx + px, top + 4, cz + pz, th.houseLight)
    }
    // 4채의 집 — 대각선 네 모서리 (±8,±8), 문은 중앙(0,0) 쪽
    var houses = [[8, 8, -1, -1], [-8, 8, 1, -1], [-8, -8, 1, 1], [8, -8, -1, 1]]
    for (var hI = 0; hI < houses.length; hI++) {
      var hx = houses[hI][0], hz = houses[hI][1], fx = houses[hI][2], fz = houses[hI][3]
      buildHouse(level, isl, th, cx + hx, top, cz + hz, fx, fz)
    }
    // 서쪽(−8, 0) 시장 천막
    buildStall(level, th, cx - 8, top, cz)
  }

  function buildHouse(level, isl, th, hx, baseY, hz, faceX, faceZ) {
    // 5x5 집: 벽 3칸 높이(baseY+1..+3) · 지붕 baseY+4(5x5)+baseY+5(3x3) · 안쪽 문은 (faceX, faceZ) 방향 가운데
    var dx, dz, xx, zz
    for (dx = -2; dx <= 2; dx++) {
      for (dz = -2; dz <= 2; dz++) {
        var x = hx + dx, z = hz + dz
        var edge = (Math.abs(dx) === 2 || Math.abs(dz) === 2)
        put(level, x, baseY + 4, z, edge ? th.houseRoof : th.houseRoof)
      }
    }
    for (dx = -1; dx <= 1; dx++) {
      for (dz = -1; dz <= 1; dz++) put(level, hx + dx, baseY + 5, hz + dz, th.houseRoof2)
    }
    put(level, hx, baseY + 6, hz, th.portalCorner)
    for (var layer = 1; layer <= 3; layer++) {
      for (dx = -2; dx <= 2; dx++) {
        for (dz = -2; dz <= 2; dz++) {
          var isEdge = (Math.abs(dx) === 2 || Math.abs(dz) === 2)
          if (!isEdge) continue
          // 문 — 안쪽(중앙) 면 가운데 아래 2칸 비움
          if (layer <= 2) {
            if (dx === 2 * faceX && dz === 0 && faceX !== 0) continue
            if (dz === 2 * faceZ && dx === 0 && faceZ !== 0) continue
          }
          // 창 — 위층 옆면 가운데 1칸 비움
          if (layer === 2) {
            if (dx === 2 * faceX && dz === 0 && faceX !== 0) continue
            if (dz === 2 * faceZ && dx === 0 && faceZ !== 0) continue
            if (dx === 0 && (dz === -2 || dz === 2) && faceX === 0) continue
            if (dz === 0 && (dx === -2 || dx === 2) && faceZ === 0) continue
          }
          var corner = (Math.abs(dx) === 2 && Math.abs(dz) === 2)
          var id = corner ? th.houseWallAlt : th.houseWall
          put(level, hx + dx, baseY + layer, hz + dz, id)
        }
      }
    }
    // 실내 바닥 + 천장 랜턴
    put(level, hx, baseY + 1, hz, th.houseFloor)
    put(level, hx, baseY + 3, hz, th.houseLight)
    putAir(level, hx, baseY + 2, hz)
  }

  function buildStall(level, th, sx, baseY, sz) {
    var dx, dz
    for (dx = -2; dx <= 2; dx++) {
      for (dz = -2; dz <= 2; dz++) {
        var edge = (Math.abs(dx) === 2 || Math.abs(dz) === 2)
        if (edge && !(Math.abs(dx) === 2 && Math.abs(dz) === 2)) {
          put(level, sx + dx, baseY + 3, sz + dz, th.houseRoof)
        }
      }
    }
    put(level, sx, baseY + 4, sz, th.houseRoof2)
    var corners = [[-2, -2], [2, -2], [-2, 2], [2, 2]]
    for (var i = 0; i < corners.length; i++) {
      put(level, sx + corners[i][0], baseY + 1, sz + corners[i][1], th.portalPillar)
      put(level, sx + corners[i][0], baseY + 2, sz + corners[i][1], th.portalPillar)
    }
    put(level, sx, baseY + 1, sz, 'minecraft:barrel')
    put(level, sx + 1, baseY + 1, sz, 'minecraft:crafting_table')
    put(level, sx - 1, baseY + 1, sz, 'minecraft:barrel')
    put(level, sx, baseY + 3, sz, th.houseLight)
  }

  function buildPortalAltar(level, isl, th) {
    var cx = isl.center.x, cz = isl.center.z
    var px = cx + 10, pz = cz
    var baseY = TOP_Y
    var dx, dz
    // 5x5 단상
    for (dx = -2; dx <= 2; dx++) {
      for (dz = -2; dz <= 2; dz++) {
        var corner = (Math.abs(dx) === 2 && Math.abs(dz) === 2)
        put(level, px + dx, baseY, pz + dz, corner ? th.portalCorner : th.portalBase)
        putAir(level, px + dx, baseY + 1, pz + dz)
        putAir(level, px + dx, baseY + 2, pz + dz)
      }
    }
    // 중심 로드스톤(우클릭·근접 해금 기준 블록)
    put(level, px, baseY + 1, pz, 'minecraft:lodestone')
    checkpoint(px, baseY + 1, pz, 'minecraft:lodestone', 'portal_altar')
    // 3x3 안쪽 십자 받침
    put(level, px + 1, baseY + 1, pz, th.portalCorner)
    put(level, px - 1, baseY + 1, pz, th.portalCorner)
    put(level, px, baseY + 1, pz + 1, th.portalCorner)
    put(level, px, baseY + 1, pz - 1, th.portalCorner)
    // 네 모서리 기둥 + 등대
    var cs = [[-2, -2], [2, -2], [-2, 2], [2, 2]]
    for (var i = 0; i < cs.length; i++) {
      var ax = px + cs[i][0], az = pz + cs[i][1]
      putAir(level, ax, baseY + 1, az)
      put(level, ax, baseY + 1, az, th.portalPillar)
      put(level, ax, baseY + 2, az, th.portalPillar)
      put(level, ax, baseY + 3, az, th.portalCorner)
      put(level, ax, baseY + 4, az, th.portalLight)
    }
    // 동쪽 출구 길 서쪽 마을과 이어짐 (이미 도로가 깔림)
  }

  function footBaseY(isl, dx, dz, half) {
    var mx = TOP_Y
    var ix, iz
    for (ix = -half; ix <= half; ix++) {
      for (iz = -half; iz <= half; iz++) {
        var px = dx + ix, pz = dz + iz
        var r = Math.sqrt(px * px + pz * pz)
        if (!W.insideIsland(isl, px, pz)) continue
        var h = W.terrainHeight(isl, px, pz)
        if (h > mx) mx = h
      }
    }
    return mx
  }
  function clearAbove(level, cx, cz, dx0, dz0, half, baseY, height) {
    var ix, iz, iy
    for (ix = -half; ix <= half; ix++) {
      for (iz = -half; iz <= half; iz++) {
        for (iy = 1; iy <= height; iy++) putAir(level, cx + dx0 + ix, baseY + iy, cz + dz0 + iz)
      }
    }
  }
  function fillFoundation(level, isl, cx, cz, dx0, dz0, half, baseY, id) {
    var ix, iz, iy
    for (ix = -half; ix <= half; ix++) {
      for (iz = -half; iz <= half; iz++) {
        var px = dx0 + ix, pz = dz0 + iz
        if (!W.insideIsland(isl, px, pz)) continue
        var h = W.terrainHeight(isl, px, pz)
        for (iy = h + 1; iy < baseY; iy++) put(level, cx + px, iy, cz + pz, id)
      }
    }
  }

  function buildBossArena(level, isl, th, poi) {
    var cx = isl.center.x, cz = isl.center.z
    var dx0 = poi.dx, dz0 = poi.dz
    var baseY = footBaseY(isl, dx0, dz0, 10)
    fillFoundation(level, isl, cx, cz, dx0, dz0, 10, baseY, th.arenaFloor)
    clearAbove(level, cx, cz, dx0, dz0, 10, baseY, 9)
    var ix, iz
    // 원형 투기장 바닥 반경 9
    for (ix = -9; ix <= 9; ix++) {
      for (iz = -9; iz <= 9; iz++) {
        var r = Math.sqrt(ix * ix + iz * iz)
        if (r > 9.4) continue
        var id = th.arenaFloor
        if (r > 8.3) id = th.arenaAccent
        else if (Math.abs(r - 5.0) <= 0.55) id = th.arenaAccent
        put(level, cx + dx0 + ix, baseY, cz + dz0 + iz, id)
      }
    }
    checkpoint(cx + dx0, baseY, cz + dz0, th.arenaFloor, 'boss_arena')
    // 중앙 제단 3x3 + 코어 블록
    for (ix = -1; ix <= 1; ix++) {
      for (iz = -1; iz <= 1; iz++) put(level, cx + dx0 + ix, baseY + 1, cz + dz0 + iz, th.arenaAccent)
    }
    put(level, cx + dx0, baseY + 2, cz + dz0, th.arenaCore)
    // 기둥 4개 (대각선) + 등대
    var ps = [[-7, -7], [7, -7], [-7, 7], [7, 7]]
    for (var i = 0; i < ps.length; i++) {
      var px = cx + dx0 + ps[i][0], pz = cz + dz0 + ps[i][1]
      var k
      for (k = 1; k <= 4; k++) put(level, px, baseY + k, pz, k === 4 ? th.arenaPillar : th.arenaAccent)
      put(level, px, baseY + 5, pz, th.arenaLight)
    }
    // 입구 방향 표시 — 마을 쪽 입구에 낮은 흑요석 표석
    put(level, cx + dx0 + 0, baseY + 1, cz + dz0 + 9, 'minecraft:crying_obsidian')
  }

  function buildTrialTower(level, isl, th, poi) {
    var cx = isl.center.x, cz = isl.center.z
    var dx0 = poi.dx, dz0 = poi.dz
    var baseY = footBaseY(isl, dx0, dz0, 4)
    fillFoundation(level, isl, cx, cz, dx0, dz0, 4, baseY, th.towerWall)
    clearAbove(level, cx, cz, dx0, dz0, 4, baseY, 24)
    var ix, iz, iy
    // 7x7 기단
    for (ix = -3; ix <= 3; ix++) {
      for (iz = -3; iz <= 3; iz++) {
        put(level, cx + dx0 + ix, baseY, cz + dz0 + iz, (Math.abs(ix) === 3 || Math.abs(iz) === 3) ? th.towerPillar : th.towerFloor)
      }
    }
    // 4층 몸체 — 벽 4칸 높이씩 4층 (baseY+1 .. baseY+16)
    for (iy = 1; iy <= 16; iy++) {
      var isFloor = (iy % 4 === 0)
      for (ix = -3; ix <= 3; ix++) {
        for (iz = -3; iz <= 3; iz++) {
          var edge = (Math.abs(ix) === 3 || Math.abs(iz) === 3)
          if (!edge) {
            if (isFloor) put(level, cx + dx0 + ix, baseY + iy, cz + dz0 + iz, th.towerFloor)
            continue
          }
          var corner = (Math.abs(ix) === 3 && Math.abs(iz) === 3)
          var id = corner ? th.towerPillar : (iy % 2 === 0 ? th.towerAlt : th.towerWall)
          // 남쪽(+z) 입구 — 아래 2칸 뚫음
          if (iz === 3 && ix === 0 && iy <= 2) continue
          // 각 층 중간 창 — 동서남북 가운데 1칸
          if (!corner && (iy % 4 === 2)) {
            if ((iz === 3 || iz === -3) && ix === 0) continue
            if ((ix === 3 || ix === -3) && iz === 0) continue
          }
          put(level, cx + dx0 + ix, baseY + iy, cz + dz0 + iz, id)
        }
      }
    }
    // 옥탑 — 7x7 마감 + 총안 + 중앙 등대 기둥
    for (ix = -3; ix <= 3; ix++) {
      for (iz = -3; iz <= 3; iz++) put(level, cx + dx0 + ix, baseY + 17, cz + dz0 + iz, th.towerWall)
    }
    for (ix = -2; ix <= 2; ix++) {
      for (iz = -2; iz <= 2; iz++) {
        if (Math.abs(ix) === 2 && Math.abs(iz) === 2) put(level, cx + dx0 + ix, baseY + 18, cz + dz0 + iz, th.towerPillar)
      }
    }
    put(level, cx + dx0, baseY + 18, cz + dz0, th.towerPillar)
    put(level, cx + dx0, baseY + 19, cz + dz0, th.towerPillar)
    put(level, cx + dx0, baseY + 20, cz + dz0, th.towerTop)
    checkpoint(cx + dx0, baseY + 20, cz + dz0, th.towerTop, 'trial_tower_top')
    // 입구 양옆 랜턴
    put(level, cx + dx0 - 1, baseY + 3, cz + dz0 + 3, th.towerLight)
    put(level, cx + dx0 + 1, baseY + 3, cz + dz0 + 3, th.towerLight)
  }

  function buildEliteLair(level, isl, th, poi) {
    var cx = isl.center.x, cz = isl.center.z
    var dx0 = poi.dx, dz0 = poi.dz
    var baseY = footBaseY(isl, dx0, dz0, 6)
    fillFoundation(level, isl, cx, cz, dx0, dz0, 6, baseY, th.eliteFloor)
    clearAbove(level, cx, cz, dx0, dz0, 6, baseY, 12)
    var ix, iz, iy
    // 11x11 기단(모서리 깎은 팔각형 느낌)
    for (ix = -5; ix <= 5; ix++) {
      for (iz = -5; iz <= 5; iz++) {
        if (Math.abs(ix) === 5 && Math.abs(iz) === 5) continue
        var border = (Math.abs(ix) === 5 || Math.abs(iz) === 5)
        put(level, cx + dx0 + ix, baseY, cz + dz0 + iz, border ? th.elitePillar : th.eliteFloor)
      }
    }
    checkpoint(cx + dx0, baseY, cz + dz0, th.eliteFloor, 'elite_lair')
    // 낮은 담(2칸) + 남쪽 입구
    for (iy = 1; iy <= 2; iy++) {
      for (ix = -5; ix <= 5; ix++) {
        for (iz = -5; iz <= 5; iz++) {
          var isEdge = (Math.abs(ix) === 5 || Math.abs(iz) === 5)
          if (!isEdge) continue
          if (Math.abs(ix) === 5 && Math.abs(iz) === 5) continue
          if (iz === 5 && ix >= -1 && ix <= 1) continue
          put(level, cx + dx0 + ix, baseY + iy, cz + dz0 + iz, iy === 2 ? th.elitePillar : th.eliteWall)
        }
      }
    }
    // 네 모서리 기둥 5칸 + 등대
    var ps = [[-4, -4], [4, -4], [-4, 4], [4, 4]]
    for (var i = 0; i < ps.length; i++) {
      var ax = cx + dx0 + ps[i][0], az = cz + dz0 + ps[i][1]
      for (iy = 1; iy <= 5; iy++) put(level, ax, baseY + iy, az, iy >= 4 ? th.elitePillar : th.eliteWall)
      put(level, ax, baseY + 6, az, th.eliteLight)
    }
    // 중앙 3x3 단상 + 코어
    for (ix = -1; ix <= 1; ix++) {
      for (iz = -1; iz <= 1; iz++) put(level, cx + dx0 + ix, baseY + 1, cz + dz0 + iz, th.elitePillar)
    }
    put(level, cx + dx0, baseY + 2, cz + dz0, th.eliteCore)
    put(level, cx + dx0 - 3, baseY + 1, cz + dz0, th.eliteLight)
    put(level, cx + dx0 + 3, baseY + 1, cz + dz0, th.eliteLight)
  }

  function buildShinigamiSite(level, isl, th, poi) {
    var cx = isl.center.x, cz = isl.center.z
    var dx0 = poi.dx, dz0 = poi.dz
    var baseY = footBaseY(isl, dx0, dz0, 5)
    fillFoundation(level, isl, cx, cz, dx0, dz0, 5, baseY, th.shrineFloor)
    clearAbove(level, cx, cz, dx0, dz0, 5, baseY, 14)
    var ix, iz, iy
    for (ix = -4; ix <= 4; ix++) {
      for (iz = -4; iz <= 4; iz++) {
        var r = Math.sqrt(ix * ix + iz * iz)
        if (r > 4.6) continue
        var id = th.shrineFloor
        if (r > 3.7) id = th.shrineWall
        put(level, cx + dx0 + ix, baseY, cz + dz0 + iz, id)
      }
    }
    checkpoint(cx + dx0, baseY, cz + dz0, th.shrineFloor, 'shinigami_site')
    // 네 모서리 흑석 기둥 6칸 + 영혼랜턴
    var ps = [[-3, -3], [3, -3], [-3, 3], [3, 3]]
    for (var i = 0; i < ps.length; i++) {
      var ax = cx + dx0 + ps[i][0], az = cz + dz0 + ps[i][1]
      for (iy = 1; iy <= 6; iy++) put(level, ax, baseY + iy, az, iy >= 5 ? th.shrinePillar : th.shrineWall)
      put(level, ax, baseY + 7, az, th.shrineLight)
    }
    // 중앙 코어 + 영혼불 제단
    put(level, cx + dx0, baseY + 1, cz + dz0, th.shrinePillar)
    put(level, cx + dx0, baseY + 2, cz + dz0, th.shrineCore)
    var fires = [[-2, 0], [2, 0], [0, -2], [0, 2]]
    for (var j = 0; j < fires.length; j++) {
      put(level, cx + dx0 + fires[j][0], baseY + 1, cz + dz0 + fires[j][1], th.shrineSoil)
      put(level, cx + dx0 + fires[j][0], baseY + 2, cz + dz0 + fires[j][1], 'minecraft:soul_fire')
    }
    // 뼈 기둥 아치 2개
    var bx = cx + dx0, bz = cz + dz0
    put(level, bx - 1, baseY + 1, bz - 4, 'minecraft:bone_block')
    put(level, bx + 1, baseY + 1, bz - 4, 'minecraft:bone_block')
    put(level, bx - 1, baseY + 2, bz - 4, 'minecraft:bone_block')
    put(level, bx + 1, baseY + 2, bz - 4, 'minecraft:bone_block')
  }

  // ── 사냥터 테마 랜드마크 ──────────────────────────────────────
  function buildHuntLandmark(level, isl, th, poi) {
    var cx = isl.center.x, cz = isl.center.z
    var px = poi.x, pz = poi.z
    var baseY = footBaseY(isl, poi.dx, poi.dz, 3)
    var style = isl.style
    var tag = poi.tag
    if (style === 'sakura_mushroom') {
      if (tag === 'hunt1') { clearArea(level, px, pz, 5, baseY, 6); cherryGrove(level, px, pz, baseY, isl, 7) }
      else if (tag === 'hunt2') { clearArea(level, px, pz, 6, baseY, 8); giantMushrooms(level, px, pz, baseY, isl, 5) }
      else {
        var spB = footBaseY(isl, poi.dx, poi.dz, 5)
        clearArea(level, px, pz, 5, spB, 6)
        fillFoundation(level, isl, cx, cz, poi.dx, poi.dz, 5, spB, 'minecraft:sand')
        buildSmallPond(level, px, pz, spB, 5)
        amethystSpire(level, px - 3, pz + 2, spB, 4)
        cherryGrove(level, px + 4, pz - 3, spB, isl, 3)
      }
    } else if (style === 'dark_pumpkin') {
      if (tag === 'hunt1') { clearArea(level, px, pz, 6, baseY, 8); darkGrove(level, px, pz, baseY, isl, 6) }
      else if (tag === 'hunt2') { clearArea(level, px, pz, 5, baseY, 4); pumpkinPatch(level, isl, px, pz, baseY) }
      else { clearArea(level, px, pz, 5, baseY, 6); darkGrove(level, px, pz, baseY, isl, 3); boulders(level, px + 3, pz, baseY, 3) }
    } else if (style === 'rock_savanna') {
      if (tag === 'hunt1') { clearArea(level, px, pz, 5, baseY, 6); boulders(level, px, pz, baseY, 5); acaciaGrove(level, px, pz, baseY, isl, 2) }
      else if (tag === 'hunt2') { clearArea(level, px, pz, 6, baseY, 6); acaciaGrove(level, px, pz, baseY, isl, 5) }
      else { clearArea(level, px, pz, 5, baseY, 8); terracottaSpires(level, px, pz, baseY) }
    } else if (style === 'desert_pyramid') {
      if (tag === 'hunt1') { clearArea(level, px, pz, 5, baseY, 5); cactusGrove(level, px, pz, baseY, isl, 8) }
      else if (tag === 'hunt2') { buildPyramid(level, isl, px, pz, baseY) }
      else { clearArea(level, px, pz, 5, baseY, 5); boneArches(level, px, pz, baseY) }
    } else if (style === 'frozen_peaks') {
      if (tag === 'hunt1') { clearArea(level, px, pz, 5, baseY, 8); spruceGrove(level, px, pz, baseY, isl, 6) }
      else if (tag === 'hunt2') { clearArea(level, px, pz, 6, baseY, 12); iceSpires(level, px, pz, baseY) }
      else {
        var fpB = footBaseY(isl, poi.dx, poi.dz, 6)
        clearArea(level, px, pz, 6, fpB, 4)
        fillFoundation(level, isl, cx, cz, poi.dx, poi.dz, 6, fpB, 'minecraft:snow_block')
        buildFrozenPond(level, px, pz, fpB)
        spruceGrove(level, px + 4, pz + 3, fpB, isl, 3)
      }
    } else if (style === 'cursed_grave') {
      if (tag === 'hunt1') { clearArea(level, px, pz, 5, baseY, 4); graveyard(level, px, pz, baseY) }
      else if (tag === 'hunt2') { clearArea(level, px, pz, 5, baseY, 5); soulFireField(level, px, pz, baseY) }
      else { clearArea(level, px, pz, 5, baseY, 6); basaltSpires(level, px, pz, baseY) }
    } else if (style === 'ruined_factory') {
      if (tag === 'hunt1') { clearArea(level, px, pz, 6, baseY, 8); brokenRuins(level, px, pz, baseY) }
      else if (tag === 'hunt2') {
        var fB = footBaseY(isl, poi.dx, poi.dz, 6)
        clearArea(level, px, pz, 6, fB, 12)
        fillFoundation(level, isl, cx, cz, poi.dx, poi.dz, 6, fB, 'minecraft:stone_bricks')
        oldFactory(level, px, pz, fB)
      }
      else { clearArea(level, px, pz, 5, baseY, 5); oreMine(level, px, pz, baseY) }
    } else if (style === 'dragon_jungle') {
      if (tag === 'hunt1') { clearArea(level, px, pz, 6, baseY, 14); giantJungleTrees(level, px, pz, baseY, isl, 4) }
      else if (tag === 'hunt2') {
        var dspB = footBaseY(isl, poi.dx, poi.dz, 8)
        clearArea(level, px, pz, 8, dspB, 6)
        fillFoundation(level, isl, cx, cz, poi.dx, poi.dz, 8, dspB - 1, 'minecraft:sand')
        buildDeepSeaPool(level, px, pz, dspB)
      }
      else { clearArea(level, px, pz, 6, baseY, 16); giantJungleTrees(level, px, pz, baseY, isl, 2, true) }
    }
  }
  function clearArea(level, cx, cz, half, baseY, height) {
    var ix, iz, iy
    for (ix = -half; ix <= half; ix++) {
      for (iz = -half; iz <= half; iz++) {
        for (iy = 1; iy <= height; iy++) putAir(level, cx + ix, baseY + iy, cz + iz)
      }
    }
  }

  // ── 작은 나무 · 바위 · 테마 장식 ─────────────────────────────
  function treeBroad(level, x, baseY, z, trunkH, trunkId, leafId, leafR) {
    var iy, ix, iz
    for (iy = 1; iy <= trunkH; iy++) put(level, x, baseY + iy, z, trunkId)
    var cy = baseY + trunkH
    for (iy = -1; iy <= 1; iy++) {
      var rr = (iy === 0) ? leafR : leafR - 1
      for (ix = -rr; ix <= rr; ix++) {
        for (iz = -rr; iz <= rr; iz++) {
          if (ix * ix + iz * iz > rr * rr + 1) continue
          var lx = x + ix, ly = cy + iy + 1, lz = z + iz
          if (Math.abs(ix) <= 1 && Math.abs(iz) <= 1 && iy < 1) continue
          put(level, lx, ly, lz, leafId)
        }
      }
    }
    put(level, x, cy + 2, z, leafId)
    checkpoint(x, baseY + 1, z, trunkId, 'tree')
  }
  function treePine(level, x, baseY, z, trunkH, trunkId, leafId) {
    var iy, ix, iz, layer
    for (iy = 1; iy <= trunkH; iy++) put(level, x, baseY + iy, z, trunkId)
    var layers = Math.floor(trunkH / 2) + 2
    for (layer = 0; layer < layers; layer++) {
      var ly = baseY + trunkH - layers + layer + 2
      var rr = Math.max(0, Math.floor((layers - layer) / 2))
      if (layer === layers - 1) rr = 0
      for (ix = -rr; ix <= rr; ix++) {
        for (iz = -rr; iz <= rr; iz++) {
          if (Math.abs(ix) + Math.abs(iz) > rr + 1) continue
          put(level, x + ix, ly, z + iz, leafId)
        }
      }
    }
  }
  function giantMushroom(level, x, baseY, z, stemH, capId) {
    var iy, ix, iz
    for (iy = 1; iy <= stemH; iy++) put(level, x, baseY + iy, z, 'minecraft:mushroom_stem')
    var cy = baseY + stemH
    for (ix = -2; ix <= 2; ix++) {
      for (iz = -2; iz <= 2; iz++) {
        if (Math.abs(ix) === 2 && Math.abs(iz) === 2) continue
        put(level, x + ix, cy + 1, z + iz, capId)
      }
    }
    for (ix = -1; ix <= 1; ix++) {
      for (iz = -1; iz <= 1; iz++) {
        put(level, x + ix, cy + 2, z + iz, capId)
      }
    }
    put(level, x, cy + 3, z, capId)
  }
  function cherryGrove(level, px, pz, baseY, isl, count) {
    for (var i = 0; i < count; i++) {
      var ox = rndInt(-4, 4), oz = rndInt(-4, 4)
      if (ox === 0 && oz === 0) ox = 1
      var h = groundY(level, isl, px + ox, pz + oz, baseY)
      treeBroad(level, px + ox, h, pz + oz, rndInt(4, 6), 'minecraft:cherry_log', 'minecraft:cherry_leaves', rndInt(2, 3))
    }
    pinkPetals(level, isl, px, pz, baseY, 14)
  }
  function pinkPetals(level, isl, px, pz, baseY, n) {
    for (var i = 0; i < n; i++) {
      var ox = rndInt(-5, 5), oz = rndInt(-5, 5)
      var h = groundY(level, isl, px + ox, pz + oz, baseY)
      // 나무 줄기·구조물이 이미 선 자리는 덮지 않는다
      if (blockIdAt(level, px + ox, h + 1, pz + oz) !== 'minecraft:air') continue
      put(level, px + ox, h + 1, pz + oz, 'minecraft:pink_petals')
    }
  }
  function giantMushrooms(level, px, pz, baseY, isl, count) {
    for (var i = 0; i < count; i++) {
      var ox = i === 0 ? 0 : rndInt(-5, 5), oz = i === 0 ? 0 : rndInt(-5, 5)
      var h = groundY(level, isl, px + ox, pz + oz, baseY)
      giantMushroom(level, px + ox, h, pz + oz, rndInt(3, 5), i % 2 === 0 ? 'minecraft:red_mushroom_block' : 'minecraft:brown_mushroom_block')
    }
  }
  function pumpkinPatch(level, isl, px, pz, baseY) {
    var mats = ['minecraft:pumpkin', 'minecraft:carved_pumpkin', 'minecraft:jack_o_lantern', 'minecraft:pumpkin']
    var i, ox, oz, h
    for (i = 0; i < 18; i++) {
      ox = rndInt(-5, 5); oz = rndInt(-5, 5)
      h = groundY(level, isl, px + ox, pz + oz, baseY)
      put(level, px + ox, h + 1, pz + oz, mats[i % mats.length])
      if (blockIdAt(level, px + ox, h + 1, pz + oz) === 'minecraft:air') continue
    }
    // 호박 더미 + 건초 바일
    put(level, px + 1, baseY + 1, pz + 1, 'minecraft:hay_block')
    put(level, px + 1, baseY + 2, pz + 1, 'minecraft:hay_block')
    put(level, px - 1, baseY + 1, pz - 1, 'minecraft:jack_o_lantern')
    checkpoint(px + 1, baseY + 1, pz + 1, 'minecraft:hay_block', 'pumpkin_patch')
  }
  function darkGrove(level, px, pz, baseY, isl, count) {
    for (var i = 0; i < count; i++) {
      var ox = rndInt(-5, 5), oz = rndInt(-5, 5)
      if (ox === 0 && oz === 0) ox = 1
      var h = groundY(level, isl, px + ox, pz + oz, baseY)
      treeBroad(level, px + ox, h, pz + oz, rndInt(5, 7), 'minecraft:dark_oak_log', 'minecraft:dark_oak_leaves', rndInt(2, 3))
    }
  }
  function acaciaGrove(level, px, pz, baseY, isl, count) {
    for (var i = 0; i < count; i++) {
      var ox = rndInt(-5, 5), oz = rndInt(-5, 5)
      if (ox === 0 && oz === 0) ox = 1
      var h = groundY(level, isl, px + ox, pz + oz, baseY)
      treeBroad(level, px + ox, h, pz + oz, rndInt(4, 6), 'minecraft:acacia_log', 'minecraft:acacia_leaves', rndInt(2, 3))
    }
  }
  function spruceGrove(level, px, pz, baseY, isl, count) {
    for (var i = 0; i < count; i++) {
      var ox = rndInt(-5, 5), oz = rndInt(-5, 5)
      if (ox === 0 && oz === 0) ox = 1
      var h = groundY(level, isl, px + ox, pz + oz, baseY)
      treePine(level, px + ox, h, pz + oz, rndInt(6, 9), 'minecraft:spruce_log', 'minecraft:spruce_leaves')
    }
  }
  function boulders(level, px, pz, baseY, count) {
    var mats = ['minecraft:stone', 'minecraft:mossy_cobblestone', 'minecraft:tuff', 'minecraft:cobblestone']
    for (var i = 0; i < count; i++) {
      var ox = rndInt(-4, 4), oz = rndInt(-4, 4)
      var m = mats[i % mats.length]
      var b = localY(level, px + ox, pz + oz, baseY)
      put(level, px + ox, b + 1, pz + oz, m)
      put(level, px + ox + 1, b + 1, pz + oz, m)
      put(level, px + ox, b + 2, pz + oz, m)
      if (i % 2 === 0) put(level, px + ox, b + 1, pz + oz + 1, m)
    }
  }
  function terracottaSpires(level, px, pz, baseY) {
    var mats = ['minecraft:terracotta', 'minecraft:red_sandstone', 'minecraft:orange_terracotta', 'minecraft:sandstone']
    for (var i = 0; i < 5; i++) {
      var ox = rndInt(-4, 4), oz = rndInt(-4, 4)
      var hgt = rndInt(3, 7)
      var m = mats[i % mats.length]
      var b = localY(level, px + ox, pz + oz, baseY)
      for (var k = 1; k <= hgt; k++) put(level, px + ox, b + k, pz + oz, m)
    }
  }
  function cactusGrove(level, px, pz, baseY, isl, count) {
    for (var i = 0; i < count; i++) {
      var ox = rndInt(-5, 5), oz = rndInt(-5, 5)
      var h = groundY(level, isl, px + ox, pz + oz, baseY)
      var hgt = rndInt(2, 4)
      for (var k = 1; k <= hgt; k++) put(level, px + ox, h + k, pz + oz, 'minecraft:cactus')
    }
  }
  function boneArches(level, px, pz, baseY) {
    var ix
    for (ix = -3; ix <= 3; ix++) {
      put(level, px + ix, baseY + 1, pz - 3, 'minecraft:bone_block')
      put(level, px + ix, baseY + 1, pz + 3, 'minecraft:bone_block')
    }
    for (var side = -1; side <= 1; side += 2) {
      put(level, px - 3, baseY + 2, pz + side * 3, 'minecraft:bone_block')
      put(level, px + 3, baseY + 2, pz + side * 3, 'minecraft:bone_block')
      put(level, px - 3, baseY + 3, pz + side * 3, 'minecraft:bone_block')
      put(level, px + 3, baseY + 3, pz + side * 3, 'minecraft:bone_block')
    }
  }
  function iceSpires(level, px, pz, baseY) {
    var mats = ['minecraft:packed_ice', 'minecraft:blue_ice', 'minecraft:ice']
    for (var i = 0; i < 6; i++) {
      var ox = rndInt(-4, 4), oz = rndInt(-4, 4)
      var hgt = rndInt(5, 11)
      var m = mats[i % mats.length]
      var b = localY(level, px + ox, pz + oz, baseY)
      for (var k = 1; k <= hgt; k++) {
        var w = k > hgt - 2 ? 0 : ((k < 3) ? 1 : 0)
        put(level, px + ox, b + k, pz + oz, m)
        if (w) {
          put(level, px + ox + 1, b + k, pz + oz, m)
          put(level, px + ox, b + k, pz + oz + 1, m)
        }
      }
    }
  }
  function graveyard(level, px, pz, baseY) {
    var i, ox, oz, b
    for (i = 0; i < 14; i++) {
      ox = rndInt(-4, 4); oz = rndInt(-4, 4)
      b = localY(level, px + ox, pz + oz, baseY)
      put(level, px + ox, b + 1, pz + oz, 'minecraft:stone_brick_slab')
      if (i % 3 === 0) put(level, px + ox, b + 2, pz + oz, 'minecraft:cobblestone_wall')
      if (i % 4 === 0) put(level, px + ox + 1, b + 1, pz + oz, 'minecraft:soul_lantern')
    }
    for (i = 0; i < 6; i++) {
      ox = rndInt(-4, 4); oz = rndInt(-4, 4)
      put(level, px + ox, localY(level, px + ox, pz + oz, baseY) + 1, pz + oz, 'minecraft:dead_bush')
    }
  }
  function soulFireField(level, px, pz, baseY) {
    var i, ox, oz, b
    for (i = 0; i < 8; i++) {
      ox = rndInt(-4, 4); oz = rndInt(-4, 4)
      b = localY(level, px + ox, pz + oz, baseY)
      put(level, px + ox, b + 1, pz + oz, 'minecraft:soul_soil')
      put(level, px + ox, b + 2, pz + oz, 'minecraft:soul_fire')
    }
    for (i = 0; i < 4; i++) {
      ox = rndInt(-4, 4); oz = rndInt(-4, 4)
      b = localY(level, px + ox, pz + oz, baseY)
      put(level, px + ox, b + 1, pz + oz, 'minecraft:polished_blackstone')
      put(level, px + ox, b + 2, pz + oz, 'minecraft:polished_blackstone_bricks')
    }
  }
  function basaltSpires(level, px, pz, baseY) {
    for (var i = 0; i < 5; i++) {
      var ox = rndInt(-4, 4), oz = rndInt(-4, 4)
      var hgt = rndInt(3, 8)
      var b = localY(level, px + ox, pz + oz, baseY)
      for (var k = 1; k <= hgt; k++) put(level, px + ox, b + k, pz + oz, 'minecraft:basalt')
      if (i % 2 === 0) put(level, px + ox, b + hgt + 1, pz + oz, 'minecraft:soul_fire')
    }
  }
  function brokenRuins(level, px, pz, baseY) {
    var ps = [[-4, -3, 5], [4, -2, 7], [-3, 4, 3], [3, 3, 6], [0, -5, 4]]
    for (var i = 0; i < ps.length; i++) {
      var ax = px + ps[i][0], az = pz + ps[i][1], hgt = ps[i][2]
      var b = localY(level, ax, az, baseY)
      for (var k = 1; k <= hgt; k++) put(level, ax, b + k, az, (k % 2 === 0) ? 'minecraft:mossy_stone_bricks' : 'minecraft:stone_bricks')
    }
    // 무너진 담장 조각
    var ix, wb
    for (ix = -2; ix <= 2; ix++) {
      wb = localY(level, px + ix, pz + 5, baseY)
      put(level, px + ix, wb + 1, pz + 5, 'minecraft:stone_bricks')
      if (ix % 2 === 0) put(level, px + ix, wb + 2, pz + 5, 'minecraft:mossy_stone_bricks')
    }
    for (ix = -1; ix <= 1; ix++) {
      wb = localY(level, px + ix, pz - 1, baseY)
      put(level, px + ix, wb + 1, pz - 1, 'minecraft:cracked_stone_bricks')
    }
  }
  function oldFactory(level, px, pz, baseY) {
    var ix, iz, iy
    // 11x11 석조 바닥
    for (ix = -5; ix <= 5; ix++) {
      for (iz = -5; iz <= 5; iz++) {
        var r = Math.sqrt(ix * ix + iz * iz)
        if (r > 6.2) continue
        put(level, px + ix, baseY, pz + iz, ((ix + iz) % 2 === 0) ? 'minecraft:stone_bricks' : 'minecraft:polished_andesite')
      }
    }
    // 굴뚝 2개 (3x3, 높이 9)
    var stacks = [[-3, -3], [3, 2]]
    for (var s = 0; s < stacks.length; s++) {
      var sx = px + stacks[s][0], sz = pz + stacks[s][1]
      for (iy = 1; iy <= 9; iy++) {
        for (ix = -1; ix <= 1; ix++) {
          for (iz = -1; iz <= 1; iz++) {
            if (ix === 0 && iz === 0) continue
            put(level, sx + ix, baseY + iy, sz + iz, iy > 7 ? 'minecraft:deepslate_bricks' : 'minecraft:stone_bricks')
          }
        }
      }
      put(level, sx, baseY + 8, sz, 'minecraft:stone_bricks')
      put(level, sx, baseY + 9, sz, 'minecraft:campfire')
    }
    // 작업대·화로·모루
    put(level, px, baseY + 1, pz, 'minecraft:blast_furnace')
    put(level, px + 1, baseY + 1, pz, 'minecraft:smoker')
    put(level, px - 1, baseY + 1, pz, 'minecraft:cauldron')
    put(level, px, baseY + 1, pz + 1, 'minecraft:anvil')
    put(level, px + 4, baseY + 1, pz - 3, 'minecraft:iron_block')
    put(level, px + 4, baseY + 2, pz - 3, 'minecraft:iron_block')
    checkpoint(px - 4, baseY + 9, pz - 3, 'minecraft:deepslate_bricks', 'factory_stack')
  }
  function oreMine(level, px, pz, baseY) {
    // 광산 입구 — 원목 문틀 + 석탄/철 광석 블록 더미
    put(level, px - 2, baseY + 1, pz, 'minecraft:oak_log')
    put(level, px + 2, baseY + 1, pz, 'minecraft:oak_log')
    put(level, px - 2, baseY + 2, pz, 'minecraft:oak_log')
    put(level, px + 2, baseY + 2, pz, 'minecraft:oak_log')
    put(level, px - 2, baseY + 3, pz, 'minecraft:oak_log')
    put(level, px - 1, baseY + 3, pz, 'minecraft:oak_log')
    put(level, px, baseY + 3, pz, 'minecraft:oak_log')
    put(level, px + 1, baseY + 3, pz, 'minecraft:oak_log')
    put(level, px + 2, baseY + 3, pz, 'minecraft:oak_log')
    put(level, px - 1, baseY + 1, pz - 1, 'minecraft:coal_block')
    put(level, px + 1, baseY + 1, pz - 1, 'minecraft:raw_iron_block')
    put(level, px, baseY + 1, pz - 2, 'minecraft:coal_block')
    put(level, px, baseY + 1, pz + 2, 'minecraft:iron_block')
  }
  function buildSmallPond(level, px, pz, baseY, rad) {
    var ix, iz
    for (ix = -rad; ix <= rad; ix++) {
      for (iz = -rad; iz <= rad; iz++) {
        var r = Math.sqrt(ix * ix + iz * iz)
        if (r > rad) continue
        if (r > rad - 1.2) put(level, px + ix, baseY, pz + iz, 'minecraft:sand')
        else put(level, px + ix, baseY - 1, pz + iz, 'minecraft:water')
      }
    }
    put(level, px + 1, baseY - 1, pz, 'minecraft:lily_pad')
    put(level, px - 2, baseY - 1, pz + 1, 'minecraft:lily_pad')
  }
  function amethystSpire(level, x, baseY, z, hgt) {
    var iy
    for (iy = 1; iy <= hgt; iy++) put(level, x, baseY + iy, z, iy === 1 ? 'minecraft:budding_amethyst' : 'minecraft:amethyst_block')
    put(level, x + 1, baseY + 1, z, 'minecraft:amethyst_block')
    put(level, x, baseY + 1, z + 1, 'minecraft:amethyst_block')
  }
  function buildSmallPondOrLake(level, px, pz, baseY, rad) { buildSmallPond(level, px, pz, baseY, rad) }
  function buildFrozenPond(level, px, pz, baseY) {
    var ix, iz
    for (ix = -6; ix <= 6; ix++) {
      for (iz = -6; iz <= 6; iz++) {
        var r = Math.sqrt(ix * ix + iz * iz)
        if (r > 6.2) continue
        if (r > 5.0) put(level, px + ix, baseY, pz + iz, 'minecraft:snow_block')
        else put(level, px + ix, baseY, pz + iz, (r < 2.5) ? 'minecraft:blue_ice' : 'minecraft:ice')
      }
    }
  }
  function buildDeepSeaPool(level, px, pz, baseY) {
    var ix, iz, iy
    for (ix = -8; ix <= 8; ix++) {
      for (iz = -8; iz <= 8; iz++) {
        var r = Math.sqrt(ix * ix + iz * iz)
        if (r > 8.4) continue
        if (r > 7.0) { put(level, px + ix, baseY, pz + iz, 'minecraft:sand'); continue }
        // 분지 — 바닥 prismarine, 물 2칸
        put(level, px + ix, baseY - 2, pz + iz, (r < 4) ? 'minecraft:prismarine_bricks' : 'minecraft:prismarine')
        put(level, px + ix, baseY - 1, pz + iz, 'minecraft:water')
        put(level, px + ix, baseY, pz + iz, 'minecraft:water')
        if (r < 4.5 && ((ix + iz) % 3 === 0)) put(level, px + ix, baseY - 1, pz + iz, 'minecraft:seagrass')
      }
    }
    // 심해 등대 기둥
    for (iy = 1; iy <= 3; iy++) put(level, px + 6, baseY + iy, pz - 5, 'minecraft:dark_prismarine')
    put(level, px + 6, baseY + 4, pz - 5, 'minecraft:sea_lantern')
    put(level, px - 4, baseY - 1, pz + 4, 'minecraft:sea_pickle')
    checkpoint(px + 6, baseY + 4, pz - 5, 'minecraft:sea_lantern', 'deep_sea_beacon')
  }
  function buildPyramid(level, isl, px, pz, baseY) {
    var ix, iz, iy
    var layers = 7
    // 15x15 바닥을 평평하게 고른다
    var bY = baseY
    for (ix = -8; ix <= 8; ix++) {
      for (iz = -8; iz <= 8; iz++) {
        var h = groundY(level, isl, px + ix, pz + iz, baseY)
        if (h > bY) bY = h
      }
    }
    fillFoundation(level, isl, isl.center.x, isl.center.z, (px - isl.center.x), (pz - isl.center.z), 8, bY, 'minecraft:sandstone')
    clearAbove(level, px, pz, 0, 0, 8, bY, 12)
    for (iy = 0; iy < layers; iy++) {
      var half = 7 - iy
      for (ix = -half; ix <= half; ix++) {
        for (iz = -half; iz <= half; iz++) {
          put(level, px + ix, bY + iy, pz + iz, ((ix + iz + iy) % 3 === 0) ? 'minecraft:smooth_sandstone' : 'minecraft:sandstone')
        }
      }
    }
    put(level, px, bY + layers, pz, 'minecraft:gold_block')
    // 남쪽 입구 통로 (3칸 깊이 2칸 높이)
    var k
    for (k = 0; k < 3; k++) {
      putAir(level, px, bY, pz + 7 - k)
      putAir(level, px, bY + 1, pz + 7 - k)
    }
    put(level, px, bY + 1, pz + 3, 'minecraft:gold_block')
    checkpoint(px, bY + layers, pz, 'minecraft:gold_block', 'pyramid_top')
  }
  function giantJungleTrees(level, px, pz, baseY, isl, count, huge) {
    for (var i = 0; i < count; i++) {
      var ox = i === 0 ? 0 : rndInt(-6, 6), oz = i === 0 ? 0 : rndInt(-6, 6)
      var h = groundY(level, isl, px + ox, pz + oz, baseY)
      var trunkH = huge ? rndInt(14, 18) : rndInt(9, 13)
      var tx = px + ox, tz = pz + oz
      var iy, ix, iz
      // 2x2 원목 기둥
      for (iy = 1; iy <= trunkH; iy++) {
        put(level, tx, h + iy, tz, 'minecraft:jungle_log')
        put(level, tx + 1, h + iy, tz, 'minecraft:jungle_log')
        put(level, tx, h + iy, tz + 1, 'minecraft:jungle_log')
        put(level, tx + 1, h + iy, tz + 1, 'minecraft:jungle_log')
      }
      var cy = h + trunkH
      var rr = huge ? 4 : 3
      for (iy = -1; iy <= 1; iy++) {
        var r2 = iy === 0 ? rr : rr - 1
        for (ix = -r2; ix <= r2 + 1; ix++) {
          for (iz = -r2; iz <= r2 + 1; iz++) {
            if (ix * ix + iz * iz > r2 * r2 + 2) continue
            put(level, tx + ix, cy + iy + 2, tz + iz, 'minecraft:jungle_leaves')
          }
        }
      }
      // 덩굴 몇 줄기
      for (var v = 0; v < 4; v++) {
        var vx = tx + rndInt(-2, 2), vz = tz + rndInt(-2, 2)
        if (vx >= tx && vx <= tx + 1 && vz >= tz && vz <= tz + 1) continue
        var vlen = rndInt(2, 5)
        for (var k = 1; k <= vlen; k++) put(level, vx, cy + 1 - k, vz, 'minecraft:vine[north=true]')
      }
      checkpoint(tx, h + 1, tz, 'minecraft:jungle_log', 'giant_tree')
    }
  }
  // 설치할 자리의 실제 바닥 높이 — 평탄화 전 땅이 baseY 보다 높으면 그 위에 올린다(파묻힘 방지)
  function localY(level, x, z, baseY) {
    for (var y = baseY + 6; y > baseY; y--) {
      if (blockIdAt(level, x, y, z) !== 'minecraft:air') return y
    }
    return baseY
  }
  // 지표 높이 (자동 생성_root) — 지정 x,z 의 지형 높이 (섬 중심 기준)
  function groundY(level, isl, wx, wz, fallback) {
    var dx = wx - isl.center.x, dz = wz - isl.center.z
    var r = Math.sqrt(dx * dx + dz * dz)
    var sr = W.shapeRadius(isl, dx, dz)
    if (r > sr) return fallback
    var h = W.terrainHeight(isl, dx, dz)
    // 이미 구조물/광장이 있으면 지표 근처로 보정
    if (h < TOP_Y) h = TOP_Y
    return h
  }

  // ── 외곽 추락 방지 담장 — 해안선 안쪽 94~99% 고리 ────────────
  function buildOuterWall(level, isl, th) {
    var cx = isl.center.x, cz = isl.center.z
    var R = Math.ceil(isl.radius * 1.04)
    var dx, dz
    var counter = 0
    var first = null
    for (dx = -R; dx <= R; dx++) {
      for (dz = -R; dz <= R; dz++) {
        var r = Math.sqrt(dx * dx + dz * dz)
        var sr = W.shapeRadius(isl, dx, dz)
        if (r < sr * 0.968 || r > sr * 0.998) continue
        var h = W.terrainHeight(isl, dx, dz)
        var ang = Math.atan2(dz, dx)
        // 24방향(15°)마다 기둥 — 각도 격자 기준이라 한 칸 폭으로 깔끔하게 선다
        var q = (ang + Math.PI) / (Math.PI * 2) * 24
        var isPillar = Math.abs(q - Math.round(q)) < 0.045
        put(level, cx + dx, h + 1, cz + dz, th.wall)
        put(level, cx + dx, h + 2, cz + dz, isPillar ? th.wallPillar : th.wall)
        if (isPillar) {
          put(level, cx + dx, h + 3, cz + dz, th.wallPillar)
          put(level, cx + dx, h + 4, cz + dz, th.wallLight)
          counter++
        }
        if (!first && dx > 0 && Math.abs(dz) <= 2) first = { x: cx + dx, y: h + 1, z: cz + dz }
      }
    }
    if (first) checkpoint(first.x, first.y, first.z, th.wall, 'outer_wall')
  }

  // ── 산개 장식 (테마 나무 · 바위 · 꽃) ────────────────────────
  function scatterDecor(level, isl, th, spots) {
    var R = Math.ceil(isl.radius * 0.95)
    var cx = isl.center.x, cz = isl.center.z
    var tries = 260
    var placed = 0
    var target = 70
    for (var t = 0; t < tries && placed < target; t++) {
      var ang = rnd() * Math.PI * 2
      var dist = 16 + rnd() * (isl.radius * 0.72 - 16)
      var dx = Math.round(Math.cos(ang) * dist)
      var dz = Math.round(Math.sin(ang) * dist)
      if (!W.insideIsland(isl, dx, dz)) continue
      var r = Math.sqrt(dx * dx + dz * dz)
      var sr = W.shapeRadius(isl, dx, dz)
      if (r > sr * 0.90) continue
      if (onRoad(isl, dx, dz, 2.4)) continue
      if (!spotFree(spots, dx, dz, 1)) continue
      var h = W.terrainHeight(isl, dx, dz)
      var x = cx + dx, z = cz + dz
      var roll = rnd()
      var style = isl.style
      if (style === 'sakura_mushroom') {
        if (roll < 0.24) { treeBroad(level, x, h, z, rndInt(4, 6), 'minecraft:cherry_log', 'minecraft:cherry_leaves', rndInt(2, 3)); placed++ }
        else if (roll < 0.32) { giantMushroom(level, x, h, z, rndInt(2, 4), rnd() < 0.5 ? 'minecraft:red_mushroom_block' : 'minecraft:brown_mushroom_block'); placed++ }
        else if (roll < 0.62) { put(level, x, h + 1, z, th.flowers[rndInt(0, th.flowers.length - 1)]); placed++ }
        else if (roll < 0.70) { put(level, x, h + 1, z, 'minecraft:pink_petals'); placed++ }
      } else if (style === 'dark_pumpkin') {
        if (roll < 0.26) { treeBroad(level, x, h, z, rndInt(5, 7), 'minecraft:dark_oak_log', 'minecraft:dark_oak_leaves', rndInt(2, 3)); placed++ }
        else if (roll < 0.36) { put(level, x, h + 1, z, roll < 0.31 ? 'minecraft:jack_o_lantern' : 'minecraft:pumpkin'); placed++ }
        else if (roll < 0.52) { put(level, x, h + 1, z, th.flowers[rndInt(0, th.flowers.length - 1)]); placed++ }
        else if (roll < 0.60) { put(level, x, h + 1, z, 'minecraft:moss_carpet'); placed++ }
      } else if (style === 'rock_savanna') {
        if (roll < 0.20) { treeBroad(level, x, h, z, rndInt(4, 6), 'minecraft:acacia_log', 'minecraft:acacia_leaves', rndInt(2, 3)); placed++ }
        else if (roll < 0.34) { put(level, x, h + 1, z, 'minecraft:stone'); if (rnd() < 0.5) put(level, x, h + 2, z, 'minecraft:stone'); placed++ }
        else if (roll < 0.66) { put(level, x, h + 1, z, th.flowers[rndInt(0, th.flowers.length - 1)]); placed++ }
      } else if (style === 'desert_pyramid') {
        if (roll < 0.22) { var ch = rndInt(2, 4); for (var c = 1; c <= ch; c++) put(level, x, h + c, z, 'minecraft:cactus'); placed++ }
        else if (roll < 0.34) { put(level, x, h + 1, z, 'minecraft:dead_bush'); placed++ }
        else if (roll < 0.42) { put(level, x, h + 1, z, 'minecraft:sandstone'); if (rnd() < 0.5) put(level, x, h + 2, z, 'minecraft:sandstone'); placed++ }
      } else if (style === 'frozen_peaks') {
        if (roll < 0.26) { treePine(level, x, h, z, rndInt(5, 8), 'minecraft:spruce_log', 'minecraft:spruce_leaves'); placed++ }
        else if (roll < 0.38) { put(level, x, h + 1, z, roll < 0.33 ? 'minecraft:packed_ice' : 'minecraft:blue_ice'); if (rnd() < 0.5) put(level, x, h + 2, z, 'minecraft:packed_ice'); placed++ }
        else if (roll < 0.52) { put(level, x, h + 1, z, 'minecraft:fern'); placed++ }
      } else if (style === 'cursed_grave') {
        if (roll < 0.16) { put(level, x, h + 1, z, 'minecraft:stone_brick_slab'); if (rnd() < 0.4) put(level, x, h + 2, z, 'minecraft:cobblestone_wall'); placed++ }
        else if (roll < 0.30) { put(level, x, h + 1, z, 'minecraft:dead_bush'); placed++ }
        else if (roll < 0.40) { put(level, x, h + 1, z, 'minecraft:soul_soil'); put(level, x, h + 2, z, 'minecraft:soul_fire'); placed++ }
        else if (roll < 0.52) { put(level, x, h + 1, z, 'minecraft:blackstone'); if (rnd() < 0.4) put(level, x, h + 2, z, 'minecraft:blackstone'); placed++ }
      } else if (style === 'ruined_factory') {
        if (roll < 0.20) { var ph = rndInt(2, 5); for (var c2 = 1; c2 <= ph; c2++) put(level, x, h + c2, z, c2 % 2 === 0 ? 'minecraft:mossy_stone_bricks' : 'minecraft:stone_bricks'); placed++ }
        else if (roll < 0.34) { put(level, x, h + 1, z, rnd() < 0.5 ? 'minecraft:mossy_cobblestone' : 'minecraft:cobblestone'); if (rnd() < 0.4) put(level, x, h + 2, z, 'minecraft:stone'); placed++ }
        else if (roll < 0.58) { put(level, x, h + 1, z, th.flowers[rndInt(0, th.flowers.length - 1)]); placed++ }
      } else if (style === 'dragon_jungle') {
        if (roll < 0.16) { treeBroad(level, x, h, z, rndInt(6, 9), 'minecraft:jungle_log', 'minecraft:jungle_leaves', rndInt(2, 3)); placed++ }
        else if (roll < 0.34) { put(level, x, h + 1, z, rnd() < 0.5 ? 'minecraft:fern' : 'minecraft:short_grass'); placed++ }
        else if (roll < 0.42) { put(level, x, h + 1, z, 'minecraft:melon'); placed++ }
      }
      // 산개한 자리도 예약해 겹침 방지
      spots.push({ x: dx, z: dz, r: 2 })
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 5) 섬 생성 오케스트레이션
  // ══════════════════════════════════════════════════════════════
  function islandBBox(isl, pad) {
    var p = pad || 0
    return {
      x0: isl.center.x - isl.radius - p, x1: isl.center.x + isl.radius + p,
      z0: isl.center.z - isl.radius - p, z1: isl.center.z + isl.radius + p
    }
  }
  function alignChunkMin(v) { return Math.floor(v / 16) * 16 }
  function alignChunkMax(v) { return Math.floor(v / 16) * 16 + 15 }

  function clearIslandArea(server, isl) {
    // 재생성용 — 섬 영역을 공기로 비운다 (fill 한도 32,768 이하로 z 2줄씩)
    var bb = islandBBox(isl, 3)
    var z
    for (z = bb.z0; z <= bb.z1; z += 2) {
      var z1 = Math.min(bb.z1, z + 1)
      cmd(server, 'fill ' + bb.x0 + ' 40 ' + z + ' ' + bb.x1 + ' 104 ' + z1 + ' minecraft:air')
    }
  }
  function paintBiome(server, isl) {
    // fillbiome — 한 명령 32,768 블록 한도에 맞춰 z 2줄씩 (y 40..110)
    var bb = islandBBox(isl, 0)
    var z
    for (z = bb.z0; z <= bb.z1; z += 2) {
      var z1 = Math.min(bb.z1, z + 1)
      cmd(server, 'fillbiome ' + bb.x0 + ' 40 ' + z + ' ' + bb.x1 + ' 110 ' + z1 + ' ' + isl.biome)
    }
  }
  function forceloadIsland(server, isl, add) {
    var bb = islandBBox(isl, 24)
    cmd(server, 'forceload ' + (add ? 'add' : 'remove') + ' ' + alignChunkMin(bb.x0) + ' ' + alignChunkMin(bb.z0) + ' ' + alignChunkMax(bb.x1) + ' ' + alignChunkMax(bb.z1))
  }
  function preloadChunks(level, isl) {
    var bb = islandBBox(isl, 16)
    var cx0 = Math.floor(bb.x0 / 16), cx1 = Math.floor(bb.x1 / 16)
    var cz0 = Math.floor(bb.z0 / 16), cz1 = Math.floor(bb.z1 / 16)
    var cx, cz
    for (cx = cx0; cx <= cx1; cx++) {
      for (cz = cz0; cz <= cz1; cz++) {
        try { level.getBlock(cx * 16 + 8, TOP_Y, cz * 16 + 8) } catch (e) {}
      }
    }
  }

  function verifyIsland(level) {
    var bad = 0
    for (var i = 0; i < CHECKPOINTS.length; i++) {
      var c = CHECKPOINTS[i]
      if (c.id === 'ok') continue
      var got = blockIdAt(level, c.x, c.y, c.z)
      if (got !== c.id) {
        bad++
        if (bad <= 5) console.error(TAG + '생성 확인 실패 [' + c.label + '] (' + c.x + ',' + c.y + ',' + c.z + ') 기대=' + c.id + ' 실제=' + got)
      }
    }
    return bad
  }

  function buildIslandNow(server, isl, force) {
    var t0 = Date.now()
    PLACED = 0
    BUILD_ERRORS = 0
    CMD_COUNT = 0
    STATES = {}
    CHECKPOINTS = []
    RNG_STATE = (isl.idx * 7919 + 20261220) | 0
    var level = null
    try { level = server.getLevel(DIM) } catch (eL) { level = null }
    if (!level) {
      console.error(TAG + '차원 레벨을 찾지 못했습니다: ' + DIM)
      return { ok: false, id: isl.id, ms: 0, placed: 0, errors: 1, checks: 1, cmds: 0 }
    }
    var th = themeOf(isl)
    var key = W.builtFlagKey(isl.id)
    var already = false
    try { already = String(server.persistentData.getString(key) || '') === '1' } catch (eF) {}

    forceloadIsland(server, isl, true)
    preloadChunks(level, isl)
    if (force || already) clearIslandArea(server, isl)
    paintBiome(server, isl)

    buildTerrain(level, isl, th)
    var spots = reserveSpots(isl)
    buildRoads(level, isl, th)
    buildVillage(level, isl, th)
    buildPortalAltar(level, isl, th)
    // POI 구조물 — 마을·포탈 제외
    for (var i = 0; i < isl.pois.length; i++) {
      var p = isl.pois[i]
      if (p.type === 'village' || p.type === 'portal') continue
      if (p.type === 'boss') buildBossArena(level, isl, th, p)
      else if (p.type === 'trial') buildTrialTower(level, isl, th, p)
      else if (p.type === 'elite') buildEliteLair(level, isl, th, p)
      else if (p.type === 'shinigami') buildShinigamiSite(level, isl, th, p)
      else if (p.type === 'hunt') buildHuntLandmark(level, isl, th, p)
    }
    scatterDecor(level, isl, th, spots)
    buildOuterWall(level, isl, th)
    forceloadIsland(server, isl, false)

    var bad = verifyIsland(level)
    var ms = Date.now() - t0
    var ok = (bad === 0) && (BUILD_ERRORS === 0)
    console.info(TAG + '섬 생성 ' + (ok ? '완료' : '확인 실패') + ' [' + isl.id + '] — ' + ms + 'ms · 배치 ' + PLACED + ' · 명령 ' + CMD_COUNT + ' · 배치 오류 ' + BUILD_ERRORS + ' · 확인 실패 ' + bad)
    if (ok) {
      try { server.persistentData.putString(key, '1') } catch (eS) {}
    }
    return { ok: ok, id: isl.id, ms: ms, placed: PLACED, errors: BUILD_ERRORS, checks: bad, cmds: CMD_COUNT }
  }

  function isIslandBuilt(server, id) {
    var isl = W.islandById(id)
    if (!isl) return false
    if (isl.builtBy === 'legacy') {
      // 시작 섬은 새 대개편(v4) 완료 표식을 본다 — v3 는 구버전 섬이 있던 시절 표식이다
      var sk = W.STARTER_BUILT_KEY || 'rrpg_built_v4'
      try { return String(server.persistentData.getString(sk) || '') === '1' } catch (e) { return false }
    }
    try { return String(server.persistentData.getString(W.builtFlagKey(id)) || '') === '1' } catch (e2) { return false }
  }
  function ensureIsland(server, id) {
    var isl = W.islandById(id)
    if (!isl) return false
    if (isl.builtBy === 'legacy') {
      // 시작 섬은 RRPG_Server_v1.js 의 분할 생성기가 맡는다 — 준비 중이면 false
      if (isIslandBuilt(server, id)) return true
      if (typeof SRV.ensureStarter === 'function') {
        try { return !!SRV.ensureStarter(server) } catch (e0) { return false }
      }
      return false
    }
    if (isIslandBuilt(server, id)) return true
    var res = buildIslandNow(server, isl, false)
    return !!res.ok
  }
  function buildIsland(server, id, force) {
    var isl = W.islandById(id)
    if (!isl) return { ok: false, id: String(id), ms: 0, placed: 0, errors: 0, checks: 0, cmds: 0 }
    if (isl.builtBy === 'legacy') {
      // 시작 섬은 기존 RRPG_Server_v1.js 가 관리한다 (분할 생성 — 진행 중이면 아직 false)
      var ready = isIslandBuilt(server, id)
      if (!ready && typeof SRV.ensureStarter === 'function') {
        try { ready = !!SRV.ensureStarter(server) } catch (e0) { ready = false }
      }
      return { ok: !!ready, id: isl.id, ms: 0, placed: 0, errors: 0, checks: 0, cmds: 0, legacy: true }
    }
    return buildIslandNow(server, isl, !!force)
  }

  // ══════════════════════════════════════════════════════════════
  // 6) 안전지대 · 공허 구제 · 몹 레벨 다리
  // ══════════════════════════════════════════════════════════════
  function unlockedOf(p) {
    var csv = ''
    try { csv = String(p.persistentData.getString(W.UNLOCK_KEY) || '') } catch (e) { csv = '' }
    return W.parseUnlocked(csv)
  }
  // 공허 추락 시 복귀 좌표 — 가장 가까운 '해금된' 섬 마을, 없으면 시작 광장
  function rescueTarget(p) {
    var px = Number(p.x), pz = Number(p.z)
    if (!isFinite(px) || !isFinite(pz)) px = 0, pz = 0
    var unlocked = unlockedOf(p)
    var best = null, bestD = 1e18
    for (var i = 0; i < W.ISLANDS.length; i++) {
      var isl = W.ISLANDS[i]
      if (!unlocked[isl.id]) continue
      var dx = px - isl.center.x, dz = pz - isl.center.z
      var d = dx * dx + dz * dz
      if (d < bestD) { bestD = d; best = isl }
    }
    if (!best) best = W.ISLAND_BY_ID[W.STARTER_ID]
    return {
      x: best.village.x + 0.5, y: TOP_Y + 1, z: best.village.z + 0.5,
      island: best.id, name: best.villageName
    }
  }
  function islandContainingPlayer(x, z) {
    return W.islandAt(x, z, 2)
  }
  function islandHeightAt(id, x, z) {
    var isl = W.islandById(id)
    if (!isl) return TOP_Y
    if (isl.builtBy === 'legacy') return TOP_Y
    return W.terrainHeight(isl, x - isl.center.x, z - isl.center.z)
  }
  // RRPG_Server_v1 의 몹 레벨 스케일링이 테마 섬에서도 쓰도록 — 마을 안전지대 0, 바깥은 거리 비례
  function mobLevelAt(x, z) {
    var isl = W.islandAt(x, z, 0)
    if (!isl) return -1
    if (isl.builtBy === 'legacy') return -1
    var dx = Number(x) - isl.center.x, dz = Number(z) - isl.center.z
    var r = Math.sqrt(dx * dx + dz * dz)
    if (r <= SAFE_R + 0.5) return 0
    var inner = SAFE_R + 0.5, outer = isl.radius * 0.88
    var frac = (r - inner) / (outer - inner)
    if (frac < 0) frac = 0
    if (frac > 0.999) frac = 0.999
    var span = isl.maxLv - isl.minLv + 1
    return isl.minLv + Math.floor(frac * span)
  }

  // ── RRPG_Server_v1 연동 다리 등록 ─────────────────────────────
  SRV.buildIsland = buildIsland
  SRV.ensureIsland = ensureIsland
  SRV.isIslandBuilt = isIslandBuilt
  SRV.rescueTarget = rescueTarget
  SRV.isInSafeZone = function (x, z) {
    if (W.inSafeZone(x, z)) {
      // 시작 섬 광장은 RRPG_Server_v1 이 이미 판정 — 테마 섬 마을만 true 로 답한다
      return true
    }
    return false
  }
  SRV.mobLevelAt = mobLevelAt
  SRV.islandHeightAt = islandHeightAt
  SRV.lastBuild = null

  // ══════════════════════════════════════════════════════════════
  // 7) 엔티티 · 보호 · tick (플레이어별 구역 안내 · 마을 정리 · 공허 구제 폴백)
  // ══════════════════════════════════════════════════════════════
  function entityId(ent) {
    var raw = ''
    try { raw = String(ent.type) } catch (e0) {}
    if (!raw || raw.indexOf(':') < 0) { try { raw = String(ent.getType().kjs$getId()) } catch (e1) {} }
    if (!raw || raw.indexOf(':') < 0) { try { raw = String(ent.getType().location()) } catch (e2) {} }
    var s = raw.toLowerCase()
    var m = /[a-z0-9_.-]+:[a-z0-9_.\/-]+/.exec(s)
    return m ? m[0] : s
  }
  var HOSTILE_IDS = {
    'minecraft:zombie': 1, 'minecraft:husk': 1, 'minecraft:drowned': 1, 'minecraft:zombie_villager': 1,
    'minecraft:skeleton': 1, 'minecraft:stray': 1, 'minecraft:bogged': 1, 'minecraft:wither_skeleton': 1,
    'minecraft:creeper': 1, 'minecraft:spider': 1, 'minecraft:cave_spider': 1, 'minecraft:silverfish': 1,
    'minecraft:endermite': 1, 'minecraft:enderman': 1, 'minecraft:witch': 1, 'minecraft:slime': 1,
    'minecraft:magma_cube': 1, 'minecraft:blaze': 1, 'minecraft:ghast': 1, 'minecraft:phantom': 1,
    'minecraft:pillager': 1, 'minecraft:vindicator': 1, 'minecraft:evoker': 1, 'minecraft:ravager': 1,
    'minecraft:vex': 1, 'minecraft:illusioner': 1, 'minecraft:guardian': 1, 'minecraft:shulker': 1,
    'minecraft:breeze': 1
  }
  function isPlayerEntity(ent) {
    if (!ent) return false
    try { if (typeof ent.isPlayer === 'function' && ent.isPlayer()) return true } catch (e0) {}
    if (PLAYER_CLASS === null) {
      try { PLAYER_CLASS = Java.loadClass('net.minecraft.world.entity.player.Player') } catch (e1) { PLAYER_CLASS = undefined }
    }
    if (PLAYER_CLASS) { try { if (ent instanceof PLAYER_CLASS) return true } catch (e2) {} }
    return entityId(ent) === 'minecraft:player'
  }
  function isHostile(ent, id) {
    if (id === 'minecraft:wither' || id === 'minecraft:ender_dragon' || id === 'minecraft:warden' || id === 'minecraft:elder_guardian') return false
    if (HOSTILE_IDS[id]) return true
    if (MONSTER_CLASS === null) {
      try { MONSTER_CLASS = Java.loadClass('net.minecraft.world.entity.monster.Monster') } catch (e0) { MONSTER_CLASS = undefined }
    }
    if (MONSTER_CLASS) { try { if (ent instanceof MONSTER_CLASS) return true } catch (e1) {} }
    return false
  }
  function collectInto(src, out) {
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
    try { if (src.length !== undefined) for (var j = 0; j < src.length; j++) out.push(src[j]) } catch (e3) {}
  }
  function collectEntities(level) {
    var out = []
    if (!level) return out
    try { var all = level.getAllEntities(); if (all) { collectInto(all, out); if (out.length > 0) return out } } catch (e1) {}
    try { var lv = level.getEntities(); if (lv) { var all2 = typeof lv.getAll === 'function' ? lv.getAll() : lv; if (all2) collectInto(all2, out) } } catch (e2) {}
    try { if (level.entities) collectInto(level.entities, out) } catch (e3) {}
    return out
  }
  function discard(ent) {
    if (!ent) return false
    try { if (typeof ent.discard === 'function') { ent.discard(); return true } } catch (e0) {}
    try { if (typeof ent.kill === 'function') { ent.kill(); return true } } catch (e1) {}
    return false
  }
  // 테마 섬 마을 안전지대의 적대 몹 정리
  function sweepIslandVillage(server, isl) {
    var level = null
    try { level = server.getLevel(DIM) } catch (e0) { level = null }
    if (!level) return 0
    var all = collectEntities(level)
    var removed = 0
    var lim = (SAFE_R + 0.5) * (SAFE_R + 0.5)
    for (var i = 0; i < all.length; i++) {
      var ent = all[i]
      if (!ent || isPlayerEntity(ent)) continue
      var id = entityId(ent)
      if (!isHostile(ent, id)) continue
      var ex = Number(ent.x), ez = Number(ent.z)
      if (!isFinite(ex) || !isFinite(ez)) continue
      var dx = ex - isl.village.x, dz = ez - isl.village.z
      if (dx * dx + dz * dz <= lim) { discard(ent); removed++ }
    }
    return removed
  }
  function dimString(obj) {
    if (obj == null) return ''
    try {
      var dl = obj.level
      if (dl) {
        var d0 = dl.dimension
        if (d0 !== undefined && d0 !== null) { var s0 = String(d0); if (s0 && s0 !== 'undefined') return s0 }
      }
    } catch (e0) {}
    try { var d1 = obj.dimension; if (d1 !== undefined && d1 !== null) { var s1 = String(d1); if (s1 && s1 !== 'undefined') return s1 } } catch (e1) {}
    try { var lv = obj.getLevel(); if (lv) { var d2 = lv.dimension; if (d2 !== undefined && d2 !== null) { var s2 = String(d2); if (s2 && s2 !== 'undefined') return s2 } } } catch (e2) {}
    return ''
  }
  function playerKey(p) {
    if (!p) return 'player'
    try { if (p.uuid) return String(p.uuid) } catch (e0) {}
    try { if (typeof p.getStringUUID === 'function') return String(p.getStringUUID()) } catch (e1) {}
    try { if (p.username) return String(p.username) } catch (e2) {}
    return 'player'
  }
  function playerName(p) {
    try { var n = String(p.username); if (n && n !== 'undefined') return n } catch (e0) {}
    try { var n2 = String(p.getUsername()); if (n2 && n2 !== 'undefined') return n2 } catch (e1) {}
    return '@p'
  }
  function actionBar(p, text) {
    try {
      var comp = text
      try { if (typeof Text !== 'undefined' && Text && Text.of) comp = Text.of(String(text)) } catch (e0) {}
      if (typeof p.displayClientMessage === 'function') p.displayClientMessage(comp, true)
    } catch (e1) {}
  }

  function rescuePlayer(p) {
    var dest = rescueTarget(p)
    try { if (typeof p.resetFallDistance === 'function') p.resetFallDistance() } catch (e0) {}
    try { p.fallDistance = 0 } catch (e1) {}
    try { if (typeof p.setDeltaMovement === 'function') p.setDeltaMovement(0, 0, 0) } catch (e2) {}
    try {
      p.server.runCommandSilent('execute in ' + DIM + ' run tp ' + playerName(p) + ' ' + dest.x + ' ' + dest.y + ' ' + dest.z + ' 0 0')
    } catch (e3) {}
    try { p.tell('§b[RRPG] 공허로 떨어져 「' + dest.name + '」으로 안전하게 귀환했어요.') } catch (e4) {}
    delete ZONE_CACHE[playerKey(p)]
  }

  function onPlayerTick(event) {
    var p = null
    try { p = event.player } catch (e0) { p = null }
    if (!p) { try { p = event.getEntity() } catch (e1) { p = null } }
    if (!p) return
    try { if (typeof p.isFake === 'function' && p.isFake()) return } catch (e2) {}
    var key = playerKey(p)
    if (dimString(p) !== DIM) {
      if (ZONE_CACHE[key] !== undefined) delete ZONE_CACHE[key]
      return
    }
    var px = Number(p.x), py = Number(p.y), pz = Number(p.z)
    if (!isFinite(px) || !isFinite(pz)) return
    // 1) 공허 추락 구제 — RRPG_Server_v1 이 없을 때만 직접 처리 (있으면 그쪽이 rescueTarget 을 부른다)
    if (isFinite(py) && py < 20 && !SRV.legacyVoidRescue) {
      rescuePlayer(p)
      return
    }
    var isl = W.islandAt(px, pz, 1)
    var age = Number(p.age)
    if (!isFinite(age)) {
      TICK_FALLBACK = (TICK_FALLBACK + 1) % 10000
      age = TICK_FALLBACK
    }
    // 2) 테마 섬 진입 안내 (10틱마다 — 섬이 바뀔 때만)
    if (age % 10 === 0) {
      var curId = isl && isl.builtBy !== 'legacy' ? isl.id : ''
      if (ZONE_CACHE[key] !== curId) {
        ZONE_CACHE[key] = curId
        if (isl && isl.builtBy !== 'legacy') {
          var dx = px - isl.village.x, dz = pz - isl.village.z
          var r = Math.sqrt(dx * dx + dz * dz)
          if (r <= SAFE_R) actionBar(p, '§b🛡 [안전지대] ' + isl.villageName + ' · ' + isl.name + ' (Lv.' + isl.minLv + '~' + isl.maxLv + ')')
          else actionBar(p, '§e⚔ [' + isl.name + '] (권장 Lv.' + isl.minLv + '~' + isl.maxLv + ')')
        }
      }
    }
    // 3) 테마 섬 마을 안전지대 적대 몹 정리 (20틱마다)
    if (age % 20 === 0 && isl && isl.builtBy !== 'legacy') {
      var srv = null
      try { srv = p.server } catch (e3) { srv = null }
      if (srv) sweepIslandVillage(srv, isl)
    }
  }

  // ── 보호 (비-OP · 비-크리에이티브 블록 파괴/설치 + 폭발 차단 — RRPG 차원 전체) ──
  function isOp(p) {
    if (!p) return false
    try { if (typeof p.hasPermissions === 'function' && p.hasPermissions(2)) return true } catch (e0) {}
    try { if (typeof p.hasPermission === 'function' && p.hasPermission(2)) return true } catch (e1) {}
    try { var lv = p.permissionLevel; if (lv !== undefined && lv !== null && Number(lv) >= 2) return true } catch (e2) {}
    return false
  }
  function isCreative(p) {
    if (!p) return false
    try { if (typeof p.isCreative === 'function' && p.isCreative()) return true } catch (e0) {}
    try { if (p.gameMode === 'creative') return true } catch (e1) {}
    return false
  }
  function isPrivileged(p) { return isOp(p) || isCreative(p) }
  function notifyProtected(p) {
    if (!p) return
    if (SRV.legacyProtect) return   // RRPG_Server_v1 이 이미 같은 안내를 띄운다
    var key = playerKey(p)
    var now = Date.now()
    if (PROTECT_MSG_AT[key] && now - PROTECT_MSG_AT[key] < 2000) return
    PROTECT_MSG_AT[key] = now
    try { p.tell('§c[RRPG] 대륙 섬은 보호되고 있어요. (OP/크리에이티브만 편집할 수 있어요)') } catch (e0) {}
  }
  function shouldProtectBlock(event) {
    var p = null
    try { p = event.player } catch (e0) { p = null }
    if (!p) { try { p = event.getPlayer() } catch (e1) { p = null } }
    var level = null
    try { level = event.level } catch (e2) { level = null }
    if (!level) { try { level = event.getLevel() } catch (e3) { level = null } }
    var inRrpg = false
    if (level) inRrpg = dimString(level) === DIM
    if (!inRrpg && p) inRrpg = dimString(p) === DIM
    if (!inRrpg) { try { var b = event.block; if (b && b.level) inRrpg = dimString(b) === DIM } catch (e4) {} }
    if (!inRrpg) return false
    if (p && isPrivileged(p)) return false
    notifyProtected(p)
    return true
  }
  function isPrivilegedPlayerEntity(e) {
    if (!e) return false
    if (!isPlayerEntity(e)) return false
    return isPrivileged(e)
  }
  function onExplosionDetonate(event) {
    var level = null
    try { level = event.getLevel() } catch (e0) { level = null }
    if (dimString(level) !== DIM) return false
    var explosion = null
    try { explosion = event.getExplosion() } catch (e1) { explosion = null }
    var src1 = null, src2 = null
    if (explosion) {
      try { src1 = explosion.getDirectSourceEntity() } catch (e2) {}
      try { src2 = explosion.getIndirectSourceEntity() } catch (e3) {}
    }
    if (isPrivilegedPlayerEntity(src1) || isPrivilegedPlayerEntity(src2)) return false
    try {
      var list = event.getAffectedBlocks()
      if (list && typeof list.clear === 'function') { list.clear(); return true }
    } catch (e4) {}
    try {
      var list2 = event.getAffectedBlocks()
      for (var i = list2.size() - 1; i >= 0; i--) list2.remove(i)
    } catch (e5) {}
    return true
  }
  function registerNative(className, label, fn) {
    try {
      if (typeof NativeEvents === 'undefined' || !NativeEvents || typeof NativeEvents.onEvent !== 'function') {
        console.warn(TAG + 'NativeEvents 가 없어 ' + label + ' 훅을 등록하지 못했어요.')
        return false
      }
      NativeEvents.onEvent(className, function (event) { fn(event) })
      return true
    } catch (e) {
      console.error(TAG + ' ' + label + ' 등록 실패: ' + e)
      return false
    }
  }

  // ══════════════════════════════════════════════════════════════
  // 8) OP 명령어 — /RRPG대륙생성 <섬id|전체> (+ 소문자 별칭)
  // ══════════════════════════════════════════════════════════════
  function islandIdList() {
    var out = []
    for (var i = 0; i < W.ISLANDS.length; i++) if (W.ISLANDS[i].builtBy !== 'legacy') out.push(W.ISLANDS[i].id)
    return out
  }
  function runContinentCmd(ctx, rawArg) {
    var p = null
    try { p = ctx.source.player } catch (e0) { p = null }
    var srv = null
    try { srv = ctx.source.server } catch (e1) { srv = null }
    if (!srv && p) { try { srv = p.server } catch (e2) { srv = null } }
    function say(msg) { try { if (p) p.tell(msg) } catch (eS) {} }
    if (!srv) return 0
    var arg = String(rawArg || '').replace(/^\s+|\s+$/g, '')
    if (!arg) {
      say('§e사용법: /RRPG대륙생성 <섬id|전체>  §7섬: ' + islandIdList().join(', '))
      return 1
    }
    var targets = []
    if (arg === '전체' || arg.toLowerCase() === 'all') {
      for (var i = 0; i < W.ISLANDS.length; i++) {
        if (W.ISLANDS[i].builtBy !== 'legacy') targets.push(W.ISLANDS[i].id)
      }
    } else {
      var isl = W.islandById(arg)
      if (!isl) { say('§c알 수 없는 섬: ' + arg + '  §7섬: ' + islandIdList().join(', ')); return 0 }
      if (isl.builtBy === 'legacy') { say('§e시작 섬(starter)은 RRPG_Server_v1.js 의 분할 생성기가 만듭니다 (/rrpg재생성).'); return 1 }
      targets.push(isl.id)
    }
    var okCount = 0
    var total = 0
    for (var t = 0; t < targets.length; t++) {
      var res = buildIsland(srv, targets[t], true)
      SRV.lastBuild = res
      total += res.ms
      if (res.ok) {
        okCount++
        say('§a[RRPG대륙] ' + targets[t] + ' 생성 완료 — ' + res.ms + 'ms · 블록 ' + res.placed + ' · 바이옴 ' + W.islandById(targets[t]).biome + ' · 명령 ' + res.cmds)
      } else {
        say('§c[RRPG대륙] ' + targets[t] + ' 생성 실패 (확인 실패 ' + res.checks + ' · 오류 ' + res.errors + ') — 서버 로그를 확인하세요.')
      }
    }
    if (targets.length > 1) say('§b[RRPG대륙] 전체 ' + okCount + '/' + targets.length + '개 섬 생성 — 총 ' + total + 'ms')
    return okCount > 0 ? 1 : 0
  }

  ServerEvents.commandRegistry(function (event) {
    var C = event.commands
    var StringArgumentType = null
    try { StringArgumentType = Java.loadClass('net.minecraft.commands.arguments.StringArgumentType') } catch (e0) { StringArgumentType = null }
    var names = ['RRPG대륙생성', 'rrpg대륙생성']
    for (var i = 0; i < names.length; i++) {
      var node = C.literal(names[i])
        .requires(function (source) { return source.hasPermission(2) })
        .executes(function (ctx) { return runContinentCmd(ctx, '') })
      if (StringArgumentType) {
        node = node.then(C.argument('섬', StringArgumentType.word()).executes(function (ctx) {
          var a = ''
          try { a = StringArgumentType.getString(ctx, '섬') } catch (eG) {}
          return runContinentCmd(ctx, a)
        }))
      }
      event.register(node)
    }
  })

  // ── 이벤트 등록 ───────────────────────────────────────────────
  ServerEvents.loaded(function (event) {
    // 부팅 때는 아무 섬도 짓지 않는다 — 준비 로그만 남긴다 (온디맨드 생성)
    try {
      var ready = []
      for (var i = 0; i < W.ISLANDS.length; i++) if (isIslandBuilt(event.server, W.ISLANDS[i].id)) ready.push(W.ISLANDS[i].id)
      console.info(TAG + '준비 완료 — 다중 대륙 ' + W.ISLANDS.length + '개 섬 (온디맨드 생성 · 시작 섬은 RRPG_Server_v1 담당) · 현재 생성됨: ' + (ready.length ? ready.join(', ') : '없음'))
    } catch (e0) {}
  })

  PlayerEvents.tick(function (event) {
    try { onPlayerTick(event) } catch (e) { warnOnce('tick', e) }
  })

  BlockEvents.broken(function (event) {
    var block = false
    try { block = shouldProtectBlock(event) } catch (e) { warnOnce('protect_break', e) }
    if (block) event.cancel()
  })

  BlockEvents.placed(function (event) {
    var block = false
    try { block = shouldProtectBlock(event) } catch (e) { warnOnce('protect_place', e) }
    if (block) event.cancel()
  })

  registerNative('net.neoforged.neoforge.event.level.ExplosionEvent$Detonate', 'explosion_detonate', function (event) {
    try { onExplosionDetonate(event) } catch (e) { warnOnce('explosion', e) }
  })

  console.info(TAG + '로드 완료 — 온디맨드 테마 섬 ' + (W.ISLANDS.length - 1) + '개 · /RRPG대륙생성 <섬id|전체> · 보호 · 공허 구제 연동')
})()
