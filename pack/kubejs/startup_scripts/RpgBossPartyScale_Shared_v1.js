// kubejs/startup_scripts/RpgBossPartyScale_Shared_v1.js
// ⚔️ 레이드 보스 참가 인원수 스케일링 — 서버/클라 공용 자리 (2026-12-28)
//
// ── 무엇을 하나 ──────────────────────────────────────────────────
//   · startup_scripts 는 global 에 새 키를 만들 수 있는 유일한 곳이다.
//     서버 스크립트(RpgBossPartyScale_Server_v1.js)가 global.RaksBossScale 에
//     getConfig · calcMult · getBossState 함수를 붙여 쓸 수 있게 빈 객체만 만들어 둔다.
//   · 로직·수치 테이블은 전부 server_scripts/RpgBossPartyScale_Server_v1.js 의 BOSS_SCALE_CFG.
//   · startup 파일이 바뀌면 게임 재시작이 필요하다(서버 스크립트만 바뀌면 /reload 가능).
(function () {
  if (typeof global === 'undefined' || !global) return
  if (!global.RaksBossScale) global.RaksBossScale = {}
  if (!global.RaksBossScale.version) global.RaksBossScale.version = 1
})()
