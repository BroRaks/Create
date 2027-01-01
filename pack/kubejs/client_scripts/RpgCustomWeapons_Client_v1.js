// kubejs/client_scripts/RpgCustomWeapons_Client_v1.js
// JEI(레시피 뷰어)에서 RRPG 직업 무기 25종(기본 4 + 초승달 쌍단검 + 신규 19 + 초보자 나무검)을 숨긴다
//   · kubejs:novice_wooden_sword (초보자 공용 나무검 — RRPG 첫 입장 1회 지급 · Lv.0)
//   · kubejs:warrior_sword · kubejs:rogue_dagger · kubejs:archer_bow · kubejs:mage_staff (4직업 기본 무기 · Lv.5)
//   · 제작 레시피가 없는 지급·상점 전용 무기라 JEI 조합법/검색창에 뜨지 않게 한다.
//   · 2026-12-24 구형 2D 커스텀 RPG 무기 49종 · shaman_talisman 완전 삭제로 숨김 목록도 5종만 남는다.
//   · KubeJS 2101.7.2 의 RecipeViewerEvents.removeEntries("item", ...) — NoGearCraft_Client_v1.js 와 같은 방식.
//   · RecipeViewerEvents 가 없는 환경(로드 스모크 목 등)에서는 조용히 건너뛴다.
(function () {
  var TAG = "[RpgCustomWeapons/JEI] "
  if (typeof RecipeViewerEvents === "undefined") {
    console.info(TAG + "RecipeViewerEvents 없음 — 건너뜀")
    return
  }
  // 숨김 목록 — 2027-01-01 부터 startup 표에서 자동으로 모은다(손으로 고칠 필요 없음).
  //   · 초보자 공용 나무검(kubejs:novice_wooden_sword)
  //   · 직업 기본 무기 4종(RpgJob.JOBS[].weapon — warrior_sword·rogue_dagger·archer_bow·mage_staff)
  //   · 커스텀 RPG 무기 전체(RpgCustomWeapons.allIds() — 초승달 쌍단검 + 신규 19종 = 20종)
  //   합계 25종. 표가 없는 목 환경에서는 기본 6종으로 폴백한다.
  var HIDDEN = []
  var SEEN = {}
  function addHidden(id) {
    var s = String(id === undefined || id === null ? '' : id).trim()
    if (!s || SEEN[s]) return
    SEEN[s] = 1
    HIDDEN.push(s)
  }
  addHidden('kubejs:novice_wooden_sword')
  try {
    var J0 = (typeof global !== 'undefined' && global) ? global.RpgJob : null
    if (J0 && J0.JOBS) {
      for (var ji = 0; ji < J0.JOBS.length; ji++) addHidden(J0.JOBS[ji].weapon)
    }
  } catch (eJ0) {}
  try {
    var C0 = (typeof global !== 'undefined' && global) ? global.RpgCustomWeapons : null
    if (C0 && typeof C0.allIds === 'function') {
      var cids = C0.allIds()
      for (var ci = 0; ci < cids.length; ci++) addHidden(cids[ci])
    }
  } catch (eC0) {}
  if (HIDDEN.length <= 1) {
    // 폴백(목 환경) — 2027-01-01 기준 6종
    addHidden('kubejs:crescent_twin_daggers')
    addHidden('kubejs:warrior_sword')
    addHidden('kubejs:rogue_dagger')
    addHidden('kubejs:archer_bow')
    addHidden('kubejs:mage_staff')
  }
  try {
    RecipeViewerEvents.removeEntries("item", function (event) {
      var ok = 0
      var fail = []
      for (var i = 0; i < HIDDEN.length; i++) {
        try {
          event.remove(HIDDEN[i])
          ok++
        } catch (e) { fail.push(HIDDEN[i] + ": " + e) }
      }
      console.info(TAG + "JEI 숨김 요청 " + ok + "/" + HIDDEN.length + "종" +
        (fail.length > 0 ? " / 실패 " + fail.length + "건: " + fail.join(" | ") : ""))
    })
  } catch (eReg) {
    console.error(TAG + "RecipeViewerEvents.removeEntries 등록 실패: " + eReg)
  }
})()
