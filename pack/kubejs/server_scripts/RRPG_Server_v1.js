// RRPG 차원 (kubejs:rrpg) — 공허 월드 + 평원 사냥터 시작 섬 (1~10레벨)
// 차원 자체는 아무것도 생성되지 않는 공허(flat, 빈 레이어, 평원 바이옴)이고,
// 시작 지점(0, 64, 0)에 반경 96(지름 192) 평원 사냥터 섬을 최초 1회 자동 생성한다.
//
// 사냥터 구간 (광장에서 거리 기준, 자갈 링으로 표시)
//   반경 0~32   : 1~3레벨 구간
//   반경 32~64  : 4~7레벨 구간
//   반경 64~96  : 8~10레벨 구간
// 몹 레벨 시스템은 이 거리 구간을 기준으로 붙이면 된다.
//
// 명령어
//   /RRPG        -> RRPG 차원 시작 광장으로 이동 (떠나기 전 위치를 기억)
//   /모험차원     -> /RRPG 별칭
//   /생활월드     -> 떠나기 전 위치로 복귀 (기록이 없으면 오버월드 지표면)
//   /RRPG재생성   -> OP 전용. 섬을 처음 상태로 다시 생성 (섬 위 건축물 삭제됨)
//
// 능력치(RPG 스탯)는 이 차원에서만 적용하는 설계 규칙:
//   판정은 항상 차원 ID 검사로 한다.
//   function isRrpgDimension(entity) {
//     try { return String(entity.level.dimension) === 'kubejs:rrpg' } catch (e) { return false }
//   }
//   생활 월드에서는 스탯 보너스·몹 레벨 보정을 전부 끄고,
//   차원 이동 시(PlayerChangedDimensionEvent) 재계산해 보너스가 즉시 빠지게 할 것.

var RRPG_DIM = 'kubejs:rrpg'
var RRPG_TOP_Y = 64          // 섬 지표면 높이 (광장 바닥)
var RRPG_RADIUS = 96         // 섬 반경 (지름 192, 1~10레벨 사냥터)
var RRPG_BUILT_KEY = 'rrpg_built_v2'
var RRPG_RETURN_KEY = 'rrpg_return_pos'

function rrpgCmd(server, cmd) {
  try { server.runCommandSilent('execute in ' + RRPG_DIM + ' run ' + cmd) } catch (e) {
    console.error('[RRPG] 명령 실패: ' + cmd + ' / ' + e)
  }
}

function rrpgFill(server, x1, y1, z1, x2, y2, z2, block) {
  rrpgCmd(server, 'fill ' + x1 + ' ' + y1 + ' ' + z1 + ' ' + x2 + ' ' + y2 + ' ' + z2 + ' ' + block)
}

function rrpgSet(server, x, y, z, block) {
  rrpgCmd(server, 'setblock ' + x + ' ' + y + ' ' + z + ' ' + block)
}

// 반경 r 원판의 한 층을 행 단위 fill 로 채운다
function rrpgDisc(server, y, r, block) {
  for (var z = -r; z <= r; z++) {
    var half = Math.floor(Math.sqrt(r * r - z * z))
    rrpgFill(server, -half, y, z, half, y, z, block)
  }
}

// 연못: 모래 테두리 + 물 + 모래 바닥 (행 단위 fill)
function rrpgPond(server, cx, cz, rx, rz) {
  var top = RRPG_TOP_Y
  for (var dz = -rz - 1; dz <= rz + 1; dz++) {
    var t = 1 - (dz * dz) / ((rz + 1) * (rz + 1))
    if (t < 0) continue
    var halfSand = Math.floor((rx + 1) * Math.sqrt(t))
    rrpgFill(server, cx - halfSand, top, cz + dz, cx + halfSand, top, cz + dz, 'minecraft:sand')
  }
  for (var dz2 = -rz; dz2 <= rz; dz2++) {
    var t2 = 1 - (dz2 * dz2) / (rz * rz)
    if (t2 < 0) continue
    var half = Math.floor(rx * Math.sqrt(t2))
    rrpgFill(server, cx - half, top, cz + dz2, cx + half, top, cz + dz2, 'minecraft:water')
    rrpgFill(server, cx - half, top - 1, cz + dz2, cx + half, top - 1, cz + dz2, 'minecraft:sand')
  }
}

