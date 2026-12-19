// kubejs/startup_scripts/Ranking_Shared_v1.js
// 서버(Ranking_Server_v1)·클라(Ranking_Client_v1)가 함께 쓰는 정의입니다.
//   · 카테고리 목록 · 등수 계산 규칙 · 저장 문자열(캐시/랭킹 표) 형식 · 숫자 표기
// ※ startup 파일이라 이 파일을 바꾸면 게임을 "재시작"해야 적용됩니다.
// ※ 접속하는 모든 클라이언트의 kubejs/startup_scripts 에도 같은 파일이 있어야 합니다.
//
// 저장 형식 (모두 '|' 로 나눈 한 줄, 줄은 '\n' 으로 연결)
//   캐시 1명 : uuid|name|nick|title|titleColor|balance|forgeAll|forgeItem|forgeGrade|lifeTotal|lifeBestId|lifeBestLv|mobKills|playTicks|updated|skinTex|skinSig|bankBal|coinBal
//              (skinTex·skinSig = 접속 중 GameProfile 의 textures 프로퍼티 값/서명 — 랭킹판 캐릭터 얼굴용.
//               balance = bankBal(계좌) + coinBal(보유 실물 코인). bankBal -1 = 아직 모름(예전 저장).
//               예전 15칸·17칸 저장도 그대로 읽는다 — 뒤 칸이 없으면 기본값으로 채운다)
//   표 1줄   : rank|uuid|name|value|extra (예전 형식 — decodeRows 는 계속 읽는다)
//   패킷 표  : rank|신원번호|value|extra + 신원표(uuid|name 를 한 번만) — uuid·이름 반복 전송을 줄인다
//   문자열 칸은 escapeField 로 감싼다: '%'→%25, '|'→%7C, '~'→%7E, '§' 색상 코드는 제거.
//   닉네임·칭호에 구분자가 들어가도 칸이 밀리지 않는다.
global.RankingShared = (function () {
  var VERSION = 1

  // 채널 이름
  var PACKET_OPEN = 'ranking:open'        // 서버 → 클라 (화면 열기 + 데이터)
  var PACKET_REFRESH = 'ranking:refresh'  // 클라 → 서버 (새로고침)

  // 점수판 종류 — 순서가 화면 탭 순서다
  var CATEGORIES = [
    {
      id: 'wealth', label: '자산 왕', short: '자산', icon: 'coin',
      unit: '원', desc: '계좌 + 보유 코인', higher: 'rich'
    },
    {
      id: 'forge', label: '최고 강화', short: '강화', icon: 'anvil',
      unit: '강', desc: '역대 최고 강화 단계', higher: 'high'
    },
    {
      id: 'life', label: '생활 마스터', short: '생활', icon: 'sprout',
      unit: 'Lv', desc: '생활 숙련 종합 레벨', higher: 'high'
    },
    {
      id: 'combat', label: '전투 · 사냥', short: '전투', icon: 'sword',
      unit: '킬', desc: '몬스터 처치 수', higher: 'high'
    },
    {
      id: 'play', label: '플레이 타임', short: '시간', icon: 'hourglass',
      unit: '시간', desc: '누적 접속 시간', higher: 'high'
    }
  ]

  // 생활 숙련 — Life_Shared 가 있으면 그 이름표를 쓰고, 없을 때만 이 표를 쓴다
  //   지금 6종(채광·농사·축산·낚시·요리·사냥) — 제련은 빠졌다.
  //   ※ 실제 이름표는 항상 global.LifeShared.SKILLS 를 먼저 읽는다(skillTable).
  //     곧 추가될 벌목(logging)도 Life_Shared 에만 넣으면 랭킹의 스킬 이름·총합·최고 분야·표시에
  //     자동으로 반영된다 — 여기 사본을 따로 고칠 필요가 없다.
  //     (이 사본에 벌목을 미리 넣으면 Life_Shared 가 6종인 동안 없던 Lv1 이 하나 더해져
  //      총합·최소값이 어긋나므로, Life_Shared 와 같은 6종으로 둔다)
  var SKILL_FALLBACK = [
    { id: 'mining', name: '채광' },
    { id: 'farming', name: '농사' },
    { id: 'husbandry', name: '축산' },
    { id: 'fishing', name: '낚시' },
    { id: 'cooking', name: '요리' },
    { id: 'hunting', name: '사냥' }
  ]

  // 강화 등급 이름 (Forge_Shared_v5 와 같은 이름, 없을 때 쓰는 사본)
  var GRADE_FALLBACK = {
    unidentified: '미확인', normal: '노말', uncommon: '고급', rare: '레어',
    epic: '에픽', unique: '유니크', legendary: '레전드리', mythic: '신화'
  }
  var GRADE_COLOR = {
    unidentified: (0xFF9AA3B2 | 0), normal: (0xFFA8B0BE | 0), uncommon: (0xFF63C08A | 0), rare: (0xFF6FB6FF | 0),
    epic: (0xFFC77DFF | 0), unique: (0xFFFFB23E | 0), legendary: (0xFFFF8A3D | 0), mythic: (0xFFFF5470 | 0)
  }

  var MAX_TOP = 10          // 표에 올리는 인원 (10위와 동점이면 동점자 전원 포함)
  var CACHE_FIELDS = 19     // 지금 저장하는 칸 수 (skinTex·skinSig·bankBal·coinBal 포함)
  var CACHE_MIN_FIELDS = 15 // 예전 저장(스킨 칸 없음)도 읽는다

  // ───────────────────────── 숫자 표기 ─────────────────────────
  function toInt(n) {
    var v = Math.floor(Number(n) || 0)
    if (!isFinite(v)) return 0
    return v
  }

  // 1234567 → 1,234,567
  function fmtInt(n) {
    var v = toInt(n)
    var neg = v < 0
    var s = String(neg ? -v : v)
    var out = ''
    var cnt = 0
    for (var i = s.length - 1; i >= 0; i--) {
      out = s.charAt(i) + out
      cnt++
      if (cnt % 3 === 0 && i > 0) out = ',' + out
    }
    return (neg ? '-' : '') + out
  }

  // 돈 — Shop_Shared_v2.formatMoney 와 같은 규칙(억/만)
  function fmtMoney(n) {
    var v = toInt(n)
    if (v >= 100000000) {
      var eok = Math.floor(v / 100000000)
      var manRest = Math.floor((v % 100000000) / 10000)
      return manRest > 0 ? (eok + '억 ' + fmtInt(manRest) + '만') : (eok + '억')
    }
    if (v >= 1000000) return fmtInt(Math.floor(v / 10000)) + '만'
    return fmtInt(v)
  }

  // 틱(1/20초) → "12시간 34분" / "48분" / "12초"
  function fmtTicks(ticks) {
    var sec = Math.floor(toInt(ticks) / 20)
    if (sec < 60) return sec + '초'
    var min = Math.floor(sec / 60)
    if (min < 60) return min + '분'
    var hour = Math.floor(min / 60)
    var m = min % 60
    if (hour >= 100) return fmtInt(hour) + '시간'
    return m > 0 ? (hour + '시간 ' + m + '분') : (hour + '시간')
  }

  // 카테고리 값 → 화면에 쓰는 문자열
  function fmtValue(catId, value) {
    var v = toInt(value)
    if (catId === 'wealth') return fmtMoney(v) + '원'
    if (catId === 'forge') return '+' + v + '강'
    if (catId === 'life') return '종합 ' + fmtInt(v) + ' Lv'
    if (catId === 'combat') return fmtInt(v) + ' 킬'
    if (catId === 'play') return fmtTicks(v)
    return fmtInt(v)
  }

  function fmtRank(rank) {
    var r = toInt(rank)
    return r > 0 ? (r + '위') : '순위 없음'
  }

  // ───────────────────────── 생활 숙련 ─────────────────────────
  function skillTable() {
    try {
      var ls = global.LifeShared
      if (ls && ls.SKILLS && ls.SKILLS.length) {
        var out = []
        for (var i = 0; i < ls.SKILLS.length; i++) out.push({ id: String(ls.SKILLS[i].id), name: String(ls.SKILLS[i].name) })
        return out
      }
    } catch (e) {}
    return SKILL_FALLBACK
  }

  function skillName(id) {
    var t = skillTable()
    var key = String(id || '')
    for (var i = 0; i < t.length; i++) {
      if (t[i].id === key) return t[i].name
    }
    return key
  }

  // "mining:3:45\nfarming:1:0" → { mining: 3, farming: 1 }
  //   형식이 깨진 줄은 1단계로 본다 (0 으로 떨어뜨려 총합을 망치지 않는다)
  function parseSkillLevels(text) {
    var out = {}
    var t = skillTable()
    for (var i = 0; i < t.length; i++) out[t[i].id] = 1
    var s = String(text === undefined || text === null ? '' : text)
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1)
    var lines = s.split('\n')
    for (var l = 0; l < lines.length; l++) {
      var line = String(lines[l]).trim()
      if (!line) continue
      var parts = line.split(':')
      var id = String(parts[0] || '').trim()
      if (!(id in out)) continue
      var lv = parseInt(parts[1], 10)
      if (isNaN(lv) || lv < 1) lv = 1
      if (lv > 1000) lv = 1000
      out[id] = lv
    }
    return out
  }

  // 총합 + 가장 높은 분야
  function skillSummary(text) {
    var lv = parseSkillLevels(text)
    var t = skillTable()
    var total = 0
    var bestId = ''
    var bestLv = 0
    for (var i = 0; i < t.length; i++) {
      var v = lv[t[i].id] || 1
      total += v
      if (v > bestLv) { bestLv = v; bestId = t[i].id }
    }
    return { total: total, bestId: bestId, bestLv: bestLv }
  }

  function gradeName(id) {
    var key = String(id || '')
    try {
      var fs = global.ForgeShared
      if (fs && typeof fs.gradeName === 'function') return String(fs.gradeName(key))
    } catch (e) {}
    return GRADE_FALLBACK[key] || ''
  }

  function gradeColor(id) {
    return GRADE_COLOR[String(id || '')] || GRADE_COLOR.normal
  }

  // ───────────────────────── 등수 ─────────────────────────
  // 값이 같으면 같은 등수(1,1,3 …). 그 다음 이름 → uuid 순으로 정렬해 순서를 고정한다.
  function compareEntries(a, b) {
    var av = Number(a.value) || 0
    var bv = Number(b.value) || 0
    if (bv !== av) return bv > av ? 1 : -1
    var an = String(a.name || '')
    var bn = String(b.name || '')
    if (an !== bn) return an < bn ? -1 : 1
    var au = String(a.uuid || '')
    var bu = String(b.uuid || '')
    if (au !== bu) return au < bu ? -1 : 1
    return 0
  }

  // 원본을 건드리지 않고 정렬 + 등수 매김한 새 배열을 돌려준다
  function ranked(entries) {
    var arr = []
    for (var i = 0; i < (entries || []).length; i++) {
      var e = entries[i]
      arr.push({
        uuid: String(e.uuid || ''), name: String(e.name || ''),
        value: Number(e.value) || 0, extra: String(e.extra || ''),
        meta: String(e.meta || ''), rank: 0
      })
    }
    arr.sort(compareEntries)
    for (var j = 0; j < arr.length; j++) {
      if (j > 0 && Number(arr[j].value) === Number(arr[j - 1].value)) arr[j].rank = arr[j - 1].rank
      else arr[j].rank = j + 1
    }
    return arr
  }

  function rankOfUuid(list, uuid) {
    var key = String(uuid || '')
    for (var i = 0; i < (list || []).length; i++) {
      if (list[i].uuid === key) return list[i]
    }
    return null
  }

  // ───────────────────────── 문자열 정리 · 이스케이프 ─────────────────────────
  // '§' 색상 코드(§c, §l, §x… 와 홀로 남은 §)와 제어문자를 지운다.
  // 닉네임·칭호에 색상 코드를 넣어 랭킹판 글자색을 바꾸는 것을 막는다.
  function cleanText(text) {
    var s = String(text === undefined || text === null ? '' : text)
    s = s.replace(/§[0-9a-fk-orx]/gi, '')
    s = s.replace(/§/g, '')
    s = s.replace(/[\u0000-\u001f\u007f]/g, ' ')
    return s
  }

  // '|'·'~'·'%' 를 %XX 로 바꿔 구분자 주입으로 칸이 밀리는 것을 막는다.
  function escapeField(text) {
    var s = cleanText(text)
    s = s.replace(/%/g, '%25')
    s = s.replace(/\|/g, '%7C')
    s = s.replace(/~/g, '%7E')
    return s
  }

  // escapeField 의 역변환. 예전 저장(이스케이프 없음)도 그대로 읽힌다
  // (단, 예전 닉네임에 글자 그대로 '%7C' 가 있었다면 '|' 로 읽힌다).
  function unescapeField(text) {
    var s = String(text === undefined || text === null ? '' : text)
    s = s.replace(/%(25|7c|7e)/gi, function (m, code) {
      var c = String(code).toLowerCase()
      if (c === '25') return '%'
      if (c === '7c') return '|'
      return '~'
    })
    return cleanText(s)
  }

  // 생활 랭킹 최소값 — 전 분야 Lv1 이면 총합이 분야 수와 같다.
  // 아무것도 안 한 사람이 전부 이 값으로 동점이 되므로 표에는 올리지 않는다.
  function lifeMinTotal() {
    return skillTable().length
  }

  function isLifeRanked(total) {
    return toInt(total) > lifeMinTotal()
  }

  // 자산 값을 화면 표기 정밀도까지만 남긴다 (100만 이상은 '만' 단위 표기라
  // 만 아래를 버려도 화면은 같고, 정확한 잔액이 다른 클라로 새지 않는다).
  function wealthForDisplay(value) {
    var v = toInt(value)
    if (v >= 1000000) return Math.floor(v / 10000) * 10000
    return v
  }

  // ───────────────────────── 문자열 ↔ 객체 ─────────────────────────
  function encodeRow(e) {
    return [toInt(e.rank), escapeField(e.uuid || ''), escapeField(e.name || ''),
      toInt(e.value), escapeField(e.extra || '')].join('|')
  }

  function decodeRow(line) {
    var a = String(line || '').split('|')
    if (a.length < 5) return null
    // 예전 저장에서 이름에 '|' 가 들어갔던 줄은 칸이 넘친다 —
    // rank·uuid 와 뒤의 value·extra 를 고정하고 가운데를 이름으로 합쳐 복구한다.
    var name = a.length > 5 ? a.slice(2, a.length - 2).join('|') : a[2]
    return {
      rank: parseInt(a[0], 10) || 0, uuid: unescapeField(a[1]), name: unescapeField(name),
      value: parseInt(a[a.length - 2], 10) || 0, extra: unescapeField(a[a.length - 1] || '')
    }
  }

  // 패킷용 표 — uuid·이름은 신원표에 한 번만 싣고 줄마다 번호만 참조한다.
  //   신원표 1줄: uuid|name   표 1줄: rank|신원번호|value|extra
  function encodeIds(ids) {
    var out = []
    for (var i = 0; i < (ids || []).length; i++) {
      out.push(escapeField(ids[i].uuid || '') + '|' + escapeField(ids[i].name || ''))
    }
    return out.join('\n')
  }

  function decodeIds(text) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      if (!lines[i]) continue
      var a = String(lines[i]).split('|')
      out.push({ uuid: unescapeField(a[0] || ''), name: unescapeField(a.slice(1).join('|')) })
    }
    return out
  }

  function encodeRowsIndexed(list, idIndex) {
    var out = []
    for (var i = 0; i < (list || []).length; i++) {
      var e = list[i]
      var idx = idIndex ? idIndex[String(e.uuid || '')] : undefined
      out.push([toInt(e.rank), (idx === undefined ? -1 : toInt(idx)),
        toInt(e.value), escapeField(e.extra || '')].join('|'))
    }
    return out.join('\n')
  }

  function decodeRowsIndexed(text, ids) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var a = String(lines[i]).split('|')
      if (a.length < 4) continue
      var who = (ids || [])[parseInt(a[1], 10)] || { uuid: '', name: '' }
      out.push({
        rank: parseInt(a[0], 10) || 0, uuid: who.uuid, name: who.name,
        value: parseInt(a[2], 10) || 0, extra: unescapeField(a.slice(3).join('|'))
      })
    }
    return out
  }

  function encodeRows(list) {
    var out = []
    for (var i = 0; i < (list || []).length; i++) out.push(encodeRow(list[i]))
    return out.join('\n')
  }

  function decodeRows(text) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var row = decodeRow(lines[i])
      if (row) out.push(row)
    }
    return out
  }

  // 캐시 레코드
  function newRecord(uuid, name) {
    return {
      uuid: String(uuid || ''), name: String(name || ''), nick: String(name || ''),
      title: '', titleColor: '', balance: 0, forgeAll: 0, forgeItem: '', forgeGrade: '',
      lifeTotal: 0, lifeBestId: '', lifeBestLv: 0, mobKills: 0, playTicks: 0, updated: 0,
      skinTex: '', skinSig: '', bankBal: -1, coinBal: 0
    }
  }

  function encodeRecord(r) {
    return [escapeField(r.uuid || ''), escapeField(r.name || ''), escapeField(r.nick || ''),
      escapeField(r.title || ''), escapeField(r.titleColor || ''), toInt(r.balance),
      toInt(r.forgeAll), escapeField(r.forgeItem || ''), escapeField(r.forgeGrade || ''),
      toInt(r.lifeTotal), escapeField(r.lifeBestId || ''), toInt(r.lifeBestLv),
      toInt(r.mobKills), toInt(r.playTicks), toInt(r.updated),
      escapeField(r.skinTex || ''), escapeField(r.skinSig || ''),
      (r.bankBal === undefined || r.bankBal === null ? -1 : toInt(r.bankBal)),
      toInt(r.coinBal)].join('|')
  }

  function isIntField(v) {
    return /^-?\d+$/.test(String(v === undefined || v === null ? '' : v).trim())
  }

  function decodeRecord(line) {
    var raw = String(line || '').split('|')
    if (raw.length < CACHE_MIN_FIELDS) return null
    // 예전 저장에서 닉네임·칭호에 '|' 가 들어갔던 줄은 칸이 넘친다.
    // 칸 수 후보(19=지금, 17=스킨까지, 15=최초)를 숫자 칸 위치가 맞는 것으로 골라
    // 넘친 가운데 칸을 닉네임으로 합친다. 숫자 칸이 밀리지 않는 게 핵심이다.
    var a = null
    var candidates = [CACHE_FIELDS, 17, CACHE_MIN_FIELDS]
    for (var ci = 0; ci < candidates.length && !a; ci++) {
      var total = candidates[ci]
      if (raw.length < total) continue
      var tailCount = total - 5
      var mid = raw.slice(2, raw.length - tailCount)
      var nick = mid.slice(0, Math.max(1, mid.length - 2)).join('|')
      var title = mid.length >= 2 ? mid[mid.length - 2] : ''
      var titleColor = mid.length >= 1 ? mid[mid.length - 1] : ''
      var trial = [raw[0], raw[1], nick, title, titleColor].concat(raw.slice(raw.length - tailCount))
      // balance·forgeAll·lifeTotal·lifeBestLv·mobKills·playTicks·updated 가 숫자여야 한다
      var numericIdx = [5, 6, 9, 11, 12, 13, 14]
      var ok = true
      for (var ni = 0; ni < numericIdx.length; ni++) {
        if (!isIntField(trial[numericIdx[ni]])) { ok = false; break }
      }
      if (ok) a = trial
    }
    if (!a) return null
    var r = newRecord(unescapeField(a[0]), unescapeField(a[1]))
    r.nick = unescapeField(a[2] || '') || r.name
    r.title = unescapeField(a[3] || '')
    r.titleColor = unescapeField(a[4] || '')
    r.balance = parseInt(a[5], 10) || 0
    r.forgeAll = parseInt(a[6], 10) || 0
    r.forgeItem = unescapeField(a[7] || '')
    r.forgeGrade = unescapeField(a[8] || '')
    r.lifeTotal = parseInt(a[9], 10) || 0
    r.lifeBestId = unescapeField(a[10] || '')
    r.lifeBestLv = parseInt(a[11], 10) || 0
    r.mobKills = parseInt(a[12], 10) || 0
    r.playTicks = parseInt(a[13], 10) || 0
    r.updated = parseInt(a[14], 10) || 0
    r.skinTex = a.length > 15 ? unescapeField(a[15] || '') : ''
    r.skinSig = a.length > 16 ? unescapeField(a[16] || '') : ''
    r.bankBal = a.length > 17 ? parseInt(a[17], 10) : -1
    if (isNaN(r.bankBal)) r.bankBal = -1
    r.coinBal = a.length > 18 ? (parseInt(a[18], 10) || 0) : 0
    return r
  }

  function encodeCache(list) {
    var out = []
    for (var i = 0; i < (list || []).length; i++) out.push(encodeRecord(list[i]))
    return out.join('\n')
  }

  function decodeCache(text) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var rec = decodeRecord(lines[i])
      if (rec && rec.uuid) out.push(rec)
    }
    return out
  }

  // 표시 이름 — 칭호가 있으면 앞에 붙인다
  function displayName(nick, title) {
    var n = cleanText(nick || '')
    var t = cleanText(title || '')
    if (t && t !== '없음') return '[' + t + '] ' + n
    return n
  }

  // 카테고리 정의 찾기
  function category(id) {
    var key = String(id || '')
    for (var i = 0; i < CATEGORIES.length; i++) {
      if (CATEGORIES[i].id === key) return CATEGORIES[i]
    }
    return CATEGORIES[0]
  }

  return {
    VERSION: VERSION,
    PACKET_OPEN: PACKET_OPEN,
    PACKET_REFRESH: PACKET_REFRESH,
    CATEGORIES: CATEGORIES,
    MAX_TOP: MAX_TOP,
    CACHE_FIELDS: CACHE_FIELDS,
    CACHE_MIN_FIELDS: CACHE_MIN_FIELDS,
    GRADE_FALLBACK: GRADE_FALLBACK,
    toInt: toInt,
    fmtInt: fmtInt,
    fmtMoney: fmtMoney,
    fmtTicks: fmtTicks,
    fmtValue: fmtValue,
    fmtRank: fmtRank,
    skillTable: skillTable,
    skillName: skillName,
    parseSkillLevels: parseSkillLevels,
    skillSummary: skillSummary,
    gradeName: gradeName,
    gradeColor: gradeColor,
    compareEntries: compareEntries,
    ranked: ranked,
    rankOfUuid: rankOfUuid,
    encodeRow: encodeRow,
    decodeRow: decodeRow,
    encodeRows: encodeRows,
    decodeRows: decodeRows,
    cleanText: cleanText,
    escapeField: escapeField,
    unescapeField: unescapeField,
    lifeMinTotal: lifeMinTotal,
    isLifeRanked: isLifeRanked,
    wealthForDisplay: wealthForDisplay,
    encodeIds: encodeIds,
    decodeIds: decodeIds,
    encodeRowsIndexed: encodeRowsIndexed,
    decodeRowsIndexed: decodeRowsIndexed,
    newRecord: newRecord,
    encodeRecord: encodeRecord,
    decodeRecord: decodeRecord,
    encodeCache: encodeCache,
    decodeCache: decodeCache,
    displayName: displayName,
    category: category
  }
})()
