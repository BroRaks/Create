// kubejs/server_scripts/LegendaryMonstersRecipeBlock_Server_v1.js
// 🚫 Legendary Monsters(legendary_monsters 2.2.4) 조합법 전면 제거 — Legendary Monsters 2.2.4 아이템·블록·장비를 제작(제련 포함)으로 만들 수 없게 한다
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
  //   형락님 지시(2026-12-28): "Legendary Monsters / Block Factory's Bosses / Luminous Beasts / 이거도 넣고 차단잘해" +
  //     "Qliphoth Awakening / Aquamirae 넣고 잘막아줘" — 보스 모드 5종 한 세트 · 생활 월드 영향 0.
//   · data/legendary_monsters/recipe 157개(무효 0바이트 파일 1개 제외). 모두 legendary_monsters 네임스페이스 — 다른 네임스페이스(data/minecraft/recipe 등) 레시피 0.
//   · 기존 Cataclysm · Naturalist · Hybrid Aquatic · BOMD · Iron's · Mowzie 와 같은 방식으로 서버에서 레시피를 전부 지운다.
//   · 이 파일은 **레시피만** 다룬다 — 모드 jar·아이템 자체는 지우지 않는다(RRPG 에서 나중에 꺼내 쓸 수 있음).
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   ① mod 필터 `{ mod: 'legendary_monsters' }` — 레시피 ID 네임스페이스가 legendary_monsters 인 모든 레시피(157/157).
//   ② output 필터 `{ output: /legendary_monsters:/ }` — 다른 네임스페이스 레시피가 결과로 legendary_monsters 아이템을 내는 경우까지 덧으로 막는다.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [LegendaryMonstersRecipeBlock] 으로 시작하는 줄
(function () {
  var TAG = '[LegendaryMonstersRecipeBlock]'
  var MOD_ID = 'legendary_monsters'
  var OUTPUT_RE = /legendary_monsters:/

  try {
    ServerEvents.recipes(function (event) {
      // ① legendary_monsters 네임스페이스 레시피 전부 (157/157)
      try {
        event.remove({ mod: MOD_ID })
      } catch (e1) {
        console.error(TAG + ' mod 필터 제거 실패: ' + e1)
      }
      // ② 다른 네임스페이스 레시피 중 결과가 legendary_monsters:* 아이템인 것 전부
      try {
        event.remove({ output: OUTPUT_RE })
      } catch (e2) {
        console.error(TAG + ' output 필터 제거 실패: ' + e2)
      }
    })
    console.info(TAG + " Legendary Monsters 2.2.4 조합법 제거 규칙 등록 (mod: legendary_monsters · output: /legendary_monsters:/)")
  } catch (eReg) {
    console.error(TAG + ' ServerEvents.recipes 등록 실패: ' + eReg)
  }
})()
