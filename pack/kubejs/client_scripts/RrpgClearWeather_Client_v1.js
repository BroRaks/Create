// kubejs/client_scripts/RrpgClearWeather_Client_v1.js
// v1 (2026-12-26) — 형락님: "모험월드에 비는 왜와 항상맑음이라니까"
//
// 모험 차원(kubejs:rrpg · kubejs:rrpg_boss)은 항상 맑음.
//   · 바닐라 날씨는 오버월드와 공유(DerivedLevelData)라 서버에서 비를 끄면
//     생활 월드 날씨까지 맑아진다. 그래서 서버 날씨는 건드리지 않고,
//     모험 차원에 있는 동안만 클라이언트 비/천둥 레벨을 0으로 고정한다.
//     비 렌더링·빗소리·하늘 어두워짐이 전부 이 값 기준이라 화면은 항상 맑다.
//   · 생활 월드로 돌아가면 고정을 풀어 원래 날씨가 그대로 보인다.
(function () {
  var DIM = 'kubejs:rrpg'
  var DIM_BOSS = 'kubejs:rrpg_boss'
  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) return

  var __dimCache = null
  function clientDimId() {
    var __now = Date.now()
    if (__dimCache && (__now - __dimCache.at) < 250) return __dimCache.id
    var out = ''
    try {
      var lv = mc.level
      if (lv) {
        try { out = String(lv.dimension().location()) } catch (e0) { out = '' }
        if (!out || out === 'undefined') {
          try { var d0 = lv.dimension; if (d0 !== undefined && d0 !== null) out = String(d0) } catch (e1) {}
        }
      }
    } catch (e2) {}
    if (out === 'undefined' || out === 'null') out = ''
    __dimCache = { id: out, at: __now }
    return out
  }

  ClientEvents.tick(function (event) {
    var dim = clientDimId()
    if (dim !== DIM && dim !== DIM_BOSS) return
    var lv = null
    try { lv = mc.level } catch (e0) { lv = null }
    if (!lv) return
    try { lv.setRainLevel(0) } catch (e1) {}
    try { lv.setThunderLevel(0) } catch (e2) {}
  })
})()
