// kubejs/client_scripts/RpgCustomWeapons_Client_v1.js
// JEI(레시피 뷰어)에서 RRPG 커스텀 RPG 무기 53종을 숨긴다
//   · 신규 49종(RpgCustomWeapons_Shared_v1.js: 도적 12 · 궁수 8 · 법사 10 · 도사 19)
//   · 기존 Lv.1 직업 무기 5종(kubejs:warrior_sword · rogue_dagger · archer_bow · mage_staff · shaman_talisman)
//   · 제작 레시피가 없는 드랍·보상·지급 전용 무기라 JEI 조합법/검색창에 뜨지 않게 한다.
//   · KubeJS 2101.7.2 의 RecipeViewerEvents.removeEntries("item", ...) — NoGearCraft_Client_v1.js 와 같은 방식.
//   · RecipeViewerEvents 가 없는 환경(로드 스모크 목 등)에서는 조용히 건너뛴다.
(function () {
  var TAG = "[RpgCustomWeapons/JEI] "
  if (typeof RecipeViewerEvents === "undefined") {
    console.info(TAG + "RecipeViewerEvents 없음 — 건너뜀")
    return
  }
  // RpgCustomWeapons_Shared_v1.js 표와 기존 Lv.1 직업 무기 4종 — 목록을 고칠 때 두 파일을 함께 고친다.
  var HIDDEN = [
    "kubejs:novice_wooden_sword",   // 초보자 공용 나무검 (RRPG 첫 입장 1회 지급 · 제작 없음) — 2026-12-24
    "kubejs:warrior_sword",
    "kubejs:rogue_dagger",
    "kubejs:archer_bow",
    "kubejs:mage_staff",
    "kubejs:shaman_talisman",
    "kubejs:breeze_dagger",
    "kubejs:dawn_dagger",
    "kubejs:frost_dagger",
    "kubejs:gale_twin_dagger",
    "kubejs:ember_dagger",
    "kubejs:tide_dagger",
    "kubejs:bloom_dagger",
    "kubejs:thunder_dagger",
    "kubejs:moonlit_dagger",
    "kubejs:abyss_dagger",
    "kubejs:kagura_dagger",
    "kubejs:celestial_dagger",
    "kubejs:breeze_bow",
    "kubejs:forest_bow",
    "kubejs:tide_bow",
    "kubejs:ember_bow",
    "kubejs:thunder_bow",
    "kubejs:frost_bow",
    "kubejs:windcaller_bow",
    "kubejs:amos_bow",
    "kubejs:breeze_staff",
    "kubejs:ember_staff",
    "kubejs:frost_staff",
    "kubejs:tide_staff",
    "kubejs:bloom_staff",
    "kubejs:thunder_staff",
    "kubejs:geo_staff",
    "kubejs:abyss_staff",
    "kubejs:skyward_atlas",
    "kubejs:kagura_staff",
    "kubejs:cheongpung_talisman",
    "kubejs:jinyeon_talisman",
    "kubejs:moon_bell",
    "kubejs:reed_fan",
    "kubejs:eumyang_talisman",
    "kubejs:hwayeom_talisman",
    "kubejs:pungnyeong_fan",
    "kubejs:suho_beads",
    "kubejs:cheongryong_rod",
    "kubejs:baekho_talisman",
    "kubejs:juhak_rod",
    "kubejs:hyeonmu_talisman",
    "kubejs:taegeuk_sword",
    "kubejs:byeokryeok_fan",
    "kubejs:cheonji_talisman",
    "kubejs:cheonpung_gohei",
    "kubejs:yeouiju_staff",
    "kubejs:banya_beads",
    "kubejs:seonnyeo_fan"
  ]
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
