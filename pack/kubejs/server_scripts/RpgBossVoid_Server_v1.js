// kubejs/server_scripts/RpgBossVoid_Server_v1.js
// 🌸 RRPG Lv.20 초반 보스 「공허의 꽃 (Void Blossom)」 서버 (2026-12-28)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   ① 아레나 「공허의 꽃 동굴」 — kubejs:rrpg_boss (0,64,-800) · 전투 r32 · BOMD 원본 void_blossom 동굴(deepslate 타원 공동 ·
//        자수정/백철석/매끄러운현무암 결정 가시 · 이끼 바닥/천장 · 포자꽃 · 발광 열매 덩굴)을 약 1.42~1.5배 넓혀 이식 (2026-12-28 v2 · 표지판 0기)
//   ② 입구 제단 — 시작의 섬 4구역 늪지 (443,-285) 자동 건설 (v16 — 2026-12-30 보스 입구 이동 · 옛 제단 (487,38)은 RRPG_OldIslandCleanup 이 정리)
//        · 2026-12-29 v2 — 「거대한 공허의 꽃 뿌리·가시 덩굴 돔 신전」: 뿌리 줄기 5가닥 비대칭 돔(반경 ~10.4 · 높이 13) +
//          이끼/진달래 잎 껍질·포자꽃·발광/가시 덩굴·사슬 영혼랜턴·자수정 클러스터·바닥 룬 포인트/조경 (padKey v3 자동 업그레이드 · 표지판 0기)
//          · 돔 안쪽·통로(r<=11, 높이 15)의 기존 나무·잔가지만 정리하고, 3방향 입구(120°·240°·0°)는 높이 6+ 열어 둔다
//          · 1섬 생성 단계에서도 (443,-285) 반경 14를 예약(RRPG_Server_v1.js rrpgResetReserved)해 앞으로 나무가 자라지 않는다
//        · 2026-12-29 형락님 "군주 지우고\n공허꽃도 군주처럼 창뜨고 입장할꺼야"
//          → 제단 위에 0.5초 서 있거나 우클릭하면 곧바로 텔레포트하지 않고 「공허의 꽃」 입장 UI 창(군주/보스 던전 스타일 —
//            보스 이름·설명·권장 레벨·난이도 선택·파티 인원·[입장하기]/[닫기])을 열고, [입장하기] 를 눌렀을 때만 보스 차원으로 입장한다.
//            (클라 UI: client_scripts/RpgBossVoidEntryUI_Client_v1.js · 채널 rpg:boss_void_ui / rpg:boss_void_act)
//        · 2027-01-01 (추가 22번) — 입장 UI 상태에 재정비 쿨타임 남은 ms(cooldownMs · cooldownTotalMs)를 실어 보내
//          클라가 입장 버튼 위에 '재도전까지 42초 / 1분 05초' 실시간 카운트다운 배너를 그리고 버튼을 잠근다
//        · OP 입장 명령은 /rrpg보스 입장 식물 [쉬움|보통|어려움] (RpgBossSpore_Server_v1.js 명령 트리 → S.srv.enterFromCommand)
//   ③ 보스 — bosses_of_mass_destruction:void_blossom · 태그 rrpg_boss · rrpg_boss_void · Lv.20
//        · 원본 BOMD 공격 패턴 유지: 가시 솟구침 · 가시 파도(7/14/21 링) · 포자탄(착탄 → 반경 7 포자 지대) · 꽃잎 칼날 3회
//        · RaksFx S2-C「코어 플라즈마 버스트」 사각 바닥 장판(황금 크리스탈 프레임 + 노랑→주황→빨강 게이지 · 2026-12-29) + 착탄 사각 충격파를
//          raks_mobs 믹신(VoidBlossomFxHook)이 BOMD 원본 바닥 + 십자 인디케이터·실제 가시 생성 좌표 1:1 로 겹침(원본 + 파티클 숨김 · 빛기둥 없음)
//   ④ 회복 패턴 차단 유지 — BOMD 원본의 꽃봉오리(void_blossom 블록) 회복 + 전투 외 CappedHeal 회복을
//        LivingHealEvent 취소 + 블록 즉시 제거로 차단한다. (2026-12-29 대체 연속 포격은 전면 삭제)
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
  var EXIT_VIS_LOCKED = null
  var PAD_READY = false
  var ARENA_STAT = { built: 0, blocks: 0, fills: 0, vines: 0, spores: 0, spikes: 0, mossPatches: 0, ceilPatches: 0 }
  var LAST_END = { reason: '', tick: 0, at: 0 }
  var WARNED = {}
  var HEAL_STAT = { cancelled: 0, blocksRemoved: 0 }
  var LAST_PAD_HINT = {}
  var UI_WATCH = {}            // uuid -> { untilTick, diff } — 「공허의 꽃」 입장 UI 를 보고 있는 플레이어
  var PORTAL_LOCK = {}         // uuid -> { blocked, sinceMs, graceUntilMs } — 닫기/연 뒤 제단 밖으로 나가기 전 재오픈 방지
  var PORTAL_LOCK_GRACE_MS = 1500
  var PORTAL_EXIT_MARGIN = 2.5  // 2026-12-29 — 6 → 2.5 (제단 가장자리에서 2.5블록 벗어나고 1.5초 지나면 잠금 해제)
  // ── 2페 즉사기 「공허의 개화」(WP-A 사각 격자 리비전 · 2026-12-30) ──────────────
  //   6초(120틱) 시전 동안 공허의 꽃 보스 완전 무적(피해·상태이상·넉백 무시),
  //   120틱째 폭발: 아레나 전투 반경 r=32 안쪽 중 '정확히 6×6블록(반폭 3.0) 사각 에메랄드 성소' 안쪽만 무피해 · 바깥은 즉사.
  var VB_WIPE_HALF = 33.0        // 사각 격자 캔버스 반폭(66×66블록) — 판정은 아레나 r=32 원(텍스처가 그 원 밖을 자른다)
  var VB_WIPE_SAFE_HALF = 3.0    // 에메랄드 성소 6×6블록 (반폭 3.0)
  var VB_WIPE_DUR_TICKS = 120    // 6초 시전 (120틱)
  var VB_WIPE_DUR_MS = 6000      // 6초
  var VB_WIPE_BLAST_MS = 900     // 폭발 연출
  var VB_WIPE_SAFE_R_MIN = 13    // 성소 중심 최소 반경 (아레나 중심 기준 블록)
  var VB_WIPE_SAFE_R_MAX = 27    // 성소 중심 최대 반경
  var VB_WIPE_WALL_MARGIN = 3    // 성소 모서리 → 아레나 벽(r=32) 여유 3블록
  var VB_WIPE_MSG = '§d[무적] 공허의 개화 시전 중!'
  var VB_WIPE_STAT = { casts: 0, blasts: 0, kills: 0, saved: 0, blockedHits: 0, cleared: 0, lastSafe: null, lastReason: '' }
  // ── 입구 뿌리·가시 덩굴 돔 신전 (v2 · 2026-12-29) ──────────────
  //   중앙 5×5 제단(P2 포탈·우클릭/0.5초 입장 트리거)은 그대로 · 3방향 입구(도로 쪽 남서 120° · 북서 240° · 동 0°) 통과 높이 6+
  //   뿌리 줄기 5가닥이 바닥(r≈9.2~10.2)에서 꼬이며 솟아 꼭대기(높이 11.8~13.4)에서 얽히는 비대칭 돔 · 표지판 0기 · 모래/자갈 0
  var PAD_DOME = {
    r: 10.4, h: 13.0, clearR: 11.0, clearH: 15,
    openAngles: [120, 240, 0], openHalf: 22, corridorHalf: 15,
    strands: [
      { a: 55, r: 10.0, h: 12.6, tw: 38, th: 1.55 },
      { a: 165, r: 9.4, h: 13.4, tw: 30, th: 1.45 },
      { a: 200, r: 9.8, h: 12.0, tw: 46, th: 1.30 },
      { a: 295, r: 10.2, h: 13.0, tw: 34, th: 1.55 },
      { a: 330, r: 9.2, h: 11.8, tw: 50, th: 1.25 }
    ]
  }
  var PAD_DOME_STAT = { blocks: 0, cleared: 0, strands: 0, shell: 0, vines: 0, spores: 0, clusters: 0, candles: 0, drip: 0, dripleaf: 0, lanterns: 0, flowers: 0, runeNodes: 0, lily: 0 }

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
  // ── 성능: 엔티티 타입 문자열 'ns:path' 파싱 — 정규식 제거 · 결과 캐시 ──
  var TYPE_ID_CACHE = {}
  function parseTypeLower(raw) {
    if (!raw) return ''
    var key = String(raw)
    var hit = TYPE_ID_CACHE[key]
    if (hit !== undefined) return hit
    var s = key
    var n = s.length
    var out = ''
    var colon = s.indexOf(':')
    while (colon >= 0) {
      var ls = colon
      while (ls > 0) {
        var lc = s.charCodeAt(ls - 1)
        if ((lc >= 97 && lc <= 122) || (lc >= 65 && lc <= 90) || (lc >= 48 && lc <= 57) || lc === 95 || lc === 46 || lc === 45) ls--
        else break
      }
      var re = colon + 1
      while (re < n) {
        var rc = s.charCodeAt(re)
        if ((rc >= 97 && rc <= 122) || (rc >= 65 && rc <= 90) || (rc >= 48 && rc <= 57) || rc === 95 || rc === 47 || rc === 46 || rc === 45) re++
        else break
      }
      if (ls < colon && re > colon + 1) {
        out = (s.substring(ls, colon) + ':' + s.substring(colon + 1, re)).toLowerCase()
        break
      }
      colon = s.indexOf(':', colon + 1)
    }
    if (n <= 96) TYPE_ID_CACHE[key] = out
    return out
  }
  function entityTypeIdOf(ent) {
    if (!ent) return ''
    var raw = ''
    try { var t = ent.type; if (t != null) raw = String(t) } catch (e1) {}
    if (!raw || raw === 'undefined' || raw === 'null') { try { var t2 = ent.getType(); if (t2 != null) raw = String(t2) } catch (e2) {} }
    if (!raw) return ''
    // 정규식 제거 — parseTypeLower 캐시 사용
    return parseTypeLower(raw)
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
    // 🔊 18번 사운드 믹서: '보스 / 전투' 배율을 받는 사람마다 곱한 패킷으로 보낸다 —
    //   원래 /playsound 와 같은 차원(DIM) · 반경 80블록 · 같은 위치. 실패하면 원래 명령으로 폴백.
    try {
      var ra = (typeof global !== 'undefined' && global) ? global.RaksAudio : null
      if (ra && ra.srv && typeof ra.srv.playAtId === 'function' && ra.srv.playAtId(server, soundId, vol, pitch, px, py, pz, DIM, 80, 'boss', 'HOSTILE')) return
    } catch (eRa) {}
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
  //   2026-12-29 — 원본 BOMD 가시·가시 파동·포자 폭발의 실제 좌표 1:1 S2-C 사각 장판·충격파는
  //   raks_mobs 믹신(VoidBlossomFxHook)이 BOMD 인디케이터 패킷의 정확한 좌표에서 직접 그린다(원본 + 십자 파티클 숨김 · 빛기둥 없음).
  //   → 서버 스크립트의 예측 장판·빛기둥(fxVbBeam)·직선 밴드(fxVbLine)는 전면 제거. 남은 것은 페이즈/승리 연출의 바닥 장판·충격파뿐.
  //   ※ FX_FLOOR_Y = AY + 1 : 아레나 바닥 블록은 y=AY(64)이라 윗면은 AY+1(65.0) — RaksFx 바닥 쿼드는 y+0.10 에 그려지므로 윗면 높이를 넘겨야 바닥 위에 보인다.
  var FX_FLOOR_Y = AY + 1
  function fxVbCircle(server, x, z, radius, durMs, delayMs) {
    teleCastArena(server, { act: 'tele', shape: 'vb_circle', x: x, y: FX_FLOOR_Y, z: z, r: radius, durMs: durMs, delayMs: delayMs || 0 })
  }
  function fxVbImpact(server, x, z, radius, delayMs, durMs) {
    teleCastArena(server, { act: 'impact', shape: 'vb_impact', x: x, y: FX_FLOOR_Y, z: z, r: radius, durMs: durMs || 520, delayMs: delayMs || 0 })
  }
  // 2026-12-31 같은 패턴 통짜 묶음 (형락님 "한칸한칸 네모 → 같은 패턴이면 묶어서 하나로")
  //   · VB-2 꽃잎 앞강타 3×5 = 1×1 타일 15장 → 통짜 사각 1장 (반폭 X r · 반폭 Z w)
  //   · VB-3 포자 난사 3×3 ×4곳 = 36장 → 통짜 사각 4장 · 착탄도 칸마다 1장씩 → 통짜 1장
  function fxVbRect(server, x, z, halfW, halfD, durMs, delayMs) {
    teleCastArena(server, { act: 'tele', shape: 'vb_rect', x: x, y: FX_FLOOR_Y, z: z, r: halfW, w: halfD, durMs: durMs, delayMs: delayMs || 0 })
  }
  function fxVbRectImpact(server, x, z, halfW, halfD, delayMs, durMs) {
    teleCastArena(server, { act: 'impact', shape: 'vb_rect_impact', x: x, y: FX_FLOOR_Y, z: z, r: halfW, w: halfD, durMs: durMs || 520, delayMs: delayMs || 0 })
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
  // ══════════════════════════════════════════════════════════════
  //  입구 뿌리·가시 덩굴 돔 신전 (v2 · 2026-12-29)
  // ══════════════════════════════════════════════════════════════
  function padBaseId(id) {
    if (!id) return ''
    var c = String(id).indexOf('[')
    return c >= 0 ? String(id).substring(0, c) : String(id)
  }
  function padAngDist(a, b) {
    var d = ((a - b) % 360 + 360) % 360
    if (d > 180) d = 360 - d
    return d
  }
  function padAzDeg(dx, dz) {
    return Math.atan2(dz, dx) * 180 / Math.PI
  }
  function padInWedge(ang, half) {
    var i
    for (i = 0; i < PAD_DOME.openAngles.length; i++) {
      if (padAngDist(ang, PAD_DOME.openAngles[i]) < half) return true
    }
    return false
  }
  function padInOpening(ang, marginDeg) {
    return padInWedge(ang, PAD_DOME.openHalf + (Number(marginDeg) || 0))
  }
  function padInCorridor(dx, dz) {
    if (dx * dx + dz * dz > 10.9 * 10.9) return false
    return padInWedge(padAzDeg(dx, dz), PAD_DOME.corridorHalf)
  }
  function padIsTreeOrPlant(id) {
    if (!id) return false
    var b = padBaseId(id)
    if (b.indexOf('_log') >= 0 || b.indexOf('_wood') >= 0 || b.indexOf('leaves') >= 0) return true
    if (b.indexOf('mangrove_roots') >= 0 || b.indexOf('mushroom') >= 0 || b.indexOf('azalea') >= 0) return true
    if (b.indexOf('vines') >= 0 || b.indexOf('roots') >= 0) return true
    if (b === 'minecraft:vine' || b === 'minecraft:short_grass' || b === 'minecraft:tall_grass' || b === 'minecraft:fern' ||
        b === 'minecraft:large_fern' || b === 'minecraft:moss_carpet' || b === 'minecraft:glow_lichen' || b === 'minecraft:pink_petals' ||
        b === 'minecraft:sugar_cane' || b === 'minecraft:dead_bush' || b === 'minecraft:bamboo' || b === 'minecraft:cactus' ||
        b === 'minecraft:lily_pad' || b === 'minecraft:sweet_berry_bush' || b === 'minecraft:big_dripleaf' || b === 'minecraft:big_dripleaf_stem') return true
    if (b.indexOf('dandelion') >= 0 || b.indexOf('poppy') >= 0 || b.indexOf('tulip') >= 0 || b.indexOf('orchid') >= 0 ||
        b.indexOf('allium') >= 0 || b.indexOf('cornflower') >= 0 || b.indexOf('oxeye_daisy') >= 0 || b.indexOf('lily_of_the_valley') >= 0 ||
        b.indexOf('torchflower') >= 0 || b.indexOf('pitcher_plant') >= 0) return true
    return false
  }
  function padIsDomeBlockId(id) {
    var b = padBaseId(id)
    return b === 'minecraft:flowering_azalea_leaves' || b === 'minecraft:azalea_leaves' || b === 'minecraft:moss_block' ||
      b === 'minecraft:mangrove_roots' || b === 'minecraft:muddy_mangrove_roots' || b === 'minecraft:dark_oak_log' ||
      b === 'minecraft:deepslate_bricks' || b === 'minecraft:mossy_cobblestone' || b === 'minecraft:crying_obsidian'
  }
  function padIsFloorId(id) {
    var b = padBaseId(id)
    return b === 'minecraft:deepslate_tiles' || b === 'minecraft:cracked_deepslate_tiles' || b === 'minecraft:mud' ||
      b === 'minecraft:moss_block' || b === 'minecraft:polished_blackstone' || b === 'minecraft:cobbled_deepslate' ||
      b === 'minecraft:purple_stained_glass' || b === 'minecraft:amethyst_block' || b === 'minecraft:budding_amethyst' ||
      b === 'minecraft:crying_obsidian' || b === 'minecraft:glowstone'
  }
  function padDomeKindAt(t, hsh) {
    if (t < 0.22) {
      if (hsh < 0.34) return 'minecraft:muddy_mangrove_roots'
      if (hsh < 0.62) return 'minecraft:mangrove_roots'
      if (hsh < 0.82) return 'minecraft:mossy_cobblestone'
      if (hsh < 0.92) return 'minecraft:dark_oak_log'
      return 'minecraft:moss_block'
    }
    if (t < 0.68) {
      if (hsh < 0.42) return 'minecraft:dark_oak_log'
      if (hsh < 0.68) return 'minecraft:mangrove_roots'
      if (hsh < 0.82) return 'minecraft:mossy_cobblestone'
      if (hsh < 0.93) return 'minecraft:deepslate_bricks'
      return 'minecraft:moss_block'
    }
    if (hsh < 0.32) return 'minecraft:dark_oak_log'
    if (hsh < 0.56) return 'minecraft:deepslate_bricks'
    if (hsh < 0.78) return 'minecraft:mangrove_roots'
    if (hsh < 0.92) return 'minecraft:moss_block'
    return 'minecraft:crying_obsidian'
  }
  function buildPadDome(level, px, baseY, pz, ps) {
    var dx, dz, x, y, z, r, id, ang, cut, hsh, mh, k, i, j, s, t, dy, q, prob
    var st = PAD_DOME_STAT
    var R, pR, steps, r0, h0, a0, tw, ang2, r2, yn, cx, cy, cz, th
    var bx0, bx1, by0, by1, bz0, bz1, ix, iy, iz, qx, qy, qz, dd
    var len, kind, maxLen, ok, ax2, belowId, lich, aN
    var anchors, spores, chainSpots, clustSpots, dripSpots, fl, fra, fr, fx, fz, fa
    var ra, rad, rx, rz, tx, tz, sr0, oa, sg, lr, lx, lz, fdir, fh, hh
    st.blocks = 0; st.cleared = 0; st.strands = 0; st.shell = 0; st.vines = 0; st.spores = 0
    st.clusters = 0; st.candles = 0; st.drip = 0; st.dripleaf = 0; st.lanterns = 0; st.flowers = 0; st.runeNodes = 0; st.lily = 0
    R = Math.ceil(PAD_DOME.clearR + 1)

    // ── 1) 돔 안쪽·통로 정리 — 이미 자란 나무·잔가지·수풀 제거 (r<=11 · 높이 15까지, 물/기반암은 유지) ──
    for (dx = -R; dx <= R; dx++) {
      for (dz = -R; dz <= R; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r > PAD_DOME.clearR + 0.01) continue
        x = px + dx; z = pz + dz
        for (dy = 1; dy <= PAD_DOME.clearH; dy++) {
          y = baseY + dy
          id = blockIdAt(level, x, y, z)
          if (!id || isAirId(id)) continue
          if (id === 'minecraft:water' || id === 'minecraft:lava' || id === 'minecraft:bedrock') continue
          if (r <= 10.45) {
            setBlock(level, x, y, z, 'minecraft:air')
            st.cleared++
          } else if (padIsTreeOrPlant(id)) {
            setBlock(level, x, y, z, 'minecraft:air')
            st.cleared++
          }
        }
      }
    }

    // ── 2) 중앙 5×5 제단 — 기존 v1 그대로 (P2 포탈 · 우클릭/0.5초 입장 트리거 보존, 접근 동선 100% 개방) ──
    pR = Math.ceil(ps.r + 1.6)
    for (dx = -pR; dx <= pR; dx++) {
      for (dz = -pR; dz <= pR; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r > ps.r + 1.2) continue
        x = px + dx; z = pz + dz
        for (y = baseY - 1; y >= baseY - 4; y--) {
          id = blockIdAt(level, x, y, z)
          if (isAirId(id) || id === 'minecraft:water' || id === 'minecraft:kelp' || id === 'minecraft:kelp_plant' || id === 'minecraft:seagrass' || id === 'minecraft:tall_seagrass') {
            setBlock(level, x, y, z, 'minecraft:cobbled_deepslate')
            st.blocks++
          }
        }
        id = 'minecraft:deepslate_tiles'
        if (r < 0.9) id = 'minecraft:crying_obsidian'
        else if (r < 2.0) id = 'minecraft:amethyst_block'
        else if (r < 2.8 && ((dx === 0 || dz === 0) && Math.abs(dx) + Math.abs(dz) === 2)) id = 'minecraft:glowstone'
        else if (r > ps.r + 0.4) id = 'minecraft:polished_blackstone'
        setBlock(level, x, baseY, z, id)
        st.blocks++
        for (dy = 1; dy <= 5; dy++) {
          if (r <= ps.r + 1.0) setBlock(level, x, baseY + dy, z, 'minecraft:air')
        }
      }
    }

    // ── 3) 바닥 외곽 조경 — 반경 4.4~10.6 불규칙 석재·진흙·이끼 + 아래 6칸 지지 (늪지 물 위에 뜨지 않게) ──
    for (dx = -12; dx <= 12; dx++) {
      for (dz = -12; dz <= 12; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r <= 4.35 || r > 10.9) continue
        ang = padAzDeg(dx, dz)
        cut = 9.3 + 1.35 * (0.5 + 0.5 * Math.sin(ang * Math.PI / 180 * 3 + 0.6))
        if (r > cut) continue
        x = px + dx; z = pz + dz
        hsh = ihash(dx * 5 + 17, 3, dz * 7 + 23)
        if (r <= 5.5) {
          if (hsh < 0.70) id = 'minecraft:deepslate_tiles'
          else if (hsh < 0.85) id = 'minecraft:cracked_deepslate_tiles'
          else id = 'minecraft:polished_blackstone'
        } else if (r <= 8.3) {
          if (hsh < 0.30) id = 'minecraft:deepslate_tiles'
          else if (hsh < 0.43) id = 'minecraft:cracked_deepslate_tiles'
          else if (hsh < 0.67) id = 'minecraft:mud'
          else if (hsh < 0.90) id = 'minecraft:moss_block'
          else id = 'minecraft:polished_blackstone'
        } else {
          if (hsh < 0.38) id = 'minecraft:mud'
          else if (hsh < 0.64) id = 'minecraft:moss_block'
          else if (hsh < 0.80) id = 'minecraft:cracked_deepslate_tiles'
          else if (hsh < 0.93) id = 'minecraft:cobbled_deepslate'
          else id = 'minecraft:deepslate_tiles'
        }
        setBlock(level, x, baseY, z, id)
        st.blocks++
        for (y = baseY - 1; y >= baseY - 6; y--) {
          k = blockIdAt(level, x, y, z)
          if (isAirId(k) || k === 'minecraft:water' || k === 'minecraft:kelp' || k === 'minecraft:kelp_plant' ||
              k === 'minecraft:seagrass' || k === 'minecraft:tall_seagrass' || k === 'minecraft:lily_pad') {
            if (hsh < 0.26) mh = 'minecraft:muddy_mangrove_roots'
            else if (hsh < 0.44) mh = 'minecraft:mangrove_roots'
            else mh = 'minecraft:cobbled_deepslate'
            setBlock(level, x, y, z, mh)
            st.blocks++
          }
        }
      }
    }
    // (기존 v1) 네 모서리 영혼랜턴 기둥
    var peds = [[-4, -4], [4, -4], [-4, 4], [4, 4]]
    for (i = 0; i < peds.length; i++) {
      x = px + peds[i][0]; z = pz + peds[i][1]
      setBlock(level, x, baseY, z, 'minecraft:cobbled_deepslate')
      setBlock(level, x, baseY + 1, z, 'minecraft:chiseled_deepslate')
      setBlock(level, x, baseY + 2, z, 'minecraft:soul_lantern')
      st.blocks += 3
    }

    // ── 4) 룬 포인트 — 자수정/발광 자수정 + 보라색 유리 룬 조각 + 보라 양초 · 크라잉 옵시디언 수정 좌석 4곳 ──
    var runeAng = [22, 67, 112, 157, 202, 247, 292, 337]
    sr0 = 6.9
    for (k = 0; k < runeAng.length; k++) {
      ra = runeAng[k]
      rad = ra * Math.PI / 180
      rx = Math.round(px + Math.cos(rad) * sr0)
      rz = Math.round(pz + Math.sin(rad) * sr0)
      setBlock(level, rx, baseY, rz, (k % 4 === 0) ? 'minecraft:budding_amethyst' : 'minecraft:amethyst_block')
      st.blocks++; st.runeNodes++
      tx = -Math.sin(rad); tz = Math.cos(rad)
      setBlock(level, Math.round(px + Math.cos(rad) * sr0 + tx * 1.25), baseY, Math.round(pz + Math.sin(rad) * sr0 + tz * 1.25), 'minecraft:purple_stained_glass')
      setBlock(level, Math.round(px + Math.cos(rad) * sr0 - tx * 1.25), baseY, Math.round(pz + Math.sin(rad) * sr0 - tz * 1.25), 'minecraft:purple_stained_glass')
      st.blocks += 2
      if (!padInWedge(ra, PAD_DOME.corridorHalf)) {
        if (setBlock(level, rx, baseY + 1, rz, 'minecraft:purple_candle[candles=2,lit=true]')) { st.candles++; st.blocks++ }
      }
    }
    var stoneAng = [45, 170, 210, 315]
    sr0 = 8.1
    for (k = 0; k < stoneAng.length; k++) {
      ra = stoneAng[k]
      rad = ra * Math.PI / 180
      rx = Math.round(px + Math.cos(rad) * sr0)
      rz = Math.round(pz + Math.sin(rad) * sr0)
      setBlock(level, rx, baseY, rz, 'minecraft:crying_obsidian')
      setBlock(level, rx, baseY + 1, rz, 'minecraft:amethyst_cluster[facing=up]')
      st.blocks += 2; st.clusters++
    }

    // ── 5) 이끼·진달래 잎 돔 껍질 (타원체 상부 · 3방향 입구는 높이 7부터 덮어 통과 높이 6 확보) ──
    var Rsh = 9.9, Hsh = 12.7
    for (dx = -10; dx <= 10; dx++) {
      for (dz = -10; dz <= 10; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r > 10.05) continue
        ang = padAzDeg(dx, dz)
        for (dy = 5; dy <= 14; dy++) {
          q = (r / Rsh) * (r / Rsh) + (dy / Hsh) * (dy / Hsh)
          if (q < 0.72 || q > 1.08) continue
          if (dy < 7 && padInWedge(ang, PAD_DOME.openHalf + 4)) continue
          prob = 0.52 + 0.38 * Math.min(1, (dy - 4) / 9)
          hsh = ihash(dx * 11 + 31, dy * 7 + 43, dz * 13 + 59)
          if (hsh > prob) continue
          mh = ihash(dx * 7 + 3, dy * 11 + 5, dz * 17 + 9)
          if (mh < 0.42) id = 'minecraft:flowering_azalea_leaves[persistent=true]'
          else if (mh < 0.62) id = 'minecraft:azalea_leaves[persistent=true]'
          else if (mh < 0.80) id = 'minecraft:moss_block'
          else if (mh < 0.90) id = 'minecraft:mangrove_roots'
          else id = 'minecraft:deepslate_bricks'
          setBlock(level, px + dx, baseY + dy, pz + dz, id)
          st.shell++; st.blocks++
        }
      }
    }

    // ── 6) 거대한 뿌리·줄기 5가닥 — 바닥에서 꼬이며 솟아 꼭대기에서 얽히는 비대칭 아치 ──
    var S5 = PAD_DOME.strands
    for (s = 0; s < S5.length; s++) {
      a0 = S5[s].a * Math.PI / 180
      tw = S5[s].tw * Math.PI / 180
      r0 = S5[s].r
      h0 = S5[s].h
      steps = 72
      for (i = 0; i <= steps; i++) {
        t = i / steps
        r2 = (r0 - 1.2) * Math.pow(1 - t, 0.82) + 1.2
        yn = Math.pow(Math.sin(t * Math.PI / 2), 0.72)
        ang2 = a0 + tw * t
        cx = px + Math.cos(ang2) * r2
        cy = baseY + h0 * yn
        cz = pz + Math.sin(ang2) * r2
        th = S5[s].th * (1 - 0.52 * t) + 0.25
        bx0 = Math.floor(cx - th); bx1 = Math.ceil(cx + th)
        by0 = Math.floor(cy - th); by1 = Math.ceil(cy + th)
        bz0 = Math.floor(cz - th); bz1 = Math.ceil(cz + th)
        for (ix = bx0; ix <= bx1; ix++) {
          for (iy = by0; iy <= by1; iy++) {
            if (iy < baseY - 1 || iy > baseY + 14) continue
            for (iz = bz0; iz <= bz1; iz++) {
              qx = ix + 0.5 - cx; qy = iy + 0.5 - cy; qz = iz + 0.5 - cz
              dd = qx * qx + qy * qy + qz * qz
              if (dd > th * th) continue
              dx = ix - px; dz = iz - pz
              r = Math.sqrt(dx * dx + dz * dz)
              if (iy <= baseY && r <= 4.4) continue
              mh = ihash(ix * 7 + 11, iy * 13 + 5, iz * 17 + 3)
              id = padDomeKindAt(t, mh)
              setBlock(level, ix, iy, iz, id)
              st.blocks++
            }
          }
        }
      }
      st.strands++
    }
    // 뿌리 버팀 — 줄기 발치에서 바닥으로 뻗은 뿌리 융기와 이끼 바위
    for (s = 0; s < S5.length; s++) {
      a0 = S5[s].a * Math.PI / 180
      r0 = S5[s].r
      for (fl = -2; fl <= 2; fl++) {
        for (k = 0; k < 3; k++) {
          fra = a0 + fl * 0.13 + (k - 1) * 0.05
          fr = r0 - 1.7 + k * 1.1
          fx = Math.round(px + Math.cos(fra) * fr)
          fz = Math.round(pz + Math.sin(fra) * fr)
          dx = fx - px; dz = fz - pz
          r = Math.sqrt(dx * dx + dz * dz)
          if (r <= 4.6 || r > 11.0) continue
          if (padInCorridor(dx, dz)) continue
          if (!isAirId(blockIdAt(level, fx, baseY + 1, fz))) continue
          id = (ihash(fx * 3 + 5, 7, fz * 5 + 9) < 0.5) ? 'minecraft:mangrove_roots' : 'minecraft:muddy_mangrove_roots'
          setBlock(level, fx, baseY + 1, fz, id)
          st.blocks++
          if (fl === 0 && k === 1) setBlock(level, fx, baseY + 2, fz, 'minecraft:mossy_cobblestone')
        }
      }
      for (k = 0; k < 2; k++) {
        fa = a0 + (k === 0 ? 0.35 : -0.35)
        fx = Math.round(px + Math.cos(fa) * (r0 - 0.4))
        fz = Math.round(pz + Math.sin(fa) * (r0 - 0.4))
        dx = fx - px; dz = fz - pz
        if (padInCorridor(dx, dz)) continue
        if (!isAirId(blockIdAt(level, fx, baseY + 1, fz))) continue
        setBlock(level, fx, baseY + 1, fz, 'minecraft:mossy_cobblestone')
        if (ihash(fx, 17, fz) < 0.6) setBlock(level, fx, baseY + 2, fz, 'minecraft:moss_block')
        st.blocks++
      }
    }
    // 뿌리가 바닥 밖으로 걸친 칸 아래 지지
    for (dx = -12; dx <= 12; dx++) {
      for (dz = -12; dz <= 12; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r <= 4.4 || r > 11.6) continue
        x = px + dx; z = pz + dz
        id = blockIdAt(level, x, baseY, z)
        if (!id || isAirId(id)) continue
        for (y = baseY - 1; y >= baseY - 6; y--) {
          k = blockIdAt(level, x, y, z)
          if (isAirId(k) || k === 'minecraft:water' || k === 'minecraft:kelp' || k === 'minecraft:kelp_plant' ||
              k === 'minecraft:seagrass' || k === 'minecraft:tall_seagrass' || k === 'minecraft:lily_pad') {
            setBlock(level, x, y, z, (ihash(dx + 7, 11, dz + 13) < 0.35) ? 'minecraft:muddy_mangrove_roots' : 'minecraft:cobbled_deepslate')
            st.blocks++
          }
        }
      }
    }

    // ── 7) 돔 안쪽 천장 매달림 — 포자꽃 · 발광/가시 덩굴 · 사슬 영혼랜턴 · 자수정 클러스터 · 발광 이끼 ──
    anchors = []
    for (dx = -9; dx <= 9; dx++) {
      for (dz = -9; dz <= 9; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r > 9.1) continue
        ang = padAzDeg(dx, dz)
        for (dy = 13; dy >= 6; dy--) {
          x = px + dx; y = baseY + dy; z = pz + dz
          id = blockIdAt(level, x, y, z)
          if (!padIsDomeBlockId(id)) continue
          belowId = blockIdAt(level, x, y - 1, z)
          if (!isAirId(belowId)) continue
          anchors.push({ x: x, y: y, z: z, dy: dy, r: r, ang: ang })
          break
        }
      }
    }
    // (a) 포자 꽃 천장
    spores = []
    for (i = 0; i < anchors.length && spores.length < 18; i++) {
      ax2 = anchors[i]
      if (ax2.dy - 1 < 7 || ax2.r < 3.2 || ax2.r > 8.6) continue
      if (padInWedge(ax2.ang, PAD_DOME.corridorHalf) && ax2.dy - 1 < 8) continue
      hsh = ihash(ax2.x * 5 + 41, ax2.dy * 3 + 7, ax2.z * 7 + 13)
      if (hsh > 0.42) continue
      ok = true
      for (j = 0; j < spores.length; j++) {
        if (dist2(ax2.x, ax2.z, spores[j][0], spores[j][1]) < 2.8 * 2.8) { ok = false; break }
      }
      if (!ok) continue
      if (!isAirId(blockIdAt(level, ax2.x, ax2.y - 1, ax2.z))) continue
      setBlock(level, ax2.x, ax2.y - 1, ax2.z, 'minecraft:spore_blossom')
      spores.push([ax2.x, ax2.z])
      st.spores++; st.blocks++
    }
    // (b) 발광 열매 덩굴 · 가시(울음) 덩굴
    for (i = 0; i < anchors.length; i++) {
      ax2 = anchors[i]
      if (ax2.r < 2.8 || ax2.r > 8.8 || ax2.dy - 1 < 7) continue
      hsh = ihash(ax2.x * 11 + 3, ax2.dy * 7 + 19, ax2.z * 5 + 23)
      if (hsh > 0.34) continue
      if (!isAirId(blockIdAt(level, ax2.x, ax2.y - 1, ax2.z))) continue
      maxLen = Math.floor(ax2.dy - (padInWedge(ax2.ang, PAD_DOME.corridorHalf) ? 7.6 : 5.6))
      if (maxLen < 1) continue
      len = 2 + Math.floor(ihash(ax2.x * 3 + 9, ax2.dy, ax2.z * 7 + 1) * 3)
      if (len > maxLen) len = maxLen
      kind = (ihash(ax2.x + 3, ax2.dy + 5, ax2.z + 7) < 0.5) ? 'cave' : 'weep'
      for (k = 0; k < len; k++) {
        y = ax2.y - 1 - k
        if (!isAirId(blockIdAt(level, ax2.x, y, ax2.z))) break
        if (k === len - 1) id = (kind === 'cave') ? 'minecraft:cave_vines[berries=true]' : 'minecraft:weeping_vines[age=0]'
        else id = (kind === 'cave') ? 'minecraft:cave_vines_plant[berries=true]' : 'minecraft:weeping_vines_plant'
        setBlock(level, ax2.x, y, ax2.z, id)
        st.vines++; st.blocks++
      }
    }
    // (c) 사슬 + 매달린 영혼랜턴
    chainSpots = []
    for (i = 0; i < anchors.length && chainSpots.length < 6; i++) {
      ax2 = anchors[i]
      if (ax2.r < 3.6 || ax2.r > 7.4 || ax2.dy - 2 < 6) continue
      if (padInWedge(ax2.ang, PAD_DOME.corridorHalf) && ax2.dy - 3 < 7) continue
      hsh = ihash(ax2.x * 17 + 5, ax2.dy * 11 + 3, ax2.z * 7 + 37)
      if (hsh > 0.30) continue
      ok = true
      for (j = 0; j < chainSpots.length; j++) {
        if (dist2(ax2.x, ax2.z, chainSpots[j][0], chainSpots[j][1]) < 4.0 * 4.0) { ok = false; break }
      }
      if (!ok) continue
      if (!isAirId(blockIdAt(level, ax2.x, ax2.y - 1, ax2.z)) || !isAirId(blockIdAt(level, ax2.x, ax2.y - 2, ax2.z))) continue
      setBlock(level, ax2.x, ax2.y - 1, ax2.z, 'minecraft:chain[axis=y]')
      setBlock(level, ax2.x, ax2.y - 2, ax2.z, 'minecraft:soul_lantern[hanging=true]')
      chainSpots.push([ax2.x, ax2.z])
      st.lanterns += 2; st.blocks += 2
    }
    // (d) 자수정 클러스터 (천장에서 아래로)
    clustSpots = []
    for (i = 0; i < anchors.length && clustSpots.length < 7; i++) {
      ax2 = anchors[i]
      if (ax2.r < 3.4 || ax2.r > 7.8 || ax2.dy < 7) continue
      if (!isAirId(blockIdAt(level, ax2.x, ax2.y - 1, ax2.z))) continue
      hsh = ihash(ax2.x * 7 + 53, ax2.dy * 5 + 29, ax2.z * 11 + 17)
      if (hsh > 0.24) continue
      ok = true
      for (j = 0; j < clustSpots.length; j++) {
        if (dist2(ax2.x, ax2.z, clustSpots[j][0], clustSpots[j][1]) < 3.5 * 3.5) { ok = false; break }
      }
      if (!ok) continue
      setBlock(level, ax2.x, ax2.y - 1, ax2.z, 'minecraft:amethyst_cluster[facing=down]')
      clustSpots.push([ax2.x, ax2.z])
      st.clusters++; st.blocks++
    }
    // (e) 발광 이끼 (천장 안쪽 여기저기)
    lich = 0
    for (i = 0; i < anchors.length && lich < 36; i++) {
      ax2 = anchors[i]
      if (ax2.dy < 7) continue
      if (!isAirId(blockIdAt(level, ax2.x, ax2.y - 1, ax2.z))) continue
      hsh = ihash(ax2.x * 13 + 9, ax2.dy * 3 + 47, ax2.z * 5 + 31)
      if (hsh > 0.42) continue
      if (setBlock(level, ax2.x, ax2.y - 1, ax2.z, 'minecraft:glow_lichen[up=true]')) { lich++; st.blocks++ }
    }

    // ── 8) 바닥 조경 — 석순 · 큰 방울잎 · 꽃/풀 · 보라 양초 · 낮은 석등 · 수련잎 ──
    // (a) 석순 (pointed_dripstone) 군락 — 통로 밖 외곽 반경 7.2~10.2
    dripSpots = []
    for (dx = -10; dx <= 10; dx++) {
      for (dz = -10; dz <= 10; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r < 7.2 || r > 10.2) continue
        if (padInCorridor(dx, dz)) continue
        x = px + dx; z = pz + dz
        if (!padIsFloorId(blockIdAt(level, x, baseY, z))) continue
        if (!isAirId(blockIdAt(level, x, baseY + 1, z)) || !isAirId(blockIdAt(level, x, baseY + 2, z))) continue
        hsh = ihash(dx * 9 + 29, 5, dz * 11 + 31)
        if (hsh > 0.075) continue
        ok = true
        for (j = 0; j < dripSpots.length; j++) {
          if (dist2(x, z, dripSpots[j][0], dripSpots[j][1]) < 3.2 * 3.2) { ok = false; break }
        }
        if (!ok) continue
        fh = 2 + ((ihash(x * 3, 7, z * 5) < 0.45) ? 1 : 0)
        if (fh === 3) {
          setBlock(level, x, baseY + 1, z, 'minecraft:pointed_dripstone[vertical_direction=up,thickness=middle]')
          setBlock(level, x, baseY + 2, z, 'minecraft:pointed_dripstone[vertical_direction=up,thickness=frustum]')
          setBlock(level, x, baseY + 3, z, 'minecraft:pointed_dripstone[vertical_direction=up,thickness=tip]')
          st.drip += 3; st.blocks += 3
        } else {
          setBlock(level, x, baseY + 1, z, 'minecraft:pointed_dripstone[vertical_direction=up,thickness=frustum]')
          setBlock(level, x, baseY + 2, z, 'minecraft:pointed_dripstone[vertical_direction=up,thickness=tip]')
          st.drip += 2; st.blocks += 2
        }
        // 곁가지 짧은 석순 1~2개
        for (k = 0; k < 2; k++) {
          lx = x + ((k === 0) ? 1 : -1); lz = z + ((k === 0) ? 0 : 1)
          if (!isAirId(blockIdAt(level, lx, baseY + 1, lz))) continue
          if (!padIsFloorId(blockIdAt(level, lx, baseY, lz))) continue
          setBlock(level, lx, baseY + 1, lz, 'minecraft:pointed_dripstone[vertical_direction=up,thickness=tip]')
          st.drip++; st.blocks++
        }
        dripSpots.push([x, z])
        if (dripSpots.length >= 8) break
      }
      if (dripSpots.length >= 8) break
    }
    // 천장 매달린 석순(종유석) 몇 개 — 발광 이끼/덩굴 없는 천장에
    for (i = 0; i < anchors.length && dripSpots.length < 12; i++) {
      ax2 = anchors[i]
      if (ax2.r < 3.8 || ax2.dy < 8) continue
      if (!isAirId(blockIdAt(level, ax2.x, ax2.y - 1, ax2.z))) continue
      if (padInWedge(ax2.ang, PAD_DOME.corridorHalf) && ax2.dy - 2 < 7.5) continue
      hsh = ihash(ax2.x * 7 + 61, ax2.dy * 3 + 17, ax2.z * 11 + 43)
      if (hsh > 0.10) continue
      setBlock(level, ax2.x, ax2.y - 1, ax2.z, 'minecraft:pointed_dripstone[vertical_direction=down,thickness=tip]')
      dripSpots.push([ax2.x, ax2.z])
      st.drip++; st.blocks++
    }
    // (b) 큰 방울잎 big_dripleaf (이끼/진흙 바닥)
    for (dx = -10; dx <= 10; dx++) {
      for (dz = -10; dz <= 10; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r < 7.0 || r > 9.8) continue
        if (padInCorridor(dx, dz)) continue
        if (st.dripleaf >= 5) continue
        x = px + dx; z = pz + dz
        id = padBaseId(blockIdAt(level, x, baseY, z))
        if (id !== 'minecraft:moss_block' && id !== 'minecraft:mud') continue
        if (!isAirId(blockIdAt(level, x, baseY + 1, z)) || !isAirId(blockIdAt(level, x, baseY + 2, z))) continue
        hsh = ihash(dx * 13 + 5, 9, dz * 7 + 19)
        if (hsh > 0.10) continue
        ang = padAzDeg(dx, dz)
        if (Math.abs(dx) > Math.abs(dz)) fdir = (dx > 0) ? 'east' : 'west'
        else fdir = (dz > 0) ? 'south' : 'north'
        setBlock(level, x, baseY + 1, z, 'minecraft:big_dripleaf_stem')
        setBlock(level, x, baseY + 2, z, 'minecraft:big_dripleaf[facing=' + fdir + ']')
        st.dripleaf++; st.blocks += 2
      }
    }
    // (c) 꽃·풀·이끼 카펫·덩굴 낀 진달래 (바닥)
    for (dx = -10; dx <= 10; dx++) {
      for (dz = -10; dz <= 10; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r < 5.6 || r > 10.2) continue
        x = px + dx; z = pz + dz
        id = padBaseId(blockIdAt(level, x, baseY, z))
        if (!padIsFloorId(id)) continue
        if (!isAirId(blockIdAt(level, x, baseY + 1, z))) continue
        hsh = ihash(dx * 3 + 71, 13, dz * 5 + 37)
        if (hsh > 0.13) continue
        hh = ihash(dx * 7 + 3, 23, dz * 11 + 5)
        if (hh < 0.16) id = 'minecraft:allium'
        else if (hh < 0.30) id = 'minecraft:blue_orchid'
        else if (hh < 0.44) id = 'minecraft:lily_of_the_valley'
        else if (hh < 0.56) id = 'minecraft:pink_petals'
        else if (hh < 0.70) id = 'minecraft:short_grass'
        else if (hh < 0.82) id = 'minecraft:fern'
        else if (hh < 0.94) id = 'minecraft:moss_carpet'
        else id = (r > 8.2 && !padInCorridor(dx, dz)) ? 'minecraft:flowering_azalea' : 'minecraft:short_grass'
        setBlock(level, x, baseY + 1, z, id)
        st.flowers++; st.blocks++
      }
    }
    // (d) 보라 양초 낱개 (석재 바닥 · 통로 밖)
    for (dx = -9; dx <= 9; dx++) {
      for (dz = -9; dz <= 9; dz++) {
        if (st.candles >= 12) continue
        r = Math.sqrt(dx * dx + dz * dz)
        if (r < 5.0 || r > 8.4) continue
        if (padInCorridor(dx, dz)) continue
        x = px + dx; z = pz + dz
        id = padBaseId(blockIdAt(level, x, baseY, z))
        if (id !== 'minecraft:deepslate_tiles' && id !== 'minecraft:cracked_deepslate_tiles' && id !== 'minecraft:polished_blackstone') continue
        if (!isAirId(blockIdAt(level, x, baseY + 1, z))) continue
        hsh = ihash(dx * 17 + 3, 19, dz * 13 + 7)
        if (hsh > 0.035) continue
        if (setBlock(level, x, baseY + 1, z, 'minecraft:purple_candle[lit=true]')) { st.candles++; st.blocks++ }
      }
    }
    // (e) 낮은 석등 — 입구 양옆 6곳
    for (k = 0; k < PAD_DOME.openAngles.length; k++) {
      oa = PAD_DOME.openAngles[k]
      for (sg = -1; sg <= 1; sg += 2) {
        ra = oa + sg * 31
        rad = ra * Math.PI / 180
        lr = 9.3
        lx = Math.round(px + Math.cos(rad) * lr)
        lz = Math.round(pz + Math.sin(rad) * lr)
        dx = lx - px; dz = lz - pz
        if (!isAirId(blockIdAt(level, lx, baseY + 1, lz)) || !isAirId(blockIdAt(level, lx, baseY + 2, lz))) continue
        if (!padIsFloorId(blockIdAt(level, lx, baseY, lz))) continue
        setBlock(level, lx, baseY + 1, lz, 'minecraft:chiseled_deepslate')
        setBlock(level, lx, baseY + 2, lz, 'minecraft:soul_lantern')
        st.lanterns += 2; st.blocks += 2
      }
    }
    // (f) 물 위 수련잎 — 반경 12 안에 물이 있으면
    for (dx = -12; dx <= 12; dx++) {
      for (dz = -12; dz <= 12; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r > 12) continue
        x = px + dx; z = pz + dz
        id = blockIdAt(level, x, baseY, z)
        if (id !== 'minecraft:water') continue
        if (!isAirId(blockIdAt(level, x, baseY + 1, z))) continue
        if (ihash(dx * 5 + 3, 29, dz * 7 + 11) > 0.5) continue
        setBlock(level, x, baseY + 1, z, 'minecraft:lily_pad')
        st.lily++; st.blocks++
      }
    }
    // (g) 바깥 외곽 이끼·풀 — 자연 지면 위 공기 칸에만 (바깥 나무는 건드리지 않는다)
    for (dx = -12; dx <= 12; dx++) {
      for (dz = -12; dz <= 12; dz++) {
        r = Math.sqrt(dx * dx + dz * dz)
        if (r <= 10.2 || r > 11.4) continue
        x = px + dx; z = pz + dz
        id = blockIdAt(level, x, baseY + 1, z)
        if (id && !isAirId(id)) continue
        var gid = padBaseId(blockIdAt(level, x, baseY, z))
        if (gid !== 'minecraft:grass_block' && gid !== 'minecraft:moss_block' && gid !== 'minecraft:mud' && gid !== 'minecraft:podzol' && gid !== 'minecraft:rooted_dirt') continue
        if (ihash(dx * 11 + 7, 31, dz * 3 + 17) > 0.30) continue
        hh = ihash(dx * 5 + 13, 37, dz * 7 + 19)
        if (hh < 0.35) id = 'minecraft:moss_carpet'
        else if (hh < 0.65) id = 'minecraft:short_grass'
        else if (hh < 0.85) id = 'minecraft:fern'
        else id = 'minecraft:pink_petals'
        setBlock(level, x, baseY + 1, z, id)
        st.blocks++
      }
    }
    return st
  }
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
    // 2026-12-29 v2 업그레이드 — 기존 제단 높이가 저장돼 있으면 그 baseY 를 그대로 재사용 (제단 높이 튐 방지)
    // 2026-12-30 v16 — 저장된 제단 xy 가 지금 자리와 같을 때만 재사용한다(보스 입구 이동 뒤 옛 자리 높이를 끌고 오지 않게).
    var savedY = 0, savedX = 0, savedZ = 0
    try { savedY = Number(server.persistentData.getInt('rrpg_boss_void_pad_y')) } catch (ePy0) { savedY = 0 }
    try { savedX = Number(server.persistentData.getInt('rrpg_boss_void_pad_x')) } catch (ePx0) { savedX = 0 }
    try { savedZ = Number(server.persistentData.getInt('rrpg_boss_void_pad_z')) } catch (ePz0) { savedZ = 0 }
    var baseY = 0
    if (savedY > 0 && savedY < 200 && savedX === px && savedZ === pz) {
      baseY = savedY
    } else {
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
      baseY = solidY
      if (waterY > baseY) baseY = waterY
      if (!(baseY > 0)) baseY = AY
    }
    buildPadDome(level, px, baseY, pz, ps)
    try { server.persistentData.putString(B.padKey, '1') } catch (ePk) {}
    try { server.persistentData.putInt('rrpg_boss_void_pad_y', baseY) } catch (ePy) {}
    try { server.persistentData.putInt('rrpg_boss_void_pad_x', px) } catch (ePx) {}
    try { server.persistentData.putInt('rrpg_boss_void_pad_z', pz) } catch (ePz) {}
    PAD_READY = true
    safe('pad_log', function () { console.info(TAG + ' 입구 뿌리·덩굴 돔 신전 v3 생성 완료 — ' + PAD_DIM + ' (' + px + ',' + baseY + ',' + pz + ') · 블록 ' + PAD_DOME_STAT.blocks + ' · 정리 ' + PAD_DOME_STAT.cleared + ' · 줄기 ' + PAD_DOME_STAT.strands + '가닥 · 껍질 ' + PAD_DOME_STAT.shell + ' · 덩굴 ' + PAD_DOME_STAT.vines + ' · 포자꽃 ' + PAD_DOME_STAT.spores + ' · 클러스터 ' + PAD_DOME_STAT.clusters + ' · 석순 ' + PAD_DOME_STAT.drip + ' · 양초 ' + PAD_DOME_STAT.candles + ' · 랜턴 ' + PAD_DOME_STAT.lanterns) })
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
    // 2027-01-01 RRPG 방어 개편 — 난이도별 RRPG 방어력(쉬움 8 · 보통 12 · 어려움 18)을 ARMOR_TOUGHNESS 에 넣고
    //   바닐라 ARMOR 는 0으로 막는다. 실제 경감은 RpgGearStats_Server 의 Pre(LOWEST) 훅(def/(def+50)).
    var vDiffDef = S.diffOf((FIGHT && FIGHT.diff) || S.defaultDiff())
    var vArmor = Number(vDiffDef.armor)
    if (!(vArmor > 0)) vArmor = Number(B.armor) || 0
    setAttrBase(ent, 'ARMOR', 0)
    setAttrBase(ent, 'ARMOR_TOUGHNESS', vArmor)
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
      // RRPG 방어력 — 난이도별 값(ARMOR_TOUGHNESS base) 유지 + 바닐라 ARMOR base 0 고정
      var vDiffDef2 = S.diffOf((FIGHT && FIGHT.diff) || S.defaultDiff())
      var vArmor2 = Number(vDiffDef2.armor)
      if (!(vArmor2 > 0)) vArmor2 = Number(B.armor) || 0
      var curArm = 0
      var mi = attrInst(ent, 'ARMOR_TOUGHNESS')
      if (mi) curArm = Number(typeof mi.getBaseValue === 'function' ? mi.getBaseValue() : mi.getValue())
      if (Math.abs(curArm - vArmor2) > 0.05) setAttrBase(ent, 'ARMOR_TOUGHNESS', vArmor2)
      var curVanArm = 0
      var miVan = attrInst(ent, 'ARMOR')
      if (miVan) curVanArm = Number(miVan.getBaseValue ? miVan.getBaseValue() : miVan.getValue())
      if (Math.abs(curVanArm) > 0.05) setAttrBase(ent, 'ARMOR', 0)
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
    var dmgMult = Number(def.dmgMult)
    if (!(dmgMult > 0)) dmgMult = 1
    var hpMax = Math.round(Number(def.hp) * hpScale)
    // 최종 공격력 = 난이도 기본 ATK × 난이도 피해 배율(dmgMult) × 파티 공격력 배율(atkMult) — "한 번만" 곱한 값 하나를
    //   ATTACK_DAMAGE 속성에 넣는다. 원작 BOMD 패턴(가시 · 가시 파도 · 포자탄 직격/폭발 · 꽃잎 칼날 · 가시 반사)은
    //   전부 이 ATTACK_DAMAGE 속성값(Spikes.damageEntity · SporeBallProjectile.entityHit/doExplosion ·
    //   PetalBladeProjectile.entityHit · VoidBlossomSpikeTick · VoidBlossomCompoundHitbox.afterDamage)을 그대로 읽고,
    //   VB-2 · VB-3(vbMotionHit)도 FIGHT.atk(같은 값)만 읽는다 → 어느 패턴이든 배율은 정확히 1회.
    //   2027-01-01 이전에는 dmgMult 가 vbMotionHit 에서만 곱해져 원작 패턴에 쉬움 ×0.60 이 빠져 있었다(7.5 → 4.5).
    var atk = Math.round(Number(def.attack) * dmgMult * atkScale * 100) / 100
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
      ms50: false,
      origSeq: 0,
      marks: [],
      wipe: null,
      motion: null,
      motionCooldowns: { petal: 0, spore: 0 },
      motionCounts: { petal: 0, spore: 0, bloom: 0 },
      bloomMotion: null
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
  //  ※ 난이도 dmgMult · 파티 atkMult 는 startFight 에서 FIGHT.atk(= ATTACK_DAMAGE 속성)에 한 번만 합쳐 둔다.
  //    (예전 dmgScale() 함수는 호출자 0의 죽은 코드라 제거 — 남겨 두면 vbMotionHit 등에서 또 곱해 이중 곱셈이 된다)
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
  //  원본 BOMD 공격 상태(hitbox) 동기화 — 시각 연출은 raks_mobs 믹신이 실제 좌표 1:1 로 담당
  // ══════════════════════════════════════════════════════════════
  //  원본 BOMD 공격(가시 솟구침 · 가시 파도 7/14/21 · 포자탄 폭발 · 꽃잎 칼날)의 S2-C「코어 플라즈마」 사각 장판·착탄 충격파는
  //  raks_mobs 믹신(VoidBlossomFxHook · VoidBlossomIndicatorMixin · VoidBlossomClientSpikeHandlerMixin)이
  //  BOMD 가 실제로 브로드캐스트하는 바닥 + 십자 인디케이터 · 실제 가시 생성 좌표에서 1:1 로 그린다(원본 + 파티클 숨김 · 빛기둥 없음).
  //  → 서버 스크립트는 예측 위치 연출을 전혀 보내지 않고, hitbox 상태 기록(상태 표시용)만 남긴다.
  function readHitbox(boss) {
    if (!boss) return -1
    if (!RaksBridge) return -1
    try { return Number(RaksBridge.hitboxId(boss)) } catch (e) { return -1 }
  }
  function syncOriginalAttack(server, boss) {
    var id = readHitbox(boss)
    if (!(id >= 0)) return
    if (id === FIGHT.lastHitbox) return
    var prev = FIGHT.lastHitbox
    FIGHT.lastHitbox = id
    if (id === 1) FIGHT.origSeq++
    if (prev < 0 && id !== 0) {
      // 첫 감지 기록 (QA·상태용)
      if (FIGHT) { FIGHT.lastAttackAt = TICK; FIGHT.lastAttackState = id }
    } else if (FIGHT) {
      FIGHT.lastAttackAt = TICK
      FIGHT.lastAttackState = id
    }
  }

  // ══════════════════════════════════════════════════════════════
  //  2페 즉사기 「공허의 개화」 (WP-A 사각 격자 리비전 · 2026-12-30)
  //    · 시전 6초(120틱): 공허의 꽃 보스 완전 무적 (피해·상태이상·넉백 취소 + 20틱 쿨다운 안내)
  //    · 0틱: wipe_start 패킷 (사각 격자 6초 예고 + 정확히 6×6 사각 에메랄드 성소) + 흔들림
  //    · 120틱: wipe_blast 패킷 + 흔들림 + [성소 안 = 무피해 / 바깥 = 즉사(100000)] 판정 → wipe=null(무적 해제)
  //    · 전투 종료·승리·타임아웃·이탈 시 wipe_end + 무적 해제
  // ══════════════════════════════════════════════════════════════
  function wipeActive() {
    return !!(FIGHT && FIGHT.wipe && !FIGHT.wipe.hit)
  }
  function isVoidBlossomBoss(ent) {
    if (!ent) return false
    var isVb = hasTag(ent, B.tagBoss)
    if (!isVb && RaksBridge && typeof RaksBridge.isVoidBlossom === 'function') {
      try { isVb = !!RaksBridge.isVoidBlossom(ent) } catch (e0) { isVb = false }
    }
    return isVb
  }
  // 시전 중(0..119틱) 현재 전투 보스만 무적 — 폭발 판정 직후(hit=true)·wipe=null 이면 즉시 해제
  function isBossInvincible(ent) {
    if (!ent || !FIGHT || !FIGHT.wipe || FIGHT.wipe.hit) return false
    try { if (entityDimId(ent) !== DIM) return false } catch (e0) { return false }
    if (!isVoidBlossomBoss(ent)) return false
    try {
      if (FIGHT.boss === ent) return true
      if (FIGHT.key && entityKey(ent) === FIGHT.key) return true
    } catch (e1) {}
    return false
  }
  function wipeMsgTargets(ent, sourcePlayer) {
    if (sourcePlayer && isPlayerLike(sourcePlayer)) return [sourcePlayer]
    var srv = null
    try { srv = FIGHT ? (FIGHT.server || serverOfEnt(ent)) : serverOfEnt(ent) } catch (e0) { srv = null }
    if (!srv) return []
    var list = arenaPlayers(srv, 2)
    return list || []
  }
  // 피격 시도 안내 — §d[무적] 공허의 개화 시전 중! (20틱 쿨다운 · 액션바)
  function notifyWipeInvincible(ent, sourcePlayer) {
    if (!FIGHT || !FIGHT.wipe) return false
    var lastMsg = Number(FIGHT.wipe.lastMsgTick)
    if (!isFinite(lastMsg)) lastMsg = -999
    if (TICK - lastMsg < 20) return false
    FIGHT.wipe.lastMsgTick = TICK
    VB_WIPE_STAT.blockedHits++
    var list = wipeMsgTargets(ent, sourcePlayer)
    for (var i = 0; i < list.length; i++) actionBar(list[i], VB_WIPE_MSG)
    return true
  }
  // 성소 위치 — 아레나 중심 (0,-800) 기준 무작위 방향 · 반지름 13~27블록 · 정수 블록 좌표(6×6 경계가 블록 선에 맞음)
  //   모서리(±half)까지 벽(r=32)에서 3블록 안쪽(≤29)을 지켜야 한다.
  function wipeSafeSpot() {
    var half = VB_WIPE_SAFE_HALF
    var lim = A.r - VB_WIPE_WALL_MARGIN
    var lim2 = lim * lim
    var t, ang, rr, dx, dz, d, cx, cz
    for (t = 0; t < 96; t++) {
      ang = Math.random() * PI2
      rr = VB_WIPE_SAFE_R_MIN + Math.random() * (VB_WIPE_SAFE_R_MAX - VB_WIPE_SAFE_R_MIN)
      dx = Math.round(Math.cos(ang) * rr)
      dz = Math.round(Math.sin(ang) * rr)
      d = Math.sqrt(dx * dx + dz * dz)
      if (d < VB_WIPE_SAFE_R_MIN || d > VB_WIPE_SAFE_R_MAX) continue
      cx = Math.abs(dx) + half
      cz = Math.abs(dz) + half
      if (cx * cx + cz * cz > lim2) continue
      return { dx: dx, dz: dz }
    }
    return { dx: -15, dz: -5 }   // 검증된 고정 폴백 (반지름 15.8 · 모서리 19.7 ≤ 29)
  }
  // 사각 성소 판정 — |p.x-(AX+dx)| <= 3.0 && |p.z-(AZ+dz)| <= 3.0 (경계 포함 = 안전)
  function inWipeSafe(p, w) {
    if (!p || !w) return false
    var px = Number(p.x), pz = Number(p.z)
    if (!isFinite(px) || !isFinite(pz)) return false
    var sx = AX + Number(w.dx), sz = AZ + Number(w.dz)
    var half = Number(w.half)
    return Math.abs(px - sx) <= half + 1e-9 && Math.abs(pz - sz) <= half + 1e-9
  }
  function startVoidBloom(server) {
    if (!server || !FIGHT || FIGHT.phase !== 2) return false
    if (FIGHT.wipe) return false
    var spot = wipeSafeSpot()
    var w = {
      startTick: TICK, blastTick: TICK + VB_WIPE_DUR_TICKS, durMs: VB_WIPE_DUR_MS, blastMs: VB_WIPE_BLAST_MS,
      dx: spot.dx, dz: spot.dz, half: VB_WIPE_SAFE_HALF, arenaHalf: VB_WIPE_HALF,
      hit: false, blastSent: false, lastMsgTick: -999
    }
    FIGHT.wipe = w
    VB_WIPE_STAT.casts++
    VB_WIPE_STAT.lastSafe = { dx: spot.dx, dz: spot.dz }
    // 전용 모션 VB-1 「공허의 개화 충전」 — 보통·어려움만 이벤트 90(raks_bloom_coil 180틱) · 쉬움은 현행 그대로
    try {
      if (FIGHT.motion) { vbMotionStop(FIGHT.boss); FIGHT.motion = null }
      startBloomCoilMotion(server)
    } catch (eBc) { warnOnce('vb_bloom_coil', eBc) }
    var sx = AX + w.dx, sz = AZ + w.dz
    fxArena(server, {
      act: 'wipe_start', x: AX, y: FX_FLOOR_Y, z: AZ, half: VB_WIPE_HALF,
      safeX: sx, safeY: FX_FLOOR_Y, safeZ: sz, safeHalf: w.half,
      dx: w.dx, dz: w.dz, durMs: VB_WIPE_DUR_MS, blastMs: VB_WIPE_BLAST_MS
    }, 4)
    sendShake(server, 0.62, 420)
    playSoundAt(server, 'minecraft:block.beacon.activate', 0.85, 0.72, AX, AY + 4, AZ)
    safe('wipe_start_log', function () {
      console.info(TAG + ' 「공허의 개화」 시전 시작 — 6초(120틱) · 에메랄드 성소 (' + sx + ',' + sz + ') 6×6(반폭 ' + w.half + ') · 시전 중 보스 무적')
    })
    return true
  }
  function resolveVoidBloom(server) {
    if (!server || !FIGHT || !FIGHT.wipe) return false
    var w = FIGHT.wipe
    if (w.blastSent) return false
    w.blastSent = true
    w.hit = true
    VB_WIPE_STAT.blasts++
    var sx = AX + w.dx, sz = AZ + w.dz
    fxArena(server, {
      act: 'wipe_blast', x: AX, y: FX_FLOOR_Y, z: AZ, half: VB_WIPE_HALF,
      safeX: sx, safeY: FX_FLOOR_Y, safeZ: sz, safeHalf: w.half,
      dx: w.dx, dz: w.dz, durMs: VB_WIPE_BLAST_MS
    }, 4)
    sendShake(server, 1.4, 900)
    playSoundAt(server, 'minecraft:entity.warden.sonic_boom', 1.0, 0.9, AX, AY + 4, AZ)
    var list = arenaPlayers(server, 2)
    var kills = 0, saved = 0
    for (var i = 0; i < list.length; i++) {
      var p = list[i]
      if (!p || !alive(p) || isCreative(p)) continue
      if (inWipeSafe(p, w)) {
        saved++
        actionBar(p, '§a[성소] §f공허의 개화를 막아냈습니다!')
        continue
      }
      kills++
      damagePlayer(p, 100000, FIGHT ? FIGHT.boss : null)
      tell(p, '§c[공허의 개화] 성소 밖에서 공허의 개화에 휩쓸렸습니다.')
    }
    VB_WIPE_STAT.kills += kills
    VB_WIPE_STAT.saved += saved
    FIGHT.wipe = null   // 폭발 판정 직후 무적 해제
    safe('wipe_blast_log', function () {
      console.info(TAG + ' 「공허의 개화」 폭발 — 성소 생존 ' + saved + '명 · 즉사 ' + kills + '명 · 보스 무적 해제')
    })
    return true
  }
  // 전투 종료/승리/타임아웃/이탈 — 예고·성소 연출 중단(wipe_end) + 무적 해제
  function clearVoidBloom(server, reason) {
    if (!FIGHT || !FIGHT.wipe) return false
    FIGHT.wipe = null
    VB_WIPE_STAT.cleared++
    VB_WIPE_STAT.lastReason = String(reason || '')
    var srv = server || FIGHT.server
    if (srv) fxArena(srv, { act: 'wipe_end', reason: String(reason || '') }, 4)
    return true
  }

  // ══════════════════════════════════════════════════════════════
  //  페이즈 · 회복 차단(유지)
  // ══════════════════════════════════════════════════════════════
  function enterPhase2(server) {
    if (!FIGHT || FIGHT.phase === 2) return
    FIGHT.phase = 2
    fxArena(server, { act: 'phase', phase: 2, title: B.name, sub: '2페이즈', color: S.COLORS.phase2 }, 6)
    sendShake(server, 0.85, 460)
    // 보스 주변 폭발 연출 (황금/보라) — 빛기둥 없음
    fxVbCircle(server, AX, AZ, 6.5, 700, 0)
    fxVbImpact(server, AX, AZ, 7.5, 0, 700)
    playSoundAt(server, 'minecraft:entity.wither.spawn', 0.8, 1.55, AX, AY + 4, AZ)
    // 2페이즈 진입과 동시에 「공허의 개화」 1회 시전 (6초 · 120틱 · 시전 중 보스 무적)
    startVoidBloom(server)
    safe('phase2_log', function () { console.info(TAG + ' 2페이즈 진입 — 원본 패턴 강화 구간 · 「공허의 개화」 시전 시작') })
  }
  function checkMilestones(server, ratio) {
    if (!FIGHT) return
    if (!FIGHT.ms50 && ratio <= 0.50) {
      FIGHT.ms50 = true
      enterPhase2(server)
    }
  }
  function scanHealBlocks(server, boss) {
    var level = server.getLevel(DIM)
    if (!level) return 0
    return scanHealColumns(level, boss)
  }

  // ══════════════════════════════════════════════════════════════
  //  퇴장 포탈 잠금 · 복귀
  // ══════════════════════════════════════════════════════════════
  function exitPortalLocked() {
    return !!FIGHT
  }
  function exitPortalDeny(p) {
    if (!p) return
    actionBar(p, '§c[퇴장 포탈] §f공허의 꽃을 처치하면 퇴장 포탈이 열립니다!')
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
  // ── /rrpg보스 나가기 지원 (RpgBossSpore_Server_v1.js 명령 트리 → S.srv.inArena / leaveFromCommand) ──
  //   공허의 꽃 아레나(kubejs:rrpg_boss · (0,64,-800) 전투 r32) 안이면 입장했던 자리(없으면 입구 제단)로 즉시 복귀.
  function inArena(p) {
    if (!p) return false
    if (entityDimId(p) !== DIM) return false
    return S.inArena(p.x, p.z, 8)
  }
  function leaveFromCommand(server, p) {
    if (!server || !p) return false
    if (entityDimId(p) !== DIM) return false
    var ok = tpBack(server, p)
    if (!ok) {
      tell(p, '§c[공허의 꽃] 입장했던 자리로 복귀하지 못했습니다.')
      return false
    }
    unwatchUi(p)
    try { p.sendData(CH_UI, { act: 'close' }) } catch (eLc) {}
    refreshParticipants(server)
    actionBar(p, '§b[공허의 꽃] §f입장했던 자리로 복귀했습니다.')
    return true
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
    // ⏳ 2027-01-01 (추가 22번) — 남은 재정비 쿨타임을 ms·초로 발송 (서버 틱 기준 · 창을 닫았다 다시 열거나 재접속해도 실제 남은 값)
    var cdMs = (TICK < COOLDOWN_UNTIL) ? Math.max(0, (COOLDOWN_UNTIL - TICK) * 50) : 0
    var cd = cdMs > 0 ? Math.max(1, Math.ceil(cdMs / 1000)) : 0
    return {
      bossKey: 'void_blossom', bossName: B.name, bossSub: '공허의 꽃 동굴',
      levelReq: Number(def.levelReq), levelReqBase: B.level,
      diff: dk, diffName: def.name, fee: 0,
      myLevel: myLevelOf(p), partySize: group.length,
      locked: FIGHT ? 1 : 0, lockMine: (FIGHT && isParticipant(p)) ? 1 : 0, lockOwner: '',
      lockRemain: lockRemain, lockRemainTxt: S.fmtTime(lockRemain),
      cooldown: cd, cooldownMs: cdMs, cooldownTotalMs: Math.max(0, Number(B.cooldownTicks) || 0) * 50,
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
    cleanupVoidMotion(f)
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
    // 승리 연출 — 황금/보라 사각 장판 + 충격파 (빛기둥 없음)
    fxVbCircle(server, bx, bz, 8.0, 800, 0)
    fxVbImpact(server, bx, bz, 9.0, 0, 900)
    fxVbImpact(server, bx, bz, 6.0, 180, 800)
    playSoundAt(server, 'minecraft:entity.ender_dragon.death', 0.75, 1.25, bx, by + 2, bz)
    cleanupArenaFightState(server)
    removeBossbar(server)
    var keys = []
    for (i = 0; i < winners.length; i++) keys.push(uuidStr(winners[i]) || nameOf(winners[i]))
    if (keys.length > 0) RETURN_QUEUE.push({ atTick: TICK + 80, keys: keys })
    clearVoidBloom(server, 'victory')
    FIGHT = null
    syncExitPortalVisual(server, false)
    COOLDOWN_UNTIL = TICK + B.cooldownTicks
    LAST_END = { reason: 'victory', tick: TICK, at: Date.now() }
    safe('victory_log', function () { console.info(TAG + ' 승리 — 보상 지급 ' + winners.length + '명 · 첫 처치 ' + isFirst) })
  }
  function endFight(server, reason) {
    var f = FIGHT
    if (!f) return
    cleanupVoidMotion(f)
    clearVoidBloom(server, reason)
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
  //  전용 모션 3종 (2026-12-31) — 보통·어려움 전용 · 쉬움(easy)은 0% 발동(현행 보존)
  //   VB-1 공허의 개화 충전(raks_bloom_coil 180틱) — 2페 전멸기(WP-A) 연출만 교체 · 판정 120틱·무적·성소 36칸 그대로
  //   VB-2 꽃잎 앞강타(raks_petal_slam 64틱)  — 3×5 = 15칸 · 판정 29틱 · ATK ×1.0 + 넉백
  //   VB-3 포자 난사 반동(raks_spore_recoil 80틱) — 4곳 × 3×3 = 36칸 · 발사 20/32/44/56 · 착탄 40/52/64/76 · ATK ×0.9
  //   · 모션 재생 = VoidBlossomMotionBridge.play(boss, 90/91/92) → Level.broadcastEntityEvent → 클라 GeckoLib 새 클립.
  //   · 원작 BOMD 공격(hitbox 1..6)과 겹치지 않게 hitbox 0(유휴)일 때만 시작. 판정 셀은 서버가 직접 계산(floor(x),floor(z)).
  //   · 예고·착탄 타일 = 같은 패턴 통짜 1장(2026-12-31) — VB-2 3×5 · VB-3 3×3 ×4곳 을 fxVbRect / fxVbRectImpact 1장씩으로 띄운다(판정 셀은 그대로 1블록=1셀).
  //   · 사운드 = bosses_of_mass_destruction:* 원본 사운드 이벤트만(합성음 0).
  //   · 종료 틱에 반드시 원작 stopAttackByte(6) 를 브로드캐스트해 idle 로 복귀시킨다.
  //   · 2026-12-31 난이도별 발동 시간 단축 — 쉬움 ×1.00(현행 유지) · 보통 ×0.85(−15%) · 어려움 ×0.72(−28%) :
  //     VB-2·VB-3 쿨타임 · 전투 시작 유예(100틱) · 유휴 틱당 발동 확률(0.20 → 보통 0.24 · 어려움 0.28)만 단축.
  //     모션 클립 길이·예고→착탄 틱(VB-2 29틱 = 1,450ms · VB-3 40/52/64/76틱 · VB-1 120틱)은 클라 키프레임 1:1 싱크라 무변경.
  // ══════════════════════════════════════════════════════════════
  var VM = S.MOTION
  var VB_MOTION_KEYS = ['petal', 'spore']
  var VB_MOTION_CHANCE = 0.20
  var VB_MOTION_CHANCE_BY_DIFF = { easy: 0.20, normal: 0.24, hard: 0.28 }
  var VB_MOTION_GRACE = 100
  function vbMotionChanceOf(diff) {
    var c = Number(VB_MOTION_CHANCE_BY_DIFF[diff])
    return (c > 0) ? c : VB_MOTION_CHANCE
  }
  var VB_BRIDGE_TRIED = false
  var VB_BRIDGE = null
  function voidMotionBridge() {
    if (VB_BRIDGE_TRIED) return VB_BRIDGE
    VB_BRIDGE_TRIED = true
    try { VB_BRIDGE = Java.loadClass('com.raks.mobs.compat.VoidBlossomMotionBridge') } catch (e0) { VB_BRIDGE = null }
    return VB_BRIDGE
  }
  function vbMotionPlay(boss, eventId) {
    var bk = voidMotionBridge()
    if (!bk || !boss) return false
    try { return !!bk.play(boss, eventId) } catch (e) { warnOnce('vb_motion_play', e); return false }
  }
  function vbMotionStop(boss) {
    var bk = voidMotionBridge()
    if (!bk || !boss) return false
    try { return !!bk.stop(boss) } catch (e) { warnOnce('vb_motion_stop', e); return false }
  }
  function vbMotionAim(boss, motionId, fireTick, yawDeg, pitchDeg) {
    var bk = voidMotionBridge()
    if (!bk || !boss) return false
    try { return !!bk.aim(boss, motionId, fireTick, yawDeg, pitchDeg) } catch (e) { warnOnce('vb_motion_aim', e); return false }
  }
  function vbMotionCfg(f) {
    if (!f) return null
    var def = S.diffOf(f.diff)
    return def ? def.motions : null
  }
  function vbMotionCooldownOf(f, key) {
    var cfg = vbMotionCfg(f)
    if (!cfg || !cfg[key]) return 0
    var ratio = 1
    try { ratio = Number(f.boss.getHealth()) / Number(f.hpMax) } catch (e) { ratio = 1 }
    if (!isFinite(ratio)) ratio = 1
    var v = Number((ratio <= 0.5) ? cfg[key].rageCooldownTicks : cfg[key].cooldownTicks)
    if (!(v > 0)) return 0
    // 난이도별 발동 시간 배율 (2026-12-31) — 쉬움 그대로 · 보통 ×0.85 · 어려움 ×0.72 · 최소 하한 60틱
    //   VB-2 240/180 → 보통 204/153 · 어려움 130/101 · VB-3 280/220 → 보통 238/187 · 어려움 158/130 (틱)
    return S.scalePatternTicks(f.diff, v)
  }
  function vbMotionHit(server, f, p, mult, kbx, kbz, kbStr) {
    if (!p || !alive(p) || isCreative(p)) return false
    // f.atk 에는 이미 난이도 dmgMult 와 파티 atkMult 가 한 번씩 들어 있다(startFight · RpgBossPartyScale) —
    //   여기서 dmgMult 를 또 곱하면 커스텀 모션만 이중 곱셈이 된다(2027-01-01 제거). mult 는 VB-2 ×1.0 · VB-3 ×0.9 뿐.
    var amt = Number(f.atk) * Number(mult || 1)
    var hit = damagePlayer(p, amt, f ? f.boss : null)
    if (hit && kbStr > 0) { try { p.push(kbx * kbStr, 0.35, kbz * kbStr) } catch (e) {} }
    return hit
  }
  function vbSound(server, id, vol, pitch, x, y, z) {
    playSoundAt(server, 'bosses_of_mass_destruction:' + id, vol, pitch, x, y, z)
  }
  function vbCellKey(ix, iz) { return ix + ',' + iz }
  function vbSquareCells(ix, iz) {
    var out = []
    var dx, dz
    for (dx = -1; dx <= 1; dx++) {
      for (dz = -1; dz <= 1; dz++) out.push({ ix: ix + dx, iz: iz + dz })
    }
    return out
  }
  function vbPetalCells(ix, iz, ax, az) {
    var out = []
    var px = -az, pz = ax
    var k, l
    for (k = 1; k <= VM.petalDepth; k++) {
      for (l = -1; l <= 1; l++) out.push({ ix: ix + ax * k + px * l, iz: iz + az * k + pz * l })
    }
    return out
  }
  function vbPlayersInCells(server, cells) {
    var out = []
    var map = {}
    var i
    for (i = 0; i < cells.length; i++) map[vbCellKey(cells[i].ix, cells[i].iz)] = true
    var list = arenaPlayers(server, 2)
    for (i = 0; i < list.length; i++) {
      var p = list[i]
      if (!p || !alive(p) || isCreative(p)) continue
      if (map[vbCellKey(Math.floor(Number(p.x)), Math.floor(Number(p.z)))]) out.push(p)
    }
    return out
  }
  // ── VB-1 공허의 개화 충전 — 2페 WP-A 시전 시작 때 원작 blossom(9) 대신 이벤트 90 을 보낸다(보통·어려움만) ──
  function startBloomCoilMotion(server) {
    if (!server || !FIGHT) return false
    var cfg = vbMotionCfg(FIGHT)
    if (!cfg || !cfg.bloomCoil) return false
    var boss = FIGHT.boss
    if (!vbMotionPlay(boss, 90)) return false
    FIGHT.bloomMotion = { startTick: TICK, until: TICK + VM.bloomCoilDuration }
    if (!FIGHT.motionCounts) FIGHT.motionCounts = { petal: 0, spore: 0, bloom: 0 }
    FIGHT.motionCounts.bloom = Number(FIGHT.motionCounts.bloom || 0) + 1
    return true
  }
  function tickBloomCoilMotion(server, f) {
    if (!f || !f.bloomMotion) return
    if (TICK - f.bloomMotion.startTick >= VM.bloomCoilDuration) {
      vbMotionStop(f.boss)
      f.bloomMotion = null
    }
  }
  function cleanupVoidMotion(f) {
    if (!f) return
    try {
      if (f.motion) vbMotionStop(f.boss)
      if (f.bloomMotion) vbMotionStop(f.boss)
    } catch (e) {}
    f.motion = null
    f.bloomMotion = null
  }
  // ── VB-2 · VB-3 발동 판정 ──
  function tryStartVoidMotion(server, f) {
    if (!f || f.motion) return false
    var cfg = vbMotionCfg(f)
    if (!cfg || !cfg.petal || !cfg.spore) return false
    if (!cfg.petal.enabled && !cfg.spore.enabled) return false
    if (f.wipe && !f.wipe.hit) return false
    if (TICK - f.startTick < S.scalePatternTicks(f.diff, VB_MOTION_GRACE)) return false
    var boss = f.boss
    if (!boss) return false
    if (readHitbox(boss) !== 0) return false
    var tgt = null
    try { tgt = boss.getTarget() } catch (e0) { tgt = null }
    if (!tgt || !alive(tgt) || entityDimId(tgt) !== DIM) return false
    var d = Math.sqrt(dist2(boss.x, boss.z, tgt.x, tgt.z))
    var cds = f.motionCooldowns
    if (!cds) { cds = { petal: 0, spore: 0 }; f.motionCooldowns = cds }
    var cand = []
    if (cfg.petal.enabled && TICK >= Number(cds.petal || 0) && d <= VM.petalRange) cand.push('petal')
    if (cfg.spore.enabled && TICK >= Number(cds.spore || 0)) cand.push('spore')
    if (cand.length === 0) return false
    if (Math.random() > vbMotionChanceOf(f.diff)) return false
    var pick = cand[Math.floor(Math.random() * cand.length)]
    return startVoidMotion(server, f, pick, tgt)
  }
  function startVoidMotion(server, f, key, tgt) {
    if (!server || !f || !f.boss) return false
    var boss = f.boss
    var m = { key: key, startTick: TICK, hitSet: {}, data: {} }
    var data = m.data
    var i, cells, c, list
    if (key === 'petal') {
      var bx = Number(boss.x), bz = Number(boss.z)
      var dx = Number(tgt.x) - bx, dz = Number(tgt.z) - bz
      var ax, az
      if (Math.abs(dx) >= Math.abs(dz)) { ax = dx >= 0 ? 1 : -1; az = 0 } else { ax = 0; az = dz >= 0 ? 1 : -1 }
      var ix = Math.floor(bx), iz = Math.floor(bz)
      cells = vbPetalCells(ix, iz, ax, az)
      data.ax = ax
      data.az = az
      data.cells = cells
      data.cx = bx
      data.cz = bz
      // 통짜 3×5 사각 중심·반폭 (칸 합집합 ix+ax*k ± l · k=1..5 · l=-1..1 과 정확히 같은 경계)
      data.rx = ix + ax * 3 + 0.5
      data.rz = iz + az * 3 + 0.5
      data.rw = ax !== 0 ? 2.5 : 1.5
      data.rd = az !== 0 ? 2.5 : 1.5
      if (!vbMotionPlay(boss, 91)) return false
    } else if (key === 'spore') {
      var pls = arenaPlayers(server, 2)
      var used = {}
      var squares = []
      var noise = [0, 5, -5, 3]
      for (i = 0; i < VM.sporeSquares; i++) {
        var tx, tz
        if (i < pls.length && pls[i] && alive(pls[i])) {
          var v = velOf(pls[i])
          tx = Number(pls[i].x) + v.x * 8
          tz = Number(pls[i].z) + v.z * 8
        } else if (pls.length > 0 && pls[0]) {
          var ang = (i * 1.9 + noise[i] * 0.11) + Math.random() * 0.8
          var rr = 8 + (i * 5 + noise[i]) % 12
          tx = Number(pls[0].x) + Math.cos(ang) * rr
          tz = Number(pls[0].z) + Math.sin(ang) * rr
        } else {
          tx = AX; tz = AZ
        }
        var cix = Math.floor(tx), ciz = Math.floor(tz)
        var key2 = vbCellKey(cix, ciz)
        if (used[key2]) { cix += 3; key2 = vbCellKey(cix, ciz) }
        used[key2] = true
        squares.push({ ix: cix, iz: ciz, cells: vbSquareCells(cix, ciz) })
      }
      data.squares = squares
      if (!vbMotionPlay(boss, 92)) return false
    } else {
      return false
    }
    f.motion = m
    var cd = vbMotionCooldownOf(f, key)
    f.motionCooldowns[key] = TICK + cd
    if (!f.motionCounts) f.motionCounts = { petal: 0, spore: 0, bloom: 0 }
    f.motionCounts[key] = Number(f.motionCounts[key] || 0) + 1
    // 0틱 예고 — 같은 패턴 통짜 1장 (VB-2 3×5 · VB-3 3×3 ×4곳) — 1×1 타일 15/36장 → 통짜 1/4장
    if (key === 'petal') {
      fxVbRect(server, data.rx, data.rz, data.rw, data.rd, VM.petalHitTick * 50, 0)
    } else {
      var sqr = data.squares
      for (i = 0; i < sqr.length; i++) {
        fxVbRect(server, sqr[i].ix + 0.5, sqr[i].iz + 0.5, 1.5, 1.5, VM.sporeImpactTicks[i] * 50, 0)
      }
    }
    tickVoidMotion(server, f)
    return true
  }
  function tickVoidMotion(server, f) {
    if (!f || !f.motion) return
    var boss = f.boss
    if (!boss) { f.motion = null; return }
    var m = f.motion
    var t = TICK - m.startTick
    var data = m.data
    var i, p, list, cells, c, sq
    if (m.key === 'petal') {
      if (t === 0) vbSound(server, 'void_blossom_burrow', 1.0, 1.0, data.cx, AY + 4, data.cz)
      if (t === 18) vbSound(server, 'spike_wave_indicator', 0.7, 1.0, data.cx, AY + 4, data.cz)
      if (t === 24) vbSound(server, 'void_blossom_fall', 1.0, 1.0, data.cx, AY + 4, data.cz)
      if (t === 29) {
        vbSound(server, 'void_blossom_spike', 1.0, 1.0, data.cx, AY + 4, data.cz)
        vbSound(server, 'spike', 0.9, 1.0, data.cx, AY + 2, data.cz)
        cells = data.cells
        fxVbRectImpact(server, data.rx, data.rz, data.rw, data.rd, 0, 520)
        list = vbPlayersInCells(server, cells)
        for (i = 0; i < list.length; i++) {
          p = list[i]
          var kx = Number(p.x) - data.cx, kz = Number(p.z) - data.cz
          var kl = Math.sqrt(kx * kx + kz * kz)
          if (kl < 0.05) { kx = data.ax; kz = data.az } else { kx /= kl; kz /= kl }
          vbMotionHit(server, f, p, 1.0, kx, kz, 0.9)
        }
        sendShake(server, 0.5, 260)
      }
      if (t === 30) vbSound(server, 'spike', 0.7, 1.1, data.cx, AY + 2, data.cz)
      if (t === 44) vbSound(server, 'void_blossom_burrow', 0.8, 1.0, data.cx, AY + 4, data.cz)
      if (t >= VM.petalDuration - 1) { vbMotionStop(boss); f.motion = null }
      return
    }
    if (m.key === 'spore') {
      sq = data.squares
      for (i = 0; i < sq.length; i++) {
        var fireT = VM.sporeFireTicks[i], hitT = VM.sporeImpactTicks[i]
        var sx = sq[i].ix + 0.5, sz = sq[i].iz + 0.5
        if (t === fireT) {
          vbSound(server, 'comet_shoot', 0.9, 1.0, AX, AY + 8, AZ)
          var fdx = sx - Number(boss.x), fdz = sz - Number(boss.z)
          var horiz = Math.sqrt(fdx * fdx + fdz * fdz)
          var eyeY = Number(boss.y) + 8.8
          var yawDeg = Math.atan2(-fdx, fdz) * 180.0 / Math.PI
          var pitchDeg = Math.atan2(eyeY - (AY + 1), Math.max(0.01, horiz)) * 180.0 / Math.PI
          vbMotionAim(boss, 2, fireT, yawDeg, pitchDeg)
        }
        if (t === hitT) {
          vbSound(server, 'spore_impact', 0.9, 1.0, sx, AY + 2, sz)
          cells = sq[i].cells
          fxVbRectImpact(server, sx, sz, 1.5, 1.5, 0, 480)
          list = vbPlayersInCells(server, cells)
          for (var k = 0; k < list.length; k++) {
            p = list[k]
            var kx2 = Number(p.x) - sx, kz2 = Number(p.z) - sz
            var kl2 = Math.sqrt(kx2 * kx2 + kz2 * kz2)
            if (kl2 < 0.05) { kx2 = 0; kz2 = 1 } else { kx2 /= kl2; kz2 /= kl2 }
            vbMotionHit(server, f, p, 0.9, kx2, kz2, 0.8)
          }
        }
      }
      if (t === 0) vbSound(server, 'spore_prepare', 1.0, 1.0, AX, AY + 8, AZ)
      if (t === 60) vbSound(server, 'void_blossom_burrow', 0.8, 1.0, AX, AY + 4, AZ)
      if (t >= VM.sporeDuration - 1) { vbMotionStop(boss); f.motion = null }
      return
    }
    vbMotionStop(boss)
    f.motion = null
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
    // 「공허의 개화」 — 120틱(6초)째 폭발 판정 + 보스 무적 해제
    if (FIGHT.wipe && !FIGHT.wipe.blastSent) {
      if (TICK - FIGHT.wipe.startTick >= VB_WIPE_DUR_TICKS) {
        resolveVoidBloom(server)
        if (!FIGHT) return
      }
    }
    if (TICK % 2 === 0) scanHealBlocks(server, boss)
    syncOriginalAttack(server, boss)
    // 전용 모션 3종 (보통·어려움 전용 · 쉬움은 발동 0)
    try { tickBloomCoilMotion(server, FIGHT) } catch (eBm) { warnOnce('vb_bloom_motion', eBm) }
    if (!FIGHT) return
    try { tickVoidMotion(server, FIGHT) } catch (eVm) { warnOnce('vb_motion_tick', eVm) }
    if (!FIGHT) return
    try { tryStartVoidMotion(server, FIGHT) } catch (eVm2) { warnOnce('vb_motion_start', eVm2) }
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
      var nowMs = Date.now()
      // 2026-12-29 형락님 "멀리갔다와도 창이안떠" — 다른 차원으로 나가거나 죽으면 잠금을 즉시 해제한다.
      if (entityDimId(p) !== PAD_DIM) {
        PAD_DWELL[u] = 0
        try { delete PORTAL_LOCK[u] } catch (ePl0) {}
        continue
      }
      if (!alive(p)) {
        PAD_DWELL[u] = 0
        try { delete PORTAL_LOCK[u] } catch (ePl1) {}
        continue
      }
      var lk = PORTAL_LOCK[u]
      // 제단에서 멀리(반경 +40블록 밖) 벗어나도 잠금을 즉시 해제한다 — 예전에는 continue 로 빠져 잠금이 풀리지 않았다
      if (dist2(p.x, p.z, ps.x, ps.z) > (ps.r + 40) * (ps.r + 40)) {
        PAD_DWELL[u] = 0
        try { delete PORTAL_LOCK[u] } catch (ePl2) {}
        continue
      }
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
    out.push('§7치료 차단 누적 — LivingHealEvent 취소 ' + HEAL_STAT.cancelled + '회 · 꽃봉오리/덩굴 제거 ' + HEAL_STAT.blocksRemoved + '블록')
    var ps = S.padSpot()
    out.push('§7입구 제단 ' + PAD_DIM + ' (' + ps.x + ',' + ps.z + ') ' + (PAD_READY ? '§a준비됨' : '§c미준비'))
    if (FIGHT) {
      var hp = 0, hb = -1
      try { hp = Number(FIGHT.boss.getHealth()) } catch (e0) {}
      try { hb = readHitbox(FIGHT.boss) } catch (e1) {}
      var sec = Math.round((TICK - FIGHT.startTick) / 20)
      var leftSec = Math.max(0, Math.ceil((FIGHT.deadlineTick - TICK) / 20))
      out.push('§f전투 중 §7— ' + B.name + ' Lv.' + B.level + ' · ' + (FIGHT.phase === 2 ? '§c2페이즈' : '§d1페이즈') + ' §f[' + FIGHT.diffName + '] HP ' + Math.ceil(hp) + '/' + FIGHT.hpMax + ' §7· ATK ' + FIGHT.atk + ' · 경과 ' + sec + '초 / 남은 ' + S.fmtTime(leftSec))
      out.push('§7파티 ' + FIGHT.partySize + '명 — HP ×' + FIGHT.hpMult + ' · ATK ×' + FIGHT.atkMult + ' · 참가자 ' + (FIGHT.participantNames ? FIGHT.participantNames.join(', ') : ''))
      out.push('§7원본 공격 hitbox ' + hb + ' · 마지막 상태 ' + (FIGHT.lastAttackState === undefined ? '-' : FIGHT.lastAttackState) + ' (' + (FIGHT.lastAttackAt === undefined ? '-' : (TICK - FIGHT.lastAttackAt) + '틱 전') + ')')
      if (FIGHT.wipe) {
        var w = FIGHT.wipe
        var wLeft = Math.max(0, Math.ceil((w.startTick + VB_WIPE_DUR_TICKS - TICK) / 20))
        out.push('§d공허의 개화 §7— 시전 중 · 남은 ' + wLeft + '초 · 성소 (' + (AX + w.dx) + ',' + (AZ + w.dz) + ') 6×6(반폭 ' + w.half + ') · 보스 무적 ' + (isBossInvincible(FIGHT.boss) ? '§cON' : '§aOFF'))
      } else {
        out.push('§7공허의 개화 — 대기 (시전 누적 ' + VB_WIPE_STAT.casts + ' · 폭발 ' + VB_WIPE_STAT.blasts + ' · 생존 ' + VB_WIPE_STAT.saved + ' · 즉사 ' + VB_WIPE_STAT.kills + ' · 무적 차단 ' + VB_WIPE_STAT.blockedHits + ')')
      }
      out.push('§7퇴장 포탈: ' + (exitPortalLocked() ? '§c잠김' : '§a열림'))
    } else {
      out.push('§7전투 없음' + (TICK < COOLDOWN_UNTIL ? ' · 재정비 ' + Math.max(1, Math.ceil((COOLDOWN_UNTIL - TICK) / 20)) + '초 남음' : ' · 입장 가능'))
      out.push('§7공허의 개화 — 대기 (시전 누적 ' + VB_WIPE_STAT.casts + ' · 폭발 ' + VB_WIPE_STAT.blasts + ' · 생존 ' + VB_WIPE_STAT.saved + ' · 즉사 ' + VB_WIPE_STAT.kills + ' · 무적 차단 ' + VB_WIPE_STAT.blockedHits + ')')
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

  // ── 「공허의 개화」 시전 중(6초 · 120틱) 보스 완전 무적 ────────────────────────
  //   NeoForge 1.21.1 실제 이벤트: LivingIncomingDamageEvent(취소) · LivingDamageEvent$Pre(setNewDamage(0)) ·
  //   MobEffectEvent$Applicable(Result.DO_NOT_APPLY) · LivingKnockBackEvent(취소). 피해 시도가 들어올 때만 20틱 쿨다운 안내.
  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingIncomingDamageEvent', function (event) {
      var block = false
      try {
        var ent = null
        try { ent = event.getEntity() } catch (e0) { ent = event.entity }
        if (!ent || !isBossInvincible(ent)) return
        block = true
        try { if (typeof event.setAmount === 'function') event.setAmount(0) } catch (e1) {}
        var attacker = null
        try {
          var src = event.getSource()
          if (src) { var ae = src.getEntity(); if (ae && isPlayerLike(ae)) attacker = ae }
        } catch (e2) {}
        notifyWipeInvincible(ent, attacker)
      } catch (e3) { warnOnce('wipe_invincible_incoming', e3) }
      if (block) { try { event.setCanceled(true) } catch (e4) {} }
    })
  } catch (eRegVb1) { console.error(TAG + ' LivingIncomingDamageEvent 등록 실패: ' + eRegVb1) }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingDamageEvent$Pre', function (event) {
      try {
        var ent = null
        try { ent = event.getEntity() } catch (e0) { ent = event.entity }
        if (!ent || !isBossInvincible(ent)) return
        try { if (typeof event.setNewDamage === 'function') event.setNewDamage(0) } catch (e1) {}
        try { if (typeof event.setAmount === 'function') event.setAmount(0) } catch (e2) {}
        try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (e3) {}
      } catch (e4) { warnOnce('wipe_invincible_damage', e4) }
    })
  } catch (eRegVb2) { console.error(TAG + ' LivingDamageEvent$Pre 등록 실패: ' + eRegVb2) }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.MobEffectEvent$Applicable', function (event) {
      var block = false
      try {
        var ent = null
        try { ent = event.getEntity() } catch (e0) { ent = event.entity }
        if (!ent || !isBossInvincible(ent)) return
        block = true
        try {
          var resCls = loadClass('net.neoforged.neoforge.event.entity.living.MobEffectEvent$Applicable$Result')
          if (resCls && typeof event.setResult === 'function') event.setResult(resCls.DO_NOT_APPLY)
        } catch (e1) {}
        try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (e2) {}
        var srcP = null
        try { var es = event.getEffectSource(); if (es && isPlayerLike(es)) srcP = es } catch (e3) {}
        notifyWipeInvincible(ent, srcP)
      } catch (e4) { warnOnce('wipe_invincible_effect', e4) }
      if (block) { try { if (typeof event.setCanceled === 'function') event.setCanceled(true) } catch (e5) {} }
    })
  } catch (eRegVb3) { console.error(TAG + ' MobEffectEvent$Applicable 등록 실패: ' + eRegVb3) }

  try {
    NativeEvents.onEvent('net.neoforged.neoforge.event.entity.living.LivingKnockBackEvent', function (event) {
      var block = false
      try {
        var ent = null
        try { ent = event.getEntity() } catch (e0) { ent = event.entity }
        if (!ent || !isBossInvincible(ent)) return
        block = true
        try { if (typeof event.setStrength === 'function') event.setStrength(0) } catch (e1) {}
        try { if (typeof event.setRatioX === 'function') event.setRatioX(0) } catch (e2) {}
        try { if (typeof event.setRatioZ === 'function') event.setRatioZ(0) } catch (e3) {}
        notifyWipeInvincible(ent, null)
      } catch (e4) { warnOnce('wipe_invincible_kb', e4) }
      if (block) { try { event.setCanceled(true) } catch (e5) {} }
    })
  } catch (eRegVb4) { console.error(TAG + ' LivingKnockBackEvent 등록 실패: ' + eRegVb4) }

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
        // 초고속 가드: 이 핸들러 대상은 포자탄·경험치 구슬(비-Mob) 뿐 — Mob·플레이어는 즉시 종료
        if (isMobEntity(ent)) return
        var lv = null
        try { lv = event.level } catch (e2) {}
        if (!lv) { try { lv = ent.level } catch (e3) {} }
        if (levelDimId(lv) !== DIM) return
        if (isPlayerLike(ent)) return
        var tid = entityTypeIdOf(ent)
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

  // OP 입장 공용 경로 — /rrpg보스 입장 식물 [쉬움|보통|어려움] (RpgBossSpore_Server_v1.js 명령 트리 → S.srv.enterFromCommand) 이
  //   tryEnter('op') 경로를 타도록 한 곳에 둔다. 재사용 대기 0 · 성공 안내 문구 유지.
  function enterFromCommand(ctx, server, p, diffId) {
    if (!server || !p) return 0
    var dk = S.normDiff(diffId || DEFAULT_DIFF)
    var t = '§a[공허의 꽃] 「공허의 꽃 정원」(' + S.diffOf(dk).name + ')으로 이동했습니다.'
    var pl = null
    COOLDOWN_UNTIL = 0
    tryEnter(server, p, 'op', dk)
    try { pl = ctx.source.player } catch (e0) { pl = null }
    if (!pl) { try { pl = ctx.source.getPlayer() } catch (e1) { pl = null } }
    if (pl) { tell(pl, t); return 1 }
    try { ctx.source.sendSuccess(Text.of(t), false); return 1 } catch (e2) {}
    try { ctx.source.sendSystemMessage(Text.of(t)); return 1 } catch (e3) {}
    tell(p, t)
    return 1
  }

  // ── QA · 다른 스크립트용 다리 ─────────────────────────────────
  var API = {
    tickNow: function () { return TICK },
    state: function () { return FIGHT },
    cooldownUntil: function () { return COOLDOWN_UNTIL },
    cooldownRemainMs: function () { return (TICK < COOLDOWN_UNTIL) ? Math.max(0, (COOLDOWN_UNTIL - TICK) * 50) : 0 },
    arenaStat: function () { return ARENA_STAT },
    lastEnd: function () { return LAST_END },
    healStat: function () { return HEAL_STAT },
    marks: function () { return FIGHT ? FIGHT.marks : [] },
    arenaCenter: function () { return { x: AX, y: AY, z: AZ, r: A.r } },
    padCenter: function () { return S.padSpot() },
    padDomeStat: function () { return PAD_DOME_STAT },
    padDomeCfg: function () { return PAD_DOME },
    portalExitMargin: function () { return PORTAL_EXIT_MARGIN },
    ensureArena: ensureArena,
    ensurePad: ensurePad,
    isArenaBuilt: isArenaBuilt,
    buildArena: function (server) { return buildArena(server) },
    spawnBoss: spawnBoss,
    startFight: startFight,
    applyBossData: applyBossData,
    ensureBossStats: ensureBossStats,
    tryEnter: tryEnter,
    enterFromCommand: enterFromCommand,
    inArena: inArena,
    leaveFromCommand: leaveFromCommand,
    tryExitPortal: tryExitPortal,
    exitPortalLocked: exitPortalLocked,
    setExitPortalVisual: setExitPortalVisual,
    finishVictory: finishVictory,
    endFight: endFight,
    cleanupAll: cleanupAll,
    tickFight: tickFight,
    checkMilestones: checkMilestones,
    enterPhase2: enterPhase2,
    scanHealColumns: scanHealColumns,
    syncOriginalAttack: syncOriginalAttack,
    rollRewards: rollRewards,
    statusText: statusText,
    spawnBossAt: function (server, diffId) {
      var b = spawnBoss(server, diffId)
      if (b) startFight(server, b, diffId || DEFAULT_DIFF)
      return b
    },
    tasks: function () { return TASKS },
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
    BOSSBAR_ID: BOSSBAR_ID,
    // 「공허의 개화」 QA·상태 다리
    wipeActive: wipeActive,
    wipeConfig: function () {
      return {
        arenaHalf: VB_WIPE_HALF, safeHalf: VB_WIPE_SAFE_HALF, durTicks: VB_WIPE_DUR_TICKS, durMs: VB_WIPE_DUR_MS,
        blastMs: VB_WIPE_BLAST_MS, safeRMin: VB_WIPE_SAFE_R_MIN, safeRMax: VB_WIPE_SAFE_R_MAX, wallMargin: VB_WIPE_WALL_MARGIN,
        msg: VB_WIPE_MSG
      }
    },
    wipeStat: function () { return VB_WIPE_STAT },
    wipeSafeSpot: wipeSafeSpot,
    inWipeSafe: inWipeSafe,
    startVoidBloom: startVoidBloom,
    resolveVoidBloom: resolveVoidBloom,
    clearVoidBloom: clearVoidBloom,
    isBossInvincible: isBossInvincible,
    // 전용 모션 3종 QA·상태 다리
    tryStartVoidMotion: tryStartVoidMotion,
    startVoidMotion: startVoidMotion,
    tickVoidMotion: tickVoidMotion,
    startBloomCoilMotion: startBloomCoilMotion,
    cleanupVoidMotion: cleanupVoidMotion,
    vbPetalCells: vbPetalCells,
    vbSquareCells: vbSquareCells,
    vbMotionCfg: vbMotionCfg,
    vbMotionCooldownOf: vbMotionCooldownOf,
    vbMotionChanceOf: vbMotionChanceOf,
    VB_MOTION_GRACE: VB_MOTION_GRACE,
    VB_MOTION_CHANCE: VB_MOTION_CHANCE,
    VB_MOTION_CHANCE_BY_DIFF: VB_MOTION_CHANCE_BY_DIFF
  }
  // P.padTicks 은 제거 — enterTicks 는 S.PAD.enterTicks 를 직접 읽는다.
  try { S.srv = API } catch (eApi) { warnOnce('api', eApi) }

  console.info(TAG + ' 로드 완료 — bosses_of_mass_destruction:void_blossom(Lv.' + B.level + ') · ' + DIM + ' 아레나(' + AX + ',' + AY + ',' + AZ + ' · r' + A.r + ') · 입구 제단 ' + PAD_DIM + ' → Lv.' + B.level + ' 보스전 · 회복 패턴 차단 유지 · 원본 공격 S2-C 사각 장판/충격파는 raks_mobs 믹신이 실제 좌표 1:1 로 그림(빛기둥 없음)')
})()
