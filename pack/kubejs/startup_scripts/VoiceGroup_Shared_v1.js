// kubejs/startup_scripts/VoiceGroup_Shared_v1.js
// 그룹 보이스 UI — 서버(VoiceGroup_Server_v1)와 클라(VoiceGroup_Client_v1)가 함께 쓰는 정의.
//   · ` 키로 여는 그룹 보이스 설정·초대·그룹 목록 화면의 패킷 이름 · 탭 · 글자 정리 · 상태 문자열 형식
//   · pv-addon-groups(2.0.0-beta.2) 의 실제 그룹(GroupsApi)과 KubeJS 사이의 약속
//   · 초대(받은/보낸) · 가입 신청 · 그룹 목록 줄 형식
// ※ startup 파일이라 이 파일을 바꾸면 게임을 "재시작"해야 적용된다.
// ※ 접속하는 모든 클라이언트의 kubejs/startup_scripts 에도 같은 파일이 있어야 한다.
//
// 저장/전송 형식 (모두 '|' 로 나눈 한 줄, 줄은 '\n')
//   멤버   : uuid|name|lv|hp|maxHp|online|voiceConn|mic|owner|x|z|dim|skinv|skinsig
//            online   1 = 마인크래프트에 접속 중
//            voiceConn 1 = Plasmo Voice 음성 채팅에 연결됨 (hasVoiceChat)
//            mic      1 = 마이크가 음소거 상태 (Plasmo Voice 가 알려 준 값)
//            owner    1 = 그룹장(소유자)
//   받은초대: inviteShort|groupShort|name|inviter|count|online|private
//            inviteShort = 초대 UUID 앞 8자 — 채팅 [수락] 단추와 화면이 같은 값을 쓴다
//   보낸초대: targetUuid|targetName
//   그룹목록: short|name|ownerName|ownerUuid|count|online|private|status
//            status = member / invited / requested / none
//   온라인 : uuid|name|lv|canInvite|skinv|skinsig
//   신청   : uuid|name|lv
//   문자열 칸은 esc() 로 감싼다 — '%'→%25, '|'→%7C, '~'→%7E, '§' 색코드 제거.
global.VoiceGroupShared = (function () {
  var VERSION = 1

  // 채널 (서버·클라가 같은 상수 이름을 쓴다 — 채널 대조 검사가 이 표현을 그대로 맞춘다)
  var PACKET_STATE = 'vg:state'   // 서버 → 클라 (화면 상태)
  var PACKET_ACT = 'vg:act'       // 클라 → 서버 (모든 동작)

  // 동작 이름 — 서버·클라가 같은 문자열을 쓴다
  var ACT = {
    OPEN: 'open', CLOSE: 'close', PING: 'ping',
    CREATE: 'create',                 // 그룹 만들기 (name, private)
    INVITE: 'invite',                 // 초대 (name)
    CANCEL_INVITE: 'cancel_invite',   // 보낸 초대 취소 (uuid)
    ACCEPT: 'accept',                 // 받은 초대 수락 (id = inviteShort 또는 groupShort)
    DECLINE: 'decline',               // 받은 초대 거절 (id)
    JOIN: 'join',                     // 공개 그룹 바로 가입 (id = groupShort)
    JOIN_REQUEST: 'join_request',     // 비공개 그룹 가입 신청 (id = groupShort)
    REQ_ACCEPT: 'req_accept',         // 들어온 가입 신청 수락 (uuid)
    REQ_DECLINE: 'req_decline',       // 들어온 가입 신청 거절 (uuid)
    LEAVE: 'leave',                   // 그룹 나가기 (그룹원)
    DISBAND: 'disband',               // 그룹 해산 (그룹장)
    KICK: 'kick',                     // 그룹원 내보내기 (uuid)
    TRANSFER: 'transfer',             // 그룹장 위임 (uuid)
    SETTINGS: 'settings',             // 그룹 이름 · 공개/비공개 (name, private)
    VOICE: 'voice',                   // 내 그룹 보이스 켜기/끄기 (on = '1'/'0', 없으면 토글)
    ACT_INIT: 'act_init'              // 내 groups 활성화 입력 모드 1회 자동 설정 완료 표시
  }

  // ───────────────────── Plasmo Voice 그룹 (pv-addon-groups) ─────────────────────
  // 애드온이 서버에 등록하는 활성화 이름 (GroupsAddon.ACTIVATION_NAME = "groups").
  // 클라이언트는 이 활성화의 입력 모드(상속/음성 감지/눌러서 말하기)를 그룹 보이스 창(` 키)에서 바꾼다.
  var PV = {
    ACTIVATION: 'groups',
    LABEL: '그룹 보이스',
    ICON: 'plasmovoice:textures/icons/microphone.png'
  }

  // 입력 모드 — Plasmo Voice ClientActivation$Type 이름 그대로
  var MODES = [
    { id: 'INHERIT', label: '상속', desc: '평소 음성 설정을 그대로 따라 그룹으로도 말합니다' },
    { id: 'VOICE', label: '음성 감지', desc: '목소리가 감지되면 그룹으로 말합니다' },
    { id: 'PUSH_TO_TALK', label: '눌러서 말하기', desc: '정해 둔 키를 누르는 동안만 그룹으로 말합니다' }
  ]

  // 오른쪽 탭 — 순서가 화면 순서 (그룹에 속했을 때)
  var TABS = [
    { id: 'invite', label: '초대하기' },
    { id: 'manage', label: '그룹 관리' },
    { id: 'browse', label: '그룹 목록' },
    { id: 'voice', label: '보이스' }
  ]
  // 그룹에 속하지 않았을 때의 오른쪽 탭
  var TABS_NOGROUP = [
    { id: 'browse', label: '그룹 목록' },
    { id: 'voice', label: '보이스' }
  ]

  var NAME_MIN = 3
  var NAME_MAX = 32

  function modeLabel(id) {
    var s = String(id || '')
    for (var i = 0; i < MODES.length; i++) {
      if (MODES[i].id === s) return MODES[i].label
    }
    return ''
  }

  function modeDesc(id) {
    var s = String(id || '')
    for (var i = 0; i < MODES.length; i++) {
      if (MODES[i].id === s) return MODES[i].desc
    }
    return ''
  }

  // ───────────────────────── 글자 ─────────────────────────
  // '§' 색상 코드와 제어문자를 지운다 — 닉네임·그룹 이름으로 글자색을 바꾸지 못하게.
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

  // 거리(m) — 같은 차원에서만. 다르면 ''
  function distText(dx, dz) {
    var d = Math.sqrt(Number(dx) * Number(dx) + Number(dz) * Number(dz))
    if (!isFinite(d)) return ''
    return Math.round(d) + 'm'
  }

  // 그룹 이름 검사 — 앞뒤 공백 제거, 3~32자 (pv-addon-groups 기본값과 같다)
  function cleanGroupName(name) {
    var s = cleanText(name).replace(/\s+/g, ' ').trim()
    return s
  }

  function validGroupName(name) {
    var s = cleanGroupName(name)
    return s.length >= NAME_MIN && s.length <= NAME_MAX
  }

  // uuid 앞 8자 — 채팅 [수락] 단추와 화면이 같은 값을 쓴다
  function shortId(uuidText) {
    var s = String(uuidText || '').replace(/-/g, '')
    return s.substring(0, 8).toLowerCase()
  }

  // ───────────────────────── 줄 ↔ 객체 ─────────────────────────
  function encMember(m) {
    return [esc(m.uuid), esc(m.name), Math.floor(Number(m.lv) || 0),
      Math.round(Number(m.hp) || 0), Math.round(Number(m.maxHp) || 0),
      m.online ? 1 : 0, m.voiceConn ? 1 : 0, m.mic ? 1 : 0, m.owner ? 1 : 0,
      Math.round(Number(m.x) || 0), Math.round(Number(m.z) || 0),
      esc(m.dim || ''), esc(m.skinv || ''), esc(m.skinsig || '')].join('|')
  }

  function decMember(line) {
    var a = String(line || '').split('|')
    if (a.length < 8) return null
    return {
      uuid: unesc(a[0]), name: unesc(a[1]),
      lv: parseInt(a[2], 10) || 0,
      hp: parseInt(a[3], 10) || 0, maxHp: parseInt(a[4], 10) || 0,
      online: String(a[5]) === '1',
      voiceConn: String(a[6]) === '1',
      mic: String(a[7]) === '1',
      owner: a.length > 8 ? String(a[8]) === '1' : false,
      x: a.length > 9 ? (parseInt(a[9], 10) || 0) : 0,
      z: a.length > 10 ? (parseInt(a[10], 10) || 0) : 0,
      dim: a.length > 11 ? unesc(a[11]) : '',
      skinv: a.length > 12 ? unesc(a[12]) : '',
      skinsig: a.length > 13 ? unesc(a[13]) : ''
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

  // 받은 초대 — inviteShort|groupShort|name|inviter|count|online|private
  function decInvites(text) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var a = String(lines[i]).split('|')
      if (a.length < 5) continue
      out.push({
        id: unesc(a[0]), short: unesc(a[1]), name: unesc(a[2]), inviter: unesc(a[3]),
        count: parseInt(a[4], 10) || 0,
        online: a.length > 5 ? (parseInt(a[5], 10) || 0) : 0,
        isPrivate: a.length > 6 ? String(a[6]) === '1' : false
      })
    }
    return out
  }

  // 보낸 초대 — targetUuid|targetName
  function decSent(text) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      var a = String(lines[i]).split('|')
      if (a.length < 2) continue
      out.push({ uuid: unesc(a[0]), name: unesc(a[1]) })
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

  // 그룹 목록 — short|name|ownerName|ownerUuid|count|online|private|status
  function decGroups(text) {
    var out = []
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var lines = s.split('\n')
    for (var i = 0; i < lines.length; i++) {
      if (!lines[i]) continue
      var a = String(lines[i]).split('|')
      if (a.length < 8) continue
      out.push({
        short: unesc(a[0]), name: unesc(a[1]), owner: unesc(a[2]), ownerUuid: unesc(a[3]),
        count: parseInt(a[4], 10) || 0,
        online: parseInt(a[5], 10) || 0,
        isPrivate: String(a[6]) === '1',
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
    MODES: MODES,
    TABS: TABS,
    TABS_NOGROUP: TABS_NOGROUP,
    NAME_MIN: NAME_MIN,
    NAME_MAX: NAME_MAX,
    modeLabel: modeLabel,
    modeDesc: modeDesc,
    cleanText: cleanText,
    esc: esc,
    unesc: unesc,
    fmtInt: fmtInt,
    hpPercent: hpPercent,
    distText: distText,
    cleanGroupName: cleanGroupName,
    validGroupName: validGroupName,
    shortId: shortId,
    encMember: encMember,
    decMember: decMember,
    decMembers: decMembers,
    decInvites: decInvites,
    decSent: decSent,
    decOnline: decOnline,
    decGroups: decGroups,
    decRequests: decRequests,
    // 다른 스크립트(채팅 우클릭 메뉴 등)가 화면을 열 수 있게 클라이언트가 채우는 그릇
    // (client/server 스크립트는 global 에 새 키를 만들 수 없어 startup 이 그릇만 만든다)
    cli: {}
  }
})()
