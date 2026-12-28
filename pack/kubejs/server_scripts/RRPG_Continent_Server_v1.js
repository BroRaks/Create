// kubejs/server_scripts/RRPG_Continent_Server_v1.js
// 🏝️ RRPG 단일 섬 다리 (v1 · 2026-12-20 v7 4구역 통합 — 초원/숲/어두운 숲/늪지 + 늪지 보스 텔포진)
//
// ── 하는 일 ───────────────────────────────────────────────────
//   2026-12-20 v5 개편으로 다른 대륙 테마 섬 8곳(sakura_mushroom ~ dragon_jungle)은 모두 제거하고
//   시작 섬(starter · 반경 580 · 4구역: 초원·숲·어두운 숲·늪지 · 늪지 보스 텔포진 1곳) 하나만 남겼다. 이 파일은 그 단일 섬을 기준으로
//   포탈 · 지도 스크립트가 부르는 다리(global.RRPGWorld.srv)만 채운다.
//
//   · 실제 섬 생성은 RRPG_Server_v1.js (분할 생성기 · rrpg_built_v7) 가 한다.
//     이 파일은 srv.isIslandBuilt · srv.ensureIsland · srv.isInSafeZone · srv.buildIsland 만 연결한다.
//   · RRPG_Server_v1.js 가 먼저(또는 나중에) 로드돼도 동작하도록 모든 호출은 런타임에 SRV 를 찾아 부른다.
//
// ── KubeJS/Rhino 규칙 ────────────────────────────────────────
//   · IIFE 안에서 var 만 사용. 화살표 함수/템플릿 리터럴/전개 연산자 금지.
(function () {
  var W = (typeof global !== 'undefined' && global && global.RRPGWorld) ? global.RRPGWorld : null
  if (!W) {
    console.error('[RRPG대륙] kubejs/startup_scripts/RRPG_World_Shared_v1.js 가 없습니다. 파일을 넣고 게임을 "재시작"하세요.')
    return
  }
  var TAG = '[RRPG대륙] '
  var SRV = W.srv
  var STARTER = W.STARTER_ID
  var ISLAND2 = 'island2'
  var ISLAND3 = 'island3'

  function isStarter(id) { return String(id || '') === STARTER }
  function isIsland2(id) { return String(id || '') === ISLAND2 }
  function isIsland3(id) { return String(id || '') === ISLAND3 }

  function starterBuilt(server) {
    if (!server) return false
    try {
      if (typeof SRV.isStarterBuilt === 'function') return !!SRV.isStarterBuilt(server)
    } catch (e0) {}
    try { return String(server.persistentData.getString(W.STARTER_BUILT_KEY) || '') === '1' } catch (e1) { return false }
  }

  function ensureStarter(server) {
    if (!server) return false
    if (starterBuilt(server)) return true
    try {
      if (typeof SRV.ensureStarter === 'function') return !!SRV.ensureStarter(server)
    } catch (e0) {}
    return false
  }

  // ── 포탈 · 지도가 부르는 다리 ───────────────────────────────
  function island2Built(server) {
    if (!server) return false
    try { if (typeof SRV.isIsland2Built === 'function') return !!SRV.isIsland2Built(server) } catch (e0) {}
    try { return String(server.persistentData.getString(W.STARTER_BUILT_KEY2 || 'rrpg_built_i2_v2') || '') === '1' } catch (e1) { return false }
  }
  function ensureIsland2(server) {
    if (!server) return false
    if (island2Built(server)) return true
    try { if (typeof SRV.ensureIsland2 === 'function') return !!SRV.ensureIsland2(server, false) } catch (e0) {}
    return false
  }
  function island3Built(server) {
    if (!server) return false
    try { if (typeof SRV.isIsland3Built === 'function') return !!SRV.isIsland3Built(server) } catch (e0) {}
    try { return String(server.persistentData.getString(W.STARTER_BUILT_KEY3 || 'rrpg_built_i3_v2') || '') === '1' } catch (e1) { return false }
  }
  function ensureIsland3(server) {
    if (!server) return false
    if (island3Built(server)) return true
    try { if (typeof SRV.ensureIsland3 === 'function') return !!SRV.ensureIsland3(server, false) } catch (e0) {}
    return false
  }
  SRV.isIslandBuilt = function (server, id) {
    if (isStarter(id)) return starterBuilt(server)
    if (isIsland2(id)) return island2Built(server)
    if (isIsland3(id)) return island3Built(server)
    return false
  }
  SRV.ensureIsland = function (server, id) {
    if (isStarter(id)) return ensureStarter(server)
    if (isIsland2(id)) return ensureIsland2(server)
    if (isIsland3(id)) return ensureIsland3(server)
    return false
  }
  SRV.buildIsland = function (server, id, force) {
    if (isStarter(id)) { if (force) RRPG_FORCE_STARTER_REBUILD = true; return ensureStarter(server) }
    if (isIsland3(id)) {
      try { if (typeof SRV.ensureIsland3 === 'function') return !!SRV.ensureIsland3(server, !!force) } catch (e0) {}
      return false
    }
    if (isIsland2(id)) {
      try { if (typeof SRV.ensureIsland2 === 'function') return !!SRV.ensureIsland2(server, !!force) } catch (e0) {}
      return false
    }
    return false
  }
  SRV.isInSafeZone = function (x, z) {
    try { return W.inSafeZone(x, z) } catch (e0) { return false }
  }
  // 단일 섬 — 공허 추락 구제는 RRPG_Server_v1.js 기본값(모험가 광장)을 그대로 쓴다
  SRV.rescueTarget = function (player) { return null }
  SRV.islandHeightAt = function (id, x, z) {
    try {
      if (typeof W.islandHeightAt === 'function') return W.islandHeightAt(id, x, z)
      return W.starterHeightAt(x, z)
    } catch (e0) { return W.TOP_Y }
  }

  var RRPG_FORCE_STARTER_REBUILD = false

  console.info(TAG + '로드 완료 — 단일 시작 섬(v7 · 반경 ' + W.STARTER.radius + ' · 4구역 초원/숲/어두운 숲/늪지 · 보스 텔포진 1곳) 다리 (다른 대륙 섬 0곳)')
})()
