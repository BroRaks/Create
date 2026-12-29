// kubejs/server_scripts/CombatAddonRuleBlock_Server_v1.js
// 🚫 새 전투 애드온의 게임룰 OFF — 생활 월드 바닐라 몹 원형 유지 (형락님: "몹들도 다 기본 바닐라몹들이고")
//
// ── 무엇을 끄나 ─────────────────────────────────────────────────
//   ① Epic Fight 21.18.0 (epicfight-common.toml 기본값도 같이 내려 두었고, 여기서 월드 게임룰을 다시 강제한다)
//       · globalStun=false        — 바닐라 몹 Epic Fight 스턴 전역 해제
//       · initialMode=0           — 0 = vanilla(Mining) · 1 = epicfight → 접속 시 항상 Mining
//       · epicDrop=false          — 전투 드롭(스킬북 등) OFF
//       · canSwitchPlayerMode=true  — 게임룰이 false 면 모드 전환 키를 누를 때마다 빨간 경고 메시지가 뜬다(2026-12-25).
//         전환 키 자체는 CombatAddonKeys + RpgEpicMode_Client 가 상시 해제하고, 설령 다른 경로로 바뀌어도
//         RpgEpicMode_Server(0.5초)·Client(매 틱)가 자체 ` 토글 상태 하나로 되돌리므로 두 상태가 꼬이지 않는다.
//       · hasFallAnimation=false   — 낙하 데미지(>1) 착지 애니메이션·경직 OFF (2026-12-29 형락님
//         "낙뎀 맞으면 epic Fight 모드때문인지 제자리에 안 움직여지고 멈추네").
//         true 면 Epic Fight 가 BIPED_LANDING(LongHitAnimation)을 재생하면서 MOVEMENT_LOCKED·TURNING_LOCKED·
//         INACTION 을 걸어 이동 입력을 0으로 지우고 제자리에 멈춘다(LivingEntityPatch.onFall ·
//         VanillaEntityEventHooks.onCalculateDamagePre — 둘 다 이 게임룰로만 게이트된다).
//         기존 월드는 level.dat 에 true 가 저장돼 있어서 여기서 매 서버 시작마다 다시 false 로 내린다.
//         전투 피격 스턴(StunType LONG/SHORT/KNOCKDOWN…)과 무기 공격 모션은 이 게임룰과 무관 — 그대로 유지된다.
//   ② Weapons of Miracles 2.0.178 (wom.toml 기본값도 false/0)
//       · spawnStrongerMobs=false       — 멀수록 몹 강화 OFF
//       · strongerMobsDropEmeralds=false — 강한 몹 에메랄드 추가 드롭 OFF
//       · strongerMobsMoreEXP=false      — 강한 몹 경험치 추가 OFF
//       · skeletonMoreMelee=0            — 스켈레톤 근접 무장 확률 0%
//   ③ Epic Fight 모드 패치(바닐라 몹 AI·모션 오버홀)는 데이터팩으로 전부 끈다 —
//       pack/kubejs/data/minecraft/epicfight_mobpatch/<몹>.json = {"disabled": true} (25종)
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [CombatAddonRuleBlock] 으로 시작하는 줄
(function () {
  'use strict'
  var TAG = '[CombatAddonRuleBlock]'
  var RULES = [
    // Epic Fight
    ['globalStun', 'false'],
    ['initialMode', '0'],
    ['epicDrop', 'false'],
    ['canSwitchPlayerMode', 'true'],
    ['hasFallAnimation', 'false'],
    // Weapons of Miracles
    ['spawnStrongerMobs', 'false'],
    ['strongerMobsDropEmeralds', 'false'],
    ['strongerMobsMoreEXP', 'false'],
    ['skeletonMoreMelee', '0']
  ]
  var APPLIED = false

  function applyRules(server, when) {
    if (!server) return
    var ok = 0
    var i = 0
    for (i = 0; i < RULES.length; i++) {
      try {
        server.runCommandSilent('gamerule ' + RULES[i][0] + ' ' + RULES[i][1])
        ok++
      } catch (e) {
        console.error(TAG + ' gamerule 실패(' + RULES[i][0] + '): ' + e)
      }
    }
    APPLIED = true
    console.info(TAG + ' 게임룰 적용 (' + when + '): ' + ok + '/' + RULES.length)
  }

  try {
    ServerEvents.loaded(function (event) {
      var srv = null
      try { srv = event.server } catch (e0) {}
      if (!srv) { try { srv = event.getServer() } catch (e1) {} }
      applyRules(srv, '서버 시작')
    })
  } catch (eReg) {
    console.error(TAG + ' ServerEvents.loaded 등록 실패: ' + eReg)
  }
})()
