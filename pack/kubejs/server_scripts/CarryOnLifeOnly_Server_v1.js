// kubejs/server_scripts/CarryOnLifeOnly_Server_v1.js
// Carry On 생활 월드 전용 (2026-12-25 형락님: "생활월드만 사용가능하게")
//
//   · 생활 월드(오버월드·네더·엔더 등 RRPG 밖 모든 차원)에서는 그대로 사용 가능.
//   · 모험 차원(kubejs:rrpg · kubejs:rrpg_boss)에서는 들 수 없다.
//     Carry On 설정에는 차원 블랙리스트가 없어서, 모험 차원에서 들고 있는 상태가 되면
//     PlacementHandler.placeCarried() 로 즉시 그 자리에 내려놓는다(사망 시/ /carryon clear 와 같은 경로).
//     들고 차원 이동해 들어와도 같은 처리로 내려놓아진다. 아이템이 사라지는 clear 가 아니다.
//   · 검사 주기 2틱(0.1초) — 집어 든 직후 바로 내려놓아져 사실상 사용 불가.
(function () {
  'use strict'
  var TAG = '[CarryOnLifeOnly]'
  var DIM = 'kubejs:rrpg'
  var DIM_BOSS = 'kubejs:rrpg_boss'

  var DataManager = null
  var Placement = null
  try { DataManager = Java.loadClass('tschipp.carryon.common.carry.CarryOnDataManager') } catch (e1) { DataManager = null }
  try { Placement = Java.loadClass('tschipp.carryon.common.carry.PlacementHandler') } catch (e2) { Placement = null }
  if (!DataManager || !Placement) {
    console.error(TAG + ' Carry On API 클래스를 찾지 못해 모험 차원 차단을 사용할 수 없습니다.')
    return
  }

  var errLogged = false
  var tickN = 0

  function playerDimId(p) {
    if (!p) return ''
    try {
      var d = p.level.dimension
      if (d) return String(typeof d === 'function' ? d().location() : d)
    } catch (e1) {}
    try { return String(p.level().dimension().location()) } catch (e2) {}
    return ''
  }

  try {
    PlayerEvents.tick(function (event) {
      try {
        tickN++
        if (tickN % 2 !== 0) return
        var p = event.player
        if (!p) return
        var dim = playerDimId(p)
        if (dim !== DIM && dim !== DIM_BOSS) return
        var carry = null
        try { carry = DataManager.getCarryData(p) } catch (e1) { carry = null }
        if (!carry) return
        var carrying = false
        try { carrying = !!carry.isCarrying() } catch (e2) { carrying = false }
        if (!carrying) return
        try {
          Placement.placeCarried(p)
          console.info(TAG + ' 모험 차원에서 Carry On 강제 내려놓기 (' + dim + ')')
          try { p.tell(Text.of('§7[Carry On] 모험 월드에서는 들 수 없어 내려놓았어요.')) } catch (e3) {}
        } catch (e4) {
          if (!errLogged) { errLogged = true; console.error(TAG + ' placeCarried 실패: ' + e4) }
        }
      } catch (eT) {}
    })
  } catch (eReg) {
    console.error(TAG + ' PlayerEvents.tick 등록 실패: ' + eReg)
  }

  console.info(TAG + ' 로드 완료 — Carry On 생활 월드 전용 (모험 차원 강제 내려놓기)')
})()
