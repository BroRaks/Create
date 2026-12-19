// kubejs/server_scripts/ImmersiveBedSpawn_Server_v1.js
// 🛏️ Immersive Furniture 침대에서 자면 스폰이 지정되지 않고
//    "충전된 리스폰 정박기가 없거나 가로막혀 있습니다"(block.minecraft.spawn.not_valid)가
//    뜨면서 월드 스폰으로 부활하던 문제를 고친다. (서버 전용 · 독립 스크립트)
//
// ── 원인 (실제 jar 바이트코드로 확인) ─────────────────────────────
//  1) immersive_furniture-neoforge-0.5.0-1.21.1.jar
//     · BaseFurnitureBlock.startSleeping(pos, player, pose) 이 서버에서
//         player.startSleepInBed(pos)
//         ((ServerPlayer) player).setRespawnPosition(player.level().dimension(), pos,
//                                                    player.getYRot(), true, true)
//       를 호출한다. forced=true · 안내 메시지=true 다.
//       → 그래서 침대에서 자면 바닐라가 리스폰 좌표를 저장하고
//         "리스폰 지점이 설정되었습니다"(block.minecraft.set_spawn) 를 보여 준다.
//         (1.21.1 ServerPlayer.setRespawnPosition 은 그 자리에서 블록을 검사하지 않는다)
//     · 모든 가구 블록(FURNITURE · FURNITURE_ENTITY · FURNITURE_LIGHT · FURNITURE_PROXY)은
//       Blocks.baseFurnitureProps() 에서 BlockBehaviour.Properties.forceSolidOn() 으로 등록된다.
//  2) 문제는 죽어서 부활할 때다.
//     · ServerPlayer.findRespawnPositionAndUseSpawnBlock → findRespawnAndUseSpawnBlock(... forced=true)
//       은 블록이 RespawnAnchorBlock 도 BedBlock 도 아니면
//         block.isPossibleToRespawnInThis(state) && blockAbove.isPossibleToRespawnInThis(stateAbove)
//       를 요구한다.
//     · Block.isPossibleToRespawnInThis(state) = !state.isSolid() && !state.liquid()
//       인데 forceSolidOn() 이라 state.isSolid() 가 항상 true → 검사 실패
//       → Optional.empty() → DimensionTransition.missingRespawnBlock(overworld, player, DO_NOTHING)
//       → 클라이언트에 NO_RESPAWN_BLOCK_AVAILABLE → not_valid 메시지 + 월드 스폰.
//
// ── 해결 (NeoForge 21.1.268 / Minecraft 1.21.1 실제 API) ───────────
//  · PlayerList.respawn 은 findRespawnPositionAndUseSpawnBlock 으로 전환을 만든 뒤,
//    새 ServerPlayer 를 만들고 클라이언트에 패킷(NO_RESPAWN_BLOCK_AVAILABLE 포함)을 보내기 전에
//    NeoForge PlayerRespawnPositionEvent 를 발동한다.
//  · 이 이벤트에서
//      - 원래 전환이 missingRespawnBlock 이고
//      - 플레이어의 저장된 리스폰 좌표(player.getRespawnPosition)가 아직 Immersive Furniture 가구 블록이며
//      - 그 침대 주변(옆 → 위 순서)에 설 수 있는 안전한 자리가 있으면
//    그 자리로 향하는 정상 DimensionTransition(missingRespawnBlock=false)으로 갈아 끼우고
//    event.setCopyOriginalSpawnPosition(true) 로 리스폰 지점을 다음 부활에도 유지한다.
//    (copyOriginalSpawnPosition 은 원래 missingRespawnBlock=true 일 때 false 라서 반드시 켜야 한다.
//     켜지 않으면 새 플레이어에 리스폰 좌표가 복사되지 않아 두 번째 부활부터 월드 스폰이 된다)
//  · 침대가 부서졌거나 주변이 막혀 설 자리가 없으면 바닐라 '없음/가로막힘' 처리
//    (not_valid + 월드 스폰)가 되도록 둔다.
//      - 침대 자리가 공기가 되면 바닐라 forced 분기가 '공기'를 통과시켜 그 자리로 부활시키므로
//        (모드가 forced=true 로 저장해서 생기는 부작용), PlayerSetSpawnEvent 때 플레이어
//        persistentData 에 기록해 둔 '가구 침대 스폰' 표식으로 이를 알아보고
//        DimensionTransition.missingRespawnBlock(overworld, player, post) 으로 되돌린다.
//      - 리스폰 지점은 복사하지 않는다(copyOriginalSpawnPosition=false).
//  · 바닐라 침대 · 리스폰 정박기 · /spawnpoint 처럼 표식이 없는 정상 전환에는
//    missingRespawnBlock=false 일 때 손대지 않는다.
//
// ── 이벤트 ──────────────────────────────────────────────────────
//  · PlayerRespawnPositionEvent — 부활 좌표 교체 (NativeEvents, 게임 버스)
//  · PlayerSetSpawnEvent        — 가구 침대 스폰 표식 기록 (동작은 바꾸지 않는다)

