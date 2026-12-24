// kubejs/server_scripts/RpgDragonBoss_Server_v1.js
// 🐉 삼두 흑요석 드래곤 — OP 테스트 전용 서버 명령어 (v1 · 2026-12-24 · 독립 파일)
//
//   · 보스방 포탈·월드 구조물·보상 없음. 명령어로만 소환·제거·정보·포격한다.
//   · 엔티티: raks_mobs:tri_obsidian_dragon (raks_mobs.jar GeckoLib · MAX_HEALTH 30,000 · ARMOR 10 ·
//            넉백 면역 · 원거리 소멸 없음 · 바닐라 드롭 0 · 1페이즈 근접(물기)/포격(3발 DragonFireball)).
//   · 명령어 (OP 권한 2):
//       /드래곤 소환 [거리]   — 바라보는 방향 거리(기본 14 · 4~48) 블록 앞에 1마리 소환 (현재 차원 어디서나)
//       /드래곤 제거 [전체]   — 현재 차원(전체 = 알려진 모든 차원)의 드래곤 전부 제거
//       /드래곤 정보          — 현재 차원 드래곤 수 · 가장 가까운 개체의 체력/방어/위치/대상/포격 쿨
//       /드래곤 포격          — 가장 가까운 드래곤이 대상(없으면 명령어 사용자)에게 즉시 3발 포격
//       /드래곤소환 [거리]    — /드래곤 소환 단축
//   Rhino 규칙: var 만 · 화살표/템플릿 금지 · 블록 안 var 금지 · global 새 키 없음.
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

  var IArg = null
  try { IArg = Java.loadClass('com.mojang.brigadier.arguments.IntegerArgumentType') } catch (eIArg) { IArg = null }

  function logWarn(label, err) {
    try { console.error(TAG + ' ' + label + ': ' + err) } catch (e) {}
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
  function nameOf(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    try { if (p && p.scoreboardName) return String(p.scoreboardName) } catch (e2) {}
    return '플레이어'
  }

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

  // ── /드래곤 소환 [거리] ───────────────────────────────────────
  function doSummon(ctx, dist) {
    var server = cmdServer(ctx)
    var p = cmdSource(ctx)
    if (!server || !p) { reply(ctx, '§c[드래곤] 플레이어만 사용할 수 있습니다.'); return 0 }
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
      ' {Tags:["' + DRAGON_TAG + '"],PersistenceRequired:1b,CustomNameVisible:0b}'
    try { server.runCommandSilent(c) } catch (eCmd) { logWarn('summon', eCmd) }
    var level = server.getLevel(dim)
    var ent = nearestDragon(level, sx, sy, sz, 8)
    if (!ent) {
      reply(ctx, '§c[드래곤] 소환에 실패했습니다 — ' + dim + ' (' + sx + ', ' + sy + ', ' + sz + ') · 서버 로그를 확인하세요.')
      return 0
    }
    var hp = '?', mx = '?'
    try { hp = fmtNum(ent.getHealth()) } catch (eH) {}
    try { mx = fmtNum(ent.getMaxHealth()) } catch (eM) {}
    reply(ctx, '§5[삼두 흑요석 드래곤] §f소환 완료 — ' + dim + ' (' + fmtPos(sx) + ', ' + fmtPos(sy) + ', ' + fmtPos(sz) + ')')
    reply(ctx, '§7 · 체력 ' + hp + ' / ' + mx + ' · 방어 10 · 넉백 면역 · 1페이즈 근접/포격 · 제거: /드래곤 제거')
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
      reply(ctx, '§7 · 소환: /드래곤 소환 [거리 ' + MIN_DIST + '~' + MAX_DIST + ', 기본 ' + DEFAULT_DIST + '] (현재 차원 어디서나)')
      return 1
    }
    var near = p ? nearestOf(list, Number(p.x), Number(p.y), Number(p.z)) : list[0]
    var hp = '?', mx = '?', armor = '?'
    try { hp = fmtNum(near.getHealth()) } catch (eH) {}
    try { mx = fmtNum(near.getMaxHealth()) } catch (eM) {}
    try { armor = fmtNum(near.getArmorValue()) } catch (eA) {}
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
    reply(ctx, '§7 · 체력 §f' + hp + ' §7/ §f' + mx + ' §7· 방어 §f' + armor + ' §7· 위치 §f(' + fmtPos(near.x) + ', ' + fmtPos(near.y) + ', ' + fmtPos(near.z) + ')')
    reply(ctx, '§7 · 대상 §f' + tgtText + ' §7· 상태 §f' + state + ' §7· 넉백 면역 §fON §7· 원거리 소멸 §fOFF §7· 드롭 §f0')
    reply(ctx, '§7 · 테스트: /드래곤 포격 (즉시 3발) · /드래곤 제거 (이 차원 전부) · /드래곤 제거 전체')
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
    reply(ctx, '§5[드래곤] §f3두 포격 발사 → 대상 §b' + nameOf(target) + ' §7(거리 ' + dist + '블록 · 쿨 ' + Math.round(100 / 20 * 10) / 10 + '초)')
    return 1
  }

  // ── 명령어 등록 ───────────────────────────────────────────────
  try {
    ServerEvents.commandRegistry(function (event) {
      var C = event.commands
      function opReq(source) { return source.hasPermission(2) }
      function usage(ctx) {
        reply(ctx, '§5[삼두 흑요석 드래곤] §fOP 테스트 명령어')
        reply(ctx, '§7  /드래곤 소환 [거리 ' + MIN_DIST + '~' + MAX_DIST + ']  §8— 바라보는 방향 거리(기본 ' + DEFAULT_DIST + ') 블록 앞에 소환')
        reply(ctx, '§7  /드래곤 제거 [전체]  §8— 이 차원(전체 = 모든 차원)의 드래곤 제거')
        reply(ctx, '§7  /드래곤 정보  §8— 드래곤 수 · 체력/방어/위치/대상/포격 쿨')
        reply(ctx, '§7  /드래곤 포격  §8— 가장 가까운 드래곤이 즉시 3발 포격')
        reply(ctx, '§7  /드래곤소환 [거리]  §8— /드래곤 소환 단축')
        return 1
      }

      var root = C.literal('드래곤')
      root.requires(opReq)
      root.executes(usage)

      var summonNode = C.literal('소환')
      summonNode.requires(opReq)
      summonNode.executes(function (ctx) { return doSummon(ctx, DEFAULT_DIST) })
      if (IArg) {
        summonNode.then(C.argument('거리', IArg.integer(MIN_DIST, MAX_DIST)).requires(opReq).executes(function (ctx) {
          return doSummon(ctx, argDist(ctx))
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
      shortRoot.executes(function (ctx) { return doSummon(ctx, DEFAULT_DIST) })
      if (IArg) {
        shortRoot.then(C.argument('거리', IArg.integer(MIN_DIST, MAX_DIST)).requires(opReq).executes(function (ctx) {
          return doSummon(ctx, argDist(ctx))
        }))
      }
      event.register(shortRoot)
    })
  } catch (eRegCmd) {
    console.error(TAG + ' 명령어 등록 실패: ' + eRegCmd)
  }

  console.info(TAG + ' 로드 완료 — OP 테스트 명령어 /드래곤 소환·제거·정보·포격 · /드래곤소환 · ' + MOB_ID + ' (보스방 포탈 없음)')
})()
