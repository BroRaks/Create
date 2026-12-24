// kubejs/startup_scripts/SkillTab_Shared_v1.js
// 🎯 인벤토리 스킬 탭 — 공용 정의 (v1 · 2026-12-22)
//
//   필요: kubejs/startup_scripts/Menu_Shared_v1.js (8탭 독 · MenuCore 다리)
//         kubejs/startup_scripts/RpgSkill_Shared_v1.js (스킬 10종 정의)
//         kubejs/startup_scripts/RpgJob_Shared_v1.js · RpgLevel_Shared_v1.js
//   쓰는 곳: server_scripts/SkillTab_Server_v1.js (지정 단축키 → 스킬 즉시 발동 채널)
//            client_scripts/SkillTab_Client_v1.js (스킬 탭 화면 · 슬롯/단축키 · 로컬 저장)
//            (다른 화면 — HUD 스킬 쿨타임 슬롯 등 — 은 아래 조회 함수로 현재 슬롯/키 라벨을 읽는다)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 스킬 슬롯 2칸(슬롯 1 · 슬롯 2)의 기본값은 "빈 상태 / 없음" 이다.
//     새 단축키를 options.txt · KeyMapping 에 기본 등록하지 않는다.
//   · 단축키는 유저가 스킬 탭의 [키 지정] 으로 직접 정해 클라이언트 로컬 파일
//       게임 폴더/kubejs/config/raks_skill_keys.json
//     에 저장한다 (키보드 GLFW 키 코드 또는 마우스 버튼).
//   · 클라 → 서버 채널 skilltab:cast { skill: '<스킬 id>', slot: 1|2 }
//     → 서버 SkillTab_Server_v1.js 가 RpgSkill 규칙(차원 · 직업 · 해금 · 쿨타임 · 마나 · 무기 제한)을
//       그대로 적용해 즉시 발동한다. 2026-12-24부터 스킬은 이 지정 키로만 발동한다(조건 자동 발동 없음).
//
// ── 조회 함수 (HUD 등에서 사용) ───────────────────────────────────
//   SkillTabCore.getSlots()            → [{ slot, skill, keyType, keyCode, keyLabel }, ...]
//   SkillTabCore.getSlot(n)            → 슬롯 하나
//   SkillTabCore.keyLabelOfSlot(n)     → 'R' · '마우스 4' · '' (없음)
//   SkillTabCore.skillOfSlot(n)        → 장착된 스킬 id ('' 이면 빈 슬롯)
//   SkillTabCore.slotOfSkill('fireball') → 장착된 슬롯 번호 (0 이면 미장착)
//   SkillTabCore.bindingOfSkill(id)    → { slot, skill, keyType, keyCode, keyLabel } | null
//   SkillTabCore.cli.*                 → SkillTab_Client_v1.js 가 채운다 (open · close · debug)
//
//   ※ startup 파일이라 바꾸면 게임을 "재시작"해야 적용됩니다.
//   Rhino 규칙: var 만 · 화살표 함수/템플릿/구조분해 금지 · 8자리 색은 |0.
global.SkillTabCore = (function () {
  var VERSION = 1

  // 클라 → 서버 : 지정 단축키로 스킬 즉시 발동 요청
  // 스킬 초기화는 지정 단축키 발동과 분리된 채널 — 곧 이어질 SP 기반 12트리 스킬 개편도 이 채널·핸들러를 그대로 쓴다.
  var CH = {
    CAST: 'skilltab:cast',              // { skill: '<스킬 id>', slot: 1|2, key: '<라벨>' }
    RESET: 'skilltab:reset',            // 클라 → 서버 { act: 'request', bound: 보유 슬롯에 장착된 스킬 수 }
    RESET_RESULT: 'skilltab:resetresult' // 서버 → 클라 { act: 'result', ok: 1|0, msg, tickets, kind: 'skill' }
  }
  // 스킬 초기화권 아이템 id — 능력치 창 옆 스킬 탭의 [스킬 초기화] 버튼으로만 소모한다(우클릭 사용 없음).
  var SKILL_RESET_ITEM = 'kubejs:skill_reset_ticket'
  // SP 기반 스킬 투자 저장 키 규약 (2026-12-24 — SP 스킬 개편이 이 키를 그대로 쓴다)
  //   · 스킬별 투자 레벨: persistentData int  'raks_skill_lv_<스킬 id>'  (0~5)
  //   · 누적 SP 표식(선택): persistentData int 'raks_skill_sp'
  //   스킬 초기화는 두 키를 모두 0으로 되돌리고 스킬 쿨타임도 비운다 (RpgSkill_Server_v1.js srv.resetSkills).
  var K_SKILL_LV_PREFIX = 'raks_skill_lv_'
  var K_SP_TOTAL = 'raks_skill_sp'

  // 클라이언트 로컬 설정 파일 — 게임 폴더 기준 kubejs/config/raks_skill_keys.json
  //   (KubeJS 가 스크립트에 허용하는 config 저장 폴더 · 패처가 건드리지 않는 사용자 영역)
  var CFG_DIR = 'kubejs/config'
  var CFG_FILE = 'raks_skill_keys.json'
  var CFG_VERSION = 1

  // 저장 트리 구분 — 직업 공통 기본(default) + 도적 단도/쌍도 · 전사 검방/대검 · 궁수 단궁/장궁 · 법사 지팡이/마도서 트리를 따로 저장한다.
  //   (raks_skill_keys.json 의 기존 "slots" 배열은 default 로 그대로 호환)
  var TREE_DEFAULT = 'default'
  var TREE_SINGLE = 'rogue_single'
  var TREE_DUAL = 'rogue_dual'
  var TREE_SHIELD = 'warrior_shield'
  var TREE_GREATSWORD = 'warrior_greatsword'
  var TREE_ARCHER_SHORT = 'archer_shortbow'
  var TREE_ARCHER_LONG = 'archer_longbow'
  var TREE_MAGE_STAFF = 'mage_staff'
  var TREE_MAGE_TOME = 'mage_tome'
  var TREE_SHAMAN_TALISMAN = 'shaman_talisman'
  var TREE_SHAMAN_FAN = 'shaman_fan'
  var TREE_IDS = [TREE_DEFAULT, TREE_SINGLE, TREE_DUAL, TREE_SHIELD, TREE_GREATSWORD, TREE_ARCHER_SHORT, TREE_ARCHER_LONG,
    TREE_MAGE_STAFF, TREE_MAGE_TOME, TREE_SHAMAN_TALISMAN, TREE_SHAMAN_FAN]
  // 전직 8종 이름 (2026-12-24) — 트리 이름도 전직 이름으로 통일
  var TREE_LABELS = {
    'default': '기본', rogue_single: '암살자 트리', rogue_dual: '쌍검사 트리',
    warrior_shield: '수호기사 트리', warrior_greatsword: '광전사 트리',
    archer_shortbow: '레인저 트리', archer_longbow: '저격수 트리',
    mage_staff: '원소술사 트리', mage_tome: '성직자 트리',
    shaman_talisman: '성직자 트리(옛 부적)', shaman_fan: '옛 부채(폐지)'
  }

  // 스킬 슬롯 5칸 — 직업 스킬 5종(Lv.1·5·10·20·30)을 모두 끼울 수 있다 (2026-12-22 상위 스킬 15종 추가)
  var SLOT_COUNT = 5
  var SLOTS = [
    { slot: 1, label: '슬롯 1' },
    { slot: 2, label: '슬롯 2' },
    { slot: 3, label: '슬롯 3' },
    { slot: 4, label: '슬롯 4' },
    { slot: 5, label: '슬롯 5' }
  ]
  // RRPG 전용 물약 퀵슬롯과 겹치는 키 — 키보드 1·2(GLFW 49·50)는 스킬 단축키로 지정할 수 없다
  var RESERVED_KEY_CODES = { 49: '1', 50: '2' }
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

  // ── 클라이언트 다리 그릇 (SkillTab_Client_v1.js 가 채운다) ─────────
  //   cli.open()  스킬 탭 열기 · cli.close() · cli.slotsSnapshot() · cli.debug.*
  var cli = {}

  // ── 트리 조회 도우미 (도적 단도/쌍도 · 전사 검방/대검 · 궁수 단궁/장궁 · 법사 지팡이/마도서 · 도사 부적/부채 분리) ──
  function treeIdOfStyle(style, jobId) {
    var j = String(jobId === undefined || jobId === null ? '' : jobId)
    var st = String(style || '')
    if (j === 'warrior' || st === 'shield' || st === 'greatsword') {
      return (st === 'greatsword') ? TREE_GREATSWORD : TREE_SHIELD
    }
    if (j === 'archer' || st === 'shortbow' || st === 'longbow') {
      return (st === 'longbow') ? TREE_ARCHER_LONG : TREE_ARCHER_SHORT
    }
    if (j === 'mage' || st === 'staff' || st === 'tome') {
      return (st === 'tome') ? TREE_MAGE_TOME : TREE_MAGE_STAFF
    }
    if (j === 'shaman' || st === 'talisman' || st === 'fan') {
      return (st === 'fan') ? TREE_SHAMAN_FAN : TREE_SHAMAN_TALISMAN
    }
    return (st === 'dual') ? TREE_DUAL : TREE_SINGLE
  }
  function styleOfTreeId(treeId) {
    var t = String(treeId === undefined || treeId === null ? '' : treeId)
    if (t === TREE_DUAL) return 'dual'
    if (t === TREE_GREATSWORD) return 'greatsword'
    if (t === TREE_SHIELD) return 'shield'
    if (t === TREE_ARCHER_LONG) return 'longbow'
    if (t === TREE_ARCHER_SHORT) return 'shortbow'
    if (t === TREE_MAGE_TOME) return 'tome'
    if (t === TREE_MAGE_STAFF) return 'staff'
    if (t === TREE_SHAMAN_FAN) return 'fan'
    if (t === TREE_SHAMAN_TALISMAN) return 'talisman'
    return 'single'
  }
  function treeIdOfJobStyle(jobId, style) {
    var j = String(jobId === undefined || jobId === null ? '' : jobId)
    var st = String(style === undefined || style === null ? '' : style)
    if (j === 'rogue') return (st === 'dual') ? TREE_DUAL : TREE_SINGLE
    if (j === 'warrior') return (st === 'greatsword') ? TREE_GREATSWORD : TREE_SHIELD
    if (j === 'archer') return (st === 'longbow') ? TREE_ARCHER_LONG : TREE_ARCHER_SHORT
    if (j === 'mage') return (st === 'tome') ? TREE_MAGE_TOME : TREE_MAGE_STAFF
    if (j === 'shaman') return (st === 'fan') ? TREE_SHAMAN_FAN : TREE_SHAMAN_TALISMAN
    return TREE_DEFAULT
  }
  function treeIdOfJob(jobId, style) {
    return treeIdOfJobStyle(jobId, style)
  }
  function isTreeId(treeId) {
    var t = String(treeId === undefined || treeId === null ? '' : treeId)
    return t === TREE_DEFAULT || t === TREE_SINGLE || t === TREE_DUAL || t === TREE_SHIELD || t === TREE_GREATSWORD ||
      t === TREE_ARCHER_SHORT || t === TREE_ARCHER_LONG || t === TREE_MAGE_STAFF || t === TREE_MAGE_TOME ||
      t === TREE_SHAMAN_TALISMAN || t === TREE_SHAMAN_FAN
  }
  // 스킬 id 가 저장된 트리 — 보통은 id 접미사로 결정되고, 없으면 모든 트리를 차례로 찾는다.
  function preferredTreeOfSkill(skillId) {
    var id = String(skillId === undefined || skillId === null ? '' : skillId)
    if (!id) return TREE_DEFAULT
    var RS = (typeof global !== 'undefined' && global) ? global.RpgRogueStyle : null
    if (RS && typeof RS.isRogueSkillId === 'function') {
      try {
        if (RS.isRogueSkillId(id)) return (RS.styleOfId(id) === 'dual') ? TREE_DUAL : TREE_SINGLE
      } catch (e0) {}
    }
    var WS = (typeof global !== 'undefined' && global) ? global.RpgWarriorStyle : null
    if (WS && typeof WS.isWarriorSkillId === 'function') {
      try {
        if (WS.isWarriorSkillId(id)) return (WS.styleOfId(id) === 'greatsword') ? TREE_GREATSWORD : TREE_SHIELD
      } catch (e1) {}
    }
    var AS = (typeof global !== 'undefined' && global) ? global.RpgArcherStyle : null
    if (AS && typeof AS.isArcherSkillId === 'function') {
      try {
        if (AS.isArcherSkillId(id)) return (AS.styleOfId(id) === 'longbow') ? TREE_ARCHER_LONG : TREE_ARCHER_SHORT
      } catch (e2) {}
    }
    var MS = (typeof global !== 'undefined' && global) ? global.RpgMageStyle : null
    if (MS && typeof MS.isMageStyleSkillId === 'function') {
      try {
        if (MS.isMageStyleSkillId(id)) return (MS.styleOfId(id) === 'tome') ? TREE_MAGE_TOME : TREE_MAGE_STAFF
      } catch (e3) {}
    }
    // 옛 도사 부적 스킬 id 5종은 이제 법사 성직자(마도서) 트리다 — 위 mage 분기에서 이미 처리된다.
    // 옛 도사 부채 스킬(_fan)은 폐지 — 옛 저장에서 해석되지 않으면 default.
    return TREE_DEFAULT
  }

  // ── 조회 함수 — HUD 등 다른 화면도 이걸로 현재 슬롯/키를 읽는다 ────
  //   treeId 를 주면 그 트리(기본·단도·쌍도)를, 생략하면 현재 화면/자세의 슬롯을 읽는다.
  function getSlots(treeId) {
    try {
      if (cli && typeof cli.slotsSnapshot === 'function') {
        var s = treeId ? cli.slotsSnapshot(String(treeId)) : cli.slotsSnapshot()
        if (s && s.length) {
          var out = []
          for (var i = 0; i < s.length; i++) out.push(cloneSlot(s[i]))
          return out
        }
      }
    } catch (e0) {}
    return defaultSlots()
  }
  function getSlot(n, treeId) {
    var list = getSlots(treeId)
    var want = Math.floor(Number(n) || 0)
    for (var i = 0; i < list.length; i++) {
      if (Number(list[i].slot) === want) return list[i]
    }
    return emptySlot(want || 1)
  }
  function keyLabelOfSlot(n, treeId) {
    var s = getSlot(n, treeId)
    return s ? String(s.keyLabel || '') : ''
  }
  function skillOfSlot(n, treeId) {
    var s = getSlot(n, treeId)
    return s ? String(s.skill || '') : ''
  }
  // 스킬이 어느 트리의 몇 번 슬롯에 있는지 찾는다
  function slotAndTreeOfSkill(skillId) {
    var id = String(skillId === undefined || skillId === null ? '' : skillId)
    if (!id) return { slot: 0, treeId: '' }
    var first = preferredTreeOfSkill(id)
    var order = [first]
    if (first !== TREE_DEFAULT) order.push(TREE_DEFAULT)
    if (first !== TREE_SINGLE) order.push(TREE_SINGLE)
    if (first !== TREE_DUAL) order.push(TREE_DUAL)
    if (first !== TREE_SHIELD) order.push(TREE_SHIELD)
    if (first !== TREE_GREATSWORD) order.push(TREE_GREATSWORD)
    if (first !== TREE_ARCHER_SHORT) order.push(TREE_ARCHER_SHORT)
    if (first !== TREE_ARCHER_LONG) order.push(TREE_ARCHER_LONG)
    if (first !== TREE_MAGE_STAFF) order.push(TREE_MAGE_STAFF)
    if (first !== TREE_MAGE_TOME) order.push(TREE_MAGE_TOME)
    if (first !== TREE_SHAMAN_TALISMAN) order.push(TREE_SHAMAN_TALISMAN)
    if (first !== TREE_SHAMAN_FAN) order.push(TREE_SHAMAN_FAN)
    var t, list, i
    for (t = 0; t < order.length; t++) {
      list = getSlots(order[t])
      for (i = 0; i < list.length; i++) {
        if (list[i].skill === id) return { slot: Number(list[i].slot) || 0, treeId: order[t] }
      }
    }
    return { slot: 0, treeId: '' }
  }
  function slotOfSkill(skillId, treeId) {
    if (treeId) {
      var list0 = getSlots(String(treeId))
      var id0 = String(skillId === undefined || skillId === null ? '' : skillId)
      for (var j = 0; j < list0.length; j++) {
        if (list0[j].skill === id0) return Number(list0[j].slot) || 0
      }
      return 0
    }
    return slotAndTreeOfSkill(skillId).slot
  }
  function bindingOfSkill(skillId, treeId) {
    var id = String(skillId === undefined || skillId === null ? '' : skillId)
    if (!id) return null
    var found = treeId ? { slot: slotOfSkill(id, treeId), treeId: String(treeId) } : slotAndTreeOfSkill(id)
    if (!found || !found.slot) return null
    var s = getSlot(found.slot, found.treeId)
    if (!s || !s.skill) return null
    return { slot: found.slot, treeId: found.treeId, skill: s.skill, keyType: s.keyType, keyCode: s.keyCode, keyLabel: s.keyLabel }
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

  // 서버 다리 그릇 — RpgSkill_Server_v1.js 가 castByKey 를 채우고 SkillTab_Server 가 부른다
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
    TREE_DEFAULT: TREE_DEFAULT,
    TREE_SINGLE: TREE_SINGLE,
    TREE_DUAL: TREE_DUAL,
    TREE_SHIELD: TREE_SHIELD,
    TREE_GREATSWORD: TREE_GREATSWORD,
    TREE_ARCHER_SHORT: TREE_ARCHER_SHORT,
    TREE_ARCHER_LONG: TREE_ARCHER_LONG,
    TREE_MAGE_STAFF: TREE_MAGE_STAFF,
    TREE_MAGE_TOME: TREE_MAGE_TOME,
    TREE_SHAMAN_TALISMAN: TREE_SHAMAN_TALISMAN,
    TREE_SHAMAN_FAN: TREE_SHAMAN_FAN,
    TREE_IDS: TREE_IDS,
    TREE_LABELS: TREE_LABELS,
    treeIdOfStyle: treeIdOfStyle,
    styleOfTreeId: styleOfTreeId,
    treeIdOfJob: treeIdOfJob,
    treeIdOfJobStyle: treeIdOfJobStyle,
    isTreeId: isTreeId,
    preferredTreeOfSkill: preferredTreeOfSkill,
    slotAndTreeOfSkill: slotAndTreeOfSkill,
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
    getSlots: getSlots,
    getSlot: getSlot,
    keyLabelOfSlot: keyLabelOfSlot,
    skillOfSlot: skillOfSlot,
    slotOfSkill: slotOfSkill,
    bindingOfSkill: bindingOfSkill,
    skillNameOf: skillNameOf,
    cli: cli,
    srv: srv
  }
})()


// ── 스킬 초기화권 아이템 등록 (kubejs:skill_reset_ticket) ────────────
//   스킬 탭의 [스킬 초기화] 버튼으로만 소모된다(우클릭 사용 없음).
//   투자한 스킬/SP를 0으로 되돌리고 스킬 슬롯 단축키도 비운다.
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
        var ticketTip = '스킬 탭의 [스킬 초기화] 버튼으로 사용합니다.\n' +
          '투자한 스킬과 스킬 포인트(SP)를 모두 되돌려 줍니다.\n' +
          '장착한 스킬 슬롯과 단축키도 함께 비워집니다.'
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
