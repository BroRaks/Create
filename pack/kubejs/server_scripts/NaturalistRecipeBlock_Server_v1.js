// kubejs/server_scripts/NaturalistRecipeBlock_Server_v1.js
// 🚫 Naturalist(naturalist 2.0.7) 조합법 전면 제거 — 생활 월드에서 Naturalist 아이템·블록·음식을 제작/제련/석재절단으로 만들 수 없게 한다
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 지시(2026-12-26): "새로 추가된 몹모드하고에서 구조물이나 엔티티들이나 템들 생활월드에 나오는지 확인하고 나오면 안나오게막고"
//   · Naturalist 2.0.7 은 1.5.57(커밋 8e65964)에서 모험 차원 숲 곰·멧돼지 교체용으로 추가됐고,
//     모드 jar 안에 자연 스폰 동물 50종 · 개미언덕 월드젠 2종 · 레시피 102개 · 아이템/블록 100종 이상이 들어 있다.
//   · 기존 Cataclysm(CataclysmRecipeBlock_Server_v1.js) · 전투 애드온(CombatAddonRecipeBlock_Server_v1.js)과 같은 방식으로
//     서버에서 naturalist 레시피를 전부 지운다.
//   · 이 파일은 **레시피만** 다룬다 — 모드 jar·아이템 자체는 지우지 않는다(RRPG 숲 곰·멧돼지가 Naturalist 개체라서
//     모드 jar 는 남아야 한다). /give · /summon 같은 OP 지급과는 무관하다.
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   ① mod 필터 `{ mod: 'naturalist' }` — 레시피 ID 네임스페이스가 naturalist 인 모든 레시피.
//      KubeJS 2101.7.2 RecipeFilter.ModFilter 는 레시피 ID 네임스페이스(r.kjs$getMod())를 비교하므로
//      제작(모양·무형) · 제련(smelting) · 캠프파이어 · 훈연(smoking) · 석재절단기 · Naturalist 전용 `naturalist:net` 타입까지 전부 걸린다.
//   ② output 필터 `{ output: /naturalist:/ }` — 다른 네임스페이스 레시피가 결과로 naturalist:* 아이템을 내는 경우까지 덧으로 막는다.
//      (minecraft: 네임스페이스인 data/minecraft/recipe 4개(cake · leather · pumpkin_pie · spectral_arrow)는 결과가 바닐라 아이템이라
//       ①·② 어느 쪽에도 걸리지 않는다 → 바닐라 레시피 그대로 유지)
//
// ── 검증 (2026-12-26 · naturalist-2.0.7-neoforge-1.21.1.jar 직접 확인) ─────────────
//   · data/naturalist/recipe/ JSON 102개 타입 분포:
//       minecraft:crafting_shaped 24 · minecraft:crafting_shapeless 17 · minecraft:smelting 17 ·
//       minecraft:campfire_cooking 15 · minecraft:smoking 15 · minecraft:stonecutting 12 · naturalist:net 2
//     (총 102개 — 모두 레시피 ID 가 naturalist: 네임스페이스라 ① mod 필터로 102/102 제거된다.
//      그중 96개는 결과도 naturalist:* 라 ② output 필터에도 걸리고, 6개(cake · dirt · cod_bucket · leather · pumpkin_pie ·
//      spectral_arrow — naturalist 재료를 바닐라 아이템으로 바꾸는 레시피)는 결과가 바닐라라 ②에는 안 걸리지만 ①이 잡는다.)
//   · data/minecraft/recipe/ 4개(cake · leather · pumpkin_pie · spectral_arrow)는 바닐라 레시피와 같은 내용 —
//     지우지 않는다. ①·② 어느 쪽에도 안 걸린다(IDs 가 minecraft: 이고 결과도 바닐라).
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [NaturalistRecipeBlock] 으로 시작하는 줄
(() => {
  var TAG = '[NaturalistRecipeBlock]'
  var MOD_ID = 'naturalist'
  var OUTPUT_RE = /naturalist:/

  try {
    ServerEvents.recipes(function (event) {
      // ① naturalist 네임스페이스 레시피 전부 (바닐라 타입 + naturalist:net 포함)
      try {
        event.remove({ mod: MOD_ID })
      } catch (e1) {
        console.error(TAG + ' mod 필터 제거 실패: ' + e1)
      }
      // ② 다른 네임스페이스 레시피 중 결과가 naturalist:* 아이템인 것 전부
      try {
        event.remove({ output: OUTPUT_RE })
      } catch (e2) {
        console.error(TAG + ' output 필터 제거 실패: ' + e2)
      }
    })
    console.info(TAG + ' Naturalist 조합법 제거 규칙 등록 (mod: naturalist · output: /naturalist:/)')
  } catch (eReg) {
    console.error(TAG + ' ServerEvents.recipes 등록 실패: ' + eReg)
  }
})()
