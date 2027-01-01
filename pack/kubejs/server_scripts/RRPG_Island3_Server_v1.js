// kubejs/server_scripts/RRPG_Island3_Server_v1.js
// 🪸 RRPG 3번째 섬 「침몰한 산호 도시」(Lv.41~60 · 9~12구역) — 분할 생성기 v4 (2026-12-30)
//
//   · 시작의 섬 생성기(RRPG_Server_v1.js · rrpg_built_v14) · 2번째 섬 생성기(RRPG_Island2_Server_v1.js · rrpg_built_i2_v4)와
//     완전히 분리된 독립 생성기. 완료 표식 server.persistentData 'rrpg_built_i3_v4' = '1' (이전 rrpg_built_i3_v3/v2/v1 은 LEGACY).
//     v4(2026-12-30 · 형락님 스케치 "2 3섬 이런거 다되면 바로 메인" + "섬들 옛날길 다지워"):
//       옛 도로 8노선·전투 마당 11곳 삭제 → 새 동선 15구간 · 사냥터 공터 H1~H14 14곳(정예 1: 산호 골렘 둥지) · 관문 3곳 경계 이동.
//       산호 부두 (-794,62 · 광장 -791,62 · 잔교 -806→-849) · 보스 성소 (692,-265) · 최종 포탈 (679,286) ·
//       해구 다리 2곳(수정 다리 R08 · 등불 다리 R09) · 대성소·아레나·석호 유지(도로가 대성소 마당·수조 가장자리를 가로지름 → 기둥·수조 가장자리 포장 생략).
//     v3(1.5.70): 1.5.66 좌표 이동(2850,2350 → 2300,1800) 뒤 옛 좌표 잔존 블록이 남은 월드를 위해
//       구 섬 정리(RRPG_OldIslandCleanup_Server_v1.js) 완료 후 새 forceload 박스 전체를 clear 하고 재건축한다.
//   · 데이터: startup RRPG_Island3_Shared_v1.js (global.RRPGIsland3).
//     배치(v2 비대칭): kubejs:rrpg 차원 · world (OX=2300, OZ=1800) 중심 · 남동 배치 · 시작의 섬과 1,841블록 · 2번째 섬 육지와 1,430블록(>=1,200).
//   · 파이프라인: init → forceload → terrain → tasks(유리 아치 · 관문 3 · 산호 부두 · 산호초 석호 · 대성소 · 원형 아레나 ·
//     정예 마당 3 · 진주 궁전 폐허 회랑 · 유리 돔 쉼터 · 기포 샘 · 해구 다리 3 · 도로 랜턴 · 마당 테두리)
//     → scatter(구역별 산호·야자·유적·수정) → plants(지표 식물) → finish(검증).
//   · 안내판·게시판류 블록 0개 · 부속 섬 0개(육지 1덩어리) · 새 모드 0개 (Biomes O' Plenty · Cataclysm · 바닐라만).
//   · 부두 아치 상호 텔레포트: 2번째 섬 「잿불 대장간 폐허 부두」 아치 (3569, 88, -181 · cataclysm:chiseled_obsidian_bricks)
//     ↔ 3번째 섬 「산호 부두」 아치 (1503, 84, 1862 · minecraft:chiseled_stone_bricks). 표지판 없음.
//   · Rhino 규칙: var 만 · 화살표/템플릿/전개 금지 · 블록 안 var 밖 사용 금지.
(function () {
  var W = (typeof global !== 'undefined' && global) ? global.RRPGWorld : null
  var I = null
  try { I = (W && typeof W.getIsland3 === 'function') ? W.getIsland3() : null } catch (eI) {}
  if (!I) { try { I = global.RRPGIsland3 || null } catch (eI2) {} }
  if (!W || !I) {
    try { console.error('[RRPG3] RRPGWorld/RRPGIsland3 를 찾지 못해 침몰한 산호 도시 생성기를 건너뜁니다.') } catch (e0) {}
    return
  }

  var DIM = W.DIM || 'kubejs:rrpg'
  var OX = I.OX, OZ = I.OZ
  var BUILD_KEY = I.BUILT_KEY || 'rrpg_built_i3_v4'
  var LEGACY_BUILT_KEYS = I.LEGACY_BUILT_KEYS || ['rrpg_built_i3_v3', 'rrpg_built_i3_v2', 'rrpg_built_i3_v1']
  var I2_BUILT_KEY = (W.STARTER_BUILT_KEY2 || 'rrpg_built_i2_v4')
  // v3 재건축은 새 forceload 박스 전체를 air 로 비운 뒤 짓는다 (겹친 옛 섬·이전 건축 잔재까지 깨끗이)
  var CLEAR_KEY = 'rrpg_i3_v4_clear'
  var LM = I.LANDMARKS
  var ROADS = I.ROADS
  var POCKETS = I.POCKETS
  var GATES = I.GATES
  var BRIDGES = I.BRIDGES || []
  var SRV = W.srv = W.srv || {}

  // ── 영역 (local 좌표) ───────────────────────────────────────────
  var TX0 = -870, TX1 = 870, TZ0 = -520, TZ1 = 555
  // 1.5.66 좌표 이동(OX 2300 · OZ 1800) 때 옛 절대 좌표(1984..3728 · 1824..2912)가 그대로 남아 있던 버그를 고쳤다 —
  //   이제 OX/OZ + 로컬 박스(-866..878 · -526..562 = 옛 forceload 박스와 같은 모양)로 계산한다.
  var BL = I.BUILD_LOCAL || { x0: -866, x1: 878, z0: -526, z1: 562, y0: 36, y1: 122 }
  var FL_X0 = OX + BL.x0, FL_X1 = OX + BL.x1, FL_Z0 = OZ + BL.z0, FL_Z1 = OZ + BL.z1
  var SANDBOX_Y0 = BL.y0, SANDBOX_Y1 = BL.y1

  // ── 자바 클래스 ────────────────────────────────────────────────
  var POS = null, BLOCKS = null, REG = null, RL = null
  try { POS = Java.loadClass('net.minecraft.core.BlockPos') } catch (eC1) { POS = null }
  try { BLOCKS = Java.loadClass('net.minecraft.world.level.block.Blocks') } catch (eC2) { BLOCKS = null }
  try { REG = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries') } catch (eC3) { REG = null }
  try { RL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (eC4) { RL = null }

  var STATE_CACHE = {}
  function stateOf(id) {
    var s = STATE_CACHE[id]
    if (s !== undefined) return s
    var real = id
    if (id.indexOf('_leaves') >= 0 && id.indexOf('[') < 0) real = id + '[persistent=true]'
    var st = null
    var hasProp = real.indexOf('[') >= 0
    if (!hasProp) {
      if (real.indexOf('minecraft:') === 0) {
        if (BLOCKS) {
          try {
            var path = real.substring(10)
            var v = BLOCKS[path.toUpperCase()]
            if (v && typeof v.defaultBlockState === 'function') st = v.defaultBlockState()
          } catch (eS1) {}
        }
      } else if (REG && RL) {
        try {
          var key = null
          if (typeof RL.parse === 'function') key = RL.parse(real)
          else if (typeof RL.tryParse === 'function') key = RL.tryParse(real)
          if (key) {
            var blk = REG.BLOCK.get(key)
            if (blk && typeof blk.defaultBlockState === 'function') st = blk.defaultBlockState()
          }
        } catch (eS2) {}
      }
    }
    if (!st) st = real
    STATE_CACHE[id] = st
    return st
  }

  var PLACED = 0
  var ERRORS = 0
  function placeW(wx, y, wz, id) {
    if (!levelRef) return
    try {
      // 2026-12-29 — setBlock 플래그 2 | 16 (UPDATE_CLIENTS | UPDATE_KNOWN_SHAPE): 배치 중 모래·자갈 낙하·물 흐름 틱 연쇄 0
      levelRef.setBlock(new POS(wx, y, wz), stateOf(id), 18)
      PLACED++
    } catch (eP) {
      ERRORS++
      if (ERRORS <= 12) { try { console.error('[RRPG3] setBlock 실패 ' + id + ' @' + wx + ',' + y + ',' + wz + ' — ' + eP) } catch (eL) {} }
    }
  }
  function placeL(lx, y, lz, id) { placeW(lx + OX, y, lz + OZ, id) }
  function airL(lx, y, lz) { placeL(lx, y, lz, 'minecraft:air') }

  var levelRef = null

  function rawBlockId(level, wx, y, wz) {
    if (!level) return ''
    try {
      var b = level.getBlock(wx, y, wz)
      if (b) {
        var id = String(b.id)
        var cut = id.indexOf('[')
        if (cut >= 0) id = id.substring(0, cut)
        if (id.indexOf('block{') === 0 || id.indexOf('Block{') === 0) {
          var m = /minecraft:[a-z0-9_]+/.exec(id)
          if (!m) m = /[a-z0-9_]+:[a-z0-9_]+/.exec(id)
          if (m) id = m[0]
        }
        return id
      }
    } catch (eG1) {}
    try {
      var st = level.getBlockState(new POS(wx, y, wz))
      if (st) {
        var s2 = String(st)
        var mm = /[a-z0-9_]+:[a-z0-9_]+/.exec(s2)
        if (mm) return mm[0]
      }
    } catch (eG2) {}
    return ''
  }
  function getL(lx, y, lz) { return rawBlockId(levelRef, lx + OX, y, lz + OZ) }
  function isAirId(id) { return id === '' || id === 'minecraft:air' || id === 'minecraft:cave_air' || id === 'minecraft:void_air' }
  function airAtL(lx, y, lz) { return isAirId(getL(lx, y, lz)) }

  // ── 해시 · 노이즈 ──────────────────────────────────────────────
  function h2(x, z, seed) {
    var n = Math.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453
    return n - Math.floor(n)
  }
  function vnoise(x, z, seed) {
    var ix = Math.floor(x), iz = Math.floor(z)
    var fx = x - ix, fz = z - iz
    var ux = fx * fx * (3 - 2 * fx), uz = fz * fz * (3 - 2 * fz)
    var a = h2(ix, iz, seed), b = h2(ix + 1, iz, seed), c = h2(ix, iz + 1, seed), d = h2(ix + 1, iz + 1, seed)
    return (a + (b - a) * ux) * (1 - uz) + (c + (d - c) * ux) * uz
  }
  function fbm(x, z, seed, oct) {
    var amp = 0.5, sum = 0, norm = 0, i, f = 1
    for (i = 0; i < oct; i++) {
      sum += vnoise(x * f, z * f, seed + i * 13.7) * amp
      norm += amp; amp *= 0.5; f *= 2.02
    }
    return sum / norm
  }
  function sstep(a, b, x) {
    var t = (x - a) / (b - a)
    if (t < 0) t = 0; else if (t > 1) t = 1
    return t * t * (3 - 2 * t)
  }
  function rndI(v) { return Math.floor(v + 0.5) }
  function dist2(ax, az, bx, bz) { var dx = ax - bx, dz = az - bz; return dx * dx + dz * dz }

  // ── 해구 거리 (TRENCH 폴리라인) ────────────────────────────────
  var TRENCH_PTS = (LM.trench && LM.trench.pts) ? LM.trench.pts : []
  var TRENCH_HALF = (LM.trench && LM.trench.half) ? LM.trench.half : 20.0
  function trenchDist(lx, lz) {
    if (TRENCH_PTS.length < 2) return 999
    if (lx < -120 || lx > 480 || lz < -560 || lz > 120) return 999
    var best = 1e9, i
    for (i = 0; i < TRENCH_PTS.length - 1; i++) {
      var ax = TRENCH_PTS[i][0], az = TRENCH_PTS[i][1], bx = TRENCH_PTS[i + 1][0], bz = TRENCH_PTS[i + 1][1]
      var vx = bx - ax, vz = bz - az, wx = lx - ax, wz = lz - az
      var l2 = vx * vx + vz * vz
      var t = l2 > 0 ? (wx * vx + wz * vz) / l2 : 0
      if (t < 0) t = 0; else if (t > 1) t = 1
      var qx = ax + vx * t, qz = az + vz * t
      var d = Math.sqrt((lx - qx) * (lx - qx) + (lz - qz) * (lz - qz))
      if (d < best) best = d
    }
    return best
  }

  // ── 구역별 포장 · 지면 팔레트 ──────────────────────────────────
  function curbOf(zn) {
    if (zn === 10) return 'cataclysm:polished_azure_seastone'
    if (zn === 11) return 'cataclysm:obsidian_bricks'
    if (zn === 12) return 'cataclysm:chiseled_azure_seastone'
    return 'minecraft:prismarine'
  }
  function roadBlock(zn, lat, half, lx, lz) {
    var curb = curbOf(zn)
    if (lat >= half - 1.15) return curb
    if (zn === 10) {
      if (lat <= 1.35) return ((Math.floor(lx / 4) + Math.floor(lz / 4)) & 1) ? 'minecraft:quartz_block' : 'minecraft:smooth_quartz'
      return 'cataclysm:azure_seastone_tiles'
    }
    if (zn === 11) {
      if (lat <= 1.35) return 'cataclysm:void_stone'
      return 'minecraft:deepslate_tiles'
    }
    if (zn === 12) {
      if (lat <= 1.35) return ((Math.floor(lx / 3) + Math.floor(lz / 3)) & 1) ? 'biomesoplenty:rose_quartz_block' : 'minecraft:quartz_block'
      return 'cataclysm:azure_seastone_bricks'
    }
    // zone 9 — white_sand / smooth_sandstone / prismarine
    if (lat <= 1.35) return 'minecraft:smooth_sandstone'
    if (h2(Math.floor(lx / 2), Math.floor(lz / 2), 901) < 0.30) return 'minecraft:prismarine_bricks'
    return 'biomesoplenty:white_sand'
  }

  // 10구역 도시 타일 광장 (자연 지도 설계값)
  var PLAZAS10 = [[-230, 110, 40], [-150, 60, 36], [-70, 130, 38], [-40, 30, 34]]
  function plaza10At(lx, lz) {
    for (var i = 0; i < PLAZAS10.length; i++) {
      var q = PLAZAS10[i]
      var d = Math.sqrt((lx - q[0]) * (lx - q[0]) + (lz - q[1]) * (lz - q[1])) + (fbm(lx * 0.05, lz * 0.05, 950 + i * 13, 2) - 0.5) * 12.0
      if (d < q[2]) return { r: d / q[2] }
    }
    return null
  }

  function surfaceId(lx, lz, h, zn) {
    var i, dx, dz, pf, id
    // 1) 도로(포장 + 양쪽 어깨 1.5칸)
    var rq = I.roadQuery(lx, lz)
    if (rq.d <= 1.5) {
      if (rq.d <= 0) return roadBlock(zn, rq.d + rq.half, rq.half, lx, lz)
      return curbOf(zn)
    }
    // 2) 해안
    var cd = I.coastDist(lx, lz)
    if (cd < 4.0) {
      if (zn === 9) return (h2(lx, lz, 91) < 0.6) ? 'biomesoplenty:white_sand' : 'biomesoplenty:smooth_white_sandstone'
      if (zn === 10) return (h2(lx, lz, 101) < 0.6) ? 'biomesoplenty:white_sand' : 'biomesoplenty:white_sandstone'
      if (zn === 11) return (h2(lx, lz, 111) < 0.5) ? 'minecraft:deepslate' : ((h2(lx, lz, 112) < 0.5) ? 'minecraft:blackstone' : 'cataclysm:void_stone')
      return (h2(lx, lz, 121) < 0.5) ? 'biomesoplenty:white_sand' : 'cataclysm:azure_seastone'
    }
    var sl = I.slopeAt(lx, lz)

    if (zn === 9) {
      // 에메랄드 산호초 — 흰모래 · 밝은 사암 · 프리즈마린 · 에메랄드 해초 지대
      var p9 = fbm(lx * 0.03, lz * 0.03, 911, 3)
      var rip = Math.sin(lx * 0.06 + lz * 0.04 + fbm(lx * 0.012, lz * 0.012, 913, 2) * 5.0)
      if (sl > 0.9) return (h2(lx, lz, 912) < 0.5) ? 'biomesoplenty:white_sandstone' : 'minecraft:prismarine'
      if (p9 > 0.64) return (h2(lx, lz, 914) < 0.5) ? 'minecraft:prismarine_bricks' : 'minecraft:prismarine'
      if (p9 < 0.30) return (h2(lx, lz, 915) < 0.35) ? 'minecraft:moss_block' : 'biomesoplenty:origin_grass_block'
      if (rip > 0.76) return 'biomesoplenty:smooth_white_sandstone'
      if (rip < -0.82) return 'biomesoplenty:white_sandstone'
      return (h2(lx, lz, 916) < 0.18) ? 'biomesoplenty:smooth_white_sandstone' : 'biomesoplenty:white_sand'
    }
    if (zn === 10) {
      // 진주만 폐허 — 가라앉은 도시 광장 타일 + 흰모래 · 백사암
      var pz = plaza10At(lx, lz)
      if (pz) {
        var ck = ((Math.floor(lx / 8.0) + Math.floor(lz / 8.0)) & 1) === 0
        if (pz.r > 0.9) return (h2(lx, lz, 1021) < 0.5) ? 'cataclysm:polished_azure_seastone' : 'cataclysm:azure_seastone_bricks'
        return ck ? 'cataclysm:azure_seastone_tiles' : 'minecraft:quartz_block'
      }
      var p10 = fbm(lx * 0.03, lz * 0.03, 941, 3)
      if (fbm(lx * 0.05, lz * 0.05, 961, 2) > 0.72) return 'biomesoplenty:rose_quartz_block'
      if (sl > 0.9) return (h2(lx, lz, 942) < 0.5) ? 'biomesoplenty:white_sandstone' : 'cataclysm:azure_seastone'
      if (p10 > 0.63) return 'biomesoplenty:smooth_white_sandstone'
      if (p10 < 0.30) return 'biomesoplenty:white_sandstone'
      return (h2(lx, lz, 943) < 0.22) ? 'biomesoplenty:white_sand' : 'biomesoplenty:white_sand'
    }
    if (zn === 11) {
      // 해구 균열 — 깊고 어두운 남색 바닥 · 발광 균열 · 자수정/스컬크
      var td = trenchDist(lx, lz)
      if (td < 4.5) {
        if (td < 1.8) return (h2(Math.floor(lx / 3), Math.floor(lz / 3), 1131) < 0.45) ? 'minecraft:sea_lantern' : 'minecraft:sculk'
        return (h2(lx, lz, 1132) < 0.45) ? 'minecraft:sculk' : 'cataclysm:void_stone'
      }
      if (sl > 0.95) return (h2(lx, lz, 1133) < 0.5) ? 'minecraft:deepslate' : 'minecraft:blackstone'
      var p11 = fbm(lx * 0.035, lz * 0.035, 971, 3)
      if (p11 > 0.67) return 'cataclysm:void_stone'
      if (p11 < 0.25) return (h2(lx, lz, 1134) < 0.4) ? 'minecraft:sculk' : 'cataclysm:void_stone'
      if (fbm(lx * 0.06, lz * 0.06, 977, 2) > 0.74) return (h2(lx, lz, 1135) < 0.5) ? 'minecraft:amethyst_block' : 'biomesoplenty:rose_quartz_block'
      if (p11 > 0.50) return 'minecraft:deepslate_tiles'
      if (p11 > 0.36) return 'minecraft:polished_deepslate'
      return (h2(lx, lz, 1136) < 0.2) ? 'minecraft:sculk' : 'minecraft:deepslate'
    }
    // zone 12 — 아틀란티스 신전 대지
    var p12 = fbm(lx * 0.032, lz * 0.032, 991, 3)
    if (fbm(lx * 0.055, lz * 0.055, 997, 2) > 0.74) return 'biomesoplenty:rose_quartz_block'
    if (sl > 0.92) return (h2(lx, lz, 992) < 0.5) ? 'cataclysm:azure_seastone' : 'cataclysm:polished_azure_seastone'
    if (p12 > 0.64) return 'cataclysm:azure_seastone_tiles'
    if (p12 < 0.30) return 'cataclysm:azure_seastone_bricks'
    if (p12 > 0.50) return 'cataclysm:polished_azure_seastone'
    return (h2(lx, lz, 993) < 0.35) ? 'cataclysm:azure_seastone' : 'minecraft:quartz_block'
  }

  function soilId(surf, zn) {
    if (surf === 'biomesoplenty:white_sand') return 'biomesoplenty:white_sandstone'
    if (surf === 'biomesoplenty:smooth_white_sandstone' || surf === 'biomesoplenty:white_sandstone') return 'biomesoplenty:white_sandstone'
    if (surf === 'minecraft:smooth_sandstone') return 'minecraft:sandstone'
    if (surf === 'minecraft:moss_block' || surf === 'biomesoplenty:origin_grass_block') return 'biomesoplenty:white_sandstone'
    if (surf === 'minecraft:prismarine' || surf === 'minecraft:prismarine_bricks') return 'minecraft:prismarine'
    if (zn === 10) {
      if (surf.indexOf('azure') >= 0 || surf === 'minecraft:quartz_block' || surf === 'minecraft:smooth_quartz') return 'cataclysm:azure_seastone'
      if (surf === 'biomesoplenty:rose_quartz_block') return 'cataclysm:azure_seastone'
      return 'biomesoplenty:white_sandstone'
    }
    if (zn === 11) {
      if (surf === 'minecraft:sculk' || surf === 'minecraft:sea_lantern') return 'cataclysm:void_stone'
      if (surf === 'minecraft:amethyst_block' || surf === 'biomesoplenty:rose_quartz_block') return 'minecraft:deepslate'
      return 'minecraft:deepslate'
    }
    if (zn === 12) {
      if (surf === 'biomesoplenty:rose_quartz_block') return 'cataclysm:azure_seastone'
      if (surf.indexOf('azure') >= 0) return 'cataclysm:azure_seastone'
      return (surf === 'minecraft:quartz_block' || surf === 'minecraft:smooth_quartz') ? 'cataclysm:azure_seastone' : 'biomesoplenty:white_sandstone'
    }
    return 'biomesoplenty:white_sandstone'
  }
  function deepId(lx, y, lz, zn) {
    if (zn === 9) return (h2(lx + y, lz, 909) < 0.28) ? 'minecraft:prismarine' : ((h2(lx, lz + y * 3, 908) < 0.25) ? 'biomesoplenty:smooth_white_sandstone' : 'biomesoplenty:white_sandstone')
    if (zn === 10) return (h2(lx + y * 3, lz, 1010) < 0.25) ? 'biomesoplenty:white_sandstone' : ((h2(lx, lz + y, 1011) < 0.2) ? 'minecraft:quartz_block' : 'cataclysm:azure_seastone')
    if (zn === 11) return (h2(lx + y * 5, lz, 1110) < 0.3) ? 'minecraft:blackstone' : ((h2(lx, lz + y * 3, 1111) < 0.22) ? 'cataclysm:void_stone' : 'minecraft:deepslate')
    if (zn === 12) return (h2(lx + y * 2, lz, 1210) < 0.25) ? 'minecraft:quartz_block' : 'cataclysm:azure_seastone'
    return 'minecraft:stone'
  }

  // ── 지형 열 하나 ───────────────────────────────────────────────
  function buildColumn(lx, lz) {
    var zn = I.zoneAt(lx, lz)
    if (zn <= 0) return
    var h = I.heightAt(lx, lz)
    if (h < 41) h = 41
    var sp = I.specialAt(lx, lz)
    var i, y, floorId, underId, k
    if (sp) {
      if (sp.kind === 'water' && !(sp.pool === 'temple' && I.roadDistance(lx, lz) <= 1.5)) {
        // (도로가 대성소 수조 가장자리를 스치는 구간은 물 대신 도로 포장으로 잇는다 — 아래 surfaceId 경로)
        var wy = rndI(sp.y)
        if (wy < h + 1) wy = h + 1
        var pool = sp.pool
        floorId = 'biomesoplenty:white_sand'
        underId = 'biomesoplenty:white_sandstone'
        if (pool === 'temple') { floorId = 'cataclysm:azure_seastone_tiles'; underId = 'cataclysm:azure_seastone' }
        else if (pool === 'bubble') {
          // 기포 샘 — 중심 soul_sand 위로 기포 기둥
          floorId = 'cataclysm:azure_seastone_tiles'
          var bs = LM.bubbles || []
          for (k = 0; k < bs.length; k++) {
            var bdx = lx - bs[k].x, bdz = lz - bs[k].z
            if (bdx * bdx + bdz * bdz <= bs[k].r * bs[k].r) {
              if (bdx * bdx + bdz * bdz <= (bs[k].r * 0.42) * (bs[k].r * 0.42)) { floorId = 'minecraft:soul_sand' }
              break
            }
          }
          underId = 'cataclysm:azure_seastone'
        }
        placeL(lx, h, lz, floorId)
        for (y = h - 1; y >= h - 3; y--) placeL(lx, y, lz, underId)
        for (y = h + 1; y <= wy; y++) placeL(lx, y, lz, 'minecraft:water')
        return
      }
    }
    var surf = surfaceId(lx, lz, h, zn)
    var soil = soilId(surf, zn)
    placeL(lx, h, lz, surf)
    placeL(lx, h - 1, lz, soil)
    placeL(lx, h - 2, lz, soil)
    placeL(lx, h - 3, lz, deepId(lx, h - 3, lz, zn))
    if (h2(lx, lz, 333) < 0.35) placeL(lx, h - 4, lz, deepId(lx, h - 4, lz, zn))
  }
  // ════════════════════════════════════════════════════════════════
  //  구조물 도우미
  // ════════════════════════════════════════════════════════════════
  function fillL(x0, y0, z0, x1, y1, z1, id) {
    var x, y, z
    if (x0 > x1) { x = x0; x0 = x1; x1 = x }
    if (y0 > y1) { y = y0; y0 = y1; y1 = y }
    if (z0 > z1) { z = z0; z0 = z1; z1 = z }
    for (x = x0; x <= x1; x++) for (y = y0; y <= y1; y++) for (z = z0; z <= z1; z++) placeL(x, y, z, id)
  }
  function airBoxL(x0, y0, z0, x1, y1, z1) { fillL(x0, y0, z0, x1, y1, z1, 'minecraft:air') }
  function cylinderShellL(cx, cz, r0, r1, y0, y1, idFn) {
    var rr = Math.ceil(r1), dx, dz, d2, y
    for (dx = -rr; dx <= rr; dx++) for (dz = -rr; dz <= rr; dz++) {
      d2 = dx * dx + dz * dz
      if (d2 < r0 * r0 || d2 > r1 * r1) continue
      for (y = y0; y <= y1; y++) placeL(cx + dx, y, cz + dz, idFn(dx, dz, y))
    }
  }

  // 아치 관문 — alongZ=true 이면 도로가 z 축(남북): 기둥은 x±span, 보는 x 축.
  function buildArch(cx, cz, y, alongZ, span, pillarH, st) {
    var side, k, off, px, pz, bx, bz, ground, yy
    var pIds = st.pillars
    var plen = pIds.length
    for (side = -1; side <= 1; side += 2) {
      px = alongZ ? cx + side * span : cx
      pz = alongZ ? cz : cz + side * span
      ground = I.heightAt(px, pz)
      if (ground <= 64) ground = 42
      for (yy = Math.min(ground, y) + 1; yy <= y; yy++) placeL(px, yy, pz, st.foundation || pIds[0])
      for (k = 1; k <= pillarH; k++) placeL(px, y + k, pz, pIds[(k - 1) % plen])
      if (st.cap) placeL(px, y + pillarH + 1, pz, st.cap)
    }
    var beamY = y + pillarH + 1
    for (off = -span - 1; off <= span + 1; off++) {
      bx = alongZ ? cx : cx + off
      bz = alongZ ? cz + off : cz
      if (off === 0) placeL(bx, beamY, bz, st.keystone || st.beam)
      else if (off === -span - 1 || off === span + 1) {
        placeL(bx, beamY, bz, st.beamEdge || st.beam)
        placeL(bx, beamY + 1, bz, st.beamEdge || st.beam)
      } else placeL(bx, beamY, bz, st.beam)
    }
    if (st.light) placeL(cx, beamY - 1, cz, st.light)
    return { beamY: beamY, keystoneY: beamY, x: cx, z: cz }
  }

  // 도로 표본에서 arc 위치의 점·방향·반폭을 찾는다
  function roadSampleAt(rd, targetArc) {
    var pts = rd.pts, arc = 0, i
    var total = 0
    for (i = 0; i < pts.length - 1; i++) total += Math.sqrt((pts[i + 1][0] - pts[i][0]) * (pts[i + 1][0] - pts[i][0]) + (pts[i + 1][1] - pts[i][1]) * (pts[i + 1][1] - pts[i][1]))
    var target = Math.max(0, Math.min(total, targetArc))
    arc = 0
    for (i = 0; i < pts.length - 1; i++) {
      var ax = pts[i][0], az = pts[i][1], ay = pts[i][2]
      var bx = pts[i + 1][0], bz = pts[i + 1][1], by = pts[i + 1][2]
      var len = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az))
      if (len < 0.01) continue
      if (arc + len >= target) {
        var t = (target - arc) / len
        return { x: ax + (bx - ax) * t, z: az + (bz - az) * t, y: ay + (by - ay) * t, tx: (bx - ax) / len, tz: (bz - az) / len, half: rd.half }
      }
      arc += len
    }
    var last = pts[pts.length - 1], prev = pts[pts.length - 2]
    var lx = last[0] - prev[0], lz = last[1] - prev[1], ll = Math.sqrt(lx * lx + lz * lz) || 1
    return { x: last[0], z: last[1], y: last[2], tx: lx / ll, tz: lz / ll, half: rd.half }
  }

  // 어떤 점에서 가장 가까운 도로 표본까지의 방향(라디안)
  function nearestRoadAngle(cx, cz) {
    var best = 1e9, bx = 0, bz = 0
    for (var r = 0; r < ROADS.length; r++) {
      var pts = ROADS[r].pts
      for (var i = 0; i < pts.length; i++) {
        var d = (pts[i][0] - cx) * (pts[i][0] - cx) + (pts[i][1] - cz) * (pts[i][1] - cz)
        if (d < best) { best = d; bx = pts[i][0]; bz = pts[i][1] }
      }
    }
    return Math.atan2(bz - cz, bx - cx)
  }

  // ── 나무 · 산호 · 바위 · 결정 빌더 ─────────────────────────────
  function buildPalm(lx, lz, h, leanX, leanZ, salt) {
    var height = 7 + Math.floor(h2(lx, lz, 300 + salt) * 4)
    var i, k, x, z, y, tx, tz, dx, dz
    for (i = 0; i < height; i++) {
      tx = lx + Math.round(leanX * i * 0.22)
      tz = lz + Math.round(leanZ * i * 0.22)
      placeL(tx, h + 1 + i, tz, 'biomesoplenty:palm_log')
    }
    x = lx + Math.round(leanX * (height - 1) * 0.22)
    z = lz + Math.round(leanZ * (height - 1) * 0.22)
    y = h + height + 1
    placeL(x, y - 1, z, 'biomesoplenty:palm_leaves')
    for (k = 0; k < 4; k++) {
      dx = (k === 0 ? 1 : (k === 1 ? -1 : 0))
      dz = (k === 2 ? 1 : (k === 3 ? -1 : 0))
      for (i = 1; i <= 4; i++) {
        placeL(x + dx * i, y - (i >= 4 ? 1 : 0), z + dz * i, 'biomesoplenty:palm_leaves')
        if (i <= 3) {
          placeL(x + dx * i + dz, y, z + dz * i + dx, 'biomesoplenty:palm_leaves')
          placeL(x + dx * i - dz, y, z + dz * i - dx, 'biomesoplenty:palm_leaves')
        }
      }
    }
  }

  var CORAL_BLOCKS = ['minecraft:tube_coral_block', 'minecraft:brain_coral_block', 'minecraft:bubble_coral_block', 'minecraft:fire_coral_block', 'minecraft:horn_coral_block']
  var CORAL_FANS = ['minecraft:tube_coral_fan[waterlogged=false]', 'minecraft:brain_coral_fan[waterlogged=false]', 'minecraft:bubble_coral_fan[waterlogged=false]', 'minecraft:fire_coral_fan[waterlogged=false]', 'minecraft:horn_coral_fan[waterlogged=false]']
  function buildCoralCluster(lx, lz, h, salt) {
    var n = 3 + Math.floor(h2(lx, lz, 400 + salt) * 5)
    var k, dx, dz, ci, hh, yy
    var base = Math.floor(h2(lx, lz, 401 + salt) * 5) % 5
    placeL(lx, h + 1, lz, 'minecraft:prismarine')
    for (k = 0; k < n; k++) {
      dx = Math.floor(h2(lx + k * 3, lz, 402 + salt) * 5) - 2
      dz = Math.floor(h2(lx, lz + k * 5, 403 + salt) * 5) - 2
      if (dx * dx + dz * dz > 7) continue
      ci = (base + k) % 5
      if (!airAtL(lx + dx, h + 1, lz + dz)) continue
      hh = 1 + Math.floor(h2(lx + dx, lz + dz, 404 + salt) * 3)
      for (yy = 1; yy <= hh; yy++) placeL(lx + dx, h + yy, lz + dz, CORAL_BLOCKS[ci])
      if (h2(lx + dx, lz + dz, 405 + salt) < 0.55) placeL(lx + dx, h + hh + 1, lz + dz, CORAL_FANS[(ci + k) % 5])
    }
    if (h2(lx, lz, 406 + salt) < 0.30) placeL(lx, h + 1, lz, 'minecraft:sea_pickle')
  }

  function buildReefRock(lx, lz, h, salt) {
    var r = 1.8 + h2(lx, lz, 350 + salt) * 1.5
    var rr = Math.ceil(r), dx, dz, dy, d, ids = ['biomesoplenty:white_sandstone', 'biomesoplenty:smooth_white_sandstone', 'minecraft:prismarine', 'minecraft:prismarine_bricks']
    for (dx = -rr; dx <= rr; dx++) for (dz = -rr; dz <= rr; dz++) {
      d = Math.sqrt(dx * dx + dz * dz)
      if (d > r) continue
      var hh = Math.ceil((1 - d / r) * r * 0.9)
      for (dy = 1; dy <= hh; dy++) {
        if (h2(lx + dx * 3 + dy, lz + dz * 5 - dy, 351 + salt) < 0.08) continue
        placeL(lx + dx, h + dy, lz + dz, ids[Math.floor(h2(lx + dx, lz + dz + dy, 352 + salt) * ids.length)])
      }
    }
    if (h2(lx, lz, 353 + salt) < 0.55) {
      // 발광 이끼 — 바위 윗면에 glow_lichen
      placeL(lx, h + rr + 1, lz, 'minecraft:glow_lichen')
    }
  }

  function buildShell(lx, lz, h, salt) {
    var r = 1.5 + h2(lx, lz, 360 + salt) * 1.3
    var rr = Math.ceil(r), dx, dz, d
    for (dx = -rr; dx <= rr; dx++) for (dz = -rr; dz <= rr; dz++) {
      d = Math.sqrt(dx * dx + dz * dz)
      if (d > r) continue
      placeL(lx + dx, h + 1, lz + dz, ((dx + dz) & 1) ? 'minecraft:prismarine_bricks' : 'biomesoplenty:smooth_white_sandstone')
      if (d < r * 0.5) placeL(lx + dx, h + 2, lz + dz, 'minecraft:sea_lantern')
      else if (h2(lx + dx, lz + dz, 361 + salt) < 0.35) placeL(lx + dx, h + 2, lz + dz, 'biomesoplenty:rose_quartz_cluster')
    }
  }

  function buildAzurePillar(lx, lz, h, salt) {
    var height = 3 + Math.floor(h2(lx, lz, 370 + salt) * 5)
    var i, y, k
    // 기단
    for (var dx = -1; dx <= 1; dx++) for (var dz = -1; dz <= 1; dz++) {
      if (Math.abs(dx) + Math.abs(dz) > 1) continue
      placeL(lx + dx, h + 1, lz + dz, ((dx + dz) & 1) ? 'cataclysm:polished_azure_seastone' : 'cataclysm:azure_seastone_bricks')
    }
    for (y = 1; y <= height; y++) {
      placeL(lx, h + 1 + y, lz, (y === height) ? 'cataclysm:chiseled_azure_seastone' : ((y % 3 === 0) ? 'cataclysm:azure_seastone_pillar' : ((y & 1) ? 'cataclysm:azure_seastone_bricks' : 'minecraft:quartz_block')))
    }
    if (h2(lx, lz, 371 + salt) < 0.45) placeL(lx, h + height + 2, lz, 'minecraft:sea_lantern')
    // 부러진 잔해
    placeL(lx + 2, h + 1, lz + 1, 'cataclysm:azure_seastone_bricks')
    if (h2(lx, lz, 372 + salt) < 0.5) placeL(lx - 2, h + 1, lz, 'biomesoplenty:rose_quartz_block')
  }

  function buildPearlRock(lx, lz, h, salt) {
    var r = 1.8 + h2(lx, lz, 350 + salt) * 1.4
    var rr = Math.ceil(r), dx, dz, dy, d
    var ids = ['biomesoplenty:white_sandstone', 'biomesoplenty:smooth_white_sandstone', 'cataclysm:azure_seastone', 'minecraft:quartz_block']
    for (dx = -rr; dx <= rr; dx++) for (dz = -rr; dz <= rr; dz++) {
      d = Math.sqrt(dx * dx + dz * dz)
      if (d > r) continue
      var hh = Math.ceil((1 - d / r) * r * 0.9)
      for (dy = 1; dy <= hh; dy++) {
        if (h2(lx + dx * 3 + dy, lz + dz * 5 - dy, 351 + salt) < 0.08) continue
        placeL(lx + dx, h + dy, lz + dz, ids[Math.floor(h2(lx + dx, lz + dz + dy, 352 + salt) * ids.length)])
      }
    }
  }

  function buildRoseQuartz(lx, lz, h, salt) {
    var n = 2 + Math.floor(h2(lx, lz, 375 + salt) * 3)
    var k, dx, dz
    placeL(lx, h + 1, lz, 'biomesoplenty:rose_quartz_block')
    for (k = 0; k < n; k++) {
      dx = Math.floor(h2(lx + k * 3, lz, 376 + salt) * 5) - 2
      dz = Math.floor(h2(lx, lz + k * 7, 377 + salt) * 5) - 2
      if (dx === 0 && dz === 0) dx = 1
      if (dx * dx + dz * dz > 5) continue
      if (!airAtL(lx + dx, h + 1, lz + dz)) continue
      if (h2(lx + dx, lz + dz, 378) < 0.5) placeL(lx + dx, h + 1, lz + dz, 'biomesoplenty:rose_quartz_block')
      if (h2(lx + dx, lz + dz, 379) < 0.65) placeL(lx + dx, h + 2, lz + dz, 'biomesoplenty:rose_quartz_cluster')
      else placeL(lx + dx, h + 2, lz + dz, 'biomesoplenty:large_rose_quartz_bud')
    }
  }

  function buildAmethyst(lx, lz, h, salt) {
    var dx, dz, k
    placeL(lx, h + 1, lz, 'minecraft:amethyst_block')
    var n = 2 + Math.floor(h2(lx, lz, 370 + salt) * 3)
    for (k = 0; k < n; k++) {
      dx = Math.floor(h2(lx + k * 3, lz, 371 + salt) * 5) - 2
      dz = Math.floor(h2(lx, lz + k * 7, 372 + salt) * 5) - 2
      if (dx === 0 && dz === 0) dx = 1
      if (dx * dx + dz * dz > 5) continue
      if (!airAtL(lx + dx, h + 1, lz + dz)) continue
      placeL(lx + dx, h + 1, lz + dz, (h2(lx + dx, lz + dz, 373) < 0.55) ? 'minecraft:amethyst_block' : 'biomesoplenty:rose_quartz_block')
      placeL(lx + dx, h + 2, lz + dz, (h2(lx + dx, lz + dz, 374) < 0.5) ? 'minecraft:amethyst_cluster' : 'biomesoplenty:rose_quartz_cluster')
      if (h2(lx + dx, lz + dz, 375) < 0.4) placeL(lx + dx, h + 3, lz + dz, 'minecraft:small_amethyst_bud')
    }
  }

  function buildVoidSpike(lx, lz, h, salt) {
    var height = 3 + Math.floor(h2(lx, lz, 380 + salt) * 5)
    var y
    placeL(lx, h + 1, lz, 'minecraft:obsidian')
    for (y = 2; y <= height; y++) {
      placeL(lx, h + y, lz, (y >= height - 1) ? 'cataclysm:void_crystal' : ((y & 1) ? 'minecraft:amethyst_block' : 'minecraft:obsidian'))
    }
    if (h2(lx, lz, 381 + salt) < 0.5) placeL(lx + 1, h + 1, lz, 'minecraft:crying_obsidian')
    if (h2(lx, lz, 382 + salt) < 0.4) placeL(lx, h + 1, lz + 1, 'biomesoplenty:rose_quartz_block')
    if (h2(lx, lz, 383 + salt) < 0.35) placeL(lx - 1, h + 1, lz, 'minecraft:sculk')
  }

  function buildObsidianRuin(lx, lz, h, salt) {
    var height = 4 + Math.floor(h2(lx, lz, 390 + salt) * 5)
    var y
    for (y = 1; y <= height; y++) {
      placeL(lx, h + y, lz, (y % 3 === 0) ? 'cataclysm:obsidian_pillar' : ((y === height) ? 'cataclysm:obsidian_bricks' : 'minecraft:deepslate_tiles'))
    }
    placeL(lx + 2, h + 1, lz, 'cataclysm:obsidian_bricks')
    placeL(lx + 2, h + 2, lz, 'minecraft:crying_obsidian')
    placeL(lx - 2, h + 1, lz + 1, 'minecraft:deepslate_bricks')
    if (h2(lx, lz, 391 + salt) < 0.55) placeL(lx, h + height + 1, lz, 'cataclysm:void_lantern_block')
  }

  function buildAzureRuin(lx, lz, h, salt) {
    var height = 3 + Math.floor(h2(lx, lz, 396 + salt) * 5)
    var y
    for (y = 1; y <= height; y++) {
      placeL(lx, h + y, lz, (y % 3 === 0) ? 'cataclysm:azure_seastone_pillar' : ((y === height) ? 'cataclysm:chiseled_azure_seastone' : 'cataclysm:azure_seastone_bricks'))
    }
    placeL(lx + 1, h + 1, lz, 'cataclysm:polished_azure_seastone')
    placeL(lx - 1, h + 1, lz, 'biomesoplenty:rose_quartz_block')
    if (h2(lx, lz, 397 + salt) < 0.5) placeL(lx, h + height + 1, lz, 'minecraft:sea_lantern')
  }

  function buildCoralGarden(lx, lz, h, salt) {
    buildPalm(lx, lz, h, (h2(lx, lz, 311 + salt) - 0.5) * 2.0, (h2(lx + 3, lz, 312 + salt) - 0.5) * 2.0, salt)
    var k, dx, dz
    for (k = 0; k < 3; k++) {
      dx = Math.round((h2(lx + k * 5, lz, 313 + salt) - 0.5) * 8)
      dz = Math.round((h2(lx, lz + k * 7, 314 + salt) - 0.5) * 8)
      if (dx * dx + dz * dz < 4) dz += 2
      var x2 = lx + dx, z2 = lz + dz
      if (!I.landAt(x2, z2) || I.specialAt(x2, z2) || I.roadDistance(x2, z2) <= 3) continue
      buildCoralCluster(x2, z2, I.heightAt(x2, z2), salt + 7 + k)
    }
  }

  // ════════════════════════════════════════════════════════════════
  //  랜드마크 · 구조물 작업
  // ════════════════════════════════════════════════════════════════
  function taskGlassArches() {
    var rd = ROADS[0]
    var arcs = [60, 110, 160]
    var i, k, side, s, y, bx, bz, px, pz, half, ry
    for (i = 0; i < arcs.length; i++) {
      s = roadSampleAt(rd, arcs[i])
      px = -s.tz; pz = s.tx
      half = s.half
      ry = rndI(s.y)
      var span = Math.round(half + 1.6)
      var pillarH = 6
      var bx0 = rndI(s.x), bz0 = rndI(s.z)
      for (side = -1; side <= 1; side += 2) {
        var cx = rndI(s.x + px * side * span), cz = rndI(s.z + pz * side * span)
        var gy = I.heightAt(cx, cz)
        for (y = Math.min(gy, ry) + 1; y <= ry; y++) placeL(cx, y, cz, 'minecraft:prismarine_bricks')
        for (k = 1; k <= pillarH; k++) placeL(cx, ry + k, cz, (k >= pillarH - 1) ? 'minecraft:prismarine_bricks' : ((k % 2 === 0) ? 'minecraft:light_blue_stained_glass' : 'minecraft:cyan_stained_glass'))
        placeL(cx, ry + pillarH + 1, cz, 'minecraft:prismarine_bricks')
        placeL(cx, ry + pillarH + 2, cz, 'minecraft:sea_lantern')
      }
      // 유리 아치 보 — 기둥 사이를 곡선으로 잇는다
      for (k = -span; k <= span; k++) {
        var gx = rndI(s.x + px * k), gz = rndI(s.z + pz * k)
        var lift = Math.round(2 - 2 * Math.abs(k) / span)
        if (Math.abs(k) <= Math.round(span * 0.35)) {
          // 가운데는 트인 유리 아치 — 위로만
          placeL(gx, ry + pillarH + 1 + lift, gz, (k === 0) ? 'minecraft:prismarine_bricks' : ((k & 1) ? 'minecraft:light_blue_stained_glass' : 'minecraft:cyan_stained_glass'))
          placeL(gx, ry + pillarH + lift, gz, (Math.abs(k) === 1) ? 'minecraft:light_blue_stained_glass' : 'minecraft:air')
        } else if (Math.abs(k) === span || Math.abs(k) === span - 1) {
          placeL(gx, ry + pillarH + 1, gz, 'minecraft:prismarine_bricks')
        } else {
          placeL(gx, ry + pillarH + 1 + lift, gz, (k & 1) ? 'minecraft:cyan_stained_glass' : 'minecraft:light_blue_stained_glass')
        }
      }
      placeL(bx0, ry + pillarH - 1, bz0, 'minecraft:sea_lantern')
    }
  }

  function taskGates() {
    var styles = [
      { pillars: ['biomesoplenty:smooth_white_sandstone', 'minecraft:prismarine_bricks', 'biomesoplenty:chiseled_white_sandstone', 'minecraft:prismarine',
                  'minecraft:sea_lantern', 'minecraft:prismarine_bricks', 'biomesoplenty:white_sandstone', 'biomesoplenty:smooth_white_sandstone', 'minecraft:prismarine_bricks'],
        beam: 'biomesoplenty:smooth_white_sandstone', beamEdge: 'minecraft:prismarine_bricks', cap: 'minecraft:sea_lantern', foundation: 'minecraft:prismarine_bricks', light: 'minecraft:sea_lantern' },
      { pillars: ['cataclysm:azure_seastone_bricks', 'minecraft:deepslate_tiles', 'cataclysm:azure_seastone_pillar', 'cataclysm:obsidian_bricks',
                  'cataclysm:chiseled_azure_seastone', 'minecraft:deepslate_tiles', 'cataclysm:azure_seastone_bricks', 'cataclysm:void_stone', 'cataclysm:azure_seastone_bricks'],
        beam: 'cataclysm:azure_seastone_bricks', beamEdge: 'minecraft:deepslate_tiles', keystone: 'cataclysm:chiseled_azure_seastone',
        cap: 'cataclysm:azure_seastone_pillar', foundation: 'cataclysm:azure_seastone_bricks', light: 'cataclysm:void_lantern_block' },
      { pillars: ['cataclysm:azure_seastone_bricks', 'minecraft:quartz_block', 'cataclysm:chiseled_azure_seastone', 'biomesoplenty:rose_quartz_block',
                  'cataclysm:azure_seastone_pillar', 'minecraft:quartz_block', 'cataclysm:azure_seastone_bricks', 'cataclysm:chiseled_azure_seastone', 'biomesoplenty:rose_quartz_block'],
        beam: 'cataclysm:azure_seastone_bricks', beamEdge: 'minecraft:quartz_block', keystone: 'cataclysm:chiseled_azure_seastone',
        cap: 'cataclysm:azure_seastone_pillar', foundation: 'cataclysm:azure_seastone_bricks', light: 'minecraft:sea_lantern' }
    ]
    for (var i = 0; i < GATES.length; i++) {
      var g = GATES[i]
      buildArch(g.x, g.z, rndI(g.y), !!g.alongZ, 6, 9, styles[i % 3])
    }
  }

  function taskHarbor() {
    var q = LM.harbor
    var px = rndI(q.plazaX), pz = rndI(q.plazaZ), y = rndI(q.y)
    var dx, dz, r, id, k, x, z, yy, side
    // 광장 포석 (반 15)
    for (dx = -15; dx <= 15; dx++) for (dz = -15; dz <= 15; dz++) {
      r = Math.sqrt(dx * dx + dz * dz)
      if (r > 15) continue
      if (I.roadDistance(px + dx, pz + dz) <= 0.5) continue
      if (r <= 4.5) id = ((Math.floor((px + dx) / 2) + Math.floor((pz + dz) / 2)) & 1) ? 'biomesoplenty:smooth_white_sandstone' : 'minecraft:prismarine_bricks'
      else if (r <= 9.5) id = ((Math.floor((px + dx) / 3) + Math.floor((pz + dz) / 3)) & 1) ? 'minecraft:prismarine' : 'biomesoplenty:white_sandstone'
      else if (r <= 12.5) id = 'biomesoplenty:white_sand'
      else id = ((Math.floor(Math.atan2(dz, dx) * 3 / 3.14159) & 1) ? 'minecraft:prismarine_bricks' : 'biomesoplenty:smooth_white_sandstone')
      placeL(px + dx, y, pz + dz, id)
    }
    // 도착·귀환 아치 (서쪽 · 도로는 x 축 통과 → 기둥 z±span)
    var st = { pillars: ['biomesoplenty:smooth_white_sandstone', 'minecraft:prismarine_bricks', 'biomesoplenty:chiseled_white_sandstone', 'minecraft:prismarine',
                         'biomesoplenty:white_sandstone', 'minecraft:prismarine_bricks', 'biomesoplenty:smooth_white_sandstone', 'minecraft:sea_lantern'],
               beam: 'biomesoplenty:smooth_white_sandstone', beamEdge: 'minecraft:prismarine_bricks', keystone: 'minecraft:chiseled_stone_bricks',
               cap: 'minecraft:sea_lantern', foundation: 'minecraft:prismarine_bricks', light: 'minecraft:sea_lantern' }
    buildArch(rndI(q.arch.x), rndI(q.arch.z), y, !!q.arch.alongZ, 5, 7, st)
    // 아치 앞 포석 마당
    for (dx = -2; dx <= 2; dx++) for (dz = -6; dz <= 6; dz++) {
      var apx = rndI(q.arch.x) + dx, apz = rndI(q.arch.z) + dz
      if (I.roadDistance(apx, apz) <= 0.5) continue
      if (Math.abs(dz) === 6) placeL(apx, y, apz, 'minecraft:prismarine')
      else placeL(apx, y, apz, ((dx + dz) & 1) ? 'biomesoplenty:smooth_white_sandstone' : 'biomesoplenty:white_sandstone')
    }
    // 광장 동쪽 끝 오벨리스크 2개 (새 도로 R01 이 동북쪽으로 빠지므로 도로 자리는 건너뛴다)
    for (side = -1; side <= 1; side += 2) {
      x = px + 12; z = pz + side * 7
      if (I.roadDistance(x, z) <= 1.0) continue
      for (k = 1; k <= 5; k++) placeL(x, y + k, z, (k === 5) ? 'minecraft:sea_lantern' : ((k % 2) ? 'minecraft:prismarine_bricks' : 'biomesoplenty:smooth_white_sandstone'))
    }
    // 광장 기둥 · 해랜턴
    var posts = [[-11, -10], [-11, 10], [4, -13], [4, 13], [-5, -12], [-5, 12]]
    for (k = 0; k < posts.length; k++) {
      x = px + posts[k][0]; z = pz + posts[k][1]
      if (I.roadDistance(x, z) <= 0.8) continue
      for (yy = 1; yy <= 3; yy++) placeL(x, y + yy, z, (yy === 2) ? 'minecraft:prismarine_bricks' : 'biomesoplenty:smooth_white_sandstone')
      placeL(x, y + 4, z, 'minecraft:sea_lantern')
    }
    // 서쪽 잔교 (산호 부두) — shore -782 → end -825, 5칸 폭 (z 115..119)
    var cx = rndI(q.x), cz = rndI(q.z)
    var px0 = rndI(q.pierShore[0]), px1 = rndI(q.pierEnd[0])
    for (x = px0; x >= px1; x--) {
      for (z = cz - 2; z <= cz + 2; z++) {
        var edge = (z === cz - 2 || z === cz + 2)
        placeL(x, y, z, edge ? 'biomesoplenty:palm_planks' : 'minecraft:oak_planks')
        if ((px0 - x) % 6 === 0 && edge) {
          for (k = 1; k <= 10; k++) placeL(x, y - k, z, 'biomesoplenty:palm_log')
        }
        if (edge && ((px0 - x) % 2 === 0)) placeL(x, y + 1, z, 'biomesoplenty:palm_fence')
      }
      if ((px0 - x) === 11 || (px0 - x) === 24 || x === px1) {
        for (side = -1; side <= 1; side += 2) {
          z = cz + side * 2
          placeL(x, y + 2, z, 'biomesoplenty:palm_fence')
          placeL(x, y + 3, z, 'biomesoplenty:palm_fence')
          placeL(x, y + 4, z, 'minecraft:sea_lantern')
        }
      }
    }
    // 잔교 끝 등대 기둥 2개
    for (side = -1; side <= 1; side += 2) {
      x = px1; z = cz + side * 2
      for (yy = 1; yy <= 5; yy++) placeL(x, y + yy, z, (yy === 5) ? 'minecraft:sea_lantern' : ((yy & 1) ? 'minecraft:prismarine_bricks' : 'biomesoplenty:smooth_white_sandstone'))
    }
  }

  function taskLagoon() {
    var q = LM.lagoon
    var cx = rndI(q.x), cz = rndI(q.z), y = rndI(q.y), r = q.r
    var i, ang, px, pz, x, z, k
    // 해안 테두리 — 흰모래 · 프리즈마린
    for (i = 0; i < 360; i += 2) {
      ang = i * 0.017453
      for (k = 0; k < 2; k++) {
        var rr = r + 0.8 + k * 1.3
        px = rndI(cx + Math.cos(ang) * rr); pz = rndI(cz + Math.sin(ang) * rr)
        if (!I.landAt(px, pz) || I.specialAt(px, pz)) continue
        if (I.roadDistance(px, pz) <= 2.0) continue
        placeL(px, y, pz, (k === 0) ? 'minecraft:prismarine_bricks' : 'biomesoplenty:smooth_white_sandstone')
      }
    }
    // 물속 산호 · 해초 — sea_pickle
    var rngS = 7701
    for (i = 0; i < 70; i++) {
      rngS = (rngS * 1103515245 + 12345) & 0x7fffffff
      var u = rngS / 0x7fffffff
      rngS = (rngS * 1103515245 + 12345) & 0x7fffffff
      var v = rngS / 0x7fffffff
      ang = u * 6.283; var rr2 = Math.sqrt(v) * (r - 3.0)
      x = rndI(cx + Math.cos(ang) * rr2); z = rndI(cz + Math.sin(ang) * rr2)
      if (!I.specialAt(x, z)) continue
      if (airAtL(x, y - 1, z) || getL(x, y - 1, z) !== 'minecraft:water') continue
      placeL(x, y - 1, z, (i % 5 === 0) ? 'minecraft:tube_coral_fan[waterlogged=true]' : ((i % 5 === 1) ? 'minecraft:brain_coral_fan[waterlogged=true]' : ((i % 5 === 2) ? 'minecraft:fire_coral_fan[waterlogged=true]' : ((i % 5 === 3) ? 'minecraft:horn_coral_fan[waterlogged=true]' : 'minecraft:bubble_coral_fan[waterlogged=true]'))))
    }
    // 야자수 8그루 — 물못 둘레
    for (i = 0; i < 8; i++) {
      ang = (22.5 + i * 45) * 0.017453
      px = rndI(cx + Math.cos(ang) * (r + 8.5)); pz = rndI(cz + Math.sin(ang) * (r + 8.5))
      if (!I.landAt(px, pz) || I.specialAt(px, pz)) continue
      if (I.inPocket(px, pz, 3.0) || I.roadDistance(px, pz) <= 3.0 || I.inLandmark(px, pz, 0)) continue
      buildPalm(px, pz, I.heightAt(px, pz), Math.cos(ang) * 2.0, Math.sin(ang) * 2.0, 30 + i)
    }
    // 동쪽 가장자리 작은 야자잔교
    var jx = cx + rndI(r) - 2
    var jz = cz
    for (k = 0; k <= 9; k++) for (var dz = -1; dz <= 1; dz++) {
      if (!I.specialAt(jx + k, jz + dz) && !I.landAt(jx + k, jz + dz)) continue
      placeL(jx + k, y, jz + dz, (Math.abs(dz) === 1) ? 'biomesoplenty:palm_planks' : 'minecraft:oak_planks')
    }
    for (k = 0; k < 2; k++) {
      z = jz + (k === 0 ? -1 : 1)
      placeL(jx + 9, y + 1, z, 'biomesoplenty:palm_fence')
      placeL(jx + 9, y + 2, z, 'biomesoplenty:palm_fence')
      placeL(jx + 9, y + 3, z, 'minecraft:sea_lantern')
    }
  }

  function taskTemple() {
    var q = LM.temple
    var cx = rndI(q.x), cz = rndI(q.z), y = rndI(q.y), R = q.r
    var dx, dz, rr, ang, k, i, x, z, yy, id
    // ── 바닥 포석 (원형 대성소) ──
    for (dx = -R; dx <= R; dx++) for (dz = -R; dz <= R; dz++) {
      rr = Math.sqrt(dx * dx + dz * dz)
      if (rr > R) continue
      if (I.roadDistance(cx + dx, cz + dz) <= 0.5) continue   // 도로가 대성소 마당을 가로지르는 구간도 도로 포장을 남긴다
      if (rr <= 5.0) {
        id = ((dx + dz) & 1) ? 'cataclysm:azure_seastone_tiles' : 'cataclysm:polished_azure_seastone'
      } else if (rr <= q.poolR + 0.2) {
        continue // 원형 수조 — buildColumn 물
      } else if (rr <= 16.6) {
        id = ((Math.floor((dx + 80) / 2) + Math.floor((dz + 80) / 2)) & 1) ? 'cataclysm:azure_seastone_bricks' : 'cataclysm:chiseled_azure_seastone'
      } else if (rr <= 30.0) {
        ang = Math.atan2(dz, dx)
        var spk = Math.abs(((ang + Math.PI / 8) % (Math.PI / 4)) - Math.PI / 8)
        if (spk < 0.055) id = 'minecraft:chiseled_quartz_block'
        else if (rr >= 29.0) id = 'biomesoplenty:rose_quartz_block'
        else id = ((Math.floor((dx + 80) / 3) + Math.floor((dz + 80) / 3)) & 1) ? 'cataclysm:azure_seastone_tiles' : 'cataclysm:polished_azure_seastone'
      } else if (rr <= 50.5) {
        ang = Math.atan2(dz, dx)
        var spk2 = Math.abs(((ang + Math.PI / 8) % (Math.PI / 4)) - Math.PI / 8)
        if (spk2 < 0.045) id = 'minecraft:chiseled_quartz_block'
        else if (Math.abs(rr - 36.0) < 0.8 || Math.abs(rr - 44.0) < 0.8) id = 'biomesoplenty:rose_quartz_block'
        else if (rr < 36.0) id = ((Math.floor(dx / 4) + Math.floor(dz / 4)) & 1) ? 'cataclysm:azure_seastone_tiles' : 'minecraft:quartz_block'
        else if (rr < 44.0) id = ((Math.floor((ang + Math.PI) / (Math.PI / 8)) & 1) ? 'cataclysm:polished_azure_seastone' : 'cataclysm:azure_seastone_tiles')
        else id = ((Math.floor(dx / 3) + Math.floor(dz / 3)) & 1) ? 'cataclysm:azure_seastone_bricks' : 'cataclysm:azure_seastone'
      } else {
        id = ((Math.floor(dx / 2) + Math.floor(dz / 2)) & 1) ? 'biomesoplenty:rose_quartz_block' : 'minecraft:quartz_block'
      }
      placeL(cx + dx, y, cz + dz, id)
    }
    // ── 수조 테두리 난간 (높이 1) + 8개 기둥 ──
    for (i = 0; i < 360; i += 2) {
      ang = i * 0.017453
      var rrx = q.poolR + 1.15
      x = cx + rndI(Math.cos(ang) * rrx); z = cz + rndI(Math.sin(ang) * rrx)
      if (I.roadDistance(x, z) <= 1.0) continue   // 도로가 수조 가장자리를 스치는 구간
      placeL(x, y + 1, z, 'cataclysm:azure_seastone_bricks')
    }
    for (k = 0; k < 8; k++) {
      ang = k * Math.PI / 4
      x = cx + rndI(Math.cos(ang) * (q.poolR + 1.3)); z = cz + rndI(Math.sin(ang) * (q.poolR + 1.3))
      if (I.roadDistance(x, z) <= 1.0) continue   // 도로 자리는 기둥을 세우지 않는다
      placeL(x, y + 1, z, 'cataclysm:azure_seastone_pillar')
      placeL(x, y + 2, z, 'cataclysm:chiseled_azure_seastone')
      placeL(x, y + 3, z, 'minecraft:sea_lantern')
    }
    // ── 중앙 제단 섬 (r<=5.5) ──
    for (dx = -5; dx <= 5; dx++) for (dz = -5; dz <= 5; dz++) {
      rr = Math.sqrt(dx * dx + dz * dz)
      if (rr > 4.6) continue
      placeL(cx + dx, y + 1, cz + dz, ((dx + dz) & 1) ? 'cataclysm:azure_seastone_tiles' : 'cataclysm:polished_azure_seastone')
    }
    for (dx = -3; dx <= 3; dx++) for (dz = -3; dz <= 3; dz++) {
      rr = Math.sqrt(dx * dx + dz * dz)
      if (rr <= 3.4) placeL(cx + dx, y + 2, cz + dz, ((dx + dz) & 1) ? 'cataclysm:azure_seastone_bricks' : 'minecraft:chiseled_quartz_block')
    }
    for (dx = -2; dx <= 2; dx++) for (dz = -2; dz <= 2; dz++) {
      rr = Math.sqrt(dx * dx + dz * dz)
      if (rr <= 2.4) placeL(cx + dx, y + 3, cz + dz, ((dx + dz) & 1) ? 'biomesoplenty:rose_quartz_block' : 'cataclysm:azure_seastone_tiles')
    }
    placeL(cx, y + 4, cz, 'cataclysm:altar_of_abyss')
    var lc = [[-2, -2], [2, -2], [-2, 2], [2, 2]]
    for (k = 0; k < 4; k++) placeL(cx + lc[k][0], y + 1, cz + lc[k][1], 'minecraft:sea_lantern')
    // ── 내부 기둥 8개 (r=25) ──
    for (k = 0; k < 8; k++) {
      ang = (22.5 + 45 * k) * 0.017453
      x = cx + rndI(Math.cos(ang) * 25); z = cz + rndI(Math.sin(ang) * 25)
      if (I.roadDistance(x, z) <= 1.0) continue   // 도로가 마당을 가로지르는 자리는 기둥을 세우지 않는다
      for (yy = 1; yy <= 8; yy++) {
        id = (yy === 1) ? 'cataclysm:azure_seastone_bricks' : ((yy === 8) ? 'cataclysm:chiseled_azure_seastone_pillar' : ((yy % 3 === 0) ? 'minecraft:quartz_block' : 'cataclysm:azure_seastone_pillar'))
        placeL(x, y + yy, z, id)
      }
      placeL(x, y + 9, z, 'minecraft:sea_lantern')
    }
    // ── 외곽 열주 16개 (r=46 · 높이 11) + 위 고리 들보 (y+12) ──
    for (k = 0; k < 16; k++) {
      ang = k * 22.5 * 0.017453
      x = cx + rndI(Math.cos(ang) * 46); z = cz + rndI(Math.sin(ang) * 46)
      if (I.roadDistance(x, z) <= 1.0) continue   // 도로가 뚫고 지나가는 자리는 기둥을 건너뛴다(위 고리 들보는 유지)
      for (yy = 1; yy <= 11; yy++) {
        if (yy === 1) id = 'cataclysm:azure_seastone_bricks'
        else if (yy === 11) id = 'cataclysm:chiseled_azure_seastone'
        else if (yy % 4 === 0) id = 'cataclysm:azure_seastone_pillar'
        else id = (yy & 1) ? 'minecraft:quartz_block' : 'cataclysm:azure_seastone_pillar'
        placeL(x, y + yy, z, id)
      }
      placeL(x, y + 12, z, 'cataclysm:azure_seastone_bricks')
    }
    // 열주 위 고리 들보
    for (i = 0; i < 360; i += 2) {
      ang = i * 0.017453
      x = cx + rndI(Math.cos(ang) * 46); z = cz + rndI(Math.sin(ang) * 46)
      if (!placeBeamCheck(x, y + 12, z)) continue
      ang = i * 0.017453
      x = cx + rndI(Math.cos(ang) * 46); z = cz + rndI(Math.sin(ang) * 46)
      placeL(x, y + 12, z, ((i / 2) % 4 === 0) ? 'biomesoplenty:rose_quartz_block' : ((i / 2) % 2 === 0 ? 'cataclysm:azure_seastone_bricks' : 'cataclysm:chiseled_azure_seastone'))
    }
    // ── 서쪽 · 동쪽 입구 오벨리스크 2쌍 ──
    var entAngles = [Math.atan2(-37.0 - q.z, 512.0 - q.x), Math.atan2(-37.0 - q.z, 609.0 - q.x)]
    for (k = 0; k < 2; k++) {
      for (var side = -1; side <= 1; side += 2) {
        ang = entAngles[k] + side * 0.14
        x = cx + rndI(Math.cos(ang) * (R + 2.0)); z = cz + rndI(Math.sin(ang) * (R + 2.0))
        if (I.roadDistance(x, z) <= 1.0) continue
        for (yy = 1; yy <= 7; yy++) placeL(x, y + yy, z, (yy === 7) ? 'minecraft:sea_lantern' : ((yy % 3 === 0) ? 'cataclysm:azure_seastone_pillar' : 'cataclysm:azure_seastone_bricks'))
      }
    }
  }

  function placeBeamCheck(x, y, z) {
    var id = getL(x, y, z)
    return isAirId(id) || id === 'cataclysm:azure_seastone_bricks' || id === 'cataclysm:chiseled_azure_seastone' || id === 'biomesoplenty:rose_quartz_block'
  }

  function taskArena() {
    var q = LM.arena
    var cx = rndI(q.x), cz = rndI(q.z), y = rndI(q.y), R = q.r
    var dx, dz, rr, ang, k, i, x, z, yy, id
    var doorAng = nearestRoadAngle(cx, cz)
    // 바닥
    for (dx = -R; dx <= R; dx++) for (dz = -R; dz <= R; dz++) {
      rr = Math.sqrt(dx * dx + dz * dz)
      if (rr > 28.0) continue
      if (rr > 24.0 && I.roadDistance(cx + dx, cz + dz) <= 0.5) continue
      ang = Math.atan2(dz, dx)
      if (rr <= 8.0) {
        id = 'cataclysm:polished_azure_seastone'
      } else if (Math.abs(rr - 16.0) < 0.9) {
        id = 'biomesoplenty:rose_quartz_block'
      } else if (Math.abs(rr - 24.0) < 0.9) {
        id = 'minecraft:quartz_block'
      } else if (rr > 24.0) {
        id = ((Math.floor((ang + Math.PI) / (Math.PI / 8)) & 1) ? 'cataclysm:azure_seastone_tiles' : 'cataclysm:polished_azure_seastone')
      } else {
        id = ((Math.floor((dx + 40) / 4) + Math.floor((dz + 40) / 4)) & 1) ? 'cataclysm:azure_seastone_bricks' : 'cataclysm:azure_seastone_tiles'
      }
      placeL(cx + dx, y, cz + dz, id)
    }
    // 원형 외벽 (r 28.4..29.9 · 높이 6 · 서쪽 출입구 + 무너진 틈 3곳)
    for (yy = 1; yy <= 6; yy++) {
      for (dx = -30; dx <= 30; dx++) for (dz = -30; dz <= 30; dz++) {
        rr = Math.sqrt(dx * dx + dz * dz)
        if (rr < 28.4 || rr > 30.0) continue
        ang = Math.atan2(dz, dx)
        var da = Math.atan2(Math.sin(ang - doorAng), Math.cos(ang - doorAng))
        if (Math.abs(da) < 0.24 && yy <= 5) continue // 출입구
        if (yy <= 3 && (Math.abs(Math.atan2(Math.sin(ang - 0.7), Math.cos(ang - 0.7))) < 0.16 ||
            Math.abs(Math.atan2(Math.sin(ang - 3.9), Math.cos(ang - 3.9))) < 0.14 ||
            Math.abs(Math.atan2(Math.sin(ang + 1.3), Math.cos(ang + 1.3))) < 0.12)) continue // 무너진 틈
        if (yy === 6) {
          if (((dx + dz) & 1) === 0) placeL(cx + dx, y + yy, cz + dz, 'cataclysm:azure_seastone_bricks')
          continue
        }
        if (yy === 1) id = 'cataclysm:polished_azure_seastone'
        else if (yy % 3 === 0) id = 'cataclysm:azure_seastone_pillar'
        else if (h2(dx + yy * 7, dz - yy * 3, 432) < 0.16) id = 'biomesoplenty:rose_quartz_block'
        else id = 'cataclysm:azure_seastone_bricks'
        placeL(cx + dx, y + yy, cz + dz, id)
      }
    }
    // 외벽 기둥 8개 + 해랜턴
    for (k = 0; k < 8; k++) {
      ang = (22.5 + 45 * k) * 0.017453
      x = cx + rndI(Math.cos(ang) * 30.2); z = cz + rndI(Math.sin(ang) * 30.2)
      for (yy = 1; yy <= 9; yy++) placeL(x, y + yy, z, (yy === 9) ? 'minecraft:sea_lantern' : ((yy % 3 === 0) ? 'cataclysm:chiseled_azure_seastone' : 'cataclysm:azure_seastone_pillar'))
    }
    // 중앙 단 + 스킬라 제단
    for (dx = -8; dx <= 8; dx++) for (dz = -8; dz <= 8; dz++) {
      rr = Math.sqrt(dx * dx + dz * dz)
      if (rr > 8.0) continue
      if (rr <= 4.2) placeL(cx + dx, y + 3, cz + dz, ((dx + dz) & 1) ? 'cataclysm:azure_seastone_tiles' : 'biomesoplenty:rose_quartz_block')
      else if (rr <= 6.2) placeL(cx + dx, y + 2, cz + dz, ((dx + dz) & 1) ? 'cataclysm:polished_azure_seastone' : 'minecraft:quartz_block')
      else placeL(cx + dx, y + 1, cz + dz, 'cataclysm:azure_seastone_tiles')
    }
    placeL(cx, y + 4, cz, 'cataclysm:altar_of_amethyst')
    var lc = [[-7, 0], [7, 0], [0, -7], [0, 7]]
    for (k = 0; k < 4; k++) placeL(cx + lc[k][0], y + 1, cz + lc[k][1], 'minecraft:sea_lantern')
    // 아레나 바깥 부러진 기둥 6개
    for (k = 0; k < 6; k++) {
      ang = (10 + 60 * k) * 0.017453
      x = cx + rndI(Math.cos(ang) * 34); z = cz + rndI(Math.sin(ang) * 34)
      if (!I.landAt(x, z) || I.roadDistance(x, z) <= 2.0) continue
      var gy = I.heightAt(x, z)
      var hh = 2 + Math.floor(h2(x, z, 433) * 4)
      for (yy = 1; yy <= hh; yy++) placeL(x, gy + yy, z, (yy & 1) ? 'cataclysm:azure_seastone_pillar' : 'cataclysm:azure_seastone_bricks')
    }
  }
  function taskEliteYards() {
    var i, p, dx, dz, rr, r2, y, id, ang
    for (i = 0; i < POCKETS.length; i++) {
      p = POCKETS[i]
      if (!p.elite) continue
      y = rndI(p.y)
      r2 = p.r - 1.2
      for (dx = -Math.ceil(r2); dx <= Math.ceil(r2); dx++) for (dz = -Math.ceil(r2); dz <= Math.ceil(r2); dz++) {
        rr = Math.sqrt(dx * dx + dz * dz)
        if (rr > r2) continue
        var lx = rndI(p.x) + dx, lz = rndI(p.z) + dz
        if (I.roadDistance(lx, lz) <= 0.5) continue
        if (p.yard === 'coral') {
          // 초록 산호 제단 — 에메랄드 산호 바닥 문양
          ang = Math.atan2(dz, dx)
          if (rr <= 4.2) id = ((dx + dz) & 1) ? 'minecraft:emerald_block' : 'minecraft:prismarine_bricks'
          else if (Math.abs(rr - 8.0) < 0.8 || Math.abs(rr - 14.0) < 0.8) id = 'minecraft:sea_lantern'
          else if (rr < 8.0) id = ((Math.floor((dx + 40) / 2) + Math.floor((dz + 40) / 2)) & 1) ? 'minecraft:prismarine_bricks' : 'minecraft:prismarine'
          else if (rr < 14.0) id = ((Math.floor((ang + Math.PI) / (Math.PI / 8)) & 1) ? 'biomesoplenty:smooth_white_sandstone' : 'minecraft:prismarine_bricks')
          else id = ((dx + dz) & 1) ? 'biomesoplenty:white_sand' : 'biomesoplenty:smooth_white_sandstone'
        } else if (p.yard === 'palace') {
          // 진주 궁전 폐허 — 대리석 · 해석 타일 안뜰
          ang = Math.atan2(dz, dx)
          if (rr <= 4.0) id = ((dx + dz) & 1) ? 'biomesoplenty:rose_quartz_block' : 'minecraft:quartz_block'
          else if (Math.abs(rr - 8.5) < 0.8 || Math.abs(rr - 15.0) < 0.8) id = 'biomesoplenty:rose_quartz_block'
          else if (rr < 15.0) id = ((Math.floor((dx + 40) / 3) + Math.floor((dz + 40) / 3)) & 1) ? 'cataclysm:azure_seastone_tiles' : 'minecraft:quartz_block'
          else id = ((Math.floor((ang + Math.PI) / (Math.PI / 8)) & 1) ? 'cataclysm:polished_azure_seastone' : 'biomesoplenty:white_sandstone')
        } else {
          // 산호 골렘 둥지 — 어두운 해저 바닥 · 자수정 문양
          ang = Math.atan2(dz, dx)
          if (rr <= 4.5) id = ((dx + dz) & 1) ? 'minecraft:amethyst_block' : 'cataclysm:void_stone'
          else if (Math.abs(rr - 9.0) < 0.8 || Math.abs(rr - 15.0) < 0.8) id = 'biomesoplenty:rose_quartz_block'
          else if (rr < 15.0) id = ((Math.floor((ang + Math.PI) / (Math.PI / 8)) & 1) ? 'minecraft:deepslate_tiles' : 'cataclysm:void_stone')
          else id = ((dx + dz) & 1) ? 'minecraft:deepslate_tiles' : 'cataclysm:polished_obsidian'
        }
        placeL(lx, y, lz, id)
      }
    }
  }

  function taskPalaceRuin() {
    var p = null, i
    for (i = 0; i < POCKETS.length; i++) if (POCKETS[i].yard === 'palace') p = POCKETS[i]
    if (!p) return
    var cx = rndI(p.x), cz = rndI(p.z)
    var entAng = nearestRoadAngle(cx, cz)
    var k, ang, x, z, gy, hh, yy, id, rad = 24.5
    var kept = []
    for (k = 0; k < 12; k++) {
      ang = (15 + 30 * k) * 0.017453
      var da = Math.atan2(Math.sin(ang - entAng), Math.cos(ang - entAng))
      if (Math.abs(da) < 0.34) { kept.push(null); continue }
      x = cx + rndI(Math.cos(ang) * rad); z = cz + rndI(Math.sin(ang) * rad)
      if (!I.landAt(x, z) || I.specialAt(x, z)) { kept.push(null); continue }
      gy = I.heightAt(x, z)
      hh = 5 + Math.floor(h2(x, z, 440 + k) * 4)
      if (h2(x, z, 441 + k) < 0.25) hh = 2 + Math.floor(h2(x, z, 442 + k) * 2) // 부러진 기둥
      // 기단 2×2
      placeL(x, gy + 1, z, 'cataclysm:azure_seastone_bricks')
      placeL(x + 1, gy + 1, z, 'cataclysm:polished_azure_seastone')
      placeL(x, gy + 1, z + 1, 'cataclysm:polished_azure_seastone')
      for (yy = 1; yy <= hh; yy++) {
        id = (yy === hh) ? 'cataclysm:chiseled_azure_seastone' : ((yy % 3 === 0) ? 'cataclysm:azure_seastone_pillar' : ((yy & 1) ? 'cataclysm:azure_seastone_bricks' : 'minecraft:quartz_block'))
        placeL(x, gy + 1 + yy, z, id)
      }
      if (hh >= 6 && h2(x, z, 443 + k) < 0.6) placeL(x, gy + hh + 2, z, 'minecraft:sea_lantern')
      kept.push({ x: x, z: z, gy: gy, hh: hh })
      // 기둥 옆 잔해
      if (h2(x, z, 444 + k) < 0.5) placeL(x + 2, gy + 1, z, 'biomesoplenty:white_sandstone')
    }
    // 인접한 기둥 사이 아치 들보 (높이 6 · 온전한 쌍만)
    for (k = 0; k < 12; k++) {
      var a = kept[k], b = kept[(k + 1) % 12]
      if (!a || !b) continue
      if (a.hh < 6 || b.hh < 6) continue
      var dxx = b.x - a.x, dzz = b.z - a.z
      var len = Math.sqrt(dxx * dxx + dzz * dzz)
      if (len > 16) continue
      var n = Math.max(1, Math.round(len))
      for (var s = 1; s < n; s++) {
        var tx = rndI(a.x + dxx * s / n), tz = rndI(a.z + dzz * s / n)
        var topY = Math.max(a.gy, b.gy) + 7
        placeL(tx, topY, tz, (s % 2 === 0) ? 'cataclysm:azure_seastone_bricks' : 'minecraft:quartz_block')
        if (s === Math.floor(n / 2)) placeL(tx, topY + 1, tz, 'biomesoplenty:rose_quartz_block')
      }
    }
  }

  function taskDomes() {
    var domes = LM.domes || []
    var i, d, cx, cz, y, r, k, kk, dx, dz, rr, rad, ir, ang, doorAng
    for (i = 0; i < domes.length; i++) {
      d = domes[i]
      cx = rndI(d.x); cz = rndI(d.z); y = rndI(d.y); r = rndI(d.r)
      doorAng = nearestRoadAngle(cx, cz)
      // 바닥 포석 + 테두리
      for (dx = -r; dx <= r; dx++) for (dz = -r; dz <= r; dz++) {
        rr = Math.sqrt(dx * dx + dz * dz)
        if (rr > r) continue
        placeL(cx + dx, y, cz + dz, ((Math.floor((dx + 30) / 3) + Math.floor((dz + 30) / 3)) & 1) ? 'cataclysm:azure_seastone_tiles' : 'minecraft:quartz_block')
      }
      for (k = 0; k < 360; k += 4) {
        ang = k * 0.017453
        placeL(cx + rndI(Math.cos(ang) * (r + 0.5)), y, cz + rndI(Math.sin(ang) * (r + 0.5)), 'cataclysm:polished_azure_seastone')
      }
      // 내부 바닥 해랜턴 4개 (바닥에 심음)
      placeL(cx + 4, y, cz, 'minecraft:sea_lantern')
      placeL(cx - 4, y, cz, 'minecraft:sea_lantern')
      placeL(cx, y, cz + 4, 'minecraft:sea_lantern')
      placeL(cx, y, cz - 4, 'minecraft:sea_lantern')
      // 유리 돔 껍질 (반구 · 출입구 각도 앞쪽 2층은 열어 둔다)
      for (kk = 1; kk <= r; kk++) {
        rad = r * Math.cos(kk * Math.PI / (2 * r))
        if (kk === r) { placeL(cx, y + kk, cz, 'minecraft:glass'); continue }
        ir = Math.ceil(rad)
        for (dx = -ir; dx <= ir; dx++) for (dz = -ir; dz <= ir; dz++) {
          rr = Math.sqrt(dx * dx + dz * dz)
          if (rr > rad) continue
          if (rad >= 1.4 && rr <= rad - 1.3) continue
          ang = Math.atan2(dz, dx)
          if (kk <= 2 && Math.abs(Math.atan2(Math.sin(ang - doorAng), Math.cos(ang - doorAng))) < 0.30) continue
          placeL(cx + dx, y + kk, cz + dz, (kk === 1) ? 'minecraft:light_blue_stained_glass' : ((dx + dz + kk) % 5 === 0 ? 'minecraft:light_blue_stained_glass' : 'minecraft:glass'))
        }
      }
      // 프리즈마린 골격 늑골 8개
      for (var a = 0; a < 8; a++) {
        ang = a * Math.PI / 4
        for (kk = 1; kk <= r - 1; kk++) {
          rad = r * Math.cos(kk * Math.PI / (2 * r))
          var rx = cx + rndI(Math.cos(ang) * rad), rz = cz + rndI(Math.sin(ang) * rad)
          if (Math.abs(Math.atan2(Math.sin(ang - doorAng), Math.cos(ang - doorAng))) < 0.30 && kk <= 2) continue
          placeL(rx, y + kk, rz, 'minecraft:prismarine_bricks')
        }
      }
    }
  }

  function taskBubbleSprings() {
    var bs = LM.bubbles || []
    var i, b, cx, cz, y, r, k, ang, x, z, yy
    for (i = 0; i < bs.length; i++) {
      b = bs[i]
      cx = rndI(b.x); cz = rndI(b.z); y = rndI(b.y); r = b.r
      // 테두리 연석
      for (k = 0; k < 360; k += 3) {
        ang = k * 0.017453
        var rr = r + 0.9 + (k % 2 === 0 ? 0.0 : 0.7)
        x = cx + rndI(Math.cos(ang) * rr); z = cz + rndI(Math.sin(ang) * rr)
        if (I.specialAt(x, z)) continue
        placeL(x, y, z, ((k / 3) & 1) ? 'minecraft:prismarine_bricks' : 'biomesoplenty:smooth_white_sandstone')
      }
      // 기포 샘 기둥 4개 (물 밖 모서리)
      for (k = 0; k < 4; k++) {
        ang = (45 + 90 * k) * 0.017453
        x = cx + rndI(Math.cos(ang) * (r + 1.7)); z = cz + rndI(Math.sin(ang) * (r + 1.7))
        if (I.specialAt(x, z) || I.roadDistance(x, z) <= 1.2) continue
        placeL(x, y + 1, z, 'minecraft:prismarine_bricks')
        placeL(x, y + 2, z, 'minecraft:prismarine_bricks')
        placeL(x, y + 3, z, 'minecraft:sea_lantern')
      }
    }
  }

  function resamplePolyline(pts, step) {
    var out = []
    var i, d, n, t, ax, az, ay, bx, bz, by
    for (i = 0; i < pts.length - 1; i++) {
      ax = pts[i][0]; az = pts[i][1]; ay = pts[i][2]
      bx = pts[i + 1][0]; bz = pts[i + 1][1]; by = pts[i + 1][2]
      d = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az))
      n = Math.max(1, Math.round(d / step))
      for (var k = 0; k < n; k++) {
        t = k / n
        out.push([ax + (bx - ax) * t, az + (bz - az) * t, ay + (by - ay) * t])
      }
    }
    var last = pts[pts.length - 1]
    out.push([last[0], last[1], last[2]])
    return out
  }

  function taskBridges() {
    var bi, i, side, j, k, s
    for (bi = 0; bi < BRIDGES.length; bi++) {
      var br = BRIDGES[bi]
      var sm = resamplePolyline(br.pts, 1.0)
      var key = br.key
      var total = 0
      s = 0
      var nextPost = 6
      var nextPylon = 10
      var nextHang = 6
      for (i = 0; i < sm.length; i++) {
        var a = sm[Math.max(0, i - 1)], b = sm[Math.min(sm.length - 1, i + 1)]
        var tx = b[0] - a[0], tz = b[1] - a[1]
        var len = Math.sqrt(tx * tx + tz * tz) || 1
        tx /= len; tz /= len
        var px = -tz, pz = tx
        var yy = rndI(sm[i][2])
        if (i > 0) {
          s += Math.sqrt((sm[i][0] - sm[i - 1][0]) * (sm[i][0] - sm[i - 1][0]) + (sm[i][1] - sm[i - 1][1]) * (sm[i][1] - sm[i - 1][1]))
          total += 0
        }
        var half = 4.8
        var rq = I.roadQuery(sm[i][0], sm[i][1])
        if (rq.half > 0) half = rq.half
        // ── 양쪽 난간 ──
        for (side = -1; side <= 1; side += 2) {
          var lx = rndI(sm[i][0] + px * side * (half - 0.35))
          var lz = rndI(sm[i][1] + pz * side * (half - 0.35))
          var railId
          if (key === 'crystal') railId = ((i & 1) === 0) ? 'minecraft:amethyst_block' : 'biomesoplenty:rose_quartz_block'
          else if (key === 'lantern') railId = ((i & 1) === 0) ? 'cataclysm:obsidian_brick_wall' : 'minecraft:deepslate_tile_wall'
          else railId = ((i & 1) === 0) ? 'cataclysm:azure_seastone_brick_wall' : 'cataclysm:azure_seastone_wall'
          if (airAtL(lx, yy + 1, lz)) placeL(lx, yy + 1, lz, railId)
          // 기둥 · 등불
          if (s >= nextPost) {
            if (key === 'crystal') {
              placeL(lx, yy + 1, lz, 'biomesoplenty:rose_quartz_block')
              placeL(lx, yy + 2, lz, 'minecraft:amethyst_block')
              placeL(lx, yy + 3, lz, 'minecraft:amethyst_cluster')
              if (airAtL(lx, yy + 2, lz)) placeL(lx, yy + 2, lz, 'minecraft:amethyst_block')
            } else if (key === 'lantern') {
              placeL(lx, yy + 1, lz, 'cataclysm:obsidian_pillar')
              placeL(lx, yy + 2, lz, 'cataclysm:obsidian_pillar')
              placeL(lx, yy + 3, lz, 'cataclysm:void_lantern_block')
            } else {
              placeL(lx, yy + 1, lz, 'cataclysm:azure_seastone_pillar')
              placeL(lx, yy + 2, lz, 'cataclysm:azure_seastone_pillar')
              placeL(lx, yy + 3, lz, 'minecraft:sea_lantern')
            }
          }
        }
        if (s >= nextPost) nextPost += 9
        // ── 아래로 매달린 장식 ──
        if (s >= nextHang) {
          if (key === 'crystal') {
            placeL(rndI(sm[i][0]), yy - 1, rndI(sm[i][1]), 'minecraft:amethyst_block')
            placeL(rndI(sm[i][0]), yy - 2, rndI(sm[i][1]), 'minecraft:amethyst_cluster')
            var sx = rndI(sm[i][0] + px * 2.5), sz = rndI(sm[i][1] + pz * 2.5)
            placeL(sx, yy - 1, sz, 'biomesoplenty:rose_quartz_cluster')
            var sy = rndI(sm[i][0] - px * 2.5), sz2 = rndI(sm[i][1] - pz * 2.5)
            placeL(sy, yy - 1, sz2, 'biomesoplenty:rose_quartz_cluster')
          } else if (key === 'lantern') {
            placeL(rndI(sm[i][0]), yy - 1, rndI(sm[i][1]), 'cataclysm:void_lantern_block')
            placeL(rndI(sm[i][0] + px * 3), yy - 1, rndI(sm[i][1] + pz * 3), 'minecraft:soul_lantern')
            placeL(rndI(sm[i][0] - px * 3), yy - 1, rndI(sm[i][1] - pz * 3), 'minecraft:soul_lantern')
          } else {
            placeL(rndI(sm[i][0]), yy - 1, rndI(sm[i][1]), 'cataclysm:azure_seastone_pillar')
            placeL(rndI(sm[i][0]), yy - 2, rndI(sm[i][1]), 'minecraft:sea_lantern')
          }
        }
        if (s >= nextHang) nextHang += 9
        // ── 해구 바닥까지 받치는 교각 (양쪽) ──
        if (s >= nextPylon) {
          for (side = -1; side <= 1; side += 2) {
            var plx = rndI(sm[i][0] + px * side * (half - 0.8))
            var plz = rndI(sm[i][1] + pz * side * (half - 0.8))
            var fy = rndI(I.gridHeight(plx, plz))
            if (fy < 38) fy = 38
            if (fy > yy - 2) fy = yy - 2
            var pid
            if (key === 'crystal') pid = 'minecraft:deepslate_tiles'
            else if (key === 'lantern') pid = 'cataclysm:obsidian_bricks'
            else pid = 'cataclysm:azure_seastone_bricks'
            for (var pyy = fy + 1; pyy <= yy - 1; pyy++) placeL(plx, pyy, plz, pid)
            placeL(plx, yy - 1, plz, 'cataclysm:azure_seastone_pillar')
          }
          nextPylon += 14
        }
      }
    }
  }

  function lanternPostOf(zn) {
    if (zn === 10) return { post: 'biomesoplenty:white_sandstone_wall', light: 'minecraft:sea_lantern' }
    if (zn === 11) return { post: 'cataclysm:obsidian_brick_wall', light: 'cataclysm:void_lantern_block' }
    if (zn === 12) return { post: 'cataclysm:azure_seastone_brick_wall', light: 'minecraft:sea_lantern' }
    return { post: 'minecraft:prismarine_wall', light: 'minecraft:sea_lantern' }
  }

  function taskRoadLanterns() {
    var r, i, side, half, pts, arc, nextArc, ax, az, bx, bz, tx, tz, len, px, pz, lx, lz, hg, ry, zn, lp
    for (r = 0; r < ROADS.length; r++) {
      var rd = ROADS[r]
      pts = rd.pts; half = rd.half
      arc = 0; nextArc = 11
      for (i = 0; i < pts.length - 1; i++) {
        ax = pts[i][0]; az = pts[i][1]
        bx = pts[i + 1][0]; bz = pts[i + 1][1]
        var ay = pts[i][2], by = pts[i + 1][2]
        len = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az))
        if (len < 0.01) continue
        while (nextArc <= arc + len) {
          var t = (nextArc - arc) / len
          var cx = ax + (bx - ax) * t, cz = az + (bz - az) * t, cy = ay + (by - ay) * t
          tx = (bx - ax) / len; tz = (bz - az) / len
          px = -tz; pz = tx
          for (side = -1; side <= 1; side += 2) {
            lx = rndI(cx + px * side * (half + 1.9))
            lz = rndI(cz + pz * side * (half + 1.9))
            if (!I.landAt(lx, lz)) continue
            if (I.specialAt(lx, lz)) continue
            if (I.pocketAt(lx, lz, 1.0)) continue
            if (I.inLandmark(lx, lz, 0)) continue
            if (I.roadDistance(lx, lz) <= 0.6) continue
            hg = I.heightAt(lx, lz); ry = rndI(cy)
            if (Math.abs(hg - ry) > 2) continue
            if (!airAtL(lx, hg + 1, lz)) continue
            zn = I.zoneAt(lx, lz)
            lp = lanternPostOf(zn)
            placeL(lx, hg + 1, lz, lp.post)
            placeL(lx, hg + 2, lz, lp.light)
          }
          nextArc += 24
        }
        arc += len
      }
    }
  }

  function taskPocketRims() {
    var i, p, a, k, px, pz, lx, lz, g, zn, lp, angs, h
    for (i = 0; i < POCKETS.length; i++) {
      p = POCKETS[i]
      if (p.road === '') continue
      for (k = 0; k < 144; k++) {
        a = k * 3.14159265 / 72
        px = p.x + Math.cos(a) * (p.r + 0.55)
        pz = p.z + Math.sin(a) * (p.r + 0.55)
        lx = rndI(px); lz = rndI(pz)
        if (!I.landAt(lx, lz)) continue
        if (I.specialAt(lx, lz)) continue
        if (I.roadDistance(lx, lz) <= 0.4) continue
        g = I.heightAt(lx, lz)
        if (Math.abs(g - rndI(p.y)) > 1) continue
        zn = I.zoneAt(lx, lz)
        placeL(lx, g, lz, curbOf(zn))
      }
      angs = [45, 135, 225, 315]
      for (k = 0; k < 4; k++) {
        a = angs[k] * 0.017453
        px = p.x + Math.cos(a) * (p.r + 3.4)
        pz = p.z + Math.sin(a) * (p.r + 3.4)
        lx = rndI(px); lz = rndI(pz)
        if (!I.landAt(lx, lz) || I.specialAt(lx, lz) || I.roadDistance(lx, lz) <= 1.2 || I.inLandmark(lx, lz, 1)) continue
        g = I.heightAt(lx, lz)
        if (Math.abs(g - rndI(p.y)) > 2) continue
        zn = I.zoneAt(lx, lz)
        lp = lanternPostOf(zn)
        placeL(lx, g + 1, lz, lp.post)
        placeL(lx, g + 2, lz, lp.light)
      }
    }
  }
  // ════════════════════════════════════════════════════════════════
  //  산개 장식 · 지표 식물
  // ════════════════════════════════════════════════════════════════
  var SCATTER_ENTRIES = [
    { zone: 9, kind: 'coral', count: 240, spacing: 6.2, clear: 4.5, slope: 0.72 },
    { zone: 9, kind: 'palm', count: 70, spacing: 9.0, clear: 7.0, slope: 0.62 },
    { zone: 9, kind: 'reef_rock', count: 80, spacing: 8.0, clear: 5.0, slope: 0.78 },
    { zone: 9, kind: 'shell', count: 45, spacing: 9.0, clear: 5.0, slope: 0.70 },
    { zone: 10, kind: 'azure_pillar', count: 120, spacing: 8.0, clear: 6.0, slope: 0.65 },
    { zone: 10, kind: 'pearl_rock', count: 75, spacing: 8.5, clear: 5.5, slope: 0.75 },
    { zone: 10, kind: 'rose_quartz', count: 60, spacing: 7.5, clear: 4.2, slope: 0.72 },
    { zone: 11, kind: 'amethyst', count: 95, spacing: 7.5, clear: 4.5, slope: 0.75 },
    { zone: 11, kind: 'void_spike', count: 70, spacing: 7.5, clear: 4.0, slope: 0.78 },
    { zone: 11, kind: 'obsidian_ruin', count: 36, spacing: 12.0, clear: 5.5, slope: 0.62 },
    { zone: 12, kind: 'coral_garden', count: 55, spacing: 10.0, clear: 8.0, slope: 0.62 },
    { zone: 12, kind: 'rose_quartz', count: 70, spacing: 8.0, clear: 4.5, slope: 0.72 },
    { zone: 12, kind: 'azure_ruin', count: 55, spacing: 8.5, clear: 4.8, slope: 0.70 }
  ]
  var PLANT_ENTRIES = [
    { zone: 9, kind: 'sea_oats', count: 180 },
    { zone: 9, kind: 'watergrass', count: 160 },
    { zone: 9, kind: 'pink_hibiscus', count: 90 },
    { zone: 9, kind: 'blue_hydrangea', count: 80 },
    { zone: 9, kind: 'high_grass', count: 120 },
    { zone: 10, kind: 'glowflower', count: 90 },
    { zone: 10, kind: 'clover', count: 80 },
    { zone: 10, kind: 'wildflower', count: 80 },
    { zone: 10, kind: 'pink_hibiscus', count: 60 },
    { zone: 11, kind: 'sculk_vein', count: 120 },
    { zone: 11, kind: 'bush', count: 50 },
    { zone: 11, kind: 'dead_grass', count: 60 },
    { zone: 12, kind: 'blue_hydrangea', count: 90 },
    { zone: 12, kind: 'pink_hibiscus', count: 80 },
    { zone: 12, kind: 'glowflower', count: 70 },
    { zone: 12, kind: 'high_grass', count: 90 }
  ]

  var PLANT_IDS = {
    sea_oats: 'biomesoplenty:sea_oats', watergrass: 'biomesoplenty:watergrass', pink_hibiscus: 'biomesoplenty:pink_hibiscus',
    blue_hydrangea: 'biomesoplenty:blue_hydrangea', high_grass: 'biomesoplenty:high_grass', glowflower: 'biomesoplenty:glowflower',
    clover: 'biomesoplenty:clover', wildflower: 'biomesoplenty:wildflower', bush: 'biomesoplenty:bush', dead_grass: 'biomesoplenty:dead_grass',
    sculk_vein: 'minecraft:sculk_vein'
  }

  function reserveOk(job, x, z, r) {
    var used = job.used
    var i, u, dx, dz, rr
    for (i = 0; i < used.length; i++) {
      u = used[i]
      rr = r + u.r
      dx = x - u.x; dz = z - u.z
      if (dx * dx + dz * dz < rr * rr) return false
    }
    return true
  }

  function placeScatterKind(kind, x, z, h, salt) {
    if (kind === 'coral') buildCoralCluster(x, z, h, salt)
    else if (kind === 'palm') buildPalm(x, z, h, (h2(x, z, 301 + salt) - 0.5) * 2.0, (h2(x + 5, z, 302 + salt) - 0.5) * 2.0, salt)
    else if (kind === 'reef_rock') buildReefRock(x, z, h, salt)
    else if (kind === 'shell') buildShell(x, z, h, salt)
    else if (kind === 'azure_pillar') buildAzurePillar(x, z, h, salt)
    else if (kind === 'pearl_rock') buildPearlRock(x, z, h, salt)
    else if (kind === 'rose_quartz') buildRoseQuartz(x, z, h, salt)
    else if (kind === 'amethyst') buildAmethyst(x, z, h, salt)
    else if (kind === 'void_spike') buildVoidSpike(x, z, h, salt)
    else if (kind === 'obsidian_ruin') buildObsidianRuin(x, z, h, salt)
    else if (kind === 'coral_garden') buildCoralGarden(x, z, h, salt)
    else if (kind === 'azure_ruin') buildAzureRuin(x, z, h, salt)
  }

  function cellCenter(idx, out) {
    var row = Math.floor(idx / I.RX), col = idx % I.RX
    out[0] = I.BX0 + (col + 0.5) * I.CX
    out[1] = I.BZ0 + (row + 0.5) * I.CZ
  }

  function rngNext(job) {
    job.rng = (job.rng * 1103515245 + 12345) & 0x7fffffff
    return job.rng / 0x7fffffff
  }

  function scatterTick(job, deadline, startPlaced, maxOps) {
    var st = job.scatter
    var entries = SCATTER_ENTRIES
    var tmp = [0, 0]
    while (st.ei < entries.length) {
      var e = entries[st.ei]
      var cells = job.zcells[e.zone]
      if (!cells || cells.length === 0) { st.ei++; st.placed = 0; st.attempts = 0; continue }
      var maxAttempts = e.count * 34
      while (st.placed < e.count && st.attempts < maxAttempts) {
        st.attempts++
        var ci = cells[Math.floor(rngNext(job) * cells.length) % cells.length]
        cellCenter(ci, tmp)
        var lx = rndI(tmp[0] + (rngNext(job) - 0.5) * I.CX * 1.2)
        var lz = rndI(tmp[1] + (rngNext(job) - 0.5) * I.CZ * 1.2)
        if (I.zoneAt(lx, lz) !== e.zone) continue
        if (I.specialAt(lx, lz)) continue
        if (I.inPocket(lx, lz, 3.0)) continue
        if (I.inLandmark(lx, lz, 1.5)) continue
        if (I.roadDistance(lx, lz) <= e.clear) continue
        if (I.slopeAt(lx, lz) > e.slope) continue
        if (!reserveOk(job, lx, lz, e.spacing * 0.5)) continue
        var h = I.heightAt(lx, lz)
        if (!airAtL(lx, h + 1, lz) || !airAtL(lx, h + 2, lz)) continue
        if (e.kind === 'palm' || e.kind === 'coral_garden') {
          if (!airAtL(lx, h + 3, lz)) continue
        }
        placeScatterKind(e.kind, lx, lz, h, 500 + st.ei * 37 + st.placed)
        job.used.push({ x: lx, z: lz, r: e.spacing * 0.5 })
        st.placed++
        st.totalPlaced++
        if ((PLACED - startPlaced) >= maxOps || Date.now() >= deadline) return false
      }
      st.ei++; st.placed = 0; st.attempts = 0
      if ((PLACED - startPlaced) >= maxOps || Date.now() >= deadline) return false
    }
    return true
  }

  function plantsTick(job, deadline, startPlaced, maxOps) {
    var st = job.plants
    var entries = PLANT_ENTRIES
    var tmp = [0, 0]
    while (st.ei < entries.length) {
      var e = entries[st.ei]
      var cells = job.zcells[e.zone]
      if (!cells || cells.length === 0) { st.ei++; st.placed = 0; st.attempts = 0; continue }
      var maxAttempts = e.count * 22
      while (st.placed < e.count && st.attempts < maxAttempts) {
        st.attempts++
        var ci = cells[Math.floor(rngNext(job) * cells.length) % cells.length]
        cellCenter(ci, tmp)
        var lx = rndI(tmp[0] + (rngNext(job) - 0.5) * I.CX * 1.2)
        var lz = rndI(tmp[1] + (rngNext(job) - 0.5) * I.CZ * 1.2)
        if (I.zoneAt(lx, lz) !== e.zone) continue
        if (I.specialAt(lx, lz)) continue
        if (I.inPocket(lx, lz, 3.0)) continue
        if (I.inLandmark(lx, lz, 1.5)) continue
        if (I.roadDistance(lx, lz) <= 1.8) continue
        if (I.slopeAt(lx, lz) > 0.62) continue
        var h = I.heightAt(lx, lz)
        if (!airAtL(lx, h + 1, lz)) continue
        placeL(lx, h + 1, lz, PLANT_IDS[e.kind])
        st.placed++
        st.totalPlaced++
        if ((PLACED - startPlaced) >= maxOps || Date.now() >= deadline) return false
      }
      st.ei++; st.placed = 0; st.attempts = 0
      if ((PLACED - startPlaced) >= maxOps || Date.now() >= deadline) return false
    }
    return true
  }

  // ════════════════════════════════════════════════════════════════
  //  검증 체크 · 완료 검증
  // ════════════════════════════════════════════════════════════════
  var ROAD_ID_SET = {
    'biomesoplenty:white_sand': 1, 'minecraft:smooth_sandstone': 1, 'minecraft:prismarine_bricks': 1, 'minecraft:prismarine': 1,
    'cataclysm:polished_azure_seastone': 1, 'minecraft:quartz_block': 1, 'minecraft:smooth_quartz': 1, 'cataclysm:azure_seastone_tiles': 1,
    'cataclysm:obsidian_bricks': 1, 'cataclysm:void_stone': 1, 'minecraft:deepslate_tiles': 1,
    'cataclysm:chiseled_azure_seastone': 1, 'biomesoplenty:rose_quartz_block': 1, 'cataclysm:azure_seastone_bricks': 1
  }
  var TEMPLE_FLOOR_SET = { 'cataclysm:azure_seastone_tiles': 1, 'cataclysm:polished_azure_seastone': 1, 'cataclysm:azure_seastone_bricks': 1, 'cataclysm:chiseled_azure_seastone': 1, 'minecraft:chiseled_quartz_block': 1, 'biomesoplenty:rose_quartz_block': 1, 'minecraft:quartz_block': 1 }
  var ARENA_FLOOR_SET = { 'cataclysm:azure_seastone_tiles': 1, 'cataclysm:polished_azure_seastone': 1, 'cataclysm:azure_seastone_bricks': 1, 'biomesoplenty:rose_quartz_block': 1, 'minecraft:quartz_block': 1 }

  function rrpgI3Checks(level) {
    var checks = []
    var i, g, p, x, z, y, q, pts, mid, rr
    function add(n, lx, ly, lz, want, any) { checks.push({ n: n, x: lx + OX, y: ly, z: lz + OZ, want: want, any: any }) }
    // 관문 3곳 (beamY = y + 10 · 키스톤)
    var gateWant = ['biomesoplenty:smooth_white_sandstone', 'cataclysm:chiseled_azure_seastone', 'cataclysm:chiseled_azure_seastone']
    for (i = 0; i < GATES.length; i++) {
      g = GATES[i]
      add('gate' + g.id, g.x, rndI(g.y) + 10, g.z, gateWant[i % 3])
    }
    // 산호 부두 아치 · 잔교 끝
    q = LM.harbor
    add('harbor_arch', rndI(q.arch.x), rndI(q.y) + 8, rndI(q.arch.z), 'minecraft:chiseled_stone_bricks')
    add('harbor_arch_pillar', rndI(q.arch.x), rndI(q.y) + 1, rndI(q.arch.z) + 5, 'biomesoplenty:smooth_white_sandstone')
    add('harbor_pier', rndI(q.pierEnd[0]), rndI(q.y), rndI(q.z), 'minecraft:oak_planks')
    add('harbor_plaza', rndI(q.plazaX), rndI(q.y), rndI(q.plazaZ), '', ['biomesoplenty:smooth_white_sandstone', 'minecraft:prismarine_bricks', 'biomesoplenty:white_sand', 'biomesoplenty:white_sandstone'])
    // 산호초 석호 · 물웅덩이 · 기포 샘 · 유리 돔
    q = LM.lagoon
    add('lagoon_water', rndI(q.x), rndI(q.y), rndI(q.z), 'minecraft:water')
    var tp0 = LM.tidePools[0]
    add('tide_water', rndI(tp0.x), rndI(tp0.y), rndI(tp0.z), 'minecraft:water')
    var bb0 = LM.bubbles[0]
    add('bubble_water', rndI(bb0.x), rndI(bb0.y), rndI(bb0.z), 'minecraft:water')
    add('bubble_soul', rndI(bb0.x), rndI(bb0.y) - 2, rndI(bb0.z), 'minecraft:soul_sand')
    var dm0 = LM.domes[0]
    add('dome_top', rndI(dm0.x), rndI(dm0.y) + rndI(dm0.r), rndI(dm0.z), 'minecraft:glass')
    // 대성소 · 레비아탄 제단
    q = LM.temple
    add('temple_altar', rndI(q.x), rndI(q.y) + 4, rndI(q.z), 'cataclysm:altar_of_abyss')
    add('temple_pool', rndI(q.x) + 10, rndI(q.y), rndI(q.z), 'minecraft:water')
    add('temple_floor', rndI(q.x) + 20, rndI(q.y), rndI(q.z), '', ['cataclysm:azure_seastone_tiles', 'cataclysm:polished_azure_seastone', 'cataclysm:azure_seastone_bricks', 'cataclysm:chiseled_azure_seastone', 'minecraft:chiseled_quartz_block', 'biomesoplenty:rose_quartz_block', 'minecraft:quartz_block'])
    add('temple_pillar', rndI(q.x) + 46, rndI(q.y) + 11, rndI(q.z), 'cataclysm:chiseled_azure_seastone')
    // 원형 아레나 · 스킬라 제단
    q = LM.arena
    add('arena_altar', rndI(q.x), rndI(q.y) + 4, rndI(q.z), 'cataclysm:altar_of_amethyst')
    add('arena_floor', rndI(q.x) + 12, rndI(q.y), rndI(q.z), '', ['cataclysm:azure_seastone_tiles', 'cataclysm:polished_azure_seastone', 'cataclysm:azure_seastone_bricks', 'biomesoplenty:rose_quartz_block', 'minecraft:quartz_block'])
    // 해구 다리 2곳 — 가운데 덱
    for (i = 0; i < BRIDGES.length; i++) {
      pts = BRIDGES[i].pts
      mid = pts[Math.floor(pts.length / 2)]
      add('bridge_' + BRIDGES[i].key, rndI(mid[0]), rndI(mid[2]), rndI(mid[1]), '', ['__road__'])
    }
    // 사냥터 공터 H1~H14 14곳 — 중심 지면이 비어 있지 않음
    for (i = 0; i < POCKETS.length; i++) {
      p = POCKETS[i]
      add('pocket' + p.id, rndI(p.x), rndI(p.y), rndI(p.z), '', ['__ground__'])
    }
    // 도로 표본 (각 도로 3~5곳)
    for (i = 0; i < ROADS.length; i++) {
      pts = ROADS[i].pts
      var step = Math.max(1, Math.floor(pts.length / 5))
      for (var k = Math.floor(step / 2); k < pts.length; k += step) {
        var rlx = rndI(pts[k][0]), rlz = rndI(pts[k][1])
        add('road_' + ROADS[i].key + '_' + k, rlx, I.heightAt(rlx, rlz), rlz, '', ['__road__'])
      }
    }
    return checks
  }

  function rrpgI3VerifyBuild(level) {
    var checks = rrpgI3Checks(level)
    var fails = []
    for (var i = 0; i < checks.length; i++) {
      var c = checks[i]
      var id = rawBlockId(level, c.x, c.y, c.z)
      var ok = false
      if (c.any) {
        if (c.any[0] === '__ground__') ok = (id !== '' && id !== 'minecraft:air' && id !== 'minecraft:water' && id !== 'minecraft:lava')
        else if (c.any[0] === '__road__') ok = !!ROAD_ID_SET[id]
        else ok = (c.any.indexOf(id) >= 0)
      } else ok = (id === c.want)
      if (!ok) fails.push({ n: c.n, x: c.x - OX, y: c.y, z: c.z - OZ, want: c.any ? c.any.join('|') : c.want, got: id })
    }
    return { total: checks.length, fails: fails, ok: fails.length === 0 }
  }

  // ════════════════════════════════════════════════════════════════
  //  분할 생성 엔진
  // ════════════════════════════════════════════════════════════════
  var JOB = null
  function buildLock() { try { return (W && W.buildLock) ? W.buildLock : null } catch (eLk) { return null } }
  var TICK_BUDGET_MS = 30    // 2026-12-29 형락님 "섬생성틱 30ms로" — 기존 40ms/6400 → 30ms/4800
  var MAX_OPS = 4800
  var LOG_EVERY = 60
  var lastLog = 0
  var lastPct = -1
  var lastPendingTry = 0
  var TOTAL_SCATTER = 0, TOTAL_PLANTS = 0, TOTAL_ROADS = ROADS.length, TOTAL_POCKETS = POCKETS.length
  for (var _si = 0; _si < SCATTER_ENTRIES.length; _si++) TOTAL_SCATTER += SCATTER_ENTRIES[_si].count
  for (var _pi = 0; _pi < PLANT_ENTRIES.length; _pi++) TOTAL_PLANTS += PLANT_ENTRIES[_pi].count

  function buildTasksList() {
    return [
      ['glass_arches', taskGlassArches],
      ['gates', taskGates],
      ['harbor', taskHarbor],
      ['lagoon', taskLagoon],
      ['temple', taskTemple],
      ['arena', taskArena],
      ['elite_yards', taskEliteYards],
      ['palace_ruin', taskPalaceRuin],
      ['domes', taskDomes],
      ['bubble_springs', taskBubbleSprings],
      ['bridges', taskBridges],
      ['road_lanterns', taskRoadLanterns],
      ['pocket_rims', taskPocketRims]
    ]
  }

  function buildZCells() {
    var zc = { 9: [], 10: [], 11: [], 12: [] }
    var n = I.RX * I.RZ
    var gz = I.GRID.zone
    for (var i = 0; i < n; i++) {
      var z = gz[i]
      if (z >= 9 && z <= 12) zc[z].push(i)
    }
    return zc
  }

  function buildClearCmds() {
    var cmds = []
    var x, z, y, y2
    // 128×128×2 = 32,768 블록 (fill 한도) — 최저 지형(y 39) 아래부터 구조물 최고층(122)까지
    for (y = SANDBOX_Y0; y <= SANDBOX_Y1; y += 2) {
      y2 = Math.min(SANDBOX_Y1, y + 1)
      for (x = FL_X0; x <= FL_X1; x += 128) {
        for (z = FL_Z0; z <= FL_Z1; z += 128) {
          cmds.push('fill ' + x + ' ' + y + ' ' + z + ' ' + Math.min(FL_X1, x + 127) + ' ' + y2 + ' ' + Math.min(FL_Z1, z + 127) + ' minecraft:air')
        }
      }
    }
    return cmds
  }

  function i3Cmd(server, cmd) {
    try { server.runCommandSilent('execute in ' + DIM + ' run ' + cmd) } catch (e) { ERRORS++; try { console.error('[RRPG3] 명령 실패: ' + cmd + ' / ' + e) } catch (e2) {} }
  }

  function i3ForceloadBox(server, add) {
    var tag = add ? 'add' : 'remove'
    var cx0 = Math.floor(FL_X0 / 16), cx1 = Math.floor(FL_X1 / 16)
    var cz0 = Math.floor(FL_Z0 / 16), cz1 = Math.floor(FL_Z1 / 16)
    var maxSide = 15
    var cx, cz, cxe, cze
    for (cx = cx0; cx <= cx1; cx += maxSide) {
      cxe = Math.min(cx1, cx + maxSide - 1)
      for (cz = cz0; cz <= cz1; cz += maxSide) {
        cze = Math.min(cz1, cz + maxSide - 1)
        i3Cmd(server, 'forceload ' + tag + ' ' + (cx * 16) + ' ' + (cz * 16) + ' ' + (cxe * 16 + 15) + ' ' + (cze * 16 + 15))
      }
    }
  }

  function i3TelPlayer(p, server, x, y, z, yaw) {
    var name = '@p'
    try { if (typeof p.username === 'string' && p.username) name = p.username } catch (e0) {}
    try { if (name === '@p' && typeof p.getUsername === 'function') name = String(p.getUsername()) } catch (e1) {}
    try { server.runCommandSilent('execute in ' + DIM + ' run tp ' + name + ' ' + x + ' ' + y + ' ' + z + ' ' + yaw + ' 0'); return true } catch (e2) { return false }
  }
  function i3Tell(p, txt) { try { if (p && typeof p.tell === 'function') p.tell(String(txt)) } catch (e0) {} }
  // 2026-12-29 형락님 승인 수정([5곳도 같이 수정]):
  //   서버의 Player.playSound(...)는 내부적으로 level.playSound(except=this, ...)라 본인에게는 안 들리고
  //   주변 사람에게만 들린다 → 본인 전용 playNotifySound로만 재생한다(다른 사람에게는 들리지 않음).
  var I3_SND_EV_CLS = null, I3_SND_SRC_CLS = null, I3_SND_RL_CLS = null
  function i3SoundEventOf(id) {
    try {
      if (!I3_SND_EV_CLS) I3_SND_EV_CLS = Java.loadClass('net.minecraft.sounds.SoundEvent')
      if (!I3_SND_RL_CLS) I3_SND_RL_CLS = Java.loadClass('net.minecraft.resources.ResourceLocation')
      return I3_SND_EV_CLS.createVariableRangeEvent(I3_SND_RL_CLS.parse(String(id)))
    } catch (e0) { return null }
  }
  function i3Sound(p, id) {
    try {
      if (!p || typeof p.playNotifySound !== 'function') return false
      if (!I3_SND_SRC_CLS) I3_SND_SRC_CLS = Java.loadClass('net.minecraft.sounds.SoundSource')
      var ev = i3SoundEventOf(id)
      if (ev !== null) { p.playNotifySound(ev, I3_SND_SRC_CLS.PLAYERS, 0.8, 1.0); return true }
    } catch (e0) {}
    return false
  }

  function hasLegacyBuilt(server) {
    if (!server) return false
    for (var i = 0; i < LEGACY_BUILT_KEYS.length; i++) {
      try { if (String(server.persistentData.getString(LEGACY_BUILT_KEYS[i]) || '') === '1') return true } catch (e0) {}
    }
    return false
  }
  // 예전(v1/v2) 섬이 있던 월드면 이번 v3 재건축은 전체 clear 후 짓는다. 옛 표식은 내린다.
  function markClearIfLegacy(server) {
    if (!server) return false
    var had = hasLegacyBuilt(server)
    if (had) { try { server.persistentData.putString(CLEAR_KEY, '1') } catch (e1) {} }
    for (var i = 0; i < LEGACY_BUILT_KEYS.length; i++) {
      try { server.persistentData.putString(LEGACY_BUILT_KEYS[i], '0') } catch (e2) {}
    }
    return had
  }
  function oldCleanupPending(server) {
    try {
      var c = (W.srv && W.srv.oldIslandCleanup) ? W.srv.oldIslandCleanup : null
      if (c && typeof c.isPending === 'function') return !!c.isPending(server)
    } catch (e0) {}
    return false
  }
  function clearPendingOf(server) {
    try { return String(server.persistentData.getString(CLEAR_KEY) || '') === '1' } catch (e0) { return false }
  }

  function startBuild(server, force) {
    if (JOB) return false
    if (!server) return false
    var LK = buildLock()
    if (LK) {
      // 전역 순차 잠금 — 다른 섬 작업이 실행 중이거나 끝난 직후 쿨다운이면 거절 (동시 실행 0%)
      if (LK.busy()) return false
      if (LK.cooldownLeft() > 0) return false
      if (LK.isPaused(server)) return false
    }
    if (oldCleanupPending(server)) {
      try { console.info('[RRPG3] 구 섬 정리(RRPG구섬정리)가 끝난 뒤 침몰한 산호 도시 재건축을 시작합니다.') } catch (eW) {}
      return false
    }
    markClearIfLegacy(server)
    var level = null
    try { level = server.getLevel(DIM) } catch (eL) { level = null }
    if (!level) {
      try { console.error('[RRPG3] kubejs:rrpg 레벨을 찾지 못해 침몰한 산호 도시 생성을 시작하지 못했습니다.') } catch (eE) {}
      return false
    }
    if (force) {
      // 강제 재생성: 완료 표식 내리고 전체 clear 재건축으로 표시
      try { server.persistentData.putString(BUILD_KEY, '0') } catch (eF0) {}
      try { server.persistentData.putString(CLEAR_KEY, '1') } catch (eF1) {}
    }
    var testMode = false
    try { testMode = !!(typeof global !== 'undefined' && global && global.__RRPG_I3_TEST) } catch (eT) {}
    var clearReq = !!force || clearPendingOf(server)
    if (LK && !LK.acquire('island3', '3섬(침몰한 산호 도시)')) return false
    var job = {
      server: server, level: level, force: !!force, cleared: clearReq, stage: 'init', startedAt: Date.now(),
      forceloadOn: false, tasks: buildTasksList(), taskIdx: 0,
      clearCmds: clearReq ? buildClearCmds() : [], clearIdx: 0,
      ti: 0, tj: 0, terrainCellsDone: 0,
      zcells: null, used: [], rng: 20261229,
      scatter: { ei: 0, placed: 0, attempts: 0, totalPlaced: 0 },
      plants: { ei: 0, placed: 0, attempts: 0, totalPlaced: 0 },
      placedStart: PLACED, testMode: testMode, progress: 0, lastLogPct: -1,
      failure: null, verified: null
    }
    JOB = job
    levelRef = level
    PLACED = 0
    ERRORS = 0
    try { console.info('[RRPG3] 침몰한 산호 도시(3번째 섬) 생성 작업 시작 — ' + (force ? '강제 재생성' : (clearReq ? 'v3 전체 clear 재건축' : '신규')) + ' · 중심 ' + OX + ',' + OZ + ' · forceload ' + FL_X0 + '..' + FL_X1 + ' / ' + FL_Z0 + '..' + FL_Z1 + ' · 예산 ' + TICK_BUDGET_MS + 'ms/' + MAX_OPS + '블록') } catch (eLog) {}
    return true
  }

  function jobProgress(job) {
    var st = job.stage
    if (st === 'init') return 0
    if (st === 'forceload') return 1
    if (st === 'clear') return 1 + Math.floor(3 * Math.min(1, job.clearIdx / Math.max(1, job.clearCmds.length)))
    if (st === 'terrain') return 4 + Math.floor(68 * Math.min(1, job.terrainCellsDone / (I.RX * I.RZ)))
    if (st === 'tasks') return 72 + Math.floor(12 * Math.min(1, job.taskIdx / job.tasks.length))
    if (st === 'scatter') return 84 + Math.floor(9 * Math.min(1, job.scatter.totalPlaced / Math.max(1, TOTAL_SCATTER)))
    if (st === 'plants') return 93 + Math.floor(6 * Math.min(1, job.plants.totalPlaced / Math.max(1, TOTAL_PLANTS)))
    return 99
  }

  function tickBuild(server) {
    var job = JOB
    if (!job) return
    var budgetMs = job.testMode ? 100000 : TICK_BUDGET_MS
    var maxOps = job.testMode ? 100000000 : MAX_OPS
    var deadline = Date.now() + budgetMs
    var startPlaced = PLACED
    levelRef = job.level
    try {
      var guard = 0
      while (guard++ < 200) {
        var st = job.stage
        if (st === 'init') {
          job.zcells = buildZCells()
          job.stage = 'forceload'
          job.forceloadOn = true
          i3ForceloadBox(job.server, true)
          job.stage = job.clearCmds.length > 0 ? 'clear' : 'terrain'
        } else if (st === 'clear') {
          var nclear = 0
          while (job.clearIdx < job.clearCmds.length) {
            i3Cmd(job.server, job.clearCmds[job.clearIdx++])
            nclear++
            if (nclear >= 4 || Date.now() >= deadline) break
          }
          if (job.clearIdx >= job.clearCmds.length) job.stage = 'terrain'
          if (Date.now() >= deadline) break
        } else if (st === 'terrain') {
          terrainTick(job, deadline, startPlaced, maxOps)
          if (job.tj >= I.RZ) { job.stage = 'tasks'; job.taskIdx = 0 }
          else break
        } else if (st === 'tasks') {
          if (job.taskIdx >= job.tasks.length) { job.stage = 'scatter'; job.scatter.ei = 0; job.scatter.placed = 0; job.scatter.attempts = 0 }
          else {
            job.tasks[job.taskIdx][1]()
            job.taskIdx++
            if (job.testMode) continue
            if (Date.now() >= deadline && (PLACED - startPlaced) >= maxOps) break
            if (Date.now() >= deadline) break
          }
        } else if (st === 'scatter') {
          var done = scatterTick(job, deadline, startPlaced, maxOps)
          if (done) { job.stage = 'plants'; job.plants.ei = 0; job.plants.placed = 0; job.plants.attempts = 0 }
          else break
        } else if (st === 'plants') {
          var done2 = plantsTick(job, deadline, startPlaced, maxOps)
          if (done2) { job.stage = 'finish' }
          else break
        } else if (st === 'finish') {
          finishBuild(job)
          break
        } else {
          JOB = null
          break
        }
      }
      job.progress = jobProgress(job)
      if (Date.now() - lastLog > LOG_EVERY * 1000 && job.progress !== lastPct) {
        lastLog = Date.now(); lastPct = job.progress
        try { console.info('[RRPG3] 침몰한 산호 도시 생성 ' + job.progress + '% — ' + job.stage + ' · 배치 ' + PLACED + ' · 오류 ' + ERRORS) } catch (eLog2) {}
      }
    } catch (eTick) {
      try { console.error('[RRPG3] 생성 틱 오류 (' + job.stage + '): ' + eTick) } catch (eLog3) {}
      job.failure = String(eTick)
      try { if (job.forceloadOn) i3ForceloadBox(job.server, false) } catch (eFL) {}
      job.forceloadOn = false
      JOB = null
      var lkE = buildLock()
      if (lkE) lkE.release('island3', 'error')
    }
  }

  function cancelBuild() {
    if (!JOB) return false
    var job = JOB
    try { if (job.forceloadOn) i3ForceloadBox(job.server, false) } catch (eFL) {}
    job.forceloadOn = false
    JOB = null
    var lk = buildLock()
    if (lk) lk.release('island3', 'cancelled')
    try { console.info('[RRPG3] 사용자 취소 — ' + job.stage + ' ' + job.progress + '% 에서 중단 · forceload 해제') } catch (eL) {}
    return true
  }

  function terrainTick(job, deadline, startPlaced, maxOps) {
    var lx, lz, x0, x1, z0, z1, zc
    var RXc = I.RX, RZc = I.RZ
    var gz = I.GRID.zone
    while (job.tj < RZc) {
      zc = gz[job.tj * RXc + job.ti]
      var scan = (zc > 0)
      if (!scan) {
        if (job.ti > 0 && gz[job.tj * RXc + job.ti - 1] > 0) scan = true
        else if (job.ti < RXc - 1 && gz[job.tj * RXc + job.ti + 1] > 0) scan = true
        else if (job.tj > 0 && gz[(job.tj - 1) * RXc + job.ti] > 0) scan = true
        else if (job.tj < RZc - 1 && gz[(job.tj + 1) * RXc + job.ti] > 0) scan = true
      }
      if (scan) {
        x0 = Math.floor(I.BX0 + job.ti * I.CX)
        x1 = Math.floor(I.BX0 + (job.ti + 1) * I.CX) - 1
        z0 = Math.floor(I.BZ0 + job.tj * I.CZ)
        z1 = Math.floor(I.BZ0 + (job.tj + 1) * I.CZ) - 1
        for (lx = x0; lx <= x1; lx++) {
          if (lx < TX0 || lx > TX1) continue
          for (lz = z0; lz <= z1; lz++) {
            if (lz < TZ0 || lz > TZ1) continue
            if (I.zoneAt(lx, lz) > 0) buildColumn(lx, lz)
          }
        }
      }
      job.ti++
      if (job.ti >= RXc) { job.ti = 0; job.tj++ }
      job.terrainCellsDone++
      if ((PLACED - startPlaced) >= maxOps || Date.now() >= deadline) return
    }
  }

  function finishBuild(job) {
    var vr = rrpgI3VerifyBuild(job.level)
    job.verified = vr
    if (job.forceloadOn) i3ForceloadBox(job.server, false)
    job.forceloadOn = false
    var good = vr.ok && ERRORS === 0
    if (good) {
      try { job.server.persistentData.putString(BUILD_KEY, '1') } catch (eS) {}
      try { job.server.persistentData.putString(CLEAR_KEY, '0') } catch (eS3) {}
      SRV._i3Summary = { scatter: job.scatter.totalPlaced, plants: job.plants.totalPlaced, tasks: job.taskIdx, placed: PLACED, errors: ERRORS,
                         verified: vr.ok, checkTotal: vr.total, seconds: Math.round((Date.now() - job.startedAt) / 1000) }
      try { console.info('[RRPG3] 침몰한 산호 도시 생성 완료 — 검증 ' + vr.total + '/' + vr.total + ' · 배치 ' + PLACED + '블록 · 산개 ' + job.scatter.totalPlaced + ' · 식물 ' + job.plants.totalPlaced + ' · 전투 마당 ' + POCKETS.length + ' · 도로 ' + ROADS.length + ' · ' + Math.round((Date.now() - job.startedAt) / 1000) + '초') } catch (eL) {}
    } else {
      try {
        console.error('[RRPG3] 침몰한 산호 도시 생성 검증 실패 — 검증 ' + vr.ok + ' · 실패 ' + vr.fails.length + ' · 배치 오류 ' + ERRORS)
        for (var i = 0; i < vr.fails.length && i < 14; i++) {
          var f = vr.fails[i]
          console.error('[RRPG3]  실패 ' + f.n + ' (' + f.x + ',' + f.y + ',' + f.z + ') 기대=' + f.want + ' 실제=' + f.got)
        }
      } catch (eE) {}
    }
    job.stage = 'done'
    JOB = null
    var lkF = buildLock()
    if (lkF) lkF.release('island3', good ? 'done' : 'verify_fail')
  }

  // ════════════════════════════════════════════════════════════════
  //  부두 아치 상호 텔레포트 — 잿빛 왕관 「잿불 대장간 폐허 부두」 ↔ 침몰한 산호 도시 「산호 부두」
  // ════════════════════════════════════════════════════════════════
  var HARBOR_ARCH_GX = 0, HARBOR_ARCH_GY = 84, HARBOR_ARCH_GZ = 0
  ;(function () {
    if (LM.harbor && LM.harbor.arch) {
      HARBOR_ARCH_GX = rndI(LM.harbor.arch.x) + OX
      HARBOR_ARCH_GY = rndI(LM.harbor.y) + 8
      HARBOR_ARCH_GZ = rndI(LM.harbor.arch.z) + OZ
    }
  })()
  var ASH_ARCH_GX = 3569, ASH_ARCH_GY = 88, ASH_ARCH_GZ = -181
  var ASH_PIER_LOCAL_Z = 492.5, ASH_DOCK_Y = 80, ASH_OX = 3000, ASH_OZ = -650
  ;(function () {
    var i2 = null
    try { i2 = (W && typeof W.getIsland2 === 'function') ? W.getIsland2() : null } catch (e0) {}
    if (i2 && i2.LANDMARKS && i2.LANDMARKS.ashDock) {
      var ad = i2.LANDMARKS.ashDock
      ASH_ARCH_GX = rndI(ad.x) + i2.OX
      ASH_ARCH_GY = rndI(ad.y) + 8
      ASH_ARCH_GZ = rndI(ad.arch.z) + i2.OZ
      ASH_DOCK_Y = rndI(ad.y)
      ASH_OX = i2.OX; ASH_OZ = i2.OZ
    }
  })()

  function isIsland3Built(server) {
    try {
      if (JOB) return false
      if (!server) return false
      return String(server.persistentData.getString(BUILD_KEY) || '') === '1'
    } catch (e0) { return false }
  }
  function isIsland2Done(server) {
    try { if (!server) return false; return String(server.persistentData.getString(I2_BUILT_KEY) || '') === '1' } catch (e0) { return false }
  }
  function rrpgI3HandleClick(event) {
    var p = null, block = null, lvl = null
    try { p = event.player } catch (e0) {}
    try { block = event.block } catch (e1) {}
    try { lvl = event.level } catch (e2) {}
    if (!p || !block) return false
    var dim = ''
    try { dim = String(lvl.dimension) } catch (e3) {
      try { dim = String(lvl.dimension()) } catch (e4) { dim = '' }
    }
    if (dim && dim.indexOf('kubejs:rrpg') < 0 && dim.indexOf('rrpg') < 0) return false
    var bx = 0, by = 0, bz = 0
    try { bx = Math.floor(block.x); by = Math.floor(block.y); bz = Math.floor(block.z) } catch (e5) { return false }
    var server = null
    try { server = p.server } catch (e6) { server = null }
    if (!server) return false
    var d2 = 0, nearHarbor = false, nearAsh = false
    d2 = (bx - HARBOR_ARCH_GX) * (bx - HARBOR_ARCH_GX) + (bz - HARBOR_ARCH_GZ) * (bz - HARBOR_ARCH_GZ) + (by - HARBOR_ARCH_GY) * (by - HARBOR_ARCH_GY)
    if (d2 <= 49) nearHarbor = true
    d2 = (bx - ASH_ARCH_GX) * (bx - ASH_ARCH_GX) + (bz - ASH_ARCH_GZ) * (bz - ASH_ARCH_GZ) + (by - ASH_ARCH_GY) * (by - ASH_ARCH_GY)
    if (d2 <= 49) nearAsh = true
    if (!nearHarbor && !nearAsh) return false
    if (nearHarbor) {
      if (JOB) { i3Tell(p, '침몰한 산호 도시를 만드는 중입니다 (' + JOB.progress + '%) — 조금 뒤에 다시 시도해 주세요.'); return false }
      if (!isIsland3Built(server)) { i3Tell(p, '침몰한 산호 도시가 아직 지어지지 않았습니다.'); return false }
      if (!isIsland2Done(server)) { i3Tell(p, '잿빛 왕관 섬의 잿불 대장간 폐허 부두가 아직 준비되지 않았습니다.'); return false }
      var dy2 = ASH_DOCK_Y + 1
      i3TelPlayer(p, server, ASH_OX + 569.5, dy2, ASH_OZ + ASH_PIER_LOCAL_Z, 0)
      i3Sound(p, 'minecraft:block.end_portal_frame.fill')
      i3Tell(p, '잿빛 왕관 · 잿불 대장간 폐허 부두로 이동했습니다.')
      return true
    }
    if (nearAsh) {
      if (JOB) { i3Tell(p, '침몰한 산호 도시를 만드는 중입니다 (' + JOB.progress + '%) — 조금 뒤에 다시 시도해 주세요.'); return false }
      if (!isIsland3Built(server)) {
        i3Tell(p, JOB ? ('침몰한 산호 도시를 만드는 중입니다 (' + JOB.progress + '%) — 조금 뒤에 다시 시도해 주세요.') : '침몰한 산호 도시가 아직 지어지지 않았습니다.')
        return false
      }
      var hx = rndI(LM.harbor.x), hz = rndI(LM.harbor.z)
      var hy = HARBOR_ARCH_GY - 7
      try { hy = I.heightAt(hx + 3, hz) } catch (e9) {}
      i3TelPlayer(p, server, OX + hx + 3.5, hy + 1, OZ + hz + 0.5, -90)
      i3Sound(p, 'minecraft:block.end_portal_frame.fill')
      i3Tell(p, '침몰한 산호 도시 · 산호 부두로 이동했습니다.')
      return true
    }
    return false
  }

  // ════════════════════════════════════════════════════════════════
  //  외부 브리지 · 상태
  // ════════════════════════════════════════════════════════════════
  SRV.isIsland3Built = function (server) { return isIsland3Built(server) }
  SRV.ensureIsland3 = function (server, force) {
    if (!server) return false
    if (isIsland3Built(server) && !force) return true
    if (JOB) return false
    // 2026-12-29 형락님: 자동 생성 OFF — force 없는 호출은 시작하지 않는다(수동: /rrpg 3섬 재생성)
    if (!force) return false
    return startBuild(server, true)
  }
  SRV.island3Cancel = function () { return cancelBuild() }
  SRV.island3Progress = function () {
    return {
      running: !!JOB, stage: JOB ? JOB.stage : 'idle', pct: JOB ? JOB.progress : (isIsland3Built(SRV._lastServer || null) ? 100 : 0),
      placed: PLACED, errors: ERRORS,
      scatter: JOB ? JOB.scatter.totalPlaced : 0, plants: JOB ? JOB.plants.totalPlaced : 0,
      terrainCells: JOB ? JOB.terrainCellsDone : 0,
      taskIdx: JOB ? JOB.taskIdx : 0, taskCount: JOB ? JOB.tasks.length : 0,
      failure: JOB ? JOB.failure : null
    }
  }
  SRV.island3Checks = function (level) {
    return rrpgI3VerifyBuild(level || (JOB ? JOB.level : (SRV._lastLevel || null)))
  }
  SRV.island3CheckList = function () { return rrpgI3Checks(null) }
  SRV.island3JobRef = function () { return JOB }
  SRV.island3TestTick = function (server) { tickBuild(server) }
  SRV.island3Start = function (server, force) { return startBuild(server, force) }
  SRV.island3Constants = function () {
    return { OX: OX, OZ: OZ, TX0: TX0, TX1: TX1, TZ0: TZ0, TZ1: TZ1, FL_X0: FL_X0, FL_X1: FL_X1, FL_Z0: FL_Z0, FL_Z1: FL_Z1,
             harborArch: [HARBOR_ARCH_GX, HARBOR_ARCH_GY, HARBOR_ARCH_GZ], ashArch: [ASH_ARCH_GX, ASH_ARCH_GY, ASH_ARCH_GZ],
             totalScatter: TOTAL_SCATTER, totalPlants: TOTAL_PLANTS }
  }
  SRV.island3HandleClick = rrpgI3HandleClick

  // ════════════════════════════════════════════════════════════════
  //  이벤트
  // ════════════════════════════════════════════════════════════════
  ServerEvents.loaded(function (event) {
    try {
      var server = event.server
      SRV._lastServer = server
      var lvl = null
      try { lvl = server.getLevel(DIM) } catch (eL) {}
      SRV._lastLevel = lvl
      if (!server) return
      var built = String(server.persistentData.getString(BUILD_KEY) || '') === '1'
      if (built) {
        try { console.info('[RRPG3] 침몰한 산호 도시(3번째 섬) 이미 생성됨 (건너뜀)') } catch (e0) {}
      } else {
        markClearIfLegacy(server)
        // 2026-12-29 형락님: 서버 부팅 시 자동 생성 OFF — OP 수동 명령(/rrpg 3섬 재생성)으로만 시작한다.
        try { console.info('[RRPG3] 침몰한 산호 도시 미생성 — 자동 시작 안 함 (수동: /rrpg 3섬 재생성)') } catch (eWait) {}
      }
    } catch (eLoaded) {
      try { console.error('[RRPG3] loaded 오류: ' + eLoaded) } catch (e1) {}
    }
  })

  ServerEvents.tick(function (event) {
    try {
      var server = null
      try { server = event.server } catch (e0) { server = null }
      if (JOB) {
        // 일시정지: 진행률·큐 상태 그대로 두고 틱 부하 0으로 대기
        var lkT = buildLock()
        if (lkT && lkT.isPaused(server || JOB.server)) return
        tickBuild(server || JOB.server)
      }
      // 2026-12-29 형락님: 자동 시작 OFF — /rrpg 3섬 재생성 (OP) 로만 시작한다.
    } catch (eTick) {
      try { console.error('[RRPG3] tick 오류: ' + eTick) } catch (e1) {}
    }
  })

  try {
    if (typeof BlockEvents !== 'undefined' && BlockEvents && typeof BlockEvents.rightClicked === 'function') {
      BlockEvents.rightClicked('minecraft:chiseled_stone_bricks', function (event) {
        var handled = false
        try { handled = rrpgI3HandleClick(event) } catch (eC) { handled = false }
        if (handled) event.cancel()
      })
      BlockEvents.rightClicked('cataclysm:chiseled_obsidian_bricks', function (event) {
        var handled = false
        try { handled = rrpgI3HandleClick(event) } catch (eC2) { handled = false }
        if (handled) event.cancel()
      })
    }
  } catch (eRegClick) {}

  ServerEvents.commandRegistry(function (event) {
    try {
      var C = event.commands
      event.register(C.literal('RRPG3재생성')
        .requires(function (source) { return source.hasPermission(2) })
        .executes(function (ctx) {
          var server = null
          try { server = ctx.source.server } catch (e0) {}
          if (!server) return 0
          if (JOB) { try { ctx.source.sendSuccess(Text.of('침몰한 산호 도시 생성이 이미 진행 중입니다 (' + JOB.progress + '%)'), false) } catch (e1) {} return 0 }
          if (!startBuild(server, true)) {
            try { ctx.source.sendSuccess(Text.of('구 섬 정리가 진행 중이거나 시작할 수 없습니다 — 끝난 뒤 다시 시도해 주세요.'), false) } catch (e2b) {}
            return 0
          }
          try { ctx.source.sendSuccess(Text.of('침몰한 산호 도시(3번째 섬) 재생성을 시작했습니다.'), false) } catch (e2) {}
          return 1
        }))
      event.register(C.literal('rrpg3재생성')
        .requires(function (source) { return source.hasPermission(2) })
        .executes(function (ctx) {
          var server = null
          try { server = ctx.source.server } catch (e0) {}
          if (!server) return 0
          if (JOB) return 0
          if (!startBuild(server, true)) {
            try { ctx.source.sendSuccess(Text.of('구 섬 정리가 진행 중이거나 시작할 수 없습니다 — 끝난 뒤 다시 시도해 주세요.'), false) } catch (e2b) {}
            return 0
          }
          try { ctx.source.sendSuccess(Text.of('침몰한 산호 도시(3번째 섬) 재생성을 시작했습니다.'), false) } catch (e2) {}
          return 1
        }))
    } catch (eCmd) {
      try { console.error('[RRPG3] commandRegistry 오류: ' + eCmd) } catch (e1) {}
    }
  })

  try { console.info('[RRPG3] 침몰한 산호 도시 생성기 v1 로드 완료 — 중심 (' + OX + ',' + OZ + ') · 구역 9~12 · 도로 ' + ROADS.length + ' · 전투 마당 ' + POCKETS.length + ' · 관문 ' + GATES.length) } catch (eL2) {}
})()
