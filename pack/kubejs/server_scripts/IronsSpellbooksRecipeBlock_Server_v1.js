// kubejs/server_scripts/IronsSpellbooksRecipeBlock_Server_v1.js
// 🚫 Iron's Spells 'n Spellbooks(irons_spellbooks 1.21.1-3.16.5) 조합법 전면 제거 — Iron's 아이템·블록·장비를 제작으로 만들 수 없게 한다
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 지시(2026-12-28): "Iron's Spells 'n Spellbooks 넣고 Mowzie's Mobs 넣고 / 생활월드에 영향없이 다막아"
//   · Iron's Spells 3.16.5 는 레시피 261개(data/irons_spellbooks/recipe/ — crafting_shaped 95 · crafting_shapeless 44 ·
//     smithing_transform 38 · alchemist_cauldron_fill 16 · alchemist_cauldron_empty 16 · alchemist_cauldron_brew 14 ·
//     create:emptying 15 · create:filling 15 · blasting 3 · stonecutting 2 · smelting 1 · smoking 1 · campfire_cooking 1)와
//     data/minecraft/recipe/alchemist_cauldron/soak_crying_obsidian.json 1개(연금술 가마솥 brew — minecraft 네임스페이스)가 있다.
//   · 기존 Cataclysm(CataclysmRecipeBlock_Server_v1.js) · Naturalist · Hybrid Aquatic · BOMD 와 같은 방식으로 서버에서 레시피를 전부 지운다.
//   · 이 파일은 **레시피만** 다룬다 — 모드 jar·아이템 자체는 지우지 않는다(RRPG 에서 나중에 꺼내 쓸 수 있음).
//     /give · /summon 같은 OP 지급과는 무관하다.
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   ① mod 필터 `{ mod: 'irons_spellbooks' }` — 레시피 ID 네임스페이스가 irons_spellbooks 인 모든 레시피(261/261).
//      결과가 바닐라인 레시피 22개(frozen_bone→bone_meal · hogskin→leather · pyrium→ancient_debris · poisonous_potato ·
//      patchouli guide_book · glass_bottle/water_bucket/bucket 계열 17개)도 재료가 Iron's 아이템이라 함께 지운다.
//   ② output 필터 `{ output: /irons_spellbooks:/ }` — 다른 네임스페이스 레시피가 결과로 Iron's 아이템을 내는 경우까지 덧으로 막는다.
//   ③ ID 필터 `{ id: 'minecraft:alchemist_cauldron/soak_crying_obsidian' }` — mod 필터(네임스페이스)에도 output 필터에도 안 걸리는
//      minecraft 네임스페이스 레시피 1개(결과 [] · byproduct crying_obsidian · type irons_spellbooks:alchemist_cauldron_brew)를
//      정확히 지운다. (이걸 지워야 연금술 가마솥 brew 레시피 15개가 모두 0건이 된다)
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [IronsSpellbooksRecipeBlock] 으로 시작하는 줄
(function () {
  var TAG = '[IronsSpellbooksRecipeBlock]'
  var MOD_ID = 'irons_spellbooks'
  var OUTPUT_RE = /irons_spellbooks:/
  var EXTRA_RECIPE_ID = 'minecraft:alchemist_cauldron/soak_crying_obsidian'

  try {
    ServerEvents.recipes(function (event) {
      // ① irons_spellbooks 네임스페이스 레시피 전부 (261/261)
      try {
        event.remove({ mod: MOD_ID })
      } catch (e1) {
        console.error(TAG + ' mod 필터 제거 실패: ' + e1)
      }
      // ② 다른 네임스페이스 레시피 중 결과가 irons_spellbooks:* 아이템인 것 전부
      try {
        event.remove({ output: OUTPUT_RE })
      } catch (e2) {
        console.error(TAG + ' output 필터 제거 실패: ' + e2)
      }
      // ③ minecraft:alchemist_cauldron/soak_crying_obsidian (data/minecraft/recipe · alchemist_cauldron_brew) 1개
      try {
        event.remove({ id: EXTRA_RECIPE_ID })
      } catch (e3) {
        console.error(TAG + ' id 필터 제거 실패: ' + e3)
      }
    })
    console.info(TAG + " Iron's Spells 조합법 제거 규칙 등록 (mod: irons_spellbooks · output: /irons_spellbooks:/ · id: " + EXTRA_RECIPE_ID + ')')
  } catch (eReg) {
    console.error(TAG + ' ServerEvents.recipes 등록 실패: ' + eReg)
  }
})()
