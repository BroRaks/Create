// kubejs/server_scripts/RRPG_OldIslandCleanup_Server_v1.js
// 🧹 RRPG 옛 좌표(1.5.66 이전) 잔존 2·3섬 블록 + 옛 균사체 포자 군주 아레나(1600,40) + 늪지 군주 입구 포탈/제단(500,38) + 옛 공허의 꽃 돔 제단(487,38 · v16) 정리 (/RRPG구섬정리)
//
// ── 왜 필요한가 ──────────────────────────────────────────────────
//   1.5.66(7d6bd14)에서 2·3섬의 실제 월드 좌표를 옮겼다.
//     · 2섬 「잿빛 왕관」     : (2850, 80)   → (3000, -650)
//     · 3섬 「침몰한 산호 도시」: (2850, 2350) → (2300, 1800)
//   기존 월드에 지어져 있던 옛 좌표 섬 블록은 삭제되지 않아, 새 섬과 겹치는 구간은 뒤섞이고
//   새 섬 바깥으로 삐져나온 옛 섬(특히 3섬)이 바다 위에 그대로 남아 두 개처럼 보였다.
//   이 스크립트가 옛 좌표 잔존물 "만" 1회 자동으로 air(원래 공허 바다)로 되돌린다.
//
// ── 안전 경계 ────────────────────────────────────────────────────
//   · 새 2·3섬이 쓰는 forceload 박스(새 섬 전체) · 시작의 섬(±640) · 안전구역 마을(-1000,540) 은
//     절대 건드리지 않는다(rect 빼기). 옛 박스와 새 섬 박스가 겹치는 구간은
//     새 섬 재건축(rrpg_built_i2_v3 / rrpg_built_i3_v3)의 전체 clear 가 깨끗이 지우고 다시 짓는다.
//   · 옛 균사체 포자 군주 아레나 — 2026-12-23 「균사체 심장부」 r24 가 있던 외해 (1600, 40)
//     (outerR 25.8 · forceload 1572..1628 / 12..68 · y 62..72). 지금 보스 아레나는
//     kubejs:rrpg_boss 차원 (0,64,0) 이라 이 자리에는 아무것도 새로 짓지 않는다.
//     남은 블록 + 엔티티(kill) + 옛 forceload 티켓까지 함께 정리한다.
//   · 틱 예산: 청크 16×16 타일 하나가 fill 명령 1개(≤ 16×16×93 = 23,808블록 ≤ 32,768).
//     한 틱에 최대 8개 · 30ms 예산 안에서만 실행 → 워치독 멈춤 없음.
//   · 완료 표식: server.persistentData 'rrpg_cleanup_old_i2i3_v1' = '1' (1회 자동 실행)
//   · 수동: /RRPG구섬정리 · /rrpg구섬정리 (OP 권한 2 · 강제 재실행)
//
// ※ 옛 좌표 박스는 옛 생성기가 실제로 forceload/clear 하던 박스와 같은 값이다.
//     옛 2섬: 중심 (2850, 80)   · local x -1010..974 · z -720..560  → world x 1840..3824 · z -640..640
//     옛 3섬: 중심 (2850, 2350) · local x  -866..878 · z -526..562  → world x 1984..3728 · z 1824..2912
//   (옛 생성기 RRPG_Island2/3_Server_v1.js 가 y 56..132 / 36..122 를 썼다 — 옛 데이터 기준 최저 y 59 / 39.)
// ※ Rhino 규칙: var 만 · 화살표 함수/템플릿/전개 금지 · global 새 키 대입 없음(SRV 속성만).
(function () {
  'use strict'
  var W = (typeof global !== 'undefined' && global && global.RRPGWorld) ? global.RRPGWorld : null
  if (!W) {
    try { console.error('[RRPG구섬정리] RRPGWorld 를 찾지 못해 건너뜁니다.') } catch (e0) {}
    return
  }
  var SRV = W.srv = W.srv || {}
  var TAG = '[RRPG구섬정리]'
  var DIM = W.DIM || 'kubejs:rrpg'
  var FLAG_KEY = 'rrpg_cleanup_old_i2i3_v1'
  var LEGACY_ISLAND_KEYS = ['rrpg_built_i2_v1', 'rrpg_built_i2_v2', 'rrpg_built_i3_v1', 'rrpg_built_i3_v2']
  var LEGACY_ARENA_KEYS = ['rrpg_boss_spore_arena_v1', 'rrpg_boss_spore_arena_v2']

  // 2026-12-29 형락님 "군주 지우고" — 늪지 균사체 포자 군주 입구 포탈/제단 (500,38) 잔존 블록 정리.
  //   · RRPG_Server_v1.js rrpgTaskBossPad 가 놓던 블록 반경 5.2 (x 495..505 · z 33..43) + 모서리 영혼랜턴 기둥(±4,±4 · 위 2칸).
  //     팔레트(deepslate_tiles · obsidian · crying_obsidian · amethyst_block · glowstone · chiseled_deepslate · soul_lantern · cobbled_deepslate)만
  //     `fill ... minecraft:air replace <블록>` 으로 골라 지운다 — 늪지 지형·물·도로는 건드리지 않는다.
  //   · 지금은 이 자리에 포탈을 만들지 않는다(RRPG_Server_v1.js rrpgTaskBossPad 비활성 · RpgBossSpore_Server_v1.js 입구 비활성).
  var SPORE_PAD_BOX = { x0: 493, x1: 507, z0: 31, z1: 45, y0: 45, y1: 95 }
  var SPORE_PAD_PALETTE = [
    'minecraft:deepslate_tiles', 'minecraft:obsidian', 'minecraft:crying_obsidian',
    'minecraft:amethyst_block', 'minecraft:glowstone', 'minecraft:chiseled_deepslate',
    'minecraft:soul_lantern', 'minecraft:cobbled_deepslate'
  ]

  // 2026-12-30 v16 — 보스 입구가 (443,-285)로 옮겨진 뒤 옛 자리 (487,38)의 공허의 꽃 뿌리·덩굴 돔 신전(v2) 잔재를 팔레트 replace 로만 정리.
  //   · 1섬 재생성(/rrpg 1섬 재생성 · fullClear)을 하지 않아도 옛 제단 자리만 골라 지울 수 있게 추가.
  //   · 지형·물·도로는 건드리지 않는다: 지상(gy+1..)은 돔 팔레트만 air 로, 지면(gy)은 돔 바닥 팔레트만 mycelium 으로 되돌린다.
  //   · 제단이 실제로 있을 때(present)만 실행한다 — 이미 재생성된 월드의 자연 블록은 건드리지 않는다.
  var VOID_DOME_BOX = { x0: 473, x1: 501, z0: 24, z1: 52 }
  var VOID_DOME_CENTER = { x: 487, z: 38 }
  var VOID_DOME_ABOVE_PALETTE = [
    'minecraft:flowering_azalea_leaves', 'minecraft:azalea_leaves', 'minecraft:moss_block', 'minecraft:mangrove_roots',
    'minecraft:muddy_mangrove_roots', 'minecraft:dark_oak_log', 'minecraft:deepslate_bricks', 'minecraft:mossy_cobblestone',
    'minecraft:crying_obsidian', 'minecraft:deepslate_tiles', 'minecraft:cracked_deepslate_tiles', 'minecraft:mud',
    'minecraft:polished_blackstone', 'minecraft:cobbled_deepslate', 'minecraft:purple_stained_glass', 'minecraft:amethyst_block',
    'minecraft:budding_amethyst', 'minecraft:glowstone', 'minecraft:chiseled_deepslate', 'minecraft:soul_lantern',
    'minecraft:spore_blossom', 'minecraft:pointed_dripstone', 'minecraft:big_dripleaf', 'minecraft:big_dripleaf_stem',
    'minecraft:purple_candle', 'minecraft:amethyst_cluster', 'minecraft:glow_lichen', 'minecraft:cave_vines', 'minecraft:cave_vines_plant',
    'minecraft:weeping_vines', 'minecraft:weeping_vines_plant', 'minecraft:chain', 'minecraft:flowering_azalea', 'minecraft:azalea',
    'minecraft:blue_orchid', 'minecraft:allium', 'minecraft:lily_of_the_valley', 'minecraft:pink_petals',
    'minecraft:short_grass', 'minecraft:tall_grass', 'minecraft:fern', 'minecraft:large_fern', 'minecraft:moss_carpet',
    'minecraft:vine', 'minecraft:lily_pad'
  ]
  var VOID_DOME_GROUND_PALETTE = [
    'minecraft:deepslate_tiles', 'minecraft:cracked_deepslate_tiles', 'minecraft:polished_blackstone', 'minecraft:cobbled_deepslate',
    'minecraft:crying_obsidian', 'minecraft:amethyst_block', 'minecraft:budding_amethyst', 'minecraft:glowstone',
    'minecraft:purple_stained_glass', 'minecraft:mud', 'minecraft:moss_block'
  ]
  var VOID_DOME_FLOOR_SET = '|minecraft:deepslate_tiles|minecraft:cracked_deepslate_tiles|minecraft:polished_blackstone|minecraft:cobbled_deepslate|minecraft:crying_obsidian|minecraft:amethyst_block|minecraft:budding_amethyst|minecraft:glowstone|minecraft:purple_stained_glass|'
  function voidDomeGroundY() {
    var gy = 66
    try { if (W && typeof W.starterHeightAt === 'function') gy = Math.round(Number(W.starterHeightAt(VOID_DOME_CENTER.x, VOID_DOME_CENTER.z))) } catch (e0) {}
    if (!(gy > 0)) gy = 66
    return gy
  }
  function voidDomePresent(server) {
    if (!server || !BPC) return false
    var level = null
    try { level = server.getLevel(DIM) } catch (e0) { level = null }
    if (!level) return false
    var gy = voidDomeGroundY()
    var offs = [[0, 0], [4, 0], [-4, 0], [0, 4], [0, -4], [3, 3], [-3, 3], [3, -3], [-3, -3]]
    for (var i = 0; i < offs.length; i++) {
      var id = ''
      try { id = String(level.getBlockState(new BPC(VOID_DOME_CENTER.x + offs[i][0], gy, VOID_DOME_CENTER.z + offs[i][1])).getBlock().builtInRegistryHolder().key().location()) } catch (e1) { id = '' }
      if (id && VOID_DOME_FLOOR_SET.indexOf('|' + id + '|') >= 0) return true
    }
    return false
  }
  function voidDomeCmds() {
    var out = []
    var b = VOID_DOME_BOX
    var gy = voidDomeGroundY()
    var i
    for (i = 0; i < VOID_DOME_ABOVE_PALETTE.length; i++) {
      out.push('fill ' + b.x0 + ' ' + (gy + 1) + ' ' + b.z0 + ' ' + b.x1 + ' ' + (gy + 18) + ' ' + b.z1 + ' minecraft:air replace ' + VOID_DOME_ABOVE_PALETTE[i])
    }
    for (i = 0; i < VOID_DOME_GROUND_PALETTE.length; i++) {
      out.push('fill ' + b.x0 + ' ' + gy + ' ' + b.z0 + ' ' + b.x1 + ' ' + gy + ' ' + b.z1 + ' minecraft:mycelium replace ' + VOID_DOME_GROUND_PALETTE[i])
    }
    return out
  }

  // 옛 좌표 박스 (world 좌표 · 포함 범위)
  var OLD_REGIONS = [
    { id: 'old_i2', x0: 1840, x1: 3824, z0: -640, z1: 640, y0: 56, y1: 132, kill: false },
    { id: 'old_i3', x0: 1984, x1: 3728, z0: 1824, z1: 2912, y0: 36, y1: 122, kill: false },
    { id: 'old_arena', x0: 1568, x1: 1632, z0: 8, z1: 72, y0: 54, y1: 80, kill: true },
    { id: 'old_void_dome', x0: VOID_DOME_BOX.x0, x1: VOID_DOME_BOX.x1, z0: VOID_DOME_BOX.z0, z1: VOID_DOME_BOX.z1,
      y0: 60, y1: 92, kill: false, special: 'replace', cmds: voidDomeCmds, present: voidDomePresent },
    { id: 'old_spore_pad', x0: SPORE_PAD_BOX.x0, x1: SPORE_PAD_BOX.x1, z0: SPORE_PAD_BOX.z0, z1: SPORE_PAD_BOX.z1,
      y0: SPORE_PAD_BOX.y0, y1: SPORE_PAD_BOX.y1, kill: false, special: 'replace' }
  ]
  var BPC = null
  try { BPC = Java.loadClass('net.minecraft.core.BlockPos') } catch (eBpc) { BPC = null }
  function sporePadPresent(server) {
    if (!server || !BPC) return false
    var level = null
    try { level = server.getLevel(DIM) } catch (e0) { level = null }
    if (!level) return false
    for (var y = SPORE_PAD_BOX.y0; y <= SPORE_PAD_BOX.y1; y++) {
      var id = ''
      try { id = String(level.getBlockState(new BPC(500, y, 38)).getBlock().builtInRegistryHolder().key().location()) } catch (e1) { id = '' }
      if (id === 'minecraft:glowstone' || id === 'minecraft:amethyst_block' || id === 'minecraft:crying_obsidian' || id === 'minecraft:deepslate_tiles') return true
    }
    return false
  }
  function sporePadCmds() {
    var out = []
    var b = SPORE_PAD_BOX
    for (var i = 0; i < SPORE_PAD_PALETTE.length; i++) {
      out.push('fill ' + b.x0 + ' ' + b.y0 + ' ' + b.z0 + ' ' + b.x1 + ' ' + b.y1 + ' ' + b.z1 + ' minecraft:air replace ' + SPORE_PAD_PALETTE[i])
    }
    return out
  }

  // ── 새 섬 · 시작 섬 보호 영역 ────────────────────────────────────
  //   새 2·3섬 forceload 박스는 RRPG_Island2/3_Server_v1.js 의 FL_* 와 같은 값(OX/OZ 기준).
  function protectedRects() {
    var list = []
    // 시작의 섬 본섬(±640 + 여유)
    list.push({ x0: -660, x1: 660, z0: -660, z1: 660 })
    // 안전구역 마을 (-1000, 540 · scanR 66 + 여유)
    list.push({ x0: -1080, x1: -920, z0: 460, z1: 620 })
    var I2 = null, I3 = null
    try { I2 = (typeof W.getIsland2 === 'function') ? W.getIsland2() : null } catch (e1) {}
    try { I3 = (typeof W.getIsland3 === 'function') ? W.getIsland3() : null } catch (e2) {}
    if (I2) list.push({ x0: I2.OX - 1010, x1: I2.OX + 974, z0: I2.OZ - 720, z1: I2.OZ + 560 })
    else list.push({ x0: 1990, x1: 3974, z0: -1370, z1: -90 })
    if (I3) list.push({ x0: I3.OX - 866, x1: I3.OX + 878, z0: I3.OZ - 526, z1: I3.OZ + 562 })
    else list.push({ x0: 1434, x1: 3178, z0: 1274, z1: 2362 })
    return list
  }

  // ── 사각형 빼기 (옛 박스 − 보호 박스) ────────────────────────────
  function rectValid(r) { return r && r.x0 <= r.x1 && r.z0 <= r.z1 }
  function subtractOne(rect, cut) {
    if (!rectValid(rect)) return []
    var overlap = !(cut.x1 < rect.x0 || cut.x0 > rect.x1 || cut.z1 < rect.z0 || cut.z0 > rect.z1)
    if (!overlap) return [rect]
    var out = []
    var mz0 = Math.max(rect.z0, cut.z0)
    var mz1 = Math.min(rect.z1, cut.z1)
    if (rect.z0 < mz0) out.push({ x0: rect.x0, x1: rect.x1, z0: rect.z0, z1: mz0 - 1 })
    if (mz1 < rect.z1) out.push({ x0: rect.x0, x1: rect.x1, z0: mz1 + 1, z1: rect.z1 })
    if (rect.x0 < cut.x0) out.push({ x0: rect.x0, x1: Math.min(rect.x1, cut.x0 - 1), z0: mz0, z1: mz1 })
    if (rect.x1 > cut.x1) out.push({ x0: Math.max(rect.x0, cut.x1 + 1), x1: rect.x1, z0: mz0, z1: mz1 })
    var ok = []
    for (var i = 0; i < out.length; i++) if (rectValid(out[i])) ok.push(out[i])
    return ok
  }
  function subtractAll(rect, cuts) {
    var cur = [rect]
    for (var c = 0; c < cuts.length; c++) {
      var next = []
      for (var i = 0; i < cur.length; i++) {
        var parts = subtractOne(cur[i], cuts[c])
        for (var j = 0; j < parts.length; j++) next.push(parts[j])
      }
      cur = next
    }
    return cur
  }

  // 16×16 청크 타일로 쪼개 fill 명령 문자열 목록으로 (타일 부피 ≤ 32,768)
  function rectToTiles(rect, y0, y1) {
    var tiles = []
    var cx0 = Math.floor(rect.x0 / 16), cx1 = Math.floor(rect.x1 / 16)
    var cz0 = Math.floor(rect.z0 / 16), cz1 = Math.floor(rect.z1 / 16)
    var cx, cz, xa, xb, za, zb
    for (cx = cx0; cx <= cx1; cx++) {
      xa = Math.max(rect.x0, cx * 16); xb = Math.min(rect.x1, cx * 16 + 15)
      for (cz = cz0; cz <= cz1; cz++) {
        za = Math.max(rect.z0, cz * 16); zb = Math.min(rect.z1, cz * 16 + 15)
        tiles.push({ x0: xa, x1: xb, z0: za, z1: zb, cx: cx, cz: cz })
      }
    }
    return tiles
  }

  // 박스 전체 forceload add/remove — 생성기와 같은 15×15청크(225 ≤ 256) 묶음
  function boxForceloadCmds(reg, tag) {
    var cmds = []
    var cx0 = Math.floor(reg.x0 / 16), cx1 = Math.floor(reg.x1 / 16)
    var cz0 = Math.floor(reg.z0 / 16), cz1 = Math.floor(reg.z1 / 16)
    var maxSide = 15
    var cx, cz, cxe, cze
    for (cx = cx0; cx <= cx1; cx += maxSide) {
      cxe = Math.min(cx1, cx + maxSide - 1)
      for (cz = cz0; cz <= cz1; cz += maxSide) {
        cze = Math.min(cz1, cz + maxSide - 1)
        cmds.push('forceload ' + tag + ' ' + (cx * 16) + ' ' + (cz * 16) + ' ' + (cxe * 16 + 15) + ' ' + (cze * 16 + 15))
      }
    }
    return cmds
  }

  function killEntitiesCmd(reg) {
    // 종류 제한 없이 플레이어만 빼고 — 옛 아레나에 남은 보스·소환수·아이템 등잔재
    return 'kill @e[type=!minecraft:player,x=' + reg.x0 + ',y=' + reg.y0 + ',z=' + reg.z0 +
      ',dx=' + (reg.x1 - reg.x0) + ',dy=' + (reg.y1 - reg.y0) + ',dz=' + (reg.z1 - reg.z0) + ']'
  }

  // ── 상태 ────────────────────────────────────────────────────────
  function flagOf(server) {
    try { return String(server.persistentData.getString(FLAG_KEY) || '') } catch (e0) { return '' }
  }
  function anyKeyOn(server, keys) {
    if (!server) return false
    for (var i = 0; i < keys.length; i++) {
      try { if (String(server.persistentData.getString(keys[i]) || '') === '1') return true } catch (e0) {}
    }
    return false
  }
  function needsCleanup(server) {
    if (!server) return false
    if (anyKeyOn(server, LEGACY_ISLAND_KEYS) || anyKeyOn(server, LEGACY_ARENA_KEYS)) return true
    return sporePadPresent(server) || voidDomePresent(server)
  }
  function isDone(server) {
    if (!server) return false
    return flagOf(server) === '1'
  }
  function isPending(server) {
    if (!server) return false
    if (isDone(server)) return false
    return needsCleanup(server)
  }

  var JOB = null
  function buildLock() { try { return (W && W.buildLock) ? W.buildLock : null } catch (eLk) { return null } }
  var TICK_BUDGET_MS = 30
  var MAX_CMDS_PER_TICK = 6   // 2026-12-29 형락님 "섬생성틱 30ms로" — 30ms / 6명령(기존 8명령에서 25% 완화)
  var ERRORS = 0
  var CMDS_DONE = 0
  var lastLog = 0
  var lastPct = -1
  var lastPendingTry = 0

  // 구섬 정리는 /fill 명령으로 비우므로 setBlock 플래그(2|16)를 실을 수 없다.
  //   → 2026-12-29: 정리 중 떨어지는 모래·자갈·물 연쇄는 전역 빌드 잠금(global.RRPG_BUILD_LOCK)이 켜진 동안
  //     RRPG_Server_v1.js 의 EntityEvents.spawned 낙하 블록(falling_block) 가드가 즉시 취소한다(연쇄 0).
  //     전역 잠금(acquire/release)은 그대로라 정리 중에는 다른 섬 작업이 동시에 돌지 않는다.
  function gcCmd(server, c) {
    try { server.runCommandSilent('execute in ' + DIM + ' run ' + c) } catch (e0) {
      ERRORS++
      if (ERRORS <= 10) { try { console.error(TAG + ' 명령 실패: ' + c + ' / ' + e0) } catch (e1) {} }
    }
  }

  function makeJob(server, force) {
    var prot = protectedRects()
    var regions = []
    var totalTiles = 0, totalCmds = 0
    for (var i = 0; i < OLD_REGIONS.length; i++) {
      var src = OLD_REGIONS[i]
      // 옛 포자 아레나는 옛 표식이 있을 때만 / 강제 명령이면 항상
      var include = !!force
      if (src.special === 'replace') {
        // 팔레트 replace 정리 — 이 정리 작업이 도는 월드면 항상 함께 실행 (블록이 없으면 무해)
        //   v16: 옛 공허의 꽃 돔(old_void_dome)은 제단이 실제로 있을 때(present)만 실행한다.
        include = true
        if (!include) continue
        if (src.present && !src.present(server)) continue
        var spCmds = src.cmds ? src.cmds() : sporePadCmds()
        regions.push({
          id: src.id, x0: src.x0, x1: src.x1, z0: src.z0, z1: src.z1, y0: src.y0, y1: src.y1,
          tiles: [], tileIdx: 0, flAdd: [], flAddIdx: 0, flRem: [], flRemIdx: 0,
          killCmd: '', killDone: true, phase: 'forceload', cleared: 0,
          specialCmds: spCmds, specialIdx: 0
        })
        totalCmds += spCmds.length
        continue
      }
      if (!include) {
        if (src.id === 'old_arena') include = anyKeyOn(server, LEGACY_ARENA_KEYS)
        else include = anyKeyOn(server, LEGACY_ISLAND_KEYS)
      }
      if (!include) continue
      var parts = subtractAll({ x0: src.x0, x1: src.x1, z0: src.z0, z1: src.z1 }, prot)
      var tiles = []
      for (var p = 0; p < parts.length; p++) {
        var ts = rectToTiles(parts[p], src.y0, src.y1)
        for (var k = 0; k < ts.length; k++) tiles.push(ts[k])
      }
      var flAdd = boxForceloadCmds(src, 'add')
      var flRem = boxForceloadCmds(src, 'remove')
      var killCmd = src.kill ? killEntitiesCmd(src) : ''
      regions.push({
        id: src.id, x0: src.x0, x1: src.x1, z0: src.z0, z1: src.z1, y0: src.y0, y1: src.y1,
        tiles: tiles, tileIdx: 0, flAdd: flAdd, flAddIdx: 0, flRem: flRem, flRemIdx: 0,
        killCmd: killCmd, killDone: false, phase: 'forceload', cleared: 0
      })
      totalTiles += tiles.length
      totalCmds += tiles.length + flAdd.length + flRem.length + (killCmd ? 1 : 0)
    }
    return {
      server: server, force: !!force, startedAt: Date.now(),
      regions: regions, regionIdx: 0, totalTiles: totalTiles, totalCmds: totalCmds,
      cmdsDone: 0, stage: 'run', failure: null
    }
  }

  function jobPct(job) {
    if (!job || job.totalCmds <= 0) return 100
    return Math.min(99, Math.floor(100 * job.cmdsDone / job.totalCmds))
  }

  function tickJob(server) {
    var job = JOB
    if (!job) return
    var deadline = Date.now() + TICK_BUDGET_MS
    var n = 0
    try {
      while (n < MAX_CMDS_PER_TICK && Date.now() < deadline) {
        if (job.regionIdx >= job.regions.length) {
          // 완료
          try { job.server.persistentData.putString(FLAG_KEY, '1') } catch (eF) {}
          SRV._oldIslandCleanupSummary = { regions: job.regions.length, tiles: job.totalTiles, cmds: job.cmdsDone, errors: ERRORS, seconds: Math.round((Date.now() - job.startedAt) / 1000) }
          try { console.info(TAG + ' 완료 — 옛 2·3섬·구 아레나 잔존 정리 · fill 타일 ' + job.totalTiles + ' · 명령 ' + job.cmdsDone + ' · 오류 ' + ERRORS + ' · ' + SRV._oldIslandCleanupSummary.seconds + '초') } catch (eL) {}
          JOB = null
          var lkDone = buildLock()
          if (lkDone) lkDone.release('cleanup', ERRORS > 0 ? 'done_with_errors' : 'done')
          return
        }
        var reg = job.regions[job.regionIdx]
        if (reg.phase === 'forceload') {
          if (reg.flAddIdx >= reg.flAdd.length) { reg.phase = 'clear'; continue }
          gcCmd(job.server, reg.flAdd[reg.flAddIdx++]); job.cmdsDone++; n++
        } else if (reg.phase === 'clear') {
          if (reg.specialCmds) {
            if (reg.specialIdx >= reg.specialCmds.length) { reg.phase = 'release'; continue }
            gcCmd(job.server, reg.specialCmds[reg.specialIdx++]); reg.cleared++; job.cmdsDone++; n++
            continue
          }
          if (reg.tileIdx >= reg.tiles.length) { reg.phase = 'release'; continue }
          var t = reg.tiles[reg.tileIdx++]
          gcCmd(job.server, 'fill ' + t.x0 + ' ' + reg.y0 + ' ' + t.z0 + ' ' + t.x1 + ' ' + reg.y1 + ' ' + t.z1 + ' minecraft:air')
          reg.cleared++; job.cmdsDone++; n++
        } else if (reg.phase === 'release') {
          if (!reg.killDone && reg.killCmd) { gcCmd(job.server, reg.killCmd); reg.killDone = true; job.cmdsDone++; n++; continue }
          if (reg.flRemIdx >= reg.flRem.length) { job.regionIdx++; continue }
          gcCmd(job.server, reg.flRem[reg.flRemIdx++]); job.cmdsDone++; n++
        } else {
          job.regionIdx++
        }
      }
      var pct = jobPct(job)
      if (Date.now() - lastLog > 60000 && pct !== lastPct) {
        lastLog = Date.now(); lastPct = pct
        try { console.info(TAG + ' 진행 ' + pct + '% — ' + (job.regions[job.regionIdx] ? job.regions[job.regionIdx].id : 'finish') + ' · 명령 ' + job.cmdsDone + '/' + job.totalCmds + ' · 오류 ' + ERRORS) } catch (eL2) {}
      }
    } catch (eTick) {
      try { console.error(TAG + ' 틱 오류: ' + eTick) } catch (eE) {}
      job.failure = String(eTick)
      // 남은 forceload 해제 시도
      try { if (job.regions[job.regionIdx]) { for (var r = job.regions[job.regionIdx].flRemIdx; r < job.regions[job.regionIdx].flRem.length; r++) gcCmd(job.server, job.regions[job.regionIdx].flRem[r]) } } catch (eR) {}
      JOB = null
      var lkErr = buildLock()
      if (lkErr) lkErr.release('cleanup', 'error')
    }
  }

  function startJob(server, force) {
    if (!server) return false
    if (JOB) return false
    var LK = buildLock()
    if (LK) {
      // 전역 순차 잠금 — 다른 섬 작업(1·2·3섬)이 실행 중이거나 끝난 직후 쿨다운이면 거절
      if (LK.busy()) return false
      if (LK.cooldownLeft() > 0) return false
      if (LK.isPaused(server)) return false
    }
    // 섬 재건축이 돌고 있으면 forceload 티켓이 겹칠 수 있으니 거절
    try {
      if (W.srv && typeof W.srv.island2Progress === 'function' && W.srv.island2Progress().running) return false
      if (W.srv && typeof W.srv.island3Progress === 'function' && W.srv.island3Progress().running) return false
    } catch (eP) {}
    var job = makeJob(server, force)
    if (!job.regions.length) {
      try { server.persistentData.putString(FLAG_KEY, '1') } catch (eF0) {}
      return false
    }
    if (LK && !LK.acquire('cleanup', '구섬정리')) return false
    JOB = job
    ERRORS = 0
    lastPct = -1
    try { console.info(TAG + ' 시작 — 옛 2·3섬·구 아레나 잔존 정리 · 구역 ' + job.regions.length + ' · fill 타일 ' + job.totalTiles + ' · 예산 ' + TICK_BUDGET_MS + 'ms/' + MAX_CMDS_PER_TICK + '명령') } catch (eL) {}
    return true
  }

  function cancelJob() {
    if (!JOB) return false
    var job = JOB
    try {
      if (job.regions[job.regionIdx]) {
        var reg = job.regions[job.regionIdx]
        for (var r = reg.flRemIdx; r < reg.flRem.length; r++) gcCmd(job.server, reg.flRem[r])
      }
    } catch (eC) {}
    JOB = null
    var lk = buildLock()
    if (lk) lk.release('cleanup', 'cancelled')
    try { console.info(TAG + ' 사용자 취소 — 진행 ' + job.cmdsDone + '/' + job.totalCmds + ' 명령에서 중단 · forceload 해제') } catch (eL) {}
    return true
  }

  // ── 외부 브리지 · 상태 ───────────────────────────────────────────
  SRV.oldIslandCleanup = {
    FLAG_KEY: FLAG_KEY,
    isDone: function (server) { return isDone(server) },
    needsCleanup: function (server) { return needsCleanup(server) },
    isPending: function (server) { return isPending(server) },
    isRunning: function () { return !!JOB },
    start: function (server, force) { return startJob(server, force) },
    cancel: function () { return cancelJob() },
    progress: function () {
      return {
        running: !!JOB, stage: JOB ? 'run' : 'idle', pct: JOB ? jobPct(JOB) : 100,
        region: JOB && JOB.regions[JOB.regionIdx] ? JOB.regions[JOB.regionIdx].id : '',
        cmdsDone: JOB ? JOB.cmdsDone : 0, totalCmds: JOB ? JOB.totalCmds : 0,
        tiles: JOB ? JOB.totalTiles : 0, errors: ERRORS, failure: JOB ? JOB.failure : null
      }
    },
    // QA·디버그용 — 정리 박스와 보호 박스, 실제 잘라낸 결과(정리 타일 수)
    describe: function () {
      var prot = protectedRects()
      var out = { flagKey: FLAG_KEY, regions: [], protected: prot }
      var all = makeJob({ persistentData: { getString: function () { return '' } } }, true)
      for (var i = 0; i < all.regions.length; i++) {
        var r = all.regions[i]
        out.regions.push({ id: r.id, x0: r.x0, x1: r.x1, z0: r.z0, z1: r.z1, y0: r.y0, y1: r.y1, tiles: r.tiles.length, flAdd: r.flAdd.length, flRem: r.flRem.length, kill: r.killCmd, special: r.specialCmds ? r.specialCmds.length : 0 })
      }
      return out
    }
  }

  // ── 이벤트 ──────────────────────────────────────────────────────
  ServerEvents.loaded(function (event) {
    try {
      var server = event.server
      if (!server) return
      if (isDone(server)) {
        try { console.info(TAG + ' 이미 정리됨 (' + FLAG_KEY + '=1) — 건너뜀') } catch (e0) {}
        return
      }
      if (!needsCleanup(server)) {
        // 새 월드 — 정리할 옛 잔존물 없음
        try { server.persistentData.putString(FLAG_KEY, '1') } catch (e1) {}
        return
      }
      // 2026-12-29 형락님: 서버 부팅 시 자동 정리 OFF — OP 수동 명령(/rrpg 구섬정리)으로만 시작한다.
      try { console.info(TAG + ' 정리 필요 — 자동 시작 안 함 (수동: /rrpg 구섬정리)') } catch (eW) {}
    } catch (eL) {
      try { console.error(TAG + ' loaded 오류: ' + eL) } catch (e2) {}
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
        tickJob(server || JOB.server)
        return
      }
      if (!server) return
      // 2026-12-29 형락님: 자동 시작 OFF — 구섬정리는 /rrpg 구섬정리 (OP) 로만 시작한다.
      if (!isDone(server) && !needsCleanup(server)) { try { server.persistentData.putString(FLAG_KEY, '1') } catch (e1) {} }
    } catch (eT) {
      try { console.error(TAG + ' tick 오류: ' + eT) } catch (e2) {}
    }
  })

  ServerEvents.commandRegistry(function (event) {
    try {
      var C = event.commands
      var run = function (ctx) {
        var server = null
        try { server = ctx.source.server } catch (e0) {}
        if (!server) return 0
        if (JOB) {
          try { ctx.source.sendSuccess(Text.of(TAG + ' 구 섬 정리가 이미 진행 중입니다 (' + jobPct(JOB) + '%)'), false) } catch (e1) {}
          return 0
        }
        var started = startJob(server, true)
        if (!started) {
          try { ctx.source.sendSuccess(Text.of(TAG + ' 지금은 시작할 수 없습니다 — 섬 재건축이 진행 중이면 끝난 뒤 다시 시도해 주세요.'), false) } catch (e2) {}
          return 0
        }
        try { ctx.source.sendSuccess(Text.of(TAG + ' 옛 좌표 2·3섬·구 보스 아레나 잔존 블록 정리를 시작했습니다. (틱 분할 · 진행률은 서버 로그)'), false) } catch (e3) {}
        return 1
      }
      event.register(C.literal('RRPG구섬정리')
        .requires(function (source) { return source.hasPermission(2) })
        .executes(run))
      event.register(C.literal('rrpg구섬정리')
        .requires(function (source) { return source.hasPermission(2) })
        .executes(run))
    } catch (eCmd) {
      try { console.error(TAG + ' commandRegistry 오류: ' + eCmd) } catch (e1) {}
    }
  })

  try { console.info(TAG + ' 로드 완료 — 옛 2·3섬 좌표(2850,80 / 2850,2350) + 옛 포자 아레나(1600,40) 잔존 정리기 · 표식 ' + FLAG_KEY) } catch (eG) {}
})()
