// kubejs/server_scripts/RpgBossVoid_Server_v1.js
// 🌸 RRPG Lv.20 초반 보스 「공허의 꽃 (Void Blossom)」 서버 (2026-12-28)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   ① 아레나 「공허의 꽃 동굴」 — kubejs:rrpg_boss (0,64,-800) · 전투 r32 · BOMD 원본 void_blossom 동굴(deepslate 타원 공동 ·
//        자수정/백철석/매끄러운현무암 결정 가시 · 이끼 바닥/천장 · 포자꽃 · 발광 열매 덩굴)을 약 1.42~1.5배 넓혀 이식 (2026-12-28 v2 · 표지판 0기)
//   ② 입구 제단 — 시작의 섬 4구역 늪지 (487,38) 자동 건설
//        · 2026-12-29 형락님 "군주 지우고\n공허꽃도 군주처럼 창뜨고 입장할꺼야"
//          → 제단 위에 0.5초 서 있거나 우클릭하면 곧바로 텔레포트하지 않고 「공허의 꽃」 입장 UI 창(군주/보스 던전 스타일 —
//            보스 이름·설명·권장 레벨·난이도 선택·파티 인원·[입장하기]/[닫기])을 열고, [입장하기] 를 눌렀을 때만 보스 차원으로 입장한다.
//            (클라 UI: client_scripts/RpgBossVoidEntryUI_Client_v1.js · 채널 rpg:boss_void_ui / rpg:boss_void_act)
//        · OP 명령어 /보이드 · /RRPG보이드 : 입장 [쉬움|보통|어려움] · 소환 · 나가기 · 정리 · 상태
//   ③ 보스 — bosses_of_mass_destruction:void_blossom · 태그 rrpg_boss · rrpg_boss_void · Lv.20
//        · 원본 BOMD 공격 패턴 유지: 가시 솟구침 · 가시 파도(7/14/21 링) · 포자탄(착탄 → 반경 7 포자 지대) · 꽃잎 칼날 3회
//        · 그 위에 RaksFx 고대비 3D 텔레그래프(황금 2중 테두리 + 노랑→주황→빨강 게이지)와 굵은 수직 빛기둥을 타이밍 1:1 로 겹침
//   ④ 회복 패턴 제거 — BOMD 원본의 꽃봉오리(void_blossom 블록) 회복 + 전투 외 CappedHeal 회복을
//        LivingHealEvent 취소 + 블록 즉시 제거로 완전 차단하고, 그 자리에 「공허 연속 포격」을 대체 투입
//        (HP 75% 8발 · 50% 12발+2페이즈 · 25% 14발 · 2페이즈 유지 중 17초마다 14발 · 사각 타일 + 수직 빔 + Lv.20 데미지)
//   ⑤ 퇴장 포탈 — 보스 처치 전 잠금(밟으면 안내) · 처치 직후 개방 → 입장했던 자리로 복귀 (기존 보스 차원 규칙 동일)
//        전멸 · 제한 시간 6분 · 전원 이탈 시 보스 재정비 + 60초 쿨다운
//   ⑥ 처치 보상 — 난이도별 강화석·마력 결정·성공률 보석·파괴 방지석 + 자체 지갑(RaksWallet) 골드 + RpgLevel 경험치(2,640)
//        · BOMD 원본 드롭·soul_star·경험치 구슬은 전면 차단 유지 (BomdDropBlock 무변경 · 아레나 경험치 구슬만 추가 차단)
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 없음(S.srv 속성만).
(function () {
  'use strict'

  var S = (typeof global !== 'undefined' && global) ? global.RpgBossVoid : null
  if (!S) return
  var TAG = '[공허의꽃]'
  var DIM = S.DIM
  var PAD_DIM = S.PAD_DIM
  var B = S.BOSS
  var A = S.ARENA
  var O = S.ORIG
  var BAR = S.BARRAGE
  var CH_FX = 'rpg:boss_void'
  var CH_UI = 'rpg:boss_void_ui'        // 서버 → 클라 : 「공허의 꽃」 입장 UI 상태
  var CH_ACT = 'rpg:boss_void_act'      // 클라 → 서버 : { act: 'enter' | 'refresh' | 'close', diff }
  var AX = A.x
  var AY = A.y
  var AZ = A.z
  var BOSSBAR_ID = 'rrpg_void:blossom'
  var PI2 = Math.PI * 2
  var DIFF_KEYS = S.diffKeys()
  var DEFAULT_DIFF = S.defaultDiff()

  // ── 상태 ────────────────────────────────────────────────────────
  var TICK = 0
  var FIGHT = null
  var COOLDOWN_UNTIL = 0
  var ENTRY_POS = {}
  var PAD_DWELL = {}
  var PAD_LOCK = {}
  var RETURN_QUEUE = []
  var TASKS = []
  var PROJECTILES = []
  var EXIT_VIS_LOCKED = null
  var PAD_READY = false
  var ARENA_STAT = { built: 0, blocks: 0, fills: 0, vines: 0, spores: 0, spikes: 0, mossPatches: 0, ceilPatches: 0 }
  var LAST_END = { reason: '', tick: 0, at: 0 }
  var WARNED = {}
  var HEAL_STAT = { cancelled: 0, blocksRemoved: 0, replacements: 0 }
  var LAST_PAD_HINT = {}
  var UI_WATCH = {}            // uuid -> { untilTick, diff } — 「공허의 꽃」 입장 UI 를 보고 있는 플레이어
  var PORTAL_LOCK = {}         // uuid -> { blocked, sinceMs, graceUntilMs } — 닫기/연 뒤 제단 밖으로 나가기 전 재오픈 방지
  var PORTAL_LOCK_GRACE_MS = 1500
  var PORTAL_EXIT_MARGIN = 6

  // ── 자바 클래스 ────────────────────────────────────────────────
  function loadClass(name) {
    try { return Java.loadClass(name) } catch (e) { return null }
  }
  var RaksBridge = loadClass('com.raks.mobs.compat.BomdVoidBridge')
  var AttributesCls = loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
  var MobClz = loadClass('net.minecraft.world.entity.Mob')
  var BlockPosCls = loadClass('net.minecraft.core.BlockPos')
  var Vec3Cls = loadClass('net.minecraft.world.phys.Vec3')
  var FTBTeamsAPI = loadClass('dev.ftb.mods.ftbteams.api.FTBTeamsAPI')
  var McTeamRank = loadClass('dev.ftb.mods.ftbteams.api.TeamRank')

  // ── 공통 도우미 ────────────────────────────────────────────────
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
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
  function entityTypeIdOf(ent) {
    if (!ent) return ''
    var raw = ''
    try { var t = ent.type; if (t != null) raw = String(t) } catch (e1) {}
    if (!raw || raw === 'undefined' || raw === 'null') { try { var t2 = ent.getType(); if (t2 != null) raw = String(t2) } catch (e2) {} }
    if (!raw) return ''
    var m = raw.match(/([a-z0-9_.-]+):([a-z0-9_\/.-]+)/i)
    return m ? (m[1].toLowerCase() + ':' + m[2].toLowerCase()) : ''
  }
  function isMobEntity(ent) {
    if (!ent || !MobClz) return false
    try { return ent instanceof MobClz } catch (e1) { return false }
  }
  function setVelocity(e, vx, vy, vz) {
    if (!e) return false
    var x = Number(vx), y = Number(vy), z = Number(vz)
    if (!isFinite(x)) x = 0
    if (!isFinite(y)) y = 0
    if (!isFinite(z)) z = 0
    if (Vec3Cls) {
      try {
        if (typeof e.setDeltaMovement === 'function') { e.setDeltaMovement(new Vec3Cls(x, y, z)); return true }
      } catch (e0) {}
    }
    try { if (typeof e.setMotion === 'function') { e.setMotion(x, y, z); return true } } catch (e1) {}
    return false
  }
  function velOf(e) {
    var out = { x: 0, z: 0 }
    try {
      var v = e.getDeltaMovement()
      if (v) { out.x = Number(v.x) || 0; out.z = Number(v.z) || 0 }
    } catch (e0) {}
    return out
  }
  function playSoundAt(server, soundId, vol, pitch, x, y, z) {
    if (!server) return
    var px = Math.round(Number(x)), py = Math.round(Number(y)), pz = Math.round(Number(z))
    if (!isFinite(px) || !isFinite(py) || !isFinite(pz)) { px = AX; py = AY + 1; pz = AZ }
    cmd(server, 'execute in ' + DIM + ' run playsound ' + soundId + ' hostile @a[x=' + px + ',y=' + py + ',z=' + pz + ',distance=80] ' + px + ' ' + py + ' ' + pz + ' ' + vol + ' ' + pitch)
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
  function isAirId(id) {
    return !id || id === 'minecraft:air' || id === 'minecraft:cave_air' || id === 'minecraft:void_air'
  }
  function setBlock(level, x, y, z, id) {
    if (!level) return false
    try {
      if (BlockPosCls) { level.setBlock(new BlockPosCls(Math.floor(x), Math.floor(y), Math.floor(z)), id, 3); return true }
    } catch (e0) {}
    try { level.getBlock(Math.floor(x), Math.floor(y), Math.floor(z)).set(id); return true } catch (e1) {}
    return false
  }
  function runTasks() {
    if (!TASKS.length) return
    var i, t
    for (i = TASKS.length - 1; i >= 0; i--) {
      t = TASKS[i]
      if (TICK < t.at) continue
      TASKS.splice(i, 1)
      try { t.fn() } catch (e) { warnOnce('task', e) }
    }
  }
  function addTask(atTick, fn) {
    TASKS.push({ at: atTick, fn: fn })
  }
  function serverOfEnt(ent) {
    try { var s = ent.server; if (s) return s } catch (e0) {}
    try { var lv = ent.level; if (lv && lv.server) return lv.server } catch (e1) {}
    try { if (FIGHT && FIGHT.server) return FIGHT.server } catch (e2) {}
    return null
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
      if (entityDimId(q) !== PAD_DIM) continue
      if (!alive(q)) continue
      if (dist2(q.x, q.z, p.x, p.z) > r2) continue
      out.push(q)
    }
    return out
  }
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
  function findPlayer(server, uuid) {
    if (!uuid) return null
    var list = playersOf(server)
    for (var i = 0; i < list.length; i++) {
      if (uuidStr(list[i]) === uuid) return list[i]
    }
    return null
  }
  function isParticipant(p) {
    if (!p || !FIGHT) return false
    var u = uuidStr(p) || nameOf(p)
    return !!(FIGHT.participants && FIGHT.participants[u])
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
  function teleCastArena(server, payload) {
    fxArena(server, payload, 6)
  }
  // 텔레그래프 페이로드 도우미 (클라 RpgBossVoid_Client_v1.js 가 shape 로 분기)
  function fxVbCircle(server, x, z, radius, durMs, delayMs) {
    teleCastArena(server, { act: 'tele', shape: 'vb_circle', x: x, y: AY, z: z, r: radius, durMs: durMs, delayMs: delayMs || 0 })
  }
  function fxVbSquare(server, x, z, half, durMs, delayMs, key) {
    var hs = Math.max(0.25, Number(half) || 1)
    var cx = Math.round(x - hs) + hs
    var cz = Math.round(z - hs) + hs
    teleCastArena(server, { act: 'tele', shape: 'vb_square', x: cx, y: AY, z: cz, r: hs, durMs: durMs, delayMs: delayMs || 0, key: key || '', mode: 0 })
  }
  function fxVbBeam(server, x, z, halfW, height, delayMs, durMs) {
    teleCastArena(server, { act: 'tele', shape: 'vb_beam', x: x, y: AY, z: z, r: halfW, inner: height || 30, durMs: durMs || 540, delayMs: delayMs || 0 })
  }
  function fxVbImpact(server, x, z, radius, kind, delayMs, durMs) {
    teleCastArena(server, { act: 'impact', shape: 'vb_impact', x: x, y: AY, z: z, r: radius, durMs: durMs || 520, delayMs: delayMs || 0, mode: kind || 0 })
  }
  function fxVbLine(server, x, z, halfWidth, halfLen, dirRad, durMs, delayMs) {
    teleCastArena(server, { act: 'tele', shape: 'vb_line', x: x, y: AY, z: z, r: halfWidth, inner: halfLen, dirRad: dirRad || 0, durMs: durMs, delayMs: delayMs || 0 })
  }
  function sendShake(server, power, ms) {
    fxArena(server, { act: 'shake', power: power, ms: ms }, 6)
  }

  // ══════════════════════════════════════════════════════════════
  //  아레나 「공허의 꽃 동굴」 — BOMD 원본 VoidBlossomCavernPieceGenerator 이식·확장 (2026-12-28 v2)
  //    kubejs:rrpg_boss (0,64,-800) · 전투 r32 · 공동 최대 r≈38.5 · 천장 27칸 · 표지판 0기
  // ══════════════════════════════════════════════════════════════
  //  원본(BOMD 1.3.3 jar · NBT 구조물 없음 · 코드 생성) 조사 결과:
  //    · VoidBlossomCavernPieceGenerator: 5점 메타볼(수직 2.0 압축)로 세계 최하단에 공동을 파냄
  //      → 가로 r≈25.7 (지름 ≈51) · 바닥~천장 ≈19칸 · 껍질·벽·천장·바닥 = deepslate
  //    · SpikeCaveDecorator: 자수정(+발광 자수정 1/16) · 백철석(calcite) · 매끄러운 현무암(smooth_basalt) 결정 가시
  //      밑면 r4.2 · 높이 7~11 · 중앙을 향해 5~7 기울어 솟음
  //    · MossFloorCaveDecorator · MossCeilingCaveDecorator: 바닥·천장 이끼 패치(lush moss_patch) + 천장 발광 열매 덩굴
  //    · SporeBlossomCaveDecorator: 천장 포자꽃(spore_blossom) · BossBlockDecorator: 중앙 소환 블록
  //  이식: 같은 실루엣(타원 공동 + 가장자리 결정 가시 + 이끼·포자꽃·발광 덩굴 + deepslate)을 약 1.42~1.5배 확장.
  //    · BOMD 원본 소환 블록(void_blossom_summon_block)은 40블록 안에 플레이어가 있으면 태그 없는 보스를
  //      20틱마다 자동 소환하므로(BossBlockDecorator 원본 동작) 스크립트 소환과 충돌한다 → 쓰지 않고,
  //      그 자리(중앙 발밑)에 자수정·백철석 5×5 제단만 둔다. 보스는 기존처럼 스크립트가 소환한다.
  //    · BOMD 회복 블록(void_blossom 꽃봉오리 · vine_wall)은 원본 구조물 기본 장식에 없다 → 회복 차단 로직과 충돌 없음.
  var CAV = A.cav
  function cavLob(th) {
    return 1 + CAV.lob1 * Math.cos(3 * th + 0.7) + CAV.lob2 * Math.cos(5 * th - 1.1) + CAV.lob3 * Math.cos(2 * th + 0.3)
  }
  // 공동(air) 판정 — 로컬 좌표(dx, dy=AY 기준 높이, dz) · dy>=1 만 공기(바닥 윗면 = dy 0)
  function cavInAir(dx, dy, dz) {
    if (dy < 1) return false
    var r = Math.sqrt(dx * dx + dz * dz)
    var th = (r === 0) ? 0 : Math.atan2(dz, dx)
    var ae = CAV.a * cavLob(th)
    var u = r / ae
    var v = (dy - CAV.cy) / CAV.b
    return (u * u + v * v) < 1
  }
  // 기둥(dx,dz)의 천장 공기 최고 높이 dy (공기 없으면 0)
  function cavTop(dx, dz) {
    var dy = 0, top = 0
    for (dy = 1; dy <= CAV.topScan; dy++) { if (cavInAir(dx, dy, dz)) top = dy }
    return top
  }
  // 정수 해시 [0,1) — Math.imul 없이(모든 중간값 2^53 미만) Rhino·QuickJS 공통 결정적
  function ihash(x, y, z) {
    var h = (x * 374761393 + y * 668265263 + z * 2147483647) | 0
    h = (h ^ (h >> 13)) | 0
    h = (h * 1664525 + 1013904223) | 0
    h = (h ^ (h >> 16)) | 0
    h = (h * 1664525 + 1013904223) | 0
    h = (h ^ (h >> 15)) & 0x7fffffff
    return h / 2147483648
  }
  function inCrystalOrBarrier(id) {
    return id === 'minecraft:barrier' || id === 'minecraft:amethyst_block' || id === 'minecraft:budding_amethyst' ||
      id === 'minecraft:calcite' || id === 'minecraft:smooth_basalt'
  }
  function isRockId(id) {
    return id === 'minecraft:deepslate' || id === 'minecraft:cobbled_deepslate' || id === 'minecraft:tuff'
  }
  // 행 단위 fill — 아레나 차원 · 한 명령 수천 블록 (바닐라 32,768 한도 안전)
  function fillBox(server, x1, y1, z1, x2, y2, z2, id) {
    if (!server) return false
    var ax = Math.floor(Math.min(x1, x2)), bx = Math.floor(Math.max(x1, x2))
    var ay = Math.floor(Math.min(y1, y2)), by = Math.floor(Math.max(y1, y2))
    var az = Math.floor(Math.min(z1, z2)), bz = Math.floor(Math.max(z1, z2))
    var ok = cmd(server, 'execute in ' + DIM + ' run fill ' + ax + ' ' + ay + ' ' + az + ' ' + bx + ' ' + by + ' ' + bz + ' ' + id)
    if (ok) {
      ARENA_STAT.fills++
      ARENA_STAT.blocks += (bx - ax + 1) * (by - ay + 1) * (bz - az + 1)
    }
    return ok
  }
  // 벽·천장 표면의 deepslate 자연 변이 (원본은 deepslate 단일 — 12%만 tuff/조약돌 deepslate 로 결)
  function rockSkin(dx, dy, dz) {
    var h = ihash(dx * 3 + 1, dy * 5 + 2, dz * 7 + 3)
    if (h < 0.07) return 'minecraft:tuff'
    if (h < 0.12) return 'minecraft:cobbled_deepslate'
    return 'minecraft:deepslate'
  }
  function floorSkin(dx, dz) {
    var h = ihash(dx * 5 + 2, 911, dz * 3 + 1)
    if (h < 0.06) return 'minecraft:tuff'
    if (h < 0.11) return 'minecraft:cobbled_deepslate'
    return 'minecraft:deepslate'
  }

  // ── 결정 가시 — 원본 SpikeCaveDecorator(밑면 r4.2 · 내부 자수정 2.0 · 중간 백철석 3.7 · 바깥 매끄러운 현무암) × 1.38
  //    12그루(원본 ≈9~10그루 · 30° 간격) · 남쪽 정면(π/2 ± 0.18rad)만 비운다(퇴장 포탈 좌우 ±11블록에서 프레임).
  //    배리어 링(r32)을 지나는 칸은 결정(고체)으로 덮여 링이 끊기지 않는다.
  function buildSpikes(level) {
    var N = CAV.spikeCount, i, ang, da, lobA, rFloor, r0, ox, oz, dirx, dirz, h1, h2, tipIn, h, baseR, innerR, midR, shift
    var step, t, cx0, cz0, R, coreCx, coreCz, inR, midRr, dx, dz, dy, x0, x1, z0, z1, q, id, total, tx, tz
    baseR = 5.8; innerR = 2.8; midR = 5.1; shift = 4.0
    total = 0
    for (i = 0; i < N; i++) {
      ang = PI2 * i / N + CAV.spikeOffsetRad
      da = Math.abs(ang - Math.PI / 2)
      if (da > Math.PI) da = PI2 - da
      if (da < CAV.spikeGapRad) continue
      lobA = cavLob(ang)
      rFloor = CAV.a * lobA * Math.sqrt(1 - (7 / CAV.b) * (7 / CAV.b))
      r0 = rFloor - 1.6
      ox = Math.round(Math.cos(ang) * r0)
      oz = Math.round(Math.sin(ang) * r0)
      dirx = -Math.cos(ang); dirz = -Math.sin(ang)
      h1 = ihash(i * 3 + 11, 131, 7)
      h2 = ihash(i * 5 + 13, 137, 9)
      tipIn = 7.5 + h1 * 2.5
      h = 11 + Math.floor(h2 * 5)
      for (step = 0; step < h; step++) {
        t = step / h
        dy = 1 + step
        cx0 = ox + t * dirx * tipIn
        cz0 = oz + t * dirz * tipIn
        R = baseR * (1 - t)
        if (R < 0.55) {
          dx = Math.round(cx0); dz = Math.round(cz0)
          if (cavInAir(dx, dy, dz)) {
            setBlock(level, AX + dx, AY + dy, AZ + dz, 'minecraft:amethyst_block')
            total++
          }
          continue
        }
        coreCx = cx0 + (1 - t) * shift * dirx
        coreCz = cz0 + (1 - t) * shift * dirz
        inR = innerR * (1 - t); midRr = midR * (1 - t)
        x0 = Math.floor(cx0 - R); x1 = Math.ceil(cx0 + R)
        z0 = Math.floor(cz0 - R); z1 = Math.ceil(cz0 + R)
        for (dx = x0; dx <= x1; dx++) {
          tx = dx - cx0
          for (dz = z0; dz <= z1; dz++) {
            tz = dz - cz0
            if (tx * tx + tz * tz > R * R) continue
            if (!cavInAir(dx, dy, dz)) continue
            q = Math.sqrt((dx - coreCx) * (dx - coreCx) + (dz - coreCz) * (dz - coreCz))
            if (q < inR) id = (ihash(dx * 7 + 1, dy * 11 + 2, dz * 13 + 3) < 0.0625) ? 'minecraft:budding_amethyst' : 'minecraft:amethyst_block'
            else if (q < midRr) id = 'minecraft:calcite'
            else id = 'minecraft:smooth_basalt'
            setBlock(level, AX + dx, AY + dy, AZ + dz, id)
            total++
          }
        }
      }
    }
    return total
  }

  // ── 바닥 이끼 패치 — 원본 MossFloorCaveDecorator(lush moss_patch: moss_block + moss_carpet/풀/진달래)
  function buildFloorMoss(level) {
    var patches = []
    var tries, ang, rad, cx, cz, pr, ph, n, x, z, dx, dz, th, pd, rr, id1, hh, r2, okc, i
    for (tries = 0; tries < 220 && patches.length < 15; tries++) {
      ang = PI2 * ihash(tries * 3 + 61, 701, 5)
      rad = 6.5 + Math.sqrt(ihash(tries * 5 + 63, 709, 7)) * 26
      cx = Math.round(Math.cos(ang) * rad)
      cz = Math.round(Math.sin(ang) * rad)
      pr = 2.6 + ihash(tries * 7 + 65, 719, 9) * 2.8
      rr = Math.sqrt(cx * cx + cz * cz)
      if (rr + pr > 32.2) continue
      if (rr - pr < 5.6) continue
      if (dist2(cx, cz, 0, A.entry.dz) < (pr + 3.6) * (pr + 3.6)) continue
      if (dist2(cx, cz, 0, A.exit.dz) < (pr + 4.0) * (pr + 4.0)) continue
      if (cz > 10 && Math.abs(cx) < pr + 2.5) continue
      okc = true
      for (i = 0; i < patches.length; i++) {
        if (dist2(cx, cz, patches[i][0], patches[i][1]) < (pr + patches[i][2] + 1.2) * (pr + patches[i][2] + 1.2)) { okc = false; break }
      }
      if (!okc) continue
      patches.push([cx, cz, pr])
      ph = ihash(tries * 11 + 67, 727, 11) * PI2
      n = Math.ceil(pr)
      for (x = -n; x <= n; x++) {
        for (z = -n; z <= n; z++) {
          dx = cx + x; dz = cz + z
          if (x * x + z * z > pr * pr) continue
          th = Math.atan2(z, x)
          pd = Math.sqrt(x * x + z * z) / (pr * (0.82 + 0.18 * Math.sin(3 * th + ph)))
          if (pd > 1) continue
          if (!cavInAir(dx, 1, dz)) continue
          id1 = blockIdAt(level, AX + dx, AY + 1, AZ + dz)
          if (id1 !== 'minecraft:air') continue
          setBlock(level, AX + dx, AY, AZ + dz, 'minecraft:moss_block')
          hh = ihash(dx * 3 + 71, 733, dz * 5 + 73)
          r2 = Math.sqrt(dx * dx + dz * dz)
          if (hh < 0.20) setBlock(level, AX + dx, AY + 1, AZ + dz, 'minecraft:moss_carpet')
          else if (hh < 0.29) setBlock(level, AX + dx, AY + 1, AZ + dz, 'minecraft:short_grass')
          else if (hh < 0.315 && r2 > 10 && !(dz > 8 && Math.abs(dx) < 9)) {
            setBlock(level, AX + dx, AY + 1, AZ + dz, (hh < 0.302) ? 'minecraft:azalea' : 'minecraft:flowering_azalea')
          }
        }
      }
    }
    return patches.length
  }

  // ── 천장 장식 — 원본 MossCeilingCaveDecorator(천장 이끼 + 발광 열매 덩굴) · SporeBlossomCaveDecorator(포자꽃)
  function buildCeilingDecor(level) {
    var dx, dz, top, i, k, m, x, z
    var cols = []
    var R = Math.ceil(CAV.a * 1.04)
    for (dx = -R; dx <= R; dx++) {
      for (dz = -R; dz <= R; dz++) {
        top = cavTop(dx, dz)
        if (top >= 8) cols.push([dx, dz, top])
      }
    }
    var patches = []
    var tries, ang, rr, cx, cz, ct, pr, ph, n, th, pd, tp, hh, len, vid, okc
    for (tries = 0; tries < 200 && patches.length < 14; tries++) {
      ang = PI2 * ihash(tries * 3 + 31, 571, 5)
      rr = 4 + Math.sqrt(ihash(tries * 5 + 33, 577, 7)) * 27
      cx = Math.round(Math.cos(ang) * rr)
      cz = Math.round(Math.sin(ang) * rr)
      ct = cavTop(cx, cz)
      if (ct < 12) continue
      pr = 2.2 + ihash(tries * 7 + 35, 587, 9) * 2.2
      okc = true
      for (i = 0; i < patches.length; i++) {
        if (dist2(cx, cz, patches[i][0], patches[i][1]) < (pr + patches[i][3] + 1.5) * (pr + patches[i][3] + 1.5)) { okc = false; break }
      }
      if (!okc) continue
      patches.push([cx, cz, ct, pr])
      ph = ihash(tries * 11 + 37, 593, 11) * PI2
      n = Math.ceil(pr)
      for (x = -n; x <= n; x++) {
        for (z = -n; z <= n; z++) {
          if (x * x + z * z > pr * pr) continue
          th = Math.atan2(z, x)
          pd = Math.sqrt(x * x + z * z) / (pr * (0.82 + 0.18 * Math.sin(3 * th + ph)))
          if (pd > 1) continue
          tp = cavTop(cx + x, cz + z)
          if (tp < 9) continue
          // 천장 표면을 이끼로 (원본 moss_patch_ceiling)
          setBlock(level, AX + cx + x, AY + tp + 1, AZ + cz + z, 'minecraft:moss_block')
          if (ihash(cx + x, 601, cz + z) < 0.45) setBlock(level, AX + cx + x, AY + tp + 2, AZ + cz + z, 'minecraft:moss_block')
          // 발광 열매 덩굴 (cave_vines · berries=true → 빛 14)
          hh = ihash(cx + x, 607, cz + z)
          if (hh < 0.20) {
            len = 1 + Math.floor(ihash(cx + x, 613, cz + z) * 4)
            for (m = 0; m < len; m++) {
              if (blockIdAt(level, AX + cx + x, AY + tp - m, AZ + cz + z) !== 'minecraft:air') break
              vid = (m === len - 1) ? 'minecraft:cave_vines[berries=true]' : 'minecraft:cave_vines_plant[berries=true]'
              setBlock(level, AX + cx + x, AY + tp - m, AZ + cz + z, vid)
              ARENA_STAT.vines++
            }
          }
        }
      }
    }
    // 천장 이끼 밖에도 드문드문 발광 열매 덩굴
    for (i = 0; i < cols.length; i++) {
      dx = cols[i][0]; dz = cols[i][1]; top = cols[i][2]
      if (top < 11) continue
      if (ihash(dx * 7 + 41, 617, dz * 5 + 43) > 0.016) continue
      len = 1 + Math.floor(ihash(dx, 619, dz) * 3)
      for (m = 0; m < len; m++) {
        if (blockIdAt(level, AX + dx, AY + top - m, AZ + dz) !== 'minecraft:air') break
        vid = (m === len - 1) ? 'minecraft:cave_vines[berries=true]' : 'minecraft:cave_vines_plant[berries=true]'
        setBlock(level, AX + dx, AY + top - m, AZ + dz, vid)
        ARENA_STAT.vines++
      }
    }
    // 포자꽃(spore_blossom) — 천장에 매달림 · 간격 5.5블록 · 최대 44송이
    var spores = []
    var order = []
    var a, tmp
    for (i = 0; i < cols.length; i++) {
      dx = cols[i][0]; dz = cols[i][1]; top = cols[i][2]
      if (top < 10) continue
      if (ihash(dx * 11 + 53, 631, dz * 13 + 47) > 0.11) continue
      order.push(i)
    }
    for (i = order.length - 1; i > 0; i--) {
      a = Math.floor(ihash(i, 641, 17) * (i + 1))
      tmp = order[i]; order[i] = order[a]; order[a] = tmp
    }
    for (k = 0; k < order.length && spores.length < 44; k++) {
      i = order[k]
      dx = cols[i][0]; dz = cols[i][1]; top = cols[i][2]
      okc = true
      for (m = 0; m < spores.length; m++) {
        if (dist2(dx, dz, spores[m][0], spores[m][1]) < 5.5 * 5.5) { okc = false; break }
      }
      if (!okc) continue
      if (blockIdAt(level, AX + dx, AY + top, AZ + dz) !== 'minecraft:air') continue
      setBlock(level, AX + dx, AY + top, AZ + dz, 'minecraft:spore_blossom')
      spores.push([dx, dz, top])
    }
    ARENA_STAT.spores = spores.length
    ARENA_STAT.ceilPatches = patches.length
  }

  function buildArena(server) {
    if (!server) return false
    var level = server.getLevel(DIM)
    if (!level) return false
    var fl = Math.ceil(A.clearR)
    cmd(server, 'execute in ' + DIM + ' run forceload add ' + (AX - fl) + ' ' + (AZ - fl) + ' ' + (AX + fl) + ' ' + (AZ + fl))
    var dz, dx, dy, top, lo, hi, has, xW, rem, yTop, id, r, slabR
    ARENA_STAT.blocks = 0
    ARENA_STAT.fills = 0
    ARENA_STAT.vines = 0
    ARENA_STAT.spores = 0
    ARENA_STAT.spikes = 0
    ARENA_STAT.mossPatches = 0
    ARENA_STAT.ceilPatches = 0
    // 1) 지하 암반 + 바닥 지지대(deepslate) → 공동(air) 캐기 · 벽면 변이 — z 행 단위 fill
    slabR = CAV.slabR
    for (dz = -slabR; dz <= slabR; dz++) {
      xW = Math.floor(Math.sqrt(slabR * slabR - dz * dz))
      if (xW < 0) continue
      fillBox(server, AX - xW, AY - CAV.slab, AZ + dz, AX + xW, AY, AZ + dz, 'minecraft:deepslate')
      if (Math.abs(dz) <= CAV.rockR) {
        rem = 1 - (dz / CAV.rockR) * (dz / CAV.rockR)
        yTop = Math.floor(CAV.cy + CAV.rockB * Math.sqrt(rem > 0 ? rem : 0)) + CAV.rockPad
        if (yTop >= 1) fillBox(server, AX - xW, AY + 1, AZ + dz, AX + xW, AY + yTop, AZ + dz, 'minecraft:deepslate')
        for (dy = 1; dy <= CAV.topScan; dy++) {
          lo = 1; hi = -1; has = false
          for (dx = -xW; dx <= xW; dx++) {
            if (cavInAir(dx, dy, dz)) { if (!has) { lo = dx; has = true } hi = dx }
          }
          if (!has) continue
          fillBox(server, AX + lo, AY + dy, AZ + dz, AX + hi, AY + dy, AZ + dz, 'minecraft:air')
          if (lo - 1 >= -xW) setBlock(level, AX + lo - 1, AY + dy, AZ + dz, rockSkin(lo - 1, dy, dz))
          if (hi + 1 <= xW) setBlock(level, AX + hi + 1, AY + dy, AZ + dz, rockSkin(hi + 1, dy, dz))
        }
      }
    }
    // 2) 바닥·천장 표면 변이 — 공기와 맞닿은 칸만
    for (dz = -slabR; dz <= slabR; dz++) {
      xW = Math.floor(Math.sqrt(slabR * slabR - dz * dz))
      for (dx = -xW; dx <= xW; dx++) {
        top = cavTop(dx, dz)
        if (top < 1) continue
        id = rockSkin(dx, top + 1, dz)
        if (id !== 'minecraft:deepslate') setBlock(level, AX + dx, AY + top + 1, AZ + dz, id)
        if (cavInAir(dx, 1, dz)) {
          id = floorSkin(dx, dz)
          if (id !== 'minecraft:deepslate') setBlock(level, AX + dx, AY, AZ + dz, id)
        }
      }
    }
    // 3) 중앙 제단 — 원본 중앙 소환 블록 자리(발밑)를 자수정·백철석 제단으로 (보스는 스크립트가 소환)
    for (dx = -2; dx <= 2; dx++) {
      for (dz = -2; dz <= 2; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r < 1.5) setBlock(level, AX + dx, AY, AZ + dz, 'minecraft:amethyst_block')
        else if (r < 2.7) setBlock(level, AX + dx, AY, AZ + dz, 'minecraft:calcite')
      }
    }
    // 4) 낙사 방지 배리어 링 — r32 (전투 반경) · AY+1 ~ AY+10 · 360° 빈틈 없음
    for (dx = -33; dx <= 33; dx++) {
      for (dz = -33; dz <= 33; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r < A.wallR - A.wallBand || r > A.wallR + A.wallBand) continue
        for (dy = A.wallBarrierFrom; dy <= A.wallBarrierTo; dy++) {
          setBlock(level, AX + dx, AY + dy, AZ + dz, 'minecraft:barrier')
        }
      }
    }
    // 5) 결정 가시 (원본 SpikeCaveDecorator 확장) — 가장자리 바닥에서 중앙을 향해 기울어 솟음
    ARENA_STAT.spikes = buildSpikes(level)
    // 6) 바닥 이끼 패치 (원본 MossFloorCaveDecorator — lush moss_patch)
    ARENA_STAT.mossPatches = buildFloorMoss(level)
    // 7) 천장 이끼 + 발광 열매 덩굴 + 포자꽃 (원본 MossCeiling / SporeBlossom)
    buildCeilingDecor(level)
    // 8) 남쪽 퇴장 포탈 바닥 (개방 상태)
    setExitFloor(level, AX + A.exit.dx, AZ + A.exit.dz, false)
    ARENA_STAT.built++
    try { server.persistentData.putString(B.arenaKey, '1') } catch (ePk) {}
    safe('arena_log', function () {
      console.info(TAG + ' 아레나 「공허의 꽃 동굴」 생성 완료 — ' + DIM + ' (' + AX + ',' + AY + ',' + AZ + ') 전투 r' + A.r +
        ' · 공동 r≈' + A.outerR + ' · 천장 ' + (CAV.cy + CAV.b) + ' · 결정 가시 ' + ARENA_STAT.spikes + ' · 이끼 패치 ' + ARENA_STAT.mossPatches +
        ' · 천장 이끼 ' + ARENA_STAT.ceilPatches + ' · 포자꽃 ' + ARENA_STAT.spores + ' · 발광 덩굴 ' + ARENA_STAT.vines + ' · 블록 ' + ARENA_STAT.blocks)
    })
    return true
  }
  function setExitFloor(level, ox, oz, locked) {
    if (!level) return false
    var ddx, ddz, r, id
    for (ddx = -2; ddx <= 2; ddx++) {
      for (ddz = -2; ddz <= 2; ddz++) {
        r = Math.sqrt(ddx * ddx + ddz * ddz)
        if (r > 2.2) continue
        if (r < 0.8) id = locked ? 'minecraft:crying_obsidian' : 'minecraft:glowstone'
        else if (r < 1.6) id = locked ? 'minecraft:polished_blackstone' : 'minecraft:amethyst_block'
        else id = 'minecraft:deepslate_tiles'
        setBlock(level, ox + ddx, AY, oz + ddz, id)
        if (r < 2.0) setBlock(level, ox + ddx, AY + 1, oz + ddz, 'minecraft:air')
      }
    }
    return true
  }
  function isArenaBuilt(level) {
    if (!level) return false
    if (blockIdAt(level, AX, AY, AZ) !== 'minecraft:amethyst_block') return false
    if (!isAirId(blockIdAt(level, AX, AY + 1, AZ))) return false
    if (!isAirId(blockIdAt(level, AX, AY + 2, AZ))) return false
    var ceil = blockIdAt(level, AX, AY + Math.round(CAV.cy + CAV.b), AZ)
    if (!isRockId(ceil) && ceil !== 'minecraft:moss_block') return false
    var fl = blockIdAt(level, AX + 20, AY, AZ)
    if (!isRockId(fl) && fl !== 'minecraft:moss_block') return false
    if (!inCrystalOrBarrier(blockIdAt(level, AX + A.wallR, AY + 2, AZ))) return false
    if (!inCrystalOrBarrier(blockIdAt(level, AX - A.wallR, AY + 5, AZ))) return false
    if (!inCrystalOrBarrier(blockIdAt(level, AX, AY + 5, AZ + A.wallR))) return false
    if (!inCrystalOrBarrier(blockIdAt(level, AX, AY + 5, AZ - A.wallR))) return false
    if (!isRockId(blockIdAt(level, AX + 41, AY + CAV.cy, AZ))) return false
    return true
  }

  function arenaMarked(server) {
    try { return String(server.persistentData.getString(B.arenaKey) || '') === '1' } catch (e) { return false }
  }
  function ensureArena(server) {
    if (!server) return false
    var level = server.getLevel(DIM)
    if (!level) return false
    if (arenaMarked(server) && isArenaBuilt(level)) return true
    return buildArena(server)
  }

  // ══════════════════════════════════════════════════════════════
  //  입구 제단 (시작의 섬 4구역 늪지 · 기존 보스 포탈 남쪽 13블록)
  // ══════════════════════════════════════════════════════════════
  function padBuilt(server, level) {
    var mark = false
    try { mark = String(server.persistentData.getString(B.padKey) || '') === '1' } catch (e) { mark = false }
    if (!mark) return false
    var y = 0
    try { y = Number(server.persistentData.getInt('rrpg_boss_void_pad_y')) } catch (e1) { y = 0 }
    if (!(y > 0)) return true
    var ps = S.padSpot()
    var id = blockIdAt(level, ps.x, y, ps.z)
    return id === 'minecraft:crying_obsidian' || id === 'minecraft:amethyst_block' || id === 'minecraft:glowstone' || id === 'minecraft:deepslate_tiles' || id === 'minecraft:polished_blackstone'
  }
  function ensurePad(server) {
    if (!server) return false
    var level = server.getLevel(PAD_DIM)
    if (!level) return false
    if (padBuilt(server, level)) { PAD_READY = true; return true }
    var ps = S.padSpot()
    var px = Math.round(ps.x), pz = Math.round(ps.z)
    // 지표 찾기 — 위에서 아래로 내려오며 처음 만난 물(수면)과 고체 지면을 각각 기억한다.
    //   늪지라 물 위면 수면 높이에 제단을 띄우고 아래를 돌로 채운다 (수중 제단 방지).
    var solidY = -1, waterY = -1
    var y, id
    for (y = 140; y >= 0; y--) {
      id = blockIdAt(level, px, y, pz)
      if (isAirId(id)) continue
      if (id === 'minecraft:water' || id === 'minecraft:kelp' || id === 'minecraft:kelp_plant' || id === 'minecraft:seagrass' || id === 'minecraft:tall_seagrass') {
        if (waterY < 0) waterY = y
        continue
      }
      if (id === 'minecraft:short_grass' || id === 'minecraft:tall_grass' || id === 'minecraft:fern' || id === 'minecraft:large_fern' || id === 'minecraft:moss_carpet' || id === 'minecraft:vine' || id === 'minecraft:pink_petals') continue
      // 나무잎·줄기·버섯 같은 장식물은 지면으로 치지 않는다 (나무 위에 제단이 생기는 것 방지)
      if (id.indexOf('leaves') >= 0 || id.indexOf('_log') >= 0 || id.indexOf('_wood') >= 0 || id.indexOf('mushroom') >= 0 || id === 'minecraft:azalea' || id === 'minecraft:flowering_azalea') continue
      solidY = y
      break
    }
    var baseY = solidY
    if (waterY > baseY) baseY = waterY
    if (!(baseY > 0)) baseY = AY
    var dx, dz, r, x, z, ddx, ddz
    var R = Math.ceil(ps.r + 1.6)
    for (dx = -R; dx <= R; dx++) {
      for (dz = -R; dz <= R; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r > ps.r + 1.2) continue
        x = px + dx; z = pz + dz
        // 지지 기둥 — 물/공중 위면 아래로 4칸 채움
        for (y = baseY - 1; y >= baseY - 4; y--) {
          id = blockIdAt(level, x, y, z)
          if (isAirId(id) || id === 'minecraft:water' || id === 'minecraft:kelp' || id === 'minecraft:seagrass') setBlock(level, x, y, z, 'minecraft:cobbled_deepslate')
        }
        id = 'minecraft:deepslate_tiles'
        if (r < 0.9) id = 'minecraft:crying_obsidian'
        else if (r < 2.0) id = 'minecraft:amethyst_block'
        else if (r < 2.8 && ((dx === 0 || dz === 0) && Math.abs(dx) + Math.abs(dz) === 2)) id = 'minecraft:glowstone'
        else if (r > ps.r + 0.4) id = 'minecraft:polished_blackstone'
        setBlock(level, x, baseY, z, id)
        // 위 공간 정리
        for (y = baseY + 1; y <= baseY + 5; y++) {
          if (r <= ps.r + 1.0) setBlock(level, x, y, z, 'minecraft:air')
        }
      }
    }
    // 네 모서리 영혼랜턴 기둥
    var peds = [[-4, -4], [4, -4], [-4, 4], [4, 4]]
    for (ddx = 0; ddx < peds.length; ddx++) {
      x = px + peds[ddx][0]; z = pz + peds[ddx][1]
      setBlock(level, x, baseY, z, 'minecraft:cobbled_deepslate')
      setBlock(level, x, baseY + 1, z, 'minecraft:chiseled_deepslate')
      setBlock(level, x, baseY + 2, z, 'minecraft:soul_lantern')
    }
    try { server.persistentData.putString(B.padKey, '1') } catch (ePk) {}
    try { server.persistentData.putInt('rrpg_boss_void_pad_y', baseY) } catch (ePy) {}
    PAD_READY = true
    safe('pad_log', function () { console.info(TAG + ' 입구 제단 생성 완료 — ' + PAD_DIM + ' (' + px + ',' + baseY + ',' + pz + ')') })
    return true
  }
  function padY(server) {
    var y = 0
    try { y = Number(server.persistentData.getInt('rrpg_boss_void_pad_y')) } catch (e) {}
    if (!(y > 0)) y = 65
    return y
  }

  // ══════════════════════════════════════════════════════════════
  //  보스 소환 · 속성
  // ══════════════════════════════════════════════════════════════
  function attrInst(ent, name) {
    if (!ent || !AttributesCls) return null
    try {
      var holder = AttributesCls[name]
      if (!holder) return null
      return ent.getAttribute(holder)
    } catch (e) { return null }
  }
  function setAttrBase(ent, name, v) {
    var inst = attrInst(ent, name)
    if (inst && typeof inst.setBaseValue === 'function') {
      try { inst.setBaseValue(Number(v)); return true } catch (e) {}
    }
    return false
  }
  function applyBossData(ent, hpMax, atk) {
    if (!ent) return false
    var hp = Number(hpMax)
    if (!(hp > 0)) hp = B.hp
    var a = Number(atk)
    if (!(a > 0)) a = B.attack
    try {
      ent.persistentData.putInt('raks_rpg_mob_level', B.level)
      ent.persistentData.putInt('raks_rpg_mob_zone', B.zone)
      ent.persistentData.putString('raks_rpg_mob_kind', B.kind)
      ent.persistentData.putString('rrpg_void_diff', (FIGHT && FIGHT.diff) ? FIGHT.diff : '')
    } catch (e0) {}
    try { ent.addTag(B.tag) } catch (e1) {}
    try { ent.addTag(B.tagBoss) } catch (e2) {}
    try { if (typeof ent.setCustomName === 'function') ent.setCustomName(Text.of(B.name)) } catch (e25) {}
    try { if (typeof ent.setCustomNameVisible === 'function') ent.setCustomNameVisible(false) } catch (e3) {}
    try { if (typeof ent.setPersistenceRequired === 'function') ent.setPersistenceRequired() } catch (e4) {}
    try { if (typeof ent.setNoAi === 'function') ent.setNoAi(false) } catch (e5) {}
    // 원본 BOMD 속성 위에 우리 Lv.20 수치를 직접 덮어쓴다 (raks_mobs 가 MAX_HEALTH 상한을 1,000,000 으로 확장)
    setAttrBase(ent, 'MAX_HEALTH', hp)
    setAttrBase(ent, 'ATTACK_DAMAGE', a)
    setAttrBase(ent, 'ARMOR', B.armor)
    setAttrBase(ent, 'KNOCKBACK_RESISTANCE', B.knockbackResist)
    setAttrBase(ent, 'FOLLOW_RANGE', B.followRange)
    try { if (typeof ent.setHealth === 'function') ent.setHealth(hp) } catch (e6) {}
    return true
  }
  function ensureBossStats(ent, hpMax, atk) {
    if (!ent) return
    try {
      var curMax = Number(ent.getMaxHealth())
      if (Math.abs(curMax - Number(hpMax)) > 1) {
        setAttrBase(ent, 'MAX_HEALTH', hpMax)
        var h = Number(ent.getHealth())
        if (h > hpMax) {
          try { ent.setHealth(hpMax) } catch (e0) {}
        }
      }
      var curAtk = 0
      var ai = attrInst(ent, 'ATTACK_DAMAGE')
      if (ai) curAtk = Number(ai.getValue())
      if (Math.abs(curAtk - Number(atk)) > 0.05) setAttrBase(ent, 'ATTACK_DAMAGE', atk)
      var curArm = 0
      var mi = attrInst(ent, 'ARMOR')
      if (mi) curArm = Number(mi.getValue())
      if (Math.abs(curArm - B.armor) > 0.05) setAttrBase(ent, 'ARMOR', B.armor)
      try { if (typeof ent.setCustomNameVisible === 'function') ent.setCustomNameVisible(false) } catch (e1) {}
    } catch (e) { warnOnce('stats', e) }
  }
  function numOr(v, def) {
    var n = Number(v)
    return (isFinite(n) && n > 0) ? n : def
  }
  function discardTagged(level, tag) {
    if (!level) return 0
    var all = []
    try { collectInto(level.getAllEntities(), all) } catch (e0) { for (var k in all) {} return 0 }
    var n = 0
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !hasTag(e, tag)) continue
      try { e.discard(); n++ } catch (e1) {}
    }
    return n
  }
  function discardTaggedNear(level, tag, cx, cz, radius) {
    if (!level) return 0
    var all = []
    try { collectInto(level.getAllEntities(), all) } catch (e0) { return 0 }
    var n = 0
    var r2 = radius * radius
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !hasTag(e, tag)) continue
      try {
        if (dist2(e.x, e.z, cx, cz) > r2) continue
        e.discard(); n++
      } catch (e1) {}
    }
    return n
  }
  function findTaggedNear(level, tag, x, y, z, radius) {
    if (!level) return null
    var all = []
    try { collectInto(level.getAllEntities(), all) } catch (e0) { return null }
    var best = null, bd = radius * radius
    for (var i = 0; i < all.length; i++) {
      var e = all[i]
      if (!e || !hasTag(e, tag)) continue
      var d = dist2(Number(e.x), Number(e.z), x, z)
      if (d <= bd) { bd = d; best = e }
    }
    return best
  }
  function removeHealBlocksAround(level, cx, cz, radius) {
    if (!level) return 0
    var n = 0
    var R = Math.ceil(radius)
    var bx = Math.floor(cx), bz = Math.floor(cz)
    for (var dx = -R; dx <= R; dx += 1) {
      for (var dz = -R; dz <= R; dz += 1) {
        if (dx * dx + dz * dz > radius * radius) continue
        for (var y = AY; y <= AY + 4; y++) {
          var id = blockIdAt(level, bx + dx, y, bz + dz)
          if (id === B.healBlockId || id === B.vineWallId) {
            setBlock(level, bx + dx, y, bz + dz, 'minecraft:air')
            n++
          }
        }
      }
    }
    if (n > 0) HEAL_STAT.blocksRemoved += n
    return n
  }
  // BOMD BlossomAction 은 반경 15 · 8방향에 꽃봉오리(void_blossom)를 심는다 — 그 8기둥 주변만 저렴하게 정리
  function scanHealColumns(level, boss) {
    if (!level || !boss) return 0
    var n = 0
    var bx = Number(boss.x), bz = Number(boss.z)
    var ang, px, pz, dx, dz, y, id
    for (var i = 0; i < 8; i++) {
      ang = PI2 * i / 8
      px = Math.floor(bx + Math.cos(ang) * 15.0)
      pz = Math.floor(bz + Math.sin(ang) * 15.0)
      for (dx = -1; dx <= 1; dx++) {
        for (dz = -1; dz <= 1; dz++) {
          for (y = AY; y <= AY + 4; y++) {
            id = blockIdAt(level, px + dx, y, pz + dz)
            if (id === B.healBlockId || id === B.vineWallId) {
              setBlock(level, px + dx, y, pz + dz, 'minecraft:air')
              n++
            }
          }
        }
      }
    }
    if (n > 0) HEAL_STAT.blocksRemoved += n
    return n
  }

  function spawnBoss(server, diffId) {
    if (!server || FIGHT) return null
    var level = server.getLevel(DIM)
    if (!level) return null
    ensureArena(server)
    discardTaggedNear(level, B.tagBoss, AX, AZ, A.r + 10)
    removeHealBlocksAround(level, AX, AZ, 20)
    var sx = AX + A.spawn.dx + 0.5
    var sy = AY + 1
    var sz = AZ + A.spawn.dz + 0.5
    // 이름은 applyBossData 에서 KubeJS 로 붙인다 — summon NBT 는 태그만 (따옴표 이스케이프 오류 방지)
    var nbt = '{Tags:["' + B.tag + '","' + B.tagBoss + '"],CustomNameVisible:0b,PersistenceRequired:1b,NoAI:0b}'
    cmd(server, 'execute in ' + DIM + ' run summon ' + B.id + ' ' + sx + ' ' + sy + ' ' + sz + ' ' + nbt)
    var ent = findTaggedNear(level, B.tagBoss, sx, sy, sz, 8)
    if (!ent) {
      safe('spawn_fail', function () { console.error(TAG + ' 보스 소환 실패 — summon 후 엔티티를 찾지 못했습니다 (' + sx + ',' + sy + ',' + sz + ')') })
      return null
    }
    return ent
  }

  // ══════════════════════════════════════════════════════════════
  //  보스바 · 전투 시작
  // ══════════════════════════════════════════════════════════════
  function bossbarStart(server, hpMax) {
    var hpv = Math.max(1, Math.round(Number(hpMax) || B.hp))
    cmd(server, 'bossbar remove ' + BOSSBAR_ID)
    cmd(server, 'bossbar add ' + BOSSBAR_ID + ' {"text":"' + B.name + '  Lv.' + B.level + '","color":"light_purple"}')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' color purple')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' style notched_10')
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' max ' + hpv)
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' value ' + hpv)
  }
  function bossbarPlayers(server, names) {
    if (!names || names.length === 0) return
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' players ' + names.join(' '))
  }
  function bossbarUpdate(server) {
    if (!FIGHT) return
    var boss = FIGHT.boss
    var nav = 0
    try { nav = Number(boss.getHealth()) } catch (e0) { nav = 0 }
    try { nav = Math.max(0, Math.ceil(nav)) } catch (e1) {}
    cmd(server, 'bossbar set ' + BOSSBAR_ID + ' value ' + nav)
  }
  function removeBossbar(server) {
    cmd(server, 'bossbar remove ' + BOSSBAR_ID)
  }
  function startFight(server, boss, diffId) {
    if (!server || !boss) return false
    var dk = S.normDiff(diffId || DEFAULT_DIFF)
    var def = S.diffOf(dk)
    var list = arenaPlayers(server, 2)
    var partyN = list.length
    if (!(partyN > 0)) partyN = 1
    var hpScale = S.partyHpMult(partyN)
    var atkScale = S.partyAtkMult(partyN)
    var hpMax = Math.round(Number(def.hp) * hpScale)
    var atk = Math.round(Number(def.attack) * atkScale * 100) / 100
    FIGHT = {
      server: server,
      boss: boss,
      key: entityKey(boss),
      diff: def.id,
      diffName: def.name,
      phase: 1,
      startTick: TICK,
      deadlineTick: TICK + B.timeLimitTicks,
      hpMax: hpMax,
      atk: atk,
      partySize: partyN,
      hpMult: hpScale,
      atkMult: atkScale,
      deaths: 0,
      emptyTicks: 0,
      lastDeathTick: -1,
      participants: {},
      participantNames: [],
      barKey: '',
      lastHitbox: -1,
      ms75: false,
      ms50: false,
      ms25: false,
      barrage: null,
      pendingBarrages: [],
      barrageSeq: 0,
      nextBarrageTick: 0,
      lastHealReplaceTick: -1000,
      origSeq: 0,
      marks: []
    }
    applyBossData(boss, hpMax, atk)
    syncExitPortalVisual(server, true)
    bossbarStart(server, hpMax)
    refreshParticipants(server)
    removeHealBlocksAround(server.getLevel(DIM), AX, AZ, 20)
    // 첫 등장 배너 + 카메라 흔들림
    fxArena(server, { act: 'phase', phase: 1, title: B.name, sub: 'Lv.' + B.level + ' · ' + def.name + ' · 공허의 꽃 정원', color: S.COLORS.phase1 }, 6)
    sendShake(server, 0.45, 300)
    playSoundAt(server, 'minecraft:entity.wither.spawn', 0.55, 1.35, AX, AY + 4, AZ)
    safe('fight_log', function () { console.info(TAG + ' 전투 시작 — ' + def.name + ' · HP ' + hpMax + ' · ATK ' + atk + ' · 파티 ' + partyN + '명') })
    return true
  }
  function refreshParticipants(server) {
    if (!FIGHT) return []
    var list = arenaPlayers(server, 2)
    var map = {}
    var names = []
    var i, p, u
    for (i = 0; i < list.length; i++) {
      p = list[i]
      u = uuidStr(p) || nameOf(p)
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
      if (FIGHT.emptyTicks >= 40) endFight(server, FIGHT.deaths > 0 ? 'wipe' : 'leave')
    } else {
      FIGHT.emptyTicks = 0
    }
    return list
  }
  function enforceTarget(boss) {
    if (!boss) return
    var tgt = null
    try { tgt = boss.getTarget() } catch (e0) {}
    var ok = false
    if (tgt && isPlayerLike(tgt) && alive(tgt) && !isCreative(tgt) && entityDimId(tgt) === DIM && dist2(tgt.x, tgt.z, AX, AZ) <= (A.r + 2) * (A.r + 2)) ok = true
    if (ok) return
    var srv = serverOfEnt(boss)
    var list = arenaPlayers(srv, 1)
    var best = null, bd = 1e18, d
    for (var i = 0; i < list.length; i++) {
      var p = list[i]
      if (!p || !alive(p) || isCreative(p)) continue
      d = dist2(p.x, p.z, boss.x, boss.z)
      if (d < bd) { bd = d; best = p }
    }
    try { boss.setTarget(best) } catch (e1) {}
  }

  // ══════════════════════════════════════════════════════════════
  //  데미지 · 상태
  // ══════════════════════════════════════════════════════════════
  function dmgScale() {
    if (!FIGHT) return 1
    var def = S.diffOf(FIGHT.diff)
    var m = Number(def.dmgMult)
    if (!(m > 0)) m = 1
    return m * Number(FIGHT.atkMult || 1)
  }
  function damagePlayer(p, amount, boss) {
    if (!p || !alive(p)) return false
    if (isCreative(p)) return false
    var amt = Number(amount) || 0
    if (!(amt > 0)) return false
    try {
      if (typeof p.damageSources === 'function' && typeof p.hurt === 'function') {
        var src = p.damageSources().mobAttack(boss || null)
        if (src) return !!p.hurt(src, amt)
      }
    } catch (e0) {}
    try { if (typeof p.hurt === 'function') return !!p.hurt(amt) } catch (e1) {}
    return false
  }
  function poisonPlayer(server, p, ticks, amp) {
    if (!p) return
    var sec = Math.max(1, Math.round((Number(ticks) || 20) / 20))
    cmd(server, 'execute in ' + DIM + ' run effect give ' + nameOf(p) + ' minecraft:poison ' + sec + ' ' + (amp || 0) + ' true')
  }
  function effectGive(server, p, effectId, ticks, amp) {
    if (!p) return
    var sec = Math.max(1, Math.round((Number(ticks) || 20) / 20))
    cmd(server, 'execute in ' + DIM + ' run effect give ' + nameOf(p) + ' ' + effectId + ' ' + sec + ' ' + (amp || 0) + ' true')
  }

  // ══════════════════════════════════════════════════════════════
  //  원본 BOMD 공격 → 눈에 띄는 텔레그래프 + 수직 빛기둥 동기화
  // ══════════════════════════════════════════════════════════════
  function readHitbox(boss) {
    if (!boss) return -1
    if (!RaksBridge) return -1
    try { return Number(RaksBridge.hitboxId(boss)) } catch (e) { return -1 }
  }
  function clampArenaPos(x, z, margin) {
    var dx = Number(x) - AX, dz = Number(z) - AZ
    var len = Math.sqrt(dx * dx + dz * dz)
    var maxR = Math.max(1, A.r - margin)
    if (len > maxR) {
      dx = dx / len * maxR
      dz = dz / len * maxR
    }
    return { x: AX + dx, z: AZ + dz }
  }
  function currentTargetPos(boss, leadTicks) {
    var tgt = null
    try { tgt = boss.getTarget() } catch (e0) {}
    if (!tgt) { var srv = serverOfEnt(boss); var al = arenaPlayers(srv, 1); if (al.length > 0) tgt = al[0] }
    if (!tgt) return null
    var v = velOf(tgt)
    var lead = Number(leadTicks) || 0
    var raw = clampArenaPos(Number(tgt.x) + v.x * lead, Number(tgt.z) + v.z * lead, 3.2)
    return { x: raw.x, z: raw.z, p: tgt }
  }
  // 가시 솟구침: hitbox 1 감지(+20틱) → +10/+40/+70 틱 위치 확정 → +20 틱(1초) 뒤 착탄
  function scheduleSpikeStrikes(server, boss) {
    var marks = []
    for (var i = 0; i < O.spikeCount; i++) {
      var placeDelay = O.spikeFirstPlace + i * O.spikeGap
      addTask(TICK + placeDelay, function () {
        var srv = serverOfEnt(boss) || server
        if (!FIGHT || !boss || !alive(boss)) return
        var pos = currentTargetPos(boss, 8)
        if (!pos) return
        var cx = pos.x, cz = pos.z
        var fuseMs = O.spikeDelayTicks * 50
        fxVbCircle(srv, cx, cz, O.spikeRadius, fuseMs, 0)
        fxVbBeam(srv, cx, cz, 1.55, 30, fuseMs, 540)
        fxVbImpact(srv, cx, cz, O.spikeRadius + 0.6, 0, fuseMs, 500)
        marks.push({ kind: 'spike', x: Math.round(cx * 100) / 100, z: Math.round(cz * 100) / 100, at: TICK + O.spikeDelayTicks })
        if (FIGHT) { FIGHT.marks.push(marks[marks.length - 1]); if (FIGHT.marks.length > 80) FIGHT.marks.shift() }
      })
    }
  }
  // 꽃잎 칼날: hitbox 2 감지 → +18/+42/+65 틱 직선 밴드 (꽃잎 11발 · 보스→대상 거리로 도달 시간 계산)
  function schedulePetalStrikes(server, boss) {
    var delays = O.petalDelays
    for (var i = 0; i < delays.length; i++) {
      addTask(TICK + delays[i], function () {
        var srv = serverOfEnt(boss) || server
        if (!FIGHT || !boss || !alive(boss)) return
        var pos = currentTargetPos(boss, 0)
        if (!pos) return
        var tx = pos.x, tz = pos.z
        var dx = tx - Number(boss.x), dz = tz - Number(boss.z)
        var dist = Math.sqrt(dx * dx + dz * dz)
        var axis = Math.atan2(dz, dx)
        var bandDir = axis + Math.PI / 2
        // 꽃잎 칼날 투사체 속도 0.9블록/틱 → 중심 도달까지 dist/0.9 틱
        var travelTicks = Math.max(6, Math.min(26, Math.ceil(dist / O.petalSpeed)))
        var durMs = travelTicks * 50 + 80
        fxVbLine(srv, tx, tz, O.petalHalfWidth, O.petalHalfLen, bandDir, durMs, 0)
        // 도달 순간 — 밴드를 따라 수직 빔 5개 (중앙 + ±4 + ±7)
        var offs = [0, -4.5, 4.5, -7.0, 7.0]
        var c = Math.cos(bandDir), s = Math.sin(bandDir)
        for (var k = 0; k < offs.length; k++) {
          var bx = tx + c * offs[k], bz = tz + s * offs[k]
          if (dist2(bx, bz, AX, AZ) > (A.r - 0.5) * (A.r - 0.5)) continue
          fxVbBeam(srv, bx, bz, 0.95, 24, durMs, 430)
        }
        fxVbImpact(srv, tx, tz, 2.2, 0, durMs, 380)
        if (FIGHT) {
          FIGHT.marks.push({ kind: 'petal', x: Math.round(tx * 100) / 100, z: Math.round(tz * 100) / 100, dir: Math.round(bandDir * 1000) / 1000, at: TICK + travelTicks })
          if (FIGHT.marks.length > 80) FIGHT.marks.shift()
        }
      })
    }
  }
  // 가시 파도: hitbox 3/4/5 → 반경 7/14/21 원형 예고 + 30틱 뒤 링 빔
  function onWaveHitbox(server, boss, hitboxId) {
    var wcfg = null
    for (var i = 0; i < O.wave.length; i++) { if (O.wave[i].id === hitboxId) { wcfg = O.wave[i]; break } }
    if (!wcfg) return
    var bx = Number(boss.x), bz = Number(boss.z)
    var durMs = wcfg.delayTicks * 50
    fxVbCircle(server, bx, bz, wcfg.radius + 0.6, durMs, 0)
    // 링을 따라 수직 빔 + 원형 충격파
    var n = 16
    var ang, px, pz
    for (i = 0; i < n; i++) {
      ang = PI2 * i / n
      px = bx + Math.cos(ang) * wcfg.radius
      pz = bz + Math.sin(ang) * wcfg.radius
      if (dist2(px, pz, AX, AZ) > (A.r - 0.3) * (A.r - 0.3)) continue
      fxVbBeam(server, px, pz, 0.85, 24, durMs, 460)
    }
    fxVbImpact(server, bx, bz, wcfg.radius + 0.8, 0, durMs, 520)
    if (FIGHT) {
      FIGHT.marks.push({ kind: 'wave', radius: wcfg.radius, at: TICK + wcfg.delayTicks })
      if (FIGHT.marks.length > 80) FIGHT.marks.shift()
    }
  }
  function syncOriginalAttack(server, boss) {
    var id = readHitbox(boss)
    if (!(id >= 0)) return
    if (id === FIGHT.lastHitbox) return
    var prev = FIGHT.lastHitbox
    FIGHT.lastHitbox = id
    if (id === 1) {
      FIGHT.origSeq++
      scheduleSpikeStrikes(server, boss)
    } else if (id === 2) {
      schedulePetalStrikes(server, boss)
    } else if (id === 3 || id === 4 || id === 5) {
      onWaveHitbox(server, boss, id)
    } else if (id === 6) {
      // 포자탄 조준 표식 — 대상 발밑에 작은 원형 예고 (투사체 발사 t0+45 ≈ 1.25초 뒤)
      var pos = currentTargetPos(boss, 0)
      if (pos) fxVbCircle(server, pos.x, pos.z, 1.8, 1200, 0)
    }
    if (prev < 0 && id !== 0) {
      // 첫 감지 기록 (QA·상태용)
      if (FIGHT) { FIGHT.lastAttackAt = TICK; FIGHT.lastAttackState = id }
    } else if (FIGHT) {
      FIGHT.lastAttackAt = TICK
      FIGHT.lastAttackState = id
    }
  }
  // 포자탄 착탄 추적 — impacted 전환 순간 반경 7 포자 지대 예고(1.5초) + 링 빔
  function trackSporeBall(ent) {
    if (!ent) return
    for (var i = 0; i < PROJECTILES.length; i++) { if (PROJECTILES[i].ent === ent) return }
    PROJECTILES.push({ ent: ent, handled: false, key: entityKey(ent) })
  }
  function tickProjectiles() {
    if (!PROJECTILES.length) return
    for (var i = PROJECTILES.length - 1; i >= 0; i--) {
      var pr = PROJECTILES[i]
      var e = pr.ent
      var gone = false
      try {
        if (!e || (typeof e.isRemoved === 'function' && e.isRemoved()) || !alive(e)) gone = true
      } catch (e0) { gone = true }
      if (gone) { PROJECTILES.splice(i, 1); continue }
      if (pr.handled) continue
      var imp = false
      try { if (RaksBridge && typeof RaksBridge.projectileImpacted === 'function') imp = !!RaksBridge.projectileImpacted(e) } catch (e1) { imp = false }
      if (!imp) continue
      pr.handled = true
      var srv = serverOfEnt(e) || (FIGHT ? FIGHT.server : null)
      if (!srv) continue
      var fx = Math.floor(Number(e.x)) + 0.5
      var fz = Math.floor(Number(e.z)) + 0.5
      var fuseMs = O.sporeFuseTicks * 50
      fxVbCircle(srv, fx, fz, O.sporeRadius, fuseMs, 0)
      var n = 16
      for (var k = 0; k < n; k++) {
        var ang = PI2 * k / n
        var px = fx + Math.cos(ang) * 7.0
        var pz = fz + Math.sin(ang) * 7.0
        if (dist2(px, pz, AX, AZ) > (A.r - 0.3) * (A.r - 0.3)) continue
        fxVbBeam(srv, px, pz, 0.9, 24, fuseMs, 460)
      }
      fxVbImpact(srv, fx, fz, 7.8, 0, fuseMs, 520)
      if (FIGHT) {
        FIGHT.marks.push({ kind: 'spore', x: Math.round(fx * 100) / 100, z: Math.round(fz * 100) / 100, at: TICK + O.sporeFuseTicks })
        if (FIGHT.marks.length > 80) FIGHT.marks.shift()
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  공허 연속 포격 (회복 패턴 대체) — 사각 타일 + 수직 빛기둥
  // ══════════════════════════════════════════════════════════════
  function snapCenter(raw, half) {
    var hs = Math.max(0.25, Number(half) || 1)
    return Math.round(Number(raw) - hs) + hs
  }
  function inTile(px, pz, cx, cz, half) {
    var hs = Math.max(0.25, Number(half) || 1)
    return Math.abs(Number(px) - Number(cx)) < hs && Math.abs(Number(pz) - Number(cz)) < hs
  }
  function randomArenaPoint(half) {
    var maxR = A.r - half - 1.2
    if (maxR < 2) maxR = 2
    var tries, ang, rr, x, z
    for (tries = 0; tries < 16; tries++) {
      ang = Math.random() * PI2
      rr = Math.sqrt(Math.random()) * maxR
      x = AX + Math.cos(ang) * rr
      z = AZ + Math.sin(ang) * rr
      // 퇴장 포탈 자리는 비워 두지 않고 그대로 허용 (전장 전체가 위험)
      return { x: x, z: z }
    }
    return { x: AX, z: AZ }
  }
  function barrageStatusPayload(active) {
    var br = FIGHT ? FIGHT.barrage : null
    var cfg = br ? br.cfg : null
    return {
      act: 'barrage', active: active ? 1 : 0,
      phase: FIGHT ? FIGHT.phase : 1,
      title: cfg ? cfg.title : '',
      fired: br ? br.fired : 0,
      total: br ? br.total : 0,
      aimed: br ? br.aimFired : 0,
      aimedTotal: br ? br.aimedTotal : 0,
      area: br ? br.areaFired : 0,
      areaTotal: br ? br.areaTotal : 0
    }
  }
  function sendBarrageStatus(server, active) {
    if (!FIGHT) return
    fxArena(server, barrageStatusPayload(active), 6)
  }
  function startBarrage(server, cfg) {
    if (!server || !FIGHT || !cfg) return null
    if (FIGHT.barrage) {
      FIGHT.pendingBarrages.push(cfg)
      return null
    }
    var players = arenaPlayers(server, 1)
    var aims = []
    for (var i = 0; i < players.length; i++) { if (alive(players[i]) && !isCreative(players[i])) aims.push(players[i]) }
    var shots = []
    var id = 0
    var i2, t1, t2, raw, ptx, ptz, half, tt, x, z, j
    // 조준 포격 — 대상 추적(lockTick 까지) → 고정 → 착탄
    for (i2 = 0; i2 < cfg.aimed; i2++) {
      t1 = TICK + i2 * cfg.aimStep
      var tgt = null
      if (aims.length > 0) tgt = aims[i2 % aims.length]
      else {
        var tp = currentTargetPos(FIGHT.boss, 0)
        if (tp) tgt = tp.p
      }
      if (tgt) { raw = clampArenaPos(tgt.x, tgt.z, cfg.aimHalf + 0.2); ptx = raw.x; ptz = raw.z }
      else { var rp = randomArenaPoint(cfg.aimHalf); ptx = rp.x; ptz = rp.z }
      shots.push({
        id: id++, kind: 'aim', targetUuid: tgt ? (uuidStr(tgt) || nameOf(tgt)) : '',
        x: snapCenter(ptx, cfg.aimHalf), z: snapCenter(ptz, cfg.aimHalf), half: cfg.aimHalf,
        damage: cfg.aimDamage, launchTick: t1, lockTick: t1 + cfg.telegraphTicks - cfg.lockTicks,
        impactTick: t1 + cfg.telegraphTicks, started: false, locked: false, resolved: false, key: ''
      })
    }
    // 광역 포격 — 아레나 곳곳에 시차 착탄
    for (j = 0; j < cfg.area; j++) {
      t2 = TICK + 4 + j * cfg.areaStep
      tt = cfg.areaMinTicks + Math.floor(Math.random() * (cfg.areaMaxTicks - cfg.areaMinTicks + 1))
      if (tt < 12) tt = 12
      half = cfg.areaHalfMin + Math.floor(Math.random() * (cfg.areaHalfMax - cfg.areaHalfMin + 1))
      if (half < 1) half = 1
      var ap = randomArenaPoint(half)
      shots.push({
        id: id++, kind: 'area', targetUuid: '',
        x: snapCenter(ap.x, half), z: snapCenter(ap.z, half), half: half,
        damage: cfg.areaDamage, launchTick: t2, lockTick: t2, impactTick: t2 + tt,
        started: false, locked: true, resolved: false, key: ''
      })
    }
    FIGHT.barrageSeq++
    var seq = FIGHT.barrageSeq
    for (i2 = 0; i2 < shots.length; i2++) {
      if (shots[i2].kind === 'aim') shots[i2].key = 'vb_aim_' + seq + '_' + shots[i2].id
    }
    FIGHT.barrage = {
      cfg: cfg, seq: seq, shots: shots,
      total: cfg.aimed + cfg.area, aimedTotal: cfg.aimed, areaTotal: cfg.area,
      fired: 0, aimFired: 0, areaFired: 0,
      startTick: TICK, doneTicks: 0
    }
    HEAL_STAT.replacements++
    sendBarrageStatus(server, true)
    playSoundAt(server, 'raks_mobs:spore_lord.attack', 1.15, 0.95, AX, AY + 3, AZ)
    safe('barrage_log', function () { console.info(TAG + ' 연속 포격 시작 — ' + cfg.id + ' · ' + cfg.aimed + '조준 + ' + cfg.area + '광역') })
    return FIGHT.barrage
  }
  function tickBarrage(server) {
    if (!FIGHT || !FIGHT.barrage) return
    var br = FIGHT.barrage
    var cfg = br.cfg
    var shots = br.shots
    var list = arenaPlayers(server, 1)
    var i, j, s, rem, half, cx, cz, pe, p
    for (i = 0; i < shots.length; i++) {
      s = shots[i]
      if (s.resolved) continue
      if (TICK < s.launchTick) continue
      rem = s.impactTick - TICK
      if (rem < 0) rem = 0
      half = s.half
      if (!s.started) {
        s.started = true
        if (s.kind === 'aim') {
          fxVbSquare(server, s.x, s.z, half, Math.max(60, rem * 50), 0, s.key)
        } else {
          fxVbSquare(server, s.x, s.z, half, Math.max(60, rem * 50), 0, '')
          playSoundAt(server, 'minecraft:block.note_block.pling', 0.35, 0.85 + (i % 5) * 0.05, s.x, AY + 0.4, s.z)
        }
        br.fired++
        if (s.kind === 'aim') br.aimFired++
        else br.areaFired++
        sendBarrageStatus(server, true)
      }
      if (s.kind === 'aim' && !s.locked) {
        if (TICK < s.lockTick) {
          if (TICK % 2 === 0) {
            var tgt = findPlayer(server, s.targetUuid)
            if (!tgt || !alive(tgt) || entityDimId(tgt) !== DIM) {
              for (j = 0; j < list.length; j++) { if (list[j] && alive(list[j])) { tgt = list[j]; break } }
            }
            if (tgt) {
              var cl = clampArenaPos(tgt.x, tgt.z, half + 0.2)
              s.x = snapCenter(cl.x, half)
              s.z = snapCenter(cl.z, half)
              fxVbSquare(server, s.x, s.z, half, Math.max(60, rem * 50), 0, s.key)
            }
          }
        } else {
          s.locked = true
          teleCastArena(server, { act: 'lock', key: s.key })
          playSoundAt(server, 'minecraft:block.note_block.pling', 0.8, 1.9, s.x, AY + 0.4, s.z)
        }
      }
      if (TICK >= s.impactTick) {
        s.resolved = true
        // 타일 정사각형 안 그대로 피해 (타일 밖은 절대 안 맞는다)
        for (j = 0; j < list.length; j++) {
          p = list[j]
          if (!p || !alive(p) || isCreative(p)) continue
          if (inTile(p.x, p.z, s.x, s.z, half)) {
            damagePlayer(p, Number(s.damage) * dmgScale(), FIGHT ? FIGHT.boss : null)
          }
        }
        var bw = Math.max(1.05, half * 0.62)
        fxVbBeam(server, s.x, s.z, bw, 34, 0, 560)
        fxVbImpact(server, s.x, s.z, half + 0.35, 1, 0, 500)
        playSoundAt(server, 'raks_mobs:boss.slam', (s.kind === 'aim') ? 0.85 : 0.7, (s.kind === 'aim') ? 1.3 : 0.95, s.x, AY + 0.5, s.z)
        sendShake(server, (s.kind === 'aim') ? 0.42 : 0.30, 150)
        if (FIGHT) {
          FIGHT.marks.push({ kind: 'barrage', shot: s.kind, x: Math.round(s.x * 100) / 100, z: Math.round(s.z * 100) / 100, half: half, at: TICK })
          if (FIGHT.marks.length > 80) FIGHT.marks.shift()
        }
      }
    }
    var allDone = true
    for (i = 0; i < shots.length; i++) { if (!shots[i].resolved) { allDone = false; break } }
    if (allDone) {
      br.doneTicks++
      if (br.doneTicks === 6) sendBarrageStatus(server, false)
      if (br.doneTicks >= 24) {
        FIGHT.barrage = null
        if (FIGHT.pendingBarrages.length > 0) {
          var nextCfg = FIGHT.pendingBarrages.shift()
          startBarrage(server, nextCfg)
        }
      }
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  페이즈 · 회복 패턴 대체 트리거
  // ══════════════════════════════════════════════════════════════
  function enterPhase2(server) {
    if (!FIGHT || FIGHT.phase === 2) return
    FIGHT.phase = 2
    FIGHT.nextBarrageTick = TICK + BAR.p2.cdTicks
    fxArena(server, { act: 'phase', phase: 2, title: B.name, sub: '2페이즈 · 공허 연속 포격', color: S.COLORS.phase2 }, 6)
    sendShake(server, 0.85, 460)
    // 보스 주변 폭발 연출 (황금/보라)
    fxVbCircle(server, AX, AZ, 6.5, 700, 0)
    fxVbBeam(server, AX, AZ, 2.2, 34, 0, 700)
    fxVbImpact(server, AX, AZ, 7.5, 0, 0, 700)
    playSoundAt(server, 'minecraft:entity.wither.spawn', 0.8, 1.55, AX, AY + 4, AZ)
    startBarrage(server, BAR.p50)
    safe('phase2_log', function () { console.info(TAG + ' 2페이즈 진입 — 공허 연속 포격 교체 패턴 가동') })
  }
  function triggerHealReplacement(server, ratio) {
    if (!FIGHT || !server) return false
    if (TICK - FIGHT.lastHealReplaceTick < 120) return false
    FIGHT.lastHealReplaceTick = TICK
    var cfg = (ratio <= 0.5) ? BAR.p2 : BAR.p75
    startBarrage(server, cfg)
    safe('heal_replace', function () { console.info(TAG + ' 회복 패턴 감지 → 제거 + 연속 포격 대체 (' + cfg.id + ')') })
    return true
  }
  function checkMilestones(server, ratio) {
    if (!FIGHT) return
    if (!FIGHT.ms75 && ratio <= 0.75) {
      FIGHT.ms75 = true
      FIGHT.lastHealReplaceTick = TICK
      startBarrage(server, BAR.p75)
    }
    if (!FIGHT.ms50 && ratio <= 0.50) {
      FIGHT.ms50 = true
      FIGHT.lastHealReplaceTick = TICK
      enterPhase2(server)
    }
    if (!FIGHT.ms25 && ratio <= 0.25) {
      FIGHT.ms25 = true
      FIGHT.lastHealReplaceTick = TICK
      startBarrage(server, BAR.p25)
    }
  }
  function scanHealBlocks(server, boss) {
    var level = server.getLevel(DIM)
    if (!level) return 0
    var n = scanHealColumns(level, boss)
    if (n > 0) {
      var ratio = 1
      try { ratio = Number(boss.getHealth()) / Math.max(1, Number(boss.getMaxHealth())) } catch (e0) {}
      triggerHealReplacement(server, ratio)
    }
    return n
  }

  // ══════════════════════════════════════════════════════════════
  //  퇴장 포탈 잠금 · 복귀
  // ══════════════════════════════════════════════════════════════
  function exitPortalLocked() {
    return !!FIGHT
  }
  function exitPortalDeny(p) {
    if (!p) return
    actionBar(p, '§c[퇴장 포탈] §f공허의 꽃을 처치하면 퇴장 포탈이 열립니다! (포기: /보이드 나가기)')
  }
  function setExitPortalVisual(server, locked) {
    var level = server ? server.getLevel(DIM) : null
    if (!level) return false
    setExitFloor(level, AX + A.exit.dx, AZ + A.exit.dz, locked)
    EXIT_VIS_LOCKED = !!locked
    return true
  }
  function syncExitPortalVisual(server, locked) {
    var want = !!locked
    if (EXIT_VIS_LOCKED === want) return false
    return setExitPortalVisual(server, want)
  }
  function entryKeyOf(p) { return uuidStr(p) || nameOf(p) }
  function captureEntryPos(p) {
    if (!p) return false
    var u = entryKeyOf(p)
    if (!u) return false
    var x = Number(p.x), y = Number(p.y), z = Number(p.z)
    if (!isFinite(x) || !isFinite(y) || !isFinite(z)) return false
    var yaw = 0, pitch = 0
    try { yaw = Number(p.getYaw()) } catch (e0) { try { yaw = Number(p.getYRot()) } catch (e1) {} }
    try { pitch = Number(p.getPitch()) } catch (e2) { try { pitch = Number(p.getXRot()) } catch (e3) {} }
    if (!isFinite(yaw)) yaw = 0
    if (!isFinite(pitch)) pitch = 0
    ENTRY_POS[u] = { dim: entityDimId(p) || PAD_DIM, x: x, y: y, z: z, yaw: yaw, pitch: pitch }
    return true
  }
  function tpToArena(server, p) {
    if (!p) return false
    var ex = AX + A.entry.dx + 0.5
    var ey = AY + 1
    var ez = AZ + A.entry.dz + 0.5
    return cmd(server, 'execute in ' + DIM + ' run tp ' + nameOf(p) + ' ' + ex + ' ' + ey + ' ' + ez + ' 180 0')
  }
  function passableId(id) {
    if (!id) return false
    if (id === 'minecraft:air' || id === 'minecraft:cave_air' || id === 'minecraft:void_air') return true
    return id === 'minecraft:short_grass' || id === 'minecraft:tall_grass' || id === 'minecraft:fern' || id === 'minecraft:large_fern' ||
      id === 'minecraft:vine' || id === 'minecraft:glow_lichen' || id === 'minecraft:moss_carpet' || id === 'minecraft:snow' ||
      id === 'minecraft:dandelion' || id === 'minecraft:poppy' || id === 'minecraft:blue_orchid' || id === 'minecraft:oxeye_daisy' ||
      id === 'minecraft:cornflower' || id === 'minecraft:pink_petals' || id === 'minecraft:red_mushroom' || id === 'minecraft:brown_mushroom' ||
      id === 'minecraft:dead_bush' || id.indexOf('_tulip') > 0 || id.indexOf('_flower') > 0
  }
  function spotFree(level, x, y, z) {
    if (!level) return false
    var bx = Math.floor(x), by = Math.floor(y), bz = Math.floor(z)
    var a = blockIdAt(level, bx, by, bz)
    var b = blockIdAt(level, bx, by + 1, bz)
    if (a && !passableId(a)) return false
    if (b && !passableId(b)) return false
    return true
  }
  function tpBack(server, p) {
    if (!p) return false
    var u = entryKeyOf(p)
    var e = ENTRY_POS[u]
    var lv = null
    if (e && isFinite(e.x) && isFinite(e.y) && isFinite(e.z)) {
      var tdim = e.dim || PAD_DIM
      try { lv = server.getLevel(tdim) } catch (e0) { lv = null }
      if (lv && spotFree(lv, e.x, e.y, e.z)) {
        var okTp = cmd(server, 'execute in ' + tdim + ' run tp ' + nameOf(p) + ' ' + e.x + ' ' + e.y + ' ' + e.z + ' ' + e.yaw + ' ' + e.pitch)
        delete ENTRY_POS[u]
        return okTp
      }
    }
    // 폴백 — 입구 제단 위
    ensurePad(server)
    var ps = S.padSpot()
    var py = padY(server) + 1
    var r = cmd(server, 'execute in ' + PAD_DIM + ' run tp ' + nameOf(p) + ' ' + (Number(ps.x) + 0.5) + ' ' + py + ' ' + (Number(ps.z) + 0.5) + ' 0 0')
    delete ENTRY_POS[u]
    return r
  }
  function processReturns(server) {
    if (!RETURN_QUEUE.length) return
    var players = playersOf(server)
    var i, j, k, q
    for (i = RETURN_QUEUE.length - 1; i >= 0; i--) {
      q = RETURN_QUEUE[i]
      if (TICK < q.atTick) continue
      RETURN_QUEUE.splice(i, 1)
      for (j = 0; j < q.keys.length; j++) {
        for (k = 0; k < players.length; k++) {
          if ((uuidStr(players[k]) || nameOf(players[k])) === q.keys[j] && entityDimId(players[k]) === DIM && alive(players[k])) {
            tpBack(server, players[k])
            break
          }
        }
      }
    }
  }
  function tryExitPortal(server, p, extra) {
    if (!p) return false
    if (entityDimId(p) !== DIM) return false
    if (!S.inExit(p.x, p.z, extra || 0)) return false
    if (exitPortalLocked()) { exitPortalDeny(p); return false }
    tpBack(server, p)
    actionBar(p, '§b[퇴장] §f입장했던 자리로 복귀했습니다.')
    return true
  }
  function tickExitPortal(server) {
    var players = playersOf(server)
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p || !isPlayerLike(p)) continue
      if (entityDimId(p) !== DIM) continue
      if (!alive(p)) continue
      if (!S.inExit(p.x, p.z, 0)) continue
      if (exitPortalLocked()) { if (TICK % 20 === 0) exitPortalDeny(p); continue }
      tryExitPortal(server, p, 0)
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  「공허의 꽃」 입장 UI — 상태 전송 · 보는 중 갱신 · 포탈 잠금 (2026-12-29)
  // ══════════════════════════════════════════════════════════════
  function myLevelOf(p) {
    var lv = 1
    try {
      var RL = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (RL && RL.srv && typeof RL.srv.state === 'function') {
        var stLv = RL.srv.state(p)
        if (stLv && isFinite(Number(stLv.level))) lv = Number(stLv.level)
      }
    } catch (eLv) { lv = 1 }
    return lv
  }
  function diffListText() {
    var parts = []
    for (var i = 0; i < S.DIFF_ORDER.length; i++) {
      var d = S.DIFFS[S.DIFF_ORDER[i]]
      parts.push(d.id + '~' + d.name + '~0')
    }
    return parts.join('|')
  }
  function rewardsTextOf(def) {
    var list = (def && def.rewards) ? def.rewards : []
    var parts = []
    for (var i = 0; i < list.length; i++) {
      var c = list[i]
      parts.push(String(c.id) + '~' + String(c.name) + '~' + Number(c.min) + '~' + Number(c.max) + '~' + Number(c.chance === undefined ? 1 : c.chance))
    }
    return parts.join(';')
  }
  function uiReasonOf(server, p, def) {
    if (myLevelOf(p) < Number(def.levelReq)) return 'level'
    if (FIGHT) {
      if (isParticipant(p)) return 'ok'
      return 'locked'
    }
    if (TICK < COOLDOWN_UNTIL) return 'cooldown'
    if (entityDimId(p) !== PAD_DIM) return 'dim'
    return 'ok'
  }
  function buildUiState(server, p, diffId) {
    var dk = S.normDiff(diffId || DEFAULT_DIFF)
    var def = S.diffOf(dk)
    var reason = uiReasonOf(server, p, def)
    var group = partyNear(server, p, 16)
    var lockRemain = FIGHT ? Math.max(0, Math.ceil((FIGHT.deadlineTick - TICK) / 20)) : 0
    var cd = (TICK < COOLDOWN_UNTIL) ? Math.max(1, Math.ceil((COOLDOWN_UNTIL - TICK) / 20)) : 0
    return {
      bossKey: 'void_blossom', bossName: B.name, bossSub: '공허의 꽃 동굴',
      levelReq: Number(def.levelReq), levelReqBase: B.level,
      diff: dk, diffName: def.name, fee: 0,
      myLevel: myLevelOf(p), partySize: group.length,
      locked: FIGHT ? 1 : 0, lockMine: (FIGHT && isParticipant(p)) ? 1 : 0, lockOwner: '',
      lockRemain: lockRemain, lockRemainTxt: S.fmtTime(lockRemain),
      cooldown: cd,
      canEnter: reason === 'ok' ? 1 : 0, reason: reason,
      diffList: diffListText(), rewards: rewardsTextOf(def),
      limitSec: Math.round(B.timeLimitTicks / 20)
    }
  }
  function sendUiState(server, p, diffId) {
    if (!server || !p) return false
    var payload = buildUiState(server, p, diffId)
    try { p.sendData(CH_UI, payload); return true } catch (e0) { return false }
  }
  function watchUi(p, diffId) {
    var u = uuidStr(p)
    if (!u) return
    var prev = UI_WATCH[u] ? UI_WATCH[u].diff : DEFAULT_DIFF
    UI_WATCH[u] = { untilTick: TICK + 220, diff: S.normDiff(diffId || prev || DEFAULT_DIFF) }
  }
  function unwatchUi(p) {
    try { delete UI_WATCH[uuidStr(p)] } catch (e0) {}
  }
  function tickUiWatch(server) {
    var players = playersOf(server)
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      var u = uuidStr(p)
      if (!u) continue
      var w = UI_WATCH[u]
      if (!w) continue
      if (TICK > w.untilTick || entityDimId(p) !== PAD_DIM && !w.hold) { delete UI_WATCH[u]; continue }
      sendUiState(server, p, w.diff)
    }
  }
  function lockPortal(u) {
    if (!u) return
    var now = Date.now()
    PORTAL_LOCK[u] = { blocked: true, sinceMs: now, graceUntilMs: now + PORTAL_LOCK_GRACE_MS }
  }
  function requestOpenUi(server, p, source, diffId) {
    if (!server || !p) return false
    var u = uuidStr(p)
    if (source === 'pad' || source === 'click' || source === 'cmd') lockPortal(u)
    watchUi(p, S.normDiff(diffId || DEFAULT_DIFF))
    sendUiState(server, p, S.normDiff(diffId || DEFAULT_DIFF))
    return true
  }

  // ══════════════════════════════════════════════════════════════
  //  입장 · 퇴장 · 보상
  // ══════════════════════════════════════════════════════════════
  function tryEnter(server, p, source, diffId) {
    if (!server || !p) return false
    var pDim = entityDimId(p)
    var isOp = (source === 'op')
    if (!isOp && pDim !== PAD_DIM) {
      tell(p, '§e[공허의 꽃] 늪지 제단(보스 포탈 옆)에서만 입장할 수 있습니다.')
      return false
    }
    var dk = S.normDiff(diffId || DEFAULT_DIFF)
    var def = S.diffOf(dk)
    if (!isOp) {
      var lv = myLevelOf(p)
      if (lv < Number(def.levelReq)) {
        tell(p, '§c[공허의 꽃] Lv.' + def.levelReq + ' 이상만 입장할 수 있습니다. (현재 Lv.' + lv + ')')
        return false
      }
    }
    if (FIGHT) {
      if (isParticipant(p) || isOp) {
        captureEntryPos(p)
        tpToArena(server, p)
        refreshParticipants(server)
        tell(p, '§d[공허의 꽃] 전투에 합류했습니다.')
        unwatchUi(p)
        try { p.sendData(CH_UI, { act: 'close' }) } catch (eCl0) {}
        return true
      }
      var leftSec = Math.max(0, Math.ceil((FIGHT.deadlineTick - TICK) / 20))
      tell(p, '§c[공허의 꽃] 다른 파티가 전투 중입니다 — 입장 불가 §7· 남은 시간 ' + S.fmtTime(leftSec))
      return false
    }
    if (!isOp && TICK < COOLDOWN_UNTIL) {
      var cd = Math.max(1, Math.ceil((COOLDOWN_UNTIL - TICK) / 20))
      tell(p, '§e[공허의 꽃] 재정비 중입니다 — ' + cd + '초 뒤 다시 도전할 수 있습니다.')
      return false
    }
    if (!ensureArena(server)) { tell(p, '§c[공허의 꽃] 아레나를 만들지 못했습니다.'); return false }
    // 파티원 동반 (16블록 안 · 같은 파티 · PAD_DIM)
    var members = isOp ? [p] : partyNear(server, p, 16)
    var i, m
    for (i = 0; i < members.length; i++) {
      m = members[i]
      if (!m) continue
      captureEntryPos(m)
      tpToArena(server, m)
      tell(m, '§d[공허의 꽃] §fLv.' + B.level + ' 초반 보스 「' + B.name + '」 — ' + def.name + ' 난이도로 입장했습니다.')
      actionBar(m, '§d[공허의 꽃] §f보스를 처치하면 퇴장 포탈이 열립니다!')
      unwatchUi(m)
      try { m.sendData(CH_UI, { act: 'close' }) } catch (eCl) {}
    }
    var b = spawnBoss(server, dk)
    if (!b) { tell(p, '§c[공허의 꽃] 보스 소환에 실패했습니다.'); return false }
    return startFight(server, b, dk)
  }
  function randInt(min, max) {
    var lo = Math.floor(Number(min) || 0)
    var hi = Math.floor(Number(max) || lo)
    if (hi <= lo) return lo
    return lo + Math.floor(Math.random() * (hi - lo + 1))
  }
  function rollRewards(diffId, isFirst) {
    var out = []
    var def = S.diffOf(diffId)
    var list = def.rewards || []
    var i, c, ch
    for (i = 0; i < list.length; i++) {
      c = list[i]
      ch = (c.chance === undefined) ? 1 : Number(c.chance)
      if (ch >= 1 || Math.random() < ch) out.push({ id: c.id, name: c.name, count: randInt(c.min, c.max) })
    }
    if (isFirst) {
      for (i = 0; i < S.FIRST_KILL.length; i++) {
        c = S.FIRST_KILL[i]
        out.push({ id: c.id, name: c.name, count: randInt(c.min, c.max) })
      }
    }
    return out
  }
  function giveItem(p, id, count) {
    if (!p) return false
    var n = Math.max(1, Math.floor(Number(count) || 1))
    var st = null
    try { st = Item.of(String(id)) } catch (e0) { st = null }
    if (!st) return false
    try { st.setCount(n) } catch (e1) {}
    var inv = null
    try { inv = p.inventory } catch (e2) {}
    if (!inv) { try { if (typeof p.getInventory === 'function') inv = p.getInventory() } catch (e3) {} }
    if (inv && typeof inv.add === 'function') {
      try { inv.add(st); return true } catch (e4) {}
    }
    try { if (typeof p.give === 'function') { p.give(st); return true } } catch (e5) {}
    return false
  }
  function giveGold(server, p, amount) {
    var n = Math.floor(Number(amount) || 0)
    if (!(n > 0)) return 0
    try {
      var W = (typeof global !== 'undefined' && global) ? global.RaksWallet : null
      var u = uuidStr(p)
      if (W && typeof W.deposit === 'function' && u) {
        var res = W.deposit(server, u, n)
        if (res && res.ok) return Math.max(0, Math.floor(Number(res.added) || 0))
      }
    } catch (e) {}
    return 0
  }
  function rewardText(list) {
    var parts = []
    for (var i = 0; i < list.length; i++) parts.push(list[i].name + ' ×' + list[i].count)
    return parts.join(' · ')
  }
  function cleanupArenaFightState(server) {
    var level = server ? server.getLevel(DIM) : null
    if (level) {
      removeHealBlocksAround(level, AX, AZ, 20)
      PROJECTILES.length = 0
      // 남은 포자탄·꽃잎 칼날 정리
      var all = []
      try { collectInto(level.getAllEntities(), all) } catch (e0) { all = [] }
      for (var i = 0; i < all.length; i++) {
        var e = all[i]
        if (!e) continue
        var tid = entityTypeIdOf(e)
        if (tid === 'bosses_of_mass_destruction:spore_ball' || tid === 'bosses_of_mass_destruction:petal_blade') {
          try { if (dist2(e.x, e.z, AX, AZ) <= (A.r + 8) * (A.r + 8)) e.discard() } catch (e1) {}
        }
      }
    }
    TASKS.length = 0
  }
  function finishVictory(server) {
    if (!FIGHT) return
    var f = FIGHT
    var boss = f.boss
    var level = server ? server.getLevel(DIM) : null
    var bx = AX, by = AY + 1, bz = AZ
    try { bx = Number(boss.x); by = Number(boss.y); bz = Number(boss.z) } catch (e0) {}
    var winners = arenaPlayers(server, 2)
    if (winners.length === 0) {
      var pmap = f.participants || {}
      for (var k in pmap) {
        if (!pmap.hasOwnProperty(k)) continue
        var q = pmap[k]
        if (q && alive(q) && entityDimId(q) === DIM) winners.push(q)
      }
    }
    var first = ''
    try { first = String(server.persistentData.getString(B.firstKillKey) || '') } catch (e1) {}
    var isFirst = first !== '1'
    var def = S.diffOf(f.diff)
    var i, p, list, given, txt, gold, gotGold
    for (i = 0; i < winners.length; i++) {
      p = winners[i]
      list = rollRewards(f.diff, isFirst)
      given = []
      for (var j = 0; j < list.length; j++) {
        if (giveItem(p, list[j].id, list[j].count)) given.push(list[j])
      }
      gotGold = giveGold(server, p, def.gold)
      txt = rewardText(given)
      try { p.persistentData.putBoolean('raks_boss_cleared_void_blossom', true) } catch (eFlag) {}
      tell(p, '§d§l══════ 공허의 꽃 처치 ══════')
      if (isFirst) tell(p, '§6[첫 처치 확정 보상] §f' + txt + (gotGold > 0 ? ' · ' + gotGold + '원' : ''))
      else tell(p, '§f보상: ' + txt + (gotGold > 0 ? ' · ' + gotGold + '원' : ''))
      actionBar(p, '§d[공허의 꽃] §f처치 완료! §b퇴장 포탈이 열렸습니다! §7잠시 후 입장했던 자리로 복귀합니다.')
      fxTo(p, { act: 'victory', title: '공허의 꽃 처치', sub: 'Lv.' + B.level + ' 초반 보스 격파 · ' + def.name, color: 0xFFE08A })
    }
    if (isFirst && winners.length > 0) {
      try { server.persistentData.putString(B.firstKillKey, '1') } catch (e2) {}
    }
    // 승리 연출 — 굵은 황금/보라 빛기둥 + 충격파
    fxVbBeam(server, bx, bz, 3.0, 40, 0, 900)
    fxVbCircle(server, bx, bz, 8.0, 800, 0)
    fxVbImpact(server, bx, bz, 9.0, 0, 0, 900)
    fxVbImpact(server, bx, bz, 6.0, 1, 180, 800)
    playSoundAt(server, 'minecraft:entity.ender_dragon.death', 0.75, 1.25, bx, by + 2, bz)
    cleanupArenaFightState(server)
    removeBossbar(server)
    var keys = []
    for (i = 0; i < winners.length; i++) keys.push(uuidStr(winners[i]) || nameOf(winners[i]))
    if (keys.length > 0) RETURN_QUEUE.push({ atTick: TICK + 80, keys: keys })
    FIGHT = null
    syncExitPortalVisual(server, false)
    COOLDOWN_UNTIL = TICK + B.cooldownTicks
    LAST_END = { reason: 'victory', tick: TICK, at: Date.now() }
    safe('victory_log', function () { console.info(TAG + ' 승리 — 보상 지급 ' + winners.length + '명 · 첫 처치 ' + isFirst) })
  }
  function endFight(server, reason) {
    var f = FIGHT
    if (!f) return
    FIGHT = null
    var level = server ? server.getLevel(DIM) : null
    if (level) {
      discardTaggedNear(level, B.tagBoss, AX, AZ, A.r + 12)
      removeHealBlocksAround(level, AX, AZ, 20)
    }
    cleanupArenaFightState(server)
    removeBossbar(server)
    var list = server ? arenaPlayers(server, 4) : []
    var keys = []
    var i, p
    for (i = 0; i < list.length; i++) { p = list[i]; keys.push(uuidStr(p) || nameOf(p)) }
    if (reason === 'timeout') {
      fxArenaRaw(list, { act: 'timeout', title: '제한 시간 초과', sub: '공허의 꽃이 다시 잠겼습니다 — 입장했던 자리로 복귀', color: 0xFF6B6B })
      for (i = 0; i < list.length; i++) tell(list[i], '§e[공허의 꽃] 제한 시간 6분을 넘겨 보스가 물러났습니다. 입장했던 자리로 복귀합니다.')
      if (keys.length > 0) RETURN_QUEUE.push({ atTick: TICK + 10, keys: keys })
    } else if (reason === 'wipe') {
      fxArenaRaw(list, { act: 'wipe', title: '전멸', sub: '공허의 꽃 정원이 다시 닫혔습니다 — 모험가 마을에서 부활', color: 0xFF4D6D })
    } else if (reason === 'leave') {
      fxArenaRaw(list, { act: 'leave', title: '전장 이탈', sub: '공허의 꽃이 다시 잠들었습니다', color: 0xB36BFF })
      for (i = 0; i < list.length; i++) tell(list[i], '§e[공허의 꽃] 아레나를 떠나 보스가 다시 잠들었습니다.')
    }
    if (reason !== 'timeout_keep') COOLDOWN_UNTIL = TICK + B.cooldownTicks
    syncExitPortalVisual(server, false)
    LAST_END = { reason: String(reason), tick: TICK, at: Date.now() }
    safe('end_log', function () { console.info(TAG + ' 전투 종료 — ' + reason) })
  }
  function cleanupAll(server) {
    if (FIGHT) endFight(server, 'timeout_keep')
    TASKS.length = 0
    PROJECTILES.length = 0
    RETURN_QUEUE.length = 0
    PAD_DWELL = {}
    PAD_LOCK = {}
    ENTRY_POS = {}
    COOLDOWN_UNTIL = 0
    var level = server ? server.getLevel(DIM) : null
    var n = 0
    if (level) {
      n += discardTagged(level, B.tagBoss)
      n += removeHealBlocksAround(level, AX, AZ, 20)
    }
    removeBossbar(server)
    syncExitPortalVisual(server, false)
    return n
  }

  // ══════════════════════════════════════════════════════════════
  //  전투 틱
  // ══════════════════════════════════════════════════════════════
  function tickFight(server) {
    if (!FIGHT) return
    var boss = FIGHT.boss
    var okBoss = false
    try {
      okBoss = !!boss && !(typeof boss.isRemoved === 'function' && boss.isRemoved()) && Number(boss.getHealth()) > 0
    } catch (e0) { okBoss = false }
    if (!okBoss) { finishVictory(server); return }
    if (TICK - FIGHT.startTick >= B.timeLimitTicks) { endFight(server, 'timeout'); return }
    if (TICK % 10 === 0) {
      refreshParticipants(server)
      if (!FIGHT) return
      ensureBossStats(boss, FIGHT.hpMax, FIGHT.atk)
      bossbarUpdate(server)
    }
    enforceTarget(boss)
    var hp = 0, hpMax = FIGHT.hpMax
    try { hp = Number(boss.getHealth()) } catch (e1) { hp = 0 }
    var ratio = hpMax > 0 ? hp / hpMax : 0
    checkMilestones(server, ratio)
    if (!FIGHT) return
    if (TICK % 2 === 0) scanHealBlocks(server, boss)
    syncOriginalAttack(server, boss)
    tickProjectiles()
    tickBarrage(server)
    if (!FIGHT) return
    if (FIGHT.phase === 2 && TICK >= FIGHT.nextBarrageTick && !FIGHT.barrage) {
      FIGHT.nextBarrageTick = TICK + BAR.p2.cdTicks
      startBarrage(server, BAR.p2)
    }
  }
  function tickPad(server) {
    if (!server) return
    var level = server.getLevel(PAD_DIM)
    if (!level) return
    if (!PAD_READY) ensurePad(server)
    var ps = S.padSpot()
    var players = playersOf(server)
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      if (!p || !isPlayerLike(p)) continue
      var u = uuidStr(p) || nameOf(p)
      if (entityDimId(p) !== PAD_DIM) { PAD_DWELL[u] = 0; continue }
      if (!alive(p)) { PAD_DWELL[u] = 0; continue }
      var nowMs = Date.now()
      var lk = PORTAL_LOCK[u]
      if (dist2(p.x, p.z, ps.x, ps.z) > (ps.r + 40) * (ps.r + 40)) { PAD_DWELL[u] = 0; continue }
      if (TICK % 20 === 0) fxTo(p, { act: 'pad', x: ps.x, y: padY(server), z: ps.z })
      if (S.inPad(p.x, p.z, 0)) {
        // 2026-12-29 — 제단 위 0.5초 → 즉시 텔레포트가 아니라 「공허의 꽃」 입장 UI 창을 연다 (닫기/연 뒤엔 제단을 벗어날 때까지 다시 열지 않음)
        if (lk && lk.blocked) { PAD_DWELL[u] = 0; continue }
        PAD_DWELL[u] = (PAD_DWELL[u] || 0) + 1
        if (PAD_DWELL[u] >= (Number(S.PAD.enterTicks) || 10)) {
          PAD_DWELL[u] = 0
          requestOpenUi(server, p, 'pad', DEFAULT_DIFF)
        }
      } else {
        PAD_DWELL[u] = 0
        if (lk && lk.blocked) {
          if (!S.inPad(p.x, p.z, PORTAL_EXIT_MARGIN) && nowMs >= (lk.graceUntilMs || 0)) {
            try { delete PORTAL_LOCK[u] } catch (ePl) {}
          }
        }
        if (S.inPad(p.x, p.z, 1.5) && TICK % 20 === 0 && !(lk && lk.blocked)) {
          actionBar(p, '§d[공허의 꽃] §f제단 위에 서 있거나 우클릭하면 Lv.' + B.level + ' 보스전 입장 창이 열립니다.')
        }
      }
    }
  }
  function statusText(server) {
    var out = []
    out.push('§6[공허의 꽃 상태]')
    var level = server ? server.getLevel(DIM) : null
    out.push('§7아레나 ' + DIM + ' (' + AX + ',' + AY + ',' + AZ + ') r' + A.r + ' ' + (isArenaBuilt(level) ? '§a생성됨' : '§c미생성'))
    out.push('§7치료 차단 누적 — LivingHealEvent 취소 ' + HEAL_STAT.cancelled + '회 · 꽃봉오리/덩굴 제거 ' + HEAL_STAT.blocksRemoved + '블록 · 연속 포격 대체 ' + HEAL_STAT.replacements + '회')
    var ps = S.padSpot()
    out.push('§7입구 제단 ' + PAD_DIM + ' (' + ps.x + ',' + ps.z + ') ' + (PAD_READY ? '§a준비됨' : '§c미준비'))
    if (FIGHT) {
      var hp = 0, hb = -1
      try { hp = Number(FIGHT.boss.getHealth()) } catch (e0) {}
      try { hb = readHitbox(FIGHT.boss) } catch (e1) {}
      var sec = Math.round((TICK - FIGHT.startTick) / 20)
      var leftSec = Math.max(0, Math.ceil((FIGHT.deadlineTick - TICK) / 20))
      var br = FIGHT.barrage
      out.push('§f전투 중 §7— ' + B.name + ' Lv.' + B.level + ' · ' + (FIGHT.phase === 2 ? '§c2페이즈' : '§d1페이즈') + ' §f[' + FIGHT.diffName + '] HP ' + Math.ceil(hp) + '/' + FIGHT.hpMax + ' §7· ATK ' + FIGHT.atk + ' · 경과 ' + sec + '초 / 남은 ' + S.fmtTime(leftSec))
      out.push('§7파티 ' + FIGHT.partySize + '명 — HP ×' + FIGHT.hpMult + ' · ATK ×' + FIGHT.atkMult + ' · 참가자 ' + (FIGHT.participantNames ? FIGHT.participantNames.join(', ') : ''))
      out.push('§7원본 공격 hitbox ' + hb + ' · 마지막 상태 ' + (FIGHT.lastAttackState === undefined ? '-' : FIGHT.lastAttackState) + ' (' + (FIGHT.lastAttackAt === undefined ? '-' : (TICK - FIGHT.lastAttackAt) + '틱 전') + ')')
      out.push('§7연속 포격 ' + (br ? ('진행 중 ' + br.cfg.id + ' 발사 ' + br.fired + '/' + br.total + ' (조준 ' + br.aimFired + '/' + br.aimedTotal + ' · 광역 ' + br.areaFired + '/' + br.areaTotal + ')') : ('대기' + (FIGHT.phase === 2 ? ' · 다음 ' + Math.max(0, Math.round((FIGHT.nextBarrageTick - TICK) / 20)) + '초' : ''))) + ' · 대기열 ' + FIGHT.pendingBarrages.length)
      out.push('§7퇴장 포탈: ' + (exitPortalLocked() ? '§c잠김' : '§a열림'))
    } else {
      out.push('§7전투 없음' + (TICK < COOLDOWN_UNTIL ? ' · 재정비 ' + Math.max(1, Math.ceil((COOLDOWN_UNTIL - TICK) / 20)) + '초 남음' : ' · 입장 가능'))
    }
    return out.join('\n')
  }

  // ══════════════════════════════════════════════════════════════
  //  이벤트 등록
  // ══════════════════════════════════════════════════════════════
  try {
    ServerEvents.loaded(function (event) {
      try {
        var server = event.server
        FIGHT = null
        TASKS.length = 0
        PROJECTILES.length = 0
        RETURN_QUEUE.length = 0
        ENTRY_POS = {}
        PAD_DWELL = {}
        PAD_LOCK = {}
        COOLDOWN_UNTIL = 0
        EXIT_VIS_LOCKED = null
        LAST_PAD_HINT = {}
        UI_WATCH = {}
        PORTAL_LOCK = {}
        var level = server ? server.getLevel(DIM) : null
        if (level) {
          discardTagged(level, B.tagBoss)
          safe('loaded_arena', function () { ensureArena(server) })
          safe('loaded_exit', function () { setExitPortalVisual(server, false) })
        }
        removeBossbar(server)
        safe('loaded_pad', function () { ensurePad(server) })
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
        runTasks()
        processReturns(server)
        tickPad(server)
        if (TICK % 20 === 0) tickUiWatch(server)
        if (TICK % 5 === 0) tickExitPortal(server)
        if (FIGHT) tickFight(server)
        if (TICK % 200 === 0 && !FIGHT) {
          var lv = server.getLevel(DIM)
          if (lv) discardTaggedNear(lv, B.tagBoss, AX, AZ, A.r + 12)
        }
      } catch (eT) { warnOnce('tick', eT) }
    })
  } catch (eRegTick) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eRegTick) }

  // ── 회복 패턴 완전 차단 — 공허의 꽃에 대한 모든 회복(LivingHealEvent)을 취소 ──
  //   BOMD CappedHeal(전투 외 0.5/tick) · VoidBlossomBlock 꽃봉오리 회복(10/64틱) 둘 다 LivingEntity.heal → 이 이벤트.
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingHealEvent', function (event) {
      var block = false
      try {
        var ent = null
        try { ent = event.getEntity() } catch (e0) { ent = event.entity }
        if (!ent) return
        var isVb = hasTag(ent, B.tagBoss)
        if (!isVb && RaksBridge && typeof RaksBridge.isVoidBlossom === 'function') {
          try { isVb = !!RaksBridge.isVoidBlossom(ent) } catch (e1) { isVb = false }
        }
        if (!isVb) return
        if (entityDimId(ent) !== DIM) return
        block = true
        HEAL_STAT.cancelled++
        try { if (typeof event.setAmount === 'function') event.setAmount(0) } catch (e2) {}
      } catch (e3) { warnOnce('heal_event', e3) }
      if (block) event.setCanceled(true)
    })
  } catch (eRegHeal) { console.error(TAG + ' LivingHealEvent 등록 실패: ' + eRegHeal) }

  // ── 보스 사망 · 플레이어 사망(전멸 카운트) ────────────────────
  try {
    EntityEvents.death(function (event) {
      try {
        var ent = null
        try { ent = event.entity } catch (e0) {}
        if (!ent) { try { ent = event.getEntity() } catch (e1) {} }
        if (!ent) return
        if (isPlayerLike(ent)) {
          if (entityDimId(ent) === DIM && FIGHT && dist2(ent.x, ent.z, AX, AZ) <= (A.r + 4) * (A.r + 4)) {
            FIGHT.deaths++
            FIGHT.lastDeathTick = TICK
          }
          return
        }
        if (!hasTag(ent, B.tagBoss)) return
        if (entityDimId(ent) !== DIM) return
        if (!FIGHT) return
        if (entityKey(ent) === FIGHT.key || ent === FIGHT.boss) finishVictory(FIGHT.server || serverOfEnt(ent))
      } catch (eD) { warnOnce('death', eD) }
    })
  } catch (eRegDeath) { console.error(TAG + ' EntityEvents.death 등록 실패: ' + eRegDeath) }

  // ── 생성 감지 — 포자탄 추적 · 아레나 내 경험치 구슬/아이템 차단 ──
  try {
    EntityEvents.spawned(function (event) {
      var block = false
      try {
        if (!event) return
        var ent = null
        try { ent = event.entity } catch (e0) {}
        if (ent == null) { try { ent = event.getEntity() } catch (e1) {} }
        if (!ent) return
        var lv = null
        try { lv = event.level } catch (e2) {}
        if (!lv) { try { lv = ent.level } catch (e3) {} }
        if (levelDimId(lv) !== DIM) return
        if (isPlayerLike(ent)) return
        var tid = entityTypeIdOf(ent)
        if (tid === 'bosses_of_mass_destruction:spore_ball') {
          if (dist2(ent.x, ent.z, AX, AZ) <= (A.r + 8) * (A.r + 8)) trackSporeBall(ent)
          return
        }
        // 아레나 안 경험치 구슬 — BOMD VoidBlossomDropExpDeathTick(1,000 exp) 포함 전면 차단 (우리 경험치는 RpgLevel 이 직접 지급)
        if (tid === 'minecraft:experience_orb' && dist2(ent.x, ent.z, AX, AZ) <= (A.r + 6) * (A.r + 6)) {
          block = true
        }
      } catch (eS) { warnOnce('spawned', eS) }
      if (block) {
        try { event.getEntity().discard() } catch (e4) {}
        try { event.entity.discard() } catch (e5) {}
        event.cancel()
      }
    })
  } catch (eRegSp) { console.error(TAG + ' EntityEvents.spawned 등록 실패: ' + eRegSp) }

  // ── 제단 우클릭 입장 · 퇴장 포탈 우클릭 복귀 ──────────────────
  try {
    BlockEvents.rightClicked(function (event) {
      try {
        var p = null
        try { p = event.player } catch (e0) {}
        if (!p) return
        var pdim = entityDimId(p)
        if (pdim === PAD_DIM && S.inPad(p.x, p.z, 0.6)) {
          var srv = null
          try { srv = p.server } catch (e1) {}
          ensurePad(srv)
          requestOpenUi(srv, p, 'click', DEFAULT_DIFF)
        } else if (pdim === DIM && S.inExit(p.x, p.z, 0.6)) {
          var srv2 = null
          try { srv2 = p.server } catch (e2) {}
          tryExitPortal(srv2, p, 0.6)
        }
      } catch (eB) { warnOnce('rightclick', eB) }
    })
  } catch (eRegRc) { console.error(TAG + ' BlockEvents.rightClicked 등록 실패: ' + eRegRc) }

  // ── 「공허의 꽃」 입장 UI 동작 — 클라 → 서버  { act: 'enter'|'refresh'|'close', diff } ──
  try {
    NetworkEvents.dataReceived(CH_ACT, function (event) {
      try {
        var p = null
        try { p = event.player } catch (e0) {}
        if (!p) return
        var srv = null
        try { srv = p.server } catch (e1) {}
        if (!srv) return
        var d = null
        try { d = event.data } catch (e2) { d = null }
        var act = ''
        var diff = ''
        try { if (d && typeof d.getString === 'function') { act = String(d.getString('act') || ''); diff = String(d.getString('diff') || '') } } catch (e3) {}
        if (!act && d) { try { act = String(d.act || '') } catch (e4) {}; try { diff = String(d.diff || '') } catch (e5) {} }
        if (act === 'close') {
          unwatchUi(p)
          // 닫기/ESC — 제단 밖으로 나가기 전까지 다시 열지 않는다(무한 재오픈 방지)
          lockPortal(uuidStr(p))
          return
        }
        if (act === 'refresh') {
          watchUi(p, S.normDiff(diff || DEFAULT_DIFF))
          sendUiState(srv, p, S.normDiff(diff || DEFAULT_DIFF))
          return
        }
        if (act === 'enter') {
          tryEnter(srv, p, 'ui', S.normDiff(diff || DEFAULT_DIFF))
          return
        }
      } catch (eAct) { warnOnce('ui_act', eAct) }
    })
  } catch (eRegUiAct) { console.error(TAG + ' rpg:boss_void_act 수신기 등록 실패: ' + eRegUiAct) }

  // ── OP 명령어 /보이드 · /RRPG보이드 · /rrpg보이드 ──────────────
  //   입장 [쉬움|보통|어려움] · 소환 [쉬움|보통|어려움] · 나가기 · 정리 · 상태
  try {
    ServerEvents.commandRegistry(function (event) {
      var C = event.commands
      var opReq = function (source) { return source.hasPermission(2) }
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
        var p = cmdSource(ctx)
        if (p) { tell(p, t); return }
        try { ctx.source.sendSuccess(Text.of(t), false); return } catch (e0) {}
        try { ctx.source.sendSystemMessage(Text.of(t)); return } catch (e1) {}
      }
      function opEnter(ctx, server, p, dk) {
        if (!server || !p) return 0
        withOpCooldownReset(function () { tryEnter(server, p, 'op', dk) })
        reply(ctx, '§a[공허의 꽃] 「공허의 꽃 정원」(' + S.diffOf(dk).name + ')으로 이동했습니다.')
        return 1
      }
      function withOpCooldownReset(fn) {
        var old = COOLDOWN_UNTIL
        COOLDOWN_UNTIL = 0
        try { return fn() } finally { /* 쿨다운은 OP 입장에선 유지해도 무방 — 0 으로만 맞춘다 */ }
      }
      function opSummon(ctx, server, dk) {
        if (!server) return 0
        if (FIGHT) { reply(ctx, '§e[공허의 꽃] 이미 전투 중입니다.'); return 0 }
        COOLDOWN_UNTIL = 0
        if (!ensureArena(server)) { reply(ctx, '§c[공허의 꽃] 아레나 생성 실패'); return 0 }
        var b = spawnBoss(server, dk)
        if (!b) { reply(ctx, '§c[공허의 꽃] 보스 소환 실패 — 좌표·로그 확인'); return 0 }
        startFight(server, b, dk)
        reply(ctx, '§a[공허의 꽃] ' + B.name + ' (' + S.diffOf(dk).name + ')를 소환했습니다. (' + AX + ',' + (AY + 1) + ',' + AZ + ')')
        return 1
      }
      function buildRoot(lit) {
        var root = C.literal(lit)
        root.executes(function (ctx) {
          var server = cmdServer(ctx)
          var p = cmdSource(ctx)
          if (!server || !p) return 0
          tell(p, statusText(server))
          return 1
        })
        root.then(C.literal('상태').requires(opReq).executes(function (ctx) {
          var server = cmdServer(ctx)
          if (!server) return 0
          reply(ctx, statusText(server))
          return 1
        }))
        var enterNode = C.literal('입장')
        enterNode.requires(opReq)
        enterNode.executes(function (ctx) {
          var server = cmdServer(ctx), p = cmdSource(ctx)
          if (!server || !p) return 0
          return opEnter(ctx, server, p, DEFAULT_DIFF)
        })
        enterNode.then(C.literal('쉬움').executes(function (ctx) {
          var server = cmdServer(ctx), p = cmdSource(ctx)
          if (!server || !p) return 0
          return opEnter(ctx, server, p, 'easy')
        }))
        enterNode.then(C.literal('보통').executes(function (ctx) {
          var server = cmdServer(ctx), p = cmdSource(ctx)
          if (!server || !p) return 0
          return opEnter(ctx, server, p, 'normal')
        }))
        enterNode.then(C.literal('어려움').executes(function (ctx) {
          var server = cmdServer(ctx), p = cmdSource(ctx)
          if (!server || !p) return 0
          return opEnter(ctx, server, p, 'hard')
        }))
        root.then(enterNode)
        var sumNode = C.literal('소환')
        sumNode.requires(opReq)
        sumNode.executes(function (ctx) {
          var server = cmdServer(ctx)
          if (!server) return 0
          return opSummon(ctx, server, DEFAULT_DIFF)
        })
        sumNode.then(C.literal('쉬움').executes(function (ctx) {
          var server = cmdServer(ctx)
          if (!server) return 0
          return opSummon(ctx, server, 'easy')
        }))
        sumNode.then(C.literal('보통').executes(function (ctx) {
          var server = cmdServer(ctx)
          if (!server) return 0
          return opSummon(ctx, server, 'normal')
        }))
        sumNode.then(C.literal('어려움').executes(function (ctx) {
          var server = cmdServer(ctx)
          if (!server) return 0
          return opSummon(ctx, server, 'hard')
        }))
        root.then(sumNode)
        root.then(C.literal('나가기').executes(function (ctx) {
          var server = cmdServer(ctx), p = cmdSource(ctx)
          if (!server || !p) return 0
          if (entityDimId(p) !== DIM || !S.inArena(p.x, p.z, 6)) {
            reply(ctx, '§e[공허의 꽃] 아레나 안에 있을 때만 나갈 수 있습니다.')
            return 0
          }
          tpBack(server, p)
          tell(p, '§b[공허의 꽃 정원] §f입장했던 자리로 돌아왔습니다.')
          return 1
        }))
        root.then(C.literal('정리').requires(opReq).executes(function (ctx) {
          var server = cmdServer(ctx)
          if (!server) return 0
          var n = cleanupAll(server)
          reply(ctx, '§a[공허의 꽃] 정리 완료 — 보스·꽃봉오리 ' + n + '개 제거 · 재사용 대기 초기화 · 퇴장 포탈 개방')
          return 1
        }))
        return root
      }
      event.register(buildRoot('보이드'))
      event.register(buildRoot('RRPG보이드'))
      event.register(buildRoot('rrpg보이드'))
    })
  } catch (eRegCmd) { console.error(TAG + ' 명령어 등록 실패: ' + eRegCmd) }

  // ── QA · 다른 스크립트용 다리 ─────────────────────────────────
  var API = {
    tickNow: function () { return TICK },
    state: function () { return FIGHT },
    cooldownUntil: function () { return COOLDOWN_UNTIL },
    arenaStat: function () { return ARENA_STAT },
    lastEnd: function () { return LAST_END },
    healStat: function () { return HEAL_STAT },
    marks: function () { return FIGHT ? FIGHT.marks : [] },
    arenaCenter: function () { return { x: AX, y: AY, z: AZ, r: A.r } },
    padCenter: function () { return S.padSpot() },
    ensureArena: ensureArena,
    ensurePad: ensurePad,
    isArenaBuilt: isArenaBuilt,
    buildArena: function (server) { return buildArena(server) },
    spawnBoss: spawnBoss,
    startFight: startFight,
    applyBossData: applyBossData,
    ensureBossStats: ensureBossStats,
    tryEnter: tryEnter,
    tryExitPortal: tryExitPortal,
    exitPortalLocked: exitPortalLocked,
    setExitPortalVisual: setExitPortalVisual,
    finishVictory: finishVictory,
    endFight: endFight,
    cleanupAll: cleanupAll,
    startBarrage: startBarrage,
    tickBarrage: tickBarrage,
    tickFight: tickFight,
    checkMilestones: checkMilestones,
    enterPhase2: enterPhase2,
    triggerHealReplacement: triggerHealReplacement,
    scanHealColumns: scanHealColumns,
    onWaveHitbox: onWaveHitbox,
    scheduleSpikeStrikes: scheduleSpikeStrikes,
    schedulePetalStrikes: schedulePetalStrikes,
    trackSporeBall: trackSporeBall,
    tickProjectiles: tickProjectiles,
    syncOriginalAttack: syncOriginalAttack,
    snapCenter: snapCenter,
    inTile: inTile,
    rollRewards: rollRewards,
    statusText: statusText,
    spawnBossAt: function (server, diffId) {
      var b = spawnBoss(server, diffId)
      if (b) startFight(server, b, diffId || DEFAULT_DIFF)
      return b
    },
    tasks: function () { return TASKS },
    projectiles: function () { return PROJECTILES },
    returns: function () { return RETURN_QUEUE },
    entryPos: function () { return ENTRY_POS },
    padDwell: function () { return PAD_DWELL },
    buildUiState: buildUiState,
    sendUiState: sendUiState,
    requestOpenUi: requestOpenUi,
    watchUi: watchUi,
    unwatchUi: unwatchUi,
    uiWatch: function () { return UI_WATCH },
    portalLock: function () { return PORTAL_LOCK },
    myLevelOf: myLevelOf,
    readHitbox: function (boss) { return readHitbox(boss) },
    BOSSBAR_ID: BOSSBAR_ID
  }
  // P.padTicks 은 제거 — enterTicks 는 S.PAD.enterTicks 를 직접 읽는다.
  try { S.srv = API } catch (eApi) { warnOnce('api', eApi) }

  console.info(TAG + ' 로드 완료 — bosses_of_mass_destruction:void_blossom(Lv.' + B.level + ') · ' + DIM + ' 아레나(' + AX + ',' + AY + ',' + AZ + ' · r' + A.r + ') · 입구 제단 ' + PAD_DIM + ' → Lv.' + B.level + ' 보스전 · 회복 패턴 제거 + 공허 연속 포격 대체 · 원본 공격 텔레그래프/빛기둥 동기화')
})()
