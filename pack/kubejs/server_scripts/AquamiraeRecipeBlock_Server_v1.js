// kubejs/server_scripts/AquamiraeRecipeBlock_Server_v1.js
// 🚫 Aquamirae(aquamirae 7.2.13 · 필수 의존성 Fragmentum 5.6.0 신규) 조합법 전면 제거 — Aquamirae 7.2.13 아이템·블록·장비를 제작(제련 포함)으로 만들 수 없게 한다
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
  //   형락님 지시(2026-12-28): "Legendary Monsters / Block Factory's Bosses / Luminous Beasts / 이거도 넣고 차단잘해" +
  //     "Qliphoth Awakening / Aquamirae 넣고 잘막아줘" — 보스 모드 5종 한 세트 · 생활 월드 영향 0.
//   · data/aquamirae/recipe 38개(무기 11 · 갑옷 smithing 11 · 음식·재료·기타 16). 모두 aquamirae 네임스페이스 — 다른 네임스페이스 레시피 0.
//   · 기존 Cataclysm · Naturalist · Hybrid Aquatic · BOMD · Iron's · Mowzie 와 같은 방식으로 서버에서 레시피를 전부 지운다.
//   · 이 파일은 **레시피만** 다룬다 — 모드 jar·아이템 자체는 지우지 않는다(RRPG 에서 나중에 꺼내 쓸 수 있음).
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   ① mod 필터 `{ mod: 'aquamirae' }` — 레시피 ID 네임스페이스가 aquamirae 인 모든 레시피(38/38).
//   ② output 필터 `{ output: /aquamirae:/ }` — 다른 네임스페이스 레시피가 결과로 aquamirae 아이템을 내는 경우까지 덧으로 막는다.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [AquamiraeRecipeBlock] 으로 시작하는 줄
(function () {
  var TAG = '[AquamiraeRecipeBlock]'
  var MOD_ID = 'aquamirae'
  var OUTPUT_RE = /aquamirae:/

  try {
    ServerEvents.recipes(function (event) {
      // ① aquamirae 네임스페이스 레시피 전부 (38/38)
      try {
        event.remove({ mod: MOD_ID })
      } catch (e1) {
        console.error(TAG + ' mod 필터 제거 실패: ' + e1)
      }
      // ② 다른 네임스페이스 레시피 중 결과가 aquamirae:* 아이템인 것 전부
      try {
        event.remove({ output: OUTPUT_RE })
      } catch (e2) {
        console.error(TAG + ' output 필터 제거 실패: ' + e2)
      }
    })
    console.info(TAG + " Aquamirae 7.2.13 조합법 제거 규칙 등록 (mod: aquamirae · output: /aquamirae:/)")
  } catch (eReg) {
    console.error(TAG + ' ServerEvents.recipes 등록 실패: ' + eReg)
  }
})()
