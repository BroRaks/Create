// kubejs/startup_scripts/Party_Shared_v2.js
// 파티 UI(모던 글래스) — 서버(Party_Server_v2)와 클라(Party_Client_v2)가 함께 쓰는 정의.
//   · 패킷 이름 · 탭 · 색 팔레트 · 글자 정리 · 상태 문자열 형식(멤버·초대·온라인·동맹)
//   · FTB Teams 실제 값과 화면 표기 사이의 규칙(등급 이름·HP 퍼센트·거리)
//   · v2 (2026-12-17): 파티 전용 보이스 — 동작 이름·Plasmo Voice 활성화 이름·멤버 줄에 보이스 3칸 추가
// ※ startup 파일이라 이 파일을 바꾸면 게임을 "재시작"해야 적용된다.
// ※ 접속하는 모든 클라이언트의 kubejs/startup_scripts 에도 같은 파일이 있어야 한다.
//
// 저장/전송 형식 (모두 '|' 로 나눈 한 줄, 줄은 '\n')
//   멤버   : uuid|name|lv|hp|maxHp|online|x|z|dim|rank|skinv|skinsig|voice|mic|speaking
//            voice    1 = 이 사람이 파티 보이스를 켜 두었다
//            mic      1 = 이 사람이 마이크를 음소거했다 (Plasmo Voice 가 알려 준 값)
//            speaking 1 = 지금 파티 보이스로 말하는 중 (0.8초 안에 음성이 왔다)
//            → 칸이 없는 예전 서버/클라와 섞여도 0 으로 읽는다(뒤에 붙인 칸이라 호환).
//   초대   : teamShort|teamName|inviter|count|color
//   보낸초대: name|teamShort
//   온라인 : uuid|name|lv|canInvite|skinv|skinsig
//   동맹   : uuid|name|teamName
//   문자열 칸은 esc() 로 감싼다 — '%'→%25, '|'→%7C, '~'→%7E, '§' 색코드 제거.
global.PartyShared = (function () {
  var VERSION = 2

  // 채널
  var PACKET_STATE = 'party:state'   // 서버 → 클라 (화면 상태)
  var PACKET_ACT = 'party:act'       // 클라 → 서버 (모든 동작)

  // 동작 이름 — 서버·클라가 같은 문자열을 쓴다
  var ACT = {
    OPEN: 'open', CLOSE: 'close', PING: 'ping',
    CREATE: 'create', INVITE: 'invite', UNINVITE: 'uninvite',
    ACCEPT: 'accept', DECLINE: 'decline',
    KICK: 'kick', TRANSFER: 'transfer', LEAVE: 'leave', DISBAND: 'disband',
    SETTINGS: 'settings', CHUNK: 'chunk',
    ALLY_ADD: 'ally_add', ALLY_REMOVE: 'ally_remove',
    VOICE: 'voice',  // 파티 보이스 켜기/끄기 (msg.on = '1'/'0', 없으면 토글)
    JOIN_REQUEST: 'join_request', // 서버 파티 목록에서 가입 신청 (msg.short)
    REQ_ACCEPT: 'req_accept',     // 들어온 가입 신청 수락 (msg.uuid)
    REQ_DECLINE: 'req_decline',   // 들어온 가입 신청 거절 (msg.uuid)
    FREE_JOIN: 'free_join'        // 공개 파티(바로 가입) 켜기/끄기 (msg.on = '1'/'0')
  }

  // ───────────────────── 파티 보이스 (Plasmo Voice) ─────────────────────
  // 서버가 등록하는 전용 activation 이름. 클라이언트도 같은 이름으로 찾는다.
  //   · 근거리(proximity) 활성화와 별개라 근접 음성은 그대로 동작한다.
  //   · 클라이언트는 이 활성화를 '상속(INHERIT)' 으로 두어, 평소 말할 때(음성 감지/눌러서 말하기)
  //     근접과 파티 양쪽으로 동시에 나간다.
  var PV = {
    ACTIVATION: 'party_voice',
    LABEL: '파티 보이스',
    ICON: 'plasmovoice:textures/icons/microphone.png'
  }

  // 우측 3탭 — 순서가 화면 순서
  var TABS = [
    { id: 'members', label: '멤버' },
    { id: 'invite', label: '초대하기' },
    { id: 'settings', label: '파티 설정' },
    { id: 'browse', label: '파티 목록' }
  ]

  // 파티 색 — FTB Teams COLOR 속성에 그대로 넣는다 (#RRGGBB)
  var COLORS = [
    { hex: '#34D399', name: '민트' },
    { hex: '#2DD4BF', name: '틸' },
    { hex: '#38BDF8', name: '하늘' },
    { hex: '#818CF8', name: '남보라' },
    { hex: '#A78BFA', name: '보라' },
    { hex: '#F59E0B', name: '호박' },
    { hex: '#FB7185', name: '장미' },
    { hex: '#CBD5E1', name: '은색' }
  ]

  var NAME_MIN = 3
  var NAME_MAX = 32
  var DESC_MAX = 80

  // 등급 — FTB TeamRank 의 serialized name 그대로
  function rankLabel(rank) {
    var r = String(rank || '')
    if (r === 'owner') return '파티장'
    if (r === 'officer') return '부파티장'
    if (r === 'member') return '멤버'
    if (r === 'ally') return '동맹'
    if (r === 'invited') return '초대됨'
    return '멤버'
  }

  // ───────────────────────── 글자 ─────────────────────────
  // '§' 색상 코드와 제어문자를 지운다 — 닉네임·파티 이름으로 글자색을 바꾸지 못하게.
  function cleanText(text) {
    var s = String(text === undefined || text === null ? '' : text)
    s = s.replace(/§[0-9a-fk-orx]/gi, '')
    s = s.replace(/§/g, '')
    s = s.replace(/[\u0000-\u001f\u007f]/g, ' ')
    return s
  }

  function esc(text) {
    var s = cleanText(text)
    s = s.replace(/%/g, '%25')
    s = s.replace(/\|/g, '%7C')
    s = s.replace(/~/g, '%7E')
    return s
  }

  function unesc(text) {
    var s = String(text === undefined || text === null ? '' : text)
    s = s.replace(/%(25|7c|7e)/gi, function (m, code) {
      var c = String(code).toLowerCase()
      if (c === '25') return '%'
      if (c === '7c') return '|'
      return '~'
    })
    return cleanText(s)
  }

  // 1234 → 1,234
  function fmtInt(n) {
    var v = Math.floor(Number(n) || 0)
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

  // 체력 0~100 (%) — 최대 체력이 0 이면 0
  function hpPercent(hp, maxHp) {
    var h = Number(hp)
    var m = Number(maxHp)
    if (!isFinite(h) || !isFinite(m) || m <= 0) return 0
    var p = Math.round(h / m * 100)
    if (p < 0) p = 0
    if (p > 100) p = 100
    return p
  }

  // 거리(m) — 같은 차원에서만. 다르면 -1
  function distText(dx, dz) {
    var d = Math.sqrt(Number(dx) * Number(dx) + Number(dz) * Number(dz))
    if (!isFinite(d)) return ''
    return Math.round(d) + 'm'
  }

  // 파티 이름 검사 — 앞뒤 공백 제거, 3~32자
  function cleanPartyName(name) {
    var s = cleanText(name).replace(/\s+/g, ' ').trim()
    return s
  }

  function validPartyName(name) {
    var s = cleanPartyName(name)
    return s.length >= NAME_MIN && s.length <= NAME_MAX
  }

  function validDesc(desc) {
    var s = cleanText(desc).replace(/\s+/g, ' ').trim()
    return s.length <= DESC_MAX
  }

  // 색 hex 문자열 → {r,g,b} / 잘못된 값이면 민트
  function parseHex(hex) {
    var s = String(hex || '').replace('#', '').trim()
    if (!/^[0-9a-fA-F]{6}$/.test(s)) s = '34D399'
    return {
      r: parseInt(s.substring(0, 2), 16),
      g: parseInt(s.substring(2, 4), 16),
      b: parseInt(s.substring(4, 6), 16)
    }
  }

  // 0xRRGGBB(int) → '#RRGGBB'
  function hexOf(rgb) {
    var v = (Number(rgb) || 0) & 0xFFFFFF
    var s = v.toString(16).toUpperCase()
    while (s.length < 6) s = '0' + s
    return '#' + s
  }

  function colorIndexOf(hex) {
    var h = String(hex || '').toUpperCase()
    if (h.charAt(0) !== '#') h = '#' + h
    for (var i = 0; i < COLORS.length; i++) {
      if (String(COLORS[i].hex).toUpperCase() === h) return i
    }
    return 0
  }

  // 팀 uuid 앞 8자 — 채팅 [수락] 버튼과 화면이 같은 값을 쓴다
  function shortId(uuidText) {
    var s = String(uuidText || '').replace(/-/g, '')
    return s.substring(0, 8).toLowerCase()
  }

  // ───────────────────────── 줄 ↔ 객체 ─────────────────────────
  // 16번째 칸 hidden = 1 이면 관전 모드·투명 상태로 위치를 숨긴 파티원 (x·z·dim 은 0/빈 값으로 채워 보낸다).
  // 예전(15칸) 서버/클라와도 호환된다 — 없으면 false.
  function encMember(m) {
    return [esc(m.uuid), esc(m.name), Math.floor(Number(m.lv) || 0),
      Math.round(Number(m.hp) || 0), Math.round(Number(m.maxHp) || 0),
      m.online ? 1 : 0, Math.round(Number(m.x) || 0), Math.round(Number(m.z) || 0),
      esc(m.dim || ''), esc(m.rank || 'member'),
      esc(m.skinv || ''), esc(m.skinsig || ''),
      m.voice ? 1 : 0, m.mic ? 1 : 0, m.speaking ? 1 : 0, m.hidden ? 1 : 0].join('|')
  }

  function decMember(line) {
    var a = String(line || '').split('|')
    if (a.length < 10) return null
    return {
      uuid: unesc(a[0]), name: unesc(a[1]),
      lv: parseInt(a[2], 10) || 0,
      hp: parseInt(a[3], 10) || 0, maxHp: parseInt(a[4], 10) || 0,
      online: String(a[5]) === '1',
      x: parseInt(a[6], 10) || 0, z: parseInt(a[7], 10) || 0,
      dim: unesc(a[8]), rank: unesc(a[9]),
      skinv: a.length > 10 ? unesc(a[10]) : '',
      skinsig: a.length > 11 ? unesc(a[11]) : '',
      voice: a.length > 12 ? String(a[12]) === '1' : false,
      mic: a.length > 13 ? String(a[13]) === '1' : false,
      speaking: a.length > 14 ? String(a[14]) === '1' : false,
      hidden: a.length > 15 ? String(a[15]) === '1' : false
    }
  }

  function decMembers(text) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      if (!lines[i]) continue
      var m = decMember(lines[i])
      if (m && m.uuid) out.push(m)
    }
    return out
  }

  // 초대 — teamShort|teamName|inviter|count|color
  function decInvites(text) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var a = String(lines[i]).split('|')
      if (a.length < 5) continue
      out.push({
        short: unesc(a[0]), name: unesc(a[1]), inviter: unesc(a[2]),
        count: parseInt(a[3], 10) || 0, color: unesc(a[4])
      })
    }
    return out
  }

  // 보낸 초대 — name|teamShort
  function decSent(text) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var a = String(lines[i]).split('|')
      if (a.length < 2) continue
      out.push({ name: unesc(a[0]), short: unesc(a[1]) })
    }
    return out
  }

  // 온라인 후보 — uuid|name|lv|canInvite|skinv|skinsig
  function decOnline(text) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      if (!lines[i]) continue
      var a = String(lines[i]).split('|')
      if (a.length < 6) continue
      out.push({
        uuid: unesc(a[0]), name: unesc(a[1]), lv: parseInt(a[2], 10) || 0,
        canInvite: String(a[3]) === '1',
        skinv: unesc(a[4]), skinsig: unesc(a[5])
      })
    }
    return out
  }

  // 동맹 — uuid|name|teamName
  function decAllies(text) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var a = String(lines[i]).split('|')
      if (a.length < 3) continue
      out.push({ uuid: unesc(a[0]), name: unesc(a[1]), team: unesc(a.slice(2).join('|')) })
    }
    return out
  }

  // 파티 목록 — short|name|ownerName|count|online|color|freeJoin|status
  function decParties(text) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      if (!lines[i]) continue
      var a = String(lines[i]).split('|')
      if (a.length < 8) continue
      out.push({
        short: unesc(a[0]), name: unesc(a[1]), owner: unesc(a[2]),
        count: parseInt(a[3], 10) || 0,
        online: parseInt(a[4], 10) || 0,
        color: unesc(a[5]),
        freeJoin: String(a[6]) === '1',
        status: unesc(a[7])
      })
    }
    return out
  }

  // 들어온 가입 신청 — uuid|name|lv
  function decRequests(text) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      if (!lines[i]) continue
      var a = String(lines[i]).split('|')
      if (a.length < 3) continue
      out.push({ uuid: unesc(a[0]), name: unesc(a[1]), lv: parseInt(a[2], 10) || 0 })
    }
    return out
  }

  return {
    VERSION: VERSION,
    PACKET_STATE: PACKET_STATE,
    PACKET_ACT: PACKET_ACT,
    ACT: ACT,
    PV: PV,
    TABS: TABS,
    COLORS: COLORS,
    NAME_MIN: NAME_MIN,
    NAME_MAX: NAME_MAX,
    DESC_MAX: DESC_MAX,
    rankLabel: rankLabel,
    cleanText: cleanText,
    esc: esc,
    unesc: unesc,
    fmtInt: fmtInt,
    hpPercent: hpPercent,
    distText: distText,
    cleanPartyName: cleanPartyName,
    validPartyName: validPartyName,
    validDesc: validDesc,
    parseHex: parseHex,
    hexOf: hexOf,
    colorIndexOf: colorIndexOf,
    shortId: shortId,
    encMember: encMember,
    decMember: decMember,
    decMembers: decMembers,
    decInvites: decInvites,
    decSent: decSent,
    decOnline: decOnline,
    decAllies: decAllies,
    decParties: decParties,
    decRequests: decRequests
  }
})()
