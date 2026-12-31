// kubejs/server_scripts/RpgBossPartyBoard_Server_v1.js
// 🤝 RRPG 보스 파티 모집 게시판 — 서버 (추가 10종 중 2번 · 2027-01-01)
//
// 형락님 선택(추가 1~5 중 2번): 「보스 파티 모집 게시판 (난이도별 구인 · 원클릭 참가)」
//   → 보스 12종 × 난이도 3단계(쉬움/보통/어려움) 구인 글을 등록/조회/원클릭 참가/취소/마감하고,
//     10분 뒤 자동 만료 · 방장 오프라인/취소 시 자동 마감 · 모집 글은 1인 1개로 제한한다.
//   화면: client_scripts/RpgBossPartyBoard_Client_v1.js (보스 던전 UI 의 [파티 모집] 버튼 → 게시판)
//
// ── 저장하는 것 (server.persistentData 'raks_boss_party_board_v1' · JSON) ─────────────
//   {
//     v: 1,
//     seq: 12,                                 // 글 번호 발급용 (p1, p2, …)
//     p: {
//       p12: {
//         id: 'p12', seq: 12,
//         boss: 'spore', bossName: '균사체 포자 군주',
//         diff: 'normal', diffName: '보통',
//         cap: 4,                         // 목표 인원 2~6명 (방장 1 + 참가자 최대 5)
//         memo: '한 줄 메모',             // 최대 30자
//         owner: '<uuid>', ownerName: '형락',
//         at: 1767200000000, exp: 1767200600000,     // 등록 시각 · 만료 시각 (10분)
//         closed: 0, reason: '', closedAt: 0,        // 0 = 모집 중 · 1 = 마감( reason 'full' 정원 완료 | 'owner' 방장 마감 )
//         members: [ { u: '<uuid>', n: '민수', at: 1767200010000 } ]   // 방장 제외 참가자
//       }
//     }
//   }
//   · 모집 글이 만료·마감·취소·방장 오프라인으로 사라지면 저장소에서 지운다(가짜 글 0).
//   · 정원이 다 차면(방장 1 + 참가자 = cap) 자동으로 '모집 완료'(closed=1 · reason='full')로 마감하고
//     방장·참가자 전원에게 [모집 완료] 알림(게시판 토스트 + 채팅)을 보낸다.
//
// ── 참가 연동 ────────────────────────────────────────────────────────────────────────
//   · FTB 파티 자동 초대/편성은 하지 않는다 — 파티 생성·초대는 Party_Server_v2.js(FTB Teams) 소유이고
//     초대는 접속 중인 플레이어·파티 상한(ServerConfig.MAX_TEAM_SIZE)에 묶여 있어, 여기서 직접 건드리면
//     파티 스크립트와 상태가 어긋난다. 대신 자체 모집 명단(방장 + 참가자)을 보관하고 모집 완료 알림으로 마무리한다.
//
// ── 채널 ────────────────────────────────────────────────────────────────────────────
//   · 'raks:boss_party_req' (클라 → 서버):
//       { act:'open' | 'refresh' }
//       { act:'post',   boss, diff, cap, memo }   (모든 값 문자열)
//       { act:'join',   id }
//       { act:'leave',  id }
//       { act:'cancel', id }                      (방장 · 모집 글 내리기)
//       { act:'close',  id }                      (방장 · 조기 마감)
//       { act:'bye' }                             (게시판 닫음 — 상태 push 중단)
//   · 'raks:boss_party' (서버 → 클라):
//       { act:'state', json:'<보스 목록 + 모집 글 + 내 글 + 내 참가 여부 JSON>' }
//       { act:'notice', kind:'ok'|'joined'|'left'|'done'|'cancel'|'closed'|'expired'|'err', title, line }
//   · 새 명령어·새 키바인드 없음. startup 변경 없음 → 게임 재시작 불필요.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 var 금지 · global 새 키 대입 금지(속성만 채운다).
(function () {
  'use strict'

  var TAG = '[보스파티]'
  var CH_RESP = 'raks:boss_party'
  var CH_REQ = 'raks:boss_party_req'
  var STORE_KEY = 'raks_boss_party_board_v1'
  var TTL_MS = 600000            // 모집 글 수명 10분
  var MEMO_MAX = 30              // 한 줄 메모 최대 30자
  var CAP_MIN = 2                // 목표 인원 최소 2명 (방장 + 1)
  var CAP_MAX = 6                // 목표 인원 최대 6명 (방장 + 5)
  var SWEEP_TICKS = 20           // 1초마다 만료·접속 종료 정리
  var DIFF_ORDER = ['easy', 'normal', 'hard']
  var DIFF_NAMES = { easy: '쉬움', normal: '보통', hard: '어려움' }
  // RRPG 보스 12종 — 보스 처치 기록판(RpgBossRecord_Server_v1.js) 과 같은 키·이름
  var BOSSES = [
    { key: 'spore', name: '균사체 포자 군주' },
    { key: 'knight', name: '강철 기사' },
    { key: 'void', name: '공허의 꽃' },
    { key: 'dragon', name: '삼두 흑요석 드래곤' },
    { key: 'maledictus', name: '말레딕투스' },
    { key: 'ignis', name: '이그니스' },
    { key: 'scylla', name: '스킬라' },
    { key: 'ender_guardian', name: '엔더가디언' },
    { key: 'harbinger', name: '하빈저' },
    { key: 'netherite', name: '네더라이트몬스트로시티' },
    { key: 'remnant', name: '고대유물' },
    { key: 'leviathan', name: '레비아탄' }
  ]
  var BOSS_BY_KEY = {}
  var _bi
  for (_bi = 0; _bi < BOSSES.length; _bi++) BOSS_BY_KEY[BOSSES[_bi].key] = BOSSES[_bi]

  // 게시판을 보고 있는(또는 방금 동작한) 플레이어 — 바뀔 때마다 최신 상태를 밀어 준다 (메모리 전용)
  var VIEWERS = {}

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function safe(label, fn) {
    try { return fn() } catch (e) { warnOnce(label, e); return null }
  }
  function hasOwn(o, k) { return Object.prototype.hasOwnProperty.call(o, k) }

  // ── 도우미 ────────────────────────────────────────────────────────────────────
  function cleanLine(s, maxLen) {
    var t = String(s === undefined || s === null ? '' : s)
    t = t.replace(/§[0-9a-fk-orx]/gi, '')
    t = t.replace(/§/g, '')
    t = t.replace(/[\u0000-\u001f\u007f|]/g, ' ')
    t = t.replace(/\s+/g, ' ')
    t = t.replace(/^\s+|\s+$/g, '')
    if (maxLen > 0 && t.length > maxLen) t = t.substring(0, maxLen)
    return t
  }
  function dStr(d, key) {
    var v = ''
    var t = null
    var raw = ''
    if (!d) return ''
    try {
      if (typeof d.getString === 'function') {
        v = String(d.getString(key) || '')
        if (v) return v
      }
    } catch (e0) {}
    try {
      t = d[key]
      if (t !== undefined && t !== null) {
        raw = String(t)
        if (raw !== '[object Object]') {
          if (raw.length >= 2 && raw.charAt(0) === '"' && raw.charAt(raw.length - 1) === '"') raw = raw.substring(1, raw.length - 1)
          return raw
        }
      }
    } catch (e1) {}
    return ''
  }
  function normDiff(s) {
    var k = String(s === undefined || s === null ? '' : s).replace(/^\s+|\s+$/g, '').toLowerCase()
    if (k === 'easy' || k === '쉬움') return 'easy'
    if (k === 'normal' || k === '보통') return 'normal'
    if (k === 'hard' || k === '어려움') return 'hard'
    return ''
  }
  function uuidOf(p) {
    var u = null
    var s = ''
    if (!p) return ''
    try { u = p.getUUID ? p.getUUID() : p.uuid } catch (e0) { u = null }
    if (!u) return ''
    try {
      s = String(u)
      return (s && s !== '[object Object]') ? s : ''
    } catch (e1) { return '' }
  }
  function nameOf(p) {
    var n = ''
    var x = null
    if (!p) return '플레이어'
    try {
      x = p.getName ? p.getName() : null
      if (x && typeof x.getString === 'function') n = String(x.getString())
      else if (x) n = String(x)
    } catch (e0) { n = '' }
    if (!n) { try { n = String(p.username || p.scoreboardName || '') } catch (e1) { n = '' } }
    n = cleanLine(n, 20)
    return n || '플레이어'
  }
  function collectInto(src, out) {
    var n = 0
    var i = 0
    var it = null
    if (!src) return
    try {
      if (typeof src.size === 'function' && typeof src.get === 'function') {
        n = Number(src.size())
        for (i = 0; i < n; i++) out.push(src.get(i))
        return
      }
    } catch (e0) {}
    try {
      if (src.length !== undefined) {
        for (i = 0; i < src.length; i++) out.push(src[i])
        return
      }
    } catch (e1) {}
    try {
      if (typeof src.iterator === 'function') {
        it = src.iterator()
        while (it.hasNext()) out.push(it.next())
      }
    } catch (e2) {}
  }
  function onlinePlayers(server) {
    var out = []
    if (!server) return out
    try { collectInto(server.players, out) } catch (e1) {}
    if (out.length === 0) { try { collectInto(server.getPlayers ? server.getPlayers() : null, out) } catch (e2) {} }
    if (out.length === 0) { try { collectInto(server.getPlayerList ? server.getPlayerList().getPlayers() : null, out) } catch (e3) {} }
    return out
  }
  function findOnline(server, uid) {
    var list = onlinePlayers(server)
    var i
    if (!uid) return null
    for (i = 0; i < list.length; i++) if (list[i] && uuidOf(list[i]) === uid) return list[i]
    return null
  }

  // ── 저장소 ────────────────────────────────────────────────────────────────────
  function emptyStore() { return { v: 1, seq: 0, p: {} } }
  function loadStore(server) {
    var out = emptyStore()
    var raw = ''
    var parsed = null
    var id = ''
    var post = null
    var keys = null
    var i = 0
    if (!server) return out
    try { raw = String(server.persistentData.getString(STORE_KEY) || '') } catch (e0) { raw = '' }
    if (!raw) return out
    try {
      parsed = JSON.parse(raw)
      if (parsed && typeof parsed === 'object') {
        out = parsed
        if (!out.p || typeof out.p !== 'object') out.p = {}
        if (!isFinite(Number(out.seq)) || Number(out.seq) < 0) out.seq = 0
        out.v = 1
        keys = []
        for (id in out.p) { if (hasOwn(out.p, id)) keys.push(id) }
        for (i = 0; i < keys.length; i++) {
          id = keys[i]
          post = out.p[id]
          if (!post || typeof post !== 'object' || !post.owner) { delete out.p[id]; continue }
          if (!post.members || typeof post.members !== 'object' || typeof post.members.length !== 'number') post.members = []
          if (!post.id) post.id = String(id)
          if (!isFinite(Number(post.cap))) post.cap = CAP_MIN
          if (!isFinite(Number(post.at))) post.at = Date.now()
          if (!isFinite(Number(post.exp))) post.exp = Number(post.at) + TTL_MS
          if (Number(post.seq) > Number(out.seq)) out.seq = Number(post.seq)
        }
      }
    } catch (e1) { out = emptyStore() }
    return out
  }
  function saveStore(server, store) {
    if (!server || !store) return false
    try {
      server.persistentData.putString(STORE_KEY, JSON.stringify(store))
      return true
    } catch (e0) { warnOnce('save', e0); return false }
  }

  // ── 모집 글 도우미 ────────────────────────────────────────────────────────────
  function recount(post) { return 1 + ((post && post.members) ? post.members.length : 0) }
  function labelOf(post) { return '「' + post.bossName + ' · ' + post.diffName + '」' }
  function rosterText(post) {
    var names = [post.ownerName]
    var i = 0
    if (post && post.members) {
      for (i = 0; i < post.members.length; i++) if (post.members[i]) names.push(post.members[i].n)
    }
    return names.join(' · ')
  }
  function memberUids(post) {
    var out = []
    var i = 0
    if (post && post.members) {
      for (i = 0; i < post.members.length; i++) if (post.members[i]) out.push(post.members[i].u)
    }
    return out
  }

  // ── 알림 (게시판 토스트 패킷 + 채팅 한 줄) ────────────────────────────────────
  function noticeTo(server, uid, kind, title, line) {
    var p = findOnline(server, uid)
    if (!p) return false
    try {
      p.sendData(CH_RESP, { act: 'notice', kind: String(kind || 'ok'), title: String(title || ''), line: String(line || '') })
      return true
    } catch (e0) { warnOnce('notice', e0); return false }
  }
  function chatTo(server, uid, msg, detail) {
    var p = findOnline(server, uid)
    if (!p) return false
    try { p.tell(Text.gold(String(msg))) } catch (e0) { try { p.tell(Text.of(String(msg))) } catch (e1) {} }
    if (detail) { try { p.tell(Text.gray(String(detail))) } catch (e2) {} }
    return true
  }
  function notifyRoster(server, post, kind, title, line, chatMsg) {
    var uids = [post.owner].concat(memberUids(post))
    var seen = {}
    var i = 0
    var u = ''
    for (i = 0; i < uids.length; i++) {
      u = uids[i]
      if (!u || seen[u]) continue
      seen[u] = 1
      noticeTo(server, u, kind, title, line)
      if (chatMsg) chatTo(server, u, chatMsg)
    }
  }
  function fail(server, uid, code, title, line) {
    noticeTo(server, uid, 'err', title || '◆ [파티 모집] 요청을 처리하지 못했습니다', line || '')
    return { ok: false, err: code }
  }

  // ── 상태 만들기 ───────────────────────────────────────────────────────────────
  function summarize(post, uid, nowMs, elapsedSec) {
    var members = []
    var joined = false
    var i = 0
    var m = null
    var remMs = Number(post.exp) - nowMs
    var ago = 0
    if (remMs < 0) remMs = 0
    if (post.members) {
      for (i = 0; i < post.members.length; i++) {
        m = post.members[i]
        if (!m) continue
        ago = Math.floor((nowMs - Number(m.at)) / 1000)
        if (!isFinite(ago) || ago < 0) ago = 0
        members.push({ u: m.u, n: m.n, ago: ago })
        if (m.u === uid) joined = true
      }
    }
    ago = Math.floor((nowMs - Number(post.at)) / 1000)
    if (!isFinite(ago) || ago < 0) ago = 0
    return {
      id: post.id, boss: post.boss, bossName: post.bossName,
      diff: post.diff, diffName: post.diffName,
      cap: post.cap, memo: post.memo || '',
      owner: post.owner, ownerName: post.ownerName,
      n: 1 + members.length, members: members,
      joined: joined ? 1 : 0, mine: (post.owner === uid) ? 1 : 0,
      closed: post.closed ? 1 : 0, reason: post.reason || '',
      rem: Math.ceil(remMs / 1000), age: ago, at: post.at, exp: post.exp
    }
  }
  function bossList() {
    var out = []
    var i = 0
    for (i = 0; i < BOSSES.length; i++) out.push({ key: BOSSES[i].key, name: BOSSES[i].name })
    return out
  }
  function diffList() {
    var out = []
    var i = 0
    for (i = 0; i < DIFF_ORDER.length; i++) out.push({ id: DIFF_ORDER[i], name: DIFF_NAMES[DIFF_ORDER[i]] })
    return out
  }
  function buildState(server, uid, myName) {
    var store = loadStore(server)
    var nowMs = Date.now()
    var out = { v: 1, now: nowMs, my: uid || '', myName: myName || '', bosses: bossList(), diffs: diffList(), posts: [], mine: null, total: 0 }
    var ids = []
    var id = ''
    var post = null
    var i = 0
    var j = 0
    var tmp = null
    var active = 0
    for (id in store.p) { if (hasOwn(store.p, id)) ids.push(id) }
    for (i = 0; i < ids.length; i++) {
      post = store.p[ids[i]]
      if (!post) continue
      if (post.owner === uid && !out.mine) out.mine = summarize(post, uid, nowMs)
      if (!post.closed && Number(post.exp) > nowMs) {
        out.posts.push(summarize(post, uid, nowMs))
        active++
      }
    }
    // 최신순 (등록 시각 내림차순 · 같으면 번호 내림차순)
    for (i = 0; i < out.posts.length; i++) {
      for (j = i + 1; j < out.posts.length; j++) {
        if (Number(out.posts[j].at) > Number(out.posts[i].at) ||
            (Number(out.posts[j].at) === Number(out.posts[i].at) && String(out.posts[j].id) > String(out.posts[i].id))) {
          tmp = out.posts[i]; out.posts[i] = out.posts[j]; out.posts[j] = tmp
        }
      }
    }
    out.total = out.posts.length
    return out
  }
  function buildStateJson(server, p, uid, myName) {
    return JSON.stringify(buildState(server, uid, myName))
  }
  function sendStateTo(server, p) {
    var uid = ''
    var json = ''
    if (!p) return false
    uid = uuidOf(p)
    try {
      json = buildStateJson(server, p, uid, nameOf(p))
      p.sendData(CH_RESP, { act: 'state', json: json })
      return true
    } catch (e0) { warnOnce('state', e0); return false }
  }
  function pushToViewers(server) {
    var uid = ''
    var dead = []
    var p = null
    var json = ''
    var sent = 0
    var i = 0
    if (!server) return 0
    for (uid in VIEWERS) {
      if (!hasOwn(VIEWERS, uid)) continue
      p = findOnline(server, uid)
      if (!p) { dead.push(uid); continue }
      try {
        json = buildStateJson(server, p, uid, nameOf(p))
        p.sendData(CH_RESP, { act: 'state', json: json })
        sent++
      } catch (e0) { warnOnce('push', e0) }
    }
    for (i = 0; i < dead.length; i++) delete VIEWERS[dead[i]]
    return sent
  }

  // ── 동작: 등록 ────────────────────────────────────────────────────────────────
  function createPost(server, p, uid, name, d) {
    var bossKey = dStr(d, 'boss')
    var diff = normDiff(dStr(d, 'diff'))
    var cap = parseInt(dStr(d, 'cap'), 10)
    var memo = cleanLine(dStr(d, 'memo'), MEMO_MAX)
    var boss = BOSS_BY_KEY[bossKey] || null
    var store = null
    var id = ''
    var post = null
    var nowMs = Date.now()
    if (!boss) return fail(server, uid, 'bad_boss', '◆ [파티 모집] 등록 실패', '보스를 고를 수 없는 값입니다.')
    if (!diff) return fail(server, uid, 'bad_diff', '◆ [파티 모집] 등록 실패', '난이도는 쉬움 · 보통 · 어려움 중 하나입니다.')
    if (!(cap >= CAP_MIN && cap <= CAP_MAX)) return fail(server, uid, 'bad_cap', '◆ [파티 모집] 등록 실패', '목표 인원은 ' + CAP_MIN + '~' + CAP_MAX + '명입니다.')
    store = loadStore(server)
    for (id in store.p) {
      if (!hasOwn(store.p, id)) continue
      post = store.p[id]
      if (post && post.owner === uid) return fail(server, uid, 'already', '◆ [파티 모집] 이미 모집 중인 글이 있습니다', '한 사람당 모집 글은 1개 — 기존 글을 취소한 뒤 새로 등록하세요.')
    }
    store.seq = (Number(store.seq) || 0) + 1
    id = 'p' + store.seq
    store.p[id] = {
      id: id, seq: store.seq,
      boss: boss.key, bossName: boss.name,
      diff: diff, diffName: DIFF_NAMES[diff],
      cap: cap, memo: memo,
      owner: uid, ownerName: name,
      at: nowMs, exp: nowMs + TTL_MS,
      closed: 0, reason: '', closedAt: 0,
      members: []
    }
    saveStore(server, store)
    noticeTo(server, uid, 'ok', '◆ [파티 모집] 모집 글을 등록했습니다', '「' + boss.name + ' · ' + DIFF_NAMES[diff] + '」 · 목표 ' + cap + '명 · 10분 자동 마감' + (memo ? ' — ' + memo : ''))
    return { ok: true, id: id, act: 'post' }
  }

  // ── 동작: 참가 ────────────────────────────────────────────────────────────────
  function joinPost(server, p, uid, name, id) {
    var store = loadStore(server)
    var post = store.p[id] || null
    var nowMs = Date.now()
    var i = 0
    var total = 0
    var full = false
    var label = ''
    if (!post) return fail(server, uid, 'gone', '◆ [파티 모집] 모집 글이 없습니다', '이미 마감되었거나 취소된 모집입니다.')
    label = labelOf(post)
    if (Number(post.exp) <= nowMs) {
      delete store.p[id]
      saveStore(server, store)
      notifyRoster(server, post, 'expired', '◆ [파티 모집] 모집 만료', label + ' 모집 시간(10분)이 지나 자동 마감되었습니다.', '[보스 파티] ' + label + ' 모집 시간(10분)이 지나 자동 마감되었습니다.')
      return fail(server, uid, 'gone', '◆ [파티 모집] 모집이 만료되었습니다', label + ' 모집 시간(10분)이 지나 자동 마감되었습니다.')
    }
    if (post.owner === uid) return fail(server, uid, 'own', '◆ [파티 모집] 본인 모집 글', '본인 모집 글에는 참가할 수 없습니다.')
    if (post.closed) {
      if (post.reason === 'full') return fail(server, uid, 'full', '◆ [파티 모집] 정원이 가득 찼습니다', label + ' 모집은 ' + post.cap + '/' + post.cap + '명으로 마감되었습니다.')
      return fail(server, uid, 'closed', '◆ [파티 모집] 마감된 모집입니다', '이미 마감된 모집에는 참가할 수 없습니다.')
    }
    for (i = 0; i < post.members.length; i++) {
      if (post.members[i] && post.members[i].u === uid) return fail(server, uid, 'dup', '◆ [파티 모집] 이미 참가한 모집입니다', label + ' 모집에 이미 참가해 있습니다.')
    }
    total = recount(post)
    if (total >= post.cap) {
      post.closed = 1; post.reason = 'full'; post.closedAt = nowMs
      saveStore(server, store)
      return fail(server, uid, 'full', '◆ [파티 모집] 정원이 가득 찼습니다', label + ' 모집은 ' + post.cap + '/' + post.cap + '명으로 마감되었습니다.')
    }
    post.members.push({ u: uid, n: name, at: nowMs })
    total = recount(post)
    full = total >= post.cap
    if (full) { post.closed = 1; post.reason = 'full'; post.closedAt = nowMs }
    saveStore(server, store)
    if (full) {
      // 모집 완료 — 방장 + 참가자 전원에게 토스트 + 채팅 알림
      notifyRoster(server, post, 'done', '◆ [모집 완료] ' + post.bossName + ' · ' + post.diffName,
        post.cap + '/' + post.cap + '명이 모였습니다 — 파티원: ' + rosterText(post),
        '[보스 파티] 모집 완료! ' + label + ' ' + post.cap + '/' + post.cap + '명 — 파티원: ' + rosterText(post))
    } else {
      noticeTo(server, uid, 'ok', '◆ [파티 모집] 참가 완료', label + ' 모집에 참가했습니다. (' + total + '/' + post.cap + '명)')
      chatTo(server, uid, '[보스 파티] ' + label + ' 모집에 참가했습니다. (' + total + '/' + post.cap + '명)')
      noticeTo(server, post.owner, 'joined', '◆ [파티 모집] 새 참가자', name + '님이 ' + label + ' 모집에 참가했습니다. (' + total + '/' + post.cap + '명)')
      chatTo(server, post.owner, '[보스 파티] ' + name + '님이 ' + label + ' 모집에 참가했습니다. (' + total + '/' + post.cap + '명)')
    }
    return { ok: true, id: id, full: full, total: total, cap: post.cap }
  }

  // ── 동작: 참가 취소 ────────────────────────────────────────────────────────────
  function leavePost(server, p, uid, name, id) {
    var store = loadStore(server)
    var post = store.p[id] || null
    var label = ''
    var i = 0
    var idx = -1
    var wasFull = false
    var total = 0
    if (!post) return fail(server, uid, 'gone', '◆ [파티 모집] 모집 글이 없습니다', '이미 마감되었거나 취소된 모집입니다.')
    label = labelOf(post)
    for (i = 0; i < post.members.length; i++) {
      if (post.members[i] && post.members[i].u === uid) { idx = i; break }
    }
    if (idx < 0) {
      if (post.owner === uid) return fail(server, uid, 'not_member', '◆ [파티 모집] 방장입니다', '방장은 [취소]로 모집 글을 내릴 수 있습니다.')
      return fail(server, uid, 'not_member', '◆ [파티 모집] 참가 중이 아닙니다', label + ' 모집에 참가하고 있지 않습니다.')
    }
    post.members.splice(idx, 1)
    wasFull = !!(post.closed && post.reason === 'full')
    if (wasFull) { post.closed = 0; post.reason = ''; post.closedAt = 0 }
    saveStore(server, store)
    total = recount(post)
    noticeTo(server, uid, 'ok', '◆ [파티 모집] 참가 취소', label + ' 모집에서 나왔습니다. (' + total + '/' + post.cap + '명)')
    chatTo(server, uid, '[보스 파티] ' + label + ' 모집에서 나왔습니다. (' + total + '/' + post.cap + '명)')
    noticeTo(server, post.owner, 'left', '◆ [파티 모집] 참가자 이탈', name + '님이 ' + label + ' 모집에서 나갔습니다. (' + total + '/' + post.cap + '명)' + (wasFull ? ' — 한 자리가 비어 다시 모집 중' : ''))
    chatTo(server, post.owner, '[보스 파티] ' + name + '님이 ' + label + ' 모집에서 나갔습니다. (' + total + '/' + post.cap + '명)' + (wasFull ? ' — 다시 모집 중' : ''))
    return { ok: true, id: id, total: total, cap: post.cap, reopened: wasFull }
  }

  // ── 동작: 방장 — 모집 글 내리기(취소) ────────────────────────────────────────
  function cancelPost(server, p, uid, id) {
    var store = loadStore(server)
    var post = store.p[id] || null
    var label = ''
    var uids = []
    var i = 0
    var u = ''
    if (!post) return fail(server, uid, 'gone', '◆ [파티 모집] 모집 글이 없습니다', '이미 마감되었거나 취소된 모집입니다.')
    if (post.owner !== uid) return fail(server, uid, 'not_owner', '◆ [파티 모집] 방장만 취소할 수 있습니다', '이 모집의 방장이 아닙니다.')
    label = labelOf(post)
    delete store.p[id]
    saveStore(server, store)
    uids = memberUids(post)
    for (i = 0; i < uids.length; i++) {
      u = uids[i]
      noticeTo(server, u, 'cancel', '◆ [파티 모집] 모집 취소', '방장이 ' + label + ' 모집을 취소했습니다.')
      chatTo(server, u, '[보스 파티] 방장이 ' + label + ' 모집을 취소했습니다.')
    }
    noticeTo(server, uid, 'ok', '◆ [파티 모집] 모집 취소', label + ' 모집을 내렸습니다.')
    return { ok: true, id: id, act: 'cancel' }
  }

  // ── 동작: 방장 — 조기 마감 ────────────────────────────────────────────────────
  function closePost(server, p, uid, id) {
    var store = loadStore(server)
    var post = store.p[id] || null
    var label = ''
    var total = 0
    var uids = []
    var i = 0
    var u = ''
    if (!post) return fail(server, uid, 'gone', '◆ [파티 모집] 모집 글이 없습니다', '이미 마감되었거나 취소된 모집입니다.')
    if (post.owner !== uid) return fail(server, uid, 'not_owner', '◆ [파티 모집] 방장만 마감할 수 있습니다', '이 모집의 방장이 아닙니다.')
    if (post.closed) return fail(server, uid, 'closed', '◆ [파티 모집] 이미 마감된 모집입니다', labelOf(post) + ' 모집은 이미 마감되었습니다.')
    label = labelOf(post)
    post.closed = 1; post.reason = 'owner'; post.closedAt = Date.now()
    saveStore(server, store)
    total = recount(post)
    uids = memberUids(post)
    for (i = 0; i < uids.length; i++) {
      u = uids[i]
      noticeTo(server, u, 'closed', '◆ [파티 모집] 모집 마감', '방장이 ' + label + ' 모집을 마감했습니다. (' + total + '/' + post.cap + '명)')
      chatTo(server, u, '[보스 파티] 방장이 ' + label + ' 모집을 마감했습니다. (' + total + '/' + post.cap + '명)')
    }
    noticeTo(server, uid, 'ok', '◆ [파티 모집] 모집 마감', label + ' 모집을 마감했습니다. (' + total + '/' + post.cap + '명)')
    return { ok: true, id: id, act: 'close', total: total, cap: post.cap }
  }

  // ── 요청 처리 ─────────────────────────────────────────────────────────────────
  function onRequest(server, p, d) {
    var act = ''
    var uid = ''
    var name = ''
    var res = null
    if (!server || !p) return null
    uid = uuidOf(p)
    if (!uid) return null
    name = nameOf(p)
    act = dStr(d, 'act')
    if (act === 'open' || act === 'refresh') {
      VIEWERS[uid] = 1
      sendStateTo(server, p)
      return { ok: true, act: act }
    }
    if (act === 'bye') { delete VIEWERS[uid]; return { ok: true, act: act } }
    if (act === 'post') res = createPost(server, p, uid, name, d)
    else if (act === 'join') res = joinPost(server, p, uid, name, dStr(d, 'id'))
    else if (act === 'leave') res = leavePost(server, p, uid, name, dStr(d, 'id'))
    else if (act === 'cancel') res = cancelPost(server, p, uid, dStr(d, 'id'))
    else if (act === 'close') res = closePost(server, p, uid, dStr(d, 'id'))
    else return null
    VIEWERS[uid] = 1
    pushToViewers(server)
    return res
  }

  // ── 1초 정리: 만료(10분) · 방장 오프라인 · 참가자 오프라인 ─────────────────────
  function sweep(server, now) {
    var nowMs = isFinite(Number(now)) ? Number(now) : Date.now()
    var store = null
    var list = []
    var online = {}
    var i = 0
    var u = ''
    var changed = 0
    var ids = []
    var id = ''
    var post = null
    var keep = []
    var dropped = []
    var j = 0
    var mem = null
    var wasFull = false
    var total = 0
    var names = []
    if (!server) return 0
    store = loadStore(server)
    list = onlinePlayers(server)
    for (i = 0; i < list.length; i++) { u = uuidOf(list[i]); if (u) online[u] = list[i] }
    for (id in store.p) { if (hasOwn(store.p, id)) ids.push(id) }
    for (i = 0; i < ids.length; i++) {
      id = ids[i]
      post = store.p[id]
      if (!post) { delete store.p[id]; changed++; continue }
      // ① 10분 만료
      if (Number(post.exp) <= nowMs) {
        delete store.p[id]
        notifyRoster(server, post, 'expired', '◆ [파티 모집] 모집 만료', labelOf(post) + ' 모집 시간(10분)이 지나 자동 마감되었습니다.', '[보스 파티] ' + labelOf(post) + ' 모집 시간(10분)이 지나 자동 마감되었습니다.')
        changed++
        continue
      }
      // ② 방장 오프라인 → 자동 마감(글 삭제)
      if (!online[post.owner]) {
        delete store.p[id]
        notifyRoster(server, post, 'closed', '◆ [파티 모집] 모집 자동 마감', '방장 ' + post.ownerName + '님이 접속을 끊어 ' + labelOf(post) + ' 모집이 자동 마감되었습니다.', '[보스 파티] 방장 ' + post.ownerName + '님이 접속을 끊어 ' + labelOf(post) + ' 모집이 자동 마감되었습니다.')
        changed++
        continue
      }
      // ③ 참가자 오프라인 → 명단에서 제거 (정원이었다면 다시 모집 중)
      if (post.members && post.members.length) {
        keep = []
        dropped = []
        for (j = 0; j < post.members.length; j++) {
          mem = post.members[j]
          if (mem && online[mem.u]) keep.push(mem)
          else if (mem) dropped.push(mem)
        }
        if (dropped.length) {
          post.members = keep
          wasFull = !!(post.closed && post.reason === 'full')
          if (wasFull) { post.closed = 0; post.reason = ''; post.closedAt = 0 }
          total = recount(post)
          names = []
          for (j = 0; j < dropped.length; j++) names.push(dropped[j].n)
          noticeTo(server, post.owner, 'left', '◆ [파티 모집] 참가자 접속 종료', names.join(', ') + '님이 접속을 끊어 ' + labelOf(post) + ' 모집 명단에서 빠졌습니다. (' + total + '/' + post.cap + '명)' + (wasFull ? ' — 다시 모집 중' : ''))
          chatTo(server, post.owner, '[보스 파티] ' + names.join(', ') + '님이 접속을 끊어 ' + labelOf(post) + ' 모집 명단에서 빠졌습니다. (' + total + '/' + post.cap + '명)' + (wasFull ? ' — 다시 모집 중' : ''))
          changed++
        }
      }
    }
    // 오프라인 시청자 정리
    dropped = []
    for (u in VIEWERS) { if (hasOwn(VIEWERS, u) && !online[u]) dropped.push(u) }
    for (i = 0; i < dropped.length; i++) delete VIEWERS[dropped[i]]
    if (changed) saveStore(server, store)
    if (changed) pushToViewers(server)
    return changed
  }

  // ── 이벤트 등록 ───────────────────────────────────────────────────────────────
  try {
    NetworkEvents.dataReceived(CH_REQ, function (event) {
      safe('req', function () {
        var p = null
        var srv = null
        var d = null
        try { p = event ? event.player : null } catch (e0) { p = null }
        if (!p) return
        try { srv = event.server } catch (e1) { srv = null }
        if (!srv) { try { srv = p.server } catch (e2) { srv = null } }
        try { d = event.data } catch (e3) { d = null }
        if (!srv) return
        onRequest(srv, p, d)
      })
    })
  } catch (eRegNet) { console.error(TAG + ' ' + CH_REQ + ' 수신기 등록 실패: ' + eRegNet) }

  var TICK_N = 0
  function onTick(event) {
    var server = null
    TICK_N++
    if (TICK_N % SWEEP_TICKS !== 0) return
    try { server = event.server } catch (e0) { server = null }
    if (!server) return
    sweep(server, Date.now())
  }
  try {
    if (typeof ServerEvents !== 'undefined' && ServerEvents && typeof ServerEvents.tick === 'function') {
      ServerEvents.tick(function (event) { safe('tick', function () { onTick(event) }) })
    }
  } catch (eRegTick) { console.error(TAG + ' ServerEvents.tick 등록 실패: ' + eRegTick) }

  // ── API 노출 — startup 이 만든 global.RpgBossSpore 의 '속성'만 채운다 ──────────
  var HOST = (typeof global !== 'undefined' && global) ? global.RpgBossSpore : null
  if (HOST) {
    HOST.partyBoardSrv = {
      VERSION: 1,
      CH_RESP: CH_RESP,
      CH_REQ: CH_REQ,
      STORE_KEY: STORE_KEY,
      TTL_MS: TTL_MS,
      MEMO_MAX: MEMO_MAX,
      CAP_MIN: CAP_MIN,
      CAP_MAX: CAP_MAX,
      DIFF_ORDER: DIFF_ORDER,
      DIFF_NAMES: DIFF_NAMES,
      BOSSES: BOSSES,
      onRequest: onRequest,
      createPost: createPost,
      joinPost: joinPost,
      leavePost: leavePost,
      cancelPost: cancelPost,
      closePost: closePost,
      sweep: sweep,
      loadStore: loadStore,
      saveStore: saveStore,
      buildState: buildState,
      buildStateJson: buildStateJson,
      sendStateTo: sendStateTo,
      pushToViewers: pushToViewers,
      summarize: summarize,
      viewers: function () { var o = []; var k = ''; for (k in VIEWERS) if (hasOwn(VIEWERS, k)) o.push(k); return o },
      clearViewers: function () { var k = ''; for (k in VIEWERS) if (hasOwn(VIEWERS, k)) delete VIEWERS[k] }
    }
  } else {
    console.error(TAG + ' global.RpgBossSpore 없음 — 파티 모집 게시판 API 를 노출하지 못했습니다(게임 재시작 필요).')
  }

  console.info(TAG + ' 서버 v1 준비 완료 — 보스 12종 × 난이도 3단계 모집 글 등록/조회/원클릭 참가/취소/마감 · 10분 자동 만료 · 방장 오프라인 자동 마감 · 1인 1글 (' + CH_REQ + ' / ' + CH_RESP + ')')
})()
