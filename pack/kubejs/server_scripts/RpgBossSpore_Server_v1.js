// kubejs/server_scripts/RpgBossSpore_Server_v1.js
// 🍄 RRPG 4구역 늪지 보스 「균사체 포자 군주」 — 서버 (v1 · 1.5.36)
//   필요: startup_scripts/RpgBossSpore_Shared_v1.js (스펙·패턴·보상·채널)
//         startup_scripts/RpgLevel_Shared_v1.js · RpgJob_Shared_v1.js (레벨·직업)
//         client_scripts/RpgBossSpore_Client_v1.js (배너·비네트 연출)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   1) 아레나 「균사체 심장부」 — 외해 (1600, 40) · 균사체 바닥 반경 14 · 중앙 균사 심장 ·
//      거대 버섯 6그루 · 남쪽 퇴장 포탈. 처음 입장할 때 자동 생성한다(forceload 포함).
//   2) 늪지 보스 텔포진 (500, 38) — 반경 4.5 안에 0.5초 서 있거나 우클릭하면
//      파티원(16블록 안 · RRPG)과 함께 아레나로 입장한다.
//   3) 보스 소환 — minecraft:iron_golem + CustomName '균사체 포자 군주' + 태그 rrpg_boss·rrpg_boss_spore
//      + persistentData raks_rpg_mob_level=20 · raks_rpg_mob_zone=4 · raks_rpg_mob_kind='boss'
//      · HP 16,000 · 방어 4 · 넉백 저항 0.8 · 철 주괴 회복 차단 · 블록 파괴 0.
//      → RpgLevel 이름표·처치 경험치(보스 ×20) · RpgBossMeter 딜 미터가 그대로 연동된다.
//   4) 1페이즈(100→50%): 포자 내려찍기(원형 r4.0) · 균사 뿌리 휩쓸기(전방 120° r7.0)
//      · 독포자 탄막(방사형 12발 × 3파).
//      2페이즈(50%→): 2초 무적 포효 + 진홍/네온 마젠타 파티클 전환 → 포자 소환(최대 4마리)
//      · 균사 지진(연속 도넛 3중) · 광역 포자 폭발(전장 예고 2.5초 · 청록 안전 구역 3곳 r2.4).
//   5) 보상 — 확정(균사체 포자 코어 1~2 · 강화석 8~12) + 확률(마력 결정·성공률 보석·파괴 방지석
//      · 균사왕의 도끼창·포자군주의 인장·균사핵 목걸이) + 첫 처치 확정(도끼창 1 + 포자 코어 2).
//      보스 경험치 2,640 은 RpgLevel 처치 경험치가 지급한다(파티 50% 공유).
//   6) 전멸 · 8분 초과 · 처치 후 복귀 + 60초 리셋.
//   7) OP 명령어: /RRPG보스 소환 · /RRPG보스 입장 · /RRPG보스 정리 · /RRPG보스 상태
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음.
(function () {
  var S = (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null
  if (!S) {
    console.error('[균사체포자군주] startup_scripts/RpgBossSpore_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[균사체포자군주]'
  var DIM = S.DIM
  var B = S.BOSS
  var P = S.PAD
  var A = S.ARENA
  var PAT = S.PAT
  var COL = S.COLORS
  var CH_FX = S.CH.FX
  var AC = S.arenaCenter()
  var AX = AC.x
  var AZ = AC.z
  var AY = AC.y
  var BOSSBAR_ID = 'rrpg_spore:lord'
  var PI2 = Math.PI * 2
  var DEG = Math.PI / 180

  // ── 상태 ────────────────────────────────────────────────────────
  var TICK = 0
  var FIGHT = null
  var COOLDOWN_UNTIL = 0
  var PENDING_SPAWN_AT = -1
  var PAD_DWELL = {}
  var RETURN_QUEUE = []
  var LAST_COOLDOWN_MSG = {}
  var ARENA_STAT = { built: 0, blocks: 0 }
  var LAST_END = { reason: '', tick: 0, at: 0 }
  var WARNED = {}

  // ── 자바 클래스 ────────────────────────────────────────────────
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var AttributesCls = loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var OperationCls = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
  var ResourceLocationCls = loadClass('net.minecraft.resources.ResourceLocation')
  var BlockPosCls = loadClass('net.minecraft.core.BlockPos')
  var DustCls = loadClass('net.minecraft.core.particles.DustParticleOptions')
  var Vec3fCls = loadClass('org.joml.Vector3f')
  var ParticleTypesCls = loadClass('net.minecraft.core.particles.ParticleTypes')
  var SoundEventsCls = loadClass('net.minecraft.sounds.SoundEvents')
  var SoundSourceCls = loadClass('net.minecraft.sounds.SoundSource')
  var FTBTeamsAPI = loadClass('dev.ftb.mods.ftbteams.api.FTBTeamsAPI')
  var McTeamRank = loadClass('dev.ftb.mods.ftbteams.api.TeamRank')
  var OP_ADD = OperationCls ? OperationCls.ADD_VALUE : null
  var OP_MULT_BASE = OperationCls ? OperationCls.ADD_MULTIPLIED_BASE : null

  // ── 공통 도우미 ────────────────────────────────────────────────
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
  }
  function rl(path) {
    if (!ResourceLocationCls) return null
    try { return ResourceLocationCls.parse(path) } catch (e) {}
    try {
      var cut = path.indexOf(':')
      return ResourceLocationCls.fromNamespaceAndPath(path.substring(0, cut), path.substring(cut + 1))
    } catch (e2) {}
    return null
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
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e) {}
    try { if (x.inventory) return true } catch (e2) {}
    return false
  }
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
  function playersOf(server) {
    var out = []
    if (!server) return out
    try { collectInto(server.players, out) } catch (e1) {}
    if (out.length === 0) { try { collectInto(server.getPlayers(), out) } catch (e2) {} }
    if (out.length === 0) { try { collectInto(server.getPlayerList().getPlayers(), out) } catch (e3) {} }
    return out
  }
  function uuidStr(p) {
    if (!p) return ''
    var u = null
    try { u = p.getUUID() } catch (e1) { u = null }
    if (!u) { try { u = p.uuid } catch (e2) { u = null } }
    if (!u) return ''
    try {
      var t = String(u)
      return (t && t !== '[object Object]') ? t : ''
    } catch (e3) { return '' }
  }
  function nameOf(p) {
    try { if (p && typeof p.getName === 'function') return String(p.getName().getString()) } catch (e0) {}
    try { if (p && p.name) return String(p.name) } catch (e1) {}
    try { if (p && p.scoreboardName) return String(p.scoreboardName) } catch (e2) {}
    return '플레이어'
  }
  function tell(p, text) { try { if (p && typeof p.tell === 'function') p.tell(String(text)) } catch (e) {} }
  function actionBar(p, text) { try { p.displayClientMessage(Text.of(String(text)), true) } catch (e) {} }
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
  function entityKey(ent) {
    try {
      var id = Number(ent.getId())
      if (isFinite(id)) return Math.floor(id)
    } catch (e0) {}
    return -1
  }
  function dist2(ax, az, bx, bz) {
    var dx = Number(ax) - Number(bx), dz = Number(az) - Number(bz)
    return dx * dx + dz * dz
  }
  function alive(p) {
    if (!p) return false
    try { if (typeof p.isAlive === 'function') return !!p.isAlive() } catch (e0) {}
    try { return Number(p.getHealth()) > 0 } catch (e1) {}
    return true
  }
  function isCreative(p) {
    try { if (typeof p.isCreative === 'function' && p.isCreative()) return true } catch (e0) {}
    return false
  }
  function cmd(server, c) {
    if (!server || typeof server.runCommandSilent !== 'function') return false
    try { server.runCommandSilent(String(c)); return true } catch (e) { return false }
  }
  function entityIdOf(ent) {
    try { return String(ent.type) } catch (e) {}
    return ''
  }

  // ── 파티 (FTB Teams) ───────────────────────────────────────────
  function partyMemberUuids(p) {
    var out = []
    if (!FTBTeamsAPI) return out
    try {
      var api = FTBTeamsAPI.api()
      if (!api || !api.isManagerLoaded()) return out
      var mgr = api.getManager()
      if (!mgr) return out
      var opt = mgr.getTeamForPlayer(p)
      if (!opt || !opt.isPresent()) return out
      var team = opt.get()
      if (!team || !team.isPartyTeam()) return out
      if (McTeamRank) {
        var ranks = [McTeamRank.OWNER, McTeamRank.OFFICER, McTeamRank.MEMBER]
        for (var i = 0; i < ranks.length; i++) {
          var map = team.getPlayersByRank(ranks[i])
          if (!map) continue
          var it = map.keySet().iterator()
          while (it.hasNext()) {
            var u = String(it.next())
            if (out.indexOf(u) < 0) out.push(u)
          }
        }
      }
      if (out.length === 0) {
        var set = team.getMembers()
        var it2 = set.iterator()
        while (it2.hasNext()) out.push(String(it2.next()))
      }
    } catch (e) { warnOnce('party', e) }
    return out
  }
  // 입장하는 본인 + 파티원(16블록 안 · RRPG 차원 · 살아 있음)
  function partyNear(server, p, radius) {
    var out = [p]
    var pu = uuidStr(p)
    var members = partyMemberUuids(p)
    if (!members || members.length <= 1) return out
    var players = playersOf(server)
    var r2 = Number(radius) * Number(radius)
    for (var i = 0; i < players.length; i++) {
      var q = players[i]
      if (!q || q === p || !isPlayerLike(q)) continue
      var qu = uuidStr(q)
      if (!qu || qu === pu) continue
      if (members.indexOf(qu) < 0) continue
      if (entityDimId(q) !== DIM) continue
      if (!alive(q)) continue
      if (dist2(q.x, q.z, p.x, p.z) > r2) continue
      out.push(q)
    }
    return out
  }

  // ── 아레나 플레이어 ────────────────────────────────────────────
  function arenaPlayers(server, extra) {
    var out = []
    var players = playersOf(server)
    var ex = (extra === undefined) ? 2 : Number(extra)
    var rr = A.r + ex
    var r2 = rr * rr
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p || !isPlayerLike(p)) continue
      if (entityDimId(p) !== DIM) continue
      if (!alive(p)) continue
      if (dist2(p.x, p.z, AX, AZ) > r2) continue
      out.push(p)
    }
    return out
  }

  // ── 파티클 · 소리 ──────────────────────────────────────────────
  var DUST_OK = true
  var DUST_CACHE = {}
  function makeDust(rgb, scale) {
    if (!DUST_OK || !DustCls || !Vec3fCls) return null
    if (!rgb || rgb.length < 3) return null
    var key = Math.round(rgb[0] * 40) + '_' + Math.round(rgb[1] * 40) + '_' + Math.round(rgb[2] * 40) + '_' + Math.round(scale * 10)
    if (DUST_CACHE[key] !== undefined) return DUST_CACHE[key]
    try {
      var v = new Vec3fCls(rgb[0], rgb[1], rgb[2])
      var d = new DustCls(v, scale)
      DUST_CACHE[key] = d
      return d
    } catch (e) {
      DUST_OK = false
      warnOnce('dust', e)
      DUST_CACHE[key] = null
      return null
    }
  }
  function particleByName(name) {
    if (!ParticleTypesCls) return null
    try {
      var pt = ParticleTypesCls[name]
      if (pt === undefined || pt === null) return null
      return pt
    } catch (e) { return null }
  }
  function sendP(level, pt, x, y, z, count, dx, dy, dz, speed) {
    if (!level || !pt) return
    try { level.sendParticles(pt, x, y, z, count, dx, dy, dz, speed) } catch (e) {}
  }
  function dustPoint(level, x, y, z, rgb, scale, fallback) {
    var d = makeDust(rgb, scale)
    if (d) { sendP(level, d, x, y, z, 1, 0, 0, 0, 0); return }
    var pt = particleByName(fallback || 'WITCH')
    if (pt) sendP(level, pt, x, y, z, 1, 0, 0, 0, 0)
  }
  function dustRing(level, cx, cy, cz, radius, points, rgb, scale, fallback, phase) {
    if (!(radius > 0) || !(points > 0)) return
    var ph = Number(phase) || 0
    for (var i = 0; i < points; i++) {
      var ang = PI2 * i / points + ph
      dustPoint(level, cx + Math.cos(ang) * radius, cy, cz + Math.sin(ang) * radius, rgb, scale, fallback)
    }
  }
  function dustArc(level, cx, cy, cz, radius, halfRad, dirRad, points, rgb, scale, fallback) {
    if (!(radius > 0) || !(points > 0)) return
    for (var i = 0; i < points; i++) {
      var t = points > 1 ? (i / (points - 1)) : 0.5
      var ang = dirRad - halfRad + (halfRad * 2) * t
      dustPoint(level, cx + Math.cos(ang) * radius, cy, cz + Math.sin(ang) * radius, rgb, scale, fallback)
    }
  }
  function dustBurst(level, x, y, z, count, rgb, scale, spread, fallback) {
    var d = makeDust(rgb, scale)
    if (d) { sendP(level, d, x, y, z, count, spread, spread, spread, 0.02); return }
    var pt = particleByName(fallback || 'WITCH')
    if (pt) sendP(level, pt, x, y, z, count, spread, spread, spread, 0.02)
  }
  function soundOf(name) {
    if (!SoundEventsCls) return null
    try {
      var ev = SoundEventsCls[name]
      if (ev === undefined || ev === null) return null
      try { if (typeof ev.value === 'function') ev = ev.value() } catch (e1) {}
      return ev
    } catch (e2) { return null }
  }
  function playSoundAt(level, name, vol, pitch, x, y, z) {
    try {
      var ev = soundOf(name)
      if (!ev || !level || typeof level.playSound !== 'function') return
      var src = SoundSourceCls ? SoundSourceCls.HOSTILE : null
      level.playSound(null, x, y, z, ev, src, vol, pitch)
    } catch (e) {}
  }

  // ── 패킷 (서버 → 클라) ─────────────────────────────────────────
  function fxTo(p, payload) {
    if (!p || typeof p.sendData !== 'function') return false
    try { p.sendData(CH_FX, payload); return true } catch (e) { warnOnce('fx', e); return false }
  }
  function fxArena(server, payload, extra) {
    var list = arenaPlayers(server, extra === undefined ? 4 : extra)
    for (var i = 0; i < list.length; i++) fxTo(list[i], payload)
    return list.length
  }
  function fxArenaRaw(list, payload) {
    if (!list) return
    for (var i = 0; i < list.length; i++) fxTo(list[i], payload)
  }

  // ── 블록 배치 ──────────────────────────────────────────────────
  function setBlock(level, x, y, z, id) {
    if (!level) return false
    try {
      if (BlockPosCls) { level.setBlock(new BlockPosCls(x, y, z), id, 3); return true }
    } catch (e0) {}
    try { level.getBlock(x, y, z).set(id); return true } catch (e1) {}
    return false
  }
  function blockIdAt(level, x, y, z) {
    if (!level) return ''
    try {
      var b = level.getBlock(x, y, z)
      if (b) {
        var id = String(b.id)
        var cut = id.indexOf('[')
        if (cut >= 0) id = id.substring(0, cut)
        return id
      }
    } catch (e0) {}
    return ''
  }
  function isArenaBuilt(level) {
    if (!level) return false
    return blockIdAt(level, AX, AY + 1, AZ) === 'minecraft:shroomlight' &&
      blockIdAt(level, AX, AY, AZ) === 'minecraft:crimson_nylium' &&
      blockIdAt(level, AX + 7, AY, AZ) === 'minecraft:mycelium'
  }

  // 아레나 「균사체 심장부」 자동 생성 (1회)
  function ensureArena(server) {
    if (!server) return false
    var level = server.getLevel(DIM)
    if (!level) return false
    if (isArenaBuilt(level)) return true
    cmd(server, 'execute in ' + DIM + ' run forceload add ' + (AX - 16) + ' ' + (AZ - 16) + ' ' + (AX + 16) + ' ' + (AZ + 16))
    var dx, dz, r, x, z, y, id, i, ang, mx, mz, ox, oz, ddx, ddz, k, cap, px
    // 바닥 (mycelium 반경 14 + 테두리) · 지지층 2겹
    for (dx = -16; dx <= 16; dx++) {
      for (dz = -16; dz <= 16; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r > A.outerR) continue
        x = AX + dx; z = AZ + dz
        setBlock(level, x, AY - 2, z, 'minecraft:deepslate')
        setBlock(level, x, AY - 1, z, 'minecraft:deepslate')
        if (r > A.r + 0.7) id = 'minecraft:deepslate_tiles'
        else if (r > A.r) id = 'minecraft:crying_obsidian'
        else if (r >= 9.7 && r < 10.4) id = 'minecraft:deepslate_tiles'
        else if (r >= 4.4 && r < 5.0) id = 'minecraft:crimson_nylium'
        else if (r < 1.6) id = 'minecraft:crimson_nylium'
        else id = 'minecraft:mycelium'
        setBlock(level, x, AY, z, id)
        ARENA_STAT.blocks++
        if (r <= A.r + 0.7) {
          for (y = AY + 1; y <= AY + 6; y++) setBlock(level, x, y, z, 'minecraft:air')
        }
      }
    }
    // 중앙 균사 심장 — 3×3 mycelium 둔덕 + shroomlight 심핵
    for (dx = -1; dx <= 1; dx++) {
      for (dz = -1; dz <= 1; dz++) {
        setBlock(level, AX + dx, AY + 1, AZ + dz, (dx === 0 && dz === 0) ? 'minecraft:shroomlight' : 'minecraft:mycelium')
      }
    }
    setBlock(level, AX, AY + 2, AZ, 'minecraft:crimson_hyphae')
    // 가장자리 거대 버섯 6그루 (남쪽 입장·퇴장 길은 비워 둔다 — 각도 60° 간격, 90° 없음)
    for (i = 0; i < A.mushroomCount; i++) {
      ang = PI2 * i / A.mushroomCount + Math.PI / 3
      mx = Math.round(AX + Math.cos(ang) * A.mushroomR)
      mz = Math.round(AZ + Math.sin(ang) * A.mushroomR)
      cap = (i % 2 === 0) ? 'minecraft:red_mushroom_block' : 'minecraft:brown_mushroom_block'
      for (k = 0; k <= 2; k++) setBlock(level, mx, AY + 1 + k, mz, 'minecraft:mushroom_stem')
      for (ddx = -1; ddx <= 1; ddx++) {
        for (ddz = -1; ddz <= 1; ddz++) {
          if (Math.abs(ddx) + Math.abs(ddz) <= 1) setBlock(level, mx + ddx, AY + 4, mz + ddz, cap)
        }
      }
      setBlock(level, mx, AY + 5, mz, cap)
      setBlock(level, mx, AY + 4, mz, cap)
    }
    // 남쪽 퇴장 포탈 — 자수정·발광석 원형 + 영혼랜턴 기둥 2개
    ox = AX + A.exit.dx; oz = AZ + A.exit.dz
    for (ddx = -2; ddx <= 2; ddx++) {
      for (ddz = -2; ddz <= 2; ddz++) {
        r = Math.sqrt(ddx * ddx + ddz * ddz)
        if (r > 2.2) continue
        id = r < 0.8 ? 'minecraft:glowstone' : (r < 1.6 ? 'minecraft:amethyst_block' : 'minecraft:deepslate_tiles')
        setBlock(level, ox + ddx, AY, oz + ddz, id)
        setBlock(level, ox + ddx, AY + 1, oz + ddz, 'minecraft:air')
      }
    }
    px = ox - 2
    setBlock(level, px, AY + 1, oz, 'minecraft:chiseled_deepslate')
    setBlock(level, px, AY + 2, oz, 'minecraft:soul_lantern')
    px = ox + 2
    setBlock(level, px, AY + 1, oz, 'minecraft:chiseled_deepslate')
    setBlock(level, px, AY + 2, oz, 'minecraft:soul_lantern')
    try { server.persistentData.putString(B.arenaKey, '1') } catch (ePk) {}
    ARENA_STAT.built++
    safe('arena_save', function () { console.info(TAG + ' 아레나 「균사체 심장부」 생성 완료 — (' + AX + ',' + AY + ',' + AZ + ') 반경 ' + A.r + ' · 블록 ' + ARENA_STAT.blocks) })
    return true
  }

  // ── 보스 속성 ──────────────────────────────────────────────────
  function attrHolder(name) {
    if (!AttributesCls) return null
    try { return AttributesCls[name] || null } catch (e) { return null }
  }
  function setModifier(ent, attrName, idPath, amount, op) {
    var holder = attrHolder(attrName)
    var id = rl(idPath)
    if (!holder || !id || !op) return false
    try { ent.removeAttribute(holder, id) } catch (e0) {
      try {
        var inst0 = ent.getAttribute(holder)
        if (inst0 && typeof inst0.removeModifier === 'function') inst0.removeModifier(id)
      } catch (e0b) {}
    }
    if (!amount) return true
    try { ent.modifyAttribute(holder, id, Number(amount), op); return true } catch (e1) {}
    try {
      var AM = loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
      var inst = ent.getAttribute(holder)
      if (AM && inst && typeof inst.addTransientModifier === 'function') {
        inst.addTransientModifier(new AM(id, Number(amount), op))
        return true
      }
    } catch (e2) { warnOnce('modifier_' + idPath, e2) }
    return false
  }
  function removeModifier(ent, attrName, idPath) {
    return setModifier(ent, attrName, idPath, 0, OP_ADD)
  }
  // 보스 스펙 재적용 — HP 16,000 · 방어 4 · 넉백 저항 0.8 (청크 재로드로 transient 모디파이어가 날아가도 복구)
  function ensureBossStats(ent) {
    if (!ent) return false
    var cur = 0
    try { cur = Number(ent.getMaxHealth()) } catch (e0) { cur = 0 }
    if (!(cur > 0)) cur = 100
    if (Math.abs(cur - B.hp) > 2) {
      removeModifier(ent, 'MAX_HEALTH', 'raks:boss_spore_hp')
      var baseCur = 0
      try { baseCur = Number(ent.getMaxHealth()) } catch (e1) { baseCur = 0 }
      if (!(baseCur > 0)) baseCur = 100
      setModifier(ent, 'MAX_HEALTH', 'raks:boss_spore_hp', (B.hp / baseCur) - 1, OP_MULT_BASE)
    }
    setModifier(ent, 'ARMOR', 'raks:boss_spore_armor', B.armor, OP_ADD)
    try {
      var attr = ent.getAttribute(attrHolder('KNOCKBACK_RESISTANCE'))
      if (attr && typeof attr.setBaseValue === 'function') attr.setBaseValue(B.knockbackResist)
    } catch (eKb) {
      setModifier(ent, 'KNOCKBACK_RESISTANCE', 'raks:boss_spore_kb', B.knockbackResist, OP_ADD)
    }
    try {
      var maxNow = Number(ent.getMaxHealth())
      if (maxNow > 0 && Number(ent.getHealth()) < maxNow) ent.setHealth(maxNow)
    } catch (e2) {}
    return true
  }
  function applyBossData(ent) {
    if (!ent) return
    try {
      ent.persistentData.putInt('raks_rpg_mob_level', B.level)
      ent.persistentData.putInt('raks_rpg_mob_zone', B.zone)
      ent.persistentData.putString('raks_rpg_mob_kind', B.kind)
    } catch (e0) {}
    try { ent.addTag(B.tag) } catch (e1) {}
    try { ent.addTag(B.tagBoss) } catch (e2) {}
    try { if (typeof ent.setCustomName === 'function') ent.setCustomName(Text.of(B.name)) } catch (e3) {}
    try { if (typeof ent.setCustomNameVisible === 'function') ent.setCustomNameVisible(false) } catch (e3b) {}
    try { if (typeof ent.setPersistenceRequired === 'function') ent.setPersistenceRequired() } catch (e3c) {}
    ensureBossStats(ent)
  }

  // ── 엔티티 탐색 · 정리 ─────────────────────────────────────────
  function allEntitiesOf(level) {
    var out = []
    if (!level) return out
    try { collectInto(level.getAllEntities(), out) } catch (e) {}
    return out
  }
  // 방금 소환한 소환수 — 아직 레벨 표식(raks_rpg_mob_level)이 없는 개체를 고른다
  function findNewAddNear(level, x, y, z, radius) {
    var all = allEntitiesOf(level)
    var best = null
    var bestD = radius * radius
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !hasTag(e, B.tagAdd)) continue
      try { if (typeof e.isRemoved === 'function' && e.isRemoved()) continue } catch (eR) {}
      var lv = 0
      try { lv = Number(e.persistentData.getInt('raks_rpg_mob_level')) } catch (eL) { lv = 0 }
      if (lv > 0) continue
      var dx = Number(e.x) - x, dy = Number(e.y) - y, dz = Number(e.z) - z
      var d = dx * dx + dy * dy + dz * dz
      if (d <= bestD) { bestD = d; best = e }
    }
    return best
  }
  function findTaggedNear(level, tag, x, y, z, radius) {
    var all = allEntitiesOf(level)
    var best = null
    var bestD = radius * radius
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e) continue
      if (!hasTag(e, tag)) continue
      try { if (typeof e.isRemoved === 'function' && e.isRemoved()) continue } catch (eR) {}
      var dx = Number(e.x) - x, dy = Number(e.y) - y, dz = Number(e.z) - z
      var d = dx * dx + dy * dy + dz * dz
      if (d <= bestD) { bestD = d; best = e }
    }
    return best
  }
  function discardTagged(level, tag) {
    if (!level) return 0
    var all = allEntitiesOf(level)
    var n = 0
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !hasTag(e, tag)) continue
      try { e.discard(); n++ } catch (eD) {}
    }
    return n
  }
  function cleanupAdds(level) {
    return discardTagged(level, B.tagAdd)
  }
  function aliveAddCount(level) {
    var all = allEntitiesOf(level)
    var n = 0
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !hasTag(e, B.tagAdd)) continue
      try { if (typeof e.isRemoved === 'function' && e.isRemoved()) continue } catch (eR) {}
      if (alive(e)) n++
    }
    return n
  }

  // ── 보스바 ─────────────────────────────────────────────────────
  function bossbarStart(server, names) {
    cmd(server, 'bossbar remove ' + BOSSBAR_ID)
    cmd(server, 'bossbar add ' + BOSSBAR_ID + ' {"text":"' + B.name + '","color":"light_purple"}')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' color purple')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' style notched_10')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' max ' + B.hp)
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' value ' + B.hp)
    bossbarPlayers(server, names)
  }
  function bossbarPlayers(server, names) {
    if (!names || names.length === 0) return
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' players ' + names.join(' '))
  }
  function bossbarUpdate(server) {
    if (!FIGHT) return
    var hp = 0
    try { hp = Math.max(0, Math.round(Number(FIGHT.boss.getHealth()))) } catch (e0) { hp = 0 }
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' value ' + hp)
  }
  function removeBossbar(server) {
    cmd(server, 'bossbar remove ' + BOSSBAR_ID)
  }

  // ── 보스 소환 · 전투 시작 ──────────────────────────────────────
  function spawnBoss(server) {
    if (!server || FIGHT) return null
    var level = server.getLevel(DIM)
    if (!level) return null
    ensureArena(server)
    discardTagged(level, B.tagBoss)
    var sx = AX + A.spawn.dx + 0.5
    var sy = AY + 1
    var sz = AZ + A.spawn.dz + 0.5
    var nbt = '{Tags:["' + B.tag + '","' + B.tagBoss + '"],CustomName:\'{"text":"' + B.name + '"}\',PersistenceRequired:1b}'
    cmd(server, 'execute in ' + DIM + ' run summon ' + B.id + ' ' + sx + ' ' + sy + ' ' + sz + ' ' + nbt)
    var ent = findTaggedNear(level, B.tagBoss, sx, sy, sz, 8)
    if (!ent) {
      safe('spawn_fail', function () { console.error(TAG + ' 보스 소환 실패 — summon 후 엔티티를 찾지 못했습니다 (' + sx + ',' + sy + ',' + sz + ')') })
      return null
    }
    applyBossData(ent)
    return ent
  }
  function startFight(server, boss) {
    if (!server || !boss) return false
    var base = AY + 1
    FIGHT = {
      server: server,
      boss: boss,
      key: entityKey(boss),
      phase: 1,
      startTick: TICK,
      hpMax: B.hp,
      cd: {
        slam: TICK + 30, sweep: TICK + 70, barrage: TICK + 110,
        summon: TICK + 60, quake: TICK + 100, nova: TICK + 140
      },
      nextDecide: TICK + 30,
      cast: null,
      invulnUntil: 0,
      participants: {},
      participantNames: [],
      barKey: '',
      deaths: 0,
      emptyTicks: 0,
      lastDeathTick: -1,
      baseY: base
    }
    bossbarStart(server, [])
    refreshParticipants(server)
    fxArena(server, { act: 'phase', phase: 1, title: B.name, sub: '4구역 늪지 · Lv.20 보스', color: 0xB07CFF }, 4)
    playSoundAt(server.getLevel(DIM), 'ENTITY_IRON_GOLEM_ATTACK', 1.0, 0.6, AX, AY + 1, AZ)
    return true
  }
  function spawnAndStart(server) {
    var b = spawnBoss(server)
    if (!b) return false
    return startFight(server, b)
  }
  function refreshParticipants(server) {
    if (!FIGHT) return []
    var list = arenaPlayers(server, 2)
    var map = {}
    var names = []
    var i
    for (i = 0; i < list.length; i++) {
      var p = list[i]
      var u = uuidStr(p) || nameOf(p)
      map[u] = p
      names.push(nameOf(p))
    }
    names.sort()
    FIGHT.participants = map
    var key = names.join(',')
    if (key !== FIGHT.barKey) {
      FIGHT.barKey = key
      FIGHT.participantNames = names
      bossbarPlayers(server, names)
    }
    if (list.length === 0) {
      FIGHT.emptyTicks += 10
      if (FIGHT.emptyTicks >= 40) {
        endFight(server, FIGHT.deaths > 0 ? 'wipe' : 'leave')
      }
    } else {
      FIGHT.emptyTicks = 0
    }
    return list
  }

  // ── 패턴 선택 ──────────────────────────────────────────────────
  function choosePattern(phase) {
    if (!FIGHT) return null
    var order = Number(phase) === 2 ? S.PRIORITY_P2 : S.PRIORITY_P1
    for (var i = 0; i < order.length; i++) {
      var id = order[i]
      if (!PAT[id]) continue
      var ready = Number(FIGHT.cd[id]) || 0
      if (TICK >= ready) return id
    }
    return null
  }
  function castColorA(phase) { return Number(phase) === 2 ? COL.p2a : COL.p1a }
  function castColorB(phase) { return Number(phase) === 2 ? COL.p2b : COL.p1b }

  function nearestArenaPlayer(server) {
    var list = arenaPlayers(server, 2)
    if (!list.length) return null
    var best = null
    var bestD = 1e18
    var bx = 0, bz = 0
    try { bx = Number(FIGHT.boss.x); bz = Number(FIGHT.boss.z) } catch (e0) {}
    for (var i = 0; i < list.length; i++) {
      var d = dist2(list[i].x, list[i].z, bx, bz)
      if (d < bestD) { bestD = d; best = list[i] }
    }
    return best
  }

  function startCast(server, type) {
    var def = PAT[type]
    if (!def || !FIGHT) return null
    var mult = FIGHT.phase === 2 ? S.PHASE2_CD_MULT : 1
    FIGHT.cd[type] = TICK + Math.round(def.cdTicks * mult)
    var cast = {
      type: type, phase: FIGHT.phase, startTick: TICK,
      resolveTick: TICK + def.telegraph, endTick: TICK + def.telegraph,
      done: false, waveDone: {}, data: {}
    }
    var boss = FIGHT.boss
    var bx = Number(boss.x), bz = Number(boss.z)
    if (type === 'slam') {
      var tgt = nearestArenaPlayer(server)
      var tx = bx, tz = bz + 4
      if (tgt) { tx = Number(tgt.x); tz = Number(tgt.z) }
      // 장판 중심을 아레나 안으로 클램프
      var ddx = tx - AX, ddz = tz - AZ
      var dd = Math.sqrt(ddx * ddx + ddz * ddz)
      var maxR = A.r - 2.5
      if (dd > maxR) { ddx = ddx / dd * maxR; ddz = ddz / dd * maxR; tx = AX + ddx; tz = AZ + ddz }
      cast.data.cx = tx; cast.data.cz = tz
      fxArena(server, { act: 'warn', title: def.name, sub: '원형 4.0블록 장판 — 밖으로!', color: 0xB07CFF }, 4)
      actionBarArena(server, '§d[균사체 포자 군주] §f포자 내려찍기! 원형 장판을 벗어나세요.')
    } else if (type === 'sweep') {
      var yaw = 0
      try { yaw = (typeof boss.getYaw === 'function') ? (Number(boss.getYaw()) || 0) : (Number(boss.getYRot()) || 0) } catch (eY) { yaw = 0 }
      var rad = yaw * DEG
      cast.data.dirx = -Math.sin(rad)
      cast.data.dirz = Math.cos(rad)
      cast.data.dirRad = Math.atan2(cast.data.dirz, cast.data.dirx)
      fxArena(server, { act: 'warn', title: def.name, sub: '전방 120° 부채꼴 — 보스 뒤·옆으로!', color: 0xB07CFF }, 4)
      actionBarArena(server, '§d[균사체 포자 군주] §f균사 뿌리 휩쓸기! 전방 부채꼴을 피하세요.')
    } else if (type === 'barrage') {
      cast.data.shots = []
      cast.endTick = cast.resolveTick + def.waveGap * (def.waves - 1) + 14
      fxArena(server, { act: 'warn', title: def.name, sub: '방사형 12발 × 3파 — 탄 사이 빈틈으로!', color: 0xB07CFF }, 4)
      actionBarArena(server, '§d[균사체 포자 군주] §f독포자 탄막! 12발이 3파로 퍼집니다.')
    } else if (type === 'summon') {
      fxArena(server, { act: 'warn', title: def.name, sub: '붉은 포자쟁이 · 늪지 좀비 소환', color: 0xFF3D8E }, 4)
      actionBarArena(server, '§c[균사체 포자 군주] §f포자 소환 — 소환수를 정리하세요!')
    } else if (type === 'quake') {
      var last = def.rings.length - 1
      cast.endTick = cast.resolveTick + def.waveGap * last + 2
      fxArena(server, { act: 'warn', title: def.name, sub: '연속 도넛 장판 3중 — 틈으로!', color: 0xFF3D8E }, 4)
      actionBarArena(server, '§c[균사체 포자 군주] §f균사 지진! 도넛 3중 장판이 밀려옵니다.')
    } else if (type === 'nova') {
      var safe = []
      var baseAng = Math.random() * PI2
      var i
      for (i = 0; i < def.safeCount; i++) {
        var jitter = (Math.random() - 0.5) * 0.5
        var ang = baseAng + i * (PI2 / def.safeCount) + jitter
        var sx = AX + Math.cos(ang) * def.safeRingR
        var sz = AZ + Math.sin(ang) * def.safeRingR
        safe.push({ x: sx, z: sz, r: def.safeR })
      }
      cast.data.safe = safe
      cast.data.burstSeed = Math.floor(Math.random() * 1000)
      fxArena(server, { act: 'warn', title: def.name, sub: '2.5초 안에 청록 안전 구역으로!', color: 0xFF3D8E }, 4)
      actionBarArena(server, '§c[균사체 포자 군주] §f광역 포자 폭발! 청록 원 안으로 즉시 이동!')
    }
    FIGHT.cast = cast
    playSoundAt(server.getLevel(DIM), 'ENTITY_IRON_GOLEM_HURT', 1.0, type === 'nova' ? 0.5 : 0.8, bx, AY + 1, bz)
    return cast
  }
  function actionBarArena(server, text) {
    var list = arenaPlayers(server, 4)
    for (var i = 0; i < list.length; i++) actionBar(list[i], text)
  }

  // ── 피해 · 상태이상 ────────────────────────────────────────────
  function damagePlayer(p, amount, boss) {
    if (!p || !alive(p)) return false
    if (isCreative(p)) return false
    try {
      if (typeof p.damageSources === 'function' && typeof p.hurt === 'function') {
        var src = p.damageSources().mobAttack(boss)
        if (src) return !!p.hurt(src, amount)
      }
    } catch (e0) {}
    try { if (typeof p.hurt === 'function') return !!p.hurt(amount) } catch (e1) {}
    return false
  }
  function effectGive(server, p, effectId, seconds, amplifier) {
    if (!p) return
    cmd(server, 'execute in ' + DIM + ' run effect give ' + nameOf(p) + ' ' + effectId + ' ' + seconds + ' ' + amplifier + ' true')
  }
  function knockFrom(p, fromX, fromZ, strength, up) {
    if (!p) return
    try {
      var dx = Number(p.x) - Number(fromX), dz = Number(p.z) - Number(fromZ)
      var len = Math.sqrt(dx * dx + dz * dz)
      if (!(len > 0.0001)) { dx = 0; dz = 1; len = 1 }
      var h = Number(strength) || 0
      p.setDeltaMovement((dx / len) * h, Number(up) || 0, (dz / len) * h)
    } catch (e) {}
  }
  function slowPlayer(server, p, ticks) {
    effectGive(server, p, 'minecraft:slowness', Math.max(1, Math.round(ticks / 20)), 0)
  }
  function poisonPlayer(server, p, ticks, amp) {
    effectGive(server, p, 'minecraft:poison', Math.max(1, Math.round(ticks / 20)), amp || 0)
  }

  // ── 패턴 처리 ──────────────────────────────────────────────────
  function progressCast(server, cast) {
    if (!cast) return
    var now = TICK
    var type = cast.type
    var level = server.getLevel(DIM)
    var c1 = castColorA(cast.phase)
    var c2 = castColorB(cast.phase)
    var def = PAT[type]
    var elapsed = now - cast.startTick
    var i, list, p, ang, r, d, w, k, shots, waveTick, ring, mid
    if (type === 'slam') {
      if (!cast.done) {
        if (elapsed % 2 === 0) {
          dustRing(level, cast.data.cx, AY + 0.15, cast.data.cz, def.radius, 22, c1, 1.7, 'WITCH', 0)
          dustRing(level, cast.data.cx, AY + 0.15, cast.data.cz, def.radius * 0.55, 11, c2, 1.2, 'END_ROD', 0.5)
        }
        if (now >= cast.resolveTick) {
          cast.done = true
          list = arenaPlayers(server, 2)
          for (i = 0; i < list.length; i++) {
            p = list[i]
            if (dist2(p.x, p.z, cast.data.cx, cast.data.cz) <= def.radius * def.radius) {
              damagePlayer(p, def.damage, FIGHT ? FIGHT.boss : null)
              knockFrom(p, cast.data.cx, cast.data.cz, 0.45, def.knockUp * 0.3)
            }
          }
          dustBurst(level, cast.data.cx, AY + 0.4, cast.data.cz, 36, c2, 2.0, 3.6, 'WITCH')
          dustRing(level, cast.data.cx, AY + 0.2, cast.data.cz, def.radius, 26, COL.p2b, 2.2, 'WITCH', 0)
          playSoundAt(level, 'ENTITY_GENERIC_EXPLODE', 1.0, 1.2, cast.data.cx, AY + 0.5, cast.data.cz)
          fxArena(server, { act: 'shake', power: 0.7, ms: 240 }, 4)
          cast.endTick = now
        }
      }
      return
    }
    if (type === 'sweep') {
      if (!cast.done) {
        var half = def.halfAngleDeg * DEG
        if (elapsed % 2 === 0) {
          dustArc(level, AX + A.spawn.dx, AY + 0.15, AZ + A.spawn.dz, def.range * 0.98, half, cast.data.dirRad, 26, c1, 1.7, 'WITCH')
          dustArc(level, AX + A.spawn.dx, AY + 0.15, AZ + A.spawn.dz, def.range * 0.5, half, cast.data.dirRad, 14, c2, 1.2, 'END_ROD')
        }
        if (now >= cast.resolveTick) {
          cast.done = true
          var boss = FIGHT ? FIGHT.boss : null
          var ox = boss ? Number(boss.x) : AX
          var oz = boss ? Number(boss.z) : AZ
          list = arenaPlayers(server, 2)
          for (i = 0; i < list.length; i++) {
            p = list[i]
            var px = Number(p.x) - ox, pz = Number(p.z) - oz
            var pd = Math.sqrt(px * px + pz * pz)
            if (pd > def.range) continue
            if (pd < 1.2) { hitSweep(server, p, ox, oz, def); continue }
            var da = Math.atan2(pz, px) - cast.data.dirRad
            while (da > Math.PI) da -= PI2
            while (da < -Math.PI) da += PI2
            if (Math.abs(da) <= half) hitSweep(server, p, ox, oz, def)
          }
          // 부채꼴 파도 파티클
          for (i = 0; i < 3; i++) {
            dustArc(level, ox, AY + 0.2, oz, def.range * (0.55 + i * 0.2), half, cast.data.dirRad, 22, i === 2 ? COL.p2b : c2, 2.0, 'WITCH')
          }
          playSoundAt(level, 'ENTITY_IRON_GOLEM_ATTACK', 1.0, 0.7, ox, AY + 1, oz)
          cast.endTick = now
        }
      }
      return
    }
    if (type === 'barrage') {
      if (now < cast.resolveTick) {
        if (elapsed % 2 === 0) {
          var bb = FIGHT ? FIGHT.boss : null
          if (bb) dustRing(level, Number(bb.x), AY + 2.4, Number(bb.z), 1.1, 10, c2, 1.3, 'GLOW', 0)
        }
        return
      }
      var tel = now - cast.resolveTick
      for (w = 0; w < def.waves; w++) {
        if (tel === w * def.waveGap) {
          if (!cast.waveDone['w' + w]) {
            cast.waveDone['w' + w] = true
            var bo = FIGHT ? FIGHT.boss : null
            var bx0 = bo ? Number(bo.x) : AX
            var bz0 = bo ? Number(bo.z) : AZ
            var by0 = bo ? Number(bo.y) + 1.2 : AY + 1.2
            var off = w * def.waveRotDeg * DEG
            for (k = 0; k < def.perWave; k++) {
              var a2 = off + PI2 * k / def.perWave
              cast.data.shots.push({
                x: bx0, z: bz0, y: by0,
                dx: Math.cos(a2) * def.speedPerTick, dz: Math.sin(a2) * def.speedPerTick,
                dist: 0, hit: false, wave: w
              })
            }
            playSoundAt(level, 'ENTITY_BLAZE_SHOOT', 0.8, 1.4, bx0, by0, bz0)
          }
        }
      }
      shots = cast.data.shots
      list = arenaPlayers(server, 2)
      for (i = 0; i < shots.length; i++) {
        var s = shots[i]
        if (s.hit) continue
        s.x += s.dx; s.z += s.dz; s.dist += def.speedPerTick
        if (s.dist > def.range) { s.hit = true; continue }
        dustPoint(level, s.x, s.y, s.z, (i % 2 === 0) ? c2 : COL.p2b, 1.3, 'SPORE_BLOSSOM_AIR')
        for (var j = 0; j < list.length; j++) {
          p = list[j]
          if (!alive(p)) continue
          if (dist2(s.x, s.z, p.x, p.z) <= def.hitR * def.hitR) {
            s.hit = true
            damagePlayer(p, def.damage, FIGHT ? FIGHT.boss : null)
            poisonPlayer(server, p, def.poisonTicks, 0)
            dustBurst(level, s.x, s.y, s.z, 6, COL.p2b, 1.6, 0.4, 'SPORE_BLOSSOM_AIR')
            break
          }
        }
      }
      return
    }
    if (type === 'summon') {
      if (!cast.done) {
        if (elapsed % 2 === 0) {
          for (i = 0; i < 3; i++) {
            ang = PI2 * i / 3 + elapsed * 0.08
            dustRing(level, AX + Math.cos(ang) * 4.5, AY + 0.2, AZ + Math.sin(ang) * 4.5, 1.0, 8, c2, 1.4, 'WITCH', 0)
          }
        }
        if (now >= cast.resolveTick) {
          cast.done = true
          doSummon(server, cast)
          cast.endTick = now
        }
      }
      return
    }
    if (type === 'quake') {
      var rings = def.rings
      for (w = 0; w < rings.length; w++) {
        waveTick = cast.resolveTick + w * def.waveGap
        ring = rings[w]
        mid = (ring[0] + ring[1]) / 2
        if (now >= waveTick - def.telegraph && now < waveTick && elapsed % 2 === 0) {
          dustRing(level, AX, AY + 0.15, AZ, ring[0], 20, c2, 1.5, 'WITCH', 0)
          dustRing(level, AX, AY + 0.15, AZ, ring[1], 26, c1, 1.8, 'WITCH', 0)
          dustRing(level, AX, AY + 0.15, AZ, mid, 22, c2, 1.2, 'END_ROD', 0.4)
        }
        if (now >= waveTick && !cast.waveDone['q' + w]) {
          cast.waveDone['q' + w] = true
          list = arenaPlayers(server, 2)
          for (i = 0; i < list.length; i++) {
            p = list[i]
            d = Math.sqrt(dist2(p.x, p.z, AX, AZ))
            if (d >= ring[0] - 0.15 && d <= ring[1] + 0.15) {
              damagePlayer(p, def.damage, FIGHT ? FIGHT.boss : null)
              slowPlayer(server, p, def.slowTicks)
            }
          }
          // 솟아오르는 균사 파동
          for (k = 0; k < 30; k++) {
            ang = PI2 * k / 30
            dustPoint(level, AX + Math.cos(ang) * mid, AY + 0.6, AZ + Math.sin(ang) * mid, COL.p2b, 2.1, 'WITCH')
            dustPoint(level, AX + Math.cos(ang) * mid, AY + 1.2, AZ + Math.sin(ang) * mid, COL.p2a, 1.6, 'WITCH')
          }
          playSoundAt(level, 'ENTITY_IRON_GOLEM_STEP', 1.2, 0.5, AX, AY + 0.5, AZ)
          fxArena(server, { act: 'shake', power: 0.8, ms: 260 }, 4)
        }
      }
      if (now >= cast.endTick) cast.done = true
      return
    }
    if (type === 'nova') {
      if (!cast.done) {
        var safe = cast.data.safe || []
        if (elapsed % 2 === 0) {
          // 전장 위험 — 진홍/마젠타가 아레나를 휩쓴다
          dustRing(level, AX, AY + 0.15, AZ, A.r - 0.6, 40, c1, 1.8, 'WITCH', 0)
          dustRing(level, AX, AY + 0.15, AZ, A.r * 0.55, 24, c2, 1.4, 'WITCH', 0.3)
          dustRing(level, AX, AY + 0.15, AZ, A.r * 0.28, 14, c1, 1.3, 'WITCH', 0.6)
          for (i = 0; i < 4; i++) {
            var ra = Math.random() * PI2
            var rr = Math.random() * (A.r - 1)
            dustBurst(level, AX + Math.cos(ra) * rr, AY + 0.5, AZ + Math.sin(ra) * rr, 3, c2, 1.5, 0.8, 'WITCH')
          }
          // 청록 안전 구역 3곳
          for (i = 0; i < safe.length; i++) {
            dustRing(level, safe[i].x, AY + 0.2, safe[i].z, safe[i].r, 18, COL.safe, 2.0, 'GLOW', 0)
            dustRing(level, safe[i].x, AY + 0.2, safe[i].z, safe[i].r * 0.6, 10, COL.safeEdge, 1.4, 'END_ROD', 0.5)
            dustPoint(level, safe[i].x, AY + 1.6, safe[i].z, COL.safeEdge, 2.2, 'GLOW')
          }
        }
        if (now >= cast.resolveTick) {
          cast.done = true
          list = arenaPlayers(server, 2)
          for (i = 0; i < list.length; i++) {
            p = list[i]
            var isSafe = false
            for (var sidx = 0; sidx < safe.length; sidx++) {
              if (dist2(p.x, p.z, safe[sidx].x, safe[sidx].z) <= safe[sidx].r * safe[sidx].r) { isSafe = true; break }
            }
            if (isSafe) {
              actionBar(p, '§b[안전 구역] §f포자 폭발을 버텨냈습니다!')
              dustBurst(level, p.x, AY + 0.7, p.z, 10, COL.safeEdge, 1.8, 0.5, 'GLOW')
            } else {
              damagePlayer(p, def.damage, FIGHT ? FIGHT.boss : null)
              poisonPlayer(server, p, def.poisonTicks, 1)
              actionBar(p, '§c[균사체 포자 군주] §f광역 포자 폭발에 휩쓸렸습니다!')
            }
          }
          dustBurst(level, AX, AY + 0.8, AZ, 70, COL.p2b, 2.4, 11, 'WITCH')
          dustBurst(level, AX, AY + 1.2, AZ, 40, COL.p2a, 2.0, 10, 'WITCH')
          playSoundAt(level, 'ENTITY_GENERIC_EXPLODE', 1.4, 0.7, AX, AY + 1, AZ)
          fxArena(server, { act: 'shake', power: 1.1, ms: 340 }, 4)
          fxArena(server, { act: 'burst', color: 0xFF3D8E }, 4)
          cast.endTick = now
        }
      }
      return
    }
  }
  function hitSweep(server, p, ox, oz, def) {
    damagePlayer(p, def.damage, FIGHT ? FIGHT.boss : null)
    knockFrom(p, ox, oz, def.knock * 0.32, 0.28)
    slowPlayer(server, p, def.slowTicks)
  }

  // 포자 소환 — 붉은 포자쟁이 2 + 늪지 좀비 1 (생존 최대 4마리)
  function doSummon(server, cast) {
    var def = PAT.summon
    var level = server.getLevel(DIM)
    if (!level) return 0
    var aliveNow = aliveAddCount(level)
    var room = def.maxAdds - aliveNow
    if (room <= 0) {
      actionBarArena(server, '§7[균사체 포자 군주] 소환수 상한(4마리) — 더 소환하지 않습니다.')
      return 0
    }
    var plan = []
    var i
    for (i = 0; i < def.redSporelings && plan.length < room; i++) plan.push({ mob: 'cnb:sporeling', name: '붉은 포자쟁이', red: true })
    for (i = 0; i < def.zombies && plan.length < room; i++) plan.push({ mob: 'minecraft:zombie', name: '늪지 좀비', red: false })
    var added = 0
    for (i = 0; i < plan.length; i++) {
      var ang = PI2 * i / Math.max(1, plan.length) + Math.random() * 0.6
      var rr = 4.0 + Math.random() * 2.0
      var nx = AX + Math.cos(ang) * rr
      var nz = AZ + Math.sin(ang) * rr
      var nbt
      if (plan[i].red) {
        nbt = '{Tags:["' + B.tagAdd + '","rrpg_zone_spawn"],SporelingType:"cnb:red_nether",' +
          'CustomName:\'{"text":"' + plan[i].name + '"}\',PersistenceRequired:1b,' +
          'attributes:[{id:"minecraft:generic.max_health",base:' + def.addHp + 'd},{id:"minecraft:generic.attack_damage",base:' + def.addAtk + 'd},' +
          '{id:"minecraft:generic.movement_speed",base:0.28d}]}'
      } else {
        nbt = '{Tags:["' + B.tagAdd + '","rrpg_zone_spawn"],' +
          'CustomName:\'{"text":"' + plan[i].name + '"}\',PersistenceRequired:1b,' +
          'attributes:[{id:"minecraft:generic.max_health",base:' + def.addHp + 'd},{id:"minecraft:generic.attack_damage",base:' + def.addAtk + 'd},' +
          '{id:"minecraft:generic.movement_speed",base:0.26d}]}'
      }
      cmd(server, 'execute in ' + DIM + ' run summon ' + plan[i].mob + ' ' + nx.toFixed(2) + ' ' + (AY + 1) + ' ' + nz.toFixed(2) + ' ' + nbt)
      var e = findNewAddNear(level, nx, AY + 1, nz, 3.5)
      if (e) {
        try {
          e.persistentData.putInt('raks_rpg_mob_level', def.addLevel)
          e.persistentData.putInt('raks_rpg_mob_zone', 4)
          e.persistentData.putString('raks_rpg_mob_kind', 'hostile')
        } catch (ePd) {}
        added++
      }
    }
    dustBurst(level, AX, AY + 0.6, AZ, 30, COL.p2b, 1.8, 5, 'WITCH')
    if (added > 0) actionBarArena(server, '§c[균사체 포자 군주] §f소환수 ' + added + '마리가 나타났습니다!')
    return added
  }

  // ── 2페이즈 전환 ───────────────────────────────────────────────
  function enterPhase2(server) {
    if (!FIGHT || FIGHT.phase === 2) return
    FIGHT.phase = 2
    FIGHT.invulnUntil = TICK + B.invulnTicks
    FIGHT.cast = null
    FIGHT.nextDecide = TICK + B.invulnTicks + 10
    var t = TICK + B.invulnTicks
    FIGHT.cd.slam = t + 20
    FIGHT.cd.sweep = t + 50
    FIGHT.cd.barrage = t + 80
    FIGHT.cd.summon = t + 30
    FIGHT.cd.quake = t + 70
    FIGHT.cd.nova = t + 120
    var level = server.getLevel(DIM)
    var bx = AX, bz = AZ
    try { bx = Number(FIGHT.boss.x); bz = Number(FIGHT.boss.z) } catch (e0) {}
    // 진홍 / 네온 마젠타 파티클 전환
    dustRing(level, bx, AY + 0.2, bz, 2.4, 26, COL.p2a, 2.2, 'WITCH', 0)
    dustRing(level, bx, AY + 0.2, bz, 4.2, 34, COL.p2b, 2.0, 'WITCH', 0.5)
    dustBurst(level, bx, AY + 2.5, bz, 60, COL.p2b, 2.4, 3.0, 'WITCH')
    dustBurst(level, bx, AY + 3.2, bz, 40, COL.p2a, 2.2, 2.4, 'CRIMSON_SPORE')
    playSoundAt(level, 'ENTITY_WARDEN_ROAR', 1.4, 1.1, bx, AY + 1.5, bz)
    fxArena(server, { act: 'phase', phase: 2, title: '광폭화', sub: '균사체 포자 군주 — 진홍빛 포자 폭주', color: 0xFF3D8E }, 4)
    fxArena(server, { act: 'shake', power: 1.0, ms: 600 }, 4)
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' color red')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' name {"text":"광폭화 · ' + B.name + '","color":"red"}')
    var list = arenaPlayers(server, 4)
    for (var i = 0; i < list.length; i++) tell(list[i], '§c§l[균사체 포자 군주] §r§c광폭화! 2초 무적 포효 뒤 진홍빛 포자가 끓어오릅니다.')
  }
  function checkPhase2(server) {
    if (!FIGHT || FIGHT.phase !== 1) return
    var hp = 0
    try { hp = Number(FIGHT.boss.getHealth()) } catch (e0) { hp = 0 }
    if (hp <= B.hp * B.phase2Ratio) enterPhase2(server)
  }

  // ── 전투 틱 ────────────────────────────────────────────────────
  function tickExitPortal(server) {
    var players = playersOf(server)
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p || !isPlayerLike(p)) continue
      if (entityDimId(p) !== DIM) continue
      if (!alive(p)) continue
      if (!S.inExit(p.x, p.z, 0)) continue
      tpToPad(server, p)
      actionBar(p, '§b[퇴장 포탈] §f텔포진으로 복귀했습니다.')
    }
  }
  function tickFight(server) {
    if (!FIGHT) return
    var boss = FIGHT.boss
    var okBoss = false
    try { okBoss = !!boss && !(typeof boss.isRemoved === 'function' && boss.isRemoved()) && Number(boss.getHealth()) > 0 } catch (e0) { okBoss = false }
    if (!okBoss) { endFight(server, 'gone'); return }
    if (TICK - FIGHT.startTick >= B.timeLimitTicks) { endFight(server, 'timeout'); return }
    if (TICK % 5 === 0) tickExitPortal(server)
    if (!FIGHT) return
    if (TICK % 10 === 0) {
      refreshParticipants(server)
      if (!FIGHT) return
      checkPhase2(server)
      if (!FIGHT) return
      bossbarUpdate(server)
    }
    if (TICK % 20 === 0) ensureBossStats(boss)
    if (FIGHT.cast) {
      progressCast(server, FIGHT.cast)
      if (FIGHT.cast && TICK >= FIGHT.cast.endTick) {
        FIGHT.cast = null
        FIGHT.nextDecide = TICK + 8
      }
      return
    }
    if (TICK < FIGHT.invulnUntil) return
    if (TICK >= FIGHT.nextDecide) {
      var next = choosePattern(FIGHT.phase)
      if (next) startCast(server, next)
      else FIGHT.nextDecide = TICK + 10
    }
  }

  // ── 보상 지급 ──────────────────────────────────────────────────
  function randInt(min, max) {
    var lo = Math.floor(Number(min) || 0)
    var hi = Math.floor(Number(max) || lo)
    if (hi <= lo) return lo
    return lo + Math.floor(Math.random() * (hi - lo + 1))
  }
  function rollRewards(isFirstKill) {
    var out = []
    var i, g, c
    for (i = 0; i < S.REWARD.guaranteed.length; i++) {
      g = S.REWARD.guaranteed[i]
      out.push({ id: g.id, count: randInt(g.min, g.max) })
    }
    for (i = 0; i < S.REWARD.chance.length; i++) {
      c = S.REWARD.chance[i]
      if (Math.random() < c.chance) out.push({ id: c.id, count: randInt(c.min, c.max) })
    }
    if (isFirstKill) {
      for (i = 0; i < S.REWARD.firstKill.length; i++) {
        g = S.REWARD.firstKill[i]
        out.push({ id: g.id, count: randInt(g.min, g.max) })
      }
    }
    return out
  }
  function invOf(p) {
    if (!p) return null
    try { if (p.inventory) return p.inventory } catch (e0) {}
    try { if (typeof p.getInventory === 'function') return p.getInventory() } catch (e1) {}
    return null
  }
  function giveItem(p, id, count) {
    if (!p) return false
    var n = Math.max(1, Math.floor(Number(count) || 1))
    var st = null
    try { st = Item.of(String(id)) } catch (e0) { st = null }
    if (!st) return false
    try { st.setCount(n) } catch (e1) {}
    var inv = invOf(p)
    if (inv && typeof inv.add === 'function') {
      try { inv.add(st); return true } catch (e2) {}
    }
    try { if (typeof p.give === 'function') { p.give(st); return true } } catch (e3) {}
    return false
  }
  function rewardText(list) {
    var parts = []
    for (var i = 0; i < list.length; i++) {
      var it = S.itemById(list[i].id)
      var nm = it ? it.name : list[i].id
      parts.push(nm + ' ×' + list[i].count)
    }
    return parts.join(' · ')
  }

  // ── 승리 · 종료 · 초기화 ───────────────────────────────────────
  function finishVictory(server) {
    if (!FIGHT) return
    var f = FIGHT
    var boss = f.boss
    var level = server.getLevel(DIM)
    var bx = AX, by = AY + 1, bz = AZ
    try { bx = Number(boss.x); by = Number(boss.y); bz = Number(boss.z) } catch (e0) {}
    var winners = arenaPlayers(server, 2)
    if (winners.length === 0) {
      // 아레나 밖으로 밀려난 참가자까지 포함 — 직전 참여자 목록에서 살아 있는 플레이어
      var pmap = f.participants || {}
      var k
      for (k in pmap) {
        if (!pmap.hasOwnProperty(k)) continue
        var q = pmap[k]
        if (q && alive(q) && entityDimId(q) === DIM) winners.push(q)
      }
    }
    var first = ''
    try { first = String(server.persistentData.getString(B.firstKillKey) || '') } catch (e1) {}
    var isFirst = first !== '1'
    var i, p, list, txt
    for (i = 0; i < winners.length; i++) {
      p = winners[i]
      list = rollRewards(isFirst)
      var given = []
      for (var j = 0; j < list.length; j++) {
        if (giveItem(p, list[j].id, list[j].count)) given.push(list[j])
      }
      txt = rewardText(given)
      tell(p, '§d§l══════ 균사체 포자 군주 처치 ══════')
      if (isFirst) tell(p, '§6[첫 처치 확정 보상] §f' + txt)
      else tell(p, '§f보상: ' + txt)
      actionBar(p, '§d[균사체 포자 군주] §f처치 완료! 잠시 후 텔포진으로 복귀합니다.')
      fxTo(p, { act: 'victory', title: '균사체 포자 군주 처치', sub: '4구역 늪지 보스 격파', color: 0xFFD36A })
    }
    if (isFirst && winners.length > 0) {
      try { server.persistentData.putString(B.firstKillKey, '1') } catch (e2) {}
    }
    // 승리 연출
    if (level) {
      dustBurst(level, bx, by + 1.5, bz, 80, COL.p2b, 2.4, 3.5, 'WITCH')
      dustRing(level, bx, AY + 0.2, bz, 3.0, 30, COL.p1b, 2.2, 'END_ROD', 0)
      dustRing(level, bx, AY + 0.2, bz, 6.0, 44, COL.safeEdge, 2.0, 'END_ROD', 0.4)
      playSoundAt(level, 'ENTITY_WITHER_DEATH', 0.9, 1.4, bx, by + 1, bz)
    }
    cleanupAdds(level)
    removeBossbar(server)
    var names = []
    for (i = 0; i < winners.length; i++) names.push(nameOf(winners[i]))
    if (names.length > 0) RETURN_QUEUE.push({ atTick: TICK + 80, names: names })
    FIGHT = null
    COOLDOWN_UNTIL = TICK + B.cooldownTicks
    LAST_END = { reason: 'victory', tick: TICK, at: Date.now() }
  }
  function endFight(server, reason) {
    var f = FIGHT
    if (!f) return
    FIGHT = null
    var level = server ? server.getLevel(DIM) : null
    if (level) {
      discardTagged(level, B.tagBoss)
      cleanupAdds(level)
    }
    removeBossbar(server)
    var names = []
    var list = arenaPlayers(server, 4)
    var i, p
    for (i = 0; i < list.length; i++) names.push(nameOf(list[i]))
    if (reason === 'timeout') {
      fxArenaRaw(list, { act: 'timeout', title: '제한 시간 초과', sub: '보스가 물러났습니다 — 텔포진으로 복귀', color: 0xFF6B6B })
      for (i = 0; i < list.length; i++) {
        p = list[i]
        tell(p, '§e[균사체 포자 군주] 제한 시간 8분을 넘겨 보스가 물러났습니다. 텔포진으로 복귀합니다.')
      }
      if (names.length > 0) RETURN_QUEUE.push({ atTick: TICK + 10, names: names })
    } else if (reason === 'wipe') {
      fxArenaRaw(list, { act: 'wipe', title: '전멸', sub: '균사체가 스러집니다 — 모험가 마을에서 부활', color: 0xFF3D8E })
    } else if (reason === 'leave') {
      fxArenaRaw(list, { act: 'leave', title: '전장 이탈', sub: '보스가 다시 잠들었습니다', color: 0x9C86C9 })
      for (i = 0; i < list.length; i++) tell(list[i], '§e[균사체 포자 군주] 아레나를 떠나 보스가 다시 잠들었습니다.')
    } else if (reason === 'timeout_keep') {
      // OP 정리 아님 — 메시지 없음
    }
    COOLDOWN_UNTIL = TICK + B.cooldownTicks
    LAST_END = { reason: String(reason), tick: TICK, at: Date.now() }
  }
  function cleanupAll(server) {
    FIGHT = null
    PENDING_SPAWN_AT = -1
    COOLDOWN_UNTIL = 0
    RETURN_QUEUE = []
    PAD_DWELL = {}
    var level = server ? server.getLevel(DIM) : null
    var n = 0
    if (level) {
      n += discardTagged(level, B.tagBoss)
      n += discardTagged(level, B.tagAdd)
    }
    removeBossbar(server)
    return n
  }

  // ── 복귀 · 텔레포트 ────────────────────────────────────────────
  function tpToArena(server, p) {
    if (!p) return false
    var ex = AX + A.entry.dx + 0.5
    var ey = AY + 1
    var ez = AZ + A.entry.dz + 0.5
    return cmd(server, 'execute in ' + DIM + ' run tp ' + nameOf(p) + ' ' + ex + ' ' + ey + ' ' + ez + ' 180 0')
  }
  function tpToPad(server, p) {
    if (!p) return false
    var ps = S.padSpot()
    var y = AY + 1
    return cmd(server, 'execute in ' + DIM + ' run tp ' + nameOf(p) + ' ' + (ps.x + 0.5) + ' ' + y + ' ' + (Number(ps.z) + 0.5) + ' 0 0')
  }
  function processReturns(server) {
    if (!RETURN_QUEUE.length) return
    var players = playersOf(server)
    var i, j, q
    for (i = RETURN_QUEUE.length - 1; i >= 0; i--) {
      q = RETURN_QUEUE[i]
      if (TICK < q.atTick) continue
      RETURN_QUEUE.splice(i, 1)
      for (j = 0; j < q.names.length; j++) {
        for (var k = 0; k < players.length; k++) {
          if (nameOf(players[k]) === q.names[j] && entityDimId(players[k]) === DIM && alive(players[k])) {
            tpToPad(server, players[k])
            break
          }
        }
      }
    }
  }

  // ── 텔포진 · 퇴장 포탈 · 유휴 틱 ───────────────────────────────
  function enterArena(server, p, source) {
    if (!server || !p) return false
    if (entityDimId(p) !== DIM) return false
    if (TICK < COOLDOWN_UNTIL && source !== 'op') {
      var left = Math.max(1, Math.ceil((COOLDOWN_UNTIL - TICK) / 20))
      tell(p, '§e[균사체 포자 군주] 보스가 재정비 중입니다 — ' + left + '초 후에 다시 도전할 수 있어요.')
      return false
    }
    ensureArena(server)
    var group = partyNear(server, p, 16)
    var i
    for (i = 0; i < group.length; i++) {
      tpToArena(server, group[i])
      fxTo(group[i], { act: 'enter', title: '균사체 심장부', sub: '균사체 포자 군주', color: 0xB07CFF })
      tell(group[i], '§5[균사체 심장부] §f균사체 포자 군주가 깨어납니다…')
    }
    if (!FIGHT && PENDING_SPAWN_AT < 0) PENDING_SPAWN_AT = TICK + 20
    return true
  }
  function tickIdle(server) {
    var players = playersOf(server)
    var ps = S.padSpot()
    var i, p, u, d
    for (i = 0; i < players.length; i++) {
      p = players[i]
      if (!p || !isPlayerLike(p)) continue
      if (entityDimId(p) !== DIM) { PAD_DWELL[uuidStr(p)] = 0; continue }
      u = uuidStr(p) || nameOf(p)
      if (!alive(p)) { PAD_DWELL[u] = 0; continue }
      if (S.inPad(p.x, p.z, 0)) {
        if (TICK < COOLDOWN_UNTIL) {
          PAD_DWELL[u] = 0
          var now = Date.now()
          if (!LAST_COOLDOWN_MSG[u] || now - LAST_COOLDOWN_MSG[u] > 1200) {
            LAST_COOLDOWN_MSG[u] = now
            var left = Math.max(1, Math.ceil((COOLDOWN_UNTIL - TICK) / 20))
            actionBar(p, '§e[균사체 포자 군주] 재정비 중 — ' + left + '초 후 도전 가능')
          }
          continue
        }
        PAD_DWELL[u] = (PAD_DWELL[u] || 0) + 1
        if (PAD_DWELL[u] >= P.enterTicks) {
          PAD_DWELL[u] = 0
          enterArena(server, p, 'pad')
        }
      } else {
        PAD_DWELL[u] = 0
        if (S.inExit(p.x, p.z, 0)) {
          tpToPad(server, p)
          actionBar(p, '§b[퇴장 포탈] §f텔포진으로 복귀했습니다.')
        }
      }
    }
  }

  // ── 상태 요약 (OP /RRPG보스 상태) ───────────────────────────────
  function statusText(server) {
    var out = []
    out.push('§6[RRPG보스 상태]')
    if (FIGHT) {
      var hp = 0
      try { hp = Math.round(Number(FIGHT.boss.getHealth())) } catch (e0) { hp = 0 }
      var sec = Math.round((TICK - FIGHT.startTick) / 20)
      out.push('§f전투 중 §7— ' + B.name + ' · ' + (FIGHT.phase === 2 ? '§c2페이즈(광폭화)' : '§d1페이즈') + ' §fHP ' + hp + '/' + B.hp + ' §7· 경과 ' + sec + '초 / 480초')
      out.push('§7참가자 ' + (FIGHT.participantNames ? FIGHT.participantNames.length : 0) + '명' + (FIGHT.participantNames && FIGHT.participantNames.length ? ' (' + FIGHT.participantNames.join(', ') + ')' : '') + ' · 소환수 ' + aliveAddCount(server ? server.getLevel(DIM) : null))
      if (FIGHT.cast) out.push('§7시전 중: ' + PAT[FIGHT.cast.type].name)
      if (TICK < FIGHT.invulnUntil) out.push('§7무적 포효 남은 시간: ' + Math.ceil((FIGHT.invulnUntil - TICK) / 20) + '초')
    } else {
      out.push('§7전투 없음' + (TICK < COOLDOWN_UNTIL ? ' · 재정비 ' + Math.ceil((COOLDOWN_UNTIL - TICK) / 20) + '초 남음' : ' · 입장 가능'))
    }
    var lv = server ? server.getLevel(DIM) : null
    out.push('§7아레나(' + AX + ',' + AY + ',' + AZ + ') ' + (isArenaBuilt(lv) ? '생성됨' : '미생성') + ' · 텔포진(' + psText() + ')')
    return out.join('\n')
  }
  function psText() {
    var ps = S.padSpot()
    return ps.x + ',' + ps.z
  }

  // ── 이벤트 등록 ────────────────────────────────────────────────
  try {
    ServerEvents.loaded(function (event) {
      try {
        var server = event.server
        removeBossbar(server)
        var level = server ? server.getLevel(DIM) : null
        if (level) {
          discardTagged(level, B.tagBoss)
          cleanupAdds(level)
        }
        FIGHT = null
        COOLDOWN_UNTIL = 0
        PENDING_SPAWN_AT = -1
        RETURN_QUEUE = []
      } catch (eL) { warnOnce('loaded', eL) }
    })
  } catch (eRegLoaded) { console.error(TAG + ' ServerEvents.loaded 등록 실패: ' + eRegLoaded) }

  try {
    ServerEvents.tick(function (event) {
      TICK++
      var server = null
      try { server = event.server } catch (e0) { server = null }
      if (!server) return
      try {
        processReturns(server)
        if (COOLDOWN_UNTIL > 0 && TICK > COOLDOWN_UNTIL + B.cooldownTicks) COOLDOWN_UNTIL = 0
        if (PENDING_SPAWN_AT >= 0 && TICK >= PENDING_SPAWN_AT) {
          PENDING_SPAWN_AT = -1
          spawnAndStart(server)
        }
        if (FIGHT) tickFight(server)
        else tickIdle(server)
        if (TICK % 200 === 0 && !FIGHT) {
          var lv = server.getLevel(DIM)
          if (lv) discardTagged(lv, B.tagBoss)
        }
      } catch (eT) { warnOnce('tick', eT) }
    })
  } catch (eRegTick) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eRegTick) }

  try {
    EntityEvents.death(function (event) {
      try {
        var ent = null
        try { ent = event.entity } catch (e0) {}
        if (!ent) { try { ent = event.getEntity() } catch (e1) {} }
        if (!ent) return
        if (isPlayerLike(ent)) {
          if (FIGHT && entityDimId(ent) === DIM && S.inArena(ent.x, ent.z, 4)) {
            FIGHT.deaths++
            FIGHT.lastDeathTick = TICK
            var srvP = FIGHT.server
            var alive2 = arenaPlayers(srvP, 2)
            if (alive2.length === 0) {
              // 마지막 생존자까지 쓰러지면 곧 전멸 처리 (refreshParticipants 의 emptyTicks)
            }
          }
          return
        }
        if (entityDimId(ent) !== DIM) return
        if (!hasTag(ent, B.tagBoss)) return
        if (!FIGHT) return
        if (entityKey(ent) === FIGHT.key || ent === FIGHT.boss) {
          finishVictory(FIGHT.server)
        }
      } catch (eD) { warnOnce('death', eD) }
    })
  } catch (eRegDeath) { console.error(TAG + ' EntityEvents.death 등록 실패: ' + eRegDeath) }

  // 2페이즈 무적 포효 — 보스가 무적 시간에 받는 피해를 취소한다 (event.cancel 은 try 로 감싸지 않는다)
  try {
    EntityEvents.beforeHurt(function (event) {
      var target = null
      try { target = event.entity } catch (e0) {}
      if (!target) { try { target = event.getEntity() } catch (e1) {} }
      if (!target || isPlayerLike(target)) return
      if (!hasTag(target, B.tagBoss)) return
      if (FIGHT && TICK < FIGHT.invulnUntil) {
        event.cancel()
      }
    })
  } catch (eRegHurt) { console.error(TAG + ' EntityEvents.beforeHurt 등록 실패: ' + eRegHurt) }

  // 텔포진(반경 4.5) 우클릭 · 퇴장 포탈 우클릭
  try {
    BlockEvents.rightClicked(function (event) {
      try {
        var p = null
        try { p = event.player } catch (e0) {}
        if (!p) return
        if (entityDimId(p) !== DIM) return
        if (S.inPad(p.x, p.z, 0.5)) {
          var srv = null
          try { srv = p.server } catch (e1) {}
          enterArena(srv, p, 'click')
        } else if (S.inExit(p.x, p.z, 0.5)) {
          var srv2 = null
          try { srv2 = p.server } catch (e2) {}
          tpToPad(srv2, p)
          actionBar(p, '§b[퇴장 포탈] §f텔포진으로 복귀했습니다.')
        }
      } catch (eB) { warnOnce('rightclick', eB) }
    })
  } catch (eRegRc) { console.error(TAG + ' BlockEvents.rightClicked 등록 실패: ' + eRegRc) }

  // 철 주괴 회복 차단 — 보스와의 상호작용(철 주괴 · 이름표 · 끈)을 모두 막는다
  try {
    if (typeof NativeEvents !== 'undefined' && NativeEvents && typeof NativeEvents.onEvent === 'function') {
      var EI_CLS = 'net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$EntityInteract'
      NativeEvents.onEvent(EI_CLS, function (event) {
        try {
          var t = null
          try { t = event.getTarget() } catch (e0) {}
          if (!t || !hasTag(t, B.tagBoss)) return
          var p = null
          try { p = event.getEntity() } catch (e1) {}
          var held = ''
          try { held = String(event.getItemStack().id) } catch (e2) {}
          if (held === 'minecraft:iron_ingot') tell(p, '§e[균사체 포자 군주] 철 주괴로는 회복되지 않습니다.')
          event.setCanceled(true)
        } catch (eI) { warnOnce('interact', eI) }
      })
    }
  } catch (eRegEI) { console.error(TAG + ' EntityInteract 등록 실패: ' + eRegEI) }

  // OP 명령어: /RRPG보스 소환 · 입장 · 정리 · 상태
  try {
    ServerEvents.commandRegistry(function (event) {
      var C = event.commands
      function op(source) { return source.hasPermission(2) }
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
        if (p) { tell(p, t); return }
        try { ctx.source.sendSuccess(Text.of(t), false); return } catch (e0) {}
        try { ctx.source.sendSystemMessage(Text.of(t)); return } catch (e1) {}
      }
      var root = C.literal('RRPG보스')
      root.requires(function (source) { return op(source) })
      root.then(C.literal('소환').executes(function (ctx) {
        var server = cmdServer(ctx)
        if (!server) return 0
        if (FIGHT) { reply(ctx, '§e[RRPG보스] 이미 전투 중입니다.'); return 0 }
        if (PENDING_SPAWN_AT >= 0) { reply(ctx, '§e[RRPG보스] 보스가 곧 깨어납니다.'); return 1 }
        ensureArena(server)
        var b = spawnBoss(server)
        if (!b) { reply(ctx, '§c[RRPG보스] 보스 소환에 실패했습니다. 아레나 좌표·로그를 확인하세요.'); return 0 }
        startFight(server, b)
        reply(ctx, '§a[RRPG보스] 균사체 포자 군주를 소환했습니다. (' + AX + ',' + (AY + 1) + ',' + AZ + ')')
        return 1
      }))
      root.then(C.literal('입장').executes(function (ctx) {
        var server = cmdServer(ctx)
        var p = cmdSource(ctx)
        if (!server || !p) return 0
        COOLDOWN_UNTIL = 0
        enterArena(server, p, 'op')
        if (!FIGHT && PENDING_SPAWN_AT < 0) {
          ensureArena(server)
          var b = spawnBoss(server)
          if (b) startFight(server, b)
        }
        reply(ctx, '§a[RRPG보스] 「균사체 심장부」로 이동했습니다.')
        return 1
      }))
      root.then(C.literal('정리').executes(function (ctx) {
        var server = cmdServer(ctx)
        if (!server) return 0
        var n = cleanupAll(server)
        reply(ctx, '§a[RRPG보스] 정리 완료 — 보스·소환수 ' + n + '개체 제거, 보스바 제거, 재사용 대기 초기화.')
        return 1
      }))
      root.then(C.literal('상태').executes(function (ctx) {
        var server = cmdServer(ctx)
        var txt = statusText(server)
        reply(ctx, txt)
        var p = cmdSource(ctx)
        if (p) tell(p, txt)
        return 1
      }))
      event.register(root)
    })
  } catch (eRegCmd) { console.error(TAG + ' 명령어 등록 실패: ' + eRegCmd) }

  // ── QA · 다른 스크립트용 다리 (기존 global 객체의 속성만 채운다) ──
  var API = {
    state: function () { return FIGHT },
    cooldownUntil: function () { return COOLDOWN_UNTIL },
    pendingSpawnAt: function () { return PENDING_SPAWN_AT },
    returns: function () { return RETURN_QUEUE },
    tickNow: function () { return TICK },
    arenaStat: function () { return ARENA_STAT },
    lastEnd: function () { return LAST_END },
    arenaCenter: function () { return { x: AX, y: AY, z: AZ } },
    ensureArena: ensureArena,
    isArenaBuilt: isArenaBuilt,
    spawnBoss: spawnBoss,
    startFight: startFight,
    spawnAndStart: spawnAndStart,
    enterArena: enterArena,
    tpToPad: tpToPad,
    tpToArena: tpToArena,
    choosePattern: choosePattern,
    startCast: startCast,
    progressCast: progressCast,
    enterPhase2: enterPhase2,
    endFight: endFight,
    finishVictory: finishVictory,
    cleanupAll: cleanupAll,
    rollRewards: rollRewards,
    ensureBossStats: ensureBossStats,
    applyBossData: applyBossData,
    tickFight: tickFight,
    tickIdle: tickIdle,
    processReturns: processReturns,
    refreshParticipants: refreshParticipants,
    statusText: statusText,
    bossbarUpdate: bossbarUpdate,
    BOSSBAR_ID: BOSSBAR_ID
  }
  try { S.srv = API } catch (eApi) { warnOnce('api', eApi) }

  console.info(TAG + ' 로드 완료 — 균사체 포자 군주(Lv.20 · HP 16,000) · 텔포진(' + psText() + ') → 균사체 심장부(' + AX + ',' + AY + ',' + AZ + ') · 패턴 6종 · /RRPG보스 소환·입장·정리·상태')
})()
