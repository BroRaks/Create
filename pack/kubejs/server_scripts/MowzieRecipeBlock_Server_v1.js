// kubejs/server_scripts/MowzieRecipeBlock_Server_v1.js
// 🚫 Mowzie's Mobs(mowziesmobs 1.8.2) 조합법 전면 제거 — Mowzie 아이템·블록·도구를 제작(제련 포함)으로 만들 수 없게 한다
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 지시(2026-12-28): "Iron's Spells 'n Spellbooks 넣고 Mowzie's Mobs 넣고 / 생활월드에 영향없이 다막아"
//   · Mowzie's Mobs 1.8.2 은 레시피 12개(data/mowziesmobs/recipe/)가 있다:
//       blowgun · dart · naga_fang_dagger · spear · painted_acacia · painted_acacia_block_from_slab · painted_acacia_slab ·
//       thatch_block · jungle_planks_from_clawed_log · charcoal · grottol_smelt · grottol_blast
//     (결과가 바닐라인 것 4개: charcoal · grottol_smelt→diamond · grottol_blast→diamond · jungle_planks→minecraft:jungle_planks —
//      재료가 Mowzie 아이템이라 함께 지운다. 다른 네임스페이스 레시피(data/minecraft/recipe 등)는 없다.)
//   · 기존 Cataclysm · Naturalist · Hybrid Aquatic · BOMD 와 같은 방식으로 서버에서 레시피를 전부 지운다.
//   · 이 파일은 **레시피만** 다룬다 — 모드 jar·아이템 자체는 지우지 않는다(RRPG 에서 나중에 꺼내 쓸 수 있음).
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   ① mod 필터 `{ mod: 'mowziesmobs' }` — 레시피 ID 네임스페이스가 mowziesmobs 인 모든 레시피(12/12).
//   ② output 필터 `{ output: /mowziesmobs:/ }` — 다른 네임스페이스 레시피가 결과로 Mowzie 아이템을 내는 경우까지 덧으로 막는다.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [MowzieRecipeBlock] 으로 시작하는 줄
(function () {
  var TAG = '[MowzieRecipeBlock]'
  var MOD_ID = 'mowziesmobs'
  var OUTPUT_RE = /mowziesmobs:/

  try {
    ServerEvents.recipes(function (event) {
      // ① mowziesmobs 네임스페이스 레시피 전부 (12/12)
      try {
        event.remove({ mod: MOD_ID })
      } catch (e1) {
        console.error(TAG + ' mod 필터 제거 실패: ' + e1)
      }
      // ② 다른 네임스페이스 레시피 중 결과가 mowziesmobs:* 아이템인 것 전부
      try {
        event.remove({ output: OUTPUT_RE })
      } catch (e2) {
        console.error(TAG + ' output 필터 제거 실패: ' + e2)
      }
    })
    console.info(TAG + " Mowzie's Mobs 조합법 제거 규칙 등록 (mod: mowziesmobs · output: /mowziesmobs:/)")
  } catch (eReg) {
    console.error(TAG + ' ServerEvents.recipes 등록 실패: ' + eReg)
  }
})()
