// kubejs/server_scripts/QliphothAwakeningRecipeBlock_Server_v1.js
// 🚫 Qliphoth Awakening(fdbosses 3.2 · 필수 의존성 FDLib 1.0.9 은 기존 jar) 조합법 전면 제거 — Qliphoth Awakening 3.2 아이템·블록·장비를 제작(제련 포함)으로 만들 수 없게 한다
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
  //   형락님 지시(2026-12-28): "Legendary Monsters / Block Factory's Bosses / Luminous Beasts / 이거도 넣고 차단잘해" +
  //     "Qliphoth Awakening / Aquamirae 넣고 잘막아줘" — 보스 모드 5종 한 세트 · 생활 월드 영향 0.
//   · data/fdbosses/recipe 15개. 모두 fdbosses 네임스페이스 — 다른 네임스페이스 레시피 0.
//   · 기존 Cataclysm · Naturalist · Hybrid Aquatic · BOMD · Iron's · Mowzie 와 같은 방식으로 서버에서 레시피를 전부 지운다.
//   · 이 파일은 **레시피만** 다룬다 — 모드 jar·아이템 자체는 지우지 않는다(RRPG 에서 나중에 꺼내 쓸 수 있음).
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   ① mod 필터 `{ mod: 'fdbosses' }` — 레시피 ID 네임스페이스가 fdbosses 인 모든 레시피(15/15).
//   ② output 필터 `{ output: /fdbosses:/ }` — 다른 네임스페이스 레시피가 결과로 fdbosses 아이템을 내는 경우까지 덧으로 막는다.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [QliphothAwakeningRecipeBlock] 으로 시작하는 줄
(function () {
  var TAG = '[QliphothAwakeningRecipeBlock]'
  var MOD_ID = 'fdbosses'
  var OUTPUT_RE = /fdbosses:/

  try {
    ServerEvents.recipes(function (event) {
      // ① fdbosses 네임스페이스 레시피 전부 (15/15)
      try {
        event.remove({ mod: MOD_ID })
      } catch (e1) {
        console.error(TAG + ' mod 필터 제거 실패: ' + e1)
      }
      // ② 다른 네임스페이스 레시피 중 결과가 fdbosses:* 아이템인 것 전부
      try {
        event.remove({ output: OUTPUT_RE })
      } catch (e2) {
        console.error(TAG + ' output 필터 제거 실패: ' + e2)
      }
    })
    console.info(TAG + " Qliphoth Awakening 3.2 조합법 제거 규칙 등록 (mod: fdbosses · output: /fdbosses:/)")
  } catch (eReg) {
    console.error(TAG + ' ServerEvents.recipes 등록 실패: ' + eReg)
  }
})()
