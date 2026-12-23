// kubejs/server_scripts/CataclysmRecipeBlock_Server_v1.js
// 🚫 L'Ender's Cataclysm(cataclysm) 조합법 전면 제거 — 생활 월드·일반 플레이에서 대격변 무기·장비·아이템 조합/획득 차단
//
// ── 왜 필요한가 ─────────────────────────────────────────────────
//   형락님 지시(2026-12-24): "무기도 만들거나 못얻게"
//   · L'Ender's Cataclysm 3.33 jar 는 pack-builder/split-mods 조각으로 팩에 남아 있다(1.5.39 핫픽스 — cataclysm 이
//     split-mods 에 있어 34003c2 모드 정리 때 빠졌던 lionfishapi 와 함께 남음).
//   · 같은 날 구조물 생성 차단(pack/kubejs/data/cataclysm/) + 자연 스폰 차단(pack/config/incontrol/spawn.json ·
//     RpgModSpawnBlock_Server_v1.js)을 되살렸지만, 그것만으로는 플레이어가 대격변 재료·조각을 모아
//     작업대·제련·대장간·석재절단기·대격변 전용 제작대(weapon_fusion · amethyst_bless)로 대격변 무기·장비를
//     직접 만들 수 있다. 그래서 cataclysm 레시피를 서버에서 전부 지운다.
//   · 이 파일은 **레시피만** 다룬다 — 모드 jar·아이템 자체는 지우지 않는다(RRPG 보스/드롭에 쓸 수 있게 남겨 둠,
//     jar 제거나 유지 여부는 형락님 결정 대기). /give · /summon · 스폰 알 같은 OP·RRPG 직접 지급과는 무관하다.
//
// ── 무엇을 지우나 ───────────────────────────────────────────────
//   ① mod 필터 `{ mod: 'cataclysm' }` — 레시피 ID 네임스페이스가 cataclysm 인 모든 레시피.
//      KubeJS 2101.7.2 RecipeFilter.ModFilter 는 레시피 ID 네임스페이스(r.kjs$getMod())를 비교하므로
//      모양·무형·제련·용광로·대장간·석재절단기 같은 바닐라 타입은 물론 Cataclysm 커스텀 타입까지 전부 걸린다.
//   ② output 필터 `{ output: /cataclysm:/ }` — 다른 네임스페이스(바닐라·다른 모드) 레시피가 결과로
//      cataclysm:* 아이템을 내는 경우까지 덧으로 막는다.
//
// ── 검증 (2026-12-24 · cataclysm-3.33.jar 직접 확인) ─────────────
//   · data/cataclysm/recipe/ JSON 210개 타입 분포:
//       minecraft:crafting_shaped 104 · minecraft:stonecutting 72 · minecraft:crafting_shapeless 12 ·
//       minecraft:smithing_transform 9 · cataclysm:weapon_fusion 8 · minecraft:smelting 2 ·
//       minecraft:blasting 2 · cataclysm:amethyst_bless 1
//     (총 210개 — weapon_fusion 8 + amethyst_bless 1 = 9개가 Cataclysm 커스텀 제조 타입)
//   · 결과 아이템: 209개가 cataclysm:* 아이템, 1개(bone_meal.json)는 minecraft:bone_meal.
//     모든 레시피 ID 가 cataclysm 네임스페이스이므로 ① mod 필터만으로 210/210(100%) 제거된다.
//   · 이 팩의 다른 모드 jar 레시피 중 cataclysm:* 를 참조(재료·결과)하는 것 0건 — ② 필터는 추가 안전망용.
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/server.log → [CataclysmRecipeBlock] 으로 시작하는 줄
(() => {
  var TAG = '[CataclysmRecipeBlock]'
  var MOD_ID = 'cataclysm'
  var OUTPUT_RE = /cataclysm:/

  try {
    ServerEvents.recipes(function (event) {
      // ① cataclysm 네임스페이스 레시피 전부 (바닐라 타입 + cataclysm 커스텀 타입 포함)
      try {
        event.remove({ mod: MOD_ID })
      } catch (e1) {
        console.error(TAG + ' mod 필터 제거 실패: ' + e1)
      }
      // ② 다른 네임스페이스 레시피 중 결과가 cataclysm:* 아이템인 것 전부
      try {
        event.remove({ output: OUTPUT_RE })
      } catch (e2) {
        console.error(TAG + ' output 필터 제거 실패: ' + e2)
      }
    })
    console.info(TAG + ' Cataclysm 조합법 제거 규칙 등록 (mod: cataclysm · output: /cataclysm:/)')
  } catch (eReg) {
    console.error(TAG + ' ServerEvents.recipes 등록 실패: ' + eReg)
  }
})()
