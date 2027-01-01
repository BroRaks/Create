// kubejs/server_scripts/Codex_Server_v1.js
// 📖 도감 수집 기록 서버 (v1 · 2026-12-24)
//
//   필요: kubejs/startup_scripts/Codex_Shared_v1.js (global.CodexCore — 도감 목록·키)
//
// ── 무엇을 하나 ────────────────────────────────────────────────────
//   · 플레이어가 도감 항목을 처음 얻은 날을 persistentData 'raks_codex_v1' 에 기록한다.
//       { "<entryKey>": <처음 얻은 시각 ms> }  JSON 문자열
//       entryKey: 아이템 'i:<itemId>' · 몬스터 'm:z<구역>:<엔티티Id>' ·
//                 던전 'd:boss_spore' / 'd:poi:<poiId>' · 사냥터 'h:<poiId>' · 보스 'b:<엔티티Id>'
//                 몬스터 도감 'md:<엔티티Id>' (첫 처치 시각)
//   · 2026-12-30 몬스터 도감 — 처치 수를 persistentData 'raks_monsterdex_v1' 에 따로 저장한다.
//       { "md:<엔티티Id>": <처치 수> }  JSON 문자열 (기존 raks_codex_v1 형식·기존 키는 그대로)
//       처치는 maps().bestiary[엔티티Id] O(1) 조회만 한다 — 목록 순회·문자열 누적 없음.
//       'codex:sync' 에 kills 필드로 함께 내려 준다(기존 rec 필드 그대로).
//   · 기록 시점
//       1) 1초(20틱)마다 인벤토리(41칸: 핫바·가방·방어구·보조손)를 훑어 도감 품목이 있으면 기록
//       2) 낚시 기록(persistentData 'fishing_records_v1' — Fishing_Server_v1.js)을 그대로 읽어
//          이미 잡은 물고기를 어물 도감에 합친다 (낚시 기록은 읽기만 한다 · 덮어쓰지 않음)
//       3) RRPG 몬스터 처치(EntityEvents.death) → 몬스터 / 보스 기록
//       4) RRPG 차원 위치(1초마다) → 사냥터(구역) / 보스 던전(kubejs:rrpg_boss) 기록
//   · 클라이언트와는 'codex:sync' (서버 → 클라: rec JSON) · 'codex:req' (클라 → 서버: 요청) 로 통신한다.
//   · 2027-01-02 2번 기능 — 도감 달성률 마일스톤 보상 (생활 도감 · RRPG 도감 각각 25% / 50% / 75% / 100%)
//       달성 시 원(RaksWallet 입금) + 칭호(50% [도감 탐구자] · 100% [완전 도감 마스터])를 자동 1회 지급.
//       지급 완료 기록: persistentData 'raks_codex_ms_v1' = { "life:25": <시각 ms>, "rrpg:100": … } (중복 지급 0)
//       체크 시점: 새 항목 해금(틱) · 몬스터/보스 처치 · 로그인 · 도감 열기(codex:req, 기존 달성자 1회 보정)
//       칭호는 ProfileShared.TitleApi(Profile_Server_v18 이 채움) 로 정의 추가 + profile_unlocked 해금.
//   · 새 단축키·새 명령어 없음. 수집 데이터는 새 키에만 쓰고 기존 낚시·상점 기록은 건드리지 않는다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지.
(function () {
  var CC = (typeof global !== 'undefined' && global) ? global.CodexCore : null
  if (!CC) {
    console.error('[도감] kubejs/startup_scripts/Codex_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[도감] '
  var KEY = CC.REC_KEY || 'raks_codex_v1'
  var KILLS_KEY = 'raks_monsterdex_v1'
  var MS_KEY = CC.MS_KEY || 'raks_codex_ms_v1'
  var FISH_KEY = 'fishing_records_v1'
  var SIDE_IDS = ['life', 'rrpg']
  // 도감 달성률 마일스톤 보상 (2027-01-02 · 2번 기능) — Codex_Shared_v1.js MILESTONES 와 같은 값(없으면 내장 기본표)
  var MS_FALLBACK = [
    { pct: 25, money: 50000, title: '' },
    { pct: 50, money: 150000, title: '도감 탐구자' },
    { pct: 75, money: 350000, title: '' },
    { pct: 100, money: 1000000, title: '완전 도감 마스터' }
  ]
  // 실제 /프로필 칭호 정의 — 50% [도감 탐구자] 민트 2색 · 100% [완전 도감 마스터] 골드 2색 반짝임
  var MS_TITLE_DEFS = [
    { name: '도감 탐구자', color: 'emerald', color2: 'mint', desc: '도감 달성률 50% 마일스톤 보상' },
    { name: '완전 도감 마스터', color: 'gold', color2: 'champagne', desc: '도감 달성률 100% 마일스톤 보상' }
  ]
  var CH_SYNC = 'codex:sync'
  var CH_REQ = 'codex:req'
  var DIM_RRPG = CC.DIM_RRPG || 'kubejs:rrpg'
  var DIM_RRPG_BOSS = CC.DIM_RRPG_BOSS || 'kubejs:rrpg_boss'

  var MAPS = null
  function maps() {
    if (!MAPS) {
      MAPS = {
        item: CC.itemKeyMap(),
        fish: CC.fishBaseMap(),
        monster: CC.monsterKeySet(),
        bestiary: CC.bestiaryKeyMap()
      }
    }
    return MAPS
  }

  var PLAYERS = {}
  var tickN = 0
  var warned = {}

  function warnOnce(k, e) {
    if (warned[k]) return
    warned[k] = true
    try { console.error(TAG + k + ': ' + e) } catch (e0) {}
  }
  function nowMs() {
    try { return Date.now() } catch (e) { return 0 }
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return undefined }
  }

  // ── 플레이어 · 차원 ────────────────────────────────────────────
  function isPlayerLike(x) {
    if (!x || typeof x === 'boolean') return false
    try { if (x.player === true) return true } catch (e) {}
    try { if (x.inventory) return true } catch (e2) {}
    try { if (typeof x.isPlayer === 'function' && x.isPlayer()) return true } catch (e3) {}
    return false
  }
  function uuidOf(p) {
    var u = ''
    try { u = String(p.uuid || '') } catch (e0) {}
    if (!u) { try { u = String(p.getUUID() || '') } catch (e1) {} }
    if (!u) { try { u = String(p.username || p.name || '') } catch (e2) {} }
    return u
  }
  function levelDimId(level) {
    if (!level) return ''
    try {
      var d = level.dimension
      if (d) {
        var r = (typeof d === 'function') ? d() : d
        var loc = (r && typeof r.location === 'function') ? r.location() : r
        var s = String(loc || '')
        if (s && s !== 'undefined') return s
      }
    } catch (e1) {}
    return ''
  }
  function entityDimId(ent) {
    if (!ent) return ''
    var d = ''
    try { d = levelDimId(ent.level) } catch (e1) {}
    if (!d) { try { d = levelDimId(ent.getLevel()) } catch (e2) {} }
    return d
  }
  function entityTypeId(ent) {
    var raw = ''
    try { raw = String(ent.type) } catch (e0) {}
    if (!raw || raw.indexOf(':') < 0) { try { raw = String(ent.getType().kjs$getId()) } catch (e1) {} }
    if (!raw || raw.indexOf(':') < 0) { try { raw = String(ent.getType().location()) } catch (e2) {} }
    return raw
  }
  function attackerOf(event) {
    var src = null
    try { src = event.source } catch (e0) {}
    if (!src) return null
    try { var w0 = src.player; if (isPlayerLike(w0)) return w0 } catch (e1) {}
    try { var w1 = src.getPlayer(); if (isPlayerLike(w1)) return w1 } catch (e2) {}
    try {
      var c = src.getEntity()
      if (c && isPlayerLike(c)) return c
      if (c && typeof c.getOwner === 'function') {
        var ow = c.getOwner()
        if (ow && isPlayerLike(ow)) return ow
      }
    } catch (e3) {}
    try { var d = src.getDirectEntity(); if (d && isPlayerLike(d)) return d } catch (e4) {}
    return null
  }
  function zoneAt(x, z) {
    var RW = global.RRPGWorld
    if (!RW || typeof RW.starterZoneOf !== 'function') return 0
    try { return Number(RW.starterZoneOf(Number(x) || 0, Number(z) || 0)) || 0 } catch (e) { return 0 }
  }
  function starterIsland() {
    var RW = global.RRPGWorld
    try { if (RW && RW.STARTER_ID) return String(RW.STARTER_ID) } catch (e) {}
    return 'starter'
  }
  function inRrpgDim(dim) { return dim === DIM_RRPG || dim === DIM_RRPG_BOSS }

  // ── 기록 읽기 / 쓰기 ────────────────────────────────────────────
  function readJson(p, key) {
    var txt = ''
    try { if (p && p.persistentData) txt = String(p.persistentData.getString(key) || '') } catch (e1) { txt = '' }
    if (!txt) return {}
    try {
      var d = JSON.parse(txt)
      if (d && typeof d === 'object' && !(d instanceof Array)) return d
    } catch (e2) {}
    return {}
  }
  function saveRec(p, st) {
    if (!st || !st.dirty) return
    try {
      p.persistentData.putString(KEY, JSON.stringify(st.rec))
      st.dirty = false
    } catch (e1) { warnOnce('save', e1) }
  }
  function readKills(p) {
    var raw = readJson(p, KILLS_KEY)
    var out = {}
    for (var k in raw) {
      if (!raw.hasOwnProperty(k)) continue
      var n = Number(raw[k]) || 0
      if (n > 0) out[String(k)] = Math.floor(n)
    }
    return out
  }
  function saveKills(p, st) {
    if (!st || !st.killsDirty) return
    try {
      p.persistentData.putString(KILLS_KEY, JSON.stringify(st.kills))
      st.killsDirty = false
    } catch (e2) { warnOnce('save_kills', e2) }
  }
  function readMs(p) {
    var raw = readJson(p, MS_KEY)
    var out = {}
    for (var k in raw) {
      if (!raw.hasOwnProperty(k)) continue
      var v = Number(raw[k]) || 0
      if (v > 0) out[String(k)] = v
    }
    return out
  }
  function saveMs(p, st) {
    if (!st || !st.msDirty) return
    try {
      p.persistentData.putString(MS_KEY, JSON.stringify(st.ms))
      st.msDirty = false
    } catch (e3) { warnOnce('save_ms', e3) }
  }
  function stateOf(p) {
    var u = uuidOf(p)
    var st = PLAYERS[u]
    if (!st) {
      st = { rec: readJson(p, KEY), kills: readKills(p), ms: readMs(p), dirty: false, killsDirty: false, msDirty: false, needSync: true, lastSync: 0 }
      PLAYERS[u] = st
    }
    return st
  }
  function mark(st, key) {
    if (!key) return false
    if (st.rec[key] !== undefined && st.rec[key] !== null) {
      // 예전 합친 기록(-1)에 날짜가 생기면 날짜로 올린다
      if (Number(st.rec[key]) < 0) { st.rec[key] = nowMs(); st.dirty = true; st.needSync = true; return true }
      return false
    }
    st.rec[key] = nowMs()
    st.dirty = true
    st.needSync = true
    return true
  }

  // ── 도감 달성률 마일스톤 보상 (25% · 50% · 75% · 100% · 도감별 1회) ─────────
  function msList() {
    try { if (CC.MILESTONES && CC.MILESTONES.length > 0) return CC.MILESTONES } catch (eM) {}
    return MS_FALLBACK
  }
  function fmtNumS(n) {
    var s = String(Math.floor(Number(n) || 0))
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return out
  }
  function serverOf(p) {
    if (!p) return null
    try { if (p.server) return p.server } catch (e1) {}
    try { if (typeof p.getServer === 'function') return p.getServer() } catch (e2) {}
    return null
  }
  function walletObj() {
    try { return (typeof global !== 'undefined' && global) ? global['RaksWallet'] : null } catch (e) { return null }
  }
  // 원(돈) 입금 — 실제로 넣은 금액(0~amount)을 돌려준다.
  function depositMoney(p, amount) {
    var want = Math.floor(Number(amount) || 0)
    if (!(want > 0)) return 0
    try {
      var W = walletObj()
      var srv = serverOf(p)
      var u = uuidOf(p)
      if (!W || !srv || !u) return 0
      var res = W.deposit(srv, u, want)
      if (!res || !res.ok) return 0
      return Math.max(0, Math.min(want, Math.floor(Number(res.added) || 0)))
    } catch (e) { return 0 }
  }
  function readStrList(nbt, key) {
    var out = []
    if (!nbt) return out
    try {
      var raw = nbt.getList(key, 8)
      if (raw && typeof raw.size === 'function') {
        for (var i = 0; i < raw.size(); i++) out.push(String(raw.getString(i)))
      }
    } catch (e1) {}
    return out
  }
  function writeStrList(nbt, key, arr) {
    try { nbt.put(key, arr); return true } catch (e1) {}
    return false
  }
  function titleDefOf(name) {
    for (var i = 0; i < MS_TITLE_DEFS.length; i++) if (MS_TITLE_DEFS[i].name === name) return MS_TITLE_DEFS[i]
    return null
  }
  // 프로필 칭호 다리 — Profile_Server_v18.js 가 ProfileShared.TitleApi 에 채워 둔 함수들
  function titleApiOf() {
    try {
      var PS = (typeof global !== 'undefined' && global) ? global.ProfileShared : null
      if (PS && PS.TitleApi) return PS.TitleApi
    } catch (e0) {}
    return null
  }
  // 프로필 칭호 정의에 없으면 잠금(지급) 칭호로 추가한다 — TitleApi 가 있으면 캐시까지 정확히 처리
  function ensureMsTitleDefs(server) {
    if (!server) return false
    var API = titleApiOf()
    for (var i = 0; i < MS_TITLE_DEFS.length; i++) {
      var d = MS_TITLE_DEFS[i]
      if (API && typeof API.ensureDef === 'function') {
        try { API.ensureDef(server, d.name, d.color, d.color2, d.desc) } catch (e1) { warnOnce('ms_def', e1) }
        continue
      }
      // 폴백: TitleApi 가 없을 때만 persistentData 직접 (다음 접속 때 반영)
      try {
        var pd = server.persistentData
        var raw = readStrList(pd, 'profile_titles')
        var found = false
        for (var k = 0; k < raw.length; k++) if (String(raw[k]).split('|')[0] === d.name) found = true
        if (found) continue
        if (!raw.length) raw = ['없음|white|free|none|||0', '모험가|gold|free|none|||0', '건축가|aqua|locked|none|||0', '광부|gray|cond|mine_count@50|||0', '사냥꾼|red|cond|kill_count@10|||0']
        raw.push(d.name + '|' + d.color + '|locked|none||' + d.desc + '|0|' + d.color2)
        writeStrList(pd, 'profile_titles', raw)
      } catch (e2) { warnOnce('ms_def_direct', e2) }
    }
    return true
  }
  // 칭호 1회 지급 — 이미 보유면 false (중복 지급 0)
  function grantMsTitle(p, titleName) {
    if (!p || !titleName) return false
    var API = titleApiOf()
    if (API && typeof API.grant === 'function') {
      try { return !!API.grant(p, titleName, true) } catch (e1) { warnOnce('ms_grant', e1) }
    }
    try {
      var nbt = p.persistentData
      var arr = readStrList(nbt, 'profile_unlocked')
      for (var i = 0; i < arr.length; i++) if (arr[i] === titleName) return false
      arr.push(titleName)
      return writeStrList(nbt, 'profile_unlocked', arr)
    } catch (e2) { warnOnce('ms_grant_direct', e2); return false }
  }
  function recOwnsEntry(st, e) {
    if (!e || !e.key) return false
    var v = st.rec[e.key]
    if (v !== undefined && v !== null) return true
    if (e.cat === 'bestiary') return (Number(st.kills[e.key]) || 0) > 0
    return false
  }
  function sideStatsOf(st, side) {
    var cats = CC.catsOf(side)
    var own = 0
    var total = 0
    for (var i = 0; i < cats.length; i++) {
      var list = CC.entriesOf(cats[i].id)
      total += list.length
      for (var k = 0; k < list.length; k++) if (recOwnsEntry(st, list[k])) own++
    }
    return { own: own, total: total }
  }
  // 도감 해금 · 도감 열기 · 로그인 때마다 호출 — 달성했고 아직 기록 없는 단계만 1회 지급
  function checkMilestones(p, st) {
    if (!p || !st) return 0
    var list = msList()
    var granted = 0
    var chatLines = []
    for (var s = 0; s < SIDE_IDS.length; s++) {
      var side = SIDE_IDS[s]
      var stat = sideStatsOf(st, side)
      if (!(stat.total > 0)) continue
      for (var i = 0; i < list.length; i++) {
        var ms = list[i]
        var pct = Number(ms.pct) || 0
        if (!(pct > 0)) continue
        if (!(stat.own * 100 >= pct * stat.total)) continue
        var mk = side + ':' + pct
        if (st.ms[mk] !== undefined && st.ms[mk] !== null) continue
        // 1) 원 보상 — 실제로 다 못 넣으면 기록하지 않고 다음 기회에 다시 시도
        var money = Math.floor(Number(ms.money) || 0)
        if (money > 0) {
          var paid = depositMoney(p, money)
          if (paid < money) {
            warnOnce('ms_wallet', '지갑 입금 실패(' + paid + '/' + money + ') — ' + mk + ' 나중에 재시도')
            continue
          }
        }
        // 2) 칭호 (50% · 100% 단계만) — 이미 보유면 false
        var gotTitle = false
        if (ms.title) {
          ensureMsTitleDefs(serverOf(p))
          gotTitle = grantMsTitle(p, String(ms.title))
        }
        // 3) 지급 완료 기록 — 새 키 raks_codex_ms_v1 { "life:25": <시각 ms> }
        st.ms[mk] = nowMs()
        st.msDirty = true
        granted++
        var label = (CC.SIDES && CC.SIDES[side]) ? String(CC.SIDES[side].label) : side
        var rt = fmtNumS(money) + '원'
        if (ms.title) rt += gotTitle ? (' + 칭호 [' + String(ms.title) + ']') : ' (칭호 [' + String(ms.title) + '] 이미 보유)'
        chatLines.push(label + ' ' + pct + '% 마일스톤 달성! ' + rt + ' 지급')
      }
    }
    if (st.msDirty) saveMs(p, st)
    for (var c = 0; c < chatLines.length; c++) {
      var line = '[도감] ★ ' + chatLines[c]
      try { p.tell(Text.gold(line)) } catch (eT1) { try { p.tell(line) } catch (eT2) {} }
    }
    return granted
  }

  function invOf(p) {
    if (!p) return null
    try { var a = p.getInventory(); if (a) return a } catch (e1) {}
    try { var b = p.inventory; if (b) return b } catch (e2) {}
    return null
  }
  function invSize(inv) {
    if (!inv) return 0
    try { if (typeof inv.getContainerSize === 'function') return Number(inv.getContainerSize()) } catch (e1) {}
    try { if (inv.items && typeof inv.items.size === 'function') return Number(inv.items.size()) } catch (e2) {}
    try { if (typeof inv.getSlots === 'function') return Number(inv.getSlots()) } catch (e3) {}
    return 0
  }
  function scanInventory(p, st) {
    var inv = invOf(p)
    var size = invSize(inv)
    if (!inv || size <= 0) return false
    var map = maps().item
    var changed = false
    for (var i = 0; i < size; i++) {
      var stack = null
      try { stack = inv.getItem(i) } catch (e0) { stack = null }
      if (!stack) continue
      var empty = true
      try { empty = stack.isEmpty() } catch (e1) { empty = false }
      if (empty) continue
      var id = ''
      try { id = String(stack.id || '') } catch (e2) { id = '' }
      if (!id) { try { id = String(stack.getItem().kjs$getId()) } catch (e3) { id = '' } }
      if (!id || id.indexOf(':') < 0) continue
      var key = map[id]
      if (key && st.rec[key] === undefined) changed = mark(st, key) || changed
    }
    return changed
  }
  function mergeFish(p, st) {
    var fr = readJson(p, FISH_KEY)
    var fmap = maps().fish
    var changed = false
    for (var base in fr) {
      if (!fr.hasOwnProperty(base)) continue
      var key = fmap[String(base)]
      if (!key) continue
      if (st.rec[key] === undefined) {
        // 예전 낚시 기록에서 합친 것 — 처음 잡은 날은 기록에 없어 -1(이전 기록) 로 둔다
        st.rec[key] = -1
        st.dirty = true
        st.needSync = true
        changed = true
      }
    }
    return changed
  }

  // ── 서버 → 클라이언트 동기화 ───────────────────────────────────
  function sendSync(p, st) {
    if (!st) return false
    try {
      p.sendData(CH_SYNC, { rec: JSON.stringify(st.rec), kills: JSON.stringify(st.kills), ts: nowMs() })
      st.lastSync = nowMs()
      st.needSync = false
      return true
    } catch (e1) { warnOnce('send_sync', e1); return false }
  }
  function tickPlayer(p) {
    var st = stateOf(p)
    var changed = false
    if (scanInventory(p, st)) changed = true
    if (mergeFish(p, st)) changed = true
    // 지금 서 있는 RRPG 차원 위치 → 사냥터 / 보스 던전
    var dim = ''
    try { dim = levelDimId(p.level) } catch (eD) {}
    if (!dim) { try { dim = levelDimId(p.getLevel()) } catch (eD2) {} }
    if (dim === DIM_RRPG_BOSS) {
      if (mark(st, 'd:boss_spore')) changed = true
    } else if (dim === DIM_RRPG) {
      var z = zoneAt(p.x, p.z)
      if (z >= 1 && z <= 4) {
        var hk = CC.huntKeyForZone(z, starterIsland())
        if (hk && mark(st, hk)) changed = true
      }
    }
    var hadKills = st.killsDirty
    if (changed) saveRec(p, st)
    if (st.killsDirty) saveKills(p, st)
    // 도감을 새로 해금했거나 처치 수가 늘었을 때 — 마일스톤 달성 보상(원·칭호) 1회 지급
    if (changed || hadKills) { try { checkMilestones(p, st) } catch (eMs) { warnOnce('ms_tick', eMs) } }
    if (st.needSync && nowMs() - st.lastSync > 400) sendSync(p, st)
  }

  // ── 몬스터 · 보스 처치 ─────────────────────────────────────────
  function onEntityDeath(event) {
    var ent = null
    try { ent = event.entity } catch (e0) {}
    if (!ent) { try { ent = event.getEntity() } catch (e1) {} }
    if (!ent || isPlayerLike(ent)) return
    var killer = attackerOf(event)
    if (!killer) return
    var dim = entityDimId(ent)
    if (!inRrpgDim(dim)) return
    var id = entityTypeId(ent)
    var st = stateOf(killer)
    var changed = false
    // ── 몬스터 도감 — 처치 수 +1 (O(1) 해시 조회 · 표에 있는 실제 RRPG 몹·보스만) ──
    var bkey = maps().bestiary[id]
    if (bkey) {
      var prevK = Number(st.kills[bkey]) || 0
      st.kills[bkey] = prevK + 1
      st.killsDirty = true
      st.needSync = true
      if (prevK === 0) { if (mark(st, bkey)) changed = true }   // 첫 처치 시각 — 기존 raks_codex_v1 형식 그대로
    }
    var BS = global.RpgBossSpore
    var bossId = (BS && BS.BOSS && BS.BOSS.id) ? String(BS.BOSS.id) : 'raks_mobs:spore_lord'
    var isBoss = (id === bossId)
    if (!isBoss && BS && BS.BOSS && BS.BOSS.tagBoss) {
      try { if (typeof ent.getTags === 'function' && ent.getTags().contains(String(BS.BOSS.tagBoss))) isBoss = true } catch (eTag) {}
    }
    if (isBoss) {
      if (mark(st, 'b:' + bossId)) changed = true
      if (mark(st, 'd:boss_spore')) changed = true
    } else {
      var z = zoneAt(ent.x, ent.z)
      if (z >= 1 && z <= 4 && id) {
        var mk = 'm:z' + z + ':' + id
        var mset = maps().monster
        if (mset[mk] && mark(st, mk)) changed = true
      }
    }
    var hadKills2 = st.killsDirty
    if (st.killsDirty) saveKills(killer, st)
    if (changed) saveRec(killer, st)
    if (changed || hadKills2) { try { checkMilestones(killer, st) } catch (eMs2) { warnOnce('ms_death', eMs2) } }
  }

  // ── 이벤트 등록 ────────────────────────────────────────────────
  try {
    PlayerEvents.loggedIn(function (event) {
      safe('login', function () {
        var p = event.player
        if (!p) return
        var st = stateOf(p)
        scanInventory(p, st)
        mergeFish(p, st)
        saveRec(p, st)
        try { checkMilestones(p, st) } catch (eMsL) { warnOnce('ms_login', eMsL) }
        sendSync(p, st)
      })
    })
  } catch (eLogin) { console.error(TAG + ' PlayerEvents.loggedIn 등록 실패: ' + eLogin) }

  try {
    PlayerEvents.loggedOut(function (event) {
      safe('logout', function () {
        var p = event.player
        if (!p) return
        var u = uuidOf(p)
        var st = PLAYERS[u]
        if (st) { saveRec(p, st); saveKills(p, st); saveMs(p, st) }
        delete PLAYERS[u]
      })
    })
  } catch (eLogout) {}

  try {
    ServerEvents.tick(function (event) {
      tickN = tickN + 1
      if (tickN % 20 !== 0) return
      safe('tick', function () {
        var server = null
        try { server = event.server } catch (eS) {}
        if (!server) return
        var ps = null
        try { ps = server.players } catch (eP) { ps = null }
        if (!ps) return
        var n = 0
        try { n = (typeof ps.size === 'function') ? Number(ps.size()) : Number(ps.length || 0) } catch (eN) { n = 0 }
        for (var i = 0; i < n; i++) {
          var p = null
          try { p = (typeof ps.get === 'function') ? ps.get(i) : ps[i] } catch (eG) { p = null }
          if (!p) continue
          try { tickPlayer(p) } catch (eOne) { warnOnce('tick_player', eOne) }
        }
      })
    })
  } catch (eTick) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eTick) }

  try {
    EntityEvents.death(function (event) {
      safe('death', function () { onEntityDeath(event) })
    })
  } catch (eDeath) { console.error(TAG + ' EntityEvents.death 등록 실패: ' + eDeath) }

  try {
    NetworkEvents.dataReceived(CH_REQ, function (event) {
      safe('req', function () {
        var p = null
        try { p = event.player } catch (e0) {}
        if (!p || !isPlayerLike(p)) return
        var st = stateOf(p)
        scanInventory(p, st)
        mergeFish(p, st)
        saveRec(p, st)
        saveKills(p, st)
        // 도감 열기 시엔 1회 보정 체크 — 이미 달성했지만 아직 못 받은 마일스톤 보상 지급
        try { checkMilestones(p, st) } catch (eMsR) { warnOnce('ms_req', eMsR) }
        st.needSync = true
        sendSync(p, st)
      })
    })
  } catch (eReq) { console.error(TAG + ' NetworkEvents.dataReceived 등록 실패: ' + eReq) }

  console.info(TAG + '서버 v2 준비 완료 — 도감 수집 기록 · 생활/RRPG 차원 분리 · 몬스터 도감 처치 수 · 달성률 마일스톤 보상 25/50/75/100% (raks_codex_v1 · raks_monsterdex_v1 · raks_codex_ms_v1)')
})()
