// kubejs/client_scripts/ArmourersJeiHide_Client_v1.js
// JEI(레시피 뷰어)에서 Armourer's Workshop(armourers_workshop 3.4.0-beta.3) 아이템·블록 전체를 숨긴다
//   · 형락님 지시(2026-12-29): "armourer 이 모드도 jei랑 못만들게 막아"
//   · 기존 CataclysmJeiHide_Client_v1.js · NaturalistJeiHide_Client_v1.js · HybridAquaticJeiHide_Client_v1.js 와 같은 방식 —
//       RecipeViewerEvents.removeEntries("item", ...) 에 KubeJS 재료 필터 "@armourers_workshop" 와 RegEx "/^armourers_workshop:/" 를 둘 다 건다.
//   · 조합법은 서버 스크립트 ArmourersRecipeBlock_Server_v1.js 가 38/38 지운다.
//     이 파일은 JEI 재료 목록(검색창 포함)에 남은 armourers_workshop:* 아이템·블록(134종)만 지운다 —
//     모드 jar·아이템 자체와 스킨 렌더링·착용·보관함·단축키(ArmourersKeys_Client_v1.js · ArmourersUndoKey_Client_v1.js)는 건드리지 않는다.
//   · RecipeViewerEvents 가 없는 환경(로드 스모크 목 등)에서는 조용히 건너뛴다.
//   · Rhino 주의: IIFE 안 var 만 · 화살표 함수/템플릿 리터럴 없음.
(function () {
  var TAG = "[ArmourersJeiHide] "
  if (typeof RecipeViewerEvents === "undefined") {
    console.info(TAG + "RecipeViewerEvents 없음 — 건너뜀")
    return
  }
  var FILTERS = ["@armourers_workshop", "/^armourers_workshop:/"]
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
  console.info(TAG + "로드 — JEI 에서 armourers_workshop 아이템·블록 전체 숨김 (@armourers_workshop · /^armourers_workshop:/)")
})()
