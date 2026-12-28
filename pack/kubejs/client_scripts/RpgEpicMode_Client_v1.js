// kubejs/client_scripts/RpgEpicMode_Client_v1.js
// ⚔️ Epic Fight 모드 연동 — 클라이언트 (v1 · 2026-12-25)
//
// ── 무엇을 하나 ─────────────────────────────────────────────────
//   · RRPG 차원(kubejs:rrpg · kubejs:rrpg_boss)에서 RpgHud 의 ` 핫바 모드(vanillaHotbarMode) 값을 읽어
//       일반 모드(핫바 열림 · vanillaHotbarMode = true)  → mining = 1 → 서버가 Epic Fight VANILLA(Mining) 로 전환
//       전투 모드(핫바 닫힘 · vanillaHotbarMode = false) → mining = 0 → 서버가 Epic Fight EPICFIGHT(Battle) 로 전환
//     이 바뀔 때마다(그리고 차원이 바뀔 때·접속 직후) rpg:epic_mode { mining: 0|1 } 를 서버로 보낸다.
//   · 5초마다 같은 값을 한 번 더 보내 안전하게 맞춘다(서버 RpgEpicMode_Server 가 차원·생존을 다시 검증).
//   · 생활 월드(overworld · nether · end 등)에서는 전투 모드를 쓸 수 없다 (2026-12-25 형락님 확정:
//     "Epic Fight 전투 모드는 모험월드에서만 작동하게해" · "생활월드에서는 못건들게").
//     - 서버 강제(RpgEpicMode_Server)에 더해 클라이언트에서도 LocalPlayerPatch 를 직접 VANILLA 로 되돌린다.
//       서버 동기화만으로는 접속 직후 시야가 전투 모드(다리쪽)로 남는 경우가 있어 이중으로 막는다.
//     - 생활 월드 진입 시 mining=1 패킷을 한 번 보내 서버 상태도 즉시 맞춘다.
//   · 단일 상태 원칙 (2026-12-25 형락님: "두개 꼬이면안된다"):
//     자체 ` 토글 상태(전투=핫바 닫힘 / 일반=핫바 열림) 하나만 기준이다.
//     - 모험 차원에서도 매 틱 LocalPlayerPatch 를 토글 상태에 직접 맞춘다(서버 패킷만 기다리지 않음).
//       동기화 패킷은 보내지 않는다(sync=false) — 서버는 같은 mining 플래그로 독립 강제하므로 어긋날 수 없다.
//     - Epic Fight 자체 전환 키(key.epicfight.switch_mode)는 누가 어떤 키로 지정해 둬도 상시 해제한다.
//       모드 키로 한쪽만 바뀌는 경로를 원천 차단하고, 게임룰 경고 메시지도 뜨지 않게 한다.
//       (canSwitchPlayerMode 게임룰은 true — false 면 전환 키를 누를 때마다 빨간 경고가 뜬다.)
//   · 서버가 모드를 강제하면 Epic Fight 자체 동기화 패킷(SPModifyPlayerData.SetPlayerMode)으로 캐릭터 모드가 바뀐다.
//   · Epic Fight 몹 체력바(health_bar_show_option)는 상시 NONE 으로 강제한다 (2026-12-25 형락님:
//     "Epic Fight 모드 체력바나오는거 꺼줘" — 자체 이름표/체력 표시는 RpgLevel_Client 가 유지).
//     pack/config/epicfight-client.toml 기본값도 NONE 이지만 config/*-client.toml 은 패처 보존
//     패턴이라, 이미 파일이 있는 기존 유저(모드 기본값 HURT 로 생성된 파일)에게는 닿지 않는다.
//     그래서 설정값(HEALTH_BAR_VISIBILITY)과 렌더러가 실제로 읽는 캐시 변수
//     (ClientConfig.healthBarVisibility)를 1초마다 NONE 으로 맞추고 설정 파일에도 저장한다.
//   · 1인칭 애니메이션 모델(first_person_model)은 모드 기본값(true, 어깨/몸통 보임) 그대로 둔다.
//     2026-12-25 에 off 고정했다가 같은 날 형락님이 "어깨 보이는 그 화면으로 다시돌리자"로 되돌렸다.
//     off 고정이 기존 유저 설정 파일에 false 를 저장했을 수 있어, 실행 후 한 번만 true 로 복원한다
//     (복원 뒤에는 더 강제하지 않는다 — 설정 화면에서 끄면 그 세션 동안은 꺼진 상태 유지,
//      단 다음 실행 때 다시 true 로 복원된다).
//
// ── 로그 ────────────────────────────────────────────────────────
//   logs/kubejs/client.log → [RpgEpicMode-클라] 로 시작하는 줄
(function () {
  var TAG = '[RpgEpicMode-클라] '
  var DIM = 'kubejs:rrpg'
  var DIM_BOSS = 'kubejs:rrpg_boss'
  var CH = 'rpg:epic_mode'
  var RESEND_EVERY = 100   // 5초

  var mc = null
  try { mc = Java.loadClass('net.minecraft.client.Minecraft').getInstance() } catch (e0) { mc = null }
  if (!mc) {
    console.error(TAG + 'Minecraft 인스턴스를 얻지 못했습니다.')
    return
  }

  var EFC = null
  try { EFC = Java.loadClass('yesman.epicfight.world.capabilities.EpicFightCapabilities') } catch (eEfc) { EFC = null }

  var EFClientConfig = null
  try { EFClientConfig = Java.loadClass('yesman.epicfight.config.ClientConfig') } catch (eCfg) { EFClientConfig = null }
  var JBoolean = null
  try { JBoolean = Java.loadClass('java.lang.Boolean') } catch (eJb) { JBoolean = null }

  // Epic Fight 체력바 표시 enum — ClientConfig$HealthBarVisibility (NONE/HURT/TARGET/TARGET_AND_HURT)
  var EFHealthBarNone = null
  try {
    var HBVisibility = Java.loadClass('yesman.epicfight.config.ClientConfig$HealthBarVisibility')
    EFHealthBarNone = HBVisibility.NONE
  } catch (eHb) { EFHealthBarNone = null }

  var tickN = 0
  var lastSent = ''
  var lastDim = ''
  var failTick = -1
  var errLogged = false

  var __dimCache = null
  function dimNorm(raw) {
    var s = String(raw === undefined || raw === null ? '' : raw)
    var m = s.match(/[a-z0-9_.-]+:[a-z0-9_\/.-]+/g)
    if (m && m.length > 0) return m[m.length - 1]
    return ''
  }
  function dimReadOf(lv) {
    if (!lv) return ''
    var out = ''
    try {
      var d = lv.dimension
      if (typeof d === 'function') {
        try { var k = d(); if (k) { try { out = dimNorm(k.location()) } catch (eL) { out = '' } if (!out) out = dimNorm(k) } } catch (eD) {}
      } else if (d) {
        try { out = dimNorm(d.location()) } catch (eL2) { out = '' }
        if (!out) out = dimNorm(d)
      }
    } catch (e1) { out = '' }
    if (!out) { try { out = dimNorm(lv.dimension().location()) } catch (e2) {} }
    if (!out) { try { out = dimNorm(lv.dimension()) } catch (e3) {} }
    return out
  }
  function clientDimId() {
    var __now = Date.now()
    if (__dimCache && (__now - __dimCache.at) < 250) return __dimCache.id
    var out = ''
    try { out = dimReadOf(mc ? mc.level : null) } catch (e0) { out = '' }
    if (!out) {
      try {
        var pl = mc ? mc.player : null
        if (pl) {
          var lv1 = null
          try { lv1 = (typeof pl.level === 'function') ? pl.level() : pl.level } catch (eP) { lv1 = null }
          out = dimReadOf(lv1)
        }
      } catch (ePl) {}
    }
    __dimCache = { id: out, at: __now }
    return out
  }
  function isRrpgDim(d) {
    return d === DIM || d === DIM_BOSS
  }
  function hotbarModeNow() {
    try {
      var RL = (typeof global !== 'undefined' && global) ? global.RpgLevel : null
      if (RL && RL.cli && typeof RL.cli.vanillaHotbarMode === 'function') return !!RL.cli.vanillaHotbarMode()
    } catch (e1) {}
    return false
  }
  function sendMining(p, mining) {
    try {
      if (!p || typeof p.sendData !== 'function') return false
      p.sendData(CH, { mining: mining ? 1 : 0 })
      return true
    } catch (e1) { return false }
  }

  // 클라이언트 패치를 자체 ` 토글 상태에 직접 맞춘다 (생활 월드 = VANILLA 고정 · 모험 차원 = 토글 따라감).
  // sync=false — CPChangePlayerMode 패킷을 보내지 않는다. 서버는 같은 mining 플래그로
  // ServerPlayerPatch 를 독립 강제하고 SetPlayerMode 로 동기화하므로, 양쪽이 같은 상태로 수렴한다.
  function forceClientMode(wantEpic) {
    if (!EFC) return
    var patch = null
    try { patch = EFC.getCachedLocalPlayerPatch() } catch (e1) { patch = null }
    // 2026-12-29 — 차원 이동/리스폰 뒤 캐시가 비었거나 이전 플레이어 객체면 현재 LocalPlayer 로 다시 얻는다
    try {
      var curP = mc ? mc.player : null
      if (curP) {
        var same = false
        try { same = patch && patch.getOriginal && patch.getOriginal() === curP } catch (eOrig) { same = false }
        if (!patch || !same) {
          try { patch = EFC.getLocalPlayerPatch(curP) } catch (e2) { if (!patch) patch = null }
        }
      }
    } catch (eRe) {}
    if (!patch) return
    var epic = false
    try { epic = !!patch.isEpicFightMode() } catch (e3) { epic = false }
    if (epic === !!wantEpic) return
    try {
      if (wantEpic) patch.toEpicFightMode(false)
      else patch.toVanillaMode(false)
      console.info(TAG + 'Epic 모드 동기화 → ' + (wantEpic ? 'EPICFIGHT(전투)' : 'VANILLA(일반)'))
    } catch (e4) {
      if (!errLogged) { errLogged = true; console.error(TAG + 'Epic 모드 동기화 실패: ' + e3) }
    }
  }

  // Epic Fight 자체 전환 키 상시 해제 — 유저가 `·R 등 어떤 키로 지정해 둬도 풀어 버린다.
  // 모드 키로 Epic 모드만 따로 바뀌면 자체 토글과 꼬이고, 게임룰 경고 메시지도 뜬다.
  var SWITCH_MODE_NAME = 'key.epicfight.switch_mode'
  var InputConstants = null
  try { InputConstants = Java.loadClass('com.mojang.blaze3d.platform.InputConstants') } catch (eIc) { InputConstants = null }
  var KeyMappingCls = null
  try { KeyMappingCls = Java.loadClass('net.minecraft.client.KeyMapping') } catch (eKm) { KeyMappingCls = null }
  var switchMappingCache = null
  function unbindSwitchModeKey() {
    if (!InputConstants) return
    var opts = null
    try { opts = mc.options } catch (e0) { opts = null }
    if (!opts || !opts.keyMappings) return
    // 프레임 최적화(2026-12-26): 찾은 매핑 객체를 캐시해 1초마다 전체 키매핑(200개+)을
    //   다시 스캔하지 않는다. 캐시된 1개만 현재 키를 확인한다.
    if (switchMappingCache) {
      var cm = switchMappingCache
      var ccur = ''
      try { ccur = String(cm.saveString()) } catch (eC0) { ccur = '' }
      if (!ccur) { try { ccur = String(cm.getKey().getName()) } catch (eC1) { ccur = '' } }
      var ccut = ccur.indexOf(':')
      if (ccut >= 0) ccur = ccur.substring(0, ccut)
      if (ccur === 'key.keyboard.unknown') return
      var cUnknown = null
      try { cUnknown = InputConstants.UNKNOWN } catch (eC2) { cUnknown = null }
      if (!cUnknown) { try { cUnknown = InputConstants.getKey('key.keyboard.unknown') } catch (eC3) { cUnknown = null } }
      if (!cUnknown) return
      try {
        cm.setKey(cUnknown)
        if (KeyMappingCls) { try { KeyMappingCls.resetMapping() } catch (eC4) {} }
        try { opts.save() } catch (eC5) {}
        console.info(TAG + 'Epic 전환 키 해제: ' + ccur + ' → 지정 안 함 (` 토글 하나로만 전환)')
      } catch (eC6) {
        if (!errLogged) { errLogged = true; console.error(TAG + 'Epic 전환 키 해제 실패: ' + eC6) }
      }
      return
    }
    var unknown = null
    try { unknown = InputConstants.UNKNOWN } catch (e1) { unknown = null }
    if (!unknown) { try { unknown = InputConstants.getKey('key.keyboard.unknown') } catch (e2) { unknown = null } }
    if (!unknown) return
    for (var i = 0; i < opts.keyMappings.length; i++) {
      var m = opts.keyMappings[i]
      if (!m) continue
      var name = ''
      try { name = String(m.getName()) } catch (e3) { continue }
      if (name !== SWITCH_MODE_NAME) continue
      switchMappingCache = m
      var cur = ''
      try { cur = String(m.saveString()) } catch (e4) { cur = '' }
      if (!cur) { try { cur = String(m.getKey().getName()) } catch (e5) { cur = '' } }
      var cut = cur.indexOf(':')
      if (cut >= 0) cur = cur.substring(0, cut)
      if (cur === 'key.keyboard.unknown') return
      try {
        m.setKey(unknown)
        if (KeyMappingCls) { try { KeyMappingCls.resetMapping() } catch (e6) {} }
        try { opts.save() } catch (e7) {}
        console.info(TAG + 'Epic 전환 키 해제: ' + cur + ' → 지정 안 함 (` 토글 하나로만 전환)')
      } catch (e8) {
        if (!errLogged) { errLogged = true; console.error(TAG + 'Epic 전환 키 해제 실패: ' + e8) }
      }
      return
    }
  }

  // Epic Fight 몹 체력바 상시 off — 자체 이름표(RpgLevel_Client)와 겹쳐서 큰 빨간 바가 또 뜬다.
  // pack 기본값(epicfight-client.toml 의 health_bar_show_option = "NONE")은 config/*-client.toml
  // 보존 패턴 때문에 이미 설정 파일이 있는 기존 유저에게 닿지 않으므로 여기서 직접 강제한다.
  // 렌더러(HealthBar.shouldDraw)는 설정값이 아니라 캐시 변수 healthBarVisibility 를 읽고,
  // 설정 파일이 다시 로드되면 그 캐시가 파일값으로 덮이므로 둘 다 NONE 으로 맞춘다.
  // Epic 설정 화면에서 켜도 1초 안에 다시 꺼진다 (팩 정책 — 자체 이름표로 대체).
  var hbErrLogged = false
  function forceHealthBarOff() {
    if (!EFClientConfig || !EFHealthBarNone) return
    try {
      var cfgVal = EFClientConfig.HEALTH_BAR_VISIBILITY
      var cur = ''
      try { cur = String(cfgVal.get()) } catch (e0) { cur = '' }
      var cached = ''
      try { cached = String(EFClientConfig.healthBarVisibility) } catch (e1) { cached = '' }
      if (cur === 'NONE' && cached === 'NONE') return
      if (cur !== 'NONE') {
        try { cfgVal.set(EFHealthBarNone) } catch (e2) {}
        try { cfgVal.save() } catch (e3) {}
      }
      try { EFClientConfig.healthBarVisibility = EFHealthBarNone } catch (e4) {}
      console.info(TAG + 'Epic Fight 체력바 off 강제 (설정 ' + (cur || '?') + ' · 캐시 ' + (cached || '?') + ' → NONE)')
    } catch (e5) {
      if (!hbErrLogged) { hbErrLogged = true; console.error(TAG + '체력바 off 강제 실패: ' + e5) }
    }
  }

  // Epic Fight 타겟 표시 상시 off (2026-12-26 형락님: "타겟표시도 지우자").
  // pack 기본값(show_target_indicator = false · enable_target_entity_guide = false)은
  // config/*-client.toml 보존 패턴 때문에 기존 유저 파일(모드 기본값 true 로 생성)에 닿지 않는다.
  // 렌더러는 캐시 변수(showTargetIndicator · enableTargetEntityGuide)를 읽으므로 설정값과
  // 캐시를 둘 다 false 로 맞춘다. 자체 십자선·핑 등 다른 표시는 건드리지 않는다.
  var tiErrLogged = false
  function forceTargetIndicatorOff() {
    if (!EFClientConfig || !JBoolean) return
    try {
      var pairs = [
        ['SHOW_TARGET_INDICATOR', 'showTargetIndicator'],
        ['ENABLE_TARGET_ENTITY_GUIDE', 'enableTargetEntityGuide']
      ]
      var changed = false
      for (var i = 0; i < pairs.length; i++) {
        var cfgVal = EFClientConfig[pairs[i][0]]
        if (!cfgVal) continue
        var cur = false
        try { cur = !!cfgVal.get() } catch (e0) { cur = false }
        var cached = false
        try { cached = !!EFClientConfig[pairs[i][1]] } catch (e1) { cached = false }
        if (!cur && !cached) continue
        if (cur) {
          try { cfgVal.set(JBoolean.valueOf(false)) } catch (e2) {}
          try { cfgVal.save() } catch (e3) {}
        }
        try { EFClientConfig[pairs[i][1]] = false } catch (e4) {}
        changed = true
      }
      if (changed) console.info(TAG + 'Epic Fight 타겟 표시 off 강제 (show_target_indicator · enable_target_entity_guide → false)')
    } catch (e5) {
      if (!tiErrLogged) { tiErrLogged = true; console.error(TAG + '타겟 표시 off 강제 실패: ' + e5) }
    }
  }

  // 1인칭 애니메이션 모델 복원 — off 고정 시절(1.5.54)에 설정 파일에 false 가 저장됐을 수 있어
  // 실행 후 한 번만 true(어깨/몸통 보임, 모드 기본값)로 되돌린다. 복원이 끝나면 더 강제하지 않는다.
  var fpModelRestored = false
  function restoreFirstPersonModelOnce() {
    if (fpModelRestored) return
    if (!EFClientConfig || !JBoolean) { fpModelRestored = true; return }
    try {
      var cfgVal = EFClientConfig.ENABLE_ANIMATED_FIRST_PERSON_MODEL
      var on = false
      try { on = !!cfgVal.get() } catch (e0) { on = false }
      var cached = false
      try { cached = !!EFClientConfig.enableAnimatedFirstPersonModel } catch (e1) { cached = false }
      if (on && cached) { fpModelRestored = true; return }
      if (!on) {
        try { cfgVal.set(JBoolean.valueOf(true)) } catch (e2) {}
        try { cfgVal.save() } catch (e3) {}
      }
      try { EFClientConfig.enableAnimatedFirstPersonModel = true } catch (e4) {}
      fpModelRestored = true
      console.info(TAG + '1인칭 애니메이션 모델 복원 (어깨/몸통 표시, off 고정 해제)')
    } catch (e5) {
      fpModelRestored = true
      if (!errLogged) { errLogged = true; console.error(TAG + '1인칭 모델 복원 실패: ' + e5) }
    }
  }

  // ── 생활 월드 구르기(회피기) 입력 차단 + Epic Fight 전투 HUD(하단 스킬/회피 아이콘) 숨김 ──
  //   2026-12-28 형락님 "생활월드에서 구르기도 작동하고 아래쪽에 구르기 횟수나오는 UI가 있는데 지우고"
  //   · key.epicfight.dodge(왼쪽 Alt) 를 생활 월드 동안만 메모리에서 '지정 안 함'으로 바꿔 Alt 입력 자체를 막는다.
  //     options.txt 에는 저장하지 않는다(모험 차원 진입 시 원래 키로 즉시 복원).
  //   · Epic Fight 전투 HUD(BattleModeGui — 하단 스킬 슬롯/스태미나/회피 표시)를 생활 월드에서 매 틱 slideDown.
  var DODGE_KEY_NAME = 'key.epicfight.dodge'
  var dodgeMappingCache = null
  var dodgeSavedKey = ''       // 생활 월드에 들어가기 전 키 이름 (모험 차원 복귀 시 그대로 복원)
  var dodgeBlocked = false
  function findKeyMapping(name) {
    if (dodgeMappingCache) return dodgeMappingCache
    var opts = null
    try { opts = mc.options } catch (e0) { opts = null }
    if (!opts || !opts.keyMappings) return null
    for (var i = 0; i < opts.keyMappings.length; i++) {
      var m = opts.keyMappings[i]
      if (!m) continue
      var n = ''
      try { n = String(m.getName()) } catch (e1) { continue }
      if (n === name) { dodgeMappingCache = m; return m }
    }
    return null
  }
  function rawKeyName(m) {
    var cur = ''
    try { cur = String(m.saveString()) } catch (e0) { cur = '' }
    if (!cur) { try { cur = String(m.getKey().getName()) } catch (e1) { cur = '' } }
    var cut = cur.indexOf(':')
    if (cut >= 0) cur = cur.substring(0, cut)
    return cur
  }
  function inputConst(name) {
    if (!InputConstants) return null
    var k = null
    try { k = InputConstants.getKey(name) } catch (e0) { k = null }
    if (!k) { try { k = InputConstants.UNKNOWN } catch (e1) { k = null } }
    return k
  }
  function blockDodgeKeyForLiving() {
    if (dodgeBlocked) return
    var m = findKeyMapping(DODGE_KEY_NAME)
    if (!m) return
    var cur = rawKeyName(m)
    if (dodgeSavedKey === '') dodgeSavedKey = cur
    if (cur === 'key.keyboard.unknown') { dodgeBlocked = true; return }
    var unk = inputConst('key.keyboard.unknown')
    if (!unk) return
    try {
      m.setKey(unk)
      if (KeyMappingCls) { try { KeyMappingCls.resetMapping() } catch (e2) {} }
      dodgeBlocked = true
      console.info(TAG + ' 생활 월드 회피 키 해제: ' + cur + ' → 지정 안 함 (모험 차원에서 복원)')
    } catch (e3) {
      if (!errLogged) { errLogged = true; console.error(TAG + ' 회피 키 해제 실패: ' + e3) }
    }
  }
  function restoreDodgeKeyForAdventure() {
    if (!dodgeBlocked && dodgeSavedKey === '') return
    dodgeBlocked = false
    var want = dodgeSavedKey || 'key.keyboard.left.alt'
    dodgeSavedKey = ''
    var m = findKeyMapping(DODGE_KEY_NAME)
    if (!m) return
    if (rawKeyName(m) === want) return
    var k = inputConst(want)
    if (!k) return
    try {
      m.setKey(k)
      if (KeyMappingCls) { try { KeyMappingCls.resetMapping() } catch (e4) {} }
      console.info(TAG + ' 회피 키 복원: 지정 안 함 → ' + want)
    } catch (e5) {
      if (!errLogged) { errLogged = true; console.error(TAG + ' 회피 키 복원 실패: ' + e5) }
    }
  }
  var efBattleHud = null
  var efBattleHudTried = false
  function hideEfBattleHudForLiving() {
    if (!efBattleHudTried) {
      efBattleHudTried = true
      try {
        var RE = Java.loadClass('yesman.epicfight.client.events.engine.RenderEngine')
        efBattleHud = RE.getInstance().battleModeHUD
      } catch (e0) { efBattleHud = null }
    }
    if (!efBattleHud) return
    try { efBattleHud.slideDown() } catch (e1) {}
  }

  function onTick() {
    tickN++
    if (tickN % 20 === 0) forceHealthBarOff()
    if (tickN % 20 === 0) forceTargetIndicatorOff()
    if (tickN % 20 === 0) restoreFirstPersonModelOnce()
    var p = null
    try { p = mc.player } catch (eP) { p = null }
    if (!p) { lastSent = ''; lastDim = ''; return }
    if (tickN % 20 === 0) unbindSwitchModeKey()
    var dim = clientDimId()
    if (!isRrpgDim(dim)) {
      // 생활 월드: 전투 모드 강제 off + 토글 불가(켜져도 즉시 꺼짐)
      forceClientMode(false)
      // 생활 월드 구르기 입력 차단 + 하단 회피/스킬 HUD 숨김
      blockDodgeKeyForLiving()
      hideEfBattleHudForLiving()
      if (dim !== lastDim) {
        // 진입 직후 서버 상태도 한 번 맞춘다
        sendMining(p, true)
        lastSent = ''
      }
      lastDim = dim
      return
    }
    lastDim = dim
    // 모험 차원: 생활 월드에서 해제했던 회피 키(왼쪽 Alt)를 즉시 복원 — 기존 구르기 그대로 작동
    restoreDodgeKeyForAdventure()
    var mining = hotbarModeNow()
    // 모험 차원: 자체 ` 토글 상태(전투=핫바 닫힘 / 일반=핫바 열림)에 Epic 모드를 매 틱 직접 맞춘다
    forceClientMode(!mining)
    var key = dim + '|' + (mining ? '1' : '0')
    var due = (tickN % RESEND_EVERY === 0)
    if (key === lastSent && !due) return
    if (failTick >= 0 && tickN - failTick < 20) return
    if (sendMining(p, mining)) {
      lastSent = key
      failTick = -1
    } else {
      failTick = tickN
      if (!errLogged) { errLogged = true; console.error(TAG + 'rpg:epic_mode 전송 실패') }
    }
  }

  try {
    if (typeof ClientEvents !== 'undefined' && ClientEvents && typeof ClientEvents.tick === 'function') {
      ClientEvents.tick(function () { try { onTick() } catch (eT) { if (!errLogged) { errLogged = true; console.error(TAG + 'tick 오류: ' + eT) } } })
    }
  } catch (eReg) {
    console.error(TAG + 'ClientEvents.tick 등록 실패: ' + eReg)
  }

  console.info(TAG + '로드 — RRPG ` 토글(일반/전투) → Epic Fight Mining/Battle 모드 동기화 신호')
})()