;(function () {
  'use strict'

  var TAG = '[ImmersiveBedSpawn] '
  var EVT_RESPAWN_POSITION = 'net.neoforged.neoforge.event.entity.player.PlayerRespawnPositionEvent'
  var EVT_SET_SPAWN = 'net.neoforged.neoforge.event.entity.player.PlayerSetSpawnEvent'
  var BED_KEY = 'immersive_bed_spawn'

  // Immersive Furniture 0.5.0 의 가구 블록 4종 (Blocks.registerBlocks 기준)
  var FURNITURE_IDS = {
    'immersive_furniture:furniture': 1,
    'immersive_furniture:furniture_entity': 1,
    'immersive_furniture:furniture_light': 1,
    'immersive_furniture:furniture_proxy': 1
  }
  // 침대 옆 → 대각선 → 두 칸 옆 순서로 설 자리를 찾는다 (큰 가구 침대는 프록시 블록이 옆을 채운다)
  var SIDE_OFFSETS = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
    [2, 0], [-2, 0], [0, 2], [0, -2]
  ]

  var RegistriesCl = null
  var Vec3Cl = null
  var DimensionTransitionCl = null
  try { RegistriesCl = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries') } catch (eReg) { RegistriesCl = null }
  try { Vec3Cl = Java.loadClass('net.minecraft.world.phys.Vec3') } catch (eVec) { Vec3Cl = null }
  try { DimensionTransitionCl = Java.loadClass('net.minecraft.world.level.portal.DimensionTransition') } catch (eDt) { DimensionTransitionCl = null }

  function info(msg) {
    try { console.info(TAG + msg) } catch (eI) {}
  }

  function warn(msg) {
    try { console.warn(TAG + msg) } catch (eW) {}
  }

  // 'ResourceKey[minecraft:dimension / minecraft:overworld]' · 'minecraft:overworld' 모두 'minecraft:overworld' 로
  function normalizeDim(raw) {
    var s = String(raw || '')
    var matches = s.match(/[a-z0-9_.-]+:[a-z0-9_\/.-]+/g)
    if (!matches || matches.length === 0) return ''
    return matches[matches.length - 1]
  }

  function blockIdOf(state) {
    if (!state) return ''
    try {
      if (RegistriesCl) return String(RegistriesCl.BLOCK.getKey(state.getBlock()))
    } catch (e1) {}
    try { return String(state.getBlock().builtInRegistryHolder().key().location()) } catch (e2) {}
    return ''
  }

  function isFurnitureBlock(state) {
    if (!state) return false
    var id = blockIdOf(state)
    if (!id) return false
    return FURNITURE_IDS[id] === 1
  }

  function describePos(pos) {
    try {
      return Number(pos.getX()) + ', ' + Number(pos.getY()) + ', ' + Number(pos.getZ())
    } catch (eP) { return '?' }
  }

  // ── 가구 침대 스폰 표식 (player.persistentData — KubeJS 가 사망/부활 때 복사한다) ──
  //   값: 'dim|x|y|z' (빈 문자열이면 없음)
  function markerOf(player) {
    var pd = null
    var raw = ''
    var parts = null
    try {
      pd = player.persistentData
      if (!pd) return null
      raw = String(pd.getString(BED_KEY) || '')
      if (!raw) return null
      parts = raw.split('|')
      if (parts.length !== 4) return null
      return { dim: parts[0], x: parseInt(parts[1], 10), y: parseInt(parts[2], 10), z: parseInt(parts[3], 10) }
    } catch (e) {
      return null
    }
  }

  function setMarker(player, dimKey, pos) {
    try {
      var pd = player.persistentData
      if (!pd) return
      pd.putString(BED_KEY, normalizeDim(dimKey) + '|' + Number(pos.getX()) + '|' + Number(pos.getY()) + '|' + Number(pos.getZ()))
    } catch (e) {}
  }

  function clearMarker(player) {
    try {
      var pd = player.persistentData
      if (!pd) return
      pd.putString(BED_KEY, '')
    } catch (e) {}
  }

  function markerMatches(marker, dimKey, pos) {
    if (!marker || !pos) return false
    if (marker.dim !== normalizeDim(dimKey)) return false
    try {
      return marker.x === Number(pos.getX()) && marker.y === Number(pos.getY()) && marker.z === Number(pos.getZ())
    } catch (e) { return false }
  }

  // 그 칸에 몸이 들어갈 수 있는가 — 충돌 상자가 비어 있고(공기 포함) 액체가 아님
  function isOpenCell(level, pos) {
    var st = null
    var shape = null
    var fs = null
    try {
      st = level.getBlockState(pos)
      if (!st) return false
      try { if (st.isAir()) return true } catch (eAir) {}
      shape = st.getCollisionShape(level, pos)
      if (shape && !shape.isEmpty()) return false
      fs = st.getFluidState()
      if (fs && !fs.isEmpty()) return false
      return true
    } catch (e) {
      return false
    }
  }

  // 발 칸 · 머리 칸이 비어 있고, 발밑에 딛고 설 바닥(충돌 상자 있음)이 있는가
  function isStandable(level, pos) {
    var above = null
    var below = null
    var floorShape = null
    try {
      if (!isOpenCell(level, pos)) return false
      above = pos.above()
      if (!isOpenCell(level, above)) return false
      below = pos.below()
      if (!level.getBlockState(below)) return false
      floorShape = level.getBlockState(below).getCollisionShape(level, below)
      if (!floorShape || floorShape.isEmpty()) return false
      return true
    } catch (e) {
      return false
    }
  }

  // 부활할 자리 찾기: ① 침대 주변 같은 높이의 빈 바닥 → ② 침대 바로 위(머리 위까지 빈 경우)
  function findRespawnSpot(level, basePos) {
    var i = 0
    var off = null
    var cand = null
    var top = null
    var top2 = null
    for (i = 0; i < SIDE_OFFSETS.length; i++) {
      off = SIDE_OFFSETS[i]
      cand = null
      try { cand = basePos.offset(off[0], 0, off[1]) } catch (eOff) { cand = null }
      if (cand && isStandable(level, cand)) {
        return {
          x: Number(cand.getX()) + 0.5,
          y: Number(cand.getY()),
          z: Number(cand.getZ()) + 0.5,
          mode: 'side'
        }
      }
    }
    top = null
    try { top = basePos.above() } catch (eTop) { top = null }
    if (top && isOpenCell(level, top)) {
      top2 = null
      try { top2 = top.above() } catch (eTop2) { top2 = null }
      if (top2 && isOpenCell(level, top2)) {
        return {
          x: Number(basePos.getX()) + 0.5,
          y: Number(basePos.getY()) + 1.0,
          z: Number(basePos.getZ()) + 0.5,
          mode: 'top'
        }
      }
    }
    return null
  }

  // ResourceKey<Level> → 그 차원의 ServerLevel
  function levelForDimension(player, dimKey) {
    var lv = null
    var want = normalizeDim(dimKey)
    var cur = null
    try {
      var server = player.server
      if (server && dimKey) lv = server.getLevel(dimKey)
    } catch (e1) { lv = null }
    if (lv) return lv
    try {
      cur = player.level
      if (!cur) { try { cur = player.getLevel() } catch (eLv) { cur = null } }
      if (cur && want && normalizeDim(cur.dimension()) === want) return cur
    } catch (e2) {}
    try {
      var server2 = player.getServer()
      if (server2 && dimKey) return server2.getLevel(dimKey)
    } catch (e3) {}
    return null
  }

  // 정상 부활 전환: missingRespawnBlock=false
  //   DimensionTransition(ServerLevel, Vec3 pos, Vec3 speed, float yRot, float xRot,
  //                       boolean missingRespawnBlock, PostDimensionTransition)
  function buildTransition(original, level, spot, player) {
    var yaw = 0
    var post = null
    var pos = null
    var zero = null
    if (!DimensionTransitionCl || !Vec3Cl) return null
    try { yaw = Number(player.getRespawnAngle()) } catch (eYaw) { yaw = 0 }
    if (!isFinite(yaw)) yaw = 0
    try { post = original.postDimensionTransition() } catch (ePost) { post = null }
    if (!post) {
      try { post = DimensionTransitionCl.DO_NOTHING } catch (eDo) { post = null }
    }
    try { pos = new Vec3Cl(spot.x, spot.y, spot.z) } catch (ePos1) { pos = null }
    if (!pos) return null
    zero = null
    try { zero = new Vec3Cl(0, 0, 0) } catch (eZ1) { zero = null }
    if (!zero) {
      try { zero = Vec3Cl.ZERO } catch (eZ2) { zero = pos }
    }
    try {
      return new DimensionTransitionCl(level, pos, zero, yaw, 0.0, false, post)
    } catch (e7) {}
    try {
      // 6인자 생성자도 missingRespawnBlock=false 로 위임한다 (1.21.1 eqc 바이트코드 확인)
      return new DimensionTransitionCl(level, pos, zero, yaw, 0.0, post)
    } catch (e6) {}
    warn('DimensionTransition 생성 실패 — 월드 스폰 유지')
    return null
  }

  // 침대가 부서진 뒤: 바닐라 침대처럼 '없음/가로막힘' 전환 (월드 스폰 + not_valid)
  //   DimensionTransition.missingRespawnBlock(ServerLevel overworld, Entity player, PostDimensionTransition)
  function buildMissingTransition(player, post) {
    var overworld = null
    var sp = null
    var ang = 0
    var wp = null
    if (!DimensionTransitionCl) return null
    try {
      overworld = player.server.overworld()
    } catch (eOw) { overworld = null }
    if (!overworld) return null
    try {
      return DimensionTransitionCl.missingRespawnBlock(overworld, player, post)
    } catch (eStat) {}
    // 정적 팩토리가 불리지 않으면 월드 스폰 좌표로 직접 만든다
    try {
      sp = overworld.getSharedSpawnPos()
      ang = Number(overworld.getSharedSpawnAngle())
      if (!isFinite(ang)) ang = 0
      wp = new Vec3Cl(Number(sp.getX()) + 0.5, Number(sp.getY()), Number(sp.getZ()) + 0.5)
      return new DimensionTransitionCl(overworld, wp, new Vec3Cl(0, 0, 0), ang, 0.0, true, post)
    } catch (eAlt) {}
    warn('missingRespawnBlock 전환 생성 실패')
    return null
  }

  function onRespawnPosition(event) {
    var player = null
    var dt = null
    var missing = false
    var basePos = null
    var dimKey = null
    var level = null
    var state = null
    var marker = null
    var stillFurniture = false
    var marked = false
    var spot = null
    var replacement = null
    var post = null
    try { player = event.getEntity() } catch (e0) { player = null }
    if (!player) return
    try { dt = event.getDimensionTransition() } catch (e1) { dt = null }
    if (!dt) return
    try { missing = !!dt.missingRespawnBlock() } catch (e2) { missing = false }

    try { basePos = player.getRespawnPosition() } catch (e3) { basePos = null }
    if (!basePos) return
    try { dimKey = player.getRespawnDimension() } catch (e4) { dimKey = null }
    level = levelForDimension(player, dimKey)
    if (!level) return
    try { state = level.getBlockState(basePos) } catch (e5) { state = null }
    stillFurniture = !!(state && isFurnitureBlock(state))
    marker = markerOf(player)
    marked = !!(marker && markerMatches(marker, dimKey, basePos))
    if (!stillFurniture && !marked) return // 가구 침대 스폰이 아니다 (바닐라 침대 · 정박기 · /spawnpoint 등)

    if (!missing) {
      // 모드가 forced=true 로 저장했고 침대가 부서져 그 자리가 공기가 되면
      // 바닐라 forced 분기가 공기를 통과시켜 그 자리로 부활시킨다.
      // 기록해 둔 가구 침대가 사라졌으면 바닐라 침대와 같은 '없음' 처리로 되돌린다.
      if (marked && !stillFurniture) {
        post = null
        try { post = dt.postDimensionTransition() } catch (ePost) { post = null }
        replacement = buildMissingTransition(player, post)
        if (replacement) {
          try {
            event.setDimensionTransition(replacement)
            event.setCopyOriginalSpawnPosition(false)
            clearMarker(player)
            info('가구 침대가 사라져 월드 스폰으로 되돌림: ' + describePos(basePos))
          } catch (eSet2) {
            warn('사라진 침대 전환 실패: ' + eSet2)
          }
        }
      }
      return
    }

    // missing == true: 침대가 아직 가구 블록이면 그 옆(또는 위) 안전한 자리로 부활시킨다
    if (!stillFurniture) return // 침대가 없음 → 바닐라 월드 스폰 + not_valid 유지
    spot = findRespawnSpot(level, basePos)
    if (!spot) {
      info('가구 침대 주변에 설 자리가 없어 월드 스폰 유지: ' + blockIdOf(state) + ' @ ' + describePos(basePos))
      return
    }
    replacement = buildTransition(dt, level, spot, player)
    if (!replacement) return
    try {
      event.setDimensionTransition(replacement)
      event.setCopyOriginalSpawnPosition(true)
      info('가구 침대 리스폰 적용(' + spot.mode + '): ' + blockIdOf(state) + ' @ ' +
        describePos(basePos) + ' → ' + Number(spot.x).toFixed(1) + ', ' + Number(spot.y).toFixed(1) + ', ' + Number(spot.z).toFixed(1))
    } catch (eSet) {
      warn('리스폰 좌표 교체 실패: ' + eSet)
    }
  }

  // 가구 침대에서 자면 모드가 setRespawnPosition(forced=true, sendMessage=true) 를 부른다.
  // 바닐라가 그 호출 안에서 리스폰 좌표를 저장하고 "리스폰 지점이 설정되었습니다" 를 띄우므로
  // 취소하지 않고, 나중에 침대가 부서졌을 때 알아볼 수 있게 표식만 남긴다.
  function onSetSpawn(event) {
    var player = null
    var pos = null
    var dimKey = null
    var level = null
    var state = null
    var forced = false
    try { player = event.getEntity() } catch (e0) { player = null }
    if (!player) return
    try { pos = event.getNewSpawn() } catch (e1) { pos = null }
    try { dimKey = event.getSpawnLevel() } catch (e2) { dimKey = null }
    if (!pos) {
      clearMarker(player) // 스폰 지우기
      return
    }
    level = levelForDimension(player, dimKey)
    if (!level) return
    try { state = level.getBlockState(pos) } catch (e3) { state = null }
    if (!state || !isFurnitureBlock(state)) {
      clearMarker(player) // 바닐라 침대 · 리스폰 정박기 · /spawnpoint 등 다른 스폰으로 바뀜
      return
    }
    try { forced = !!event.isForced() } catch (e4) { forced = false }
    setMarker(player, dimKey, pos)
    info('가구 침대 스폰 저장: ' + blockIdOf(state) + ' @ ' + describePos(pos) + ' forced=' + forced)
  }

  function register() {
    if (typeof NativeEvents === 'undefined' || !NativeEvents || !NativeEvents.onEvent) {
      warn('NativeEvents 가 없어 Immersive Furniture 침대 리스폰 보정을 등록하지 못했습니다.')
      return
    }
    try {
      NativeEvents.onEvent(EVT_RESPAWN_POSITION, function (event) {
        try { onRespawnPosition(event) } catch (e1) { warn('respawn_position 핸들러 오류: ' + e1) }
      })
    } catch (eA) {
      warn('PlayerRespawnPositionEvent 등록 실패: ' + eA)
    }
    try {
      NativeEvents.onEvent(EVT_SET_SPAWN, function (event) {
        try { onSetSpawn(event) } catch (e2) { warn('set_spawn 핸들러 오류: ' + e2) }
      })
    } catch (eB) {
      warn('PlayerSetSpawnEvent 등록 실패: ' + eB)
    }
  }

  register()
})()