function rrpgBuild(server) {
  var top = RRPG_TOP_Y
  var R = RRPG_RADIUS

  // 섬이 들어갈 청크를 먼저 로딩 (공허라 생성 자체는 가볍다)
  try {
    var level = server.getLevel(RRPG_DIM)
    if (level) {
      for (var cx = -6; cx <= 6; cx++) {
        for (var cz = -6; cz <= 6; cz++) {
          try { level.getBlock(cx * 16 + 8, top, cz * 16 + 8) } catch (eChunk) {}
        }
      }
    }
  } catch (eLevel) {}
  rrpgCmd(server, 'forceload add -96 -96 96 96')

  // ── 섬 본체: 잔디 평원 + 흙/돌 + 아래로 좁아지는 부유섬 밑동 ──
  rrpgDisc(server, top, R, 'minecraft:grass_block')
  rrpgDisc(server, top - 1, R, 'minecraft:dirt')
  rrpgDisc(server, top - 2, R, 'minecraft:dirt')
  rrpgDisc(server, top - 3, R, 'minecraft:stone')
  var taper = [92, 88, 84, 80, 75, 68, 58, 45, 30, 15]
  for (var i = 0; i < taper.length; i++) {
    rrpgDisc(server, top - 4 - i, taper[i], 'minecraft:stone')
  }
  rrpgSet(server, 0, top - 4, 0, 'minecraft:bedrock') // 생성 확인용 표식 (광장 아래)

  // 재생성 시 섬 위 옛 구조물/건축물 정리
  for (var z = -R; z <= R; z++) {
    var half = Math.floor(Math.sqrt(R * R - z * z))
    rrpgFill(server, -half, top + 1, z, half, top + 14, z, 'minecraft:air')
  }

  // ── 시작 광장 (반경 10) + 십자 흙길 (섬 가장자리까지) ──
  rrpgDisc(server, top, 10, 'minecraft:cobblestone')
  rrpgDisc(server, top, 9, 'minecraft:stone_bricks')
  rrpgDisc(server, top, 2, 'minecraft:polished_andesite')
  rrpgFill(server, -1, top, 10, 1, top, 92, 'minecraft:dirt_path')
  rrpgFill(server, -1, top, -92, 1, top, -10, 'minecraft:dirt_path')
  rrpgFill(server, 10, top, -1, 92, top, 1, 'minecraft:dirt_path')
  rrpgFill(server, -92, top, -1, -10, top, 1, 'minecraft:dirt_path')
  // 광장 등불 기둥 4개 (사냥터 본체는 어둡게 둬서 밤에 몬스터가 스폰되게)
  var posts = [[7, 7], [7, -7], [-7, 7], [-7, -7]]
  for (var p = 0; p < posts.length; p++) {
    rrpgSet(server, posts[p][0], top + 1, posts[p][1], 'minecraft:oak_fence')
    rrpgSet(server, posts[p][0], top + 2, posts[p][1], 'minecraft:oak_fence')
    rrpgSet(server, posts[p][0], top + 3, posts[p][1], 'minecraft:lantern')
  }

  // ── 레벨 구간 링 (반경 32 = 4레벨부터, 반경 64 = 8레벨부터) ──
  var rings = [32, 64]
  for (var ri = 0; ri < rings.length; ri++) {
    var rr = rings[ri]
    for (var rx = -rr - 1; rx <= rr + 1; rx++) {
      for (var rz = -rr - 1; rz <= rr + 1; rz++) {
        var rd2 = rx * rx + rz * rz
        if (rd2 >= (rr - 0.5) * (rr - 0.5) && rd2 <= (rr + 0.5) * (rr + 0.5)) {
          rrpgSet(server, rx, top, rz, 'minecraft:gravel')
        }
      }
    }
    // 길과 링이 만나는 곳에 돌기둥 표시 (빛은 내지 않음)
    var marks = [[3, rr], [3, -rr], [rr, 3], [-rr, 3]]
    for (var m = 0; m < marks.length; m++) {
      rrpgSet(server, marks[m][0], top + 1, marks[m][1], 'minecraft:cobblestone_wall')
      rrpgSet(server, marks[m][0], top + 2, marks[m][1], 'minecraft:cobblestone_wall')
      rrpgSet(server, marks[m][0], top + 3, marks[m][1], 'minecraft:stone_brick_slab')
    }
  }

  // ── 연못 3개 ──
  rrpgPond(server, 48, 40, 10, 7)
  rrpgPond(server, -56, 36, 7, 5)
  rrpgPond(server, -40, -58, 8, 6)
  rrpgSet(server, 45, top + 1, 38, 'minecraft:lily_pad')
  rrpgSet(server, 52, top + 1, 43, 'minecraft:lily_pad')
  rrpgSet(server, 37, top, 37, 'minecraft:sand')
  rrpgSet(server, 37, top + 1, 37, 'minecraft:sugar_cane')
  rrpgSet(server, 37, top + 2, 37, 'minecraft:sugar_cane')

  // ── 캠프 (-12, -12, 광장 바로 옆) ──
  rrpgFill(server, -15, top, -15, -9, top, -9, 'minecraft:coarse_dirt')
  rrpgSet(server, -12, top + 1, -12, 'minecraft:campfire')
  rrpgSet(server, -14, top + 1, -12, 'minecraft:oak_log[axis=z]')
  rrpgSet(server, -10, top + 1, -12, 'minecraft:oak_log[axis=z]')
  rrpgSet(server, -12, top + 1, -14, 'minecraft:barrel')
  rrpgSet(server, -10, top + 1, -14, 'minecraft:crafting_table')

  // 결정적 난수 (나무/바위/장식 배치용 — 재생성해도 같은 모습)
  var seed = 20261220
  function rnd() {
    seed = (seed + 0x6D2B79F5) | 0
    var n = seed
    n = Math.imul(n ^ (n >>> 15), n | 1)
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61)
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
  function isClear(x, z, minR) {
    var r2 = x * x + z * z
    if (r2 < minR * minR || r2 > 88 * 88) return false
    if (Math.abs(x) <= 3 || Math.abs(z) <= 3) return false // 흙길
    if (x >= -17 && x <= -7 && z >= -17 && z <= -7) return false // 캠프
    var ponds = [[48, 40, 13, 10], [-56, 36, 10, 8], [-40, -58, 11, 9]]
    for (var i = 0; i < ponds.length; i++) {
      var ex = (x - ponds[i][0]) / ponds[i][2]
      var ez = (z - ponds[i][1]) / ponds[i][3]
      if (ex * ex + ez * ez < 1) return false
    }
    return true
  }

  // ── 나무 24그루 (참나무/자작나무, 서로 14블록 이상 떨어지게) ──
  var treePos = []
  for (var attempt = 0; attempt < 600 && treePos.length < 24; attempt++) {
    var tx = Math.floor(rnd() * 177) - 88
    var tz = Math.floor(rnd() * 177) - 88
    if (!isClear(tx, tz, 16)) continue
    var tooClose = false
    for (var tp = 0; tp < treePos.length; tp++) {
      var ddx = tx - treePos[tp][0], ddz = tz - treePos[tp][1]
      if (ddx * ddx + ddz * ddz < 196) { tooClose = true; break }
    }
    if (!tooClose) treePos.push([tx, tz])
  }
  for (var t = 0; t < treePos.length; t++) {
    var x = treePos[t][0], zz = treePos[t][1]
    var kind = (t % 3 === 1) ? 'birch' : 'oak'
    var th = 4 + (t % 2)
    var leaves = 'minecraft:' + kind + '_leaves[persistent=true]'
    for (var dy = th - 2; dy <= th - 1; dy++) {
      rrpgCmd(server, 'fill ' + (x - 2) + ' ' + (top + dy) + ' ' + (zz - 2) + ' ' +
        (x + 2) + ' ' + (top + dy) + ' ' + (zz + 2) + ' ' + leaves + ' replace minecraft:air')
    }
    rrpgCmd(server, 'fill ' + (x - 1) + ' ' + (top + th) + ' ' + (zz - 1) + ' ' +
      (x + 1) + ' ' + (top + th) + ' ' + (zz + 1) + ' ' + leaves + ' replace minecraft:air')
    rrpgSet(server, x, top + th + 1, zz, leaves)
    for (var ly = 1; ly <= th; ly++) {
      rrpgSet(server, x, top + ly, zz, 'minecraft:' + kind + '_log')
    }
  }

  // ── 바위 무더기 12곳 + 건초 과녁 ──
  var rockPlaced = 0
  for (var ra = 0; ra < 300 && rockPlaced < 12; ra++) {
    var rkx = Math.floor(rnd() * 177) - 88
    var rkz = Math.floor(rnd() * 177) - 88
    if (!isClear(rkx, rkz, 14)) continue
    rrpgSet(server, rkx, top + 1, rkz, 'minecraft:cobblestone')
    rrpgSet(server, rkx + 1, top + 1, rkz, 'minecraft:mossy_cobblestone')
    rrpgSet(server, rkx, top + 2, rkz, 'minecraft:cobblestone')
    rockPlaced++
  }
  rrpgSet(server, 76, top + 1, 12, 'minecraft:hay_block')
  rrpgSet(server, 76, top + 2, 12, 'minecraft:hay_block')

  // ── 풀·꽃 장식 ──
  var deco = ['minecraft:short_grass', 'minecraft:short_grass', 'minecraft:short_grass',
    'minecraft:fern', 'minecraft:poppy', 'minecraft:dandelion',
    'minecraft:azure_bluet', 'minecraft:oxeye_daisy', 'minecraft:cornflower']
  var placed = 0
  for (var da = 0; da < 3600 && placed < 900; da++) {
    var dx = Math.floor(rnd() * 185) - 92
    var dz = Math.floor(rnd() * 185) - 92
    if (!isClear(dx, dz, 13)) continue
    rrpgCmd(server, 'setblock ' + dx + ' ' + (top + 1) + ' ' + dz + ' ' +
      deco[Math.floor(rnd() * deco.length)] + ' keep')
    placed++
  }

  // ── 섬 가장자리 돌담 (추락 방지, 높이 1.5라 점프로 못 넘음) ──
  for (var wx = -R; wx <= R; wx++) {
    for (var wz = -R; wz <= R; wz++) {
      var wr2 = wx * wx + wz * wz
      if (wr2 >= 8930 && wr2 <= 9120) { // 94.5^2 ~ 95.5^2
        rrpgCmd(server, 'setblock ' + wx + ' ' + (top + 1) + ' ' + wz + ' minecraft:cobblestone_wall keep')
      }
    }
  }

  rrpgCmd(server, 'forceload remove -96 -96 96 96')

  // ── 생성 확인: 핵심 블록이 실제로 놓였는지 검사 ──
  var checks = [
    [0, top, 0, 'minecraft:polished_andesite'],
    [80, top, 8, 'minecraft:grass_block'],
    [48, top, 40, 'minecraft:water'],
    [0, top, 32, 'minecraft:gravel'],
    [0, top, 64, 'minecraft:gravel'],
    [95, top + 1, 0, 'minecraft:cobblestone_wall']
  ]
  try {
    var lv = server.getLevel(RRPG_DIM)
    if (!lv) return false
    for (var c = 0; c < checks.length; c++) {
      var id = String(lv.getBlock(checks[c][0], checks[c][1], checks[c][2]).id)
      if (id !== checks[c][3]) {
        console.error('[RRPG] 생성 확인 실패: ' + checks[c].join(',') + ' 실제=' + id)
        return false
      }
    }
  } catch (eCheck) {
    console.error('[RRPG] 생성 확인 중 오류: ' + eCheck)
    return false
  }
  return true
}

