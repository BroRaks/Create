// kubejs/server_scripts/RRPG_Island2_Server_v1.js
// 🏝️ RRPG 2번째 섬 「잿빛 왕관」(Lv.21~40 · 5~8구역) — 분할 생성기 v4 (2026-12-30)
//
//   · 시작의 섬 생성기(RRPG_Server_v1.js · rrpg_built_v14)와 완전히 분리된 독립 생성기.
//     완료 표식 server.persistentData 'rrpg_built_i2_v4' = '1' (이전 rrpg_built_i2_v3/v2/v1 은 LEGACY 로 내림). 기존 rrpg_built_v14 은 건드리지 않는다.
//     v4(2026-12-30 · 형락님 스케치 "2 3섬 이런거 다되면 바로 메인" + "섬들 옛날길 다지워"):
//       옛 도로 13노선·사냥터 포켓 11곳 삭제 → 새 동선 16구간 · 사냥터 공터 H1~H14 14곳 · 관문 3곳 경계 이동.
//       모래 관문 (-884,-28 · 잔교 -900→-937) · 보스 성소 (527,-444) · 부유 제단 다음 섬 포탈 (922,-270) ·
//       서리 감옥 폐허 (18,-373) · 성채 첨탑 재배치 · 빛의 다리 연장(902.5,-270) · R13 용암 강 횡단 덕(다리).
//     v3(1.5.70): 1.5.66 좌표 이동(2850,80 → 3000,-650) 뒤 옛 좌표 잔존 블록이 남은 월드를 위해
//       구 섬 정리(RRPG_OldIslandCleanup_Server_v1.js) 완료 후 새 forceload 박스 전체를 clear 하고 재건축한다.
//   · 데이터: startup RRPG_Island2_Shared_v1.js (global.RRPGIsland2).
//     배치(v2 비대칭): kubejs:rrpg 차원 · world (OX=3000, OZ=-650) 중심 · 북동 배치 · 시작의 섬과 육지 간격 1,528블록(≥1,200) · 3섬과 1,430블록.
//   · 파이프라인: init → forceload → terrain → tasks(관문·모래 관문·사구 신전·오아시스·서리 감옥·열수 온천 장식·
//     잿불 제단·잿불 대장간 폐허 부두·화산 분화구·심연 성채 첨탑/옥좌·빛의 다리·부유 제단·도로 랜턴·포켓 테두리)
//     → scatter(구역별 나무·바위·결정) → plants(지표 식물) → finish(검증).
//   · 안내판·게시판류 블록 0개 · 금지 보스 표기/배치 0건 · 부속 섬 0개(육지 1덩어리).
//   · 부두 상호 텔레포트: 시작의 섬 고대 폐허 부두 아치 (542,146 · shore 544,148 → pier 554,158 대각 잔교) ↔ 잿빛 왕관 모래 관문 (-889,-28) 아치.
//     (우클릭 아치 포탈 · chiseled_stone_bricks · 표지판 없음)
//   · 새 모드 0개 — 기존 Biomes O' Plenty · Cataclysm · Naturalist(미사용) · 바닐라 블록만 사용.
//   · Rhino 규칙: var 만 · 화살표/템플릿/전개 금지 · 블록 안 var 밖 사용 금지.
(function () {
  var W = (typeof global !== 'undefined' && global) ? global.RRPGWorld : null
  var I = null
  try { I = (W && typeof W.getIsland2 === 'function') ? W.getIsland2() : null } catch (eI) {}
  if (!I) { try { I = global.RRPGIsland2 || null } catch (eI2) {} }
  if (!W || !I) {
    try { console.error('[RRPG2] RRPGWorld/RRPGIsland2 를 찾지 못해 잿빛 왕관 생성기를 건너뜁니다.') } catch (e0) {}
    return
  }

  var DIM = W.DIM || 'kubejs:rrpg'
  var OX = I.OX, OZ = I.OZ
  var BUILD_KEY = I.BUILT_KEY || 'rrpg_built_i2_v4'
  var LEGACY_BUILT_KEYS = I.LEGACY_BUILT_KEYS || ['rrpg_built_i2_v3', 'rrpg_built_i2_v2', 'rrpg_built_i2_v1']
  // v3 재건축은 새 forceload 박스 전체를 air 로 비운 뒤 짓는다 (겹친 옛 섬·이전 건축 잔재까지 깨끗이)
  var CLEAR_KEY = 'rrpg_i2_v4_clear'
  var ARCH_KEY = 'rrpg_i2_starter_arch_v1'
  // 심연 성채 입구 방향 = 8구역 성채 교차로(690.8,-298.2) 방향 벡터 (옥자 좌석 방향으로도 사용)
  var KEEP_A0 = Math.atan2(-18.1941, -49.2443)
  var KEEP_UX = Math.cos(KEEP_A0), KEEP_UZ = Math.sin(KEEP_A0)
  var LM = I.LANDMARKS
  var ROADS = I.ROADS
  var POCKETS = I.POCKETS
  var GATES = I.GATES
  var SRV = W.srv = W.srv || {}

  // ── 영역 (local 좌표) ───────────────────────────────────────────
  var TX0 = -1000, TX1 = 954, TZ0 = -714, TZ1 = 550
  // 1.5.66 좌표 이동(OX 3000 · OZ -650) 때 옛 절대 좌표(1840..3824 · -640..640)가 그대로 남아 있던 버그를 고쳤다 —
  //   이제 OX/OZ + 로컬 박스(-1010..974 · -720..560 = 옛 forceload 박스와 같은 모양)로 계산한다.
  var BL = I.BUILD_LOCAL || { x0: -1010, x1: 974, z0: -720, z1: 560, y0: 56, y1: 132 }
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
      if (ERRORS <= 12) { try { console.error('[RRPG2] setBlock 실패 ' + id + ' @' + wx + ',' + y + ',' + wz + ' — ' + eP) } catch (eL) {} }
    }
  }
  function placeL(lx, y, lz, id) { placeW(lx + OX, y, lz + OZ, id) }
  function airL(lx, y, lz) { placeL(lx, y, lz, 'minecraft:air') }
  function placeWStr(wx, y, wz, id) { placeW(wx, y, wz, id) }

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

  // ── WADI 거리 (8점 폴리라인) ───────────────────────────────────
  var WADI_PTS = LM.wadi || []
  function wadiDist(lx, lz) {
    if (lx < -900 || lx > -450 || lz < 95 || lz > 465) return 999
    var best = 1e9, i
    for (i = 0; i < WADI_PTS.length - 1; i++) {
      var ax = WADI_PTS[i][0], az = WADI_PTS[i][1], bx = WADI_PTS[i + 1][0], bz = WADI_PTS[i + 1][1]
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
  var Z5_STRATA = ['minecraft:terracotta', 'minecraft:orange_terracotta', 'minecraft:red_terracotta', 'minecraft:brown_terracotta',
                   'minecraft:white_terracotta', 'minecraft:light_gray_terracotta', 'minecraft:yellow_terracotta', 'minecraft:red_terracotta']
  var Z5_CURB = 'minecraft:red_sandstone'
  var Z6_CURB = 'minecraft:polished_andesite'
  var Z7_CURB = 'minecraft:blackstone'
  var Z8_CURB = 'minecraft:polished_deepslate'

  function curbOf(zn) {
    if (zn === 6) return Z6_CURB
    if (zn === 7) return Z7_CURB
    if (zn === 8) return Z8_CURB
    return Z5_CURB
  }
  function roadBlock(zn, lat, half, lx, lz) {
    var coreA, coreB, curb = curbOf(zn)
    if (zn === 6) { coreA = 'minecraft:packed_ice'; coreB = 'minecraft:stone_bricks' }
    else if (zn === 7) { coreA = 'minecraft:basalt'; coreB = 'minecraft:polished_blackstone_bricks' }
    else if (zn === 8) { coreA = 'minecraft:deepslate_tiles'; coreB = 'cataclysm:obsidian_bricks' }
    else { coreA = 'biomesoplenty:orange_sandstone'; coreB = 'minecraft:smooth_red_sandstone' }
    if (lat >= half - 1.15) return curb
    if (lat <= 1.35) return coreB
    return coreA
  }

  function hotRimId(lx, lz) {
    var hot = LM.hotSprings || []
    for (var i = 0; i < hot.length; i++) {
      var h = hot[i]
      var dx = lx - h.x, dz = lz - h.z
      if (dx * dx + dz * dz > (h.r + 3.2) * (h.r + 3.2)) continue
      var rr = Math.sqrt(dx * dx + dz * dz)
      if (rr > h.r && rr <= h.r + 2.5) {
        return (h2(lx, lz, 611) < 0.62) ? 'biomesoplenty:thermal_calcite' : 'biomesoplenty:thermal_calcite_vent'
      }
    }
    return null
  }

  function mesaId(lx, lz, h) {
    var mesas = LM.mesas || []
    for (var i = 0; i < mesas.length; i++) {
      var m = mesas[i]
      var dx = lx - m[0], dz = lz - m[1]
      var rr = m[2] * (0.90 + 0.08 * vnoise(lx * 0.08, lz * 0.08, 91))
      if (dx * dx + dz * dz > rr * rr) continue
      // 테라코타 지층 — 높이따라 줄무늬
      var band = Math.floor((h + 0.35 * vnoise(lx * 0.11, lz * 0.11, 92)) / 1.35)
      if (band < 0) band = 0
      var id = Z5_STRATA[band % Z5_STRATA.length]
      if (h2(lx, lz, 93) < 0.10) id = 'biomesoplenty:orange_sandstone'
      return id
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
    // 2) 열수 온천 테두리
    var rim = hotRimId(lx, lz)
    if (rim) return rim
    // 3) 해안
    var cd = I.coastDist(lx, lz)
    if (cd < 4.0) {
      if (zn === 5) return (h2(lx, lz, 51) < 0.6) ? 'biomesoplenty:orange_sand' : 'minecraft:red_sand'
      if (zn === 6) return (h2(lx, lz, 61) < 0.62) ? 'minecraft:snow_block' : ((h2(lx, lz, 62) < 0.5) ? 'minecraft:packed_ice' : 'minecraft:calcite')
      if (zn === 7) return (h2(lx, lz, 71) < 0.55) ? 'biomesoplenty:black_sand' : ((h2(lx, lz, 72) < 0.5) ? 'minecraft:blackstone' : 'minecraft:basalt')
      return (h2(lx, lz, 81) < 0.5) ? 'minecraft:deepslate' : ((h2(lx, lz, 82) < 0.5) ? 'minecraft:obsidian' : 'minecraft:blackstone')
    }
    var sl = I.slopeAt(lx, lz)

    if (zn === 5) {
      // 메사 테라코타 지층
      id = mesaId(lx, lz, h)
      if (id) return id
      // 건천(와디)
      var wd = wadiDist(lx, lz)
      if (wd < 3.6) return 'minecraft:smooth_red_sandstone'
      if (wd < 11) return 'minecraft:red_sand'
      if (wd < 20) return 'biomesoplenty:orange_sand'
      // 절벽
      if (sl > 0.95) return (h2(lx, lz, 55) < 0.5) ? 'minecraft:red_sandstone' : 'minecraft:terracotta'
      // 사구 결 (능선 물결)
      var rip = Math.sin(lx * 0.075 + lz * 0.04 + fbm(lx * 0.015, lz * 0.015, 57, 2) * 6.0)
      if (sl > 0.55 || rip > 0.72) return 'minecraft:red_sand'
      if (rip < -0.78) return 'biomesoplenty:orange_sand'
      pf = fbm(lx * 0.03, lz * 0.03, 56, 3)
      if (pf > 0.62) return 'minecraft:red_sand'
      if (pf < 0.34) return 'biomesoplenty:orange_sand'
      return (h2(lx, lz, 52) < 0.35) ? 'minecraft:red_sand' : 'biomesoplenty:orange_sand'
    }
    if (zn === 6) {
      // 얼어붙은 협곡
      if (sl > 0.9 || h > 106) return (h2(lx, lz, 65) < 0.45) ? 'minecraft:stone' : ((h2(lx, lz, 64) < 0.55) ? 'minecraft:calcite' : 'minecraft:andesite')
      if (h > 102 && sl > 0.65) return (h2(lx, lz, 66) < 0.5) ? 'minecraft:stone' : 'minecraft:calcite'
      pf = fbm(lx * 0.035, lz * 0.035, 63, 3)
      if (pf > 0.66) return 'minecraft:packed_ice'
      if (pf < 0.27) return 'minecraft:calcite'
      return 'minecraft:snow_block'
    }
    if (zn === 7) {
      // 잿빛 협곡
      var vd = Math.sqrt(dist2(lx, lz, LM.volcano.x, LM.volcano.z))
      if (vd <= LM.volcano.craterR + 4.5) {
        if (vd <= LM.volcano.craterR + 1.5) return (h2(lx, lz, 73) < 0.5) ? 'minecraft:magma_block' : 'minecraft:obsidian'
        return (h2(lx, lz, 74) < 0.5) ? 'minecraft:blackstone' : 'minecraft:basalt'
      }
      // 용암 강 가까이(둑) — 마그마 · 흑암
      if (lx > 408 && lx < 502 && lz > 170 && lz < 550) {
        var lvd = I.lavaDist(lx, lz)
        if (lvd <= 9.5) {
          if (lvd <= 8.0) return (h2(lx, lz, 75) < 0.55) ? 'minecraft:magma_block' : 'minecraft:blackstone'
          return (h2(lx, lz, 76) < 0.5) ? 'minecraft:basalt' : 'minecraft:blackstone'
        }
      }
      // 유황 지대
      var bd = Math.sqrt(dist2(lx, lz, LM.brimstone.x, LM.brimstone.z))
      if (bd < LM.brimstone.r) {
        var bp = fbm(lx * 0.045, lz * 0.045, 77, 3)
        var edge = 1 - bd / LM.brimstone.r
        if (bp > 0.56 - edge * 0.18) {
          if (bp > 0.68) return (h2(lx, lz, 78) < 0.5) ? 'biomesoplenty:brimstone_fumarole' : 'biomesoplenty:brimstone_bricks'
          if (bp > 0.61) return 'biomesoplenty:thermal_calcite'
          return (h2(lx, lz, 79) < 0.3) ? 'biomesoplenty:brimstone_bricks' : 'biomesoplenty:brimstone'
        }
      }
      if (sl > 0.85) return (h2(lx, lz, 81) < 0.5) ? 'minecraft:basalt' : 'minecraft:blackstone'
      if (vd < LM.volcano.r * 0.9 && h2(lx, lz, 80) < 0.45) return 'minecraft:basalt'
      pf = fbm(lx * 0.03, lz * 0.03, 82, 3)
      if (pf > 0.64) return 'minecraft:basalt'
      if (pf > 0.50) return 'minecraft:blackstone'
      if (pf < 0.28) return 'biomesoplenty:mossy_black_sand'
      return (h2(lx, lz, 83) < 0.3) ? 'minecraft:polished_blackstone' : 'biomesoplenty:black_sand'
    }
    // zone 8 — 심연의 성채
    var cdx = lx - LM.citadel.x, cdz = lz - LM.citadel.z
    var dc = Math.sqrt(cdx * cdx + cdz * cdz)
    if (dc <= LM.citadel.r) {
      if (dc <= LM.citadel.courtR) {
        var ct = (Math.floor(lx / 7) + Math.floor(lz / 7)) & 1
        if (dc > LM.citadel.courtR - 3.5) return 'cataclysm:polished_obsidian'
        return ct ? 'cataclysm:polished_end_stone' : 'minecraft:end_stone_bricks'
      }
      if (dc >= LM.citadel.r - 6.0) {
        return (h2(lx, lz, 85) < 0.28) ? 'minecraft:obsidian' : ((h2(lx, lz, 86) < 0.5) ? 'cataclysm:polished_obsidian' : 'cataclysm:obsidian_bricks')
      }
      var ck = (Math.floor((lx - LM.citadel.x + 300) / 12) + Math.floor((lz - LM.citadel.z + 300) / 12)) & 1
      if (ck) return (h2(lx, lz, 87) < 0.08) ? 'cataclysm:void_purpur_tiles' : 'minecraft:deepslate_tiles'
      return (h2(lx, lz, 88) < 0.10) ? 'cataclysm:obsidian_bricks' : 'cataclysm:void_purpur_tiles'
    }
    if (sl > 0.9) return (h2(lx, lz, 89) < 0.5) ? 'minecraft:deepslate' : 'cataclysm:void_stone'
    // 보랏빛 균열
    if (dc > LM.citadel.r + 2 && dc < 260) {
      var fv = fbm(lx * 0.030, lz * 0.030, 251, 3)
      if (Math.abs(fv - 0.5) < 0.0065) return (h2(lx, lz, 252) < 0.5) ? 'cataclysm:void_crystal' : 'minecraft:amethyst_block'
    }
    pf = fbm(lx * 0.032, lz * 0.032, 90, 3)
    if (pf > 0.67) return (h2(lx, lz, 91) < 0.55) ? 'cataclysm:polished_end_stone' : 'minecraft:end_stone_bricks'
    if (pf < 0.24) return (h2(lx, lz, 92) < 0.5) ? 'biomesoplenty:glowing_moss_block' : 'minecraft:deepslate_bricks'
    if (pf > 0.55) return 'minecraft:deepslate_tiles'
    if (pf > 0.40) return 'minecraft:polished_deepslate'
    return (h2(lx, lz, 94) < 0.15) ? 'cataclysm:void_stone' : 'minecraft:deepslate'
  }

  function soilId(surf, zn) {
    if (surf === 'biomesoplenty:orange_sand') return 'biomesoplenty:orange_sandstone'
    if (surf === 'minecraft:red_sand' || surf === 'minecraft:sand') return 'minecraft:red_sandstone'
    if (surf === 'biomesoplenty:black_sand') return 'biomesoplenty:black_sandstone'
    if (surf === 'biomesoplenty:white_sand') return 'biomesoplenty:white_sandstone'
    if (zn === 5) return (surf === 'biomesoplenty:orange_sandstone' || surf === 'minecraft:smooth_red_sandstone') ? 'biomesoplenty:orange_sandstone' : 'minecraft:red_sandstone'
    if (zn === 6) return (surf === 'minecraft:packed_ice' || surf === 'minecraft:blue_ice') ? 'minecraft:packed_ice' : 'minecraft:stone'
    if (zn === 7) {
      if (surf === 'biomesoplenty:brimstone' || surf === 'biomesoplenty:brimstone_bricks' || surf === 'biomesoplenty:brimstone_fumarole') return 'biomesoplenty:brimstone'
      if (surf === 'minecraft:magma_block') return 'minecraft:blackstone'
      return (surf === 'minecraft:basalt' || surf === 'minecraft:blackstone' || surf === 'minecraft:polished_blackstone' || surf === 'minecraft:polished_blackstone_bricks') ? 'minecraft:blackstone' : 'biomesoplenty:black_sandstone'
    }
    if (zn === 8) {
      if (surf === 'cataclysm:void_crystal' || surf === 'minecraft:amethyst_block') return 'minecraft:deepslate'
      return 'minecraft:deepslate'
    }
    return 'minecraft:stone'
  }
  function deepId(lx, y, lz, zn) {
    if (zn === 8) return (h2(lx + y * 7, lz - y * 3, 808) < 0.22) ? 'cataclysm:void_stone' : ((h2(lx, lz + y, 809) < 0.18) ? 'minecraft:deepslate_bricks' : 'minecraft:deepslate')
    if (zn === 7) return (h2(lx + y * 5, lz, 707) < 0.25) ? 'minecraft:basalt' : ((h2(lx, lz + y * 3, 708) < 0.2) ? 'biomesoplenty:black_sandstone' : 'minecraft:blackstone')
    if (zn === 6) return (h2(lx + y, lz, 606) < 0.22) ? 'minecraft:andesite' : 'minecraft:stone'
    if (zn === 5) return (h2(lx, lz + y * 4, 505) < 0.3) ? 'minecraft:terracotta' : ((h2(lx + y, lz, 506) < 0.22) ? 'biomesoplenty:orange_sandstone' : 'minecraft:red_sandstone')
    return 'minecraft:stone'
  }

  // ── 지형 열 하나 ───────────────────────────────────────────────
  function buildColumn(lx, lz) {
    var zn = I.zoneAt(lx, lz)
    if (zn <= 0) return
    var h = I.heightAt(lx, lz)
    if (h < 63) h = 63
    var sp = I.specialAt(lx, lz)
    var i, y, topY, floorId, underId
    if (sp) {
      if (sp.kind === 'lava' && !sp.crater && I.roadDistance(lx, lz) <= 1.5) {
        // 용암 강을 도로가 가로지르는 구간 — 도로 포장을 용암 위 다리 덱으로 잇는다(덱 h-0..h-3 · 그 아래 자연 용암면까지 용암)
        var lrSurf = surfaceId(lx, lz, h, zn)
        var lrSoil = soilId(lrSurf, zn)
        placeL(lx, h, lz, lrSurf)
        placeL(lx, h - 1, lz, lrSoil)
        placeL(lx, h - 2, lz, lrSoil)
        placeL(lx, h - 3, lz, deepId(lx, h - 3, lz, zn))
        var lrBase = rndI(I.gridHeight(lx, lz))
        if (lrBase > h - 5) lrBase = h - 5
        if (lrBase < 63) lrBase = 63
        for (y = lrBase; y >= lrBase - 3; y--) placeL(lx, y, lz, (h2(lx + y, lz, 771) < 0.5) ? 'minecraft:blackstone' : 'minecraft:basalt')
        var lrLava = rndI(sp.y)
        if (lrLava < lrBase + 1) lrLava = lrBase + 1
        if (lrLava > h - 4) lrLava = h - 4
        for (y = lrBase + 1; y <= lrLava; y++) placeL(lx, y, lz, 'minecraft:lava')
        return
      }
      if (sp.kind === 'lava') {
        var ly = rndI(sp.y)
        if (ly < h + 1) ly = h + 1
        placeL(lx, h, lz, (sp.crater ? 'minecraft:magma_block' : 'minecraft:blackstone'))
        for (y = h - 1; y >= h - 3; y--) placeL(lx, y, lz, (h2(lx + y, lz, 771) < 0.5) ? 'minecraft:blackstone' : 'minecraft:basalt')
        for (y = h + 1; y <= ly; y++) placeL(lx, y, lz, 'minecraft:lava')
        return
      }
      if (sp.kind === 'water') {
        var wy = rndI(sp.y)
        if (wy < h + 1) wy = h + 1
        floorId = sp.hot ? ((h2(lx, lz, 612) < 0.5) ? 'minecraft:gravel' : 'biomesoplenty:thermal_calcite') : ((h2(lx, lz, 613) < 0.35) ? 'minecraft:clay' : 'minecraft:sand')
        placeL(lx, h, lz, floorId)
        for (y = h - 1; y >= h - 3; y--) placeL(lx, y, lz, sp.hot ? 'minecraft:stone' : 'minecraft:sandstone')
        for (y = h + 1; y <= wy; y++) placeL(lx, y, lz, 'minecraft:water')
        if (sp.hot) {
          // 물속 캠프파이어 — 수면 위로 김 파티클 (계획서 '캠프파이어 아래' 연출)
          if (Math.abs(lx - rndI(LM.hotSprings[0].x)) < 1 && Math.abs(lz - rndI(LM.hotSprings[0].z)) < 1) {
            placeL(lx, h, lz, 'minecraft:campfire')
          }
        }
        return
      }
      if (sp.kind === 'glacier' && I.roadDistance(lx, lz) <= 1.5) {
        // 빙하를 도로가 가로지르는 구간 — 도로 포장을 얼음 위에 그대로 잇는다
        var gsid = surfaceId(lx, lz, h, zn)
        var gsoil = soilId(gsid, zn)
        placeL(lx, h, lz, gsid)
        placeL(lx, h - 1, lz, gsoil)
        placeL(lx, h - 2, lz, gsoil)
        placeL(lx, h - 3, lz, deepId(lx, h - 3, lz, zn))
        return
      }
      if (sp.kind === 'ice' || sp.kind === 'glacier') {
        var iy = rndI(sp.y)
        if (h < iy - 1) h = iy - 1
        var iceTop = sp.kind === 'ice' ? iy : h
        var t = h2(lx, lz, 601)
        var topId = sp.kind === 'ice' ? ((t < 0.55) ? 'minecraft:blue_ice' : ((t < 0.85) ? 'minecraft:packed_ice' : 'minecraft:ice'))
                                              : ((t < 0.5) ? 'minecraft:blue_ice' : 'minecraft:packed_ice')
        placeL(lx, h, lz, topId)
        for (y = h - 1; y >= h - 3; y--) placeL(lx, y, lz, (h2(lx + y, lz, 602) < 0.5) ? 'minecraft:packed_ice' : 'minecraft:stone')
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
  function discL(cx, cz, r, y, id) {
    var rr = Math.ceil(r), dx, dz
    for (dx = -rr; dx <= rr; dx++) for (dz = -rr; dz <= rr; dz++) {
      if (dx * dx + dz * dz <= r * r) placeL(cx + dx, y, cz + dz, id)
    }
  }
  function cylinderShellL(cx, cz, r0, r1, y0, y1, idFn) {
    var rr = Math.ceil(r1), dx, dz, d2, y
    for (dx = -rr; dx <= rr; dx++) for (dz = -rr; dz <= rr; dz++) {
      d2 = dx * dx + dz * dz
      if (d2 < r0 * r0 || d2 > r1 * r1) continue
      for (y = y0; y <= y1; y++) placeL(cx + dx, y, cz + dz, idFn(dx, dz, y))
    }
  }

  // 아치 관문 — alongZ=true 이면 기둥이 z 축(±span)에 선다(도로는 x 축 통과).
  function buildArch(cx, cz, y, alongZ, span, pillarH, st) {
    var side, k, off, px, pz, bx, bz, ground, yy
    var pIds = st.pillars
    var plen = pIds.length
    for (side = -1; side <= 1; side += 2) {
      px = alongZ ? cx : cx + side * span
      pz = alongZ ? cz + side * span : cz
      ground = I.heightAt(px, pz)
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

  // ── 나무 · 바위 · 결정 빌더 ────────────────────────────────────
  function buildPalm(lx, lz, h, leanX, leanZ, salt) {
    var height = 7 + (Math.floor(h2(lx, lz, 300 + salt) * 4))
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

  function buildFir(lx, lz, h, salt) {
    var height = 10 + Math.floor(h2(lx, lz, 310 + salt) * 4)
    var i, y, r, dx, dz, limit, top
    for (i = 0; i < height; i++) placeL(lx, h + 1 + i, lz, 'biomesoplenty:fir_log')
    var startY = h + 4
    var topY = h + height
    for (y = startY; y <= topY; y++) {
      var t = (y - startY) / Math.max(1, topY - startY)
      r = 3.5 * (1 - t) + 0.8
      limit = Math.ceil(r)
      for (dx = -limit; dx <= limit; dx++) for (dz = -limit; dz <= limit; dz++) {
        if (dx === 0 && dz === 0) continue
        if (dx * dx + dz * dz > r * r) continue
        placeL(lx + dx, y, lz + dz, 'biomesoplenty:fir_leaves')
      }
    }
    // 눈 덮인 꼭대기 — 위쪽 3층 잎 위에 눈 블록
    for (y = topY - 2; y <= topY; y++) {
      r = 3.5 * (1 - (y - startY) / Math.max(1, topY - startY)) + 0.8
      limit = Math.ceil(r)
      for (dx = -limit; dx <= limit; dx++) for (dz = -limit; dz <= limit; dz++) {
        if (dx * dx + dz * dz > r * r) continue
        if (Math.abs(dx) + Math.abs(dz) <= 2 || (dx === 0 && dz === 0)) placeL(lx + dx, y + 1, lz + dz, 'minecraft:snow_block')
      }
    }
    placeL(lx, topY + 1, lz, 'minecraft:snow_block')
  }

  function buildPine(lx, lz, h, salt) {
    var height = 8 + Math.floor(h2(lx, lz, 320 + salt) * 4)
    var i, y, r, dx, dz, limit
    for (i = 0; i < height; i++) placeL(lx, h + 1 + i, lz, 'biomesoplenty:pine_log')
    var startY = h + 5, topY = h + height
    for (y = startY; y <= topY; y++) {
      r = 2.4 * (1 - (y - startY) / Math.max(1, topY - startY + 1)) + 0.7
      limit = Math.ceil(r)
      for (dx = -limit; dx <= limit; dx++) for (dz = -limit; dz <= limit; dz++) {
        if (dx === 0 && dz === 0) continue
        if (dx * dx + dz * dz > r * r) continue
        placeL(lx + dx, y, lz + dz, 'biomesoplenty:pine_leaves')
      }
    }
    placeL(lx, topY + 1, lz, 'minecraft:snow_block')
  }

  function buildIceSpike(lx, lz, h, salt) {
    var height = 4 + Math.floor(h2(lx, lz, 330 + salt) * 6)
    var i, r, dx, dz, limit, y
    for (y = 1; y <= height; y++) {
      r = 1.6 * (1 - y / (height + 1)) + 0.45
      limit = Math.ceil(r)
      for (dx = -limit; dx <= limit; dx++) for (dz = -limit; dz <= limit; dz++) {
        if (dx * dx + dz * dz > r * r) continue
        placeL(lx + dx, h + y, lz + dz, (y >= height - 1) ? 'minecraft:blue_ice' : ((dx + dz + y) & 1 ? 'minecraft:packed_ice' : 'minecraft:blue_ice'))
      }
    }
  }

  function buildAshTree(lx, lz, h, salt) {
    var height = 5 + Math.floor(h2(lx, lz, 340 + salt) * 4)
    var i, k, bx, bz, by, bx2, bz2
    var logId = (h2(lx, lz, 341 + salt) < 0.45) ? 'biomesoplenty:hellbark_log' : 'biomesoplenty:dead_log'
    for (i = 0; i < height; i++) placeL(lx, h + 1 + i, lz, logId)
    var branches = 2 + Math.floor(h2(lx, lz, 342 + salt) * 3)
    for (k = 0; k < branches; k++) {
      var ang = h2(lx + k * 7, lz - k * 3, 343 + salt) * 6.283
      var dx = Math.cos(ang), dz = Math.sin(ang)
      var blen = 2 + Math.floor(h2(lx - k * 5, lz + k, 344 + salt) * 3)
      by = h + height - 1 - (k % 2)
      bx = lx; bz = lz
      for (i = 1; i <= blen; i++) {
        bx2 = lx + Math.round(dx * i); bz2 = lz + Math.round(dz * i)
        placeL(bx2, by + Math.floor(i / 2), bz2, logId)
        if (i === blen && h2(lx + i, lz, 345 + salt) < 0.65) {
          placeL(bx2, by + Math.floor(i / 2) + 1, bz2, 'biomesoplenty:dead_leaves')
          if (h2(bx2, bz2, 346) < 0.5) placeL(bx2 + 1, by + Math.floor(i / 2) + 1, bz2, 'biomesoplenty:dead_leaves')
        }
      }
    }
  }

  function buildBoulder(lx, lz, h, salt, ids) {
    var r = 2.0 + h2(lx, lz, 350 + salt) * 1.6
    var rr = Math.ceil(r), dx, dz, dy, d
    for (dx = -rr; dx <= rr; dx++) for (dz = -rr; dz <= rr; dz++) {
      d = Math.sqrt(dx * dx + dz * dz)
      if (d > r) continue
      var hh = Math.ceil((1 - d / r) * r * 0.9)
      for (dy = 1; dy <= hh; dy++) {
        if (h2(lx + dx * 3 + dy, lz + dz * 5 - dy, 351 + salt) < 0.08) continue
        placeL(lx + dx, h + dy - 1 + 1, lz + dz, ids[Math.floor(h2(lx + dx, lz + dz + dy, 352 + salt) * ids.length)])
      }
    }
  }

  function buildBrimCluster(lx, lz, h, salt) {
    var blocks = 1 + Math.floor(h2(lx, lz, 360 + salt) * 3)
    placeL(lx, h, lz, 'biomesoplenty:brimstone')
    var k, ox, oz, hh
    for (k = 0; k < blocks; k++) {
      ox = Math.floor(h2(lx + k * 3, lz, 361 + salt) * 5) - 2
      oz = Math.floor(h2(lx, lz + k * 5, 362 + salt) * 5) - 2
      hh = 1 + Math.floor(h2(lx + ox, lz + oz, 363 + salt) * 3)
      if (airAtL(lx + ox, I.heightAt(lx + ox, lz + oz) + 1, lz + oz)) {
        placeL(lx + ox, I.heightAt(lx + ox, lz + oz) + 1, lz + oz, (k % 2 === 0) ? 'biomesoplenty:brimstone_cluster' : 'biomesoplenty:brimstone_bud')
      }
    }
    if (h2(lx, lz, 364 + salt) < 0.5) placeL(lx, h + 1, lz, 'biomesoplenty:brimstone_fumarole')
  }

  function buildAmethyst(lx, lz, h, salt) {
    var rr = 2, dx, dz, k
    placeL(lx, h + 1, lz, 'minecraft:amethyst_block')
    var n = 2 + Math.floor(h2(lx, lz, 370 + salt) * 3)
    for (k = 0; k < n; k++) {
      dx = Math.floor(h2(lx + k * 3, lz, 371 + salt) * 5) - 2
      dz = Math.floor(h2(lx, lz + k * 7, 372 + salt) * 5) - 2
      if (dx === 0 && dz === 0) dx = 1
      if (!airAtL(lx + dx, h + 1, lz + dz)) continue
      var baseId = (h2(lx + dx, lz + dz, 373) < 0.55) ? 'minecraft:amethyst_block' : 'biomesoplenty:rose_quartz_block'
      placeL(lx + dx, h + 1, lz + dz, baseId)
      var topId = (h2(lx + dx, lz + dz, 374) < 0.5) ? 'minecraft:amethyst_cluster' : 'biomesoplenty:rose_quartz_cluster'
      placeL(lx + dx, h + 2, lz + dz, topId)
      if (h2(lx + dx, lz + dz, 375) < 0.4) placeL(lx + dx, h + 3, lz + dz, 'minecraft:small_amethyst_bud')
    }
  }

  function buildVoidSpike(lx, lz, h, salt) {
    var height = 3 + Math.floor(h2(lx, lz, 380 + salt) * 5)
    var i, y
    placeL(lx, h + 1, lz, 'minecraft:obsidian')
    for (y = 2; y <= height; y++) {
      placeL(lx, h + y, lz, (y >= height - 1) ? 'cataclysm:void_crystal' : ((y & 1) ? 'minecraft:amethyst_block' : 'minecraft:obsidian'))
    }
    if (h2(lx, lz, 381 + salt) < 0.5) placeL(lx + 1, h + 1, lz, 'minecraft:crying_obsidian')
    if (h2(lx, lz, 382 + salt) < 0.4) placeL(lx, h + 1, lz + 1, 'biomesoplenty:rose_quartz_block')
  }

  function buildObsidianRuin(lx, lz, h, salt) {
    var height = 4 + Math.floor(h2(lx, lz, 390 + salt) * 5)
    var i, y
    for (y = 1; y <= height; y++) {
      placeL(lx, h + y, lz, (y % 3 === 0) ? 'cataclysm:obsidian_pillar' : ((y === height) ? 'cataclysm:obsidian_bricks' : 'minecraft:deepslate_tiles'))
    }
    placeL(lx + 2, h + 1, lz, 'cataclysm:obsidian_bricks')
    placeL(lx + 2, h + 2, lz, 'minecraft:crying_obsidian')
    placeL(lx - 2, h + 1, lz + 1, 'minecraft:deepslate_bricks')
    if (h2(lx, lz, 391 + salt) < 0.55) placeL(lx, h + height + 1, lz, 'cataclysm:void_lantern_block')
  }

  // ── 망치 · 사상 ────────────────────────────────────────────────
  function buildCactus(lx, lz, h, salt) {
    var height = 1 + Math.floor(h2(lx, lz, 395 + salt) * 3)
    var i
    placeL(lx, h + 1, lz, 'minecraft:cactus')
    for (i = 1; i < height; i++) placeL(lx, h + 1 + i, lz, 'minecraft:cactus')
  }

  // ════════════════════════════════════════════════════════════════
  //  랜드마크 · 구조물 작업
  // ════════════════════════════════════════════════════════════════
  function taskGates() {
    var i, g, arch, pillars, style
    var styles = [
      { pillars: ['minecraft:stone_bricks', 'minecraft:calcite', 'minecraft:stone_bricks', 'minecraft:calcite', 'minecraft:chiseled_stone_bricks',
                  'minecraft:stone_bricks', 'minecraft:calcite', 'minecraft:snow_block', 'minecraft:snow_block'],
        beam: 'minecraft:stone_bricks', beamEdge: 'minecraft:calcite', cap: 'minecraft:snow_block', foundation: 'minecraft:stone_bricks', light: 'minecraft:lantern[hanging=true]' },
      { pillars: ['minecraft:basalt', 'minecraft:polished_blackstone_bricks', 'minecraft:basalt', 'minecraft:polished_blackstone_bricks',
                  'minecraft:chiseled_polished_blackstone', 'minecraft:basalt', 'minecraft:polished_blackstone_bricks', 'minecraft:gilded_blackstone',
                  'minecraft:polished_blackstone_bricks'],
        beam: 'minecraft:polished_blackstone_bricks', beamEdge: 'minecraft:basalt', cap: 'minecraft:gilded_blackstone', foundation: 'minecraft:blackstone', light: 'minecraft:soul_lantern[hanging=true]' },
      { pillars: ['minecraft:obsidian', 'cataclysm:obsidian_bricks', 'minecraft:crying_obsidian', 'cataclysm:obsidian_pillar',
                  'cataclysm:chiseled_obsidian_bricks', 'cataclysm:obsidian_bricks', 'minecraft:crying_obsidian', 'cataclysm:obsidian_bricks', 'minecraft:obsidian'],
        beam: 'cataclysm:obsidian_bricks', beamEdge: 'minecraft:crying_obsidian', cap: 'cataclysm:obsidian_pillar', foundation: 'minecraft:obsidian', light: 'cataclysm:void_lantern_block' }
    ]
    for (i = 0; i < GATES.length; i++) {
      g = GATES[i]
      style = styles[i % 3]
      arch = buildArch(g.x, g.z, Math.round(g.y), !!g.alongZ, 6, 9, style)
      arch.keystoneId = style.keystone || style.beam
    }
  }

  function taskSandGate() {
    var q = LM.sandGate
    var cx = rndI(q.x), cz = rndI(q.z), y = rndI(q.y)
    var dx, dz, rr, r, id, arch, i, k, x, z, side
    // 광장 포석
    for (dx = -15; dx <= 15; dx++) for (dz = -15; dz <= 15; dz++) {
      r = Math.sqrt(dx * dx + dz * dz)
      if (r > 15) continue
      if (I.roadDistance(cx + dx, cz + dz) <= 0.5) continue
      if (r <= 5.5) id = ((Math.floor((cx + dx) / 2) + Math.floor((cz + dz) / 2)) & 1) ? 'biomesoplenty:smooth_orange_sandstone' : 'biomesoplenty:cut_orange_sandstone'
      else if (r <= 10.5) id = ((Math.floor((cx + dx) / 2) + Math.floor((cz + dz) / 2)) & 1) ? 'biomesoplenty:cut_orange_sandstone' : 'biomesoplenty:smooth_orange_sandstone'
      else if (r <= 13.5) id = 'biomesoplenty:orange_sandstone'
      else id = ((Math.floor(Math.atan2(dz, dx) * 4 / 3.14159) & 1) ? 'biomesoplenty:chiseled_orange_sandstone' : 'minecraft:red_sandstone')
      placeL(cx + dx, y, cz + dz, id)
    }
    // 도착·귀환 아치 포탈 (서쪽, z 축 기둥 · 도로는 x 축 통과)
    var st = { pillars: ['biomesoplenty:orange_sandstone', 'biomesoplenty:cut_orange_sandstone', 'minecraft:red_sandstone', 'biomesoplenty:chiseled_orange_sandstone',
                         'biomesoplenty:orange_sandstone', 'biomesoplenty:cut_orange_sandstone', 'biomesoplenty:chiseled_orange_sandstone'],
               beam: 'biomesoplenty:smooth_orange_sandstone', beamEdge: 'minecraft:red_sandstone', keystone: 'minecraft:chiseled_stone_bricks',
               cap: 'biomesoplenty:chiseled_orange_sandstone', foundation: 'biomesoplenty:orange_sandstone', light: 'minecraft:lantern[hanging=true]' }
    arch = buildArch(rndI(q.arch.x), rndI(q.arch.z), y, true, 5, 7, st)
    // 광장 동쪽 끝 오벨리스크 2개 (새 도로 R01 이 동북쪽으로 빠지므로 도로 자리는 건너뛴다)
    for (side = -1; side <= 1; side += 2) {
      x = cx + 12; z = cz + side * 7
      if (I.roadDistance(x, z) > 1.0) {
        for (k = 1; k <= 5; k++) placeL(x, y + k, z, (k === 5) ? 'biomesoplenty:chiseled_orange_sandstone' : ((k % 2) ? 'biomesoplenty:cut_orange_sandstone' : 'biomesoplenty:orange_sandstone'))
        placeL(x, y + 6, z, 'minecraft:lantern')
      }
      // 광장 안내 없는 낡은 낮은 석주 2개
      var sx = cx + 9; var sz = cz + side * 12
      if (I.roadDistance(sx, sz) > 1.0) {
        placeL(sx, y + 1, sz, 'biomesoplenty:orange_sandstone')
        placeL(sx, y + 2, sz, 'minecraft:red_sandstone')
      }
    }
    // 서쪽 잔교 (모래 관문 부두) — shore -941 → end -978, 5칸 폭
    var deckY = y
    var px0 = rndI(q.pierShore[0]), px1 = rndI(q.pierEnd[0])
    for (x = px0; x >= px1; x--) {
      for (z = cz - 2; z <= cz + 2; z++) {
        var edge = (z === cz - 2 || z === cz + 2)
        placeL(x, deckY, z, edge ? 'minecraft:dark_oak_planks' : 'minecraft:spruce_planks')
        if ((px0 - x) % 6 === 0 && edge) {
          for (k = 1; k <= 8; k++) placeL(x, deckY - k, z, 'minecraft:dark_oak_log')
        }
        if (edge && ((px0 - x) % 2 === 0)) placeL(x, deckY + 1, z, 'minecraft:dark_oak_fence')
      }
      if ((px0 - x) === 11 || (px0 - x) === 24 || x === px1) {
        for (side = -1; side <= 1; side += 2) {
          z = cz + side * 2
          placeL(x, deckY + 2, z, 'minecraft:dark_oak_fence')
          placeL(x, deckY + 3, z, 'minecraft:dark_oak_fence')
          placeL(x, deckY + 4, z, 'minecraft:lantern')
        }
      }
    }
  }

  function taskSandTemple() {
    var q = LM.sandTemple
    var cx = rndI(q.x), cz = rndI(q.z), y = rndI(q.y)
    var i, k, dx, dz, x, z, yy, half, hgt, top, tiers
    // 기단 (반 17) — 테두리 붉은 사암 (도로가 들어오는 남쪽 입구는 도로 포장을 지킨다)
    for (dx = -17; dx <= 17; dx++) for (dz = -17; dz <= 17; dz++) {
      if (I.roadDistance(cx + dx, cz + dz) <= 0.5) continue
      if (Math.max(Math.abs(dx), Math.abs(dz)) === 17) placeL(cx + dx, y, cz + dz, 'minecraft:red_sandstone')
      else if (Math.max(Math.abs(dx), Math.abs(dz)) === 16) placeL(cx + dx, y, cz + dz, 'biomesoplenty:cut_orange_sandstone')
    }
    // 4단 피라미드 (테두리 벽 + 각 단 윗면)
    tiers = [[15, 4], [11, 4], [7, 4], [3, 3]]
    top = y
    for (k = 0; k < tiers.length; k++) {
      half = tiers[k][0]; hgt = tiers[k][1]
      for (yy = top + 1; yy <= top + hgt; yy++) {
        for (dx = -half; dx <= half; dx++) for (dz = -half; dz <= half; dz++) {
          if (Math.abs(dx) !== half && Math.abs(dz) !== half && yy !== top + hgt) continue
          var eid
          if (Math.abs(dx) === half || Math.abs(dz) === half) {
            eid = (yy === top + hgt) ? 'biomesoplenty:chiseled_orange_sandstone' : ((dx + dz + yy) & 1 ? 'biomesoplenty:orange_sandstone' : 'biomesoplenty:cut_orange_sandstone')
            if (Math.abs(dx) === half && Math.abs(dz) === half) eid = 'minecraft:red_sandstone'
          } else {
            eid = ((Math.floor(dx / 2) + Math.floor(dz / 2)) & 1) ? 'biomesoplenty:smooth_orange_sandstone' : 'biomesoplenty:orange_sandstone'
          }
          placeL(cx + dx, yy, cz + dz, eid)
        }
      }
      top += hgt
    }
    // 꼭대기 금빛 꼭지
    placeL(cx, top + 1, cz, 'minecraft:chiseled_red_sandstone')
    placeL(cx, top + 2, cz, 'minecraft:gold_block')
    var cxs = [-2, 2]
    for (i = 0; i < 2; i++) for (k = 0; k < 2; k++) placeL(cx + cxs[i], top, cz + cxs[k], 'minecraft:gold_block')
    // 남쪽 입구 아치 (도로는 남쪽 z+16.5 에서 끝난다)
    var entZ = cz + 16
    for (i = -1; i <= 1; i += 2) {
      for (yy = y + 1; yy <= y + 6; yy++) placeL(cx + i * 4, yy, entZ, (yy === y + 6) ? 'biomesoplenty:chiseled_orange_sandstone' : ((yy & 1) ? 'biomesoplenty:orange_sandstone' : 'biomesoplenty:cut_orange_sandstone'))
      placeL(cx + i * 4, y + 7, entZ, 'minecraft:gold_block')
    }
    for (dx = -4; dx <= 4; dx++) placeL(cx + dx, y + 7, entZ, (dx === 0) ? 'biomesoplenty:chiseled_orange_sandstone' : 'biomesoplenty:smooth_orange_sandstone')
    placeL(cx, y + 6, entZ, 'minecraft:lantern[hanging=true]')
    // 입구 통로 + 내부 제실 깎기
    airBoxL(cx - 2, y + 1, cz + 4, cx + 2, y + 3, cz + 16)
    airBoxL(cx - 4, y + 1, cz - 4, cx + 4, y + 4, cz + 4)
    for (dx = -4; dx <= 4; dx++) for (dz = -4; dz <= 4; dz++) placeL(cx + dx, y, cz + dz, ((dx + dz) & 1) ? 'biomesoplenty:smooth_orange_sandstone' : 'biomesoplenty:cut_orange_sandstone')
    for (dz = 5; dz <= 16; dz++) for (dx = -2; dx <= 2; dx++) placeL(cx + dx, y, cz + dz, ((dx + dz) & 1) ? 'biomesoplenty:orange_sandstone' : 'biomesoplenty:smooth_orange_sandstone')
    // 제실 네 모서리 기둥과 천장 랜턴
    var c4 = [-4, 4]
    for (i = 0; i < 2; i++) for (k = 0; k < 2; k++) {
      for (yy = y + 1; yy <= y + 4; yy++) placeL(cx + c4[i], yy, cz + c4[k], 'biomesoplenty:chiseled_orange_sandstone')
    }
    placeL(cx, y + 4, cz, 'minecraft:lantern[hanging=true]')
    placeL(cx - 4, y + 4, cz, 'minecraft:lantern[hanging=true]')
    placeL(cx + 4, y + 4, cz, 'minecraft:lantern[hanging=true]')
    // 중앙 제단 — 금 블록 대좌 + 붉은 사암 받침
    placeL(cx, y + 1, cz, 'biomesoplenty:cut_orange_sandstone')
    placeL(cx, y + 2, cz, 'minecraft:gold_block')
    placeL(cx, y + 3, cz, 'cataclysm:altar_of_amethyst')
    // 네 모서리 오벨리스크 (반 18)
    var corners = [[-18, -18], [18, -18], [-18, 18], [18, 18]]
    for (i = 0; i < 4; i++) {
      x = cx + corners[i][0]; z = cz + corners[i][1]
      for (yy = y + 1; yy <= y + 6; yy++) placeL(x, yy, z, (yy === y + 3) ? 'biomesoplenty:chiseled_orange_sandstone' : ((yy & 1) ? 'biomesoplenty:orange_sandstone' : 'biomesoplenty:cut_orange_sandstone'))
      placeL(x, y + 7, z, 'minecraft:lantern')
    }
  }

  function taskOasis() {
    var o = LM.oasis
    var cx = rndI(o.x), cz = rndI(o.z)
    var angs = [22, 68, 112, 160, 204, 250, 296, 340]
    var i, a, px, pz, h, x, z, k, dx, dz
    // 물가 잔디 · 갈대
    for (i = 0; i < 64; i++) {
      a = i * 6.283 / 64
      px = cx + Math.cos(a) * (o.rx + 3.2)
      pz = cz + Math.sin(a) * (o.rz + 3.2)
      x = rndI(px); z = rndI(pz)
      if (!I.landAt(x, z) || I.specialAt(x, z) || I.roadDistance(x, z) <= 0.5) continue
      h = I.heightAt(x, z)
      if (h2(x, z, 401) < 0.55) placeL(x, h, z, 'biomesoplenty:origin_grass_block')
      if (h2(x, z, 402) < 0.22 && airAtL(x, h + 1, z)) {
        placeL(x, h + 1, z, 'minecraft:sugar_cane')
        if (airAtL(x, h + 2, z)) placeL(x, h + 2, z, 'minecraft:sugar_cane')
      }
    }
    // 야자수 — 물못 둘레 (사냥터 2 마당·도로 피함)
    for (i = 0; i < angs.length; i++) {
      a = angs[i] * 0.017453
      px = cx + Math.cos(a) * (o.rx + 6.2)
      pz = cz + Math.sin(a) * (o.rz + 6.2)
      x = rndI(px); z = rndI(pz)
      if (!I.landAt(x, z) || I.specialAt(x, z)) continue
      if (I.inPocket(x, z, 3.0) || I.roadDistance(x, z) <= 3.0 || I.inLandmark(x, z, 0)) continue
      h = I.heightAt(x, z)
      buildPalm(x, z, h, Math.cos(a) * 2.2, Math.sin(a) * 2.2, 20 + i)
    }
    // 작은 야자잎 선창 — 물못 동쪽 가장자리
    var jx = cx + rndI(o.rx) - 1
    var jz = cz
    var jy = rndI(o.groundY)
    for (dx = -1; dx <= 4; dx++) for (dz = -2; dz <= 2; dz++) {
      if (Math.abs(dz) === 2) placeL(jx + dx, jy, jz + dz, 'biomesoplenty:palm_planks')
      else if (dx >= 1) placeL(jx + dx, jy, jz + dz, 'biomesoplenty:palm_planks')
    }
    placeL(jx + 4, jy + 1, jz - 2, 'biomesoplenty:palm_fence')
    placeL(jx + 4, jy + 2, jz - 2, 'minecraft:lantern')
    placeL(jx + 4, jy + 1, jz + 2, 'biomesoplenty:palm_fence')
    placeL(jx + 4, jy + 2, jz + 2, 'minecraft:lantern')
  }

  function taskFrostPrison() {
    var q = LM.frostPrison
    var cx = rndI(q.x), cz = rndI(q.z), y = rndI(q.y)
    var dx, dz, k, kk, yy, x, z, d, id
    // 바닥 27×27 (반 13)
    for (dx = -13; dx <= 13; dx++) for (dz = -13; dz <= 13; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) === 13) id = (h2(dx, dz, 411) < 0.5) ? 'minecraft:packed_ice' : 'minecraft:blue_ice'
      else if (Math.abs(dx) % 4 === 0 || Math.abs(dz) % 4 === 0) id = 'minecraft:packed_ice'
      else id = ((dx + dz) & 1) ? 'cataclysm:frosted_stone_bricks' : 'minecraft:stone_bricks'
      placeL(cx + dx, y, cz + dz, id)
    }
    // 외벽 (반 12 · 높이 6) + 흉벽 + 부서진 구멍
    for (dx = -12; dx <= 12; dx++) for (dz = -12; dz <= 12; dz++) {
      if (Math.abs(dx) !== 12 && Math.abs(dz) !== 12) continue
      // 출입구 (북 z=-12: 5칸, 동/서: 3칸)
      if (dz === -12 && Math.abs(dx) <= 2) continue
      if (Math.abs(dx) === 12 && Math.abs(dz) <= 1) continue
      for (yy = 1; yy <= 6; yy++) {
        if (yy < 4 && h2(dx * 3 + yy, dz * 5 - yy, 412) < 0.14) continue
        if (yy === 1) id = 'minecraft:stone_bricks'
        else if (yy === 3 && (dx + dz) % 5 === 0) id = 'minecraft:packed_ice'
        else if (yy === 4 && Math.abs(dz) === 12 && dx % 4 === 0) id = 'minecraft:packed_ice'
        else id = 'cataclysm:frosted_stone_bricks'
        placeL(cx + dx, y + yy, cz + dz, id)
      }
      // 흉벽
      if (((dx + dz) & 1) === 0) placeL(cx + dx, y + 7, cz + dz, 'cataclysm:frosted_stone_bricks')
    }
    // 북쪽 뾰족 아치 출입문
    for (dx = -3; dx <= 3; dx++) {
      for (yy = 1; yy <= 6; yy++) {
        if (Math.abs(dx) === 3) placeL(cx + dx, y + yy, cz - 12, (yy >= 5) ? 'cataclysm:chiseled_stone_brick_pillar' : 'cataclysm:frosted_stone_bricks')
      }
    }
    var archRows = [[-2, 2], [-1, 1], [0, 0]]
    for (k = 0; k < 3; k++) {
      for (dx = archRows[k][0]; dx <= archRows[k][1]; dx++) {
        if (k === 1 && dx === 0) continue
        placeL(cx + dx, y + 7 + k, cz - 12, (k === 2) ? 'cataclysm:chiseled_stone_brick_pillar' : 'cataclysm:frosted_stone_bricks')
      }
    }
    placeL(cx, y + 9, cz - 12, 'minecraft:soul_lantern')
    // 모서리 감시탑 4개 (반 2.6 · 높이 15 + 얼음 뾰족 지붕)
    var tcs = [[-10, -10], [10, -10], [-10, 10], [10, 10]]
    for (k = 0; k < 4; k++) {
      var tx = cx + tcs[k][0], tz = cz + tcs[k][1]
      for (yy = 1; yy <= 15; yy++) {
        for (dx = -3; dx <= 3; dx++) for (dz = -3; dz <= 3; dz++) {
          d = Math.sqrt(dx * dx + dz * dz)
          if (d < 1.8 || d > 2.9) continue
          if (yy % 5 === 0) id = 'minecraft:stone_bricks'
          else if (yy === 15) id = 'cataclysm:frosted_stone_bricks'
          else id = (h2(tx + dx, tz + dz + yy, 413) < 0.15 && yy < 12) ? 'minecraft:packed_ice' : 'cataclysm:frosted_stone_bricks'
          placeL(tx + dx, y + yy, tz + dz, id)
        }
      }
      // 흉벽 · 지붕
      for (dx = -3; dx <= 3; dx++) for (dz = -3; dz <= 3; dz++) {
        d = Math.sqrt(dx * dx + dz * dz)
        if (d >= 1.8 && d <= 2.9 && (((dx + dz) & 1) === 0)) placeL(tx + dx, y + 17, tz + dz, 'cataclysm:frosted_stone_bricks')
      }
      for (kk = 0; kk < 4; kk++) {
        var rr = 2.5 - kk * 0.55
        for (dx = -3; dx <= 3; dx++) for (dz = -3; dz <= 3; dz++) {
          if (dx * dx + dz * dz <= rr * rr) placeL(tx + dx, y + 18 + kk, tz + dz, (kk % 2 ? 'minecraft:packed_ice' : 'minecraft:blue_ice'))
        }
      }
      placeL(tx, y + 22, tz, 'minecraft:soul_lantern')
    }
    // 중앙 회랑 기둥 · 무너진 지붕 보
    var pcs = [[-5, -5], [5, -5], [-5, 5], [5, 5]]
    for (k = 0; k < 4; k++) {
      x = cx + pcs[k][0]; z = cz + pcs[k][1]
      for (yy = 1; yy <= 9; yy++) placeL(x, y + yy, z, (yy === 1 || yy === 9) ? 'cataclysm:stone_tiles' : ((yy % 3 === 0) ? 'cataclysm:frosted_stone_bricks' : 'minecraft:stone_bricks'))
    }
    for (dx = -5; dx <= 5; dx++) {
      if (dx === 0 || dx === -2 || dx === 3) continue
      placeL(cx + dx, y + 10, cz - 5, 'cataclysm:frosted_stone_bricks')
      if (dx >= -4 && dx <= 4 && dx !== 0) placeL(cx + dx, y + 10, cz + 5, 'cataclysm:frosted_stone_bricks')
    }
    for (dz = -4; dz <= 4; dz++) {
      if (dz === 0) continue
      placeL(cx - 5, y + 10, cz + dz, 'cataclysm:frosted_stone_bricks')
    }
    // 중앙 제단
    for (dx = -1; dx <= 1; dx++) for (dz = -1; dz <= 1; dz++) placeL(cx + dx, y + 1, cz + dz, 'cataclysm:frosted_stone_bricks')
    placeL(cx, y + 2, cz, 'cataclysm:stone_tiles')
    placeL(cx, y + 3, cz, 'minecraft:blue_ice')
    placeL(cx, y + 4, cz, 'minecraft:soul_lantern')
    // 동쪽 감옥 우리 (철창)
    for (dz = -3; dz <= 3; dz++) for (yy = 1; yy <= 4; yy++) {
      if (dz === -3 || dz === 0 || dz === 3 || yy === 4) placeL(cx + 7, y + yy, cz + dz, 'minecraft:iron_bars')
    }
    for (dx = 8; dx <= 11; dx++) for (yy = 1; yy <= 4; yy++) {
      placeL(cx + dx, y + yy, cz - 3, 'minecraft:iron_bars')
      placeL(cx + dx, y + yy, cz + 3, 'minecraft:iron_bars')
      if (dx % 2 === 0) placeL(cx + dx, y + yy, cz, 'minecraft:iron_bars')
    }
    // 남쪽 벽 부서진 틈 + 얼음 뾰족 돌기 4개
    var spikes = [[-17, -17], [17, -17], [-17, 17], [17, 17]]
    for (k = 0; k < 4; k++) {
      x = cx + spikes[k][0]; z = cz + spikes[k][1]
      if (!I.landAt(x, z) || I.specialAt(x, z) || I.inPocket(x, z, 2) || I.roadDistance(x, z) <= 2) continue
      buildIceSpike(x, z, I.heightAt(x, z), 400 + k)
    }
  }

  function taskAshAltar() {
    var q = LM.ashAltar
    var cx = rndI(q.x), cz = rndI(q.z), y = rndI(q.y)
    var dx, dz, r, id, k, ang, px, pz, x, z, yy
    for (dx = -12; dx <= 12; dx++) for (dz = -12; dz <= 12; dz++) {
      r = Math.sqrt(dx * dx + dz * dz)
      if (r > 11.5) continue
      if (I.roadDistance(cx + dx, cz + dz) <= 0.5) continue
      if (r <= 4) id = ((dx + dz) & 1) ? 'minecraft:polished_blackstone_bricks' : 'minecraft:polished_blackstone'
      else if (r <= 9) id = ((Math.floor((dx + 12) / 3) + Math.floor((dz + 12) / 3)) & 1) ? 'minecraft:polished_blackstone' : 'minecraft:basalt'
      else id = 'minecraft:blackstone'
      placeL(cx + dx, y, cz + dz, id)
    }
    for (k = 0; k < 8; k++) {
      ang = k * 0.7854
      px = cx + Math.cos(ang) * 10.5; pz = cz + Math.sin(ang) * 10.5
      if (I.roadDistance(rndI(px), rndI(pz)) <= 1.0) continue
      placeL(rndI(px), y, rndI(pz), 'cataclysm:black_steel_block')
    }
    // 중앙 단
    for (dx = -2; dx <= 2; dx++) for (dz = -2; dz <= 2; dz++) {
      if (I.roadDistance(cx + dx, cz + dz) <= 0.5 && Math.abs(dx) <= 2 && Math.abs(dz) <= 2) {}
      placeL(cx + dx, y + 1, cz + dz, 'minecraft:polished_blackstone_bricks')
    }
    placeL(cx, y + 2, cz, 'cataclysm:black_steel_block')
    placeL(cx, y + 3, cz, 'cataclysm:altar_of_fire')
    // 네 모서리 화로 기둥
    var cs = [[-6, -6], [6, -6], [-6, 6], [6, 6]]
    for (k = 0; k < 4; k++) {
      x = cx + cs[k][0]; z = cz + cs[k][1]
      placeL(x, y + 1, z, 'minecraft:blackstone')
      placeL(x, y + 2, z, 'minecraft:polished_blackstone_bricks')
      placeL(x, y + 3, z, 'minecraft:campfire')
    }
    // 4방위 기둥 + 영혼 랜턴
    var ax = [9, 0, -9, 0], az = [0, 9, 0, -9]
    for (k = 0; k < 4; k++) {
      x = cx + ax[k]; z = cz + az[k]
      if (I.roadDistance(x, z) <= 0.5) continue
      for (yy = 1; yy <= 4; yy++) placeL(x, y + yy, z, (yy === 4) ? 'cataclysm:black_steel_block' : 'minecraft:polished_blackstone_bricks')
      placeL(x, y + 5, z, 'minecraft:soul_lantern')
    }
    // 유황 결정 장식
    var bs = [[-10, -3], [-10, 3], [10, -3], [10, 3]]
    for (k = 0; k < 4; k++) {
      x = cx + bs[k][0]; z = cz + bs[k][1]
      if (I.roadDistance(x, z) <= 0.8) continue
      placeL(x, y + 1, z, 'biomesoplenty:brimstone_bricks')
      placeL(x, y + 2, z, 'biomesoplenty:brimstone_cluster')
    }
  }

  function taskAshDock() {
    var q = LM.ashDock
    var cx = rndI(q.x), cz = rndI(q.z), y = rndI(q.y)
    var dx, dz, r, id, k, x, z, yy, side
    // 광장 포장 (반 17)
    for (dx = -17; dx <= 17; dx++) for (dz = -17; dz <= 17; dz++) {
      r = Math.sqrt(dx * dx + dz * dz)
      if (r > 17) continue
      if (I.roadDistance(cx + dx, cz + dz) <= 0.5) continue
      if (r <= 10) id = ((Math.floor((cx + dx) / 2) + Math.floor((cz + dz) / 2)) & 1) ? 'minecraft:polished_blackstone' : 'minecraft:polished_blackstone_bricks'
      else if (r <= 13.5) id = ((dx + dz + 40) % 5 === 0) ? 'cataclysm:black_steel_block' : 'minecraft:basalt'
      else id = 'minecraft:blackstone'
      placeL(cx + dx, y, cz + dz, id)
    }
    // 대장간 폐허 — 광장 동쪽 (x +3..+13, z -7..+7)
    var fx0 = cx + 3, fx1 = cx + 13, fz0 = cz - 7, fz1 = cz + 7
    for (dx = fx0; dx <= fx1; dx++) for (dz = fz0; dz <= fz1; dz++) {
      var onWall = (dx === fx0 || dx === fx1 || dz === fz0 || dz === fz1)
      if (!onWall) continue
      if (dx === fx0 && Math.abs(dz - cz) <= 2) continue // 서쪽 출입구
      if (dz === fz0 && Math.abs(dx - (cx + 8)) <= 1) continue
      for (yy = 1; yy <= 6; yy++) {
        if (yy < 4 && h2(dx * 5 + yy, dz * 3 - yy, 421) < 0.16) continue
        if (yy === 6) id = ((dx + dz) & 1) ? 'minecraft:polished_blackstone_bricks' : 'cataclysm:black_steel_block'
        else if (yy === 1) id = 'minecraft:blackstone'
        else if (h2(dx, dz + yy * 3, 422) < 0.22) id = 'cataclysm:black_steel_block'
        else id = 'minecraft:polished_blackstone_bricks'
        placeL(dx, y + yy, dz, id)
      }
    }
    // 지붕 들보 · 굴뚝 2개 (연기)
    for (dz = fz0; dz <= fz1; dz += 2) {
      for (dx = fx0; dx <= fx1; dx++) {
        if (dx === cx + 8 && dz === cz) {} // 열린 부분
        if ((dz + 14) % 4 === 0 && dx % 2 === 0) placeL(dx, y + 7, dz, 'minecraft:dark_oak_planks')
      }
    }
    var chim = [[cx + 11, cz - 5], [cx + 11, cz + 5]]
    for (k = 0; k < 2; k++) {
      x = chim[k][0]; z = chim[k][1]
      for (yy = 1; yy <= 13; yy++) placeL(x, y + yy, z, (yy % 3 === 0) ? 'minecraft:polished_blackstone_bricks' : 'minecraft:deepslate_bricks')
      placeL(x, y + 14, z, 'minecraft:campfire')
      placeL(x, y + 15, z, 'minecraft:campfire')
    }
    // 기계 융합 모루 · 작업대 · 화로
    for (dx = cx + 6; dx <= cx + 10; dx++) for (dz = cz - 2; dz <= cz + 2; dz++) placeL(dx, y + 1, dz, 'cataclysm:black_steel_block')
    placeL(cx + 8, y + 2, cz, 'cataclysm:mechanical_fusion_anvil')
    placeL(cx + 12, y + 1, cz - 3, 'minecraft:blast_furnace')
    placeL(cx + 12, y + 1, cz + 3, 'minecraft:blast_furnace')
    placeL(cx + 12, y + 1, cz + 1, 'minecraft:smoker')
    if (I.roadDistance(cx + 12, cz) > 1.0 && I.roadDistance(cx + 12, cz + 1) > 1.0) placeL(cx + 12, y + 1, cz + 2, 'minecraft:anvil')
    // 용암 홈 (바닥에 꺼진 3×1 용암 — 흑암 테두리)
    for (dx = cx + 5; dx <= cx + 7; dx++) {
      placeL(dx, y, cz + 4, 'minecraft:lava')
      placeL(dx, y, cz + 3, 'minecraft:polished_blackstone_bricks')
      placeL(dx, y, cz + 5, 'minecraft:polished_blackstone_bricks')
    }
    placeL(cx + 4, y, cz + 4, 'minecraft:polished_blackstone_bricks')
    placeL(cx + 8, y, cz + 4, 'minecraft:polished_blackstone_bricks')
    // 광장 기둥 · 영혼 랜턴
    var posts = [[-13, -9], [-13, 9], [-8, -14], [-8, 14], [2, -15], [2, 15]]
    for (k = 0; k < posts.length; k++) {
      x = cx + posts[k][0]; z = cz + posts[k][1]
      if (I.roadDistance(x, z) <= 0.8) continue
      for (yy = 1; yy <= 3; yy++) placeL(x, y + yy, z, (yy === 2) ? 'minecraft:polished_blackstone_bricks' : 'minecraft:blackstone')
      placeL(x, y + 4, z, 'minecraft:soul_lantern')
    }
    // 부두 쪽 석조 아치 (미래 3단계 산호 도시 뱃길 자리 — 지금은 텔레포트 없음)
    var st = { pillars: ['minecraft:blackstone', 'minecraft:polished_blackstone_bricks', 'cataclysm:black_steel_block', 'cataclysm:obsidian_bricks',
                         'minecraft:polished_blackstone_bricks', 'minecraft:blackstone', 'cataclysm:black_steel_block'],
               beam: 'cataclysm:obsidian_bricks', beamEdge: 'minecraft:blackstone', keystone: 'cataclysm:chiseled_obsidian_bricks',
               cap: 'cataclysm:black_steel_block', foundation: 'minecraft:blackstone', light: 'minecraft:soul_lantern[hanging=true]' }
    buildArch(cx, rndI(q.arch.z), y, false, 5, 7, st)
    // 남쪽 잔교 — shore 479 → end 514, 5칸 폭, 폭 80
    var pz0 = rndI(q.pierShore[1]), pz1 = rndI(q.pierEnd[1])
    for (z = pz0 - 8; z <= pz1; z++) {
      for (x = cx - 2; x <= cx + 2; x++) {
        var edge = (x === cx - 2 || x === cx + 2)
        placeL(x, y, z, edge ? 'minecraft:dark_oak_planks' : 'minecraft:spruce_planks')
        if ((z - (pz0 - 8)) % 6 === 0 && edge) {
          for (k = 1; k <= 8; k++) placeL(x, y - k, z, 'minecraft:dark_oak_log')
        }
        if (edge && (z % 2 === 0)) placeL(x, y + 1, z, 'minecraft:dark_oak_fence')
      }
      if (z === pz1 - 22 || z === pz1 - 10 || z === pz1) {
        for (side = -1; side <= 1; side += 2) {
          x = cx + side * 2
          placeL(x, y + 2, z, 'minecraft:dark_oak_fence')
          placeL(x, y + 3, z, 'minecraft:dark_oak_fence')
          placeL(x, y + 4, z, 'minecraft:soul_lantern')
        }
      }
    }
    // 잔교 끝 표지 대신 흑암 기둥 두 개 (표지판 0)
    for (side = -1; side <= 1; side += 2) {
      x = cx + side * 2; z = pz1
      for (yy = 1; yy <= 5; yy++) placeL(x, y + yy, z, (yy === 5) ? 'cataclysm:black_steel_block' : 'minecraft:polished_blackstone_bricks')
      placeL(x, y + 6, z, 'minecraft:soul_lantern')
    }
  }

  function taskCitadelSpires() {
    var c = LM.citadel
    var y0 = rndI(c.y)
    var spires = c.spires || []
    var i, k, dx, dz, y, d, ang, id, cx, cz
    for (i = 0; i < spires.length; i++) {
      cx = Math.floor(spires[i][0]); cz = Math.floor(spires[i][1])
      // 탑 몸통 (반 3.2~4.6 · 높이 20)
      for (y = 1; y <= 20; y++) {
        for (dx = -5; dx <= 5; dx++) for (dz = -5; dz <= 5; dz++) {
          d = Math.sqrt(dx * dx + dz * dz)
          if (d < 3.1 || d > 4.6) continue
          id = 'minecraft:deepslate_tiles'
          if (y % 5 === 0) id = 'cataclysm:obsidian_bricks'
          if (Math.abs(dx) <= 1 || Math.abs(dz) <= 1) id = (y % 5 === 0) ? 'minecraft:crying_obsidian' : 'cataclysm:obsidian_bricks'
          if (y === 9 && ((dx === 0 || dz === 0) && d > 3.8)) id = 'cataclysm:void_lantern_block'
          if (y === 1) id = 'minecraft:deepslate_tiles'
          placeL(cx + dx, y0 + y, cz + dz, id)
        }
      }
      // 상판 (y0+21) · 뾰족 지붕 (5층) · 꼭대기 등불
      for (dx = -4; dx <= 4; dx++) for (dz = -4; dz <= 4; dz++) {
        if (dx * dx + dz * dz <= 21) placeL(cx + dx, y0 + 21, cz + dz, ((dx + dz) & 1) ? 'minecraft:deepslate_tiles' : 'cataclysm:void_purpur_tiles')
      }
      for (k = 0; k < 5; k++) {
        var rr = 4.1 - k * 0.75
        for (dx = -5; dx <= 5; dx++) for (dz = -5; dz <= 5; dz++) {
          if (dx * dx + dz * dz <= rr * rr) placeL(cx + dx, y0 + 22 + k, cz + dz, (k % 2 === 0) ? 'cataclysm:void_purpur_tiles' : 'cataclysm:purpur_tiles')
        }
      }
      placeL(cx, y0 + 28, cz, 'cataclysm:obsidian_pillar')
      placeL(cx, y0 + 29, cz, 'cataclysm:void_lantern_block')
    }
  }

  function taskCitadelKeep() {
    var c = LM.citadel
    var cx = rndI(c.x), cz = rndI(c.z), y = rndI(c.y)
    var dx, dz, r, yOff, id, k, ang, a0, adiff, px, pz
    // 입구 방향 = 새 도로 교차로(8구역 성채 교차로 690.8,-298.2) 방향 벡터
    a0 = KEEP_A0
    // 바닥 포석 (반 16.5)
    for (dx = -17; dx <= 17; dx++) for (dz = -17; dz <= 17; dz++) {
      r = Math.sqrt(dx * dx + dz * dz)
      if (r > 16.5) continue
      if (r >= 15.5) id = ((dx + dz) & 1) ? 'cataclysm:obsidian_bricks' : 'minecraft:deepslate_tiles'
      else if (r >= 11.0 && r <= 12.0) id = ((dx + dz) & 1) ? 'cataclysm:purpur_tiles' : 'cataclysm:void_purpur_tiles'
      else id = ((Math.floor((dx + 30) / 3) + Math.floor((dz + 30) / 3)) & 1) ? 'minecraft:deepslate_tiles' : 'minecraft:polished_deepslate'
      placeL(cx + dx, y, cz + dz, id)
    }
    // 외벽 (반 16.2~17.6 · 높이 11) + 출입구 2 · 창 3 · 총안
    for (yOff = 1; yOff <= 11; yOff++) {
      for (dx = -18; dx <= 18; dx++) for (dz = -18; dz <= 18; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r < 16.1 || r > 17.7) continue
        ang = Math.atan2(dz, dx)
        adiff = Math.abs(Math.atan2(Math.sin(ang - a0), Math.cos(ang - a0)))
        if (adiff < 0.165 && yOff <= 7) continue               // 남서 주 출입구
        if (Math.abs(ang) < 0.20 && yOff <= 6) continue         // 동쪽 빛의 다리 출구
        if ((Math.abs(Math.atan2(Math.sin(ang - 1.5708), Math.cos(ang - 1.5708))) < 0.075 ||
             Math.abs(Math.atan2(Math.sin(ang - 3.1416), Math.cos(ang - 3.1416))) < 0.075 ||
             Math.abs(Math.atan2(Math.sin(ang + 1.5708), Math.cos(ang + 1.5708))) < 0.075) && yOff >= 5 && yOff <= 8) continue // 창
        if (yOff === 11) {
          if (((dx + dz) & 1) === 0) placeL(cx + dx, y + yOff, cz + dz, 'cataclysm:obsidian_bricks')
          continue
        }
        if (yOff === 1) id = 'minecraft:polished_deepslate'
        else if (yOff % 3 === 0) id = 'cataclysm:obsidian_bricks'
        else if (h2(dx + yOff * 7, dz - yOff * 3, 432) < 0.15) id = 'cataclysm:void_purpur_tiles'
        else id = 'minecraft:deepslate_tiles'
        placeL(cx + dx, y + yOff, cz + dz, id)
      }
    }
    // 8개 외벽 붙임 기둥 (반 17.2 · 높이 13) + 성채 첨탑 장식
    for (k = 0; k < 8; k++) {
      ang = (22.5 + 45 * k) * 0.017453
      px = cx + Math.cos(ang) * 17.3; pz = cz + Math.sin(ang) * 17.3
      var ix = rndI(px), iz = rndI(pz)
      for (yOff = 1; yOff <= 13; yOff++) placeL(ix, y + yOff, iz, (yOff % 4 === 0) ? 'minecraft:deepslate_tiles' : 'cataclysm:obsidian_pillar')
      placeL(ix, y + 14, iz, 'cataclysm:void_lantern_block')
    }
    // 내부 기둥 8개 (반 10.5 · 높이 14)
    for (k = 0; k < 8; k++) {
      ang = (15 + 45 * k) * 0.017453
      px = cx + Math.cos(ang) * 10.5; pz = cz + Math.sin(ang) * 10.5
      var pxi = rndI(px), pzi = rndI(pz)
      for (dx = -1; dx <= 1; dx++) for (dz = -1; dz <= 1; dz++) {
        if (dx * dx + dz * dz > 1) continue
        for (yOff = 1; yOff <= 14; yOff++) {
          if (yOff === 1) id = 'cataclysm:obsidian_bricks'
          else if (yOff >= 10) id = 'cataclysm:obsidian_pillar'
          else id = (yOff % 4 === 0) ? 'minecraft:deepslate_tiles' : 'cataclysm:obsidian_bricks'
          placeL(pxi + dx, y + yOff, pzi + dz, id)
        }
      }
      placeL(pxi, y + 15, pzi, (k % 2 === 0) ? 'cataclysm:void_lantern_block' : 'minecraft:amethyst_block')
    }
    // 상층 고리 들보 (반 10~11.4 · 높이 13~14)
    for (dx = -12; dx <= 12; dx++) for (dz = -12; dz <= 12; dz++) {
      r = Math.sqrt(dx * dx + dz * dz)
      if (r < 10.0 || r > 11.4) continue
      placeL(cx + dx, y + 14, cz + dz, ((Math.floor(Math.atan2(dz, dx) * 4) & 1)) ? 'cataclysm:purpur_tiles' : 'cataclysm:obsidian_bricks')
      if (r < 10.8) placeL(cx + dx, y + 13, cz + dz, 'cataclysm:purpur_tile_pillar')
    }
    // 중앙 계단 단 (r<=7 → y+1, r<=5 → y+2, r<=3 → y+3)
    for (dx = -7; dx <= 7; dx++) for (dz = -7; dz <= 7; dz++) {
      r = Math.sqrt(dx * dx + dz * dz)
      if (r > 7) continue
      if (r > 5) placeL(cx + dx, y + 1, cz + dz, 'cataclysm:polished_obsidian')
      else if (r > 3) placeL(cx + dx, y + 2, cz + dz, ((dx + dz) & 1) ? 'cataclysm:purpur_tiles' : 'cataclysm:polished_obsidian')
      else placeL(cx + dx, y + 3, cz + dz, ((dx + dz) & 1) ? 'cataclysm:polished_obsidian' : 'cataclysm:void_purpur_tiles')
    }
    // 옥좌 — 입구(남서)를 바라보는 방향
    var ux = KEEP_UX, uz = KEEP_UZ
    var vx = -uz, vz = ux
    var baseY = y + 4
    var kk, bx, bz, yy
    // 좌판 (폭 5)
    for (kk = -2; kk <= 2; kk++) {
      bx = rndI(cx + vx * kk); bz = rndI(cz + vz * kk)
      placeL(bx, baseY, bz, 'cataclysm:polished_obsidian')
      placeL(bx, baseY - 1, bz, 'minecraft:obsidian')
    }
    // 등받이 (뒤로 2칸 · 높이 7)
    for (kk = -2; kk <= 2; kk++) {
      bx = rndI(cx + vx * kk - ux * 2.0); bz = rndI(cz + vz * kk - uz * 2.0)
      for (yy = 0; yy <= 5; yy++) placeL(bx, baseY + yy, bz, (Math.abs(kk) === 2 && yy < 3) ? 'minecraft:crying_obsidian' : ((kk === 0) ? 'cataclysm:polished_obsidian' : 'minecraft:obsidian'))
      placeL(bx, baseY + 6, bz, 'minecraft:crying_obsidian')
    }
    // 왕관 — 아메지스트 · 공허 등불
    placeL(rndI(cx - ux * 2.0), baseY + 7, rndI(cz - uz * 2.0), 'minecraft:amethyst_block')
    for (kk = -2; kk <= 2; kk += 2) {
      placeL(rndI(cx + vx * kk - ux * 2.0), baseY + 7, rndI(cz + vz * kk - uz * 2.0), 'cataclysm:void_lantern_block')
    }
    placeL(rndI(cx - ux * 2.0), baseY + 8, rndI(cz - uz * 2.0), 'cataclysm:void_lantern_block')
    // 팔걸이
    for (kk = -2; kk <= 2; kk += 4) {
      placeL(rndI(cx + vx * kk), baseY + 1, rndI(cz + vz * kk), 'minecraft:obsidian')
      placeL(rndI(cx + vx * kk), baseY + 2, rndI(cz + vz * kk), 'minecraft:crying_obsidian')
      placeL(rndI(cx + vx * kk - ux * 1.0), baseY + 1, rndI(cz + vz * kk - uz * 1.0), 'cataclysm:polished_obsidian')
    }
    // 제실 화로 4개 (r=6.5 사선)
    for (k = 0; k < 4; k++) {
      ang = (45 + 90 * k) * 0.017453
      px = cx + Math.cos(ang) * 6.5; pz = cz + Math.sin(ang) * 6.5
      placeL(rndI(px), y + 1, rndI(pz), 'minecraft:obsidian')
      placeL(rndI(px), y + 2, rndI(pz), 'cataclysm:void_lantern_block')
    }
    // 성채 남서 입구 앞 오벨리스크 2개
    var ob = [[a0 - 0.30, 24.5], [a0 + 0.30, 24.5]]
    for (k = 0; k < 2; k++) {
      ang = ob[k][0]; var orad = ob[k][1]
      px = cx + Math.cos(ang) * orad; pz = cz + Math.sin(ang) * orad
      var ox = rndI(px), oz = rndI(pz)
      if (I.roadDistance(ox, oz) <= 1.0) continue
      for (yy = 1; yy <= 6; yy++) placeL(ox, y + yy, oz, (yy % 3 === 0) ? 'cataclysm:obsidian_pillar' : 'cataclysm:obsidian_bricks')
      placeL(ox, y + 7, oz, 'cataclysm:void_lantern_block')
    }
  }

  // pack 좌표 형식 [x, z, y] 를 그대로 받아 [x, z, y] 1블록 간격으로 다시 샘플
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

  function taskLightBridge() {
    var lb = LM.lightBridge
    var sm = resamplePolyline(lb.pts, 1.0)
    var i, j, lat, lx, lz, yy, tx, tz, len, px, pz, half = lb.half
    var s = 0
    for (i = 0; i < sm.length; i++) {
      var a = sm[Math.max(0, i - 1)], b = sm[Math.min(sm.length - 1, i + 1)]
      tx = b[0] - a[0]; tz = b[1] - a[1]
      len = Math.sqrt(tx * tx + tz * tz) || 1
      tx /= len; tz /= len
      px = -tz; pz = tx
      yy = rndI(sm[i][2])
      if (i > 0) s += Math.sqrt((sm[i][0] - sm[i - 1][0]) * (sm[i][0] - sm[i - 1][0]) + (sm[i][1] - sm[i - 1][1]) * (sm[i][1] - sm[i - 1][1]))
      for (lat = -Math.floor(half); lat <= Math.floor(half); lat++) {
        lx = rndI(sm[i][0] + px * lat)
        lz = rndI(sm[i][1] + pz * lat)
        if (Math.abs(lat) === Math.floor(half)) placeL(lx, yy, lz, 'cataclysm:polished_obsidian')
        else if (Math.abs(lat) <= 0.6) placeL(lx, yy, lz, ((i % 9) === 0) ? 'cataclysm:void_lantern_block' : 'minecraft:pearlescent_froglight')
        else placeL(lx, yy, lz, (((i >> 3) + (lat > 0 ? 1 : 0)) & 1) ? 'cataclysm:purpur_tiles' : 'cataclysm:void_purpur_tiles')
      }
      // 난간 벽
      for (j = -1; j <= 1; j += 2) {
        lx = rndI(sm[i][0] + px * j * (half - 0.35))
        lz = rndI(sm[i][1] + pz * j * (half - 0.35))
        if (airAtL(lx, yy + 1, lz)) placeL(lx, yy + 1, lz, 'cataclysm:purpur_tile_wall')
      }
      // 20블록마다 양쪽 등불 기둥
      if (s > 0 && (Math.floor(s) % 22) === 0) {
        for (j = -1; j <= 1; j += 2) {
          lx = rndI(sm[i][0] + px * j * (half - 0.2))
          lz = rndI(sm[i][1] + pz * j * (half - 0.2))
          placeL(lx, yy + 1, lz, 'cataclysm:obsidian_pillar')
          placeL(lx, yy + 2, lz, 'cataclysm:obsidian_pillar')
          placeL(lx, yy + 3, lz, 'cataclysm:void_lantern_block')
        }
      }
      // 14블록마다 아래로 매달린 수정
      if (s > 0 && (Math.floor(s) % 16) === 0) {
        for (j = -1; j <= 1; j += 2) {
          lx = rndI(sm[i][0] + px * j * 1.6)
          lz = rndI(sm[i][1] + pz * j * 1.6)
          placeL(lx, yy - 1, lz, 'minecraft:amethyst_block')
          placeL(lx, yy - 2, lz, 'cataclysm:void_crystal')
          if ((i % 3) === 0) placeL(lx, yy - 3, lz, 'minecraft:amethyst_block')
        }
      }
    }
  }

  function taskFloatingAltar() {
    var f = LM.floating
    var cx = rndI(f.x), cz = rndI(f.z), y = rndI(f.y)
    var dx, dz, r, yOff, id, k, ang, px, pz, x, z, yy
    // 상판 3중 고리 (반 20)
    for (dx = -21; dx <= 21; dx++) for (dz = -21; dz <= 21; dz++) {
      r = Math.sqrt(dx * dx + dz * dz)
      if (r > 20) continue
      if (r > 17) id = ((Math.floor(Math.atan2(dz, dx) * 4) & 1)) ? 'cataclysm:polished_obsidian' : 'cataclysm:obsidian_bricks'
      else if (r > 8) id = (((Math.floor((dx + 30) / 2) + Math.floor((dz + 30) / 2)) & 1)) ? 'cataclysm:purpur_tiles' : 'cataclysm:void_purpur_tiles'
      else id = ((dx + dz) & 1) ? 'cataclysm:polished_end_stone' : 'minecraft:end_stone_bricks'
      placeL(cx + dx, y, cz + dz, id)
    }
    // 가장자리 등불 8개
    for (k = 0; k < 8; k++) {
      ang = (k * 45) * 0.017453
      if (k === 4) continue // 서쪽 빛의 다리 진입
      px = cx + Math.cos(ang) * 18.5; pz = cz + Math.sin(ang) * 18.5
      placeL(rndI(px), y, rndI(pz), 'cataclysm:polished_obsidian')
      placeL(rndI(px), y + 1, rndI(pz), 'cataclysm:void_lantern_block')
      placeL(rndI(px), y + 2, rndI(pz), 'cataclysm:void_lantern_block')
    }
    // 단 (r<=7 y+1, r<=5 y+2, r<=3 y+3)
    for (dx = -7; dx <= 7; dx++) for (dz = -7; dz <= 7; dz++) {
      r = Math.sqrt(dx * dx + dz * dz)
      if (r > 7) continue
      if (r > 5) placeL(cx + dx, y + 1, cz + dz, 'cataclysm:polished_end_stone')
      else if (r > 3) placeL(cx + dx, y + 2, cz + dz, ((dx + dz) & 1) ? 'cataclysm:chiseled_end_stone_bricks' : 'cataclysm:polished_end_stone')
      else placeL(cx + dx, y + 3, cz + dz, ((dx + dz) & 1) ? 'cataclysm:purpur_tiles' : 'cataclysm:polished_obsidian')
    }
    placeL(cx, y + 4, cz, 'cataclysm:altar_of_void')
    // 둘레 4기둥 (반 12) + 아메지스트 · 공허 등불
    for (k = 0; k < 4; k++) {
      ang = (45 + 90 * k) * 0.017453
      px = cx + Math.cos(ang) * 12; pz = cz + Math.sin(ang) * 12
      x = rndI(px); z = rndI(pz)
      for (yy = 1; yy <= 7; yy++) placeL(x, y + yy, z, (yy % 3 === 0) ? 'cataclysm:purpur_tile_pillar' : 'cataclysm:obsidian_pillar')
      placeL(x, y + 8, z, 'minecraft:amethyst_block')
      placeL(x, y + 9, z, 'cataclysm:void_lantern_block')
    }
    // 아메지스트 결정 군락 (반 15 사선)
    for (k = 0; k < 8; k++) {
      ang = (22.5 + 45 * k) * 0.017453
      px = cx + Math.cos(ang) * 15.2; pz = cz + Math.sin(ang) * 15.2
      x = rndI(px); z = rndI(pz)
      if (Math.abs(z - cz) < 4 && x < cx) continue
      placeL(x, y + 1, z, (k % 2 === 0) ? 'minecraft:amethyst_block' : 'biomesoplenty:rose_quartz_block')
      placeL(x, y + 2, z, (k % 2 === 0) ? 'minecraft:amethyst_cluster' : 'biomesoplenty:rose_quartz_cluster')
    }
    // 아래로 이어진 부유 암반 (역피라미드)
    var radii = [19.2, 16, 13, 10, 7, 4, 2]
    for (k = 0; k < radii.length; k++) {
      for (dx = -20; dx <= 20; dx++) for (dz = -20; dz <= 20; dz++) {
        if (dx * dx + dz * dz > radii[k] * radii[k]) continue
        id = (k < 2) ? 'cataclysm:void_stone' : ((k % 2 === 0) ? 'minecraft:deepslate' : 'minecraft:obsidian')
        if (k >= 2 && h2(dx * 3 + k, dz * 5 - k, 441) < 0.12) id = 'cataclysm:void_crystal'
        placeL(cx + dx, y - 1 - k, cz + dz, id)
      }
    }
    // 아래로 매달린 수정
    var hang = [[5, 4], [-6, 2], [2, -7], [-3, -5], [8, -2]]
    for (k = 0; k < hang.length; k++) {
      x = cx + hang[k][0]; z = cz + hang[k][1]
      placeL(x, y - 8, z, 'minecraft:amethyst_block')
      placeL(x, y - 9, z, 'cataclysm:void_crystal')
      placeL(x, y - 10, z, 'minecraft:amethyst_block')
    }
    // 떠 있는 작은 부유 암석 4개 (빛의 다리 복도 피함)
    var isles = [[cx - 38, cz - 28, y - 5, 4.2], [cx + 36, cz - 26, y - 3, 5.0], [cx + 34, cz + 30, y - 4, 4.4], [cx - 34, cz + 30, y - 6, 3.8]]
    for (k = 0; k < isles.length; k++) {
      var ix = rndI(isles[k][0]), iz = rndI(isles[k][1]), iy = rndI(isles[k][2]), ir = isles[k][3]
      for (yy = 0; yy <= 2; yy++) {
        for (dx = -6; dx <= 6; dx++) for (dz = -6; dz <= 6; dz++) {
          if (dx * dx + dz * dz > ir * ir) continue
          placeL(ix + dx, iy - yy, iz + dz, (yy === 2) ? 'cataclysm:void_purpur_tiles' : ((yy === 1) ? 'minecraft:deepslate' : 'minecraft:obsidian'))
        }
      }
      placeL(ix, iy + 1, iz, 'cataclysm:void_lantern_block')
      placeL(ix, iy - 3, iz, 'cataclysm:void_crystal')
    }
  }

  function taskRoadLanterns() {
    var r, i, side, half, pts, arc, total, nextArc, ax, az, bx, bz, tx, tz, len, px, pz, lx, lz, hg, ry, zn, post, light
    for (r = 0; r < ROADS.length; r++) {
      var rd = ROADS[r]
      pts = rd.pts; half = rd.half
      arc = 0; nextArc = 11
      for (i = 0; i < pts.length - 1; i++) {
        ax = pts[i][0]; az = pts[i][1]; az = pts[i][1]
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
            if (I.inLandmark(lx, lz, 0)) {
              // 관문·랜드마크 자리는 랜턴을 따로 두므로 건너뜀
              continue
            }
            if (I.roadDistance(lx, lz) <= 0.6) continue
            hg = I.heightAt(lx, lz); ry = rndI(cy)
            if (Math.abs(hg - ry) > 2) continue
            if (!airAtL(lx, hg + 1, lz)) continue
            zn = I.zoneAt(lx, lz)
            if (zn === 6) { post = 'minecraft:stone_brick_wall'; light = 'minecraft:lantern' }
            else if (zn === 7) { post = 'minecraft:polished_blackstone_wall'; light = 'minecraft:soul_lantern' }
            else if (zn === 8) { post = 'cataclysm:obsidian_brick_wall'; light = 'cataclysm:void_lantern_block' }
            else { post = 'minecraft:red_sandstone_wall'; light = 'minecraft:lantern' }
            placeL(lx, hg + 1, lz, post)
            placeL(lx, hg + 2, lz, light)
          }
          nextArc += 24
        }
        arc += len
      }
    }
  }

  function taskPocketRims() {
    var i, p, a, k, px, pz, lx, lz, g, zn, post, light, angs, h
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
        if (zn === 6) { post = 'minecraft:stone_brick_wall'; light = 'minecraft:lantern' }
        else if (zn === 7) { post = 'minecraft:polished_blackstone_wall'; light = 'minecraft:soul_lantern' }
        else if (zn === 8) { post = 'cataclysm:obsidian_brick_wall'; light = 'cataclysm:void_lantern_block' }
        else { post = 'minecraft:red_sandstone_wall'; light = 'minecraft:lantern' }
        placeL(lx, g + 1, lz, post)
        placeL(lx, g + 2, lz, light)
      }
    }
  }

  // 시작의 섬 고대 폐허 부두 아치 (시작 섬 생성기와 독립 — 기존 월드에도 나중에 얹는다)
  //   v16 — 동쪽 부두 eastDock shore(544,148)→pier(554,158) 대각 잔교(동남 방향)에 맞춰 shore 안쪽 3칸(542,146)에
  //   잔교를 직각으로 가로지르는 회전 아치를 세운다.
  function starterDockDirs() {
    var ed = (W && W.STARTER && W.STARTER.eastDock) ? W.STARTER.eastDock : { shore: [544, 148], pier: [554, 158] }
    var sx = ed.shore[0], sz = ed.shore[1], px = ed.pier[0], pz = ed.pier[1]
    var vx = px - sx, vz = pz - sz
    var len = Math.sqrt(vx * vx + vz * vz)
    if (len < 0.001) len = 1
    var ux = vx / len, uz = vz / len
    return { sx: sx, sz: sz, px: px, pz: pz, ux: ux, uz: uz, nx: -uz, nz: ux, len: len }
  }
  function starterArchCenter() {
    var d = starterDockDirs()
    return { x: Math.round(d.sx - d.ux * 3), z: Math.round(d.sz - d.uz * 3), nx: d.nx, nz: d.nz }
  }
  function buildStarterArch(level) {
    var c = starterArchCenter()
    var baseY = 65
    try { baseY = Math.floor(W.starterHeightAt(c.x, c.z)) } catch (e0) {}
    var wx = c.x, wz = c.z, y0 = baseY
    // 이미 지어져 있으면 skip
    if (rawBlockId(level, wx, y0 + 6, wz) === 'minecraft:chiseled_stone_bricks') return true
    var t, x, z, y
    // 들보 — 잔교 방향에 직각으로 가로 t=-4..4 (가운데 chiseled · 양끝 한 칸 위 mossy)
    for (t = -4; t <= 4; t++) {
      x = Math.round(wx + c.nx * t); z = Math.round(wz + c.nz * t)
      placeW(x, y0 + 6, z, (t === 0) ? 'minecraft:chiseled_stone_bricks' : ((t % 2 === 0) ? 'minecraft:stone_bricks' : 'minecraft:mossy_stone_bricks'))
      if (t === -4 || t === 4) placeW(x, y0 + 7, z, 'minecraft:mossy_stone_bricks')
    }
    // 기둥 2개 (가로 ±3)
    var ks = [-3, 3]
    for (var k = 0; k < 2; k++) {
      x = Math.round(wx + c.nx * ks[k]); z = Math.round(wz + c.nz * ks[k])
      for (y = 1; y <= 5; y++) {
        placeW(x, y0 + y, z, (y === 5) ? 'minecraft:chiseled_stone_bricks' : ((y === 3) ? 'minecraft:mossy_stone_bricks' : 'minecraft:stone_bricks'))
      }
      // 기존 광장 바닥 밑 보강
      placeW(x, y0, z, 'minecraft:polished_deepslate')
    }
    placeW(wx, y0 + 5, wz, 'minecraft:lantern[hanging=true]')
    return true
  }

  function ensureStarterArch(server, level) {
    if (!server || !level) return false
    try {
      if (String(server.persistentData.getString(W.STARTER_BUILT_KEY) || '') !== '1') return false
    } catch (eB) { return false }
    var prevLevel = levelRef
    var prevPlaced = PLACED
    levelRef = level
    buildStarterArch(level)
    levelRef = prevLevel
    try { server.persistentData.putString(ARCH_KEY, '1') } catch (eC) {}
    var added = PLACED - prevPlaced
    if (added > 0) PLACED = prevPlaced
    return true
  }
  // ════════════════════════════════════════════════════════════════
  //  산개 장식 · 지표 식물
  // ════════════════════════════════════════════════════════════════
  var SCATTER_ENTRIES = [
    { zone: 5, kind: 'cactus', count: 110, spacing: 6.0, clear: 4.5, slope: 0.55 },
    { zone: 5, kind: 'desert_boulder', count: 60, spacing: 7.5, clear: 5.0, slope: 0.65 },
    { zone: 6, kind: 'fir', count: 230, spacing: 8.5, clear: 8.5, slope: 0.62 },
    { zone: 6, kind: 'pine', count: 60, spacing: 8.0, clear: 8.5, slope: 0.62 },
    { zone: 6, kind: 'ice_spike', count: 32, spacing: 10.0, clear: 5.5, slope: 0.7 },
    { zone: 7, kind: 'ash_tree', count: 115, spacing: 8.0, clear: 8.0, slope: 0.62 },
    { zone: 7, kind: 'ash_boulder', count: 60, spacing: 8.0, clear: 5.0, slope: 0.75 },
    { zone: 7, kind: 'brim_crystal', count: 90, spacing: 6.5, clear: 4.0, slope: 0.7 },
    { zone: 8, kind: 'amethyst', count: 95, spacing: 7.5, clear: 4.5, slope: 0.72 },
    { zone: 8, kind: 'void_spike', count: 55, spacing: 8.0, clear: 4.5, slope: 0.72 },
    { zone: 8, kind: 'obsidian_ruin', count: 30, spacing: 12.0, clear: 5.5, slope: 0.6 }
  ]
  var PLANT_ENTRIES = [
    { zone: 5, kind: 'desert_grass', count: 240 },
    { zone: 5, kind: 'dune_grass', count: 200 },
    { zone: 5, kind: 'dead_bush', count: 100 },
    { zone: 5, kind: 'tiny_cactus', count: 60 },
    { zone: 6, kind: 'icy_iris', count: 110 },
    { zone: 6, kind: 'tundra_shrub', count: 170 },
    { zone: 6, kind: 'dead_grass', count: 80 },
    { zone: 7, kind: 'dead_grass', count: 110 },
    { zone: 7, kind: 'brimstone_bud', count: 70 },
    { zone: 8, kind: 'glowflower', count: 80 },
    { zone: 8, kind: 'enderphyte', count: 65 },
    { zone: 8, kind: 'endbloom', count: 55 },
    { zone: 8, kind: 'glowing_moss_carpet', count: 140 },
    { zone: 8, kind: 'small_rose_quartz_bud', count: 70 }
  ]

  var PLANT_IDS = {
    desert_grass: 'biomesoplenty:desert_grass', dune_grass: 'biomesoplenty:dune_grass', dead_bush: 'minecraft:dead_bush',
    tiny_cactus: 'biomesoplenty:tiny_cactus', icy_iris: 'biomesoplenty:icy_iris', tundra_shrub: 'biomesoplenty:tundra_shrub',
    dead_grass: 'biomesoplenty:dead_grass', brimstone_bud: 'biomesoplenty:brimstone_bud', glowflower: 'biomesoplenty:glowflower',
    enderphyte: 'biomesoplenty:enderphyte', endbloom: 'biomesoplenty:endbloom', glowing_moss_carpet: 'biomesoplenty:glowing_moss_carpet',
    small_rose_quartz_bud: 'biomesoplenty:small_rose_quartz_bud'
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
    if (kind === 'cactus') buildCactus(x, z, h, salt)
    else if (kind === 'desert_boulder') buildBoulder(x, z, h, salt, ['minecraft:red_sandstone', 'biomesoplenty:orange_sandstone', 'minecraft:terracotta', 'minecraft:red_terracotta'])
    else if (kind === 'fir') buildFir(x, z, h, salt)
    else if (kind === 'pine') buildPine(x, z, h, salt)
    else if (kind === 'ice_spike') buildIceSpike(x, z, h, salt)
    else if (kind === 'ash_tree') buildAshTree(x, z, h, salt)
    else if (kind === 'ash_boulder') buildBoulder(x, z, h, salt, ['minecraft:basalt', 'minecraft:blackstone', 'minecraft:polished_blackstone', 'biomesoplenty:black_sandstone'])
    else if (kind === 'brim_crystal') buildBrimCluster(x, z, h, salt)
    else if (kind === 'amethyst') buildAmethyst(x, z, h, salt)
    else if (kind === 'void_spike') buildVoidSpike(x, z, h, salt)
    else if (kind === 'obsidian_ruin') buildObsidianRuin(x, z, h, salt)
  }

  function cellCenter(idx, out) {
    var row = Math.floor(idx / I.RX), col = idx % I.RX
    out[0] = I.BX0 + (col + 0.5) * I.CX
    out[1] = I.BZ0 + (row + 0.5) * I.CZ
  }

  function rngNext(job) {
    // LCG (결정적)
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
        if (e.kind === 'fir' || e.kind === 'pine' || e.kind === 'ash_tree') {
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
    'minecraft:red_sandstone': 1, 'biomesoplenty:orange_sandstone': 1, 'minecraft:smooth_red_sandstone': 1,
    'minecraft:polished_andesite': 1, 'minecraft:packed_ice': 1, 'minecraft:stone_bricks': 1,
    'minecraft:blackstone': 1, 'minecraft:basalt': 1, 'minecraft:polished_blackstone_bricks': 1,
    'minecraft:polished_deepslate': 1, 'minecraft:deepslate_tiles': 1, 'cataclysm:obsidian_bricks': 1
  }
  var ICE_SET = { 'minecraft:blue_ice': 1, 'minecraft:packed_ice': 1, 'minecraft:ice': 1 }
  var BRIDGE_SET = { 'minecraft:pearlescent_froglight': 1, 'cataclysm:purpur_tiles': 1, 'cataclysm:void_purpur_tiles': 1, 'cataclysm:void_lantern_block': 1, 'cataclysm:polished_obsidian': 1 }

  function rrpgI2Checks(level) {
    var checks = []
    var i, g, p, x, z, y, q, pts, mid, rr
    function add(n, lx, ly, lz, want, any) { checks.push({ n: n, x: lx + OX, y: ly, z: lz + OZ, want: want, any: any }) }
    // 관문 3곳 (beamY = y + 10)
    for (i = 0; i < GATES.length; i++) {
      g = GATES[i]
      var wantGate = (i === 0) ? 'minecraft:stone_bricks' : ((i === 1) ? 'minecraft:polished_blackstone_bricks' : 'cataclysm:obsidian_bricks')
      add('gate' + g.id, g.x, Math.round(g.y) + 10, g.z, wantGate)
    }
    // 모래 관문 아치 키스톤 · 잔교 끝
    q = LM.sandGate
    add('sandgate_arch', rndI(q.arch.x), rndI(q.y) + 8, rndI(q.arch.z), 'minecraft:chiseled_stone_bricks')
    add('sandgate_pier', rndI(q.pierEnd[0]), rndI(q.y), rndI(q.z), 'minecraft:spruce_planks')
    // 사구 신전
    q = LM.sandTemple
    add('temple_cap', rndI(q.x), rndI(q.y) + 17, rndI(q.z), 'minecraft:gold_block')
    add('temple_altar', rndI(q.x), rndI(q.y) + 3, rndI(q.z), 'cataclysm:altar_of_amethyst')
    add('temple_gate', rndI(q.x), rndI(q.y) + 7, rndI(q.z) + 16, 'biomesoplenty:chiseled_orange_sandstone')
    // 오아시스 · 빙호 · 빙하 · 용암 · 온천
    var o = LM.oasis
    add('oasis_water', rndI(o.x), rndI(o.y), rndI(o.z), 'minecraft:water')
    var fr = LM.frozenLake
    add('frozen_lake', rndI(fr.x), rndI(fr.y), rndI(fr.z), '', ['minecraft:blue_ice', 'minecraft:packed_ice', 'minecraft:ice'])
    var gl = I.PACK.glacier.pts
    mid = gl[Math.floor(gl.length / 2)]
    add('glacier_mid', rndI(mid[0]), rndI(mid[2]), rndI(mid[1]), '', ['minecraft:blue_ice', 'minecraft:packed_ice'])
    var lv = I.PACK.lava.pts
    mid = lv[Math.floor(lv.length / 2)]
    add('lava_river', rndI(mid[0]), rndI(mid[2]), rndI(mid[1]), 'minecraft:lava')
    add('lava_crater', rndI(LM.volcano.x), rndI(LM.volcano.craterY), rndI(LM.volcano.z), 'minecraft:lava')
    var hs0 = LM.hotSprings[0]
    add('hotspring', rndI(hs0.x), rndI(hs0.y), rndI(hs0.z), 'minecraft:water')
    // 서리 감옥 · 잿불 제단 · 잿불 부두
    q = LM.frostPrison
    add('frost_altar', rndI(q.x), rndI(q.y) + 4, rndI(q.z), 'minecraft:soul_lantern')
    add('frost_floor', rndI(q.x) + 2, rndI(q.y), rndI(q.z) + 2, '', ['cataclysm:frosted_stone_bricks', 'minecraft:stone_bricks'])
    q = LM.ashAltar
    add('ash_altar', rndI(q.x), rndI(q.y) + 3, rndI(q.z), 'cataclysm:altar_of_fire')
    q = LM.ashDock
    add('ashdock_pier', rndI(q.pierEnd[0]), rndI(q.y), rndI(q.pierEnd[1]), 'minecraft:spruce_planks')
    add('ashdock_anvil', rndI(q.x) + 8, rndI(q.y) + 2, rndI(q.z), 'cataclysm:mechanical_fusion_anvil')
    add('ashdock_arch', rndI(q.x), rndI(q.y) + 8, rndI(q.arch.z), 'cataclysm:chiseled_obsidian_bricks')
    // 심연 성채 첨탑 · 옥좌 · 빛의 다리 · 부유 제단
    q = LM.citadel
    var sp0 = q.spires[0]
    add('citadel_spire', Math.floor(sp0[0]), rndI(q.y) + 29, Math.floor(sp0[1]), 'cataclysm:void_lantern_block')
    add('citadel_wall', rndI(q.x) + 12, rndI(q.y) + 5, rndI(q.z) + 12, '', ['minecraft:deepslate_tiles', 'cataclysm:obsidian_bricks', 'cataclysm:void_purpur_tiles'])
    add('citadel_throne', rndI(q.x - KEEP_UX * 2), rndI(q.y) + 4 + 6, rndI(q.z - KEEP_UZ * 2), 'minecraft:crying_obsidian')
    add('citadel_crown', rndI(q.x - KEEP_UX * 2), rndI(q.y) + 4 + 8, rndI(q.z - KEEP_UZ * 2), 'cataclysm:void_lantern_block')
    var lb = LM.lightBridge.pts
    mid = lb[Math.floor(lb.length / 2)]
    add('light_bridge', rndI(mid[0]), rndI(mid[2]), rndI(mid[1]), '', ['minecraft:pearlescent_froglight', 'cataclysm:purpur_tiles', 'cataclysm:void_purpur_tiles', 'cataclysm:void_lantern_block'])
    q = LM.floating
    add('floating_altar', rndI(q.x), rndI(q.y) + 4, rndI(q.z), 'cataclysm:altar_of_void')
    // 사냥터 공터 H1~H14 14곳 — 중심 지면이 비어 있지 않음
    for (i = 0; i < POCKETS.length; i++) {
      p = POCKETS[i]
      add('pocket' + p.id, rndI(p.x), rndI(p.y), rndI(p.z), '', ['__ground__'])
    }
    // 도로 표본 (각 도로 3~6곳)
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

  function rrpgI2VerifyBuild(level) {
    var checks = rrpgI2Checks(level)
    var fails = []
    for (var i = 0; i < checks.length; i++) {
      var c = checks[i]
      var id = rawBlockId(level, c.x, c.y, c.z)
      var ok = false
      if (c.n === 'light_bridge') {
        // 빛의 다리는 0.25칸 프로파일 반올림 때문에 ±1칸 흔들릴 수 있다 — 위아래 2칸까지 확인
        var okB = false
        for (var dyB = -2; dyB <= 2; dyB++) {
          var idB = rawBlockId(level, c.x, c.y + dyB, c.z)
          if (BRIDGE_SET[idB]) { okB = true; break }
        }
        if (okB) continue
      }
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
      ['gates', taskGates],
      ['sand_gate', taskSandGate],
      ['sand_temple', taskSandTemple],
      ['oasis', taskOasis],
      ['frost_prison', taskFrostPrison],
      ['ash_altar', taskAshAltar],
      ['ash_dock', taskAshDock],
      ['citadel_spires', taskCitadelSpires],
      ['citadel_keep', taskCitadelKeep],
      ['light_bridge', taskLightBridge],
      ['floating_altar', taskFloatingAltar],
      ['road_lanterns', taskRoadLanterns],
      ['pocket_rims', taskPocketRims]
    ]
  }

  function buildZCells() {
    var zc = { 5: [], 6: [], 7: [], 8: [] }
    var n = I.RX * I.RZ
    var gz = I.GRID.zone
    for (var i = 0; i < n; i++) {
      var z = gz[i]
      if (z >= 5 && z <= 8) zc[z].push(i)
    }
    return zc
  }

  function buildClearCmds() {
    var cmds = []
    var x, z, y, y2
    // 128×128×2 = 32,768 블록 (fill 한도) — 최저 지형(y 59) 아래부터 구조물 최고층(132)까지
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

  function i2Cmd(server, cmd) {
    try { server.runCommandSilent('execute in ' + DIM + ' run ' + cmd) } catch (e) { ERRORS++; try { console.error('[RRPG2] 명령 실패: ' + cmd + ' / ' + e) } catch (e2) {} }
  }

  function i2ForceloadBox(server, add) {
    var tag = add ? 'add' : 'remove'
    var cx0 = Math.floor(FL_X0 / 16), cx1 = Math.floor(FL_X1 / 16)
    var cz0 = Math.floor(FL_Z0 / 16), cz1 = Math.floor(FL_Z1 / 16)
    var maxSide = 15
    var cx, cz, cxe, cze
    for (cx = cx0; cx <= cx1; cx += maxSide) {
      cxe = Math.min(cx1, cx + maxSide - 1)
      for (cz = cz0; cz <= cz1; cz += maxSide) {
        cze = Math.min(cz1, cz + maxSide - 1)
        i2Cmd(server, 'forceload ' + tag + ' ' + (cx * 16) + ' ' + (cz * 16) + ' ' + (cxe * 16 + 15) + ' ' + (cze * 16 + 15))
      }
    }
  }

  function i2TelPlayer(p, server, x, y, z, yaw) {
    var name = '@p'
    try { if (typeof p.username === 'string' && p.username) name = p.username } catch (e0) {}
    try { if (name === '@p' && typeof p.getUsername === 'function') name = String(p.getUsername()) } catch (e1) {}
    try { server.runCommandSilent('execute in ' + DIM + ' run tp ' + name + ' ' + x + ' ' + y + ' ' + z + ' ' + yaw + ' 0') ; return true } catch (e2) { return false }
  }
  function i2Tell(p, txt) { try { if (p && typeof p.tell === 'function') p.tell(String(txt)) } catch (e0) {} }
  // 2026-12-29 형락님 승인 수정([5곳도 같이 수정]):
  //   서버의 Player.playSound(...)는 내부적으로 level.playSound(except=this, ...)라 본인에게는 안 들리고
  //   주변 사람에게만 들린다 → 본인 전용 playNotifySound로만 재생한다(다른 사람에게는 들리지 않음).
  var I2_SND_EV_CLS = null, I2_SND_SRC_CLS = null, I2_SND_RL_CLS = null
  function i2SoundEventOf(id) {
    try {
      if (!I2_SND_EV_CLS) I2_SND_EV_CLS = Java.loadClass('net.minecraft.sounds.SoundEvent')
      if (!I2_SND_RL_CLS) I2_SND_RL_CLS = Java.loadClass('net.minecraft.resources.ResourceLocation')
      return I2_SND_EV_CLS.createVariableRangeEvent(I2_SND_RL_CLS.parse(String(id)))
    } catch (e0) { return null }
  }
  function i2Sound(p, id) {
    try {
      if (!p || typeof p.playNotifySound !== 'function') return false
      if (!I2_SND_SRC_CLS) I2_SND_SRC_CLS = Java.loadClass('net.minecraft.sounds.SoundSource')
      var ev = i2SoundEventOf(id)
      if (ev !== null) { p.playNotifySound(ev, I2_SND_SRC_CLS.PLAYERS, 0.8, 1.0); return true }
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
      try { console.info('[RRPG2] 구 섬 정리(RRPG구섬정리)가 끝난 뒤 잿빛 왕관 재건축을 시작합니다.') } catch (eW) {}
      return false
    }
    markClearIfLegacy(server)
    var level = null
    try { level = server.getLevel(DIM) } catch (eL) { level = null }
    if (!level) {
      try { console.error('[RRPG2] kubejs:rrpg 레벨을 찾지 못해 잿빛 왕관 생성을 시작하지 못했습니다.') } catch (eE) {}
      return false
    }
    if (force) {
      // 강제 재생성: 완료 표식 내리고 전체 clear 재건축으로 표시
      try { server.persistentData.putString(BUILD_KEY, '0') } catch (eF0) {}
      try { server.persistentData.putString(CLEAR_KEY, '1') } catch (eF1) {}
    }
    var testMode = false
    try { testMode = !!(typeof global !== 'undefined' && global && global.__RRPG_I2_TEST) } catch (eT) {}
    var clearReq = !!force || clearPendingOf(server)
    if (LK && !LK.acquire('island2', '2섬(잿빛 왕관)')) return false
    var job = {
      server: server, level: level, force: !!force, cleared: clearReq, stage: 'init', startedAt: Date.now(),
      forceloadOn: false, tasks: buildTasksList(), taskIdx: 0,
      clearCmds: clearReq ? buildClearCmds() : [], clearIdx: 0,
      ti: 0, tj: 0, terrainCellsDone: 0,
      zcells: null, used: [], rng: 20261228,
      scatter: { ei: 0, placed: 0, attempts: 0, totalPlaced: 0 },
      plants: { ei: 0, placed: 0, attempts: 0, totalPlaced: 0 },
      placedStart: PLACED, testMode: testMode, progress: 0, lastLogPct: -1,
      failure: null, verified: null
    }
    JOB = job
    levelRef = level
    PLACED = 0
    ERRORS = 0
    try { console.info('[RRPG2] 잿빛 왕관(2번째 섬) 생성 작업 시작 — ' + (force ? '강제 재생성' : (clearReq ? 'v3 전체 clear 재건축' : '신규')) + ' · 중심 ' + OX + ',' + OZ + ' · forceload ' + FL_X0 + '..' + FL_X1 + ' / ' + FL_Z0 + '..' + FL_Z1 + ' · 예산 ' + TICK_BUDGET_MS + 'ms/' + MAX_OPS + '블록') } catch (eLog) {}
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
          i2ForceloadBox(job.server, true)
          job.stage = job.clearCmds.length > 0 ? 'clear' : 'terrain'
        } else if (st === 'clear') {
          var nclear = 0
          while (job.clearIdx < job.clearCmds.length) {
            i2Cmd(job.server, job.clearCmds[job.clearIdx++])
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
            var t0 = Date.now()
            job.tasks[job.taskIdx][1]()
            job.taskIdx++
            if (Date.now() >= deadline && (PLACED - startPlaced) >= maxOps) break
            if (job.testMode) continue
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
        try { console.info('[RRPG2] 잿빛 왕관 생성 ' + job.progress + '% — ' + job.stage + ' · 배치 ' + PLACED + ' · 오류 ' + ERRORS) } catch (eLog2) {}
      }
    } catch (eTick) {
      try { console.error('[RRPG2] 생성 틱 오류 (' + job.stage + '): ' + eTick) } catch (eLog3) {}
      job.failure = String(eTick)
      // 오류가 나도 forceload 해제
      try { if (job.forceloadOn) i2ForceloadBox(job.server, false) } catch (eFL) {}
      job.forceloadOn = false
      JOB = null
      var lkE = buildLock()
      if (lkE) lkE.release('island2', 'error')
    }
  }

  function cancelBuild() {
    if (!JOB) return false
    var job = JOB
    try { if (job.forceloadOn) i2ForceloadBox(job.server, false) } catch (eFL) {}
    job.forceloadOn = false
    JOB = null
    var lk = buildLock()
    if (lk) lk.release('island2', 'cancelled')
    try { console.info('[RRPG2] 사용자 취소 — ' + job.stage + ' ' + job.progress + '% 에서 중단 · forceload 해제') } catch (eL) {}
    return true
  }

  function terrainTick(job, deadline, startPlaced, maxOps) {
    var lx, lz, x0, x1, z0, z1, zc
    var RXc = I.RX, RZc = I.RZ
    var gz = I.GRID.zone
    while (job.tj < RZc) {
      zc = gz[job.tj * RXc + job.ti]
      // 이 셀이나 4이웃에 육지가 있으면 스캔 (해안 슬리버 보완)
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
    var vr = rrpgI2VerifyBuild(job.level)
    job.verified = vr
    if (job.forceloadOn) i2ForceloadBox(job.server, false)
    job.forceloadOn = false
    var good = vr.ok && ERRORS === 0
    if (good) {
      try { job.server.persistentData.putString(BUILD_KEY, '1') } catch (eS) {}
      try { job.server.persistentData.putString(CLEAR_KEY, '0') } catch (eS3) {}
      try { job.server.persistentData.putString(ARCH_KEY, '0') } catch (eS2) {}
      SRV._i2Summary = { scatter: job.scatter.totalPlaced, plants: job.plants.totalPlaced, tasks: job.taskIdx, placed: PLACED, errors: ERRORS,
                         verified: vr.ok, checkTotal: vr.total, seconds: Math.round((Date.now() - job.startedAt) / 1000) }
      try { console.info('[RRPG2] 잿빛 왕관 생성 완료 — 검증 ' + vr.total + '/' + vr.total + ' · 배치 ' + PLACED + '블록 · 산개 ' + job.scatter.totalPlaced + ' · 식물 ' + job.plants.totalPlaced + ' · 사냥터 ' + POCKETS.length + ' · 도로 ' + ROADS.length + ' · ' + Math.round((Date.now() - job.startedAt) / 1000) + '초') } catch (eL) {}
      // 시작의 섬 부두 아치도 곧바로
      try { ensureStarterArch(job.server, job.level) } catch (eA) {}
    } else {
      try {
        console.error('[RRPG2] 잿빛 왕관 생성 검증 실패 — 검증 ' + vr.ok + ' · 실패 ' + vr.fails.length + ' · 배치 오류 ' + ERRORS)
        for (var i = 0; i < vr.fails.length && i < 12; i++) {
          var f = vr.fails[i]
          console.error('[RRPG2]  실패 ' + f.n + ' (' + f.x + ',' + f.y + ',' + f.z + ') 기대=' + f.want + ' 실제=' + f.got)
        }
      } catch (eE) {}
    }
    job.stage = 'done'
    JOB = null
    var lkF = buildLock()
    if (lkF) lkF.release('island2', good ? 'done' : 'verify_fail')
  }

  // ════════════════════════════════════════════════════════════════
  //  부두 아치 상호 텔레포트
  // ════════════════════════════════════════════════════════════════
  var SAND_ARCH_GX = 0, SAND_ARCH_GY = 69, SAND_ARCH_GZ = 0
  ;(function () {
    if (LM.sandGate && LM.sandGate.arch) {
      SAND_ARCH_GX = rndI(LM.sandGate.arch.x) + OX
      SAND_ARCH_GY = rndI(LM.sandGate.y) + 8
      SAND_ARCH_GZ = rndI(LM.sandGate.arch.z) + OZ
    }
  })()
  var STARTER_ARCH_GX = 542, STARTER_ARCH_GY = 70, STARTER_ARCH_GZ = 146
  function updateStarterArchY() {
    try {
      var ac = starterArchCenter()
      STARTER_ARCH_GX = ac.x; STARTER_ARCH_GZ = ac.z
      STARTER_ARCH_GY = Math.floor(W.starterHeightAt(ac.x, ac.z)) + 6
    } catch (e0) {}
  }

  function isIsland2Built(server) {
    try {
      if (JOB) return false
      if (!server) return false
      return String(server.persistentData.getString(BUILD_KEY) || '') === '1'
    } catch (e0) { return false }
  }
  function rrpgI2HandleClick(event) {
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
    var d2 = 0, nearSand = false, nearStarter = false
    // 잿빛 왕관 모래 관문 아치 — 월드 좌표 기준
    d2 = (bx - SAND_ARCH_GX) * (bx - SAND_ARCH_GX) + (bz - SAND_ARCH_GZ) * (bz - SAND_ARCH_GZ) + (by - SAND_ARCH_GY) * (by - SAND_ARCH_GY)
    if (d2 <= 49) nearSand = true
    // 시작의 섬 고대 폐허 부두 아치
    updateStarterArchY()
    d2 = (bx - STARTER_ARCH_GX) * (bx - STARTER_ARCH_GX) + (bz - STARTER_ARCH_GZ) * (bz - STARTER_ARCH_GZ) + (by - STARTER_ARCH_GY) * (by - STARTER_ARCH_GY)
    if (d2 <= 49) nearStarter = true
    if (!nearSand && !nearStarter) return false
    // 요람 왕복
    if (nearSand) {
      if (!isIsland2Built(server) && !JOB) { i2Tell(p, '잿빛 왕관 섬이 아직 지어지지 않았습니다.'); return false }
      if (JOB) { i2Tell(p, '잿빛 왕관 섬을 만드는 중입니다 (' + JOB.progress + '%) — 조금 뒤에 다시 시도해 주세요.'); return false }
      // 시작의 섬 고대 폐허 부두 잔교 위로 (v16 — shore(544,148)→pier(554,158) 대각 잔교 중간 · 동남 방향)
      var sy = 65, lx = 548.5, lz = 152.5
      try {
        var dd = starterDockDirs()
        var mt = Math.min(dd.len, 5.5)
        lx = Math.round(dd.sx + dd.ux * mt) + 0.5
        lz = Math.round(dd.sz + dd.uz * mt) + 0.5
        sy = Math.floor(W.starterHeightAt(dd.sx, dd.sz)) + 1
      } catch (e7) {}
      i2TelPlayer(p, server, lx, sy, lz, -45)
      i2Sound(p, 'minecraft:block.end_portal_frame.fill')
      i2Tell(p, '고대 폐허 부두로 이동했습니다.')
      return true
    }
    if (nearStarter) {
      try {
        if (String(server.persistentData.getString(W.STARTER_BUILT_KEY) || '') !== '1' && JOB && JOB.tasks.length && false) {}
      } catch (e8) {}
      if (!isIsland2Built(server)) {
        i2Tell(p, JOB ? ('잿빛 왕관 섬을 만드는 중입니다 (' + JOB.progress + '%) — 조금 뒤에 다시 시도해 주세요.') : '잿빛 왕관 섬이 아직 지어지지 않았습니다.')
        return false
      }
      var dy = SAND_ARCH_GY - 7
      try { dy = I.heightAt(rndI(LM.sandGate.x), rndI(LM.sandGate.z)) } catch (e9) {}
      i2TelPlayer(p, server, OX + LM.sandGate.x + 3.5, dy + 1, OZ + LM.sandGate.z + 0.5, -90)
      i2Sound(p, 'minecraft:block.end_portal_frame.fill')
      i2Tell(p, '잿빛 왕관 · 모래 관문으로 이동했습니다.')
      return true
    }
    return false
  }

  // ════════════════════════════════════════════════════════════════
  //  외부 브리지 · 상태
  // ════════════════════════════════════════════════════════════════
  SRV.isIsland2Built = function (server) { return isIsland2Built(server) }
  SRV.ensureIsland2 = function (server, force) {
    if (!server) return false
    if (isIsland2Built(server) && !force) return true
    if (JOB) return false
    // 2026-12-29 형락님: 자동 생성 OFF — force 없는 호출은 시작하지 않는다(수동: /rrpg 2섬 재생성)
    if (!force) return false
    return startBuild(server, true)
  }
  SRV.island2Cancel = function () { return cancelBuild() }
  SRV.island2Progress = function () {
    return {
      running: !!JOB, stage: JOB ? JOB.stage : 'idle', pct: JOB ? JOB.progress : (isIsland2Built(SRV._lastServer || null) ? 100 : 0),
      placed: PLACED, errors: ERRORS,
      scatter: JOB ? JOB.scatter.totalPlaced : 0, plants: JOB ? JOB.plants.totalPlaced : 0,
      terrainCells: JOB ? JOB.terrainCellsDone : 0,
      taskIdx: JOB ? JOB.taskIdx : 0, taskCount: JOB ? JOB.tasks.length : 0,
      failure: JOB ? JOB.failure : null
    }
  }
  SRV.island2Checks = function (level) {
    return rrpgI2VerifyBuild(level || (JOB ? JOB.level : (SRV._lastLevel || null)))
  }
  SRV.island2CheckList = function () { return rrpgI2Checks(null) }
  SRV.island2JobRef = function () { return JOB }
  SRV.island2TestTick = function (server) { tickBuild(server) }
  SRV.island2Start = function (server, force) { return startBuild(server, force) }
  SRV.island2Constants = function () {
    return { OX: OX, OZ: OZ, TX0: TX0, TX1: TX1, TZ0: TZ0, TZ1: TZ1, FL_X0: FL_X0, FL_X1: FL_X1, FL_Z0: FL_Z0, FL_Z1: FL_Z1,
             sandArch: [SAND_ARCH_GX, SAND_ARCH_GY, SAND_ARCH_GZ], starterArch: [STARTER_ARCH_GX, STARTER_ARCH_GY, STARTER_ARCH_GZ],
             totalScatter: TOTAL_SCATTER, totalPlants: TOTAL_PLANTS }
  }
  SRV.island2HandleClick = rrpgI2HandleClick
  SRV.island2StarterArch = function (server, level) { return ensureStarterArch(server, level) }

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
        try { console.info('[RRPG2] 잿빛 왕관(2번째 섬) 이미 생성됨 (건너뜀)') } catch (e0) {}
        if (lvl) ensureStarterArch(server, lvl)
      } else {
        markClearIfLegacy(server)
        // 2026-12-29 형락님: 서버 부팅 시 자동 생성 OFF — OP 수동 명령(/rrpg 2섬 재생성)으로만 시작한다.
        try { console.info('[RRPG2] 잿빛 왕관 미생성 — 자동 시작 안 함 (수동: /rrpg 2섬 재생성)') } catch (eWait) {}
      }
    } catch (eLoaded) {
      try { console.error('[RRPG2] loaded 오류: ' + eLoaded) } catch (e1) {}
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
      } else if (server) {
        // 2026-12-29 형락님: 자동 시작 OFF — /rrpg 2섬 재생성 (OP) 로만 시작한다.
        if (isIsland2Built(server) && (Date.now() - lastLog) > 30000) {
          lastLog = Date.now()
          // ② 시작의 섬이 나중에 지어졌을 때 부두 아치를 한 번 얹는다
          try {
            if (String(server.persistentData.getString(W.STARTER_BUILT_KEY) || '') === '1' &&
                String(server.persistentData.getString(ARCH_KEY) || '0') !== '1') {
              var lvl = server.getLevel(DIM)
              if (lvl) ensureStarterArch(server, lvl)
            }
          } catch (eA2) {}
        }
      }
    } catch (eTick) {
      try { console.error('[RRPG2] tick 오류: ' + eTick) } catch (e1) {}
    }
  })

  try {
    if (typeof BlockEvents !== 'undefined' && BlockEvents && typeof BlockEvents.rightClicked === 'function') {
      BlockEvents.rightClicked('minecraft:chiseled_stone_bricks', function (event) {
        var handled = false
        try { handled = rrpgI2HandleClick(event) } catch (eC) { handled = false }
        if (handled) event.cancel()
      })
    }
  } catch (eRegClick) {}

  ServerEvents.commandRegistry(function (event) {
    try {
      var C = event.commands
      event.register(C.literal('RRPG2재생성')
        .requires(function (source) { return source.hasPermission(2) })
        .executes(function (ctx) {
          var server = null
          try { server = ctx.source.server } catch (e0) {}
          if (!server) return 0
          if (JOB) { try { ctx.source.sendSuccess(Text.of('잿빛 왕관 생성이 이미 진행 중입니다 (' + JOB.progress + '%)'), false) } catch (e1) {} return 0 }
          if (!startBuild(server, true)) {
            try { ctx.source.sendSuccess(Text.of('구 섬 정리가 진행 중이거나 시작할 수 없습니다 — 끝난 뒤 다시 시도해 주세요.'), false) } catch (e2b) {}
            return 0
          }
          try { ctx.source.sendSuccess(Text.of('잿빛 왕관(2번째 섬) 재생성을 시작했습니다.'), false) } catch (e2) {}
          return 1
        }))
      event.register(C.literal('rrpg2재생성')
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
          try { ctx.source.sendSuccess(Text.of('잿빛 왕관(2번째 섬) 재생성을 시작했습니다.'), false) } catch (e2) {}
          return 1
        }))
    } catch (eCmd) {
      try { console.error('[RRPG2] commandRegistry 오류: ' + eCmd) } catch (e1) {}
    }
  })

  try { console.info('[RRPG2] 잿빛 왕관 생성기 v1 로드 완료 — 중심 (' + OX + ',' + OZ + ') · 구역 5~8 · 도로 ' + ROADS.length + ' · 사냥터 ' + POCKETS.length + ' · 관문 ' + GATES.length) } catch (eL2) {}
})()
