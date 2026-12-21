// kubejs/server_scripts/RRPG_Dummy_Server_v1.js
// 🎯 RRPG 안전 광장 딜 측정 허수아비 (추가 9 · 2026-12-22)
//   필요: startup_scripts/RRPG_World_Shared_v1.js (STARTER.village · TOP_Y) — 없으면 기본 좌표 사용
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · RRPG 시작 섬 모험가 광장(안전지대) 남동쪽 구석 — 광장 중심(-382,330)에서 (+15, -17) —
//     좌표 (-367.5, 65, 313.5) 에 훈련용 허수아비(마인크래프트 armor_stand · 호박 머리)를 둔다.
//   · 타격해도 죽지 않는다: 최대 체력 +999,980(총 1,000,000) · 매 타격 직후 체력 전량 회복 ·
//     무적 시간(invulnerableTime) 초기화로 연타도 그대로 집계.
//   · 머리 위 텍스트 디스플레이 4줄(실시간):
//       훈련 허수아비
//       마지막 타격: 12.3
//       최근 5초 DPS: 45.6      (최근 5,000ms 안에 들어온 피해 합 ÷ 5)
//       총 누적 피해: 1,234.5
//     그리고 때린 플레이어 액션바에도 한 줄 요약.
//   · 자동 유지: 1초마다(RRPG 차원이 준비돼 있으면) 허수아비·라벨이 없으면 다시 세우고,
//     체력·최대 체력 보정을 확인한다. 섬 재생성 등으로 사라져도 알아서 돌아온다.
//   · OP 명령 /RRPG허수아비 — 즉시 (재)설치 · /RRPG허수아비 초기화 — 누적 피해·기록 초기화.
//   · 저장 없음(메모리) · 새 단축키 없음.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(function () {
  var W = (typeof global !== 'undefined' && global) ? global.RRPGWorld : null
  var TAG = '[RRPG허수아비]'
  var DIM = 'kubejs:rrpg'
  var VILLAGE_X = (W && W.STARTER && W.STARTER.village) ? Number(W.STARTER.village.x) : -382
  var VILLAGE_Z = (W && W.STARTER && W.STARTER.village) ? Number(W.STARTER.village.z) : 330
  var TOP_Y = (W && typeof W.TOP_Y === 'number') ? Number(W.TOP_Y) : 64
  var OFF_X = 15
  var OFF_Z = -17
  var DX = VILLAGE_X + OFF_X + 0.5
  var DY = TOP_Y + 1
  var DZ = VILLAGE_Z + OFF_Z + 0.5
  var DPS_WINDOW_MS = 5000
  var DUMMY_TAG = 'rrpg_dummy'
  var LABEL_TAGS = ['rrpg_dummy_l0', 'rrpg_dummy_l1', 'rrpg_dummy_l2', 'rrpg_dummy_l3']
  var LINE_DY = [2.85, 2.50, 2.18, 1.86]
  var LINE_COLORS = ['gold', 'yellow', 'aqua', 'white']
  var DUMMY_HP_BONUS = 999980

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
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        var n = Number(src.size())
        var a
        for (a = 0; a < n; a++) out.push(src.get(a))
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
    run(srv, 'execute in ' + DIM + ' run summon minecraft:armor_stand ' + DX + ' ' + DY + ' ' + DZ +
      ' {Tags:["' + DUMMY_TAG + '"],CustomName:\'"훈련 허수아비"\',CustomNameVisible:0b,NoGravity:1b,' +
      'ShowArms:1b,Small:0b,Marker:0b,DisabledSlots:0,Invulnerable:0b,Rotation:[180f,0f]}')
    // 호박 머리 + 가죽 갑옷으로 허수아비 느낌
    run(srv, 'execute in ' + DIM + ' run item replace entity @e[tag=' + DUMMY_TAG + ',limit=1] armor.head with minecraft:carved_pumpkin')
    run(srv, 'execute in ' + DIM + ' run item replace entity @e[tag=' + DUMMY_TAG + ',limit=1] armor.chest with minecraft:leather_chestplate')
  }
  function lineJson(idx, body) {
    var bold = idx === 0 ? ',"bold":true' : ''
    return '{"text":"' + String(body) + '","color":"' + LINE_COLORS[idx] + '"' + bold + '}'
  }
  function summonLine(srv, idx, body) {
    var y = DY + LINE_DY[idx]
    run(srv, 'execute in ' + DIM + ' run summon minecraft:text_display ' + DX + ' ' + y + ' ' + DZ +
      ' {Tags:["' + DUMMY_TAG + '_label","' + LABEL_TAGS[idx] + '"],billboard:"center",alignment:"center",' +
      'line_width:240,background:1073741824,shadow:1b,text:\'' + lineJson(idx, body) + '\'}')
    LABEL_SENT[idx] = body
    labelExists[idx] = true
  }
  function mergeLine(srv, idx, body) {
    if (LABEL_SENT[idx] === body) return
    run(srv, 'execute in ' + DIM + ' run data merge entity @e[tag=' + LABEL_TAGS[idx] + ',limit=1] ' +
      '{text:\'' + lineJson(idx, body) + '\'}')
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
  function ensureLabels(srv, level, now) {
    var bodies = labelBodies(now)
    var found = [null, null, null, null]
    var all = []
    try { collectInto(level.getAllEntities(), all) } catch (e0) { all = [] }
    var a, b
    for (a = 0; a < all.length; a++) {
      var ent = all[a]
      if (!ent) continue
      for (b = 0; b < 4; b++) {
        if (hasTag(ent, LABEL_TAGS[b])) found[b] = ent
      }
    }
    var i
    for (i = 0; i < 4; i++) {
      if (found[i]) {
        labelExists[i] = true
        mergeLine(srv, i, bodies[i])
      } else {
        labelExists[i] = false
        summonLine(srv, i, bodies[i])
      }
    }
  }
  function clearDummy(srv) {
    run(srv, 'execute in ' + DIM + ' run kill @e[tag=' + LABEL_TAGS[0] + ']')
    run(srv, 'execute in ' + DIM + ' run kill @e[tag=' + LABEL_TAGS[1] + ']')
    run(srv, 'execute in ' + DIM + ' run kill @e[tag=' + LABEL_TAGS[2] + ']')
    run(srv, 'execute in ' + DIM + ' run kill @e[tag=' + LABEL_TAGS[3] + ']')
    run(srv, 'execute in ' + DIM + ' run kill @e[tag=' + DUMMY_TAG + ',type=minecraft:armor_stand]')
    var i
    for (i = 0; i < 4; i++) { LABEL_SENT[i] = ''; labelExists[i] = false }
  }
  function install(srv, level) {
    clearDummy(srv)
    summonDummy(srv)
    ensureLabels(srv, level, Date.now())
  }

  // ── 자동 유지 (1초마다) ────────────────────────────────────────────
  function maintain(srv) {
    var level = rrpgLevelOf(srv)
    if (!level) return
    if (!isPlazaReady(srv, level)) return
    var dummy = findDummy(level)
    if (!dummy) {
      summonDummy(srv)
    } else {
      buffDummy(dummy)
    }
    ensureLabels(srv, level, Date.now())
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
    if (level) ensureLabels(srv, level, now)
  }

  // ── 이벤트 ───────────────────────────────────────────────────────
  try {
    EntityEvents.spawned(function (event) {
      safe('spawned', function () {
        var ent = null
        try { ent = event.getEntity() } catch (e0) {}
        if (!ent) { try { ent = event.entity } catch (e1) {} }
        if (ent && hasTag(ent, DUMMY_TAG) && !hasTag(ent, 'rrpg_dummy_label')) buffDummy(ent)
      })
    })
  } catch (eReg1) { console.error(TAG + ' EntityEvents.spawned 등록 실패: ' + eReg1) }

  try {
    EntityEvents.afterHurt(function (event) {
      safe('afterHurt', function () { onAfterHurt(event) })
    })
  } catch (eReg2) { console.error(TAG + ' EntityEvents.afterHurt 등록 실패: ' + eReg2) }

  var tickCount = 0
  try {
    ServerEvents.tick(function (event) {
      tickCount++
      if (tickCount % 10 !== 0) return
      safe('tick', function () {
        var srv = null
        try { srv = event.server } catch (e0) {}
        if (!srv) return
        if (tickCount % 20 === 0) maintain(srv)
        // 5초 창이 지나며 DPS 가 줄어드는 것을 반영 (값이 바뀔 때만 명령 전송)
        var level = rrpgLevelOf(srv)
        if (level && findDummy(level)) ensureLabels(srv, level, Date.now())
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
        if (p) tell(p, '§a[RRPG허수아비] 모험가 광장 남동쪽(' + Math.floor(DX) + ', ' + Math.floor(DY) + ', ' + Math.floor(DZ) + ')에 훈련 허수아비를 설치했어요.')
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
      event.register(root)
    })
  } catch (eReg4) { console.error(TAG + ' 명령어 등록 실패: ' + eReg4) }

  console.info(TAG + ' 로드 완료 — 광장 허수아비 (' + DX + ', ' + DY + ', ' + DZ + ') · 4줄 텍스트 디스플레이 · 자동 유지 · /RRPG허수아비')
})()
