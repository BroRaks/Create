// kubejs/server_scripts/SkillTab_Server_v1.js
// 🎯 인벤토리 스킬 탭 — 지정 단축키 → 스킬 즉시 발동 서버 (v1 · 2026-12-22)
//
//   필요: kubejs/startup_scripts/SkillTab_Shared_v1.js (global.SkillTabCore — 채널·조회 함수)
//         kubejs/startup_scripts/RpgSkill_Shared_v1.js (global.RpgSkill)
//         kubejs/server_scripts/RpgSkill_Server_v1.js (스킬 발동 50종 + S.srv.castByKey 다리)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 클라이언트(스킬 탭 · SkillTab_Client_v1.js)가 유저가 슬롯에 끼우고 키를 지정한 스킬을
//     누르면 skilltab:cast { skill: '<스킬 id>', slot: 1|2 } 를 보낸다.
//   · 이 파일은 그 요청을 받아 RpgSkill_Server_v1.js 의 castByKey 로 넘긴다 —
//     RRPG 차원(kubejs:rrpg) 전용 · 직업 일치 · Lv.1/Lv.5 해금 · 쿨타임 · 마나 ·
//     직업/레벨 무기 제한을 기존 RpgSkill 규칙 그대로 검사하고, 통과하면 즉시 발동한다.
//   · 2026-12-24 — 스킬은 이 지정 단축키 경로로만 발동한다. 예전 조건 자동 발동(방패 막기 뒤 공격 · 웅크리기 ·
//     공중 우클릭 · 구르기 뒤 우클릭 · 적 뒤에서 공격 · 공격 적중 시)은 RpgSkill_Server_v1.js 에서 제거됐다.
//   · 클라이언트가 GUI·채팅창이 열려 있을 때나 생활 월드에서는 요청 자체를 보내지 않고,
//     서버도 RRPG 차원이 아니면 아무 일도 하지 않는다(이중 가드).
//   · 단축키 저장은 클라이언트 로컬(kubejs/config/raks_skill_keys.json)이라 서버는 키를 모른다 —
//     서버가 아는 것은 "어느 스킬을 쓰겠다" 뿐이고, 스킬 규칙 검사는 전부 서버가 한다.
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 블록 안 function 선언 금지.
(() => {
  var ST = (typeof global !== 'undefined' && global) ? global.SkillTabCore : null
  if (!ST) {
    console.error('[스킬탭] SkillTab_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[스킬탭]'
  var CH_CAST = ST.CH.CAST
  var CH_RESET = ST.CH.RESET
  var CH_RESULT = ST.CH.RESET_RESULT
  var TICKET_ITEM = String(ST.SKILL_RESET_ITEM || 'kubejs:skill_reset_ticket')

  var WARNED = {}
  function warnOnce(key, err) {
    if (WARNED[key]) return
    WARNED[key] = true
    try { console.error(TAG + ' ' + key + ' 오류: ' + err) } catch (e) {}
  }
  function nbtStr(data, key) {
    if (!data) return ''
    try { if (typeof data.getString === 'function') return String(data.getString(key) || '') } catch (e) {}
    var s = ''
    try { var v = data[key]; if (v !== undefined && v !== null) s = String(v) } catch (e2) { s = '' }
    if (s.length >= 2 && s.charAt(0) === '"' && s.charAt(s.length - 1) === '"') s = s.substring(1, s.length - 1)
    return s
  }
  function nbtNum(data, key) {
    if (!data) return 0
    try { if (typeof data.getInt === 'function') return Number(data.getInt(key)) || 0 } catch (e) {}
    try { var v = Number(data[key]); return isNaN(v) ? 0 : v } catch (e2) { return 0 }
  }
  function isPlayer(p) {
    if (!p) return false
    try { if (typeof p.isPlayer === 'function' && p.isPlayer()) return true } catch (e0) {}
    try { if (p.player === true) return true } catch (e1) {}
    try { if (typeof p.getUUID === 'function' && typeof p.sendData === 'function') return true } catch (e2) {}
    return false
  }
  function uidOf(p) {
    try { return String(p.getUUID()) } catch (e0) {}
    try { return String(p.uuid || '') } catch (e1) {}
    return ''
  }
  function actionBar(p, text) {
    try { p.displayClientMessage(Text.of(String(text)), true) } catch (e) {}
  }

  // 무기 제한(blocked) 으로 막혔을 때만 짧게 안내 — 나머지 사유(쿨타임·마나·해금)는 RpgSkill 이 직접 알려 준다
  var LAST_BLOCK_AT = {}
  function blockedNotice(p) {
    var uid = uidOf(p)
    var now = Date.now()
    if (LAST_BLOCK_AT[uid] && now - LAST_BLOCK_AT[uid] < 1500) return
    LAST_BLOCK_AT[uid] = now
    actionBar(p, '§c[스킬] 지금 든 무기로는 이 스킬을 쓸 수 없어요.')
  }

  function bridge() {
    try {
      var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
      if (S && S.srv && typeof S.srv.castByKey === 'function') return S.srv
    } catch (e0) {}
    return null
  }

  function onCastRequest(event) {
    var p = null
    try { p = event.player } catch (e0) {}
    if (!p || !isPlayer(p)) { try { p = event.getPlayer ? event.getPlayer() : null } catch (e1) {} }
    if (!p || !isPlayer(p)) return
    var data = null
    try { data = event.data } catch (e2) { return }
    if (!data) return
    var skillId = nbtStr(data, 'skill')
    if (!skillId) return
    var slot = Math.floor(Number(nbtNum(data, 'slot')) || 0)
    var keyLabel = nbtStr(data, 'key')
    var b = bridge()
    if (!b) {
      warnOnce('bridge', 'RpgSkill_Server_v1.js 의 S.srv.castByKey 가 없습니다 (서버 재시작 필요)')
      return
    }
    var res = ''
    try { res = String(b.castByKey(p, skillId, keyLabel) || '') } catch (eCast) {
      warnOnce('cast_' + skillId, eCast)
      return
    }
    if (res === 'blocked') blockedNotice(p)
  }

  // ══════════════════════════════════════════════════════════════
  // 스킬 초기화 (스킬 탭 [스킬 초기화] 버튼 → skilltab:reset)
  //   · 우클릭 사용 없음. 스킬 초기화권(kubejs:skill_reset_ticket) 1장을 소모한다.
  //   · 투자한 스킬/SP(RpgSkill.srv.investedSpOf) 또는 장착 중인 스킬 슬롯(bound)이 있어야 소모한다.
  //   · RpgSkill.srv.resetSkills 가 스킬별 투자 레벨(raks_skill_lv_<id>)·SP(raks_skill_sp)·쿨타임을 0으로 되돌린다.
  //     클라이언트(SkillTab_Client)는 성공 결과를 받으면 모든 트리의 슬롯·단축키를 비우고 저장한다.
  // ══════════════════════════════════════════════════════════════
  function invOfPlayer(p) {
    if (!p) return null
    try { var inv = p.inventory; if (inv) return inv } catch (e0) {}
    try { var inv2 = p.getInventory(); if (inv2) return inv2 } catch (e1) {}
    return null
  }
  function stackIdOf(st) {
    if (!st) return ''
    try { if (typeof st.isEmpty === 'function' && st.isEmpty()) return '' } catch (e0) {}
    var id = ''
    try { id = String(st.id) } catch (e1) {}
    if (!id || id === 'air' || id === 'minecraft:air' || id === '[object Object]') return ''
    return id
  }
  function stackCountOf(st) {
    if (!st) return 0
    var n = NaN
    try { n = Number(st.count) } catch (e0) {}
    if (!isFinite(n)) { try { n = Number(st.getCount()) } catch (e1) { n = NaN } }
    if (!isFinite(n)) return 0
    return Math.max(0, Math.floor(n))
  }
  function countTicketIn(p) {
    var inv = invOfPlayer(p)
    if (!inv) return 0
    var n = 0
    for (var i = 0; i <= 40; i++) {
      var st = null
      try { st = inv.getItem(i) } catch (e0) { break }
      if (!st) continue
      if (stackIdOf(st) !== TICKET_ITEM) continue
      n += stackCountOf(st)
    }
    return n
  }
  function syncInv(p) {
    if (!p) return
    try { if (p.inventory && typeof p.inventory.setChanged === 'function') p.inventory.setChanged() } catch (e0) {}
    try { if (p.containerMenu && typeof p.containerMenu.broadcastChanges === 'function') p.containerMenu.broadcastChanges() } catch (e1) {}
    try { if (p.inventoryMenu && typeof p.inventoryMenu.broadcastChanges === 'function') p.inventoryMenu.broadcastChanges() } catch (e2) {}
  }
  // 스킬 초기화권 1장 차감 — 차감 전후 개수를 다시 세어 확인한다 (다른 초기화권과 같은 방식)
  function takeOneTicket(p) {
    var inv = invOfPlayer(p)
    if (!inv) return false
    var before = countTicketIn(p)
    if (before < 1) return false
    var order = []
    var sel = -1
    try { sel = Math.floor(Number(p.inventory.selected)) } catch (eSel) { sel = -1 }
    if (sel >= 0 && sel <= 35) order.push(sel)
    for (var i = 0; i <= 40; i++) {
      if (i !== sel) order.push(i)
    }
    for (var k = 0; k < order.length; k++) {
      var idx = order[k]
      var st = null
      try { st = inv.getItem(idx) } catch (e0) { continue }
      if (!st) continue
      if (stackIdOf(st) !== TICKET_ITEM) continue
      var have = stackCountOf(st)
      if (have <= 0) continue
      try {
        if (have <= 1) {
          try { st.setCount(0) } catch (eC0) {}
          var air = null
          try { air = Item.of('minecraft:air') } catch (eC1) { air = null }
          if (air) { try { inv.setItem(idx, air) } catch (eC2) {} }
        } else {
          try { st.setCount(have - 1) } catch (eC3) {}
          try { inv.setItem(idx, st) } catch (eC4) {}
        }
      } catch (eTake) { continue }
      syncInv(p)
      if (countTicketIn(p) === before - 1) return true
      try {
        if (have <= 1) { st.setCount(1); inv.setItem(idx, st) }
        else { st.setCount(have); inv.setItem(idx, st) }
      } catch (eBack) {}
      syncInv(p)
      return false
    }
    return false
  }
  function sendResetResult(p, ok, msg) {
    try { p.sendData(CH_RESULT, { act: 'result', kind: 'skill', ok: ok ? 1 : 0, msg: String(msg || ''), tickets: countTicketIn(p) }) } catch (eRes) { warnOnce('reset_result', eRes) }
  }
  function syncLevelState(p) {
    try {
      var RL = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (RL && RL.srv && typeof RL.srv.sync === 'function') RL.srv.sync(p)
    } catch (eSync) {}
  }
  function onResetRequest(event) {
    var p = null
    try { p = event.player } catch (e0) {}
    if (!p || !isPlayer(p)) { try { p = event.getPlayer ? event.getPlayer() : null } catch (e1) {} }
    if (!p || !isPlayer(p)) return
    var data = null
    try { data = event.data } catch (e2) { return }
    if (!data) return
    var bound = Math.max(0, Math.floor(Number(nbtNum(data, 'bound')) || 0))
    var b = bridge()
    var invested = 0
    if (b && typeof b.investedSpOf === 'function') {
      try { invested = Math.max(0, Math.floor(Number(b.investedSpOf(p)) || 0)) } catch (eInv) { invested = 0 }
    }
    if (invested < 1 && bound < 1) {
      var noMsg = '초기화할 스킬이 없어요. (스킬 초기화권은 소모되지 않았어요)'
      try { actionBar(p, '§e[스킬] ' + noMsg) } catch (eAb0) {}
      sendResetResult(p, false, noMsg)
      return
    }
    if (countTicketIn(p) < 1) {
      try { actionBar(p, '§c[스킬] 스킬 초기화권이 없어요.') } catch (eAb1) {}
      sendResetResult(p, false, '스킬 초기화권이 없어요.')
      return
    }
    if (!takeOneTicket(p)) {
      try { actionBar(p, '§c[스킬] 스킬 초기화권을 소모하지 못했어요. 인벤토리를 확인하세요.') } catch (eAb2) {}
      sendResetResult(p, false, '스킬 초기화권을 소모하지 못했어요. 인벤토리를 확인하세요.')
      return
    }
    var res = null
    if (b && typeof b.resetSkills === 'function') {
      try { res = b.resetSkills(p) } catch (eReset) { warnOnce('reset_skills', eReset); res = null }
    }
    syncLevelState(p)
    var left = countTicketIn(p)
    var okMsg = '스킬을 초기화했어요. 투자한 스킬·SP를 되돌리고 단축키를 비웠어요. (남은 스킬 초기화권 ' + left + '개)'
    try { p.displayClientMessage(Text.of('§a[스킬] ' + okMsg), true) } catch (eAb3) {}
    sendResetResult(p, true, okMsg)
  }

  try {
    NetworkEvents.dataReceived(CH_CAST, function (event) {
      try { onCastRequest(event) } catch (e) { warnOnce('recv', e) }
    })
  } catch (eReg) { console.error(TAG + ' ' + CH_CAST + ' 등록 실패: ' + eReg) }

  try {
    NetworkEvents.dataReceived(CH_RESET, function (event) {
      try { onResetRequest(event) } catch (e) { warnOnce('recv_reset', e) }
    })
  } catch (eReg2) { console.error(TAG + ' ' + CH_RESET + ' 등록 실패: ' + eReg2) }

  // 30초에 한 번 오래된 안내 기록 청소
  var tickN = 0
  try {
    ServerEvents.tick(function (event) {
      tickN++
      if (tickN % 600 !== 0) return
      var now = Date.now()
      for (var k in LAST_BLOCK_AT) {
        if (now - LAST_BLOCK_AT[k] > 10000) delete LAST_BLOCK_AT[k]
      }
    })
  } catch (eTick) { warnOnce('tick', eTick) }

  console.info(TAG + ' 서버 v1 로드 완료 — 지정 단축키 즉시 발동(' + CH_CAST + ' → RpgSkill.srv.castByKey)')
})()
