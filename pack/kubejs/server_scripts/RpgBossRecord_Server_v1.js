// kubejs/server_scripts/RpgBossRecord_Server_v1.js
// 🏆 RRPG 보스 처치 기록판 — 서버 (추가 10종 중 5번 · 2027-01-01)
//
// 형락님 선택(추가할 것 1~10 중 5번): 「보스 처치 기록판 (최단 시간 · 최고 DPS · 1등 기록)」
//   → 보스 × 난이도(쉬움/보통/어려움)별 처치 기록을 서버 persistentData JSON 으로 영구 저장하고,
//     보스 처치가 끝나면(= RpgBossDpsMeter_Server_v1.js 의 처치 요약 데이터) 자동으로 갱신한다.
//   화면: client_scripts/RpgBossRecord_Client_v1.js (보스 던전 UI 의 [기록] 버튼 → 보스 처치 기록판)
//
// ── 저장하는 것 (server.persistentData 'raks_boss_record_v1' · JSON) ───────────────
//   {
//     v: 1,
//     b: {
//       <보스 키>: {
//         name: '균사체 포자 군주',
//         diffs: {
//           easy|normal|hard: {
//             time:   { sec: 83.4, party: ['형락','민수'], date: '2027-01-01' } | null,   // 최단 처치 시간
//             dps:    { value: 1234, name: '형락', date: '2027-01-01' } | null,              // 최고 단일(1인) DPS
//             kills:  N,                                                                    // 누적 처치 횟수
//             recent: [ { date, sec, top, topPct, total, n, dps } × 최대 5건 ]              // 최신순
//           }
//         }
//       }
//     }
//   }
//   · 처치 시간(sec) = 이번 전투에서 보스에게 첫 피해가 들어간 순간부터 처치까지 경과(딜 미터기의 sec 과 같은 값).
//   · 최고 DPS(dps.value) = 한 명의 누적 피해 ÷ 경과(최소 1초) — 딜 미터기 표의 1인 DPS 와 같은 식. 가짜 수치 0.
//   · 기록이 없는 보스/난이도는 저장 자체를 만들지 않는다(빈 상태 = 아직 처치 기록 없음).
//
// ── 자동 갱신 흐름 ───────────────────────────────────────────────────────────────
//   ① RpgBossDpsMeter_Server_v1.js onDeath → global.RpgBossSpore.recordSrv.onBossCleared(payload)
//   ② 난이도 판정 — 보스 엔티티 persistentData('rrpg_cl_diff' · 'rrpg_knight_diff' · 'rrpg_void_diff' ·
//      'raks_dragon_diff') → 없으면 균사체 포자 군주는 아레나 좌표(쉬움 -800 · 보통 0 · 어려움 +800)로 판정.
//   ③ 최단 시간(더 짧을 때만)·최고 DPS(더 높을 때만) 갱신 → 최근 5건 맨 앞에 추가(6건째부터 버림) → 저장
//   ④ 신기록(최단 시간 또는 최고 DPS)이면 참가자 중 접속 중인 플레이어에게 'raks:boss_record' { act:'news' } 전송
//      → 클라이언트가 화면 위에 [신기록!] 알림 배지를 띄운다.
//
// ── 채널 ────────────────────────────────────────────────────────────────────────
//   · 'raks:boss_record_req' (클라 → 서버): { act: 'open' | 'refresh' }
//   · 'raks:boss_record'     (서버 → 클라): { act: 'state', json: '<보스 목록 + 저장소 JSON>' }
//                                          { act: 'news', boss, bossName, diff, diffName, newTime:'1'|'0',
//                                            newDps:'1'|'0', sec, dps, dpsName }
//   · 새 명령어·새 키바인드 없음. 저장 키는 기존 server.persistentData 관례를 따른다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 금지(속성만 채운다).
(function () {
  'use strict'

  var TAG = '[보스기록]'
  var CH_REC = 'raks:boss_record'
  var CH_REQ = 'raks:boss_record_req'
  var STORE_KEY = 'raks_boss_record_v1'
  var RECENT_MAX = 5
  var PARTY_MAX = 8
  var DIFF_ORDER = ['easy', 'normal', 'hard']
  var DIFF_NAMES = { easy: '쉬움', normal: '보통', hard: '어려움' }
  // RRPG 보스 12종 — 딜 미터기(RpgBossDpsMeter_Server_v1.js) 의 BOSS_NAMES 와 같은 타입 id·이름
  var BOSSES = [
    { key: 'spore', typeId: 'raks_mobs:spore_lord', name: '균사체 포자 군주' },
    { key: 'knight', typeId: 'mowziesmobs:ferrous_wroughtnaut', name: '강철 기사' },
    { key: 'void', typeId: 'bosses_of_mass_destruction:void_blossom', name: '공허의 꽃' },
    { key: 'dragon', typeId: 'raks_mobs:tri_obsidian_dragon', name: '삼두 흑요석 드래곤' },
    { key: 'maledictus', typeId: 'cataclysm:maledictus', name: '말레딕투스' },
    { key: 'ignis', typeId: 'cataclysm:ignis', name: '이그니스' },
    { key: 'scylla', typeId: 'cataclysm:scylla', name: '스킬라' },
    { key: 'ender_guardian', typeId: 'cataclysm:ender_guardian', name: '엔더가디언' },
    { key: 'harbinger', typeId: 'cataclysm:the_harbinger', name: '하빈저' },
    { key: 'netherite', typeId: 'cataclysm:netherite_monstrosity', name: '네더라이트몬스트로시티' },
    { key: 'remnant', typeId: 'cataclysm:ancient_remnant', name: '고대유물' },
    { key: 'leviathan', typeId: 'cataclysm:the_leviathan', name: '레비아탄' }
  ]
  var BOSS_BY_TYPE = {}
  var BOSS_BY_KEY = {}
  var BOSS_DIFF_KEYS = ['rrpg_cl_diff', 'rrpg_knight_diff', 'rrpg_void_diff', 'raks_dragon_diff']
  var _bi
  for (_bi = 0; _bi < BOSSES.length; _bi++) {
    BOSS_BY_TYPE[BOSSES[_bi].typeId] = BOSSES[_bi]
    BOSS_BY_KEY[BOSSES[_bi].key] = BOSSES[_bi]
  }

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
  }

  // ── 날짜 (Asia/Seoul 기준 YYYY-MM-DD · Attendance_Server 와 같은 방식) ────────
  var LocalDateC = null
  var ZoneIdC = null
  var KST = null
  try {
    LocalDateC = Java.loadClass('java.time.LocalDate')
    ZoneIdC = Java.loadClass('java.time.ZoneId')
    KST = ZoneIdC.of('Asia/Seoul')
  } catch (eDateCls) { LocalDateC = null; ZoneIdC = null; KST = null }

  function pad2(n) { return (n < 10 ? '0' : '') + n }
  function dateKey(nowMs) {
    var t
    var d
    try { if (LocalDateC && KST) return String(LocalDateC.now(KST).toString()) } catch (e0) {}
    try {
      t = Number(nowMs)
      if (!isFinite(t) || t <= 0) t = Date.now()
      d = new Date(t + 9 * 3600 * 1000)
      return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate())
    } catch (e1) {}
    return ''
  }

  // ── 도우미 ──────────────────────────────────────────────────────────────────
  function cleanText(s, maxLen) {
    var t = String(s === undefined || s === null ? '' : s)
    t = t.replace(/[|\n\r]/g, ' ').replace(/^\s+|\s+$/g, '')
    if (maxLen > 0 && t.length > maxLen) t = t.substring(0, maxLen)
    return t
  }
  function numOf(v) {
    var n = Number(v)
    return isFinite(n) ? n : 0
  }
  function looksPlayer(x) {
    if (!x) return false
    try { if (x.player === true) return true } catch (e0) {}
    try { if (x.inventory) return true } catch (e1) {}
    return false
  }
  function uuidOfPlayer(p) {
    var u = null
    try { u = p.getUUID ? p.getUUID() : p.uuid } catch (e0) { u = null }
    if (!u) return ''
    try {
      var s = String(u)
      return (s && s !== '[object Object]') ? s : ''
    } catch (e1) { return '' }
  }
  function normDiffStr(s) {
    var k = String(s === undefined || s === null ? '' : s).replace(/^\s+|\s+$/g, '').toLowerCase()
    if (k === 'easy' || k === '쉬움') return 'easy'
    if (k === 'normal' || k === '보통') return 'normal'
    if (k === 'hard' || k === '어려움') return 'hard'
    return ''
  }
  function pdStr(ent, key) {
    try {
      if (ent && ent.persistentData && typeof ent.persistentData.getString === 'function') {
        return String(ent.persistentData.getString(key) || '')
      }
    } catch (e0) {}
    return ''
  }

  // ── 난이도 판정 ─────────────────────────────────────────────────────────────
  //   강철 기사 rrpg_knight_diff · Cataclysm rrpg_cl_diff · 공허의 꽃 rrpg_void_diff · 드래곤 raks_dragon_diff
  //   균사체 포자 군주는 엔티티에 난이도 표식이 없어 아레나 좌표로 가른다(쉬움 -800 · 보통 0 · 어려움 +800).
  function resolveDiff(p) {
    var ent = p ? p.ent : null
    var i
    var k
    var x
    for (i = 0; i < BOSS_DIFF_KEYS.length; i++) {
      k = normDiffStr(pdStr(ent, BOSS_DIFF_KEYS[i]))
      if (k) return k
    }
    if (p && String(p.typeId || '') === 'raks_mobs:spore_lord') {
      x = numOf(p.x)
      if (isFinite(x)) {
        if (x <= -400) return 'easy'
        if (x >= 400) return 'hard'
        return 'normal'
      }
    }
    return 'normal'
  }

  // ── 저장소 ──────────────────────────────────────────────────────────────────
  function loadStore(server) {
    var out = { v: 1, b: {} }
    var raw = ''
    var parsed = null
    if (!server) return out
    try { raw = String(server.persistentData.getString(STORE_KEY) || '') } catch (e0) { raw = '' }
    if (!raw) return out
    try {
      parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        out = parsed
        if (!out.b || typeof out.b !== 'object') out.b = {}
        out.v = 1
      }
    } catch (e1) { out = { v: 1, b: {} } }
    return out
  }
  function saveStore(server, store) {
    if (!server || !store) return false
    try {
      server.persistentData.putString(STORE_KEY, JSON.stringify(store))
      return true
    } catch (e0) { warnOnce('save', e0); return false }
  }
  function recOf(store, bossKey, bossName, diff) {
    var b
    var r
    if (!store.b[bossKey]) store.b[bossKey] = { name: bossName, diffs: {} }
    b = store.b[bossKey]
    if (!b.name) b.name = bossName
    if (!b.diffs || typeof b.diffs !== 'object') b.diffs = {}
    r = b.diffs[diff]
    if (!r) { r = { time: null, dps: null, kills: 0, recent: [] }; b.diffs[diff] = r }
    if (!r.recent) r.recent = []
    if (typeof r.kills !== 'number' || !isFinite(r.kills)) r.kills = 0
    return r
  }

  // ── 처치 기록 갱신 (딜 미터기 처치 요약 → 자동 호출) ─────────────────────────
  //   p = { server, ent, typeId, name, x, y, z, sec, total, participants:[{uid,name,dmg}], players:[...], now }
  function onBossCleared(p) {
    var server = p ? p.server : null
    var out = null
    var typeId
    var boss
    var bossKey
    var bossName
    var diff
    var sec
    var parts
    var rawList
    var i
    var it
    var dmg
    var nm
    var total
    var sum
    var top
    var topPct
    var denom
    var dpsVal
    var date
    var store
    var rec
    var newTime
    var newDps
    var party
    var plim
    var entry
    var news
    var players
    var j
    var pl
    var uid
    var hitMe
    if (!server || !p) return null
    typeId = String(p.typeId || '')
    boss = BOSS_BY_TYPE[typeId] || null
    bossKey = boss ? boss.key : (typeId || 'unknown')
    bossName = boss ? boss.name : (cleanText(p.name, 32) || typeId || '보스')
    diff = resolveDiff(p)
    sec = Math.round(numOf(p.sec) * 10) / 10
    if (!(sec > 0)) return null
    // 참가자 (피해 > 0) — 딜 미터기의 누적 피해 그대로. 가짜 수치 없음.
    parts = []
    rawList = p.participants || []
    for (i = 0; i < rawList.length; i++) {
      it = rawList[i]
      if (!it) continue
      dmg = numOf(it.dmg)
      if (!(dmg > 0)) continue
      nm = cleanText(it.name, 20) || '플레이어'
      parts.push({ uid: cleanText(it.uid, 40), name: nm, dmg: dmg })
    }
    if (parts.length === 0) return null
    parts.sort(function (a, b) {
      if (b.dmg !== a.dmg) return b.dmg - a.dmg
      return a.name < b.name ? -1 : (a.name > b.name ? 1 : 0)
    })
    total = numOf(p.total)
    if (!(total > 0)) {
      sum = 0
      for (i = 0; i < parts.length; i++) sum += parts[i].dmg
      total = sum
    }
    if (!(total > 0)) return null
    top = parts[0]
    topPct = Math.round((top.dmg / total) * 1000) / 10
    denom = sec > 1.0 ? sec : 1.0
    dpsVal = Math.round(top.dmg / denom)
    date = dateKey(p.now)

    store = loadStore(server)
    rec = recOf(store, bossKey, bossName, diff)
    newTime = false
    newDps = false
    party = []
    plim = parts.length < PARTY_MAX ? parts.length : PARTY_MAX
    for (i = 0; i < plim; i++) party.push(parts[i].name)
    // 최단 처치 시간 — 더 짧을 때만 갱신
    if (!rec.time || sec < numOf(rec.time.sec) - 0.0001) {
      rec.time = { sec: sec, party: party, date: date }
      newTime = true
    }
    // 최고 단일 DPS — 더 높을 때만 갱신
    if (!rec.dps || dpsVal > numOf(rec.dps.value)) {
      rec.dps = { value: dpsVal, name: top.name, date: date }
      newDps = true
    }
    // 최근 처치 5건 — 최신순, 6건째부터 버림
    entry = { date: date, sec: sec, top: top.name, topPct: topPct, total: Math.round(total), n: parts.length, dps: dpsVal }
    rec.recent.splice(0, 0, entry)
    if (rec.recent.length > RECENT_MAX) rec.recent.length = RECENT_MAX
    rec.kills = numOf(rec.kills) + 1
    saveStore(server, store)

    // [신기록!] 알림 — 참가자 중 접속 중인 플레이어에게만
    if (newTime || newDps) {
      news = {
        act: 'news', boss: bossKey, bossName: bossName, diff: diff, diffName: DIFF_NAMES[diff] || diff,
        newTime: newTime ? '1' : '0', newDps: newDps ? '1' : '0',
        sec: sec, dps: dpsVal, dpsName: top.name
      }
      players = p.players || []
      for (j = 0; j < players.length; j++) {
        pl = players[j]
        if (!looksPlayer(pl)) continue
        uid = uuidOfPlayer(pl)
        if (!uid) continue
        hitMe = false
        for (i = 0; i < parts.length; i++) {
          if (parts[i].uid && parts[i].uid === uid) { hitMe = true; break }
        }
        if (!hitMe) continue
        try { pl.sendData(CH_REC, news) } catch (e1) {}
      }
    }
    out = { boss: bossKey, bossName: bossName, diff: diff, newTime: newTime, newDps: newDps, entry: entry }
    return out
  }

  // ── 화면으로 보낼 상태 (보스 목록 + 저장소 JSON) ────────────────────────────
  function buildState(server) {
    var store = loadStore(server)
    var bosses = []
    var i
    var k
    var nm
    for (i = 0; i < BOSSES.length; i++) bosses.push({ key: BOSSES[i].key, name: BOSSES[i].name })
    for (k in store.b) {
      if (!Object.prototype.hasOwnProperty.call(store.b, k)) continue
      if (BOSS_BY_KEY[k]) continue
      nm = (store.b[k] && store.b[k].name) ? String(store.b[k].name) : k
      bosses.push({ key: k, name: nm })
    }
    return JSON.stringify({ bosses: bosses, store: store })
  }
  function sendState(p) {
    var srv = null
    var json = ''
    if (!p) return false
    try { srv = p.server } catch (e0) { srv = null }
    if (!srv) return false
    json = buildState(srv)
    try { p.sendData(CH_REC, { act: 'state', json: json }); return true } catch (e1) { warnOnce('state', e1); return false }
  }

  // ── 요청 수신 (open · refresh) ──────────────────────────────────────────────
  try {
    NetworkEvents.dataReceived(CH_REQ, function (event) {
      safe('req', function () {
        var p = null
        var d = null
        var act = ''
        try { p = event.player } catch (e0) {}
        if (!p) return
        try { d = event.data } catch (e1) { d = null }
        try { if (d && typeof d.getString === 'function') act = String(d.getString('act') || '') } catch (e2) {}
        if (!act && d) { try { act = String(d.act || '') } catch (e3) {} }
        if (act !== 'open' && act !== 'refresh') return
        sendState(p)
      })
    })
  } catch (eReg) { console.error(TAG + ' ' + CH_REQ + ' 수신기 등록 실패: ' + eReg) }

  // ── API 노출 — startup 이 만든 global.RpgBossSpore 의 '속성'만 채운다 ────────
  //   딜 미터기(RpgBossDpsMeter_Server_v1.js)가 처치 시 global.RpgBossSpore.recordSrv.onBossCleared() 를 부른다.
  var HOST = (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null
  if (HOST) {
    HOST.recordSrv = {
      VERSION: 1,
      STORE_KEY: STORE_KEY,
      CH_REC: CH_REC,
      CH_REQ: CH_REQ,
      DIFF_ORDER: DIFF_ORDER,
      DIFF_NAMES: DIFF_NAMES,
      BOSSES: BOSSES,
      RECENT_MAX: RECENT_MAX,
      onBossCleared: onBossCleared,
      buildState: buildState,
      sendState: sendState,
      resolveDiff: resolveDiff,
      loadStore: loadStore,
      saveStore: saveStore,
      dateKey: dateKey
    }
  } else {
    console.error(TAG + ' global.RpgBossSpore 없음 — 처치 기록 API 를 노출하지 못했습니다(게임 재시작 필요).')
  }

  console.info(TAG + ' 서버 v1 준비 완료 — 보스 12종 × 난이도 3단계 최단 시간 · 최고 DPS · 최근 5건 저장(persistentData ' + STORE_KEY + ') · 처치 시 자동 갱신 · 신기록 알림 ' + CH_REC)
})()
