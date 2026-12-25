// kubejs/startup_scripts/SkillTab_Shared_v1.js
// 🎯 인벤토리 스킬 탭 — 공용 정의 (v2 · 2026-12-24 SP 기반 12트리 개편)
//
//   필요: kubejs/startup_scripts/Menu_Shared_v1.js (8탭 독 · MenuCore 다리)
//         kubejs/startup_scripts/RpgSkill_Shared_v1.js (12트리 128스킬 · SP · atLevel)
//         kubejs/startup_scripts/RpgJob_Shared_v1.js · RpgLevel_Shared_v1.js
//   쓰는 곳: server_scripts/SkillTab_Server_v1.js (지정 단축키 발동 · SP 일괄 적용 · 초기화 · 상태 동기화)
//            client_scripts/SkillTab_Client_v1.js (스킬 창 · 빈 단축키 5칸 · +/- 미리보기 · 적용/확인 모달)
//            client_scripts/RpgHud_Client_v1.js (하단 5칸 HUD — SkillTabCore.getSlots())
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 스킬 단축키 슬롯 5칸의 기본값은 \"빈 칸\" 이다 — 미리 채워 두지 않는다.
//     플레이어가 스킬 창에서 SP 를 찍어 보유(스킬 레벨 1 이상)한 스킬만 원하는 슬롯(1~5번)에 직접
//     장착·교체·해제한다. 단축키는 슬롯마다 [키 지정] 으로 정해 클라이언트 로컬 파일
//       게임 폴더/kubejs/config/raks_skill_keys.json
//     에 저장한다(키보드 GLFW 키 코드 또는 마우스 버튼).
//   · 클라 → 서버 채널
//       skilltab:cast          { skill, slot, key }          지정 단축키로 보유 스킬 발동
//       skilltab:batch         { alloc: 'id:lv;id:lv' }      스킬 창 [적용] → 2단계 확인 뒤 한 번에 전송
//                                                             (서버가 skill_batch 원자 검증 — 하나라도 틀리면 0건 반영)
//       skilltab:sync          {}                            스킬 레벨/SP 현재 상태 요청
//       skilltab:reset         { act:'request', bound }      스킬 초기화권 1장으로 전액 환급
//   · 서버 → 클라 채널
//       skilltab:state         { lv:'id:lv;...', level, job, adv, spTotal, spInvested, spAvail, tickets }
//       skilltab:batchresult   { ok, msg, lv, spInvested, spAvail, ... }
//       skilltab:resetresult   { act:'result', kind:'skill', ok, msg, tickets }
//
// ── 저장 키 규약 (서버 persistentData) ─────────────────────────────
//   · 스킬별 투자 레벨: int 'raks_skill_lv_<스킬 id>' (0~5)
//   · 누적 SP 표식:     int 'raks_skill_sp'
//   · 총 SP = (level - 1) × 1 · 가용 SP = 총 SP - 투자 합계
//
// ── 조회 함수 (HUD 등에서 사용) ───────────────────────────────────
//   SkillTabCore.getSlots()              → [{ slot, skill, keyType, keyCode, keyLabel }, ...] 5칸
//   SkillTabCore.getSlot(n)              → 슬롯 하나
//   SkillTabCore.keyLabelOfSlot(n)       → 'R' · '마우스 4' · '' (없음)
//   SkillTabCore.skillOfSlot(n)          → 장착된 스킬 id ('' 이면 빈 슬롯)
//   SkillTabCore.slotOfSkill('fireball') → 장착된 슬롯 번호 (0 이면 미장착)
//   SkillTabCore.bindingOfSkill(id)      → { slot, skill, keyType, keyCode, keyLabel } | null
//   SkillTabCore.parseLvList('a:2;b:1')  → { a: 2, b: 1 }
//   SkillTabCore.cli.*                   → SkillTab_Client_v1.js 가 채운다 (open · close · debug)
//
//   ※ startup 파일이라 바꾸면 게임을 \"재시작\"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿/구조분해 금지 · 8자리 색은 |0.
global.SkillTabCore = (function () {
  var VERSION = 2

  var CH = {
    CAST: 'skilltab:cast',                 // { skill, slot, key }
    SYNC: 'skilltab:sync',                 // {} — 스킬 레벨 · SP 상태 요청
    STATE: 'skilltab:state',               // 서버 → 클라 스킬 레벨 · SP 상태
    BATCH: 'skilltab:batch',               // { alloc: '스킬id:목표레벨;...' } — skill_batch 원자 검증
    BATCH_RESULT: 'skilltab:batchresult',  // 서버 → 클라 { ok, msg, ... }
    RESET: 'skilltab:reset',               // { act:'request', bound }
    RESET_RESULT: 'skilltab:resetresult'   // 서버 → 클라 { act:'result', ok, msg, tickets, kind:'skill' }
  }
  // 스킬 초기화권 아이템 id — 스킬 창의 [스킬 초기화] 버튼으로만 소모한다(우클릭 사용 없음).
  var SKILL_RESET_ITEM = 'kubejs:skill_reset_ticket'
  var K_SKILL_LV_PREFIX = 'raks_skill_lv_'
  var K_SP_TOTAL = 'raks_skill_sp'

  // 클라이언트 로컬 설정 파일 — 게임 폴더 기준 kubejs/config/raks_skill_keys.json
  var CFG_DIR = 'kubejs/config'
  var CFG_FILE = 'raks_skill_keys.json'
  var CFG_VERSION = 1

  // 스킬 단축키 5칸 — 기본은 5칸 전부 빈 칸 (예전처럼 스킬을 미리 채워 두지 않는다)
  var SLOT_COUNT = 5
  var SLOTS = [
    { slot: 1, label: '슬롯 1' },
    { slot: 2, label: '슬롯 2' },
    { slot: 3, label: '슬롯 3' },
    { slot: 4, label: '슬롯 4' },
    { slot: 5, label: '슬롯 5' }
  ]
  // RRPG 전용 물약 퀵슬롯과 겹치는 키 — 키보드 1·2(GLFW 49·50)는 스킬 단축키로 지정할 수 없다
  // K(GLFW 75)는 스킬창(Epic Fight skill_gui) 전용 — 스킬 단축키로 지정할 수 없다 (2026-12-26)
  var RESERVED_KEY_CODES = { 49: '1', 50: '2', 75: 'K' }
  function isReservedKey(keyType, keyCode) {
    if (String(keyType || '') !== 'keyboard') return false
    var code = Math.floor(Number(keyCode) || 0)
    return !!RESERVED_KEY_CODES[code]
  }

  // 키보드 GLFW 키 코드 → 표시 이름 (키 지정 때 이 이름으로 저장한다)
  var KEYBOARD_NAMES = {
    32: '스페이스', 39: "'", 44: ',', 45: '-', 46: '.', 47: '/',
    48: '0', 49: '1', 50: '2', 51: '3', 52: '4', 53: '5', 54: '6', 55: '7', 56: '8', 57: '9',
    59: ';', 61: '=',
    65: 'A', 66: 'B', 67: 'C', 68: 'D', 69: 'E', 70: 'F', 71: 'G', 72: 'H', 73: 'I', 74: 'J',
    75: 'K', 76: 'L', 77: 'M', 78: 'N', 79: 'O', 80: 'P', 81: 'Q', 82: 'R', 83: 'S', 84: 'T',
    85: 'U', 86: 'V', 87: 'W', 88: 'X', 89: 'Y', 90: 'Z',
    91: '[', 92: '\\', 93: ']', 96: '`',
    256: 'ESC', 257: 'Enter', 258: 'Tab', 259: 'Backspace', 260: 'Insert', 261: 'Delete',
    262: '→', 263: '←', 264: '↓', 265: '↑', 266: 'PageUp', 267: 'PageDown',
    268: 'Home', 269: 'End', 280: 'CapsLock',
    290: 'F1', 291: 'F2', 292: 'F3', 293: 'F4', 294: 'F5', 295: 'F6',
    296: 'F7', 297: 'F8', 298: 'F9', 299: 'F10', 300: 'F11', 301: 'F12',
    320: 'Num0', 321: 'Num1', 322: 'Num2', 323: 'Num3', 324: 'Num4',
    325: 'Num5', 326: 'Num6', 327: 'Num7', 328: 'Num8', 329: 'Num9',
    334: 'Num+', 340: 'L-Shift', 341: 'L-Ctrl', 342: 'L-Alt', 343: 'L-Super',
    344: 'R-Shift', 345: 'R-Ctrl', 346: 'R-Alt', 347: 'R-Super'
  }
  // 마우스 버튼(GLFW) → 표시 이름
  var MOUSE_NAMES = {
    0: '마우스 왼쪽', 1: '마우스 오른쪽', 2: '마우스 가운데', 3: '마우스 4', 4: '마우스 5'
  }

  function nowMs() {
    try { var n = Date.now(); if (n) return Number(n) } catch (e) {}
    return 0
  }

  // 키 표시 이름 — 저장된 라벨이 없거나 새 키를 처음 저장할 때 쓴다
  function keyLabel(keyType, keyCode, fallback) {
    var kt = String(keyType || '')
    var code = Math.floor(Number(keyCode) || 0)
    if (kt === 'mouse') {
      if (MOUSE_NAMES[code]) return MOUSE_NAMES[code]
      return '마우스 ' + (code + 1)
    }
    if (kt === 'keyboard') {
      if (KEYBOARD_NAMES[code]) return KEYBOARD_NAMES[code]
      var fb = String(fallback === undefined || fallback === null ? '' : fallback)
      if (fb) return fb
      return '키 ' + code
    }
    return ''
  }

  function emptySlot(n) {
    return { slot: Number(n) || 1, skill: '', keyType: '', keyCode: 0, keyLabel: '' }
  }
  function defaultSlots() {
    var out = []
    for (var i = 0; i < SLOTS.length; i++) out.push(emptySlot(SLOTS[i].slot))
    return out
  }
  function cloneSlot(s) {
    if (!s) return emptySlot(1)
    return {
      slot: Number(s.slot) || 1,
      skill: String(s.skill === undefined || s.skill === null ? '' : s.skill),
      keyType: String(s.keyType === undefined || s.keyType === null ? '' : s.keyType),
      keyCode: Math.floor(Number(s.keyCode) || 0),
      keyLabel: String(s.keyLabel === undefined || s.keyLabel === null ? '' : s.keyLabel)
    }
  }
  // 저장 파일에서 읽은 값 하나를 안전한 슬롯 모양으로 맞춘다
  function normalizeSlot(n, raw) {
    var out = emptySlot(n)
    if (!raw) return out
    try { out.skill = String(raw.skill === undefined || raw.skill === null ? '' : raw.skill).trim() } catch (eS) { out.skill = '' }
    var kt = ''
    try { kt = String(raw.keyType === undefined || raw.keyType === null ? '' : raw.keyType).trim() } catch (eK) { kt = '' }
    if (kt !== 'keyboard' && kt !== 'mouse') kt = ''
    var code = 0
    try { code = Math.floor(Number(raw.keyCode) || 0) } catch (eC) { code = 0 }
    if (kt === 'keyboard' && code <= 0) { kt = ''; code = 0 }
    if (kt === 'mouse' && code < 0) { kt = ''; code = 0 }
    out.keyType = kt
    out.keyCode = kt ? code : 0
    var fb = ''
    try { fb = String(raw.keyLabel === undefined || raw.keyLabel === null ? '' : raw.keyLabel) } catch (eL) { fb = '' }
    out.keyLabel = kt ? keyLabel(kt, code, fb) : ''
    return out
  }

  // ── 스킬 레벨 목록 문자열 <-> 객체 ──────────────────────────────
  //   'fireball:3;shield_rush:1' ↔ { fireball: 3, shield_rush: 1 }   (0 레벨은 빼고 보낸다)
  function formatLvList(map) {
    var parts = []
    var k
    for (k in map) {
      var v = Math.floor(Number(map[k]) || 0)
      if (v > 0) parts.push(String(k) + ':' + v)
    }
    return parts.join(';')
  }
  function parseLvList(text) {
    var out = {}
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var parts = s.split(';')
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i]
      if (!p) continue
      var c = p.lastIndexOf(':')
      if (c <= 0) continue
      var id = p.substring(0, c)
      var v = Math.floor(Number(p.substring(c + 1)) || 0)
      if (v > 0) out[id] = v
    }
    return out
  }
  // skilltab:batch 요청용 — 0(되돌리기) 도 그대로 남긴다. 'w_slash:0;w_bash:2' → { w_slash: 0, w_bash: 2 }
  function parseLvAll(text) {
    var out = {}
    var s = String(text === undefined || text === null ? '' : text)
    if (!s) return out
    var parts = s.split(';')
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i]
      if (!p) continue
      var c = p.lastIndexOf(':')
      if (c <= 0) continue
      var id = p.substring(0, c)
      var n = Number(p.substring(c + 1))
      if (isNaN(n)) continue
      var v = Math.floor(n)
      if (v < 0) v = 0
      out[id] = v
    }
    return out
  }

  // ── 클라이언트 다리 그릇 (SkillTab_Client_v1.js 가 채운다) ─────────
  var cli = {}

  // ── 조회 함수 — HUD 등 다른 화면도 이걸로 현재 슬롯/키를 읽는다 ────
  function getSlots() {
    try {
      if (cli && typeof cli.slotsSnapshot === 'function') {
        var s = cli.slotsSnapshot()
        if (s && s.length) {
          var out = []
          for (var i = 0; i < s.length; i++) out.push(cloneSlot(s[i]))
          return out
        }
      }
    } catch (e0) {}
    return defaultSlots()
  }
  function getSlot(n) {
    var list = getSlots()
    var want = Math.floor(Number(n) || 0)
    for (var i = 0; i < list.length; i++) {
      if (Number(list[i].slot) === want) return list[i]
    }
    return emptySlot(want || 1)
  }
  function keyLabelOfSlot(n) {
    var s = getSlot(n)
    return s ? String(s.keyLabel || '') : ''
  }
  function skillOfSlot(n) {
    var s = getSlot(n)
    return s ? String(s.skill || '') : ''
  }
  function slotOfSkill(skillId) {
    var id = String(skillId === undefined || skillId === null ? '' : skillId)
    if (!id) return 0
    var list = getSlots()
    for (var i = 0; i < list.length; i++) {
      if (list[i].skill === id) return Number(list[i].slot) || 0
    }
    return 0
  }
  function bindingOfSkill(skillId) {
    var id = String(skillId === undefined || skillId === null ? '' : skillId)
    if (!id) return null
    var sl = slotOfSkill(id)
    if (!sl) return null
    var s = getSlot(sl)
    if (!s || !s.skill) return null
    return { slot: sl, skill: s.skill, keyType: s.keyType, keyCode: s.keyCode, keyLabel: s.keyLabel }
  }
  // 스킬 id → 한국어 이름 (RpgSkill 이 없으면 id 그대로)
  function skillNameOf(skillId) {
    var id = String(skillId === undefined || skillId === null ? '' : skillId)
    if (!id) return ''
    try {
      var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
      if (S && typeof S.byId === 'function') {
        var sk = S.byId(id)
        if (sk && sk.name) return String(sk.name)
      }
    } catch (e0) {}
    return id
  }
  // 스킬 id → 소속 트리 id (RpgSkill 이 없으면 '')
  function treeOfSkill(skillId) {
    var id = String(skillId === undefined || skillId === null ? '' : skillId)
    if (!id) return ''
    try {
      var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
      if (S && typeof S.byId === 'function') {
        var sk = S.byId(id)
        if (sk && sk.tree) return String(sk.tree)
      }
    } catch (e0) {}
    return ''
  }

  // 서버 다리 그릇 — RpgSkill_Server_v1.js 가 castByKey · applySkillBatch 를 채우고 SkillTab_Server 가 부른다
  var srv = {}

  return {
    VERSION: VERSION,
    CH: CH,
    SKILL_RESET_ITEM: SKILL_RESET_ITEM,
    K_SKILL_LV_PREFIX: K_SKILL_LV_PREFIX,
    K_SP_TOTAL: K_SP_TOTAL,
    CFG_DIR: CFG_DIR,
    CFG_FILE: CFG_FILE,
    CFG_VERSION: CFG_VERSION,
    SLOT_COUNT: SLOT_COUNT,
    SLOTS: SLOTS,
    RESERVED_KEY_CODES: RESERVED_KEY_CODES,
    isReservedKey: isReservedKey,
    KEYBOARD_NAMES: KEYBOARD_NAMES,
    MOUSE_NAMES: MOUSE_NAMES,
    nowMs: nowMs,
    keyLabel: keyLabel,
    emptySlot: emptySlot,
    defaultSlots: defaultSlots,
    cloneSlot: cloneSlot,
    normalizeSlot: normalizeSlot,
    formatLvList: formatLvList,
    parseLvList: parseLvList,
    parseLvAll: parseLvAll,
    getSlots: getSlots,
    getSlot: getSlot,
    keyLabelOfSlot: keyLabelOfSlot,
    skillOfSlot: skillOfSlot,
    slotOfSkill: slotOfSkill,
    bindingOfSkill: bindingOfSkill,
    skillNameOf: skillNameOf,
    treeOfSkill: treeOfSkill,
    cli: cli,
    srv: srv
  }
})()


