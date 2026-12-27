// kubejs/server_scripts/BomdRecipeBlock_Server_v1.js
// 🚫 Bosses of Mass Destruction(bosses_of_mass_destruction 1.3.3) 조합법 전면 제거 — BOMD 아이템·블록·음식을 제작으로 만들 수 없게 한다
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 지시(2026-12-27): "그거넣고 자연스폰 막고 구조물 생성 막고" + "jei막고 아이템드롭도막고"
//   · Bosses of Mass Destruction Forge/NeoForge 1.3.3(BOMD-NeoForge-1.21-1.3.3.jar) 은 보스 4종
//     (lich · obsidilith · gauntlet · void_blossom)과 아이템 21종 · 블록 12종 · 레시피 7개가 들어 있다.
//   · 기존 Cataclysm(CataclysmRecipeBlock_Server_v1.js) · Naturalist(NaturalistRecipeBlock_Server_v1.js) ·
//     Hybrid Aquatic(HybridAquaticRecipeBlock_Server_v1.js) 과 같은 방식으로 서버에서 BOMD 레시피를 전부 지운다.
//   · 이 파일은 **레시피만** 다룬다 — 모드 jar·아이템 자체는 지우지 않는다
//     (형락님 메모: "20렙 초반 보스 그거 쓸꺼야" — Void Blossom 을 별도 보스 연결 작업에서 사용 예정).
//     /give · /summon 같은 OP 지급과는 무관하다.
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   ① mod 필터 `{ mod: 'bosses_of_mass_destruction' }` — 레시피 ID 네임스페이스가 bosses_of_mass_destruction 인 모든 레시피.
//      jar 직접 확인: data/bosses_of_mass_destruction/recipe/ 7개
//        blast_amplifier · brimstone_nectar · charged_ender_pearl · earthdive_spear · levitation_block · mob_ward · void_lily
//      (전부 minecraft:crafting_shaped 4 · minecraft:crafting_shapeless 3, 결과도 전부 bosses_of_mass_destruction:*)
//   ② output 필터 `{ output: /bosses_of_mass_destruction:/ }` — 다른 네임스페이스 레시피가 결과로 BOMD 아이템을 내는 경우까지 덧으로 막는다.
//      (BOMD jar 에 data/minecraft/recipe 등 다른 네임스페이스 레시피는 없다 — 바닐라 레시피 무간섭)
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [BomdRecipeBlock] 으로 시작하는 줄
(function () {
  var TAG = '[BomdRecipeBlock]'
  var MOD_ID = 'bosses_of_mass_destruction'
  var OUTPUT_RE = /bosses_of_mass_destruction:/

  try {
    ServerEvents.recipes(function (event) {
      // ① bosses_of_mass_destruction 네임스페이스 레시피 전부 (7/7)
      try {
        event.remove({ mod: MOD_ID })
      } catch (e1) {
        console.error(TAG + ' mod 필터 제거 실패: ' + e1)
      }
      // ② 다른 네임스페이스 레시피 중 결과가 bosses_of_mass_destruction:* 아이템인 것 전부
      try {
        event.remove({ output: OUTPUT_RE })
      } catch (e2) {
        console.error(TAG + ' output 필터 제거 실패: ' + e2)
      }
    })
    console.info(TAG + ' BOMD 조합법 제거 규칙 등록 (mod: bosses_of_mass_destruction · output: /bosses_of_mass_destruction:/)')
  } catch (eReg) {
    console.error(TAG + ' ServerEvents.recipes 등록 실패: ' + eReg)
  }
})()
