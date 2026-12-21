// kubejs/client_scripts/RpgSkill_Client_v1.js
// ⚔️ RRPG 직업 2단계 — 액티브 스킬 클라이언트 (v1 · 2026-12-21 / 2026-12-22 마나 HUD 통합 정리)
//   필요: startup_scripts/RpgLevel_Shared_v1.js · RpgSkill_Shared_v1.js
//         client_scripts/RpgLevel_Client_v1.js (rpg:state 수신 → global.RpgLevel.cli.state)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 구르기 신호 — Combat Roll(클라)의 RollManager.isRolling() 이 false→true 로 바뀌는
//     순간 서버 rpg:skill 채널로 { act:'rolled' } 를 보낸다. 서버는 도적의 '구르기 직후
//     우클릭(그림자 이동)' 판정에만 쓴다. 새 단축키는 없다.
//   · 2026-12-22: 여기 있던 좌측 아래 마나 HUD(120×10)는 RRPG 전용 RPG HUD 로 통합했다
//     — client_scripts/RpgHud_Client_v1.js 가 체력바·마나바·경험치바·스킬 슬롯과 함께
//     하나로 그린다(중복 표시 없음 · 법사·도사만 · RRPG 차원 전용).
//
//   Rhino 규칙: var 만 · 화살표 함수/템플릿 금지 · 8자리 색은 |0.
(function () {
  var R = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
  var S = (typeof global !== 'undefined' && global) ? global.RpgSkill : null
  if (!R || !S) {
    console.error('[RPG스킬] RpgLevel_Shared_v1.js / RpgSkill_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RPG스킬] '
  var DIM = R.DIM
  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) { console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.'); return }

  var errOnce = {}
  function logOnce(key, err) {
    if (errOnce[key]) return
    errOnce[key] = true
    try { console.error(TAG + key + ' 오류: ' + err) } catch (e) {}
  }

  function clientDimId() {
    var out = ''
    try {
      var lv = mc.level
      if (lv) {
        try { out = String(lv.dimension().location()) } catch (e0) { out = '' }
        if (!out || out === 'undefined') {
          try { var d0 = lv.dimension; if (d0 !== undefined && d0 !== null) out = String(d0) } catch (e1) {}
        }
      }
    } catch (e2) {}
    if (out === 'undefined' || out === 'null') out = ''
    return out
  }

  // ── 구르기(Combat Roll) 신호 ────────────────────────────────────
  var wasRolling = false
  var rollApiWarned = false
  function onClientTick() {
    try {
      var pl = mc.player
      if (!pl) { wasRolling = false; return }
      var rm = null
      try { if (typeof pl.getRollManager === 'function') rm = pl.getRollManager() } catch (e0) { rm = null }
      if (!rm) {
        if (!rollApiWarned) { rollApiWarned = true; logOnce('roll_api', 'Combat Roll RollManager 를 읽지 못해 구르기 신호를 보내지 못합니다.') }
        return
      }
      if (typeof rm.isRolling !== 'function') return
      var rolling = !!rm.isRolling()
      if (rolling && !wasRolling) {
        var dim = clientDimId()
        if (dim && dim.indexOf(DIM) >= 0) {
          try { if (typeof pl.sendData === 'function') pl.sendData(S.CH_REQ, { act: 'rolled' }) } catch (eSend) { logOnce('roll_send', eSend) }
        }
      }
      wasRolling = rolling
    } catch (e) { logOnce('tick', e) }
  }
  try {
    if (ClientEvents.tick) ClientEvents.tick(function () { onClientTick() })
  } catch (eTick) { console.error(TAG + ' ClientEvents.tick 등록 실패: ' + eTick) }
  try {
    if (ClientEvents.loggedIn) ClientEvents.loggedIn(function () { wasRolling = false })
  } catch (eLogin) {}

  console.info(TAG + '클라 v1 준비 완료 (구르기 신호 · 마나 HUD 는 RpgHud_Client_v1.js 로 통합)')
})()
