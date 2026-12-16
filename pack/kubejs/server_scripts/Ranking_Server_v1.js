// kubejs/server_scripts/Ranking_Server_v1.js
// 필요: kubejs/startup_scripts/Ranking_Shared_v1.js (없으면 조용히 아무것도 하지 않습니다)
//
// 서버 랭킹판 — 다른 스크립트(Shop·Life·Profile·Forge)를 **고치지 않고 읽기만** 해서
// 5개 분야의 순위를 만들고, 서버 전체 기록을 world persistentData 에 캐시합니다.
//
//   1) 자산 왕     Create: Numismatics 계좌 잔액 + 보유 실물 코인(인벤토리·엔더상자·상자 속)
//   2) 최고 강화   보유·착용 장비의 fsys_enh 최고치, 역대 최고 기록 유지
//                  (아이템에 소유자 표시가 없어, 새 최고치는 60초 이상 계속 들고 있을 때만 기록)
//   3) 생활 마스터 Life_Shared 의 life_skills 문자열 → 6대 숙련 총합 (전부 Lv1 인 최소값은 표 제외)
//   4) 전투·사냥   Profile 의 stat_mob_kills 와 바닐라 mob_kills 통계 중 큰 값
//   5) 플레이 타임 바닐라 play_time(틱)
//
//   · 60초마다 접속자 전원을 다시 훑어 캐시를 갱신합니다.
//     오프라인은 마지막 기록을 유지하되, 계좌 잔액은 은행에서 다시 읽어 갱신하고
//     캐시에 없는 기존 계좌 보유자도 표에 올립니다(이름을 알 수 있을 때).
//   · /랭킹 을 치면 화면을 엽니다. 수집·새로고침에는 쿨다운이 있어 패킷을 쏟아도
//     전원 재수집이 반복되지 않습니다(최근 수집 결과 재사용).
//   · 은행을 못 읽으면 잔액을 0 으로 덮지 않고 마지막 값을 유지한 뒤 다시 시도합니다.
//   · 캐시는 world persistentData 의 'ranking_cache_v1' 한 줄짜리 문자열입니다.
(() => {
  var S = global.RankingShared
  if (!S) {
    console.error('[Ranking] kubejs/startup_scripts/Ranking_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }

  var CONFIG = {
    CACHE_KEY: 'ranking_cache_v1',
    SWEEP_TICKS: 1200,          // 60초
    MAX_AGE_DAYS: 120,          // 마지막 기록이 이보다 오래된 사람은 표에서 뺀다
    MAX_RECORDS: 400,           // 캐시 최대 인원
    OP_LEVEL: 2,
    COLLECT_TTL_MS: 5000,       // 전원 재수집 최소 간격 (그 안에서는 최근 결과 재사용)
    REFRESH_COOLDOWN_MS: 5000,  // 플레이어별 새로고침 쿨다운
    REQUEST_COOLDOWN_MS: 1000,  // 플레이어별 열기 요청 쿨다운
    BANK_RETRY_MS: 30000,       // 은행 연결 실패 시 재시도 간격
    FORGE_CONFIRM_MS: 60000     // 새 최고 강화를 기록하기까지 계속 들고 있어야 하는 시간
  }

  // 실물 코인 액면가 (Create: Numismatics 1.1.0 Coin 열거형, 단위 spur=원)
  var COIN_VALUES = {
    'numismatics:spur': 1,
    'numismatics:bevel': 8,
    'numismatics:sprocket': 16,
    'numismatics:cog': 64,
    'numismatics:crown': 512,
    'numismatics:sun': 4096
  }

  var McStats = null
  var McRL = null
  var McDataComponents = null
  var McCompoundTag = null
  try { McStats = Java.loadClass('net.minecraft.stats.Stats') } catch (e0) { console.error('[Ranking] Stats 로드 실패: ' + e0) }
  try { McRL = Java.loadClass('net.minecraft.resources.ResourceLocation') } catch (e1) { console.error('[Ranking] ResourceLocation 로드 실패: ' + e1) }
  try { McDataComponents = Java.loadClass('net.minecraft.core.component.DataComponents') } catch (e2) {}
  try { McCompoundTag = Java.loadClass('net.minecraft.nbt.CompoundTag') } catch (e3) {}

  var INV_FALLBACK = 41

  function safe(label, fn) {
    try { return fn() } catch (e) {
      console.error('[Ranking] ' + label + ': ' + e)
    }
    return undefined
  }

  function nbtStr(nbt, key, defVal) {
    try {
      var s = String(nbt.getString(key) || '')
      return s || (defVal === undefined ? '' : defVal)
    } catch (e) {}
    return (defVal === undefined ? '' : defVal)
  }

  function nbtInt(nbt, key) {
    try { return Math.floor(Number(nbt.getInt(key)) || 0) } catch (e) {}
    return 0
  }

  function uuidOf(p) {
    var s = ''
    try { s = String(p.uuid) } catch (e) { s = '' }
    return s
  }

  function playerName(p) {
    try { return String(p.username) } catch (e) {}
    try { return String(p.name) } catch (e2) {}
    return '?'
  }

  // 접속 중 플레이어의 GameProfile 이 가진 textures 프로퍼티(값/서명).
  //   정품 서버에서 로그인할 때 채워지는 값 — 오프라인(더미) 서버에는 없을 수 있다.
  function texturesOf(p) {
    try {
      var prof = null
      try { prof = p.getGameProfile() } catch (e1) { prof = null }
      if (!prof) return null
      var props = null
      try { props = prof.getProperties() } catch (e2) { props = null }
      if (!props) return null
      var col = null
      try { col = props.get('textures') } catch (e3) { col = null }
      if (!col) return null
      var it = null
      try { it = col.iterator() } catch (e4) { it = null }
      if (!it) return null
      if (!it.hasNext()) return null
      var pr = it.next()
      if (!pr) return null
      var v = ''
      try { v = String(pr.value() || '') } catch (e5) { v = '' }
      if (!v) return null
      var s = ''
      try {
        var sg = pr.signature()
        if (sg !== null && sg !== undefined) s = String(sg)
      } catch (e6) { s = '' }
      return { v: v, s: s }
    } catch (eAll) {
      return null
    }
  }

  function onlinePlayers(server) {
    var out = []
    if (!server) return out
    var list = null
    try { list = server.players } catch (e) { list = null }
    if (!list) return out
    try {
      for (var i = 0; i < list.length; i++) {
        var p = null
        try { p = (typeof list.get === 'function') ? list.get(i) : list[i] } catch (e2) { p = null }
        if (p) out.push(p)
      }
    } catch (e3) {}
    return out
  }

  // ══════════════════════════════════════════════════════════
  // 1. Create: Numismatics 계좌 (Shop_Server_v12 과 같은 경로를 순서대로 시도)
  // ══════════════════════════════════════════════════════════
  var NJ = { tried: false, bank: null, savedData: null, uuidClass: null, accounts: -1, lastTry: 0, failLogged: false }

  // 은행 연결 — 한 번 실패해도 BANK_RETRY_MS 뒤에 다시 시도한다.
  // (월드 로드 전·모드 초기화 순서 때문에 처음에 못 읽는 경우가 있다)
  function njInit() {
    if (NJ.bank) return true
    var now = Date.now()
    if (NJ.tried && now - NJ.lastTry < CONFIG.BANK_RETRY_MS) return false
    NJ.tried = true
    NJ.lastTry = now
    try { NJ.uuidClass = Java.loadClass('java.util.UUID') } catch (e) { NJ.uuidClass = null }
    try { NJ.savedData = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.BankSavedData') } catch (e2) { NJ.savedData = null }
    try {
      var n = Java.loadClass('dev.ithundxr.createnumismatics.Numismatics')
      NJ.bank = n ? n.BANK : null
    } catch (e3) {
      NJ.bank = null
    }
    if (NJ.bank) {
      console.info('[Ranking] Numismatics BANK 연결됨 — 자산 랭킹을 켭니다.')
      NJ.failLogged = false
      return true
    }
    if (!NJ.failLogged) {
      NJ.failLogged = true
      console.error('[Ranking] Numismatics 연동 실패 — 잔액은 마지막 기록을 유지하고 ' +
        Math.round(CONFIG.BANK_RETRY_MS / 1000) + '초 뒤 다시 시도합니다.')
    }
    return false
  }

  function uuidObj(str) {
    if (!NJ.uuidClass || !str) return null
    try { return NJ.uuidClass.fromString(String(str)) } catch (e) { return null }
  }

  function njMapGet(map, uuid) {
    if (!map || !uuid) return null
    try {
      var a = map.get(uuid)
      if (a) return a
    } catch (e) {}
    var key = String(uuid)
    if (!key || key === '[object Object]') return null
    try {
      var b = map.get(key)
      if (b) return b
    } catch (e2) {}
    // 예전에는 여기서 keySet 전체를 훑었지만, UUID 키는 equals 로 바로 찾을 수 있어
    // 전수 스캔은 수집 때마다 비용만 키운다. 찾지 못하면 "모름"으로 돌려준다.
    return null
  }

  function njAccountsMap() {
    if (!NJ.bank) return null
    try { return NJ.bank.accounts } catch (e) {}
    return null
  }

  function accountOf(uuid, server) {
    njInit()
    if (!NJ.bank) return null
    var u = uuidObj(uuid)
    if (!u) return null
    var acct = null
    try { acct = NJ.bank.getAccount(u) } catch (e1) { acct = null }
    if (acct) return acct
    acct = njMapGet(njAccountsMap(), u)
    if (acct) return acct
    if (NJ.savedData) {
      try {
        var srv = server || null
        if (!srv) {
          try { srv = Utils.getServer() } catch (e2) { srv = null }
        }
        if (srv) {
          var sd = NJ.savedData.load(srv)
          if (sd) acct = njMapGet(sd.getAccounts(), u)
        }
      } catch (e3) { acct = null }
    }
    return acct
  }

  // 계좌 잔액 — 읽지 못하면 null("모름"). 0 과 구분해야 기존 기록을 0 으로 덮지 않는다.
  function balanceOfAccount(acct) {
    if (!acct) return null
    try {
      var n = Number(acct.getBalance())
      if (isNaN(n) || !isFinite(n)) return null
      return Math.floor(n)
    } catch (e) {}
    return null
  }

  function accountTypeOf(acct) {
    try {
      var t = acct.type
      if (t !== undefined && t !== null) return String(t)
    } catch (e) {}
    return ''
  }

  // 은행 전체 스냅샷 한 번으로 접속자·오프라인 잔액을 모두 읽는다.
  //   반환: { uuid: { bal, isPlayer } } 또는 null(은행을 못 읽음 — 기존 값 유지)
  //   계좌 맵이 비어 있으면 월드 로드를 놓친 것일 수 있어 저장 데이터도 본다.
  function bankSnapshot(server) {
    njInit()
    if (!NJ.bank) return null
    var maps = []
    var live = njAccountsMap()
    if (live) maps.push(live)
    for (var m = 0; m < maps.length; m++) {
      var snap = snapshotOfMap(maps[m])
      if (snap) return snap
    }
    if (NJ.savedData && server) {
      try {
        var sd = NJ.savedData.load(server)
        if (sd) {
          var snap2 = snapshotOfMap(sd.getAccounts())
          if (snap2) return snap2
        }
      } catch (e) {}
    }
    return null
  }

  function snapshotOfMap(map) {
    if (!map) return null
    var out = {}
    var count = 0
    try {
      var it = map.entrySet().iterator()
      var guard = 0
      while (it.hasNext() && guard < 4000) {
        guard++
        var entry = it.next()
        if (!entry) continue
        var key = ''
        try { key = String(entry.getKey()) } catch (e1) { key = '' }
        if (!key || key === '[object Object]') continue
        var acct = null
        try { acct = entry.getValue() } catch (e2) { acct = null }
        var bal = balanceOfAccount(acct)
        if (bal === null) continue
        out[key] = { bal: bal, isPlayer: accountTypeOf(acct) === 'PLAYER' }
        count++
      }
    } catch (e3) {
      return null
    }
    // 빈 맵은 "계좌 없음"이 아니라 "아직 안 읽힘"일 수 있다 — 모름으로 취급한다.
    return count > 0 ? out : null
  }

  // 한 사람 잔액 — 스냅샷 우선, 없으면 개별 조회. 모르면 null.
  function bankBalanceOf(uuid, server, snapshot) {
    if (snapshot) {
      // 스냅샷에 없으면 계좌가 없는 것 — 저장 데이터를 사람마다 다시 읽지 않는다.
      // (기존 기록이 있으면 그 값을 유지하므로 0 으로 덮이지 않는다)
      return snapshot[uuid] ? snapshot[uuid].bal : null
    }
    var acct = accountOf(uuid, server)
    return balanceOfAccount(acct)
  }

  // ══════════════════════════════════════════════════════════
  // 2. 장비 강화 — 아이템 custom_data(fsys_enh / fsys_grade) 만 읽는다
  // ══════════════════════════════════════════════════════════
  function numInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    if (i < 0) return -1
    var j = i + key.length + 1
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if ((ch >= '0' && ch <= '9') || ch === '-') { out += ch; j++ } else break
    }
    if (!out) return -1
    var n = parseInt(out, 10)
    return isNaN(n) ? -1 : n
  }

  function strInText(text, key) {
    var s = String(text || '')
    var i = s.indexOf(key + ':')
    if (i < 0) return ''
    var j = i + key.length + 1
    while (j < s.length && s.charAt(j) === ' ') j++
    if (s.charAt(j) !== '"') return ''
    j++
    var out = ''
    while (j < s.length) {
      var ch = s.charAt(j)
      if (ch === '\\') { out += s.charAt(j + 1); j += 2; continue }
      if (ch === '"') break
      out += ch
      j++
    }
    return out
  }

  function compsOf(st) {
    var s = ''
    try {
      var v = st.componentString
      if (typeof v === 'function') { try { v = v() } catch (e1) { v = null } }
      if (v !== undefined && v !== null) s = String(v)
    } catch (e) {}
    if (!s || s === '[]') {
      try {
        var t = String(st.toItemString())
        var idx = t.indexOf('[')
        if (idx > 0) s = t.substring(idx)
      } catch (e2) {}
    }
    return s
  }

  function tagOf(st) {
    if (McDataComponents) {
      try {
        var cd = st.get(McDataComponents.CUSTOM_DATA)
        if (cd) {
          if (typeof cd.copyTag === 'function') return cd.copyTag()
          if (cd.tag) return cd.tag
        }
      } catch (e) {}
    }
    try {
      var t = st.nbt
      if (t) return (typeof t.copy === 'function') ? t.copy() : t
    } catch (e2) {}
    return null
  }

  // 아이템 한 개의 { enh, grade }
  function enhOf(st) {
    if (!st) return { enh: 0, grade: '' }
    var enh = 0
    var grade = ''
    var tag = tagOf(st)
    if (tag) {
      try { if (tag.contains('fsys_enh')) enh = Math.floor(Number(tag.getInt('fsys_enh')) || 0) } catch (e1) {}
      try { if (tag.contains('fsys_grade')) grade = String(tag.getString('fsys_grade')) } catch (e2) {}
    } else {
      var txt = compsOf(st)
      if (txt.indexOf('fsys_enh') < 0 && txt.indexOf('fsys_grade') < 0) return { enh: 0, grade: '' }
      var n = numInText(txt, 'fsys_enh')
      if (n >= 0) enh = n
      grade = strInText(txt, 'fsys_grade')
    }
    if (enh < 0) enh = 0
    if (enh > 20) enh = 20
    return { enh: enh, grade: grade }
  }

  function itemIdOf(st) {
    try { return String(st.id) } catch (e) {}
    try { return String(st.getItem()) } catch (e2) {}
    return ''
  }

  function stackCount(st) {
    var n = NaN
    try { n = Number(st.count) } catch (e) { n = NaN }
    if (isNaN(n)) {
      try { n = Number(st.getCount()) } catch (e2) { n = NaN }
    }
    if (isNaN(n) || n <= 0) return 1
    if (n > 100000) n = 100000
    return Math.floor(n)
  }

  function isEmptyStack(st) {
    if (!st) return true
    try { return !!st.isEmpty() } catch (e) {}
    return false
  }

  // 상자·보따리 속 아이템 목록 (읽을 수 있을 때만). 모드 가방처럼
  // 전용 컴포넌트에 넣는 경우는 여기서 못 본다.
  function containerItems(st) {
    if (!McDataComponents) return null
    var comps = []
    try { if (McDataComponents.CONTAINER) comps.push(McDataComponents.CONTAINER) } catch (e0) {}
    try { if (McDataComponents.BUNDLE_CONTENTS) comps.push(McDataComponents.BUNDLE_CONTENTS) } catch (e1) {}
    for (var i = 0; i < comps.length; i++) {
      var comp = null
      try { comp = st.get(comps[i]) } catch (e2) { comp = null }
      if (!comp) continue
      var iterable = null
      try { if (typeof comp.nonEmptyItems === 'function') iterable = comp.nonEmptyItems() } catch (e3) { iterable = null }
      if (!iterable) {
        try { if (typeof comp.items === 'function') iterable = comp.items() } catch (e4) { iterable = null }
      }
      if (!iterable) continue
      var out = []
      try {
        var it = iterable.iterator()
        var guard = 0
        while (it.hasNext() && guard < 64) {
          guard++
          var inner = it.next()
          if (inner && !isEmptyStack(inner)) out.push(inner)
        }
      } catch (e5) {
        continue
      }
      if (out.length) return out
    }
    return null
  }

  // 아이템 하나의 실물 코인 가치 — 상자·보따리 속까지 두 겹 본다.
  function coinValueOfStack(st, depth) {
    if (!st || isEmptyStack(st)) return 0
    var unit = COIN_VALUES[itemIdOf(st)]
    if (unit) return unit * stackCount(st)
    if (depth >= 2) return 0
    var inner = containerItems(st)
    if (!inner) return 0
    var sum = 0
    for (var i = 0; i < inner.length; i++) {
      sum += coinValueOfStack(inner[i], depth + 1)
      if (sum > 2000000000) return 2000000000
    }
    return sum
  }

  function coinValueOfContainer(container, fallbackSize) {
    if (!container) return 0
    var size = fallbackSize
    try {
      var cs = Number(container.containerSize)
      if (!(cs > 0 && cs < 200)) cs = Number(container.getContainerSize())
      if (cs > 0 && cs < 200) size = Math.floor(cs)
    } catch (e) {}
    var sum = 0
    for (var i = 0; i < size; i++) {
      var st = null
      try { st = container.getItem(i) } catch (e2) { break }
      if (!st || isEmptyStack(st)) continue
      sum += coinValueOfStack(st, 0)
      if (sum > 2000000000) return 2000000000
    }
    return sum
  }

  // 인벤토리(36) + 갑옷 4 + 왼손 1 을 한 번 훑어 최고 강화 장비와 실물 코인을 함께 센다.
  // 코인은 엔더상자와 커서에 든 것까지 더한다.
  // (월드에 놓인 상자·모드 가방 속·우편/경매 보관분은 소유를 확정할 수 없어 못 센다)
  function scanPossessions(p) {
    var best = { enh: 0, item: '', grade: '' }
    var coins = 0
    var inv = null
    try { inv = p.inventory } catch (e) { inv = null }
    if (inv) {
      var size = INV_FALLBACK
      try {
        var cs = Number(inv.containerSize)
        if (cs > 0 && cs < 200) size = Math.floor(cs)
      } catch (e2) {}
      for (var i = 0; i < size; i++) {
        var st = null
        try { st = inv.getItem(i) } catch (e3) { break }
        if (!st || isEmptyStack(st)) continue
        coins += coinValueOfStack(st, 0)
        var got = enhOf(st)
        if (got.enh <= 0) continue
        if (got.enh > best.enh) {
          best.enh = got.enh
          best.item = itemIdOf(st)
          best.grade = got.grade
        }
      }
    }
    var ec = null
    try { ec = p.getEnderChestInventory() } catch (e4) { ec = null }
    if (!ec) {
      try { ec = p.enderChestInventory } catch (e5) { ec = null }
    }
    coins += coinValueOfContainer(ec, 27)
    try {
      var carried = p.containerMenu ? p.containerMenu.getCarried() : null
      if (carried) coins += coinValueOfStack(carried, 0)
    } catch (e6) {}
    if (coins > 2000000000) coins = 2000000000
    return { forge: best, coins: Math.floor(coins) }
  }

  // ══════════════════════════════════════════════════════════
  // 3. 통계 (몹 처치 · 플레이 타임)
  // ══════════════════════════════════════════════════════════
  function customStat(p, id) {
    if (!McStats || !McRL) return 0
    try {
      var rl = McRL.parse('minecraft:' + String(id))
      return Math.floor(Number(p.getStats().getValue(McStats.CUSTOM.get(rl))) || 0)
    } catch (e) {}
    return 0
  }

  function mobKillsOf(p) {
    var fromProfile = nbtInt(p.persistentData, 'stat_mob_kills')
    var vanilla = customStat(p, 'mob_kills')
    return Math.max(fromProfile, vanilla)
  }

  function playTicksOf(p) {
    var mins = nbtInt(p.persistentData, 'stat_play_mins')
    var a = customStat(p, 'play_time')
    var b = customStat(p, 'play_one_minute')
    var out = Math.max(mins * 1200, a, b)
    return out > 0 ? out : 0
  }

  // ══════════════════════════════════════════════════════════
  // 4. 캐시 (world persistentData 한 줄)
  // ══════════════════════════════════════════════════════════
  // 파싱한 캐시 메모 — 원본 문자열이 같으면 다시 파싱하지 않는다.
  // (스킨 base64 가 든 큰 문자열을 패킷마다 여러 번 푸는 비용을 없앤다)
  var cacheMemo = { raw: null, list: null }
  var boardMemo = { raw: null, board: null }

  function readCache(server) {
    var text = ''
    try { text = String(server.persistentData.getString(CONFIG.CACHE_KEY) || '') } catch (e) {}
    if (cacheMemo.raw === text && cacheMemo.list) return cacheMemo.list
    var list = S.decodeCache(text)
    cacheMemo.raw = text
    cacheMemo.list = list
    return list
  }

  function writeCache(server, list) {
    var text = S.encodeCache(list)
    var old = ''
    try { old = String(server.persistentData.getString(CONFIG.CACHE_KEY) || '') } catch (e) {}
    cacheMemo.raw = text
    cacheMemo.list = list
    if (old === text) return false
    boardMemo.raw = null
    boardMemo.board = null
    try {
      server.persistentData.putString(CONFIG.CACHE_KEY, text)
      return true
    } catch (e2) {
      console.error('[Ranking] 캐시 저장 실패: ' + e2)
    }
    return false
  }

  function indexOfUuid(list, uuid) {
    for (var i = 0; i < list.length; i++) {
      if (list[i].uuid === uuid) return i
    }
    return -1
  }

  function prune(list) {
    var cutoff = Date.now() - CONFIG.MAX_AGE_DAYS * 86400000
    var out = []
    for (var i = 0; i < list.length; i++) {
      if (Number(list[i].updated) >= cutoff) out.push(list[i])
    }
    out.sort(function (a, b) { return Number(b.updated) - Number(a.updated) })
    if (out.length > CONFIG.MAX_RECORDS) out = out.slice(0, CONFIG.MAX_RECORDS)
    return out
  }

  // 새 최고 강화 확인 대기 — uuid -> { key, enh, since }
  // 아이템에 소유자 표시(fsys_*)가 없어 빌린 장비와 내 장비를 구분할 수 없다.
  // 그래서 새 최고치는 FORGE_CONFIRM_MS 이상 계속 들고 있을 때만 기록한다.
  // 잠깐 빌려 새로고침하고 돌려주는 방식으로는 기록되지 않는다.
  var forgePending = {}

  function capText(text, maxLen) {
    var t = S.cleanText(text || '')
    return t.length > maxLen ? t.substring(0, maxLen) : t
  }

  // 접속자 1명을 훑어 캐시 레코드로 만든다 (기존 기록과 합쳐 역대 최고를 남긴다)
  function collect(p, old, server, snapshot) {
    var uuid = uuidOf(p)
    var name = playerName(p)
    var rec = old ? old : S.newRecord(uuid, name)
    rec.uuid = uuid
    rec.name = capText(name, 32)
    if (rec.skinTex === undefined) rec.skinTex = ''
    if (rec.skinSig === undefined) rec.skinSig = ''
    if (rec.bankBal === undefined) rec.bankBal = -1
    if (rec.coinBal === undefined) rec.coinBal = 0
    // 캐릭터 얼굴용 스킨 텍스처 — 있을 때만 바꿔 넣고, 없으면 지난 값을 유지한다
    var tx = texturesOf(p)
    if (tx && tx.v) {
      rec.skinTex = tx.v
      rec.skinSig = tx.s || ''
    }
    var nbt = null
    try { nbt = p.persistentData } catch (e) { nbt = null }
    if (nbt) {
      rec.nick = capText(nbtStr(nbt, 'profile_nick', name), 32) || rec.name
      rec.title = capText(nbtStr(nbt, 'profile_title', ''), 32)
      rec.titleColor = capText(nbtStr(nbt, 'profile_title_color', ''), 32)
      var life = S.skillSummary(nbtStr(nbt, 'life_skills', ''))
      rec.lifeTotal = life.total
      rec.lifeBestId = life.bestId
      rec.lifeBestLv = life.bestLv
    } else if (!rec.nick) {
      rec.nick = rec.name
    }
    var scan = scanPossessions(p)
    // 자산 = 계좌 + 실물 코인. 계좌를 못 읽으면(null) 마지막 계좌 값을 유지한다 —
    // 은행 장애·로드 지연 때 전원 잔액이 0 으로 덮이는 것을 막는다.
    var bankVal = bankBalanceOf(uuid, server, snapshot)
    if (bankVal !== null) {
      rec.bankBal = bankVal
    } else if (rec.bankBal < 0) {
      // 예전 저장(bankBal 없음)은 balance 가 곧 계좌 잔액이었다
      rec.bankBal = Math.max(0, (Number(rec.balance) || 0) - (Number(rec.coinBal) || 0))
    }
    rec.coinBal = scan.coins
    rec.balance = rec.bankBal + rec.coinBal
    rec.mobKills = Math.max(mobKillsOf(p), Number(rec.mobKills) || 0)
    rec.playTicks = Math.max(playTicksOf(p), Number(rec.playTicks) || 0)
    var forge = scan.forge
    var prevBest = Number(rec.forgeAll) || 0
    if (forge.enh > prevBest) {
      var key = forge.item + '~' + forge.grade + '~' + forge.enh
      var pend = forgePending[uuid]
      var now = Date.now()
      if (pend && pend.key === key && now - pend.since >= CONFIG.FORGE_CONFIRM_MS) {
        rec.forgeAll = forge.enh
        rec.forgeItem = forge.item
        rec.forgeGrade = forge.grade
        delete forgePending[uuid]
      } else if (!pend) {
        forgePending[uuid] = { key: key, enh: forge.enh, since: now }
      } else if (pend.key !== key) {
        // 같은 장비를 더 강화한 경우(아이템·등급 동일, 수치만 상승)는
        // 처음 본 시각을 유지한다. 다른 장비로 바뀌면 처음부터 다시 센다.
        var sameItem = pend.key.indexOf(forge.item + '~' + forge.grade + '~') === 0
        forgePending[uuid] = { key: key, enh: forge.enh, since: sameItem ? pend.since : now }
      }
    } else {
      // 기록보다 높은 장비를 더 이상 들고 있지 않으면 확인 대기를 버린다
      // (빌렸다 돌려준 경우). 역대 최고 자체는 그대로 유지한다.
      if (forgePending[uuid] && forgePending[uuid].enh > forge.enh) delete forgePending[uuid]
      if (forge.enh === prevBest && forge.enh > 0 && (!rec.forgeItem || rec.forgeItem === '')) {
        rec.forgeItem = forge.item
        rec.forgeGrade = forge.grade
      }
    }
    rec.updated = Date.now()
    return rec
  }

  // profile_nick_owner (낮은이름|uuid 목록)에서 uuid 별 첫 이름 = 아이디.
  // 캐시에 없는 기존 계좌 보유자를 표에 올릴 때 이름으로 쓴다.
  function nickOwnerNames(server) {
    var out = {}
    try {
      var nbt = server.persistentData
      if (!nbt || (typeof nbt.contains === 'function' && !nbt.contains('profile_nick_owner'))) return out
      var raw = nbt.getList('profile_nick_owner', 8)
      var size = 0
      try { size = Number(raw.size()) } catch (e1) { size = 0 }
      for (var i = 0; i < size && i < 2000; i++) {
        var line = ''
        try { line = String(raw.getString(i) || '') } catch (e2) { line = '' }
        var j = line.lastIndexOf('|')
        if (j <= 0) continue
        var nm = line.substring(0, j)
        var id = line.substring(j + 1)
        if (id && !out[id]) out[id] = nm
      }
    } catch (e3) {}
    return out
  }

  // 오프라인 기록의 계좌 잔액을 은행 스냅샷으로 갱신하고,
  // 캐시에 없는 기존 계좌 보유자(플레이어 계좌, 이름을 알 때)를 새로 올린다.
  function syncOffline(server, list, onlineUuids, snapshot) {
    if (!snapshot) return list
    var known = {}
    for (var i = 0; i < list.length; i++) {
      var rec = list[i]
      known[rec.uuid] = true
      if (onlineUuids[rec.uuid]) continue
      var entry = snapshot[rec.uuid]
      if (!entry) continue
      if (rec.bankBal === undefined || rec.bankBal < 0) {
        rec.bankBal = Math.max(0, (Number(rec.balance) || 0) - (Number(rec.coinBal) || 0))
      }
      rec.bankBal = entry.bal
      rec.balance = rec.bankBal + (Number(rec.coinBal) || 0)
      // updated 는 건드리지 않는다 — 오래 안 들어온 사람은 MAX_AGE 규칙대로 빠진다
    }
    var seedNames = null
    for (var uuid in snapshot) {
      if (known[uuid] || onlineUuids[uuid]) continue
      if (list.length >= CONFIG.MAX_RECORDS) break
      var e2 = snapshot[uuid]
      if (!e2.isPlayer || !(e2.bal > 0)) continue
      if (!seedNames) seedNames = nickOwnerNames(server)
      var nm = seedNames[uuid]
      if (!nm) continue
      var seeded = S.newRecord(uuid, capText(nm, 32))
      seeded.nick = seeded.name
      seeded.bankBal = e2.bal
      seeded.balance = e2.bal
      seeded.updated = Date.now()
      list.push(seeded)
      known[uuid] = true
    }
    return list
  }

  var lastCollectAt = 0
  var lastCollectList = null

  // 접속자 전원 갱신 → 저장. COLLECT_TTL_MS 안에서는 최근 결과를 재사용해
  // 새로고침 패킷을 쏟아도 전원 재수집(인벤토리·은행 스캔)이 반복되지 않는다.
  function refreshOnline(server) {
    var now = Date.now()
    if (lastCollectList && now - lastCollectAt < CONFIG.COLLECT_TTL_MS) {
      return lastCollectList
    }
    var list = readCache(server)
    var players = onlinePlayers(server)
    var snapshot = bankSnapshot(server)
    var onlineUuids = {}
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      var uuid = uuidOf(p)
      if (!uuid) continue
      onlineUuids[uuid] = true
      var idx = indexOfUuid(list, uuid)
      var old = idx >= 0 ? list[idx] : null
      var rec = collect(p, old, server, snapshot)
      if (idx >= 0) list[idx] = rec
      else list.push(rec)
    }
    list = syncOffline(server, list, onlineUuids, snapshot)
    list = prune(list)
    writeCache(server, list)
    lastCollectAt = Date.now()
    lastCollectList = list
    return list
  }

  function refreshOne(server, p) {
    if (!server || !p) return null
    var list = readCache(server)
    var uuid = uuidOf(p)
    if (!uuid) return list
    var snapshot = bankSnapshot(server)
    var idx = indexOfUuid(list, uuid)
    var rec = collect(p, idx >= 0 ? list[idx] : null, server, snapshot)
    if (idx >= 0) list[idx] = rec
    else list.push(rec)
    list = prune(list)
    writeCache(server, list)
    lastCollectList = list
    return list
  }

  // ══════════════════════════════════════════════════════════
  // 5. 표 만들기
  // ══════════════════════════════════════════════════════════
  function valueOf(rec, catId) {
    if (catId === 'wealth') return Number(rec.balance) || 0
    if (catId === 'forge') return Number(rec.forgeAll) || 0
    if (catId === 'life') return Number(rec.lifeTotal) || 0
    if (catId === 'combat') return Number(rec.mobKills) || 0
    if (catId === 'play') return Number(rec.playTicks) || 0
    return 0
  }

  function extraOf(rec, catId) {
    // 표 한 줄이 '|' 로 나뉘므로 extra 안쪽 구분자는 '~' 를 쓴다
    if (catId === 'forge') return String(rec.forgeItem || '') + '~' + String(rec.forgeGrade || '')
    if (catId === 'life') return String(rec.lifeBestId || '') + '~' + String(rec.lifeBestLv || 0)
    return ''
  }

  function nameOf(rec) {
    return S.displayName(rec.nick || rec.name, rec.title)
  }

  function buildBoard(server, listOpt) {
    var list = listOpt || readCache(server)
    // 캐시 원본이 그대로면 표도 그대로다 — 정렬·인코딩을 패킷마다 반복하지 않는다
    if (boardMemo.board && boardMemo.raw !== null && boardMemo.raw === cacheMemo.raw) {
      return boardMemo.board
    }
    var board = { counts: {}, rows: {}, me: {}, total: list.length, at: Date.now(), ids: [], idIndex: {}, recByUuid: {}, rowsPacket: {} }
    for (var i0 = 0; i0 < list.length; i0++) {
      if (list[i0] && list[i0].uuid) board.recByUuid[list[i0].uuid] = list[i0]
    }
    for (var c = 0; c < S.CATEGORIES.length; c++) {
      var cat = S.CATEGORIES[c]
      var entries = []
      for (var i = 0; i < list.length; i++) {
        var rec = list[i]
        var v = valueOf(rec, cat.id)
        // 생활은 전부 Lv1 인 최소값(총합 6)이 동점으로 몰리므로 표에 올리지 않는다
        if (cat.id === 'life') {
          if (!S.isLifeRanked(v)) continue
        } else if (v <= 0) continue
        entries.push({
          uuid: rec.uuid, name: nameOf(rec), value: v,
          extra: extraOf(rec, cat.id), meta: ''
        })
      }
      var all = S.ranked(entries)
      var top = []
      for (var j = 0; j < all.length; j++) {
        // MAX_TOP 명까지, 단 마지막 자리와 동점이면 동점자 전원을 포함한다
        if (j >= S.MAX_TOP && all[j].rank !== all[S.MAX_TOP - 1].rank) break
        top.push(all[j])
        if (board.idIndex[all[j].uuid] === undefined) {
          board.idIndex[all[j].uuid] = board.ids.length
          board.ids.push({ uuid: all[j].uuid, name: all[j].name })
        }
      }
      board.counts[cat.id] = all.length
      board.rows[cat.id] = top
      board.me[cat.id] = all
      // 패킷용 행 — 신원번호 참조, 자산은 화면 표기 정밀도까지만
      var wire = []
      for (var k = 0; k < top.length; k++) {
        wire.push({
          rank: top[k].rank, uuid: top[k].uuid,
          value: cat.id === 'wealth' ? S.wealthForDisplay(top[k].value) : top[k].value,
          extra: top[k].extra
        })
      }
      board.rowsPacket[cat.id] = S.encodeRowsIndexed(wire, board.idIndex)
    }
    boardMemo.raw = cacheMemo.raw
    boardMemo.board = board
    return board
  }

  // 스킨 텍스처 값만 신원번호로 보낸다 — uuid·이름 반복과 서명(signature)은 보내지 않는다.
  // 클라이언트는 값만으로 얼굴을 그린다(서명 없는 textures 는 insecure 경로로 읽힌다).
  function skinPacketText(board, ids) {
    var lines = []
    for (var i = 0; i < ids.length; i++) {
      var rec = board.recByUuid[ids[i].uuid]
      if (!rec || !rec.skinTex) continue
      lines.push(i + '|' + S.escapeField(rec.skinTex))
    }
    return lines.join('\n')
  }

  function sendRanking(p, msg, listOpt) {
    var server = null
    try { server = p.server } catch (e) {}
    if (!server) {
      try { server = Utils.getServer() } catch (e2) {}
    }
    if (!server) return
    var list = listOpt || readCache(server)
    var board = buildBoard(server, list)
    var uuid = uuidOf(p)
    var ids = board.ids.slice()
    var meIdx = board.idIndex[uuid]
    if (meIdx === undefined) {
      var meRec = board.recByUuid[uuid]
      ids.push({ uuid: uuid, name: meRec ? nameOf(meRec) : playerName(p) })
    }
    var data = {
      updated: String(board.at || Date.now()),
      total: String(board.total),
      msg: String(msg || ''),
      ids: S.encodeIds(ids),
      skins: skinPacketText(board, ids)
    }
    for (var c = 0; c < S.CATEGORIES.length; c++) {
      var id = S.CATEGORIES[c].id
      data['rows_' + id] = board.rowsPacket[id] || ''
      data['count_' + id] = String(board.counts[id] || 0)
      var all = board.me[id] || []
      var mine = S.rankOfUuid(all, uuid)
      if (mine) {
        var mv = id === 'wealth' ? S.wealthForDisplay(mine.value) : S.toInt(mine.value)
        data['me_' + id] = [mine.rank, mv, S.escapeField(mine.extra || '')].join('|')
      } else {
        // 표에 없어도 내 값은 보여준다 (생활 최소값 등)
        var rec = board.recByUuid[uuid]
        var rv = rec ? valueOf(rec, id) : 0
        if (id === 'wealth') rv = S.wealthForDisplay(rv)
        data['me_' + id] = [0, S.toInt(rv), S.escapeField(rec ? extraOf(rec, id) : '')].join('|')
      }
    }
    try {
      p.sendData(S.PACKET_OPEN, data)
    } catch (e3) {
      console.error('[Ranking] 패킷 전송 실패: ' + e3)
    }
  }

  function tell(p, text) {
    try { p.tell(Text.of(String(text))) } catch (e) {}
    try { console.info('[Ranking] ' + String(text)) } catch (e2) {}
  }

  // ── 패킷 속도 제한 ────────────────────────────────────────
  // 플레이어별 마지막 요청/새로고침 시각. 쿨다운 안의 요청은 버리거나
  // 캐시된 표만 보낸다. 재접속으로 우회하지 못하게 로그아웃 때도 지우지 않는다.
  var cooldowns = {}
  var cooldownCount = 0

  function cooldownEntry(uuid) {
    var e = cooldowns[uuid]
    if (!e) {
      if (cooldownCount > 512) { cooldowns = {}; cooldownCount = 0 }
      e = { request: 0, refresh: 0 }
      cooldowns[uuid] = e
      cooldownCount++
    }
    return e
  }

  // true 면 진행하고 시각을 찍는다
  function passCooldown(p, kind, ms) {
    var uuid = uuidOf(p)
    if (!uuid) return false
    var e = cooldownEntry(uuid)
    var now = Date.now()
    if (now - (e[kind] || 0) < ms) return false
    e[kind] = now
    return true
  }

  function openRanking(p, msg) {
    var list = refreshOnline(p.server)
    sendRanking(p, msg, list)
  }

  function refreshRanking(p) {
    if (passCooldown(p, 'refresh', CONFIG.REFRESH_COOLDOWN_MS)) {
      var list = refreshOnline(p.server)
      sendRanking(p, '방금 갱신했습니다.', list)
    } else if (passCooldown(p, 'request', CONFIG.REQUEST_COOLDOWN_MS)) {
      // 쿨다운 중 — 재수집 없이 지금 표만 다시 보낸다
      sendRanking(p, '새로고침은 잠시 후 다시 해주세요.')
    }
  }

  // ══════════════════════════════════════════════════════════
  // 6. 이벤트
  // ══════════════════════════════════════════════════════════
  var TICK = 0
  ServerEvents.tick(event => safe('tick', () => {
    TICK++
    if (TICK % CONFIG.SWEEP_TICKS !== 0) return
    var server = event.server
    if (!server) return
    refreshOnline(server)
  }))

  ServerEvents.loaded(event => safe('loaded', () => {
    var server = event.server
    if (!server) return
    var list = prune(readCache(server))
    writeCache(server, list)
    console.info('[Ranking] 랭킹판 준비 완료 — 저장된 기록 ' + list.length + '명.')
  }))

  PlayerEvents.loggedIn(event => safe('login', () => {
    var p = event.player
    if (!p) return
    refreshOne(p.server, p)
  }))

  PlayerEvents.loggedOut(event => safe('logout', () => {
    var p = event.player
    if (!p) return
    refreshOne(p.server, p)
  }))

  NetworkEvents.dataReceived(S.PACKET_REQUEST, event => safe('request', () => {
    var p = event.player
    if (!p) return
    if (!passCooldown(p, 'request', CONFIG.REQUEST_COOLDOWN_MS)) return
    openRanking(p, '')
  }))

  NetworkEvents.dataReceived(S.PACKET_REFRESH, event => safe('refresh', () => {
    var p = event.player
    if (!p) return
    refreshRanking(p)
  }))

  // ══════════════════════════════════════════════════════════
  // 7. 명령어 — /랭킹
  // ══════════════════════════════════════════════════════════
  ServerEvents.commandRegistry(event => {
    var Commands = event.commands
    event.register(
      Commands.literal('랭킹')
        .executes(ctx => {
          var p = ctx.source.player
          if (!p) return 0
          if (passCooldown(p, 'request', CONFIG.REQUEST_COOLDOWN_MS)) openRanking(p, '')
          return 1
        })
        .then(Commands.literal('새로고침')
          .executes(ctx => {
            var p = ctx.source.player
            if (!p) return 0
            refreshRanking(p)
            return 1
          })
        )
        .then(Commands.literal('기록')
          .executes(ctx => {
            var p = ctx.source.player
            if (!p) return 0
            var list = readCache(p.server)
            var board = buildBoard(p.server, list)
            tell(p, '[랭킹] 저장된 기록 ' + list.length + '명 · 접속자 ' + onlinePlayers(p.server).length + '명')
            for (var c = 0; c < S.CATEGORIES.length; c++) {
              var cat = S.CATEGORIES[c]
              var rows = board.rows[cat.id] || []
              var cname = cat.label
              if (!rows.length) {
                tell(p, ' · ' + cname + ' — 기록 없음')
                continue
              }
              var head = rows[0]
              tell(p, ' · ' + cname + ' 1위 ' + head.name + ' (' + S.fmtValue(cat.id, head.value) + ') · ' + (board.counts[cat.id] || 0) + '명')
            }
            return 1
          })
        )
        .then(Commands.literal('초기화')
          .requires(src => src.hasPermission(CONFIG.OP_LEVEL))
          .executes(ctx => {
            var p = ctx.source.player
            if (!p) return 0
            try {
              p.server.persistentData.putString(CONFIG.CACHE_KEY, '')
              cacheMemo.raw = null
              cacheMemo.list = null
              boardMemo.raw = null
              boardMemo.board = null
              lastCollectAt = 0
              lastCollectList = null
              forgePending = {}
              tell(p, '[랭킹] 저장된 기록을 모두 지웠습니다. 다음 갱신부터 다시 쌓입니다.')
            } catch (e) {
              tell(p, '[랭킹] 초기화 실패: ' + e)
            }
            return 1
          })
        )
    )
    event.register(
      Commands.literal('ranking')
        .executes(ctx => {
          var p = ctx.source.player
          if (!p) return 0
          if (passCooldown(p, 'request', CONFIG.REQUEST_COOLDOWN_MS)) openRanking(p, '')
          return 1
        })
        .then(Commands.literal('top')
          .executes(ctx => {
            var p = ctx.source.player
            if (!p) return 0
            if (passCooldown(p, 'request', CONFIG.REQUEST_COOLDOWN_MS)) openRanking(p, '')
            return 1
          })
        )
    )
  })

  console.info('[Ranking] 서버 랭킹 스크립트 준비 완료 (/랭킹)')
})()