function rrpgEnsureBuilt(server, force) {
  try {
    if (!force && String(server.persistentData.getString(RRPG_BUILT_KEY) || '') === '1') {
      console.info('[RRPG] 사냥터 섬 이미 생성됨 (건너뜀)')
      return true
    }
  } catch (eFlag) {}
  console.info('[RRPG] 평원 사냥터 섬 생성 시작 (반경 ' + RRPG_RADIUS + ')')
  if (!rrpgBuild(server)) {
    console.error('[RRPG] 섬 생성 실패 — 다음 서버 시작 때 다시 시도합니다')
    return false
  }
  try { server.persistentData.putString(RRPG_BUILT_KEY, '1') } catch (eSave) {}
  console.info('[RRPG] 평원 사냥터 섬 생성 완료 (지름 ' + (RRPG_RADIUS * 2) + ', 지표면 y=' + RRPG_TOP_Y + ')')
  return true
}

ServerEvents.loaded(event => {
  try { rrpgEnsureBuilt(event.server, false) } catch (e) {
    console.error('[RRPG] 초기화 오류: ' + e)
  }
})

ServerEvents.commandRegistry(event => {
  var C = event.commands

  function goRrpg(ctx) {
    var p = null
    try { p = ctx.source.player } catch (e) { p = null }
    if (!p) return 0
    if (!rrpgEnsureBuilt(p.server, false)) {
      p.tell('§cRRPG 사냥터가 아직 준비되지 않았어요. 잠시 뒤 다시 시도해주세요.')
      return 0
    }
    // 떠나기 전 위치 기억 (이미 RRPG 안이면 덮어쓰지 않음)
    try {
      if (String(p.level.dimension) !== RRPG_DIM) {
        p.persistentData.putString(RRPG_RETURN_KEY,
          String(p.level.dimension) + '|' + p.x + '|' + p.y + '|' + p.z + '|' + p.yaw + '|' + p.pitch)
      }
    } catch (eSave) {}
    var name = String(p.username)
    p.server.runCommandSilent('execute in ' + RRPG_DIM + ' run tp ' + name + ' 0.5 ' + (RRPG_TOP_Y + 1) + ' 0.5 0 0')
    p.tell('§aRRPG 사냥터로 이동했어요. 돌아갈 땐 §e/생활월드')
    return 1
  }

  function goHome(ctx) {
    var p = null
    try { p = ctx.source.player } catch (e) { p = null }
    if (!p) return 0
    var name = String(p.username)
    var dest = null
    try {
      var raw = String(p.persistentData.getString(RRPG_RETURN_KEY) || '')
      var parts = raw.split('|')
      if (parts.length === 6 && /^[a-z0-9_.-]+:[a-z0-9_.\/-]+$/.test(parts[0]) && parts[0] !== RRPG_DIM) {
        var nums = []
        var ok = true
        for (var i = 1; i < 6; i++) {
          var n = Number(parts[i])
          if (!isFinite(n)) ok = false
          nums.push(n)
        }
        if (ok && nums[1] >= -64 && nums[1] <= 320) dest = { dim: parts[0], n: nums }
      }
    } catch (eLoad) {}
    if (dest) {
      p.server.runCommandSilent('execute in ' + dest.dim + ' run tp ' + name + ' ' +
        dest.n[0] + ' ' + dest.n[1] + ' ' + dest.n[2] + ' ' + dest.n[3] + ' ' + dest.n[4])
    } else {
      p.server.runCommandSilent('execute in minecraft:overworld run spreadplayers 0 0 0 16 false ' + name)
    }
    p.tell('§a생활 월드로 돌아왔어요.')
    return 1
  }

  event.register(C.literal('RRPG').executes(ctx => goRrpg(ctx)))
  event.register(C.literal('모험차원').executes(ctx => goRrpg(ctx)))
  event.register(C.literal('생활월드').executes(ctx => goHome(ctx)))
  event.register(C.literal('RRPG재생성')
    .requires(source => source.hasPermission(2))
    .executes(ctx => {
      var ok = false
      try { ok = rrpgEnsureBuilt(ctx.source.server, true) } catch (e) {}
      try {
        if (ctx.source.player) {
          ctx.source.player.tell(ok ? '§aRRPG 사냥터 섬을 재생성했어요.' : '§c재생성에 실패했어요. 서버 로그를 확인해주세요.')
        }
      } catch (eTell) {}
      return ok ? 1 : 0
    }))
})
