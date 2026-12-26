// kubejs/client_scripts/HybridAquaticJeiHide_Client_v1.js
// JEI(레시피 뷰어)에서 Hybrid Aquatic(hybrid_aquatic 1.7.5) + Hybrid API(hapi 1.2.1) 아이템 전체를 숨긴다
//   · 형락님 지시(2026-12-26): "Hybrid Aquatic 이거 넣고 자연스폰 막고 아이템드롭도막고 모델링만 가져와서 쓰자"
//   · 기존 CataclysmJeiHide_Client_v1.js · NaturalistJeiHide_Client_v1.js 와 같은 방식 —
//       RecipeViewerEvents.removeEntries("item", ...) 에 KubeJS 재료 필터 "@hybrid_aquatic" · "/^hybrid_aquatic:/" 와
//       Hybrid API 의 "@hapi" · "/^hapi:/" (creature_net) 를 건다.
//   · 조합법은 서버 스크립트 HybridAquaticRecipeBlock_Server_v1.js 가 지운다(hybrid_aquatic 288개 · hapi 1개).
//     이 파일은 JEI 재료 목록(검색창 포함)에 남은 hybrid_aquatic:* / hapi:* 아이템만 지운다 —
//     모드 jar·아이템 자체는 건드리지 않는다(3D 모델만 뽑아 쓰기 위해 jar 유지).
//   · RecipeViewerEvents 가 없는 환경(로드 스모크 목 등)에서는 조용히 건너뛴다.
//   · Rhino 주의: IIFE 안 var 만 · 화살표 함수/템플릿 리터럴 없음.
(function () {
  var TAG = "[HybridAquaticJeiHide] "
  if (typeof RecipeViewerEvents === "undefined") {
    console.info(TAG + "RecipeViewerEvents 없음 — 건너뜀")
    return
  }
  var FILTERS = ["@hybrid_aquatic", "/^hybrid_aquatic:/", "@hapi", "/^hapi:/"]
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
  console.info(TAG + "로드 — JEI 에서 hybrid_aquatic · hapi 아이템 전체 숨김 (@hybrid_aquatic · /^hybrid_aquatic:/ · @hapi · /^hapi:/)")
})()