// ── 스킬 초기화권 아이템 등록 (kubejs:skill_reset_ticket) ────────────
//   스킬 창의 [스킬 초기화] 버튼으로만 소모된다(우클릭 사용 없음).
//   투자한 스킬·SP 를 전액 환급하고 스킬 단축키 슬롯 5칸을 모두 비운다.
;(function () {
  var ST = (typeof global !== 'undefined' && global) ? global.SkillTabCore : null
  if (!ST) return
  try {
    StartupEvents.registry('item', function (event) {
      try {
        var ticket = event.create('skill_reset_ticket')
        try { ticket.displayName(Text.of('스킬 초기화권')) } catch (eTn1) {
          try { ticket.displayName('스킬 초기화권') } catch (eTn2) {}
        }
        try { ticket.maxStackSize(16) } catch (eTs) {}
        try { ticket.rarity('epic') } catch (eTr) {}
        var ticketTip = '스킬 창의 [스킬 초기화] 버튼으로 사용합니다.\n' +
          '투자한 스킬과 스킬 포인트(SP)를 모두 되돌려 줍니다.\n' +
          '장착한 스킬 단축키 슬롯 5칸도 함께 비워집니다.'
        try { ticket.tooltip(Text.of(ticketTip)) } catch (eTt1) {
          try { ticket.tooltip(ticketTip) } catch (eTt2) {}
        }
      } catch (eTicket) {
        console.error('[스킬탭] 스킬 초기화권 아이템 등록 실패: ' + eTicket)
      }
    })
  } catch (eReg) {
    console.error('[스킬탭] 스킬 초기화권 아이템 등록 실패: ' + eReg)
  }
})()
