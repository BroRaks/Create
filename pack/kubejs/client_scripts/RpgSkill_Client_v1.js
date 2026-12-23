// kubejs/client_scripts/RpgSkill_Client_v1.js
// ⚔️ RRPG 직업 2단계 — 액티브 스킬 클라이언트 (v1 · 2026-12-21 / 2026-12-22 마나 HUD 통합 정리)
//   필요: startup_scripts/RpgLevel_Shared_v1.js · RpgSkill_Shared_v1.js
//         client_scripts/RpgLevel_Client_v1.js (rpg:state 수신 → global.RpgLevel.cli.state)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · 2026-12-24: 구르기(Combat Roll) 직후 우클릭 → '그림자 잠행' 자동 발동을 없애면서
//     이 파일의 구르기 신호(rpg:skill { act:'rolled' } 송신)도 제거했다.
//     스킬은 이제 스킬 탭(SkillTab_Client)에서 지정한 슬롯 단축키로만 발동한다(서버 RpgSkill_Server_v1.js).
//   · 2026-12-22: 여기 있던 좌측 아래 마나 HUD(120×10)는 RRPG 전용 RPG HUD 로 통합했다
//     — client_scripts/RpgHud_Client_v1.js 가 체력바·마나바·경험치바·스킬 슬롯과 함께
//     하나로 그린다(중복 표시 없음 · 전 직업 · RRPG 차원 전용).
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
  console.info(TAG + '클라 v1 준비 완료 (스킬 단축키는 SkillTab · 마나 HUD 는 RpgHud_Client_v1.js 로 통합 · 구르기 자동 발동 신호 없음)')
})()
