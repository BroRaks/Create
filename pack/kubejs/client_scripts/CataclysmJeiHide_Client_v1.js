// kubejs/client_scripts/CataclysmJeiHide_Client_v1.js
// JEI(레시피 뷰어)에서 L'Ender's Cataclysm(cataclysm) 아이템 전체를 숨긴다
//   · 형락님 지시(2026-12-24): "대격변 모드 아이템들 JEI에 보이는데 다지워"
//   · Cataclysm 3.33 은 1.5.42 에 복원되어 pack-builder/split-mods 조각(part1~3)으로 팩에 들어 있다 —
//     아이템 모델 301개·블록 133개가 JEI 재료 목록과 검색창에 그대로 떴다.
//   · 조합법은 서버 스크립트 CataclysmRecipeBlock_Server_v1.js 가 210/210 이미 지운다.
//     이 파일은 JEI 재료 목록(검색창 포함)에 남은 cataclysm:* 아이템만 지운다 — 모드 jar·아이템 자체는 건드리지 않는다.
//   · KubeJS 2101.7.2 의 RecipeViewerEvents.removeEntries("item", ...) — RpgCustomWeapons_Client_v1.js 와 같은 방식.
//     JEI 런타임이 준비되면 KubeJS JEI 플러그인(KubeJSJEIPlugin#onRuntimeAvailable)이 이 이벤트를
//     CLIENT 스크립트로 보내고, JEIRemoveEntriesKubeEvent.remove(필터) 가 맞는 아이템을 모아
//     IJeiRuntime.getIngredientManager().removeIngredientsAtRuntime(VanillaTypes.ITEM_STACK, ...) 로 지운다.
//   · 필터는 KubeJS 재료(Ingredient) 문법 그대로 —
//       "@cataclysm"     → NamespaceIngredient : 아이템 네임스페이스가 cataclysm 인 전부
//       "/^cataclysm:/"  → RegExIngredient     : 아이템 ID 가 cataclysm: 로 시작하는 전부(이중 안전망)
//   · RecipeViewerEvents 가 없는 환경(로드 스모크 목 등)에서는 조용히 건너뛴다.
//   · Rhino 주의: IIFE 안 var 만 · 화살표 함수/템플릿 리터럴 없음.
(function () {
  var TAG = "[CataclysmJeiHide] "
  if (typeof RecipeViewerEvents === "undefined") {
    console.info(TAG + "RecipeViewerEvents 없음 — 건너뜀")
    return
  }
  var FILTERS = ["@cataclysm", "/^cataclysm:/"]
  try {
    RecipeViewerEvents.removeEntries("item", function (event) {
      // ★ Java 콜백 — var 만
      var done = []
      var failed = []
      for (var i = 0; i < FILTERS.length; i++) {
        try {
          event.remove(FILTERS[i])
          done.push(FILTERS[i])
        } catch (e) {
          failed.push(FILTERS[i] + ": " + e)
        }
      }
      console.info(TAG + "JEI 숨김 요청 " + done.length + "/" + FILTERS.length + "개 필터 (" + done.join(", ") + ")" +
        (failed.length > 0 ? " / 실패 " + failed.length + "건: " + failed.join(" | ") : ""))
    })
  } catch (eReg) {
    console.error(TAG + "RecipeViewerEvents.removeEntries 등록 실패: " + eReg)
  }
  console.info(TAG + "로드 — JEI 에서 cataclysm 아이템 전체 숨김 (@cataclysm · /^cataclysm:/)")
})()
