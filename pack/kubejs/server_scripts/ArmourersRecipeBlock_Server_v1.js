// kubejs/server_scripts/ArmourersRecipeBlock_Server_v1.js
// 🚫 Armourer's Workshop(armourers_workshop 3.4.0-beta.3) 조합법 전면 제거 —
//    JEI·작업대에서 armourers_workshop 아이템·블록(장비·염색·스킨 도구 등)을 만들 수 없게 한다
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 지시(2026-12-29): "armourer 이 모드도 jei랑 못만들게 막아"
//   · Armourer's Workshop 은 pack/mods/armourersworkshop-forge-1.21.1-3.4.0-beta.3.jar (modId armourers_workshop · 1.5.70 에서 3.2.7-beta → 3.4.0-beta.3 Veil 호환 패치로 교체).
//     스킨 렌더링·착용·보관함·단축키(ArmourersKeys_Client_v1.js · ArmourersUndoKey_Client_v1.js)는 그대로 쓰고,
//     제작(조합법)과 JEI 노출만 막는다.
//   · 기존 CataclysmRecipeBlock_Server_v1.js · NaturalistRecipeBlock_Server_v1.js · HybridAquaticRecipeBlock_Server_v1.js
//     와 같은 방식으로 서버에서 armourers_workshop 레시피를 전부 지운다.
//   · 이 파일은 **레시피만** 다룬다 — 모드 jar·아이템 자체는 지우지 않는다(스킨 기능 유지).
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   ① mod 필터 `{ mod: 'armourers_workshop' }` — 레시피 ID 네임스페이스가 armourers_workshop 인 모든 레시피.
//      KubeJS 2101.7.2 RecipeFilter.ModFilter 는 레시피 ID 네임스페이스(r.kjs$getMod())를 비교하므로
//      제작(모양·무형)은 물론 armourers_workshop 전용 제조 타입까지 전부 걸린다.
//   ② output 필터 `{ output: /armourers_workshop:/ }` — 다른 네임스페이스 레시피가 결과로 armourers_workshop:* 를
//      내는 경우까지 덧으로 막는다.
//
// ── 검증 (2026-12-29 · 3.2.7-beta · 3.4.0-beta.3 jar 직접 확인 — 레시피 구성 동일) ──
//   · data/armourers_workshop/recipe/ JSON 38개 — 전부 제작(minecraft:crafting_shaped 31 · crafting_shapeless 7),
//     38/38 모두 레시피 ID 가 armourers_workshop: 네임스페이스이고 결과도 armourers_workshop:* (고유 결과 36종) → ①로 38/38 제거.
//   · data/minecraft/recipe · 다른 네임스페이스 recipe 0개 (입력으로 armourers_workshop:* 만 쓰는 타 mod 레시피도 0건 — ②는 안전망).
//   · 아이템/블록 134종 전부 armourers_workshop: 네임스페이스.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [ArmourersRecipeBlock] 으로 시작하는 줄
(() => {
  var TAG = '[ArmourersRecipeBlock]'
  var MOD_ID = 'armourers_workshop'
  var OUTPUT_RE = /armourers_workshop:/

  try {
    ServerEvents.recipes(function (event) {
      // ① armourers_workshop 네임스페이스 레시피 전부 (38개 — 제작 31+7)
      try {
        event.remove({ mod: MOD_ID })
      } catch (e1) {
        console.error(TAG + ' mod 필터 제거 실패: ' + e1)
      }
      // ② 다른 네임스페이스 레시피 중 결과가 armourers_workshop:* 아이템인 것 전부
      try {
        event.remove({ output: OUTPUT_RE })
      } catch (e2) {
        console.error(TAG + ' output 필터 제거 실패: ' + e2)
      }
    })
    console.info(TAG + ' Armourer\'s Workshop 조합법 제거 규칙 등록 (mod: armourers_workshop · output: /armourers_workshop:/)')
  } catch (eReg) {
    console.error(TAG + ' ServerEvents.recipes 등록 실패: ' + eReg)
  }
})()
