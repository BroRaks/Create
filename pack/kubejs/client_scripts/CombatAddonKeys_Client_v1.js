// kubejs/client_scripts/CombatAddonKeys_Client_v1.js
// v1 (2026-12-25) — 새 전투 애드온(Epic Fight · Invincible Lib · Sword Soaring · FDLib) 키바인드 '지정 안 함'
// v2 (2026-12-28) — Block Factory's Bosses Dodge Roll 해제 추가 (key.block_factorys_bosses.dodge_roll · 기본 Z)
// v3 (2026-12-29) — 형락님 "dodge roll 은 아예 제거시켜 키" → "모험에서도"
//   · key.block_factorys_bosses.dodge_roll 은 현재 키가 무엇이든(기본 Z · 유저가 바꾼 다른 키 포함) 항상 key.keyboard.unknown 으로 고정한다.
//   · 20틱마다/접속 때만 보던 1회 정리를 넘어, 매 틱 enforceDodgeUnbound() 가 계속 지킨다 —
//     키 설정 화면에서 다시 지정해도 다음 틱에 바로 unknown 으로 되돌리고 저장한다 (생활·모험·보스 월드 전부).
//   · 서버 쪽 차단은 server_scripts/BfbDodgeBlock_Server_v1.js 가 RollAttachment.isRolling() 을 매 틱 감지해 즉시 롤을 취소한다.
//   · Epic Fight 자체 회피(key.epicfight.dodge = 왼쪽 Alt)와 스킬 키는 건드리지 않는다.
//   · 예외: key.epicfight.dodge = 왼쪽 Alt — 형락님 "Epic Fight 회피기 Alt 키로 지정해두고"
//   · K 키 스킬창은 Epic Fight 스킬창이 아니라 자체 스킬창이다 (2026-12-26 정정).
//     Epic skill_gui 는 '지정 안 함'으로 되돌리고, K 입력은 SkillTab_Client_v1.js 가 직접 본다.
//
// ── 왜 이 파일이 필요한가 (ArmourersKeys_Client_v1.js 와 같은 패턴) ──
//   · pack/options.txt 에 모든 새 키매핑을 key.keyboard.unknown 으로 넣어 두었다(새 설치 기본값).
//   · 이미 options.txt 가 있는 유저 PC 는 패처가 보존하므로 이 줄들이 없고,
//     모드가 처음 로드될 때 모드 기본값(R 전환 · G 락온 · Space 무브 스킬 · 좌/우/중클릭 전투 · Y 이모트 · K 스킬창 …)으로 등록된다.
//   · 그래서 실행 중에 모드 기본값으로 남아 있는 그 키매핑들을 key.keyboard.unknown 으로 풀어 준다.
//   · 키 이름·기본 키는 실제 jar 바이트코드에서 확인했다(2026-12-25):
//       Epic Fight 21.18.0  yesman.epicfight.client.input.EpicFightKeyMappings — 15개
//         (show_tooltip=왼쪽Shift · skill_gui=K · config=없음 · emote=Y · dodge=왼쪽Alt · guard=우클릭 ·
//          attack=좌클릭 · weapon_innate_skill=좌클릭 · mover_skill=Space · switch_mode=R · lock_on=G ·
//          lock_on_shift_left=← · lock_on_shift_right=→ · lock_on_shift_freely=휠클릭 · switch_vanilla_model_debug=없음)
//       Invincible Lib 21.15.8.2  com.p1nero.invincible.client.InvincibleKeyMappings — key1..4 (좌클릭·우클릭·마우스4·마우스5)
//       Sword Soaring 21.14.2.5   net.p1nero.ss.client.keymapping.SwordSoaringKeyMappings — 5개
//         (take_off=Space · switch_mode=Tab · acceleration=Space · sword_skill=Ctrl+우클릭 · sword_back=마우스5)
//       FDLib 1.0.9  com.finderfeed.fdlib.init.FDClientModEvents — fdlib.key.end_cutscene=J
//       Block Factory's Bosses 2.1.2  net.unusual.block_factorys_bosses.init.BossesRiseKeyMappings — 1개
//         (key.block_factorys_bosses.dodge_roll = Z · jar 안의 유일한 키매핑. LangProvider·LangGen 은 이름만 참조)
//       Weapons of Miracles 2.0.178 — 자체 키매핑 없음(EFEpicfightKeyMappings 는 빈 클래스)
//   · 유저가 게임 설정에서 이 키를 모드 기본값이 아닌 다른 키로 바꿔 두었으면 그대로 둔다.
//   · 같은 기본 키를 쓰는 다른 키매핑(예: G 를 쓰는 다른 모드, R 을 쓰는 다른 모드, Z 등)은 건드리지 않는다 — 이름을 정확히 본다.
//   · VoiceGroup_Client_v1.applyGKeyFix 가 G·` 키 겹침을 따로 풀어 주지만(이 파일과 독립), 여기서도 lock_on(G) 을 함께 처리한다.
//
// ── Rhino 주의 ─────────────────────────────────────────────────
//   IIFE 안 var 만 · 화살표 함수/템플릿 없음.
(() => {
  var TAG = '[CombatAddonKeys] '
  var UNKNOWN_KEY_NAME = 'key.keyboard.unknown'
  var DODGE_NAME = 'key.epicfight.dodge'
  var DODGE_WANT = 'key.keyboard.left.alt'
  // 2026-12-25 형락님 — 공격=마우스 좌클릭 · 가드=마우스 우클릭 (모험 차원 Epic Fight 전투 모드)
  var ASSIGN = [
    { name: 'key.epicfight.attack', want: 'key.mouse.left' },
    { name: 'key.epicfight.guard', want: 'key.mouse.right' }
  ]

  // 모드 기본 키 → key.keyboard.unknown 으로 풀 대상 (dodge 제외)
  // skill_gui: 모드 기본값 K 이거나 직전 패치에서 K 로 채워진 기존 유저만 해제한다.
  //   유저가 다른 키로 직접 바꿔 둔 경우는 그대로 둔다.
  var TARGETS = [
    // Epic Fight
    { name: 'key.epicfight.show_tooltip', defaultKey: 'key.keyboard.left.shift' },
    { name: 'key.epicfight.skill_gui', defaultKey: 'key.keyboard.k' },
    { name: 'key.epicfight.emote', defaultKey: 'key.keyboard.y' },
    { name: 'key.epicfight.weapon_innate_skill', defaultKey: 'key.mouse.left' },
    { name: 'key.epicfight.mover_skill', defaultKey: 'key.keyboard.space' },
    { name: 'key.epicfight.switch_mode', defaultKey: 'key.keyboard.r' },
    { name: 'key.epicfight.lock_on', defaultKey: 'key.keyboard.g' },
    { name: 'key.epicfight.lock_on_shift_left', defaultKey: 'key.keyboard.left' },
    { name: 'key.epicfight.lock_on_shift_right', defaultKey: 'key.keyboard.right' },
    { name: 'key.epicfight.lock_on_shift_freely', defaultKey: 'key.mouse.middle' },
    // Invincible Lib
    { name: 'key.invincible.key1', defaultKey: 'key.mouse.left' },
    { name: 'key.invincible.key2', defaultKey: 'key.mouse.right' },
    { name: 'key.invincible.key3', defaultKey: 'key.mouse.4' },
    { name: 'key.invincible.key4', defaultKey: 'key.mouse.5' },
    // Sword Soaring
    { name: 'key.sword_soaring.take_off', defaultKey: 'key.keyboard.space' },
    { name: 'key.sword_soaring.switch_mode', defaultKey: 'key.keyboard.tab' },
    { name: 'key.sword_soaring.acceleration', defaultKey: 'key.keyboard.space' },
    { name: 'key.sword_soaring.sword_skill', defaultKey: 'key.mouse.right' },
    { name: 'key.sword_soaring.sword_back', defaultKey: 'key.mouse.5' },
    // FDLib
    { name: 'fdlib.key.end_cutscene', defaultKey: 'key.keyboard.j' },
    // Block Factory's Bosses — Dodge Roll (기본 Z · WI-Zoom Z 와 겹침 · 2026-12-28 형락님 제보)
    { name: 'key.block_factorys_bosses.dodge_roll', defaultKey: 'key.keyboard.z' }
  ]
  // 현재 키가 무엇이든 무조건 해제하는 키매핑.
  //   · Epic Fight 자체 전환 키(2026-12-25): 유저가 ` 등으로 지정해 두면 모드 키만으로 Epic 모드가 바뀌고 게임룰 경고가 뜬다.
  //   · Block Factory's Bosses dodge_roll(2026-12-29 형락님 "아예 제거시켜 키 · 모험에서도"): 키가 무엇이든 항상 해제 + 매 틱 유지.
  var FORCE_UNBIND = ['key.epicfight.switch_mode', 'key.block_factorys_bosses.dodge_roll']
  var EXPECTED = TARGETS.length + 1 + ASSIGN.length      // + dodge + attack/guard (switch_mode 는 TARGETS 에 포함)
  var MAX_TRIES = 400

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) {
    console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.')
    return
  }

  var InputConstants = null
  try { InputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (e1) { InputConstants = null }
  var KeyMapping = null
  try { KeyMapping = Java.loadClass('net.minecraft.client.KeyMapping') } catch (e2) { KeyMapping = null }

  var done = false
  var tryCount = 0
  var tickN = 0
  var errLogged = false
  var DODGE_UNBIND_NAME = 'key.block_factorys_bosses.dodge_roll'
  var dodgeMapCache = null
  var dodgeLogged = false

  function log(msg) {
    try { console.info(TAG + msg) } catch (e) {}
  }

  function unknownKeyObj() {
    if (!InputConstants) return null
    var u = null
    try { u = InputConstants.UNKNOWN } catch (e1) { u = null }
    if (!u) { try { u = InputConstants.getKey(UNKNOWN_KEY_NAME) } catch (e2) { u = null } }
    return u
  }
  function keyObjByName(name) {
    if (!InputConstants) return null
    var k = null
    try { k = InputConstants.getKey(name) } catch (e1) { k = null }
    return k
  }

  // KeyMapping 에 저장된 현재 키 이름 — 수식키(':SHIFT' 등)는 떼어 기본 키만 돌려준다
  function baseKeyName(km) {
    var s = ''
    try { s = String(km.saveString()) } catch (e1) { s = '' }
    if (!s) { try { s = String(km.getKey().getName()) } catch (e2) { s = '' } }
    var c = s.indexOf(':')
    if (c >= 0) s = s.substring(0, c)
    return s
  }

  function applyOnce() {
    if (done) return true
    var opts = null
    try { opts = mc.options } catch (e0) { opts = null }
    if (!opts) return false
    var mappings = null
    try { mappings = opts.keyMappings } catch (e1) { mappings = null }
    if (!mappings || mappings.length === 0) return false

    var unknown = unknownKeyObj()
    var dodgeKey = keyObjByName(DODGE_WANT)
    if (!unknown || !dodgeKey) return false

    var found = 0
    var changed = false
    var anyError = false
    var i = 0
    var t = 0
    var m = null
    var name = ''
    var cur = ''
    var tgt = null

    for (i = 0; i < mappings.length; i++) {
      m = mappings[i]
      if (!m) continue
      name = ''
      try { name = String(m.getName()) } catch (e4) { continue }

      // 예외: Epic Fight 회피기 = 왼쪽 Alt (비어 있거나 기본 Alt 일 때만 채운다 · 유저가 바꾼 다른 키는 그대로)
      if (name === DODGE_NAME) {
        found++
        cur = baseKeyName(m)
        if (cur !== DODGE_WANT) {
          try {
            m.setKey(dodgeKey)
            changed = true
            log('회피 키 지정: ' + name + ' (' + cur + ' → ' + DODGE_WANT + ')')
          } catch (eD) {
            anyError = true
            if (!errLogged) { errLogged = true; console.error(TAG + '회피 키 지정 실패: ' + eD) }
          }
        }
        continue
      }

      // 공격/가드 지정: 비어 있거나 원하는 키일 때만 채운다 (유저가 바꾼 다른 키는 유지)
      var asg = null
      for (t = 0; t < ASSIGN.length; t++) {
        if (ASSIGN[t].name === name) { asg = ASSIGN[t]; break }
      }
      if (asg) {
        found++
        cur = baseKeyName(m)
        if (cur === UNKNOWN_KEY_NAME) {
          var wantKey = keyObjByName(asg.want)
          if (wantKey) {
            try {
              m.setKey(wantKey)
              changed = true
              log('키 지정: ' + name + ' (' + cur + ' → ' + asg.want + ')')
            } catch (eA) {
              anyError = true
              if (!errLogged) { errLogged = true; console.error(TAG + '키 지정 실패: ' + name + ' — ' + eA) }
            }
          }
        }
        continue
      }

      tgt = null
      for (t = 0; t < TARGETS.length; t++) {
        if (TARGETS[t].name === name) { tgt = TARGETS[t]; break }
      }
      if (!tgt) continue
      found++
      cur = baseKeyName(m)
      var forceUnbind = false
      for (t = 0; t < FORCE_UNBIND.length; t++) {
        if (FORCE_UNBIND[t] === name) { forceUnbind = true; break }
      }
      if (!forceUnbind && cur !== tgt.defaultKey) continue
      if (cur === UNKNOWN_KEY_NAME) continue
      try {
        m.setKey(unknown)
        changed = true
        log('키 해제: ' + name + ' (' + cur + ' → ' + UNKNOWN_KEY_NAME + ')')
      } catch (e5) {
        anyError = true
        if (!errLogged) { errLogged = true; console.error(TAG + '키 해제 실패: ' + name + ' — ' + e5) }
      }
    }

    // 모드 키매핑이 아직 등록되지 않았으면 다음 tick 에 다시 본다
    if (found < EXPECTED) {
      tryCount++
      if (tryCount >= MAX_TRIES) {
        if (found > 0 && changed) saveMapping(opts)
        log('전투 애드온 키매핑을 모두 찾지 못해 넘어갑니다. (찾은 키 ' + found + '/' + EXPECTED + ')')
        done = true
        return true
      }
      return false
    }

    if (changed) {
      if (anyError) { tryCount++; return false }
      saveMapping(opts)
    } else {
      log('전투 애드온 키 설정 이미 정상 (변경 없음 · ' + found + '개 확인)')
    }
    done = true
    return true
  }

  // 2026-12-29 — BFB dodge_roll 키 상시 해제. 매 틱 불러도 가볍게(캐시한 KeyMapping 참조 1개만 검사).
  function enforceDodgeUnbound() {
    var opts = null
    try { opts = mc.options } catch (e0) { opts = null }
    if (!opts) return false
    var unknown = unknownKeyObj()
    if (!unknown) return false
    var m = dodgeMapCache
    if (!m) {
      var mappings = null
      try { mappings = opts.keyMappings } catch (e1) { mappings = null }
      if (!mappings || !mappings.length) return false
      for (var i = 0; i < mappings.length; i++) {
        var mm = mappings[i]
        if (!mm) continue
        var nm = ''
        try { nm = String(mm.getName()) } catch (e2) { continue }
        if (nm === DODGE_UNBIND_NAME) { m = mm; dodgeMapCache = mm; break }
      }
      if (!m) return false
    }
    var cur = baseKeyName(m)
    if (cur === UNKNOWN_KEY_NAME) return true
    try {
      m.setKey(unknown)
      if (KeyMapping) { try { KeyMapping.resetMapping() } catch (e3) {} }
      try { opts.save() } catch (e4) {}
      if (!dodgeLogged) { dodgeLogged = true }
      log('dodge_roll 키 상시 해제 유지: ' + cur + ' → ' + UNKNOWN_KEY_NAME)
      return true
    } catch (e5) {
      if (!errLogged) { errLogged = true; console.error(TAG + 'dodge_roll 상시 해제 실패: ' + e5) }
      return false
    }
  }

  function saveMapping(opts) {
    if (KeyMapping) { try { KeyMapping.resetMapping() } catch (e8) {} }
    try { opts.save() } catch (e9) { console.error(TAG + 'options.txt 저장 실패: ' + e9) }
    log('전투 애드온 키 정리 완료 · options.txt 저장')
  }

  try {
    if (!applyOnce()) log('전투 애드온 키매핑이 아직 등록 전 — 접속 후 다시 확인합니다.')
  } catch (eLoad) {
    console.error(TAG + '초기 키 정리 실패: ' + eLoad)
  }

  try {
    if (ClientEvents.loggedIn) {
      ClientEvents.loggedIn(event => {
        try { applyOnce() } catch (eL) { console.error(TAG + '접속 후 키 정리 실패: ' + eL) }
        try { enforceDodgeUnbound() } catch (eL2) {}
      })
    }
  } catch (eRegL) {}

  try {
    ClientEvents.tick(event => {
      // 매 틱 — dodge_roll 은 키가 바뀌면 즉시 unknown 으로 되돌린다 (키 설정 화면에서 다시 지정해도 다음 틱에 해제)
      try { enforceDodgeUnbound() } catch (eEd) {}
      if (done) return
      tickN++
      if (tickN % 10 !== 0) return
      try { applyOnce() } catch (eT) {
        if (!errLogged) { errLogged = true; console.error(TAG + 'tick 키 정리 실패: ' + eT) }
      }
    })
  } catch (eRegT) {}
})()
