// kubejs/server_scripts/HybridAquaticRecipeBlock_Server_v1.js
// 🚫 Hybrid Aquatic(hybrid_aquatic 1.7.5) + Hybrid API(hapi 1.2.1) 조합법 전면 제거 —
//    생활 월드에서 Hybrid Aquatic 아이템·블록·음식·장비를 제작/제련/대장간/석재절단으로 만들 수 없게 한다
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 지시(2026-12-26): "Hybrid Aquatic 이거 넣고 자연스폰 막고 아이템드롭도막고 모델링만 가져와서 쓰자"
//   · Hybrid Aquatic 1.7.5 는 jar 안에 레시피 288개(제작 177 · 석재절단 67 · 제련/캠프파이어/훈연 36 · 대장간 8)와
//     hapi 1.2.1 에 `hapi:creature_net`(생물 포획 그물) 레시피 1개가 들어 있다.
//   · 기존 CataclysmRecipeBlock_Server_v1.js · NaturalistRecipeBlock_Server_v1.js 와 같은 방식으로
//     서버에서 레시피를 전부 지운다.
//   · 이 파일은 **레시피만** 다룬다 — 모드 jar·아이템 자체는 지우지 않는다(3D 모델만 뽑아 쓰기 위해 jar 유지).
//     /give · /summon 같은 OP 지급과는 무관하다.
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   ① mod 필터 `{ mod: 'hybrid_aquatic' }` — 레시피 ID 네임스페이스가 hybrid_aquatic 인 모든 레시피(288개).
//      KubeJS 2101.7.2 RecipeFilter.ModFilter 는 레시피 ID 네임스페이스(r.kjs$getMod())를 비교하므로
//      제작(모양·무형) · 석재절단 · 제련 · 캠프파이어 · 훈연 · 대장간(smithing_transform) 까지 전부 걸린다.
//   ② output 필터 `{ output: /hybrid_aquatic:/ }` — 다른 네임스페이스 레시피가 결과로 hybrid_aquatic:* 아이템을
//      내는 경우까지 덧으로 막는다.
//   ③ mod 필터 `{ mod: 'hapi' }` — Hybrid API 의 `hapi:creature_net` 레시피(막대기+실로 제작). 하이브리드 생물 포획용
//      아이템이라 차단한다.
//
// ── 검증 (2026-12-26 · hybrid_aquatic-neoforge-1.21.1-1.7.5.jar · hapi-neoforge-1.21.1-1.2.1.jar 직접 확인) ──
//   · data/hybrid_aquatic/recipe/ JSON 288개 타입 분포:
//       minecraft:crafting_shaped 155 · minecraft:crafting_shapeless 22 · minecraft:stonecutting 67 ·
//       minecraft:campfire_cooking 12 · minecraft:smelting 12 · minecraft:smoking 12 · minecraft:smithing_transform 8
//     288개 모두 레시피 ID 가 hybrid_aquatic: 네임스페이스라 ① mod 필터로 288/288 제거된다.
//     281개는 결과도 hybrid_aquatic:*, 7개(bone_meal · dried_kelp 3종 · gunpowder · sponge · trident)는
//     결과가 바닐라(하이브리드 재료를 바닐라 아이템으로 바꾸는 레시피)라 ②에는 안 걸리지만 ①이 잡는다.
//   · data/minecraft/recipe 는 jar 에 0개.
//   · hapi jar 레시피는 data/hapi/recipe/creature_net.json 1개뿐 — ③이 잡는다.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [HybridAquaticRecipeBlock] 으로 시작하는 줄
(() => {
  var TAG = '[HybridAquaticRecipeBlock]'
  var MOD_ID = 'hybrid_aquatic'
  var API_MOD_ID = 'hapi'
  var OUTPUT_RE = /hybrid_aquatic:/

  try {
    ServerEvents.recipes(function (event) {
      // ① hybrid_aquatic 네임스페이스 레시피 전부
      try {
        event.remove({ mod: MOD_ID })
      } catch (e1) {
        console.error(TAG + ' mod 필터 제거 실패: ' + e1)
      }
      // ② 다른 네임스페이스 레시피 중 결과가 hybrid_aquatic:* 아이템인 것 전부
      try {
        event.remove({ output: OUTPUT_RE })
      } catch (e2) {
        console.error(TAG + ' output 필터 제거 실패: ' + e2)
      }
      // ③ Hybrid API(hapi) 레시피 — creature_net
      try {
        event.remove({ mod: API_MOD_ID })
      } catch (e3) {
        console.error(TAG + ' hapi mod 필터 제거 실패: ' + e3)
      }
    })
    console.info(TAG + ' Hybrid Aquatic 조합법 제거 규칙 등록 (mod: hybrid_aquatic · output: /hybrid_aquatic:/ · mod: hapi)')
  } catch (eReg) {
    console.error(TAG + ' ServerEvents.recipes 등록 실패: ' + eReg)
  }
})()
