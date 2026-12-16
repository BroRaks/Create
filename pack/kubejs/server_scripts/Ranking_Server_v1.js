// kubejs/server_scripts/Ranking_Server_v1.js
// 필요: kubejs/startup_scripts/Ranking_Shared_v1.js (없으면 조용히 아무것도 하지 않습니다)
//
// 서버 랭킹판 — 다른 스크립트(Shop·Life·Profile·Forge)를 **고치지 않고 읽기만** 해서
// 5개 분야의 순위를 만들고, 서버 전체 기록을 world persistentData 에 캐시합니다.
//
//   1) 자산 왕     Create: Numismatics 계좌 잔액 (원)
//   2) 최고 강화   보유·착용 장비의 fsys_enh 최고치, 역대 최고 기록 유지
//   3) 생활 마스터 Life_Shared 의 life_skills 문자열 → 6대 숙련 총합
//   4) 전투·사냥   Profile 의 stat_mob_kills 와 바닐라 mob_kills 통계 중 큰 값
//   5) 플레이 타임 바닐라 play_time(틱)
//
//   · 60초마다 접속자 전원을 다시 훑어 캐시를 갱신합니다(오프라인은 마지막 기록 유지).
//   · /랭킹 을 치면 즉시 갱신한 뒤 화면을 엽니다.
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
    OP_LEVEL: 2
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
  var NJ = { tried: false, bank: null, savedData: null, uuidClass: null, accounts: -1 }

  function njInit() {
    if (NJ.tried) return
    NJ.tried = true
    try { NJ.uuidClass = Java.loadClass('java.util.UUID') } catch (e) { NJ.uuidClass = null }
    try { NJ.savedData = Java.loadClass('dev.ithundxr.createnumismatics.content.backend.BankSavedData') } catch (e2) { NJ.savedData = null }
    try {
      var n = Java.loadClass('dev.ithundxr.createnumismatics.Numismatics')
      NJ.bank = n ? n.BANK : null
    } catch (e3) {
      NJ.bank = null
      console.error('[Ranking] Numismatics 연동 실패(잔액은 0 으로 기록됩니다): ' + e3)
    }
    if (NJ.bank) console.info('[Ranking] Numismatics BANK 연결됨 — 자산 랭킹을 켭니다.')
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
    try {
      var it = map.keySet().iterator()
      var guard = 0
      while (it.hasNext() && guard < 4000) {
        var k = it.next()
        if (String(k) === key) return map.get(k)
        guard++
      }
    } catch (e3) {}
    return null
  }

  function njAccountsMap() {
    if (!NJ.bank) return null
    try { return NJ.bank.accounts } catch (e) {}
    return null
  }

  function accountOf(uuid) {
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
        var server = null
        try { server = Utils.getServer() } catch (e2) { server = null }
        if (server) {
          var sd = NJ.savedData.load(server)
          if (sd) acct = njMapGet(sd.getAccounts(), u)
        }
      } catch (e3) { acct = null }
    }
    return acct
  }

  function balanceOf(uuid) {
    var acct = accountOf(uuid)
    if (!acct) return 0
    try { return Math.floor(Number(acct.getBalance()) || 0) } catch (e) {}
    return 0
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

  // 인벤토리(36) + 갑옷 4 + 왼손 1 을 훑어 최고 강화 장비를 찾는다
  function scanForge(p) {
    var best = { enh: 0, item: '', grade: '' }
    var inv = null
    try { inv = p.inventory } catch (e) { inv = null }
    if (!inv) return best
    var size = INV_FALLBACK
    try {
      var cs = Number(inv.containerSize)
      if (cs > 0 && cs < 200) size = Math.floor(cs)
    } catch (e2) {}
    for (var i = 0; i < size; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e3) { break }
      if (!st) continue
      var empty = false
      try { empty = !!st.isEmpty() } catch (e4) { empty = false }
      if (empty) continue
      var got = enhOf(st)
      if (got.enh <= 0) continue
      if (got.enh > best.enh) {
        best.enh = got.enh
        best.item = itemIdOf(st)
        best.grade = got.grade
      }
    }
    return best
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
  function readCache(server) {
    var text = ''
    try { text = String(server.persistentData.getString(CONFIG.CACHE_KEY) || '') } catch (e) {}
    return S.decodeCache(text)
  }

  function writeCache(server, list) {
    var text = S.encodeCache(list)
    var old = ''
    try { old = String(server.persistentData.getString(CONFIG.CACHE_KEY) || '') } catch (e) {}
    if (old === text) return false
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

  // 접속자 1명을 훑어 캐시 레코드로 만든다 (기존 기록과 합쳐 역대 최고를 남긴다)
  function collect(p, old) {
    var uuid = uuidOf(p)
    var name = playerName(p)
    var rec = old ? old : S.newRecord(uuid, name)
    rec.uuid = uuid
    rec.name = name
    if (rec.skinTex === undefined) rec.skinTex = ''
    if (rec.skinSig === undefined) rec.skinSig = ''
    // 캐릭터 얼굴용 스킨 텍스처 — 있을 때만 바꿔 넣고, 없으면 지난 값을 유지한다
    var tx = texturesOf(p)
    if (tx && tx.v) {
      rec.skinTex = tx.v
      rec.skinSig = tx.s || ''
    }
    var nbt = null
    try { nbt = p.persistentData } catch (e) { nbt = null }
    if (nbt) {
      rec.nick = nbtStr(nbt, 'profile_nick', name)
      rec.title = nbtStr(nbt, 'profile_title', '')
      rec.titleColor = nbtStr(nbt, 'profile_title_color', '')
      var life = S.skillSummary(nbtStr(nbt, 'life_skills', ''))
      rec.lifeTotal = life.total
      rec.lifeBestId = life.bestId
      rec.lifeBestLv = life.bestLv
    } else {
      rec.nick = name
    }
    rec.balance = balanceOf(uuid)
    rec.mobKills = mobKillsOf(p)
    rec.playTicks = Math.max(playTicksOf(p), Number(rec.playTicks) || 0)
    var forge = scanForge(p)
    var prevBest = Number(rec.forgeAll) || 0
    if (forge.enh > prevBest) {
      rec.forgeAll = forge.enh
      rec.forgeItem = forge.item
      rec.forgeGrade = forge.grade
    } else if (forge.enh === prevBest && forge.enh > 0 && (!rec.forgeItem || rec.forgeItem === '')) {
      rec.forgeItem = forge.item
      rec.forgeGrade = forge.grade
    }
    rec.updated = Date.now()
    return rec
  }

  // 접속자 전원 갱신 → 저장 (바뀐 게 있으면 true)
  function refreshOnline(server) {
    var list = readCache(server)
    var players = onlinePlayers(server)
    var changed = false
    for (var i = 0; i < players.length; i++) {
      var p = players[i]
      var uuid = uuidOf(p)
      if (!uuid) continue
      var idx = indexOfUuid(list, uuid)
      var old = idx >= 0 ? list[idx] : null
      var rec = collect(p, old)
      if (idx >= 0) list[idx] = rec
      else list.push(rec)
      changed = true
    }
    list = prune(list)
    writeCache(server, list)
    return changed
  }

  function refreshOne(server, p) {
    var list = readCache(server)
    var uuid = uuidOf(p)
    if (!uuid) return
    var idx = indexOfUuid(list, uuid)
    var rec = collect(p, idx >= 0 ? list[idx] : null)
    if (idx >= 0) list[idx] = rec
    else list.push(rec)
    writeCache(server, prune(list))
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

  function buildBoard(server) {
    var list = readCache(server)
    var board = { counts: {}, rows: {}, me: {}, total: list.length }
    for (var c = 0; c < S.CATEGORIES.length; c++) {
      var cat = S.CATEGORIES[c]
      var entries = []
      for (var i = 0; i < list.length; i++) {
        var rec = list[i]
        var v = valueOf(rec, cat.id)
        if (v <= 0) continue
        entries.push({
          uuid: rec.uuid, name: nameOf(rec), value: v,
          extra: extraOf(rec, cat.id), meta: ''
        })
      }
      var all = S.ranked(entries)
      var top = []
      for (var j = 0; j < all.length && j < S.MAX_TOP; j++) top.push(all[j])
      board.counts[cat.id] = all.length
      board.rows[cat.id] = top
      board.me[cat.id] = all
    }
    return board
  }

  function boardPacket(board) {
    var data = {
      updated: String(Date.now()),
      total: String(board.total),
      msg: ''
    }
    for (var c = 0; c < S.CATEGORIES.length; c++) {
      var id = S.CATEGORIES[c].id
      data['rows_' + id] = S.encodeRows(board.rows[id] || [])
      data['count_' + id] = String(board.counts[id] || 0)
    }
    return data
  }

  // 랭킹판에 뜨는 인원의 스킨 텍스처 프로퍼티 — 한 줄에 uuid|name|value|signature
  //   값이 없으면 그 줄을 빼고, 클라이언트는 첫 글자 메달리온으로 폴백한다.
  function skinPacketText(server, board, meUuid) {
    var list = readCache(server)
    var byUuid = {}
    for (var i = 0; i < list.length; i++) {
      var rec = list[i]
      if (!rec || !rec.uuid || !rec.skinTex) continue
      byUuid[rec.uuid] = rec
    }
    var seen = {}
    var lines = []
    function add(uuid) {
      var key = String(uuid || '')
      if (!key || seen[key]) return
      seen[key] = true
      var r = byUuid[key]
      if (!r) return
      var val = String(r.skinTex || '')
      if (!val) return
      lines.push([key, String(r.name || ''), val, String(r.skinSig || '')].join('|'))
    }
    for (var c = 0; c < S.CATEGORIES.length; c++) {
      var rows = board.rows[S.CATEGORIES[c].id] || []
      for (var k = 0; k < rows.length; k++) add(rows[k].uuid)
    }
    add(meUuid)
    return lines.join('\n')
  }

  function sendRanking(p, msg) {
    var server = null
    try { server = p.server } catch (e) {}
    if (!server) {
      try { server = Utils.getServer() } catch (e2) {}
    }
    if (!server) return
    var board = buildBoard(server)
    var data = boardPacket(board)
    data.msg = String(msg || '')
    var uuid = uuidOf(p)
    data.skins = skinPacketText(server, board, uuid)
    for (var c = 0; c < S.CATEGORIES.length; c++) {
      var id = S.CATEGORIES[c].id
      var all = board.me[id] || []
      var mine = S.rankOfUuid(all, uuid)
      if (mine) {
        data['me_' + id] = [mine.rank, S.toInt(mine.value), String(mine.extra || '')].join('|')
      } else {
        data['me_' + id] = '0|0|'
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
    sendRanking(event.player, '')
  }))

  NetworkEvents.dataReceived(S.PACKET_REFRESH, event => safe('refresh', () => {
    var p = event.player
    if (!p) return
    refreshOnline(p.server)
    sendRanking(p, '방금 갱신했습니다.')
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
          refreshOnline(p.server)
          sendRanking(p, '')
          return 1
        })
        .then(Commands.literal('새로고침')
          .executes(ctx => {
            var p = ctx.source.player
            if (!p) return 0
            refreshOnline(p.server)
            sendRanking(p, '방금 갱신했습니다.')
            return 1
          })
        )
        .then(Commands.literal('기록')
          .executes(ctx => {
            var p = ctx.source.player
            if (!p) return 0
            var list = readCache(p.server)
            var board = buildBoard(p.server)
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
          refreshOnline(p.server)
          sendRanking(p, '')
          return 1
        })
        .then(Commands.literal('top')
          .executes(ctx => {
            var p = ctx.source.player
            if (!p) return 0
            refreshOnline(p.server)
            sendRanking(p, '')
            return 1
          })
        )
    )
  })

  console.info('[Ranking] 서버 랭킹 스크립트 준비 완료 (/랭킹)')
})()
